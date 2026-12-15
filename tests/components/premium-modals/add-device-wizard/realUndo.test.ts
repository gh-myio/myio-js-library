// RFC-0244 Slice D — "Desfazer lote" no provisioner REAL contra sistemas FALSOS (roteador HTTP em memória).
// Nenhum teste toca a rede; ids e nomes são fictícios. O roteador falso só aceita DELETE com `allowDelete`
// ligado — em todos os outros testes do provisioner real um DELETE derruba o teste.
import { describe, expect, it } from 'vitest';
import {
  buildOperation,
  createAddDeviceProvisioner,
  createMemoryStorageBackend,
  createWizardStorage,
  isOperationComplete,
} from '../../../../src/components/premium-modals/add-device-wizard';
import type { AddDeviceItemInput, AddDeviceWizardContext, OperationRecord, UndoBatchPlan } from '../../../../src/components/premium-modals/add-device-wizard';
import { FAKE, outbackSystems, type Failure, type FakeSystems } from './fakeSystems';

const A = '3F SMG_L501_2';
const B = '3F SMG_L501_3';
const NEW = '3F SMG_L777';

function siblings(ctx: AddDeviceWizardContext, n: number): AddDeviceItemInput[] {
  const asset = ctx.assets.find((a) => a.name === 'SMG_L501')!;
  return Array.from({ length: n }, (_, i) => ({
    itemKey: `sibling-${i + 1}`,
    centralId: FAKE.central,
    asset: { mode: 'existing' as const, tbId: asset.tbId, name: asset.name, gcdrId: asset.gcdrId },
    label: `LOJA OUTBACK ${i + 2}`,
    identifier: 'L501',
    identifierOrigin: 'devices' as const,
    namePrefix: ctx.namePrefix,
    namePrefixOrigin: 'gcdr' as const,
  }));
}
const newItem = (): AddDeviceItemInput => ({
  itemKey: 'new-1',
  centralId: FAKE.central,
  asset: { mode: 'new', name: 'SMG_L777' },
  label: 'LOJA L777',
  identifier: 'L777',
  identifierOrigin: 'new',
  namePrefix: 'SMG',
  namePrefixOrigin: 'gcdr',
});

let seq = 0;
async function recorded(kind: 'siblings' | 'new-asset' = 'siblings', sys: FakeSystems = outbackSystems()) {
  const backend = createMemoryStorageBackend();
  const storage = () => createWizardStorage({ backend, userId: 'fake-tb-user-1' });
  const prov = () => createAddDeviceProvisioner({ http: sys.http, host: () => sys.host, sleep: async () => undefined, newId: () => `fake-ing-uuid-${++seq}` });
  const p = prov();
  const ctx = await p.context();
  const plan = await p.plan(kind === 'siblings' ? siblings(ctx, 2) : [newItem()], 'fake-draft-1');
  expect(plan.ok).toBe(true);
  const accepted = buildOperation(plan, 'fake-batch-1', '2026-01-01T00:00:00.000Z');
  storage().saveOperation(accepted);
  const applied = await prov().apply(accepted, () => undefined, (o) => storage().saveOperation(o));
  expect(applied.outcome).toBe('done');
  const saved = () => storage().getOperation('fake-batch-1')!;
  const accept = (plan2: UndoBatchPlan) => ({ plan: plan2, acceptedAt: '2026-01-02T00:00:00.000Z', acceptedBy: 'operador@exemplo.invalid' });
  return {
    sys,
    prov,
    saved,
    op: saved(),
    accept,
    planUndo: (op: OperationRecord = saved()) => prov().planUndo!(op),
    async undo(failures: Failure[] = []) {
      const plan2 = await prov().planUndo!(saved());
      sys.allowDelete = true;
      sys.failures.push(...failures);
      const result = await prov().undo!(saved(), accept(plan2), () => undefined, (o) => storage().saveOperation(o));
      return { plan: plan2, result };
    },
    resume: () => prov().undo!(saved(), null, () => undefined, (o) => storage().saveOperation(o)),
    persist: (o: OperationRecord) => storage().saveOperation(o),
  };
}

function where(sys: FakeSystems, name: string) {
  const w = sys.world;
  return {
    gcdr: w.gcdr.devices.some((d) => d.name === name),
    ingestion: w.ingestion.devices.some((d) => d.name === name && !d.isDeleted),
    tb: w.tb.devices.some((d) => d.name === name),
    central: w.centrals[0].slaves.some((s) => s.name === name),
  };
}
const EVERYWHERE = { gcdr: true, ingestion: true, tb: true, central: true };
const NOWHERE = { gcdr: false, ingestion: false, tb: false, central: false };
const flush = async () => {
  for (let i = 0; i < 60; i++) await new Promise((r) => setTimeout(r, 0));
};
const calls = (sys: FakeSystems, from: number) => sys.log.slice(from).map((l) => `${l.sys} ${l.method} ${l.path.split('?')[0].replace(/fake-[a-z-]+-\d+/g, ':id')}`);

describe('provisioner REAL — plano de desfazer', () => {
  it('dry run só emite GET (e nenhum DELETE): o roteador falso recusaria qualquer outro método', async () => {
    const r = await recorded();
    const from = r.sys.log.length;
    const plan = await r.planUndo();
    expect(r.sys.mutations(from)).toEqual([]);
    expect(r.sys.log.slice(from).every((l) => l.method === 'GET')).toBe(true);
    expect(plan.ok).toBe(true);
    expect(plan.items.map((i) => [i.name, i.action])).toEqual([[A, 'remove'], [B, 'remove']]);
    expect(plan.centrals).toEqual([{ id: FAKE.central, name: 'Central SMG', online: true, mqtt: 'enable', slavesToRemove: 2 }]);
    // posse conferida pelo ID de cada recurso — nunca por nome
    const paths = r.sys.log.slice(from).map((l) => l.path);
    expect(paths.some((p) => /^\/api\/device\/fake-tb-dev-/.test(p))).toBe(true);
    expect(paths.some((p) => /^\/devices\/fake-gcdr-dev-/.test(p))).toBe(true);
    expect(paths.some((p) => /^\/devices\/fake-ing-uuid-/.test(p))).toBe(true);
    expect(paths.some((p) => /deviceName=|search=/.test(p))).toBe(false);
  });

  it('customer do dashboard diferente do da operação ⇒ bloqueado sem tocar em nada', async () => {
    const r = await recorded();
    r.sys.host.customerTB_ID = 'fake-outro-customer';
    const from = r.sys.log.length;
    const plan = await r.planUndo();
    expect(plan.ok).toBe(false);
    expect(plan.blockers[0]).toMatch(/outro shopping/);
    expect(r.sys.log.length).toBe(from);
  });
});

describe('provisioner REAL — desfazer', () => {
  it('central primeiro (conferida), depois TB → Ingestion → GCDR; só os devices do lote saem', async () => {
    const r = await recorded();
    const from = r.sys.log.length;
    const { result } = await r.undo();
    expect(result.outcome).toBe('undone');
    expect(where(r.sys, A)).toEqual(NOWHERE);
    expect(where(r.sys, B)).toEqual(NOWHERE);
    expect(where(r.sys, '3F SMG_L501')).toEqual(EVERYWHERE);
    expect(where(r.sys, '3F SMG_L400')).toEqual(EVERYWHERE);
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');
    expect(isOperationComplete(r.saved())).toBe(true);

    const muts = r.sys.mutations(from);
    // o pedido à central: só `remove` por slave_id, nenhum device novo
    const provision = muts.find((l) => l.path === '/api/provision')!;
    expect(provision.body).toEqual({ devices: [], remove: [{ slave_id: 323 }, { slave_id: 324 }], rename: [] });
    expect(muts.map((l) => `${l.sys} ${l.method} ${l.path.replace(/fake-[a-z-]+-\d+/g, ':id')}`)).toEqual([
      'central POST /api/setMqttSyncStatus',
      'central POST /api/provision',
      'tb DELETE /api/device/:id',
      'ingestion DELETE /devices/:id',
      'gcdr DELETE /devices/:id',
      'tb DELETE /api/device/:id',
      'ingestion DELETE /devices/:id',
      'gcdr DELETE /devices/:id',
      'central POST /api/setMqttSyncStatus',
    ]);
    // conferência: /api/state é lido DEPOIS do provision e ANTES do primeiro DELETE
    const all = calls(r.sys, from);
    const iProv = all.indexOf('central POST /api/provision');
    const iDel = all.findIndex((c) => / DELETE /.test(c));
    expect(all.slice(iProv + 1, iDel)).toContain('central GET /api/state');
    // nenhum asset é apagado (o asset já existia antes do lote)
    expect(all.some((c) => /DELETE \/(api\/asset|assets)\//.test(c))).toBe(false);
  });

  it('central com hardwareId ≠ id ⇒ a remoção vai para o host do hardware', async () => {
    const sys = outbackSystems();
    sys.world.centrals[0].hardwareId = FAKE.hardware;
    const r = await recorded('siblings', sys);
    const from = sys.log.length;
    const { result } = await r.undo();
    expect(result.outcome).toBe('undone');
    expect(Array.from(new Set(sys.log.slice(from).filter((l) => l.sys === 'central').map((l) => l.centralId)))).toEqual([FAKE.hardware]);
    expect(where(sys, A)).toEqual(NOWHERE);
  });

  it('a central não removeu o slave ⇒ nenhum DELETE em nenhum sistema', async () => {
    const r = await recorded();
    r.sys.world.centrals[0].ignoresRemove = true;
    const from = r.sys.log.length;
    const { result } = await r.undo();
    expect(result.outcome).toBe('partial');
    expect(r.sys.log.slice(from).some((l) => l.method === 'DELETE')).toBe(false);
    expect(where(r.sys, A)).toEqual(EVERYWHERE);
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');
  });

  it('posse: marcador alterado no ThingsBoard ou telemetria presente ⇒ o item fica inteiro como está', async () => {
    const r = await recorded();
    r.sys.world.tb.devices.find((d) => d.name === A)!.additionalInfo.provisioningItemKey = 'outro-item';
    r.sys.world.tb.devices.find((d) => d.name === B)!.telemetryKeys = ['consumption'];
    const plan = await r.planUndo();
    expect(plan.items.map((i) => i.action)).toEqual(['refuse', 'refuse']);
    expect(plan.items[0].reason).toMatch(/ThingsBoard: não tem \(mais\) o marcador/);
    expect(plan.items[1].reason).toMatch(/já recebeu telemetria/);
    expect(plan.ok).toBe(false);
    // plano não aceitável ⇒ `undo` não remove nada
    r.sys.allowDelete = true;
    const from = r.sys.log.length;
    const res = await r.prov().undo!(r.saved(), r.accept(plan), () => undefined, r.persist);
    expect(res.outcome).toBe('blocked');
    expect(r.sys.mutations(from)).toEqual([]);
    expect(where(r.sys, A)).toEqual(EVERYWHERE);
    expect(where(r.sys, B)).toEqual(EVERYWHERE);
  });

  it('posse: device do GCDR movido para outro slave, ou do Ingestion com outro gateway ⇒ recusado', async () => {
    const r = await recorded();
    r.sys.world.gcdr.devices.find((d) => d.name === A)!.slaveId = 400;
    r.sys.world.ingestion.devices.find((d) => d.name === B)!.gatewayId = FAKE.centralEntrada;
    const { plan, result } = await r.undo();
    expect(plan.items[0].reason).toMatch(/GCDR: a central\/slave foi alterada/);
    expect(plan.items[1].reason).toMatch(/Ingestion: o par central\/slave foi alterado/);
    expect(result.outcome).toBe('blocked');
    expect(where(r.sys, A)).toEqual(EVERYWHERE);
  });

  it('slave reatribuído na central ⇒ só aquele item é recusado', async () => {
    const r = await recorded();
    r.sys.world.centrals[0].slaves.find((s) => s.name === A)!.addr_low = 99;
    const { result } = await r.undo();
    expect(result.outcome).toBe('undone-with-refusals');
    expect(where(r.sys, A)).toEqual(EVERYWHERE);
    expect(where(r.sys, B)).toEqual(NOWHERE);
  });

  it('resposta perdida após o DELETE ⇒ a releitura (404) confirma; resposta perdida sem apagar ⇒ para e a retomada conclui', async () => {
    const r = await recorded();
    const { result } = await r.undo([
      { sys: 'tb', method: 'DELETE', path: '/api/device/', mode: 'lost-after' },
      { sys: 'central', method: 'POST', path: '/api/provision', mode: 'lost-after' },
      { sys: 'gcdr', method: 'DELETE', path: '/devices/', mode: 'lost-before', skip: 1 },
    ]);
    expect(result.outcome).toBe('partial');
    expect(where(r.sys, A)).toEqual(NOWHERE);
    expect(where(r.sys, B)).toEqual({ gcdr: true, ingestion: false, tb: false, central: false });
    expect(r.saved().undo!.items['sibling-2'].gcdr.state).toBe('pending');
    const from = r.sys.log.length;
    const done = await r.resume();
    expect(done.outcome).toBe('undone');
    expect(where(r.sys, B)).toEqual(NOWHERE);
    // a retomada só refaz o que faltava
    expect(r.sys.mutations(from).map((l) => `${l.sys} ${l.method}`)).toEqual(['gcdr DELETE']);
  });

  it('aba fechada durante o DELETE do ThingsBoard ⇒ a retomada confere pelo id (404) e termina o resto', async () => {
    const r = await recorded();
    const plan = await r.planUndo();
    r.sys.allowDelete = true;
    r.sys.failures.push({ sys: 'tb', method: 'DELETE', path: '/api/device/', mode: 'hang-after' });
    void r.prov().undo!(r.saved(), r.accept(plan), () => undefined, r.persist); // a aba "morre" esperando a resposta
    await flush();
    const mid = r.saved();
    expect(mid.undo!.items['sibling-1'].tb.state).toBe('removing');
    expect(mid.undo!.items['sibling-1'].central.state).toBe('removed');
    expect(mid.centrals[FAKE.central].mqtt).toMatchObject({ restoreRequired: true, pausedByUs: true });
    expect(r.sys.world.centrals[0].mqtt).toBe('disable');
    expect(where(r.sys, A)).toEqual({ gcdr: true, ingestion: true, tb: false, central: false });

    const from = r.sys.log.length;
    const done = await r.resume();
    expect(done.outcome).toBe('undone');
    expect(where(r.sys, A)).toEqual(NOWHERE);
    expect(where(r.sys, B)).toEqual(NOWHERE);
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');
    expect(r.saved().undo!.items['sibling-1'].tb.state).toBe('removed');
    const muts = r.sys.mutations(from);
    expect(muts.filter((l) => l.sys === 'tb' && l.method === 'DELETE')).toHaveLength(1);
    expect(muts.some((l) => l.path === '/api/provision')).toBe(false);
  });

  it('recurso que já não existe (404) conta como feito; resposta em formato inesperado NÃO conta', async () => {
    const r = await recorded();
    const g = r.sys.world.gcdr.devices;
    g.splice(g.findIndex((d) => d.name === A), 1);
    const plan = await r.planUndo();
    expect(plan.items[0].systems.gcdr.verdict).toBe('gone');
    expect(plan.ok).toBe(true);

    // 502 na leitura do ThingsBoard ⇒ "não foi possível conferir" ⇒ bloqueia (nunca "já não existe")
    r.sys.failures.push({ sys: 'tb', method: 'GET', path: '/api/device/', mode: 'lost-before', times: 2 });
    const unsure = await r.planUndo();
    expect(unsure.ok).toBe(false);
    expect(unsure.items[0].action).toBe('blocked');

    const { result } = await r.undo();
    expect(result.outcome).toBe('undone');
    expect(where(r.sys, A)).toEqual(NOWHERE);
  });

  it('MQTT pausado por outro processo / central offline ⇒ nada é removido', async () => {
    const r = await recorded();
    r.sys.world.centrals[0].mqtt = 'disable';
    expect((await r.planUndo()).blockers.join(' ')).toMatch(/pausado por outro processo/);
    r.sys.world.centrals[0].mqtt = 'enable';
    const plan = await r.planUndo();
    r.sys.world.centrals[0].online = false;
    r.sys.allowDelete = true;
    const from = r.sys.log.length;
    const res = await r.prov().undo!(r.saved(), r.accept(plan), () => undefined, r.persist);
    expect(res.outcome).toBe('partial');
    expect(r.sys.mutations(from)).toEqual([]);
    expect(where(r.sys, A)).toEqual(EVERYWHERE);
  });

  it('hardware da central trocado no GCDR depois da gravação ⇒ bloqueado', async () => {
    const r = await recorded();
    r.sys.world.centrals[0].hardwareId = FAKE.hardware;
    const plan = await r.planUndo();
    expect(plan.ok).toBe(false);
    expect(plan.blockers[0]).toMatch(/hardware da central .* mudou/);
  });

  it('a gravação não volta depois do aceite do desfazer — e nunca emite DELETE', async () => {
    const r = await recorded();
    await r.undo();
    r.sys.allowDelete = false;
    const from = r.sys.log.length;
    const again = await r.prov().apply(r.saved(), () => undefined, r.persist);
    expect(again.outcome).toBe('blocked');
    expect(r.sys.mutations(from)).toEqual([]);
  });
});

describe('provisioner REAL — assets criados pelo lote', () => {
  const has = (sys: FakeSystems) => ({
    tb: sys.world.tb.assets.some((a) => a.name === 'SMG_L777'),
    gcdr: sys.world.gcdr.assets.some((a) => a.name === 'SMG_L777'),
    ingestion: sys.world.ingestion.assets.some((a) => a.label === 'SMG_L777'),
  });

  it('vazio e com o marcador ⇒ GCDR e depois ThingsBoard; o asset do Ingestion nunca é apagado', async () => {
    const r = await recorded('new-asset');
    expect(has(r.sys)).toEqual({ tb: true, gcdr: true, ingestion: true });
    const from = r.sys.log.length;
    const { plan, result } = await r.undo();
    expect(plan.assets[0]).toMatchObject({ name: 'SMG_L777', action: 'remove-if-empty', systems: { ingestion: { verdict: 'keep' } } });
    expect(result.outcome).toBe('undone');
    expect(where(r.sys, NEW)).toEqual(NOWHERE);
    expect(has(r.sys)).toEqual({ tb: false, gcdr: false, ingestion: true });
    const dels = r.sys.mutations(from).filter((l) => l.method === 'DELETE').map((l) => `${l.sys} ${l.path.replace(/fake-[a-z-]+-\d+/g, ':id')}`);
    expect(dels).toEqual(['tb /api/device/:id', 'ingestion /devices/:id', 'gcdr /devices/:id', 'gcdr /assets/:id', 'tb /api/asset/:id']);
    expect(r.sys.log.slice(from).some((l) => l.sys === 'ingestion' && l.method === 'DELETE' && l.path.startsWith('/assets'))).toBe(false);
  });

  it('outro device entrou no asset depois do lote ⇒ o asset fica nos dois sistemas', async () => {
    const r = await recorded('new-asset');
    const asset = r.sys.world.gcdr.assets.find((a) => a.name === 'SMG_L777')!;
    r.sys.world.gcdr.devices.push({ id: 'fake-gcdr-dev-alheio', name: '3F ALHEIO', customerId: FAKE.gcdrCustomer, assetId: asset.id, centralId: FAKE.central, slaveId: 450, identifier: 'X', metadata: {} });
    const { result } = await r.undo();
    expect(result.outcome).toBe('undone-with-refusals');
    expect(where(r.sys, NEW)).toEqual(NOWHERE);
    expect(has(r.sys)).toEqual({ tb: true, gcdr: true, ingestion: true });
    expect(result.assets[0].summary).toMatch(/GCDR: mantido \(GCDR: o asset não está vazio/);
  });

  it('asset sem o marcador do lote no ThingsBoard ⇒ mantido', async () => {
    const r = await recorded('new-asset');
    delete r.sys.world.tb.assets.find((a) => a.name === 'SMG_L777')!.additionalInfo.provisioningBatchId;
    const { plan, result } = await r.undo();
    expect(plan.assets[0].action).toBe('keep');
    expect(result.outcome).toBe('undone-with-refusals');
    expect(has(r.sys)).toEqual({ tb: true, gcdr: true, ingestion: true });
  });

  it('resposta do "está vazio?" em formato inesperado ⇒ não apaga o asset', async () => {
    const r = await recorded('new-asset');
    const original = r.sys.http.gcdr;
    r.sys.http.gcdr = async (method, path, body) => {
      if (method === 'GET' && /\/children$/.test(path)) return { status: 200, body: { data: { total: 0 } }, bodyParseable: true };
      return original(method, path, body);
    };
    const { result } = await r.undo();
    expect(result.outcome).toBe('partial');
    expect(where(r.sys, NEW)).toEqual(NOWHERE);
    expect(has(r.sys)).toEqual({ tb: true, gcdr: true, ingestion: true });
  });
});
