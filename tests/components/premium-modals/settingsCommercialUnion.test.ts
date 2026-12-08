// RFC-0243 O-11 (união) — dados comerciais (ABL / contrato / segmento / atividade) sincronizam com
// (a) o gêmeo do ThingsBoard (findCommercialTwins, como hoje) + (b) os irmãos do espaço no painel
// (findSpaceSiblings), de-duplicados por TB id, sem o device aberto, sem diálogo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// central-settings estende SettingsModalView: importar antes evita o ciclo de import no jsdom
import '../../../src/components/premium-modals/central-settings';
import { SettingsController } from '../../../src/components/premium-modals/settings/SettingsController';
import {
  resolveCommercialTargets,
  unionCommercialTargets,
} from '../../../src/components/premium-modals/settings/commercialTwin';
import type { SpaceSibling } from '../../../src/components/premium-modals/settings/spaceSiblings';
import { DEVICE_SETTINGS_CHANGED_EVENT } from '../../../src/components/premium-modals/settings/deviceSettingsEvents';

const flush = () => new Promise((r) => setTimeout(r, 0));
const isG2 = (url: unknown) => /\/api\/v1\/devices\/[^/]+\/changes$/.test(String(url));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const tbRow = (id: string, identifier: string, extra: Record<string, string> = {}) => ({
  entityId: { id },
  latest: {
    ENTITY_FIELD: { name: { value: `dev-${id}` }, label: { value: `Label ${id}` } },
    SERVER_ATTRIBUTE: Object.fromEntries(Object.entries({ identifier, ...extra }).map(([k, v]) => [k, { value: v }])),
  },
});

const sib = (tbId: string, deviceProfile: string, identifier = 'L101'): SpaceSibling => ({
  tbId,
  name: tbId.toUpperCase(),
  label: `Loja ${tbId}`,
  deviceProfile,
  identifier,
});

let events: any[] = [];
const onEvt = (e: Event) => events.push((e as CustomEvent).detail);

beforeEach(() => {
  events = [];
  localStorage.clear();
  document.body.innerHTML = '';
  window.addEventListener(DEVICE_SETTINGS_CHANGED_EVENT, onEvt);
  (window as any).MyIOOrchestrator = {
    gcdrApiBaseUrl: 'https://gcdr.test',
    gcdrApiKey: 'gcdr_cust_KEY',
    gcdrTenantId: 'tenant-1',
    gcdrCustomerId: 'cust-1',
  };
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  window.removeEventListener(DEVICE_SETTINGS_CHANGED_EVENT, onEvt);
  delete (window as any).MyIOOrchestrator;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = '';
});

// ─── helpers puros ───────────────────────────────────────────────────────────

describe('unionCommercialTargets', () => {
  it('gêmeos + irmãos de loja, de-dup por TB id, sem o device aberto; irmão fora de loja não entra', () => {
    const out = unionCommercialTargets({
      deviceId: 'tb-open',
      twins: [{ id: 'tb-e1', name: 'dev-e1', label: 'Label e1', attrs: { abl: '50' } }],
      siblings: [
        sib('tb-open', 'HIDROMETRO'),
        sib('tb-e1', '3F_MEDIDOR'),
        sib('tb-h2', 'HIDROMETRO'),
        sib('tb-h2', 'HIDROMETRO'),
        sib('tb-term', 'TERMOSTATO'),
        { tbId: 'tb-noprof', name: 'X' },
      ],
    });
    expect(out).toEqual([
      { id: 'tb-e1', name: 'Label e1', source: 'both', attrs: { abl: '50' } },
      { id: 'tb-h2', name: 'Loja tb-h2 – TB-H2', source: 'sibling', attrs: {} },
    ]);
  });

  it('resolveCommercialTargets: falha de um lado não derruba o outro', async () => {
    const twinsFail = await resolveCommercialTargets({
      deviceId: 'tb-open',
      findTwins: async () => {
        throw new Error('HTTP 500');
      },
      findSiblings: async () => [sib('tb-h2', 'HIDROMETRO')],
    });
    expect(twinsFail.twinsFailed).toBe(true);
    expect(twinsFail.targets.map((t) => t.id)).toEqual(['tb-h2']);

    const siblingsFail = await resolveCommercialTargets({
      deviceId: 'tb-open',
      findTwins: async () => [{ id: 'tb-e1', name: 'e1', label: '', attrs: {} }],
      findSiblings: async () => {
        throw new Error('boom');
      },
    });
    expect(siblingsFail.siblingsFailed).toBe(true);
    expect(siblingsFail.targets.map((t) => t.id)).toEqual(['tb-e1']);
  });
});

// ─── SettingsController (save) ───────────────────────────────────────────────

interface Opts {
  /** identifier (upper) → TB twin rows (opposite profile) */
  tb?: Record<string, any[]>;
  tbFails?: boolean;
  /** identifier (upper) → what MAIN's findDevicesByIdentifier returns; undefined → no resolver */
  panel?: Record<string, SpaceSibling[]>;
  panelThrows?: boolean;
  failIds?: string[];
}

async function openModal(opts: Opts = {}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (isG2(u)) return json({}, 201);
    if (u.includes('/annotations')) return json({ items: [], pagination: { page: 1, limit: 100, hasNext: false } });
    if (u.endsWith('/api/entitiesQuery/find')) {
      if (opts.tbFails) return json({ message: 'boom' }, 500);
      const body = JSON.parse(String(init?.body));
      const id = String(body.keyFilters[0].predicate.value.defaultValue).toUpperCase();
      return json({ data: opts.tb?.[id] || [] });
    }
    if (u.includes('/api/device/')) return json({ customerId: { id: 'cust-A' } });
    return json([]);
  });
  vi.stubGlobal('fetch', fetchMock);

  const persister = {
    saveEntityLabel: vi.fn(async (_id: string, label: string) => ({ ok: true, written: { label } })),
    saveServerScopeAttributes: vi.fn(async (id: string, attrs: Record<string, unknown>) => {
      if (opts.failIds?.includes(id)) {
        return { ok: false, failedKeys: Object.keys(attrs), error: { code: 'NETWORK_ERROR', message: 'HTTP 500' } };
      }
      return { ok: true, updatedKeys: Object.keys(attrs), written: { ...attrs } };
    }),
  };
  const fetcher = {
    fetchCurrentSettings: vi.fn(async () => ({
      entity: { label: 'LOJA 101 ÁGUA' },
      attributes: { identifier: 'L101', abl: 'antigo' },
    })),
  };
  if (opts.panel) {
    (window as any).MyIOOrchestrator.findDevicesByIdentifier = vi.fn((identifier: string) => {
      if (opts.panelThrows) throw new Error('index boom');
      return [{ tbId: 'tb-open', deviceProfile: 'HIDROMETRO', identifier: 'L101' }, ...(opts.panel![identifier.toUpperCase()] || [])];
    });
  }
  const controller = new SettingsController({
    deviceId: 'tb-open',
    jwtToken: 'jwt',
    label: 'LOJA 101 ÁGUA',
    domain: 'water',
    deviceProfile: 'HIDROMETRO',
    customerId: 'cust-A',
    dashboardCustomerId: 'cust-A',
    userEmail: 'operador@example.com',
    api: { tbBaseUrl: 'https://tb.test' },
    persister,
    fetcher,
  } as any);
  await controller.show();
  await flush();

  const save = async (formData: Record<string, any>, meta?: any) => {
    await (controller as any).handleSave(formData, meta);
    await flush();
  };
  const writes = () => persister.saveServerScopeAttributes.mock.calls.map((c) => c[0]);
  const commercialWrites = () =>
    persister.saveServerScopeAttributes.mock.calls.filter((c) => (c[1] as any).abl !== undefined).map((c) => c[0]);
  const tbQueries = () => fetchMock.mock.calls.filter((c) => String(c[0]).endsWith('/api/entitiesQuery/find'));
  const g2Calls = () => fetchMock.mock.calls.filter((c) => isG2(c[0]));
  return { controller, persister, fetchMock, save, writes, commercialWrites, tbQueries, g2Calls };
}

const FORM = { identifier: 'L101', abl: '120 m²', contract: 'C-1' };

describe('SettingsController — O-11 união gêmeo do TB + irmãos do painel', () => {
  it('união com de-dup: o device achado pelos dois lados é gravado uma vez; irmão fora de loja não', async () => {
    const m = await openModal({
      tb: { L101: [tbRow('tb-e1', 'L101', { abl: '90' })] },
      panel: { L101: [sib('tb-e1', '3F_MEDIDOR'), sib('tb-h2', 'HIDROMETRO'), sib('tb-term', 'TERMOSTATO')] },
    });
    await m.save(FORM);

    expect(m.writes()).toEqual(['tb-open', 'tb-e1', 'tb-h2']);
    expect(m.persister.saveServerScopeAttributes.mock.calls[1][1]).toMatchObject({ abl: '120 m²', contract: 'C-1' });
    expect(m.tbQueries()).toHaveLength(1); // só a da abertura (LUC inalterado → reaproveita)
  });

  it('só gêmeo do TB (painel sem irmãos)', async () => {
    const m = await openModal({ tb: { L101: [tbRow('tb-e1', 'L101')] }, panel: { L101: [] } });
    await m.save(FORM);
    expect(m.writes()).toEqual(['tb-open', 'tb-e1']);
  });

  it('só irmãos do painel (TB sem gêmeo) — inclusive outro sensor do MESMO perfil', async () => {
    const m = await openModal({ tb: {}, panel: { L101: [sib('tb-h2', 'HIDROMETRO'), sib('tb-e3', '3F_MEDIDOR')] } });
    await m.save(FORM);
    expect(m.writes()).toEqual(['tb-open', 'tb-h2', 'tb-e3']);
  });

  it('sem resolver (MAIN antiga) → exatamente o comportamento de hoje: só o gêmeo do TB', async () => {
    const m = await openModal({ tb: { L101: [tbRow('tb-e1', 'L101')] } });
    await m.save(FORM);
    expect(m.writes()).toEqual(['tb-open', 'tb-e1']);
    expect(m.tbQueries()).toHaveLength(1);
    // nota de abertura continua mostrando o gêmeo
    expect(document.querySelector('#commercial-twin-note')?.textContent).toContain('Label tb-e1');
  });

  it('busca no TB falha → os irmãos do painel ainda são sincronizados', async () => {
    const m = await openModal({ tbFails: true, panel: { L101: [sib('tb-h2', 'HIDROMETRO')] } });
    await m.save(FORM);
    expect(m.commercialWrites()).toEqual(['tb-open', 'tb-h2']);
    expect(m.tbQueries()).toHaveLength(2); // abertura falhou → nova tentativa no save
  });

  it('resolver do painel falha → o gêmeo do TB ainda é sincronizado', async () => {
    const m = await openModal({ tb: { L101: [tbRow('tb-e1', 'L101')] }, panel: { L101: [] }, panelThrows: true });
    await m.save(FORM);
    expect(m.writes()).toEqual(['tb-open', 'tb-e1']);
  });

  it('falha parcial → resultado por id; a modal lista o sensor não atualizado; evento só com os gravados', async () => {
    const m = await openModal({
      tb: { L101: [tbRow('tb-e1', 'L101')] },
      panel: { L101: [sib('tb-h2', 'HIDROMETRO')] },
      failIds: ['tb-h2'],
    });
    await m.save(FORM);

    expect(m.writes()).toEqual(['tb-open', 'tb-e1', 'tb-h2']);
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('Dados de cadastro não replicados em Loja tb-h2 – TB-H2')
    );
    expect(events).toHaveLength(1);
    expect(events[0].entities.map((e: any) => e.deviceId)).toEqual(['tb-open', 'tb-e1']);
  });

  it('evento: UM myio:device-settings-changed com os irmãos gravados e os campos comerciais; sem fila GCDR', async () => {
    const m = await openModal({
      tb: { L101: [tbRow('tb-e1', 'L101', { abl: '90', contract: 'C-1' })] },
      panel: { L101: [sib('tb-h2', 'HIDROMETRO')] },
    });
    await m.save(FORM);

    expect(events).toHaveLength(1);
    const [evt] = events;
    expect(evt.source).toBe('general');
    expect(evt.entities.map((e: any) => e.deviceId)).toEqual(['tb-open', 'tb-e1', 'tb-h2']);
    const byId = Object.fromEntries(evt.entities.map((e: any) => [e.deviceId, e.changes]));
    // gêmeo: `from` = valores lidos do TB; contrato igual → não é mudança
    expect(byId['tb-e1']).toEqual({ attributes: { abl: { from: '90', to: '120 m²' } } });
    // irmão do painel: valores anteriores desconhecidos → só `to`
    expect(byId['tb-h2']).toEqual({ attributes: { abl: { to: '120 m²' }, contract: { to: 'C-1' } } });
    // campos comerciais vão em `attributes` (informativos na MAIN, sem rehydrate) e nunca na fila GCDR
    expect(byId['tb-h2'].identifier).toBeUndefined();
    expect(m.g2Calls()).toHaveLength(0);
  });

  it('LUC trocado no mesmo save ("apenas este") → sincroniza com o espaço NOVO, não com o antigo', async () => {
    const m = await openModal({
      tb: { L101: [tbRow('tb-e1', 'L101')], L102: [tbRow('tb-e9', 'L102')] },
      panel: { L101: [sib('tb-h2', 'HIDROMETRO')], L102: [sib('tb-h5', 'HIDROMETRO', 'L102')] },
    });
    await m.save(
      { ...FORM, identifier: 'L102' },
      { identifierChange: { from: 'L101', to: 'L102', scope: 'one', siblings: [sib('tb-h2', 'HIDROMETRO')] } }
    );

    expect(m.writes()).toEqual(['tb-open', 'tb-e9', 'tb-h5']);
    expect(m.tbQueries()).toHaveLength(2); // abertura (L101) + save (L102)
    const lastQuery = JSON.parse(String((m.tbQueries()[1] as any)[1].body));
    expect(lastQuery.keyFilters[0].predicate.value.defaultValue).toBe('L102');
  });

  it('LUC trocado no mesmo save ("atualizar todos") → irmãos que receberam o LUC novo também recebem os dados', async () => {
    const m = await openModal({
      tb: { L101: [tbRow('tb-e1', 'L101')], L102: [] },
      // índice da MAIN ainda não viu o LUC novo dos irmãos (só depois do evento)
      panel: { L101: [sib('tb-h2', 'HIDROMETRO')], L102: [] },
    });
    await m.save(
      { ...FORM, identifier: 'L102' },
      { identifierChange: { from: 'L101', to: 'L102', scope: 'all', siblings: [sib('tb-h2', 'HIDROMETRO')] } }
    );

    // device, LUC do irmão, comercial do irmão
    expect(m.writes()).toEqual(['tb-open', 'tb-h2', 'tb-h2']);
    expect(m.persister.saveServerScopeAttributes.mock.calls[2][1]).toMatchObject({ abl: '120 m²' });
    expect(m.commercialWrites()).not.toContain('tb-e1');
    // um evento, o irmão aparece uma vez com LUC + dados comerciais
    expect(events).toHaveLength(1);
    const h2 = events[0].entities.find((e: any) => e.deviceId === 'tb-h2');
    expect(events[0].entities.filter((e: any) => e.deviceId === 'tb-h2')).toHaveLength(1);
    expect(h2.changes.identifier).toEqual({ from: 'L101', to: 'L102' });
    expect(h2.changes.attributes.abl).toEqual({ to: '120 m²' });
  });
});
