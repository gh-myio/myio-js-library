// RFC-0244 Slice D — "Desfazer lote" sobre o provisioner SIMULADO (mundo em memória, falhas injetadas).
// Nenhum teste toca a rede; ids, nomes e prefixos são fictícios. As asserções conferem ESTADO do mundo.
import { describe, expect, it } from 'vitest';
import {
  isOperationComplete,
  isUndoPending,
  operationBadge,
  operationCanUndo,
  undoItemNeedsManual,
} from '../../../../src/components/premium-modals/add-device-wizard';
import type {
  OperationRecord,
  SimFailure,
  SimWorld,
  UndoBatchPlan,
  WizardStepEvent,
} from '../../../../src/components/premium-modals/add-device-wizard';
import { CENTRAL_ID, harness, newAssetInput, siblingInputs, type Harness } from './fixtures';

const A = '3F SMG_L501_2';
const B = '3F SMG_L501_3';

/** Lote gravado por inteiro: `n` irmãos no asset existente, ou 1 medidor num asset NOVO. */
async function recorded(kind: 'siblings' | 'new-asset' = 'siblings', n = 2, h: Harness = harness()) {
  const p = h.provisioner();
  const ctx = await p.context();
  const inputs = kind === 'siblings' ? siblingInputs(ctx, n) : [newAssetInput(ctx, 'L777', 'new-1')];
  const plan = await p.plan(inputs, 'fake-draft-1');
  expect(plan.ok).toBe(true);
  const accepted = h.accept(plan, 'fake-batch-1');
  const result = await h.provisioner().apply(accepted, () => undefined, (o) => h.storage().saveOperation(o));
  expect(result.outcome).toBe('done');
  return { h, op: h.storage().getOperation('fake-batch-1')! };
}

const accept = (plan: UndoBatchPlan) => ({ plan, acceptedAt: '2026-01-02T00:00:00.000Z', acceptedBy: 'operador@exemplo.invalid' });
const saved = (h: Harness) => h.storage().getOperation('fake-batch-1')!;
const mutationsFrom = (w: SimWorld, from: number) => w.log.slice(from).filter((l) => l.mutation).map((l) => l.op);

async function undoNow(h: Harness, op: OperationRecord, failures: SimFailure[] = [], events: WizardStepEvent[] = []) {
  const plan = await h.provisioner().planUndo!(op);
  const result = await h.provisioner(failures).undo!(op, accept(plan), (e) => events.push(e), (o) => h.storage().saveOperation(o));
  return { plan, result };
}
const resume = (h: Harness, failures: SimFailure[] = []) => h.provisioner(failures).undo!(saved(h), null, () => undefined, (o) => h.storage().saveOperation(o));

/** Onde cada device do lote ainda existe (o Ingestion só conta registros NÃO removidos logicamente). */
function where(w: SimWorld, name: string) {
  return {
    gcdr: w.gcdr.devices.some((d) => d.name === name),
    ingestion: w.ingestion.devices.some((d) => d.name === name && !d.isDeleted),
    tb: w.tb.devices.some((d) => d.name === name),
    central: w.centrals[CENTRAL_ID].slaves.some((s) => s.name === name),
  };
}
const EVERYWHERE = { gcdr: true, ingestion: true, tb: true, central: true };
const NOWHERE = { gcdr: false, ingestion: false, tb: false, central: false };

describe('plano de desfazer (dry run)', () => {
  it('só lê: zero mutações; lista o que seria removido, por recurso', async () => {
    const { h, op } = await recorded();
    expect(operationCanUndo(op)).toBe(true);
    const from = h.world.log.length;
    const plan = await h.provisioner().planUndo!(op);
    expect(mutationsFrom(h.world, from)).toEqual([]);
    expect(plan.ok).toBe(true);
    expect(plan.blockers).toEqual([]);
    expect(plan.items.map((i) => [i.name, i.action])).toEqual([[A, 'remove'], [B, 'remove']]);
    plan.items.forEach((i) => expect(Object.values(i.systems).map((s) => s.verdict)).toEqual(['remove', 'remove', 'remove', 'remove']));
    expect(plan.centrals).toEqual([{ id: CENTRAL_ID, name: 'Central SMG-LOJAS', online: true, mqtt: 'enable', slavesToRemove: 2 }]);
    expect(plan.assets).toEqual([]); // o asset já existia: não é do lote
    expect(where(h.world, A)).toEqual(EVERYWHERE);
  });

  it('central offline ou MQTT pausado por outro processo ⇒ blocker, nada removível', async () => {
    const { h, op } = await recorded();
    h.world.centrals[CENTRAL_ID].online = false;
    const offline = await h.provisioner().planUndo!(op);
    expect(offline.ok).toBe(false);
    expect(offline.blockers.join(' ')).toMatch(/inacessível/);
    expect(offline.items.every((i) => i.action === 'blocked')).toBe(true);

    h.world.centrals[CENTRAL_ID].online = true;
    h.world.centrals[CENTRAL_ID].mqtt = 'disable';
    const paused = await h.provisioner().planUndo!(op);
    expect(paused.ok).toBe(false);
    expect(paused.blockers.join(' ')).toMatch(/pausado por outro processo/);
  });

  it('item resolvido manualmente ou com estado não confirmado ⇒ recusado (nunca removido)', async () => {
    const { h, op } = await recorded();
    op.items['sibling-1'].status = 'resolved-manually';
    op.items['sibling-2'].tb = { ...op.items['sibling-2'].tb, state: 'inconclusive' };
    const plan = await h.provisioner().planUndo!(op);
    expect(plan.items.map((i) => i.action)).toEqual(['refuse', 'refuse']);
    expect(plan.items[0].reason).toMatch(/resolvido manualmente/);
    expect(plan.items[1].reason).toMatch(/Verificar de novo/);
    expect(plan.ok).toBe(false);
    expect(plan.blockers.join(' ')).toMatch(/nada deste lote/i);
  });

  it('dashboard de outro shopping ⇒ bloqueado', async () => {
    const { h, op } = await recorded();
    const plan = await h.provisioner().planUndo!({ ...op, customerTB_ID: 'fake-outro-customer' });
    expect(plan.ok).toBe(false);
    expect(plan.blockers[0]).toMatch(/outro shopping/);
  });

  it('sem plano aceito (ou com plano inválido), `undo` não remove nada', async () => {
    const { h, op } = await recorded();
    const from = h.world.log.length;
    const r = await h.provisioner().undo!(op, null, () => undefined, () => undefined);
    expect(r.outcome).toBe('blocked');
    const invalid: UndoBatchPlan = { batchId: op.batchId, ok: false, blockers: ['x'], warnings: [], items: [], assets: [], centrals: [] };
    expect((await h.provisioner().undo!(op, accept(invalid), () => undefined, () => undefined)).outcome).toBe('blocked');
    const good = await h.provisioner().planUndo!(op);
    const other = await h.provisioner().undo!(op, accept({ ...good, batchId: 'outro-lote' }), () => undefined, () => undefined);
    expect(other.outcome).toBe('blocked');
    expect(mutationsFrom(h.world, from)).toEqual([]);
  });
});

describe('desfazer — caminho feliz', () => {
  it('remove só os devices do lote, retoma o MQTT e deixa a operação arquivável', async () => {
    const { h, op } = await recorded();
    const events: WizardStepEvent[] = [];
    const { result } = await undoNow(h, op, [], events);
    expect(result.outcome).toBe('undone');
    expect(where(h.world, A)).toEqual(NOWHERE);
    expect(where(h.world, B)).toEqual(NOWHERE);
    // o que NÃO é do lote fica intacto
    expect(where(h.world, '3F SMG_L501')).toEqual(EVERYWHERE);
    expect(where(h.world, '3F SMG_L400')).toEqual(EVERYWHERE);
    expect(h.world.centrals[CENTRAL_ID].slaves.map((s) => s.id).sort()).toEqual([321, 322]);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(result.removed.map((r) => r.name)).toEqual([A, B]);
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.undo === true)).toBe(true);

    const final = saved(h);
    expect(final.undo!.acceptedBy).toBe('operador@exemplo.invalid');
    expect(Object.values(final.undo!.items).map((i) => [i.status, i.central.state, i.tb.state, i.ingestion.state, i.gcdr.state])).toEqual([
      ['undone', 'removed', 'removed', 'removed', 'removed'],
      ['undone', 'removed', 'removed', 'removed', 'removed'],
    ]);
    expect(final.centrals[CENTRAL_ID].mqtt).toMatchObject({ restoreRequired: false, pausedByUs: false });
    expect(isUndoPending(final)).toBe(false);
    expect(isOperationComplete(final)).toBe(true);
    expect(operationBadge(final)).toBe('Lote desfeito — arquivar');
    expect(operationCanUndo(final)).toBe(false);
    expect(h.storage().archiveOperation('fake-batch-1')).toBe(true);
  });

  it('central PRIMEIRO e conferida: nenhum DELETE antes de o slave sumir de /api/state', async () => {
    const { h, op } = await recorded();
    const from = h.world.log.length;
    await undoNow(h, op);
    const log = h.world.log.slice(from).map((l) => l.op);
    const removal = log.indexOf('central.removeSlaves');
    const firstDelete = log.findIndex((o) => /\.deleteDevice$/.test(o));
    expect(removal).toBeGreaterThan(-1);
    expect(firstDelete).toBeGreaterThan(removal);
    // a pausa do MQTT vem antes da remoção, e há uma leitura do estado entre a remoção e o primeiro DELETE
    expect(log.indexOf('central.setMqtt')).toBeLessThan(removal);
    expect(log.slice(removal + 1, firstDelete)).toContain('central.state');
    // por item: ThingsBoard → Ingestion → GCDR
    expect(log.filter((o) => /\.deleteDevice$/.test(o))).toEqual(['tb.deleteDevice', 'ingestion.deleteDevice', 'gcdr.deleteDevice', 'tb.deleteDevice', 'ingestion.deleteDevice', 'gcdr.deleteDevice']);
  });

  it('a central não removeu o slave (versão que ignora `remove`) ⇒ NENHUM registro é apagado', async () => {
    const { h, op } = await recorded();
    h.world.centrals[CENTRAL_ID].ignoresRemove = true;
    const from = h.world.log.length;
    const { result } = await undoNow(h, op);
    expect(result.outcome).toBe('partial');
    expect(where(h.world, A)).toEqual(EVERYWHERE);
    expect(where(h.world, B)).toEqual(EVERYWHERE);
    expect(mutationsFrom(h.world, from).filter((o) => /delete/.test(o))).toEqual([]);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(result.items.every((i) => i.status === 'pending' && /continua no estado/.test(i.reason || ''))).toBe(true);
    expect(operationBadge(saved(h))).toBe('Desfazer parcial — retomar');
    expect(h.storage().archiveOperation('fake-batch-1')).toBe(false);

    // central corrigida ⇒ a retomada conclui, sem novo aceite
    h.world.centrals[CENTRAL_ID].ignoresRemove = false;
    expect((await resume(h)).outcome).toBe('undone');
    expect(where(h.world, A)).toEqual(NOWHERE);
  });

  it('idempotente: retomar um desfazer concluído não emite nenhuma mutação', async () => {
    const { h, op } = await recorded();
    await undoNow(h, op);
    const from = h.world.log.length;
    const again = await resume(h);
    expect(again.outcome).toBe('undone');
    expect(again.removed).toEqual([]);
    expect(mutationsFrom(h.world, from)).toEqual([]);
  });

  it('depois do aceite do desfazer, a gravação do lote não pode ser retomada', async () => {
    const { h, op } = await recorded();
    await undoNow(h, op);
    const from = h.world.log.length;
    const r = await h.provisioner().apply(saved(h), () => undefined, (o) => h.storage().saveOperation(o));
    expect(r.outcome).toBe('blocked');
    expect(r.message).toMatch(/desfazer deste lote já foi aceito/);
    expect(mutationsFrom(h.world, from)).toEqual([]);
    expect(where(h.world, A)).toEqual(NOWHERE);
  });
});

describe('desfazer — posse por recurso (recusa)', () => {
  it('marcador do lote alterado no GCDR ⇒ o item inteiro fica como está; o outro item é desfeito', async () => {
    const { h, op } = await recorded();
    h.world.gcdr.devices.find((d) => d.name === A)!.metadata.provisioningBatchId = 'outro-lote';
    const { plan, result } = await undoNow(h, op);
    expect(plan.items.map((i) => i.action)).toEqual(['refuse', 'remove']);
    expect(plan.items[0].reason).toMatch(/GCDR: não tem \(mais\) o marcador deste lote/);
    expect(result.outcome).toBe('undone-with-refusals');
    expect(where(h.world, A)).toEqual(EVERYWHERE);
    expect(where(h.world, B)).toEqual(NOWHERE);
    const final = saved(h);
    expect(final.undo!.items['sibling-1']).toMatchObject({ status: 'refused', central: { state: 'refused' }, tb: { state: 'refused' } });
    // item recusado sem ter sido tocado e que estava concluído: continua um device válido ⇒ a operação fecha
    expect(undoItemNeedsManual(final, 'sibling-1')).toBe(false);
    expect(isOperationComplete(final)).toBe(true);
    expect(operationBadge(final)).toBe('Desfazer concluído (itens mantidos) — arquivar');
  });

  it('telemetria presente no ThingsBoard ⇒ recusado', async () => {
    const { h, op } = await recorded();
    h.world.tb.devices.find((d) => d.name === A)!.telemetryKeys = ['consumption'];
    const { plan, result } = await undoNow(h, op);
    expect(plan.items[0]).toMatchObject({ action: 'refuse' });
    expect(plan.items[0].reason).toMatch(/já recebeu telemetria/);
    expect(result.outcome).toBe('undone-with-refusals');
    expect(where(h.world, A)).toEqual(EVERYWHERE);
  });

  it('slave reatribuído na central ⇒ recusado: nem o slave nem os registros são tocados', async () => {
    const { h, op } = await recorded();
    h.world.centrals[CENTRAL_ID].slaves.find((s) => s.name === A)!.name = '3F OUTRO_MEDIDOR';
    const { plan, result } = await undoNow(h, op);
    expect(plan.items[0].reason).toMatch(/agora é de "3F OUTRO_MEDIDOR"/);
    expect(result.outcome).toBe('undone-with-refusals');
    expect(h.world.centrals[CENTRAL_ID].slaves.some((s) => s.name === '3F OUTRO_MEDIDOR')).toBe(true);
    expect(where(h.world, A)).toMatchObject({ gcdr: true, ingestion: true, tb: true });
    expect(where(h.world, B)).toEqual(NOWHERE);
  });

  it('nunca por nome: device recriado com o MESMO nome (outro id, sem marcador) não é tocado', async () => {
    const { h, op } = await recorded();
    const tb = h.world.tb.devices;
    const old = tb.find((d) => d.name === A)!;
    tb.splice(tb.indexOf(old), 1);
    tb.push({ ...old, id: 'sim-tb-dev-recriado', additionalInfo: {} });
    const { plan, result } = await undoNow(h, op);
    expect(plan.items[0].systems.tb.verdict).toBe('gone'); // o id do lote já não existe
    expect(result.outcome).toBe('undone');
    expect(h.world.tb.devices.some((d) => d.id === 'sim-tb-dev-recriado')).toBe(true);
    expect(where(h.world, A)).toEqual({ gcdr: false, ingestion: false, tb: true, central: false });
  });

  it('algo mudou ENTRE o aceite e a execução ⇒ recusado na hora, sem remover o slave', async () => {
    const { h, op } = await recorded();
    const plan = await h.provisioner().planUndo!(op);
    expect(plan.items.map((i) => i.action)).toEqual(['remove', 'remove']);
    h.world.tb.devices.find((d) => d.name === A)!.telemetryKeys = ['power'];
    const result = await h.provisioner().undo!(op, accept(plan), () => undefined, (o) => h.storage().saveOperation(o));
    expect(result.outcome).toBe('undone-with-refusals');
    expect(where(h.world, A)).toEqual(EVERYWHERE);
    expect(result.items[0].reason).toMatch(/nada deste item foi removido/);
  });

  it('a retomada nunca amplia o aceite: item recusado no plano continua intocado mesmo se voltar a conferir', async () => {
    const { h, op } = await recorded();
    const dev = h.world.tb.devices.find((d) => d.name === A)!;
    dev.telemetryKeys = ['consumption'];
    await undoNow(h, op);
    dev.telemetryKeys = [];
    const from = h.world.log.length;
    const again = await resume(h);
    expect(again.outcome).toBe('undone-with-refusals');
    expect(mutationsFrom(h.world, from)).toEqual([]);
    expect(where(h.world, A)).toEqual(EVERYWHERE);
  });

  it('recusa no meio (registro alterado depois de o slave sair) ⇒ para o item e exige resolução manual', async () => {
    const { h, op } = await recorded('siblings', 1);
    const first = (await undoNow(h, op, [{ op: 'ingestion.deleteDevice', mode: 'lost-before-commit' }])).result;
    expect(first.outcome).toBe('partial');
    expect(where(h.world, A)).toEqual({ gcdr: true, ingestion: true, tb: false, central: false });
    // alguém altera o registro do Ingestion por fora antes da retomada
    h.world.ingestion.devices.find((d) => d.name === A)!.slaveId = 999;
    const second = await resume(h);
    expect(second.outcome).toBe('undone-with-refusals');
    expect(second.items[0].reason).toMatch(/JÁ foi removida; conferir manualmente/);
    expect(where(h.world, A)).toMatchObject({ gcdr: true, ingestion: true });
    const final = saved(h);
    expect(undoItemNeedsManual(final, 'sibling-1')).toBe(true);
    expect(isOperationComplete(final)).toBe(false);
    expect(operationBadge(final)).toBe('Desfazer com itens a conferir manualmente');
  });
});

describe('desfazer — retomada, resposta perdida e recurso que já não existe', () => {
  it('aba fechada logo após apagar no ThingsBoard ⇒ a retomada conclui sem repetir o que já foi feito', async () => {
    const { h, op } = await recorded();
    const plan = await h.provisioner().planUndo!(op);
    const dying = h.provisioner([{ op: 'tb.deleteDevice', mode: 'halt-after-commit', match: A }]);
    await expect(dying.undo!(op, accept(plan), () => undefined, (o) => h.storage().saveOperation(o))).rejects.toThrow(/interrompido/);
    // o processo morreu: o TB já apagou, o resto não; o MQTT ficou pausado e o diário registra a intenção
    expect(where(h.world, A)).toEqual({ gcdr: true, ingestion: true, tb: false, central: false });
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('disable');
    const mid = saved(h);
    expect(mid.undo!.items['sibling-1'].tb.state).toBe('removing');
    expect(mid.undo!.items['sibling-1'].central.state).toBe('removed');
    expect(mid.centrals[CENTRAL_ID].mqtt).toMatchObject({ restoreRequired: true, pausedByUs: true });
    expect(isUndoPending(mid)).toBe(true);
    expect(operationBadge(mid)).toBe('Desfazer parcial — retomar');

    const from = h.world.log.length;
    const done = await resume(h);
    expect(done.outcome).toBe('undone');
    expect(where(h.world, A)).toEqual(NOWHERE);
    expect(where(h.world, B)).toEqual(NOWHERE);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    // o TB do primeiro item não é apagado de novo; a central não recebe nova remoção (os slaves já saíram)
    const muts = mutationsFrom(h.world, from);
    expect(muts.filter((o) => o === 'tb.deleteDevice')).toHaveLength(1);
    expect(muts).not.toContain('central.removeSlaves');
    expect(saved(h).undo!.items['sibling-1'].tb.state).toBe('removed');
    expect(saved(h).undo!.attempts).toBe(2);
  });

  it('aba fechada logo após a central remover os slaves ⇒ a retomada confere e segue', async () => {
    const { h, op } = await recorded();
    const plan = await h.provisioner().planUndo!(op);
    const dying = h.provisioner([{ op: 'central.removeSlaves', mode: 'halt-after-commit' }]);
    await expect(dying.undo!(op, accept(plan), () => undefined, (o) => h.storage().saveOperation(o))).rejects.toThrow();
    expect(saved(h).undo!.items['sibling-1'].central.state).toBe('removing');
    expect(where(h.world, A)).toEqual({ gcdr: true, ingestion: true, tb: true, central: false });
    const done = await resume(h);
    expect(done.outcome).toBe('undone');
    expect(saved(h).undo!.items['sibling-1'].central.state).toBe('removed');
    expect(where(h.world, A)).toEqual(NOWHERE);
  });

  it('aba fechada ANTES de qualquer remoção ⇒ a retomada faz tudo', async () => {
    const { h, op } = await recorded();
    const plan = await h.provisioner().planUndo!(op);
    const dying = h.provisioner([{ op: 'central.removeSlaves', mode: 'halt-before-commit' }]);
    await expect(dying.undo!(op, accept(plan), () => undefined, (o) => h.storage().saveOperation(o))).rejects.toThrow();
    expect(where(h.world, A)).toEqual(EVERYWHERE);
    expect((await resume(h)).outcome).toBe('undone');
    expect(where(h.world, A)).toEqual(NOWHERE);
  });

  it('resposta perdida APÓS apagar ⇒ a releitura confirma e o item conclui', async () => {
    const { h, op } = await recorded();
    const { result } = await undoNow(h, op, [
      { op: 'gcdr.deleteDevice', mode: 'lost-after-commit', match: A },
      { op: 'central.removeSlaves', mode: 'lost-after-commit' },
      { op: 'ingestion.deleteDevice', mode: 'lost-after-commit', match: B },
    ]);
    expect(result.outcome).toBe('undone');
    expect(where(h.world, A)).toEqual(NOWHERE);
    expect(where(h.world, B)).toEqual(NOWHERE);
  });

  it('resposta perdida SEM apagar ⇒ para (fail-fast), nada é dado como removido; a retomada conclui', async () => {
    const { h, op } = await recorded();
    const { result } = await undoNow(h, op, [{ op: 'ingestion.deleteDevice', mode: 'lost-before-commit', match: A }]);
    expect(result.outcome).toBe('partial');
    expect(where(h.world, A)).toEqual({ gcdr: true, ingestion: true, tb: false, central: false });
    // fail-fast: o segundo item não teve registros apagados (o slave dele já tinha saído com o do primeiro)
    expect(where(h.world, B)).toEqual({ gcdr: true, ingestion: true, tb: true, central: false });
    expect(saved(h).undo!.items['sibling-1'].ingestion.state).toBe('pending');
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect((await resume(h)).outcome).toBe('undone');
    expect(where(h.world, B)).toEqual(NOWHERE);
  });

  it('leitura de conferência falhando ⇒ nada é apagado às cegas', async () => {
    const { h, op } = await recorded();
    const plan = await h.provisioner().planUndo!(op);
    const from = h.world.log.length;
    const r = await h.provisioner([{ op: 'gcdr.getDevice', mode: 'lost-before-commit', times: 99 }]).undo!(op, accept(plan), () => undefined, (o) => h.storage().saveOperation(o));
    expect(r.outcome).toBe('partial');
    expect(mutationsFrom(h.world, from)).toEqual([]);
    expect(where(h.world, A)).toEqual(EVERYWHERE);
  });

  it('recurso que já não existe conta como feito', async () => {
    const { h, op } = await recorded();
    const g = h.world.gcdr.devices;
    g.splice(g.findIndex((d) => d.name === A), 1);
    const c = h.world.centrals[CENTRAL_ID];
    c.slaves = c.slaves.filter((s) => s.name !== B);
    const from = h.world.log.length;
    const { plan, result } = await undoNow(h, op);
    expect(plan.items[0].systems.gcdr.verdict).toBe('gone');
    expect(plan.items[1].systems.central.verdict).toBe('gone');
    expect(result.outcome).toBe('undone');
    expect(where(h.world, A)).toEqual(NOWHERE);
    expect(where(h.world, B)).toEqual(NOWHERE);
    expect(mutationsFrom(h.world, from).filter((o) => o === 'gcdr.deleteDevice')).toHaveLength(1);
    expect(saved(h).undo!.items['sibling-1'].gcdr.state).toBe('gone');
    expect(saved(h).undo!.items['sibling-2'].central.state).toBe('gone');
  });

  it('central aceita só parte da remoção ⇒ a nova rodada remove o restante (só o que continua nosso)', async () => {
    const { h, op } = await recorded();
    const from = h.world.log.length;
    const { result } = await undoNow(h, op, [{ op: 'central.removeSlaves', mode: 'partial' }]);
    expect(result.outcome).toBe('undone');
    expect(mutationsFrom(h.world, from).filter((o) => o === 'central.removeSlaves')).toHaveLength(2);
    expect(h.world.centrals[CENTRAL_ID].slaves.map((s) => s.id).sort()).toEqual([321, 322]);
  });

  it('armazenamento falhando ⇒ para ANTES de remover (a intenção não pôde ser gravada) e retoma o MQTT', async () => {
    const { h, op } = await recorded();
    const plan = await h.provisioner().planUndo!(op);
    const from = h.world.log.length;
    let writes = 0;
    const r = await h.provisioner().undo!(op, accept(plan), () => undefined, (o) => {
      writes += 1;
      // falha exatamente na gravação da intenção de remover os slaves
      if (writes >= 5) throw new Error('QuotaExceededError (simulado)');
      h.storage().saveOperation(o);
    });
    expect(r.outcome).toBe('storage-stop');
    expect(mutationsFrom(h.world, from).filter((o) => /delete|removeSlaves/.test(o))).toEqual([]);
    expect(where(h.world, A)).toEqual(EVERYWHERE);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
  });
});

describe('desfazer — guarda do MQTT', () => {
  it('não foi possível pausar ⇒ nada é removido e o ENABLE é tentado', async () => {
    const { h, op } = await recorded();
    const from = h.world.log.length;
    const { result } = await undoNow(h, op, [{ op: 'central.setMqtt', mode: 'reject' }]);
    expect(result.outcome).toBe('partial');
    expect(mutationsFrom(h.world, from).filter((o) => /delete|removeSlaves/.test(o))).toEqual([]);
    expect(where(h.world, A)).toEqual(EVERYWHERE);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(saved(h).centrals[CENTRAL_ID].mqtt.restoreRequired).toBe(false);
  });

  it('MQTT pausado por outro processo no momento da execução ⇒ nada é removido, e a pausa alheia fica', async () => {
    const { h, op } = await recorded();
    const plan = await h.provisioner().planUndo!(op);
    h.world.centrals[CENTRAL_ID].mqtt = 'disable';
    const from = h.world.log.length;
    const r = await h.provisioner().undo!(op, accept(plan), () => undefined, (o) => h.storage().saveOperation(o));
    expect(r.outcome).toBe('partial');
    expect(mutationsFrom(h.world, from)).toEqual([]);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('disable');
    expect(r.items[0].reason).toMatch(/pausado por outro processo/);
  });

  it('retomada do MQTT falhou ⇒ fica a obrigação; a próxima retomada reativa', async () => {
    const { h, op } = await recorded();
    const { result } = await undoNow(h, op, [{ op: 'central.setMqtt', mode: 'lost-before-commit', skip: 1 }]);
    expect(where(h.world, A)).toEqual(NOWHERE);
    expect(result.mqttRestoreFailed).toEqual([CENTRAL_ID]);
    expect(result.outcome).toBe('partial');
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('disable');
    expect(isOperationComplete(saved(h))).toBe(false);
    const again = await resume(h);
    expect(again.outcome).toBe('undone');
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
  });

  it('central offline na execução ⇒ nenhum registro é apagado (a central vem primeiro)', async () => {
    const { h, op } = await recorded();
    const plan = await h.provisioner().planUndo!(op);
    h.world.centrals[CENTRAL_ID].online = false;
    const from = h.world.log.length;
    const r = await h.provisioner().undo!(op, accept(plan), () => undefined, (o) => h.storage().saveOperation(o));
    expect(r.outcome).toBe('partial');
    expect(mutationsFrom(h.world, from)).toEqual([]);
    h.world.centrals[CENTRAL_ID].online = true;
    expect((await resume(h)).outcome).toBe('undone');
  });
});

describe('desfazer — a central é conferida em TODA tentativa', () => {
  it('retomada com o slave já removido, mas a central offline ⇒ nenhum registro é apagado até ela responder', async () => {
    const { h, op } = await recorded();
    // 1ª tentativa: os slaves saem, o ThingsBoard do primeiro item falha (para tudo)
    await undoNow(h, op, [{ op: 'tb.deleteDevice', mode: 'lost-before-commit', match: A }]);
    expect(saved(h).undo!.items['sibling-1'].central.state).toBe('removed');
    expect(where(h.world, A)).toEqual({ gcdr: true, ingestion: true, tb: true, central: false });

    h.world.centrals[CENTRAL_ID].online = false;
    const from = h.world.log.length;
    const blocked = await resume(h);
    expect(blocked.outcome).toBe('partial');
    expect(mutationsFrom(h.world, from)).toEqual([]);
    expect(blocked.items[0].reason).toMatch(/inacessível/);

    h.world.centrals[CENTRAL_ID].online = true;
    expect((await resume(h)).outcome).toBe('undone');
    expect(where(h.world, A)).toEqual(NOWHERE);
  });

  it('slave que voltou a aparecer na central (mesma identidade) sai de novo ANTES dos registros', async () => {
    const { h, op } = await recorded('siblings', 1);
    await undoNow(h, op, [{ op: 'tb.deleteDevice', mode: 'lost-before-commit' }]);
    const p = op.plan[0];
    h.world.centrals[CENTRAL_ID].slaves.push({ id: p.slaveId, name: p.name, addr_low: p.addrLow, addr_high: p.addrHigh });
    const from = h.world.log.length;
    const done = await resume(h);
    expect(done.outcome).toBe('undone');
    const log = h.world.log.slice(from).map((l) => l.op);
    expect(log.indexOf('central.removeSlaves')).toBeGreaterThan(-1);
    expect(log.indexOf('central.removeSlaves')).toBeLessThan(log.indexOf('tb.deleteDevice'));
    expect(where(h.world, A)).toEqual(NOWHERE);
    expect(h.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
  });

  it('slaveId que hoje é de OUTRO device não segura o desfazer dos registros — e não é tocado', async () => {
    const { h, op } = await recorded('siblings', 1);
    await undoNow(h, op, [{ op: 'tb.deleteDevice', mode: 'lost-before-commit' }]);
    const p = op.plan[0];
    h.world.centrals[CENTRAL_ID].slaves.push({ id: p.slaveId, name: '3F DE_OUTRO_LOTE', addr_low: p.addrLow, addr_high: p.addrHigh });
    const done = await resume(h);
    expect(done.outcome).toBe('undone');
    expect(h.world.centrals[CENTRAL_ID].slaves.some((s) => s.name === '3F DE_OUTRO_LOTE')).toBe(true);
    expect(where(h.world, A)).toEqual(NOWHERE);
  });
});

describe('desfazer — assets criados pelo lote', () => {
  const NAME = '3F SMG_L777';
  const ASSET = 'SMG_L777';
  const assets = (w: SimWorld) => ({
    tb: w.tb.assets.some((a) => a.name === ASSET),
    gcdr: w.gcdr.assets.some((a) => a.name === ASSET),
    ingestion: w.ingestion.assets.some((a) => a.name === ASSET),
  });

  it('asset vazio e com o marcador do lote ⇒ sai do ThingsBoard e do GCDR; o do Ingestion fica', async () => {
    const { h, op } = await recorded('new-asset');
    expect(assets(h.world)).toEqual({ tb: true, gcdr: true, ingestion: true });
    const from = h.world.log.length;
    const { plan, result } = await undoNow(h, op);
    expect(plan.assets).toHaveLength(1);
    expect(plan.assets[0]).toMatchObject({ name: ASSET, action: 'remove-if-empty', systems: { tb: { verdict: 'remove' }, gcdr: { verdict: 'remove' }, ingestion: { verdict: 'keep' } } });
    expect(result.outcome).toBe('undone');
    expect(where(h.world, NAME)).toEqual(NOWHERE);
    expect(assets(h.world)).toEqual({ tb: false, gcdr: false, ingestion: true });
    expect(result.assets[0].summary).toMatch(/ThingsBoard: removido · GCDR: removido · Ingestion: mantido/);
    // os assets só saem depois de todos os devices
    const log = h.world.log.slice(from).map((l) => l.op);
    expect(log.indexOf('gcdr.deleteAsset')).toBeGreaterThan(log.lastIndexOf('gcdr.deleteDevice'));
    expect(log.indexOf('tb.deleteAsset')).toBeGreaterThan(log.indexOf('gcdr.deleteAsset'));
    // os assets que já existiam antes do lote seguem lá
    expect(h.world.tb.assets.some((a) => a.name === 'SMG_L501')).toBe(true);
  });

  it('asset que ganhou outro device depois do lote ⇒ mantido (os devices do lote saem)', async () => {
    const { h, op } = await recorded('new-asset');
    const tbAsset = h.world.tb.assets.find((a) => a.name === ASSET)!;
    h.world.tb.devices.push({ id: 'sim-tb-dev-alheio', name: '3F ALHEIO', label: 'x', customerId: h.world.customer.tbId, ownerOk: true, assetId: tbAsset.id, additionalInfo: {}, attrs: {} });
    const { result } = await undoNow(h, op);
    expect(result.outcome).toBe('undone-with-refusals');
    expect(where(h.world, NAME)).toEqual(NOWHERE);
    expect(assets(h.world)).toEqual({ tb: true, gcdr: true, ingestion: true });
    expect(result.assets[0].summary).toMatch(/não está vazio/);
    expect(h.world.tb.devices.some((d) => d.id === 'sim-tb-dev-alheio')).toBe(true);
    expect(saved(h).undo!.assets[ASSET]).toMatchObject({ tb: { state: 'kept' }, gcdr: { state: 'kept' } });
    expect(isOperationComplete(saved(h))).toBe(true);
  });

  it('asset sem (mais) o marcador do lote ⇒ mantido', async () => {
    const { h, op } = await recorded('new-asset');
    h.world.gcdr.assets.find((a) => a.name === ASSET)!.metadata.provisioningBatchId = 'outro-lote';
    const { plan, result } = await undoNow(h, op);
    expect(plan.assets[0]).toMatchObject({ action: 'keep' });
    expect(plan.assets[0].reason).toMatch(/GCDR: não tem \(mais\) o marcador/);
    expect(result.outcome).toBe('undone-with-refusals');
    expect(where(h.world, NAME)).toEqual(NOWHERE);
    expect(assets(h.world)).toEqual({ tb: true, gcdr: true, ingestion: true });
  });

  it('device do lote recusado ⇒ o asset dele fica', async () => {
    const { h, op } = await recorded('new-asset');
    h.world.tb.devices.find((d) => d.name === NAME)!.telemetryKeys = ['consumption'];
    const plan = await h.provisioner().planUndo!(op);
    expect(plan.items[0].action).toBe('refuse');
    expect(plan.assets[0]).toMatchObject({ action: 'keep' });
    expect(plan.ok).toBe(false);
    expect(where(h.world, NAME)).toEqual(EVERYWHERE);
  });

  it('falha ao apagar o asset no ThingsBoard (GCDR já apagado) ⇒ parcial; a retomada conclui', async () => {
    const { h, op } = await recorded('new-asset');
    const { result } = await undoNow(h, op, [{ op: 'tb.deleteAsset', mode: 'lost-before-commit' }]);
    expect(result.outcome).toBe('partial');
    expect(assets(h.world)).toEqual({ tb: true, gcdr: false, ingestion: true });
    expect((await resume(h)).outcome).toBe('undone');
    expect(assets(h.world)).toEqual({ tb: false, gcdr: false, ingestion: true });
  });
});

describe('limitação conhecida — remoção lógica do Ingestion', () => {
  it('depois de desfazer, o par (central, slaveId) continua reservado no Ingestion: um novo lote no mesmo slaveId é rejeitado lá', async () => {
    const { h, op } = await recorded('siblings', 1);
    const slaveId = op.plan[0].slaveId;
    await undoNow(h, op);
    expect(h.world.ingestion.devices.find((d) => d.name === A)).toMatchObject({ isDeleted: true, slaveId });

    // novo lote: a central e o GCDR já liberaram o slaveId, e o `/devices/lookup` não enxerga o registro removido
    const p = h.provisioner();
    const plan = await p.plan(siblingInputs(await p.context(), 1), 'fake-draft-2');
    expect(plan.ok).toBe(true);
    expect(plan.items[0].slaveId).toBe(slaveId);
    const op2 = h.accept(plan, 'fake-batch-2');
    const r = await h.provisioner().apply(op2, () => undefined, (o) => h.storage().saveOperation(o));
    expect(r.outcome).not.toBe('done');
    expect(r.pending[0].reason).toMatch(/duplicate key/);
    expect(h.world.centrals[CENTRAL_ID].slaves.some((s) => s.id === slaveId)).toBe(false);
  });
});
