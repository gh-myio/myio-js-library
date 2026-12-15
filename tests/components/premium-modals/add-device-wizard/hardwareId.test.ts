// RFC-0244 — a central física é endereçada pelo `hardwareId` do GCDR (ou pelo `id`, quando nulo);
// GCDR, Ingestion (gatewayId) e ThingsBoard continuam referenciando o `id` da ENTIDADE central.
// Tudo aqui é falso (ids, nomes); nenhum teste toca a rede.
import { describe, expect, it } from 'vitest';
import {
  buildOperation,
  centralHostIdOf,
  createAddDeviceProvisioner,
  createMemoryStorageBackend,
  createSimulatedAddDeviceProvisioner,
  createSimWorld,
  createWizardStorage,
  hasDistinctHardware,
  ingestionGatewayIdOf,
  normalizeHardwareId,
} from '../../../../src/components/premium-modals/add-device-wizard';
import type { AddDeviceItemInput, AddDeviceWizardContext, OperationRecord } from '../../../../src/components/premium-modals/add-device-wizard';
import { FAKE, outbackSystems, type FakeSystems } from './fakeSystems';
import { CENTRAL_ID, outbackSeed, siblingInputs } from './fixtures';

const HW = FAKE.hardware;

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

function realRig(sys: FakeSystems) {
  const backend = createMemoryStorageBackend();
  const storage = () => createWizardStorage({ backend, userId: 'fake-tb-user-1' });
  let seq = 0;
  const prov = () => createAddDeviceProvisioner({ http: sys.http, host: () => sys.host, sleep: async () => undefined, newId: () => `fake-ing-uuid-${++seq}` });
  return {
    prov,
    storage,
    async planAndApply(n = 2) {
      const p = prov();
      const plan = await p.plan(siblings(await p.context(), n), 'fake-draft-1');
      const op = buildOperation(plan, 'fake-batch-1', '2026-01-01T00:00:00.000Z');
      storage().saveOperation(op);
      const result = await prov().apply(op, () => undefined, (o) => storage().saveOperation(o));
      return { plan, op, result };
    },
  };
}

const centralHosts = (sys: FakeSystems) => Array.from(new Set(sys.log.filter((l) => l.sys === 'central').map((l) => l.centralId)));

describe('ids da central — funções puras', () => {
  it('host = hardwareId, ou o id quando hardwareId é nulo/vazio/inválido', () => {
    expect(centralHostIdOf({ id: FAKE.central, hardwareId: HW })).toBe(HW);
    expect(centralHostIdOf({ id: FAKE.central, hardwareId: null })).toBe(FAKE.central);
    expect(centralHostIdOf({ id: FAKE.central })).toBe(FAKE.central);
    expect(centralHostIdOf({ id: FAKE.central, hardwareId: '' })).toBe(FAKE.central);
    expect(centralHostIdOf({ id: FAKE.central, hardwareId: 'não-é-uuid' })).toBe(FAKE.central);
    expect(normalizeHardwareId(` ${HW} `)).toBe(HW);
    expect(hasDistinctHardware({ id: FAKE.central, hardwareId: HW })).toBe(true);
    expect(hasDistinctHardware({ id: FAKE.central, hardwareId: FAKE.central })).toBe(false);
    expect(hasDistinctHardware({ id: FAKE.central, hardwareId: null })).toBe(false);
  });

  it('gatewayId do Ingestion é SEMPRE o id da entidade, nunca o hardwareId', () => {
    expect(ingestionGatewayIdOf({ id: FAKE.central, hardwareId: HW })).toBe(FAKE.central);
    expect(ingestionGatewayIdOf({ id: FAKE.central, hardwareId: null })).toBe(FAKE.central);
  });
});

describe('provisioner REAL — hardwareId', () => {
  it('hardwareId nulo ⇒ todas as chamadas à central usam o id', async () => {
    const sys = outbackSystems();
    const r = realRig(sys);
    const { result, plan } = await r.planAndApply();
    expect(result.outcome).toBe('done');
    expect(centralHosts(sys)).toEqual([FAKE.central]);
    expect(plan.centrals[0].hardwareId).toBeNull();
    expect((await r.prov().context()).centrals[0].hardwareId).toBeNull();
  });

  it('hardwareId ≠ id ⇒ a central é chamada pelo hardwareId; GCDR, Ingestion e TB guardam o id', async () => {
    const sys = outbackSystems();
    sys.world.centrals[0].hardwareId = HW;
    const r = realRig(sys);
    const { result, plan, op } = await r.planAndApply();
    expect(result.outcome).toBe('done');

    // toda chamada à central física (state, mqtt, setMqtt, provision) foi para o uuid do hardware
    expect(centralHosts(sys)).toEqual([HW]);
    const centralPaths = new Set(sys.log.filter((l) => l.sys === 'central').map((l) => `${l.method} ${l.path}`));
    expect(centralPaths).toEqual(new Set(['GET /api/state', 'GET /api/mqttSyncStatus', 'POST /api/setMqttSyncStatus', 'POST /api/provision']));
    expect(sys.world.centrals[0].slaves.map((s) => s.name)).toEqual(expect.arrayContaining(['3F SMG_L501_2', '3F SMG_L501_3']));
    expect(sys.world.centrals[0].mqtt).toBe('enable');

    // referências: sempre o id da entidade
    const created = (list: Array<{ name: string }>) => list.filter((d) => /_L501_[23]$/.test(d.name)) as any[];
    expect(created(sys.world.gcdr.devices).map((d) => d.centralId)).toEqual([FAKE.central, FAKE.central]);
    expect(created(sys.world.ingestion.devices).map((d) => d.gatewayId)).toEqual([FAKE.central, FAKE.central]);
    expect(created(sys.world.tb.devices).map((d) => d.attrs.centralId)).toEqual([FAKE.central, FAKE.central]);
    expect(op.plan.map((p) => p.centralId)).toEqual([FAKE.central, FAKE.central]);
    expect(Object.keys(result.op.centrals)).toEqual([FAKE.central]);

    // Ingestion: gateway conferido pelo id; o uuid do hardware nunca aparece em nenhum pedido ao Ingestion nem ao GCDR
    const ing = sys.log.filter((l) => l.sys === 'ingestion');
    expect(ing.some((l) => l.path === `/gateways/${FAKE.central}`)).toBe(true);
    expect(JSON.stringify(ing)).not.toContain(HW);
    expect(JSON.stringify(sys.log.filter((l) => l.sys === 'gcdr' && l.method !== 'GET'))).not.toContain(HW);
    const pairs = ing.filter((l) => l.path === '/devices/lookup').flatMap((l) => l.body.pairs);
    expect(pairs.length).toBeGreaterThan(0);
    expect(pairs.every((p: any) => p.gatewayId === FAKE.central)).toBe(true);

    // o plano e o contexto carregam o hardwareId; a operação o registra
    expect(plan.centrals[0]).toMatchObject({ id: FAKE.central, hardwareId: HW });
    expect((await r.prov().context()).centrals[0]).toMatchObject({ id: FAKE.central, hardwareId: HW });
    expect(result.op.centrals[FAKE.central].hardwareId).toBe(HW);
  });

  it('"Verificar de novo" e a retomada do MQTT sem o GCDR usam o hardware registrado na operação', async () => {
    const sys = outbackSystems();
    sys.world.centrals[0].hardwareId = HW;
    const r = realRig(sys);
    const { result } = await r.planAndApply(1);
    const from = sys.log.length;
    const journal = await r.prov().lookup(result.op, 'sibling-1');
    expect(journal.central.state === 'created' || journal.central.state === 'owned').toBe(true);
    expect(Array.from(new Set(sys.log.slice(from).filter((l) => l.sys === 'central').map((l) => l.centralId)))).toEqual([HW]);
    // a árvore não precisou ser relida: o host veio do registro da operação
    expect(sys.log.slice(from).some((l) => l.sys === 'gcdr' && l.path.includes('/tree'))).toBe(false);

    // registro ANTIGO (sem hardwareId gravado): o host vem da árvore, nunca do id "no chute"
    const legacy: OperationRecord = JSON.parse(JSON.stringify(result.op));
    delete legacy.centrals[FAKE.central].hardwareId;
    const from2 = sys.log.length;
    await r.prov().lookup(legacy, 'sibling-1');
    expect(sys.log.slice(from2).some((l) => l.sys === 'gcdr' && l.path.includes('/tree'))).toBe(true);
    expect(Array.from(new Set(sys.log.slice(from2).filter((l) => l.sys === 'central').map((l) => l.centralId)))).toEqual([HW]);
  });

  it('hardware trocado no GCDR depois do aceite ⇒ bloqueia sem gravar', async () => {
    const sys = outbackSystems();
    const r = realRig(sys);
    const p = r.prov();
    const plan = await p.plan(siblings(await p.context(), 1), 'fake-draft-1');
    const op = buildOperation(plan, 'fake-batch-1', '2026-01-01T00:00:00.000Z');
    expect(op.centrals[FAKE.central].hardwareId).toBeNull();
    sys.world.centrals[0].hardwareId = HW;
    const from = sys.log.length;
    const result = await r.prov().apply(op, () => undefined, () => undefined);
    expect(result.outcome).toBe('blocked');
    expect(result.message).toMatch(/hardware da central/i);
    expect(sys.mutations(from)).toEqual([]);
  });

  it('gateway do Ingestion não registrado (isRegistered = false) ⇒ blocker; sem nome ⇒ aviso; o gateway "perdido" do hardware nunca é consultado', async () => {
    const sys = outbackSystems();
    sys.world.centrals[0].hardwareId = HW;
    sys.world.centrals[0].gatewayRegistered = false;
    const r = realRig(sys);
    const p = r.prov();
    const blocked = await p.plan(siblings(await p.context(), 1), 'fake-draft-1');
    expect(blocked.ok).toBe(false);
    expect(blocked.blockers.map((b) => b.message).join(' ')).toMatch(/não está registrado/);
    expect(blocked.blockers[0].kind).toBe('infrastructure');
    expect(sys.log.some((l) => l.sys === 'ingestion' && l.path === `/gateways/${HW}`)).toBe(false);
    expect(sys.mutations()).toEqual([]);

    sys.world.centrals[0].gatewayRegistered = true;
    sys.world.centrals[0].gatewayName = null;
    const warned = await r.prov().plan(siblings(await r.prov().context(), 1), 'fake-draft-2');
    expect(warned.ok).toBe(true);
    expect(warned.warnings.map((w) => w.message).join(' ')).toMatch(/gateway no Ingestion está sem nome/);
  });
});

describe('provisioner SIMULADO — hardwareId', () => {
  const seed = (hardwareId: string | null) => {
    const s = outbackSeed();
    s.centrals[0].hardwareId = hardwareId;
    return s;
  };
  async function runSim(hardwareId: string | null) {
    const world = createSimWorld(seed(hardwareId));
    const backend = createMemoryStorageBackend();
    const storage = createWizardStorage({ backend, userId: 'fake-tb-user-1' });
    let n = 0;
    const prov = createSimulatedAddDeviceProvisioner({ world, sleep: async () => undefined, newId: () => `fake-uuid-${++n}` });
    const ctx = await prov.context();
    const plan = await prov.plan(siblingInputs(ctx, 2), 'fake-draft-1');
    const op = buildOperation(plan, 'fake-batch-1', '2026-01-01T00:00:00.000Z');
    const result = await prov.apply(op, () => undefined, (o) => storage.saveOperation(o));
    return { world, ctx, plan, result };
  }
  const hosts = (world: ReturnType<typeof createSimWorld>) => Array.from(new Set(world.log.filter((l) => l.op.startsWith('central.')).map((l) => l.host)));

  it('hardwareId nulo ⇒ host = id', async () => {
    const { world, result, ctx } = await runSim(null);
    expect(result.outcome).toBe('done');
    expect(hosts(world)).toEqual([CENTRAL_ID]);
    expect(ctx.centrals[0].hardwareId).toBeNull();
  });

  it('hardwareId ≠ id ⇒ a central é chamada pelo hardwareId; GCDR/Ingestion/TB guardam o id', async () => {
    const { world, result, ctx, plan } = await runSim(HW);
    expect(result.outcome).toBe('done');
    expect(hosts(world)).toEqual([HW]);
    expect(ctx.centrals[0]).toMatchObject({ id: CENTRAL_ID, hardwareId: HW });
    expect(plan.centrals[0]).toMatchObject({ id: CENTRAL_ID, hardwareId: HW });
    expect(result.op.centrals[CENTRAL_ID].hardwareId).toBe(HW);
    const mine = <T extends { name: string }>(list: T[]) => list.filter((d) => /_L501_[23]$/.test(d.name));
    expect(mine(world.gcdr.devices).map((d) => d.centralId)).toEqual([CENTRAL_ID, CENTRAL_ID]);
    expect(mine(world.ingestion.devices).map((d) => d.gatewayId)).toEqual([CENTRAL_ID, CENTRAL_ID]);
    expect(mine(world.tb.devices).map((d) => d.attrs.centralId)).toEqual([CENTRAL_ID, CENTRAL_ID]);
    expect(world.centrals[CENTRAL_ID].slaves.map((s) => s.name)).toEqual(expect.arrayContaining(['3F SMG_L501_2', '3F SMG_L501_3']));
  });
});
