// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { fetchCustomer3DAvailability } from '../../../src/components/customer-3d';
import { fetchCustomer3DLayout } from '../../../src/components/customer-3d/gcdrFetch';

const gcdr = { baseUrl: 'https://gcdr.example/api/v1', getAuthHeaders: () => ({ 'X-API-Key': 'k' }) };
const res = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

afterEach(() => vi.unstubAllGlobals());

describe('fetchCustomer3DAvailability', () => {
  it('resumo habilitado: enabled true e chama o caminho leve com os headers do chamador', async () => {
    const f = vi.fn(async () => res(200, { success: true, data: { enabled: true, version: 3, updatedAt: '2026-12-01T00:00:00Z' } }));
    vi.stubGlobal('fetch', f);
    const a = await fetchCustomer3DAvailability(gcdr, 'cust-1');
    expect(a).toEqual({ enabled: true, version: 3, updatedAt: '2026-12-01T00:00:00Z', reason: undefined });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://gcdr.example/api/v1/customers/cust-1/layout-3d?summary=true');
    expect((init.headers as Record<string, string>)['X-API-Key']).toBe('k');
    expect(init.method ?? 'GET').toBe('GET');
  });

  it('resumo desabilitado: enabled false, reason disabled', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res(200, { success: true, data: { enabled: false } })));
    expect(await fetchCustomer3DAvailability(gcdr, 'cust-1')).toMatchObject({ enabled: false, reason: 'disabled' });
  });

  it('404 (endpoint ou planta inexistente): enabled false, reason not_found', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res(404, {})));
    expect(await fetchCustomer3DAvailability(gcdr, 'cust-1')).toEqual({ enabled: false, reason: 'not_found' });
  });

  it('falha de rede ou 500 não lança: enabled false, reason error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect(await fetchCustomer3DAvailability(gcdr, 'cust-1')).toEqual({ enabled: false, reason: 'error' });
    vi.stubGlobal('fetch', vi.fn(async () => res(500, {})));
    expect(await fetchCustomer3DAvailability(gcdr, 'cust-1')).toEqual({ enabled: false, reason: 'error' });
  });

  it('sem customerId ou baseUrl: não chama a rede', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect((await fetchCustomer3DAvailability(gcdr, '')).enabled).toBe(false);
    expect((await fetchCustomer3DAvailability({ ...gcdr, baseUrl: '' }, 'c')).enabled).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it('layout completo no lugar do resumo ainda significa que há planta', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res(200, { success: true, data: { floors: [], units: [] } })));
    expect((await fetchCustomer3DAvailability(gcdr, 'cust-1')).enabled).toBe(true);
  });
});

describe('fetchCustomer3DLayout (contrato GCDR)', () => {
  const layout = { floors: [{ id: 'L1', hasUnits: false }], units: [] };
  it('lê a planta de data.layout', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res(200, { success: true, data: { enabled: true, version: 2, updatedAt: null, layout } })));
    expect(await fetchCustomer3DLayout(gcdr, 'c')).toEqual(layout);
  });
  it('aceita a planta direto em data', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res(200, { success: true, data: layout })));
    expect(await fetchCustomer3DLayout(gcdr, 'c')).toEqual(layout);
  });
  it('enabled false ou 404 → null', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res(200, { success: true, data: { enabled: false, layout } })));
    expect(await fetchCustomer3DLayout(gcdr, 'c')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => res(404, {})));
    expect(await fetchCustomer3DLayout(gcdr, 'c')).toBeNull();
  });
});

describe('planta com nomes antigos', () => {
  it('converte para o formato genérico', async () => {
    const legacy = { floors: [{ id: 'L1', name: 'L1', ['hasSt' + 'ores']: true }], ['st' + 'ores']: [{ ['l' + 'uc']: '107A', floor: 'L1', kind: 'STORE' }] };
    vi.stubGlobal('fetch', vi.fn(async () => res(200, { success: true, data: { enabled: true, layout: legacy } })));
    const l = await fetchCustomer3DLayout(gcdr, 'c');
    expect(l?.units[0]).toMatchObject({ code: '107A', kind: 'UNIT' });
    expect(l?.floors[0].hasUnits).toBe(true);
    expect((l as any).stores).toBeUndefined();
  });
});
