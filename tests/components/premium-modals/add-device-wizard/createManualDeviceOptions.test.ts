// RFC-0244 — opções novas do createManualDevice (marcador atômico, onDeviceCreated,
// compensateOnError, compensation) e o helper idempotente completeManualDevice.
// Os defaults legados não mudam (ver também tests/components/premium-modals/manualDevice.test.ts).
import { describe, expect, it, vi } from 'vitest';
import { completeManualDevice, createManualDevice, ManualDeviceError } from '../../../../src/components/premium-modals/manual-device';

const CID = 'fake-cust-1';
type Call = { method: string; url: string; body: any };

function mockTb(opts: { failRelation?: boolean; failAttrs?: boolean; failDelete?: boolean; ownerAssigned?: boolean; deviceCustomer?: string } = {}) {
  const calls: Call[] = [];
  const json = (status: number, data: unknown) => new Response(data === undefined ? '' : JSON.stringify(data), { status });
  const fetchImpl = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (method === 'GET' && url.includes('/api/deviceProfileInfos')) return json(200, { data: [{ id: { id: 'prof-3f' }, name: '3F_MEDIDOR' }] });
    if (method === 'GET' && url.includes('/api/device/')) return json(200, { id: { id: 'dev-new' }, customerId: { id: opts.deviceCustomer ?? CID } });
    if (method === 'POST' && url.endsWith('/api/device'))
      return json(200, { id: { id: 'dev-new' }, name: body.name, customerId: { id: opts.ownerAssigned === false ? 'tenant' : CID } });
    if (method === 'POST' && url.endsWith('/api/relation')) return opts.failRelation ? json(403, { message: 'denied' }) : json(200, undefined);
    if (method === 'POST' && url.includes('/attributes/SERVER_SCOPE')) return opts.failAttrs ? json(500, { message: 'boom' }) : json(200, undefined);
    if (method === 'POST' && url.includes('/api/owner/')) return json(200, undefined);
    if (method === 'DELETE') return opts.failDelete ? json(403, { message: 'delete refused' }) : json(200, undefined);
    return json(404, { message: 'not mocked' });
  });
  return { calls, fetchImpl: fetchImpl as unknown as typeof fetch };
}

const base = {
  domain: 'energy' as const,
  label: 'LOJA OUTBACK',
  identifier: 'L501',
  customerId: CID,
  token: 'fake-jwt',
  name: '3F SMG_L501_2',
  deviceProfile: '3F_MEDIDOR',
  asset: { id: 'asset-l501', name: 'SMG_L501' },
};
const marker = { provisioningBatchId: 'batch-1', provisioningItemKey: 'item-1' };

describe('createManualDevice — opções do wizard (RFC-0244)', () => {
  it('additionalInfo vai NO POST de criação; onDeviceCreated dispara antes de dono/relação/atributos', async () => {
    const { calls, fetchImpl } = mockTb();
    const order: string[] = [];
    const r = await createManualDevice({
      ...base,
      fetchImpl,
      additionalInfo: marker,
      extraAttributes: { centralId: 'c1', slaveId: 323, ...marker },
      onDeviceCreated: (id) => order.push(`created:${id}:${calls.filter((c) => c.method === 'POST').length}`),
    });
    expect(r.deviceId).toBe('dev-new');
    const post = calls.find((c) => c.method === 'POST' && c.url.endsWith('/api/device'))!;
    expect(post.body).toMatchObject({ name: '3F SMG_L501_2', additionalInfo: marker });
    // só o POST do device tinha sido feito quando o callback rodou
    expect(order).toEqual(['created:dev-new:1']);
    const attrs = calls.find((c) => c.url.includes('/attributes/SERVER_SCOPE'))!;
    expect(attrs.body).toMatchObject({ centralId: 'c1', slaveId: 323, deviceProfile: '3F_MEDIDOR', identifier: 'L501', ...marker });
  });

  it('sem as opções novas o POST não leva additionalInfo (legado inalterado)', async () => {
    const { calls, fetchImpl } = mockTb();
    await createManualDevice({ ...base, fetchImpl });
    expect(calls.find((c) => c.method === 'POST' && c.url.endsWith('/api/device'))!.body).not.toHaveProperty('additionalInfo');
  });

  it('compensateOnError: false ⇒ nenhum DELETE; o erro traz deviceId e a etapa que falhou', async () => {
    const { calls, fetchImpl } = mockTb({ failAttrs: true });
    const err = await createManualDevice({ ...base, fetchImpl, compensateOnError: false }).catch((e) => e);
    expect(err).toBeInstanceOf(ManualDeviceError);
    expect(err.deviceId).toBe('dev-new');
    expect(err.failedStep).toBe('attrs');
    expect(err.compensation).toEqual({ attempted: false, ok: false });
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });

  it('default (legado): compensa com DELETE e REPORTA o resultado', async () => {
    const { calls, fetchImpl } = mockTb({ failRelation: true });
    const err = await createManualDevice({ ...base, fetchImpl }).catch((e) => e);
    expect(err).toBeInstanceOf(ManualDeviceError);
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual(['/api/device/dev-new']);
    expect(err.compensation).toEqual({ attempted: true, ok: true });
    expect(err.failedStep).toBe('relation');
  });

  it('DELETE recusado não é mais engolido: aparece em compensation', async () => {
    const { fetchImpl } = mockTb({ failRelation: true, failDelete: true });
    const err = await createManualDevice({ ...base, fetchImpl }).catch((e) => e);
    expect(err.compensation.attempted).toBe(true);
    expect(err.compensation.ok).toBe(false);
    expect(err.compensation.error).toMatch(/DELETE \/api\/device\/dev-new → 403/);
    expect(err.deviceId).toBe('dev-new');
  });
});

describe('completeManualDevice (retomada)', () => {
  const params = { deviceId: 'dev-new', customerId: CID, asset: { id: 'asset-l501' }, attributes: { deviceProfile: '3F_MEDIDOR', identifier: 'L501', slaveId: 323 }, token: 'fake-jwt' };

  it('termina dono, relação e atributos de um device existente; repetir é seguro', async () => {
    const { calls, fetchImpl } = mockTb({ deviceCustomer: 'tenant' });
    const steps: string[] = [];
    const r = await completeManualDevice({ ...params, fetchImpl, onStep: (s) => steps.push(s) });
    expect(r).toEqual({ deviceId: 'dev-new', completion: 'done' });
    expect(steps).toEqual(['owner', 'relation', 'attrs', 'done']);
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /api/device/dev-new',
      `POST /api/owner/CUSTOMER/${CID}/DEVICE/dev-new`,
      'POST /api/relation',
      'POST /api/plugins/telemetry/DEVICE/dev-new/attributes/SERVER_SCOPE',
    ]);
    expect(calls.some((c) => c.method === 'DELETE' || (c.method === 'POST' && c.url.endsWith('/api/device')))).toBe(false);
    await expect(completeManualDevice({ ...params, fetchImpl })).resolves.toEqual({ deviceId: 'dev-new', completion: 'done' });
  });

  it('dono já correto não é reatribuído; `from` retoma da etapa registrada no diário', async () => {
    const a = mockTb();
    await completeManualDevice({ ...params, fetchImpl: a.fetchImpl });
    expect(a.calls.some((c) => c.url.includes('/api/owner/'))).toBe(false);

    const b = mockTb();
    await completeManualDevice({ ...params, fetchImpl: b.fetchImpl, from: 'attrs' });
    expect(b.calls.map((c) => `${c.method} ${c.url}`)).toEqual(['POST /api/plugins/telemetry/DEVICE/dev-new/attributes/SERVER_SCOPE']);
  });

  it('falha informa a etapa; nunca apaga o device', async () => {
    const { calls, fetchImpl } = mockTb({ failRelation: true });
    const err = await completeManualDevice({ ...params, fetchImpl }).catch((e) => e);
    expect(err).toBeInstanceOf(ManualDeviceError);
    expect(err.failedStep).toBe('relation');
    expect(err.deviceId).toBe('dev-new');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });
});
