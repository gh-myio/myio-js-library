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
} from './engine';
export type {
  GcdrDeviceRecord,
  ShoppingDeviceMeta,
  ClassifiedDevices,
  DomainDeviceSummary,
} from './engine';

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
