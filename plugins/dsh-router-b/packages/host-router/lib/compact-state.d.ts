/**
 * 【未完成任务】: what is still open, re-posted to the 聊天对话 after its history is compacted.
 *
 * DSH condenses an old span of the conversation into one summary once the context grows
 * past its threshold (`@deepseek-ai/dsh-compaction-basic`, `thresholdRatio`). The summary
 * is written by a model and can drop a task that is still running or a question that is
 * still waiting on the human. The router knows both for certain: its board, and the
 * 【进度提醒】 lines that asked the human something and have not been closed since. After
 * every compaction of the anchor session it injects one short message listing them, so the
 * 聊天对话 carries on from facts rather than from the summary's recollection.
 */
import { type RouterTask } from './board.ts';
import { type NoticeMessage } from './notices.ts';
/** First line of the state message. */
export declare const STATE_HEAD = "\u3010\u672A\u5B8C\u6210\u4EFB\u52A1\u3011";
/** How long an unanswered question stays on the list. */
export declare const ASK_TTL_MS: number;
/** Most rows and questions each section lists; the rest are counted. */
export declare const STATE_MAX_LINES = 15;
/**
 * Questions put to the human through 【进度提醒】 that nothing has closed yet: the latest
 * ask line per subject, dropped when a later line says that subject finished or was
 * cancelled, or after {@link ASK_TTL_MS}. Kept in memory: a restart starts it empty.
 */
export declare class OpenAsks {
    private readonly bySubject;
    /** Feed every notice line, in the order they were posted. */
    note(line: string, now?: number): void;
    /** The open questions, oldest first. */
    list(now?: number): string[];
}
/** Whether an inbox message is a 【未完成任务】 the router posted earlier (and can replace). */
export declare function isStateMessage(message: NoticeMessage): boolean;
/** Lead line after a compaction (the default). */
export declare const COMPACT_INTRO = "\u8F83\u65E9\u7684\u5BF9\u8BDD\u521A\u88AB\u538B\u7F29\u6210\u603B\u7ED3\u3002\u4E0B\u9762\u662F\u538B\u7F29\u65F6\u8FD8\u6CA1\u4E86\u7ED3\u7684\u4E8B\uFF0C\u4EE5\u8FD9\u91CC\u4E3A\u51C6\uFF08\u5DF2\u7ECF\u5904\u7406\u8FC7\u7684\u53EF\u4EE5\u5FFD\u7565\uFF1B\u4E91\u7AEF\u4EFB\u52A1\u7684\u6700\u65B0\u60C5\u51B5\u7528 task_list \u67E5\uFF09\u3002";
/** Lead line in a chat just opened by 「新建对话」. */
export declare const NEW_CHAT_INTRO = "\u8FD9\u662F\u4E00\u4E2A\u65B0\u5F00\u7684\u804A\u5929\u5BF9\u8BDD\u3002\u4E0B\u9762\u662F\u4E4B\u524D\u7684\u5BF9\u8BDD\u91CC\u8FD8\u6CA1\u4E86\u7ED3\u7684\u4E8B\uFF0C\u5B83\u4EEC\u7684\u7ED3\u679C\u548C\u8FDB\u5EA6\u4EE5\u540E\u90FD\u4F1A\u53D1\u5230\u8FD9\u91CC\uFF08\u5DF2\u7ECF\u5904\u7406\u8FC7\u7684\u53EF\u4EE5\u5FFD\u7565\uFF1B\u4E91\u7AEF\u4EFB\u52A1\u7684\u6700\u65B0\u60C5\u51B5\u7528 task_list \u67E5\uFF09\u3002";
/** Lead line in a chat opened by 「更新」: the same work, carried on with a fresh context. */
export declare const RENEW_INTRO = "\u8FD9\u662F\u300C\u66F4\u65B0\u300D\u540E\u7684\u65B0\u5BF9\u8BDD\uFF1A\u7528\u6237\u5728\u4E0A\u4E00\u4E2A\u5BF9\u8BDD\u91CC\u7684\u5DE5\u4F5C\u63A5\u7740\u5728\u8FD9\u91CC\u505A\uFF0C\u4E0A\u4E0B\u6587\u4ECE\u96F6\u5F00\u59CB\u3002\u7528\u6237\u5B9A\u4E0B\u7684\u76EE\u6807\u3001\u8981\u6C42\u548C\u51B3\u5B9A\u5DF2\u7ECF\u5E26\u8FDB\u3010\u76EE\u6807\u7B14\u8BB0\u3011\uFF1B\u4E0B\u9762\u662F\u6CA1\u4E86\u7ED3\u7684\u4E8B\u548C\u7528\u6237\u6700\u8FD1\u7684\u539F\u8BDD\u3002\u5148\u6309\u8FD9\u4E9B\u63A5\u7740\u505A\uFF0C\u5BF9\u4E0D\u4E0A\u6216\u62FF\u4E0D\u51C6\u7684\u95EE\u7528\u6237\u3002";
/**
 * The text of one 【未完成任务】 message, or undefined when nothing is open (then nothing
 * is posted: an empty list would only cost tokens).
 * @param tasks - the router board.
 * @param asks - open questions from {@link OpenAsks.list}.
 * @param intro - lead line under the heading (after a compaction, or in a new chat).
 * @param extra - one more block at the end (the user's latest words, the last reply).
 */
export declare function compactStateText(tasks: readonly RouterTask[], asks: readonly string[], intro?: string, extra?: string): string | undefined;
/** Default context size (tokens) past which the router compacts the 聊天对话 itself. */
export declare const ANCHOR_COMPACT_TOKENS = 300000;
/** The part of DSH's compaction service (`ctx.compaction`) the router calls. */
export interface CompactionEngineLike {
    compactNow(agent: never, signal: AbortSignal): Promise<{
        readonly shadowedTokenCount?: number;
    } | null>;
}
/** What {@link AnchorCompactor} needs from the router. */
export interface AnchorCompactorDeps {
    /** Tokens past which to compact; 0 turns it off. */
    readonly threshold: number;
    /** The live 聊天对话 Agent, if any. */
    agent(): {
        readonly status?: string;
    } | undefined;
    /** That Agent's compaction service (it lives inside the agent preset), if any. */
    engine(agent: object): CompactionEngineLike | undefined;
    readonly log: {
        info(message: string): void;
        warn(message: string): void;
    };
    readonly now?: () => number;
    /** Wait after a turn ends, and between checks for idle. Default 1500 ms. */
    readonly retryMs?: number;
}
/**
 * Keeps the 聊天对话 under {@link AnchorCompactorDeps.threshold} tokens.
 *
 * Fed the context size of each of its replies ({@link sample}) and told when a turn ends
 * ({@link turnEnded}); once the last size is past the threshold it waits for the Agent to
 * be idle and calls `compactNow`, the same call `/compact` makes. A turn that starts in the
 * meantime only delays it (DSH refuses a compaction while the Agent works: `busy`).
 */
export declare class AnchorCompactor {
    private readonly deps;
    private tokens;
    private running;
    private timer;
    private pausedUntil;
    private warnedNoEngine;
    private readonly abort;
    constructor(deps: AnchorCompactorDeps);
    /** The context size the 聊天对话's latest model call reported. */
    sample(tokens: number | undefined): void;
    /** History was just compacted (by this or by anything else): the old size no longer holds. */
    compacted(): void;
    /** A turn of the 聊天对话 ended: compact soon if it has grown past the threshold. */
    turnEnded(): void;
    /** Stop any pending check and cancel a compaction in flight. */
    dispose(): void;
    private due;
    private schedule;
    private run;
}
