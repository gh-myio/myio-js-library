// RFC-0245: Customer 3D — view/modal sem WebGL (jsdom): estados, painel e limpeza
import { describe, it, expect, afterEach, beforeAll, vi } from 'vitest';
import { createCustomer3DView, openCustomer3DModal } from '../../../src/components/customer-3d';
import type { Customer3DLayout } from '../../../src/components/customer-3d';

const layout: Customer3DLayout = {
  name: 't',
  source: 't',
  pxPerM: 1,
  bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
  floors: [
    { id: 'G1', name: 'G1', hasUnits: false },
    { id: 'L1', name: 'L1', hasUnits: true },
  ],
  units: [
    { code: '101A', floor: 'L1', kind: 'UNIT', category: 'FOOD', areaM2: 12.5, approximate: false, polygon: [[0, 0], [1, 0], [1, 1]] },
  ],
};
const assets = [{ id: 'a1', name: 'SCXX101A_L1' }, { id: 'a9', name: 'SCXXAC-ER1_L1' }];
const devices = [
  { id: 'd1', name: 'Medidor 1', assetId: 'a1', label: 'LOJA A', connectivityStatus: 'OFFLINE' },
  { id: 'd9', name: 'Escada', assetId: 'a9', connectivityStatus: 'ONLINE' },
];
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeAll(() => {
  // jsdom has no canvas: WebGL is simply unavailable.
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('createCustomer3DView (jsdom, sem WebGL)', () => {
  it('modo controlado: monta modelo, mostra aviso de WebGL e não busca nada', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch' as never);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const view = createCustomer3DView(host, { layout, assets, devices });
    await flush();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(view.getModel()?.units[0]).toMatchObject({ key: 'L1:101A', status: 'OFFLINE', displayName: 'LOJA A' });
    expect(host.querySelector('.myio-customer3d')?.getAttribute('data-state')).toBe('nowebgl');
    expect(host.querySelector('.myio-customer3d__offplan')?.textContent).toContain('SCXXAC-ER1_L1');
    view.destroy();
    expect(host.querySelector('.myio-customer3d')).toBeNull();
    fetchSpy.mockRestore();
  });

  it('selectUnit preenche o painel e dispara os callbacks', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const onUnitSelect = vi.fn();
    const onDeviceClick = vi.fn();
    const view = createCustomer3DView(host, { layout, assets, devices, onUnitSelect, onDeviceClick });
    await flush();
    view.selectUnit('L1:101A');
    expect(onUnitSelect).toHaveBeenCalledWith(expect.objectContaining({ code: '101A' }));
    expect(host.querySelector('.myio-customer3d__panel-title')?.textContent).toBe('LOJA A');
    (host.querySelector('.myio-customer3d__device') as HTMLButtonElement).click();
    expect(onDeviceClick).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1' }), expect.objectContaining({ code: '101A' }));
    view.selectUnit(null);
    expect(onUnitSelect).toHaveBeenLastCalledWith(null);
    view.destroy();
  });

  it('sem planta: estado vazio', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const view = createCustomer3DView(host, {});
    await flush();
    expect(host.querySelector('.myio-customer3d')?.getAttribute('data-state')).toBe('empty');
    view.destroy();
  });

  it('modo autônomo: 404 na planta vira estado vazio; headers vêm do chamador', async () => {
    const getAuthHeaders = vi.fn(async () => ({ 'x-test': '1' }));
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch' as never)
      .mockResolvedValue({ ok: false, status: 404, json: async () => ({}) } as never);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const view = createCustomer3DView(host, { customerId: 'c1', gcdr: { baseUrl: 'https://gcdr.test/api/v1/', getAuthHeaders } });
    await flush();
    await flush();
    expect(getAuthHeaders).toHaveBeenCalled();
    expect(String((fetchSpy.mock.calls[0] as unknown[])[0])).toBe('https://gcdr.test/api/v1/customers/c1/layout-3d');
    expect(host.querySelector('.myio-customer3d')?.getAttribute('data-state')).toBe('empty');
    view.destroy();
    fetchSpy.mockRestore();
  });

  it('modo autônomo: busca assets e devices por customerId no envelope do GCDR', async () => {
    const urls: string[] = [];
    const page = (items: unknown[], nextCursor?: string) => ({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: { items, pagination: { hasMore: !!nextCursor, nextCursor } } }),
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch' as never).mockImplementation((async (u: string) => {
      urls.push(String(u));
      if (u.includes('/assets')) return page(assets);
      return u.includes('cursor=c2') ? page([devices[1]]) : page([devices[0]], 'c2');
    }) as never);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const view = createCustomer3DView(host, {
      customerId: 'c1',
      layout,
      gcdr: { baseUrl: 'https://gcdr.test/api/v1', getAuthHeaders: () => ({}) },
    });
    await flush();
    await flush();
    await flush();
    expect(urls).toContain('https://gcdr.test/api/v1/assets?customerId=c1&limit=100');
    expect(urls).toContain('https://gcdr.test/api/v1/devices?customerId=c1&limit=100&cursor=c2');
    expect(urls.some((u) => u.includes('layout-3d'))).toBe(false);
    expect(view.getModel()?.units[0].devices).toHaveLength(1);
    expect(view.getModel()?.offPlan).toHaveLength(1);
    view.destroy();
    fetchSpy.mockRestore();
  });
});

describe('openCustomer3DModal', () => {
  it('abre, fecha com Esc e limpa o DOM', async () => {
    const onClose = vi.fn();
    const modal = openCustomer3DModal({ layout, assets, devices, title: 'Planta', onClose });
    await flush();
    expect(document.querySelector('.myio-customer3d-modal .myio-modal-header__title')?.textContent).toBe('Planta');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.myio-customer3d-overlay')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    modal.close();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('usa o cabeçalho padrão (tema, maximizar, fechar) com a cor do cliente', async () => {
    const modal = openCustomer3DModal({
      layout,
      assets,
      devices,
      title: 'Planta',
      themePalette: { '--myio-brand-700': '#0a6d5e' },
    });
    await flush();
    const el = document.querySelector('.myio-customer3d-modal') as HTMLElement;
    const head = el.querySelector('.myio-modal-header') as HTMLElement;
    expect(head.style.getPropertyValue('--modal-header-bg')).toBe('#0a6d5e');
    expect(el.style.getPropertyValue('--myio-brand-700')).toBe('#0a6d5e');
    (head.querySelector('[id$="-maximize"]') as HTMLElement).click();
    expect(el.classList.contains('is-maximized')).toBe(true);
    (head.querySelector('[id$="-theme-toggle"]') as HTMLElement).click();
    expect(el.getAttribute('data-theme')).toBe('dark');
    expect(el.querySelector('.myio-customer3d')?.getAttribute('data-theme')).toBe('dark');
    (head.querySelector('[id$="-close"]') as HTMLElement).click();
    expect(document.querySelector('.myio-customer3d-overlay')).toBeNull();
    modal.close();
  });
});
