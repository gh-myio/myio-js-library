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
// v-5.2.0 MENU showSettingsModal (RFC-0108). Phase 1: hub + lib-backed options
// (temperature, contract, measurement, user-management, device-profile).
// Phase 2: the three custom SuperAdmin modals ported from v-5.2.0 MENU
// (integration, default-dashboard, client-config) — full 8-option parity.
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

function openTemperatureSettings() {
  const g = _settingsModalGuards();
  if (!g) return;
  if (typeof g.lib.openTemperatureSettingsModal !== 'function') {
    toastError('Componente de configuração de temperatura não disponível.');
    return;
  }
  g.lib.openTemperatureSettingsModal({
    token: g.jwtToken,
    customerId: g.customerId,
    customerName: resolveShoppingName() || 'Cliente',
    theme: 'light',
    isSuperAdmin: window.MyIOUtils?.SuperAdmin || false,
    onSave: (settings) => {
      LogHelper.log('Temperature settings saved:', settings);
      // Update in-memory clamp range when superadmin saves new values (parity v-5.2.0)
      if (settings.temperatureClampMin !== undefined && settings.temperatureClampMax !== undefined) {
        window.MyIOUtils.temperatureClampRange = {
          min: settings.temperatureClampMin,
          max: settings.temperatureClampMax,
        };
      }
      window.dispatchEvent(new CustomEvent('myio:temperature-settings-updated', { detail: settings }));
    },
    onClose: () => LogHelper.log('Temperature settings modal closed'),
  });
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

// ── RFC-0215 Phase 2: the three custom SuperAdmin modals ported from v-5.2.0
// MENU (integration, default-dashboard, client-config). Adaptations: user from
// self.ctx.currentUser; customerName via resolveShoppingName(); TB fetches
// prefixed with tbBaseUrl/THINGSBOARD_URL (never page origin); escHtml reuses
// _escapeHtmlHdr; ModalHeader read from window.MyIOLibrary. ─────────────────

function _escapeHtmlHdr(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// Shared context for the custom (TB-attribute-backed) modals.
function _customModalCtx() {
  const jwtToken =
    self.ctx?.http?.getServerCredentials?.()?.token || localStorage.getItem('jwt_token');
  if (!jwtToken) {
    toastError('Token não encontrado. Faça login novamente.');
    return null;
  }
  const user = self.ctx?.currentUser || {};
  const customerId =
    window.MyIOOrchestrator?.customerTB_ID || window.MyIOUtils?.customerTB_ID || user.customerId?.id;
  if (!customerId) {
    toastError('ID do cliente não encontrado.');
    return null;
  }
  const topWin = window.top || window;
  const topDoc = (() => {
    try {
      return topWin.document;
    } catch {
      return document;
    }
  })();
  return {
    topDoc,
    jwtToken,
    user,
    customerId,
    customerName: window.MyIOOrchestrator?.customerName || resolveShoppingName() || '',
    tbBase: self.ctx?.settings?.tbBaseUrl || THINGSBOARD_URL || '',
    authHeaders: { 'X-Authorization': `Bearer ${jwtToken}` },
  };
}

// ── RFC-0194 parity: Dashboard Padrão (apenas SuperAdmin MyIO) ───────────────
// Lê/salva customerDefaultDashboard (SERVER_SCOPE) com changelog auditável.
function openDefaultDashboardSettings() {
  const c = _customModalCtx();
  if (!c) return;
  const { topDoc, jwtToken, user, customerId, customerName, tbBase } = c;

  // ── CSS ──────────────────────────────────────────────────────────────────
  const STYLE_ID = 'myio-default-dashboard-styles';
  if (!topDoc.getElementById(STYLE_ID)) {
    const s = topDoc.createElement('style');
    s.id = STYLE_ID;
    s.textContent = `
      .mdd-overlay{position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .2s ease;font-family:Nunito,Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
      .mdd-overlay.show{opacity:1;pointer-events:auto}
      .mdd-bg{position:absolute;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(4px)}
      .mdd-card{position:relative;z-index:2;background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.28);width:min(1080px,95vw);max-height:90vh;display:flex;flex-direction:column;overflow:hidden;transform:translateY(12px) scale(.98);transition:transform .2s ease}
      .mdd-overlay.show .mdd-card{transform:translateY(0) scale(1)}
      /* Header: ModalHeader (RFC-0121) */
      .mdd-card.is-maximized{width:100vw!important;max-width:100vw!important;height:100vh!important;max-height:100vh!important;border-radius:0}
      .mdd-body{overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:14px;flex:1;min-height:0}
      .mdd-section{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
      .mdd-section-title{background:#F3ECF9;padding:8px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase}
      .mdd-no-config{margin:12px 14px;font-size:13px;color:#6B7280}
      .mdd-current{padding:12px 14px;display:flex;flex-direction:column;gap:3px}
      .mdd-current-name{font-size:14px;font-weight:600;color:#111827}
      .mdd-current-id{font-size:11px;font-family:monospace;color:#6B7280}
      .mdd-current-meta{font-size:12px;color:#9CA3AF;margin-top:2px}
      .mdd-search-row{display:flex;gap:8px;padding:12px 14px}
      .mdd-input{flex:1;border:1px solid #D1D5DB;border-radius:8px;padding:7px 10px;font-size:13px;color:#111827;outline:none;transition:border-color .15s;font-family:inherit}
      .mdd-input:focus{border-color:#7B2FF7;box-shadow:0 0 0 3px rgba(123,47,247,.12)}
      .mdd-results{max-height:200px;overflow-y:auto;padding:0 14px 12px}
      .mdd-result-item{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:8px;cursor:pointer;transition:background .12s}
      .mdd-result-item:hover{background:#F5F3FF}
      .mdd-result-item.selected{background:#EDE9FE;border:1px solid #C4B5FD}
      .mdd-result-name{font-size:13px;font-weight:500;color:#1F2937}
      .mdd-result-id{font-size:11px;font-family:monospace;color:#9CA3AF}
      .mdd-loading,.mdd-empty,.mdd-error{font-size:13px;color:#6B7280;text-align:center;padding:12px 0}
      .mdd-error{color:#DC2626}
      .mdd-btn{padding:7px 18px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:none;transition:all .15s;font-family:inherit}
      .mdd-btn-primary{background:#7B2FF7;color:#fff}.mdd-btn-primary:hover:not(:disabled){background:#6320d4}.mdd-btn-primary:disabled{background:#D1D5DB;color:#9CA3AF;cursor:not-allowed}
      .mdd-btn-secondary{background:#F3F4F6;color:#374151;border:1px solid #E5E7EB}.mdd-btn-secondary:hover{background:#E9EAEC}
      .mdd-btn-search{background:#6B7280;color:#fff}.mdd-btn-search:hover{background:#4B5563}
      .mdd-footer{display:flex;align-items:center;justify-content:flex-end;gap:10px;padding:14px 20px;border-top:1px solid #F3F4F6;flex-shrink:0}
      .mdd-selection-label{flex:1;font-size:12px;color:#5B2D8E;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .mdd-changelog{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
      .mdd-changelog summary{background:#F3ECF9;padding:8px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase;cursor:pointer;list-style:none;user-select:none}
      .mdd-changelog summary::after{content:' ▼';font-size:9px}.mdd-changelog[open] summary::after{content:' ▲';font-size:9px}
      .mdd-changelog-body{padding:12px 14px;display:flex;flex-direction:column;gap:10px;max-height:220px;overflow-y:auto}
      .mdd-log-entry{padding:8px 10px;background:#FAFAFA;border-radius:8px;border:1px solid #F3F4F6}
      .mdd-log-header{display:flex;align-items:center;gap:8px;margin-bottom:4px}
      .mdd-log-actor{font-size:12px;font-weight:600;color:#374151}
      .mdd-log-ts{font-size:11px;color:#9CA3AF;flex:1}
      .mdd-log-ver{font-size:10px;color:#7B2FF7;font-weight:600;background:#F5F3FF;padding:1px 6px;border-radius:4px}
      .mdd-log-change{font-size:12px;color:#4B5563}
    `;
    topDoc.head.appendChild(s);
  }

  // Remove modal existente
  const existing = topDoc.getElementById('myio-default-dashboard');
  if (existing) existing.remove();

  const currentCfg = window.MyIOOrchestrator?.defaultDashboardCfg || null;

  function renderCurrentState() {
    if (!currentCfg) return `<p class="mdd-no-config">Nenhum dashboard padrão configurado.</p>`;
    const last = currentCfg.changelog?.[0];
    const ts = last?.changedAt ? new Date(last.changedAt).toLocaleString('pt-BR') : '—';
    return `
      <div class="mdd-current">
        <div class="mdd-current-name">${currentCfg.dashboardName}</div>
        <div class="mdd-current-id">${currentCfg.dashboardId}</div>
        <div class="mdd-current-meta">Atualizado em ${ts}${last?.changedBy ? ` por ${last.changedBy.name}` : ''}</div>
      </div>`;
  }

  function renderChangelog() {
    const entries = currentCfg?.changelog;
    if (!entries?.length) return '';
    // Filtra entradas válidas (ignorar sentinels ou objetos malformados)
    const valid = entries.filter((e) => e && e.changedAt && e.next);
    if (!valid.length) return '';
    const rows = valid
      .map((e) => {
        const d = new Date(e.changedAt);
        const ts = isNaN(d.getTime()) ? e.changedAt : d.toLocaleString('pt-BR');
        const prev = e.previous?.dashboardName || '—';
        const next = e.next?.dashboardName || '—';
        return `
        <div class="mdd-log-entry">
          <div class="mdd-log-header">
            <span class="mdd-log-actor">${e.changedBy?.name || 'Desconhecido'}</span>
            <span class="mdd-log-ts">${ts}</span>
            <span class="mdd-log-ver">v${e.version || '?'}</span>
          </div>
          <div class="mdd-log-change">${prev} → ${next}</div>
        </div>`;
      })
      .join('');
    return `
      <details class="mdd-changelog">
        <summary>Histórico de Alterações (${valid.length})</summary>
        <div class="mdd-changelog-body">${rows}</div>
      </details>`;
  }

  // ── Modal ──────────────────────────────────────────────────────────────────
  const mddHeaderHtml =
    window.MyIOLibrary?.ModalHeader?.generateInlineHTML({
      icon: '🏠',
      title: `Dashboard Padrão${customerName ? ` — ${customerName}` : ''}`,
      modalId: 'mdd-modal',
      showThemeToggle: false,
      showMaximize: true,
      showClose: true,
      draggable: false,
    }) ??
    `<div style="padding:12px 20px;background:#3e1a7d;color:#fff;font-weight:600">🏠 Dashboard Padrão</div>`;

  const modal = topDoc.createElement('div');
  modal.id = 'myio-default-dashboard';
  modal.className = 'mdd-overlay';
  modal.innerHTML = `
    <div class="mdd-bg"></div>
    <div class="mdd-card">
      ${mddHeaderHtml}
      <div class="mdd-body">
        <div class="mdd-section">
          <div class="mdd-section-title">Configuração Atual</div>
          ${renderCurrentState()}
        </div>
        <div class="mdd-section">
          <div class="mdd-section-title">Alterar Dashboard</div>
          <div class="mdd-search-row">
            <input type="text" class="mdd-input" id="mdd-search-input" placeholder="Buscar por nome..." />
            <button class="mdd-btn mdd-btn-search" id="mdd-search-btn">Buscar</button>
          </div>
          <div id="mdd-results" class="mdd-results"></div>
        </div>
        ${renderChangelog()}
      </div>
      <div class="mdd-footer">
        <span id="mdd-selection-label" class="mdd-selection-label"></span>
        <button class="mdd-btn mdd-btn-secondary mdd-cancel-btn">Cancelar</button>
        <button class="mdd-btn mdd-btn-primary" id="mdd-save-btn" disabled>Salvar</button>
      </div>
    </div>
  `;

  topDoc.body.appendChild(modal);
  window.requestAnimationFrame(() => modal.classList.add('show'));

  let selectedDashboard = null;

  const escHandler = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  const closeModal = () => {
    topDoc.removeEventListener('keydown', escHandler);
    modal.classList.remove('show');
    setTimeout(() => modal.remove(), 200);
  };

  modal.querySelector('.mdd-bg').addEventListener('click', closeModal);
  modal.querySelector('.mdd-cancel-btn').addEventListener('click', closeModal);
  modal.querySelector('#mdd-modal-close')?.addEventListener('click', closeModal);
  modal.querySelector('#mdd-modal-maximize')?.addEventListener('click', () => {
    modal.querySelector('.mdd-card').classList.toggle('is-maximized');
  });
  topDoc.addEventListener('keydown', escHandler);

  // ── Busca de dashboards ───────────────────────────────────────────────────
  async function searchDashboards(query) {
    const resultsEl = modal.querySelector('#mdd-results');
    resultsEl.innerHTML = '<div class="mdd-loading">Buscando...</div>';
    try {
      const qs = `pageSize=20&page=0&sortProperty=title&sortOrder=ASC${query ? '&textSearch=' + encodeURIComponent(query) : ''}`;
      const res = await fetch(`${tbBase}/api/customer/${customerId}/dashboards?${qs}`, {
        headers: { 'X-Authorization': `Bearer ${jwtToken}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const items = json.data || [];
      if (!items.length) {
        resultsEl.innerHTML = '<div class="mdd-empty">Nenhum dashboard encontrado.</div>';
        return;
      }
      resultsEl.innerHTML = items
        .map(
          (d) => `
        <div class="mdd-result-item" data-id="${d.id.id}" data-title="${d.title}">
          <span class="mdd-result-name">${d.title}</span>
          <span class="mdd-result-id">${d.id.id}</span>
        </div>
      `
        )
        .join('');
      resultsEl.querySelectorAll('.mdd-result-item').forEach((item) => {
        item.addEventListener('click', () => {
          resultsEl.querySelectorAll('.mdd-result-item').forEach((i) => i.classList.remove('selected'));
          item.classList.add('selected');
          selectedDashboard = { id: item.dataset.id, title: item.dataset.title };
          modal.querySelector('#mdd-selection-label').textContent =
            `Selecionado: ${selectedDashboard.title}`;
          modal.querySelector('#mdd-save-btn').disabled = false;
        });
      });
    } catch (err) {
      resultsEl.innerHTML = `<div class="mdd-error">Erro ao buscar: ${err.message}</div>`;
    }
  }

  modal.querySelector('#mdd-search-btn').addEventListener('click', () => {
    searchDashboards(modal.querySelector('#mdd-search-input').value.trim());
  });
  modal.querySelector('#mdd-search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchDashboards(e.target.value.trim());
    }
  });

  // ── Salvar ────────────────────────────────────────────────────────────────
  modal.querySelector('#mdd-save-btn').addEventListener('click', async () => {
    if (!selectedDashboard) return;
    const saveBtn = modal.querySelector('#mdd-save-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Salvando...';
    try {
      const version = window.MyIOLibrary?.version || window.MyIOUtils?.version || '0.0.0';
      const now = new Date().toISOString();
      const currentUserName =
        [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || '';
      const newEntry = {
        changedAt: now,
        version,
        previous: currentCfg
          ? { dashboardId: currentCfg.dashboardId, dashboardName: currentCfg.dashboardName }
          : null,
        next: { dashboardId: selectedDashboard.id, dashboardName: selectedDashboard.title },
        changedBy: {
          userId: user?.id?.id || user?.userId || '',
          name: currentUserName,
          email: user?.email || window.MyIOUtils?.currentUserEmail || '',
        },
      };
      const newCfg = {
        dashboardName: selectedDashboard.title,
        dashboardId: selectedDashboard.id,
        updatedAt: now,
        changelog: [newEntry, ...(currentCfg?.changelog || [])],
      };
      const res = await fetch(
        `${tbBase}/api/plugins/telemetry/CUSTOMER/${customerId}/attributes/SERVER_SCOPE`,
        {
          method: 'POST',
          headers: { 'X-Authorization': `Bearer ${jwtToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ customerDefaultDashboard: newCfg }),
        }
      );
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}${errText ? ': ' + errText.slice(0, 120) : ''}`);
      }
      // Atualiza orquestrador em memória
      if (window.MyIOOrchestrator) {
        window.MyIOOrchestrator.defaultDashboardId = selectedDashboard.id;
        window.MyIOOrchestrator.defaultDashboardCfg = newCfg;
      }
      LogHelper.log('RFC-0194: customerDefaultDashboard salvo:', newCfg.dashboardName);
      closeModal();
    } catch (err) {
      LogHelper.error('RFC-0194: Erro ao salvar customerDefaultDashboard:', err);
      saveBtn.disabled = false;
      saveBtn.textContent = 'Salvar';
      toastError('Erro ao salvar: ' + err.message);
    }
  });

  // Busca inicial (sem filtro)
  searchDashboards('');

  LogHelper.log('RFC-0194: Default Dashboard settings modal opened');
}

// ── Setup de Integração (apenas MyIO) ────────────────────────────────────────
// Lê/salva integration_setup (SERVER_SCOPE) no customer do ThingsBoard.
// Schema v1.0.0 — seções: ingestion, gcdr, gateways (tb / ingestion / gcdr).
function openIntegrationSetupModal() {
  const c = _customModalCtx();
  if (!c) return;
  const { topDoc, user, customerId, tbBase, authHeaders } = c;

  // ── CSS ──────────────────────────────────────────────────────────────────
  const STYLE_ID = 'myio-integration-setup-styles';
  if (!topDoc.getElementById(STYLE_ID)) {
    const s = topDoc.createElement('style');
    s.id = STYLE_ID;
    s.textContent = `
      .myio-isetup{position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .2s ease;font-family:Nunito,Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
      .myio-isetup.show{opacity:1;pointer-events:auto}
      .myio-isetup__overlay{position:absolute;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(4px)}
      .myio-isetup__card{position:relative;z-index:2;background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.28);width:min(860px,97vw);max-height:92vh;display:flex;flex-direction:column;overflow:hidden;transform:translateY(12px) scale(.98);transition:transform .2s ease}
      .myio-isetup.show .myio-isetup__card{transform:translateY(0) scale(1)}
      /* Header: ModalHeader (RFC-0121) */
      .myio-isetup__card.is-maximized{width:100vw!important;max-width:100vw!important;height:100vh!important;max-height:100vh!important;border-radius:0}
      .myio-isetup__body{overflow-y:auto;padding:18px 20px;display:flex;flex-direction:column;gap:16px}
      .myio-isetup__loading{display:flex;align-items:center;justify-content:center;gap:10px;padding:40px 0;color:#6B7280;font-size:13px}
      .myio-isetup__spinner{width:20px;height:20px;border:2px solid #E9E0FA;border-top-color:#7B2FF7;border-radius:50%;animation:isetup-spin .7s linear infinite}
      @keyframes isetup-spin{to{transform:rotate(360deg)}}
      .myio-isetup__section{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
      .myio-isetup__section-title{background:#F3ECF9;padding:9px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase}
      .myio-isetup__fields{padding:14px;display:flex;flex-direction:column;gap:10px}
      .myio-isetup__row{display:grid;gap:8px}
      .myio-isetup__row--2{grid-template-columns:1fr 1fr}
      .myio-isetup__row--3{grid-template-columns:1fr 1fr 1fr}
      .myio-isetup__row--4{grid-template-columns:1fr 1fr 1fr 1fr}
      .myio-isetup__field{display:flex;flex-direction:column;gap:4px}
      .myio-isetup__label{font-size:11px;font-weight:600;color:#4B5563}
      .myio-isetup__label span{font-weight:400;color:#9CA3AF;margin-left:4px}
      .myio-isetup__input{border:1px solid #D1D5DB;border-radius:8px;padding:7px 10px;font-size:13px;color:#111827;outline:none;transition:border-color .15s,box-shadow .15s;font-family:inherit;width:100%;box-sizing:border-box}
      .myio-isetup__input:focus{border-color:#7B2FF7;box-shadow:0 0 0 3px rgba(123,47,247,.12)}
      .myio-isetup__input[readonly]{background:#F9FAFB;color:#6B7280;cursor:default}
      .myio-isetup__footer{display:flex;align-items:center;justify-content:flex-end;gap:10px;padding:14px 20px;border-top:1px solid #F3F4F6;flex-shrink:0}
      .myio-isetup__btn{padding:8px 20px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:none;transition:all .15s}
      .myio-isetup__btn--cancel{background:#F3F4F6;color:#374151}
      .myio-isetup__btn--cancel:hover{background:#E5E7EB}
      .myio-isetup__btn--save{background:linear-gradient(135deg,#3E1A7D,#6A2FC0);color:#fff}
      .myio-isetup__btn--save:hover{opacity:.9;transform:translateY(-1px)}
      .myio-isetup__btn--save:disabled{opacity:.5;cursor:not-allowed;transform:none}
      .myio-isetup__status{font-size:12px;margin-right:auto}
      .myio-isetup__status.ok{color:#059669}
      .myio-isetup__status.err{color:#DC2626}
      /* ── Gateway tabs ── */
      .myio-igw-tabs{display:flex;border-bottom:1px solid #E9E0FA;padding:0 2px}
      .myio-igw-tab{padding:8px 16px;font-size:11px;font-weight:700;cursor:pointer;border:none;background:none;color:#6B7280;border-bottom:2px solid transparent;margin-bottom:-1px;transition:all .15s;letter-spacing:.3px}
      .myio-igw-tab.active{color:#5B2D8E;border-bottom-color:#7B2FF7}
      .myio-igw-tab:hover:not(.active){color:#374151}
      .myio-igw-panel{display:none;flex-direction:column;gap:8px;padding:14px}
      .myio-igw-panel.active{display:flex}
      /* ── Gateway items ── */
      .myio-igw-item{border:1px solid #E9E0FA;border-radius:10px;overflow:hidden}
      .myio-igw-item__head{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#FAFAFA;cursor:pointer;user-select:none;gap:8px}
      .myio-igw-item__head:hover{background:#F3ECF9}
      .myio-igw-item__title{font-size:12px;font-weight:600;color:#374151;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .myio-igw-item__toggle{font-size:10px;color:#9CA3AF;flex-shrink:0}
      .myio-igw-item__del{background:none;border:none;color:#9CA3AF;cursor:pointer;font-size:18px;padding:0 2px;line-height:1;flex-shrink:0;transition:color .15s}
      .myio-igw-item__del:hover{color:#DC2626}
      .myio-igw-item__body{padding:12px;display:flex;flex-direction:column;gap:8px;background:#fff;border-top:1px solid #F3F4F6}
      .myio-igw-item__body.collapsed{display:none}
      .myio-igw-add{display:flex;align-items:center;justify-content:center;gap:6px;padding:9px;border:1.5px dashed #D1D5DB;border-radius:10px;background:none;cursor:pointer;color:#6B7280;font-size:12px;font-weight:600;width:100%;transition:all .15s}
      .myio-igw-add:hover{border-color:#7B2FF7;color:#5B2D8E;background:#F3ECF9}
      .myio-igw-pause{display:flex;align-items:center;gap:8px}
      .myio-igw-pause input[type=checkbox]{width:15px;height:15px;cursor:pointer;accent-color:#7B2FF7}
    `;
    topDoc.head.appendChild(s);
  }

  // ── Render modal imediatamente (loading state) ────────────────────────────
  const existing = topDoc.getElementById('myio-isetup');
  if (existing) existing.remove();

  const isetupHeaderHtml =
    window.MyIOLibrary?.ModalHeader?.generateInlineHTML({
      icon: '🔗',
      title: 'Setup de Integração',
      modalId: 'isetup-modal',
      showThemeToggle: false,
      showMaximize: true,
      showClose: true,
      draggable: false,
    }) ??
    `<div style="padding:8px 12px;background:#3e1a7d;color:#fff;font-weight:600;min-height:32px;display:flex;align-items:center">🔗 Setup de Integração</div>`;

  const modal = topDoc.createElement('div');
  modal.id = 'myio-isetup';
  modal.className = 'myio-isetup';
  modal.innerHTML = `
    <div class="myio-isetup__overlay"></div>
    <div class="myio-isetup__card">
      ${isetupHeaderHtml}
      <div class="myio-isetup__body">

        <div class="myio-isetup__loading" id="isetup-loading">
          <div class="myio-isetup__spinner"></div>
          Carregando configurações…
        </div>

        <div id="isetup-form" style="display:none">

          <!-- Seção 1: Ingestion -->
          <div class="myio-isetup__section">
            <div class="myio-isetup__section-title">1 · Ingestion</div>
            <div class="myio-isetup__fields">
              <div class="myio-isetup__row myio-isetup__row--3">
                <div class="myio-isetup__field">
                  <label class="myio-isetup__label">1.1 Ingestion ID <span>UUID</span></label>
                  <input class="myio-isetup__input" id="isetup-ingestionId" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
                </div>
                <div class="myio-isetup__field">
                  <label class="myio-isetup__label">1.2 Client ID</label>
                  <input class="myio-isetup__input" id="isetup-clientId" type="text" placeholder="client_id" />
                </div>
                <div class="myio-isetup__field">
                  <label class="myio-isetup__label">1.3 Client Secret <span>máx 256</span></label>
                  <input class="myio-isetup__input" id="isetup-clientSecret" type="password" maxlength="256" placeholder="••••••••" />
                </div>
              </div>
            </div>
          </div>

          <!-- Seção 2: GCDR -->
          <div class="myio-isetup__section">
            <div class="myio-isetup__section-title">2 · GCDR — Base Única</div>
            <div class="myio-isetup__fields">
              <div class="myio-isetup__row myio-isetup__row--2">
                <div class="myio-isetup__field">
                  <label class="myio-isetup__label">2.1 GCDR Customer ID <span>UUID</span></label>
                  <input class="myio-isetup__input" id="isetup-gcdrCustomerId" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
                </div>
                <div class="myio-isetup__field">
                  <label class="myio-isetup__label">2.2 GCDR API Key <span>máx 256</span></label>
                  <input class="myio-isetup__input" id="isetup-gcdrApiKey" type="password" maxlength="256" placeholder="••••••••" />
                </div>
              </div>
              <div class="myio-isetup__row myio-isetup__row--2">
                <div class="myio-isetup__field">
                  <label class="myio-isetup__label">2.3 GCDR Tenant ID <span>UUID</span></label>
                  <input class="myio-isetup__input" id="isetup-gcdrTenantId" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
                </div>
                <div class="myio-isetup__field">
                  <label class="myio-isetup__label">2.4 GCDR Synced At <span>readonly</span></label>
                  <input class="myio-isetup__input" id="isetup-gcdrSyncedAt" type="text" readonly placeholder="—" />
                </div>
              </div>
            </div>
          </div>

          <!-- Seção 3: Gateways / Centrais -->
          <div class="myio-isetup__section">
            <div class="myio-isetup__section-title">3 · Gateways / Centrais</div>
            <div class="myio-igw-tabs">
              <button class="myio-igw-tab active" data-gw-tab="tb">ThingsBoard</button>
              <button class="myio-igw-tab" data-gw-tab="ingestion">Ingestion</button>
              <button class="myio-igw-tab" data-gw-tab="gcdr">GCDR</button>
            </div>
            <div id="isetup-gw-tb"        class="myio-igw-panel active"></div>
            <div id="isetup-gw-ingestion"  class="myio-igw-panel"></div>
            <div id="isetup-gw-gcdr"       class="myio-igw-panel"></div>
          </div>

        </div><!-- /isetup-form -->

      </div><!-- /body -->
      <div class="myio-isetup__footer">
        <span class="myio-isetup__status" id="isetup-status"></span>
        <button class="myio-isetup__btn myio-isetup__btn--cancel" id="isetup-cancel">Cancelar</button>
        <button class="myio-isetup__btn myio-isetup__btn--save" id="isetup-save" disabled>Salvar</button>
      </div>
    </div>
  `;

  topDoc.body.appendChild(modal);
  window.requestAnimationFrame(() => modal.classList.add('show'));

  const escHandler = (ev) => {
    if (ev.key === 'Escape') closeModal();
  };
  const closeModal = () => {
    topDoc.removeEventListener('keydown', escHandler);
    modal.classList.remove('show');
    setTimeout(() => modal.remove(), 200);
  };

  modal.querySelector('.myio-isetup__overlay').addEventListener('click', closeModal);
  modal.querySelector('#isetup-modal-close')?.addEventListener('click', closeModal);
  modal.querySelector('#isetup-modal-maximize')?.addEventListener('click', () => {
    modal.querySelector('.myio-isetup__card').classList.toggle('is-maximized');
  });
  modal.querySelector('#isetup-cancel').addEventListener('click', closeModal);
  topDoc.addEventListener('keydown', escHandler);

  // ── Tab switching (gateways) ──────────────────────────────────────────────
  modal.querySelectorAll('.myio-igw-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      modal.querySelectorAll('.myio-igw-tab').forEach((t) => t.classList.remove('active'));
      modal.querySelectorAll('.myio-igw-panel').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      modal.querySelector('#isetup-gw-' + tab.dataset.gwTab).classList.add('active');
    });
  });

  // ── Gateway state & helpers ───────────────────────────────────────────────
  const _gwData = { tb: [], ingestion: [], gcdr: [] };

  const GW_DEFAULTS = {
    tb: () => ({ uuid: '', name: '', assetParent: '', mqtt: { clientId: '', userName: '', password: '' } }),
    ingestion: () => ({
      uuid: '',
      hardwareId: '',
      name: '',
      assetParent: '',
      legacyFetchInterval: 30000,
      energyFetchInterval: 300000,
      waterFetchInterval: 300000,
      temperatureFetchInterval: 60000,
      pauseGateway: false,
      lastEnergyFetch: null,
      lastWaterFetch: null,
      lastTemperatureFetch: null,
    }),
    gcdr: () => ({ uuid: '', name: '', assetParent: '', bundleVersion: '' }),
  };

  const fmtDate = (v) => {
    if (!v) return '';
    try {
      return new Date(v).toLocaleString('pt-BR');
    } catch {
      return String(v);
    }
  };
  const e = _escapeHtmlHdr;

  function makeGwItem(type, item, idx) {
    const title = e(item.name) || 'Gateway ' + (idx + 1);

    if (type === 'tb')
      return `
      <div class="myio-igw-item" data-gw-idx="${idx}">
        <div class="myio-igw-item__head">
          <span class="myio-igw-item__title">${title}</span>
          <span class="myio-igw-item__toggle">▼</span>
          <button class="myio-igw-item__del" data-gw-del="${idx}" title="Remover">×</button>
        </div>
        <div class="myio-igw-item__body">
          <div class="myio-isetup__row myio-isetup__row--2">
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">UUID</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="uuid" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value="${e(item.uuid)}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Name</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="name" type="text" placeholder="Gateway name" value="${e(item.name)}" />
            </div>
          </div>
          <div class="myio-isetup__field">
            <label class="myio-isetup__label">Asset Parent</label>
            <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="assetParent" type="text" placeholder="UUID or name" value="${e(item.assetParent)}" />
          </div>
          <div class="myio-isetup__row myio-isetup__row--3">
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">MQTT Client ID</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="mqtt.clientId" type="text" placeholder="client_id" value="${e(item.mqtt?.clientId ?? '')}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">MQTT User</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="mqtt.userName" type="text" placeholder="username" value="${e(item.mqtt?.userName ?? '')}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">MQTT Password</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="mqtt.password" type="password" placeholder="••••••••" value="${e(item.mqtt?.password ?? '')}" />
            </div>
          </div>
        </div>
      </div>`;

    if (type === 'ingestion')
      return `
      <div class="myio-igw-item" data-gw-idx="${idx}">
        <div class="myio-igw-item__head">
          <span class="myio-igw-item__title">${title}</span>
          <span class="myio-igw-item__toggle">▼</span>
          <button class="myio-igw-item__del" data-gw-del="${idx}" title="Remover">×</button>
        </div>
        <div class="myio-igw-item__body">
          <div class="myio-isetup__row myio-isetup__row--2">
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">UUID</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="uuid" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value="${e(item.uuid)}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Hardware ID</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="hardwareId" type="text" placeholder="hardware_id" value="${e(item.hardwareId)}" />
            </div>
          </div>
          <div class="myio-isetup__row myio-isetup__row--2">
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Name</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="name" type="text" placeholder="Gateway name" value="${e(item.name)}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Asset Parent</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="assetParent" type="text" placeholder="UUID or name" value="${e(item.assetParent)}" />
            </div>
          </div>
          <div class="myio-isetup__row myio-isetup__row--4">
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Legacy <span>ms</span></label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="legacyFetchInterval" type="number" min="0" step="1000" placeholder="30000" value="${item.legacyFetchInterval ?? 30000}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Energy <span>ms</span></label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="energyFetchInterval" type="number" min="0" step="1000" placeholder="300000" value="${item.energyFetchInterval ?? 300000}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Water <span>ms</span></label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="waterFetchInterval" type="number" min="0" step="1000" placeholder="300000" value="${item.waterFetchInterval ?? 300000}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Temp <span>ms</span></label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="temperatureFetchInterval" type="number" min="0" step="1000" placeholder="60000" value="${item.temperatureFetchInterval ?? 60000}" />
            </div>
          </div>
          <div class="myio-isetup__row myio-isetup__row--3">
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Last Energy Fetch <span>readonly</span></label>
              <input class="myio-isetup__input" type="text" readonly placeholder="—" value="${fmtDate(item.lastEnergyFetch)}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Last Water Fetch <span>readonly</span></label>
              <input class="myio-isetup__input" type="text" readonly placeholder="—" value="${fmtDate(item.lastWaterFetch)}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Last Temp Fetch <span>readonly</span></label>
              <input class="myio-isetup__input" type="text" readonly placeholder="—" value="${fmtDate(item.lastTemperatureFetch)}" />
            </div>
          </div>
          <div class="myio-igw-pause">
            <input type="checkbox" data-gw-idx="${idx}" data-gw-field="pauseGateway" id="isetup-pause-ing-${idx}" ${item.pauseGateway ? 'checked' : ''} />
            <label class="myio-isetup__label" for="isetup-pause-ing-${idx}" style="cursor:pointer;margin:0">Pause Gateway</label>
          </div>
        </div>
      </div>`;

    if (type === 'gcdr')
      return `
      <div class="myio-igw-item" data-gw-idx="${idx}">
        <div class="myio-igw-item__head">
          <span class="myio-igw-item__title">${title}</span>
          <span class="myio-igw-item__toggle">▼</span>
          <button class="myio-igw-item__del" data-gw-del="${idx}" title="Remover">×</button>
        </div>
        <div class="myio-igw-item__body">
          <div class="myio-isetup__row myio-isetup__row--2">
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">UUID</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="uuid" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value="${e(item.uuid)}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Name</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="name" type="text" placeholder="Gateway name" value="${e(item.name)}" />
            </div>
          </div>
          <div class="myio-isetup__row myio-isetup__row--2">
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Asset Parent</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="assetParent" type="text" placeholder="UUID or name" value="${e(item.assetParent)}" />
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Bundle Version</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="bundleVersion" type="text" placeholder="1.0.0" value="${e(item.bundleVersion)}" />
            </div>
          </div>
        </div>
      </div>`;

    return '';
  }

  function setNestedField(obj, path, value) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]]) cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  function renderGwList(type) {
    const panel = modal.querySelector('#isetup-gw-' + type);
    const items = _gwData[type];
    panel.innerHTML =
      items.map((item, idx) => makeGwItem(type, item, idx)).join('') +
      `<button class="myio-igw-add" data-gw-add="${type}">＋ Adicionar gateway</button>`;

    // Collapse toggle
    panel.querySelectorAll('.myio-igw-item__head').forEach((head) => {
      head.addEventListener('click', (ev) => {
        if (ev.target.closest('[data-gw-del]')) return;
        const body = head.nextElementSibling;
        const tog = head.querySelector('.myio-igw-item__toggle');
        const collapsed = body.classList.toggle('collapsed');
        if (tog) tog.textContent = collapsed ? '▶' : '▼';
      });
    });

    // Field input → update _gwData reactively
    panel.querySelectorAll('[data-gw-field]').forEach((input) => {
      input.addEventListener('input', () => {
        const idx = parseInt(input.dataset.gwIdx);
        const field = input.dataset.gwField;
        const val =
          input.type === 'checkbox'
            ? input.checked
            : input.type === 'number'
              ? Number(input.value)
              : input.value;
        setNestedField(_gwData[type][idx], field, val);
        // Update card title if name changed
        if (field === 'name') {
          const titleEl = panel.querySelector(`[data-gw-idx="${idx}"] .myio-igw-item__title`);
          if (titleEl) titleEl.textContent = input.value || 'Gateway ' + (idx + 1);
        }
      });
      // Checkbox change event
      if (input.type === 'checkbox') {
        input.addEventListener('change', () => {
          const idx = parseInt(input.dataset.gwIdx);
          const field = input.dataset.gwField;
          setNestedField(_gwData[type][idx], field, input.checked);
        });
      }
    });

    // Delete
    panel.querySelectorAll('[data-gw-del]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const idx = parseInt(btn.dataset.gwDel);
        _gwData[type].splice(idx, 1);
        renderGwList(type);
      });
    });

    // Add
    const addBtn = panel.querySelector('[data-gw-add]');
    if (addBtn)
      addBtn.addEventListener('click', () => {
        _gwData[type].push(GW_DEFAULTS[type]());
        renderGwList(type);
        // scroll last item into view
        const last = panel.querySelector('.myio-igw-item:last-of-type');
        if (last) last.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
  }

  // ── Fetch dados do customer (SERVER_SCOPE) ────────────────────────────────
  const EMPTY_DATA = {
    schema_version: '1.0.0',
    ingestion: { ingestionId: '', client_id: '', client_secret: '' },
    gcdr: { gcdrCustomerId: '', gcdrApiKey: '', gcdrTenantId: '', gcdrSyncedAt: null },
    gateways: { tb: [], ingestion: [], gcdr: [] },
  };
  let gcdrSyncedAt = null;

  fetch(
    `${tbBase}/api/plugins/telemetry/CUSTOMER/${customerId}/values/attributes/SERVER_SCOPE?keys=integration_setup`,
    { headers: authHeaders }
  )
    .then((res) => (res.ok ? res.json().catch(() => []) : []))
    .then((attrs) => {
      const attr = Array.isArray(attrs) ? attrs.find((a) => a.key === 'integration_setup') : null;
      const parsed = attr?.value
        ? typeof attr.value === 'string'
          ? JSON.parse(attr.value)
          : attr.value
        : {};

      const ing = { ...EMPTY_DATA.ingestion, ...(parsed.ingestion || {}) };
      const gcdr = { ...EMPTY_DATA.gcdr, ...(parsed.gcdr || {}) };
      const gw = parsed.gateways || EMPTY_DATA.gateways;
      gcdrSyncedAt = gcdr.gcdrSyncedAt;

      // Seções 1 e 2 — campos simples
      modal.querySelector('#isetup-ingestionId').value = ing.ingestionId;
      modal.querySelector('#isetup-clientId').value = ing.client_id;
      modal.querySelector('#isetup-clientSecret').value = ing.client_secret;
      modal.querySelector('#isetup-gcdrCustomerId').value = gcdr.gcdrCustomerId;
      modal.querySelector('#isetup-gcdrApiKey').value = gcdr.gcdrApiKey;
      modal.querySelector('#isetup-gcdrTenantId').value = gcdr.gcdrTenantId;
      modal.querySelector('#isetup-gcdrSyncedAt').value = fmtDate(gcdr.gcdrSyncedAt);

      // Seção 3 — gateways
      _gwData.tb = Array.isArray(gw.tb)
        ? gw.tb.map((i) => ({
            ...GW_DEFAULTS.tb(),
            ...i,
            mqtt: { ...GW_DEFAULTS.tb().mqtt, ...(i.mqtt || {}) },
          }))
        : [];
      _gwData.ingestion = Array.isArray(gw.ingestion)
        ? gw.ingestion.map((i) => ({ ...GW_DEFAULTS.ingestion(), ...i }))
        : [];
      _gwData.gcdr = Array.isArray(gw.gcdr) ? gw.gcdr.map((i) => ({ ...GW_DEFAULTS.gcdr(), ...i })) : [];

      renderGwList('tb');
      renderGwList('ingestion');
      renderGwList('gcdr');

      LogHelper.log('integration_setup loaded', { ing, gcdr, gw });
    })
    .catch((err) => {
      LogHelper.warn('Error loading integration_setup:', err);
      modal.querySelector('#isetup-status').textContent =
        'Aviso: não foi possível carregar dados existentes.';
      modal.querySelector('#isetup-status').className = 'myio-isetup__status err';
      // render empty lists so user can still add items
      renderGwList('tb');
      renderGwList('ingestion');
      renderGwList('gcdr');
    })
    .finally(() => {
      modal.querySelector('#isetup-loading').style.display = 'none';
      modal.querySelector('#isetup-form').style.display = 'flex';
      modal.querySelector('#isetup-form').style.flexDirection = 'column';
      modal.querySelector('#isetup-form').style.gap = '16px';
      modal.querySelector('#isetup-save').disabled = false;
    });

  // ── Save ─────────────────────────────────────────────────────────────────
  modal.querySelector('#isetup-save').addEventListener('click', async () => {
    const statusEl = modal.querySelector('#isetup-status');
    const saveBtn = modal.querySelector('#isetup-save');

    const payload = {
      schema_version: '1.0.0',
      updated_at: new Date().toISOString(),
      updated_by: window.MyIOUtils?.currentUserEmail || user?.email || 'unknown',
      ingestion: {
        ingestionId: modal.querySelector('#isetup-ingestionId').value.trim(),
        client_id: modal.querySelector('#isetup-clientId').value.trim(),
        client_secret: modal.querySelector('#isetup-clientSecret').value,
      },
      gcdr: {
        gcdrCustomerId: modal.querySelector('#isetup-gcdrCustomerId').value.trim(),
        gcdrApiKey: modal.querySelector('#isetup-gcdrApiKey').value,
        gcdrTenantId: modal.querySelector('#isetup-gcdrTenantId').value.trim(),
        gcdrSyncedAt: gcdrSyncedAt,
      },
      gateways: {
        tb: JSON.parse(JSON.stringify(_gwData.tb)),
        ingestion: JSON.parse(JSON.stringify(_gwData.ingestion)),
        gcdr: JSON.parse(JSON.stringify(_gwData.gcdr)),
      },
    };

    saveBtn.disabled = true;
    statusEl.textContent = 'Salvando…';
    statusEl.className = 'myio-isetup__status';

    try {
      const res = await fetch(`${tbBase}/api/plugins/telemetry/CUSTOMER/${customerId}/SERVER_SCOPE`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ integration_setup: payload }),
      });

      if (res.ok) {
        statusEl.textContent = '✓ Salvo com sucesso';
        statusEl.className = 'myio-isetup__status ok';
        window.dispatchEvent(new CustomEvent('myio:integration-setup-updated', { detail: payload }));
        setTimeout(closeModal, 1200);
      } else {
        const body = await res.text().catch(() => '');
        statusEl.textContent = `Erro ${res.status}${body ? ': ' + body.slice(0, 80) : ''}`;
        statusEl.className = 'myio-isetup__status err';
      }
    } catch (err) {
      statusEl.textContent = 'Erro de rede: ' + (err.message || err);
      statusEl.className = 'myio-isetup__status err';
    } finally {
      saveBtn.disabled = false;
    }
  });

  LogHelper.log('Integration setup modal opened for customer:', customerId);
}

// ── Configurações Cliente (apenas SuperAdmin MyIO) ───────────────────────────
// Lê/salva canShowDemandButtons, tickets_enabled, tickets_only_to_myio e
// master_admin_password (SERVER_SCOPE) no customer do ThingsBoard.
function openClientConfigModal() {
  const c = _customModalCtx();
  if (!c) return;
  const { topDoc, jwtToken, customerId, customerName, tbBase } = c;

  // ── CSS ──────────────────────────────────────────────────────────────────
  const STYLE_ID = 'myio-client-config-styles';
  if (!topDoc.getElementById(STYLE_ID)) {
    const s = topDoc.createElement('style');
    s.id = STYLE_ID;
    s.textContent = `
      .mcc-overlay{position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .2s ease;font-family:Nunito,Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
      .mcc-overlay.show{opacity:1;pointer-events:auto}
      .mcc-bg{position:absolute;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(4px)}
      .mcc-card{position:relative;z-index:2;background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.28);width:min(520px,95vw);display:flex;flex-direction:column;overflow:hidden;transform:translateY(12px) scale(.98);transition:transform .2s ease}
      .mcc-overlay.show .mcc-card{transform:translateY(0) scale(1)}
      .mcc-header{display:flex;align-items:center;justify-content:space-between;padding:10px 16px;background:#3e1a7d;color:#fff;min-height:36px}
      .mcc-header h3{margin:0;font-size:14px;font-weight:600;display:flex;align-items:center;gap:8px}
      .mcc-close{background:transparent;border:none;color:#fff;font-size:24px;line-height:1;cursor:pointer;padding:4px;border-radius:4px;transition:background .15s}
      .mcc-close:hover{background:rgba(255,255,255,.15)}
      .mcc-body{padding:20px;display:flex;flex-direction:column;gap:18px}
      .mcc-loading{display:flex;align-items:center;justify-content:center;gap:10px;padding:32px 0;color:#6B7280;font-size:13px}
      .mcc-spinner{width:18px;height:18px;border:2px solid #E9E0FA;border-top-color:#7B2FF7;border-radius:50%;animation:mcc-spin .7s linear infinite;flex-shrink:0}
      @keyframes mcc-spin{to{transform:rotate(360deg)}}
      .mcc-section{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
      .mcc-section-title{background:#F3ECF9;padding:8px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase}
      .mcc-field{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;gap:12px}
      .mcc-field + .mcc-field{border-top:1px solid #F3F4F6}
      .mcc-field-label{display:flex;flex-direction:column;gap:3px;min-width:0}
      .mcc-field-name{font-size:13px;font-weight:600;color:#1F2937}
      .mcc-field-desc{font-size:11px;color:#6B7280;line-height:1.3}
      .mcc-toggle{position:relative;width:42px;height:24px;flex-shrink:0}
      .mcc-toggle input{opacity:0;width:0;height:0;position:absolute}
      .mcc-toggle-track{position:absolute;inset:0;background:#D1D5DB;border-radius:24px;cursor:pointer;transition:background .2s}
      .mcc-toggle input:checked + .mcc-toggle-track{background:#7B2FF7}
      .mcc-toggle-thumb{position:absolute;top:3px;left:3px;width:18px;height:18px;background:#fff;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.2);transition:transform .2s;pointer-events:none}
      .mcc-toggle input:checked ~ .mcc-toggle-thumb{transform:translateX(18px)}
      .mcc-password-wrap{display:flex;gap:8px;align-items:center}
      .mcc-input{flex:1;padding:8px 10px;border:1px solid #D1D5DB;border-radius:8px;font-size:13px;color:#1F2937;outline:none;transition:border-color .15s}
      .mcc-input:focus{border-color:#7B2FF7;box-shadow:0 0 0 3px rgba(123,47,247,.1)}
      .mcc-footer{display:flex;justify-content:flex-end;gap:10px;padding:14px 20px;border-top:1px solid #F3F4F6}
      .mcc-btn{padding:8px 20px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;transition:all .15s;border:none}
      .mcc-btn-cancel{background:#F3F4F6;color:#374151}
      .mcc-btn-cancel:hover{background:#E5E7EB}
      .mcc-btn-save{background:#7B2FF7;color:#fff}
      .mcc-btn-save:hover:not(:disabled){background:#6a25e0}
      .mcc-btn-save:disabled{opacity:.5;cursor:not-allowed}
      .mcc-error{font-size:12px;color:#DC2626;padding:0 20px 12px;text-align:right}
    `;
    topDoc.head.appendChild(s);
  }

  // Remove modal anterior
  const existing = topDoc.getElementById('myio-client-config-modal');
  if (existing) existing.remove();

  const modal = topDoc.createElement('div');
  modal.id = 'myio-client-config-modal';
  modal.className = 'mcc-overlay';
  modal.innerHTML = `
    <div class="mcc-bg"></div>
    <div class="mcc-card">
      <div class="mcc-header">
        <h3>🏢 Configurações Cliente${customerName ? ` — ${customerName}` : ''}</h3>
        <button class="mcc-close" aria-label="Fechar">&times;</button>
      </div>
      <div class="mcc-body">
        <div class="mcc-loading">
          <span class="mcc-spinner"></span>
          Carregando configurações…
        </div>
      </div>
      <div class="mcc-footer" style="display:none">
        <button class="mcc-btn mcc-btn-cancel">Cancelar</button>
        <button class="mcc-btn mcc-btn-save" disabled>Salvar</button>
      </div>
    </div>
  `;
  topDoc.body.appendChild(modal);
  window.requestAnimationFrame(() => modal.classList.add('show'));

  const escHandler = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  const closeModal = () => {
    topDoc.removeEventListener('keydown', escHandler);
    modal.classList.remove('show');
    setTimeout(() => modal.remove(), 200);
  };
  modal.querySelector('.mcc-bg').addEventListener('click', closeModal);
  modal.querySelector('.mcc-close').addEventListener('click', closeModal);
  modal.querySelector('.mcc-btn-cancel').addEventListener('click', closeModal);
  topDoc.addEventListener('keydown', escHandler);

  // ── Carrega atributos atuais ──────────────────────────────────────────────
  const KEYS = ['canShowDemandButtons', 'tickets_enabled', 'tickets_only_to_myio', 'master_admin_password'];
  const fetchUrl = `${tbBase}/api/plugins/telemetry/CUSTOMER/${customerId}/values/attributes/SERVER_SCOPE?keys=${KEYS.join(',')}`;

  fetch(fetchUrl, { headers: { 'X-Authorization': `Bearer ${jwtToken}` } })
    .then((r) => (r.ok ? r.json().catch(() => []) : []))
    .then((attrs) => {
      const attrMap = {};
      if (Array.isArray(attrs))
        attrs.forEach((a) => {
          attrMap[a.key] = a.value;
        });

      const currentDemand = attrMap['canShowDemandButtons'] ?? null;
      const rawTickets = attrMap['tickets_enabled'];
      const currentTickets =
        rawTickets === true || rawTickets === 'true' || rawTickets === 1 || rawTickets === '1';
      const rawOnlyMyio = attrMap['tickets_only_to_myio'];
      // Default TRUE — only false when explicitly set to false/0/'false'/'0'
      const currentOnlyMyio = !(
        rawOnlyMyio === false ||
        rawOnlyMyio === 'false' ||
        rawOnlyMyio === 0 ||
        rawOnlyMyio === '0'
      );

      const body = modal.querySelector('.mcc-body');
      const footer = modal.querySelector('.mcc-footer');

      body.innerHTML = `
        <div class="mcc-section">
          <div class="mcc-section-title">Funcionalidades</div>
          <div class="mcc-field">
            <div class="mcc-field-label">
              <span class="mcc-field-name">Pico de Demanda / Telemetrias Instantâneas</span>
              <span class="mcc-field-desc">
                Exibe os botões de análise avançada no modal de energia.<br>
                <em>Atributo:</em> <code>canShowDemandButtons</code>
                ${currentDemand === null ? ' <span style="color:#F59E0B">(não definido — fallback: deviceProfile)</span>' : ''}
              </span>
            </div>
            <label class="mcc-toggle" title="canShowDemandButtons">
              <input type="checkbox" id="mcc-demand-toggle" ${currentDemand === true ? 'checked' : ''}>
              <span class="mcc-toggle-track"></span>
              <span class="mcc-toggle-thumb"></span>
            </label>
          </div>
          <div class="mcc-field">
            <div class="mcc-field-label">
              <span class="mcc-field-name">Módulo de Chamados (FreshDesk)</span>
              <span class="mcc-field-desc">
                Habilita a aba Chamados, o botão no HEADER e o badge nos devices.<br>
                <em>Atributo:</em> <code>tickets_enabled</code>
                ${rawTickets === undefined || rawTickets === null ? ' <span style="color:#F59E0B">(não definido — padrão: desabilitado)</span>' : ''}
              </span>
            </div>
            <label class="mcc-toggle" title="tickets_enabled">
              <input type="checkbox" id="mcc-tickets-toggle" ${currentTickets ? 'checked' : ''}>
              <span class="mcc-toggle-track"></span>
              <span class="mcc-toggle-thumb"></span>
            </label>
          </div>
          <div class="mcc-field" id="mcc-only-myio-row" style="${currentTickets ? '' : 'opacity:.4;pointer-events:none;'}">
            <div class="mcc-field-label" style="padding-left:12px;border-left:3px solid #E9E0FA;">
              <span class="mcc-field-name">Restringir apenas para @myio.com.br</span>
              <span class="mcc-field-desc">
                Se ativado, a feature de chamados fica visível apenas para usuários com e-mail <code>@myio.com.br</code>.<br>
                <em>Atributo:</em> <code>tickets_only_to_myio</code>
                ${rawOnlyMyio === undefined || rawOnlyMyio === null ? ' <span style="color:#F59E0B">(não definido — padrão: apenas @myio.com.br)</span>' : ''}
              </span>
            </div>
            <label class="mcc-toggle" title="tickets_only_to_myio">
              <input type="checkbox" id="mcc-only-myio-toggle" ${currentOnlyMyio ? 'checked' : ''} ${currentTickets ? '' : 'disabled'}>
              <span class="mcc-toggle-track"></span>
              <span class="mcc-toggle-thumb"></span>
            </label>
          </div>
        </div>
        <div class="mcc-section">
          <div class="mcc-section-title">Segurança</div>
          <div class="mcc-field">
            <div class="mcc-field-label">
              <span class="mcc-field-name">Senha Master Admin</span>
              <span class="mcc-field-desc">
                Senha exigida para ações administrativas sensíveis.<br>
                <em>Atributo:</em> <code>master_admin_password</code>
              </span>
            </div>
            <div class="mcc-password-wrap">
              <input type="password" id="mcc-password-input" class="mcc-input" placeholder="Nova senha…" autocomplete="new-password" style="width:180px">
            </div>
          </div>
        </div>
        <div class="mcc-error" id="mcc-error-msg" style="display:none"></div>
      `;

      footer.style.display = '';
      const saveBtn = footer.querySelector('.mcc-btn-save');

      // Habilita salvar ao detectar qualquer mudança
      const enableSave = () => {
        saveBtn.disabled = false;
      };
      modal.querySelector('#mcc-demand-toggle').addEventListener('change', enableSave);
      modal.querySelector('#mcc-tickets-toggle').addEventListener('change', (e) => {
        enableSave();
        const onlyMyioRow = modal.querySelector('#mcc-only-myio-row');
        const onlyMyioToggle = modal.querySelector('#mcc-only-myio-toggle');
        const on = e.target.checked;
        if (onlyMyioRow) {
          onlyMyioRow.style.opacity = on ? '' : '.4';
          onlyMyioRow.style.pointerEvents = on ? '' : 'none';
        }
        if (onlyMyioToggle) onlyMyioToggle.disabled = !on;
      });
      modal.querySelector('#mcc-only-myio-toggle').addEventListener('change', enableSave);
      modal.querySelector('#mcc-password-input').addEventListener('input', enableSave);

      // ── Salvar ────────────────────────────────────────────────────────────
      saveBtn.addEventListener('click', async () => {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Salvando…';
        const errEl = modal.querySelector('#mcc-error-msg');
        errEl.style.display = 'none';

        const demandValue = modal.querySelector('#mcc-demand-toggle').checked;
        const ticketsValue = modal.querySelector('#mcc-tickets-toggle').checked;
        const onlyMyioValue = modal.querySelector('#mcc-only-myio-toggle').checked;
        const passwordValue = modal.querySelector('#mcc-password-input').value.trim();

        const payload = {
          canShowDemandButtons: demandValue,
          tickets_enabled: ticketsValue,
          tickets_only_to_myio: ticketsValue ? onlyMyioValue : false,
        };
        if (passwordValue) payload.master_admin_password = passwordValue;

        try {
          const res = await fetch(
            `${tbBase}/api/plugins/telemetry/CUSTOMER/${customerId}/attributes/SERVER_SCOPE`,
            {
              method: 'POST',
              headers: { 'X-Authorization': `Bearer ${jwtToken}`, 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }
          );
          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            throw new Error(`HTTP ${res.status}${errText ? ': ' + errText.slice(0, 120) : ''}`);
          }
          LogHelper.log('Configurações Cliente salvas:', payload);
          saveBtn.textContent = '✓ Salvo';
          saveBtn.style.background = '#16A34A';
          setTimeout(() => {
            saveBtn.textContent = 'Salvar';
            saveBtn.style.background = '';
            saveBtn.disabled = true;
          }, 2000);
        } catch (err) {
          LogHelper.error('Erro ao salvar Configurações Cliente:', err);
          errEl.textContent = 'Erro ao salvar: ' + err.message;
          errEl.style.display = 'block';
          saveBtn.disabled = false;
          saveBtn.textContent = 'Salvar';
        }
      });
    })
    .catch((err) => {
      LogHelper.error('Erro ao carregar Configurações Cliente:', err);
      modal.querySelector('.mcc-body').innerHTML =
        `<div style="padding:24px;text-align:center;color:#DC2626;font-size:13px">Erro ao carregar configurações: ${err.message}</div>`;
      modal.querySelector('.mcc-footer').style.display = '';
    });

  LogHelper.log('Configurações Cliente modal aberta para customer:', customerId);
}

// RFC-0215 Phase 3: the hub UI lives in the lib (openSettingsHubModal — single
// source shared with v-5.2.0 MENU). The controller only supplies the customer
// name, the SuperAdmin gate and one handler per option.
function openSettingsHub() {
  const lib = window.MyIOLibrary;
  if (typeof lib?.openSettingsHubModal !== 'function') {
    toastError('Hub de configurações não disponível. Atualize a biblioteca MyIO.');
    return;
  }
  lib.openSettingsHubModal({
    customerName: resolveShoppingName(),
    isSuperAdmin: window.MyIOUtils?.SuperAdmin === true,
    handlers: {
      temperature: openTemperatureSettings,
      contract: openContractDevicesSettings,
      measurement: openMeasurementSettings,
      integration: openIntegrationSetupModal,
      'user-management': openUserManagement,
      'default-dashboard': openDefaultDashboardSettings,
      'client-config': openClientConfigModal,
      'device-profile': openDeviceProfileSettings,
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
//   - valueSource 'customer-totals' (default) → GET /telemetry/customers/{custId}/{domain}/devices/totals  (one call/domain)
//   - valueSource 'device-latest'             → GET /telemetry/devices/{ingestionId}/{domain}              (per device, latest)
// Mirrors the v-5.2.0 fetchEnergyDayConsumption / fetchGoalsTemperature behavior.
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
  const lib = window.MyIOLibrary;
  const alarms = window.MyIOOrchestrator?.customerAlarms || [];
  const showOffline = window.MyIOOrchestrator?.showOfflineAlarms === true;
  // Offline/connectivity alarms are excluded from the badge unless showOfflineAlarms is on.
  const count = lib?.countVisibleAlarms ? lib.countVisibleAlarms(alarms, { showOffline }) : alarms.length;
  _headerInstance?.setAlarmBadge?.(count, { loading: false, configured: true });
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
    root.appendChild(section);

    for (const col of d.columns) {
      const colEl = document.createElement('section');
      colEl.className = 'myio-grid-column';
      colEl.dataset.column = col.key;
      section.appendChild(colEl);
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
  enrichDomainValues(_currentPeriod).catch((err) =>
    LogHelper.error('[consumption] enrichment inicial falhou:', err)
  );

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
