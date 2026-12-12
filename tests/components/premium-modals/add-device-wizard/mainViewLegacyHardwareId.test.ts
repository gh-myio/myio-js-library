// RFC-0240 (fluxo "+" anterior) no MAIN_VIEW v-5.2.0 — a central física é chamada pelo `hardwareId`
// do GCDR (ou pelo `id`, quando nulo); GCDR, Ingestion (gatewayId) e ThingsBoard guardam o `id`.
//
// O controller é um script de widget: só o trecho das funções `_manual*` (de `_manualCentral` até o
// início do bloco RFC-0244) é extraído e avaliado, com `_manualHttp`, `_manualGcdr`, `_manualIngestion`
// e as constantes MANUAL_PROV_* FALSOS. O bloco de credenciais do arquivo fica ANTES do trecho e não é
// avaliado por este teste; nenhuma requisição real é feita.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const SRC = readFileSync(
  resolve(process.cwd(), 'src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js'),
  'utf8'
);

function block(): string {
  const start = SRC.indexOf('/** Chamada à central FÍSICA.');
  const end = SRC.indexOf('const _manualDeviceProvisioner =');
  if (start < 0 || end < 0 || end < start) throw new Error('trecho RFC-0240 não encontrado no MAIN_VIEW');
  const code = SRC.slice(start, end);
  if (/MANUAL_PROV_[A-Z_]+\s*=[^=]/.test(code)) throw new Error('o trecho extraído não pode conter a definição das credenciais');
  return code;
}

const CENTRAL = 'c1c1c1c1-0000-4000-8000-000000000001';
const HARDWARE = 'a9a9a9a9-0000-4000-8000-0000000000aa';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Env {
  hardwareId?: string | null;
  gateway?: Record<string, unknown>;
}

function load(env: Env = {}) {
  const calls: Array<{ sys: string; method: string; target: string; body?: any }> = [];
  const slaves: Array<{ id: number; name: string }> = [{ id: 7, name: '3F FAKE_LOJA_001_MANUAL' }];
  const tree = {
    customer: { id: 'fake-gcdr-customer-0001' },
    centrals: [{ id: CENTRAL, name: 'Central Fictícia', hardwareId: env.hardwareId === undefined ? null : env.hardwareId }],
    assets: [{ id: 'fake-gcdr-asset-1', name: 'ASSET_FAKE_DEVICES_MANUAIS' }],
    devices: [{ centralId: CENTRAL, slaveId: 7 }],
  };
  // central: só responde no host certo (uuid do hardware, ou o id quando não há hardwareId)
  const host = env.hardwareId || CENTRAL;
  const _manualHttp = vi.fn(async (system: string, url: string, { method = 'GET', body }: any = {}) => {
    calls.push({ sys: system, method, target: url, body });
    const m = /^https:\/\/([^.]+)\.central\.fake\.invalid(\/.*)$/.exec(url);
    if (!m) throw new Error(`url inesperada: ${url}`);
    if (m[1] !== host) throw new Error('falha de rede');
    if (m[2] === '/api/state') return { slaves };
    if (m[2] === '/api/mqttSyncStatus') return 'enable';
    if (m[2] === '/api/setMqttSyncStatus') return { ok: true };
    if (m[2] === '/api/provision') {
      body.devices.forEach((d: any) => slaves.push({ id: d.slave_id, name: d.name }));
      return { slaves_created: body.devices.length };
    }
    throw new Error(`rota inesperada: ${m[2]}`);
  });
  const _manualGcdr = vi.fn(async (method: string, path: string, body?: any) => {
    calls.push({ sys: 'GCDR', method, target: path, body });
    if (method === 'GET' && path.includes('/tree')) return { tree };
    if (method === 'POST' && path === '/devices') return { id: 'fake-gcdr-device-1' };
    throw new Error(`GCDR rota inesperada: ${method} ${path}`);
  });
  const _manualIngestion = vi.fn(async (method: string, path: string, body?: any) => {
    calls.push({ sys: 'Ingestion', method, target: path, body });
    if (method === 'GET' && path.startsWith('/gateways/')) {
      const gid = decodeURIComponent(path.split('/')[2]);
      // sob o uuid do hardware existe um gateway "perdido"
      if (gid === HARDWARE) return { id: HARDWARE, name: null, isRegistered: false };
      if (gid !== CENTRAL) throw new Error('HTTP 404');
      return env.gateway || { id: CENTRAL, name: 'Central Fictícia', isRegistered: true };
    }
    if (method === 'GET' && path.startsWith('/assets')) return [{ id: 'fake-ing-asset-1', label: 'ASSET_FAKE_DEVICES_MANUAIS' }];
    if (method === 'POST' && path === '/devices/lookup') return body.pairs.map((p: any) => ({ ...p, deviceId: null }));
    if (method === 'POST' && path === '/devices') return { id: body.id };
    throw new Error(`Ingestion rota inesperada: ${method} ${path}`);
  });
  const createManualDevice = vi.fn(async (params: any) => ({ deviceId: 'fake-tb-device-1', name: params.name, params }));
  const win: any = {
    MyIOUtils: { customerName: 'Shopping Fictício', getFreshTbToken: async () => 'fake-tb-jwt' },
    MyIOLibrary: {
      resolveManualDeviceName: async () => ({ name: '3F FAKE_LOJA_002_MANUAL', deviceProfile: '3F_MEDIDOR_MANUAL', assetName: 'ASSET_FAKE_DEVICES_MANUAIS', assetId: 'fake-tb-asset-1' }),
      createManualDevice,
    },
    MyIOOrchestrator: { gcdrCustomerId: 'fake-gcdr-customer-0001', getCredentials: () => ({ CUSTOMER_ING_ID: 'fake-ing-customer-0001' }) },
  };
  const factory = new Function(
    'window', 'localStorage', 'widgetSettings', 'crypto',
    '_manualHttp', '_manualGcdr', '_manualIngestion', '_manualModbusAddr',
    'MANUAL_PROV_UUID_RE', 'MANUAL_PROV_CENTRAL_HOST', 'MANUAL_PROV_INGESTION_TOKEN', 'MANUAL_PROV_INGESTION_CLIENT_ID', 'MANUAL_PROV_INGESTION_CLIENT_SECRET', 'MANUAL_PROV_WATER_CHANNELS',
    `${block()}\nreturn { _manualCentralsOf, _manualCentralHostId, _manualIngestionGatewayId, _manualOptions, _manualPlan, _manualApply };`
  );
  const api = factory(
    win, { getItem: () => null }, { customerTB_ID: 'fake-tb-customer-0001' }, { randomUUID: () => 'fake-ing-device-uuid-1' },
    _manualHttp, _manualGcdr, _manualIngestion, (n: number) => ({ addrLow: ((n - 1) % 253) + 1, addrHigh: 248 + Math.floor((n - 1) / 253) }),
    UUID_RE, (uuid: string) => `https://${uuid}.central.fake.invalid`, 'fake-ingestion-token', '', '', []
  );
  return { api, calls, slaves, createManualDevice };
}

const centralHosts = (calls: ReturnType<typeof load>['calls']) =>
  Array.from(new Set(calls.filter((c) => c.sys === 'Central').map((c) => /^https:\/\/([^.]+)\./.exec(c.target)![1])));

describe('MAIN_VIEW (RFC-0240) — ids da central', () => {
  it('_manualCentralsOf carrega o hardwareId sem mudar os campos existentes', () => {
    const { api } = load();
    const tree = {
      devices: [{ centralId: CENTRAL }],
      centrals: [
        { id: CENTRAL, name: 'A', hardwareId: HARDWARE },
        { id: 'c2c2c2c2-0000-4000-8000-000000000002', displayName: 'B', hardwareId: null },
        { id: 'c3c3c3c3-0000-4000-8000-000000000003', name: 'C', hardwareId: 'lixo' },
        { id: 'c4c4c4c4-0000-4000-8000-000000000004', name: 'D' },
        { id: 'não-é-uuid', name: 'ignorada' },
      ],
    };
    const list = api._manualCentralsOf(tree);
    expect(list.map((c: any) => [c.name, c.deviceCount, c.hardwareId])).toEqual([['A', 1, HARDWARE], ['B', 0, null], ['C', 0, null], ['D', 0, null]]);
    expect(list.every((c: any) => UUID_RE.test(c.id))).toBe(true);
    expect(api._manualCentralHostId(list[0])).toBe(HARDWARE);
    expect(api._manualCentralHostId(list[1])).toBe(list[1].id);
    expect(api._manualCentralHostId({ id: CENTRAL })).toBe(CENTRAL);
    expect(api._manualIngestionGatewayId(list[0])).toBe(CENTRAL);
  });

  it('hardwareId nulo ⇒ o plano e a gravação chamam a central pelo id', async () => {
    const { api, calls, slaves } = load({ hardwareId: null });
    const plan = await api._manualPlan({ domain: 'energy', label: 'LOJA X', identifier: 'L1' });
    expect(plan.blockers).toEqual([]);
    expect(plan.context).toMatchObject({ centralId: CENTRAL, centralHostId: CENTRAL, gatewayId: CENTRAL, slaveId: 8, centralReachable: true });
    const result = await api._manualApply(plan, () => undefined);
    expect(result.ok).toBe(true);
    expect(centralHosts(calls)).toEqual([CENTRAL]);
    expect(slaves.map((s) => s.id)).toEqual([7, 8]);
  });

  it('hardwareId ≠ id ⇒ central pelo hardwareId; GCDR centralId, Ingestion gatewayId e TB centralId = id', async () => {
    const { api, calls, slaves, createManualDevice } = load({ hardwareId: HARDWARE });
    const plan = await api._manualPlan({ domain: 'energy', label: 'LOJA X', identifier: 'L1' });
    expect(plan.blockers).toEqual([]);
    expect(plan.warnings).toEqual([]);
    expect(plan.context).toMatchObject({ centralId: CENTRAL, centralHostId: HARDWARE, gatewayId: CENTRAL, slaveId: 8, centralReachable: true });
    expect(plan.details.find((d: any) => d.label === 'Central').value).toContain(`hardware ${HARDWARE}`);

    const result = await api._manualApply(plan, () => undefined);
    expect(result.ok).toBe(true);

    // central física: state (plano + gravação), mqtt, pausa, provision e retomada — tudo no uuid do hardware
    expect(centralHosts(calls)).toEqual([HARDWARE]);
    const centralPaths = calls.filter((c) => c.sys === 'Central').map((c) => `${c.method} ${c.target.replace(/^https:\/\/[^/]+/, '')}`);
    expect(centralPaths).toEqual(['GET /api/state', 'GET /api/state', 'GET /api/mqttSyncStatus', 'POST /api/setMqttSyncStatus', 'POST /api/provision', 'POST /api/setMqttSyncStatus']);
    expect(slaves.map((s) => s.id)).toEqual([7, 8]);

    // referências: o id da entidade
    const gcdrPost = calls.find((c) => c.sys === 'GCDR' && c.method === 'POST')!;
    expect(gcdrPost.body.centralId).toBe(CENTRAL);
    const ing = calls.filter((c) => c.sys === 'Ingestion');
    expect(ing.find((c) => c.target.startsWith('/gateways/'))!.target).toBe(`/gateways/${CENTRAL}`);
    expect(ing.find((c) => c.target === '/devices/lookup')!.body.pairs).toEqual([{ gatewayId: CENTRAL, slaveId: 8 }]);
    expect(ing.find((c) => c.method === 'POST' && c.target === '/devices')!.body.gatewayId).toBe(CENTRAL);
    expect(JSON.stringify(ing)).not.toContain(HARDWARE);
    expect(createManualDevice.mock.calls[0][0].extraAttributes).toMatchObject({ centralId: CENTRAL, slaveId: 8 });
  });

  it('gateway do Ingestion não registrado ⇒ blocker; sem nome ⇒ aviso', async () => {
    const unregistered = load({ gateway: { id: CENTRAL, name: 'x', isRegistered: false } });
    const p1 = await unregistered.api._manualPlan({ domain: 'energy', label: 'LOJA X', identifier: 'L1' });
    expect(p1.blockers.join(' ')).toMatch(/não está registrado/);
    expect(p1.context.gatewayId).toBeNull();
    const unnamed = load({ gateway: { id: CENTRAL, name: null, isRegistered: true } });
    const p2 = await unnamed.api._manualPlan({ domain: 'energy', label: 'LOJA X', identifier: 'L1' });
    expect(p2.blockers).toEqual([]);
    expect(p2.warnings.join(' ')).toMatch(/sem nome/);
  });
});
