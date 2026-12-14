/**
 * Shopping dashboard — tree-driven data engine (v-5.4.0).
 *
 * The logic the v-5.4.0 single controller used to carry inline: GCDR device → card meta,
 * classification through the GCDR classification tree (RFC-0047), per-domain / per-column
 * summaries, and the derived lookups v-5.2.0 MAIN_VIEW publishes (`STATE.itemsBase`,
 * `gcdrDeviceNameMap`).
 *
 * Domain-agnostic by construction: domains and columns are whatever the tree says, and
 * `deviceProfile` is the only classification authority (never `deviceType`). Pure functions —
 * no DOM, no globals, no network.
 */

import type {
  ClassificationDomainNode,
  ParsedClassificationTree,
} from '../../utils/devices/classificationTree';
import type { TelemetryDevice } from '../telemetry-grid-shopping/types';

/** A device as returned by the GCDR `/devices` endpoint (only the fields used here). */
export interface GcdrDeviceRecord {
  id: string;
  name?: string;
  label?: string;
  displayName?: string;
  deviceProfile?: string;
  identifier?: string;
  slaveId?: string | number | null;
  centralId?: string;
  customerId?: string;
  ingestionId?: string;
  connectivityStatus?: string;
  status?: string;
  metadata?: { tbId?: string; [key: string]: unknown } | null;
  [key: string]: unknown;
}

/** The dashboard's device item: what grids, summaries, reports and badges are fed with. */
export interface ShoppingDeviceMeta {
  /** ThingsBoard device id when the GCDR record carries it, else the GCDR id. */
  id: string;
  entityId: string;
  /** GCDR device id — the key alarms are indexed by. */
  gcdrDeviceId: string;
  ingestionId: string;
  name: string;
  label: string;
  labelOrName: string;
  /** Legacy field kept for consumers that still read it — always a copy of `deviceProfile`. */
  deviceType: string;
  deviceProfile: string;
  identifier: string;
  slaveId: string;
  centralId: string;
  customerId: string;
  connectionStatus: string;
  deviceStatus: string;
  /** Filled later from the Data Apps API (the device registry has no telemetry value). */
  value: number | null;
  val: number | null;
  consumption: number | null;
  /** Domain / column codes from the tree (empty for devices outside the taxonomy). */
  domain: string;
  column: string;
  /** GCDR registry status (`device.status`) — what the header "Status Disp." filter selects on. */
  gcdrStatus: GcdrDeviceStatus;
}

/** GCDR `device.status` reduced to what the header filter offers (DELETED counts as INACTIVE). */
export type GcdrDeviceStatus = 'ACTIVE' | 'INACTIVE' | 'UNKNOWN';
/** Values of `myio:device-status-filter` (v-5.2.0 contract). */
export type DeviceStatusFilterValue = 'all' | GcdrDeviceStatus;
export const DEVICE_STATUS_FILTER_VALUES: DeviceStatusFilterValue[] = ['all', 'ACTIVE', 'INACTIVE', 'UNKNOWN'];

/** `ACTIVE` | `INACTIVE` (INACTIVE / DELETED) | `UNKNOWN` (record without a registry status). */
export function resolveGcdrDeviceStatus(status: unknown): GcdrDeviceStatus {
  const s = String(status ?? '').trim().toUpperCase();
  if (s === 'ACTIVE') return 'ACTIVE';
  if (s === 'INACTIVE' || s === 'DELETED') return 'INACTIVE';
  return 'UNKNOWN';
}

export interface ClassifiedDevices {
  /** domain code → column key → devices. Every tree domain / column is present (maybe empty). */
  byDomainColumn: Record<string, Record<string, ShoppingDeviceMeta[]>>;
  /** Devices whose `deviceProfile` is not in the tree. */
  unknown: ShoppingDeviceMeta[];
  /** deviceProfile (upper-cased, `(vazio)` when empty) → count, for diagnostics. */
  unknownProfiles: Record<string, number>;
}

function normalizeConnectivity(dev: GcdrDeviceRecord): string {
  const raw = String(dev.connectivityStatus || dev.status || '').toLowerCase();
  return raw === 'online' ? 'online' : raw === 'offline' ? 'offline' : 'no_info';
}

/** GCDR device record → dashboard item. */
export function gcdrDeviceToMeta(dev: GcdrDeviceRecord): ShoppingDeviceMeta {
  const deviceStatus = normalizeConnectivity(dev);
  const id = dev.metadata?.tbId || dev.id;
  const label = dev.label || dev.displayName || dev.name || '';
  const deviceProfile = dev.deviceProfile || '';
  return {
    id,
    entityId: id,
    gcdrDeviceId: dev.id,
    ingestionId: dev.ingestionId || '',
    name: dev.name || '',
    label,
    labelOrName: label,
    deviceType: deviceProfile,
    deviceProfile,
    identifier: dev.identifier || '',
    slaveId: dev.slaveId != null ? String(dev.slaveId) : '',
    centralId: dev.centralId || '',
    customerId: dev.customerId || '',
    connectionStatus: deviceStatus,
    deviceStatus,
    value: null,
    val: null,
    consumption: null,
    domain: '',
    column: '',
    gcdrStatus: resolveGcdrDeviceStatus(dev.status),
  };
}

/**
 * Route GCDR devices into domain / column buckets through the tree's `profileIndex`
 * (`deviceProfile` → `{ domain, column }`). There is no fallback bucket: a profile the taxonomy
 * does not know is reported in `unknown` so the gap is visible instead of silently misfiled.
 */
export function classifyGcdrDevices(
  devices: GcdrDeviceRecord[] | null | undefined,
  tree: ParsedClassificationTree | null | undefined
): ClassifiedDevices {
  const byDomainColumn: ClassifiedDevices['byDomainColumn'] = {};
  for (const d of tree?.domains || []) {
    byDomainColumn[d.code] = {};
    for (const c of d.columns) byDomainColumn[d.code][c.key] = [];
  }
  const unknown: ShoppingDeviceMeta[] = [];
  const unknownProfiles: Record<string, number> = {};
  const profileIndex = tree?.profileIndex || {};

  for (const dev of devices || []) {
    if (!dev) continue;
    const meta = gcdrDeviceToMeta(dev);
    const key = String(meta.deviceProfile || '').trim().toUpperCase();
    const loc = profileIndex[key];
    if (loc && byDomainColumn[loc.domain]) {
      meta.domain = loc.domain;
      meta.column = loc.column;
      (byDomainColumn[loc.domain][loc.column] ||= []).push(meta);
    } else {
      unknown.push(meta);
      const pk = key || '(vazio)';
      unknownProfiles[pk] = (unknownProfiles[pk] || 0) + 1;
    }
  }
  return { byDomainColumn, unknown, unknownProfiles };
}

/** Dashboard item → the grid component's `TelemetryDevice` shape. */
export function toTelemetryDevice(item: Partial<ShoppingDeviceMeta> & Record<string, unknown>): TelemetryDevice {
  const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));
  const val =
    typeof item.val === 'number' ? item.val : typeof item.value === 'number' ? item.value : null;
  return {
    entityId: str(item.entityId || item.id || item.tbId),
    // Falls back to the item id (behaviour kept from the v-5.4.0 controller): the card and the
    // selection store key on it, so it must never be empty.
    ingestionId: str(item.ingestionId || item.id),
    labelOrName: str(item.labelOrName || item.label || item.name),
    name: str(item.name || item.label),
    deviceIdentifier: str(item.deviceIdentifier || item.identifier || item.label),
    deviceType: str(item.deviceProfile || item.deviceType),
    deviceProfile: str(item.deviceProfile),
    deviceStatus: str(item.deviceStatus || item.connectionStatus),
    connectionStatus: str(item.connectionStatus),
    customerId: str(item.customerId),
    centralName: str(item.centralName),
    ownerName: str(item.ownerName),
    val,
    unit: item.unit ? str(item.unit) : undefined,
    lastActivityTime: item.lastActivityTime as number | undefined,
    lastConnectTime: item.lastConnectTime as number | undefined,
    gcdrDeviceId: item.gcdrDeviceId ? str(item.gcdrDeviceId) : undefined,
    dataLoading: item.dataLoading === true ? true : undefined,
    centralId: item.centralId ? str(item.centralId) : undefined,
    slaveId: item.slaveId ? str(item.slaveId) : undefined,
    identifier: item.identifier ? str(item.identifier) : undefined,
    // The grid's `domain` type is a closed union; tree codes are open strings.
    domain: (item.domain ? str(item.domain) : undefined) as TelemetryDevice['domain'],
  };
}

export interface DomainDeviceSummary {
  totalDevices: number;
  totalConsumption: number;
  /** Mean of the positive values; `null` when no device has one. */
  globalAvg: number | null;
}

/** KPI numbers for one domain (payload of the per-domain summary event). */
export function summarizeDomainDevices(
  devices: Array<{ value?: number | null }> | null | undefined
): DomainDeviceSummary {
  const numeric = (devices || []).map((d) => Number(d?.value || 0)).filter((n) => Number.isFinite(n));
  const positives = numeric.filter((n) => n > 0);
  return {
    totalDevices: (devices || []).length,
    totalConsumption: numeric.reduce((s, n) => s + n, 0),
    globalAvg: positives.length ? positives.reduce((a, b) => a + b, 0) / positives.length : null,
  };
}

/** Per-column totals `{ [columnKey]: { total, count } }` for the info (breakdown) panel. */
export function summarizeColumns(
  domain: ClassificationDomainNode,
  classified: ClassifiedDevices['byDomainColumn'] | null | undefined
): Record<string, { total: number; count: number }> {
  const out: Record<string, { total: number; count: number }> = {};
  for (const c of domain.columns) {
    const items = classified?.[domain.code]?.[c.key] || [];
    out[c.key] = {
      total: items.reduce((s, x) => s + Number(x.value || x.consumption || 0), 0),
      count: items.length,
    };
  }
  return out;
}

/** Every device of one domain, in column order. */
export function domainDevices(
  domain: ClassificationDomainNode,
  classified: ClassifiedDevices['byDomainColumn'] | null | undefined
): ShoppingDeviceMeta[] {
  const out: ShoppingDeviceMeta[] = [];
  for (const c of domain.columns) out.push(...(classified?.[domain.code]?.[c.key] || []));
  return out;
}

/**
 * Flat list of every classified device, in tree order (`window.STATE.itemsBase` — the list
 * v-5.2.0 consumers such as reports, tickets and annotations iterate).
 */
export function buildItemsBase(
  tree: ParsedClassificationTree | null | undefined,
  classified: ClassifiedDevices['byDomainColumn'] | null | undefined
): ShoppingDeviceMeta[] {
  const out: ShoppingDeviceMeta[] = [];
  for (const d of tree?.domains || []) out.push(...domainDevices(d, classified));
  return out;
}

/**
 * `gcdrDeviceId → display label` for the devices on this dashboard
 * (`MyIOOrchestrator.gcdrDeviceNameMap`): resolves alarm sources to names and doubles as the
 * "devices this dashboard orchestrates" set for alarm filtering.
 */
export function buildGcdrDeviceNameMap(
  items: Array<Pick<ShoppingDeviceMeta, 'gcdrDeviceId' | 'labelOrName' | 'name'>> | null | undefined
): Map<string, string> {
  const map = new Map<string, string>();
  for (const it of items || []) {
    if (!it?.gcdrDeviceId) continue;
    map.set(String(it.gcdrDeviceId), it.labelOrName || it.name || String(it.gcdrDeviceId));
  }
  return map;
}

// ── Header device filters (v-5.2.0 HEADER → MAIN_VIEW / TELEMETRY) ────────────

/** Global filters the header drives. Every member is optional: an absent one is off. */
export interface DashboardDeviceFilters {
  /** `myio:device-status-filter` value. `all` (default) keeps everything. */
  deviceStatus?: DeviceStatusFilterValue;
  /** `myio:global-alarm-filter` on: keep only devices whose `gcdrDeviceId` is in the set. */
  alarmDeviceIds?: { has(id: string): boolean } | null;
  /** `myio:global-annotation-filter` on: keep only devices this predicate accepts. */
  hasAnnotation?: ((item: ShoppingDeviceMeta) => boolean) | null;
}

/** Apply the header filters to a device list (same objects, same order). */
export function filterDashboardDevices<T extends Partial<ShoppingDeviceMeta>>(
  items: T[] | null | undefined,
  filters: DashboardDeviceFilters | null | undefined
): T[] {
  let list = Array.isArray(items) ? items : [];
  const f = filters || {};
  if (f.deviceStatus && f.deviceStatus !== 'all') {
    list = list.filter((it) => (it?.gcdrStatus || 'UNKNOWN') === f.deviceStatus);
  }
  if (f.alarmDeviceIds) {
    const ids = f.alarmDeviceIds;
    list = list.filter((it) => !!it?.gcdrDeviceId && ids.has(String(it.gcdrDeviceId)));
  }
  if (f.hasAnnotation) {
    const has = f.hasAnnotation;
    list = list.filter((it) => has(it as unknown as ShoppingDeviceMeta));
  }
  return list;
}

/** Payload of `myio:device-status-options` (v-5.2.0 contract) — what the header slider renders. */
export interface DeviceStatusOptions {
  available: boolean;
  value: DeviceStatusFilterValue;
  counts: Record<DeviceStatusFilterValue, number>;
  hasUnknown: boolean;
  /** Domain code the counts are scoped to; `null` = every domain. */
  domain: string | null;
  /** Human label of that domain for the option tooltips (empty when not scoped). */
  domainLabel: string;
}

/** Count the (unfiltered) devices by registry status for the header slider. */
export function buildDeviceStatusOptions(
  items: Array<Partial<ShoppingDeviceMeta>> | null | undefined,
  value: DeviceStatusFilterValue = 'all',
  scope: { domain?: string | null; domainLabel?: string } = {}
): DeviceStatusOptions {
  const counts: DeviceStatusOptions['counts'] = { all: 0, ACTIVE: 0, INACTIVE: 0, UNKNOWN: 0 };
  for (const it of items || []) {
    if (!it) continue;
    counts.all++;
    counts[it.gcdrStatus || 'UNKNOWN']++;
  }
  return {
    available: counts.all > 0,
    value,
    counts,
    hasUnknown: counts.UNKNOWN > 0,
    domain: scope.domain || null,
    domainLabel: scope.domain ? scope.domainLabel || '' : '',
  };
}
