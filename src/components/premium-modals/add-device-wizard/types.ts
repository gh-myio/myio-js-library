/**
 * RFC-0244 — Shopping Add-Device Wizard: contratos entre a view (biblioteca) e o provisioner (host).
 * A biblioteca só desenha e guarda rascunhos/operações; quem fala com GCDR, Ingestion, ThingsBoard
 * e a central é o `AddDeviceProvisioner` injetado (Slice B: simulado; Slice C: MAIN_VIEW).
 */

export type CentralRole = 'entrada' | 'lojas';

export type IdentifierOrigin = 'devices' | 'assetName' | 'luc' | 'typed' | 'new';

export interface IdentifierCandidate {
  value: string;
  origin: 'devices' | 'assetName' | 'luc';
  count?: number;
}

export interface WizardCentral {
  id: string;
  name: string;
  deviceCount: number;
  role: CentralRole | null;
  /**
   * UUID do hardware físico (GCDR `centrals.hardware_id`); null/ausente = o hardware usa o próprio `id`.
   * Só serve para falar COM a central (`centralHostIdOf`); toda referência (GCDR, Ingestion, plano) usa `id`.
   */
  hardwareId?: string | null;
  /**
   * Extensão aditiva: maior slaveId conhecido (GCDR + `/api/state`); só alimenta o slaveId e o endereço
   * PRELIMINARES da Revisão. Ausente = a central não respondeu ao carregar o contexto.
   */
  maxSlaveId?: number;
}

export interface WizardAsset {
  tbId: string;
  name: string;
  gcdrId?: string;
  identifierCandidates: IdentifierCandidate[];
  deviceCount: number;
  /**
   * Extensão aditiva (Slice B): nomes dos devices já no asset (descoberta pela árvore). Só alimenta
   * o nome PRELIMINAR; o veredito de nome livre é do dry run (lookup específico).
   */
  deviceNames?: string[];
}

export interface AddDeviceWizardContext {
  customerTB_ID: string;
  gcdrCustomerId: string;
  customerName: string;
  /** `tree.customer.metadata.namePrefix`; null = customer sem prefixo válido */
  namePrefix: string | null;
  centrals: WizardCentral[];
  assets: WizardAsset[];
}

export type CommercialKey = 'abl' | 'contract' | 'segment' | 'activity';
export type CommercialData = Partial<Record<CommercialKey, string>>;

export type NamePrefixOrigin = 'gcdr' | 'typed';

/** Entrada editável de um item do lote (rascunho). `itemKey` é estável desde o rascunho. */
export interface AddDeviceItemInput {
  itemKey: string;
  centralId: string;
  asset: { mode: 'existing'; tbId: string; name: string; gcdrId?: string } | { mode: 'new'; name: string } | null;
  label: string;
  identifier: string;
  identifierOrigin: IdentifierOrigin | null;
  /** Reconfirmação "Confirmo que o LUC desta loja é X" (identificador digitado / LUC de outro asset) */
  identifierConfirmed?: boolean;
  /** "Usar o mesmo asset para os dois?" — dois itens novos com o mesmo identificador */
  sharedNewAssetConfirmed?: boolean;
  commercial?: CommercialData;
  /** Prefixo usado no lote e a origem ('typed' = digitado pelo operador; não é gravado no GCDR — Q-17) */
  namePrefix: string | null;
  namePrefixOrigin: NamePrefixOrigin | null;
}

export interface FrozenItemPlan {
  itemKey: string;
  batchId: string;
  /** Nome final, com `_n` */
  name: string;
  label: string;
  identifier: string;
  identifierOrigin: IdentifierOrigin;
  deviceProfile: '3F_MEDIDOR';
  asset: { mode: 'existing' | 'new'; name: string; tbId?: string; gcdrId?: string; ingestionId?: string };
  centralId: string;
  slaveId: number;
  /** Endereço Modbus CALCULADO a partir do slaveId (`modbusAddressFor`); nunca digitado */
  addrLow: number;
  addrHigh: number;
  /** uuid gerado no cliente */
  ingestionId: string;
  commercial?: CommercialData;
}

/** Item do plano definitivo antes do aceite (ainda sem `batchId`). */
export type PlannedItem = Omit<FrozenItemPlan, 'batchId'>;

export type PlanBlockerKind = 'fixable' | 'infrastructure' | 'capacity';

export interface PlanBlocker {
  kind: PlanBlockerKind;
  message: string;
  itemKey?: string;
  field?: 'label' | 'identifier' | 'asset' | 'central' | 'prefix';
}

export interface PlanWarning {
  message: string;
  itemKey?: string;
}

export type MqttStatus = 'enable' | 'disable' | 'unknown';

export interface AddDeviceBatchPlan {
  draftId: string;
  /** true = sem blockers; `items` é o plano definitivo */
  ok: boolean;
  customerTB_ID: string;
  gcdrCustomerId: string;
  customerName: string;
  blockers: PlanBlocker[];
  warnings: PlanWarning[];
  items: PlannedItem[];
  /** Assets a criar e em quais sistemas faltam */
  assetsToCreate: Array<{ name: string; systems: Array<'tb' | 'gcdr' | 'ingestion'> }>;
  centrals: Array<{ id: string; name: string; online: boolean; mqtt: MqttStatus; /** uuid do hardware, quando difere do `id` */ hardwareId?: string | null }>;
  /** Origem do prefixo usado ('typed' aparece na Revisão como "digitado") */
  namePrefix: string | null;
  namePrefixOrigin: NamePrefixOrigin | null;
}

export type ResourceState = 'absent' | 'created' | 'owned' | 'conflicting' | 'inconclusive';

export interface SystemJournal {
  state: ResourceState;
  id?: string;
  attempt?: number;
  lastError?: string;
  compensation?: { attempted: boolean; ok: boolean; error?: string };
}

export type TbCompletion = 'owner' | 'relation' | 'attrs' | 'done';

export type ItemStatus = 'planned' | 'in-progress' | 'done' | 'conflict' | 'pending-reconciliation' | 'resolved-manually';

export interface ItemJournal {
  gcdr: SystemJournal;
  ingestion: SystemJournal;
  tb: SystemJournal & { completion?: TbCompletion };
  central: SystemJournal;
  status: ItemStatus;
  /** "Marcar como resolvido manualmente": quem e quando */
  resolvedBy?: string;
  resolvedAt?: string;
}

/** Diário de um asset NOVO (ou parcialmente ausente) — Step 0. */
export interface AssetJournal {
  tb: SystemJournal;
  gcdr: SystemJournal;
  ingestion: SystemJournal;
  relation: 'pending' | 'done';
  /** `link-pending` = o vínculo TB `gcdrAssetId` falhou; tentado de novo na retomada */
  link: 'pending' | 'done' | 'link-pending';
}

export interface CentralJournal {
  mqtt: {
    initial: MqttStatus;
    pausedByUs: boolean;
    restoreRequired: boolean;
    restoredAt?: string;
    overrideConfirmedBy?: string;
  };
  provision: { attempts: number; state: ResourceState };
  /**
   * UUID do hardware no aceite do plano (`null` = o hardware usa o `id`; ausente = registro antigo,
   * resolvido pela árvore do GCDR). Só endereça a central física; nunca é referência.
   */
  hardwareId?: string | null;
}

export interface OperationRecord {
  version: 2;
  batchId: string;
  customerTB_ID: string;
  gcdrCustomerId: string;
  /** Extensão aditiva: nome do shopping, para a mensagem "pertence a outro shopping (<nome>)" */
  customerName?: string;
  acceptedAt: string;
  attempts: number;
  plan: FrozenItemPlan[];
  assets: Record<string, AssetJournal>;
  items: Record<string, ItemJournal>;
  centrals: Record<string, CentralJournal>;
  /** itemKeys já anunciados em `myio:devices-provisioned` */
  announced: string[];
  /** Slice D — "Desfazer lote": presente a partir do aceite do plano de desfazer (a gravação não roda mais). */
  undo?: UndoJournal;
}

// ── Slice D — "Desfazer lote" ────────────────────────────────────────────────

export type UndoSystem = 'central' | 'tb' | 'ingestion' | 'gcdr';

/**
 * Passo de remoção de UM recurso:
 * - `none`         o lote nunca criou este recurso (nada a remover);
 * - `pending`      aceito para remoção, ainda não removido;
 * - `removing`     intenção gravada, desfecho desconhecido (aba fechada / resposta perdida) ⇒ conferir antes de repetir;
 * - `removed`      removido por esta operação e conferido;
 * - `gone`         já não existia quando foi conferido (conta como feito);
 * - `refused`      NÃO removido: deixou de ser comprovadamente do lote (marcador, nome, telemetria, slave reatribuído);
 * - `kept`         (asset) mantido de propósito: não está vazio, ou o sistema não é removido pelo wizard;
 * - `inconclusive` não foi possível conferir.
 */
export type UndoStepState = 'none' | 'pending' | 'removing' | 'removed' | 'gone' | 'refused' | 'kept' | 'inconclusive';

export interface UndoStep {
  state: UndoStepState;
  id?: string;
  reason?: string;
  attempt?: number;
}

export type UndoItemStatus = 'pending' | 'undone' | 'refused';

export interface UndoItemJournal {
  central: UndoStep;
  tb: UndoStep;
  ingestion: UndoStep;
  gcdr: UndoStep;
  status: UndoItemStatus;
  reason?: string;
}

export interface UndoAssetJournal {
  tb: UndoStep;
  gcdr: UndoStep;
  ingestion: UndoStep;
}

export interface UndoJournal {
  acceptedAt: string;
  acceptedBy?: string;
  attempts: number;
  items: Record<string, UndoItemJournal>;
  assets: Record<string, UndoAssetJournal>;
  finishedAt?: string;
}

export type UndoVerdict =
  /** comprovadamente do lote: será removido */
  | 'remove'
  /** já não existe */
  | 'gone'
  /** o lote nunca criou */
  | 'none'
  /** existe, mas não é (mais) comprovadamente do lote: fica como está */
  | 'refuse'
  /** não foi possível conferir */
  | 'unknown'
  /** (asset) mantido */
  | 'keep';

export interface UndoPlanResource {
  verdict: UndoVerdict;
  id?: string;
  reason?: string;
}

export interface UndoPlanItem {
  itemKey: string;
  name: string;
  centralId: string;
  slaveId: number;
  /** `remove` = tudo conferido; `refuse` = o item inteiro fica como está; `blocked` = não deu para conferir; `none` = nada a remover */
  action: 'remove' | 'refuse' | 'blocked' | 'none';
  reason?: string;
  systems: Record<UndoSystem, UndoPlanResource>;
}

export interface UndoPlanAsset {
  name: string;
  /** `remove-if-empty` = removido ao final SE continuar vazio e com o marcador do lote */
  action: 'remove-if-empty' | 'keep';
  reason?: string;
  systems: { tb: UndoPlanResource; gcdr: UndoPlanResource; ingestion: UndoPlanResource };
}

/** Plano de desfazer (dry run): só leituras. Nada é removido antes do aceite explícito deste plano. */
export interface UndoBatchPlan {
  batchId: string;
  /** true = sem blockers e há o que remover */
  ok: boolean;
  blockers: string[];
  warnings: string[];
  items: UndoPlanItem[];
  assets: UndoPlanAsset[];
  centrals: Array<{ id: string; name: string; online: boolean; mqtt: MqttStatus; slavesToRemove: number }>;
}

export interface UndoAcceptance {
  plan: UndoBatchPlan;
  acceptedAt: string;
  acceptedBy?: string;
}

export type UndoOutcome =
  /** tudo o que o plano aceitou foi removido (ou já não existia) */
  | 'undone'
  /** nada pendente, mas algo foi deixado como está (recusado / mantido) */
  | 'undone-with-refusals'
  /** falta remover algo: "Retomar desfazer" */
  | 'partial'
  /** bloqueado antes de qualquer remoção */
  | 'blocked'
  | 'storage-stop';

export interface UndoBatchResult {
  batchId: string;
  attempt: number;
  outcome: UndoOutcome;
  op: OperationRecord;
  /** Devices totalmente removidos NESTA tentativa */
  removed: Array<{ itemKey: string; name: string; tbId?: string }>;
  items: Array<{ itemKey: string; name: string; status: UndoItemStatus; reason?: string }>;
  assets: Array<{ name: string; summary: string }>;
  message?: string;
  mqttRestoreFailed?: string[];
}

export interface DraftRecord {
  version: 2;
  itemsetId: string;
  customerTB_ID: string;
  gcdrCustomerId: string;
  customerName: string;
  savedAt: string;
  mode: 'single' | 'batch';
  sameAsset: boolean;
  typedPrefix: string;
  items: AddDeviceItemInput[];
  /** Motivos do último dry run (ex.: "Central SMG-LOJAS offline") */
  lastReasons: string[];
}

export interface WizardStepEvent {
  batchId: string;
  attempt: number;
  itemKey?: string;
  centralId?: string;
  system: 'preflight' | 'asset' | 'gcdr' | 'ingestion' | 'tb' | 'central' | 'mqtt';
  status: 'running' | 'ok' | 'error' | 'skipped' | 'conflict' | 'pending-reconciliation';
  /** true = evento do "Desfazer lote" (remoção), não da gravação */
  undo?: boolean;
  resourceState?: ResourceState;
  id?: string;
  compensation?: { attempted: boolean; ok: boolean; error?: string };
  mqtt?: { initial: string; pausedByUs: boolean; restored?: boolean };
  message?: string;
}

export type BatchOutcome =
  | 'done'
  | 'partial'
  | 'conflict'
  | 'reconcile'
  | 'storage-stop'
  /** Bloqueado antes de qualquer escrita (customer divergente, central offline, MQTT desconhecido) */
  | 'blocked';

export interface ProvisionedDevice {
  itemKey: string;
  centralId: string;
  tbId: string;
  name: string;
  label: string;
  identifier: string;
  deviceProfile: string;
  gcdrDeviceId: string;
  ingestionId: string;
}

export interface AddDeviceBatchResult {
  batchId: string;
  attempt: number;
  outcome: BatchOutcome;
  /** Estado final da operação (em memória; igual ao persistido, salvo em `storage-stop`) */
  op: OperationRecord;
  /** Itens que ficaram `done` NESTA tentativa (não reanuncia os anteriores) */
  devices: ProvisionedDevice[];
  pending: Array<{ itemKey: string; status: ItemStatus; reason: string }>;
  message?: string;
  /** Centrais cujo MQTT Sync NÃO foi retomado */
  mqttRestoreFailed?: string[];
  /** Itens sem efeito externo cujo slaveId/endereço congelado foi tomado: podem ser replanejados */
  replannable?: string[];
}

export interface AddDeviceProvisioner {
  context(): Promise<AddDeviceWizardContext>;
  /** Dry run: sem mutações de negócio. Sem blockers devolve o plano definitivo. */
  plan(items: AddDeviceItemInput[], draftId: string): Promise<AddDeviceBatchPlan>;
  apply(
    op: OperationRecord,
    onEvent: (e: WizardStepEvent) => void,
    /** Grava o diário; lança em falha de armazenamento */
    persist: (op: OperationRecord) => void
  ): Promise<AddDeviceBatchResult>;
  /** "Verificar de novo" */
  lookup(op: OperationRecord, itemKey: string): Promise<ItemJournal>;
  /**
   * Slice D — dry run do "Desfazer lote": só leituras. Diz, recurso a recurso, o que seria removido, o que já
   * não existe e o que NÃO será tocado (e por quê). Ausente = o host não oferece desfazer.
   */
  planUndo?(op: OperationRecord): Promise<UndoBatchPlan>;
  /**
   * Slice D — remove SÓ o que o plano aceito marcou e que continua comprovadamente do lote; central primeiro,
   * conferida. `acceptance = null` retoma um desfazer já aceito (`op.undo`), sem ampliar o que foi aceito.
   */
  undo?(
    op: OperationRecord,
    acceptance: UndoAcceptance | null,
    onEvent: (e: WizardStepEvent) => void,
    persist: (op: OperationRecord) => void
  ): Promise<UndoBatchResult>;
}

/** Subconjunto de `Storage` usado pelo wizard (injetável em testes). */
export interface WizardStorageBackend {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
