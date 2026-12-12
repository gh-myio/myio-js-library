// RFC-0244 Slice C — provisioner REAL contra sistemas FALSOS (roteador HTTP em memória).
// Nenhum teste toca a rede. As asserções conferem ESTADO (devices por sistema, vínculos, ids,
// marcadores, tabela de slaves e MQTT da central) — a contagem de requisições só aparece para
// provar "zero mutações".
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildOperation,
  centralRoleOf,
  createAddDeviceProvisioner,
  createMemoryStorageBackend,
  createWizardStorage,
  parseCentralState,
  parseMqttStatus,
  WIZARD_GCDR_ASSET_TYPE,
  WIZARD_TB_ASSET_TYPE,
} from '../../../../src/components/premium-modals/add-device-wizard';
import type {
  AddDeviceBatchPlan,
  AddDeviceItemInput,
  AddDeviceWizardContext,
  OperationRecord,
  WizardStepEvent,
  WizardStorageBackend,
} from '../../../../src/components/premium-modals/add-device-wizard';
import { createFakeSystems, FAKE, outbackSystems, type FakeSystems, type Failure } from './fakeSystems';
import { quotaBackend } from './fixtures';

const SIBLINGS = ['3F SMG_L501_2', '3F SMG_L501_3', '3F SMG_L501_4'];
const ALL = ['3F SMG_L400', '3F SMG_L501', ...SIBLINGS];

let idSeq = 0;
function rig(sys: FakeSystems = outbackSystems(), backend: WizardStorageBackend = createMemoryStorageBackend()) {
  const storage = () => createWizardStorage({ backend, userId: 'fake-tb-user-1' });
  return {
    sys,
    backend,
    storage,
    /** Novo provisioner sobre os MESMOS sistemas (simula reabrir a aba) */
    prov: () => createAddDeviceProvisioner({ http: sys.http, host: () => sys.host, sleep: async () => undefined, newId: () => `fake-ing-uuid-${++idSeq}` }),
    accept: (plan: AddDeviceBatchPlan, batchId = 'fake-batch-1'): OperationRecord => {
      const op = buildOperation(plan, batchId, '2026-01-01T00:00:00.000Z');
      storage().saveOperation(op);
      return op;
    },
    saved: (batchId = 'fake-batch-1') => storage().getOperation(batchId)!,
    fail: (...f: Failure[]) => sys.failures.push(...f),
  };
}
type Rig = ReturnType<typeof rig>;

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
    namePrefixOrigin: ctx.namePrefix ? ('gcdr' as const) : null,
  }));
}

function newItem(identifier: string, itemKey: string, extra: Partial<AddDeviceItemInput> = {}): AddDeviceItemInput {
  return {
    itemKey,
    centralId: FAKE.central,
    asset: { mode: 'new', name: `SMG_${identifier}` },
    label: `LOJA ${identifier}`,
    identifier,
    identifierOrigin: 'new',
    namePrefix: 'SMG',
    namePrefixOrigin: 'gcdr',
    ...extra,
  };
}

async function planSiblings(r: Rig, n = 3): Promise<AddDeviceBatchPlan> {
  const p = r.prov();
  return p.plan(siblings(await p.context(), n), 'fake-draft-1');
}

const run = (r: Rig, op: OperationRecord, events: WizardStepEvent[] = []) => {
  const storage = r.storage();
  return r.prov().apply(op, (e) => events.push(e), (o) => storage.saveOperation(o));
};

const names = (sys: FakeSystems) => {
  const sort = (a: string[]) => a.slice().sort();
  return {
    gcdr: sort(sys.world.gcdr.devices.map((d) => d.name)),
    ingestion: sort(sys.world.ingestion.devices.map((d) => d.name)),
    tb: sort(sys.world.tb.devices.map((d) => d.name)),
    central: sort(sys.world.centrals[0].slaves.map((s) => s.name)),
  };
};

/** Cada device existe UMA vez em cada sistema, com os valores CONGELADOS e os marcadores do seu item. */
function expectFrozenState(sys: FakeSystems, op: OperationRecord) {
  const w = sys.world;
  op.plan.forEach((p) => {
    const gcdr = w.gcdr.devices.filter((d) => d.name === p.name);
    const ing = w.ingestion.devices.filter((d) => d.name === p.name);
    const tb = w.tb.devices.filter((d) => d.name === p.name);
    const slaves = w.centrals.find((c) => c.id === p.centralId)!.slaves.filter((s) => s.id === p.slaveId);
    expect([gcdr.length, ing.length, tb.length, slaves.length], p.name).toEqual([1, 1, 1, 1]);
    const tbAsset = w.tb.assets.find((a) => a.name === p.asset.name)!;
    const gcdrAsset = w.gcdr.assets.find((a) => a.name === p.asset.name && a.customerId === FAKE.gcdrCustomer)!;
    const ingAsset = w.ingestion.assets.find((a) => a.label === p.asset.name)!;
    expect(gcdr[0]).toMatchObject({ slaveId: p.slaveId, centralId: p.centralId, identifier: p.identifier, assetId: gcdrAsset.id, customerId: FAKE.gcdrCustomer });
    expect(gcdr[0].metadata).toMatchObject({ provisioningItemKey: p.itemKey, provisioningBatchId: op.batchId, source: 'tb-add-device-wizard', addr_low: p.addrLow, addr_high: p.addrHigh, myioType: '3F_MEDIDOR' });
    expect(ing[0]).toMatchObject({ id: p.ingestionId, gatewayId: p.centralId, slaveId: p.slaveId, customerId: FAKE.ingCustomer, assetId: ingAsset.id });
    expect(tb[0].additionalInfo).toMatchObject({ provisioningItemKey: p.itemKey, provisioningBatchId: op.batchId });
    expect(tb[0].attrs).toMatchObject({
      centralId: p.centralId, slaveId: p.slaveId, addrLow: p.addrLow, addrHigh: p.addrHigh, ingestionId: p.ingestionId,
      gcdrDeviceId: gcdr[0].id, identifier: p.identifier, deviceProfile: '3F_MEDIDOR', provisioningItemKey: p.itemKey, provisioningBatchId: op.batchId,
      ...(p.commercial || {}),
    });
    expect(tb[0]).toMatchObject({ customerId: FAKE.tbCustomer, ownerSet: true, assetId: tbAsset.id });
    expect(slaves[0]).toEqual({ id: p.slaveId, name: p.name, addr_low: p.addrLow, addr_high: p.addrHigh });
  });
}

const flush = async () => {
  for (let i = 0; i < 60; i++) await new Promise((r) => setTimeout(r, 0));
};
const posts = (sys: FakeSystems, from = 0) => sys.mutations(from).map((l) => `${l.sys} ${l.path.replace(/fake-[a-z-]+-\d+/g, ':id')}`);

afterEach(() => {
  idSeq = 0;
});

describe('funções de leitura', () => {
  it('/api/state: só `slaves[]` com id inteiro é aceito', () => {
    expect(parseCentralState({ slaves: [{ id: '7', name: 'A', addr_low: 7, addr_high: 248 }] })).toEqual([{ id: 7, name: 'A', addr_low: 7, addr_high: 248 }]);
    expect(parseCentralState({ slaves: [] })).toEqual([]);
    expect(parseCentralState({ status: 'booting' })).toBeNull();
    expect(parseCentralState({ slaves: [{ name: 'sem id' }] })).toBeNull();
    expect(parseCentralState('<html>')).toBeNull();
  });
  it('mqttSyncStatus: enable/disable com ou sem aspas; o resto é desconhecido', () => {
    expect(parseMqttStatus('enable')).toBe('enable');
    expect(parseMqttStatus('"disable"')).toBe('disable');
    expect(parseMqttStatus('starting')).toBe('unknown');
    expect(parseMqttStatus({ status: 'enable' })).toBe('unknown');
    expect(parseMqttStatus(null)).toBe('unknown');
  });
  it('papel da central: só `metadata.centralRole` entrada | lojas — nunca inferido', () => {
    expect(centralRoleOf({ centralRole: 'lojas' })).toBe('lojas');
    expect(centralRoleOf({ centralRole: 'entrada' })).toBe('entrada');
    expect(centralRoleOf({ centralRole: 'area_comum' })).toBeNull();
    expect(centralRoleOf({})).toBeNull();
    expect(centralRoleOf(undefined)).toBeNull();
  });
});

describe('context()', () => {
  it('prefixo de tree.customer.metadata, papel só do metadata (nome com "ENTRADA" não vira papel), candidatos com origem', async () => {
    const sys = outbackSystems({ secondCentral: true });
    const ctx = await rig(sys).prov().context();
    expect(ctx).toMatchObject({ customerTB_ID: FAKE.tbCustomer, gcdrCustomerId: FAKE.gcdrCustomer, customerName: FAKE.customerName, namePrefix: 'SMG' });
    // nenhuma central de produção tem `centralRole` hoje: as duas chegam sem papel e o operador escolhe
    expect(ctx.centrals.map((c) => [c.name, c.role])).toEqual([['Central SMG', null], ['Central SMG - ENTRADA', null]]);
    expect(ctx.centrals[0]).toMatchObject({ deviceCount: 2, maxSlaveId: 322 });
    expect('addrHighOptions' in ctx.centrals[0]).toBe(false);
    const asset = ctx.assets.find((a) => a.name === 'SMG_L501')!;
    expect(asset.identifierCandidates).toEqual([{ value: 'L501', origin: 'devices', count: 1 }, { value: 'L501', origin: 'assetName' }]);
    expect(asset).toMatchObject({ deviceCount: 1, deviceNames: ['3F SMG_L501'] });
    expect(asset.gcdrId).toBeTruthy();
    expect(sys.mutations()).toEqual([]);
  });

  it('com `metadata.centralRole` gravado, o papel chega; prefixo inválido vira null', async () => {
    const sys = outbackSystems({ secondCentral: true, namePrefix: 'smg lojas' });
    sys.world.centrals[0].metadata = { centralRole: 'lojas' };
    sys.world.centrals[1].metadata = { centralRole: 'entrada' };
    const ctx = await rig(sys).prov().context();
    expect(ctx.centrals.map((c) => c.role)).toEqual(['lojas', 'entrada']);
    expect(ctx.namePrefix).toBeNull();
  });

  it('central offline ao abrir: contexto vem sem maxSlaveId (o dry run é quem bloqueia); GCDR fora ⇒ erro', async () => {
    const sys = outbackSystems();
    sys.world.centrals[0].online = false;
    const ctx = await rig(sys).prov().context();
    expect(ctx.centrals[0].maxSlaveId).toBeUndefined();
    const r = rig();
    r.fail({ sys: 'gcdr', method: 'GET', path: '/tree', mode: 'lost-before' });
    await expect(r.prov().context()).rejects.toThrow(/GCDR/);
  });
});

describe('dry run (plan)', () => {
  it('Outback: _2/_3/_4, identifier L501, slaves 323–325 e endereço CALCULADO do slaveId', async () => {
    const r = rig();
    const plan = await planSiblings(r);
    expect(plan.blockers).toEqual([]);
    expect(plan.ok).toBe(true);
    expect(plan.items.map((i) => i.name)).toEqual(SIBLINGS);
    expect(plan.items.map((i) => [i.slaveId, i.addrLow, i.addrHigh])).toEqual([[323, 70, 249], [324, 71, 249], [325, 72, 249]]);
    expect(plan.items.every((i) => i.identifier === 'L501' && i.deviceProfile === '3F_MEDIDOR' && i.asset.gcdrId && i.asset.ingestionId)).toBe(true);
    expect(plan.centrals).toEqual([{ id: FAKE.central, name: 'Central SMG', online: true, mqtt: 'enable', hardwareId: null }]);
    expect(plan.assetsToCreate).toEqual([]);
    expect(plan).toMatchObject({ customerTB_ID: FAKE.tbCustomer, gcdrCustomerId: FAKE.gcdrCustomer, customerName: FAKE.customerName, namePrefix: 'SMG', namePrefixOrigin: 'gcdr' });
  });

  it('AC-21: nenhuma mutação de negócio — todo pedido não-GET está na allowlist (POST /devices/lookup do Ingestion)', async () => {
    const r = rig();
    const before = r.sys.snapshot();
    const p = r.prov();
    const ctx = await p.context();
    await p.plan([...siblings(ctx, 2), newItem('L777', 'new-1')], 'fake-draft-1');
    const nonGet = r.sys.log.filter((l) => l.method !== 'GET');
    expect(nonGet.length).toBeGreaterThan(0);
    expect(nonGet.every((l) => l.sys === 'ingestion' && l.method === 'POST' && l.path === '/devices/lookup')).toBe(true);
    expect(r.sys.mutations()).toEqual([]);
    expect(r.sys.snapshot()).toBe(before);
  });

  it('AC-22: central offline, /api/state malformado ou MQTT desconhecido ⇒ bloqueio de infraestrutura, zero escritas', async () => {
    for (const patch of [{ online: false }, { malformed: true }, { mqtt: 'garbage' as const }]) {
      const sys = outbackSystems();
      const r = rig(sys);
      const ctx = await r.prov().context();
      Object.assign(sys.world.centrals[0], patch);
      const plan = await r.prov().plan(siblings(ctx, 2), 'd');
      expect(plan.ok).toBe(false);
      expect(plan.items).toEqual([]);
      expect(plan.blockers.some((b) => b.kind === 'infrastructure' && /Central SMG/.test(b.message))).toBe(true);
      expect(sys.mutations()).toEqual([]);
    }
  });

  it('AC-22: com duas centrais no lote, basta UMA fora para bloquear tudo', async () => {
    const sys = outbackSystems({ secondCentral: true });
    const r = rig(sys);
    const ctx = await r.prov().context();
    sys.world.centrals[1].online = false;
    const items = siblings(ctx, 2);
    items[1].centralId = FAKE.centralEntrada;
    const plan = await r.prov().plan(items, 'd');
    expect(plan.ok).toBe(false);
    expect(plan.centrals.map((c) => c.online)).toEqual([true, false]);
    expect(sys.mutations()).toEqual([]);
  });

  it('AC-19: capacidade — max + N além do limite bloqueia, nomeando o primeiro item que não cabe (o último do lote)', async () => {
    const sys = outbackSystems();
    sys.world.centrals[0].slaves.push({ id: 504, name: 'X 504', addr_low: 251, addr_high: 249 });
    const r = rig(sys);
    const plan = await planSiblings(r, 3);
    expect(plan.ok).toBe(false);
    const cap = plan.blockers.filter((b) => b.kind === 'capacity');
    expect(cap).toHaveLength(1);
    expect(cap[0].itemKey).toBe('sibling-3');
    expect(cap[0].message).toMatch(/Dispositivo 3/);
    expect(cap[0].message).toMatch(/504.*506/);
    expect(plan.items).toEqual([]);
    expect(sys.mutations()).toEqual([]);
  });

  it('par calculado em uso na central (slave fora da fórmula / virtual "MQTT Sync") ⇒ pula para o próximo slaveId livre e avisa', async () => {
    const sys = outbackSystems();
    sys.world.centrals[0].slaves.push({ id: 200, name: 'MQTT Sync', addr_low: 71, addr_high: 249 });
    const plan = await planSiblings(rig(sys), 3);
    expect(plan.ok).toBe(true);
    expect(plan.items.map((i) => [i.slaveId, i.addrLow, i.addrHigh])).toEqual([[323, 70, 249], [325, 72, 249], [326, 73, 249]]);
    expect(plan.warnings.some((w) => /slaveId pulado.*324 \(71\/249, em uso por "MQTT Sync"\)/.test(w.message))).toBe(true);
  });

  it('AC-24: com > 1000 devices/assets, a colisão que está DEPOIS do teto da árvore ainda é detectada (lookup específico)', async () => {
    const sys = outbackSystems();
    const w = sys.world;
    for (let i = 0; i < 1001; i++) {
      w.gcdr.devices.push({ id: `fake-filler-dev-${i}`, name: `3F SMG_FILLER_${i}`, customerId: FAKE.gcdrCustomer, assetId: 'fake-filler-asset', centralId: 'fake-other-central', slaveId: 0, identifier: '', metadata: {} });
      w.gcdr.assets.push({ id: `fake-filler-asset-${i}`, name: `SMG_FILLER_${i}`, customerId: FAKE.gcdrCustomer, metadata: {} });
    }
    // depois do teto: `_2` existe no GCDR deste cliente; `_3` existe no tenant do TB em OUTRO cliente
    w.gcdr.devices.push({ id: 'fake-late-gcdr-dev', name: '3F SMG_L501_2', customerId: FAKE.gcdrCustomer, assetId: 'x', centralId: 'fake-other-central', slaveId: 0, identifier: '', metadata: {} });
    w.tb.devices.push({ id: 'fake-foreign-tb-dev', name: '3F SMG_L501_3', label: 'x', customerId: FAKE.otherTbCustomer, ownerSet: true, assetId: null, additionalInfo: {}, attrs: {} });
    // assets: SMG_L900 é de outro cliente no TB; SMG_L901 só existe no GCDR deste cliente, depois do teto
    w.tb.assets.push({ id: 'fake-foreign-tb-asset', name: 'SMG_L900', customerId: FAKE.otherTbCustomer, additionalInfo: {}, attrs: {}, relatedToCustomer: true });
    w.gcdr.assets.push({ id: 'fake-late-gcdr-asset', name: 'SMG_L901', customerId: FAKE.gcdrCustomer, metadata: {} });

    const r = rig(sys);
    const p = r.prov();
    const ctx = await p.context();
    // a árvore (teto 1000) NÃO traz os nomes que colidem
    const treeDevices = w.gcdr.devices.filter((d) => d.customerId === FAKE.gcdrCustomer).slice(0, 1000).map((d) => d.name);
    expect(treeDevices).not.toContain('3F SMG_L501_2');
    expect(w.gcdr.assets.slice(0, 1000).map((a) => a.name)).not.toContain('SMG_L901');

    const plan = await p.plan(siblings(ctx, 2), 'd');
    expect(plan.ok).toBe(true);
    expect(plan.items.map((i) => i.name)).toEqual(['3F SMG_L501_4', '3F SMG_L501_5']);

    const foreign = await p.plan([newItem('L900', 'n1')], 'd');
    expect(foreign.ok).toBe(false);
    expect(foreign.blockers[0].message).toMatch(/SMG_L900 já existe em OUTRO cliente/);
    const late = await p.plan([newItem('L901', 'n2')], 'd');
    expect(late.ok).toBe(false);
    expect(late.blockers[0].message).toMatch(/SMG_L901 já existe no GCDR deste cliente/);
    expect(sys.mutations()).toEqual([]);
  });

  it('nome livre não pôde ser conferido (lookup do TB falhou) ⇒ bloqueio de infraestrutura — nunca "livre" por omissão', async () => {
    const r = rig();
    const ctx = await r.prov().context();
    r.fail({ sys: 'tb', method: 'GET', path: '/api/tenant/devices', mode: 'lost-before' });
    const plan = await r.prov().plan(siblings(ctx, 1), 'd');
    expect(plan.ok).toBe(false);
    expect(plan.blockers.some((b) => b.kind === 'infrastructure' && /Não foi possível conferir se o nome/.test(b.message))).toBe(true);
  });

  it('asset novo: SMG_L501 já existe neste cliente ⇒ "use o asset existente"; par já usado no Ingestion ⇒ bloqueio', async () => {
    const sys = outbackSystems();
    const r = rig(sys);
    const own = await r.prov().plan([newItem('L501', 'n1')], 'd');
    expect(own.blockers[0].message).toMatch(/já existe neste cliente — use o asset existente/);
    sys.world.ingestion.devices.push({ id: 'fake-ing-foreign', name: 'outro', customerId: 'x', assetId: 'x', gatewayId: FAKE.central, slaveId: 323 });
    const pair = await planSiblings(r, 1);
    expect(pair.ok).toBe(false);
    expect(pair.blockers[0].message).toMatch(/par central\/slave 323 já está em uso/);
  });

  it('AC-41 (plan): central ou asset de outro shopping ⇒ bloqueio; sem gcdrCustomerId/ingestionId ⇒ bloqueio', async () => {
    const sys = outbackSystems();
    const r = rig(sys);
    const ctx = await r.prov().context();
    const foreignCentral = siblings(ctx, 1);
    foreignCentral[0].centralId = 'dddddddd-0000-4000-8000-00000000000d';
    expect((await r.prov().plan(foreignCentral, 'd')).blockers[0].message).toMatch(/não pertence a este cliente/);

    sys.world.tb.assets.find((a) => a.name === 'SMG_L501')!.customerId = FAKE.otherTbCustomer;
    const foreignAsset = await r.prov().plan(siblings(ctx, 1), 'd');
    expect(foreignAsset.ok).toBe(false);
    expect(foreignAsset.blockers.some((b) => /o asset escolhido não pertence a este cliente/.test(b.message))).toBe(true);

    sys.host.ingestionCustomerId = '';
    expect((await r.prov().plan(siblings(ctx, 1), 'd')).blockers.some((b) => /sem ingestionId/.test(b.message))).toBe(true);
    sys.host.gcdrCustomerId = '';
    expect((await r.prov().plan(siblings(ctx, 1), 'd')).blockers[0].message).toMatch(/sem gcdrCustomerId/);
    expect(sys.mutations()).toEqual([]);
  });

  it('asset existente com homônimo no GCDR SEM vínculo confirmado ⇒ bloqueio (nome sozinho não é identidade)', async () => {
    const sys = createFakeSystems();
    sys.addExisting('SMG_L300', [], { linked: false });
    const r = rig(sys);
    const ctx = await r.prov().context();
    const asset = ctx.assets.find((a) => a.name === 'SMG_L300')!;
    expect(asset.gcdrId).toBeUndefined();
    const plan = await r.prov().plan([{ ...newItem('L300', 'k1'), asset: { mode: 'existing', tbId: asset.tbId, name: asset.name }, identifierOrigin: 'assetName' }], 'd');
    expect(plan.ok).toBe(false);
    expect(plan.blockers[0].message).toMatch(/existe no GCDR sem vínculo confirmado/);
  });
});

describe('apply — sucesso', () => {
  it('AC-30: cada device existe em GCDR, Ingestion, TB e central com o mesmo nome, par e endereço congelados, e com os marcadores', async () => {
    const r = rig();
    const p = r.prov();
    const ctx = await p.context();
    const items = siblings(ctx, 3);
    items[0].commercial = { abl: '120,5', contract: 'CT-001', segment: 'Alimentação', activity: 'Restaurante' };
    const op = r.accept(await p.plan(items, 'd'));
    const events: WizardStepEvent[] = [];
    const result = await run(r, op, events);
    expect(result.outcome).toBe('done');
    expect(result.devices.map((d) => d.name)).toEqual(SIBLINGS);
    expect(result.devices.every((d) => d.tbId && d.gcdrDeviceId && d.ingestionId && d.deviceProfile === '3F_MEDIDOR' && d.centralId === FAKE.central)).toBe(true);
    expect(result.pending).toEqual([]);
    expect(names(r.sys)).toEqual({ gcdr: ALL, ingestion: ALL, tb: ALL, central: ALL });
    expectFrozenState(r.sys, result.op);
    // device criado com o profile 3F_MEDIDOR e o marcador no próprio POST
    const created = r.sys.log.filter((l) => l.sys === 'tb' && l.method === 'POST' && l.path === '/api/device');
    expect(created).toHaveLength(3);
    expect(created[0].body).toMatchObject({ name: SIBLINGS[0], deviceProfileId: { id: 'fake-profile-3f' }, additionalInfo: { provisioningItemKey: 'sibling-1', provisioningBatchId: 'fake-batch-1' } });
    // a central recebe UM POST com os três slaves; o ambiente é o nome do asset
    const provision = r.sys.log.filter((l) => l.path === '/api/provision');
    expect(provision).toHaveLength(1);
    expect(provision[0].body.devices).toEqual(
      result.op.plan.map((x) => ({ name: x.name, type: 'three_phase_sensor', addr_low: x.addrLow, addr_high: x.addrHigh, hierarchyPath: [FAKE.customerName, 'SMG_L501'], slave_id: x.slaveId, channels: [] }))
    );
    expect(provision[0].body).toMatchObject({ remove: [], rename: [] });
    // MQTT: pausado por nós e retomado
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');
    expect(result.op.centrals[FAKE.central].mqtt).toMatchObject({ initial: 'enable', pausedByUs: false, restoreRequired: false });
    expect(result.op.centrals[FAKE.central].mqtt.restoredAt).toBeTruthy();
    expect(r.saved()).toEqual(result.op);
  });

  it('ordem: pausa do MQTT → GCDR → Ingestion → TB (por item) → central → retomada do MQTT; nenhum DELETE/PUT', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    const mark = r.sys.log.length;
    await run(r, op);
    expect(posts(r.sys, mark)).toEqual([
      'central /api/setMqttSyncStatus',
      'gcdr /devices',
      'ingestion /devices',
      'tb /api/device',
      'tb /api/relation',
      'tb /api/plugins/telemetry/DEVICE/:id/attributes/SERVER_SCOPE',
      'central /api/provision',
      'central /api/setMqttSyncStatus',
    ]);
    expect(r.sys.log.every((l) => l.method === 'GET' || l.method === 'POST')).toBe(true);
  });

  it('TB que não atribui o customer no POST: a etapa "dono" é executada', async () => {
    const r = rig();
    r.sys.world.tbCreatesWithoutOwner = true;
    const op = r.accept(await planSiblings(r, 1));
    const result = await run(r, op);
    expect(result.outcome).toBe('done');
    expect(r.sys.log.some((l) => /\/api\/owner\/CUSTOMER\//.test(l.path))).toBe(true);
    expectFrozenState(r.sys, result.op);
  });

  it('AC-40: todo evento de item leva batchId, attempt, itemKey, centralId e resourceState; o resultado anuncia só os itens novos', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 2));
    const events: WizardStepEvent[] = [];
    const result = await run(r, op, events);
    expect(events.every((e) => e.batchId === 'fake-batch-1' && e.attempt === 1)).toBe(true);
    const itemEvents = events.filter((e) => ['gcdr', 'ingestion', 'tb', 'central'].includes(e.system) && e.status !== 'running');
    expect(itemEvents).toHaveLength(8);
    expect(itemEvents.every((e) => e.itemKey && e.centralId === FAKE.central && (e.resourceState === 'created' || e.resourceState === 'owned'))).toBe(true);
    expect(events.filter((e) => e.system === 'mqtt' && e.status === 'ok').map((e) => e.mqtt)).toEqual([
      { initial: 'enable', pausedByUs: true },
      { initial: 'enable', pausedByUs: false, restored: true },
    ]);
    expect(result.op.announced).toEqual(['sibling-1', 'sibling-2']);
    // repetir a operação concluída: nada é reanunciado, nada é escrito
    const mark = r.sys.log.length;
    const again = await run(r, r.saved());
    expect(again.outcome).toBe('done');
    expect(again.devices).toEqual([]);
    expect(again.attempt).toBe(2);
    expect(r.sys.mutations(mark)).toEqual([]);
  });
});

describe('apply — assets (Step 0)', () => {
  it('AC-31: asset novo criado UMA vez por lote, em TB → GCDR → Ingestion → relação → vínculo (só com o id do GCDR confirmado)', async () => {
    const r = rig();
    const plan = await r.prov().plan([newItem('L777', 'new-1'), newItem('L777', 'new-2', { sharedNewAssetConfirmed: true })], 'd');
    expect(plan.ok).toBe(true);
    expect(plan.assetsToCreate).toEqual([{ name: 'SMG_L777', systems: ['tb', 'gcdr', 'ingestion'] }]);
    expect(plan.items.map((i) => i.name)).toEqual(['3F SMG_L777', '3F SMG_L777_2']);
    const op = r.accept(plan);
    const mark = r.sys.log.length;
    const result = await run(r, op);
    expect(result.outcome).toBe('done');
    const w = r.sys.world;
    const tbAsset = w.tb.assets.filter((a) => a.name === 'SMG_L777');
    const gAsset = w.gcdr.assets.filter((a) => a.name === 'SMG_L777');
    const iAsset = w.ingestion.assets.filter((a) => a.label === 'SMG_L777');
    expect([tbAsset.length, gAsset.length, iAsset.length]).toEqual([1, 1, 1]);
    expect(tbAsset[0]).toMatchObject({ customerId: FAKE.tbCustomer, type: WIZARD_TB_ASSET_TYPE, relatedToCustomer: true, additionalInfo: { provisioningBatchId: 'fake-batch-1' } });
    expect(gAsset[0]).toMatchObject({ customerId: FAKE.gcdrCustomer, type: WIZARD_GCDR_ASSET_TYPE, metadata: { tbId: tbAsset[0].id, provisioningBatchId: 'fake-batch-1' } });
    // o vínculo aponta para o id que o GCDR devolveu
    expect(tbAsset[0].attrs).toEqual({ gcdrAssetId: gAsset[0].id, gcdrCustomerId: FAKE.gcdrCustomer });
    expect(posts(r.sys, mark).slice(0, 7)).toEqual([
      'central /api/setMqttSyncStatus',
      'tb /api/asset',
      'gcdr /assets',
      'ingestion /assets',
      'tb /api/relation',
      'tb /api/plugins/telemetry/ASSET/:id/attributes/SERVER_SCOPE',
      'gcdr /devices',
    ]);
    expect(result.op.assets.SMG_L777).toMatchObject({ tb: { state: 'created' }, gcdr: { state: 'created' }, ingestion: { state: 'created' }, relation: 'done', link: 'done' });
    expectFrozenState(r.sys, result.op);
  });

  it('Q-11: o tipo do asset vem de UMA opção por sistema', async () => {
    const sys = outbackSystems();
    const backend = createMemoryStorageBackend();
    const storage = createWizardStorage({ backend, userId: 'u' });
    const p = createAddDeviceProvisioner({ http: sys.http, host: () => sys.host, sleep: async () => undefined, gcdrAssetType: 'STORE', tbAssetType: 'LOJA' });
    const op = buildOperation(await p.plan([newItem('L778', 'new-1')], 'd'), 'fake-batch-2', '2026-01-01T00:00:00.000Z');
    await p.apply(op, () => undefined, (o) => storage.saveOperation(o));
    expect(sys.world.tb.assets.find((a) => a.name === 'SMG_L778')?.type).toBe('LOJA');
    expect(sys.world.gcdr.assets.find((a) => a.name === 'SMG_L778')?.type).toBe('STORE');
  });

  it('AC-31: asset que só existe no TB é completado no GCDR e no Ingestion (o asset do TB não é recriado)', async () => {
    const sys = createFakeSystems();
    sys.addExisting('SMG_L300', [], { systems: ['tb'] });
    const r = rig(sys);
    const ctx = await r.prov().context();
    const asset = ctx.assets.find((a) => a.name === 'SMG_L300')!;
    const plan = await r.prov().plan([{ ...newItem('L300', 'k1'), asset: { mode: 'existing', tbId: asset.tbId, name: asset.name }, identifierOrigin: 'assetName' }], 'd');
    expect(plan.ok).toBe(true);
    expect(plan.assetsToCreate).toEqual([{ name: 'SMG_L300', systems: ['gcdr', 'ingestion'] }]);
    const result = await run(r, r.accept(plan));
    expect(result.outcome).toBe('done');
    expect(sys.world.tb.assets.filter((a) => a.name === 'SMG_L300')).toHaveLength(1);
    expect(sys.log.some((l) => l.sys === 'tb' && l.method === 'POST' && l.path === '/api/asset')).toBe(false);
    const g = sys.world.gcdr.assets.find((a) => a.name === 'SMG_L300')!;
    expect(g.metadata.tbId).toBe(asset.tbId);
    expect(sys.world.tb.assets[0].attrs).toMatchObject({ gcdrAssetId: g.id });
    expect(result.op.assets.SMG_L300).toMatchObject({ tb: { state: 'owned', id: asset.tbId }, gcdr: { state: 'created' }, ingestion: { state: 'created' } });
    expectFrozenState(sys, result.op);
  });

  it('AC-31: falha ao gravar o vínculo ⇒ `link-pending`; os devices seguem com o id confirmado; a retomada tenta de novo', async () => {
    const r = rig();
    const op = r.accept(await r.prov().plan([newItem('L779', 'new-1')], 'd'));
    r.fail({ sys: 'tb', method: 'POST', path: /telemetry\/ASSET\/.*SERVER_SCOPE/, mode: 'lost-before' });
    const events: WizardStepEvent[] = [];
    const first = await run(r, op, events);
    expect(first.op.assets.SMG_L779.link).toBe('link-pending');
    expect(first.outcome).toBe('done'); // o device foi criado com o id do GCDR confirmado
    expect(events.some((e) => e.system === 'asset' && /vínculo gcdrAssetId pendente/.test(e.message || ''))).toBe(true);
    expect(r.sys.world.tb.assets.find((a) => a.name === 'SMG_L779')!.attrs).toEqual({});
    expectFrozenState(r.sys, first.op);
    // retomada: só o vínculo é escrito
    const mark = r.sys.log.length;
    const second = await run(r, r.saved());
    expect(second.op.assets.SMG_L779.link).toBe('done');
    expect(posts(r.sys, mark)).toEqual(['tb /api/plugins/telemetry/ASSET/:id/attributes/SERVER_SCOPE']);
    expect(r.sys.world.tb.assets.find((a) => a.name === 'SMG_L779')!.attrs).toMatchObject({ gcdrAssetId: second.op.assets.SMG_L779.gcdr.id });
  });

  it('asset do GCDR com resposta perdida após gravar ⇒ encontrado por metadata.tbId (owned), sem duplicar; falha confirmada ⇒ nenhum device', async () => {
    const r = rig();
    const op = r.accept(await r.prov().plan([newItem('L780', 'new-1')], 'd'));
    r.fail({ sys: 'gcdr', method: 'POST', path: '/assets', mode: 'lost-after' });
    const result = await run(r, op);
    expect(result.outcome).toBe('done');
    expect(result.op.assets.SMG_L780.gcdr.state).toBe('owned');
    expect(r.sys.world.gcdr.assets.filter((a) => a.name === 'SMG_L780')).toHaveLength(1);

    const r2 = rig();
    const op2 = r2.accept(await r2.prov().plan([newItem('L781', 'new-1')], 'd'));
    r2.fail({ sys: 'gcdr', method: 'POST', path: '/assets', mode: 'reject' });
    const failed = await run(r2, op2);
    expect(failed.outcome).toBe('partial');
    expect(failed.op.items['new-1'].status).toBe('planned');
    expect(names(r2.sys).gcdr).toEqual(['3F SMG_L400', '3F SMG_L501']);
    // o asset do TB criado fica (o piloto nunca remove) e o vínculo NÃO foi escrito sem o id do GCDR
    const tbAsset = r2.sys.world.tb.assets.find((a) => a.name === 'SMG_L781')!;
    expect(tbAsset.attrs).toEqual({});
    expect(r2.sys.world.centrals[0].mqtt).toBe('enable');
  });
});

describe('apply — falhas, classificação de transporte e retomada', () => {
  it('AC-32: falha confirmada do TB no item 3 de 5 — 1–2 concluídos (a central recebe os dois), 3 em andamento, 4–5 planejados', async () => {
    const r = rig();
    const plan = await planSiblings(r, 5);
    const op = r.accept(plan);
    r.fail({ sys: 'tb', method: 'POST', path: '/api/device', mode: 'reject', bodyIncludes: 'sibling-3' });
    const result = await run(r, op);
    expect(result.outcome).toBe('partial');
    expect(plan.items.map((p) => result.op.items[p.itemKey].status)).toEqual(['done', 'done', 'in-progress', 'planned', 'planned']);
    expect(result.devices.map((d) => d.itemKey)).toEqual(['sibling-1', 'sibling-2']);
    const j3 = result.op.items['sibling-3'];
    expect([j3.gcdr.state, j3.ingestion.state, j3.tb.state, j3.central.state]).toEqual(['created', 'created', 'absent', 'absent']);
    expect(j3.gcdr.id && j3.ingestion.id).toBeTruthy();
    expect(names(r.sys).central).toEqual(['3F SMG_L400', '3F SMG_L501', SIBLINGS[0], SIBLINGS[1]]);
    // nada apagado: os recursos do item 3 continuam no GCDR e no Ingestion
    expect(names(r.sys).gcdr).toContain(plan.items[2].name);
    expect(names(r.sys).ingestion).toContain(plan.items[2].name);
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');
    // "Tentar de novo": o item 3 continua de onde o diário parou, com os mesmos valores congelados
    const retry = await run(r, r.saved());
    expect(retry.outcome).toBe('done');
    expect(retry.devices.map((d) => d.itemKey)).toEqual(['sibling-3', 'sibling-4', 'sibling-5']);
    expect(JSON.stringify(retry.op.plan)).toBe(JSON.stringify(op.plan));
    expectFrozenState(r.sys, retry.op);
  });

  it('AC-33: central falha após 2 retentativas ⇒ "Parcial — central pendente"; "Tentar de novo" reenvia só os slaves ausentes', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 2));
    r.fail({ sys: 'central', method: 'POST', path: '/api/provision', mode: 'lost-before', times: 3 });
    const first = await run(r, op);
    expect(first.outcome).toBe('partial');
    expect(first.message).toMatch(/Parcial — central pendente/);
    expect(first.op.centrals[FAKE.central].provision).toEqual({ attempts: 3, state: 'absent' });
    expect(names(r.sys).tb).toEqual(ALL.slice(0, 4));
    expect(names(r.sys).central).toEqual(['3F SMG_L400', '3F SMG_L501']);
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');

    const mark = r.sys.log.length;
    const retry = await run(r, r.saved());
    expect(retry.outcome).toBe('done');
    // nada é recriado em GCDR, Ingestion ou TB
    expect(posts(r.sys, mark)).toEqual(['central /api/setMqttSyncStatus', 'central /api/provision', 'central /api/setMqttSyncStatus']);
    expectFrozenState(r.sys, retry.op);
  });

  it('AC-33: a central aceita só parte do POST e responde erro ⇒ a retentativa envia só o slave ausente', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 3));
    r.fail({ sys: 'central', method: 'POST', path: '/api/provision', mode: 'partial' });
    const result = await run(r, op);
    expect(result.outcome).toBe('done');
    const provision = r.sys.log.filter((l) => l.path === '/api/provision');
    expect(provision.map((l) => l.body.devices.map((d: any) => d.slave_id))).toEqual([[323, 324, 325], [324, 325]]);
    expectFrozenState(r.sys, result.op);
  });

  for (const [label, failure] of [
    ['GCDR', { sys: 'gcdr', method: 'POST', path: '/devices', mode: 'lost-after' }],
    ['Ingestion', { sys: 'ingestion', method: 'POST', path: /^\/devices$/, mode: 'lost-after' }],
    ['ThingsBoard', { sys: 'tb', method: 'POST', path: '/api/device', mode: 'lost-after' }],
    ['central', { sys: 'central', method: 'POST', path: '/api/provision', mode: 'lost-after' }],
  ] as Array<[string, Failure]>) {
    it(`AC-34: resposta perdida APÓS gravar no ${label} ⇒ o lookup classifica como do próprio item e o fluxo segue sem duplicar`, async () => {
      const r = rig();
      const op = r.accept(await planSiblings(r, 2));
      r.fail(failure);
      const result = await run(r, op);
      expect(result.outcome).toBe('done');
      expect(names(r.sys)).toEqual({ gcdr: ALL.slice(0, 4), ingestion: ALL.slice(0, 4), tb: ALL.slice(0, 4), central: ALL.slice(0, 4) });
      expectFrozenState(r.sys, result.op);
      const key = label === 'GCDR' ? 'gcdr' : label === 'Ingestion' ? 'ingestion' : label === 'ThingsBoard' ? 'tb' : 'central';
      if (key !== 'central') expect(result.op.items['sibling-1'][key].state).toBe('owned');
      else expect(result.op.items['sibling-1'].central.state).toBe('created'); // conferido em /api/state
    });
  }

  it('AC-34: resposta perdida ANTES de gravar ⇒ lookup diz "ausente" e o MESMO pedido congelado é reenviado uma vez', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.fail({ sys: 'gcdr', method: 'POST', path: '/devices', mode: 'lost-before' });
    const result = await run(r, op);
    expect(result.outcome).toBe('done');
    const sent = r.sys.log.filter((l) => l.sys === 'gcdr' && l.method === 'POST' && l.path === '/devices');
    expect(sent).toHaveLength(2);
    expect(sent[0].body).toEqual(sent[1].body);
    expect(r.sys.world.gcdr.devices.filter((d) => d.name === SIBLINGS[0])).toHaveLength(1);
  });

  it('AC-34/AC-39: resposta perdida + lookup que falha ⇒ reconciliação pendente — sem rename, recriação ou delete', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 2));
    r.fail(
      { sys: 'gcdr', method: 'POST', path: '/devices', mode: 'lost-after' },
      { sys: 'gcdr', method: 'GET', path: '/devices?', mode: 'lost-before' }
    );
    const mark = r.sys.log.length;
    const result = await run(r, op);
    expect(result.outcome).toBe('reconcile');
    expect(result.op.items['sibling-1'].status).toBe('pending-reconciliation');
    expect(result.op.items['sibling-1'].gcdr.state).toBe('inconclusive');
    expect(result.op.items['sibling-2'].status).toBe('planned'); // fail-fast
    expect(result.pending.map((p) => [p.itemKey, p.status])).toEqual([['sibling-1', 'pending-reconciliation'], ['sibling-2', 'planned']]);
    // um único POST de device; nenhum reenvio às cegas
    expect(r.sys.mutations(mark).filter((l) => l.path === '/devices')).toHaveLength(1);
    expect(r.sys.world.gcdr.devices.filter((d) => d.name === SIBLINGS[0])).toHaveLength(1);
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');

    // "Verificar de novo" (lookup): só leituras; encontra o recurso como do próprio item
    const before = r.sys.log.length;
    const journal = await r.prov().lookup(r.saved(), 'sibling-1');
    expect(journal.gcdr.state).toBe('owned');
    expect(journal.gcdr.id).toBe(r.sys.world.gcdr.devices.find((d) => d.name === SIBLINGS[0])!.id);
    expect([journal.ingestion.state, journal.tb.state, journal.central.state]).toEqual(['absent', 'absent', 'absent']);
    expect(journal.status).toBe('in-progress');
    expect(r.sys.mutations(before)).toEqual([]);
    // e a retomada continua sem duplicar
    const retry = await run(r, r.saved());
    expect(retry.outcome).toBe('done');
    expectFrozenState(r.sys, retry.op);
  });

  it('nome congelado tomado por um recurso ALHEIO no momento da gravação ⇒ conflito, sem renomear', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.sys.world.tb.devices.push({ id: 'fake-foreign', name: SIBLINGS[0], label: 'x', customerId: FAKE.otherTbCustomer, ownerSet: true, assetId: null, additionalInfo: {}, attrs: {} });
    const result = await run(r, op);
    expect(result.outcome).toBe('conflict');
    expect(result.op.items['sibling-1'].tb.state).toBe('conflicting');
    expect(result.op.plan[0].name).toBe(SIBLINGS[0]);
    expect(r.sys.world.tb.devices.filter((d) => d.name.startsWith('3F SMG_L501'))).toHaveLength(2);
    expect(r.sys.world.tb.devices.find((d) => d.id === 'fake-foreign')!.attrs).toEqual({});
  });

  it('Q-13: o Ingestion recusa o par (gateway, slave) com HTTP 400 "devices_gateway_id_slave_id_key" ⇒ conflito (não é reenviado)', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    // outro processo toma o par depois do pre-flight e antes do POST
    const original = r.sys.http.ingestion;
    r.sys.http.ingestion = async (method, path, body) => {
      if (method === 'POST' && path === '/devices') r.sys.world.ingestion.devices.push({ id: 'fake-race', name: 'outro', customerId: 'x', assetId: 'x', gatewayId: FAKE.central, slaveId: 323 });
      return original(method, path, body);
    };
    const result = await run(r, op);
    expect(result.outcome).toBe('conflict');
    expect(result.op.items['sibling-1'].ingestion.state).toBe('conflicting');
    expect(result.op.items['sibling-1'].ingestion.lastError).toMatch(/devices_gateway_id_slave_id_key/);
    expect(r.sys.log.filter((l) => l.sys === 'ingestion' && l.method === 'POST' && l.path === '/devices')).toHaveLength(1);
    expect(names(r.sys).tb).toEqual(['3F SMG_L400', '3F SMG_L501']);
  });

  it('AC-35: três irmãos do mesmo LUC, resposta do `_3` perdida, aba fechada, retomada ⇒ nomes, slaveIds e endereços exatamente como congelados', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 3));
    const frozen = JSON.stringify(op.plan);
    r.fail({ sys: 'gcdr', method: 'POST', path: '/devices', mode: 'hang-after', bodyIncludes: 'sibling-2' });
    void run(r, op); // a aba "morre" esperando a resposta do `_3`
    await flush();
    const saved = r.saved();
    expect(JSON.stringify(saved.plan)).toBe(frozen);
    expect(saved.items['sibling-2'].gcdr.state).toBe('inconclusive'); // só a intenção ficou no diário
    expect(saved.centrals[FAKE.central].mqtt).toMatchObject({ pausedByUs: true, restoreRequired: true });
    expect(r.sys.world.centrals[0].mqtt).toBe('disable');

    const result = await run(r, saved);
    expect(result.outcome).toBe('done');
    expect(JSON.stringify(result.op.plan)).toBe(frozen);
    expect(result.op.plan.map((p) => [p.itemKey, p.name, p.slaveId, p.addrLow, p.addrHigh])).toEqual([
      ['sibling-1', '3F SMG_L501_2', 323, 70, 249],
      ['sibling-2', '3F SMG_L501_3', 324, 71, 249],
      ['sibling-3', '3F SMG_L501_4', 325, 72, 249],
    ]);
    expect(result.op.items['sibling-2'].gcdr.state).toBe('owned');
    expect(names(r.sys)).toEqual({ gcdr: ALL, ingestion: ALL, tb: ALL, central: ALL });
    expectFrozenState(r.sys, result.op); // nenhuma troca entre irmãos
    expect(result.devices.map((d) => d.itemKey)).toEqual(['sibling-1', 'sibling-2', 'sibling-3']);
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');
  });

  it('AC-36: aba fechada entre o POST do device no TB e os atributos ⇒ a retomada acha o device por nome + customer + marcador e completa relação/atributos', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.fail({ sys: 'tb', method: 'POST', path: '/api/device', mode: 'hang-after' });
    void run(r, op);
    await flush();
    const orphan = r.sys.world.tb.devices.find((d) => d.name === SIBLINGS[0])!;
    expect(orphan.attrs).toEqual({});
    expect(orphan.assetId).toBeNull();
    expect(r.saved().items['sibling-1'].tb).toMatchObject({ state: 'inconclusive' });

    const result = await run(r, r.saved());
    expect(result.outcome).toBe('done');
    expect(result.op.items['sibling-1'].tb).toMatchObject({ state: 'owned', id: orphan.id, completion: 'done' });
    expect(r.sys.world.tb.devices.filter((d) => d.name === SIBLINGS[0])).toHaveLength(1);
    expectFrozenState(r.sys, result.op);
  });

  it('AC-36: falha nos atributos (após o POST) ⇒ sem DELETE; a retomada confere o marcador do id e continua da etapa registrada', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.fail({ sys: 'tb', method: 'POST', path: /telemetry\/DEVICE\/.*SERVER_SCOPE/, mode: 'lost-before' });
    const first = await run(r, op);
    expect(first.outcome).toBe('partial');
    expect(first.op.items['sibling-1'].tb).toMatchObject({ state: 'created', completion: 'attrs' });
    expect(r.sys.world.tb.devices.filter((d) => d.name === SIBLINGS[0])).toHaveLength(1); // nada apagado
    expect(names(r.sys).central).toEqual(['3F SMG_L400', '3F SMG_L501']); // sem TB completo, a central não recebe

    const mark = r.sys.log.length;
    const retry = await run(r, r.saved());
    expect(retry.outcome).toBe('done');
    expect(posts(r.sys, mark)).toEqual([
      'central /api/setMqttSyncStatus',
      'tb /api/plugins/telemetry/DEVICE/:id/attributes/SERVER_SCOPE',
      'central /api/provision',
      'central /api/setMqttSyncStatus',
    ]);
    expectFrozenState(r.sys, retry.op);
  });

  it('id do diário que não tem mais o marcador do item ⇒ conflito (nunca completa um device alheio)', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.fail({ sys: 'tb', method: 'POST', path: /telemetry\/DEVICE\/.*SERVER_SCOPE/, mode: 'lost-before' });
    await run(r, op);
    r.sys.world.tb.devices.find((d) => d.name === SIBLINGS[0])!.additionalInfo = {};
    const retry = await run(r, r.saved());
    expect(retry.outcome).toBe('conflict');
    expect(retry.op.items['sibling-1'].tb.state).toBe('conflicting');
    expect(r.sys.world.tb.devices.find((d) => d.name === SIBLINGS[0])!.attrs).toEqual({});
  });
});

describe('apply — guarda do MQTT e concorrência', () => {
  it('AC-37: aba fechada logo após a pausa ⇒ a retomada devolve o MQTT; o estado inicial, a intenção e pausedByUs estão no diário', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.fail({ sys: 'gcdr', method: 'POST', path: '/devices', mode: 'hang-before' });
    void run(r, op);
    await flush();
    expect(r.sys.world.centrals[0].mqtt).toBe('disable');
    expect(r.saved().centrals[FAKE.central].mqtt).toEqual({ initial: 'enable', pausedByUs: true, restoreRequired: true });

    const events: WizardStepEvent[] = [];
    const result = await run(r, r.saved(), events);
    expect(result.outcome).toBe('done');
    expect(events.some((e) => e.system === 'mqtt' && e.status === 'skipped')).toBe(true); // já pausado por esta operação
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');
    expect(result.op.centrals[FAKE.central].mqtt).toMatchObject({ pausedByUs: false, restoreRequired: false });
  });

  it('AC-37: intenção registrada e aba fechada DURANTE o POST da pausa ⇒ a retomada ainda devolve o MQTT', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.fail({ sys: 'central', method: 'POST', path: '/api/setMqttSyncStatus', mode: 'hang-after' });
    void run(r, op);
    await flush();
    expect(r.sys.world.centrals[0].mqtt).toBe('disable');
    expect(r.saved().centrals[FAKE.central].mqtt).toMatchObject({ pausedByUs: false, restoreRequired: true });
    const result = await run(r, r.saved());
    expect(result.outcome).toBe('done');
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');
  });

  it('AC-37: MQTT pausado e TODOS os devices já existentes ⇒ a retomada só devolve o MQTT', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    // a retomada do MQTT falha na primeira tentativa (2º POST do semáforo)
    r.fail({ sys: 'central', method: 'POST', path: '/api/setMqttSyncStatus', mode: 'lost-before', skip: 1 });
    const events: WizardStepEvent[] = [];
    const first = await run(r, op, events);
    expect(first.op.items['sibling-1'].status).toBe('done');
    expect(first.mqttRestoreFailed).toEqual([FAKE.central]);
    expect(events.some((e) => e.system === 'mqtt' && e.status === 'error' && /MQTT Sync NÃO foi retomado — reativar na central/.test(e.message || ''))).toBe(true);
    expect(r.sys.world.centrals[0].mqtt).toBe('disable');
    expect(r.saved().centrals[FAKE.central].mqtt).toMatchObject({ pausedByUs: true, restoreRequired: true });

    const mark = r.sys.log.length;
    const second = await run(r, r.saved());
    expect(second.outcome).toBe('done');
    expect(second.mqttRestoreFailed).toBeUndefined();
    expect(posts(r.sys, mark)).toEqual(['central /api/setMqttSyncStatus']);
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');
    expect(r.saved().centrals[FAKE.central].mqtt).toMatchObject({ pausedByUs: false, restoreRequired: false });
  });

  it('não conseguiu pausar o MQTT ⇒ bloqueado, nenhum device gravado', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.fail({ sys: 'central', method: 'POST', path: '/api/setMqttSyncStatus', mode: 'lost-before' });
    const result = await run(r, op);
    expect(result.outcome).toBe('blocked');
    expect(result.message).toMatch(/Não foi possível pausar o MQTT Sync/);
    expect(names(r.sys).gcdr).toEqual(['3F SMG_L400', '3F SMG_L501']);
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');
    expect(result.op.centrals[FAKE.central].mqtt.restoreRequired).toBe(false);
  });

  it('AC-38: MQTT já pausado por OUTRO processo ⇒ recusa ("Conflito — central em uso"), zero escritas, operação retomável', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 2));
    r.sys.world.centrals[0].mqtt = 'disable';
    const mark = r.sys.log.length;
    const events: WizardStepEvent[] = [];
    const result = await run(r, op, events);
    expect(result.outcome).toBe('conflict');
    expect(result.message).toBe('MQTT Sync desta central já está pausado por outro processo. Aguarde e tente de novo.');
    expect(r.sys.mutations(mark)).toEqual([]);
    expect(Object.values(result.op.items).every((j) => j.status === 'planned')).toBe(true);
    // não mexemos no semáforo de outro processo
    expect(r.sys.world.centrals[0].mqtt).toBe('disable');
    expect(result.op.centrals[FAKE.central].mqtt).toMatchObject({ pausedByUs: false, restoreRequired: false });
    expect(events.some((e) => e.system === 'mqtt' && e.status === 'conflict')).toBe(true);
    // o outro processo terminou: "Tentar de novo" conclui
    r.sys.world.centrals[0].mqtt = 'enable';
    const retry = await run(r, r.saved());
    expect(retry.outcome).toBe('done');
    expectFrozenState(r.sys, retry.op);
  });

  it('AC-38: slaveId congelado tomado na releitura do pre-flight ⇒ conflito sem escrita; itens sem efeito ficam replanejáveis', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 2));
    r.sys.world.centrals[0].slaves.push({ id: 323, name: 'Medidor de outro processo', addr_low: 99, addr_high: 248 });
    const mark = r.sys.log.length;
    const result = await run(r, op);
    expect(result.outcome).toBe('conflict');
    expect(result.replannable).toEqual(['sibling-1']);
    expect(r.sys.mutations(mark)).toEqual([]);
    expect(r.sys.world.centrals[0].slaves.find((s) => s.id === 323)?.name).toBe('Medidor de outro processo'); // nada sobrescrito
  });

  it('AC-38: endereço congelado tomado por outro slave; e par tomado no Ingestion ⇒ conflito sem escrita', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.sys.world.centrals[0].slaves.push({ id: 77, name: 'Outro', addr_low: 70, addr_high: 249 });
    const a = await run(r, op);
    expect(a.outcome).toBe('conflict');
    expect(a.op.items['sibling-1'].central.lastError).toMatch(/endereço 70\/249 agora é usado por "Outro"/);

    const r2 = rig();
    const op2 = r2.accept(await planSiblings(r2, 1));
    r2.sys.world.ingestion.devices.push({ id: 'fake-ing-foreign', name: 'outro', customerId: 'x', assetId: 'x', gatewayId: FAKE.central, slaveId: 323 });
    const mark = r2.sys.log.length;
    const b = await run(r2, op2);
    expect(b.outcome).toBe('conflict');
    expect(b.op.items['sibling-1'].central.lastError).toMatch(/par central\/slave 323 agora é do device fake-ing-foreign no Ingestion/);
    expect(r2.sys.mutations(mark)).toEqual([]);
  });

  it('AC-38: item COM efeito cujo slave foi tomado ⇒ `conflict` (não replanejável); a central não é sobrescrita', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.fail({ sys: 'central', method: 'POST', path: '/api/provision', mode: 'lost-before', times: 3 });
    await run(r, op); // GCDR/Ingestion/TB criados; central pendente
    r.sys.world.centrals[0].slaves.push({ id: 323, name: 'Tomado', addr_low: 5, addr_high: 248 });
    const result = await run(r, r.saved());
    expect(result.outcome).toBe('conflict');
    expect(result.replannable).toBeUndefined();
    expect(result.op.items['sibling-1']).toMatchObject({ status: 'conflict', central: { state: 'conflicting' } });
    expect(r.sys.world.centrals[0].slaves.find((s) => s.id === 323)?.name).toBe('Tomado');
  });

  it('slave tomado ENTRE o pre-flight e o POST da central ⇒ a releitura imediata evita sobrescrever (Q-13 b)', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    const original = r.sys.http.tb;
    r.sys.http.tb = async (method, path, body) => {
      const res = await original(method, path, body);
      if (method === 'POST' && /telemetry\/DEVICE/.test(path)) r.sys.world.centrals[0].slaves.push({ id: 323, name: 'Corrida', addr_low: 5, addr_high: 248 });
      return res;
    };
    const result = await run(r, op);
    expect(result.outcome).toBe('conflict');
    expect(r.sys.log.some((l) => l.path === '/api/provision')).toBe(false);
    expect(r.sys.world.centrals[0].slaves.find((s) => s.id === 323)?.name).toBe('Corrida');
  });

  it('central cai depois do aceite ⇒ bloqueado no pre-flight, nenhuma escrita, operação retomável', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.sys.world.centrals[0].online = false;
    const mark = r.sys.log.length;
    const result = await run(r, op);
    expect(result.outcome).toBe('blocked');
    expect(r.sys.mutations(mark)).toEqual([]);
    r.sys.world.centrals[0].online = true;
    expect((await run(r, r.saved())).outcome).toBe('done');
  });

  it('um lote sobre DUAS centrais: cada uma é pausada, recebe só os seus slaves e é retomada', async () => {
    const sys = outbackSystems({ secondCentral: true });
    const r = rig(sys);
    const ctx = await r.prov().context();
    const items = siblings(ctx, 2);
    items[1].centralId = FAKE.centralEntrada;
    const plan = await r.prov().plan(items, 'd');
    expect(plan.items.map((i) => [i.centralId, i.slaveId, i.addrLow, i.addrHigh])).toEqual([[FAKE.central, 323, 70, 249], [FAKE.centralEntrada, 1, 1, 248]]);
    const result = await run(r, r.accept(plan));
    expect(result.outcome).toBe('done');
    expect(sys.world.centrals.map((c) => c.mqtt)).toEqual(['enable', 'enable']);
    expect(sys.world.centrals[1].slaves).toEqual([{ id: 1, name: '3F SMG_L501_3', addr_low: 1, addr_high: 248 }]);
    expectFrozenState(sys, result.op);
  });
});

describe('apply — armazenamento', () => {
  it('AC-23: o diário é gravado ANTES de qualquer requisição; se falhar ali, zero requisições', async () => {
    const r = rig();
    const op = buildOperation(await planSiblings(r, 2), 'fake-batch-1', '2026-01-01T00:00:00.000Z');
    const mark = r.sys.log.length;
    const result = await r.prov().apply(op, () => undefined, () => {
      throw new Error('QuotaExceededError (falso)');
    });
    expect(result.outcome).toBe('storage-stop');
    expect(r.sys.log.length).toBe(mark);
  });

  it('AC-29: armazenamento cheio no meio da gravação ⇒ nenhuma nova mutação de device; o MQTT é retomado; o diário em memória volta no resultado', async () => {
    // 1ª gravação = aceite; depois: início, intenção do MQTT, pausedByUs, intenção do GCDR do item 1 … (falha na 7ª)
    const backend = quotaBackend(7);
    const r = rig(outbackSystems(), backend);
    const op = r.accept(await planSiblings(r, 3));
    const result = await run(r, op);
    expect(result.outcome).toBe('storage-stop');
    expect(result.message).toMatch(/Armazenamento do navegador indisponível — exporte o registro/);
    // parou antes da próxima mutação: no máximo o item 1 tem recursos; itens 2 e 3 intocados
    expect(result.op.items['sibling-2'].status).toBe('planned');
    expect(result.op.items['sibling-3'].status).toBe('planned');
    expect(names(r.sys).gcdr.filter((n) => SIBLINGS.slice(1).includes(n))).toEqual([]);
    // MQTT retomado mesmo sem conseguir gravar o diário
    expect(r.sys.world.centrals[0].mqtt).toBe('enable');
    expect(result.op.centrals[FAKE.central].mqtt.restoreRequired).toBe(false);
    // o diário devolvido não carrega segredo nem resposta crua
    expect(JSON.stringify(result.op)).not.toMatch(/token|secret|password|apikey|authorization/i);
    // armazenamento de volta: a retomada conclui sem duplicar, a partir do que o diário em memória registrou
    backend.heal();
    r.storage().saveOperation(result.op);
    const retry = await run(r, r.saved());
    expect(retry.outcome).toBe('done');
    expectFrozenState(r.sys, retry.op);
  });
});

describe('revalidação do customer (AC-41)', () => {
  it('retomar uma operação de OUTRO shopping (ou trocar de shopping com o modal aberto) ⇒ bloqueado com mensagem, zero requisições de escrita', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 2));
    r.sys.host.customerTB_ID = FAKE.otherTbCustomer;
    r.sys.host.gcdrCustomerId = FAKE.otherGcdrCustomer;
    const mark = r.sys.log.length;
    const result = await run(r, op);
    expect(result.outcome).toBe('blocked');
    expect(result.message).toBe(`Este cadastro pertence a outro shopping (${FAKE.customerName}) — abra o dashboard correto.`);
    expect(r.sys.log.length).toBe(mark); // nem leituras: o bloqueio é antes de qualquer chamada
    await expect(r.prov().lookup(op, 'sibling-1')).rejects.toThrow(/pertence a outro shopping/);
  });

  it('central que saiu do customer no GCDR, ou asset que mudou de dono no TB/GCDR ⇒ bloqueado antes de qualquer escrita', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    const central = r.sys.world.centrals.pop()!;
    let mark = r.sys.log.length;
    const a = await run(r, op);
    expect(a.outcome).toBe('blocked');
    expect(a.message).toMatch(/não pertence mais a este cliente no GCDR/);
    expect(r.sys.mutations(mark)).toEqual([]);
    r.sys.world.centrals.push(central);

    const tbAsset = r.sys.world.tb.assets.find((x) => x.name === 'SMG_L501')!;
    tbAsset.customerId = FAKE.otherTbCustomer;
    mark = r.sys.log.length;
    const b = await run(r, r.saved());
    expect(b.outcome).toBe('blocked');
    expect(b.message).toMatch(/SMG_L501 não pertence mais a este cliente no ThingsBoard/);
    expect(r.sys.mutations(mark)).toEqual([]);
    tbAsset.customerId = FAKE.tbCustomer;

    r.sys.world.gcdr.assets.find((x) => x.name === 'SMG_L501')!.customerId = FAKE.otherGcdrCustomer;
    mark = r.sys.log.length;
    const c = await run(r, r.saved());
    expect(c.outcome).toBe('blocked');
    expect(c.message).toMatch(/SMG_L501 não pertence mais a este cliente no GCDR/);
    expect(r.sys.mutations(mark)).toEqual([]);
  });

  it('revalidação impossível (GCDR fora) ⇒ bloqueado — nunca "segue assim mesmo"', async () => {
    const r = rig();
    const op = r.accept(await planSiblings(r, 1));
    r.fail({ sys: 'gcdr', method: 'GET', path: '/tree', mode: 'lost-before' });
    const mark = r.sys.log.length;
    const result = await run(r, op);
    expect(result.outcome).toBe('blocked');
    expect(r.sys.mutations(mark)).toEqual([]);
  });
});
