/**
 * RFC-0139: HeaderShopping Component Types
 * Types for the Shopping Dashboard header toolbar component
 */

// The three literals are the legacy callers' codes; tree-driven dashboards pass any domain code.
// eslint-disable-next-line @typescript-eslint/ban-types
export type DomainType = 'energy' | 'water' | 'temperature' | (string & {}) | null;

/** Domain codes "Carregar" works for when the caller passes no `loadableDomains`. */
export const DEFAULT_HEADER_LOADABLE_DOMAINS: string[] = ['energy', 'water'];

export type HeaderNotifButtonKind = 'alarm' | 'ticket' | 'annotation';

/** `myio:device-status-filter` values (v-5.2.0 contract). */
export type HeaderDeviceStatusValue = 'all' | 'ACTIVE' | 'INACTIVE' | 'UNKNOWN';

/** `myio:device-status-options` payload (v-5.2.0 contract; `domainLabel` is additive). */
export interface HeaderDeviceStatusOptions {
  available?: boolean;
  value?: HeaderDeviceStatusValue;
  counts?: Partial<Record<HeaderDeviceStatusValue, number>>;
  hasUnknown?: boolean;
  domain?: string | null;
  /** Label of the domain the counts are scoped to (shown in the option tooltips). */
  domainLabel?: string;
}

/** A device whose `deviceProfile` is not in the classification taxonomy. */
export interface HeaderTaxonomyDevice {
  name?: string;
  label?: string;
  identifier?: string;
  deviceProfile?: string;
  [key: string]: unknown;
}

/** Data of the taxonomy indicator (chip + list). */
export interface HeaderTaxonomyIssues {
  /** Number of devices outside the taxonomy. 0 hides the chip. */
  total: number;
  /** deviceProfile → number of devices. */
  unknownProfiles?: Record<string, number>;
  devices?: HeaderTaxonomyDevice[];
  /** Whether the current user may see the indicator. Default false. */
  visible?: boolean;
}

/** Opt-in: the header owns the 🔔 / ✏️ global filter toggles (v-5.2.0 HEADER behaviour). */
export interface HeaderGlobalFiltersConfig {
  /** Alarms API configured for this customer. The bell filter never turns on when false. */
  isAlarmsConfigured?: () => boolean;
  /** Alarms that count under the offline rule. The bell filter only turns on when > 0. */
  getVisibleAlarmCount?: () => number;
  /** Annotations in scope. The ✏️ filter only turns on when > 0. */
  getAnnotationCount?: () => number;
}
export type ThemeMode = 'light' | 'dark';

export interface HeaderShoppingPeriod {
  startISO: string;
  endISO: string;
  granularity: 'hour' | 'day' | 'month';
  tz: string;
}

export interface ContractState {
  isLoaded: boolean;
  isValid: boolean;
  energy?: { total: number };
  water?: { total: number };
  temperature?: { total: number };
}

export interface HeaderShoppingConfigTemplate {
  /** Enable debug logging */
  enableDebugMode?: boolean;
  /** Data API host URL */
  dataApiHost?: string;
  /** Default timezone */
  timezone?: string;
  /** Enable contract status icon */
  showContractStatus?: boolean;
  /** Enable report button */
  showReportButton?: boolean;
  /** Enable force refresh button */
  showForceRefreshButton?: boolean;
  /** RFC-0214: Enable the 🔔 Alarmes button (default false) */
  showAlarmButton?: boolean;
  /** RFC-0214: Enable the 🎫 Chamados button (default false) */
  showTicketButton?: boolean;
  /** RFC-0214: Enable the ✏️ Anotações button (default false) */
  showAnnotationButton?: boolean;
  /** "Status Disp." slider (default false). Stays hidden until options with `available` arrive. */
  showDeviceStatusFilter?: boolean;
}

/** RFC-0214: badge update payloads pushed by the controller as orchestrators update. */
export interface AlarmBadgeState {
  loading?: boolean;
  configured?: boolean;
}
export interface TicketBadgeState {
  loading?: boolean;
  error?: boolean;
}
export interface AnnotationBadgeState {
  pending?: number;
  overdue?: number;
  loading?: boolean;
}

export interface HeaderShoppingParams {
  /** Container element to mount the component */
  container: HTMLElement;
  /** Theme mode (light/dark), defaults to light */
  themeMode?: ThemeMode;
  /** Initial preset start date */
  presetStart?: Date;
  /** Initial preset end date */
  presetEnd?: Date;
  /** Configuration template */
  configTemplate?: HeaderShoppingConfigTemplate;
  /** ThingsBoard context (optional, for datasource access) */
  tbContext?: {
    datasources?: unknown[];
    data?: unknown[];
    $scope?: Record<string, unknown>;
  };
  /** API credentials */
  credentials?: {
    customerId?: string;
    clientId?: string;
    clientSecret?: string;
    ingestionId?: string;
  };
  /** Callback when load button is clicked */
  onLoad?: (period: HeaderShoppingPeriod) => void;
  /** Callback when force refresh button is clicked */
  onForceRefresh?: () => void;
  /** Callback when report button is clicked */
  onReportClick?: (domain: DomainType) => void;
  /** Callback when date range changes */
  onDateChange?: (period: HeaderShoppingPeriod) => void;
  /** RFC-0214: Callback when the 🔔 Alarmes button is clicked */
  onAlarmClick?: () => void;
  /** RFC-0214: Callback when the 🎫 Chamados button is clicked */
  onTicketClick?: () => void;
  /** RFC-0214: Callback when the ✏️ Anotações button is clicked */
  onAnnotationClick?: () => void;
  /**
   * Domain codes "Carregar" / the date picker work for (e.g. the classification tree's domains).
   * Default: `DEFAULT_HEADER_LOADABLE_DOMAINS`. The first one is auto-selected when none is active.
   */
  loadableDomains?: string[];
  /**
   * Re-emit `myio:update-date` (current range) when the tab changes to a loadable domain.
   * Default true (v-5.2.0: each domain is loaded on its own). A dashboard that loads every
   * domain at once passes false, so a tab change does not reload anything.
   */
  emitPeriodOnDomainChange?: boolean;
  /**
   * Code of the alarm tab. When it is the active tab, "Carregar" emits
   * `myio:alarm-filter-change { from, to }` (v-5.2.0 contract) instead of loading a period.
   * Default: none (existing callers keep the "domain not supported" notice).
   */
  alarmTab?: string;
  /**
   * restrict_view resolver (RFC-0233). Paths: `['header','alarms'|'tickets'|'annotations']`.
   * A restricted button is hidden; re-applied on `myio:feature-visibility-ready`. Default: none.
   */
  isFeatureVisible?: (path: string[]) => boolean;
  /** Let the header own the 🔔 / ✏️ global filter toggles and their events. Default: off. */
  globalFilters?: HeaderGlobalFiltersConfig;
  /** Called after the user picks a "Status Disp." option (the window event is also dispatched). */
  onDeviceStatusFilterChange?: (value: HeaderDeviceStatusValue) => void;
}

export interface HeaderShoppingInstance {
  /** Update the current domain */
  setDomain(domain: DomainType): void;
  /** Get the current domain */
  getDomain(): DomainType;
  /** Update the theme mode */
  setThemeMode(mode: ThemeMode): void;
  /** Get current filter values (dates) */
  getFilters(): {
    startDate: string | null;
    endDate: string | null;
    startAt: string | null;
    endAt: string | null;
    _displayRange: string | null;
  };
  /** Update contract status display */
  updateContractStatus(state: ContractState): void;
  /** Enable/disable controls */
  setControlsEnabled(enabled: boolean): void;
  /** Programmatically click load button */
  triggerLoad(): void;
  /** Programmatically click force refresh */
  triggerForceRefresh(skipConfirmation?: boolean): void;
  /** RFC-0214: Update the 🔔 alarm badge (count + loading/configured state). */
  setAlarmBadge(count: number, state?: AlarmBadgeState): void;
  /** RFC-0214: Update the 🎫 ticket badge (count + loading/error state). */
  setTicketBadge(count: number, state?: TicketBadgeState): void;
  /** RFC-0214: Update the ✏️ annotation badge (total + pending/overdue/loading). */
  setAnnotationBadge(total: number, state?: AnnotationBadgeState): void;
  /** RFC-0214: Toggle the alarm-filter-active highlight on the bell. */
  setAlarmFilterActive(active: boolean): void;
  /** Toggle the annotation-filter-active highlight on the ✏️ button. */
  setAnnotationFilterActive(active: boolean): void;
  /** Replace the loadable domain codes (see `HeaderShoppingParams.loadableDomains`). */
  setLoadableDomains(codes: string[]): void;
  /** Show / hide a notification button for a gate (e.g. tickets disabled for this user). */
  setNotifButtonVisible(kind: HeaderNotifButtonKind, visible: boolean): void;
  /** Re-read `isFeatureVisible` and hide the restricted buttons. */
  applyFeatureVisibility(): void;
  /** Render the "Status Disp." slider from a `myio:device-status-options` payload. */
  setDeviceStatusOptions(options: HeaderDeviceStatusOptions | null | undefined): void;
  /** Update the taxonomy indicator (devices whose deviceProfile is outside the taxonomy). */
  setTaxonomyIssues(issues: HeaderTaxonomyIssues | null | undefined): void;
  /** Destroy the component */
  destroy(): void;
  /** Root element */
  element: HTMLElement;
  /** Event registration */
  on(event: HeaderShoppingEventType, handler: HeaderShoppingEventHandler): void;
  off(event: HeaderShoppingEventType, handler: HeaderShoppingEventHandler): void;
}

export type HeaderShoppingEventType =
  | 'load'
  | 'force-refresh'
  | 'report-click'
  | 'date-change'
  | 'domain-change'
  | 'alarm-click'
  | 'ticket-click'
  | 'annotation-click'
  | 'alarm-filter-change'
  | 'device-status-filter';

export type HeaderShoppingEventHandler = (...args: unknown[]) => void;

/** CSS class prefix */
export const HEADER_SHOPPING_CSS_PREFIX = 'tbx';

/** Default configuration */
export const DEFAULT_HEADER_SHOPPING_CONFIG: Required<HeaderShoppingConfigTemplate> = {
  enableDebugMode: false,
  dataApiHost: '',
  timezone: 'America/Sao_Paulo',
  showContractStatus: true,
  showReportButton: false,
  showForceRefreshButton: true,
  showAlarmButton: false,
  showTicketButton: false,
  showAnnotationButton: false,
  showDeviceStatusFilter: false,
};
