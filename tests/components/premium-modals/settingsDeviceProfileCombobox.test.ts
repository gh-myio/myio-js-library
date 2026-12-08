// RFC-0243 fatia C (AC-14) — combobox de deviceProfile no Perfil Disp.: sugestões (regras ativas do
// customer/domínio + perfis observados, sem repetição), prévia do destino com resolveGroup +
// resolveCategory, teclado/ARIA do combobox e degradação sem regras ou sem MAIN.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// central-settings estende SettingsModalView: importar antes evita o ciclo de import no jsdom
import '../../../src/components/premium-modals/central-settings';
import { DeviceProfileTab } from '../../../src/components/premium-modals/settings/device-profile/DeviceProfileTab';
import {
  getDeviceProfileSuggestions,
  previewDeviceProfileDestination,
  resolveObservedDeviceProfiles,
  ruleDeviceProfiles,
} from '../../../src/components/premium-modals/settings/device-profile/deviceProfileSuggestions';
import {
  DEFAULT_DEVICE_CLASSIFICATION_PROFILE,
  type DeviceClassificationProfile,
} from '../../../src/utils/devices/deviceClassificationProfile';
import { DEVICE_SETTINGS_CHANGED_EVENT } from '../../../src/components/premium-modals/settings/deviceSettingsEvents';
import * as lib from '../../../src/index';

const P = DEFAULT_DEVICE_CLASSIFICATION_PROFILE;

/** Perfil de um customer com uma regra a mais (grupo transformadores). */
const CUSTOMER: DeviceClassificationProfile = {
  ...P,
  domains: {
    ...P.domains,
    energy: {
      ...P.domains.energy,
      groups: {
        ...P.domains.energy.groups,
        rules: [
          { name: 'lojas', deviceProfiles: ['3F_MEDIDOR'] },
          { name: 'entrada', deviceProfiles: ['ENTRADA', 'RELOGIO', 'SUBESTACAO'] },
          { name: 'transformadores', deviceProfiles: ['TRAFO'] },
          { name: 'areacomum', deviceProfiles: [], fallback: true },
        ],
      },
    },
  },
};

describe('getDeviceProfileSuggestions — regras ativas + observados', () => {
  it('perfis das regras do domínio (grupos, loja, categorias, condicional), sem padrões de ocultos', () => {
    const rules = ruleDeviceProfiles(P, 'energy');
    expect(rules).toEqual(
      expect.arrayContaining(['3F_MEDIDOR', 'TRAFO', 'ENTRADA', 'ELEVADOR', 'ESCADA_ROLANTE', 'CHILLER', 'BOMBA', 'MOTOR'])
    );
    expect(rules).not.toContain('ARQUIVADO');
    expect(ruleDeviceProfiles(P, 'water')).toEqual(['HIDROMETRO_SHOPPING', 'HIDROMETRO', 'TANK', 'CAIXA_DAGUA']);
  });

  it('usa as regras do customer ativo (transformadores) e só as do domínio pedido', () => {
    const values = getDeviceProfileSuggestions({ domain: 'energy', customerProfile: CUSTOMER }).map((s) => s.value);
    expect(values).toContain('TRAFO');
    expect(values).not.toContain('HIDROMETRO');
    const water = getDeviceProfileSuggestions({ domain: 'water', customerProfile: CUSTOMER }).map((s) => s.value);
    expect(water).toContain('HIDROMETRO');
    expect(water).not.toContain('3F_MEDIDOR');
  });

  it('sem repetição (case-insensitive) e ordenado: observado+regra, só observado, só regra', () => {
    const list = getDeviceProfileSuggestions({
      domain: 'energy',
      customerProfile: P,
      observedProfiles: [
        { profile: '3f_medidor', count: 120 },
        { profile: 'ELEVADOR', count: 4 },
        { profile: 'BOMBA_INCENDIO', count: 2 },
        'BOMBA_INCENDIO',
      ],
    });
    const keys = list.map((s) => s.value.toUpperCase());
    expect(new Set(keys).size).toBe(keys.length);
    expect(list[0]).toMatchObject({ value: '3F_MEDIDOR', observed: true, ruleBacked: true, count: 120 });
    expect(list[1]).toMatchObject({ value: 'ELEVADOR', observed: true, ruleBacked: true });
    expect(list[2]).toMatchObject({ value: 'BOMBA_INCENDIO', observed: true, ruleBacked: false, count: 3 });
    expect(list.slice(3).every((s) => s.ruleBacked && !s.observed)).toBe(true);
  });

  it('query filtra por substring e limit corta', () => {
    const list = getDeviceProfileSuggestions({ domain: 'energy', customerProfile: P, query: 'esc' });
    expect(list.map((s) => s.value)).toEqual(['ESCADA_ROLANTE']);
    expect(getDeviceProfileSuggestions({ domain: 'energy', customerProfile: P, limit: 2 })).toHaveLength(2);
  });

  it('degradação: sem perfil de classificação → só os observados', () => {
    const list = getDeviceProfileSuggestions({ domain: 'energy', customerProfile: null, observedProfiles: ['XPTO'] });
    expect(list).toEqual([{ value: 'XPTO', ruleBacked: false, observed: true, count: 1 }]);
    expect(getDeviceProfileSuggestions({ domain: 'energy', customerProfile: null })).toEqual([]);
  });

  it('é exportado pela lib', () => {
    expect(typeof (lib as any).getDeviceProfileSuggestions).toBe('function');
    expect(typeof (lib as any).previewDeviceProfileDestination).toBe('function');
  });
});

describe('previewDeviceProfileDestination — mesmas regras do dashboard', () => {
  const preview = (value: string, extra: Record<string, unknown> = {}) =>
    previewDeviceProfileDestination({ value, currentDomain: 'energy', customerProfile: P, ...extra });

  it('ELEVADOR → Área Comum › Elevadores', () => {
    expect(preview('ELEVADOR')).toMatchObject({ group: 'areacomum', category: 'elevadores', text: 'Área Comum › Elevadores', tone: 'info' });
  });

  it('valor livre desconhecido → Área Comum (não reconhecido), sinalizado', () => {
    const p = preview('XPTO_123');
    expect(p).toMatchObject({ text: 'Área Comum (não reconhecido)', unknown: true, tone: 'warn', crossDomain: false });
  });

  it('padrão de texto de ocultos → ocultos ⚠', () => {
    expect(preview('3F_MEDIDOR_ARQUIVADO')).toMatchObject({ hidden: true, group: 'ocultos', text: 'ocultos ⚠', tone: 'warn' });
  });

  it('categoria que depende do identifier (ELV- / ESC- / CAG)', () => {
    expect(preview('MOTOR', { item: { identifier: 'ELV-03' } }).text).toBe('Área Comum › Elevadores');
    expect(preview('MOTOR', { item: { identifier: 'ESC-01' } }).text).toBe('Área Comum › Escadas Rolantes');
    expect(preview('BOMBA', { item: { identifier: 'BOMBA CAG 2' } }).text).toBe('Área Comum › Climatização');
    expect(preview('BOMBA', { item: { identifier: 'LOJA-1' } }).text).toBe('Área Comum (não reconhecido)');
  });

  it('perfil sem regra explícita mas observado no painel → não é "desconhecido"', () => {
    const p = preview('BOMBA_INCENDIO', { observedProfiles: [{ profile: 'BOMBA_INCENDIO', count: 2 }] });
    expect(p).toMatchObject({ ruleMatched: false, unknown: false, text: 'Área Comum (sem regra explícita)', tone: 'info' });
  });

  it('Lojas e regra do customer (transformadores)', () => {
    expect(preview('3F_MEDIDOR').text).toBe('Lojas');
    expect(preview('TRAFO', { customerProfile: CUSTOMER }).text).toBe('Transformadores');
  });

  it('troca de domínio: HIDROMETRO → Água › Lojas, com as regras do domínio de destino', () => {
    expect(preview('HIDROMETRO')).toMatchObject({ domain: 'water', crossDomain: true, text: 'Água › Lojas' });
    // residual de outro domínio tem outro nome (temperatura: Climatizável)
    expect(preview('TERMOSTATO_X').text).toBe('Temperatura › Climatizável (não reconhecido)');
    expect(preview('3F_MEDIDOR', { currentDomain: 'water' }).text).toBe('Energia › Lojas');
  });

  it('degradação: sem perfil → "destino indisponível" (o domínio ainda aparece)', () => {
    expect(preview('ELEVADOR', { customerProfile: null })).toMatchObject({ unavailable: true, text: 'destino indisponível' });
    expect(preview('HIDROMETRO', { customerProfile: null }).text).toBe('Água › destino indisponível');
  });
});

describe('resolveObservedDeviceProfiles — MAIN ou []', () => {
  afterEach(() => {
    delete (window as any).MyIOOrchestrator;
  });

  it('lê MyIOOrchestrator.getObservedDeviceProfiles(domain)', () => {
    const fn = vi.fn(() => [{ profile: 'ELEVADOR', count: 2 }]);
    (window as any).MyIOOrchestrator = { getObservedDeviceProfiles: fn };
    expect(resolveObservedDeviceProfiles('energy')).toEqual([{ profile: 'ELEVADOR', count: 2 }]);
    expect(fn).toHaveBeenCalledWith('energy');
  });

  it('MAIN antiga (sem o método), sem MAIN, resolver null ou com erro → []', () => {
    expect(resolveObservedDeviceProfiles('energy')).toEqual([]);
    (window as any).MyIOOrchestrator = {};
    expect(resolveObservedDeviceProfiles('energy')).toEqual([]);
    expect(resolveObservedDeviceProfiles('energy', null)).toEqual([]);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(
      resolveObservedDeviceProfiles('energy', () => {
        throw new Error('x');
      })
    ).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// DeviceProfileTab — combobox no ✏️ de deviceProfile
// ---------------------------------------------------------------------------

const tick = () => new Promise((r) => setTimeout(r, 0));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
let events: any[] = [];
const onEvt = (e: Event) => events.push((e as CustomEvent).detail);

beforeEach(() => {
  events = [];
  document.body.innerHTML = '';
  window.addEventListener(DEVICE_SETTINGS_CHANGED_EVENT, onEvt);
  (window as any).MyIOUtils = { customerTB_ID: 'cust-1' };
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  window.removeEventListener(DEVICE_SETTINGS_CHANGED_EVENT, onEvt);
  delete (window as any).MyIOUtils;
  delete (window as any).MyIOOrchestrator;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

async function openTab(
  attrs: Array<{ key: string; value: unknown }>,
  opts: Partial<ConstructorParameters<typeof DeviceProfileTab>[0]> = {}
) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === 'POST') return json({});
    if (u.includes('/values/attributes/SERVER_SCOPE')) return json(attrs);
    if (u.includes('/api/customer/')) return json({ title: 'Shopping' });
    return json({ id: { id: 'dev-1', entityType: 'DEVICE' }, name: 'D', label: 'LOJA 1', customerId: { id: 'cust-1' } });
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
    ...opts,
  });
  await tab.init();
  (container.querySelector('[data-field="deviceProfile"] [data-action="edit"]') as HTMLButtonElement).click();
  await tick();
  const input = container.querySelector('[data-field="deviceProfile"] [data-edit]') as HTMLInputElement;
  const list = container.querySelector('[data-field="deviceProfile"] [role="listbox"]') as HTMLUListElement;
  const preview = () => container.querySelector('[data-testid="dpt-profile-preview"]') as HTMLElement;
  const key = (k: string) => input.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const type = (v: string) => {
    input.value = v;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const options = () => Array.from(list.querySelectorAll<HTMLElement>('[role="option"]'));
  return { container, fetchMock, input, list, preview, key, type, options };
}

describe('DeviceProfileTab — combobox de deviceProfile (AC-14)', () => {
  it('atributos de acessibilidade: combobox ↔ listbox, foco no input, lista aberta com as sugestões', async () => {
    const { input, list, options } = await openTab([{ key: 'deviceProfile', value: '3F_MEDIDOR' }]);
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    expect(input.getAttribute('aria-controls')).toBe(list.id);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(list.getAttribute('role')).toBe('listbox');
    expect(document.activeElement).toBe(input);
    expect(options().length).toBeGreaterThan(3);
    // cada sugestão mostra o destino
    const elev = options().find((o) => o.querySelector('.dpt-combo-val')!.textContent === 'ELEVADOR')!;
    expect(elev.querySelector('.dpt-combo-dest')!.textContent).toBe('→ Área Comum › Elevadores');
  });

  it('teclado: ↓/↑ movem a opção ativa (aria-activedescendant), Enter escolhe, Esc fecha sem fechar o modal', async () => {
    const { input, list, key, options, preview } = await openTab([{ key: 'deviceProfile', value: '3F_MEDIDOR' }]);
    key('ArrowDown');
    key('ArrowDown');
    const second = options()[1];
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(input.getAttribute('aria-activedescendant')).toBe(second.id);
    key('ArrowUp');
    expect(options()[0].getAttribute('aria-selected')).toBe('true');
    const chosen = options()[0].querySelector('.dpt-combo-val')!.textContent!;
    key('Enter');
    expect(input.value).toBe(chosen);
    expect(list.hidden).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(preview().textContent).toContain(`${chosen} →`);
    expect(events).toHaveLength(0); // Enter na lista só escolhe — não grava

    key('ArrowDown'); // reabre
    expect(list.hidden).toBe(false);
    const outer = vi.fn();
    document.body.addEventListener('keydown', outer);
    key('Escape');
    expect(list.hidden).toBe(true);
    expect(outer).not.toHaveBeenCalled(); // Esc da lista não chega ao modal
    document.body.removeEventListener('keydown', outer);
  });

  it('texto livre continua permitido: digitar filtra, a prévia sinaliza o desconhecido e Enter grava', async () => {
    const { container, input, list, type, key, preview, fetchMock } = await openTab([
      { key: 'deviceProfile', value: '3F_MEDIDOR' },
    ]);
    type('XPTO_NOVO');
    expect(list.hidden).toBe(true); // nenhuma sugestão casa
    expect(preview().textContent).toBe('Destino ao salvar: XPTO_NOVO → Área Comum (não reconhecido)');
    expect(preview().className).toContain('dpt-row-notice--warn');
    expect(preview().dataset.unknown).toBe('true');
    key('Enter'); // lista fechada → salva (fluxo das fatias A/B)
    for (let i = 0; i < 4; i++) await tick();
    const post = fetchMock.mock.calls.find(([, i]) => (i as RequestInit)?.method === 'POST')!;
    expect(JSON.parse(String((post[1] as RequestInit).body))).toEqual({ deviceProfile: 'XPTO_NOVO' });
    expect(events[0].entities[0].changes.deviceProfile).toEqual({ from: '3F_MEDIDOR', to: 'XPTO_NOVO' });
    expect(container.querySelector('[data-testid="dpt-profile-preview"]')).toBeNull(); // editor fechou
    expect(input.isConnected).toBe(false);
  });

  it('clique numa sugestão escolhe; digitar filtra as sugestões', async () => {
    const { input, type, options } = await openTab([{ key: 'deviceProfile', value: '3F_MEDIDOR' }]);
    type('escada');
    expect(options().map((o) => o.querySelector('.dpt-combo-val')!.textContent)).toEqual(['ESCADA_ROLANTE']);
    options()[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(input.value).toBe('ESCADA_ROLANTE');
  });

  it('observados da MAIN entram nas sugestões; valor de outro domínio mostra o domínio na prévia', async () => {
    const getObserved = vi.fn((domain: string) =>
      domain === 'energy' ? [{ profile: 'BOMBA_INCENDIO', count: 3 }, { profile: '3F_MEDIDOR', count: 90 }] : []
    );
    (window as any).MyIOOrchestrator = { getObservedDeviceProfiles: getObserved };
    const { type, options, preview } = await openTab([{ key: 'deviceProfile', value: '3F_MEDIDOR' }]);
    const vals = options().map((o) => o.querySelector('.dpt-combo-val')!.textContent);
    expect(vals[0]).toBe('3F_MEDIDOR');
    expect(vals).toContain('BOMBA_INCENDIO');
    expect(options()[0].querySelector('.dpt-combo-tags')!.textContent).toBe('atual · 90 no painel · regra');
    type('HIDROMETRO');
    expect(preview().textContent).toBe('Destino ao salvar: HIDROMETRO → Água › Lojas');
  });

  it('salvar mantém a confirmação de troca de domínio da fatia B', async () => {
    const openDialog = vi.fn(async () => 'cancel');
    const { input, key, fetchMock } = await openTab([{ key: 'deviceProfile', value: '3F_MEDIDOR' }], { openDialog });
    input.value = 'HIDROMETRO';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    key('Escape'); // fecha a lista
    key('Enter');
    for (let i = 0; i < 4; i++) await tick();
    expect(openDialog).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls.some(([, i]) => (i as RequestInit)?.method === 'POST')).toBe(false);
  });

  it('degradação: sem regras (perfil null) e sem MAIN → só observados; prévia "destino indisponível"', async () => {
    const { options, preview } = await openTab([{ key: 'deviceProfile', value: '3F_MEDIDOR' }], {
      classificationProfile: null,
      observedProfilesResolver: () => ['3F_MEDIDOR', 'ELEVADOR'],
    });
    expect(options().map((o) => o.querySelector('.dpt-combo-val')!.textContent)).toEqual(['3F_MEDIDOR', 'ELEVADOR']);
    expect(preview().textContent).toBe('Destino ao salvar: 3F_MEDIDOR → destino indisponível');

    document.body.innerHTML = '';
    const none = await openTab([{ key: 'deviceProfile', value: '' }], { classificationProfile: null });
    expect(none.options()).toHaveLength(0);
    expect(none.list.hidden).toBe(true);
    expect(none.input.getAttribute('role')).toBe('combobox'); // continua editável
  });

  it('usa o perfil ativo publicado pela MAIN (MyIOUtils.deviceClassificationProfile)', async () => {
    (window as any).MyIOUtils = { customerTB_ID: 'cust-1', deviceClassificationProfile: CUSTOMER };
    const { type, preview } = await openTab([{ key: 'deviceProfile', value: '3F_MEDIDOR' }]);
    type('TRAFO');
    expect(preview().textContent).toBe('Destino ao salvar: TRAFO → Transformadores');
  });
});
