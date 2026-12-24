/**
 * RFC-0245 — read-only GCDR access for the 3D view. GET only.
 * Headers come from the caller on every request; nothing is stored.
 */
import { normalizeCustomer3DLayout } from './customer3dModel';
import type { Customer3DGcdrOptions, Customer3DGcdrAsset, Customer3DGcdrDevice, Customer3DLayout } from './types';

const PAGE_LIMIT = 100;
const MAX_PAGES = 50;

export class Customer3DHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'Customer3DHttpError';
    this.status = status;
  }
}

function joinUrl(baseUrl: string, path: string): string {
  return baseUrl.replace(/\/+$/, '') + path;
}

async function getJson(gcdr: Customer3DGcdrOptions, path: string, signal?: AbortSignal): Promise<any> {
  const headers = { Accept: 'application/json', ...(await gcdr.getAuthHeaders()) };
  const res = await fetch(joinUrl(gcdr.baseUrl, path), { method: 'GET', headers, signal });
  if (!res.ok) throw new Customer3DHttpError(res.status, `GCDR ${res.status} em ${path.split('?')[0]}`);
  return res.json();
}

/**
 * GCDR envelope: { success, data: { items, pagination: { hasMore, nextCursor } }, meta }.
 * Also tolerant to { data: […] } and a bare array.
 */
export function extractPage(body: any): { items: any[]; nextCursor: string | null } {
  const d = body?.data ?? body;
  const items: any[] = Array.isArray(d)
    ? d
    : Array.isArray(d?.items)
      ? d.items
      : Array.isArray(d?.data)
        ? d.data
        : [];
  const pg = d?.pagination ?? body?.pagination ?? body?.meta?.pagination ?? {};
  const cursor = pg.nextCursor ?? d?.nextCursor ?? (pg.hasMore ? pg.cursor : null) ?? null;
  const hasMore = pg.hasMore ?? !!cursor;
  return { items, nextCursor: hasMore && cursor ? String(cursor) : null };
}

async function getAll(gcdr: Customer3DGcdrOptions, path: string, signal?: AbortSignal): Promise<any[]> {
  const out: any[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < MAX_PAGES; i++) {
    const sep = path.includes('?') ? '&' : '?';
    const q = `${sep}limit=${PAGE_LIMIT}` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '');
    const page = extractPage(await getJson(gcdr, path + q, signal));
    out.push(...page.items);
    if (!page.nextCursor || page.nextCursor === cursor) break;
    cursor = page.nextCursor;
  }
  return out;
}

export function fetchCustomer3DAssets(gcdr: Customer3DGcdrOptions, customerId: string, signal?: AbortSignal): Promise<Customer3DGcdrAsset[]> {
  // /assets and /devices accept JWT or X-API-Key (scopes assets:read / devices:read).
  return getAll(gcdr, `/assets?customerId=${encodeURIComponent(customerId)}`, signal);
}

export function fetchCustomer3DDevices(gcdr: Customer3DGcdrOptions, customerId: string, signal?: AbortSignal): Promise<Customer3DGcdrDevice[]> {
  return getAll(gcdr, `/devices?customerId=${encodeURIComponent(customerId)}`, signal);
}

/** GET /customers/:id/layout-3d → Customer3DLayout (in `data.layout`). 404 = no plan or disabled → null. */
export async function fetchCustomer3DLayout(gcdr: Customer3DGcdrOptions, customerId: string, signal?: AbortSignal): Promise<Customer3DLayout | null> {
  try {
    const body = await getJson(gcdr, `/customers/${encodeURIComponent(customerId)}/layout-3d`, signal);
    // GCDR contract: { success, data: { enabled, version, updatedAt, layout } }; a bare layout is accepted too.
    const data = body?.data ?? body;
    if (data?.enabled === false) return null;
    const layout = data?.layout ?? data;
    return normalizeCustomer3DLayout(layout);
  } catch (e) {
    if (e instanceof Customer3DHttpError && e.status === 404) return null;
    throw e;
  }
}

/** What the dashboard needs to decide whether to offer the 3D entry point. */
export interface Customer3DAvailability {
  /** True when the customer has a 3D plan enabled in the GCDR. */
  enabled: boolean;
  version?: string | number;
  updatedAt?: string;
  /** Why it is not enabled: `not_found` (no plan), `disabled`, or `error` (request failed). */
  reason?: 'not_found' | 'disabled' | 'error';
}

/**
 * GET /customers/:id/layout-3d?summary=true → light answer for the menu button.
 * Never throws: a missing endpoint, a 404 or a network error all mean "do not offer 3D".
 */
export async function fetchCustomer3DAvailability(gcdr: Customer3DGcdrOptions, customerId: string, signal?: AbortSignal): Promise<Customer3DAvailability> {
  if (!gcdr?.baseUrl || !customerId) return { enabled: false, reason: 'error' };
  try {
    const body = await getJson(gcdr, `/customers/${encodeURIComponent(customerId)}/layout-3d?summary=true`, signal);
    const d = body?.data ?? body ?? {};
    // A full layout answered in place of the summary still means "there is a plan".
    const hasPlan = normalizeCustomer3DLayout(d) !== null;
    const enabled = d.enabled === true || (d.enabled === undefined && hasPlan);
    return { enabled, version: d.version, updatedAt: d.updatedAt, reason: enabled ? undefined : 'disabled' };
  } catch (e) {
    if (e instanceof Customer3DHttpError && e.status === 404) return { enabled: false, reason: 'not_found' };
    return { enabled: false, reason: 'error' };
  }
}
