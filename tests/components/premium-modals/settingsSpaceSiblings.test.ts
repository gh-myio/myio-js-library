// RFC-0243 fatia A2 — LUC (identifier) compartilhado pelos sensores do espaço (AC-2).
// Helper findSpaceSiblings, diálogo de 3 opções, gravação "todos" (com falha parcial), evento
// único com entities[] + batchId, histórico GCDR pela fila do ED-1413 e o ✏️ inline.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// central-settings estende SettingsModalView: importar antes evita o ciclo de import no jsdom
import '../../../src/components/premium-modals/central-settings';
import { SettingsController } from '../../../src/components/premium-modals/settings/SettingsController';
import { DeviceProfileTab } from '../../../src/components/premium-modals/settings/device-profile/DeviceProfileTab';
import {
  IDENTIFIER_BTN_ALL,
  IDENTIFIER_BTN_CANCEL,
  IDENTIFIER_BTN_ONE,
  confirmIdentifierChange,
  findSpaceSiblings,
  type SpaceSibling,
} from '../../../src/components/premium-modals/settings/spaceSiblings';
import { LUC_BTN_ALL, LUC_BTN_CANCEL, LUC_BTN_ONE } from '../../../src/components/premium-modals/settings/lucAssociates';
import {
  buildIdentifierChangeEntry,
  recordIdentifierChanges,
} from '../../../src/components/premium-modals/settings/device-changes/deviceChangesQueue';
import { DEVICE_SETTINGS_CHANGED_EVENT } from '../../../src/components/premium-modals/settings/deviceSettingsEvents';

const flush = () => new Promise((r) => setTimeout(r, 0));
const isG2 = (url: unknown) => /\/api\/v1\/devices\/[^/]+\/changes$/.test(String(url));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const SIBLINGS: SpaceSibling[] = [
  { tbId: 'tb-hid', name: 'HID-0017', label: 'Loja 101 – Água', deviceProfile: 'HIDROMETRO', domain: 'water', identifier: 'loja-101', gcdrDeviceId: 'gcdr-hid' },
  { tbId: 'tb-3f2', name: '3F-0042', label: 'Loja 101 – Energia 2', deviceProfile: '3F_MEDIDOR', domain: 'energy', identifier: 'LOJA-101' },
];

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
});

afterEach(() => {
  window.removeEventListener(DEVICE_SETTINGS_CHANGED_EVENT, onEvt);
  delete (window as any).MyIOOrchestrator;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = '';
});

const clickDialog = (label: string) => {
  const btn = Array.from(document.querySelectorAll<HTMLButtonElement>('.myio-dialog__btn')).find(
    (b) => b.textContent === label
  );
  if (!btn) throw new Error(`dialog button "${label}" not found`);
  btn.click();
};

// ─── findSpaceSiblings ───────────────────────────────────────────────────────

describe('findSpaceSiblings', () => {
  it('com resolver: mesmo LUC (sem diferenciar maiúsculas/espaços), sem o device aberto, sem duplicar', async () => {
    const resolver = vi.fn(() => [
      { tbId: 'tb-open', name: '3F-0001', identifier: 'LOJA-101' },
      ...SIBLINGS,
      { tbId: 'tb-hid', name: 'dup', identifier: 'LOJA-101' },
      { tbId: 'tb-other', name: 'X', identifier: 'LOJA-999' },
    ]);
    const out = await findSpaceSiblings({ identifier: '  Loja-101 ', deviceId: 'tb-open', resolver });
    expect(resolver).toHaveBeenCalledWith('Loja-101');
    expect(out.map((s) => s.tbId)).toEqual(['tb-hid', 'tb-3f2']);
  });

  it('resolver padrão = window.MyIOOrchestrator.findDevicesByIdentifier (async também)', async () => {
    (window as any).MyIOOrchestrator.findDevicesByIdentifier = vi.fn(async () => SIBLINGS);
    const out = await findSpaceSiblings({ identifier: 'LOJA-101', deviceId: 'tb-open' });
    expect(out).toHaveLength(2);
  });

  it('sem resolver (MAIN antiga / null) → [] — sem diálogo, comportamento de hoje', async () => {
    expect(await findSpaceSiblings({ identifier: 'LOJA-101', deviceId: 'tb-open' })).toEqual([]);
    expect(await findSpaceSiblings({ identifier: 'LOJA-101', deviceId: 'tb-open', resolver: null })).toEqual([]);
  });

  it('identifier vazio ou resolver que falha → []', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await findSpaceSiblings({ identifier: ' ', deviceId: 'x', resolver: () => SIBLINGS })).toEqual([]);
    const boom = () => {
      throw new Error('boom');
    };
    expect(await findSpaceSiblings({ identifier: 'L', deviceId: 'x', resolver: boom })).toEqual([]);
    expect(warn).toHaveBeenCalled();
  });
});

describe('confirmIdentifierChange', () => {
  it('zero irmãos → "one" sem abrir diálogo', async () => {
    const openDialog = vi.fn();
    expect(await confirmIdentifierChange({ from: 'A', to: 'B', siblings: [], openDialog })).toBe('one');
    expect(openDialog).not.toHaveBeenCalled();
  });

  it('lista "label – name" e oferece as 3 opções; dispensar = cancelar', async () => {
    const openDialog = vi.fn(async () => null);
    expect(await confirmIdentifierChange({ from: 'LOJA-101', to: 'LOJA-102', siblings: SIBLINGS, openDialog })).toBe(
      'cancel'
    );
    const params = openDialog.mock.calls[0][0] as any;
    expect(params.message).toContain('Você está alterando o LUC "LOJA-101"');
    expect(params.message).toContain('• Loja 101 – Água – HID-0017');
    expect(params.message).toContain('• Loja 101 – Energia 2 – 3F-0042');
    expect(params.buttons.map((b: any) => b.label)).toEqual([IDENTIFIER_BTN_ONE, IDENTIFIER_BTN_ALL, IDENTIFIER_BTN_CANCEL]);
  });
});

// ─── Fila GCDR (ED-1413) ─────────────────────────────────────────────────────

describe('buildIdentifierChangeEntry / recordIdentifierChanges', () => {
  const g2Fetch = () => {
    const fetchMock = vi.fn(async () => json({}, 201));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  it('corpo: changes [{ field: identifier, from, to }] + batchId opcional', () => {
    const e = buildIdentifierChangeEntry({ gcdrDeviceId: 'g1', from: 'A', to: 'B', batchId: 'batch-1' });
    expect(e.body).toMatchObject({
      source: 'tb-settings-modal',
      changes: [{ field: 'identifier', from: 'A', to: 'B' }],
      batchId: 'batch-1',
    });
    expect(buildIdentifierChangeEntry({ gcdrDeviceId: 'g1', from: 'A', to: 'B' }).body).not.toHaveProperty('batchId');
  });

  it('"apenas este" → 1 entrada; o POST leva occurredAt (exigido pelo schema do GCDR)', async () => {
    const fetchMock = g2Fetch();
    const entries = recordIdentifierChanges(
      { targets: [{ tbDeviceId: 'tb-open', gcdrDeviceId: 'g-open', from: 'A' }], to: 'B' },
      { scope: 'cust-1' }
    );
    expect(entries).toHaveLength(1);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(String((fetchMock.mock.calls[0] as any)[1].body));
    expect(body.occurredAt).toBe(entries[0].createdAt);
    expect(body).not.toHaveProperty('batchId');
  });

  it('"todos" → N entradas, changeIds distintos, mesmo batchId; sem gcdrDeviceId = pulado com warn', async () => {
    const fetchMock = g2Fetch();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const entries = recordIdentifierChanges(
      {
        targets: [
          { tbDeviceId: 'tb-open', gcdrDeviceId: 'g-open', from: 'A' },
          { tbDeviceId: 'tb-hid', gcdrDeviceId: 'g-hid', from: 'a' },
          { tbDeviceId: 'tb-3f2', gcdrDeviceId: null, from: 'A' },
        ],
        to: 'B',
        batchId: 'batch-9',
      },
      { scope: 'cust-1' }
    );
    expect(entries.map((e) => e.gcdrDeviceId)).toEqual(['g-open', 'g-hid']);
    expect(new Set(entries.map((e) => e.changeId)).size).toBe(2);
    expect(entries.every((e) => e.body.batchId === 'batch-9')).toBe(true);
    expect(warn.mock.calls.some((c) => String(c[0]).includes('sem gcdrDeviceId'))).toBe(true);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });
});

// ─── Modal (aba Geral) ───────────────────────────────────────────────────────

async function openModal(opts: { siblings?: SpaceSibling[]; failSibling?: string; failDevice?: boolean } = {}) {
  const fetchMock = vi.fn(async (url: string) => {
    if (isG2(url)) return json({}, 201);
    if (String(url).includes('/annotations')) {
      return json({ items: [], pagination: { page: 1, limit: 100, hasNext: false } });
    }
    return json([]);
  });
  vi.stubGlobal('fetch', fetchMock);
  const persister = {
    saveEntityLabel: vi.fn(async (_id: string, label: string) => ({ ok: true, written: { label } })),
    saveServerScopeAttributes: vi.fn(async (id: string, attrs: Record<string, unknown>) => {
      if ((id === 'tb-open' && opts.failDevice) || id === opts.failSibling) {
        return { ok: false, failedKeys: Object.keys(attrs), error: { code: 'NETWORK_ERROR', message: 'HTTP 500' } };
      }
      return { ok: true, updatedKeys: Object.keys(attrs), written: { ...attrs } };
    }),
  };
  // ED-1517: the associates' current values are read before the dialog (TB label + SERVER_SCOPE)
  const fetcher = {
    fetchCurrentSettings: vi.fn(async (id: string) => {
      if (id === 'tb-open') {
        return { entity: { label: 'LOJA 101' }, attributes: { identifier: 'LOJA-101', gcdrDeviceId: 'g-open' } };
      }
      const s = (opts.siblings ?? SIBLINGS).find((x) => x.tbId === id);
      return { entity: { label: s?.label ?? '' }, attributes: { identifier: s?.identifier ?? '' } };
    }),
  };
  const resolver = vi.fn(() => [{ tbId: 'tb-open', name: '3F-0001', identifier: 'LOJA-101' }, ...(opts.siblings ?? SIBLINGS)]);
  const controller = new SettingsController({
    deviceId: 'tb-open',
    jwtToken: 'jwt',
    label: 'LOJA 101',
    domain: 'energy',
    holdingAdmin: true, // Identificador editável
    dashboardCustomerId: 'cust-tb',
    userEmail: 'operador@example.com',
    api: { tbBaseUrl: 'https://tb.test' },
    persister,
    fetcher,
    spaceSiblingsResolver: resolver,
  } as any);
  await controller.show();
  await flush();

  const saveIdentifier = async (value: string) => {
    const input = document.querySelector<HTMLInputElement>('#identifier')!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector<HTMLButtonElement>('.btn-save')!.click();
    await flush();
    await flush();
  };
  const g2Bodies = () =>
    fetchMock.mock.calls.filter((c) => isG2(c[0])).map((c) => JSON.parse(String((c as any)[1].body)));
  const writtenIds = () => persister.saveServerScopeAttributes.mock.calls.map((c) => c[0]);
  return { controller, persister, resolver, fetchMock, saveIdentifier, g2Bodies, writtenIds };
}

// ED-1517: na aba Geral a troca de LUC usa o diálogo único dos associados (Cancelar / Apenas
// este / Aplicar em todos); o ✏️ da aba Perfil (abaixo) continua com confirmIdentifierChange.
describe('SettingsController — troca de LUC com irmãos do espaço (aba Geral)', () => {
  it('sem irmãos no painel → só a confirmação de/para do LUC; grava só o device e registra 1 entrada no GCDR', async () => {
    const m = await openModal({ siblings: [] });
    await m.saveIdentifier('LOJA-102');

    // ED-1413 (aba Geral): trocar só o LUC também pergunta — um diálogo, sem a parte dos irmãos
    expect(document.querySelectorAll('.myio-dialog-overlay')).toHaveLength(1);
    expect(document.querySelector('.myio-dialog__message')!.textContent).toContain(
      'Trocar o identificador de "LOJA-101" para "LOJA-102"?'
    );
    expect(m.persister.saveServerScopeAttributes).not.toHaveBeenCalled();
    clickDialog('Confirmar');
    await flush();
    await vi.waitFor(() => expect(m.writtenIds()).toEqual(['tb-open']));
    await vi.waitFor(() => expect(m.g2Bodies()).toHaveLength(1));
    expect(m.g2Bodies()[0].changes).toEqual([{ field: 'identifier', from: 'LOJA-101', to: 'LOJA-102' }]);
    expect(events).toHaveLength(1);
    expect(events[0].batchId).toBeUndefined();
  });

  it('irmãos resolvidos ANTES da gravação, com o LUC antigo; Cancelar → nada gravado, sem evento, modal aberta', async () => {
    const m = await openModal();
    await m.saveIdentifier('LOJA-102');

    expect(m.resolver).toHaveBeenCalledWith('LOJA-101');
    expect(document.querySelectorAll('.myio-dialog-overlay')).toHaveLength(1); // um diálogo só
    expect(document.querySelector('.myio-dialog__message')!.textContent).toContain('Loja 101 – Água – HID-0017');
    clickDialog(LUC_BTN_CANCEL);
    await flush();
    await flush();

    expect(m.persister.saveServerScopeAttributes).not.toHaveBeenCalled();
    expect(events).toHaveLength(0);
    expect(m.g2Bodies()).toHaveLength(0);
    expect(document.querySelector('.myio-device-settings-overlay')).not.toBeNull();
    expect(document.querySelector<HTMLInputElement>('#identifier')!.value).toBe('LOJA-102');
  });

  it('"apenas este" → só o device aberto é gravado e anotado; irmãos mantêm o LUC', async () => {
    const m = await openModal();
    await m.saveIdentifier('LOJA-102');
    clickDialog(LUC_BTN_ONE);

    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(m.writtenIds()).toEqual(['tb-open']);
    expect(events[0].entities.map((e: any) => e.deviceId)).toEqual(['tb-open']);
    expect(events[0].entities[0].changes.identifier).toEqual({ from: 'LOJA-101', to: 'LOJA-102' });
    expect(events[0].batchId).toBeUndefined();
    await vi.waitFor(() => expect(m.g2Bodies()).toHaveLength(1));
    expect(m.fetchMock.mock.calls.filter((c) => isG2(c[0]))[0][0]).toContain('/devices/g-open/changes');
  });

  it('"aplicar em todos" → um write por TB id, UM evento com entities[] = ids gravados + batchId, N entradas GCDR', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = await openModal();
    await m.saveIdentifier('LOJA-102');
    clickDialog(LUC_BTN_ALL);

    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(m.writtenIds()).toEqual(['tb-open', 'tb-hid', 'tb-3f2']);
    expect(m.persister.saveServerScopeAttributes.mock.calls[1][1]).toMatchObject({ identifier: 'LOJA-102' });

    const [evt] = events;
    expect(evt.source).toBe('general');
    expect(evt.batchId).toMatch(/^[0-9a-f-]{36}$/);
    expect(evt.entities.map((e: any) => e.deviceId)).toEqual(['tb-open', 'tb-hid', 'tb-3f2']);
    expect(evt.entities[1].changes.identifier).toEqual({ from: 'loja-101', to: 'LOJA-102' });

    // tb-3f2 sem gcdrDeviceId → pulado (warn); os outros dois com o mesmo batchId
    await vi.waitFor(() => expect(m.g2Bodies()).toHaveLength(2));
    const bodies = m.g2Bodies();
    expect(bodies.every((b) => b.batchId === evt.batchId)).toBe(true);
    // ED-1517: o associado leva a origem (device aberto + LUC); o aberto não
    const hid = bodies.find((b) => b.origin)!;
    expect(hid.changes).toEqual([{ field: 'identifier', from: 'loja-101', to: 'LOJA-102' }]);
    expect(hid.origin).toMatchObject({ tbDeviceId: 'tb-open', identifier: 'LOJA-101', label: 'LOJA 101' });
    expect(bodies.filter((b) => !b.origin)).toHaveLength(1);
    expect(new Set(bodies.map((b) => b.changeId)).size).toBe(2);
    expect(warn.mock.calls.some((c) => String(c[0]).includes('sem gcdrDeviceId'))).toBe(true);
  });

  it('falha parcial → evento só com os gravados; a modal lista o dispositivo em que falhou', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = await openModal({ failSibling: 'tb-hid' });
    await m.saveIdentifier('LOJA-102');
    clickDialog(LUC_BTN_ALL);

    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0].entities.map((e: any) => e.deviceId)).toEqual(['tb-open', 'tb-3f2']);
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(
        'Alteração não aplicada em 1 dispositivo do mesmo LUC: Loja 101 – Água – HID-0017 (Identificador / LUC / SUC)'
      )
    );
    // sem rollback: o device aberto e o outro irmão continuam gravados
    await vi.waitFor(() => expect(m.g2Bodies()).toHaveLength(1)); // tb-open (tb-3f2 sem gcdrDeviceId)
  });

  it('falha no device aberto → associados não são gravados e a modal avisa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = await openModal({ failDevice: true });
    await m.saveIdentifier('LOJA-102');
    clickDialog(LUC_BTN_ALL);

    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(
        'Não aplicado nos dispositivos do mesmo LUC (falhou neste dispositivo): Identificador / LUC / SUC'
      )
    );
    expect(m.writtenIds()).toEqual(['tb-open']);
    expect(events).toHaveLength(0);
    expect(m.g2Bodies()).toHaveLength(0);
  });
});

// ─── ✏️ inline (Perfil Disp.) ────────────────────────────────────────────────

describe('DeviceProfileTab — ✏️ identifier passa pelo mesmo helper/diálogo/gravação', () => {
  async function openTab(failSibling?: string) {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (isG2(url)) return json({}, 201);
      if (init?.method === 'POST') {
        return failSibling && String(url).includes(`/DEVICE/${failSibling}/`) ? json({}, 500) : json({});
      }
      if (String(url).includes('/values/attributes/SERVER_SCOPE')) {
        return json([
          { key: 'identifier', value: 'LOJA-101' },
          { key: 'gcdrDeviceId', value: 'g-open' },
        ]);
      }
      return json({ id: { id: 'tb-open', entityType: 'DEVICE' }, name: '3F-0001', label: 'LOJA 101' });
    });
    vi.stubGlobal('fetch', fetchMock);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const resolver = vi.fn(() => SIBLINGS);
    const tab = new DeviceProfileTab({
      container,
      deviceId: 'tb-open',
      jwtToken: 'jwt',
      tbBaseUrl: 'https://tb.test',
      domain: 'energy',
      dashboardCustomerId: 'cust-tb',
      spaceSiblingsResolver: resolver,
      gcdrScope: 'cust-1',
      changedBy: () => ({ id: '', email: 'op@example.com', name: '' }),
    });
    await tab.init();
    const edit = async (value: string) => {
      (container.querySelector('[data-field="identifier"] [data-action="edit"]') as HTMLButtonElement).click();
      await flush();
      (container.querySelector('[data-field="identifier"] input[data-edit]') as HTMLInputElement).value = value;
      (container.querySelector('[data-field="identifier"] [data-action="save"]') as HTMLButtonElement).click();
      await flush();
      await flush();
    };
    const posts = () =>
      fetchMock.mock.calls
        .filter((c) => (c as any)[1]?.method === 'POST' && !isG2(c[0]))
        .map((c) => String(c[0]));
    const g2Bodies = () =>
      fetchMock.mock.calls.filter((c) => isG2(c[0])).map((c) => JSON.parse(String((c as any)[1].body)));
    return { container, resolver, edit, posts, g2Bodies };
  }

  it('Cancelar → nada gravado, sem evento, editor continua aberto', async () => {
    const t = await openTab();
    await t.edit('LOJA-102');
    expect(t.resolver).toHaveBeenCalledWith('LOJA-101');
    clickDialog(IDENTIFIER_BTN_CANCEL);
    await flush();
    await flush();
    expect(t.posts()).toHaveLength(0);
    expect(events).toHaveLength(0);
    const input = t.container.querySelector('[data-field="identifier"] input[data-edit]') as HTMLInputElement;
    expect(input.value).toBe('LOJA-102');
    expect((t.container.querySelector('[data-field="identifier"] [data-action="save"]') as HTMLButtonElement).disabled).toBe(
      false
    );
  });

  it('"atualizar todos" → grava os 3, um evento device-profile com batchId; falha parcial vira aviso na linha', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await openTab('tb-3f2');
    await t.edit('LOJA-102');
    clickDialog(IDENTIFIER_BTN_ALL);

    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(t.posts().map((u) => u.match(/DEVICE\/([^/]+)\//)![1])).toEqual(['tb-open', 'tb-hid', 'tb-3f2']);
    expect(events[0].source).toBe('device-profile');
    expect(events[0].batchId).toMatch(/^[0-9a-f-]{36}$/);
    expect(events[0].entities.map((e: any) => e.deviceId)).toEqual(['tb-open', 'tb-hid']);
    await vi.waitFor(() => expect(t.g2Bodies()).toHaveLength(2));
    expect(t.g2Bodies().every((b) => b.batchId === events[0].batchId)).toBe(true);
    expect(t.g2Bodies()[0].changedBy).toMatchObject({ email: 'op@example.com' });
    const notice = t.container.querySelector('[data-notice-for="identifier"]')!;
    expect(notice.textContent).toContain('Loja 101 – Energia 2 – 3F-0042');
    expect(notice.textContent).toContain('mantêm o LUC antigo');
  });

  it('"apenas este" → só o device aberto, 1 entrada GCDR, sem batchId', async () => {
    const t = await openTab();
    await t.edit('LOJA-102');
    clickDialog(IDENTIFIER_BTN_ONE);

    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(t.posts()).toHaveLength(1);
    expect(events[0].entities).toEqual([
      { deviceId: 'tb-open', changes: { identifier: { from: 'LOJA-101', to: 'LOJA-102' } } },
    ]);
    expect(events[0].batchId).toBeUndefined();
    await vi.waitFor(() => expect(t.g2Bodies()).toHaveLength(1));
    expect(t.g2Bodies()[0]).not.toHaveProperty('batchId');
  });
});
