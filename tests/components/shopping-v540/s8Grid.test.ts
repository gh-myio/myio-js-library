/**
 * v-5.4.0 widget migration — slice S8 (grid parity).
 * Plan: docs/plans/v540-widget-migration-plan.md
 *
 * Library tests run the real functions / the real grid component in jsdom (the card renderer is
 * a fake: `renderCardComponentV5` has its own tests). Controller tests use the harness. No
 * network: `fetch` is a spy and the modal functions are injected fakes.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportMapDomain } from '../../../src/utils/exportMapDomain';
import {
  buildFilterStats,
  buildGridCardEntity,
  buildQuickFilterGroups,
  countVisibleDeviceAlarms,
  createTelemetryGridShoppingComponent,
  formatGridTotal,
  matchesValueRange,
  profileFilterId,
  quickFilterTags,
  resolveCardType,
  resolveDeviceKind,
  resolveDomainIdealRange,
} from '../../../src/components/telemetry-grid-shopping';
import type { TelemetryDevice } from '../../../src/components/telemetry-grid-shopping';
import {
  friendlyCardActionError,
  openShoppingDeviceAction,
  resolveCardAction,
  resolveCardTbId,
} from '../../../src/components/shopping-dashboard';
import { setAnnotationBadges } from '../../../src/components/card-badges';
import { isOfflineAlarm } from '../../../src/services/alarm/AlarmServiceOrchestrator';
import { CONTROLLER_SRC, DEFAULT_DEVICES, loadController, type Harness } from './harness';

const DOMAIN = exportMapDomain() as Record<string, any>;
const [CODE_A, CODE_B, CODE_C] = Object.keys(DOMAIN); // accumulated, accumulated + tank rule, instant
const DESC_A = DOMAIN[CODE_A];
const DESC_B = DOMAIN[CODE_B];
const DESC_C = DOMAIN[CODE_C];
const TANK_PROFILE = DESC_B.deviceKinds.rules[0].profiles[0];
const THERMO_PROFILE = `${DESC_C.deviceKinds.rules[0].prefixes[0]}_EXTERNAL`;

const UUID = '11111111-2222-3333-4444-555555555555';

function dev(over: Partial<TelemetryDevice> & Record<string, unknown> = {}): TelemetryDevice & Record<string, unknown> {
  return {
    entityId: 'tb-1',
    ingestionId: 'ing-1',
    labelOrName: 'Loja 101',
    name: 'L101 raw',
    deviceIdentifier: 'L101',
    deviceType: '',
    deviceProfile: '3F_MEDIDOR',
    deviceStatus: 'online',
    connectionStatus: 'online',
    customerId: 'c-1',
    val: 10,
    gcdrDeviceId: 'g-1',
    ...over,
  } as TelemetryDevice & Record<string, unknown>;
}

// ── device kind / card entity ────────────────────────────────────────────────
describe('S8 — card entity by deviceProfile + descriptor', () => {
  it('descriptors declare the card binding', () => {
    expect(DESC_A.deviceKinds.default).toBe('meter');
    expect(DESC_B.deviceKinds.rules[0]).toMatchObject({ kind: 'tank' });
    expect(DESC_C).toMatchObject({ measureKind: 'instant', deviceKinds: { default: 'thermostat' } });
    expect(DESC_C.validRange).toEqual({ min: 15, max: 40 });
  });

  it('resolveDeviceKind: own rule, another domain rule, domain default, meter', () => {
    expect(resolveDeviceKind('3F_MEDIDOR', DESC_A, DOMAIN)).toBe('meter');
    expect(resolveDeviceKind(TANK_PROFILE.toLowerCase(), DESC_B, DOMAIN)).toBe('tank');
    expect(resolveDeviceKind('HIDROMETRO', DESC_B, DOMAIN)).toBe('meter');
    // a profile filed under another domain keeps its kind
    expect(resolveDeviceKind(THERMO_PROFILE, DESC_A, DOMAIN)).toBe('thermostat');
    expect(resolveDeviceKind('QUALQUER', DESC_C, DOMAIN)).toBe('thermostat');
    expect(resolveDeviceKind('QUALQUER', null, null)).toBe('meter');
  });

  it('meter: common fields, profile as the legacy icon field, no kind-specific fields', () => {
    const e = buildGridCardEntity(dev({ perc: 25, lastConnectTime: 111, lastActivityTime: 222, slaveId: '' }), {
      descriptor: DESC_A,
      domainMap: DOMAIN,
    });
    expect(e).toMatchObject({
      entityId: 'tb-1',
      labelOrName: 'LOJA 101',
      deviceType: '3F_MEDIDOR',
      deviceKind: 'meter',
      val: 10,
      perc: 25,
      entityType: 'DEVICE',
      deviceIdentifier: 'L101',
      slaveId: 'N/A',
      connectionStatusTime: 111,
      timeVal: 222,
      gcdrDeviceId: 'g-1',
    });
    expect('temperature' in e).toBe(false);
    expect('waterLevel' in e).toBe(false);
  });

  it('a device still loading has no share and no zero-reading', () => {
    const e = buildGridCardEntity(dev({ val: null, perc: 40, dataLoading: true }), { descriptor: DESC_A });
    expect(e).toMatchObject({ val: 0, perc: 0, dataLoading: true });
  });

  it('tank: level fields', () => {
    const e = buildGridCardEntity(dev({ deviceProfile: TANK_PROFILE, waterPercentage: 0.21, waterLevel: 3 }), {
      descriptor: DESC_B,
      domainMap: DOMAIN,
    });
    expect(e).toMatchObject({ deviceKind: 'tank', waterPercentage: 0.21, waterLevel: 3 });
  });

  it('thermostat: reading, ideal range, grid average; a missing reading is not zero', () => {
    const ctx = { descriptor: DESC_C, domainMap: DOMAIN, idealRange: { min: 20, max: 24 }, readings: { average: 22.5, count: 2 } };
    const ok = buildGridCardEntity(dev({ deviceProfile: THERMO_PROFILE, val: 23, perc: 50 }), ctx);
    expect(ok).toMatchObject({
      deviceKind: 'thermostat',
      temperature: 23,
      temperatureMin: 20,
      temperatureMax: 24,
      averageTemperature: 22.5,
      temperatureDeviceCount: 2,
      temperatureNoRecentReading: false,
      perc: 0,
    });
    const none = buildGridCardEntity(dev({ deviceProfile: THERMO_PROFILE, val: null }), ctx);
    expect(none).toMatchObject({ val: null, temperature: null, temperatureNoRecentReading: true });
    const offline = buildGridCardEntity(dev({ deviceProfile: THERMO_PROFILE, val: 23, deviceStatus: 'offline' }), ctx);
    expect(offline.temperature).toBeNull();
  });

  it('card type: the profile when the card knows it, the stand-in of the domain otherwise', () => {
    expect(resolveCardType('CHILLER', DESC_A)).toBe('CHILLER');
    // profiles the tree may file under a domain but the card table does not list
    for (const desc of [DESC_A, DESC_B, DESC_C]) {
      expect(desc.cardType).toBeTruthy();
      expect(resolveCardType('PERFIL_SO_DA_ARVORE', desc)).toBe(desc.cardType);
    }
    expect(resolveCardType(THERMO_PROFILE, DESC_C)).toBe(DESC_C.cardType);
    // without a descriptor nothing is guessed
    expect(resolveCardType('PERFIL_SO_DA_ARVORE', null)).toBe('PERFIL_SO_DA_ARVORE');
    expect(resolveCardType('', null)).toBe('N/A');

    const e = buildGridCardEntity(dev({ deviceProfile: THERMO_PROFILE, val: 23 }), { descriptor: DESC_C, domainMap: DOMAIN });
    // the classification authority (deviceProfile) is untouched; only the card's display type changes
    expect(e).toMatchObject({ cardType: DESC_C.cardType, deviceType: THERMO_PROFILE, deviceProfile: THERMO_PROFILE, deviceKind: 'thermostat' });
    // a manual-reading profile stays as it is (the card strips the suffix itself)
    expect(resolveCardType('PERFIL_SO_DA_ARVORE_MANUAL', DESC_A)).toBe('PERFIL_SO_DA_ARVORE_MANUAL');
    expect(buildGridCardEntity(dev(), { descriptor: DESC_A }).cardType).toBe('3F_MEDIDOR');
  });

  it('formatGridTotal: sum with the descriptor unit, device count for an instant domain', () => {
    expect(formatGridTotal(1234.5, 3, DESC_A)).toBe(`1.234,50 ${DESC_A.unit}`);
    expect(formatGridTotal(60, 1, DESC_C)).toBe('1 sensor');
    expect(formatGridTotal(60, 3, DESC_C)).toBe('3 sensores');
  });

  it('resolveDomainIdealRange: customer attributes, case-insensitive; null when absent', () => {
    const k = DESC_C.idealRangeKeys;
    expect(resolveDomainIdealRange({ [k.min.toLowerCase()]: '20', [k.max.toLowerCase()]: 24 }, DESC_C)).toEqual({ min: 20, max: 24 });
    expect(resolveDomainIdealRange({ [k.min]: 20 }, DESC_C)).toBeNull();
    expect(resolveDomainIdealRange({ [k.min]: 20, [k.max]: 24 }, DESC_A)).toBeNull();
  });
});

// ── filters ──────────────────────────────────────────────────────────────────
describe('S8 — filter-modal logic', () => {
  const LIST = [
    dev({ entityId: 'a', labelOrName: 'A', val: 100, deviceProfile: 'CHILLER' }),
    dev({ entityId: 'b', labelOrName: 'B', val: 0, deviceProfile: 'CHILLER', deviceStatus: 'offline' }),
    dev({ entityId: 'c', labelOrName: 'C', val: 50, deviceProfile: 'ELEVADOR', deviceStatus: 'weak_connection' }),
    dev({ entityId: 'd', labelOrName: 'D', val: 30, deviceProfile: 'ELEVADOR', deviceStatus: 'alert' }),
  ];

  it('quickFilterTags: one per group, the type is the deviceProfile', () => {
    expect(quickFilterTags(LIST[0], DESC_A)).toEqual(['online', 'normal', 'withConsumption', profileFilterId('CHILLER')]);
    expect(quickFilterTags(LIST[1], DESC_A)).toEqual(['offline', 'normal', 'noConsumption', profileFilterId('chiller')]);
    expect(quickFilterTags(LIST[2], DESC_A)[0]).toBe('weak');
    expect(quickFilterTags(LIST[3], DESC_A)[1]).toBe('alert');
    // instant domain: a zero reading is a reading; offline has none
    expect(quickFilterTags(dev({ val: 0 }), DESC_C)[2]).toBe('withConsumption');
    expect(quickFilterTags(dev({ val: 20, deviceStatus: 'offline' }), DESC_C)[2]).toBe('noConsumption');
  });

  it('buildQuickFilterGroups: counts, empty tabs dropped, "Tipo" from the profiles present', () => {
    const groups = buildQuickFilterGroups(LIST, DESC_A, { CHILLER: 'Chillers' });
    const byLabel = Object.fromEntries(groups.map((g) => [g.label, g.filters]));
    expect(byLabel['Conectividade'].map((t) => [t.id, t.count])).toEqual([['online', 2], ['weak', 1], ['offline', 1]]);
    expect(byLabel['Status'].map((t) => t.id)).toEqual(['normal', 'alert']);
    expect(byLabel['Consumo'].map((t) => [t.label, t.count])).toEqual([['Com consumo', 3], ['Sem consumo', 1]]);
    expect(byLabel['Tipo']).toEqual([
      { id: profileFilterId('CHILLER'), label: 'Chillers', count: 2 },
      { id: profileFilterId('ELEVADOR'), label: 'ELEVADOR', count: 2 },
    ]);
    expect(buildQuickFilterGroups(LIST, DESC_C).some((g) => g.label === 'Leitura')).toBe(true);
  });

  it('matchesValueRange: open ends', () => {
    expect(matchesValueRange('50', '', '')).toBe(true);
    expect(matchesValueRange('50', '60', '')).toBe(false);
    expect(matchesValueRange('50', '10', '50')).toBe(true);
    expect(matchesValueRange('50', '', '49.9')).toBe(false);
  });

  it('buildFilterStats: average, top / bottom / near average, shares', () => {
    const s = buildFilterStats(LIST, DESC_A);
    expect(s).toMatchObject({ instant: false, count: 4, total: 180, average: 45, title: 'Resumo de Consumo' });
    expect(s.top.map((r) => r.name)).toEqual(['A', 'C', 'D']);
    expect(s.bottom.map((r) => r.name)).toEqual(['B', 'D', 'C']);
    expect(s.nearAverage[0].name).toBe('C');
    expect(s.top[0].share).toBe('55,56%');
    expect(s.missing).toEqual([]);
  });

  it('buildFilterStats (instant): offline / no reading stay out of the figures', () => {
    const s = buildFilterStats(
      [dev({ labelOrName: 'T1', val: 20 }), dev({ labelOrName: 'T2', val: 30 }), dev({ labelOrName: 'T3', val: 99, deviceStatus: 'offline' }), dev({ labelOrName: 'T4', val: null })],
      DESC_C
    );
    expect(s).toMatchObject({ instant: true, count: 2, average: 25, total: 0 });
    expect(s.top.map((r) => r.name)).toEqual(['T2', 'T1']);
    expect(s.top[0].share).toBe('');
    expect(s.missing.map((r) => [r.name, r.text])).toEqual([['T3', 'sem leitura'], ['T4', 'sem leitura']]);
  });

  it('countVisibleDeviceAlarms: offline alarms only count when the dashboard shows them', () => {
    const alarms = [{ title: 'Alta', alarmType: 'threshold' }, { title: 'DEVICE OFFLINE', alarmType: 'connectivity' }];
    const orchestrator = { getAlarmCountForDevice: () => alarms.length, getAlarmsForDevice: () => alarms };
    const isOffline = (a: unknown) => isOfflineAlarm(a as any);
    expect(countVisibleDeviceAlarms('g-1', { orchestrator, showOffline: false, isOffline })).toBe(1);
    expect(countVisibleDeviceAlarms('g-1', { orchestrator, showOffline: true, isOffline })).toBe(2);
    expect(countVisibleDeviceAlarms('', { orchestrator, isOffline })).toBe(0);
    expect(countVisibleDeviceAlarms('g-1', { orchestrator: null, isOffline })).toBe(0);
  });
});

// ── card action routing ──────────────────────────────────────────────────────
describe('S8 — card action routing by profile', () => {
  const openers = () => ({
    openDashboardPopupEnergy: vi.fn(),
    openDashboardPopupWaterTank: vi.fn(),
    openTemperatureModal: vi.fn(),
    openDashboardPopupReport: vi.fn(),
    openDashboardPopupSettings: vi.fn(),
  });
  const baseCtx = (code: string, o: ReturnType<typeof openers>, over: Record<string, unknown> = {}) => ({
    domainCode: code,
    domainDescriptor: DOMAIN[code],
    domainMap: DOMAIN,
    period: { startISO: '2026-11-01T03:00:00.000Z', endISO: '2026-11-30T03:00:00.000Z' },
    tbBaseUrl: 'https://tb.test',
    dataApiHost: 'https://data.test/api/v1',
    getTbToken: () => 'jwt-test',
    getIngestionToken: async () => 'ing-token-test',
    credentials: { clientId: 'cid-test', clientSecret: 'secret-test' },
    toast: { error: vi.fn() },
    openers: o,
    ...over,
  });
  const jsonRes = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });

  it('resolveCardAction: target per kind', () => {
    const t = (profile: string, action: string, code: string) =>
      resolveCardAction({ deviceProfile: profile }, action, { domainDescriptor: DOMAIN[code], domainMap: DOMAIN })?.target;
    expect(t('3F_MEDIDOR', 'dashboard', CODE_A)).toBe('consumption-dashboard');
    expect(t('3F_MEDIDOR', 'report', CODE_A)).toBe('consumption-report');
    expect(t(TANK_PROFILE, 'dashboard', CODE_B)).toBe('level-dashboard');
    expect(t(TANK_PROFILE, 'report', CODE_B)).toBe('level-report');
    expect(t(THERMO_PROFILE, 'dashboard', CODE_C)).toBe('reading-dashboard');
    expect(t(THERMO_PROFILE, 'report', CODE_C)).toBe('reading-report');
    expect(t('QUALQUER', 'settings', CODE_C)).toBe('settings');
    expect(t('3F_MEDIDOR', 'apagar', CODE_A)).toBeUndefined();
  });

  it('meter dashboard → consumption modal with the domain code as reading type', async () => {
    const o = openers();
    const r = await openShoppingDeviceAction('dashboard', dev(), baseCtx(CODE_A, o, { canShowDemandButtons: true }) as any);
    expect(r).toEqual({ ok: true, target: 'consumption-dashboard' });
    expect(o.openDashboardPopupEnergy).toHaveBeenCalledTimes(1);
    expect(o.openDashboardPopupEnergy.mock.calls[0][0]).toMatchObject({
      deviceId: 'tb-1',
      readingType: CODE_A,
      deviceProfile: '3F_MEDIDOR',
      canShowDemandButtons: true,
      startDate: '2026-11-01T03:00:00.000Z',
      tbJwtToken: 'jwt-test',
      ingestionToken: 'ing-token-test',
      clientId: 'cid-test',
    });
    expect(o.openTemperatureModal).not.toHaveBeenCalled();
    expect(o.openDashboardPopupWaterTank).not.toHaveBeenCalled();
  });

  it('tank dashboard → level modal (fraction → %, clamped) with the descriptor keys', async () => {
    const o = openers();
    await openShoppingDeviceAction('dashboard', dev({ deviceProfile: TANK_PROFILE, waterPercentage: 1.2 }), baseCtx(CODE_B, o) as any);
    expect(o.openDashboardPopupEnergy).not.toHaveBeenCalled();
    const p = o.openDashboardPopupWaterTank.mock.calls[0][0];
    expect(p).toMatchObject({ deviceId: 'tb-1', deviceType: TANK_PROFILE, tbJwtToken: 'jwt-test', currentLevelClamped: 100 });
    expect(p.currentLevel).toBeCloseTo(120);
    expect(p.telemetryKeys).toEqual(DESC_B.deviceKinds.rules[0].telemetryKeys);
    expect(p.startTs).toBe(new Date('2026-11-01T03:00:00.000Z').getTime());
  });

  it('thermostat dashboard → reading modal; series from the Data Apps API (descriptor value source)', async () => {
    const o = openers();
    const fetchImpl = vi.fn(async () =>
      jsonRes([{ id: 'ing-1', consumption: [{ timestamp: '2026-11-01T10:00:00.000Z', value: 22 }, { timestamp: 'x', value: 1 }] }])
    );
    await openShoppingDeviceAction(
      'dashboard',
      dev({ deviceProfile: THERMO_PROFILE, val: 23.4, temperatureOffset: -1 }),
      baseCtx(CODE_C, o, { idealRange: { min: 20, max: 24 }, fetchImpl }) as any
    );
    const p = o.openTemperatureModal.mock.calls[0][0];
    expect(p).toMatchObject({
      token: 'jwt-test',
      deviceId: 'tb-1',
      currentTemperature: 23.4,
      temperatureMin: 20,
      temperatureMax: 24,
      temperatureOffset: -1,
      granularity: 'hour',
    });
    expect(typeof p.dataFetcher).toBe('function');
    const series = await p.dataFetcher(1, 2);
    expect(series).toEqual([{ ts: new Date('2026-11-01T10:00:00.000Z').getTime(), value: 22 }]);
    const url = String(fetchImpl.mock.calls[0][0]);
    expect(url.startsWith(`https://data.test/api/v1/telemetry/devices/ing-1/${CODE_C}?`)).toBe(true);
    expect((fetchImpl.mock.calls[0] as any[])[1].headers.Authorization).toBe('Bearer ing-token-test');
  });

  it('thermostat without a reading opens with a null current value', async () => {
    const o = openers();
    await openShoppingDeviceAction('dashboard', dev({ deviceProfile: THERMO_PROFILE, val: 23, deviceStatus: 'offline' }), baseCtx(CODE_C, o) as any);
    expect(o.openTemperatureModal.mock.calls[0][0].currentTemperature).toBeNull();
  });

  it('meter report needs an ingestion token', async () => {
    const o = openers();
    const ok = await openShoppingDeviceAction('report', dev(), baseCtx(CODE_A, o) as any);
    expect(ok.ok).toBe(true);
    expect(o.openDashboardPopupReport.mock.calls[0][0]).toMatchObject({
      ingestionId: 'ing-1',
      identifier: 'L101',
      label: 'Loja 101',
      domain: CODE_A,
      api: { ingestionToken: 'ing-token-test', dataApiBaseUrl: 'https://data.test/api/v1' },
    });
    const ctx = baseCtx(CODE_A, openers(), { getIngestionToken: async () => null });
    const none = await openShoppingDeviceAction('report', dev(), ctx as any);
    expect(none).toMatchObject({ ok: false, reason: 'no-ingestion-token' });
    expect((ctx.toast as any).error).toHaveBeenCalledWith('Credenciais ainda carregando. Tente novamente em instantes.');
  });

  it('thermostat report: Data Apps series with the offset added and invalid readings dropped', async () => {
    const o = openers();
    const fetchImpl = vi.fn(async () =>
      jsonRes({
        id: 'ing-1',
        consumption: [
          { timestamp: '2026-11-01T10:00:00.000Z', value: 22 }, // 24 with offset
          { timestamp: '2026-11-01T11:00:00.000Z', value: 99 }, // sensor fault
          { timestamp: '2026-11-01T12:00:00.000Z', value: 12 }, // 14 → below the valid range
        ],
      })
    );
    await openShoppingDeviceAction(
      'report',
      dev({ deviceProfile: THERMO_PROFILE, temperatureOffset: 2 }),
      baseCtx(CODE_C, o, { fetchImpl, idealRange: { min: 20, max: 24 } }) as any
    );
    const p = o.openDashboardPopupReport.mock.calls[0][0];
    expect(p).toMatchObject({ domain: CODE_C, temperatureOffset: 2, temperatureIdealRange: { min: 20, max: 24 }, ingestionId: 'ing-1' });
    const hourly = await p.fetcher({ startISO: '2026-11-01T00:00:00Z', endISO: '2026-11-02T00:00:00Z', granularity: '1h' });
    expect(hourly).toEqual([{ deviceId: 'ing-1', consumption: [{ timestamp: '2026-11-01T10:00:00.000Z', value: 24 }] }]);
    const daily = await p.fetcher({ startISO: '2026-11-01T00:00:00Z', endISO: '2026-11-02T00:00:00Z', granularity: '1d' });
    expect(daily[0].consumption[0].timestamp).toBe('2026-11-01T00:00:00-03:00');
  });

  it('thermostat report without ingestionId: nothing opens, the user is told', async () => {
    const o = openers();
    const ctx = baseCtx(CODE_C, o);
    const r = await openShoppingDeviceAction('report', dev({ deviceProfile: THERMO_PROFILE, ingestionId: '' }), ctx as any);
    expect(r).toMatchObject({ ok: false, reason: 'no-ingestion-id' });
    expect(o.openDashboardPopupReport).not.toHaveBeenCalled();
    expect((ctx.toast as any).error).toHaveBeenCalledTimes(1);
  });

  it('tank report: level from the ThingsBoard timeseries (fraction → %), descriptor report domain', async () => {
    const o = openers();
    const rule = DESC_B.deviceKinds.rules[0];
    const fetchImpl = vi.fn(async () => jsonRes({ [rule.levelKey]: [{ ts: 1762000000000, value: '0.5' }, { ts: 'x', value: 1 }] }));
    await openShoppingDeviceAction('report', dev({ deviceProfile: TANK_PROFILE, entityId: UUID }), baseCtx(CODE_B, o, { fetchImpl }) as any);
    const p = o.openDashboardPopupReport.mock.calls[0][0];
    expect(p).toMatchObject({ domain: rule.reportDomain, deviceId: UUID });
    const rows = await p.fetcher({ startISO: '2026-11-01T00:00:00Z', endISO: '2026-11-02T00:00:00Z', granularity: '1h' });
    expect(rows[0].consumption).toEqual([{ timestamp: new Date(1762000000000).toISOString(), value: 50 }]);
    const url = String(fetchImpl.mock.calls[0][0]);
    expect(url).toContain(`https://tb.test/api/plugins/telemetry/DEVICE/${UUID}/values/timeseries?keys=${rule.levelKey}`);
    expect((fetchImpl.mock.calls[0] as any[])[1].headers['X-Authorization']).toBe('Bearer jwt-test');
  });

  it('settings: needs a ThingsBoard id; deep link set while open and restored on close / save', async () => {
    expect(resolveCardTbId({ entityId: UUID, gcdrDeviceId: 'g-1' })).toBe(UUID);
    expect(resolveCardTbId({ entityId: 'g-1', gcdrDeviceId: 'g-1' })).toBeNull();
    expect(resolveCardTbId({ entityId: UUID, gcdrDeviceId: UUID })).toBeNull();

    const o = openers();
    const noId = baseCtx(CODE_A, o);
    const r = await openShoppingDeviceAction('settings', dev({ entityId: 'g-1' }), noId as any);
    expect(r).toMatchObject({ ok: false, reason: 'no-tb-id' });
    expect(o.openDashboardPopupSettings).not.toHaveBeenCalled();

    const setSettingsDeepLink = vi.fn();
    const fetchImpl = vi.fn(async () => jsonRes([{ key: 'master_admin_password', value: 'placeholder-not-a-secret' }]));
    const ctx = baseCtx(CODE_A, o, {
      setSettingsDeepLink,
      fetchImpl,
      customerTbId: 'tb-customer-1',
      isSuperAdmin: true,
      userEmail: 'ops@cliente.com',
      alarms: { bundle: { b: 1 }, customerAlarms: [{ id: 'a1' }] },
    });
    const ok = await openShoppingDeviceAction('settings', dev({ entityId: UUID }), ctx as any);
    expect(ok).toEqual({ ok: true, target: 'settings' });
    expect(setSettingsDeepLink).toHaveBeenNthCalledWith(1, UUID);
    const p = o.openDashboardPopupSettings.mock.calls[0][0];
    expect(p).toMatchObject({
      deviceId: UUID,
      jwtToken: 'jwt-test',
      domain: CODE_A,
      deviceProfile: '3F_MEDIDOR',
      deviceType: '3F_MEDIDOR',
      customerId: 'tb-customer-1',
      superadmin: true,
      userEmail: 'ops@cliente.com',
      gcdrDeviceId: 'g-1',
      prefetchedBundle: { b: 1 },
      masterAdminPassword: 'placeholder-not-a-secret',
    });
    expect(String(fetchImpl.mock.calls[0][0])).toContain('/CUSTOMER/tb-customer-1/values/attributes/SERVER_SCOPE?keys=master_admin_password');
    p.onClose();
    expect(setSettingsDeepLink).toHaveBeenLastCalledWith(null);
    p.onSaved();
    expect(setSettingsDeepLink).toHaveBeenCalledTimes(3);
  });

  it('never throws: no auth, missing modal, modal error', async () => {
    const o = openers();
    const noAuth = baseCtx(CODE_A, o, { getTbToken: () => null });
    expect(await openShoppingDeviceAction('dashboard', dev(), noAuth as any)).toMatchObject({ ok: false, reason: 'no-auth' });

    const missing = baseCtx(CODE_A, {} as any);
    expect(await openShoppingDeviceAction('dashboard', dev(), missing as any)).toMatchObject({ ok: false, reason: 'unavailable' });

    o.openDashboardPopupEnergy.mockImplementation(() => {
      throw new Error('Device not found');
    });
    const failing = baseCtx(CODE_A, o);
    expect(await openShoppingDeviceAction('dashboard', dev(), failing as any)).toMatchObject({ ok: false, reason: 'error' });
    expect((failing.toast as any).error).toHaveBeenCalledWith(friendlyCardActionError(new Error('Device not found')));
    expect(friendlyCardActionError(new Error('token expired'))).toMatch(/Sessão expirada/);

    expect(await openShoppingDeviceAction('apagar', dev(), failing as any)).toMatchObject({ ok: false, reason: 'unknown-action' });
  });
});

// ── annotation badges (card-badges) ──────────────────────────────────────────
describe('S8 — annotation indicator', () => {
  it('one badge per type with active annotations; archived and system ignored; idempotent', () => {
    const card = document.createElement('div');
    const tooltip = { show: vi.fn(), startDelayedHide: vi.fn() };
    const list = [
      { type: 'pending', status: 'created', text: '<b>x</b>', createdAt: '2026-11-01T00:00:00Z', createdBy: { name: 'Ana' } },
      { type: 'pending', status: 'modified', text: 'y', createdAt: '2026-11-02T00:00:00Z' },
      { type: 'observation', status: 'archived', text: 'z' },
      { type: 'system', status: 'created', text: 's' },
      { type: 'maintenance', status: 'created', text: 'm' },
    ];
    setAnnotationBadges(card, list, { deviceLabel: 'Loja 101', tooltip });
    setAnnotationBadges(card, list, { deviceLabel: 'Loja 101', tooltip });
    expect(card.querySelectorAll('.annotation-type-badges')).toHaveLength(1);
    const badges = [...card.querySelectorAll<HTMLElement>('.annotation-type-badge')];
    expect(badges.map((b) => b.dataset.annotationType)).toEqual(['pending', 'maintenance']);
    expect(badges[0].querySelector('.annotation-type-badge__count')!.textContent).toBe('2');

    badges[0].dispatchEvent(new Event('mouseenter'));
    const shown = tooltip.show.mock.calls[0][1];
    expect(shown.title).toBe('Pendência - Loja 101');
    expect(shown.content).toContain('&lt;b&gt;x&lt;/b&gt;');
    badges[0].dispatchEvent(new Event('mouseleave'));
    expect(tooltip.startDelayedHide).toHaveBeenCalledTimes(1);

    setAnnotationBadges(card, [{ type: 'pending', status: 'archived' }]);
    expect(card.querySelector('.annotation-type-badges')).toBeNull();
  });
});

// ── the grid component ───────────────────────────────────────────────────────
describe('S8 — grid component (real, fake card renderer)', () => {
  const grids: Array<{ destroy(): void }> = [];
  let renderCard: ReturnType<typeof vi.fn>;

  function mount(params: Record<string, unknown> = {}, devices: TelemetryDevice[] = []) {
    renderCard = vi.fn((opts: any) => {
      const el = document.createElement('div');
      el.className = 'fake-card';
      el.textContent = opts.entityObject.labelOrName;
      return { 0: el, destroy: vi.fn() };
    });
    (window as any).MyIOLibrary = { renderCardComponentV5: renderCard };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const grid = createTelemetryGridShoppingComponent({
      container,
      domain: CODE_A as any,
      context: 'col-1' as any,
      labelWidget: 'Coluna 1',
      devices,
      ...params,
    } as any);
    grids.push({ destroy: () => { grid.destroy(); container.remove(); } });
    return { grid, container };
  }
  const modal = () => document.querySelector('#filterModal') as HTMLElement;
  const rows = () => [...modal().querySelectorAll<HTMLElement>('#deviceChecklist .check-item')];
  const shown = () => rows().filter((r) => r.style.display !== 'none').map((r) => r.dataset.deviceId);
  const cardIds = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.card-wrapper')].map((w) => w.dataset.entityId);
  const DEVICES = [
    dev({ entityId: 'a', gcdrDeviceId: 'g-a', labelOrName: 'Alfa', val: 100, deviceProfile: 'CHILLER' }),
    dev({ entityId: 'b', gcdrDeviceId: 'g-b', labelOrName: 'Beta', val: 0, deviceProfile: 'CHILLER', deviceStatus: 'offline' }),
    dev({ entityId: 'c', gcdrDeviceId: 'g-c', labelOrName: 'Gama', val: 50, deviceProfile: 'ELEVADOR' }),
  ];
  const ENHANCED = { domainDescriptor: DESC_A, domainMap: DOMAIN, enhancedFilters: true };

  afterEach(() => {
    grids.splice(0).forEach((g) => g.destroy());
    delete (window as any).MyIOLibrary;
    delete (window as any).AlarmServiceOrchestrator;
    delete (window as any).AnnotationServiceOrchestrator;
    delete (window as any).MyIOOrchestrator;
    vi.restoreAllMocks();
  });

  it('without the new options nothing changes: plain modal, the device goes in as it is', () => {
    const { container } = mount({}, DEVICES);
    expect(modal().querySelector('#quickFilterTabs')).toBeNull();
    expect(modal().querySelector('#alarmFilterSelect')).toBeNull();
    const entity = renderCard.mock.calls[0][0].entityObject;
    expect(entity.labelOrName).toBe('Alfa');
    expect('deviceKind' in entity).toBe(false);
    expect(container.querySelector('#shopsTotal')!.textContent).toContain('150,00');
  });

  it('with a descriptor: built entity, descriptor total, actions hand back the grid device', () => {
    const onCardAction = vi.fn();
    const { container } = mount({ ...ENHANCED, onCardAction }, DEVICES);
    const first = renderCard.mock.calls[0][0];
    expect(first.entityObject).toMatchObject({ labelOrName: 'ALFA', deviceKind: 'meter', deviceType: 'CHILLER' });
    expect(container.querySelector('#shopsTotal')!.textContent).toBe(`150,00 ${DESC_A.unit}`);
    first.handleActionSettings(first.entityObject);
    expect(onCardAction).toHaveBeenCalledWith('settings', expect.objectContaining({ entityId: 'a', labelOrName: 'Alfa' }));
  });

  it('instant domain: the header counts devices and the cards get the grid average', () => {
    const { container } = mount(
      { domain: CODE_C, domainDescriptor: DESC_C, domainMap: DOMAIN, getIdealRange: () => ({ min: 20, max: 24 }) },
      [dev({ entityId: 't1', val: 20, deviceProfile: THERMO_PROFILE }), dev({ entityId: 't2', val: 30, deviceProfile: THERMO_PROFILE })]
    );
    expect(container.querySelector('#shopsTotal')!.textContent).toBe('2 sensores');
    expect(renderCard.mock.calls[0][0].entityObject).toMatchObject({ averageTemperature: 25, temperatureDeviceCount: 2, temperatureMin: 20 });
  });

  it('enhanced modal: quick filter by profile + range + apply → the grid shows what was filtered', () => {
    const { grid, container } = mount(ENHANCED, DEVICES);
    grid.openFilterModal();
    expect(rows()).toHaveLength(3);
    expect(modal().querySelector('#filterStatsCard')!.textContent).toContain('Resumo de Consumo');
    const tab = modal().querySelector<HTMLElement>(`.filter-tab[data-filter="${profileFilterId('CHILLER')}"]`)!;
    expect(tab.textContent).toContain('CHILLER (2)');
    tab.click();
    expect(shown()).toEqual(['a', 'b']);

    const min = modal().querySelector<HTMLInputElement>('#consMin')!;
    min.value = '10';
    min.dispatchEvent(new Event('input'));
    expect(shown()).toEqual(['a']);

    modal().querySelector<HTMLElement>('#applyFilters')!.click();
    expect(cardIds(container)).toEqual(['a']);
    expect(grid.getFilterState().selectedDeviceIds).toEqual(['a']);

    grid.openFilterModal();
    modal().querySelector<HTMLElement>('#resetFilters')!.click();
    expect(cardIds(container)).toEqual(['a', 'c', 'b']);
  });

  it('enhanced modal: search combines with the quick filter', () => {
    const { grid } = mount(ENHANCED, DEVICES);
    grid.openFilterModal();
    modal().querySelector<HTMLElement>(`.filter-tab[data-filter="${profileFilterId('CHILLER')}"]`)!.click();
    const search = modal().querySelector<HTMLInputElement>('#filterDeviceSearch')!;
    search.value = 'bet';
    search.dispatchEvent(new Event('input'));
    expect(shown()).toEqual(['b']);
  });

  const withAlarms = (showOffline = false) => {
    const byDevice: Record<string, any[]> = {
      'g-a': [{ title: 'Alta', alarmType: 'threshold' }],
      'g-b': [{ title: 'DEVICE OFFLINE', alarmType: 'connectivity' }],
    };
    (window as any).AlarmServiceOrchestrator = {
      getAlarmCountForDevice: (id: string) => (byDevice[id] || []).length,
      getAlarmsForDevice: (id: string) => byDevice[id] || [],
    };
    (window as any).MyIOOrchestrator = { showOfflineAlarms: showOffline };
  };
  const badged = (c: HTMLElement) =>
    [...c.querySelectorAll<HTMLElement>('.card-wrapper')].filter((w) => w.querySelector('.myio-alarm-badge')).map((w) => w.dataset.entityId);

  it('per-card offline rule: an offline-only alarm shows no badge until the dashboard shows offline alarms', () => {
    withAlarms();
    const { container } = mount({ ...ENHANCED, respectOfflineAlarmRule: true }, DEVICES);
    expect(badged(container)).toEqual(['a']);
    (window as any).MyIOOrchestrator.showOfflineAlarms = true;
    window.dispatchEvent(new CustomEvent('myio:offline-alarms-toggle', { detail: { show: true } }));
    expect(badged(container).sort()).toEqual(['a', 'b']);
  });

  it('without the option the badge keeps counting every alarm', () => {
    withAlarms();
    const { container } = mount({}, DEVICES);
    expect(badged(container).sort()).toEqual(['a', 'b']);
  });

  it('alarm filter: modal select filters this grid and tells the header; the bell event syncs the select', () => {
    withAlarms();
    const announced: string[] = [];
    const onAnnounce = (e: Event) => announced.push((e as CustomEvent).detail.mode);
    window.addEventListener('myio:telemetry-alarm-filter-changed', onAnnounce);
    const { grid, container } = mount({ ...ENHANCED, respectOfflineAlarmRule: true, syncGlobalAlarmFilter: true }, DEVICES);

    grid.openFilterModal();
    const select = modal().querySelector<HTMLSelectElement>('#alarmFilterSelect')!;
    select.value = 'apenas_sem_alarmes';
    modal().querySelector<HTMLElement>('#applyFilters')!.click();
    expect(cardIds(container)).toEqual(['c', 'b']); // b only has an offline alarm → counts as none
    expect(announced).toEqual(['apenas_sem_alarmes']);

    window.dispatchEvent(new CustomEvent('myio:global-alarm-filter', { detail: { mode: 'apenas_ativados' } }));
    expect(cardIds(container)).toEqual(['a']);
    expect(grid.getAlarmFilter()).toBe('apenas_ativados');
    expect(select.value).toBe('apenas_ativados');
    expect(announced).toEqual(['apenas_sem_alarmes']); // a global change is not echoed

    grid.openFilterModal();
    modal().querySelector<HTMLElement>('#resetFilters')!.click();
    expect(cardIds(container)).toEqual(['a', 'c', 'b']);
    expect(announced).toEqual(['apenas_sem_alarmes', 'ativado']);
    window.removeEventListener('myio:telemetry-alarm-filter-changed', onAnnounce);
  });

  it('group filter: an inactive group shows no card, zeroes the header and exports nothing', () => {
    const { grid, container } = mount({ ...ENHANCED, groupKey: 'col-1' }, DEVICES);
    const list = container.querySelector<HTMLElement>('#shopsList')!;
    window.dispatchEvent(new CustomEvent('myio:group-filter-changed', { detail: { domain: 'outro', groupFilter: { 'col-1': false } } }));
    expect(grid.isGroupActive()).toBe(true); // another domain
    window.dispatchEvent(new CustomEvent('myio:group-filter-changed', { detail: { domain: CODE_A, groupFilter: { 'col-1': false } } }));
    expect(grid.isGroupActive()).toBe(false);
    expect(list.style.display).toBe('none');
    expect(container.querySelector('#shopsCount')!.textContent).toBe('(0)');
    expect(container.querySelector('#shopsTotal')!.textContent).toBe(`0,00 ${DESC_A.unit}`);
    window.dispatchEvent(new CustomEvent('myio:group-filter-changed', { detail: { domain: CODE_A, groupFilter: { 'col-2': false } } }));
    expect(grid.isGroupActive()).toBe(true);
    expect(container.querySelector('#shopsCount')!.textContent).toBe('(3)');
  });

  it('export carries the period and the customer name', async () => {
    let blob: Blob | null = null;
    (URL as any).createObjectURL = vi.fn((b: Blob) => {
      blob = b;
      return 'blob:x';
    });
    (URL as any).revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { container } = mount(
      {
        ...ENHANCED,
        getExportPeriod: () => ({ startISO: '2026-11-05T12:00:00.000Z', endISO: '2026-11-20T12:00:00.000Z' }),
        getCustomerName: () => 'Shopping Teste',
      },
      DEVICES
    );
    container.querySelector<HTMLElement>('#btnExportCsv')!.click();
    expect(blob).not.toBeNull();
    const text = await new Promise<string>((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = () => reject(fr.error);
      fr.readAsText(blob as unknown as Blob);
    });
    expect(text).toContain('"Período"');
    expect(text).toContain('05/11/2026');
    expect(text).toContain('Shopping Teste');
    expect(text).toContain(DESC_A.unit);
  });

  it('annotation indicator from the orchestrator, refreshed in place; decorateCard extension point', () => {
    const store: Record<string, any> = { a: { annotations: [{ type: 'pending', status: 'created', text: 'x' }] } };
    (window as any).AnnotationServiceOrchestrator = { getByDevice: (id: string) => store[id] || null };
    const decorateCard = vi.fn();
    const { container } = mount({ ...ENHANCED, annotationBadges: true, decorateCard }, DEVICES);
    const withBadge = () =>
      [...container.querySelectorAll<HTMLElement>('.card-wrapper')].filter((w) => w.querySelector('.annotation-type-badges')).map((w) => w.dataset.entityId);
    expect(withBadge()).toEqual(['a']);
    expect(decorateCard).toHaveBeenCalledTimes(3);
    expect(decorateCard.mock.calls[0][1]).toMatchObject({ entityId: 'a' });

    store.c = { annotations: [{ type: 'observation', status: 'created', text: 'y' }] };
    store.a = { annotations: [{ type: 'pending', status: 'archived', text: 'x' }] };
    const before = renderCard.mock.calls.length;
    window.dispatchEvent(new CustomEvent('myio:annotation-changed'));
    expect(withBadge()).toEqual(['c']);
    expect(renderCard.mock.calls.length).toBe(before); // no re-render
  });

  it('destroy removes the opt-in window listeners', () => {
    withAlarms();
    const { grid, container } = mount({ ...ENHANCED, syncGlobalAlarmFilter: true, groupKey: 'col-1' }, DEVICES);
    grid.destroy();
    window.dispatchEvent(new CustomEvent('myio:global-alarm-filter', { detail: { mode: 'apenas_ativados' } }));
    window.dispatchEvent(new CustomEvent('myio:group-filter-changed', { detail: { groupFilter: { 'col-1': false } } }));
    expect(grid.getAlarmFilter()).toBe('ativado');
    expect(grid.isGroupActive()).toBe(true);
    expect(container.querySelector('.shops-root')).toBeNull();
  });
});

// ── controller wiring (harness) ──────────────────────────────────────────────
describe('S8 — controller', () => {
  let h: Harness | null = null;
  afterEach(() => {
    h?.dispose();
    h = null;
  });
  const STORES_A = 'energy::energy-stores'; // g-1
  const COMMON_A = 'energy::energy-commonarea'; // g-2
  const gridIds = (key: string) => h!.instances.grids.get(key).devices.map((d: any) => d.gcdrDeviceId);
  const DEVICES = DEFAULT_DEVICES.map((d) => (d.id === 'g-1' ? { ...d, metadata: { tbId: UUID } } : d));

  async function boot(options: Parameters<typeof loadController>[0] = {}, wait = 20): Promise<Harness> {
    h = loadController(options);
    await h.self.onInit();
    await h.flush(wait);
    return h;
  }

  it('source: no modal is opened by the controller; the lib routes the card actions', () => {
    expect(CONTROLLER_SRC).toMatch(/openShoppingDeviceAction/);
    expect(CONTROLLER_SRC).not.toMatch(
      /openDashboardPopupSettings\(|openDashboardPopupReport\(|openDashboardPopup\(|openDashboardPopupEnergy\(|openTemperatureModal\(|openDashboardPopupWaterTank\(/
    );
  });

  it('every grid gets the descriptor, the enhanced filters and the sync options', async () => {
    await boot();
    const p = h!.instances.grids.get(STORES_A).params;
    expect(p.domainDescriptor).toBe(h!.lib.exportMapDomain().energy);
    expect(p).toMatchObject({
      enhancedFilters: true,
      respectOfflineAlarmRule: true,
      syncGlobalAlarmFilter: true,
      annotationBadges: true,
      groupKey: 'energy-stores',
      enableSelection: true,
    });
    expect(p.getExportPeriod()).toMatchObject({ startISO: expect.any(String), endISO: expect.any(String) });
    h!.instances.header.params.onLoad?.({ startISO: '2026-11-01T00:00:00-03:00', endISO: '2026-11-30T23:59:00-03:00' });
    window.dispatchEvent(
      new CustomEvent('myio:update-date', { detail: { period: { startISO: '2026-11-01T00:00:00-03:00', endISO: '2026-11-30T23:59:00-03:00' } } })
    );
    expect(p.getExportPeriod()).toEqual({ startISO: '2026-11-01T00:00:00-03:00', endISO: '2026-11-30T23:59:00-03:00' });
  });

  it('a card action is handed to the lib with the context (tokens, hosts, period, descriptor)', async () => {
    const openShoppingDeviceAction = vi.fn(async () => ({ ok: true, target: 'settings' }));
    const setMenuDeepLinkHash = vi.fn();
    await boot({ devices: DEVICES as any, lib: { openShoppingDeviceAction, setMenuDeepLinkHash } });
    const grid = h!.instances.grids.get(STORES_A);
    const device = grid.devices[0];
    await grid.params.onCardAction('settings', device);
    expect(openShoppingDeviceAction).toHaveBeenCalledTimes(1);
    const [action, passed, ctx] = openShoppingDeviceAction.mock.calls[0] as any[];
    expect(action).toBe('settings');
    expect(passed).toBe(device);
    expect(ctx).toMatchObject({
      domainCode: 'energy',
      tbBaseUrl: 'https://tb.test',
      customerTbId: 'tb-customer-1',
      credentials: { clientId: 'test-client-id' },
      isSuperAdmin: false,
    });
    expect(ctx.domainDescriptor).toBe(h!.lib.exportMapDomain().energy);
    expect(ctx.period).toMatchObject({ startISO: expect.any(String) });
    expect(ctx.getTbToken()).toBe('test-jwt');
    expect(await ctx.getIngestionToken()).toBe('ingestion-token');

    ctx.setSettingsDeepLink(UUID);
    expect(setMenuDeepLinkHash).toHaveBeenLastCalledWith(
      { domain: 'energy', action: 'settings', tbId: UUID },
      expect.arrayContaining(['energy', 'water', 'alarm'])
    );
    ctx.setSettingsDeepLink(null);
    expect(setMenuDeepLinkHash.mock.calls[1][0]).toEqual({ domain: 'energy' });
  });

  it('myio:open-device-settings { tbId } opens the settings of that device; unknown id does nothing', async () => {
    const openShoppingDeviceAction = vi.fn(async () => ({ ok: true, target: 'settings' }));
    await boot({ devices: DEVICES as any, lib: { openShoppingDeviceAction } });
    const unknown = { tbId: 'nao-existe' } as any;
    window.dispatchEvent(new CustomEvent('myio:open-device-settings', { detail: unknown }));
    expect(openShoppingDeviceAction).not.toHaveBeenCalled();
    expect(unknown.handled).toBeUndefined();

    const detail = { tbId: UUID.toUpperCase() } as any;
    window.dispatchEvent(new CustomEvent('myio:open-device-settings', { detail }));
    expect(detail.handled).toBe(true);
    const [action, device, ctx] = openShoppingDeviceAction.mock.calls[0] as any[];
    expect(action).toBe('settings');
    expect(device).toMatchObject({ entityId: UUID, gcdrDeviceId: 'g-1', domain: 'energy' });
    expect(ctx.domainCode).toBe('energy');
  });

  it('deep link #<tab>&settings&<tbId> at load opens that device once', async () => {
    const openShoppingDeviceAction = vi.fn(async () => ({ ok: true, target: 'settings' }));
    h = loadController({ devices: DEVICES as any, lib: { openShoppingDeviceAction } });
    await h.self.onInit();
    h.instances.menu.getDeepLink = () => ({ domain: 'energy', action: 'settings', tbId: UUID });
    await h.flush(260);
    expect(openShoppingDeviceAction).toHaveBeenCalledTimes(1);
    expect((openShoppingDeviceAction.mock.calls[0] as any[])[1]).toMatchObject({ entityId: UUID });
  });

  it('a grid leaving "apenas com alarmes" releases the bell feed filter', async () => {
    const A = (id: string, deviceId: string) => ({ id, deviceId, title: 'Alarme', alarmType: 'threshold', severity: 'HIGH', state: 'OPEN' });
    await boot({ alarms: [A('a1', 'g-1')] });
    window.dispatchEvent(new CustomEvent('myio:global-alarm-filter', { detail: { mode: 'apenas_ativados' } }));
    expect(gridIds(COMMON_A)).toEqual([]);
    // a grid choosing the same mode locally changes nothing
    window.dispatchEvent(new CustomEvent('myio:telemetry-alarm-filter-changed', { detail: { mode: 'apenas_ativados' } }));
    expect(gridIds(COMMON_A)).toEqual([]);
    window.dispatchEvent(new CustomEvent('myio:telemetry-alarm-filter-changed', { detail: { mode: 'apenas_sem_alarmes' } }));
    expect(gridIds(COMMON_A)).toEqual(['g-2']);
    expect(gridIds(STORES_A)).toEqual(['g-1']);
  });

  it('"Status Disp." also scopes what the reports hub receives', async () => {
    const openTreeReportsHub = vi.fn(() => ({ close: vi.fn() }));
    const withStatus = DEFAULT_DEVICES.map((d) => ({ ...d, status: d.id === 'g-2' ? 'INACTIVE' : 'ACTIVE' }));
    await boot({ devices: withStatus as any, lib: { openTreeReportsHub } });
    window.dispatchEvent(new CustomEvent('myio:device-status-filter', { detail: { value: 'ACTIVE' } }));
    h!.instances.menu.params.onReportsClick();
    const classified = (openTreeReportsHub.mock.calls[0] as any[])[0].classified;
    expect(classified.energy['energy-commonarea']).toEqual([]);
    expect(classified.energy['energy-stores'].map((d: any) => d.gcdrDeviceId)).toEqual(['g-1']);
    // the published list of orchestrated devices is not narrowed
    expect((window as any).STATE.itemsBase.map((d: any) => d.gcdrDeviceId).sort()).toEqual(['g-1', 'g-2', 'g-3']);
  });
});
