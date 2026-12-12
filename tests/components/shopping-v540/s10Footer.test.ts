/**
 * v-5.4.0 widget migration — slice S10 (footer / selection dock parity).
 * Plan: docs/plans/v540-widget-migration-plan.md
 *
 * Library tests run the real footer component in jsdom with an injected id-keyed store (same
 * contract as MyIOSelectionStore: entities are registered, ids are selected), injected modal
 * openers and an injected fetch. Controller tests use the harness. No network.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportMapDomain } from '../../../src/utils/exportMapDomain';
import {
  createFooterComponent,
  formatDomainMeasure,
  resolveMeasureSetting,
  hideAlert,
  isAlertVisible,
  FOOTER_GROUP_DROP_MIME,
} from '../../../src/components/footer';
import { INFO_GROUP_DRAG_MIME } from '../../../src/components/telemetry-info-shopping';
import { CONTROLLER_SRC, DATA_URL, loadController, TB_URL, type Harness } from './harness';

const DOMAIN = exportMapDomain() as Record<string, any>;
const [CODE_A, CODE_B, CODE_C] = Object.keys(DOMAIN); // accumulated, accumulated, instant

/** Id-keyed store with the MyIOSelectionStore contract the footer relies on. */
function makeIdStore(max = 20) {
  const handlers = new Map<string, Set<(...a: any[]) => void>>();
  const emit = (ev: string, data?: unknown) => handlers.get(ev)?.forEach((h) => h(data));
  const store = {
    MAX_SELECTION: max,
    entities: new Map<string, any>(),
    selectedIds: new Set<string>(),
    registerEntity: vi.fn((e: any) => {
      const id = e.id || e.entityId;
      store.entities.set(id, {
        id,
        name: e.labelOrName || e.label || e.name || '',
        icon: e.icon || e.domain || 'generic',
        lastValue: Number(e.lastValue) || Number(e.value) || 0,
        unit: e.unit || '',
        ingestionId: e.ingestionId || id,
      });
    }),
    add: vi.fn((id: any) => {
      if (store.selectedIds.has(id)) return;
      if (store.selectedIds.size >= store.MAX_SELECTION) {
        emit('selection:limit-reached', { maxAllowed: store.MAX_SELECTION });
        return;
      }
      store.selectedIds.add(id);
      emit('selection:change', {});
    }),
    remove: (id: string) => {
      store.selectedIds.delete(id);
      emit('selection:change', {});
    },
    clear: () => {
      store.selectedIds.clear();
      emit('selection:change', {});
    },
    getSelectedEntities: () =>
      [...store.selectedIds].map((id) => store.entities.get(id)).filter(Boolean),
    getSelectionCount: () => store.selectedIds.size,
    on: (ev: string, h: any) => {
      if (!handlers.has(ev)) handlers.set(ev, new Set());
      handlers.get(ev)!.add(h);
    },
    off: (ev: string, h: any) => handlers.get(ev)?.delete(h),
  };
  return store;
}

const device = (id: string, domain: string, value: number, extra: Record<string, unknown> = {}) => ({
  id,
  ingestionId: `ing-${id}`,
  labelOrName: `Device ${id}`,
  domain,
  value,
  ...extra,
});

function fireDrop(target: Element, data: Record<string, string>) {
  const ev = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'dataTransfer', { value: { getData: (k: string) => data[k] || '' } });
  target.dispatchEvent(ev);
}

describe('S10 — measurement-aware formatting (lib)', () => {
  const descA = DOMAIN[CODE_A];
  const descB = DOMAIN[CODE_B];
  const descC = DOMAIN[CODE_C];

  it('every shipped descriptor declares display units, a default and a comparison rule', () => {
    for (const code of [CODE_A, CODE_B, CODE_C]) {
      const d = DOMAIN[code];
      expect(d.displayUnits[d.displayDefault.unit]).toBeTruthy();
      expect(['consumption', 'readings']).toContain(d.comparison.modal);
    }
    expect(descC.measureKind).toBe('instant');
    expect(descC.comparison.modal).toBe('readings');
    expect(descA.comparison.modal).toBe('consumption');
    expect(descB.comparison.modal).toBe('consumption');
  });

  it('default setting: base unit below the scale point, scaled unit from it on', () => {
    const auto = descA.displayUnits[descA.displayDefault.unit];
    const scaled = descA.displayUnits[auto.scaleTo];
    expect(formatDomainMeasure(auto.scaleAt - 1, descA)).toBe(`999,000 ${auto.symbol}`);
    expect(formatDomainMeasure(auto.scaleAt * 2.5, descA)).toBe(`2,500 ${scaled.symbol}`);
  });

  it('customer setting: chosen unit and decimals; forceUnit keeps the unit', () => {
    const auto = descA.displayUnits[descA.displayDefault.unit];
    const scaledKey = auto.scaleTo as string;
    expect(formatDomainMeasure(500, descA, { unit: scaledKey, decimalPlaces: 2 })).toBe(
      `0,50 ${descA.displayUnits[scaledKey].symbol}`
    );
    expect(
      formatDomainMeasure(5000, descA, { unit: descA.displayDefault.unit, decimalPlaces: 1, forceUnit: true })
    ).toBe(`5.000,0 ${auto.symbol}`);
  });

  it('factor and offset conversions (second accumulated domain, instant domain)', () => {
    const [, altB] = Object.keys(descB.displayUnits);
    expect(formatDomainMeasure(1.5, descB, { unit: altB, decimalPlaces: 0 })).toBe(
      `1.500 ${descB.displayUnits[altB].symbol}`
    );
    const [, altC] = Object.keys(descC.displayUnits);
    expect(formatDomainMeasure(20, descC, { unit: altC, decimalPlaces: 1 })).toBe(
      `68,0 ${descC.displayUnits[altC].symbol}`
    );
    expect(formatDomainMeasure(21.26, descC)).toBe(`21,3 ${descC.displayUnits[descC.displayDefault.unit].symbol}`);
  });

  it('unknown unit falls back to the default; no descriptor units → base unit; no value → Sem dados', () => {
    expect(formatDomainMeasure(10, descB, { unit: 'nope', decimalPlaces: 1 })).toBe(
      `10,0 ${descB.displayUnits[descB.displayDefault.unit].symbol}`
    );
    expect(formatDomainMeasure(3, { unit: 'un', decimalPlaces: 1 })).toBe('3,0 un');
    expect(formatDomainMeasure(null, descA)).toBe('Sem dados');
    expect(formatDomainMeasure(Number.NaN, descA)).toBe('Sem dados');
  });

  it('resolveMeasureSetting reads an object or its JSON text', () => {
    const all = { [CODE_A]: { unit: 'x', decimalPlaces: 2 } };
    expect(resolveMeasureSetting(all, CODE_A)).toEqual({ unit: 'x', decimalPlaces: 2 });
    expect(resolveMeasureSetting(JSON.stringify(all), CODE_A)).toEqual({ unit: 'x', decimalPlaces: 2 });
    expect(resolveMeasureSetting(all, CODE_B)).toBeNull();
    expect(resolveMeasureSetting('{bad', CODE_A)).toBeNull();
    expect(resolveMeasureSetting(null, CODE_A)).toBeNull();
  });
});

describe('S10 — footer component (lib, jsdom)', () => {
  let container: HTMLElement;
  let store: ReturnType<typeof makeIdStore>;
  let devices: Record<string, any>;
  let settings: any;
  let footer: ReturnType<typeof createFooterComponent> | null;

  const make = (extra: Record<string, unknown> = {}) => {
    footer = createFooterComponent({
      container,
      selectionStore: store as any,
      domainMap: DOMAIN,
      resolveDevice: (id: string) => devices[id] || null,
      getMeasurementSettings: () => settings,
      scrollArrows: true,
      ...extra,
    } as any);
    return footer;
  };
  const chips = () => [...container.querySelectorAll('.myio-footer-chip-value')].map((e) => e.textContent);
  const totals = () => container.querySelector('#footerTotals')!.textContent;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    store = makeIdStore();
    settings = null;
    devices = {
      a1: device('a1', CODE_A, 600),
      a2: device('a2', CODE_A, 900),
      b1: device('b1', CODE_B, 2),
      c1: device('c1', CODE_C, 20, { temperatureOffset: -1.5 }),
      c2: device('c2', CODE_C, 23),
    };
    footer = null;
  });
  afterEach(() => {
    footer?.destroy();
    hideAlert();
    container.remove();
  });

  it('addEntityById: resolves the device, registers it in the id-keyed store and selects its id', () => {
    make();
    expect(footer!.addEntityById('a1')).toBe(true);
    expect(store.registerEntity).toHaveBeenCalledTimes(1);
    expect(store.add).toHaveBeenCalledWith('a1'); // an id, never an entity object
    const [e] = footer!.getSelectedEntities();
    expect(e).toMatchObject({ id: 'a1', icon: CODE_A, unit: DOMAIN[CODE_A].unit, ingestionId: 'ing-a1', lastValue: 600 });
    expect(footer!.addEntityById('a1')).toBe(false); // already selected
    expect(footer!.addEntityById('ghost')).toBe(false);
    expect(footer!.getSelectionCount()).toBe(1);
  });

  it('addEntityById: an entity a card already registered is selected as registered', () => {
    store.registerEntity({ id: 'card-1', name: 'Card', icon: CODE_A, lastValue: 5, unit: DOMAIN[CODE_A].unit });
    store.registerEntity.mockClear();
    make();
    expect(footer!.addEntityById('card-1')).toBe(true);
    expect(store.registerEntity).not.toHaveBeenCalled();
  });

  it('bare-id drop and drop with entity JSON both end as an id in the store', () => {
    make();
    const dock = container.querySelector('#footerDock')!;
    fireDrop(dock, { 'text/plain': 'a1' });
    expect(footer!.getSelectionCount()).toBe(1); // handled once (dock sits inside the footer)
    fireDrop(dock, {
      'text/myio-id': 'x9',
      'application/json': JSON.stringify({ id: 'x9', name: 'Solto', domain: CODE_A, value: 7 }),
    });
    expect(store.add.mock.calls.every(([arg]) => typeof arg === 'string')).toBe(true);
    expect(footer!.getSelectedEntities().map((e) => e.id)).toEqual(['a1', 'x9']);
  });

  it('chips and total follow the descriptor and the measurement settings; refresh on the settings event', () => {
    make();
    footer!.addEntityById('a1');
    footer!.addEntityById('a2');
    const d = DOMAIN[CODE_A];
    const auto = d.displayUnits[d.displayDefault.unit];
    const scaled = d.displayUnits[auto.scaleTo];
    expect(chips()).toEqual([`600,000 ${auto.symbol}`, `900,000 ${auto.symbol}`]);
    expect(totals()).toBe(`2 itens (1,500 ${scaled.symbol})`);

    settings = { [CODE_A]: { unit: auto.scaleTo, decimalPlaces: 1 } };
    window.dispatchEvent(new CustomEvent('myio:measurement-settings-updated', { detail: settings }));
    expect(chips()).toEqual([`0,6 ${scaled.symbol}`, `0,9 ${scaled.symbol}`]);
    expect(totals()).toBe(`2 itens (1,5 ${scaled.symbol})`);
  });

  it('an instant domain is averaged', () => {
    make();
    footer!.addEntityById('c1');
    footer!.addEntityById('c2');
    const d = DOMAIN[CODE_C];
    expect(totals()).toBe(`2 itens (Média: 21,5 ${d.displayUnits[d.displayDefault.unit].symbol})`);
  });

  it('without a domainMap the built-in rendering is unchanged', () => {
    make({ domainMap: undefined });
    footer!.addEntity({ id: 'k', name: 'K', icon: 'energy', lastValue: 12, unit: 'kWh', customerName: '', ingestionId: 'k' } as any);
    expect(chips()[0]).toContain('kWh');
    expect(totals()).toMatch(/^1 item \(/);
    expect(totals()).not.toContain('kWh');
  });

  it('group drop: adds every device of the group (payload produced by the info panel)', () => {
    make();
    const payload = { type: 'myio-group', group: 'col-1', label: 'Grupo', domain: CODE_A, deviceIds: ['a1', 'a2'] };
    expect(FOOTER_GROUP_DROP_MIME).toBe(INFO_GROUP_DRAG_MIME);
    fireDrop(container.querySelector('#footerDock')!, {
      [INFO_GROUP_DRAG_MIME]: JSON.stringify(payload),
      'text/plain': 'myio-group:col-1:a1,a2',
    });
    expect(footer!.getSelectedEntities().map((e) => e.id)).toEqual(['a1', 'a2']);
  });

  it('group drop: text/plain fallback when the custom MIME is dropped by the browser', () => {
    make();
    fireDrop(container.querySelector('.myio-footer-component') || container.firstElementChild!, {
      'text/plain': 'myio-group:col-1:a1,a2',
    });
    expect(footer!.getSelectionCount()).toBe(2);
  });

  it('group drop: stops at the selection limit with one limit notification', () => {
    store.MAX_SELECTION = 3;
    for (let i = 0; i < 6; i++) devices[`g${i}`] = device(`g${i}`, CODE_A, i);
    const onLimitReached = vi.fn();
    make({ onLimitReached });
    const r = footer!.addGroup({ group: 'col', domain: CODE_A, deviceIds: ['g0', 'g1', 'g2', 'g3', 'g4', 'g5'] });
    expect(r).toEqual({ requested: 6, added: 3, limitReached: true, mixed: false });
    expect(footer!.getSelectionCount()).toBe(3);
    expect(onLimitReached).toHaveBeenCalledTimes(1);
    expect(store.add).toHaveBeenCalledTimes(4); // 3 added + the one that hit the limit
  });

  it('group drop of another unit type: mixed-units alert, selection kept', () => {
    const onMixedTypes = vi.fn();
    make({ onMixedTypes });
    footer!.addEntityById('a1');
    const r = footer!.addGroup({ group: 'col', domain: CODE_B, deviceIds: ['b1'] });
    expect(r).toMatchObject({ added: 0, mixed: true });
    expect(onMixedTypes).toHaveBeenCalledWith([CODE_A, CODE_B]);
    expect(isAlertVisible()).toBe(true);
    expect(footer!.getSelectedEntities().map((e) => e.id)).toEqual(['a1']);
  });

  it('scroll arrows: opt-in, hidden without overflow, disabled at the edges, scroll by two chips', () => {
    make();
    const wrap = container.querySelector<HTMLElement>('#footerDockScroll')!;
    const left = container.querySelector<HTMLButtonElement>('#footerScrollLeft')!;
    const right = container.querySelector<HTMLButtonElement>('#footerScrollRight')!;
    const dock = container.querySelector<HTMLElement>('#footerDock')!;
    footer!.addEntityById('a1');
    expect(wrap.hidden).toBe(true); // jsdom: no layout → no overflow

    let scrollLeft = 0;
    Object.defineProperty(dock, 'scrollWidth', { configurable: true, get: () => 1000 });
    Object.defineProperty(dock, 'clientWidth', { configurable: true, get: () => 400 });
    Object.defineProperty(dock, 'scrollLeft', { configurable: true, get: () => scrollLeft, set: (v) => (scrollLeft = v) });
    const scrollBy = vi.fn();
    (dock as any).scrollBy = scrollBy;
    footer!.addEntityById('a2'); // re-render → controls re-evaluated
    expect(wrap.hidden).toBe(false);
    expect(left.disabled).toBe(true);
    expect(right.disabled).toBe(false);

    right.click();
    expect(scrollBy).toHaveBeenCalledWith({ left: 2 * (0 + 16), behavior: 'smooth' }); // chip width 0 in jsdom
    scrollLeft = 600;
    dock.dispatchEvent(new Event('scroll'));
    expect(left.disabled).toBe(false);
    expect(right.disabled).toBe(true);
    left.click();
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -32, behavior: 'smooth' });
  });

  it('scroll arrows are not rendered unless asked', () => {
    make({ scrollArrows: false });
    expect(container.querySelector('#footerDockScroll')).toBeNull();
  });

  describe('comparison chosen by the descriptor', () => {
    const openDashboardPopupEnergy = vi.fn();
    const openTemperatureComparisonModal = vi.fn();
    const base = () => ({
      comparisonOpeners: { openDashboardPopupEnergy, openTemperatureComparisonModal },
      getTbToken: () => 'tb-jwt-test',
      getIngestionToken: () => 'ing-token-test',
      dataApiHost: 'https://data.test/api/v1/',
      tbBaseUrl: 'https://tb.test',
      getDateRange: () => ({ start: '2026-01-01T00:00:00.000Z', end: '2026-01-02T00:00:00.000Z' }),
      getCustomerName: () => 'Shopping Teste',
    });
    beforeEach(() => {
      openDashboardPopupEnergy.mockReset();
      openTemperatureComparisonModal.mockReset();
    });

    it('consumption rule → charts modal with the descriptor reading type and the lib default charts URL', async () => {
      make({ ...base(), chartsBaseUrl: undefined });
      footer!.addEntityById('b1');
      devices.b2 = device('b2', CODE_B, 3);
      footer!.addEntityById('b2');
      await footer!.openCompareModal();
      expect(openTemperatureComparisonModal).not.toHaveBeenCalled();
      const p = openDashboardPopupEnergy.mock.calls[0][0];
      expect(p).toMatchObject({
        mode: 'comparison',
        readingType: DOMAIN[CODE_B].comparison.readingType,
        tbJwtToken: 'tb-jwt-test',
        ingestionToken: 'ing-token-test',
      });
      expect(p.dataSources.map((d: any) => d.id)).toEqual(['ing-b1', 'ing-b2']);
      expect(typeof p.chartsBaseUrl).toBe('string');
      expect(p.chartsBaseUrl.length).toBeGreaterThan(0);
    });

    it('an empty chartsBaseUrl also falls back to the lib default; a given one is passed on', async () => {
      make({ ...base(), chartsBaseUrl: '' });
      footer!.addEntityById('a1');
      footer!.addEntityById('a2');
      await footer!.openCompareModal();
      const fallback = openDashboardPopupEnergy.mock.calls[0][0].chartsBaseUrl;
      expect(fallback).toMatch(/^https:\/\//);
      footer!.destroy();
      store.clear();

      make({ ...base(), chartsBaseUrl: 'https://charts.test' });
      footer!.addEntityById('a1');
      footer!.addEntityById('a2');
      await footer!.openCompareModal();
      expect(openDashboardPopupEnergy.mock.calls[1][0].chartsBaseUrl).toBe('https://charts.test');
    });

    it('the ingestion token may come from the async getter', async () => {
      make({ ...base(), getIngestionToken: () => undefined, getIngestionTokenAsync: async () => 'late-token-test' });
      footer!.addEntityById('a1');
      footer!.addEntityById('a2');
      await footer!.openCompareModal();
      expect(openDashboardPopupEnergy.mock.calls[0][0].ingestionToken).toBe('late-token-test');
    });

    it('readings rule → readings modal with ingestion ids, sensor offsets, ideal range and a data fetcher', async () => {
      const fetchImpl = vi.fn(async (_url: string, _init?: any) => ({
        ok: true,
        status: 200,
        json: async () => [
          {
            id: 'ing-c1',
            consumption: [
              { timestamp: '2026-01-01T00:00:00.000Z', value: 21 },
              { timestamp: '2026-01-01T01:00:00.000Z', value: null },
              { timestamp: '2026-01-01T02:00:00.000Z', value: 22.5 },
            ],
          },
        ],
      }));
      make({ ...base(), fetchImpl, getIdealRange: () => ({ min: 18, max: 24 }) });
      footer!.addEntityById('c1');
      footer!.addEntityById('c2');
      await footer!.openCompareModal();
      expect(openDashboardPopupEnergy).not.toHaveBeenCalled();
      const p = openTemperatureComparisonModal.mock.calls[0][0];
      expect(p).toMatchObject({
        token: 'tb-jwt-test',
        granularity: 'hour',
        locale: 'pt-BR',
        temperatureMin: 18,
        temperatureMax: 24,
        customerName: 'Shopping Teste',
        startDate: '2026-01-01T00:00:00.000Z',
        endDate: '2026-01-02T00:00:00.000Z',
      });
      expect(p.devices).toEqual([
        expect.objectContaining({ id: 'c1', ingestionId: 'ing-c1', temperatureOffset: -1.5, temperatureMin: 18, temperatureMax: 24 }),
        expect.objectContaining({ id: 'c2', ingestionId: 'ing-c2', temperatureOffset: 0 }),
      ]);

      const start = Date.parse('2026-01-01T00:00:00.000Z');
      const end = Date.parse('2026-01-02T00:00:00.000Z');
      const series = await p.dataFetcher(p.devices[0], start, end);
      // Raw values (the modal applies the offset); the null point is dropped.
      expect(series).toEqual([
        { ts: Date.parse('2026-01-01T00:00:00.000Z'), value: 21 },
        { ts: Date.parse('2026-01-01T02:00:00.000Z'), value: 22.5 },
      ]);
      const [url, init] = fetchImpl.mock.calls[0];
      expect(url).toBe(
        `https://data.test/api/v1/telemetry/devices/ing-c1/${DOMAIN[CODE_C].comparison.readingType}` +
          `?startTime=${encodeURIComponent('2026-01-01T00:00:00.000Z')}` +
          `&endTime=${encodeURIComponent('2026-01-02T00:00:00.000Z')}&granularity=1h&deep=0`
      );
      expect(init.headers.Authorization).toBe('Bearer ing-token-test');
    });

    it('readings fetcher: a device without ingestion id reads the ThingsBoard timeseries', async () => {
      const key = DOMAIN[CODE_C].valueField;
      const fetchImpl = vi.fn(async (_url: string, _init?: any) => ({
        ok: true,
        status: 200,
        json: async () => ({ [key]: [{ ts: 1000, value: '19.5' }] }),
      }));
      devices.c3 = { id: 'c3', labelOrName: 'Sem ingestion', domain: CODE_C, value: 19, ingestionId: '' };
      make({ ...base(), fetchImpl });
      footer!.addEntityById('c1');
      footer!.addEntityById('c3');
      await footer!.openCompareModal();
      const p = openTemperatureComparisonModal.mock.calls[0][0];
      expect(p.devices[1].ingestionId).toBeUndefined();
      expect(await p.dataFetcher(p.devices[1], 1, 2)).toEqual([{ ts: 1000, value: 19.5 }]);
      const [url, init] = fetchImpl.mock.calls[0];
      expect(url).toContain(`https://tb.test/api/plugins/telemetry/DEVICE/c3/values/timeseries?keys=${key}`);
      expect(init.headers['X-Authorization']).toBe('Bearer tb-jwt-test');
    });

    it('readings: no device with ingestion id → no fetcher (the modal uses its own ThingsBoard fetch)', async () => {
      devices.c1.ingestionId = '';
      devices.c2.ingestionId = '';
      make({ ...base(), fetchImpl: vi.fn() });
      footer!.addEntityById('c1');
      footer!.addEntityById('c2');
      await footer!.openCompareModal();
      expect(openTemperatureComparisonModal.mock.calls[0][0].dataFetcher).toBeUndefined();
    });

    it('readings fetcher: API error and missing token are raised, never swallowed into fake data', async () => {
      const fetchImpl = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }));
      make({ ...base(), fetchImpl });
      footer!.addEntityById('c1');
      footer!.addEntityById('c2');
      await footer!.openCompareModal();
      const p = openTemperatureComparisonModal.mock.calls[0][0];
      await expect(p.dataFetcher(p.devices[0], 1, 2)).rejects.toThrow('503');
      footer!.destroy();
      store.clear();

      make({ ...base(), fetchImpl, getIngestionToken: () => undefined });
      footer!.addEntityById('c1');
      footer!.addEntityById('c2');
      await footer!.openCompareModal();
      const q = openTemperatureComparisonModal.mock.calls[1][0];
      await expect(q.dataFetcher(q.devices[0], 1, 2)).rejects.toThrow(/token/i);
    });
  });
});

describe('S10 — controller wiring (harness)', () => {
  let h: Harness;
  async function boot(options: Parameters<typeof loadController>[0] = {}, wait = 60) {
    h = loadController(options);
    await h.self.onInit();
    await h.flush(wait);
    return h;
  }
  afterEach(() => {
    h?.dispose();
    hideAlert();
  });

  it('the controller source carries no charts URL literal', () => {
    expect(CONTROLLER_SRC).not.toMatch(/graphs\.apps/);
    expect(CONTROLLER_SRC).not.toMatch(/chartsBaseUrl\s*\|\|\s*['"`]http/);
  });

  it('empty chartsBaseUrl setting → undefined (lib default); a configured one is passed on', async () => {
    await boot();
    expect(h.instances.footer.params.chartsBaseUrl).toBeUndefined();
    h.dispose();
    await boot({ settings: { chartsBaseUrl: 'https://charts.test' } });
    expect(h.instances.footer.params.chartsBaseUrl).toBe('https://charts.test');
  });

  it('hands the footer the descriptors, the hosts and the parity options', async () => {
    await boot();
    const p = h.instances.footer.params;
    expect(p.domainMap).toBe((window as any).MyIOUtils.DOMAIN);
    expect(Object.keys(p.domainMap)).toEqual(Object.keys(DOMAIN));
    expect(p.scrollArrows).toBe(true);
    expect(p.dataApiHost).toContain(DATA_URL);
    expect(p.tbBaseUrl).toBe(TB_URL);
    expect(typeof p.getIngestionTokenAsync).toBe('function');
    expect(typeof p.getIdealRange).toBe('function');
    expect(typeof p.getCustomerName).toBe('function');
  });

  it('measurement settings getter reads the orchestrator (live)', async () => {
    await boot();
    const p = h.instances.footer.params;
    expect(p.getMeasurementSettings()).toBeNull();
    (window as any).MyIOOrchestrator.measurementDisplaySettings = { any: 1 };
    expect(p.getMeasurementSettings()).toEqual({ any: 1 });
  });

  it('resolveDevice finds a dashboard device by id or ingestion id', async () => {
    await boot();
    const p = h.instances.footer.params;
    const items = (window as any).STATE.itemsBase as any[];
    expect(items.length).toBeGreaterThan(0);
    const it0 = items[0];
    expect(p.resolveDevice(it0.id)).toBe(it0);
    expect(p.resolveDevice(it0.ingestionId)).toBe(it0);
    expect(p.resolveDevice('nope')).toBeNull();
  });

  it('getDateRange follows the header period', async () => {
    await boot();
    const p = h.instances.footer.params;
    window.dispatchEvent(
      new CustomEvent('myio:update-date', {
        detail: { period: { startISO: '2026-02-01T00:00:00.000Z', endISO: '2026-02-10T00:00:00.000Z' } },
      })
    );
    expect(p.getDateRange()).toEqual({ start: '2026-02-01T00:00:00.000Z', end: '2026-02-10T00:00:00.000Z' });
  });

  it('real footer driven by the controller params: dashboard devices selected by group, compared per descriptor', async () => {
    await boot();
    const p = h.instances.footer.params;
    const items = (window as any).STATE.itemsBase as any[];
    const code = items[0].domain;
    const sameDomain = items.filter((it) => it.domain === code);
    expect(sameDomain.length).toBeGreaterThanOrEqual(2);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const store = makeIdStore();
    const openDashboardPopupEnergy = vi.fn();
    const openTemperatureComparisonModal = vi.fn();
    const footer = createFooterComponent({
      ...p,
      container,
      selectionStore: store as any,
      getIngestionToken: () => 'ing-token-test',
      getTbToken: () => 'tb-jwt-test',
      comparisonOpeners: { openDashboardPopupEnergy, openTemperatureComparisonModal },
    });
    try {
      const r = footer.addGroup({ group: 'col', domain: code, deviceIds: sameDomain.map((it) => it.id) });
      expect(r.added).toBe(sameDomain.length);
      expect(footer.getCurrentUnitType()).toBe(code);
      await footer.openCompareModal();
      const rule = DOMAIN[code].comparison;
      const opener = rule.modal === 'readings' ? openTemperatureComparisonModal : openDashboardPopupEnergy;
      expect(opener).toHaveBeenCalledTimes(1);
      if (rule.modal === 'consumption') {
        const call = openDashboardPopupEnergy.mock.calls[0][0];
        expect(call.readingType).toBe(rule.readingType);
        expect(call.dataSources.map((d: any) => d.id)).toEqual(sameDomain.map((it) => it.ingestionId));
      }
    } finally {
      footer.destroy();
      container.remove();
    }
  });
});
