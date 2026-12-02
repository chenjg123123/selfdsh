/**
 * Data source of the page: the host plugin's logged-in routes under
 * `/api/fileshare` (see host-fileshare/manage.js). POSTs carry the
 * `x-dsh-fileshare: 1` header the host requires.
 */

export const ROUTE_BASE = '/api/fileshare'

export type LinkKind = 'download' | 'upload'
export type LinkState = 'active' | 'expired' | 'revoked' | 'used-up'

export interface ReceivedFile {
  readonly name: string
  readonly size: number
  readonly sha256: string
  readonly at: string
}

export interface LinkView {
  readonly id: string
  readonly kind: LinkKind
  readonly state: LinkState
  readonly name: string
  readonly path: string
  readonly createdAt: string
  readonly expiresAt: string
  readonly by: string
  readonly note?: string
  readonly revokedAt?: string
  readonly size?: number
  readonly downloads?: number
  readonly maxDownloads?: number | null
  readonly lastAccessAt?: string
  readonly maxFiles?: number
  readonly maxBytes?: number
  readonly receivedBytes?: number
  readonly files?: readonly ReceivedFile[]
  /** A folder shared as a zip built when downloaded. */
  readonly dir?: boolean
  readonly fileCount?: number
}

export interface Overview {
  readonly generatedAt: string
  readonly base: string | null
  readonly baseSource: 'config' | 'browser' | 'none'
  readonly roots: readonly string[]
  readonly droppedRoots: readonly { path: string; reason: string }[]
  readonly defaults: {
    readonly downloadTtlMinutes: number
    readonly downloadMaxTtlMinutes: number
    readonly uploadTtlMinutes: number
    readonly uploadMaxTtlMinutes: number
    readonly uploadMaxFiles: number
    readonly uploadMaxMb: number
    readonly inboxDir: string
  }
  readonly links: readonly LinkView[]
}

/** A created link: the view plus its one-time `url` (null when no public base is known) and `path`. */
export interface Created extends LinkView {
  readonly url: string | null
  /** Download links: the shared file or folder on the server (`path` is the link's URL path). */
  readonly filePath?: string
}

/** One row of the page's picker: a folder, a media file or a text-like file. */
export interface MediaEntry {
  readonly name: string
  readonly path: string
  readonly dir: boolean
  readonly size?: number
  readonly mtime?: string
  readonly kind?: 'video' | 'audio' | 'image' | 'text'
  readonly mime?: string
}

export interface BrowseResult {
  readonly dir: string
  readonly roots: readonly string[]
  readonly entries: readonly MediaEntry[]
}

export interface RecentResult {
  readonly roots: readonly string[]
  readonly entries: readonly MediaEntry[]
  readonly truncated: boolean
}

/** What the page opens a player for. */
export type PreviewKind = 'video' | 'audio' | 'image'

export interface PreviewItem {
  readonly name: string
  readonly path: string
  readonly url: string
  readonly kind: PreviewKind
}

const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v', '.ogv'] as const

/** Whether a file name looks like a video (the host checks the real type again). */
export function isVideoName(name: string): boolean {
  const lower = name.toLowerCase()
  return VIDEO_EXTENSIONS.some(extension => lower.endsWith(extension))
}

const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.ogg', '.oga', '.flac'] as const
const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif'] as const

/** Same list as the host's TEXT_PREVIEW_EXTS (media.js): served to the pane as plain text. */
const TEXT_EXTENSIONS = [
  '.txt', '.log', '.md', '.csv', '.tsv', '.json', '.jsonl', '.ndjson', '.yml', '.yaml', '.toml', '.ini', '.conf', '.cfg',
  '.xml', '.html', '.htm', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.css', '.sh', '.py', '.go', '.rs', '.java',
  '.sql', '.diff', '.patch', '.srt', '.vtt',
] as const

/** Which player to open for a file name; the host refuses anything not inline-safe. */
export function previewKindOfName(name: string): PreviewKind {
  const lower = name.toLowerCase()
  if (AUDIO_EXTENSIONS.some(extension => lower.endsWith(extension))) return 'audio'
  if (IMAGE_EXTENSIONS.some(extension => lower.endsWith(extension))) return 'image'
  return 'video'
}

/** What the right-hand preview pane shows a file as: streamed media, fetched
 * text, or nothing (binary formats are not pulled into the page at all). */
export type PaneKind = 'video' | 'audio' | 'image' | 'text' | 'binary'

export function paneKindOfName(name: string): PaneKind {
  const lower = name.toLowerCase()
  if (isVideoName(name)) return 'video'
  if (AUDIO_EXTENSIONS.some(extension => lower.endsWith(extension))) return 'audio'
  if (IMAGE_EXTENSIONS.some(extension => lower.endsWith(extension))) return 'image'
  if (TEXT_EXTENSIONS.some(extension => lower.endsWith(extension))) return 'text'
  return 'binary'
}

/** Same-origin stream of one allowed file, used as a `<video>` source. */
export function mediaUrl(path: string): string {
  return `${ROUTE_BASE}/media?path=${encodeURIComponent(path)}`
}

/** `dir` + `name`, without doubling the separator. */
export function joinPath(dir: string, name: string): string {
  return `${dir.replace(/[\\/]+$/, '')}/${name}`
}

export function browse(dir?: string): Promise<BrowseResult> {
  const query = dir === undefined || dir === '' ? '' : `?dir=${encodeURIComponent(dir)}`
  return call<BrowseResult>(`browse${query}`)
}

export function recentMedia(): Promise<RecentResult> {
  return call<RecentResult>('recent')
}

export class SourceError extends Error {
  readonly status: number | undefined
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'SourceError'
    this.status = status
  }
}

async function call<T>(path: string, payload?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${ROUTE_BASE}/${path}`, payload === undefined
      ? { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' }, signal }
      : {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { accept: 'application/json', 'content-type': 'application/json', 'x-dsh-fileshare': '1' },
          body: JSON.stringify(payload),
          signal,
        })
  } catch (error) {
    throw new SourceError(error instanceof Error ? error.message : String(error))
  }
  const text = await response.text()
  let body: unknown
  try { body = text.trim() === '' ? undefined : JSON.parse(text) } catch { body = undefined }
  if (!response.ok) {
    const message = (body as { error?: { message?: unknown } } | undefined)?.error?.message
    throw new SourceError(typeof message === 'string' ? message : `HTTP ${response.status}`, response.status)
  }
  return body as T
}

export function fetchOverview(signal?: AbortSignal): Promise<Overview> {
  return call<Overview>('links', undefined, signal)
}

export function hello(): Promise<{ base: string | null }> {
  return call('hello', {})
}

export function createDownload(input: { path: string; ttlMinutes: number; maxDownloads?: number; note?: string }): Promise<Created> {
  return call<Created>('create', { kind: 'download', ...input })
}

export function createUpload(input: { dir?: string; ttlMinutes: number; maxFiles?: number; maxMb?: number; note?: string }): Promise<Created> {
  return call<Created>('create', { kind: 'upload', ...input })
}

export function revoke(id: string): Promise<LinkView> {
  return call<LinkView>('revoke', { id })
}

/**
 * Put one file through an upload link made by this page (the same route a
 * recipient's browser or `curl -T` uses). Reports progress; resolves with the
 * name the server saved it under, rejects with the server's own message.
 */
export function uploadFile(link: Created, file: File, onProgress: (sent: number) => void): Promise<{ name: string; size: number }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', `${link.path}${encodeURIComponent(file.name)}`)
    xhr.upload.onprogress = (event) => { onProgress(event.loaded) }
    xhr.onerror = () => reject(new SourceError('network error'))
    xhr.onload = () => {
      let body: { ok?: boolean; name?: string; size?: number; error?: string } | undefined
      try { body = JSON.parse(xhr.responseText) as typeof body } catch { body = undefined }
      if (xhr.status >= 200 && xhr.status < 300 && body?.ok === true) resolve({ name: body.name ?? file.name, size: body.size ?? file.size })
      else reject(new SourceError(body?.error ?? `HTTP ${xhr.status}`, xhr.status))
    }
    xhr.send(file)
  })
}

/** Write text to the clipboard; false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
