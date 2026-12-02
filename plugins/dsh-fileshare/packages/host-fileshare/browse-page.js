/**
 * Browser pages for 文件中转: a directory listing and an inline preview, rendered
 * on the server as plain HTML with inline CSS. No framework, no CDN, so they
 * work on a machine with no network.
 *
 *   GET|HEAD /browse?dir=<相对路径>&root=<n>&sort=name|size|time&order=asc|desc
 *   GET|HEAD /view?path=<相对路径>&dir=<当前目录>&root=<n>
 *   GET|HEAD /file?path=<相对路径>&root=<n>      raw bytes for <img>/<video>/<audio>/<iframe>, Range supported
 *
 * Every route is wrapped by `requireLogin` in index.js, so the exposure is the
 * same as the rest of the plugin: a logged-in DSH browser only, same binding,
 * same token rules for the public `/api/fileshare/d|u` links (untouched).
 *
 * Paths are relative to one allowed root. Absolute paths, `~`, a `..` segment
 * and a symlink that resolves outside the root are all refused with 403.
 *
 * @module dsh-host-fileshare/browse-page
 */

import { constants } from 'node:fs'
import { open, readdir, realpath, stat } from 'node:fs/promises'
import { extname, join, relative, sep } from 'node:path'

import { FILE_CSP, INLINE_TYPES, mimeOf, planFileResponse, previewKindOf, streamBytes } from './media.js'
import { checkAllowed, isInside } from './paths.js'

const PAGE_HEADERS = {
  'cache-control': 'no-store, no-transform',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'x-robots-tag': 'noindex, nofollow',
}

/** Page CSP: no script at all; styles are inline in the page. */
const PAGE_CSP = "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-src 'self'; form-action 'none'; base-uri 'none'"
/** The preview page adds one inline script (the 复制直链 button); user content is always escaped, never parsed. */
const VIEW_CSP = `${PAGE_CSP}; script-src 'unsafe-inline'`

const TEXT_EXTENSIONS = new Set(['.md', '.txt', '.json', '.log', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.css', '.html', '.htm', '.csv', '.yml', '.yaml', '.ini', '.conf', '.sh', '.py', '.toml', '.xml'])
const TEXT_LIMIT = 256 * 1024
const LIST_LIMIT = 5000

/** A short text badge per extension: no icon font, no image, no emoji font needed. */
function iconFor(name, isDir) {
  if (isDir) return 'DIR'
  const ext = extname(name).toLowerCase()
  if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp'].includes(ext)) return 'IMG'
  if (['.mp4', '.m4v', '.webm', '.mov', '.ogv'].includes(ext)) return 'VID'
  if (['.mp3', '.wav', '.m4a', '.flac', '.ogg'].includes(ext)) return 'AUD'
  if (ext === '.pdf') return 'PDF'
  if (['.zip', '.gz', '.tgz', '.tar', '.7z', '.xz', '.zst'].includes(ext)) return 'ZIP'
  if (['.md', '.txt', '.log'].includes(ext)) return 'TXT'
  if (['.json', '.yml', '.yaml', '.toml', '.ini', '.csv'].includes(ext)) return 'CFG'
  if (['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.sh', '.css', '.html', '.htm'].includes(ext)) return 'SRC'
  if (ext === '') return 'BIN'
  return ext.slice(1, 4).toUpperCase()
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function humanSize(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return ''
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1 }
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`
}

function humanTime(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const STYLE = `
:root { color-scheme: light dark; --fg:#1c1c1e; --dim:#6b6b70; --bg:#fbfbfd; --card:#fff; --line:#e3e3e8; --accent:#2f6fed; }
@media (prefers-color-scheme: dark) { :root { --fg:#ececf0; --dim:#9a9aa2; --bg:#141416; --card:#1d1d20; --line:#2e2e33; --accent:#7ea6ff; } }
* { box-sizing: border-box; }
body { margin:0; padding:16px; background:var(--bg); color:var(--fg); font:14px/1.5 -apple-system,system-ui,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif; }
a { color:var(--accent); text-decoration:none; }
a:hover { text-decoration:underline; }
h1 { font-size:17px; margin:0 0 4px; }
p.sub { margin:0 0 14px; color:var(--dim); font-size:12px; }
.crumbs { display:flex; flex-wrap:wrap; gap:6px; align-items:center; font-size:13px; margin-bottom:12px; }
.crumbs .sep { color:var(--dim); }
.toolbar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:12px; }
.toolbar .spacer { flex:1; }
.chip { display:inline-block; padding:4px 9px; border:1px solid var(--line); border-radius:999px; background:var(--card); color:var(--fg); font-size:12px; }
.chip[data-on="true"] { border-color:var(--accent); color:var(--accent); }
table { width:100%; border-collapse:collapse; background:var(--card); border:1px solid var(--line); border-radius:10px; overflow:hidden; }
th, td { text-align:left; padding:8px 10px; border-bottom:1px solid var(--line); vertical-align:middle; }
th { font-size:12px; color:var(--dim); font-weight:600; white-space:nowrap; }
tr:last-child td { border-bottom:0; }
td.num, th.num { text-align:right; white-space:nowrap; color:var(--dim); font-variant-numeric:tabular-nums; }
td.ico { width:104px; }
td.ico img { width:96px; height:96px; object-fit:cover; border-radius:8px; display:block; background:var(--bg); }
.badge { display:inline-block; min-width:34px; padding:2px 5px; border:1px solid var(--line); border-radius:6px; font-size:11px; letter-spacing:.02em; color:var(--dim); text-align:center; }
th, td { padding:8px 8px; }
td.name { overflow-wrap:anywhere; min-width:88px; }
td.num { font-size:12px; }
@media (max-width:460px) { td.ico { width:100px; } th, td { padding:7px 6px; } }
.empty, .err { padding:14px; border:1px solid var(--line); border-radius:10px; background:var(--card); color:var(--dim); }
.err { border-color:#d9534f; color:#d9534f; }
.actions { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:14px; }
.btn { display:inline-block; padding:7px 12px; border:1px solid var(--line); border-radius:8px; background:var(--card); color:var(--fg); font-size:13px; cursor:pointer; }
.btn.primary { border-color:var(--accent); color:#fff; background:var(--accent); }
.viewer { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:10px; }
.viewer img { max-width:100%; height:auto; display:block; margin:0 auto; }
.viewer video, .viewer audio { width:100%; max-width:100%; display:block; }
.viewer iframe { width:100%; height:78vh; border:0; background:#fff; }
pre.text { margin:0; padding:12px; overflow:auto; max-height:78vh; background:var(--bg); border-radius:8px; font:12px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; white-space:pre-wrap; word-break:break-word; }
.meta { color:var(--dim); font-size:12px; margin-top:8px; }
`

/** One HTML response. `body` is already escaped where it needs to be. */
function sendPage(req, res, status, html, csp = PAGE_CSP) {
  res.writeHead(status, { ...PAGE_HEADERS, 'content-type': 'text/html; charset=utf-8', 'content-length': Buffer.byteLength(html), 'content-security-policy': csp })
  res.end(req.method === 'HEAD' ? undefined : html)
}

function shell(title, inner) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body>${inner}</body></html>`
}

function errorPage(title, message) {
  return shell(title, `<h1>${escapeHtml(title)}</h1><p class="sub">${escapeHtml(message)}</p><div class="err">请求被拒绝或目标不可用。</div>`)
}

/**
 * Build the three browser routes.
 * @param {{ service: any, config: any, logger?: any }} deps
 */
export function createBrowserRoutes({ service, config, logger }) {
  const warn = (message) => { try { logger?.warn?.(message) } catch { /* ignore */ } }
  const deny = config.deny

  /**
   * The folder `/browse` opens first: the first allowed root that is not the
   * upload inbox (an empty inbox is a poor landing page), else the first root.
   */
  async function defaultRootIndex(roots) {
    let inbox
    try { inbox = await realpath(config.inboxDir) } catch { return 0 }
    const index = roots.findIndex(root => root !== inbox)
    return index === -1 ? 0 : index
  }

  /**
   * Locate one entry from a client-supplied relative path.
   * @returns {Promise<{ ok: true, real: string, root: string, rel: string, index: number, info: import('node:fs').Stats }
   *                 | { ok: false, status: number, reason: string }>}
   */
  async function locate(raw, rawRoot) {
    const { roots } = await service.roots(undefined)
    if (roots.length === 0) return { ok: false, status: 404, reason: '没有可浏览的目录，请先在配置里设置 roots' }
    const index = rawRoot === undefined || rawRoot === null || rawRoot === ''
      ? await defaultRootIndex(roots)
      : Number(rawRoot)
    if (!Number.isInteger(index) || index < 0 || index >= roots.length) return { ok: false, status: 403, reason: 'root 参数无效' }
    const root = roots[index]
    const value = typeof raw === 'string' ? raw.trim() : ''
    if (value.includes('\0')) return { ok: false, status: 400, reason: '路径无效' }
    if (value.startsWith('/') || value.startsWith('~') || /^[A-Za-z]:[\\/]/.test(value)) return { ok: false, status: 403, reason: '只接受允许目录下的相对路径' }
    const segments = value.split('/').filter(part => part !== '' && part !== '.')
    if (segments.includes('..')) return { ok: false, status: 403, reason: '不允许 .. 路径' }
    let real
    try { real = await realpath(join(root, ...segments)) } catch { return { ok: false, status: 404, reason: '没有这个文件或目录' } }
    // A symlink that points outside the root is refused here, not followed.
    if (!isInside(root, real)) return { ok: false, status: 403, reason: '路径跳到允许目录之外' }
    const allowed = checkAllowed(real, roots, deny)
    if (!allowed.ok) return { ok: false, status: 403, reason: `不允许访问：${allowed.reason}` }
    let info
    try { info = await stat(real) } catch { return { ok: false, status: 404, reason: '没有这个文件或目录' } }
    if (!info.isDirectory() && !info.isFile()) return { ok: false, status: 403, reason: '不是普通文件或目录' }
    return { ok: true, real, root, index, rel: relative(root, real).split(sep).join('/'), info }
  }

  /** Every name in one directory (folders and all files), each checked. */
  async function listAll(realDir, roots) {
    const dirents = await readdir(realDir, { withFileTypes: true })
    const entries = []
    let skipped = 0
    for (const dirent of dirents) {
      if (entries.length >= LIST_LIMIT) { skipped += 1; continue }
      if (dirent.isSymbolicLink()) { skipped += 1; continue }
      if (!dirent.isDirectory() && !dirent.isFile()) { skipped += 1; continue }
      const full = join(realDir, dirent.name)
      if (!checkAllowed(full, roots, deny).ok) { skipped += 1; continue }
      let info
      try { info = await stat(full) } catch { skipped += 1; continue }
      entries.push({
        name: dirent.name,
        dir: dirent.isDirectory(),
        size: dirent.isDirectory() ? undefined : info.size,
        mtime: info.mtime,
        kind: dirent.isDirectory() ? undefined : previewKindOf(dirent.name),
        mime: dirent.isDirectory() ? undefined : mimeOf(dirent.name),
      })
    }
    return { entries, skipped }
  }

  function query(req) {
    return new URL(req.url ?? '/', 'http://x').searchParams
  }

  /** Query string for one entry, relative to its root. */
  function entryQuery(rel, index, key) {
    const params = new URLSearchParams({ [key]: rel })
    if (index !== 0) params.set('root', String(index))
    return params.toString()
  }

  function sortEntries(entries, sort, order) {
    const sign = order === 'desc' ? -1 : 1
    const key = sort === 'size' || sort === 'time' ? sort : 'name'
    const sorted = [...entries].sort((a, b) => {
      if (a.dir !== b.dir) return a.dir ? -1 : 1
      if (key === 'size') return ((a.size ?? 0) - (b.size ?? 0)) * sign
      if (key === 'time') return (a.mtime.getTime() - b.mtime.getTime()) * sign
      return a.name.localeCompare(b.name, 'zh-CN') * sign
    })
    // Folders stay on top whatever the order, like a file manager.
    return sorted
  }

  async function browse(req, res) {
    const params = query(req)
    const sortParam = params.get('sort') ?? 'name'
    const orderParam = params.get('order') ?? (sortParam === 'name' ? 'asc' : 'desc')
    const sort = ['name', 'size', 'time'].includes(sortParam) ? sortParam : 'name'
    const order = orderParam === 'asc' ? 'asc' : 'desc'
    const located = await locate(params.get('dir'), params.get('root'))
    if (!located.ok) { sendPage(req, res, located.status, errorPage('打不开这个目录', located.reason)); return }
    if (!located.info.isDirectory()) {
      res.writeHead(302, { ...PAGE_HEADERS, location: `/view?${entryQuery(located.rel, located.index, 'path')}` })
      res.end()
      return
    }
    const { roots } = await service.roots(undefined)
    let listing
    try { listing = await listAll(located.real, roots) } catch (error) {
      warn(`dsh-fileshare: browse ${located.real} failed: ${error instanceof Error ? error.message : String(error)}`)
      sendPage(req, res, 500, errorPage('读不了这个目录', '服务器读取目录失败。'))
      return
    }
    const entries = sortEntries(listing.entries, sort, order)
    const segments = located.rel === '' ? [] : located.rel.split('/')
    const crumbs = [`<a href="/browse?${entryQuery('', located.index, 'dir')}">${escapeHtml(located.root.split(sep).pop() ?? located.root)}</a>`]
    for (let i = 0; i < segments.length; i++) {
      const rel = segments.slice(0, i + 1).join('/')
      crumbs.push('<span class="sep">/</span>', `<a href="/browse?${entryQuery(rel, located.index, 'dir')}">${escapeHtml(segments[i])}</a>`)
    }
    const up = segment => {
      const q = new URLSearchParams({ sort, order })
      if (located.index !== 0) q.set('root', String(located.index))
      if (segment !== undefined) q.set('dir', segment)
      return `/browse?${q.toString()}`
    }
    const parent = segments.length === 0 ? undefined : segments.slice(0, -1).join('/')
    const sortLink = (key) => {
      const nextOrder = sort === key && order === 'asc' ? 'desc' : sort === key ? 'asc' : 'asc'
      const q = new URLSearchParams({ sort: key, order: nextOrder })
      if (located.index !== 0) q.set('root', String(located.index))
      if (located.rel !== '') q.set('dir', located.rel)
      return `<a class="chip" href="/browse?${q.toString()}">${{ name: '名称', size: '大小', time: '时间' }[key]}${sort === key ? (order === 'asc' ? ' ↑' : ' ↓') : ''}</a>`
    }

    const rows = entries.map((entry) => {
      const rel = located.rel === '' ? entry.name : `${located.rel}/${entry.name}`
      if (entry.dir) {
        return `<tr><td class="ico"><span class="badge">${iconFor(entry.name, true)}</span></td>`
          + `<td class="name"><a href="/browse?${entryQuery(rel, located.index, 'dir')}">${escapeHtml(entry.name)}/</a></td>`
          + `<td class="num">—</td><td class="num">${humanTime(entry.mtime)}</td></tr>`
      }
      const view = `/view?${entryQuery(rel, located.index, 'path')}${located.rel === '' ? '' : `&dir=${encodeURIComponent(located.rel)}`}`
      const thumb = entry.kind === 'image'
        ? `<a href="${view}"><img loading="lazy" src="/file?${entryQuery(rel, located.index, 'path')}" alt=""></a>`
        : `<span class="badge">${iconFor(entry.name, false)}</span>`
      return `<tr><td class="ico">${thumb}</td>`
        + `<td class="name"><a href="${view}">${escapeHtml(entry.name)}</a></td>`
        + `<td class="num">${humanSize(entry.size)}</td><td class="num">${humanTime(entry.mtime)}</td></tr>`
    }).join('')

    const rootSwitch = roots.length > 1
      ? `<span class="spacer"></span>${roots.map((root, i) => `<a class="chip" data-on="${i === located.index ? 'true' : 'false'}" href="/browse?root=${i}">${escapeHtml(root.split(sep).pop() ?? root)}</a>`).join(' ')}`
      : ''

    const inner = `<h1>文件浏览</h1><p class="sub">${escapeHtml(located.root)}</p>`
      + `<div class="crumbs">${crumbs.join('')}</div>`
      + `<div class="toolbar">${parent === undefined ? '' : `<a class="btn" href="${up(parent)}">↑ 返回上级</a>`}`
      + `${sortLink('name')}${sortLink('size')}${sortLink('time')}`
      + `<span class="spacer"></span><a class="chip" href="/browse?${entryQuery(located.rel, located.index, 'dir')}">刷新</a>${rootSwitch}</div>`
      + (entries.length === 0
        ? '<div class="empty">这个目录是空的（或其中的文件都被拒绝规则过滤了）。</div>'
        : `<table><thead><tr><th></th><th>名称</th><th class="num">大小</th><th class="num">修改时间</th></tr></thead><tbody>${rows}</tbody></table>`)
      + `<p class="meta">${entries.length} 项${listing.skipped > 0 ? ` · 跳过 ${listing.skipped} 项（符号链接、拒绝规则或非普通文件）` : ''}${entries.length >= LIST_LIMIT ? ` · 只显示前 ${LIST_LIMIT} 项` : ''}</p>`
    sendPage(req, res, 200, shell('文件浏览', inner))
  }

  async function view(req, res) {
    const params = query(req)
    // A player that asks for bytes with a Range header gets the file itself, so
    // /view?path=<video> can also be used directly as a media URL.
    if (typeof req.headers.range === 'string') { await file(req, res); return }
    const located = await locate(params.get('path'), params.get('root'))
    if (!located.ok) { sendPage(req, res, located.status, errorPage('打不开这个文件', located.reason)); return }
    if (located.info.isDirectory()) {
      res.writeHead(302, { ...PAGE_HEADERS, location: `/browse?${entryQuery(located.rel, located.index, 'dir')}` })
      res.end()
      return
    }
    const name = located.rel.split('/').pop() ?? located.rel
    const ext = extname(name).toLowerCase()
    const kind = previewKindOf(name)
    const fileQuery = entryQuery(located.rel, located.index, 'path')
    const fileUrl = `/file?${fileQuery}`
    const downloadUrl = `/file?${fileQuery}&download=1`
    const dirRel = located.rel.includes('/') ? located.rel.slice(0, located.rel.lastIndexOf('/')) : ''
    const backUrl = `/browse?${entryQuery(dirRel, located.index, 'dir')}`

    let body
    if (kind === 'image') {
      body = `<div class="viewer"><img src="${fileUrl}" alt="${escapeHtml(name)}"></div>`
    } else if (kind === 'video') {
      body = `<div class="viewer"><video controls preload="metadata" src="${fileUrl}"></video></div>`
    } else if (kind === 'audio') {
      body = `<div class="viewer"><audio controls src="${fileUrl}"></audio></div>`
    } else if (ext === '.pdf') {
      body = `<div class="viewer"><iframe src="${fileUrl}" title="${escapeHtml(name)}"></iframe></div>`
    } else if (TEXT_EXTENSIONS.has(ext)) {
      const shown = await readTextHead(located.real, located.info.size)
      if (!shown.ok) {
        body = `<div class="err">读不了这个文件：${escapeHtml(shown.reason)}</div>`
      } else {
        body = `<div class="viewer"><pre class="text">${escapeHtml(shown.text)}</pre></div>`
          + (shown.truncated ? `<p class="meta">内容较大，只显示前 ${humanSize(TEXT_LIMIT)}。</p>` : '')
      }
    } else {
      body = `<div class="empty">这类文件（${escapeHtml(ext || '无扩展名')}）不能直接预览，请下载后查看。</div>
        <p style="margin-top:12px"><a class="btn primary" href="${downloadUrl}">下载 ${escapeHtml(name)}</a></p>`
    }

    const inner = `<h1>${escapeHtml(name)}</h1><p class="sub">${escapeHtml(located.rel)} · ${humanSize(located.info.size)} · ${humanTime(located.info.mtime)}</p>`
      + `<div class="actions"><a class="btn primary" href="${downloadUrl}">下载</a><a class="btn" href="${backUrl}">返回上级</a>`
      + `<button class="btn" type="button" onclick="copyLink(this)">复制直链</button></div>`
      + body
      + `<script>function copyLink(b){var u=location.origin+${JSON.stringify(fileUrl)};var done=function(){b.textContent='已复制';setTimeout(function(){b.textContent='复制直链'},1500)};if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(u).then(done,function(){prompt('复制这个链接',u)})}else{prompt('复制这个链接',u)}}</script>`
    sendPage(req, res, 200, shell(name, inner), VIEW_CSP)
  }

  /** First bytes of a text file, for the preview. */
  async function readTextHead(real, size) {
    let handle
    try {
      handle = await open(real, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      const info = await handle.stat()
      if (!info.isFile()) return { ok: false, reason: '目标不再是普通文件' }
      const length = Math.min(info.size, TEXT_LIMIT)
      const buffer = Buffer.alloc(length)
      if (length > 0) await handle.read(buffer, 0, length, 0)
      return { ok: true, text: buffer.toString('utf8'), truncated: size > TEXT_LIMIT }
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : String(error) }
    } finally {
      if (handle !== undefined) await handle.close().catch(() => undefined)
    }
  }

  async function file(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('allow', 'GET, HEAD')
      sendPage(req, res, 405, errorPage('不支持', 'method not allowed'))
      return
    }
    const params = query(req)
    const located = await locate(params.get('path'), params.get('root'))
    if (!located.ok) { sendPage(req, res, located.status, errorPage('打不开这个文件', located.reason)); return }
    if (located.info.isDirectory()) { sendPage(req, res, 403, errorPage('这是目录', '目录不能直接下载，请打包后再分享。')); return }
    const name = located.rel.split('/').pop() ?? located.rel
    const type = mimeOf(name)
    const inline = INLINE_TYPES.has(type)
    const forceDownload = params.get('download') === '1'
    let handle
    try {
      handle = await open(located.real, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      const info = await handle.stat()
      if (!info.isFile()) { await handle.close(); sendPage(req, res, 410, errorPage('文件已不在', '目标不再是普通文件。')); return }
      const plan = planFileResponse(req, {
        size: info.size,
        mtime: info.mtime,
        type,
        name,
        inline: inline && !forceDownload,
        extraHeaders: {
          // Preview pages embed their own media: same-origin framing only.
          'x-frame-options': 'SAMEORIGIN',
          'content-security-policy': inline && !forceDownload
            ? "default-src 'none'; img-src 'self'; media-src 'self'; frame-ancestors 'self'"
            : `${FILE_CSP}; frame-ancestors 'self'`,
        },
      })
      res.writeHead(plan.status, plan.headers)
      if (plan.status === 416) res.end()
      else await streamBytes(req, res, handle, plan.range)
      await handle.close()
    } catch (error) {
      if (handle !== undefined) await handle.close().catch(() => undefined)
      warn(`dsh-fileshare: file ${located.rel} failed: ${error instanceof Error ? error.message : String(error)}`)
      if (res.headersSent) { res.destroy(); return }
      sendPage(req, res, 500, errorPage('出错了', '读取文件失败。'))
    }
  }

  return [
    { kind: 'exact', path: '/browse', handler: browse },
    { kind: 'exact', path: '/view', handler: view },
    { kind: 'exact', path: '/file', handler: file },
  ]
}
