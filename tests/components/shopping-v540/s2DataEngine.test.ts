/**
 * v-5.4.0 widget migration — slice S2 (tree-driven data engine in the library).
 * Plan: docs/plans/v540-widget-migration-plan.md
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyResolvedValues,
  buildGcdrDeviceNameMap,
  buildItemsBase,
  classifyGcdrDevices,
  createLatestReadingResolver,
  createTotalsValueResolver,
  defaultMonthPeriod,
  domainDevices,
  fetchDomainTotalsResolver,
  fetchLatestReadingResolver,
  gcdrDeviceToMeta,
  summarizeColumns,
  summarizeDomainDevices,
  toTelemetryDevice,
} from '../../../src/components/shopping-dashboard';
import { parseClassificationEntities } from '../../../src/utils/devices/classificationTree';
import { exportMapDomain } from '../../../src/utils/exportMapDomain';
import { CONTROLLER_SRC, DEFAULT_DEVICES, TREE_FIXTURE, loadController, type Harness } from './harness';

const tree = parseClassificationEntities(TREE_FIXTURE);
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const PERIOD = { startISO: '2026-12-01T03:00:00.000Z', endISO: '2026-12-10T12:00:00.000Z' };

describe('S2 — gcdrDeviceToMeta', () => {
  it('maps a GCDR record; deviceType is only a copy of deviceProfile', () => {
    const m = gcdrDeviceToMeta({
      id: 'g-1', name: 'Loja 101', label: 'L 101', deviceProfile: '3F_MEDIDOR', identifier: 'L101',
      slaveId: 7, centralId: 'c-1', customerId: 'cust', ingestionId: 'ing-1', connectivityStatus: 'ONLINE',
      metadata: { tbId: 'tb-1' }, deviceType: 'SOMETHING_ELSE',
    } as any);
    expect(m).toMatchObject({
      id: 'tb-1', entityId: 'tb-1', gcdrDeviceId: 'g-1', ingestionId: 'ing-1', name: 'Loja 101',
      label: 'L 101', labelOrName: 'L 101', deviceProfile: '3F_MEDIDOR', deviceType: '3F_MEDIDOR',
      identifier: 'L101', slaveId: '7', centralId: 'c-1', customerId: 'cust',
      connectionStatus: 'online', deviceStatus: 'online', value: null, val: null, consumption: null,
    });
  });

  it('falls back to the GCDR id, displayName / name, and no_info status', () => {
    const m = gcdrDeviceToMeta({ id: 'g-2', displayName: 'Nome exibido', status: 'weird' });
    expect(m.id).toBe('g-2');
    expect(m.label).toBe('Nome exibido');
    expect(m.deviceStatus).toBe('no_info');
    expect(m.slaveId).toBe('');
    expect(gcdrDeviceToMeta({ id: 'g-3', status: 'offline' }).deviceStatus).toBe('offline');
    expect(gcdrDeviceToMeta({ id: 'g-4', slaveId: 0 }).slaveId).toBe('0');
  });
});

describe('S2 — classifyGcdrDevices (GCDR tree fixture)', () => {
  const c = classifyGcdrDevices(DEFAULT_DEVICES as any, tree);

  it('creates every tree domain / column, even when empty', () => {
    expect(Object.keys(c.byDomainColumn)).toEqual(tree.domains.map((d) => d.code));
    for (const d of tree.domains) {
      expect(Object.keys(c.byDomainColumn[d.code])).toEqual(d.columns.map((col) => col.key));
    }
  });

  it('routes by deviceProfile through the profileIndex and stamps domain / column', () => {
    const store = c.byDomainColumn.energy['energy-stores'];
    expect(store.map((x) => x.gcdrDeviceId)).toEqual(['g-1']);
    expect(store[0]).toMatchObject({ domain: 'energy', column: 'energy-stores' });
    expect(c.byDomainColumn.energy['energy-commonarea'].map((x) => x.gcdrDeviceId)).toEqual(['g-2']);
    expect(c.byDomainColumn.water['water-stores'].map((x) => x.gcdrDeviceId)).toEqual(['g-3']);
  });

  it('reports profiles outside the taxonomy instead of filing them in a fallback bucket', () => {
    expect(c.unknown.map((x) => x.gcdrDeviceId)).toEqual(['g-9']);
    expect(c.unknownProfiles).toEqual({ PERFIL_DESCONHECIDO: 1 });
    const total = Object.values(c.byDomainColumn).flatMap((cols) => Object.values(cols)).flat().length;
    expect(total).toBe(3);
  });

  it('profile match is case / whitespace insensitive; empty profile is "(vazio)"', () => {
    const r = classifyGcdrDevices(
      [{ id: 'a', deviceProfile: ' chiller ' }, { id: 'b' }, null as any],
      tree
    );
    expect(r.byDomainColumn.energy['energy-commonarea']).toHaveLength(1);
    expect(r.unknownProfiles).toEqual({ '(vazio)': 1 });
  });

  it('ignores deviceType entirely (deviceProfile is the only authority)', () => {
    const r = classifyGcdrDevices([{ id: 'a', deviceType: 'CHILLER', deviceProfile: '' } as any], tree);
    expect(r.unknown).toHaveLength(1);
  });

  it('works with an arbitrary (non energy/water/temperature) tree', () => {
    const custom = parseClassificationEntities([
      { entityType: 'GROUP', entityKey: 'gas', entityValue: 'Gás', sortOrder: 1, children: [
        { entityType: 'GROUP', entityKey: 'gas-kitchens', entityValue: 'Cozinhas', sortOrder: 1, children: [
          { entityType: 'PROFILE', entityKey: 'MEDIDOR_GAS' },
        ] },
      ] },
    ]);
    const r = classifyGcdrDevices([{ id: 'x', deviceProfile: 'MEDIDOR_GAS' }], custom);
    expect(r.byDomainColumn.gas['gas-kitchens'][0]).toMatchObject({ domain: 'gas', column: 'gas-kitchens' });
  });

  it('null tree / devices → empty result', () => {
    expect(classifyGcdrDevices(null, null)).toEqual({ byDomainColumn: {}, unknown: [], unknownProfiles: {} });
  });
});

describe('S2 — summaries and lookups', () => {
  const c = classifyGcdrDevices(DEFAULT_DEVICES as any, tree).byDomainColumn;
  const energy = tree.domains.find((d) => d.code === 'energy')!;

  it('summarizeDomainDevices: total, count, average of positives', () => {
    expect(summarizeDomainDevices([{ value: 10 }, { value: 0 }, { value: 30 }, { value: null }])).toEqual({
      totalDevices: 4, totalConsumption: 40, globalAvg: 20,
    });
    expect(summarizeDomainDevices([])).toEqual({ totalDevices: 0, totalConsumption: 0, globalAvg: null });
    expect(summarizeDomainDevices(null).globalAvg).toBeNull();
  });

  it('summarizeColumns: one entry per tree column', () => {
    c.energy['energy-stores'][0].value = 12.5;
    const s = summarizeColumns(energy, c);
    expect(Object.keys(s)).toEqual(energy.columns.map((col) => col.key));
    expect(s['energy-stores']).toEqual({ total: 12.5, count: 1 });
    expect(s['energy-entry']).toEqual({ total: 0, count: 0 });
    c.energy['energy-stores'][0].value = null;
  });

  it('buildItemsBase: every classified device once, in tree order', () => {
    const base = buildItemsBase(tree, c);
    expect(base.map((x) => x.gcdrDeviceId)).toEqual(['g-2', 'g-1', 'g-3']); // commonarea before stores
    expect(domainDevices(energy, c).map((x) => x.gcdrDeviceId)).toEqual(['g-2', 'g-1']);
    expect(buildItemsBase(null, c)).toEqual([]);
  });

  it('buildGcdrDeviceNameMap: gcdrDeviceId → label', () => {
    const map = buildGcdrDeviceNameMap(buildItemsBase(tree, c));
    expect(map.get('g-1')).toBe('Loja 101');
    expect(map.size).toBe(3);
    expect(buildGcdrDeviceNameMap([{ gcdrDeviceId: '', labelOrName: 'x', name: 'x' }]).size).toBe(0);
  });

  it('toTelemetryDevice: grid shape, value from val → value', () => {
    const meta = { ...c.energy['energy-stores'][0], value: 3 };
    const t = toTelemetryDevice(meta);
    expect(t).toMatchObject({
      entityId: 'tb-1', ingestionId: 'ing-1', labelOrName: 'Loja 101', deviceIdentifier: 'L101',
      deviceProfile: '3F_MEDIDOR', deviceType: '3F_MEDIDOR', deviceStatus: 'online', val: 3,
      gcdrDeviceId: 'g-1', centralId: 'c-1', slaveId: '1', domain: 'energy',
    });
    expect(toTelemetryDevice({ id: 'only-id' }).ingestionId).toBe('only-id');
    expect(toTelemetryDevice({ id: 'x', val: 0 }).val).toBe(0);
    expect(toTelemetryDevice({ id: 'x' }).val).toBeNull();
  });
});

describe('S2 — value resolvers', () => {
  it('totals: composite slaveId+gatewayId is authoritative, ingestion id is the fallback', () => {
    const r = createTotalsValueResolver([
      { id: 'ing-1', slaveId: 1, gatewayId: 'c-1', total_value: 100 },
      { id: 'ing-2', total_value: '55.5' },
      { deviceId: 'ing-3', slaveId: 3, gateway_id: 'c-2', totalValue: 7 },
      { id: 'ing-4', total_value: null },
      { id: 'ing-5', total_value: 'abc' },
    ]);
    expect(r.size).toBe(5);
    // composite wins even when the ingestion id points elsewhere
    expect(r.get({ slaveId: '1', centralId: 'c-1', ingestionId: 'ing-2' })).toBe(100);
    expect(r.get({ slaveId: '', centralId: '', ingestionId: 'ing-2' })).toBe(55.5);
    expect(r.get({ slaveId: '3', centralId: 'c-2', ingestionId: '' })).toBe(7);
    expect(r.get({ slaveId: '', centralId: '', ingestionId: 'ing-4' })).toBeNull();
    expect(r.get({ slaveId: '', centralId: '', ingestionId: 'ing-5' })).toBeNull();
    expect(r.get({ slaveId: '9', centralId: 'c-9', ingestionId: 'nope' })).toBeNull();
    expect(createTotalsValueResolver(null).size).toBe(0);
  });

  it('latest reading: keyed by ingestion id', () => {
    const r = createLatestReadingResolver([['ing-1', 22.5]]);
    expect(r.get({ slaveId: '', centralId: '', ingestionId: 'ing-1' })).toBe(22.5);
    expect(r.get({ slaveId: '', centralId: '', ingestionId: '' })).toBeNull();
  });

  it('applyResolvedValues writes value / val / consumption and counts matches', () => {
    const devs = [gcdrDeviceToMeta({ id: 'a', ingestionId: 'ing-1' }), gcdrDeviceToMeta({ id: 'b', ingestionId: 'zzz' })];
    const n = applyResolvedValues(devs, createLatestReadingResolver([['ing-1', 0]]));
    expect(n).toBe(1);
    expect(devs[0]).toMatchObject({ value: 0, val: 0, consumption: 0 });
    expect(devs[1].value).toBeNull();
  });

  it('fetchDomainTotalsResolver: /summary URL, auth header, pagination, null totals, errors', async () => {
    const fetchImpl = vi.fn(async () =>
      ok({ devices: [{ id: 'ing-1', total: 9 }, { id: 'ing-0', total: null }], pagination: { total: 2 }, period: {} })
    );
    const r = await fetchDomainTotalsResolver({
      dataApiHost: 'https://data.test/api/v1', ingestionCustomerId: 'cust-1', domainCode: 'gas',
      period: PERIOD, token: 'tok', fetchImpl,
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, any];
    expect(url).toContain('https://data.test/api/v1/telemetry/customers/cust-1/summary?');
    expect(url).toContain('readingType=gas');
    expect(url).toContain('includeSeries=0');
    expect(url).toContain('deep=1');
    expect(url).toContain('granularity=1d');
    expect(new URL(url).searchParams.get('startTime')).toBe(PERIOD.startISO);
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(r.get({ slaveId: '', centralId: '', ingestionId: 'ing-1' })).toBe(9);
    // total: null = no data in the period → no value (never 0)
    expect(r.get({ slaveId: '', centralId: '', ingestionId: 'ing-0' })).toBeNull();

    // page 2 is fetched with the period the API fixed on page 1
    const paged = vi.fn(async (u: string) =>
      new URL(u).searchParams.get('page') === '1'
        ? ok({ devices: [{ id: 'x', total: 1 }], pagination: { total: 2 }, period: { start: 'S', end: 'E' } })
        : ok({ devices: [{ id: 'y', slaveId: 7, gatewayId: 'gw', total: 2 }] })
    );
    const two = await fetchDomainTotalsResolver({
      dataApiHost: 'https://h', ingestionCustomerId: 'c', domainCode: 'd', period: PERIOD, token: 't',
      fetchImpl: paged as any,
    });
    expect(paged).toHaveBeenCalledTimes(2);
    expect(new URL(String(paged.mock.calls[1][0])).searchParams.get('startTime')).toBe('S');
    expect(two.get({ slaveId: '', centralId: '', ingestionId: 'x' })).toBe(1);
    expect(two.get({ slaveId: 7 as any, centralId: 'gw', ingestionId: '' })).toBe(2);

    await expect(
      fetchDomainTotalsResolver({ dataApiHost: 'https://h', ingestionCustomerId: '', domainCode: 'd', period: PERIOD, token: 't', fetchImpl })
    ).rejects.toThrow(/ingestionCustomerId/);
    await expect(
      fetchDomainTotalsResolver({
        dataApiHost: 'https://h', ingestionCustomerId: 'c', domainCode: 'd', period: PERIOD, token: 't',
        fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }),
      })
    ).rejects.toThrow(/HTTP 503/);
  });

  it('fetchLatestReadingResolver: per-device call on the domain path, last point, failures skipped', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes('/ing-1/')) return ok({ data: [{ consumption: [{ value: 20 }, { value: 23.4 }] }] });
      if (url.includes('/ing-2/')) return ok([{ readings: [{ consumption: 18 }] }]);
      if (url.includes('/ing-3/')) return { ok: false, status: 500, json: async () => ({}) };
      throw new Error('network');
    });
    const r = await fetchLatestReadingResolver({
      dataApiHost: 'https://data.test/api/v1', domainCode: 'temperature', period: PERIOD, token: 'tok',
      devices: [{ ingestionId: 'ing-1' }, { ingestionId: 'ing-2' }, { ingestionId: 'ing-3' }, { ingestionId: 'ing-4' }, { ingestionId: '' }],
      fetchImpl: fetchImpl as any,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(4); // the device without ingestionId is not queried
    expect(String(fetchImpl.mock.calls[0][0])).toContain('/telemetry/devices/ing-1/temperature?');
    expect(r.size).toBe(2);
    expect(r.get({ slaveId: '', centralId: '', ingestionId: 'ing-1' })).toBe(23.4);
    expect(r.get({ slaveId: '', centralId: '', ingestionId: 'ing-2' })).toBe(18);
    expect(r.get({ slaveId: '', centralId: '', ingestionId: 'ing-3' })).toBeNull();
  });

  it('defaultMonthPeriod: first day of the month → now', () => {
    const now = new Date(2026, 11, 10, 15, 30, 0);
    const p = defaultMonthPeriod(now);
    expect(p.endISO).toBe(now.toISOString());
    expect(p.startISO).toBe(new Date(2026, 11, 1, 0, 0, 0, 0).toISOString());
  });
});

describe('S2 — domain descriptors declare the value source', () => {
  it('only instantaneous domains opt into device-latest; the rest default to totals', () => {
    const map = exportMapDomain() as Record<string, { valueSource?: string }>;
    const latest = Object.entries(map).filter(([, d]) => d.valueSource === 'device-latest').map(([k]) => k);
    expect(latest).toEqual(['temperature']);
  });
});

describe('S2 — v-5.4.0 controller is domain-agnostic and publishes the v-5.2.0 lookups', () => {
  let h: Harness | null = null;
  afterEach(() => {
    h?.dispose();
    h = null;
  });

  it('source has no domain / unit string literal', () => {
    const literals = CONTROLLER_SRC.match(/['"`](energy|water|temperature|kWh|m³|°C)['"`]/g);
    expect(literals).toBeNull();
    expect(CONTROLLER_SRC).not.toMatch(/TEMPERATURE_DOMAIN_CODES/);
  });

  it('feeds each grid from the tree and publishes STATE.itemsBase + gcdrDeviceNameMap', async () => {
    h = loadController();
    await h.self.onInit();
    await h.flush(20);
    const w = window as any;

    expect(h.instances.grids.size).toBe(tree.domains.reduce((n, d) => n + d.columns.length, 0));
    expect(h.instances.grids.get('energy::energy-stores').devices.map((d: any) => d.gcdrDeviceId)).toEqual(['g-1']);
    expect(h.instances.grids.get('water::water-stores').devices).toHaveLength(1);

    expect(w.STATE.itemsBase.map((x: any) => x.gcdrDeviceId)).toEqual(['g-2', 'g-1', 'g-3']);
    expect(w.STATE.energy['energy-stores'].items).toHaveLength(1);
    expect(w.MyIOOrchestrator.gcdrDeviceNameMap.get('g-3')).toBe('Hidrômetro Loja 7');
    expect(h.events.some((e) => e.type === 'myio:orchestrated-devices-updated' && e.detail.count === 3)).toBe(true);
  });

  it('filterAlarmsToOrchestratedDevices drops alarms of devices outside the dashboard', async () => {
    h = loadController();
    await h.self.onInit();
    await h.flush(20);
    const fn = (window as any).MyIOOrchestrator.filterAlarmsToOrchestratedDevices;
    const out = fn([{ id: 'a', deviceId: 'g-1' }, { id: 'b', deviceId: 'g-9' }, { id: 'c', deviceId: 'elsewhere' }, { id: 'd' }]);
    expect(out.map((a: any) => a.id)).toEqual(['a', 'd']);
  });

  it('joins totals into the cards and picks the fetch strategy from the descriptor', async () => {
    h = loadController({
      devices: [
        ...DEFAULT_DEVICES,
      ],
      totals: {
        energy: [{ id: 'other', slaveId: 1, gatewayId: 'c-1', total_value: 321.5 }],
        water: [{ id: 'ing-3', total_value: 12 }],
      },
    });
    await h.self.onInit();
    await h.flush(40);

    expect(h.instances.grids.get('energy::energy-stores').devices[0].val).toBe(321.5);
    expect(h.instances.grids.get('water::water-stores').devices[0].val).toBe(12);
    expect((window as any).STATE.itemsBase.find((x: any) => x.gcdrDeviceId === 'g-1').value).toBe(321.5);

    const urls = h.fetchMock.mock.calls.map((c) => String(c[0]));
    const summaryOf = (code: string) => (u: string) =>
      u.includes('/telemetry/customers/ing-customer-1/summary?') && u.includes(`readingType=${code}`);
    expect(urls.some(summaryOf('energy'))).toBe(true);
    expect(urls.some(summaryOf('water'))).toBe(true);
    // the fixture has no device in the instantaneous domain → no summary call for it either
    expect(urls.some(summaryOf('temperature'))).toBe(false);
    // the slow legacy route is never called
    expect(urls.some((u) => u.includes('/devices/totals'))).toBe(false);
  });
});
