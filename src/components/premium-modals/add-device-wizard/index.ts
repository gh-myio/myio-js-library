/**
 * RFC-0244 — Shopping Add-Device Wizard ("+" da coluna Lojas de energia, Shopping v-5.2.0).
 */
export { openAddDeviceWizard, DEVICES_PROVISIONED_EVENT, DEVICES_UNPROVISIONED_EVENT } from './AddDeviceWizard';
export type { OpenAddDeviceWizardParams, AddDeviceWizardInstance } from './AddDeviceWizard';

export { pickCentral, shortCentralId, centralRoleLabel, NO_CENTRAL_MESSAGE } from './centralRouting';
export { centralHostIdOf, ingestionGatewayIdOf, normalizeHardwareId, hasDistinctHardware } from './centralIdentity';
export type { CentralIds } from './centralIdentity';
export type { PickCentralResult } from './centralRouting';

export {
  deviceNameFor,
  assetNameFor,
  assetNameToken,
  nextNameSuffix,
  isValidNamePrefix,
  identifierError,
  namePrefixError,
  normalizeIdentifier,
  normalizeLabel,
  isTechnicalAsset,
  distinctCandidateValues,
  candidateLabel,
  identifierUsedByOtherAsset,
  findOwnAssetByName,
  WIZARD_DEVICE_PROFILE,
  IDENTIFIER_PATTERN,
  IDENTIFIER_MAX,
  ASSET_TOKEN_ORIGIN_LABEL,
} from './naming';
export type { DeviceNameBase, DeviceNameOrigin } from './naming';

export {
  MODBUS_ADDR_LOW_CEIL,
  MODBUS_ADDR_HIGH_FIRST,
  MODBUS_ADDR_HIGH_SECOND,
  MODBUS_MAX_SLAVE_ID,
  GCDR_MAX_SLAVE_ID,
  MAX_SLAVE_ID,
  modbusAddressFor,
  validateAddresses,
  allocateSlaveIds,
  skippedSlaveWarning,
  capacityBlocker,
} from './modbus';
export type { CentralSlave, AddressItem, SlaveAllocation, ModbusAddress } from './modbus';

export {
  classifyTransport,
  classifyLookup,
  resolveResourceState,
  itemHasEffects,
  itemReadyForCentral,
  isItemDone,
  deriveItemStatus,
  emptyItemJournal,
  isOperationComplete,
  operationHasEffects,
  operationBadge,
  replannableItemKeys,
} from './classify';
export type { TransportOutcome, TransportResult, LookupResult } from './classify';

export {
  createWizardStorage,
  createMemoryStorageBackend,
  exportOperationJson,
  findSecretKeys,
  WizardStorageError,
  STORAGE_PREFIX,
  DRAFT_CAP,
  DRAFT_TTL_MS,
  LOCK_HEARTBEAT_MS,
  LOCK_TTL_MS,
  PLAN_NOT_SAVED_MESSAGE,
} from './storage';
export type { WizardStorage, LockInfo, LockAttempt } from './storage';

export {
  wizardReducer,
  initialWizardState,
  dotStates,
  stepsOfItem,
  validateItem,
  preliminaryRows,
  effectivePrefix,
  routingOf,
  identifierModeOf,
  reconfirmReason,
  selectableAssets,
  itemsForPlan,
  buildDraft,
  buildOperation,
  diffPlans,
  applyReplan,
  inputFromFrozen,
  blankItem,
  itemTitle,
  hasUnsentInput,
  MIN_BATCH,
  MAX_BATCH,
  DRAFT_SAVED_MESSAGE,
} from './wizardState';
export type { WizardState, WizardAction, WizardPhase, WizardField, DotState, PlanChange, PreliminaryRow } from './wizardState';

export {
  createSimulatedAddDeviceProvisioner,
  createSimWorld,
  countMutations,
  SimHalt,
  DRY_RUN_ALLOWLIST,
} from './simulatedProvisioner';
export type {
  SimWorld,
  SimWorldSeed,
  SimCentral,
  SimFailure,
  SimFailureMode,
  SimOp,
  SimulatedProvisionerOptions,
  SimulatedAddDeviceProvisioner,
} from './simulatedProvisioner';

// Slice C: provisioner REAL (o transporte por sistema é injetado pelo host — MAIN_VIEW v-5.2.0)
export {
  createAddDeviceProvisioner,
  parseCentralState,
  parseMqttStatus,
  centralRoleOf,
  WIZARD_GCDR_ASSET_TYPE,
  WIZARD_TB_ASSET_TYPE,
  WIZARD_CENTRAL_SLAVE_TYPE,
  WIZARD_SOURCE_MARKER,
  WIZARD_CENTRAL_BACKOFF_MS,
} from './realProvisioner';
export type { RealProvisionerOptions, RealProvisionerHost, WizardHttp, WizardHttpResponse, WizardHttpSystems } from './realProvisioner';

// Slice D — "Desfazer lote"
export { planUndo, runUndo, UNDO_CENTRAL_BACKOFF_MS, UNDO_CONFIRM_WORD, UNDO_SOURCE_MARKER } from './undo';
export type { UndoPorts, UndoDeviceFacts, UndoAssetFacts, UndoRead, UndoWrite } from './undo';
export { isUndoPending, operationCanUndo, undoItemNeedsManual, undoItemTouched } from './classify';

export type {
  AddDeviceProvisioner,
  AddDeviceWizardContext,
  AddDeviceItemInput,
  AddDeviceBatchPlan,
  AddDeviceBatchResult,
  FrozenItemPlan,
  PlannedItem,
  PlanBlocker,
  PlanBlockerKind,
  PlanWarning,
  OperationRecord,
  DraftRecord,
  ItemJournal,
  AssetJournal,
  CentralJournal,
  SystemJournal,
  ResourceState,
  ItemStatus,
  TbCompletion,
  WizardStepEvent,
  BatchOutcome,
  ProvisionedDevice,
  WizardCentral,
  WizardAsset,
  IdentifierCandidate,
  IdentifierOrigin,
  CentralRole,
  CommercialKey,
  CommercialData,
  MqttStatus,
  NamePrefixOrigin,
  WizardStorageBackend,
  UndoSystem,
  UndoStepState,
  UndoStep,
  UndoItemStatus,
  UndoItemJournal,
  UndoAssetJournal,
  UndoJournal,
  UndoVerdict,
  UndoPlanResource,
  UndoPlanItem,
  UndoPlanAsset,
  UndoBatchPlan,
  UndoAcceptance,
  UndoOutcome,
  UndoBatchResult,
} from './types';
