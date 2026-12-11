/**
 * RFC-0148: TelemetryInfoShopping Component
 * Category breakdown panel with pie chart for energy/water consumption
 */

export { createTelemetryInfoShoppingComponent } from './createTelemetryInfoShoppingComponent';

export type {
  TelemetryInfoShoppingParams,
  TelemetryInfoShoppingInstance,
  TelemetryDomain,
  ThemeMode,
  EnergySummary,
  WaterSummary,
  EnergyState,
  WaterState,
  CategoryType,
  EnergyCategoryType,
  WaterCategoryType,
  CategoryData,
  ChartColors,
  CategoryConfig,
  GenericColumn,
  GenericColumnSummary,
  GenericColumnDevices,
  InfoExporter,
  InfoTooltipLike,
  InfoAlarmFilterMode,
  InfoGroupDragPayload,
} from './types';

export { INFO_GROUP_DRAG_MIME } from './types';

// v-5.2.0 TELEMETRY_INFO parity (agnostic mode): reference / parts breakdown + tooltip parts
export {
  resolveInfoBreakdown,
  computeInfoBreakdown,
  INFO_RESIDUAL_KEY,
  INFO_DEFAULT_TOLERANCE,
} from './breakdown';
export type {
  InfoBreakdown,
  InfoBreakdownColumn,
  InfoBreakdownEntry,
  InfoBreakdownResult,
  InfoGroupFilter,
} from './breakdown';
export { toInfoExportRows, cleanInfoDeviceLabel } from './groupTooltip';
export type { InfoColumnDevice, InfoExportFormat, InfoExportRow } from './groupTooltip';

export {
  DEFAULT_CHART_COLORS,
  ENERGY_CATEGORY_CONFIG,
  WATER_CATEGORY_CONFIG,
  formatEnergy,
  formatWater,
  formatPercentage,
} from './types';
