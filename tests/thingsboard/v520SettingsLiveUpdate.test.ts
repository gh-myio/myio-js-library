/**
 * RFC-0243 (ED-1453) fatia A — MAIN_VIEW v-5.2.0 consome `myio:device-settings-changed`.
 *
 * Mesma técnica de v520MoneyMode.test.ts: o bloco RFC-0243 do MAIN_VIEW é extraído entre os
 * marcadores e avaliado com `new Function` sobre o `window` do jsdom. A publicação real
 * (`reemitLoadedDomains`) também vem do fonte; só o `emitProvide` e a hidratação são fakes,
 * controlados (fake timers + promessas controladas) para exercitar a concorrência.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveGroup } from '../../src/utils/devices/deviceClassificationProfile';
import { settingsProfileDomain } from '../../src/components/premium-modals/settings/deviceSettingsEvents';
import { extractFunction, readControllerSource } from './helpers/extractControllerFunction';

const MAIN_SRC = readControllerSource('MAIN_VIEW').replace(/\r\n/g, '\n');
const EVT = 'myio:device-settings-changed';
const CUST = 'cust-A';
const PKEY = `${CUST}:energy:2026-12-01:2026-12-31:day`;

function extractBlock(): string {
  const start = MAIN_SRC.indexOf('// ── RFC-0243: Settings → dashboard ao vivo');
  const end = MAIN_SRC.indexOf('// ── fim RFC-0243');
  if (start < 0 || end < 0) throw new Error('RFC-0243 block markers not found in MAIN_VIEW');
  return MAIN_SRC.slice(start, end);
}

type Api = {
  _applySettingsOverrides: (domain: string, items: any[], ctx?: unknown) => any[] | null;
  _settingsCaptureContext: () => unknown;
  _settingsLiveBind: (hooks: unknown) => void;
  _settingsLiveDispose: () => void;
  _settingsLive: { overrides: Map<string, Map<string, Map<string, unknown>>>; handlers: unknown };
  _settingsFindDevicesByIdentifier: (rows: unknown, identifier: string, aliases: Record<string, string>) => any[];
  _settingsObservedDeviceProfiles: (rows: unknown, domain: string | undefined, aliases: Record<string, string>) => any[];
};

type Publication = { domain: string; pKey: string; items: any[] };

const LogHelper = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
let evaluations: Api[] = [];

/** Uma "avaliação" do controller (o TB avalia o script de novo num remount). */
function evaluate(): Api {
  // eslint-disable-next-line no-new-func
  const api = new Function(
    'window',
    'LogHelper',
    `${extractBlock()}\nreturn { _applySettingsOverrides, _settingsCaptureContext, _settingsLiveBind, _settingsLiveDispose, _settingsLive, _settingsFindDevicesByIdentifier, _settingsObservedDeviceProfiles };`
  )(window, LogHelper) as Api;
  evaluations.push(api);
  return api;
}

/** Orquestrador fake: emitProvide passa pela fronteira de publicação do bloco real. */
function wire(api: Api) {
  const published: Publication[] = [];
  const dropped: string[] = [];
  const requestSummary = vi.fn();
  const hydrate = vi.fn();
  const emitProvide = (domain: string, pKey: string, items: any[], opts: any = {}) => {
    const out = api._applySettingsOverrides(domain, items, opts.settingsCtx);
    if (out === null) {
      dropped.push(domain);
      return;
    }
    if (!out || (out.length === 0 && !opts.allowEmpty)) return;
    (window as any).MyIOOrchestratorData[domain] = { periodKey: pKey, items: out, allItems: out };
    published.push({ domain, pKey, items: out.map((i) => ({ ...i })) });
  };
  // eslint-disable-next-line no-new-func
  const reemitLoadedDomains = new Function(
    'window',
    'emitProvide',
    `${extractFunction(MAIN_SRC, 'reemitLoadedDomains')}\nreturn reemitLoadedDomains;`
  )(window, emitProvide);
  api._settingsLiveBind({
    reemit: (domains: string[], customerId: string, opts: unknown) => reemitLoadedDomains(domains, customerId, opts),
    hydrate,
    requestSummary,
  });

  /** Hidratação controlada: o contexto é capturado no início, como em hydrateDomain. */
  const startHydration = (domain: string) => {
    const ctx = api._settingsCaptureContext();
    return {
      skeleton: (items: any[]) => emitProvide(domain, `${PKEY}:loading`, items, { settingsCtx: ctx }),
      resolve: (items: any[]) => emitProvide(domain, PKEY, items, { settingsCtx: ctx }),
    };
  };
  return { published, dropped, requestSummary, hydrate, emitProvide, startHydration };
}

const item = (over: Record<string, unknown> = {}) => ({
  id: 'tb-1',
  tbId: 'tb-1',
  label: 'LOJA 112',
  entityLabel: 'LOJA 112',
  name: 'LOJA 112',
  entityName: '3F SCMAL LOJA112',
  deviceProfile: '3F_MEDIDOR',
  deviceType: '3F_MEDIDOR',
  identifier: 'L-112',
  gcdrDeviceId: 'aaaaaaaa-1111-2222-3333-444444444444',
  excludeGroupsTotals: null,
  ...over,
});

function seed(energy: any[], extra: Record<string, unknown> = {}) {
  (window as any).MyIOOrchestratorData = {
    energy: { periodKey: PKEY, items: energy, allItems: energy },
    ...extra,
  };
}

const dispatch = (detail: Record<string, unknown>) =>
  window.dispatchEvent(new CustomEvent(EVT, { detail: { source: 'general', ts: Date.now(), ...detail } }));

const labelChange = (deviceId: string, to: string, extra: Record<string, unknown> = {}) => ({
  domain: 'energy',
  dashboardCustomerId: CUST,
  entities: [{ deviceId, changes: { label: { from: 'LOJA 112', to } } }],
  ...extra,
});

beforeEach(() => {
  vi.useFakeTimers();
  evaluations = [];
  delete (window as any).__myioSettingsLiveHandlers;
  // lib sem DEVICE_SETTINGS_CHANGED_EVENT: nome literal do evento; a regra de domínio vem só da lib
  (window as any).MyIOLibrary = { settingsProfileDomain };
  (window as any).MyIOOrchestrator = {
    customerTB_ID: CUST,
    entityNameToLabelMap: new Map(),
    gcdrDeviceNameMap: new Map(),
  };
});

afterEach(() => {
  for (const api of evaluations) api._settingsLiveDispose();
  delete (window as any).__myioSettingsLiveHandlers;
  delete (window as any).MyIOOrchestratorData;
  delete (window as any).MyIOOrchestrator;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('RFC-0243 MAIN — RELABEL + publicação coalescida', () => {
  it('troca a etiqueta, mantém o name, atualiza os índices do ALARM e publica o domínio uma vez', () => {
    const api = evaluate();
    const h = wire(api);
    seed([item(), item({ id: 'tb-2', tbId: 'tb-2', label: 'LOJA 2', gcdrDeviceId: null })]);
    const alarmUpdates = vi.fn();
    window.addEventListener('myio:orchestrated-devices-updated', alarmUpdates);

    dispatch(labelChange('tb-1', 'LOJA 112 NOVA'));
    expect(h.published).toHaveLength(0); // coalescido em 150 ms
    vi.advanceTimersByTime(150);

    expect(h.published).toHaveLength(1);
    expect(h.published[0].domain).toBe('energy');
    expect(h.published[0].pKey).toMatch(/_recalc_\d+$/);
    const it1 = h.published[0].items.find((i) => i.id === 'tb-1');
    expect(it1).toMatchObject({ label: 'LOJA 112 NOVA', labelOrName: 'LOJA 112 NOVA', entityLabel: 'LOJA 112 NOVA' });
    expect(it1.name).toBe('LOJA 112'); // chave técnica intocada
    const orch = (window as any).MyIOOrchestrator;
    expect(orch.entityNameToLabelMap.get('3F SCMAL LOJA112')).toBe('LOJA 112 NOVA');
    expect(orch.gcdrDeviceNameMap.get('aaaaaaaa-1111-2222-3333-444444444444')).toBe('LOJA 112 NOVA');
    expect(orch.gcdrDeviceNameMap.get('gcdr:aaaaaaaa')).toBe('LOJA 112 NOVA');
    expect(alarmUpdates).toHaveBeenCalledTimes(1);
    expect(h.requestSummary).not.toHaveBeenCalled();
    window.removeEventListener('myio:orchestrated-devices-updated', alarmUpdates);
  });

  it('gcdrDeviceId trocado: chaves antigas saem do índice e as novas entram com o label', () => {
    const api = evaluate();
    wire(api);
    const orch = (window as any).MyIOOrchestrator;
    orch.gcdrDeviceNameMap.set('aaaaaaaa-1111-2222-3333-444444444444', 'LOJA 112');
    orch.gcdrDeviceNameMap.set('gcdr:aaaaaaaa', 'LOJA 112');
    seed([item()]);
    dispatch({
      domain: 'energy',
      dashboardCustomerId: CUST,
      entities: [
        {
          deviceId: 'tb-1',
          changes: {
            gcdrDeviceId: { from: 'aaaaaaaa-1111-2222-3333-444444444444', to: 'bbbbbbbb-1111-2222-3333-444444444444' },
            label: { to: 'LOJA X' },
          },
        },
      ],
    });
    vi.advanceTimersByTime(150);
    expect(orch.gcdrDeviceNameMap.has('aaaaaaaa-1111-2222-3333-444444444444')).toBe(false);
    expect(orch.gcdrDeviceNameMap.has('gcdr:aaaaaaaa')).toBe(false);
    expect(orch.gcdrDeviceNameMap.get('bbbbbbbb-1111-2222-3333-444444444444')).toBe('LOJA X');
    expect(orch.gcdrDeviceNameMap.get('gcdr:bbbbbbbb')).toBe('LOJA X');
  });

  it('dois devices na mesma janela: os dois efeitos aplicados, uma publicação e um requestSummary', () => {
    const api = evaluate();
    const h = wire(api);
    seed([item(), item({ id: 'tb-2', tbId: 'tb-2', label: 'ELEV 1', deviceProfile: 'ELEVADOR' })]);
    const rule = { enabled: true, groups: { elevadores: true } };

    dispatch(labelChange('tb-1', 'LOJA A'));
    vi.advanceTimersByTime(50);
    dispatch({
      source: 'exclusion',
      domain: 'energy',
      dashboardCustomerId: CUST,
      entities: [{ deviceId: 'tb-2', changes: { exclude_groups_totals: { to: rule } } }],
    });
    vi.advanceTimersByTime(150);

    expect(h.published).toHaveLength(1);
    const items = h.published[0].items;
    expect(items.find((i) => i.id === 'tb-1').label).toBe('LOJA A');
    expect(items.find((i) => i.id === 'tb-2').excludeGroupsTotals).toEqual(rule);
    expect(h.requestSummary).toHaveBeenCalledTimes(1);
  });

  it('deviceProfile dentro do domínio: reclassifica na publicação, inclusive o último card da coluna (1 → 0)', () => {
    const api = evaluate();
    const h = wire(api);
    seed([item(), item({ id: 'tb-9', tbId: 'tb-9', deviceProfile: 'ENTRADA', label: 'ENTRADA' })]);
    const lojasBefore = (window as any).MyIOOrchestratorData.energy.allItems.filter(
      (i: any) => resolveGroup(i).group === 'lojas'
    );
    expect(lojasBefore).toHaveLength(1);

    dispatch({
      source: 'device-profile',
      domain: 'energy',
      dashboardCustomerId: CUST,
      entities: [{ deviceId: 'tb-1', changes: { deviceProfile: { from: '3F_MEDIDOR', to: 'ELEVADOR' } } }],
    });
    vi.advanceTimersByTime(150);

    const moved = h.published[0].items.find((i) => i.id === 'tb-1');
    expect(moved).toMatchObject({ deviceProfile: 'ELEVADOR', deviceType: 'ELEVADOR' });
    expect(h.published[0].items.filter((i) => resolveGroup(i).group === 'lojas')).toHaveLength(0);
    expect(resolveGroup(moved).group).toBe('areacomum');
  });

  it('deviceProfile de outro domínio (fatia B): sai de energia (1 → 0) e não volta numa nova hidratação', () => {
    const api = evaluate();
    const h = wire(api);
    seed([item()]);
    dispatch({
      source: 'device-profile',
      domain: 'energy',
      dashboardCustomerId: CUST,
      entities: [{ deviceId: 'tb-1', changes: { deviceProfile: { from: '3F_MEDIDOR', to: 'HIDROMETRO' } } }],
    });
    vi.advanceTimersByTime(150);
    expect(h.published).toHaveLength(1);
    expect(h.published[0]).toMatchObject({ domain: 'energy', items: [] });
    const ov = api._settingsLive.overrides.get(CUST)?.get('tb-1')?.get('deviceProfile') as any;
    expect(ov).toMatchObject({ value: 'HIDROMETRO', targetDomain: 'water' });
    // nova hidratação de energia (linha antiga do alias): tombstone mantém o device fora
    h.emitProvide('energy', PKEY, [item()], { allowEmpty: true });
    expect(h.published.at(-1)!.items).toHaveLength(0);
  });
});

describe('RFC-0243 MAIN — overlay na fronteira de publicação (AC-11)', () => {
  it('hidratação que começou ANTES do save e resolve DEPOIS não reverte a etiqueta', async () => {
    const api = evaluate();
    const h = wire(api);
    seed([item()]);

    const run = h.startHydration('energy');
    run.skeleton([item({ _loading: true })]); // antes do save: valor antigo é o correto
    expect(h.published.at(-1)!.items[0].label).toBe('LOJA 112');

    dispatch(labelChange('tb-1', 'LOJA NOVA'));
    vi.advanceTimersByTime(150);
    expect(h.published.at(-1)!.items[0].label).toBe('LOJA NOVA');

    // resposta antiga (metadata do datasource congelada) chega agora
    const late = Promise.resolve([item()]);
    run.resolve(await late);
    expect(h.published.at(-1)!.items[0].label).toBe('LOJA NOVA');
    expect(h.published.map((p) => p.items[0].label)).toEqual(['LOJA 112', 'LOJA NOVA', 'LOJA NOVA']);
  });

  it('eco autoritativo com o mesmo valor limpa o campo; eco antigo depois do save mantém o overlay', () => {
    const api = evaluate();
    const h = wire(api);
    seed([item()]);
    dispatch({
      domain: 'energy',
      dashboardCustomerId: CUST,
      entities: [{ deviceId: 'tb-1', changes: { identifier: { from: 'L-112', to: 'L-113' } } }],
    });
    vi.advanceTimersByTime(150);

    // hidratação forçada ("Carregar") ainda com o atributo antigo → overlay vence
    const stale = h.startHydration('energy');
    stale.resolve([item()]);
    expect(h.published.at(-1)!.items[0].identifier).toBe('L-113');
    expect(api._settingsLive.overrides.get(CUST)?.get('tb-1')?.has('identifier')).toBe(true);

    // TB confirmou (onDataUpdated) → o campo sai do overlay
    const echo = h.startHydration('energy');
    echo.resolve([item({ identifier: 'L-113' })]);
    expect(h.published.at(-1)!.items[0].identifier).toBe('L-113');
    expect(api._settingsLive.overrides.get(CUST)?.has('tb-1')).toBeFalsy();
  });

  it('JSON objeto ≡ string no eco (deviceMapInstaneousPower)', () => {
    const api = evaluate();
    const h = wire(api);
    seed([item()]);
    const doc = { version: '1.0.0', limitsByInstantaneoustPowerType: [] };
    dispatch({
      domain: 'energy',
      dashboardCustomerId: CUST,
      entities: [{ deviceId: 'tb-1', changes: { deviceMapInstaneousPower: { to: doc } } }],
    });
    vi.advanceTimersByTime(150);
    const echo = h.startHydration('energy');
    echo.resolve([item({ deviceMapInstaneousPower: JSON.stringify(doc) })]);
    expect(api._settingsLive.overrides.get(CUST)?.has('tb-1')).toBeFalsy();
  });

  it('item fora do cache: hidrata o domínio (uma vez na janela) e o overlay posiciona o device', () => {
    const api = evaluate();
    const h = wire(api);
    (window as any).MyIOOrchestratorData = {};
    dispatch(labelChange('tb-1', 'LOJA NOVA'));
    dispatch({ ...labelChange('tb-1', 'LOJA NOVA 2') });
    vi.advanceTimersByTime(150);
    expect(h.hydrate).toHaveBeenCalledTimes(1);
    expect(h.hydrate).toHaveBeenCalledWith('energy');
    h.startHydration('energy').resolve([item()]);
    expect(h.published.at(-1)!.items[0].label).toBe('LOJA NOVA 2');
  });
});

describe('RFC-0243 MAIN — exclusão: evento novo + legado (AC-7)', () => {
  const rule = { enabled: true, groups: { lojas: true } };

  it('os dois eventos do mesmo save: aplicado uma vez, uma publicação, um requestSummary', () => {
    const api = evaluate();
    const h = wire(api);
    seed([item()]);
    window.dispatchEvent(
      new CustomEvent('myio:device-exclusion-updated', { detail: { deviceId: 'tb-1', exclude_groups_totals: rule } })
    );
    dispatch({
      source: 'exclusion',
      domain: 'energy',
      dashboardCustomerId: CUST,
      entities: [{ deviceId: 'tb-1', changes: { exclude_groups_totals: { from: null, to: rule } } }],
    });
    vi.advanceTimersByTime(150);
    expect(h.published).toHaveLength(1);
    expect(h.published[0].items[0].excludeGroupsTotals).toEqual(rule);
    expect(h.requestSummary).toHaveBeenCalledTimes(1);
    // periodKey do cache não é mutado (só a chave _recalc_ da publicação nova)
    expect(h.published[0].pKey.startsWith(PKEY)).toBe(true);
  });

  it('só o emissor legado também funciona — busca por tbId || id, só energia', () => {
    const api = evaluate();
    const h = wire(api);
    seed([item({ id: 'row-7', tbId: 'tb-7' })], {
      water: { periodKey: PKEY.replace('energy', 'water'), allItems: [item({ id: 'tb-7', tbId: 'tb-7' })] },
    });
    window.dispatchEvent(
      new CustomEvent('myio:device-exclusion-updated', { detail: { deviceId: 'tb-7', exclude_groups_totals: rule } })
    );
    vi.advanceTimersByTime(150);
    expect(h.published).toHaveLength(1);
    expect(h.published[0].domain).toBe('energy');
    expect(h.published[0].items[0].excludeGroupsTotals).toEqual(rule);
    expect((window as any).MyIOOrchestratorData.water.allItems[0].excludeGroupsTotals).toBeNull();
    expect(h.requestSummary).toHaveBeenCalledTimes(1);
  });
});

describe('RFC-0243 MAIN — contexto (AC-15)', () => {
  it('evento de outro shopping é ignorado', () => {
    const api = evaluate();
    const h = wire(api);
    seed([item()]);
    dispatch(labelChange('tb-1', 'LOJA NOVA', { dashboardCustomerId: 'cust-B' }));
    vi.advanceTimersByTime(150);
    expect(h.published).toHaveLength(0);
    expect((window as any).MyIOOrchestratorData.energy.allItems[0].label).toBe('LOJA 112');
  });

  it('troca de shopping no meio da hidratação: a resposta antiga é descartada e o overlay não vaza', () => {
    const api = evaluate();
    const h = wire(api);
    seed([item()]);
    dispatch(labelChange('tb-1', 'LOJA NOVA'));
    vi.advanceTimersByTime(150);
    const run = h.startHydration('energy');

    (window as any).MyIOOrchestrator.customerTB_ID = 'cust-B';
    run.resolve([item()]);
    expect(h.dropped).toEqual(['energy']);

    // device com o mesmo id no shopping B: sem o overlay de A
    h.emitProvide('energy', 'cust-B:energy:x', [item()]);
    expect(h.published.at(-1)!.items[0].label).toBe('LOJA 112');
  });

  it('remount: uma avaliação nova solta os listeners da anterior (sem listener duplicado)', () => {
    const first = evaluate();
    const h1 = wire(first);
    const second = evaluate();
    const h2 = wire(second);
    seed([item()]);
    dispatch(labelChange('tb-1', 'LOJA NOVA'));
    vi.advanceTimersByTime(150);
    expect(h1.published).toHaveLength(0);
    expect(h2.published).toHaveLength(1);
  });

  it('onDestroy: tira o listener, cancela a janela pendente e descarta resposta tardia', () => {
    const api = evaluate();
    const h = wire(api);
    seed([item()]);
    dispatch(labelChange('tb-1', 'LOJA NOVA'));
    const run = h.startHydration('energy');
    api._settingsLiveDispose();
    vi.advanceTimersByTime(500);
    expect(h.published).toHaveLength(0); // janela cancelada
    run.resolve([item()]);
    expect(h.dropped).toEqual(['energy']);
    dispatch(labelChange('tb-1', 'OUTRA'));
    vi.advanceTimersByTime(150);
    expect(h.published).toHaveLength(0);
  });
});

describe('RFC-0243 MAIN — domínio vazio (reemitLoadedDomains)', () => {
  function loadReemit(data: Record<string, unknown>) {
    const emitProvide = vi.fn();
    // eslint-disable-next-line no-new-func
    const reemit = new Function(
      'window',
      'emitProvide',
      `${extractFunction(MAIN_SRC, 'reemitLoadedDomains')}\nreturn reemitLoadedDomains;`
    )({ MyIOOrchestratorData: data }, emitProvide);
    return { reemit, emitProvide };
  }

  it('carregado e agora vazio → publica a lista vazia como autoritativa', () => {
    const { reemit, emitProvide } = loadReemit({ energy: { periodKey: PKEY, items: [], allItems: [] } });
    reemit(['energy'], CUST, { allowEmpty: true });
    expect(emitProvide).toHaveBeenCalledOnce();
    expect(emitProvide.mock.calls[0][2]).toEqual([]);
    expect(emitProvide.mock.calls[0][3]).toEqual({ allowEmpty: true });
  });

  it('sem dados ainda (sem cache) ou sem allowEmpty → mantém o skip', () => {
    const a = loadReemit({});
    a.reemit(['energy'], CUST, { allowEmpty: true });
    expect(a.emitProvide).not.toHaveBeenCalled();
    const b = loadReemit({ energy: { periodKey: PKEY, items: [], allItems: [] } });
    b.reemit(['energy'], CUST);
    expect(b.emitProvide).not.toHaveBeenCalled();
  });

  it('emitProvide aceita lista vazia só com allowEmpty (fonte)', () => {
    const emit = extractFunction(MAIN_SRC, 'emitProvide');
    expect(emit).toMatch(/items\.length === 0 && !opts\.allowEmpty/);
    expect(emit).toMatch(/_applySettingsOverrides\(domain, items, opts\.settingsCtx\)/);
  });
});

describe('RFC-0243 MAIN — wiring no fonte', () => {
  it('listener registrado no módulo, antes do orquestrador; onDestroy chama o dispose', () => {
    const registerAt = MAIN_SRC.indexOf('\n_settingsLiveRegister();');
    expect(registerAt).toBeGreaterThan(0);
    expect(registerAt).toBeLessThan(MAIN_SRC.indexOf('const MyIOOrchestrator = (() => {'));
    expect(MAIN_SRC).toMatch(/self\.onDestroy = function \(\) \{[\s\S]*?_settingsLiveDispose\(\);/);
  });

  it('o listener legado direto (mutação do periodKey) saiu do orquestrador', () => {
    expect(MAIN_SRC).not.toMatch(/cachedEnergy\.periodKey = novaChave/);
    expect(MAIN_SRC.match(/addEventListener\('myio:device-exclusion-updated'/g) || []).toHaveLength(1);
  });

  it('as três publicações da hidratação levam o contexto capturado', () => {
    const hydrate = extractFunction(MAIN_SRC, 'hydrateDomain');
    expect(hydrate).toMatch(/const settingsCtx = _settingsCaptureContext\(\)/);
    expect(hydrate.match(/\{ settingsCtx \}/g) || []).toHaveLength(3);
  });

  describe('ED-1453: domínio do deviceProfile vem SÓ da lib (sem cópia da regra na MAIN)', () => {
    const PROFILES = [
      '', '3F_MEDIDOR', 'ELEVADOR', 'ENTRADA', 'HIDROMETRO', 'HIDROMETRO_AREA_COMUM', 'CAIXA_DAGUA',
      'TANK', 'CISTERNA', 'CISTERNA_ENTRADA', 'BOMBA_CISTERNA', 'BOMBA_CAG', 'SOLENOIDE',
      'TERMOSTATO', 'TERMOSTATO_EXTERNAL', 'SENSOR_TEMP', '3F_MEDIDOR_ARQUIVADO',
    ];
    const mainRule = (win: unknown) =>
      // eslint-disable-next-line no-new-func
      new Function(
        'window',
        'LogHelper',
        `${extractFunction(MAIN_SRC, '_settingsProfileDomain')}\nreturn _settingsProfileDomain;`
      )(win, LogHelper) as (p: string) => string | null;

    it('lib atual: delega a settingsProfileDomain (mesma regra do modal)', () => {
      const rule = mainRule({ MyIOLibrary: { settingsProfileDomain } });
      for (const p of PROFILES) expect([p, rule(p)]).toEqual([p, settingsProfileDomain(p)]);
    });

    it('decisões de produto: CISTERNA água, SENSOR_TEMP temperatura, SOLENOIDE energia (por ora)', () => {
      const rule = mainRule({ MyIOLibrary: { settingsProfileDomain } });
      expect(rule('CISTERNA')).toBe('water');
      expect(rule('CISTERNA_ENTRADA')).toBe('water');
      expect(rule('BOMBA_CISTERNA')).toBe('energy');
      expect(rule('SENSOR_TEMP')).toBe('temperature');
      expect(rule('SOLENOIDE')).toBe('energy');
      expect(rule('')).toBeNull();
    });

    it('lib antiga (só getDomainFromProfile): usa a lib e mantém SOLENOIDE em energia', () => {
      const getDomainFromProfile = vi.fn(() => 'water');
      const rule = mainRule({ MyIOLibrary: { getDomainFromProfile } });
      expect(rule('HIDROMETRO')).toBe('water');
      expect(getDomainFromProfile).toHaveBeenCalledWith('HIDROMETRO');
      expect(rule('SOLENOIDE')).toBe('energy');
    });

    it('o fonte da MAIN não tem mais cópia da regra (sem includes de hidrometro/cisterna)', () => {
      const src = extractFunction(MAIN_SRC, '_settingsProfileDomain');
      expect(src).not.toMatch(/hidrometro|cisterna|termostato/i);
      const create = extractFunction(MAIN_SRC, 'createOrchestratorItem');
      expect(create).toMatch(/_settingsProfileDomain\(meta\.deviceProfile\)/);
      expect(create).not.toMatch(/includes\('hidrometro'\)/);
    });
  });

  it('LIB_SYMBOLS expõe o nome do evento aos widgets filhos', () => {
    expect(MAIN_SRC).toMatch(/'DEVICE_SETTINGS_CHANGED_EVENT'/);
  });

  it('A2: findDevicesByIdentifier exposto no MyIOOrchestrator sobre o ctx.data + ALLOWED_ALIASES_BY_DOMAIN', () => {
    expect(MAIN_SRC).toMatch(
      /findDevicesByIdentifier: \(identifier\) => \{[\s\S]*?_settingsFindDevicesByIdentifier\(self\?\.ctx\?\.data, identifier, ALLOWED_ALIASES_BY_DOMAIN\)/
    );
  });
});

// ─── Fatia A2 — LUC compartilhado pelos sensores do espaço ─────────────────────
const ALIASES = { energy: 'all3fs', water: 'allhidrosdevices', temperature: 'alltempdevices' };

/** Linhas cruas do ctx.data: uma por dataKey, como o TB entrega. */
function rowsOf(
  alias: string,
  tbId: string,
  name: string,
  label: string,
  keys: Record<string, unknown>,
  entityType = 'DEVICE'
) {
  return Object.entries(keys).map(([key, value]) => ({
    datasource: { aliasName: alias, entityId: { id: tbId }, entityType, entityName: name, entityLabel: label },
    dataKey: { name: key },
    data: [[1, value]],
  }));
}

describe('RFC-0243 A2 MAIN — findDevicesByIdentifier', () => {
  const ctxData = [
    ...rowsOf('All3Fs', 'tb-3f1', '3F-0001', 'Loja 101', { identifier: 'LOJA-101', deviceProfile: '3F_MEDIDOR', gcdrDeviceId: 'g-3f1' }),
    ...rowsOf('All3Fs', 'tb-3f2', '3F-0042', 'Loja 101 E2', { identifier: ' loja-101 ', deviceProfile: '3F_MEDIDOR' }),
    ...rowsOf('AllHidrosDevices', 'tb-hid', 'HID-0017', 'Loja 101 Água', { identifier: 'Loja-101', deviceProfile: 'HIDROMETRO' }),
    ...rowsOf('AllTempDevices', 'tb-tmp', 'TMP-01', 'Loja 101 Temp', { identifier: 'LOJA-101', deviceProfile: 'TERMOSTATO' }),
    ...rowsOf('All3Fs', 'tb-other', '3F-0099', 'Loja 999', { identifier: 'LOJA-999', deviceProfile: '3F_MEDIDOR' }),
    // linha de outra entidade (asset/customer) com o mesmo identifier: não é sensor
    ...rowsOf('Shopping', 'asset-1', 'Bloco A', 'Bloco A', { identifier: 'LOJA-101' }, 'ASSET'),
  ];

  it('todos os aliases (energia, água, temperatura), domínio não hidratado incluído, sem diferenciar maiúsculas', () => {
    const api = evaluate();
    delete (window as any).MyIOOrchestratorData; // nada hidratado
    const out = api._settingsFindDevicesByIdentifier(ctxData, 'loja-101', ALIASES);
    expect(out.map((d) => d.tbId).sort()).toEqual(['tb-3f1', 'tb-3f2', 'tb-hid', 'tb-tmp']);
    const hid = out.find((d) => d.tbId === 'tb-hid');
    expect(hid).toMatchObject({ name: 'HID-0017', label: 'Loja 101 Água', deviceProfile: 'HIDROMETRO', domain: 'water' });
    expect(out.find((d) => d.tbId === 'tb-tmp').domain).toBe('temperature');
    expect(out.find((d) => d.tbId === 'tb-3f1').gcdrDeviceId).toBe('g-3f1');
  });

  it('alias sem o dataKey identifier → complemento pelos itens já hidratados; nada disponível → []', () => {
    const api = evaluate();
    const rowsNoId = rowsOf('AllHidrosDevices', 'tb-hid', 'HID-0017', 'Loja 101 Água', { deviceProfile: 'HIDROMETRO' });
    seed([], {
      water: { allItems: [{ id: 'tb-hid', tbId: 'tb-hid', identifier: 'LOJA-101', label: 'Loja 101 Água' }] },
    });
    expect(api._settingsFindDevicesByIdentifier(rowsNoId, 'LOJA-101', ALIASES).map((d) => d.tbId)).toEqual(['tb-hid']);
    delete (window as any).MyIOOrchestratorData;
    expect(api._settingsFindDevicesByIdentifier(undefined, 'LOJA-101', ALIASES)).toEqual([]);
    expect(api._settingsFindDevicesByIdentifier(ctxData, '  ', ALIASES)).toEqual([]);
  });

  it('o overlay vence: um LUC trocado agora já não é irmão do antigo', () => {
    const api = evaluate();
    wire(api);
    seed([]);
    dispatch({
      domain: 'energy',
      dashboardCustomerId: CUST,
      entities: [{ deviceId: 'tb-3f2', changes: { identifier: { from: 'loja-101', to: 'LOJA-102' } } }],
    });
    const ids = api._settingsFindDevicesByIdentifier(ctxData, 'LOJA-101', ALIASES).map((d) => d.tbId);
    expect(ids).not.toContain('tb-3f2');
    expect(api._settingsFindDevicesByIdentifier(ctxData, 'LOJA-102', ALIASES).map((d) => d.tbId)).toEqual(['tb-3f2']);
  });
});

// ─── Fatia C — perfis observados (combobox de deviceProfile, AC-14) ─────────────
describe('RFC-0243 C MAIN — getObservedDeviceProfiles', () => {
  const ctxData = [
    ...rowsOf('All3Fs', 'tb-a', '3F-1', 'Loja 1', { deviceProfile: '3F_MEDIDOR' }),
    ...rowsOf('All3Fs', 'tb-b', '3F-2', 'Loja 2', { deviceProfile: '3f_medidor ' }),
    ...rowsOf('All3Fs', 'tb-c', 'ELV-1', 'Elevador 1', { deviceProfile: 'ELEVADOR' }),
    ...rowsOf('All3Fs', 'tb-d', 'X-1', 'Sem perfil', { deviceProfile: '' }),
    ...rowsOf('AllHidrosDevices', 'tb-h', 'HID-1', 'Água 1', { deviceProfile: 'HIDROMETRO' }),
    ...rowsOf('Shopping', 'asset-1', 'Bloco A', 'Bloco A', { deviceProfile: 'IGNORAR' }, 'ASSET'),
  ];

  it('perfis do domínio pedido, sem repetição (case-insensitive), mais usados primeiro; sem domínio → todos', () => {
    const api = evaluate();
    delete (window as any).MyIOOrchestratorData;
    expect(api._settingsObservedDeviceProfiles(ctxData, 'energy', ALIASES)).toEqual([
      { profile: '3F_MEDIDOR', count: 2 },
      { profile: 'ELEVADOR', count: 1 },
    ]);
    expect(api._settingsObservedDeviceProfiles(ctxData, 'water', ALIASES)).toEqual([{ profile: 'HIDROMETRO', count: 1 }]);
    expect(api._settingsObservedDeviceProfiles(ctxData, undefined, ALIASES).map((p) => p.profile)).toEqual([
      '3F_MEDIDOR',
      'ELEVADOR',
      'HIDROMETRO',
    ]);
  });

  it('complementa com os itens hidratados; nada disponível → []', () => {
    const api = evaluate();
    seed([{ id: 'tb-z', tbId: 'tb-z', deviceProfile: 'CHILLER' }]);
    expect(api._settingsObservedDeviceProfiles([], 'energy', ALIASES)).toEqual([{ profile: 'CHILLER', count: 1 }]);
    delete (window as any).MyIOOrchestratorData;
    expect(api._settingsObservedDeviceProfiles(undefined, 'energy', ALIASES)).toEqual([]);
  });

  it('o overlay vence: perfil trocado agora já conta com o valor novo', () => {
    const api = evaluate();
    wire(api);
    seed([]);
    dispatch({
      domain: 'energy',
      dashboardCustomerId: CUST,
      entities: [{ deviceId: 'tb-c', changes: { deviceProfile: { from: 'ELEVADOR', to: 'ESCADA_ROLANTE' } } }],
    });
    const energy = api._settingsObservedDeviceProfiles(ctxData, 'energy', ALIASES).map((p) => p.profile);
    expect(energy).toContain('ESCADA_ROLANTE');
    expect(energy).not.toContain('ELEVADOR');
  });

  it('exposto no MyIOOrchestrator sobre o ctx.data + ALLOWED_ALIASES_BY_DOMAIN, degradando para []', () => {
    expect(MAIN_SRC).toMatch(
      /getObservedDeviceProfiles: \(domain\) => \{[\s\S]*?_settingsObservedDeviceProfiles\(self\?\.ctx\?\.data, domain, ALLOWED_ALIASES_BY_DOMAIN\)[\s\S]*?return \[\];/
    );
  });
});

describe('RFC-0243 A2 MAIN — evento multi-entidade ("atualizar todos")', () => {
  it('PATCH do identifier em TODAS as entities (energia + água), overlay por device, 1 publicação por domínio', () => {
    const api = evaluate();
    const h = wire(api);
    const e1 = item({ identifier: 'LOJA-101' });
    const e2 = item({ id: 'tb-2', tbId: 'tb-2', label: 'LOJA 101 E2', identifier: 'loja-101' });
    const w1 = item({ id: 'tb-hid', tbId: 'tb-hid', label: 'LOJA 101 ÁGUA', deviceProfile: 'HIDROMETRO', identifier: 'LOJA-101' });
    seed([e1, e2], { water: { periodKey: PKEY, items: [w1], allItems: [w1] } });

    dispatch({
      domain: 'energy',
      dashboardCustomerId: CUST,
      batchId: 'batch-1',
      entities: [
        { deviceId: 'tb-1', changes: { identifier: { from: 'LOJA-101', to: 'LOJA-102' } } },
        { deviceId: 'tb-2', changes: { identifier: { from: 'loja-101', to: 'LOJA-102' } } },
        { deviceId: 'tb-hid', changes: { identifier: { from: 'LOJA-101', to: 'LOJA-102' } } },
      ],
    });
    vi.advanceTimersByTime(150);

    const byDomain = (d: string) => h.published.filter((p) => p.domain === d);
    expect(byDomain('energy')).toHaveLength(1);
    expect(byDomain('water')).toHaveLength(1);
    expect(byDomain('energy')[0].items.map((i) => i.identifier)).toEqual(['LOJA-102', 'LOJA-102']);
    expect(byDomain('water')[0].items[0].identifier).toBe('LOJA-102');

    const overlay = api._settingsLive.overrides.get(CUST)!;
    for (const id of ['tb-1', 'tb-2', 'tb-hid']) {
      expect((overlay.get(id)!.get('identifier') as { value: string }).value).toBe('LOJA-102');
    }

    // Hidratação que começou ANTES do save não reverte nenhum dos três
    const ctxBefore = { ...(api._settingsCaptureContext() as object), rev: 0 }; // capturado antes do save
    const out = api._applySettingsOverrides('water', [{ ...w1, identifier: 'LOJA-101' }], ctxBefore)!;
    expect(out[0].identifier).toBe('LOJA-102');
  });
});
