/**
 * RFC-0243 — `myio:device-settings-changed`
 *
 * Every save of the Settings modal that wrote at least one value emits ONE typed
 * event with the values actually written, per entity. MAIN_VIEW is the only
 * consumer that mutates dashboard state (overlay + coalesced re-publication).
 *
 * Rules (RFC-0243 §1):
 *  - built from the writes, not from the form;
 *  - only real changes (normalized compare against the loaded state);
 *  - nothing written → no event;
 *  - one event per save action.
 */

import type { LogAnnotationsAttribute } from './annotations/types';

export const DEVICE_SETTINGS_CHANGED_EVENT = 'myio:device-settings-changed' as const;

export type DeviceSettingsSource =
  | 'general' // SettingsController.handleSave (Geral tab)
  | 'device-profile' // DeviceProfileTab.commitEdit (+ ingestion id sync)
  | 'annotations' // AnnotationsTab save
  | 'exclusion'; // ExclusionGroupsTab save

export type DeviceSettingsDomain = 'energy' | 'water' | 'temperature';

export interface FieldChange<T = unknown> {
  from?: T;
  to: T;
}

/** The confirmed TB `log_annotations` document, in the shape the card reads (O-5). */
export type AnnotationsDocument = LogAnnotationsAttribute;

/** Canonical keys MAIN knows how to apply. Anything else goes in `attributes` and is informational. */
export interface DeviceFieldChanges {
  label: FieldChange<string>;
  identifier: FieldChange<string>;
  /** SERVER_SCOPE — the ONLY classification authority (RFC-0207). */
  deviceProfile: FieldChange<string>;
  /** SERVER_SCOPE `devicetype` (fallback only). */
  deviceType: FieldChange<string>;
  gcdrDeviceId: FieldChange<string>;
  ingestionId: FieldChange<string>;
  /** TB entity "Type (TB)" — informational, no classification impact. */
  tbDeviceProfileId: FieldChange<string>;
  tbDeviceProfileName: FieldChange<string>;
  ownerCustomerId: FieldChange<string>;
  /** The JSON document actually written (object, never string). */
  deviceMapInstaneousPower: FieldChange<object | null>;
  log_annotations: FieldChange<AnnotationsDocument>;
  exclude_groups_totals: FieldChange<object | null>;
  /** Other SERVER_SCOPE keys (e.g. "Todos os atributos"). */
  attributes: Record<string, FieldChange>;
}

export interface DeviceSettingsEntityResult {
  /** TB device UUID */
  deviceId: string;
  /** Only fields whose write SUCCEEDED and whose value changed. */
  changes: Partial<DeviceFieldChanges>;
  /** Canonical keys whose write failed (for the modal's message only). */
  failed?: string[];
}

export interface DeviceSettingsChangedDetail {
  source: DeviceSettingsSource;
  /** Hint from the opener; MAIN searches all domains if absent/wrong. */
  domain?: DeviceSettingsDomain;
  /** TB customer of the dashboard that opened the modal. */
  dashboardCustomerId?: string;
  /** Set when one save wrote several devices. */
  batchId?: string;
  /** ≥ 1; one per device actually written. */
  entities: DeviceSettingsEntityResult[];
  ts: number;
}

/** SERVER_SCOPE attribute keys that map 1:1 to a canonical field of `DeviceFieldChanges`. */
export const CANONICAL_ATTRIBUTE_KEYS: ReadonlyArray<string> = [
  'identifier',
  'deviceProfile',
  'deviceType',
  'gcdrDeviceId',
  'ingestionId',
  'deviceMapInstaneousPower',
  'log_annotations',
  'exclude_groups_totals',
];

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? '';
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/**
 * Comparable form of a setting value: trimmed strings, JSON object ≡ JSON string,
 * numbers/booleans as text, empty/null/undefined as ''.
 */
export function normalizeSettingValue(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') {
    const s = value.trim();
    if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
      try {
        return stableStringify(JSON.parse(s));
      } catch {
        return s;
      }
    }
    return s;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') return stableStringify(value);
  return String(value);
}

export function settingValuesEqual(a: unknown, b: unknown): boolean {
  return normalizeSettingValue(a) === normalizeSettingValue(b);
}

/** Parses a JSON string attribute into an object (the event never carries JSON as string). */
function toObjectValue(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const s = value.trim();
  if (!s.startsWith('{') && !s.startsWith('[')) return value;
  try {
    return JSON.parse(s);
  } catch {
    return value;
  }
}

/**
 * Adds `key` to `changes` when `to` differs from `from` (normalized). Canonical
 * keys go to their own field; any other SERVER_SCOPE key goes to `attributes`.
 * Returns true when a change was recorded.
 */
export function addFieldChange(
  changes: Partial<DeviceFieldChanges>,
  key: string,
  from: unknown,
  to: unknown
): boolean {
  if (settingValuesEqual(from, to)) return false;
  const isJsonField =
    key === 'deviceMapInstaneousPower' || key === 'log_annotations' || key === 'exclude_groups_totals';
  const change: FieldChange = {
    to: isJsonField ? toObjectValue(to) : to,
  };
  if (from !== undefined && from !== null && from !== '') change.from = isJsonField ? toObjectValue(from) : from;

  if (key === 'label' || key === 'tbDeviceProfileId' || key === 'tbDeviceProfileName' || key === 'ownerCustomerId') {
    (changes as Record<string, unknown>)[key] = change;
  } else if (CANONICAL_ATTRIBUTE_KEYS.includes(key)) {
    (changes as Record<string, unknown>)[key] = change;
  } else {
    changes.attributes = { ...(changes.attributes || {}), [key]: change };
  }
  return true;
}

/** True when `changes` carries at least one field (an empty `attributes` bag does not count). */
export function hasFieldChanges(changes: Partial<DeviceFieldChanges> | undefined): boolean {
  if (!changes) return false;
  return Object.keys(changes).some((k) =>
    k === 'attributes' ? Object.keys(changes.attributes || {}).length > 0 : true
  );
}

/**
 * Domain a `deviceProfile` belongs to — the SINGLE rule of the shopping dashboard
 * (RFC-0243 fatia B). The modal uses it for the cross-domain confirmation, and MAIN_VIEW
 * v-5.2.0 reads it through `LIB_SYMBOLS` (`createOrchestratorItem` + the settings handler),
 * keeping an identical inline copy only as fallback for older library bundles. It differs
 * from `getDomainFromProfile` (e.g. CISTERNA is water here, energy there), which stays for
 * its other consumers. Returns null for an empty profile.
 */
export function settingsProfileDomain(profile: unknown): DeviceSettingsDomain | null {
  const p = String(profile ?? '').trim().toLowerCase();
  if (!p) return null;
  const isWater =
    p.includes('hidrometro') ||
    p.includes('water') ||
    p.includes('tank') ||
    ((p.includes('cisterna') || p.includes('caixa')) && !p.includes('bomba'));
  if (isWater) return 'water';
  if (p.includes('termostato') || p.includes('temperature')) return 'temperature';
  return 'energy';
}

/**
 * RFC-0243 §5 / O-7 — dispatched once when the Settings modal closes, with the TB id of the
 * device that was open. The visible TELEMETRY that renders that card scrolls to it and
 * highlights it; MAIN toasts when a moved card is not on screen.
 */
export const SETTINGS_MODAL_CLOSED_EVENT = 'myio:settings-modal-closed' as const;

export function emitSettingsModalClosed(deviceId: string | null | undefined): boolean {
  const id = String(deviceId ?? '').trim();
  if (!id) return false;
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return false;
  if (typeof CustomEvent === 'undefined') return false;
  try {
    window.dispatchEvent(new CustomEvent(SETTINGS_MODAL_CLOSED_EVENT, { detail: { deviceId: id } }));
    return true;
  } catch (error) {
    console.warn('[deviceSettingsEvents] settings-modal-closed dispatch failed:', error);
    return false;
  }
}

/** TB customer of the dashboard: explicit param, else the MAIN bridge (`MyIOUtils.customerTB_ID`). */
export function resolveDashboardCustomerId(explicit?: string | null): string | undefined {
  if (explicit) return explicit;
  try {
    const fromBridge = (globalThis as { window?: { MyIOUtils?: { customerTB_ID?: string | null } } }).window
      ?.MyIOUtils?.customerTB_ID;
    return fromBridge || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Dispatches `myio:device-settings-changed`. Entities without changes are dropped;
 * when none is left nothing is dispatched. Safe without `window` (tests/SSR).
 * @returns the dispatched detail, or null when nothing was emitted.
 */
export function emitDeviceSettingsChanged(
  detail: Omit<DeviceSettingsChangedDetail, 'ts'> & { ts?: number }
): DeviceSettingsChangedDetail | null {
  const entities = (detail?.entities || []).filter((e) => e && e.deviceId && hasFieldChanges(e.changes));
  if (entities.length === 0) return null;
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return null;
  if (typeof CustomEvent === 'undefined') return null;
  const full: DeviceSettingsChangedDetail = {
    ...detail,
    entities,
    ts: detail.ts ?? Date.now(),
  };
  if (!full.domain) delete full.domain;
  if (!full.dashboardCustomerId) delete full.dashboardCustomerId;
  try {
    window.dispatchEvent(new CustomEvent(DEVICE_SETTINGS_CHANGED_EVENT, { detail: full }));
    return full;
  } catch (error) {
    console.warn('[deviceSettingsEvents] dispatch failed:', error);
    return null;
  }
}
