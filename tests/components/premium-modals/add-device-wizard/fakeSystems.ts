// RFC-0244 Slice C — sistemas FALSOS para o provisioner real (GCDR, Ingestion, ThingsBoard, central).
// Nada aqui toca a rede: é um roteador HTTP em memória com os mesmos caminhos que o provisioner usa.
// Todos os ids, nomes e prefixos são fictícios.
import type { WizardHttpResponse, WizardHttpSystems, RealProvisionerHost } from '../../../../src/components/premium-modals/add-device-wizard';

export const FAKE = {
  tbCustomer: 'fake-tb-customer-0001',
  gcdrCustomer: 'fake-gcdr-customer-0001',
  ingCustomer: 'fake-ing-customer-0001',
  otherTbCustomer: 'fake-tb-customer-9999',
  otherGcdrCustomer: 'fake-gcdr-customer-9999',
  central: 'c1c1c1c1-0000-4000-8000-000000000001',
  centralEntrada: 'c2c2c2c2-0000-4000-8000-000000000002',
  /** uuid de HARDWARE fictício (central com o hardware trocado: `hardwareId ≠ id`) */
  hardware: 'a9a9a9a9-0000-4000-8000-0000000000aa',
  customerName: 'Shopping Fictício',
};

type Sys = 'gcdr' | 'ingestion' | 'tb' | 'central';

export interface FakeCentral {
  /** id da ENTIDADE central no GCDR */
  id: string;
  /** uuid do hardware (GCDR `hardwareId`); ausente/null = o hardware usa o `id`. A central só responde neste uuid. */
  hardwareId?: string | null;
  /** `isRegistered` do gateway no Ingestion (default true) */
  gatewayRegistered?: boolean;
  /** nome do gateway no Ingestion (default = nome da central); null = sem nome */
  gatewayName?: string | null;
  name: string;
  metadata: Record<string, unknown>;
  online: boolean;
  malformed: boolean;
  /** valor devolvido em /api/mqttSyncStatus; 'garbage' = resposta que não é enable/disable */
  mqtt: 'enable' | 'disable' | 'garbage';
  slaves: Array<{ id: number; name: string; addr_low: number; addr_high: number }>;
  /** não é gateway no Ingestion */
  noGateway?: boolean;
  /** versão antiga do provisionamento: aceita o POST, mas ignora `remove` */
  ignoresRemove?: boolean;
}

export interface FakeWorld {
  namePrefix: string | null;
  centrals: FakeCentral[];
  tb: {
    assets: Array<{ id: string; name: string; type?: string; customerId: string; additionalInfo: Record<string, unknown>; attrs: Record<string, unknown>; relatedToCustomer: boolean }>;
    devices: Array<{ id: string; name: string; label: string; customerId: string; ownerSet: boolean; assetId: string | null; additionalInfo: Record<string, unknown>; attrs: Record<string, unknown>; profile?: unknown; telemetryKeys?: string[] }>;
  };
  gcdr: {
    assets: Array<{ id: string; name: string; type?: string; customerId: string; luc?: string; metadata: Record<string, unknown> }>;
    devices: Array<{ id: string; name: string; customerId: string; assetId: string; centralId: string; slaveId: number; identifier: string; label?: string; metadata: Record<string, unknown> }>;
  };
  ingestion: {
    assets: Array<{ id: string; label: string; customerId: string }>;
    /** `isDeleted` = remoção LÓGICA (como o Ingestion real): some das leituras, mas o id e o par (gateway, slave) seguem reservados */
    devices: Array<{ id: string; name: string; customerId: string; assetId: string; gatewayId: string; slaveId: number; isDeleted?: boolean }>;
  };
  /** true = o POST /api/device não atribui o customer (exercita a etapa "dono") */
  tbCreatesWithoutOwner: boolean;
  /** Teto da árvore do GCDR (assets e devices) */
  treeCap: number;
  seq: number;
}

export type FailureMode =
  /** 400 com corpo, nada gravado */
  | 'reject'
  /** erro de rede, nada gravado */
  | 'lost-before'
  /** grava e devolve 504 sem corpo */
  | 'lost-after'
  /** nunca responde, nada gravado (aba fechada antes) */
  | 'hang-before'
  /** grava e nunca responde (aba fechada logo depois) */
  | 'hang-after'
  /** (central /api/provision) grava só o primeiro slave e devolve 500 */
  | 'partial';

export interface Failure {
  sys: Sys;
  method: string;
  /** trecho ou regex do caminho */
  path: string | RegExp;
  mode: FailureMode;
  /** o corpo do pedido (JSON) precisa conter este texto */
  bodyIncludes?: string;
  times?: number;
  skip?: number;
}

export interface LogEntry {
  sys: Sys;
  method: string;
  path: string;
  centralId?: string;
  body?: any;
}

class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export interface FakeSystems {
  world: FakeWorld;
  log: LogEntry[];
  failures: Failure[];
  http: WizardHttpSystems;
  host: RealProvisionerHost;
  /**
   * DELETE só é aceito com isto ligado (testes do "Desfazer lote"). Desligado (default), qualquer DELETE
   * derruba o teste — é a prova de que plano, gravação e "Verificar de novo" nunca apagam nada.
   */
  allowDelete: boolean;
  /** Pedidos que não são GET nem a leitura `POST /devices/lookup` */
  mutations(from?: number): LogEntry[];
  snapshot(): string;
  addExisting(asset: string, devices: Array<{ name: string; identifier?: string; slaveId: number; addrLow: number; addrHigh: number }>, opts?: { systems?: Array<'tb' | 'gcdr' | 'ingestion'>; linked?: boolean; luc?: string }): { tbId: string; gcdrId?: string; ingestionId?: string };
}

const ok = (body: unknown): WizardHttpResponse => ({ status: 200, body, bodyParseable: body !== null && body !== undefined && body !== '' });
const empty = (): WizardHttpResponse => ({ status: 200, body: null, bodyParseable: false });

export function createFakeSystems(opts: { namePrefix?: string | null; secondCentral?: boolean; treeCap?: number } = {}): FakeSystems {
  const world: FakeWorld = {
    namePrefix: opts.namePrefix === undefined ? 'SMG' : opts.namePrefix,
    centrals: [
      { id: FAKE.central, name: 'Central SMG', metadata: {}, online: true, malformed: false, mqtt: 'enable', slaves: [] },
      ...(opts.secondCentral
        ? [{ id: FAKE.centralEntrada, name: 'Central SMG - ENTRADA', metadata: {}, online: true, malformed: false, mqtt: 'enable' as const, slaves: [] }]
        : []),
    ],
    tb: { assets: [], devices: [] },
    gcdr: { assets: [], devices: [] },
    ingestion: { assets: [], devices: [] },
    tbCreatesWithoutOwner: false,
    treeCap: opts.treeCap ?? 1000,
    seq: 0,
  };
  const log: LogEntry[] = [];
  const failures: Failure[] = [];
  const host: RealProvisionerHost = { customerTB_ID: FAKE.tbCustomer, gcdrCustomerId: FAKE.gcdrCustomer, ingestionCustomerId: FAKE.ingCustomer, customerName: FAKE.customerName };
  const id = (p: string) => `fake-${p}-${String(++world.seq).padStart(4, '0')}`;
  const central = (cid: string) => world.centrals.find((c) => c.id === cid);
  const q = (path: string) => new URLSearchParams(path.split('?')[1] || '');
  const has = (hay: unknown, needle: string | null) => String(hay ?? '').toUpperCase().includes(String(needle ?? '').toUpperCase());

  function takeFailure(sys: Sys, method: string, path: string, body: unknown): Failure | null {
    const text = body === undefined ? '' : JSON.stringify(body);
    const i = failures.findIndex(
      (f) => f.sys === sys && f.method === method && (typeof f.path === 'string' ? path.includes(f.path) : f.path.test(path)) && (!f.bodyIncludes || text.includes(f.bodyIncludes))
    );
    if (i < 0) return null;
    const f = failures[i];
    if ((f.skip ?? 0) > 0) {
      f.skip = (f.skip ?? 0) - 1;
      return null;
    }
    f.times = (f.times ?? 1) - 1;
    if (f.times <= 0) failures.splice(i, 1);
    return f;
  }

  // ── rotas ────────────────────────────────────────────────────────────────

  function gcdr(method: string, path: string, body: any): WizardHttpResponse {
    const p = path.split('?')[0];
    const wrap = (data: unknown) => ok({ success: true, data });
    if (method === 'GET' && /^\/customers\/[^/]+\/tree$/.test(p)) {
      const cid = decodeURIComponent(p.split('/')[2]);
      if (cid !== FAKE.gcdrCustomer) throw new HttpError(404, 'customer not found');
      return wrap({
        tree: {
          customer: { id: FAKE.gcdrCustomer, name: FAKE.customerName, metadata: world.namePrefix ? { namePrefix: world.namePrefix, integrations: {} } : {} },
          centrals: world.centrals.map((c) => ({ id: c.id, name: c.name, type: 'GATEWAY', metadata: c.metadata, hardwareId: c.hardwareId ?? null })),
          assets: world.gcdr.assets.filter((a) => a.customerId === FAKE.gcdrCustomer).slice(0, world.treeCap),
          devices: world.gcdr.devices.filter((d) => d.customerId === FAKE.gcdrCustomer).slice(0, world.treeCap),
        },
      });
    }
    if (method === 'GET' && p === '/devices/exists') {
      const n = world.gcdr.devices.filter((d) => d.customerId === q(path).get('customerId') && d.name.toUpperCase() === String(q(path).get('name')).toUpperCase()).length;
      return wrap({ exists: n > 0, count: n });
    }
    if (method === 'GET' && p === '/devices') {
      if (q(path).get('assetId')) return wrap({ items: world.gcdr.devices.filter((d) => d.assetId === q(path).get('assetId')).slice(0, Number(q(path).get('limit') || 100)) });
      return wrap({ items: world.gcdr.devices.filter((d) => d.customerId === q(path).get('customerId') && has(d.name, q(path).get('search'))).slice(0, 100) });
    }
    if (method === 'GET' && /^\/devices\/[^/]+$/.test(p)) {
      const d = world.gcdr.devices.find((x) => x.id === decodeURIComponent(p.split('/')[2]));
      if (!d) throw new HttpError(404, 'device not found');
      return wrap(d);
    }
    if (method === 'DELETE' && /^\/devices\/[^/]+$/.test(p)) {
      const i = world.gcdr.devices.findIndex((x) => x.id === decodeURIComponent(p.split('/')[2]));
      if (i < 0) throw new HttpError(404, 'device not found');
      world.gcdr.devices.splice(i, 1);
      return { status: 204, body: null, bodyParseable: false };
    }
    if (method === 'GET' && /^\/assets\/[^/]+\/children$/.test(p)) return wrap([]);
    if (method === 'DELETE' && /^\/assets\/[^/]+$/.test(p)) {
      const i = world.gcdr.assets.findIndex((x) => x.id === decodeURIComponent(p.split('/')[2]));
      if (i < 0) throw new HttpError(404, 'asset not found');
      world.gcdr.assets.splice(i, 1);
      return { status: 204, body: null, bodyParseable: false };
    }
    if (method === 'GET' && p === '/assets') {
      return wrap({ items: world.gcdr.assets.filter((a) => a.customerId === q(path).get('customerId') && has(a.name, q(path).get('search'))).slice(0, 100) });
    }
    if (method === 'GET' && /^\/assets\/[^/]+$/.test(p)) {
      const a = world.gcdr.assets.find((x) => x.id === decodeURIComponent(p.split('/')[2]));
      if (!a) throw new HttpError(404, 'asset not found');
      return wrap(a);
    }
    if (method === 'POST' && p === '/assets') {
      const a = { id: id('gcdr-asset'), name: body.name, type: body.type, customerId: body.customerId, metadata: { ...(body.metadata || {}) } };
      world.gcdr.assets.push(a);
      return wrap(a);
    }
    if (method === 'POST' && p === '/devices') {
      const asset = world.gcdr.assets.find((a) => a.id === body.assetId);
      if (!asset) throw new HttpError(400, 'assetId inválido');
      if (world.gcdr.devices.some((d) => d.customerId === asset.customerId && d.name === body.name)) throw new HttpError(409, 'Device name already exists for this customer');
      const d = { id: id('gcdr-dev'), name: body.name, customerId: asset.customerId, assetId: body.assetId, centralId: body.centralId, slaveId: body.slaveId, identifier: body.identifier, label: body.label, metadata: { ...(body.metadata || {}) } };
      world.gcdr.devices.push(d);
      return wrap(d);
    }
    throw new Error(`[fake GCDR] rota não prevista: ${method} ${path}`);
  }

  function ingestion(method: string, path: string, body: any): WizardHttpResponse {
    const p = path.split('?')[0];
    const wrap = (data: unknown) => ok({ data });
    if (method === 'GET' && /^\/gateways\/[^/]+$/.test(p)) {
      const gid = decodeURIComponent(p.split('/')[2]);
      // gateway "perdido": auto-criado sob o uuid do HARDWARE (nome nulo, não registrado, 0 devices)
      if (world.centrals.some((x) => x.hardwareId && x.hardwareId === gid)) return wrap({ id: gid, name: null, isRegistered: false, hardwareUuid: gid });
      const c = central(gid);
      if (!c || c.noGateway) throw new HttpError(404, 'gateway not found');
      return wrap({ id: c.id, name: c.gatewayName === undefined ? c.name : c.gatewayName, isRegistered: c.gatewayRegistered !== false, hardwareUuid: c.hardwareId || c.id });
    }
    if (method === 'GET' && p === '/assets') {
      return wrap(world.ingestion.assets.filter((a) => a.customerId === q(path).get('customerId') && has(a.label, q(path).get('search'))));
    }
    if (method === 'POST' && p === '/assets') {
      const a = { id: id('ing-asset'), label: body.label, customerId: body.customerId };
      world.ingestion.assets.push(a);
      return wrap(a);
    }
    if (method === 'POST' && p === '/devices/lookup') {
      return wrap(
        (body.pairs || []).map((pair: any) => ({
          gatewayId: pair.gatewayId,
          slaveId: pair.slaveId,
          deviceId: world.ingestion.devices.find((d) => !d.isDeleted && d.gatewayId === pair.gatewayId && d.slaveId === pair.slaveId)?.id ?? null,
        }))
      );
    }
    if (method === 'GET' && /^\/devices\/[^/]+$/.test(p)) {
      const d = world.ingestion.devices.find((x) => x.id === decodeURIComponent(p.split('/')[2]) && !x.isDeleted);
      if (!d) throw new HttpError(404, 'device not found');
      return wrap(d);
    }
    if (method === 'DELETE' && /^\/devices\/[^/]+$/.test(p)) {
      const d = world.ingestion.devices.find((x) => x.id === decodeURIComponent(p.split('/')[2]) && !x.isDeleted);
      if (!d) throw new HttpError(404, 'device not found');
      d.isDeleted = true; // remoção lógica: a linha continua no banco
      return { status: 204, body: null, bodyParseable: false };
    }
    if (method === 'POST' && p === '/devices') {
      if (world.ingestion.devices.some((d) => d.id === body.id)) throw new HttpError(400, 'duplicate key value violates unique constraint "devices_pkey"');
      if (world.ingestion.devices.some((d) => d.gatewayId === body.gatewayId && d.slaveId === body.slaveId)) {
        // Q-13: o Ingestion responde HTTP 400 (não 409) na unicidade (gateway, slave)
        throw new HttpError(400, 'duplicate key value violates unique constraint "devices_gateway_id_slave_id_key"');
      }
      const d = { id: body.id, name: body.name, customerId: body.customerId, assetId: body.assetId, gatewayId: body.gatewayId, slaveId: body.slaveId };
      world.ingestion.devices.push(d);
      return wrap(d);
    }
    throw new Error(`[fake Ingestion] rota não prevista: ${method} ${path}`);
  }

  const tbAssetJson = (a: FakeWorld['tb']['assets'][number]) => ({ id: { id: a.id, entityType: 'ASSET' }, name: a.name, type: a.type, customerId: { id: a.customerId, entityType: 'CUSTOMER' }, additionalInfo: a.additionalInfo });
  const tbDeviceJson = (d: FakeWorld['tb']['devices'][number]) => ({ id: { id: d.id, entityType: 'DEVICE' }, name: d.name, label: d.label, customerId: { id: d.ownerSet ? d.customerId : 'fake-null-customer', entityType: 'CUSTOMER' }, additionalInfo: d.additionalInfo });

  function tb(method: string, path: string, body: any): WizardHttpResponse {
    const p = path.split('?')[0];
    let m: RegExpExecArray | null;
    if (method === 'GET' && (m = /^\/api\/customer\/([^/]+)\/assets$/.exec(p))) {
      const all = world.tb.assets.filter((a) => a.customerId === decodeURIComponent(m![1]));
      const size = Number(q(path).get('pageSize') || 1000);
      const page = Number(q(path).get('page') || 0);
      return ok({ data: all.slice(page * size, (page + 1) * size).map(tbAssetJson), hasNext: (page + 1) * size < all.length });
    }
    if (method === 'GET' && p === '/api/tenant/assets') {
      const a = world.tb.assets.find((x) => x.name === q(path).get('assetName'));
      if (!a) throw new HttpError(404, 'Asset not found');
      return ok(tbAssetJson(a));
    }
    if (method === 'GET' && p === '/api/tenant/devices') {
      const d = world.tb.devices.find((x) => x.name === q(path).get('deviceName'));
      if (!d) throw new HttpError(404, 'Device not found');
      return ok(tbDeviceJson(d));
    }
    if (method === 'GET' && (m = /^\/api\/asset\/([^/]+)$/.exec(p))) {
      const a = world.tb.assets.find((x) => x.id === decodeURIComponent(m![1]));
      if (!a) throw new HttpError(404, 'Asset not found');
      return ok(tbAssetJson(a));
    }
    if (method === 'GET' && (m = /^\/api\/device\/([^/]+)$/.exec(p))) {
      const d = world.tb.devices.find((x) => x.id === decodeURIComponent(m![1]));
      if (!d) throw new HttpError(404, 'Device not found');
      return ok(tbDeviceJson(d));
    }
    if (method === 'GET' && (m = /^\/api\/plugins\/telemetry\/ASSET\/([^/]+)\/values\/attributes\/SERVER_SCOPE$/.exec(p))) {
      const a = world.tb.assets.find((x) => x.id === decodeURIComponent(m![1]));
      const keys = (q(path).get('keys') || '').split(',');
      return ok(Object.entries(a?.attrs || {}).filter(([k]) => keys.includes(k)).map(([key, value]) => ({ key, value })));
    }
    if (method === 'GET' && (m = /^\/api\/plugins\/telemetry\/DEVICE\/([^/]+)\/keys\/timeseries$/.exec(p))) {
      const d = world.tb.devices.find((x) => x.id === decodeURIComponent(m![1]));
      if (!d) throw new HttpError(404, 'Device not found');
      return ok((d.telemetryKeys || []).slice());
    }
    if (method === 'GET' && p === '/api/relations') {
      const from = q(path).get('fromId');
      return ok(world.tb.devices.filter((d) => d.assetId === from).map((d) => ({ from: { id: from, entityType: 'ASSET' }, to: { id: d.id, entityType: 'DEVICE' }, type: 'Contains', typeGroup: 'COMMON' })));
    }
    if (method === 'DELETE' && (m = /^\/api\/device\/([^/]+)$/.exec(p))) {
      const i = world.tb.devices.findIndex((x) => x.id === decodeURIComponent(m![1]));
      if (i < 0) throw new HttpError(404, 'Device not found');
      world.tb.devices.splice(i, 1); // o TB apaga junto as relações do device
      return empty();
    }
    if (method === 'DELETE' && (m = /^\/api\/asset\/([^/]+)$/.exec(p))) {
      const i = world.tb.assets.findIndex((x) => x.id === decodeURIComponent(m![1]));
      if (i < 0) throw new HttpError(404, 'Asset not found');
      world.tb.assets.splice(i, 1);
      return empty();
    }
    if (method === 'GET' && p === '/api/deviceProfileInfos') return ok({ data: [{ id: { id: 'fake-profile-3f', entityType: 'DEVICE_PROFILE' }, name: '3F_MEDIDOR' }], hasNext: false });
    if (method === 'POST' && p === '/api/asset') {
      if (world.tb.assets.some((a) => a.name === body.name)) throw new HttpError(400, 'Asset with such name already exists!');
      const a = { id: id('tb-asset'), name: body.name, type: body.type, customerId: body.customerId?.id, additionalInfo: { ...(body.additionalInfo || {}) }, attrs: {}, relatedToCustomer: false };
      world.tb.assets.push(a);
      return ok(tbAssetJson(a));
    }
    if (method === 'POST' && p === '/api/device') {
      if (world.tb.devices.some((d) => d.name === body.name)) throw new HttpError(400, 'Device with such name already exists!');
      const d = { id: id('tb-dev'), name: body.name, label: body.label, customerId: body.customerId?.id, ownerSet: !world.tbCreatesWithoutOwner && !!body.customerId?.id, assetId: null, additionalInfo: { ...(body.additionalInfo || {}) }, attrs: {}, profile: body.deviceProfileId || body.type };
      world.tb.devices.push(d);
      return ok(tbDeviceJson(d));
    }
    if (method === 'POST' && (m = /^\/api\/owner\/CUSTOMER\/([^/]+)\/DEVICE\/([^/]+)$/.exec(p))) {
      const d = world.tb.devices.find((x) => x.id === decodeURIComponent(m![2]));
      if (!d) throw new HttpError(404, 'Device not found');
      d.ownerSet = true;
      d.customerId = decodeURIComponent(m[1]);
      return empty();
    }
    if (method === 'POST' && p === '/api/relation') {
      if (body.from.entityType === 'CUSTOMER') {
        const a = world.tb.assets.find((x) => x.id === body.to.id);
        if (!a) throw new HttpError(404, 'Asset not found');
        a.relatedToCustomer = true;
      } else {
        const d = world.tb.devices.find((x) => x.id === body.to.id);
        if (!d) throw new HttpError(404, 'Device not found');
        d.assetId = body.from.id;
      }
      return empty();
    }
    if (method === 'POST' && (m = /^\/api\/plugins\/telemetry\/(ASSET|DEVICE)\/([^/]+)\/attributes\/SERVER_SCOPE$/.exec(p))) {
      const target = m[1] === 'ASSET' ? world.tb.assets.find((x) => x.id === decodeURIComponent(m![2])) : world.tb.devices.find((x) => x.id === decodeURIComponent(m![2]));
      if (!target) throw new HttpError(404, 'Entity not found');
      target.attrs = { ...target.attrs, ...body };
      return empty();
    }
    throw new Error(`[fake TB] rota não prevista: ${method} ${path}`);
  }

  function centralRoute(cid: string, method: string, path: string, body: any, partial: boolean): WizardHttpResponse {
    // `cid` é o uuid do HOST: a máquina só é encontrada pelo uuid do hardware (ou pelo id, quando não há hardwareId)
    const c = world.centrals.find((x) => (x.hardwareId || x.id) === cid);
    if (!c || !c.online) return { status: null, networkError: true, error: 'falha de rede' };
    if (method === 'GET' && path === '/api/state') return ok(c.malformed ? { status: 'booting' } : { slaves: c.slaves.map((s) => ({ ...s })) });
    if (method === 'GET' && path === '/api/mqttSyncStatus') return ok(c.mqtt === 'garbage' ? 'starting' : c.mqtt);
    if (method === 'POST' && path === '/api/setMqttSyncStatus') {
      c.mqtt = body.intent === 'ENABLE' ? 'enable' : 'disable';
      return ok({ ok: true });
    }
    if (method === 'POST' && path === '/api/provision') {
      const list: any[] = partial ? body.devices.slice(0, 1) : body.devices;
      list.forEach((d) => {
        const row = { id: d.slave_id, name: d.name, addr_low: d.addr_low, addr_high: d.addr_high };
        const i = c.slaves.findIndex((s) => s.id === d.slave_id);
        // a central real SOBRESCREVE um slave_id existente (Q-13)
        if (i >= 0) c.slaves[i] = row;
        else c.slaves.push(row);
      });
      // remoção por `slave_id`, sem conferir nome (como o provision real); `partial` = só o primeiro
      const removeAll: any[] = c.ignoresRemove ? [] : body.remove || [];
      const remove: any[] = partial ? removeAll.slice(0, 1) : removeAll;
      c.slaves = c.slaves.filter((s) => !remove.some((r) => r.slave_id === s.id));
      return ok({ slaves_created: list.length, slaves_removed: remove.length });
    }
    throw new Error(`[fake central] rota não prevista: ${method} ${path}`);
  }

  async function request(sys: Sys, method: string, path: string, body: unknown, centralId?: string): Promise<WizardHttpResponse> {
    if (!['GET', 'POST'].includes(method) && !(method === 'DELETE' && api.allowDelete)) throw new Error(`[fake] método proibido fora do "Desfazer lote": ${method} ${path}`);
    log.push({ sys, method, path, ...(centralId ? { centralId } : {}), ...(body !== undefined ? { body: JSON.parse(JSON.stringify(body)) } : {}) });
    const failure = takeFailure(sys, method, path, body);
    const run = (partial = false): WizardHttpResponse => {
      try {
        if (sys === 'gcdr') return gcdr(method, path, body);
        if (sys === 'ingestion') return ingestion(method, path, body);
        if (sys === 'tb') return tb(method, path, body);
        return centralRoute(centralId || '', method, path, body, partial);
      } catch (err) {
        if (err instanceof HttpError) return { status: err.status, body: { message: err.message, status: err.status }, bodyParseable: true };
        throw err;
      }
    };
    if (!failure) return run();
    switch (failure.mode) {
      case 'reject':
        return { status: 400, body: { message: 'rejeitado (falso)' }, bodyParseable: true };
      case 'lost-before':
        return { status: null, networkError: true, error: 'falha de rede' };
      case 'lost-after':
        run();
        return { status: 504, body: null, bodyParseable: false };
      case 'hang-before':
        return new Promise<WizardHttpResponse>(() => undefined);
      case 'hang-after':
        run();
        return new Promise<WizardHttpResponse>(() => undefined);
      case 'partial':
        run(true);
        return { status: 500, body: null, bodyParseable: false };
      default:
        return run();
    }
  }

  const http: WizardHttpSystems = {
    gcdr: (method, path, body) => request('gcdr', method, path, body),
    ingestion: (method, path, body) => request('ingestion', method, path, body),
    tb: (method, path, body) => request('tb', method, path, body),
    central: (centralId, method, path, body) => request('central', method, path, body, centralId),
  };

  const api: FakeSystems = {
    world,
    log,
    failures,
    http,
    host,
    allowDelete: false,
    mutations: (from = 0) => log.slice(from).filter((l) => l.method !== 'GET' && !(l.sys === 'ingestion' && l.path === '/devices/lookup')),
    snapshot: () => JSON.stringify({ c: world.centrals, tb: world.tb, gcdr: world.gcdr, ing: world.ingestion }),
    addExisting: (name, devices, o = {}) => {
      const systems = o.systems || ['tb', 'gcdr', 'ingestion'];
      const tbId = id('tb-asset');
      const gcdrId = systems.includes('gcdr') ? id('gcdr-asset') : undefined;
      const ingestionId = systems.includes('ingestion') ? id('ing-asset') : undefined;
      const linked = o.linked !== false;
      world.tb.assets.push({ id: tbId, name, customerId: FAKE.tbCustomer, additionalInfo: {}, attrs: gcdrId && linked ? { gcdrAssetId: gcdrId, gcdrCustomerId: FAKE.gcdrCustomer } : {}, relatedToCustomer: true });
      if (gcdrId) world.gcdr.assets.push({ id: gcdrId, name, customerId: FAKE.gcdrCustomer, ...(o.luc ? { luc: o.luc } : {}), metadata: linked ? { tbId } : {} });
      if (ingestionId) world.ingestion.assets.push({ id: ingestionId, label: name, customerId: FAKE.ingCustomer });
      devices.forEach((d) => {
        const gid = id('gcdr-dev');
        const iid = id('ing-dev');
        world.tb.devices.push({ id: id('tb-dev'), name: d.name, label: d.name, customerId: FAKE.tbCustomer, ownerSet: true, assetId: tbId, additionalInfo: {}, attrs: { identifier: d.identifier || '' } });
        world.gcdr.devices.push({ id: gid, name: d.name, customerId: FAKE.gcdrCustomer, assetId: gcdrId || '', centralId: FAKE.central, slaveId: d.slaveId, identifier: d.identifier || '', metadata: {} });
        world.ingestion.devices.push({ id: iid, name: d.name, customerId: FAKE.ingCustomer, assetId: ingestionId || '', gatewayId: FAKE.central, slaveId: d.slaveId });
        world.centrals[0].slaves.push({ id: d.slaveId, name: d.name, addr_low: d.addrLow, addr_high: d.addrHigh });
      });
      return { tbId, ...(gcdrId ? { gcdrId } : {}), ...(ingestionId ? { ingestionId } : {}) };
    },
  };
  return api;
}

/** Cenário Outback: asset SMG_L501 já tem "3F SMG_L501" (slave 322, 69/249); SMG_L400 tem o slave 321. */
export function outbackSystems(opts: Parameters<typeof createFakeSystems>[0] = {}): FakeSystems {
  const s = createFakeSystems(opts);
  s.addExisting('SMG_L400', [{ name: '3F SMG_L400', identifier: 'L400', slaveId: 321, addrLow: 68, addrHigh: 249 }]);
  s.addExisting('SMG_L501', [{ name: '3F SMG_L501', identifier: 'L501', slaveId: 322, addrLow: 69, addrHigh: 249 }]);
  return s;
}
