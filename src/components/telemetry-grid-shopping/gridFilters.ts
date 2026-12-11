/**
 * Shopping grid — filter-modal logic (port of the v-5.2.0 TELEMETRY quick filters, value range
 * and summary card). Pure functions: the view renders what these return.
 *
 * Agnostic: the "Tipo" group is built from the `deviceProfile`s actually present in the grid
 * (v-5.2.0 hard-coded one domain's equipment categories), and the texts / rules that differ by
 * domain come from the descriptor (`measureKind`, `measureLabel`, unit, decimals).
 */

import type { DomainDescriptor } from '../../types/domain/DomainDescriptor';
import type { TelemetryDevice } from './types';
import { formatDomainValue, isInstantDomain, isReadingMissing } from './cardEntity';

/** `myio:global-alarm-filter` / filter-modal select values (v-5.2.0 contract). */
export type AlarmFilterMode = 'ativado' | 'apenas_ativados' | 'apenas_sem_alarmes';
export const ALARM_FILTER_MODES: AlarmFilterMode[] = ['ativado', 'apenas_ativados', 'apenas_sem_alarmes'];

export function normalizeAlarmFilterMode(mode: unknown): AlarmFilterMode {
  return ALARM_FILTER_MODES.includes(mode as AlarmFilterMode) ? (mode as AlarmFilterMode) : 'ativado';
}

const QF_OFFLINE = ['power_off', 'offline', 'no_info'];
const QF_WAITING = ['waiting', 'aguardando', 'not_installed', 'pending', 'connecting'];
const QF_WEAK = ['weak_connection', 'conexao_fraca', 'bad'];
const QF_ALERT = ['alert', 'alarm', 'warning', 'warn'];
const QF_FAILURE = ['failure', 'fail', 'danger', 'critical', 'error'];
const QF_STANDBY = ['standby', 'stand_by', 'idle', 'pausado'];

export const PROFILE_TAG_PREFIX = 'profile:';

/** Quick-filter id of a `deviceProfile` (`profile:<CODE>`; `profile:(vazio)` when empty). */
export function profileFilterId(deviceProfile: unknown): string {
  const p = String(deviceProfile ?? '').trim().toUpperCase();
  return `${PROFILE_TAG_PREFIX}${p || '(vazio)'}`;
}

type Dev = Partial<TelemetryDevice> & Record<string, unknown>;

/** Quick-filter ids a device belongs to — one per group (connectivity, status, value, profile). */
export function quickFilterTags(device: Dev, descriptor?: DomainDescriptor | null): string[] {
  const tags: string[] = [];
  const ds = String(device.deviceStatus || '').toLowerCase();
  const cs = String(device.connectionStatus || '').toLowerCase();

  if (QF_OFFLINE.includes(ds) || QF_OFFLINE.includes(cs)) tags.push('offline');
  else if (QF_WAITING.includes(ds) || QF_WAITING.includes(cs)) tags.push('notInstalled');
  else if (QF_WEAK.includes(ds) || QF_WEAK.includes(cs)) tags.push('weak');
  else tags.push('online');

  if (QF_ALERT.includes(ds)) tags.push('alert');
  else if (QF_FAILURE.includes(ds)) tags.push('failure');
  else if (QF_STANDBY.includes(ds)) tags.push('standby');
  else tags.push('normal');

  // Instant domains: with / without a reading (a zero reading is still a reading).
  if (isInstantDomain(descriptor)) tags.push(isReadingMissing(device) ? 'noConsumption' : 'withConsumption');
  else tags.push((Number(device.val) || 0) > 0 ? 'withConsumption' : 'noConsumption');

  tags.push(profileFilterId(device.deviceProfile));
  return tags;
}

export interface QuickFilterTab {
  id: string;
  label: string;
  count: number;
}
export interface QuickFilterGroup {
  label: string;
  filters: QuickFilterTab[];
}

/**
 * Tab groups for the modal sidebar. Tabs with no device are dropped and so are empty groups.
 * `profileLabels` (profile code → label, e.g. from the classification tree) names the "Tipo" tabs.
 */
export function buildQuickFilterGroups(
  devices: Dev[] | null | undefined,
  descriptor?: DomainDescriptor | null,
  profileLabels?: Record<string, string> | null
): QuickFilterGroup[] {
  const counts: Record<string, number> = {};
  for (const d of devices || []) {
    for (const t of quickFilterTags(d, descriptor)) counts[t] = (counts[t] || 0) + 1;
  }
  const instant = isInstantDomain(descriptor);
  const fixed: Array<{ label: string; filters: Array<[string, string]> }> = [
    {
      label: 'Conectividade',
      filters: [
        ['online', 'Online'],
        ['weak', 'Conexão fraca'],
        ['offline', 'Offline'],
        ['notInstalled', 'Não instalado'],
      ],
    },
    {
      label: 'Status',
      filters: [
        ['normal', 'Normal'],
        ['standby', 'Standby'],
        ['alert', 'Alerta'],
        ['failure', 'Falha'],
      ],
    },
    {
      label: instant ? 'Leitura' : 'Consumo',
      filters: instant
        ? [
            ['withConsumption', 'Com leitura'],
            ['noConsumption', 'Sem leitura'],
          ]
        : [
            ['withConsumption', 'Com consumo'],
            ['noConsumption', 'Sem consumo'],
          ],
    },
  ];

  const groups: QuickFilterGroup[] = fixed.map((g) => ({
    label: g.label,
    filters: g.filters
      .filter(([id]) => (counts[id] || 0) > 0)
      .map(([id, label]) => ({ id, label, count: counts[id] })),
  }));

  const labels: Record<string, string> = {};
  for (const [k, v] of Object.entries(profileLabels || {})) labels[k.trim().toUpperCase()] = v;
  const profileTabs = Object.keys(counts)
    .filter((id) => id.startsWith(PROFILE_TAG_PREFIX))
    .map((id) => {
      const code = id.slice(PROFILE_TAG_PREFIX.length);
      return { id, label: labels[code] || code, count: counts[id] };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { sensitivity: 'base' }));
  groups.push({ label: 'Tipo', filters: profileTabs });

  return groups.filter((g) => g.filters.length > 0);
}

/** Range check of the modal (`min` / `max` are the raw input values; empty = open end). */
export function matchesValueRange(value: unknown, min: unknown, max: unknown): boolean {
  const v = Number(value) || 0;
  const lo = parseFloat(String(min ?? ''));
  const hi = parseFloat(String(max ?? ''));
  return (Number.isNaN(lo) || v >= lo) && (Number.isNaN(hi) || v <= hi);
}

/** `12,34%` — share of a group total (pt-BR). */
export function formatShare(value: number, total: number): string {
  const p = total > 0 ? ((Number(value) || 0) / total) * 100 : 0;
  return `${p.toFixed(2).replace('.', ',')}%`;
}

export interface FilterStatsRow {
  name: string;
  value: number;
  /** Formatted value, or `sem leitura` for an instant device without one. */
  text: string;
  /** Share of the total; empty for instant domains. */
  share: string;
  missing: boolean;
}

export interface FilterStats {
  instant: boolean;
  /** Title of the summary card. */
  title: string;
  /** Devices in the average (instant: only the ones with a reading). */
  count: number;
  total: number;
  average: number | null;
  averageText: string;
  top: FilterStatsRow[];
  bottom: FilterStatsRow[];
  nearAverage: FilterStatsRow[];
  /** Instant domains: devices offline / without a reading (kept out of every figure above). */
  missing: FilterStatsRow[];
}

const nameOf = (d: Dev): string =>
  String(d.labelOrName || d.name || d.deviceIdentifier || d.entityId || 'Sem nome');

/**
 * Summary card of the filter modal: average, 3 highest, 3 lowest, 3 closest to the average.
 * Instant domains average only the devices with a reading and list the others apart.
 */
export function buildFilterStats(
  devices: Dev[] | null | undefined,
  descriptor?: DomainDescriptor | null
): FilterStats {
  const instant = isInstantDomain(descriptor);
  const measure = descriptor?.measureLabel || 'Consumo';
  const all = (devices || []).map((d) => {
    const missing = instant && isReadingMissing(d);
    const value = Number(d.val) || 0;
    return { name: nameOf(d), value, missing };
  });
  const usable = all.filter((x) => !x.missing);
  const total = instant ? 0 : usable.reduce((s, x) => s + x.value, 0);
  const sum = usable.reduce((s, x) => s + x.value, 0);
  const average = usable.length ? sum / usable.length : instant ? null : 0;

  const row = (x: { name: string; value: number; missing: boolean }): FilterStatsRow => ({
    name: x.name,
    value: x.value,
    text: x.missing ? 'sem leitura' : formatDomainValue(x.value, descriptor),
    share: instant ? '' : formatShare(x.value, total),
    missing: x.missing,
  });
  const desc = [...usable].sort((a, b) => b.value - a.value);
  const near =
    average === null
      ? []
      : [...usable].sort((a, b) => Math.abs(a.value - average) - Math.abs(b.value - average)).slice(0, 3);

  return {
    instant,
    title: `Resumo de ${measure}`,
    count: usable.length,
    total,
    average,
    averageText: average === null ? '—' : formatDomainValue(average, descriptor),
    top: desc.slice(0, 3).map(row),
    bottom: desc.slice(-3).reverse().map(row),
    nearAverage: near.map(row),
    missing: all.filter((x) => x.missing).map(row),
  };
}

/** Texts of the modal that depend on the measure (range label, sort options). */
export function filterValueLabels(descriptor?: DomainDescriptor | null): {
  unit: string;
  rangeLabel: string;
  sortDesc: string;
  sortAsc: string;
} {
  const measure = descriptor?.measureLabel || 'Consumo';
  return {
    unit: descriptor?.unit ? `(${descriptor.unit})` : '',
    rangeLabel: `Faixa de ${measure}`,
    sortDesc: `${measure} ↓`,
    sortAsc: `${measure} ↑`,
  };
}

/**
 * Per-card offline rule (v-5.2.0 `_getVisibleAlarmCount`): the badge and the alarm filter count
 * only the alarms the dashboard shows — offline alarms are left out unless
 * `MyIOOrchestrator.showOfflineAlarms` is on.
 */
export function countVisibleDeviceAlarms(
  gcdrDeviceId: string | null | undefined,
  src: {
    orchestrator?: {
      getAlarmCountForDevice?: (id: string) => number;
      getAlarmsForDevice?: (id: string) => unknown[];
    } | null;
    showOffline?: boolean;
    isOffline: (alarm: unknown) => boolean;
  }
): number {
  const aso = src.orchestrator;
  if (!aso || !gcdrDeviceId) return 0;
  if (src.showOffline || typeof aso.getAlarmsForDevice !== 'function') {
    return aso.getAlarmCountForDevice?.(gcdrDeviceId) ?? 0;
  }
  return (aso.getAlarmsForDevice(gcdrDeviceId) || []).filter((a) => !src.isOffline(a)).length;
}
