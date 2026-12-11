// ED-1516: aba "Timeline" do SettingsModal — componente, paginação das OSs e integração na modal.
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../../src/components/premium-modals/central-settings';
import { SettingsModalView } from '../../../src/components/premium-modals/settings/SettingsModalView';
import { DeviceTimelineTab } from '../../../src/components/premium-modals/settings/timeline/DeviceTimelineTab';
import type { DeviceTimelineTabConfig } from '../../../src/components/premium-modals/settings/timeline/DeviceTimelineTab';
import { fetchAllDeviceWorkOrders } from '../../../src/components/premium-modals/settings/myio-ops/DeviceOpsTabs';
import type { DeviceWorkOrder } from '../../../src/components/premium-modals/settings/myio-ops/DeviceOpsTabs';
import type { Annotation } from '../../../src/components/premium-modals/settings/annotations/types';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const flush = async (n = 6) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};

const at = (d: number, h = 10, m = 0) => new Date(2026, 11, d, h, m).getTime();
const iso = (ms: number) => new Date(ms).toISOString();
const NOW = at(11, 15);

const ann = (id: string, createdAt: number, over: Partial<Annotation> = {}): Annotation => ({
  id,
  version: 1,
  text: `nota ${id}`,
  type: 'observation',
  importance: 3,
  status: 'created',
  createdAt: iso(createdAt),
  createdBy: { id: 'u1', name: 'Ana', email: 'ana@x.com' },
  acknowledged: false,
  responses: [],
  history: [],
  ...over,
});

const wo = (id: string, over: Partial<DeviceWorkOrder> = {}): DeviceWorkOrder => ({
  id,
  code: `OS-${id}`,
  type: 'MANUTENCAO',
  status: 'PLANEJADA',
  createdAt: iso(at(10, 9)),
  updatedAt: iso(at(10, 9)),
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.head
    .querySelectorAll('style[data-style-id="myio-device-timeline-styles"]')
    .forEach((s) => s.remove());
});

function mount(over: Partial<DeviceTimelineTabConfig> = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const fetchWorkOrders = vi.fn(async () => [] as DeviceWorkOrder[]);
  const loadAnnotations = vi.fn(async () => [] as Annotation[]);
  const tab = new DeviceTimelineTab({
    container,
    api: { gcdrDeviceId: 'gd-1' },
    device: {
      label: 'OUTBACK TESTE',
      createdTime: at(1, 9),
      lastUpdatedTime: at(5, 9),
      lastActivityTime: at(11, 14),
    },
    showWorkOrders: true,
    fetchWorkOrders,
    loadAnnotations,
    now: () => NOW,
    ...over,
  });
  return {
    container,
    tab,
    fetchWorkOrders: (over.fetchWorkOrders ?? fetchWorkOrders) as any,
    loadAnnotations: (over.loadAnnotations ?? loadAnnotations) as any,
  };
}

const eventIds = (root: ParentNode) =>
  [...root.querySelectorAll<HTMLElement>('.dtl-event')].map((e) => e.dataset.id);
const dayHeaders = (root: ParentNode) =>
  [...root.querySelectorAll('.dtl-day__header')].map((h) => h.textContent!.replace(/\s+/g, ' ').trim());

describe('DeviceTimelineTab — conteúdo', () => {
  it('mostra o carregando e depois os eventos agrupados por dia, mais recentes primeiro', async () => {
    let release!: (v: Annotation[]) => void;
    const loadAnnotations = vi.fn(() => new Promise<Annotation[]>((r) => (release = r)));
    const { container, tab } = mount({
      loadAnnotations,
      fetchWorkOrders: vi.fn(async () => [wo('1', { createdAt: iso(at(10, 9)), updatedAt: iso(at(11, 9)) })]),
    });
    const done = tab.init();
    expect(container.querySelector('.dtl-state--loading')?.textContent).toContain('Carregando timeline');

    release([ann('a', at(11, 14, 46)), ann('b', at(9, 8))]);
    await done;

    expect(eventIds(container)).toEqual(['ann-a', 'wo-1-updated', 'wo-1-created', 'ann-b', 'device-created']);
    expect(dayHeaders(container)).toEqual([
      'Hoje · 2 eventos',
      'Ontem · 1 evento',
      'Quarta-feira, 09 de dezembro · 1 evento',
      'Terça-feira, 01 de dezembro · 1 evento',
    ]);
    expect(container.querySelector('[data-role="total"]')?.textContent).toContain('5 eventos');
    expect(container.querySelector('[data-role="annotations-count"]')?.textContent).toBe('2');
    expect(loadAnnotations).toHaveBeenCalledWith({ refresh: false });

    const first = container.querySelector('.dtl-event')!;
    expect(first.querySelector('.dtl-event__kind')?.textContent).toBe('Anotação');
    expect(first.querySelector('.dtl-event__title')?.textContent).toBe('Ana');
    expect(first.querySelector('.dtl-chip')?.textContent).toBe('Observação');
    expect(first.querySelector('.dtl-event__time')?.textContent).toMatch(/14:46:00\s*·\s*há 14 minutos/);
    expect(first.querySelector('.dtl-marker')?.className).toContain('dtl-tone--sky');
  });

  it('vazio: "Nenhum evento"', async () => {
    const { container, tab } = mount({ device: { createdTime: null } });
    await tab.init();
    expect(container.querySelector('.dtl-state--empty')?.textContent).toContain('Nenhum evento');
    expect(container.querySelector('[data-role="total"]')?.textContent).toContain('0 eventos');
  });

  it('erro: mensagem + "Tentar novamente" recarrega com refresh', async () => {
    const loadAnnotations = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce([ann('a', at(11, 9))]);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container, tab } = mount({ showWorkOrders: false, loadAnnotations });
    await tab.init();
    expect(container.querySelector('.dtl-state--error')?.textContent).toContain(
      'Não foi possível carregar a timeline'
    );

    container.querySelector<HTMLElement>('[data-action="retry"]')!.click();
    await flush();
    expect(loadAnnotations).toHaveBeenLastCalledWith({ refresh: true });
    expect(eventIds(container)).toEqual(['ann-a', 'device-created']);
  });

  it('falha parcial: OSs recusadas (403) mostram aviso e o resto continua', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container, tab } = mount({
      fetchWorkOrders: vi.fn(async () => {
        throw Object.assign(new Error('HTTP 403'), { status: 403 });
      }),
      loadAnnotations: vi.fn(async () => [ann('a', at(11, 9))]),
    });
    await tab.init();
    expect(container.querySelector('.dtl-warn')?.textContent).toContain('OSs indisponíveis: sem permissão');
    expect(eventIds(container)).toEqual(['ann-a', 'device-created']);
  });

  it('sem gcdrDeviceId: aviso + criação/última alteração/última atividade, sem buscar OSs', async () => {
    const { container, tab, fetchWorkOrders } = mount({ api: { gcdrDeviceId: null } });
    await tab.init();
    expect(fetchWorkOrders).not.toHaveBeenCalled();
    expect(container.querySelector('.dtl-notice')?.textContent).toContain('sem vínculo com o GCDR');
    const summary = [...container.querySelectorAll('.dtl-summary__item span')].map((s) => s.textContent);
    expect(summary).toEqual(['Criado em', 'Última alteração', 'Última atividade']);
    expect(container.querySelector('.dtl-summary__item b')?.textContent).toMatch(/01\/12\/2026/);
    expect(eventIds(container)).toEqual(['device-created']);
  });

  it('aviso parcial vindo do carregador de anotações', async () => {
    const { container, tab } = mount({
      loadAnnotations: vi.fn(async () => ({
        annotations: [ann('a', at(11, 9))],
        warning: 'Anotações do GCDR indisponíveis.',
      })),
    });
    await tab.init();
    expect(container.querySelector('.dtl-warn')?.textContent).toBe('Anotações do GCDR indisponíveis.');
    expect(eventIds(container)).toEqual(['ann-a', 'device-created']);
  });

  it('sem showWorkOrders (não-@myio): não busca OSs e não mostra Status/Tipo', async () => {
    const { container, tab, fetchWorkOrders } = mount({ showWorkOrders: false });
    await tab.init();
    expect(fetchWorkOrders).not.toHaveBeenCalled();
    expect(container.querySelector('[data-facet]')).toBeNull();
  });
});

describe('DeviceTimelineTab — filtros e blocos', () => {
  const load = async () => {
    const m = mount({
      fetchWorkOrders: vi.fn(async () => [
        wo('1', { status: 'PLANEJADA', type: 'MANUTENCAO' }),
        wo('2', {
          status: 'FINALIZADA',
          type: 'INSTALACAO',
          createdAt: iso(at(10, 11)),
          updatedAt: iso(at(10, 11)),
        }),
      ]),
      loadAnnotations: vi.fn(async () => [ann('a', at(11, 9))]),
    });
    await m.tab.init();
    return m;
  };

  it('pílulas de Status/Tipo com contagem filtram só as OSs', async () => {
    const { container } = await load();
    const pills = [...container.querySelectorAll<HTMLElement>('[data-facet="status"]')].map((p) =>
      p.textContent!.replace(/\s+/g, ' ').trim()
    );
    expect(pills).toEqual(['Planejada 1', 'Finalizada 1']);

    container.querySelector<HTMLElement>('[data-facet="status"][data-value="FINALIZADA"]')!.click();
    expect(eventIds(container)).toEqual(['ann-a', 'wo-2-created', 'device-created']);
    expect(
      container.querySelector('[data-facet="status"][data-value="FINALIZADA"]')?.getAttribute('aria-pressed')
    ).toBe('true');

    container.querySelector<HTMLElement>('[data-action="clear-filters"]')!.click();
    expect(eventIds(container)).toEqual(['ann-a', 'wo-2-created', 'wo-1-created', 'device-created']);
  });

  it('checkbox Anotações esconde as anotações; Ordenar inverte', async () => {
    const { container } = await load();
    const box = container.querySelector<HTMLInputElement>('[data-role="annotations"]')!;
    box.checked = false;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    expect(eventIds(container)).toEqual(['wo-2-created', 'wo-1-created', 'device-created']);

    const order = container.querySelector<HTMLSelectElement>('[data-role="order"]')!;
    order.value = 'asc';
    order.dispatchEvent(new Event('change', { bubbles: true }));
    expect(eventIds(container)).toEqual(['device-created', 'wo-1-created', 'wo-2-created']);
  });

  it('Filtros e Timeline são recolhíveis', async () => {
    const { container } = await load();
    container.querySelector<HTMLElement>('[data-action="toggle-filters"]')!.click();
    expect(container.querySelector('.dtl-filters')?.classList.contains('is-collapsed')).toBe(true);
    expect(container.querySelector<HTMLElement>('.dtl-filters .dtl-card__body')!.hidden).toBe(true);

    container.querySelector<HTMLElement>('[data-action="toggle-timeline"]')!.click();
    expect(container.querySelector('.dtl-timeline')?.classList.contains('is-collapsed')).toBe(true);
    expect(container.querySelector('[data-action="toggle-timeline"]')?.getAttribute('aria-expanded')).toBe(
      'false'
    );
  });

  it('tela cheia liga e o Esc sai sem chegar à modal', async () => {
    const { container } = await load();
    const modalKeydown = vi.fn();
    document.body.addEventListener('keydown', modalKeydown);

    container.querySelector<HTMLElement>('[data-action="fullscreen"]')!.click();
    const section = container.querySelector<HTMLElement>('.dtl-timeline')!;
    expect(section.classList.contains('is-fullscreen')).toBe(true);

    section.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(container.querySelector('.dtl-timeline')?.classList.contains('is-fullscreen')).toBe(false);
    expect(modalKeydown).not.toHaveBeenCalled();
    document.body.removeEventListener('keydown', modalKeydown);
  });

  it('Atualizar recarrega com refresh', async () => {
    const { container, loadAnnotations } = await load();
    container.querySelector<HTMLElement>('[data-action="refresh"]')!.click();
    await flush();
    expect(loadAnnotations).toHaveBeenLastCalledWith({ refresh: true });
  });
});

describe('DeviceTimelineTab — shadow DOM', () => {
  it('renderiza e reage dentro de um ShadowRoot, com o CSS no próprio shadow', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const container = document.createElement('div');
    shadow.appendChild(container);

    const tab = new DeviceTimelineTab({
      container,
      api: { gcdrDeviceId: 'gd-1' },
      device: { createdTime: at(1, 9) },
      showWorkOrders: false,
      loadAnnotations: async () => [ann('a', at(11, 9))],
      now: () => NOW,
    });
    await tab.init();

    expect(shadow.querySelector('style[data-style-id="myio-device-timeline-styles"]')).not.toBeNull();
    expect(document.head.querySelector('style[data-style-id="myio-device-timeline-styles"]')).toBeNull();
    expect(eventIds(shadow)).toEqual(['ann-a', 'device-created']);

    container.querySelector<HTMLElement>('[data-action="toggle-filters"]')!.click();
    expect(shadow.querySelector('.dtl-filters')?.classList.contains('is-collapsed')).toBe(true);
  });
});

describe('fetchAllDeviceWorkOrders', () => {
  it('segue o cursor das páginas, sem duplicar ids', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        json({ data: [wo('1'), wo('2')], pagination: { nextCursor: '100', hasMore: true } })
      )
      .mockResolvedValueOnce(
        json({ data: [wo('2'), wo('3')], pagination: { nextCursor: '200', hasMore: false } })
      );
    const list = await fetchAllDeviceWorkOrders(
      {
        gcdrDeviceId: 'gd 1',
        gcdrApiBaseUrl: 'https://gcdr.test/api/v1',
        gcdrApiKey: 'k',
        gcdrTenantId: 't',
      },
      fetchImpl as any
    );
    expect(list.map((w) => w.id)).toEqual(['1', '2', '3']);
    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual([
      'https://gcdr.test/api/v1/wo/work-orders?deviceId=gd%201&limit=100',
      'https://gcdr.test/api/v1/wo/work-orders?deviceId=gd%201&limit=100&cursor=100',
    ]);
    expect(fetchImpl.mock.calls[0][1].headers).toMatchObject({ 'X-API-Key': 'k', 'X-Tenant-ID': 't' });
  });

  it('resposta sem paginação = uma página só', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(json({ items: [wo('1')] }));
    const list = await fetchAllDeviceWorkOrders({ gcdrDeviceId: 'gd', gcdrApiKey: 'k' }, fetchImpl as any);
    expect(list.map((w) => w.id)).toEqual(['1']);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('erro HTTP lança com status', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(json({}, 403));
    await expect(
      fetchAllDeviceWorkOrders({ gcdrDeviceId: 'gd', gcdrApiKey: 'k' }, fetchImpl as any)
    ).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe('SettingsModalView — aba Timeline', () => {
  const TB_ANNOTATIONS = [
    ann('tb-1', at(11, 9)),
    ann('tb-2', at(10, 9), { type: 'pending' }),
    ann('tb-3', at(9, 9), { status: 'archived' }),
  ];

  function open(userEmail: string, fail: { tb?: boolean; gcdr?: boolean } = {}) {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        calls.push(url);
        if (url.includes('/api/auth/user'))
          return json({ id: { id: 'u1' }, email: userEmail, firstName: 'Ana' });
        if (url.includes('keys=log_annotations') && fail.tb) return json({}, 500);
        if (url.includes('/annotations') && fail.gcdr) return json({ error: 'forbidden' }, 403);
        if (url.includes('keys=log_annotations'))
          return json([{ key: 'log_annotations', value: { schemaVersion: 1, annotations: TB_ANNOTATIONS } }]);
        if (url.includes('/wo/work-orders')) return json({ data: [wo('1')], pagination: { hasMore: false } });
        if (url.includes('/annotations'))
          return json({ data: [], pagination: { page: 1, limit: 100, hasNext: false } });
        return json([]);
      })
    );
    const view = new SettingsModalView({
      deviceId: 'd',
      deviceName: 'OUTBACK TESTE',
      customerId: 'c',
      jwtToken: 'j',
      tbBaseUrl: 'https://tb.test',
      domain: 'energy',
      themeMode: 'light',
      userEmail,
      gcdrDeviceId: 'gd-1',
      gcdrApiKey: 'k',
      gcdrTenantId: 't',
      gcdrApiBaseUrl: 'https://gcdr.test',
      createdTime: at(1, 9),
      onSave: async () => undefined,
      onClose: () => undefined,
    } as any);
    view.render({});
    const tabBtn = () => document.querySelector<HTMLElement>('.modal-tab[data-tab="timeline"]');
    return { view, calls, tabBtn };
  }

  it('aparece para todos, logo depois de Anotações', async () => {
    const { tabBtn } = open('cliente@shopping.com');
    expect(tabBtn()).not.toBeNull();
    const order = [...document.querySelectorAll<HTMLElement>('.modal-tab')].map((b) => b.dataset.tab);
    expect(order.indexOf('timeline')).toBe(order.indexOf('annotations') + 1);
    await flush(12); // deixa a aba Anotações terminar com o fetch stubado
  });

  it('lazy: nada de OSs antes de abrir; @myio busca as OSs uma vez na primeira abertura', async () => {
    const { calls, tabBtn } = open('ops@myio.com.br');
    await flush();
    // A aba OSs (só @myio) já busca work-orders no render; a Timeline não pode somar outra busca antes de abrir.
    const woBefore = calls.filter((u) => u.includes('/wo/work-orders')).length;
    expect(document.querySelector('#timeline-tab-content')?.innerHTML).toBe('');

    tabBtn()!.click();
    await flush(10);
    const woAfter = calls.filter((u) => u.includes('/wo/work-orders')).length;
    expect(woAfter).toBe(woBefore + 1);
    expect(document.querySelector<HTMLElement>('#timeline-tab-content')!.style.display).toBe('block');
    expect(eventIds(document)).toContain('wo-1-created');

    document.querySelector<HTMLElement>('.modal-tab[data-tab="general"]')!.click();
    tabBtn()!.click();
    await flush(10);
    expect(calls.filter((u) => u.includes('/wo/work-orders')).length).toBe(woAfter);
  });

  it('não-@myio: sem OSs nem filtros Status/Tipo; contador = anotações ativas da aba Anotações', async () => {
    const { calls, tabBtn } = open('cliente@shopping.com');
    tabBtn()!.click();
    await flush(12);
    expect(calls.some((u) => u.includes('/wo/work-orders'))).toBe(false);
    expect(document.querySelector('[data-facet]')).toBeNull();
    expect(document.querySelector('[data-role="annotations-count"]')?.textContent).toBe('2');
    expect(document.querySelector('#tab-badge-annotations')?.textContent).toBe('2');
    expect(eventIds(document)).toEqual(['ann-tb-1', 'ann-tb-2', 'device-created']);
  });

  it('TB fora e GCDR ok: aviso e a timeline segue com o que veio', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { tabBtn } = open('cliente@shopping.com', { tb: true });
    tabBtn()!.click();
    await flush(12);
    expect(document.querySelector('.dtl-warn')?.textContent).toContain(
      'Anotações do ThingsBoard indisponíveis'
    );
    expect(eventIds(document)).toEqual(['device-created']);
  });

  it('TB e GCDR fora (sem OSs para buscar): estado de erro com Tentar novamente', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { tabBtn } = open('cliente@shopping.com', { tb: true, gcdr: true });
    tabBtn()!.click();
    await flush(12);
    expect(document.querySelector('.dtl-state--error')?.textContent).toContain(
      'Não foi possível carregar a timeline'
    );
    expect(document.querySelector('[data-action="retry"]')).not.toBeNull();
  });
});
