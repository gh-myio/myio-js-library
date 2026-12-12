/**
 * v-5.4.0 widget migration — slice S1 (AlarmServiceOrchestrator in the library).
 * Plan: docs/plans/v540-widget-migration-plan.md
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  countVisibleAlarms,
  createAlarmServiceOrchestrator,
  diffAlarms,
  filterAlarmsToDevices,
  isOfflineAlarm,
  selectVisibleAlarms,
} from '../../../src/services/alarm';
import { createTelemetryGridShoppingComponent } from '../../../src/components/telemetry-grid-shopping';
import { loadController, type Harness } from './harness';

const A = (id: string, deviceId: string | undefined, extra: Record<string, unknown> = {}) => ({
  id,
  deviceId,
  title: `Alarme ${id}`,
  severity: 'HIGH',
  state: 'OPEN',
  ...extra,
});

describe('S1 — createAlarmServiceOrchestrator', () => {
  const alarms = [
    A('a1', 'g-1', { alarmType: 'overconsumption' }),
    A('a2', 'g-1', { alarmType: 'overconsumption' }),
    A('a3', 'g-1', { alarmType: 'temperature' }),
    A('a4', 'g-2', { alarmType: undefined, title: 'Sem tipo' }),
    A('a5', undefined),
  ];

  it('groups alarms by device and counts them', () => {
    const o = createAlarmServiceOrchestrator(alarms);
    expect(o.alarms).toHaveLength(5);
    expect(o.getAlarmCountForDevice('g-1')).toBe(3);
    expect(o.getAlarmCountForDevice('g-2')).toBe(1);
    expect(o.getAlarmCountForDevice('nope')).toBe(0);
    expect(o.getAlarmsForDevice('g-2').map((a) => a.id)).toEqual(['a4']);
    expect(o.getAlarmsForDevice('nope')).toEqual([]);
    expect(o.deviceAlarmMap.size).toBe(2); // the alarm without deviceId is not keyed
  });

  it('collects distinct alarm types per device (alarmType → title → "unknown")', () => {
    const o = createAlarmServiceOrchestrator(alarms);
    expect([...o.getAlarmTypesForDevice('g-1')].sort()).toEqual(['overconsumption', 'temperature']);
    expect([...o.getAlarmTypesForDevice('g-2')]).toEqual(['Sem tipo']);
    expect(o.getAlarmTypesForDevice('nope').size).toBe(0);
  });

  it('normalises source to the device id without mutating the input', () => {
    const input = [A('a1', 'g-1'), A('a2', 'g-2', { source: 'Chiller 1' })];
    const o = createAlarmServiceOrchestrator(input);
    expect(o.alarms[0].source).toBe('g-1');
    expect(o.alarms[1].source).toBe('Chiller 1');
    expect((input[0] as any).source).toBeUndefined();
  });

  it('tolerates null / non-array / junk entries', () => {
    expect(createAlarmServiceOrchestrator(null).alarms).toEqual([]);
    expect(createAlarmServiceOrchestrator(undefined as any).deviceAlarmMap.size).toBe(0);
    expect(createAlarmServiceOrchestrator([null as any, A('a1', 'g-1')]).alarms).toHaveLength(1);
  });

  it('refresh() delegates to the caller-provided fetch and never throws without one', async () => {
    const refresh = vi.fn(async () => {});
    await createAlarmServiceOrchestrator([], { refresh }).refresh();
    expect(refresh).toHaveBeenCalledTimes(1);
    await expect(createAlarmServiceOrchestrator([]).refresh()).resolves.toBeUndefined();
  });
});

describe('S1 — offline rule', () => {
  const offlineByType = A('o1', 'g-1', { alarmType: 'connectivity' });
  const offlineEn = A('o2', 'g-1', { title: 'Device offline for 30 min' });
  const offlinePt = A('o3', 'g-1', { title: 'DISPOSITIVO OFFLINE' });
  const real = A('r1', 'g-1', { title: 'Consumo acima do limite' });

  it('recognises connectivity alarms by type or title prefix', () => {
    expect(isOfflineAlarm(offlineByType)).toBe(true);
    expect(isOfflineAlarm(offlineEn)).toBe(true);
    expect(isOfflineAlarm(offlinePt)).toBe(true);
    expect(isOfflineAlarm(real)).toBe(false);
    expect(isOfflineAlarm(null)).toBe(false);
  });

  it('hides them unless showOffline is exactly true', () => {
    const all = [offlineByType, offlineEn, offlinePt, real];
    expect(countVisibleAlarms(all)).toBe(1);
    expect(countVisibleAlarms(all, { showOffline: false })).toBe(1);
    expect(countVisibleAlarms(all, { showOffline: true })).toBe(4);
    expect(selectVisibleAlarms(all).map((a) => a.id)).toEqual(['r1']);
    expect(countVisibleAlarms(null)).toBe(0);
  });
});

describe('S1 — filterAlarmsToDevices', () => {
  const uuid = '11111111-2222-3333-4444-555555555555';
  const list = [
    A('a1', 'g-1'),
    A('a2', 'g-other'),
    A('a3', undefined, { source: uuid }),
    A('a4', undefined, { source: 'Regra de sistema' }),
  ];

  it('keeps alarms of known devices and non-device alarms', () => {
    const known = new Set(['g-1']);
    expect(filterAlarmsToDevices(list, known).map((a) => a.id)).toEqual(['a1', 'a4']);
  });

  it('resolves the device from an opaque source when deviceId is missing', () => {
    expect(filterAlarmsToDevices(list, new Set([uuid])).map((a) => a.id)).toEqual(['a3', 'a4']);
  });

  it('does not filter while the device set is empty or missing (load race)', () => {
    expect(filterAlarmsToDevices(list, new Set())).toHaveLength(4);
    expect(filterAlarmsToDevices(list, null)).toHaveLength(4);
    expect(filterAlarmsToDevices(list, new Map())).toHaveLength(4);
  });
});

describe('S1 — diffAlarms', () => {
  it('first load only seeds the snapshot', () => {
    const d = diffAlarms(null, [A('a1', 'g-1'), A('a2', 'g-1')]);
    expect(d.added).toEqual([]);
    expect(d.closed).toEqual([]);
    expect([...d.currentMap.keys()]).toEqual(['a1', 'a2']);
  });

  it('reports added and closed alarms on later refreshes', () => {
    const first = diffAlarms(null, [A('a1', 'g-1'), A('a2', 'g-1')]);
    const second = diffAlarms(first.currentMap, [A('a2', 'g-1'), A('a3', 'g-2')]);
    expect(second.added.map((a) => a.id)).toEqual(['a3']);
    expect(second.closed.map((a) => a.id)).toEqual(['a1']);
    const third = diffAlarms(second.currentMap, [A('a2', 'g-1'), A('a3', 'g-2')]);
    expect(third.added).toEqual([]);
    expect(third.closed).toEqual([]);
  });

  it('ignores alarms without id and an empty refresh closes everything', () => {
    const first = diffAlarms(null, [A('a1', 'g-1'), { deviceId: 'g-1' } as any]);
    expect(first.currentMap.size).toBe(1);
    expect(diffAlarms(first.currentMap, []).closed.map((a) => a.id)).toEqual(['a1']);
  });
});

describe('S1 — grid refreshes alarm badges on myio:alarms-updated', () => {
  const device = (id: string, gcdr: string | undefined) => ({
    entityId: id,
    ingestionId: `ing-${id}`,
    labelOrName: id,
    deviceIdentifier: id.toUpperCase(),
    deviceType: 'X',
    deviceProfile: 'X',
    deviceStatus: 'online',
    connectionStatus: 'online',
    customerId: 'c',
    val: 1,
    gcdrDeviceId: gcdr,
  });
  const cardLib = {
    renderCardComponentV5: () => [document.createElement('div')],
  };

  afterEach(() => {
    delete (window as any).MyIOLibrary;
    delete (window as any).AlarmServiceOrchestrator;
    document.body.innerHTML = '';
  });

  function mount() {
    (window as any).MyIOLibrary = cardLib;
    const host = document.createElement('div');
    document.body.appendChild(host);
    const grid = createTelemetryGridShoppingComponent({
      container: host,
      domain: 'energy',
      context: 'stores',
      devices: [device('d1', 'g-1'), device('d2', 'g-2'), device('d3', undefined)] as any,
    });
    return { host, grid };
  }
  const badgeOf = (host: HTMLElement, entityId: string) =>
    host.querySelector(`[data-entity-id="${entityId}"] .myio-alarm-badge`);

  it('badges appear when alarms arrive after the cards rendered, and clear when they close', () => {
    const { host, grid } = mount();
    expect(host.querySelectorAll('[data-entity-id]')).toHaveLength(3);
    expect(host.querySelector('.myio-alarm-badge')).toBeNull();

    (window as any).AlarmServiceOrchestrator = createAlarmServiceOrchestrator([A('a1', 'g-1'), A('a2', 'g-1')]);
    window.dispatchEvent(new CustomEvent('myio:alarms-updated'));
    expect(badgeOf(host, 'd1')).not.toBeNull();
    expect(badgeOf(host, 'd1')!.textContent).toContain('2');
    expect(badgeOf(host, 'd2')).toBeNull();
    expect(badgeOf(host, 'd3')).toBeNull();

    (window as any).AlarmServiceOrchestrator = createAlarmServiceOrchestrator([A('a9', 'g-2')]);
    window.dispatchEvent(new CustomEvent('myio:alarms-updated'));
    expect(badgeOf(host, 'd1')).toBeNull();
    expect(badgeOf(host, 'd2')).not.toBeNull();
    expect(host.querySelectorAll('.myio-alarm-badge')).toHaveLength(1); // no duplicates
    grid.destroy();
  });

  it('destroy() removes the window listeners', () => {
    const added: Array<[string, unknown]> = [];
    const addSpy = vi.spyOn(window, 'addEventListener').mockImplementation(function (this: Window, type: string, fn: any) {
      added.push([type, fn]);
    } as any);
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { grid } = mount();
    addSpy.mockRestore();
    grid.destroy();

    // Every window listener the grid registered is removed with the SAME function reference.
    for (const type of ['myio:alarms-updated', 'myio:tickets-ready', 'myio:theme-change']) {
      const fn = added.find(([t]) => t === type)?.[1];
      expect(fn, `${type} listener registered`).toBeTypeOf('function');
      expect(removeSpy).toHaveBeenCalledWith(type, fn);
    }
    removeSpy.mockRestore();
  });

  it('card wrappers carry the keys the ticket refresher reads', () => {
    const { host, grid } = mount();
    const w = host.querySelector('[data-entity-id="d1"]') as HTMLElement;
    expect(w.dataset.deviceIdentifier).toBe('D1');
    expect(w.dataset.gcdrDeviceId).toBe('g-1');
    (window as any).TicketServiceOrchestrator = { getTicketCountForDevice: (id: string) => (id === 'D1' ? 3 : 0) };
    window.dispatchEvent(new CustomEvent('myio:tickets-ready'));
    expect(w.querySelector('.myio-ticket-badge')).not.toBeNull();
    delete (window as any).TicketServiceOrchestrator;
    grid.destroy();
  });
});

describe('S1 — v-5.4.0 controller builds the orchestrator from the library', () => {
  let h: Harness | null = null;
  afterEach(() => {
    h?.dispose();
    h = null;
  });

  const ALARMS = [
    A('a1', 'g-1', { deviceName: 'Loja 101' }),
    A('a2', 'g-2', { alarmType: 'connectivity', title: 'DEVICE OFFLINE' }),
  ];

  it('publishes the full-shape global and dispatches myio:alarms-updated once per build', async () => {
    h = loadController({ alarms: ALARMS });
    await h.self.onInit();
    await h.flush(20);

    const aso = (window as any).AlarmServiceOrchestrator;
    expect(aso).toBeTruthy();
    expect(aso.getAlarmCountForDevice('g-1')).toBe(1);
    expect([...aso.getAlarmTypesForDevice('g-2')]).toEqual(['connectivity']);
    expect(aso.alarms[0].source).toBe('g-1');
    expect(typeof aso.refresh).toBe('function');
    expect((window as any).MyIOOrchestrator.alarmsConfigured).toBe(true);

    const updates = h.events.filter((e) => e.type === 'myio:alarms-updated');
    expect(updates).toHaveLength(1);
    expect(updates[0].detail.count).toBe(2);
    expect(updates[0].detail.alarms).toHaveLength(2);
  });

  it('header badge honours the offline rule and seeds after the header exists', async () => {
    h = loadController({ alarms: ALARMS });
    await h.self.onInit();
    await h.flush(20);
    const calls = h.instances.header.setAlarmBadge.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    expect(calls[calls.length - 1]).toEqual([1, { loading: false, configured: true }]);
  });

  it('header badge leaves out alarms of devices that are not on this dashboard', async () => {
    // g-9 has a profile outside the tree and g-404 is not a device of the customer's dashboard.
    h = loadController({
      alarms: [...ALARMS, A('a3', 'g-9'), A('a4', 'g-404', { deviceName: 'Outro dashboard' })],
    });
    await h.self.onInit();
    await h.flush(20);
    const calls = h.instances.header.setAlarmBadge.mock.calls;
    expect(calls[calls.length - 1]).toEqual([1, { loading: false, configured: true }]);
    expect(h.instances.header.params.globalFilters.getVisibleAlarmCount()).toBe(1);

    // the device index is rebuilt (reclassification): the badge is counted again
    const before = calls.length;
    window.dispatchEvent(new CustomEvent('myio:orchestrated-devices-updated', { detail: { count: 3 } }));
    expect(calls.length).toBe(before + 1);
    expect(calls[calls.length - 1][0]).toBe(1);
  });

  it('showOfflineAlarms from the customer SERVER_SCOPE includes connectivity alarms', async () => {
    h = loadController({ alarms: ALARMS, serverScope: { showOfflineAlarms: true } });
    await h.self.onInit();
    await h.flush(20);
    expect((window as any).MyIOOrchestrator.showOfflineAlarms).toBe(true);
    const calls = h.instances.header.setAlarmBadge.mock.calls;
    expect(calls[calls.length - 1][0]).toBe(2);
  });

  it('refresh() re-fetches, rebuilds, re-dispatches and announces new / closed alarms', async () => {
    h = loadController({ alarms: ALARMS });
    await h.self.onInit();
    await h.flush(20);
    expect(h.toast.warning).not.toHaveBeenCalledWith(expect.stringContaining('Novo alarme'));

    h.alarms.splice(0, h.alarms.length, A('a2', 'g-2', { alarmType: 'connectivity' }), A('a3', 'g-3', { deviceName: 'Hidrômetro Loja 7' }));
    await (window as any).AlarmServiceOrchestrator.refresh();
    await h.flush(5);

    const aso = (window as any).AlarmServiceOrchestrator;
    expect(aso.getAlarmCountForDevice('g-1')).toBe(0);
    expect(aso.getAlarmCountForDevice('g-3')).toBe(1);
    expect(h.events.filter((e) => e.type === 'myio:alarms-updated')).toHaveLength(2);
    expect(h.toast.warning).toHaveBeenCalledWith(expect.stringContaining('Novo alarme: Alarme a3 — Hidrômetro Loja 7'));
    expect(h.toast.success).toHaveBeenCalledWith(expect.stringContaining('Alarme encerrado: Alarme a1 — Loja 101'));
  });

  it('alarmNotificationsEnabled=false silences the new / closed toasts', async () => {
    h = loadController({ alarms: ALARMS, serverScope: { alarmNotificationsEnabled: false } });
    await h.self.onInit();
    await h.flush(20);
    h.alarms.splice(0, h.alarms.length, A('a3', 'g-3'));
    await (window as any).AlarmServiceOrchestrator.refresh();
    await h.flush(5);
    expect(h.toast.warning).not.toHaveBeenCalledWith(expect.stringContaining('Novo alarme'));
    expect(h.toast.success).not.toHaveBeenCalled();
  });

  it('sends isInternalSupportRule on the prefetch (customer flag)', async () => {
    h = loadController({ alarms: ALARMS, serverScope: { isInternalSupportRule: 'true' } });
    await h.self.onInit();
    await h.flush(20);
    const alarmCall = h.fetchMock.mock.calls.map((c) => String(c[0])).find((u) => u.includes('/alarms?'));
    expect(alarmCall).toContain('isInternalSupportRule=true');
    expect(alarmCall).toContain('customerId=gcdr-customer-1');
  });
});
