/**
 * RFC-0145: TelemetryGridShopping Component
 * Shopping-style device grid with filters, search, and sorting
 */

export { createTelemetryGridShoppingComponent } from './createTelemetryGridShoppingComponent';
export { exportGridCsv, exportGridXls, exportGridPdf } from './export';

// Profile-driven card entity + filter-modal logic (Shopping v-5.4.0 grid parity)
export {
  resolveDeviceKind,
  resolveCardType,
  findDeviceKindRule,
  isInstantDomain,
  resolveDomainIdealRange,
  isReadingMissing,
  summarizeReadings,
  formatDomainValue,
  formatGridTotal,
  buildGridCardEntity,
} from './cardEntity';
export type { DomainDescriptorMap, GridCardEntity, GridCardEntityContext } from './cardEntity';
export {
  ALARM_FILTER_MODES,
  normalizeAlarmFilterMode,
  profileFilterId,
  quickFilterTags,
  buildQuickFilterGroups,
  matchesValueRange,
  buildFilterStats,
  filterValueLabels,
  countVisibleDeviceAlarms,
} from './gridFilters';
export type { AlarmFilterMode, QuickFilterGroup, QuickFilterTab, FilterStats, FilterStatsRow } from './gridFilters';

export type {
  TelemetryGridShoppingParams,
  TelemetryGridShoppingInstance,
  TelemetryDevice,
  TelemetryDomain,
  TelemetryContext,
  ThemeMode,
  SortMode,
  FilterState,
  TelemetryStats,
  CardAction,
  OnCardActionCallback,
  OnStatsUpdateCallback,
  OnFilterChangeCallback,
  OnSearchChangeCallback,
  DomainConfig,
  ContextConfig,
} from './types';

export {
  DOMAIN_CONFIG,
  CONTEXT_CONFIG,
  ONLINE_STATUSES,
  OFFLINE_STATUSES,
  WAITING_STATUSES,
  getDeviceStatusCategory,
} from './types';
