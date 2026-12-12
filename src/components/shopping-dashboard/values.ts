/**
 * Shopping dashboard — value enrichment (Data Apps API).
 *
 * The GCDR device registry carries no telemetry value; readings are fetched from the Data Apps
 * API and joined into the classified devices. Two strategies exist, selected per domain by the
 * domain descriptor's `valueSource` (never by comparing a domain code):
 *
 *  - `customer-totals` — the customer summary route, paginated (200 devices per page):
 *      GET {dataApiHost}/telemetry/customers/{ingestionCustomerId}/summary?readingType={domainCode}
 *    (same route v-5.2.0 uses; the old `/{domain}/devices/totals` takes tens of seconds)
 *  - `device-latest`   — one call per device, latest point of the series:
 *      GET {dataApiHost}/telemetry/devices/{ingestionId}/{domainCode}
 *
 * `fetch` is injectable so the resolvers are unit-testable without network.
 */

import type { ShoppingDeviceMeta } from './engine';
import { fetchCustomerSummary } from '../../services/ingestion/customerSummary';
import type { SummaryReadingType } from '../../services/ingestion/customerSummary';

/** How a domain's values are obtained. */
export type DomainValueSource = 'customer-totals' | 'device-latest';

export interface ValuePeriod {
  startISO: string;
  endISO: string;
}

/** Looks a device's value up in a fetched data set. `size` = rows the API returned (logging). */
export interface ValueResolver {
  size: number;
  get(device: Pick<ShoppingDeviceMeta, 'slaveId' | 'centralId' | 'ingestionId'>): number | null;
}

type FetchLike = (input: string, init?: { headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

function resolveFetch(fetchImpl?: FetchLike): FetchLike {
  if (fetchImpl) return fetchImpl;
  const f = (globalThis as { fetch?: unknown }).fetch;
  if (typeof f !== 'function') throw new Error('fetch indisponível neste ambiente');
  return f.bind(globalThis) as FetchLike;
}

/** Accepts `{ data: [...] }`, `{ devices: [...] }` and a bare array. */
function rowsOf(json: unknown): Array<Record<string, unknown>> {
  const j = json as { data?: unknown; devices?: unknown } | unknown[] | null | undefined;
  if (Array.isArray((j as { data?: unknown })?.data)) return (j as { data: Array<Record<string, unknown>> }).data;
  if (Array.isArray((j as { devices?: unknown })?.devices)) {
    return (j as { devices: Array<Record<string, unknown>> }).devices;
  }
  return Array.isArray(j) ? (j as Array<Record<string, unknown>>) : [];
}

/**
 * Totals rows → resolver. The ingestion totals key each device by (slaveId + gatewayId); the GCDR
 * device carries the same pair as (slaveId + centralId). That composite is the authoritative
 * join — the bare ingestion id is only a fallback.
 */
export function createTotalsValueResolver(rows: Array<Record<string, unknown>> | null | undefined): ValueResolver {
  const byComposite = new Map<string, number>();
  const byId = new Map<string, number>();
  const list = Array.isArray(rows) ? rows : [];
  for (const row of list) {
    if (!row) continue;
    const raw = row.total_value ?? row.totalValue ?? row.total ?? null;
    if (raw == null) continue;
    const num = Number(raw);
    if (!Number.isFinite(num)) continue;
    const id = row.id ?? row.deviceId ?? row.ingestionId;
    if (id != null) byId.set(String(id), num);
    const slaveId = row.slaveId;
    const gatewayId = row.gatewayId ?? row.gateway_id ?? row.centralId;
    if (slaveId != null && gatewayId) byComposite.set(`${slaveId}::${gatewayId}`, num);
  }
  return {
    size: list.length,
    get(dev) {
      if (dev.slaveId != null && dev.slaveId !== '' && dev.centralId) {
        const v = byComposite.get(`${dev.slaveId}::${dev.centralId}`);
        if (v != null) return v;
      }
      if (dev.ingestionId) {
        const v = byId.get(String(dev.ingestionId));
        if (v != null) return v;
      }
      return null;
    },
  };
}

/** `ingestionId → value` entries → resolver. */
export function createLatestReadingResolver(
  entries: Iterable<[string, number]> | null | undefined
): ValueResolver {
  const byId = new Map<string, number>(entries || []);
  return {
    size: byId.size,
    get: (dev) => (dev.ingestionId ? byId.get(String(dev.ingestionId)) ?? null : null),
  };
}

export interface FetchDomainTotalsParams {
  /** Data Apps host including the `/api/v1` suffix. */
  dataApiHost: string;
  /** INGESTION customer id (GCDR `customer.metadata.ingestionId`), not the GCDR customer id. */
  ingestionCustomerId: string;
  domainCode: string;
  period: ValuePeriod;
  token: string;
  fetchImpl?: FetchLike;
}

/**
 * `customer-totals` strategy: the customer `/summary` route for the domain (all pages).
 * A device with `total: null` (no data in the period) gets no row, so its card shows "no value"
 * instead of 0. Throws on HTTP / config errors.
 */
export async function fetchDomainTotalsResolver(params: FetchDomainTotalsParams): Promise<ValueResolver> {
  const { dataApiHost, ingestionCustomerId, domainCode, period, token } = params;
  if (!ingestionCustomerId) {
    throw new Error('ingestionCustomerId ausente (customer.metadata.ingestionId não resolvido)');
  }
  const result = await fetchCustomerSummary({
    dataApiHost,
    token,
    customerId: ingestionCustomerId,
    readingType: domainCode as SummaryReadingType,
    deep: true,
    granularity: '1d',
    includeSeries: false,
    startTime: period.startISO,
    endTime: period.endISO,
    fetchImpl: resolveFetch(params.fetchImpl) as unknown as typeof fetch,
  });
  const rows = (result.devices || [])
    .filter((d) => d && d.total !== null && d.total !== undefined)
    .map((d) => ({ id: d.id, slaveId: d.slaveId ?? null, gatewayId: d.gatewayId ?? null, total_value: d.total }));
  return createTotalsValueResolver(rows);
}

export interface FetchLatestReadingParams {
  dataApiHost: string;
  domainCode: string;
  devices: Array<Pick<ShoppingDeviceMeta, 'ingestionId'>>;
  period: ValuePeriod;
  token: string;
  fetchImpl?: FetchLike;
}

/**
 * `device-latest` strategy: latest point of each device's series. A device whose call fails is
 * skipped (it simply keeps no value) — one bad sensor must not blank the whole domain.
 */
export async function fetchLatestReadingResolver(params: FetchLatestReadingParams): Promise<ValueResolver> {
  const { dataApiHost, domainCode, devices, period, token } = params;
  const doFetch = resolveFetch(params.fetchImpl);
  const entries: Array<[string, number]> = [];
  await Promise.all(
    (devices || [])
      .filter((d) => d?.ingestionId)
      .map(async (dev) => {
        try {
          const url = new URL(
            `${dataApiHost}/telemetry/devices/${encodeURIComponent(dev.ingestionId)}/${encodeURIComponent(domainCode)}`
          );
          url.searchParams.set('startTime', period.startISO);
          url.searchParams.set('endTime', period.endISO);
          url.searchParams.set('granularity', '1h');
          url.searchParams.set('deep', '0');
          const resp = await doFetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } });
          if (!resp.ok) return;
          const data = (await resp.json()) as unknown;
          const d = data as { data?: unknown } | unknown[] | null;
          const deviceData = (
            Array.isArray((d as { data?: unknown })?.data)
              ? (d as { data: unknown[] }).data[0]
              : Array.isArray(d)
                ? d[0]
                : d
          ) as { consumption?: unknown[]; readings?: unknown[] } | null | undefined;
          const points = (deviceData?.consumption || deviceData?.readings || []) as Array<{
            value?: unknown;
            consumption?: unknown;
          }>;
          const last = points.length ? points[points.length - 1] : null;
          const v = last?.value ?? last?.consumption ?? null;
          if (v != null && Number.isFinite(Number(v))) entries.push([String(dev.ingestionId), Number(v)]);
        } catch {
          /* skip this device */
        }
      })
  );
  return createLatestReadingResolver(entries);
}

/** Write resolved values into the devices (`value` / `val` / `consumption`). Returns how many matched. */
export function applyResolvedValues(
  devices: ShoppingDeviceMeta[] | null | undefined,
  resolver: ValueResolver
): number {
  let applied = 0;
  for (const dev of devices || []) {
    const v = resolver.get(dev);
    if (v == null) continue;
    dev.value = v;
    dev.val = v;
    dev.consumption = v;
    applied++;
  }
  return applied;
}

/** Current-month period (1st 00:00 local → now) — the dashboard's default. */
export function defaultMonthPeriod(now: Date = new Date()): ValuePeriod {
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  return { startISO: start.toISOString(), endISO: now.toISOString() };
}
