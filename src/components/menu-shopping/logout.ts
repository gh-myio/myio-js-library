/**
 * Menu logout — port of the v-5.2.0 MENU `handleLogout`: confirm, POST /api/auth/logout on
 * ThingsBoard, clear the session, go to the login page. A failed request still clears the
 * session and redirects (the user asked to leave). Everything external is injectable.
 */
import { openConfirmDialog } from '../premium-modals/dialog';

export type MenuShoppingLogoutResult = 'cancelled' | 'done' | 'forced';

export interface MenuShoppingLogoutOptions {
  /** ThingsBoard base URL (widget setting). Empty = same origin. */
  tbBaseUrl?: string;
  /** JWT for X-Authorization. Default: localStorage `jwt_token`. */
  getJwt?(): string | null | undefined;
  fetchImpl?: typeof fetch;
  /** Resolve true to proceed. Default: premium confirm dialog. */
  confirm?(): boolean | Promise<boolean>;
  /** Runs once the user confirmed, before the request (e.g. mark the button busy). */
  onConfirmed?(): void;
  /** Dialog theme of the default confirm. */
  themeMode?: 'light' | 'dark';
  /** Runs after the session was cleared, before the redirect (e.g. drop caches). */
  onSessionCleared?(): void;
  /** Called with the failure when the logout request did not succeed (the redirect still happens). */
  onError?(err: unknown): void;
  /** Default: `window.location.href = loginPath`. */
  redirect?(loginPath: string): void;
  /** Default '/login'. */
  loginPath?: string;
  storage?: { local?: Pick<Storage, 'getItem' | 'removeItem'>; session?: Pick<Storage, 'clear'> };
}

const JWT_KEY = 'jwt_token';

async function defaultConfirm(themeMode?: 'light' | 'dark'): Promise<boolean> {
  const answer = await openConfirmDialog({
    title: 'Sair',
    message: 'Tem certeza que deseja sair?',
    theme: themeMode,
    buttons: [
      { label: 'Cancelar', variant: 'secondary', value: 'cancel' },
      { label: 'Sair', variant: 'primary', value: 'confirm', autoFocus: true },
    ],
  });
  return answer === 'confirm';
}

export async function performMenuShoppingLogout(
  options: MenuShoppingLogoutOptions = {},
): Promise<MenuShoppingLogoutResult> {
  const local = options.storage?.local ?? window.localStorage;
  const session = options.storage?.session ?? window.sessionStorage;
  const loginPath = options.loginPath || '/login';
  const redirect = options.redirect ?? ((path: string) => void (window.location.href = path));

  const confirmed = await (options.confirm ? options.confirm() : defaultConfirm(options.themeMode));
  if (!confirmed) return 'cancelled';
  try {
    options.onConfirmed?.();
  } catch {
    // UI hook must not block leaving
  }

  const clearSession = (): void => {
    try {
      local.removeItem(JWT_KEY);
      session.clear();
    } catch {
      // storage unavailable — nothing to clear
    }
    try {
      options.onSessionCleared?.();
    } catch {
      // a cache-cleanup hook must not block leaving
    }
  };

  let result: MenuShoppingLogoutResult = 'done';
  try {
    const jwt = options.getJwt ? options.getJwt() : local.getItem(JWT_KEY);
    const doFetch = options.fetchImpl ?? fetch;
    const response = await doFetch(`${options.tbBaseUrl || ''}/api/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Authorization': `Bearer ${jwt || ''}` },
      credentials: 'include',
    });
    // 401 = the session is already gone: same outcome.
    if (!response.ok && response.status !== 401) {
      throw new Error(`Logout failed with status: ${response.status}`);
    }
  } catch (err) {
    result = 'forced';
    try {
      options.onError?.(err);
    } catch {
      // error hook must not block leaving
    }
  }
  clearSession();
  redirect(loginPath);
  return result;
}
