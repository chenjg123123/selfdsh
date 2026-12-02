/**
 * Main-panel stand-in for the old Routing page.
 *
 * The Sidebar row selects a main panel by key, so a row cannot run a custom
 * action directly. This panel is that action: on mount it opens the 聊天对话
 * Session, which selects the conversation panel and unmounts this one.
 *
 * @module client-ui-router/warroom-redirect
 */
/** Props supplied by the main-panel registration. */
export interface WarRoomRedirectProps {
    readonly t: (key: string) => string;
    readonly open: () => void;
    /** 「新建对话」: start a fresh chat and open it. */
    readonly newChat?: () => void;
}
/**
 * Open the war-room chat as soon as this panel shows.
 * @param props - translate and the open action.
 * @returns a short placeholder with a manual button.
 */
export declare function WarRoomRedirect({ t, open, newChat }: WarRoomRedirectProps): import("react").JSX.Element;
/** Props of the 「新建对话」 row's panel. */
export interface NewChatRedirectProps {
    readonly t: (key: string) => string;
    readonly open: () => void;
    readonly newChat: () => void;
}
/**
 * Main-panel stand-in for the 「新建对话」 Sidebar row: start a fresh chat and open it.
 *
 * A row can only select a panel, and the shell may restore the last selected panel
 * on reload. So the panel creates a chat only when the user picked it; right after
 * a page load it just opens the current chat and offers the button.
 * @param props - translate, open and new-chat actions.
 * @returns a short placeholder with a manual button.
 */
export declare function NewChatRedirect({ t, open, newChat }: NewChatRedirectProps): import("react").JSX.Element;
