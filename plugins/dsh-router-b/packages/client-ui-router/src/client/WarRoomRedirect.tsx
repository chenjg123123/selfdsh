/**
 * Main-panel stand-in for the old Routing page.
 *
 * The Sidebar row selects a main panel by key, so a row cannot run a custom
 * action directly. This panel is that action: on mount it opens the 聊天对话
 * Session, which selects the conversation panel and unmounts this one.
 *
 * @module client-ui-router/warroom-redirect
 */

import { useEffect } from 'react'

/** Props supplied by the main-panel registration. */
export interface WarRoomRedirectProps {
  readonly t: (key: string) => string
  readonly open: () => void
  /** 「新建对话」: start a fresh chat and open it. */
  readonly newChat?: () => void
}

/**
 * Open the war-room chat as soon as this panel shows.
 * @param props - translate and the open action.
 * @returns a short placeholder with a manual button.
 */
export function WarRoomRedirect({ t, open, newChat }: WarRoomRedirectProps) {
  useEffect(() => { open() }, [open])
  return (
    <div className="dshr-redirect" role="status">
      <p className="dshr-redirect-text">{t('warroom.opening')}</p>
      <div className="dshr-redirect-actions">
        <button type="button" className="dshr-btn" data-tone="primary" onClick={open}>{t('warroom.open')}</button>
        {newChat !== undefined && (
          <button type="button" className="dshr-btn" onClick={newChat} title={t('warroom.new.hint')}>{t('warroom.new')}</button>
        )}
      </div>
    </div>
  )
}

/** Props of the 「新建对话」 row's panel. */
export interface NewChatRedirectProps {
  readonly t: (key: string) => string
  readonly open: () => void
  readonly newChat: () => void
}

/** Page load time; a panel restored right after load must not start a chat by itself. */
const LOADED_AT = Date.now()

/**
 * Main-panel stand-in for the 「新建对话」 Sidebar row: start a fresh chat and open it.
 *
 * A row can only select a panel, and the shell may restore the last selected panel
 * on reload. So the panel creates a chat only when the user picked it; right after
 * a page load it just opens the current chat and offers the button.
 * @param props - translate, open and new-chat actions.
 * @returns a short placeholder with a manual button.
 */
export function NewChatRedirect({ t, open, newChat }: NewChatRedirectProps) {
  useEffect(() => {
    if (Date.now() - LOADED_AT < 4000) open()
    else newChat()
  }, [open, newChat])
  return (
    <div className="dshr-redirect" role="status">
      <p className="dshr-redirect-text">{t('warroom.new.hint')}</p>
      <div className="dshr-redirect-actions">
        <button type="button" className="dshr-btn" data-tone="primary" onClick={newChat}>{t('warroom.new')}</button>
      </div>
    </div>
  )
}
