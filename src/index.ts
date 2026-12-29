// RFC-0137: Export library version from package.json
// @ts-ignore - package.json import
import pkg from '../package.json';
export const version: string = pkg.version || '0.0.0';

// Format utilities
export { formatEnergy, formatPower, formatAllInSameUnit } from './utils/format/energy';
export { fmtPerc } from './utils/format/percentage';
export { formatNumberReadable } from './utils/format/numbers';
export {
  formatWater,
  formatWaterVolumeM3,
  formatTankHeadFromCm,
  calcDeltaPercent,
  formatWaterByGroup,
  formatAllInSameWaterUnit,
} from './utils/format/water';

// Time/Duration utilities
export { formatRelativeTime, formatarDuracao, formatDuration } from './utils/format/time';

// Date utilities
export { formatDateToYMD } from './utils/date/ymd';
export { determineInterval } from './utils/date/interval';
export { getSaoPauloISOString } from './utils/date/saoPauloIso';
export { getDateRangeArray } from './utils/date/range';
export { formatDateForInput, parseInputDateToDate } from './utils/date/inputDate';
export {
  timeWindowFromInputYMD,
  formatDateWithTimezoneOffset,
  getSaoPauloISOStringFixed,
} from './utils/date/timeWindow';
export { averageByDay, groupByDay, type TimedValue } from './utils/date/averageByDay';
export {
  getDefaultPeriodCurrentMonthSoFar,
  getDefaultPeriodCurrentDaySoFar,
  getFirstDayOfMonth,
  getFirstDayOfMonthFor,
  getLastDayOfMonth,
} from './utils/dateUtils.js';

// CSV utilities
export { exportToCSV } from './utils/csv/singleReport';
export { exportToCSVAll } from './utils/csv/allStores';
export {
  buildWaterReportCSV,
  buildWaterStoresCSV,
  toCSV,
  type WaterRow,
  type StoreRow,
} from './utils/csv/waterReports';

// Classification utilities
export { classify } from './components/classify/energyEntity';
export {
  classifyWaterLabel,
  classifyWaterLabels,
  getWaterCategories,
  isWaterCategory,
} from './components/classify/waterLabel';

// General utilities
export {
  getValueByDatakey,
  getValueByDatakeyLegacy,
  findValue,
  findValueWithDefault,
} from './utils/getValueByDatakey';

// RFC-0122: LogHelper utilities (contextual logging)
export { createLogHelper, LogHelper } from './utils/logHelper.js';

// HTMLBuilder — dependency-free DOM/HTML construction helper.
// Namespace export only (HTMLBuilder.h/text/frag/toHtml/fromHtml/mount/escapeHtml)
// to keep these generic names out of the library's top-level public surface.
export { HTMLBuilder } from './utils/HTMLBuilder';
export type { HTMLChild, HTMLAttrs } from './utils/HTMLBuilder';

// Device Status utilities
export {
  DeviceStatusType,
  ConnectionStatusType,
  deviceStatusIcons,
  waterDeviceStatusIcons,
  temperatureDeviceStatusIcons,
  connectionStatusIcons,
  mapDeviceToConnectionStatus,
  normalizeConnectionStatus, // RFC-0109: Normalize raw connectionStatus values
  isTelemetryStale, // RFC-0110: Check if telemetry is stale based on timestamps (preferred)
  isConnectionStale, // @deprecated - use isTelemetryStale instead
  mapDeviceStatusToCardStatus,
  shouldFlashIcon,
  isDeviceOffline,
  getDeviceStatusIcon,
  getConnectionStatusIcon,
  isValidDeviceStatus,
  isValidConnectionStatus,
  getDeviceStatusInfo,
  calculateDeviceStatus, // RFC-0110: Unified device status calculation with telemetry timestamps
  calculateDeviceStatusWithRanges, // @deprecated - use calculateDeviceStatus with ranges parameter
  calculateDeviceStatusMasterRules, // RFC-0110: Simplified status calculation with master rules
} from './utils/devices/deviceStatus.js';

// Device Icons utilities (RFC-0200)
export {
  DeviceIconType,
  deviceIcons,
  deviceIconLabels,
  DEFAULT_DEVICE_ICON,
  getDeviceIcon,
  isDeviceIconType,
} from './utils/devices/deviceIcons';

// Device Type Config — single source of truth (RFC-0202)
export {
  DEVICE_TYPE_CONFIG,
  DEFAULT_DEVICE_IMAGE,
  getDeviceCategory,
  getStaticDeviceImage,
  getTypesByCategory,
} from './utils/devices/deviceTypeConfig';
export type { DeviceTypeCategory, DeviceTypeConfigEntry } from './utils/devices/deviceTypeConfig';

// RFC-0237: Inventory Panel v2 — pure inventory logic (rules, filters, export matrix).
// Namespaced (MyIOLibrary.inventory.*) because names like applyFilters/toCSV already exist.
export * as inventory from './utils/devices/inventory';

// Device naming utilities (+ RFC-0206 Phase 3: device code)
export {
  generateMercosulPlate,
  DEVICE_TYPE_PREFIX_MAP,
  DEFAULT_DEVICE_TYPE_PREFIX,
  getDeviceTypePrefix,
  DEVICE_TYPE_CODE_TOKEN,
  DEFAULT_DEVICE_TYPE_TOKEN,
  deviceTypeToken,
  generateDeviceCode,
} from './utils/devices/device';

// Customer utilities (RFC-0206, Phase 1)
export {
  generateCustomerCode,
  CUSTOMER_CODE_RE,
  isCustomerCode,
  CUSTOMER_NAME_STOPWORDS,
  slugifyCustomerName,
  checkCustomerCodeAvailable,
  pickUniqueCustomerCode,
} from './utils/customer';
export type { CodeCheckConfig } from './utils/customer';

// Asset utilities (RFC-0206, Phase 2)
export {
  generateAssetCode,
  ASSET_CODE_RE,
  isAssetCode,
  ASSET_TYPE_CONFIG,
  getAssetTypeConfig,
  applyCustomerCodeToAssetName,
  assetLocalToken,
} from './utils/asset';
export type { AssetType, AssetTypeConfigEntry } from './utils/asset';

// RFC-0109: Device Item Factory utilities
// 2026-07-14: deviceType está EM DESUSO — classificação usa só o deviceProfile.
// getDomainFromProfile é o nome canônico; getDomainFromDeviceType é alias @deprecated.
// ED-1453: resolveProfileDomain é a regra ÚNICA de domínio (getDomainFromProfile e
// settingsProfileDomain delegam a ela; só o default de SOLENOIDE muda por dashboard).
export {
  DomainType,
  DeviceCategory,
  isTankDevice,
  isHydrometerDevice,
  isSolenoidDevice,
  isTemperatureDevice,
  isEnergyDevice,
  resolveProfileDomain,
  getDomainFromProfile,
  getDomainFromDeviceType,
  extractPowerLimitsForDevice,
  createDeviceItem,
  createDeviceItemsFromMap,
  recalculateDeviceStatus,
} from './utils/devices/deviceItem.js';

// RFC-0111: Device Info utilities (domain and context detection)
export {
  DomainType as DeviceDomainType,
  ContextType as DeviceContextType,
  detectContext,
  detectDomainAndContext,
  mapConnectionStatus,
  calculateShoppingDeviceCounts,
  calculateShoppingDeviceStats, // RFC-0112: Includes consumption values
  extractEntityId,
} from './utils/devices/deviceInfo.js';

// RFC-0128: Equipment Category utilities (energy equipment subcategorization)
export {
  EquipmentCategory,
  EQUIPMENT_CLASSIFICATION_CONFIG,
  classifyEquipment,
  classifyEquipmentSubcategory,
  getCategoryDisplayInfo,
  buildEquipmentCategorySummary,
  buildEquipmentCategoryDataForTooltip,
  isStoreDevice,
  isEquipmentDevice,
  isEntradaDevice,
} from './utils/devices/equipmentCategory.js';

// RFC-0207 (PR A0): Customer-scoped device classification profile (single source).
// Pure resolvers + default seed reproducing the legacy hard-coded behavior.
export {
  DEFAULT_DEVICE_CLASSIFICATION_PROFILE,
  resolveGroup,
  resolveCategory,
  filterWellAutomationItems,
  validateProfile,
  normalizeProfile,
  resolveActiveProfile,
  getActiveProfile,
  setActiveProfile,
  listDomains,
  listGroups,
  // RFC-0207 "Dispositivos Específicos" — overrides por dispositivo no breakdown.
  collectDeviceOverrides,
  selectBreakdownItems,
  normalizeDeviceOverrideId,
  computeBaseGroupResidual,
} from './utils/devices/deviceClassificationProfile.js';
// RFC-0207 v2/v3.1: árvore recursiva de nós + walker genérico (group-generic).
// ADITIVO: `resolveGroup`/`resolveCategory` (v1) continuam sendo o caminho que o
// dashboard executa; o walker é provado equivalente sobre a árvore levantada do
// seed (tests/deviceClassificationProfile.treeWalker.test.ts) e é a base do tier-2.
export {
  resolveClassification,
  resolveSubcategory,
  liftProfileToTree,
  validateTree,
  findNode,
  flattenTree,
} from './utils/devices/classificationNodeTree';
export type {
  ClassificationNode,
  NodeRules,
  NodeFormula,
  NodeRole,
  NodeMatchedBy,
  ClassificationResolution,
} from './utils/devices/classificationNodeTree';

// RFC-0207 v3.1: engine × store seam. A lib é dona da INTERFACE `ProfileSource`,
// do `BakedProfileSource` (piso offline versionado) e da cadeia de degradação;
// as fontes CONCRETAS de I/O (TB attribute / GCDR resolve) vivem no MAIN_VIEW —
// **a lib nunca faz fetch e nunca escreve no ThingsBoard** (§B/§D).
export {
  createBakedProfileSource,
  resolveWithFallback,
  isBakedStale,
} from './utils/devices/profileSource';
export type {
  ProfileSource,
  ResolvedProfile,
  ProfileSourceKind,
  ResolveWithFallbackOptions,
} from './utils/devices/profileSource';
export {
  BAKED_PROFILE_VERSION,
  BAKED_PROFILE_KEYS,
} from './utils/devices/bakedProfile.generated';

// RFC-0047: adapter for the GCDR entities classification tree (domain/column/profile)
export { parseClassificationEntities } from './utils/devices/classificationTree';
export type {
  EntityNode,
  ClassificationColumn,
  ClassificationDomainNode,
  ProfileLocation,
  ParsedClassificationTree,
} from './utils/devices/classificationTree';
export type {
  DeviceClassificationProfile,
  DomainProfile,
  ClassificationDomain,
  ClassifiableItem,
  GroupResolution,
  CategoryResolution,
  GroupName,
  CategoryName,
  GroupDescriptor,
  DeviceOverride,
  DeviceOverrideMode,
  CollectedDeviceOverrides,
  BreakdownEntry,
  SelectBreakdownItemsOptions,
  BreakdownSubtotalInput,
  BaseGroupResidual,
} from './utils/devices/deviceClassificationProfile.js';

// RFC-0234 v2: GCDR `GROUP`/`PROFILE` entities <-> DeviceClassificationProfile
// (energy domain) adapter — two-level (groups + categories breakdown), the
// fidelity v-5.2.0's TELEMETRY_INFO breakdown needs. Complements
// `parseClassificationEntities` above (RFC-0047, one flat level, used by
// v-5.4.0): that one is domain/column-generic but folds every descendant
// PROFILE into one flat list per column, which would lose the
// climatizacao/elevadores/escadas/outros sub-buckets inside "Área Comum".
// The customer's taxonomy is GCDR data, never a name baked into this
// library — a new energy group is a GCDR write, not a library release.
export {
  parseGcdrEntityForest,
  parseGcdrEnergyRoot,
  buildGcdrEnergyRoot,
} from './utils/devices/deviceClassificationProfile.js';
export type { GcdrEntityNode } from './utils/devices/deviceClassificationProfile.js';

// RFC-0207 Phase B: device classification profile management modal (premium UI).
export { openDeviceProfileModal } from './components/premium-modals/device-profile/openDeviceProfileModal';
export type {
  OpenDeviceProfileModalParams,
  DeviceProfilePreviewDevice,
} from './components/premium-modals/device-profile/openDeviceProfileModal';

// DivCard — reusable collapsible card (accent header + (i) InfoTooltip + maximize),
// vanilla port of the gcdr-frontend SectionCard. Used internally by the device
// profile modal sections; exported for general reuse.
export { createDivCard } from './components/div-card/DivCard';
export type { CreateDivCardOptions, DivCardHandle, DivCardAccent } from './components/div-card/DivCard';

// RFC-0143: Device Grid Widget Factory
export {
  DeviceGridWidgetFactory,
  createWidgetController,
  createState as createDeviceGridState,
  applyFilters as applyDeviceGridFilters,
  recomputePercentages as recomputeDeviceGridPercentages,
  buildEntityObject as buildDeviceGridEntityObject,
  renderList as renderDeviceGridList,
  updateStats as updateDeviceGridStats,
  createBusyModal as createDeviceGridBusyModal,
  getCachedData as getDeviceGridCachedData,
  sortDevices as sortDeviceGridDevices,
} from './utils/devices/DeviceGridWidgetFactory.js';

// ThingsBoard utilities
export { buildListItemsThingsboardByUniqueDatasource } from './utils/thingsboard/buildListItemsThingsboardByUniqueDatasource';
// RFC-0209: single-source device classification & status aggregation (pure, DI)
export {
  extractDeviceMetadataFromRows,
  classifyAllDevices,
  buildByStatusFromDevices,
} from './utils/thingsboard/deviceClassification';
export type {
  DomainCatalog,
  ProfileIndex,
  ExtractDeps,
  ClassifyDeps,
  ClassifyResult,
} from './utils/thingsboard/deviceClassification';
export type { DeviceMeta, ByStatusCounts } from './types/device';
export {
  buildMyioIngestionAuth,
  clearAllAuthCaches,
  getAuthCacheStats,
  type MyIOAuthConfig,
  type MyIOAuthInstance,
} from './services/ingestion/buildMyioIngestionAuth';
export {
  fetchCustomerSummary,
  summaryDeviceToTotalsRow,
  summaryLastReadingTs,
  summaryLookbackFromIso,
  latestHourlyTemperature,
  CustomerSummaryError,
  type SummaryReadingType,
  type SummaryDevice,
  type SummaryPeriod,
  type CustomerSummaryResult,
  type FetchCustomerSummaryOptions,
  type LatestHourlyTemperature,
} from './services/ingestion/customerSummary';
export {
  fetchThingsboardCustomerServerScopeAttrs,
  fetchThingsboardCustomerAttrsFromStorage,
  extractMyIOCredentials,
  type ThingsboardCustomerAttrsConfig,
} from './services/thingsboard/fetchThingsboardCustomerServerScopeAttrs';
// export {
//   getEntityInfoAndAttributesTB,
//   type TBFetchOptions,
//   type TBEntityInfo
// } from './thingsboard/entity';

// SuperAdmin Detection Utilities (RFC-0104)
export {
  fetchCurrentUserInfo,
  detectSuperAdminMyio,
  detectSuperAdminHolding,
  detectHoldingUserAdmin,
  canEditAlarmRules,
  getAnnotationPermissions,
  canModifyAnnotation,
  detectCustomerUserAdmin,
  canArchiveAnnotation,
} from './utils/superAdminUtils';

// Annotation Types (RFC-0104)
export type {
  AnnotationType,
  UserAnnotationType,
  AnnotationMeta,
  ImportanceLevel,
  AnnotationStatus,
  AuditAction,
  UserInfo,
  AuditEntry,
  Annotation,
  LogAnnotationsAttribute,
  AnnotationFilterState,
  PaginationState,
  PermissionSet,
  NewAnnotationData,
} from './components/premium-modals/settings/annotations/types';

export {
  ANNOTATION_TYPE_LABELS,
  ANNOTATION_TYPE_LABELS_EN,
  IMPORTANCE_LABELS,
  IMPORTANCE_LABELS_EN,
  STATUS_LABELS,
  STATUS_LABELS_EN,
  ANNOTATION_TYPE_COLORS,
  ANNOTATION_TYPE_ICONS,
  USER_ANNOTATION_TYPES,
  isSystemAnnotation,
  IMPORTANCE_COLORS,
  STATUS_COLORS,
} from './components/premium-modals/settings/annotations/types';

// RFC-0104: Annotation Indicator Component
export { AnnotationIndicator, createAnnotationIndicator } from './utils/AnnotationIndicator';

export type {
  AnnotationIndicatorConfig,
  AnnotationIndicatorTheme,
  AnnotationSummary,
} from './utils/AnnotationIndicator';

// RFC-0218: GcdrAnnotationsClient — GCDR-native annotations (entities that
// aren't a TB device, e.g. a central identified by its GCDR UUID, plus the
// eventual TB log_annotations → GCDR migration for real devices).
export {
  GcdrAnnotationsClient,
  createGcdrAnnotationsClient,
  adaptGcdrToLegacyAnnotation,
  adaptGcdrListToLegacyAnnotations,
  adaptLegacyToGcdrInput,
  createAuthStrategy as createGcdrAnnotationsAuthStrategy,
  GcdrAnnotationsError,
  GcdrAnnotationsConflictError,
  type AuthStrategy as GcdrAnnotationsAuthStrategy,
  type GcdrAnnotation,
  type GcdrAnnotationDetail,
  type GcdrAnnotationListPage,
  type GcdrAnnotationListParams,
  type GcdrAnnotationResponse,
  type GcdrAnnotationEvent,
  type GcdrAnnotationAttachment,
  type GcdrAnnotationType,
  type GcdrUserAnnotationType,
  type GcdrAnnotationImportance,
  type GcdrFinalizedReason,
  type GcdrResponseType,
  type GcdrEntityType,
  type GcdrUserSnapshot,
  type GcdrCreateAnnotationInput,
  type GcdrPatchAnnotationInput,
  type GcdrRespondInput,
  type GcdrAnnotationsAuthConfig,
  type GcdrAnnotationsClientLogger,
  type GcdrAnnotationsClientParams,
} from './components/gcdr-annotations/v1.0.0';

// Re-export existing utilities
export { detectDeviceType, getAvailableContexts, addDetectionContext } from './utils/devices/deviceType';
export { addNamespace } from './utils/namespace';
export { fmtPerc as fmtPercLegacy, toFixedSafe } from './utils/numbers';
export { normalizeRecipients } from './utils/strings';

// RFC-XXXX: Period utilities
export { periodKey, type Period } from './utils/periodUtils';

// Codec utilities
export { decodePayload } from './components/codec/decodePayload';

// Network utilities
//export { http, fetchWithRetry } from './utils/net/http';

// Codec utilities (additional exports)
export { decodePayloadBase64Xor } from './components/codec/decodePayload';

// Head Office card — moved to components/cards/head-office/v5.2.0 (was v-4.0.0/card/head-office).
// Still consumed via MyIOLibrary.renderCardComponentHeadOffice. (template-card/v2 retired.)
export { renderCardComponentHeadOffice } from './components/cards/head-office/v5.2.0';
export {
  renderCardComponent as renderCardComponentV5,
  renderCardComponentV5 as renderCardV5,
} from './components/cards/main-view/v5.2.0/template-card-v5.js';
export {
  renderCardComponentV6,
  renderCardComponent as renderCardComponentV6Alias,
} from './components/cards/main-view/v6.0.0/template-card-v6.js';

// Ambiente card component (v6) - for BAS dashboard
export { renderCardAmbienteV6 } from './components/cards/ambient/v6.0.0/template-card-ambiente-v6.js';

// HeaderPanelComponent — Reusable header component for panels
export {
  HeaderPanelComponent,
  HEADER_STYLE_SLIM,
  HEADER_STYLE_DEFAULT,
  HEADER_STYLE_DARK,
  HEADER_STYLE_PREMIUM_GREEN,
} from './components/header-panel/index';
export type { HeaderPanelStyle, HeaderPanelOptions } from './components/header-panel/index';

// EntityListPanel — Reusable sidebar list component
export { EntityListPanel } from './components/entity-list-panel/index';
export type { EntityListItem, EntityListPanelOptions } from './components/entity-list-panel/index';

// CardGridPanel — Reusable card grid panel component
export { CardGridPanel } from './components/card-grid-panel/index';
export type {
  CardGridItem,
  CardGridCustomStyle,
  CardGridPanelOptions,
  TabItem,
} from './components/card-grid-panel/index';
// CardGridTabsBuilder — Builder pattern for data-driven CardGridPanel tabs
export { CardGridTabsBuilder } from './components/card-grid-panel/index';
export type { TabSpec } from './components/card-grid-panel/index';

// MYIO Components - Drag-to-Footer Dock Implementation
export { MyIOSelectionStore, MyIOSelectionStoreClass } from './components/SelectionStore.js';
export { MyIODraggableCard } from './components/DraggableCard.js';
export { MyIOChartModal } from './components/ChartModal.js';
export { MyIOToast } from './components/MyIOToast.js';

// RFC-0131: Loading Spinner Component
export { createLoadingSpinner, LoadingSpinner } from './components/loading-spinner';

// RFC-0137: Library Version Checker Component
export { createLibraryVersionChecker } from './components/library-version-checker';

// RFC-0084: Real-Time Telemetry Modal
export { openRealTimeTelemetryModal } from './components/RealTimeTelemetryModal';
export type { RealTimeTelemetryParams, RealTimeTelemetryInstance } from './components/RealTimeTelemetryModal';

// Premium Modal Components
export {
  openDashboardPopupEnergy,
  openDashboardPopupReport,
  openDashboardPopupAllReport,
  openDashboardPopup,
  openDashboardPopupWaterTank,
} from './components/premium-modals';

// Energy Modal Types
export type {
  OpenDashboardPopupEnergyOptions,
  EnergyModalContext,
  EnergyModalI18n,
  EnergyModalStyleOverrides,
  EnergyModalError,
} from './components/premium-modals/energy/openDashboardPopupEnergy';

// Settings Modal Component
export { openDashboardPopupSettings } from './components/premium-modals/settings/openDashboardPopupSettings';
export type {
  OpenDashboardPopupSettingsParams,
  PersistResult,
  SettingsError,
  SettingsEvent,
  TbScope,
} from './components/premium-modals/settings/types';
// RFC-0243: Settings → dashboard ao vivo (evento tipado consumido pela MAIN_VIEW)
export {
  DEVICE_SETTINGS_CHANGED_EVENT,
  emitDeviceSettingsChanged,
  normalizeSettingValue as normalizeDeviceSettingValue,
  // RFC-0243 fatia B: regra ÚNICA de domínio por deviceProfile (modal + MAIN_VIEW via LIB_SYMBOLS)
  settingsProfileDomain,
  SETTINGS_MODAL_CLOSED_EVENT,
  emitSettingsModalClosed,
} from './components/premium-modals/settings/deviceSettingsEvents';
export type {
  DeviceSettingsSource,
  DeviceSettingsDomain,
  FieldChange as DeviceSettingsFieldChange,
  DeviceFieldChanges,
  DeviceSettingsEntityResult,
  DeviceSettingsChangedDetail,
  AnnotationsDocument as DeviceSettingsAnnotationsDocument,
} from './components/premium-modals/settings/deviceSettingsEvents';
// RFC-0243 A2: identifier (LUC) compartilhado pelos sensores do espaço
export {
  findSpaceSiblings,
  confirmIdentifierChange,
} from './components/premium-modals/settings/spaceSiblings';
export type {
  SpaceSibling,
  SpaceSiblingsResolver,
  IdentifierChangeScope,
} from './components/premium-modals/settings/spaceSiblings';
// RFC-0243 C (AC-14): combobox de deviceProfile — sugestões (regras ativas + observados) e prévia do destino
export {
  getDeviceProfileSuggestions,
  previewDeviceProfileDestination,
} from './components/premium-modals/settings/device-profile/deviceProfileSuggestions';
export type {
  DeviceProfileSuggestion,
  DeviceProfileDestination,
  ObservedDeviceProfile,
  ObservedProfilesResolver,
} from './components/premium-modals/settings/device-profile/deviceProfileSuggestions';
// Campos comerciais do Settings (ABL / Contrato / Segmento / Atividade — só @myio)
export { DEFAULT_STORE_SEGMENTS } from './components/premium-modals/settings/commercialCatalog';
export type { StoreSegment, StoreSegmentCatalogSource } from './components/premium-modals/settings/commercialCatalog';

// ED-1354: Automação dos poços — bombas (MOTOR) e solenoide (B1 / B2 / S)
export {
  openWellPumpsModal,
  createEquipmentIndicatorStrip,
  renderEquipmentTilesHTML,
  renderEquipmentShortcutHTML,
  parseBinaryState,
  intervalsFromTelemetry,
  pumpHistoryFromConsumption,
  valveHistoryFromTelemetry,
  latestPowerKw,
  PUMP_POWER_KEY,
  VALVE_STATE_KEYS,
  indicatorsFromModalData,
  indicatorsFromSharedWellValves,
  sharedWellValveIds,
} from './components/well-pumps';
export type {
  StateInterval,
  EquipmentIndicator,
  WellPumpInfo,
  WellValveInfo,
  WellPumpsModalData,
  OpenWellPumpsModalParams,
  WellPumpsModalHandle,
} from './components/well-pumps';

// Water Tank Modal Types
export type {
  WaterTankHeaderAction,
  OpenDashboardPopupWaterTankOptions,
  WaterTankModalContext,
  WaterTankModalError,
  WaterTankTelemetryData,
  WaterTankDataPoint,
  WaterTankModalI18n,
  WaterTankModalStyleOverrides,
} from './components/premium-modals/water-tank/openDashboardPopupWaterTank';

// RFC-0112: Welcome Modal Head Office
export { openWelcomeModal } from './components/premium-modals/welcome/openWelcomeModal';
export type {
  WelcomeModalParams,
  WelcomeModalInstance,
  WelcomePalette,
  ShoppingCard,
  ShoppingCardDeviceCounts,
  ShoppingCardMetaCounts,
  UserInfo as WelcomeUserInfo,
} from './components/premium-modals/welcome/types';
export {
  DEFAULT_PALETTE as WELCOME_DEFAULT_PALETTE,
  DEFAULT_SHOPPING_CARDS,
} from './components/premium-modals/welcome/types';

// RFC-0115: Footer Component
export { createFooterComponent } from './components/footer';
export type {
  FooterComponentParams,
  FooterComponentInstance,
  FooterColors,
  FooterThemeMode,
  FooterThemeConfig,
  FooterConfigTemplate,
  SelectedEntity as FooterSelectedEntity,
  UnitType as FooterUnitType,
  FooterDeviceRecord,
  FooterGroupDropPayload,
  FooterGroupDropResult,
  FooterDomainDescriptor,
  DomainMeasureSetting,
} from './components/footer';
export { formatDomainMeasure, resolveMeasureSetting, FOOTER_GROUP_DROP_MIME } from './components/footer';
export {
  DEFAULT_FOOTER_COLORS,
  DEFAULT_DARK_THEME as FOOTER_DEFAULT_DARK_THEME,
  DEFAULT_LIGHT_THEME as FOOTER_DEFAULT_LIGHT_THEME,
  DEFAULT_CONFIG_TEMPLATE as FOOTER_DEFAULT_CONFIG_TEMPLATE,
} from './components/footer';

// RFC-0113: Header Component (moved from premium-modals per RFC-0128)
export { createHeaderComponent } from './components/header/createHeaderComponent';
export { HeaderView } from './components/header/HeaderView';
export { HeaderFilterModal } from './components/header/HeaderFilterModal';
export type {
  HeaderComponentParams,
  HeaderComponentInstance,
  HeaderConfigTemplate,
  HeaderCardColors,
  CardColorConfig as HeaderCardColorConfig,
  CardKPIs,
  EquipmentKPI,
  EnergyKPI,
  TemperatureKPI,
  WaterKPI,
  Shopping as HeaderShopping,
  FilterSelection as HeaderFilterSelection,
  FilterPreset as HeaderFilterPreset,
  CardType as HeaderCardType,
  HeaderEventType,
  HeaderThemeMode,
  HeaderThemeConfig,
} from './components/header/types';
export {
  HEADER_DEFAULT_CONFIG_TEMPLATE,
  DEFAULT_CARD_COLORS as HEADER_DEFAULT_CARD_COLORS,
  HEADER_DEFAULT_LOGO_URL,
  DEFAULT_HEADER_LIGHT_THEME,
  DEFAULT_HEADER_DARK_THEME,
  HEADER_CSS_PREFIX,
} from './components/header/types';

// DateRangePicker - Public API
export {
  createDateRangePicker,
  type CreateDateRangePickerOptions,
  type DateRangeControl,
  type DateRangeResult,
} from './components/createDateRangePicker';

// Premium Date Range Input Component
export { createInputDateRangePickerInsideDIV } from './components/createInputDateRangePickerInsideDIV';
export type {
  CreateInputDateRangePickerInsideDIVParams,
  DateRangeInputController,
} from './components/createInputDateRangePickerInsideDIV';

// Utils namespace exports
export * as strings from './utils/strings';
export * as numbers from './utils/numbers';

// Demand Modal Component
export {
  openDemandModal,
  type DemandModalParams,
  type DemandModalPdfConfig,
  type DemandModalStyles,
  type DemandModalInstance,
  type TelemetryFetcher,
} from './components/DemandModal';

// RFC-0238 — Demand Panel v2: multi-device report wizard (audit envelope in TB, job in GCDR).
// Pure logic as a namespace (`MyIOLibrary.demandReport`) to avoid name clashes.
export {
  openDemandPanelV2,
  createProfileClassifier,
  createTbEnvelopeStore,
  createGcdrReportJobsApi,
  demandDevicesFromItems,
  tbUserFromJwt,
} from './components/demand-panel-v2';
export type {
  DemandPanelV2Params,
  DemandPanelV2Instance,
  TbEnvelopeStoreOptions,
  GcdrReportJobsApiOptions,
} from './components/demand-panel-v2';
export * as demandReport from './utils/reports/demand';

// RFC-0239 — Reports Hub: the MENU "Relatórios" picker as a reusable component + TB adapter.
export {
  openReportsHub,
  createDashboardReportsHubContext,
  buildReportItemsList,
  resolveReportItemStates,
  DEFAULT_REPORTS_CATALOG,
  DEFAULT_ENABLED_REPORT_ITEMS,
  // Shopping v-5.4.0 S6 / RFC-0210 phase D — catalog driven by the classification tree
  buildTreeReportCatalog,
  openTreeReportsHub,
  TREE_REPORT_KIND,
  TREE_REPORT_ALL_ID,
} from './components/premium-modals/reports-hub';
export type {
  TreeReportCatalog,
  TreeReportCatalogOptions,
  TreeReportClassified,
  TreeReportDomainInfo,
  OpenTreeReportsHubParams,
} from './components/premium-modals/reports-hub';
export type {
  ReportDomain,
  GroupReportDomain,
  ReportItemKey,
  ReportItemState,
  ReportsCatalog,
  ReportsCatalogDomain,
  ReportsCatalogItem,
  ReportsHubDevice,
  ReportsHubContext,
  ReportsHubHandlerDef,
  ReportsHubHandle,
  OpenReportsHubParams,
  ReportsHubOrchestrator,
  DashboardAdapterOptions,
} from './components/premium-modals/reports-hub';

// Goals Panel Component (RFC-0075)
export { openGoalsPanel } from './components/GoalsPanel.js';

// RFC-0085: Temperature Modal Components
export {
  openTemperatureModal,
  openTemperatureComparisonModal,
  openTemperatureSettingsModal,
  // Utility functions
  fetchTemperatureData,
  clampTemperature,
  calculateStats,
  interpolateTemperature,
  aggregateByDay,
  formatTemperature,
  exportTemperatureCSV,
  // "Temperatura Atual" + agregado 15 min do Ingestion
  createIngestionTemperatureAggregateFetcher,
  resolveCurrentTemperature,
  DEFAULT_CURRENT_TEMPERATURE_MAX_AGE_MINUTES,
  // Constants
  DEFAULT_CLAMP_RANGE,
  CHART_COLORS,
} from './components/temperature';

// RFC-0085: Temperature Modal Types
export type {
  TemperatureModalParams,
  TemperatureModalInstance,
  TemperatureModalGranularity,
  TemperatureAggregateFetcher,
  ResolvedCurrentTemperature,
  TemperatureComparisonModalParams,
  TemperatureComparisonModalInstance,
  TemperatureSettingsParams,
  TemperatureSettingsInstance,
  TemperatureDevice,
  TemperatureTelemetry,
  TemperatureStats,
  TemperatureGranularity,
  ClampRange,
} from './components/temperature';

// RFC-0153: Alarm Comparison Modal
export {
  openAlarmComparisonModal,
  type AlarmComparisonModalParams,
  type AlarmComparisonModalInstance,
} from './components/alarms/AlarmComparisonModal';

// RFC-0157: Operational Comparison Modal
export {
  openOperationalComparisonModal,
  type OperationalComparisonModalParams,
  type OperationalComparisonModalInstance,
  type OperationalDevice,
} from './components/operational-comparison-modal';

// Temperature Range Tooltip (Reusable UI component)
export { TempRangeTooltip } from './utils/tooltips/TempRangeTooltip';
export type { TempEntityData, TempStatus, TempStatusResult } from './utils/tooltips/TempRangeTooltip';

// Energy Range Tooltip (Reusable UI component)
export { EnergyRangeTooltip } from './utils/tooltips/EnergyRangeTooltip';
export type {
  EnergyEntityData,
  EnergyStatus,
  EnergyStatusResult,
  PowerRange,
  PowerRanges,
} from './utils/tooltips/EnergyRangeTooltip';

// RFC-0105: Energy Summary Tooltip (Dashboard summary on hover)
export { EnergySummaryTooltip } from './utils/tooltips/EnergySummaryTooltip';
export { WaterSummaryTooltip } from './utils/tooltips/WaterSummaryTooltip';
export { InfoTooltip } from './utils/tooltips/InfoTooltip';
export { ColumnSummaryTooltip } from './utils/tooltips/ColumnSummaryTooltip';
export { resolvePercentDecimals } from './utils/percentDecimals';
// RFC-0046 Addendum A: goals coverage-gap warning helpers (GCDR Goals API 2026-07)
export {
  formatCoverageRefPtBR,
  buildCoverageWarningTextPtBR,
  hasCoverageGaps,
} from './utils/goalsCoverage';
export type { GoalsCoverageGaps } from './utils/goalsCoverage';
export type {
  DashboardEnergySummary,
  CategorySummary,
  StatusSummary,
  DeviceInfo,
} from './utils/tooltips/EnergySummaryTooltip';
export type { DashboardWaterSummary, WaterCategorySummary } from './utils/tooltips/WaterSummaryTooltip';
export type { ColumnSummaryData, ColumnSummaryDevice } from './utils/tooltips/ColumnSummaryTooltip';

// RFC-0110: Device Comparison Tooltip (Premium device comparison on percentage hover)
export { DeviceComparisonTooltip } from './utils/tooltips/DeviceComparisonTooltip';
export type { DeviceComparisonData } from './utils/tooltips/DeviceComparisonTooltip';

// RFC-0110: Temp Comparison Tooltip (Premium temperature comparison with average)
export { TempComparisonTooltip } from './utils/tooltips/TempComparisonTooltip';
export type { TempComparisonData } from './utils/tooltips/TempComparisonTooltip';

// Temp Sensor Summary Tooltip (Widget temperature sensors summary)
export { TempSensorSummaryTooltip } from './utils/tooltips/TempSensorSummaryTooltip';
export type { TempSensorSummaryData, TempSensorDevice } from './utils/tooltips/TempSensorSummaryTooltip';

// RFC-0107: Contract Summary Tooltip (Shopping Dashboard contract status)
export { ContractSummaryTooltip } from './utils/tooltips/ContractSummaryTooltip';
export type {
  ContractSummaryData,
  ContractDomainCounts,
  ContractTemperatureCounts,
} from './utils/tooltips/ContractSummaryTooltip';

// RFC-0112 Rev-001: Users Summary Tooltip (Welcome Modal meta icons)
export { UsersSummaryTooltip } from './utils/tooltips/UsersSummaryTooltip';
export type {
  UsersSummaryData,
  UsersByRole,
  UserInfo as UsersTooltipUserInfo,
} from './utils/tooltips/UsersSummaryTooltip';

// RFC-0116: Alarms Summary Tooltip (Not yet released - placeholder)
export { AlarmsSummaryTooltip } from './utils/tooltips/AlarmsSummaryTooltip';
export type { AlarmsSummaryData, AlarmInfo } from './utils/tooltips/AlarmsSummaryTooltip';

// Notifications Summary Tooltip (Not yet released - placeholder)
export { NotificationsSummaryTooltip } from './utils/tooltips/NotificationsSummaryTooltip';
export type {
  NotificationsSummaryData,
  NotificationInfo,
} from './utils/tooltips/NotificationsSummaryTooltip';

// RFC-0193 / RFC-0214: Alarm Notification Tooltip (rich, draggable/pinnable/maximizable)
// Ported from v-5.2.0 HEADER inline AlarmNotificationTooltip into a reusable component.
export { AlarmNotificationTooltip } from './utils/tooltips/AlarmNotificationTooltip';
export type {
  AlarmNotificationData,
  AlarmRecord,
  AlarmDayMap,
  AlarmNotificationToggleContext,
  AlarmNotificationTooltipConfig,
} from './utils/tooltips/AlarmNotificationTooltip';

// Unified Modal Header Component (RFC-0121)
export { ModalHeader } from './utils/ModalHeader';
export type {
  ModalHeaderOptions,
  ModalHeaderHandlers,
  ModalHeaderControllerOptions,
  ModalHeaderController,
  ExportFormat as ModalExportFormat,
} from './utils/ModalHeader';

// Legacy Modal Header Component (Deprecated - use ModalHeader above)
// @deprecated Use ModalHeader from './utils/ModalHeader' instead
export { createModalHeader, getModalHeaderStyles } from './components/ModalHeader';

export type { ModalHeaderConfig, ModalHeaderInstance, ModalTheme } from './components/ModalHeader';

// RFC-0098: Consumption 7 Days Chart Component
export {
  createConsumption7DaysChart,
  createConsumptionModal,
  createConsumptionChartWidget,
  DEFAULT_COLORS as CONSUMPTION_CHART_COLORS,
  DEFAULT_CONFIG as CONSUMPTION_CHART_DEFAULTS,
  THEME_COLORS as CONSUMPTION_THEME_COLORS,
} from './components/Consumption7DaysChart';

// RFC-0098: Consumption 7 Days Chart Types
export type {
  Consumption7DaysConfig,
  Consumption7DaysInstance,
  Consumption7DaysData,
  Consumption7DaysColors,
  ConsumptionDataPoint,
  ShoppingDataPoint,
  ChartDomain,
  ChartType as ConsumptionChartType,
  VizMode as ConsumptionVizMode,
  ThemeMode as ConsumptionThemeMode,
  ThemeColors as ConsumptionThemeColors,
  ConsumptionModalConfig,
  ConsumptionModalInstance,
  ConsumptionWidgetConfig,
  ConsumptionWidgetInstance,
  // Ideal range (all domains)
  IdealRangeConfig as ConsumptionIdealRangeConfig,
  // Temperature types
  TemperatureConfig as ConsumptionTemperatureConfig,
  TemperatureReferenceLine as ConsumptionTemperatureReferenceLine,
} from './components/Consumption7DaysChart';

// Goals bar tooltip — premium tree-driven tooltip for the Metas bar charts
export { createGoalsBarTooltip } from './components/tooltips/goals-bar-tooltip';
export type {
  TipRow as GoalsBarTipRow,
  GoalsBarTooltipData,
  GoalsBarTooltipInstance,
} from './components/tooltips/goals-bar-tooltip';

// Goals Modal — Painel de metas com linha de alvo (PR #101 / RFC-0046-ready)
export { GoalsModal } from './components/goals-modal';
export type {
  GoalsModalOptions,
  GoalsDeviceTotal,
  GoalsTemperatureDevice,
  GoalsModalFetchConsumptionFn,
  GoalsConsumptionSeriesPoint,
  GoalsModalFetchConsumptionSeriesFn,
} from './components/goals-modal';

// RFC-0101: Export Data Smart Component
export {
  buildTemplateExport,
  myioExportData,
  // Utility exports
  EXPORT_DEFAULT_COLORS,
  EXPORT_DOMAIN_ICONS,
  EXPORT_DOMAIN_LABELS,
  EXPORT_DOMAIN_UNITS,
  calculateExportStats,
  generateExportFilename,
} from './components/ExportData';

// Canonical domain map + per-domain descriptors (single source via exportMapDomain)
export {
  DOMAIN_MAP,
  exportMapDomain,
  getDomainDescriptor,
  Energy,
  Water,
  Temperature,
  DOMAIN_CODES,
} from './utils/exportMapDomain';
export type {
  DomainCode,
  DomainDescriptor,
  DomainMap,
  EnergyType,
  WaterType,
  TemperatureType,
} from './utils/exportMapDomain';

// RFC-0101: Export Data Types
export type {
  ExportDomain,
  ExportFormat,
  ExportType,
  BuildTemplateExportParams,
  ExportConfigTemplate,
  ExportColorsPallet,
  ExportData,
  ExportComparisonData,
  ExportCustomerData,
  ExportGroupData,
  ExportDataInput,
  ExportDataPoint,
  ExportDeviceInfo,
  ExportCustomerInfo,
  ExportStats,
  ExportResult,
  ExportDataInstance,
  ExportOptions,
  ExportProgressCallback,
} from './components/ExportData';

// RFC-0102: Distribution Chart Widget Component
export {
  createDistributionChartWidget,
  // Color management utilities
  DEFAULT_SHOPPING_COLORS,
  DEFAULT_ENERGY_GROUP_COLORS,
  DEFAULT_WATER_GROUP_COLORS,
  DEFAULT_GAS_GROUP_COLORS,
  getDefaultGroupColors,
  assignShoppingColors,
  getShoppingColor,
  getGroupColor,
  getThemeColors as getDistributionThemeColors,
  getHashColor,
} from './components/DistributionChart';

// RFC-0102: Distribution Chart Types
export type {
  DistributionDomain,
  DistributionMode,
  DistributionData,
  GroupColors,
  ShoppingColors,
  DistributionThemeColors,
  DistributionChartConfig,
  DistributionChartInstance,
} from './components/DistributionChart';

// RFC-0103: Power Limits Setup Modal
export { openPowerLimitsSetupModal } from './components/premium-modals/power-limits';

// RFC-0103: Power Limits Setup Modal Types
export type {
  PowerLimitsModalParams,
  PowerLimitsModalInstance,
  PowerLimitsModalStyles,
  PowerLimitsFormData,
  PowerLimitsError,
  InstantaneousPowerLimits,
  TelemetryTypeLimits,
  DeviceTypeLimits,
  StatusLimits,
  DeviceStatusName,
} from './components/premium-modals/power-limits';

// RFC-0103: Power Limits Setup Modal Constants
export {
  DEVICE_TYPES as POWER_LIMITS_DEVICE_TYPES,
  TELEMETRY_TYPES as POWER_LIMITS_TELEMETRY_TYPES,
  STATUS_CONFIG as POWER_LIMITS_STATUS_CONFIG,
} from './components/premium-modals/power-limits';

// RFC-0107: Contract Devices Modal (Shopping Dashboard)
export { openContractDevicesModal, DEVICE_COUNT_KEYS } from './components/premium-modals/contract-devices';

// RFC-0231 (follow-up): Gateway Modal — "gráfico de Centrais" (probe latency
// history for one central/gateway). Rewritten to closely mirror
// src/components/temperature/TemperatureModal.ts — confirmed via
// handleActionDashboard in TELEMETRY/controller.js as the real production
// "open dashboard chart" reference (self-contained overlay + ModalHeader,
// Granularity + Day Period + Date Range Picker + Query button, no more
// openGenericModal / quick-period shortcuts — see GatewayModal.ts's file doc).
export { openGatewayModal } from './components/premium-modals/gateway';
export type {
  GatewayModalParams,
  GatewayModalInstance,
  GatewayModalLabels,
  GatewayModalSourceConfig,
  GatewayLatencyPoint,
  GatewayLatencyStats,
  GatewayGranularity,
} from './components/premium-modals/gateway';

// RFC-0231 (follow-up): Gateway Comparison Modal — multi-central
// connectivity/latency comparison, near-1:1 structural port of
// src/components/temperature/TemperatureComparisonModal.ts.
export { openGatewayComparisonModal } from './components/premium-modals/gateway-comparison';
export type {
  CentralForComparison,
  GatewayComparisonModalParams,
  GatewayComparisonModalInstance,
  GatewayComparisonModalSourceConfig,
} from './components/premium-modals/gateway-comparison';

// RFC-0231 (follow-up): Central Settings Modal — adapted from
// src/components/premium-modals/settings/SettingsModalView.ts (the device
// settings modal) for a central/gateway. Most of the original's tabs
// (energy/water/temperature thresholds, GCDR alarms, exclusion groups,
// tickets) don't apply to a central — this keeps identity fields (name,
// read-only UUID/hardware ID) plus the v2 connectivity tuning knobs
// (offlineGraceMs/blipToleranceMs/offlineHardMs) as end-user-editable
// settings, which the original never exposed at all (developer-only props).
export {
  openCentralSettingsModal,
  minutesToMs,
  msToMinutes,
  validateCentralSettings,
} from './components/premium-modals/central-settings';
export type {
  CentralSettingsModalParams,
  CentralSettingsModalInstance,
  CentralSettingsModalLabels,
  CentralSettingsData,
  CentralSettingsValidationError,
  CentralSettingsPersistResult,
} from './components/premium-modals/central-settings';

// RFC-0107: Contract Devices Modal Types
export type {
  OpenContractDevicesModalParams,
  ContractDevicesPersistResult,
  ContractDevicesError,
  ContractDeviceCounts,
  DeviceCountKeys,
  ContractDomain,
} from './components/premium-modals/contract-devices';

// Theme palette (dark/light) dirigida pelas settings do dashboard — padrão
// extraído do MYIO-SIM/v5.2.0_UNIQUE (darkMode/lightMode + goalsPalette).
export { createMyIOTheme } from './components/theme';
export type {
  MyIOThemeMode,
  MyIOThemeModeSettings,
  MyIOThemeSettings,
  MyIOThemePalette,
} from './components/theme';

// RFC-0215: Settings hub modal (consolidated "Configurações" picker — RFC-0108 UX)
export { openSettingsHubModal } from './components/settings-hub';
export type {
  OpenSettingsHubModalOptions,
  SettingsHubAction,
  SettingsHubHandlers,
  SettingsHubModalHandle,
  SettingsHubThemeSource,
} from './components/settings-hub';

// S11 (v-5.4.0 migration): SuperAdmin settings modals opened from the hub — customer
// SERVER_SCOPE attributes, ThingsBoard context injected by the caller.
export {
  openIntegrationSetupModal,
  openDefaultDashboardModal,
  openClientConfigModal,
  createSettingsHubDomainHandlers,
  INTEGRATION_SETUP_ATTRIBUTE,
  INTEGRATION_SETUP_UPDATED_EVENT,
  DEFAULT_DASHBOARD_ATTRIBUTE,
  CLIENT_CONFIG_READ_KEYS,
  TEMPERATURE_SETTINGS_UPDATED_EVENT,
} from './components/settings-hub';
export type {
  SettingsModalContext,
  SettingsModalHandle,
  SettingsModalLogger,
  SettingsModalUser,
  OpenIntegrationSetupModalOptions,
  IntegrationSetupPayload,
  IntegrationGatewayKind,
  IntegrationGatewayItem,
  OpenDefaultDashboardModalOptions,
  DefaultDashboardConfig,
  DefaultDashboardChangelogEntry,
  OpenClientConfigModalOptions,
  ClientConfigPayload,
  ClientConfigSavedInfo,
  SettingsHubDomainHandlerOptions,
} from './components/settings-hub';

// RFC-0241: "🎯 Metas e Tarifas" area picker (Gestão de Metas · Metas × Consumo · Tarifas)
export { openGoalsTariffsHub } from './components/goals-tariffs-hub';
export type {
  GoalsTariffsArea,
  GoalsTariffsHandlers,
  GoalsTariffsHubHandle,
  GoalsTariffsThemeSource,
  OpenGoalsTariffsHubOptions,
} from './components/goals-tariffs-hub';

// RFC-0222: Customer Energy/Water Pricing Panel (prototype — R$/kWh & R$/m³ per
// customer × domain × category × period, with audit trail + KPI dashboard).
// Prototype persistence (memory + localStorage + onSave); real GCDR persistence
// documented in docs/rfcs/RFC-0222-Customer-Energy-Pricing-Panel.md.
export { openPricingPanel } from './components/pricing-panel';
export type {
  OpenPricingPanelParams,
  PricingCustomerRef,
  PricingDomain,
  PricingCategory,
  TariffCategory,
  PricingEntry,
  PricingPeriodType,
  PricingAuditAction,
  PricingAuditRecord,
  PricingKpis,
  PricingPanelEvent,
  PricingPanelHandle,
  PricingPanelThemeSource,
  TariffApiPanelConfig,
} from './components/pricing-panel';

// RFC-0228 A1 — GCDR hourly-tariff API client + panel↔wire adapter (makes the
// pricing panel persist through /customers/:id/tariffs instead of localStorage).
export {
  TariffApiClient,
  TariffApiError,
  createTariffApiClient,
  categoryKeyFromLabel,
  TariffApiAdapter,
  createTariffApiAdapter,
  panelDomainToWire,
  wireDomainToPanel,
  normalizePriceString,
  isLeapYear,
  daysInMonthYear,
  collapseHoursToBands,
  collapseTreeToBands,
  expandDayToHourBuckets,
  expandBandHours,
  expandBandToHourBucketsByYear,
} from './components/pricing-panel';
export type {
  TariffApiClientConfig,
  TariffSelector,
  TariffBucket,
  TariffTreeNode,
  TariffTreeResponse,
  TariffGranularity,
  WireDomain,
  WireCategory,
  WireTariffCategory,
  CreateTariffCategoryInput,
  UpdateTariffCategoryInput,
  TariffCategoryUsage,
  GcdrDeviceSummary,
  TariffApiAdapterOptions,
  TariffBand,
  TariffBandInput,
  TariffBandPeriod,
} from './components/pricing-panel';

// RFC-0228 F0 — Financial Goals money foundation: naming bridge (resolves the
// 3-way `budget` collision), goals-money API client, and pt-BR BRL formatters.
// Pure types/client/formatters — no UI (A4/A2a/A3 consume this spine).
// `formatBRL` is re-exported as `formatMoneyBRL` (takes a decimal STRING) to
// avoid colliding with the pricing-panel numeric `formatBRL`.
export {
  MONEY_REQUIRES_DEVICE_GRANULARITY,
  normalizeMoneyBlock,
  normalizeBudgetBlock,
  GoalsMoneyClient,
  GoalsMoneyApiError,
  createGoalsMoneyClient,
  DASH as MONEY_DASH,
  formatMoneyBRL,
  formatBRLDelta,
  formatDeltaPct,
  computeDeltaPct,
  signOf,
  // RFC-0228 A4 — honest coverage UI (reusable renderer for A2a/A3).
  renderCoverageView,
  buildCoverageHTML,
  coveragePercentLabel,
  injectCoverageStyles,
  COVERAGE_STYLE_ID,
  // RFC-0228 A2a — R$ money overlay row for one Metas × Consumo card (pilot).
  renderFinancialIndicators,
  buildFinancialRowHTML,
  resolveMoneyRowValues,
  subtractDecimals,
  // RFC-0228 A3 — native CURRENCY budget view (Target/Projected + DEC-6 verdict).
  renderBudgetView,
  buildBudgetHTML,
  buildVerdictHTML,
  resolveBudget,
  // RFC-0228 A5a — device tariff-category management UI (seam-driven; B6 backs it).
  createFakeDeviceCategoryPort,
  createHttpDeviceCategoryPort,
  DeviceCategoryConflictError,
  openDeviceCategoryPanel,
  createCoverageDeepLink,
  deviceCategoryLabel,
  injectDeviceCategoryStyles,
  DEVICE_CATEGORY_STYLE_ID,
  // RFC-0228 A6 — R$ money column for aggregate report rows/totals (DEC-8 contract).
  createReportMoneyColumn,
  isMoneyColumnConfident,
  sumMoneyDecimals,
  decimalStringToCents,
  centsToDecimalString,
  REPORT_MONEY_HEADER,
  // RFC-0228 A7 — per-consumer realized-vs-goal variance in R$ (DEC-6 withholding).
  computeMoneyVariance,
  buildMoneyVarianceHTML,
  renderMoneyVariance,
  createMoneyVarianceColumn,
  resolveGoalAmount,
  overlayWithholdsVerdict,
  VARIANCE_LABEL_ABOVE,
  VARIANCE_LABEL_BELOW,
  VARIANCE_LABEL_ONTARGET,
  VARIANCE_LABEL_WITHHELD,
  MONEY_VARIANCE_HEADER,
  // RFC-0228 A2b — broad-rollout gate (per-customer eligibility; composes with A2a).
  resolveMoneyRollout,
  routeMoneyRender,
  renderGatedMoney,
} from './components/financial-goals';
export type {
  MoneyDomain,
  QuantityGoal,
  GoalTreeNode,
  MonetaryProjection,
  CurrencyBudget,
  BudgetVerdict,
  BudgetOverlay,
  MoneyOverlay,
  UncategorizedDevice,
  TariffCoverageGaps,
  RawMoneyBlock,
  RawBudgetBlock,
  GoalsMoneyClientConfig,
  GoalSelector,
  GoalGranularity,
  CurrencyBudgetResponse,
  CoverageViewOptions,
  FinancialIndicatorsOptions,
  FinancialMoneyValues,
  FinancialChipColors,
  FinancialValueColors,
  BudgetViewOptions,
  BudgetValueColors,
  BudgetChipColors,
  // RFC-0228 A5a — device tariff-category management UI.
  // Aliased: a `DeviceCategory` value export already exists (RFC-0109 utils/device).
  DeviceCategory as DeviceTariffCategory,
  DeviceCategoryRow,
  DeviceCategoryPort,
  FakeDeviceSeed,
  FakeDeviceCategoryPortOptions,
  FakeDeviceCategoryPortHandle,
  HttpDeviceCategoryPortConfig,
  OpenDeviceCategoryPanelParams,
  DeviceCategoryPanelHandle,
  DeviceCategoryFilter,
  // RFC-0228 A6 — R$ money report column types.
  ReportMoneyColumnConfig,
  ReportMoneyColumn,
  ReportMoneyTotal,
  // RFC-0228 A7 — per-consumer R$ variance types.
  MoneyVarianceInput,
  MoneyVarianceResult,
  MoneyVarianceVerdict,
  MoneyVarianceOptions,
  MoneyVarianceColumn,
  MoneyVarianceColumnConfig,
  // RFC-0228 A2b — broad-rollout gate types.
  MoneyRolloutReason,
  MoneyRolloutDecision,
  MoneyRolloutAllowlist,
  MoneyRolloutSettings,
  MoneyRolloutParams,
  MoneyRenderAction,
  MoneyRenderRouting,
  GatedMoneyRenderers,
} from './components/financial-goals';

// RFC-0241 §5.3 — pure tariff valuator for the dashboard-wide R$ display mode.
export {
  createTariffValuator,
  MONEY_HOURLY_MAX_DAYS,
  MONEY_MAX_SEGMENT_FETCHES,
  TARIFF_DEFAULT_TIMEZONE,
  toItemMoney,
  sumItemMoney,
  roundMoney2,
  moneyStateChipLabel,
  moneyReasonText,
  // RFC-0241 Part B (rev. 2) — "R$ instead of kWh/m³" display mode.
  valuateDomainMoney,
  buildReportMoneyConfig,
  parseMoneyCategoryRule,
  resolveMoneyCategory,
  isMoneyConvertibleGroup,
  MONEY_CONVERTIBLE_GROUPS,
  valueDisplayModeStorageKey,
  readValueDisplayMode,
  writeValueDisplayMode,
  resolveEffectiveDisplayMode,
  formatItemMoney,
  moneyCoverageTitle,
  buildMoneyChipHTML,
  buildMoneyCoverageMarkerHTML,
  MONEY_ESTIMATE_LABEL,
  MONEY_REPORT_HEADER,
  MONEY_INCOMPLETE_LABEL,
  MONEY_NO_VALUE,
  VALUE_DISPLAY_MODE_STORAGE_PREFIX,
} from './components/financial-goals';
export type {
  ValuationBucket,
  DeviceSeries as TariffDeviceSeries,
  DeviceMoney,
  DeviceMoneyState,
  DeviceMoneyReason,
  MoneySum,
  ConsumptionGranularity,
  GranularityDecision,
  TariffValuatorOptions,
  TariffValuator,
  PricePlan,
  PriceSegment,
  SegmentCategoryState,
  ItemMoney,
  ItemMoneyState,
  ItemMoneySum,
  ValueDisplayMode,
  MoneyCategoryRule,
  MoneyDevice,
  ValuateDomainOptions,
  DomainMoneyResult,
} from './components/financial-goals';

// RFC-0108: Measurement Setup Modal
export { openMeasurementSetupModal } from './components/premium-modals/measurement-setup';

// RFC-0108: Measurement Setup Modal Types
export type {
  MeasurementSetupModalParams,
  MeasurementSetupModalInstance,
  MeasurementSetupModalStyles,
  MeasurementSetupFormData,
  MeasurementSetupError,
  MeasurementDisplaySettings,
  WaterDisplaySettings,
  EnergyDisplaySettings,
  TemperatureDisplaySettings,
  WaterUnit,
  EnergyUnit,
  TemperatureUnit,
  MeasurementSetupPersistResult,
} from './components/premium-modals/measurement-setup';

// RFC-0108: Measurement Setup Modal Constants
export {
  WATER_UNITS,
  ENERGY_UNITS,
  TEMPERATURE_UNITS,
  DECIMAL_OPTIONS,
  DOMAIN_CONFIG as MEASUREMENT_DOMAIN_CONFIG,
  DEFAULT_MEASUREMENT_SETTINGS,
} from './components/premium-modals/measurement-setup';

// RFC-0109: Device Type Classification
export {
  handleDeviceType,
  getSuggestedProfiles,
  getSuggestedIdentifier,
  DEVICE_TYPE_DOMAIN,
} from './components/classify/deviceType';

export type { InferredDeviceType } from './components/classify/deviceType';

// RFC-0109: Upsell Post-Setup Modal
export { openUpsellModal } from './components/premium-modals/upsell';

// RFC-0183/RFC-0198/RFC-0232: shared card alarm/ticket/incident badge decoration helpers
export {
  addAlarmBadge,
  refreshAlarmBadges,
  addTicketBadge,
  refreshTicketBadges,
  addIncidentBadge,
  refreshIncidentBadges,
  setAnnotationBadges,
} from './components/card-badges';
export type {
  AlarmBadgeOptions,
  TicketBadgeOptions,
  IncidentBadgeOptions,
  AnnotationBadgeOptions,
  CardAnnotation,
} from './components/card-badges';

// RFC-0205: Premium Dialog — exported confirm/message modal + generic HTML modal
export { openConfirmDialog, openMessageDialog, openGenericModal } from './components/premium-modals/dialog';
// Shell padrão (ModalHeader + footer do SettingsModalView) para formulários curtos
export { openStandardModal } from './components/premium-modals/standard-modal';
export type {
  StandardModalParams,
  StandardModalInstance,
  StandardModalButton,
  StandardModalButtonVariant,
} from './components/premium-modals/standard-modal';
// Importar dados (planilha → Ingestion /import) — widgets de dispositivos manuais
export {
  openTelemetryImportModal,
  createTelemetryImportApi,
  ImportApiError,
  buildTemplateCsv,
  rowsFromTable,
  parseCsv,
  buildAccumulatedTemplateCsv,
  accumulatedRows,
  distributeTotal,
  DEFAULT_DISTRIBUTION_PROFILE,
} from './components/premium-modals/telemetry-import';
export type {
  OpenTelemetryImportModalParams,
  TelemetryImportApi,
  TelemetryImportApiConfig,
  ImportDevice,
  ImportRow,
  AccumulatedEntry,
  DistributionProfile,
  ImportModel,
} from './components/premium-modals/telemetry-import';
// Devices *_MANUAL: modal "+" da aba Disp. Manuais (Shopping v-5.2.0)
export {
  openManualDeviceModal,
  createManualDevice,
  completeManualDevice,
  LEGACY_STANDARD_NOTICE,
  resolveManualDeviceName,
  manualDeviceName,
  siglaFromManualAsset,
  nextManualSeq,
  ManualDeviceError,
  MANUAL_DEVICE_PROFILES,
  MANUAL_ASSET_SUFFIX,
  resolveStandardDeviceName,
  standardDeviceName,
  nextStandardSeq,
  STANDARD_DEVICE_PROFILES,
} from './components/premium-modals/manual-device';
export type {
  ManualDeviceDomain,
  CreateManualDeviceParams,
  CreateManualDeviceResult,
  ResolveManualDeviceNameParams,
  ResolveStandardDeviceNameParams,
  ResolvedManualDeviceName,
  OpenManualDeviceModalParams,
  ManualDeviceProvisioner,
  ManualProvisionOptions,
  ManualProvisionInput,
  ManualProvisionPlan,
  ManualProvisionStep,
  ManualProvisionResult,
  CompleteManualDeviceParams,
  ManualDeviceCompensation,
  ManualDeviceCompletionStep,
} from './components/premium-modals/manual-device';
// RFC-0244 — Shopping Add-Device Wizard ("+" da coluna Lojas de energia, v-5.2.0)
export {
  openAddDeviceWizard,
  DEVICES_PROVISIONED_EVENT,
  pickCentral as pickAddDeviceCentral,
  deviceNameFor as addDeviceNameFor,
  assetNameFor as addDeviceAssetNameFor,
  nextNameSuffix as nextDeviceNameSuffix,
  classifyTransport as classifyAddDeviceTransport,
  // Slice B: provisioner SIMULADO (showcase e testes) — não fala com nenhum sistema real
  createSimulatedAddDeviceProvisioner,
  createSimWorld as createAddDeviceSimWorld,
  createMemoryStorageBackend as createAddDeviceMemoryStorage,
  // Slice C: provisioner REAL — o transporte (URLs, tokens) é injetado pelo MAIN_VIEW
  createAddDeviceProvisioner,
  modbusAddressFor as addDeviceModbusAddressFor,
} from './components/premium-modals/add-device-wizard';
export type {
  OpenAddDeviceWizardParams,
  AddDeviceWizardInstance,
  AddDeviceProvisioner,
  AddDeviceWizardContext,
  AddDeviceItemInput,
  AddDeviceBatchPlan,
  AddDeviceBatchResult,
  FrozenItemPlan as AddDeviceFrozenItemPlan,
  OperationRecord as AddDeviceOperationRecord,
  DraftRecord as AddDeviceDraftRecord,
  ItemJournal as AddDeviceItemJournal,
  WizardStepEvent as AddDeviceWizardStepEvent,
  ResourceState as AddDeviceResourceState,
  SimWorldSeed as AddDeviceSimWorldSeed,
  SimFailure as AddDeviceSimFailure,
  RealProvisionerOptions as AddDeviceRealProvisionerOptions,
  RealProvisionerHost as AddDeviceRealProvisionerHost,
  WizardHttp as AddDeviceWizardHttp,
  WizardHttpResponse as AddDeviceWizardHttpResponse,
  WizardHttpSystems as AddDeviceWizardHttpSystems,
} from './components/premium-modals/add-device-wizard';
export type {
  ConfirmDialogParams,
  MessageDialogParams,
  MessageDialogSeverity,
  DialogButton,
  DialogButtonVariant,
  GenericModalParams,
  GenericModalButton,
  GenericModalInstance,
} from './components/premium-modals/dialog';

// RFC-0236: MYIO GCDR shell (layout SDK, @experimental) + login view/modal + GCDR login call
export {
  createMyioGcdrShell,
  createMyioGcdrLoginView,
  openMyioGcdrLoginModal,
  isMyioGcdrLoginModalOpen,
  createMyioGcdrLoginSubmit,
} from './components/myio-gcdr-login';
export type {
  MyioGcdrShellOptions,
  MyioGcdrShellHandle,
  MyioGcdrSlotName,
  MyioGcdrSlotContext,
  MyioGcdrSlotRenderer,
  MyioGcdrBuiltInSlot,
  MyioGcdrCredentials,
  MyioGcdrLoginErrorCode,
  MyioGcdrLoginResult,
  MyioGcdrLoginSubmitFn,
  MyioGcdrAuth,
  MyioGcdrClientOptions,
  MyioGcdrLoginViewOptions,
  MyioGcdrLoginViewHandle,
  MyioGcdrLoginModalOptions,
  MyioGcdrLoginModalHandle,
  MyioGcdrLoginState,
} from './components/myio-gcdr-login';

// ImgGallery — autonomous filterable image gallery + reusable ScrollableTabs
export { createImgGallery, createScrollableTabs } from './components/img-gallery';
export type {
  GalleryImage,
  ImgGalleryOptions,
  ImgGalleryInstance,
  TabItem as GalleryTabItem,
  ScrollableTabsOptions,
  ScrollableTabsInstance,
} from './components/img-gallery';

// RFC-0190: User Management Modal
export { openUserManagementModal } from './components/premium-modals/user-management';
export type {
  OpenUserManagementParams,
  TBCurrentUser,
  TBUser,
  TBUserPage,
  // RFC-0197: GCDR RBAC types
  GCDRPolicy,
  GCDRRole,
  GCDRAssignment,
  UserRoleAssignmentsSnapshot,
} from './components/premium-modals/user-management';

// RFC-0199: GCDR Auth Context
export { MyIOAuthContext, initMyIOAuthContext, PERM } from './components/gcdr-auth';
// RFC-0199: dashboard bootstrap (TB user lookup + admin bypass + GCDR init), ported from the
// Shopping v-5.2.0 MAIN_VIEW widget; used by the v-5.4.0 controller.
export { bootstrapMyIOAuthContext } from './components/gcdr-auth';
export type { BootstrapAuthContextConfig, BootstrapAuthLogger } from './components/gcdr-auth';
export type { AuthConfig, AuthContextSnapshot, Permission } from './components/gcdr-auth';

export type {
  UpsellModalParams,
  UpsellModalInstance,
  Customer as UpsellCustomer,
  Device as UpsellDevice,
  DeviceAttributes,
  DeviceRelation,
  ValidationMap,
  UpsellModalStyles,
  UpsellModalError,
} from './components/premium-modals/upsell';

// RFC-0114: Menu Component
export { createMenuComponent } from './components/menu';
export { MenuView, MenuController } from './components/menu';

export type {
  MenuComponentParams,
  MenuComponentInstance,
  MenuConfigTemplate,
  TabConfig,
  ContextOption,
  Shopping,
  ThingsboardWidgetContext as MenuThingsboardWidgetContext,
  MenuEventType,
  MenuEventHandler,
  MenuState,
} from './components/menu';

export { DEFAULT_MENU_CONFIG, DEFAULT_TABS } from './components/menu';

// RFC-0121: TelemetryGrid Component
export { createTelemetryGridComponent } from './components/telemetry-grid';
export { TelemetryGridView, TelemetryGridController } from './components/telemetry-grid';

export type {
  TelemetryDomain,
  TelemetryContext,
  ThemeMode as TelemetryThemeMode,
  SortMode as TelemetrySortMode,
  TelemetryDevice,
  FilterState as TelemetryFilterState,
  TelemetryStats,
  TelemetryConfigTemplate,
  Shopping as TelemetryShopping,
  TelemetryGridParams,
  TelemetryGridInstance,
  TelemetryGridEventType,
} from './components/telemetry-grid';

export {
  DOMAIN_CONFIG as TELEMETRY_DOMAIN_CONFIG,
  CONTEXT_CONFIG as TELEMETRY_CONTEXT_CONFIG,
  DEFAULT_FILTER_TABS as TELEMETRY_DEFAULT_FILTER_TABS,
} from './components/telemetry-grid';

// RFC-0125: HeaderDevicesGrid Component
export { createHeaderDevicesGridComponent } from './components/header-devices-grid';
export { HeaderDevicesGridView, HeaderDevicesGridController } from './components/header-devices-grid';

export type {
  HeaderDevicesDomain,
  HeaderDevicesThemeMode,
  HeaderStats,
  HeaderLabels,
  HeaderDevicesGridParams,
  HeaderDevicesGridInstance,
  HeaderDevice,
  HeaderDomainConfig,
} from './components/header-devices-grid';

export { HEADER_DEVICES_GRID_STYLES, injectHeaderDevicesGridStyles } from './components/header-devices-grid';

// RFC-0125: FilterModal Component
export { createFilterModalComponent } from './components/filter-modal';
export { FilterModalView, FilterModalController } from './components/filter-modal';

export type {
  FilterModalThemeMode,
  FilterModalDomain,
  SortMode as FilterSortMode,
  FilterTab,
  FilterableDevice,
  AppliedFilters,
  FilterModalParams,
  FilterModalInstance,
  FilterModalState,
  FilterGroup,
} from './components/filter-modal';

export { FILTER_GROUPS, FILTER_TAB_ICONS, STATUS_TO_CONNECTIVITY } from './components/filter-modal';

export { generateFilterModalStyles } from './components/filter-modal';

// RFC-0160: Simplified category-based filter modal for CardGridPanel
export {
  FilterModalComponent,
  WATER_SORT_OPTIONS,
  ENERGY_SORT_OPTIONS,
  TEMPERATURE_SORT_OPTIONS,
  MOTOR_SORT_OPTIONS,
  WATER_DEVICE_CATEGORIES,
} from './components/filter-modal';

export type {
  FilterCategory,
  FilterSortOption,
  FilterModalOptions,
  FilterState as FilterCategoryState,
} from './components/filter-modal';

// RFC-0127: CustomerCard Components
export { CustomerCardV1, createCustomerCardV1 } from './components/cards/customer/v1.0.0';
export { injectCustomerCardV1Styles } from './components/cards/customer/v1.0.0';

export type {
  CustomerCardData,
  CustomerCardV1Params,
  CustomerCardV1Instance,
  CustomerCardDeviceCounts,
  CustomerCardMetaCounts,
  ThemeMode as CustomerCardThemeMode,
} from './components/cards/customer/v1.0.0';

// RFC-0127: CustomerCardV2 (Metro UI Style)
export { CustomerCardV2, createCustomerCardV2 } from './components/cards/customer/v2.0.0';
export { injectCustomerCardV2Styles } from './components/cards/customer/v2.0.0';

export type {
  CustomerCardV2Params,
  CustomerCardV2Instance,
  MetroTile,
} from './components/cards/customer/v2.0.0';

export { METRO_TILE_COLORS } from './components/cards/customer/v2.0.0';

// RFC-0217: CustomerGoalsCard (per-shopping small multiples — Realizado × A-1 × Orçado)
export { CustomerGoalsCard, createCustomerGoalsCard } from './components/cards/customer-goals/v1.0.0';
export type {
  CustomerGoalsCardParams,
  CustomerGoalsCardInstance,
  CustomerGoalsCardOptions,
  CustomerGoalsChartType,
  CustomerGoalsSeries,
  CustomerGoalsTotals,
  CustomerGoalsThemeMode,
  // RFC-0228 A7 — optional R$ variance readout on the card (money naming bridge).
  CustomerGoalsMoneyVariance,
} from './components/cards/customer-goals/v1.0.0';

// RFC-0132: EnergyPanel Component
export { createEnergyPanelComponent } from './components/energy-panel';
export type {
  ThemeMode as EnergyPanelThemeMode,
  PeriodDays as EnergyPanelPeriodDays,
  VizMode as EnergyPanelVizMode,
  ChartType as EnergyPanelChartType,
  DistributionMode as EnergyPanelDistributionMode,
  EnergyCategoryData as EnergyPanelEnergyCategoryData,
  EnergySummaryData as EnergyPanelEnergySummaryData,
  ConsumptionDataPoint as EnergyPanelConsumptionDataPoint,
  DistributionDataPoint as EnergyPanelDistributionDataPoint,
  FetchConsumptionFn as EnergyPanelFetchConsumptionFn,
  FetchDistributionFn as EnergyPanelFetchDistributionFn,
  OnFilterChangeCallback as EnergyPanelOnFilterChangeCallback,
  OnPeriodChangeCallback as EnergyPanelOnPeriodChangeCallback,
  OnVizModeChangeCallback as EnergyPanelOnVizModeChangeCallback,
  OnMaximizeCallback as EnergyPanelOnMaximizeCallback,
  OnRefreshCallback as EnergyPanelOnRefreshCallback,
  EnergyPanelParams,
  EnergyPanelInstance,
  EnergyPanelState,
} from './components/energy-panel';

// RFC-0133: WaterPanel Component
export { createWaterPanelComponent } from './components/water-panel';
export type {
  ThemeMode as WaterPanelThemeMode,
  PeriodDays as WaterPanelPeriodDays,
  VizMode as WaterPanelVizMode,
  ChartType as WaterPanelChartType,
  DistributionMode as WaterPanelDistributionMode,
  WaterCategoryData as WaterPanelWaterCategoryData,
  WaterSummaryData as WaterPanelWaterSummaryData,
  ConsumptionDataPoint as WaterPanelConsumptionDataPoint,
  DistributionDataPoint as WaterPanelDistributionDataPoint,
  FetchConsumptionFn as WaterPanelFetchConsumptionFn,
  FetchDistributionFn as WaterPanelFetchDistributionFn,
  OnFilterChangeCallback as WaterPanelOnFilterChangeCallback,
  OnPeriodChangeCallback as WaterPanelOnPeriodChangeCallback,
  OnVizModeChangeCallback as WaterPanelOnVizModeChangeCallback,
  OnMaximizeCallback as WaterPanelOnMaximizeCallback,
  OnRefreshCallback as WaterPanelOnRefreshCallback,
  WaterPanelParams,
  WaterPanelInstance,
  WaterPanelState,
} from './components/water-panel';

// RFC-0144: Onboard Modal Component (MYIO Academy)
export { openOnboardModal, openTutorialModal, openHelpModal, OnboardModalView } from './components/onboard';

export type { OnboardModalConfig, OnboardModalHandle, OnboardFooterLink } from './components/onboard';

// RFC-0227: Metas × Consumo — "?" Help Button + Mock-Data Guided Tour (Wizard)
export {
  openMetasGuide,
  DEFAULT_FIXTURES as MetasGuideDefaultFixtures,
  WATER_FIXTURES as MetasGuideWaterFixtures,
  SERIES_COLORS as MetasGuideSeriesColors,
  deriveTotal as metasGuideDeriveTotal,
  computeChips as metasGuideComputeChips,
} from './components/metas-guide';

export type {
  MetasGuideOptions,
  MetasGuideHandle,
  MetasGuideTheme,
  MetasGuideFixtures,
  MetasGuideShoppingFixture,
  MetasGuideSeries,
} from './components/metas-guide';

// RFC-0139: HeaderShopping Component (Shopping Dashboard toolbar)
export { createHeaderShoppingComponent } from './components/header-shopping';
export { HeaderShoppingView, injectHeaderShoppingStyles } from './components/header-shopping';
// RFC-0214: hover panels for the header notification buttons (moved out of the v-5.4.0 controller)
export {
  attachHeaderShoppingNotifTooltips,
  buildHeaderAlarmSummaryHtml,
  buildHeaderTicketSummaryHtml,
  HEADER_NOTIF_TOOLTIP_ID,
} from './components/header-shopping';
export type {
  HeaderShoppingNotifTooltipsParams,
  HeaderShoppingNotifTooltipsInstance,
  HeaderNotifTicket,
  HeaderAlarmTooltipLike,
  HeaderAnnotationsPanelLike,
  HeaderAlarmSettingKey,
} from './components/header-shopping';
// S7 (v-5.4.0 header parity): taxonomy indicator list, tickets gate, loadable-domain default
export {
  openHeaderTaxonomyIssuesModal,
  sortTaxonomyProfiles,
  HEADER_TAXONOMY_MODAL_ID,
  resolveTicketsGate,
  DEFAULT_HEADER_LOADABLE_DOMAINS,
} from './components/header-shopping';
export type {
  HeaderTaxonomyModalHandle,
  TicketsGateInput,
  TicketsGateResult,
  HeaderNotifButtonKind,
  HeaderDeviceStatusValue,
  HeaderDeviceStatusOptions,
  HeaderTaxonomyDevice,
  HeaderTaxonomyIssues,
  HeaderGlobalFiltersConfig,
} from './components/header-shopping';

export type {
  HeaderShoppingDomainType,
  HeaderShoppingPeriod,
  HeaderShoppingContractState,
  HeaderShoppingConfigTemplate,
  HeaderShoppingParams,
  HeaderShoppingInstance,
  HeaderShoppingEventType,
  HeaderShoppingEventHandler,
} from './components/header-shopping';

export { HEADER_SHOPPING_CSS_PREFIX, DEFAULT_HEADER_SHOPPING_CONFIG } from './components/header-shopping';

// RFC-0140: MenuShopping Component (Shopping Dashboard menu navigation)
export { createMenuShoppingComponent } from './components/menu-shopping';
export { MenuShoppingView, injectMenuShoppingStyles } from './components/menu-shopping';

export type {
  MenuShoppingDomainType,
  MenuShoppingTab,
  MenuShoppingUserInfo,
  MenuShoppingSettings,
  MenuShoppingDashboardStateEvent,
  MenuShoppingConfigTemplate,
  MenuShoppingParams,
  MenuShoppingInstance,
  MenuShoppingEventType,
  MenuShoppingEventHandler,
} from './components/menu-shopping';

export { MENU_SHOPPING_CSS_PREFIX, DEFAULT_MENU_SHOPPING_CONFIG } from './components/menu-shopping';

// Shopping v-5.4.0 S6 — menu parity: deep links (ED-1400), logout, stored theme (RFC-0139)
export {
  parseMenuDeepLinkHash,
  buildMenuDeepLinkHash,
  setMenuDeepLinkHash,
  clearMenuDeepLinkHash,
  performMenuShoppingLogout,
  readStoredMenuThemeMode,
  storeMenuThemeMode,
  MENU_THEME_STORAGE_KEY,
} from './components/menu-shopping';
export type {
  MenuDeepLink,
  MenuDeepLinkOptions,
  MenuDeepLinkEnv,
  MenuShoppingLogoutOptions,
  MenuShoppingLogoutResult,
  MenuShoppingEntry,
  MenuShoppingFeatureResolver,
  MenuShoppingDeepLinkOptions,
} from './components/menu-shopping';

// RFC-0145: TelemetryGridShopping Component (Shopping Dashboard device grid)
export {
  createTelemetryGridShoppingComponent,
  exportGridCsv,
  exportGridXls,
  exportGridPdf,
} from './components/telemetry-grid-shopping';

export type {
  TelemetryGridShoppingParams,
  TelemetryGridShoppingInstance,
  TelemetryDevice as TelemetryGridShoppingDevice,
  TelemetryDomain as TelemetryGridShoppingDomain,
  TelemetryContext as TelemetryGridShoppingContext,
  ThemeMode as TelemetryGridShoppingThemeMode,
  SortMode as TelemetryGridShoppingSortMode,
  FilterState as TelemetryGridShoppingFilterState,
  TelemetryStats as TelemetryGridShoppingStats,
  CardAction as TelemetryGridShoppingCardAction,
} from './components/telemetry-grid-shopping';

// Shopping grid: profile-driven card entity + filter-modal logic (v-5.2.0 TELEMETRY parity)
export {
  resolveDeviceKind,
  findDeviceKindRule,
  isInstantDomain,
  resolveDomainIdealRange,
  isReadingMissing,
  summarizeReadings,
  formatDomainValue,
  formatGridTotal,
  buildGridCardEntity,
  ALARM_FILTER_MODES,
  normalizeAlarmFilterMode,
  profileFilterId,
  quickFilterTags,
  buildQuickFilterGroups,
  matchesValueRange,
  buildFilterStats,
  filterValueLabels,
  countVisibleDeviceAlarms,
} from './components/telemetry-grid-shopping';
export type {
  DomainDescriptorMap,
  GridCardEntity,
  GridCardEntityContext,
  AlarmFilterMode,
  QuickFilterGroup,
  QuickFilterTab,
  FilterStats,
  FilterStatsRow,
} from './components/telemetry-grid-shopping';

export {
  DOMAIN_CONFIG as TELEMETRY_GRID_SHOPPING_DOMAIN_CONFIG,
  CONTEXT_CONFIG as TELEMETRY_GRID_SHOPPING_CONTEXT_CONFIG,
  ONLINE_STATUSES,
  OFFLINE_STATUSES,
  WAITING_STATUSES,
  getDeviceStatusCategory,
} from './components/telemetry-grid-shopping';

// RFC-0148: TelemetryInfoShopping Component (Shopping Dashboard info panel)
// Shopping dashboard (v-5.4.0) — tree-driven data engine: GCDR device → item, classification
// through the RFC-0047 tree, summaries, STATE.itemsBase / gcdrDeviceNameMap, value enrichment.
export {
  gcdrDeviceToMeta,
  classifyGcdrDevices,
  toTelemetryDevice,
  summarizeDomainDevices,
  summarizeColumns,
  domainDevices,
  buildItemsBase,
  buildGcdrDeviceNameMap,
  resolveGcdrDeviceStatus,
  filterDashboardDevices,
  buildDeviceStatusOptions,
  DEVICE_STATUS_FILTER_VALUES,
  createTotalsValueResolver,
  createLatestReadingResolver,
  fetchDomainTotalsResolver,
  fetchLatestReadingResolver,
  applyResolvedValues,
  defaultMonthPeriod,
  // Card action routing by device profile (v-5.2.0 TELEMETRY card handlers)
  resolveCardAction,
  openShoppingDeviceAction,
  resolveCardTbId,
  friendlyCardActionError,
} from './components/shopping-dashboard';
export type {
  ShoppingCardAction,
  ShoppingCardActionTarget,
  ShoppingCardActionRoute,
  ShoppingCardDevice,
  ShoppingCardActionOpeners,
  ShoppingCardActionContext,
  ShoppingCardActionResult,
  GcdrDeviceStatus,
  DeviceStatusFilterValue,
  DashboardDeviceFilters,
  DeviceStatusOptions,
  GcdrDeviceRecord,
  ShoppingDeviceMeta,
  ClassifiedDevices,
  DomainDeviceSummary,
  DomainValueSource,
  ValuePeriod,
  ValueResolver,
  FetchDomainTotalsParams,
  FetchLatestReadingParams,
} from './components/shopping-dashboard';

export { createTelemetryInfoShoppingComponent } from './components/telemetry-info-shopping';

// v-5.2.0 TELEMETRY_INFO parity for the agnostic info panel (reference / parts breakdown,
// group drag payload) — S9 of docs/plans/v540-widget-migration-plan.md
export {
  resolveInfoBreakdown,
  computeInfoBreakdown,
  INFO_RESIDUAL_KEY,
  INFO_DEFAULT_TOLERANCE,
  INFO_GROUP_DRAG_MIME,
} from './components/telemetry-info-shopping';
export type {
  InfoBreakdown,
  InfoBreakdownColumn,
  InfoBreakdownEntry,
  InfoBreakdownResult,
  InfoGroupFilter,
  InfoColumnDevice,
  InfoGroupDragPayload,
  GenericColumn as TelemetryInfoGenericColumn,
  GenericColumnSummary as TelemetryInfoGenericColumnSummary,
  GenericColumnDevices as TelemetryInfoGenericColumnDevices,
} from './components/telemetry-info-shopping';

export type {
  TelemetryInfoShoppingParams,
  TelemetryInfoShoppingInstance,
  TelemetryDomain as TelemetryInfoShoppingDomain,
  ThemeMode as TelemetryInfoShoppingThemeMode,
  EnergySummary as TelemetryInfoEnergySummary,
  WaterSummary as TelemetryInfoWaterSummary,
  EnergyState as TelemetryInfoEnergyState,
  WaterState as TelemetryInfoWaterState,
  CategoryType as TelemetryInfoCategoryType,
  ChartColors as TelemetryInfoChartColors,
} from './components/telemetry-info-shopping';

export {
  DEFAULT_CHART_COLORS as TELEMETRY_INFO_DEFAULT_CHART_COLORS,
  ENERGY_CATEGORY_CONFIG as TELEMETRY_INFO_ENERGY_CATEGORY_CONFIG,
  WATER_CATEGORY_CONFIG as TELEMETRY_INFO_WATER_CATEGORY_CONFIG,
  formatEnergy as telemetryInfoFormatEnergy,
  formatWater as telemetryInfoFormatWater,
  formatPercentage as telemetryInfoFormatPercentage,
} from './components/telemetry-info-shopping';

// RFC-0152 Phase 3: Operational General List Component
export { createOperationalGeneralListComponent } from './components/operational-general-list';
export {
  OperationalGeneralListView,
  OperationalGeneralListController,
} from './components/operational-general-list';

export type {
  OperationalGeneralListParams,
  OperationalGeneralListInstance,
  ThemeMode as OperationalListThemeMode,
  OperationalGeneralListState,
  OperationalListEventType,
  OperationalListEventHandler,
  StatusConfig as OperationalStatusConfig,
  EquipmentType,
  EquipmentStatus,
  EquipmentCardData,
  EquipmentStats,
  EquipmentFilterState,
} from './components/operational-general-list';

export {
  STATUS_CONFIG as OPERATIONAL_STATUS_CONFIG,
  AVAILABILITY_THRESHOLDS as OPERATIONAL_AVAILABILITY_THRESHOLDS,
  getAvailabilityColorFromThresholds,
  getStatusColors as getOperationalStatusColors,
  getAvailabilityColor as getOperationalAvailabilityColor,
  calculateMTBF,
  calculateMTTR,
  calculateAvailability,
  DEFAULT_EQUIPMENT_STATS,
  DEFAULT_EQUIPMENT_FILTER_STATE,
} from './components/operational-general-list';

export {
  OPERATIONAL_GENERAL_LIST_STYLES,
  injectOperationalGeneralListStyles,
  removeOperationalGeneralListStyles,
} from './components/operational-general-list';

// RFC-0152: Operational Indicators Types (shared across all operational panels)
export type {
  OperationalIndicatorsAttributes,
  DashboardPeriod,
  DashboardKPIs,
  DowntimeEntry,
  TrendDataPoint,
  OperationalIndicatorsAccessEvent,
  OperationalContextChangeEvent,
  OperationalEquipmentReadyEvent,
  OperationalStore,
} from './types/operational';

export { DEFAULT_DASHBOARD_KPIS } from './types/operational';

// RFC-0152: Alarm Types (for Phase 4 - Alarms and Notifications Panel)
export type { AlarmSeverity, AlarmState, Alarm, AlarmStats, AlarmFilters } from './types/alarm';

export {
  SEVERITY_CONFIG as ALARM_SEVERITY_CONFIG,
  STATE_CONFIG as ALARM_STATE_CONFIG,
  DEFAULT_ALARM_STATS,
  DEFAULT_ALARM_FILTERS,
  getSeverityConfig as getAlarmSeverityConfig,
  getStateConfig as getAlarmStateConfig,
  isAlarmActive,
  formatAlarmRelativeTime,
} from './types/alarm';

// RFC-0152 Phase 4: Device Operational Card Component
export { createDeviceOperationalCardComponent } from './components/cards/device-operacional/v6.0.0';
export {
  DeviceOperationalCardView,
  DeviceOperationalCardController,
} from './components/cards/device-operacional/v6.0.0';

export type {
  DeviceOperationalCardParams,
  DeviceOperationalCardInstance,
  ThemeMode as DeviceOperationalCardThemeMode,
  DeviceOperationalCardState,
  DeviceOperationalCardFilterState,
  AlarmSortMode,
  AlarmAction,
  OnAlarmClickCallback,
  OnAlarmActionCallback,
  OnAlarmFilterChangeCallback,
  OnAlarmStatsUpdateCallback,
  DeviceOperationalCardEventType,
  DeviceOperationalCardEventHandler,
  AlarmSortOption,
  AlarmFilterTab,
} from './components/cards/device-operacional/v6.0.0';

export {
  ALARM_SORT_OPTIONS,
  SEVERITY_ORDER,
  DEFAULT_DEVICE_OPERATIONAL_CARD_FILTER_STATE,
  DEFAULT_ALARM_FILTER_TABS,
} from './components/cards/device-operacional/v6.0.0';

export {
  DEVICE_OPERATIONAL_CARD_STYLES,
  injectDeviceOperationalCardStyles,
  removeDeviceOperationalCardStyles,
} from './components/cards/device-operacional/v6.0.0';

// RFC-0152 Phase 3: Device Operational Card Grid Component
export { createDeviceOperationalCardGridComponent } from './components/device-operational-card-grid';
export {
  DeviceOperationalCardGridView,
  DeviceOperationalCardGridController,
} from './components/device-operational-card-grid';

export type {
  OperationalEquipment,
  EquipmentType as GridEquipmentType,
  EquipmentStatus as GridEquipmentStatus,
  DeviceOperationalCardGridParams,
  DeviceOperationalCardGridInstance,
  ThemeMode as DeviceOperationalCardGridThemeMode,
  SortMode as DeviceOperationalCardGridSortMode,
  DeviceOperationalCardGridState,
  DeviceOperationalCardGridFilterState,
  DeviceOperationalCardGridStats,
  EquipmentAction,
  OnEquipmentClickCallback,
  OnEquipmentActionCallback,
  OnGridFilterChangeCallback,
  OnGridStatsUpdateCallback,
  DeviceOperationalCardGridEventType,
  DeviceOperationalCardGridEventHandler,
  GridSortOption,
  GridFilterTab,
  CustomerOption as GridCustomerOption,
} from './components/device-operational-card-grid';

export {
  GRID_SORT_OPTIONS,
  DEFAULT_GRID_FILTER_STATE,
  DEFAULT_GRID_FILTER_TABS,
  STATUS_CONFIG as EQUIPMENT_STATUS_CONFIG,
  TYPE_CONFIG as EQUIPMENT_TYPE_CONFIG,
} from './components/device-operational-card-grid';

export {
  DEVICE_OPERATIONAL_CARD_GRID_STYLES,
  injectDeviceOperationalCardGridStyles,
  removeDeviceOperationalCardGridStyles,
} from './components/device-operational-card-grid';

// RFC-0152: Operational Header Devices Grid Component (Premium Header)
export { createOperationalHeaderDevicesGridComponent } from './components/operational-header-devices-grid';
export { OperationalHeaderDevicesGridView } from './components/operational-header-devices-grid';

export type {
  OperationalHeaderDevicesGridParams,
  OperationalHeaderDevicesGridInstance,
  OperationalHeaderStats,
  OperationalHeaderThemeMode,
  OperationalHeaderLabels,
  CustomerOption,
} from './components/operational-header-devices-grid';

export {
  OPERATIONAL_HEADER_DEVICES_GRID_STYLES,
  injectOperationalHeaderDevicesGridStyles,
  removeOperationalHeaderDevicesGridStyles,
} from './components/operational-header-devices-grid';
// RFC-0152 Phase 4: Alarms Notifications Panel Component
export { createAlarmsNotificationsPanelComponent } from './components/AlarmsNotificationsPanel';
export {
  AlarmsNotificationsPanelView,
  AlarmsNotificationsPanelController,
} from './components/AlarmsNotificationsPanel';
export { renderAlarmCard, createAlarmCardElement } from './components/AlarmsNotificationsPanel';
export {
  renderKPICards,
  renderTrendChart,
  renderStateDonutChart,
  renderSeverityBarChart,
} from './components/AlarmsNotificationsPanel';

export type {
  AlarmsNotificationsPanelParams,
  AlarmsNotificationsPanelInstance,
  AlarmsTab,
  AlarmsNotificationsPanelState,
  AlarmsEventType,
  AlarmsEventHandler,
  AlarmCardParams,
  TrendChartOptions,
  DonutChartOptions,
  BarChartOptions,
} from './components/AlarmsNotificationsPanel';

export {
  ALARMS_NOTIFICATIONS_PANEL_STYLES,
  injectAlarmsNotificationsPanelStyles,
  removeAlarmsNotificationsPanelStyles,
} from './components/AlarmsNotificationsPanel';

// RFC-0152 Phase 4: Alarm Details Modal (tabs: Resumo, Timeline, Dispositivos, Gráfico, Relatório, Anotações)
export { openAlarmDetailsModal } from './components/AlarmsNotificationsPanel/AlarmDetailsModal';

// RFC-0152 Phase 4: Alarm Annotations store helpers
export {
  getActiveAnnotationCount,
  getAlarmAnnotations,
  upsertAlarmAnnotation,
  archiveAlarmAnnotation,
} from './components/AlarmsNotificationsPanel/AlarmAnnotations';
export type { AlarmAnnotation } from './components/AlarmsNotificationsPanel/AlarmAnnotations';

// RFC-0152 Phase 4: Annotation Tooltip (hover preview on alarm card badge)
export { AnnotationTooltip } from './utils/tooltips/AnnotationTooltip';

// RFC-0152 Phase 5: Operational Dashboard Component
export { createOperationalDashboardComponent } from './components/operational-dashboard';

export type {
  OperationalDashboardParams,
  OperationalDashboardInstance,
  DashboardKPIs as OperationalDashboardKPIs,
  TrendDataPoint as OperationalTrendDataPoint,
  DowntimeEntry as OperationalDowntimeEntry,
  DashboardPeriod as OperationalDashboardPeriod,
  DashboardThemeMode as OperationalDashboardThemeMode,
} from './components/operational-dashboard';

export {
  DEFAULT_DASHBOARD_KPIS as OPERATIONAL_DASHBOARD_DEFAULT_KPIS,
  PERIOD_OPTIONS as OPERATIONAL_DASHBOARD_PERIOD_OPTIONS,
} from './components/operational-dashboard';

export {
  calculateMTBF as calculateDashboardMTBF,
  calculateMTTR as calculateDashboardMTTR,
  calculateAvailability as calculateDashboardAvailability,
  calculateFleetKPIs,
  formatHours,
  formatPercentage as formatDashboardPercentage,
  formatTrend,
  getTrendIcon,
  getTrendClass,
  getPeriodDateRange,
  generateMockTrendData,
  generateMockDowntimeList,
  generateMockKPIs,
} from './components/operational-dashboard';

export {
  renderLineChart,
  renderDualLineChart,
  renderStatusDonutChart,
  renderDowntimeList as renderDashboardDowntimeList,
} from './components/operational-dashboard';

export {
  OPERATIONAL_DASHBOARD_STYLES,
  injectOperationalDashboardStyles,
  removeOperationalDashboardStyles,
} from './components/operational-dashboard';

// RFC-0158: BAS Dashboard Component (Building Automation System)
export { createBASDashboard } from './components/bas-dashboard';
export { BASDashboardView, BASDashboardController } from './components/bas-dashboard';

export type {
  BASDashboardParams,
  BASDashboardInstance,
  BASDashboardData,
  BASDashboardThemeMode,
  BASDashboardSettings,
  WaterDevice as BASWaterDevice,
  HVACDevice as BASHVACDevice,
  MotorDevice as BASMotorDevice,
  WaterDeviceType as BASWaterDeviceType,
  WaterDeviceStatus as BASWaterDeviceStatus,
  HVACDeviceStatus as BASHVACDeviceStatus,
  MotorDeviceStatus as BASMotorDeviceStatus,
  MotorDeviceType as BASMotorDeviceType,
  BASDashboardState,
  BASEventType,
} from './components/bas-dashboard';

export {
  DEFAULT_BAS_SETTINGS,
  BAS_DASHBOARD_CSS_PREFIX,
  BAS_DASHBOARD_STYLES,
  injectBASDashboardStyles,
  removeBASDashboardStyles,
} from './components/bas-dashboard';

// RFC-0158: Fancoil Remote Control Component
export { createFancoilRemote, FancoilRemoteController, FancoilRemoteView } from './components/fancoil-remote';

export type {
  FancoilStatus,
  FancoilMode,
  FancoilThemeMode,
  FancoilRemoteSettings,
  FancoilState,
  FancoilRemoteParams,
  FancoilRemoteInstance,
} from './components/fancoil-remote';

export {
  FANCOIL_IMAGES,
  DEFAULT_FANCOIL_SETTINGS,
  DEFAULT_FANCOIL_STATE,
  FANCOIL_REMOTE_CSS_PREFIX,
  injectFancoilRemoteStyles,
  getImageByConsumption,
} from './components/fancoil-remote';

// RFC-0158: Solenoid Control Component
export {
  createSolenoidControl,
  SolenoidControlController,
  SolenoidControlView,
} from './components/solenoid-control';

export type {
  SolenoidStatus,
  SolenoidThemeMode,
  SolenoidControlSettings,
  SolenoidState,
  SolenoidControlParams,
  SolenoidControlInstance,
} from './components/solenoid-control';

export {
  SOLENOID_IMAGES,
  DEFAULT_SOLENOID_SETTINGS,
  DEFAULT_SOLENOID_STATE,
  SOLENOID_CONTROL_CSS_PREFIX,
  injectSolenoidControlStyles,
} from './components/solenoid-control';

// RFC-0172: Switch Control Component (On/Off Interruptor)
export { createSwitchControl, SwitchControlController, SwitchControlView } from './components/switch-control';

export type {
  SwitchStatus,
  SwitchThemeMode,
  SwitchControlSettings,
  SwitchState,
  SwitchControlParams,
  SwitchControlInstance,
} from './components/switch-control';

export {
  DEFAULT_SWITCH_SETTINGS,
  DEFAULT_SWITCH_STATE,
  SWITCH_CONTROL_CSS_PREFIX,
  injectSwitchControlStyles,
} from './components/switch-control';

// RFC-0158: Action Button Component
export { createActionButton, ActionButtonController, ActionButtonView } from './components/buttons/action-button';

export type {
  ActionButtonThemeMode,
  ActionButtonVariant,
  ActionButtonSize,
  ActionButtonSettings,
  ActionButtonParams,
  ActionButtonInstance,
} from './components/buttons/action-button';

export {
  DEFAULT_ACTION_BUTTON_SETTINGS,
  ACTION_BUTTON_CSS_PREFIX,
  injectActionButtonStyles,
} from './components/buttons/action-button';

// Buttons factory — export buttons PDF/CSV/XLS (padrão MAN4) com temas
// light/dark, estado locked (cadeado) e tooltip via InfoTooltip.
export {
  createExportButton,
  createPdfButton,
  createCsvButton,
  createXlsButton,
  EXPORT_BUTTON_CSS_PREFIX,
  injectExportButtonStyles,
  EXPORT_BUTTON_KIND_DEFAULTS,
  EXPORT_BUTTON_CUSTOM_COLORS,
} from './components/buttons';
export type {
  ExportButtonKind,
  ExportButtonThemeMode,
  ExportButtonColors,
  ExportButtonTooltip,
  ExportButtonSettings,
  ExportButtonParams,
  ExportButtonInstance,
} from './components/buttons';

// Granularity Selector — tabs 1h / 1d extraídas do EnergyModal (RFC-0097):
// pill container com fundo sutil, botão ativo na cor primária (respeita
// --myio-energy-primary / --myio-brand-700), temas light/dark e tooltip
// premium opcional via InfoTooltip. Usado pelo EnergyModalView.
export {
  createGranularitySelector,
  GRANULARITY_SELECTOR_CSS_PREFIX,
  injectGranularitySelectorStyles,
  DEFAULT_GRANULARITY_OPTIONS,
} from './components/granularity-selector';
export type {
  Granularity,
  GranularitySelectorThemeMode,
  GranularitySelectorOption,
  GranularitySelectorTooltip,
  GranularitySelectorSettings,
  GranularitySelectorParams,
  GranularitySelectorInstance,
} from './components/granularity-selector';

// Graphs — ParticipationChart (SVG puro, sem Chart.js): pizza/barras com
// participação por item, legenda selecionável, tooltip InfoTooltip, temas
// light/dark, export PNG/PDF e expand fullscreen. Usado no AllReportModal.
export {
  createParticipationChart,
  PARTICIPATION_CHART_CSS_PREFIX,
  injectParticipationChartStyles,
  MYIO_CHART_PALETTE,
  MYIO_CHART_PALETTE_DARK,
  DEFAULT_PARTICIPATION_CHART_SETTINGS,
} from './components/graphs';
export type {
  ParticipationChartType,
  ParticipationChartThemeMode,
  ParticipationChartLegendPosition,
  ParticipationChartPaletteMode,
  ParticipationChartItem,
  ParticipationChartThemeColors,
  ParticipationChartLegendSettings,
  ParticipationChartExportSettings,
  ParticipationChartSettings,
  ParticipationChartParams,
  ParticipationChartInstance,
} from './components/graphs';

// Real-time clock component (footer premium)
export { createRealTimeClock } from './components/clock';
export type {
  RealTimeClockOptions,
  RealTimeClockInstance,
  RealTimeClockThemeMode,
} from './components/clock';

// Premium modal footer — Customer · relógio · versão | Powered by MYIO | PDF/CSV/XLSX
export { createModalFooter } from './components/premium-modals/footer-modal';
export {
  createPremiumModalChrome,
  applyDashboardPalette,
  MYIO_ACCENT,
  type PremiumModalChromeOptions,
  type PremiumModalChromeInstance,
} from './components/premium-modals/internal/PremiumModalChrome';
export type {
  ModalFooterParams,
  ModalFooterExportConfig,
  ModalFooterInstance,
} from './components/premium-modals/footer-modal';

// Scheduling Shared Module
export {
  DEFAULT_DAYS_WEEK,
  DAY_LABELS,
  DAY_LABELS_FULL,
  SCHED_CSS_PREFIX,
  injectSchedulingSharedStyles,
  removeSchedulingSharedStyles,
  // View helpers
  escapeHtml as schedEscapeHtml,
  createDaysGrid,
  createTimeInput as schedCreateTimeInput,
  createNumberInput as schedCreateNumberInput,
  createDateInput as schedCreateDateInput,
  createScheduleCard,
  createGroupScheduleCard,
  showConfirmModal as schedShowConfirmModal,
  showNotificationModal as schedShowNotificationModal,
  createErrorSpan,
  createToggleSwitch,
  createButtonBar,
  createSelect as schedCreateSelect,
  // Validation
  timeToMinutes,
  isValidTimeFormat,
  isEndAfterStart,
  doSchedulesOverlap,
  hasSelectedDays,
  isInRange,
} from './components/scheduling-shared';

export type {
  SchedulingThemeMode,
  DaysWeek,
  ScheduleEntryBase,
  SchedulingBaseSettings,
  NotifyFn as SchedulingNotifyFn,
  ConfirmFn as SchedulingConfirmFn,
} from './components/scheduling-shared';

// Schedule On/Off Component
export {
  createScheduleOnOff,
  ScheduleOnOffController,
  ScheduleOnOffView,
} from './components/schedule-on-off';

export type {
  OnOffScheduleEntry,
  OnOffGroupScheduleEntry,
  ScheduleOnOffSettings,
  ScheduleOnOffState,
  ScheduleOnOffParams,
  ScheduleOnOffInstance,
} from './components/schedule-on-off';

export {
  DEFAULT_ON_OFF_SCHEDULE,
  DEFAULT_ON_OFF_STATE,
  DEFAULT_ON_OFF_SETTINGS,
  SCHEDULE_ON_OFF_CSS_PREFIX,
  injectScheduleOnOffStyles,
} from './components/schedule-on-off';

// Schedule IR Component
export { createScheduleIR, ScheduleIRController, ScheduleIRView } from './components/schedule-ir';

export type {
  IRCommand,
  IRScheduleEntry,
  IRGroupScheduleEntry,
  ScheduleIRSettings,
  ScheduleIRState,
  ScheduleIRParams,
  ScheduleIRInstance,
} from './components/schedule-ir';

export {
  DEFAULT_IR_SCHEDULE,
  DEFAULT_IR_STATE,
  DEFAULT_IR_SETTINGS,
  SCHEDULE_IR_CSS_PREFIX,
  injectScheduleIRStyles,
} from './components/schedule-ir';

// Schedule Setpoint Component
export {
  createScheduleSetpoint,
  ScheduleSetpointController,
  ScheduleSetpointView,
} from './components/schedule-setpoint';

export type {
  SetpointScheduleEntry,
  ScheduleSetpointSettings,
  ScheduleSetpointDevices,
  ScheduleSetpointState,
  ScheduleSetpointParams,
  ScheduleSetpointInstance,
} from './components/schedule-setpoint';

export {
  DEFAULT_SETPOINT_SCHEDULE,
  DEFAULT_SETPOINT_STATE,
  DEFAULT_SETPOINT_SETTINGS,
  SCHEDULE_SETPOINT_CSS_PREFIX,
  injectScheduleSetpointStyles,
} from './components/schedule-setpoint';

// DeviceGridV6 — Simplified device grid for BAS dashboard panels
export { createDeviceGridV6 } from './components/device-grid-v6';
export { DeviceGridV6View, DeviceGridV6Controller } from './components/device-grid-v6';
export { injectDeviceGridV6Styles, getDeviceGridV6StatusCategory } from './components/device-grid-v6';

export type {
  DeviceGridV6Item,
  DeviceGridV6CustomStyle,
  DeviceGridV6SortMode,
  DeviceGridV6Stats,
  DeviceGridV6Params,
  DeviceGridV6Instance,
} from './components/device-grid-v6';

// Schedule Holiday Component
export {
  createScheduleHoliday,
  ScheduleHolidayController,
  ScheduleHolidayView,
} from './components/schedule-holiday';

export type {
  HolidayEntry,
  ScheduleHolidaySettings,
  ScheduleHolidayState,
  ScheduleHolidayParams,
  ScheduleHolidayInstance,
} from './components/schedule-holiday';

export {
  DEFAULT_HOLIDAY_STATE,
  DEFAULT_HOLIDAY_SETTINGS,
  SCHEDULE_HOLIDAY_CSS_PREFIX,
  injectScheduleHolidayStyles,
} from './components/schedule-holiday';

// RFC-0167: On/Off Device Modal (Solenoids, Switches, Relays, Pumps)
export {
  createOnOffDeviceModal,
  openOnOffDeviceModal,
  OnOffDeviceModalController,
  OnOffDeviceModalView,
} from './components/premium-modals/on-off-device';

export type {
  OnOffDeviceType,
  OnOffDeviceThemeMode,
  OnOffModalView,
  OnOffDeviceData,
  DeviceTypeConfig,
  OnOffScheduleEntry as OnOffDeviceScheduleEntry,
  UsageDataPoint,
  OnOffDeviceModalParams,
  OnOffDeviceModalInstance,
  OnOffDeviceModalState,
} from './components/premium-modals/on-off-device';

export {
  ON_OFF_DEVICE_PROFILES,
  DEVICE_CONFIG as ON_OFF_DEVICE_CONFIG,
  DEFAULT_DEVICE_CONFIG as ON_OFF_DEFAULT_DEVICE_CONFIG,
  isOnOffDeviceProfile,
  getDeviceConfig as getOnOffDeviceConfig,
  getDeviceType as getOnOffDeviceType,
  getModalTitle as getOnOffModalTitle,
  DEFAULT_MODAL_STATE as ON_OFF_DEFAULT_MODAL_STATE,
  ON_OFF_MODAL_CSS_PREFIX,
  injectOnOffDeviceModalStyles,
  // Freshness rule (RFC-0167) — 12h status/connection telemetry window
  STATUS_FRESHNESS_MAX_HOURS,
  STATUS_FRESHNESS_MAX_MS,
  evaluateDeviceStatus,
  normalizeOnOff as normalizeOnOffStatus,
  formatStatusTimestamp,
} from './components/premium-modals/on-off-device';
export type { DeviceStatusInput, DeviceStatusResult } from './components/premium-modals/on-off-device';

// RFC-0167: On/Off Timeline Chart (for On/Off Device Modal)
export {
  createOnOffTimelineChart,
  renderOnOffTimelineChart,
  initOnOffTimelineTooltips,
  generateMockOnOffTimelineData,
  ONOFF_TIMELINE_CSS_PREFIX,
  injectOnOffTimelineStyles,
} from './components/on-off-timeline-chart';

export type {
  OnOffActivationPoint,
  OnOffTimelineSegment,
  OnOffTimelineData,
  OnOffTimelineChartConfig,
  OnOffTimelineChartInstance,
  OnOffTimelineChartParams,
} from './components/on-off-timeline-chart';

// RFC-0168: Ambiente Detail Modal
export {
  createAmbienteDetailModal,
  openAmbienteDetailModal,
  AMBIENTE_MODAL_CSS_PREFIX,
  injectAmbienteModalStyles,
} from './components/ambiente-detail-modal';

export type {
  AmbienteData as AmbienteDetailData,
  AmbienteDetailModalConfig,
  AmbienteDetailModalInstance,
  AmbienteEnergyDevice,
  AmbienteRemoteDevice,
  AmbienteHierarchyNode,
  AmbienteChildDevice,
} from './components/ambiente-detail-modal';

// RFC-0170: Ambiente Group Modal (aggregated sub-ambientes view)
export {
  createAmbienteGroupModal,
  openAmbienteGroupModal,
  buildAmbienteGroupData,
  calculateGroupMetrics,
  AMBIENTE_GROUP_CSS_PREFIX,
  injectAmbienteGroupModalStyles,
} from './components/ambiente-group-modal';

export type {
  AmbienteGroupData,
  AmbienteGroupModalConfig,
  AmbienteGroupModalInstance,
  SubAmbienteItem,
  AggregatedGroupMetrics,
} from './components/ambiente-group-modal';

// RFC-0173: Premium Sidebar Menu Component
export {
  createSidebarMenu,
  SidebarMenuController,
  SidebarMenuView,
  SIDEBAR_MENU_CSS_PREFIX,
  injectSidebarMenuStyles,
  SIDEBAR_ICONS,
  getIcon as getSidebarIcon,
  DEFAULT_SIDEBAR_CONFIG,
} from './components/sidebar-menu';

export type {
  SidebarThemeMode,
  SidebarState,
  SidebarMenuItem,
  SidebarMenuSection,
  SidebarHeaderConfig,
  SidebarFooterConfig,
  SidebarMenuConfig,
  SidebarMenuInstance,
} from './components/sidebar-menu';

// RFC-0174: Integrations Modal (iFrame tabs for external integrations)
export { openIntegrationsModal } from './components/premium-modals/integrations';
export type {
  IntegrationsModalOptions,
  IntegrationsModalInstance,
  IntegrationsThemeMode,
  IntegrationTab,
  IntegrationTabId,
} from './components/premium-modals/integrations';
export { DEFAULT_INTEGRATION_TABS } from './components/premium-modals/integrations';

// Shopping alarms view (v-5.4.0) — the v-5.2.0 ALARM widget as a component: data layer
// (fetch, source enrichment, device filter, stats, batch actions) around the alarms panel.
export { createShoppingAlarmsView, enrichAlarmSources, buildAlarmStats } from './components/shopping-alarms';
export type {
  ShoppingAlarmsViewParams,
  ShoppingAlarmsViewInstance,
  ShoppingAlarmsService,
  ShoppingAlarmsPanel,
  ShoppingAlarmsThemeMode,
  ShoppingAlarmsBatchAction,
  ShoppingAlarmsLogger,
  AlarmSourceNameLookup,
  AlarmApiSummary,
} from './components/shopping-alarms';

// RFC-0233: per-user feature visibility (`restrict_view`, USER SERVER_SCOPE) — fail-open resolver.
export { isFeatureVisible, parseRestrictView, fetchUserFeatureVisibility } from './utils/featureVisibility';
export type { FeatureVisibilityTree, FetchUserFeatureVisibilityParams } from './utils/featureVisibility';

// RFC-0175: Alarm Service (Alarms Backend integration — MTBF, MTTR, Availability)
export { AlarmService } from './services/alarm';
// RFC-0183: AlarmServiceOrchestrator — device-keyed alarm maps + offline rule + new/closed diff
// (ported from the Shopping v-5.2.0 MAIN_VIEW widget; used by the v-5.4.0 controller).
export {
  createAlarmServiceOrchestrator,
  isOfflineAlarm,
  selectVisibleAlarms,
  countVisibleAlarms,
  filterAlarmsToDevices,
  diffAlarms,
} from './services/alarm';
export type {
  RawCustomerAlarm,
  AlarmServiceOrchestratorOptions,
  AlarmServiceOrchestratorInstance,
  AlarmDiff,
} from './services/alarm';
export type {
  AvailabilityResponse,
  AvailabilitySummary,
  AvailabilityFleet,
  DeviceAvailability,
  AvailabilityParams,
  AvailabilityStatus,
  AlarmApiResponse,
  AlarmListApiResponse,
  AlarmStatsApiResponse,
  AlarmTrendApiPoint,
  TopOffenderApiItem,
  DeviceAlarmStatApiItem,
  AlarmListParams,
} from './services/alarm';

// RFC-0176: GCDR Sync Modal
export { openGCDRSyncModal } from './components/premium-modals/gcdr-sync';
export type {
  GCDRSyncModalParams,
  GCDRSyncPlan,
  SyncAction,
  SyncActionType,
  SyncOutcome,
  GCDRSyncResult,
  CreateCustomerDto,
  CreateAssetDto,
  CreateDeviceDto,
  TBCustomer as GCDRTBCustomer,
  TBAsset as GCDRTBAsset,
  TBDevice as GCDRTBDevice,
  TBServerScopeAttrs as GCDRTBServerScopeAttrs,
  GCDREntity,
  ProgressCallback as GCDRProgressCallback,
  GCDRBundleAsset,
  GCDRBundleDevice,
  GCDRBundleRule,
  GCDRCustomerBundle,
} from './components/premium-modals/gcdr-sync';

// RFC-0179: GCDR Alarm Bundle Map Modal
export { openAlarmBundleMapModal, fetchGCDRBundle } from './components/premium-modals/alarm-bundle-map';
export type { AlarmBundleMapParams } from './components/premium-modals/alarm-bundle-map';

// RFC-0180: PresetupGateway — single-gateway device pre-setup + Ingestion API + Provisioning API
export { createPresetupGateway } from './components/PresetupGateway';
export type {
  PresetupGatewayOptions,
  PresetupGatewayInstance,
  PresetupDevice,
  GatewayInfo,
  DeviceType,
  DeviceMultipliers,
  SyncResult,
} from './components/PresetupGateway/types';
export { DEVICE_TYPES } from './components/PresetupGateway/types';
export type { PdfLayout } from './components/PresetupGateway/utils/pdf';

// Exclusão de Grupos de Cálculo tab (SettingsModal 4th tab — energy domain)
export { ExclusionGroupsTab } from './components/premium-modals/settings/exclusion-groups/ExclusionGroupsTab';
export type {
  ExclusionGroupsTabConfig,
  ExcludeGroupsTotals,
} from './components/premium-modals/settings/exclusion-groups/ExclusionGroupsTab';

// Perfil de Dispositivo tab (SettingsModal — read-only TB entity + SERVER_SCOPE dump, all domains)
export { DeviceProfileTab } from './components/premium-modals/settings/device-profile/DeviceProfileTab';
export type { DeviceProfileTabConfig } from './components/premium-modals/settings/device-profile/DeviceProfileTab';

// RFC-0198: FreshDesk API — reusable service client
// Generic types (FreshDeskTicket, TicketTypeId, TicketMotivo) live in the service layer
export type {
  FreshDeskTicket,
  FreshDeskConversation,
  TicketTypeId,
  TicketMotivo,
} from './services/freshdesk/types';
// Named function exports (also available as FreshdeskClient namespace below)
export {
  fetchOpenTickets,
  fetchTicketsForDevice,
  fetchTicketDetail as fetchFreshdeskTicketDetail,
  createTicket as createFreshdeskTicket,
  addTicketNote as addFreshdeskTicketNote,
  updateTicket as updateFreshdeskTicket,
  reopenTicket as reopenFreshdeskTicket,
  deleteTicket as deleteFreshdeskTicket,
} from './services/freshdesk/FreshdeskClient';
// Namespace export for consumers that prefer FreshdeskClient.createTicket(…) style
export * as FreshdeskClient from './services/freshdesk/FreshdeskClient';

// RFC-0198: FreshDesk / Tickets — dashboard integration
export { createTicketsTab } from './components/premium-modals/settings/tickets/TicketsTab';
export { NewTicketWizard, createNewTicketWizard } from './components/premium-modals/tickets/NewTicketWizard';
export type {
  NewTicketWizardConfig,
  WizardDevice,
} from './components/premium-modals/tickets/NewTicketWizard';
export { createTicketDetailModal } from './components/premium-modals/tickets/TicketDetailModal';
export type {
  TicketDetailModalConfig,
  TicketDetailModalHandle,
} from './components/premium-modals/tickets/TicketDetailModal';
export type {
  TicketsTabConfig,
  TicketServiceOrchestratorShape,
  FreshdeskTicketSummary,
} from './components/premium-modals/settings/tickets/types';
export { buildTicketServiceOrchestrator } from './components/premium-modals/settings/tickets/TicketServiceOrchestrator';
export {
  writeFreshdeskTicketsToTB,
  readFreshdeskTicketsFromTB,
  appendFreshdeskTicketToTB,
  clearFreshdeskTicketsOnTB,
  writeFreshdeskSyncedAtToTB,
  toSummary as toFreshdeskTicketSummary,
} from './components/premium-modals/settings/tickets/TbTicketSync';

// RFC-0203 M2 — AnnotationServiceOrchestrator (cross-domain annotations)
export { buildAnnotationServiceOrchestrator } from './services/annotations/AnnotationServiceOrchestrator';
export { CustomerDeviceService } from './services/annotations/CustomerDeviceService';
export { parseLogAnnotations } from './services/annotations/parseLogAnnotations';
export type {
  AnnotatedDevice,
  AnnotationDeviceDomain,
  AnnotationFilter,
  AnnotationGroup,
  AnnotationGroupBy,
  AnnotationServiceOrchestratorShape,
  BuildAnnotationServiceOrchestratorParams,
} from './services/annotations/types';

// RFC-0203 M4 — HeaderAnnotationsPanel (3 tabs, static render)
export {
  HeaderAnnotationsPanel,
  getHeaderAnnotationsPanel,
  injectStylesOnce as injectHeaderAnnotationsStyles,
} from './components/header-annotations-panel/HeaderAnnotationsPanel';
export type { HeaderAnnotationsPanelOptions } from './components/header-annotations-panel/HeaderAnnotationsPanel';
export {
  renderAnnotationItemCard,
  escapeHtml as escapeAnnotationHtml,
  truncate as truncateAnnotationText,
  formatRelative as formatAnnotationRelativeTime,
  isOverdue as isAnnotationOverdue,
} from './components/header-annotations-panel/AnnotationItemCard';
export {
  nfdNormalize as nfdNormalizeAnnotationSearch,
  highlightMatches as highlightAnnotationMatches,
  sortGroups as sortAnnotationGroups,
  createDefaultFilter as createDefaultAnnotationFilter,
  SORT_OPTIONS as ANNOTATION_SORT_OPTIONS,
  DEFAULT_SORT as DEFAULT_ANNOTATION_SORT,
} from './components/header-annotations-panel/searchSortFilter';
export type { AnnotationSortKey } from './services/annotations/types';
// RFC-0203 M6 — VirtualList helper (used by HeaderAnnotationsPanel when items > 100)
export {
  VirtualList,
  shouldVirtualize as shouldVirtualizeAnnotationList,
  VIRTUAL_SCROLL_THRESHOLD as ANNOTATION_VIRTUAL_THRESHOLD,
} from './components/header-annotations-panel/VirtualList';
export type { VirtualRow, VirtualListOptions } from './components/header-annotations-panel/VirtualList';
// RFC-0203 M7 — Export helpers (PDF + CSV) and the export modal
export {
  exportAnnotationsCsv,
  buildAnnotationsCsv,
  buildExportFilename as buildAnnotationsExportFilename,
  csvEscape as csvEscapeAnnotation,
  downloadTextFile as downloadAnnotationsTextFile,
  CSV_COLUMNS as ANNOTATION_CSV_COLUMNS,
} from './components/header-annotations-panel/ExportCSV';
export type { CsvColumn as AnnotationCsvColumn } from './components/header-annotations-panel/ExportCSV';
export { exportAnnotationsPdf } from './components/header-annotations-panel/ExportPDF';
export type {
  PdfLevel as AnnotationPdfLevel,
  ExportPdfOptions as AnnotationExportPdfOptions,
} from './components/header-annotations-panel/ExportPDF';
export {
  openExportModal as openAnnotationsExportModal,
  closeExportModal as closeAnnotationsExportModal,
} from './components/header-annotations-panel/ExportModal';
export type { OpenExportModalOptions as OpenAnnotationsExportModalOptions } from './components/header-annotations-panel/ExportModal';

// RFC-0230 — Device Product Code (factory serial + canonical name)
export {
  encodeDeviceProductCode,
  decodeDeviceProductCode,
  formatDeviceProductCode,
  deviceProductCodeToName,
  deviceNameToDeviceProductCode,
  validateDeviceProductCode,
  validateDeviceProductName,
  getDeviceProductTypeIcon,
  getDeviceProductTypeInfo,
  listDeviceProductTypes,
} from './utils/devices/device-product-code';
export type {
  DeviceProductCode,
  DeviceProductCodeFields,
  DeviceProductCodeValidationResult,
  DeviceProductTypeInfo,
} from './utils/devices/device-product-code';

// RFC-0231 — Central Status Card (shared vanilla card for the orchestrator-devices
// cockpit and the customer centrals list — derived connectivity + Monitoramento/Status
// sliders, grouped into Operação/Cadastro blocks). Auth/audit are host-provided callbacks.
export { createCentralStatusCard } from './components/cards/central-status/v1.0.0';
export type {
  CreateCentralStatusCardParams,
  CentralStatusCardHandle,
  CentralStatusCardVariant,
  CentralConnectivity,
  CentralEntityStatus,
  CentralProbeVerdict,
  CentralDeviceCounts,
  CentralDivergence,
  CentralStatusCardLabels,
  CentralCardActionEvent,
  CentralSelectChangeEvent,
  CentralAnnotationType,
  CentralAnnotationBadgeClickEvent,
} from './components/cards/central-status/v1.0.0';

// RFC-0231 (follow-up) — connectivity timeline modal, ported from the old
// DivCard-based central card's 📈 feature. Reads orchestrator_devices_status_history
// via a GCDR admin endpoint the host wires (baseUrl+path or a full onFetchTimeline
// override) — same "auth is host-provided" principle as the card's own callbacks.
export { openCentralTimelineModal } from './components/cards/central-status/v1.0.0';
export type {
  OpenCentralTimelineModalParams,
  CentralTimelineStatus,
  CentralTimelineTransition,
  CentralTimelineSegment,
  CentralTimelineResponse,
  CreateCentralStatusCardTimelineConfig,
} from './components/cards/central-status/v1.0.0';

// RFC-0231 — pure, DOM-independent grace-window derivation so cockpit/worker/frontend/card
// all agree. Recommended to ship FIRST and let the cockpit effStatus adopt it.
export { deriveCentralConnectivity } from './utils/central/deriveConnectivity';
export type {
  CentralConnectivityEvidence,
  DeriveConnectivityOptions,
} from './utils/central/deriveConnectivity';

// RFC-0242: MYIO Bot SDK — client (protocol) and floating widget (UI). The UMD core
// does NOT bundle the widget (see src/umd-core.ts); use MyIOLibrary.loadBotWidget() there.
export { createMyIOBotClient, MyIOBotError, isMyIOBotError, MYIO_BOT_PROTOCOL_VERSION, MYIO_BOT_ACCESS_CODES, MYIO_BOT_THINGSBOARD_AUTH_SUPPORTED } from './components/myio-bot';
export { createMyIOBotWidget, openMyIOBotPanel, loadBotWidget } from './components/myio-bot/widget';
export type {
  MyIOBotClient,
  MyIOBotClientOptions,
  MyIOBotAuth,
  MyIOBotWidgetOptions,
  MyIOBotWidgetHandle,
  MyIOBotTurn,
  MyIOBotStreamEvent,
  MyIOBotPendingAction,
  MyIOBotConversation,
  MyIOBotMessage,
  MyIOBotStatus,
  MyIOBotContext,
  MyIOBotAccess,
  MyIOBotVisibility,
  MyIOBotInsets,
  MyIOBotTheme,
} from './components/myio-bot';
export type { LoadBotWidgetOptions } from './components/myio-bot/widget';

// RFC-0246: relatório On/Off por device (tempo ligado/desligado, acionamentos, eventos)
export { openDashboardPopupReportOnOff, buildOnOffSegments, summarizeOnOff, dailyOnOff } from './components/premium-modals/report-device-on-off';
export type { DeviceOnOffReportParams, OnOffReportData, OnOffSegment, OnOffSummary, OnOffDayRow } from './components/premium-modals/report-device-on-off';

// RFC-0246: Automation panel — aba "Automação" (cards de liga/desliga de fancoil)
export {
  createAutomationPanel,
  fetchAutomationAvailability,
  postAutomationCommandAudit,
  createThingsboardAutomationSource,
  sendCentralOnOff as sendAutomationCentralOnOff,
  parseAutomationDeviceName,
  buildAutomationUnits,
  summarizeAutomationUnits,
} from './components/automation-panel';
export type {
  AutomationAction,
  AutomationAvailability,
  AutomationCommandAudit,
  AutomationDataSource,
  AutomationGcdrOptions,
  AutomationPanelController,
  AutomationPanelParams,
  AutomationRawDevice,
  AutomationTbOptions,
  AutomationUnit,
} from './components/automation-panel';

// RFC-0245: Customer 3D — planta 3D do cliente (view + modal; three.js carregado sob demanda)
export {
  createCustomer3DView,
  openCustomer3DModal,
  fetchCustomer3DAvailability,
  buildCustomer3DModel,
  normalizeCustomer3DLayout,
  aggregateStatus as aggregateCustomer3DUnitStatus,
  parseAssetCode as parseCustomer3DAssetCode,
  parsePlanCode as parseCustomer3DPlanCode,
  CUSTOMER3D_STATUS_COLOR,
  CUSTOMER3D_CATEGORY_COLOR,
  CUSTOMER3D_DEFAULT_THREE_URL,
} from './components/customer-3d';
export type {
  Customer3DAvailability,
  Customer3DColorBy,
  Customer3DGcdrOptions,
  Customer3DLocale,
  Customer3DModalController,
  Customer3DModalOptions,
  Customer3DTheme,
  Customer3DViewController,
  Customer3DViewOptions,
  Customer3DCategory,
  Customer3DDeviceView,
  Customer3DGcdrAsset,
  Customer3DGcdrDevice,
  Customer3DLayout,
  Customer3DLayoutFloor,
  Customer3DLayoutUnit,
  Customer3DModel,
  Customer3DOffPlanAsset,
  Customer3DUnitView,
  UnitStatus as Customer3DUnitStatus,
} from './components/customer-3d';
