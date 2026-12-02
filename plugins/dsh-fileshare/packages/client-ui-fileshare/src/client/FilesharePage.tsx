/**
 * The 文件中转 page: create a download or upload link, copy it, see links
 * and what arrived on upload links, revoke.
 *
 * Full URLs exist only in the answer to the create call (the host stores token
 * hashes), so the page keeps the ones it created in memory and can copy those;
 * links made by agents show without a copy button.
 *
 * Videos (and audio / pictures) play in place: the "播放" button, and the
 * picker above the link list, stream the file from the host's logged-in
 * `/api/fileshare/media` route, which honours Range requests so seeking works.
 * No share link has to be created, copied or downloaded first. When someone
 * else needs the file, the preview pane's「生成分享链接」makes a real link in one
 * click, and a folder in the picker can be shared as one zip.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { Glyph, GlyphTile } from './Glyphs.tsx'
import type { GlyphName } from './Glyphs.tsx'
import type { MessageKey, Translate } from './locales.ts'
import {
  browse, createDownload, createUpload, fetchOverview, isVideoName, joinPath, mediaUrl, paneKindOfName, recentMedia, revoke,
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
    void navigator.clipboard?.writeText(text).then(() => {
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

function CreatedBox({ created, t, onPlay }: { readonly created: Created; readonly t: Translate; readonly onPlay?: (path: string, name: string) => void }): ReactNode {
  const text = fullUrl(created)
  const filePath = created.filePath
  const playable = created.kind === 'download' && created.dir !== true && filePath !== undefined && isVideoName(created.name) && onPlay !== undefined
  return (
    <div className="dsf-created" role="status">
      <span className="dsf-created-title"><Glyph name="link" size={16} />{created.url === null ? t('created.pathOnly') : t('created.title')}</span>
      <div className="dsf-created-url">
        <span className="dsf-mono">{text}</span>
        <CopyButton text={text} t={t} />
        {playable ? <button type="button" className="dsf-btn dsf-btn-sm" data-primary="true" onClick={() => onPlay(filePath, created.name)}>{t('preview.show')}</button> : null}
        {created.url !== null && created.kind === 'upload' ? (
          <a className="dsf-btn dsf-btn-sm" href={created.url} target="_blank" rel="noreferrer noopener">{t('created.open')}</a>
        ) : null}
      </div>
      {created.dir === true ? <span className="dsf-created-note">{t('created.folder', { count: created.fileCount ?? 0 })}</span> : null}
      <span className="dsf-created-note">{t('created.once')}</span>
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
  readonly onShare: (path: string) => Promise<Created>
}): ReactNode {
  const [shared, setShared] = useState<{ readonly path: string; readonly created?: Created; readonly error?: string; readonly busy: boolean } | undefined>(undefined)
  const share = (): void => {
    if (item === undefined) return
    const wanted = item.path
    setShared({ path: wanted, busy: true })
    onShare(wanted).then(
      (created) => setShared(previous => (previous?.path === wanted ? { path: wanted, created, busy: false } : previous)),
      (error: unknown) => setShared(previous => (previous?.path === wanted
        ? { path: wanted, error: t('error.action', { message: error instanceof Error ? error.message : String(error) }), busy: false }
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
              {current?.created !== undefined ? <CreatedBox created={current.created} t={t} /> : null}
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

/** One pickable video / audio / image / text file from the recent list or a folder. */
function MediaCard({ entry, t, onPlay }: { readonly entry: MediaEntry; readonly t: Translate; readonly onPlay: (entry: MediaEntry) => void }): ReactNode {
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
      <button type="button" className="dsf-btn dsf-btn-sm" data-tinted="true" onClick={() => onPlay(entry)}>{t('preview.show')}</button>
    </div>
  )
}

export function FilesharePage({ t }: FilesharePageProps): ReactNode {
  const [overview, setOverview] = useState<Overview | undefined>(undefined)
  const [loadError, setLoadError] = useState<string | undefined>(undefined)
  const [filter, setFilter] = useState<'active' | 'all'>('active')
  const [urls, setUrls] = useState<Record<string, string>>({})

  const [path, setPath] = useState('')
  const [shareTtl, setShareTtl] = useState<number>(60)
  const [shareLimit, setShareLimit] = useState<number>(0)
  const [shareResult, setShareResult] = useState<Created | undefined>(undefined)
  const [shareError, setShareError] = useState<string | undefined>(undefined)

  const [dir, setDir] = useState('')
  const [uploadTtl, setUploadTtl] = useState<number>(30)
  const [uploadMb, setUploadMb] = useState<number>(512)
  const [uploadResult, setUploadResult] = useState<Created | undefined>(undefined)
  const [uploadError, setUploadError] = useState<string | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const inflight = useRef<AbortController | null>(null)

  const [pane, setPane] = useState<PaneItem | undefined>(undefined)
  const [previewPath, setPreviewPath] = useState('')
  const [previewError, setPreviewError] = useState<string | undefined>(undefined)
  const [recent, setRecent] = useState<readonly MediaEntry[]>([])
  const [recentBusy, setRecentBusy] = useState(false)
  const [folder, setFolder] = useState<BrowseResult | undefined>(undefined)
  const [folderShare, setFolderShare] = useState<{ readonly dir: string; readonly created?: Created; readonly error?: string } | undefined>(undefined)

  const load = useCallback(() => {
    inflight.current?.abort()
    const controller = new AbortController()
    inflight.current = controller
    fetchOverview(controller.signal).then(
      (next) => { setOverview(next); setLoadError(undefined) },
      (error: unknown) => { if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : String(error)) },
    )
  }, [])

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 15000)
    return () => { window.clearInterval(timer); inflight.current?.abort() }
  }, [load])

  const loadRecent = useCallback(() => {
    setRecentBusy(true)
    recentMedia().then(
      (result) => { setRecent(result.entries); setPreviewError(undefined) },
      (error: unknown) => setPreviewError(t('error.action', { message: error instanceof Error ? error.message : String(error) })),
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
      (error: unknown) => setPreviewError(t('error.action', { message: error instanceof Error ? error.message : String(error) })),
    )
  }

  const remember = (created: Created): void => {
    setUrls(previous => ({ ...previous, [created.id]: fullUrl(created) }))
  }

  const onShare = async (): Promise<void> => {
    setBusy(true)
    setShareError(undefined)
    try {
      const created = await createDownload({ path: path.trim(), ttlMinutes: shareTtl, ...(shareLimit > 0 ? { maxDownloads: shareLimit } : {}) })
      setShareResult(created)
      remember(created)
      load()
    } catch (error) {
      setShareError(t('error.action', { message: error instanceof Error ? error.message : String(error) }))
    } finally {
      setBusy(false)
    }
  }

  /** The preview pane's「生成分享链接」: a real link for the file on show, with the share card's lifetime. */
  const shareFromPane = async (itemPath: string): Promise<Created> => {
    const created = await createDownload({ path: itemPath, ttlMinutes: shareTtl })
    remember(created)
    load()
    return created
  }

  /** 「打包分享此文件夹」: one download link that streams the folder as a zip. */
  const onShareFolder = async (folderDir: string): Promise<void> => {
    setBusy(true)
    setFolderShare(undefined)
    try {
      const created = await createDownload({ path: folderDir, ttlMinutes: shareTtl, ...(shareLimit > 0 ? { maxDownloads: shareLimit } : {}) })
      setFolderShare({ dir: folderDir, created })
      remember(created)
      load()
    } catch (error) {
      setFolderShare({ dir: folderDir, error: t('error.action', { message: error instanceof Error ? error.message : String(error) }) })
    } finally {
      setBusy(false)
    }
  }

  const onReceive = async (): Promise<void> => {
    setBusy(true)
    setUploadError(undefined)
    try {
      const created = await createUpload({ ...(dir.trim() !== '' ? { dir: dir.trim() } : {}), ttlMinutes: uploadTtl, maxMb: uploadMb })
      setUploadResult(created)
      remember(created)
      load()
    } catch (error) {
      setUploadError(t('error.action', { message: error instanceof Error ? error.message : String(error) }))
    } finally {
      setBusy(false)
    }
  }

  const onRevoke = async (id: string): Promise<void> => {
    try {
      await revoke(id)
    } catch (error) {
      setLoadError(t('error.action', { message: error instanceof Error ? error.message : String(error) }))
    }
    load()
  }

  const links = (overview?.links ?? []).filter(link => filter === 'all' || link.state === 'active')
  const base = overview?.base ?? null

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
          <button type="button" className="dsf-btn" onClick={load}>{t('page.refresh')}</button>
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
          </div>
        ) : null}
        {loadError !== undefined ? <div className="dsf-error">{t('error.load', { message: loadError })}</div> : null}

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
              <input className="dsf-input" value={path} placeholder="/srv/project/out/report.zip" onChange={event => setPath(event.target.value)} />
              <span className="dsf-hint">{t('share.path.hint')}</span>
            </label>
            <div className="dsf-row">
              <label className="dsf-field">
                <span className="dsf-label">{t('share.ttl')}</span>
                <select className="dsf-select" value={shareTtl} onChange={event => setShareTtl(Number(event.target.value))}>
                  {DOWNLOAD_TTLS.map(value => <option key={value} value={value}>{t(`ttl.${value}` as MessageKey)}</option>)}
                </select>
              </label>
              <label className="dsf-field">
                <span className="dsf-label">{t('share.limit')}</span>
                <select className="dsf-select" value={shareLimit} onChange={event => setShareLimit(Number(event.target.value))}>
                  <option value={0}>{t('share.limit.none')}</option>
                  <option value={1}>{t('share.limit.one')}</option>
                  <option value={5}>{t('share.limit.five')}</option>
                </select>
              </label>
            </div>
            <button type="button" className="dsf-btn dsf-btn-lg" data-primary="true" disabled={busy || path.trim() === ''} onClick={() => { void onShare() }}>{t('share.submit')}</button>
            {shareError !== undefined ? <div className="dsf-error">{shareError}</div> : null}
            {shareResult !== undefined ? <CreatedBox created={shareResult} t={t} onPlay={openPreview} /> : null}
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
            <div className="dsf-row">
              <label className="dsf-field">
                <span className="dsf-label">{t('share.ttl')}</span>
                <select className="dsf-select" value={uploadTtl} onChange={event => setUploadTtl(Number(event.target.value))}>
                  {UPLOAD_TTLS.map(value => <option key={value} value={value}>{t(`ttl.${value}` as MessageKey)}</option>)}
                </select>
              </label>
              <label className="dsf-field">
                <span className="dsf-label">{t('receive.size')}</span>
                <select className="dsf-select" value={uploadMb} onChange={event => setUploadMb(Number(event.target.value))}>
                  {UPLOAD_SIZES.map(value => <option key={value} value={value}>{value >= 1024 ? `${value / 1024} GB` : `${value} MB`}</option>)}
                </select>
              </label>
            </div>
            <button type="button" className="dsf-btn dsf-btn-lg" data-primary="true" disabled={busy} onClick={() => { void onReceive() }}>{t('receive.submit')}</button>
            {uploadError !== undefined ? <div className="dsf-error">{uploadError}</div> : null}
            {uploadResult !== undefined ? <CreatedBox created={uploadResult} t={t} /> : null}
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
                <button type="button" className="dsf-btn dsf-btn-sm" data-tinted="true" disabled={busy} onClick={() => { void onShareFolder(folder.dir) }}>{t('preview.shareFolder')}</button>
                <button type="button" className="dsf-btn dsf-btn-sm" onClick={() => setFolder(undefined)}>{t('preview.closeFolder')}</button>
              </div>
              {folderShare?.error !== undefined && folderShare.dir === folder.dir ? <div className="dsf-error">{folderShare.error}</div> : null}
              {folderShare?.created !== undefined && folderShare.dir === folder.dir ? <CreatedBox created={folderShare.created} t={t} /> : null}
              {folder.entries.length === 0
                ? <div className="dsf-empty"><GlyphTile name="dir" tone="gray" />{t('preview.emptyFolder')}</div>
                : (
                    <div className="dsf-media-list">
                      {folder.entries.map(entry => (entry.dir
                        ? (
                            <button key={entry.path} type="button" className="dsf-media-card" data-dir="true" onClick={() => openFolder(entry.path)}>
                              <GlyphTile name="dir" tone="blue" label={t('preview.kind.dir')} />
                              <span className="dsf-media-name" title={entry.path}>{entry.name}</span>
                              <span className="dsf-chevron" aria-hidden="true">›</span>
                            </button>
                          )
                        : <MediaCard key={entry.path} entry={entry} t={t} onPlay={openEntry} />))}
                    </div>
                  )}
            </div>
          ) : null}

          {recent.length === 0
            ? <div className="dsf-empty"><GlyphTile name="video" tone="gray" />{t('preview.empty')}</div>
            : (
                <div className="dsf-media-list">
                  {recent.map(entry => <MediaCard key={entry.path} entry={entry} t={t} onPlay={openEntry} />)}
                </div>
              )}
        </section>

        <section className="dsf-section">
          <div className="dsf-section-head">
            <h2 className="dsf-section-title">{t('list.title')}</h2>
            <div className="dsf-segmented" role="tablist">
              <button type="button" role="tab" className="dsf-segment" data-on={filter === 'active' ? 'true' : 'false'} onClick={() => setFilter('active')}>{t('list.active')}</button>
              <button type="button" role="tab" className="dsf-segment" data-on={filter === 'all' ? 'true' : 'false'} onClick={() => setFilter('all')}>{t('list.all')}</button>
            </div>
          </div>
          {links.length === 0
            ? <div className="dsf-empty"><GlyphTile name="link" tone="gray" />{t('list.empty')}</div>
            : (
                <div className="dsf-list">
                  {links.map(link => <LinkRow key={link.id} link={link} url={urls[link.id]} t={t} onRevoke={onRevoke} onPlay={openPreview} />)}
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
    </div>
  )
}

/** `/a/b/c` → `/a/b`; `/a` → `/a`. */
function parentOf(dir: string): string {
  const trimmed = dir.replace(/[\\/]+$/, '')
  const cut = trimmed.lastIndexOf('/')
  return cut <= 0 ? trimmed : trimmed.slice(0, cut)
}

function LinkRow({ link, url, t, onRevoke, onPlay }: {
  readonly link: LinkView
  readonly url: string | undefined
  readonly t: Translate
  readonly onRevoke: (id: string) => Promise<void>
  readonly onPlay: (path: string, name: string) => void
}): ReactNode {
  const ended = link.state !== 'active'
  const usage = link.kind === 'download'
    ? (link.maxDownloads !== null && link.maxDownloads !== undefined
        ? t('list.downloadsOf', { count: link.downloads ?? 0, max: link.maxDownloads })
        : t('list.downloads', { count: link.downloads ?? 0 }))
    : t('list.received', { count: link.files?.length ?? 0, max: link.maxFiles ?? 0, size: formatBytes(link.receivedBytes ?? 0) })
  return (
    <div className="dsf-item">
      <GlyphTile
        name={link.dir === true ? 'dir' : link.kind === 'download' ? 'download' : 'inbox'}
        tone={ended ? 'gray' : link.kind === 'download' ? 'blue' : 'green'}
        label={t(link.kind === 'download' ? 'list.kind.download' : 'list.kind.upload')}
      />
      <div className="dsf-item-main">
        <span className="dsf-item-name" title={link.path}>{link.name}{link.size !== undefined ? ` · ${formatBytes(link.size)}` : ''}</span>
        {link.dir === true ? <span className="dsf-item-meta">{t('list.folder', { count: link.fileCount ?? 0 })}</span> : null}
        <span className="dsf-item-meta">
          <span className="dsf-state" data-state={link.state}>{t(`list.state.${link.state}` as MessageKey)}</span>
          <span>{t(link.kind === 'download' ? 'list.kind.download' : 'list.kind.upload')}</span>
          <span>{ended ? t('list.ended', { time: formatTime(link.revokedAt ?? link.expiresAt) }) : t('list.expires', { time: formatTime(link.expiresAt) })}</span>
          <span>{usage}</span>
          <span>{t(link.by === 'page' ? 'list.by.page' : 'list.by.agent')}</span>
          {link.note !== undefined ? <span>{link.note}</span> : null}
        </span>
      </div>
      <div className="dsf-item-actions">
        {link.dir !== true ? <button type="button" className="dsf-btn dsf-btn-sm" data-tinted="true" onClick={() => onPlay(link.path, link.name)}>{t('preview.show')}</button> : null}
        {url !== undefined && !ended ? <CopyButton text={url} t={t} label={t('list.copy')} /> : null}
        {!ended ? <button type="button" className="dsf-btn dsf-btn-sm" data-danger="true" onClick={() => { void onRevoke(link.id) }}>{t('list.revoke')}</button> : null}
      </div>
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
