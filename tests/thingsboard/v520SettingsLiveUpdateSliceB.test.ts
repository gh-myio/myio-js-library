/**
 * RFC-0243 fatia B (ED-1462) — MAIN_VIEW v-5.2.0: REMOVE (owner, AC-5), RESTATUS (AC-8),
 * MOVE-DOMAIN (AC-13), anotações ao vivo (AC-6) e o toast do fechamento do modal (O-7).
 *
 * Mesma técnica de v520SettingsLiveUpdate.test.ts: o bloco RFC-0243 é extraído entre os
 * marcadores e avaliado com `new Function`; a publicação real (`reemitLoadedDomains`) vem do
 * fonte. Fake timers + promessas controladas para a leitura do device movido (O-8b).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveGroup } from '../../src/utils/devices/deviceClassificationProfile';
import { calculateDeviceStatusWithRanges } from '../../src/utils/devices/deviceStatus.js';
import { settingsProfileDomain } from '../../src/components/premium-modals/settings/deviceSettingsEvents';
import { extractFunction, readControllerSource } from './helpers/extractControllerFunction';

const MAIN_SRC = readControllerSource('MAIN_VIEW').replace(/\r\n/g, '\n');
const EVT = 'myio:device-settings-changed';
const CLOSED = 'myio:settings-modal-closed';
const CUST = 'cust-A';
const KEY = (domain: string) => `${CUST}:${domain}:2026-12-01:2026-12-31:day`;

function extractBlock(): string {
  const start = MAIN_SRC.indexOf('// ── RFC-0243: Settings → dashboard ao vivo');
  const end = MAIN_SRC.indexOf('// ── fim RFC-0243');
  if (start < 0 || end < 0) throw new Error('RFC-0243 block markers not found in MAIN_VIEW');
  return MAIN_SRC.slice(start, end);
}

const LogHelper = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
let evaluations: any[] = [];

function evaluate(): any {
  // eslint-disable-next-line no-new-func
  const api = new Function(
    'window',
    'LogHelper',
    `${extractBlock()}\n${extractFunction(MAIN_SRC, 'buildGroupData')}\n` +
      'return { _applySettingsOverrides, _settingsCaptureContext, _settingsLiveBind, _settingsLiveDispose,' +
      ' _settingsLive, _settingsCountsInTotals, buildGroupData };'
  )(window, LogHelper);
  evaluations.push(api);
  return api;
}

/** _computeEnergyStatus + extractLimitsFromJSON do fonte (o mesmo código da primeira carga). */
function evaluateStatus(): (base: string, inputs: any) => string {
  // eslint-disable-next-line no-new-func
  return new Function(
    'window',
    `${extractFunction(MAIN_SRC, 'extractLimitsFromJSON')}\n${extractFunction(MAIN_SRC, '_computeEnergyStatus')}\n` +
      'return _computeEnergyStatus;'
  )(window);
}

type Deferred = { resolve: (v: any) => void; reject: (e: any) => void; promise: Promise<any> };
const deferred = (): Deferred => {
  let resolve!: (v: any) => void;
  let reject!: (e: any) => void;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { resolve, reject, promise };
};

function wire(api: any) {
  const published: { domain: string; pKey: string; items: any[] }[] = [];
  const requestSummary = vi.fn();
  const fetches: { domain: string; ingestionId: string; d: Deferred }[] = [];
  const state = { period: 'P1' };
  const emitProvide = (domain: string, pKey: string, items: any[], opts: any = {}) => {
    const out = api._applySettingsOverrides(domain, items, opts.settingsCtx);
    if (out === null) return;
    if (!out || (out.length === 0 && !opts.allowEmpty)) return;
    (window as any).MyIOOrchestratorData[domain] = { periodKey: pKey, items: out, allItems: out };
    published.push({ domain, pKey, items: out.map((i: any) => ({ ...i })) });
  };
  // eslint-disable-next-line no-new-func
  const reemitLoadedDomains = new Function(
    'window',
    'emitProvide',
    `${extractFunction(MAIN_SRC, 'reemitLoadedDomains')}\nreturn reemitLoadedDomains;`
  )(window, emitProvide);
  api._settingsLiveBind({
    reemit: (domains: string[], customerId: string, opts: unknown) => reemitLoadedDomains(domains, customerId, opts),
    hydrate: vi.fn(),
    requestSummary,
    computeEnergyStatus: evaluateStatus(),
    fetchDeviceValue: (domain: string, ingestionId: string) => {
      const d = deferred();
      fetches.push({ domain, ingestionId, d });
      return d.promise;
    },
    periodSig: () => state.period,
  });
  const hydrate = (domain: string, items: any[]) => {
    const ctx = api._settingsCaptureContext();
    emitProvide(domain, KEY(domain), items, { settingsCtx: ctx, allowEmpty: true });
  };
  const last = (domain: string) => [...published].reverse().find((p) => p.domain === domain);
  return { published, requestSummary, fetches, state, emitProvide, hydrate, last };
}

const energyItem = (over: Record<string, unknown> = {}) => ({
  id: 'tb-1',
  tbId: 'tb-1',
  ingestionId: 'ing-1',
  label: 'LOJA 112',
  entityLabel: 'LOJA 112',
  name: 'LOJA 112',
  entityName: '3F SCMAL LOJA112',
  deviceProfile: '3F_MEDIDOR',
  deviceType: '3F_MEDIDOR',
  identifier: 'L-112',
  gcdrDeviceId: 'aaaaaaaa-1111-2222-3333-444444444444',
  value: 120,
  deviceStatus: 'power_on',
  _baseConnectivityStatus: 'power_on',
  ...over,
});

const waterItem = (over: Record<string, unknown> = {}) => ({
  id: 'tb-w1',
  tbId: 'tb-w1',
  ingestionId: 'ing-w1',
  label: 'HIDRO 1',
  entityLabel: 'HIDRO 1',
  name: 'HIDRO 1',
  deviceProfile: 'HIDROMETRO',
  deviceType: 'HIDROMETRO',
  value: 30,
  deviceStatus: 'power_on',
  ...over,
});

function seed(data: Record<string, any[]>) {
  const out: Record<string, any> = {};
  for (const [domain, items] of Object.entries(data)) out[domain] = { periodKey: KEY(domain), items, allItems: items };
  (window as any).MyIOOrchestratorData = out;
}

const dispatch = (detail: Record<string, unknown>) =>
  window.dispatchEvent(
    new CustomEvent(EVT, { detail: { source: 'general', ts: Date.now(), dashboardCustomerId: CUST, ...detail } })
  );

const profileChange = (deviceId: string, from: string, to: string, domain = 'energy') =>
  dispatch({
    source: 'device-profile',
    domain,
    entities: [{ deviceId, changes: { deviceProfile: { from, to } } }],
  });

const ownerChange = (deviceId: string, to: string, from = CUST) =>
  dispatch({ source: 'owner', domain: 'energy', entities: [{ deviceId, changes: { ownerCustomerId: { from, to } } }] });

const toast = { info: vi.fn(), success: vi.fn(), warning: vi.fn(), error: vi.fn() };

beforeEach(() => {
  vi.useFakeTimers();
  evaluations = [];
  Object.values(toast).forEach((f) => f.mockReset());
  delete (window as any).__myioSettingsLiveHandlers;
  (window as any).MyIOLibrary = { MyIOToast: toast, resolveGroup, settingsProfileDomain };
  (window as any).MyIOUtils = {};
  (window as any).MyIOOrchestrator = {
    customerTB_ID: CUST,
    entityNameToLabelMap: new Map([['3F SCMAL LOJA112', 'LOJA 112']]),
    gcdrDeviceNameMap: new Map([
      ['aaaaaaaa-1111-2222-3333-444444444444', 'LOJA 112'],
      ['gcdr:aaaaaaaa', 'LOJA 112'],
    ]),
  };
});

afterEach(() => {
  for (const api of evaluations) api._settingsLiveDispose();
  delete (window as any).__myioSettingsLiveHandlers;
  delete (window as any).MyIOOrchestratorData;
  delete (window as any).MyIOOrchestrator;
  delete (window as any).MyIOLibrary;
  delete (window as any).MyIOUtils;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// REMOVE (AC-5)
// ---------------------------------------------------------------------------
describe('RFC-0243 B — REMOVE (owner trocado)', () => {
  it('último card do domínio (1 → 0): sai de cache e índices, publica vazio, requestSummary e toast', () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()] });
    const alarm = vi.fn();
    window.addEventListener('myio:orchestrated-devices-updated', alarm);

    ownerChange('tb-1', 'cust-B');
    vi.advanceTimersByTime(150);

    expect(h.published).toHaveLength(1);
    expect(h.published[0]).toMatchObject({ domain: 'energy', items: [] });
    expect((window as any).MyIOOrchestratorData.energy.allItems).toEqual([]);
    const orch = (window as any).MyIOOrchestrator;
    expect(orch.entityNameToLabelMap.has('3F SCMAL LOJA112')).toBe(false);
    expect(orch.gcdrDeviceNameMap.size).toBe(0);
    expect(h.requestSummary).toHaveBeenCalledTimes(1);
    expect(alarm).toHaveBeenCalledTimes(1);
    expect(toast.info).toHaveBeenCalledWith('LOJA 112 saiu deste dashboard (owner alterado)', 5000);
    window.removeEventListener('myio:orchestrated-devices-updated', alarm);
  });

  it('tombstone: a próxima hidratação DESTE dashboard não traz o device de volta (os outros ficam)', () => {
    const api = evaluate();
    const h = wire(api);
    const other = energyItem({ id: 'tb-2', tbId: 'tb-2', label: 'LOJA 2', entityName: 'X2', gcdrDeviceId: null });
    seed({ energy: [energyItem(), other] });
    ownerChange('tb-1', 'cust-B');
    vi.advanceTimersByTime(150);
    expect(h.last('energy')!.items.map((i) => i.id)).toEqual(['tb-2']);

    h.hydrate('energy', [energyItem(), { ...other }]);
    expect(h.last('energy')!.items.map((i) => i.id)).toEqual(['tb-2']);
  });

  it('tombstone é por customer: no dashboard do novo owner o device aparece', () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()] });
    ownerChange('tb-1', 'cust-B');
    vi.advanceTimersByTime(150);

    (window as any).MyIOOrchestrator.customerTB_ID = 'cust-B'; // troca de shopping no mesmo runtime
    h.emitProvide('energy', 'cust-B:energy:x', [energyItem()]);
    expect(h.published.at(-1)!.items.map((i: any) => i.id)).toEqual(['tb-1']);
  });

  it('owner volta para este dashboard: o tombstone sai e a próxima hidratação traz o device', () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()] });
    ownerChange('tb-1', 'cust-B');
    vi.advanceTimersByTime(150);
    ownerChange('tb-1', CUST, 'cust-B');
    vi.advanceTimersByTime(150);
    h.hydrate('energy', [energyItem()]);
    expect(h.last('energy')!.items.map((i) => i.id)).toEqual(['tb-1']);
  });

  it('owner trocado dentro do mesmo customer (sem saída) não remove nada', () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()] });
    ownerChange('tb-1', CUST, 'cust-Z');
    vi.advanceTimersByTime(150);
    expect(h.published).toHaveLength(0);
    expect((window as any).MyIOOrchestratorData.energy.allItems).toHaveLength(1);
    expect(toast.info).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// RESTATUS (AC-8)
// ---------------------------------------------------------------------------
const limits = (normalTop: number, alertTop: number) => ({
  limitsByInstantaneoustPowerType: [
    {
      telemetryType: 'consumption',
      itemsByDeviceType: [
        {
          deviceType: '3F_MEDIDOR',
          name: 'x',
          limitsByDeviceStatus: [
            { deviceStatusName: 'standBy', limitsValues: { baseValue: 0, topValue: 10 } },
            { deviceStatusName: 'normal', limitsValues: { baseValue: 10.01, topValue: normalTop } },
            { deviceStatusName: 'alert', limitsValues: { baseValue: normalTop + 0.01, topValue: alertTop } },
            { deviceStatusName: 'failure', limitsValues: { baseValue: alertTop + 0.01, topValue: 99999999 } },
          ],
        },
        {
          deviceType: 'ELEVADOR',
          name: 'e',
          limitsByDeviceStatus: [
            { deviceStatusName: 'standBy', limitsValues: { baseValue: 0, topValue: 50 } },
            { deviceStatusName: 'normal', limitsValues: { baseValue: 50.01, topValue: 400 } },
            { deviceStatusName: 'alert', limitsValues: { baseValue: 400.01, topValue: 900 } },
            { deviceStatusName: 'failure', limitsValues: { baseValue: 900.01, topValue: 99999999 } },
          ],
        },
      ],
    },
  ],
});
const TIGHT = limits(300, 2000); // 500 W → alerta
const LOOSE = limits(1000, 3000); // 500 W → normal

describe('RFC-0243 B — RESTATUS', () => {
  const statusInputs = () => ({ connectionStatus: 'online', consumption: 500, telemetryTimestamp: Date.now() - 60_000 });

  beforeEach(() => {
    (window as any).MyIOLibrary.calculateDeviceStatusWithRanges = calculateDeviceStatusWithRanges;
    (window as any).MyIOUtils = { mapInstantaneousPower: LOOSE, getDelayTimeConnectionInMins: () => 1440 };
  });

  it('primeira carga idêntica: _computeEnergyStatus ≡ a sequência inline anterior (matriz de entradas)', () => {
    const compute = evaluateStatus();
    // Oráculo: cópia literal da sequência que existia em createOrchestratorItem antes da extração
    // eslint-disable-next-line no-new-func
    const extractLimitsFromJSON = new Function(
      `${extractFunction(MAIN_SRC, 'extractLimitsFromJSON')}\nreturn extractLimitsFromJSON;`
    )();
    const legacy = (deviceStatus: string, meta: any, telemetryTimestamp: number | null) => {
      const deviceProfile = meta.deviceProfile || '';
      if (deviceStatus === 'power_on' && meta.consumption !== undefined) {
        const deviceMapLimits = meta.deviceMapInstaneousPower
          ? typeof meta.deviceMapInstaneousPower === 'string'
            ? JSON.parse(meta.deviceMapInstaneousPower)
            : meta.deviceMapInstaneousPower
          : null;
        const customerLimits = (window as any).MyIOUtils?.mapInstantaneousPower || null;
        const limitsToUse = deviceMapLimits || customerLimits;
        if (limitsToUse) {
          const profileForRanges = meta.deviceProfile || '3F_MEDIDOR';
          const ranges = extractLimitsFromJSON(limitsToUse, profileForRanges, 'consumption');
          if (ranges && typeof (window as any).MyIOLibrary?.calculateDeviceStatusWithRanges === 'function') {
            const delayMins = (window as any).MyIOUtils?.getDelayTimeConnectionInMins?.(deviceProfile) ?? 1440;
            deviceStatus = (window as any).MyIOLibrary.calculateDeviceStatusWithRanges({
              connectionStatus: meta.connectionStatus,
              lastConsumptionValue: meta.consumption,
              ranges: ranges,
              telemetryTimestamp: telemetryTimestamp,
              delayTimeConnectionInMins: delayMins,
            });
          }
        }
      }
      return deviceStatus;
    };

    const now = Date.now();
    let cases = 0;
    let refined = 0;
    for (const customerLimits of [null, LOOSE]) {
      for (const delay of [undefined, 30]) {
        (window as any).MyIOUtils = {
          mapInstantaneousPower: customerLimits,
          getDelayTimeConnectionInMins: (p: string) => (p === 'ELEVADOR' ? delay : undefined),
        };
        for (const base of ['power_on', 'offline', 'weak_connection', 'not_installed']) {
          for (const consumption of [undefined, null, 0, 5, 500, 1500, 5000, 'abc']) {
            for (const deviceLimits of [null, TIGHT, JSON.stringify(TIGHT), '']) {
              for (const profile of ['3F_MEDIDOR', 'ELEVADOR', 'FANCOIL', '', undefined]) {
                for (const ts of [now - 60_000, now - 3 * 3600_000, null]) {
                  for (const connectionStatus of ['online', 'offline', 'bad']) {
                    const meta = {
                      deviceProfile: profile,
                      consumption,
                      deviceMapInstaneousPower: deviceLimits,
                      connectionStatus,
                    };
                    const expected = legacy(base, meta, ts);
                    const got = compute(base, {
                      connectionStatus,
                      consumption,
                      telemetryTimestamp: ts,
                      deviceProfile: profile,
                      deviceMapInstaneousPower: deviceLimits,
                    });
                    expect(got).toBe(expected);
                    cases++;
                    if (expected !== base) refined++;
                  }
                }
              }
            }
          }
        }
      }
    }
    expect(cases).toBeGreaterThan(5000);
    expect(refined).toBeGreaterThan(100); // a matriz exercita o refinamento, não só o retorno direto
  });

  it('createOrchestratorItem usa _computeEnergyStatus e guarda o status base + entradas no item', () => {
    const body = extractFunction(MAIN_SRC, 'createOrchestratorItem');
    expect(body).toMatch(/deviceStatus = _computeEnergyStatus\(baseConnectivityStatus,/);
    expect(body).toMatch(/_baseConnectivityStatus: baseConnectivityStatus/);
    expect(body).toMatch(/_statusInputs: statusInputs/);
    expect(body).not.toMatch(/calculateDeviceStatusWithRanges\(/); // a sequência mora num lugar só
  });

  it('alerta → normal com a MESMA leitura quando os limites do device ficam mais largos', () => {
    const api = evaluate();
    const h = wire(api);
    const compute = evaluateStatus();
    const inputs = statusInputs();
    const start = compute('power_on', { ...inputs, deviceProfile: '3F_MEDIDOR', deviceMapInstaneousPower: TIGHT });
    expect(start).not.toBe('power_on');
    seed({ energy: [energyItem({ deviceStatus: start, deviceMapInstaneousPower: TIGHT, _statusInputs: inputs })] });

    dispatch({ entities: [{ deviceId: 'tb-1', changes: { deviceMapInstaneousPower: { from: TIGHT, to: LOOSE } } }] });
    vi.advanceTimersByTime(150);
    expect(h.last('energy')!.items[0]).toMatchObject({ deviceStatus: 'power_on', value: 120 });
  });

  it('offline continua offline (RESTATUS parte do status base)', () => {
    const api = evaluate();
    const h = wire(api);
    seed({
      energy: [
        energyItem({
          deviceStatus: 'offline',
          _baseConnectivityStatus: 'offline',
          deviceMapInstaneousPower: TIGHT,
          _statusInputs: statusInputs(),
        }),
      ],
    });
    dispatch({ entities: [{ deviceId: 'tb-1', changes: { deviceMapInstaneousPower: { from: TIGHT, to: LOOSE } } }] });
    vi.advanceTimersByTime(150);
    expect(h.last('energy')!.items[0].deviceStatus).toBe('offline');
  });

  it('override removido → cai no limite do customer', () => {
    const api = evaluate();
    const h = wire(api);
    const inputs = statusInputs();
    seed({ energy: [energyItem({ deviceStatus: 'warning', deviceMapInstaneousPower: TIGHT, _statusInputs: inputs })] });
    dispatch({ entities: [{ deviceId: 'tb-1', changes: { deviceMapInstaneousPower: { from: TIGHT, to: null } } }] });
    vi.advanceTimersByTime(150);
    expect(h.last('energy')!.items[0].deviceStatus).toBe('power_on'); // 500 W na faixa normal do customer
  });

  it('deviceProfile dentro de energia também recalcula (faixa do novo profile)', () => {
    const api = evaluate();
    const h = wire(api);
    (window as any).MyIOUtils.mapInstantaneousPower = limits(1000, 3000);
    seed({ energy: [energyItem({ deviceStatus: 'power_on', _statusInputs: statusInputs() })] });
    profileChange('tb-1', '3F_MEDIDOR', 'ELEVADOR'); // ELEVADOR: 500 W está no alerta (400..900)
    vi.advanceTimersByTime(150);
    const moved = h.last('energy')!.items[0];
    expect(moved.deviceProfile).toBe('ELEVADOR');
    expect(moved.deviceStatus).not.toBe('power_on');
  });

  it('a hidratação seguinte (linha antiga do TB) reaplica o override e o RESTATUS', () => {
    const api = evaluate();
    const h = wire(api);
    const inputs = statusInputs();
    seed({ energy: [energyItem({ deviceStatus: 'warning', deviceMapInstaneousPower: TIGHT, _statusInputs: inputs })] });
    const ctxBefore = api._settingsCaptureContext();
    dispatch({ entities: [{ deviceId: 'tb-1', changes: { deviceMapInstaneousPower: { from: TIGHT, to: LOOSE } } }] });
    vi.advanceTimersByTime(150);
    h.emitProvide(
      'energy',
      KEY('energy'),
      [energyItem({ deviceStatus: 'warning', deviceMapInstaneousPower: TIGHT, _statusInputs: inputs })],
      { settingsCtx: ctxBefore }
    );
    expect(h.last('energy')!.items[0].deviceStatus).toBe('power_on');
  });
});

// ---------------------------------------------------------------------------
// MOVE-DOMAIN (AC-13)
// ---------------------------------------------------------------------------
describe('RFC-0243 B — MOVE-DOMAIN', () => {
  // setTimeout(0) agendado DURANTE um tick do relógio falso vence em +1 ms (@sinonjs/fake-timers)
  const flushFetchStart = async () => {
    await vi.advanceTimersByTimeAsync(1);
  };

  it('energia → água com água carregada: sai da origem (1 → 0), entra pendente, lê o valor e publica', async () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()], water: [waterItem()] });

    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);

    expect(h.last('energy')!.items).toEqual([]);
    const pending = h.last('water')!.items.find((i) => i.id === 'tb-1');
    expect(pending).toMatchObject({
      deviceProfile: 'HIDROMETRO',
      value: null,
      _loading: true,
      _settingsPending: true,
      _settingsNoReading: false,
    });
    expect(h.requestSummary).toHaveBeenCalledTimes(1);

    await flushFetchStart();
    expect(h.fetches).toHaveLength(1);
    expect(h.fetches[0]).toMatchObject({ domain: 'water', ingestionId: 'ing-1' });
    h.fetches[0].d.resolve({ value: 42 });
    await vi.advanceTimersByTimeAsync(150);

    const ready = h.last('water')!.items.find((i) => i.id === 'tb-1');
    expect(ready).toMatchObject({ value: 42, _loading: false, _settingsPending: false, _settingsNoReading: false });
    expect(h.last('water')!.items.filter((i) => i.id === 'tb-1')).toHaveLength(1);
    expect(h.requestSummary).toHaveBeenCalledTimes(2);
  });

  it('pendente / "sem leitura" ficam fora de total e contagem (buildGroupData); a lista mantém o card', () => {
    const api = evaluate();
    const group = api.buildGroupData([
      { value: 10 },
      { value: 5, _settingsPending: true },
      { value: 0, _settingsNoReading: true },
      { value: 7 },
    ]);
    expect(group).toMatchObject({ total: 17, count: 2 });
    expect(group.items).toHaveLength(4);
    expect(api._settingsCountsInTotals({ value: 1 })).toBe(true);
    expect(api._settingsCountsInTotals({ value: 1, _settingsPending: true })).toBe(false);
  });

  it('sem série no novo domínio → "sem leitura" (fim do pendente, fora dos totais)', async () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()], water: [waterItem()] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    await flushFetchStart();
    h.fetches[0].d.resolve({ value: null });
    await vi.advanceTimersByTimeAsync(150);
    expect(h.last('water')!.items.find((i) => i.id === 'tb-1')).toMatchObject({
      value: null,
      _loading: false,
      _settingsPending: false,
      _settingsNoReading: true,
    });
  });

  it('leitura com erro também termina em "sem leitura" (sem spinner eterno)', async () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()], water: [waterItem()] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    await flushFetchStart();
    h.fetches[0].d.reject(new Error('500'));
    await vi.advanceTimersByTimeAsync(150);
    expect(h.last('water')!.items.find((i) => i.id === 'tb-1')._settingsNoReading).toBe(true);
  });

  it('água → energia (direção inversa), energia carregada', async () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem({ id: 'tb-2', tbId: 'tb-2' })], water: [waterItem()] });
    profileChange('tb-w1', 'HIDROMETRO', '3F_MEDIDOR', 'water');
    vi.advanceTimersByTime(150);
    expect(h.last('water')!.items).toEqual([]);
    expect(h.last('energy')!.items.map((i) => [i.id, !!i._settingsPending])).toEqual([
      ['tb-2', false],
      ['tb-w1', true],
    ]);
    await flushFetchStart();
    expect(h.fetches[0]).toMatchObject({ domain: 'energy', ingestionId: 'ing-w1' });
    h.fetches[0].d.resolve({ value: 77 });
    await vi.advanceTimersByTimeAsync(150);
    expect(h.last('energy')!.items.find((i) => i.id === 'tb-w1')).toMatchObject({ value: 77, deviceProfile: '3F_MEDIDOR' });
  });

  it('destino NÃO carregado: nada é publicado nele; a primeira hidratação dele injeta o device', async () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    expect(h.published.map((p) => p.domain)).toEqual(['energy']);
    await flushFetchStart();
    expect(h.fetches).toHaveLength(0);

    h.hydrate('water', [waterItem()]);
    expect(h.last('water')!.items.map((i) => i.id)).toEqual(['tb-w1', 'tb-1']);
    await flushFetchStart();
    expect(h.fetches).toHaveLength(1);
  });

  it('de-dup: a linha do alias no destino vence o item injetado (e encerra o MOVE)', async () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()], water: [waterItem()] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    await flushFetchStart();

    const aliasRow = waterItem({ id: 'tb-1', tbId: 'tb-1', ingestionId: 'ing-1', label: 'LOJA 112', value: 55 });
    h.hydrate('water', [waterItem(), aliasRow]);
    const rows = h.last('water')!.items.filter((i) => i.id === 'tb-1');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ value: 55 });
    expect(rows[0]._settingsInjected).toBeUndefined();
    expect(api._settingsLive.overrides.get(CUST).get('tb-1').has('__move')).toBe(false);

    // a leitura que estava em voo chega depois: descartada (o MOVE acabou)
    const before = h.published.length;
    h.fetches[0].d.resolve({ value: 1 });
    await vi.advanceTimersByTimeAsync(150);
    expect(h.published.length).toBe(before);
  });

  it('de-dup no sentido inverso: destino carregado com a linha do alias ANTES do MOVE → sem injeção', () => {
    const api = evaluate();
    const h = wire(api);
    const aliasRow = waterItem({ id: 'tb-1', tbId: 'tb-1', ingestionId: 'ing-1' });
    seed({ energy: [energyItem()], water: [waterItem(), aliasRow] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    // o device estava nas duas listas: a origem por hint de domínio; o destino mantém só a linha do alias
    expect(h.last('energy')!.items).toEqual([]);
    const rows = (window as any).MyIOOrchestratorData.water.allItems.filter((i: any) => i.id === 'tb-1');
    expect(rows).toHaveLength(1);
    expect(rows[0]._settingsInjected).toBeUndefined();
  });

  it('resposta tardia: o período mudou enquanto a leitura estava em voo → descartada', async () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()], water: [waterItem()] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    await flushFetchStart();
    const before = h.published.length;
    h.state.period = 'P2';
    h.fetches[0].d.resolve({ value: 99 });
    await vi.advanceTimersByTimeAsync(300);
    expect(h.published.length).toBe(before);
    expect(api._settingsLive.overrides.get(CUST).get('tb-1').get('__move').state).toBe('pending');
  });

  it('resposta tardia: owner trocado enquanto a leitura estava em voo → descartada, device fora', async () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()], water: [waterItem()] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    await flushFetchStart();
    ownerChange('tb-1', 'cust-B');
    vi.advanceTimersByTime(150);
    expect(h.last('water')!.items.map((i) => i.id)).toEqual(['tb-w1']);
    const before = h.published.length;
    h.fetches[0].d.resolve({ value: 99 });
    await vi.advanceTimersByTimeAsync(300);
    expect(h.published.length).toBe(before);
  });

  it('segundo MOVE antes do primeiro terminar: energia → água → temperatura; a leitura antiga é descartada', async () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()], water: [waterItem()], temperature: [] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    await flushFetchStart();
    expect(h.fetches).toHaveLength(1);

    profileChange('tb-1', 'HIDROMETRO', 'TERMOSTATO', 'water');
    vi.advanceTimersByTime(150);
    expect(h.last('water')!.items.map((i) => i.id)).toEqual(['tb-w1']);
    expect(h.last('temperature')!.items.map((i) => [i.id, i._settingsPending])).toEqual([['tb-1', true]]);
    await flushFetchStart();
    expect(h.fetches.map((f) => f.domain)).toEqual(['water', 'temperature']);

    h.fetches[0].d.resolve({ value: 1 }); // resposta do primeiro MOVE
    await vi.advanceTimersByTimeAsync(300);
    expect(h.last('temperature')!.items[0]._settingsPending).toBe(true);
    expect(h.last('water')!.items.map((i) => i.id)).toEqual(['tb-w1']);

    h.fetches[1].d.resolve({ value: 23.5 });
    await vi.advanceTimersByTimeAsync(150);
    expect(h.last('temperature')!.items[0]).toMatchObject({ value: 23.5, temperature: 23.5, _loading: false });
    // nenhuma hidratação posterior de energia ou água traz o device de volta
    h.hydrate('energy', [energyItem()]);
    h.hydrate('water', [waterItem()]);
    expect(h.last('energy')!.items).toEqual([]);
    expect(h.last('water')!.items.map((i) => i.id)).toEqual(['tb-w1']);
  });

  it('ida e volta: energia → água → energia devolve o device a energia (sem tombstone em energia)', async () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem()], water: [waterItem()] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    profileChange('tb-1', 'HIDROMETRO', '3F_MEDIDOR', 'water');
    vi.advanceTimersByTime(150);
    expect(h.last('water')!.items.map((i) => i.id)).toEqual(['tb-w1']);
    expect(h.last('energy')!.items.map((i) => i.id)).toEqual(['tb-1']);
    // a linha do alias de energia volta numa hidratação e vence o item injetado
    h.hydrate('energy', [energyItem({ value: 300 })]);
    expect(h.last('energy')!.items).toHaveLength(1);
    expect(h.last('energy')!.items[0]).toMatchObject({ value: 300, deviceProfile: '3F_MEDIDOR' });
  });
});

// ---------------------------------------------------------------------------
// Anotações (AC-6) e toast do fechamento (O-7)
// ---------------------------------------------------------------------------
describe('RFC-0243 B — anotações e fechamento do modal', () => {
  const doc = (annotations: any[]) => ({ schemaVersion: 1, annotations });

  it('PATCH de log_annotations publica o documento confirmado; `system` nunca chega ao card', () => {
    const api = evaluate();
    const h = wire(api);
    seed({ energy: [energyItem({ log_annotations: null })] });
    const confirmed = doc([
      { id: 'a1', type: 'observation', text: 'primeira', status: 'created' },
      { id: 's1', type: 'system', text: 'Identificador alterado', status: 'created' },
    ]);
    dispatch({ source: 'annotations', entities: [{ deviceId: 'tb-1', changes: { log_annotations: { to: confirmed } } }] });
    vi.advanceTimersByTime(150);
    const ann = h.last('energy')!.items[0].log_annotations;
    expect(ann.annotations.map((a: any) => a.id)).toEqual(['a1']);
    // nova hidratação com o documento antigo: o overlay vence até o TB confirmar
    h.hydrate('energy', [energyItem({ log_annotations: null })]);
    expect(h.last('energy')!.items[0].log_annotations.annotations.map((a: any) => a.id)).toEqual(['a1']);
  });

  it('modal fechado com o card movido fora da tela → toast "movido para Água → grupo"', () => {
    const api = evaluate();
    wire(api);
    seed({ energy: [energyItem()], water: [waterItem()] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    window.dispatchEvent(new CustomEvent(CLOSED, { detail: { deviceId: 'tb-1' } }));
    vi.advanceTimersByTime(600);
    expect(toast.info).toHaveBeenCalledTimes(1);
    expect(toast.info.mock.calls[0][0]).toMatch(/^LOJA 112 movido para Água/);
    // uma vez só: um segundo fechamento não repete
    window.dispatchEvent(new CustomEvent(CLOSED, { detail: { deviceId: 'tb-1' } }));
    vi.advanceTimersByTime(600);
    expect(toast.info).toHaveBeenCalledTimes(1);
  });

  it('card renderizado mas oculto pelo filtro → toast com "(oculto pelo filtro atual)"; visível → sem toast', () => {
    const api = evaluate();
    wire(api);
    seed({ energy: [energyItem()], water: [waterItem()] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    const card = document.createElement('div');
    card.className = 'device-card-centered';
    card.setAttribute('data-entity-id', 'tb-1');
    document.body.appendChild(card); // jsdom: getClientRects() vazio = não visível
    window.dispatchEvent(new CustomEvent(CLOSED, { detail: { deviceId: 'tb-1' } }));
    vi.advanceTimersByTime(600);
    expect(toast.info.mock.calls[0][0]).toMatch(/\(oculto pelo filtro atual\)$/);

    toast.info.mockReset();
    profileChange('tb-1', 'HIDROMETRO', '3F_MEDIDOR', 'water');
    vi.advanceTimersByTime(150);
    (card as any).getClientRects = () => [{}];
    window.dispatchEvent(new CustomEvent(CLOSED, { detail: { deviceId: 'tb-1' } }));
    vi.advanceTimersByTime(600);
    expect(toast.info).not.toHaveBeenCalled(); // o TELEMETRY rola até o card
  });

  it('dispose remove o listener do fechamento e cancela o toast pendente', () => {
    const api = evaluate();
    wire(api);
    seed({ energy: [energyItem()], water: [waterItem()] });
    profileChange('tb-1', '3F_MEDIDOR', 'HIDROMETRO');
    vi.advanceTimersByTime(150);
    window.dispatchEvent(new CustomEvent(CLOSED, { detail: { deviceId: 'tb-1' } }));
    api._settingsLiveDispose();
    vi.advanceTimersByTime(600);
    window.dispatchEvent(new CustomEvent(CLOSED, { detail: { deviceId: 'tb-1' } }));
    vi.advanceTimersByTime(600);
    expect(toast.info).not.toHaveBeenCalled();
  });
});
