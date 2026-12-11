/**
 * Shopping dashboard (v-5.4.0) — tree-driven data engine.
 * See docs/plans/v540-widget-migration-plan.md (slice S2).
 */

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
} from './engine';
export type {
  GcdrDeviceStatus,
  DeviceStatusFilterValue,
  DashboardDeviceFilters,
  DeviceStatusOptions,
  GcdrDeviceRecord,
  ShoppingDeviceMeta,
  ClassifiedDevices,
  DomainDeviceSummary,
} from './engine';

export {
  resolveCardAction,
  openShoppingDeviceAction,
  resolveCardTbId,
  friendlyCardActionError,
} from './cardActions';
export type {
  ShoppingCardAction,
  ShoppingCardActionTarget,
  ShoppingCardActionRoute,
  ShoppingCardDevice,
  ShoppingCardActionOpeners,
  ShoppingCardActionContext,
  ShoppingCardActionResult,
} from './cardActions';

export {
  createTotalsValueResolver,
  createLatestReadingResolver,
  fetchDomainTotalsResolver,
  fetchLatestReadingResolver,
  applyResolvedValues,
  defaultMonthPeriod,
} from './values';
export type {
  DomainValueSource,
  ValuePeriod,
  ValueResolver,
  FetchDomainTotalsParams,
  FetchLatestReadingParams,
} from './values';
