/**
 * Shared plumbing of the SuperAdmin settings modals opened from the settings hub
 * (integration setup, default dashboard, client config).
 *
 * The modals read / write customer SERVER_SCOPE attributes in ThingsBoard. Nothing here
 * knows where the ThingsBoard context comes from: base URL, customer id, JWT getter, fetch,
 * toast and logger are injected by the caller (`SettingsModalContext`).
 *
 * Secrets: attribute values (client secret, API key, MQTT password, master password) are
 * never logged — the logger only ever receives key names, ids and error objects.
 */

import { resolveHubThemeVars, type SettingsHubThemeSource } from './openSettingsHubModal';

export interface SettingsModalLogger {
  log?: (...args: unknown[]) => void;
  warn?: (...args: unknown[]) => void;
  error?: (...args: unknown[]) => void;
}

export interface SettingsModalUser {
  id?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
}

/** ThingsBoard context injected into every settings modal. */
export interface SettingsModalContext {
  /** ThingsBoard base URL (no trailing slash). Empty = same origin. */
  tbBaseUrl?: string;
  /** ThingsBoard id of the customer whose SERVER_SCOPE attributes are edited. */
  customerTbId: string;
  /** Returns the current ThingsBoard JWT (read at open time, never stored by the lib). */
  getJwt: () => string | null | undefined;
  /** Defaults to the global `fetch`. */
  fetchImpl?: typeof fetch;
  /** Shown in the modal title. */
  customerName?: string;
  /** Logged-in user (audit fields of the saved payloads). */
  currentUser?: SettingsModalUser;
  isSuperAdmin?: boolean;
  /** Dashboard palette (createMyIOTheme or flat `--myio-*` map), applied to the modal root. */
  theme?: SettingsHubThemeSource;
  /** Where to mount. Defaults to the top-level document (current one on cross-origin frames). */
  targetDocument?: Document;
  /** Where the `myio:*` events are dispatched. Defaults to `window`. */
  eventTarget?: EventTarget;
  toast?: { error?: (message: string) => void };
  logger?: SettingsModalLogger;
  /** Library version recorded in audit entries. */
  libVersion?: string;
}

export interface SettingsModalHandle {
  /** Modal root element (scope every query to it). */
  element: HTMLElement;
  /** Resolves when the initial load finished (successfully or not). */
  ready: Promise<void>;
  close(): void;
}

/** Everything a modal needs after the guards passed. */
export interface SettingsModalRuntime {
  doc: Document;
  jwt: string;
  customerId: string;
  tbBase: string;
  fetchImpl: typeof fetch;
  authHeaders: Record<string, string>;
  jsonHeaders: Record<string, string>;
  eventTarget: EventTarget;
  logger: Required<SettingsModalLogger>;
  toastError: (message: string) => void;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string
  );
}

export function resolveTopDocument(): Document {
  try {
    const topWin = (window.top || window) as Window;
    return topWin.document;
  } catch {
    return document;
  }
}

const NOOP = (): void => undefined;

export interface SettingsModalGuardMessages {
  missingToken?: string;
  missingCustomer?: string;
}

/**
 * Guards shared by the modals: JWT + customer id. Returns null (after an error toast) when a
 * prerequisite is missing — the caller opens nothing.
 */
export function resolveSettingsModalRuntime(
  ctx: SettingsModalContext,
  messages: SettingsModalGuardMessages = {}
): SettingsModalRuntime | null {
  const logger: Required<SettingsModalLogger> = {
    log: ctx.logger?.log ? (...a) => ctx.logger?.log?.(...a) : NOOP,
    warn: ctx.logger?.warn ? (...a) => ctx.logger?.warn?.(...a) : NOOP,
    error: ctx.logger?.error ? (...a) => ctx.logger?.error?.(...a) : NOOP,
  };
  const toastError = (message: string): void => {
    if (ctx.toast?.error) ctx.toast.error(message);
    else logger.error(message);
  };

  let jwt = '';
  try {
    jwt = String(ctx.getJwt?.() || '');
  } catch {
    jwt = '';
  }
  if (!jwt) {
    toastError(messages.missingToken || 'Token não encontrado. Faça login novamente.');
    return null;
  }
  const customerId = String(ctx.customerTbId || '');
  if (!customerId) {
    toastError(messages.missingCustomer || 'ID do cliente não encontrado.');
    return null;
  }
  const fetchImpl = ctx.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
  if (!fetchImpl) {
    toastError('Cliente HTTP indisponível.');
    return null;
  }
  const authHeaders = { 'X-Authorization': `Bearer ${jwt}` };
  return {
    doc: ctx.targetDocument || resolveTopDocument(),
    jwt,
    customerId,
    tbBase: String(ctx.tbBaseUrl || '').replace(/\/+$/, ''),
    fetchImpl,
    authHeaders,
    jsonHeaders: { ...authHeaders, 'Content-Type': 'application/json' },
    eventTarget: ctx.eventTarget || window,
    logger,
    toastError,
  };
}

export function injectStyleOnce(doc: Document, id: string, css: string): void {
  if (doc.getElementById(id)) return;
  const style = doc.createElement('style');
  style.id = id;
  style.textContent = css;
  doc.head.appendChild(style);
}

export interface SettingsModalShell {
  modal: HTMLElement;
  close(): void;
  /** Scoped lookup — never `document.getElementById`. */
  q<T extends HTMLElement = HTMLElement>(selector: string): T | null;
}

/**
 * Mounts the overlay (single instance per id), applies the dashboard palette, wires Esc and
 * the given close triggers, and returns a scoped query helper.
 */
export function mountSettingsModal(
  doc: Document,
  params: {
    id: string;
    className: string;
    html: string;
    theme?: SettingsHubThemeSource;
    onClose?: () => void;
  }
): SettingsModalShell {
  doc.getElementById(params.id)?.remove();

  const modal = doc.createElement('div');
  modal.id = params.id;
  modal.className = params.className;
  modal.innerHTML = params.html;
  doc.body.appendChild(modal);

  const themeVars = resolveHubThemeVars(params.theme);
  if (themeVars) {
    Object.entries(themeVars).forEach(([k, v]) => {
      if (k.startsWith('--') && typeof v === 'string') modal.style.setProperty(k, v);
    });
  }

  const raf =
    typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame
      : (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0);
  raf(() => modal.classList.add('show'));

  let closed = false;
  const escHandler = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close();
  };
  const close = (): void => {
    if (closed) return;
    closed = true;
    doc.removeEventListener('keydown', escHandler);
    modal.classList.remove('show');
    setTimeout(() => modal.remove(), 200);
    params.onClose?.();
  };
  doc.addEventListener('keydown', escHandler);

  return {
    modal,
    close,
    q: <T extends HTMLElement = HTMLElement>(selector: string) => modal.querySelector<T>(selector),
  };
}

/** GET url of customer SERVER_SCOPE attributes (`keys` are attribute names). */
export function serverScopeValuesUrl(tbBase: string, customerId: string, keys: string[]): string {
  return `${tbBase}/api/plugins/telemetry/CUSTOMER/${encodeURIComponent(customerId)}/values/attributes/SERVER_SCOPE?keys=${keys.join(',')}`;
}

/** TB attribute list (`[{ key, value }]`) → plain map. */
export function attrsToMap(attrs: unknown): Record<string, unknown> {
  const map: Record<string, unknown> = {};
  if (Array.isArray(attrs)) {
    attrs.forEach((a) => {
      if (a && typeof a === 'object' && typeof (a as { key?: unknown }).key === 'string') {
        map[(a as { key: string }).key] = (a as { value?: unknown }).value;
      }
    });
  }
  return map;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err ?? 'desconhecido');
}
