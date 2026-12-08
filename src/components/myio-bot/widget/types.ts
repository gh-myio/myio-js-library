/**
 * RFC-0242 — public types of the floating MYIO Bot widget.
 */
import type { MyIOBotClient, MyIOBotClientOptions } from '../client';
import type { MyIOBotAuth } from '../authStrategies';
import type { MyIOBotAccess, MyIOBotContext, MyIOBotTurn } from '../contract';
import type { MyIOBotVisibility } from './access';
import type { MyIOBotInsets } from './drag';

export type { MyIOBotVisibility, MyIOBotInsets };

export type MyIOBotLocale = 'pt-BR' | 'en';

export type MyIOBotThreadOption =
  /** Resume by host key (find-or-create). `persist` (default true) remembers the conversation id in localStorage. */
  | { key: string; persist?: boolean }
  | { conversationId: string };

export interface MyIOBotWidgetOptions extends Omit<MyIOBotClientOptions, 'gcdrApiBaseUrl' | 'auth'> {
  /** Required unless `client` is given. */
  gcdrApiBaseUrl?: string;
  /** Required unless `client` is given. */
  auth?: MyIOBotAuth;
  /** Reuse an existing client instead of building one from the options above. */
  client?: MyIOBotClient;
  /**
   * Default key: `${host.app}:${customerId ?? '-'}:${userKey ?? status.kind}` — a
   * conversation belongs to one company (RFC-0092), so the company is part of it.
   * `customerId` = `context.customerId ?? host.customerId`.
   */
  thread?: MyIOBotThreadOption;
  /** Who is chatting on this host (e.g. the ThingsBoard user's e-mail); part of the default thread key. */
  userKey?: string;
  /**
   * Sent with every turn; never scraped from the page. `context.customerId` (UUID) also
   * names the company of `status()` / new conversations (RFC-0092 row 3a);
   * `setContext()` with another `customerId` re-checks access and switches thread.
   */
  context?: MyIOBotContext;
  /**
   * RFC-0092 §5. `'auto'` (default): the pill is not drawn when the user cannot use
   * the bot (company without the bot / channel, user without scope) and is drawn only
   * after `status()` answers. `'always'` (support / admin pages): a muted pill that explains why.
   */
  visibility?: MyIOBotVisibility;
  /** Re-check `GET /bot/status` every N ms (default 300 000; 0 = never). Also re-checked after a 403 / 429 turn. */
  statusRefreshMs?: number;
  /**
   * Quota banner (RFC-0092 O-13): reaching 100 % of `included` is always shown; pass
   * a percent (e.g. 80) to also warn earlier — meant for users who manage the bot. Default false.
   */
  quotaWarnAt?: number | false;
  /** Space the host keeps at each edge (fixed footer / header), px. The pill and the panel stay inside it. */
  insets?: Partial<MyIOBotInsets>;
  position?: 'bottom-right' | 'bottom-left';
  locale?: MyIOBotLocale;
  theme?: MyIOBotTheme & { fontLink?: false };
  /** Enables "Abrir no GCDR" → `${gcdrWebUrl}/bot?c=<id>#chat`. */
  gcdrWebUrl?: string;
  /**
   * `false` = no floating pill (panel only, as `openMyIOBotPanel`).
   * `hiddenKey` is deprecated (1b): `–` now minimizes instead of hiding the pill for good;
   * a value left in storage by an older version is cleared at mount.
   */
  launcher?: false | { label?: string; hiddenKey?: string; startOpen?: boolean };
  /** Default `document.body`. */
  container?: HTMLElement;
  /**
   * Drag the panel by its header, and the launcher pill, which snaps to the nearest
   * corner / edge midpoint (stored in `myio:bot:launcherPos:<host.app>`). Default true.
   */
  draggable?: boolean;
  /** localStorage key of the dragged position; default `myio:bot:panelPos:<host.app>`; `null` = do not persist. */
  panelPositionKey?: string | null;
}

export interface MyIOBotTheme {
  accent?: string;
  dark?: boolean;
}

/** `'access'` → payload `MyIOBotAccess` (GCDR's, or synthesized from a pre-RFC-0092 status), on every change. */
export type MyIOBotWidgetEvent = 'open' | 'close' | 'turn' | 'error' | 'action' | 'maximize' | 'restore' | 'access';

export interface MyIOBotWidgetHandle {
  open(): void;
  close(): void;
  toggle(): void;
  destroy(): void;
  /** Programmatic entry point ("ask about this OS"): opens the panel and sends. Rejects with the MyIOBotError of a failed turn. */
  ask(message: string, opts?: { newThread?: boolean }): Promise<MyIOBotTurn>;
  /** Another `customerId` → re-checks access and moves to that company's thread. */
  setContext(ctx: import('../contract').MyIOBotContext): void;
  /** Runtime theme switch (the dashboards toggle light/dark without reload). */
  setTheme(theme: MyIOBotTheme): void;
  /** Runtime change of the host's reserved edges (e.g. the footer was shown / hidden). */
  setInsets(insets: Partial<MyIOBotInsets>): void;
  /** Re-runs `GET /bot/status` now; resolves with the access that results. */
  refreshAccess(): Promise<MyIOBotAccess | null>;
  /** Last known access (null before the first `status()` answer or when it failed). */
  readonly access: MyIOBotAccess | null;
  /** Returns a dragged panel to its corner and forgets the stored position. */
  resetPosition(): void;
  /** Near-full-viewport panel (20px margin); dragging is disabled while maximized. */
  maximize(): void;
  /** Back to the previous size and position. */
  restore(): void;
  readonly isMaximized: boolean;
  on(event: MyIOBotWidgetEvent, cb: (payload: unknown) => void): () => void;
  readonly client: MyIOBotClient;
}
