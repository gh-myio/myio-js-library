/**
 * RFC-0244 — estado do wizard (reducer PURO: sem DOM, sem relógio, sem ids aleatórios — os ids
 * chegam nas actions).
 *
 * Fases: entry → mode → (central → asset → data) × N → review → validating → plan → persisting →
 * applying → result. Dry run, plano definitivo, gravação e resultado são sub-estados da Revisão.
 */

import { pickCentral, type PickCentralResult } from './centralRouting';
import { emptyItemJournal } from './classify';
import { MAX_SLAVE_ID, modbusAddressFor, type ModbusAddress } from './modbus';
import {
  assetNameFor,
  deviceNameFor,
  distinctCandidateValues,
  findOwnAssetByName,
  identifierError,
  identifierUsedByOtherAsset,
  isTechnicalAsset,
  isValidNamePrefix,
  namePrefixError,
  nextNameSuffix,
  normalizeIdentifier,
  normalizeLabel,
  type DeviceNameOrigin,
} from './naming';
import type {
  AddDeviceBatchPlan,
  AddDeviceBatchResult,
  AddDeviceItemInput,
  AddDeviceWizardContext,
  CommercialKey,
  DraftRecord,
  FrozenItemPlan,
  IdentifierOrigin,
  ItemJournal,
  NamePrefixOrigin,
  OperationRecord,
  PlanBlocker,
  PlannedItem,
  UndoBatchPlan,
  UndoBatchResult,
  WizardAsset,
  WizardStepEvent,
} from './types';

export const MIN_BATCH = 2;
export const MAX_BATCH = 20;

export const DRAFT_SAVED_MESSAGE = 'Nada foi gravado. Rascunho salvo — tente de novo quando a central estiver online.';

export type WizardPhase =
  | 'loading'
  | 'entry'
  | 'mode'
  | 'central'
  | 'asset'
  | 'data'
  | 'review'
  | 'validating'
  | 'plan'
  | 'persisting'
  | 'applying'
  | 'result'
  | 'aborted'
  | 'draft-saved'
  | 'storage-stop'
  | 'fatal'
  // Slice D — "Desfazer lote"
  | 'undo-planning'
  | 'undo-plan'
  | 'undoing'
  | 'undo-result';

export interface WizardState {
  phase: WizardPhase;
  context: AddDeviceWizardContext | null;
  /** Bloqueio sem saída (ex.: nenhuma central no GCDR) */
  fatal: string | null;
  draftId: string;
  mode: 'single' | 'batch';
  quantity: number;
  sameAsset: boolean;
  /** Prefixo digitado pelo operador (customer sem `namePrefix`) — Q-17: não é gravado no GCDR */
  typedPrefix: string;
  items: AddDeviceItemInput[];
  cursor: number;
  assetTab: 'existing' | 'new';
  returnToReview: boolean;
  errors: Record<string, string>;
  plan: AddDeviceBatchPlan | null;
  /** Último plano definitivo MOSTRADO (para destacar o que mudou — AC-20) */
  shownPlan: PlannedItem[] | null;
  blockers: PlanBlocker[];
  lastReasons: string[];
  op: OperationRecord | null;
  /** itemKeys de uma operação que estão sendo replanejados (itens sem efeito externo) */
  replanKeys: string[] | null;
  result: AddDeviceBatchResult | null;
  message: string | null;
  events: WizardStepEvent[];
  /** Slice D — plano de desfazer (dry run) em exibição, aguardando o aceite explícito */
  undoPlan: UndoBatchPlan | null;
  undoResult: UndoBatchResult | null;
}

export type WizardField =
  | 'label'
  | 'identifier'
  | 'identifierConfirmed'
  | 'sharedNewAssetConfirmed'
  | CommercialKey;

export type WizardAction =
  | { type: 'CONTEXT_LOADED'; context: AddDeviceWizardContext; hasRecords: boolean; draftId: string }
  | { type: 'FATAL'; message: string }
  | { type: 'NEW'; draftId: string }
  | { type: 'SET_MODE'; mode: 'single' | 'batch' }
  | { type: 'SET_QUANTITY'; quantity: number }
  | { type: 'SET_SAME_ASSET'; value: boolean }
  | { type: 'NEXT'; itemKeys?: string[] }
  | { type: 'BACK' }
  | { type: 'SET_CENTRAL'; centralId: string }
  | { type: 'SET_TYPED_PREFIX'; value: string }
  | { type: 'SET_ASSET_TAB'; tab: 'existing' | 'new' }
  | { type: 'SELECT_ASSET'; tbId: string }
  | { type: 'SET_FIELD'; field: WizardField; value: string | number | boolean | null }
  | { type: 'EDIT_ITEM'; index: number }
  | { type: 'REMOVE_ITEM'; index: number }
  | { type: 'RESUME_DRAFT'; draft: DraftRecord }
  | { type: 'VALIDATE_START' }
  | { type: 'PLAN_RESULT'; plan: AddDeviceBatchPlan }
  | { type: 'PLAN_FAILED'; message: string }
  | { type: 'PLAN_DISCARD' }
  | { type: 'PERSISTING' }
  | { type: 'PERSIST_FAILED'; message: string }
  | { type: 'APPLY_START'; op: OperationRecord }
  | { type: 'APPLY_EVENT'; event: WizardStepEvent }
  | { type: 'APPLY_RESULT'; result: AddDeviceBatchResult }
  | { type: 'OP_UPDATED'; op: OperationRecord }
  | { type: 'SHOW_OPERATION'; op: OperationRecord }
  | { type: 'REPLAN_START'; itemKeys: string[]; items: AddDeviceItemInput[] }
  | { type: 'MESSAGE'; message: string | null }
  // Slice D — "Desfazer lote"
  | { type: 'UNDO_PLAN_START'; op: OperationRecord }
  | { type: 'UNDO_PLAN_RESULT'; plan: UndoBatchPlan }
  | { type: 'UNDO_PLAN_FAILED'; message: string }
  | { type: 'UNDO_CANCEL' }
  | { type: 'UNDO_START'; op: OperationRecord }
  | { type: 'UNDO_RESULT'; result: UndoBatchResult }
  | { type: 'SHOW_UNDO'; op: OperationRecord };

export function initialWizardState(): WizardState {
  return {
    phase: 'loading',
    context: null,
    fatal: null,
    draftId: '',
    mode: 'single',
    quantity: MIN_BATCH,
    sameAsset: false,
    typedPrefix: '',
    items: [],
    cursor: 0,
    assetTab: 'existing',
    returnToReview: false,
    errors: {},
    plan: null,
    shownPlan: null,
    blockers: [],
    lastReasons: [],
    op: null,
    replanKeys: null,
    result: null,
    message: null,
    events: [],
    undoPlan: null,
    undoResult: null,
  };
}

// ── Seletores puros ───────────────────────────────────────────────────────────

export function routingOf(state: Pick<WizardState, 'context'>): PickCentralResult {
  return pickCentral({ group: 'lojas', centrals: state.context?.centrals || [] });
}

export function effectivePrefix(
  state: Pick<WizardState, 'context' | 'typedPrefix'>
): { value: string; origin: NamePrefixOrigin } | null {
  const fromGcdr = state.context?.namePrefix;
  if (isValidNamePrefix(fromGcdr)) return { value: fromGcdr, origin: 'gcdr' };
  if (isValidNamePrefix(state.typedPrefix)) return { value: state.typedPrefix, origin: 'typed' };
  return null;
}

/** Assets escolhíveis: lista plana, sem os técnicos. */
export function selectableAssets(context: AddDeviceWizardContext | null): WizardAsset[] {
  return (context?.assets || []).filter((a) => !isTechnicalAsset(a.name));
}

export function assetOfItem(state: Pick<WizardState, 'context'>, item: AddDeviceItemInput): WizardAsset | null {
  if (item.asset?.mode !== 'existing') return null;
  const tbId = item.asset.tbId;
  return (state.context?.assets || []).find((a) => a.tbId === tbId) || null;
}

export type IdentifierMode = 'locked' | 'pick' | 'typed';

/** Como o identificador é definido: travado (1 candidato), escolha (vários) ou digitado (asset novo / sem candidato). */
export function identifierModeOf(state: Pick<WizardState, 'context'>, item: AddDeviceItemInput): IdentifierMode {
  if (item.asset?.mode !== 'existing') return 'typed';
  const values = distinctCandidateValues(assetOfItem(state, item)?.identifierCandidates || []);
  if (values.length === 1) return 'locked';
  if (values.length > 1) return 'pick';
  return 'typed';
}

/** O item exige a reconfirmação "Confirmo que o LUC desta loja é X"? Devolve o motivo. */
export function reconfirmReason(state: Pick<WizardState, 'context'>, item: AddDeviceItemInput): string | null {
  if (item.asset?.mode !== 'existing' || !item.identifier) return null;
  const mode = identifierModeOf(state, item);
  if (mode === 'typed') return 'Asset sem identificador conhecido: confira o LUC digitado.';
  if (mode === 'pick' && state.context) {
    const other = identifierUsedByOtherAsset(state.context, item.asset.tbId, item.identifier);
    if (other) return `O identificador ${item.identifier} já é o LUC do asset ${other.name}.`;
  }
  return null;
}

export const itemTitle = (index: number, total: number) => `Dispositivo ${index + 1} de ${total}`;

/** Etapas do item `index` (a central some quando é inequívoca; o asset, quando é "mesmo para todos"). */
export function stepsOfItem(state: WizardState, index: number): Array<'central' | 'asset' | 'data'> {
  const steps: Array<'central' | 'asset' | 'data'> = [];
  if (routingOf(state).kind === 'choose') steps.push('central');
  if (!(state.sameAsset && index > 0 && state.items.length > 1)) steps.push('asset');
  steps.push('data');
  return steps;
}

export interface PreliminaryRow {
  name: string | null;
  nameOrigin: DeviceNameOrigin | null;
  slaveId: number | null;
  /** Endereço Modbus calculado a partir do slaveId preliminar */
  address: ModbusAddress | null;
}

/** Nome, slaveId e endereço PRELIMINARES (a Revisão rotula "preliminar"; o definitivo vem do dry run). */
export function preliminaryRows(state: Pick<WizardState, 'context' | 'typedPrefix' | 'items'>): PreliminaryRow[] {
  const prefix = effectivePrefix(state);
  const taken: string[] = [];
  (state.context?.assets || []).forEach((a) => (a.deviceNames || []).forEach((n) => taken.push(n)));
  const perCentral = new Map<string, number>();
  return state.items.map((item) => {
    const built = deviceNameFor({ namePrefix: prefix?.value, identifier: item.identifier, asset: item.asset });
    let name: string | null = null;
    if (built) {
      name = nextNameSuffix(built.base, taken);
      taken.push(name);
    }
    let slaveId: number | null = null;
    const central = state.context?.centrals.find((c) => c.id === item.centralId);
    if (central && typeof central.maxSlaveId === 'number') {
      const k = perCentral.get(central.id) || 0;
      perCentral.set(central.id, k + 1);
      const candidate = central.maxSlaveId + 1 + k;
      slaveId = candidate <= MAX_SLAVE_ID ? candidate : null;
    }
    return { name, nameOrigin: built?.origin ?? null, slaveId, address: slaveId === null ? null : modbusAddressFor(slaveId) };
  });
}

/** Erros inline do item (chave = campo). Vazio = item completo. */
export function validateItem(state: WizardState, index: number): Record<string, string> {
  const errors: Record<string, string> = {};
  const item = state.items[index];
  if (!item) return { item: 'Item inexistente.' };
  const ctx = state.context;
  if (!item.centralId || !ctx?.centrals.some((c) => c.id === item.centralId)) errors.central = 'Escolha a central.';

  if (!item.asset) {
    errors.asset = 'Escolha um asset existente ou crie um novo.';
  } else if (item.asset.mode === 'new') {
    const prefix = effectivePrefix(state);
    if (!prefix) errors.prefix = namePrefixError(state.typedPrefix) || 'Informe o prefixo do cliente.';
    const idErr = identifierError(item.identifier);
    if (idErr) errors.identifier = idErr;
    if (prefix && !idErr && ctx) {
      const name = assetNameFor(prefix.value, item.identifier);
      const own = findOwnAssetByName(ctx, name);
      if (own) errors.asset = `O asset ${own.name} já existe neste cliente — use o asset existente.`;
      const twin = state.items.findIndex(
        (o, i) => i < index && o.asset?.mode === 'new' && normalizeIdentifier(o.identifier) === normalizeIdentifier(item.identifier)
      );
      if (twin >= 0 && !item.sharedNewAssetConfirmed) {
        errors.sharedNewAsset = `O dispositivo ${twin + 1} também cria o asset ${name}. Usar o mesmo asset para os dois?`;
      }
    }
  } else {
    const mode = identifierModeOf(state, item);
    if (!item.identifier) {
      errors.identifier = mode === 'pick' ? 'Escolha um dos identificadores do asset.' : 'Informe o identificador (LUC / SUC).';
    } else if (mode === 'pick') {
      const values = distinctCandidateValues(assetOfItem(state, item)?.identifierCandidates || []);
      if (!values.includes(item.identifier)) errors.identifier = 'Escolha um dos identificadores do asset.';
    } else if (mode === 'typed') {
      const idErr = identifierError(item.identifier);
      if (idErr) errors.identifier = idErr;
    }
    if (!errors.identifier && reconfirmReason(state, item) && !item.identifierConfirmed) {
      errors.identifierConfirmed = `Marque "Confirmo que o LUC desta loja é ${item.identifier}".`;
    }
  }

  if (!String(item.label || '').trim()) errors.label = 'Informe a etiqueta.';

  // o endereço Modbus não é digitado: o plano o calcula a partir do slaveId
  return errors;
}

/** Campos conferidos em cada etapa do item. */
const STEP_FIELDS: Record<'central' | 'asset' | 'data', string[]> = {
  central: ['central'],
  asset: ['asset', 'prefix', 'sharedNewAsset'],
  data: ['label', 'identifier', 'identifierConfirmed', 'asset', 'prefix', 'sharedNewAsset', 'central'],
};

function stepErrors(state: WizardState, index: number, step: 'central' | 'asset' | 'data'): Record<string, string> {
  const all = validateItem(state, index);
  const item = state.items[index];
  const out: Record<string, string> = {};
  const fields = [...STEP_FIELDS[step]];
  // Asset novo: o identificador é digitado já na etapa Asset
  if (step === 'asset' && item?.asset?.mode === 'new') fields.push('identifier');
  fields.forEach((f) => {
    if (all[f]) out[f] = all[f];
  });
  return out;
}

export function firstInvalidItem(state: WizardState): number {
  return state.items.findIndex((_, i) => Object.keys(validateItem(state, i)).length > 0);
}

export interface DotState {
  key: 'mode' | 'central' | 'asset' | 'data' | 'review';
  label: string;
  state: 'pending' | 'active' | 'done';
  tooltip?: string;
}

const DOTS: Array<{ key: DotState['key']; label: string }> = [
  { key: 'mode', label: 'Modo' },
  { key: 'central', label: 'Central' },
  { key: 'asset', label: 'Asset' },
  { key: 'data', label: 'Dados' },
  { key: 'review', label: 'Revisão' },
];

/** 5 pontos fixos: Modo · Central · Asset · Dados · Revisão. Etapa pulada aparece como concluída. */
export function dotStates(state: WizardState): DotState[] {
  const order: Record<string, number> = { mode: 0, central: 1, asset: 2, data: 3 };
  const active = state.phase === 'loading' || state.phase === 'entry' || state.phase === 'fatal' ? -1 : order[state.phase] ?? 4;
  const routing = routingOf(state);
  return DOTS.map((d, i) => {
    let st: DotState['state'] = i < active ? 'done' : i === active ? 'active' : 'pending';
    let tooltip: string | undefined;
    if (d.key === 'central' && routing.kind === 'auto' && active >= 1) {
      st = 'done';
      tooltip = `Central definida automaticamente: ${routing.central.name}`;
    }
    return { ...d, state: st, ...(tooltip ? { tooltip } : {}) };
  });
}

// ── Construtores de registros ────────────────────────────────────────────────

export function blankItem(itemKey: string, centralId = ''): AddDeviceItemInput {
  return {
    itemKey,
    centralId,
    asset: null,
    label: '',
    identifier: '',
    identifierOrigin: null,
    namePrefix: null,
    namePrefixOrigin: null,
  };
}

/** Itens prontos para `provisioner.plan` (carimba o prefixo efetivo e a origem). */
export function itemsForPlan(state: WizardState): AddDeviceItemInput[] {
  const prefix = effectivePrefix(state);
  return state.items.map((it) => ({
    ...it,
    label: String(it.label || '').trim(),
    namePrefix: prefix?.value ?? null,
    namePrefixOrigin: prefix?.origin ?? null,
  }));
}

export function buildDraft(state: WizardState, savedAt: string): DraftRecord | null {
  if (!state.context || !state.items.length) return null;
  return {
    version: 2,
    itemsetId: state.draftId,
    customerTB_ID: state.context.customerTB_ID,
    gcdrCustomerId: state.context.gcdrCustomerId,
    customerName: state.context.customerName,
    savedAt,
    mode: state.mode,
    sameAsset: state.sameAsset,
    typedPrefix: state.typedPrefix,
    items: itemsForPlan(state),
    lastReasons: state.lastReasons.slice(0, 10),
  };
}

/** Há algo digitado que valha um rascunho ao fechar? */
export function hasUnsentInput(state: WizardState): boolean {
  if (!['central', 'asset', 'data', 'review', 'plan'].includes(state.phase)) return false;
  return state.items.some((i) => !!(i.label || i.identifier || i.asset));
}

/** Plano definitivo aceito → registro de operação (gravado ANTES da primeira mutação). */
export function buildOperation(plan: AddDeviceBatchPlan, batchId: string, acceptedAt: string): OperationRecord {
  const frozen: FrozenItemPlan[] = plan.items.map((p) => ({ ...p, batchId }));
  const op: OperationRecord = {
    version: 2,
    batchId,
    customerTB_ID: plan.customerTB_ID,
    gcdrCustomerId: plan.gcdrCustomerId,
    customerName: plan.customerName,
    acceptedAt,
    attempts: 0,
    plan: frozen,
    assets: {},
    items: {},
    centrals: {},
    announced: [],
  };
  frozen.forEach((p) => {
    op.items[p.itemKey] = emptyItemJournal();
    if (!op.centrals[p.centralId]) {
      const central = plan.centrals.find((c) => c.id === p.centralId);
      const mqtt = central?.mqtt ?? 'unknown';
      op.centrals[p.centralId] = {
        mqtt: { initial: mqtt, pausedByUs: false, restoreRequired: false },
        provision: { attempts: 0, state: 'absent' },
        // uuid do hardware no aceite (só endereça a central física); ausente = o provisioner não informou
        ...(central && central.hardwareId !== undefined ? { hardwareId: central.hardwareId } : {}),
      };
    }
  });
  plan.assetsToCreate.forEach((a) => {
    op.assets[a.name] = {
      tb: { state: 'absent' },
      gcdr: { state: 'absent' },
      ingestion: { state: 'absent' },
      relation: 'pending',
      link: 'pending',
    };
  });
  return op;
}

export interface PlanChange {
  addrLow?: number;
  addrHigh?: number;
  slaveId?: number;
  name?: string;
}

/**
 * O que mudou em relação ao plano definitivo mostrado antes (valor ANTERIOR por campo).
 * Endereço ou slaveId alterado ⇒ o plano precisa ser aceito de novo, com a mudança destacada.
 */
export function diffPlans(
  previous: Array<Pick<PlannedItem, 'itemKey' | 'addrLow' | 'addrHigh' | 'slaveId' | 'name'>> | null,
  next: Array<Pick<PlannedItem, 'itemKey' | 'addrLow' | 'addrHigh' | 'slaveId' | 'name'>>
): Record<string, PlanChange> {
  const out: Record<string, PlanChange> = {};
  if (!previous) return out;
  next.forEach((n) => {
    const p = previous.find((x) => x.itemKey === n.itemKey);
    if (!p) return;
    const change: PlanChange = {};
    if (p.addrLow !== n.addrLow) change.addrLow = p.addrLow;
    if (p.addrHigh !== n.addrHigh) change.addrHigh = p.addrHigh;
    if (p.slaveId !== n.slaveId) change.slaveId = p.slaveId;
    if (p.name !== n.name) change.name = p.name;
    if (Object.keys(change).length) out[n.itemKey] = change;
  });
  return out;
}

/** Item congelado → entrada de plano (replanejamento de itens SEM efeito externo). */
export function inputFromFrozen(p: FrozenItemPlan, prefix: { value: string; origin: NamePrefixOrigin } | null): AddDeviceItemInput {
  return {
    itemKey: p.itemKey,
    centralId: p.centralId,
    asset:
      p.asset.mode === 'existing'
        ? { mode: 'existing', tbId: String(p.asset.tbId || ''), name: p.asset.name, ...(p.asset.gcdrId ? { gcdrId: p.asset.gcdrId } : {}) }
        : { mode: 'new', name: p.asset.name },
    label: p.label,
    identifier: p.identifier,
    identifierOrigin: p.identifierOrigin,
    identifierConfirmed: true,
    sharedNewAssetConfirmed: true,
    ...(p.commercial ? { commercial: p.commercial } : {}),
    namePrefix: prefix?.value ?? null,
    namePrefixOrigin: prefix?.origin ?? null,
  };
}

/** Troca, na operação, os itens replanejados (mesmo batchId e itemKey; diário zerado — não tinham efeito). */
export function applyReplan(op: OperationRecord, plan: AddDeviceBatchPlan, itemKeys: string[]): OperationRecord {
  const next: OperationRecord = JSON.parse(JSON.stringify(op));
  plan.items.forEach((p) => {
    if (!itemKeys.includes(p.itemKey)) return;
    const i = next.plan.findIndex((x) => x.itemKey === p.itemKey);
    if (i < 0) return;
    // o ingestionId congelado é mantido: é a identidade do item no Ingestion
    next.plan[i] = { ...p, batchId: op.batchId, ingestionId: next.plan[i].ingestionId };
    next.items[p.itemKey] = emptyItemJournal();
  });
  return next;
}

// ── Reducer ───────────────────────────────────────────────────────────────────

function patchItem(state: WizardState, index: number, patch: Partial<AddDeviceItemInput>): AddDeviceItemInput[] {
  return state.items.map((it, i) => (i === index ? { ...it, ...patch } : it));
}

/** Recalcula o nome do asset novo quando o identificador ou o prefixo mudam. */
function syncNewAsset(state: WizardState, item: AddDeviceItemInput): AddDeviceItemInput {
  if (item.asset?.mode !== 'new') return item;
  const prefix = effectivePrefix(state);
  const id = normalizeIdentifier(item.identifier);
  return { ...item, asset: { mode: 'new', name: prefix && id ? assetNameFor(prefix.value, id) : '' }, identifierOrigin: 'new' };
}

function selectAsset(state: WizardState, item: AddDeviceItemInput, asset: WizardAsset): AddDeviceItemInput {
  const values = distinctCandidateValues(asset.identifierCandidates);
  let identifier = '';
  let origin: IdentifierOrigin | null = null;
  if (values.length === 1) {
    identifier = values[0];
    origin = asset.identifierCandidates.find((c) => normalizeIdentifier(c.value) === identifier)?.origin ?? null;
  } else if (values.length === 0) {
    origin = 'typed';
  }
  return {
    ...item,
    asset: { mode: 'existing', tbId: asset.tbId, name: asset.name, ...(asset.gcdrId ? { gcdrId: asset.gcdrId } : {}) },
    identifier,
    identifierOrigin: origin,
    identifierConfirmed: false,
    sharedNewAssetConfirmed: false,
  };
}

/** "Mesmo asset para todos": copia asset + identificador do primeiro item para os demais. */
function propagateAsset(state: WizardState): AddDeviceItemInput[] {
  const first = state.items[0];
  if (!state.sameAsset || !first) return state.items;
  return state.items.map((it, i) =>
    i === 0
      ? it
      : {
          ...it,
          asset: first.asset ? { ...first.asset } : null,
          identifier: first.identifier,
          identifierOrigin: first.identifierOrigin,
          identifierConfirmed: first.identifierConfirmed,
          // o operador já disse que o asset é o mesmo para todos
          sharedNewAssetConfirmed: first.asset?.mode === 'new' ? true : it.sharedNewAssetConfirmed,
        }
  );
}

function enterItem(state: WizardState, index: number, step?: 'central' | 'asset' | 'data'): WizardState {
  const steps = stepsOfItem(state, index);
  const phase = step && steps.includes(step) ? step : steps[0];
  const item = state.items[index];
  return {
    ...state,
    cursor: index,
    phase,
    errors: {},
    assetTab: item?.asset?.mode === 'new' ? 'new' : 'existing',
  };
}

function next(state: WizardState, action: Extract<WizardAction, { type: 'NEXT' }>): WizardState {
  if (state.phase === 'mode') {
    const total = state.mode === 'single' ? 1 : state.quantity;
    if (state.mode === 'batch' && (!Number.isInteger(total) || total < MIN_BATCH || total > MAX_BATCH)) {
      return { ...state, errors: { quantity: `Quantidade de ${MIN_BATCH} a ${MAX_BATCH}.` } };
    }
    const routing = routingOf(state);
    if (routing.kind === 'blocker') return { ...state, phase: 'fatal', fatal: routing.message };
    const auto = routing.kind === 'auto' ? routing.central.id : '';
    const keys = action.itemKeys || [];
    const items: AddDeviceItemInput[] = [];
    for (let i = 0; i < total; i++) {
      const existing = state.items[i];
      if (existing) items.push(auto ? { ...existing, centralId: auto } : existing);
      else items.push(blankItem(keys[i] || `item-${i + 1}`, auto));
    }
    const sameAsset = total > 1 ? state.sameAsset : false;
    const base: WizardState = { ...state, items, sameAsset, returnToReview: false };
    return enterItem({ ...base, items: propagateAsset(base) }, 0);
  }

  if (state.phase === 'central' || state.phase === 'asset' || state.phase === 'data') {
    const step = state.phase;
    const errors = stepErrors(state, state.cursor, step);
    if (Object.keys(errors).length) return { ...state, errors };
    let working = state;
    if (step === 'asset') working = { ...state, items: propagateAsset(state) };
    if (step === 'central' && state.sameAsset && state.cursor === 0 && routingOf(state).kind === 'choose') {
      // nada a propagar: cada item escolhe a sua central
    }
    const steps = stepsOfItem(working, working.cursor);
    const at = steps.indexOf(step);
    if (at < steps.length - 1) return { ...working, phase: steps[at + 1], errors: {} };
    if (working.returnToReview || working.cursor >= working.items.length - 1) {
      return { ...working, phase: 'review', errors: {}, returnToReview: false, plan: null };
    }
    return enterItem(working, working.cursor + 1);
  }
  return state;
}

function back(state: WizardState): WizardState {
  if (state.phase === 'central' || state.phase === 'asset' || state.phase === 'data') {
    if (state.returnToReview) return { ...state, phase: 'review', errors: {}, returnToReview: false };
    const steps = stepsOfItem(state, state.cursor);
    const at = steps.indexOf(state.phase);
    if (at > 0) return { ...state, phase: steps[at - 1], errors: {} };
    if (state.cursor > 0) return enterItem(state, state.cursor - 1, 'data');
    return { ...state, phase: 'mode', errors: {} };
  }
  if (state.phase === 'review') {
    if (!state.items.length) return { ...state, phase: 'mode', errors: {} };
    return enterItem(state, state.items.length - 1, 'data');
  }
  if (state.phase === 'plan') return { ...state, phase: 'review', plan: null, errors: {} };
  return state;
}

function setField(state: WizardState, field: WizardField, value: string | number | boolean | null): WizardState {
  const index = state.cursor;
  const item = state.items[index];
  if (!item) return state;
  let patch: Partial<AddDeviceItemInput>;
  switch (field) {
    case 'label':
      patch = { label: normalizeLabel(value) };
      break;
    case 'identifier': {
      const identifier = normalizeIdentifier(value);
      if (item.asset?.mode === 'existing') {
        const mode = identifierModeOf(state, item);
        if (mode === 'locked') return state;
        const origin =
          mode === 'pick'
            ? assetOfItem(state, item)?.identifierCandidates.find((c) => normalizeIdentifier(c.value) === identifier)?.origin ?? null
            : 'typed';
        patch = { identifier, identifierOrigin: origin, identifierConfirmed: false };
      } else {
        patch = { identifier, identifierOrigin: 'new', sharedNewAssetConfirmed: false };
      }
      break;
    }
    case 'identifierConfirmed':
    case 'sharedNewAssetConfirmed':
      patch = { [field]: value === true };
      break;
    default: {
      const text = String(value ?? '').slice(0, field === 'abl' ? 50 : 100);
      const commercial = { ...(item.commercial || {}), [field]: text };
      if (field === 'segment') commercial.activity = '';
      (Object.keys(commercial) as CommercialKey[]).forEach((k) => {
        if (!commercial[k]) delete commercial[k];
      });
      patch = { commercial: Object.keys(commercial).length ? commercial : undefined };
    }
  }
  let items = patchItem(state, index, patch);
  items = items.map((it, i) => (i === index ? syncNewAsset(state, it) : it));
  const errors = { ...state.errors };
  delete errors[field];
  if (field === 'identifier') {
    delete errors.asset;
    delete errors.sharedNewAsset;
    delete errors.identifierConfirmed;
  }
  if (field === 'sharedNewAssetConfirmed') delete errors.sharedNewAsset;
  let nextState: WizardState = { ...state, items, errors };
  if (state.sameAsset && index === 0 && (field === 'identifier' || field === 'identifierConfirmed')) {
    nextState = { ...nextState, items: propagateAsset(nextState) };
  }
  return nextState;
}

export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case 'CONTEXT_LOADED': {
      const base: WizardState = { ...state, context: action.context, draftId: state.draftId || action.draftId };
      if (state.phase !== 'loading') return base;
      const routing = pickCentral({ group: 'lojas', centrals: action.context.centrals });
      if (routing.kind === 'blocker' && !action.hasRecords) return { ...base, phase: 'fatal', fatal: routing.message };
      return { ...base, phase: action.hasRecords ? 'entry' : 'mode' };
    }
    case 'FATAL':
      return { ...state, phase: 'fatal', fatal: action.message };
    case 'NEW': {
      const fresh = initialWizardState();
      const routing = routingOf(state);
      if (routing.kind === 'blocker') return { ...fresh, context: state.context, phase: 'fatal', fatal: routing.message };
      return { ...fresh, context: state.context, draftId: action.draftId, phase: 'mode' };
    }
    case 'SET_MODE':
      return { ...state, mode: action.mode, errors: {} };
    case 'SET_QUANTITY':
      return { ...state, quantity: action.quantity, errors: {} };
    case 'SET_SAME_ASSET':
      return { ...state, sameAsset: action.value };
    case 'NEXT':
      return next(state, action);
    case 'BACK':
      return back(state);
    case 'SET_CENTRAL': {
      const items = patchItem(state, state.cursor, { centralId: action.centralId });
      const errors = { ...state.errors };
      delete errors.central;
      return { ...state, items, errors };
    }
    case 'SET_TYPED_PREFIX': {
      const typedPrefix = String(action.value || '').trim().toUpperCase().slice(0, 10);
      const withPrefix: WizardState = { ...state, typedPrefix };
      const errors = { ...state.errors };
      delete errors.prefix;
      return { ...withPrefix, items: state.items.map((it) => syncNewAsset(withPrefix, it)), errors };
    }
    case 'SET_ASSET_TAB': {
      if (action.tab === state.assetTab) return state;
      const item = state.items[state.cursor];
      if (!item) return state;
      const cleared: AddDeviceItemInput = {
        ...item,
        asset: action.tab === 'new' ? { mode: 'new', name: '' } : null,
        identifier: '',
        identifierOrigin: action.tab === 'new' ? 'new' : null,
        identifierConfirmed: false,
        sharedNewAssetConfirmed: false,
      };
      return { ...state, assetTab: action.tab, items: patchItem(state, state.cursor, cleared), errors: {} };
    }
    case 'SELECT_ASSET': {
      const asset = selectableAssets(state.context).find((a) => a.tbId === action.tbId);
      const item = state.items[state.cursor];
      if (!asset || !item) return state;
      return { ...state, assetTab: 'existing', items: patchItem(state, state.cursor, selectAsset(state, item, asset)), errors: {} };
    }
    case 'SET_FIELD':
      return setField(state, action.field, action.value);
    case 'EDIT_ITEM':
      if (state.phase !== 'review' || !state.items[action.index]) return state;
      return { ...enterItem(state, action.index), returnToReview: true };
    case 'REMOVE_ITEM': {
      if (state.phase !== 'review' || !state.items[action.index]) return state;
      const items = state.items.filter((_, i) => i !== action.index);
      if (!items.length) return { ...state, items, phase: 'mode', mode: 'single', quantity: MIN_BATCH, plan: null, blockers: [] };
      return {
        ...state,
        items,
        mode: items.length > 1 ? 'batch' : 'single',
        quantity: Math.max(MIN_BATCH, items.length),
        cursor: 0,
        plan: null,
        blockers: state.blockers.filter((b) => b.itemKey !== state.items[action.index].itemKey),
      };
    }
    case 'RESUME_DRAFT': {
      const d = action.draft;
      return {
        ...initialWizardState(),
        context: state.context,
        draftId: d.itemsetId,
        mode: d.mode,
        quantity: Math.max(MIN_BATCH, d.items.length),
        sameAsset: d.sameAsset,
        typedPrefix: d.typedPrefix || '',
        // mesmas entradas e os MESMOS itemKeys
        items: d.items.map((i) => ({ ...i })),
        lastReasons: d.lastReasons || [],
        phase: 'review',
      };
    }
    case 'VALIDATE_START':
      return { ...state, phase: 'validating', blockers: [], message: null };
    case 'PLAN_RESULT': {
      const plan = action.plan;
      if (plan.ok) return { ...state, phase: 'plan', plan, blockers: [], lastReasons: [], message: null };
      const reasons = plan.blockers.map((b) => b.message);
      const infra = plan.blockers.some((b) => b.kind !== 'fixable');
      return {
        ...state,
        plan: null,
        blockers: plan.blockers,
        lastReasons: reasons,
        // bloqueio de infraestrutura/capacidade ⇒ rascunho salvo; corrigível ⇒ volta à Revisão com o item marcado
        phase: infra ? 'draft-saved' : 'review',
        message: infra ? DRAFT_SAVED_MESSAGE : null,
      };
    }
    case 'PLAN_FAILED':
      return { ...state, phase: 'draft-saved', plan: null, lastReasons: [action.message], message: DRAFT_SAVED_MESSAGE };
    case 'PLAN_DISCARD':
      // "Voltar": o plano é descartado; nada foi gravado. O que foi mostrado fica para destacar mudanças.
      return {
        ...state,
        phase: state.replanKeys ? 'result' : 'review',
        shownPlan: state.plan?.items ?? state.shownPlan,
        plan: null,
        replanKeys: null,
      };
    case 'PERSISTING':
      return { ...state, phase: 'persisting', shownPlan: state.plan?.items ?? state.shownPlan };
    case 'PERSIST_FAILED':
      return { ...state, phase: 'aborted', message: action.message };
    case 'APPLY_START':
      return { ...state, phase: 'applying', op: action.op, events: [], result: null, message: null, plan: null, replanKeys: null };
    case 'APPLY_EVENT':
      return { ...state, events: [...state.events, action.event] };
    case 'APPLY_RESULT':
      return {
        ...state,
        phase: action.result.outcome === 'storage-stop' ? 'storage-stop' : 'result',
        result: action.result,
        op: action.result.op,
        message: action.result.message ?? null,
      };
    case 'OP_UPDATED':
      return { ...state, op: action.op };
    case 'SHOW_OPERATION':
      return { ...state, phase: 'result', op: action.op, result: null, events: [], message: null };
    case 'REPLAN_START':
      return { ...state, phase: 'validating', replanKeys: action.itemKeys, message: null };
    case 'MESSAGE':
      return { ...state, message: action.message };
    case 'UNDO_PLAN_START':
      return { ...state, phase: 'undo-planning', op: action.op, undoPlan: null, undoResult: null, result: null, events: [], message: null };
    case 'UNDO_PLAN_RESULT':
      return { ...state, phase: 'undo-plan', undoPlan: action.plan, message: null };
    case 'UNDO_PLAN_FAILED':
      return { ...state, phase: 'result', undoPlan: null, result: null, message: action.message };
    case 'UNDO_CANCEL':
      // nada foi removido: o plano de desfazer é descartado e a operação volta a ser mostrada
      return { ...state, phase: 'result', undoPlan: null, result: null, events: [], message: null };
    case 'UNDO_START':
      return { ...state, phase: 'undoing', op: action.op, undoPlan: null, undoResult: null, events: [], message: null };
    case 'UNDO_RESULT':
      return {
        ...state,
        phase: action.result.outcome === 'storage-stop' ? 'storage-stop' : 'undo-result',
        undoResult: action.result,
        op: action.result.op,
        message: action.result.message ?? null,
      };
    case 'SHOW_UNDO':
      return { ...state, phase: 'undo-result', op: action.op, undoPlan: null, undoResult: null, result: null, events: [], message: null };
    default:
      return state;
  }
}

/** Atualiza o diário de um item numa cópia da operação (resultado de "Verificar de novo"). */
export function withItemJournal(op: OperationRecord, itemKey: string, journal: ItemJournal): OperationRecord {
  const nextOp: OperationRecord = JSON.parse(JSON.stringify(op));
  nextOp.items[itemKey] = journal;
  return nextOp;
}
