// RFC-0244 Slice B — provisioner SIMULADO com injeção de falhas.
// As asserções conferem ESTADO (devices por sistema, vínculos, ids, marcadores, tabela de slaves
// e MQTT da central), não contagem de requisições.
import { describe, expect, it } from 'vitest';
import {
  countMutations,
  exportOperationJson,
  SimHalt,
  WizardStorageError,
} from '../../../../src/components/premium-modals/add-device-wizard';
import type { AddDeviceBatchPlan, OperationRecord, SimOp, WizardStepEvent } from '../../../../src/components/premium-modals/add-device-wizard';
import { CENTRAL_ID, deviceNames, harness, newAssetInput, outbackSeed, quotaBackend, siblingInputs, type Harness } from './fixtures';

const SIBLINGS = ['3F SMG_L501', '3F SMG_L501_2', '3F SMG_L501_3', '3F SMG_L501_4'];
const ALL_NAMES = ['3F SMG_L400', ...SIBLINGS];

async function planSiblings(h: Harness, n = 3): Promise<AddDeviceBatchPlan> {
  const p = h.provisioner();
  const ctx = await p.context();
  return p.plan(siblingInputs(ctx, n), 'draft-1');
}

/** Cada device existe uma única vez em cada sistema, com os valores CONGELADOS do seu item. */
function expectFrozenState(h: Harness, op: OperationRecord) {
  const w = h.world;
  op.plan.forEach((p) => {
    const gcdr = w.gcdr.devices.filter((d) => d.name === p.name);
    const ing = w.ingestion.devices.filter((d) => d.name === p.name);
    const tb = w.tb.devices.filter((d) => d.name === p.name);
    const slaves = w.centrals[p.centralId].slaves.filter((s) => s.id === p.slaveId);
    expect([gcdr.length, ing.length, tb.length, slaves.length], p.name).toEqual([1, 1, 1, 1]);
    // marcadores: o recurso é DESTE item (nenhuma troca entre irmãos)
    expect(gcdr[0].metadata).toMatchObject({ provisioningItemKey: p.itemKey, provisioningBatchId: op.batchId, source: 'tb-add-device-wizard' });
    expect(gcdr[0]).toMatchObject({ slaveId: p.slaveId, centralId: p.centralId, identifier: p.identifier });
    expect(ing[0]).toMatchObject({ id: p.ingestionId, gatewayId: p.centralId, slaveId: p.slaveId });
    expect(tb[0].additionalInfo).toMatchObject({ provisioningItemKey: p.itemKey, provisioningBatchId: op.batchId });
    expect(tb[0].attrs).toMatchObject({
      centralId: p.centralId, slaveId: p.slaveId, addrLow: p.addrLow, addrHigh: p.addrHigh, ingestionId: p.ingestionId,
      gcdrDeviceId: gcdr[0].id, identifier: p.identifier, deviceProfile: '3F_MEDIDOR',
    });
    expect(tb[0].ownerOk).toBe(true);
    expect(tb[0].assetId).toBe(p.asset.tbId ?? w.tb.assets.find((a) => a.name === p.asset.name)?.id);
    expect(slaves[0]).toEqual({ id: p.slaveId, name: p.name, addr_low: p.addrLow, addr_high: p.addrHigh });
  });
}

describe('dry run (plan)', () => {
  it('Outback: 3 medidores num asset que já tem "3F SMG_L501" ⇒ _2, _3, _4, identifier L501, slaves 323–325', async () => {
    const h = harness();
    const plan = await planSiblings(h);
    expect(plan.ok).toBe(true);
    expect(plan.items.map((i) => i.name)).toEqual(SIBLINGS.slice(1));
    expect(plan.items.map((i) => i.slaveId)).toEqual([323, 324, 325]);
    // endereço CALCULADO do slaveId (regra: > 253 ⇒ addr_high 249, addr_low recomeça em 1)
    expect(plan.items.map((i) => [i.addrLow, i.addrHigh])).toEqual([[70, 249], [71, 249], [72, 249]]);
    expect(plan.items.every((i) => i.identifier === 'L501' && i.deviceProfile === '3F_MEDIDOR')).toBe(true);
    expect(plan.centrals).toEqual([{ id: CENTRAL_ID, name: 'Central SMG-LOJAS', online: true, mqtt: 'enable', hardwareId: null }]);
    expect(plan.assetsToCreate).toEqual([]);
    expect(plan.warnings.length).toBe(3); // "já existe; o nome será _n"
  });

  it('não faz nenhuma mutação de negócio (só leituras + allowlist)', async () => {
    const h = harness();
    const before = JSON.stringify({ tb: h.world.tb, gcdr: h.world.gcdr, ing: h.world.ingestion, c: h.world.centrals });
    await planSiblings(h);
    expect(countMutations(h.world)).toBe(0);
    expect(h.world.log.filter((l) => l.mutation)).toEqual([]);
    expect(JSON.stringify({ tb: h.world.tb, gcdr: h.world.gcdr, ing: h.world.ingestion, c: h.world.centrals })).toBe(before);
  });

  it('capacidade: max + N > 506 (2 × teto do endereço) bloqueia, nomeando o primeiro item que não cabe (o último do lote)', async () => {
    const seed = outbackSeed();
    seed.centrals[0].slaves!.push({ id: 504, name: 'X 504', addr_low: 251, addr_high: 249 });
    const h = harness(seed);
    const plan = await planSiblings(h, 3);
    expect(plan.ok).toBe(false);
    const cap = plan.blockers.filter((b) => b.kind === 'capacity');
    expect(cap).toHaveLength(1);
    expect(cap[0].itemKey).toBe('sibling-3');
    expect(cap[0].message).toMatch(/Dispositivo 3/);
    expect(cap[0].message).toMatch(/504/);
    expect(cap[0].message).toMatch(/506/);
    expect(plan.items).toEqual([]);
    expect(countMutations(h.world)).toBe(0);
  });

  it('central offline, /api/state malformado ou MQTT desconhecido ⇒ bloqueio de infraestrutura, zero escritas', async () => {
    for (const patch of [{ online: false }, { malformedState: true }, { mqtt: 'unknown' as const }]) {
      const seed = outbackSeed();
      Object.assign(seed.centrals[0], patch);
      const h = harness(seed);
      const p = h.provisioner();
      // com a central fora, o contexto vem sem maxSlaveId — o dry run é quem bloqueia
      const ctx = await p.context();
      const plan = await p.plan(siblingInputs(ctx, 2), 'd');
      expect(plan.ok).toBe(false);
      expect(plan.blockers.some((b) => b.kind === 'infrastructure')).toBe(true);
      expect(countMutations(h.world)).toBe(0);
    }
  });

  it('endereço calculado já usado na central por um slave fora da fórmula ⇒ o plano pula para o próximo slaveId livre e avisa', async () => {
    const seed = outbackSeed();
    // slave antigo, com endereço fora da fórmula, ocupando o par que o slaveId 324 receberia (71/249)
    seed.centrals[0].slaves!.push({ id: 40, name: 'Medidor antigo', addr_low: 71, addr_high: 249 });
    const h = harness(seed);
    const p = h.provisioner();
    const ctx = await p.context();
    const plan = await p.plan(siblingInputs(ctx, 3), 'd');
    expect(plan.ok).toBe(true);
    expect(plan.items.map((i) => [i.slaveId, i.addrLow, i.addrHigh])).toEqual([[323, 70, 249], [325, 72, 249], [326, 73, 249]]);
    expect(plan.warnings.some((w) => /slaveId pulado.*324 \(71\/249, em uso por "Medidor antigo"\)/.test(w.message))).toBe(true);
    expect(countMutations(h.world)).toBe(0);
  });

  it('asset novo: nome igual em OUTRO cliente é conflito (nunca aceito); no próprio cliente pede o existente', async () => {
    const seed = outbackSeed();
    seed.assets!.push({ name: 'SMG_L900', owner: 'other' });
    const h = harness(seed);
    const p = h.provisioner();
    const ctx = await p.context();
    expect(ctx.assets.some((a) => a.name === 'SMG_L900')).toBe(false); // não aparece na lista deste cliente
    const foreign = await p.plan([newAssetInput(ctx, 'L900')], 'd');
    expect(foreign.blockers[0].message).toMatch(/OUTRO cliente/);
    const own = await p.plan([newAssetInput(ctx, 'L501')], 'd');
    expect(own.blockers[0].message).toMatch(/use o asset existente/);
    expect(countMutations(h.world)).toBe(0);
    expect(h.world.tb.assets.filter((a) => a.name === 'SMG_L900')).toHaveLength(1);
  });

  it('customer ativo diferente ⇒ "pertence a outro shopping"', async () => {
    const h = harness();
    const ctx = await h.provisioner().context();
    const other = (await import('../../../../src/components/premium-modals/add-device-wizard')).createSimulatedAddDeviceProvisioner({
      world: h.world,
      activeCustomerTbId: () => 'fake-outro-shopping',
    });
    const plan = await other.plan(siblingInputs(ctx, 1), 'd');
    expect(plan.blockers[0]).toMatchObject({ kind: 'infrastructure' });
    expect(plan.blockers[0].message).toMatch(/pertence a outro shopping \(Shopping Fictício\)/);
  });
});

describe('gravação (apply) — caminho feliz', () => {
  it('cria cada device em GCDR, Ingestion, TB e central com os valores congelados; pausa e retoma o MQTT', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h));
    const events: WizardStepEvent[] = [];
    const storage = h.storage();
    const result = await h.provisioner().apply(op, (e) => events.push(e), (o) => storage.saveOperation(o));
    expect(result.outcome).toBe('done');
    expect(deviceNames(h.world)).toEqual({ gcdr: ALL_NAMES, ingestion: ALL_NAMES, tb: ALL_NAMES, central: ALL_NAMES });
    expectFrozenState(h, result.op);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(result.op.centrals[CENTRAL_ID].mqtt).toMatchObject({ initial: 'enable', pausedByUs: false, restoreRequired: false });
    expect(result.op.centrals[CENTRAL_ID].mqtt.restoredAt).toBeTruthy();
    expect(result.devices.map((d) => d.name)).toEqual(SIBLINGS.slice(1));
    expect(result.pending).toEqual([]);
    // o diário persistido é o mesmo do resultado
    expect(storage.getOperation(op.batchId)).toEqual(result.op);
    // todo evento carrega batchId e attempt; os de item, itemKey + centralId
    expect(events.every((e) => e.batchId === op.batchId && e.attempt === 1)).toBe(true);
    expect(events.filter((e) => e.system === 'gcdr').every((e) => e.itemKey && e.centralId)).toBe(true);
    // a pausa do MQTT acontece ANTES da primeira mutação de device
    const log = h.world.log.filter((l) => l.mutation).map((l) => l.op);
    expect(log[0]).toBe('central.setMqtt');
    expect(log[log.length - 1]).toBe('central.setMqtt');
  });

  it('asset novo: criado UMA vez por lote em TB → GCDR → Ingestion; vínculo gcdrAssetId por último', async () => {
    const h = harness();
    const p = h.provisioner();
    const ctx = await p.context();
    const a = newAssetInput(ctx, 'L777', 'new-1');
    const b = { ...newAssetInput(ctx, 'L777', 'new-2'), sharedNewAssetConfirmed: true };
    const plan = await p.plan([a, b], 'd');
    expect(plan.ok).toBe(true);
    expect(plan.assetsToCreate).toEqual([{ name: 'SMG_L777', systems: ['tb', 'gcdr', 'ingestion'] }]);
    expect(plan.items.map((i) => i.name)).toEqual(['3F SMG_L777', '3F SMG_L777_2']);
    const storage = h.storage();
    const result = await p.apply(h.accept(plan), () => undefined, (o) => storage.saveOperation(o));
    expect(result.outcome).toBe('done');
    const tbAsset = h.world.tb.assets.filter((x) => x.name === 'SMG_L777');
    const gcdrAsset = h.world.gcdr.assets.filter((x) => x.name === 'SMG_L777');
    const ingAsset = h.world.ingestion.assets.filter((x) => x.name === 'SMG_L777');
    expect([tbAsset.length, gcdrAsset.length, ingAsset.length]).toEqual([1, 1, 1]);
    expect(gcdrAsset[0].metadata).toMatchObject({ tbId: tbAsset[0].id, provisioningBatchId: 'batch-1' });
    expect(tbAsset[0].attrs).toMatchObject({ gcdrAssetId: gcdrAsset[0].id });
    expect(tbAsset[0].relatedToCustomer).toBe(true);
    expect(result.op.assets.SMG_L777).toMatchObject({ relation: 'done', link: 'done' });
    const order = h.world.log.filter((l) => l.mutation && /Asset|asset/.test(l.op)).map((l) => l.op);
    expect(order).toEqual(['tb.createAsset', 'gcdr.createAsset', 'ingestion.createAsset', 'tb.assetRelation', 'tb.assetLink']);
    expect(h.world.tb.devices.filter((d) => d.assetId === tbAsset[0].id)).toHaveLength(2);
  });
});

describe('injeção de falhas', () => {
  it.each<[SimOp, 'gcdr' | 'ingestion' | 'tb' | 'central']>([
    ['gcdr.createDevice', 'gcdr'],
    ['ingestion.createDevice', 'ingestion'],
    ['tb.createDevice', 'tb'],
    ['central.provision', 'central'],
  ])('resposta perdida APÓS o commit em %s ⇒ lookup classifica o recurso e o fluxo segue sem duplicar', async (opName, system) => {
    const h = harness();
    const op = h.accept(await planSiblings(h));
    const storage = h.storage();
    const match = system === 'central' ? CENTRAL_ID : '3F SMG_L501_3';
    const result = await h.provisioner([{ op: opName, mode: 'lost-after-commit', match }]).apply(op, () => undefined, (o) => storage.saveOperation(o));
    expect(result.outcome).toBe('done');
    expect(deviceNames(h.world)).toEqual({ gcdr: ALL_NAMES, ingestion: ALL_NAMES, tb: ALL_NAMES, central: ALL_NAMES });
    expectFrozenState(h, result.op);
    if (system !== 'central') expect(result.op.items['sibling-2'][system].state).toBe('owned');
    expect(result.op.items['sibling-1'][system].state).toBe('created');
  });

  it('falha ANTES do commit (resposta perdida sem gravar) ⇒ ausente ⇒ o mesmo pedido congelado é reenviado', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h));
    const storage = h.storage();
    const result = await h.provisioner([{ op: 'ingestion.createDevice', mode: 'lost-before-commit', match: '3F SMG_L501_2' }]).apply(op, () => undefined, (o) => storage.saveOperation(o));
    expect(result.outcome).toBe('done');
    expectFrozenState(h, result.op);
    expect(result.op.items['sibling-1'].ingestion).toMatchObject({ state: 'created', attempt: 2 });
  });

  it('resposta perdida + lookup falho ⇒ reconciliação pendente; nada é renomeado, recriado ou apagado', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h));
    const storage = h.storage();
    const result = await h
      .provisioner([
        { op: 'gcdr.createDevice', mode: 'lost-after-commit', match: '3F SMG_L501_3' },
        { op: 'gcdr.lookupDevice', mode: 'lost-before-commit', match: '3F SMG_L501_3' },
      ])
      .apply(op, () => undefined, (o) => storage.saveOperation(o));
    expect(result.outcome).toBe('reconcile');
    expect(result.op.items['sibling-2']).toMatchObject({ status: 'pending-reconciliation', gcdr: { state: 'inconclusive' }, ingestion: { state: 'absent' }, tb: { state: 'absent' } });
    expect(result.op.items['sibling-3'].status).toBe('planned'); // fail-fast: o item seguinte não tem efeito
    expect(result.op.items['sibling-1'].status).toBe('done'); // o anterior foi até a central
    expect(h.world.gcdr.devices.filter((d) => d.name.startsWith('3F SMG_L501')).map((d) => d.name).sort()).toEqual(SIBLINGS.slice(0, 3));
    expect(h.world.ingestion.devices.map((d) => d.name)).not.toContain('3F SMG_L501_3');
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    // "Verificar de novo" + retomada: o recurso é reconhecido como deste item e o lote termina
    const p2 = h.provisioner();
    const looked = await p2.lookup(result.op, 'sibling-2');
    expect(looked.gcdr.state).toBe('owned');
    const resumed = await p2.apply(storage.getOperation(op.batchId)!, () => undefined, (o) => storage.saveOperation(o));
    expect(resumed.outcome).toBe('done');
    expectFrozenState(h, resumed.op);
    expect(deviceNames(h.world).gcdr).toEqual(ALL_NAMES);
  });

  it('três irmãos do mesmo LUC: resposta do create do _3 perdida, aba fechada, retomada ⇒ nada recalculado, sem duplicata, sem troca', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h));
    const frozen = JSON.stringify(op.plan);
    // 1ª aba: o GCDR grava o _3 e o processo morre antes de a resposta chegar
    const first = h.provisioner([{ op: 'gcdr.createDevice', mode: 'halt-after-commit', match: '3F SMG_L501_3' }]);
    const s1 = h.storage();
    await expect(first.apply(op, () => undefined, (o) => s1.saveOperation(o))).rejects.toBeInstanceOf(SimHalt);
    expect(h.world.gcdr.devices.map((d) => d.name)).toContain('3F SMG_L501_3');
    expect(h.world.ingestion.devices.map((d) => d.name)).not.toContain('3F SMG_L501_3');
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('disable'); // a aba morreu com o MQTT pausado

    // 2ª aba: storage persistido + mundo como ficou
    const saved = h.storage().getOperation(op.batchId)!;
    expect(JSON.stringify(saved.plan)).toBe(frozen);
    expect(saved.items['sibling-2'].gcdr.state).toBe('inconclusive'); // só a intenção ficou no diário
    expect(saved.centrals[CENTRAL_ID].mqtt.restoreRequired).toBe(true);
    const s2 = h.storage();
    const result = await h.provisioner().apply(saved, () => undefined, (o) => s2.saveOperation(o));

    expect(result.outcome).toBe('done');
    expect(JSON.stringify(result.op.plan)).toBe(frozen);
    expect(result.op.plan.map((p) => [p.itemKey, p.name, p.slaveId, p.addrLow])).toEqual([
      ['sibling-1', '3F SMG_L501_2', 323, 70],
      ['sibling-2', '3F SMG_L501_3', 324, 71],
      ['sibling-3', '3F SMG_L501_4', 325, 72],
    ]);
    expect(result.op.items['sibling-2'].gcdr.state).toBe('owned');
    expect(deviceNames(h.world)).toEqual({ gcdr: ALL_NAMES, ingestion: ALL_NAMES, tb: ALL_NAMES, central: ALL_NAMES });
    expectFrozenState(h, result.op);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(result.attempt).toBe(2);
  });

  it('aba fechada logo após a pausa do MQTT ⇒ a retomada restaura o MQTT', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h));
    const s1 = h.storage();
    await expect(
      h.provisioner([{ op: 'central.setMqtt', mode: 'halt-after-commit' }]).apply(op, () => undefined, (o) => s1.saveOperation(o))
    ).rejects.toBeInstanceOf(SimHalt);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('disable');
    const saved = h.storage().getOperation(op.batchId)!;
    // estado inicial, intenção e obrigação de restaurar ficaram persistidos por central
    expect(saved.centrals[CENTRAL_ID].mqtt).toMatchObject({ initial: 'enable', restoreRequired: true });
    expect(h.world.gcdr.devices).toHaveLength(2); // nenhum device novo ainda

    const s2 = h.storage();
    const result = await h.provisioner().apply(saved, () => undefined, (o) => s2.saveOperation(o));
    expect(result.outcome).toBe('done');
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(result.op.centrals[CENTRAL_ID].mqtt).toMatchObject({ restoreRequired: false, pausedByUs: false });
    expectFrozenState(h, result.op);
  });

  it('MQTT pausado e aba fechada com TODOS os devices já criados ⇒ a retomada só restaura o MQTT', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h));
    const s1 = h.storage();
    // morre no SEGUNDO setMqtt (o ENABLE do finally): tudo criado, MQTT ainda pausado
    await expect(
      h.provisioner([{ op: 'central.setMqtt', mode: 'halt-before-commit', skip: 1 }]).apply(op, () => undefined, (o) => s1.saveOperation(o))
    ).rejects.toBeInstanceOf(SimHalt);
    expect(deviceNames(h.world).central).toEqual(ALL_NAMES);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('disable');
    const before = JSON.stringify({ tb: h.world.tb, gcdr: h.world.gcdr, ing: h.world.ingestion, slaves: h.world.centrals[CENTRAL_ID].slaves });
    const mark = h.world.log.length;

    const s2 = h.storage();
    const result = await h.provisioner().apply(h.storage().getOperation(op.batchId)!, () => undefined, (o) => s2.saveOperation(o));
    expect(result.outcome).toBe('done');
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(JSON.stringify({ tb: h.world.tb, gcdr: h.world.gcdr, ing: h.world.ingestion, slaves: h.world.centrals[CENTRAL_ID].slaves })).toBe(before);
    expect(h.world.log.slice(mark).filter((l) => l.mutation).map((l) => l.op)).toEqual(['central.setMqtt']);
  });

  it('falha ao retomar o MQTT é destacada e fica como obrigação para a próxima retomada', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h, 1));
    const s = h.storage();
    const result = await h.provisioner([{ op: 'central.setMqtt', mode: 'reject', skip: 1 }]).apply(op, () => undefined, (o) => s.saveOperation(o));
    expect(result.mqttRestoreFailed).toEqual([CENTRAL_ID]);
    expect(result.outcome).toBe('done'); // os devices estão completos…
    expect(result.op.centrals[CENTRAL_ID].mqtt.restoreRequired).toBe(true); // …mas a operação não pode ser arquivada
    expect(h.storage().archiveOperation(op.batchId)).toBe(false);
    const again = await h.provisioner().apply(h.storage().getOperation(op.batchId)!, () => undefined, (o) => s.saveOperation(o));
    expect(again.mqttRestoreFailed).toBeUndefined();
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(again.devices).toEqual([]); // nada é reanunciado
    expect(h.storage().archiveOperation(op.batchId)).toBe(true);
  });

  it('armazenamento cheio NO ACEITE ⇒ o plano não é salvo e nenhuma escrita acontece', async () => {
    const backend = quotaBackend(1);
    const h = harness(outbackSeed(), backend);
    const plan = await planSiblings(h);
    const mark = h.world.log.length;
    expect(() => h.accept(plan)).toThrow(WizardStorageError);
    expect(h.storage().listOperations()).toEqual([]);
    // sem operação persistida o wizard não chama apply(): zero requisições além do dry run
    expect(h.world.log.length).toBe(mark);
    expect(countMutations(h.world)).toBe(0);
  });

  it('armazenamento cheio NO MEIO da gravação ⇒ para antes da próxima mutação, restaura o MQTT e exporta o diário', async () => {
    // gravações de operação: 1 = aceite; a 9ª falha no meio do lote
    const backend = quotaBackend(9);
    const h = harness(outbackSeed(), backend);
    const op = h.accept(await planSiblings(h));
    const storage = h.storage();
    let failedAt = -1;
    const result = await h.provisioner().apply(op, () => undefined, (o) => {
      try {
        storage.saveOperation(o);
      } catch (err) {
        if (failedAt < 0) failedAt = h.world.log.length;
        throw err;
      }
    });
    expect(result.outcome).toBe('storage-stop');
    expect(failedAt).toBeGreaterThan(0);
    // depois da falha de armazenamento, a ÚNICA mutação é a retomada do MQTT
    expect(h.world.log.slice(failedAt).filter((l) => l.mutation).map((l) => l.op)).toEqual(['central.setMqtt']);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(result.op.centrals[CENTRAL_ID].mqtt.restoreRequired).toBe(false);
    // o diário em memória corresponde ao que existe de fato
    const created = result.op.plan.filter((p) => result.op.items[p.itemKey].gcdr.state === 'created').map((p) => p.name);
    expect(h.world.gcdr.devices.filter((d) => d.metadata.provisioningBatchId === op.batchId).map((d) => d.name)).toEqual(created);
    expect(created.length).toBeGreaterThan(0);
    expect(created.length).toBeLessThan(3);
    // exportação: plano congelado + diário, sem segredos
    const json = exportOperationJson(result.op);
    expect(JSON.parse(json).plan).toHaveLength(3);
    expect(json).not.toMatch(/token|secret|password|authorization|bearer/i);

    // com o armazenamento de volta, a retomada parte do diário exportado e termina sem duplicar
    backend.heal();
    const s2 = h.storage();
    const resumed = await h.provisioner().apply(result.op, () => undefined, (o) => s2.saveOperation(o));
    expect(resumed.outcome).toBe('done');
    expect(deviceNames(h.world)).toEqual({ gcdr: ALL_NAMES, ingestion: ALL_NAMES, tb: ALL_NAMES, central: ALL_NAMES });
    expectFrozenState(h, resumed.op);
  });

  it('falha confirmada no TB do item 2 de 3: item 1 concluído, item 2 em andamento, item 3 planejado; nada é apagado', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h));
    const storage = h.storage();
    const result = await h.provisioner([{ op: 'tb.createDevice', mode: 'reject', match: '3F SMG_L501_3' }]).apply(op, () => undefined, (o) => storage.saveOperation(o));
    expect(result.outcome).toBe('partial');
    expect(result.op.items['sibling-1'].status).toBe('done');
    expect(result.op.items['sibling-2']).toMatchObject({ status: 'in-progress', gcdr: { state: 'created' }, ingestion: { state: 'created' }, tb: { state: 'absent' } });
    expect(result.op.items['sibling-3'].status).toBe('planned');
    expect(deviceNames(h.world).central).toEqual(['3F SMG_L400', '3F SMG_L501', '3F SMG_L501_2']); // a central recebe o item completo
    expect(h.world.gcdr.devices.map((d) => d.name)).toContain('3F SMG_L501_3'); // sem rollback automático
    expect(result.devices.map((d) => d.itemKey)).toEqual(['sibling-1']);
    expect(result.pending.map((p) => [p.itemKey, p.status])).toEqual([['sibling-2', 'in-progress'], ['sibling-3', 'planned']]);
    expect(storage.getOperation(op.batchId)).toBeTruthy();

    const retry = await h.provisioner().apply(storage.getOperation(op.batchId)!, () => undefined, (o) => storage.saveOperation(o));
    expect(retry.outcome).toBe('done');
    expect(retry.devices.map((d) => d.itemKey)).toEqual(['sibling-2', 'sibling-3']); // só os concluídos NESTA tentativa
    expect(retry.op.announced).toEqual(['sibling-1', 'sibling-2', 'sibling-3']);
    expectFrozenState(h, retry.op);
    expect(deviceNames(h.world).gcdr).toEqual(ALL_NAMES);
  });

  it('TB interrompido entre o POST e os atributos ⇒ a retomada acha o device pelo marcador e completa', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h, 1));
    const s1 = h.storage();
    await expect(
      h.provisioner([{ op: 'tb.deviceAttrs', mode: 'halt-before-commit' }]).apply(op, () => undefined, (o) => s1.saveOperation(o))
    ).rejects.toBeInstanceOf(SimHalt);
    const orphan = h.world.tb.devices.find((d) => d.name === '3F SMG_L501_2')!;
    expect(orphan.attrs).toEqual({});
    expect(orphan.additionalInfo.provisioningItemKey).toBe('sibling-1'); // o marcador nasceu com o device
    const saved = h.storage().getOperation(op.batchId)!;
    expect(saved.items['sibling-1'].tb).toMatchObject({ state: 'created', id: orphan.id, completion: 'attrs' });
    const s2 = h.storage();
    const result = await h.provisioner().apply(saved, () => undefined, (o) => s2.saveOperation(o));
    expect(result.outcome).toBe('done');
    expect(h.world.tb.devices.filter((d) => d.name === '3F SMG_L501_2')).toHaveLength(1);
    expectFrozenState(h, result.op);
  });

  it('central aceita só parte do POST e responde erro ⇒ só os slaves ausentes são reenviados', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h));
    const storage = h.storage();
    const result = await h.provisioner([{ op: 'central.provision', mode: 'partial', match: CENTRAL_ID }]).apply(op, () => undefined, (o) => storage.saveOperation(o));
    expect(result.outcome).toBe('done');
    expect(deviceNames(h.world)).toEqual({ gcdr: ALL_NAMES, ingestion: ALL_NAMES, tb: ALL_NAMES, central: ALL_NAMES });
    expectFrozenState(h, result.op);
    expect(result.op.centrals[CENTRAL_ID].provision.attempts).toBe(2);
  });

  it('central fora após o aceite ⇒ "Parcial — central pendente"; a nova tentativa não recria nada em GCDR/Ingestion/TB', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h, 2));
    const storage = h.storage();
    const result = await h.provisioner([{ op: 'central.provision', mode: 'reject', match: CENTRAL_ID, times: 3 }]).apply(op, () => undefined, (o) => storage.saveOperation(o));
    expect(result.outcome).toBe('partial');
    expect(result.message).toMatch(/Parcial — central pendente/);
    expect(result.op.items['sibling-1']).toMatchObject({ status: 'in-progress', central: { state: 'absent' }, tb: { completion: 'done' } });
    const snapshot = JSON.stringify({ tb: h.world.tb, gcdr: h.world.gcdr, ing: h.world.ingestion });
    const retry = await h.provisioner().apply(storage.getOperation(op.batchId)!, () => undefined, (o) => storage.saveOperation(o));
    expect(retry.outcome).toBe('done');
    expect(JSON.stringify({ tb: h.world.tb, gcdr: h.world.gcdr, ing: h.world.ingestion })).toBe(snapshot);
    expectFrozenState(h, retry.op);
  });

  it('MQTT Sync já pausado por outro processo ⇒ recusa começar ("central em uso"), zero escritas, segue retomável', async () => {
    const h = harness();
    const plan = await planSiblings(h);
    const op = h.accept(plan);
    h.world.centrals[CENTRAL_ID].mqtt = 'disable'; // outro lote / Pre-Setup pausou depois do dry run
    const storage = h.storage();
    const mark = h.world.log.length;
    const result = await h.provisioner().apply(op, () => undefined, (o) => storage.saveOperation(o));
    expect(result.outcome).toBe('conflict');
    expect(result.message).toBe('MQTT Sync desta central já está pausado por outro processo. Aguarde e tente de novo.');
    expect(countMutations(h.world, mark)).toBe(0);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('disable'); // não mexe na pausa de quem não é dono
    expect(Object.values(result.op.items).every((j) => j.status === 'planned')).toBe(true);
    h.world.centrals[CENTRAL_ID].mqtt = 'enable';
    const retry = await h.provisioner().apply(storage.getOperation(op.batchId)!, () => undefined, (o) => storage.saveOperation(o));
    expect(retry.outcome).toBe('done');
    expectFrozenState(h, retry.op);
  });

  it('slaveId congelado tomado na releitura ⇒ conflito sem escrita; itens sem efeito ficam replanejáveis', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h, 2));
    h.world.centrals[CENTRAL_ID].slaves.push({ id: 323, name: 'Medidor de outro processo', addr_low: 99, addr_high: 248 });
    const storage = h.storage();
    const mark = h.world.log.length;
    const result = await h.provisioner().apply(op, () => undefined, (o) => storage.saveOperation(o));
    expect(result.outcome).toBe('conflict');
    expect(result.replannable).toEqual(['sibling-1']);
    expect(countMutations(h.world, mark)).toBe(0);
    expect(h.world.centrals[CENTRAL_ID].slaves.find((s) => s.id === 323)?.name).toBe('Medidor de outro processo'); // nada sobrescrito
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
  });

  it('retomar uma operação de outro shopping é bloqueado', async () => {
    const h = harness();
    const op = h.accept(await planSiblings(h, 1));
    const { createSimulatedAddDeviceProvisioner } = await import('../../../../src/components/premium-modals/add-device-wizard');
    const other = createSimulatedAddDeviceProvisioner({ world: h.world, activeCustomerTbId: () => 'fake-outro-shopping' });
    const storage = h.storage();
    const mark = h.world.log.length;
    const result = await other.apply(op, () => undefined, (o) => storage.saveOperation(o));
    expect(result.outcome).toBe('blocked');
    expect(result.message).toMatch(/pertence a outro shopping \(Shopping Fictício\)/);
    expect(countMutations(h.world, mark)).toBe(0);
  });
});
