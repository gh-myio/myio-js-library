/**
 * canModifyAnnotation — ED-1412: `system` annotations are read-only for
 * everyone, SuperAdmins included; other types keep the RFC-0104 rules.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canArchiveAnnotation, canModifyAnnotation, detectCustomerUserAdmin } from '../../src/utils/superAdminUtils';

const owner = { id: 'u1', email: 'owner@example.com', name: 'Owner' };
const other = { id: 'u2', email: 'other@example.com', name: 'Other' };

const regular = { currentUser: owner, isSuperAdminMyio: false, isSuperAdminHolding: false };
const superMyio = { currentUser: other, isSuperAdminMyio: true, isSuperAdminHolding: false };
const superHolding = { currentUser: other, isSuperAdminMyio: false, isSuperAdminHolding: true };

describe('canModifyAnnotation', () => {
  it('returns false for system annotations, even for SuperAdmins and the "author"', () => {
    const system = { type: 'system', createdBy: owner };
    expect(canModifyAnnotation(system, superMyio)).toBe(false);
    expect(canModifyAnnotation(system, superHolding)).toBe(false);
    expect(canModifyAnnotation(system, regular)).toBe(false);
  });

  it('keeps the existing rules for non-system annotations', () => {
    expect(canModifyAnnotation({ type: 'pending', createdBy: other }, superMyio)).toBe(true);
    expect(canModifyAnnotation({ type: 'pending', createdBy: other }, superHolding)).toBe(true);
    expect(canModifyAnnotation({ type: 'pending', createdBy: owner }, regular)).toBe(true);
    expect(canModifyAnnotation({ type: 'pending', createdBy: other }, regular)).toBe(false);
  });

  it('stays backward compatible when `type` is not provided', () => {
    expect(canModifyAnnotation({ createdBy: owner }, regular)).toBe(true);
    expect(canModifyAnnotation({ createdBy: other }, regular)).toBe(false);
    expect(canModifyAnnotation({ createdBy: other }, { ...regular, currentUser: null })).toBe(false);
  });
});

describe('canArchiveAnnotation', () => {
  const customerAdmin = { ...regular, isCustomerAdmin: true };

  it('lets the customer admin archive annotations created by other users', () => {
    expect(canArchiveAnnotation({ type: 'pending', createdBy: other }, customerAdmin)).toBe(true);
    // ...but not edit them
    expect(canModifyAnnotation({ type: 'pending', createdBy: other }, customerAdmin)).toBe(false);
  });

  it('keeps system annotations read-only, even for the customer admin', () => {
    expect(canArchiveAnnotation({ type: 'system', createdBy: other }, customerAdmin)).toBe(false);
  });

  it('regular user archives only their own; SuperAdmins archive any', () => {
    expect(canArchiveAnnotation({ type: 'pending', createdBy: owner }, regular)).toBe(true);
    expect(canArchiveAnnotation({ type: 'pending', createdBy: other }, regular)).toBe(false);
    expect(canArchiveAnnotation({ type: 'pending', createdBy: owner }, superMyio)).toBe(true);
    expect(canArchiveAnnotation({ type: 'pending', createdBy: owner }, superHolding)).toBe(true);
  });
});

describe('detectCustomerUserAdmin', () => {
  const mockFetch = (user: object, attrs: object[] | null) =>
    vi.fn(async (url: string) => {
      if (url.includes('/api/auth/user')) return { ok: true, json: async () => user } as Response;
      return { ok: attrs !== null, json: async () => attrs } as Response;
    });

  afterEach(() => vi.unstubAllGlobals());

  it('TENANT_ADMIN is customer admin', async () => {
    vi.stubGlobal('fetch', mockFetch({ id: { id: 'u' }, authority: 'TENANT_ADMIN' }, []));
    await expect(detectCustomerUserAdmin('jwt')).resolves.toBe(true);
  });

  it('CUSTOMER_USER with USER attr isUserAdmin=true is customer admin', async () => {
    vi.stubGlobal('fetch', mockFetch({ id: { id: 'u' }, authority: 'CUSTOMER_USER' }, [{ key: 'isUserAdmin', value: true }]));
    await expect(detectCustomerUserAdmin('jwt')).resolves.toBe(true);
  });

  it('CUSTOMER_USER without the attr, or attr fetch failing, is not (fail-closed)', async () => {
    vi.stubGlobal('fetch', mockFetch({ id: { id: 'u' }, authority: 'CUSTOMER_USER' }, []));
    await expect(detectCustomerUserAdmin('jwt')).resolves.toBe(false);
    vi.stubGlobal('fetch', mockFetch({ id: { id: 'u' }, authority: 'CUSTOMER_USER' }, null));
    await expect(detectCustomerUserAdmin('jwt')).resolves.toBe(false);
  });
});
