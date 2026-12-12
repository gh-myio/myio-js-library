/**
 * RFC-0145: TelemetryGridShopping Component Types
 * Shopping-style grid for device cards with filters and search
 */

import type { DomainDescriptor } from '../../types/domain/DomainDescriptor';

// ============================================
// DOMAIN AND CONTEXT TYPES
// ============================================

export type TelemetryDomain = 'energy' | 'water' | 'temperature';

export type TelemetryContext =
  // Energy contexts
  | 'stores'
  | 'equipments'
  | 'entrada'
  // Water contexts
  | 'hidrometro'
  | 'hidrometro_area_comum'
  | 'hidrometro_entrada'
  // Temperature contexts
  | 'termostato'
  | 'termostato_external';

export type ThemeMode = 'dark' | 'light';

export type SortMode =
  | 'cons_desc'
  | 'cons_asc'
  | 'alpha_asc'
  | 'alpha_desc';

// ============================================
// DEVICE INTERFACE
// ============================================

export interface TelemetryDevice {
  // Core identifiers
  entityId: string;
  ingestionId: string;
  labelOrName: string;
  name?: string;
  deviceIdentifier: string;

  // Device classification
  deviceType: string;
  deviceProfile: string;
  deviceStatus: string;
  connectionStatus: string;

  // Customer/Owner info
  customerId: string;
  customerName?: string;
  centralName?: string;
  ownerName?: string;

  // Value fields
  val: number | null;
  perc?: number;
  unit?: string;

  // Timestamps
  lastConnectTime?: number;
  lastActivityTime?: number;
  lastDisconnectTime?: number;

  // GCDR / connection identifiers (RFC-0180)
  gcdrDeviceId?: string;
  /** Value still being fetched: the card shows a spinner instead of 0 (parity with v-5.2.0). */
  dataLoading?: boolean;
  centralId?: string;
  slaveId?: string;
  floor?: string;
  identifier?: string;

  // Additional metadata
  domain?: TelemetryDomain;
  log_annotations?: Record<string, unknown>;

  // RFC-0183: alarm badge count (resolved at render time from AlarmServiceOrchestrator)
  alarmCount?: number;

  // RFC-0198: ticket badge count (resolved at render time from TicketServiceOrchestrator)
  ticketCount?: number;
}

// ============================================
// FILTER STATE
// ============================================

export interface FilterState {
  searchTerm: string;
  sortMode: SortMode;
  selectedDeviceIds: string[];
  statusFilter: 'all' | 'online' | 'offline' | 'not_installed';
  consumptionFilter: 'all' | 'with' | 'without';
  /** Alarm filter of the modal / header bell (v-5.2.0 contract). Absent = `ativado` (show all). */
  alarmFilter?: 'ativado' | 'apenas_ativados' | 'apenas_sem_alarmes';
}

// ============================================
// STATS
// ============================================

export interface TelemetryStats {
  total: number;
  online: number;
  offline: number;
  notInstalled: number;
  noInfo: number;
  withConsumption: number;
  noConsumption: number;
  totalConsumption: number;
  filteredCount: number;
  unit: string;
}

// ============================================
// CALLBACK TYPES
// ============================================

export type CardAction = 'dashboard' | 'report' | 'settings';

export type OnCardActionCallback = (
  action: CardAction,
  device: TelemetryDevice
) => void;

export type OnStatsUpdateCallback = (stats: TelemetryStats) => void;

export type OnFilterChangeCallback = (filterState: FilterState) => void;

export type OnSearchChangeCallback = (searchTerm: string) => void;

// ============================================
// COMPONENT PARAMS
// ============================================

export interface TelemetryGridShoppingParams {
  // Required
  container: HTMLElement;
  domain: TelemetryDomain;
  context: TelemetryContext;

  // Data source
  devices?: TelemetryDevice[];

  // Display
  labelWidget?: string;
  themeMode?: ThemeMode;
  debugActive?: boolean;

  // Card options
  enableSelection?: boolean;
  enableDragDrop?: boolean;

  // Callbacks
  onCardAction?: OnCardActionCallback;
  onStatsUpdate?: OnStatsUpdateCallback;
  onFilterChange?: OnFilterChangeCallback;
  onSearchChange?: OnSearchChangeCallback;
  /** RFC-0185: called when the "+" presetup button in the grid header is clicked */
  onPresetupClick?: () => void;

  // ── Shopping v-5.4.0 grid parity (all optional; absent = the behaviour above) ──────────────
  /**
   * Descriptor of the grid's domain (`exportMapDomain()[code]`). When given, the card entity is
   * built from `deviceProfile` + descriptor (`buildGridCardEntity`) and the header total, unit
   * and export use the descriptor instead of the fixed `DOMAIN_CONFIG`.
   */
  domainDescriptor?: DomainDescriptor | null;
  /** Every known descriptor — lets a profile owned by another domain keep its device kind. */
  domainMap?: Record<string, DomainDescriptor | undefined> | null;
  /** Ideal range of an instant domain (customer limits), shown by the cards. */
  getIdealRange?: () => { min?: number | null; max?: number | null } | null;
  /**
   * Filter modal with quick filters (connectivity / status / value / deviceProfile), value
   * range, alarm filter and the summary card.
   */
  enhancedFilters?: boolean;
  /**
   * "Device Map" button in the filter modal footer (pipe-delimited export of the grid's devices).
   * Asked at every modal open — return true only for support users.
   */
  canExportDeviceMap?: () => boolean;
  /** `deviceProfile` code → label for the "Tipo" quick filters (default: the code). */
  profileLabels?: Record<string, string> | null;
  /** Period printed in the PDF / XLS / CSV exports. */
  getExportPeriod?: () => { startISO?: string | null; endISO?: string | null } | null;
  /** Customer name for the exports (default: the first device's `customerName`). */
  getCustomerName?: () => string | null;
  /**
   * Alarm badge and alarm filter count only the alarms the dashboard shows: offline alarms are
   * left out unless `MyIOOrchestrator.showOfflineAlarms` is on (re-evaluated on
   * `myio:offline-alarms-toggle`).
   */
  respectOfflineAlarmRule?: boolean;
  /** Follow `myio:global-alarm-filter` (header bell) and announce modal changes back. */
  syncGlobalAlarmFilter?: boolean;
  /**
   * Group key of this grid for `myio:group-filter-changed { domain, groupFilter }`: the grid
   * hides its cards (and zeroes its header) while `groupFilter[groupKey] === false`.
   */
  groupKey?: string;
  /** Annotation indicator on the cards, from `AnnotationServiceOrchestrator.getByDevice(entityId)`. */
  annotationBadges?: boolean;
  /**
   * Extension point: called for every rendered card wrapper (e.g. incident / work-order badges
   * from orchestrators this component does not know).
   */
  decorateCard?: (wrapper: HTMLElement, device: TelemetryDevice) => void;
}

// ============================================
// COMPONENT INSTANCE
// ============================================

export interface TelemetryGridShoppingInstance {
  element: HTMLElement;

  // Data methods
  updateDevices: (devices: TelemetryDevice[]) => void;
  getDevices: () => TelemetryDevice[];
  getFilteredDevices: () => TelemetryDevice[];

  // Config methods
  updateConfig: (config: Partial<{
    domain: TelemetryDomain;
    context: TelemetryContext;
    labelWidget: string;
  }>) => void;
  getDomain: () => TelemetryDomain;
  getContext: () => TelemetryContext;

  // Theme methods
  setThemeMode: (mode: ThemeMode) => void;
  getThemeMode: () => ThemeMode;

  // Filter methods
  applyShoppingFilter: (shoppingIds: string[]) => void;
  setSearchTerm: (term: string) => void;
  setSortMode: (mode: SortMode) => void;
  clearFilters: () => void;
  getFilterState: () => FilterState;

  // Stats
  getStats: () => TelemetryStats;

  // Actions
  refresh: () => void;
  openFilterModal: () => void;
  closeFilterModal: () => void;
  showLoading: (show: boolean, message?: string) => void;

  // Shopping v-5.4.0 grid parity
  /** Alarm filter (`ativado` | `apenas_ativados` | `apenas_sem_alarmes`). */
  setAlarmFilter: (mode: 'ativado' | 'apenas_ativados' | 'apenas_sem_alarmes') => void;
  getAlarmFilter: () => 'ativado' | 'apenas_ativados' | 'apenas_sem_alarmes';
  /** Group filter: `false` hides the grid's cards and zeroes its header. */
  setGroupActive: (active: boolean) => void;
  isGroupActive: () => boolean;

  // Lifecycle
  destroy: () => void;
}

// ============================================
// DOMAIN CONFIGURATION
// ============================================

export interface DomainConfig {
  unit: string;
  formatValue: (val: number | null) => string;
  headerLabel: string;
  color: string;
}

export const DOMAIN_CONFIG: Record<TelemetryDomain, DomainConfig> = {
  energy: {
    unit: 'kWh',
    formatValue: (val) => {
      if (val == null || isNaN(val)) return '0,00';
      const num = Number(val);
      return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },
    headerLabel: 'Consumo Total',
    color: '#3e1a7d',
  },
  water: {
    unit: 'm³',
    formatValue: (val) => {
      if (val == null || isNaN(val)) return '0,000';
      const num = Number(val);
      return num.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
    },
    headerLabel: 'Volume Total',
    color: '#0ea5e9',
  },
  temperature: {
    unit: '°C',
    formatValue: (val) => {
      if (val == null || isNaN(val)) return '-';
      return `${Number(val).toFixed(1)}`;
    },
    headerLabel: 'Temperatura',
    color: '#f43f5e',
  },
};

// ============================================
// CONTEXT CONFIGURATION
// ============================================

export interface ContextConfig {
  headerLabel: string;
  icon: string;
}

export const CONTEXT_CONFIG: Record<TelemetryContext, ContextConfig> = {
  // Energy
  stores: { headerLabel: 'Lojas', icon: '🏪' },
  equipments: { headerLabel: 'Equipamentos', icon: '⚙️' },
  entrada: { headerLabel: 'Entrada', icon: '📥' },
  // Water
  hidrometro: { headerLabel: 'Hidrômetros Lojas', icon: '🏪' },
  hidrometro_area_comum: { headerLabel: 'Hidrômetros Área Comum', icon: '🏢' },
  hidrometro_entrada: { headerLabel: 'Hidrômetro Entrada', icon: '📥' },
  // Temperature
  termostato: { headerLabel: 'Termostatos', icon: '🌡️' },
  termostato_external: { headerLabel: 'Termostatos Externos', icon: '🌡️' },
};

// ============================================
// STATUS CLASSIFICATION
// ============================================

export const ONLINE_STATUSES = ['power_on', 'online', 'normal', 'ok', 'running', 'active'];
export const OFFLINE_STATUSES = ['offline', 'no_info'];
export const WAITING_STATUSES = ['waiting', 'aguardando', 'not_installed', 'pending', 'connecting'];

export function getDeviceStatusCategory(status: string): 'online' | 'offline' | 'waiting' | 'unknown' {
  const s = (status || '').toLowerCase();
  if (ONLINE_STATUSES.includes(s)) return 'online';
  if (OFFLINE_STATUSES.includes(s)) return 'offline';
  if (WAITING_STATUSES.includes(s)) return 'waiting';
  return 'unknown';
}
