// RFC-0243 O-11 (união) + ED-1517 — os dispositivos do mesmo LUC são (a) o gêmeo do ThingsBoard
// (findCommercialTwins) + (b) os irmãos do espaço no painel (findSpaceSiblings), de-duplicados por
// TB id, sem o device aberto. ED-1517: deixam de receber os dados comerciais em silêncio — só com
// "Aplicar em todos" no diálogo dos associados (o controller resolve a lista e grava).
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
  /** TB ids whose current values cannot be read (ED-1517) */
  currentFails?: string[];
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
    fetchCurrentSettings: vi.fn(async (id: string) => {
      if (id === 'tb-open') return { entity: { label: 'LOJA 101 ÁGUA' }, attributes: { identifier: 'L101', abl: 'antigo' } };
      if (opts.currentFails?.includes(id)) return { attributes: { identifier: 'L101' } }; // entidade falhou
      return {
        entity: { label: `Label ${id}` },
        attributes: { identifier: 'L101', abl: `abl-${id}`, ...(id === 'tb-e1' ? { gcdrDeviceId: 'g-e1' } : {}) },
      };
    }),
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
const CHANGES = [
  { field: 'abl', label: 'ABL', from: 'antigo', to: '120 m²' },
  { field: 'contract', label: 'Contrato', from: '', to: 'C-1' },
];
const resolve = (m: { controller: any }, identifier = 'L101') => m.controller.resolveLucAssociates(identifier);
const ids = (list: Array<{ tbId: string }>) => list.map((a) => a.tbId);
const allMeta = (associates: any[], generalChanges: any[] = CHANGES) => ({
  generalChanges,
  associatesChange: {
    scope: 'all',
    associates,
    lookupIdentifier: 'L101',
    origin: { tbDeviceId: 'tb-open', label: 'LOJA 101 ÁGUA', identifier: 'L101' },
  },
  changedBy: { id: '', email: 'operador@example.com', name: '' },
});

describe('SettingsController — ED-1517 associados do LUC (gêmeo do TB + irmãos do painel)', () => {
  it('resolução: união com de-dup, qualquer domínio (temperatura entra), valores atuais lidos do TB', async () => {
    const m = await openModal({
      tb: { L101: [tbRow('tb-e1', 'L101', { abl: '90' })] },
      panel: { L101: [sib('tb-e1', '3F_MEDIDOR'), sib('tb-h2', 'HIDROMETRO'), sib('tb-term', 'TERMOSTATO')] },
    });
    const list = await resolve(m);

    expect(ids(list)).toEqual(['tb-e1', 'tb-h2', 'tb-term']);
    expect(list[0]).toMatchObject({ source: 'both', gcdrDeviceId: 'g-e1', label: 'Label tb-e1' });
    expect(list[0].current).toMatchObject({ label: 'Label tb-e1', abl: 'abl-tb-e1' }); // TB vence o índice
    expect(list[2].source).toBe('sibling');
    expect(m.tbQueries()).toHaveLength(1); // só a da abertura (LUC inalterado → reaproveita)
  });

  it('só gêmeo do TB (painel sem irmãos) → perfil oposto ao aberto', async () => {
    const m = await openModal({ tb: { L101: [tbRow('tb-e1', 'L101')] }, panel: { L101: [] } });
    const list = await resolve(m);
    expect(ids(list)).toEqual(['tb-e1']);
    expect(list[0]).toMatchObject({ source: 'twin', deviceProfile: '3F_MEDIDOR', domain: 'energy' });
  });

  it('sem resolver (MAIN antiga) → só o gêmeo do TB; a nota avisa que a escolha é no salvar', async () => {
    const m = await openModal({ tb: { L101: [tbRow('tb-e1', 'L101')] } });
    expect(ids(await resolve(m))).toEqual(['tb-e1']);
    const note = document.querySelector('#commercial-twin-note')?.textContent || '';
    expect(note).toContain('Label tb-e1');
    expect(note).toContain('você escolhe se aplica em todos');
  });

  it('busca no TB falha → os irmãos do painel ainda entram (nova tentativa no TB)', async () => {
    const m = await openModal({ tbFails: true, panel: { L101: [sib('tb-h2', 'HIDROMETRO')] } });
    expect(ids(await resolve(m))).toEqual(['tb-h2']);
    expect(m.tbQueries()).toHaveLength(2); // abertura falhou → nova tentativa
  });

  it('resolver do painel falha → o gêmeo do TB ainda entra; leitura do valor atual que falha → currentFailed', async () => {
    const m = await openModal({
      tb: { L101: [tbRow('tb-e1', 'L101')] },
      panel: { L101: [] },
      panelThrows: true,
      currentFails: ['tb-e1'],
    });
    const list = await resolve(m);
    expect(ids(list)).toEqual(['tb-e1']);
    expect(list[0].currentFailed).toBe(true);
  });

  it('LUC diferente do da abertura → consulta o TB de novo com ele', async () => {
    const m = await openModal({ tb: { L101: [tbRow('tb-e1', 'L101')], L102: [tbRow('tb-e9', 'L102')] }, panel: { L102: [] } });
    expect(ids(await resolve(m, 'L102'))).toEqual(['tb-e9']);
    expect(m.tbQueries()).toHaveLength(2);
  });

  it('salvar sem "Aplicar em todos" → SÓ o device aberto (O-11 automático removido)', async () => {
    const m = await openModal({
      tb: { L101: [tbRow('tb-e1', 'L101')] },
      panel: { L101: [sib('tb-h2', 'HIDROMETRO')] },
    });
    await m.save(FORM, { generalChanges: CHANGES });
    expect(m.writes()).toEqual(['tb-open']);
    expect(events).toHaveLength(1);
    expect(events[0].entities.map((e: any) => e.deviceId)).toEqual(['tb-open']);

    const scoped = { ...allMeta([]), associatesChange: { ...allMeta([]).associatesChange, scope: 'one' } };
    await m.save(FORM, scoped);
    expect(m.writes()).toEqual(['tb-open', 'tb-open']);
  });

  it('"Aplicar em todos" → grava os campos em cada associado (temperatura não recebe ABL), evento único + GCDR com origem', async () => {
    const m = await openModal({
      tb: { L101: [tbRow('tb-e1', 'L101', { abl: '90' })] },
      panel: { L101: [sib('tb-h2', 'HIDROMETRO'), sib('tb-term', 'TERMOSTATO')] },
    });
    const associates = await resolve(m);
    await m.save(FORM, allMeta(associates));

    // irmãos do painel primeiro, depois o gêmeo só do TB; tb-term só receberia ABL/contrato → nada
    expect(m.writes()).toEqual(['tb-open', 'tb-h2', 'tb-e1']);
    expect(m.persister.saveServerScopeAttributes.mock.calls[1][1]).toMatchObject({ abl: '120 m²', contract: 'C-1' });
    expect(m.persister.saveServerScopeAttributes.mock.calls[1][1]).not.toHaveProperty('identifier');

    expect(events).toHaveLength(1);
    const [evt] = events;
    expect(evt.batchId).toMatch(/^[0-9a-f-]{36}$/);
    expect(evt.entities.map((e: any) => e.deviceId)).toEqual(['tb-open', 'tb-h2', 'tb-e1']);
    const byId = Object.fromEntries(evt.entities.map((e: any) => [e.deviceId, e.changes]));
    // `from` = valor atual lido antes do diálogo
    expect(byId['tb-e1'].attributes.abl).toEqual({ from: 'abl-tb-e1', to: '120 m²' });

    // GCDR: tb-e1 tem gcdrDeviceId → uma entrada com a origem e o batchId; tb-h2 não tem → só TB
    await vi.waitFor(() => expect(m.g2Calls()).toHaveLength(1));
    const [url, init] = m.g2Calls()[0] as any;
    expect(url).toContain('/devices/g-e1/changes');
    const body = JSON.parse(String(init.body));
    expect(body.changes).toEqual([
      { field: 'abl', from: 'abl-tb-e1', to: '120 m²' },
      { field: 'contract', from: '', to: 'C-1' },
    ]);
    expect(body.origin).toEqual({ tbDeviceId: 'tb-open', gcdrDeviceId: null, label: 'LOJA 101 ÁGUA', identifier: 'L101' });
    expect(body.batchId).toBe(evt.batchId);
  });

  it('falha parcial → resultado por id; a modal lista o dispositivo; evento só com os gravados', async () => {
    const m = await openModal({
      tb: { L101: [tbRow('tb-e1', 'L101')] },
      panel: { L101: [sib('tb-h2', 'HIDROMETRO')] },
      failIds: ['tb-h2'],
    });
    await m.save(FORM, allMeta(await resolve(m)));

    expect(m.writes()).toEqual(['tb-open', 'tb-h2', 'tb-e1']);
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(
        'Alteração não aplicada em 1 dispositivo do mesmo LUC: Label tb-h2 – TB-H2 (ABL, Contrato)'
      )
    );
    expect(events).toHaveLength(1);
    expect(events[0].entities.map((e: any) => e.deviceId)).toEqual(['tb-open', 'tb-e1']);
  });
});
