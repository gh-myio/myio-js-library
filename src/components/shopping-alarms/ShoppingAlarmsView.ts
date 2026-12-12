/**
 * Shopping alarms view (v-5.4.0 migration, slice S5) — the Shopping v-5.2.0 ALARM widget as a
 * component. See docs/plans/v540-widget-migration-plan.md.
 *
 * The UI is `createAlarmsNotificationsPanelComponent`; what lives here is the data layer the
 * widget added around it: AlarmService configuration, fetch (active states without date filter,
 * CLOSED within the period), `source` enrichment, filter to the dashboard's devices, stats,
 * 7-day trend, auto-refresh, batch actions and the window events of the dashboard.
 *
 * Every collaborator is injected (service, panel factory, getters), so the view runs without
 * network and without globals; the defaults are the library's own AlarmService and panel.
 */

import type { Alarm, AlarmStats, AlarmTrendDataPoint } from '../../types/alarm';
import type { AlarmListParams, AlarmListSummary } from '../../services/alarm/types';
import { AlarmService } from '../../services/alarm/AlarmService';
import { createAlarmsNotificationsPanelComponent } from '../AlarmsNotificationsPanel';
import type { AlarmsNotificationsPanelParams } from '../AlarmsNotificationsPanel';

export type ShoppingAlarmsThemeMode = 'light' | 'dark';
export type ShoppingAlarmsBatchAction = 'acknowledge' | 'escalate' | 'snooze' | 'close';

/** `gcdrDeviceId → display name` lookup (a Map works). */
export interface AlarmSourceNameLookup {
  get(id: string): string | undefined | null;
}

/** API summary of the alarm list (counts for ALL devices of the customer). */
export type AlarmApiSummary = Partial<Pick<AlarmListSummary, 'total' | 'byState' | 'bySeverity'>>;

/** The part of `AlarmService` the view uses. */
export interface ShoppingAlarmsService {
  configure?(baseUrl: string, cacheTtlMs?: number, apiKey?: string, rulesBaseUrl?: string): void;
  clearCache?(): void;
  getAlarms(params: AlarmListParams): Promise<{ data?: Alarm[] | null; summary?: AlarmApiSummary | null }>;
  getAlarmTrend?(customerId: string, period: string, groupBy: string): Promise<AlarmTrendDataPoint[]>;
  batchAcknowledge(alarmIds: string[], userEmail: string): Promise<unknown>;
  batchSilence(alarmIds: string[], userEmail: string, duration: string): Promise<unknown>;
  batchEscalate(alarmIds: string[], userEmail: string): Promise<unknown>;
  batchClose(alarmIds: string[], userEmail: string, resolution?: string): Promise<unknown>;
}

/** The part of the alarms panel instance the view uses. */
export interface ShoppingAlarmsPanel {
  element?: HTMLElement | null;
  updateAlarms(alarms: Alarm[]): void;
  updateStats(stats: AlarmStats): void;
  updateTrendData?(data: AlarmTrendDataPoint[]): void;
  getAlarms?(): Alarm[];
  setLoading?(isLoading: boolean): void;
  setThemeMode?(mode: ShoppingAlarmsThemeMode): void;
  destroy?(): void;
}

export interface ShoppingAlarmsLogger {
  log?: (...args: unknown[]) => void;
  warn?: (...args: unknown[]) => void;
  error?: (...args: unknown[]) => void;
}

export interface ShoppingAlarmsViewParams {
  container: HTMLElement;
  themeMode?: ShoppingAlarmsThemeMode;
  /** Alarm data source. Default: the library `AlarmService` singleton. */
  alarmService?: ShoppingAlarmsService;
  /** Panel factory. Default: `createAlarmsNotificationsPanelComponent`. */
  createPanel?: (params: AlarmsNotificationsPanelParams) => ShoppingAlarmsPanel;
  /** GCDR customer id the alarms are scoped to (read on every fetch). */
  getCustomerId: () => string | null | undefined;
  /** Dashboard period — only applied to the CLOSED (history) query. */
  getPeriod?: () => { startISO?: string | null; endISO?: string | null } | null | undefined;
  getUserEmail?: () => string | null | undefined;
  /** Lookups tried in order to turn an opaque `source` into a device name. */
  getDeviceNameMaps?: () => Array<AlarmSourceNameLookup | null | undefined>;
  /** Alarms already known to the dashboard (their `deviceId → deviceName` is the last lookup). */
  getKnownAlarms?: () => Array<{ deviceId?: string; deviceName?: string }> | null | undefined;
  /** Keep only alarms of devices the dashboard shows. Default: no filter. */
  filterAlarms?: (alarms: Alarm[]) => Alarm[];
  /** Re-fetch the device-keyed alarm orchestrator (card badges, header bell). */
  refreshOrchestrator?: () => Promise<unknown> | unknown;
  openAlarmDetails?: (alarm: Alarm, themeMode: ShoppingAlarmsThemeMode) => void;
  /** Alarm-rules map button. The button is hidden when no handler is given. */
  onOpenRulesMap?: (ctx: { themeMode: ShoppingAlarmsThemeMode }) => void;

  /** When given, the service is configured on mount (same call the v-5.2.0 widget makes). */
  alarmsApiBaseUrl?: string;
  alarmsApiKey?: string;
  gcdrApiBaseUrl?: string;
  /** AlarmService cache TTL (default 180). */
  cacheIntervalSeconds?: number;
  /** Auto-refresh interval; 0 disables (default 180). */
  refreshIntervalSeconds?: number;
  /** Page size of the list query (default 100). */
  maxAlarms?: number;
  showCustomerName?: boolean;
  defaultTab?: 'list' | 'dashboard';
  enableDebugMode?: boolean;
  /** Fetch on mount (default true). */
  autoLoad?: boolean;
  /** Subscribe to the dashboard's `myio:*` events (default true). */
  bindWindowEvents?: boolean;
  /** Event target for those subscriptions (default `window`). */
  eventTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  logger?: ShoppingAlarmsLogger;
}

export interface ShoppingAlarmsViewInstance {
  /** Resolves when the initial load finished (immediately when `autoLoad` is false). */
  ready: Promise<void>;
  /** Fetch the list for the current mode and update panel, stats, badge and trend. */
  refresh(): Promise<void>;
  setThemeMode(mode: ShoppingAlarmsThemeMode): void;
  getThemeMode(): ShoppingAlarmsThemeMode;
  /** true = closed-alarms history (CLOSED within the period). Triggers a debounced refresh. */
  setClosedMode(enabled: boolean): void;
  isClosedMode(): boolean;
  /** Explicit date range for the history query (overrides `getPeriod`). */
  setDateFilter(from: string | null | undefined, to: string | null | undefined): void;
  /** Render a list fetched elsewhere (e.g. the `myio:alarms-updated` payload). */
  applyAlarms(raw: Alarm[] | null | undefined, summary?: AlarmApiSummary | null): void;
  runBatchAction(
    action: ShoppingAlarmsBatchAction,
    alarmIds: string[],
    opts?: { until?: string; reason?: string }
  ): Promise<void>;
  getPanel(): ShoppingAlarmsPanel | null;
  destroy(): void;
}

const ACTIVE_STATES = ['OPEN', 'ACK', 'SNOOZED', 'ESCALATED'];
const CLOSED_STATES = ['CLOSED'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHORTCODE_RE = /^gcdr:[0-9a-f]{8}/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** An opaque `source` is a device id (UUID or `gcdr:` short code), not a readable name. */
function isOpaqueSource(source: string): boolean {
  return UUID_RE.test(source) || SHORTCODE_RE.test(source);
}

/**
 * Replace opaque `source` ids by device names and normalise the fields the panel reads.
 * A `source` that is already a readable name is never overridden (RFC-0179: the maps may carry
 * stale or cross-customer entries). Lists that come straight from the API list endpoint (the
 * `myio:alarms-updated` payload) lack the mapped fields; they are filled in here.
 */
export function enrichAlarmSources(
  alarms: Alarm[] | null | undefined,
  maps: Array<AlarmSourceNameLookup | null | undefined> = []
): Alarm[] {
  const lookups = maps.filter((m): m is AlarmSourceNameLookup => !!m && typeof m.get === 'function');
  return (Array.isArray(alarms) ? alarms : []).map((alarm) => {
    const a = alarm as Alarm & Record<string, any>;
    const src = String(a.source || a.deviceId || '');
    let name: string | null = null;
    if (isOpaqueSource(src)) {
      for (const m of lookups) {
        const hit = m.get(src);
        if (hit) {
          name = String(hit);
          break;
        }
      }
      if (!name && a.deviceName) name = String(a.deviceName);
    }
    return {
      ...a,
      source: name || src,
      customerName: a.customerName ?? '',
      description: a.description ?? '',
      tags: a.tags ?? {
        ...(a.alarmType ? { alarmType: String(a.alarmType) } : {}),
        ...(a.deviceType ? { deviceType: String(a.deviceType) } : {}),
      },
      occurrenceCount: a.occurrenceCount ?? a.dispatchCount ?? 1,
      firstOccurrence: a.firstOccurrence || a.raisedAt || '',
      lastOccurrence: a.lastOccurrence || a.lastUpdatedAt || a.raisedAt || '',
    } as Alarm;
  });
}

/**
 * Panel statistics. The API summary is preferred for totals / distributions; without it they are
 * counted from the list. `last24Hours` is always counted from the list.
 */
export function buildAlarmStats(
  alarms: Alarm[] | null | undefined,
  apiSummary?: AlarmApiSummary | null,
  now: number = Date.now()
): AlarmStats {
  const list = Array.isArray(alarms) ? alarms : [];
  const byState = { OPEN: 0, ACK: 0, SNOOZED: 0, ESCALATED: 0, CLOSED: 0 };
  const bySeverity = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 };
  for (const a of list) {
    if (a.state in byState) byState[a.state]++;
    if (a.severity in bySeverity) bySeverity[a.severity]++;
  }
  const since = now - DAY_MS;
  const summary = apiSummary || null;
  return {
    total: summary?.total ?? list.length,
    bySeverity: { ...bySeverity, ...(summary?.bySeverity || {}) } as AlarmStats['bySeverity'],
    byState: { ...byState, ...(summary?.byState || {}) } as AlarmStats['byState'],
    openCritical: summary?.bySeverity?.CRITICAL ?? bySeverity.CRITICAL,
    openHigh: summary?.bySeverity?.HIGH ?? bySeverity.HIGH,
    last24Hours: list.filter(
      (a) => new Date(a.firstOccurrence || a.lastOccurrence || 0).getTime() >= since
    ).length,
  };
}

function renderError(container: HTMLElement, message: string): void {
  const box = document.createElement('div');
  box.className = 'myio-shopping-alarms-error';
  box.style.cssText =
    'display:flex;align-items:center;justify-content:center;min-height:160px;padding:20px;' +
    "color:#94a3b8;font:13px 'Nunito',sans-serif;text-align:center";
  box.textContent = message;
  container.appendChild(box);
}

export function createShoppingAlarmsView(params: ShoppingAlarmsViewParams): ShoppingAlarmsViewInstance {
  const { container } = params;
  if (!container || !(container instanceof HTMLElement)) {
    throw new Error('[ShoppingAlarmsView] container inválido.');
  }
  const log = params.logger || {};
  const service: ShoppingAlarmsService = params.alarmService || (AlarmService as unknown as ShoppingAlarmsService);
  const createPanel =
    params.createPanel || ((p: AlarmsNotificationsPanelParams) => createAlarmsNotificationsPanelComponent(p));
  const target = params.eventTarget || (typeof window !== 'undefined' ? window : null);
  const maxAlarms = params.maxAlarms ?? 100;
  const refreshSeconds = params.refreshIntervalSeconds ?? 180;

  let themeMode: ShoppingAlarmsThemeMode = params.themeMode === 'dark' ? 'dark' : 'light';
  let closedMode = false;
  let dateFilter: { from: string | null; to: string | null } = { from: null, to: null };
  let lastRaw: Alarm[] | null = null;
  let lastSummary: AlarmApiSummary | null = null;
  let refreshing = false;
  let refreshQueued = false;
  // True while OUR orchestrator refresh runs: its `myio:alarms-updated` echo carries the same
  // alarms in the raw API shape and must not replace the list just fetched.
  let orchestratorRefreshing = false;
  let destroyed = false;
  let refreshTimer: ReturnType<typeof setInterval> | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const unbinders: Array<() => void> = [];

  const userEmail = () => params.getUserEmail?.() || 'unknown';

  if (params.alarmsApiBaseUrl || params.alarmsApiKey) {
    service.configure?.(
      params.alarmsApiBaseUrl || '',
      (params.cacheIntervalSeconds ?? 180) * 1000,
      params.alarmsApiKey,
      params.gcdrApiBaseUrl
    );
  }

  // ── Panel ──────────────────────────────────────────────────────────────────
  container.setAttribute('data-theme', themeMode);
  let panel: ShoppingAlarmsPanel | null = null;
  try {
    panel = createPanel({
      container,
      themeMode,
      enableDebugMode: params.enableDebugMode ?? false,
      alarms: [],
      showCustomerName: params.showCustomerName ?? false,
      initialTab: params.defaultTab || 'list',
      alarmsApiBaseUrl: params.alarmsApiBaseUrl,
      alarmsApiKey: params.alarmsApiKey,
      gcdrApiBaseUrl: params.gcdrApiBaseUrl,
      onAlarmClick: (alarm) => params.openAlarmDetails?.(alarm, themeMode),
      onAcknowledge: (ids) => runBatchAction('acknowledge', ids),
      onEscalate: (ids) => runBatchAction('escalate', ids),
      onSnooze: (ids, until) => runBatchAction('snooze', ids, { until }),
      onClose: (ids, reason) => runBatchAction('close', ids, { reason }),
    });
  } catch (err) {
    log.error?.('[ShoppingAlarmsView] painel de alarmes não pôde ser criado:', err);
    renderError(container, 'Componente de alarmes não disponível.');
  }

  // Alarm-rules map button (rendered by the panel; the host owns the action).
  const rulesBtn = panel?.element?.querySelector?.('#btnAlarmBundleMap') as HTMLElement | null | undefined;
  if (rulesBtn && !rulesBtn.hasAttribute('data-bound')) {
    rulesBtn.setAttribute('data-bound', 'true');
    if (params.onOpenRulesMap) {
      const onClick = (e: Event) => {
        e.stopPropagation();
        params.onOpenRulesMap?.({ themeMode });
      };
      rulesBtn.addEventListener('click', onClick);
      unbinders.push(() => {
        rulesBtn.removeEventListener('click', onClick);
        rulesBtn.removeAttribute('data-bound');
      });
    } else {
      rulesBtn.style.display = 'none';
    }
  }

  // ── Rendering ──────────────────────────────────────────────────────────────
  function nameMaps(): AlarmSourceNameLookup[] {
    const maps = (params.getDeviceNameMaps?.() || []).filter(Boolean) as AlarmSourceNameLookup[];
    const known = new Map<string, string>();
    for (const a of params.getKnownAlarms?.() || []) {
      if (a?.deviceId && a?.deviceName) known.set(a.deviceId, a.deviceName);
    }
    if (known.size) maps.push(known);
    return maps;
  }

  function updateCountBadge(count: number): void {
    const badge = panel?.element?.querySelector?.('#alarmCountBadge') as HTMLElement | null | undefined;
    if (!badge) return;
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.style.display = 'inline-flex';
    badge.classList.toggle('is-zero', count === 0);
  }

  function render(): void {
    if (destroyed || !panel) return;
    const raw = lastRaw || [];
    const visible = params.filterAlarms ? params.filterAlarms(raw) || [] : raw;
    // The API summary counts every device of the customer: it only holds when nothing was filtered.
    const summary = visible.length === raw.length ? lastSummary : null;
    if (visible.length !== raw.length) {
      log.log?.('[ShoppingAlarmsView] ocultados', raw.length - visible.length, 'alarme(s) de devices fora do dashboard');
    }
    const alarms = enrichAlarmSources(visible, nameMaps());
    const stats = buildAlarmStats(alarms, summary);
    panel.updateAlarms(alarms);
    panel.updateStats(stats);
    let open = 0;
    for (const a of alarms) if (a.state === 'OPEN' || a.state === 'ESCALATED') open++;
    updateCountBadge(open);
  }

  function applyAlarms(raw: Alarm[] | null | undefined, summary?: AlarmApiSummary | null): void {
    lastRaw = Array.isArray(raw) ? raw : [];
    lastSummary = summary ?? null;
    render();
  }

  // ── Fetch ──────────────────────────────────────────────────────────────────
  function activeDates(): { from: string | null; to: string | null } {
    if (dateFilter.from && dateFilter.to) return dateFilter;
    const period = params.getPeriod?.();
    if (period?.startISO && period?.endISO) return { from: period.startISO, to: period.endISO };
    return { from: null, to: null };
  }

  function refreshOrchestrator(): void {
    if (!params.refreshOrchestrator) return;
    orchestratorRefreshing = true;
    Promise.resolve()
      .then(() => params.refreshOrchestrator?.())
      .catch(() => undefined)
      .then(() => {
        orchestratorRefreshing = false;
      });
  }

  async function refresh(): Promise<void> {
    if (destroyed) return;
    if (refreshing) {
      refreshQueued = true; // a batch action / toggle landed mid-fetch — run once more after it
      return;
    }
    const customerId = params.getCustomerId() || '';
    if (!customerId) {
      log.error?.('[ShoppingAlarmsView] refresh abortado: customerId vazio');
      return;
    }
    refreshing = true;
    panel?.setLoading?.(true);
    try {
      // The date filter only makes sense for history: active alarms show regardless of age.
      const closed = closedMode;
      const { from, to } = closed ? activeDates() : { from: null, to: null };
      const response = await service.getAlarms({
        state: closed ? CLOSED_STATES : ACTIVE_STATES,
        limit: maxAlarms,
        customerId,
        from: from || undefined,
        to: to || undefined,
      });
      if (destroyed) return;
      applyAlarms(response?.data ?? [], response?.summary ?? null);

      if (!closed) {
        refreshOrchestrator(); // keeps card badges / header bell in sync (fire-and-forget)
        service
          .getAlarmTrend?.(customerId, '7d', 'day')
          .then((trend) => {
            if (!destroyed && trend?.length) panel?.updateTrendData?.(trend);
          })
          .catch(() => undefined);
      }
    } catch (err) {
      log.error?.('[ShoppingAlarmsView] falha ao buscar alarmes:', err);
    } finally {
      refreshing = false;
      if (!destroyed) panel?.setLoading?.(false);
      if (refreshQueued && !destroyed) {
        refreshQueued = false;
        await refresh();
      }
    }
  }

  function debouncedRefresh(delayMs: number): void {
    if (destroyed) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void refresh();
    }, delayMs);
  }

  async function runBatchAction(
    action: ShoppingAlarmsBatchAction,
    alarmIds: string[],
    opts: { until?: string; reason?: string } = {}
  ): Promise<void> {
    const ids = Array.isArray(alarmIds) ? alarmIds : [];
    if (!ids.length) return;
    const email = userEmail();
    try {
      let result: any;
      if (action === 'acknowledge') result = await service.batchAcknowledge(ids, email);
      else if (action === 'snooze') result = await service.batchSilence(ids, email, opts.until || '4h');
      else if (action === 'escalate') result = await service.batchEscalate(ids, email);
      else if (action === 'close') result = await service.batchClose(ids, email, opts.reason);
      else {
        log.warn?.('[ShoppingAlarmsView] ação desconhecida:', action);
        return;
      }
      if (result?.failureCount > 0) {
        log.warn?.('[ShoppingAlarmsView] ação em lote com falhas:', action, result.failureCount, result.failed);
      }
      service.clearCache?.();
      await refresh(); // list + orchestrator (badges) from the server
    } catch (err) {
      log.error?.('[ShoppingAlarmsView] ação em lote falhou:', action, err);
    }
  }

  // ── Mode / theme ───────────────────────────────────────────────────────────
  function setThemeMode(mode: ShoppingAlarmsThemeMode): void {
    if (mode !== 'dark' && mode !== 'light') return;
    themeMode = mode;
    container.setAttribute('data-theme', mode);
    panel?.setThemeMode?.(mode);
  }

  function setClosedMode(enabled: boolean): void {
    closedMode = !!enabled;
    service.clearCache?.();
    debouncedRefresh(200);
  }

  function setDateFilter(from: string | null | undefined, to: string | null | undefined): void {
    dateFilter = { from: from || null, to: to || null };
    service.clearCache?.();
    debouncedRefresh(400);
  }

  // ── Dashboard events ───────────────────────────────────────────────────────
  if (params.bindWindowEvents !== false && target) {
    const on = (type: string, handler: (detail: any) => void) => {
      const listener = (ev: Event) => handler((ev as CustomEvent).detail || {});
      target.addEventListener(type, listener);
      unbinders.push(() => target.removeEventListener(type, listener));
    };
    on('myio:theme-changed', (d) => setThemeMode(d.theme));
    on('myio:theme-change', (d) => setThemeMode(d.mode));
    on('myio:alarm-filter-change', (d) => setDateFilter(d.from, d.to));
    on('myio:alarm-content-activated', () => debouncedRefresh(300));
    on('myio:closed-alarms-toggle', (d) => setClosedMode(!!d.enabled));
    // Fresh orchestrator data: render it, never fetch here (fetch → orchestrator → event loop).
    on('myio:alarms-updated', (d) => {
      if (closedMode || orchestratorRefreshing) return;
      if (Array.isArray(d.alarms)) applyAlarms(d.alarms, null);
    });
    // The dashboard (re)indexed its devices: re-filter the last list.
    on('myio:orchestrated-devices-updated', () => {
      if (lastRaw) render();
    });
    // The panel filters offline alarms itself; feed it the same list again to re-apply the rule.
    on('myio:offline-alarms-toggle', () => {
      const current = panel?.getAlarms?.();
      if (Array.isArray(current)) panel?.updateAlarms(current);
    });
  }

  if (refreshSeconds > 0) {
    refreshTimer = setInterval(() => void refresh(), refreshSeconds * 1000);
  }

  const ready = params.autoLoad === false ? Promise.resolve() : refresh();

  return {
    ready,
    refresh,
    setThemeMode,
    getThemeMode: () => themeMode,
    setClosedMode,
    isClosedMode: () => closedMode,
    setDateFilter,
    applyAlarms,
    runBatchAction,
    getPanel: () => panel,
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      if (refreshTimer) clearInterval(refreshTimer);
      if (debounceTimer) clearTimeout(debounceTimer);
      refreshTimer = null;
      debounceTimer = null;
      for (const off of unbinders.splice(0)) off();
      lastRaw = null;
      lastSummary = null;
      try {
        panel?.destroy?.();
      } catch (err) {
        log.warn?.('[ShoppingAlarmsView] destroy do painel falhou:', err);
      }
      panel = null;
      container.querySelector(':scope > .myio-shopping-alarms-error')?.remove();
    },
  };
}
