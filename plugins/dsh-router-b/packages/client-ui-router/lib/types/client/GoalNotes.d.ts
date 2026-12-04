/**
 * 「目标笔记」 on the task board: what the user set in the current chat (goals,
 * requirements, ideas, decisions, questions to ask). The chat reads the same note on
 * every reply, so this is where the user sees, at a glance, what it is holding on to,
 * and corrects it without having to argue with the chat.
 *
 * Writes go to the Host's bridge (`/api/router/goals`); the board refreshes after each.
 *
 * @module client-ui-router/goal-notes
 */
import { type ReactNode } from 'react';
import type { GoalsView } from './contract.ts';
/** Props of the section. */
export interface GoalNotesSectionProps {
    readonly goals: GoalsView | undefined;
    readonly t: (key: string, values?: Record<string, string | number>) => string;
    /** Re-read the board after a change. */
    readonly reload: () => void;
    /** Bridge base, for tests. */
    readonly base?: string;
}
/**
 * Render the note: open entries by kind, the last few finished ones, and a one-line add form.
 * @param props - the note, translate, and a reload hook.
 * @returns the section, or nothing without a current chat.
 */
export declare function GoalNotesSection({ goals, t, reload, base }: GoalNotesSectionProps): ReactNode;
/** Styles of the section, in the board's own tokens (light and dark follow them). */
export declare const GOAL_NOTES_CSS = "\n.dshrc-gn{margin:var(--sp-3) var(--sp-2) var(--sp-4);padding:var(--sp-3) 14px;border-radius:14px;background:var(--c-surface)}\n.dshrc-gn-head{display:flex;align-items:baseline;gap:var(--sp-2)}\n.dshrc-gn-h{font-size:13px;font-weight:600;line-height:18px;color:var(--c-text)}\n.dshrc-gn-from{font-size:11.5px;color:var(--c-text3)}\n.dshrc-gn-hint,.dshrc-gn-empty{margin:2px 0 0;font-size:12px;line-height:17px;color:var(--c-text3)}\n.dshrc-gn-empty{margin-top:var(--sp-2);color:var(--c-text2)}\n.dshrc-gn-group{margin-top:var(--sp-3)}\n.dshrc-gn-kind{display:block;margin-bottom:2px;font-size:11.5px;font-weight:500;line-height:16px;color:var(--c-text3)}\n.dshrc-gn-list{display:flex;flex-direction:column;gap:2px;margin:0;padding:0;list-style:none}\n.dshrc-gn-item{display:flex;align-items:flex-start;gap:var(--sp-2);padding:4px 2px;border-radius:8px;font-size:13px;line-height:19px;color:var(--c-text)}\n.dshrc-gn-item:hover{background:var(--c-hover)}\n.dshrc-gn-item[data-done] .dshrc-gn-text{color:var(--c-text3);text-decoration:line-through}\n.dshrc-gn-text{flex:1;min-width:0;overflow-wrap:anywhere}\n.dshrc-gn-check{flex:none;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-top:0.5px;padding:0;border:1.5px solid color-mix(in srgb,var(--c-text3) 70%,transparent);border-radius:50%;background:transparent;color:#fff;cursor:pointer;transition:background-color .15s ease,border-color .15s ease}\n.dshrc-gn-check:hover{border-color:var(--c-accent)}\n.dshrc-gn-check[aria-pressed=\"true\"]{border-color:var(--c-accent);background:var(--c-accent)}\n.dshrc-gn-rm{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--c-text3);cursor:pointer;opacity:0;transition:opacity .15s ease,background-color .15s ease}\n.dshrc-gn-item:hover .dshrc-gn-rm,.dshrc-gn-rm:focus-visible{opacity:1}\n.dshrc-gn-rm:hover{background:var(--c-press);color:var(--c-text)}\n.dshrc-gn-check:focus-visible,.dshrc-gn-rm:focus-visible,.dshrc-gn-more:focus-visible,.dshrc-gn-add:focus-visible{outline:2px solid var(--c-accent);outline-offset:2px}\n.dshrc-gn-more{padding:0;border:0;background:transparent;color:var(--c-accent);font:inherit;font-size:12px;cursor:pointer}\n.dshrc-gn-form{display:flex;gap:var(--sp-2);margin-top:var(--sp-3)}\n.dshrc-gn-select,.dshrc-gn-input{height:var(--h-input);border:0;border-radius:var(--r-ctl);background:var(--c-raised);color:var(--c-text);font:inherit;font-size:13px}\n.dshrc-gn-select{flex:none;padding:0 var(--sp-2)}\n.dshrc-gn-input{flex:1;min-width:0;padding:0 var(--sp-3)}\n.dshrc-gn-select:focus-visible,.dshrc-gn-input:focus-visible{outline:none;box-shadow:0 0 0 1.5px var(--c-accent)}\n.dshrc-gn-add{flex:none;height:var(--h-input);padding:0 14px;border:0;border-radius:999px;background:var(--c-accent);color:#fff;font:inherit;font-size:13px;font-weight:500;cursor:pointer}\n.dshrc-gn-add:disabled{opacity:.4;cursor:default}\n.dshrc-gn-err{display:block;margin-top:var(--sp-2);font-size:12px;color:var(--st-failed-text)}\n@media (hover:none){.dshrc-gn-rm{opacity:1}}\n@media (prefers-reduced-motion:reduce){.dshrc-gn-check,.dshrc-gn-rm{transition:none}}\n";
