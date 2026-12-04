/**
 * 【目标笔记】: what the user wants, kept per chat and put in front of the model on every request.
 *
 * A long chat is compacted into a model-written summary, and that summary drops things:
 * the goal the user set an hour ago, the approach they rejected, the constraint they gave
 * once. After that the chat guesses, and it rarely asks. This module keeps those facts
 * outside the conversation, one small JSON document per chat:
 *
 * - **items**: goals, requirements and constraints, the user's ideas, decisions made, and
 *   questions still to ask. The chat writes them with the `goal_note` tool (or a human from
 *   the panel); a goal can be marked done.
 * - **said**: the user's own latest messages, recorded automatically (not curated), so a
 *   chat that was just compacted or renewed can read what the user actually wrote.
 *
 * The items are rendered into a runtime-context contribution ({@link noteContextText}).
 * DSH sends runtime context as a `<system-reminder>` user message only when its text
 * changes, and sends it again after a compaction removed it, so the note costs nothing on
 * an unchanged turn, keeps the prompt cache, and survives every compaction. The `said`
 * list changes every turn, so it is deliberately not in that text: it is re-posted only
 * after a compaction and when a chat is renewed ({@link saidText}).
 *
 * One file per chat under `<boardDir>/goals/<session>.json`, written through a temp file.
 * Reads are synchronous and cached: the context provider is called on every request and
 * must not wait.
 *
 * @module host-router/goals
 */
/** What one entry of the note is. */
export type GoalKind = 'goal' | 'constraint' | 'idea' | 'decision' | 'question';
/** Every kind, in the order the note lists them. */
export declare const GOAL_KINDS: readonly GoalKind[];
/** Heading of each kind in the rendered note. */
export declare const KIND_LABEL: Record<GoalKind, string>;
/** Who wrote an entry. */
export type GoalAuthor = 'chat' | 'human';
/** One entry of the note. */
export interface GoalItem {
    readonly id: string;
    readonly kind: GoalKind;
    readonly text: string;
    readonly at: string;
    readonly by: GoalAuthor;
    /** A goal reached, or a question answered: kept short in the note, not as an open item. */
    readonly done?: boolean;
    readonly doneAt?: string;
}
/** One message the user typed in the chat. */
export interface SaidEntry {
    readonly at: string;
    readonly text: string;
}
/** The whole note of one chat, as persisted. */
export interface ChatNote {
    readonly version: 1;
    readonly items: readonly GoalItem[];
    readonly said: readonly SaidEntry[];
    /** Chat this note was carried over from by 「更新」. */
    readonly from?: string;
}
/** Limits that keep the note (and every request that carries it) small. */
export declare const GOAL_ITEM_LIMIT = 60;
export declare const GOAL_TEXT_LIMIT = 400;
export declare const SAID_LIMIT = 12;
export declare const SAID_TEXT_LIMIT = 600;
/** Finished goals the note still shows (newest), so the chat knows what was already reached. */
export declare const DONE_SHOWN = 5;
/** Whether a value names a kind. */
export declare function isGoalKind(value: unknown): value is GoalKind;
/** File-system-safe stem for a session id. */
export declare function noteFileStem(sessionId: string): string;
/**
 * Whether a user-role message is something the user typed, not a message the router or
 * the harness put there (【进度提醒】, 【未完成任务】, 【系统通知】, a `<system-reminder>` …).
 */
export declare function isTypedByUser(text: string): boolean;
/** Per-chat notes. One instance per plugin activation. */
export declare class GoalNotes {
    private readonly dir;
    private readonly now;
    private readonly cache;
    /** Listeners told after a note changed (the panel refreshes). */
    private readonly listeners;
    constructor(dir: string, now?: () => Date);
    /** Where one chat's note lives. */
    pathOf(sessionId: string): string;
    /** The note of one chat (empty when it has none). Synchronous: read once, then cached. */
    get(sessionId: string): ChatNote;
    /** Be told when any note changes. */
    onChange(listener: (sessionId: string) => void): () => void;
    private save;
    /**
     * Add one entry. A goal or question the note already holds (same kind, same text) is
     * not added twice; it is returned as is.
     */
    add(sessionId: string, kind: GoalKind, text: string, by?: GoalAuthor): GoalItem;
    /** Change one entry's text or kind, or mark it done / open again. */
    update(sessionId: string, id: string, change: {
        readonly text?: string;
        readonly kind?: GoalKind;
        readonly done?: boolean;
    }): GoalItem;
    /** Remove one entry. */
    remove(sessionId: string, id: string): boolean;
    /** Record one message the user typed (the newest {@link SAID_LIMIT} are kept). */
    said(sessionId: string, text: string): void;
    /**
     * 「更新」: start `to`'s note from `from`'s: every open entry, the finished goals still
     * shown, and the user's latest words. `to`'s own entries (if any) are kept.
     * @returns how many entries were carried over.
     */
    carry(from: string, to: string): number;
}
/** First line of the note in the model's context. */
export declare const NOTE_HEAD = "\u3010\u76EE\u6807\u7B14\u8BB0\u3011";
/**
 * The note as the model reads it on every request (runtime context).
 *
 * It names the ids, so the chat can update an entry; finished goals are listed last and
 * briefly. An empty note still says what the note is for, because the chat has to start it.
 */
export declare function noteContextText(note: ChatNote): string;
/**
 * The user's own latest words, for a chat that just lost them (compacted or renewed).
 * @param note - the chat's note.
 * @param max - how many messages, newest last.
 * @returns the text, or undefined when there is nothing to show.
 */
export declare function saidText(note: ChatNote, max?: number): string | undefined;
/**
 * The goals and requirements a worker should keep in mind, for the text it is handed.
 * Ideas are left out (they are for the chat to weigh), and so are questions.
 * @returns the block, or undefined when the note has none.
 */
export declare function workerGoalsText(note: ChatNote, limit?: number): string | undefined;
