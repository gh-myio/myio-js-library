/**
 * RFC-0199 — dashboard bootstrap for `MyIOAuthContext`.
 *
 * Ported from the Shopping v-5.2.0 MAIN_VIEW widget (`_initAuthContext`) so single-controller
 * dashboards (v-5.4.0) initialise the GCDR RBAC context from the library.
 *
 * Steps:
 *  1. resolve the current ThingsBoard user (`GET {tbBaseUrl}/api/auth/user`) — its id is needed
 *     for the GCDR user lookup, its authority decides the admin bypass;
 *  2. `TENANT_ADMIN` or a MyIO super admin → `allowAll` (no GCDR lookup at all);
 *  3. everyone else → assignments / roles / policies from GCDR.
 *
 * Never throws. When the context cannot be created the result is `null`; consumers already
 * treat a missing `window.MyIOAuthContext` as "permissions unknown" (optional chaining), which is
 * the same closed-by-default outcome as a context that is not ready.
 *
 * Note on deny-all: a non-admin whose GCDR user is not found gets a READY context with an
 * `error` and no permissions. That is the library's documented behaviour, not a failure of this
 * bootstrap — callers that want to distinguish "denied" from "not provisioned" read `ctx.error`.
 */

import { MyIOAuthContext } from './MyIOAuthContext';
import type { AuthConfig } from './types';

type FetchLike = (input: string, init?: { headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export interface BootstrapAuthLogger {
  log?: (...args: unknown[]) => void;
  warn?: (...args: unknown[]) => void;
}

export interface BootstrapAuthContextConfig {
  /** GCDR API base URL including the `/api/v1` suffix. */
  gcdrApiBaseUrl: string;
  gcdrApiKey: string;
  gcdrTenantId?: string;
  /** GCDR customer id — scopes the assignments (`customer:{id}`). */
  gcdrCustomerId?: string;
  tbBaseUrl: string;
  jwtToken: string;
  currentUserEmail?: string;
  /** MyIO super admin (resolved by the dashboard) → bypass, same as TENANT_ADMIN. */
  isSuperAdmin?: boolean;
  /** Injectable for tests. Default: global `fetch`. */
  fetchImpl?: FetchLike;
  /** Injectable for tests. Default: `MyIOAuthContext.init`. */
  init?: (config: AuthConfig) => Promise<MyIOAuthContext>;
  logger?: BootstrapAuthLogger;
}

interface TbUser {
  id?: { id?: string } | string;
  authority?: string;
}

function tbUserId(user: TbUser | null): string {
  if (!user) return '';
  return typeof user.id === 'string' ? user.id : user.id?.id || '';
}

export async function bootstrapMyIOAuthContext(
  config: BootstrapAuthContextConfig
): Promise<MyIOAuthContext | null> {
  const log = config.logger;
  const init = config.init ?? ((c: AuthConfig) => MyIOAuthContext.init(c));

  // 1. Current TB user. A failure here is not fatal: the bypass can still come from
  //    `isSuperAdmin`, and the GCDR lookup can fall back to the e-mail.
  let user: TbUser | null = null;
  try {
    const doFetch: FetchLike | undefined =
      config.fetchImpl ?? ((globalThis as { fetch?: FetchLike }).fetch?.bind(globalThis) as FetchLike | undefined);
    if (doFetch && config.tbBaseUrl !== undefined && config.jwtToken) {
      const res = await doFetch(`${config.tbBaseUrl}/api/auth/user`, {
        headers: { 'X-Authorization': `Bearer ${config.jwtToken}` },
      });
      if (res.ok) user = (await res.json()) as TbUser;
    }
  } catch (err) {
    log?.warn?.('[RFC-0199] Could not fetch current user info:', err);
  }

  const allowAll = config.isSuperAdmin === true || user?.authority === 'TENANT_ADMIN';

  try {
    const ctx = await init({
      gcdrApiBaseUrl: config.gcdrApiBaseUrl,
      gcdrApiKey: config.gcdrApiKey,
      gcdrTenantId: config.gcdrTenantId,
      tbBaseUrl: config.tbBaseUrl,
      jwtToken: config.jwtToken,
      currentUserEmail: config.currentUserEmail || '',
      currentUserTbId: tbUserId(user),
      customerId: config.gcdrCustomerId,
      allowAll,
    });
    log?.log?.(
      '[RFC-0199] Auth context ready —',
      allowAll ? 'allowAll (admin bypass)' : `scope: ${ctx.scope} | assignments: ${ctx.assignments.length}`,
      '| error:',
      ctx.error || 'none'
    );
    return ctx;
  } catch (err) {
    log?.warn?.('[RFC-0199] Auth context init failed:', err);
    return null;
  }
}
