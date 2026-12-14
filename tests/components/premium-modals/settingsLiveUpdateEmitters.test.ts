// RFC-0243 (ED-1453) fatia A — emissores de `myio:device-settings-changed` na lib.
// Persistência pelo modal com transporte simulado (fetch): o que foi gravado no TB é
// exatamente o que o evento carrega; save parcial emite só o que chegou; falha total
// não emite (AC-9). DeviceProfileTab: evento por ✔️, aviso inline, spinner, sem alert()
// (AC-3/4/10/12). AnnotationsTab / ExclusionGroupsTab mantêm os eventos legados.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// central-settings estende SettingsModalView: importar antes evita o ciclo de import no jsdom
import '../../../src/components/premium-modals/central-settings';
import { SettingsController } from '../../../src/components/premium-modals/settings/SettingsController';
import { DeviceProfileTab } from '../../../src/components/premium-modals/settings/device-profile/DeviceProfileTab';
import { ExclusionGroupsTab } from '../../../src/components/premium-modals/settings/exclusion-groups/ExclusionGroupsTab';
import { AnnotationsTab } from '../../../src/components/premium-modals/settings/annotations/AnnotationsTab';
import {
  DEVICE_SETTINGS_CHANGED_EVENT,
  emitDeviceSettingsChanged,
  normalizeSettingValue,
} from '../../../src/components/premium-modals/settings/deviceSettingsEvents';
import * as lib from '../../../src/index';

const flush = () => new Promise((r) => setTimeout(r, 0));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let events: any[] = [];
const onEvt = (e: Event) => events.push((e as CustomEvent).detail);

beforeEach(() => {
  events = [];
  localStorage.clear();
  document.body.innerHTML = '';
  window.addEventListener(DEVICE_SETTINGS_CHANGED_EVENT, onEvt);
  (window as any).MyIOUtils = { customerTB_ID: 'cust-1' };
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  window.removeEventListener(DEVICE_SETTINGS_CHANGED_EVENT, onEvt);
  delete (window as any).MyIOUtils;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  localStorage.clear();
});

describe('deviceSettingsEvents', () => {
  it('nome exportado pela lib e normalização (JSON objeto ≡ string, strings aparadas)', () => {
    expect(lib.DEVICE_SETTINGS_CHANGED_EVENT).toBe('myio:device-settings-changed');
    expect(typeof lib.emitDeviceSettingsChanged).toBe('function');
    expect(normalizeSettingValue({ b: 1, a: [1, 2] })).toBe(normalizeSettingValue(' {"a":[1,2],"b":1} '));
    expect(normalizeSettingValue(' x ')).toBe('x');
    expect(normalizeSettingValue(100)).toBe(normalizeSettingValue('100'));
  });

  it('sem mudanças → não despacha nada; entidades vazias são descartadas', () => {
    expect(emitDeviceSettingsChanged({ source: 'general', entities: [{ deviceId: 'd', changes: {} }] })).toBeNull();
    const out = emitDeviceSettingsChanged({
      source: 'general',
      entities: [
        { deviceId: 'd', changes: {} },
        { deviceId: 'e', changes: { label: { to: 'X' } } },
      ],
    });
    expect(out!.entities.map((e) => e.deviceId)).toEqual(['e']);
    expect(events).toHaveLength(1);
    expect(events[0].ts).toEqual(expect.any(Number));
  });
});

// ---------------------------------------------------------------------------
// SettingsController (Geral) — transporte simulado, persister REAL
// ---------------------------------------------------------------------------

type Transport = {
  label?: number; // status do POST /api/device
  attrs?: Record<string, number>; // status do POST de atributos, por deviceId
  twin?: boolean;
};

function installTransport(t: Transport = {}) {
  const requests: Array<{ method: string; url: string; body: any; status: number }> = [];
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    let res: Response;
    if (method === 'POST' && url.endsWith('/api/device')) {
      res = t.label && t.label >= 400 ? new Response('boom', { status: t.label }) : json(body);
    } else if (method === 'POST' && /\/DEVICE\/([^/]+)\/attributes\/SERVER_SCOPE$/.test(url)) {
      const id = url.match(/\/DEVICE\/([^/]+)\//)![1];
      const status = t.attrs?.[id] ?? 200;
      res = status >= 400 ? new Response('boom', { status }) : json({});
    } else if (method === 'POST' && url.endsWith('/api/entitiesQuery/find')) {
      res = json({
        data: t.twin
          ? [
              {
                entityId: { id: 'tb-twin' },
                latest: {
                  ENTITY_FIELD: { name: { value: 'HID 112' }, label: { value: 'LOJA 112 AGUA' } },
                  SERVER_ATTRIBUTE: { identifier: { value: 'L-112' }, abl: { value: '100' } },
                },
              },
            ]
          : [],
      });
    } else if (method === 'GET' && url.endsWith('/api/device/tb-twin')) {
      res = json({ id: { id: 'tb-twin' }, customerId: { id: 'cust-1' } });
    } else if (method === 'GET' && /\/api\/device\/[^/]+$/.test(url)) {
      res = json({ id: { id: 'tb-dev-1' }, name: 'DEV', label: 'outback' });
    } else {
      res = new Response('[]', { status: 200 });
    }
    requests.push({ method, url, body, status: res.status });
    return res;
  });
  vi.stubGlobal('fetch', fetchMock);
  return requests;
}

async function openGeral(
  opts: {
    attributes?: Record<string, unknown>;
    deviceType?: string;
    deviceProfile?: string;
    customerId?: string;
    tbLabel?: string;
  } = {}
) {
  const fetcher = {
    fetchCurrentSettings: vi.fn(async (id: string) =>
      // ED-1517: current values of the TB twin (associate), read before the dialog
      id === 'tb-twin'
        ? { entity: { label: 'LOJA 112 AGUA' }, attributes: { identifier: 'L-112', abl: '100' } }
        : {
            entity: { label: opts.tbLabel ?? 'outback' },
            attributes: { floor: 'L1', identifier: 'L-112', ...(opts.attributes || {}) },
          }
    ),
  };
  const controller = new SettingsController({
    deviceId: 'tb-dev-1',
    jwtToken: 'jwt',
    label: 'outback',
    domain: 'energy',
    deviceType: opts.deviceType ?? '3F_MEDIDOR',
    deviceProfile: opts.deviceProfile ?? '3F_MEDIDOR',
    customerId: opts.customerId,
    userEmail: 'operador@example.com',
    api: { tbBaseUrl: 'https://tb.test' },
    fetcher,
  } as any);
  await controller.show();
  await flush();

  const setField = (name: string, value: string) => {
    const el = document.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  // ED-1413 (aba Geral): any changed field asks for one confirmation before saving
  /** `confirm`: the primary button (Confirmar / "Apenas este"); a label: that dialog button. */
  const save = async (confirm: boolean | string = false) => {
    document.querySelector<HTMLButtonElement>('.btn-save')!.click();
    await flush();
    await flush();
    if (typeof confirm === 'string') {
      Array.from(document.querySelectorAll<HTMLButtonElement>('.myio-dialog__btn'))
        .find((b) => b.textContent === confirm)
        ?.click();
      await flush();
    } else if (confirm) {
      document.querySelector<HTMLButtonElement>('.myio-dialog__btn--primary')?.click();
      await flush();
    }
    await flush();
    await flush();
  };
  return { controller, setField, save };
}

const writesTo = (requests: ReturnType<typeof installTransport>, deviceId: string) =>
  requests.filter((r) => r.method === 'POST' && r.url.includes(`/DEVICE/${deviceId}/attributes/SERVER_SCOPE`));

describe('SettingsController — evento construído a partir das gravações (AC-9)', () => {
  it('sucesso total: o evento carrega exatamente o que foi gravado e só o que mudou', async () => {
    const requests = installTransport();
    const { setField, save } = await openGeral();
    setField('label', 'nova loja');
    setField('floor', 'L3');
    await save(true);

    await vi.waitFor(() => expect(events).toHaveLength(1));
    const labelPost = requests.find((r) => r.method === 'POST' && r.url.endsWith('/api/device'))!;
    const attrPost = writesTo(requests, 'tb-dev-1')[0];
    const [evt] = events;
    expect(evt).toMatchObject({ source: 'general', domain: 'energy', dashboardCustomerId: 'cust-1' });
    expect(evt.entities).toHaveLength(1);
    const { deviceId, changes, failed } = evt.entities[0];
    expect(deviceId).toBe('tb-dev-1');
    expect(failed).toBeUndefined();
    expect(changes.label).toEqual({ from: 'outback', to: labelPost.body.label });
    expect(changes.label.to).toBe('NOVA LOJA');
    expect(changes.attributes.floor).toEqual({ from: 'L1', to: attrPost.body.floor });
    // identifier foi reenviado com o mesmo valor → não é mudança; lastUpdatedTime nunca entra
    expect(attrPost.body.identifier).toBe('L-112');
    expect(changes.identifier).toBeUndefined();
    expect(changes.attributes.lastUpdatedTime).toBeUndefined();
  });

  it('deviceMapInstaneousPower: o evento carrega o JSON construído pelo persister (objeto)', async () => {
    const requests = installTransport();
    const { setField, save } = await openGeral({ deviceType: 'ELEVADOR', deviceProfile: 'ELEVADOR' });
    setField('normalLimitDownConsumption', '10');
    setField('normalLimitUpConsumption', '500');
    await save(true);

    await vi.waitFor(() => expect(events).toHaveLength(1));
    const body = writesTo(requests, 'tb-dev-1')[0].body;
    expect(body.normalLimitUpConsumption).toBeUndefined(); // campos planos não vão ao TB
    const change = events[0].entities[0].changes.deviceMapInstaneousPower;
    expect(typeof change.to).toBe('object');
    expect(change.to).toEqual(body.deviceMapInstaneousPower);
  });

  it('só a etiqueta gravou (atributos falharam) → emite só a etiqueta e mostra o erro', async () => {
    installTransport({ attrs: { 'tb-dev-1': 500 } });
    const { setField, save } = await openGeral();
    setField('label', 'nova loja');
    setField('floor', 'L3');
    await save(true);

    await vi.waitFor(() => expect(events).toHaveLength(1));
    const entity = events[0].entities[0];
    expect(Object.keys(entity.changes)).toEqual(['label']);
    expect(entity.failed).toEqual(expect.arrayContaining(['floor']));
    expect(document.querySelector('.myio-device-settings-overlay')).not.toBeNull(); // não fechou
  });

  it('só os atributos gravaram (etiqueta falhou) → emite os atributos, não a etiqueta', async () => {
    installTransport({ label: 500 });
    const { setField, save } = await openGeral();
    setField('label', 'nova loja');
    setField('floor', 'L3');
    await save(true);

    await vi.waitFor(() => expect(events).toHaveLength(1));
    const entity = events[0].entities[0];
    expect(entity.changes.label).toBeUndefined();
    expect(entity.changes.attributes.floor.to).toBe('L3');
    expect(entity.failed).toEqual(['label']);
  });

  it('falha total → nenhum evento', async () => {
    installTransport({ label: 500, attrs: { 'tb-dev-1': 500 } });
    const { setField, save } = await openGeral();
    setField('label', 'nova loja');
    setField('floor', 'L3');
    await save(true);
    await flush();
    expect(events).toHaveLength(0);
  });

  it('nada mudou → nenhum evento; depois de um save parcial, a nova tentativa emite só o que é novo', async () => {
    installTransport({ attrs: { 'tb-dev-1': 500 } });
    // etiqueta já em maiúsculas no TB: o reenvio dela não é mudança
    const { setField, save } = await openGeral({ tbLabel: 'OUTBACK' });
    await save(); // nada mudou
    await flush();
    expect(events).toHaveLength(0);

    setField('label', 'nova loja');
    setField('floor', 'L3');
    await save(true);
    await vi.waitFor(() => expect(events).toHaveLength(1));

    installTransport(); // agora os atributos passam
    // etiqueta já está no TB (estado carregado atualizado) → só o andar, que ainda pede confirmação
    await save(true);
    await vi.waitFor(() => expect(events).toHaveLength(2));
    expect(events[1].entities[0].changes.label).toBeUndefined();
    expect(events[1].entities[0].changes.attributes.floor.to).toBe('L3');
  });

  it('gêmeo da loja ("Aplicar em todos") com falha → emite o device; gêmeo OK → uma entidade por device gravado', async () => {
    installTransport({ twin: true, attrs: { 'tb-twin': 500 } });
    const a = await openGeral({ customerId: 'cust-1' });
    a.setField('abl', '200');
    await a.save('Aplicar em todos');
    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0].entities.map((e: any) => e.deviceId)).toEqual(['tb-dev-1']);
    expect(events[0].entities[0].changes.attributes.abl.to).toBe('200');

    document.body.innerHTML = '';
    events = [];
    const requests = installTransport({ twin: true });
    const b = await openGeral({ customerId: 'cust-1' });
    b.setField('abl', '200');
    await b.save('Aplicar em todos');
    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0].entities.map((e: any) => e.deviceId)).toEqual(['tb-dev-1', 'tb-twin']);
    expect(events[0].entities[1].changes.attributes.abl).toEqual({ from: '100', to: '200' });
    expect(writesTo(requests, 'tb-twin')[0].body.abl).toBe('200');
  });

  it('ED-1517: gêmeo da loja com "Apenas este" → só o device aberto é gravado (sem sincronização automática)', async () => {
    const requests = installTransport({ twin: true });
    const c = await openGeral({ customerId: 'cust-1' });
    c.setField('abl', '200');
    await c.save('Apenas este');
    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0].entities.map((e: any) => e.deviceId)).toEqual(['tb-dev-1']);
    expect(writesTo(requests, 'tb-twin')).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// DeviceProfileTab (Perfil Disp.)
// ---------------------------------------------------------------------------

describe('DeviceProfileTab — evento por ✔️ + UX (AC-3/4/10/12)', () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));

  const open = async (
    attrs: Array<{ key: string; value: unknown }>,
    opts: {
      attrStatus?: number;
      gate?: Promise<void>;
      openDialog?: (p: any) => Promise<string | null>;
      dashboardCustomerId?: string;
    } = {}
  ) => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        if (opts.gate) await opts.gate;
        return opts.attrStatus ? new Response('x', { status: opts.attrStatus }) : json({});
      }
      if (String(url).includes('/values/attributes/SERVER_SCOPE')) return json(attrs);
      return json({ id: { id: 'dev-1', entityType: 'DEVICE' }, name: 'D', label: 'LOJA 1' });
    });
    vi.stubGlobal('fetch', fetchMock);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const tab = new DeviceProfileTab({
      container,
      deviceId: 'dev-1',
      jwtToken: 'jwt',
      tbBaseUrl: 'https://tb.test',
      domain: 'energy',
      openDialog: opts.openDialog,
      dashboardCustomerId: opts.dashboardCustomerId,
    });
    await tab.init();
    const edit = async (field: string, value: string) => {
      (container.querySelector(`[data-field="${field}"] [data-action="edit"]`) as HTMLButtonElement).click();
      await tick();
      const input = container.querySelector(`[data-field="${field}"] [data-edit]`) as HTMLInputElement;
      input.value = value;
      (container.querySelector(`[data-field="${field}"] [data-action="save"]`) as HTMLButtonElement).click();
    };
    return { container, fetchMock, edit };
  };

  it('deviceProfile → evento com from/to e aviso inline do destino (Área Comum → Elevadores)', async () => {
    const { container, edit } = await open([{ key: 'deviceProfile', value: '3F_MEDIDOR' }]);
    await edit('deviceProfile', 'ELEVADOR');
    await tick();
    await tick();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      source: 'device-profile',
      domain: 'energy',
      dashboardCustomerId: 'cust-1',
      entities: [{ deviceId: 'dev-1', changes: { deviceProfile: { from: '3F_MEDIDOR', to: 'ELEVADOR' } } }],
    });
    const notice = container.querySelector('[data-notice-for="deviceProfile"]')!;
    expect(notice.textContent).toBe('Card movido para Área Comum → Elevadores');
  });

  it('perfil classificado como ocultos → avisa que o card some', async () => {
    const { container, edit } = await open([{ key: 'deviceProfile', value: '3F_MEDIDOR' }]);
    await edit('deviceProfile', '3F_MEDIDOR_ARQUIVADO');
    await tick();
    await tick();
    expect(container.querySelector('[data-notice-for="deviceProfile"]')!.textContent).toMatch(/oculto/i);
  });

  it('fatia B: perfil de outro domínio pede confirmação "sai de Energia e passa para Água" e avisa o destino', async () => {
    const openDialog = vi.fn(async () => 'confirm');
    const { container, fetchMock, edit } = await open([{ key: 'deviceProfile', value: '3F_MEDIDOR' }], { openDialog });
    await edit('deviceProfile', 'HIDROMETRO');
    await tick();
    await tick();
    expect(openDialog).toHaveBeenCalledTimes(1);
    expect(openDialog.mock.calls[0][0].message).toBe('Este device vai sair de Energia e passar para Água.');
    expect(fetchMock.mock.calls.some(([, i]) => (i as RequestInit)?.method === 'POST')).toBe(true);
    expect(events[0].entities[0].changes.deviceProfile).toEqual({ from: '3F_MEDIDOR', to: 'HIDROMETRO' });
    const notice = container.querySelector('[data-notice-for="deviceProfile"]')!.textContent!;
    expect(notice).toMatch(/^Card movido para Água/);
    expect(notice).not.toMatch(/recarregar/); // aviso provisório da fatia A saiu
  });

  it('fatia B: Cancelar a troca de domínio não grava, não emite e mantém o editor aberto', async () => {
    const openDialog = vi.fn(async () => null); // Esc / × = cancelar
    const { container, fetchMock, edit } = await open([{ key: 'deviceProfile', value: '3F_MEDIDOR' }], { openDialog });
    await edit('deviceProfile', 'HIDROMETRO');
    await tick();
    await tick();
    expect(fetchMock.mock.calls.some(([, i]) => (i as RequestInit)?.method === 'POST')).toBe(false);
    expect(events).toHaveLength(0);
    const input = container.querySelector('[data-field="deviceProfile"] [data-edit]') as HTMLInputElement;
    expect(input.value).toBe('HIDROMETRO');
    const save = container.querySelector('[data-field="deviceProfile"] [data-action="save"]') as HTMLButtonElement;
    expect(save.disabled).toBe(false);
  });

  it('regra única de domínio: CISTERNA (água) e SENSOR_TEMP (temperatura) pedem confirmação; SOLENOIDE segue em energia', async () => {
    const openDialog = vi.fn(async () => 'confirm');
    for (const [profile, target] of [
      ['CISTERNA', 'Água'],
      ['SENSOR_TEMP', 'Temperatura'],
    ] as const) {
      document.body.innerHTML = '';
      openDialog.mockClear();
      const a = await open([{ key: 'deviceProfile', value: '3F_MEDIDOR' }], { openDialog });
      await a.edit('deviceProfile', profile);
      await tick();
      await tick();
      expect(openDialog).toHaveBeenCalledTimes(1);
      expect((openDialog.mock.calls[0] as any[])[0].message).toBe(
        `Este device vai sair de Energia e passar para ${target}.`
      );
    }

    document.body.innerHTML = '';
    openDialog.mockClear();
    const b = await open([{ key: 'deviceProfile', value: '3F_MEDIDOR' }], { openDialog });
    await b.edit('deviceProfile', 'SOLENOIDE');
    await tick();
    await tick();
    expect(openDialog).not.toHaveBeenCalled(); // PATCH dentro de energia (por ora)
    expect(b.container.querySelector('[data-notice-for="deviceProfile"]')?.textContent ?? '').not.toMatch(
      /Água|Temperatura/
    );
  });

  it('settingsProfileDomain é a regra exportada pela lib (bridge LIB_SYMBOLS da MAIN)', () => {
    expect(typeof (lib as any).settingsProfileDomain).toBe('function');
    expect((lib as any).settingsProfileDomain('CISTERNA')).toBe('water');
    expect((lib as any).SETTINGS_MODAL_CLOSED_EVENT).toBe('myio:settings-modal-closed');
  });

  it('ED-1453: uma regra só — getDomainFromProfile e settingsProfileDomain delegam a resolveProfileDomain', () => {
    const profiles = [
      '3F_MEDIDOR', 'ELEVADOR', 'BOMBA_CAG', 'ENTRADA', 'HIDROMETRO', 'HIDROMETRO_SHOPPING', 'CAIXA_DAGUA',
      'TANK', 'CISTERNA', 'CISTERNA_ENTRADA', 'BOMBA_CISTERNA', 'BOMBA_POCO', 'TERMOSTATO',
      'TERMOSTATO_EXTERNAL', 'SENSOR_TEMP', '3F_MEDIDOR_ARQUIVADO',
    ];
    for (const p of profiles) {
      expect([p, (lib as any).getDomainFromProfile(p)]).toEqual([p, (lib as any).resolveProfileDomain(p)]);
      expect([p, (lib as any).settingsProfileDomain(p)]).toEqual([p, (lib as any).resolveProfileDomain(p)]);
    }
    // antes: CISTERNA caía em energia no getDomainFromProfile
    expect((lib as any).getDomainFromProfile('CISTERNA')).toBe('water');
    expect((lib as any).getDomainFromProfile('SENSOR_TEMP')).toBe('temperature');
    // SOLENOIDE: única diferença — água por padrão (BAS), energia no shopping
    expect((lib as any).getDomainFromProfile('SOLENOIDE')).toBe('water');
    expect((lib as any).settingsProfileDomain('SOLENOIDE')).toBe('energy');
    expect((lib as any).resolveProfileDomain('SOLENOIDE', { solenoidDomain: 'energy' })).toBe('energy');
    expect((lib as any).resolveProfileDomain('')).toBeNull();
    expect((lib as any).getDomainFromProfile('')).toBe('energy');
  });

  it('deviceProfile ausente → "— (não definido)" em âmbar com tooltip; ✏️ cria o atributo', async () => {
    const { container, fetchMock, edit } = await open([]);
    const view = container.querySelector('[data-testid="dpt-profile-undefined"]') as HTMLElement;
    expect(view.textContent).toBe('— (não definido)');
    expect(view.className).toContain('dpt-undefined');
    expect(view.title).toBe('Sem perfil: este device é contabilizado como Área Comum');
    await edit('deviceProfile', '3F_MEDIDOR');
    await tick();
    await tick();
    const post = fetchMock.mock.calls.find(([, i]) => (i as RequestInit)?.method === 'POST')!;
    expect(JSON.parse(String((post[1] as RequestInit).body))).toEqual({ deviceProfile: '3F_MEDIDOR' });
    expect(events[0].entities[0].changes.deviceProfile).toEqual({ to: '3F_MEDIDOR' });
  });

  it('spinner no ✔️ enquanto grava; erro fica inline na linha, sem alert() e sem evento', async () => {
    const alertSpy = vi.fn();
    vi.stubGlobal('alert', alertSpy);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { container, edit } = await open([{ key: 'identifier', value: 'L-1' }], { attrStatus: 500, gate });
    await edit('identifier', 'L-2');
    await tick();
    const btn = container.querySelector('[data-field="identifier"] [data-action="save"]') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.querySelector('.dpt-spinner')).not.toBeNull();

    release();
    await tick();
    await tick();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(events).toHaveLength(0);
    const err = container.querySelector('[data-notice-for="identifier"]') as HTMLElement;
    expect(err.className).toContain('dpt-row-notice--error');
    expect(err.textContent).toContain('HTTP 500');
    expect(btn.disabled).toBe(false); // editor continua aberto para nova tentativa
  });

  it('identifier → evento só do device aberto (irmãos do espaço = fatia A2)', async () => {
    const { edit } = await open([{ key: 'identifier', value: 'L-1' }]);
    await edit('identifier', 'L-2');
    await tick();
    await tick();
    expect(events[0].entities).toEqual([{ deviceId: 'dev-1', changes: { identifier: { from: 'L-1', to: 'L-2' } } }]);
  });

  it('Label (TB) → evento label; valor igual → sem evento', async () => {
    const { edit } = await open([]);
    await edit('label', 'LOJA 1');
    await tick();
    await tick();
    expect(events).toHaveLength(0);
    await edit('label', 'LOJA 2');
    await tick();
    await tick();
    expect(events[0].entities[0].changes).toEqual({ label: { from: 'LOJA 1', to: 'LOJA 2' } });
  });

  it('sync do ingestionId sem centralId → erro inline (sem alert)', async () => {
    const alertSpy = vi.fn();
    vi.stubGlobal('alert', alertSpy);
    const { container } = await open([]);
    (container.querySelector('[data-field="ingestionId"] [data-action="sync-ingestion"]') as HTMLButtonElement).click();
    await tick();
    await tick();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-notice-for="ingestionId"]')!.textContent).toContain('centralId/slaveId');
  });
});

// ---------------------------------------------------------------------------
// Exclusion / Annotations — eventos legados preservados
// ---------------------------------------------------------------------------

describe('ExclusionGroupsTab / AnnotationsTab', () => {
  it('exclusão: mantém myio:device-exclusion-updated e emite exclude_groups_totals', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({})));
    const legacy = vi.fn();
    window.addEventListener('myio:device-exclusion-updated', legacy);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const tab = new ExclusionGroupsTab({
      container,
      deviceId: 'dev-1',
      jwtToken: 'jwt',
      tbBaseUrl: 'https://tb.test',
      domain: 'energy',
      initialData: { enabled: false, groups: {} as any },
    });
    await tab.init();
    (container.querySelector('#egt-enabled') as HTMLInputElement).checked = true;
    (container.querySelector('#egt-save-btn') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(legacy).toHaveBeenCalledTimes(1);
    expect(events[0]).toMatchObject({ source: 'exclusion', domain: 'energy' });
    expect(events[0].entities[0].changes.exclude_groups_totals.to.enabled).toBe(true);
    window.removeEventListener('myio:device-exclusion-updated', legacy);
  });

  it('exclusão com falha no TB: erro com tooltip, formulário volta ao valor anterior e nenhum evento', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 500 })));
    const legacy = vi.fn();
    window.addEventListener('myio:device-exclusion-updated', legacy);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const tab = new ExclusionGroupsTab({
      container,
      deviceId: 'dev-1',
      jwtToken: 'jwt',
      tbBaseUrl: 'https://tb.test',
      domain: 'energy',
      initialData: { enabled: false, groups: {} as any },
    });
    await tab.init();
    (container.querySelector('#egt-enabled') as HTMLInputElement).checked = true;
    (container.querySelector('#egt-save-btn') as HTMLButtonElement).click();

    await vi.waitFor(() =>
      expect((container.querySelector('#egt-save-msg') as HTMLElement).textContent).toMatch(/Erro ao salvar/)
    );
    const msg = container.querySelector('#egt-save-msg') as HTMLElement;
    expect(msg.title).toContain('HTTP 500');
    expect(msg.getAttribute('role')).toBe('alert');
    expect((container.querySelector('#egt-enabled') as HTMLInputElement).checked).toBe(false); // revertido
    expect((container.querySelector('#egt-save-btn') as HTMLButtonElement).disabled).toBe(false);
    expect(tab.getExcludedCount()).toBe(0);
    expect(legacy).not.toHaveBeenCalled();
    expect(events).toHaveLength(0);
    expect(localStorage.getItem('egt_exclude_groups_dev-1')).toBeNull();
    window.removeEventListener('myio:device-exclusion-updated', legacy);
  });

  it('anotações: mantém myio:annotation-changed e emite o documento confirmado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({})));
    const legacy = vi.fn();
    window.addEventListener('myio:annotation-changed', legacy);
    const tab = new AnnotationsTab({
      container: document.createElement('div'),
      deviceId: 'dev-1',
      jwtToken: 'jwt',
      tbBaseUrl: 'https://tb.test',
      currentUser: { id: 'u1', email: 'a@b.c', name: 'A' } as any,
      permissions: {} as any,
      domain: 'water',
    });
    (tab as any).annotations = [{ id: 'a1', text: 'oi', status: 'created' }];
    await expect((tab as any).saveAnnotations()).resolves.toBe(true);
    expect(legacy).toHaveBeenCalledTimes(1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ source: 'annotations', domain: 'water', dashboardCustomerId: 'cust-1' });
    const doc = events[0].entities[0].changes.log_annotations.to;
    expect(doc).toMatchObject({ schemaVersion: '1.0.0', deviceId: 'dev-1', annotations: [{ id: 'a1' }] });
    window.removeEventListener('myio:annotation-changed', legacy);
  });

  it('anotações GCDR `system` nunca saem da aba: nem no onAnnotationChange nem no evento (§3.6)', async () => {
    const fetchMock = vi.fn(async () => json({}));
    vi.stubGlobal('fetch', fetchMock);
    const onAnnotationChange = vi.fn();
    const tab = new AnnotationsTab({
      container: document.createElement('div'),
      deviceId: 'dev-1',
      jwtToken: 'jwt',
      tbBaseUrl: 'https://tb.test',
      currentUser: { id: 'u1', email: 'a@b.c', name: 'A' } as any,
      permissions: {} as any,
      domain: 'energy',
      onAnnotationChange,
    });
    (tab as any).annotations = [
      { id: 'tb-1', text: 'nota TB', status: 'created' },
      { id: 'sys-1', text: 'Etiqueta alterada de A para B', type: 'system', status: 'created' },
    ];
    (tab as any).gcdrReadOnlyIds = new Set(['sys-1']);
    await expect((tab as any).saveAnnotations()).resolves.toBe(true);

    const persisted = JSON.parse(String((fetchMock.mock.calls[0] as any[])[1].body)).log_annotations.annotations;
    expect(persisted.map((a: any) => a.id)).toEqual(['tb-1']);
    expect(onAnnotationChange).toHaveBeenCalledTimes(1);
    expect(onAnnotationChange.mock.calls[0][0].map((a: any) => a.id)).toEqual(['tb-1']);
    expect(events[0].entities[0].changes.log_annotations.to.annotations.map((a: any) => a.id)).toEqual(['tb-1']);
    // a aba continua listando a anotação `system` (somente leitura)
    expect((tab as any).annotations.map((a: any) => a.id)).toEqual(['tb-1', 'sys-1']);
  });
});
