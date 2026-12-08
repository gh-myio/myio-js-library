/**
 * RFC-0242 phase 1b — what the widget does with `GET /bot/status` (GCDR RFC-0092).
 * Pure functions (no DOM), so every row of the RFC table "Visibility and states"
 * is unit-testable.
 *
 * | access.reason            | pill (auto) | pill (always) | panel                         |
 * |--------------------------|-------------|---------------|-------------------------------|
 * | null (available)         | visible     | visible       | chat                          |
 * | BOT_PLATFORM_OFF         | muted       | muted         | state, no composer            |
 * | BOT_CUSTOMER_NOT_FOUND   | hidden      | muted         | state                         |
 * | BOT_CUSTOMER_DISABLED    | hidden      | muted         | state + statusReason          |
 * | BOT_CUSTOMER_SUSPENDED   | muted       | muted         | state, NO history request     |
 * | BOT_CHANNEL_NOT_ALLOWED  | hidden      | muted         | state                         |
 * | BOT_PERMISSION_MISSING   | hidden      | muted         | state                         |
 * | BOT_LIMIT_REACHED        | visible     | visible       | history readable, no composer |
 *
 * A server without `access` (before RFC-0092) keeps the 0.1.598 behaviour:
 * `permissions.use` false → restricted, `master` false → off (both muted, never hidden).
 */
import type { MyIOBotAccess, MyIOBotQuotaUse, MyIOBotStatus } from '../contract';

export type MyIOBotVisibility = 'auto' | 'always';
export type PillMode = 'visible' | 'muted' | 'hidden';

export interface AccessDecision {
  pill: PillMode;
  /** The conversation history may be requested. */
  readable: boolean;
  /** A new message may be sent. */
  usable: boolean;
  /** Panel phase when not readable: 'denied' (RFC-0092 code) or a legacy phase. */
  phase: 'ready' | 'denied' | 'restricted' | 'off';
  /** RFC-0092 reason (or null). */
  code: string | null;
}

/** Hidden in `'auto'`: the user cannot do anything about it from the host page. */
const HIDDEN_IN_AUTO = new Set(['BOT_CUSTOMER_NOT_FOUND', 'BOT_CUSTOMER_DISABLED', 'BOT_CHANNEL_NOT_ALLOWED', 'BOT_PERMISSION_MISSING']);

export function decideAccess(status: MyIOBotStatus, visibility: MyIOBotVisibility = 'auto'): AccessDecision {
  const a = status.access;
  if (!a) {
    if (!status.permissions.use) return { pill: 'muted', readable: false, usable: false, phase: 'restricted', code: null };
    if (!status.master) return { pill: 'muted', readable: false, usable: false, phase: 'off', code: null };
    return { pill: 'visible', readable: true, usable: true, phase: 'ready', code: null };
  }
  if (a.available) return { pill: 'visible', readable: true, usable: true, phase: 'ready', code: null };
  const code = a.reason || 'BOT_UNAVAILABLE';
  if (code === 'BOT_LIMIT_REACHED') return { pill: 'visible', readable: true, usable: false, phase: 'ready', code };
  const pill: PillMode = visibility === 'auto' && HIDDEN_IN_AUTO.has(code) ? 'hidden' : 'muted';
  return { pill, readable: false, usable: false, phase: 'denied', code };
}

/** The `access` payload of the `'access'` event: GCDR's object, or one synthesized from a pre-RFC-0092 status. */
export function accessOf(status: MyIOBotStatus): MyIOBotAccess {
  if (status.access) return status.access;
  const d = decideAccess(status);
  return {
    available: d.usable,
    reason: d.phase === 'restricted' ? 'BOT_PERMISSION_MISSING' : d.phase === 'off' ? 'BOT_PLATFORM_OFF' : null,
    customer: null,
    permissions: { read: status.permissions.use, write: !!status.permissions.execute },
    quota: null,
  };
}

export interface QuotaBanner {
  level: 'warn' | 'full';
  meter: 'tokens' | 'messages' | 'usd';
  percent: number;
}

function percentOf(m: MyIOBotQuotaUse | undefined): number | null {
  if (!m) return null;
  if (typeof m.percent === 'number' && Number.isFinite(m.percent)) return m.percent;
  if (typeof m.included === 'number' && m.included > 0 && typeof m.used === 'number') return (m.used / m.included) * 100;
  return null;
}

/**
 * The quota banner (RFC-0092 O-13): `full` at ≥ 100 % of `included` for everyone;
 * `warn` at ≥ `warnAt` % only when the host passes `warnAt` (e.g. 80 for admins).
 * The meter closest to its limit decides.
 */
export function quotaBannerOf(access: MyIOBotAccess | null | undefined, warnAt: number | false = false): QuotaBanner | null {
  const q = access?.quota;
  if (!q) return null;
  let best: { meter: QuotaBanner['meter']; percent: number } | null = null;
  for (const meter of ['tokens', 'messages', 'usd'] as const) {
    const p = percentOf(q[meter]);
    if (p !== null && (!best || p > best.percent)) best = { meter, percent: p };
  }
  if (!best) return null;
  if (best.percent >= 100) return { level: 'full', ...best };
  if (warnAt !== false && best.percent >= warnAt) return { level: 'warn', ...best };
  return null;
}

/** `details.resetAt` of a BOT_LIMIT_REACHED error, when valid. */
export function resetAtOf(details: unknown): Date | null {
  const v = details && typeof details === 'object' ? (details as { resetAt?: unknown }).resetAt : null;
  if (typeof v !== 'string' || !v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "01/12 00:00" (pt-BR) / "12/01 00:00" (en), local time. */
export function formatResetAt(d: Date, locale: string): string {
  try {
    return d.toLocaleString(locale === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}
