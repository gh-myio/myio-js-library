/* global self, window, document, localStorage */

/**
 * RFC-0150: Shopping Dashboard - MAIN Controller (Slim Version)
 *
 * This is a refactored, slim version of the shopping dashboard controller.
 * It uses MyIOLibrary components instead of embedded logic.
 *
 * Components used:
 * - createHeaderShoppingComponent (RFC-0146)
 * - createMenuShoppingComponent (RFC-0147)
 * - createTelemetryGridShoppingComponent (RFC-0145)
 * - createFooterComponent (RFC-0149)
 */

// ============================================================================
// Configuration
// ============================================================================

const DEBUG_ACTIVE = true;
// Endpoints resolved from widget settings in onInit (no hard-coded URLs).
let THINGSBOARD_URL = '';
let DATA_API_HOST = '';

// Domain catalog (metadata only) — loaded entirely from the lib in onInit
// (window.MyIOLibrary.exportMapDomain). Empty until then; never hard-codes a domain.
let DOMAIN = {};

// ============================================================================
// LogHelper
// ============================================================================
const LogHelper = {
  log: (...args) => DEBUG_ACTIVE && console.log('[MAIN]', ...args),
  warn: (...args) => DEBUG_ACTIVE && console.warn('[MAIN]', ...args),
  error: (...args) => console.error('[MAIN]', ...args),
};

// Error toast helper. The only fallback is window.alert (when MyIOToast is unavailable).
function toastError(message) {
  const toast = window.MyIOLibrary?.MyIOToast;
  if (toast?.error) toast.error(message);
  else window.alert(message);
}

// Warning toast (non-fatal). Falls back to a console warn (no alert — it's not an error).
function toastWarn(message) {
  const toast = window.MyIOLibrary?.MyIOToast;
  if (toast?.warning) toast.warning(message);
  else LogHelper.warn(message);
}

// Load the MyIO standard font (Nunito) once. In the ThingsBoard runtime there is no host
// HTML we control, so the widget injects the Google Fonts <link> itself (idempotent by id).
// styles.css applies it via #myio-root { font-family: var(--myio-font) }; components default to it.
function injectNunitoFont() {
  if (typeof document === 'undefined') return;
  const id = 'myio-font-nunito';
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700;800&display=swap';
  document.head.appendChild(link);
}

// ============================================================================
// Global State Setup
// ============================================================================
window.MyIOUtils = window.MyIOUtils || {};
Object.assign(window.MyIOUtils, {
  LogHelper,
  DATA_API_HOST, // resolved from settings in onInit (empty until then)
  isDebugActive: () => DEBUG_ACTIVE,
  customerAttrs: {}, // generic passthrough of customer SERVER_SCOPE attributes
  mapInstantaneousPower: null,
  SuperAdmin: false,
  currentUserEmail: null,
  enableAnnotationsOnboarding: false,
  enableReportButton: false, // parity v-5.2.0: report button hidden unless settings enable it
  currentTheme: 'light',
  setTheme: (theme) => {
    window.MyIOUtils.currentTheme = theme;
    window.dispatchEvent(new CustomEvent('myio:theme-changed', { detail: { theme } }));
  },
  getTheme: () => window.MyIOUtils.currentTheme || 'light',
  // RFC-0233: per-user restrict_view tree (USER SERVER_SCOPE), loaded in onInit by
  // loadFeatureVisibility(). null = nothing restricted. Single read point for every consumer.
  featureVisibility: null,
  isFeatureVisible: (path) =>
    window.MyIOLibrary?.isFeatureVisible
      ? window.MyIOLibrary.isFeatureVisible(window.MyIOUtils.featureVisibility, path)
      : true,
});

// ============================================================================
// Entry busy — "Carregando dados..." while onInit resolves credentials, tree, devices and the
// first values. Without it the widget is a blank area for several seconds (parity v-5.2.0).
// ============================================================================
let _initBusy = null;
function showInitBusy() {
  const create = window.MyIOLibrary?.createLoadingSpinner;
  if (typeof create !== 'function' || _initBusy) return;
  try {
    _initBusy = create({
      message: 'Carregando dados...',
      minDisplayTime: 300,
      maxTimeout: 30000, // safety net: an onInit that throws must not leave the page covered
      theme: window.MyIOUtils?.currentTheme === 'dark' ? 'dark' : 'light',
    });
    _initBusy.show();
  } catch (err) {
    _initBusy = null;
    LogHelper.warn('[busy] spinner de entrada indisponível:', err);
  }
}
function hideInitBusy() {
  const busy = _initBusy;
  _initBusy = null;
  try {
    busy?.hide?.();
  } catch (err) {
    LogHelper.warn('[busy] falha ao esconder o spinner de entrada:', err);
  }
}

// ============================================================================
// Module State
// ============================================================================
let _headerInstance = null;
let _menuInstance = null;
let _footerInstance = null;
let _credentials = null;
let _dataProcessedOnce = false;
// Active consumption period { startISO, endISO }. Default = current month; updated by the
// header date picker (myio:update-date). Drives the Data Apps consumption/temperature fetch.
let _currentPeriod = null;
// RFC-0214: whether the alarm filter (show only devices with alarms) is currently active.
let _alarmFilterActive = false;
// Header global filters (v-5.2.0 HEADER): ✏️ only devices with annotations, "Status Disp." value.
let _annotationFilterActive = false;
let _deviceStatusFilter = 'all';
// Content state currently shown (a tree domain code or ALARM_TAB) — scopes the status counts.
let _activeTab = null;
// Devices whose deviceProfile is outside the taxonomy (header indicator, MYIO users only).
let _taxonomyIssues = null;
// Effective tickets gate (tickets_enabled + tickets_only_to_myio + user e-mail); null = not evaluated.
let _ticketsEnabled = null;
let _ticketWizard = null;
// Alarm view (lib createShoppingAlarmsView) — mounted lazily the first time its tab is shown.
let _alarmsView = null;
// The alarm tab is a content state of its own, not a tree domain: `${ALARM_TAB}_content` in the template.
const ALARM_TAB = 'alarm';

// Classification tree (domains → columns → deviceProfiles) from the GCDR entities
// endpoint (RFC-0047). The dashboard derives EVERYTHING from this — no hard-coded domain.
let _classificationTree = null;
// Devices loaded from the GCDR /devices endpoint (the dashboard's device source — not ThingsBoard).
let _gcdrDevices = [];
// Dynamic grid instances, keyed by `${domainCode}::${columnKey}`.
const _grids = new Map();
// Dynamic info (breakdown) instances, keyed by domainCode.
const _infoInstances = new Map();
// Info container elements, keyed by domainCode (component is created lazily on first show).
const _infoEls = new Map();

// ============================================================================
// Data engine — lives in the lib (src/components/shopping-dashboard). The controller only
// orchestrates: GCDR device → item, classification through the tree's profileIndex
// (deviceProfile is the only authority), grid shape, summaries, value enrichment.
// ============================================================================
function toTelemetryDevice(item) {
  return window.MyIOLibrary.toTelemetryDevice(item);
}
function gcdrDeviceToMeta(dev) {
  return window.MyIOLibrary.gcdrDeviceToMeta(dev);
}
function classifyGcdrDevices(devices, tree) {
  return window.MyIOLibrary.classifyGcdrDevices(devices, tree);
}

// ── Header global filters → what the grids are fed with ─────────────────────────────────────
// The header only announces a choice (myio:device-status-filter, myio:global-alarm-filter,
// myio:global-annotation-filter); the filtering itself is the lib's filterDashboardDevices.
// Every grid feed goes through feedGrid(), so the three filters always apply together.
function headerDeviceFilters() {
  const filters = { deviceStatus: _deviceStatusFilter };
  if (_alarmFilterActive) {
    filters.alarmDeviceIds = new Set(
      visibleCustomerAlarms()
        .map((a) => String(a.deviceId || ''))
        .filter(Boolean)
    );
  }
  if (_annotationFilterActive) {
    const ano = window.AnnotationServiceOrchestrator;
    filters.hasAnnotation = (it) =>
      !!ano?.getByDevice?.(it.id)?.annotations?.some((a) => a.status !== 'archived');
  }
  return filters;
}

// Alarms that count on this dashboard: its own devices only, offline rule applied.
function visibleCustomerAlarms() {
  const lib = window.MyIOLibrary;
  const o = window.MyIOOrchestrator;
  const all = o?.customerAlarms || [];
  const mine = o?.filterAlarmsToOrchestratedDevices?.(all) ?? all;
  return lib.selectVisibleAlarms(mine, { showOffline: o?.showOfflineAlarms === true });
}

function feedGrid(code, columnKey, filters) {
  const items = window.STATE?.classified?.[code]?.[columnKey] || [];
  const visible = window.MyIOLibrary.filterDashboardDevices(items, filters || headerDeviceFilters());
  _grids.get(`${code}::${columnKey}`)?.updateDevices?.(visible.map(toTelemetryDevice));
}

function feedAllGrids() {
  const filters = headerDeviceFilters();
  for (const d of _classificationTree?.domains || []) {
    for (const c of d.columns) feedGrid(d.code, c.key, filters);
  }
}

// "Status Disp." is global (parity v-5.2.0): totals (info + KPIs) follow it too. The alarm /
// annotation filters only narrow the cards.
function statusScoped(classified) {
  if (_deviceStatusFilter === 'all') return classified || {};
  const out = {};
  for (const [code, columns] of Object.entries(classified || {})) {
    out[code] = {};
    for (const [key, items] of Object.entries(columns || {})) {
      out[code][key] = window.MyIOLibrary.filterDashboardDevices(items, { deviceStatus: _deviceStatusFilter });
    }
  }
  return out;
}

// Re-render one domain from window.STATE.classified: grids, breakdown and KPI summary.
function renderDomain(d, filters) {
  const scoped = statusScoped(window.STATE?.classified || {});
  const all = [];
  for (const c of d.columns) {
    feedGrid(d.code, c.key, filters);
    all.push(...(scoped[d.code]?.[c.key] || []));
  }
  updateOneInfo(d, scoped);
  dispatchDomainSummary(d.code, all);
}

// Counts for the header slider, scoped to the open tab when it is a tree domain
// (v-5.2.0 contract: myio:device-status-options + MyIOOrchestrator.deviceStatusFilterState).
function publishDeviceStatusOptions() {
  const lib = window.MyIOLibrary;
  if (!lib?.buildDeviceStatusOptions) return;
  const d = (_classificationTree?.domains || []).find((x) => x.code === _activeTab);
  const items = d
    ? lib.domainDevices(d, window.STATE?.classified || {})
    : window.STATE?.itemsBase || [];
  const detail = lib.buildDeviceStatusOptions(items, _deviceStatusFilter, {
    domain: d?.code || null,
    domainLabel: d ? d.label || DOMAIN[d.code]?.name || d.code : '',
  });
  if (window.MyIOOrchestrator) window.MyIOOrchestrator.deviceStatusFilterState = detail;
  window.dispatchEvent(new CustomEvent('myio:device-status-options', { detail }));
}

// Taxonomy indicator (replaces the old toast): the header shows a chip only to MYIO users.
// Called again once fetchAndUpdateUserInfo refined the SuperAdmin flag.
function pushTaxonomyIssues() {
  _headerInstance?.setTaxonomyIssues?.({
    ...(_taxonomyIssues || { total: 0, unknownProfiles: {}, devices: [] }),
    visible: window.MyIOUtils?.SuperAdmin === true,
  });
}

// Publish the derived lookups v-5.2.0 MAIN_VIEW exposes, so library consumers written against
// them (alarm view, AlarmNotificationTooltip, reports, tickets) work unchanged:
//  - window.STATE.itemsBase                              flat list of every classified device
//  - MyIOOrchestrator.gcdrDeviceNameMap                  gcdrDeviceId → label
//  - MyIOOrchestrator.filterAlarmsToOrchestratedDevices  drop alarms of devices not on this dashboard
function publishOrchestratedDevices(classified) {
  const lib = window.MyIOLibrary;
  const itemsBase = lib.buildItemsBase(_classificationTree, classified);
  window.STATE.itemsBase = itemsBase;
  const nameMap = lib.buildGcdrDeviceNameMap(itemsBase);
  const orch = window.MyIOOrchestrator;
  if (orch) {
    orch.gcdrDeviceNameMap = nameMap;
    orch.filterAlarmsToOrchestratedDevices = (alarms) =>
      lib.filterAlarmsToDevices(alarms, window.MyIOOrchestrator?.gcdrDeviceNameMap);
  }
  window.dispatchEvent(
    new CustomEvent('myio:orchestrated-devices-updated', { detail: { count: nameMap.size } })
  );
}

// ============================================================================
// RFC-0211: behavior restored from the working v-5.2.0 widgets (reuses the
// existing toastError() helper above — no duplicate definitions).
// ============================================================================

// --- RFC-0211-footer: ingestion token for the comparison modal ---
// Charts SDK base URL — resolved from widget settings in onInit (parity with v-5.2.0).
// Default to PRODUCTION; never hard-code a staging URL here (controller ethos: no hard-coded URLs).
let CHARTS_BASE_URL = '';
let _ingestionToken = null;
let _ingestionTokenInFlight = null;
// The ingestion token is only needed lazily, when the user opens the footer
// comparison modal. Building it eagerly in onInit (and toasting on absent
// SERVER_SCOPE clientId/clientSecret) produces a spurious error in mock/showcase
// runs where those attrs aren't seeded. Pass { silent: true } for the best-effort
// onInit warm-up (logs only); the footer's getIngestionToken triggers a real,
// toast-on-failure build on demand.
async function buildIngestionToken({ silent = false } = {}) {
  const lib = window.MyIOLibrary;
  if (!lib?.buildMyioIngestionAuth) {
    if (!silent)
      toastError('Não foi possível inicializar a autenticação de ingestão (biblioteca indisponível).');
    else LogHelper.warn('[RFC-0211-footer] buildMyioIngestionAuth indisponível — token adiado.');
    return null;
  }
  if (!_credentials?.clientId || !_credentials?.clientSecret) {
    if (!silent)
      toastError('Credenciais de ingestão ausentes (clientId/clientSecret). Verifique os atributos do cliente.');
    else
      LogHelper.warn(
        '[RFC-0211-footer] clientId/clientSecret ausentes no SERVER_SCOPE — token de ingestão adiado (será tentado ao abrir a comparação).'
      );
    return null;
  }
  try {
    const auth = lib.buildMyioIngestionAuth({
      dataApiHost: DATA_API_HOST,
      clientId: _credentials.clientId,
      clientSecret: _credentials.clientSecret,
    });
    _ingestionToken = await auth.getToken();
    if (window.MyIOOrchestrator?.tokenManager?.setToken) {
      window.MyIOOrchestrator.tokenManager.setToken('ingestionToken', _ingestionToken);
    }
    LogHelper.log('[RFC-0211-footer] Ingestion token built');
    return _ingestionToken;
  } catch (err) {
    _ingestionToken = null;
    toastError('Falha ao obter o token de ingestão. Tente novamente mais tarde.');
    LogHelper.error('[RFC-0211-footer] buildIngestionToken error:', err);
    return null;
  }
}

// --- RFC-0211-menu: shopping/customer name resolution + settings modal (domain-agnostic) ---
let _shoppingName = '';
function resolveShoppingName() {
  const ctx = self.ctx || {};
  const title =
    ctx.dashboard?.title || ctx.dashboard?.dashboard?.title ||
    ctx.dashboard?.config?.title || ctx.dashboard?.configuration?.title || null;
  if (title && String(title).trim()) return String(title).trim();
  try {
    const ds = ctx.datasources?.[0];
    if (ds?.entityLabel && String(ds.entityLabel).trim()) return String(ds.entityLabel).trim();
    if (ds?.name && String(ds.name).trim()) return String(ds.name).trim();
  } catch (_e) {
    /* ignore datasource access errors */
  }
  const cu = ctx.currentUser || {};
  if (cu.customerTitle && String(cu.customerTitle).trim()) return String(cu.customerTitle).trim();
  if (cu.customerName && String(cu.customerName).trim()) return String(cu.customerName).trim();
  return '';
}
function updateMenuShoppingName() {
  const name = resolveShoppingName();
  if (name) _shoppingName = name;
  if (_menuInstance?.setShoppingName) _menuInstance.setShoppingName(_shoppingName || '');
}
// ============================================================================
// RFC-0215: Settings hub — consolidated "⚙️ Configurações" menu, parity with
// v-5.2.0 MENU showSettingsModal (RFC-0108). Every option's modal lives in the lib
// (src/components/settings-hub and the modals it opens); the controller only supplies the
// ThingsBoard context and one handler per option.
// ============================================================================

// Shared guards for the lib-backed settings modals: lib + jwt + customerId.
// Returns null (after toastError) when any prerequisite is missing.
function _settingsModalGuards() {
  const lib = window.MyIOLibrary;
  if (!lib) {
    toastError('Biblioteca de componentes não disponível.');
    return null;
  }
  const jwtToken =
    self.ctx?.http?.getServerCredentials?.()?.token || localStorage.getItem('jwt_token');
  if (!jwtToken) {
    toastError('Token de autenticação não encontrado. Faça login novamente.');
    return null;
  }
  const customerId = window.MyIOOrchestrator?.customerTB_ID || window.MyIOUtils?.customerTB_ID;
  if (!customerId) {
    toastError('ID do cliente não encontrado. Verifique a configuração do dashboard.');
    return null;
  }
  return { lib, jwtToken, customerId };
}

function openContractDevicesSettings() {
  const g = _settingsModalGuards();
  if (!g) return;
  if (typeof g.lib.openContractDevicesModal !== 'function') {
    toastError('Componente de dispositivos contratados não disponível.');
    return;
  }
  g.lib.openContractDevicesModal({
    customerId: g.customerId,
    customerName: resolveShoppingName() || 'Cliente',
    jwtToken: g.jwtToken,
    userEmail: window.MyIOUtils?.currentUserEmail || self.ctx?.currentUser?.email || '',
    ui: { width: 1100 },
    onSaved: (result) => {
      LogHelper.log('Contract devices saved:', result);
      window.dispatchEvent(new CustomEvent('myio:contract-devices-updated', { detail: result }));
    },
    onClose: () => LogHelper.log('Contract devices modal closed'),
    onError: (error) => {
      LogHelper.error('Contract devices error:', error);
      toastError('Erro ao salvar: ' + (error?.message || 'Erro desconhecido'));
    },
  });
}

function openMeasurementSettings() {
  const g = _settingsModalGuards();
  if (!g) return;
  if (typeof g.lib.openMeasurementSetupModal !== 'function') {
    toastError('Componente de configurações não disponível.');
    return;
  }
  const existingSettings = window.MyIOOrchestrator?.measurementDisplaySettings || null;
  g.lib
    .openMeasurementSetupModal({
      token: g.jwtToken,
      customerId: g.customerId,
      existingSettings,
      userName: self.ctx?.currentUser?.firstName || window.MyIOUtils?.currentUserEmail || '',
      onSave: (newSettings) => {
        LogHelper.log('Settings saved:', newSettings);
        if (window.MyIOOrchestrator) window.MyIOOrchestrator.measurementDisplaySettings = newSettings;
        window.dispatchEvent(
          new CustomEvent('myio:measurement-settings-updated', { detail: newSettings })
        );
      },
      onClose: () => LogHelper.log('Settings modal closed'),
    })
    .catch((err) => toastError('Erro ao abrir configurações: ' + (err?.message || 'desconhecido')));
}

// RFC-0190 parity: Gestão de Usuários (apenas SuperAdmin MyIO)
function openUserManagement() {
  const g = _settingsModalGuards();
  if (!g) return;
  if (typeof g.lib.openUserManagementModal !== 'function') {
    toastError('Componente de gestão de usuários não disponível.');
    return;
  }
  const user = self.ctx?.currentUser || {};
  g.lib.openUserManagementModal({
    customerId: g.customerId,
    tenantId: user.tenantId?.id || '',
    customerName: resolveShoppingName() || '',
    jwtToken: g.jwtToken,
    tbBaseUrl: self.ctx?.settings?.tbBaseUrl || THINGSBOARD_URL || '',
    currentUser: {
      id: user.id?.id || user.userId || '',
      email: user.email || window.MyIOUtils?.currentUserEmail || '',
      firstName: user.firstName || '',
      lastName: user.lastName || '',
    },
  });
}

// RFC-0207 Phase B parity: Device Classification Profile management modal.
function openDeviceProfileSettings() {
  const lib = window.MyIOLibrary;
  if (!lib || typeof lib.openDeviceProfileModal !== 'function') {
    toastError('Componente de Perfil de Dispositivos indisponível. Atualize a biblioteca MyIO.');
    return;
  }
  const customerId = window.MyIOOrchestrator?.customerTB_ID || window.MyIOUtils?.customerTB_ID || '';
  const profile =
    window.MyIOUtils?.deviceClassificationProfile ||
    (typeof lib.getActiveProfile === 'function' ? lib.getActiveProfile() : null);

  // RFC-0207 v3: persistence is owned by the orchestrator (GCDR endpoint). The
  // controller/lib never write the profile to ThingsBoard — fail loud if the
  // saver isn't wired yet (no TB write), same contract as v-5.2.0 MENU.
  const saveProfile = async (next) => {
    const saver = window.MyIOOrchestrator?.saveDeviceClassificationProfile;
    if (typeof saver !== 'function') {
      throw new Error(
        'Persistência do perfil indisponível: saveDeviceClassificationProfile (GCDR) não conectado.'
      );
    }
    await saver(next);
  };

  // Domain-aware device sets for the modal preview. v-5.4.0 has no
  // MyIOOrchestratorData — devices come from the GCDR registry (_gcdrDevices),
  // classified on demand through the RFC-0047 tree.
  const getDevices = (domain) => {
    if (_classificationTree) {
      const cols = classifyGcdrDevices(_gcdrDevices, _classificationTree).byDomainColumn[domain];
      if (cols) return Object.values(cols).flat();
    }
    return (_gcdrDevices || []).map(gcdrDeviceToMeta);
  };

  lib.openDeviceProfileModal({
    customerId,
    profile,
    canEdit: true, // option only rendered for SuperAdmin (hub gate below)
    getDevices,
    userName: window.MyIOUtils?.currentUserEmail || self.ctx?.currentUser?.email || 'user',
    onSave: saveProfile,
    onSaved: () => {
      // Re-classify: invalidate cache + re-hydrate (same path as the refresh button).
      try {
        window.MyIOOrchestrator?.invalidateCache?.('*');
      } catch {
        /* noop */
      }
      try {
        window.dispatchEvent(new CustomEvent('myio:update-date', { detail: {} }));
      } catch {
        /* noop */
      }
      LogHelper.log('RFC-0207: classification profile saved → re-classify triggered');
    },
  });
}

// ThingsBoard context handed to the lib's settings modals (S11): the SuperAdmin modals
// (integration, default-dashboard, client-config) read / write customer SERVER_SCOPE
// attributes with it. The JWT is read by the lib at open time through getJwt.
function settingsModalContext() {
  const user = self.ctx?.currentUser || {};
  return {
    tbBaseUrl: self.ctx?.settings?.tbBaseUrl || THINGSBOARD_URL || '',
    customerTbId:
      window.MyIOOrchestrator?.customerTB_ID || window.MyIOUtils?.customerTB_ID || user.customerId?.id || '',
    getJwt: tbJwt,
    customerName: window.MyIOOrchestrator?.customerName || resolveShoppingName() || '',
    currentUser: {
      id: user.id?.id || user.userId || '',
      email: window.MyIOUtils?.currentUserEmail || user.email || '',
      firstName: user.firstName || '',
      lastName: user.lastName || '',
    },
    isSuperAdmin: window.MyIOUtils?.SuperAdmin === true,
    theme: window.MyIOUtils?.theme,
    libVersion: window.MyIOLibrary?.version || window.MyIOUtils?.version || '',
    toast: { error: toastError },
    logger: LogHelper,
  };
}

// Default-dashboard modal saved → keep the orchestrator's in-memory copy in step.
function applyDefaultDashboard(cfg) {
  if (!window.MyIOOrchestrator) return;
  window.MyIOOrchestrator.defaultDashboardId = cfg.dashboardId;
  window.MyIOOrchestrator.defaultDashboardCfg = cfg;
}

// RFC-0215 Phase 3 + S11: the hub UI and every modal behind it live in the lib (single source
// shared with v-5.2.0 MENU). The controller supplies the customer name, the SuperAdmin gate,
// the ThingsBoard context and one handler per option. Options whose id is a domain word come
// ready from the lib (createSettingsHubDomainHandlers) — the controller never names a domain.
function openSettingsHub() {
  const lib = window.MyIOLibrary;
  if (typeof lib?.openSettingsHubModal !== 'function') {
    toastError('Hub de configurações não disponível. Atualize a biblioteca MyIO.');
    return;
  }
  const ctx = settingsModalContext();
  const openLib = (name, params) =>
    typeof lib[name] === 'function'
      ? lib[name](params)
      : toastError('Componente de configuração não disponível. Atualize a biblioteca MyIO.');
  lib.openSettingsHubModal({
    customerName: resolveShoppingName(),
    isSuperAdmin: window.MyIOUtils?.SuperAdmin === true,
    handlers: {
      ...(lib.createSettingsHubDomainHandlers?.({ ...ctx, customerName: resolveShoppingName() }) || {}),
      contract: openContractDevicesSettings,
      measurement: openMeasurementSettings,
      'user-management': openUserManagement,
      'device-profile': openDeviceProfileSettings,
      integration: () => openLib('openIntegrationSetupModal', ctx),
      'default-dashboard': () =>
        openLib('openDefaultDashboardModal', {
          ...ctx,
          currentConfig: window.MyIOOrchestrator?.defaultDashboardCfg || null,
          onSaved: applyDefaultDashboard,
        }),
      'client-config': () => openLib('openClientConfigModal', ctx),
    },
  });
  LogHelper.log('RFC-0215: settings hub opened (lib openSettingsHubModal)');
}

// RFC-0181/0239 + RFC-0210 phase D: "Relatórios". The catalog is built by the lib from the
// classification tree (one item per column of each domain + one with every column); a report
// opens with the devices of its column only. The controller hands over the tree, the classified
// devices and the report credentials — no item list here.
let _reportsHubHandle = null;
function openReportsHub() {
  const lib = window.MyIOLibrary;
  if (typeof lib?.openTreeReportsHub !== 'function') {
    toastError('Relatórios indisponíveis nesta versão da biblioteca. Atualize a biblioteca MyIO.');
    return;
  }
  const settings = self.ctx?.settings || {};
  try {
    _reportsHubHandle = lib.openTreeReportsHub({
      tree: _classificationTree,
      // "Status Disp." also scopes the reports (v-5.2.0: MAIN filters what the Reports Hub lists).
      classified: statusScoped(window.STATE?.classified || {}),
      domainMap: DOMAIN,
      // RFC-0210 D: free-form map { '<domainCode>_<columnKey>': bool } + default for absent keys.
      enabledItems: settings.enabledReportItems,
      itemsDefault: settings.reportItemsDefault === true,
      initialDomain: _menuInstance?.getCurrentDomain?.() || null,
      themeMode: _currentThemeMode,
      customerName: resolveShoppingName(),
      // Fresh ingestion token at selection (shares buildMyioIngestionAuth's cache).
      ensureReady: () => buildIngestionToken({ silent: true }),
      getAllReportBase: () => ({
        customerId: _credentials?.ingestionId || '',
        debug: 0,
        api: {
          clientId: _credentials?.clientId || '',
          clientSecret: _credentials?.clientSecret || '',
          dataApiBaseUrl: DATA_API_HOST || undefined,
          ingestionToken: _ingestionToken || '',
        },
        ui: { theme: 'light' },
      }),
      onOpenReport: (e) => LogHelper.log(`[reports] ${e.domain}/${e.item} · ${e.itemsCount} device(s)`),
      onError: (e) => LogHelper.warn(`[reports] ${e.domain}/${e.item} (${e.phase}): ${e.message}`),
    });
  } catch (err) {
    LogHelper.error('[reports] hub failed to open:', err?.message || err);
    toastError('Não foi possível abrir os relatórios agora.');
  }
}

// --- RFC-0211-grid: card actions (dashboard/report/settings) + selection/drag-to-footer ---
// Which modal a card opens (by deviceProfile + domain descriptor) is the lib's decision
// (openShoppingDeviceAction); the controller only hands over the context.
function tbJwt() {
  return self.ctx?.http?.getServerCredentials?.()?.token || localStorage.getItem('jwt_token') || null;
}

// ED-1400: `#<tab>&settings&<tbId>` while a device's settings modal is open, `#<tab>` after.
function setSettingsDeepLink(code, tbId) {
  const domains = [...(_classificationTree?.domains || []).map((d) => d.code), ALARM_TAB];
  const link = tbId ? { domain: code, action: 'settings', tbId } : { domain: code };
  window.MyIOLibrary?.setMenuDeepLinkHash?.(link, domains);
}

function handleGridCardAction(action, device) {
  const lib = window.MyIOLibrary;
  if (typeof lib?.openShoppingDeviceAction !== 'function') {
    toastError('Ação indisponível nesta versão da biblioteca. Atualize a biblioteca MyIO.');
    return Promise.resolve(null);
  }
  const code = device?.domain || _activeTab || '';
  const orch = window.MyIOOrchestrator || {};
  const utils = window.MyIOUtils || {};
  return lib.openShoppingDeviceAction(action, device, {
    domainCode: code,
    domainDescriptor: DOMAIN[code] || null,
    domainMap: DOMAIN,
    period: _currentPeriod || defaultMonthPeriod(),
    tbBaseUrl: THINGSBOARD_URL,
    dataApiHost: DATA_API_HOST,
    getTbToken: tbJwt,
    getIngestionToken: getIngestionBearer,
    credentials: { clientId: _credentials?.clientId, clientSecret: _credentials?.clientSecret },
    customerTbId: orch.customerTB_ID || utils.customerTB_ID || null,
    customerName: resolveShoppingName() || '',
    userEmail: utils.currentUserEmail || '',
    isSuperAdmin: utils.SuperAdmin === true,
    isHoldingAdmin: utils.HoldingAdmin === true,
    enableAnnotationsOnboarding: utils.enableAnnotationsOnboarding === true,
    canShowDemandButtons: orch.canShowDemandButtons,
    idealRange: lib.resolveDomainIdealRange?.(utils.customerAttrs, DOMAIN[code]) || null,
    palette: utils.theme || undefined,
    alarms: { bundle: orch.alarmBundle ?? null, customerAlarms: orch.customerAlarms ?? null },
    setSettingsDeepLink: (tbId) => setSettingsDeepLink(code, tbId),
    toast: { error: toastError },
    logger: LogHelper,
  });
}

// Open a device's settings from outside its card: the ED-1400 deep link at load, or
// myio:open-device-settings { tbId } (v-5.2.0 contract). Unknown id → nothing.
function openDeviceSettingsById(tbId) {
  const id = String(tbId || '').toLowerCase();
  const item = id && (window.STATE?.itemsBase || []).find((it) => String(it.id || '').toLowerCase() === id);
  if (!item) return false;
  handleGridCardAction('settings', toTelemetryDevice(item));
  return true;
}
let _deepLinkSettingsDone = false;
function openDeepLinkSettingsOnce() {
  if (_deepLinkSettingsDone) return;
  const link = _menuInstance?.getDeepLink?.();
  if (!link) return;
  _deepLinkSettingsDone = true;
  if (link.action === 'settings' && link.tbId) openDeviceSettingsById(link.tbId);
}

function gridCardWiring(code, col) {
  return {
    enableSelection: true,
    enableDragDrop: true,
    onCardAction: handleGridCardAction,
    // Card entity, unit and formatting by deviceProfile + descriptor (lib buildGridCardEntity).
    domainDescriptor: DOMAIN[code] || null,
    domainMap: DOMAIN,
    getIdealRange: () =>
      window.MyIOLibrary.resolveDomainIdealRange?.(window.MyIOUtils?.customerAttrs, DOMAIN[code]) || null,
    // Filter modal: quick filters by profile, value range, alarm filter, summary.
    enhancedFilters: true,
    // Support export in the filter modal footer (MyIO users only, as in v-5.2.0).
    canExportDeviceMap: () => window.MyIOUtils?.SuperAdmin === true,
    getExportPeriod: () => _currentPeriod,
    getCustomerName: () => resolveShoppingName() || null,
    respectOfflineAlarmRule: true,
    syncGlobalAlarmFilter: true,
    annotationBadges: true,
    // myio:group-filter-changed { domain, groupFilter }: a column is one group.
    groupKey: col?.key,
  };
}

// ============================================================================
// Device Classification (RFC-0209) — moved to the lib (single source).
// Use window.MyIOLibrary.{extractDeviceMetadataFromRows, classifyAllDevices, buildByStatusFromDevices}.
// ============================================================================

// ============================================================================
// Data Processing
// ============================================================================

/**
 * Process data from AllDevices datasource and dispatch events
 */
function processDataAndDispatchEvents() {
  // Device source = GCDR /devices (fetched in onInit), NOT the ThingsBoard datasource.
  const devices = _gcdrDevices || [];
  LogHelper.log(`Processing ${devices.length} GCDR devices`);
  if (devices.length === 0) return false;

  // Classify by deviceProfile via the tree's profileIndex (agnostic, no fallback bucket).
  const { byDomainColumn: classified, unknown, unknownProfiles } = classifyGcdrDevices(
    devices,
    _classificationTree
  );
  if (unknown.length) {
    // Diagnostics: WHICH deviceProfiles didn't match, and WHAT the tree offers — so the gap
    // (a profile the devices use but the GCDR taxonomy doesn't cadastrar) is actionable.
    const dist = Object.entries(unknownProfiles)
      .sort((a, b) => b[1] - a[1])
      .map(([p, n]) => `${p}×${n}`)
      .join(', ');
    const treeProfiles = Object.keys(_classificationTree?.profileIndex || {}).sort().join(', ');
    LogHelper.warn(`[classification] ${unknown.length}/${devices.length} devices não-mapeados. Profiles ausentes na árvore: ${dist}`);
    LogHelper.warn(`[classification] Profiles disponíveis na árvore GCDR: ${treeProfiles || '(nenhum)'}`);
  }
  // Fixed header indicator instead of a toast (which vanished): count + list, MYIO users only.
  _taxonomyIssues = {
    total: unknown.length,
    unknownProfiles,
    devices: unknown.map((u) => ({
      name: u.name,
      label: u.label,
      identifier: u.identifier,
      deviceProfile: u.deviceProfile,
    })),
  };
  pushTaxonomyIssues();

  // Store global state + dispatch one summary per domain — structure from the GCDR tree.
  window.STATE = window.STATE || {};
  window.STATE.classified = classified;
  publishOrchestratedDevices(classified);

  const filters = headerDeviceFilters();
  const scoped = statusScoped(classified);
  for (const d of _classificationTree?.domains || []) {
    const code = d.code;
    const byColumn = classified[code] || {};
    const stateForDomain = {};
    const allDevices = [];
    for (const c of d.columns) {
      stateForDomain[c.key] = { items: byColumn[c.key] || [] };
      allDevices.push(...(scoped[code]?.[c.key] || []));
      // Feed the grid directly (agnostic) — independent of the grid's fixed context→STATE map.
      feedGrid(code, c.key, filters);
    }
    window.STATE[code] = stateForDomain;

    dispatchDomainSummary(code, allDevices);
  }

  window.dispatchEvent(
    new CustomEvent('myio:data-ready', { detail: { classified, timestamp: Date.now() } })
  );

  // Update TelemetryInfo components with category data
  updateTelemetryInfoComponents(scoped);
  publishDeviceStatusOptions();

  LogHelper.log('Events dispatched');
  _dataProcessedOnce = true;
  return true;
}

/**
 * Dispatch one per-domain summary event (KPIs + status). Reused by the initial
 * render and by the consumption-enrichment pass so the header/tooltips refresh
 * once real consumption values arrive.
 */
function dispatchDomainSummary(code, allDevices) {
  const { totalDevices, totalConsumption, globalAvg } = window.MyIOLibrary.summarizeDomainDevices(allDevices);

  const desc = DOMAIN[code] || {};
  const evt = desc.summaryEvent || `myio:${code}-summary-ready`;
  window.dispatchEvent(
    new CustomEvent(evt, {
      detail: {
        domain: code,
        totalDevices,
        totalConsumption,
        globalAvg,
        byStatus: window.MyIOLibrary.buildByStatusFromDevices(allDevices),
      },
    })
  );
}

/**
 * Update TelemetryInfo components with category breakdown data
 */
function updateTelemetryInfoComponents(classified) {
  for (const d of _classificationTree?.domains || []) updateOneInfo(d, classified);
}

function updateOneInfo(d, classified) {
  const inst = _infoInstances.get(d.code);
  if (!inst) return;
  // Generic per-column summary { [columnKey]: { total, count } } — keyed by the tree's columns.
  const summary = window.MyIOLibrary.summarizeColumns(d, classified);
  // RFC-0214/agnostic: prefer setColumnsData (renders one card per tree column). Fall back to the
  // domain-specific setter (set<Code>Data) / setData / update for non-agnostic info components.
  const cap = d.code.charAt(0).toUpperCase() + d.code.slice(1);
  const setter = inst.setColumnsData || inst[`set${cap}Data`] || inst.setData || inst.update;
  if (typeof setter === 'function') {
    // Second argument: the devices behind each column (tooltip lists, export, drag to footer).
    setter.call(inst, summary, classified?.[d.code] || {});
    LogHelper.log(`Info component updated for ${d.code}`);
  }
}

// Lazily create a domain's TelemetryInfo component the first time its section is shown.
// Creating it while the section is display:none gives a 0x0 chart container → infinite retry loop.
function ensureInfoInstance(code) {
  if (_infoInstances.has(code)) return;
  const lib = window.MyIOLibrary;
  const infoEl = _infoEls.get(code);
  if (!lib?.createTelemetryInfoShoppingComponent || !infoEl) return;
  const d = (_classificationTree?.domains || []).find((x) => x.code === code);
  const desc = DOMAIN[code] || {};
  const columns = (d?.columns || []).map((c) => ({ key: c.key, label: c.label, profiles: c.profiles }));
  const inst = lib.createTelemetryInfoShoppingComponent({
    container: infoEl,
    domain: code,
    // Panel title from the tree's own label (never the domain code).
    labelWidget: `Informações de ${d?.label || desc.name || code}`,
    themeMode: _currentThemeMode,
    showChart: true,
    showExpandButton: true,
    debugActive: DEBUG_ACTIVE,
    // RFC-0214/agnostic: render one card per GCDR tree column (label + unit from the tree/DomainMap)
    // instead of the fixed energy/water categories — so the panel reflects any customer taxonomy.
    columns,
    unit: desc.unit || '',
    // v-5.2.0 TELEMETRY_INFO parity, all inside the lib: which column is the 100 % reference and
    // the residual come from the descriptor (bound to the tree by deviceProfile); a card click
    // announces myio:group-filter-changed (the grids obey); (i) = device list + export; a card
    // can be dragged to the footer dock; banner while an alarm filter is on.
    breakdown: lib.resolveInfoBreakdown?.(columns, desc.breakdown) || null,
    measureKind: desc.measureKind,
    deviceNoun: desc.deviceNoun,
    enableGroupFilter: true,
    deviceTooltips: true,
    enableGroupDrag: true,
    alarmFilterBanner: true,
    getExportPeriod: () => _currentPeriod,
    getCustomerName: () => resolveShoppingName() || null,
  });
  _infoInstances.set(code, inst);
  // Created lazily: an alarm filter turned on before this tab was first shown still shows.
  if (_alarmFilterActive) inst.setAlarmFilterMode?.('apenas_ativados');
  if (d) updateOneInfo(d, statusScoped(window.STATE?.classified || {}));
}

// ============================================================================
// Consumption / value enrichment (Data Apps API)
// ----------------------------------------------------------------------------
// The GCDR /devices registry carries NO telemetry value (gcdrDeviceToMeta sets value:null).
// Real consumption is fetched separately from the Data Apps API and joined by ingestionId:
//   - valueSource 'customer-totals' (default) → GET /telemetry/customers/{custId}/summary?readingType={domain}  (paginated)
//   - valueSource 'device-latest'             → GET /telemetry/devices/{ingestionId}/{domain}              (per device, latest)
// Same route v-5.2.0 uses (fetchCustomerSummary); the old /{domain}/devices/totals takes tens of seconds.
// ============================================================================

/** Current-month period (1st 00:00 → now), parity with the v-5.2.0 default. */
function defaultMonthPeriod() {
  return window.MyIOLibrary.defaultMonthPeriod();
}

/** Get a fresh ingestion bearer token (shares buildMyioIngestionAuth's global cache). */
async function getIngestionBearer() {
  const lib = window.MyIOLibrary;
  if (!lib?.buildMyioIngestionAuth) return null;
  if (!_credentials?.clientId || !_credentials?.clientSecret) {
    LogHelper.warn('[consumption] clientId/clientSecret ausentes — consumo não buscado.');
    return null;
  }
  try {
    const auth = lib.buildMyioIngestionAuth({
      dataApiHost: DATA_API_HOST, // already carries /api/v1 → token endpoint is /api/v1/auth
      clientId: _credentials.clientId,
      clientSecret: _credentials.clientSecret,
    });
    return await auth.getToken();
  } catch (err) {
    LogHelper.error('[consumption] token error:', err);
    return null;
  }
}

// Value resolvers come from the lib (fetchDomainTotalsResolver / fetchLatestReadingResolver):
// get(deviceMeta) → number|null, plus `size` (rows the API returned). Which one a domain uses is
// declared by its descriptor (DOMAIN[code].valueSource) — the controller never compares a
// domain code.
function fetchDomainValueResolver(code, domainDevices, period, token) {
  const lib = window.MyIOLibrary;
  if (DOMAIN[code]?.valueSource === 'device-latest') {
    return lib.fetchLatestReadingResolver({
      dataApiHost: DATA_API_HOST,
      domainCode: code,
      devices: domainDevices,
      period,
      token,
    });
  }
  // The Data Apps API keys customers by the INGESTION customer id (GCDR customer.metadata.ingestionId),
  // NOT the GCDR customer id. fetchGcdrCustomerCredentials captured it into _credentials.ingestionId.
  return lib.fetchDomainTotalsResolver({
    dataApiHost: DATA_API_HOST,
    ingestionCustomerId: _credentials?.ingestionId || '',
    domainCode: code,
    period,
    token,
  });
}

/**
 * Fetch real values for every domain for `period`, join them into the classified
 * device metas (window.STATE.classified), then re-feed grids + info + re-dispatch
 * the per-domain summaries. Cards render first (value 0) and fill in when this resolves.
 */
async function enrichDomainValues(period) {
  if (!period || !_classificationTree?.domains?.length) return;
  // Guard de corrida: runs concorrentes (Aplicar A seguido de Aplicar B) escrevem
  // nas MESMAS metas classified e re-alimentam os grids — a que terminasse por
  // último vencia, mesmo sendo o período antigo, e podia deixar domínios com
  // períodos misturados. Um run só aplica/renderiza se o seu período ainda for
  // o vigente (_currentPeriod) após cada await.
  const stale = () =>
    !_currentPeriod ||
    _currentPeriod.startISO !== period.startISO ||
    _currentPeriod.endISO !== period.endISO;
  // Paridade v-5.2.0: enquanto o valor não chega o card mostra spinner, não 0.
  // Marcado de forma síncrona (antes do primeiro await) e limpo por domínio ao resolver/falhar.
  const setDomainLoading = (d, loading) => {
    const cls = window.STATE?.classified || {};
    for (const c of d.columns) {
      const items = cls[d.code]?.[c.key] || [];
      if (!items.length) continue;
      items.forEach((it) => (it.dataLoading = loading));
      feedGrid(d.code, c.key);
    }
  };
  _classificationTree.domains.forEach((d) => setDomainLoading(d, true));

  const token = await getIngestionBearer();
  if (!token) {
    LogHelper.warn('[consumption] sem token de ingestão — valores de consumo não carregados.');
    if (!stale()) _classificationTree.domains.forEach((d) => setDomainLoading(d, false));
    return;
  }
  if (stale()) {
    LogHelper.warn('[consumption] período mudou durante o fetch — abortando run obsoleta.');
    return;
  }
  const classified = window.STATE?.classified || {};

  // Domínios buscados em PARALELO: cada um resolve, aplica e renderiza de forma independente
  // (o spinner de um domínio some assim que o valor DELE chega, sem esperar os demais). O guard
  // de período obsoleto é reavaliado por domínio após o seu await.
  const enrichOne = async (d) => {
    const code = d.code;
    const domainDevices = [];
    for (const c of d.columns) domainDevices.push(...(classified[code]?.[c.key] || []));
    if (!domainDevices.length) return;

    let resolver;
    try {
      resolver = await fetchDomainValueResolver(code, domainDevices, period, token);
    } catch (err) {
      LogHelper.error(`[consumption] falha ao buscar valores de ${code}:`, err);
      toastError(`Falha ao carregar consumo de ${DOMAIN[code]?.name || code}.`);
      if (!stale()) setDomainLoading(d, false);
      return;
    }
    if (stale()) {
      LogHelper.warn(`[consumption] período mudou durante o fetch de ${code} — descartando run obsoleta.`);
      return;
    }

    // Join into the classified metas (resolver matches by slaveId+centralId, id fallback).
    const applied = window.MyIOLibrary.applyResolvedValues(domainDevices, resolver);
    domainDevices.forEach((it) => (it.dataLoading = false));

    // Re-feed grids + breakdown + KPIs with the enriched values.
    renderDomain(d);
    LogHelper.log(
      `[consumption] ${code}: ${applied}/${domainDevices.length} devices com valor (API retornou ${resolver.size} linhas)`
    );
  };
  await Promise.all(
    _classificationTree.domains.map((d) =>
      enrichOne(d).catch((err) => {
        LogHelper.error(`[consumption] erro ao aplicar valores de ${d.code}:`, err);
        if (!stale()) setDomainLoading(d, false);
      })
    )
  );
}

// ============================================================================
// Credentials Fetching
// ============================================================================
// Customer SERVER_SCOPE feature flags (never secrets) forwarded to the orchestrator / customerAttrs.
const CUSTOMER_FEATURE_ATTR_KEYS = [
  'showOfflineAlarms',
  'alarmNotificationsEnabled',
  'isInternalSupportRule',
  'tickets_enabled',
  'tickets_only_to_myio',
];

// Publish the feature flags: booleans on MyIOOrchestrator (what the alarm wiring and the lib
// AlarmNotificationTooltip read) and the raw values under MyIOUtils.customerAttrs (lower-cased
// keys, the shape extractCustomerAttributes uses) — without overriding datasource-provided values.
function applyCustomerFeatureAttrs(featureAttrs) {
  const fa = featureAttrs || {};
  const isTrue = (v) => v === true || String(v) === 'true';
  const o = window.MyIOOrchestrator;
  if (o) {
    o.showOfflineAlarms = isTrue(fa.showOfflineAlarms);
    o.alarmNotificationsEnabled = !(fa.alarmNotificationsEnabled === false || String(fa.alarmNotificationsEnabled) === 'false');
    o.isInternalSupportRule = isTrue(fa.isInternalSupportRule);
  }
  window.MyIOUtils.customerAttrs = window.MyIOUtils.customerAttrs || {};
  for (const [key, value] of Object.entries(fa)) {
    const k = key.toLowerCase();
    if (window.MyIOUtils.customerAttrs[k] === undefined) window.MyIOUtils.customerAttrs[k] = value;
  }
}

async function fetchCredentials(customerTbId) {
  // TB stores the JWT in localStorage('jwt_token'); ctx.http.getServerCredentials() is often empty
  // in the deployed widget runtime (it was missing the fallback here — the only call site that was).
  const jwt = self.ctx?.http?.getServerCredentials?.()?.token || localStorage.getItem('jwt_token');
  LogHelper.log(
    '[SERVER_SCOPE] fetchCredentials → customerTB_ID:', customerTbId || '(vazio)',
    '· THINGSBOARD_URL:', THINGSBOARD_URL || '(vazio)',
    '· JWT:', jwt ? '✅ presente' : '❌ ausente'
  );
  if (!customerTbId) {
    LogHelper.error('[SERVER_SCOPE] customerTB_ID ausente — chamada de atributos NÃO será feita.');
    return null;
  }
  if (!jwt) {
    LogHelper.error('[SERVER_SCOPE] JWT ausente (ctx.http.getServerCredentials + localStorage.jwt_token) — não é possível buscar atributos.');
    return null;
  }

  try {
    const url = `${THINGSBOARD_URL}/api/plugins/telemetry/CUSTOMER/${customerTbId}/values/attributes/SERVER_SCOPE`;
    LogHelper.log('[SERVER_SCOPE] GET', url);
    const response = await fetch(url, {
      headers: { 'X-Authorization': `Bearer ${jwt}` },
    });
    LogHelper.log('[SERVER_SCOPE] resposta:', response.status, response.ok ? 'OK' : 'FALHA');

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const attrs = await response.json();
    const get = (key) => attrs.find((a) => a.key === key)?.value;
    // Log WHICH keys resolved (presence only — never the secret values).
    const present = (Array.isArray(attrs) ? attrs : []).map((a) => a.key);
    LogHelper.log(
      '[SERVER_SCOPE] atributos recebidos:', present.length, '→', present.join(', ') || '(nenhum)'
    );
    const creds = {
      clientId: get('clientId') || '',
      clientSecret: get('clientSecret') || '',
      ingestionId: get('customerId') || '',
      gcdrCustomerId: get('gcdrCustomerId') || get('gcdrId') || '',
      gcdrTenantId: get('gcdrTenantId') || '',
      // RFC-0047: X-API-Key for the GCDR reads (entities/resolve, devices, customers).
      gcdrApiKey: get('gcdrApiKey') || '',
      // Non-secret feature flags the alarm / ticket wiring reads (parity with v-5.2.0 MAIN_VIEW,
      // which takes them from the same SERVER_SCOPE). Only keys that are present are copied.
      featureAttrs: {},
    };
    for (const key of CUSTOMER_FEATURE_ATTR_KEYS) {
      const v = get(key);
      if (v !== undefined && v !== null) creds.featureAttrs[key] = v;
    }
    LogHelper.log(
      '[SERVER_SCOPE] resolvido:',
      'gcdrApiKey', creds.gcdrApiKey ? '✅' : '❌',
      '· gcdrCustomerId', creds.gcdrCustomerId ? '✅' : '❌',
      '· gcdrTenantId', creds.gcdrTenantId ? '✅' : '❌',
      '· clientId', creds.clientId ? '✅' : '❌',
      '· clientSecret', creds.clientSecret ? '✅' : '❌'
    );
    return creds;
  } catch (err) {
    LogHelper.error('[SERVER_SCOPE] Failed to fetch credentials:', err);
    return null;
  }
}

// Ingestion clientId/clientSecret now live in the GCDR customer's `metadata`
// (no longer TB SERVER_SCOPE). GET ${gcdrApiBaseUrl}/customers/:id (X-API-Key)
// and read metadata.client_id / metadata.client_secret. Accepts the common
// envelope shapes ({...}, {data:{...}}, {items:[{...}]}) and snake/camel keys.
async function fetchGcdrCustomerCredentials(gcdrApiBaseUrl, gcdrCustomerId) {
  if (!gcdrApiBaseUrl || !gcdrCustomerId) {
    LogHelper.warn(
      '[RFC-0211-footer] gcdrApiBaseUrl/gcdrCustomerId ausentes — credenciais de ingestão não buscadas no GCDR.'
    );
    return null;
  }
  const apiKey =
    window.MyIOOrchestrator?.gcdrApiKey || window.MyIOUtils?.customerAttrs?.gcdrapikey || '';
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers['X-API-Key'] = apiKey;
    const url = `${gcdrApiBaseUrl}/customers/${encodeURIComponent(gcdrCustomerId)}`;
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json();
    const customer =
      body?.data || (Array.isArray(body?.items) ? body.items[0] : null) || body || {};
    const md = customer.metadata || {};
    const creds = {
      clientId: md.client_id || md.clientId || '',
      clientSecret: md.client_secret || md.clientSecret || '',
      ingestionId:
        md.ingestionId || md.ingestion_id || md.customerId || md.customer_id || '',
    };
    LogHelper.log(
      '[RFC-0211-footer] GCDR customer credentials:',
      creds.clientId ? 'clientId ok' : 'clientId AUSENTE',
      creds.clientSecret ? '· clientSecret ok' : '· clientSecret AUSENTE'
    );
    return creds;
  } catch (err) {
    LogHelper.error('[RFC-0211-footer] Failed to fetch GCDR customer credentials:', err);
    return null;
  }
}

// ============================================================================
// Alarms Pre-fetching (RFC-0180)
// ============================================================================
/**
 * RFC-0180: Pre-fetch all customer alarms so AlarmsTab can filter without a per-device call.
 * Runs non-blocking — result stored in window.MyIOOrchestrator.customerAlarms.
 */
async function _prefetchCustomerAlarms(gcdrCustomerId, gcdrTenantId, alarmsBaseUrl) {
  try {
    // Resolved key (widget setting alarmsApiKey → customer gcdrApiKey), see onInit.
    const ALARMS_API_KEY = window.MyIOOrchestrator?.alarmsApiKey || '';
    if (!ALARMS_API_KEY) {
      toastError(
        '[v5.4.0] Chave da API de alarmes ausente: configure Widget Settings → alarmsApiKey ou o atributo gcdrApiKey do customer.'
      );
      return;
    }
    // isInternalSupportRule (customer flag): internal-MYIO support alarms stay out of
    // customer-facing counts unless the flag is on — same query v-5.2.0 MAIN_VIEW sends.
    const internalRule = window.MyIOOrchestrator?.isInternalSupportRule === true;
    const url = `${alarmsBaseUrl}/alarms?state=OPEN,ACK,ESCALATED,SNOOZED&customerId=${encodeURIComponent(gcdrCustomerId)}&limit=100&isInternalSupportRule=${internalRule}`;
    const response = await fetch(url, {
      headers: {
        'X-API-Key': ALARMS_API_KEY,
        'X-Tenant-ID': gcdrTenantId || '',
        Accept: 'application/json',
      },
    });
    if (!response.ok) {
      LogHelper.warn('[MAIN] _prefetchCustomerAlarms failed:', response.status);
      return;
    }
    const json = await response.json();
    const alarms = Array.isArray(json.data) ? json.data : (json.items ?? json.data?.items ?? []);
    if (window.MyIOOrchestrator) window.MyIOOrchestrator.customerAlarms = alarms;
    LogHelper.log('[MAIN] RFC-0180: customerAlarms pre-fetched:', alarms.length, 'alarms');
    // RFC-0214: build the alarm orchestrator over the fresh data (dispatches myio:alarms-updated,
    // whose listener pushes the header badge).
    buildAlarmServiceOrchestrator();
  } catch (err) {
    LogHelper.warn('[MAIN] _prefetchCustomerAlarms error:', err);
    _headerInstance?.setAlarmBadge?.(0, { loading: false, configured: false });
  }
}

// ============================================================================
// RFC-0214: operational orchestrators + header buttons (🔔 alarm / 🎫 ticket / ✏️ annotation).
// The header-shopping component renders the buttons + badges; this controller builds the three
// window.*ServiceOrchestrator globals (parity with v-5.2.0's MAIN_VIEW) and pushes badges/filter.
// ============================================================================

// --- 🔔 Alarm: window.AlarmServiceOrchestrator (lib createAlarmServiceOrchestrator; RFC-0183) ---
// Snapshot of the previous refresh (id → alarm) for the RFC-0192/0193 new/closed diff.
// null = first load not done yet (the first build only seeds it — no toast).
let _lastKnownAlarmMap = null;

function buildAlarmServiceOrchestrator() {
  const lib = window.MyIOLibrary;
  if (!lib?.createAlarmServiceOrchestrator) {
    LogHelper.error('[RFC-0183] MyIOLibrary.createAlarmServiceOrchestrator indisponível — atualize a biblioteca.');
    return;
  }
  const orch = lib.createAlarmServiceOrchestrator(window.MyIOOrchestrator?.customerAlarms || [], {
    refresh: () => {
      const o = window.MyIOOrchestrator;
      return _prefetchCustomerAlarms(o?.gcdrCustomerId, o?.gcdrTenantId, o?.alarmsApiBaseUrl || '');
    },
  });
  window.AlarmServiceOrchestrator = orch;
  if (window.MyIOOrchestrator) window.MyIOOrchestrator.alarmsConfigured = true;

  // RFC-0192/0193: announce alarms opened / closed since the previous refresh.
  const diff = lib.diffAlarms(_lastKnownAlarmMap, orch.alarms);
  _lastKnownAlarmMap = diff.currentMap;
  notifyAlarmChanges(diff);

  // Notify subscribers that alarm data is fresh (grid badges, alarm view, AlarmsTab).
  // This is the ONLY place that dispatches it; the listener below only refreshes the badge,
  // so there is no build → event → build loop.
  window.dispatchEvent(
    new CustomEvent('myio:alarms-updated', { detail: { alarms: orch.alarms, count: orch.alarms.length } })
  );
}

// RFC-0192/0193: toast for alarms opened / closed between two refreshes (respects the
// alarmNotificationsEnabled customer flag, default on — parity with v-5.2.0).
function notifyAlarmChanges(diff) {
  if (window.MyIOOrchestrator?.alarmNotificationsEnabled === false) return;
  const toast = window.MyIOLibrary?.MyIOToast;
  if (!toast) return;
  const describe = (list, one, many) => {
    const first = list[0] || {};
    const title = first.title || first.alarmType || 'Alarme';
    const device = first.deviceName ? ` — ${first.deviceName}` : '';
    return list.length === 1 ? `${one}: ${title}${device}` : `${list.length} ${many} (${title}${device}…)`;
  };
  if (diff.added.length && toast.warning) {
    toast.warning(describe(diff.added, 'Novo alarme', 'novos alarmes'));
  }
  if (diff.closed.length) {
    (toast.success || toast.info || toast.warning)?.call(
      toast,
      describe(diff.closed, 'Alarme encerrado', 'alarmes encerrados')
    );
  }
}

function updateAlarmBadge() {
  // Same alarms as the bell filter and the alarm view (v-5.2.0 HEADER parity): only the devices
  // of this dashboard, and offline/connectivity alarms only when showOfflineAlarms is on.
  _headerInstance?.setAlarmBadge?.(visibleCustomerAlarms().length, { loading: false, configured: true });
}

// The bell's click (global alarm filter) is owned by the header component (globalFilters):
// it dispatches myio:global-alarm-filter, handled at module scope below (feedAllGrids).

// Bell hover panel toggles (notifications / offline alarms / internal support rule): the panel
// changes the in-memory flag and dispatches its event; this is the injected persistence — the
// same ThingsBoard call the v-5.2.0 HEADER makes, and only ever from that explicit user action.
const ALARM_SETTING_KEYS = ['alarmNotificationsEnabled', 'showOfflineAlarms', 'isInternalSupportRule'];
async function persistAlarmSetting(key, value) {
  if (!ALARM_SETTING_KEYS.includes(key)) return;
  const jwt = self.ctx?.http?.getServerCredentials?.()?.token || localStorage.getItem('jwt_token');
  const customerId = window.MyIOOrchestrator?.customerTB_ID;
  if (!jwt || !customerId || !THINGSBOARD_URL) {
    LogHelper.warn(`[alarms] ${key} não persistido (jwt / customerTB_ID / thingsboardUrl ausente).`);
    return;
  }
  try {
    const resp = await fetch(
      `${THINGSBOARD_URL}/api/plugins/telemetry/CUSTOMER/${customerId}/attributes/SERVER_SCOPE`,
      {
        method: 'POST',
        headers: { 'X-Authorization': `Bearer ${jwt}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: value === true }),
      }
    );
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  } catch (err) {
    LogHelper.warn(`[alarms] falha ao salvar ${key}:`, err);
  }
}

// "Regras de Alarmes": the alarm bundle map modal (bell panel footer and alarm view button).
function openAlarmRulesMap(themeMode) {
  const lib = window.MyIOLibrary;
  const o = window.MyIOOrchestrator || {};
  if (!lib?.openAlarmBundleMapModal || !o.customerTB_ID) return;
  lib.openAlarmBundleMapModal({
    customerTB_ID: o.customerTB_ID,
    gcdrTenantId: o.gcdrTenantId,
    gcdrApiBaseUrl: o.gcdrApiBaseUrl,
    themeMode: themeMode || _currentThemeMode,
    readOnly: !window.MyIOUtils.isFeatureVisible(['header', 'alarms', 'features', 'mapEdit']),
  });
}

// --- ✏️ Annotation: window.AnnotationServiceOrchestrator (lib; RFC-0203) ---
async function buildAnnotationOrchestrator(customerTbId) {
  const lib = window.MyIOLibrary;
  if (!lib?.buildAnnotationServiceOrchestrator) {
    _headerInstance?.setAnnotationBadge?.(0, { loading: false });
    return;
  }
  const jwt = self.ctx?.http?.getServerCredentials?.()?.token || localStorage.getItem('jwt_token');
  if (!jwt || !customerTbId) {
    LogHelper.warn('[RFC-0214] anotações: jwt/customerTB_ID ausentes — orquestrador não construído.');
    _headerInstance?.setAnnotationBadge?.(0, { loading: false });
    return;
  }
  try {
    const orch = await lib.buildAnnotationServiceOrchestrator({
      customerId: customerTbId,
      // Host do ThingsBoard vem das settings (thingsboardUrl); window.location.origin só
      // como fallback. No showcase o origin é o servidor estático → /api/customer/.../deviceInfos 404.
      tbHost: THINGSBOARD_URL || window.location.origin,
      jwt,
      logger: LogHelper,
    });
    window.AnnotationServiceOrchestrator = orch;
    if (window.MyIOOrchestrator) window.MyIOOrchestrator.annotationsConfigured = true;
    updateAnnotationBadge();
  } catch (err) {
    LogHelper.error('[RFC-0214] buildAnnotationServiceOrchestrator falhou:', err);
    _headerInstance?.setAnnotationBadge?.(0, { loading: false });
  }
}
function updateAnnotationBadge() {
  const o = window.AnnotationServiceOrchestrator;
  if (!o) return;
  _headerInstance?.setAnnotationBadge?.(o.getTotalCount?.() ?? 0, {
    pending: o.getPendingCount?.() ?? 0,
    overdue: o.getOverdueCount?.() ?? 0,
    loading: false,
  });
}
// The ✏️ click toggles the global annotation filter (header component, v-5.2.0 behaviour);
// the annotations panel opens on hover (wireHeaderHoverTooltips).

// --- 🎫 Ticket: window.TicketServiceOrchestrator (lib, gated; RFC-0198) ---
// Effective gate (lib resolveTicketsGate): tickets_enabled (default OFF) + tickets_only_to_myio
// (default ON) + user e-mail. Publishes MyIOUtils.ticketsEnabled / myio:tickets-gate-changed
// (v-5.2.0 contract) and shows / hides the header button. Re-evaluated once the e-mail is known.
function applyTicketsGate() {
  const lib = window.MyIOLibrary;
  const attrs = window.MyIOUtils?.customerAttrs || {};
  const enabled =
    !!window.MyIOUtils?.freshdeskApiKey &&
    lib?.resolveTicketsGate?.({
      ticketsEnabled: attrs.tickets_enabled,
      ticketsOnlyToMyio: attrs.tickets_only_to_myio,
      currentUserEmail: window.MyIOUtils?.currentUserEmail || '',
    })?.enabled === true;
  if (enabled !== _ticketsEnabled) {
    _ticketsEnabled = enabled;
    window.MyIOUtils.ticketsEnabled = enabled;
    _headerInstance?.setNotifButtonVisible?.('ticket', enabled);
    window.dispatchEvent(
      new CustomEvent('myio:tickets-gate-changed', { detail: { ticketsEnabled: enabled } })
    );
  }
  return enabled;
}

async function buildTicketOrchestrator(settings) {
  const lib = window.MyIOLibrary;
  const apiKey = settings.freshdeskApiKey || '';
  const domain = settings.freshdeskDomain || 'myiocom.freshdesk.com';
  if (window.MyIOUtils) {
    window.MyIOUtils.freshdeskApiKey = apiKey;
    window.MyIOUtils.freshdeskDomain = domain;
  }
  const gateOpen = applyTicketsGate();
  if (!lib?.buildTicketServiceOrchestrator || !lib?.FreshdeskClient || !apiKey) {
    _headerInstance?.setTicketBadge?.(0, { loading: false });
    return;
  }
  if (!gateOpen) {
    LogHelper.log('[RFC-0214] tickets desabilitados (tickets_enabled / tickets_only_to_myio).');
    _headerInstance?.setTicketBadge?.(0, { loading: false });
    return;
  }
  try {
    const jwt = localStorage.getItem('jwt_token') || '';
    window.TicketServiceOrchestrator = await lib.buildTicketServiceOrchestrator(
      domain,
      apiKey,
      lib.FreshdeskClient,
      jwt
        ? { tbBaseUrl: THINGSBOARD_URL || window.location.origin, jwtToken: jwt, identifierToTbId: new Map() }
        : undefined
    );
    updateTicketBadge();
  } catch (err) {
    LogHelper.error('[RFC-0214] buildTicketServiceOrchestrator falhou:', err);
    _headerInstance?.setTicketBadge?.(0, { loading: false, error: true });
  }
}
function updateTicketBadge() {
  const o = window.TicketServiceOrchestrator;
  if (!o) return;
  let total = 0;
  o.deviceTicketMap?.forEach((t) => {
    total += t.length;
  });
  _headerInstance?.setTicketBadge?.(total, { loading: false });
}
// Open a specific ticket's detail modal (shared by the button click and the hover-list rows).
function _openTicket(ticket) {
  const lib = window.MyIOLibrary;
  if (!ticket) {
    toastWarn('[RFC-0214] Nenhum chamado aberto.');
    return;
  }
  if (!lib?.createTicketDetailModal) {
    toastWarn('[RFC-0214] Detalhe de chamado indisponível nesta versão.');
    return;
  }
  try {
    lib
      .createTicketDetailModal({
        freshdeskDomain: window.MyIOUtils?.freshdeskDomain || 'myiocom.freshdesk.com',
        freshdeskApiKey: window.MyIOUtils?.freshdeskApiKey || '',
        ticket,
        onTicketCancelled: () => window.TicketServiceOrchestrator?.refresh?.().then(updateTicketBadge),
        onNoteAdded: () => window.TicketServiceOrchestrator?.refresh?.().then(updateTicketBadge),
      })
      .open();
  } catch (err) {
    LogHelper.error('[RFC-0214] createTicketDetailModal falhou:', err);
    toastWarn('[RFC-0214] Falha ao abrir o chamado.');
  }
}
// 🎫 click → new-ticket wizard (lib createNewTicketWizard, v-5.2.0 HEADER). The devices offered
// are the dashboard's own (STATE.itemsBase); a ticket's detail opens from the hover list rows.
function openNewTicket() {
  const lib = window.MyIOLibrary;
  if (window.MyIOUtils?.ticketsEnabled !== true) return;
  if (!lib?.createNewTicketWizard) {
    toastWarn('Abertura de chamado indisponível nesta versão da biblioteca.');
    return;
  }
  try {
    if (!_ticketWizard) {
      _ticketWizard = lib.createNewTicketWizard({
        freshdeskDomain: window.MyIOUtils?.freshdeskDomain || 'myiocom.freshdesk.com',
        freshdeskApiKey: window.MyIOUtils?.freshdeskApiKey || '',
        requesterEmail: window.MyIOUtils?.freshdeskRequesterEmail || '',
        getDevices: () =>
          (window.STATE?.itemsBase || []).map((d) => ({
            identifier: d.identifier || '',
            label: d.label || d.identifier || '',
            domain: d.domain,
            deviceProfile: d.deviceProfile || '',
          })),
      });
    }
    _headerNotifTooltips?.hide?.();
    _ticketWizard.open();
  } catch (err) {
    LogHelper.error('[RFC-0198] createNewTicketWizard falhou:', err);
    toastWarn('Falha ao abrir o novo chamado.');
  }
}

// ----------------------------------------------------------------------------
// RFC-0214: hover panels for the header notif buttons — lib attachHeaderShoppingNotifTooltips
// (src/components/header-shopping/notifTooltips.ts). The controller only supplies data sources:
//  - 🔔 alarm      → the rich AlarmNotificationTooltip when the lib exports it, else a summary;
//  - 🎫 ticket     → summary panel; a row click opens the ticket detail;
//  - ✏️ annotation → the lib's HeaderAnnotationsPanel (hover open / delayed hide).
// ----------------------------------------------------------------------------
let _headerNotifTooltips = null;
function wireHeaderHoverTooltips() {
  const root = _headerInstance?.element;
  const lib = window.MyIOLibrary;
  if (!root || !lib?.attachHeaderShoppingNotifTooltips) return;
  _headerNotifTooltips?.destroy?.();
  _headerNotifTooltips = lib.attachHeaderShoppingNotifTooltips({
    root,
    getAlarms: () => window.MyIOOrchestrator?.customerAlarms || [],
    getShowOfflineAlarms: () => window.MyIOOrchestrator?.showOfflineAlarms === true,
    getTickets: () => window.TicketServiceOrchestrator?.tickets || [],
    onTicketOpen: (ticket) => _openTicket(ticket),
    getAlarmTooltip: () => window.MyIOLibrary?.AlarmNotificationTooltip,
    getAnnotationsPanel: () => window.MyIOLibrary?.getHeaderAnnotationsPanel?.(),
    onPersistAlarmSetting: (key, value) => persistAlarmSetting(key, value),
    onOpenAlarmMap: () => openAlarmRulesMap(),
  });
}

// ============================================================================
// RFC-0199: window.MyIOAuthContext (GCDR RBAC) — lib bootstrapMyIOAuthContext.
// TENANT_ADMIN / MyIO super admin → allowAll; everyone else → GCDR assignments.
// Never throws and never blocks the dashboard; a missing context means "permissions unknown"
// (consumers use optional chaining), not an error.
// ============================================================================
async function initAuthContext({ gcdrCustomerId, gcdrTenantId, gcdrApiKey, gcdrApiBaseUrl }) {
  const lib = window.MyIOLibrary;
  if (!lib?.bootstrapMyIOAuthContext) {
    LogHelper.warn('[RFC-0199] bootstrapMyIOAuthContext indisponível na biblioteca — MyIOAuthContext não criado.');
    return;
  }
  const ctx = await lib.bootstrapMyIOAuthContext({
    gcdrApiBaseUrl,
    gcdrApiKey,
    gcdrTenantId,
    gcdrCustomerId,
    tbBaseUrl: THINGSBOARD_URL,
    jwtToken: self.ctx?.http?.getServerCredentials?.()?.token || localStorage.getItem('jwt_token') || '',
    currentUserEmail: window.MyIOUtils?.currentUserEmail || '',
    isSuperAdmin: window.MyIOUtils?.SuperAdmin === true,
    logger: LogHelper,
  });
  if (ctx) window.MyIOAuthContext = ctx;
}

// ============================================================================
// User Info Fetching
// ============================================================================
/**
 * Get user info from ThingsBoard context and update menu component
 */
async function fetchAndUpdateUserInfo() {
  // First try to get user from ThingsBoard widget context (fastest)
  const ctxUser = self.ctx?.currentUser;

  if (ctxUser) {
    const fullName =
      `${ctxUser.firstName || ''} ${ctxUser.lastName || ''}`.trim() || ctxUser.name || 'Usuário';
    const isAdmin = ctxUser.authority === 'TENANT_ADMIN' || window.MyIOUtils.SuperAdmin;

    // RFC-0171: Store currentUserEmail for use in Settings modal
    window.MyIOUtils.currentUserEmail = (ctxUser.email || '').toLowerCase().trim();

    if (_menuInstance) {
      _menuInstance.updateUserInfo({
        name: fullName,
        email: ctxUser.email || '',
        isAdmin: isAdmin,
      });
      LogHelper.log('Menu user info updated from context');
    }
    updateMenuShoppingName(); // RFC-0211-menu: refresh name (customerTitle may now be available)
    // If the context user carried an email, we're done. Otherwise fall through to the API fetch
    // below — TB's widget ctx.currentUser frequently omits the email, so the menu showed no email.
    if (ctxUser.email) return;
    LogHelper.log('ctxUser sem email — completando via /api/auth/user');
  }

  // Fallback: Fetch from API if context not available (or context lacked the email)
  const jwt = self.ctx?.http?.getServerCredentials?.()?.token || localStorage.getItem('jwt_token');
  if (!jwt) {
    LogHelper.warn('No JWT token for user info fetch');
    if (_menuInstance) {
      _menuInstance.updateUserInfo({ name: 'Usuário', email: '', isAdmin: false });
    }
    return;
  }

  try {
    const response = await fetch(`${THINGSBOARD_URL}/api/auth/user`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Authorization': `Bearer ${jwt}`,
      },
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const user = await response.json();
    const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || 'Usuário';

    // RFC-0171: Store currentUserEmail for use in Settings modal
    window.MyIOUtils.currentUserEmail = (user.email || '').toLowerCase().trim();
    // RFC-0215: refine SuperAdmin with the API-resolved email (onInit's quick check
    // saw ctx.currentUser, which frequently omits the email → SuperAdmin stuck false
    // and the settings hub would hide the MyIO-only options).
    window.MyIOUtils.SuperAdmin =
      window.MyIOUtils.currentUserEmail.includes('@myio.com.br') &&
      !window.MyIOUtils.currentUserEmail.includes('alarme');

    const isAdmin = user.authority === 'TENANT_ADMIN' || window.MyIOUtils.SuperAdmin;

    if (_menuInstance) {
      _menuInstance.updateUserInfo({
        name: fullName,
        email: user.email || '',
        isAdmin: isAdmin,
      });
      LogHelper.log('Menu user info updated from API');
    }
    if (user.customerTitle && !_shoppingName) _shoppingName = String(user.customerTitle).trim();
    updateMenuShoppingName(); // RFC-0211-menu: refresh name after API user resolve
  } catch (err) {
    LogHelper.error('Failed to fetch user info:', err);
    if (_menuInstance) {
      _menuInstance.updateUserInfo({ name: 'Usuário', email: '', isAdmin: false });
    }
  }
}

// ============================================================================
// Component Creation
// ============================================================================
/**
 * Handle menu collapse toggle - adds/removes menu-compact class on #myio-root
 */
function handleMenuCollapse(collapsed) {
  const root = document.getElementById('myio-root');
  if (!root) return;

  if (collapsed) {
    root.classList.add('menu-compact');
  } else {
    root.classList.remove('menu-compact');
  }
  LogHelper.log('Menu collapsed:', collapsed);
}

function createComponents() {
  const lib = window.MyIOLibrary;
  if (!lib) {
    LogHelper.error('MyIOLibrary not available');
    return;
  }

  const settings = self.ctx?.settings || {};

  // Create Menu with collapse handler
  const menuContainer = document.getElementById('menuContainer');
  if (menuContainer && lib.createMenuShoppingComponent) {
    _menuInstance = lib.createMenuShoppingComponent({
      container: menuContainer,
      // The floating collapse handle straddles the edge of the whole sidebar panel (v-5.2.0).
      collapseArrowAnchor: menuContainer.closest('.myio-sidebar') || menuContainer,
      themeMode: _currentThemeMode,
      // RFC-0047: menu tabs driven by the GCDR tree (ACTIVE domains only — the adapter already
      // dropped isActive:false roots). No hard-coded energy/water/temperature.
      configTemplate: {
        // Parity v-5.2.0 MENU: "Relatórios" entry (RFC-0181/0239) and theme toggle (RFC-0139).
        showReportsButton: typeof lib.openTreeReportsHub === 'function',
        showThemeToggle: true,
        initialDomain: _classificationTree?.domains?.[0]?.code || '',
        tabs: (_classificationTree?.domains || [])
          .map((d) => ({
            id: `tab-${d.code}`,
            domain: d.code,
            label: d.label || DOMAIN[d.code]?.name || d.code,
            icon: DOMAIN[d.code]?.icon || '•',
            enabled: true,
          }))
          // Alarm tab: only when alarms are configured and restrict_view (menu.alarms) allows it.
          .concat(
            alarmTabVisible()
              ? [
                  {
                    id: `tab-${ALARM_TAB}`,
                    domain: ALARM_TAB,
                    label: 'Alarmes',
                    icon: '🔔',
                    enabled: true,
                    featureKey: 'alarms',
                  },
                ]
              : []
          ),
      },
      // RFC-0233: the menu hides tabs / entries by restrict_view (['menu', <domain code>],
      // ['menu','reports'|'settings']) and re-applies on myio:feature-visibility-ready.
      isFeatureVisible: (path) => window.MyIOUtils.isFeatureVisible(path),
      // ED-1400: tab trail in the URL hash (#<domain code>); the menu reads and writes it.
      deepLink: true,
      themeStorageKey: lib.MENU_THEME_STORAGE_KEY,
      // Parity v-5.2.0 MENU handleLogout (confirm → TB logout → clear session → login page).
      logout: {
        tbBaseUrl: THINGSBOARD_URL,
        getJwt: () => self.ctx?.http?.getServerCredentials?.()?.token || localStorage.getItem('jwt_token'),
        onSessionCleared: () => window.MyIOOrchestrator?.invalidateCache?.('*'),
        onError: () => toastError('Erro ao fazer logout. Você será redirecionado para a tela de login.'),
      },
      onReportsClick: openReportsHub,
      // RFC-0211-menu: real shopping name instead of the "Trocar Shopping" placeholder
      shoppingName: resolveShoppingName(),
      onTabChange: (domain) => {
        LogHelper.log('Tab changed:', domain);
        switchContentState(domain);
      },
      onToggleCollapse: handleMenuCollapse,
      // RFC-0215: open the consolidated settings hub (parity v-5.2.0 RFC-0108)
      onSettingsClick: openSettingsHub,
      // RFC-0211-menu: shopping selector — emit event so a future picker can react
      onShoppingSelectorClick: () => {
        window.dispatchEvent(new CustomEvent('myio:shopping-selector-click'));
      },
    });
    // ED-1400: deep link read at load (v-5.2.0 MyIOUtils.getDeepLink contract).
    window.MyIOUtils.getDeepLink = () => _menuInstance?.getDeepLink?.() || null;
    LogHelper.log('Menu created with theme:', _currentThemeMode);
  }

  // Create Header
  const headerContainer = document.getElementById('headerContainer');
  if (headerContainer && lib.createHeaderShoppingComponent) {
    _headerInstance = lib.createHeaderShoppingComponent({
      container: headerContainer,
      themeMode: _currentThemeMode,
      credentials: _credentials,
      // showReportButton driven by the widget setting (default false, parity with v-5.2.0).
      configTemplate: {
        timezone: 'America/Sao_Paulo',
        showReportButton: window.MyIOUtils?.enableReportButton ?? false,
        // RFC-0214: operational buttons — alarm/ticket gated by config; annotation default-on.
        showAlarmButton: !!window.MyIOOrchestrator?.alarmsApiKey, // resolved key (setting → gcdrApiKey)
        showTicketButton: !!settings.freshdeskApiKey,
        showAnnotationButton: true,
        showDeviceStatusFilter: true,
      },
      // "Carregar" works for every domain of the GCDR tree (no fixed codes); on the alarm tab it
      // becomes the alarm date filter (myio:alarm-filter-change, consumed by the alarm view).
      loadableDomains: (_classificationTree?.domains || []).map((d) => d.code),
      alarmTab: ALARM_TAB,
      // Every domain is loaded at once here, so a tab change must not re-emit the period.
      emitPeriodOnDomainChange: false,
      // RFC-0233: restrict_view on the header buttons (['header','alarms'|'tickets'|'annotations']).
      isFeatureVisible: (path) => window.MyIOUtils.isFeatureVisible(path),
      // 🔔 / ✏️ clicks toggle the global filters in the header (v-5.2.0 HEADER rules); the
      // module-level listeners below re-feed the grids.
      globalFilters: {
        isAlarmsConfigured: () => window.MyIOOrchestrator?.alarmsConfigured === true,
        getVisibleAlarmCount: () => visibleCustomerAlarms().length,
        getAnnotationCount: () => window.AnnotationServiceOrchestrator?.getTotalCount?.() ?? 0,
      },
      // The header itself dispatches myio:update-date (handled at module scope) — nothing to add.
      onLoad: (period) => LogHelper.log('Load clicked, period:', period),
      onTicketClick: () => openNewTicket(),
    });
    // The tickets gate may already be known (it is re-evaluated when the user e-mail resolves).
    if (_ticketsEnabled !== null) _headerInstance.setNotifButtonVisible?.('ticket', _ticketsEnabled);
    LogHelper.log('Header created with theme:', _currentThemeMode);
  }

  // Create all domain sections + grids dynamically from the GCDR tree.
  createDomainSectionsAndGrids(lib);

  // Create Footer
  const footerContainer = document.getElementById('footerContainer');
  if (footerContainer && lib.createFooterComponent) {
    _footerInstance = lib.createFooterComponent({
      container: footerContainer,
      // The footer param is `theme` (FooterComponentParams); `themeMode` was silently ignored,
      // leaving the dock on its own default regardless of the dashboard theme.
      theme: _currentThemeMode,
      // Tab changes clear the selection for every domain of the GCDR tree (no fixed list).
      selectionDomains: (_classificationTree?.domains || []).map((d) => d.code),
      // RFC-0211-footer: ingestion token + API hosts the comparison modal needs (mirrors v-5.2.0 FOOTER)
      dataApiHost: DATA_API_HOST,
      chartsBaseUrl: CHARTS_BASE_URL || undefined,
      // v-5.2.0 FOOTER parity, all driven by the lib descriptors: measurement-aware values,
      // sum vs mean, which comparison modal opens, group / bare-id drops, dock scroll arrows.
      domainMap: DOMAIN,
      getMeasurementSettings: () => window.MyIOOrchestrator?.measurementDisplaySettings || null,
      resolveDevice: (id) => {
        const key = String(id || '');
        return (
          (window.STATE?.itemsBase || []).find((it) => String(it.id) === key || String(it.ingestionId) === key) ||
          null
        );
      },
      scrollArrows: true,
      tbBaseUrl: THINGSBOARD_URL || '',
      getIngestionTokenAsync: () => getIngestionBearer(),
      getIdealRange: (code) =>
        window.MyIOLibrary.resolveDomainIdealRange?.(window.MyIOUtils?.customerAttrs, DOMAIN[code]) || null,
      getCustomerName: () => resolveShoppingName() || '',
      // The comparison uses the period the header picked (same one the grids show).
      getDateRange: () =>
        _currentPeriod ? { start: _currentPeriod.startISO, end: _currentPeriod.endISO } : null,
      // Lazy build on first comparison: if the eager warm-up was skipped (creds
      // arrived late / absent at init), kick off a real toast-on-failure build now.
      getIngestionToken: () => {
        if (!_ingestionToken && !_ingestionTokenInFlight) {
          _ingestionTokenInFlight = buildIngestionToken().finally(() => {
            _ingestionTokenInFlight = null;
          });
        }
        return _ingestionToken || undefined;
      },
      // RFC-0211-footer: surface failures via toast instead of only console
      onError: (err) => {
        toastError(`Não foi possível abrir a comparação: ${err?.message || err}`);
      },
    });
    LogHelper.log('Footer created with theme:', _currentThemeMode);
  }
}

/**
 * Create all domain sections + grids dynamically from the GCDR classification tree.
 * No fixed domains/columns — one <section> per domain, one grid per column.
 */
// Tree columns → layout tracks. A stack (list of column keys, top to bottom) takes the place of
// its first column in tree order; keys the tree does not have are ignored.
function layoutTracks(columns, stacks) {
  const byKey = new Map((columns || []).map((c) => [c.key, c]));
  const stackOf = new Map();
  for (const keys of Array.isArray(stacks) ? stacks : []) {
    const members = (Array.isArray(keys) ? keys : []).map((k) => byKey.get(k)).filter(Boolean);
    if (members.length > 1) members.forEach((c) => stackOf.set(c.key, members));
  }
  const tracks = [];
  const placed = new Set();
  for (const col of columns || []) {
    if (placed.has(col.key)) continue;
    const members = stackOf.get(col.key) || [col];
    members.forEach((c) => placed.add(c.key));
    tracks.push(members);
  }
  return tracks;
}

function createDomainSectionsAndGrids(lib) {
  const root = document.getElementById('domainContentRoot');
  if (!root) return;
  root.innerHTML = '';
  _grids.clear();
  _infoInstances.clear();

  for (const d of _classificationTree?.domains || []) {
    const code = d.code;

    const section = document.createElement('div');
    section.setAttribute('data-content-state', `${code}_content`);
    section.className = 'myio-content-4col';
    section.style.display = 'none';
    // One track per layout column + the info panel. A fixed count in the stylesheet would push
    // the info panel to a second row, out of sight, for a domain with another number of columns.
    // Columns the domain descriptor stacks (DOMAIN[code].columnStacks) share one track.
    const tracks = layoutTracks(d.columns, DOMAIN[code]?.columnStacks);
    // The track count goes to the stylesheet as a variable (the template itself stays in CSS, so
    // the responsive rules keep working).
    section.style.setProperty('--myio-cols', String(tracks.length || 1));
    if (!lib.createTelemetryInfoShoppingComponent) section.classList.add('myio-no-info');
    root.appendChild(section);

    const hostOf = new Map();
    for (const track of tracks) {
      let host = section;
      if (track.length > 1) {
        host = document.createElement('div');
        host.className = 'myio-grid-stack';
        section.appendChild(host);
      }
      track.forEach((col) => hostOf.set(col.key, host));
    }

    for (const col of tracks.flat()) {
      const colEl = document.createElement('section');
      colEl.className = 'myio-grid-column';
      colEl.dataset.column = col.key;
      hostOf.get(col.key).appendChild(colEl);
      if (lib.createTelemetryGridShoppingComponent) {
        _grids.set(
          `${code}::${col.key}`,
          lib.createTelemetryGridShoppingComponent({
            container: colEl,
            domain: code,
            context: col.key,
            devices: [],
            themeMode: _currentThemeMode,
            labelWidget: col.label,
            debugActive: DEBUG_ACTIVE,
            ...gridCardWiring(code, col), // card actions, selection, drag-to-footer, grid parity (S8)
          })
        );
      }
    }

    if (lib.createTelemetryInfoShoppingComponent) {
      const infoEl = document.createElement('section');
      infoEl.className = 'myio-info-column';
      section.appendChild(infoEl);
      // Defer component creation until the section is shown (ensureInfoInstance) to avoid the 0x0 chart loop.
      _infoEls.set(code, infoEl);
    }
  }
  LogHelper.log('Domain sections + grids created:', _grids.size, 'grids');
}

// ============================================================================
// Alarm view (v-5.2.0 ALARM widget → lib createShoppingAlarmsView)
// ============================================================================
function alarmsConfigured() {
  const o = window.MyIOOrchestrator;
  return !!(o?.alarmsApiBaseUrl && o?.alarmsApiKey && o?.gcdrCustomerId);
}

// Parity v-5.2.0 MENU (RFC-0233): the alarm tab is hidden by restrict_view `menu.alarms`.
function alarmTabVisible() {
  return alarmsConfigured() && window.MyIOUtils.isFeatureVisible(['menu', 'alarms']);
}

function ensureAlarmsView() {
  if (_alarmsView) return _alarmsView;
  const lib = window.MyIOLibrary;
  const container = document.getElementById('alarmContentContainer');
  if (!container || !alarmsConfigured()) return null;
  if (!lib?.createShoppingAlarmsView) {
    LogHelper.error('[alarms] MyIOLibrary.createShoppingAlarmsView indisponível — atualize a biblioteca.');
    return null;
  }
  const orch = () => window.MyIOOrchestrator || {};
  try {
    _alarmsView = lib.createShoppingAlarmsView({
      container,
      themeMode: _currentThemeMode,
      alarmService: lib.AlarmService,
      createPanel: lib.createAlarmsNotificationsPanelComponent,
      alarmsApiBaseUrl: orch().alarmsApiBaseUrl,
      alarmsApiKey: orch().alarmsApiKey,
      gcdrApiBaseUrl: orch().gcdrApiBaseUrl,
      getCustomerId: () => orch().gcdrCustomerId || '',
      getPeriod: () => _currentPeriod,
      getUserEmail: () => window.MyIOUtils?.currentUserEmail || '',
      getDeviceNameMaps: () => [orch().gcdrDeviceNameMap],
      getKnownAlarms: () => window.AlarmServiceOrchestrator?.alarms || [],
      filterAlarms: (alarms) => orch().filterAlarmsToOrchestratedDevices?.(alarms) ?? alarms,
      refreshOrchestrator: () => window.AlarmServiceOrchestrator?.refresh?.(),
      openAlarmDetails: (alarm, themeMode) => lib.openAlarmDetailsModal?.(alarm, themeMode),
      onOpenRulesMap: lib.openAlarmBundleMapModal
        ? ({ themeMode }) => openAlarmRulesMap(themeMode)
        : undefined,
      logger: LogHelper,
    });
  } catch (err) {
    LogHelper.error('[alarms] falha ao montar a tela de alarmes:', err);
    toastError('Não foi possível abrir a tela de alarmes.');
  }
  return _alarmsView;
}

// RFC-0233: read the user's restrict_view once (fail-open) and announce it. Consumers read
// window.MyIOUtils.isFeatureVisible(path); S5 only applies it to the alarm tab / alarm actions.
async function loadFeatureVisibility() {
  const lib = window.MyIOLibrary;
  if (!lib?.fetchUserFeatureVisibility) return;
  const cu = self.ctx?.currentUser || {};
  window.MyIOUtils.featureVisibility = await lib.fetchUserFeatureVisibility({
    tbBaseUrl: THINGSBOARD_URL,
    jwtToken: self.ctx?.http?.getServerCredentials?.()?.token || localStorage.getItem('jwt_token') || '',
    userId: cu.userId || cu.id?.id || '',
    logger: LogHelper,
  });
  window.dispatchEvent(
    new CustomEvent('myio:feature-visibility-ready', {
      detail: { featureVisibility: window.MyIOUtils.featureVisibility, ts: Date.now() },
    })
  );
}

// ============================================================================
// Content State Switching
// ============================================================================
function switchContentState(domain) {
  // Content-state id = `${domainCode}_content` (sections generated dynamically) or 'alarm_content'.
  const targetState = `${domain}_content`;

  // Hide all states
  document.querySelectorAll('[data-content-state]').forEach((el) => {
    el.style.display = 'none';
  });

  // Show target state
  const targetEl = document.querySelector(`[data-content-state="${targetState}"]`);
  if (targetEl) {
    targetEl.style.display = 'grid';
    if (domain === ALARM_TAB) {
      // Already-mounted view refreshes on this event; the first activation mounts (and loads) it.
      window.dispatchEvent(new CustomEvent('myio:alarm-content-activated'));
      ensureAlarmsView();
    } else {
      ensureInfoInstance(domain); // create the info view now that its container has dimensions
    }
  }

  LogHelper.log('Switched content state to:', targetState);
  _activeTab = domain;
  publishDeviceStatusOptions(); // slider counts follow the open tab

  // Dispatch state change event
  window.dispatchEvent(
    new CustomEvent('myio:dashboard-state', {
      detail: { tab: domain },
    })
  );
}

// ============================================================================
// Extract Customer Attributes from datasource
// ============================================================================
function extractCustomerAttributes(data) {
  // Generic passthrough: stash every customer attribute under MyIOUtils.customerAttrs
  // (domain-specific consumers — e.g. limit ranges — read what they need from here).
  window.MyIOUtils.customerAttrs = window.MyIOUtils.customerAttrs || {};
  for (const row of data) {
    const alias = (row.datasource?.aliasName || '').toLowerCase();
    if (alias !== 'customer') continue;

    const keyName = (row.dataKey?.name || '').toLowerCase();
    const value = row.data?.[0]?.[1];
    if (value == null) continue;

    if (keyName === 'mapinstantaneouspower') {
      try {
        window.MyIOUtils.mapInstantaneousPower = typeof value === 'string' ? JSON.parse(value) : value;
      } catch {
        // Ignore parse errors - keep existing value
      }
    } else {
      window.MyIOUtils.customerAttrs[keyName] = value;
    }
  }
}

// ============================================================================
// Theme & Background Management
// ============================================================================

let _currentThemeMode = 'light';

/**
 * Apply background to page based on theme settings
 */
function applyBackgroundToPage(themeMode, settings) {
  const themeSettings = themeMode === 'dark' ? settings.darkMode : settings.lightMode;
  const backgroundType = themeSettings?.backgroundType || 'gradient';

  let backgroundStyle;
  if (backgroundType === 'image' && themeSettings?.backgroundUrl) {
    backgroundStyle = `url('${themeSettings.backgroundUrl}') center center / cover no-repeat fixed`;
  } else if (backgroundType === 'gradient' && themeSettings?.backgroundGradient) {
    backgroundStyle = themeSettings.backgroundGradient;
  } else {
    // Default to a light purple gradient for light mode, dark purple for dark
    if (themeMode === 'dark') {
      backgroundStyle =
        themeSettings?.backgroundColor || 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #1e1b4b 100%)';
    } else {
      backgroundStyle =
        themeSettings?.backgroundColor || 'linear-gradient(135deg, #ede9fe 0%, #ddd6fe 50%, #c4b5fd 100%)';
    }
  }

  // Apply to body
  document.body.style.background = backgroundStyle;

  // Apply to ThingsBoard dashboard containers
  const tbContainers = [
    '.tb-dashboard-page',
    '.tb-dashboard-page-content',
    '.tb-absolute-fill',
    '.mat-drawer-content',
    '.mat-sidenav-content',
    '.tb-dashboard-container',
    '.tb-widget-container',
    '.tb-widget',
    'tb-dashboard-state',
  ];

  tbContainers.forEach((selector) => {
    document.querySelectorAll(selector).forEach((el) => {
      el.style.background = 'transparent';
      el.style.backgroundColor = 'transparent';
    });
  });

  // Apply to #myio-root
  const myioRoot = document.getElementById('myio-root');
  if (myioRoot) {
    myioRoot.style.background = backgroundStyle;
    myioRoot.setAttribute('data-theme', themeMode);

    // Apply CSS variables from settings
    if (themeSettings) {
      if (themeSettings.panelColor) {
        myioRoot.style.setProperty('--myio-panel', themeSettings.panelColor);
      }
      if (themeSettings.borderColor) {
        myioRoot.style.setProperty('--myio-border', themeSettings.borderColor);
      }
      if (themeSettings.textColor) {
        myioRoot.style.setProperty('--myio-text', themeSettings.textColor);
      }
    }
  }

  LogHelper.log('Background applied:', { themeMode, backgroundType, backgroundStyle });
}

// Theme toggle lives in the menu component (RFC-0139): it dispatches myio:theme-change { mode }.
window.addEventListener('myio:theme-change', (e) => {
  const newMode = e.detail?.mode;
  if (newMode && newMode !== _currentThemeMode) {
    _currentThemeMode = newMode;
    window.MyIOUtils.currentTheme = newMode;
    const settings = self.ctx?.settings || {};
    applyBackgroundToPage(_currentThemeMode, settings);
  }
});

// Header date picker → re-fetch consumption for the chosen period and re-render.
// The header emits { period: { startISO, endISO, granularity } } (also tolerate a bare period).
window.addEventListener('myio:update-date', (e) => {
  const p = e.detail?.period || e.detail || {};
  if (!p.startISO || !p.endISO) return;
  _currentPeriod = { startISO: p.startISO, endISO: p.endISO };
  LogHelper.log('[consumption] período atualizado:', _currentPeriod.startISO, '→', _currentPeriod.endISO);
  enrichDomainValues(_currentPeriod).catch((err) =>
    LogHelper.error('[consumption] enrichment por período falhou:', err)
  );
});

// RFC-0214: refresh header badges when the orchestrators emit updates (and the filtered cards,
// when the matching header filter is on).
window.addEventListener('myio:alarms-updated', () => {
  updateAlarmBadge();
  if (_alarmFilterActive) feedAllGrids();
});
// The device index decides which alarms belong to this dashboard: count again once it is (re)built
// — only after the alarms arrived, so the bell keeps its loading state until then.
window.addEventListener('myio:orchestrated-devices-updated', () => {
  if (window.MyIOOrchestrator?.customerAlarms) updateAlarmBadge();
});
const onAnnotationsChanged = () => {
  updateAnnotationBadge();
  if (_annotationFilterActive) feedAllGrids();
};
window.addEventListener('myio:annotations-ready', onAnnotationsChanged);
window.addEventListener('myio:annotations-refreshed', onAnnotationsChanged);
window.addEventListener('myio:annotation-changed', onAnnotationsChanged);
window.addEventListener('myio:tickets-ready', () => updateTicketBadge());

// ── Header filters (v-5.2.0 HEADER → MAIN_VIEW / TELEMETRY contracts) ───────────────────────
// 🔔 click: only devices with a visible alarm.
window.addEventListener('myio:global-alarm-filter', (e) => {
  _alarmFilterActive = (e.detail?.mode || 'ativado') === 'apenas_ativados';
  _headerInstance?.setAlarmFilterActive?.(_alarmFilterActive);
  feedAllGrids();
});
// ✏️ click: only devices with a non-archived annotation. Echoed like the v-5.2.0 TELEMETRY does.
window.addEventListener('myio:global-annotation-filter', (e) => {
  const mode = e.detail?.mode || 'ativado';
  _annotationFilterActive = mode === 'apenas_com_anotacao';
  feedAllGrids();
  window.dispatchEvent(new CustomEvent('myio:telemetry-annotation-filter-changed', { detail: { mode } }));
});
// "Status Disp." slider: cards and totals of every domain follow the registry status.
window.addEventListener('myio:device-status-filter', (e) => {
  const value = e.detail?.value;
  const allowed = window.MyIOLibrary?.DEVICE_STATUS_FILTER_VALUES || [];
  if (!allowed.includes(value) || value === _deviceStatusFilter) return;
  _deviceStatusFilter = value;
  const filters = headerDeviceFilters();
  for (const d of _classificationTree?.domains || []) renderDomain(d, filters);
  publishDeviceStatusOptions();
});
// Bell panel toggles. "Mostrar offline" changes what counts as a visible alarm; the internal
// support rule changes what the Alarms API returns, so the alarms are fetched again.
window.addEventListener('myio:offline-alarms-toggle', () => {
  updateAlarmBadge();
  if (_alarmFilterActive) feedAllGrids();
});
window.addEventListener('myio:internal-support-rule-changed', () => {
  const o = window.MyIOOrchestrator;
  if (o?.gcdrCustomerId) _prefetchCustomerAlarms(o.gcdrCustomerId, o.gcdrTenantId, o.alarmsApiBaseUrl || '');
});
// A grid's filter modal left "apenas com alarmes" while the bell filter was on: stop narrowing
// the feed, or that grid's own choice ("todos" / "sem alarmes") would have nothing to show.
window.addEventListener('myio:telemetry-alarm-filter-changed', (e) => {
  if (!_alarmFilterActive || (e.detail?.mode || 'ativado') === 'apenas_ativados') return;
  _alarmFilterActive = false;
  feedAllGrids();
});
// v-5.2.0 contract (ED-1400): open a device's settings modal by its ThingsBoard id.
window.addEventListener('myio:open-device-settings', (e) => {
  const detail = e.detail;
  if (!detail || detail.handled || !detail.tbId) return;
  if (openDeviceSettingsById(detail.tbId)) detail.handled = true;
});

// ============================================================================
// Classification Tree (GCDR RFC-0047)
// ============================================================================
/**
 * Load the domain/column/profile tree from the GCDR entities registry and parse
 * it (via the lib adapter) into _classificationTree. The dashboard derives every
 * domain/column from this — no fallback, no hard-coded structure.
 */
async function fetchClassificationTree(gcdrApiBaseUrl, gcdrCustomerId) {
  if (!gcdrApiBaseUrl || !gcdrCustomerId) {
    toastError(
      '[MAIN_VIEW v5.4.0] gcdrApiBaseUrl/gcdrCustomerId ausentes — árvore de classificação não carregada.'
    );
    return;
  }
  if (!window.MyIOLibrary?.parseClassificationEntities) {
    toastError('[MAIN_VIEW v5.4.0] MyIOLibrary.parseClassificationEntities indisponível.');
    return;
  }
  try {
    const apiKey =
      window.MyIOOrchestrator?.gcdrApiKey || window.MyIOUtils?.customerAttrs?.gcdrapikey || '';
    const headers = { Accept: 'application/json' };
    if (apiKey) headers['X-API-Key'] = apiKey;
    const enc = encodeURIComponent(gcdrCustomerId);
    // RFC-0047: prefer /entities/resolve (effective taxonomy — system fallback when the customer
    // has no override). Some deployments (older prod) don't expose /resolve yet (404) → fall back
    // to the raw list endpoint, which returns the customer's own rows (works when the customer
    // already has its own tree). 401/403 are NOT a fallback case (that's the X-API-Key).
    const resolveUrl = `${gcdrApiBaseUrl}/entities/resolve?customerId=${enc}&deep=all`;
    const listUrl = `${gcdrApiBaseUrl}/entities?parentId=null&deep=all&customerId=${enc}`;
    let resp = await fetch(resolveUrl, { headers });
    let usedFallback = false;
    if (resp.status === 404) {
      LogHelper.warn('[classification] /entities/resolve 404 — usando fallback /entities?parentId=null');
      resp = await fetch(listUrl, { headers });
      usedFallback = true;
    }
    if (!resp.ok) throw new Error(`HTTP ${resp.status} (${usedFallback ? 'list' : 'resolve'})`);
    const json = await resp.json();
    // /resolve → { data: { source, version, roots } }; list → { data: [...] } | { data: { items } }.
    // The adapter handles all of these; normalize roots defensively for the current dist bundle.
    const treeInput = json?.data?.roots ? { items: json.data.roots } : json;
    _classificationTree = window.MyIOLibrary.parseClassificationEntities(treeInput);
    LogHelper.log(
      '[classification]', usedFallback ? 'list' : '/resolve',
      '· source:', json?.data?.source || '(n/a)',
      '· roots:', json?.data?.roots?.length ?? (Array.isArray(json?.data) ? json.data.length : '?')
    );
    if (!_classificationTree?.domains?.length) {
      toastError('[MAIN_VIEW v5.4.0] Árvore de classificação vazia no GCDR.');
    } else {
      LogHelper.log('Classification tree loaded:', _classificationTree.domains.length, 'domains');
    }
  } catch (err) {
    LogHelper.error('Failed to load classification tree:', err);
    toastError('[MAIN_VIEW v5.4.0] Falha ao carregar a árvore de classificação do GCDR.');
  }
}

/**
 * Load the customer's devices from the GCDR /devices endpoint (paginated). This is the
 * dashboard's device source — ThingsBoard is no longer queried for the device list.
 */
async function fetchDevices(gcdrApiBaseUrl, gcdrCustomerId) {
  if (!gcdrApiBaseUrl || !gcdrCustomerId) {
    toastError('[MAIN_VIEW v5.4.0] gcdrApiBaseUrl/gcdrCustomerId ausentes — devices não carregados.');
    return [];
  }
  const apiKey =
    window.MyIOOrchestrator?.gcdrApiKey || window.MyIOUtils?.customerAttrs?.gcdrapikey || '';
  const headers = { Accept: 'application/json' };
  if (apiKey) headers['X-API-Key'] = apiKey;

  const all = [];
  const limit = 500;
  let offset = 0;
  try {
    for (let guard = 0; guard < 1000; guard++) {
      const url = `${gcdrApiBaseUrl}/devices?customerId=${encodeURIComponent(gcdrCustomerId)}&limit=${limit}&offset=${offset}`;
      const resp = await fetch(url, { headers });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const items = json?.data?.items || [];
      all.push(...items);
      if (!json?.data?.pagination?.hasMore) break;
      offset += limit;
    }
    LogHelper.log('GCDR devices loaded:', all.length);
    return all;
  } catch (err) {
    LogHelper.error('Failed to load GCDR devices:', err);
    toastError('[MAIN_VIEW v5.4.0] Falha ao carregar a lista de devices do GCDR.');
    return [];
  }
}

// ============================================================================
// ThingsBoard Widget Lifecycle
// ============================================================================

// The null-customer placeholder TB uses for tenant scope ("no customer").
const TB_NULL_CUSTOMER = '13814000-1dd2-11b2-8080-808080808080';

/**
 * Resolve the customer's ThingsBoard id (key to the SERVER_SCOPE attributes):
 *   1) widget setting customerTB_ID;
 *   2) the logged-in user's customerId (customer dashboards);
 *   3) a CUSTOMER-typed datasource entity bound to the dashboard state.
 * Returns '' when none applies (e.g. a tenant admin with no selected customer).
 */
function resolveCustomerTbId(settings) {
  const fromSettings = (settings?.customerTB_ID || '').trim();
  if (fromSettings) return fromSettings;

  const cu = self.ctx?.currentUser || {};
  const cuId = typeof cu.customerId === 'object' ? cu.customerId?.id : cu.customerId;
  if (cuId && cuId !== TB_NULL_CUSTOMER) return String(cuId);

  for (const ds of self.ctx?.datasources || []) {
    if ((ds?.entityType || '').toUpperCase() === 'CUSTOMER' && ds.entityId) return String(ds.entityId);
  }
  return '';
}

self.onInit = async function () {
  LogHelper.log('onInit starting...');

  // Load the MyIO standard font (Nunito) before anything renders.
  injectNunitoFont();

  const settings = self.ctx?.settings || {};
  // customerTB_ID is the key to fetch the customer SERVER_SCOPE (gcdrApiKey, gcdrCustomerId, …).
  // Primary: widget setting. Fallback: the TB context (logged-in customer user, or the bound
  // datasource entity) — so a customer-facing dashboard works even without the explicit setting.
  // Without it, fetchCredentials never runs → no SERVER_SCOPE → GCDR calls 401.
  const customerTbId = resolveCustomerTbId(settings);
  window.MyIOUtils.customerTB_ID = customerTbId;
  // HARD STOP: customerTB_ID is the linchpin — without it there is no SERVER_SCOPE, hence no
  // gcdrApiKey/gcdrCustomerId, hence no tree/devices/consumption. Abort onInit with ONE clear
  // error instead of letting the flow degrade and emit a cascade of follow-up toasts.
  if (!customerTbId) {
    LogHelper.error('[MAIN_VIEW v5.4.0] customerTB_ID ausente — abortando onInit.');
    toastError(
      '[MAIN_VIEW v5.4.0] customerTB_ID não configurado. Defina o "Customer ThingsBoard ID" nas settings do widget (ou abra o dashboard como usuário do customer). O dashboard não pode carregar sem ele.'
    );
    return;
  }
  LogHelper.log('customerTB_ID resolvido:', customerTbId);
  showInitBusy();

  // RFC-0122: upgrade LogHelper to the lib's contextual logger; console LogHelper stays as fallback.
  if (window.MyIOLibrary?.createLogHelper) {
    Object.assign(
      LogHelper,
      window.MyIOLibrary.createLogHelper({ debugActive: DEBUG_ACTIVE, config: { widget: 'MAIN' } })
    );
  }
  window.MyIOUtils.LogHelper = LogHelper;

  // Domain map from the lib (single source); bootstrap codes stay as fallback.
  if (window.MyIOLibrary?.exportMapDomain) {
    DOMAIN = window.MyIOLibrary.exportMapDomain();
  }
  window.MyIOUtils.DOMAIN = DOMAIN;

  // Endpoints from widget settings (no hard-coded URLs); toast on misconfiguration.
  THINGSBOARD_URL = settings.thingsboardUrl || '';
  // DATA_API_HOST must carry the /api/v1 suffix (parity with v-5.2.0 getDataApiHost()):
  // buildMyioIngestionAuth appends '/auth' → '/api/v1/auth', and the footer/popup fetchers
  // strip /api/v1 themselves when they need the bare base. Normalize so the suffix is always
  // present whether the setting is entered with or without it (the old code STRIPPED it,
  // sending the auth call to '.../auth' instead of '.../api/v1/auth').
  const _rawDataApiHost = (settings.dataApiHost || '').replace(/\/+$/, '');
  DATA_API_HOST = _rawDataApiHost ? _rawDataApiHost.replace(/\/api\/v1$/, '') + '/api/v1' : '';
  window.MyIOUtils.DATA_API_HOST = DATA_API_HOST;
  if (!THINGSBOARD_URL) {
    toastError(
      '[MAIN_VIEW v5.4.0] thingsboardUrl não configurado nas settings do widget. Configure em Widget Settings → thingsboardUrl.'
    );
  }
  if (!DATA_API_HOST) {
    toastError(
      '[MAIN_VIEW v5.4.0] dataApiHost não configurado nas settings do widget. Configure em Widget Settings → dataApiHost.'
    );
  }

  // RFC-0233: restrict_view (USER SERVER_SCOPE) — starts now, awaited before the menu is built.
  const featureVisibilityReady = loadFeatureVisibility().catch((err) =>
    LogHelper.warn('[RFC-0233] restrict_view:', err)
  );

  // RFC-0211-footer: Charts SDK base URL from settings (parity with v-5.2.0). Empty → the lib
  // footer falls back to its own default (no URL literal in this controller).
  CHARTS_BASE_URL = settings.chartsBaseUrl || '';

  // Apply initial theme and background
  // RFC-0139: the theme the user picked with the menu toggle (kept in the browser) wins over the default.
  _currentThemeMode =
    window.MyIOLibrary?.readStoredMenuThemeMode?.() || settings.defaultThemeMode || 'light';
  window.MyIOUtils.currentTheme = _currentThemeMode;
  LogHelper.log(
    'Initial theme mode from settings:',
    _currentThemeMode,
    '(settings.defaultThemeMode:',
    settings.defaultThemeMode,
    ')'
  );
  applyBackgroundToPage(_currentThemeMode, settings);

  // RFC-0144: Load annotations onboarding setting
  const enableAnnotationsOnboarding = settings.enableAnnotationsOnboarding ?? false;
  window.MyIOUtils.enableAnnotationsOnboarding = enableAnnotationsOnboarding;
  LogHelper.log('RFC-0144: enableAnnotationsOnboarding:', enableAnnotationsOnboarding);

  // Parity v-5.2.0: report button in the header is hidden by default; the setting enables it.
  const enableReportButton = settings.enableReportButton ?? false;
  window.MyIOUtils.enableReportButton = enableReportButton;
  LogHelper.log('enableReportButton:', enableReportButton);

  // RFC-0178: Alarms API config from settings (no hard-coded URLs; toast on misconfiguration)
  const alarmsApiBaseUrl = settings.alarmsApiBaseUrl || '';
  if (!alarmsApiBaseUrl) {
    toastError(
      '[MAIN_VIEW v5.4.0] alarmsApiBaseUrl não configurado nas settings do widget. Configure em Widget Settings → alarmsApiBaseUrl.'
    );
  }
  // Widget setting; when empty the customer's gcdrApiKey is used (resolved after SERVER_SCOPE, below).
  const alarmsApiKey = settings.alarmsApiKey || '';

  // RFC-0180: GCDR IDs — primary from widget settings, fallback from TB attrs below
  let gcdrCustomerId = settings.gcdrCustomerId || '';
  let gcdrTenantId = settings.gcdrTenantId || '';
  const gcdrApiBaseUrl = settings.gcdrApiBaseUrl || '';
  if (!gcdrApiBaseUrl) {
    toastError(
      '[MAIN_VIEW v5.4.0] gcdrApiBaseUrl não configurado nas settings do widget. Configure em Widget Settings → gcdrApiBaseUrl.'
    );
  }

  // Detect SuperAdmin from context (quick check; currentUserEmail refined later via fetchAndUpdateUserInfo)
  const userEmail = self.ctx?.currentUser?.email || '';
  window.MyIOUtils.SuperAdmin = userEmail.includes('@myio.com.br') && !userEmail.includes('alarme');
  if (userEmail) window.MyIOUtils.currentUserEmail = userEmail.toLowerCase().trim();

  // RFC-0051.2: Expose orchestrator stub IMMEDIATELY before createComponents()
  // so TELEMETRY grids and Settings modal can reference it during initialization
  if (!window.MyIOOrchestrator) {
    window.MyIOOrchestrator = {
      isReady: false,
      customerTB_ID: customerTbId,
      alarmsApiBaseUrl: alarmsApiBaseUrl,
      alarmsApiKey: alarmsApiKey,
      gcdrCustomerId: gcdrCustomerId,
      gcdrTenantId: gcdrTenantId,
      gcdrApiBaseUrl: gcdrApiBaseUrl,
      customerAlarms: null,
      getCurrentPeriod: () => null,
      getCredentials: () => null,
      setCredentials: async (_customerId, _clientId, _clientSecret) => {
        LogHelper.warn('[MAIN] setCredentials called before orchestrator is ready');
      },
      tokenManager: {
        setToken: (_key, _token) => {
          LogHelper.warn('[MAIN] tokenManager.setToken called before orchestrator is ready');
        },
      },
      inFlight: {},
    };
    LogHelper.log('[MAIN] MyIOOrchestrator stub created');
  } else {
    // Orchestrator already exists (e.g. from another widget) — update relevant fields
    window.MyIOOrchestrator.customerTB_ID = customerTbId;
    window.MyIOOrchestrator.alarmsApiBaseUrl = alarmsApiBaseUrl;
    window.MyIOOrchestrator.alarmsApiKey = alarmsApiKey;
  }

  // Fetch credentials (TB SERVER_SCOPE) — still the source for the GCDR id/tenant
  // fallback and the ingestion customerId. clientId/clientSecret were MOVED to the
  // GCDR customer metadata (see below); SERVER_SCOPE values, if any, are only a fallback.
  // customerTbId is guaranteed non-empty here (onInit aborts above otherwise).
  LogHelper.log('[SERVER_SCOPE] iniciando busca de atributos do customer', customerTbId, '…');
  _credentials = await fetchCredentials(customerTbId);
  if (_credentials) {
    LogHelper.log('Credentials fetched (TB SERVER_SCOPE)');

    // RFC-0180: Fallback GCDR IDs from TB attrs when not set in widget settings
    if (!gcdrCustomerId) gcdrCustomerId = _credentials.gcdrCustomerId || '';
    if (!gcdrTenantId) gcdrTenantId = _credentials.gcdrTenantId || '';
    applyCustomerFeatureAttrs(_credentials.featureAttrs);
  } else {
    LogHelper.error('[SERVER_SCOPE] fetchCredentials retornou null — atributos do customer NÃO carregados (ver logs acima).');
  }

  // RFC-0047: publish the GCDR X-API-Key BEFORE any GCDR fetch (resolve/devices/customers read
  // MyIOOrchestrator.gcdrApiKey first). Sources, in order: widget settings → SERVER_SCOPE attr →
  // customerAttrs.gcdrapikey (set by the showcase seed and by onDataUpdated's customer-attr
  // extraction). Without this the onInit fetches run with an empty key → 401.
  window.MyIOUtils.customerAttrs = window.MyIOUtils.customerAttrs || {};
  const _gcdrApiKey =
    settings.gcdrApiKey || _credentials?.gcdrApiKey || window.MyIOUtils.customerAttrs.gcdrapikey || '';
  if (window.MyIOOrchestrator) window.MyIOOrchestrator.gcdrApiKey = _gcdrApiKey;
  if (_gcdrApiKey) window.MyIOUtils.customerAttrs.gcdrapikey = _gcdrApiKey;
  if (!_gcdrApiKey) {
    toastError(
      '[MAIN_VIEW v5.4.0] gcdrApiKey ausente (settings + SERVER_SCOPE + customerAttrs). As chamadas GCDR retornarão 401.'
    );
  }

  // Alarms API key — the ONE resolution point: widget setting alarmsApiKey, else the customer's
  // gcdrApiKey (what v-5.2.0 uses). The prefetch, the header bell, the alarm tab and the alarm
  // view all read MyIOOrchestrator.alarmsApiKey.
  const resolvedAlarmsApiKey = alarmsApiKey || _gcdrApiKey;
  if (window.MyIOOrchestrator) window.MyIOOrchestrator.alarmsApiKey = resolvedAlarmsApiKey;
  if (!resolvedAlarmsApiKey) {
    toastError(
      '[MAIN_VIEW v5.4.0] Chave da API de alarmes ausente: configure Widget Settings → alarmsApiKey ou o atributo gcdrApiKey do customer.'
    );
  }

  // Ingestion clientId/clientSecret: SERVER_SCOPE is the working source; GCDR customer metadata
  // (RFC-0211) is only an override. We hit GCDR /customers ONLY when SERVER_SCOPE didn't already
  // provide them — the dashboard's customer API key (gcdr_cust_*) is entities-read/resolve-only
  // and lacks `customers:read`, so calling it unconditionally just produces a noisy 401.
  const _haveIngestionCreds = !!(_credentials?.clientId && _credentials?.clientSecret);
  if (gcdrCustomerId && !_haveIngestionCreds) {
    LogHelper.log('[ingestion] clientId/secret ausentes no SERVER_SCOPE — tentando GCDR /customers metadata…');
    const gcdrCreds = await fetchGcdrCustomerCredentials(gcdrApiBaseUrl, gcdrCustomerId);
    if (gcdrCreds && (gcdrCreds.clientId || gcdrCreds.clientSecret || gcdrCreds.ingestionId)) {
      _credentials = {
        ...(_credentials || {}),
        clientId: gcdrCreds.clientId || _credentials?.clientId || '',
        clientSecret: gcdrCreds.clientSecret || _credentials?.clientSecret || '',
        ingestionId: gcdrCreds.ingestionId || _credentials?.ingestionId || '',
      };
    } else {
      toastError(
        '[MAIN_VIEW v5.4.0] Credenciais de ingestão (clientId/clientSecret) não encontradas: ausentes no SERVER_SCOPE e o GCDR /customers exige escopo customers:read (a key do customer não tem). Cadastre clientId/clientSecret no SERVER_SCOPE do customer ou use uma API key com customers:read.'
      );
    }
  } else if (_haveIngestionCreds) {
    LogHelper.log('[ingestion] clientId/secret obtidos do SERVER_SCOPE — GCDR /customers não é necessário.');
  }

  // Set credentials in orchestrator (after the GCDR merge so it carries the real creds)
  if (_credentials && window.MyIOOrchestrator?.setCredentials) {
    window.MyIOOrchestrator.setCredentials(
      _credentials.ingestionId,
      _credentials.clientId,
      _credentials.clientSecret
    );
  }

  // RFC-0211-footer: expose credentials to the lib (ComparisonHandler reads MyIOUtils.getCredentials)
  // and build the ingestion token used by the footer comparison modal.
  if (_credentials) {
    window.MyIOUtils.getCredentials = () => ({
      clientId: _credentials.clientId,
      clientSecret: _credentials.clientSecret,
      ingestionId: _credentials.ingestionId,
    });
    // Best-effort warm-up only — never toast here (creds may legitimately be
    // absent in mock/showcase). The footer builds on demand with error surfacing.
    await buildIngestionToken({ silent: true });
  }

  // RFC-0180: Publish final GCDR identifiers to orchestrator
  if (window.MyIOOrchestrator) {
    window.MyIOOrchestrator.gcdrCustomerId = gcdrCustomerId;
    window.MyIOOrchestrator.gcdrTenantId = gcdrTenantId;
    window.MyIOOrchestrator.gcdrApiBaseUrl = gcdrApiBaseUrl;
  }
  LogHelper.log('[MAIN] RFC-0180: gcdrCustomerId:', gcdrCustomerId || '(empty)');

  // RFC-0180: Pre-fetch all customer alarms (non-blocking)
  if (gcdrCustomerId) {
    _prefetchCustomerAlarms(gcdrCustomerId, gcdrTenantId, alarmsApiBaseUrl);
  }

  // Load the classification tree (domains → columns → deviceProfiles) from the GCDR registry.
  await fetchClassificationTree(gcdrApiBaseUrl, gcdrCustomerId);

  // Load the device list from the GCDR /devices endpoint — the device source (not ThingsBoard).
  _gcdrDevices = await fetchDevices(gcdrApiBaseUrl, gcdrCustomerId);

  // Create components (sections + grids are generated from the tree). The menu tabs depend on
  // restrict_view, so wait for it (already in flight; resolves to "nothing restricted" on failure).
  await featureVisibilityReady;
  createComponents();

  // RFC-0214: build the annotation + ticket orchestrators (async; push their badges when ready).
  // The alarm orchestrator builds via _prefetchCustomerAlarms's completion (above).
  buildAnnotationOrchestrator(customerTbId).catch((err) =>
    LogHelper.error('[RFC-0214] annotation orchestrator:', err)
  );
  buildTicketOrchestrator(settings).catch((err) =>
    LogHelper.error('[RFC-0214] ticket orchestrator:', err)
  );
  // RFC-0214: hover tooltips on the alarm/ticket buttons + the annotation panel.
  wireHeaderHoverTooltips();
  // RFC-0214: the alarm prefetch may have finished BEFORE the header existed (race) — its
  // updateAlarmBadge() was then a no-op and the bell spun forever. Seed the badge now.
  if (window.MyIOOrchestrator?.customerAlarms) {
    if (!window.AlarmServiceOrchestrator) buildAlarmServiceOrchestrator();
    updateAlarmBadge();
  }

  // Classify the GCDR devices → feed grids/info + dispatch per-domain summaries.
  processDataAndDispatchEvents();

  // Fetch real consumption (Data Apps API) for the default period (current month) and join
  // it into the cards. Non-blocking: cards render immediately (value 0), then fill in.
  _currentPeriod = defaultMonthPeriod();
  enrichDomainValues(_currentPeriod)
    .catch((err) => LogHelper.error('[consumption] enrichment inicial falhou:', err))
    .finally(hideInitBusy);

  // Fetch user info and update menu; then build the RBAC context (RFC-0199) — it needs the
  // resolved e-mail / SuperAdmin flag, which fetchAndUpdateUserInfo refines. Non-blocking.
  fetchAndUpdateUserInfo().finally(() => {
    // The refined e-mail / SuperAdmin flag also decides the taxonomy indicator and the tickets gate.
    pushTaxonomyIssues();
    const ticketsWereEnabled = _ticketsEnabled === true;
    if (applyTicketsGate() && !ticketsWereEnabled) {
      buildTicketOrchestrator(settings).catch((err) =>
        LogHelper.error('[RFC-0214] ticket orchestrator:', err)
      );
    }
    return initAuthContext({ gcdrCustomerId, gcdrTenantId, gcdrApiKey: _gcdrApiKey, gcdrApiBaseUrl });
  });

  // Show the initial tab: the menu's (deep link #<domain>, else first tab restrict_view allows),
  // falling back to the first tree domain. switchContentState also dispatches myio:dashboard-state
  // and lazily creates that domain's info view (avoids the 0x0 chart loop on hidden sections).
  setTimeout(() => {
    const first = _menuInstance?.getCurrentDomain?.() || _classificationTree?.domains?.[0]?.code;
    if (first) switchContentState(first);
    // ED-1400: `#<tab>&settings&<tbId>` at load opens that device's settings (once).
    openDeepLinkSettingsOnce();
  }, 200);

  LogHelper.log('onInit complete');
};

self.onDataUpdated = function () {
  // Devices come from GCDR (fetched in onInit), not the TB datasource. The TB datasource may still
  // carry customer-scope attributes, so extract those when present.
  const data = self.ctx?.data || [];
  if (data.length) extractCustomerAttributes(data);

  // Process the GCDR device list (once per cycle). Already done in onInit; this is a safety net.
  if (!_dataProcessedOnce) {
    processDataAndDispatchEvents();
  }
};

self.onResize = function () {
  // Components handle their own resize
};

self.onDestroy = function () {
  LogHelper.log('onDestroy');
  hideInitBusy();

  // Destroy main components
  _headerNotifTooltips?.destroy?.();
  _headerNotifTooltips = null;
  try {
    _reportsHubHandle?.close?.();
  } catch {
    /* hub already gone */
  }
  _reportsHubHandle = null;
  _alarmsView?.destroy?.();
  _alarmsView = null;
  _headerInstance?.destroy?.();
  _menuInstance?.destroy?.();
  _footerInstance?.destroy?.();

  // Destroy all dynamic grids + info instances
  for (const g of _grids.values()) g?.destroy?.();
  for (const i of _infoInstances.values()) i?.destroy?.();
  _grids.clear();
  _infoInstances.clear();

  try {
    _ticketWizard?.close?.();
  } catch {
    /* wizard already gone */
  }
  _ticketWizard = null;

  // Reset references
  _headerInstance = null;
  _menuInstance = null;
  _footerInstance = null;
};
