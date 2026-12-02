// The server-rendered /browse and /view pages: share buttons, nonce CSP, path checks.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'

import { createBrowserRoutes } from '../browse-page.js'
import { resolveConfig } from '../config.js'
import { createManageRoutes, requireLogin } from '../manage.js'
import { createPublicRoutes } from '../public.js'
import { createService } from '../service.js'
import { LinkStore } from '../store.js'

let work
let project
let server
let port
let loggedIn = true

function startServer(routes) {
  const exact = new Map(routes.filter(r => r.kind === 'exact').map(r => [r.path, r]))
  const prefixes = routes.filter(r => r.kind === 'prefix')
  const srv = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname
    const route = exact.get(path) ?? prefixes.filter(r => path.startsWith(`${r.path}/`)).sort((a, b) => b.path.length - a.path.length)[0]
    if (route === undefined) { res.writeHead(404); res.end(); return }
    Promise.resolve(route.handler(req, res)).catch((error) => { res.writeHead(500); res.end(String(error)) })
  })
  return new Promise(resolve => srv.listen(0, '127.0.0.1', () => resolve(srv)))
}

before(async () => {
  work = await realpath(await mkdtemp(join(tmpdir(), 'fileshare-pages-')))
  project = join(work, 'project')
  await mkdir(join(project, 'out', 'sub'), { recursive: true })
  await writeFile(join(project, 'out', 'report.txt'), 'hello\n')
  await writeFile(join(project, 'out', 'sub', 'a.json'), '{}')
  await writeFile(join(project, 'out', 'x"<b>.html'), '<script>alert(1)</script>')
  const config = resolveConfig({ dshHome: join(work, 'home'), roots: [project], publicBaseUrl: 'https://files.example.com' })
  const store = new LinkStore({ file: config.stateFile, maxActiveLinks: config.maxActiveLinks, keepExpiredMs: config.keepExpiredMs })
  const service = createService({ config, store })
  const connection = () => ({ requestRejection: () => (loggedIn ? undefined : 401) })
  server = await startServer([
    ...createPublicRoutes({ store, deny: config.deny }),
    ...createManageRoutes({ service, store, config, secure: () => false }).map(r => requireLogin(r, connection)),
    ...createBrowserRoutes({ service, config }).map(r => requireLogin(r, connection)),
  ])
  port = server.address().port
})

after(async () => {
  server?.close()
  await rm(work, { recursive: true, force: true })
})

const url = path => `http://127.0.0.1:${port}${path}`

function nonceOf(response, html) {
  const csp = response.headers.get('content-security-policy')
  const match = /script-src 'nonce-([A-Za-z0-9+/=]+)'/.exec(csp)
  assert.ok(match, csp)
  assert.equal(csp.includes("'unsafe-inline'; connect") || /script-src[^;]*unsafe-inline/.test(csp), false, 'no unsafe-inline scripts')
  assert.match(csp, /connect-src 'self'/)
  assert.ok(html.includes(`<script nonce="${match[1]}">`))
  assert.equal(html.includes('onclick='), false, 'no inline handlers')
  return match[1]
}

describe('browse / view pages', () => {
  test('/view offers a real share link, and a login-only copy', async () => {
    const response = await fetch(url('/view?path=out/report.txt'))
    assert.equal(response.status, 200)
    const html = await response.text()
    nonceOf(response, html)
    assert.ok(html.includes(`data-share="${join(project, 'out', 'report.txt')}"`))
    assert.ok(html.includes('生成分享链接'))
    assert.ok(html.includes('复制站内地址（需登录）'))
  })

  test('each page gets its own nonce', async () => {
    const a = await fetch(url('/view?path=out/report.txt'))
    const b = await fetch(url('/view?path=out/report.txt'))
    assert.notEqual(nonceOf(a, await a.text()), nonceOf(b, await b.text()))
  })

  test('/browse offers to share the folder as a zip', async () => {
    const response = await fetch(url('/browse?dir=out'))
    assert.equal(response.status, 200)
    const html = await response.text()
    nonceOf(response, html)
    assert.ok(html.includes(`data-share="${join(project, 'out')}"`))
    assert.ok(html.includes('打包分享此文件夹'))
  })

  test('file names are escaped and html files are shown as text', async () => {
    const response = await fetch(url(`/view?path=${encodeURIComponent('out/x"<b>.html')}`))
    const html = await response.text()
    assert.equal(html.includes('<b>'), false)
    assert.ok(html.includes('x&quot;&lt;b&gt;.html'))
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
  })

  test('the button\'s request makes a link that downloads without login', async () => {
    const made = await fetch(url('/api/fileshare/create'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dsh-fileshare': '1' },
      body: JSON.stringify({ kind: 'download', path: join(project, 'out'), ttlMinutes: 60 }),
    })
    assert.equal(made.status, 200)
    const created = await made.json()
    assert.equal(created.name, 'out.zip')
    assert.match(created.url, /^https:\/\/files\.example\.com\//)
    loggedIn = false
    try {
      assert.equal((await fetch(url('/view?path=out/report.txt'))).status, 401)
      const zip = await fetch(url(created.path))
      assert.equal(zip.status, 200)
      assert.equal(zip.headers.get('content-type'), 'application/zip')
    } finally {
      loggedIn = true
    }
  })

  test('traversal and absolute paths are refused', async () => {
    assert.equal((await fetch(url('/view?path=../home'))).status, 403)
    assert.equal((await fetch(url(`/view?path=${encodeURIComponent(join(project, 'out', 'report.txt'))}`))).status, 403)
  })
})
