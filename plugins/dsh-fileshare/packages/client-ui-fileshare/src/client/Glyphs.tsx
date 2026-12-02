/**
 * Small line glyphs for the 文件中转 page: one per file kind and per link kind,
 * drawn with `currentColor` so the tile around them picks the colour.
 */

import type { ReactNode } from 'react'

export type GlyphName = 'download' | 'upload' | 'video' | 'audio' | 'image' | 'text' | 'dir' | 'file' | 'link' | 'check' | 'inbox' | 'eye'

const PATHS: Record<GlyphName, string> = {
  download: 'M10 3.5v9m0 0-3.5-3.5M10 12.5l3.5-3.5M4.5 15.5h11',
  upload: 'M10 12.5v-9m0 0L6.5 7M10 3.5 13.5 7M4.5 15.5h11',
  video: 'M3.5 6a1.5 1.5 0 0 1 1.5-1.5h6.5A1.5 1.5 0 0 1 13 6v8a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 14V6Zm9.5 2.5 3.5-2v7l-3.5-2',
  audio: 'M8 14.5V5l7-1.5V13M8 14.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm7-1.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  image: 'M4.5 3.5h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Zm-1 10 4-4 3.5 3.5 2-2 3.5 3.5M12.5 7.5h.01',
  text: 'M6 3.5h5.5L15 7v9.5H6a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Zm5-0v4h4M7.5 10.5h5M7.5 13h5',
  dir: 'M3.5 6V5a1.5 1.5 0 0 1 1.5-1.5h3l1.5 2h5.5A1.5 1.5 0 0 1 16.5 7v7.5A1.5 1.5 0 0 1 15 16H5a1.5 1.5 0 0 1-1.5-1.5V6Z',
  file: 'M6 3.5h5.5L15 7v9.5H6a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Zm5-0v4h4',
  link: 'M8.5 11.5a3 3 0 0 0 4.24 0l2.5-2.5a3 3 0 0 0-4.24-4.24l-.75.75M11.5 8.5a3 3 0 0 0-4.24 0l-2.5 2.5a3 3 0 0 0 4.24 4.24l.75-.75',
  check: 'M4.5 10.5 8 14l7.5-8',
  inbox: 'M3.5 11.5 5.5 4.5h9l2 7M3.5 11.5V15a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-3.5M3.5 11.5h4l1 2h3l1-2h4',
  eye: 'M2.5 10s2.75-5.5 7.5-5.5S17.5 10 17.5 10 14.75 15.5 10 15.5 2.5 10 2.5 10Zm7.5 2.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Z',
}

export function Glyph({ name, size = 18 }: { readonly name: GlyphName; readonly size?: number }): ReactNode {
  return (
    <svg className="dsf-glyph" width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d={PATHS[name]} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** A rounded tile with a glyph, tinted by `data-tone` in the stylesheet. */
export function GlyphTile({ name, tone, label, size = 'md' }: {
  readonly name: GlyphName
  readonly tone: string
  readonly label?: string
  readonly size?: 'md' | 'lg'
}): ReactNode {
  return (
    <span className="dsf-tile" data-tone={tone} data-size={size} {...(label !== undefined ? { role: 'img', 'aria-label': label, title: label } : { 'aria-hidden': true })}>
      <Glyph name={name} size={size === 'lg' ? 22 : 18} />
    </span>
  )
}
