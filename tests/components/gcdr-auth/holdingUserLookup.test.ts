import { afterEach, describe, expect, it, vi } from 'vitest';
import { MyIOAuthContext } from '../../../src/components/gcdr-auth/MyIOAuthContext';

const BASE = 'https://gcdr.example/api/v1';
const SHOPPING = 'shop-1';
const EMAIL = 'holding.user@example.com';

function mockFetch(handler: (url: string) => unknown) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(String(url));
      const body = handler(String(url));
      return { ok: body !== undefined, json: async () => body } as Response;
    })
  );
  return calls;
}

const init = () =>
  MyIOAuthContext.init({
    gcdrApiBaseUrl: BASE,
    gcdrApiKey: 'k',
    gcdrTenantId: 't',
    customerId: SHOPPING,
    currentUserEmail: EMAIL,
  } as never);

describe('MyIOAuthContext — usuário de holding', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('acha o usuário sem o filtro customerId quando a busca filtrada vem vazia', async () => {
    const calls = mockFetch((url) => {
      if (url.includes('/users?') && url.includes('customerId=')) return { items: [] };
      if (url.includes('/users?')) return { items: [{ id: 'u-holding', email: EMAIL.toUpperCase() }] };
      // Formatos reais do GCDR: assignments em data.assignments; roles/policies paginados.
      if (url.includes('/assignments'))
        return {
          success: true,
          data: {
            userId: 'u-holding',
            assignments: [
              { status: 'active', scope: `customer:${SHOPPING}`, roleKey: 'role:customer-admin' },
              { status: 'active', scope: 'customer:outro-shopping', roleKey: 'role:customer-admin' },
            ],
          },
        };
      if (url.includes('/roles'))
        return {
          data: {
            items: [{ key: 'role:customer-admin', policies: ['policy:3d'] }],
            pagination: { hasMore: false },
          },
        };
      if (url.includes('/policies') && url.includes('cursor=20'))
        return {
          data: {
            items: [{ key: 'policy:3d', allow: ['customers.layout3d.read'], deny: [] }],
            pagination: { hasMore: false },
          },
        };
      if (url.includes('/policies'))
        return {
          data: {
            items: [{ key: 'policy:outra', allow: ['x.y'], deny: [] }],
            pagination: { hasMore: true, nextCursor: '20' },
          },
        };
      return undefined;
    });
    const ctx = await init();
    expect(ctx.gcdrUserId).toBe('u-holding');
    expect(ctx.error).toBeNull();
    expect(calls.filter((u) => u.includes('/users?')).length).toBe(2);
    expect(ctx.assignments.length).toBe(1);
    expect(ctx.can('customers.layout3d.read')).toBe(true);
    expect(ctx.can('x.y')).toBe(false);
    expect(calls.filter((u) => u.includes('/policies')).length).toBe(2);
  });

  it('não repete a busca quando o usuário é do próprio shopping', async () => {
    const calls = mockFetch((url) => {
      if (url.includes('/users?')) return { items: [{ id: 'u-shop', email: EMAIL }] };
      if (url.includes('/assignments')) return [];
      return undefined;
    });
    const ctx = await init();
    expect(ctx.gcdrUserId).toBe('u-shop');
    expect(calls.filter((u) => u.includes('/users?')).length).toBe(1);
  });

  it('continua "GCDR user not found" quando nenhuma busca devolve o e-mail', async () => {
    mockFetch((url) => (url.includes('/users?') ? { items: [] } : undefined));
    const ctx = await init();
    expect(ctx.gcdrUserId).toBeNull();
    expect(ctx.error).toBe('GCDR user not found');
  });
});
