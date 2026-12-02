// Folder links: a folder is shared as one zip built on the fly.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Writable } from 'node:stream'
import { after, before, describe, test } from 'node:test'
import { inflateRawSync } from 'node:zlib'

import { resolveConfig } from '../config.js'
import { createPublicRoutes } from '../public.js'
import { createService } from '../service.js'
import { LinkStore } from '../store.js'
import { createTools } from '../tools.js'
import { collectFolder, writeZip } from '../zip.js'

let work
let project
let server
let port
let ctx

function startServer(routes) {
  const prefixes = routes.filter(r => r.kind === 'prefix')
  const srv = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname
    const route = prefixes.filter(r => path.startsWith(`${r.path}/`)).sort((a, b) => b.path.length - a.path.length)[0]
    if (route === undefined) { res.writeHead(404); res.end(); return }
    Promise.resolve(route.handler(req, res)).catch((error) => { res.writeHead(500); res.end(String(error)) })
  })
  return new Promise(resolve => srv.listen(0, '127.0.0.1', () => resolve(srv)))
}

/** Read a zip through its central directory; check every CRC by inflating. */
function readZip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  assert.ok(eocd >= 0, 'no end of central directory')
  const count = buf.readUInt16LE(eocd + 10)
  let at = buf.readUInt32LE(eocd + 16)
  const files = new Map()
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50)
    const method = buf.readUInt16LE(at + 10)
    const crc = buf.readUInt32LE(at + 16)
    const compressed = buf.readUInt32LE(at + 20)
    const size = buf.readUInt32LE(at + 24)
    const nameLen = buf.readUInt16LE(at + 28)
    const extraLen = buf.readUInt16LE(at + 30)
    const commentLen = buf.readUInt16LE(at + 32)
    const local = buf.readUInt32LE(at + 42)
    const name = buf.subarray(at + 46, at + 46 + nameLen).toString('utf8')
    assert.equal(buf.readUInt32LE(local), 0x04034b50)
    const dataAt = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const raw = buf.subarray(dataAt, dataAt + compressed)
    const data = method === 8 ? inflateRawSync(raw) : Buffer.from(raw)
    assert.equal(data.length, size, name)
    assert.equal(crc32(data), crc, `crc of ${name}`)
    files.set(name, data)
    at += 46 + nameLen + extraLen + commentLen
  }
  return files
}

function crc32(data) {
  let crc = 0xffffffff
  for (const byte of data) {
    crc ^= byte
    for (let k = 0; k < 8; k++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
  }
  return (crc ^ 0xffffffff) >>> 0
}

before(async () => {
  work = await realpath(await mkdtemp(join(tmpdir(), 'fileshare-folder-')))
  project = join(work, 'project')
  const out = join(project, 'out')
  await mkdir(join(out, 'sub', 'deep'), { recursive: true })
  await mkdir(join(out, 'node_modules', 'pkg'), { recursive: true })
  await mkdir(join(out, '.git'), { recursive: true })
  await mkdir(join(work, 'outside'), { recursive: true })
  await writeFile(join(out, 'report.txt'), 'hello report\n'.repeat(200))
  await writeFile(join(out, 'clip.mp4'), Buffer.alloc(5000, 9))
  await writeFile(join(out, 'sub', '报告.md'), '# 中文名\n')
  await writeFile(join(out, 'sub', 'deep', 'empty.txt'), '')
  await writeFile(join(out, '.env'), 'SECRET=1')
  await writeFile(join(out, 'sub', 'id_rsa'), 'KEY')
  await writeFile(join(out, 'node_modules', 'pkg', 'index.js'), 'x')
  await writeFile(join(out, '.git', 'config'), '[core]')
  await writeFile(join(work, 'outside', 'passwd'), 'nope')
  await symlink(join(work, 'outside', 'passwd'), join(out, 'sub', 'escape'))
  await mkdir(join(project, 'empty'), { recursive: true })

  const config = resolveConfig({ dshHome: join(work, 'home'), roots: [project], publicBaseUrl: 'https://files.example.com' })
  const store = new LinkStore({ file: config.stateFile, maxActiveLinks: config.maxActiveLinks, keepExpiredMs: config.keepExpiredMs })
  ctx = { config, store, service: createService({ config, store }) }
  server = await startServer(createPublicRoutes({ store, deny: config.deny }))
  port = server.address().port
})

after(async () => {
  server?.close()
  await rm(work, { recursive: true, force: true })
})

const local = link => `http://127.0.0.1:${port}${link.path}`

describe('folder links', () => {
  test('collectFolder skips symlinks, denied names and rebuildable folders', async () => {
    const collected = await collectFolder(join(project, 'out'), { roots: [project], deny: ctx.config.deny })
    assert.deepEqual(collected.files.map(file => file.rel), ['clip.mp4', 'report.txt', 'sub/deep/empty.txt', 'sub/报告.md'])
    assert.equal(collected.bytes, 5000 + 2600 + 0 + Buffer.byteLength('# 中文名\n'))
  })

  test('a folder link downloads a valid zip with the same files', async () => {
    const created = await ctx.service.createDownload({ path: join(project, 'out'), by: 'test', maxDownloads: 2 })
    assert.equal(created.name, 'out.zip')
    assert.equal(created.dir, true)
    assert.equal(created.fileCount, 4)
    assert.match(created.url, /^https:\/\/files\.example\.com\/api\/fileshare\/d\/[A-Za-z0-9_-]{32}\/out\.zip$/)

    const head = await fetch(local(created), { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.equal(head.headers.get('content-type'), 'application/zip')
    assert.equal(head.headers.get('accept-ranges'), 'none')
    assert.match(head.headers.get('content-disposition'), /^attachment; filename="out\.zip"/)
    assert.equal(head.headers.get('x-fileshare-files'), '4')

    const response = await fetch(local(created), { headers: { range: 'bytes=10-20' } })
    assert.equal(response.status, 200, 'Range is ignored for a zip built on the fly')
    const files = readZip(Buffer.from(await response.arrayBuffer()))
    assert.deepEqual([...files.keys()], ['out/clip.mp4', 'out/report.txt', 'out/sub/deep/empty.txt', 'out/sub/报告.md'])
    assert.equal(files.get('out/report.txt').toString(), 'hello report\n'.repeat(200))
    assert.equal(files.get('out/sub/报告.md').toString(), '# 中文名\n')
    assert.equal(files.get('out/clip.mp4').length, 5000)

    const [listed] = await ctx.service.list({ id: created.id })
    assert.equal(listed.downloads, 1)
    assert.equal((await fetch(local(created))).status, 200)
    assert.equal((await fetch(local(created))).status, 410, 'third download is over the limit')
  })

  test('files added later are included; a folder that is gone gives 410', async () => {
    const dir = join(project, 'later')
    await mkdir(dir)
    await writeFile(join(dir, 'a.txt'), 'a')
    const created = await ctx.service.createDownload({ path: dir, by: 'test' })
    await writeFile(join(dir, 'b.txt'), 'b')
    const files = readZip(Buffer.from(await (await fetch(local(created))).arrayBuffer()))
    assert.deepEqual([...files.keys()], ['later/a.txt', 'later/b.txt'])
    await rm(dir, { recursive: true })
    assert.equal((await fetch(local(created))).status, 410)
  })

  test('empty, denied and outside folders are refused', async () => {
    await assert.rejects(ctx.service.createDownload({ path: join(project, 'empty'), by: 'test' }), /no file that may be shared/)
    await assert.rejects(ctx.service.createDownload({ path: join(project, 'out', '.git'), by: 'test' }), /deny pattern/)
    await assert.rejects(ctx.service.createDownload({ path: join(work, 'outside'), by: 'test' }), /outside every allowed/)
  })

  test('file_share accepts a folder and says so', async () => {
    const tools = createTools({ service: ctx.service, cwdOf: async () => project })
    const share = tools.find(t => t.name === 'file_share')
    const out = await share.execute({ path: 'out/sub' }, { agent: {} })
    assert.equal(out.file, 'sub.zip')
    assert.equal(out.folder, true)
    assert.equal(out.files, 2)
    assert.match(share.description, /folder is downloaded as one \.zip/)
  })

  test('writeZip stops when the client goes away', async () => {
    const collected = await collectFolder(join(project, 'out'), { roots: [project], deny: ctx.config.deny })
    let written = 0
    const sink = new Writable({
      highWaterMark: 16,
      write(chunk, _enc, done) {
        written += chunk.length
        if (written > 100) { this.destroy(); return }
        done()
      },
    })
    sink.on('error', () => undefined)
    await assert.rejects(writeZip(sink, collected.files), /went away|destroyed|write after|premature/i)
  })
})
