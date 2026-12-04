/**
 * Browser entry of the router panel.
 *
 * It contributes three things and nothing else:
 *   1. a right-Sidebar tab type (`sidebarRightTabs.register`) plus its body in
 *      the keyed `sidebar.right.pane.tab` seat and its chip title;
 *   2. a header button in the conversation so the panel is reachable without a
 *      shortcut;
 *   3. its dictionaries.
 *
 * It also hosts the board's extension tabs (`board-tabs.ts`): other plugins
 * register a tab in a `globalThis` registry and the board draws it.
 *
 * The panel draws its own left rail (projects + API-key status) inside the right
 * column: the app's left Sidebar has no free content seat for a third-party
 * plugin — `sidebar` is a single slot occupied by `dsh-client-ui-sidebar`, whose
 * content holes (`sidebar.workspaces`, `sidebar.settings`) belong to ui-workspace
 * and ui-settings, and whose free holes are navigation *rows*, not containers.
 * See `docs/NATIVE-ENTRYPOINTS.md`.
 *
 * No Harness package is imported as a value: a Client plugin runs inside the
 * Web module loader, where `@deepseek-ai/dsh-*` specifiers are module-table
 * entries, not dependencies (see the authoring guide shipped with the app,
 * `dsh-agent-preset/skills/dsh-doc/references/practices.md`). Everything is
 * React plus this package's own CSS.
 */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { SidebarRightTabDefinition } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { HostActions } from './contract.ts'
import { asCredentialViews } from './credentials.ts'
import { RouterBoardController } from './controller.ts'
import { RouterPanelTitle } from './RouterPanelTitle.tsx'
import { RouterPanelButton } from './RouterPanelButton.tsx'
import { RenewChatButton } from './RenewChatButton.tsx'
import { BrandMark, BrandName } from './Brand.tsx'
import { RoutingIcon } from './RoutingIcon.tsx'
import { CompactBoard } from './CompactBoard.tsx'
import { NewChatRedirect, WarRoomRedirect } from './WarRoomRedirect.tsx'
import { NewChatIcon } from './NewChatIcon.tsx'
import { ModelTiers, installModelTierStyles } from './ModelTiers.tsx'
import { boardTabs } from './board-tabs.ts'
import { DICTIONARIES, NS } from './locales.ts'
import { installStyles } from './styles.ts'
import { createHostSource, createHttpActions, resolveSource, type BoardSource } from './source.ts'

/** Tab type id; also the key the body and title register under. */
export const TAB_ID = 'dsh-client-ui-router/board'

/** Tab kind the opener names. */
export const TAB_KIND = 'router-board'

/**
 * Key of the main panel, and the `id` of its Sidebar row.
 *
 * `main` is keyed, so this key sits beside the reserved `conversation` panel
 * rather than taking its place. The same value links the row to the panel: the
 * Sidebar selects the panel whose key equals the row's `id`.
 */
export const PANEL_ID = 'router/routing'
/** Main panel behind the 「新建对话」 Sidebar row. */
export const NEW_CHAT_PANEL_ID = 'router/new-chat'

/**
 * Services this plugin cannot work without.
 *
 * Deliberately minimal: the router Remote is NOT listed, so a profile without the
 * Host half still loads the panel and shows labelled sample data instead of
 * deactivating the plugin. Optional services are read defensively in `apply`.
 */
export const inject = ['slots', 'locale', 'sidebarRightTabs', 'sidebarRight']

/** Tab-type declaration, registered once. */
function boardTabDefinition(t: (key: string) => string): SidebarRightTabDefinition {
  return {
    id: TAB_ID,
    kind: TAB_KIND,
    priority: 'extension',
    // One board for the whole profile, not one per Session: the panel reports on
    // every worker, so a second copy would say the same thing twice.
    multiple: false,
    keepMounted: true,
    title: () => t('panel.title'),
  }
}

/**
 * Register the panel.
 * @param ctx - Client Context carrying slots, locale, and the right Sidebar.
 */
export function apply(ctx: ClientContext): void {
  applyInner(ctx)
}

/**
 * Read a service the plugin does NOT declare in {@link inject}.
 *
 * Cordis 4.1 throws on `ctx.<name>` for any name the plugin did not inject, so
 * an optional service cannot be probed with a property read — the read itself
 * aborts `apply()` before a single slot registers. `ctx.get` is the supported
 * way to look up something that may legitimately be absent.
 * @param ctx - Client plugin context.
 * @param name - Service name to resolve.
 * @returns the service, or undefined when this profile does not provide it.
 */
function optionalService<T>(ctx: ClientContext, name: string): T | undefined {
  const get = (ctx as unknown as { get?: (key: string) => unknown }).get
  if (typeof get !== 'function') return undefined
  return get.call(ctx, name) as T | undefined
}

/**
 * Read a property that cordis may refuse.
 *
 * A Remote is itself a context: reading a sub-service it does not expose throws
 * exactly like a top-level uninjected name. Every optional capability behind the
 * Remote is therefore probed through here, so a Host half that publishes only
 * part of the surface degrades to the HTTP bridge instead of aborting `apply()`.
 * @param read - thunk performing the property read.
 * @returns the value, or undefined when the read is refused or absent.
 */
function safeGet<T>(read: () => T | undefined): T | undefined {
  try {
    return read()
  } catch {
    return undefined
  }
}


/** Loose view of the right Sidebar members the shim does not type. */
interface SidebarRightLoose {
  openTab(kind: string): void
  active?(): { id: string; kind: string } | undefined
  isExpanded?(): boolean
  hide?(tabId: string): void
}

/**
 * Open the current 聊天对话 Session (the Host decides which: the one last used to dispatch, or the newest).
 * @param ctx - client context.
 * @returns true once the open was issued.
 */
async function openAnchor(ctx: ClientContext): Promise<boolean> {
  const ui = optionalService<NonNullable<ClientContext['uiWorkspace']>>(ctx, 'uiWorkspace')
  if (ui === undefined) return false
  let anchorId: string
  try {
    const response = await fetch('/api/router/anchor')
    if (!response.ok) return false
    const body = await response.json() as { sessionId?: unknown }
    if (typeof body.sessionId !== 'string') return false
    anchorId = body.sessionId
  } catch {
    return false
  }
  try {
    ui.openSession(anchorId)
    return true
  } catch {
    return false
  }
}

/** Folder paths compared the way the Host reports them (no trailing slash; Windows case and slashes ignored). */
function samePath(a: string, b: string): boolean {
  const norm = (p: string) => {
    const trimmed = p.replace(/[\\/]+$/, '')
    return /^[A-Za-z]:/.test(trimmed) ? trimmed.replace(/\\/g, '/').toLowerCase() : trimmed
  }
  return norm(a) === norm(b)
}

/**
 * The Workspace a new chat starts in: the one holding the current chat, else the one
 * registered for the chat folder, else that folder registered now. That is what lets
 * 「新建对话」 open straight into a chat you can type in, without picking a workspace.
 * @param ctx - client context.
 * @param current - the current chat and the folder new chats start in.
 * @returns the Workspace id, or undefined when there is no Workspace service.
 */
async function chatWorkspace(ctx: ClientContext, current: { sessionId?: string; cwd?: string }): Promise<string | undefined> {
  const workspaces = optionalService<NonNullable<ClientContext['workspaces']>>(ctx, 'workspaces')
  if (workspaces === undefined) return undefined
  const items = workspaces.list.getSnapshot().items
  const holding = current.sessionId === undefined ? undefined : items.find(item => item.sessionIds.includes(current.sessionId as string))
  if (holding !== undefined) return holding.workspaceId
  if (current.cwd === undefined) return undefined
  const registered = items.find(item => samePath(item.path, current.cwd as string))
  if (registered !== undefined) return registered.workspaceId
  if (workspaces.create === undefined) return undefined
  return (await workspaces.create({ path: current.cwd })).workspaceId
}

/** A 「新建对话」 request in flight, so a double click starts one chat, not two. */
let creating: Promise<boolean> | undefined

/**
 * 「新建对话」: open a fresh chat, make it the current one (unfinished tasks carry over).
 *
 * The chat is opened the way DSH's own 「新会话」 opens one, in the chat's Workspace, so
 * it is ready to type in. Only without Workspace navigation does the Host start it.
 *
 * 「更新」 (`renew`) is the same with the chat it continues named: the Host carries that
 * chat's 【目标笔记】, the user's latest words and its open work into the new one, so a
 * chat whose context grew too long goes on with a clean context and the same goals.
 * @param ctx - client context.
 * @param renew - for 「更新」: the chat it continues (`from`, default the current one).
 * @returns true once the new chat was opened.
 */
function newChat(ctx: ClientContext, renew?: { readonly from?: string }): Promise<boolean> {
  if (creating !== undefined) return creating
  creating = (async () => {
    const ui = optionalService<NonNullable<ClientContext['uiWorkspace']>>(ctx, 'uiWorkspace')
    if (ui === undefined) return false
    const extra: Record<string, unknown> = renew === undefined
      ? {}
      : { renew: true, ...renew.from === undefined ? {} : { from: renew.from } }
    const post = async (body: Record<string, unknown>) => {
      const response = await fetch('/api/router/anchor', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, ...extra }) })
      return response.ok ? await response.json() as { sessionId?: unknown } : undefined
    }
    try {
      if (ui.connectWorkspace !== undefined && ui.startSession !== undefined) {
        const response = await fetch('/api/router/anchor')
        const current = response.ok ? await response.json() as { sessionId?: string; cwd?: string } : {}
        // A renewed chat opens in the Workspace of the chat it continues.
        const holder = renew?.from === undefined ? current : { ...current, sessionId: renew.from }
        const workspaceId = await chatWorkspace(ctx, holder).catch(() => undefined)
        if (workspaceId !== undefined) {
          const sessionId = await ui.connectWorkspace(workspaceId)
          if (await post({ sessionId }) === undefined) return false
          ui.startSession(workspaceId)
          return true
        }
      }
      const body = await post({})
      if (body === undefined || typeof body.sessionId !== 'string') return false
      ui.openSession(body.sessionId)
      return true
    } catch {
      return false
    } finally {
      setTimeout(() => { creating = undefined }, 800)
    }
  })()
  return creating
}

function applyInner(ctx: ClientContext): void {
  installStyles()
  ctx.effect(() => ctx.locale.register(NS, DICTIONARIES), 'client-ui-router: dictionaries')
  const t = ctx.locale.bind(NS)

  ctx.effect(() => ctx.sidebarRightTabs.register(boardTabDefinition(t)), 'client-ui-router: tab type')

  // Extension tabs (board-tabs.ts): declare this board as the one that renders
  // them, at plugin start rather than when the tab first mounts — another plugin
  // (dsh-agent-hub) waits a few seconds for this declaration before it falls back
  // to a Sidebar row of its own, and the board tab may not be opened for a while.
  ctx.effect(() => boardTabs().consume('dsh-router-b'), 'client-ui-router: board extension tabs')

  // Header button: open the board tab, or hide it when it is the tab on show.
  const openWarRoom = (): void => { void openAnchor(ctx) }
  const startNewChat = (): void => { void newChat(ctx) }
  const renewChat = (from?: string): Promise<boolean> => newChat(ctx, from === undefined ? {} : { from })
  const toggleBoard = (): void => {
    const right = ctx.sidebarRight as unknown as SidebarRightLoose
    const active = right.active?.()
    if (active !== undefined && active.kind === TAB_KIND && right.isExpanded?.() === true && right.hide !== undefined) {
      right.hide(active.id)
      return
    }
    right.openTab(TAB_KIND)
  }
  // The panel's own ×: hide the tab when ours is the one on show. A shell
  // without a right Sidebar registers no closer, and the header then omits it.
  const closeBoard = (): void => {
    const right = ctx.sidebarRight as unknown as SidebarRightLoose
    const active = right.active?.()
    if (active !== undefined && active.kind === TAB_KIND && right.hide !== undefined) right.hide(active.id)
  }
  // The Host half is optional: without its Remote the panel still renders, with
  // `origin: 'mock'` shown in the header.
  const remote = optionalService<NonNullable<ClientContext['remote']>>(ctx, 'remote')
  const router = safeGet(() => remote?.router)
  const credentials = safeGet(() => remote?.credentials)
  const setPartitionEnabled = safeGet(() => router?.setPartitionEnabled)
  const createPartition = safeGet(() => router?.createPartition)
  const hostSource: (() => BoardSource) | undefined = router === undefined || remote === undefined
    ? undefined
    : () => createHostSource(router, listener => remote.$on('router/changed', listener))
  const controller = new RouterBoardController(resolveSource(hostSource))

  // Actions beyond reading the board. Each is wired only when the transport
  // behind it exists, so the rail can tell "not configured" from "not
  // implemented": a Remote wins when a Host publishes one; otherwise the Host's
  // HTTP bridge (`/api/router/*`) carries the partition switch.
  const bridgeActions = createHttpActions()
  const host: HostActions = {
    ...(credentials === undefined
      ? {}
      : {
        readCredentials: async (refs: readonly string[]) => {
          const result = await credentials.describe([...refs])
          if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`)
          return asCredentialViews(refs, result.value)
        },
        writeCredential: async (ref: string, value: string) => {
          const result = await credentials.set(ref, value)
          return result.ok ? undefined : result.error.message
        },
      }),
    ...(setPartitionEnabled === undefined || router === undefined
      ? { setPartitionEnabled: bridgeActions.setPartitionEnabled }
      : {
        setPartitionEnabled: async (partitionId: string, enabled: boolean) => {
          const result = await setPartitionEnabled.call(router, { partitionId, enabled })
          if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`)
        },
      }),
    ...(createPartition === undefined || router === undefined
      ? {}
      : {
        createPartition: async (name: string) => {
          const result = await createPartition.call(router, { name })
          if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`)
        },
      }),
  }

  ctx.effect(() => {
    void controller.load()
    return () => { controller.dispose() }
  }, 'client-ui-router: first read')

  /**
   * Props shared by every surface that renders the board.
   *
   * Both the Sidebar tab and the main page mount the same board, so they must
   * receive the same controller and the same optional services; building the face
   * once is what keeps them from drifting.
   */
  const panelFace = () => {
    const sessions = optionalService<NonNullable<ClientContext['sessions']>>(ctx, 'sessions')
    const uiWorkspace = optionalService<NonNullable<ClientContext['uiWorkspace']>>(ctx, 'uiWorkspace')
    return {
      controller,
      t,
      host,
      ...(sessions === undefined ? {} : { sessions }),
      ...(uiWorkspace === undefined
        ? {}
        : { onOpenSession: (sessionId: string) => { uiWorkspace.openSession(sessionId) } }),
      ...(ctx.sidebarRight.openResource === undefined
        ? {}
        : { onDownload: (artifact: { address: string }) => { ctx.sidebarRight.openResource?.(artifact.address) } }),
    }
  }

  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: TAB_ID,
    locale: NS,
    inject: () => ({ ...panelFace(), onOpenWarRoom: openWarRoom, onNewChat: startNewChat, onRenewChat: () => { void renewChat() }, onClose: closeBoard }),
  }, CompactBoard))

  ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab.title',
    key: TAB_ID,
    locale: NS,
    inject: () => ({ controller, t }),
  }, RouterPanelTitle))

  // Entry point: the conversation header. A panel nobody can open ships nothing.
  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities',
    id: 'router-board',
    order: -8,
    locale: NS,
    inject: () => ({
      t,
      controller,
      open: toggleBoard,
    }),
  }, RouterPanelButton))

  // 「更新」 in the conversation header: this chat goes on in a fresh one, its goals kept.
  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities',
    id: 'router-renew',
    order: -9,
    locale: NS,
    inject: () => ({ t, controller, renew: renewChat }),
  }, RenewChatButton))

  // --- war room ---------------------------------------------------------------

  // The 聊天对话 is an ordinary Session (the Host's anchor); the main column shows
  // it through the native conversation. The `main` panel below is only the
  // target of the Sidebar row: it opens that Session and gets out of the way.
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
    inject: () => ({ t, open: openWarRoom, newChat: startNewChat }),
  }, WarRoomRedirect))

  // 「新建对话」 row: a fresh chat in one click (the old one stays in the list).
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: NEW_CHAT_PANEL_ID,
    locale: NS,
    inject: () => ({ t, open: openWarRoom, newChat: startNewChat }),
  }, NewChatRedirect))

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: NEW_CHAT_PANEL_ID,
    order: -39,
    locale: NS,
    label: () => t('warroom.new'),
  }, NewChatIcon))

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: -40,
    locale: NS,
    label: () => t('warroom.open'),
  }, RoutingIcon))

  // 工作区 is no longer its own Sidebar row: it is the task board's 工作区 tab
  // (CompactBoard renders WorkspacePage embedded), next to the tasks it explains.

  // 「模型档位」: its own footer-action entry (id `model-tiers`), above token stats (-100).
  installModelTierStyles()
  ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
    name: 'sidebar.footer.action',
    id: 'model-tiers',
    order: -110,
  }, ModelTiers))

  // Land on the 聊天对话 once per page load. Opening a Session before the
  // Workspace restoration runs makes that restoration stand down, so this
  // decides the first screen and nothing after it.
  ctx.effect(() => {
    let alive = true
    void (async () => {
      for (let attempt = 0; attempt < 20 && alive; attempt++) {
        if (await openAnchor(ctx)) return
        await new Promise(resolve => setTimeout(resolve, 500))
      }
    })()
    return () => { alive = false }
  }, 'client-ui-router: land on war room')
  // --- brand (opt-in) -------------------------------------------------------

  // Both brand slots are `single` and already occupied by the official brand
  // plugin, and the registry throws rather than overwriting. So this is
  // opportunistic: it takes effect only in a profile that disables
  // `ui-brand-official`, and a refusal is silent on purpose — a deployment that
  // has not opted in keeps the shipped brand and still gets the router.
  replaceBrandSlot(ctx, 'sidebar.brand.mark', BrandMark)
  replaceBrandSlot(ctx, 'sidebar.brand.name', BrandName)
}

/** What the slot registry looks like when addressed by a runtime slot name. */
interface LooseSlots {
  inject(name: string, run: () => (() => void) | void): unknown
  register(options: { name: string }, component: unknown): () => void
}

/**
 * Register a component into a single slot, tolerating an occupied one.
 *
 * The typed slot map does not know these two names, and both are declared by
 * another plugin's subtree, so the call is made through a structural view of the
 * registry rather than by widening the shim types.
 * @param ctx - client context.
 * @param name - slot name to fill.
 * @param component - component to render in it.
 */
function replaceBrandSlot(ctx: ClientContext, name: string, component: unknown): void {
  const slots = (ctx as unknown as { slots?: LooseSlots }).slots
  if (slots === undefined) return
  slots.inject(name, () => {
    try {
      return slots.register({ name }, component)
    } catch {
      // Occupied by the official brand plugin: expected, and not an error.
      return () => {}
    }
  })
}
