/**
 * The 文件中转 page: share a file or folder, receive files, see and revoke
 * links, and preview files in place.
 *
 * Every common action is one press: a new link is copied to the clipboard as
 * soon as it exists; each file and folder in the lists has its own「分享」;
 * files dropped on the page go straight to the server through a temporary
 * upload link that is closed again afterwards; revoking needs no second step.
 * Each link shows in words how long it has left, and errors say what to do.
 *
 * Full URLs exist only in the answer to the create call (the host stores token
 * hashes), so the page keeps the ones it created in memory and can copy those;
 * for links made by agents it offers「重新分享」instead.
 *
 * Videos (and audio / pictures / text) play in the right-hand pane from the
 * host's logged-in `/api/fileshare/media` route, which honours Range requests.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { DragEvent, ReactNode } from 'react'

import { Glyph, GlyphTile } from './Glyphs.tsx'
import type { GlyphName } from './Glyphs.tsx'
import type { MessageKey, Translate } from './locales.ts'
import {
  SourceError, browse, copyText, createDownload, createUpload, fetchOverview, isVideoName, joinPath, mediaUrl, paneKindOfName,
  recentMedia, revoke, uploadFile,
} from './source.ts'
import type {
  BrowseResult, Created, LinkView, MediaEntry, Overview, PaneKind, PreviewItem,
} from './source.ts'

export interface FilesharePageProps {
  readonly t: Translate
}

const DOWNLOAD_TTLS = [15, 60, 1440, 10080] as const
const UPLOAD_TTLS = [30, 120, 1440] as const
const UPLOAD_SIZES = [100, 512, 2048] as const
const LIMITS = [0, 1, 5] as const
const MIB = 1024 * 1024
const SOON_MS = 10 * 60 * 1000

/** A link this page made, and whether it already went to the clipboard. */
export interface Shared {
  readonly created: Created
  readonly copied: boolean
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1 }
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  return date.toLocaleString(undefined, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** "42 分钟后失效": how long an active link has left, in words. */
function formatLeft(iso: string, t: Translate): string {
  const ms = Date.parse(iso) - Date.now()
  if (!(ms > 60000)) return t('left.now')
  const minutes = Math.ceil(ms / 60000)
  if (minutes < 60) return t('left.min', { n: minutes })
  const hours = Math.round(minutes / 60)
  if (hours < 48) return t('left.hour', { n: hours })
  return t('left.day', { n: Math.round(hours / 24) })
}

function isSoon(iso: string): boolean {
  return Date.parse(iso) - Date.now() < SOON_MS
}

/** Allowed folders from the last overview, so an error can name them. */
let knownRoots: readonly string[] = []

/** Turn the host's error into a sentence that says what to do about it. */
function describeError(error: unknown, t: Translate): string {
  const message = error instanceof Error ? error.message : String(error)
  const status = error instanceof SourceError ? error.status : undefined
  if (status === 401) return t('err.login')
  if (/outside every allowed/.test(message)) return t('err.outside', { roots: knownRoots.length > 0 ? knownRoots.join('、') : '—' })
  if (/file not found|directory not found|no existing parent/.test(message)) return t('err.notFound')
  if (/deny pattern/.test(message)) return t('err.deny')
  if (/too many active links/.test(message)) return t('err.tooMany')
  if (/larger than 3\.9 GB|more than \d+ files/.test(message)) return t('err.tooBig')
  if (/path is empty|dir is empty/.test(message)) return t('err.empty')
  if (/relative (path|dir)/.test(message)) return t('err.relative')
  if (status === undefined && /network error|failed to fetch|networkerror|load failed/i.test(message)) return t('err.network')
  if (status === 413) return t('err.capacity', { message })
  return t('error.action', { message })
}

/** Glyph, tile colour and label of one previewable kind. */
function kindLook(kind: string | undefined, t: Translate): { readonly glyph: GlyphName; readonly tone: string; readonly label: string } {
  switch (kind) {
    case 'audio': return { glyph: 'audio', tone: 'pink', label: t('preview.kind.audio') }
    case 'image': return { glyph: 'image', tone: 'orange', label: t('preview.kind.image') }
    case 'text': return { glyph: 'text', tone: 'gray', label: t('preview.kind.text') }
    case 'dir': return { glyph: 'dir', tone: 'blue', label: t('preview.kind.dir') }
    case 'binary': return { glyph: 'file', tone: 'gray', label: '' }
    default: return { glyph: 'video', tone: 'indigo', label: t('preview.kind.video') }
  }
}

function fullUrl(created: Created): string {
  return created.url ?? created.path
}

function CopyButton({ text, t, label }: { readonly text: string; readonly t: Translate; readonly label?: string }): ReactNode {
  const [done, setDone] = useState(false)
  const copy = (): void => {
    void copyText(text).then((ok) => {
      if (!ok) return
      setDone(true)
      window.setTimeout(() => setDone(false), 1600)
    })
  }
  return (
    <button type="button" className="dsf-btn dsf-btn-sm" data-tinted={done ? 'false' : 'true'} data-done={done ? 'true' : 'false'} onClick={copy}>
      {done ? <Glyph name="check" size={14} /> : null}
      {done ? t('created.copied') : (label ?? t('created.copy'))}
    </button>
  )
}

/** One pill of a one-tap choice (lifetime, count, capacity). */
function Chips({ label, value, options, onChange }: {
  readonly label: string
  readonly value: number
  readonly options: readonly { readonly value: number; readonly label: string }[]
  readonly onChange: (value: number) => void
}): ReactNode {
  return (
    <div className="dsf-field">
      <span className="dsf-label">{label}</span>
      <div className="dsf-chips" role="radiogroup" aria-label={label}>
        {options.map(option => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            className="dsf-chip"
            data-on={option.value === value ? 'true' : 'false'}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function CreatedBox({ created, copied, t, onPlay }: {
  readonly created: Created
  readonly copied?: boolean
  readonly t: Translate
  readonly onPlay?: (path: string, name: string) => void
}): ReactNode {
  const text = fullUrl(created)
  const filePath = created.filePath
  const playable = created.kind === 'download' && created.dir !== true && filePath !== undefined && isVideoName(created.name) && onPlay !== undefined
  return (
    <div className="dsf-created" role="status">
      <span className="dsf-created-title">
        <Glyph name={copied === true ? 'check' : 'link'} size={16} />
        {created.url === null ? t('created.pathOnly') : copied === true ? t('created.autoCopied') : t('created.title')}
      </span>
      <div className="dsf-created-url">
        <span className="dsf-mono">{text}</span>
        <CopyButton text={text} t={t} />
        {playable ? <button type="button" className="dsf-btn dsf-btn-sm" data-tinted="true" onClick={() => onPlay(filePath, created.name)}>{t('preview.show')}</button> : null}
        {created.url !== null && created.kind === 'upload' ? (
          <a className="dsf-btn dsf-btn-sm" data-tinted="true" href={created.url} target="_blank" rel="noreferrer noopener">{t('created.open')}</a>
        ) : null}
      </div>
      {copied === false && created.url !== null ? <span className="dsf-created-note">{t('created.copyFailed')}</span> : null}
      {created.dir === true ? <span className="dsf-created-note">{t('created.folder', { count: created.fileCount ?? 0 })}</span> : null}
      <span className="dsf-created-note">{formatLeft(created.expiresAt, t)}。{t('created.once')}</span>
    </div>
  )
}

/** What a row's「分享」did: still working, a link (copied or not), or an error. */
interface QuickState {
  readonly busy: boolean
  readonly shared?: Shared
  readonly error?: string
}

/** A row's「分享」button: one press makes a link and copies it. */
function QuickShareButton({ state, t, onShare, label }: { readonly state: QuickState | undefined; readonly t: Translate; readonly onShare: () => void; readonly label?: string }): ReactNode {
  const copied = state?.shared?.copied === true
  return (
    <button type="button" className="dsf-btn dsf-btn-sm" data-primary={copied ? 'false' : 'true'} data-done={copied ? 'true' : 'false'} disabled={state?.busy === true} onClick={onShare}>
      {copied ? <Glyph name="check" size={14} /> : <Glyph name="link" size={14} />}
      {state?.busy === true ? t('row.sharing') : copied ? t('row.shared') : (label ?? t('row.share'))}
    </button>
  )
}

/** Under a row: the link it just made (to copy again), or why it failed. */
function QuickShareResult({ state, t }: { readonly state: QuickState | undefined; readonly t: Translate }): ReactNode {
  if (state?.error !== undefined) return <div className="dsf-row-extra"><span className="dsf-error dsf-error-sm">{state.error}</span></div>
  if (state?.shared === undefined) return null
  const text = fullUrl(state.shared.created)
  return (
    <div className="dsf-row-extra dsf-row-link">
      <span className="dsf-mono">{text}</span>
      <CopyButton text={text} t={t} />
      <span className="dsf-hint">{formatLeft(state.shared.created.expiresAt, t)}</span>
    </div>
  )
}

/** One file being put on the server from the drop zone. */
interface DropItem {
  readonly name: string
  readonly size: number
  readonly sent: number
  readonly saved?: string
  readonly error?: string
}

interface DropState {
  readonly phase: 'uploading' | 'done'
  readonly items: readonly DropItem[]
  readonly dir?: string
  readonly error?: string
}

/** Drag files in, or click to pick: they go to the server at once. */
function DropZone({ t, state, onFiles, onReset }: {
  readonly t: Translate
  readonly state: DropState | undefined
  readonly onFiles: (files: File[]) => void
  readonly onReset: () => void
}): ReactNode {
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement | null>(null)
  const busy = state?.phase === 'uploading'
  const take = (list: FileList | null): void => {
    const files = list === null ? [] : Array.from(list)
    if (files.length > 0 && !busy) onFiles(files)
  }
  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    setOver(false)
    take(event.dataTransfer.files)
  }
  const done = state?.items.filter(item => item.saved !== undefined).length ?? 0
  return (
    <div className="dsf-drop-wrap">
      <div
        className="dsf-drop"
        data-over={over ? 'true' : 'false'}
        data-busy={busy ? 'true' : 'false'}
        role="button"
        tabIndex={0}
        aria-label={t('drop.title')}
        onClick={() => { if (!busy) input.current?.click() }}
        onKeyDown={(event) => { if ((event.key === 'Enter' || event.key === ' ') && !busy) { event.preventDefault(); input.current?.click() } }}
        onDragOver={(event) => { event.preventDefault(); if (!busy) setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <GlyphTile name="upload" tone="green" />
        <div className="dsf-drop-text">
          <span className="dsf-drop-title">{over ? t('drop.active') : busy ? t('drop.uploading', { done, total: state?.items.length ?? 0 }) : t('drop.title')}</span>
          <span className="dsf-hint">{t('drop.hint')}</span>
        </div>
        <input ref={input} type="file" multiple hidden onChange={(event) => { take(event.target.files); event.target.value = '' }} />
      </div>
      {state !== undefined ? (
        <div className="dsf-drop-list" role="status">
          {state.error !== undefined ? <div className="dsf-error dsf-error-sm">{state.error}</div> : null}
          {state.items.map(item => (
            <div key={item.name} className="dsf-drop-item" data-state={item.error !== undefined ? 'error' : item.saved !== undefined ? 'done' : 'sending'}>
              <span className="dsf-drop-name">{item.saved ?? item.name}</span>
              <span className="dsf-drop-size">{item.error ?? formatBytes(item.size)}</span>
              <span className="dsf-progress" aria-hidden="true"><span style={{ width: `${item.size === 0 ? (item.saved !== undefined ? 100 : 0) : Math.min(100, Math.round((item.sent / item.size) * 100))}%` }} /></span>
            </div>
          ))}
          {state.phase === 'done' && state.dir !== undefined && done > 0 ? (
            <div className="dsf-drop-done">
              <span><Glyph name="check" size={14} />{t('drop.done', { count: done, dir: state.dir })}</span>
              <button type="button" className="dsf-btn dsf-btn-sm" onClick={onReset}>{t('drop.again')}</button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/** Which element plays an item: `<video>`, `<audio>` or `<img>`. */
function PreviewMedia({ item, t }: { readonly item: PreviewItem; readonly t: Translate }): ReactNode {
  const [failure, setFailure] = useState<string | undefined>(undefined)
  /**
   * The element only says "it failed": a 401, a 404 and an unsupported codec
   * look identical from here. Ask the route again so the message can name the
   * status the server actually returned instead of blaming the format.
   */
  const onError = (): void => {
    setFailure(t('player.failed'))
    void fetch(item.url, { method: 'HEAD', headers: { range: 'bytes=0-0' } }).then(
      (response) => {
        if (response.ok) return
        setFailure(t('player.failedStatus', { status: `${String(response.status)} ${response.statusText}`.trim() }))
      },
      () => undefined,
    )
  }
  if (item.kind === 'audio') {
    return <audio className="dsf-audio" controls autoPlay src={item.url} onError={onError} />
  }
  if (item.kind === 'image') {
    return failure === undefined
      ? <img className="dsf-image" src={item.url} alt={item.name} onError={onError} />
      : <div className="dsf-error">{failure}</div>
  }
  return failure === undefined
    ? <video className="dsf-video" controls playsInline preload="metadata" autoPlay src={item.url} onError={onError} />
    : <div className="dsf-error">{failure}</div>
}

const PANE_POLL_MS = 5000
const TEXT_BYTES = 256 * 1024
const TEXT_MAX_LINES = 2000

/** One file the right-hand pane is showing (or `undefined`: the empty state). */
export interface PaneItem {
  readonly name: string
  readonly path: string
  readonly kind: PaneKind
}

/**
 * Text preview: pulls at most `TEXT_BYTES` through the media route's Range
 * support and re-polls on an interval; the text is only put in state when it
 * actually changed, so an unchanged file never re-renders the DOM.
 */
function TextPreview({ item, t }: { readonly item: PaneItem; readonly t: Translate }): ReactNode {
  const [state, setState] = useState<{ text: string; truncated: boolean; error: string | undefined } | undefined>(undefined)
  useEffect(() => {
    let stopped = false
    const last = { value: null as string | null }
    setState(undefined)
    const pull = (): void => {
      void fetch(mediaUrl(item.path), {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { range: `bytes=0-${TEXT_BYTES - 1}` },
      }).then(async (response) => {
        if (stopped) return
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const total = Number((response.headers.get('content-range') ?? '').split('/')[1] ?? response.headers.get('content-length') ?? '0')
        const body = await response.text()
        if (stopped || body === last.value) return
        last.value = body
        const lines = body.split('\n')
        const lineCut = lines.length > TEXT_MAX_LINES
        setState({
          text: lineCut ? lines.slice(0, TEXT_MAX_LINES).join('\n') : body,
          truncated: total > TEXT_BYTES || body.length >= TEXT_BYTES || lineCut,
          error: undefined,
        })
      }, (error: unknown) => {
        if (!stopped) setState({ text: '', truncated: false, error: error instanceof Error ? error.message : String(error) })
      }).catch(() => undefined)
    }
    pull()
    const timer = window.setInterval(pull, PANE_POLL_MS)
    return () => { stopped = true; window.clearInterval(timer) }
  }, [item.path])
  if (state === undefined) return <div className="dsf-empty">{t('preview.loading')}</div>
  if (state.error !== undefined) return <div className="dsf-error">{t('error.action', { message: state.error })}</div>
  return (
    <div className="dsf-text-wrap">
      {state.truncated ? <div className="dsf-hint">{t('pane.truncated', { size: formatBytes(TEXT_BYTES), lines: TEXT_MAX_LINES })}</div> : null}
      <pre className="dsf-text-pre dsf-mono">{state.text}</pre>
    </div>
  )
}

/**
 * Media preview: the element streams from the media route. The poll watches
 * the file's size / mtime headers and bumps the element's key, so a changed or
 * re-uploaded file reloads in place without a page refresh.
 */
function MediaPreview({ item, t }: { readonly item: PaneItem; readonly t: Translate }): ReactNode {
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let stopped = false
    const last = { stamp: null as string | null }
    const check = (): void => {
      void fetch(mediaUrl(item.path), { method: 'HEAD', credentials: 'same-origin', cache: 'no-store', headers: { range: 'bytes=0-0' } })
        .then((response) => {
          if (stopped || !response.ok) return
          const stamp = `${response.headers.get('last-modified') ?? ''}|${response.headers.get('content-range') ?? response.headers.get('content-length') ?? ''}`
          if (last.stamp !== null && stamp !== last.stamp) setVersion(previous => previous + 1)
          last.stamp = stamp
        })
        .catch(() => undefined)
    }
    check()
    const timer = window.setInterval(check, PANE_POLL_MS)
    return () => { stopped = true; window.clearInterval(timer) }
  }, [item.path])
  const asItem: PreviewItem = { name: item.name, path: item.path, url: mediaUrl(item.path), kind: item.kind === 'audio' ? 'audio' : item.kind === 'image' ? 'image' : 'video' }
  return <PreviewMedia key={`${item.path}#${version}`} item={asItem} t={t} />
}

/**
 * The right-hand preview pane. Empty until a file's「展示」button is clicked:
 * nothing on the page loads preview content before that.
 */
function PreviewPane({ item, t, onClose, onShare }: {
  readonly item: PaneItem | undefined
  readonly t: Translate
  readonly onClose: () => void
  readonly onShare: (path: string) => Promise<Shared>
}): ReactNode {
  const [shared, setShared] = useState<{ readonly path: string; readonly shared?: Shared; readonly error?: string; readonly busy: boolean } | undefined>(undefined)
  const share = (): void => {
    if (item === undefined) return
    const wanted = item.path
    setShared({ path: wanted, busy: true })
    onShare(wanted).then(
      (result) => setShared(previous => (previous?.path === wanted ? { path: wanted, shared: result, busy: false } : previous)),
      (error: unknown) => setShared(previous => (previous?.path === wanted
        ? { path: wanted, error: describeError(error, t), busy: false }
        : previous)),
    )
  }
  const current = shared !== undefined && item !== undefined && shared.path === item.path ? shared : undefined
  return (
    <aside className="dsf-pane" aria-label={t('pane.title')}>
      <div className="dsf-pane-head">
        <h2 className="dsf-pane-title">{t('pane.title')}</h2>
        {item !== undefined ? (
          <div className="dsf-item-actions">
            <button type="button" className="dsf-btn dsf-btn-sm" data-primary="true" disabled={current?.busy === true} onClick={share}>{current?.busy === true ? t('pane.sharing') : t('pane.share')}</button>
            <a className="dsf-btn dsf-btn-sm" data-tinted="true" href={mediaUrl(item.path)} target="_blank" rel="noreferrer noopener">{t('player.open')}</a>
            <button type="button" className="dsf-btn dsf-btn-sm" onClick={onClose}>{t('pane.stop')}</button>
          </div>
        ) : null}
      </div>
      {item === undefined
        ? (
            <div className="dsf-pane-empty">
              <GlyphTile name="eye" tone="blue" />
              <span>{t('pane.empty')}</span>
              <span className="dsf-hint">{t('pane.emptyHint')}</span>
            </div>
          )
        : (
            <>
              <div className="dsf-pane-file">
                <GlyphTile name={kindLook(item.kind, t).glyph} tone={kindLook(item.kind, t).tone} />
                <div className="dsf-pane-file-main">
                  <span className="dsf-pane-name" title={item.name}>{item.name}</span>
                  <span className="dsf-mono dsf-pane-path" title={item.path}>{item.path}</span>
                </div>
              </div>
              {current?.error !== undefined ? <div className="dsf-error">{current.error}</div> : null}
              {current?.shared !== undefined ? <CreatedBox created={current.shared.created} copied={current.shared.copied} t={t} /> : null}
              <div className="dsf-pane-body">
                {item.kind === 'text'
                  ? <TextPreview item={item} t={t} />
                  : item.kind === 'binary'
                    ? <div className="dsf-empty">{t('pane.binary')}</div>
                    : <MediaPreview item={item} t={t} />}
              </div>
              <span className="dsf-hint">{t('pane.live')}</span>
            </>
          )}
    </aside>
  )
}

/** One pickable video / audio / image / text file: share it, or show it on the right. */
function MediaCard({ entry, t, onPlay, quick, onShare }: {
  readonly entry: MediaEntry
  readonly t: Translate
  readonly onPlay: (entry: MediaEntry) => void
  readonly quick: QuickState | undefined
  readonly onShare: (path: string) => void
}): ReactNode {
  const look = kindLook(entry.kind ?? 'video', t)
  return (
    <div className="dsf-media-card">
      <GlyphTile name={look.glyph} tone={look.tone} label={look.label} />
      <div className="dsf-media-main">
        <span className="dsf-media-name" title={entry.path}>{entry.name}</span>
        <span className="dsf-media-meta">
          <span>{look.label}</span>
          {entry.size !== undefined ? <span>{formatBytes(entry.size)}</span> : null}
          {entry.mtime !== undefined ? <span>{formatTime(entry.mtime)}</span> : null}
        </span>
      </div>
      <div className="dsf-item-actions">
        <button type="button" className="dsf-btn dsf-btn-sm" data-tinted="true" onClick={() => onPlay(entry)}>{t('preview.show')}</button>
        <QuickShareButton state={quick} t={t} onShare={() => onShare(entry.path)} />
      </div>
      <QuickShareResult state={quick} t={t} />
    </div>
  )
}

/** A folder in the picker: open it, or share it as one zip. */
function FolderRow({ entry, t, onOpen, quick, onShare }: {
  readonly entry: MediaEntry
  readonly t: Translate
  readonly onOpen: (path: string) => void
  readonly quick: QuickState | undefined
  readonly onShare: (path: string) => void
}): ReactNode {
  return (
    <div className="dsf-media-card" data-dir="true">
      <GlyphTile name="dir" tone="blue" label={t('preview.kind.dir')} />
      <button type="button" className="dsf-row-open" title={entry.path} onClick={() => onOpen(entry.path)}>
        <span className="dsf-media-name">{entry.name}</span>
        <span className="dsf-chevron" aria-hidden="true">›</span>
      </button>
      <div className="dsf-item-actions">
        <QuickShareButton state={quick} t={t} onShare={() => onShare(entry.path)} />
      </div>
      <QuickShareResult state={quick} t={t} />
    </div>
  )
}

export function FilesharePage({ t }: FilesharePageProps): ReactNode {
  const [overview, setOverview] = useState<Overview | undefined>(undefined)
  const [loadError, setLoadError] = useState<string | undefined>(undefined)
  const [filter, setFilter] = useState<'active' | 'all'>('active')
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<string | undefined>(undefined)
  const noticeTimer = useRef<number | undefined>(undefined)

  const [path, setPath] = useState('')
  const [shareTtl, setShareTtl] = useState<number>(60)
  const [shareLimit, setShareLimit] = useState<number>(0)
  const [shareResult, setShareResult] = useState<Shared | undefined>(undefined)
  const [shareError, setShareError] = useState<string | undefined>(undefined)

  const [dir, setDir] = useState('')
  const [uploadTtl, setUploadTtl] = useState<number>(30)
  const [uploadMb, setUploadMb] = useState<number>(512)
  const [uploadResult, setUploadResult] = useState<Shared | undefined>(undefined)
  const [uploadError, setUploadError] = useState<string | undefined>(undefined)
  const [drop, setDrop] = useState<DropState | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [revoking, setRevoking] = useState<string | undefined>(undefined)
  const inflight = useRef<AbortController | null>(null)

  const [pane, setPane] = useState<PaneItem | undefined>(undefined)
  const [previewPath, setPreviewPath] = useState('')
  const [previewError, setPreviewError] = useState<string | undefined>(undefined)
  const [recent, setRecent] = useState<readonly MediaEntry[]>([])
  const [recentBusy, setRecentBusy] = useState(false)
  const [folder, setFolder] = useState<BrowseResult | undefined>(undefined)
  const [quick, setQuick] = useState<Record<string, QuickState>>({})

  const say = (text: string): void => {
    setNotice(text)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(undefined), 2600)
  }

  const load = useCallback(() => {
    inflight.current?.abort()
    const controller = new AbortController()
    inflight.current = controller
    fetchOverview(controller.signal).then(
      (next) => { knownRoots = next.roots; setOverview(next); setLoadError(undefined) },
      (error: unknown) => { if (!controller.signal.aborted) setLoadError(describeError(error, t)) },
    )
  }, [t])

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 15000)
    return () => { window.clearInterval(timer); inflight.current?.abort(); window.clearTimeout(noticeTimer.current) }
  }, [load])

  const loadRecent = useCallback(() => {
    setRecentBusy(true)
    recentMedia().then(
      (result) => { setRecent(result.entries); setPreviewError(undefined) },
      (error: unknown) => setPreviewError(describeError(error, t)),
    ).finally(() => setRecentBusy(false))
  }, [t])

  useEffect(() => { loadRecent() }, [loadRecent])

  /** 「展示」: only now does the right-hand pane load anything. */
  const openPreview = (itemPath: string, name: string): void => {
    setPreviewError(undefined)
    setPane({ name, path: itemPath, kind: paneKindOfName(name) })
  }

  const openEntry = (entry: MediaEntry): void => openPreview(entry.path, entry.name)

  const playTyped = (): void => {
    const wanted = previewPath.trim()
    if (wanted === '') return
    const name = wanted.split(/[\\/]/).pop() ?? wanted
    openPreview(wanted, name)
  }

  const openFolder = (wanted?: string): void => {
    setPreviewError(undefined)
    browse(wanted).then(
      (result) => setFolder(result),
      (error: unknown) => setPreviewError(describeError(error, t)),
    )
  }

  /** Make a download link, keep its URL for the list, and copy it at once. */
  const makeShared = async (input: { path: string; ttlMinutes: number; maxDownloads?: number }): Promise<Shared> => {
    const created = await createDownload(input)
    const text = fullUrl(created)
    setUrls(previous => ({ ...previous, [created.id]: text }))
    const copied = created.url !== null && await copyText(text)
    load()
    return { created, copied }
  }

  const onShare = async (): Promise<void> => {
    setShareError(undefined)
    if (path.trim() === '') { setShareError(t('err.empty')); return }
    setBusy(true)
    try {
      const result = await makeShared({ path: path.trim(), ttlMinutes: shareTtl, ...(shareLimit > 0 ? { maxDownloads: shareLimit } : {}) })
      setShareResult(result)
      if (result.copied) say(t('created.autoCopied'))
    } catch (error) {
      setShareError(describeError(error, t))
    } finally {
      setBusy(false)
    }
  }

  /** A row's「分享」and the preview pane's「生成分享链接」: the share card's lifetime and limit. */
  const quickShare = (itemPath: string): void => {
    setQuick(previous => ({ ...previous, [itemPath]: { busy: true } }))
    makeShared({ path: itemPath, ttlMinutes: shareTtl, ...(shareLimit > 0 ? { maxDownloads: shareLimit } : {}) }).then(
      (shared) => {
        setQuick(previous => ({ ...previous, [itemPath]: { busy: false, shared } }))
        if (shared.copied) say(t('created.autoCopied'))
      },
      (error: unknown) => setQuick(previous => ({ ...previous, [itemPath]: { busy: false, error: t('row.shareFailed', { message: describeError(error, t) }) } })),
    )
  }

  const shareFromPane = async (itemPath: string): Promise<Shared> => {
    const shared = await makeShared({ path: itemPath, ttlMinutes: shareTtl, ...(shareLimit > 0 ? { maxDownloads: shareLimit } : {}) })
    if (shared.copied) say(t('created.autoCopied'))
    return shared
  }

  const onReceive = async (): Promise<void> => {
    setBusy(true)
    setUploadError(undefined)
    try {
      const created = await createUpload({ ...(dir.trim() !== '' ? { dir: dir.trim() } : {}), ttlMinutes: uploadTtl, maxMb: uploadMb })
      const text = fullUrl(created)
      setUrls(previous => ({ ...previous, [created.id]: text }))
      const copied = created.url !== null && await copyText(text)
      setUploadResult({ created, copied })
      if (copied) say(t('created.autoCopied'))
      load()
    } catch (error) {
      setUploadError(describeError(error, t))
    } finally {
      setBusy(false)
    }
  }

  /**
   * Files dropped on the page: one temporary upload link sized for exactly
   * these files, each file PUT through it with progress, then the link is
   * revoked so nothing stays open that nobody asked to share.
   */
  const onDropFiles = async (files: File[]): Promise<void> => {
    const items: DropItem[] = files.map(file => ({ name: file.name, size: file.size, sent: 0 }))
    setDrop({ phase: 'uploading', items })
    const update = (index: number, change: Partial<DropItem>): void => {
      items[index] = { ...items[index]!, ...change }
      setDrop(previous => (previous === undefined ? previous : { ...previous, items: [...items] }))
    }
    const total = files.reduce((sum, file) => sum + file.size, 0)
    let created: Created
    try {
      created = await createUpload({
        ...(dir.trim() !== '' ? { dir: dir.trim() } : {}),
        ttlMinutes: 30,
        maxFiles: Math.min(1000, files.length),
        maxMb: Math.max(1, Math.ceil(total / MIB)),
        note: t('drop.title'),
      })
    } catch (error) {
      setDrop({ phase: 'done', items, error: describeError(error, t) })
      return
    }
    for (const [index, file] of files.entries()) {
      try {
        const saved = await uploadFile(created, file, sent => update(index, { sent }))
        update(index, { sent: file.size, saved: saved.name })
      } catch (error) {
        update(index, { error: describeError(error, t) })
      }
    }
    await revoke(created.id).catch(() => undefined)
    setDrop({ phase: 'done', items: [...items], dir: created.name })
    load()
  }

  const onRevoke = async (link: LinkView): Promise<void> => {
    setRevoking(link.id)
    try {
      await revoke(link.id)
      say(t('list.revoked', { name: link.name }))
    } catch (error) {
      setLoadError(describeError(error, t))
    } finally {
      setRevoking(undefined)
    }
    load()
  }

  const allLinks = overview?.links ?? []
  const active = allLinks.filter(link => link.state === 'active')
  const links = filter === 'all' ? allLinks : active
  const nextExpiry = active.map(link => link.expiresAt).sort()[0]
  const base = overview?.base ?? null
  const ttlChoices = (values: readonly number[]): { value: number; label: string }[] => values.map(value => ({ value, label: t(`ttl.${value}` as MessageKey) }))

  return (
    <div className="dsf-page">
      <div className="dsf-layout">
      <div className="dsf-col">
        <header className="dsf-head">
          <div className="dsf-head-main">
            <GlyphTile name="link" tone="blue" size="lg" />
            <div>
              <h1 className="dsf-title">{t('page.title')}</h1>
              <p className="dsf-sub">{t('page.subtitle')}</p>
            </div>
          </div>
          <button type="button" className="dsf-btn" onClick={() => { load(); loadRecent() }}>{t('page.refresh')}</button>
        </header>

        {overview !== undefined ? (
          <div className="dsf-base" data-missing={base === null ? 'true' : 'false'}>
            {base === null
              ? <span>{t('base.none')}</span>
              : (
                  <>
                    <span>{t('base.label')}</span>
                    <b className="dsf-mono">{base}</b>
                    <span>{t(overview.baseSource === 'config' ? 'base.config' : 'base.browser')}</span>
                  </>
                )}
            <span className="dsf-base-summary" data-soon={nextExpiry !== undefined && isSoon(nextExpiry) ? 'true' : 'false'}>
              {active.length === 0
                ? t('head.none')
                : `${t('head.active', { count: active.length })}，${t('head.next', { left: formatLeft(nextExpiry ?? '', t) })}`}
            </span>
          </div>
        ) : null}
        {loadError !== undefined ? <div className="dsf-error">{loadError}</div> : null}

        <div className="dsf-cards">
          <section className="dsf-card">
            <div className="dsf-card-head">
              <GlyphTile name="download" tone="blue" />
              <div>
                <h2 className="dsf-card-title">{t('share.title')}</h2>
                <p className="dsf-card-sub">{t('share.sub')}</p>
              </div>
            </div>
            <label className="dsf-field">
              <span className="dsf-label">{t('share.path')}</span>
              <input
                className="dsf-input"
                value={path}
                placeholder="/srv/project/out/report.zip"
                onChange={event => setPath(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter' && !busy) void onShare() }}
              />
              <span className="dsf-hint">{t('share.path.hint')}</span>
            </label>
            <Chips label={t('share.ttl')} value={shareTtl} options={ttlChoices(DOWNLOAD_TTLS)} onChange={setShareTtl} />
            <Chips
              label={t('share.limit')}
              value={shareLimit}
              options={LIMITS.map(value => ({ value, label: t(value === 0 ? 'share.limit.none' : value === 1 ? 'share.limit.one' : 'share.limit.five') }))}
              onChange={setShareLimit}
            />
            <button type="button" className="dsf-btn dsf-btn-lg" data-primary="true" disabled={busy} onClick={() => { void onShare() }}>{t('share.submit')}</button>
            {shareError !== undefined ? <div className="dsf-error">{shareError}</div> : null}
            {shareResult !== undefined ? <CreatedBox created={shareResult.created} copied={shareResult.copied} t={t} onPlay={openPreview} /> : null}
          </section>

          <section className="dsf-card">
            <div className="dsf-card-head">
              <GlyphTile name="upload" tone="green" />
              <div>
                <h2 className="dsf-card-title">{t('receive.title')}</h2>
                <p className="dsf-card-sub">{t('receive.sub')}</p>
              </div>
            </div>
            <label className="dsf-field">
              <span className="dsf-label">{t('receive.dir')}</span>
              <input className="dsf-input" value={dir} placeholder={overview?.defaults.inboxDir ?? ''} onChange={event => setDir(event.target.value)} />
              <span className="dsf-hint">{t('receive.dir.hint', { inbox: overview?.defaults.inboxDir ?? '' })}</span>
            </label>
            <DropZone t={t} state={drop} onFiles={(files) => { void onDropFiles(files) }} onReset={() => setDrop(undefined)} />
            <Chips label={t('share.ttl')} value={uploadTtl} options={ttlChoices(UPLOAD_TTLS)} onChange={setUploadTtl} />
            <Chips
              label={t('receive.size')}
              value={uploadMb}
              options={UPLOAD_SIZES.map(value => ({ value, label: value >= 1024 ? `${value / 1024} GB` : `${value} MB` }))}
              onChange={setUploadMb}
            />
            <button type="button" className="dsf-btn dsf-btn-lg" data-primary="true" disabled={busy} onClick={() => { void onReceive() }}>{t('receive.submit')}</button>
            {uploadError !== undefined ? <div className="dsf-error">{uploadError}</div> : null}
            {uploadResult !== undefined ? <CreatedBox created={uploadResult.created} copied={uploadResult.copied} t={t} /> : null}
          </section>
        </div>

        <section className="dsf-section">
          <div className="dsf-section-head">
            <div>
              <h2 className="dsf-section-title">{t('preview.title')}</h2>
              <p className="dsf-section-sub">{t('preview.sub')}</p>
            </div>
            <div className="dsf-item-actions">
              <button type="button" className="dsf-btn dsf-btn-sm" onClick={() => openFolder(folder?.dir)}>{t('preview.browse')}</button>
              <button type="button" className="dsf-btn dsf-btn-sm" disabled={recentBusy} onClick={loadRecent}>{recentBusy ? t('preview.loading') : t('preview.refresh')}</button>
            </div>
          </div>
          <div className="dsf-preview-bar">
            <input
              className="dsf-input"
              value={previewPath}
              placeholder={t('preview.placeholder')}
              onChange={event => setPreviewPath(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') playTyped() }}
            />
            <button type="button" className="dsf-btn" data-primary="true" disabled={previewPath.trim() === ''} onClick={playTyped}>{t('preview.show')}</button>
          </div>
          <span className="dsf-hint">{t('preview.hint')}</span>
          {previewError !== undefined ? <div className="dsf-error">{previewError}</div> : null}

          {folder !== undefined ? (
            <div className="dsf-folder">
              <div className="dsf-folder-head">
                <button type="button" className="dsf-btn dsf-btn-sm" onClick={() => openFolder(parentOf(folder.dir))}>{t('preview.up')}</button>
                <span className="dsf-mono dsf-folder-path">{folder.dir}</span>
                <QuickShareButton state={quick[folder.dir]} t={t} label={t('preview.shareFolder')} onShare={() => quickShare(folder.dir)} />
                <button type="button" className="dsf-btn dsf-btn-sm" onClick={() => setFolder(undefined)}>{t('preview.closeFolder')}</button>
              </div>
              <QuickShareResult state={quick[folder.dir]} t={t} />
              {folder.entries.length === 0
                ? <div className="dsf-empty"><GlyphTile name="dir" tone="gray" />{t('preview.emptyFolder')}</div>
                : (
                    <div className="dsf-media-list">
                      {folder.entries.map(entry => (entry.dir
                        ? <FolderRow key={entry.path} entry={entry} t={t} onOpen={openFolder} quick={quick[entry.path]} onShare={quickShare} />
                        : <MediaCard key={entry.path} entry={entry} t={t} onPlay={openEntry} quick={quick[entry.path]} onShare={quickShare} />))}
                    </div>
                  )}
            </div>
          ) : null}

          {recent.length === 0
            ? <div className="dsf-empty"><GlyphTile name="video" tone="gray" />{t('preview.empty')}</div>
            : (
                <div className="dsf-media-list">
                  {recent.map(entry => <MediaCard key={entry.path} entry={entry} t={t} onPlay={openEntry} quick={quick[entry.path]} onShare={quickShare} />)}
                </div>
              )}
        </section>

        <section className="dsf-section">
          <div className="dsf-section-head">
            <h2 className="dsf-section-title">{t('list.title')}</h2>
            <div className="dsf-segmented" role="tablist">
              <button type="button" role="tab" className="dsf-segment" data-on={filter === 'active' ? 'true' : 'false'} onClick={() => setFilter('active')}>{t('list.active')} {active.length}</button>
              <button type="button" role="tab" className="dsf-segment" data-on={filter === 'all' ? 'true' : 'false'} onClick={() => setFilter('all')}>{t('list.all')} {allLinks.length}</button>
            </div>
          </div>
          {links.length === 0
            ? (
                <div className="dsf-empty">
                  <GlyphTile name="link" tone="gray" />
                  <span>{t('list.empty')}</span>
                  <span className="dsf-hint">{t('list.emptyHint')}</span>
                </div>
              )
            : (
                <div className="dsf-list">
                  {links.map(link => (
                    <LinkRow
                      key={link.id}
                      link={link}
                      url={urls[link.id]}
                      t={t}
                      revoking={revoking === link.id}
                      onRevoke={onRevoke}
                      onPlay={openPreview}
                      quick={quick[link.path]}
                      onReshare={quickShare}
                    />
                  ))}
                </div>
              )}
        </section>

        {overview !== undefined ? (
          <section className="dsf-section">
            <h2 className="dsf-section-title">{t('roots.title')}</h2>
            {overview.roots.length === 0
              ? <div className="dsf-empty"><GlyphTile name="dir" tone="gray" />{t('roots.none')}</div>
              : (
                  <div className="dsf-roots">
                    {overview.roots.map(root => (
                      <span key={root} className="dsf-root"><GlyphTile name="dir" tone="blue" /><span className="dsf-mono">{root}</span></span>
                    ))}
                  </div>
                )}
          </section>
        ) : null}
      </div>
      <PreviewPane item={pane} t={t} onClose={() => setPane(undefined)} onShare={shareFromPane} />
      </div>
      {notice !== undefined ? <div className="dsf-toast" role="status"><Glyph name="check" size={16} />{notice}</div> : null}
    </div>
  )
}

/** `/a/b/c` → `/a/b`; `/a` → `/a`. */
function parentOf(dir: string): string {
  const trimmed = dir.replace(/[\\/]+$/, '')
  const cut = trimmed.lastIndexOf('/')
  return cut <= 0 ? trimmed : trimmed.slice(0, cut)
}

function LinkRow({ link, url, t, revoking, onRevoke, onPlay, quick, onReshare }: {
  readonly link: LinkView
  readonly url: string | undefined
  readonly t: Translate
  readonly revoking: boolean
  readonly onRevoke: (link: LinkView) => Promise<void>
  readonly onPlay: (path: string, name: string) => void
  readonly quick: QuickState | undefined
  readonly onReshare: (path: string) => void
}): ReactNode {
  const ended = link.state !== 'active'
  const soon = !ended && isSoon(link.expiresAt)
  const usage = link.kind === 'download'
    ? (link.maxDownloads !== null && link.maxDownloads !== undefined
        ? t('list.downloadsOf', { count: link.downloads ?? 0, max: link.maxDownloads })
        : t('list.downloads', { count: link.downloads ?? 0 }))
    : t('list.received', { count: link.files?.length ?? 0, max: link.maxFiles ?? 0, size: formatBytes(link.receivedBytes ?? 0) })
  const reshare = !ended && url === undefined && link.kind === 'download'
  return (
    <div className="dsf-item" data-ended={ended ? 'true' : 'false'}>
      <GlyphTile
        name={link.dir === true ? 'dir' : link.kind === 'download' ? 'download' : 'inbox'}
        tone={ended ? 'gray' : link.kind === 'download' ? 'blue' : 'green'}
        label={t(link.kind === 'download' ? 'list.kind.download' : 'list.kind.upload')}
      />
      <div className="dsf-item-main">
        <span className="dsf-item-name" title={link.path}>{link.name}{link.size !== undefined ? ` · ${formatBytes(link.size)}` : ''}</span>
        <span className="dsf-item-meta">
          <span className="dsf-state" data-state={link.state}>{t(`list.state.${link.state}` as MessageKey)}</span>
          {ended
            ? <span>{t('list.ended', { time: formatTime(link.revokedAt ?? link.expiresAt) })}</span>
            : <span className="dsf-left" data-soon={soon ? 'true' : 'false'} title={t('list.expires', { time: formatTime(link.expiresAt) })}>{formatLeft(link.expiresAt, t)}</span>}
          <span>{usage}</span>
          <span>{t(link.by === 'page' ? 'list.by.page' : 'list.by.agent')}</span>
          {link.dir === true ? <span>{t('list.folder', { count: link.fileCount ?? 0 })}</span> : null}
          {link.note !== undefined ? <span>{link.note}</span> : null}
        </span>
      </div>
      <div className="dsf-item-actions">
        {!ended && url !== undefined ? <CopyButton text={url} t={t} label={t('list.copy')} /> : null}
        {reshare ? <span title={t('list.noUrl')}><QuickShareButton state={quick} t={t} label={t('list.reshare')} onShare={() => onReshare(link.path)} /></span> : null}
        {link.dir !== true ? <button type="button" className="dsf-btn dsf-btn-sm" onClick={() => onPlay(link.path, link.name)}>{t('preview.show')}</button> : null}
        {!ended ? <button type="button" className="dsf-btn dsf-btn-sm" data-danger="true" disabled={revoking} onClick={() => { void onRevoke(link) }}>{t('list.revoke')}</button> : null}
      </div>
      {reshare ? <QuickShareResult state={quick} t={t} /> : null}
      {link.kind === 'upload' && (link.files?.length ?? 0) > 0 ? (
        <div className="dsf-files">
          {link.files?.map(file => (
            <span key={`${file.name}-${file.at}`} className="dsf-file-row">
              <span className="dsf-mono">{file.name} · {formatBytes(file.size)}</span>
              <button type="button" className="dsf-btn dsf-btn-sm" onClick={() => onPlay(joinPath(link.path, file.name), file.name)}>{t('preview.show')}</button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}
