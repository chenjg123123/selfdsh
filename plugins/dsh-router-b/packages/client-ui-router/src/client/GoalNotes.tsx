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

import { useState, type FormEvent, type ReactNode } from 'react'
import type { GoalItemView, GoalKind, GoalsView } from './contract.ts'

/** Order the kinds are shown in, and the kinds a person can add from here. */
const KINDS: readonly GoalKind[] = ['goal', 'constraint', 'decision', 'idea', 'question']
const ADDABLE: readonly GoalKind[] = ['goal', 'constraint', 'idea']

/** Finished entries shown before the rest are folded into a count. */
const DONE_SHOWN = 3

/** Props of the section. */
export interface GoalNotesSectionProps {
  readonly goals: GoalsView | undefined
  readonly t: (key: string, values?: Record<string, string | number>) => string
  /** Re-read the board after a change. */
  readonly reload: () => void
  /** Bridge base, for tests. */
  readonly base?: string
}

/** Post one change; throws with the Host's message on refusal. */
async function change(base: string, sessionId: string, body: Record<string, unknown>): Promise<void> {
  const response = await fetch(`${base}/goals`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId, ...body }),
  })
  if (!response.ok) {
    const detail = await response.json().catch(() => undefined) as { message?: unknown } | undefined
    throw new Error(typeof detail?.message === 'string' ? detail.message : `HTTP ${String(response.status)}`)
  }
}

const CHECK = 'M3.5 8.5l3 3 6-7'
const CROSS = 'M5 5l6 6M11 5l-6 6'

function Glyph({ d }: { d: string }): ReactNode {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
      <path d={d} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * Render the note: open entries by kind, the last few finished ones, and a one-line add form.
 * @param props - the note, translate, and a reload hook.
 * @returns the section, or nothing without a current chat.
 */
export function GoalNotesSection({ goals, t, reload, base = '/api/router' }: GoalNotesSectionProps): ReactNode {
  const [text, setText] = useState('')
  const [kind, setKind] = useState<GoalKind>('goal')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showDone, setShowDone] = useState(false)
  if (goals === undefined) return null
  const sessionId = goals.sessionId
  const open = goals.items.filter(item => item.done !== true)
  const done = goals.items.filter(item => item.done === true).reverse()

  const run = async (body: Record<string, unknown>): Promise<boolean> => {
    setBusy(true)
    setError('')
    try {
      await change(base, sessionId, body)
      reload()
      return true
    } catch {
      setError(t('goals.failed'))
      return false
    } finally {
      setBusy(false)
    }
  }
  const submit = (event: FormEvent): void => {
    event.preventDefault()
    const value = text.trim()
    if (value === '' || busy) return
    void run({ action: 'add', kind, text: value }).then((ok) => { if (ok) setText('') })
  }
  const row = (item: GoalItemView): ReactNode => (
    <li key={item.id} className="dshrc-gn-item" data-done={item.done === true ? '' : undefined} data-goal-id={item.id}>
      <button type="button" className="dshrc-gn-check" disabled={busy}
        aria-pressed={item.done === true}
        title={t(item.done === true ? 'goals.reopen' : 'goals.done')} aria-label={t(item.done === true ? 'goals.reopen' : 'goals.done')}
        onClick={() => { void run({ action: item.done === true ? 'reopen' : 'done', id: item.id }) }}>
        {item.done === true && <Glyph d={CHECK} />}
      </button>
      <span className="dshrc-gn-text">{item.text}</span>
      <button type="button" className="dshrc-gn-rm" disabled={busy}
        title={t('goals.remove')} aria-label={t('goals.remove')}
        onClick={() => { void run({ action: 'remove', id: item.id }) }}>
        <Glyph d={CROSS} />
      </button>
    </li>
  )

  return (
    <section className="dshrc-gn" data-goal-notes aria-label={t('goals.title')}>
      <div className="dshrc-gn-head">
        <span className="dshrc-gn-h">{t('goals.title')}</span>
        {goals.from !== undefined && <span className="dshrc-gn-from">{t('goals.carried')}</span>}
      </div>
      <p className="dshrc-gn-hint">{t('goals.hint')}</p>
      {open.length === 0 && done.length === 0 && <p className="dshrc-gn-empty">{t('goals.empty')}</p>}
      {KINDS.map((each) => {
        const rows = open.filter(item => item.kind === each)
        if (rows.length === 0) return null
        return (
          <div key={each} className="dshrc-gn-group">
            <span className="dshrc-gn-kind">{t(`goals.kind.${each}`)}</span>
            <ul className="dshrc-gn-list">{rows.map(row)}</ul>
          </div>
        )
      })}
      {done.length > 0 && (
        <div className="dshrc-gn-group">
          <button type="button" className="dshrc-gn-more" aria-expanded={showDone} onClick={() => { setShowDone(!showDone) }}>
            {t('goals.doneCount', { n: done.length })}
          </button>
          {showDone && <ul className="dshrc-gn-list">{done.slice(0, DONE_SHOWN * 4).map(row)}</ul>}
        </div>
      )}
      <form className="dshrc-gn-form" onSubmit={submit}>
        <select className="dshrc-gn-select" value={kind} aria-label={t('goals.title')}
          onChange={(event) => { setKind(event.target.value as GoalKind) }}>
          {ADDABLE.map(each => <option key={each} value={each}>{t(`goals.kind.${each}`)}</option>)}
        </select>
        <input className="dshrc-gn-input" value={text} placeholder={t('goals.placeholder')} maxLength={400}
          onChange={(event) => { setText(event.target.value) }} />
        <button type="submit" className="dshrc-gn-add" disabled={busy || text.trim() === ''}>{t('goals.add')}</button>
      </form>
      {error !== '' && <span className="dshrc-gn-err" role="alert">{error}</span>}
    </section>
  )
}

/** Styles of the section, in the board's own tokens (light and dark follow them). */
export const GOAL_NOTES_CSS = `
.dshrc-gn{margin:var(--sp-3) var(--sp-2) var(--sp-4);padding:var(--sp-3) 14px;border-radius:14px;background:var(--c-surface)}
.dshrc-gn-head{display:flex;align-items:baseline;gap:var(--sp-2)}
.dshrc-gn-h{font-size:13px;font-weight:600;line-height:18px;color:var(--c-text)}
.dshrc-gn-from{font-size:11.5px;color:var(--c-text3)}
.dshrc-gn-hint,.dshrc-gn-empty{margin:2px 0 0;font-size:12px;line-height:17px;color:var(--c-text3)}
.dshrc-gn-empty{margin-top:var(--sp-2);color:var(--c-text2)}
.dshrc-gn-group{margin-top:var(--sp-3)}
.dshrc-gn-kind{display:block;margin-bottom:2px;font-size:11.5px;font-weight:500;line-height:16px;color:var(--c-text3)}
.dshrc-gn-list{display:flex;flex-direction:column;gap:2px;margin:0;padding:0;list-style:none}
.dshrc-gn-item{display:flex;align-items:flex-start;gap:var(--sp-2);padding:4px 2px;border-radius:8px;font-size:13px;line-height:19px;color:var(--c-text)}
.dshrc-gn-item:hover{background:var(--c-hover)}
.dshrc-gn-item[data-done] .dshrc-gn-text{color:var(--c-text3);text-decoration:line-through}
.dshrc-gn-text{flex:1;min-width:0;overflow-wrap:anywhere}
.dshrc-gn-check{flex:none;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-top:0.5px;padding:0;border:1.5px solid color-mix(in srgb,var(--c-text3) 70%,transparent);border-radius:50%;background:transparent;color:#fff;cursor:pointer;transition:background-color .15s ease,border-color .15s ease}
.dshrc-gn-check:hover{border-color:var(--c-accent)}
.dshrc-gn-check[aria-pressed="true"]{border-color:var(--c-accent);background:var(--c-accent)}
.dshrc-gn-rm{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--c-text3);cursor:pointer;opacity:0;transition:opacity .15s ease,background-color .15s ease}
.dshrc-gn-item:hover .dshrc-gn-rm,.dshrc-gn-rm:focus-visible{opacity:1}
.dshrc-gn-rm:hover{background:var(--c-press);color:var(--c-text)}
.dshrc-gn-check:focus-visible,.dshrc-gn-rm:focus-visible,.dshrc-gn-more:focus-visible,.dshrc-gn-add:focus-visible{outline:2px solid var(--c-accent);outline-offset:2px}
.dshrc-gn-more{padding:0;border:0;background:transparent;color:var(--c-accent);font:inherit;font-size:12px;cursor:pointer}
.dshrc-gn-form{display:flex;gap:var(--sp-2);margin-top:var(--sp-3)}
.dshrc-gn-select,.dshrc-gn-input{height:var(--h-input);border:0;border-radius:var(--r-ctl);background:var(--c-raised);color:var(--c-text);font:inherit;font-size:13px}
.dshrc-gn-select{flex:none;padding:0 var(--sp-2)}
.dshrc-gn-input{flex:1;min-width:0;padding:0 var(--sp-3)}
.dshrc-gn-select:focus-visible,.dshrc-gn-input:focus-visible{outline:none;box-shadow:0 0 0 1.5px var(--c-accent)}
.dshrc-gn-add{flex:none;height:var(--h-input);padding:0 14px;border:0;border-radius:999px;background:var(--c-accent);color:#fff;font:inherit;font-size:13px;font-weight:500;cursor:pointer}
.dshrc-gn-add:disabled{opacity:.4;cursor:default}
.dshrc-gn-err{display:block;margin-top:var(--sp-2);font-size:12px;color:var(--st-failed-text)}
@media (hover:none){.dshrc-gn-rm{opacity:1}}
@media (prefers-reduced-motion:reduce){.dshrc-gn-check,.dshrc-gn-rm{transition:none}}
`
