/**
 * RFC-0244 Slice D — "Desfazer lote": a orquestração, escrita UMA vez.
 *
 * Este módulo não fala com rede nenhuma: recebe `UndoPorts` (leituras e remoções por sistema) do
 * provisioner real (transportes injetados pelo host) ou do simulado (stores em memória). Aqui ficam
 * as REGRAS — o que pode ser removido, em que ordem, e quando parar:
 *
 * 1. Posse por recurso. Só é removido o que o próprio lote criou (`created`/`owned` no diário) E que,
 *    relido AGORA pelo id, ainda carrega os marcadores do lote (`provisioningBatchId`,
 *    `provisioningItemKey`, `source`) e a identidade congelada. Nunca por nome. Qualquer divergência
 *    (marcador, nome, cliente, telemetria presente, slave reatribuído) ⇒ o ITEM INTEIRO fica como está.
 * 2. Central primeiro, conferida. O slave sai da central física e a ausência é confirmada em
 *    `/api/state` ANTES de qualquer DELETE no ThingsBoard, Ingestion ou GCDR.
 * 3. Guarda do MQTT Sync igual à da gravação (pausa com obrigação de retomar; nunca "fura" a pausa alheia).
 * 4. Retomável e idempotente: intenção gravada antes de cada remoção; recurso que já não existe conta
 *    como feito; a retomada nunca amplia o que o plano aceito marcou.
 * 5. Asset criado pelo lote só sai se TODOS os itens do lote nele foram desfeitos, se ainda tem o
 *    marcador do lote e se está vazio. O asset do Ingestion nunca é removido.
 * 6. Na dúvida, não remove: `inconclusive`/`conflicting` no diário, leitura que falhou ou formato
 *    inesperado ⇒ nada é apagado.
 */

import { isPresent, isUndoPending, undoItemTouched, type TransportOutcome } from './classify';
import { ingestionGatewayIdOf } from './centralIdentity';
import type { CentralSlave } from './modbus';
import type {
  FrozenItemPlan,
  MqttStatus,
  OperationRecord,
  UndoAcceptance,
  UndoAssetJournal,
  UndoBatchPlan,
  UndoBatchResult,
  UndoItemJournal,
  UndoJournal,
  UndoOutcome,
  UndoPlanAsset,
  UndoPlanItem,
  UndoPlanResource,
  UndoStep,
  UndoSystem,
  WizardStepEvent,
} from './types';

/** `metadata.source` gravado pelo wizard no GCDR (o mesmo valor de `WIZARD_SOURCE_MARKER`). */
export const UNDO_SOURCE_MARKER = 'tb-add-device-wizard';
/** Espera antes de cada nova tentativa de remoção na central (só para slaves que continuam lá e continuam nossos). */
export const UNDO_CENTRAL_BACKOFF_MS = [5000, 15000];
/** Palavra que o operador digita para aceitar o plano de desfazer. */
export const UNDO_CONFIRM_WORD = 'DESFAZER';

type RecordSystem = 'tb' | 'ingestion' | 'gcdr';
type AssetSystem = 'tb' | 'gcdr';

/** O que um sistema diz HOJE sobre um device, lido pelo id. */
export interface UndoDeviceFacts {
  id: string;
  name?: unknown;
  customerId?: unknown;
  /** `provisioningBatchId` (GCDR `metadata`, TB `additionalInfo`) */
  batchId?: unknown;
  /** `provisioningItemKey` */
  itemKey?: unknown;
  /** GCDR `metadata.source` */
  source?: unknown;
  /** GCDR `centralId` */
  centralId?: unknown;
  /** Ingestion `gatewayId` */
  gatewayId?: unknown;
  slaveId?: unknown;
}

export interface UndoAssetFacts {
  id: string;
  name?: unknown;
  customerId?: unknown;
  batchId?: unknown;
}

export interface UndoRead<T> {
  /** false = a leitura falhou (rede, 5xx, formato inesperado) — nunca é tratado como "não existe" */
  ok: boolean;
  found?: boolean;
  value?: T;
  error?: string;
}

export interface UndoWrite {
  outcome: TransportOutcome;
  error?: string;
}

/** Leituras e remoções por sistema. Nenhum método lança por erro de rede. */
export interface UndoPorts {
  /** Customer ATIVO no dashboard, por sistema */
  customers(): { tb: string; gcdr: string; ingestion: string };
  /** Dashboard ativo × operação, centrais ainda do cliente, hardware inalterado. Devolve o motivo do bloqueio ou null. */
  revalidate(op: OperationRecord): Promise<string | null>;
  centralName(centralId: string): string;
  centralState(centralId: string): Promise<{ ok: boolean; slaves?: CentralSlave[]; error?: string }>;
  mqttStatus(centralId: string): Promise<MqttStatus>;
  /** POST + releitura: true só se a central confirmar o novo status */
  setMqtt(centralId: string, intent: 'ENABLE' | 'DISABLE'): Promise<boolean>;
  /** `/api/provision` com `remove: [{ slave_id }]` — a conferência é do chamador (`centralState`) */
  removeSlaves(centralId: string, slaveIds: number[]): Promise<UndoWrite>;
  getDevice(system: RecordSystem, id: string, name: string): Promise<UndoRead<UndoDeviceFacts>>;
  /** Chaves de telemetria (timeseries) do device no ThingsBoard */
  tbTelemetryKeys(id: string, name: string): Promise<{ ok: boolean; keys?: string[] }>;
  deleteDevice(system: RecordSystem, id: string, name: string): Promise<UndoWrite>;
  getAsset(system: AssetSystem, id: string, name: string): Promise<UndoRead<UndoAssetFacts>>;
  /** Quantos devices / assets filhos / relações ainda dependem do asset */
  assetOccupants(system: AssetSystem, id: string, name: string): Promise<{ ok: boolean; count?: number }>;
  deleteAsset(system: AssetSystem, id: string, name: string): Promise<UndoWrite>;
  sleep(ms: number): Promise<void>;
  now(): number;
}

const LABEL: Record<UndoSystem, string> = { central: 'Central', tb: 'ThingsBoard', ingestion: 'Ingestion', gcdr: 'GCDR' };
const RECORDS: RecordSystem[] = ['tb', 'ingestion', 'gcdr'];
const ALL: UndoSystem[] = ['central', 'tb', 'ingestion', 'gcdr'];
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const todo = (s: UndoStep | undefined): boolean => !!s && (s.state === 'pending' || s.state === 'removing' || s.state === 'inconclusive');
const settled = (s: UndoStep | undefined): boolean => !!s && (s.state === 'removed' || s.state === 'gone' || s.state === 'none');

class StorageStop extends Error {
  constructor(public readonly cause: unknown) {
    super('storage');
  }
}

interface CentralView {
  ok: boolean;
  slaves?: CentralSlave[];
  mqtt: MqttStatus;
}

/** Por que o device lido NÃO é (mais) comprovadamente o do item; null = confere. */
function deviceMismatch(system: RecordSystem, op: OperationRecord, p: FrozenItemPlan, f: UndoDeviceFacts, cust: { tb: string; gcdr: string; ingestion: string }): string | null {
  if (f.name !== p.name) return `o nome agora é "${String(f.name ?? '')}"`;
  if (!cust[system] || f.customerId !== cust[system]) return 'pertence a outro cliente';
  if (system === 'ingestion') {
    // o Ingestion não guarda marcador: a prova é o id congelado (uuid gerado pelo lote) + o par congelado
    if (f.id !== p.ingestionId) return 'o id não é o do plano';
    if (f.gatewayId !== ingestionGatewayIdOf({ id: p.centralId }) || Number(f.slaveId) !== p.slaveId) return 'o par central/slave foi alterado';
    return null;
  }
  if (f.batchId !== op.batchId || f.itemKey !== p.itemKey) return 'não tem (mais) o marcador deste lote';
  if (system === 'gcdr') {
    if (f.source !== UNDO_SOURCE_MARKER) return 'não tem (mais) o marcador de origem do wizard';
    if (f.centralId !== p.centralId || Number(f.slaveId) !== p.slaveId) return 'a central/slave foi alterada';
  }
  return null;
}

async function inspectRecord(system: RecordSystem, op: OperationRecord, p: FrozenItemPlan, id: string, ports: UndoPorts): Promise<UndoPlanResource> {
  const r = await ports.getDevice(system, id, p.name);
  if (!r.ok) return { verdict: 'unknown', id, reason: `${LABEL[system]}: não foi possível conferir o device${r.error ? ` (${r.error})` : ''}` };
  if (!r.found || !r.value) return { verdict: 'gone', id };
  const why = deviceMismatch(system, op, p, r.value, ports.customers());
  if (why) return { verdict: 'refuse', id, reason: `${LABEL[system]}: ${why}` };
  if (system === 'tb') {
    const t = await ports.tbTelemetryKeys(id, p.name);
    if (!t.ok || !t.keys) return { verdict: 'unknown', id, reason: 'ThingsBoard: não foi possível conferir se o device já tem telemetria' };
    if (t.keys.length) return { verdict: 'refuse', id, reason: `ThingsBoard: o device já recebeu telemetria (${t.keys.length} chave(s))` };
  }
  return { verdict: 'remove', id };
}

function inspectSlave(p: FrozenItemPlan, view: { ok: boolean; slaves?: CentralSlave[] }): UndoPlanResource {
  const id = String(p.slaveId);
  if (!view.ok || !view.slaves) return { verdict: 'unknown', id, reason: 'Central: inacessível — não foi possível conferir o slave' };
  const s = view.slaves.find((x) => x.id === p.slaveId);
  if (!s) return { verdict: 'gone', id };
  if (s.name === p.name && s.addr_low === p.addrLow && s.addr_high === p.addrHigh) return { verdict: 'remove', id };
  return { verdict: 'refuse', id, reason: `Central: o slaveId ${p.slaveId} agora é de "${s.name}" (endereço ${s.addr_low}/${s.addr_high})` };
}

async function planItem(op: OperationRecord, p: FrozenItemPlan, ports: UndoPorts, view: CentralView): Promise<UndoPlanItem> {
  const base = { itemKey: p.itemKey, name: p.name, centralId: p.centralId, slaveId: p.slaveId };
  const none: UndoPlanResource = { verdict: 'none' };
  const j = op.items[p.itemKey];
  if (!j) return { ...base, action: 'none', systems: { central: none, tb: none, ingestion: none, gcdr: none } };

  const whole = (reason: string): UndoPlanItem => {
    const sys = (s: UndoSystem): UndoPlanResource => (j[s].state === 'absent' ? none : { verdict: 'refuse', ...(j[s].id ? { id: j[s].id } : {}), reason });
    return { ...base, action: 'refuse', reason, systems: { central: sys('central'), tb: sys('tb'), ingestion: sys('ingestion'), gcdr: sys('gcdr') } };
  };
  if (j.status === 'resolved-manually') return whole('Item marcado como resolvido manualmente: o wizard não sabe o que foi feito à mão e não remove nada dele.');
  const unsure = ALL.filter((s) => j[s].state === 'conflicting' || j[s].state === 'inconclusive');
  if (unsure.length) {
    return whole(`Estado não confirmado em ${unsure.map((s) => LABEL[s]).join(', ')} — use "Verificar de novo" antes de desfazer.`);
  }

  const systems = { central: none, tb: none, ingestion: none, gcdr: none } as Record<UndoSystem, UndoPlanResource>;
  for (const s of RECORDS) {
    if (!isPresent(j[s])) continue;
    const id = j[s].id || (s === 'ingestion' ? p.ingestionId : '');
    systems[s] = id ? await inspectRecord(s, op, p, id, ports) : { verdict: 'refuse', reason: `${LABEL[s]}: o id do device não ficou registrado no diário` };
  }
  const live = inspectSlave(p, view);
  if (isPresent(j.central)) {
    systems.central = live;
  } else if (live.verdict === 'remove') {
    systems.central = { verdict: 'refuse', id: live.id, reason: 'Central: o slave está lá, mas o diário não registra que este lote o criou — use "Verificar de novo" antes de desfazer.' };
  } else if (live.verdict === 'unknown' && RECORDS.some((s) => systems[s].verdict !== 'none')) {
    // sem ler a central não dá para afirmar que o slave não está lá: os registros não saem antes dela
    systems.central = live;
  }

  const verdicts = ALL.map((s) => systems[s]);
  const refused = verdicts.find((v) => v.verdict === 'refuse');
  if (refused) return { ...base, action: 'refuse', reason: refused.reason, systems };
  const unknown = verdicts.find((v) => v.verdict === 'unknown');
  if (unknown) return { ...base, action: 'blocked', reason: unknown.reason, systems };
  return { ...base, action: verdicts.some((v) => v.verdict === 'remove') ? 'remove' : 'none', systems };
}

function assetMismatch(system: AssetSystem, op: OperationRecord, name: string, f: UndoAssetFacts, cust: { tb: string; gcdr: string }): string | null {
  if (f.name !== name) return `o nome agora é "${String(f.name ?? '')}"`;
  if (!cust[system] || f.customerId !== cust[system]) return 'pertence a outro cliente';
  if (f.batchId !== op.batchId) return 'não tem (mais) o marcador deste lote';
  return null;
}

/** Asset do lote: criado por ele naquele sistema = o plano congelado NÃO trazia o id e o diário diz created/owned. */
function assetCreatedByBatch(op: OperationRecord, name: string, system: 'tb' | 'gcdr' | 'ingestion'): string | null {
  const aj = op.assets[name];
  const frozen = op.plan.find((p) => p.asset.name === name)?.asset;
  if (!aj || !frozen) return null;
  const frozenId = system === 'tb' ? frozen.tbId : system === 'gcdr' ? frozen.gcdrId : frozen.ingestionId;
  if (frozenId || !isPresent(aj[system]) || !aj[system].id) return null;
  return String(aj[system].id);
}

async function emptyPlan(op: OperationRecord, blockers: string[]): Promise<UndoBatchPlan> {
  return { batchId: op.batchId, ok: false, blockers, warnings: [], items: [], assets: [], centrals: [] };
}

/** Dry run do desfazer: SÓ leituras. */
export async function planUndo(op: OperationRecord, ports: UndoPorts): Promise<UndoBatchPlan> {
  if (op.undo) return emptyPlan(op, ['O desfazer deste lote já foi aceito — use "Retomar desfazer".']);
  const foreign = await ports.revalidate(op);
  if (foreign) return emptyPlan(op, [foreign]);

  const blockers: string[] = [];
  const warnings: string[] = [];
  const views: Record<string, CentralView> = {};
  for (const id of Array.from(new Set(op.plan.map((p) => p.centralId)))) {
    const st = await ports.centralState(id);
    views[id] = { ok: st.ok && !!st.slaves, slaves: st.slaves, mqtt: st.ok ? await ports.mqttStatus(id) : 'unknown' };
  }

  const items: UndoPlanItem[] = [];
  for (const p of op.plan) items.push(await planItem(op, p, ports, views[p.centralId]));

  const centrals = Object.keys(views).map((id) => {
    const mine = items.filter((i) => i.centralId === id && i.action === 'remove' && i.systems.central.verdict === 'remove');
    const v = views[id];
    const cj = op.centrals[id];
    const ours = !!cj && (cj.mqtt.restoreRequired || cj.mqtt.pausedByUs);
    if (mine.length) {
      if (v.mqtt === 'unknown') blockers.push(`Central ${ports.centralName(id)}: status do MQTT Sync desconhecido. Nada será removido.`);
      else if (v.mqtt === 'disable' && !ours) blockers.push(`MQTT Sync da central ${ports.centralName(id)} já está pausado por outro processo. Aguarde e tente de novo.`);
    }
    if (ours) warnings.push(`A central ${ports.centralName(id)} ficou com o MQTT Sync pausado por este lote: ele será retomado ao final do desfazer.`);
    return { id, name: ports.centralName(id), online: v.ok, mqtt: v.mqtt, slavesToRemove: mine.length };
  });
  const seen = new Set<string>();
  items
    .filter((i) => i.action === 'blocked')
    .forEach((i) => {
      const msg = i.systems.central.verdict === 'unknown' ? `Central ${ports.centralName(i.centralId)} inacessível: não é possível desfazer com a central fora do ar.` : `${i.name}: ${i.reason}`;
      if (!seen.has(msg)) blockers.push(msg);
      seen.add(msg);
    });

  const assets: UndoPlanAsset[] = [];
  for (const name of Object.keys(op.assets)) {
    const mine = items.filter((i) => op.plan.find((p) => p.itemKey === i.itemKey)?.asset.name === name);
    const allGoing = mine.every((i) => i.action === 'remove' || i.action === 'none');
    const sys: UndoPlanAsset['systems'] = { tb: { verdict: 'none' }, gcdr: { verdict: 'none' }, ingestion: { verdict: 'none' } };
    const ingId = assetCreatedByBatch(op, name, 'ingestion');
    if (ingId) sys.ingestion = { verdict: 'keep', id: ingId, reason: 'O wizard não remove assets do Ingestion.' };
    for (const s of ['tb', 'gcdr'] as AssetSystem[]) {
      const id = assetCreatedByBatch(op, name, s);
      if (!id) continue;
      if (!allGoing) {
        sys[s] = { verdict: 'keep', id, reason: 'Há dispositivos deste lote neste asset que não serão removidos.' };
        continue;
      }
      const a = await ports.getAsset(s, id, name);
      if (!a.ok) sys[s] = { verdict: 'unknown', id, reason: `${LABEL[s]}: não foi possível conferir o asset` };
      else if (!a.found || !a.value) sys[s] = { verdict: 'gone', id };
      else {
        const why = assetMismatch(s, op, name, a.value, ports.customers());
        sys[s] = why ? { verdict: 'refuse', id, reason: `${LABEL[s]}: ${why}` } : { verdict: 'remove', id };
      }
    }
    const pair = [sys.tb, sys.gcdr];
    const stopper = pair.find((r) => r.verdict === 'refuse' || r.verdict === 'unknown' || r.verdict === 'keep');
    const removable = !stopper && pair.some((r) => r.verdict === 'remove');
    if (!removable) {
      // TB e GCDR do mesmo asset saem juntos ou ficam juntos
      pair.forEach((r) => {
        if (r.verdict === 'remove') {
          r.verdict = 'keep';
          r.reason = stopper?.reason;
        }
      });
    }
    if (ingId || pair.some((r) => r.verdict !== 'none')) {
      assets.push({
        name,
        action: removable ? 'remove-if-empty' : 'keep',
        ...(removable ? { reason: 'Removido ao final somente se continuar vazio e com o marcador do lote.' } : stopper?.reason ? { reason: stopper.reason } : {}),
        systems: sys,
      });
    }
  }

  const something = items.some((i) => i.action === 'remove') || assets.some((a) => a.action === 'remove-if-empty');
  if (!blockers.length && !something) blockers.push('Não há nada deste lote que possa ser removido.');
  return { batchId: op.batchId, ok: blockers.length === 0, blockers, warnings, items, assets, centrals };
}

function journalFromPlan(a: UndoAcceptance): UndoJournal {
  const step = (r: UndoPlanResource): UndoStep => {
    if (r.verdict === 'remove') return { state: 'pending', ...(r.id ? { id: r.id } : {}) };
    if (r.verdict === 'gone') return { state: 'gone', ...(r.id ? { id: r.id } : {}) };
    if (r.verdict === 'none') return { state: 'none' };
    if (r.verdict === 'keep') return { state: 'kept', ...(r.id ? { id: r.id } : {}), ...(r.reason ? { reason: r.reason } : {}) };
    return { state: 'refused', ...(r.id ? { id: r.id } : {}), ...(r.reason ? { reason: r.reason } : {}) };
  };
  const items: Record<string, UndoItemJournal> = {};
  a.plan.items.forEach((i) => {
    if (i.action === 'remove' || i.action === 'none') {
      items[i.itemKey] = { central: step(i.systems.central), tb: step(i.systems.tb), ingestion: step(i.systems.ingestion), gcdr: step(i.systems.gcdr), status: i.action === 'remove' ? 'pending' : 'undone' };
      return;
    }
    // item recusado: NENHUM recurso dele entra como removível, mesmo os que conferem
    const kept = (r: UndoPlanResource): UndoStep => (r.verdict === 'none' ? { state: 'none' } : { state: 'refused', ...(r.id ? { id: r.id } : {}), ...(r.reason ? { reason: r.reason } : {}) });
    items[i.itemKey] = { central: kept(i.systems.central), tb: kept(i.systems.tb), ingestion: kept(i.systems.ingestion), gcdr: kept(i.systems.gcdr), status: 'refused', ...(i.reason ? { reason: i.reason } : {}) };
  });
  const assets: Record<string, UndoAssetJournal> = {};
  a.plan.assets.forEach((x) => {
    const st = (r: UndoPlanResource): UndoStep => {
      if (x.action === 'remove-if-empty') return step(r);
      return r.verdict === 'none' ? { state: 'none' } : { state: 'kept', ...(r.id ? { id: r.id } : {}), ...(r.reason || x.reason ? { reason: r.reason || x.reason } : {}) };
    };
    assets[x.name] = { tb: st(x.systems.tb), gcdr: st(x.systems.gcdr), ingestion: step(x.systems.ingestion) };
  });
  return { acceptedAt: a.acceptedAt, ...(a.acceptedBy ? { acceptedBy: a.acceptedBy } : {}), attempts: 0, items, assets };
}

/**
 * Executa (ou retoma) o desfazer. Com `acceptance`, grava o escopo aceito em `op.undo`; com `null`,
 * retoma `op.undo` — nunca amplia o que foi aceito. Toda remoção é reconferida imediatamente antes.
 */
export async function runUndo(
  opIn: OperationRecord,
  acceptance: UndoAcceptance | null,
  ports: UndoPorts,
  onEvent: (e: WizardStepEvent) => void,
  persist: (op: OperationRecord) => void
): Promise<UndoBatchResult> {
  const op: OperationRecord = copy(opIn);
  const blockedResult = (message: string): UndoBatchResult => ({ batchId: op.batchId, attempt: op.undo?.attempts || 0, outcome: 'blocked', op, removed: [], items: [], assets: [], message });
  if (!op.undo) {
    if (!acceptance) return blockedResult('Este lote não tem um plano de desfazer aceito.');
    if (!acceptance.plan.ok || acceptance.plan.batchId !== op.batchId) return blockedResult('O plano de desfazer não é válido para este lote. Nada foi removido.');
    op.undo = journalFromPlan(acceptance);
  }
  const u = op.undo;
  u.attempts += 1;
  delete u.finishedAt;
  const attempt = u.attempts;

  const emit = (e: Omit<WizardStepEvent, 'batchId' | 'attempt' | 'undo'>) => {
    try {
      onEvent({ batchId: op.batchId, attempt, undo: true, ...e });
    } catch {
      /* o listener não derruba o desfazer */
    }
  };
  const save = () => {
    try {
      persist(copy(op));
    } catch (err) {
      throw new StorageStop(err);
    }
  };
  const safeSave = () => {
    try {
      persist(copy(op));
    } catch {
      /* armazenamento indisponível: o diário segue em memória */
    }
  };

  let outcome: 'blocked' | null = null;
  let message: string | undefined;
  let storageStopped = false;
  const mqttRestoreFailed: string[] = [];
  const removedNow: UndoBatchResult['removed'] = [];
  /** itens que NESTA tentativa não puderam ser conferidos (ficam pendentes; nada deles é removido) */
  const deferred = new Set<string>();

  const isOpen = (p: FrozenItemPlan) => u.items[p.itemKey]?.status === 'pending';
  const defer = (p: FrozenItemPlan, reason: string) => {
    deferred.add(p.itemKey);
    u.items[p.itemKey].reason = reason;
    emit({ system: 'preflight', status: 'error', itemKey: p.itemKey, centralId: p.centralId, message: reason });
  };
  const refuseItem = (p: FrozenItemPlan, system: UndoSystem, reason: string) => {
    const ui = u.items[p.itemKey];
    const touched = undoItemTouched(ui);
    ui[system] = { ...ui[system], state: 'refused', reason };
    ui.status = 'refused';
    ui.reason = touched ? `${reason} — parte deste item JÁ foi removida; conferir manualmente.` : `${reason} — nada deste item foi removido.`;
    emit({ system, status: 'conflict', itemKey: p.itemKey, centralId: p.centralId, message: ui.reason });
  };
  const markGone = (step: UndoStep) => {
    // `removing` + ausente = a remoção anterior (resposta perdida / aba fechada) tinha funcionado
    step.state = step.state === 'removing' ? 'removed' : 'gone';
    delete step.reason;
  };

  const run = async (): Promise<void> => {
    save();
    const foreign = await ports.revalidate(op);
    if (foreign) {
      outcome = 'blocked';
      message = foreign;
      emit({ system: 'preflight', status: 'error', message: foreign });
      return;
    }

    // ── Fase 1 — por central: conferir TUDO do item, depois remover o slave e conferir ──
    const centralIds = Array.from(new Set(op.plan.filter(isOpen).map((p) => p.centralId)));
    for (const centralId of centralIds) {
      const cj = op.centrals[centralId];
      const cname = ports.centralName(centralId);
      emit({ system: 'preflight', status: 'running', centralId });
      const st = await ports.centralState(centralId);
      const view = { ok: st.ok && !!st.slaves, slaves: st.slaves };
      const mqtt: MqttStatus = view.ok ? await ports.mqttStatus(centralId) : 'unknown';

      const toRemove: FrozenItemPlan[] = [];
      for (const p of op.plan.filter((x) => x.centralId === centralId && isOpen(x))) {
        const ui = u.items[p.itemKey];
        delete ui.reason;
        // (a) os registros do item, ANTES de tocar na central: se algum deixou de ser do lote, o slave fica
        let ok = true;
        for (const s of RECORDS) {
          const step = ui[s];
          if (!todo(step)) continue;
          const r = step.id ? await inspectRecord(s, op, p, step.id, ports) : ({ verdict: 'refuse', reason: `${LABEL[s]}: id desconhecido` } as UndoPlanResource);
          if (r.verdict === 'gone') markGone(step);
          else if (r.verdict === 'refuse') {
            refuseItem(p, s, r.reason || `${LABEL[s]}: não confere`);
            ok = false;
            break;
          } else if (r.verdict === 'unknown') {
            defer(p, r.reason || `${LABEL[s]}: não foi possível conferir`);
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        // (b) o slave, pelo que a central diz AGORA — inclusive quando o plano (ou uma tentativa anterior) já o
        // tinha dado como ausente: nenhum registro sai sem a central confirmar, nesta tentativa, que o slave não está lá
        const recordsLeft = RECORDS.some((s) => todo(ui[s]));
        if (!todo(ui.central) && !recordsLeft) continue;
        const live = inspectSlave(p, view);
        if (live.verdict === 'unknown') {
          defer(p, `Central ${cname} inacessível. Nada deste item foi removido nesta tentativa.`);
        } else if (todo(ui.central)) {
          if (live.verdict === 'gone') markGone(ui.central);
          else if (live.verdict === 'refuse') refuseItem(p, 'central', live.reason || 'Central: slave reatribuído');
          else toRemove.push(p);
        } else if (live.verdict === 'remove') {
          if (ui.central.state === 'none') {
            refuseItem(p, 'central', 'Central: o slave está lá, mas o diário não registra que este lote o criou');
          } else {
            // já tinha saído e voltou (com a identidade congelada): precisa sair de novo antes dos registros
            ui.central = { ...ui.central, state: 'pending', reason: 'O slave voltou a aparecer na central.' };
            toRemove.push(p);
          }
        }
      }
      save();
      if (!toRemove.length) {
        emit({ system: 'preflight', status: 'ok', centralId });
        continue;
      }

      // ── guarda do MQTT: intenção → DISABLE → pausedByUs (igual à gravação) ──
      const ours = !!cj && (cj.mqtt.restoreRequired || cj.mqtt.pausedByUs);
      if (!cj || mqtt === 'unknown') {
        toRemove.forEach((p) => defer(p, `Central ${cname}: status do MQTT Sync desconhecido. Nada foi removido.`));
        continue;
      }
      if (mqtt === 'disable' && !ours) {
        const msg = `MQTT Sync da central ${cname} já está pausado por outro processo. Aguarde e tente de novo.`;
        toRemove.forEach((p) => defer(p, msg));
        emit({ system: 'mqtt', status: 'conflict', centralId, message: msg, mqtt: { initial: mqtt, pausedByUs: false } });
        continue;
      }
      emit({ system: 'preflight', status: 'ok', centralId });
      if (!(mqtt === 'disable' && ours)) {
        if (!ours) cj.mqtt.initial = mqtt;
        cj.mqtt.restoreRequired = true;
        delete cj.mqtt.restoredAt;
        save();
        emit({ system: 'mqtt', status: 'running', centralId, mqtt: { initial: cj.mqtt.initial, pausedByUs: false } });
        if (!(await ports.setMqtt(centralId, 'DISABLE'))) {
          // a obrigação de retomar fica registrada: o `finally` tenta o ENABLE de qualquer forma
          toRemove.forEach((p) => defer(p, `Não foi possível pausar o MQTT Sync da central ${cname}. Nada foi removido.`));
          continue;
        }
        cj.mqtt.pausedByUs = true;
        save();
        emit({ system: 'mqtt', status: 'ok', centralId, mqtt: { initial: cj.mqtt.initial, pausedByUs: true } });
      }

      emit({ system: 'central', status: 'running', centralId });
      for (let round = 0; round <= UNDO_CENTRAL_BACKOFF_MS.length; round++) {
        if (round > 0) await ports.sleep(UNDO_CENTRAL_BACKOFF_MS[round - 1]);
        // releitura imediatamente antes do POST: a remoção é por slave_id, sem conferência de nome na central
        const before = await ports.centralState(centralId);
        if (!before.ok || !before.slaves) continue;
        const send = toRemove.filter((p) => {
          const ui = u.items[p.itemKey];
          if (ui.status !== 'pending' || !todo(ui.central)) return false;
          const live = inspectSlave(p, before);
          if (live.verdict === 'gone') {
            markGone(ui.central);
            return false;
          }
          if (live.verdict === 'refuse') {
            refuseItem(p, 'central', live.reason || 'Central: slave reatribuído');
            return false;
          }
          return true;
        });
        if (!send.length) break;
        send.forEach((p) => {
          const c = u.items[p.itemKey].central;
          c.state = 'removing';
          c.attempt = (c.attempt || 0) + 1;
        });
        save();
        const posted = await ports.removeSlaves(centralId, send.map((p) => p.slaveId));
        const after = await ports.centralState(centralId);
        send.forEach((p) => {
          const ui = u.items[p.itemKey];
          const live = inspectSlave(p, { ok: after.ok && !!after.slaves, slaves: after.slaves });
          if (live.verdict === 'unknown') ui.central = { ...ui.central, state: 'inconclusive', reason: 'Não foi possível conferir a central após a remoção.' };
          else if (live.verdict === 'gone') ui.central = { state: 'removed', id: String(p.slaveId), attempt: ui.central.attempt };
          else if (live.verdict === 'refuse') refuseItem(p, 'central', live.reason || 'Central: slave reatribuído');
          else ui.central = { ...ui.central, state: 'pending', reason: posted.outcome === 'success' ? 'A central confirmou o pedido, mas o slave continua no estado.' : posted.error || 'A central não respondeu.' };
        });
        save();
        if (toRemove.every((p) => u.items[p.itemKey].central.state !== 'pending')) break;
      }
      toRemove.forEach((p) => {
        const ui = u.items[p.itemKey];
        if (ui.status !== 'pending') return;
        if (settled(ui.central)) emit({ system: 'central', status: 'ok', centralId, itemKey: p.itemKey });
        else {
          deferred.add(p.itemKey);
          ui.reason = ui.central.reason || 'A central não respondeu.';
          emit({ system: 'central', status: ui.central.state === 'inconclusive' ? 'pending-reconciliation' : 'error', centralId, itemKey: p.itemKey, message: ui.reason });
        }
      });
      save();
    }

    // ── Fase 2 — registros, item a item: TB → Ingestion → GCDR (só com o slave comprovadamente fora) ──
    let stop = false;
    for (const p of op.plan) {
      if (stop) break;
      const ui = u.items[p.itemKey];
      if (!ui || ui.status !== 'pending' || deferred.has(p.itemKey) || !settled(ui.central)) continue;
      for (const s of RECORDS) {
        const step = ui[s];
        if (!todo(step)) continue;
        const base = { system: s, itemKey: p.itemKey, centralId: p.centralId } as const;
        emit({ ...base, status: 'running' });
        // conferência imediatamente antes do DELETE
        const r = step.id ? await inspectRecord(s, op, p, step.id, ports) : ({ verdict: 'refuse', reason: `${LABEL[s]}: id desconhecido` } as UndoPlanResource);
        if (r.verdict === 'gone') {
          markGone(step);
          save();
          emit({ ...base, status: 'skipped', message: 'Já não existia.' });
          continue;
        }
        if (r.verdict === 'refuse') {
          refuseItem(p, s, r.reason || `${LABEL[s]}: não confere`);
          save();
          break;
        }
        if (r.verdict === 'unknown') {
          ui.reason = r.reason || `${LABEL[s]}: não foi possível conferir`;
          save();
          emit({ ...base, status: 'error', message: ui.reason });
          stop = true;
          break;
        }
        step.state = 'removing';
        step.attempt = (step.attempt || 0) + 1;
        save();
        const d = await ports.deleteDevice(s, step.id as string, p.name);
        let removed = d.outcome === 'success';
        if (!removed) {
          // 404, resposta perdida ou erro: só a releitura decide
          const probe = await ports.getDevice(s, step.id as string, p.name);
          if (probe.ok && !probe.found) removed = true;
          else {
            step.state = probe.ok ? 'pending' : 'inconclusive';
            step.reason = d.error || `${LABEL[s]}: a remoção não foi confirmada`;
            ui.reason = step.reason;
            save();
            emit({ ...base, status: probe.ok ? 'error' : 'pending-reconciliation', message: step.reason });
            stop = true;
            break;
          }
        }
        step.state = 'removed';
        delete step.reason;
        save();
        emit({ ...base, status: 'ok', id: step.id });
      }
      if (ui.status === 'pending' && ALL.every((s) => settled(ui[s]))) {
        ui.status = 'undone';
        delete ui.reason;
        removedNow.push({ itemKey: p.itemKey, name: p.name, ...(ui.tb.id ? { tbId: ui.tb.id } : {}) });
        save();
      }
    }

    // ── Fase 3 — assets criados pelo lote: só vazios, só com o marcador, só com todos os itens desfeitos ──
    for (const [name, ua] of Object.entries(u.assets)) {
      const pair: AssetSystem[] = ['gcdr', 'tb'];
      if (!pair.some((s) => todo(ua[s]))) continue;
      const mine = op.plan.filter((p) => p.asset.name === name).map((p) => u.items[p.itemKey]);
      const keep = (reason: string) => {
        pair.forEach((s) => {
          if (todo(ua[s])) ua[s] = { ...ua[s], state: 'kept', reason };
        });
        save();
        emit({ system: 'asset', status: 'skipped', message: `${name}: mantido — ${reason}` });
      };
      if (mine.some((i) => !i || i.status === 'refused')) {
        keep('Há dispositivos deste lote neste asset que não foram removidos.');
        continue;
      }
      if (mine.some((i) => i.status !== 'undone')) continue; // ainda há itens por desfazer: fica para a retomada
      emit({ system: 'asset', status: 'running', message: name });
      // conferir os DOIS antes de remover qualquer um
      let wait = '';
      let keepWhy = '';
      for (const s of pair) {
        const step = ua[s];
        if (!todo(step)) continue;
        if (!step.id) {
          keepWhy = `${LABEL[s]}: id desconhecido`;
          break;
        }
        const a = await ports.getAsset(s, step.id, name);
        if (!a.ok) {
          wait = `${LABEL[s]}: não foi possível conferir o asset`;
          break;
        }
        if (!a.found || !a.value) {
          markGone(step);
          continue;
        }
        const why = assetMismatch(s, op, name, a.value, ports.customers());
        if (why) {
          keepWhy = `${LABEL[s]}: ${why}`;
          break;
        }
        const occ = await ports.assetOccupants(s, step.id, name);
        if (!occ.ok || typeof occ.count !== 'number') {
          wait = `${LABEL[s]}: não foi possível conferir se o asset está vazio`;
          break;
        }
        if (occ.count > 0) {
          keepWhy = `${LABEL[s]}: o asset não está vazio (${occ.count} vínculo(s))`;
          break;
        }
      }
      if (keepWhy) {
        keep(keepWhy);
        continue;
      }
      if (wait) {
        pair.forEach((s) => {
          if (todo(ua[s])) ua[s].reason = wait;
        });
        save();
        emit({ system: 'asset', status: 'error', message: `${name}: ${wait}` });
        continue;
      }
      for (const s of pair) {
        const step = ua[s];
        if (!todo(step)) continue;
        step.state = 'removing';
        step.attempt = (step.attempt || 0) + 1;
        save();
        const d = await ports.deleteAsset(s, step.id as string, name);
        let removed = d.outcome === 'success';
        if (!removed) {
          const probe = await ports.getAsset(s, step.id as string, name);
          if (probe.ok && !probe.found) removed = true;
          else {
            step.state = probe.ok ? 'pending' : 'inconclusive';
            step.reason = d.error || `${LABEL[s]}: a remoção do asset não foi confirmada`;
            save();
            emit({ system: 'asset', status: 'error', message: `${name}: ${step.reason}` });
            break;
          }
        }
        step.state = 'removed';
        delete step.reason;
        save();
      }
      if (pair.every((s) => !todo(ua[s]))) emit({ system: 'asset', status: 'ok', message: name });
    }
  };

  try {
    await run();
  } catch (err) {
    if (err instanceof StorageStop) {
      storageStopped = true;
      message = 'Armazenamento do navegador indisponível — exporte o registro. O desfazer parou.';
    } else {
      throw err;
    }
  } finally {
    // por central com restoreRequired: ENABLE → restoredAt (mesmo após bloqueio ou falha de armazenamento)
    for (const [id, cj] of Object.entries(op.centrals)) {
      if (!cj.mqtt.restoreRequired) continue;
      let restored = false;
      try {
        restored = await ports.setMqtt(id, 'ENABLE');
      } catch {
        restored = false;
      }
      if (restored) {
        cj.mqtt.restoreRequired = false;
        cj.mqtt.pausedByUs = false;
        cj.mqtt.restoredAt = new Date(ports.now()).toISOString();
      } else {
        mqttRestoreFailed.push(id);
      }
      if (!storageStopped) safeSave();
      emit({
        system: 'mqtt',
        centralId: id,
        status: restored ? 'ok' : 'error',
        mqtt: { initial: cj.mqtt.initial, pausedByUs: !restored, restored },
        ...(restored ? {} : { message: 'MQTT Sync NÃO foi retomado — reativar na central.' }),
      });
    }
  }

  const pending = isUndoPending(op);
  const refusals = Object.values(u.items).some((i) => i.status === 'refused') || Object.values(u.assets).some((a) => [a.tb, a.gcdr].some((s) => s.state === 'kept' || s.state === 'refused'));
  let final: UndoOutcome;
  if (storageStopped) final = 'storage-stop';
  else if (outcome === 'blocked') final = 'blocked';
  else if (pending) final = 'partial';
  else final = refusals ? 'undone-with-refusals' : 'undone';
  if (final === 'undone' || final === 'undone-with-refusals') u.finishedAt = new Date(ports.now()).toISOString();
  if (!storageStopped) safeSave();
  if (!message && final === 'partial') message = 'Desfazer parcial — use "Retomar desfazer". Nada além do plano aceito será removido.';

  const assetSummary = (a: UndoAssetJournal): string => {
    const part = (label: string, s: UndoStep) => {
      if (s.state === 'none') return '';
      const text: Record<string, string> = { removed: 'removido', gone: 'já não existia', kept: 'mantido', refused: 'mantido', pending: 'pendente', removing: 'pendente', inconclusive: 'não conferido' };
      return `${label}: ${text[s.state]}${s.reason && s.state !== 'removed' && s.state !== 'gone' ? ` (${s.reason})` : ''}`;
    };
    return [part('ThingsBoard', a.tb), part('GCDR', a.gcdr), part('Ingestion', a.ingestion)].filter(Boolean).join(' · ');
  };
  return {
    batchId: op.batchId,
    attempt,
    outcome: final,
    op,
    removed: removedNow,
    items: op.plan.map((p) => ({ itemKey: p.itemKey, name: p.name, status: u.items[p.itemKey]?.status || 'refused', ...(u.items[p.itemKey]?.reason ? { reason: u.items[p.itemKey].reason } : {}) })),
    assets: Object.entries(u.assets).map(([name, a]) => ({ name, summary: assetSummary(a) })),
    ...(message ? { message } : {}),
    ...(mqttRestoreFailed.length ? { mqttRestoreFailed } : {}),
  };
}
