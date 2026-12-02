/**
 * Media support shared by the public download route (`public.js`) and the
 * logged-in preview routes (`manage.js`):
 *
 *   - one MIME table, including the video / audio / image types a browser can
 *     play or show inline;
 *   - `planFileResponse`: status + headers for a GET or HEAD, honouring a
 *     single `Range` request (206 / 416 / plain 200) so a `<video>` can seek;
 *   - `streamBytes`: the body, from a file handle the caller already opened;
 *   - `listDir`, `recentMedia`: what the page offers for quick playback;
 *   - `paneKindOf` / `previewTypeOf`: text-like files (logs, JSON, YAML,
 *     source code) the page shows as plain text.
 *
 * Nothing here decides *whether* a file may be read: callers resolve the path
 * through `paths.js` (roots, deny list, realpath) and open it with `O_NOFOLLOW`
 * before asking for headers.
 *
 * @module dsh-host-fileshare/media
 */

import { createReadStream } from 'node:fs'
import { readdir, realpath, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'

import { checkAllowed } from './paths.js'

/** Extension → content type. Anything missing is `application/octet-stream`. */
export const MIME = {
  '.txt': 'text/plain; charset=utf-8', '.log': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.json': 'application/json', '.pdf': 'application/pdf',
  '.zip': 'application/zip', '.gz': 'application/gzip', '.tgz': 'application/gzip', '.tar': 'application/x-tar',
  '.7z': 'application/x-7z-compressed',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif',
  '.mp4': 'video/mp4', '.m4v': 'video/x-m4v', '.webm': 'video/webm', '.mov': 'video/quicktime', '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.flac': 'audio/flac',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

/** Video types: what the page offers a `<video>` player for. */
export const VIDEO_TYPES = new Set(['video/mp4', 'video/x-m4v', 'video/webm', 'video/quicktime', 'video/ogg'])
/** Audio types. */
export const AUDIO_TYPES = new Set(['audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg', 'audio/flac'])
/** Image types a browser renders as a picture (never SVG: it can carry script). */
export const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'])

/**
 * Types that may be served `inline`; everything else stays an attachment.
 * SVG, HTML and octet-stream are deliberately absent.
 */
export const INLINE_TYPES = new Set([
  ...VIDEO_TYPES, ...AUDIO_TYPES, ...IMAGE_TYPES,
  'text/plain; charset=utf-8', 'text/csv; charset=utf-8', 'application/pdf',
])

/** Headers every served file carries. */
export const SECURITY_HEADERS = {
  'cache-control': 'no-store, no-transform',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'x-robots-tag': 'noindex, nofollow',
}

/** CSP for a served file: nothing may run, media and images from this origin only. */
export const FILE_CSP = "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox"

/**
 * Text-like files the page's preview pane shows as plain text. They are served
 * to the page as `text/plain` (never as HTML or script), with `nosniff` and the
 * sandbox CSP, so an `.html` or `.js` file is only ever read, never run.
 */
export const TEXT_PREVIEW_EXTS = new Set([
  '.txt', '.log', '.md', '.csv', '.tsv', '.json', '.jsonl', '.ndjson', '.yml', '.yaml', '.toml', '.ini', '.conf', '.cfg',
  '.xml', '.html', '.htm', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.css', '.sh', '.py', '.go', '.rs', '.java',
  '.sql', '.diff', '.patch', '.srt', '.vtt',
])
/** The type every text preview is served as. */
export const TEXT_PREVIEW_TYPE = 'text/plain; charset=utf-8'

const DIRECTORY_SKIP = new Set(['node_modules', '.git', '.svn', '.hg', '.pnpm', '.cache', '.next', '__pycache__'])

/** Content type of a file name (never a server path: only the extension is read). */
export function mimeOf(name) {
  return MIME[extname(name).toLowerCase()] ?? 'application/octet-stream'
}

/** `video` | `audio` | `image` | undefined for a content type. */
export function mediaKind(type) {
  if (VIDEO_TYPES.has(type)) return 'video'
  if (AUDIO_TYPES.has(type)) return 'audio'
  if (IMAGE_TYPES.has(type)) return 'image'
  return undefined
}

/** Content type of a file name when it is media the page can preview, else undefined. */
export function previewKindOf(name) {
  return mediaKind(mimeOf(name))
}

/** `video` | `audio` | `image` | `text` | undefined: how the page's pane shows a file name. */
export function paneKindOf(name) {
  return previewKindOf(name) ?? (TEXT_PREVIEW_EXTS.has(extname(name).toLowerCase()) ? 'text' : undefined)
}

/**
 * Content type to serve a file to the page's preview as, or undefined when the
 * page may not preview it. Text-like files always go out as `text/plain`.
 */
export function previewTypeOf(name) {
  const kind = paneKindOf(name)
  if (kind === 'text') return TEXT_PREVIEW_TYPE
  if (kind === undefined) {
    const type = mimeOf(name)
    return INLINE_TYPES.has(type) ? type : undefined
  }
  return mimeOf(name)
}

/**
 * `Content-Disposition` value: an ASCII fallback plus the RFC 5987 UTF-8 name.
 * @param {'inline'|'attachment'} kind
 * @param {string} name
 */
export function contentDisposition(kind, name) {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`
}

/**
 * Parse a single-range `Range` header.
 * @param {unknown} header
 * @param {number} size
 * @returns {{ start: number, end: number } | null | undefined} the range, `null` when
 *   unsatisfiable, `undefined` when the header is absent or should be ignored (multiple ranges).
 */
export function parseRange(header, size) {
  if (typeof header !== 'string' || !header.startsWith('bytes=') || header.includes(',')) return undefined
  const [startText, endText] = header.slice(6).trim().split('-')
  let start
  let end
  if (startText === '') {
    const suffix = Number(endText)
    if (!Number.isInteger(suffix) || suffix <= 0) return null
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(startText)
    end = endText === '' ? size - 1 : Number(endText)
    if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) return null
    end = Math.min(end, size - 1)
  }
  if (start >= size) return null
  return { start, end }
}

/**
 * Status and headers for one file response, honouring `Range`.
 * @param {{ method?: string, headers: Record<string, unknown> }} req
 * @param {{ size: number, mtime: Date, type: string, name: string, inline: boolean, extraHeaders?: Record<string, string> }} file
 * @returns {{ status: 200|206, range: { start: number, end: number }, headers: Record<string, string|number> }
 *          | { status: 416, headers: Record<string, string|number> }}
 */
export function planFileResponse(req, { size, mtime, type, name, inline, extraHeaders = {} }) {
  const parsed = parseRange(req.headers.range, size)
  if (parsed === null) {
    return { status: 416, headers: { ...SECURITY_HEADERS, 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes */${size}`, ...extraHeaders } }
  }
  const range = parsed ?? { start: 0, end: size - 1 }
  const headers = {
    ...SECURITY_HEADERS,
    'content-type': type,
    'content-disposition': contentDisposition(inline ? 'inline' : 'attachment', name),
    'content-security-policy': FILE_CSP,
    'accept-ranges': 'bytes',
    'last-modified': mtime.toUTCString(),
    'content-length': size === 0 ? 0 : range.end - range.start + 1,
    ...extraHeaders,
  }
  if (parsed !== undefined) headers['content-range'] = `bytes ${range.start}-${range.end}/${size}`
  return { status: parsed === undefined ? 200 : 206, range, headers }
}

/**
 * Write the planned body from an already-open handle. Resolves with the byte
 * count actually sent (0 for HEAD and empty files); a client that disconnects
 * is not an error.
 */
export async function streamBytes(req, res, handle, { start, end }) {
  if (req.method === 'HEAD' || end < start) { res.end(); return 0 }
  const stream = createReadStream('', { fd: handle.fd, start, end, autoClose: false })
  let sent = 0
  stream.on('data', (chunk) => { sent += chunk.length })
  try {
    await pipeline(stream, res)
  } catch {
    // client went away mid-body: nothing to report
  }
  return sent
}

/**
 * One directory, for the page's browser: folders, media and text-like files, each
 * checked individually against the roots and the deny list.
 * @param {string} dir
 * @param {{ roots: string[], deny: readonly string[], limit?: number }} options
 */
export async function listDir(dir, { roots, deny, limit = 400 }) {
  let real
  try {
    real = await realpath(dir)
    if (!(await stat(real)).isDirectory()) return { ok: false, reason: 'not a directory' }
  } catch {
    return { ok: false, reason: 'directory not found' }
  }
  if (!checkAllowed(real, roots, deny).ok) return { ok: false, reason: 'outside every allowed directory' }
  const dirents = await readdir(real, { withFileTypes: true })
  const entries = []
  for (const dirent of dirents) {
    if (entries.length >= limit) break
    const full = join(real, dirent.name)
    const allowed = checkAllowed(full, roots, deny)
    if (!allowed.ok) continue
    if (dirent.isSymbolicLink()) continue
    if (dirent.isDirectory()) {
      if (DIRECTORY_SKIP.has(dirent.name)) continue
      entries.push({ name: dirent.name, path: full, dir: true })
      continue
    }
    if (!dirent.isFile()) continue
    const kind = paneKindOf(dirent.name)
    if (kind === undefined) continue
    let info
    try { info = await stat(full) } catch { continue }
    entries.push({ name: dirent.name, path: full, dir: false, size: info.size, mtime: info.mtime.toISOString(), kind, mime: previewTypeOf(dirent.name) })
  }
  entries.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1))
  return { ok: true, dir: real, entries }
}

/**
 * Recently modified previewable files (video, audio, image) under the roots,
 * breadth-first with a small budget so a big workspace stays cheap.
 * @param {{ roots: string[], deny: readonly string[], limit?: number, maxDepth?: number,
 *           budgetMs?: number, maxDirs?: number, kinds?: readonly string[] }} options
 */
export async function recentMedia({ roots, deny, limit = 60, maxDepth = 4, budgetMs = 500, maxDirs = 2000, kinds = ['video', 'audio', 'image'] }) {
  const wanted = new Set(kinds)
  const started = Date.now()
  const queue = roots.map(root => ({ dir: root, depth: 0 }))
  const seen = new Set()
  const found = []
  let visited = 0
  while (queue.length > 0 && found.length < limit * 4 && visited < maxDirs && Date.now() - started < budgetMs) {
    const { dir, depth } = queue.shift()
    if (seen.has(dir)) continue
    seen.add(dir)
    visited += 1
    let dirents
    try { dirents = await readdir(dir, { withFileTypes: true }) } catch { continue }
    for (const dirent of dirents) {
      const full = join(dir, dirent.name)
      if (dirent.isDirectory()) {
        if (depth >= maxDepth || DIRECTORY_SKIP.has(dirent.name) || dirent.isSymbolicLink()) continue
        if (!checkAllowed(full, roots, deny).ok) continue
        queue.push({ dir: full, depth: depth + 1 })
        continue
      }
      if (!dirent.isFile()) continue
      const kind = previewKindOf(dirent.name)
      if (kind === undefined || !wanted.has(kind)) continue
      if (!checkAllowed(full, roots, deny).ok) continue
      let info
      try { info = await stat(full) } catch { continue }
      found.push({ name: dirent.name, path: full, dir: false, size: info.size, mtime: info.mtime.toISOString(), kind, mime: mimeOf(dirent.name) })
    }
  }
  found.sort((a, b) => (a.mtime < b.mtime ? 1 : a.mtime > b.mtime ? -1 : 0))
  return { entries: found.slice(0, limit), visited, truncated: queue.length > 0 }
}
