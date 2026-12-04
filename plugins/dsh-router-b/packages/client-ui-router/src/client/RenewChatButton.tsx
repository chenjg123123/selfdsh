/**
 * 「更新」 in the conversation header.
 *
 * A chat that has talked for a long time carries a huge context; compaction keeps it
 * running but loses detail, and with it the user's goals. 「更新」 opens a new chat that
 * continues this one: the Host carries its 【目标笔记】, the user's latest words and its
 * unfinished tasks over, and the new chat starts from a clean context.
 *
 * Shown on chats only: a worker's or manager's session has no 「更新」.
 *
 * @module client-ui-router/renew-chat-button
 */

import { useState, useSyncExternalStore, type ReactNode } from 'react'
import type { RouterBoardController } from './controller.ts'

/** Props: the slot's runtime (`sessionId`) plus this plugin's inject face. */
export interface RenewChatButtonProps {
  /** The session whose header this is. */
  readonly sessionId?: string
  readonly controller: RouterBoardController
  readonly t: (key: string, values?: Record<string, string | number>) => string
  /** Start the renewed chat; resolves false when it could not be opened. */
  readonly renew: (from?: string) => Promise<boolean>
}

/**
 * Render the button, or nothing in a session that runs a task.
 * @param props - runtime and inject face.
 * @returns the button.
 */
export function RenewChatButton({ sessionId, controller, t, renew }: RenewChatButtonProps): ReactNode {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (typeof sessionId !== 'string' || sessionId === '') return null
  // A session that belongs to a dispatched task (worker or manager) is not a chat.
  if ((state.board?.tasks ?? []).some(task => task.workerSessionId === sessionId)) return null
  const label = busy ? t('renew.busy') : failed ? t('renew.failed') : t('renew.label')
  return (
    <button
      type="button"
      className="dshr-entry"
      data-router-renew
      data-tone={failed ? 'warn' : undefined}
      disabled={busy}
      title={t('renew.hint')}
      aria-label={t('renew.hint')}
      onClick={() => {
        if (busy) return
        setBusy(true)
        setFailed(false)
        void renew(sessionId)
          .then((ok) => { if (!ok) setFailed(true) })
          .catch(() => { setFailed(true) })
          .finally(() => { setBusy(false) })
      }}
    >
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
        <path d="M12.5 7.5A4.5 4.5 0 1 1 11 4.1M11.5 2v2.6H8.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{label}</span>
    </button>
  )
}
