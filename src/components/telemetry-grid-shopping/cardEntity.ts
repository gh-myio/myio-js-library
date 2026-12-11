/**
 * Shopping grid — profile-driven card entity (port of the entity the v-5.2.0 TELEMETRY widget
 * hands to `renderCardComponentV5`).
 *
 * What a card shows is decided here from the device's `deviceProfile` and the domain descriptor
 * (`src/types/domain`): the kind of device (meter / tank / thermostat), the fields that kind
 * needs, the unit and the formatting. `deviceType` never decides anything — the card's legacy
 * `deviceType` field is filled with the profile (it only picks the icon).
 *
 * Pure functions: no DOM, no globals.
 */

import type {
  DomainDescriptor,
  DomainDeviceKind,
  DomainDeviceKindRule,
} from '../../types/domain/DomainDescriptor';
import type { TelemetryDevice } from './types';
import { DEVICE_TYPE_CONFIG } from '../../utils/devices/deviceTypeConfig';

/** Any map of descriptors keyed by domain code (the tree's codes are open strings). */
export type DomainDescriptorMap = Record<string, DomainDescriptor | undefined>;

const profileKey = (profile: unknown): string => String(profile ?? '').trim().toUpperCase();

function ruleMatches(rule: DomainDeviceKindRule, profile: string): boolean {
  if (!profile) return false;
  if ((rule.profiles || []).some((p) => profileKey(p) === profile)) return true;
  return (rule.prefixes || []).some((p) => profile.startsWith(profileKey(p)));
}

/** The rule of `descriptor` (or of any descriptor in `domainMap`) a profile matches, if any. */
export function findDeviceKindRule(
  deviceProfile: unknown,
  descriptor?: DomainDescriptor | null,
  domainMap?: DomainDescriptorMap | null
): DomainDeviceKindRule | null {
  const profile = profileKey(deviceProfile);
  const own = (descriptor?.deviceKinds?.rules || []).find((r) => ruleMatches(r, profile));
  if (own) return own;
  for (const d of Object.values(domainMap || {})) {
    if (!d || d === descriptor) continue;
    const found = (d.deviceKinds?.rules || []).find((r) => ruleMatches(r, profile));
    if (found) return found;
  }
  return null;
}

/**
 * Kind of device behind a card. Order: a rule of the device's own domain, a rule of any other
 * known domain (a profile is a tank / thermostat wherever the taxonomy files it — v-5.2.0 parity),
 * the domain's default, `meter`.
 */
export function resolveDeviceKind(
  deviceProfile: unknown,
  descriptor?: DomainDescriptor | null,
  domainMap?: DomainDescriptorMap | null
): DomainDeviceKind {
  const rule = findDeviceKindRule(deviceProfile, descriptor, domainMap);
  return rule?.kind || descriptor?.deviceKinds?.default || 'meter';
}

/**
 * Type the card renders a device as (icon, unit and value formatting — display only, never a
 * classification source). The profile itself when the card's table knows it (a `*_MANUAL` profile
 * is the card's own business); otherwise the stand-in type of the device's domain
 * (`descriptor.cardType`), so a profile the tree files under a domain is not shown as a generic,
 * unit-less device. No descriptor / no stand-in → the profile.
 */
export function resolveCardType(deviceProfile: unknown, descriptor?: DomainDescriptor | null): string {
  const profile = profileKey(deviceProfile);
  if (!profile) return descriptor?.cardType || 'N/A';
  if (DEVICE_TYPE_CONFIG[profile] || /_MANUAL$/.test(profile)) return String(deviceProfile);
  return descriptor?.cardType || String(deviceProfile);
}

/** True when the domain's value is a reading (never summed, no share). */
export function isInstantDomain(descriptor?: DomainDescriptor | null): boolean {
  return descriptor?.measureKind === 'instant';
}

/**
 * Ideal range of a domain from the customer's attributes (`descriptor.idealRangeKeys`, matched
 * case-insensitively). `null` when the domain has none or either end is missing / not a number.
 */
export function resolveDomainIdealRange(
  customerAttrs: Record<string, unknown> | null | undefined,
  descriptor?: DomainDescriptor | null
): { min: number; max: number } | null {
  const keys = descriptor?.idealRangeKeys;
  if (!keys || !customerAttrs) return null;
  const lower: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(customerAttrs)) lower[k.toLowerCase()] = v;
  const read = (key: string): number | null => {
    const v = lower[key.toLowerCase()];
    return v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  };
  const min = read(keys.min);
  const max = read(keys.max);
  return min !== null && max !== null ? { min, max } : null;
}

const OFFLINE_FOR_READING = ['power_off', 'offline', 'no_info'];

/**
 * An instant-kind device without a usable reading: still loading, no value, or offline. Such a
 * device stays out of averages, minimum / maximum and rankings (it is not a zero).
 */
export function isReadingMissing(device: Partial<TelemetryDevice> & Record<string, unknown>): boolean {
  if (!device) return true;
  if (device.dataLoading === true || device.noReading === true) return true;
  if (device.temperatureNoRecentReading === true) return true;
  const v = device.val ?? (device.value as number | null | undefined);
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return true;
  return OFFLINE_FOR_READING.includes(String(device.deviceStatus || '').toLowerCase());
}

/** Mean of the usable readings of an instant domain (`average` is null when there is none). */
export function summarizeReadings(
  devices: Array<Partial<TelemetryDevice> & Record<string, unknown>> | null | undefined
): { average: number | null; count: number; missing: number } {
  let sum = 0;
  let count = 0;
  let missing = 0;
  for (const d of devices || []) {
    if (isReadingMissing(d)) {
      missing++;
      continue;
    }
    sum += Number(d.val ?? d.value);
    count++;
  }
  return { average: count ? sum / count : null, count, missing };
}

/** `1.234,56 kWh` — pt-BR, the descriptor's decimal places and unit. `-` for a missing value. */
export function formatDomainValue(
  value: number | null | undefined,
  descriptor?: DomainDescriptor | null,
  opts: { withUnit?: boolean } = {}
): string {
  const decimals = descriptor?.decimalPlaces ?? 2;
  const unit = opts.withUnit === false ? '' : descriptor?.unit || '';
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return isInstantDomain(descriptor) ? '-' : `${(0).toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${unit ? ` ${unit}` : ''}`;
  }
  const text = Number(value).toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return unit ? `${text} ${unit}` : text;
}

/** Text of a grid header total: the sum for accumulated domains, `N sensores` for instant ones. */
export function formatGridTotal(
  total: number,
  count: number,
  descriptor?: DomainDescriptor | null
): string {
  if (isInstantDomain(descriptor)) {
    const [one, many] = descriptor?.deviceNoun || ['dispositivo', 'dispositivos'];
    return `${count} ${count === 1 ? one : many}`;
  }
  return formatDomainValue(total, descriptor);
}

export interface GridCardEntityContext {
  /** Descriptor of the device's domain (from `exportMapDomain()`); absent = generic meter. */
  descriptor?: DomainDescriptor | null;
  /** Every known descriptor, so a profile owned by another domain is still recognised. */
  domainMap?: DomainDescriptorMap | null;
  /** Ideal range of an instant domain (customer limits), shown by the card. */
  idealRange?: { min?: number | null; max?: number | null } | null;
  /** Average / count of the usable readings of the grid (instant domains). */
  readings?: { average: number | null; count: number } | null;
}

/** What `renderCardComponentV5` receives as `entityObject`. */
export interface GridCardEntity extends Record<string, unknown> {
  entityId: string;
  labelOrName: string;
  deviceType: string;
  deviceProfile: string;
  /** Type the card renders the device as (see `resolveCardType`). */
  cardType: string;
  deviceKind: DomainDeviceKind;
  val: number | null;
  perc: number;
  deviceStatus: string;
  entityType: 'DEVICE';
  deviceIdentifier: string;
  unit?: string;
}

const orNA = (v: unknown): string => (v === null || v === undefined || v === '' ? 'N/A' : String(v));
const num = (v: unknown): number | null =>
  v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);

/**
 * Card entity for one device. Common fields for every kind; a `tank` adds its level fields and a
 * `thermostat` its reading / range fields. Share (`perc`) is zero for instant domains and for a
 * value that is still loading.
 */
export function buildGridCardEntity(
  device: TelemetryDevice & Record<string, unknown>,
  ctx: GridCardEntityContext = {}
): GridCardEntity {
  const descriptor = ctx.descriptor || null;
  const kind = resolveDeviceKind(device.deviceProfile, descriptor, ctx.domainMap);
  const instant = isInstantDomain(descriptor) || kind === 'thermostat';
  const loading = device.dataLoading === true;
  const value = num(device.val);

  const entity: GridCardEntity = {
    // The grid's own fields first (ids, timestamps, gcdrDeviceId, annotations…).
    ...device,
    entityId: String(device.entityId || ''),
    labelOrName: String(device.labelOrName || device.name || '').toUpperCase(),
    // Legacy card field: the profile picks the icon (deviceType is not a classification source).
    deviceType: String(device.deviceProfile || 'N/A'),
    deviceProfile: String(device.deviceProfile || ''),
    // Display type of the card: differs from the profile only for a profile its table does not list.
    cardType: resolveCardType(device.deviceProfile, descriptor),
    deviceKind: kind,
    val: instant ? value : value ?? 0,
    perc: instant || loading ? 0 : Number(device.perc) || 0,
    deviceStatus: String(device.deviceStatus || 'no_info'),
    entityType: 'DEVICE',
    deviceIdentifier: orNA(device.deviceIdentifier || device.identifier),
    slaveId: orNA(device.slaveId),
    ingestionId: orNA(device.ingestionId),
    centralId: orNA(device.centralId),
    centralName: String(device.centralName || ''),
    customerName: device.customerName || null,
    connectionStatusTime: device.connectionStatusTime ?? device.lastConnectTime ?? null,
    timeVal: device.timeVal ?? device.lastActivityTime ?? null,
    lastDisconnectTime: device.lastDisconnectTime ?? null,
    log_annotations: device.log_annotations ?? null,
    dataLoading: loading,
    noReading: device.noReading === true,
    // The card picks its own unit from the profile; only an explicit device unit is passed on.
    unit: device.unit || undefined,
  };

  if (kind === 'tank') {
    entity.waterLevel = num(device.waterLevel);
    entity.waterPercentage = num(device.waterPercentage);
  }

  if (kind === 'thermostat') {
    const missing = isReadingMissing(device);
    entity.temperature = missing ? null : value;
    entity.temperatureMin = num(device.temperatureMin) ?? num(ctx.idealRange?.min);
    entity.temperatureMax = num(device.temperatureMax) ?? num(ctx.idealRange?.max);
    entity.temperatureStatus = device.temperatureStatus || null;
    // A sensor that answered nothing is "sem leitura recente", never 0.
    entity.temperatureNoRecentReading = !loading && value === null;
    entity.temperatureOffset = Number(device.temperatureOffset ?? device.offSetTemperature ?? 0) || 0;
    entity.averageTemperature = ctx.readings?.average ?? null;
    entity.temperatureDeviceCount = ctx.readings?.count ?? 0;
  }

  return entity;
}
