/**
 * Nav-row glyph for 「新建对话」: a speech bubble with a plus.
 *
 * @module client-ui-router/new-chat-icon
 */

import type { ReactNode } from 'react'
import type { RoutingIconProps } from './RoutingIcon.tsx'

/**
 * Draw the glyph.
 * @param props - render props from the slot.
 */
export function NewChatIcon({ size = 18, active = false }: RoutingIconProps): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true" style={{ opacity: active ? 1 : 0.72 }}>
      <path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5v6.5a1.5 1.5 0 0 1-1.5 1.5H8l-3.2 2.6V12.5h-.3A1.5 1.5 0 0 1 3 11V4.5Z"
        stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M9 5.6v4.8M6.6 8h4.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}
