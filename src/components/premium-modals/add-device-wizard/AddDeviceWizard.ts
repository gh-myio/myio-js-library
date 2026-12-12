/**
 * RFC-0244 — Wizard "Novo medidor" do "+" da coluna Lojas (energia) do Shopping v-5.2.0.
 *
 * A view só desenha e guarda rascunhos/operações. Quem fala com GCDR, Ingestion, ThingsBoard e a
 * central é o `provisioner` injetado (Slice B: simulado; Slice C: MAIN_VIEW).
 *
 * Regra do "L0" (AC-28): handlers de digitação atualizam o estado e SÓ os nós derivados
 * (`[data-derived]`, `[data-err]`); o campo em foco nunca é re-renderizado.
 */

import { openStandardModal, type StandardModalInstance } from '../standard-modal';
import { activitiesForSegment, DEFAULT_STORE_SEGMENTS, loadStoreSegmentCatalog, type StoreSegment, type StoreSegmentCatalogSource } from '../settings/commercialCatalog';
import { hasDistinctHardware } from './centralIdentity';
import { centralRoleLabel, shortCentralId } from './centralRouting';
import { isOperationComplete, isUndoPending, itemHasEffects, operationBadge, operationCanUndo, replannableItemKeys, undoItemNeedsManual } from './classify';
import { UNDO_CONFIRM_WORD } from './undo';
import {
  ASSET_TOKEN_ORIGIN_LABEL,
  candidateLabel,
  findOwnAssetByName,
  IDENTIFIER_MAX,
  IDENTIFIER_ORIGIN_LABEL,
  LABEL_MAX,
  WIZARD_DEVICE_PROFILE,
} from './naming';
import { createWizardStorage, exportOperationJson, PLAN_NOT_SAVED_MESSAGE, type WizardStorage } from './storage';
import type {
  AddDeviceBatchResult,
  AddDeviceProvisioner,
  ItemJournal,
  OperationRecord,
  ResourceState,
  UndoAcceptance,
  UndoBatchResult,
  UndoPlanResource,
  UndoStep,
  WizardStepEvent,
  WizardStorageBackend,
} from './types';
import {
  applyReplan,
  assetOfItem,
  buildDraft,
  buildOperation,
  diffPlans,
  dotStates,
  effectivePrefix,
  firstInvalidItem,
  hasUnsentInput,
  identifierModeOf,
  initialWizardState,
  inputFromFrozen,
  itemsForPlan,
  itemTitle,
  MAX_BATCH,
  MIN_BATCH,
  preliminaryRows,
  reconfirmReason,
  routingOf,
  selectableAssets,
  validateItem,
  withItemJournal,
  wizardReducer,
  type WizardAction,
  type WizardField,
  type WizardState,
} from './wizardState';

export const DEVICES_PROVISIONED_EVENT = 'myio:devices-provisioned';
/** Slice D — devices removidos por "Desfazer lote" (só os totalmente desfeitos NAQUELA tentativa). */
export const DEVICES_UNPROVISIONED_EVENT = 'myio:devices-unprovisioned';

export interface OpenAddDeviceWizardParams {
  /** Quem grava (ou simula): contexto, dry run, gravação e lookup */
  provisioner: AddDeviceProvisioner;
  /** Id do usuário do ThingsBoard — rascunhos e operações são por usuário */
  userId: string;
  /** E-mail do operador (registrado em "resolvido manualmente") */
  userEmail?: string;
  /** Default `window.localStorage`. Sem armazenamento utilizável, nada é gravado. */
  storage?: WizardStorageBackend;
  container?: HTMLElement;
  /** Catálogo Segmento → Atividade (o mesmo do Settings) */
  segmentCatalog?: StoreSegmentCatalogSource;
  /** "Recarregar dashboard"; default `window.location.reload()` */
  onReload?: () => void;
  onClose?: () => void;
  now?: () => number;
  newId?: () => string;
  /** Id desta aba (lock da operação); default aleatório */
  tabId?: string;
}

export interface AddDeviceWizardInstance {
  close: () => void;
  getRoot: () => HTMLElement;
  getState: () => WizardState;
  /** Resolve quando não há chamada assíncrona em andamento (testes / showcase) */
  whenIdle: () => Promise<void>;
}

const STYLE_ID = 'myio-adw-styles';

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.myio-adw { display: flex; flex-direction: column; gap: 14px; font-family: 'Nunito', system-ui, sans-serif; }
.myio-adw__dots { display: flex; align-items: flex-start; justify-content: space-between; gap: 4px; }
.myio-adw__dot { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; position: relative; font-size: 11.5px; color: #9ca3af; }
.myio-adw__dot::before { content: ''; position: absolute; top: 12px; right: 50%; width: 100%; height: 2px; background: #e5e7eb; z-index: 0; }
.myio-adw__dot:first-child::before { display: none; }
.myio-adw__dot-circle { width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 12px; background: #e5e7eb; color: #6b7280; position: relative; z-index: 1; }
.myio-adw__dot[data-state="active"] { color: #3e1a7d; font-weight: 700; }
.myio-adw__dot[data-state="active"] .myio-adw__dot-circle { background: #3e1a7d; color: #fff; box-shadow: 0 0 0 4px rgba(62, 26, 125, 0.15); }
.myio-adw__dot[data-state="done"] { color: #065f46; }
.myio-adw__dot[data-state="done"] .myio-adw__dot-circle { background: #10b981; color: #fff; }
.myio-adw__dot[data-state="done"]::before, .myio-adw__dot[data-state="active"]::before { background: #10b981; }
.myio-adw__sub { margin: 0; font-size: 13px; font-weight: 700; color: #3e1a7d; }
.myio-adw__content { display: flex; flex-direction: column; gap: 12px; }
.myio-adw__hint { margin: 0; font-size: 13px; color: #6b7280; line-height: 1.5; }
.myio-adw__field { display: flex; flex-direction: column; gap: 5px; }
.myio-adw__label { font-size: 13.5px; font-weight: 600; color: #333; }
.myio-adw__input { font-family: inherit; font-size: 14px; padding: 9px 11px; border: 1px solid #ddd; border-radius: 6px; outline: none; color: #111827; background: #fff; box-sizing: border-box; width: 100%; }
.myio-adw__input:focus { border-color: #3e1a7d; box-shadow: 0 0 0 3px rgba(62, 26, 125, 0.12); }
.myio-adw__input:disabled { background: #f3f4f6; color: #6b7280; }
.myio-adw__row { display: flex; gap: 12px; flex-wrap: wrap; }
.myio-adw__row > * { flex: 1; min-width: 150px; }
.myio-adw__err { font-size: 12px; color: #b91c1c; min-height: 0; }
.myio-adw__err:empty { display: none; }
.myio-adw__chips { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.myio-adw__chip { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; color: #3e1a7d; background: #f1ecfa; padding: 4px 10px; border-radius: 999px; }
.myio-adw__chip--new { color: #065f46; background: #d1fae5; }
.myio-adw__chip--warn { color: #92400e; background: #fef3c7; }
.myio-adw__chip--muted { color: #4b5563; background: #f3f4f6; }
.myio-adw__note { margin: 0; font-size: 12.5px; border-radius: 6px; padding: 8px 10px; line-height: 1.5; }
.myio-adw__note--info { color: #1e40af; background: #dbeafe; }
.myio-adw__note--warn { color: #92400e; background: #fef3c7; }
.myio-adw__note--block { color: #991b1b; background: #fee2e2; }
.myio-adw__note--ok { color: #065f46; background: #d1fae5; }
.myio-adw__choice { display: flex; align-items: center; gap: 10px; border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px 12px; cursor: pointer; font-size: 13.5px; background: #fff; text-align: left; width: 100%; font-family: inherit; color: #111827; }
.myio-adw__choice:hover { border-color: #c4b5fd; }
.myio-adw__choice[aria-pressed="true"], .myio-adw__choice--on { border-color: #3e1a7d; background: #f7f3ff; }
.myio-adw__choice small { color: #6b7280; }
.myio-adw__list { display: flex; flex-direction: column; gap: 6px; max-height: 220px; overflow-y: auto; }
.myio-adw__tabs { display: flex; gap: 6px; }
.myio-adw__tab { font-family: inherit; font-size: 13px; font-weight: 700; padding: 8px 14px; border-radius: 8px; border: 1px solid #ddd6fe; background: #fff; color: #3e1a7d; cursor: pointer; }
.myio-adw__tab[aria-selected="true"] { background: #3e1a7d; color: #fff; border-color: #3e1a7d; }
.myio-adw__tab:disabled { opacity: 0.5; cursor: not-allowed; }
.myio-adw__table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.myio-adw__table th { text-align: left; font-weight: 700; color: #6b7280; padding: 6px 8px; border-bottom: 1px solid #e5e7eb; white-space: nowrap; }
.myio-adw__table td { padding: 7px 8px; border-bottom: 1px solid #f3f4f6; color: #111827; vertical-align: top; word-break: break-word; }
.myio-adw__table tr[data-blocked="true"] td { background: #fef2f2; }
.myio-adw__tablewrap { overflow-x: auto; }
.myio-adw__prelim { display: inline-block; font-size: 10.5px; font-weight: 700; color: #92400e; background: #fef3c7; border-radius: 4px; padding: 0 5px; margin-left: 4px; }
.myio-adw__changed { background: #fef3c7; border-radius: 4px; padding: 0 4px; font-weight: 700; }
.myio-adw__changed small { font-weight: 400; color: #92400e; margin-left: 4px; }
.myio-adw__iconbtn { border: 0; background: transparent; cursor: pointer; font-size: 15px; padding: 2px 4px; }
.myio-adw__btn { font-family: inherit; font-size: 12.5px; font-weight: 700; padding: 6px 12px; border-radius: 6px; border: 1px solid #3e1a7d; background: #fff; color: #3e1a7d; cursor: pointer; }
.myio-adw__btn--primary { background: #3e1a7d; color: #fff; }
.myio-adw__btn--danger { border-color: #b91c1c; color: #b91c1c; }
.myio-adw__btn:disabled { opacity: 0.55; cursor: not-allowed; }
.myio-adw__card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
.myio-adw__card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.myio-adw__card-title { font-weight: 700; font-size: 13.5px; color: #111827; }
.myio-adw__group-title { margin: 6px 0 0; font-size: 13px; font-weight: 800; color: #3e1a7d; text-transform: uppercase; letter-spacing: 0.3px; }
.myio-adw__steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; max-height: 260px; overflow-y: auto; }
.myio-adw__steps li { display: grid; grid-template-columns: 20px 90px 1fr; gap: 6px; }
.myio-adw__steps b { color: #3e1a7d; }
.myio-adw__kv { font-size: 12px; color: #374151; line-height: 1.7; }
.myio-adw__kv code { font-size: 11.5px; background: #f3f4f6; padding: 0 4px; border-radius: 3px; }
.myio-adw details > summary { cursor: pointer; color: #3e1a7d; font-weight: 600; font-size: 13px; }
.myio-adw pre { background: #111827; color: #d1fae5; padding: 10px; border-radius: 8px; font-size: 11px; max-height: 220px; overflow: auto; margin: 0; }
`;
  document.head.appendChild(style);
}

const STATE_ICON: Record<ResourceState, string> = { created: '✅', owned: '✅', absent: '○', conflicting: '⛔', inconclusive: '❓' };
const STATE_TEXT: Record<ResourceState, string> = {
  created: 'criado',
  owned: 'encontrado (deste item)',
  absent: 'ausente',
  conflicting: 'em conflito',
  inconclusive: 'inconclusivo',
};
const STATUS_TEXT: Record<string, string> = {
  planned: 'Planejado — nada gravado',
  'in-progress': 'Gravação incompleta',
  done: 'Concluído',
  conflict: 'Conflito',
  'pending-reconciliation': 'Aguardando reconciliação',
  'resolved-manually': 'Resolvido manualmente',
};
const UNDO_VERDICT_TEXT: Record<UndoPlanResource['verdict'], string> = {
  remove: '🗑️ remover',
  gone: '➖ já não existe',
  none: '— nada a remover',
  refuse: '🔒 não será tocado',
  unknown: '❓ não conferido',
  keep: '🔒 mantido',
};
const UNDO_STEP_TEXT: Record<UndoStep['state'], string> = {
  none: '—',
  pending: '⏳ pendente',
  removing: '❓ remoção não confirmada',
  removed: '🗑️ removido',
  gone: '➖ já não existia',
  refused: '🔒 mantido',
  kept: '🔒 mantido',
  inconclusive: '❓ não conferido',
};
const EVENT_ICON: Record<WizardStepEvent['status'], string> = { running: '⏳', ok: '✅', error: '❌', skipped: '⏭️', conflict: '⛔', 'pending-reconciliation': '❓' };
const SYSTEM_TEXT: Record<WizardStepEvent['system'], string> = {
  preflight: 'Pré-checagem',
  asset: 'Asset',
  gcdr: 'GCDR',
  ingestion: 'Ingestion',
  tb: 'ThingsBoard',
  central: 'Central',
  mqtt: 'MQTT Sync',
};

function ageText(fromIso: string, nowMs: number): string {
  const min = Math.max(0, Math.round((nowMs - Date.parse(fromIso)) / 60000));
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `há ${h} h`;
  return `há ${Math.round(h / 24)} dias`;
}

function unavailableBackend(): WizardStorageBackend {
  return {
    length: 0,
    key: () => null,
    getItem: () => null,
    setItem: () => {
      throw new Error('localStorage indisponível');
    },
    removeItem: () => undefined,
  };
}

let idSeq = 0;
function randomId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  idSeq += 1;
  return `adw-${Date.now().toString(16)}-${idSeq}-${Math.random().toString(16).slice(2, 10)}`;
}

export function openAddDeviceWizard(params: OpenAddDeviceWizardParams): AddDeviceWizardInstance {
  if (!params?.provisioner || typeof params.provisioner.plan !== 'function') {
    throw new Error('[openAddDeviceWizard] provisioner obrigatório');
  }
  injectStyles();
  const provisioner = params.provisioner;
  const now = params.now ?? (() => Date.now());
  const newId = params.newId ?? randomId;
  const tabId = params.tabId ?? newId();
  const iso = () => new Date(now()).toISOString();

  let backend: WizardStorageBackend;
  try {
    backend = params.storage ?? window.localStorage;
    if (!backend) backend = unavailableBackend();
  } catch {
    backend = unavailableBackend();
  }
  const storage: WizardStorage = createWizardStorage({ backend, userId: params.userId, now });

  let state: WizardState = initialWizardState();
  let catalog: StoreSegment[] = DEFAULT_STORE_SEGMENTS;
  let assetFilter = '';
  let openRecovery: string | null = null;
  let staleLockOp: OperationRecord | null = null;
  let closed = false;
  let pending: Promise<unknown> = Promise.resolve();
  const track = <T>(p: Promise<T>): Promise<T> => {
    const settled = p.then(
      () => undefined,
      () => undefined
    );
    pending = pending.then(() => settled);
    return p;
  };

  const modal: StandardModalInstance = openStandardModal({
    title: 'Novo medidor de energia — Lojas',
    icon: '⚡',
    bodyHtml: '<div class="myio-adw"><div class="myio-adw__dots"></div><p class="myio-adw__sub"></p><div class="myio-adw__content"></div></div>',
    width: 900,
    container: params.container,
    buttons: [
      { label: 'Fechar', value: 'cancel', variant: 'secondary' },
      { label: 'Voltar', value: 'back', variant: 'secondary', closeOnClick: false },
      { label: 'Salvar rascunho', value: 'aux', variant: 'secondary', closeOnClick: false },
      { label: 'Continuar', value: 'next', variant: 'primary', closeOnClick: false },
    ],
    onButton: (v) => {
      if (v === 'back') onBack();
      else if (v === 'aux') onAux();
      else if (v === 'next') onNext();
    },
    onClose: () => {
      closed = true;
      // fechar com algo digitado e não enviado ⇒ rascunho
      if (hasUnsentInput(state)) saveDraft(true);
      params.onClose?.();
    },
  });
  const body = modal.getBodyEl();
  const q = <T extends HTMLElement>(sel: string) => body.querySelector<T>(sel);
  const contentEl = () => q<HTMLElement>('.myio-adw__content') as HTMLElement;

  // ── estado ────────────────────────────────────────────────────────────────

  /** Atualiza o estado; `render` = redesenha a etapa (nunca durante a digitação). */
  function dispatch(action: WizardAction, render = true): void {
    const before = state.phase;
    state = wizardReducer(state, action);
    if (closed) return;
    if (render || before !== state.phase) renderAll();
    else refreshDerived();
  }

  const item = () => state.items[state.cursor];
  const ctx = () => state.context;
  const customerId = () => ctx()?.customerTB_ID;

  function saveDraft(silent = false): boolean {
    const draft = buildDraft(state, iso());
    if (!draft) return false;
    try {
      storage.saveDraft(draft);
      if (!silent) dispatch({ type: 'MESSAGE', message: 'Rascunho salvo. Nada foi gravado nos sistemas.' });
      return true;
    } catch {
      if (!silent) dispatch({ type: 'MESSAGE', message: 'Não foi possível salvar o rascunho neste navegador.' });
      return false;
    }
  }

  // ── HTML por etapa ────────────────────────────────────────────────────────

  function dotsHtml(): string {
    return dotStates(state)
      .map(
        (d, i) => `<div class="myio-adw__dot" data-dot="${d.key}" data-state="${d.state}"${d.tooltip ? ` title="${esc(d.tooltip)}"` : ''}>
          <span class="myio-adw__dot-circle">${d.state === 'done' ? '✓' : i + 1}</span><span>${esc(d.label)}</span></div>`
      )
      .join('');
  }

  const errHtml = (field: string) => `<small class="myio-adw__err" data-err="${field}" role="alert">${esc(state.errors[field] || '')}</small>`;
  const messageHtml = () => (state.message ? `<p class="myio-adw__note myio-adw__note--info" data-message role="status">${esc(state.message)}</p>` : '');

  /** "Desfazer lote" só aparece se o host oferece o desfazer e o lote criou algo (e ainda não foi desfeito). */
  const canUndo = (op: OperationRecord | null): boolean =>
    !!op && typeof provisioner.planUndo === 'function' && typeof provisioner.undo === 'function' && operationCanUndo(op);

  function entryHtml(): string {
    const ops = storage.listOperations(customerId());
    const drafts = storage.listDrafts(customerId());
    const opCards = ops
      .map((op) => {
        const complete = isOperationComplete(op);
        return `<div class="myio-adw__card" data-op="${esc(op.batchId)}">
          <div class="myio-adw__card-head">
            <span class="myio-adw__card-title">${op.plan.length} ${op.plan.length === 1 ? 'dispositivo' : 'dispositivos'} · ${esc(ageText(op.acceptedAt, now()))}</span>
            <span class="myio-adw__chip ${complete ? 'myio-adw__chip--new' : 'myio-adw__chip--warn'}">${esc(operationBadge(op))}</span>
          </div>
          <div class="myio-adw__kv">${op.plan.map((p) => `<code>${esc(p.name)}</code>`).join(' ')}</div>
          <div class="myio-adw__chips">
            <button type="button" class="myio-adw__btn myio-adw__btn--primary" data-act="resume-op" data-id="${esc(op.batchId)}">${op.undo ? (isUndoPending(op) ? 'Retomar desfazer' : 'Ver') : 'Retomar'}</button>
            ${complete ? `<button type="button" class="myio-adw__btn" data-act="archive-op" data-id="${esc(op.batchId)}">Arquivar</button>` : ''}
            ${canUndo(op) ? `<button type="button" class="myio-adw__btn myio-adw__btn--danger" data-act="undo-plan" data-id="${esc(op.batchId)}">Desfazer lote…</button>` : ''}
          </div>
        </div>`;
      })
      .join('');
    const draftCards = drafts
      .map(
        (d) => `<div class="myio-adw__card" data-draft="${esc(d.itemsetId)}">
          <div class="myio-adw__card-head">
            <span class="myio-adw__card-title">${d.items.length} ${d.items.length === 1 ? 'item' : 'itens'} · ${esc(ageText(d.savedAt, now()))}</span>
            ${d.lastReasons[0] ? `<span class="myio-adw__chip myio-adw__chip--warn">${esc(d.lastReasons[0])}</span>` : ''}
          </div>
          <div class="myio-adw__chips">
            <button type="button" class="myio-adw__btn myio-adw__btn--primary" data-act="resume-draft" data-id="${esc(d.itemsetId)}">Retomar</button>
            <button type="button" class="myio-adw__btn myio-adw__btn--danger" data-act="discard-draft" data-id="${esc(d.itemsetId)}">Descartar</button>
          </div>
        </div>`
      )
      .join('');
    return `
      <p class="myio-adw__hint"><strong>Rascunhos de pré-setup não concluídos</strong></p>
      ${messageHtml()}
      ${ops.length ? `<p class="myio-adw__group-title">Operações em andamento</p>
        <p class="myio-adw__hint">Lotes que já gravaram algo. É possível retomar${typeof provisioner.undo === 'function' ? ' ou desfazer o lote (só o que ele mesmo criou)' : ''}: não há edição nem expiração.</p>${opCards}` : ''}
      ${drafts.length ? `<p class="myio-adw__group-title">Rascunhos</p>
        <p class="myio-adw__hint">Lotes editáveis, sem nenhuma gravação.</p>${draftCards}` : ''}`;
  }

  function modeHtml(): string {
    return `
      <p class="myio-adw__hint">Cadastre um ou vários medidores de energia da coluna Lojas. Nada é gravado antes de você aceitar o plano.</p>
      ${messageHtml()}
      <div class="myio-adw__row">
        <label class="myio-adw__choice ${state.mode === 'single' ? 'myio-adw__choice--on' : ''}"><input type="radio" name="adw-mode" value="single" data-act="mode"${state.mode === 'single' ? ' checked' : ''}/> <span><strong>Único</strong><br/><small>1 medidor</small></span></label>
        <label class="myio-adw__choice ${state.mode === 'batch' ? 'myio-adw__choice--on' : ''}"><input type="radio" name="adw-mode" value="batch" data-act="mode"${state.mode === 'batch' ? ' checked' : ''}/> <span><strong>Lote</strong><br/><small>${MIN_BATCH} a ${MAX_BATCH} medidores</small></span></label>
      </div>
      <div data-batch-options${state.mode === 'batch' ? '' : ' hidden'}>
        <label class="myio-adw__field" style="max-width:180px">
          <span class="myio-adw__label">Quantidade</span>
          <input class="myio-adw__input" type="number" min="${MIN_BATCH}" max="${MAX_BATCH}" data-act="quantity" value="${state.quantity}"/>
        </label>
        ${errHtml('quantity')}
        <label style="display:flex;gap:8px;align-items:center;font-size:13.5px;margin-top:8px">
          <input type="checkbox" data-act="same-asset"${state.sameAsset ? ' checked' : ''}/> Mesmo asset para todos
        </label>
      </div>`;
  }

  function centralHtml(): string {
    const it = item();
    const list = (ctx()?.centrals || [])
      .map(
        (c) => `<label class="myio-adw__choice ${it?.centralId === c.id ? 'myio-adw__choice--on' : ''}">
          <input type="radio" name="adw-central" data-act="central" value="${esc(c.id)}"${it?.centralId === c.id ? ' checked' : ''}/>
          <span style="flex:1"><strong>${esc(c.name)}</strong><br/><small>${esc(shortCentralId(c.id))} · ${c.deviceCount} ${c.deviceCount === 1 ? 'dispositivo' : 'dispositivos'}</small></span>
          <span class="myio-adw__chip ${c.role ? '' : 'myio-adw__chip--warn'}">${esc(centralRoleLabel(c.role))}</span>
        </label>`
      )
      .join('');
    return `<p class="myio-adw__hint">Escolha a central que recebe este medidor. Uma central sem papel definido nunca é escolhida automaticamente.</p>
      <div class="myio-adw__list">${list}</div>${errHtml('central')}`;
  }

  function assetListHtml(): string {
    const it = item();
    const f = assetFilter.trim().toLowerCase();
    const assets = selectableAssets(ctx()).filter((a) => !f || a.name.toLowerCase().includes(f));
    if (!assets.length) return '<p class="myio-adw__hint">Nenhum asset encontrado.</p>';
    return assets
      .map((a) => {
        const on = it?.asset?.mode === 'existing' && it.asset.tbId === a.tbId;
        const cands = a.identifierCandidates.length ? a.identifierCandidates.map(candidateLabel).join(' · ') : 'sem identificador conhecido';
        return `<button type="button" class="myio-adw__choice ${on ? 'myio-adw__choice--on' : ''}" aria-pressed="${on}" data-act="select-asset" data-id="${esc(a.tbId)}">
          <span style="flex:1"><strong>${esc(a.name)}</strong><br/><small>${esc(cands)}</small></span>
          <small>${a.deviceCount} ${a.deviceCount === 1 ? 'medidor' : 'medidores'}</small></button>`;
      })
      .join('');
  }

  function newAssetHtml(): string {
    const it = item();
    const c = ctx();
    const prefix = effectivePrefix(state);
    if (!it || !c) return '';
    const name = it.asset?.mode === 'new' ? it.asset.name : '';
    const own = name ? findOwnAssetByName(c, name) : null;
    const errors = validateItem(state, state.cursor);
    return `
      <div class="myio-adw__chips">
        <span class="myio-adw__chip">⚡ Medidor de energia</span>
        ${name ? `<span class="myio-adw__chip myio-adw__chip--new" data-asset-chip>🏬 ${esc(name)}</span>` : '<span class="myio-adw__chip myio-adw__chip--muted">🏬 —</span>'}
        ${prefix?.origin === 'typed' ? '<span class="myio-adw__chip myio-adw__chip--warn">prefixo digitado</span>' : ''}
      </div>
      ${own ? `<p class="myio-adw__note myio-adw__note--warn">O asset ${esc(own.name)} já existe neste cliente.
          <button type="button" class="myio-adw__btn" data-act="use-existing" data-id="${esc(own.tbId)}">Usar o asset existente ${esc(own.name)}</button></p>` : ''}
      ${errors.sharedNewAsset || it.sharedNewAssetConfirmed
        ? `<label class="myio-adw__note myio-adw__note--warn" style="display:flex;gap:8px;align-items:flex-start">
            <input type="checkbox" data-act="shared-new-asset"${it.sharedNewAssetConfirmed ? ' checked' : ''}/>
            <span>${esc(errors.sharedNewAsset || `Usar o mesmo asset ${name} para os dois dispositivos.`)}</span></label>`
        : ''}`;
  }

  function assetHtml(): string {
    const it = item();
    const c = ctx();
    const prefix = effectivePrefix(state);
    const missingPrefix = !c?.namePrefix;
    const tab = state.assetTab;
    return `
      ${missingPrefix
        ? `<div class="myio-adw__note myio-adw__note--warn">
            Cliente sem prefixo cadastrado no GCDR (metadata.namePrefix). Digite o prefixo para criar um asset novo neste lote:
            <div class="myio-adw__row" style="margin-top:6px;align-items:center">
              <input class="myio-adw__input" style="max-width:160px" data-act="prefix" maxlength="10" autocomplete="off" placeholder="Ex.: SMG" value="${esc(state.typedPrefix)}"/>
              <small>2 a 10 caracteres (A–Z, 0–9). Vale só para este lote: o wizard não grava o prefixo no GCDR.</small>
            </div>${errHtml('prefix')}
          </div>`
        : ''}
      <div class="myio-adw__tabs" role="tablist">
        <button type="button" class="myio-adw__tab" role="tab" data-act="tab" data-tab="existing" aria-selected="${tab === 'existing'}">📂 Asset existente</button>
        <button type="button" class="myio-adw__tab" role="tab" data-act="tab" data-tab="new" aria-selected="${tab === 'new'}"${prefix ? '' : ' disabled title="Cliente sem prefixo: digite o prefixo acima para habilitar"'}>➕ Novo asset</button>
      </div>
      ${tab === 'existing'
        ? `<input class="myio-adw__input" data-act="asset-filter" placeholder="Filtrar assets…" autocomplete="off" value="${esc(assetFilter)}"/>
           <div class="myio-adw__list" data-derived="assetList">${assetListHtml()}</div>`
        : `<label class="myio-adw__field">
             <span class="myio-adw__label">Identificador / LUC / SUC *</span>
             <input class="myio-adw__input" data-field="identifier" maxlength="${IDENTIFIER_MAX}" autocomplete="off" placeholder="Ex.: L501" value="${esc(it?.identifier || '')}"/>
             ${errHtml('identifier')}
           </label>
           <div data-derived="newAsset">${newAssetHtml()}</div>`}
      ${errHtml('asset')}`;
  }

  function nameHtml(): string {
    const row = preliminaryRows(state)[state.cursor];
    if (!row?.name) return '<span class="myio-adw__chip myio-adw__chip--muted">—</span>';
    return `<code>${esc(row.name)}</code><span class="myio-adw__prelim">preliminar</span>${
      row.nameOrigin === 'assetToken' ? ` <small>${esc(ASSET_TOKEN_ORIGIN_LABEL)}</small>` : ''
    }`;
  }

  function reconfirmHtml(): string {
    const it = item();
    if (!it) return '';
    const reason = reconfirmReason(state, it);
    if (!reason) return '';
    return `<label class="myio-adw__note myio-adw__note--warn" style="display:flex;gap:8px;align-items:flex-start">
      <input type="checkbox" data-act="identifier-confirmed"${it.identifierConfirmed ? ' checked' : ''}/>
      <span>${esc(reason)} <strong>Confirmo que o LUC desta loja é ${esc(it.identifier)}</strong></span></label>`;
  }

  function activityOptionsHtml(): string {
    const it = item();
    const seg = it?.commercial?.segment || '';
    const cur = it?.commercial?.activity || '';
    return `<option value="">${seg ? 'Selecione a atividade' : 'Escolha o segmento primeiro'}</option>${activitiesForSegment(catalog, seg, cur)
      .map((a) => `<option value="${esc(a)}"${a === cur ? ' selected' : ''}>${esc(a)}</option>`)
      .join('')}`;
  }

  function dataHtml(): string {
    const it = item();
    const c = ctx();
    if (!it || !c) return '';
    const central = c.centrals.find((x) => x.id === it.centralId);
    const mode = identifierModeOf(state, it);
    const asset = assetOfItem(state, it);
    let identifierField: string;
    if (it.asset?.mode === 'existing' && mode === 'locked') {
      const cand = asset?.identifierCandidates.find((x) => x.value.toUpperCase() === it.identifier);
      identifierField = `<input class="myio-adw__input" data-identifier-locked disabled value="${esc(it.identifier)}"/>
        <small class="myio-adw__hint">🔒 ${esc(cand ? candidateLabel(cand) : it.identifier)}</small>`;
    } else if (it.asset?.mode === 'existing' && mode === 'pick') {
      const seen: string[] = [];
      const opts = (asset?.identifierCandidates || [])
        .filter((x) => (seen.includes(x.value.toUpperCase()) ? false : (seen.push(x.value.toUpperCase()), true)))
        .map((x) => `<option value="${esc(x.value.toUpperCase())}"${x.value.toUpperCase() === it.identifier ? ' selected' : ''}>${esc(candidateLabel(x))}</option>`)
        .join('');
      identifierField = `<select class="myio-adw__input" data-field="identifier"><option value="">Escolha o identificador</option>${opts}</select>`;
    } else {
      identifierField = `<input class="myio-adw__input" data-field="identifier" maxlength="${IDENTIFIER_MAX}" autocomplete="off" placeholder="Ex.: L501" value="${esc(it.identifier)}"/>`;
    }
    const com = it.commercial || {};
    return `
      <div class="myio-adw__chips">
        <span class="myio-adw__chip">⚡ Medidor de energia</span>
        <span class="myio-adw__chip myio-adw__chip--muted" data-type-chip>🔒 ${WIZARD_DEVICE_PROFILE}</span>
        <span class="myio-adw__chip ${it.asset?.mode === 'new' ? 'myio-adw__chip--new' : ''}" data-derived="assetChip">🏬 ${esc(it.asset?.name || '—')}</span>
        <span class="myio-adw__chip myio-adw__chip--muted">📡 ${esc(central?.name || '—')}</span>
      </div>
      <label class="myio-adw__field">
        <span class="myio-adw__label">Etiqueta *</span>
        <input class="myio-adw__input" data-field="label" maxlength="${LABEL_MAX}" autocomplete="off" placeholder="Ex.: LOJA OUTBACK" value="${esc(it.label)}"/>
        ${errHtml('label')}
      </label>
      <div class="myio-adw__field">
        <span class="myio-adw__label">Identificador / LUC / SUC *</span>
        ${identifierField}
        ${errHtml('identifier')}
        <div data-derived="reconfirm">${reconfirmHtml()}</div>
        ${errHtml('identifierConfirmed')}
      </div>
      <div class="myio-adw__field">
        <span class="myio-adw__label">Endereço Modbus</span>
        <span class="myio-adw__hint" data-derived="address">${addressHintHtml()}</span>
      </div>
      </div>
      <div class="myio-adw__field">
        <span class="myio-adw__label">Nome do dispositivo</span>
        <div data-derived="name">${nameHtml()}</div>
      </div>
      <details${Object.keys(com).length ? ' open' : ''}>
        <summary>Dados de cadastro (opcional)</summary>
        <div class="myio-adw__row" style="margin-top:8px">
          <label class="myio-adw__field"><span class="myio-adw__hint">ABL</span><input class="myio-adw__input" data-field="abl" maxlength="50" autocomplete="off" value="${esc(com.abl || '')}"/></label>
          <label class="myio-adw__field"><span class="myio-adw__hint">Contrato</span><input class="myio-adw__input" data-field="contract" maxlength="100" autocomplete="off" value="${esc(com.contract || '')}"/></label>
        </div>
        <div class="myio-adw__row" style="margin-top:8px">
          <label class="myio-adw__field"><span class="myio-adw__hint">Segmento</span>
            <select class="myio-adw__input" data-field="segment"><option value="">Selecione o segmento</option>${catalog
              .map((s) => `<option value="${esc(s.segment)}"${s.segment === com.segment ? ' selected' : ''}>${esc(s.segment)}</option>`)
              .join('')}</select></label>
          <label class="myio-adw__field"><span class="myio-adw__hint">Atividade</span>
            <select class="myio-adw__input" data-field="activity" data-activity>${activityOptionsHtml()}</select></label>
        </div>
      </details>`;
  }

  const centralName = (id: string) => ctx()?.centrals.find((c) => c.id === id)?.name || id || '—';

  function reviewHtml(): string {
    const rows = preliminaryRows(state);
    const prefix = effectivePrefix(state);
    const blocked = new Set(state.blockers.map((b) => b.itemKey).filter(Boolean));
    const trs = state.items
      .map((it, i) => {
        const r = rows[i];
        const incomplete = Object.keys(validateItem(state, i)).length > 0;
        return `<tr data-item="${esc(it.itemKey)}" data-blocked="${blocked.has(it.itemKey) || incomplete}">
          <td>${i + 1}</td>
          <td>${esc(it.label || '—')}</td>
          <td>${esc(it.identifier || '—')}${it.identifierOrigin ? `<br/><small>${esc(IDENTIFIER_ORIGIN_LABEL[it.identifierOrigin] || it.identifierOrigin)}</small>` : ''}</td>
          <td>${r?.name ? `<code>${esc(r.name)}</code><span class="myio-adw__prelim">preliminar</span>${r.nameOrigin === 'assetToken' ? `<br/><small>${esc(ASSET_TOKEN_ORIGIN_LABEL)}</small>` : ''}` : '—'}</td>
          <td>🔒 ${WIZARD_DEVICE_PROFILE}</td>
          <td>${esc(it.asset?.name || '—')} ${it.asset ? `<span class="myio-adw__chip ${it.asset.mode === 'new' ? 'myio-adw__chip--new' : 'myio-adw__chip--muted'}">${it.asset.mode === 'new' ? 'novo' : 'existente'}</span>` : ''}</td>
          <td data-central-name>${esc(centralName(it.centralId))}</td>
          <td>${r?.address ? `${r.address.addrLow} / ${r.address.addrHigh}<span class="myio-adw__prelim">preliminar</span>` : '<small>calculado na validação</small>'}</td>
          <td>${r?.slaveId != null ? `${r.slaveId}<span class="myio-adw__prelim">preliminar</span>` : '<small>a definir na validação</small>'}</td>
          <td>${it.commercial && Object.keys(it.commercial).length ? '<span title="Com dados de cadastro">💼</span>' : ''}${incomplete ? ' <span title="Item incompleto">⚠️</span>' : ''}</td>
          <td style="white-space:nowrap">
            <button type="button" class="myio-adw__iconbtn" data-act="edit" data-index="${i}" title="Editar" aria-label="Editar dispositivo ${i + 1}">✏️</button>
            <button type="button" class="myio-adw__iconbtn" data-act="remove" data-index="${i}" title="Remover" aria-label="Remover dispositivo ${i + 1}">🗑️</button>
          </td></tr>`;
      })
      .join('');
    const routing = routingOf(state);
    return `
      <p class="myio-adw__hint">Revise os dados. Nome, slaveId e endereço são <strong>preliminares</strong>: os valores definitivos aparecem depois de <strong>Validar</strong>. Nada foi gravado.</p>
      ${messageHtml()}
      ${state.blockers.map((b) => `<p class="myio-adw__note myio-adw__note--block" role="alert">⛔ ${esc(b.message)}</p>`).join('')}
      ${!state.blockers.length && state.lastReasons.length ? `<p class="myio-adw__note myio-adw__note--warn">Última tentativa: ${esc(state.lastReasons.join(' · '))}</p>` : ''}
      <div class="myio-adw__tablewrap"><table class="myio-adw__table">
        <thead><tr><th>#</th><th>Etiqueta</th><th>Identificador</th><th>Nome</th><th>Tipo</th><th>Asset</th><th>Central</th><th>Endereço</th><th>slaveId</th><th></th><th></th></tr></thead>
        <tbody>${trs}</tbody></table></div>
      ${prefix ? `<p class="myio-adw__hint" data-prefix-origin>Prefixo do cliente: <code>${esc(prefix.value)}</code> — origem: <strong>${prefix.origin === 'typed' ? 'digitado' : 'GCDR'}</strong></p>` : '<p class="myio-adw__hint" data-prefix-origin>Cliente sem prefixo: os nomes usam o nome do asset.</p>'}
      ${routing.kind === 'auto' ? `<p class="myio-adw__hint">Central definida automaticamente: <strong>${esc(routing.central.name)}</strong></p>` : ''}
      <details><summary>Ver mais detalhes</summary>
        <div class="myio-adw__kv">rascunho <code>${esc(state.draftId)}</code><br/>
        ${state.items.map((it, i) => `item ${i + 1}: <code>${esc(it.itemKey)}</code> · central <code>${esc(it.centralId)}</code>`).join('<br/>')}</div>
      </details>`;
  }

  /** O endereço nunca é digitado: é calculado do slaveId. Aqui só o valor PRELIMINAR. */
  function addressHintHtml(): string {
    const row = preliminaryRows(state)[state.cursor];
    return row?.address
      ? `Calculado pelo wizard a partir do slaveId: <code>${row.address.addrLow} / ${row.address.addrHigh}</code><span class="myio-adw__prelim">preliminar</span>. Configure o medidor com o endereço do <strong>plano definitivo</strong>.`
      : 'Calculado pelo wizard a partir do slaveId, na validação. Configure o medidor com o endereço do <strong>plano definitivo</strong>.';
  }

  function planHtml(): string {
    const plan = state.plan;
    if (!plan) return '';
    const previous = state.replanKeys && state.op ? state.op.plan : state.shownPlan;
    const changes = diffPlans(previous, plan.items);
    const cell = (itemKey: string, field: 'addrLow' | 'addrHigh' | 'slaveId' | 'name', value: string | number) => {
      const before = changes[itemKey]?.[field];
      return before === undefined ? esc(value) : `<span class="myio-adw__changed" data-changed="${field}">${esc(value)}<small>antes: ${esc(before)}</small></span>`;
    };
    const rows = plan.items
      .map(
        (p, i) => `<tr data-item="${esc(p.itemKey)}"${state.replanKeys && !state.replanKeys.includes(p.itemKey) ? ' hidden' : ''}>
          <td>${i + 1}</td><td><code>${cell(p.itemKey, 'name', p.name)}</code></td><td>${esc(p.label)}</td>
          <td>${esc(p.identifier)}<br/><small>${esc(IDENTIFIER_ORIGIN_LABEL[p.identifierOrigin] || p.identifierOrigin)}</small></td>
          <td>${esc(p.asset.name)} <span class="myio-adw__chip ${p.asset.mode === 'new' ? 'myio-adw__chip--new' : 'myio-adw__chip--muted'}">${p.asset.mode === 'new' ? 'novo' : 'existente'}</span></td>
          <td data-central-name>${esc(plan.centrals.find((c) => c.id === p.centralId)?.name || p.centralId)}</td>
          <td>${cell(p.itemKey, 'addrLow', p.addrLow)} / ${cell(p.itemKey, 'addrHigh', p.addrHigh)}</td>
          <td>${cell(p.itemKey, 'slaveId', p.slaveId)}</td></tr>`
      )
      .join('');
    const sysName: Record<string, string> = { tb: 'ThingsBoard', gcdr: 'GCDR', ingestion: 'Ingestion' };
    return `
      <p class="myio-adw__note myio-adw__note--ok"><strong>Plano definitivo.</strong> Estes são os valores finais. Nada foi gravado ainda — ao aceitar, o plano é salvo neste navegador e só então gravado.</p>
      ${Object.keys(changes).length ? '<p class="myio-adw__note myio-adw__note--warn" data-plan-changed>⚠️ O plano mudou em relação ao que foi mostrado antes. Confira os valores destacados e aceite de novo.</p>' : ''}
      ${plan.warnings.map((w) => `<p class="myio-adw__note myio-adw__note--warn">⚠️ ${esc(w.message)}</p>`).join('')}
      <div class="myio-adw__tablewrap"><table class="myio-adw__table">
        <thead><tr><th>#</th><th>Nome final</th><th>Etiqueta</th><th>Identificador</th><th>Asset</th><th>Central</th><th>Endereço</th><th>slaveId</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      <div class="myio-adw__kv">
        <strong>Assets a criar:</strong> ${plan.assetsToCreate.length ? plan.assetsToCreate.map((a) => `<code>${esc(a.name)}</code> em ${a.systems.map((s) => sysName[s]).join(' → ')}`).join('; ') : 'nenhum'}<br/>
        <strong>Centrais:</strong> ${plan.centrals.map((c) => `${esc(c.name)} — MQTT Sync ${c.mqtt === 'enable' ? 'ativo (será pausado durante a gravação)' : c.mqtt === 'disable' ? 'PAUSADO' : 'desconhecido'}`).join('; ')}<br/>
        ${plan.namePrefix ? `<strong>Prefixo:</strong> <code>${esc(plan.namePrefix)}</code> (${plan.namePrefixOrigin === 'typed' ? 'digitado' : 'GCDR'})` : ''}
      </div>
      <details><summary>Ver mais detalhes</summary>
        <div class="myio-adw__kv" data-plan-details>${plan.centrals
          .map(
            (c) =>
              `central <strong>${esc(c.name)}</strong> · id <code>${esc(c.id)}</code>${
                hasDistinctHardware(c) ? ` · hardware <code data-hardware-id>${esc(c.hardwareId)}</code> <small>(a central é acessada por este uuid; GCDR e Ingestion usam o id)</small>` : ''
              }`
          )
          .join('<br/>')}</div>
      </details>
      <p class="myio-adw__hint">Regra do piloto: um lote por central por vez, e nenhuma execução do Pre-Setup nesta central durante o cadastro.</p>`;
  }

  function eventsHtml(): string {
    const nameOf = (key?: string) => state.op?.plan.find((p) => p.itemKey === key)?.name;
    return `<ol class="myio-adw__steps" data-derived="events">${state.events
      .filter((e) => e.status !== 'running')
      .map(
        (e) => `<li><span aria-hidden="true">${EVENT_ICON[e.status]}</span><b>${SYSTEM_TEXT[e.system]}</b>
          <span>${esc(nameOf(e.itemKey) || (e.centralId ? centralName(e.centralId) : ''))}${e.message ? ` — ${esc(e.message)}` : ''}${e.resourceState ? ` <small>(${STATE_TEXT[e.resourceState]})</small>` : ''}</span></li>`
      )
      .join('')}</ol>`;
  }

  function applyingHtml(): string {
    return `<p class="myio-adw__hint">${state.phase === 'persisting' ? 'Salvando o plano neste navegador…' : 'Gravando… não feche esta janela.'}</p>${eventsHtml()}`;
  }

  // ── Slice D — "Desfazer lote" ─────────────────────────────────────────────

  const mqttFailHtml = (op: OperationRecord) =>
    Object.entries(op.centrals)
      .filter(([, c]) => c.mqtt.restoreRequired)
      .map(([id]) => `<p class="myio-adw__note myio-adw__note--block" data-mqtt-failed>🚨 MQTT Sync NÃO foi retomado — reativar na central ${esc(centralName(id))}.</p>`)
      .join('');

  function undoPlanHtml(): string {
    const plan = state.undoPlan;
    const op = state.op;
    if (!plan || !op) return '';
    const ACTION: Record<string, [string, string]> = {
      remove: ['Será removido', 'myio-adw__chip--warn'],
      refuse: ['Não será tocado', 'myio-adw__chip--new'],
      blocked: ['Não foi possível conferir', 'myio-adw__chip--warn'],
      none: ['Nada a remover', 'myio-adw__chip--new'],
    };
    const res = (label: string, r: UndoPlanResource) => `<span data-verdict="${r.verdict}"><strong>${label}</strong>: ${UNDO_VERDICT_TEXT[r.verdict]}</span>`;
    const items = plan.items
      .map(
        (i) => `<div class="myio-adw__card" data-undo-item="${esc(i.itemKey)}" data-action="${i.action}">
          <div class="myio-adw__card-head">
            <span class="myio-adw__card-title"><code>${esc(i.name)}</code> · slave ${i.slaveId} · ${esc(centralName(i.centralId))}</span>
            <span class="myio-adw__chip ${ACTION[i.action][1]}">${ACTION[i.action][0]}</span>
          </div>
          <small>${res('Central', i.systems.central)} · ${res('ThingsBoard', i.systems.tb)} · ${res('Ingestion', i.systems.ingestion)} · ${res('GCDR', i.systems.gcdr)}</small>
          ${i.reason ? `<br/><small data-undo-reason>${esc(i.reason)}</small>` : ''}
        </div>`
      )
      .join('');
    const assets = plan.assets
      .map(
        (a) => `<div class="myio-adw__card" data-undo-asset="${esc(a.name)}" data-action="${a.action}">
          <div class="myio-adw__card-head">
            <span class="myio-adw__card-title">Asset <code>${esc(a.name)}</code></span>
            <span class="myio-adw__chip ${a.action === 'remove-if-empty' ? 'myio-adw__chip--warn' : 'myio-adw__chip--new'}">${a.action === 'remove-if-empty' ? 'Removido se continuar vazio' : 'Mantido'}</span>
          </div>
          <small>${res('ThingsBoard', a.systems.tb)} · ${res('GCDR', a.systems.gcdr)} · ${res('Ingestion', a.systems.ingestion)}</small>
          ${a.reason ? `<br/><small>${esc(a.reason)}</small>` : ''}
        </div>`
      )
      .join('');
    const removing = plan.items.filter((i) => i.action === 'remove').length;
    return `
      <p class="myio-adw__note myio-adw__note--block" role="alert" data-undo-warning><strong>Desfazer lote REMOVE dispositivos dos sistemas reais</strong>
        (central, ThingsBoard, Ingestion e GCDR). Só é removido o que este lote criou e que continua comprovadamente dele;
        o que foi alterado depois fica como está. Esta ação não tem volta.</p>
      ${messageHtml()}
      ${plan.blockers.map((b) => `<p class="myio-adw__note myio-adw__note--block" data-undo-blocker>⛔ ${esc(b)}</p>`).join('')}
      ${plan.warnings.map((w) => `<p class="myio-adw__note myio-adw__note--warn">⚠️ ${esc(w)}</p>`).join('')}
      <p class="myio-adw__group-title">Plano de desfazer — ${removing} de ${plan.items.length} ${plan.items.length === 1 ? 'dispositivo' : 'dispositivos'}</p>
      ${items}
      ${assets ? `<p class="myio-adw__group-title">Assets criados pelo lote</p>${assets}` : ''}
      <details><summary>Ver mais detalhes</summary><div class="myio-adw__kv" data-undo-details>
        Ordem: o slave sai da central e a ausência é conferida em <code>/api/state</code> antes de qualquer remoção no ThingsBoard, Ingestion e GCDR.
        O MQTT Sync da central é pausado durante a remoção e retomado ao final.<br/>
        ${plan.centrals.map((c) => `Central <code>${esc(c.name)}</code>: ${c.online ? 'online' : 'OFFLINE'} · MQTT Sync ${esc(c.mqtt)} · ${c.slavesToRemove} slave(s) a remover`).join('<br/>')}<br/>
        No Ingestion a remoção é lógica: o par central/slaveId deste lote continua reservado lá.
      </div></details>
      ${plan.ok
        ? `<label class="myio-adw__hint" style="display:block;margin-top:10px">Para confirmar, digite <strong>${UNDO_CONFIRM_WORD}</strong>:
            <input class="myio-adw__input" style="max-width:200px" data-undo-confirm autocomplete="off" placeholder="${UNDO_CONFIRM_WORD}"/></label>`
        : '<p class="myio-adw__hint">Nada será removido enquanto houver bloqueio. Volte e tente de novo depois de resolver.</p>'}`;
  }

  function undoResultHtml(): string {
    const op = state.op;
    const u = op?.undo;
    if (!op || !u) return '';
    const pending = isUndoPending(op);
    const outcome = state.undoResult?.outcome;
    const allUndone = Object.values(u.items).every((i) => i.status === 'undone');
    const headline =
      outcome === 'blocked'
        ? `<p class="myio-adw__note myio-adw__note--block" data-undo-outcome="blocked">${esc(state.message || 'O desfazer não pôde começar. Nada foi removido.')}</p>`
        : pending
          ? `<p class="myio-adw__note myio-adw__note--warn" data-undo-outcome="partial"><strong>Desfazer parcial.</strong> ${esc(state.message || 'Use "Retomar desfazer": só o que o plano aceito marcou será removido.')}</p>`
          : allUndone
            ? '<p class="myio-adw__note myio-adw__note--ok" data-undo-outcome="undone">✅ Lote desfeito. Recarregue o dashboard para atualizar os cards.</p>'
            : '<p class="myio-adw__note myio-adw__note--warn" data-undo-outcome="undone-with-refusals"><strong>Desfazer concluído, com itens mantidos.</strong> O que deixou de ser comprovadamente do lote não foi tocado.</p>';
    const STATUS: Record<string, [string, string]> = {
      undone: ['Desfeito', 'myio-adw__chip--new'],
      refused: ['Mantido — não removido', 'myio-adw__chip--warn'],
      pending: ['Pendente', 'myio-adw__chip--warn'],
    };
    const step = (label: string, s: UndoStep) => `<strong>${label}</strong>: ${UNDO_STEP_TEXT[s.state]}`;
    const items = op.plan
      .map((p) => {
        const ui = u.items[p.itemKey];
        if (!ui) return '';
        const manual = undoItemNeedsManual(op, p.itemKey);
        return `<div class="myio-adw__card" data-undo-item="${esc(p.itemKey)}" data-status="${ui.status}">
          <div class="myio-adw__card-head">
            <span class="myio-adw__card-title">${esc(p.label)} · <code>${esc(p.name)}</code></span>
            <span class="myio-adw__chip ${STATUS[ui.status][1]}">${op.items[p.itemKey]?.status === 'resolved-manually' && ui.status === 'refused' ? 'Resolvido manualmente' : STATUS[ui.status][0]}</span>
          </div>
          <small>${step('Central', ui.central)} · ${step('ThingsBoard', ui.tb)} · ${step('Ingestion', ui.ingestion)} · ${step('GCDR', ui.gcdr)}</small>
          ${ui.reason ? `<br/><small data-undo-reason>${esc(ui.reason)}</small>` : ''}
          ${manual
            ? `<div class="myio-adw__chips" style="margin-top:6px">
                <small>Parte deste item já foi removida. Confira e conclua à mão pelos ids: TB <code>${esc(ui.tb.id || '—')}</code> · Ingestion <code>${esc(ui.ingestion.id || '—')}</code> · GCDR <code>${esc(ui.gcdr.id || '—')}</code>.</small>
                <input class="myio-adw__input" style="max-width:240px" data-resolve-name="${esc(p.itemKey)}" placeholder="Digite o nome do dispositivo" autocomplete="off"/>
                <button type="button" class="myio-adw__btn" data-act="resolve" data-id="${esc(p.itemKey)}">Marcar como resolvido manualmente</button>
              </div>`
            : ''}
        </div>`;
      })
      .join('');
    const assets = Object.entries(u.assets)
      .map(([name, a]) => {
        const part = (label: string, s: UndoStep) => (s.state === 'none' ? '' : `<strong>${label}</strong>: ${UNDO_STEP_TEXT[s.state]}${s.reason && s.state !== 'removed' && s.state !== 'gone' ? ` <small>(${esc(s.reason)})</small>` : ''}`);
        return `<div class="myio-adw__card" data-undo-asset="${esc(name)}"><div class="myio-adw__card-head"><span class="myio-adw__card-title">Asset <code>${esc(name)}</code></span></div>
          <small>${[part('ThingsBoard', a.tb), part('GCDR', a.gcdr), part('Ingestion', a.ingestion)].filter(Boolean).join(' · ')}</small></div>`;
      })
      .join('');
    return `
      ${headline}${mqttFailHtml(op)}
      ${staleLockOp ? `<p class="myio-adw__note myio-adw__note--warn" data-stale-lock>Outra aba parou de responder — assumir esta operação?
          <button type="button" class="myio-adw__btn" data-act="takeover">Assumir</button></p>` : ''}
      ${outcome !== 'blocked' && state.message && !pending ? messageHtml() : ''}
      <p class="myio-adw__group-title">Dispositivos do lote</p>${items}
      ${assets ? `<p class="myio-adw__group-title">Assets criados pelo lote</p>${assets}` : ''}
      <p class="myio-adw__hint">Aceito por ${esc(u.acceptedBy || '—')} · ${esc(ageText(u.acceptedAt, now()))} · tentativa ${u.attempts}</p>
      ${state.events.length ? `<details><summary>Ver mais detalhes</summary>${eventsHtml()}</details>` : ''}`;
  }

  function journalHtml(op: OperationRecord, itemKey: string): string {
    const p = op.plan.find((x) => x.itemKey === itemKey);
    const j: ItemJournal | undefined = op.items[itemKey];
    if (!p || !j) return '';
    const line = (label: string, s: { state: ResourceState; id?: string; lastError?: string }) =>
      `${STATE_ICON[s.state]} <strong>${label}</strong>: ${STATE_TEXT[s.state]}${s.id ? ` · id <code>${esc(s.id)}</code>` : ''}${s.lastError ? ` · <small>${esc(s.lastError)}</small>` : ''}`;
    return `<div class="myio-adw__kv" data-recovery="${esc(itemKey)}">
      <strong>Valores congelados</strong><br/>
      nome <code>${esc(p.name)}</code> · slaveId <code>${p.slaveId}</code> · endereço <code>${p.addrLow}/${p.addrHigh}</code><br/>
      ingestionId <code>${esc(p.ingestionId)}</code> · central <code>${esc(centralName(p.centralId))}</code> · asset <code>${esc(p.asset.name)}</code><br/>
      ${line('GCDR', j.gcdr)}<br/>${line('Ingestion', j.ingestion)}<br/>${line('ThingsBoard', j.tb)}${j.tb.id ? ` · <a href="/entities/devices/${encodeURIComponent(j.tb.id)}" target="_blank" rel="noopener" data-tb-link>abrir no ThingsBoard</a>` : ''}${j.tb.completion && j.tb.completion !== 'done' ? ` · etapa <code>${j.tb.completion}</code>` : ''}<br/>${line('Central', j.central)}<br/>
      <div class="myio-adw__chips" style="margin-top:6px">
        <button type="button" class="myio-adw__btn" data-act="verify" data-id="${esc(itemKey)}">Verificar de novo</button>
        ${j.status === 'conflict' || j.status === 'pending-reconciliation'
          ? `<input class="myio-adw__input" style="max-width:240px" data-resolve-name="${esc(itemKey)}" placeholder="Digite o nome do dispositivo" autocomplete="off"/>
             <button type="button" class="myio-adw__btn" data-act="resolve" data-id="${esc(itemKey)}">Marcar como resolvido manualmente</button>`
          : ''}
      </div>
      <small>Não há exclusão automática: a recuperação é manual, pelos ids acima.</small></div>`;
  }

  function resultHtml(): string {
    const op = state.op;
    if (!op) return '';
    const result = state.result;
    const complete = isOperationComplete(op);
    const done = op.plan.filter((p) => ['done', 'resolved-manually'].includes(op.items[p.itemKey].status));
    const todo = op.plan.filter((p) => !['done', 'resolved-manually'].includes(op.items[p.itemKey].status));
    const outcome = result?.outcome;
    const headline = complete
      ? '<p class="myio-adw__note myio-adw__note--ok">✅ Todos os dispositivos foram cadastrados. Recarregue o dashboard para ver os cards na coluna Lojas.</p>'
      : outcome === 'conflict'
        ? `<p class="myio-adw__note myio-adw__note--block" data-outcome="conflict"><strong>Conflito — central em uso.</strong> ${esc(state.message || '')}</p>`
        : outcome === 'reconcile'
          ? '<p class="myio-adw__note myio-adw__note--warn" data-outcome="reconcile"><strong>Aguardando reconciliação.</strong> Não foi possível confirmar um recurso. Nada foi renomeado, recriado ou apagado.</p>'
          : outcome === 'blocked'
            ? `<p class="myio-adw__note myio-adw__note--block" data-outcome="blocked">${esc(state.message || 'A gravação não pôde começar.')}</p>`
            : `<p class="myio-adw__note myio-adw__note--warn" data-outcome="partial"><strong>${done.length ? 'Gravação parcial.' : 'Operação pendente.'}</strong> ${esc(state.message || 'Use "Tentar de novo": o plano congelado é repetido, sem recalcular nomes nem slaveIds.')}</p>`;
    const mqttFail = Object.entries(op.centrals)
      .filter(([, c]) => c.mqtt.restoreRequired)
      .map(([id]) => `<p class="myio-adw__note myio-adw__note--block" data-mqtt-failed>🚨 MQTT Sync NÃO foi retomado — reativar na central ${esc(centralName(id))}.</p>`)
      .join('');
    const sys = (j: ItemJournal) => `GCDR ${STATE_ICON[j.gcdr.state]} · Ingestion ${STATE_ICON[j.ingestion.state]} · ThingsBoard ${STATE_ICON[j.tb.state]} · Central ${STATE_ICON[j.central.state]}`;
    const doneHtml = done
      .map((p) => `<div class="myio-adw__card" data-done="${esc(p.itemKey)}"><div class="myio-adw__card-head"><span class="myio-adw__card-title">${esc(p.label)} · <code>${esc(p.name)}</code></span><small>${op.items[p.itemKey].status === 'resolved-manually' ? `resolvido manualmente por ${esc(op.items[p.itemKey].resolvedBy || '—')}` : sys(op.items[p.itemKey])}</small></div></div>`)
      .join('');
    const todoHtml = todo
      .map((p) => {
        const j = op.items[p.itemKey];
        const reason = result?.pending.find((x) => x.itemKey === p.itemKey)?.reason;
        const editable = !itemHasEffects(j);
        return `<div class="myio-adw__card" data-todo="${esc(p.itemKey)}">
          <div class="myio-adw__card-head">
            <span class="myio-adw__card-title">${esc(p.label)} · <code>${esc(p.name)}</code></span>
            <span class="myio-adw__chip myio-adw__chip--warn">${esc(STATUS_TEXT[j.status] || j.status)}</span>
          </div>
          <small>${sys(j)}${reason ? ` — ${esc(reason)}` : ''}</small>
          <div class="myio-adw__chips">
            <button type="button" class="myio-adw__btn" data-act="recovery" data-id="${esc(p.itemKey)}">Recuperação guiada</button>
            ${editable ? '<small>sem efeito externo — pode ser replanejado</small>' : '<small>com efeito externo — só retomar</small>'}
          </div>
          ${openRecovery === p.itemKey ? journalHtml(op, p.itemKey) : ''}
        </div>`;
      })
      .join('');
    const replan = (result?.replannable || []).filter((k) => replannableItemKeys(op).includes(k));
    return `
      ${headline}${mqttFail}
      ${staleLockOp ? `<p class="myio-adw__note myio-adw__note--warn" data-stale-lock>Outra aba parou de responder — assumir esta operação?
          <button type="button" class="myio-adw__btn" data-act="takeover">Assumir</button></p>` : ''}
      ${replan.length ? `<p class="myio-adw__note myio-adw__note--warn">${replan.length} ${replan.length === 1 ? 'item sem efeito externo teve' : 'itens sem efeito externo tiveram'} o slaveId ou o endereço tomado.
          <button type="button" class="myio-adw__btn" data-act="replan">Replanejar e aceitar de novo</button></p>` : ''}
      ${done.length ? `<p class="myio-adw__group-title">Concluídos</p>${doneHtml}` : ''}
      ${todo.length ? `<p class="myio-adw__group-title">Precisam de ação</p>${todoHtml}` : ''}
      ${state.events.length ? `<details><summary>Ver mais detalhes</summary>${eventsHtml()}</details>` : ''}
      ${canUndo(op) ? `<p class="myio-adw__hint" style="margin-top:14px" data-undo-entry>Cadastrou errado? É possível remover o que este lote criou — antes, o wizard mostra o que seria removido.
          <button type="button" class="myio-adw__btn myio-adw__btn--danger" data-act="undo-plan" data-id="${esc(op.batchId)}">Desfazer lote…</button></p>` : ''}`;
  }

  function storageStopHtml(): string {
    let json = '';
    try {
      json = state.op ? exportOperationJson(state.op) : '';
    } catch {
      json = '';
    }
    return `
      <p class="myio-adw__note myio-adw__note--block" role="alert"><strong>Armazenamento do navegador indisponível — exporte o registro.</strong>
        ${state.op?.undo ? 'O desfazer' : 'A gravação'} parou antes da próxima alteração. Guarde o registro abaixo: ele é o único histórico desta operação.</p>
      ${Object.entries(state.op?.centrals || {})
        .filter(([, c]) => c.mqtt.restoreRequired)
        .map(([id]) => `<p class="myio-adw__note myio-adw__note--block" data-mqtt-failed>🚨 MQTT Sync NÃO foi retomado — reativar na central ${esc(centralName(id))}.</p>`)
        .join('')}
      <div class="myio-adw__chips">
        <button type="button" class="myio-adw__btn myio-adw__btn--primary" data-act="copy-json">Copiar JSON</button>
        <button type="button" class="myio-adw__btn" data-act="download-json">Baixar</button>
      </div>
      <pre data-export>${esc(json)}</pre>`;
  }

  function contentHtml(): string {
    switch (state.phase) {
      case 'loading':
        return '<p class="myio-adw__hint">Carregando dados do cliente…</p>';
      case 'fatal':
        return `<p class="myio-adw__note myio-adw__note--block" role="alert">⛔ ${esc(state.fatal || 'Cadastro indisponível.')}</p>`;
      case 'entry':
        return entryHtml();
      case 'mode':
        return modeHtml();
      case 'central':
        return centralHtml();
      case 'asset':
        return assetHtml();
      case 'data':
        return dataHtml();
      case 'review':
        return reviewHtml();
      case 'validating':
        return '<p class="myio-adw__hint">Validando com os sistemas e com a central… nenhuma gravação é feita nesta etapa.</p>';
      case 'plan':
        return planHtml();
      case 'persisting':
      case 'applying':
        return applyingHtml();
      case 'result':
        return resultHtml();
      case 'aborted':
        return `<p class="myio-adw__note myio-adw__note--block" role="alert" data-aborted>${esc(state.message || PLAN_NOT_SAVED_MESSAGE)}</p>`;
      case 'draft-saved':
        return `<p class="myio-adw__note myio-adw__note--warn" role="status" data-draft-saved>${esc(state.message || '')}</p>
          ${state.lastReasons.map((r) => `<p class="myio-adw__note myio-adw__note--block">⛔ ${esc(r)}</p>`).join('')}`;
      case 'storage-stop':
        return storageStopHtml();
      case 'undo-planning':
        return '<p class="myio-adw__hint" data-undo-planning>Conferindo, recurso a recurso, o que pode ser removido… nenhuma remoção é feita nesta etapa.</p>';
      case 'undo-plan':
        return undoPlanHtml();
      case 'undoing':
        return `<p class="myio-adw__hint" data-undoing>Removendo… não feche esta janela.</p>${eventsHtml()}`;
      case 'undo-result':
        return undoResultHtml();
      default:
        return '';
    }
  }

  function syncButtons(): void {
    const set = (value: string, label: string | null, disabled = false) =>
      modal.setButton(value, label === null ? { hidden: true } : { hidden: false, label, disabled });
    const op = state.op;
    const anyDone = !!op && op.plan.some((p) => op.items[p.itemKey].status === 'done');
    const complete = !!op && isOperationComplete(op);
    set('cancel', 'Fechar');
    switch (state.phase) {
      case 'entry':
        set('back', null);
        set('aux', null);
        set('next', 'Novo cadastro');
        break;
      case 'mode':
        set('back', null);
        set('aux', null);
        set('next', 'Continuar');
        break;
      case 'central':
      case 'asset':
      case 'data':
        set('back', 'Voltar');
        set('aux', null);
        set('next', state.phase === 'data' && (state.returnToReview || state.cursor >= state.items.length - 1) ? 'Revisar' : 'Continuar');
        break;
      case 'review':
        set('back', 'Voltar');
        set('aux', 'Salvar rascunho');
        set('next', 'Validar');
        break;
      case 'plan':
        set('back', 'Voltar');
        set('aux', null);
        set('next', 'Aceitar plano e cadastrar');
        break;
      case 'validating':
      case 'persisting':
      case 'applying':
      case 'loading':
        set('back', null);
        set('aux', null);
        set('next', state.phase === 'applying' ? 'Gravando…' : 'Aguarde…', true);
        break;
      case 'result':
        set('back', null);
        if (complete) {
          set('aux', 'Arquivar');
          set('next', 'Recarregar dashboard');
        } else {
          set('aux', anyDone ? 'Recarregar dashboard' : null);
          set('next', state.result?.outcome === 'reconcile' ? 'Verificar de novo' : 'Tentar de novo');
        }
        break;
      case 'draft-saved':
        set('back', null);
        set('aux', null);
        set('next', 'Voltar à revisão');
        break;
      case 'undo-planning':
      case 'undoing':
        set('back', null);
        set('aux', null);
        set('next', state.phase === 'undoing' ? 'Removendo…' : 'Aguarde…', true);
        break;
      case 'undo-plan':
        set('back', 'Voltar');
        set('aux', null);
        set('next', 'Desfazer lote', !state.undoPlan?.ok);
        break;
      case 'undo-result':
        set('back', null);
        if (op && isUndoPending(op)) {
          set('aux', null);
          set('next', 'Retomar desfazer');
        } else {
          set('aux', complete ? 'Arquivar' : null);
          set('next', 'Recarregar dashboard');
        }
        break;
      default:
        set('back', null);
        set('aux', null);
        set('next', null);
    }
  }

  function renderAll(): void {
    if (closed) return;
    const dots = q<HTMLElement>('.myio-adw__dots');
    if (dots) dots.innerHTML = dotsHtml();
    const sub = q<HTMLElement>('.myio-adw__sub');
    if (sub) {
      const inItem = ['central', 'asset', 'data'].includes(state.phase);
      sub.textContent = inItem && state.items.length > 1 ? itemTitle(state.cursor, state.items.length) : '';
      sub.style.display = sub.textContent ? '' : 'none';
    }
    contentEl().innerHTML = contentHtml();
    syncButtons();
  }

  /** Só os nós derivados: o campo em foco fica intocado (AC-28). */
  function refreshDerived(): void {
    if (closed) return;
    const derived: Record<string, () => string> = {
      assetList: assetListHtml,
      newAsset: newAssetHtml,
      name: nameHtml,
      reconfirm: reconfirmHtml,
      assetChip: () => `🏬 ${esc(item()?.asset?.name || '—')}`,
    };
    body.querySelectorAll<HTMLElement>('[data-derived]').forEach((el) => {
      const fn = derived[el.dataset.derived || ''];
      if (!fn) return;
      if (el.contains(document.activeElement) && el.dataset.derived !== 'assetList') return;
      const html = fn();
      if (el.innerHTML !== html) el.innerHTML = html;
    });
    body.querySelectorAll<HTMLElement>('[data-err]').forEach((el) => {
      const text = state.errors[el.dataset.err || ''] || '';
      if (el.textContent !== text) el.textContent = text;
    });
    const newTab = q<HTMLButtonElement>('[data-act="tab"][data-tab="new"]');
    if (newTab) newTab.disabled = !effectivePrefix(state);
    const batch = q<HTMLElement>('[data-batch-options]');
    if (batch) batch.hidden = state.mode !== 'batch';
    const activity = q<HTMLSelectElement>('select[data-activity]');
    if (activity && document.activeElement !== activity) {
      const html = activityOptionsHtml();
      if (activity.innerHTML !== html) activity.innerHTML = html;
    }
  }

  // ── fluxos assíncronos ────────────────────────────────────────────────────

  async function validate(): Promise<void> {
    const bad = firstInvalidItem(state);
    if (bad >= 0) {
      // leva o operador ao primeiro campo que falta, com o erro inline
      dispatch({ type: 'EDIT_ITEM', index: bad }, false);
      for (let i = 0; i < 3 && Object.keys(state.errors).length === 0 && state.phase !== 'review'; i++) dispatch({ type: 'NEXT' }, false);
      renderAll();
      return;
    }
    dispatch({ type: 'VALIDATE_START' });
    try {
      const plan = await provisioner.plan(itemsForPlan(state), state.draftId);
      dispatch({ type: 'PLAN_RESULT', plan }, false);
    } catch (err) {
      dispatch({ type: 'PLAN_FAILED', message: `Falha ao validar: ${String((err as Error)?.message || err)}` }, false);
    }
    if (state.phase === 'draft-saved') saveDraft(true);
    renderAll();
  }

  async function replan(): Promise<void> {
    const op = state.op;
    if (!op) return;
    if (!(state.result?.replannable || []).length) return;
    // todos os itens SEM efeito externo são replanejados juntos (os slaveIds são alocados em sequência)
    const keys = replannableItemKeys(op);
    if (!keys.length) return;
    const prefix = effectivePrefix(state);
    const inputs = op.plan.filter((p) => keys.includes(p.itemKey)).map((p) => inputFromFrozen(p, prefix));
    dispatch({ type: 'REPLAN_START', itemKeys: keys, items: inputs });
    try {
      const plan = await provisioner.plan(inputs, op.batchId);
      if (plan.ok) {
        dispatch({ type: 'PLAN_RESULT', plan });
        return;
      }
      dispatch({ type: 'SHOW_OPERATION', op }, false);
      dispatch({ type: 'MESSAGE', message: `Não foi possível replanejar: ${plan.blockers.map((b) => b.message).join(' · ')}` });
    } catch (err) {
      dispatch({ type: 'SHOW_OPERATION', op }, false);
      dispatch({ type: 'MESSAGE', message: `Não foi possível replanejar: ${String((err as Error)?.message || err)}` });
    }
  }

  async function accept(): Promise<void> {
    const plan = state.plan;
    if (!plan || !plan.ok) return;
    const replanKeys = state.replanKeys;
    const base = state.op;
    dispatch({ type: 'PERSISTING' });
    // O plano é gravado E conferido por releitura ANTES da primeira mutação
    const op = replanKeys && base ? applyReplan(base, plan, replanKeys) : buildOperation(plan, newId(), iso());
    try {
      storage.saveOperation(op);
    } catch {
      dispatch({ type: 'PERSIST_FAILED', message: PLAN_NOT_SAVED_MESSAGE });
      return;
    }
    if (!replanKeys) storage.discardDraft(state.draftId);
    await runApply(op);
  }

  async function runApply(op: OperationRecord, takeOver = false): Promise<void> {
    if (takeOver) storage.takeOverLock(op.batchId, tabId);
    const lock = storage.acquireLock(op.batchId, tabId);
    // `=== false` (e não `!lock.ok`): o build de tipos roda sem strictNullChecks e só assim estreita a união
    if (lock.ok === false) {
      staleLockOp = lock.reason === 'stale' ? op : null;
      dispatch({ type: 'SHOW_OPERATION', op }, false);
      dispatch({ type: 'MESSAGE', message: lock.reason === 'live' ? 'Esta operação está sendo processada em outra aba.' : null });
      return;
    }
    staleLockOp = null;
    dispatch({ type: 'APPLY_START', op });
    const stopHeartbeat = storage.startHeartbeat(op.batchId, tabId);
    let result: AddDeviceBatchResult;
    try {
      result = await provisioner.apply(
        op,
        (event) => {
          dispatch({ type: 'APPLY_EVENT', event }, false);
          const list = q<HTMLElement>('[data-derived="events"]');
          if (list) list.outerHTML = eventsHtml();
        },
        (o) => storage.saveOperation(o)
      );
    } catch (err) {
      const saved = storage.getOperation(op.batchId) || op;
      result = {
        batchId: op.batchId,
        attempt: saved.attempts,
        outcome: 'partial',
        op: saved,
        devices: [],
        pending: [],
        message: `A gravação foi interrompida: ${String((err as Error)?.message || err)}. Use "Tentar de novo" para retomar o plano congelado.`,
      };
    } finally {
      stopHeartbeat();
      storage.releaseLock(op.batchId, tabId);
    }
    dispatch({ type: 'APPLY_RESULT', result });
    announce(result);
  }

  // ── Slice D — "Desfazer lote" ─────────────────────────────────────────────

  /** Dry run do desfazer: só leituras. O resultado é MOSTRADO; nada é removido sem o aceite digitado. */
  async function planUndoFlow(opIn: OperationRecord): Promise<void> {
    const op = storage.getOperation(opIn.batchId) || opIn;
    if (!canUndo(op) || !provisioner.planUndo) return;
    dispatch({ type: 'UNDO_PLAN_START', op });
    try {
      dispatch({ type: 'UNDO_PLAN_RESULT', plan: await provisioner.planUndo(op) });
    } catch (err) {
      dispatch({ type: 'UNDO_PLAN_FAILED', message: `Não foi possível montar o plano de desfazer: ${String((err as Error)?.message || err)}. Nada foi removido.` });
    }
  }

  function acceptUndo(): void {
    const plan = state.undoPlan;
    const op = state.op;
    if (!plan || !op || !plan.ok) return;
    const typed = q<HTMLInputElement>('[data-undo-confirm]')?.value.trim() || '';
    if (typed !== UNDO_CONFIRM_WORD) {
      dispatch({ type: 'MESSAGE', message: `Para confirmar, digite exatamente: ${UNDO_CONFIRM_WORD}` });
      return;
    }
    const acceptance: UndoAcceptance = { plan, acceptedAt: iso(), acceptedBy: params.userEmail || params.userId };
    void track(runUndoFlow(storage.getOperation(op.batchId) || op, acceptance));
  }

  /** Executa o desfazer aceito (`acceptance`) ou retoma um já aceito (`null`), com o mesmo lock da gravação. */
  async function runUndoFlow(op: OperationRecord, acceptance: UndoAcceptance | null, takeOver = false): Promise<void> {
    if (!provisioner.undo) return;
    if (takeOver) storage.takeOverLock(op.batchId, tabId);
    const lock = storage.acquireLock(op.batchId, tabId);
    if (lock.ok === false) {
      staleLockOp = lock.reason === 'stale' ? op : null;
      dispatch(op.undo ? { type: 'SHOW_UNDO', op } : { type: 'SHOW_OPERATION', op }, false);
      dispatch({ type: 'MESSAGE', message: lock.reason === 'live' ? 'Esta operação está sendo processada em outra aba.' : null });
      return;
    }
    staleLockOp = null;
    dispatch({ type: 'UNDO_START', op });
    const stopHeartbeat = storage.startHeartbeat(op.batchId, tabId);
    let result: UndoBatchResult;
    try {
      result = await provisioner.undo(
        op,
        acceptance,
        (event) => {
          dispatch({ type: 'APPLY_EVENT', event }, false);
          const list = q<HTMLElement>('[data-derived="events"]');
          if (list) list.outerHTML = eventsHtml();
        },
        (o) => storage.saveOperation(o)
      );
    } catch (err) {
      const saved = storage.getOperation(op.batchId) || op;
      result = {
        batchId: op.batchId,
        attempt: saved.undo?.attempts || 0,
        outcome: saved.undo ? 'partial' : 'blocked',
        op: saved,
        removed: [],
        items: [],
        assets: [],
        message: `O desfazer foi interrompido: ${String((err as Error)?.message || err)}. ${saved.undo ? 'Use "Retomar desfazer".' : 'Nada foi removido.'}`,
      };
    } finally {
      stopHeartbeat();
      storage.releaseLock(op.batchId, tabId);
    }
    if (result.op.undo || result.outcome === 'storage-stop') dispatch({ type: 'UNDO_RESULT', result });
    else {
      // bloqueado antes de aceitar qualquer coisa: a operação segue como estava
      dispatch({ type: 'SHOW_OPERATION', op: result.op }, false);
      dispatch({ type: 'MESSAGE', message: result.message || 'O desfazer não pôde começar. Nada foi removido.' });
    }
    if (result.removed.length) {
      try {
        window.dispatchEvent(
          new CustomEvent(DEVICES_UNPROVISIONED_EVENT, {
            detail: { customerTB_ID: result.op.customerTB_ID, batchId: result.batchId, attempt: result.attempt, partial: result.outcome !== 'undone', devices: result.removed },
          })
        );
      } catch {
        /* ambiente sem CustomEvent */
      }
    }
  }

  /** `myio:devices-provisioned`: só os itens concluídos NESTA tentativa. */
  function announce(result: AddDeviceBatchResult): void {
    try {
      window.dispatchEvent(
        new CustomEvent(DEVICES_PROVISIONED_EVENT, {
          detail: {
            customerTB_ID: result.op.customerTB_ID,
            batchId: result.batchId,
            attempt: result.attempt,
            partial: result.outcome !== 'done',
            devices: result.devices,
            pending: result.pending,
          },
        })
      );
    } catch {
      /* ambiente sem CustomEvent */
    }
  }

  async function verify(itemKey: string): Promise<void> {
    const op = state.op;
    if (!op) return;
    try {
      const journal = await provisioner.lookup(op, itemKey);
      const next = withItemJournal(op, itemKey, journal);
      try {
        storage.saveOperation(next);
      } catch {
        /* o estado segue em memória */
      }
      dispatch({ type: 'OP_UPDATED', op: next });
    } catch (err) {
      dispatch({ type: 'MESSAGE', message: `Não foi possível verificar: ${String((err as Error)?.message || err)}` });
    }
  }

  function resolveManually(itemKey: string): void {
    const op = state.op;
    const p = op?.plan.find((x) => x.itemKey === itemKey);
    if (!op || !p) return;
    const typed = q<HTMLInputElement>(`[data-resolve-name="${itemKey}"]`)?.value.trim() || '';
    if (typed !== p.name) {
      dispatch({ type: 'MESSAGE', message: `Para confirmar, digite exatamente o nome do dispositivo: ${p.name}` });
      return;
    }
    const journal: ItemJournal = { ...op.items[itemKey], status: 'resolved-manually', resolvedBy: params.userEmail || params.userId, resolvedAt: iso() };
    const next = withItemJournal(op, itemKey, journal);
    try {
      storage.saveOperation(next);
    } catch {
      dispatch({ type: 'MESSAGE', message: 'Não foi possível salvar a resolução neste navegador.' });
      return;
    }
    dispatch({ type: 'OP_UPDATED', op: next });
  }

  // ── botões do rodapé ──────────────────────────────────────────────────────

  function onBack(): void {
    if (state.phase === 'plan') dispatch({ type: 'PLAN_DISCARD' });
    else if (state.phase === 'undo-plan') dispatch({ type: 'UNDO_CANCEL' });
    else dispatch({ type: 'BACK' });
  }

  function reload(): void {
    if (params.onReload) params.onReload();
    else window.location.reload();
  }

  function onAux(): void {
    if (state.phase === 'review') saveDraft();
    else if (state.phase === 'undo-result' && state.op) {
      if (storage.archiveOperation(state.op.batchId)) modal.close();
    } else if (state.phase === 'result' && state.op) {
      if (isOperationComplete(state.op)) {
        storage.archiveOperation(state.op.batchId);
        modal.close();
      } else {
        reload();
      }
    }
  }

  function onNext(): void {
    switch (state.phase) {
      case 'entry':
        dispatch({ type: 'NEW', draftId: newId() });
        break;
      case 'mode': {
        const total = state.mode === 'single' ? 1 : state.quantity;
        dispatch({ type: 'NEXT', itemKeys: Array.from({ length: Math.max(1, Math.min(MAX_BATCH, total || 1)) }, () => newId()) });
        break;
      }
      case 'central':
      case 'asset':
      case 'data':
        dispatch({ type: 'NEXT' });
        break;
      case 'review':
        void track(validate());
        break;
      case 'plan':
        void track(accept());
        break;
      case 'result': {
        const current = state.op ? storage.getOperation(state.op.batchId) || state.op : null;
        if (!current) break;
        // desfazer já aceito (em outra aba, por exemplo): a gravação não volta — mostra o desfazer
        if (current.undo) dispatch({ type: 'SHOW_UNDO', op: current });
        else if (isOperationComplete(current)) reload();
        else void track(runApply(current));
        break;
      }
      case 'draft-saved':
        dispatch({ type: 'RESUME_DRAFT', draft: storage.getDraft(state.draftId) || (buildDraft(state, iso()) as NonNullable<ReturnType<typeof buildDraft>>) });
        break;
      case 'undo-plan':
        acceptUndo();
        break;
      case 'undo-result': {
        const current = state.op ? storage.getOperation(state.op.batchId) || state.op : null;
        if (current && isUndoPending(current)) void track(runUndoFlow(current, null));
        else reload();
        break;
      }
      default:
    }
  }

  // ── eventos do corpo (delegação: sobrevive aos re-renders) ────────────────

  const UPPER_FIELDS = new Set(['label', 'identifier']);

  body.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (!el || !('value' in el)) return;
    const field = el.dataset?.field as WizardField | undefined;
    const act = el.dataset?.act;
    if (field && el.tagName === 'INPUT') {
      if (UPPER_FIELDS.has(field)) {
        const upper = el.value.toUpperCase();
        if (upper !== el.value) {
          const pos = el.selectionStart;
          el.value = upper;
          try {
            if (pos !== null) el.setSelectionRange(pos, pos);
          } catch {
            /* tipo de input sem seleção */
          }
        }
        dispatch({ type: 'SET_FIELD', field, value: el.value }, false);
      } else {
        dispatch({ type: 'SET_FIELD', field, value: el.value }, false);
      }
    } else if (act === 'prefix') {
      const upper = el.value.toUpperCase();
      if (upper !== el.value) el.value = upper;
      dispatch({ type: 'SET_TYPED_PREFIX', value: el.value }, false);
    } else if (act === 'quantity') {
      dispatch({ type: 'SET_QUANTITY', quantity: Number(el.value) }, false);
    } else if (act === 'asset-filter') {
      assetFilter = el.value;
      refreshDerived();
    }
  });

  body.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const act = el?.dataset?.act;
    const field = el?.dataset?.field as WizardField | undefined;
    if (act === 'mode') dispatch({ type: 'SET_MODE', mode: el.value === 'batch' ? 'batch' : 'single' });
    else if (act === 'same-asset') dispatch({ type: 'SET_SAME_ASSET', value: (el as HTMLInputElement).checked }, false);
    else if (act === 'central') dispatch({ type: 'SET_CENTRAL', centralId: el.value });
    else if (act === 'identifier-confirmed') dispatch({ type: 'SET_FIELD', field: 'identifierConfirmed', value: (el as HTMLInputElement).checked }, false);
    else if (act === 'shared-new-asset') dispatch({ type: 'SET_FIELD', field: 'sharedNewAssetConfirmed', value: (el as HTMLInputElement).checked }, false);
    else if (field && el.tagName === 'SELECT') {
      dispatch({ type: 'SET_FIELD', field, value: el.value }, false);
    }
  });

  body.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement)?.closest<HTMLElement>('button[data-act]');
    if (!el || (el as HTMLButtonElement).disabled) return;
    const id = el.dataset.id || '';
    switch (el.dataset.act) {
      case 'tab':
        dispatch({ type: 'SET_ASSET_TAB', tab: el.dataset.tab === 'new' ? 'new' : 'existing' });
        break;
      case 'select-asset':
      case 'use-existing':
        dispatch({ type: 'SELECT_ASSET', tbId: id });
        break;
      case 'edit':
        dispatch({ type: 'EDIT_ITEM', index: Number(el.dataset.index) });
        break;
      case 'remove':
        dispatch({ type: 'REMOVE_ITEM', index: Number(el.dataset.index) });
        break;
      case 'resume-draft': {
        const draft = storage.getDraft(id);
        if (draft) dispatch({ type: 'RESUME_DRAFT', draft });
        break;
      }
      case 'discard-draft':
        storage.discardDraft(id);
        if (!storage.listDrafts(customerId()).length && !storage.listOperations(customerId()).length) dispatch({ type: 'NEW', draftId: newId() });
        else renderAll();
        break;
      case 'resume-op': {
        const op = storage.getOperation(id);
        if (!op) break;
        if (op.undo) {
          // retomar um desfazer nunca pede novo aceite nem amplia o que foi aceito
          if (isUndoPending(op) && provisioner.undo) void track(runUndoFlow(op, null));
          else dispatch({ type: 'SHOW_UNDO', op });
        } else if (isOperationComplete(op)) dispatch({ type: 'SHOW_OPERATION', op });
        else void track(runApply(op));
        break;
      }
      case 'undo-plan': {
        const op = storage.getOperation(id) || (state.op?.batchId === id ? state.op : null);
        if (op) void track(planUndoFlow(op));
        break;
      }
      case 'archive-op':
        storage.archiveOperation(id);
        if (!storage.listDrafts(customerId()).length && !storage.listOperations(customerId()).length) dispatch({ type: 'NEW', draftId: newId() });
        else renderAll();
        break;
      case 'recovery':
        openRecovery = openRecovery === id ? null : id;
        renderAll();
        break;
      case 'verify':
        void track(verify(id));
        break;
      case 'resolve':
        resolveManually(id);
        break;
      case 'takeover':
        if (staleLockOp) void track(staleLockOp.undo ? runUndoFlow(staleLockOp, null, true) : runApply(staleLockOp, true));
        break;
      case 'replan':
        void track(replan());
        break;
      case 'copy-json':
      case 'download-json': {
        if (!state.op) break;
        const json = exportOperationJson(state.op);
        if (el.dataset.act === 'copy-json') {
          void navigator.clipboard?.writeText(json).catch(() => undefined);
        } else {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
          a.download = `add-device-op-${state.op.batchId}.json`;
          a.click();
        }
        break;
      }
      default:
    }
  });

  // ── início ────────────────────────────────────────────────────────────────

  renderAll();
  void track(
    (async () => {
      try {
        catalog = await loadStoreSegmentCatalog(params.segmentCatalog);
      } catch {
        catalog = DEFAULT_STORE_SEGMENTS;
      }
      try {
        const context = await provisioner.context();
        const hasRecords =
          storage.listDrafts(context.customerTB_ID).length + storage.listOperations(context.customerTB_ID).length > 0;
        dispatch({ type: 'CONTEXT_LOADED', context, hasRecords, draftId: newId() });
      } catch (err) {
        dispatch({ type: 'FATAL', message: `Não foi possível carregar os dados do cliente: ${String((err as Error)?.message || err)}` });
      }
    })()
  );

  return {
    close: () => modal.close(),
    getRoot: () => modal.getRoot(),
    getState: () => state,
    whenIdle: async () => {
      let seen: Promise<unknown>;
      do {
        seen = pending;
        await seen;
      } while (seen !== pending);
    },
  };
}
