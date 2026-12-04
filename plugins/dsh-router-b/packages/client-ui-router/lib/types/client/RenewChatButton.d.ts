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
import { type ReactNode } from 'react';
import type { RouterBoardController } from './controller.ts';
/** Props: the slot's runtime (`sessionId`) plus this plugin's inject face. */
export interface RenewChatButtonProps {
    /** The session whose header this is. */
    readonly sessionId?: string;
    readonly controller: RouterBoardController;
    readonly t: (key: string, values?: Record<string, string | number>) => string;
    /** Start the renewed chat; resolves false when it could not be opened. */
    readonly renew: (from?: string) => Promise<boolean>;
}
/**
 * Render the button, or nothing in a session that runs a task.
 * @param props - runtime and inject face.
 * @returns the button.
 */
export declare function RenewChatButton({ sessionId, controller, t, renew }: RenewChatButtonProps): ReactNode;
