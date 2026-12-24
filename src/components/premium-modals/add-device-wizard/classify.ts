/**
 * RFC-0244 — classificação de recursos (funções puras).
 *
 * 1. Todo POST é classificado no nível do transporte: sucesso confirmado, falha confirmada
 *    (rejeitado antes do commit), resposta perdida (PODE ter commitado) ou 409.
 * 2. Cada recurso de cada item fica em um `ResourceState`. `inconclusive` nunca dispara
 *    rename, recriação ou delete: o item vai para reconciliação pendente.
 */

import type { ItemJournal, ItemStatus, OperationRecord, ResourceState, SystemJournal, UndoItemJournal, UndoStep } from './types';

export type TransportOutcome = 'success' | 'rejected' | 'lost' | 'conflict';

export interface TransportResult {
  /** Status HTTP; null/undefined = nenhuma resposta chegou */
  status?: number | null;
  /** O corpo veio e é interpretável (JSON válido) */
  bodyParseable?: boolean;
  /** 2xx cujo corpo vazio é o esperado (ex.: POST de atributos do TB) */
  emptyBodyExpected?: boolean;
  networkError?: boolean;
  timeout?: boolean;
  aborted?: boolean;
}

/**
 * | Resultado            | Regra                                                                  |
 * |----------------------|------------------------------------------------------------------------|
 * | sucesso confirmado   | 2xx com corpo interpretável (ou o corpo vazio esperado)                |
 * | falha confirmada     | 4xx com corpo, exceto 409 e 408                                        |
 * | resposta perdida     | erro de rede, timeout, abort, 408, 502/503/504, 5xx sem corpo          |
 * | 409                  | "pode existir" ⇒ lookup                                                |
 *
 * Casos que a tabela não cobre (2xx com corpo ilegível, 4xx sem corpo, 5xx com corpo, 1xx/3xx)
 * caem na leitura conservadora: resposta perdida ⇒ lookup antes de qualquer reenvio.
 */
export function classifyTransport(r: TransportResult): TransportOutcome {
  if (r.networkError || r.timeout || r.aborted) return 'lost';
  const status = r.status;
  if (status === null || status === undefined || !Number.isFinite(status)) return 'lost';
  if (status >= 200 && status < 300) return r.bodyParseable || r.emptyBodyExpected ? 'success' : 'lost';
  if (status === 409) return 'conflict';
  if (status === 408) return 'lost';
  if (status >= 400 && status < 500) return r.bodyParseable ? 'rejected' : 'lost';
  return 'lost';
}

export interface LookupResult {
  /** false = o próprio lookup falhou (rede, 5xx, resposta ilegível) */
  ok: boolean;
  found?: boolean;
  /** Mais de um candidato para a identidade congelada */
  ambiguous?: boolean;
  /** Marcador / id congelado do item confere */
  markerMatches?: boolean;
  customerMatches?: boolean;
  assetMatches?: boolean;
  /** Central: nome e endereço congelados conferem */
  identityMatches?: boolean;
  id?: string;
}

/** Lookup → estado do recurso. Antes de reaproveitar um id, customer e asset são conferidos. */
export function classifyLookup(l: LookupResult): ResourceState {
  if (!l.ok || l.ambiguous) return 'inconclusive';
  if (!l.found) return 'absent';
  const matches =
    l.markerMatches !== false && l.customerMatches !== false && l.assetMatches !== false && l.identityMatches !== false;
  return matches ? 'owned' : 'conflicting';
}

/**
 * Resultado do POST (+ lookup quando necessário) → `ResourceState`.
 * `lookup` só é consultado em resposta perdida ou 409; sem ele, fica `inconclusive`.
 */
export function resolveResourceState(outcome: TransportOutcome, lookup?: LookupResult): ResourceState {
  if (outcome === 'success') return 'created';
  if (outcome === 'rejected') return 'absent';
  if (!lookup) return 'inconclusive';
  return classifyLookup(lookup);
}

const HAS_RESOURCE: ResourceState[] = ['created', 'owned'];
const HAS_EFFECT: ResourceState[] = ['created', 'owned', 'inconclusive'];

export const isPresent = (j: SystemJournal | undefined): boolean => !!j && HAS_RESOURCE.includes(j.state);

function systems(j: ItemJournal): SystemJournal[] {
  return [j.gcdr, j.ingestion, j.tb, j.central];
}

/** Item com efeito externo: algum recurso em created / owned / inconclusive. Só os SEM efeito podem ser replanejados. */
export function itemHasEffects(j: ItemJournal | undefined): boolean {
  if (!j) return false;
  return systems(j).some((s) => HAS_EFFECT.includes(s.state));
}

/** Passos 1–3 completos (o item pode ir para a central). */
export function itemReadyForCentral(j: ItemJournal): boolean {
  return isPresent(j.gcdr) && isPresent(j.ingestion) && isPresent(j.tb) && j.tb.completion === 'done';
}

/** Concluído: GCDR, Ingestion e TB created/owned, TB completo e slave da central created/owned. */
export function isItemDone(j: ItemJournal): boolean {
  return itemReadyForCentral(j) && isPresent(j.central);
}

/** Status do item a partir do diário (não rebaixa `resolved-manually`). */
export function deriveItemStatus(j: ItemJournal): ItemStatus {
  if (j.status === 'resolved-manually') return 'resolved-manually';
  if (isItemDone(j)) return 'done';
  const all = systems(j);
  if (all.some((s) => s.state === 'conflicting')) return 'conflict';
  if (all.some((s) => s.state === 'inconclusive')) return 'pending-reconciliation';
  if (all.some((s) => HAS_RESOURCE.includes(s.state))) return 'in-progress';
  return 'planned';
}

export function emptyItemJournal(): ItemJournal {
  return {
    gcdr: { state: 'absent' },
    ingestion: { state: 'absent' },
    tb: { state: 'absent' },
    central: { state: 'absent' },
    status: 'planned',
  };
}

// ── Slice D — "Desfazer lote" ────────────────────────────────────────────────

const undoTodo = (s: UndoStep | undefined): boolean => !!s && (s.state === 'pending' || s.state === 'removing' || s.state === 'inconclusive');

/** O desfazer mexeu em algum recurso do item (removeu ou começou a remover). */
export function undoItemTouched(ui: UndoItemJournal | undefined): boolean {
  if (!ui) return false;
  return [ui.central, ui.tb, ui.ingestion, ui.gcdr].some((s) => s.state === 'removed' || s.state === 'removing');
}

/** Falta algo no desfazer aceito: itens ou assets por remover/conferir, ou MQTT por retomar. */
export function isUndoPending(op: OperationRecord): boolean {
  const u = op.undo;
  if (!u) return false;
  if (Object.values(u.items).some((i) => i.status === 'pending')) return true;
  if (Object.values(u.assets).some((a) => undoTodo(a.tb) || undoTodo(a.gcdr))) return true;
  return Object.values(op.centrals).some((c) => c.mqtt.restoreRequired);
}

/**
 * Item "fechado" depois de um desfazer aceito: desfeito; ou recusado SEM ter sido tocado e que já
 * estava concluído (continua um device válido); ou resolvido manualmente. Item recusado no meio
 * (parte já removida) só fecha com "Marcar como resolvido manualmente".
 */
function undoItemClosed(op: OperationRecord, itemKey: string): boolean {
  const ui = op.undo?.items[itemKey];
  const st = op.items[itemKey]?.status;
  if (st === 'resolved-manually') return true;
  if (!ui) return st === 'done';
  if (ui.status === 'undone') return true;
  return ui.status === 'refused' && !undoItemTouched(ui) && st === 'done';
}

/** Itens que precisam de "Marcar como resolvido manualmente" depois do desfazer. */
export function undoItemNeedsManual(op: OperationRecord, itemKey: string): boolean {
  const ui = op.undo?.items[itemKey];
  return !!ui && ui.status === 'refused' && !undoItemClosed(op, itemKey);
}

/** A operação pode ser arquivada: todo item done/resolved-manually e nenhuma obrigação de MQTT pendente. */
export function isOperationComplete(op: OperationRecord): boolean {
  const mqttOk = Object.values(op.centrals).every((c) => !c.mqtt.restoreRequired);
  if (op.undo) return mqttOk && !isUndoPending(op) && op.plan.every((p) => undoItemClosed(op, p.itemKey));
  const itemsOk = op.plan.every((p) => {
    const st = op.items[p.itemKey]?.status;
    return st === 'done' || st === 'resolved-manually';
  });
  return itemsOk && mqttOk;
}

/** Há algo que o lote criou (device, slave ou asset) — é o que habilita "Desfazer lote". */
export function operationCanUndo(op: OperationRecord): boolean {
  if (op.undo) return false;
  if (op.plan.some((p) => { const j = op.items[p.itemKey]; return !!j && [j.gcdr, j.ingestion, j.tb, j.central].some((s) => HAS_EFFECT.includes(s.state)); })) return true;
  return Object.values(op.assets).some((a) => [a.tb, a.gcdr].some((s) => s.state === 'created'));
}

export function operationHasEffects(op: OperationRecord): boolean {
  if (op.plan.some((p) => itemHasEffects(op.items[p.itemKey]))) return true;
  if (Object.values(op.assets).some((a) => [a.tb, a.gcdr, a.ingestion].some((s) => HAS_EFFECT.includes(s.state)))) return true;
  return Object.values(op.centrals).some((c) => c.mqtt.restoreRequired || c.mqtt.pausedByUs);
}

/** Selo do painel de operações. */
export function operationBadge(op: OperationRecord): string {
  if (op.undo) {
    if (isUndoPending(op)) return 'Desfazer parcial — retomar';
    if (!isOperationComplete(op)) return 'Desfazer com itens a conferir manualmente';
    return Object.values(op.undo.items).every((i) => i.status === 'undone') ? 'Lote desfeito — arquivar' : 'Desfazer concluído (itens mantidos) — arquivar';
  }
  if (isOperationComplete(op)) return 'Concluída — arquivar';
  const statuses = op.plan.map((p) => op.items[p.itemKey]?.status);
  if (statuses.includes('pending-reconciliation') || statuses.includes('conflict')) return 'Aguardando reconciliação';
  if (!operationHasEffects(op)) return 'Plano aceito — nada gravado ainda';
  return 'Gravação parcial — retomar';
}

/** Itens SEM efeito externo (replanejáveis; exigem novo aceite). */
export function replannableItemKeys(op: OperationRecord): string[] {
  return op.plan.filter((p) => !itemHasEffects(op.items[p.itemKey])).map((p) => p.itemKey);
}
