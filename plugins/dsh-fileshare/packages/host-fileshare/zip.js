/**
 * Share a whole folder: walk it with the same rules as a single file (allowed
 * root, deny list, no symlinks) and stream it as a `.zip` built on the fly, so
 * nothing is packed to disk first and the download starts at once.
 *
 * The zip uses data descriptors (sizes after each file), UTF-8 names, deflate
 * for text-like files and "store" for files that are already compressed. It
 * stays inside the classic zip limits (no ZIP64): at most `MAX_ZIP_ENTRIES`
 * files and `MAX_ZIP_BYTES` in total, checked when the link is made and again
 * when it is downloaded.
 *
 * @module dsh-host-fileshare/zip
 */

import { constants, createReadStream } from 'node:fs'
import { open, readdir, stat } from 'node:fs/promises'
import { extname, join, relative, sep } from 'node:path'
import { Transform, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import * as zlib from 'node:zlib'

import { checkAllowed } from './paths.js'

/** Most files one folder link may hold (the classic zip limit is 65535). */
export const MAX_ZIP_ENTRIES = 20000
/** Most bytes (before compression) one folder link may hold: under 4 GiB, so no ZIP64. */
export const MAX_ZIP_BYTES = 3.9 * 1024 * 1024 * 1024

/** Folders never walked into: rebuildable and usually huge. */
const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', '.pnpm', '.cache', '.next', '__pycache__', '.venv'])

/** Already compressed: deflating them again only costs CPU. */
const STORED = new Set([
  '.zip', '.gz', '.tgz', '.bz2', '.xz', '.zst', '.7z', '.rar',
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.heic',
  '.mp4', '.m4v', '.mov', '.webm', '.mkv', '.mp3', '.m4a', '.ogg', '.oga', '.flac', '.aac',
  '.pdf', '.docx', '.xlsx', '.pptx', '.jar', '.apk', '.woff', '.woff2',
])

// ---------------------------------------------------------------------------
// crc32: zlib.crc32 on Node >= 22.2, a table otherwise.

let crcTable
function crc32Fallback(chunk, value = 0) {
  if (crcTable === undefined) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c >>> 0
    }
  }
  let crc = (value ^ 0xffffffff) >>> 0
  for (let i = 0; i < chunk.length; i++) crc = crcTable[(crc ^ chunk[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}
const crc32 = typeof zlib.crc32 === 'function' ? (chunk, value) => zlib.crc32(chunk, value) : crc32Fallback

// ---------------------------------------------------------------------------

/**
 * Every file under `dir` that may be shared, in a stable order.
 * @param {string} dir - real path of the folder
 * @param {{ roots: string[], deny: readonly string[] }} rules
 * @returns {Promise<{ files: { abs: string, rel: string, size: number, mtime: Date }[], bytes: number, skipped: number, tooMany: boolean }>}
 */
export async function collectFolder(dir, { roots, deny }) {
  const files = []
  let bytes = 0
  let skipped = 0
  let tooMany = false
  const walk = async (current) => {
    let dirents
    try { dirents = await readdir(current, { withFileTypes: true }) } catch { skipped += 1; return }
    dirents.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    for (const dirent of dirents) {
      if (tooMany) return
      const full = join(current, dirent.name)
      if (dirent.isSymbolicLink()) { skipped += 1; continue }
      if (!checkAllowed(full, roots, deny).ok) { skipped += 1; continue }
      if (dirent.isDirectory()) {
        if (SKIP_DIRS.has(dirent.name)) { skipped += 1; continue }
        await walk(full)
        continue
      }
      if (!dirent.isFile()) { skipped += 1; continue }
      let info
      try { info = await stat(full) } catch { skipped += 1; continue }
      if (files.length >= MAX_ZIP_ENTRIES) { tooMany = true; return }
      files.push({ abs: full, rel: relative(dir, full).split(sep).join('/'), size: info.size, mtime: info.mtime })
      bytes += info.size
    }
  }
  await walk(dir)
  return { files, bytes, skipped, tooMany }
}

/** Why a collected folder cannot be one zip, or undefined. */
export function folderTooBig(collected) {
  if (collected.tooMany) return `more than ${MAX_ZIP_ENTRIES} files; pack it yourself (tar czf) and share the archive`
  if (collected.bytes > MAX_ZIP_BYTES) return 'larger than 3.9 GB; pack it yourself (tar czf) and share the archive'
  if (collected.files.length === 0) return 'the folder has no file that may be shared'
  return undefined
}

function dosDateTime(date) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date()
  const year = Math.max(1980, d.getFullYear())
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  }
}

const FLAGS = 0x0008 | 0x0800 // data descriptor follows; names are UTF-8

/**
 * Stream `files` as a zip into `out` (an http response or any writable).
 * Files that vanished or turned into something else since the walk are left
 * out. Resolves with `{ entries, bytes }` written; rejects if `out` closes early.
 * @param {import('node:stream').Writable} out
 * @param {{ abs: string, rel: string, mtime: Date }[]} files
 * @param {{ prefix?: string, level?: number }} [options]
 */
export async function writeZip(out, files, { prefix = '', level = 6 } = {}) {
  let offset = 0
  const central = []
  let closed = false
  out.once?.('close', () => { closed = true })

  const write = chunk => new Promise((resolve, reject) => {
    if (closed || out.destroyed) { reject(new Error('client went away')); return }
    offset += chunk.length
    if (out.write(chunk)) resolve()
    else {
      const onDrain = () => { out.off?.('close', onClose); resolve() }
      const onClose = () => { out.off?.('drain', onDrain); reject(new Error('client went away')) }
      out.once('drain', onDrain)
      out.once('close', onClose)
    }
  })

  for (const file of files) {
    let handle
    try {
      handle = await open(file.abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      if (!(await handle.stat()).isFile()) { await handle.close(); continue }
    } catch {
      if (handle !== undefined) await handle.close().catch(() => undefined)
      continue
    }
    const name = Buffer.from(`${prefix}${file.rel}`, 'utf8')
    const method = STORED.has(extname(file.rel).toLowerCase()) || level === 0 ? 0 : 8
    const { time, date } = dosDateTime(file.mtime)
    const start = offset

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(FLAGS, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(date, 12)
    // crc and sizes (14..25) stay 0: they follow in the data descriptor
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    await write(local)
    await write(name)

    let crc = 0
    let size = 0
    let compressed = 0
    const measure = new Transform({
      transform(chunk, _enc, done) { crc = crc32(chunk, crc); size += chunk.length; done(null, chunk) },
    })
    const sink = new Writable({
      write(chunk, _enc, done) { compressed += chunk.length; write(chunk).then(() => done(), done) },
    })
    const stages = [createReadStream('', { fd: handle.fd, autoClose: false }), measure]
    if (method === 8) stages.push(zlib.createDeflateRaw({ level }))
    stages.push(sink)
    try {
      await pipeline(...stages)
    } finally {
      await handle.close().catch(() => undefined)
    }

    const descriptor = Buffer.alloc(16)
    descriptor.writeUInt32LE(0x08074b50, 0)
    descriptor.writeUInt32LE(crc >>> 0, 4)
    descriptor.writeUInt32LE(compressed, 8)
    descriptor.writeUInt32LE(size, 12)
    await write(descriptor)
    central.push({ name, method, time, date, crc: crc >>> 0, compressed, size, start })
    if (offset > 0xfffffff0) throw new Error('zip grew past 4 GiB')
  }

  const centralStart = offset
  for (const entry of central) {
    const header = Buffer.alloc(46)
    header.writeUInt32LE(0x02014b50, 0)
    header.writeUInt16LE(0x031e, 4) // made by: unix, spec 3.0
    header.writeUInt16LE(20, 6)
    header.writeUInt16LE(FLAGS, 8)
    header.writeUInt16LE(entry.method, 10)
    header.writeUInt16LE(entry.time, 12)
    header.writeUInt16LE(entry.date, 14)
    header.writeUInt32LE(entry.crc, 16)
    header.writeUInt32LE(entry.compressed, 20)
    header.writeUInt32LE(entry.size, 24)
    header.writeUInt16LE(entry.name.length, 28)
    // extra, comment, disk, internal attrs: 0
    header.writeUInt32LE((0o100644 << 16) >>> 0, 38) // regular file, rw-r--r--
    header.writeUInt32LE(entry.start, 42)
    await write(header)
    await write(entry.name)
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(central.length, 8)
  end.writeUInt16LE(central.length, 10)
  end.writeUInt32LE(offset - centralStart, 12)
  end.writeUInt32LE(centralStart, 16)
  await write(end)
  return { entries: central.length, bytes: offset }
}
