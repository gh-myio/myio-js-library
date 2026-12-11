/**
 * v-5.4.0 widget migration — slice S3 (MyIOAuthContext bootstrap, RFC-0199).
 * Plan: docs/plans/v540-widget-migration-plan.md
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { bootstrapMyIOAuthContext } from '../../../src/components/gcdr-auth';
import { loadController, type Harness } from './harness';

const BASE = {
  gcdrApiBaseUrl: 'https://gcdr.test/api/v1',
  gcdrApiKey: 'test-gcdr-key',
  gcdrTenantId: 'tenant-1',
  gcdrCustomerId: 'gcdr-customer-1',
  tbBaseUrl: 'https://tb.test',
  jwtToken: 'test-jwt',
  currentUserEmail: 'ops@cliente.com',
};
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const fakeCtx = (over: Record<string, unknown> = {}) =>
  ({ scope: 'customer:gcdr-customer-1', assignments: [], error: null, ...over }) as any;

describe('S3 — bootstrapMyIOAuthContext', () => {
  it('TENANT_ADMIN → allowAll, with the TB user id resolved', async () => {
    const fetchImpl = vi.fn(async () => ok({ id: { id: 'tb-user-9' }, authority: 'TENANT_ADMIN' }));
    const init = vi.fn(async () => fakeCtx());
    const ctx = await bootstrapMyIOAuthContext({ ...BASE, fetchImpl, init });
    expect(ctx).toBeTruthy();
    expect(fetchImpl).toHaveBeenCalledWith('https://tb.test/api/auth/user', {
      headers: { 'X-Authorization': 'Bearer test-jwt' },
    });
    expect(init).toHaveBeenCalledTimes(1);
    expect(init.mock.calls[0][0]).toMatchObject({
      allowAll: true,
      currentUserTbId: 'tb-user-9',
      customerId: 'gcdr-customer-1',
      gcdrTenantId: 'tenant-1',
      currentUserEmail: 'ops@cliente.com',
    });
  });

  it('super admin → allowAll even when the TB user is a plain customer user', async () => {
    const init = vi.fn(async () => fakeCtx());
    await bootstrapMyIOAuthContext({
      ...BASE,
      isSuperAdmin: true,
      fetchImpl: async () => ok({ id: 'flat-id', authority: 'CUSTOMER_USER' }),
      init,
    });
    expect(init.mock.calls[0][0]).toMatchObject({ allowAll: true, currentUserTbId: 'flat-id' });
  });

  it('regular user → allowAll false (GCDR decides)', async () => {
    const init = vi.fn(async () => fakeCtx());
    await bootstrapMyIOAuthContext({
      ...BASE,
      fetchImpl: async () => ok({ id: { id: 'u1' }, authority: 'CUSTOMER_USER' }),
      init,
    });
    expect(init.mock.calls[0][0].allowAll).toBe(false);
  });

  it('TB user lookup failure is not fatal and never grants the bypass', async () => {
    const warn = vi.fn();
    const init = vi.fn(async () => fakeCtx());
    const ctx = await bootstrapMyIOAuthContext({
      ...BASE,
      fetchImpl: async () => {
        throw new Error('network');
      },
      init,
      logger: { warn },
    });
    expect(ctx).toBeTruthy();
    expect(warn).toHaveBeenCalled();
    expect(init.mock.calls[0][0]).toMatchObject({ allowAll: false, currentUserTbId: '' });

    const init2 = vi.fn(async () => fakeCtx());
    await bootstrapMyIOAuthContext({
      ...BASE,
      fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({}) }),
      init: init2,
    });
    expect(init2.mock.calls[0][0].allowAll).toBe(false);
  });

  it('init failure → null, never throws', async () => {
    const warn = vi.fn();
    const ctx = await bootstrapMyIOAuthContext({
      ...BASE,
      fetchImpl: async () => ok({ id: { id: 'u1' } }),
      init: async () => {
        throw new Error('gcdr down');
      },
      logger: { warn },
    });
    expect(ctx).toBeNull();
    expect(warn).toHaveBeenCalledWith('[RFC-0199] Auth context init failed:', expect.any(Error));
  });

  it('real MyIOAuthContext: admin bypass is ready and allows everything without GCDR calls', async () => {
    const fetchImpl = vi.fn(async () => ok({ id: { id: 'u1' }, authority: 'TENANT_ADMIN' }));
    const ctx = await bootstrapMyIOAuthContext({ ...BASE, fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1); // only /api/auth/user
    expect(ctx!.ready).toBe(true);
    expect(ctx!.allowAll).toBe(true);
    expect(ctx!.can('alarm:ack')).toBe(true);
  });

  it('real MyIOAuthContext: GCDR not configured → ready, closed by default, error reported', async () => {
    const ctx = await bootstrapMyIOAuthContext({
      ...BASE,
      gcdrApiBaseUrl: '',
      fetchImpl: async () => ok({ id: { id: 'u1' }, authority: 'CUSTOMER_USER' }),
    });
    expect(ctx!.ready).toBe(true);
    expect(ctx!.can('alarm:ack')).toBe(false);
    expect(ctx!.error).toBe('GCDR not configured');
  });
});

describe('S3 — v-5.4.0 controller publishes window.MyIOAuthContext', () => {
  let h: Harness | null = null;
  afterEach(() => {
    h?.dispose();
    h = null;
  });

  it('tenant admin gets an allow-all context after onInit', async () => {
    h = loadController({
      tbUser: { id: { id: 'tb-admin' }, email: 'admin@cliente.com', authority: 'TENANT_ADMIN' },
      currentUser: { email: 'admin@cliente.com', authority: 'TENANT_ADMIN' },
    });
    await h.self.onInit();
    await h.flush(40);
    const ctx = (window as any).MyIOAuthContext;
    expect(ctx).toBeTruthy();
    expect(ctx.ready).toBe(true);
    expect(ctx.allowAll).toBe(true);
    expect(ctx.can('anything')).toBe(true);
  });

  it('MyIO super admin (e-mail) gets the bypass', async () => {
    h = loadController({ currentUser: { email: 'dev@myio.com.br', authority: 'CUSTOMER_USER' } });
    await h.self.onInit();
    await h.flush(40);
    expect((window as any).MyIOAuthContext?.allowAll).toBe(true);
  });

  it('a regular user never gets allowAll; the context is ready and closed by default', async () => {
    h = loadController();
    await h.self.onInit();
    await h.flush(60);
    const ctx = (window as any).MyIOAuthContext;
    expect(ctx).toBeTruthy();
    expect(ctx.allowAll).toBe(false);
    expect(ctx.ready).toBe(true);
    expect(ctx.can('alarm:ack')).toBe(false);
  });

  it('a library without the bootstrap leaves the global unset and does not break onInit', async () => {
    h = loadController({ lib: { bootstrapMyIOAuthContext: undefined } });
    await expect(h.self.onInit()).resolves.toBeUndefined();
    await h.flush(40);
    expect((window as any).MyIOAuthContext).toBeUndefined();
  });
});
