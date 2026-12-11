/**
 * RFC-0183 — AlarmServiceOrchestrator (library version).
 *
 * Device-keyed view over the customer's active alarms. Ported from the Shopping v-5.2.0
 * MAIN_VIEW widget (`_buildAlarmServiceOrchestrator` / `_filterAlarmsToOrchestratedDevices`)
 * so single-controller dashboards (v-5.4.0) build it from the library instead of inline.
 *
 * Pure data: no fetch, no DOM, no globals. The caller decides where the alarms come from,
 * where the instance is published (`window.AlarmServiceOrchestrator`) and which events fire.
 */

/** A customer alarm as returned by the Alarms API list endpoint (only the fields used here). */
export interface RawCustomerAlarm {
  id?: string;
  /** GCDR device id the alarm belongs to. */
  deviceId?: string;
  deviceName?: string;
  /** Display source. Normalised to `deviceId` when the API omits it. */
  source?: string;
  title?: string;
  alarmType?: string;
  severity?: string;
  state?: string;
  [key: string]: unknown;
}

export interface AlarmServiceOrchestratorOptions {
  /** Re-fetch + rebuild. Called by `instance.refresh()`; the caller owns the fetch. */
  refresh?: () => Promise<void> | void;
}

export interface AlarmServiceOrchestratorInstance {
  /** All alarms, with `source` normalised to the device id when missing. */
  alarms: RawCustomerAlarm[];
  /** gcdrDeviceId → alarms of that device. */
  deviceAlarmMap: Map<string, RawCustomerAlarm[]>;
  /** gcdrDeviceId → distinct alarm types of that device. */
  deviceAlarmTypes: Map<string, Set<string>>;
  getAlarmCountForDevice(gcdrDeviceId: string): number;
  getAlarmsForDevice(gcdrDeviceId: string): RawCustomerAlarm[];
  getAlarmTypesForDevice(gcdrDeviceId: string): Set<string>;
  /** Re-fetches from the server and rebuilds (delegates to `options.refresh`). */
  refresh(): Promise<void>;
}

const OPAQUE_SOURCE_RE =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|gcdr:[0-9a-f]{8})$/i;

/**
 * Build the device-keyed alarm maps.
 *
 * `source` is normalised to the device id because the list endpoint returns `deviceId` but no
 * `source`; consumers resolve the display name from a `gcdrDeviceId → name` map keyed by it.
 */
export function createAlarmServiceOrchestrator(
  alarms: RawCustomerAlarm[] | null | undefined,
  options: AlarmServiceOrchestratorOptions = {}
): AlarmServiceOrchestratorInstance {
  const normalized: RawCustomerAlarm[] = (Array.isArray(alarms) ? alarms : [])
    .filter((a): a is RawCustomerAlarm => !!a && typeof a === 'object')
    .map((a) => ({ ...a, source: a.source || a.deviceId || '' }));

  const deviceAlarmMap = new Map<string, RawCustomerAlarm[]>();
  for (const alarm of normalized) {
    const did = alarm.deviceId;
    if (!did) continue;
    const list = deviceAlarmMap.get(did);
    if (list) list.push(alarm);
    else deviceAlarmMap.set(did, [alarm]);
  }

  const deviceAlarmTypes = new Map<string, Set<string>>();
  deviceAlarmMap.forEach((list, did) => {
    deviceAlarmTypes.set(did, new Set(list.map((a) => a.alarmType || a.title || 'unknown')));
  });

  return {
    alarms: normalized,
    deviceAlarmMap,
    deviceAlarmTypes,
    getAlarmCountForDevice: (id) => deviceAlarmMap.get(id)?.length ?? 0,
    getAlarmsForDevice: (id) => deviceAlarmMap.get(id) ?? [],
    getAlarmTypesForDevice: (id) => deviceAlarmTypes.get(id) ?? new Set<string>(),
    refresh: async () => {
      await options.refresh?.();
    },
  };
}

/**
 * Connectivity ("device offline") alarms. They are hidden from badges and counts unless the
 * customer opted in (`showOfflineAlarms`): when a central drops, every device under it raises one.
 */
export function isOfflineAlarm(alarm: RawCustomerAlarm | null | undefined): boolean {
  if (!alarm) return false;
  const title = String(alarm.title || '').toUpperCase();
  return (
    alarm.alarmType === 'connectivity' ||
    title.startsWith('DEVICE OFFLINE') ||
    title.startsWith('DISPOSITIVO OFFLINE')
  );
}

/** Alarms that count for badges / tooltips under the offline rule. */
export function selectVisibleAlarms(
  alarms: RawCustomerAlarm[] | null | undefined,
  options: { showOffline?: boolean } = {}
): RawCustomerAlarm[] {
  const list = Array.isArray(alarms) ? alarms : [];
  return options.showOffline === true ? list : list.filter((a) => !isOfflineAlarm(a));
}

export function countVisibleAlarms(
  alarms: RawCustomerAlarm[] | null | undefined,
  options: { showOffline?: boolean } = {}
): number {
  return selectVisibleAlarms(alarms, options).length;
}

/**
 * Keep only alarms of devices the dashboard knows. The Alarms API returns every device of the
 * customer, including ones that are not on this dashboard.
 *  - an alarm with no device id and no opaque source is not a device alarm → kept;
 *  - an empty device set (devices not loaded yet) → nothing is filtered, so the list is not
 *    emptied during load.
 */
export function filterAlarmsToDevices<T extends RawCustomerAlarm>(
  alarms: T[] | null | undefined,
  knownDeviceIds: { has(id: string): boolean; size: number } | null | undefined
): T[] {
  const list = Array.isArray(alarms) ? alarms : [];
  if (!knownDeviceIds || knownDeviceIds.size === 0) return list;
  return list.filter((a) => {
    const source = String(a?.source || '');
    const id = a?.deviceId || (OPAQUE_SOURCE_RE.test(source) ? source : '');
    return !id || knownDeviceIds.has(String(id));
  });
}

export interface AlarmDiff {
  /** Alarms present now that were not in the previous snapshot. */
  added: RawCustomerAlarm[];
  /** Alarms of the previous snapshot that are gone (closed). */
  closed: RawCustomerAlarm[];
  /** Snapshot to pass as `previous` next time. */
  currentMap: Map<string, RawCustomerAlarm>;
}

/**
 * RFC-0192 / RFC-0193 — detect new and closed alarms between two refreshes.
 * `previous === null` is the first load: it only seeds the snapshot (nothing is reported), so the
 * dashboard does not announce every already-open alarm when it opens.
 */
export function diffAlarms(
  previous: Map<string, RawCustomerAlarm> | null | undefined,
  current: RawCustomerAlarm[] | null | undefined
): AlarmDiff {
  const list = (Array.isArray(current) ? current : []).filter((a) => a && a.id);
  const currentMap = new Map<string, RawCustomerAlarm>(list.map((a) => [String(a.id), a]));
  if (!previous) return { added: [], closed: [], currentMap };
  const added = list.filter((a) => !previous.has(String(a.id)));
  const closed = [...previous.entries()].filter(([id]) => !currentMap.has(id)).map(([, a]) => a);
  return { added, closed, currentMap };
}
