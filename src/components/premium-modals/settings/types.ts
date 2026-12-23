import type { GCDRCustomerBundle } from '../gcdr-sync/types';
import type { StoreSegmentCatalogSource } from './commercialCatalog';
import type { SpaceSibling, SpaceSiblingsResolver } from './spaceSiblings';
import type { GeneralFieldChange } from './generalFormChanges';
import type { LucAssociate } from './lucAssociates';

export type TbScope = 'CLIENT_SCOPE' | 'SERVER_SCOPE';
export type Domain = 'energy' | 'water' | 'temperature';

/**
 * Host dashboard palette propagated to the modal (same shape accepted by
 * AllReportModal). Either a `createMyIOTheme` object (exposes `cssVars()`) or a
 * flat map of `--myio-*` CSS custom properties. Applied on the modal root so the
 * internal `var(--myio-brand-700)` styles follow the dashboard accent.
 */
export type MyIOThemeSource = { cssVars(): Record<string, string> } | Record<string, string>;

export interface OpenDashboardPopupSettingsParams {
  // Device identification
  deviceId: string;
  ingestionId?: string; // Optional for UI display only
  identifier?: string;
  label?: string;
  domain?: Domain; // Domain for the left column section
  deviceType?: string; // Device type for conditional rendering (e.g., TERMOSTATO)
  deviceProfile?: string; // RFC-0076: Device profile for 3F_MEDIDOR fallback (e.g., ELEVADOR, MOTOR)
  customerName?: string; // RFC-0077: Shopping center name to display above device label
  customerId?: string; // RFC-0080: Customer/Shopping ID for fetching GLOBAL mapInstantaneousPower
  /**
   * RFC-0243: TB customer of the dashboard that opened the modal — sent in
   * `myio:device-settings-changed` so MAIN ignores events of another shopping.
   * Default: `window.MyIOUtils.customerTB_ID`.
   */
  dashboardCustomerId?: string;
  /**
   * RFC-0243 A2: resolver of the space siblings (devices of this dashboard with the same
   * identifier). Default: `window.MyIOOrchestrator.findDevicesByIdentifier` (MAIN_VIEW v-5.2.0).
   */
  spaceSiblingsResolver?: SpaceSiblingsResolver | null;
  mapInstantaneousPower?: object
  deviceMapInstaneousPower?: object

  // RFC-XXXX: SuperAdmin mode - allows editing identifier and offSetTemperature fields
  superadmin?: boolean;

  // RFC-0171: User email for permission check (fields editable only for @myio.com.br domain)
  userEmail?: string;

  // Holding admin (USER SERVER_SCOPE attrs isHolding=true AND isUserAdmin=true) - also allows editing the Identificador field
  holdingAdmin?: boolean;

  /** Catálogo Segmento → Atividade dos campos comerciais (visíveis para todos; editáveis só para admin).
   *  Lista ou loader async; omitido → DEFAULT_STORE_SEGMENTS. */
  segmentCatalog?: StoreSegmentCatalogSource;

  // Connection information (from card v5 info panel)
  connectionData?: {
    centralName?: string;
    connectionStatusTime?: string;
    timeVal?: string;
    deviceStatus?: string;
  };

  // Authentication (REQUIRED)
  jwtToken: string; // ThingsBoard JWT token for persistence
  
  // Persistence configuration
  scope?: TbScope; // Default: 'SERVER_SCOPE' for device settings
  
  // Entity-level fields (affect the TB device object)
  entityPatch?: {
    label?: string; // Updates TB device.label via PUT /api/device
  };
  
  // Attribute-level settings (SERVER_SCOPE by default)
  serverScopeAttributes?: Record<string, unknown>; // Namespaced keys: myio.settings.energy.*
  
  // API configuration
  api?: {
    clientId?: string;
    clientSecret?: string;
    dataApiBaseUrl?: string;
    ingestionToken?: string;
    tbBaseUrl?: string; // ThingsBoard base URL, defaults to current origin
  };
  
  // Dependency injection for testing/mocks
  fetcher?: SettingsFetcher;
  persister?: SettingsPersister;
  
  // Event handlers
  onSaved?: (result: PersistResult) => void;
  onClose?: () => void;
  onError?: (error: SettingsError) => void;
  onEvent?: (evt: SettingsEvent) => void; // Analytics/telemetry hook
  
  // UI customization
  ui?: {
    title?: string;
    width?: number | string;
    closeOnBackdrop?: boolean;
    themeTokens?: Record<string, string | number>; // Custom theme variables
    i18n?: { t: (key: string, def?: string) => string }; // Internationalization
    consumptionDecimalPlaces?: number; // Decimal places for consumption values (default: 3)
  };

  /**
   * Host dashboard palette (createMyIOTheme object or flat `--myio-*` map).
   * When omitted, the modal falls back to `window.MyIOUtils.theme`. Drives the
   * header/tabs/accent via `var(--myio-brand-700)`; does not affect the
   * light/dark toggle.
   */
  theme?: MyIOThemeSource;

  /** RFC-0144: If false, annotations onboarding tour is never shown. Default: false */
  enableAnnotationsOnboarding?: boolean;

  // RFC-0180: Raw TB device name (distinct from `label` which is user-editable)
  deviceName?: string;

  // Device timestamps (Unix ms)
  createdTime?: number | null;
  lastActivityTime?: number | null;

  // RFC-0180: GCDR identifiers — required to power the Alarms tab
  gcdrDeviceId?: string;
  gcdrCustomerId?: string;
  gcdrTenantId?: string;
  gcdrApiBaseUrl?: string;
  /** Customer GCDR API key (`gcdr_cust_*`). Default: `window.MyIOOrchestrator.gcdrApiKey`. */
  gcdrApiKey?: string;
  /** Pre-fetched GCDR bundle from MAIN_VIEW orchestrator */
  prefetchedBundle?: GCDRCustomerBundle | null;
  /** Pre-fetched customer alarms from MAIN_VIEW orchestrator (raw GCDR API format).
   *  AlarmsTab filters by gcdrDeviceId — no per-device fetch needed. */
  prefetchedAlarms?: unknown[] | null;
  /** Pre-fetched customer rules (GCDRCustomerRule[]).
   *  When provided, skips GET /customers/{id}/rules — useful for offline/showcase mode. */
  prefetchedRules?: unknown[] | null;
  /** Customer master admin password from TB SERVER_SCOPE attr `master_admin_password`.
   *  When set, the alarm rule removal confirmation requires this password. */
  masterAdminPassword?: string;

  // Pre-populate form with existing values
  seed?: {
    label?: string;
    floor?: string;
    identifier?: string; // Store number (read-only)
    maxDailyKwh?: number;
    maxNightKwh?: number;
    maxBusinessKwh?: number;
    minTemperature?: number; // For TERMOSTATO deviceType
    maxTemperature?: number; // For TERMOSTATO deviceType
    offSetTemperature?: number; // RFC-XXXX: Temperature offset (SuperAdmin only, e.g., -20.99, +12.55)
    minWaterLevel?: number; // For CAIXA_DAGUA deviceType (percentage)
    maxWaterLevel?: number; // For CAIXA_DAGUA deviceType (percentage)
    // Campos comerciais (visíveis para todos; editáveis só para admin) — SERVER_SCOPE
    abl?: string; // ABL (Área Bruta Locável)
    contract?: string; // Contrato
    segment?: string; // Segmento
    activity?: string; // Atividade (depende do segmento)
  };
}

export interface PersistResult {
  ok: boolean;
  entity?: { 
    ok: boolean; 
    updated?: ('label')[]; 
    error?: { code: string; message: string; cause?: unknown } 
  };
  serverScope?: { 
    ok: boolean; 
    updatedKeys?: string[]; 
    error?: { code: string; message: string; cause?: unknown } 
  };
  /**
   * Dados comerciais replicados, um resultado por TB id. RFC-0243 O-11: alvos = união do gêmeo
   * do TB (3F_MEDIDOR ↔ HIDROMETRO, mesmo identifier) + irmãos do espaço neste painel.
   */
  commercialTwins?: Array<{
    deviceId: string;
    name: string;
    /** RFC-0243 O-11: 'twin' (TB), 'sibling' (painel) ou 'both'. */
    source?: 'twin' | 'sibling' | 'both';
    ok: boolean;
    error?: { code: string; message: string; cause?: unknown };
  }>;
  /**
   * RFC-0243: values actually written, per entity (the device + commercial twins),
   * and the keys whose write failed. The `myio:device-settings-changed` event is
   * built from this — never from the form.
   */
  written?: PersistedEntityWrites[];
  /**
   * RFC-0243 A2: "atualizar todos" — identifier write per space sibling. A failed one
   * keeps the old LUC (no rollback); the modal lists it.
   */
  identifierSiblings?: Array<{
    deviceId: string;
    name: string;
    ok: boolean;
    error?: { code: string; message: string; cause?: unknown };
  }>;
  /** RFC-0243 A2: shared id of the devices written by one "atualizar todos". */
  identifierBatchId?: string;
  /**
   * ED-1517: "Aplicar em todos" — one result per associated device (same LUC). A failed one
   * keeps its values (no rollback); the modal lists it.
   */
  associates?: Array<{
    deviceId: string;
    name: string;
    ok: boolean;
    /** Fields written / failed on that device. */
    written: string[];
    failed: string[];
    error?: { code: string; message: string };
  }>;
  /** ED-1517: shared id of the GCDR entries of one "Aplicar em todos". */
  associatesBatchId?: string;
  timestamp?: string;
}

/** RFC-0243: what one entity received in successful requests during a save. */
export interface PersistedEntityWrites {
  deviceId: string;
  label?: string;
  attributes?: Record<string, unknown>;
  failed?: string[];
}

export interface SettingsError {
  code: 'VALIDATION_ERROR' | 'NETWORK_ERROR' | 'AUTH_ERROR' | 'TOKEN_EXPIRED' | 'UNKNOWN_ERROR';
  message: string;
  field?: string;
  userAction?: 'RETRY' | 'RE_AUTH' | 'CONTACT_ADMIN' | 'FIX_INPUT';
  cause?: unknown;
}

export interface SettingsEvent {
  type: 'modal_opened' | 'modal_closed' | 'save_started' | 'save_completed' | 'save_failed' | 'validation_error';
  deviceId: string;
  timestamp: string;
  data?: Record<string, unknown>;
}

export interface SettingsFetcher {
  fetchCurrentSettings(deviceId: string, jwtToken: string, scope: TbScope): Promise<{
    entity?: { label?: string; createdTime?: number | null };
    attributes?: Record<string, unknown>;
  }>;
}

/** RFC-0243: result of a label write — `written` is the label actually sent to ThingsBoard. */
export interface EntityLabelSaveResult {
  ok: boolean;
  written?: { label: string };
  error?: SettingsError;
}

/**
 * RFC-0243: result of a SERVER_SCOPE write. `written` is the payload actually sent
 * (incl. the built `deviceMapInstaneousPower` JSON, never the flat limit fields);
 * `failedKeys` lists the keys of a failed request.
 */
export interface ServerScopeSaveResult {
  ok: boolean;
  updatedKeys?: string[];
  written?: Record<string, unknown>;
  failedKeys?: string[];
  error?: SettingsError;
}

export interface SettingsPersister {
  saveEntityLabel(deviceId: string, label: string, jwtToken: string): Promise<EntityLabelSaveResult>;
  saveServerScopeAttributes(deviceId: string, attributes: Record<string, unknown>, jwtToken: string): Promise<ServerScopeSaveResult>;
}

export interface ModalConfig {
  /** Ingestion device id — chave dos incidentes no alarms-backend (aba Incidentes). */
  ingestionId?: string | null;
  title: string;
  width: number | string;
  theme?: 'light' | 'dark';
  closeOnBackdrop?: boolean;
  /** RFC-0198: Device identifier (e.g. "MED-LOJA-01") used for FreshDesk ticket filtering */
  identifier?: string;
  themeTokens?: Record<string, string | number>;
  /** Host dashboard palette (createMyIOTheme or flat `--myio-*` map). Falls back to `window.MyIOUtils.theme`. */
  themePalette?: MyIOThemeSource;
  i18n?: { t: (key: string, def?: string) => string };
  deviceLabel?: string; // Dynamic label for the left column section
  domain: Domain; // Domain for the left column section
  deviceType?: string; // Device type for conditional rendering (e.g., TERMOSTATO)
  // RFC-0076/0077: deviceProfile fallback when deviceType is 3F_MEDIDOR
  deviceProfile?: string; // Device profile for 3F_MEDIDOR fallback (e.g., ELEVADOR, MOTOR)
  // RFC-0077: Add customer name, device ID, and JWT token for Power Limits feature
  customerName?: string; // Shopping center name to display above device label
  customerId?: string; // RFC-0080: Customer/Shopping ID for fetching GLOBAL mapInstantaneousPower
  /** RFC-0243: TB customer of the dashboard (forwarded to the tabs' `myio:device-settings-changed`). */
  dashboardCustomerId?: string;
  mapInstantaneousPower: object; // Map of instantaneous power limits
  deviceMapInstaneousPower: object;
  deviceId?: string; // ThingsBoard device ID for fetching device-level attributes
  jwtToken?: string; // JWT token for API calls
  tbBaseUrl?: string; // ThingsBoard base URL for API calls (defaults to window.location.origin)
  connectionData?: { // Connection info from card v5
    centralName?: string;
    connectionStatusTime?: string;
    timeVal?: string;
    deviceStatus?: string;
    lastDisconnectTime?: string;
  };
  consumptionDecimalPlaces?: number; // Decimal places for consumption values (default: 3)
  superadmin?: boolean; // RFC-XXXX: SuperAdmin mode - allows editing identifier and offSetTemperature fields
  userEmail?: string; // RFC-0171: User email for permission check (fields editable only for @myio.com.br domain)
  holdingAdmin?: boolean; // Holding admin (USER SERVER_SCOPE isHolding=true AND isUserAdmin=true) - also allows editing the Identificador field
  /** Catálogo Segmento → Atividade dos campos comerciais (visíveis para todos; editáveis só para admin) */
  segmentCatalog?: StoreSegmentCatalogSource;
  /** RFC-0144: If false, annotations onboarding tour is never shown. Default: false */
  enableAnnotationsOnboarding?: boolean;

  // RFC-0180: Raw TB device name shown as muted subtitle in identity card
  deviceName?: string;

  // Device timestamps (Unix ms)
  createdTime?: number | null;
  lastActivityTime?: number | null;

  // RFC-0180: GCDR identifiers — required to power the Alarms tab
  gcdrDeviceId?: string;
  gcdrCustomerId?: string;
  gcdrTenantId?: string;
  gcdrApiBaseUrl?: string;
  /** Customer GCDR API key. Default: `window.MyIOOrchestrator.gcdrApiKey`. */
  gcdrApiKey?: string;
  /** Pre-fetched GCDR bundle from MAIN_VIEW orchestrator */
  prefetchedBundle?: GCDRCustomerBundle | null;
  /** Pre-fetched customer alarms from MAIN_VIEW orchestrator (raw GCDR API format). */
  prefetchedAlarms?: unknown[] | null;
  /** Pre-fetched customer rules (GCDRCustomerRule[]).
   *  When provided, skips GET /customers/{id}/rules — useful for offline/showcase mode. */
  prefetchedRules?: unknown[] | null;
  /** Customer master admin password from TB SERVER_SCOPE attr `master_admin_password`.
   *  When set, the alarm rule removal confirmation requires this password. */
  masterAdminPassword?: string;

  /** When true, renders read-only gateway identity/telemetry fields (see
   *  `GatewayInfo`) inline in the Geral tab — used by `CentralSettingsModal`
   *  for a CENTRAL/gateway entity, never for a real telemetry device. */
  isGateway?: boolean;
  /** Data rendered inline in Geral when `isGateway` is true. 1:1 with GCDR's
   *  `GET /api/v1/centrals/:id` response shape. All fields optional —
   *  missing ones render as "—". */
  gatewayInfo?: GatewayInfo;
  /**
   * RFC-0232 — interpolated (fabricated) readings for this central, from the
   * No-Consumption Interpolation agent (`data-ingestion-prod`). Admin-only:
   * the "Incidentes" tab renders ONLY when both `isGateway` is true AND the
   * viewer is a MyIO admin (`isSuperAdmin()`) — a non-admin never sees the
   * tab, regardless of whether this array is populated. The host pre-fetches
   * this (scoped to one central — no gateway grouping needed, unlike the
   * agent's own multi-central dashboard) and passes it in; the tab itself
   * only regroups device → day → hour slots for display, no fetching.
   */
  interpolatedSlots?: InterpolatedSlot[];

  /**
   * RFC-0243 A2: devices of this dashboard sharing an identifier (space siblings).
   * Default: `window.MyIOOrchestrator.findDevicesByIdentifier`; none → no siblings dialog.
   */
  spaceSiblingsResolver?: SpaceSiblingsResolver | null;

  /**
   * ED-1517: devices associated by the identifier (dashboard siblings + TB commercial twins)
   * with their current values — provided by the SettingsController. Absent → no associates
   * dialog (ED-1515 simple confirmation).
   */
  resolveLucAssociates?: (identifier: string) => Promise<LucAssociate[]>;

  /** `meta` is set only when the user confirmed a label (ED-1413) or identifier (RFC-0243 A2) change. */
  onSave: (formData: Record<string, any>, meta?: SaveMeta) => Promise<void>;
  onClose: () => void;
}

/** ED-1413: device label change confirmed by the user in the Settings modal. */
export interface LabelChange {
  /** Label as loaded in the modal (already normalized by `labelCase`). */
  from: string;
  /** New label (normalized). */
  to: string;
}

/** ED-1413: who made the change — sent to GCDR because the customer API key carries no user. */
export interface ChangeAuthor {
  id: string;
  email: string;
  name: string;
}

/**
 * RFC-0243 A2: identifier (LUC) change confirmed in the Settings modal (the open device).
 * ED-1517: the General tab always sends `scope: 'one'` + `siblings: []` — the other devices of
 * the LUC travel in `SaveMeta.associatesChange` (every field of the point, not only the LUC).
 */
export interface IdentifierChange {
  from: string;
  to: string;
  scope: 'one' | 'all';
  siblings: SpaceSibling[];
}

/** ED-1413: extra context the view hands the controller on save. */
export interface SaveMeta {
  /**
   * Every General-form field the user changed and confirmed (one dialog, one GCDR entry).
   * `labelChange` / `identifierChange` below are the same label / identifier changes,
   * kept for the label-specific paths and the identifier scope.
   */
  generalChanges?: GeneralFieldChange[];
  labelChange?: LabelChange;
  /** RFC-0243 A2 */
  identifierChange?: IdentifierChange;
  /** ED-1517: the associates dialog (same LUC) — only when the device had associates. */
  associatesChange?: AssociatesChange;
  changedBy?: ChangeAuthor;
}

/** ED-1517: where a change replicated on the associates came from (GCDR `origin` hint). */
export interface ChangeOrigin {
  tbDeviceId: string;
  gcdrDeviceId?: string | null;
  /** Label of the open device after the save. */
  label: string;
  /** TB technical name of the open device. */
  name?: string;
  /** The identifier (LUC) that links the devices — as before the save. */
  identifier: string;
}

/**
 * ED-1517: the user's choice in the associates dialog. `associates` = the devices to write
 * (non-empty only for "Aplicar em todos"), resolved with the OLD identifier.
 */
export interface AssociatesChange {
  scope: 'one' | 'all';
  associates: LucAssociate[];
  /** Identifier used to find the associates (the loaded one). */
  lookupIdentifier: string;
  origin: ChangeOrigin;
}

/**
 * One fabricated hourly reading from the No-Consumption Interpolation agent.
 * Field names/shapes mirror `data-ingestion-prod`'s `InterpolatedSlot` 1:1
 * (`packages/dashboard/src/api/managementService.ts`) so a host can pass its
 * own API response straight through with no mapping.
 */
export interface InterpolatedSlot {
  slaveId: number;
  deviceName: string | null;
  hourStart: string; // ISO
  value: number;
  sourceHour: string; // ISO — the real hour LOCF-copied from
  ruleId: string;
  incidentRef: string | null;
  createdAt: string; // ISO
}

/** Read-only gateway/central identity + telemetry, shown inline in Geral
 *  when `ModalConfig.isGateway` is true. Field names/shapes mirror GCDR's
 *  `GET /api/v1/centrals/:id` response 1:1 (see CentralSettingsModal.ts). */
export interface GatewayInfo {
  serialNumber?: string | null;
  hardwareId?: string | null;
  type?: string | null; // NODEHUB | GATEWAY | EDGE_CONTROLLER | VIRTUAL
  status?: string | null; // ACTIVE | INACTIVE | DELETED
  connectionStatus?: string | null; // ONLINE | OFFLINE | DEGRADED | MAINTENANCE
  monitoringEnabled?: boolean | null;
  lastGatewayCheckAt?: string | null; // ISO
  lastGatewaySuccessCheckAt?: string | null; // ISO
  lastGatewayCheckLatencyMs?: number | null;
  probeResult?: string | null; // OK|TIMEOUT|CONN_REFUSED|HTTP_5XX|PARSE_FAIL|AUTH_ERROR|CONFIG_ERROR
  firmwareVersion?: string | null;
  softwareVersion?: string | null;
  frequency?: number | null;
  stats?: {
    connectedDevices?: number | null;
    activeRules?: number | null;
    pendingSyncEvents?: number | null;
    uptimeSeconds?: number | null;
    lastHeartbeatAt?: string | null; // ISO
  } | null;
  createdAt?: string | null; // ISO
  updatedAt?: string | null; // ISO
  version?: number | null;
  /**
   * Optional — set only when this central is (or is co-located with) a real
   * measurement point, e.g. an ENTRADA/TRAFO 3-phase sensor. Renders "—" in
   * the "Última Telemetria de Consumo" row when absent; no host wires this
   * yet (GCDR's `GET /api/v1/centrals/:id` doesn't return it today).
   */
  lastConsumptionTelemetry?: { value: number; unit?: string; timestamp: string } | null;
}
