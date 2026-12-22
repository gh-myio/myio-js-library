/**
 * RFC-0245 — read-only GCDR access for the 3D view. GET only.
 * Headers come from the caller on every request; nothing is stored.
 */
import type { Mall3DGcdrOptions, MallGcdrAsset, MallGcdrDevice, MallLayout } from './types';

const PAGE_LIMIT = 100;
const MAX_PAGES = 50;

export class Mall3DHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'Mall3DHttpError';
    this.status = status;
  }
}

function joinUrl(baseUrl: string, path: string): string {
  return baseUrl.replace(/\/+$/, '') + path;
}

async function getJson(gcdr: Mall3DGcdrOptions, path: string, signal?: AbortSignal): Promise<any> {
  const headers = { Accept: 'application/json', ...(await gcdr.getAuthHeaders()) };
  const res = await fetch(joinUrl(gcdr.baseUrl, path), { method: 'GET', headers, signal });
  if (!res.ok) throw new Mall3DHttpError(res.status, `GCDR ${res.status} em ${path.split('?')[0]}`);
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

async function getAll(gcdr: Mall3DGcdrOptions, path: string, signal?: AbortSignal): Promise<any[]> {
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

export function fetchMallAssets(gcdr: Mall3DGcdrOptions, customerId: string, signal?: AbortSignal): Promise<MallGcdrAsset[]> {
  // /assets and /devices accept JWT or X-API-Key (scopes assets:read / devices:read).
  return getAll(gcdr, `/assets?customerId=${encodeURIComponent(customerId)}`, signal);
}

export function fetchMallDevices(gcdr: Mall3DGcdrOptions, customerId: string, signal?: AbortSignal): Promise<MallGcdrDevice[]> {
  return getAll(gcdr, `/devices?customerId=${encodeURIComponent(customerId)}`, signal);
}

/** GET /customers/:id/mall-layout → MallLayout. 404 = customer without a plan → null. */
export async function fetchMallLayout(gcdr: Mall3DGcdrOptions, customerId: string, signal?: AbortSignal): Promise<MallLayout | null> {
  try {
    const body = await getJson(gcdr, `/customers/${encodeURIComponent(customerId)}/mall-layout`, signal);
    const layout = body?.data ?? body;
    return layout && Array.isArray(layout.floors) && Array.isArray(layout.stores) ? (layout as MallLayout) : null;
  } catch (e) {
    if (e instanceof Mall3DHttpError && e.status === 404) return null;
    throw e;
  }
}
