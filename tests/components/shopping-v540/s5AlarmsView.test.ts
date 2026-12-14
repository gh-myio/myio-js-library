/**
 * v-5.4.0 widget migration — slice S5 (alarm view: the v-5.2.0 ALARM widget as a component).
 * Plan: docs/plans/v540-widget-migration-plan.md
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createShoppingAlarmsView,
  enrichAlarmSources,
  buildAlarmStats,
} from '../../../src/components/shopping-alarms';
import {
  isFeatureVisible,
  parseRestrictView,
  fetchUserFeatureVisibility,
} from '../../../src/utils/featureVisibility';
import { loadController, type Harness } from './harness';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';

const alarm = (id: string, over: Record<string, unknown> = {}): any => ({
  id,
  customerId: 'gcdr-customer-1',
  customerName: '',
  source: 'Loja 101',
  severity: 'HIGH',
  state: 'OPEN',
  title: `Alarme ${id}`,
  description: '',
  tags: {},
  firstOccurrence: '2026-12-10T10:00:00.000Z',
  lastOccurrence: '2026-12-10T11:00:00.000Z',
  occurrenceCount: 1,
  ...over,
});

function fakeService(list: any[] = [], summary: any = null) {
  return {
    configure: vi.fn(),
    clearCache: vi.fn(),
    getAlarms: vi.fn(async () => ({ data: list, summary })),
    getAlarmTrend: vi.fn(async () => [{ label: 'd1', timestamp: 1, total: 2 }]),
    batchAcknowledge: vi.fn(async () => ({ successCount: 1, failureCount: 0 })),
    batchSilence: vi.fn(async () => ({ successCount: 1, failureCount: 0 })),
    batchEscalate: vi.fn(async () => ({ successCount: 1, failureCount: 0 })),
    batchClose: vi.fn(async () => ({ successCount: 1, failureCount: 0 })),
  };
}

function fakePanelFactory() {
  const state: { panel: any; params: any } = { panel: null, params: null };
  const createPanel = vi.fn((params: any) => {
    const element = document.createElement('div');
    element.innerHTML =
      '<button id="btnAlarmBundleMap"></button><span id="alarmCountBadge" style="display:none">0</span>';
    params.container.appendChild(element);
    state.params = params;
    state.panel = {
      element,
      alarms: [] as any[],
      updateAlarms: vi.fn((a: any[]) => (state.panel.alarms = a)),
      updateStats: vi.fn(),
      updateTrendData: vi.fn(),
      getAlarms: vi.fn(() => state.panel.alarms),
      setLoading: vi.fn(),
      setThemeMode: vi.fn(),
      destroy: vi.fn(),
    };
    return state.panel;
  });
  return { createPanel, state };
}

function mount(over: Record<string, unknown> = {}, list: any[] = [], summary: any = null) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const service = fakeService(list, summary);
  const { createPanel, state } = fakePanelFactory();
  const refreshOrchestrator = vi.fn(async () => undefined);
  const view = createShoppingAlarmsView({
    container,
    themeMode: 'light',
    alarmService: service,
    createPanel,
    getCustomerId: () => 'gcdr-customer-1',
    getPeriod: () => ({ startISO: '2026-12-01T00:00:00.000Z', endISO: '2026-12-31T23:59:59.000Z' }),
    getUserEmail: () => 'ops@cliente.com',
    refreshOrchestrator,
    refreshIntervalSeconds: 0,
    ...over,
  } as any);
  return { container, service, createPanel, state, refreshOrchestrator, view };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('S5 — enrichAlarmSources', () => {
  const maps = [new Map([[UUID_1, 'Chiller 1']]), null, new Map([['gcdr:abcdef12', 'Bomba 2']])];

  it('replaces only opaque ids (UUID / gcdr: short code)', () => {
    const out = enrichAlarmSources(
      [
        alarm('a1', { source: UUID_1 }),
        alarm('a2', { source: 'gcdr:abcdef12' }),
        alarm('a3', { source: 'Loja 101' }),
        alarm('a4', { source: UUID_2 }),
      ],
      maps
    );
    expect(out.map((a) => a.source)).toEqual(['Chiller 1', 'Bomba 2', 'Loja 101', UUID_2]);
  });

  it('never overrides a readable source, even when a map has that key', () => {
    const out = enrichAlarmSources([alarm('a1', { source: 'Loja 101' })], [new Map([['Loja 101', 'Outro nome']])]);
    expect(out[0].source).toBe('Loja 101');
  });

  it('normalises alarms in the raw list-endpoint shape', () => {
    const raw: any = {
      id: 'r1',
      deviceId: UUID_2,
      deviceName: 'Hidrômetro Loja 7',
      alarmType: 'threshold',
      severity: 'LOW',
      state: 'ACK',
      title: 'Consumo alto',
      raisedAt: '2026-12-09T08:00:00.000Z',
      lastUpdatedAt: '2026-12-09T09:00:00.000Z',
      dispatchCount: 4,
    };
    const [out] = enrichAlarmSources([raw], []);
    expect(out.source).toBe('Hidrômetro Loja 7'); // no source → device id → its own deviceName
    expect(out.firstOccurrence).toBe('2026-12-09T08:00:00.000Z');
    expect(out.lastOccurrence).toBe('2026-12-09T09:00:00.000Z');
    expect(out.occurrenceCount).toBe(4);
    expect(out.tags).toEqual({ alarmType: 'threshold' });
    expect(out.customerName).toBe('');
  });

  it('tolerates null / empty input', () => {
    expect(enrichAlarmSources(null)).toEqual([]);
    expect(enrichAlarmSources(undefined, [])).toEqual([]);
  });
});

describe('S5 — buildAlarmStats', () => {
  const NOW = Date.parse('2026-12-10T12:00:00.000Z');
  const list = [
    alarm('a1', { severity: 'CRITICAL', state: 'OPEN' }),
    alarm('a2', { severity: 'HIGH', state: 'ESCALATED' }),
    alarm('a3', { severity: 'LOW', state: 'ACK', firstOccurrence: '2026-12-01T00:00:00.000Z' }),
  ];

  it('counts from the list when there is no API summary', () => {
    const s = buildAlarmStats(list, null, NOW);
    expect(s.total).toBe(3);
    expect(s.byState).toEqual({ OPEN: 1, ACK: 1, SNOOZED: 0, ESCALATED: 1, CLOSED: 0 });
    expect(s.bySeverity).toEqual({ CRITICAL: 1, HIGH: 1, MEDIUM: 0, LOW: 1, INFO: 0 });
    expect(s.openCritical).toBe(1);
    expect(s.openHigh).toBe(1);
    expect(s.last24Hours).toBe(2);
  });

  it('prefers the API summary and stays fully shaped', () => {
    const s = buildAlarmStats(list, { total: 40, byState: { OPEN: 30 }, bySeverity: { CRITICAL: 7 } }, NOW);
    expect(s.total).toBe(40);
    expect(s.byState.OPEN).toBe(30);
    expect(s.byState.CLOSED).toBe(0);
    expect(s.openCritical).toBe(7);
    expect(s.openHigh).toBe(1); // summary has no HIGH → local count
    expect(s.last24Hours).toBe(2);
  });
});

describe('S5 — createShoppingAlarmsView', () => {
  let m: ReturnType<typeof mount> | null = null;
  afterEach(() => {
    m?.view.destroy();
    m?.container.remove();
    m = null;
    vi.useRealTimers();
  });

  it('configures the service and mounts the panel with the injected params', async () => {
    m = mount({
      alarmsApiBaseUrl: 'https://alarms.test/api/v1',
      alarmsApiKey: 'test-alarms-key',
      gcdrApiBaseUrl: 'https://gcdr.test/api/v1',
      cacheIntervalSeconds: 60,
    });
    await m.view.ready;
    expect(m.service.configure).toHaveBeenCalledWith(
      'https://alarms.test/api/v1',
      60000,
      'test-alarms-key',
      'https://gcdr.test/api/v1'
    );
    expect(m.createPanel).toHaveBeenCalledTimes(1);
    expect(m.state.params).toMatchObject({ themeMode: 'light', showCustomerName: false, initialTab: 'list' });
    expect(m.state.params.container).toBe(m.container);
  });

  it('active fetch: four active states, no date filter; then orchestrator refresh + trend', async () => {
    m = mount({}, [alarm('a1')]);
    await m.view.ready;
    await tick();
    expect(m.service.getAlarms).toHaveBeenCalledTimes(1);
    expect(m.service.getAlarms.mock.calls[0][0]).toEqual({
      state: ['OPEN', 'ACK', 'SNOOZED', 'ESCALATED'],
      limit: 100,
      customerId: 'gcdr-customer-1',
      from: undefined,
      to: undefined,
    });
    expect(m.refreshOrchestrator).toHaveBeenCalledTimes(1);
    expect(m.service.getAlarmTrend).toHaveBeenCalledWith('gcdr-customer-1', '7d', 'day');
    expect(m.state.panel.updateTrendData).toHaveBeenCalledWith([{ label: 'd1', timestamp: 1, total: 2 }]);
    expect(m.state.panel.setLoading.mock.calls.map((c: any[]) => c[0])).toEqual([true, false]);
  });

  it('closed fetch: CLOSED within the period, no orchestrator refresh / trend', async () => {
    m = mount({ autoLoad: false, maxAlarms: 25 });
    vi.useFakeTimers();
    m.view.setClosedMode(true);
    expect(m.service.clearCache).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(250);
    vi.useRealTimers();
    await tick();
    expect(m.service.getAlarms.mock.calls[0][0]).toEqual({
      state: ['CLOSED'],
      limit: 25,
      customerId: 'gcdr-customer-1',
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-31T23:59:59.000Z',
    });
    expect(m.refreshOrchestrator).not.toHaveBeenCalled();
    expect(m.service.getAlarmTrend).not.toHaveBeenCalled();
  });

  it('an explicit date filter overrides the period on the closed query', async () => {
    m = mount({ autoLoad: false, bindWindowEvents: true });
    vi.useFakeTimers();
    window.dispatchEvent(new CustomEvent('myio:closed-alarms-toggle', { detail: { enabled: true } }));
    window.dispatchEvent(
      new CustomEvent('myio:alarm-filter-change', { detail: { from: '2026-11-01', to: '2026-11-30' } })
    );
    await vi.advanceTimersByTimeAsync(500);
    vi.useRealTimers();
    await tick();
    expect(m.view.isClosedMode()).toBe(true);
    expect(m.service.getAlarms).toHaveBeenCalledTimes(1); // both events collapse into one fetch
    expect(m.service.getAlarms.mock.calls[0][0]).toMatchObject({ state: ['CLOSED'], from: '2026-11-01', to: '2026-11-30' });
  });

  it('aborts the fetch when there is no customer id', async () => {
    const error = vi.fn();
    m = mount({ getCustomerId: () => '', logger: { error } });
    await m.view.ready;
    expect(m.service.getAlarms).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
  });

  it('enriches opaque sources from the maps and from the known alarms', async () => {
    m = mount(
      {
        getDeviceNameMaps: () => [new Map([[UUID_1, 'Chiller 1']])],
        getKnownAlarms: () => [{ deviceId: UUID_2, deviceName: 'Bomba 2' }],
      },
      [alarm('a1', { source: UUID_1 }), alarm('a2', { source: UUID_2 }), alarm('a3', { source: 'Loja 101' })]
    );
    await m.view.ready;
    expect(m.state.panel.alarms.map((a: any) => a.source)).toEqual(['Chiller 1', 'Bomba 2', 'Loja 101']);
  });

  it('uses the API summary only when the device filter removed nothing', async () => {
    const summary = { total: 50, byState: { OPEN: 50 }, bySeverity: { CRITICAL: 9 } };
    const list = [alarm('a1', { severity: 'CRITICAL' }), alarm('a2'), alarm('a3', { state: 'ESCALATED' })];

    m = mount({}, list, summary);
    await m.view.ready;
    expect(m.state.panel.updateStats.mock.calls[0][0]).toMatchObject({ total: 50, openCritical: 9 });
    m.view.destroy();
    m.container.remove();

    m = mount({ filterAlarms: (a: any[]) => a.filter((x) => x.id !== 'a2') }, list, summary);
    await m.view.ready;
    expect(m.state.panel.alarms.map((a: any) => a.id)).toEqual(['a1', 'a3']);
    const stats = m.state.panel.updateStats.mock.calls[0][0];
    expect(stats.total).toBe(2);
    expect(stats.openCritical).toBe(1);
    expect(stats.byState).toMatchObject({ OPEN: 1, ESCALATED: 1 });
    // open + escalated badge
    const badge = m.state.panel.element.querySelector('#alarmCountBadge') as HTMLElement;
    expect(badge.textContent).toBe('2');
    expect(badge.style.display).toBe('inline-flex');
  });

  it('batch actions call the service, clear the cache, then refresh', async () => {
    m = mount({}, [alarm('a1')]);
    await m.view.ready;
    await tick();
    const order: string[] = [];
    m.service.batchAcknowledge.mockImplementation(async () => (order.push('ack'), { failureCount: 0 }));
    m.service.clearCache.mockImplementation(() => order.push('clear'));
    m.service.getAlarms.mockImplementation(async () => (order.push('fetch'), { data: [], summary: null }));

    await m.state.params.onAcknowledge(['a1', 'a2']);
    await tick();
    expect(m.service.batchAcknowledge).toHaveBeenCalledWith(['a1', 'a2'], 'ops@cliente.com');
    expect(order).toEqual(['ack', 'clear', 'fetch']);
    expect(m.refreshOrchestrator).toHaveBeenCalledTimes(2); // mount + after the action
    expect(m.state.panel.alarms).toEqual([]);

    await m.state.params.onEscalate(['a1']);
    expect(m.service.batchEscalate).toHaveBeenCalledWith(['a1'], 'ops@cliente.com');
    await m.state.params.onSnooze(['a1'], '8h');
    expect(m.service.batchSilence).toHaveBeenCalledWith(['a1'], 'ops@cliente.com', '8h');
    await m.state.params.onSnooze(['a1'], '');
    expect(m.service.batchSilence).toHaveBeenLastCalledWith(['a1'], 'ops@cliente.com', '4h');
    await m.state.params.onClose(['a1'], 'resolvido');
    expect(m.service.batchClose).toHaveBeenCalledWith(['a1'], 'ops@cliente.com', 'resolvido');
    expect(m.service.getAlarms).toHaveBeenCalledTimes(6); // mount + 5 actions (ack, escalate, snooze ×2, close)
  });

  it('a failed batch action does not refresh and does not throw', async () => {
    const error = vi.fn();
    m = mount({ logger: { error } }, [alarm('a1')]);
    await m.view.ready;
    m.service.batchClose.mockRejectedValueOnce(new Error('boom'));
    await expect(m.state.params.onClose(['a1'], 'x')).resolves.toBeUndefined();
    expect(m.service.getAlarms).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalled();
  });

  it('myio:alarms-updated renders the payload without fetching; ignored in closed mode', async () => {
    m = mount({ autoLoad: false, getDeviceNameMaps: () => [new Map([[UUID_1, 'Chiller 1']])] });
    window.dispatchEvent(
      new CustomEvent('myio:alarms-updated', {
        detail: { alarms: [{ id: 'r1', deviceId: UUID_1, source: UUID_1, state: 'OPEN', severity: 'HIGH' }] },
      })
    );
    expect(m.service.getAlarms).not.toHaveBeenCalled();
    expect(m.state.panel.alarms.map((a: any) => a.source)).toEqual(['Chiller 1']);

    vi.useFakeTimers();
    m.view.setClosedMode(true);
    window.dispatchEvent(new CustomEvent('myio:alarms-updated', { detail: { alarms: [] } }));
    expect(m.state.panel.alarms).toHaveLength(1);
  });

  it("ignores the echo of its own orchestrator refresh (keeps the list it just fetched)", async () => {
    let view: any = null;
    const refreshOrchestrator = vi.fn(async () => {
      window.dispatchEvent(new CustomEvent('myio:alarms-updated', { detail: { alarms: [] } }));
    });
    m = mount({ refreshOrchestrator }, [alarm('a1')]);
    view = m.view;
    await view.ready;
    await tick();
    expect(refreshOrchestrator).toHaveBeenCalledTimes(1);
    expect(m.state.panel.alarms.map((a: any) => a.id)).toEqual(['a1']);
    // a later, external update is applied
    window.dispatchEvent(new CustomEvent('myio:alarms-updated', { detail: { alarms: [] } }));
    expect(m.state.panel.alarms).toEqual([]);
  });

  it('re-filters the last list on myio:orchestrated-devices-updated', async () => {
    let known = new Set(['a1', 'a2']);
    m = mount({ filterAlarms: (a: any[]) => a.filter((x) => known.has(x.id)) }, [alarm('a1'), alarm('a2')]);
    await m.view.ready;
    expect(m.state.panel.alarms).toHaveLength(2);
    known = new Set(['a2']);
    window.dispatchEvent(new CustomEvent('myio:orchestrated-devices-updated'));
    expect(m.state.panel.alarms.map((a: any) => a.id)).toEqual(['a2']);
  });

  it('theme reaches the panel (method and both dashboard events)', async () => {
    m = mount({ autoLoad: false });
    m.view.setThemeMode('dark');
    expect(m.state.panel.setThemeMode).toHaveBeenLastCalledWith('dark');
    expect(m.container.getAttribute('data-theme')).toBe('dark');
    window.dispatchEvent(new CustomEvent('myio:theme-changed', { detail: { theme: 'light' } }));
    expect(m.view.getThemeMode()).toBe('light');
    window.dispatchEvent(new CustomEvent('myio:theme-change', { detail: { mode: 'dark' } }));
    expect(m.state.panel.setThemeMode).toHaveBeenLastCalledWith('dark');
    window.dispatchEvent(new CustomEvent('myio:theme-changed', { detail: { theme: 'neon' } }));
    expect(m.view.getThemeMode()).toBe('dark');
  });

  it('rules-map button: bound once with the current theme; hidden without a handler', async () => {
    const onOpenRulesMap = vi.fn();
    m = mount({ autoLoad: false, onOpenRulesMap, themeMode: 'dark' });
    const btn = m.state.panel.element.querySelector('#btnAlarmBundleMap') as HTMLElement;
    btn.click();
    expect(onOpenRulesMap).toHaveBeenCalledWith({ themeMode: 'dark' });
    expect(btn.getAttribute('data-bound')).toBe('true');
    m.view.destroy();
    m.container.remove();

    m = mount({ autoLoad: false });
    expect((m.state.panel.element.querySelector('#btnAlarmBundleMap') as HTMLElement).style.display).toBe('none');
  });

  it('alarm click opens the details with the current theme', async () => {
    const openAlarmDetails = vi.fn();
    m = mount({ autoLoad: false, openAlarmDetails });
    m.view.setThemeMode('dark');
    const a = alarm('a1');
    m.state.params.onAlarmClick(a);
    expect(openAlarmDetails).toHaveBeenCalledWith(a, 'dark');
  });

  it('auto-refresh runs on the interval and destroy() clears every timer and listener', async () => {
    vi.useFakeTimers();
    m = mount({ refreshIntervalSeconds: 60 });
    await vi.advanceTimersByTimeAsync(0);
    expect(m.service.getAlarms).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(m.service.getAlarms).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new CustomEvent('myio:alarm-content-activated')); // pending debounce
    m.view.destroy();
    expect(m.state.panel.destroy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    await vi.advanceTimersByTimeAsync(300_000);
    window.dispatchEvent(new CustomEvent('myio:alarm-content-activated'));
    window.dispatchEvent(new CustomEvent('myio:alarms-updated', { detail: { alarms: [alarm('zz')] } }));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(m.service.getAlarms).toHaveBeenCalledTimes(2);
    expect(m.state.panel.updateAlarms).toHaveBeenCalledTimes(2);
    expect(m.view.getPanel()).toBeNull();
  });

  it('a panel factory that throws leaves an error message instead of breaking the host', () => {
    const container = document.createElement('div');
    const error = vi.fn();
    const view = createShoppingAlarmsView({
      container,
      createPanel: () => {
        throw new Error('no panel');
      },
      alarmService: fakeService() as any,
      getCustomerId: () => '',
      refreshIntervalSeconds: 0,
      logger: { error },
    });
    expect(container.textContent).toContain('Componente de alarmes não disponível.');
    expect(view.getPanel()).toBeNull();
    view.destroy();
    expect(container.textContent).toBe('');
  });
});

describe('S5 — feature visibility (restrict_view)', () => {
  it('fails open and only an explicit false restricts', () => {
    expect(isFeatureVisible(null, ['menu', 'alarms'])).toBe(true);
    expect(isFeatureVisible({}, ['menu', 'alarms'])).toBe(true);
    expect(isFeatureVisible({ menu: { alarms: false } }, ['menu', 'alarms'])).toBe(false);
    expect(isFeatureVisible({ menu: { alarms: { enabled: false } } }, ['menu', 'alarms'])).toBe(false);
    expect(isFeatureVisible({ menu: { alarms: { enabled: true } } }, ['menu', 'alarms'])).toBe(true);
    expect(isFeatureVisible({ menu: false }, ['menu', 'alarms'])).toBe(false);
    expect(isFeatureVisible({ menu: { reports: false } }, ['menu', 'alarms'])).toBe(true);
  });

  it('parseRestrictView accepts objects and JSON strings; malformed → null', () => {
    expect(parseRestrictView('{"menu":{"alarms":false}}')).toEqual({ menu: { alarms: false } });
    expect(parseRestrictView({ a: 1 })).toEqual({ a: 1 });
    expect(parseRestrictView('{oops')).toBeNull();
    expect(parseRestrictView(null)).toBeNull();
    expect(parseRestrictView([1])).toBeNull();
  });

  it('fetchUserFeatureVisibility reads the USER SERVER_SCOPE and never throws', async () => {
    const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
    const fetchImpl = vi.fn(async (url: string) =>
      url.endsWith('/api/auth/user')
        ? ok({ id: { id: 'u-1' } })
        : ok([{ key: 'restrict_view', value: '{"menu":{"alarms":false}}' }])
    );
    const tree = await fetchUserFeatureVisibility({ tbBaseUrl: 'https://tb.test/', jwtToken: 'test-jwt', fetchImpl: fetchImpl as any });
    expect(tree).toEqual({ menu: { alarms: false } });
    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual([
      'https://tb.test/api/auth/user',
      'https://tb.test/api/plugins/telemetry/USER/u-1/values/attributes/SERVER_SCOPE',
    ]);

    const withId = vi.fn(async () => ok([]));
    expect(await fetchUserFeatureVisibility({ tbBaseUrl: 'https://tb.test', jwtToken: 'j', userId: 'u-2', fetchImpl: withId as any })).toBeNull();
    expect(withId).toHaveBeenCalledTimes(1);

    const boom = vi.fn(async () => {
      throw new Error('network');
    });
    expect(await fetchUserFeatureVisibility({ tbBaseUrl: 'https://tb.test', jwtToken: 'j', userId: 'u', fetchImpl: boom as any })).toBeNull();
    expect(await fetchUserFeatureVisibility({ tbBaseUrl: '', jwtToken: 'j', fetchImpl: boom as any })).toBeNull();
  });
});

describe('S5 — v-5.4.0 controller wiring', () => {
  let h: Harness;
  beforeEach(() => {
    document.body.innerHTML = '';
  });
  afterEach(() => h?.dispose());

  const alarmTab = () => h.instances.menu.params.configTemplate.tabs.find((t: any) => t.domain === 'alarm');
  const alarmState = () => document.querySelector('[data-content-state="alarm_content"]') as HTMLElement;

  it('adds the alarm tab after the tree tabs and mounts the view only when it is activated', async () => {
    h = loadController();
    await h.self.onInit();
    await h.flush(20);

    const tabs = h.instances.menu.params.configTemplate.tabs;
    expect(tabs[tabs.length - 1]).toMatchObject({ id: 'tab-alarm', domain: 'alarm', label: 'Alarmes', enabled: true });
    expect(h.lib.createAlarmsNotificationsPanelComponent).not.toHaveBeenCalled();
    expect(h.instances.alarmService.getAlarms).not.toHaveBeenCalled();
    expect(alarmState().style.display).toBe('none');

    h.instances.menu.params.onTabChange('alarm');
    await h.flush(5);
    expect(alarmState().style.display).toBe('grid');
    expect(h.lib.createAlarmsNotificationsPanelComponent).toHaveBeenCalledTimes(1);
    expect(h.instances.alarmPanel.params.container.id).toBe('alarmContentContainer');
    expect(h.instances.alarmPanel.params.themeMode).toBe('light');
    expect(h.instances.alarmService.configure).toHaveBeenCalledWith(
      'https://alarms.test/api/v1',
      180000,
      'test-alarms-key',
      'https://gcdr.test/api/v1'
    );
    expect(h.instances.alarmService.getAlarms).toHaveBeenCalledTimes(1);
    expect(h.instances.alarmService.getAlarms.mock.calls[0][0]).toMatchObject({
      customerId: 'gcdr-customer-1',
      state: ['OPEN', 'ACK', 'SNOOZED', 'ESCALATED'],
    });
    expect(h.events.filter((e) => e.type === 'myio:alarm-content-activated')).toHaveLength(1);
    expect(h.events.filter((e) => e.type === 'myio:dashboard-state').pop()?.detail).toEqual({ tab: 'alarm' });

    // back to a tree domain and to alarms again: same view, no second mount
    const first = h.instances.menu.params.configTemplate.tabs[0].domain;
    h.instances.menu.params.onTabChange(first);
    expect(alarmState().style.display).toBe('none');
    h.instances.menu.params.onTabChange('alarm');
    expect(h.lib.createAlarmsNotificationsPanelComponent).toHaveBeenCalledTimes(1);

    const panel = h.instances.alarmPanel;
    h.self.onDestroy();
    expect(panel.destroy).toHaveBeenCalledTimes(1);
  });

  it('the view filters to the dashboard devices and names opaque sources from the GCDR devices', async () => {
    h = loadController();
    h.instances.alarmService.getAlarms.mockResolvedValue({
      data: [
        alarm('a1', { deviceId: 'g-1', source: 'Loja 101' }),
        alarm('a2', { deviceId: 'g-404', source: 'Device de outro dashboard' }),
      ],
      summary: { total: 2, byState: { OPEN: 2 }, bySeverity: { HIGH: 2 } },
    });
    await h.self.onInit();
    await h.flush(20);
    h.instances.menu.params.onTabChange('alarm');
    await h.flush(5);
    expect(h.instances.alarmPanel.alarms.map((a: any) => a.id)).toEqual(['a1']);
    expect(h.instances.alarmPanel.updateStats.mock.calls.pop()[0].total).toBe(1); // summary dropped
  });

  it('restrict_view menu.alarms=false hides the tab (and nothing mounts)', async () => {
    h = loadController({ userScope: { restrict_view: JSON.stringify({ menu: { alarms: false } }) } });
    await h.self.onInit();
    await h.flush(20);
    expect((window as any).MyIOUtils.featureVisibility).toEqual({ menu: { alarms: false } });
    expect((window as any).MyIOUtils.isFeatureVisible(['menu', 'alarms'])).toBe(false);
    expect(alarmTab()).toBeUndefined();
    expect(h.instances.menu.params.configTemplate.tabs.length).toBeGreaterThan(0);
    expect(h.lib.createAlarmsNotificationsPanelComponent).not.toHaveBeenCalled();
  });

  it('a restrict_view that does not mention alarms keeps the tab (fail-open)', async () => {
    h = loadController({ userScope: { restrict_view: { menu: { reports: false } } } });
    await h.self.onInit();
    await h.flush(20);
    expect(alarmTab()).toBeTruthy();
  });

  it('alarms key falls back to the customer gcdrApiKey when the setting is empty', async () => {
    h = loadController({ settings: { alarmsApiKey: '' }, alarms: [{ id: 'a1', deviceId: 'g-1', title: 'X' }] });
    await h.self.onInit();
    await h.flush(20);

    expect((window as any).MyIOOrchestrator.alarmsApiKey).toBe('test-gcdr-key');
    const prefetch = h.fetchMock.mock.calls.find((c) => String(c[0]).includes('/alarms?'));
    expect((prefetch?.[1] as any).headers['X-API-Key']).toBe('test-gcdr-key');
    expect(h.instances.header.params.configTemplate.showAlarmButton).toBe(true);
    expect(alarmTab()).toBeTruthy();
    expect(h.toast.error).not.toHaveBeenCalledWith(expect.stringContaining('alarmsApiKey'));

    h.instances.menu.params.onTabChange('alarm');
    await h.flush(5);
    expect(h.instances.alarmService.configure.mock.calls[0][2]).toBe('test-gcdr-key');
  });

  it('the setting wins over the customer key', async () => {
    h = loadController();
    await h.self.onInit();
    await h.flush(20);
    expect((window as any).MyIOOrchestrator.alarmsApiKey).toBe('test-alarms-key');
  });

  it('no key at all: toast, no bell, no tab, no prefetch', async () => {
    h = loadController({ settings: { alarmsApiKey: '' }, serverScope: { gcdrApiKey: '' } });
    await h.self.onInit();
    await h.flush(20);
    expect(h.toast.error).toHaveBeenCalledWith(expect.stringContaining('Chave da API de alarmes ausente'));
    expect(h.instances.header?.params.configTemplate.showAlarmButton ?? false).toBe(false);
    expect(h.instances.menu ? alarmTab() : undefined).toBeUndefined();
    expect(h.fetchMock.mock.calls.some((c) => String(c[0]).includes('/alarms?'))).toBe(false);
  });
});
