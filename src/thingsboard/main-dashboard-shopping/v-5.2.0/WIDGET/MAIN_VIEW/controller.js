/* global self, window, document, localStorage, MyIOLibrary, ResizeObserver */

/*********************************************************
 * MYIO – Container 2 states (menu/content)
 * - Ajusta alturas automaticamente
 * - Suporta "menu compacto" via evento global
 * - Mantém simples: os tb-dashboard-state renderizam os
 * dashboards configurados no próprio ThingsBoard.
 *********************************************************/

// Debug configuration - can be toggled at runtime via window.MyIOUtils.setDebug(true/false)
let DEBUG_ACTIVE = true;

// RFC-0130: Retry configuration for resilient data loading
const RETRY_CONFIG = {
  maxRetries: 15,
  intervalMs: 1800,
  domains: ['energy', 'water', 'temperature'],
};

// LogHelper utility - shared across all widgets in this context
const LogHelper = {
  log: function (...args) {
    if (DEBUG_ACTIVE) {
      console.log(...args);
    }
  },
  warn: function (...args) {
    if (DEBUG_ACTIVE) {
      console.warn(...args);
    }
  },
  error: function (...args) {
    // Errors always logged regardless of DEBUG_ACTIVE
    console.error(...args);
  },
};

// Error toast helper. The only fallback is window.alert (when MyIOToast is unavailable).
// MAIN_VIEW owns the lib bridge, so it reads window.MyIOLibrary directly.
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

// RFC-0091: Expose shared utilities globally for child widgets (TELEMETRY, etc.)
// RFC-0091: Shared constants across all widgets
let _dataApiHost = '';

/**
 * Returns the full DATA_API_HOST value including /api/v1 suffix.
 * Used by buildMyioIngestionAuth (expects the full path).
 * Populated at the very start of onInit from widget settings.
 */
function getDataApiHost() {
  return _dataApiHost;
}

/**
 * Returns the base URL WITHOUT the /api/v1 suffix.
 * Used by openDashboardPopupEnergy / dataApiBaseUrl parameters where the
 * SDK/library constructs its own /api/v1/... paths internally.
 */
function getDataApiBaseUrl() {
  return _dataApiHost.replace(/\/api\/v1\/?$/, '');
}

// Temperatura atual: busca as últimas 24 h de cada sensor (hora fechada) e usa a hora mais recente
const TEMPERATURE_LOOKBACK_MS = 24 * 60 * 60 * 1000;
// Idade da última leitura → estado do card: ≤ 10 h normal · ≤ 12 h aviso · ≤ 24 h sem leitura recente
const TEMPERATURE_FRESHNESS = { okMs: 10 * 60 * 60 * 1000, warningMs: 12 * 60 * 60 * 1000 };

/**
 * Modal de temperatura — "Temperatura Atual": a última leitura do ThingsBoard só é usada se tiver no
 * máximo estes minutos; senão a modal usa a última do Ingestion (agregado) e, por fim, a última do
 * ThingsBoard mesmo antiga. Exposto em MyIOUtils.temperatureCurrentMaxAgeMinutes (lido pelo TELEMETRY).
 */
const TEMPERATURE_CURRENT_MAX_AGE_MINUTES = 120;

/** ISO 8601 em horário de Brasília (`-03:00`), ex.: 2026-10-08T10:00:00-03:00 */
function toSaoPauloIso(ms) {
  return new Date(ms - 3 * 60 * 60 * 1000).toISOString().slice(0, 19) + '-03:00';
}

window.MyIOUtils = window.MyIOUtils || {};

// Cada avaliação deste controller cria um orquestrador próprio e registra listeners em `window`.
// Tempo de vida DESTA avaliação: os listeners (_onWindow) e intervals (_everyMs) que ela registra
// saem no onDestroy (_mainViewLifetime.abort()), e emissões ainda em voo são descartadas. Antes,
// avaliações antigas seguiam ouvindo eventos, buscando dados e regravando window.STATE (Taboão:
// manuais sumindo de Lojas ao trocar de aba). Estado da página inteira fica em window.MyIOUtils.
const _mainViewLifetime = new AbortController();

/** window.addEventListener ligado ao tempo de vida desta avaliação do controller. */
function _onWindow(type, handler, options) {
  const opts = typeof options === 'object' && options !== null ? options : { capture: !!options };
  window.addEventListener(type, handler, { ...opts, signal: _mainViewLifetime.signal });
}

/** setInterval ligado ao tempo de vida desta avaliação do controller. */
function _everyMs(fn, ms) {
  const id = setInterval(fn, ms);
  _mainViewLifetime.signal.addEventListener('abort', () => clearInterval(id), { once: true });
  return id;
}

// Diagnóstico: avaliações na página (total) e vivas agora (o onDestroy desconta). Mais de uma viva
// por instantes é normal ao recriar o widget; se persistir, há dois MAIN_VIEW ativos na página.
window.__myioMainViewEvaluations = (window.__myioMainViewEvaluations || 0) + 1;
window.__myioMainViewLive = (window.__myioMainViewLive || 0) + 1;
if (window.__myioMainViewLive > 1) {
  console.warn(
    `[MAIN_VIEW] ${window.__myioMainViewLive} avaliações do controller vivas ao mesmo tempo (ver window.__myioMainViewLive).`
  );
}

// ===================== ED-1400 deep link (#<domain> / #<domain>&settings&<tbId>) — begin
// Trilha compartilhável/recarregável no hash da URL:
//   - aba do MENU          → #energy | #water | #temperature | #alarm | #manual
//   - modal Configurações  → #<domain>&settings&<tbId>   (tbId = UUID do device no ThingsBoard)
// Aceita também os stateIds do TB como alias (telemetry_content → energy, …). Qualquer coisa
// inválida é ignorada (sem hash válido = comportamento de sempre). O tbId só pode SELECIONAR um
// card já carregado (o TELEMETRY procura entre os próprios itens) — nenhum fetch/ação deriva dele.
// Registrado no escopo do módulo (antes de qualquer await do onInit): o MENU lê o deep link no
// próprio onInit e os eventos abaixo podem disparar durante os awaits da MAIN.
const DEEP_LINK_DOMAINS = ['energy', 'water', 'temperature', 'alarm', 'manual'];
const DEEP_LINK_ALIASES = {
  telemetry_content: 'energy',
  water_content: 'water',
  temperature_content: 'temperature',
  alarm_content: 'alarm',
  devices_manuals: 'manual',
};
// Abas que têm cards (TELEMETRY) — alarm não tem modal de Configurações de device
const DEEP_LINK_SETTINGS_DOMAINS = ['energy', 'water', 'temperature', 'manual'];
const DEEP_LINK_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEEP_LINK_SETTINGS_MAX_ATTEMPTS = 10;
const DEEP_LINK_SETTINGS_TTL_MS = 120000;

function normalizeDeepLinkDomain(raw) {
  const d = String(raw == null ? '' : raw)
    .trim()
    .toLowerCase();
  if (DEEP_LINK_DOMAINS.includes(d)) return d;
  return DEEP_LINK_ALIASES[d] || null;
}

/** '#water&settings&<uuid>' → { domain, action: 'settings'|null, tbId|null } | null (inválido) */
function parseDeepLinkHash(hash) {
  if (typeof hash !== 'string') return null;
  let raw = hash.trim();
  if (raw.startsWith('#')) raw = raw.slice(1);
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (!raw || raw.length > 200) return null;
  const parts = raw.split('&').map((s) => s.trim());
  const domain = normalizeDeepLinkDomain(parts[0]);
  if (!domain) return null;
  if (parts.length === 1) return { domain, action: null, tbId: null };
  // 2º segmento só pode ser a trilha do modal: settings + UUID válido (segmentos depois são ignorados)
  if (
    parts.length >= 3 &&
    parts[1].toLowerCase() === 'settings' &&
    DEEP_LINK_SETTINGS_DOMAINS.includes(domain) &&
    DEEP_LINK_UUID_RE.test(parts[2])
  ) {
    return { domain, action: 'settings', tbId: parts[2].toLowerCase() };
  }
  return null; // trilha malformada (UUID inválido, ação desconhecida, alarm&settings…) → inválido
}

/** { domain, action?, tbId? } → '#energy' | '#energy&settings&<uuid>' | '' (inválido) */
function buildDeepLinkHash(link) {
  const domain = normalizeDeepLinkDomain(link && link.domain);
  if (!domain) return '';
  const tbId = String((link && link.tbId) || '').trim();
  if (link.action === 'settings' && DEEP_LINK_SETTINGS_DOMAINS.includes(domain) && DEEP_LINK_UUID_RE.test(tbId)) {
    return `#${domain}&settings&${tbId.toLowerCase()}`;
  }
  return `#${domain}`;
}

/** Troca SÓ o hash (path/query intactos), sem reload nem entrada nova no histórico. */
function setDeepLinkHash(link) {
  try {
    const frag = buildDeepLinkHash(link);
    if (!frag) return false;
    const loc = window.location;
    if (loc.hash === frag) return true;
    const base = String(loc.href).split('#')[0];
    window.history.replaceState(window.history.state, '', base + frag);
    return true;
  } catch (e) {
    LogHelper.warn('[MAIN_VIEW] ED-1400: setDeepLinkHash falhou:', e);
    return false;
  }
}

/** Remove a trilha (URL do dashboard sem '#…'), sem reload nem entrada nova no histórico. */
function clearDeepLinkHash() {
  try {
    const href = String(window.location.href);
    if (!href.includes('#')) return true;
    window.history.replaceState(window.history.state, '', href.split('#')[0]);
    return true;
  } catch (e) {
    LogHelper.warn('[MAIN_VIEW] ED-1400: clearDeepLinkHash falhou:', e);
    return false;
  }
}

const _deepLinkInitial = parseDeepLinkHash((window.location && window.location.hash) || '');
// RFC-0246: '#automation' não é domínio de telemetria, mas é trilha válida — o MENU abre a aba
// quando a automação ficar pronta. Fica anotado aqui porque a seleção inicial reescreve o hash.
const _automationHashInitial =
  String((window.location && window.location.hash) || '').toLowerCase() === '#automation';
if (_automationHashInitial) window.__myioAutomationHashPending = true;
// Hash presente mas inválido/desconhecido → só limpa (sem modal) e segue o padrão
if (!_deepLinkInitial && !_automationHashInitial && window.location && window.location.hash) {
  LogHelper.warn('[MAIN_VIEW] ED-1400: hash inválido ignorado e removido:', window.location.hash);
  clearDeepLinkHash();
}
// Última aba anunciada (myio:dashboard-state) — o MENU aplica a aba do deep link
let _deepLinkLastTab = null;
// restrict_view resolvido (myio:feature-visibility-ready ou falha do detectSuperAdmin): o modal de
// Configurações só abre depois, para o MENU poder negar antes uma aba restrita.
let _deepLinkVisibilityReady = false;

// Pendência do modal de Configurações: compartilhada entre avaliações do controller (one-shot)
if (window.__myioDeepLinkPending === undefined) {
  window.__myioDeepLinkPending =
    _deepLinkInitial && _deepLinkInitial.action === 'settings'
      ? {
          domain: _deepLinkInitial.domain,
          tbId: _deepLinkInitial.tbId,
          attempts: 0,
          matched: false,
          expiresAt: Date.now() + DEEP_LINK_SETTINGS_TTL_MS,
        }
      : null;
}

// Pede ao TELEMETRY (via myio:open-device-settings) que abra o modal do card — só quando a aba
// do deep link é a visível. A instância que tem o tbId marca detail.handled (síncrono).
function tryDispatchDeepLinkSettings() {
  const p = window.__myioDeepLinkPending;
  if (!p) return;
  if (Date.now() > p.expiresAt || p.attempts >= DEEP_LINK_SETTINGS_MAX_ATTEMPTS) {
    LogHelper.warn('[MAIN_VIEW] ED-1400: deep link de Configurações expirou sem card correspondente', p.tbId);
    window.__myioDeepLinkPending = null;
    return;
  }
  if (!_deepLinkVisibilityReady || _deepLinkLastTab !== p.domain) return;
  p.matched = true;
  p.attempts++;
  const detail = { domain: p.domain, tbId: p.tbId, handled: false };
  window.dispatchEvent(new CustomEvent('myio:open-device-settings', { detail }));
  if (detail.handled) {
    LogHelper.log('[MAIN_VIEW] ED-1400: Configurações abertas pelo deep link', p.tbId);
    window.__myioDeepLinkPending = null;
  }
}

function _scheduleDeepLinkSettings() {
  // setTimeout(0): roda depois dos handlers síncronos (TELEMETRY renderiza no provide-data)
  if (window.__myioDeepLinkPending) setTimeout(tryDispatchDeepLinkSettings, 0);
}

_onWindow('myio:dashboard-state', (ev) => {
  _deepLinkLastTab = (ev && ev.detail && ev.detail.tab) || null;
  const p = window.__myioDeepLinkPending;
  // Usuário saiu da aba do deep link depois de chegar nela → desiste (não abre "do nada" depois)
  if (p && p.matched && _deepLinkLastTab !== p.domain) window.__myioDeepLinkPending = null;
  _scheduleDeepLinkSettings();
});
_onWindow('myio:telemetry:provide-data', _scheduleDeepLinkSettings);

// ED-1400: deep link para aba ≠ energia — alguns TELEMETRY da aba (ex.: Lojas de Água) terminam o
// init DEPOIS do 1º provide-data e ficam vazios; no fluxo normal os cliques em Energia do
// waitForPeriodWithRetry re-anunciavam a aba. Re-anuncia a aba do link (one-shot, poucas vezes);
// o dashboardStateHandler do TELEMETRY só age se estiver sem dados (usa o cache do orquestrador).
let _deepLinkReannounceScheduled = false;
_onWindow('myio:telemetry:provide-data', (ev) => {
  const dl = _deepLinkInitial;
  if (_deepLinkReannounceScheduled || !dl || !dl.domain || dl.domain === 'energy') return;
  if (ev?.detail?.domain !== dl.domain) return;
  _deepLinkReannounceScheduled = true;
  [1500, 4000, 8000].forEach((ms) =>
    setTimeout(() => {
      if (_deepLinkLastTab !== dl.domain) return; // usuário já saiu da aba do link
      window.dispatchEvent(new CustomEvent('myio:dashboard-state', { detail: { tab: dl.domain } }));
    }, ms)
  );
});

function markDeepLinkVisibilityReady() {
  _deepLinkVisibilityReady = true;
  _scheduleDeepLinkSettings();
}
// registrado antes do MENU: o setTimeout(0) roda depois do MENU negar (e limpar a pendência)
_onWindow('myio:feature-visibility-ready', markDeepLinkVisibilityReady);

Object.assign(window.MyIOUtils, {
  parseDeepLinkHash,
  buildDeepLinkHash,
  setDeepLinkHash,
  clearDeepLinkHash,
  markDeepLinkVisibilityReady,
  /** Deep link lido no carregamento da página (cópia) ou null */
  getDeepLink: () => (_deepLinkInitial ? { ..._deepLinkInitial } : null),
  /** Última aba anunciada em myio:dashboard-state (null até o primeiro anúncio) */
  getDeepLinkActiveTab: () => _deepLinkLastTab,
});
// ===================== ED-1400 deep link — end

// ── Token ThingsBoard sempre válido ─────────────────────────────────────────────
// Os widgets fazem fetch() direto com localStorage.jwt_token. O TB só renova esse
// token quando o PRÓPRIO Angular faz uma requisição — com o dashboard parado além da
// validade do JWT (~2h30), toda chamada direta passava a dar 401 ("ThingsBoard API
// error: 401" no relatório). getFreshTbToken renova via POST /api/auth/token com o
// refresh_token e grava nas MESMAS chaves do TB (o app TB lê o token de lá).
let _tbTokenRefreshPromise = null;

function _jwtExpMs(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload && payload.exp ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

window.MyIOUtils.getFreshTbToken = async function getFreshTbToken(minValidityMs = 60 * 1000) {
  const current = localStorage.getItem('jwt_token');
  if (current && _jwtExpMs(current) - Date.now() > minValidityMs) return current;

  const refreshToken = localStorage.getItem('refresh_token');
  if (!refreshToken) return current;

  // Single-flight: vários widgets pedindo ao mesmo tempo → uma renovação só
  if (!_tbTokenRefreshPromise) {
    _tbTokenRefreshPromise = (async () => {
      const res = await fetch('/api/auth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) throw new Error(`TB token refresh HTTP ${res.status}`);
      const data = await res.json();
      if (!data || !data.token) throw new Error('TB token refresh: resposta sem token');
      localStorage.setItem('jwt_token', data.token);
      const exp = _jwtExpMs(data.token);
      if (exp) localStorage.setItem('jwt_token_expiration', String(exp));
      if (data.refreshToken) {
        localStorage.setItem('refresh_token', data.refreshToken);
        const rexp = _jwtExpMs(data.refreshToken);
        if (rexp) localStorage.setItem('refresh_token_expiration', String(rexp));
      }
      return data.token;
    })().finally(() => {
      _tbTokenRefreshPromise = null;
    });
  }

  try {
    return await _tbTokenRefreshPromise;
  } catch (err) {
    LogHelper.warn('[MAIN_VIEW] TB token refresh failed:', err && err.message);
    return current;
  }
};

// Keep-alive: a cada 5 min, renova se faltar < 10 min — mantém válido o jwt_token que
// TODOS os widgets (e as modais da lib que recebem o token) leem do localStorage.
if (!window.__myioTbTokenKeepAlive) {
  window.__myioTbTokenKeepAlive = setInterval(
    () => {
      window.MyIOUtils.getFreshTbToken(10 * 60 * 1000);
    },
    5 * 60 * 1000
  );
}

// RFC-0233: per-user feature visibility resolver (`restrict_view`). Reads
// the tree detectSuperAdmin() parses from the USER SERVER_SCOPE
// `restrict_view` attribute into window.MyIOUtils.featureVisibility. An
// absent or malformed attribute leaves featureVisibility null, so every
// path resolves to "visible" — restrict_view can only ever narrow
// visibility, never break the dashboard (fail-open by design). A present
// tree only restricts on an explicit `false` (or `{enabled:false}`); a
// missing key at any level also means "not restricted".
window.MyIOUtils.isFeatureVisible = function isFeatureVisible(path) {
  const root = window.MyIOUtils && window.MyIOUtils.featureVisibility;
  if (!root) return true;
  let node = root;
  for (let i = 0; i < path.length; i++) {
    if (node == null) return true;
    if (typeof node === 'boolean') return node;
    node = node[path[i]];
  }
  if (node == null) return true;
  if (typeof node === 'boolean') return node;
  if (typeof node === 'object') return node.enabled !== false;
  return true;
};

// ===========================================================================
// Library access bridge — single source of `window.MyIOLibrary`.
//
// ONLY MAIN_VIEW may reference `window.MyIOLibrary` directly. Child widgets
// (HEADER / FOOTER / MENU / TELEMETRY / TELEMETRY_INFO / ALARM) read every lib
// symbol they need through `window.MyIOUtils.<symbol>`. These are LIVE getters
// (read the lib on each access — no stale snapshot, load-order safe) and they
// never expose the whole library object. A missing symbol returns undefined;
// the caller is responsible for logging `console.error` (NO functional fallback).
// ===========================================================================
(function defineLibBridge() {
  const LIB_SYMBOLS = [
    // moldura padrão das modais premium (header com tema + footer) — modais do MENU
    'createPremiumModalChrome',
    'applyDashboardPalette',
    // toasts / selection / tooltips
    'MyIOToast',
    'MyIOSelectionStore',
    'InfoTooltip',
    'Tooltip',
    'WaterSummaryTooltip',
    'EnergySummaryTooltip',
    'ColumnSummaryTooltip',
    'ContractSummaryTooltip',
    // formatting / export
    'formatEnergy',
    'formatWaterVolumeM3',
    'formatTankHeadFromCm',
    'exportGridPdf',
    'exportGridXls',
    'exportGridCsv',
    // auth / ingestion
    'fetchThingsboardCustomerAttrsFromStorage',
    'buildMyioIngestionAuth',
    'buildListItemsThingsboardByUniqueDatasource',
    // date range
    'createDateRangePicker',
    'getDefaultPeriodCurrentMonthSoFar',
    // classification (RFC-0207)
    'resolveGroup',
    'resolveCategory',
    'getActiveProfile',
    'setActiveProfile',
    // RFC-0207 v3.1 — motor genérico + costura engine × store (§H-3).
    // Sem registrar aqui, os widgets filhos não enxergam o símbolo (§C2).
    'resolveClassification',
    'resolveSubcategory',
    'validateProfile',
    'normalizeProfile',
    'liftProfileToTree',
    'DEFAULT_DEVICE_CLASSIFICATION_PROFILE',
    'createBakedProfileSource',
    'resolveWithFallback',
    'isBakedStale',
    'BAKED_PROFILE_VERSION',
    'BAKED_PROFILE_KEYS',
    // modals / popups
    'openMessageDialog', // RFC-0205 diálogo premium — ED-1400: "Acesso não permitido" do deep link (MENU)
    'openDashboardPopupEnergy',
    'openDashboardPopupWaterTank',
    // ED-1354 — Automação dos poços (bombas BOMBA_POCO + solenoide)
    'openWellPumpsModal',
    'createEquipmentIndicatorStrip',
    'indicatorsFromModalData',
    'openDashboardPopupAllReport',
    'openManualDeviceModal', // devices *_MANUAL: "+" da aba Disp. Manuais
    'openAddDeviceWizard', // RFC-0244 — wizard do "+" da coluna Lojas (energia)
    'openStandardModal', // shell padrão (ModalHeader + footer) — ex.: Configuração do Gateway
    'openTelemetryImportModal', // "Importar dados" dos widgets de dispositivos manuais
    'openDashboardPopupReport',
    'openDashboardPopupSettings',
    'DEVICE_SETTINGS_CHANGED_EVENT', // RFC-0243 — nome do evento do Settings ao vivo
    'SETTINGS_MODAL_CLOSED_EVENT', // RFC-0243 fatia B — modal fechou (scroll + destaque no TELEMETRY)
    'settingsProfileDomain', // RFC-0243 fatia B — regra única de domínio por deviceProfile
    'openSettingsHubModal',
    // RFC-0241 — Metas e Tarifas (MENU usa só via MyIOUtils.openGoalsTariffs; demais widgets
    // podem ler os símbolos de valoração em R$ pelo bridge)
    'openGoalsTariffsHub',
    'openGoalsPanel',
    'openPricingPanel',
    'createTariffApiClient',
    'createTariffValuator',
    'formatMoneyBRL',
    'sumMoneyDecimals',
    // RFC-0241 Part B — modo R$ (helpers puros; o estado fica na MAIN)
    'formatItemMoney',
    'sumItemMoney',
    'buildMoneyChipHTML',
    'buildMoneyCoverageMarkerHTML',
    'moneyCoverageTitle',
    'openTemperatureModal',
    'openTemperatureComparisonModal',
    'openTemperatureSettingsModal',
    'openContractDevicesModal',
    'openMeasurementSetupModal',
    'openUserManagementModal',
    'openDeviceProfileModal',
    'openAlarmBundleMapModal',
    'openAlarmDetailsModal',
    // RFC-0238 — Demand Panel v2 (Relatórios › Energia › Demandas e Telemetrias)
    'openDemandPanelV2',
    'createTbEnvelopeStore',
    'createGcdrReportJobsApi',
    'demandDevicesFromItems',
    'tbUserFromJwt',
    // RFC-0239 — Reports Hub (Relatórios do MENU)
    'openReportsHub',
    'createDashboardReportsHubContext',
    // tickets (RFC-0198)
    'createNewTicketWizard',
    'createTicketDetailModal',
    // alarms / annotations / panels
    'AlarmService',
    'createAlarmsNotificationsPanelComponent',
    'getHeaderAnnotationsPanel',
    // misc components / helpers
    'ModalHeader',
    'createMyIOTheme',
    'createLogHelper',
    'createLibraryVersionChecker',
    'calculateDeviceStatusWithRanges',
    'renderCardComponentV5',
    'TempSensorSummaryTooltip',
    'createPresetupGateway',
    'GoalsModal',
    // RFC-0245: Customer 3D (botão "3D" do MENU)
    'openCustomer3DModal',
    'fetchCustomer3DAvailability',
    // RFC-0246: aba Automação (painel de liga/desliga)
    'createAutomationPanel',
    'fetchAutomationAvailability',
    'version',
  ];
  for (const name of LIB_SYMBOLS) {
    if (Object.getOwnPropertyDescriptor(window.MyIOUtils, name)) continue;
    Object.defineProperty(window.MyIOUtils, name, {
      configurable: true,
      enumerable: false,
      get() {
        return typeof window !== 'undefined' && window.MyIOLibrary ? window.MyIOLibrary[name] : undefined;
      },
    });
  }
})();

// ── RFC-0139: modo escuro do dashboard ─────────────────────────────────────────
// MAIN é a dona do tema: marca <html data-theme>, guarda a escolha no navegador e injeta
// UMA folha escura global para todos os widgets (MENU, HEADER, TELEMETRY, TELEMETRY_INFO,
// FOOTER) e os cards da lib. Seletores html[data-theme='dark'] … vencem as folhas dos
// widgets (o TB prefixa cada uma com .widget-type-…, especificidade menor) sem mexer nelas.
const THEME_STORAGE_KEY = 'myio:theme';

function readStoredTheme() {
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    return t === 'dark' || t === 'light' ? t : null;
  } catch {
    return null;
  }
}

function ensureDarkThemeStyles() {
  if (document.getElementById('myio-dark-theme-styles')) return;
  const D = "html[data-theme='dark']";
  const st = document.createElement('style');
  st.id = 'myio-dark-theme-styles';
  st.textContent = `
    ${D} {
      --myio-d-bg: #0e1513;
      --myio-d-surface: #151d1b;
      --myio-d-surface-2: #1c2624;
      --myio-d-surface-3: #24302d;
      --myio-d-border: rgba(255, 255, 255, 0.09);
      --myio-d-text: #e7eeec;
      --myio-d-muted: #9db0aa;
      /* acento do tema clareado para ler sobre fundo escuro */
      --myio-d-accent: color-mix(in srgb, var(--myio-brand-700, #3e1a7d) 45%, #fff);
      color-scheme: dark;
    }

    /* Fundo do dashboard e painéis dos widgets */
    ${D} .tb-dashboard-page,
    ${D} .tb-dashboard-page .mat-content,
    ${D} .tb-dashboard-page .mat-drawer-container,
    ${D} .tb-dashboard-page .mat-drawer-content,
    ${D} .tb-dashboard-page #gridster-background { background: var(--myio-d-bg) !important; }
    ${D} .tb-dashboard-page .tb-widget {
      background: var(--myio-d-surface) !important;
      color: var(--myio-d-text) !important;
    }

    /* MENU */
    ${D} .shops-menu-root {
      --text: var(--myio-d-text);
      --divider: var(--myio-d-border);
      --hover-bg: rgba(255, 255, 255, 0.06);
      color: var(--myio-d-text);
    }
    ${D} .shops-menu-root .user-name,
    ${D} .shops-menu-root .hamburger-btn,
    ${D} .shops-menu-root .menu-item:not(.active),
    ${D} .shops-menu-root .ssb-title,
    ${D} .shops-menu-root .settings-menu-text { color: var(--myio-d-text) !important; }
    ${D} .shops-menu-root .user-email,
    ${D} .shops-menu-root .ssb-kbd,
    ${D} .shops-menu-root .myio-lib-version__text,
    ${D} .shops-menu-root .myio-lib-version__refresh { color: var(--myio-d-muted) !important; }
    ${D} .shops-menu-root .shopping-selector-btn,
    ${D} .shops-menu-root .settings-menu-btn {
      background: var(--myio-d-surface-2) !important;
      border-color: var(--myio-d-border) !important;
      box-shadow: none !important;
    }
    ${D} .shops-menu-root .ssb-icon,
    ${D} .shops-menu-root .settings-menu-icon {
      background: var(--myio-d-surface-3) !important;
      color: var(--myio-d-accent) !important;
    }
    /* nome do cliente no botão do shopping: texto claro (o acento clareado ainda ficava apagado) */
    ${D} .shops-menu-root .ssb-sub { color: var(--myio-d-text) !important; font-weight: 600; }

    /* HEADER */
    ${D} .tbx-field {
      background: var(--myio-d-surface-2) !important;
      border-color: var(--myio-d-border) !important;
      color: var(--myio-d-text) !important;
    }
    ${D} .tbx-field input { background: transparent !important; color: var(--myio-d-text) !important; }

    /* TELEMETRY: cabeçalho dos grupos */
    ${D} .shops-header {
      background: var(--myio-d-surface-2) !important;
      border-color: var(--myio-d-border) !important;
      box-shadow: none !important;
    }
    ${D} .shops-header .shops-title,
    ${D} .shops-header .shops-count,
    ${D} .shops-header .shops-total { color: var(--myio-d-accent) !important; }
    ${D} .shops-header .shops-total {
      background: color-mix(in srgb, var(--myio-brand-700, #3e1a7d) 28%, transparent) !important;
      border-color: transparent !important;
    }
    ${D} .shops-header .shops-col-info { color: var(--myio-d-text) !important; }
    ${D} .shops-header .icon-btn {
      background: var(--myio-d-surface-3) !important;
      border-color: var(--myio-d-border) !important;
      color: var(--myio-d-text) !important;
      box-shadow: none !important;
    }
    /* filtro / + / busca usam fill escuro fixo (os de exportação já têm traço claro) */
    ${D} .shops-header .icon-btn:not(.export-icon-btn) svg,
    ${D} .shops-header .icon-btn:not(.export-icon-btn) svg * { fill: var(--myio-d-text) !important; }

    /* Cards (lib v5) */
    ${D} .device-card-centered {
      background: var(--myio-d-surface-2) !important;
      border-color: var(--myio-d-border) !important;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35) !important;
    }
    ${D} .device-card-centered.offline {
      background: color-mix(in srgb, #ef4444 16%, var(--myio-d-surface-2)) !important;
    }
    ${D} .device-card-centered .device-title,
    ${D} .device-card-centered .consumption-value { color: var(--myio-d-text) !important; }
    ${D} .device-card-centered .device-subtitle,
    ${D} .device-card-centered .device-percentage-badge:not(.temp-deviation-badge) { color: var(--myio-d-muted) !important; }
    ${D} .device-card-centered .consumption-main {
      background: color-mix(in srgb, var(--myio-brand-700, #3e1a7d) 24%, transparent) !important;
      border-color: transparent !important;
    }
    ${D} .device-card-centered .card-actions {
      background: var(--myio-d-surface-3) !important;
      border-color: var(--myio-d-border) !important;
      box-shadow: none !important;
    }
    ${D} .device-card-centered .card-action { background: transparent !important; border-color: transparent !important; }

    /* TELEMETRY_INFO */
    ${D} .telemetry-info-root { background: var(--myio-d-surface) !important; color: var(--myio-d-text); }
    ${D} .telemetry-info-root .info-card {
      background: var(--myio-d-surface-2) !important;
      border-color: var(--myio-d-border) !important;
      box-shadow: none !important;
    }
    ${D} .telemetry-info-root .info-title,
    ${D} .telemetry-info-root .card-title { color: var(--myio-d-accent) !important; }
    ${D} .telemetry-info-root .stat-value,
    ${D} .telemetry-info-root .card-icon,
    ${D} .telemetry-info-root .legend-value { color: var(--myio-d-text) !important; }
    ${D} .telemetry-info-root .legend-label { color: var(--myio-d-muted) !important; }
    ${D} .telemetry-info-root .ti-loading-overlay {
      background: rgba(21, 29, 27, 0.86) !important;
      color: var(--myio-d-muted) !important;
    }
  `;
  document.head.appendChild(st);
}

function applyThemeToDocument(theme) {
  ensureDarkThemeStyles();
  document.documentElement.setAttribute('data-theme', theme);
}

// Aplica o tema salvo já na carga do módulo (antes dos widgets desenharem) — sem flash claro
(function applyStoredThemeEarly() {
  const stored = readStoredTheme();
  if (stored) {
    window.MyIOUtils.currentTheme = stored;
    applyThemeToDocument(stored);
  }
})();

Object.assign(window.MyIOUtils, {
  LogHelper,
  getDataApiHost,
  getDataApiBaseUrl,
  isDebugActive: () => DEBUG_ACTIVE,
  setDebug: (active) => {
    DEBUG_ACTIVE = !!active;
    console.log(`[MyIOUtils] Debug mode ${DEBUG_ACTIVE ? 'enabled' : 'disabled'}`);
  },
  // Temperature domain: global min/max temperature limits (populated by onDataUpdated)
  temperatureLimits: {
    minTemperature: null,
    maxTemperature: null,
  },
  // Outlier clamp range for temperature chart/CSV (superadmin-only, from SERVER_SCOPE)
  temperatureClampRange: null, // { min, max } or null → falls back to DEFAULT_CLAMP_RANGE (15–40)
  // Modal de temperatura: idade máxima (min) da última leitura do TB p/ valer como "Temperatura Atual"
  temperatureCurrentMaxAgeMinutes: TEMPERATURE_CURRENT_MAX_AGE_MINUTES,
  // RFC-0106: Global mapInstantaneousPower from customer's parent entity
  // Used for deviceStatus calculation with power ranges
  mapInstantaneousPower: null,
  // RFC-XXXX: SuperAdmin flag - user with @myio.com.br email (except alarme/alarmes)
  // Populated by detectSuperAdmin() in onInit
  SuperAdmin: false,
  // RFC-0171: Current user email - used for superadmin check in modals
  currentUserEmail: null,

  // RFC-0139: Global theme state management
  // Default theme is 'light', MAIN is the single source of truth (tema salvo tem prioridade)
  currentTheme: readStoredTheme() || 'light',

  /**
   * RFC-0139: Set global theme and notify all listeners
   * @param {'light' | 'dark'} theme - Theme to set
   */
  setTheme: (theme) => {
    if (theme !== 'light' && theme !== 'dark') {
      LogHelper.warn(`[MyIOUtils] RFC-0139: Invalid theme: ${theme}. Using 'light'.`);
      theme = 'light';
    }

    // Página sempre reflete o tema (mesmo se já era o atual) e a escolha fica salva
    applyThemeToDocument(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      /* navegador sem storage — vale só para esta sessão */
    }

    if (window.MyIOUtils.currentTheme === theme) {
      LogHelper.log(`[MyIOUtils] RFC-0139: Theme already set to ${theme}`);
      return;
    }

    window.MyIOUtils.currentTheme = theme;
    LogHelper.log(`[MyIOUtils] RFC-0139: Theme changed to ${theme}`);

    // Emit event to notify all theme-aware components (MENU, etc.)
    window.dispatchEvent(
      new CustomEvent('myio:theme-changed', {
        detail: { theme },
      })
    );
  },

  /**
   * RFC-0139: Get current theme
   * @returns {'light' | 'dark'} Current theme
   */
  getTheme: () => {
    return window.MyIOUtils.currentTheme || 'light';
  },

  /**
   * RFC-0139: Toggle theme between light and dark
   * @returns {'light' | 'dark'} New theme after toggle
   */
  toggleTheme: () => {
    const newTheme = window.MyIOUtils.currentTheme === 'dark' ? 'light' : 'dark';
    window.MyIOUtils.setTheme(newTheme);
    return newTheme;
  },

  // RFC-0108: Measurement display settings (units, decimal places)
  // Default values - can be overridden by user via MeasurementSetupModal
  measurementSettings: {
    water: { unit: 'm3', decimalPlaces: 3, autoScale: true },
    energy: { unit: 'auto', decimalPlaces: 3, forceUnit: false },
    temperature: { unit: 'celsius', decimalPlaces: 1 },
  },

  /**
   * RFC-0108: Format a number with Brazilian locale (1.234,56)
   * @param {number} value - The number to format
   * @param {number} decimals - Number of decimal places
   * @returns {string} Formatted number string
   */
  formatNumberBR: (value, decimals = 2) => {
    const parts = value.toFixed(decimals).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return decimals > 0 ? parts.join(',') : parts[0];
  },

  /**
   * RFC-0108: Format energy value based on measurement settings
   * @param {number} valueKwh - Energy value in kWh
   * @returns {string} Formatted value with unit (e.g., "1.234,567 kWh" or "1,234 MWh")
   */
  formatEnergyWithSettings: (valueKwh) => {
    const settings = window.MyIOUtils?.measurementSettings?.energy || {
      unit: 'auto',
      decimalPlaces: 3,
      forceUnit: false,
    };
    const formatNum = window.MyIOUtils?.formatNumberBR || ((v, d) => v.toFixed(d));

    let displayValue = valueKwh;
    let unit = 'kWh';

    if (settings.unit === 'mwh') {
      displayValue = valueKwh / 1000;
      unit = 'MWh';
    } else if (settings.unit === 'auto' && !settings.forceUnit && valueKwh >= 1000) {
      displayValue = valueKwh / 1000;
      unit = 'MWh';
    }

    return `${formatNum(displayValue, settings.decimalPlaces)} ${unit}`;
  },

  /**
   * RFC-0108: Format water value based on measurement settings
   * @param {number} valueM3 - Water volume in cubic meters
   * @returns {string} Formatted value with unit (e.g., "1.234,567 m³" or "1.234.567,000 L")
   */
  formatWaterWithSettings: (valueM3) => {
    const settings = window.MyIOUtils?.measurementSettings?.water || {
      unit: 'm3',
      decimalPlaces: 3,
      autoScale: true,
    };
    const formatNum = window.MyIOUtils?.formatNumberBR || ((v, d) => v.toFixed(d));

    let displayValue = valueM3;
    let unit = 'm³';

    if (settings.unit === 'liters') {
      displayValue = valueM3 * 1000;
      unit = 'L';
    }

    return `${formatNum(displayValue, settings.decimalPlaces)} ${unit}`;
  },

  /**
   * RFC-0108: Format temperature value based on measurement settings
   * @param {number} valueCelsius - Temperature in Celsius
   * @returns {string} Formatted value with unit (e.g., "23,5 °C" or "74,3 °F")
   */
  formatTemperatureWithSettings: (valueCelsius) => {
    const settings = window.MyIOUtils?.measurementSettings?.temperature || {
      unit: 'celsius',
      decimalPlaces: 1,
    };
    const formatNum = window.MyIOUtils?.formatNumberBR || ((v, d) => v.toFixed(d));

    let displayValue = valueCelsius;
    let unit = '°C';

    if (settings.unit === 'fahrenheit') {
      displayValue = (valueCelsius * 9) / 5 + 32;
      unit = '°F';
    }

    return `${formatNum(displayValue, settings.decimalPlaces)} ${unit}`;
  },

  /**
   * RFC-0108: Update measurement settings (called by MENU after modal save)
   * @param {object} newSettings - New measurement settings object
   */
  updateMeasurementSettings: (newSettings) => {
    if (newSettings) {
      if (newSettings.water) window.MyIOUtils.measurementSettings.water = newSettings.water;
      if (newSettings.energy) window.MyIOUtils.measurementSettings.energy = newSettings.energy;
      if (newSettings.temperature) window.MyIOUtils.measurementSettings.temperature = newSettings.temperature;
      LogHelper.log(
        '[MyIOUtils] RFC-0108: Measurement settings updated:',
        window.MyIOUtils.measurementSettings
      );
    }
  },

  // RFC-0130: Delay time settings for connection status by device type
  // Populated from widget settings in onInit
  delayTimeSettings: {
    stores: 86400, // 60 days for energy stores (3F_MEDIDOR)
    equipment: 1440, // 24h for energy equipment (non-3F_MEDIDOR)
    water: 2880, // 48h for water devices (HIDROMETRO*)
    temperature: 1440, // 24h for temperature devices (TERMOSTATO*)
  },

  /**
   * RFC-0130: Get delay time in minutes based on device profile
   * @param {string} deviceProfile - Device profile (e.g., '3F_MEDIDOR', 'HIDROMETRO', 'TERMOSTATO')
   * @returns {number} Delay time in minutes
   */
  getDelayTimeConnectionInMins: (deviceProfile) => {
    const profile = (deviceProfile || '').toUpperCase();
    const settings = window.MyIOUtils?.delayTimeSettings || {};

    // Temperature devices
    if (profile.includes('TERMOSTATO') || profile.includes('TEMPERATURE')) {
      return settings.temperature ?? 1440; // 24h default
    }

    // Water devices
    if (profile.includes('HIDROMETRO') || profile.includes('TANK') || profile.includes('CAIXA')) {
      return settings.water ?? 2880; // 48h default
    }

    // Energy devices - check if store (3F_MEDIDOR) or equipment
    if (profile === '3F_MEDIDOR') {
      return settings.stores ?? 86400; // 60 days for stores
    }

    // Energy equipment (CHILLER, FANCOIL, ELEVADOR, ESCADA_ROLANTE, MOTOR, etc.)
    return settings.equipment ?? 1440; // 24h default
  },

  /**
   * RFC-0130: Update delay time settings (called from onInit with widget settings)
   * @param {object} newSettings - New delay time settings
   */
  updateDelayTimeSettings: (newSettings) => {
    if (newSettings) {
      const settings = window.MyIOUtils.delayTimeSettings;
      if (newSettings.stores !== undefined) settings.stores = newSettings.stores;
      if (newSettings.equipment !== undefined) settings.equipment = newSettings.equipment;
      if (newSettings.water !== undefined) settings.water = newSettings.water;
      if (newSettings.temperature !== undefined) settings.temperature = newSettings.temperature;
      LogHelper.log('[MyIOUtils] RFC-0130: Delay time settings updated:', settings);
    }
  },

  /**
   * Handle 401 Unauthorized errors globally
   * Shows toast message and reloads the page
   * @param {string} context - Context description for logging (e.g., 'TemperatureSettingsModal')
   */
  handleUnauthorizedError: (context = 'API') => {
    LogHelper.error(`[MyIOUtils] 401 Unauthorized in ${context} - session expired`);

    // Get MyIOToast from library
    const MyIOToast = window.MyIOLibrary?.MyIOToast;
    if (MyIOToast) {
      MyIOToast.error('Sessão expirada. Recarregando página...', 6000);
    } else {
      console.error('[MyIOUtils] Sessão expirada. Recarregando página...');
    }

    // Reload page after toast displays
    setTimeout(() => {
      window.location.reload();
    }, 6000);
  },

  /**
   * RFC-0106: Handle data loading errors (ctx.data timeout, no datasources, etc.)
   * Shows toast message and reloads the page to try again
   * ONLY reloads if there's no existing data displayed (prevents unnecessary reloads when cache is available)
   * Now includes RETRY logic: tries to refetch data before reloading the page
   * @param {string} domain - Domain that failed to load (e.g., 'energy', 'water')
   * @param {string} reason - Reason for the failure
   */
  handleDataLoadError: (domain = 'unknown', reason = 'timeout') => {
    LogHelper.error(`[MyIOUtils] Data load error for ${domain}: ${reason}`);

    // RFC-0152c: never start a retry loop for a DISABLED domain (water-only /
    // temperature-only dashboards) — no datasource will ever answer it.
    if (widgetSettings?.domainsEnabled && widgetSettings.domainsEnabled[domain] === false) {
      LogHelper.log(`[MyIOUtils] ⏭️ Domain ${domain} disabled (domainsEnabled) — skipping retry loop`);
      return;
    }

    // Stop retry loop after final error for this domain
    window._dataLoadRetryLocked = window._dataLoadRetryLocked || {};
    if (window._dataLoadRetryLocked[domain]) {
      return;
    }

    // Check if we already have data in window.STATE for this domain
    // If we have cached/existing data, don't reload - just log the error
    const existingData = window.STATE?.[domain];
    const hasExistingData =
      existingData &&
      (existingData.summary?.total > 0 ||
        existingData.entrada?.total > 0 ||
        existingData.lojas?.total > 0 ||
        existingData._raw?.length > 0);

    if (hasExistingData) {
      LogHelper.warn(`[MyIOUtils] Data load failed but existing data found for ${domain} - skipping reload`);
      // Silent skip - don't show toast when we have cached data to display
      // User doesn't need to know about background refresh failures
      return; // Don't reload - we have data to show
    }

    // Track retry attempts per domain
    window._dataLoadRetryAttempts = window._dataLoadRetryAttempts || {};
    const retryCount = window._dataLoadRetryAttempts[domain] || 0;

    const maxRetries = RETRY_CONFIG.maxRetries;
    const intervalMs = RETRY_CONFIG.intervalMs;

    if (retryCount < maxRetries) {
      // Increment retry counter
      window._dataLoadRetryAttempts[domain] = retryCount + 1;

      const MyIOToast = window.MyIOLibrary?.MyIOToast;
      const retryMessage = `Tentativa ${retryCount + 1}/${maxRetries}: Recarregando dados (${domain})...`;

      LogHelper.warn(`[MyIOUtils] Retry ${retryCount + 1}/${maxRetries} for ${domain}`);

      if (MyIOToast) {
        MyIOToast.warning(retryMessage, 3000);
      }

      // Try to trigger a refetch by clicking the "Carregar" button after a short delay
      setTimeout(() => {
        LogHelper.log(`[MyIOUtils] Triggering retry fetch for ${domain}...`);

        // Clear any cached period key to force a fresh fetch
        if (window.MyIOOrchestrator?.clearCache) {
          window.MyIOOrchestrator.clearCache(domain);
        }

        // Try to click the "Carregar" button from HEADER widget
        // This is more reliable because it uses the exact same flow as user interaction
        const btnLoad = document.querySelector('#tbx-btn-load');
        if (btnLoad && !btnLoad.disabled) {
          LogHelper.log(`[MyIOUtils] 🔄 Clicking "Carregar" button for retry...`);
          btnLoad.click();
        } else {
          // Fallback: emit request event directly if button not available
          LogHelper.log(`[MyIOUtils] ⚠️ Carregar button not found, emitting request event directly...`);
          window.dispatchEvent(
            new CustomEvent('myio:telemetry:request-data', {
              detail: {
                domain: domain,
                isRetry: true,
                retryAttempt: retryCount + 1,
              },
            })
          );
        }
      }, intervalMs);

      return; // Don't reload yet - wait for retry
    }

    // Max retries exceeded - must reload
    LogHelper.error(`[MyIOUtils] Max retries (${maxRetries}) exceeded for ${domain} - reloading page`);

    // Lock retries for this domain to avoid looping after error
    window._dataLoadRetryLocked[domain] = true;

    const message = `Erro ao carregar dados (${domain}). Recarregue a página...`;
    toastError(message);

    // Reload page after toast displays
    //setTimeout(() => {
    //window.location.reload();
    //}, 6000);
  },

  /**
   * RFC-0097: Fetch energy consumption for a specific day/period
   * Used by ENERGY widget for chart data
   * @param {string} customerId - Customer ID
   * @param {number} startTs - Start timestamp in ms
   * @param {number} endTs - End timestamp in ms
   * @param {string} granularity - Granularity ('1d', '1h', etc.) - default '1d'
   * @returns {Promise<Array>} Array of device consumption data
   */
  fetchEnergyDayConsumption: async (customerId, startTs, endTs, granularity = '1d') => {
    try {
      // Get credentials from orchestrator
      const creds = window.MyIOOrchestrator?.getCredentials?.();
      if (!creds?.CLIENT_ID || !creds?.CLIENT_SECRET) {
        LogHelper.error('[MyIOUtils] fetchEnergyDayConsumption: No credentials available');
        return [];
      }

      // Build auth client - use MyIOLibrary.buildMyioIngestionAuth directly
      const MyIOLib = (typeof MyIOLibrary !== 'undefined' && MyIOLibrary) || window.MyIOLibrary;
      if (!MyIOLib || !MyIOLib.buildMyioIngestionAuth) {
        LogHelper.error(
          '[MyIOUtils] fetchEnergyDayConsumption: MyIOLibrary.buildMyioIngestionAuth not available'
        );
        return [];
      }

      const myIOAuth = MyIOLib.buildMyioIngestionAuth({
        dataApiHost: getDataApiHost(),
        clientId: creds.CLIENT_ID,
        clientSecret: creds.CLIENT_SECRET,
      });

      // Get token
      const token = await myIOAuth.getToken();
      if (!token) {
        LogHelper.error('[MyIOUtils] fetchEnergyDayConsumption: Failed to get token');
        return [];
      }

      // Format timestamps to ISO
      const startISO = new Date(startTs).toISOString();
      const endISO = new Date(endTs).toISOString();

      // Build API URL
      const url = new URL(`${getDataApiHost()}/telemetry/customers/${customerId}/energy/devices/totals`);
      url.searchParams.set('startTime', startISO);
      url.searchParams.set('endTime', endISO);
      url.searchParams.set('deep', '1');
      if (granularity) {
        url.searchParams.set('granularity', granularity);
      }

      LogHelper.log(`[MyIOUtils] fetchEnergyDayConsumption: ${url.toString()}`);

      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          window.MyIOUtils?.handleUnauthorizedError('fetchEnergyDayConsumption');
        }
        throw new Error(`API error: ${res.status}`);
      }

      const json = await res.json();
      LogHelper.log(`[MyIOUtils] fetchEnergyDayConsumption: Got ${json?.length || 0} devices`);
      return json;
    } catch (error) {
      LogHelper.error('[MyIOUtils] fetchEnergyDayConsumption error:', error);
      return [];
    }
  },

  /**
   * Fetch energy or water device totals for Metas (goals) chart
   * Supports optional profileId filter (e.g. energy-entry: f431d17a-ec11-45e0-b92c-83a0d3b6d942)
   * @param {string} custId - Customer ingestion ID
   * @param {string} domain - 'energy' | 'water'
   * @param {number} startTs - Start timestamp in ms
   * @param {number} endTs - End timestamp in ms
   * @param {string} granularity - '1d' | '1h' (default '1d')
   * @param {string|null} profileId - Optional profileId to filter by device group
   * @returns {Promise<Array>} Array of device totals
   */
  fetchGoalsDayTotals: async (custId, domain, startTs, endTs, granularity = '1d', profileId = null) => {
    try {
      const creds = window.MyIOOrchestrator?.getCredentials?.();
      if (!creds?.CLIENT_ID || !creds?.CLIENT_SECRET) {
        LogHelper.error('[MyIOUtils] fetchGoalsDayTotals: No credentials available');
        return [];
      }
      const MyIOLib = (typeof MyIOLibrary !== 'undefined' && MyIOLibrary) || window.MyIOLibrary;
      if (!MyIOLib?.buildMyioIngestionAuth) {
        LogHelper.error('[MyIOUtils] fetchGoalsDayTotals: MyIOLibrary.buildMyioIngestionAuth not available');
        return [];
      }
      const myIOAuth = MyIOLib.buildMyioIngestionAuth({
        dataApiHost: getDataApiHost(),
        clientId: creds.CLIENT_ID,
        clientSecret: creds.CLIENT_SECRET,
      });
      const token = await myIOAuth.getToken();
      if (!token) {
        LogHelper.error('[MyIOUtils] fetchGoalsDayTotals: Failed to get token');
        return [];
      }
      const url = new URL(`${getDataApiHost()}/telemetry/customers/${custId}/${domain}/devices/totals`);
      url.searchParams.set('startTime', new Date(startTs).toISOString());
      url.searchParams.set('endTime', new Date(endTs).toISOString());
      url.searchParams.set('deep', '1');
      if (granularity) url.searchParams.set('granularity', granularity);
      if (profileId) url.searchParams.set('groupIds', profileId);
      LogHelper.log(`[MyIOUtils] fetchGoalsDayTotals (${domain}): ${url.toString()}`);
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          window.MyIOUtils?.handleUnauthorizedError?.('fetchGoalsDayTotals');
        }
        throw new Error(`API error: ${res.status}`);
      }
      const payload = await res.json();
      // O endpoint /devices/totals retorna { data: [...], summary: {...} } — NÃO um array puro.
      // Ler payload.length dava undefined → "Got 0 devices" e nada plotava. Aceita ambos os shapes.
      const json = Array.isArray(payload) ? payload : (payload?.data ?? []);
      LogHelper.log(`[MyIOUtils] fetchGoalsDayTotals (${domain}): Got ${json.length} devices`);
      // Para água (sem filtro por groupId), curar lista via orchestrator
      if (!profileId && Array.isArray(json) && json.length > 0) {
        let orchItems = window.MyIOOrchestratorData?.[domain]?.items || [];
        if (!orchItems.length && window.MyIOOrchestrator?.hydrateDomain) {
          try {
            const fetched = await Promise.race([
              window.MyIOOrchestrator.hydrateDomain(domain, {
                startISO: new Date(startTs).toISOString(),
                endISO: new Date(endTs).toISOString(),
                granularity: 'HOUR',
              }),
              new Promise((r) => setTimeout(() => r([]), 4000)),
            ]);
            orchItems =
              Array.isArray(fetched) && fetched.length
                ? fetched
                : window.MyIOOrchestratorData?.[domain]?.items || [];
          } catch (err) {
            LogHelper.warn('[MyIOUtils] fetchGoalsDayTotals: hydrate falhou —', err.message);
          }
        }
        if (orchItems.length > 0) {
          const validIds = new Set(orchItems.flatMap((it) => [it.ingestionId, it.id].filter(Boolean)));
          const filtered = json.filter((dv) => validIds.has(dv.id) || validIds.has(dv.ingestionId));
          LogHelper.log(
            `[MyIOUtils] fetchGoalsDayTotals (${domain}): ${json.length} → ${filtered.length} após curação`
          );
          return filtered;
        }
      }
      return json;
    } catch (error) {
      LogHelper.error('[MyIOUtils] fetchGoalsDayTotals error:', error);
      return [];
    }
  },
  /**
   * Série de consumo do range INTEIRO numa única request (endpoint agregado /{domain}/,
   * não /devices/totals). Evita as N requests por dia do GoalsModal.
   * @returns {Promise<Array<{timestamp: string, value: number}>>} série agregada por timestamp.
   */
  fetchGoalsConsumptionSeries: async (
    custId,
    domain,
    startTs,
    endTs,
    granularity = '1d',
    profileId = null
  ) => {
    try {
      const creds = window.MyIOOrchestrator?.getCredentials?.();
      if (!creds?.CLIENT_ID || !creds?.CLIENT_SECRET) {
        LogHelper.error('[MyIOUtils] fetchGoalsConsumptionSeries: No credentials available');
        return [];
      }
      const MyIOLib = (typeof MyIOLibrary !== 'undefined' && MyIOLibrary) || window.MyIOLibrary;
      if (!MyIOLib?.buildMyioIngestionAuth) return [];
      const myIOAuth = MyIOLib.buildMyioIngestionAuth({
        dataApiHost: getDataApiHost(),
        clientId: creds.CLIENT_ID,
        clientSecret: creds.CLIENT_SECRET,
      });
      const token = await myIOAuth.getToken();
      if (!token) return [];
      const url = new URL(`${getDataApiHost()}/telemetry/customers/${custId}/${domain}/`);
      url.searchParams.set('startTime', new Date(startTs).toISOString());
      url.searchParams.set('endTime', new Date(endTs).toISOString());
      url.searchParams.set('deep', '1');
      if (granularity) url.searchParams.set('granularity', granularity);
      if (profileId) url.searchParams.set('groupIds', profileId);
      LogHelper.log(`[MyIOUtils] fetchGoalsConsumptionSeries (${domain}): ${url.toString()}`);
      const res = await fetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          window.MyIOUtils?.handleUnauthorizedError?.('fetchGoalsConsumptionSeries');
        }
        throw new Error(`API error: ${res.status}`);
      }
      const payload = await res.json();
      const arr = Array.isArray(payload) ? payload : (payload?.data ?? []);
      // Agrega por timestamp (normalmente 1 entidade quando filtrado por grupo).
      const byTs = new Map();
      for (const ent of arr) {
        for (const pt of ent?.consumption || []) {
          if (!pt) continue;
          byTs.set(pt.timestamp, (byTs.get(pt.timestamp) || 0) + (Number(pt.value) || 0));
        }
      }
      const series = Array.from(byTs, ([timestamp, value]) => ({ timestamp, value }));
      LogHelper.log(`[MyIOUtils] fetchGoalsConsumptionSeries (${domain}): ${series.length} pontos`);
      return series;
    } catch (error) {
      LogHelper.error('[MyIOUtils] fetchGoalsConsumptionSeries error:', error);
      return [];
    }
  },
  fetchGoalsTemperature: async (startTs, endTs, granularity = '1d') => {
    try {
      const creds = window.MyIOOrchestrator?.getCredentials?.();
      if (!creds?.CLIENT_ID || !creds?.CLIENT_SECRET) return [];
      const MyIOLib = (typeof MyIOLibrary !== 'undefined' && MyIOLibrary) || window.MyIOLibrary;
      if (!MyIOLib?.buildMyioIngestionAuth) return [];
      const myIOAuth = MyIOLib.buildMyioIngestionAuth({
        dataApiHost: getDataApiHost(),
        clientId: creds.CLIENT_ID,
        clientSecret: creds.CLIENT_SECRET,
      });
      const token = await myIOAuth.getToken();
      if (!token) return [];
      let tempItems =
        window.MyIOOrchestratorData?.temperature?.items || window.STATE?.temperature?.items || [];
      if (!tempItems.length && window.MyIOOrchestrator?.hydrateDomain) {
        try {
          const fetched = await Promise.race([
            window.MyIOOrchestrator.hydrateDomain('temperature', {
              startISO: new Date(startTs).toISOString(),
              endISO: new Date(endTs).toISOString(),
              granularity: 'HOUR',
            }),
            new Promise((r) => setTimeout(() => r([]), 4000)),
          ]);
          tempItems =
            Array.isArray(fetched) && fetched.length
              ? fetched
              : window.MyIOOrchestratorData?.temperature?.items || [];
        } catch (err) {
          LogHelper.warn('[MyIOUtils] fetchGoalsTemperature: hydrate falhou —', err.message);
        }
      }
      if (!tempItems.length) return [];
      const host = getDataApiHost().replace(/\/api\/v1\/?$/, '');
      const startISO = new Date(startTs).toISOString().split('.')[0] + '-03:00';
      const endISO = new Date(endTs).toISOString().split('.')[0] + '-03:00';
      const results = await Promise.all(
        tempItems.slice(0, 15).map(async (dev) => {
          const ingestionId = dev.ingestionId || dev.id;
          if (!ingestionId) return null;
          try {
            const url =
              `${host}/api/v1/telemetry/devices/${ingestionId}/temperature` +
              `?startTime=${encodeURIComponent(startISO)}&endTime=${encodeURIComponent(endISO)}` +
              `&granularity=${granularity}&deep=0`;
            const resp = await fetch(url, {
              headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            });
            if (!resp.ok) return null;
            const data = await resp.json();
            const deviceData = Array.isArray(data) ? data[0] : data;
            return {
              id: ingestionId,
              name: deviceData?.name || dev.label || dev.name || ingestionId,
              consumption: deviceData?.consumption || [],
            };
          } catch {
            return null;
          }
        })
      );
      LogHelper.log(`[MyIOUtils] fetchGoalsTemperature: ${results.filter(Boolean).length} sensores`);
      return results.filter(Boolean);
    } catch (error) {
      LogHelper.error('[MyIOUtils] fetchGoalsTemperature error:', error);
      return [];
    }
  },
});
// Expose customerTB_ID via getter (reads from MyIOOrchestrator when available)
// Check if property already exists to avoid "Cannot redefine property" error
if (!Object.prototype.hasOwnProperty.call(window.MyIOUtils, 'customerTB_ID')) {
  Object.defineProperty(window.MyIOUtils, 'customerTB_ID', {
    get: () => window.MyIOOrchestrator?.customerTB_ID || null,
    enumerable: true,
    configurable: true, // Allow redefinition if needed
  });
}

// ── Goals JSON cache ─────────────────────────────────────────────────────────
// Busca os JSONs de metas configurados em goalsJsonUrls e armazena em
// window.MyIOUtils.goalsData[domain]. Não-bloqueante: falhas são silenciosas.
// Futuramente substituir o fetch direto por chamada ao endpoint GCDR do customer.
async function _fetchAndCacheGoalsData(urls) {
  if (!urls) return;
  const domains = ['energy', 'water', 'temperature'];
  for (const domain of domains) {
    const url = urls[domain];
    if (!url) continue;
    try {
      const res = await fetch(url);
      if (res.ok) {
        window.MyIOUtils.goalsData[domain] = await res.json();
        LogHelper.log(`[MAIN_VIEW] Goals JSON carregado (${domain})`);
      } else {
        LogHelper.warn(`[MAIN_VIEW] goalsJson fetch status ${res.status} (${domain})`);
      }
    } catch (e) {
      LogHelper.warn(`[MAIN_VIEW] goalsJson fetch falhou (${domain}):`, e?.message);
    }
  }
}

// ── Goals (metas) via GCDR — RFC-0046 ────────────────────────────────────────
// As metas vêm do GCDR Goals API (GET /api/v1/customers/:id/goals). Popula
// window.MyIOUtils.goalsData[domain] com o envelope { success, data:{ tree } } que
// o GoalsModal lê (data.tree.{annual,monthly,daily,hourly}). granularity=hour retorna
// todos os níveis: annual+monthly+daily+hourly (chave "MM-DDThh").
// Auth: X-API-Key (customer key gcdr_cust_*, scope goals:read) + X-Tenant-ID (igual às
// demais chamadas GCDR deste controller — sem o tenant a API responde 401). Falhas silenciosas.
async function _fetchGoalsFromGCDR(gcdrApiBaseUrl, gcdrCustomerId, gcdrApiKey, gcdrTenantId) {
  if (!gcdrApiBaseUrl || !gcdrCustomerId || !gcdrApiKey) {
    LogHelper.warn(
      '[MAIN_VIEW] Goals GCDR: credenciais ausentes (gcdrApiBaseUrl/gcdrCustomerId/gcdrApiKey).'
    );
    return;
  }
  // gcdrApiBaseUrl pode ou não trazer /api/v1 — normaliza e anexa o path do contrato.
  const root = String(gcdrApiBaseUrl)
    .replace(/\/+$/, '')
    .replace(/\/api\/v1$/, '');
  const year = new Date().getFullYear();
  const DOMAIN_MAP = { energy: 'ENERGY', water: 'WATER', temperature: 'TEMPERATURE' };
  window.MyIOUtils.goalsData = window.MyIOUtils.goalsData || { energy: null, water: null, temperature: null };
  for (const [domain, gcdrDomain] of Object.entries(DOMAIN_MAP)) {
    const url =
      `${root}/api/v1/customers/${encodeURIComponent(gcdrCustomerId)}/goals` +
      `?domain=${gcdrDomain}&year=${year}&granularity=hour`;
    try {
      const res = await fetch(url, {
        headers: { 'X-API-Key': gcdrApiKey, 'X-Tenant-ID': gcdrTenantId || '', Accept: 'application/json' },
      });
      if (!res.ok) {
        LogHelper.warn(`[MAIN_VIEW] Goals GCDR ${gcdrDomain}: HTTP ${res.status}`);
        continue;
      }
      const body = await res.json();
      // Envelope GCDR: { success, data: { domain, unit, year, version, tree }, meta }.
      // O GoalsModal lê goalsData[domain].data.tree → guardamos o envelope inteiro.
      if (body?.success && body?.data?.tree) {
        window.MyIOUtils.goalsData[domain] = body;
        LogHelper.log(`[MAIN_VIEW] Goals GCDR carregado (${domain}) v${body.data.version ?? '?'}`);
      } else {
        LogHelper.warn(`[MAIN_VIEW] Goals GCDR ${gcdrDomain}: resposta sem tree`, body?.error?.code || '');
      }
    } catch (e) {
      LogHelper.warn(`[MAIN_VIEW] Goals GCDR ${gcdrDomain} fetch falhou:`, e?.message);
    }
  }
}

// ── RFC-0241: Metas e Tarifas (card do hub ⚙️ Configurações do MENU) ─────────────
// A MAIN é a dona: credenciais GCDR (lidas do orquestrador), chamadas da lib e eventos.
// O MENU só renderiza o card e chama window.MyIOUtils.openGoalsTariffs() — nunca lê
// credenciais nem window.MyIOLibrary. Gate de UX apenas: o GCDR é quem deve impor o
// escopo de escrita da chave (RFC-0241 §6). Overrides de dev do simulador
// (window.GCDR_CUSTOMER_API_KEY / localStorage 'gcdr_customer_api_key') NÃO são portados.
const GOALS_TARIFFS_GOALS_DOMAIN = { energy: 'ENERGY', water: 'WATER', temperature: 'TEMPERATURE' };

/** SuperAdmin (@myio.com.br) OU admin do usuário, estreitado por restrict_view (menu.settings.goalsTariffs). */
function _computeCanManageGoalsTariffs() {
  const u = window.MyIOUtils || {};
  const eligible = u.SuperAdmin === true || u.UserAdmin === true;
  const isFV = typeof u.isFeatureVisible === 'function' ? u.isFeatureVisible : () => true;
  return eligible && isFV(['menu', 'settings', 'goalsTariffs']);
}

/** Credenciais GCDR publicadas pela MAIN no orquestrador (SERVER_SCOPE do customer). */
function _goalsTariffsCreds() {
  const o = window.MyIOOrchestrator || {};
  return {
    // Alguns customers salvam o host já com /api/v1 — os clientes da lib anexam o path.
    baseUrl: String(o.gcdrApiBaseUrl || '')
      .replace(/\/+$/, '')
      .replace(/\/api\/v1$/, ''),
    customerId: o.gcdrCustomerId || '',
    tenantId: o.gcdrTenantId || '',
    apiKey: o.gcdrApiKey || '',
  };
}

/** Metas salvas → recarrega goalsData (GoalsModal) e avisa os widgets (mesmo evento do simulador). */
async function _onGoalsTariffsGoalsSaved(writeResult) {
  const c = _goalsTariffsCreds();
  try {
    await _fetchGoalsFromGCDR(c.baseUrl, c.customerId, c.apiKey, c.tenantId);
  } catch (err) {
    LogHelper.warn('[MAIN_VIEW] RFC-0241: recarga de metas falhou:', err?.message || err);
  }
  window.dispatchEvent(
    new CustomEvent('myio:goals-updated', {
      detail: { customerId: c.customerId, version: writeResult?.version ?? null, writeResult, ts: Date.now() },
    })
  );
}

function _openGoalsTariffsManage(tab) {
  const Lib = window.MyIOLibrary;
  const c = _goalsTariffsCreds();
  Lib.openGoalsPanel({
    customerId: c.customerId,
    apiKey: c.apiKey,
    baseUrl: c.baseUrl,
    // Igual ao _fetchGoalsFromGCDR: com o tenant quando houver (F-4 da RFC-0241).
    tenantId: c.tenantId || undefined,
    domain: GOALS_TARIFFS_GOALS_DOMAIN[tab] || 'ENERGY',
    locale: 'pt-BR',
    theme: window.MyIOUtils?.theme || undefined,
    onSaved: (writeResult) => {
      LogHelper.log('[MAIN_VIEW] RFC-0241: metas salvas (GCDR) v', writeResult?.version);
      _onGoalsTariffsGoalsSaved(writeResult);
    },
  });
}

function _openGoalsTariffsPricing(tab) {
  const Lib = window.MyIOLibrary;
  const c = _goalsTariffsCreds();
  const handle = Lib.openPricingPanel({
    customers: [
      {
        tbId: window.MyIOOrchestrator?.customerTB_ID || '',
        gcdrCustomerId: c.customerId,
        title: window.MyIOUtils?.customerName || 'Shopping',
      },
    ],
    lockCustomer: true, // dashboard de um único shopping
    currentUserEmail: window.MyIOUtils?.currentUserEmail || '',
    // Permissão afirmada pela MAIN: admin do usuário não-@myio também edita (F-3).
    allowed: _computeCanManageGoalsTariffs(),
    domain: tab === 'water' ? 'water' : 'energy',
    theme: window.MyIOUtils?.theme || undefined,
    // Sempre com tariffApi (F-2): persistência real no GCDR, nunca o protótipo em localStorage.
    tariffApi: { baseUrl: c.baseUrl, apiKey: c.apiKey, tenantId: c.tenantId || undefined },
  });
  // 'save' do painel é otimista (antes da escrita na API terminar): o evento informa a
  // última entrada alterada; consumidores devem reler as tarifas no GCDR.
  handle?.on?.('save', (entries) => {
    const list = Array.isArray(entries) ? entries : [];
    const last = list
      .slice()
      .sort((a, b) => String(b?.updatedAt || '').localeCompare(String(a?.updatedAt || '')))[0];
    const yearSrc = last?.periodKey || last?.start || '';
    window.dispatchEvent(
      new CustomEvent('myio:tariffs-updated', {
        detail: {
          customerId: c.customerId,
          domain: last?.domain || null,
          category: last?.category || null,
          year: /^\d{4}/.test(yearSrc) ? Number(yearSrc.slice(0, 4)) : null,
          version: last?.version ?? null,
          ts: Date.now(),
        },
      })
    );
  });
  // Aba Categorias pode ter movido devices entre categorias → revalora ao fechar (RFC-0081).
  handle?.on?.('close', () => {
    window.dispatchEvent(
      new CustomEvent('myio:tariffs-updated', {
        detail: { customerId: c.customerId, source: 'pricing-close', ts: Date.now() },
      })
    );
  });
}

/**
 * RFC-0241 §4.4 — abre o picker "🎯 Metas e Tarifas" (lib openGoalsTariffsHub).
 * Retorna true quando o picker abriu. Definida no escopo do módulo (antes de qualquer
 * await do onInit) e presa ao MyIOUtils — independe da ordem stub/fallback do orquestrador.
 */
window.MyIOUtils.openGoalsTariffs = function openGoalsTariffs(opts = {}) {
  const Lib = window.MyIOLibrary;
  // Defesa em profundidade (o MENU já esconde o card): ainda é só UX.
  if (!_computeCanManageGoalsTariffs()) {
    LogHelper.warn('[MAIN_VIEW] RFC-0241: openGoalsTariffs negado (usuário sem permissão).', opts?.source || '');
    return false;
  }
  const c = _goalsTariffsCreds();
  if (!c.customerId) {
    toastError(
      'Este shopping não está vinculado ao GCDR: defina o atributo gcdrCustomerId no customer (SERVER_SCOPE) — o GCDR Sync faz esse vínculo.'
    );
    return false;
  }
  if (!c.baseUrl || !c.apiKey) {
    toastError(
      'Configuração do GCDR ausente: defina o atributo gcdrApiKey no customer (SERVER_SCOPE) e o setting "GCDR API Base URL" do widget.'
    );
    return false;
  }
  if (typeof Lib?.openGoalsTariffsHub !== 'function') {
    toastError('Metas e Tarifas indisponível — atualize a myio-js-library.');
    return false;
  }

  const tab = window.MyIOOrchestrator?.getVisibleTab?.() || 'energy';
  const AREA_LABEL = { manage: 'Gestão de Metas', compare: 'Metas × Consumo', tariffs: 'Tarifas' };
  Lib.openGoalsTariffsHub({
    entityLabel: 'shopping',
    theme: window.MyIOUtils?.theme || undefined,
    footer: { customerName: window.MyIOUtils?.customerName || '', libVersion: Lib.version },
    handlers: {
      manage: typeof Lib.openGoalsPanel === 'function' ? () => _openGoalsTariffsManage(tab) : undefined,
      // Metas × Consumo: implementação única no MENU (openGoalsModal) — pedida por evento.
      compare: () =>
        window.dispatchEvent(new CustomEvent('myio:open-goals-modal', { detail: { source: 'goals-tariffs' } })),
      tariffs: typeof Lib.openPricingPanel === 'function' ? () => _openGoalsTariffsPricing(tab) : undefined,
    },
    onError: (err, area) => {
      LogHelper.error(`[MAIN_VIEW] RFC-0241: falha ao abrir ${area}:`, err);
      toastError(`Falha ao abrir ${AREA_LABEL[area] || area}: ${err?.message || err}`);
    },
  });
  LogHelper.log('[MAIN_VIEW] RFC-0241: Metas e Tarifas aberto', opts?.source || '');
  return true;
};
// ── fim RFC-0241 (Metas e Tarifas) ──────────────────────────────────────────────

// ── RFC-0241 Part B: modo "R$ em vez de kWh/m³" ──────────────────────────────────
// A MAIN é a dona: estado (MyIOUtils.valueDisplayMode), preferência por usuário × shopping
// (localStorage, try/catch), valoração (lib valuateDomainMoney — "segmentos de preço
// constante": 1 /devices/totals por segmento; período com preço único reaproveita os
// totais já carregados → zero chamadas extras) e os eventos myio:value-display-mode-updated /
// myio:money-valuation-ready. Os filhos leem MyIOUtils.getItemMoney / formatMoneyTotal e só
// PEDEM a troca via MyIOUtils.setValueDisplayMode (a MAIN revalida a elegibilidade).
// Público v1 (Q6): quem gerencia metas/tarifas (_computeCanManageGoalsTariffs). Temperatura
// e Entrada (Q8) nunca são valoradas. Gráficos continuam em unidade física.
const MONEY_DOMAINS = ['energy', 'water'];
const MONEY_TARIFF_REFRESH_MS = 1500; // o 'save' do painel é otimista: relê depois da escrita
const _moneyState = {
  mode: 'physical', // efetivo
  requested: null, // escolha da sessão (null = usar a salva)
  available: false,
  availabilityPromise: null,
  rule: null, // moneyCategoryRule (SERVER_SCOPE do customer)
  rev: 0, // muda a cada tariffs-updated / troca de regra → invalida resultados
  results: { energy: null, water: null }, // { periodKey, rev, result }
  running: { energy: null, water: null }, // { periodKey, rev, promise }
  treeCache: new Map(), // `${rev}|${domain}|${category}|${year}` → Promise
  deviceCats: null, // { rev, promise: Promise<Map<gcdrDeviceId, tariffCategory>> } (RFC-0081)
};
window.MyIOUtils.valueDisplayMode = 'physical';
window.MyIOUtils.moneyDisplayAvailable = false;

const _moneyLib = () => window.MyIOLibrary || {};
const _moneyBaseKey = (pKey) => String(pKey || '').split('_recalc_')[0];

function _moneyEligible() {
  return _computeCanManageGoalsTariffs();
}

function _moneyStorageKey() {
  const user = window.MyIOUtils?.currentUserId || 'anon';
  const cust = window.MyIOOrchestrator?.customerTB_ID || window.__myioCustomerTB_ID || 'default';
  return `myio:value-display-mode:v1:${user}:${cust}`;
}

function _moneyReadStored() {
  try {
    return localStorage.getItem(_moneyStorageKey()) === 'money' ? 'money' : 'physical';
  } catch {
    return 'physical'; // modo privado / storage bloqueado
  }
}

function _moneyWriteStored(mode) {
  try {
    localStorage.setItem(_moneyStorageKey(), mode);
  } catch {
    /* sem storage — vale só para esta sessão */
  }
}

/** Atributo moneyCategoryRule do customer (Q3): grupo do dashboard → categoria tarifária. */
function _moneySetCategoryRule(raw) {
  const parse = _moneyLib().parseMoneyCategoryRule;
  const next = raw != null && typeof parse === 'function' ? parse(raw) : null;
  if (JSON.stringify(next) !== JSON.stringify(_moneyState.rule)) {
    _moneyState.rule = next;
    _moneyState.rev += 1;
  }
  LogHelper.log('[MAIN_VIEW] RFC-0241: moneyCategoryRule =', _moneyState.rule || '(ausente → dispositivos sem categoria)');
}

function _moneyTariffClient() {
  const c = _goalsTariffsCreds();
  const create = _moneyLib().createTariffApiClient;
  if (!c.baseUrl || !c.customerId || !c.apiKey || typeof create !== 'function') return null;
  return {
    customerId: c.customerId,
    client: create({ baseUrl: c.baseUrl, apiKey: c.apiKey, tenantId: c.tenantId || undefined }),
  };
}

function _moneyCoverageSummary() {
  const out = {};
  MONEY_DOMAINS.forEach((d) => {
    const r = _moneyState.results[d]?.result;
    if (r) out[d] = r.coverage;
  });
  return out;
}

function _moneyBroadcastMode(source) {
  window.MyIOUtils.valueDisplayMode = _moneyState.mode;
  window.MyIOUtils.moneyDisplayAvailable = _moneyState.available;
  const tab = window.MyIOOrchestrator?.getVisibleTab?.();
  window.dispatchEvent(
    new CustomEvent('myio:value-display-mode-updated', {
      detail: {
        mode: _moneyState.mode,
        available: _moneyState.available,
        eligible: _moneyEligible(),
        periodKey: window.MyIOOrchestratorData?.[tab]?.periodKey || null,
        coverage: _moneyCoverageSummary(),
        source: source || 'main',
        ts: Date.now(),
      },
    })
  );
}

/** A API de tarifas respondeu (1 GET leve) → moneyDisplayAvailable. Só para usuários elegíveis. */
function _moneyCheckAvailability(force = false) {
  if (_moneyState.availabilityPromise && !force) return _moneyState.availabilityPromise;
  const t = _moneyEligible() ? _moneyTariffClient() : null;
  if (!t) {
    _moneyState.available = false;
    window.MyIOUtils.moneyDisplayAvailable = false;
    return Promise.resolve(false);
  }
  _moneyState.availabilityPromise = t.client
    .getTariff(
      { customerId: t.customerId, domain: 'ENERGY', category: 'SPECIFIC', year: new Date().getFullYear() },
      'year'
    )
    .then(() => true)
    .catch((err) => {
      LogHelper.warn('[MAIN_VIEW] RFC-0241: API de tarifas indisponível —', err?.code || err?.message || err);
      return false;
    })
    .then((ok) => {
      _moneyState.available = ok;
      window.MyIOUtils.moneyDisplayAvailable = ok;
      return ok;
    });
  return _moneyState.availabilityPromise;
}

function _moneyLoadTree(t, sel) {
  const key = `${_moneyState.rev}|${sel.domain}|${sel.category}|${sel.year}`;
  if (!_moneyState.treeCache.has(key)) {
    const p = t.client.getTariff({ customerId: t.customerId, ...sel }, 'hour').catch((err) => {
      LogHelper.warn(`[MAIN_VIEW] RFC-0241: tarifa ${sel.domain}/${sel.category}/${sel.year} falhou —`, err?.code || err);
      _moneyState.treeCache.delete(key); // não fixa a falha no cache
      return null;
    });
    _moneyState.treeCache.set(key, p);
  }
  return _moneyState.treeCache.get(key);
}

/**
 * Categoria tarifária de cada device (GCDR device.tariffCategory, RFC-0081) — é ela que
 * define a tarifa; a regra moneyCategoryRule (grupo → categoria) fica só como reserva.
 * 1 listagem paginada por revisão; falha → mapa vazio (cai na regra).
 */
function _moneyLoadDeviceCategories(t) {
  const rev = _moneyState.rev;
  if (_moneyState.deviceCats?.rev === rev) return _moneyState.deviceCats.promise;
  // Lib antiga (sem listCustomerDevices) → sem categorias por device; vale só a regra.
  if (typeof t.client?.listCustomerDevices !== 'function') return Promise.resolve(new Map());
  const promise = Promise.resolve()
    .then(() => t.client.listCustomerDevices(t.customerId))
    .then((list) => {
      const map = new Map();
      (list || []).forEach((d) => d?.id && d.tariffCategory && map.set(String(d.id), String(d.tariffCategory)));
      LogHelper.log(`[MAIN_VIEW] RFC-0241: ${map.size} device(s) com categoria tarifária no GCDR`);
      return map;
    })
    .catch((err) => {
      LogHelper.warn('[MAIN_VIEW] RFC-0241: categorias dos devices indisponíveis —', err?.code || err?.message || err);
      if (_moneyState.deviceCats?.promise === promise) _moneyState.deviceCats = null; // não fixa a falha
      return new Map();
    });
  _moneyState.deviceCats = { rev, promise };
  return promise;
}

/** Devices valoráveis do domínio a partir do STATE (grupo RFC-0207) + totais do período. */
function _moneyDevicesOf(domain, catByGcdrId) {
  const st = window.STATE?.[domain] || {};
  const devices = [];
  const totals = new Map();
  Object.keys(st).forEach((group) => {
    if (group === 'summary' || group === 'manual' || group.startsWith('_')) return;
    (st[group]?.items || []).forEach((it) => {
      const key = it?.ingestionId ? String(it.ingestionId) : '';
      if (!key) return;
      const category = (it.gcdrDeviceId && catByGcdrId?.get(String(it.gcdrDeviceId))) || null;
      devices.push({ key, group, category });
      totals.set(key, Number(it.value) || 0);
    });
  });
  return { devices, totals };
}

/** item.money nos itens publicados — só em modo R$ (modo físico: payload intocado, AC-11). */
function _moneyAnnotate(domain, result) {
  const data = window.MyIOOrchestratorData?.[domain];
  const lists = [data?.items, data?.allItems];
  lists.forEach((list) =>
    (list || []).forEach((it) => {
      if (!it) return;
      const m = result && it.ingestionId ? result.byKey.get(String(it.ingestionId)) : null;
      if (m) it.money = m;
      else if ('money' in it) delete it.money;
    })
  );
}

function _moneyValuateDomain(domain) {
  if (!MONEY_DOMAINS.includes(domain)) return Promise.resolve(null);
  const Lib = _moneyLib();
  const data = window.MyIOOrchestratorData?.[domain];
  const period = window.MyIOOrchestrator?.getCurrentPeriod?.();
  const pKey = _moneyBaseKey(data?.periodKey);
  if (!data?.items?.length || !period?.startISO || !period?.endISO || /:(loading|failed)$/.test(pKey)) {
    return Promise.resolve(null);
  }
  const rev = _moneyState.rev;
  const cached = _moneyState.results[domain];
  if (cached && cached.periodKey === pKey && cached.rev === rev) return Promise.resolve(cached.result);
  const running = _moneyState.running[domain];
  if (running && running.periodKey === pKey && running.rev === rev) return running.promise;

  const t = _moneyTariffClient();
  if (!t || typeof Lib.valuateDomainMoney !== 'function') return Promise.resolve(null);

  const custIng = window.MyIOOrchestrator?.getCredentials?.()?.CUSTOMER_ING_ID || '';
  const fetchTotals = window.MyIOUtils?.fetchGoalsDayTotals;
  const valueOf = (row) => Number(row?.total_value ?? row?.total_volume ?? row?.total_pulses ?? 0);

  // Categoria por device (GCDR) primeiro; a regra por grupo é só a reserva.
  const promise = _moneyLoadDeviceCategories(t)
    .then((catByGcdrId) => {
      const { devices, totals } = _moneyDevicesOf(domain, catByGcdrId);
      return Lib.valuateDomainMoney({
        domain,
        startTs: Date.parse(period.startISO),
        endTs: Date.parse(period.endISO),
        devices,
        rule: _moneyState.rule,
        loadTree: (sel) => _moneyLoadTree(t, sel),
        periodTotals: totals,
        // Segmento de preço constante → /devices/totals (mesmo deep/filtros da MAIN)
        fetchSegmentTotals:
          custIng && typeof fetchTotals === 'function'
            ? async (startTs, endTs) => {
                const rows = await fetchTotals(custIng, domain, startTs, endTs, null);
                const map = new Map();
                (rows || []).forEach((row) => row?.id && map.set(String(row.id), valueOf(row)));
                return map;
              }
            : undefined,
      });
    })
    .then((result) => {
      // Período/regra mudou durante o cálculo → descarta (a run nova publica)
      if (_moneyBaseKey(window.MyIOOrchestratorData?.[domain]?.periodKey) !== pKey || _moneyState.rev !== rev) {
        return null;
      }
      _moneyState.results[domain] = { periodKey: pKey, rev, result };
      if (_moneyState.mode === 'money') _moneyAnnotate(domain, result);
      LogHelper.log(
        `[MAIN_VIEW] RFC-0241: ${domain} valorado — ${result.coverage.covered}/${result.coverage.total} completos, ` +
          `${result.plan.segments.length} segmento(s), ${result.segmentFetches} chamada(s) extra(s)`
      );
      window.dispatchEvent(
        new CustomEvent('myio:money-valuation-ready', {
          detail: { domain, periodKey: pKey, coverage: result.coverage, ts: Date.now() },
        })
      );
      return result;
    })
    .finally(() => {
      if (_moneyState.running[domain]?.promise === promise) _moneyState.running[domain] = null;
    });
  _moneyState.running[domain] = { periodKey: pKey, rev, promise };
  return promise;
}

/** Chamado pelo emitProvide (choke point): revalora o domínio em modo R$ (período novo, refresh). */
function _moneyOnProvide(domain, pKey) {
  if (_moneyState.mode !== 'money' || !MONEY_DOMAINS.includes(domain)) return;
  if (/:(loading|failed)$/.test(String(pKey || ''))) return;
  const cached = _moneyState.results[domain];
  if (cached && cached.periodKey === _moneyBaseKey(pKey) && cached.rev === _moneyState.rev) {
    _moneyAnnotate(domain, cached.result); // re-emit do mesmo período (filtro de status)
    return;
  }
  _moneyValuateDomain(domain).catch((err) => LogHelper.warn('[MAIN_VIEW] RFC-0241: valoração falhou —', err));
}

/** Resultado vigente do domínio (null se outro período / outra revisão de tarifas). */
function _moneyCurrentResult(domain) {
  const r = _moneyState.results[domain];
  if (!r || r.rev !== _moneyState.rev) return null;
  if (r.periodKey !== _moneyBaseKey(window.MyIOOrchestratorData?.[domain]?.periodKey)) return null;
  return r.result;
}

async function _moneyActivate(source) {
  const busy = window.MyIOOrchestrator;
  try {
    busy?.showGlobalBusy?.('money', 'Calculando custo estimado…', 60000);
  } catch {
    /* busy é opcional */
  }
  try {
    _moneyState.mode = 'money';
    const loaded = MONEY_DOMAINS.filter((d) => window.MyIOOrchestratorData?.[d]?.items?.length);
    const results = await Promise.all(loaded.map((d) => _moneyValuateDomain(d)));
    loaded.forEach((d, i) => results[i] && _moneyAnnotate(d, results[i]));
  } catch (err) {
    LogHelper.error('[MAIN_VIEW] RFC-0241: falha ao ativar o modo R$ —', err);
    _moneyState.mode = 'physical';
    MONEY_DOMAINS.forEach((d) => _moneyAnnotate(d, null));
    toastError('Não foi possível calcular o custo estimado agora. Exibindo kWh/m³.');
  } finally {
    try {
      busy?.hideGlobalBusy?.('money');
    } catch {
      /* noop */
    }
  }
  _moneyBroadcastMode(source);
  return _moneyState.mode;
}

function _moneyDeactivate(source) {
  _moneyState.mode = 'physical';
  MONEY_DOMAINS.forEach((d) => _moneyAnnotate(d, null));
  _moneyBroadcastMode(source);
  return 'physical';
}

/** Reaplica a preferência salva/da sessão contra elegibilidade + disponibilidade (AC-17). */
async function _moneyApplyPreference(source) {
  await _moneyCheckAvailability();
  const want = _moneyState.requested || _moneyReadStored();
  const ok = want === 'money' && _moneyEligible() && _moneyState.available;
  if (ok && _moneyState.mode !== 'money') return _moneyActivate(source);
  if (!ok && _moneyState.mode === 'money') return _moneyDeactivate(source);
  _moneyBroadcastMode(source); // HEADER descobre se mostra o controle
  return _moneyState.mode;
}

/** Único escritor do modo. Filhos chamam isto — nunca disparam o evento -updated. */
window.MyIOUtils.setValueDisplayMode = async function setValueDisplayMode(mode, opts = {}) {
  const want = mode === 'money' ? 'money' : 'physical';
  const source = opts?.source || 'unknown';
  if (want === 'physical') {
    _moneyState.requested = 'physical';
    _moneyWriteStored('physical');
    return _moneyDeactivate(source);
  }
  await _moneyCheckAvailability();
  if (!_moneyEligible() || !_moneyState.available) {
    LogHelper.warn('[MAIN_VIEW] RFC-0241: modo R$ negado (sem permissão ou API de tarifas indisponível).', source);
    _moneyBroadcastMode(source);
    return 'physical';
  }
  _moneyState.requested = 'money';
  _moneyWriteStored('money');
  return _moneyActivate(source);
};

window.MyIOUtils.getValueDisplayMode = () => _moneyState.mode;

/**
 * ED-1389: modo R$ ativo E valoração do período atual pronta para o domínio. Enquanto
 * revalora (troca de período, tarifas salvas) é false → os filhos mostram o físico (sem
 * "-"/"sem tarifa" falso) até o `myio:money-valuation-ready`.
 */
window.MyIOUtils.isMoneyReady = function isMoneyReady(domain) {
  return _moneyState.mode === 'money' && MONEY_DOMAINS.includes(domain) && !!_moneyCurrentResult(domain);
};

/** item.money do device (null = mostrar físico sem marcador: modo físico, temperatura, Entrada, ainda calculando). */
window.MyIOUtils.getItemMoney = function getItemMoney(itemOrKey, domain) {
  if (_moneyState.mode !== 'money' || !MONEY_DOMAINS.includes(domain)) return null;
  const result = _moneyCurrentResult(domain);
  if (!result) return null;
  const key = typeof itemOrKey === 'string' ? itemOrKey : itemOrKey?.ingestionId;
  return key ? result.byKey.get(String(key)) || null : null;
};

/**
 * Total em R$ de um conjunto (cabeçalho de grupo, KPI, dock). null = modo físico / nada
 * valorável. complete=true só quando TODOS os membros são 'complete' (senão: total físico +
 * "Cobertura incompleta (n de m)").
 */
window.MyIOUtils.formatMoneyTotal = function formatMoneyTotal(items, domain) {
  if (_moneyState.mode !== 'money' || !MONEY_DOMAINS.includes(domain) || !_moneyCurrentResult(domain)) return null;
  const Lib = _moneyLib();
  const list = (items || []).map((it) => window.MyIOUtils.getItemMoney(it, domain));
  if (!list.length || list.every((m) => m == null)) return null;
  const sum = Lib.sumItemMoney(list.map((m) => m || { state: 'missing' }));
  const complete = sum.state === 'complete';
  return {
    complete,
    amount: complete ? sum.amount : null,
    text: complete ? Lib.formatMoneyBRL(sum.amount) : null,
    covered: sum.covered,
    total: sum.total,
    markerHTML: complete ? '' : Lib.buildMoneyCoverageMarkerHTML(sum),
  };
};

/** Texto do valor de UM device: R$ quando completo, senão o físico de sempre. */
window.MyIOUtils.formatItemValue = function formatItemValue(item, domain) {
  const brl = _moneyLib().formatItemMoney?.(window.MyIOUtils.getItemMoney(item, domain));
  if (brl) return brl;
  const v = Number(item?.value) || 0;
  return domain === 'water' ? window.MyIOUtils.formatWaterWithSettings(v) : window.MyIOUtils.formatEnergyWithSettings(v);
};

/** params.money do AllReportModal (A6) — só em modo R$; físico continua a coluna principal. */
window.MyIOUtils.getReportMoney = function getReportMoney(domain) {
  const result = _moneyState.mode === 'money' ? _moneyCurrentResult(domain) : null;
  const build = _moneyLib().buildReportMoneyConfig;
  if (!result || typeof build !== 'function') return null;
  const period = window.MyIOOrchestrator?.getCurrentPeriod?.();
  return build(result, { period: period ? { startISO: period.startISO, endISO: period.endISO } : undefined });
};

// Tarifas salvas no painel → relê do GCDR e revalora sem recarregar a página (AC-18)
let _moneyTariffTimer = null;
_onWindow('myio:tariffs-updated', () => {
  _moneyState.rev += 1;
  _moneyState.treeCache.clear();
  clearTimeout(_moneyTariffTimer);
  _moneyTariffTimer = setTimeout(async () => {
    if (!_moneyState.available) await _moneyCheckAvailability(true);
    if (_moneyState.mode !== 'money') return _moneyApplyPreference('tariffs-updated');
    const loaded = MONEY_DOMAINS.filter((d) => window.MyIOOrchestratorData?.[d]?.items?.length);
    const results = await Promise.all(loaded.map((d) => _moneyValuateDomain(d).catch(() => null)));
    loaded.forEach((d, i) => results[i] && _moneyAnnotate(d, results[i]));
    _moneyBroadcastMode('tariffs-updated');
  }, MONEY_TARIFF_REFRESH_MS);
});

// Usuário conhecido (detectSuperAdmin) → elegibilidade + preferência salva
_onWindow('myio:user-info-ready', () => {
  _moneyState.availabilityPromise = null;
  _moneyApplyPreference('user-info').catch((err) => LogHelper.warn('[MAIN_VIEW] RFC-0241:', err));
});
// ── fim RFC-0241 Part B ─────────────────────────────────────────────────────────

// ── Filtro global "Status Disp." (GCDR device.status) ────────────────────────
// HEADER escolhe TODOS | ATIVOS | INATIVOS (| DESCONHECIDOS, só se houver device sem
// match no GCDR) e dispara `myio:device-status-filter`. A MAIN aplica o predicado em
// emitProvide — choke point único de cards (TELEMETRY), totais (STATE.summary →
// TELEMETRY_INFO) e relatórios (MyIOOrchestratorData[d].items → Reports Hub do MENU).
// GCDR device.status ∈ ACTIVE | INACTIVE | DELETED (DELETED conta como INATIVO).
const DEVICE_STATUS_FILTERS = ['all', 'ACTIVE', 'INACTIVE', 'UNKNOWN'];
let _deviceStatusFilter = 'all';
// { byGcdrId: Map<gcdrDeviceId,status>, byTbId: Map<tbDeviceId,status> } | null (ainda não carregado)
let _gcdrDeviceStatusIndex = null;

/** Lista os devices do customer no GCDR (X-API-Key) e indexa o status por id GCDR e por id TB. */
async function _fetchGcdrDeviceStatus() {
  const root = _rfc0234GcdrApiRoot();
  const customerId = _rfc0234GcdrCustomerId();
  if (!root || !customerId || !window.MyIOOrchestrator?.gcdrApiKey) return null;

  const byGcdrId = new Map();
  const byTbId = new Map();
  try {
    for (let page = 1; page <= 20; page++) {
      const url =
        `${root}/api/v1/devices?customerId=${encodeURIComponent(customerId)}` + `&limit=500&page=${page}`;
      const res = await fetch(url, { headers: _rfc0234GcdrHeaders() });
      if (!res.ok) {
        LogHelper.warn(`[MAIN_VIEW] Status Disp.: GCDR /devices HTTP ${res.status}`);
        return null;
      }
      const body = await res.json();
      const list = Array.isArray(body?.data?.items) ? body.data.items : [];
      list.forEach((d) => {
        const status = d.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE'; // INACTIVE | DELETED
        if (d.id) byGcdrId.set(String(d.id), status);
        const tbId = d.metadata?.tbId || d.externalId;
        if (tbId) byTbId.set(String(tbId), status);
      });
      if (!body?.data?.pagination?.hasMore || list.length === 0) break;
    }
  } catch (e) {
    LogHelper.warn('[MAIN_VIEW] Status Disp.: falha ao listar devices do GCDR:', e?.message);
    return null;
  }
  LogHelper.log(`[MAIN_VIEW] Status Disp.: ${byGcdrId.size} devices GCDR indexados`);
  return { byGcdrId, byTbId };
}

/** 'ACTIVE' | 'INACTIVE' | 'UNKNOWN' (sem match no GCDR ou índice ainda não carregado). */
function _resolveDeviceGcdrStatus(item) {
  // *_MANUAL: sem conectividade → status fixo online (coerente com _splitManualItems), não some do filtro
  if (item?._isManual) return 'ACTIVE';
  if (!_gcdrDeviceStatusIndex || !item) return 'UNKNOWN';
  const byGcdr = item.gcdrDeviceId && _gcdrDeviceStatusIndex.byGcdrId.get(String(item.gcdrDeviceId));
  if (byGcdr) return byGcdr;
  const tbId = item.tbId || item.id;
  return (tbId && _gcdrDeviceStatusIndex.byTbId.get(String(tbId))) || 'UNKNOWN';
}

/** Marca `item.gcdrStatus` e devolve só os itens do filtro corrente (mesmos objetos). */
function _applyDeviceStatusFilter(items) {
  const list = items || [];
  list.forEach((item) => {
    if (item && typeof item === 'object') item.gcdrStatus = _resolveDeviceGcdrStatus(item);
  });
  if (_deviceStatusFilter === 'all' || !_gcdrDeviceStatusIndex) return list;
  // Retrolavagem é virtual (derivada dos demais) — fica independente do filtro
  return list.filter(
    (item) =>
      item &&
      (item.gcdrStatus === _deviceStatusFilter ||
        String(item.deviceProfile || '').toUpperCase() === 'HIDROMETRO_ENTRADA_RETROLAVAGEM')
  );
}

// Escopo das contagens do seletor = domínio aberto no MENU (myio:dashboard-state).
// null (antes do 1º dashboard-state, ou abas não-domínio: alarmes / Disp. Manuais) → todos.
const DEVICE_STATUS_DOMAINS = ['energy', 'water', 'temperature'];
let _deviceStatusScopeDomain = null;

/** Escopo das contagens do seletor: só o domínio do MENU; fora de energia/água/temperatura → todos. */
function _setDeviceStatusScope(tab) {
  const next = DEVICE_STATUS_DOMAINS.includes(tab) ? tab : null;
  if (next === _deviceStatusScopeDomain) return false;
  _deviceStatusScopeDomain = next;
  return true;
}

/**
 * Contagem por status sobre a lista completa (allItems, antes do filtro) do domínio aberto no
 * MENU — energia, água ou temperatura. O filtro em si continua global (vale p/ todos os domínios).
 */
function _publishDeviceStatusOptions() {
  const counts = { all: 0, ACTIVE: 0, INACTIVE: 0, UNKNOWN: 0 };
  const domains = _deviceStatusScopeDomain ? [_deviceStatusScopeDomain] : DEVICE_STATUS_DOMAINS;
  domains.forEach((d) => {
    const c = window.MyIOOrchestratorData?.[d];
    (c?.allItems || c?.items || []).forEach((item) => {
      if (_isManualDevice(item)) return; // *_MANUAL não tem conectividade
      counts.all++;
      counts[_resolveDeviceGcdrStatus(item)]++;
    });
  });
  const detail = {
    available: !!_gcdrDeviceStatusIndex,
    value: _deviceStatusFilter,
    counts,
    hasUnknown: counts.UNKNOWN > 0,
    domain: _deviceStatusScopeDomain, // null = todos os domínios
  };
  if (window.MyIOOrchestrator) window.MyIOOrchestrator.deviceStatusFilterState = detail;
  window.dispatchEvent(new CustomEvent('myio:device-status-options', { detail }));
}

// ── ED-1354: Automação dos poços — bombas (BOMBA_POCO ou BOMBA_CISTERNA, mesmo comportamento) + solenoide (SOLENOIDE) ───────
// Poço = device de nível com deviceProfile CISTERNA_ENTRADA (coluna Entrada da água) ou CISTERNA
// (coluna Área Comum), lido como CAIXA_DAGUA (water_level/water_percentage) e fora dos totais em m³.
// N bombas + M solenoides DESTA cisterna no atributo SERVER_SCOPE `pumpBindings` (JSON):
//   { "pumps":  [{ "tbId": "<uuid TB>", "gcdrId": "<uuid GCDR>", "code": "B1", "label": "Bomba Poço 3",
//                  "thresholdW": 20 }, …],          // thresholdW opcional: W acima do qual conta como ligada (default 0)
//     "valves": [{ "tbId": "<uuid TB>", "gcdrId": "<uuid GCDR>", "code": "S", "label": "Solenoide Sabesp" }, …] }
// O poço de cada bomba é a própria cisterna que tem o atributo (nível/nome vêm dela).
// Os equipamentos NÃO entram em datasource (BOMBA_POCO cairia em energia/Bombas Hidráulicas):
// o estado é lido por REST do TB, convenção MAIN_BAS — bomba ligada = `consumption` (W) > thresholdW;
// solenoide `state` (fallback `status`) = on/off. Últimas 24 h + o ponto anterior à janela.
// Cards/modais leem via MyIOOrchestrator.getWellEquipment(tbId); atualização → `myio:well-equipment-updated`.
// (window.__myioWellEquipmentRefreshMs: override p/ showcase/diagnóstico)
const WELL_EQUIPMENT_REFRESH_MS = Number(window.__myioWellEquipmentRefreshMs) || 60000;
const WELL_EQUIPMENT_WINDOW_MS = 24 * 3600000;
const _wellEquipment = {
  wells: [],
  byWell: new Map(),
  timer: null,
  inflight: null,
  lastFetch: 0,
  signature: '',
};

function _filterWellAutomationItems(domain, items) {
  if (domain !== 'water' && domain !== 'energy') return items || [];
  const filter = window.MyIOLibrary?.filterWellAutomationItems;
  if (typeof filter === 'function') return filter(items);
  // Keep the defensive boundary effective with an older library bundle too.
  return (items || []).filter(
    (item) =>
      !['BOMBA_POCO', 'BOMBA_CISTERNA', 'SOLENOIDE'].includes(
        String(item?.deviceProfile || '')
          .trim()
          .toUpperCase()
      )
  );
}

/** RFC-0108: carrega `measurementDisplaySettings` (CUSTOMER SERVER_SCOPE) e propaga aos widgets. */
async function _loadMeasurementDisplaySettings(customerId) {
  const jwt = localStorage.getItem('jwt_token');
  if (!customerId || !jwt) return;
  try {
    const res = await fetch(
      `/api/plugins/telemetry/CUSTOMER/${customerId}/values/attributes/SERVER_SCOPE?keys=measurementDisplaySettings`,
      { headers: { 'X-Authorization': `Bearer ${jwt}` } }
    );
    if (!res.ok) return;
    const attrs = await res.json();
    let settings = Array.isArray(attrs)
      ? attrs.find((a) => a.key === 'measurementDisplaySettings')?.value
      : null;
    if (typeof settings === 'string') settings = JSON.parse(settings);
    if (!settings || typeof settings !== 'object') return;
    window.MyIOUtils?.updateMeasurementSettings?.(settings);
    if (window.MyIOOrchestrator) window.MyIOOrchestrator.measurementDisplaySettings = settings;
    window.dispatchEvent(new CustomEvent('myio:measurement-settings-updated', { detail: settings }));
    LogHelper.log('[MAIN_VIEW] RFC-0108: measurementDisplaySettings do customer aplicado:', settings);
  } catch (err) {
    LogHelper.warn('[MAIN_VIEW] RFC-0108: falha ao ler measurementDisplaySettings (usando default):', err);
  }
}

/**
 * Retrolavagem: hidrômetros de entrada e de saída escolhidos na aba "Equipamentos da Retrolavagem"
 * (SettingsModal), no atributo SERVER_SCOPE `retrolavagemBindings` do device virtual:
 *   { version: 1, inputs: [{ tbId, label, gcdrId? }], outputs: [...] }
 * A aba edita até 5 de cada lado; vínculos salvos quando o limite era 10 continuam somados.
 * null = sem vínculos → conta automática (Entrada − consumidores).
 */
const RETROLAVAGEM_LEGACY_MAX_PER_SIDE = 10; // igual ao mesmo nome em RetrolavagemTab.ts

function _parseRetrolavagemBindings(raw) {
  if (!raw) return null;
  try {
    const b = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const side = (arr) =>
      Array.isArray(arr) ? arr.filter((d) => d && d.tbId).slice(0, RETROLAVAGEM_LEGACY_MAX_PER_SIDE) : [];
    const inputs = side(b?.inputs);
    const outputs = side(b?.outputs);
    if (!inputs.length && !outputs.length) return null;
    return { inputs, outputs };
  } catch (e) {
    LogHelper.warn('[MAIN_VIEW] retrolavagemBindings inválido:', e?.message);
    return null;
  }
}

function _parsePumpBindings(raw) {
  if (!raw) return null;
  try {
    const b = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const pumps = Array.isArray(b?.pumps) ? b.pumps.filter((p) => p && p.tbId && p.code) : [];
    const valves = Array.isArray(b?.valves) ? b.valves.filter((v) => v && v.tbId && v.code) : [];
    if (!pumps.length && !valves.length) return null;
    return { pumps, valves };
  } catch (e) {
    LogHelper.warn('[MAIN_VIEW] ED-1354: pumpBindings inválido:', e?.message);
    return null;
  }
}

/** Série TB de um device: janela [start, end] + o último ponto antes da janela (estado inicial). */
async function _fetchTbSeriesWithPrior(deviceId, keys, startTs, endTs) {
  const jwt = localStorage.getItem('jwt_token');
  const headers = { 'X-Authorization': `Bearer ${jwt}` };
  const base = `/api/plugins/telemetry/DEVICE/${encodeURIComponent(deviceId)}/values/timeseries?keys=${keys.join(',')}&agg=NONE`;
  const get = async (qs) => {
    const res = await fetch(`${base}&${qs}`, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  };
  const [win, prior] = await Promise.all([
    get(`startTs=${startTs}&endTs=${endTs}&limit=5000&orderBy=ASC`),
    get(`startTs=0&endTs=${startTs - 1}&limit=1&orderBy=DESC`).catch(() => ({})),
  ]);
  const out = {};
  keys.forEach((k) => {
    out[k] = [...(prior?.[k] || []), ...(win?.[k] || [])];
  });
  return out;
}

/** Placeholder (estado desconhecido) enquanto a primeira leitura não chega. */
function _wellPlaceholder(bindings) {
  return {
    pumps: (bindings.pumps || []).map((p) => ({
      ...p,
      id: p.tbId,
      deviceProfile: 'BOMBA_POCO',
      history: null,
    })),
    valves: (bindings.valves || []).map((v) => ({
      ...v,
      id: v.tbId,
      deviceProfile: 'SOLENOIDE',
      history: null,
    })),
  };
}

/**
 * `pumpBindings` (opcional): bindings do card. O TELEMETRY pode renderizar antes de
 * `_syncWellEquipment` registrar o poço — com ele, o card já mostra SEM LEITURA em vez
 * de esconder a coluna B1/B2/S.
 */
function _getWellEquipment(tbId, pumpBindings) {
  const well = _wellEquipment.wells.find((w) => String(w.tbId || w.id) === String(tbId));
  const bindings = well?.pumpBindings || pumpBindings;
  if (!bindings) return null;
  const data = _wellEquipment.byWell.get(String(tbId)) || _wellPlaceholder(bindings);
  const lib = window.MyIOLibrary;
  return {
    data,
    indicators: lib?.indicatorsFromModalData ? lib.indicatorsFromModalData(data) : [],
    simulated: !!window.__myioWellEquipmentSimulated,
  };
}

/**
 * Limiar (W) de "bomba ligada": potência instantânea precisa ser > 150 W. Abaixo disso é
 * ruído/standby do medidor → DESLIGADA (antes o default era 0 W e 0,0 kW aparecia como
 * LIGADA). `thresholdW` configurado só vale se for MAIOR que o piso.
 */
const PUMP_ON_MIN_THRESHOLD_W = 150;
function _pumpOnThresholdW(configured) {
  const n = configured === null || configured === undefined || configured === '' ? NaN : Number(configured);
  return Number.isFinite(n) ? Math.max(n, PUMP_ON_MIN_THRESHOLD_W) : PUMP_ON_MIN_THRESHOLD_W;
}

async function _refreshWellEquipment() {
  const lib = window.MyIOLibrary;
  if (!_wellEquipment.wells.length) return;
  if (!lib?.pumpHistoryFromConsumption || !lib?.valveHistoryFromTelemetry || !lib?.latestPowerKw) {
    LogHelper.error(
      '[MAIN_VIEW] ED-1354: well-equipment helpers unavailable; update the MyIO library bundle'
    );
    return;
  }
  const endTs = Date.now();
  const startTs = endTs - WELL_EQUIPMENT_WINDOW_MS;

  // dedupe: os dois poços costumam apontar para as mesmas bombas/solenoide
  const devices = new Map(); // deviceId → keys
  _wellEquipment.wells.forEach(({ pumpBindings: b }) => {
    b.pumps.forEach((p) => devices.set(p.tbId, ['consumption']));
    b.valves.forEach((v) => devices.set(v.tbId, ['state', 'status']));
  });
  const series = new Map();
  await Promise.all(
    [...devices].map(async ([id, keys]) => {
      try {
        series.set(id, await _fetchTbSeriesWithPrior(id, keys, startTs, endTs));
      } catch (e) {
        LogHelper.warn(`[MAIN_VIEW] ED-1354: telemetria do equipamento ${id} indisponível:`, e?.message);
      }
    })
  );

  _wellEquipment.wells.forEach((well) => {
    const b = well.pumpBindings;
    // o poço de cada bomba é a própria cisterna que declara o atributo
    const wellLabel = well.label || well.name || '';
    const pumps = b.pumps.map((p) => {
      const s = series.get(p.tbId);
      return {
        ...p,
        id: p.tbId,
        deviceProfile: 'BOMBA_POCO',
        wellLabel,
        // Bomba só conta como LIGADA com potência > 150 W (piso); thresholdW configurado maior vale.
        history: s ? lib.pumpHistoryFromConsumption(s.consumption, _pumpOnThresholdW(p.thresholdW)) : null,
        powerKw: s ? lib.latestPowerKw(s.consumption) : null,
        wellLevelMca: well.waterLevel != null ? Number(well.waterLevel) : null,
        wellPercentage: well.waterPercentage != null ? Number(well.waterPercentage) : null,
      };
    });
    const valves = b.valves.map((v) => {
      const s = series.get(v.tbId);
      const stateHistory = s ? lib.valveHistoryFromTelemetry(s.state) : null;
      const history = stateHistory ?? (s ? lib.valveHistoryFromTelemetry(s.status) : null);
      return { ...v, id: v.tbId, deviceProfile: 'SOLENOIDE', history };
    });
    _wellEquipment.byWell.set(String(well.tbId || well.id), { pumps, valves });
  });
  _wellEquipment.lastFetch = Date.now();
  window.dispatchEvent(
    new CustomEvent('myio:well-equipment-updated', {
      detail: { wellIds: _wellEquipment.wells.map((w) => String(w.tbId || w.id)) },
    })
  );
}

/** Chamado a cada populateState('water'): registra os poços e mantém o polling (1 fetch por vez). */
function _syncWellEquipment(wells) {
  _wellEquipment.wells = wells || [];
  if (window.MyIOOrchestrator) window.MyIOOrchestrator.getWellEquipment = _getWellEquipment;
  if (!_wellEquipment.wells.length) {
    clearInterval(_wellEquipment.timer);
    _wellEquipment.timer = null;
    return;
  }
  const signature = _wellEquipment.wells
    .map((w) => `${w.tbId || w.id}:${JSON.stringify(w.pumpBindings)}`)
    .join('|');
  const run = () => {
    if (_wellEquipment.inflight) return _wellEquipment.inflight;
    _wellEquipment.inflight = _refreshWellEquipment()
      .catch((e) => LogHelper.warn('[MAIN_VIEW] ED-1354: falha ao atualizar poços:', e?.message))
      .finally(() => {
        _wellEquipment.inflight = null;
      });
    return _wellEquipment.inflight;
  };
  if (
    signature !== _wellEquipment.signature ||
    Date.now() - _wellEquipment.lastFetch > WELL_EQUIPMENT_REFRESH_MS / 2
  ) {
    _wellEquipment.signature = signature;
    run();
  }
  if (!_wellEquipment.timer) _wellEquipment.timer = setInterval(run, WELL_EQUIPMENT_REFRESH_MS);
}

// ============================================================================
// RFC-0240: device manual criado nos 4 sistemas — GCDR → Ingestion → ThingsBoard → Central
// (mesma ordem e identidade (central, slaveId) do Run All do presetup). O TELEMETRY chama
// via MyIOOrchestrator.manualDeviceProvisioner = { plan, apply }; o modal da lib só desenha.
// ============================================================================

// ⚠️ TEMPORÁRIO (teste): credenciais admin no código. Mover para um endpoint de backend antes
// de liberar para clientes — o código do widget é legível por qualquer usuário do dashboard.
const MANUAL_PROV_GCDR_API_KEY = 'd63cefba02940d7caf1ea09f9e3a703c4cf8947c8d96c444585cc8c95bf02a45'; // vazio = gcdrApiKey do customer (SERVER_SCOPE)
const MANUAL_PROV_GCDR_TENANT_ID = '11111111-1111-1111-1111-111111111111'; // vazio = gcdrTenantId do customer
const MANUAL_PROV_INGESTION_TOKEN = ''; // token admin (management.admin) já emitido; tem precedência
const MANUAL_PROV_INGESTION_CLIENT_ID = 'admin_mf78ojau_d2gj1m'; // ou credencial admin para emitir o token
const MANUAL_PROV_INGESTION_CLIENT_SECRET =
  'ILe2Jd4gYyci97A6rJbn3xCLvnK86cCw0tj0VOiYqVjJ6w2cACnalJtlmadjiZvV';
const MANUAL_PROV_INGESTION_AUTH_URL = 'https://api.data.apps.myio-bas.com/api/v1/auth';
const MANUAL_PROV_INGESTION_API = 'https://api.data.apps.myio-bas.com/api/v1/management';
const MANUAL_PROV_CENTRAL_HOST = (uuid) => `https://${uuid}.y.myio.com.br`;

const MANUAL_PROV_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Hidrômetro na central = `outlet` com Fonte (presença) + Vazão (pulsos) — lib/device-channels.ts do presetup
const MANUAL_PROV_WATER_CHANNELS = [
  { channel: 0, name: 'Fonte', type: 'presence_sensor', config: { remoteInput: true, pulses: 1 } },
  { channel: 1, name: 'Vazão', type: 'flow_sensor', config: { countingPulseOnPower: true, pulses: 1 } },
];

/** Endereço Modbus do slaveId (presetup lib/utils.ts: addr_low 1–253, addr_high 248 + bloco de 253). */
function _manualModbusAddr(slaveId) {
  const n = Math.trunc(Number(slaveId));
  return { addrLow: ((n - 1) % 253) + 1, addrHigh: 248 + Math.floor((n - 1) / 253) };
}

async function _manualHttp(system, url, { method = 'GET', headers = {}, body } = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text().catch(() => '');
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  if (!res.ok) {
    const msg = json?.error?.message || json?.message || json?.error || String(text).slice(0, 160);
    const err = new Error(
      `${system} HTTP ${res.status}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`
    );
    err.status = res.status;
    throw err;
  }
  return json;
}

function _manualGcdr(method, path, body) {
  const o = window.MyIOOrchestrator || {};
  const base = String(o.gcdrApiBaseUrl || 'https://gcdr-api.a.myio-bas.com').replace(/\/api\/v1\/?$/, '');
  return _manualHttp('GCDR', `${base}/api/v1${path}`, {
    method,
    body,
    headers: {
      'X-API-Key': MANUAL_PROV_GCDR_API_KEY || o.gcdrApiKey || '',
      'X-Tenant-ID': MANUAL_PROV_GCDR_TENANT_ID || o.gcdrTenantId || '',
    },
  }).then((r) => r?.data ?? r);
}

const _manualIngestionAuth = { token: null, expiresAt: 0 };
async function _manualIngestionToken() {
  if (MANUAL_PROV_INGESTION_TOKEN) return MANUAL_PROV_INGESTION_TOKEN;
  if (!MANUAL_PROV_INGESTION_CLIENT_ID || !MANUAL_PROV_INGESTION_CLIENT_SECRET) return null;
  if (_manualIngestionAuth.token && Date.now() < _manualIngestionAuth.expiresAt - 60000)
    return _manualIngestionAuth.token;
  const json = await _manualHttp('Ingestion auth', MANUAL_PROV_INGESTION_AUTH_URL, {
    method: 'POST',
    body: { client_id: MANUAL_PROV_INGESTION_CLIENT_ID, client_secret: MANUAL_PROV_INGESTION_CLIENT_SECRET },
  });
  _manualIngestionAuth.token = json?.access_token || null;
  _manualIngestionAuth.expiresAt = Date.now() + Number(json?.expires_in || 0) * 1000;
  return _manualIngestionAuth.token;
}

async function _manualIngestion(method, path, body) {
  const token = await _manualIngestionToken();
  if (!token) throw new Error('Ingestion: credencial admin não configurada no MAIN_VIEW.');
  const r = await _manualHttp('Ingestion', `${MANUAL_PROV_INGESTION_API}${path}`, {
    method,
    body,
    headers: { Authorization: `Bearer ${token}` },
  });
  return r?.data ?? r;
}

function _manualCentral(uuid, method, path, body) {
  return _manualHttp('Central', `${MANUAL_PROV_CENTRAL_HOST(uuid)}${path}`, { method, body });
}

async function _manualTb(method, path, body) {
  const token = (await window.MyIOUtils?.getFreshTbToken?.()) || localStorage.getItem('jwt_token');
  return _manualHttp('ThingsBoard', path, {
    method,
    body,
    headers: { 'X-Authorization': `Bearer ${token}` },
  });
}

/** `"enable"` vem como texto JSON (com aspas) ou cru, conforme a versão da central. */
const _manualMqttEnabled = (v) =>
  String(v ?? '')
    .replace(/"/g, '')
    .trim()
    .toLowerCase() === 'enable';

/** Árvore GCDR do customer (centrais, assets, devices) — usada no formulário e no plano. */
async function _manualLoadTree() {
  const orch = window.MyIOOrchestrator || {};
  if (!orch.gcdrCustomerId) return null;
  const tree = await _manualGcdr('GET', `/customers/${orch.gcdrCustomerId}/tree?deep=1`);
  return tree?.tree ?? tree;
}

/** Centrais (uuid válido) com a contagem de devices, mais usada primeiro. */
function _manualCentralsOf(tree) {
  const gDevices = tree?.devices || [];
  return (tree?.centrals || [])
    .filter((c) => MANUAL_PROV_UUID_RE.test(String(c.id || '')))
    .map((c) => ({
      id: c.id,
      name: c.name || c.displayName || c.id,
      deviceCount: gDevices.filter((d) => d.centralId === c.id).length,
    }))
    .sort((a, b) => b.deviceCount - a.deviceCount);
}

/** Formulário do "+": centrais do customer (com mais de uma, o usuário escolhe). */
async function _manualOptions() {
  return { centrals: _manualCentralsOf(await _manualLoadTree()) };
}

/** Asset dos devices normais = padrão do GCDR Sync / Upsell: "DevicesSemAsset<Customer>". */
async function _manualFindSemAsset(customerTB_ID) {
  let customerTitle = window.MyIOUtils?.customerName || '';
  try {
    const cust = await _manualTb('GET', `/api/customer/${encodeURIComponent(customerTB_ID)}`);
    customerTitle = cust?.title || cust?.name || customerTitle;
  } catch {
    /* fallback: MyIOUtils.customerName */
  }
  const wanted = `DevicesSemAsset${customerTitle}`;
  const isSem = (a) =>
    String(a?.name || '').toUpperCase() === wanted.toUpperCase() ||
    String(a?.name || '')
      .toUpperCase()
      .startsWith('DEVICESSEMAS');
  let asset = null;
  try {
    const list = await _manualTb(
      'GET',
      `/api/customer/${encodeURIComponent(customerTB_ID)}/assets?pageSize=100&page=0&textSearch=DevicesSemAsset`
    );
    asset = (list?.data || []).find(isSem) || null;
  } catch {
    /* segue para a busca no tenant */
  }
  if (!asset) {
    // o Upsell cria o asset sem dono (só relação CUSTOMER→ASSET): busca pelo nome no tenant
    try {
      asset = await _manualTb('GET', `/api/tenant/assets?assetName=${encodeURIComponent(wanted)}`);
    } catch {
      asset = null; // 404 = não existe
    }
  }
  const name = asset?.name || wanted;
  return { name, tbAssetId: asset?.id?.id || null, customerTitle };
}

async function _manualPlan({ domain, label, identifier, kind = 'manual', deviceProfile, centralId }) {
  const lib = window.MyIOLibrary;
  const orch = window.MyIOOrchestrator || {};
  const customerTB_ID = widgetSettings.customerTB_ID || orch.customerTB_ID;
  const ingestionCustomerId = orch.getCredentials?.()?.CUSTOMER_ING_ID || '';
  const standard = kind === 'standard';
  const blockers = [];
  const warnings = [];
  const needed = standard ? 'resolveStandardDeviceName' : 'resolveManualDeviceName';
  if (typeof lib?.[needed] !== 'function') {
    throw new Error(`Biblioteca MyIO desatualizada (sem ${needed}) — atualize a versão da lib.`);
  }
  const tbToken = () => window.MyIOUtils?.getFreshTbToken?.() || localStorage.getItem('jwt_token');

  // 1. TB: nome reservado — o mesmo nos 4 sistemas
  //    manual  → "3F <SIGLA>_LOJA_<NNN>_MANUAL" no asset *_DEVICES_MANUAIS
  //    normal  → "3F <SIGLA>_<LOJA|PROFILE>_<NNN>" no asset DevicesSemAsset<Customer>
  let tbName;
  if (standard) {
    const profile = String(deviceProfile || '').toUpperCase();
    const allowed = lib.STANDARD_DEVICE_PROFILES?.[domain] || [];
    if (!allowed.includes(profile)) throw new Error(`Tipo inválido para ${domain}: ${deviceProfile || '—'}`);
    tbName = await lib.resolveStandardDeviceName({ domain, deviceProfile: profile, customerId: customerTB_ID, token: tbToken });
  } else {
    tbName = await lib.resolveManualDeviceName({ domain, customerId: customerTB_ID, token: tbToken });
  }
  const sem = standard ? await _manualFindSemAsset(customerTB_ID) : null;
  const assetName = standard ? sem.name : tbName.assetName;

  // 2. GCDR: central (a escolhida no formulário), asset de mesmo nome e slaveIds já usados
  if (!orch.gcdrCustomerId) blockers.push('Customer sem gcdrCustomerId no ThingsBoard.');
  let tree = null;
  try {
    tree = await _manualLoadTree();
  } catch (e) {
    blockers.push(`Não foi possível ler o GCDR: ${e.message}`);
  }
  const gDevices = tree?.devices || [];
  const centrals = _manualCentralsOf(tree);
  let central = null;
  if (centralId) {
    central = centrals.find((c) => c.id === centralId) || null;
    if (tree && !central) blockers.push(`Central ${centralId} não pertence a este customer no GCDR.`);
  } else if (centrals.length === 1) {
    central = centrals[0];
  } else if (centrals.length > 1) {
    blockers.push(`Customer com ${centrals.length} centrais — escolha a central no formulário.`);
  }
  if (tree && !centrals.length) blockers.push('Nenhuma central do customer no GCDR.');
  const gAsset = (tree?.assets || []).find(
    (a) => String(a.name || '').toUpperCase() === assetName.toUpperCase()
  );
  if (tree && !gAsset && !standard) blockers.push(`Asset ${assetName} não existe no GCDR.`);

  // 3. Central: slaves atuais (o slaveId é o row id da central)
  let centralSlaves = null;
  if (central) {
    try {
      const state = await _manualCentral(central.id, 'GET', '/api/state');
      centralSlaves = state?.slaves || [];
    } catch (e) {
      warnings.push(`Central inacessível (${e.message}) — o passo da central ficará pendente.`);
    }
  }

  const usedIds = [
    ...gDevices.filter((d) => d.centralId === central?.id).map((d) => Number(d.slaveId)),
    ...(centralSlaves || []).map((s) => Number(s.id)),
  ].filter((n) => Number.isInteger(n) && n > 0);
  const slaveId = (usedIds.length ? Math.max(...usedIds) : 0) + 1;
  const { addrLow, addrHigh } = _manualModbusAddr(slaveId);

  // 4. Ingestion: customer, gateway (= uuid da central), asset e par (gateway, slaveId) livre
  let gatewayId = null;
  let ingestionAsset = null;
  if (!ingestionCustomerId) blockers.push('Customer sem ingestionId no ThingsBoard.');
  if (
    !MANUAL_PROV_INGESTION_TOKEN &&
    !(MANUAL_PROV_INGESTION_CLIENT_ID && MANUAL_PROV_INGESTION_CLIENT_SECRET)
  ) {
    blockers.push('Credencial admin do Ingestion não configurada no MAIN_VIEW (MANUAL_PROV_INGESTION_*).');
  } else if (central && ingestionCustomerId) {
    try {
      // id do gateway = uuid da central (runbook §1.1); /gateways/lookup responde 404 em produção
      const gw = await _manualIngestion('GET', `/gateways/${encodeURIComponent(central.id)}`);
      gatewayId = gw?.id || null;
      if (!gatewayId) blockers.push(`Central ${central.id} não existe como gateway no Ingestion.`);
      const assets = await _manualIngestion(
        'GET',
        `/assets?customerId=${encodeURIComponent(ingestionCustomerId)}&search=${encodeURIComponent(assetName)}&limit=50`
      );
      ingestionAsset = (Array.isArray(assets) ? assets : assets?.items || []).find(
        (a) => String(a.label || a.name || '').toUpperCase() === assetName.toUpperCase()
      );
      if (gatewayId) {
        const lk = await _manualIngestion('POST', '/devices/lookup', { pairs: [{ gatewayId, slaveId }] });
        const hit = (Array.isArray(lk) ? lk : []).find((p) => p.deviceId);
        if (hit)
          blockers.push(`O Ingestion já tem um device no slave ${slaveId} desta central (${hit.deviceId}).`);
      }
    } catch (e) {
      blockers.push(`Não foi possível ler o Ingestion: ${e.message}`);
    }
  }

  // Device normal: asset DevicesSemAsset<Customer> criado onde faltar (TB / GCDR; Ingestion no passo dele)
  const missingAsset = standard
    ? [!sem.tbAssetId && 'ThingsBoard', tree && !gAsset && 'GCDR'].filter(Boolean)
    : [];

  const sys = { gcdr: 'GCDR', ing: 'Ingestion', tb: 'ThingsBoard', central: 'Central' };
  const steps = [];
  if (missingAsset.length) {
    steps.push({
      key: 'asset',
      system: 'Asset',
      title: `Criar ${assetName} (${missingAsset.join(' + ')})`,
      status: 'pending',
    });
  }
  steps.push(
    { key: 'gcdr', system: sys.gcdr, title: 'Criar device (fonte da verdade)', status: 'pending' },
    {
      key: 'ingestion',
      system: sys.ing,
      title: ingestionAsset
        ? 'Criar device no gateway da central'
        : `Criar asset ${assetName} e o device no gateway`,
      status: 'pending',
    },
    {
      key: 'tb',
      system: sys.tb,
      title: 'Criar device com centralId, slaveId e ingestionId',
      status: 'pending',
    },
    {
      key: 'central',
      system: sys.central,
      title: `Adicionar slave ${slaveId} (${domain === 'water' ? 'outlet + 2 canais' : 'three_phase_sensor'})`,
      status: centralSlaves ? 'pending' : 'skipped',
      message: centralSlaves ? undefined : 'central inacessível no plano',
    }
  );

  return {
    summary: [
      { label: 'Nome', value: tbName.name },
      { label: 'Etiqueta', value: label },
      { label: 'Identificador', value: identifier },
      ...(standard ? [{ label: 'Tipo', value: tbName.deviceProfile }] : []),
      ...(centrals.length > 1 && central ? [{ label: 'Central', value: central.name }] : []),
    ],
    details: [
      { label: 'Tipo', value: tbName.deviceProfile },
      { label: 'Central', value: central ? `${central.name || ''} (${central.id})` : '—' },
      { label: 'slaveId', value: String(slaveId) },
      { label: 'Endereço Modbus', value: `${addrLow} / ${addrHigh}` },
      { label: 'Asset', value: assetName },
    ],
    steps,
    blockers,
    warnings,
    context: {
      kind,
      domain,
      label,
      identifier,
      customerTB_ID,
      ingestionCustomerId,
      name: tbName.name,
      deviceProfile: tbName.deviceProfile,
      assetName,
      tbAssetId: standard ? sem.tbAssetId : tbName.assetId,
      gcdrAssetId: gAsset?.id || null,
      centralId: central?.id || null,
      centralReachable: !!centralSlaves,
      gatewayId,
      ingestionAssetId: ingestionAsset?.id || null,
      slaveId,
      addrLow,
      addrHigh,
    },
  };
}

/** Device normal: cria o asset DevicesSemAsset<Customer> no TB e/ou GCDR (não é desfeito no rollback). */
async function _manualEnsureSemAsset(c) {
  const created = [];
  if (!c.tbAssetId) {
    const a = await _manualTb('POST', '/api/asset', {
      name: c.assetName,
      type: 'default',
      label: c.assetName,
      customerId: { id: c.customerTB_ID, entityType: 'CUSTOMER' },
    });
    c.tbAssetId = a?.id?.id;
    if (!c.tbAssetId) throw new Error('ThingsBoard não devolveu o id do asset.');
    await _manualTb('POST', '/api/relation', {
      from: { id: c.customerTB_ID, entityType: 'CUSTOMER' },
      to: { id: c.tbAssetId, entityType: 'ASSET' },
      type: 'Contains',
      typeGroup: 'COMMON',
    });
    created.push('ThingsBoard');
  }
  if (!c.gcdrAssetId) {
    const g = await _manualGcdr('POST', '/assets', {
      customerId: window.MyIOOrchestrator?.gcdrCustomerId,
      parentAssetId: null,
      name: c.assetName,
      displayName: c.assetName,
      code: c.assetName,
      type: 'OTHER',
      metadata: { tbId: c.tbAssetId, autoCreated: true, purpose: 'fallback-for-orphan-devices' },
    });
    c.gcdrAssetId = g?.id || g?.asset?.id;
    if (!c.gcdrAssetId) throw new Error('GCDR não devolveu o id do asset.');
    created.push('GCDR');
  }
  if (created.includes('GCDR') || created.includes('ThingsBoard')) {
    // mesmo vínculo que o GCDR Sync grava no asset do TB
    await _manualTb('POST', `/api/plugins/telemetry/ASSET/${c.tbAssetId}/attributes/SERVER_SCOPE`, {
      gcdrAssetId: c.gcdrAssetId,
      gcdrCustomerId: window.MyIOOrchestrator?.gcdrCustomerId || null,
    }).catch(() => undefined);
  }
  return created;
}

async function _manualApply(plan, onStep) {
  const c = plan.context;
  const steps = plan.steps.map((s) => ({ ...s }));
  const set = (key, patch) => {
    const i = steps.findIndex((s) => s.key === key);
    steps[i] = { ...steps[i], ...patch };
    onStep(steps[i]);
  };
  const undo = []; // rollback em ordem inversa se GCDR/Ingestion/TB falhar
  const ids = { gcdrDeviceId: null, ingestionId: null, tbDeviceId: null };

  const rollback = async () => {
    for (const u of undo.reverse()) {
      try {
        await u.run();
        set(u.key, { status: 'rolledback', message: 'desfeito' });
      } catch (e) {
        set(u.key, {
          status: 'error',
          message: `falha ao desfazer: ${e.message} — remover manualmente (${u.id})`,
        });
      }
    }
  };

  try {
    // 0. Device normal: asset DevicesSemAsset<Customer> onde faltar (fica mesmo se algo falhar depois)
    if (steps.some((s) => s.key === 'asset')) {
      set('asset', { status: 'running' });
      const made = await _manualEnsureSemAsset(c);
      set('asset', { status: 'ok', message: made.length ? `criado em ${made.join(' + ')}` : 'já existia' });
    }

    // 1. GCDR (fonte da verdade) — falha aqui aborta tudo
    set('gcdr', { status: 'running' });
    const g = await _manualGcdr('POST', '/devices', {
      assetId: c.gcdrAssetId,
      name: c.name,
      type: 'METER',
      deviceType: c.deviceProfile,
      deviceProfile: c.deviceProfile,
      label: c.label,
      displayName: c.label,
      identifier: c.identifier,
      slaveId: c.slaveId,
      centralId: c.centralId,
      metadata: {
        myioType: c.deviceProfile,
        channels: [],
        addr_low: c.addrLow,
        addr_high: c.addrHigh,
        manual: c.kind !== 'standard',
      },
    });
    ids.gcdrDeviceId = g?.id || g?.device?.id;
    if (!ids.gcdrDeviceId)
      throw Object.assign(new Error('GCDR não devolveu o id do device.'), { step: 'gcdr' });
    undo.push({
      key: 'gcdr',
      id: ids.gcdrDeviceId,
      run: () => _manualGcdr('DELETE', `/devices/${ids.gcdrDeviceId}`),
    });
    set('gcdr', { status: 'ok', message: ids.gcdrDeviceId });

    // 2. Ingestion — id gerado pelo cliente (como no presetup)
    set('ingestion', { status: 'running' });
    let assetId = c.ingestionAssetId;
    if (!assetId) {
      const a = await _manualIngestion('POST', '/assets', {
        label: c.assetName,
        customerId: c.ingestionCustomerId,
        status: 'active',
      });
      assetId = a?.id;
    }
    const ingestionId = crypto.randomUUID();
    const d = await _manualIngestion('POST', '/devices', {
      id: ingestionId,
      name: c.name,
      deviceType: c.domain === 'water' ? 'water' : 'energy',
      customerId: c.ingestionCustomerId,
      assetId,
      gatewayId: c.gatewayId,
      slaveId: c.slaveId,
      multipliers: {},
    });
    ids.ingestionId = d?.id || ingestionId;
    undo.push({
      key: 'ingestion',
      id: ids.ingestionId,
      run: () => _manualIngestion('DELETE', `/devices/${ids.ingestionId}`),
    });
    set('ingestion', { status: 'ok', message: ids.ingestionId });

    // 3. ThingsBoard — nome fixo do plano + chaves dos outros sistemas
    set('tb', { status: 'running' });
    const tb = await window.MyIOLibrary.createManualDevice({
      domain: c.domain,
      label: c.label,
      identifier: c.identifier,
      customerId: c.customerTB_ID,
      token: () => window.MyIOUtils?.getFreshTbToken?.() || localStorage.getItem('jwt_token'),
      name: c.name,
      // device normal: profile escolhido + asset DevicesSemAsset<Customer>
      ...(c.kind === 'standard'
        ? { deviceProfile: c.deviceProfile, asset: { id: c.tbAssetId, name: c.assetName } }
        : {}),
      extraAttributes: {
        centralId: c.centralId,
        slaveId: c.slaveId,
        addrLow: c.addrLow,
        addrHigh: c.addrHigh,
        ingestionId: ids.ingestionId,
        gcdrDeviceId: ids.gcdrDeviceId,
      },
    });
    ids.tbDeviceId = tb.deviceId;
    undo.push({
      key: 'tb',
      id: ids.tbDeviceId,
      run: () => _manualTb('DELETE', `/api/device/${ids.tbDeviceId}`),
    });
    set('tb', { status: 'ok', message: ids.tbDeviceId });

    // 4. Central — falha aqui NÃO desfaz os outros (o device existe; a central fica pendente)
    if (c.centralReachable) {
      set('central', { status: 'running' });
      let paused = false;
      try {
        const state = await _manualCentral(c.centralId, 'GET', '/api/state');
        const taken = (state?.slaves || []).find((s) => Number(s.id) === c.slaveId);
        if (taken) throw new Error(`slave ${c.slaveId} já ocupado na central ("${taken.name}")`);
        const st = await _manualCentral(c.centralId, 'GET', '/api/mqttSyncStatus').catch(() => null);
        if (_manualMqttEnabled(st)) {
          await _manualCentral(c.centralId, 'POST', '/api/setMqttSyncStatus', { intent: 'DISABLE' });
          paused = true;
        }
        await _manualCentral(c.centralId, 'POST', '/api/provision', {
          devices: [
            {
              name: c.name,
              type: c.domain === 'water' ? 'outlet' : 'three_phase_sensor',
              addr_low: c.addrLow,
              addr_high: c.addrHigh,
              hierarchyPath: [window.MyIOUtils?.customerName || '', c.assetName],
              slave_id: c.slaveId,
              channels: c.domain === 'water' ? MANUAL_PROV_WATER_CHANNELS : [],
            },
          ],
          remove: [],
          rename: [],
        });
        set('central', { status: 'ok', message: `slave ${c.slaveId} (${c.addrLow}/${c.addrHigh})` });
      } catch (e) {
        set('central', {
          status: 'error',
          message: `${e.message} — adicionar o slave depois (presetup → Centrais)`,
        });
      } finally {
        if (paused) {
          await _manualCentral(c.centralId, 'POST', '/api/setMqttSyncStatus', { intent: 'ENABLE' }).catch(
            (e) =>
              set('central', {
                status: 'error',
                message: `MQTT Sync NÃO foi retomado: ${e.message} — reativar na central`,
              })
          );
        }
      }
    }
  } catch (err) {
    const failed = steps.find((s) => s.status === 'running');
    if (failed) set(failed.key, { status: 'error', message: err.message });
    steps.filter((s) => s.status === 'pending').forEach((s) => set(s.key, { status: 'skipped' }));
    await rollback();
    LogHelper.error('[MAIN_VIEW] RFC-0240 manual device: falhou e foi desfeito', err);
    const assetStep = steps.find((s) => s.key === 'asset' && s.status === 'ok');
    const keptAsset = assetStep && assetStep.message !== 'já existia' ? ` (o asset ${c.assetName} foi mantido)` : '';
    return { ok: false, steps, message: `Device não criado${keptAsset}: ${err.message}` };
  }

  const centralStep = steps.find((s) => s.key === 'central');
  const centralOk = centralStep?.status === 'ok';
  return {
    ok: true,
    steps,
    message: centralOk ? undefined : 'Criado no GCDR, Ingestion e ThingsBoard. A central ficou pendente.',
    result: {
      deviceId: ids.tbDeviceId,
      name: c.name,
      label: c.label,
      identifier: c.identifier,
      deviceProfile: c.deviceProfile,
      assetId: c.tbAssetId || '',
      assetName: c.assetName,
    },
  };
}

const _manualDeviceProvisioner = { options: _manualOptions, plan: _manualPlan, apply: _manualApply };

// ── RFC-0244 Slice C BEGIN — provisioner REAL do wizard "Novo medidor" (energia / Lojas) ────────
// A ordem das escritas, a classificação de transporte, o diário e a retomada ficam na biblioteca
// (`createAddDeviceProvisioner`, testável). Aqui fica só o que é do host: URLs, credenciais
// (as constantes MANUAL_PROV_* do RFC-0240, referenciadas pelo nome) e a identidade do dashboard.
// ATENÇÃO: com este bloco publicado, o "+" de energia/Lojas GRAVA em produção (usuários MYIO).
const WIZARD_HTTP_TIMEOUT_MS = 60000;

/**
 * Como `_manualHttp`, mas NUNCA lança e devolve o status cru: a biblioteca precisa distinguir
 * resposta REJEITADA (4xx com corpo) de resposta PERDIDA (rede, timeout, 5xx sem corpo).
 */
async function _wizardHttp(url, { method = 'GET', headers = {}, body } = {}) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  let timedOut = false;
  const timer = ctl
    ? setTimeout(() => {
        timedOut = true;
        ctl.abort();
      }, WIZARD_HTTP_TIMEOUT_MS)
    : null;
  try {
    const res = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      ...(ctl ? { signal: ctl.signal } : {}),
    });
    let text;
    try {
      text = await res.text();
    } catch {
      // o status chegou, o corpo não: sem corpo interpretável ⇒ a biblioteca trata como resposta perdida
      return { status: res.status, bodyParseable: false, error: 'corpo da resposta interrompido' };
    }
    if (!text) return { status: res.status, body: null, bodyParseable: false };
    try {
      return { status: res.status, body: JSON.parse(text), bodyParseable: true };
    } catch {
      return { status: res.status, body: text.slice(0, 500), bodyParseable: false };
    }
  } catch {
    return timedOut
      ? { status: null, timeout: true, error: 'tempo esgotado' }
      : { status: null, networkError: true, error: 'falha de rede' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function _wizardGcdr(method, path, body) {
  const o = window.MyIOOrchestrator || {};
  const base = String(o.gcdrApiBaseUrl || 'https://gcdr-api.a.myio-bas.com').replace(/\/api\/v1\/?$/, '');
  return _wizardHttp(`${base}/api/v1${path}`, {
    method,
    body,
    headers: {
      'X-API-Key': MANUAL_PROV_GCDR_API_KEY || o.gcdrApiKey || '',
      'X-Tenant-ID': MANUAL_PROV_GCDR_TENANT_ID || o.gcdrTenantId || '',
    },
  });
}

async function _wizardIngestion(method, path, body) {
  let token = null;
  try {
    // autenticação: pode emitir um POST com o cache frio (allowlist do dry run)
    token = await _manualIngestionToken();
  } catch {
    return { status: null, networkError: true, error: 'falha na autenticação do Ingestion' };
  }
  if (!token) return { status: null, networkError: true, error: 'credencial admin do Ingestion não configurada no MAIN_VIEW' };
  return _wizardHttp(`${MANUAL_PROV_INGESTION_API}${path}`, {
    method,
    body,
    headers: { Authorization: `Bearer ${token}` },
  });
}

function _wizardCentral(uuid, method, path, body) {
  if (!MANUAL_PROV_UUID_RE.test(String(uuid || ''))) {
    return Promise.resolve({ status: null, networkError: true, error: 'central sem uuid válido' });
  }
  return _wizardHttp(`${MANUAL_PROV_CENTRAL_HOST(uuid)}${path}`, { method, body });
}

async function _wizardTb(method, path, body) {
  let token = null;
  try {
    token = (await window.MyIOUtils?.getFreshTbToken?.()) || localStorage.getItem('jwt_token');
  } catch {
    token = localStorage.getItem('jwt_token');
  }
  if (!token) return { status: null, networkError: true, error: 'sessão do ThingsBoard sem token' };
  return _wizardHttp(path, { method, body, headers: { 'X-Authorization': `Bearer ${token}` } });
}

/** Identidade do dashboard ATIVO — relida pela biblioteca em todo plan/apply/lookup (revalidação). */
function _wizardHost() {
  const orch = window.MyIOOrchestrator || {};
  return {
    customerTB_ID: widgetSettings.customerTB_ID || orch.customerTB_ID || '',
    gcdrCustomerId: orch.gcdrCustomerId || '',
    ingestionCustomerId: orch.getCredentials?.()?.CUSTOMER_ING_ID || '',
    customerName: window.MyIOUtils?.customerName || orch.customerName || '',
  };
}

let _wizardCoreInstance = null;
/** Núcleo da biblioteca. Só usuários MYIO (o gate do TELEMETRY é repetido aqui, a cada chamada). */
function _wizardCore() {
  if (window.MyIOUtils?.SuperAdmin !== true) throw new Error('Cadastro disponível apenas para usuários MYIO.');
  const create = window.MyIOLibrary?.createAddDeviceProvisioner;
  if (typeof create !== 'function') {
    throw new Error('Biblioteca MyIO desatualizada (sem createAddDeviceProvisioner) — atualize a versão da lib.');
  }
  if (!_wizardCoreInstance) {
    _wizardCoreInstance = create({
      http: { gcdr: _wizardGcdr, ingestion: _wizardIngestion, tb: _wizardTb, central: _wizardCentral },
      host: _wizardHost,
    });
  }
  return _wizardCoreInstance;
}

/** Contexto: árvore do GCDR (prefixo, centrais com papel) + assets do customer no ThingsBoard. */
async function _wizardContext() {
  return _wizardCore().context();
}
/** Dry run: só leituras (+ autenticação e `/devices/lookup`). Sem blockers devolve o plano definitivo. */
async function _wizardPlan(items, draftId) {
  return _wizardCore().plan(items, draftId);
}
/** Gravação do plano congelado (assets → GCDR → Ingestion → TB → central), com o diário persistido. */
async function _wizardApply(op, onEvent, persist) {
  return _wizardCore().apply(op, onEvent, persist);
}
/** "Verificar de novo": refaz os lookups de identidade de um item, sem escrever. */
async function _wizardLookup(op, itemKey) {
  return _wizardCore().lookup(op, itemKey);
}

const _addDeviceProvisioner = {
  context: _wizardContext,
  plan: _wizardPlan,
  apply: _wizardApply,
  lookup: _wizardLookup,
};
/** Biblioteca antiga (sem o núcleo) ⇒ `undefined`: o TELEMETRY cai no modal anterior, com o aviso. */
function _wizardPublishedProvisioner() {
  return typeof window.MyIOLibrary?.createAddDeviceProvisioner === 'function' ? _addDeviceProvisioner : undefined;
}
// ── RFC-0244 Slice C END ─────────────────────────────────────────────────────────────────────────

// RFC-0051.1: Global widget settings (will be populated in onInit)
// IMPORTANT: customerTB_ID must NEVER be 'default' - it must always be a valid ThingsBoard ID
let widgetSettings = {
  customerTB_ID: null, // MUST be set in onInit
  debugMode: false,
  domainsEnabled: { energy: true, water: true, temperature: true },
  excludeDevicesAtCountSubtotalCAG: [], // Entity IDs to exclude from CAG subtotal calculation
  enableAnnotationsOnboarding: false, // RFC-0144: Enable/disable annotations onboarding in settings modal
  enableReportButton: false, // Enable/disable Report button in HEADER (default: disabled)
  chartAutoRotateSeconds: 8, // TELEMETRY_INFO: segundos entre trocas automáticas pizza ↔ barras
  goalsJsonUrls: { energy: '', water: '', temperature: '' }, // URLs do JSON de metas por domínio
};

// Exclusão de Grupos: group exclusion config loaded from CUSTOMER SERVER_SCOPE via SettingsModal
// { enabled: boolean, groups: { entrada, lojas, climatizacao, elevadores, escadas_rolantes, outros, area_comum } }
let _excludeGroupsTotals = null;

/**
 * Normalize legacy excludedGroups format to the current groups-object format.
 * Legacy: { enabled, excludedGroups: ["entrada", "esc_rolantes", ...] }
 * Current: { enabled, groups: { entrada: true, lojas: false, ... } }
 */
function normalizeExcludeGroupsTotals(raw) {
  if (!raw || raw.enabled === undefined) return null;
  if (raw.groups && typeof raw.groups === 'object') return raw;
  if (Array.isArray(raw.excludedGroups)) {
    const ALL_KEYS = [
      'entrada',
      'lojas',
      'climatizacao',
      'elevadores',
      'escadas_rolantes',
      'outros',
      'area_comum',
    ];
    const keyMap = { esc_rolantes: 'escadas_rolantes' };
    const excludedSet = new Set(raw.excludedGroups.map((g) => keyMap[g] ?? g));
    const groups = {};
    for (const k of ALL_KEYS) groups[k] = excludedSet.has(k);
    return { enabled: raw.enabled, groups };
  }
  return raw;
}

// Config object (populated in onInit from widgetSettings)
let config = null;

// RFC-0111: Added throttle to max 15 calls
let _onDataUpdatedCallCount = 0;

// ============================================================================
// RFC-0106: Device Classification (moved from TELEMETRY)
// Centralized classification logic for device categorization
// ============================================================================

/**
 * RFC-0097/RFC-0106: Centralized device classification configuration
 * All deviceType → category mapping rules are defined here
 */
const DEVICE_CLASSIFICATION_CONFIG = {
  // DeviceTypes que pertencem à categoria Climatização
  // Baseado em src/thingsboard/MYIO-SIM/v5.2.0/mapPower.json
  climatizacao: {
    // DeviceTypes que são SEMPRE climatização (independente do identifier)
    deviceTypes: ['CHILLER', 'AR_CONDICIONADO', 'HVAC', 'FANCOIL'],
    // DeviceTypes genéricos que só são climatização SE tiverem identifier de climatização
    conditionalDeviceTypes: ['BOMBA', 'MOTOR'],
    // Identifiers que indicam climatização (usado para deviceTypes condicionais)
    identifiers: ['CAG', 'FANCOIL'],
    identifierPrefixes: ['CAG-', 'FANCOIL-'],
  },
  // DeviceTypes que pertencem à categoria Elevadores
  elevadores: {
    deviceTypes: ['ELEVADOR'],
    identifiers: ['ELV', 'ELEVADOR', 'ELEVADORES'],
    identifierPrefixes: ['ELV-', 'ELEVADOR-'],
  },
  // DeviceTypes que pertencem à categoria Escadas Rolantes
  escadas_rolantes: {
    deviceTypes: ['ESCADA_ROLANTE'],
    identifiers: ['ESC', 'ESCADA', 'ESCADASROLANTES'],
    identifierPrefixes: ['ESC-', 'ESCADA-', 'ESCADA_'],
  },
};

// Sets pré-computados para lookup rápido
const CLIMATIZACAO_DEVICE_TYPES_SET = new Set(DEVICE_CLASSIFICATION_CONFIG.climatizacao.deviceTypes);
const CLIMATIZACAO_CONDITIONAL_TYPES_SET = new Set(
  DEVICE_CLASSIFICATION_CONFIG.climatizacao.conditionalDeviceTypes || []
);
const ELEVADORES_DEVICE_TYPES_SET = new Set(DEVICE_CLASSIFICATION_CONFIG.elevadores.deviceTypes);
const ESCADAS_DEVICE_TYPES_SET = new Set(DEVICE_CLASSIFICATION_CONFIG.escadas_rolantes.deviceTypes);

const CLIMATIZACAO_IDENTIFIERS_SET = new Set(DEVICE_CLASSIFICATION_CONFIG.climatizacao.identifiers);
const ELEVADORES_IDENTIFIERS_SET = new Set(DEVICE_CLASSIFICATION_CONFIG.elevadores.identifiers);
const ESCADAS_IDENTIFIERS_SET = new Set(DEVICE_CLASSIFICATION_CONFIG.escadas_rolantes.identifiers);

// RFC-0097: Regex para excluir equipamentos ao detectar widget "lojas"
// Construído dinamicamente a partir do config
const EQUIPMENT_EXCLUSION_PATTERN = new RegExp(
  [
    ...DEVICE_CLASSIFICATION_CONFIG.climatizacao.deviceTypes,
    ...DEVICE_CLASSIFICATION_CONFIG.elevadores.deviceTypes,
    ...DEVICE_CLASSIFICATION_CONFIG.escadas_rolantes.deviceTypes,
    'bomba',
    'subesta',
    'entrada',
  ]
    .map((t) => t.toLowerCase())
    .join('|'),
  'i'
);

/**
 * RFC-0142: Patterns that indicate device should be hidden (ocultos)
 * These devices are archived, inactive, or have no data
 */
const OCULTOS_PATTERNS = ['ARQUIVADO', 'SEM_DADOS', 'DESATIVADO', 'REMOVIDO', 'INATIVO'];

/**
 * RFC-0142: Check if device should be classified as "ocultos" (hidden)
 * Devices with these patterns in deviceProfile should go to a separate hidden group:
 * - ARQUIVADO (archived devices)
 * - SEM_DADOS (devices without data)
 * - DESATIVADO (deactivated devices)
 * - REMOVIDO (removed devices)
 * - INATIVO (inactive devices)
 *
 * @param {Object|string} itemOrDeviceProfile - Device item with deviceProfile property, or deviceProfile string directly
 * @returns {boolean} True if device should be in the "ocultos" group
 */
function isOcultosDevice(itemOrDeviceProfile) {
  let deviceProfile;

  if (typeof itemOrDeviceProfile === 'string') {
    deviceProfile = itemOrDeviceProfile;
  } else if (itemOrDeviceProfile && typeof itemOrDeviceProfile === 'object') {
    deviceProfile = itemOrDeviceProfile.deviceProfile;
  } else {
    return false;
  }

  const profile = String(deviceProfile || '').toUpperCase();

  for (const pattern of OCULTOS_PATTERNS) {
    if (profile.includes(pattern)) {
      return true;
    }
  }

  return false;
}

// RFC-0142: Alias for backwards compatibility
const shouldExcludeDevice = isOcultosDevice;

/**
 * RFC-0106: Check if device is a store (loja)
 * Centralized logic: deviceProfile === '3F_MEDIDOR'
 *
 * @param {Object|string} itemOrDeviceProfile - Device item with deviceProfile property, or deviceProfile string directly
 * @returns {boolean} True if device is a store
 */
function isStoreDevice(itemOrDeviceProfile) {
  let deviceProfile;

  if (typeof itemOrDeviceProfile === 'string') {
    deviceProfile = itemOrDeviceProfile;
  } else if (itemOrDeviceProfile && typeof itemOrDeviceProfile === 'object') {
    deviceProfile = itemOrDeviceProfile.deviceProfile;
  } else {
    return false;
  }

  return String(deviceProfile || '').toUpperCase() === '3F_MEDIDOR';
}

/**
 * RFC-0106: Classify device by deviceProfile attribute
 * Single datasource approach - classification based on deviceProfile
 *
 * Rules:
 * - Lojas: deviceProfile === '3F_MEDIDOR' (uses isStoreDevice)
 * - Others: classify by deviceProfile using DEVICE_CLASSIFICATION_CONFIG
 *
 * @param {Object} item - Device item with deviceType, deviceProfile and identifier properties
 * @returns {'lojas'|'climatizacao'|'elevadores'|'escadas_rolantes'|'outros'}
 */
function classifyDeviceByDeviceType(item) {
  if (!item) return 'outros';

  const deviceProfile = String(item.deviceProfile || '').toUpperCase();

  // RFC-0106: Lojas - use centralized isStoreDevice
  if (isStoreDevice(item)) {
    return 'lojas';
  }

  // RFC-0106: For all other classifications, use deviceProfile directly
  if (!deviceProfile || deviceProfile === 'N/D') {
    return 'outros';
  }

  // DeviceProfiles que são SEMPRE climatização (CHILLER, FANCOIL, etc.)
  if (CLIMATIZACAO_DEVICE_TYPES_SET.has(deviceProfile)) {
    return 'climatizacao';
  }

  // DeviceProfiles condicionais (BOMBA, MOTOR) - só climatização se identifier for CAG, etc.
  if (CLIMATIZACAO_CONDITIONAL_TYPES_SET.has(deviceProfile)) {
    const identifier = String(item.identifier || '')
      .toUpperCase()
      .trim();

    // Verificar se o identifier indica climatização
    if (CLIMATIZACAO_IDENTIFIERS_SET.has(identifier)) {
      return 'climatizacao';
    }
    // Verificar prefixos (CAG-, FANCOIL-, etc.)
    for (const prefix of DEVICE_CLASSIFICATION_CONFIG.climatizacao.identifierPrefixes) {
      if (identifier.startsWith(prefix.toUpperCase())) {
        return 'climatizacao';
      }
    }
    // BOMBA/MOTOR sem identifier de climatização → outros
    return 'outros';
  }

  if (ELEVADORES_DEVICE_TYPES_SET.has(deviceProfile)) {
    return 'elevadores';
  }

  if (ESCADAS_DEVICE_TYPES_SET.has(deviceProfile)) {
    return 'escadas_rolantes';
  }

  // Default: outros
  return 'outros';
}

/**
 * RFC-0097: Classify device by identifier attribute
 * Uses centralized DEVICE_CLASSIFICATION_CONFIG
 * @param {string} identifier - Device identifier (e.g., "CAG", "Fancoil", "ELV", etc.)
 * @returns {'climatizacao'|'elevadores'|'escadas_rolantes'|'outros'|null}
 */
function classifyDeviceByIdentifier(identifier = '') {
  // Safe guard against null/undefined/empty
  if (!identifier || identifier === 'N/A' || identifier === 'null' || identifier === 'undefined') {
    return null;
  }

  const id = String(identifier).trim().toUpperCase();

  // Ignore "Sem Identificador identificado" marker
  if (id.includes('SEM IDENTIFICADOR')) {
    return null;
  }

  // Check each category using centralized config
  // Climatização
  if (CLIMATIZACAO_IDENTIFIERS_SET.has(id)) {
    return 'climatizacao';
  }
  for (const prefix of DEVICE_CLASSIFICATION_CONFIG.climatizacao.identifierPrefixes) {
    if (id.startsWith(prefix.toUpperCase())) return 'climatizacao';
  }

  // Elevadores
  if (ELEVADORES_IDENTIFIERS_SET.has(id)) {
    return 'elevadores';
  }
  for (const prefix of DEVICE_CLASSIFICATION_CONFIG.elevadores.identifierPrefixes) {
    if (id.startsWith(prefix.toUpperCase())) return 'elevadores';
  }

  // Escadas Rolantes
  if (ESCADAS_IDENTIFIERS_SET.has(id)) {
    return 'escadas_rolantes';
  }
  for (const prefix of DEVICE_CLASSIFICATION_CONFIG.escadas_rolantes.identifierPrefixes) {
    if (id.startsWith(prefix.toUpperCase())) return 'escadas_rolantes';
  }

  // Outros: qualquer outro identifier não reconhecido
  return 'outros';
}

// ===========================================================================
// RFC-0234 v2 — STORE do perfil de classificação: GCDR entities, não TB.
//
// §D TRAVADO: o MAIN_VIEW é o ÚNICO dono da persistência. A lib é pura (nunca
// faz fetch, nunca escreve no ThingsBoard) e o MENU é endpoint-agnóstico (só
// chama `window.MyIOOrchestrator.saveDeviceClassificationProfile`).
//
// DECISÃO DE STORE (RFC-0234 v2, substitui a decisão v3.1 "TB attr + baked"):
// a taxonomia do customer é dado do GCDR (`GROUP`→`PROFILE`, `GET
// /entities/resolve`), nunca um nome cozido nesta lib nem um atributo
// SERVER_SCOPE do ThingsBoard. Um grupo novo (ex.: "Transformadores") é uma
// ESCRITA NO GCDR, nunca uma release da lib — confirmado ao vivo 2026-09-18
// contra https://gcdr-api.a.myio-bas.com: o customer já tinha
// `energy-transformers`→`TRANSFORMADOR` cadastrado nessa árvore.
//
//   LER  (todo carregamento): UMA chamada, `GET /entities/resolve
//        ?customerId=&deep=all` — o GCDR decide sozinho customer-override vs.
//        system-default; o dashboard só consome o que vier. Cache por
//        `X-Version-Id` → `If-None-Match` → 304 sem corpo.
//   SALVAR (editor): `POST /entities/clone` (só na primeira customização —
//        `409 ALREADY_CLONED` é tratado como "já clonado, segue o jogo") +
//        `PUT /entities/bulk-replace?type=GROUP` com `If-Match` = a version
//        anterior. Da segunda edição em diante, só o bulk-replace.
//   DESFAZER: `POST /entities/revert` — volta ao default de sistema.
//
// O atributo TB SERVER_SCOPE (`deviceClassificationProfile`) não é mais lido
// nem escrito por este bloco — o piso final de degradação continua sendo o
// `BakedProfileSource` da lib (§B.1-4), inalterado.
// ===========================================================================

function _rfc0234GcdrHeaders(extra) {
  const orch = window.MyIOOrchestrator || {};
  return Object.assign(
    {
      'X-API-Key': orch.gcdrApiKey || '',
      'X-Tenant-ID': orch.gcdrTenantId || '',
      Accept: 'application/json',
    },
    extra || {}
  );
}

/** ID do customer NO GCDR — não confundir com o TB `customerTB_ID` (RFC-0180: mesmo padrão de `_fetchAlarmDayMap`/`refresh`). */
function _rfc0234GcdrCustomerId() {
  return window.MyIOOrchestrator?.gcdrCustomerId || '';
}

/** Normaliza `gcdrApiBaseUrl` (alguns customers têm o attr salvo já com `/api/v1`, outros sem — mesma ambiguidade que `_fetchGoalsFromGCDR` já trata) e devolve a raiz SEM `/api/v1`. */
function _rfc0234GcdrApiRoot() {
  return String(window.MyIOOrchestrator?.gcdrApiBaseUrl || '')
    .replace(/\/+$/, '')
    .replace(/\/api\/v1$/, '');
}

/** Cache por customer GCDR: `{version, roots, gcdrSource}` — a chave para o 304 E para preservar water/temperature/etc. intactos num save. */
const _rfc0234GcdrCache = new Map();

/**
 * `ProfileSource` concreto — GCDR entities, FONTE ÚNICA (RFC-0234 v2, substitui
 * a v3.1 "TB attr + flag"). Uma chamada (`deep=all`) traz o forest inteiro do
 * customer; o adapter da lib (`parseGcdrEntityForest`) só aproveita a raiz
 * `energy` — water/temperature seguem vindo do DEFAULT/baked (ver o comentário
 * de escopo no próprio adapter). Cache por `X-Version-Id` → `If-None-Match` →
 * 304 sem corpo.
 */
function createGcdrGroupProfileSource() {
  return {
    name: 'gcdr-entities',
    async resolve(customerId) {
      const MyIO = window.MyIOLibrary;
      const gcdrCustomerId = _rfc0234GcdrCustomerId() || customerId;
      const cached = _rfc0234GcdrCache.get(gcdrCustomerId);
      const url =
        `${_rfc0234GcdrApiRoot()}/api/v1/entities/resolve` +
        `?customerId=${encodeURIComponent(gcdrCustomerId)}&deep=all`;
      const headers = _rfc0234GcdrHeaders();
      if (cached?.version) headers['If-None-Match'] = cached.version;

      const res = await fetch(url, { headers });
      let entry;
      if (res.status === 304) {
        if (!cached) throw new Error('gcdr 304 sem cache local');
        entry = cached;
      } else {
        if (!res.ok) throw new Error(`GCDR entities/resolve HTTP ${res.status}`);
        const json = await res.json();
        entry = {
          version: res.headers.get('X-Version-Id') || String(json?.data?.version || ''),
          roots: json?.data?.roots || [],
          gcdrSource: json?.data?.source === 'customer' ? 'customer' : 'system',
        };
        _rfc0234GcdrCache.set(gcdrCustomerId, entry);
      }

      const domains = MyIO?.parseGcdrEntityForest ? MyIO.parseGcdrEntityForest(entry.roots) : {};
      if (!domains.energy) {
        throw new Error('gcdr-entities: raiz "energy" ausente na árvore resolvida do customer');
      }
      return {
        version: entry.version || 'gcdr',
        source: entry.gcdrSource,
        degraded: false,
        profile: {
          schemaVersion: 1,
          domains: {
            energy: domains.energy,
            water: MyIO?.DEFAULT_DEVICE_CLASSIFICATION_PROFILE?.domains?.water,
            temperature: MyIO?.DEFAULT_DEVICE_CLASSIFICATION_PROFILE?.domains?.temperature,
          },
        },
      };
    },
  };
}

/** Fonte primária — GCDR entities, sempre (RFC-0234 v2: não há mais flag nem store TB). */
function rfc0207PrimaryProfileSource() {
  return createGcdrGroupProfileSource();
}

/**
 * Carrega o perfil ativo e aplica no motor. NUNCA lança: a cadeia de degradação
 * da lib (§B.1-4) garante o piso `baked`.
 *
 * @param {string} customerId
 */
async function rfc0207LoadActiveProfile(customerId) {
  const MyIO = window.MyIOLibrary;
  if (!MyIO || typeof MyIO.resolveWithFallback !== 'function') {
    LogHelper.error(
      '[MAIN_VIEW] RFC-0234: MyIOLibrary sem resolveWithFallback — atualize o bundle da biblioteca MyIO; perfil não aplicado'
    );
    return null;
  }

  const resolved = await MyIO.resolveWithFallback(rfc0207PrimaryProfileSource(), {
    customerId,
    logger: LogHelper,
    timeoutMs: 8000,
    onDegraded: (info) => {
      // Espelha em estado observável (o piso NUNCA é apresentado como verdade).
      window.MyIOUtils.deviceClassificationProfileDegraded = info;
    },
  });

  if (!resolved.degraded) window.MyIOUtils.deviceClassificationProfileDegraded = null;
  const applied = MyIO.setActiveProfile(resolved.profile, LogHelper);
  window.MyIOUtils.deviceClassificationProfile = applied;
  window.MyIOUtils.deviceClassificationProfileRaw = resolved.profile || null;
  window.MyIOUtils.deviceClassificationProfileSource = {
    source: resolved.source,
    version: resolved.version,
    degraded: resolved.degraded,
    reason: resolved.reason || null,
  };
  LogHelper.log(
    `[MAIN_VIEW] RFC-0234: perfil aplicado (source=${resolved.source} version=${resolved.version}` +
      `${resolved.degraded ? ' DEGRADADO: ' + resolved.reason : ''})`
  );
  return applied;
}

/**
 * RFC-0234 v2 — PERSISTÊNCIA no GCDR. Exposta como
 * `window.MyIOOrchestrator.saveDeviceClassificationProfile` (o método que o
 * `MENU/controller.js` chama quando o operador salva o editor).
 *
 * Ordem: validar → clonar (só na 1ª customização) → bulk-replace (`type=GROUP`,
 * `If-Match`) → só então aplicar em memória. Um save que falha NÃO pode deixar
 * o dashboard classificando por um perfil que o GCDR não tem.
 *
 * ⚠️ BLOQUEIO CONHECIDO (confirmado ao vivo 2026-09-18 contra a doc da API,
 * `docs/api/entities/API-Entities.md` §2/§6 do repo `gcdr.git`): toda escrita em
 * `/entities` exige escopo `entities:write`, e uma Customer API Key
 * (`gcdr_cust_*` — a MESMA chave que este dashboard já usa para leitura, metas
 * e alarmes) **nunca** recebe esse escopo, por design do próprio GCDR
 * ("MYIO-operator-only"). Este método está implementado por completo — a
 * mecânica é exatamente a que foi especificada — mas vai devolver
 * `403 FORBIDDEN` em produção até o GCDR emitir uma credencial com
 * `entities:write`/`entities:admin` para este dashboard (ou expor um endpoint
 * de escrita intermediado). Falhar ALTO com essa mensagem é melhor que
 * mascarar o 403 como um erro genérico.
 */
async function rfc0207SaveActiveProfile(nextProfile) {
  const MyIO = window.MyIOLibrary;
  if (!MyIO || typeof MyIO.validateProfile !== 'function' || typeof MyIO.buildGcdrEnergyRoot !== 'function') {
    throw new Error('MyIOLibrary indisponível/desatualizada — atualize o bundle da biblioteca MyIO.');
  }
  const gcdrCustomerId = _rfc0234GcdrCustomerId();
  if (!gcdrCustomerId)
    throw new Error('gcdrCustomerId indisponível — não é possível salvar o perfil no GCDR.');

  const errors = MyIO.validateProfile(nextProfile);
  if (errors.length) {
    throw new Error(`Perfil inválido: ${errors.slice(0, 3).join('; ')}`);
  }

  const base = _rfc0234GcdrApiRoot();
  let current = _rfc0234GcdrCache.get(gcdrCustomerId);

  // 1ª customização deste customer: clona a árvore de sistema ANTES de poder
  // gravar uma subtree própria (bulk-replace exige linhas que o customer já
  // "possui"). Da 2ª edição em diante, `current.gcdrSource === 'customer'` e
  // este passo é pulado.
  if (!current || current.gcdrSource !== 'customer') {
    const cloneRes = await fetch(`${base}/api/v1/entities/clone`, {
      method: 'POST',
      headers: _rfc0234GcdrHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ customerId: gcdrCustomerId }),
    });
    if (!cloneRes.ok && cloneRes.status !== 409) {
      const text = await cloneRes.text().catch(() => '');
      throw new Error(`GCDR clone HTTP ${cloneRes.status}${text ? ': ' + text.slice(0, 160) : ''}`);
    }
    // 409 ALREADY_CLONED: segue o jogo, o customer já tinha cópia própria.
    current = null; // força reler a version/roots pós-clone abaixo
  }

  if (!current) {
    const resolveRes = await fetch(
      `${base}/api/v1/entities/resolve?customerId=${encodeURIComponent(gcdrCustomerId)}&deep=all`,
      { headers: _rfc0234GcdrHeaders() }
    );
    if (!resolveRes.ok) throw new Error(`GCDR entities/resolve HTTP ${resolveRes.status}`);
    const json = await resolveRes.json();
    current = {
      version: resolveRes.headers.get('X-Version-Id') || String(json?.data?.version || ''),
      roots: json?.data?.roots || [],
      gcdrSource: json?.data?.source === 'customer' ? 'customer' : 'system',
    };
  }

  const previousEnergyRoot = current.roots.find((r) => r.entityType === 'GROUP' && r.entityKey === 'energy');
  const newEnergyRoot = MyIO.buildGcdrEnergyRoot(nextProfile.domains.energy, previousEnergyRoot);
  // Preserva TODO outro root (water/temperature/qualquer coisa que já exista)
  // byte-a-byte — este save edita SÓ energy; bulk-replace substitui a subtree
  // inteira do tipo GROUP, então omitir um root aqui apagaria os dados dele.
  const newRoots = current.roots.map((r) =>
    r.entityType === 'GROUP' && r.entityKey === 'energy' ? newEnergyRoot : r
  );
  if (!previousEnergyRoot) newRoots.push(newEnergyRoot);

  const bulkRes = await fetch(
    `${base}/api/v1/entities/bulk-replace?customerId=${encodeURIComponent(gcdrCustomerId)}&type=GROUP`,
    {
      method: 'PUT',
      headers: _rfc0234GcdrHeaders({ 'Content-Type': 'application/json', 'If-Match': current.version }),
      body: JSON.stringify({ roots: newRoots }),
    }
  );
  if (!bulkRes.ok) {
    const text = await bulkRes.text().catch(() => '');
    throw new Error(`GCDR bulk-replace HTTP ${bulkRes.status}${text ? ': ' + text.slice(0, 200) : ''}`);
  }
  const bulkJson = await bulkRes.json();
  const newVersion = bulkRes.headers.get('X-Version-Id') || String(bulkJson?.data?.version || '');
  _rfc0234GcdrCache.set(gcdrCustomerId, {
    version: newVersion,
    roots: bulkJson?.data?.roots || newRoots,
    gcdrSource: 'customer',
  });
  LogHelper.log(
    '[MAIN_VIEW] RFC-0234: perfil persistido no GCDR (entities/bulk-replace) para',
    gcdrCustomerId
  );

  // Aplica no motor só depois do store confirmar.
  const applied = MyIO.setActiveProfile(nextProfile, LogHelper);
  window.MyIOUtils.deviceClassificationProfile = applied;
  window.MyIOUtils.deviceClassificationProfileRaw = nextProfile;
  window.MyIOUtils.deviceClassificationProfileDegraded = null;
  window.MyIOUtils.deviceClassificationProfileSource = {
    source: 'customer',
    version: newVersion,
    degraded: false,
    reason: null,
  };
  return applied;
}

/**
 * RFC-0234 v2 — desfaz toda customização do customer no GCDR (`POST
 * /entities/revert`), voltando ao default de sistema. Exposta como
 * `window.MyIOOrchestrator.revertDeviceClassificationProfile`. Sujeita ao
 * mesmo bloqueio de credencial `entities:write` documentado acima em
 * `rfc0207SaveActiveProfile`.
 */
async function rfc0234RevertActiveProfile() {
  const gcdrCustomerId = _rfc0234GcdrCustomerId();
  if (!gcdrCustomerId) throw new Error('gcdrCustomerId indisponível — não é possível reverter o perfil.');
  const base = _rfc0234GcdrApiRoot();

  const res = await fetch(`${base}/api/v1/entities/revert`, {
    method: 'POST',
    headers: _rfc0234GcdrHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ customerId: gcdrCustomerId }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`GCDR revert HTTP ${res.status}${text ? ': ' + text.slice(0, 160) : ''}`);
  }
  _rfc0234GcdrCache.delete(gcdrCustomerId);
  const customerId =
    window.MyIOOrchestrator?.customerTB_ID ||
    window.MyIOUtils?.customerTB_ID ||
    self.ctx?.settings?.customerTB_ID ||
    '';
  return rfc0207LoadActiveProfile(customerId);
}

/**
 * RFC-0097/RFC-0106: Classify device using deviceType as primary method
 * @param {Object} item - Device item with deviceType, deviceProfile, identifier, and label
 * @returns {'climatizacao'|'elevadores'|'escadas_rolantes'|'outros'}
 */
function classifyDevice(item) {
  // Safe guard - ensure item exists
  if (!item) {
    LogHelper.warn('[RFC-0106] classifyDevice called with null/undefined item');
    return 'outros';
  }

  // RFC-0207 (A0 → cleanup): the single-source resolver is the ONLY classifier.
  // The legacy classifyDeviceByDeviceType + classifyDeviceByIdentifier fallback
  // chain was removed (proven equivalent in A0). Those two helpers remain
  // exported via window.MyIOUtils for external consumers, but classifyDevice no
  // longer depends on them.
  const _resolveCategory =
    (typeof window !== 'undefined' && window.MyIOLibrary && window.MyIOLibrary.resolveCategory) || null;
  if (!_resolveCategory) {
    LogHelper.error(
      '[MAIN_VIEW] RFC-0207: MyIOLibrary.resolveCategory unavailable — classifyDevice degraded to "outros" (update the MyIO library bundle)'
    );
    return 'outros';
  }
  return _resolveCategory(item).category;
}

/**
 * RFC-0106: Map equipment category to labelWidget for widget filtering
 * @param {string} category - Device category ('lojas', 'climatizacao', 'elevadores', 'escadas_rolantes', 'outros')
 * @returns {string} labelWidget value for filtering
 */
function categoryToLabelWidget(category) {
  const mapping = {
    lojas: 'Lojas',
    climatizacao: 'Climatização',
    elevadores: 'Elevadores',
    escadas_rolantes: 'Escadas Rolantes',
    outros: '',
  };
  return mapping[category] || '';
}

/**
 * RFC-0106: Infer labelWidget from deviceType AND deviceProfile
 * Classification based on BOTH deviceType and deviceProfile from ThingsBoard datasource
 *
 * Rules (priority order):
 * RFC-0142: 0. OCULTOS - archived/inactive devices go to hidden group
 * 1. LOJAS: deviceProfile = '3F_MEDIDOR' (uses isStoreDevice)
 * 2. ENTRADA: deviceType OR deviceProfile contains ENTRADA/TRAFO/SUBESTACAO
 * 3. For other categories, check deviceProfile first, then deviceType:
 *    - CHILLER, FANCOIL, HVAC, AR_CONDICIONADO → 'Climatização'
 *    - ELEVADOR → 'Elevadores'
 *    - ESCADA_ROLANTE → 'Escadas Rolantes'
 *    - BOMBA, MOTOR, etc → 'Área Comum'
 * 4. Default: 'Área Comum' (if no classification matches)
 *
 * @param {Object} row - Item with deviceType, deviceProfile, identifier, name
 * @returns {string} labelWidget for widget filtering
 */
function inferLabelWidget(row) {
  // RFC-0142: RULE 0 - Classify archived/inactive devices as "Ocultos"
  if (isOcultosDevice(row)) {
    return 'Ocultos';
  }

  // First try groupType from API (takes precedence)
  const groupType = row.groupType || row.group_type || '';
  if (groupType) {
    return groupType;
  }

  // RFC-0207 (follow-up): derive the labelWidget from the single-source resolver
  // so the per-category card filter (TELEMETRY getItemsFromState filters areacomum
  // items by item.labelWidget) matches the breakdown COUNTS (resolveCategory via
  // buildSummary, A1b). The legacy deviceType/deviceProfile substring patterns were
  // removed — they missed identifier-only devices ("CAG 01", "ELV-…") that the
  // resolver classifies, causing count≠cards mismatches. Migration snapshot:
  // tests/deviceClassificationProfile.inferLabelWidget.test.ts.
  const Lib = (typeof window !== 'undefined' && window.MyIOLibrary) || null;
  if (!Lib || typeof Lib.resolveGroup !== 'function' || typeof Lib.resolveCategory !== 'function') {
    LogHelper.error(
      '[MAIN_VIEW] RFC-0207: MyIOLibrary.resolveGroup/resolveCategory unavailable — inferLabelWidget degraded to "Área Comum" (update the MyIO library bundle)'
    );
    return 'Área Comum';
  }

  // deviceProfile is authoritative for stores (3F_MEDIDOR) regardless of domain.
  if (isStoreDevice(row)) {
    return 'Lojas';
  }

  // deviceType está EM DESUSO (2026-07-14) — domínio/labelWidget saem SÓ do profile
  const dp = String(row.deviceProfile || '').toUpperCase();

  // Temperature domain
  if (dp.includes('TERMOSTATO')) {
    return 'Temperatura';
  }

  // Water domain (hidrômetros + caixas d'água)
  if (dp.includes('HIDROMETRO') || dp === 'TANK' || dp === 'CAIXA_DAGUA') {
    const wg = Lib.resolveGroup(row, undefined, 'water').group;
    if (wg === 'ocultos') return 'Ocultos';
    if (wg === 'entrada') return 'Entrada';
    if (wg === 'lojas') return 'Lojas';
    return 'Área Comum'; // areacomum + caixadagua (legacy had no caixadagua label)
  }

  // Energy domain — group first, then subcategorize areacomum via the breakdown.
  const g = Lib.resolveGroup(row).group;
  if (g === 'ocultos') return 'Ocultos';
  if (g === 'lojas') return 'Lojas';
  if (g === 'entrada') return 'Entrada';
  const cat = Lib.resolveCategory(row).category;
  if (cat === 'climatizacao') return 'Climatização';
  if (cat === 'elevadores') return 'Elevadores';
  if (cat === 'escadas_rolantes') return 'Escadas Rolantes';
  return 'Área Comum';
}

// Expose classification utilities globally for TELEMETRY and other widgets
window.MyIOUtils = window.MyIOUtils || {};
Object.assign(window.MyIOUtils, {
  DEVICE_CLASSIFICATION_CONFIG,
  // RFC-0142: Expose ocultos detection for child widgets
  OCULTOS_PATTERNS,
  isOcultosDevice,
  shouldExcludeDevice, // Alias for backwards compatibility
  isStoreDevice,
  classifyDevice,
  classifyDeviceByDeviceType,
  classifyDeviceByIdentifier,
  categoryToLabelWidget,
  inferLabelWidget,
  EQUIPMENT_EXCLUSION_PATTERN,
  // RFC-0182: Expose categorization helpers so MENU/TELEMETRY can split items by group
  categorizeItemsByGroup,
  categorizeItemsByGroupWater,
  categorizeItemsByGroupTemperature,
});

// ============================================================================
// End RFC-0106: Device Classification
// ============================================================================

(function () {
  // Utilitários DOM
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const on = (el, ev, fn) => el && el.addEventListener(ev, fn);

  let rootEl;

  // Atualiza a altura útil do conteúdo e garante que os elementos estão bem posicionados
  function applySizing() {
    try {
      // Força recálculo do layout se necessário
      if (rootEl) {
        rootEl.style.display = 'grid';

        // Garante que os tb-child elementos do MENU n�o tenham overflow issues
        const menu = $('.myio-menu', rootEl);
        if (menu) {
          const menuChildren = $$('.tb-child', menu);
          menuChildren.forEach((child) => {
            child.style.overflow = 'hidden';
            child.style.width = '100%';
            child.style.height = '100%';
          });
        }

        // Especial tratamento para o conte�do principal - permite scroll nos widgets
        const content = $('.myio-content', rootEl);
        if (content) {
          // Primeiro: container direto do content deve ter overflow auto para controlar scroll
          const contentChild = $('.tb-child', content);
          if (contentChild) {
            contentChild.style.overflow = 'auto'; // Mudado de 'visible' para 'auto'
            contentChild.style.height = '100%';
            contentChild.style.width = '100%';
          }

          // Segundo: dentro dos states, os widgets individuais tamb�m precisam de scroll
          const stateContainers = $$('[data-content-state]', content);
          LogHelper.log(`[MAIN_VIEW] Found ${stateContainers.length} state containers`);
          stateContainers.forEach((stateContainer, idx) => {
            const widgetsInState = $$('.tb-child', stateContainer);
            LogHelper.log(`[MAIN_VIEW] State ${idx}: ${widgetsInState.length} widgets found`, {
              state: stateContainer.getAttribute('data-content-state'),
              display: stateContainer.style.display,
            });
            widgetsInState.forEach((widget, widgetIdx) => {
              const before = widget.style.overflow;
              widget.style.overflow = 'auto';
              widget.style.width = '100%';
              widget.style.height = '100%';
              LogHelper.log(`[MAIN_VIEW]   Widget ${widgetIdx}: overflow ${before} ? auto`);
            });
          });

          // Diagnóstico: logar dimensões do container visível
          const visible = Array.from(content.querySelectorAll('[data-content-state]')).find(
            (div) => div.style.display !== 'none'
          );
          if (visible) {
            const r1 = content.getBoundingClientRect();
            const r2 = visible.getBoundingClientRect();
            const r3 = contentChild ? contentChild.getBoundingClientRect() : null;
            LogHelper.log('[MAIN_VIEW] sizing content dims', {
              content: { w: r1.width, h: r1.height },
              visible: { w: r2.width, h: r2.height },
              child: r3 ? { w: r3.width, h: r3.height } : null,
            });
          }
        }
      }
    } catch (e) {
      LogHelper.warn('[myio-container] sizing warn:', e);
    }
  }

  // Alterna o modo "menu compacto" acrescentando/removendo classe no root
  function setMenuCompact(compact) {
    if (!rootEl) return;
    rootEl.classList.toggle('menu-compact', !!compact);

    // Força recálculo após mudança de modo
    setTimeout(() => {
      applySizing();
    }, 50);
  }

  // Exponha dois eventos globais simples (opcionais):
  // window.dispatchEvent(new CustomEvent('myio:menu-compact', { detail: { compact: true } }))
  // window.dispatchEvent(new CustomEvent('myio:menu-expand'))
  function registerGlobalEvents() {
    on(window, 'myio:menu-compact', (ev) => {
      setMenuCompact(ev?.detail?.compact ?? true);
    });
    on(window, 'myio:menu-expand', () => {
      setMenuCompact(false);
    });

    // Adiciona suporte para toggle via evento
    on(window, 'myio:menu-toggle', () => {
      const isCompact = rootEl?.classList.contains('menu-compact');
      setMenuCompact(!isCompact);
    });

    // RFC-0108: Listen for measurement settings updates from MENU
    on(window, 'myio:measurement-settings-updated', (ev) => {
      const settings = ev?.detail;
      if (settings) {
        // Update MyIOUtils shared settings
        if (window.MyIOUtils?.updateMeasurementSettings) {
          window.MyIOUtils.updateMeasurementSettings(settings);
        }
        // Also store in orchestrator for persistence
        if (window.MyIOOrchestrator) {
          window.MyIOOrchestrator.measurementDisplaySettings = settings;
        }
        LogHelper.log('[MAIN_VIEW] RFC-0108: Measurement settings updated:', settings);
      }
    });
  }

  // Detecta mudanças de viewport para aplicar sizing
  function setupResizeObserver() {
    if (typeof ResizeObserver !== 'undefined' && rootEl) {
      const resizeObserver = new ResizeObserver(() => {
        applySizing();
      });
      resizeObserver.observe(rootEl);
      _mainViewLifetime.signal.addEventListener('abort', () => resizeObserver.disconnect(), { once: true });
    }
  }

  // RFC-XXXX: SuperAdmin detection
  // RFC-0171: Also stores currentUserEmail for use in modals (openDashboardPopupSettings)
  // RFC-0152: currentUserEmail is also used as the annotation author in alarm annotation panels
  // SuperAdmin = user with @myio.com.br email EXCEPT alarme@myio.com.br or alarmes@myio.com.br
  async function detectSuperAdmin() {
    const jwt = localStorage.getItem('jwt_token');
    if (!jwt) {
      window.MyIOUtils.SuperAdmin = false;
      window.MyIOUtils.currentUserEmail = null;
      window.MyIOUtils.HoldingAdmin = false;
      window.MyIOUtils.UserAdmin = false; // RFC-0241
      window.MyIOUtils.canManageGoalsTariffs = false;
      LogHelper.log('[MAIN_VIEW] SuperAdmin: false (no JWT token)');
      return;
    }

    try {
      const tbBase = self.ctx?.settings?.tbBaseUrl || '';
      const response = await fetch(`${tbBase}/api/auth/user`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Authorization': `Bearer ${jwt}`,
        },
        credentials: 'include',
      });

      if (!response.ok) {
        window.MyIOUtils.SuperAdmin = false;
        window.MyIOUtils.currentUserEmail = null;
        window.MyIOUtils.HoldingAdmin = false;
        window.MyIOUtils.UserAdmin = false; // RFC-0241
        window.MyIOUtils.canManageGoalsTariffs = false;
        LogHelper.warn('[MAIN_VIEW] SuperAdmin: false (API error:', response.status, ')');
        return;
      }

      const user = await response.json();
      const email = (user.email || '').toLowerCase().trim();

      // RFC-0171: Store email for use in modals
      window.MyIOUtils.currentUserEmail = email;
      // Re-evaluate tickets gate now that we know the user email
      _applyTicketsGate();

      // Check: email ends with @myio.com.br AND is NOT alarme@ or alarmes@
      const isSuperAdmin =
        email.endsWith('@myio.com.br') && !email.startsWith('alarme@') && !email.startsWith('alarmes@');

      window.MyIOUtils.SuperAdmin = isSuperAdmin;
      LogHelper.log(`[MAIN_VIEW] SuperAdmin detection: ${email} -> ${isSuperAdmin}`);

      // Holding admin: USER SERVER_SCOPE attrs isHolding=true AND isUserAdmin=true
      // (mirrors detectHoldingUserAdmin in utils/superAdminUtils.ts). Grants the same
      // "Identificador" field edit permission as SuperAdmin, for holding-level admins
      // whose email is not @myio.com.br (e.g. Soul Malls holding admins).
      let isHoldingAdmin = false;
      // RFC-0241: isUserAdmin do USUÁRIO (USER SERVER_SCOPE — nunca do customer), lido do
      // mesmo fetch abaixo; TENANT_ADMIN também é admin (espelha o MENU).
      let isUserAdminAttr = false;
      // RFC-0233: restrict_view — parsed from the exact same USER SERVER_SCOPE
      // fetch already in flight for isHolding/isUserAdmin, so no new round-trip.
      let restrictView = null;
      try {
        const userId = user.id?.id || user.id;
        // RFC-0241 Part B: chave da preferência R$/kWh por usuário × shopping
        window.MyIOUtils.currentUserId = userId || null;
        if (userId) {
          const attrResp = await fetch(
            `${tbBase}/api/plugins/telemetry/USER/${userId}/values/attributes/SERVER_SCOPE`,
            {
              method: 'GET',
              headers: { 'Content-Type': 'application/json', 'X-Authorization': `Bearer ${jwt}` },
              credentials: 'include',
            }
          );
          if (attrResp.ok) {
            const attrs = await attrResp.json();
            const truthy = (key) => {
              const a = Array.isArray(attrs) ? attrs.find((x) => x.key === key) : null;
              return a?.value === true || a?.value === 'true';
            };
            isUserAdminAttr = truthy('isUserAdmin');
            isHoldingAdmin = truthy('isHolding') && isUserAdminAttr;

            const rvAttr = Array.isArray(attrs) ? attrs.find((x) => x.key === 'restrict_view') : null;
            if (rvAttr && rvAttr.value != null) {
              try {
                restrictView = typeof rvAttr.value === 'string' ? JSON.parse(rvAttr.value) : rvAttr.value;
              } catch (rvErr) {
                LogHelper.warn('[MAIN_VIEW] restrict_view: malformed JSON, ignoring (fail-open)', rvErr);
                restrictView = null;
              }
            }
          }
        }
      } catch (holdingErr) {
        LogHelper.warn('[MAIN_VIEW] Holding admin detection failed (fail-closed to false):', holdingErr);
        isHoldingAdmin = false;
      }
      window.MyIOUtils.HoldingAdmin = isHoldingAdmin;
      LogHelper.log(`[MAIN_VIEW] HoldingAdmin detection: ${email} -> ${isHoldingAdmin}`);

      window.MyIOUtils.featureVisibility = restrictView;
      LogHelper.log(`[MAIN_VIEW] RFC-0233 restrict_view: ${email} ->`, restrictView);

      // RFC-0241: UserAdmin + permissão do card "Metas e Tarifas" (depois do restrict_view)
      const isUserAdmin = user.authority === 'TENANT_ADMIN' || isUserAdminAttr;
      window.MyIOUtils.UserAdmin = isUserAdmin;
      window.MyIOUtils.canManageGoalsTariffs = _computeCanManageGoalsTariffs();
      LogHelper.log(
        `[MAIN_VIEW] RFC-0241: UserAdmin=${isUserAdmin} canManageGoalsTariffs=${window.MyIOUtils.canManageGoalsTariffs}`
      );

      // RFC-0171: Dispatch event for other widgets (MENU, etc.)
      window.dispatchEvent(
        new CustomEvent('myio:user-info-ready', {
          detail: {
            email: email,
            isSuperAdmin: isSuperAdmin,
            isHoldingAdmin: isHoldingAdmin,
            isUserAdmin: isUserAdmin,
            canManageGoalsTariffs: window.MyIOUtils.canManageGoalsTariffs,
            ts: Date.now(),
          },
        })
      );

      // RFC-0233: separate event so consumers can distinguish "user info
      // ready" from "feature-visibility resolved" even though both currently
      // resolve at the same point — mirrors the myio:user-info-ready /
      // _applyPresetupVisibility check-immediately-and-subscribe pattern.
      window.dispatchEvent(
        new CustomEvent('myio:feature-visibility-ready', {
          detail: { featureVisibility: restrictView, ts: Date.now() },
        })
      );
    } catch (err) {
      LogHelper.error('[MAIN_VIEW] SuperAdmin detection failed:', err);
      window.MyIOUtils.SuperAdmin = false;
      window.MyIOUtils.currentUserEmail = null;
      window.MyIOUtils.HoldingAdmin = false;
      window.MyIOUtils.UserAdmin = false; // RFC-0241
      window.MyIOUtils.canManageGoalsTariffs = false;
    }
  }

  // Guarantees the Nunito font FILE is actually loaded page-wide. Every
  // widget (MAIN_VIEW, MENU, HEADER, TELEMETRY, TELEMETRY_INFO, FOOTER,
  // ALARM) already declares `font-family: 'Nunito', ...` in its own CSS, but
  // none of them load the Google Fonts stylesheet themselves — until now that
  // only happened as a side effect of opening a premium modal (dialog/
  // welcome/user-management), so a session that never opens one silently
  // fell back to system-ui. MAIN_VIEW is the one widget guaranteed to run
  // onInit on every dashboard load, so it's the right single place to
  // guarantee this for the whole page. Reuses the SAME link id as the
  // library's own components (dialog/styles.ts, img-gallery/*.ts) so
  // whichever loads first wins and the other's own guard skips a duplicate.
  (function injectNunitoFont() {
    const FONT_LINK_ID = 'myio-dialog-font-nunito';
    if (document.getElementById(FONT_LINK_ID)) return;
    const link = document.createElement('link');
    link.id = FONT_LINK_ID;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700;800;900&display=swap';
    document.head.appendChild(link);
  })();

  // ThingsBoard lifecycle
  self.onInit = async function () {
    // Opt-in dos *_MANUAL em Lojas (página inteira): zera só se o customer mudou. Mesmo customer
    // (reavaliação do widget) mantém o valor até a leitura dos atributos terminar — zerar sempre
    // abriria uma janela em que avaliações antigas regravariam Lojas sem os manuais.
    _manualStoresOptInBegin(self.ctx.settings?.customerTB_ID);

    // FIRST: populate _dataApiHost from widget settings before any other logic
    _dataApiHost = self.ctx.settings?.dataApiHost || '';
    window.MyIOUtils.DATA_API_HOST = _dataApiHost; // backward compat for external consumers

    // Homolog channel toggle (settingsSchema: homologMode). When ON, the MENU's
    // library-version-checker validates against the latest -homolog build instead
    // of the latest stable. Exposed on MyIOUtils so the MENU widget can read it.
    window.MyIOUtils.homologMode = self.ctx.settings?.homologMode === true;
    LogHelper.log(`[MAIN_VIEW] homologMode = ${window.MyIOUtils.homologMode}`);

    if (!_dataApiHost) {
      const msg = 'DATA_API_HOST não configurado. Verifique as configurações do widget.';
      LogHelper.warn('[MAIN_VIEW]', msg);
      toastError(msg);
    }

    rootEl = $('#myio-root');

    // Populate global widget settings early to avoid undefined errors
    // These settings are available globally to all functions

    // CRITICAL: customerTB_ID MUST be set - abort if missing
    const customerTB_ID = self.ctx.settings?.customerTB_ID;
    if (!customerTB_ID) {
      LogHelper.error('[Orchestrator] ❌ CRITICAL: customerTB_ID is missing from widget settings!');
      LogHelper.error(
        '[Orchestrator] Widget cannot function without customerTB_ID. Please configure it in widget settings.'
      );
      throw new Error('customerTB_ID is required but not found in widget settings');
    }

    widgetSettings.customerTB_ID = customerTB_ID;

    // RFC-0130: Expose customerTB_ID globally immediately for periodKey function
    window.__myioCustomerTB_ID = customerTB_ID;

    // Triple-check: Validate that cached data belongs to current shopping
    // If shopping changed, clear all cached data to prevent stale data display
    const shoppingChanged = window.STATE?.validateCustomer?.(customerTB_ID);
    if (shoppingChanged) {
      LogHelper.warn('[Orchestrator] 🔄 Shopping changed - cache cleared, will reload all data');
    }

    // RFC-0085: Expose customerTB_ID globally for MENU and other widgets
    if (window.MyIOOrchestrator) {
      window.MyIOOrchestrator.customerTB_ID = customerTB_ID;
    }

    // RFC-0108: Config. Medidas salva no CUSTOMER — sem esta leitura só valia na sessão
    // em que foi salva (ao recarregar voltava ao default). Não bloqueia o onInit:
    // TELEMETRY/FOOTER/TELEMETRY_INFO re-renderizam no evento.
    _loadMeasurementDisplaySettings(customerTB_ID);

    // RFC-0178: alarmsApiBaseUrl from settings (URL config); alarms auth uses gcdrApiKey (SERVER_SCOPE)
    const alarmsApiBaseUrl = self.ctx.settings?.alarmsApiBaseUrl || 'https://alarms-api.a.myio-bas.com';
    if (window.MyIOOrchestrator) {
      window.MyIOOrchestrator.alarmsApiBaseUrl = alarmsApiBaseUrl;
    }
    LogHelper.log('[Orchestrator] RFC-0178: alarmsApiBaseUrl:', alarmsApiBaseUrl);

    widgetSettings.debugMode = self.ctx.settings?.debugMode ?? false;
    widgetSettings.domainsEnabled = self.ctx.settings?.domainsEnabled ?? {
      energy: true,
      water: true,
      temperature: true,
    };
    widgetSettings.excludeDevicesAtCountSubtotalCAG =
      self.ctx.settings?.excludeDevicesAtCountSubtotalCAG ?? [];

    // RFC-0188: Short delay threshold (minutes) to rescue offline devices with recent telemetry
    SHORT_DELAY_IN_MINS_TO_BYPASS_OFFLINE_STATUS =
      self.ctx.settings?.shortDelayMinsToBypassOfflineStatus ?? 60;
    widgetSettings.shortDelayMinsToBypassOfflineStatus = SHORT_DELAY_IN_MINS_TO_BYPASS_OFFLINE_STATUS;
    LogHelper.log(
      '[Orchestrator] RFC-0188: shortDelayMinsToBypassOfflineStatus:',
      SHORT_DELAY_IN_MINS_TO_BYPASS_OFFLINE_STATUS
    );

    // Charts SDK base URL — consumed by FOOTER (comparison modal iframe) and
    // any other widget that renders @myio/energy-chart-sdk iframes. Fallback
    // to production. Exposed via window.MyIOUtils so children read a single
    // source of truth instead of hardcoding per widget.
    widgetSettings.chartsBaseUrl = self.ctx.settings?.chartsBaseUrl || 'https://graphs.apps.myio-bas.com';
    window.MyIOUtils.chartsBaseUrl = widgetSettings.chartsBaseUrl;
    LogHelper.log('[Orchestrator] chartsBaseUrl:', widgetSettings.chartsBaseUrl);

    // Max footer selection limit — applied to the shared MyIOSelectionStore
    // so the "Limite Atingido" alert fires at the configured threshold.
    widgetSettings.maxSelection = self.ctx.settings?.maxSelection ?? 20;
    try {
      const selectionStore = window.MyIOLibrary?.MyIOSelectionStore || window.MyIOSelectionStore;
      if (selectionStore && typeof selectionStore.setMaxSelection === 'function') {
        selectionStore.setMaxSelection(widgetSettings.maxSelection);
        LogHelper.log(
          '[Orchestrator] MyIOSelectionStore.setMaxSelection applied:',
          widgetSettings.maxSelection
        );
      } else {
        LogHelper.warn(
          '[Orchestrator] MyIOSelectionStore.setMaxSelection not available (library too old?); limit stays at',
          selectionStore?.MAX_SELECTION ?? 'unknown'
        );
      }
    } catch (err) {
      LogHelper.warn('[Orchestrator] Failed to apply maxSelection:', err);
    }

    // RFC-0189: Temperature API fetch for offline detection + modal data source
    widgetSettings.enableTemperatureApiDataFetch = self.ctx.settings?.enableTemperatureApiDataFetch ?? false;
    // Expose via window.MyIOUtils for TELEMETRY widget (modal data source)
    window.MyIOUtils.enableTemperatureApiDataFetch = widgetSettings.enableTemperatureApiDataFetch;

    // RFC-0107: validação de contrato — DESCONTINUADA por padrão (só roda se forçada a true):
    // sem modal "Carregando contrato...", sem alerta de divergência, indicador do HEADER oculto
    widgetSettings.enableContractValidation = self.ctx.settings?.enableContractValidation === true;
    window.MyIOUtils.enableContractValidation = widgetSettings.enableContractValidation;
    if (!widgetSettings.enableContractValidation) {
      window.CONTRACT_STATE = { ...(window.CONTRACT_STATE || {}), disabled: true };
      window.dispatchEvent(new CustomEvent('myio:contract:disabled'));
    }

    // RFC-0152: Device data export to console (TB↔GCDR mapping audit)
    widgetSettings.enableDeviceDataExport = self.ctx.settings?.enableDeviceDataExport ?? false;
    window.MyIOUtils.enableDeviceDataExport = widgetSettings.enableDeviceDataExport;
    LogHelper.log('[Orchestrator] RFC-0152: enableDeviceDataExport:', widgetSettings.enableDeviceDataExport);

    // RFC-0144: Load annotations onboarding setting
    widgetSettings.enableAnnotationsOnboarding = self.ctx.settings?.enableAnnotationsOnboarding ?? false;
    // Expose via window.MyIOUtils for TELEMETRY widget
    window.MyIOUtils.enableAnnotationsOnboarding = widgetSettings.enableAnnotationsOnboarding;
    LogHelper.log(
      '[Orchestrator] RFC-0144: enableAnnotationsOnboarding:',
      widgetSettings.enableAnnotationsOnboarding
    );

    // Load enableReportButton setting and expose via window.MyIOUtils for HEADER widget
    widgetSettings.enableReportButton = self.ctx.settings?.enableReportButton ?? false;
    window.MyIOUtils.enableReportButton = widgetSettings.enableReportButton;
    LogHelper.log('[Orchestrator] enableReportButton:', widgetSettings.enableReportButton);

    // TELEMETRY_INFO: tempo da alternância automática pizza ↔ barras (segundos).
    // Setting ausente ou inválido ⇒ 8 s. Exposto via window.MyIOUtils para o TELEMETRY_INFO.
    {
      const raw = Number(self.ctx.settings?.chartAutoRotateSeconds);
      widgetSettings.chartAutoRotateSeconds = Number.isFinite(raw) && raw >= 2 && raw <= 120 ? raw : 8;
      window.MyIOUtils.chartAutoRotateSeconds = widgetSettings.chartAutoRotateSeconds;
      LogHelper.log('[Orchestrator] chartAutoRotateSeconds:', widgetSettings.chartAutoRotateSeconds);
    }

    // RFC-0182/0239: enabledReportItems goes to the MENU as the raw setting — the Reports Hub
    // (lib) resolves the defaults (only energy_lojas on) and ignores non-boolean values.
    window.MyIOUtils.enabledReportItems = self.ctx.settings?.enabledReportItems || {};
    LogHelper.log('[Orchestrator] RFC-0182: enabledReportItems:', window.MyIOUtils.enabledReportItems);

    // Theme palette (dark/light) — padrão MYIO-SIM UNIQUE trazido para o shopping:
    // settings (defaultThemeMode/darkMode/lightMode) → createMyIOTheme → CSS vars
    // --myio-* + window.MyIOUtils.theme. Filhos (MENU/HEADER) repassam a paleta às
    // modais premium (ex.: AllReportModal via param theme). Defaults do componente
    // espelham os tokens atuais — sem configuração, nada muda visualmente.
    try {
      const themeSettings = {
        defaultThemeMode: self.ctx.settings?.defaultThemeMode,
        darkMode: self.ctx.settings?.darkMode,
        lightMode: self.ctx.settings?.lightMode,
      };
      const theme = window.MyIOLibrary?.createMyIOTheme?.(themeSettings);
      if (theme) {
        window.MyIOUtils.theme = theme;
        window.MyIOUtils.getTheme = (mode) => window.MyIOLibrary.createMyIOTheme(themeSettings, mode);
        theme.applyTo(document.documentElement);
        LogHelper.log('[Orchestrator] theme palette:', { mode: theme.mode, accent: theme.accent });
      } else {
        LogHelper.warn('[Orchestrator] createMyIOTheme indisponível na lib — tema não aplicado');
      }
    } catch (themeErr) {
      LogHelper.error('[Orchestrator] theme palette failed:', themeErr);
    }

    // Nome do customer (title no TB) — consumido pelo footer premium das modais
    // (createModalFooter) via MyIOOrchestrator.customerName / MyIOUtils.customerName.
    // Não bloqueia o onInit (fire-and-forget).
    (async () => {
      try {
        const custId = self.ctx.settings?.customerTB_ID;
        if (!custId) return;
        const jwt = localStorage.getItem('jwt_token');
        const res = await fetch(`/api/customer/${custId}`, {
          headers: { 'X-Authorization': `Bearer ${jwt}` },
        });
        if (!res.ok) return;
        const customer = await res.json();
        const custName = customer?.title || customer?.name || '';
        if (custName) {
          window.MyIOUtils.customerName = custName;
          if (window.MyIOOrchestrator) window.MyIOOrchestrator.customerName = custName;
          LogHelper.log('[Orchestrator] customerName:', custName);
        }
      } catch (custErr) {
        LogHelper.warn('[Orchestrator] customerName fetch failed:', custErr);
      }
    })();

    // Goals JSON URLs — carregados via settings, futuramente substituídos por chamada GCDR
    widgetSettings.goalsJsonUrls = {
      energy: self.ctx.settings?.goalsJsonUrls?.energy || '',
      water: self.ctx.settings?.goalsJsonUrls?.water || '',
      temperature: self.ctx.settings?.goalsJsonUrls?.temperature || '',
    };
    // Inicializa o cache global (não sobrescreve se já existir de run anterior)
    window.MyIOUtils.goalsData = window.MyIOUtils.goalsData || {
      energy: null,
      water: null,
      temperature: null,
    };
    _fetchAndCacheGoalsData(widgetSettings.goalsJsonUrls);
    LogHelper.log('[Orchestrator] goalsJsonUrls configurados:', widgetSettings.goalsJsonUrls);

    // Metas (GoalsModal) — config carregada das settings e exposta via MyIOUtils para o MENU
    // injetar em GoalsModal.open (bridge). Os defaults (fallback) vivem AQUI, na MAIN.
    window.MyIOUtils.goalsDefaultPeriodDays = Number.isFinite(self.ctx.settings?.goalsDefaultPeriodDays)
      ? self.ctx.settings.goalsDefaultPeriodDays
      : 30;
    const _gt = self.ctx.settings?.goalsThrottle || {};
    window.MyIOUtils.goalsThrottle = {
      perReqMs: Number.isFinite(_gt.perReqMs) ? _gt.perReqMs : 900,
      batchSize: Number.isFinite(_gt.batchSize) ? _gt.batchSize : 5,
      batchPauseMs: Number.isFinite(_gt.batchPauseMs) ? _gt.batchPauseMs : 1500,
    };
    // Ajuste da meta (RFC-0052 GCDR): a margem é gerida no servidor por
    // customer × domínio × ano — a API entrega adjustedValue em cada nó e o
    // GoalsModal o consome direto. O antigo goalsDelta (client-side) foi removido.
    LogHelper.log('[Orchestrator] goals config:', {
      defaultPeriodDays: window.MyIOUtils.goalsDefaultPeriodDays,
      throttle: window.MyIOUtils.goalsThrottle,
    });

    // RFC-0130: Load delay time settings from widget settings
    const delaySettings = {
      stores: self.ctx.settings?.delayTimeConnectionInMinsToStore ?? 86400, // 60 days default
      equipment: self.ctx.settings?.delayTimeConnectionInMinsToEquipment ?? 1440, // 24h default
      water: self.ctx.settings?.delayTimeConnectionInMinsToWater ?? 2880, // 48h default
      temperature: self.ctx.settings?.delayTimeConnectionInMinsToTemperature ?? 1440, // 24h default
    };
    window.MyIOUtils?.updateDelayTimeSettings?.(delaySettings);
    LogHelper.log('[Orchestrator] RFC-0130: Delay time settings loaded:', delaySettings);

    LogHelper.log('[Orchestrator] 📋 Widget settings captured:', {
      customerTB_ID: widgetSettings.customerTB_ID,
      debugMode: widgetSettings.debugMode,
      excludeDevicesAtCountSubtotalCAG: widgetSettings.excludeDevicesAtCountSubtotalCAG,
    });

    // Initialize config from widgetSettings
    config = {
      debugMode: widgetSettings.debugMode,
      domainsEnabled: widgetSettings.domainsEnabled,
    };

    LogHelper.log('[Orchestrator] 🔧 Config initialized from settings:', config);

    // RFC-0107: Initialize contract loading now that customerTB_ID is available
    // This fetches device counts from SERVER_SCOPE and shows the contract loading modal
    initializeContractLoading();

    // Resetar mapas de enriquecimento a cada onInit para evitar contaminação cross-customer.
    // O guard abaixo cria o objeto apenas uma vez, mas os mapas acumulam entre reloads sem esse reset.
    if (window.MyIOOrchestrator) {
      window.MyIOOrchestrator.gcdrDeviceNameMap = new Map();
      window.MyIOOrchestrator.entityNameToLabelMap = new Map();
      window.MyIOOrchestrator.filterAlarmsToOrchestratedDevices = _filterAlarmsToOrchestratedDevices;
      // RFC-0194: reset to avoid stale config when switching customers
      window.MyIOOrchestrator.defaultDashboardId = null;
      window.MyIOOrchestrator.defaultDashboardCfg = null;
    }
    // RFC-0193: Resetar estado de alarmes a cada onInit — evita dados do customer anterior
    // aparecerem no badge/tooltip/toasts até o novo fetch retornar.
    _lastKnownAlarmIds = null;
    _lastKnownAlarmMap = null;
    _alarmDayMap = new Map();
    if (window.MyIOOrchestrator?.alarmDayMap) {
      // Zera o mapa exposto publicamente para badge e tooltip não mostrarem dados velhos
      window.MyIOOrchestrator.alarmDayMap = {
        listAll: () => [],
        listByStatus: () => [],
        add: () => {},
        remove: () => {},
        count: () => 0,
      };
    }

    // RFC-0051.2: Expose orchestrator stub IMMEDIATELY
    // This prevents race conditions with TELEMETRY widgets that check for orchestrator
    // We expose a stub with isReady flag that will be set to true when fully initialized
    if (!window.MyIOOrchestrator) {
      window.MyIOOrchestrator = {
        // Status flags
        isReady: false,
        credentialsSet: false,

        // Customer ID from settings (for MENU and other widgets)
        customerTB_ID: null,

        // RFC-0178: Alarms API base URL (for ALARM widget)
        alarmsApiBaseUrl: null,

        // RFC-0108: Measurement display settings (units, decimal places)
        // Populated by MENU when user opens MeasurementSetupModal
        measurementDisplaySettings: null,

        // Data access methods (will be populated later)
        getCurrentPeriod: () => null,
        getCredentials: () => null,

        // RFC-0240: "+" da aba Disp. Manuais cria o device em GCDR, Ingestion, TB e Central
        manualDeviceProvisioner: _manualDeviceProvisioner,
        // RFC-0244 Slice C: "+" de energia/Lojas — provisioner REAL do wizard (undefined com biblioteca antiga)
        get addDeviceProvisioner() {
          return _wizardPublishedProvisioner();
        },

        // Credential management (will be populated later)
        setCredentials: async (_customerId, _clientId, _clientSecret) => {
          LogHelper.warn('[Orchestrator] ⚠️ setCredentials called before orchestrator is ready');
        },

        // Token manager stub
        tokenManager: {
          setToken: (_key, _token) => {
            LogHelper.warn('[Orchestrator] ⚠️ tokenManager.setToken called before orchestrator is ready');
          },
        },

        // RFC-0207 Phase B: persistência do perfil de classificação. Stub que
        // falha ALTO — o MENU chama este método e, se ele não existir, o botão
        // "Salvar perfil" quebra silenciosamente (foi o achado 1 da auditoria).
        saveDeviceClassificationProfile: async () => {
          throw new Error(
            '[Orchestrator] saveDeviceClassificationProfile chamado antes do orquestrador estar pronto.'
          );
        },

        // RFC-0180: GCDR API method stubs (replaced by real impl after merge)
        gcdrFetchCustomerRules: async () => {
          LogHelper.warn('[Orchestrator] ⚠️ gcdrFetchCustomerRules called before orchestrator is ready');
          return [];
        },
        gcdrPostAlarmAction: async () => {
          LogHelper.warn('[Orchestrator] ⚠️ gcdrPostAlarmAction called before orchestrator is ready');
          return false;
        },
        gcdrPatchRuleScope: async () => {
          LogHelper.warn('[Orchestrator] ⚠️ gcdrPatchRuleScope called before orchestrator is ready');
          return false;
        },
        gcdrPatchRuleValue: async () => {
          LogHelper.warn('[Orchestrator] ⚠️ gcdrPatchRuleValue called before orchestrator is ready');
          return false;
        },
        gcdrEnqueueCloseAlarms: async () => {
          LogHelper.warn('[Orchestrator] ⚠️ gcdrEnqueueCloseAlarms called before orchestrator is ready');
          return false;
        }, // RFC-0191

        // RFC-0194: customer default dashboard (populated after SERVER_SCOPE fetch)
        defaultDashboardId: null,
        defaultDashboardCfg: null,

        // Internal state (will be populated later)
        inFlight: {},
      };

      LogHelper.log('[Orchestrator] ⚡ Exposed to window.MyIOOrchestrator EARLY (stub mode)');
    }

    registerGlobalEvents();
    setupResizeObserver();

    // RFC-XXXX: Detect SuperAdmin early (async, non-blocking)
    // ED-1400: em qualquer saída (inclusive sem JWT / erro, que não disparam
    // myio:feature-visibility-ready) libera o deep link de Configurações.
    detectSuperAdmin().finally(() => window.MyIOUtils.markDeepLinkVisibilityReady?.());

    // Determine the initial tab to dispatch — use the first enabled domain so that
    // water-only / temperature-only dashboards don't trigger an energy retry-loop.
    const _initialTab =
      widgetSettings.domainsEnabled?.energy !== false
        ? 'energy'
        : widgetSettings.domainsEnabled?.water !== false
          ? 'water'
          : widgetSettings.domainsEnabled?.temperature !== false
            ? 'temperature'
            : 'energy';
    LogHelper.log('[MAIN_VIEW] Initial tab derived from domainsEnabled:', _initialTab);
    // ED-1400: com deep link no hash, o MENU pode já ter anunciado a aba do link antes deste
    // dispatch atrasado (que acontece depois do await do token) — reanunciar _initialTab
    // sobrescreveria a aba do link no orquestrador/HEADER. Sem deep link: _initialTab de sempre.
    const _initialTabForDispatch = () => {
      const _menuTab = window.MyIOUtils?.getDeepLink?.() ? window.MyIOUtils?.getDeepLinkActiveTab?.() : null;
      return _menuTab || _initialTab;
    };

    // RFC-0152c: Align the state-div visibility with domainsEnabled. The template
    // ships with telemetry_content (energy) as display:block — the right default
    // for energy dashboards, but on water-only/temperature-only dashboards the
    // dashboard has NO telemetry_content state, so the embedded
    // <tb-dashboard-state> renders "Dashboard state with id ... is not found"
    // inside the still-visible div (nothing hides it until a MENU click).
    // Hide the divs of DISABLED domains (display:none — Angular-safe, no DOM
    // removal) and make the first available domain's div the visible one.
    //
    // RFC-0233: extracted into a named, re-callable function because
    // `detectSuperAdmin()` above is fired WITHOUT awaiting it — at the point
    // this used to run inline, `window.MyIOUtils.featureVisibility` has not
    // been populated yet, so `isFeatureVisible()` fails open (returns true
    // for everything) and any restrict_view-based restriction is silently
    // skipped on the first pass. Re-running this once `restrict_view` has
    // actually loaded (myio:feature-visibility-ready) is what actually
    // applies the restriction. It also now picks the first ALLOWED domain
    // (energy → water → temperature → alarms) as the visible one, instead of
    // only ever hiding a restricted domain without promoting another.
    function applyDomainStateVisibility() {
      try {
        const STATE_BY_DOMAIN = {
          energy: 'telemetry_content',
          water: 'water_content',
          temperature: 'temperature_content',
          alarms: 'alarm_content',
        };
        // RFC-0233: restrict_view narrows on top of domainsEnabled, never
        // widens it — a user can't see a domain the dashboard itself has
        // disabled.
        const _isFV = window.MyIOUtils?.isFeatureVisible || (() => true);
        const _domainAllowed = (domain) =>
          widgetSettings.domainsEnabled?.[domain] !== false && _isFV(['menu', domain]);
        const _activeDomain = ['energy', 'water', 'temperature', 'alarms'].find(_domainAllowed);
        if (!_activeDomain) {
          LogHelper.warn(
            '[MAIN_VIEW] applyDomainStateVisibility: no domain allowed (domainsEnabled + restrict_view) — leaving all state divs hidden.'
          );
        }
        let _activeStateId = _activeDomain ? STATE_BY_DOMAIN[_activeDomain] : null;
        // ED-1400: com deep link no hash, a aba que o MENU já selecionou (se permitida)
        // prevalece sobre o "primeiro domínio permitido" — senão o reapply do
        // myio:feature-visibility-ready voltava o conteúdo para energia.
        const _dlMenuTab = window.MyIOUtils?.getDeepLink?.() ? window.MyIOUtils?.getDeepLinkActiveTab?.() : null;
        const _dlMenuKey = _dlMenuTab === 'alarm' ? 'alarms' : _dlMenuTab;
        if (_dlMenuKey === 'manual') {
          _activeStateId = 'devices_manuals'; // divs de domínio ficam ocultos; o MENU mostrou o de manuais
        } else if (_dlMenuKey && STATE_BY_DOMAIN[_dlMenuKey] && _domainAllowed(_dlMenuKey)) {
          _activeStateId = STATE_BY_DOMAIN[_dlMenuKey];
        }
        const _stateDivs = self.ctx.$container[0].querySelectorAll('[data-content-state]');
        _stateDivs.forEach((div) => {
          const stId = div.getAttribute('data-content-state');
          const domainOfState = Object.keys(STATE_BY_DOMAIN).find((d) => STATE_BY_DOMAIN[d] === stId);
          if (!domainOfState) return; // integrations / other non-domain states: keep template default
          div.style.display = stId === _activeStateId ? 'block' : 'none';
        });
        LogHelper.log('[MAIN_VIEW] RFC-0233: state divs aligned — active domain:', _activeDomain || '(none)');
      } catch (stateErr) {
        LogHelper.warn('[MAIN_VIEW] applyDomainStateVisibility failed:', stateErr);
      }
    }

    applyDomainStateVisibility();
    // RFC-0233: reapply once the real restrict_view (if any) has finished
    // loading — detectSuperAdmin() dispatches this after its async USER
    // SERVER_SCOPE fetch resolves, which happens after the call above.
    _onWindow('myio:feature-visibility-ready', applyDomainStateVisibility);

    // Initialize MyIO Library and Authentication
    const MyIO =
      (typeof MyIOLibrary !== 'undefined' && MyIOLibrary) ||
      (typeof window !== 'undefined' && window.MyIOLibrary) ||
      null;

    if (MyIO) {
      try {
        // RFC-0051.1: Use widgetSettings from closure
        const customerTB_ID = widgetSettings.customerTB_ID !== 'default' ? widgetSettings.customerTB_ID : '';
        const jwt = localStorage.getItem('jwt_token');

        LogHelper.log('[MAIN_VIEW] 🔍 Credentials fetch starting...');
        LogHelper.log(
          '[MAIN_VIEW] customerTB_ID:',
          customerTB_ID ? customerTB_ID : '❌ NOT FOUND IN SETTINGS'
        );
        LogHelper.log('[MAIN_VIEW] jwt token:', jwt ? '✅ FOUND' : '❌ NOT FOUND IN localStorage');

        let CLIENT_ID = '';
        let CLIENT_SECRET = '';
        let CUSTOMER_ING_ID = '';

        // RFC-0180: GCDR IDs and API keys — exclusively from TB SERVER_SCOPE attrs (see attrs block below)
        let gcdrCustomerId = '';
        let gcdrTenantId = '';
        let gcdrApiKey = '';
        let alarmNotificationsEnabled = true; // RFC-0193: default enabled; read from SERVER_SCOPE below
        let defaultDashboardCfg = null; // RFC-0194: CustomerDefaultDashboard from SERVER_SCOPE
        let canShowDemandButtons = undefined; // Customer feature flag; undefined = not set (fallback to deviceProfile rule)
        let showOfflineAlarms = false; // default: offline alarms hidden
        let isInternalSupportRuleRaw = null; // null = not set in SERVER_SCOPE
        const gcdrApiBaseUrl = self.ctx.settings?.gcdrApiBaseUrl || 'https://gcdr-api.a.myio-bas.com';

        if (customerTB_ID && jwt) {
          try {
            LogHelper.log('[MAIN_VIEW] 📡 Fetching customer attributes from ThingsBoard...');
            // Fetch customer attributes
            const tbBase = self.ctx?.settings?.tbBaseUrl || '';
            const attrs = await MyIO.fetchThingsboardCustomerAttrsFromStorage(customerTB_ID, jwt, tbBase);

            LogHelper.log('[MAIN_VIEW] 📦 Received attrs:', attrs);

            // Fonte oficial das credenciais = integration_setup (JSON gravado pelo modal
            // Configurações → Setup de Integração, MENU). Atributos soltos do SERVER_SCOPE
            // (client_id/client_secret/ingestionId/gcdr*) são só FALLBACK legado — quando
            // usados, emite warning: o customer precisa de revisão no Setup das Integrações.
            let _intSetup = {};
            try {
              const _rawIntSetup = attrs?.integration_setup;
              _intSetup =
                (typeof _rawIntSetup === 'string' ? JSON.parse(_rawIntSetup) : _rawIntSetup) || {};
            } catch (e) {
              console.warn('[MAIN_VIEW] integration_setup inválido (JSON quebrado):', e?.message);
              _intSetup = {};
            }
            const _ing = _intSetup.ingestion || {};
            const _gcdr = _intSetup.gcdr || {};
            const _legacyFallbacks = [];
            const _pickCred = (jsonVal, attrKey) => {
              if (jsonVal) return jsonVal;
              if (attrs?.[attrKey]) {
                _legacyFallbacks.push(attrKey);
                return attrs[attrKey];
              }
              return '';
            };

            // client_id + client_secret: par coerente — os dois do JSON, ou os dois do legado.
            if (_ing.client_id && _ing.client_secret) {
              CLIENT_ID = _ing.client_id;
              CLIENT_SECRET = _ing.client_secret;
            } else {
              CLIENT_ID = _pickCred('', 'client_id');
              CLIENT_SECRET = _pickCred('', 'client_secret');
            }
            CUSTOMER_ING_ID = _pickCred(_ing.ingestionId, 'ingestionId');

            // RFC-0180: GCDR IDs and API keys (integration_setup.gcdr → fallback attrs soltos)
            gcdrCustomerId = _pickCred(_gcdr.gcdrCustomerId, 'gcdrCustomerId');
            gcdrTenantId = _pickCred(_gcdr.gcdrTenantId, 'gcdrTenantId');
            gcdrApiKey = _pickCred(_gcdr.gcdrApiKey, 'gcdrApiKey');

            if (_legacyFallbacks.length) {
              console.warn(
                `[MAIN_VIEW] ⚠️ Customer ${customerTB_ID} usando credenciais LEGADAS do SERVER_SCOPE ` +
                  `(${_legacyFallbacks.join(', ')}) — integration_setup incompleto. ` +
                  'O customer precisa de revisão em Configurações → Setup de Integração.'
              );
            }
            // RFC-0193: read alarm notifications toggle from SERVER_SCOPE (undefined → enabled)
            alarmNotificationsEnabled = attrs?.alarmNotificationsEnabled !== false;
            // RFC-0194: customer default dashboard config (full object stored for management UI)
            defaultDashboardCfg = attrs?.customerDefaultDashboard || null;
            // Customer feature flag: Pico de Demanda / Telemetrias Instantâneas buttons
            // undefined = not set (fallback to deviceProfile rule in EnergyModalView)
            canShowDemandButtons = attrs?.canShowDemandButtons ?? undefined;
            // Offline alarms visibility: default false (hidden)
            showOfflineAlarms = attrs?.showOfflineAlarms === true;
            // isInternalSupportRule: raw value from SERVER_SCOPE (null = never set)
            isInternalSupportRuleRaw = attrs?.isInternalSupportRule ?? null;
            // RFC-0198: tickets gate — read from SERVER_SCOPE attrs (no dataKey needed)
            if (attrs?.tickets_enabled !== undefined && attrs?.tickets_enabled !== null) {
              const rawT = attrs.tickets_enabled;
              window.MyIOUtils._ticketsRawEnabled =
                rawT === true || rawT === 'true' || rawT === 1 || rawT === '1';
            }
            if (attrs?.tickets_only_to_myio !== undefined && attrs?.tickets_only_to_myio !== null) {
              const rawOM = attrs.tickets_only_to_myio;
              window.MyIOUtils.ticketsOnlyToMyio =
                rawOM === true || rawOM === 'true' || rawOM === 1 || rawOM === '1';
            }
            // Evaluate gate now (currentUserEmail may not be set yet; re-evaluated after user fetch)
            _applyTicketsGate();

            // Opt-in dos *_MANUAL de loja em Lojas/totais/relatórios (undefined → desligado).
            // Antes do parse abaixo: um JSON inválido em exclude_groups_totals interrompe este bloco.
            if (_manualStoresOptInSettle(customerTB_ID, attrs?.includeManualStoresInLojas)) {
              window.MyIOOrchestrator?.reemitForManualStoresOptIn?.(customerTB_ID);
            }

            // RFC-0241 Part B (Q3): regra opt-in grupo do dashboard → categoria tarifária
            _moneySetCategoryRule(attrs?.moneyCategoryRule);

            // Exclusão de Grupos: read from CUSTOMER SERVER_SCOPE (saved by SettingsModal)
            const _rawExcludeGroups = attrs?.exclude_groups_totals;
            if (_rawExcludeGroups) {
              const _parsed =
                typeof _rawExcludeGroups === 'string' ? JSON.parse(_rawExcludeGroups) : _rawExcludeGroups;
              _excludeGroupsTotals = normalizeExcludeGroupsTotals(_parsed);
              LogHelper.log('[MAIN_VIEW] exclude_groups_totals loaded:', _excludeGroupsTotals);
            }

            // RFC-0234 v2: customer-scoped device classification profile.
            // Publica os identificadores GCDR no orquestrador JÁ AQUI (antes do
            // bloco "RFC-0180" mais abaixo, que faz o mesmo) — `createGcdrGroupProfileSource`
            // lê `window.MyIOOrchestrator.gcdrCustomerId/gcdrApiKey/gcdrTenantId`
            // e precisa deles ANTES desta chamada, não depois.
            if (window.MyIOOrchestrator) {
              window.MyIOOrchestrator.gcdrCustomerId = gcdrCustomerId;
              window.MyIOOrchestrator.gcdrTenantId = gcdrTenantId;
              window.MyIOOrchestrator.gcdrApiBaseUrl = gcdrApiBaseUrl;
              window.MyIOOrchestrator.gcdrApiKey = gcdrApiKey;
            }
            // Carregado ANTES da primeira passada de classificação, através do
            // `ProfileSource` (store = GCDR entities, ver o bloco "RFC-0234 v2
            // — STORE" acima). A cadeia de degradação garante o piso `baked` —
            // nunca lança.
            await rfc0207LoadActiveProfile(customerTB_ID);

            LogHelper.log('[MAIN_VIEW] 🔑 Parsed credentials:');
            LogHelper.log('[MAIN_VIEW]   CLIENT_ID:', CLIENT_ID ? '✅ ' + CLIENT_ID : '❌ EMPTY');
            LogHelper.log(
              '[MAIN_VIEW]   CLIENT_SECRET:',
              CLIENT_SECRET ? '✅ ' + CLIENT_SECRET.substring(0, 10) + '...' : '❌ EMPTY'
            );
            LogHelper.log(
              '[MAIN_VIEW]   CUSTOMER_ING_ID:',
              CUSTOMER_ING_ID ? '✅ ' + CUSTOMER_ING_ID : '❌ EMPTY'
            );
          } catch (err) {
            LogHelper.error('[MAIN_VIEW] ❌ Failed to fetch customer attributes:', err);
            LogHelper.error('[MAIN_VIEW] Error details:', {
              message: err.message,
              stack: err.stack,
              name: err.name,
            });
            // Leitura falhou: opt-in desligado (nunca herda o valor de outro customer)
            if (_manualStoresOptInSettle(customerTB_ID, false)) {
              window.MyIOOrchestrator?.reemitForManualStoresOptIn?.(customerTB_ID);
            }
          }
        } else {
          LogHelper.warn('[MAIN_VIEW] ⚠️ Cannot fetch credentials - missing required data:');
          if (!customerTB_ID) LogHelper.warn('[MAIN_VIEW]   - customerTB_ID is missing from settings');
          if (!jwt) LogHelper.warn('[MAIN_VIEW]   - JWT token is missing from localStorage');
          // Sem customer/jwt não há leitura: opt-in desligado
          _manualStoresOptInSettle(customerTB_ID, false);
        }

        // RFC-0180: Publish GCDR identifiers + API keys to orchestrator for ALARM and SETTINGS widgets
        if (window.MyIOOrchestrator) {
          window.MyIOOrchestrator.gcdrCustomerId = gcdrCustomerId;
          window.MyIOOrchestrator.gcdrTenantId = gcdrTenantId;
          window.MyIOOrchestrator.gcdrApiBaseUrl = gcdrApiBaseUrl;
          window.MyIOOrchestrator.gcdrApiKey = gcdrApiKey;
          // true only when both customerId and apiKey are present — used by tooltip/modal to gate alarm UI
          window.MyIOOrchestrator.alarmsConfigured = !!(gcdrCustomerId && gcdrApiKey);
          // RFC-0193: alarm notifications toggle — default true (undefined treated as enabled)
          window.MyIOOrchestrator.alarmNotificationsEnabled = alarmNotificationsEnabled;
          // RFC-0194: stable default dashboard ID + full config for management UI
          window.MyIOOrchestrator.defaultDashboardId = defaultDashboardCfg?.dashboardId ?? null;
          window.MyIOOrchestrator.defaultDashboardCfg = defaultDashboardCfg;
          // Customer feature flag: undefined = not set (fallback to deviceProfile rule in EnergyModalView)
          window.MyIOOrchestrator.canShowDemandButtons = canShowDemandButtons;
          // Offline alarms visibility
          window.MyIOOrchestrator.showOfflineAlarms = showOfflineAlarms;
          // isInternalSupportRule: @myio.com.br users default true (unless explicitly false);
          // non-@myio users always false regardless of stored value.
          {
            const _email = (window.MyIOUtils?.currentUserEmail || '').toLowerCase();
            const _isMyio =
              _email.endsWith('@myio.com.br') &&
              !_email.startsWith('alarme@') &&
              !_email.startsWith('alarmes@');
            window.MyIOOrchestrator.isInternalSupportRule = _isMyio
              ? isInternalSupportRuleRaw === false
                ? false
                : true
              : false;
            LogHelper.log(
              '[MAIN_VIEW] isInternalSupportRule:',
              window.MyIOOrchestrator.isInternalSupportRule,
              '(raw:',
              isInternalSupportRuleRaw,
              ', isMyio:',
              _isMyio,
              ')'
            );
          }
        }
        // RFC-0241 Part B: credenciais GCDR publicadas → (re)avalia disponibilidade do modo R$
        _moneyState.availabilityPromise = null;
        _moneyApplyPreference('credentials').catch((err) => LogHelper.warn('[MAIN_VIEW] RFC-0241:', err));

        if (!gcdrApiKey)
          LogHelper.warn('[MAIN_VIEW] gcdrApiKey não encontrado nos atributos SERVER_SCOPE do customer.');
        LogHelper.log('[MAIN_VIEW] RFC-0180: gcdrCustomerId:', gcdrCustomerId || '(empty)');
        LogHelper.log('[MAIN_VIEW] RFC-0180: gcdrTenantId:', gcdrTenantId || '(empty)');
        LogHelper.log(
          '[MAIN_VIEW] RFC-0180: gcdrApiKey:',
          gcdrApiKey
            ? gcdrApiKey.length > 12
              ? gcdrApiKey.slice(0, 5) + '****' + gcdrApiKey.slice(-5)
              : '****'
            : '❌ empty'
        );

        // RFC-0180: Pre-fetch all customer alarms (non-blocking) so AlarmsTab can use them
        // without a per-device fetch when the Settings modal is opened.
        if (gcdrCustomerId) {
          _prefetchCustomerAlarms(
            gcdrCustomerId,
            gcdrTenantId,
            window.MyIOOrchestrator?.alarmsApiBaseUrl || 'https://alarms-api.a.myio-bas.com'
          );
          _fetchAlarmDayMap(); // RFC-0193: populate today's alarm history map (all states)

          // Re-fetch alarms when isInternalSupportRule toggle changes in HEADER
          _onWindow('myio:internal-support-rule-changed', () => {
            const cid = window.MyIOOrchestrator?.gcdrCustomerId;
            const tid = window.MyIOOrchestrator?.gcdrTenantId || '';
            const aBase = window.MyIOOrchestrator?.alarmsApiBaseUrl || 'https://alarms-api.a.myio-bas.com';
            if (cid) {
              _prefetchCustomerAlarms(cid, tid, aBase);
              _fetchAlarmDayMap();
            }
          });
        }

        // RFC-0198: Pre-fetch FreshDesk tickets (non-blocking) so ticket badges and ChamadosTab
        // can use them without a per-device fetch when the Settings modal is opened.
        _buildTicketServiceOrchestrator();

        // OSs do GCDR (/wo/work-orders, X-API-Key) por dispositivo → badge de OS nos cards (non-blocking)
        _buildWorkOrderServiceOrchestrator();

        // Incidentes abertos (alarms-backend) por dispositivo → badge de incidente nos cards.
        // Precisa dos centralIds dos itens: tenta já e de novo quando os dados chegam.
        _buildIncidentServiceOrchestrator();
        _onWindow('myio:data-ready', () => _buildIncidentServiceOrchestrator(), { once: true });

        // RFC-0199: Init GCDR Auth Context (non-blocking) — resolves user assignments/roles/policies
        // and exposes window.MyIOAuthContext for all widgets to check permissions via .can('action')
        const _authReady = _initAuthContext(gcdrCustomerId, gcdrTenantId, gcdrApiKey, gcdrApiBaseUrl);

        // RFC-0245: Customer 3D — decide se o MENU oferece o botão "3D" (cliente habilitado no GCDR
        // + usuário com permissão). Non-blocking; resolve via evento `myio:customer3d-ready`.
        _initCustomer3D(_authReady, gcdrCustomerId, gcdrTenantId, gcdrApiKey, gcdrApiBaseUrl);

        // RFC-0246: Automação — decide se o MENU oferece a aba "Automação" (cliente habilitado no GCDR
        // + usuário com permissão). Non-blocking; resolve via evento `myio:automation-ready`.
        _initAutomation(_authReady, gcdrCustomerId, gcdrTenantId, gcdrApiKey, gcdrApiBaseUrl, self.ctx.$container[0]);

        // RFC-0046: Goals (metas) vêm do GCDR. Popula window.MyIOUtils.goalsData para a
        // linha de meta do GoalsModal (MENU → Metas). Non-blocking.
        window.MyIOUtils.goalsData = window.MyIOUtils.goalsData || {
          energy: null,
          water: null,
          temperature: null,
        };
        if (gcdrCustomerId && gcdrApiKey) {
          _fetchGoalsFromGCDR(gcdrApiBaseUrl, gcdrCustomerId, gcdrApiKey, gcdrTenantId);

          // Filtro "Status Disp." (HEADER): índice de status dos devices do GCDR. Non-blocking.
          _fetchGcdrDeviceStatus().then((index) => {
            if (!index) return;
            _gcdrDeviceStatusIndex = index;
            window.dispatchEvent(new CustomEvent('myio:gcdr-device-status-loaded'));
          });
        }

        // Check if credentials are present
        if (!CLIENT_ID || !CLIENT_SECRET || !CUSTOMER_ING_ID) {
          LogHelper.warn(
            '[MAIN_VIEW] Missing credentials - CLIENT_ID, CLIENT_SECRET, or CUSTOMER_ING_ID not found'
          );
          LogHelper.warn(
            "[MAIN_VIEW] Orchestrator will be available but won't be able to fetch data without credentials"
          );

          // RFC-0054 FIX: Dispatch initial tab event even without credentials (with delay)
          // This enables HEADER controls, even though data fetch will fail
          LogHelper.log(
            `[MAIN_VIEW] Will dispatch initial tab event for default state: ${_initialTab} after 100ms delay...`
          );
          setTimeout(() => {
            LogHelper.log(
              `[MAIN_VIEW] Dispatching initial tab event for default state: ${_initialTab} (no credentials)`
            );
            window.dispatchEvent(
              new CustomEvent('myio:dashboard-state', {
                detail: { tab: _initialTabForDispatch() },
              })
            );
          }, 100);
        } else {
          // Set credentials in orchestrator (only if present)
          LogHelper.log('[MAIN_VIEW] 🔐 Calling MyIOOrchestrator.setCredentials...');
          LogHelper.log('[MAIN_VIEW] 🔐 Arguments:', {
            customerId: CUSTOMER_ING_ID,
            clientId: CLIENT_ID,
            clientSecret: CLIENT_SECRET.substring(0, 10) + '...',
          });

          MyIOOrchestrator.setCredentials(CUSTOMER_ING_ID, CLIENT_ID, CLIENT_SECRET);

          LogHelper.log('[MAIN_VIEW] 🔐 setCredentials completed, verifying...');
          // Verify credentials were set
          const currentCreds = MyIOOrchestrator.getCredentials?.();
          if (currentCreds) {
            LogHelper.log('[MAIN_VIEW] ✅ Credentials verified in orchestrator:', currentCreds);
          } else {
            LogHelper.warn('[MAIN_VIEW] ⚠️ Orchestrator does not have getCredentials method');
          }

          // Build auth and get token
          const myIOAuth = MyIO.buildMyioIngestionAuth({
            dataApiHost: getDataApiHost(),
            clientId: CLIENT_ID,
            clientSecret: CLIENT_SECRET,
          });

          // Get token and set it in token manager
          const ingestionToken = await myIOAuth.getToken();
          MyIOOrchestrator.tokenManager.setToken('ingestionToken', ingestionToken);

          LogHelper.log('[MAIN_VIEW] Auth initialized successfully with CLIENT_ID:', CLIENT_ID);

          // Dispatch initial tab event AFTER credentials AND with delay
          // Delay ensures HEADER has time to register its listener
          LogHelper.log(
            `[MAIN_VIEW] Will dispatch initial tab event for default state: ${_initialTab} after 100ms delay...`
          );
          setTimeout(() => {
            LogHelper.log(
              `[MAIN_VIEW] Dispatching initial tab event for default state: ${_initialTab} (after credentials + delay)`
            );
            window.dispatchEvent(
              new CustomEvent('myio:dashboard-state', {
                detail: { tab: _initialTabForDispatch() },
              })
            );
          }, 100);
        }
      } catch (err) {
        LogHelper.error('[MAIN_VIEW] Auth initialization failed:', err);

        // RFC-0054 FIX: Dispatch initial tab event even on error (with delay)
        // This enables HEADER controls, even though data fetch will fail
        LogHelper.log(
          `[MAIN_VIEW] Will dispatch initial tab event for default state: ${_initialTab} after 100ms delay...`
        );
        setTimeout(() => {
          LogHelper.log(
            `[MAIN_VIEW] Dispatching initial tab event for default state: ${_initialTab} (after error)`
          );
          window.dispatchEvent(
            new CustomEvent('myio:dashboard-state', {
              detail: { tab: _initialTabForDispatch() },
            })
          );
        }, 100);
      }
    } else {
      LogHelper.warn('[MAIN_VIEW] MyIOLibrary not available');

      // RFC-0054 FIX: Dispatch initial tab event even without MyIOLibrary (with delay)
      // This enables HEADER controls, even though data fetch will fail
      LogHelper.log(
        `[MAIN_VIEW] Will dispatch initial tab event for default state: ${_initialTab} after 100ms delay...`
      );
      setTimeout(() => {
        LogHelper.log(
          `[MAIN_VIEW] Dispatching initial tab event for default state: ${_initialTab} (no MyIOLibrary)`
        );
        window.dispatchEvent(
          new CustomEvent('myio:dashboard-state', {
            detail: { tab: _initialTabForDispatch() },
          })
        );
      }, 100);
    }

    // NOTE: Temperature limits (minTemperature, maxTemperature) are extracted in onDataUpdated
    // because onInit runs before the customer datasource data is available
  };

  self.onResize = function () {
    applySizing();
  };

  // RFC-0106: Extract temperature limits when data arrives from customer datasource
  // This must be in onDataUpdated because onInit runs before data is available
  self.onDataUpdated = function () {
    const ctxDataRows = Array.isArray(self.ctx?.data) ? self.ctx.data : [];

    // RFC-0111: Limit calls to handle captured attributes
    if (_onDataUpdatedCallCount >= RETRY_CONFIG.maxRetries) {
      return;
    }
    _onDataUpdatedCallCount++;

    for (const row of ctxDataRows) {
      // Look for customer datasource (aliasName = 'customer')
      const aliasName = (row?.datasource?.aliasName || row?.datasource?.name || '').toLowerCase();
      if (aliasName !== 'customer') {
        continue;
      }

      const keyName = (row?.dataKey?.name || '').toLowerCase();
      const rawValue = row?.data?.[0]?.[1];

      if (keyName === 'mintemperature' && rawValue !== undefined && rawValue !== null) {
        const val = Number(rawValue);
        if (!isNaN(val) && window.MyIOUtils.temperatureLimits.minTemperature !== val) {
          window.MyIOUtils.temperatureLimits.minTemperature = val;
          LogHelper.log(`[MAIN_VIEW] Exposed global minTemperature from customer: ${val}`);
        }
      }

      if (keyName === 'maxtemperature' && rawValue !== undefined && rawValue !== null) {
        const val = Number(rawValue);
        if (!isNaN(val) && window.MyIOUtils.temperatureLimits.maxTemperature !== val) {
          window.MyIOUtils.temperatureLimits.maxTemperature = val;
          LogHelper.log(`[MAIN_VIEW] Exposed global maxTemperature from customer: ${val}`);
        }
      }

      if (keyName === 'temperatureclampmin' && rawValue !== undefined && rawValue !== null) {
        const val = Number(rawValue);
        if (!isNaN(val)) {
          if (!window.MyIOUtils.temperatureClampRange) window.MyIOUtils.temperatureClampRange = {};
          window.MyIOUtils.temperatureClampRange.min = val;
          LogHelper.log(`[MAIN_VIEW] Exposed temperatureClampMin from customer: ${val}`);
        }
      }

      if (keyName === 'temperatureclampmax' && rawValue !== undefined && rawValue !== null) {
        const val = Number(rawValue);
        if (!isNaN(val)) {
          if (!window.MyIOUtils.temperatureClampRange) window.MyIOUtils.temperatureClampRange = {};
          window.MyIOUtils.temperatureClampRange.max = val;
          LogHelper.log(`[MAIN_VIEW] Exposed temperatureClampMax from customer: ${val}`);
        }
      }

      // RFC-0198: tickets_enabled / tickets_only_to_myio — customer SERVER_SCOPE
      // attributes that gate the FreshDesk feature.
      // Add both as dataKeys in the customer entity datasource.
      if (keyName === 'tickets_enabled' && rawValue !== undefined && rawValue !== null) {
        const enabled = rawValue === true || rawValue === 'true' || rawValue === 1 || rawValue === '1';
        window.MyIOUtils._ticketsRawEnabled = enabled;
        LogHelper.log(`[MAIN_VIEW] tickets_enabled raw from customer: ${enabled}`);
        _applyTicketsGate();
      }
      if (keyName === 'tickets_only_to_myio' && rawValue !== undefined && rawValue !== null) {
        const onlyMyio = rawValue === true || rawValue === 'true' || rawValue === 1 || rawValue === '1';
        if (window.MyIOUtils.ticketsOnlyToMyio !== onlyMyio) {
          window.MyIOUtils.ticketsOnlyToMyio = onlyMyio;
          LogHelper.log(`[MAIN_VIEW] tickets_only_to_myio from customer: ${onlyMyio}`);
        }
        _applyTicketsGate();
      }

      // RFC-0106: Extract mapInstantaneousPower from customer datasource
      // This is used for deviceStatus calculation with power ranges
      if (keyName === 'mapinstantaneouspower' && rawValue !== undefined && rawValue !== null) {
        try {
          const parsed = typeof rawValue === 'string' ? JSON.parse(rawValue) : rawValue;
          if (parsed && window.MyIOUtils.mapInstantaneousPower !== parsed) {
            window.MyIOUtils.mapInstantaneousPower = parsed;
            LogHelper.log(`[MAIN_VIEW] Exposed global mapInstantaneousPower from customer`);
          }
        } catch (err) {
          LogHelper.warn(`[MAIN_VIEW] Failed to parse mapInstantaneousPower: ${err.message}`);
        }
      }
    }

    // RFC-0179: Build enrichment maps for ALARM widget device name resolution.
    if (window.MyIOOrchestrator) {
      // Map 1: gcdrDeviceId (UUID) → human-readable label
      // Also indexed by short code "gcdr:<first8>" for old alarm format.
      const gcdrMap =
        window.MyIOOrchestrator.gcdrDeviceNameMap instanceof Map
          ? window.MyIOOrchestrator.gcdrDeviceNameMap
          : new Map();

      // Map 2: TB entityName ("3F SCMOXUARAAC_EL7_L2") → entityLabel ("Elevador 7 L2")
      // Built from ALL datasource rows — no specific datakey needed.
      const nameMap =
        window.MyIOOrchestrator.entityNameToLabelMap instanceof Map
          ? window.MyIOOrchestrator.entityNameToLabelMap
          : new Map();

      let gcdrChanged = false;
      let nameChanged = false;

      for (const row of ctxDataRows) {
        const entityName = row?.datasource?.entityName || '';
        const entityLabel = row?.datasource?.entityLabel || '';
        // Prefer entityLabel (human-readable) over entityName (raw TB name)
        const label = entityLabel || entityName;

        // Map 2: entityName → label (for any row that has both values different)
        if (entityName && label && entityName !== label && !nameMap.has(entityName)) {
          nameMap.set(entityName, label);
          nameChanged = true;
        }

        // Map 1: gcdrDeviceId rows only
        const keyName = (row?.dataKey?.name || '').toLowerCase();
        if (keyName !== 'gcdrdeviceid') continue;
        const gcdrId = row?.data?.[0]?.[1];
        if (!gcdrId || !label) continue;
        const gcdrKey = String(gcdrId);
        if (!gcdrMap.has(gcdrKey)) {
          gcdrMap.set(gcdrKey, label);
          // Also index by short code "gcdr:<first8>" for old-format alarm sources
          const shortCode = 'gcdr:' + gcdrKey.substring(0, 8);
          if (!gcdrMap.has(shortCode)) gcdrMap.set(shortCode, label);
          gcdrChanged = true;
        }
      }

      if (gcdrChanged) {
        window.MyIOOrchestrator.gcdrDeviceNameMap = gcdrMap;
        LogHelper.log(`[MAIN_VIEW] gcdrDeviceNameMap updated: ${gcdrMap.size} entries`);
        // O conjunto de devices orquestrados mudou: o widget ALARM refiltra a lista.
        window.dispatchEvent(
          new CustomEvent('myio:orchestrated-devices-updated', { detail: { count: gcdrMap.size } })
        );
      }
      if (nameChanged) {
        window.MyIOOrchestrator.entityNameToLabelMap = nameMap;
        LogHelper.log(`[MAIN_VIEW] entityNameToLabelMap updated: ${nameMap.size} entries`);
      }
    }
  };

  self.onDestroy = function () {
    // Desliga o que esta avaliação registrou em window (listeners/intervals/observer) e descarta
    // emissões de requisições ainda em voo — senão ela segue regravando window.STATE.
    _mainViewLifetime.abort();
    window.__myioMainViewLive = Math.max(0, (window.__myioMainViewLive || 1) - 1);

    // Para o keep-alive do token TB (é recriado no próximo load do MAIN_VIEW)
    if (window.__myioTbTokenKeepAlive) {
      clearInterval(window.__myioTbTokenKeepAlive);
      window.__myioTbTokenKeepAlive = null;
    }
    // ED-1354: para o polling das bombas/solenoide dos poços
    clearInterval(_wellEquipment.timer);
    _wellEquipment.timer = null;
    // RFC-0243: listeners do Settings ao vivo + janelas pendentes; respostas tardias descartadas
    _settingsLiveDispose();

    // Destroy orchestrator
    if (window.MyIOOrchestrator) {
      window.MyIOOrchestrator.destroy();
    }
  };
})();

// ========== ORCHESTRATOR IMPLEMENTATION ==========

/**
 * Global shared state for widget coordination
 * Prevents race conditions and ensures first widget priority
 */
if (!window.MyIOOrchestratorState) {
  window.MyIOOrchestratorState = {
    // Widget registration and priority
    widgetPriority: [],
    widgetRegistry: new Map(), // widgetId -> {domain, registeredAt}

    // Loading state per domain
    loading: {},

    // Pending listeners for late-joining widgets
    pendingListeners: {},

    // Last emission timestamp per domain (deduplication)
    lastEmission: {},

    // Lock to prevent concurrent requests
    locks: {},
  };

  LogHelper.log('[Orchestrator] 🌍 Global state initialized:', window.MyIOOrchestratorState);
}

const OrchestratorState = window.MyIOOrchestratorState;

// ============================================================================
// RFC-0106: Global STATE for pre-computed data by domain and group
// ============================================================================
/**
 * window.STATE structure:
 * {
 *   energy: {
 *     lojas: { items: [], total: 0, count: 0 },
 *     entrada: { items: [], total: 0, count: 0 },
 *     areacomum: { items: [], total: 0, count: 0 },
 *     summary: { total: 0, byGroup: {...}, percentages: {...}, periodKey: '' }
 *   },
 *   water: { ... },
 *   temperature: { ... }
 * }
 */
if (!window.STATE) {
  window.STATE = {
    energy: null,
    water: null,
    temperature: null,
    _lastUpdate: {},
    _customerTB_ID: null, // Track current shopping to detect navigation

    // Helper: Get items for a specific domain and group
    // Usage: window.STATE.get('energy', 'lojas') => { items: [...], total: 0, count: 0 }
    get(domain, group) {
      const domainData = this[domain];
      if (!domainData) return null;
      if (group === 'summary') return domainData.summary;
      return domainData[group] || null;
    },

    // Helper: Get items array directly
    // Usage: window.STATE.getItems('energy', 'lojas') => [...]
    getItems(domain, group) {
      const data = this.get(domain, group);
      return data?.items || [];
    },

    // Helper: Get summary for a domain
    // Usage: window.STATE.getSummary('energy') => { total, byGroup, percentages, formatted }
    getSummary(domain) {
      return this[domain]?.summary || null;
    },

    // Helper: Check if data is ready for a domain
    // Usage: window.STATE.isReady('energy') => true/false
    isReady(domain) {
      return this[domain] !== null && this._lastUpdate[domain] !== undefined;
    },

    /**
     * Triple-check: Validate that data belongs to current shopping
     * If customerTB_ID changed, clear all cached data
     * @param {string} customerTB_ID - Current shopping ID
     * @returns {boolean} true if data was cleared due to shopping change
     */
    validateCustomer(customerTB_ID) {
      if (!customerTB_ID) return false;

      if (this._customerTB_ID && this._customerTB_ID !== customerTB_ID) {
        // Shopping changed! Clear ALL cached data aggressively
        console.warn(
          `[STATE] 🔄 Shopping changed from ${this._customerTB_ID} to ${customerTB_ID} - CLEARING ALL CACHES`
        );

        // RFC-0130: Update global customerTB_ID immediately
        window.__myioCustomerTB_ID = customerTB_ID;

        // Clear window.STATE
        this.energy = null;
        this.water = null;
        this.temperature = null;
        this._lastUpdate = {};

        // HARD: Clear window.MyIOOrchestratorData completely
        if (window.MyIOOrchestratorData) {
          console.warn('[STATE] 🧹 Clearing window.MyIOOrchestratorData');
          delete window.MyIOOrchestratorData.energy;
          delete window.MyIOOrchestratorData.water;
          delete window.MyIOOrchestratorData.temperature;
        }

        // HARD: Clear CONTRACT_STATE
        if (window.CONTRACT_STATE) {
          console.warn('[STATE] 🧹 Resetting window.CONTRACT_STATE');
          window.CONTRACT_STATE.isLoaded = false;
          window.CONTRACT_STATE.isValid = false;
          window.CONTRACT_STATE.energy = { total: 0, entries: 0, commonArea: 0, stores: 0 };
          window.CONTRACT_STATE.water = { total: 0, entries: 0, commonArea: 0, stores: 0 };
          window.CONTRACT_STATE.temperature = { total: 0, internal: 0, stores: 0 };
        }

        // HARD: Dispatch clear event for all widgets
        ['energy', 'water', 'temperature'].forEach((domain) => {
          window.dispatchEvent(
            new CustomEvent('myio:telemetry:clear', {
              detail: {
                domain,
                reason: 'customer_changed',
                fromCustomer: this._customerTB_ID,
                toCustomer: customerTB_ID,
              },
            })
          );
        });

        this._customerTB_ID = customerTB_ID;
        return true; // Data was cleared
      }

      // First time or same shopping
      this._customerTB_ID = customerTB_ID;
      return false;
    },

    /**
     * Force clear all data (for manual refresh)
     */
    clearAll() {
      console.log('[STATE] 🧹 Clearing all cached data');
      this.energy = null;
      this.water = null;
      this.temperature = null;
      this._lastUpdate = {};

      // HARD: Also clear MyIOOrchestratorData
      if (window.MyIOOrchestratorData) {
        delete window.MyIOOrchestratorData.energy;
        delete window.MyIOOrchestratorData.water;
        delete window.MyIOOrchestratorData.temperature;
      }
      // Keep _customerTB_ID to avoid unnecessary reloads
    },
  };
  LogHelper.log('[Orchestrator] 🗄️ window.STATE initialized with helpers');
}

/**
 * RFC-0107: Global contract state
 * Stores device counts from SERVER_SCOPE attributes for HEADER widget access
 *
 * This state is populated during dashboard initialization when contract
 * attributes are fetched from the ThingsBoard SERVER_SCOPE API.
 *
 * The HEADER widget listens for 'myio:contract:loaded' event to display
 * the contract status icon with tooltip.
 */
if (!window.CONTRACT_STATE) {
  window.CONTRACT_STATE = {
    isLoaded: false,
    isValid: false,
    timestamp: null,
    energy: {
      total: 0,
      entries: 0, // qtDevices3f-Entries
      commonArea: 0, // qtDevices3f-CommonArea
      stores: 0, // qtDevices3f-Stores
    },
    water: {
      total: 0,
      entries: 0, // qtDevicesHidr-Entries
      commonArea: 0, // qtDevicesHidr-CommonArea
      stores: 0, // qtDevicesHidr-Stores
    },
    temperature: {
      total: 0,
      internal: 0, // qtDevicesTemp-Internal (climate-controlled)
      stores: 0, // qtDevicesTemp-Stores (non-climate-controlled)
    },
  };
  LogHelper.log('[RFC-0107] 📋 window.CONTRACT_STATE initialized');
}

/**
 * RFC-0107: Device count attribute keys from SERVER_SCOPE
 * These attributes are set by the backend during customer provisioning
 */
const DEVICE_COUNT_KEYS = {
  energy: {
    total: 'qtDevices3f',
    entries: 'qtDevices3f-Entries',
    commonArea: 'qtDevices3f-CommonArea',
    stores: 'qtDevices3f-Stores',
  },
  water: {
    total: 'qtDevicesHidr',
    entries: 'qtDevicesHidr-Entries',
    commonArea: 'qtDevicesHidr-CommonArea',
    stores: 'qtDevicesHidr-Stores',
  },
  temperature: {
    total: 'qtDevicesTemp',
    internal: 'qtDevicesTemp-Internal',
    stores: 'qtDevicesTemp-Stores',
  },
};

/**
 * RFC-0107: Parses SERVER_SCOPE attributes into device count structure
 * @param {Array} attributes - Raw attributes from ThingsBoard API
 * @returns {Object} Parsed device counts by domain and group
 */
function parseDeviceCountAttributes(attributes) {
  const getAttrValue = (key) => {
    const attr = attributes.find((a) => a.key === key);
    if (!attr) return 0;
    const value = typeof attr.value === 'string' ? parseInt(attr.value, 10) : attr.value;
    return isNaN(value) ? 0 : value;
  };

  return {
    energy: {
      total: getAttrValue(DEVICE_COUNT_KEYS.energy.total),
      entries: getAttrValue(DEVICE_COUNT_KEYS.energy.entries),
      commonArea: getAttrValue(DEVICE_COUNT_KEYS.energy.commonArea),
      stores: getAttrValue(DEVICE_COUNT_KEYS.energy.stores),
    },
    water: {
      total: getAttrValue(DEVICE_COUNT_KEYS.water.total),
      entries: getAttrValue(DEVICE_COUNT_KEYS.water.entries),
      commonArea: getAttrValue(DEVICE_COUNT_KEYS.water.commonArea),
      stores: getAttrValue(DEVICE_COUNT_KEYS.water.stores),
    },
    temperature: {
      total: getAttrValue(DEVICE_COUNT_KEYS.temperature.total),
      internal: getAttrValue(DEVICE_COUNT_KEYS.temperature.internal),
      stores: getAttrValue(DEVICE_COUNT_KEYS.temperature.stores),
    },
  };
}

/**
 * RFC-0107: Fetches device count attributes from SERVER_SCOPE
 * Reference pattern: MYIO-SIM/v5.2.0/MAIN/controller.js - fetchInstantaneousPowerLimits()
 *
 * @param {string} entityId - The customer entity ID (customerTB_ID)
 * @param {string} entityType - Entity type (default: 'CUSTOMER')
 * @returns {Promise<Object|null>} Device counts object or null on error
 */
// ── RFC-0192: New-alarm notification toast ────────────────────────────────
// ── RFC-0193: Closed-alarm notification toast ─────────────────────────────
// Tracks alarm IDs seen in the last ASO build so we can diff and surface only
// truly new alarms on subsequent refreshes (first load never notifies).
// _lastKnownAlarmMap also stores the full alarm objects so closed-alarm details
// (title, deviceName) can be shown in the closure toast.
let _lastKnownAlarmIds = null; // null = first load not yet done
let _lastKnownAlarmMap = null; // Map<id, alarm>
let _alarmNotificationTimer = null;
let _alarmClosedNotifTimer = null;
let _alarmDayMap = new Map(); // id → alarm (all states, today only — RFC-0193)

/**
 * Show a floating notification toast when new alarms are detected.
 * Managed entirely by MAIN_VIEW — no widget dependency.
 *
 * @param {Array} newAlarms - Array of new GCDRAlarm objects
 */
function _showNewAlarmNotification(newAlarms) {
  if (!newAlarms || newAlarms.length === 0) return;
  // RFC-0193: Respect notification toggle (default: enabled)
  if (window.MyIOOrchestrator?.alarmNotificationsEnabled === false) return;

  // Dismiss any existing notification
  const existing = document.getElementById('myio-alarm-notification');
  if (existing) existing.remove();
  if (_alarmNotificationTimer) {
    clearTimeout(_alarmNotificationTimer);
    _alarmNotificationTimer = null;
  }

  // Determine severity accent color (highest priority among new alarms)
  const SEVERITY_ORDER = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  const SEVERITY_COLORS = { CRITICAL: '#dc2626', HIGH: '#f59e0b', MEDIUM: '#3b82f6', LOW: '#6b7280' };
  const topAlarm = [...newAlarms].sort(
    (a, b) => (SEVERITY_ORDER[a.severity] ?? 99) - (SEVERITY_ORDER[b.severity] ?? 99)
  )[0];
  const accentColor = SEVERITY_COLORS[topAlarm?.severity] || '#f59e0b';

  const count = newAlarms.length;
  const label = count === 1 ? 'novo alarme detectado' : `novos alarmes detectados`;
  const firstTitle = topAlarm?.title || topAlarm?.alarmType || 'Alarme';
  const deviceName = topAlarm?.deviceName || '';

  const el = document.createElement('div');
  el.id = 'myio-alarm-notification';
  el.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    z-index: 999999;
    min-width: 365px;
    max-width: 468px;
    background: #1e293b;
    border-radius: 13px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.45);
    border-left: 5px solid ${accentColor};
    font-family: 'Nunito', system-ui, sans-serif;
    overflow: hidden;
    animation: myio-notif-in 0.28s cubic-bezier(0.34,1.56,0.64,1) both;
  `;

  el.innerHTML = `
    <style>
      @keyframes myio-notif-in {
        from { opacity: 0; transform: translateX(60px) scale(0.95); }
        to   { opacity: 1; transform: translateX(0)   scale(1);    }
      }
      @keyframes myio-notif-out {
        to { opacity: 0; transform: translateX(60px) scale(0.95); }
      }
      @keyframes myio-notif-bar {
        from { width: 100%; }
        to   { width: 0%;   }
      }
      #myio-alarm-notification .notif-body {
        display: flex; align-items: flex-start; gap: 13px; padding: 18px 18px 13px;
      }
      #myio-alarm-notification .notif-icon {
        font-size: 26px; flex-shrink: 0; line-height: 1.2;
      }
      #myio-alarm-notification .notif-content { flex: 1; min-width: 0; }
      #myio-alarm-notification .notif-device {
        font-size: 16px; font-weight: 700; color: #f1f5f9;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        margin-bottom: 3px;
      }
      #myio-alarm-notification .notif-count {
        font-size: 14px; font-weight: 700; color: ${accentColor}; margin-bottom: 2px;
      }
      #myio-alarm-notification .notif-title {
        font-size: 12px; font-weight: 500; color: #94a3b8;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      #myio-alarm-notification .notif-close {
        background: none; border: none; color: #64748b; font-size: 21px;
        cursor: pointer; padding: 0 2px; line-height: 1; flex-shrink: 0;
        align-self: flex-start; transition: color 0.15s;
      }
      #myio-alarm-notification .notif-close:hover { color: #f1f5f9; }
      #myio-alarm-notification .notif-progress {
        height: 4px; background: ${accentColor}; opacity: 0.7;
        animation: myio-notif-bar 6s linear forwards;
      }
    </style>
    <div class="notif-body">
      <div class="notif-icon">🔔</div>
      <div class="notif-content">
        ${deviceName ? `<div class="notif-device">${deviceName}</div>` : ''}
        <div class="notif-count">${count} ${label}</div>
        <div class="notif-title">${firstTitle}</div>
      </div>
      <button class="notif-close" title="Fechar">✕</button>
    </div>
    <div class="notif-progress"></div>
  `;

  const dismiss = () => {
    el.style.animation = 'myio-notif-out 0.2s ease forwards';
    setTimeout(() => el.remove(), 200);
    if (_alarmNotificationTimer) {
      clearTimeout(_alarmNotificationTimer);
      _alarmNotificationTimer = null;
    }
  };

  el.querySelector('.notif-close').addEventListener('click', dismiss);
  document.body.appendChild(el);
  _alarmNotificationTimer = setTimeout(dismiss, 6000);
}
// ── RFC-0193: Closed-alarm notification toast ─────────────────────────────

/**
 * Show a floating notification toast when alarms disappear from the active queue
 * (i.e., they were resolved/closed since the last refresh cycle).
 *
 * @param {Array} closedAlarms - Array of GCDRAlarm objects no longer in the active list
 */
function _showClosedAlarmNotification(closedAlarms) {
  if (!closedAlarms || closedAlarms.length === 0) return;
  // RFC-0193: Respect notification toggle (default: enabled)
  if (window.MyIOOrchestrator?.alarmNotificationsEnabled === false) return;

  // Dismiss any existing closed-alarm notification
  const existing = document.getElementById('myio-alarm-closed-notification');
  if (existing) existing.remove();
  if (_alarmClosedNotifTimer) {
    clearTimeout(_alarmClosedNotifTimer);
    _alarmClosedNotifTimer = null;
  }

  // If a new-alarm toast is already visible, stack below it
  const newAlarmEl = document.getElementById('myio-alarm-notification');
  const topOffset = newAlarmEl ? newAlarmEl.offsetHeight + 28 : 20;

  const GREEN = '#10b981';
  const count = closedAlarms.length;
  const label = count === 1 ? 'alarme encerrado' : 'alarmes encerrados';
  // Use the first closed alarm for the detail line
  const topAlarm = closedAlarms[0];
  const firstTitle = topAlarm?.title || topAlarm?.alarmType || 'Alarme';
  const deviceName = topAlarm?.deviceName || '';

  const el = document.createElement('div');
  el.id = 'myio-alarm-closed-notification';
  el.style.cssText = `
    position: fixed;
    top: ${topOffset}px;
    right: 20px;
    z-index: 999999;
    min-width: 365px;
    max-width: 468px;
    background: #1e293b;
    border-radius: 13px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.45);
    border-left: 5px solid ${GREEN};
    font-family: 'Nunito', system-ui, sans-serif;
    overflow: hidden;
    animation: myio-notif-in 0.28s cubic-bezier(0.34,1.56,0.64,1) both;
  `;

  el.innerHTML = `
    <style>
      #myio-alarm-closed-notification .notif-body {
        display: flex; align-items: flex-start; gap: 13px; padding: 18px 18px 13px;
      }
      #myio-alarm-closed-notification .notif-icon {
        font-size: 26px; flex-shrink: 0; line-height: 1.2;
      }
      #myio-alarm-closed-notification .notif-content { flex: 1; min-width: 0; }
      #myio-alarm-closed-notification .notif-device {
        font-size: 16px; font-weight: 700; color: #f1f5f9;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        margin-bottom: 3px;
      }
      #myio-alarm-closed-notification .notif-count {
        font-size: 14px; font-weight: 700; color: ${GREEN}; margin-bottom: 2px;
      }
      #myio-alarm-closed-notification .notif-title {
        font-size: 12px; font-weight: 500; color: #94a3b8;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      #myio-alarm-closed-notification .notif-close {
        background: none; border: none; color: #64748b; font-size: 21px;
        cursor: pointer; padding: 0 2px; line-height: 1; flex-shrink: 0;
        align-self: flex-start; transition: color 0.15s;
      }
      #myio-alarm-closed-notification .notif-close:hover { color: #f1f5f9; }
      #myio-alarm-closed-notification .notif-progress {
        height: 4px; background: ${GREEN}; opacity: 0.7;
        animation: myio-notif-bar 5s linear forwards;
      }
    </style>
    <div class="notif-body">
      <div class="notif-icon">✅</div>
      <div class="notif-content">
        ${deviceName ? `<div class="notif-device">${deviceName}</div>` : ''}
        <div class="notif-count">${count} ${label}</div>
        <div class="notif-title">${firstTitle}</div>
      </div>
      <button class="notif-close" title="Fechar">✕</button>
    </div>
    <div class="notif-progress"></div>
  `;

  const dismiss = () => {
    el.style.animation = 'myio-notif-out 0.2s ease forwards';
    setTimeout(() => el.remove(), 200);
    if (_alarmClosedNotifTimer) {
      clearTimeout(_alarmClosedNotifTimer);
      _alarmClosedNotifTimer = null;
    }
  };

  el.querySelector('.notif-close').addEventListener('click', dismiss);
  document.body.appendChild(el);
  _alarmClosedNotifTimer = setTimeout(dismiss, 5000);
}
// ── RFC-0193: Alarm Day Map ────────────────────────────────────────────────

/**
 * Rebuild window.MyIOOrchestrator.alarmDayMap from today's alarm list.
 * Exposes .listAll(), .listByStatus(status|string[]), .add(alarm), .remove(id), .count()
 */
function _buildAlarmDayMap(alarms) {
  _alarmDayMap = new Map((alarms || []).filter((a) => a.id).map((a) => [a.id, a]));
  if (!window.MyIOOrchestrator) return;
  window.MyIOOrchestrator.alarmDayMap = {
    listAll: () => [..._alarmDayMap.values()],
    listByStatus: (status) => {
      if (!status) return [..._alarmDayMap.values()];
      const states = Array.isArray(status) ? status : [status];
      return [..._alarmDayMap.values()].filter((a) => states.includes(a.state));
    },
    add: (alarm) => {
      if (alarm?.id) _alarmDayMap.set(alarm.id, alarm);
    },
    remove: (id) => {
      _alarmDayMap.delete(id);
    },
    count: () => _alarmDayMap.size,
  };
}

/**
 * Fetch all of today's alarms (no state filter) and populate alarmDayMap.
 */
async function _fetchAlarmDayMap() {
  const orch = window.MyIOOrchestrator;
  const gcdrCustomerId = orch?.gcdrCustomerId;
  const gcdrApiKey = orch?.gcdrApiKey;
  const gcdrTenantId = orch?.gcdrTenantId || '';
  const alarmsBaseUrl = orch?.alarmsApiBaseUrl || 'https://alarms-api.a.myio-bas.com';
  if (!gcdrCustomerId || !gcdrApiKey) {
    LogHelper.warn('[MAIN_VIEW] _fetchAlarmDayMap: missing gcdrCustomerId or gcdrApiKey');
    return;
  }
  // Limpa imediatamente antes do fetch — badge vai a 0 enquanto os dados do novo customer chegam
  _buildAlarmDayMap([]);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const from = encodeURIComponent(todayStart.toISOString());
  const to = encodeURIComponent(now.toISOString());
  const _internalRule = window.MyIOOrchestrator?.isInternalSupportRule === true;
  const baseUrl = `${alarmsBaseUrl}/alarms?customerId=${encodeURIComponent(gcdrCustomerId)}&from=${from}&to=${to}&limit=100&isInternalSupportRule=${_internalRule}`;
  const headers = { 'X-API-Key': gcdrApiKey, 'X-Tenant-ID': gcdrTenantId, Accept: 'application/json' };
  try {
    let allAlarms = [];
    let page = 1;
    let totalPages = 1;
    do {
      const resp = await fetch(`${baseUrl}&page=${page}`, { headers });
      if (!resp.ok) {
        LogHelper.warn('[MAIN_VIEW] _fetchAlarmDayMap failed:', resp.status);
        break;
      }
      const json = await resp.json();
      const pageAlarms = Array.isArray(json.data)
        ? json.data
        : Array.isArray(json.items)
          ? json.items
          : Array.isArray(json.data?.items)
            ? json.data.items
            : [];
      allAlarms = allAlarms.concat(pageAlarms);
      if (page === 1) {
        totalPages = json.pagination?.totalPages ?? 1;
      }
      page++;
    } while (page <= totalPages);
    _buildAlarmDayMap(allAlarms);
    LogHelper.log(
      '[MAIN_VIEW] alarmDayMap populated:',
      allAlarms.length,
      'alarms for today (pages:',
      totalPages,
      ')'
    );
  } catch (err) {
    LogHelper.warn('[MAIN_VIEW] _fetchAlarmDayMap error:', err);
  }
}
// ─────────────────────────────────────────────────────────────────────────────

// RFC-0180: Pre-fetch all customer alarms so AlarmsTab can filter without a per-device call.
// Runs non-blocking — result stored in window.MyIOOrchestrator.customerAlarms.
async function _prefetchCustomerAlarms(gcdrCustomerId, gcdrTenantId, alarmsBaseUrl) {
  try {
    const gcdrApiKey = window.MyIOOrchestrator?.gcdrApiKey || '';
    const _internalRule = window.MyIOOrchestrator?.isInternalSupportRule === true;
    const url = `${alarmsBaseUrl}/alarms?state=OPEN,ACK,ESCALATED,SNOOZED&customerId=${encodeURIComponent(gcdrCustomerId)}&limit=100&isInternalSupportRule=${_internalRule}`;
    const response = await fetch(url, {
      headers: {
        'X-API-Key': gcdrApiKey,
        'X-Tenant-ID': gcdrTenantId || '',
        Accept: 'application/json',
      },
    });
    if (!response.ok) {
      LogHelper.warn('[MAIN_VIEW] _prefetchCustomerAlarms failed:', response.status);
      return;
    }
    const json = await response.json();
    const alarms = Array.isArray(json.data) ? json.data : (json.items ?? json.data?.items ?? []);
    if (window.MyIOOrchestrator) window.MyIOOrchestrator.customerAlarms = alarms;
    LogHelper.log('[MAIN_VIEW] RFC-0180: customerAlarms pre-fetched:', alarms.length, 'alarms');
    _buildAlarmServiceOrchestrator(alarms);
  } catch (err) {
    LogHelper.warn('[MAIN_VIEW] _prefetchCustomerAlarms error:', err);
  }
}

// Alarmes só de devices orquestrados por esta MAIN (os do datasource, indexados no
// gcdrDeviceNameMap pelo gcdrDeviceId). O GCDR devolve alarmes de TODOS os devices do
// customer — inclusive os que não estão neste dashboard.
// - alarme sem deviceId nem source opaco (UUID / gcdr:xxxxxxxx) não é de device → mantém;
// - mapa vazio (datasource ainda não carregou) → não filtra, evita lista vazia no load;
//   quando o mapa é preenchido a MAIN dispara myio:orchestrated-devices-updated.
function _filterAlarmsToOrchestratedDevices(alarms) {
  const list = Array.isArray(alarms) ? alarms : [];
  const gcdrMap = window.MyIOOrchestrator?.gcdrDeviceNameMap;
  if (!(gcdrMap instanceof Map) || gcdrMap.size === 0) return list;
  const OPAQUE_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|gcdr:[0-9a-f]{8})$/i;
  return list.filter((a) => {
    const id = a?.deviceId || (OPAQUE_RE.test(a?.source || '') ? a.source : '');
    return !id || gcdrMap.has(String(id));
  });
}

// RFC-0183: Build window.AlarmServiceOrchestrator — device-keyed alarm maps.
function _buildAlarmServiceOrchestrator(alarms) {
  // Normalize: set source = deviceId (GCDR UUID) so _updatePanelFromASO can resolve
  // the display name via gcdrDeviceNameMap.get(source). The API returns deviceId but not
  // a "source" field, so without this step source is undefined and the enrichment falls
  // through to the stateMap gateway-key fallback (which returns a wrong device name).
  const normalizedAlarms = (alarms || []).map((a) => ({
    ...a,
    source: a.source || a.deviceId || '',
  }));

  // Map: gcdrDeviceId → GCDRAlarm[]
  const deviceAlarmMap = new Map();
  for (const alarm of normalizedAlarms) {
    const did = alarm.deviceId;
    if (!did) continue;
    if (!deviceAlarmMap.has(did)) deviceAlarmMap.set(did, []);
    deviceAlarmMap.get(did).push(alarm);
  }

  // Map: gcdrDeviceId → Set<alarmType>
  const deviceAlarmTypes = new Map();
  deviceAlarmMap.forEach((devAlarms, did) => {
    deviceAlarmTypes.set(did, new Set(devAlarms.map((a) => a.alarmType || a.title || 'unknown')));
  });

  window.AlarmServiceOrchestrator = {
    /** Array of all raw customer alarms (source normalized to deviceId) */
    alarms: normalizedAlarms,

    /** Map<gcdrDeviceId, GCDRAlarm[]> */
    deviceAlarmMap,

    /** Map<gcdrDeviceId, Set<alarmType>> */
    deviceAlarmTypes,

    /** Returns alarm count for a device */
    getAlarmCountForDevice(gcdrDeviceId) {
      return deviceAlarmMap.get(gcdrDeviceId)?.length ?? 0;
    },

    /** Returns alarm array for a device */
    getAlarmsForDevice(gcdrDeviceId) {
      return deviceAlarmMap.get(gcdrDeviceId) ?? [];
    },

    /** Returns Set of alarm types for a device */
    getAlarmTypesForDevice(gcdrDeviceId) {
      return deviceAlarmTypes.get(gcdrDeviceId) ?? new Set();
    },

    /** Re-fetches from server and rebuilds maps */
    async refresh() {
      const orch = window.MyIOOrchestrator;
      const gcdrCustomerId = orch?.gcdrCustomerId || '';
      const gcdrTenantId = orch?.gcdrTenantId || '';
      const alarmsBaseUrl = orch?.alarmsApiBaseUrl || '';
      await _prefetchCustomerAlarms(gcdrCustomerId, gcdrTenantId, alarmsBaseUrl);
    },
  };

  LogHelper.log(
    '[AlarmServiceOrchestrator] Built —',
    deviceAlarmMap.size,
    'devices with alarms,',
    normalizedAlarms.length,
    'total alarms'
  );

  // ─────────────────────────────────────────────────────────────────────────
  // RFC-0203 M7 — Annotation-clicked handler: open SettingsModal on
  // Annotations tab. Listens at MAIN_VIEW because we have access to the
  // device metadata + the openDashboardPopupSettings helper.
  // ─────────────────────────────────────────────────────────────────────────
  if (!window.__myioAnnotationClickedBound) {
    window.__myioAnnotationClickedBound = true;
    _onWindow('myio:annotation-clicked', async (ev) => {
      try {
        const detail = ev?.detail || {};
        const deviceId = detail.deviceId;
        if (!deviceId) {
          LogHelper.warn('[Annotations] annotation-clicked without deviceId, ignoring');
          return;
        }
        const orch = window.AnnotationServiceOrchestrator;
        const annotatedDev = orch?.getByDevice?.(deviceId);
        const openFn = window.MyIOLibrary?.openDashboardPopupSettings;
        if (typeof openFn !== 'function') {
          LogHelper.warn('[Annotations] openDashboardPopupSettings unavailable; cannot open SettingsModal');
          return;
        }
        const jwt = localStorage.getItem('jwt_token');
        const customerTbId = self.ctx?.settings?.customerTB_ID;
        await openFn({
          deviceId,
          label: annotatedDev?.label || annotatedDev?.name || deviceId,
          deviceName: annotatedDev?.name || '',
          jwtToken: jwt,
          domain: annotatedDev?.domain || 'energy',
          deviceType: annotatedDev?.deviceType || '',
          deviceProfile: null,
          customerId: customerTbId,
          superadmin: !!window.MyIOOrchestrator?.isSuperAdmin,
          userEmail: window.MyIOUtils?.currentUserEmail || '',
          enableAnnotationsOnboarding: false,
          createdTime: null,
          lastActivityTime: null,
          connectionData: {
            centralName: '',
            connectionStatusTime: null,
            lastDisconnectTime: null,
            timeVal: null,
            deviceStatus: 'no_info',
          },
          ui: { title: 'Anotações', width: 1100, initialTab: 'annotations' },
          gcdrDeviceId: null,
          prefetchedBundle: window.MyIOOrchestrator?.alarmBundle ?? null,
          prefetchedAlarms: window.MyIOOrchestrator?.customerAlarms ?? null,
          masterAdminPassword: null,
        });
        LogHelper.log('[Annotations] SettingsModal opened for device:', deviceId);
      } catch (err) {
        LogHelper.warn('[Annotations] failed to open SettingsModal from click:', err);
      }
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // RFC-0203 M3 — AnnotationServiceOrchestrator (cross-domain annotations).
  // Built once, alongside AlarmServiceOrchestrator. Failures are non-fatal:
  // the HEADER button simply stays hidden if construction fails.
  // ─────────────────────────────────────────────────────────────────────────
  (async function _initAnnotationServiceOrchestrator() {
    try {
      const buildFn = window.MyIOLibrary?.buildAnnotationServiceOrchestrator;
      if (typeof buildFn !== 'function') {
        LogHelper.warn(
          '[AnnotationServiceOrchestrator] buildAnnotationServiceOrchestrator unavailable in MyIOLibrary — skipping'
        );
        return;
      }
      const jwt = localStorage.getItem('jwt_token');
      const customerTB_ID = self.ctx?.settings?.customerTB_ID;
      if (!jwt || !customerTB_ID) {
        LogHelper.warn('[AnnotationServiceOrchestrator] missing jwt or customerTB_ID — skipping', {
          hasJwt: !!jwt,
          hasCustomerId: !!customerTB_ID,
        });
        return;
      }
      const tbHost = window.location.origin;
      const orchestrator = await buildFn({
        customerId: customerTB_ID,
        tbHost,
        jwt,
        logger: LogHelper,
      });
      window.AnnotationServiceOrchestrator = orchestrator;
      if (window.MyIOOrchestrator) {
        window.MyIOOrchestrator.annotationsConfigured = true;
      }
      const total = orchestrator.getTotalCount();
      LogHelper.log(
        '[AnnotationServiceOrchestrator] Built —',
        orchestrator.devices.length,
        'devices,',
        total,
        'active annotations'
      );
      // Signal HEADER + any other consumer
      window.dispatchEvent(
        new CustomEvent('myio:annotations-ready', {
          detail: { totalCount: total, deviceCount: orchestrator.devices.length },
        })
      );
    } catch (err) {
      LogHelper.warn('[AnnotationServiceOrchestrator] init failed (non-fatal):', err);
    }
  })();

  // ── Contamination detector ──────────────────────────────────────────────
  // Scans STATE.itemsBase for TB devices that share the same gcdrDeviceId.
  // If multiple TB items have the same gcdrDeviceId that matches an active alarm,
  // ALL those cards show the badge even though only 1 GCDR device has the alarm.
  // Root cause: GCDR sync re-match bug (fixed via consumedGcdrDeviceIds).
  // Resolution: Force Clear + re-sync the customer in GCDR-Upsell-Setup widget.
  if (window.STATE) {
    const gcdrIdToItems = new Map(); // gcdrDeviceId → [{tbId, label}]
    for (const domain of ['energy', 'water', 'temperature']) {
      const items = window.STATE[domain]?._raw || [];
      for (const item of items) {
        const gid = item.gcdrDeviceId;
        if (!gid || !deviceAlarmMap.has(gid)) continue; // only care about alarm-matched IDs
        if (!gcdrIdToItems.has(gid)) gcdrIdToItems.set(gid, []);
        gcdrIdToItems
          .get(gid)
          .push({ tbId: item.id || item.tbId || '?', label: item.label || item.name || '?' });
      }
    }
    let extraBadges = 0;
    gcdrIdToItems.forEach((items, gid) => {
      if (items.length > 1) {
        extraBadges += items.length - 1;
        LogHelper.warn(
          `[AlarmServiceOrchestrator] ⚠️ gcdrDeviceId contamination detected: "${gid}" is shared by ${items.length} TB devices.`,
          'Expected 1, found:',
          items.map((i) => `${i.label} (${i.tbId})`).join(', '),
          '→ Run Force Clear + re-sync to fix.'
        );
      }
    });
    if (extraBadges > 0) {
      LogHelper.warn(
        `[AlarmServiceOrchestrator] ⚠️ ${extraBadges} extra badge(s) will appear in TELEMETRY due to contamination.`
      );
    }
  }
  // ────────────────────────────────────────────────────────────────────────

  // RFC-0192/RFC-0193: Diff against the previous known set to detect new and closed alarms.
  // First call (_lastKnownAlarmIds === null) only populates the structures — no toast.
  const currentIds = new Set(normalizedAlarms.map((a) => a.id).filter(Boolean));
  const currentMap = new Map(normalizedAlarms.filter((a) => a.id).map((a) => [a.id, a]));
  if (_lastKnownAlarmIds !== null) {
    const newAlarms = normalizedAlarms.filter((a) => a.id && !_lastKnownAlarmIds.has(a.id));
    const closedAlarms = [..._lastKnownAlarmMap.values()].filter((a) => !currentIds.has(a.id));
    if (newAlarms.length > 0) {
      LogHelper.log('[AlarmServiceOrchestrator] RFC-0192: detected', newAlarms.length, 'new alarm(s)');
      _showNewAlarmNotification(newAlarms);
    }
    if (closedAlarms.length > 0) {
      LogHelper.log('[AlarmServiceOrchestrator] RFC-0193: detected', closedAlarms.length, 'closed alarm(s)');
      _showClosedAlarmNotification(closedAlarms);
    }
  }
  _lastKnownAlarmIds = currentIds;
  _lastKnownAlarmMap = currentMap;

  // Notify all subscribers that alarm data is fresh.
  // Receivers: ALARM widget (panel update), TELEMETRY (badge refresh), AlarmsTab (device grid).
  window.dispatchEvent(
    new CustomEvent('myio:alarms-updated', {
      detail: { alarms: normalizedAlarms, count: normalizedAlarms.length },
    })
  );
}

/**
 * RFC-0198: Computes and stores the effective ticketsEnabled flag.
 * Rules:
 *   - tickets_enabled must be true  (raw value from customer SERVER_SCOPE)
 *   - if tickets_only_to_myio=true, user email must end with @myio.com.br
 * Called whenever tickets_enabled, tickets_only_to_myio, or currentUserEmail changes.
 */
function _applyTicketsGate() {
  const raw = window.MyIOUtils?._ticketsRawEnabled === true;
  // tickets_only_to_myio defaults to TRUE (undefined → restrict to @myio.com.br)
  // Only opens to all when explicitly set to false
  const onlyMyio = window.MyIOUtils?.ticketsOnlyToMyio !== false;
  const email = (window.MyIOUtils?.currentUserEmail || '').toLowerCase().trim();
  const userAllowed = !onlyMyio || email.endsWith('@myio.com.br');
  const effective = raw && userAllowed;
  if (window.MyIOUtils && window.MyIOUtils.ticketsEnabled !== effective) {
    window.MyIOUtils.ticketsEnabled = effective;
    LogHelper.log(
      `[MAIN_VIEW] ticketsEnabled effective=${effective} (raw=${raw}, onlyMyio=${onlyMyio}, email=${email || 'unknown'})`
    );
    // Notify HEADER and TELEMETRY so they can re-evaluate the ticket UI
    window.dispatchEvent(
      new CustomEvent('myio:tickets-gate-changed', { detail: { ticketsEnabled: effective } })
    );
    // If gate just opened, (re-)build the TicketServiceOrchestrator.
    // _buildTicketServiceOrchestrator may have bailed early on first call because
    // ticketsEnabled was still false while customer attributes were being processed.
    if (effective) {
      _buildTicketServiceOrchestrator();
    }
  }
}

// RFC-0198: Build window.TicketServiceOrchestrator from FreshDesk API.
// Reads freshdeskApiKey from ctx.settings; skips silently if key is absent.
async function _buildTicketServiceOrchestrator() {
  const apiKey = self.ctx.settings?.freshdeskApiKey || '';
  const domain = self.ctx.settings?.freshdeskDomain || 'myiocom.freshdesk.com';
  const widgetId = self.ctx.settings?.freshdeskWidgetId || '';

  // Expose on MyIOUtils so HEADER / SettingsModalView / ChamadosTab can read them
  if (window.MyIOUtils) {
    window.MyIOUtils.freshdeskApiKey = apiKey;
    window.MyIOUtils.freshdeskDomain = domain;
    window.MyIOUtils.freshdeskWidgetId = widgetId;
  }

  if (!apiKey) {
    LogHelper.log('[TicketServiceOrchestrator] freshdeskApiKey not configured — skipping ticket fetch.');
    return;
  }
  // Gate on customer SERVER_SCOPE attribute tickets_enabled (undefined = not set → allow)
  if (window.MyIOUtils?.ticketsEnabled !== true) {
    LogHelper.log('[TicketServiceOrchestrator] ticketsEnabled !== true on customer — skipping ticket fetch.');
    return;
  }

  try {
    const MyIOLibrary = window.MyIOLibrary;
    if (!MyIOLibrary?.buildTicketServiceOrchestrator) {
      LogHelper.warn('[TicketServiceOrchestrator] buildTicketServiceOrchestrator not found in MyIOLibrary.');
      return;
    }

    const FreshdeskClient = MyIOLibrary.FreshdeskClient;
    if (!FreshdeskClient) {
      LogHelper.warn('[TicketServiceOrchestrator] FreshdeskClient not found in MyIOLibrary.');
      return;
    }

    // RFC-0198: Build identifier → tbId map from all domain STATE items for SERVER_SCOPE write-back
    const identifierToTbId = new Map();
    const allDomains = ['energy', 'water', 'temperature'];
    for (const d of allDomains) {
      const items = window.STATE?.[d]?.allItems || window.STATE?.[d]?.items || [];
      for (const item of items) {
        if (item.identifier && item.tbId) {
          identifierToTbId.set(item.identifier, item.tbId);
        }
      }
    }

    const jwtToken = localStorage.getItem('jwt_token') || '';

    window.TicketServiceOrchestrator = await MyIOLibrary.buildTicketServiceOrchestrator(
      domain,
      apiKey,
      FreshdeskClient,
      jwtToken
        ? {
            tbBaseUrl: window.location.origin,
            jwtToken,
            identifierToTbId,
          }
        : undefined
    );

    LogHelper.log(
      '[TicketServiceOrchestrator] Built —',
      window.TicketServiceOrchestrator.deviceTicketMap.size,
      'devices with tickets'
    );
  } catch (err) {
    LogHelper.warn('[TicketServiceOrchestrator] build error:', err);
  }
}

// ── OSs do GCDR por dispositivo ───────────────────────────────────────────────
// GET {gcdr}/api/v1/wo/work-orders?customerId=…&include=devices (X-API-Key, escopo wo:read).
// Cada página traz as OSs com o escopo de dispositivos (`scopeDevices`); o mapa conta só OSs em
// aberto (status ≠ FINALIZADA/CANCELADA), inclusive as do tipo CHAMADO do GCDR.
// window.WorkOrderServiceOrchestrator.getWorkOrderCountForDevice(gcdrDeviceId) alimenta o badge
// de OS do TELEMETRY; `myio:work-orders-ready` avisa quando o mapa muda.
const WO_CLOSED_STATUSES = new Set(['FINALIZADA', 'CANCELADA']);

async function _fetchCustomerWorkOrders() {
  const orch = window.MyIOOrchestrator;
  const root = _rfc0234GcdrApiRoot();
  const customerId = orch?.gcdrCustomerId;
  if (!root || !customerId || !orch?.gcdrApiKey) return null;
  const headers = { 'X-API-Key': orch.gcdrApiKey, Accept: 'application/json' };
  if (orch.gcdrTenantId) headers['X-Tenant-ID'] = orch.gcdrTenantId;
  const all = [];
  let cursor = '';
  for (let page = 0; page < 20; page++) {
    const url =
      `${root}/api/v1/wo/work-orders?customerId=${encodeURIComponent(customerId)}&include=devices&limit=100` +
      (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '');
    const res = await fetch(url, { headers });
    if (!res.ok) {
      LogHelper.warn(`[WorkOrderServiceOrchestrator] GCDR /wo/work-orders HTTP ${res.status}`);
      return null;
    }
    const body = await res.json();
    const items = Array.isArray(body?.data?.items) ? body.data.items : [];
    all.push(...items);
    cursor = body?.data?.nextCursor || body?.data?.pagination?.nextCursor || '';
    if (!body?.data?.pagination?.hasMore || !cursor || items.length === 0) break;
  }
  return all;
}

async function _buildWorkOrderServiceOrchestrator() {
  try {
    const orders = await _fetchCustomerWorkOrders();
    if (!orders) return;
    const deviceWorkOrderMap = new Map(); // gcdrDeviceId → OSs em aberto
    orders.forEach((wo) => {
      if (WO_CLOSED_STATUSES.has(String(wo?.status))) return;
      (wo?.scopeDevices || []).forEach((d) => {
        const id = d?.deviceId && String(d.deviceId);
        if (!id) return;
        if (!deviceWorkOrderMap.has(id)) deviceWorkOrderMap.set(id, []);
        deviceWorkOrderMap.get(id).push(wo);
      });
    });
    window.WorkOrderServiceOrchestrator = {
      workOrders: orders,
      deviceWorkOrderMap,
      getWorkOrderCountForDevice: (gcdrDeviceId) =>
        (gcdrDeviceId && deviceWorkOrderMap.get(String(gcdrDeviceId))?.length) || 0,
      getWorkOrdersForDevice: (gcdrDeviceId) =>
        (gcdrDeviceId && deviceWorkOrderMap.get(String(gcdrDeviceId))) || [],
      refresh: _buildWorkOrderServiceOrchestrator,
    };
    LogHelper.log(
      `[WorkOrderServiceOrchestrator] ${orders.length} OS(s), ${deviceWorkOrderMap.size} dispositivo(s) com OS em aberto`
    );
    window.dispatchEvent(
      new CustomEvent('myio:work-orders-ready', { detail: { devices: deviceWorkOrderMap.size } })
    );
  } catch (err) {
    LogHelper.warn('[WorkOrderServiceOrchestrator] build error:', err?.message || err);
  }
}

// ── Incidentes abertos por dispositivo (alarms-backend) ───────────────────────
// GET {alarms}/incidents/devices?centralId=<centrais do customer>&status=OPEN,ACK — uma chamada
// por página de centrais devolve Central → Device → dias com incidente. O `deviceId` do
// alarms-backend é o **ingestionId** do dispositivo; o mapa indexa também por gcdrDeviceId
// (via STATE) para o badge do TELEMETRY, que é montado com gcdrDeviceId.
// Contagem = só incidentes CRITICAL em aberto (um por dia); os demais não acendem o badge.
const INCIDENT_SEVERITY_RANK = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 0 };
let _incidentBuildInFlight = null;

function _customerCentralIds() {
  const ids = new Set();
  ['energy', 'water', 'temperature'].forEach((d) => {
    const c = window.MyIOOrchestratorData?.[d];
    (c?.allItems || c?.items || window.STATE?.[d]?._raw || []).forEach((it) => {
      if (it?.centralId) ids.add(String(it.centralId));
    });
  });
  return [...ids];
}

function _ingestionToGcdrIdMap() {
  const map = new Map();
  ['energy', 'water', 'temperature'].forEach((d) => {
    const c = window.MyIOOrchestratorData?.[d];
    (c?.allItems || c?.items || window.STATE?.[d]?._raw || []).forEach((it) => {
      if (it?.ingestionId && it?.gcdrDeviceId) map.set(String(it.ingestionId), String(it.gcdrDeviceId));
    });
  });
  return map;
}

async function _buildIncidentServiceOrchestrator() {
  if (_incidentBuildInFlight) return _incidentBuildInFlight;
  _incidentBuildInFlight = (async () => {
    const orch = window.MyIOOrchestrator;
    const base = String(orch?.alarmsApiBaseUrl || '').replace(/\/+$/, '');
    const centrals = _customerCentralIds();
    if (!base || !orch?.gcdrApiKey || centrals.length === 0) return;
    const headers = { 'X-API-Key': orch.gcdrApiKey, Accept: 'application/json' };
    if (orch.gcdrTenantId) headers['X-Tenant-ID'] = orch.gcdrTenantId;
    const byDevice = new Map(); // id (ingestionId e gcdrDeviceId) → { count, severity, days[] }
    const toGcdr = _ingestionToGcdrIdMap();
    let offset = 0;
    for (let page = 0; page < 10; page++) {
      const url =
        `${base}/incidents/devices?centralId=${encodeURIComponent(centrals.join(','))}` +
        `&status=OPEN,ACK&limit=100&offset=${offset}`;
      const res = await fetch(url, { headers });
      if (!res.ok) {
        LogHelper.warn(`[IncidentServiceOrchestrator] /incidents/devices HTTP ${res.status}`);
        return;
      }
      const body = await res.json();
      const gateways = Array.isArray(body?.data) ? body.data : [];
      gateways.forEach((gw) =>
        (gw?.devices || []).forEach((dev) => {
          const days = (dev?.days || []).filter(
            (d) => String(d?.severity) === 'CRITICAL' && ['OPEN', 'ACK', 'ACKNOWLEDGED'].includes(String(d?.status))
          );
          if (!days.length || !dev?.deviceId) return;
          const severity = days.reduce(
            (best, d) => ((INCIDENT_SEVERITY_RANK[d.severity] ?? -1) > (INCIDENT_SEVERITY_RANK[best] ?? -1) ? d.severity : best),
            null
          );
          const entry = { count: days.length, severity, days };
          byDevice.set(String(dev.deviceId), entry);
          const gcdrId = dev.gcdrDeviceId || toGcdr.get(String(dev.deviceId));
          if (gcdrId) byDevice.set(String(gcdrId), entry);
        })
      );
      offset += gateways.length;
      if (!body?.pagination?.hasMore || gateways.length === 0) break;
    }
    window.IncidentServiceOrchestrator = {
      deviceIncidentMap: byDevice,
      getIncidentCountForDevice: (id) => (id && byDevice.get(String(id))?.count) || 0,
      getIncidentSeverityForDevice: (id) => (id && byDevice.get(String(id))?.severity) || null,
      getIncidentsForDevice: (id) => (id && byDevice.get(String(id))?.days) || [],
      refresh: () => {
        _incidentBuildInFlight = null;
        return _buildIncidentServiceOrchestrator();
      },
    };
    LogHelper.log(`[IncidentServiceOrchestrator] ${byDevice.size} id(s) de dispositivo com incidente CRITICAL aberto`);
    window.dispatchEvent(new CustomEvent('myio:incidents-updated', { detail: { devices: byDevice.size } }));
  })()
    .catch((err) => LogHelper.warn('[IncidentServiceOrchestrator] build error:', err?.message || err))
    .finally(() => {
      _incidentBuildInFlight = null;
    });
  return _incidentBuildInFlight;
}

// ── RFC-0199: GCDR Auth Context initialisation ────────────────────────────────

/**
 * RFC-0245: Customer 3D. Publica `window.MyIOUtils.customer3d` para o MENU:
 *   { ready, enabled, canView, reason, open() }
 * - enabled: o cliente tem a planta 3D habilitada no GCDR (GET /customers/:id/layout-3d?summary=true).
 * - canView: o usuário logado tem a permissão `customers.layout3d.read` (MyIOAuthContext). Sem contexto de
 *   permissões resolvido, fica false (fail-closed).
 * - open(): abre a modal; planta, assets e devices são lidos do GCDR só no clique.
 * Nunca lança: qualquer falha deixa o botão escondido. Dispara `myio:customer3d-ready` ao terminar.
 */
async function _initCustomer3D(authReady, gcdrCustomerId, gcdrTenantId, gcdrApiKey, gcdrApiBaseUrl) {
  const state = { ready: false, enabled: false, canView: false, reason: null, open: null };
  window.MyIOUtils.customer3d = state;
  try {
    const U = window.MyIOUtils;
    if (typeof U.fetchCustomer3DAvailability !== 'function' || typeof U.openCustomer3DModal !== 'function') {
      state.reason = 'lib';
    } else if (!gcdrCustomerId || !gcdrApiKey) {
      state.reason = 'credentials';
    } else {
      // gcdrApiBaseUrl pode ou não trazer /api/v1 — mesma normalização do _fetchGoalsFromGCDR.
      const baseUrl =
        String(gcdrApiBaseUrl || '')
          .replace(/\/+$/, '')
          .replace(/\/api\/v1$/, '') + '/api/v1';
      const gcdr = {
        baseUrl,
        getAuthHeaders: () => {
          const headers = { 'X-API-Key': gcdrApiKey };
          if (gcdrTenantId) headers['X-Tenant-Id'] = gcdrTenantId;
          return headers;
        },
      };
      const [availability] = await Promise.all([
        U.fetchCustomer3DAvailability(gcdr, gcdrCustomerId),
        Promise.resolve(authReady).catch(() => null),
      ]);
      state.enabled = availability?.enabled === true;
      state.reason = availability?.reason || null;
      state.canView = window.MyIOAuthContext?.can?.('customers.layout3d.read') === true;
      state.open = () =>
        U.openCustomer3DModal({
          customerId: gcdrCustomerId,
          gcdr,
          title: `Planta 3D — ${window.MyIOOrchestrator?.customerName || ''}`.replace(/ — $/, ''),
          theme: U.theme?.mode === 'dark' ? 'dark' : 'light',
          themePalette: U.theme,
          locale: 'pt-BR',
          onError: (err) => LogHelper.warn('[MAIN_VIEW RFC-0245] Customer 3D:', err?.message || err),
        });
    }
  } catch (err) {
    state.reason = 'error';
    LogHelper.warn('[MAIN_VIEW RFC-0245] Customer 3D indisponível:', err?.message || err);
  }
  state.ready = true;
  LogHelper.log(
    `[MAIN_VIEW RFC-0245] Customer 3D: enabled=${state.enabled} canView=${state.canView} reason=${state.reason || 'none'}`
  );
  window.dispatchEvent(
    new CustomEvent('myio:customer3d-ready', { detail: { enabled: state.enabled, canView: state.canView } })
  );
}

/**
 * RFC-0246: Automação. Publica `window.MyIOUtils.automation` para o MENU:
 *   { ready, enabled, canView, canOperate, reason, source, mount() }
 * - enabled: o cliente tem a automação habilitada no GCDR (endpoint `/customers/:id/automation`;
 *   enquanto ele não existir, `customer.metadata.automation.enabled`).
 * - canView / canOperate: permissões `customers.automation.read` / `customers.automation.operate`
 *   do usuário logado (MyIOAuthContext). Sem contexto resolvido, ficam false (fail-closed).
 * - mount(): monta (uma vez) o painel da lib dentro de `[data-content-state="automation_content"]`.
 *   Os equipamentos vêm do ThingsBoard (devices do customer no padrão `SW <prefixo>_FANCOIL_<nn>`).
 * Nunca lança: qualquer falha deixa a aba escondida. Dispara `myio:automation-ready` ao terminar.
 */
async function _initAutomation(authReady, gcdrCustomerId, gcdrTenantId, gcdrApiKey, gcdrApiBaseUrl, rootEl) {
  const state = {
    ready: false,
    enabled: false,
    canView: false,
    canOperate: false,
    reason: null,
    source: null,
    mount: null,
    panel: null,
  };
  window.MyIOUtils.automation = state;
  try {
    const U = window.MyIOUtils;
    if (typeof U.fetchAutomationAvailability !== 'function' || typeof U.createAutomationPanel !== 'function') {
      state.reason = 'lib';
    } else if (!gcdrCustomerId || !gcdrApiKey) {
      state.reason = 'credentials';
    } else {
      const baseUrl =
        String(gcdrApiBaseUrl || '')
          .replace(/\/+$/, '')
          .replace(/\/api\/v1$/, '') + '/api/v1';
      const gcdr = {
        baseUrl,
        getAuthHeaders: () => {
          const headers = { 'X-API-Key': gcdrApiKey };
          if (gcdrTenantId) headers['X-Tenant-Id'] = gcdrTenantId;
          return headers;
        },
      };
      const [availability] = await Promise.all([
        U.fetchAutomationAvailability(gcdr, gcdrCustomerId),
        Promise.resolve(authReady).catch(() => null),
      ]);
      state.enabled = availability?.enabled === true;
      state.reason = availability?.reason || null;
      state.source = availability?.source || null;
      state.canView = window.MyIOAuthContext?.can?.('customers.automation.read') === true;
      state.canOperate = window.MyIOAuthContext?.can?.('customers.automation.operate') === true;
      state.mount = () => {
        if (state.panel) return state.panel;
        const host = rootEl?.querySelector?.('[data-content-state="automation_content"] .myio-automation-root');
        if (!host) {
          LogHelper.warn('[MAIN_VIEW RFC-0246] Container da Automação não existe no template da MAIN_VIEW');
          return null;
        }
        state.panel = U.createAutomationPanel(host, {
          title: 'Automação',
          customerName: window.MyIOOrchestrator?.customerName || '',
          theme: U.theme?.mode === 'dark' ? 'dark' : 'light',
          canOperate: state.canOperate,
          tb: {
            customerId: window.MyIOOrchestrator?.customerTB_ID || '',
            getJwt: () => localStorage.getItem('jwt_token'),
          },
          gcdr,
          gcdrCustomerId,
          user: { email: U.currentUserEmail || null },
          onError: (err) => LogHelper.warn('[MAIN_VIEW RFC-0246] Automação:', err?.message || err),
        });
        return state.panel;
      };
    }
  } catch (err) {
    state.reason = 'error';
    LogHelper.warn('[MAIN_VIEW RFC-0246] Automação indisponível:', err?.message || err);
  }
  state.ready = true;
  LogHelper.log(
    `[MAIN_VIEW RFC-0246] Automação: enabled=${state.enabled} canView=${state.canView} canOperate=${state.canOperate} source=${state.source || 'none'} reason=${state.reason || 'none'}`
  );
  window.dispatchEvent(
    new CustomEvent('myio:automation-ready', {
      detail: { enabled: state.enabled, canView: state.canView, canOperate: state.canOperate },
    })
  );
}

/**
 * Initialises window.MyIOAuthContext using the current user's GCDR assignments,
 * roles, and policies. Non-blocking — resolves via `myio:auth-ready` event.
 *
 * Permission check in any widget:
 *   window.MyIOAuthContext?.can('alarm:ack')   // boolean
 *   window.addEventListener('myio:auth-ready', handler)
 */
async function _initAuthContext(gcdrCustomerId, gcdrTenantId, gcdrApiKey, gcdrApiBaseUrl) {
  if (!window.MyIOLibrary?.initMyIOAuthContext) {
    LogHelper.warn('[RFC-0199] initMyIOAuthContext not available in MyIOLibrary');
    return;
  }

  const orch = window.MyIOOrchestrator;
  const jwtToken = localStorage.getItem('jwt_token') || '';
  const tbBaseUrl = orch?.tbBaseUrl || self.ctx?.settings?.tbBaseUrl || '';

  // Resolve current user info
  const email = window.MyIOUtils?.currentUserEmail || '';
  const isSuperAdmin = window.MyIOUtils?.SuperAdmin === true;

  // Resolve TB user ID (needed for gcdrUserConfigs attribute lookup)
  let currentUserTbId = '';
  try {
    const res = await fetch(`${tbBaseUrl}/api/auth/user`, {
      headers: { 'X-Authorization': `Bearer ${jwtToken}` },
    });
    if (res.ok) {
      const u = await res.json();
      currentUserTbId = u?.id?.id || u?.id || '';
      // TENANT_ADMIN → allow all without GCDR lookup
      if (u?.authority === 'TENANT_ADMIN' || isSuperAdmin) {
        window.MyIOAuthContext = await window.MyIOLibrary.initMyIOAuthContext({
          gcdrApiBaseUrl,
          gcdrApiKey,
          gcdrTenantId,
          tbBaseUrl,
          jwtToken,
          currentUserEmail: email,
          currentUserTbId,
          customerId: gcdrCustomerId,
          allowAll: true,
        });
        LogHelper.log('[RFC-0199] Auth context ready (allowAll=true — admin bypass)');
        return;
      }
    }
  } catch (e) {
    LogHelper.warn('[RFC-0199] Could not fetch current user info:', e);
  }

  try {
    window.MyIOAuthContext = await window.MyIOLibrary.initMyIOAuthContext({
      gcdrApiBaseUrl,
      gcdrApiKey,
      gcdrTenantId,
      tbBaseUrl,
      jwtToken,
      currentUserEmail: email,
      currentUserTbId,
      customerId: gcdrCustomerId,
      allowAll: false,
    });
    LogHelper.log(
      '[RFC-0199] Auth context ready — scope:',
      window.MyIOAuthContext.scope,
      '| assignments:',
      window.MyIOAuthContext.assignments.length,
      '| error:',
      window.MyIOAuthContext.error || 'none'
    );
  } catch (err) {
    LogHelper.warn('[RFC-0199] Auth context init failed:', err);
  }
}

async function fetchDeviceCountAttributes(entityId, entityType = 'CUSTOMER', tbBaseUrl = '') {
  const token = localStorage.getItem('jwt_token');
  if (!token) {
    LogHelper.warn('[RFC-0107] JWT token not found');
    return null;
  }

  const tbBase = tbBaseUrl || self.ctx?.settings?.tbBaseUrl || '';
  const url = `${tbBase}/api/plugins/telemetry/${entityType}/${entityId}/values/attributes/SERVER_SCOPE`;

  try {
    LogHelper.log(`[RFC-0107] Fetching device counts from SERVER_SCOPE: ${url}`);

    const response = await fetch(url, {
      headers: {
        'X-Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        LogHelper.log(`[RFC-0107] No attributes found for ${entityType} ${entityId}`);
        return null;
      }
      LogHelper.warn(`[RFC-0107] Failed to fetch ${entityType} attributes: ${response.status}`);
      return null;
    }

    const attributes = await response.json();
    LogHelper.log('[RFC-0107] SERVER_SCOPE attributes received:', attributes.length, 'items');

    return parseDeviceCountAttributes(attributes);
  } catch (error) {
    LogHelper.error('[RFC-0107] Error fetching device counts:', error);
    return null;
  }
}

/**
 * RFC-0107: Validates SERVER_SCOPE device counts against window.STATE
 * Called after all domains have loaded to verify contract integrity
 *
 * @param {Object} serverCounts - Counts from SERVER_SCOPE attributes
 * @returns {Object} Validation result with status and discrepancies
 */
function validateDeviceCounts(serverCounts) {
  const state = window.STATE;
  const discrepancies = [];

  function pushIf(domain, category, expected, actual) {
    if (expected > 0 && actual !== expected) {
      discrepancies.push({ domain, category, expected, actual });
    }
  }

  // Validate Energy — total + per-category
  if (state?.energy) {
    const lojas = state.energy.lojas?.count || 0;
    const entrada = state.energy.entrada?.count || 0;
    const area = state.energy.areacomum?.count || 0;

    pushIf('energy', 'total', serverCounts.energy.total, lojas + entrada + area);
    pushIf('energy', 'stores', serverCounts.energy.stores, lojas);
    pushIf('energy', 'entries', serverCounts.energy.entries, entrada);
    pushIf('energy', 'commonArea', serverCounts.energy.commonArea, area);
  }

  // Validate Water — total + per-category
  if (state?.water) {
    const lojas = state.water.lojas?.count || 0;
    const entrada = state.water.entrada?.count || 0;
    const area = state.water.areacomum?.count || 0;

    pushIf('water', 'total', serverCounts.water.total, lojas + entrada + area);
    pushIf('water', 'stores', serverCounts.water.stores, lojas);
    pushIf('water', 'entries', serverCounts.water.entries, entrada);
    pushIf('water', 'commonArea', serverCounts.water.commonArea, area);
  }

  // Validate Temperature — total only (no sub-categories stored in STATE)
  if (state?.temperature) {
    const total =
      (state.temperature.lojas?.count || 0) +
      (state.temperature.entrada?.count || 0) +
      (state.temperature.areacomum?.count || 0);

    pushIf('temperature', 'total', serverCounts.temperature.total, total);
  }

  const isValid = discrepancies.length === 0;
  if (!isValid) {
    LogHelper.warn('[RFC-0107] Device count validation failed:', discrepancies);
  } else {
    LogHelper.log('[RFC-0107] Device count validation passed');
  }

  return { isValid, discrepancies };
}

/**
 * RFC-0107: Stores contract state in window.CONTRACT_STATE and dispatches event
 * This function is called after device counts are fetched and validated
 *
 * @param {Object} deviceCounts - Device counts from SERVER_SCOPE
 * @param {Object} validationResult - Validation result (optional, defaults to valid)
 */
function storeContractState(deviceCounts, validationResult = { isValid: true, discrepancies: [] }) {
  window.CONTRACT_STATE = {
    isLoaded: true,
    isValid: validationResult.isValid,
    discrepancies: validationResult.discrepancies || [],
    timestamp: new Date().toISOString(),
    energy: {
      total: deviceCounts.energy.total,
      entries: deviceCounts.energy.entries,
      commonArea: deviceCounts.energy.commonArea,
      stores: deviceCounts.energy.stores,
    },
    water: {
      total: deviceCounts.water.total,
      entries: deviceCounts.water.entries,
      commonArea: deviceCounts.water.commonArea,
      stores: deviceCounts.water.stores,
    },
    temperature: {
      total: deviceCounts.temperature.total,
      internal: deviceCounts.temperature.internal,
      stores: deviceCounts.temperature.stores,
    },
  };

  // Dispatch event for HEADER widget to listen
  window.dispatchEvent(
    new CustomEvent('myio:contract:loaded', {
      detail: window.CONTRACT_STATE,
    })
  );

  LogHelper.log('[RFC-0107] 📋 CONTRACT_STATE stored and event dispatched:', window.CONTRACT_STATE);
}

/**
 * Categorize items into 5 groups: lojas, entrada, transformadores, areacomum, ocultos
 * Rules:
 * - RFC-0142: OCULTOS - devices with ARQUIVADO, SEM_DADOS, etc. in deviceProfile (hidden group)
 * - LOJAS: deviceProfile = '3F_MEDIDOR' (uses isStoreDevice)
 * - ENTRADA: (deviceType = '3F_MEDIDOR' AND deviceProfile in [TRAFO, ENTRADA, RELOGIO, SUBESTACAO])
 *            OR deviceType in [TRAFO, ENTRADA, RELOGIO, SUBESTACAO]
 * - TRANSFORMADORES (RFC-0234): deviceProfile = 'TRANSFORMADOR' — a distinct, optional
 *   top-level group so step-down transformers never double-count into Entrada or
 *   Área Comum. Falls into its own bucket, NOT the areacomum catch-all below.
 * - AREACOMUM: everything else
 */
function categorizeItemsByGroup(items) {
  const lojas = [];
  const entrada = [];
  const transformadores = [];
  const areacomum = [];
  const ocultos = [];

  // RFC-0207 (A0 → cleanup): the single-source resolver is the ONLY classifier.
  // The legacy deviceProfile Set body was removed (proven equivalent in A0 by
  // the equivalence golden). The widget hard-depends on the MyIO library bundle;
  // if the resolver is missing we degrade safely (all → areacomum) and log.
  const _resolveGroup =
    (typeof window !== 'undefined' && window.MyIOLibrary && window.MyIOLibrary.resolveGroup) || null;
  if (!_resolveGroup) {
    LogHelper.error(
      '[MAIN_VIEW] RFC-0207: MyIOLibrary.resolveGroup unavailable — energy grouping degraded (update the MyIO library bundle)'
    );
    return { lojas, entrada, transformadores, areacomum: items.slice(), ocultos };
  }

  for (const item of items) {
    // Opt-in 3F_MEDIDOR_MANUAL: o resolver só conhece 3F_MEDIDOR (match exato) → cairia em Área Comum
    if (_isManualStore(item)) {
      lojas.push(item);
      continue;
    }
    const grp = _resolveGroup(item).group; // 'lojas'|'entrada'|'transformadores'|'areacomum'|'ocultos'
    if (grp === 'lojas') lojas.push(item);
    else if (grp === 'entrada') entrada.push(item);
    else if (grp === 'transformadores') transformadores.push(item);
    else if (grp === 'ocultos') ocultos.push(item);
    else areacomum.push(item);
  }

  if (ocultos.length > 0) {
    LogHelper.log(
      `[RFC-0142] Classified ${ocultos.length} devices as "ocultos" (hidden):`,
      ocultos.map((d) => `${d.label || d.name || d.id} (${d.deviceProfile})`).slice(0, 5)
    );
  }

  return { lojas, entrada, transformadores, areacomum, ocultos };
}

/**
 * RFC-0106: Categorize water items into 5 groups: entrada, lojas, banheiros, areacomum, ocultos
 *
 * RULE ORDER:
 * RFC-0142: 0. OCULTOS - devices with ARQUIVADO, SEM_DADOS, etc. in deviceProfile (hidden group)
 * 1. ENTRADA: deviceType = HIDROMETRO_SHOPPING OR (deviceType = HIDROMETRO AND deviceProfile = HIDROMETRO_SHOPPING)
 * 2. AREACOMUM: deviceType = HIDROMETRO_AREA_COMUM OR (deviceType = HIDROMETRO AND deviceProfile = HIDROMETRO_AREA_COMUM)
 *    NOTE: Banheiros with HIDROMETRO_AREA_COMUM go here - they are extracted by TELEMETRY widget for TELEMETRY_INFO
 * 3. BANHEIROS: identifier/label contains BANHEIRO, WC, SANITARIO, TOALETE, LAVABO (for standalone bathroom meters)
 * 4. LOJAS: deviceType = HIDROMETRO AND (deviceProfile = HIDROMETRO OR empty)
 *
 * Fallback rules (for items not matching primary rules):
 * - ENTRADA: label/identifier contains ENTRADA, PRINCIPAL, RELOGIO
 * - AREACOMUM: everything else
 */
function categorizeItemsByGroupWater(items) {
  const entrada = [];
  const lojas = [];
  const banheiros = [];
  const areacomum = [];
  const caixadagua = [];
  const ocultos = [];
  const retrolavagem = []; // virtual HIDROMETRO_ENTRADA_RETROLAVAGEM (fora dos totais)

  // RFC-0207 (follow-up #2 → cleanup): the single-source resolver's water domain
  // is the ONLY classifier. The legacy deviceProfile body was removed (proven
  // equivalent by tests/deviceClassificationProfile.water-temperature.test.ts).
  // `banheiros` is never produced here (extracted by the TELEMETRY widget).
  const _resolveGroup =
    (typeof window !== 'undefined' && window.MyIOLibrary && window.MyIOLibrary.resolveGroup) || null;
  if (!_resolveGroup) {
    LogHelper.error(
      '[MAIN_VIEW] RFC-0207: MyIOLibrary.resolveGroup unavailable — water grouping degraded (update the MyIO library bundle)'
    );
    return { entrada, lojas, banheiros, areacomum: items.slice(), caixadagua, ocultos, retrolavagem };
  }

  for (const item of items) {
    const _profile = String(item?.deviceProfile || '').toUpperCase();
    // Retrolavagem: device virtual — valor = Entrada − Σ consumos (calculado em populateState)
    if (_profile === 'HIDROMETRO_ENTRADA_RETROLAVAGEM') {
      retrolavagem.push(item);
      continue;
    }
    // HIDROMETRO_ENTRADA = hidrômetro de entrada (como HIDROMETRO_SHOPPING); o perfil RFC-0207 não o conhece
    if (_profile === 'HIDROMETRO_ENTRADA') {
      entrada.push(item);
      continue;
    }
    // ED-1354: CISTERNA / CISTERNA_ENTRADA (poço) ficam no grupo de tanques (fora dos totais em m³);
    // o TELEMETRY as exibe na coluna Entrada (_ENTRADA) ou Área Comum. O perfil RFC-0207 não as conhece.
    if (/^CISTERNA(_ENTRADA)?$/.test(_profile)) {
      caixadagua.push(item);
      continue;
    }
    // Opt-in HIDROMETRO_MANUAL: hidrômetro de loja com leitura lançada à mão → Lojas
    if (_isManualStore(item)) {
      lojas.push(item);
      continue;
    }
    const grp = _resolveGroup(item, undefined, 'water').group;
    if (grp === 'entrada') entrada.push(item);
    else if (grp === 'lojas') lojas.push(item);
    else if (grp === 'caixadagua') caixadagua.push(item);
    else if (grp === 'ocultos') ocultos.push(item);
    else areacomum.push(item); // areacomum (banheiros never produced here)
  }

  if (ocultos.length > 0) {
    LogHelper.log(
      `[RFC-0142] Classified ${ocultos.length} water devices as "ocultos" (hidden):`,
      ocultos.map((d) => `${d.label || d.name || d.id} (${d.deviceProfile})`).slice(0, 5)
    );
  }

  return { entrada, lojas, banheiros, areacomum, caixadagua, ocultos, retrolavagem };
}

/**
 * Retrolavagem (HIDROMETRO_ENTRADA_RETROLAVAGEM): device virtual sem medição própria.
 * - Com `retrolavagemBindings`: Σ hidrômetros de entrada − Σ hidrômetros de saída escolhidos na
 *   aba "Equipamentos da Retrolavagem". `lookupItems` é a lista SEM o filtro de status do HEADER:
 *   a retrolavagem não muda conforme o filtro.
 * - Sem vínculos: Σ Entrada (HIDROMETRO_SHOPPING / HIDROMETRO_ENTRADA) − Σ consumos (lojas +
 *   banheiros + área comum) — mesma conta dos "Pontos não mapeados".
 * Mínimo 0 (diferença negativa = leitura inconsistente, sinalizada no item). Só informativo:
 * aparece na coluna Entrada, fora dos totais em m³.
 */
function _applyRetrolavagemValues(retrolavagem, entrada, lojas, banheiros, areacomum, lookupItems) {
  if (!retrolavagem.length) return;
  const sum = (arr) => arr.reduce((acc, it) => acc + (Number(it.value) || 0), 0);
  const byId = new Map((lookupItems || []).map((it) => [String(it.tbId || it.id), it]));
  const autoEntrada = sum(entrada);
  const autoValue = Math.max(0, autoEntrada - (sum(lojas) + sum(banheiros) + sum(areacomum)));
  retrolavagem.forEach((it) => {
    const b = it.retrolavagemBindings;
    let value = autoValue;
    let base = autoEntrada;
    if (b) {
      const pick = (refs) => refs.map((r) => byId.get(String(r.tbId))).filter(Boolean);
      const inputs = pick(b.inputs);
      const outputs = pick(b.outputs);
      const diff = sum(inputs) - sum(outputs);
      base = sum(inputs);
      value = Math.max(0, diff);
      it._retrolavagemMode = 'bindings';
      it._retrolavagemInputs = sum(inputs);
      it._retrolavagemOutputs = sum(outputs);
      // saída > entrada no período: leitura inconsistente (não vira valor negativo)
      it._retrolavagemInconsistent = diff < 0;
      // vínculo que não veio no datasource (device apagado, sem acesso, fora do alias)
      it._retrolavagemMissing = b.inputs.length + b.outputs.length - inputs.length - outputs.length;
    } else {
      it._retrolavagemMode = 'auto';
    }
    it.value = value;
    it.consumption = value;
    it.perc = base > 0 ? (value / base) * 100 : 0;
    it.deviceStatus = 'power_on'; // virtual: sem conectividade a verificar
    it.connectionStatus = 'online';
    it._isVirtual = true;
    it._isRetrolavagem = true;
    it._loading = false;
  });
}

/**
 * RFC-0182: Categorize temperature items into groups by deviceProfile
 *
 * RULE ORDER:
 * 0. OCULTOS  - deviceProfile contains ARQUIVADO, SEM_DADOS, etc.
 * 1. NAO_CLIMATIZAVEL - deviceProfile === 'TERMOSTATO_EXTERNAL'
 * 2. CLIMATIZAVEL     - deviceProfile === 'TERMOSTATO' (or any remaining termostato variant)
 */
function categorizeItemsByGroupTemperature(items) {
  const climatizavel = [];
  const nao_climatizavel = [];
  const ocultos = [];

  // RFC-0207 (follow-up #2 → cleanup): the single-source resolver's temperature
  // domain is the ONLY classifier. The legacy deviceProfile body was removed
  // (proven equivalent by tests/deviceClassificationProfile.water-temperature.test.ts).
  const _resolveGroup =
    (typeof window !== 'undefined' && window.MyIOLibrary && window.MyIOLibrary.resolveGroup) || null;
  if (!_resolveGroup) {
    LogHelper.error(
      '[MAIN_VIEW] RFC-0207: MyIOLibrary.resolveGroup unavailable — temperature grouping degraded (update the MyIO library bundle)'
    );
    return { climatizavel: items.slice(), nao_climatizavel, ocultos };
  }

  for (const item of items) {
    const grp = _resolveGroup(item, undefined, 'temperature').group;
    if (grp === 'nao_climatizavel') nao_climatizavel.push(item);
    else if (grp === 'ocultos') ocultos.push(item);
    else climatizavel.push(item);
  }

  return { climatizavel, nao_climatizavel, ocultos };
}

/**
 * Build group data with items, total, and count
 */
function buildGroupData(items) {
  // RFC-0243 B: o card pendente / "sem leitura" continua em `items`, fora do total e da contagem
  const counted = items.filter(_settingsCountsInTotals);
  const total = counted.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  return {
    items: items,
    total: total,
    count: counted.length,
  };
}

// RFC-0207 — o aviso de residual negativo sai UMA vez por sessão (buildSummary
// roda a cada troca de período; sem o flag, o log viraria ruído).
let _warnedNegativeAreacomumResidual = false;

// RFC-0128: per-device exclusion — reads exclude_groups_totals from the item's own TB
// attribute. Supports two shields to prevent value leakage across the parent/child group
// hierarchy:
//   - Bottom-up: if a sub-group (e.g. climatizacao) is excluded, the value must also be
//     zeroed when summing the parent (area_comum), otherwise it leaks into the residual.
//   - Top-down: if area_comum is excluded entirely, all sub-groups must also return 0
//     to keep subcategory totals consistent with the parent exclusion.
// Hoisted to module scope (RFC-0234) so both the total calculation (getValorEfetivo,
// inside buildSummary) and the "which devices were excluded" notice-list builder read
// the EXACT same interpretation of the attribute — a device can never be "excluded from
// the total but absent from the notice," or vice versa, because both call this.
const SUB_GROUPS = ['climatizacao', 'elevadores', 'escadas_rolantes', 'outros'];

function isExcludedFromGroup(item, nomeDoGrupo) {
  if (!item.excludeGroupsTotals) return false; // no per-device rule — count normally

  try {
    const parsed =
      typeof item.excludeGroupsTotals === 'string'
        ? JSON.parse(item.excludeGroupsTotals)
        : item.excludeGroupsTotals;

    if (!parsed || !parsed.enabled) return false;

    // classifyDevice is only needed for the bottom-up shield (area_comum sums) and
    // the legacy top-down path; skip the call for direct group checks.
    const needsClassify = nomeDoGrupo === 'area_comum' || SUB_GROUPS.includes(nomeDoGrupo);
    const categoriaReal = needsClassify ? classifyDevice(item) : null;

    if (parsed.groups && typeof parsed.groups === 'object') {
      // 1. Direct match: this group is explicitly excluded.
      if (parsed.groups[nomeDoGrupo] === true) return true;

      // 2. Bottom-up shield: summing area_comum but the item's real sub-group is excluded
      //    → zero it here so it doesn't leak into the residual calculation.
      if (nomeDoGrupo === 'area_comum' && parsed.groups[categoriaReal] === true) {
        return true;
      }

      // 3. Top-down shield: area_comum is excluded entirely → sub-groups must also be 0
      //    to keep subcategory totals consistent with the parent exclusion.
      if (parsed.groups['area_comum'] === true && SUB_GROUPS.includes(nomeDoGrupo)) {
        return true;
      }
    }

    // Legacy format support: { enabled, excludedGroups: ['climatizacao', 'esc_rolantes', ...] }
    else if (Array.isArray(parsed.excludedGroups)) {
      const gruposExcluidos = parsed.excludedGroups.map((g) => String(g).toLowerCase());

      if (gruposExcluidos.includes(nomeDoGrupo.toLowerCase()) || gruposExcluidos.includes('all')) {
        return true;
      }

      // Bottom-up shield for legacy format
      if (nomeDoGrupo === 'area_comum') {
        if (
          gruposExcluidos.includes(categoriaReal) ||
          (categoriaReal === 'escadas_rolantes' && gruposExcluidos.includes('esc_rolantes'))
        ) {
          return true;
        }
      }
    }
  } catch (e) {
    console.warn('Erro ao ler exclude_groups_totals do dispositivo', item.label, e);
  }
  return false;
}

/**
 * Build summary for TELEMETRY_INFO (pie chart, cards, tooltips)
 * RFC-0106: Pre-compute ALL tooltip data so TELEMETRY_INFO just reads it
 */
function buildSummary(lojas, entrada, transformadores, areacomum, periodKey) {
  // Returns 0 to exclude the device's value from the group total without hiding its card.
  const getValorEfetivo = (item, nomeDoGrupo) =>
    isExcludedFromGroup(item, nomeDoGrupo) ? 0 : Number(item.value) || 0;
  // --------------------------------------------------------

  // ============ TOTALS (Usando o Helper) ============
  const lojasTotal = lojas.reduce((sum, item) => sum + getValorEfetivo(item, 'lojas'), 0);
  const entradaTotal = entrada.reduce((sum, item) => sum + getValorEfetivo(item, 'entrada'), 0);
  const areacomumTotal = areacomum.reduce((sum, item) => sum + getValorEfetivo(item, 'area_comum'), 0);
  // RFC-0234: transformadoresTotal is computed for display only — deliberately
  // NEVER added to grandTotal below. This is the load-bearing line that
  // implements "sem contabilizar no total de entrada em si."
  const transformadoresTotal = transformadores.reduce((sum, item) => sum + (Number(item.value) || 0), 0);

  let grandTotal = lojasTotal + entradaTotal + areacomumTotal;

  // RFC-0234: devices excluded from the Entrada total (typically step-down
  // transformers whose reading is redundant with an upstream substation meter or
  // with already-metered equipment under Área Comum) — surfaced separately so
  // TELEMETRY_INFO can show *which* devices and *how much* they read, without
  // adding them back into entradaTotal/grandTotal. Uses the device's real `value`
  // (not getValorEfetivo's zeroed contribution) since the notice must show what
  // the device actually reads.
  const excludedFromEntrada = entrada
    .filter((item) => isExcludedFromGroup(item, 'entrada'))
    .map((item) => ({
      id: item.id,
      ingestionId: item.ingestionId || null,
      label: item.label || item.name || item.deviceIdentifier || item.id,
      value: Number(item.value) || 0,
    }));

  // ============ PERCENTAGE HELPER ============
  const calcPerc = (value) => (grandTotal > 0 ? (value / grandTotal) * 100 : 0);
  const calcPercStr = (value) => calcPerc(value).toFixed(1);

  // ============ SUBCATEGORIZE AREACOMUM ============
  // RFC-0207 (A1b → cleanup): the top-level breakdown bucket comes ONLY from the
  // single-source resolver (window.MyIOLibrary.resolveCategory), unified with the
  // column path (closes bug #2). The legacy CLIMATIZACAO/ELEVADOR/ESCADA pattern
  // lists were removed; sub-subcategorization (chiller/fancoil/cag…; iluminacao/
  // gerador…) stays local below.
  const _resolveCategory =
    (typeof window !== 'undefined' && window.MyIOLibrary && window.MyIOLibrary.resolveCategory) || null;
  if (!_resolveCategory) {
    LogHelper.error(
      '[MAIN_VIEW] RFC-0207: MyIOLibrary.resolveCategory unavailable — breakdown subcategorization degraded to "outros" (update the MyIO library bundle)'
    );
  }

  // Outros equipment patterns
  const ILUMINACAO_PATTERNS = ['ILUMINA', 'LUZ', 'LAMPADA', 'LED'];
  const BOMBA_INCENDIO_PATTERNS = ['INCENDIO', 'INCÊNDIO', 'BOMBA_INCENDIO'];
  const GERADOR_PATTERNS = ['GERADOR', 'NOBREAK', 'UPS'];

  const climatizacaoItems = [];
  // RFC-0207 "parent" — devices marcados como PAI da composição de Climatização.
  // O valor deles VIRA o total do card; a composição (chillers/fancoils/bombas)
  // é o breakdown aninhado, NÃO somado por cima (evita a dupla contagem). Ficam
  // FORA de `climatizacaoItems` e das subcategorias por isso.
  const climatizacaoParentItems = [];
  const elevadoresItems = [];
  const escadasRolantesItems = [];
  const outrosItems = [];

  const chillerItems = [];
  const fancoilItems = [];
  const bombaHidraulicaItems = [];
  const cagItems = [];
  const hvacOutrosItems = [];

  const iluminacaoItems = [];
  const bombaIncendioItems = [];
  const geradorItems = [];
  const outrosGeralItems = [];

  const toStr = (val) => String(val || '').toUpperCase();

  // ============ RFC-0207 "DISPOSITIVOS ESPECÍFICOS" ============
  // O breakdown historicamente só percorria `areacomum`, o que torna um device de
  // ENTRADA estruturalmente invisível ao card de Climatização — mesmo quando ele
  // é, fisicamente, climatização (Shopping da Ilha: o trafo "Medição Geral CAG"
  // mede TODA a alimentação da CAG). `selectBreakdownItems` resolve isso sem
  // mexer em `resolveGroup` (alocação única preservada, total de Entrada intacto):
  //   - `include` → puxa o device de QUALQUER grupo e força a categoria dele;
  //   - `exclude` → tira o device do breakdown INTEIRO (nunca cai em `outros`,
  //     porque o motivo do exclude é dupla-medição — recontá-lo em outros seria
  //     exatamente o bug que ele existe para evitar).
  //
  // Relação com `widgetSettings.excludeDevicesAtCountSubtotalCAG` (abaixo, na
  // seção "FILTER EXCLUDED DEVICES FROM CAG"): são mecanismos DISTINTOS e ambos
  // continuam valendo. Aquele é setting de WIDGET e atua tarde, só no SUBTOTAL da
  // sub-subcategoria CAG (o device continua contando em `climatizacaoTotal`).
  // Este é perfil de CLIENTE (persistido no JSON) e atua cedo, decidindo quais
  // devices sequer entram no breakdown. Um device pode estar nos dois; o
  // `exclude` do perfil vence por chegar primeiro.
  const _selectBreakdownItems =
    (typeof window !== 'undefined' && window.MyIOLibrary && window.MyIOLibrary.selectBreakdownItems) || null;
  const _computeBaseGroupResidual =
    (typeof window !== 'undefined' && window.MyIOLibrary && window.MyIOLibrary.computeBaseGroupResidual) ||
    null;
  const _breakdownEntries = _selectBreakdownItems
    ? _selectBreakdownItems({ areacomum, entrada, lojas }, undefined, 'energy', {
        baseGroup: 'areacomum',
      })
    : areacomum.map((item) => ({ item, forcedCategory: null, fromBaseGroup: true }));

  // Itens que entraram no breakdown vindos de OUTRO grupo (include cross-group).
  // Guardados por identidade porque `areacomumTotal` NÃO os contém: sem separar a
  // origem, o residual de Área Comum (mais abaixo) ficaria negativo pelo valor
  // exato do device puxado — e o clamp em 0 esconderia o erro. Ver
  // `computeBaseGroupResidual`. Fica vazio quando não há override nenhum.
  const _crossOriginItems = new Set();

  for (const { item, forcedCategory, fromBaseGroup, isParent } of _breakdownEntries) {
    // `=== false` de propósito: bundles antigos da lib não emitem o campo, e
    // `undefined` deve significar "veio do grupo base" (comportamento de antes).
    if (fromBaseGroup === false) _crossOriginItems.add(item);

    const lw = toStr(item.labelWidget);
    const dp = toStr(item.deviceProfile);
    const label = toStr(item.label);
    const id = toStr(item.identifier);
    // deviceType em desuso (2026-07-14) — fora do texto combinado
    const combined = `${lw} ${dp} ${label}`;

    // RFC-0207 (A1b → cleanup): top-level bucket is resolver-only (degrades to
    // 'outros' when the library is missing — logged once above). Identifier-prefix
    // and combined-text signals are now encoded in the resolver seed.
    // `forcedCategory` (Dispositivos Específicos) tem precedência: o operador
    // declarou explicitamente onde o device agrega. A sub-subcategorização abaixo
    // segue pelas regras de texto normais.
    const _topCat = forcedCategory || (_resolveCategory ? _resolveCategory(item).category : 'outros');

    if (_topCat === 'elevadores') {
      elevadoresItems.push(item);
    } else if (_topCat === 'escadas_rolantes') {
      escadasRolantesItems.push(item);
    } else if (_topCat === 'climatizacao') {
      // RFC-0207 "parent": o PAI da composição CONTÉM os filhos — o valor dele
      // é o total do card e os filhos são só o breakdown aninhado. Não entra em
      // climatizacaoItems (não infla o total) nem nas subcategorias.
      if (isParent === true) {
        climatizacaoParentItems.push(item);
        continue;
      }
      climatizacaoItems.push(item);
      if (combined.includes('CHILLER') || id.startsWith('CHILLER-')) chillerItems.push(item);
      else if (combined.includes('FANCOIL') || id.startsWith('FANCOIL-')) fancoilItems.push(item);
      else if (
        combined.includes('BOMBA_HIDRAULICA') ||
        combined.includes('BOMBASHIDRAULICAS') ||
        (combined.includes('BOMBA') && !BOMBA_INCENDIO_PATTERNS.some((p) => combined.includes(p)))
      ) {
        bombaHidraulicaItems.push(item);
      } else if (combined.includes('CAG') || combined.includes('CENTRAL') || id.startsWith('CAG-'))
        cagItems.push(item);
      else hvacOutrosItems.push(item);
    } else {
      outrosItems.push(item);
      if (ILUMINACAO_PATTERNS.some((p) => combined.includes(p))) {
        iluminacaoItems.push(item);
      } else if (BOMBA_INCENDIO_PATTERNS.some((p) => combined.includes(p))) {
        bombaIncendioItems.push(item);
      } else if (GERADOR_PATTERNS.some((p) => combined.includes(p))) {
        geradorItems.push(item);
      } else {
        outrosGeralItems.push(item);
      }
    }
  }

  // ============ FILTER EXCLUDED DEVICES FROM CAG ============
  // NÃO confundir com os "Dispositivos Específicos" do perfil (RFC-0207, acima):
  //   - AQUI: setting de WIDGET, escopo estreito — retira o device apenas do
  //     SUBTOTAL da sub-subcategoria CAG. Ele continua dentro de
  //     `climatizacaoItems`/`climatizacaoTotal` e dentro do breakdown.
  //   - LÁ: perfil do CLIENTE (JSON persistido), escopo largo — `exclude` retira
  //     o device do breakdown INTEIRO (não chega aqui) e `include` traz devices de
  //     outros grupos. Os dois convivem; o do perfil age antes.
  const excludeIds = widgetSettings.excludeDevicesAtCountSubtotalCAG || [];
  const excludeIdsSet = new Set(excludeIds.map((id) => String(id).trim().toLowerCase()));

  let cagItemsFiltered = cagItems;
  let excludedFromCAG = [];

  if (excludeIdsSet.size > 0) {
    cagItemsFiltered = cagItems.filter((item) => {
      const itemId = String(item.id || '').toLowerCase();
      const isExcluded = excludeIdsSet.has(itemId);
      if (isExcluded) {
        excludedFromCAG.push(item);
      }
      return !isExcluded;
    });
  }

  // ============ CALCULATE SUB-TOTAIS (Usando o Helper) ============
  // RFC-0207 "parent": `climatizacaoItems` é a COMPOSIÇÃO (filhos auto-classificados,
  // sempre no grupo base). Quando há um PAI declarado, o total do card passa a ser
  // o valor do pai (ele CONTÉM os filhos), e os filhos viram só o breakdown aninhado
  // — nunca somados por cima (a dupla contagem que o modo existe para evitar).
  const _climatizacaoChildrenTotal = climatizacaoItems.reduce(
    (sum, i) => sum + getValorEfetivo(i, 'climatizacao'),
    0
  );
  const _climatizacaoParentTotal = climatizacaoParentItems.reduce(
    (sum, i) => sum + getValorEfetivo(i, 'climatizacao'),
    0
  );
  const _hasClimatizacaoParent = climatizacaoParentItems.length > 0;
  const climatizacaoTotal = _hasClimatizacaoParent ? _climatizacaoParentTotal : _climatizacaoChildrenTotal;
  const elevadoresTotal = elevadoresItems.reduce((sum, i) => sum + getValorEfetivo(i, 'elevadores'), 0);
  const escadasRolantesTotal = escadasRolantesItems.reduce(
    (sum, i) => sum + getValorEfetivo(i, 'escadas_rolantes'),
    0
  );
  const outrosTotal = outrosItems.reduce((sum, i) => sum + getValorEfetivo(i, 'outros'), 0);

  // RFC-0207 — parcela CROSS-GROUP de cada subtotal (devices puxados por um
  // `include` de fora do grupo `areacomum`). Os totais acima seguem CHEIOS: é o
  // que os cards exibem, e é o objetivo do recurso. Estas parcelas servem só para
  // o cálculo do residual logo abaixo, que não pode descontar de `areacomumTotal`
  // um valor que nunca esteve nele. Sem overrides, o Set é vazio e tudo dá 0 —
  // aritmética byte-idêntica à de antes.
  const _crossTotalOf = (items, grupo) =>
    _crossOriginItems.size === 0
      ? 0
      : items.reduce((sum, i) => sum + (_crossOriginItems.has(i) ? getValorEfetivo(i, grupo) : 0), 0);
  const climatizacaoCrossTotal = _crossTotalOf(climatizacaoItems, 'climatizacao');
  const elevadoresCrossTotal = _crossTotalOf(elevadoresItems, 'elevadores');
  const escadasRolantesCrossTotal = _crossTotalOf(escadasRolantesItems, 'escadas_rolantes');
  const outrosCrossTotal = _crossTotalOf(outrosItems, 'outros');

  // Climatizacao subcategories totals (O Helper usa 'climatizacao' para herdar a regra do pai)
  const chillerTotal = chillerItems.reduce((sum, i) => sum + getValorEfetivo(i, 'climatizacao'), 0);
  const fancoilTotal = fancoilItems.reduce((sum, i) => sum + getValorEfetivo(i, 'climatizacao'), 0);
  const bombaHidraulicaTotal = bombaHidraulicaItems.reduce(
    (sum, i) => sum + getValorEfetivo(i, 'climatizacao'),
    0
  );
  const cagTotal = cagItemsFiltered.reduce((sum, i) => sum + getValorEfetivo(i, 'climatizacao'), 0);
  const hvacOutrosTotal = hvacOutrosItems.reduce((sum, i) => sum + getValorEfetivo(i, 'climatizacao'), 0);

  // Outros subcategories totals (O Helper usa 'outros' para herdar a regra do pai)
  const iluminacaoTotal = iluminacaoItems.reduce((sum, i) => sum + getValorEfetivo(i, 'outros'), 0);
  const bombaIncendioTotal = bombaIncendioItems.reduce((sum, i) => sum + getValorEfetivo(i, 'outros'), 0);
  const geradorTotal = geradorItems.reduce((sum, i) => sum + getValorEfetivo(i, 'outros'), 0);
  const outrosGeralTotal = outrosGeralItems.reduce((sum, i) => sum + getValorEfetivo(i, 'outros'), 0);

  // ============ EXCLUSÃO DE GRUPOS DE CÁLCULO GLOBAIS ============
  // Lê a configuração do Shopping (SettingsModal) e se sobrepõe
  const _exclEnabled = _excludeGroupsTotals?.enabled === true;
  if (_exclEnabled) {
    const _exclGroups = _excludeGroupsTotals.groups || {};
    const _lojasEff = _exclGroups.lojas ? 0 : lojasTotal;
    const _entradaEff = _exclGroups.entrada ? 0 : entradaTotal;
    // RFC-0207 "parent": ao reconstruir a Área Comum efetiva, a parcela de
    // climatização que REALMENTE mora em `areacomum` é a dos FILHOS (a composição),
    // não a do pai — o pai é cross-group (mora em Entrada) e somá-lo aqui dobraria
    // com `_entradaEff`. Sem pai, usa `climatizacaoTotal` cheio (include/normal
    // seguem byte-idênticos: o quirk cross-group do include é pré-existente).
    const _climatizacaoAreacomumPortion = _hasClimatizacaoParent
      ? Math.max(0, _climatizacaoChildrenTotal - climatizacaoCrossTotal)
      : climatizacaoTotal;
    const _climatizacaoEff = _exclGroups.climatizacao ? 0 : _climatizacaoAreacomumPortion;
    const _elevadoresEff = _exclGroups.elevadores ? 0 : elevadoresTotal;
    const _escadasEff = _exclGroups.escadas_rolantes ? 0 : escadasRolantesTotal;
    const _outrosEff = _exclGroups.outros ? 0 : outrosTotal;
    // RFC-0207 — o residual desconta APENAS a parcela de cada subtotal que veio
    // do próprio grupo `areacomum`. Descontar o subtotal cheio jogaria o residual
    // negativo pelo valor exato de cada device puxado por um `include`
    // cross-group (que vive em outro grupo e nunca esteve em `areacomumTotal`),
    // e o clamp em 0 mascararia. Sem overrides, cross = 0 e a conta é a de antes.
    const _residualCalc = _computeBaseGroupResidual
      ? _computeBaseGroupResidual(areacomumTotal, [
          // RFC-0207 "parent": o card mostra o valor do PAI (cross-group), mas o
          // residual só pode descontar de `areacomumTotal` os FILHOS que de fato
          // estão nele. `baseGroupContribution` = soma dos filhos de origem-base;
          // o pai entra em crossGroupTotal (informativo, nunca descontado). Assim
          // nem o pai (336.600) nem os filhos (326.973) são descontados duas vezes:
          // só os filhos, uma vez. Sem pai, o campo fica ausente e a conta é a de
          // antes (total − crossGroupTotal).
          _hasClimatizacaoParent
            ? {
                category: 'climatizacao',
                total: climatizacaoTotal,
                crossGroupTotal: _climatizacaoParentTotal,
                baseGroupContribution: Math.max(0, _climatizacaoChildrenTotal - climatizacaoCrossTotal),
              }
            : { category: 'climatizacao', total: climatizacaoTotal, crossGroupTotal: climatizacaoCrossTotal },
          { category: 'elevadores', total: elevadoresTotal, crossGroupTotal: elevadoresCrossTotal },
          {
            category: 'escadas_rolantes',
            total: escadasRolantesTotal,
            crossGroupTotal: escadasRolantesCrossTotal,
          },
          { category: 'outros', total: outrosTotal, crossGroupTotal: outrosCrossTotal },
        ])
      : (() => {
          // Sem a lib no bundle não existe `selectBreakdownItems`, logo não existe
          // include cross-group — as duas fórmulas coincidem.
          const raw =
            areacomumTotal - (climatizacaoTotal + elevadoresTotal + escadasRolantesTotal + outrosTotal);
          return { residualRaw: raw, residual: Math.max(0, raw), negative: raw < 0 };
        })();
    const _areacomumResidual = _residualCalc.residual;

    // Um residual negativo AGORA significa problema real de dado/configuração
    // (soma dos subtotais maior que o total do grupo), não artefato do recurso.
    // Não pode ficar invisível atrás do clamp. Uma vez por sessão.
    if (_residualCalc.negative && !_warnedNegativeAreacomumResidual) {
      _warnedNegativeAreacomumResidual = true;
      LogHelper.warn(
        '[RFC-0207] Residual de Área Comum NEGATIVO (clampado em 0) — soma dos subtotais excede o total do grupo areacomum:',
        {
          areacomumTotal,
          residualRaw: _residualCalc.residualRaw,
          subtotalFromBaseGroup: _residualCalc.subtotalFromBaseGroup,
          subtotalCrossGroup: _residualCalc.subtotalCrossGroup,
          climatizacaoTotal,
          elevadoresTotal,
          escadasRolantesTotal,
          outrosTotal,
        }
      );
    }
    const _residualEff = _exclGroups.area_comum ? 0 : _areacomumResidual;
    const _areacomumEff = _climatizacaoEff + _elevadoresEff + _escadasEff + _outrosEff + _residualEff;

    grandTotal = _lojasEff + _entradaEff + _areacomumEff;
  }

  // ============ DEVICE STATUS AGGREGATION ============
  const allItems = [...lojas, ...entrada, ...transformadores, ...areacomum];
  const statusAggregation = aggregateDeviceStatus(allItems);

  // ============ BUILD TOOLTIP-READY STRUCTURE ============
  // ED-1389: `groupKey` = o mesmo nome de grupo que o total usa em getValorEfetivo.
  // Com ele, cada device leva `excludedFromTotal` (soma 0 no kWh → fora da soma em R$).
  // `ingestionId` é a chave de MyIOUtils.getItemMoney (modo R$ do TELEMETRY_INFO).
  const buildCategorySummary = (items, total, name, groupKey) => ({
    summary: {
      total: total,
      count: items.length,
      perc: calcPerc(total),
      percStr: calcPercStr(total) + '%',
      formatted: total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    },
    details: {
      devices: items.map((i) => {
        const baseLabel = i.label || i.name || '';
        const identifier = i.identifier || '';
        const displayLabel =
          identifier && identifier !== baseLabel ? `${baseLabel} (${identifier})` : baseLabel;
        const dev = {
          id: i.id,
          ingestionId: i.ingestionId || null,
          label: displayLabel,
          value: i.value, // Mantém o valor original para exibição no card
          deviceStatus: i.deviceStatus,
        };
        if (groupKey && isExcludedFromGroup(i, groupKey)) dev.excludedFromTotal = true;
        return dev;
      }),
      name: name,
    },
  });

  return {
    total: grandTotal,
    periodKey: periodKey,
    byGroup: {
      lojas: { total: lojasTotal, count: lojas.length },
      entrada: { total: entradaTotal, count: entrada.length },
      // RFC-0234: informational only — deliberately absent from `percentages`/
      // `formatted` below and from `grandTotal` above.
      transformadores: { total: transformadoresTotal, count: transformadores.length },
      areacomum: { total: areacomumTotal, count: areacomum.length },
    },
    percentages: {
      lojas: calcPercStr(lojasTotal),
      entrada: calcPercStr(entradaTotal),
      areacomum: calcPercStr(areacomumTotal),
    },
    formatted: {
      lojas: lojasTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      entrada: entradaTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      areacomum: areacomumTotal.toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      total: grandTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    },
    entrada: buildCategorySummary(entrada, entradaTotal, 'Entrada', 'entrada'),
    lojas: buildCategorySummary(lojas, lojasTotal, 'Lojas', 'lojas'),
    // RFC-0234: top-level group, excluded from grandTotal — consumed by
    // TELEMETRY_INFO to render the "Transformadores" widget/tooltip child.
    transformadores: buildCategorySummary(transformadores, transformadoresTotal, 'Transformadores'),
    climatizacao: {
      ...buildCategorySummary(climatizacaoItems, climatizacaoTotal, 'Climatização', 'climatizacao'),
      // RFC-0207 "parent": devices que HEADAM a composição (o total do card é o
      // valor deles; a composição abaixo é o breakdown aninhado). Vazio quando não
      // há pai — nesse caso o TELEMETRY_INFO renderiza a composição plana, como antes.
      parents: climatizacaoParentItems.map((i) => ({
        id: i.id,
        ingestionId: i.ingestionId || null, // ED-1389: R$ do card vem do pai
        label: i.label || i.name || i.identifier || i.id,
        total: getValorEfetivo(i, 'climatizacao'),
        ...(isExcludedFromGroup(i, 'climatizacao') ? { excludedFromTotal: true } : {}),
      })),
      subcategories: {
        chillers: buildCategorySummary(chillerItems, chillerTotal, 'Chillers', 'climatizacao'),
        fancoils: buildCategorySummary(fancoilItems, fancoilTotal, 'Fancoils', 'climatizacao'),
        // Rótulo genérico "Bombas": após o fix da classificação (bomba hidráulica de
        // recalque saiu de climatização → 'outros'), este balde só recebe bombas de
        // climatização de fato (BOMBA_CAG/secundária/primária, que casam por 'BOMBA'
        // no texto e ficam em climatização via identifier CAG). Chamar de "Bombas
        // Hidráulicas" ficou enganoso — são bombas do sistema de água gelada.
        bombasClimatizacao: buildCategorySummary(bombaHidraulicaItems, bombaHidraulicaTotal, 'Bombas', 'climatizacao'),
        cag: buildCategorySummary(cagItemsFiltered, cagTotal, 'CAG', 'climatizacao'),
        hvacOutros: buildCategorySummary(hvacOutrosItems, hvacOutrosTotal, 'Outros HVAC', 'climatizacao'),
      },
    },
    elevadores: buildCategorySummary(elevadoresItems, elevadoresTotal, 'Elevadores', 'elevadores'),
    escadasRolantes: buildCategorySummary(
      escadasRolantesItems,
      escadasRolantesTotal,
      'Escadas Rolantes',
      'escadas_rolantes'
    ),
    outros: {
      // Filter out devices explicitly excluded from 'outros' (excludeGroupsTotals) so they
      // don't appear in the device list in TELEMETRY_INFO even though their value is already 0.
      ...buildCategorySummary(
        outrosItems.filter((i) => {
          const raw = Number(i.value) || 0;
          if (raw === 0 || !i.excludeGroupsTotals) return true;
          return getValorEfetivo(i, 'outros') > 0;
        }),
        outrosTotal,
        'Outros',
        'outros'
      ),
      subcategories: {
        iluminacao: buildCategorySummary(
          iluminacaoItems.filter((i) => {
            const raw = Number(i.value) || 0;
            if (raw === 0 || !i.excludeGroupsTotals) return true;
            return getValorEfetivo(i, 'outros') > 0;
          }),
          iluminacaoTotal,
          'Iluminação',
          'outros'
        ),
        bombasIncendio: buildCategorySummary(
          bombaIncendioItems.filter((i) => {
            const raw = Number(i.value) || 0;
            if (raw === 0 || !i.excludeGroupsTotals) return true;
            return getValorEfetivo(i, 'outros') > 0;
          }),
          bombaIncendioTotal,
          'Bombas de Incêndio',
          'outros'
        ),
        geradores: buildCategorySummary(
          geradorItems.filter((i) => {
            const raw = Number(i.value) || 0;
            if (raw === 0 || !i.excludeGroupsTotals) return true;
            return getValorEfetivo(i, 'outros') > 0;
          }),
          geradorTotal,
          'Geradores/Nobreaks',
          'outros'
        ),
        geral: buildCategorySummary(
          outrosGeralItems.filter((i) => {
            const raw = Number(i.value) || 0;
            if (raw === 0 || !i.excludeGroupsTotals) return true;
            return getValorEfetivo(i, 'outros') > 0;
          }),
          outrosGeralTotal,
          'Outros Equipamentos',
          'outros'
        ),
      },
    },
    areaComum: buildCategorySummary(areacomum, areacomumTotal, 'Área Comum', 'area_comum'),
    resumo: {
      summary: {
        total: grandTotal,
        count: allItems.length,
        perc: 100,
        percStr: '100%',
        formatted: grandTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      },
      details: {
        byCategory: {
          entrada: { count: entrada.length, total: entradaTotal },
          lojas: { count: lojas.length, total: lojasTotal },
          climatizacao: { count: climatizacaoItems.length, total: climatizacaoTotal },
          elevadores: { count: elevadoresItems.length, total: elevadoresTotal },
          escadasRolantes: { count: escadasRolantesItems.length, total: escadasRolantesTotal },
          outros: { count: outrosItems.length, total: outrosTotal },
        },
        byStatus: statusAggregation,
      },
    },
    deviceStatusAggregation: statusAggregation,
    excludedFromCAG: excludedFromCAG.map((item) => ({
      id: item.id,
      ingestionId: item.ingestionId || null,
      label: item.label || item.name || item.deviceIdentifier || item.id,
      value: item.value || 0,
    })),
    // RFC-0234: devices excluded from the Entrada total (already-computed above,
    // outside this returned-object literal).
    excludedFromEntrada,
    excludedGroups: _exclEnabled
      ? Object.entries(_excludeGroupsTotals?.groups || {})
          .filter(([, v]) => v)
          .map(([k]) => k)
      : [],
    exclusionGroupsEnabled: _exclEnabled,
  };
}

/**
 * Aggregate device status from items
 * Returns counts and device lists for each status
 * RFC-0109: Added waiting and weakConnection categories
 */
function aggregateDeviceStatus(items) {
  const NO_CONSUMPTION_THRESHOLD = 0.01;

  const result = {
    hasData: items.length > 0,
    // RFC-0109: Connectivity status categories
    waiting: 0,
    weakConnection: 0,
    offline: 0,
    // Consumption status categories
    normal: 0,
    alert: 0,
    failure: 0,
    standby: 0,
    noConsumption: 0,
    // Device lists for connectivity
    waitingDevices: [],
    weakConnectionDevices: [],
    offlineDevices: [],
    // Device lists for consumption
    normalDevices: [],
    alertDevices: [],
    failureDevices: [],
    standbyDevices: [],
    noConsumptionDevices: [],
  };

  // RFC-0109: Status mapping for consumption categories (online devices only)
  const consumptionStatusMapping = {
    power_on: 'normal',
    warning: 'alert',
    failure: 'failure',
    standby: 'standby',
  };

  for (const item of items) {
    const deviceInfo = {
      id: item.id,
      label: item.label || item.name || item.identifier || '',
      name: item.name || '',
    };

    const deviceStatus = item.deviceStatus || 'no_info';
    const connectionStatus = item.connectionStatus || '';
    const value = Number(item.value || 0);

    // RFC-0109: MUTUALLY EXCLUSIVE categories - device appears in exactly ONE
    // Priority: waiting > weakConnection > offline > noConsumption > consumption status

    // 1. WAITING (not_installed) - highest priority
    const isWaiting =
      deviceStatus === 'not_installed' ||
      connectionStatus === 'waiting' ||
      ['waiting', 'connecting', 'pending'].includes(String(connectionStatus).toLowerCase());
    if (isWaiting) {
      result.waiting++;
      result.waitingDevices.push(deviceInfo);
      continue;
    }

    // 2. WEAK CONNECTION
    const isWeakConnection =
      deviceStatus === 'weak_connection' ||
      ['bad', 'weak', 'unstable', 'poor', 'degraded'].includes(String(connectionStatus).toLowerCase());
    if (isWeakConnection) {
      result.weakConnection++;
      result.weakConnectionDevices.push(deviceInfo);
      continue;
    }

    // 3. OFFLINE
    const isOffline =
      ['no_info', 'offline', 'maintenance', 'power_off'].includes(deviceStatus) ||
      ['offline', 'disconnected'].includes(String(connectionStatus).toLowerCase());
    if (isOffline) {
      result.offline++;
      result.offlineDevices.push(deviceInfo);
      continue;
    }

    // 4. ONLINE device - check consumption value first
    // If no consumption (value ~= 0), goes to noConsumption category
    if (Math.abs(value) < NO_CONSUMPTION_THRESHOLD) {
      result.noConsumption++;
      result.noConsumptionDevices.push(deviceInfo);
      continue;
    }

    // 5. ONLINE device with consumption - map to status category
    const consumptionCategory = consumptionStatusMapping[deviceStatus];
    if (consumptionCategory) {
      result[consumptionCategory]++;
      result[`${consumptionCategory}Devices`].push(deviceInfo);
    } else {
      // Unknown status for online device with consumption - default to normal
      result.normal++;
      result.normalDevices.push(deviceInfo);
    }
  }

  return result;
}

/**
 * RFC-0106: Build summary for water domain (TELEMETRY_INFO water)
 * Similar to buildSummary but with water-specific categories
 */
function buildSummaryWater(entrada, lojas, banheiros, areacomum, periodKey) {
  // ============ TOTALS ============
  const entradaTotal = entrada.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const lojasTotal = lojas.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const banheirosTotal = banheiros.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const areacomumTotal = areacomum.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const consumidoresTotal = lojasTotal + banheirosTotal + areacomumTotal;
  const grandTotal = entradaTotal; // Entrada is the reference

  // ============ PERCENTAGE HELPER ============
  const calcPerc = (value) => (grandTotal > 0 ? (value / grandTotal) * 100 : 0);
  const calcPercStr = (value) => calcPerc(value).toFixed(1);

  // ============ PONTOS NÃO MAPEADOS ============
  // Calculated as difference between entrada and sum of consumers
  const pontosNaoMapeadosTotal = Math.max(0, entradaTotal - consumidoresTotal);
  const hasInconsistency = consumidoresTotal > entradaTotal * 1.05; // 5% tolerance

  // ============ DEVICE STATUS AGGREGATION ============
  const allItems = [...entrada, ...lojas, ...banheiros, ...areacomum];
  const statusAggregation = aggregateDeviceStatus(allItems);

  // ============ BUILD TOOLTIP-READY STRUCTURE ============
  const buildCategorySummary = (items, total, name) => ({
    summary: {
      total: total,
      count: items.length,
      perc: calcPerc(total),
      percStr: calcPercStr(total) + '%',
      formatted:
        total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m³',
    },
    details: {
      devices: items.map((i) => ({
        id: i.id,
        ingestionId: i.ingestionId || null, // ED-1389: chave de MyIOUtils.getItemMoney (modo R$)
        label: i.label || i.name,
        value: i.value,
        deviceStatus: i.deviceStatus,
        // RFC-0106: o TELEMETRY_INFO extrai banheiros da área comum por
        // deviceProfile + identifier — sem estes campos a extração nunca dispara
        // e o KPI "Banheiros" fica 0 (bug observado no Moxuara, 2026-07-09)
        identifier: i.identifier || '',
        deviceProfile: i.deviceProfile || '',
      })),
      name: name,
    },
  });

  return {
    total: grandTotal,
    periodKey: periodKey,
    unit: 'm³',

    // Legacy structure (backwards compatibility)
    byGroup: {
      entrada: { total: entradaTotal, count: entrada.length },
      lojas: { total: lojasTotal, count: lojas.length },
      banheiros: { total: banheirosTotal, count: banheiros.length },
      areacomum: { total: areacomumTotal, count: areacomum.length },
      pontosNaoMapeados: { total: pontosNaoMapeadosTotal, count: 0, isCalculated: true },
    },
    percentages: {
      entrada: '100.0',
      lojas: calcPercStr(lojasTotal),
      banheiros: calcPercStr(banheirosTotal),
      areacomum: calcPercStr(areacomumTotal),
      pontosNaoMapeados: calcPercStr(pontosNaoMapeadosTotal),
    },
    formatted: {
      entrada:
        entradaTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m³',
      lojas:
        lojasTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m³',
      banheiros:
        banheirosTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
        ' m³',
      areacomum:
        areacomumTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
        ' m³',
      total:
        grandTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m³',
    },

    // ============ TOOLTIP-READY DATA ============
    entrada: buildCategorySummary(entrada, entradaTotal, 'Entrada'),
    lojas: buildCategorySummary(lojas, lojasTotal, 'Lojas'),
    banheiros: buildCategorySummary(banheiros, banheirosTotal, 'Banheiros'),
    areaComum: buildCategorySummary(areacomum, areacomumTotal, 'Área Comum'),
    pontosNaoMapeados: {
      summary: {
        total: pontosNaoMapeadosTotal,
        count: 0,
        perc: calcPerc(pontosNaoMapeadosTotal),
        percStr: calcPercStr(pontosNaoMapeadosTotal) + '%',
        formatted:
          pontosNaoMapeadosTotal.toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }) + ' m³',
        isCalculated: true,
        hasInconsistency: hasInconsistency,
      },
      details: {
        devices: [],
        name: 'Pontos Não Mapeados',
        description: 'Diferença entre entrada e soma dos consumidores',
      },
    },

    // ============ RESUMO GERAL (GRAND TOTAL + STATUS) ============
    resumo: {
      summary: {
        total: grandTotal,
        count: allItems.length,
        perc: 100,
        percStr: '100%',
        formatted:
          grandTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m³',
      },
      details: {
        byCategory: {
          entrada: { count: entrada.length, total: entradaTotal },
          lojas: { count: lojas.length, total: lojasTotal },
          banheiros: { count: banheiros.length, total: banheirosTotal },
          areacomum: { count: areacomum.length, total: areacomumTotal },
          pontosNaoMapeados: { count: 0, total: pontosNaoMapeadosTotal, isCalculated: true },
        },
        byStatus: statusAggregation,
        hasInconsistency: hasInconsistency,
      },
    },

    // ============ DEVICE STATUS AGGREGATION (for tooltip) ============
    deviceStatusAggregation: statusAggregation,
  };
}

/**
 * Friendly name per centralId ({ [centralId]: centralName }) from the devices' `centralName`
 * attribute. Devices of the same central may disagree on the spelling — the most frequent wins.
 */
function buildCentralNameMap(items) {
  const counts = {};
  for (const item of items) {
    const name = (item.centralName || '').trim();
    if (!item.centralId || !name) continue;
    const byName = (counts[item.centralId] = counts[item.centralId] || {});
    byName[name] = (byName[name] || 0) + 1;
  }
  const names = {};
  for (const [centralId, byName] of Object.entries(counts)) {
    names[centralId] = Object.keys(byName).sort((a, b) => byName[b] - byName[a])[0];
  }
  return names;
}

/**
 * Device "*_MANUAL" (deviceProfile ex.: 3F_MEDIDOR_MANUAL, HIDROMETRO_MANUAL): leitura lançada à mão.
 * Sempre vai para STATE[domain].manual, exibido pelo TELEMETRY cujo labelWidget contém a palavra
 * "MANUAL" (ex.: "Lojas Energia MANUAL"). Sem telemetria de conexão → status fixo online (o card V5
 * também ignora a conectividade).
 */
function _isManualDevice(item) {
  return /_MANUAL$/i.test(String(item?.deviceProfile || item?.deviceType || '').trim());
}

/**
 * *_MANUAL de loja (3F_MEDIDOR_MANUAL / HIDROMETRO_MANUAL — ex.: quiosques volantes do Taboão):
 * com o opt-in do customer (`includeManualStoresInLojas`), além da aba MANUAL entram também em
 * Lojas — cards, totais (summary) e relatórios (MyIOOrchestratorData[domain].items →
 * getEnergyGroups/getWaterGroups). Sem o opt-in → false: ficam só na aba MANUAL.
 * O opt-in é lido de window.MyIOUtils na hora (nunca de variável deste escopo): uma avaliação
 * anterior do controller que não leu os atributos também emite e gravaria Lojas sem os manuais.
 */
function _isManualStore(item) {
  if (window.MyIOUtils?.manualStoresInLojas !== true) return false;
  return /^(3F_MEDIDOR|HIDROMETRO)_MANUAL$/i.test(String(item?.deviceProfile || item?.deviceType || '').trim());
}

/**
 * Opt-in dos *_MANUAL em Lojas — window.MyIOUtils.manualStoresInLojas (+ manualStoresInLojasCustomerId,
 * o customer dono do valor). Vale para a página inteira e é escrito só por estas duas funções:
 *  - _manualStoresOptInBegin (início do onInit): zera só quando o customer muda (navegação interna do
 *    TB, sem reload). Mesmo customer mantém o valor durante a leitura dos atributos: sem janela em que
 *    avaliações antigas do controller regravem Lojas sem os manuais.
 *  - _manualStoresOptInSettle (fim da leitura): valor lido no sucesso; false na falha ou sem customer/jwt.
 */
function _manualStoresOptInOwner(customerId) {
  return customerId && customerId !== 'default' ? String(customerId) : null;
}

function _manualStoresOptInBegin(customerId) {
  const owner = _manualStoresOptInOwner(customerId);
  if (window.MyIOUtils.manualStoresInLojasCustomerId !== owner) {
    window.MyIOUtils.manualStoresInLojas = false;
    window.MyIOUtils.manualStoresInLojasCustomerId = owner;
  }
}

/** Devolve true quando o valor efetivo mudou (o chamador reemite o que já foi publicado). */
function _manualStoresOptInSettle(customerId, rawValue) {
  const enabled = rawValue === true || rawValue === 'true' || rawValue === 1 || rawValue === '1';
  const changed = window.MyIOUtils.manualStoresInLojas !== enabled;
  window.MyIOUtils.manualStoresInLojas = enabled;
  window.MyIOUtils.manualStoresInLojasCustomerId = _manualStoresOptInOwner(customerId);
  return changed;
}

function _splitManualItems(items) {
  const regular = [];
  const manual = [];
  for (const item of items || []) {
    if (_isManualDevice(item)) {
      const normalized = item._isManual
        ? item
        : { ...item, deviceStatus: 'power_on', connectionStatus: 'online', _isManual: true };
      manual.push(normalized);
      // mesmo objeto nos dois grupos: valor/estado consistentes entre a aba MANUAL e Lojas
      if (_isManualStore(normalized)) regular.push(normalized);
    } else {
      regular.push(item);
    }
  }
  return { regular, manual };
}

/**
 * Populate window.STATE for a domain with categorized data
 * RFC-0106: Now supports both energy and water domains with specific categorization
 */
function populateState(domain, rawItems, periodKey, manualItems, lookupItems) {
  // Avaliação destruída (onDestroy): não regrava o STATE de quem está vivo
  if (_mainViewLifetime.signal.aborted) return;
  // *_MANUAL: aba própria; com opt-in, os de loja (_isManualStore) seguem também em `regular` → Lojas/totais
  const split = _splitManualItems(rawItems);
  const items = _filterWellAutomationItems(domain, split.regular);
  const manual = manualItems || split.manual;
  if (manual.length > 0) {
    const stores = manual.filter(_isManualStore).length;
    LogHelper.log(
      `[Orchestrator] ✍️ ${manual.length} device(s) *_MANUAL em ${domain} (${stores} também em Lojas/totais/relatórios)`
    );
  }
  if (domain === 'water') {
    // Water domain: entrada, lojas, banheiros, areacomum, caixadagua
    const { entrada, lojas, banheiros, areacomum, caixadagua, retrolavagem } =
      categorizeItemsByGroupWater(items);
    _applyRetrolavagemValues(retrolavagem, entrada, lojas, banheiros, areacomum, lookupItems || items);

    window.STATE[domain] = {
      entrada: buildGroupData(entrada),
      lojas: buildGroupData(lojas),
      banheiros: buildGroupData(banheiros),
      areacomum: buildGroupData(areacomum),
      caixadagua: buildGroupData(caixadagua), // RFC-0107: Tanks
      retrolavagem: buildGroupData(retrolavagem), // virtual: coluna Entrada, fora do summary
      manual: buildGroupData(manual), // *_MANUAL: aba MANUAL (fora do summary; com opt-in, os de loja contam em lojas)
      // RFC-0243 B: device movido ainda pendente / "sem leitura" fica fora dos totais e contagens
      summary: buildSummaryWater(
        entrada.filter(_settingsCountsInTotals),
        lojas.filter(_settingsCountsInTotals),
        banheiros.filter(_settingsCountsInTotals),
        areacomum.filter(_settingsCountsInTotals),
        periodKey
      ),
      _raw: items,
    };

    window.STATE._lastUpdate[domain] = Date.now();

    // ED-1354: poços automatizados (pumpBindings) → estado das bombas/solenoide (non-blocking)
    _syncWellEquipment(items.filter((it) => it && it.pumpBindings));

    LogHelper.log(`[Orchestrator] 🗄️ window.STATE.${domain} populated:`, {
      entrada: entrada.length,
      lojas: lojas.length,
      banheiros: banheiros.length,
      areacomum: areacomum.length,
      caixadagua: caixadagua.length,
      total: items.length,
    });
  } else {
    // Energy domain (default): lojas, entrada, transformadores, areacomum
    const { lojas, entrada, transformadores, areacomum } = categorizeItemsByGroup(items);

    window.STATE[domain] = {
      lojas: buildGroupData(lojas),
      entrada: buildGroupData(entrada),
      transformadores: buildGroupData(transformadores), // RFC-0234
      areacomum: buildGroupData(areacomum),
      manual: buildGroupData(manual), // *_MANUAL: aba MANUAL (fora do summary; com opt-in, os de loja contam em lojas)
      // RFC-0243 B: device movido ainda pendente / "sem leitura" fica fora dos totais e contagens
      summary: buildSummary(
        lojas.filter(_settingsCountsInTotals),
        entrada.filter(_settingsCountsInTotals),
        transformadores.filter(_settingsCountsInTotals),
        areacomum.filter(_settingsCountsInTotals),
        periodKey
      ),
      _raw: items,
    };

    window.STATE._lastUpdate[domain] = Date.now();

    LogHelper.log(`[Orchestrator] 🗄️ window.STATE.${domain} populated:`, {
      lojas: lojas.length,
      entrada: entrada.length,
      transformadores: transformadores.length,
      areacomum: areacomum.length,
      total: items.length,
    });
  }

  // Expose unique centralIds from all domains for child widgets (e.g. PresetupGateway)
  if (window.MyIOOrchestrator) {
    const allRaw = [
      ...(window.STATE.energy?._raw || []),
      ...(window.STATE.water?._raw || []),
      ...(window.STATE.temperature?._raw || []),
    ];
    const centralIdSet = new Set(allRaw.map((i) => i.centralId).filter(Boolean));
    window.MyIOOrchestrator.centralIds = Array.from(centralIdSet).sort();
    window.MyIOOrchestrator.centralNames = buildCentralNameMap(allRaw);
  }

  // Emit state-ready event for widgets that prefer to read from STATE
  window.dispatchEvent(
    new CustomEvent('myio:state:ready', {
      detail: { domain, periodKey },
    })
  );
}

/**
 * RFC-0106: Populate window.STATE.temperature with sensor data
 * Temperature domain is simpler - no categorization, just a flat list of sensors
 * @param {Array} items - Temperature sensor items from ctx.data
 */
function populateStateTemperature(items) {
  // Get temperature limits from MyIOUtils (set by customer attributes)
  const minTemp = window.MyIOUtils?.temperatureLimits?.minTemperature ?? 18;
  const maxTemp = window.MyIOUtils?.temperatureLimits?.maxTemperature ?? 27;

  // Categorize sensors by status
  const normal = [];
  const warning = [];
  const critical = [];
  const offline = [];
  const noReading = []; // sem leitura recente (temperature null) — fora de classificação e médias

  // Valor exibido = bruto + offSetTemperature (mesma regra do card)
  const displayTemp = (item) => {
    const raw = item.temperature ?? item.value;
    if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) return null;
    return Number(raw) + Number(item.offSetTemperature || 0);
  };

  for (const item of items) {
    const temp = displayTemp(item);
    const status = item.deviceStatus || item.connectionStatus || 'unknown';

    // Check if device is offline first
    if (status === 'offline' || status === 'no_info') {
      offline.push(item);
      continue;
    }

    if (temp === null) {
      noReading.push(item);
      continue;
    }

    // Categorize by temperature value
    if (temp < minTemp || temp > maxTemp) {
      critical.push(item);
    } else if (temp <= minTemp + 2 || temp >= maxTemp - 2) {
      // Within 2 degrees of limits = warning
      warning.push(item);
    } else {
      normal.push(item);
    }
  }

  // Calculate aggregates
  const allTemps = items
    .filter((i) => i.deviceStatus !== 'offline')
    .map(displayTemp)
    .filter((t) => t !== null);
  const avgTemp = allTemps.length > 0 ? allTemps.reduce((a, b) => a + b, 0) / allTemps.length : 0;
  const minValue = allTemps.length > 0 ? Math.min(...allTemps) : 0;
  const maxValue = allTemps.length > 0 ? Math.max(...allTemps) : 0;

  window.STATE.temperature = {
    items: items,
    normal: normal,
    warning: warning,
    critical: critical,
    offline: offline,
    noReading: noReading,
    summary: {
      total: items.length,
      normalCount: normal.length,
      warningCount: warning.length,
      criticalCount: critical.length,
      offlineCount: offline.length,
      noReadingCount: noReading.length,
      avgTemperature: avgTemp,
      minTemperature: minValue,
      maxTemperature: maxValue,
      limits: { min: minTemp, max: maxTemp },
    },
    _raw: items,
  };

  window.STATE._lastUpdate.temperature = Date.now();

  LogHelper.log(`[Orchestrator] 🌡️ window.STATE.temperature populated:`, {
    total: items.length,
    normal: normal.length,
    warning: warning.length,
    critical: critical.length,
    offline: offline.length,
    avgTemp: avgTemp.toFixed(1),
  });

  // Emit state-ready event
  window.dispatchEvent(
    new CustomEvent('myio:state:ready', {
      detail: { domain: 'temperature', periodKey: 'realtime' },
    })
  );
}

/**
 * @typedef {'hour'|'day'|'month'} Granularity
 * @typedef {'energy'|'water'|'temperature'} Domain
 */

/**
 * @typedef {Object} Period
 * @property {string} startISO - ISO 8601 with timezone
 * @property {string} endISO - ISO 8601 with timezone
 * @property {Granularity} granularity - Data aggregation level
 * @property {string} tz - IANA timezone
 */

/**
 * @typedef {Object} EnrichedItem
 * @property {string} id - ThingsBoard entityId (single source of truth)
 * @property {string} tbId - ThingsBoard deviceId
 * @property {string} ingestionId - Data Ingestion API UUID
 * @property {string} identifier - Human-readable ID
 * @property {string} label - Display name
 * @property {number} value - Consumption total
 * @property {number} perc - Percentage of group total
 * @property {string|null} slaveId - Modbus slave ID
 * @property {string|null} centralId - Central unit ID
 * @property {string} deviceType - Device type
 */

// ========== UTILITIES ==========

/**
 * Generates a unique key from domain and period for request deduplication.
 * RFC-0130: Uses customerTB_ID from multiple sources with fallback
 */
function periodKey(domain, period) {
  // RFC-0130: Get customerTB_ID from multiple sources with fallback
  const customerTbId =
    widgetSettings.customerTB_ID ||
    window.MyIOOrchestrator?.customerTB_ID ||
    window.__myioCustomerTB_ID ||
    'default';
  return `${customerTbId}:${domain}:${period.startISO}:${period.endISO}:${period.granularity}`;
}

// ── RFC-0243: Settings → dashboard ao vivo (ED-1453, fatia A) ─────────────────────
// O modal de Settings (lib) emite `myio:device-settings-changed` com os valores que
// CHEGARAM ao ThingsBoard, por device. A MAIN é a ÚNICA consumidora que muta estado:
//  1. aplica o efeito por device e campo no item em cache (fatia A: PATCH e RELABEL;
//     fatia B / ED-1462: REMOVE, RESTATUS e MOVE-DOMAIN);
//  2. grava o valor no overlay `_settingsLive.overrides` (por customer + device, com
//     revisão), reaplicado na FRONTEIRA DE PUBLICAÇÃO (emitProvide: skeleton, cache e
//     resposta final) — uma hidratação que começou antes do save não reverte o valor;
//  3. republica cada domínio afetado UMA vez (timer de 150 ms por domínio, sobre
//     allItems, via reemitLoadedDomains), com no máximo um requestSummary() por janela.
// O STATE.itemsBase é do TELEMETRY (reconstruído a partir do window.STATE): nunca é tocado.
const SETTINGS_LIVE_EVENT_FALLBACK = 'myio:device-settings-changed';
const SETTINGS_LIVE_PUBLISH_MS = 150;
const SETTINGS_LIVE_DOMAINS = ['energy', 'water', 'temperature'];
// campo canônico do evento → propriedade do item orquestrado
const SETTINGS_LIVE_FIELD_PROPS = {
  gcdrDeviceId: 'gcdrDeviceId',
  identifier: 'identifier',
  deviceProfile: 'deviceProfile',
  deviceType: 'deviceType',
  ingestionId: 'ingestionId',
  deviceMapInstaneousPower: 'deviceMapInstaneousPower',
  log_annotations: 'log_annotations',
  exclude_groups_totals: 'excludeGroupsTotals',
  label: 'label', // por último: RELABEL reindexa com o gcdrDeviceId já atualizado
};

const _settingsLive = {
  overrides: new Map(), // customerTbId → Map<deviceId, Map<field, { value, rev, ts, targetDomain }>>
  rev: 0, // revisão global (monotônica) dos valores gravados no overlay
  contextRev: 0, // sobe no destroy: respostas assíncronas do contexto anterior são descartadas
  timers: new Map(), // domain → timeout da publicação coalescida
  dirty: new Map(), // domain → { summary }
  rehydrate: new Set(), // domínios sem o item em cache (no máx. 1 hidratação por janela)
  seen: new Map(), // `${deviceId}|${field}|${valor}` → ts (evento novo + legado = aplica uma vez)
  relabel: false,
  summaryPending: false,
  toasts: [], // fatia B: toasts da janela (REMOVE), mostrados no fim da publicação
  moved: new Map(), // fatia B: deviceId → { label, domain, profile } — toast no fechamento do modal
  closeTimers: new Set(),
  // { reemit, hydrate, requestSummary, currentCustomerId, computeEnergyStatus, fetchDeviceValue,
  //   periodSig } — ligados pelo orquestrador
  hooks: null,
  handlers: null,
};

// ── Fatia B (ED-1462): REMOVE (owner), RESTATUS, MOVE-DOMAIN, toasts ────────────
// Entradas reservadas no overlay do device (mesmo escopo por customer — RFC-0243 §3.2):
//  - __tombstone { domains: Set, rev, reason }: o device não volta nesses domínios na próxima
//    hidratação DESTE dashboard (owner trocado → todos; MOVE → todos menos o destino);
//  - __move { from, to, rev, snapshot, state: 'pending'|'ready'|'empty', value, fetching }:
//    item injetado no destino na fronteira de publicação até a linha do alias chegar (§3.5).
const SETTINGS_TOMBSTONE = '__tombstone';
const SETTINGS_MOVE = '__move';
const SETTINGS_MODAL_CLOSED_FALLBACK = 'myio:settings-modal-closed';
const SETTINGS_CLOSE_CHECK_MS = 600; // publicação (150 ms) + render do TELEMETRY
const SETTINGS_DOMAIN_LABELS = { energy: 'Energia', water: 'Água', temperature: 'Temperatura' };
const SETTINGS_GROUP_LABELS = {
  lojas: 'Lojas',
  entrada: 'Entrada',
  areacomum: 'Área Comum',
  transformadores: 'Transformadores',
  ocultos: 'Ocultos',
  caixadagua: "Caixa d'Água",
  climatizavel: 'Climatizável',
  nao_climatizavel: 'Não climatizável',
};

/** Pendente (MOVE ainda sem valor) ou "sem leitura": card visível, fora de somas, médias e contagens. */
function _settingsCountsInTotals(item) {
  return !(item && (item._settingsPending || item._settingsNoReading));
}

function _settingsToast(type, message) {
  try {
    window.MyIOLibrary?.MyIOToast?.[type]?.(message, 5000);
  } catch {
    // toast é opcional
  }
}

function _settingsTombstoned(device, domain) {
  const tomb = device?.get(SETTINGS_TOMBSTONE);
  return !!tomb && tomb.domains.has(domain);
}

/**
 * RESTATUS (§3.4): recalcula o status do card de ENERGIA a partir do status BASE de
 * conectividade guardado no item, com o profile e os limites ATUAIS do item.
 */
function _settingsRestatus(item, domain) {
  if (domain !== 'energy' || !item || !item._baseConnectivityStatus) return false;
  const compute = _settingsLive.hooks?.computeEnergyStatus;
  if (typeof compute !== 'function') return false;
  try {
    item.deviceStatus = compute(item._baseConnectivityStatus, {
      ...(item._statusInputs || {}),
      deviceProfile: item.deviceProfile || '',
      deviceMapInstaneousPower: item.deviceMapInstaneousPower || null,
    });
    return true;
  } catch (err) {
    LogHelper.warn('[MAIN_VIEW] RFC-0243: RESTATUS falhou:', err);
    return false;
  }
}

/** Tira o item de todos os caches de domínio (allItems / items / manualItems). Devolve os domínios afetados. */
function _settingsSpliceFromCaches(deviceId, domains, onRemoved) {
  const touched = [];
  for (const domain of domains) {
    const cached = window.MyIOOrchestratorData?.[domain];
    if (!cached) continue;
    let removed = false;
    for (const k of ['allItems', 'items', 'manualItems']) {
      if (!Array.isArray(cached[k])) continue;
      const kept = cached[k].filter((it) => {
        const hit = _settingsItemKey(it) === deviceId || it?.id === deviceId;
        if (hit && onRemoved) onRemoved(it, domain);
        return !hit;
      });
      if (kept.length !== cached[k].length) removed = true;
      cached[k] = kept;
    }
    if (removed) touched.push(domain);
  }
  return touched;
}

/** REMOVE (AC-5): owner trocado para outro customer → sai deste dashboard (caches, índices, tombstone). */
function _settingsRemoveDevice(customer, deviceId) {
  const device = _settingsDeviceEntry(customer, deviceId);
  device.set(SETTINGS_TOMBSTONE, {
    domains: new Set(SETTINGS_LIVE_DOMAINS),
    rev: ++_settingsLive.rev,
    reason: 'owner',
  });
  device.delete(SETTINGS_MOVE);
  _settingsLive.moved.delete(deviceId);
  let label = '';
  const touched = _settingsSpliceFromCaches(deviceId, SETTINGS_LIVE_DOMAINS, (it) => {
    if (!label) label = it.label || it.entityLabel || it.name || '';
    const orch = window.MyIOOrchestrator;
    if (it.entityName && orch?.entityNameToLabelMap instanceof Map) orch.entityNameToLabelMap.delete(it.entityName);
    const gcdr = it.gcdrDeviceId ? _settingsGcdrMap() : null;
    if (gcdr) {
      gcdr.delete(String(it.gcdrDeviceId));
      gcdr.delete('gcdr:' + String(it.gcdrDeviceId).substring(0, 8));
    }
  });
  const message = `${label || 'Device'} saiu deste dashboard (owner alterado)`;
  if (touched.length === 0) {
    _settingsToast('info', message); // nada em cache: só o tombstone (próxima hidratação)
    return;
  }
  for (const domain of touched) _settingsMarkDirty(domain, true);
  _settingsLive.relabel = true; // ALARM re-filtra pelos devices orquestrados
  _settingsLive.toasts.push(message);
}

/** MOVE-DOMAIN (§3.5): sai da origem (tombstone + republicação, inclusive vazia), entra no destino. */
function _settingsMoveDevice(customer, deviceId, hits, toDomain, toProfile) {
  const device = _settingsDeviceEntry(customer, deviceId);
  const source = hits[0]?.item;
  const ov = (f) => device.get(f)?.value;
  const snapshot = source
    ? { ...source }
    : { id: deviceId, tbId: deviceId, label: ov('label') || deviceId, identifier: ov('identifier') || '' };
  device.set(SETTINGS_MOVE, {
    from: hits[0]?.domain || null,
    to: toDomain,
    profile: toProfile,
    rev: ++_settingsLive.rev,
    snapshot,
    state: 'pending',
    value: null,
    fetching: false,
  });
  device.set(SETTINGS_TOMBSTONE, {
    domains: new Set(SETTINGS_LIVE_DOMAINS.filter((d) => d !== toDomain)),
    rev: _settingsLive.rev,
    reason: 'move',
  });
  // Origem (e um destino anterior de um MOVE ainda em curso): sai do cache e republica
  const others = SETTINGS_LIVE_DOMAINS.filter((d) => d !== toDomain);
  for (const domain of _settingsSpliceFromCaches(deviceId, others)) _settingsMarkDirty(domain, true);
  // Destino já carregado: o item pendente entra na próxima publicação (e dispara a leitura);
  // destino não carregado: entra na primeira hidratação dele.
  const target = window.MyIOOrchestratorData?.[toDomain];
  if (target && Array.isArray(target.allItems || target.items)) _settingsMarkDirty(toDomain, true);
  _settingsLive.moved.set(deviceId, {
    label: snapshot.label || snapshot.entityLabel || 'Device',
    domain: toDomain,
    profile: toProfile,
  });
}

/** Item injetado no destino de um MOVE: identidade do snapshot + valor pendente / lido / "sem leitura". */
function _settingsMoveItem(deviceId, move) {
  const done = move.state !== 'pending';
  const value = done ? move.value : null;
  const s = move.snapshot || {};
  const item = {
    ...s,
    tbId: deviceId,
    id: s.id || deviceId,
    deviceProfile: move.profile,
    deviceType: move.profile,
    effectiveDeviceType: move.profile,
    value,
    consumption: value,
    perc: 0,
    labelWidget: null,
    groupLabel: null,
    _isTankDevice: false,
    _isHidrometerDevice: false,
    _hasApiData: move.state === 'ready',
    deviceStatus: s._baseConnectivityStatus || s.deviceStatus,
    // potência instantânea do domínio de origem não vale no destino: RESTATUS fica no status base
    _statusInputs: { ...(s._statusInputs || {}), consumption: undefined },
    _loading: !done,
    _settingsInjected: true,
    _settingsPending: !done,
    _settingsNoReading: move.state === 'empty',
  };
  if (move.to === 'temperature') {
    item.temperature = value;
    item.temperatureNoRecentReading = move.state === 'empty';
  }
  return item;
}

/** Valor do device no destino (O-8b). Resposta tardia (contexto, período ou outro MOVE) é descartada. */
function _settingsMoveFetch(customer, deviceId) {
  const move = _settingsCustomerOverrides(customer, false)?.get(deviceId)?.get(SETTINGS_MOVE);
  if (!move || move.fetching || move.state !== 'pending') return null;
  move.fetching = true;
  const ctx = _settingsCaptureContext();
  const rev = move.rev;
  const hooks = _settingsLive.hooks || {};
  const period = hooks.periodSig?.();
  const ingestionId = move.snapshot?.ingestionId;
  const fetcher = hooks.fetchDeviceValue;
  const request =
    typeof fetcher === 'function' && ingestionId
      ? Promise.resolve().then(() => fetcher(move.to, ingestionId))
      : Promise.resolve(null);
  const finish = (res) => {
    if (!_settingsContextValid(ctx)) return;
    const current = _settingsCustomerOverrides(_settingsCurrentCustomer(), false)?.get(deviceId)?.get(SETTINGS_MOVE);
    if (!current || current.rev !== rev) return; // owner trocado ou outro MOVE começou
    current.fetching = false;
    if (hooks.periodSig && hooks.periodSig() !== period) return; // período mudou: a nova hidratação relê
    const raw = res && res.value;
    const value = raw === null || raw === undefined || !Number.isFinite(Number(raw)) ? null : Number(raw);
    current.state = value === null ? 'empty' : 'ready';
    current.value = value;
    _settingsMarkDirty(current.to, true);
  };
  return request.then(finish, (err) => {
    LogHelper.warn('[MAIN_VIEW] RFC-0243: leitura do device movido falhou:', err);
    finish(null);
  });
}

/** Card do device na tela? 'visible' | 'hidden' (renderizado, mas filtrado) | 'absent'. */
function _settingsCardOnScreen(deviceId) {
  const els = document.querySelectorAll(`.device-card-centered[data-entity-id="${String(deviceId).replace(/"/g, '')}"]`);
  if (els.length === 0) return 'absent';
  for (const el of Array.from(els)) if (el.getClientRects().length > 0) return 'visible';
  return 'hidden';
}

/** O-7: no fechamento do modal, MAIN avisa quando o card movido não está na tela. */
function _settingsOnModalClosed(deviceId) {
  const info = _settingsLive.moved.get(deviceId);
  if (!info) return;
  _settingsLive.moved.delete(deviceId);
  const timer = setTimeout(() => {
    _settingsLive.closeTimers.delete(timer);
    const where = _settingsCardOnScreen(deviceId);
    if (where === 'visible') return; // o TELEMETRY rola até o card e destaca
    let group = null;
    try {
      group = window.MyIOLibrary?.resolveGroup?.({ deviceProfile: info.profile }, undefined, info.domain)?.group || null;
    } catch {
      group = null;
    }
    const dest = `${SETTINGS_DOMAIN_LABELS[info.domain] || info.domain}${group ? ` → ${SETTINGS_GROUP_LABELS[group] || group}` : ''}`;
    _settingsToast('info', `${info.label} movido para ${dest}${where === 'hidden' ? ' (oculto pelo filtro atual)' : ''}`);
  }, SETTINGS_CLOSE_CHECK_MS);
  _settingsLive.closeTimers.add(timer);
}

function _settingsLiveEventName() {
  // Lib antiga sem o símbolo → nome literal (mesmo valor)
  return window.MyIOLibrary?.DEVICE_SETTINGS_CHANGED_EVENT || SETTINGS_LIVE_EVENT_FALLBACK;
}

function _settingsStable(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? '';
  if (Array.isArray(value)) return `[${value.map(_settingsStable).join(',')}]`;
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${_settingsStable(value[k])}`).join(',')}}`;
}

/** Mesma normalização da lib (normalizeSettingValue): JSON objeto ≡ string, strings aparadas. */
function _settingsNorm(value) {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') {
    const s = value.trim();
    if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
      try {
        return _settingsStable(JSON.parse(s));
      } catch {
        return s;
      }
    }
    return s;
  }
  if (typeof value === 'object') return _settingsStable(value);
  return String(value);
}

function _settingsCurrentCustomer() {
  try {
    const fromHook = _settingsLive.hooks?.currentCustomerId?.();
    if (fromHook) return String(fromHook);
  } catch {
    // hook opcional
  }
  return String(window.MyIOOrchestrator?.customerTB_ID || window.__myioCustomerTB_ID || '');
}

/** Contexto capturado no início de uma operação assíncrona (hidratação). */
function _settingsCaptureContext() {
  return { contextRev: _settingsLive.contextRev, customer: _settingsCurrentCustomer(), rev: _settingsLive.rev };
}

/** Resposta de outro contexto (destroy / troca de shopping) → descartar. */
function _settingsContextValid(ctx) {
  if (!ctx) return true;
  if (ctx.contextRev !== _settingsLive.contextRev) return false;
  const current = _settingsCurrentCustomer();
  return !(ctx.customer && current && ctx.customer !== current);
}

/**
 * Domínio de um deviceProfile (RFC-0207: só o profile). A regra mora SÓ na lib
 * (`resolveProfileDomain`, ED-1453) e chega aqui por `settingsProfileDomain` — a mesma do
 * modal de Settings (shopping: SOLENOIDE = energia, por ora). Usada pelo createOrchestratorItem
 * e pelo handler do Settings. Profile vazio → null (o chamador decide o default).
 * Lib antiga sem `settingsProfileDomain`: cai em `getDomainFromProfile` (existe em todos os
 * bundles), mantendo só a exceção do shopping para SOLENOIDE.
 */
function _settingsProfileDomain(profile) {
  if (!String(profile ?? '').trim()) return null;
  const lib = window.MyIOLibrary;
  try {
    if (typeof lib?.settingsProfileDomain === 'function') return lib.settingsProfileDomain(profile);
    if (/SOLENOIDE/i.test(String(profile))) return 'energy';
    if (typeof lib?.getDomainFromProfile === 'function') return lib.getDomainFromProfile(profile);
  } catch (err) {
    LogHelper.warn('[MAIN_VIEW] domínio do deviceProfile indisponível na lib:', err);
  }
  return null;
}

function _settingsItemKey(item) {
  return String(item?.tbId || item?.id || '');
}

/** Overlay do customer atual. Troca de shopping encerra o contexto: os demais são descartados. */
function _settingsCustomerOverrides(customer, create) {
  if (customer) {
    for (const key of Array.from(_settingsLive.overrides.keys())) {
      if (key !== customer) _settingsLive.overrides.delete(key);
    }
  }
  let map = _settingsLive.overrides.get(customer);
  if (!map && create) {
    map = new Map();
    _settingsLive.overrides.set(customer, map);
  }
  return map || null;
}

/** Overlay de um device (criado sob demanda) no customer do dashboard. */
function _settingsDeviceEntry(customer, deviceId) {
  const map = _settingsCustomerOverrides(customer, true);
  let device = map.get(deviceId);
  if (!device) {
    device = new Map();
    map.set(deviceId, device);
  }
  return device;
}

function _settingsRecordOverrides(customer, deviceId, changes, crossDomainTarget) {
  const device = _settingsDeviceEntry(customer, deviceId);
  const rev = ++_settingsLive.rev;
  for (const field of Object.keys(SETTINGS_LIVE_FIELD_PROPS)) {
    if (!changes[field]) continue;
    device.set(field, {
      value: field === 'log_annotations' ? _settingsTbAnnotations(changes[field].to) : changes[field].to,
      rev,
      ts: Date.now(),
      // Perfil de outro domínio (MOVE-DOMAIN): só vale nas publicações do domínio de destino
      targetDomain: field === 'deviceProfile' ? crossDomainTarget || null : null,
    });
  }
}

/** Itens em cache do device (tbId || id) — domínio sugerido primeiro, depois os demais. */
function _settingsFindCachedItems(deviceId, domainHint, strictDomain) {
  const hint = SETTINGS_LIVE_DOMAINS.includes(domainHint) ? domainHint : null;
  const order = strictDomain
    ? [hint].filter(Boolean)
    : [hint, ...SETTINGS_LIVE_DOMAINS.filter((d) => d !== hint)].filter(Boolean);
  for (const domain of order) {
    const cached = window.MyIOOrchestratorData?.[domain];
    const list = cached?.allItems || cached?.items;
    if (!Array.isArray(list)) continue;
    const hits = list.filter((item) => _settingsItemKey(item) === deviceId || item?.id === deviceId);
    if (hits.length) return hits.map((item) => ({ domain, item }));
  }
  return [];
}

function _settingsReadField(item, field) {
  if (field === 'label') return item?.label;
  return item?.[SETTINGS_LIVE_FIELD_PROPS[field]];
}

/** PATCH de um campo canônico (label: campos derivados; o `name` técnico é mantido). */
function _settingsApplyField(item, field, value) {
  if (!item) return;
  if (field === 'label') {
    const label = String(value ?? '');
    item.label = label;
    item.labelOrName = label;
    item.entityLabel = label;
    return;
  }
  if (field === 'deviceProfile') {
    // deviceType/effectiveDeviceType são espelhos legados do profile (createOrchestratorItem)
    const previous = item.deviceProfile;
    if (!item.deviceType || item.deviceType === previous) item.deviceType = value;
    if (!item.effectiveDeviceType || item.effectiveDeviceType === previous) item.effectiveDeviceType = value;
  }
  // AC-6: GCDR `system` nunca chega ao card (o modal já filtra; defesa no consumidor)
  if (field === 'log_annotations') value = _settingsTbAnnotations(value);
  item[SETTINGS_LIVE_FIELD_PROPS[field]] = value;
}

function _settingsGcdrMap() {
  const orch = window.MyIOOrchestrator;
  if (!orch) return null;
  if (!(orch.gcdrDeviceNameMap instanceof Map)) orch.gcdrDeviceNameMap = new Map();
  return orch.gcdrDeviceNameMap;
}

/** gcdrDeviceId trocou: remove as chaves antigas do índice do ALARM e indexa as novas. */
function _settingsReindexGcdr(item, oldId, newId) {
  const map = _settingsGcdrMap();
  if (!map) return;
  if (oldId) {
    map.delete(String(oldId));
    map.delete('gcdr:' + String(oldId).substring(0, 8));
  }
  const label = item?.label || item?.entityLabel || '';
  if (newId && label) {
    map.set(String(newId), label);
    map.set('gcdr:' + String(newId).substring(0, 8), label);
  }
  _settingsLive.relabel = true;
}

/** RELABEL: campos derivados + índices de nome (ALARM / tooltip de alarmes do HEADER). */
function _settingsRelabel(item, newLabel) {
  const label = String(newLabel ?? '');
  _settingsApplyField(item, 'label', label);
  const orch = window.MyIOOrchestrator;
  if (orch && item?.entityName) {
    if (!(orch.entityNameToLabelMap instanceof Map)) orch.entityNameToLabelMap = new Map();
    orch.entityNameToLabelMap.set(item.entityName, label);
  }
  const gcdrId = item?.gcdrDeviceId;
  const map = gcdrId ? _settingsGcdrMap() : null;
  if (map && label) {
    // set explícito — o build a partir do ctx.data só grava chaves ausentes (!has)
    map.set(String(gcdrId), label);
    map.set('gcdr:' + String(gcdrId).substring(0, 8), label);
  }
  _settingsLive.relabel = true;
}

/**
 * Fronteira de publicação: TODA lista que chega ao emitProvide passa por aqui.
 *  - sem `ctx` (cache / re-emissão): aplica o overlay;
 *  - com `ctx` (resposta de hidratação, autoritativa): contexto antigo → null (descartar);
 *    um campo só sai do overlay quando o eco do TB traz o MESMO valor e a hidratação
 *    começou depois da gravação (rev); senão o overlay vence.
 * Fatia B: tombstones saem da lista; o destino de um MOVE-DOMAIN recebe o item injetado até a
 * linha do seu alias chegar (que então vence — de-dup); limites/perfil reaplicados → RESTATUS.
 * Devolve uma lista NOVA (o chamador publica o retorno).
 */
function _applySettingsOverrides(domain, items, ctx) {
  if (ctx && !_settingsContextValid(ctx)) return null;
  if (!Array.isArray(items)) return items;
  const customer = _settingsCurrentCustomer();
  const map = _settingsCustomerOverrides(customer, false);
  if (!map || map.size === 0) return items;

  // De-dup (§3.5.7): a linha autoritativa do alias do destino encerra o MOVE
  for (const item of items) {
    if (item?._settingsInjected) continue;
    const device = map.get(_settingsItemKey(item));
    if (device?.get(SETTINGS_MOVE)?.to === domain) device.delete(SETTINGS_MOVE);
  }

  const out = [];
  const present = new Set();
  const applyFields = (item, device, authoritative) => {
    let restatus = false;
    for (const [field, ov] of Array.from(device.entries())) {
      if (field.startsWith('__')) continue;
      if (ov.targetDomain && ov.targetDomain !== domain) continue;
      if (
        authoritative &&
        ov.rev <= ctx.rev &&
        _settingsNorm(_settingsReadField(item, field)) === _settingsNorm(ov.value)
      ) {
        device.delete(field); // TB confirmou o valor
        continue;
      }
      _settingsApplyField(item, field, ov.value);
      if (field === 'deviceMapInstaneousPower' || field === 'deviceProfile') restatus = true;
    }
    if (restatus) _settingsRestatus(item, domain);
  };

  for (const item of items) {
    const key = _settingsItemKey(item);
    const device = map.get(key);
    if (!device) {
      out.push(item);
      present.add(key);
      continue;
    }
    if (item?._settingsInjected) {
      // item injetado vindo do cache: regenerado com o estado atual do MOVE (ou descartado)
      const move = device.get(SETTINGS_MOVE);
      if (!move || move.to !== domain || present.has(key)) continue;
      const fresh = _settingsMoveItem(key, move);
      applyFields(fresh, device, false);
      out.push(fresh);
      present.add(key);
      continue;
    }
    if (_settingsTombstoned(device, domain)) continue;
    applyFields(item, device, !!ctx);
    if (device.size === 0) map.delete(key);
    out.push(item);
    present.add(key);
  }

  // Destino de um MOVE-DOMAIN sem a linha do alias: injeta o item (pendente até o valor chegar)
  for (const [key, device] of Array.from(map.entries())) {
    const move = device.get(SETTINGS_MOVE);
    if (!move || move.to !== domain || present.has(key)) continue;
    const injected = _settingsMoveItem(key, move);
    applyFields(injected, device, false);
    out.push(injected);
    present.add(key);
    if (move.state === 'pending' && !move.fetching) {
      setTimeout(() => _settingsMoveFetch(customer, key), 0); // fora do emitProvide em curso
    }
  }
  return out;
}

function _settingsSchedule(domain) {
  if (_settingsLive.timers.has(domain)) return;
  _settingsLive.timers.set(
    domain,
    setTimeout(() => _settingsFlush(domain), SETTINGS_LIVE_PUBLISH_MS)
  );
}

function _settingsMarkDirty(domain, summary) {
  const dirty = _settingsLive.dirty.get(domain) || { summary: false };
  dirty.summary = dirty.summary || !!summary;
  _settingsLive.dirty.set(domain, dirty);
  _settingsSchedule(domain);
}

function _settingsMarkRehydrate(domain) {
  if (!SETTINGS_LIVE_DOMAINS.includes(domain)) return;
  _settingsLive.rehydrate.add(domain);
  _settingsSchedule(domain);
}

/** Fim da janela de um domínio: uma publicação; ao fechar a última, ALARM + requestSummary uma vez. */
function _settingsFlush(domain) {
  _settingsLive.timers.delete(domain);
  const hooks = _settingsLive.hooks || {};
  const dirty = _settingsLive.dirty.get(domain);
  _settingsLive.dirty.delete(domain);
  const needsRehydrate = _settingsLive.rehydrate.delete(domain);
  if (dirty) {
    try {
      const customer = _settingsCurrentCustomer();
      hooks.reemit?.([domain], customer || undefined, { allowEmpty: true });
    } catch (err) {
      LogHelper.warn(`[MAIN_VIEW] RFC-0243: falha ao republicar ${domain}:`, err);
    }
    if (dirty.summary) _settingsLive.summaryPending = true;
  } else if (needsRehydrate) {
    try {
      hooks.hydrate?.(domain);
    } catch (err) {
      LogHelper.warn(`[MAIN_VIEW] RFC-0243: falha ao hidratar ${domain}:`, err);
    }
  }
  if (_settingsLive.timers.size > 0) return;
  // Fatia B: toasts da janela (REMOVE) — a MAIN é a dona dos toasts (O-7)
  for (const message of _settingsLive.toasts.splice(0)) _settingsToast('info', message);
  if (_settingsLive.relabel) {
    _settingsLive.relabel = false;
    // O ALARM reenriquece a lista já aberta com os índices de nome (sem novo fetch)
    window.dispatchEvent(
      new CustomEvent('myio:orchestrated-devices-updated', {
        detail: { source: 'settings', count: window.MyIOOrchestrator?.gcdrDeviceNameMap?.size || 0 },
      })
    );
  }
  if (_settingsLive.summaryPending) {
    _settingsLive.summaryPending = false;
    try {
      hooks.requestSummary?.();
    } catch {
      // ENERGY summary é opcional neste dashboard
    }
  }
}

/** Campos ainda não aplicados nesta janela (o mesmo valor do evento novo + legado = uma vez). */
function _settingsFreshChanges(deviceId, changes) {
  const now = Date.now();
  for (const [key, ts] of Array.from(_settingsLive.seen.entries())) {
    if (now - ts >= SETTINGS_LIVE_PUBLISH_MS) _settingsLive.seen.delete(key);
  }
  const fresh = {};
  for (const field of Object.keys(changes || {})) {
    const change = changes[field];
    if (!change || typeof change !== 'object') continue;
    if (field === 'attributes') {
      fresh.attributes = change;
      continue;
    }
    const key = `${deviceId}|${field}|${_settingsNorm(change.to)}`;
    if (_settingsLive.seen.has(key)) continue;
    _settingsLive.seen.set(key, now);
    fresh[field] = change;
  }
  return fresh;
}

function _onDeviceSettingsChanged(detail) {
  if (!detail || !Array.isArray(detail.entities) || detail.entities.length === 0) return;
  const customer = _settingsCurrentCustomer();
  if (detail.dashboardCustomerId && customer && String(detail.dashboardCustomerId) !== customer) {
    LogHelper.log(`[MAIN_VIEW] RFC-0243: evento de outro shopping (${detail.dashboardCustomerId}) ignorado`);
    return;
  }
  const customerKey = customer || String(detail.dashboardCustomerId || '');

  for (const entity of detail.entities) {
    const deviceId = String(entity?.deviceId || '');
    if (!deviceId) continue;
    const changes = _settingsFreshChanges(deviceId, entity.changes);

    // REMOVE (fatia B, AC-5): owner de outro customer → o device sai deste dashboard
    if (changes.ownerCustomerId && customerKey) {
      const newOwner = String(changes.ownerCustomerId.to || '');
      if (newOwner && newOwner !== customerKey) {
        _settingsRemoveDevice(customerKey, deviceId);
        continue;
      }
      // voltou para este dashboard: some o tombstone (reaparece na próxima hidratação)
      const back = _settingsCustomerOverrides(customerKey, false)?.get(deviceId);
      if (back?.get(SETTINGS_TOMBSTONE)?.reason === 'owner') back.delete(SETTINGS_TOMBSTONE);
    }

    const fields = Object.keys(changes).filter((f) => SETTINGS_LIVE_FIELD_PROPS[f]);
    if (fields.length === 0) continue; // só informativo (attributes / Type TB)

    const hits = _settingsFindCachedItems(deviceId, detail.domain, detail._strictDomain === true);

    // MOVE-DOMAIN (fatia B, §3.5): origem e destino resolvidos ANTES de aplicar o perfil
    let crossDomainTarget = null;
    if (changes.deviceProfile) {
      const toDomain = _settingsProfileDomain(changes.deviceProfile.to);
      const fromDomain =
        hits[0]?.domain ||
        (changes.deviceProfile.from ? _settingsProfileDomain(changes.deviceProfile.from) : null) ||
        detail.domain ||
        null;
      if (toDomain && fromDomain && toDomain !== fromDomain) crossDomainTarget = toDomain;
    }

    _settingsRecordOverrides(customerKey, deviceId, changes, crossDomainTarget);

    if (hits.length === 0) {
      if (crossDomainTarget) _settingsMoveDevice(customerKey, deviceId, hits, crossDomainTarget, changes.deviceProfile.to);
      else if (detail.domain) _settingsMarkRehydrate(detail.domain);
      continue;
    }

    // Ordem do mapa de campos: gcdrDeviceId antes do label
    const ordered = Object.keys(SETTINGS_LIVE_FIELD_PROPS).filter((f) => fields.includes(f));
    for (const { domain, item } of hits) {
      let applied = false;
      let summary = false;
      let restatus = false;
      for (const field of ordered) {
        const to = changes[field].to;
        if (field === 'deviceProfile' && crossDomainTarget) continue;
        if (field === 'exclude_groups_totals') {
          if (domain !== 'energy') continue; // água: sem regra de exclusão no summary (RFC-0243 §7)
          summary = true;
        }
        if (field === 'label') {
          _settingsRelabel(item, to);
        } else if (field === 'gcdrDeviceId') {
          const oldId = item.gcdrDeviceId;
          _settingsApplyField(item, field, to);
          _settingsReindexGcdr(item, oldId, to);
        } else {
          _settingsApplyField(item, field, to);
        }
        // RESTATUS (§3.4): limites novos ou perfil novo (a faixa aplicada pode mudar)
        if (field === 'deviceMapInstaneousPower' || field === 'deviceProfile') restatus = true;
        applied = true;
      }
      if (restatus) _settingsRestatus(item, domain);
      if (applied) _settingsMarkDirty(domain, summary);
    }

    if (crossDomainTarget) {
      _settingsMoveDevice(customerKey, deviceId, hits, crossDomainTarget, changes.deviceProfile.to);
    } else if (changes.deviceProfile) {
      // troca de grupo no mesmo domínio: toast no fechamento se o card não estiver na tela
      const { domain, item } = hits[0];
      _settingsLive.moved.set(deviceId, {
        label: item.label || item.entityLabel || 'Device',
        domain,
        profile: changes.deviceProfile.to,
      });
    }
  }
}

/** log_annotations do card: só as do TB (sem `system` do GCDR — §3.6 / AC-6). */
function _settingsTbAnnotations(doc) {
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.annotations)) return doc;
  if (!doc.annotations.some((a) => a && a.type === 'system')) return doc;
  return { ...doc, annotations: doc.annotations.filter((a) => !(a && a.type === 'system')) };
}

function _settingsLiveRegister() {
  // Remount (controller avaliado de novo): solta os handlers da avaliação anterior
  const previous = window.__myioSettingsLiveHandlers;
  if (previous) {
    window.removeEventListener(previous.eventName, previous.onSettings);
    window.removeEventListener('myio:device-exclusion-updated', previous.onLegacyExclusion);
    if (previous.onModalClosed) window.removeEventListener(previous.closedEventName, previous.onModalClosed);
  }
  const handlers = {
    eventName: _settingsLiveEventName(),
    closedEventName: window.MyIOLibrary?.SETTINGS_MODAL_CLOSED_EVENT || SETTINGS_MODAL_CLOSED_FALLBACK,
    onModalClosed: (ev) => {
      const id = ev && ev.detail && ev.detail.deviceId;
      if (id) _settingsOnModalClosed(String(id));
    },
    onSettings: (ev) => {
      try {
        _onDeviceSettingsChanged(ev && ev.detail);
      } catch (err) {
        LogHelper.error('[MAIN_VIEW] RFC-0243: erro ao aplicar device-settings-changed:', err);
      }
    },
    // Emissor legado (ExclusionGroupsTab antigo / outras telas): adaptador do handler novo —
    // só energia, busca por tbId || id, sem mutar o periodKey do cache.
    onLegacyExclusion: (ev) => {
      const d = ev && ev.detail;
      if (!d || !d.deviceId) return;
      LogHelper.log(`[MAIN_VIEW] Configuração de exclusão atualizada para o device ${d.deviceId}.`);
      try {
        _onDeviceSettingsChanged({
          source: 'exclusion',
          domain: 'energy',
          _strictDomain: true,
          entities: [
            { deviceId: String(d.deviceId), changes: { exclude_groups_totals: { to: d.exclude_groups_totals } } },
          ],
        });
      } catch (err) {
        LogHelper.error('[MAIN_VIEW] RFC-0243: erro ao aplicar device-exclusion-updated:', err);
      }
    },
  };
  window.addEventListener(handlers.eventName, handlers.onSettings);
  window.addEventListener('myio:device-exclusion-updated', handlers.onLegacyExclusion);
  window.addEventListener(handlers.closedEventName, handlers.onModalClosed);
  _settingsLive.handlers = handlers;
  window.__myioSettingsLiveHandlers = handlers;
}

/** onDestroy: tira os listeners, cancela as janelas e sobe a revisão do contexto. */
function _settingsLiveDispose() {
  const handlers = _settingsLive.handlers;
  if (handlers) {
    window.removeEventListener(handlers.eventName, handlers.onSettings);
    window.removeEventListener('myio:device-exclusion-updated', handlers.onLegacyExclusion);
    window.removeEventListener(handlers.closedEventName, handlers.onModalClosed);
    if (window.__myioSettingsLiveHandlers === handlers) window.__myioSettingsLiveHandlers = null;
    _settingsLive.handlers = null;
  }
  for (const timer of _settingsLive.timers.values()) clearTimeout(timer);
  _settingsLive.timers.clear();
  for (const timer of _settingsLive.closeTimers) clearTimeout(timer);
  _settingsLive.closeTimers.clear();
  _settingsLive.toasts.length = 0;
  _settingsLive.moved.clear();
  _settingsLive.dirty.clear();
  _settingsLive.rehydrate.clear();
  _settingsLive.seen.clear();
  _settingsLive.relabel = false;
  _settingsLive.summaryPending = false;
  _settingsLive.overrides.clear();
  _settingsLive.contextRev += 1;
}

/**
 * RFC-0243 §3.6 (fatia A2) — `MyIOOrchestrator.findDevicesByIdentifier(identifier)`.
 * Devices DESTE painel com o mesmo identifier (LUC), sem diferenciar maiúsculas/espaços, em
 * TODOS os aliases do datasource da MAIN (energia, água, temperatura), hidratados ou não.
 * Fonte: as linhas cruas do `ctx.data` (dataKey `identifier`). Complemento: os itens já
 * hidratados (`MyIOOrchestratorData[*].allItems`) para um device cujo alias não traz o
 * dataKey `identifier`. O overlay de settings vence (um LUC trocado agora já vale aqui).
 * Sem linhas nem cache → []. O modal (lib `findSpaceSiblings`) exclui o device aberto.
 * @param {Array} rows - self.ctx.data
 * @param {string} identifier
 * @param {Object} aliasesByDomain - { energy: 'all3fs', ... } (ALLOWED_ALIASES_BY_DOMAIN)
 * @returns {Array<{tbId, name, label, deviceProfile, domain, identifier, gcdrDeviceId}>}
 */
function _settingsFindDevicesByIdentifier(rows, identifier, aliasesByDomain) {
  const wanted = String(identifier ?? '')
    .trim()
    .toLowerCase();
  if (!wanted) return [];
  const domainByAlias = {};
  for (const [domain, alias] of Object.entries(aliasesByDomain || {})) {
    domainByAlias[String(alias).toLowerCase()] = domain;
  }

  const byId = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const ds = row?.datasource;
    const tbId = ds?.entityId?.id || ds?.entityId;
    if (!tbId || typeof tbId !== 'string') continue;
    if (ds.entityType && ds.entityType !== 'DEVICE') continue;
    let entry = byId.get(tbId);
    if (!entry) {
      const alias = String(ds.aliasName || ds.name || '').toLowerCase();
      entry = {
        tbId,
        name: ds.entityName || '',
        label: ds.entityLabel || ds.entityName || '',
        domain: domainByAlias[alias] || null,
      };
      byId.set(tbId, entry);
    }
    const key = String(row?.dataKey?.name || '').toLowerCase();
    const val = row?.data?.[0]?.[1] ?? null;
    if (key === 'identifier') entry.identifier = val;
    else if (key === 'deviceprofile') entry.deviceProfile = val;
    else if (key === 'gcdrdeviceid') entry.gcdrDeviceId = val;
    else if (key === 'label' && val && String(val).trim() !== '') entry.label = val;
  }

  // Complemento: alias sem o dataKey `identifier` → item já hidratado
  for (const domain of SETTINGS_LIVE_DOMAINS) {
    const cached = window.MyIOOrchestratorData?.[domain];
    const list = cached?.allItems || cached?.items;
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const tbId = _settingsItemKey(item);
      if (!tbId) continue;
      const entry = byId.get(tbId) || { tbId, name: item.entityName || item.name || '', label: '', domain };
      if (entry.identifier === undefined || entry.identifier === null || entry.identifier === '') {
        entry.identifier = item.identifier;
      }
      if (!entry.deviceProfile) entry.deviceProfile = item.deviceProfile;
      if (!entry.gcdrDeviceId) entry.gcdrDeviceId = item.gcdrDeviceId;
      if (!entry.label) entry.label = item.label || item.entityLabel || '';
      if (!entry.domain) entry.domain = domain;
      byId.set(tbId, entry);
    }
  }

  // Overlay de settings (troca de LUC/etiqueta ainda não ecoada pelo TB)
  const overrides = _settingsCustomerOverrides(_settingsCurrentCustomer(), false);
  const out = [];
  for (const entry of byId.values()) {
    const ov = overrides?.get(entry.tbId);
    if (ov?.get(SETTINGS_TOMBSTONE)?.reason === 'owner') continue; // saiu deste dashboard (fatia B)
    const current = ov?.get('identifier') ? ov.get('identifier').value : entry.identifier;
    if (
      String(current ?? '')
        .trim()
        .toLowerCase() !== wanted
    )
      continue;
    const deviceProfile = ov?.get('deviceProfile') ? ov.get('deviceProfile').value : entry.deviceProfile;
    out.push({
      tbId: entry.tbId,
      name: entry.name || '',
      label: (ov?.get('label') ? ov.get('label').value : entry.label) || entry.name || '',
      deviceProfile: deviceProfile || null,
      domain: ov?.get(SETTINGS_MOVE)?.to || entry.domain || _settingsProfileDomain(deviceProfile) || null,
      identifier: current,
      gcdrDeviceId: (ov?.get('gcdrDeviceId') ? ov.get('gcdrDeviceId').value : entry.gcdrDeviceId) || null,
    });
  }
  return out;
}

/**
 * RFC-0243 fatia C (AC-14) — `MyIOOrchestrator.getObservedDeviceProfiles(domain)`.
 * Valores de `deviceProfile` em uso NESTE painel, para as sugestões do combobox do Settings
 * (lib `getDeviceProfileSuggestions`). Mesma fonte de `findDevicesByIdentifier`: as linhas cruas
 * do `ctx.data` (todos os aliases) + os itens já hidratados; o overlay de settings vence (perfil
 * trocado agora, device movido de domínio, owner removido). Domínio do device: movimento do
 * overlay → alias → regra única `_settingsProfileDomain`. Sem `domain` → todos os domínios.
 * Sem linhas nem cache → []. Lib antiga simplesmente não chama.
 * @param {Array} rows - self.ctx.data
 * @param {string} [domain] - 'energy' | 'water' | 'temperature'
 * @param {Object} aliasesByDomain - ALLOWED_ALIASES_BY_DOMAIN
 * @returns {Array<{profile: string, count: number}>} mais usados primeiro
 */
function _settingsObservedDeviceProfiles(rows, domain, aliasesByDomain) {
  const domainByAlias = {};
  for (const [dom, alias] of Object.entries(aliasesByDomain || {})) {
    domainByAlias[String(alias).toLowerCase()] = dom;
  }

  const byId = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const ds = row?.datasource;
    const tbId = ds?.entityId?.id || ds?.entityId;
    if (!tbId || typeof tbId !== 'string') continue;
    if (ds.entityType && ds.entityType !== 'DEVICE') continue;
    let entry = byId.get(tbId);
    if (!entry) {
      entry = { domain: domainByAlias[String(ds.aliasName || ds.name || '').toLowerCase()] || null };
      byId.set(tbId, entry);
    }
    if (String(row?.dataKey?.name || '').toLowerCase() === 'deviceprofile') {
      entry.deviceProfile = row?.data?.[0]?.[1] ?? null;
    }
  }
  for (const dom of SETTINGS_LIVE_DOMAINS) {
    const cached = window.MyIOOrchestratorData?.[dom];
    const list = cached?.allItems || cached?.items;
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const tbId = _settingsItemKey(item);
      if (!tbId) continue;
      const entry = byId.get(tbId) || { domain: dom };
      if (!entry.deviceProfile) entry.deviceProfile = item.deviceProfile;
      if (!entry.domain) entry.domain = dom;
      byId.set(tbId, entry);
    }
  }

  const overrides = _settingsCustomerOverrides(_settingsCurrentCustomer(), false);
  const counts = new Map();
  for (const [tbId, entry] of byId) {
    const ov = overrides?.get(tbId);
    if (ov?.get(SETTINGS_TOMBSTONE)?.reason === 'owner') continue; // saiu deste dashboard
    const profile = String((ov?.get('deviceProfile') ? ov.get('deviceProfile').value : entry.deviceProfile) ?? '').trim();
    if (!profile) continue;
    const dom = ov?.get(SETTINGS_MOVE)?.to || entry.domain || _settingsProfileDomain(profile) || null;
    if (domain && dom !== domain) continue;
    const key = profile.toUpperCase();
    const hit = counts.get(key);
    if (hit) hit.count += 1;
    else counts.set(key, { profile, count: 1 });
  }
  return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.profile.localeCompare(b.profile));
}

/** O orquestrador liga a publicação (reemitLoadedDomains / hydrateDomain / requestSummary). */
function _settingsLiveBind(hooks) {
  _settingsLive.hooks = hooks || null;
}

// Módulo (antes de qualquer await do onInit — CLAUDE.md padrão 1)
_settingsLiveRegister();
// ── fim RFC-0243 ──────────────────────────────────────────────────────────────────

let SHORT_DELAY_IN_MINS_TO_BYPASS_OFFLINE_STATUS = 60; // overridden in onInit from settingsSchema
// ========== ORCHESTRATOR SINGLETON ==========

const MyIOOrchestrator = (() => {
  // ========== PHASE 1: BUSY OVERLAY MANAGEMENT (RFC-0044/RFC-0054) ==========
  // RFC-0137: Using LoadingSpinner component instead of custom busy overlay
  const BUSY_OVERLAY_ID = 'myio-orchestrator-busy-overlay'; // Kept for backwards compatibility

  // BUGFIX BUSY-RACE: o estado do busy é um SINGLETON em window. Este módulo pode
  // ser avaliado mais de uma vez (widget duplicado entre estados TB) e cada avaliação
  // tinha seu próprio contador activeRequests + instância de spinner sobre o MESMO
  // DOM compartilhado — o hideGlobalBusy de uma instância (contador zerado) matava o
  // overlay da outra com fetch em voo, deixando a tela em branco até o provide-data.
  const _busyCtl = (window.__myioBusyCtl = window.__myioBusyCtl || {
    spinner: null,
    state: {
      isVisible: false,
      timeoutId: null,
      startTime: null,
      currentDomain: null,
      requestCount: 0,
    },
    activeRequests: new Map(),
    lastProvide: new Map(),
    pendingHideId: null,
  });

  /**
   * RFC-0137: Get or create LoadingSpinner instance
   * Uses MyIOLibrary.createLoadingSpinner if available, falls back to legacy overlay
   */
  function getLoadingSpinner() {
    if (_busyCtl.spinner) return _busyCtl.spinner;

    // Try to use new LoadingSpinner from myio-js-library
    const MyIOLibrary = window.MyIOLibrary;
    if (MyIOLibrary && typeof MyIOLibrary.createLoadingSpinner === 'function') {
      _busyCtl.spinner = MyIOLibrary.createLoadingSpinner({
        minDisplayTime: 800, // Minimum 800ms to avoid flash
        // BUGFIX BUSY-RACE: 60s de teto (era 25s). É rede de segurança contra estado
        // travado, não o esconderijo normal — cargas reais (Moxuara ~35s) estouravam
        // os 25s e o spinner sumia com a tela ainda em branco. showGlobalBusy re-arma
        // este timer a cada novo request via spinner.show().
        maxTimeout: 60000,
        message: 'Carregando dados...',
        spinnerType: 'double',
        theme: 'dark',
        // accent segue a paleta do dashboard (o componente lê --myio-brand-700,
        // setado no documentElement pelo MAIN_VIEW). showProgress = barra sob a
        // mensagem (indeterminada; setProgress p/ % quando houver etapas).
        showProgress: true,
        showTimer: false, // Set to true for debugging
        onTimeout: () => {
          LogHelper.warn('[Orchestrator] RFC-0137: LoadingSpinner max timeout reached');
          // Emit recovery event for other widgets to handle
          window.dispatchEvent(
            new CustomEvent('myio:busy-timeout-recovery', {
              detail: { domain: globalBusyState.currentDomain, duration: 25000 },
            })
          );
          showRecoveryNotification();
        },
        onComplete: () => {
          LogHelper.log('[Orchestrator] RFC-0137: LoadingSpinner hidden');
        },
      });
      LogHelper.log('[Orchestrator] RFC-0137: LoadingSpinner initialized from MyIOLibrary');
    } else {
      LogHelper.warn(
        '[Orchestrator] RFC-0137: MyIOLibrary.createLoadingSpinner not available, using legacy overlay'
      );
    }

    return _busyCtl.spinner;
  }

  // BUGFIX BUSY-RACE: aliases do singleton — todas as avaliações do módulo
  // enxergam e mutam o MESMO estado (contadores, cooldown, hide pendente).
  const globalBusyState = _busyCtl.state;

  // RFC-0054: contador por domínio e cooldown pós-provide
  const activeRequests = _busyCtl.activeRequests; // domain -> count
  const lastProvide = _busyCtl.lastProvide; // domain -> { periodKey, at }

  function getActiveTotal() {
    let total = 0;
    activeRequests.forEach((v) => {
      total += v || 0;
    });
    return total;
  }

  /**
   * RFC-0107: Creates the contract loading modal DOM with domain breakdown
   * Shows loading progress for Energy, Water, and Temperature domains
   * with expandable details for each group (entries, common area, stores)
   */
  function ensureOrchestratorBusyDOM() {
    let el = document.getElementById(BUSY_OVERLAY_ID);
    if (el) return el;

    el = document.createElement('div');
    el.id = BUSY_OVERLAY_ID;
    el.style.cssText = `
    position: fixed;
    inset: 0;
    background: rgba(150, 132, 181, 0.45);
    backdrop-filter: blur(5px);
    display: none;
    align-items: center;
    justify-content: center;
    z-index: 99999;
    font-family: 'Nunito', system-ui, sans-serif;
  `;

    const container = document.createElement('div');
    container.id = `${BUSY_OVERLAY_ID}-container`;
    container.style.cssText = `
    background: #2d1458;
    color: #fff;
    border-radius: 18px;
    padding: 28px 32px;
    box-shadow: 0 12px 40px rgba(0,0,0,0.35);
    border: 1px solid rgba(255,255,255,0.1);
    min-width: 400px;
    max-width: 500px;
  `;

    // RFC-0107: Contract loading modal with domain details
    container.innerHTML = `
      <!-- Header with spinner -->
      <div style="display:flex; align-items:center; gap:12px; margin-bottom:20px;">
        <div class="contract-spinner" style="
            width:22px;height:22px;border-radius:50%;
            border:3px solid rgba(255,255,255,.25);
            border-top-color:#ffffff; animation:spin .9s linear infinite;"></div>
        <div id="${BUSY_OVERLAY_ID}-message" style="font-weight:600; font-size:16px; letter-spacing:.2px;">
          Carregando contrato...
        </div>
      </div>

      <!-- Domain sections -->
      <div id="${BUSY_OVERLAY_ID}-domains" style="display:flex; flex-direction:column; gap:10px;">

        <!-- Energy Domain -->
        <div class="domain-section" data-domain="energy" style="
            background:rgba(255,255,255,0.08); border-radius:12px; overflow:hidden;">
          <div class="domain-header" style="
              display:flex; align-items:center; justify-content:space-between;
              padding:12px 14px; cursor:pointer;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="font-size:20px;">⚡</span>
              <span style="font-weight:500;">Energia</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <span class="domain-status" style="
                  width:18px; height:18px; border-radius:50%;
                  border:2px solid rgba(255,255,255,0.3);
                  display:flex; align-items:center; justify-content:center;
                  font-size:10px;"></span>
              <span class="domain-count" style="font-size:13px; opacity:0.7;">--</span>
              <span class="expand-arrow" style="font-size:12px; transition:transform 0.2s;">▼</span>
            </div>
          </div>
          <div class="domain-details">
            <div class="detail-row" style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.08);">
              <span style="font-size:12px; opacity:0.8;">Entradas</span>
              <span class="detail-entries" style="font-size:12px; font-weight:500;">--</span>
            </div>
            <div class="detail-row" style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.08);">
              <span style="font-size:12px; opacity:0.8;">Área Comum</span>
              <span class="detail-commonArea" style="font-size:12px; font-weight:500;">--</span>
            </div>
            <div class="detail-row" style="display:flex; justify-content:space-between; padding:8px 0;">
              <span style="font-size:12px; opacity:0.8;">Lojas</span>
              <span class="detail-stores" style="font-size:12px; font-weight:500;">--</span>
            </div>
          </div>
        </div>

        <!-- Water Domain -->
        <div class="domain-section" data-domain="water" style="
            background:rgba(255,255,255,0.08); border-radius:12px; overflow:hidden;">
          <div class="domain-header" style="
              display:flex; align-items:center; justify-content:space-between;
              padding:12px 14px; cursor:pointer;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="font-size:20px;">💧</span>
              <span style="font-weight:500;">Água</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <span class="domain-status" style="
                  width:18px; height:18px; border-radius:50%;
                  border:2px solid rgba(255,255,255,0.3);
                  display:flex; align-items:center; justify-content:center;
                  font-size:10px;"></span>
              <span class="domain-count" style="font-size:13px; opacity:0.7;">--</span>
              <span class="expand-arrow" style="font-size:12px; transition:transform 0.2s;">▼</span>
            </div>
          </div>
          <div class="domain-details">
            <div class="detail-row" style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.08);">
              <span style="font-size:12px; opacity:0.8;">Entradas</span>
              <span class="detail-entries" style="font-size:12px; font-weight:500;">--</span>
            </div>
            <div class="detail-row" style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.08);">
              <span style="font-size:12px; opacity:0.8;">Área Comum</span>
              <span class="detail-commonArea" style="font-size:12px; font-weight:500;">--</span>
            </div>
            <div class="detail-row" style="display:flex; justify-content:space-between; padding:8px 0;">
              <span style="font-size:12px; opacity:0.8;">Lojas</span>
              <span class="detail-stores" style="font-size:12px; font-weight:500;">--</span>
            </div>
          </div>
        </div>

        <!-- Temperature Domain -->
        <div class="domain-section" data-domain="temperature" style="
            background:rgba(255,255,255,0.08); border-radius:12px; overflow:hidden;">
          <div class="domain-header" style="
              display:flex; align-items:center; justify-content:space-between;
              padding:12px 14px; cursor:pointer;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="font-size:20px;">🌡️</span>
              <span style="font-weight:500;">Temperatura</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <span class="domain-status" style="
                  width:18px; height:18px; border-radius:50%;
                  border:2px solid rgba(255,255,255,0.3);
                  display:flex; align-items:center; justify-content:center;
                  font-size:10px;"></span>
              <span class="domain-count" style="font-size:13px; opacity:0.7;">--</span>
              <span class="expand-arrow" style="font-size:12px; transition:transform 0.2s;">▼</span>
            </div>
          </div>
          <div class="domain-details">
            <div class="detail-row" style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.08);">
              <span style="font-size:12px; opacity:0.8;">Climatizados</span>
              <span class="detail-internal" style="font-size:12px; font-weight:500;">--</span>
            </div>
            <div class="detail-row" style="display:flex; justify-content:space-between; padding:8px 0;">
              <span style="font-size:12px; opacity:0.8;">Lojas</span>
              <span class="detail-stores" style="font-size:12px; font-weight:500;">--</span>
            </div>
          </div>
        </div>

      </div>

      <!-- Validation status (hidden by default) -->
      <div id="${BUSY_OVERLAY_ID}-status" style="
          margin-top:16px; padding:12px 14px; border-radius:10px;
          background:rgba(255,255,255,0.05); display:none;">
      </div>

      <!-- Action buttons -->
      <div id="${BUSY_OVERLAY_ID}-actions" style="
          display:flex; gap:10px; margin-top:16px; justify-content:flex-end;">
        <button class="contract-pause-btn" style="
            padding:8px 16px; border-radius:8px; border:1px solid rgba(255,255,255,0.2);
            background:rgba(255,255,255,0.1); color:#fff; font-size:13px;
            cursor:pointer; display:flex; align-items:center; gap:6px;
            transition:all 0.2s ease;">
          <span class="pause-icon">⏸</span>
          <span class="pause-text">Pausar</span>
        </button>
        <button class="contract-close-btn" style="
            padding:8px 16px; border-radius:8px; border:none;
            background:#81c784; color:#1a1a2e; font-size:13px; font-weight:500;
            cursor:not-allowed; opacity:0.5; display:flex; align-items:center; gap:6px;
            transition:all 0.2s ease;" disabled>
          <span>✓</span>
          <span>Fechar</span>
        </button>
      </div>
    `;

    el.appendChild(container);
    document.body.appendChild(el);

    // Add CSS animation and expand styles
    if (!document.querySelector('#myio-busy-styles')) {
      const styleEl = document.createElement('style');
      styleEl.id = 'myio-busy-styles';
      styleEl.textContent = `
      @keyframes spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      #${BUSY_OVERLAY_ID} .domain-section .domain-details {
        max-height: 0;
        overflow: hidden;
        transition: max-height 0.3s ease-out, padding 0.3s ease-out;
        padding: 0 14px;
        background: rgba(0,0,0,0.15);
      }
      #${BUSY_OVERLAY_ID} .domain-section.expanded .domain-details {
        max-height: 200px;
        padding: 8px 14px 12px 14px;
      }
      #${BUSY_OVERLAY_ID} .domain-section.expanded .expand-arrow {
        transform: rotate(180deg);
      }
      #${BUSY_OVERLAY_ID} .domain-section .domain-header {
        user-select: none;
      }
      #${BUSY_OVERLAY_ID} .domain-section.loaded .domain-status {
        background: rgba(76,175,80,0.3);
        border-color: #81c784;
        color: #81c784;
      }
      #${BUSY_OVERLAY_ID} .domain-section.loaded .domain-count {
        opacity: 1;
        color: #81c784;
      }
      #${BUSY_OVERLAY_ID} .domain-section.error .domain-status {
        background: rgba(244,67,54,0.3);
        border-color: #ef5350;
        color: #ef5350;
      }
      #${BUSY_OVERLAY_ID} .domain-section.error .domain-count {
        opacity: 1;
        color: #ef5350;
      }
      #${BUSY_OVERLAY_ID} .contract-pause-btn:hover {
        background: rgba(255,255,255,0.2);
        border-color: rgba(255,255,255,0.4);
      }
      #${BUSY_OVERLAY_ID} .contract-pause-btn.paused {
        background: rgba(239,83,80,0.2);
        border-color: #ef5350;
      }
      #${BUSY_OVERLAY_ID} .contract-close-btn:not(:disabled):hover {
        background: #66bb6a;
      }
    `;
      document.head.appendChild(styleEl);
    }

    // RFC-0107: Set up button event listeners
    setupContractModalButtons(el);

    return el;
  }

  /**
   * RFC-0107: Sets up event listeners for pause, close buttons and domain expand
   */
  function setupContractModalButtons(modalEl) {
    const pauseBtn = modalEl.querySelector('.contract-pause-btn');
    const closeBtn = modalEl.querySelector('.contract-close-btn');

    // Initialize pause state
    window._contractModalPaused = false;

    // Domain header expand/collapse handlers
    const domainHeaders = modalEl.querySelectorAll('.domain-header');
    domainHeaders.forEach((header) => {
      header.addEventListener('click', () => {
        const section = header.parentElement;
        section.classList.toggle('expanded');
        LogHelper.log(
          `[RFC-0107] Domain ${section.dataset.domain} ${
            section.classList.contains('expanded') ? 'expanded' : 'collapsed'
          }`
        );
      });
    });

    // Pause button handler
    if (pauseBtn) {
      pauseBtn.addEventListener('click', () => {
        window._contractModalPaused = !window._contractModalPaused;
        const icon = pauseBtn.querySelector('.pause-icon');
        const text = pauseBtn.querySelector('.pause-text');

        if (window._contractModalPaused) {
          // Paused state
          icon.textContent = '▶';
          text.textContent = 'Retomar';
          pauseBtn.classList.add('paused');
          LogHelper.log('[RFC-0107] Contract modal auto-close paused');

          // Clear auto-close timeout
          if (window._contractModalAutoCloseId) {
            clearTimeout(window._contractModalAutoCloseId);
            window._contractModalAutoCloseId = null;
          }
        } else {
          // Resumed state
          icon.textContent = '⏸';
          text.textContent = 'Pausar';
          pauseBtn.classList.remove('paused');
          LogHelper.log('[RFC-0107] Contract modal auto-close resumed');

          // Restart auto-close timer (15 seconds)
          window._contractModalAutoCloseId = setTimeout(() => {
            if (!window._contractModalPaused && window.MyIOOrchestrator?.hideGlobalBusy) {
              LogHelper.log('[RFC-0107] Auto-closing contract modal');
              // RFC-GAP-FIX: Pass 'contract' domain so energy/water/temp active requests are preserved.
              window.MyIOOrchestrator.hideGlobalBusy('contract');
            }
          }, 15000);
        }
      });
    }

    // Close button handler
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        if (!closeBtn.disabled) {
          LogHelper.log('[RFC-0107] Contract modal closed by user');
          if (window._contractModalAutoCloseId) {
            clearTimeout(window._contractModalAutoCloseId);
            window._contractModalAutoCloseId = null;
          }
          if (window.MyIOOrchestrator?.hideGlobalBusy) {
            window.MyIOOrchestrator.hideGlobalBusy();
          }
        }
      });
    }
  }

  /**
   * RFC-0107: Updates a domain section in the contract loading modal
   * @param {string} domain - Domain name (energy, water, temperature)
   * @param {Object} counts - Device counts object
   * @param {boolean} isLoaded - Whether domain data is loaded
   * @param {boolean} hasError - Whether there's a validation error
   */
  function updateContractModalDomain(domain, counts, isLoaded = false, hasError = false) {
    const el = document.getElementById(BUSY_OVERLAY_ID);
    if (!el) return;

    const section = el.querySelector(`.domain-section[data-domain="${domain}"]`);
    if (!section) return;

    // Update total count
    const totalCount = counts?.total || 0;
    const countEl = section.querySelector('.domain-count');
    if (countEl) {
      countEl.textContent = `${totalCount} dispositivos`;
    }

    // Update status icon
    const statusEl = section.querySelector('.domain-status');
    if (statusEl && isLoaded) {
      statusEl.textContent = hasError ? '!' : '✓';
    }

    // Update detail rows based on domain
    if (domain === 'energy' || domain === 'water') {
      const entriesEl = section.querySelector('.detail-entries');
      const commonAreaEl = section.querySelector('.detail-commonArea');
      const storesEl = section.querySelector('.detail-stores');
      if (entriesEl) entriesEl.textContent = counts?.entries || 0;
      if (commonAreaEl) commonAreaEl.textContent = counts?.commonArea || 0;
      if (storesEl) storesEl.textContent = counts?.stores || 0;
    } else if (domain === 'temperature') {
      const internalEl = section.querySelector('.detail-internal');
      const storesEl = section.querySelector('.detail-stores');
      if (internalEl) internalEl.textContent = counts?.internal || 0;
      if (storesEl) storesEl.textContent = counts?.stores || 0;
    }

    // Add loaded/error class
    section.classList.remove('loaded', 'error');
    if (isLoaded) {
      section.classList.add(hasError ? 'error' : 'loaded');
    }
  }

  /**
   * RFC-0107: Updates the validation status in the contract loading modal
   * @param {boolean} isValid - Validation result
   * @param {string} message - Status message
   */
  function updateContractModalStatus(isValid, message) {
    const el = document.getElementById(BUSY_OVERLAY_ID);
    if (!el) return;

    const statusEl = el.querySelector(`#${BUSY_OVERLAY_ID}-status`);
    if (!statusEl) return;

    statusEl.style.display = 'block';

    if (isValid) {
      statusEl.style.background = 'rgba(76,175,80,0.2)';
      statusEl.innerHTML = `<span style="color:#81c784; font-size:13px;">✓ ${
        message || 'Contrato validado com sucesso'
      }</span>`;
    } else {
      statusEl.style.background = 'rgba(244,67,54,0.2)';
      statusEl.innerHTML = `<span style="color:#ef5350; font-size:13px;">⚠ ${
        message || 'Problemas detectados na validação'
      }</span>`;
    }
  }

  // RFC-0137: Configurable delay before hiding spinner after data is confirmed loaded
  const SPINNER_HIDE_DELAY_MS = 2000; // 2 seconds delay after data confirmed

  // PHASE 1: Centralized busy management with extended timeout
  // RFC-0137: Now uses LoadingSpinner component from myio-js-library
  function showGlobalBusy(
    domain = 'unknown',
    message = 'Carregando dados...',
    timeoutMs = 25000,
    options = {}
  ) {
    // RFC-0137: Support force flag to bypass cooldown (for user-initiated actions)
    const { force = false } = options;

    // RFC-0054: cooldown - não reabrir modal se acabou de prover dados
    // RFC-0137: Skip cooldown check if force=true (user clicked "Carregar")
    if (!force) {
      const lp = lastProvide.get(domain);
      if (lp && Date.now() - lp.at < 30000) {
        LogHelper.log(`[Orchestrator] ⏸️ Cooldown active for ${domain}, skipping showGlobalBusy()`);
        return;
      }
    } else {
      LogHelper.log(`[Orchestrator] 🔓 RFC-0137: Force flag set, bypassing cooldown for ${domain}`);
      // Clear lastProvide to reset cooldown state
      lastProvide.delete(domain);
    }
    const totalBefore = getActiveTotal();
    const prev = activeRequests.get(domain) || 0;
    activeRequests.set(domain, prev + 1);
    LogHelper.log(
      `[Orchestrator] 📊 Active requests for ${domain}: ${prev + 1} (totalBefore=${totalBefore})`
    );

    // BUGFIX BUSY-RACE: um request novo invalida qualquer hide atrasado agendado.
    // Sem isso, o performHide de 2s (RFC-0137 "Dados carregados!") de um hide anterior
    // disparava DEPOIS deste show e matava o overlay com o fetch em pleno voo —
    // tela em branco até o provide-data chegar (bug relatado no Moxuara).
    if (_busyCtl.pendingHideId) {
      clearTimeout(_busyCtl.pendingHideId);
      _busyCtl.pendingHideId = null;
      LogHelper.log(`[Orchestrator] ⏹️ Pending delayed hide cancelled by new request (${domain})`);
    }

    // RFC-0137: Try to use new LoadingSpinner component
    const spinner = getLoadingSpinner();

    if (spinner) {
      // Use new LoadingSpinner component
      if (totalBefore === 0 && !spinner.isShowing()) {
        globalBusyState.isVisible = true;
        globalBusyState.currentDomain = domain;
        globalBusyState.startTime = Date.now();
        globalBusyState.requestCount++;

        // Show spinner with Portuguese message
        spinner.show(message || 'Carregando dados...');
        LogHelper.log(`[Orchestrator] 🔄 RFC-0137: LoadingSpinner shown for ${domain}`);
      } else {
        // BUGFIX BUSY-RACE: spinner.show() num spinner já visível NÃO pisca — só
        // re-arma o maxTimeout (atividade nova = mais tempo de rede de segurança)
        // e atualiza a mensagem. updateMessage sozinho deixava o timer do primeiro
        // show() estourar no meio de cargas longas.
        globalBusyState.isVisible = true;
        spinner.show(options.silent ? undefined : message || 'Carregando dados...');
        if (!options.silent) {
          LogHelper.log(`[Orchestrator] 🔄 RFC-0137: LoadingSpinner refreshed (already showing)`);
        }
      }
    } else {
      // Fallback to legacy busy overlay
      const el = ensureOrchestratorBusyDOM();
      const messageEl = el.querySelector(`#${BUSY_OVERLAY_ID}-message`);

      if (messageEl) {
        messageEl.textContent = message || 'Carregando dados...';
      }

      if (totalBefore === 0) {
        globalBusyState.isVisible = true;
        globalBusyState.currentDomain = domain;
        globalBusyState.startTime = Date.now();
        globalBusyState.requestCount++;
        el.style.display = 'flex';
      }
    }

    // Clear existing timeout
    if (globalBusyState.timeoutId) {
      clearTimeout(globalBusyState.timeoutId);
      globalBusyState.timeoutId = null;
    }

    // RFC-0048: Start widget monitoring (will be stopped by hideGlobalBusy)
    // Only monitor real data domains — 'contract' and other UI-only domains must not trigger hydrateDomain
    const REAL_DATA_DOMAINS = ['energy', 'water', 'temperature'];
    if (window.MyIOOrchestrator?.widgetBusyMonitor && REAL_DATA_DOMAINS.includes(domain)) {
      window.MyIOOrchestrator.widgetBusyMonitor.startMonitoring(domain);
    }

    // PHASE 1: Extended timeout (25s instead of 10s)
    // Note: LoadingSpinner has its own maxTimeout, this is backup for legacy overlay
    if (!spinner) {
      globalBusyState.timeoutId = setTimeout(() => {
        LogHelper.warn(`[Orchestrator] ⏰ BUSY TIMEOUT (25s) for domain ${domain} - implementing recovery`);

        const el = document.getElementById(BUSY_OVERLAY_ID);
        if (globalBusyState.isVisible && el && el.style.display !== 'none') {
          try {
            window.dispatchEvent(
              new CustomEvent('myio:busy-timeout-recovery', {
                detail: { domain, duration: Date.now() - globalBusyState.startTime },
              })
            );
            hideGlobalBusy(domain);
            showRecoveryNotification();
          } catch (err) {
            LogHelper.error(`[Orchestrator] ❌ Error in timeout recovery:`, err);
            hideGlobalBusy(domain);
          }
        }
        globalBusyState.timeoutId = null;
      }, timeoutMs);
    }

    if (totalBefore === 0) {
      LogHelper.log(`[Orchestrator] 🔄 Global busy shown (domain=${domain})`);
    } else {
      LogHelper.log(`[Orchestrator] ⏳ Busy already visible (domain=${domain})`);
    }
  }

  // RFC-0137: Pending hide timeout for delayed hide — vive no singleton (_busyCtl.pendingHideId)

  function hideGlobalBusy(domain = null, options = {}) {
    // RFC-0137: Options for controlling hide behavior
    const { immediate = false, skipDelay = false } = options;

    // RFC-0054: decremento por domínio; se domain for nulo, força limpeza
    if (domain) {
      const prev = activeRequests.get(domain) || 0;
      // BUGFIX BUSY-RACE: hide sem show correspondente (contador já em 0) com o
      // overlay fechado é no-op — antes ele agendava um performHide atrasado que
      // matava o overlay de um show subsequente (ex.: myio:dashboard-state inicial).
      if (prev === 0 && !globalBusyState.isVisible && getActiveTotal() === 0) {
        LogHelper.log(`[Orchestrator] ⏭️ hideGlobalBusy(${domain}) ignorado — nada ativo/visível`);
        return;
      }
      const next = Math.max(0, prev - 1);
      activeRequests.set(domain, next);
      LogHelper.log(
        `[Orchestrator] ✅ hideGlobalBusy(${domain}) -> ${prev}→${next}, total=${getActiveTotal()}`
      );
      if (getActiveTotal() > 0) {
        // RFC-GAP-FIX: Contract phase done but domain data (energy/water/temp) still loading.
        // Update spinner message to reflect the transition from contract → panel loading phase.
        if (domain === 'contract') {
          const spinnerForMsg = getLoadingSpinner();
          if (spinnerForMsg?.isShowing()) {
            spinnerForMsg.updateMessage('Carregando painéis...');
            LogHelper.log(
              '[Orchestrator] 🔄 RFC-GAP-FIX: Contract done, panels still loading — message updated'
            );
          }
        }
        return; // mantém overlay enquanto houver ativas
      }
    } else {
      activeRequests.clear();
    }

    // RFC-0048: Stop widget monitoring for current domain
    if (window.MyIOOrchestrator?.widgetBusyMonitor) {
      window.MyIOOrchestrator.widgetBusyMonitor.stopAll();
    }

    // Clear any pending hide timeout
    if (_busyCtl.pendingHideId) {
      clearTimeout(_busyCtl.pendingHideId);
      _busyCtl.pendingHideId = null;
    }

    // RFC-0137: Use LoadingSpinner if available
    const spinner = getLoadingSpinner();

    // Function to actually perform the hide
    const performHide = () => {
      if (spinner && spinner.isShowing()) {
        spinner.hide();
        LogHelper.log(`[Orchestrator] ✅ RFC-0137: LoadingSpinner hidden`);
      }

      // Also hide legacy overlay if exists
      const el = document.getElementById(BUSY_OVERLAY_ID);
      if (el) {
        el.style.display = 'none';
      }

      // Clear timeout
      if (globalBusyState.timeoutId) {
        clearTimeout(globalBusyState.timeoutId);
        globalBusyState.timeoutId = null;
      }

      // Update state
      globalBusyState.isVisible = false;
      globalBusyState.currentDomain = null;
      globalBusyState.startTime = null;

      LogHelper.log(`[Orchestrator] ✅ Global busy hidden`);
    };

    // RFC-0137: Apply delay before hiding (unless immediate or skipDelay)
    if (immediate || skipDelay) {
      performHide();
    } else {
      // Show "Dados carregados!" message briefly before hiding
      if (spinner && spinner.isShowing()) {
        spinner.updateMessage('Dados carregados!');
        LogHelper.log(
          `[Orchestrator] ✅ RFC-0137: Data confirmed, waiting ${SPINNER_HIDE_DELAY_MS}ms before hiding`
        );
      }

      _busyCtl.pendingHideId = setTimeout(() => {
        // BUGFIX BUSY-RACE: se um request novo chegou durante o delay, aborta o hide
        if (getActiveTotal() > 0) {
          LogHelper.log('[Orchestrator] ⏹️ Delayed hide abortado — requests ativos novamente');
          _busyCtl.pendingHideId = null;
          return;
        }
        performHide();
        _busyCtl.pendingHideId = null;
      }, SPINNER_HIDE_DELAY_MS);
    }
  }

  // PHASE 4: Non-intrusive recovery notification
  function showRecoveryNotification() {
    const notification = document.createElement('div');
    notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: #f97316;
    color: white;
    padding: 12px 16px;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 500;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 999999;
    font-family: 'Nunito', system-ui, sans-serif;
  `;
    notification.textContent = 'Dados recarregados automaticamente';
    document.body.appendChild(notification);

    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, 4000);
  }

  // PHASE 2: Shared state management for widgets coordination
  let sharedWidgetState = {
    activePeriod: null,
    lastProcessedPeriodKey: null,
    busyWidgets: new Set(),
    mutexMap: new Map(), // RFC-0054 FIX: Mutex por dom�nio (n�o global)
  };

  // State
  const inFlight = new Map();
  const abortControllers = new Map();

  // Config will be initialized in onInit() after widgetSettings are populated
  let config = null;

  // RFC-0152c: starts as null (NOT 'energy') — the auto-triggers of RFC-0130
  // ("skip if no tab visible yet") rely on getVisibleTab() returning empty until
  // MENU/dashboard-state sets it. The old 'energy' default made the 500ms
  // auto-trigger start an energy retry loop on water-only dashboards.
  let visibleTab = null;
  let currentPeriod = null;
  let CUSTOMER_ING_ID = '';
  let CLIENT_ID = '';
  let CLIENT_SECRET = '';

  // RFC-0130: Track pending retry attempts per domain
  const pendingRetries = new Map();

  /**
   * RFC-0130: Get default period from library or build one
   * Uses same pattern as MAIN_UNIQUE_DATASOURCE
   */
  function getDefaultPeriod() {
    // Try to get from library first
    if (window.MyIOLibrary?.getDefaultPeriodCurrentMonthSoFar) {
      const period = window.MyIOLibrary.getDefaultPeriodCurrentMonthSoFar();
      LogHelper.log('[Orchestrator] 📅 Using default period from MyIOLibrary:', period);
      return period;
    }

    // Fallback: build period for last 7 days
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const formatISO = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}T00:00:00-03:00`;
    };

    const formatISOEnd = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}T23:59:59-03:00`;
    };

    const period = {
      startISO: formatISO(startOfMonth),
      endISO: formatISOEnd(now),
      granularity: 'day',
      tz: 'America/Sao_Paulo',
    };

    LogHelper.log('[Orchestrator] 📅 Built fallback default period:', period);
    return period;
  }

  /**
   * RFC-0130: Wait for period with retry and toast feedback
   * Inspired by MAIN_UNIQUE_DATASOURCE retry pattern
   * @param {string} domain - Domain to wait for
   * @param {number} maxRetries - Maximum retry attempts (default: 5)
   * @param {number} intervalMs - Interval between retries in ms (default: 3000)
   * @returns {Promise<object|null>} - Returns period object or null if timeout
   */
  async function waitForPeriodWithRetry(
    domain,
    maxRetries = RETRY_CONFIG.maxRetries,
    intervalMs = RETRY_CONFIG.intervalMs
  ) {
    const MyIOToast = window.MyIOLibrary?.MyIOToast;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      // Check if period is now available
      if (currentPeriod) {
        // Sem toast aqui: achar o período não é "dados carregados" (o success vem do hydrateDomain)
        LogHelper.log(`[Orchestrator] ✅ Period available on attempt ${attempt}:`, currentPeriod);
        return currentPeriod;
      }

      // Check if HEADER has emitted initial period
      const headerPeriod = window.__myioInitialPeriod;
      if (headerPeriod) {
        LogHelper.log(`[Orchestrator] ✅ Found __myioInitialPeriod on attempt ${attempt}:`, headerPeriod);
        currentPeriod = headerPeriod;
        return headerPeriod;
      }

      if (attempt < maxRetries) {
        LogHelper.log(`[Orchestrator] ⏳ Waiting for period, attempt ${attempt}/${maxRetries}...`);

        // Force click na aba ativa (re-anuncia a aba → HEADER emite o período → widgets recebem dados).
        // ED-1400: com deep link (#water, …) a aba-alvo é a do link, não Energia — clicar em
        // Energia devolvia o usuário para lá. Só clica quando o item .active JÁ é o da aba-alvo
        // (antes do MENU aplicar o deep link, o .active ainda é Energia → não clica).
        const _MENU_ICON_BY_DOMAIN = { energy: '⚡', water: '💧', temperature: '🌡️', alarm: '🔔' };
        const _targetDomain = window.MyIOUtils?.getDeepLink?.()?.domain || 'energy';
        const _targetIcon = _MENU_ICON_BY_DOMAIN[_targetDomain];
        const energiaElement = _targetIcon
          ? document.querySelector(`a.menu-item.active[data-icon="${_targetIcon}"]`)
          : null;
        if (energiaElement) {
          energiaElement.click();
          LogHelper.log(`[Orchestrator] 🖱️ Force clicked energia element on attempt ${attempt}`);
        }

        // No boot o período costuma chegar em 1–2 tentativas: só avisa se a espera for real
        if (MyIOToast && attempt >= 4) {
          MyIOToast.warning(
            `Aguardando configuração de período... Tentativa ${attempt}/${maxRetries}`,
            intervalMs - 500
          );
        }

        // Wait before next attempt
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }
    }

    // RFC-0130: After all retries failed, use default period as final fallback
    LogHelper.warn(
      `[Orchestrator] ⚠️ Period not available after ${maxRetries} attempts - using default period`
    );
    const defaultPeriod = getDefaultPeriod();
    currentPeriod = defaultPeriod;
    window.__myioInitialPeriod = defaultPeriod;

    // Emit the default period so other widgets know
    window.dispatchEvent(
      new CustomEvent('myio:update-date', {
        detail: { period: defaultPeriod },
      })
    );

    return defaultPeriod;
  }

  /**
   * RFC-0130: Request data with automatic retry if period is not yet available
   * @param {string} domain - Domain to request data for
   * @param {object} providedPeriod - Period object (optional)
   */
  async function requestDataWithRetry(domain, providedPeriod = null) {
    // RFC-0152c: skip disabled domains entirely (same guard as request-data listener)
    if (widgetSettings?.domainsEnabled && widgetSettings.domainsEnabled[domain] === false) {
      LogHelper.log(`[Orchestrator] ⏭️ Domain ${domain} disabled (domainsEnabled) — skipping retry`);
      return;
    }

    // Prevent duplicate retry loops for same domain
    if (pendingRetries.has(domain)) {
      LogHelper.log(`[Orchestrator] ⏭️ Retry already in progress for ${domain}`);
      return;
    }

    pendingRetries.set(domain, true);

    // RFC-GAP-FIX: Pre-register this domain in activeRequests BEFORE the period-wait loop.
    // Without this, the contract spinner (the only active domain) closes at T≈15s while
    // waitForPeriodWithRetry is still polling — leaving activeRequests empty and hiding the
    // spinner up to 12s before hydrateDomain even starts. Using silent:true prevents this
    // registration from overwriting the contract modal's current message.
    // The counter is balanced: hydrateDomain adds +1, its finally removes -1, AND this
    // finally below removes the +1 we add here.
    // Só faz sentido com a validação de contrato ligada e o modal ainda aberto: sem isso o
    // pré-registro abria um busy próprio no boot (até 2,3 s sobre cards já com valor) — os cards
    // provisórios do hydrateDomain já cobrem a espera.
    const holdContractBusy = !!widgetSettings.enableContractValidation && !window._contractBusyReleased;
    if (holdContractBusy) showGlobalBusy(domain, '', 180000, { silent: true });

    try {
      let period = providedPeriod || currentPeriod;

      // If no period, wait for it with retry (will use default period as fallback)
      if (!period) {
        LogHelper.log(`[Orchestrator] 🔄 No period for ${domain}, starting retry loop...`);
        period = await waitForPeriodWithRetry(domain);
        // waitForPeriodWithRetry always returns a period (uses default as fallback)
      }

      // Now hydrate with the period
      LogHelper.log(`[Orchestrator] 📡 requestDataWithRetry → hydrateDomain(${domain})`);
      await hydrateDomain(domain, period);
    } finally {
      // RFC-GAP-FIX: Release the pre-registration counter added above.
      // hydrateDomain internally calls showGlobalBusy (+1) balanced by emitProvide.hideGlobalBusy
      // and its own finally.hideGlobalBusy. This finally covers ONLY the +1 from above.
      if (holdContractBusy) hideGlobalBusy(domain, { immediate: !!window._contractBusyReleased });
      pendingRetries.delete(domain);
    }
  }

  // Credentials promise resolver for async wait
  let credentialsResolver = null;
  let credentialsPromise = new Promise((resolve) => {
    credentialsResolver = resolve;
  });

  // Metrics
  const metrics = {
    hydrationTimes: [],
    totalRequests: 0,
    errorCounts: {},

    recordHydration(domain, duration) {
      this.hydrationTimes.push({ domain, duration, timestamp: Date.now() });
      this.totalRequests++;

      if (config?.debugMode) {
        LogHelper.log(`[Orchestrator] ${domain} hydration: ${duration}ms`);
      }
    },

    recordError(domain, error) {
      this.errorCounts[domain] = (this.errorCounts[domain] || 0) + 1;
      LogHelper.error(`[Orchestrator] ${domain} error:`, error);
    },

    generateTelemetrySummary() {
      const sum = this.hydrationTimes.reduce((acc, h) => acc + h.duration, 0);
      const avg = this.hydrationTimes.length > 0 ? Math.round(sum / this.hydrationTimes.length) : 0;

      return {
        orchestrator_total_requests: this.totalRequests,
        orchestrator_avg_hydration_ms: avg,
        orchestrator_errors_total: Object.values(this.errorCounts).reduce((a, b) => a + b, 0),
      };
    },
  };

  // Request management
  function abortAllInflight() {
    for (const ac of abortControllers.values()) {
      ac.abort();
    }
    abortControllers.clear();
    inFlight.clear();
  }

  /**
   * RFC-0109 + RFC-0110: Device status calculation using centralized library function
   * Uses MyIOLibrary for consistent status across all widgets.
   *
   * Status mapping:
   * - waiting, connecting, pending → 'not_installed' (RFC-0109)
   * - bad, weak, unstable → 'weak_connection' (RFC-0109)
   * - offline + stale timestamp → 'offline' (RFC-0110)
   * - offline + fresh timestamp → 'power_on' (treat as online) (RFC-0110)
   * - online, connected, active → 'power_on' (default, TELEMETRY may override with ranges)
   *
   * @param {string|boolean|null} connectionStatus - Raw status from ThingsBoard
   * @param {object} [options] - Optional parameters for calculation
   * @param {number|null} [options.lastConnectTime] - Timestamp of last connection
   * @param {number|null} [options.lastDisconnectTime] - Timestamp of last disconnection
   * @returns {string} deviceStatus: 'power_on', 'offline', 'weak_connection', 'not_installed'
   */
  function convertConnectionStatusToDeviceStatus(connectionStatus, deviceName, options = {}) {
    const lib = window.MyIOLibrary;

    // RFC-0110 v5: Use library's calculateDeviceStatus if available
    if (lib?.calculateDeviceStatus) {
      // RFC-0130: Get delay based on device profile (stores=60d, equipment=24h, water=48h, temp=24h)
      // deviceType em desuso — profile apenas
      const deviceProfile = options.deviceProfile || '';
      const delayMins = window.MyIOUtils?.getDelayTimeConnectionInMins?.(deviceProfile);
      const shortDelayMins = SHORT_DELAY_IN_MINS_TO_BYPASS_OFFLINE_STATUS;
      const isDebugDevice = deviceName.includes('HIDR. SCMP110A') || deviceName.includes('HIDR. SCMP110A');

      if (isDebugDevice) {
        console.log('[DEBUG] >>> convertConnectionStatusToDeviceStatus called with:', {
          connectionStatus,
          options,
          deviceName,
          delayMins,
          shortDelayMins,
        });
      }

      const status = lib.calculateDeviceStatus({
        connectionStatus: connectionStatus,
        domain: options.domain || 'energy',
        telemetryTimestamp: options.telemetryTimestamp || null,
        lastActivityTime: options.lastActivityTime || null,
        delayTimeConnectionInMins: delayMins,
        shortDelayMins: shortDelayMins,
      });

      return status;
    }

    // Fallback: Simple mapping if library not available
    const normalizedStatus = String(connectionStatus || '')
      .toLowerCase()
      .trim();

    if (['waiting', 'connecting', 'pending'].includes(normalizedStatus)) {
      return 'not_installed';
    }

    if (['bad', 'weak', 'unstable', 'poor', 'degraded'].includes(normalizedStatus)) {
      return 'weak_connection';
    }

    if (['offline', 'disconnected', 'false', '0'].includes(normalizedStatus) || !connectionStatus) {
      return 'offline';
    }

    return 'power_on';
  }

  /**
   * RFC-0078: Extract power limits from mapInstantaneousPower JSON
   * Resolves inconsistencies between TB names and JSON keys with intelligent fallback
   * @param {Object} powerLimitsJSON - mapInstantaneousPower configuration
   * @param {string} deviceType - Device type to find limits for
   * @param {string} telemetryType - Telemetry type (default 'consumption')
   * @returns {Object|null} Range configuration or null
   */
  function extractLimitsFromJSON(powerLimitsJSON, deviceType, telemetryType = 'consumption') {
    if (!powerLimitsJSON || !powerLimitsJSON.limitsByInstantaneoustPowerType) {
      return null;
    }

    const telemetryConfig = powerLimitsJSON.limitsByInstantaneoustPowerType.find(
      (config) => config.telemetryType === telemetryType
    );

    if (!telemetryConfig) return null;

    // Normalize type to avoid space/case issues
    const typeUpper = String(deviceType || '')
      .toUpperCase()
      .trim();

    // 1. EXACT MATCH (ideal)
    let deviceConfig = telemetryConfig.itemsByDeviceType.find(
      (item) => String(item.deviceType).toUpperCase().trim() === typeUpper
    );

    // 2. ALIAS MATCHING
    if (!deviceConfig) {
      if (typeUpper.includes('ESCADA') || typeUpper === 'ESCADASROLANTES' || typeUpper.includes('ER ')) {
        deviceConfig = telemetryConfig.itemsByDeviceType.find((i) => i.deviceType === 'ESCADA_ROLANTE');
      } else if (typeUpper.includes('ELEVADOR') || typeUpper.includes('ELV')) {
        deviceConfig = telemetryConfig.itemsByDeviceType.find((i) => i.deviceType === 'ELEVADOR');
      } else if (typeUpper.includes('BOMBA')) {
        deviceConfig = telemetryConfig.itemsByDeviceType.find((i) => i.deviceType === 'BOMBA');
      } else if (typeUpper.includes('CHILLER')) {
        deviceConfig = telemetryConfig.itemsByDeviceType.find((i) => i.deviceType === 'CHILLER');
        if (!deviceConfig)
          deviceConfig = telemetryConfig.itemsByDeviceType.find((i) => i.deviceType === 'MOTOR');
      } else if (typeUpper.includes('FANCOIL'))
        deviceConfig = telemetryConfig.itemsByDeviceType.find((i) => i.deviceType === 'FANCOIL');
      else if (typeUpper.includes('HVAC'))
        deviceConfig = telemetryConfig.itemsByDeviceType.find((i) => i.deviceType === 'HVAC');
    }

    // 3. UNIVERSAL FALLBACK (CATCH-ALL)
    if (!deviceConfig) {
      deviceConfig = telemetryConfig.itemsByDeviceType.find((i) => i.deviceType === '3F_MEDIDOR');
      if (!deviceConfig)
        deviceConfig = telemetryConfig.itemsByDeviceType.find((i) => i.deviceType === 'MOTOR');
    }

    if (!deviceConfig) return null;

    // 4. Extract ranges
    const ranges = {
      standbyRange: { down: 0, up: 0 },
      normalRange: { down: 0, up: 0 },
      alertRange: { down: 0, up: 0 },
      failureRange: { down: 0, up: 0 },
    };

    if (deviceConfig.limitsByDeviceStatus) {
      deviceConfig.limitsByDeviceStatus.forEach((status) => {
        const vals = status.limitsValues || status.limitsVales || {};
        const baseValue = vals.baseValue ?? 0;
        const topValue = vals.topValue ?? 99999999;

        switch (status.deviceStatusName) {
          case 'standBy':
            ranges.standbyRange = { down: baseValue, up: topValue };
            break;
          case 'normal':
            ranges.normalRange = { down: baseValue, up: topValue };
            break;
          case 'alert':
            ranges.alertRange = { down: baseValue, up: topValue };
            break;
          case 'failure':
            ranges.failureRange = { down: baseValue, up: topValue };
            break;
        }
      });
    }

    return {
      ...ranges,
      source: 'json',
      metadata: {
        name: deviceConfig.name,
        matchedType: deviceConfig.deviceType,
      },
    };
  }

  /**
   * RFC-0078 + RFC-0243 §3.4 — refina o status de conectividade de um device de ENERGIA pelas
   * faixas de potência instantânea. Só um `power_on` com leitura (`consumption` definido) é
   * refinado; limites do device (deviceMapInstaneousPower, TIER 0) vencem os do customer
   * (MyIOUtils.mapInstantaneousPower, TIER 2). Usado na primeira carga (createOrchestratorItem)
   * e no RESTATUS do Settings — sempre a partir do status BASE, para um card em alerta pelos
   * limites antigos poder voltar a normal com a mesma leitura.
   * @param {string} baseStatus - status de conectividade (convertConnectionStatusToDeviceStatus)
   * @param {{connectionStatus, consumption, telemetryTimestamp, deviceProfile, deviceMapInstaneousPower}} inputs
   */
  function _computeEnergyStatus(baseStatus, inputs = {}) {
    if (baseStatus !== 'power_on' || inputs.consumption === undefined) return baseStatus;
    const raw = inputs.deviceMapInstaneousPower;
    const deviceMapLimits = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
    const customerLimits = window.MyIOUtils?.mapInstantaneousPower || null;
    const limitsToUse = deviceMapLimits || customerLimits;
    if (!limitsToUse) return baseStatus;
    // deviceType em desuso — a chave do mapInstantaneousPower é o profile
    const ranges = extractLimitsFromJSON(limitsToUse, inputs.deviceProfile || '3F_MEDIDOR', 'consumption');
    if (!ranges || typeof window.MyIOLibrary?.calculateDeviceStatusWithRanges !== 'function') return baseStatus;
    const delayMins = window.MyIOUtils?.getDelayTimeConnectionInMins?.(inputs.deviceProfile || '') ?? 1440;
    return window.MyIOLibrary.calculateDeviceStatusWithRanges({
      connectionStatus: inputs.connectionStatus,
      lastConsumptionValue: inputs.consumption,
      ranges: ranges,
      telemetryTimestamp: inputs.telemetryTimestamp,
      delayTimeConnectionInMins: delayMins,
    });
  }

  /**
   * RFC-0111: Factory function to create orchestrator items with centralized deviceStatus logic
   *
   * This function creates a standardized item object with:
   * 1. Common base fields (id, tbId, timestamps, etc.)
   * 2. Automatic deviceStatus calculation using RFC-0109/0110 logic
   * 3. Domain-specific overrides
   *
   * @param {Object} params - Parameters for item creation
   * @param {string} params.entityId - ThingsBoard entity ID
   * @param {Object} params.meta - Metadata from ctx.data
   * @param {Object} [params.apiRow] - Optional API row data for enrichment
   * @param {Object} [params.overrides] - Domain-specific field overrides
   * @returns {Object} Orchestrator item object
   */
  function createOrchestratorItem({ entityId, meta, apiRow = null, overrides = {} }) {
    let debugLabel = meta.label || meta.identifier || overrides.label || '';

    // RFC-0110 v5: Determine domain and telemetry timestamp for device status calculation
    // deviceType em desuso (2026-07-14) — domínio sai SÓ do deviceProfile
    // RFC-0243 fatia B: regra ÚNICA de domínio (lib settingsProfileDomain, a mesma do modal).
    // Reservatórios (CISTERNA / CISTERNA_ENTRADA / CAIXA_DAGUA) são água: o status usa
    // waterLevelTs/waterPercentageTs; BOMBA_CISTERNA / BOMBA_POCO são bombas (energia).
    const domain = _settingsProfileDomain(meta.deviceProfile) || 'energy';
    const isWaterDevice = domain === 'water';
    const isTempDevice = domain === 'temperature';
    // RFC-0188: Prefer lastTelemetryTs from Data Apps API (ingestion backend) over TB broker timestamps.
    // Priority: apiRow.lastTelemetryTs (direct, water/energy) → overrides.lastTelemetryTs (temperature RFC-0189) → meta timestamps
    const apiRowLastTs = apiRow?.lastTelemetryTs ? new Date(apiRow.lastTelemetryTs).getTime() : null;
    const apiLastTs = apiRowLastTs ?? overrides?.lastTelemetryTs ?? null;
    const telemetryTimestamp =
      apiLastTs ??
      (isWaterDevice
        ? meta.pulsesTs || meta.waterLevelTs || meta.waterPercentageTs
        : isTempDevice
          ? meta.temperatureTs
          : meta.consumptionTs);

    // RFC-0109 + RFC-0110 v5: Calculate deviceStatus with telemetry timestamp and lastActivityTime fallback
    // RFC-0130: Pass deviceProfile for delay time calculation (deviceType em desuso)
    const deviceProfile = meta.deviceProfile || '';
    let deviceStatus = convertConnectionStatusToDeviceStatus(meta.connectionStatus, debugLabel, {
      domain: domain,
      deviceProfile: deviceProfile,
      telemetryTimestamp: telemetryTimestamp || null,
      lastActivityTime: meta.lastActivityTime,
    });

    // RFC-0188: Log offline/bad decisions for water devices so we can trace bypass
    if ((meta.connectionStatus === 'offline' || meta.connectionStatus === 'bad') && domain === 'water') {
      const shortDelayMins = SHORT_DELAY_IN_MINS_TO_BYPASS_OFFLINE_STATUS;
      LogHelper.log(
        `[RFC-0188] Water device "${debugLabel}" connectionStatus=${meta.connectionStatus} → deviceStatus=${deviceStatus}`,
        {
          apiRowLastTs: apiRowLastTs ? new Date(apiRowLastTs).toISOString() : null,
          overridesLastTs: overrides?.lastTelemetryTs
            ? new Date(overrides.lastTelemetryTs).toISOString()
            : null,
          metaPulsesTs: meta.pulsesTs ? new Date(meta.pulsesTs).toISOString() : null,
          telemetryTimestamp: telemetryTimestamp ? new Date(telemetryTimestamp).toISOString() : null,
          shortDelayMins,
          apiRow: apiRow ? '✅ present' : '❌ null',
        }
      );
    }

    // RFC-0078: For energy devices with 'power_on' status, refine using power ranges.
    // RFC-0243 §3.4: a sequência mora em _computeEnergyStatus; o status BASE e as entradas
    // ficam no item para o RESTATUS (limites/perfil novos) partir do status base.
    const isEnergyDevice = domain === 'energy';
    const baseConnectivityStatus = deviceStatus;
    const statusInputs = {
      connectionStatus: meta.connectionStatus,
      consumption: meta.consumption,
      telemetryTimestamp: telemetryTimestamp,
    };
    if (isEnergyDevice) {
      deviceStatus = _computeEnergyStatus(baseConnectivityStatus, {
        ...statusInputs,
        deviceProfile: meta.deviceProfile,
        deviceMapInstaneousPower: meta.deviceMapInstaneousPower,
      });
    }

    // DEBUG: Forced tracking for specific device
    debugLabel = meta.label || meta.identifier || overrides.label || '';
    const isDebugDevice = debugLabel.includes('3F SCMAL3L4304ABC') || debugLabel.includes('SCMAL3L4304ABC');
    if (isDebugDevice) {
      const lib = window.MyIOLibrary;
      const delayMins = window.MyIOUtils?.getDelayTimeConnectionInMins?.(deviceProfile) ?? 1440;
      const shortDelayMins = 60;
      const telemetryStale = lib?.isTelemetryStale
        ? lib.isTelemetryStale(telemetryTimestamp, delayMins)
        : 'N/A (lib not available)';
      console.warn(`🔴 [DEBUG MAIN_VIEW RFC-0110 v5] createOrchestratorItem for "${debugLabel}":`, {
        entityId,
        connectionStatus: meta.connectionStatus,
        calculatedDeviceStatus: deviceStatus,
        // RFC-0110 v5: Domain and timestamp info
        domain,
        telemetryTimestamp,
        telemetryTimestampFormatted: telemetryTimestamp ? new Date(telemetryTimestamp).toISOString() : 'N/A',
        lastActivityTime: meta.lastActivityTime,
        lastActivityTimeFormatted: meta.lastActivityTime
          ? new Date(meta.lastActivityTime).toISOString()
          : 'N/A',
        telemetryStale,
        delayMins,
        shortDelayMins,
        now: new Date().toISOString(),
      });
    }

    // Base item with common fields
    const baseItem = {
      // Identifiers
      id: entityId,
      tbId: entityId,
      ingestionId: meta.ingestionId || null,
      identifier: meta.identifier || '',

      // Labels
      label: meta.label || meta.identifier || '',
      entityLabel: meta.label || meta.identifier || '',
      name: meta.label || meta.identifier || '',

      // Device classification — deviceType em desuso; campos legados preenchidos do profile
      deviceType: meta.deviceProfile || '',
      deviceProfile: meta.deviceProfile || '',
      effectiveDeviceType: meta.deviceProfile || null,

      // Status (RFC-0109 + RFC-0110)
      deviceStatus: deviceStatus,
      connectionStatus: meta.connectionStatus || 'unknown',
      // RFC-0243 §3.4: entradas do RESTATUS (status antes das faixas de potência)
      _baseConnectivityStatus: baseConnectivityStatus,
      _statusInputs: statusInputs,

      // Central/gateway info
      centralId: meta.centralId || apiRow?.centralId || null,
      centralName: meta.centralName || null,
      slaveId: meta.slaveId || apiRow?.slaveId || null,

      // Timestamps
      createdTime: meta.createdTime || null,
      lastActivityTime: meta.lastActivityTime || null,
      lastConnectTime: meta.lastConnectTime || null,
      lastDisconnectTime: meta.lastDisconnectTime || null,

      // RFC-0110 v5: Telemetry timestamps for offline detection
      consumptionTs: meta.consumptionTs || null,
      pulsesTs: meta.pulsesTs || null,
      waterLevelTs: meta.waterLevelTs || null,
      waterPercentageTs: meta.waterPercentageTs || null,
      temperatureTs: meta.temperatureTs || null,

      // Temperature offset - used to adjust displayed temperature value
      offSetTemperature: meta.offSetTemperature || 0,

      // Annotations
      log_annotations: meta.log_annotations || null,
      excludeGroupsTotals: meta.excludeGroupsTotals || null,

      // RFC-0198: FreshDesk tickets summary (SERVER_SCOPE tickets_items → fallback badge)
      ticketsItems: meta.ticketsItems || null,

      // RFC-0183: GCDR device UUID for AlarmServiceOrchestrator badge lookup
      gcdrDeviceId: meta.gcdrDeviceId || null,
      // RFC-0152: Per-device GCDR mapping fields (server_scope attrs for TB↔GCDR sync audit)
      gcdrCustomerId: meta.gcdrCustomerId || null,
      gcdrAssetId: meta.gcdrAssetId || null,
      gcdrSyncAt: meta.gcdrSyncAt || null,
      // ED-1354: bombas/solenoide vinculadas ao poço (null = não é poço automatizado)
      pumpBindings: meta.pumpBindings || null,
      // Retrolavagem: hidrômetros de entrada/saída (null = conta automática)
      retrolavagemBindings: meta.retrolavagemBindings || null,
      // ThingsBoard entity name (raw, before label override)
      entityName: meta.entityName || '',

      // Metadata flags
      _hasMetadata: true,
    };

    // Merge with domain-specific overrides
    return { ...baseItem, ...overrides };
  }

  /**
   * RFC-0106: Datasource alias whitelist by domain
   * Each domain has a specific datasource that contains device metadata
   */
  const ALLOWED_ALIASES_BY_DOMAIN = {
    energy: 'all3fs', // Energy domain: All3Fs datasource
    water: 'allhidrosdevices', // Water domain: AllHidrosDevices datasource
    temperature: 'alltempdevices', // Temperature domain: AllTempDevices datasource
  };

  /**
   * RFC-0106: Build metadata map from self.ctx.data
   * Reads ThingsBoard datasource data and groups by entityId
   * Returns map: ingestionId → { deviceType, deviceProfile, identifier, label, ... }
   * @param {string} domain - Domain to filter datasources ('energy' or 'water')
   */
  function buildMetadataMapFromCtxData(domain = 'energy') {
    const metadataByIngestion = new Map();
    const metadataByEntityId = new Map();

    const rows = Array.isArray(self?.ctx?.data) ? self.ctx.data : [];

    // DEBUG: Log datasources configured in widget
    const datasources = Array.isArray(self?.ctx?.datasources) ? self.ctx.datasources : [];
    LogHelper.log(`[Orchestrator] 📋 Widget datasources configured: ${datasources.length}`);
    if (datasources.length > 0) {
      const dsInfo = datasources.map((ds) => ({
        aliasName: ds.aliasName || ds.name || 'unknown',
        entityCount: ds.dataKeys?.length || 0,
        type: ds.type || 'unknown',
      }));
      LogHelper.log(`[Orchestrator] 📋 Datasource details:`, JSON.stringify(dsInfo));
    }

    if (rows.length === 0) {
      LogHelper.warn(
        `[Orchestrator] ⚠️ self.ctx.data is empty - no metadata available (${datasources.length} datasources configured)`
      );
      return { byIngestion: metadataByIngestion, byEntityId: metadataByEntityId };
    }

    // RFC-0106: Use whitelist approach - only include the specific datasource for this domain
    const allowedAlias = ALLOWED_ALIASES_BY_DOMAIN[domain] || ALLOWED_ALIASES_BY_DOMAIN.energy;
    LogHelper.log(`[Orchestrator] 📋 Using whitelist for domain '${domain}': only alias '${allowedAlias}'`);

    // DEBUG: Log all unique aliasNames found in ctx.data
    const allAliases = new Set();
    for (const row of rows) {
      const alias = row?.datasource?.aliasName || row?.datasource?.name || 'unknown';
      allAliases.add(alias);
    }
    LogHelper.log(`[Orchestrator] 📋 Datasource aliases found: ${Array.from(allAliases).join(', ')}`);

    // DEBUG: Log sample items from the allowed alias datasource
    const aliasRows = rows.filter((r) => {
      const alias = (r?.datasource?.aliasName || r?.datasource?.name || '').toLowerCase();
      return alias === allowedAlias;
    });
    if (aliasRows.length > 0) {
      // Get unique entityIds from this alias
      const entityIds = [
        ...new Set(aliasRows.map((r) => r?.datasource?.entityId?.id || r?.datasource?.entityId)),
      ].filter(Boolean);
      LogHelper.log(
        `[Orchestrator] 🔍 DEBUG: Found ${entityIds.length} unique entities in '${allowedAlias}' datasource`
      );

      // Sample: first + 2 random
      const sampleIds = [entityIds[0]];
      if (entityIds.length > 1) sampleIds.push(entityIds[Math.floor(entityIds.length / 3)]);
      if (entityIds.length > 2) sampleIds.push(entityIds[Math.floor((entityIds.length * 2) / 3)]);

      for (const sampleId of sampleIds) {
        const sampleRows = aliasRows.filter(
          (r) => (r?.datasource?.entityId?.id || r?.datasource?.entityId) === sampleId
        );
        const sampleData = {};
        for (const sr of sampleRows) {
          const key = sr?.dataKey?.name || 'unknown';
          sampleData[key] = sr?.data?.[0]?.[1] ?? null;
        }
        sampleData._entityId = sampleId;
        sampleData._entityName = sampleRows[0]?.datasource?.entityName || 'N/A';
        LogHelper.log(
          `[Orchestrator] 🔍 DEBUG Sample from '${allowedAlias}':`,
          JSON.stringify(sampleData, null, 2)
        );
      }
    }

    // DEBUG: Counter for consumption timestamp debugging
    let _debugConsumptionCount = 0;
    const _debugConsumptionMax = 8;

    // Group by entityId first - only process rows from allowed alias
    for (const row of rows) {
      // Check aliasName - only include allowed datasource (whitelist approach)
      const aliasName = (row?.datasource?.aliasName || row?.datasource?.name || '').toLowerCase();
      if (aliasName !== allowedAlias) {
        continue;
      }

      const entityId = row?.datasource?.entityId?.id || row?.datasource?.entityId || null;
      const keyName = String(row?.dataKey?.name || '').toLowerCase();
      const val = row?.data?.[0]?.[1] ?? null;

      if (!entityId) continue;

      // Get or create metadata entry
      if (!metadataByEntityId.has(entityId)) {
        metadataByEntityId.set(entityId, {
          tbId: entityId,
          entityName: row?.datasource?.entityName || row?.datasource?.name || '',
          label: row?.datasource?.entityLabel || row?.datasource?.entityName || '',
        });
      }

      const meta = metadataByEntityId.get(entityId);

      // Map dataKey values - common fields
      if (keyName === 'devicetype') meta.deviceType = val;
      else if (keyName === 'deviceprofile') meta.deviceProfile = val;
      else if (keyName === 'identifier') meta.identifier = val;
      else if (keyName === 'ingestionid') meta.ingestionId = val;
      else if (keyName === 'slaveid') meta.slaveId = val;
      else if (keyName === 'centralid') meta.centralId = val;
      else if (keyName === 'centralname') meta.centralName = val;
      else if (keyName === 'connectionstatus') {
        meta.connectionStatus = val;
        // RFC-0110: Extract timestamp of connectionStatus for stale check
        meta.connectionStatusTs = row?.data?.[0]?.[0] ?? null;
      } else if (keyName === 'lastactivitytime') meta.lastActivityTime = val;
      else if (keyName === 'createdtime') meta.createdTime = val;
      else if (keyName === 'lastconnecttime') meta.lastConnectTime = val;
      else if (keyName === 'lastdisconnecttime') meta.lastDisconnectTime = val;
      else if (keyName === 'log_annotations') meta.log_annotations = val;
      else if (keyName === 'exclude_groups_totals') meta.excludeGroupsTotals = val;
      // RFC-0198: FreshDesk tickets summary — SERVER_SCOPE attr tickets_items
      // Stored as { items: [...] }; may arrive as a JSON string from TB
      else if (keyName === 'tickets_items') {
        try {
          meta.ticketsItems = typeof val === 'string' ? JSON.parse(val) : val;
        } catch {
          meta.ticketsItems = null;
        }
      }
      // RFC-0183: GCDR device UUID — needed for AlarmServiceOrchestrator badge lookup
      else if (keyName === 'gcdrdeviceid') meta.gcdrDeviceId = val;
      // RFC-0152: Per-device GCDR mapping fields (server_scope attrs for TB↔GCDR sync audit)
      else if (keyName === 'gcdrcustomerid') meta.gcdrCustomerId = val;
      else if (keyName === 'gcdrassetid') meta.gcdrAssetId = val;
      else if (keyName === 'gcdrsyncat') meta.gcdrSyncAt = val;
      // ED-1354: poço → bombas (BOMBA_POCO) + solenoide (SERVER_SCOPE JSON)
      else if (keyName === 'pumpbindings') meta.pumpBindings = _parsePumpBindings(val);
      // Retrolavagem → hidrômetros de entrada/saída (SERVER_SCOPE JSON)
      else if (keyName === 'retrolavagembindings') meta.retrolavagemBindings = _parseRetrolavagemBindings(val);
      // Only override label if dataKey has a non-empty value
      // Otherwise keep the entityLabel/entityName fallback from initialization
      else if (keyName === 'label' && val && String(val).trim() !== '') meta.label = val;
      // Energy-specific fields
      else if (keyName === 'devicemapinstaneouspower') meta.deviceMapInstaneousPower = val;
      else if (keyName === 'consumption') {
        meta.consumption = val; // instantaneous power in Watts
        // RFC-0110: Extract timestamp for telemetry-based offline detection
        // NOTE: Timestamp 0 (epoch 1970) is invalid - ThingsBoard returns 0 when no data
        const ts = row?.data?.[0]?.[0];
        meta.consumptionTs = ts && ts > 0 ? ts : null;

        // DEBUG: Log first 8 consumption timestamps
        if (_debugConsumptionCount < _debugConsumptionMax) {
          _debugConsumptionCount++;
          console.log(`🔍 [DEBUG RFC-0110] consumption timestamp #${_debugConsumptionCount}:`, {
            entityName: meta.entityName || meta.label,
            consumption: val,
            'row.data': row?.data,
            'row.data[0]': row?.data?.[0],
            'row.data[0][0] (ts)': ts,
            'consumptionTs (final)': meta.consumptionTs,
          });
        }
      }
      // Water-specific fields
      else if (keyName === 'pulses') {
        meta.pulses = val;
        // RFC-0110: Extract timestamp for telemetry-based offline detection
        // NOTE: Timestamp 0 (epoch 1970) is invalid - ThingsBoard returns 0 when no data
        const ts = row?.data?.[0]?.[0];
        meta.pulsesTs = ts && ts > 0 ? ts : null;
      } else if (keyName === 'litersperpulse') meta.litersPerPulse = val;
      else if (keyName === 'volume') meta.volume = val;
      // Tank-specific fields (TANK/CAIXA_DAGUA)
      else if (keyName === 'water_level') {
        meta.waterLevel = val;
        // RFC-0110: Extract timestamp for telemetry-based offline detection
        // NOTE: Timestamp 0 (epoch 1970) is invalid - ThingsBoard returns 0 when no data
        const ts = row?.data?.[0]?.[0];
        meta.waterLevelTs = ts && ts > 0 ? ts : null;
      } else if (keyName === 'water_percentage') {
        meta.waterPercentage = val;
        // RFC-0110: Extract timestamp for telemetry-based offline detection
        // NOTE: Timestamp 0 (epoch 1970) is invalid - ThingsBoard returns 0 when no data
        const ts = row?.data?.[0]?.[0];
        meta.waterPercentageTs = ts && ts > 0 ? ts : null;
      }
      // Temperature-specific fields
      else if (keyName === 'temperature') {
        meta.temperature = val;
        // RFC-0110: Extract timestamp for telemetry-based offline detection
        // NOTE: Timestamp 0 (epoch 1970) is invalid - ThingsBoard returns 0 when no data
        const ts = row?.data?.[0]?.[0];
        meta.temperatureTs = ts && ts > 0 ? ts : null;
      }
      // Temperature offset field - used to adjust displayed temperature
      else if (
        keyName === 'offsettemperature' ||
        keyName === 'offSetTemperature' ||
        keyName === 'offset_temperature'
      ) {
        meta.offSetTemperature = Number(val) || 0;
        console.warn(
          `🌡️ [MAIN_VIEW] Found offSetTemperature for device "${meta.label || meta.entityName}": ${meta.offSetTemperature}`
        );
      }
    }

    // DEBUG: Log all unique dataKeys found for temperature domain
    if (domain === 'temperature') {
      const allDataKeys = new Set();
      for (const row of rows) {
        const aliasName = (row?.datasource?.aliasName || row?.datasource?.name || '').toLowerCase();
        if (aliasName === allowedAlias) {
          allDataKeys.add(row?.dataKey?.name || 'unknown');
        }
      }
      console.warn(
        `🌡️ [MAIN_VIEW DEBUG] All dataKeys found for temperature domain:`,
        Array.from(allDataKeys)
      );
    }

    // Build map by ingestionId
    for (const meta of metadataByEntityId.values()) {
      const ingestionId = meta.ingestionId;
      if (ingestionId) {
        metadataByIngestion.set(ingestionId, meta);
      }
    }

    LogHelper.log(
      `[Orchestrator] 📋 Built metadata map: ${metadataByEntityId.size} entities, ${metadataByIngestion.size} with ingestionId`
    );

    return { byIngestion: metadataByIngestion, byEntityId: metadataByEntityId };
  }

  /**
   * RFC-0106: Wait for ctx.data to be populated with datasources
   * This prevents the timing issue where API is called before ThingsBoard loads datasources
   * RFC-0138: Now also validates period when checking cache
   */
  async function waitForCtxData(maxWaitMs = 20000, checkIntervalMs = 200, domain = null, period = null) {
    const startTime = Date.now();
    // RFC-0138: Compute expected period key for cache validation
    const expectedPeriodKey = domain && period ? periodKey(domain, period) : null;

    while (Date.now() - startTime < maxWaitMs) {
      const datasources = Array.isArray(self?.ctx?.datasources) ? self.ctx.datasources : [];
      const rows = Array.isArray(self?.ctx?.data) ? self.ctx.data : [];

      // Check if we have datasources configured AND data rows
      if (datasources.length > 0 && rows.length > 0) {
        LogHelper.log(
          `[Orchestrator] ✅ ctx.data ready: ${datasources.length} datasources, ${rows.length} rows`
        );
        return true;
      }

      // RFC-0106 FIX: Check if another call already fetched data for this domain
      // RFC-0138 FIX: Also verify period matches before returning cached data
      if (domain) {
        const cachedData = window.MyIOOrchestratorData?.[domain];
        if (cachedData && (cachedData.allItems || cachedData.items || []).length > 0) {
          const cacheAge = Date.now() - (cachedData.timestamp || 0);
          const periodMatches = !expectedPeriodKey || cachedData.periodKey === expectedPeriodKey;

          if (cacheAge < 30000 && periodMatches) {
            LogHelper.log(
              `[Orchestrator] ✅ Data already available in cache for ${domain} (${cachedData.items.length} items, age: ${cacheAge}ms, period: matched) - exiting wait`
            );
            return 'cached'; // Special return to indicate cached data is available
          } else if (cacheAge < 30000 && !periodMatches) {
            LogHelper.log(
              `[Orchestrator] 🔄 RFC-0138: Cache exists but period mismatch in waitForCtxData - will fetch fresh data`
            );
            // Don't return cached, continue waiting for ctx.data or timeout
          }
        }
      }

      // Wait before next check
      await new Promise((resolve) => setTimeout(resolve, checkIntervalMs));
    }

    // Timeout - check one more time if cache is available before failing
    // RFC-0138: Also verify period matches
    if (domain) {
      const cachedData = window.MyIOOrchestratorData?.[domain];
      if (cachedData && (cachedData.allItems || cachedData.items || []).length > 0) {
        const periodMatches = !expectedPeriodKey || cachedData.periodKey === expectedPeriodKey;
        if (periodMatches) {
          LogHelper.log(
            `[Orchestrator] ✅ Timeout but cache available for ${domain} (${cachedData.items.length} items, period: matched)`
          );
          return 'cached';
        } else {
          LogHelper.log(
            `[Orchestrator] 🔄 RFC-0138: Timeout, cache exists but period mismatch for ${domain}`
          );
        }
      }
    }

    // Timeout - proceed anyway but log warning
    const datasources = Array.isArray(self?.ctx?.datasources) ? self.ctx.datasources : [];
    const rows = Array.isArray(self?.ctx?.data) ? self.ctx.data : [];
    LogHelper.warn(
      `[Orchestrator] ⚠️ ctx.data wait timeout after ${maxWaitMs}ms: ${datasources.length} datasources, ${rows.length} rows`
    );
    return false;
  }

  // RFC-0106: Track if we need to re-fetch when ctx.data becomes available
  let ctxDataWasEmpty = false;
  let lastFetchDomain = null;
  let lastFetchPeriod = null;

  // RFC-FIX-CTX: When myio:update-date fires while ThingsBoard is reloading ctx.data
  // (ctx.data temporarily empty after date change), defer hydrateDomain until ctx.data is ready.
  let _pendingDateHydrate = null; // { domain, period } | null

  /**
   * RFC-0106: Check if ctx.data has new data and trigger re-fetch if needed
   */
  function checkAndRefetchIfNeeded() {
    // RFC-FIX-CTX: Handle deferred hydrate from myio:update-date when ctx.data was empty
    if (_pendingDateHydrate) {
      const rows = Array.isArray(self?.ctx?.data) ? self.ctx.data : [];
      if (rows.length > 0) {
        LogHelper.log(
          `[Orchestrator] ✅ RFC-FIX-CTX: ctx.data now available (${rows.length} rows) - triggering deferred hydrateDomain for ${_pendingDateHydrate.domain}`
        );
        const { domain, period } = _pendingDateHydrate;
        _pendingDateHydrate = null;
        inFlight.clear();
        hydrateDomain(domain, period, { force: true });
        return;
      }
      // ctx.data still empty — keep waiting
      return;
    }

    if (!ctxDataWasEmpty || !lastFetchDomain || !lastFetchPeriod) return;

    // RFC-0140 FIX: Check if retry is locked for this domain to prevent infinite loop
    // When metadataMap.size === 0 persists, don't keep retrying
    if (window._dataLoadRetryLocked?.[lastFetchDomain]) {
      LogHelper.log(
        `[Orchestrator] ⏭️ checkAndRefetchIfNeeded: retry locked for ${lastFetchDomain}, stopping`
      );
      ctxDataWasEmpty = false;
      lastFetchDomain = null;
      lastFetchPeriod = null;
      return;
    }

    // RFC-0140 FIX: Also check if data already exists in cache (another call succeeded)
    const cachedData = window.MyIOOrchestratorData?.[lastFetchDomain];
    if (cachedData?.items?.length > 0) {
      LogHelper.log(
        `[Orchestrator] ✅ checkAndRefetchIfNeeded: data already in cache for ${lastFetchDomain} (${cachedData.items.length} items), skipping re-fetch`
      );
      ctxDataWasEmpty = false;
      lastFetchDomain = null;
      lastFetchPeriod = null;
      return;
    }

    const rows = Array.isArray(self?.ctx?.data) ? self.ctx.data : [];
    if (rows.length > 0) {
      LogHelper.log(
        `[Orchestrator] 🔄 ctx.data now available (${rows.length} rows) - triggering re-fetch for ${lastFetchDomain}`
      );
      ctxDataWasEmpty = false;

      // Clear cache and re-fetch
      inFlight.clear();
      hydrateDomain(lastFetchDomain, lastFetchPeriod);
    }
  }

  // Check periodically if ctx.data becomes available (para no onDestroy desta avaliação)
  _everyMs(checkAndRefetchIfNeeded, 2000);

  // ===== Resumo por cliente — Ingestion GET /telemetry/customers/{id}/summary =====
  // Uma chamada por domínio traz todos os dispositivos do cliente (total do período + última
  // leitura medida). Ao carregar, o domínio visível é buscado e os outros são pré-carregados em
  // sequência, então navegar entre MAIN e TELEMETRY (energia/água/temperatura) não chama a API de
  // novo. Só a troca de período (input de data) busca outra vez; a cada SUMMARY_TTL_MS também
  // (guia do Ingestion: atualizar no máximo a cada 5–15 min). Relatórios, gráficos e comparativo
  // continuam com as rotas próprias. Qualquer falha (ou lib sem fetchCustomerSummary) cai nas
  // rotas antigas (/devices/totals e série por sensor).
  const SUMMARY_TTL_MS = 10 * 60 * 1000;
  const summaryCache = new Map(); // summaryKey → { at, promise }
  let summaryQueue = Promise.resolve(); // chamadas em sequência, sem rajada paralela

  function summaryKey(domain, period) {
    // Temperatura atual não depende do período do header: sempre as últimas 24 h
    if (domain === 'temperature') return 'temperature|realtime';
    // Pelo instante, não pelo texto: o mesmo período chega como "…T03:00:00.000Z" (estado
    // inicial) e como "…T00:00:00-03:00" (header) — sem isso viravam 2 buscas.
    const ms = (iso) => {
      const t = Date.parse(iso);
      return Number.isFinite(t) ? t : String(iso);
    };
    return `${domain}|${ms(period.startISO)}|${ms(period.endISO)}`;
  }

  async function requestCustomerSummary(domain, period) {
    const MyIO =
      (typeof MyIOLibrary !== 'undefined' && MyIOLibrary) ||
      (typeof window !== 'undefined' && window.MyIOLibrary) ||
      null;
    if (!MyIO?.fetchCustomerSummary) return null; // lib antiga → rotas antigas

    if (!window.MyIOOrchestrator?.credentialsSet) {
      await Promise.race([
        credentialsPromise,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Credentials timeout after 10s')), 10000)
        ),
      ]);
    }
    const creds = window.MyIOOrchestrator?.getCredentials?.();
    if (!creds?.CLIENT_ID || !creds?.CLIENT_SECRET || !creds?.CUSTOMER_ING_ID) return null;

    const token = await MyIO.buildMyioIngestionAuth({
      dataApiHost: getDataApiHost(),
      clientId: creds.CLIENT_ID,
      clientSecret: creds.CLIENT_SECRET,
    }).getToken();

    const nowMs = Date.now();
    const isTemp = domain === 'temperature';
    try {
      const t0 = Date.now();
      const result = await MyIO.fetchCustomerSummary({
        dataApiHost: getDataApiHost(),
        token,
        customerId: creds.CUSTOMER_ING_ID,
        readingType: domain,
        deep: true,
        granularity: isTemp ? '1h' : '1d',
        includeSeries: isTemp, // temperatura: série horária das últimas 24 h
        startTime: isTemp ? toSaoPauloIso(nowMs - TEMPERATURE_LOOKBACK_MS) : period.startISO,
        endTime: isTemp ? toSaoPauloIso(nowMs) : period.endISO,
      });
      LogHelper.log(
        `[Orchestrator] 📦 /summary ${domain}: ${result.devices.length} devices em ${Date.now() - t0}ms`
      );
      return result;
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) emitTokenExpired();
      throw err;
    }
  }

  function loadCustomerSummary(domain, period) {
    const key = summaryKey(domain, period);
    const hit = summaryCache.get(key);
    if (hit && Date.now() - hit.at < SUMMARY_TTL_MS) return hit.promise;

    // Período novo: descarta os resumos de energia/água dos períodos anteriores
    if (domain !== 'temperature') {
      for (const k of summaryCache.keys()) {
        if (k.startsWith(`${domain}|`) && k !== key) summaryCache.delete(k);
      }
    }

    const promise = summaryQueue.then(() => requestCustomerSummary(domain, period));
    summaryQueue = promise.catch(() => {});
    const entry = { at: Date.now(), promise, done: false };
    summaryCache.set(key, entry);
    promise.then(
      (r) => {
        if (!r)
          summaryCache.delete(key); // sem suporte/credencial: não fixa o "null"
        else entry.done = true;
      },
      () => summaryCache.delete(key) // erro: próxima navegação tenta de novo
    );
    return promise;
  }

  // /summary do domínio já respondeu (em cache)? Então os cards saem prontos, sem fase "carregando".
  function isSummaryReady(domain, period) {
    const hit = summaryCache.get(summaryKey(domain, period));
    return !!hit && hit.done && Date.now() - hit.at < SUMMARY_TTL_MS;
  }

  // Domínios já montados (cards prontos em MyIOOrchestratorData): período e quando foram montados.
  // Guardado à parte porque o emitProvide renova o timestamp do cache a cada reemissão.
  const builtDomains = new Map(); // domain → { sig, at }
  const periodSig = (period) => `${Date.parse(period?.startISO)}|${Date.parse(period?.endISO)}`;

  function markDomainBuilt(domain, period) {
    builtDomains.set(domain, { sig: periodSig(period), at: Date.now() });
  }

  // Cards prontos do domínio para o período (montados há menos de SUMMARY_TTL_MS)? → entrega na
  // hora, sem spinner nem nova hidratação. Temperatura não depende do período do header.
  function readyDomainData(domain, period) {
    const cached = window.MyIOOrchestratorData?.[domain];
    const built = builtDomains.get(domain);
    if (!(cached?.allItems || cached?.items)?.length || !built || !period) return null;
    if (Date.now() - built.at > SUMMARY_TTL_MS) return null;
    if (domain !== 'temperature' && built.sig !== periodSig(period)) return null;
    return cached;
  }

  // Pré-carrega, em segundo plano e em sequência, os domínios que não estão na tela: primeiro o
  // /summary, depois monta os cards em silêncio (sem spinner/toast). Ao trocar de aba os dados já
  // estão prontos (readyDomainData).
  function prefetchOtherSummaries(period, currentDomain) {
    const de = widgetSettings?.domainsEnabled || {};
    const tempApi = widgetSettings.enableTemperatureApiDataFetch ?? false;
    for (const d of ['energy', 'water', 'temperature']) {
      if (d === currentDomain || de[d] === false) continue;
      if (readyDomainData(d, period)) continue;
      // Temperatura sem a API: cards só do ctx.data (ThingsBoard), nada a buscar
      const step = d === 'temperature' && !tempApi ? Promise.resolve(null) : loadCustomerSummary(d, period);
      step
        .catch((err) => LogHelper.warn(`[Orchestrator] /summary prefetch ${d} falhou:`, err?.message || err))
        .then(() => {
          if (readyDomainData(d, period)) return;
          return hydrateDomain(d, period, { silent: true });
        })
        .catch((err) => LogHelper.warn(`[Orchestrator] pré-montagem ${d} falhou:`, err?.message || err));
    }
  }

  async function fetchAndEnrich(domain, period, options = {}) {
    const silent = !!options.silent;
    // Pré-montagem em segundo plano: erro não mostra toast nem recarrega a página
    const reportLoadError = (msg) => {
      if (!silent) window.MyIOUtils?.handleDataLoadError(domain, msg);
    };
    try {
      LogHelper.log(`[Orchestrator] 🔍 fetchAndEnrich called for ${domain}`);

      // RFC-0106 FIX: Check if fresh data is already available in MyIOOrchestratorData
      // This prevents duplicate hydrateDomain calls (with different keys) from waiting for ctx.data
      // when data was already successfully fetched by another call
      // RFC-0138 FIX: Also verify periodKey matches to avoid returning stale data for different period
      const cachedData = window.MyIOOrchestratorData?.[domain];
      const currentPeriodKey = periodKey(domain, period);
      // allItems: o cache devolvido aqui é re-emitido via emitProvide, que re-aplica o filtro
      const cachedAll = cachedData && (cachedData.allItems || cachedData.items);
      if (cachedAll && cachedAll.length > 0) {
        const cacheAge = Date.now() - (cachedData.timestamp || 0);
        const periodMatches = cachedData.periodKey === currentPeriodKey;

        // Use cache if less than 30 seconds old AND period matches
        if (cacheAge < 30000 && periodMatches) {
          LogHelper.log(
            `[Orchestrator] ✅ Using cached data for ${domain}: ${cachedAll.length} items (age: ${cacheAge}ms, period: matched)`
          );

          return cachedAll;
        } else if (cachedData && !periodMatches) {
          // RFC-0138: Cache exists but period doesn't match - will fetch fresh data
          LogHelper.log(
            `[Orchestrator] 🔄 RFC-0138: Cache period mismatch for ${domain}, fetching fresh data`,
            { cachedPeriod: cachedData.periodKey, requestedPeriod: currentPeriodKey }
          );
        }
      }

      // Temperature domain: uses ctx.data (real-time) + optional Data Apps API for lastTelemetryTs
      if (domain === 'temperature') {
        const useApi = widgetSettings.enableTemperatureApiDataFetch ?? false;
        LogHelper.log(
          `[Orchestrator] 🌡️ Temperature domain - ctx.data${useApi ? ' + API (RFC-0189)' : ' only'}`
        );

        // RFC-0138: Pass period to validate cache
        const ctxDataReady = await waitForCtxData(20000, 200, domain, period);

        // If cached data is available, return it directly
        if (ctxDataReady === 'cached') {
          const cachedData = window.MyIOOrchestratorData?.[domain];
          LogHelper.log(
            `[Orchestrator] ✅ Using cached temperature data: ${cachedData?.items?.length || 0} items`
          );
          return cachedData?.allItems || cachedData?.items || [];
        }

        if (!ctxDataReady) {
          LogHelper.warn(`[Orchestrator] ⚠️ ctx.data not ready for temperature`);
          reportLoadError('ctx.data timeout - datasources not loaded');
          return [];
        }

        // Build metadata map from AllTempDevices datasource
        const { byEntityId: metadataByEntityId } = buildMetadataMapFromCtxData(domain);

        if (metadataByEntityId.size === 0) {
          LogHelper.warn(`[Orchestrator] ⚠️ No temperature devices found in ctx.data`);
          return [];
        }

        LogHelper.log(`[Orchestrator] 🌡️ Found ${metadataByEntityId.size} temperature devices`);

        // Cards na tela antes da leitura do Ingestion chegar (spinner no valor)
        if (useApi && options.onSkeleton && !isSummaryReady('temperature', period)) {
          try {
            const skeleton = [];
            for (const [entityId, meta] of metadataByEntityId.entries()) {
              const name = meta.label || meta.identifier || 'Sensor';
              skeleton.push(
                createOrchestratorItem({
                  entityId,
                  meta,
                  overrides: {
                    label: name,
                    entityLabel: name,
                    name,
                    value: null,
                    temperature: null,
                    deviceType: meta.deviceProfile || 'TERMOSTATO',
                    offSetTemperature: Number(meta.offSetTemperature || 0),
                    _loading: true,
                  },
                })
              );
            }
            if (skeleton.length) options.onSkeleton(skeleton);
          } catch (err) {
            LogHelper.warn('[Orchestrator] 🌡️ cards provisórios falharam:', err?.message || err);
          }
        }

        // Temperatura atual: últimas 24 h de CADA sensor no Ingestion, consolidadas por HORA
        // FECHADA; o card mostra a hora mais recente com dado. A idade da última leitura
        // define o estado (TEMPERATURE_FRESHNESS): até 10 h normal · 10–12 h aviso (borda laranja
        // + ⚠ piscando) · 12–24 h "Sem leitura recente" · sem nada em 24 h → offline.
        // Leituras fora da faixa válida (já com offset) são descartadas, como nos relatórios.
        const apiRowMap = new Map(); // ingestionId → { value (bruto), hourTs, lastTs }
        let apiFetchedAt = null;

        if (useApi) {
          try {
            const latestCreds = window.MyIOOrchestrator?.getCredentials?.();
            if (!latestCreds?.CLIENT_ID || !latestCreds?.CLIENT_SECRET) {
              throw new Error('Missing CLIENT_ID or CLIENT_SECRET for temperature API fetch');
            }
            const MyIO =
              (typeof MyIOLibrary !== 'undefined' && MyIOLibrary) ||
              (typeof window !== 'undefined' && window.MyIOLibrary) ||
              null;
            if (!MyIO) throw new Error('MyIOLibrary not available');
            const myIOAuth = MyIO.buildMyioIngestionAuth({
              dataApiHost: getDataApiHost(),
              clientId: latestCreds.CLIENT_ID,
              clientSecret: latestCreds.CLIENT_SECRET,
            });
            const token = await myIOAuth.getToken();

            const nowMs = Date.now();
            const startIso = toSaoPauloIso(nowMs - TEMPERATURE_LOOKBACK_MS);
            const endIso = toSaoPauloIso(nowMs);
            const clamp = window.MyIOUtils?.temperatureClampRange;
            const valid =
              clamp && Number.isFinite(Number(clamp.min)) && Number.isFinite(Number(clamp.max))
                ? { min: Number(clamp.min), max: Number(clamp.max) }
                : { min: 15, max: 40 };
            const devices = [...metadataByEntityId.values()].filter((m) => !!m.ingestionId);
            const HOUR = 60 * 60 * 1000;

            // 1ª opção: /summary do cliente (1 chamada, série horária das últimas 24 h de todos os
            // sensores, em cache para a navegação). Falhou → série por sensor (abaixo).
            let fromSummary = false;
            try {
              const summary = await loadCustomerSummary('temperature', period);
              if (summary && MyIO.latestHourlyTemperature) {
                const byId = new Map(summary.devices.map((d) => [d.id, d]));
                for (const meta of devices) {
                  const dev = byId.get(meta.ingestionId);
                  if (!dev) continue;
                  const r = MyIO.latestHourlyTemperature(dev, {
                    offset: Number(meta.offSetTemperature || 0),
                    validRange: valid,
                  });
                  if (r) apiRowMap.set(meta.ingestionId, r);
                }
                fromSummary = true;
                apiFetchedAt = Date.parse(summary.period?.asOf) || nowMs;
              }
            } catch (err) {
              LogHelper.warn('[Orchestrator] 🌡️ /summary falhou — série por sensor:', err?.message || err);
            }

            if (!fromSummary) {
              LogHelper.log(`[Orchestrator] 🌡️ Fetching last 24h (hourly) for ${devices.length} sensors`);

              let authFailed = false;
              const BATCH = 6;
              for (let i = 0; i < devices.length; i += BATCH) {
                await Promise.all(
                  devices.slice(i, i + BATCH).map(async (meta) => {
                    try {
                      const url = new URL(
                        `${getDataApiHost()}/telemetry/devices/${meta.ingestionId}/temperature`
                      );
                      url.searchParams.set('startTime', startIso);
                      url.searchParams.set('endTime', endIso);
                      url.searchParams.set('granularity', '1h');
                      url.searchParams.set('deep', '0');
                      const res = await fetch(url.toString(), {
                        headers: { Authorization: `Bearer ${token}` },
                      });
                      if (!res.ok) {
                        if (res.status === 401 || res.status === 403) authFailed = true;
                        return;
                      }
                      const body = await res.json();
                      const rows = Array.isArray(body) ? body : [body];
                      const row = rows.find((r) => r && r.id === meta.ingestionId) || rows[0] || null;
                      const off = Number(meta.offSetTemperature || 0);
                      // Hora fechada: média das leituras válidas de cada hora
                      const buckets = new Map();
                      let lastTs = null;
                      for (const e of (row && row.consumption) || []) {
                        const ts = new Date(e && e.timestamp).getTime();
                        const v = Number(e && e.value);
                        if (!Number.isFinite(ts) || !Number.isFinite(v)) continue;
                        if (v + off < valid.min || v + off > valid.max) continue; // leitura inválida
                        const h = Math.floor(ts / HOUR) * HOUR;
                        const b = buckets.get(h) || { sum: 0, n: 0 };
                        b.sum += v;
                        b.n += 1;
                        buckets.set(h, b);
                        if (lastTs === null || ts > lastTs) lastTs = ts;
                      }
                      if (!buckets.size) return; // nada nas 24 h → offline
                      const hourTs = Math.max(...buckets.keys());
                      const b = buckets.get(hourTs);
                      apiRowMap.set(meta.ingestionId, { value: b.sum / b.n, hourTs, lastTs });
                    } catch {
                      /* sensor sem série — tratado como sem dado */
                    }
                  })
                );
              }
              if (authFailed) emitTokenExpired();
              apiFetchedAt = nowMs;
            }

            LogHelper.log(
              `[Orchestrator] 🌡️ Current temperature: ${apiRowMap.size}/${devices.length} sensors with data in the last 24h`
            );
          } catch (err) {
            LogHelper.warn('[Orchestrator] 🌡️ Temperature API fetch failed — using ctx.data:', err.message);
            // apiFetchedAt stays null → every device falls back to ctx.data (ThingsBoard)
          }
        }

        // Build items: value = hora mais recente (Ingestion, 24 h) quando a API respondeu; senão ctx.data
        const items = [];
        for (const [entityId, meta] of metadataByEntityId.entries()) {
          const tempOffset = Number(meta.offSetTemperature || 0);
          const apiRow = apiFetchedAt && meta.ingestionId ? apiRowMap.get(meta.ingestionId) : null;
          const fromApi = !!apiFetchedAt && !!meta.ingestionId;

          let temperatureValue; // °C bruto (offset é aplicado pelo consumidor via offSetTemperature)
          let lastTelemetryTs = null;
          let freshness = null; // 'ok' | 'warning' | 'stale' | 'offline'
          if (fromApi) {
            if (!apiRow) {
              freshness = 'offline';
              temperatureValue = null;
            } else {
              const age = apiFetchedAt - apiRow.lastTs;
              freshness =
                age <= TEMPERATURE_FRESHNESS.okMs
                  ? 'ok'
                  : age <= TEMPERATURE_FRESHNESS.warningMs
                    ? 'warning'
                    : 'stale';
              // 12–24 h: "Sem leitura recente" (valor antigo demais p/ ser exibido como atual)
              temperatureValue = freshness === 'stale' ? null : apiRow.value;
              lastTelemetryTs = apiRow.lastTs; // leitura REAL (série), não o last_telemetry_ts da rota
            }
          } else {
            temperatureValue =
              meta.temperature === null || meta.temperature === undefined ? null : Number(meta.temperature);
          }

          // RFC-0111: Use centralized factory
          items.push(
            createOrchestratorItem({
              entityId,
              meta,
              overrides: {
                label: meta.label || meta.identifier || 'Sensor',
                entityLabel: meta.label || meta.identifier || 'Sensor',
                name: meta.label || meta.identifier || 'Sensor',
                value: temperatureValue,
                temperature: temperatureValue,
                // deviceType em desuso — campo legado preenchido do profile
                deviceType: meta.deviceProfile || 'TERMOSTATO',
                offSetTemperature: tempOffset,
                lastTelemetryTs,
                // > 24 h sem dado no Ingestion → offline de fato
                ...(freshness === 'offline' ? { deviceStatus: 'offline' } : {}),
                // 'ingestion-hourly' | 'thingsboard' — define o rótulo do card
                temperatureSource: fromApi ? 'ingestion-hourly' : 'thingsboard',
                temperatureNoRecentReading: temperatureValue === null,
                temperatureFreshness: freshness,
                temperatureHourTs: apiRow ? apiRow.hourTs : null,
                temperatureLastTs: apiRow ? apiRow.lastTs : null,
                temperatureFetchedAt: fromApi ? apiFetchedAt : null,
              },
            })
          );
        }

        // Populate window.STATE.temperature
        populateStateTemperature(items);

        LogHelper.log(
          `[Orchestrator] 🌡️ Temperature items: ${items.length}` +
            (apiFetchedAt ? ` | Ingestion avg 2h: ${apiRowMap.size} rows` : ' | ctx.data only')
        );
        return items;
      }

      // RFC-0106: MUST wait for ctx.data to be populated BEFORE calling API
      // The flow is: ctx.data (metadata) → API (consumption) → match by ingestionId
      // Track domain/period for potential re-fetch if ctx.data loads later
      if (!silent) {
        lastFetchDomain = domain;
        lastFetchPeriod = period;
      }

      // RFC-0138: Pass period to validate cache
      const ctxDataReady = await waitForCtxData(20000, 200, domain, period);

      // If cached data is available, return it directly (another call already fetched)
      // RFC-0138: This is now safe because waitForCtxData validates period
      if (ctxDataReady === 'cached') {
        const cachedData = window.MyIOOrchestratorData?.[domain];
        LogHelper.log(
          `[Orchestrator] ✅ Using cached ${domain} data: ${cachedData?.items?.length || 0} items`
        );
        return cachedData?.allItems || cachedData?.items || [];
      }

      if (!ctxDataReady) {
        // RFC-0140 FIX: Only mark for re-fetch if not already locked
        if (!window._dataLoadRetryLocked?.[domain]) {
          // Mark that ctx.data was empty - will trigger re-fetch when data arrives
          if (!silent) ctxDataWasEmpty = true;
          LogHelper.warn(
            `[Orchestrator] ⚠️ ctx.data not ready - skipping API call, will auto-refetch when available`
          );

          // RFC-0106: Show toast and reload page when ctx.data fails to load
          reportLoadError('ctx.data timeout - datasources not loaded');
        } else {
          LogHelper.warn(
            `[Orchestrator] ⚠️ ctx.data not ready but retry locked for ${domain} - not retrying`
          );
        }

        return []; // DO NOT call API without metadata
      }

      // RFC-0106: Build metadata map FIRST from ctx.data (filtered by domain's datasource)
      const { byIngestion: metadataMap, byEntityId: metadataByEntityId } =
        buildMetadataMapFromCtxData(domain);

      // RFC-0107: For water domain, check for tank and hidrometro devices from ctx.data
      // TANK/CAIXA_DAGUA get data directly from ThingsBoard (water_level, water_percentage)
      // HIDROMETRO devices also need to be included from ctx.data (they have pulses)
      let tankItems = [];
      let hidrometroItems = [];
      if (domain === 'water' && metadataByEntityId.size > 0) {
        // DEBUG: Log all water device profiles (deviceType em desuso)
        const waterDeviceProfiles = [];
        for (const [, meta] of metadataByEntityId.entries()) {
          waterDeviceProfiles.push(meta.deviceProfile || 'N/A');
        }
        LogHelper.log(`[Orchestrator] 🔍 DEBUG Water device profiles: ${waterDeviceProfiles.join(', ')}`);

        for (const [entityId, meta] of metadataByEntityId.entries()) {
          // deviceType está EM DESUSO (2026-07-14) — deviceProfile é a única
          // autoridade (ex.: "Entrada Sanasa" tinha deviceType=ENTRADA mas
          // deviceProfile=HIDROMETRO_SHOPPING — é hidrômetro, não tank).
          const deviceProfile = String(meta.deviceProfile || '').toUpperCase();
          // RFC-0107: Detect tank devices by profile TANK/CAIXA_DAGUA
          // OR water_level/water_percentage data; hidrometers by profile.
          // Só conta como dado de nível se houver leitura real (ts > 0): com water_level /
          // water_percentage no datasource, TODO hidrômetro recebe a key com valor null e
          // virava tanque (saía de Lojas/Área Comum).
          const hasWaterLevelData = !!(meta.waterLevelTs || meta.waterPercentageTs);
          // ED-1354: CISTERNA / CISTERNA_ENTRADA (poço) é lido como tanque (water_level/water_percentage)
          const isTankByType =
            deviceProfile === 'TANK' ||
            deviceProfile === 'CAIXA_DAGUA' ||
            deviceProfile === 'CISTERNA' ||
            deviceProfile === 'CISTERNA_ENTRADA';
          const isHidrometer = deviceProfile.includes('HIDROMETRO');

          // RFC-0107: Build HIDROMETRO items from ctx.data
          // Categorization based on deviceProfile:
          // - HIDROMETRO_SHOPPING → Entrada (main water meter)
          // - HIDROMETRO_AREA_COMUM → Área Comum (common area meters)
          // - HIDROMETRO (or empty) → Lojas (store meters)
          if (isHidrometer) {
            const pulses = Number(meta.pulses || 0);

            // Determine labelWidget based on deviceProfile
            let labelWidget = 'Lojas'; // Default: store meters
            let isEntradaDevice = false;

            if (
              deviceProfile === 'HIDROMETRO_SHOPPING' ||
              deviceProfile === 'HIDROMETRO_ENTRADA' ||
              deviceProfile === 'HIDROMETRO_ENTRADA_RETROLAVAGEM'
            ) {
              labelWidget = 'Entrada';
              isEntradaDevice = true;
            } else if (deviceProfile === 'HIDROMETRO_AREA_COMUM') {
              labelWidget = 'Área Comum';
            }
            // else: profile HIDROMETRO → Lojas

            // RFC-0111: Use centralized factory
            hidrometroItems.push(
              createOrchestratorItem({
                entityId,
                meta,
                overrides: {
                  label: meta.label || meta.identifier || 'Hidrômetro',
                  entityLabel: meta.label || meta.identifier || 'Hidrômetro',
                  name: meta.label || meta.identifier || 'Hidrômetro',
                  value: 0, // RFC-0108 FIX: Use 0 as placeholder - real value comes from API enrichment
                  pulses: pulses,
                  deviceType: deviceProfile, // campo legado (em desuso) — preenchido do profile
                  deviceProfile: deviceProfile,
                  effectiveDeviceType: deviceProfile,
                  labelWidget: labelWidget,
                  groupLabel: labelWidget,
                  _isHidrometerDevice: isEntradaDevice,
                },
              })
            );
            continue;
          }

          if (isTankByType || hasWaterLevelData) {
            const waterLevel = Number(meta.waterLevel || 0);
            const waterPercentage = Number(meta.waterPercentage || 0);

            // RFC-0111: Use centralized factory
            tankItems.push(
              createOrchestratorItem({
                entityId,
                meta,
                overrides: {
                  label: meta.label || meta.identifier || "Caixa d'água",
                  entityLabel: meta.label || meta.identifier || "Caixa d'água",
                  name: meta.label || meta.identifier || "Caixa d'água",
                  value: waterLevel,
                  waterLevel: waterLevel,
                  waterPercentage: waterPercentage,
                  deviceType: deviceProfile || 'TANK', // campo legado (em desuso)
                  deviceProfile: deviceProfile || 'TANK',
                  effectiveDeviceType: deviceProfile || 'TANK',
                  labelWidget: "Caixa D'Água",
                  groupLabel: "Caixa D'Água",
                  _isTankDevice: true,
                },
              })
            );
          }
        }

        if (tankItems.length > 0) {
          LogHelper.log(
            `[Orchestrator] 🚰 Found ${tankItems.length} tank devices (TANK/CAIXA_DAGUA) in water domain`
          );
        }
        if (hidrometroItems.length > 0) {
          LogHelper.log(
            `[Orchestrator] 🚿 Found ${hidrometroItems.length} hidrometro devices in water domain`
          );
        }
      }

      // RFC-0107: Combine water devices from ctx.data (tanks + hidrometros)
      const waterDevicesFromCtx = [...tankItems, ...hidrometroItems];

      if (metadataMap.size === 0 && waterDevicesFromCtx.length === 0) {
        // RFC-0140 FIX: Check if we have devices in metadataByEntityId (but without ingestionId)
        // If so, create basic items without API enrichment instead of failing
        if (metadataByEntityId.size > 0) {
          LogHelper.warn(
            `[Orchestrator] ⚠️ RFC-0140: No devices with ingestionId, but found ${metadataByEntityId.size} devices in ctx.data - creating basic items without API enrichment`
          );

          // Create basic items from metadataByEntityId
          const basicItems = [];
          for (const [entityId, meta] of metadataByEntityId.entries()) {
            const item = createOrchestratorItem({
              entityId,
              meta,
              apiRow: null, // No API data available
              overrides: {
                // RFC-0140: Use "-" (null) for consumption when no API enrichment
                // This indicates "no data available" instead of showing 0
                value: null,
                consumption: null,
                _noApiEnrich: true, // Flag to indicate no API enrichment
              },
            });
            basicItems.push(item);
          }

          LogHelper.log(
            `[Orchestrator] ✅ RFC-0140: Created ${basicItems.length} basic items from ctx.data (no API enrichment)`
          );

          // Populate state and return
          const visibleBasicItems = _filterWellAutomationItems(domain, basicItems);
          const basicPeriodKey = `${domain}:${period.startISO}:${period.endISO}:${period.granularity}:basic`;
          populateState(domain, visibleBasicItems, basicPeriodKey);
          return visibleBasicItems;
        }

        LogHelper.warn(`[Orchestrator] ⚠️ Metadata map is empty - no devices found in ctx.data`);
        // RFC-0140 FIX: Do NOT set ctxDataWasEmpty = true here!
        // When metadataMap is empty but ctx.data has rows, it means the whitelist/alias
        // filtering is not finding the expected datasource. Retrying won't help.
        // Setting ctxDataWasEmpty would cause checkAndRefetchIfNeeded to loop infinitely.

        // RFC-0106: Show toast and reload page when metadata map is empty
        // RFC-0140 FIX: Only call handleDataLoadError if not already locked
        if (!window._dataLoadRetryLocked?.[domain]) {
          reportLoadError('no devices found in datasource');
        }

        return []; // No metadata = no point calling API
      }

      // If we only have water devices from ctx.data and no devices with ingestionId, return them directly
      if (metadataMap.size === 0 && waterDevicesFromCtx.length > 0) {
        const visibleWaterDevices = _filterWellAutomationItems(domain, waterDevicesFromCtx);
        LogHelper.log(
          `[Orchestrator] 🚰 Only water devices from ctx.data found - skipping API call, returning ${visibleWaterDevices.length} items (${tankItems.length} tanks, ${hidrometroItems.length} hidrometros)`
        );
        const waterPeriodKey = `water:${domain}:${period.startISO}:${period.endISO}:${period.granularity}`;
        populateState(domain, visibleWaterDevices, waterPeriodKey);
        return visibleWaterDevices;
      }

      LogHelper.log(`[Orchestrator] ✅ Metadata map built: ${metadataMap.size} devices with ingestionId`);

      // Monta os cards a partir das linhas da API (/summary ou /devices/totals) sobre os metadados
      // do ctx.data. Sem linhas = cards só com o cadastro (desenhados antes da telemetria chegar).
      const buildItemsFromRows = (rows) => {
        // RFC-0108: Use METADATA as base, enrich with API data
        // If no API match found, keep item with value=0 (don't discard)
        // This ensures all devices from ThingsBoard datasource are displayed

        // RFC-0106: Value field differs by domain:
        // - energy: total_value (kWh)
        // - water: total_value (m³) - API returns total_value for both domains
        const getValueFromRow = (row) => {
          if (!row) return 0;
          // Both energy and water use total_value from API
          // Water API may also return total_volume or total_pulses as alternatives
          if (domain === 'water') {
            const val = Number(row.total_value ?? row.total_volume ?? row.total_pulses ?? 0);
            return val;
          }
          // Energy: total_value
          return Number(row.total_value || 0);
        };

        // RFC-0108: Build API data map by ingestionId for quick lookup
        const apiDataMap = new Map();
        // RFC-0108 FIX: Also build name-based map as fallback for devices without ingestionId
        const apiDataByName = new Map();
        for (const row of rows) {
          if (row.id) {
            apiDataMap.set(row.id, row);
          }
          // Build normalized name map (lowercase, trimmed) for fallback matching
          if (row.name) {
            const normalizedName = String(row.name).toLowerCase().trim();
            if (!apiDataByName.has(normalizedName)) {
              apiDataByName.set(normalizedName, row);
            }
          }
        }
        LogHelper.log(
          `[Orchestrator] 📊 API data map: ${apiDataMap.size} items by ID, ${apiDataByName.size} by name`
        );

        // RFC-0108: Compare metadata ingestionIds with API ids
        if (domain === 'water') {
          const metaIngestionIds = new Set();
          for (const [, meta] of metadataByEntityId.entries()) {
            if (meta.ingestionId) metaIngestionIds.add(meta.ingestionId);
          }
          const apiIds = new Set(apiDataMap.keys());

          // Find IDs in API but not in metadata
          const apiOnly = [...apiIds].filter((id) => !metaIngestionIds.has(id));
          // Find IDs in metadata but not in API
          const metaOnly = [...metaIngestionIds].filter((id) => !apiIds.has(id));

          if (apiOnly.length > 0 || metaOnly.length > 0) {
            LogHelper.log(
              `[RFC-0108] Water ID mismatch: ${apiOnly.length} API-only, ${metaOnly.length} meta-only`
            );
          }
        }

        // RFC-0108: Create items from METADATA (ctx.data) as base
        // Enrich with API data if available, otherwise value=0
        const domainLower = domain.toLowerCase();
        const items = [];
        let matchedCount = 0;
        let unmatchedCount = 0;

        let nameMatchedCount = 0;

        for (const [entityId, meta] of metadataByEntityId.entries()) {
          // Skip if no ingestionId in metadata
          const ingestionId = meta.ingestionId;

          // Try to find API data by ingestionId first
          let apiRow = ingestionId ? apiDataMap.get(ingestionId) : null;
          let matchedBy = apiRow ? 'ingestionId' : null;

          // RFC-0108 FIX: Fallback to name-based matching if ingestionId doesn't match
          if (!apiRow && domain === 'water') {
            const metaLabel = (meta.label || meta.entityName || '').toLowerCase().trim();
            if (metaLabel && apiDataByName.has(metaLabel)) {
              apiRow = apiDataByName.get(metaLabel);
              matchedBy = 'name';
              nameMatchedCount++;
            }
          }

          const hasApiData = !!apiRow;

          if (hasApiData) {
            matchedCount++;
          } else {
            unmatchedCount++;
          }

          // deviceType está EM DESUSO (2026-07-14) — deviceProfile é a única
          // autoridade; a antiga "MASTER RULE" de coerção deviceType→profile morreu.
          const deviceProfile = meta.deviceProfile || null;

          // Skip placeholder rows do datasource (profile — ou, em rows legadas sem
          // profile, o deviceType bruto — igual ao nome do domínio). Filtro de lixo
          // de datasource, não classificação.
          const placeholderBasis = (deviceProfile || meta.deviceType || '').toLowerCase();
          if (placeholderBasis === domainLower) {
            continue;
          }

          const identifier = meta.identifier || 'N/A';
          // RFC-0108: Use label from datasource, fallback to entityName without customer suffix
          // entityName format: "Device Name (Customer Name)" → extract just "Device Name"
          // Also clean meta.label if it has the suffix (when entityLabel was not set)
          let entityNameClean = meta.entityName || '';
          if (entityNameClean.includes(' (') && entityNameClean.endsWith(')')) {
            entityNameClean = entityNameClean.substring(0, entityNameClean.lastIndexOf(' ('));
          }
          let labelClean = meta.label || '';
          if (labelClean.includes(' (') && labelClean.endsWith(')')) {
            labelClean = labelClean.substring(0, labelClean.lastIndexOf(' ('));
          }
          const label = labelClean || entityNameClean || 'SEM ETIQUETA';
          const name = apiRow?.name || entityNameClean || '';

          // Infer labelWidget from deviceProfile (deviceType em desuso)
          const labelWidget = inferLabelWidget({
            deviceProfile: deviceProfile,
            identifier: identifier,
            name: name,
          });

          // RFC-0111: Use centralized factory
          items.push(
            createOrchestratorItem({
              entityId,
              meta,
              apiRow,
              overrides: {
                id: ingestionId || entityId,
                identifier: identifier,
                deviceIdentifier: identifier,
                label: label,
                entityLabel: label,
                name: name,
                value: getValueFromRow(apiRow),
                perc: 0,
                deviceType: deviceProfile || '', // campo legado (em desuso) — preenchido do profile
                deviceProfile: deviceProfile,
                effectiveDeviceType: deviceProfile || null,
                // API-specific fields
                gatewayId: apiRow?.gatewayId || null,
                customerId: apiRow?.customerId || null,
                assetId: apiRow?.assetId || null,
                assetName: apiRow?.assetName || null,
                // RFC-0188: authoritative offline timestamp from ingestion backend (ISO-8601 → Unix ms)
                lastTelemetryTs: apiRow?.lastTelemetryTs ? new Date(apiRow.lastTelemetryTs).getTime() : null,
                // Power limits and instantaneous power
                deviceMapInstaneousPower: meta.deviceMapInstaneousPower || null,
                consumptionPower: meta.consumption || null,
                labelWidget: labelWidget,
                groupLabel: labelWidget,
                _hasApiData: hasApiData,
                _matchedBy: matchedBy,
              },
            })
          );
        }

        LogHelper.log(
          `[Orchestrator] 📊 RFC-0108: Created ${items.length} items from metadata. API match: ${matchedCount} matched (${nameMatchedCount} by name), ${unmatchedCount} with value=0`
        );

        // Log unmatched devices (diagnostically useful when there are mismatches)
        if (domain === 'water') {
          const unmatchedDevices = items.filter((i) => !i._hasApiData && i.value === 0);
          if (unmatchedDevices.length > 0) {
            LogHelper.log(
              `[RFC-0108] Water: ${unmatchedDevices.length} unmatched devices (no API data, value=0)`,
              unmatchedDevices.slice(0, 5).map((d) => ({
                label: d.label,
                ingestionId: d.ingestionId || 'MISSING',
                labelWidget: d.labelWidget,
              }))
            );
          }
        }

        // RFC-0107: Combine with water devices from ctx.data (tanks + hidrometros)
        // RFC-0108 FIX: Merge API values from enriched items into hidrometroItems before combining
        let finalItems = items;
        if (tankItems.length > 0 || hidrometroItems.length > 0) {
          // Create map from tbId to enriched item data (API values)
          const enrichedItemsMap = new Map();
          for (const item of items) {
            if (item.tbId) {
              enrichedItemsMap.set(item.tbId, item);
            }
          }

          // Merge API values and deviceStatus into hidrometroItems
          // RFC-0188 FIX: hidrometroItems are built BEFORE the API call (no apiRow → deviceStatus = offline).
          // The enriched items (main loop) have the correct deviceStatus computed from apiRow.lastTelemetryTs.
          // We must copy deviceStatus + lastTelemetryTs (and related fields) from the enriched item.
          let mergedCount = 0;
          for (const hidro of hidrometroItems) {
            const enrichedItem = enrichedItemsMap.get(hidro.tbId);
            if (enrichedItem && enrichedItem._hasApiData) {
              // Copy API consumption value
              hidro.value = enrichedItem.value;
              hidro._hasApiData = true;
              hidro._matchedBy = enrichedItem._matchedBy;
              // RFC-0188 FIX: copy deviceStatus computed with correct apiRow.lastTelemetryTs
              const prevStatus = hidro.deviceStatus;
              hidro.deviceStatus = enrichedItem.deviceStatus;
              hidro.lastTelemetryTs = enrichedItem.lastTelemetryTs;
              hidro.lastTelemetryTsFormatted = enrichedItem.lastTelemetryTs
                ? new Date(enrichedItem.lastTelemetryTs).toISOString()
                : null;
              LogHelper.log(
                `[RFC-0188] Hidrometro merge "${hidro.label}": deviceStatus ${prevStatus} → ${hidro.deviceStatus}` +
                  `, lastTelemetryTs=${hidro.lastTelemetryTsFormatted || 'null'}`
              );
              mergedCount++;
            } else {
              LogHelper.log(
                `[RFC-0188] Hidrometro "${hidro.label}" (tbId=${hidro.tbId}): no API match → deviceStatus kept as ${hidro.deviceStatus}`
              );
            }
          }

          if (mergedCount > 0) {
            LogHelper.log(
              `[Orchestrator] 🔄 RFC-0108/RFC-0188: Merged API values+status into ${mergedCount}/${hidrometroItems.length} hidrometros`
            );
          }

          // Create set of IDs already processed as tanks or hidrometros
          const waterDeviceIds = new Set([
            ...tankItems.map((i) => i.tbId),
            ...hidrometroItems.map((i) => i.tbId),
          ]);
          // Filter items to exclude duplicates
          const itemsWithoutWaterDevices = items.filter((i) => !waterDeviceIds.has(i.tbId));
          finalItems = [...itemsWithoutWaterDevices, ...tankItems, ...hidrometroItems];
          LogHelper.log(
            `[Orchestrator] 🚰 Combined ${itemsWithoutWaterDevices.length} metadata items + ${
              tankItems.length
            } tanks + ${hidrometroItems.length} hidrometros = ${finalItems.length} total (filtered ${
              items.length - itemsWithoutWaterDevices.length
            } duplicates)`
          );
        }
        return finalItems;
      };

      // Cards na tela antes da telemetria: desenha já com o cadastro (spinner no valor) enquanto o
      // /summary chega — o busy global não precisa ficar na frente. Caixas d'água já têm valor (TB).
      if (options.onSkeleton && !isSummaryReady(domain, period)) {
        try {
          const skeleton = buildItemsFromRows([]).map((it) =>
            it._isTankDevice ? { ...it } : { ...it, value: null, _loading: true }
          );
          if (skeleton.length) options.onSkeleton(skeleton);
        } catch (err) {
          LogHelper.warn(`[Orchestrator] cards provisórios de ${domain} falharam:`, err?.message || err);
        }
      }

      // Wait for credentials promise and refresh from global state
      // Don't trust local scope variables - they may be stale
      LogHelper.log(`[Orchestrator] Credentials check: flag=${window.MyIOOrchestrator?.credentialsSet}`);

      // If credentials flag is not set, wait for them with timeout
      if (!window.MyIOOrchestrator?.credentialsSet) {
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Credentials timeout after 10s')), 10000)
        );

        try {
          LogHelper.log(`[Orchestrator] ⏳ Waiting for credentials to be set...`);
          await Promise.race([credentialsPromise, timeoutPromise]);
          LogHelper.log(`[Orchestrator] ✅ Credentials promise resolved`);
        } catch (err) {
          LogHelper.error(`[Orchestrator] ⚠️ Credentials timeout - ${err.message}`);
          throw new Error('Credentials not available - initialization timeout');
        }
      } else {
        LogHelper.log(`[Orchestrator] ✅ Credentials flag already set`);
      }

      // RFC-0082 FIX: Always refresh credentials from global state after waiting
      // This ensures we have the latest values, not stale closure variables
      const latestCreds = window.MyIOOrchestrator?.getCredentials?.();

      if (!latestCreds || !latestCreds.CLIENT_ID || !latestCreds.CLIENT_SECRET) {
        LogHelper.error(`[Orchestrator] ❌ Credentials validation failed after wait:`, {
          hasGetCredentials: !!window.MyIOOrchestrator?.getCredentials,
          credentialsReturned: !!latestCreds,
          CLIENT_ID: latestCreds?.CLIENT_ID || 'MISSING',
          CLIENT_SECRET_exists: !!latestCreds?.CLIENT_SECRET,
          CUSTOMER_ING_ID: latestCreds?.CUSTOMER_ING_ID || 'MISSING',
        });
        throw new Error('Missing CLIENT_ID or CLIENT_SECRET - credentials not properly set');
      }

      const clientId = latestCreds.CLIENT_ID;
      const clientSecret = latestCreds.CLIENT_SECRET;

      LogHelper.log(`[Orchestrator] 🔍 Using credentials:`, {
        CLIENT_ID: clientId?.substring(0, 10) + '...',
        CLIENT_SECRET_length: clientSecret?.length || 0,
        CUSTOMER_ING_ID: latestCreds.CUSTOMER_ING_ID,
      });

      // Create fresh MyIOAuth instance every time (like TELEMETRY widget)
      const MyIO =
        (typeof MyIOLibrary !== 'undefined' && MyIOLibrary) ||
        (typeof window !== 'undefined' && window.MyIOLibrary) ||
        null;

      if (!MyIO) {
        throw new Error('MyIOLibrary not available');
      }

      const myIOAuth = MyIO.buildMyioIngestionAuth({
        dataApiHost: getDataApiHost(),
        clientId: clientId,
        clientSecret: clientSecret,
      });

      // Get fresh token
      const token = await myIOAuth.getToken();
      if (!token) {
        throw new Error('Failed to get ingestion token');
      }

      // Validate customer ID exists
      if (!latestCreds.CUSTOMER_ING_ID) {
        throw new Error('Missing CUSTOMER_ING_ID - customer not configured');
      }

      const customerId = latestCreds.CUSTOMER_ING_ID;

      // 1ª opção: /summary do cliente (em cache por período para a navegação), convertido para o
      // formato de linha do /devices/totals. Falhou → /devices/totals como antes.
      let rows = null;
      try {
        const summary = await loadCustomerSummary(domain, period);
        if (summary && MyIO.summaryDeviceToTotalsRow) {
          const lookbackFrom = MyIO.summaryLookbackFromIso?.(summary.period) ?? null;
          rows = summary.devices.map((d) => MyIO.summaryDeviceToTotalsRow(d, lookbackFrom));
          LogHelper.log(`[Orchestrator] 📦 ${domain}: ${rows.length} devices do /summary`);
        }
      } catch (err) {
        LogHelper.warn(
          `[Orchestrator] /summary ${domain} falhou — usando /devices/totals:`,
          err?.message || err
        );
      }

      if (!rows) {
        // Build API URL based on domain
        const url = new URL(`${getDataApiHost()}/telemetry/customers/${customerId}/${domain}/devices/totals`);
        url.searchParams.set('startTime', period.startISO);
        url.searchParams.set('endTime', period.endISO);
        url.searchParams.set('deep', '1');

        LogHelper.log(`[Orchestrator] Fetching from: ${url.toString()}`);

        const res = await fetch(url.toString(), {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            emitTokenExpired();
          }
          throw new Error(`API error: ${res.status}`);
        }

        const json = await res.json();

        rows = Array.isArray(json) ? json : (json?.data ?? []);
      }

      const finalItems = buildItemsFromRows(rows);

      LogHelper.log(`[Orchestrator] fetchAndEnrich: fetched ${finalItems.length} items for domain ${domain}`);
      return finalItems;
    } catch (error) {
      LogHelper.error(`[Orchestrator] fetchAndEnrich error for domain ${domain}:`, error);
      return [];
    }
  }

  // Guard por domínio: hidrações concorrentes com períodos diferentes não são
  // coalescidas (keys distintas) e a que TERMINA por último vencia a UI, mesmo
  // sendo a requisição mais antiga (ex.: Aplicar junho durante a hidração
  // inicial de julho → julho terminava depois e sobrescrevia junho). Um
  // resultado só é emitido se o SEU período ainda for o último solicitado.
  // A comparação é por periodKey (não por seq): o handler de myio:update-date
  // limpa o inFlight e redispara o MESMO período no boot, e uma run idêntica
  // re-solicitada não pode invalidar a anterior (emitir 2× é inócuo — o
  // emitProvide já suprime duplicatas).
  const hydrateLatestKey = new Map(); // domain -> periodKey da hidração mais recente solicitada

  // Só estes domínios têm telemetria para hidratar (ex.: perfil que abre direto em alarmes não
  // chama /summary nem monta cards)
  const DATA_DOMAINS = ['energy', 'water', 'temperature'];
  const DOMAIN_LABEL = { energy: 'energia', water: 'água', temperature: 'temperatura' };
  // Tempo sem nada para mostrar até abrir o busy global. Com o ctx.data pronto os cards saem do
  // cadastro em milissegundos (spinner por card) e o busy nem abre.
  const BUSY_GRACE_MS = 800;

  function toast(type, message, duration) {
    const T = window.MyIOLibrary?.MyIOToast;
    try {
      return T?.[type]?.(message, duration) || null;
    } catch {
      return null;
    }
  }

  // Um toast "Carregando…" por domínio, mesmo com hidratações sobrepostas (o mesmo período chega
  // em formatos diferentes no boot e gera 2 runs)
  const loadingToasts = new Map(); // domain → toast
  function openLoadingToast(domain) {
    if (loadingToasts.has(domain)) return;
    const t = toast('info', `Carregando dados de ${DOMAIN_LABEL[domain]}…`, 0);
    if (t) loadingToasts.set(domain, t);
  }
  function closeLoadingToast(domain) {
    const t = loadingToasts.get(domain);
    if (t) {
      loadingToasts.delete(domain);
      t.hide?.();
    }
  }

  // Modal de contrato (RFC-0107) curto: fecha assim que os cards do domínio visível estão na
  // tela; a validação de contrato continua em segundo plano e avisa por toast.
  let contractBusyReleased = false;
  function releaseContractBusy() {
    if (contractBusyReleased) return;
    contractBusyReleased = true;
    window._contractBusyReleased = true;
    if ((activeRequests.get('contract') || 0) > 0) {
      hideGlobalBusy('contract', { immediate: true });
      LogHelper.log('[Orchestrator] 📋 Modal de contrato fechado — cards na tela');
    }
  }

  // Fetch data for a domain and period
  // RFC-0138: Added options.force to bypass cooldown when switching domains via MENU
  // options.silent: pré-montagem em segundo plano (prefetchOtherSummaries) — sem spinner, sem
  // toast/reload em erro e sem disparar novas pré-montagens.
  async function hydrateDomain(domain, period, options = {}) {
    if (_mainViewLifetime.signal.aborted) return []; // avaliação destruída: não busca nem emite
    const { force = false, silent = false } = options;
    if (!DATA_DOMAINS.includes(domain)) {
      LogHelper.log(`[Orchestrator] ⏭️ hydrateDomain(${domain}) ignorado — domínio sem telemetria`);
      return [];
    }
    const key = periodKey(domain, period);
    const startTime = Date.now();

    LogHelper.log(`[Orchestrator] hydrateDomain called for ${domain}:`, {
      key,
      inFlight: inFlight.has(key),
      force,
    });

    // Toda solicitação (coalescida ou não) marca seu período como o mais
    // recente do domínio — runs de períodos anteriores perdem o direito de emitir.
    hydrateLatestKey.set(domain, key);

    // Coalesce duplicate requests
    if (inFlight.has(key)) {
      LogHelper.log(`[Orchestrator] ⏭️ Coalescing duplicate request for ${key}`);
      return inFlight.get(key);
    }

    // RFC-0243: contexto/revisão do overlay do Settings no início da run — a resposta
    // (skeleton e final) é reconciliada com o que foi salvo enquanto ela voava.
    const settingsCtx = _settingsCaptureContext();

    // Busy global só se nada aparecer em BUSY_GRACE_MS; os cards provisórios (cadastro + spinner
    // por card) e o resultado final o cancelam/fecham.
    let busyTimer = null;
    let busyShown = false;
    let skeletonItems = null;
    const stopBusy = (immediate = false) => {
      if (busyTimer) {
        clearTimeout(busyTimer);
        busyTimer = null;
      }
      if (busyShown) {
        busyShown = false;
        hideGlobalBusy(domain, { immediate });
      }
    };
    if (!silent) {
      busyTimer = setTimeout(() => {
        busyTimer = null;
        busyShown = true;
        // Show busy overlay - pass force flag to bypass cooldown
        showGlobalBusy(domain, 'Carregando dados...', 25000, { force });
      }, BUSY_GRACE_MS);

      // Set mutex for coordination
      sharedWidgetState.mutexMap.set(domain, true);
      sharedWidgetState.activePeriod = period;
    }

    const onSkeleton = silent
      ? null
      : (items) => {
          if (hydrateLatestKey.get(domain) !== key) return;
          skeletonItems = items;
          emitProvide(domain, `${key}:loading`, items, { settingsCtx });
          stopBusy(true);
          releaseContractBusy();
          openLoadingToast(domain);
        };

    const fetchPromise = (async () => {
      try {
        const items = await fetchAndEnrich(domain, period, { silent, onSkeleton });
        // Run obsoleta (outro período pedido depois) não fecha o toast — a run vigente fecha
        if (hydrateLatestKey.get(domain) === key) closeLoadingToast(domain);

        // Guard: se um período DIFERENTE foi solicitado enquanto esta run
        // rodava, o resultado é obsoleto — não emitir para não sobrescrever a
        // UI com o período antigo. Mesmo período re-solicitado → pode emitir.
        if (hydrateLatestKey.get(domain) !== key) {
          LogHelper.warn(
            `[Orchestrator] ⏭️ Stale hydration for ${domain} (${key}) — newer period requested; skipping emit`
          );
          return items;
        }

        emitHydrated(domain, key, items.length);

        // Emit data to widgets
        emitProvide(domain, key, items, { settingsCtx });
        LogHelper.log(`[Orchestrator] 📡 Emitted provide-data for ${domain} with ${items.length} items`);
        if (items.length > 0) markDomainBuilt(domain, period);

        if (!silent) {
          if (items.length > 0) {
            stopBusy();
            releaseContractBusy();
            // Só avisa quando houve fase "carregando" (cards com spinner) — navegação com cache é silenciosa
            if (skeletonItems) {
              const label = DOMAIN_LABEL[domain];
              toast(
                'success',
                `${label.charAt(0).toUpperCase()}${label.slice(1)}: ${items.length} dispositivos atualizados`,
                2500
              );
            }
          } else if (skeletonItems) {
            // Falhou depois dos cards provisórios: tira o spinner (fica sem valor) e avisa
            emitProvide(
              domain,
              `${key}:failed`,
              skeletonItems.map((it) => ({ ...it, _loading: false })),
              { settingsCtx }
            );
            toast('error', `Não foi possível carregar os dados de ${DOMAIN_LABEL[domain]}.`, 5000);
          }
        }

        // Deixa os outros domínios prontos para a navegação MAIN ↔ TELEMETRY (/summary em cache)
        if (!silent) prefetchOtherSummaries(period, domain);

        const duration = Date.now() - startTime;
        metrics.recordHydration(domain, duration);

        LogHelper.log(`[Orchestrator] ✅ Data fetched for ${domain} in ${duration}ms`);
        return items;
      } catch (error) {
        if (hydrateLatestKey.get(domain) === key) closeLoadingToast(domain);
        LogHelper.error(`[Orchestrator] ❌ Error fetching ${domain}:`, error);
        metrics.recordError(domain, error);
        if (!silent) emitError(domain, error);

        // RFC-0106: Show toast and reload page on fetch errors
        if (!silent) window.MyIOUtils?.handleDataLoadError(domain, error.message || 'fetch error');

        throw error;
      } finally {
        // pré-montagem (silent): nada de busy/mutex
        if (!silent) {
          // Hide busy overlay (só se chegou a abrir)
          LogHelper.log(`[Orchestrator] 🔄 Finally block - hiding busy for ${domain}`);
          stopBusy();

          // RFC-0048 FIX: Always stop this domain's monitor regardless of other active domains.
          // hideGlobalBusy returns early when total > 0 (e.g. 'contract' still active),
          // which would leave the energy/water/temperature monitor running and fire 30s later.
          widgetBusyMonitor.stopMonitoring(domain);

          // Release mutex
          sharedWidgetState.mutexMap.set(domain, false);
          LogHelper.log(`[Orchestrator] 🔓 Mutex released for ${domain}`);
        }
        // RFC-0107: Dispatch event to signal fetch completion (validação do contrato — também
        // na pré-montagem, para a validação fechar sem esperar o timeout)
        window.dispatchEvent(
          new CustomEvent('myio:domain:fetch-complete', {
            detail: { domain },
          })
        );
        LogHelper.log(`[Orchestrator] 📡 Dispatched myio:domain:fetch-complete for ${domain}`);
      }
    })().finally(() => {
      inFlight.delete(key);
      LogHelper.log(`[Orchestrator] 🧹 Cleaned up inFlight for ${key}`);
    });

    inFlight.set(key, fetchPromise);
    return fetchPromise;
  }

  // Emit data to widgets
  // opts.settingsCtx: contexto capturado no início da hidratação (resposta autoritativa — RFC-0243)
  // opts.allowEmpty: domínio JÁ carregado que ficou vazio é publicado (RFC-0243 §3.3)
  function emitProvide(domain, pKey, items, opts = {}) {
    // Avaliação destruída (onDestroy) com requisição ainda em voo: descarta, não regrava o STATE
    if (_mainViewLifetime.signal.aborted) return;
    const now = Date.now();
    const key = `${domain}_${pKey}`;

    // RFC-0243: fronteira de publicação — overlay do Settings sobre toda lista emitida
    // (skeleton, cache e resposta final); resposta de outro contexto é descartada.
    const reconciled = _applySettingsOverrides(domain, items, opts.settingsCtx);
    if (reconciled === null) {
      LogHelper.warn(`[Orchestrator] ⏭️ RFC-0243: resposta obsoleta de ${domain} (contexto mudou) — não emitida`);
      return;
    }
    items = reconciled;

    // Don't emit empty arrays — exceto "carregado e agora vazio" (RFC-0243)
    if (!items || (items.length === 0 && !opts.allowEmpty)) {
      LogHelper.warn(`[Orchestrator] ⚠️ Skipping emitProvide for ${domain} - no items to emit`);
      return;
    }

    // Filtro "Status Disp." (GCDR): a lista completa fica em allItems; cards, STATE e
    // relatórios recebem só o subconjunto filtrado (que pode ser vazio).
    const allItems = _filterWellAutomationItems(domain, items);
    // *_MANUAL: todos vão para STATE[domain].manual. Com o opt-in do customer, os de loja
    // (_isManualStore) seguem também em `regular` → Lojas, totais e relatórios (ACTIVE no filtro).
    const { regular, manual: manualItems } = _splitManualItems(allItems);
    items = _applyDeviceStatusFilter(regular);

    // Prevent duplicate emissions (< 100ms)
    if (OrchestratorState.lastEmission[key]) {
      const timeSinceLastEmit = now - OrchestratorState.lastEmission[key];
      if (timeSinceLastEmit < 100) {
        LogHelper.log(
          `[Orchestrator] ⏭️ Skipping duplicate emission for ${domain} (${timeSinceLastEmit}ms ago)`
        );
        return;
      }
    }

    OrchestratorState.lastEmission[key] = now;

    // RFC-0106: Populate window.STATE with categorized data BEFORE emitting
    // This allows widgets to read directly from window.STATE instead of events
    populateState(domain, items, pKey, manualItems, regular);

    // RFC-0106 FIX: Store in MyIOOrchestratorData for late-initializing widgets
    // This ensures widgets that miss the event can still find the data
    if (!window.MyIOOrchestratorData) {
      window.MyIOOrchestratorData = {};
    }
    window.MyIOOrchestratorData[domain] = {
      periodKey: pKey,
      items: items,
      allItems: allItems,
      manualItems: manualItems,
      deviceStatusFilter: _deviceStatusFilter,
      timestamp: now,
      version: (window.MyIOOrchestratorData[domain]?.version || 0) + 1,
    };
    LogHelper.log(
      `[Orchestrator] 📦 MyIOOrchestratorData updated for ${domain}: ${items.length} items (v${window.MyIOOrchestratorData[domain].version})`
    );

    // Emit event to all widgets (kept for backwards compatibility)
    const eventDetail = { domain, periodKey: pKey, items };
    window.dispatchEvent(new CustomEvent('myio:telemetry:provide-data', { detail: eventDetail }));

    try {
      lastProvide.set(domain, { periodKey: pKey, at: Date.now() });
      hideGlobalBusy(domain);
    } catch {
      // Silently ignore
    }

    // Mark as not loading
    OrchestratorState.loading[domain] = false;

    // Process pending listeners (widgets that arrived late)
    if (OrchestratorState.pendingListeners[domain]) {
      LogHelper.log(
        `[Orchestrator] 🔔 Processing ${OrchestratorState.pendingListeners[domain].length} pending listeners for ${domain}`
      );

      OrchestratorState.pendingListeners[domain].forEach((callback) => {
        try {
          callback({ detail: eventDetail });
        } catch (err) {
          LogHelper.error(`[Orchestrator] Error calling pending listener:`, err);
        }
      });

      delete OrchestratorState.pendingListeners[domain];
    }

    LogHelper.log(`[Orchestrator] 📡 Emitted provide-data for ${domain} with ${items.length} items`);

    if (_gcdrDeviceStatusIndex) _publishDeviceStatusOptions();

    // RFC-0241 Part B: em modo R$ revalora o domínio (período novo / refresh). Modo físico: no-op.
    _moneyOnProvide(domain, pKey);
  }

  // Re-emite os domínios já carregados a partir da lista completa, com periodKey novo
  // (mesmo truque do `myio:device-exclusion-updated`: fura o dedup de 100ms e os guards
  // de periodKey do TELEMETRY / TELEMETRY_INFO). Com `customerId`, só o cache desse
  // customer (periodKey = "customerTB_ID:domain:…") — nunca republica outro shopping.
  // opts.allowEmpty (RFC-0243): um domínio JÁ carregado cujo allItems ficou vazio é publicado
  // vazio (grupos/totais zeram); sem cache ("ainda sem dados") continua pulando.
  function reemitLoadedDomains(domains, customerId, opts = {}) {
    domains.forEach((domain) => {
      const cached = window.MyIOOrchestratorData?.[domain];
      const source = cached?.allItems || cached?.items;
      if (!source) return;
      if (source.length === 0 && !(opts.allowEmpty && Array.isArray(cached.allItems))) return;
      const baseKey = String(cached.periodKey || '').split('_recalc_')[0];
      if (customerId && baseKey.split(':')[0] !== String(customerId)) return;
      emitProvide(domain, `${baseKey}_recalc_${Date.now()}`, source, { allowEmpty: !!opts.allowEmpty });
    });
  }

  function reemitForDeviceStatusFilter() {
    reemitLoadedDomains(['energy', 'water', 'temperature']);
    try {
      window.MyIOOrchestrator?.requestSummary?.();
    } catch {
      // ENERGY summary é opcional neste dashboard
    }
  }

  _onWindow('myio:device-status-filter', (ev) => {
    const value = ev?.detail?.value;
    if (!DEVICE_STATUS_FILTERS.includes(value) || value === _deviceStatusFilter) return;
    _deviceStatusFilter = value;
    LogHelper.log(`[MAIN_VIEW] Status Disp.: filtro = ${value}`);
    reemitForDeviceStatusFilter();
    _publishDeviceStatusOptions();
  });

  // Índice GCDR carregado depois dos dados TB → marca/re-filtra o que já foi emitido.
  _onWindow('myio:gcdr-device-status-loaded', () => {
    if (_deviceStatusFilter !== 'all') reemitForDeviceStatusFilter();
    _publishDeviceStatusOptions();
  });

  function emitHydrated(domain, periodKey, count) {
    window.dispatchEvent(
      new CustomEvent('myio:orchestrator:data-hydrated', {
        detail: { domain, periodKey, count },
      })
    );
  }

  function emitError(domain, error) {
    window.dispatchEvent(
      new CustomEvent('myio:orchestrator:error', {
        detail: {
          domain,
          error: error.message || String(error),
          code: error.status || 500,
        },
      })
    );
  }

  let tokenExpiredDebounce = 0;
  function emitTokenExpired() {
    const now = Date.now();
    if (now - tokenExpiredDebounce < 60_000) return;

    tokenExpiredDebounce = now;
    window.dispatchEvent(new CustomEvent('myio:token-expired', { detail: {} }));
  }

  // Token manager
  const tokenManager = {
    tokens: {},

    updateTokens(newTokens) {
      this.tokens = { ...this.tokens, ...newTokens };

      // Abort in-flight requests when tokens are rotated
      abortAllInflight();

      window.dispatchEvent(new CustomEvent('myio:token-rotated', { detail: {} }));

      if (config?.debugMode) LogHelper.log('[Orchestrator] Tokens rotated');
    },

    getToken(type) {
      return this.tokens[type] || null;
    },

    setToken(type, value) {
      this.tokens[type] = value;
    },
  };

  // Widget registration system for priority management
  /**
   * Registra widget com prioridade baseada na ordem de inicialização
   * RFC-0130: Prover dados do cache imediatamente ao registrar tardiamente
   */
  function registerWidget(widgetId, domain) {
    if (!OrchestratorState.widgetPriority.includes(widgetId)) {
      OrchestratorState.widgetPriority.push(widgetId);

      const priority = OrchestratorState.widgetPriority.indexOf(widgetId) + 1;

      // Store in registry with metadata
      OrchestratorState.widgetRegistry.set(widgetId, {
        domain,
        registeredAt: Date.now(),
        priority,
      });

      LogHelper.log(
        `[Orchestrator] 📝 Widget registered: ${widgetId} (domain: ${domain}, priority: ${priority})`
      );

      // RFC-0130: Se já temos dados em cache para este domínio, fornecer imediatamente ao widget "atrasado"
      const cached = window.MyIOOrchestratorData?.[domain];
      if (cached && (cached.allItems || cached.items || []).length > 0) {
        const age = Date.now() - cached.timestamp;
        if (age < 120000) {
          // Aumentado para 2 minutos para maior resiliência em transições lentas
          LogHelper.log(
            `[Orchestrator] 🚀 Prover dados do cache (${Math.round(
              age / 1000
            )}s) para widget recém registrado: ${widgetId}`
          );
          setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent('myio:telemetry:provide-data', {
                detail: {
                  domain,
                  periodKey: cached.periodKey,
                  items: cached.items,
                  isFromCache: true,
                  widgetId: widgetId,
                },
              })
            );
          }, 150); // Pequeno delay para garantir que o widget terminou de processar seu listener
        } else {
          LogHelper.log(
            `[Orchestrator] ⏭️ Cache stale (${Math.round(
              age / 1000
            )}s) para ${domain}, não enviando para ${widgetId}`
          );
        }
      }
    }
  }

  /**
   * Listener para widgets se registrarem
   */
  _onWindow('myio:widget:register', (ev) => {
    const { widgetId, domain } = ev.detail;
    registerWidget(widgetId, domain);
  });

  /**
   * RFC-0136: Listener for late-arriving widgets that are ready to receive data
   * When a widget signals it's ready, re-emit provide-data if we have cached data
   * This solves the race condition where widgets miss the initial provide-data event
   */
  _onWindow('myio:widget:ready', (ev) => {
    const { widgetId, domain, labelWidget } = ev.detail;

    LogHelper.log(
      `[Orchestrator] 📡 RFC-0136: Widget ready - ${widgetId} (domain: ${domain}, labelWidget: ${labelWidget})`
    );

    // Check if we have cached data for this domain
    const cachedData = window.MyIOOrchestratorData?.[domain];
    if (!cachedData || !cachedData.items || cachedData.items.length === 0) {
      return;
    }

    // Validate cache freshness (60 seconds max — ou cards pré-montados ainda válidos)
    const age = Date.now() - (cachedData.timestamp || 0);
    if (age > 60000 && !readyDomainData(domain, currentPeriod)) {
      LogHelper.log(
        `[Orchestrator] ⚠️ RFC-0136: Cached data for ${domain} is stale (${Math.round(
          age / 1000
        )}s), not re-emitting`
      );
      return;
    }

    // Validate customer match
    const currentCustomerId = window.MyIOUtils?.customerTB_ID;
    const cachedPeriodKey = cachedData.periodKey || '';
    const cachedCustomerId = cachedPeriodKey.split(':')[0];

    if (currentCustomerId && cachedCustomerId && cachedCustomerId !== currentCustomerId) {
      LogHelper.warn(
        `[Orchestrator] 🚫 RFC-0136: Customer mismatch (cached: ${cachedCustomerId}, current: ${currentCustomerId})`
      );
      return;
    }

    // Re-emit provide-data event for this specific widget
    // Small delay to ensure widget's event listener is fully registered
    setTimeout(() => {
      LogHelper.log(
        `[Orchestrator] 📡 RFC-0136: Re-emitting provide-data for ${domain} (${cachedData.items.length} items) - triggered by ${widgetId}`
      );

      window.dispatchEvent(
        new CustomEvent('myio:telemetry:provide-data', {
          detail: {
            domain: domain,
            periodKey: cachedData.periodKey,
            items: cachedData.items,
            _reemit: true, // Flag to indicate this is a re-emission
            _triggeredBy: widgetId,
          },
        })
      );
    }, 50); // 50ms delay to ensure listener is ready
  });

  // RFC-0152c: first enabled domain (same derivation as _initialTab in onInit).
  // Used when myio:update-date arrives but myio:dashboard-state was never seen
  // (listener-registration race) — hydrating the WRONG default domain caused
  // "Erro ao carregar dados (energy)" on water-only dashboards while the real
  // domain never loaded.
  function firstEnabledDomain() {
    const de = widgetSettings?.domainsEnabled || {};
    if (de.energy !== false) return 'energy';
    if (de.water !== false) return 'water';
    if (de.temperature !== false) return 'temperature';
    return 'energy';
  }

  // Aba "Disp. Manuais" (state devices_manuals, tab 'manual'): mistura widgets de energia e água
  // (labelWidget "…_MANUAL" → STATE[domain].manual). Re-emite o cache de cada domínio e/ou
  // hidrata em silêncio (sem busy global — dois domínios ao mesmo tempo).
  function _manualDomains() {
    const de = widgetSettings?.domainsEnabled || {};
    return ['energy', 'water'].filter((d) => de[d] !== false);
  }
  function _loadManualTab({ force = false } = {}) {
    _manualDomains().forEach((d) => {
      const cached = window.MyIOOrchestratorData?.[d];
      const cachedAll = cached && (cached.allItems || cached.items);
      if (!force && cachedAll?.length) {
        emitProvide(d, cached.periodKey, cachedAll);
        return;
      }
      if (currentPeriod) {
        hydrateDomain(d, currentPeriod, { force, silent: true }).catch((err) =>
          LogHelper.warn(`[Orchestrator] ✍️ aba manual: falha ao hidratar ${d}:`, err)
        );
      } else {
        requestDataWithRetry(d, null);
      }
    });
  }

  // Event listeners
  _onWindow('myio:update-date', (ev) => {
    LogHelper.log('[Orchestrator] 📅 Received myio:update-date event', ev.detail);

    // RFC-0246: a aba Automação não tem período nem telemetria a hidratar
    if (visibleTab === 'automation') return;

    if (visibleTab === 'manual') {
      const p = ev.detail.period;
      const changed =
        !currentPeriod || currentPeriod.startISO !== p?.startISO || currentPeriod.endISO !== p?.endISO;
      if (changed) {
        _manualDomains().forEach((d) => {
          if (window.MyIOOrchestratorData?.[d]) delete window.MyIOOrchestratorData[d];
        });
        inFlight.clear();
        _pendingDateHydrate = null;
      }
      currentPeriod = p;
      LogHelper.log(`[Orchestrator] ✍️ myio:update-date na aba manual → energy+water (force=${changed})`);
      _loadManualTab({ force: changed });
      return;
    }

    // RFC-0152c: if no dashboard-state ever set the tab, derive it from
    // domainsEnabled so "Carregar" hydrates the right domain instead of skipping.
    if (!visibleTab) {
      visibleTab = firstEnabledDomain();
      LogHelper.log(
        `[Orchestrator] RFC-0152c: visibleTab was unset — derived from domainsEnabled: ${visibleTab}`
      );
    }

    // RFC-0130: Check if period changed - if so, clear cache for this domain
    const newPeriod = ev.detail.period;
    const periodChanged =
      !currentPeriod ||
      currentPeriod.startISO !== newPeriod?.startISO ||
      currentPeriod.endISO !== newPeriod?.endISO;

    if (periodChanged && visibleTab) {
      LogHelper.log(`[Orchestrator] 🔄 RFC-0130: Period changed, clearing cache for ${visibleTab}`);

      // Clear MyIOOrchestratorData cache
      if (window.MyIOOrchestratorData && window.MyIOOrchestratorData[visibleTab]) {
        delete window.MyIOOrchestratorData[visibleTab];
        LogHelper.log(`[Orchestrator] 🗑️ RFC-0130: Cleared MyIOOrchestratorData for ${visibleTab}`);
      }

      // Clear inFlight to allow new request
      inFlight.clear();
      LogHelper.log('[Orchestrator] 🗑️ RFC-0130: Cleared inFlight cache');

      // RFC-FIX-CTX: Reset any pending deferred hydrate — will be re-evaluated with the new period
      if (_pendingDateHydrate) {
        _pendingDateHydrate = null;
        LogHelper.log('[Orchestrator] 🗑️ RFC-FIX-CTX: Cleared stale pending date hydrate');
      }
    }

    currentPeriod = newPeriod;

    // Cross-context emission removed - HEADER already handles this
    // No need to re-emit here as it creates infinite loop

    if (visibleTab && currentPeriod) {
      // RFC-0138: Pass force=true when period changed to bypass cooldown and show spinner
      const shouldForce = periodChanged;

      // RFC-FIX-CTX: If ctx.data is currently empty (ThingsBoard is reloading data for the new
      // date range), calling hydrateDomain immediately will timeout after 20s with 0 items.
      // Defer the hydrate until ctx.data is available (checkAndRefetchIfNeeded polls every 2s).
      if (shouldForce) {
        const ctxRows = Array.isArray(self?.ctx?.data) ? self.ctx.data : [];
        if (ctxRows.length === 0) {
          LogHelper.log(
            `[Orchestrator] ⏸️ RFC-FIX-CTX: myio:update-date ctx.data empty — deferring hydrateDomain for ${visibleTab}`
          );
          _pendingDateHydrate = { domain: visibleTab, period: currentPeriod };
          return;
        }
      }

      LogHelper.log(
        `[Orchestrator] 📅 myio:update-date → hydrateDomain(${visibleTab}, force=${shouldForce})`
      );
      hydrateDomain(visibleTab, currentPeriod, { force: shouldForce });
    }
  });

  _onWindow('myio:dashboard-state', (ev) => {
    const tab = ev.detail.tab;

    // Status Disp.: contagens do HEADER refletem só o domínio aberto no MENU (domínio desabilitado
    // é ignorado abaixo — não mexe no escopo; alarmes / Disp. Manuais → todos os domínios)
    const _tabDisabled = widgetSettings?.domainsEnabled && widgetSettings.domainsEnabled[tab] === false;
    if (!_tabDisabled && _setDeviceStatusScope(tab) && _gcdrDeviceStatusIndex) _publishDeviceStatusOptions();

    // RFC-0246: aba Automação — sem hidratação de telemetria; monta o painel no primeiro acesso
    if (tab === 'automation') {
      visibleTab = 'automation';
      releaseContractBusy();
      LogHelper.log('[Orchestrator] 🎛️ myio:dashboard-state → aba Automação');
      try {
        window.MyIOUtils?.automation?.mount?.();
      } catch (err) {
        LogHelper.warn('[MAIN_VIEW RFC-0246] Falha ao montar a Automação:', err?.message || err);
      }
      return;
    }

    // Aba "Disp. Manuais": energia + água ao mesmo tempo (ver _loadManualTab)
    if (tab === 'manual') {
      visibleTab = 'manual';
      releaseContractBusy();
      LogHelper.log('[Orchestrator] ✍️ myio:dashboard-state → aba Disp. Manuais (energy+water)');
      _loadManualTab();
      return;
    }

    // Alarm view — activate alarm panel and skip domain hydration
    // Accept both 'alarm' (RFC-0178) and null/falsy (legacy, when MENU is not yet updated)
    if (tab === 'alarm' || !tab) {
      visibleTab = 'alarm';
      releaseContractBusy(); // nada de telemetria a esperar na tela de alarmes
      LogHelper.log('[Orchestrator] 🔔 myio:dashboard-state → alarm view activated');
      window.dispatchEvent(new CustomEvent('myio:alarm-content-activated'));
      return;
    }

    // RFC-0152c: never accept a DISABLED domain as the visible tab — a stray
    // dashboard-state (e.g. HEADER's old auto-select 'energy') would poison
    // visibleTab and every subsequent Carregar would hydrate the wrong domain.
    if (widgetSettings?.domainsEnabled && widgetSettings.domainsEnabled[tab] === false) {
      LogHelper.warn(`[Orchestrator] ⏭️ RFC-0152c: dashboard-state ignorado — domínio ${tab} desabilitado`);
      return;
    }

    try {
      hideGlobalBusy(tab);
    } catch {
      // Silently ignore - busy indicator may not exist yet
    }

    // RFC-0130: Detect logic switch
    const stateChanged = visibleTab !== tab;
    visibleTab = tab;

    // RFC-0130: Check if cached data for this domain has 0 items (failed previous load)
    // If so, clear it to force a fresh fetch
    const cachedData = window.MyIOOrchestratorData?.[tab];
    if (cachedData && cachedData.items && cachedData.items.length === 0) {
      LogHelper.log(`[Orchestrator] 🗑️ RFC-0130: Clearing empty cache for ${tab} (previous load failed)`);
      delete window.MyIOOrchestratorData[tab];
      // Also clear inFlight to allow new request
      inFlight.clear();
    }

    if (visibleTab && currentPeriod) {
      // Cards do domínio já montados (pré-montagem do /summary) para este período → entrega na
      // hora, sem spinner e sem nova hidratação.
      const ready = readyDomainData(visibleTab, currentPeriod);
      if (ready) {
        LogHelper.log(`[Orchestrator] ⚡ ${visibleTab}: cards já montados — entregando sem hidratar`);
        emitProvide(visibleTab, ready.periodKey, ready.allItems || ready.items);
        return;
      }

      // RFC-0130: Se trocou de tab e já temos dados em cache fresco, emitir imediatamente para atualizar UI antes de hidratar
      if (stateChanged && cachedData && (cachedData.allItems || cachedData.items || []).length > 0) {
        const age = Date.now() - (cachedData.timestamp || 0);
        if (age < 120000) {
          LogHelper.log(
            `[Orchestrator] ⚡ Emitindo dados do cache fresco (${Math.round(
              age / 1000
            )}s) para tab ${visibleTab}`
          );
          emitProvide(visibleTab, cachedData.periodKey, cachedData.allItems || cachedData.items);
        }
      }

      // RFC-0138: Pass force=true to bypass cooldown and show spinner when switching domains via MENU
      LogHelper.log(`[Orchestrator] 🔄 myio:dashboard-state → hydrateDomain(${visibleTab}, force=true)`);
      hydrateDomain(visibleTab, currentPeriod, { force: true });
    } else if (visibleTab && !currentPeriod) {
      // RFC-0130: No period yet - start retry loop to wait for period
      LogHelper.log(
        `[Orchestrator] ⏳ RFC-0130: myio:dashboard-state - no period, starting retry for ${visibleTab}`
      );
      requestDataWithRetry(visibleTab, null);
    } else {
      LogHelper.log(
        `[Orchestrator] ⏭️ myio:dashboard-state skipped (visibleTab=${visibleTab}, currentPeriod=${!!currentPeriod})`
      );
    }
  });

  // RFC-0243: `myio:device-exclusion-updated` (legado) e `myio:device-settings-changed` são
  // ouvidos no bloco RFC-0243 (escopo de módulo, removíveis no onDestroy). O legado virou
  // adaptador do handler novo: sem mutar o periodKey do cache, busca por tbId || id, só energia,
  // aplicado uma vez mesmo quando os dois eventos chegam. Aqui só ligamos a publicação.
  _settingsLiveBind({
    reemit: (domains, customerId, opts) => reemitLoadedDomains(domains, customerId, opts),
    hydrate: (domain) => {
      if (!currentPeriod) return;
      hydrateDomain(domain, currentPeriod, { force: true }).catch((err) =>
        LogHelper.warn(`[Orchestrator] RFC-0243: hidratação de ${domain} falhou:`, err)
      );
    },
    requestSummary: () => window.MyIOOrchestrator?.requestSummary?.(),
    // Fatia B: RESTATUS a partir do status base; valor de um device movido (O-8b); período vigente
    computeEnergyStatus: (baseStatus, inputs) => _computeEnergyStatus(baseStatus, inputs),
    fetchDeviceValue: (domain, ingestionId) => _fetchSingleDeviceValue(domain, ingestionId),
    periodSig: () => (currentPeriod ? periodSig(currentPeriod) : null),
  });

  /**
   * RFC-0243 fatia B (O-8b) — valor de UM device no domínio de destino de um MOVE-DOMAIN.
   * Não há rota de um device na MAIN para energia/água, e hydrateDomain(force) não traz o device
   * (admissão por alias, F0-12). A linha sai do /summary do cliente (em cache por período — em
   * geral já pré-carregado) e, sem ele, do /devices/totals. Sem linha ou sem valor → value null
   * ("sem leitura").
   * @returns {Promise<{ value: number|null } | null>}
   */
  async function _fetchSingleDeviceValue(domain, ingestionId) {
    if (!currentPeriod || !ingestionId || !DATA_DOMAINS.includes(domain)) return null;
    const MyIO = window.MyIOLibrary;
    const rowValue = (row) => {
      if (!row) return null;
      const v = domain === 'water' ? (row.total_value ?? row.total_volume ?? row.total_pulses) : row.total_value;
      return v === null || v === undefined ? null : Number(v);
    };
    let summary = null;
    try {
      summary = await loadCustomerSummary(domain, currentPeriod);
    } catch (err) {
      LogHelper.warn(`[Orchestrator] RFC-0243: /summary ${domain} do device movido falhou:`, err?.message || err);
    }
    if (summary && Array.isArray(summary.devices)) {
      const dev = summary.devices.find((d) => d && d.id === ingestionId);
      if (!dev) return { value: null };
      if (domain === 'temperature') {
        const r = MyIO?.latestHourlyTemperature?.(dev, { offset: 0, validRange: { min: 15, max: 40 } });
        return { value: r ? r.value : null };
      }
      if (typeof MyIO?.summaryDeviceToTotalsRow !== 'function') return { value: null };
      return { value: rowValue(MyIO.summaryDeviceToTotalsRow(dev, MyIO.summaryLookbackFromIso?.(summary.period) ?? null)) };
    }
    if (domain === 'temperature') return { value: null };
    const creds = window.MyIOOrchestrator?.getCredentials?.();
    if (!MyIO?.buildMyioIngestionAuth || !creds?.CLIENT_ID || !creds?.CLIENT_SECRET || !creds?.CUSTOMER_ING_ID) {
      return { value: null };
    }
    const token = await MyIO.buildMyioIngestionAuth({
      dataApiHost: getDataApiHost(),
      clientId: creds.CLIENT_ID,
      clientSecret: creds.CLIENT_SECRET,
    }).getToken();
    const url = new URL(`${getDataApiHost()}/telemetry/customers/${creds.CUSTOMER_ING_ID}/${domain}/devices/totals`);
    url.searchParams.set('startTime', currentPeriod.startISO);
    url.searchParams.set('endTime', currentPeriod.endISO);
    url.searchParams.set('deep', '1');
    const res = await fetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) emitTokenExpired();
      throw new Error(`API error: ${res.status}`);
    }
    const json = await res.json();
    const rows = Array.isArray(json) ? json : (json?.data ?? []);
    return { value: rowValue(rows.find((r) => r && r.id === ingestionId)) };
  }

  // Request-data listener with pending listeners support
  // RFC-0130: Enhanced with retry logic for resilient data loading
  _onWindow('myio:telemetry:request-data', async (ev) => {
    const { domain, period, widgetId, priority, isRetry } = ev.detail;

    LogHelper.log(
      `[Orchestrator] 📨 Received data request from widget ${widgetId} (domain: ${domain}, priority: ${priority}, isRetry: ${!!isRetry})`
    );

    // Skip disabled domains — prevents spurious retry loops when, e.g., an energy TELEMETRY
    // widget or handleDataLoadError emits this event on a water-only/temperature-only dashboard.
    if (widgetSettings.domainsEnabled && widgetSettings.domainsEnabled[domain] === false) {
      LogHelper.log(`[Orchestrator] ⏭️ Domain ${domain} is disabled (domainsEnabled), ignoring request`);
      return;
    }

    // Cards já montados para o período atual → responde do cache, sem hidratar (sem spinner)
    const ready = readyDomainData(domain, period || currentPeriod);
    if (ready) {
      window.dispatchEvent(
        new CustomEvent('myio:telemetry:provide-data', {
          detail: {
            domain,
            periodKey: ready.periodKey,
            items: ready.items,
            _reemit: true,
            _triggeredBy: widgetId,
          },
        })
      );
      try {
        lastProvide.set(domain, { periodKey: ready.periodKey, at: Date.now() });
      } catch {
        // Silently ignore
      }
      return;
    }

    // Check if already loading
    if (OrchestratorState.loading[domain]) {
      LogHelper.log(`[Orchestrator] ⏳ Already loading ${domain}, adding to pending listeners`);

      // Add pending listener
      if (!OrchestratorState.pendingListeners[domain]) {
        OrchestratorState.pendingListeners[domain] = [];
      }

      OrchestratorState.pendingListeners[domain].push((data) => {
        window.dispatchEvent(new CustomEvent('myio:telemetry:provide-data', { detail: data.detail }));
        try {
          lastProvide.set(domain, { periodKey: data.detail.periodKey, at: Date.now() });
          hideGlobalBusy(domain);
        } catch {
          // Silently ignore
        }
      });

      return;
    }

    // Fetch fresh data
    OrchestratorState.loading[domain] = true;

    try {
      const p = period || currentPeriod;
      if (p) {
        LogHelper.log(`[Orchestrator] 📡 myio:telemetry:request-data → hydrateDomain(${domain})`);
        // Widget de um domínio fora da tela (ex.: montado junto no boot): carrega em silêncio,
        // sem busy nem toast — ele recebe o provide-data do mesmo jeito
        const background = !!visibleTab && visibleTab !== domain;
        await hydrateDomain(domain, p, background ? { silent: true } : {});
      } else {
        // RFC-0130: No period available - use retry mechanism
        LogHelper.log(
          `[Orchestrator] 📡 myio:telemetry:request-data - no period, starting retry for ${domain}`
        );
        OrchestratorState.loading[domain] = false;

        // Start retry in background (non-blocking)
        requestDataWithRetry(domain, null);
      }
    } catch (error) {
      LogHelper.error(`[Orchestrator] Error hydrating ${domain}:`, error);
      OrchestratorState.loading[domain] = false;
    }
  });

  // Telemetry reporting
  if (!config?.debugMode && typeof window.tbClient !== 'undefined') {
    _everyMs(
      () => {
        try {
          window.tbClient.sendTelemetry(metrics.generateTelemetrySummary());
        } catch (e) {
          LogHelper.warn('[Orchestrator] Failed to send telemetry:', e);
        }
      },
      5 * 60 * 1000
    );
  }

  // RFC-0048: Widget Busy Monitor - Detects stuck widgets showing busy for too long
  const widgetBusyMonitor = {
    timers: new Map(), // domain -> timeoutId
    TIMEOUT_MS: 30000, // 30 seconds

    startMonitoring(domain) {
      // Clear existing timer if any
      this.stopMonitoring(domain);

      const timerId = setTimeout(() => {
        LogHelper.error(
          `[WidgetMonitor] ⚠️ Widget ${domain} has been showing busy for more than ${
            this.TIMEOUT_MS / 1000
          }s!`
        );
        LogHelper.error(`[WidgetMonitor] Possible issues:`);
        LogHelper.error(`[WidgetMonitor] 1. Widget não recebeu dados do orchestrator`);
        LogHelper.error(`[WidgetMonitor] 2. Widget recebeu dados vazios mas não chamou hideBusy()`);
        LogHelper.error(`[WidgetMonitor] 3. Erro silencioso impedindo processamento`);

        // Log current busy state
        const busyState = globalBusyState;
        LogHelper.error(`[WidgetMonitor] Current busy state:`, busyState);

        // Attempt auto-recovery: force hide busy for stuck widget
        LogHelper.warn(`[WidgetMonitor] 🔧 Attempting auto-recovery: forcing hideBusy for ${domain}`);
        hideGlobalBusy(domain);

        // RFC-0106: Show toast and reload page when widget is stuck
        window.MyIOUtils?.handleDataLoadError(domain, 'widget stuck in busy state for 30s');
      }, this.TIMEOUT_MS);

      this.timers.set(domain, timerId);
      LogHelper.log(`[WidgetMonitor] ✅ Started monitoring ${domain} (timeout: ${this.TIMEOUT_MS / 1000}s)`);
    },

    stopMonitoring(domain) {
      const timerId = this.timers.get(domain);
      if (timerId) {
        clearTimeout(timerId);
        this.timers.delete(domain);
        LogHelper.log(`[WidgetMonitor] ✅ Stopped monitoring ${domain}`);
      }
    },

    stopAll() {
      for (const [domain, timerId] of this.timers.entries()) {
        clearTimeout(timerId);
        LogHelper.log(`[WidgetMonitor] ✅ Stopped monitoring ${domain}`);
      }
      this.timers.clear();
    },
  };

  // Public API
  return {
    hydrateDomain,
    setVisibleTab: (tab) => {
      visibleTab = tab;
    },
    getVisibleTab: () => visibleTab,
    // RFC-0152c: exposed so HEADER's auto-select derives the right domain on
    // water-only/temperature-only dashboards instead of hardcoding 'energy'.
    getFirstEnabledDomain: firstEnabledDomain,
    getCurrentPeriod: () => currentPeriod,
    // RFC-0243 A2: sensores do espaço (mesmo LUC) deste painel — todas as linhas do
    // datasource (todos os aliases), hidratados ou não. Usado pelo modal de Settings
    // (lib `findSpaceSiblings`); lib antiga simplesmente não chama.
    findDevicesByIdentifier: (identifier) => {
      try {
        return _settingsFindDevicesByIdentifier(self?.ctx?.data, identifier, ALLOWED_ALIASES_BY_DOMAIN);
      } catch (err) {
        LogHelper.warn('[Orchestrator] RFC-0243: findDevicesByIdentifier falhou:', err);
        return [];
      }
    },
    // RFC-0243 C: deviceProfiles em uso neste painel (sugestões do combobox do Settings,
    // lib `getDeviceProfileSuggestions`); lib antiga simplesmente não chama.
    getObservedDeviceProfiles: (domain) => {
      try {
        return _settingsObservedDeviceProfiles(self?.ctx?.data, domain, ALLOWED_ALIASES_BY_DOMAIN);
      } catch (err) {
        LogHelper.warn('[Orchestrator] RFC-0243: getObservedDeviceProfiles falhou:', err);
        return [];
      }
    },
    getStats: () => ({
      totalRequests: metrics.totalRequests,
      inFlightCount: inFlight.size,
    }),
    tokenManager,
    metrics,
    config,

    // RFC-0130: Expose retry functions for external use
    requestDataWithRetry,
    waitForPeriodWithRetry,

    // Expose centralized busy management
    showGlobalBusy,
    hideGlobalBusy,

    // RFC-0107: Contract loading modal functions
    updateContractModalDomain,
    updateContractModalStatus,

    // Expose shared state
    getSharedWidgetState: () => sharedWidgetState,
    setSharedPeriod: (period) => {
      sharedWidgetState.activePeriod = period;
    },

    // Expose busy state for debugging
    getBusyState: () => ({ ...globalBusyState }),

    // Expose widget busy monitor
    widgetBusyMonitor,

    // Opt-in dos *_MANUAL em Lojas mudou depois de dados já publicados: reemite energia/água
    // DESTE customer, para Lojas/totais não ficarem com o retrato anterior.
    reemitForManualStoresOptIn: (customerId) => {
      if (!customerId) return;
      reemitLoadedDomains(['energy', 'water'], customerId);
      try {
        window.MyIOOrchestrator?.requestSummary?.();
      } catch {
        // ENERGY summary é opcional neste dashboard
      }
    },

    // RFC-0181: Return classified groups from cached domain data
    // Returns { lojas, entrada, areacomum, ocultos } for energy
    // Returns { lojas, entrada, areacomum, banheiros, ocultos } for water
    getEnergyGroups: () => {
      const items = window.MyIOOrchestratorData?.energy?.items || [];
      return categorizeItemsByGroup(items);
    },
    getWaterGroups: () => {
      const items = window.MyIOOrchestratorData?.water?.items || [];
      return categorizeItemsByGroupWater(items);
    },
    getTemperatureGroups: () => {
      const items = window.MyIOOrchestratorData?.temperature?.items || [];
      return categorizeItemsByGroupTemperature(items);
    },

    setCredentials: (customerId, clientId, clientSecret) => {
      LogHelper.log(`[Orchestrator] 🔐 setCredentials called with:`, {
        customerId,
        clientId,
        clientSecretLength: clientSecret?.length || 0,
      });

      CUSTOMER_ING_ID = customerId;
      CLIENT_ID = clientId;
      CLIENT_SECRET = clientSecret;

      LogHelper.log(`[Orchestrator] ✅ Credentials set successfully:`, {
        CUSTOMER_ING_ID,
        CLIENT_ID,
        CLIENT_SECRET_length: CLIENT_SECRET?.length || 0,
      });

      // RFC-0051.2: Mark credentials as set
      if (window.MyIOOrchestrator) {
        window.MyIOOrchestrator.credentialsSet = true;
      }

      // Resolve the promise to unblock waiting fetchAndEnrich calls
      if (credentialsResolver) {
        credentialsResolver();
        LogHelper.log(`[Orchestrator] ✅ Credentials promise resolved - unblocking pending requests`);
      }
    },

    getCredentials: () => {
      return {
        CUSTOMER_ING_ID,
        CLIENT_ID,
        CLIENT_SECRET,
      };
    },

    /**
     * RFC-0097: Calculate and dispatch energy summary for ENERGY widget
     * Called by ENERGY widget's waitForOrchestratorAndRequestSummary
     * Calculates customerTotal, equipmentsTotal, lojasTotal from cached data
     */
    requestSummary: () => {
      LogHelper.log('[Orchestrator] requestSummary called by ENERGY widget');

      const cachedData = window.MyIOOrchestratorData?.energy;
      // RFC-0243 B: domínio carregado que ficou vazio (REMOVE / MOVE do último card) publica zeros
      const loadedAndEmpty = !!cachedData && Array.isArray(cachedData.allItems) && Array.isArray(cachedData.items);
      if (!cachedData || !cachedData.items || (cachedData.items.length === 0 && !loadedAndEmpty)) {
        LogHelper.warn('[Orchestrator] requestSummary: No energy data cached yet');
        return;
      }

      // RFC-0243 B: device movido ainda pendente / "sem leitura" fica fora dos totais
      const items = cachedData.items.filter(_settingsCountsInTotals);
      let customerTotal = 0;
      let equipmentsTotal = 0;
      let lojasTotal = 0;

      items.forEach((item) => {
        const value = Number(item.value) || Number(item.consumption) || 0;
        customerTotal += value;

        // Check if it's a store device — deviceProfile apenas (deviceType em desuso)
        const deviceProfile = String(item.deviceProfile || '').toUpperCase();
        const isStore = deviceProfile.startsWith('3F_MEDIDOR');

        if (isStore) {
          lojasTotal += value;
        } else {
          equipmentsTotal += value;
        }
      });

      // Note: lojasTotal is calculated directly, not as difference
      // For backwards compatibility with old ENERGY widget, also provide 'difference'
      const energySummary = {
        customerTotal,
        unfilteredTotal: customerTotal,
        isFiltered: false,
        deviceCount: items.length,
        equipmentsTotal,
        lojasTotal,
        difference: lojasTotal, // For backwards compatibility
      };

      LogHelper.log(
        `[Orchestrator] 📊 Emitting myio:energy-summary-ready (total: ${customerTotal.toFixed(
          2
        )} kWh, equip: ${equipmentsTotal.toFixed(2)}, lojas: ${lojasTotal.toFixed(2)})`
      );

      window.dispatchEvent(
        new CustomEvent('myio:energy-summary-ready', {
          detail: energySummary,
        })
      );
    },

    // ── RFC-0234 v2: persistência do perfil de classificação (GCDR entities) ──
    // O MENU é endpoint-agnóstico (§D) e delega aqui; a URL/credenciais do
    // store vivem só no bloco "RFC-0234 v2 — STORE" deste arquivo.
    saveDeviceClassificationProfile: (nextProfile) => rfc0207SaveActiveProfile(nextProfile),

    /** Desfaz toda customização do customer no GCDR, voltando ao default de sistema. */
    revertDeviceClassificationProfile: () => rfc0234RevertActiveProfile(),

    /** Recarrega o perfil do store (usado após save externo / troca de customer). */
    reloadDeviceClassificationProfile: (customerId) =>
      rfc0207LoadActiveProfile(customerId || window.MyIOOrchestrator?.customerTB_ID || ''),

    // ── RFC-0180: GCDR API methods ───────────────────────────────────────────
    // Owned by the orchestrator so widgets (AlarmsTab, etc.) don't carry
    // URL / API-key config — they always use the authoritative orchestrator state.

    async gcdrFetchCustomerRules() {
      const orch = window.MyIOOrchestrator;
      const url = `${orch.gcdrApiBaseUrl}/customers/${encodeURIComponent(orch.gcdrCustomerId)}/rules`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-API-Key': orch.gcdrApiKey,
          'X-Tenant-ID': orch.gcdrTenantId,
          Accept: 'application/json',
        },
      });
      if (response.status === 404) return [];
      if (!response.ok) throw new Error(`GCDR rules HTTP ${response.status}: ${response.statusText}`);
      const json = await response.json();
      return json.items ?? json.data?.items ?? [];
    },

    async gcdrPostAlarmAction(alarmId, action) {
      const orch = window.MyIOOrchestrator;
      const response = await fetch(
        `${orch.alarmsApiBaseUrl}/alarms/${encodeURIComponent(alarmId)}/${action}`,
        {
          method: 'POST',
          headers: {
            'X-API-Key': orch.gcdrApiKey,
            'X-Tenant-ID': orch.gcdrTenantId,
          },
        }
      );
      return response.ok;
    },

    async gcdrPatchRuleScope(ruleId, entityIds) {
      const orch = window.MyIOOrchestrator;
      const response = await fetch(`${orch.gcdrApiBaseUrl}/api/v1/rules/${encodeURIComponent(ruleId)}`, {
        method: 'PATCH',
        headers: {
          'X-API-Key': orch.gcdrApiKey,
          'X-Tenant-ID': orch.gcdrTenantId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ scope: { type: 'DEVICE', entityIds } }),
      });
      return response.ok;
    },

    async gcdrPatchRuleValue(ruleId, alarmConfig) {
      const orch = window.MyIOOrchestrator;
      const response = await fetch(`${orch.gcdrApiBaseUrl}/rules/${encodeURIComponent(ruleId)}`, {
        method: 'PATCH',
        headers: {
          'X-API-Key': orch.gcdrApiKey,
          'X-Tenant-ID': orch.gcdrTenantId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ alarmConfig }),
      });
      return response.ok;
    },

    // ── RFC-0191: Enqueue-Close Alarms on Rule Unassignment ───────────────────
    /**
     * Enqueue a close job for all alarms matching the given rule × device pair.
     * Called by AlarmsTab when the user confirms removal of a pre-checked rule.
     *
     * POST {alarmsApiBaseUrl}/api/v1/alarms/enqueue-close
     * Body: { customerId, ruleId, deviceId }
     * 202 → { data: { alarmId, jobId, message } }
     *
     * Fire-and-forget: a non-202 response is logged as a warning but does NOT
     * block the subsequent gcdrPatchRuleScope call.
     *
     * @param {string} ruleId   - GCDR rule UUID
     * @param {string} deviceId - GCDR device UUID (gcdrDeviceId)
     * @returns {Promise<boolean>} true if the job was accepted (HTTP 202)
     */
    async gcdrEnqueueCloseAlarms(ruleId, deviceId) {
      const orch = window.MyIOOrchestrator;
      const url = `${orch.alarmsApiBaseUrl}/api/v1/alarms/enqueue-close`;
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Tenant-ID': orch.gcdrTenantId || '',
            'X-API-KEY': orch.gcdrApiKey || '',
          },
          body: JSON.stringify({
            customerId: orch.gcdrCustomerId,
            ruleId,
            deviceId,
          }),
        });
        if (response.status === 202) {
          const json = await response.json().catch(() => ({}));
          LogHelper.log('[Orchestrator] RFC-0191 enqueue-close accepted:', json?.data);
          return true;
        }
        LogHelper.warn('[Orchestrator] RFC-0191 enqueue-close unexpected status:', response.status);
        return false;
      } catch (err) {
        LogHelper.warn('[Orchestrator] RFC-0191 enqueue-close network error:', err);
        return false;
      }
    },

    destroy: () => {
      // Abort all in-flight requests
      abortAllInflight();

      // Stop all widget monitors
      widgetBusyMonitor.stopAll();

      // Clean up busy overlay
      hideGlobalBusy();
      const busyEl = document.getElementById(BUSY_OVERLAY_ID);
      if (busyEl && busyEl.parentNode) {
        busyEl.parentNode.removeChild(busyEl);
      }
      // BUGFIX BUSY-RACE: o LoadingSpinner da lib tem DOM próprio compartilhado —
      // destrói e solta a instância do singleton para o próximo dashboard recriar
      // (senão o spinner cacheado aponta para um container removido e nunca aparece).
      if (_busyCtl.spinner) {
        try {
          _busyCtl.spinner.destroy();
        } catch (e) {
          /* já destruído */
        }
        _busyCtl.spinner = null;
      }
      _busyCtl.activeRequests.clear();
      if (_busyCtl.pendingHideId) {
        clearTimeout(_busyCtl.pendingHideId);
        _busyCtl.pendingHideId = null;
      }
      _busyCtl.state.isVisible = false;
    },
  };
})();

// RFC-0051.2: Update stub with real implementation and mark as ready
if (window.MyIOOrchestrator && !window.MyIOOrchestrator.isReady) {
  // Merge real implementation with stub
  Object.assign(window.MyIOOrchestrator, MyIOOrchestrator);

  // Mark as ready
  window.MyIOOrchestrator.isReady = true;
  window.MyIOOrchestrator.credentialsSet = false; // Will be set by setCredentials()

  LogHelper.log('[Orchestrator] ✅ Orchestrator fully initialized and ready');

  // Emit ready event for widgets that are waiting
  window.dispatchEvent(
    new CustomEvent('myio:orchestrator:ready', {
      detail: { timestamp: Date.now() },
    })
  );

  LogHelper.log('[Orchestrator] 📢 Emitted myio:orchestrator:ready event');

  // RFC-0130: Auto-trigger data fetch when both orchestrator is ready AND period is available
  // This solves the "data doesn't load automatically" issue
  // FIX: do NOT fall back to 'energy' when no tab is visible yet — water-only/temperature-only
  // customers would start an energy retry loop (handleDataLoadError → 15 retries × 20s timeout).
  // myio:dashboard-state from MENU and myio:update-date from HEADER are the primary triggers
  // and will fire shortly after, so skipping the auto-trigger here is safe.
  setTimeout(() => {
    const domain = window.MyIOOrchestrator?.getVisibleTab?.();
    if (!domain) {
      LogHelper.log(
        '[Orchestrator] ⏳ RFC-0130: No visible tab yet, skipping auto-trigger (MENU will fire myio:dashboard-state)'
      );
      return;
    }
    const period = window.MyIOOrchestrator?.getCurrentPeriod?.();

    if (period) {
      LogHelper.log(`[Orchestrator] 🚀 RFC-0130: Auto-triggering data fetch for ${domain} after ready`);
      window.MyIOOrchestrator?.hydrateDomain?.(domain, period);
    } else {
      LogHelper.log(`[Orchestrator] ⏳ RFC-0130: No period yet, will wait for myio:update-date event`);
      // Start retry loop for visible domain
      if (window.MyIOOrchestrator?.requestDataWithRetry) {
        window.MyIOOrchestrator.requestDataWithRetry(domain, null);
      }
    }
  }, 500);

  // RFC-0107: Contract loading will be initialized from self.onInit after customerTB_ID is set
} else {
  // Fallback: no stub exists (shouldn't happen but be safe)
  window.MyIOOrchestrator = MyIOOrchestrator;
  window.MyIOOrchestrator.isReady = true;
  window.MyIOOrchestrator.credentialsSet = false;

  LogHelper.log('[MyIOOrchestrator] Initialized (no stub found)');

  // RFC-0130: Auto-trigger for fallback case
  // FIX: same as primary path — skip if no tab visible yet
  setTimeout(() => {
    const domain = window.MyIOOrchestrator?.getVisibleTab?.();
    if (!domain) return;
    const period = window.MyIOOrchestrator?.getCurrentPeriod?.();

    if (period) {
      LogHelper.log(`[Orchestrator] 🚀 RFC-0130: Auto-triggering data fetch for ${domain} (fallback)`);
      window.MyIOOrchestrator?.hydrateDomain?.(domain, period);
    }
  }, 500);

  // RFC-0107: Contract loading will be initialized from self.onInit after customerTB_ID is set
}

// RFC-0240: fora do if/else — no carregamento normal ainda não há stub (ele nasce no onInit),
// então é o ramo "fallback" que publica o orquestrador.
window.MyIOOrchestrator.manualDeviceProvisioner = _manualDeviceProvisioner;
// RFC-0244 Slice C (idem, fora do if/else): provisioner REAL do wizard "Novo medidor"
Object.defineProperty(window.MyIOOrchestrator, 'addDeviceProvisioner', {
  configurable: true,
  enumerable: true,
  get: _wizardPublishedProvisioner,
});
// RFC-0241 Part B (idem, fora do if/else): params.money do relatório (Reports Hub) + estado R$
window.MyIOOrchestrator.getReportMoney = (domain) => window.MyIOUtils.getReportMoney(domain);
Object.defineProperty(window.MyIOOrchestrator, 'moneyState', {
  configurable: true,
  enumerable: false,
  get: () => ({
    mode: _moneyState.mode,
    periodKey: window.MyIOOrchestratorData?.[window.MyIOOrchestrator?.getVisibleTab?.()]?.periodKey || null,
    byDomain: _moneyCoverageSummary(),
  }),
});

/**
 * RFC-0107: Initializes the contract loading modal and fetches device counts
 * This function is called when the orchestrator becomes ready
 */
async function initializeContractLoading() {
  // Descontinuado por padrão (settings enableContractValidation): nada de modal, validação ou alerta
  if (!widgetSettings.enableContractValidation) {
    LogHelper.log('[RFC-0107] Validação de contrato desligada (enableContractValidation=false)');
    return;
  }

  const customerTB_ID = widgetSettings.customerTB_ID;
  if (!customerTB_ID) {
    LogHelper.warn('[RFC-0107] customerTB_ID not available, skipping contract initialization');
    return;
  }

  LogHelper.log('[RFC-0107] 📋 Initializing contract loading...');

  // Show the contract loading modal immediately — a não ser que os cards já estejam na tela
  // (modal curto: fecha quando os cards do domínio visível aparecem)
  if (window._contractBusyReleased) {
    LogHelper.log('[RFC-0107] Cards já na tela — modal de contrato não abre; validação em segundo plano');
  } else if (window.MyIOOrchestrator?.showGlobalBusy) {
    window.MyIOOrchestrator.showGlobalBusy('contract', 'Carregando contrato...', 60000);
    LogHelper.log('[RFC-0107] Contract loading modal shown');
  }

  try {
    // Fetch device counts from SERVER_SCOPE
    const deviceCounts = await fetchDeviceCountAttributes(
      customerTB_ID,
      'CUSTOMER',
      self.ctx?.settings?.tbBaseUrl || ''
    );

    if (deviceCounts) {
      LogHelper.log('[RFC-0107] Device counts fetched:', deviceCounts);

      // Update the loading modal with expected counts (modal DOM should exist now)
      if (window.MyIOOrchestrator?.updateContractModalDomain) {
        window.MyIOOrchestrator.updateContractModalDomain('energy', deviceCounts.energy, false);
        window.MyIOOrchestrator.updateContractModalDomain('water', deviceCounts.water, false);
        window.MyIOOrchestrator.updateContractModalDomain('temperature', deviceCounts.temperature, false);
        LogHelper.log('[RFC-0107] Modal domains updated with expected counts');
      }

      // Store counts in CONTRACT_STATE (initial, not validated yet)
      window.CONTRACT_STATE = {
        ...window.CONTRACT_STATE,
        energy: deviceCounts.energy,
        water: deviceCounts.water,
        temperature: deviceCounts.temperature,
        timestamp: new Date().toISOString(),
      };

      // Listen for domain data loaded events to update modal and validate
      setupContractValidationListeners(deviceCounts);
    } else {
      LogHelper.warn('[RFC-0107] No device counts available from SERVER_SCOPE');
    }
  } catch (error) {
    LogHelper.error('[RFC-0107] Error initializing contract loading:', error);
  }
}

/**
 * RFC-0107: Sets up listeners to track domain loading and validate contract
 * @param {Object} expectedCounts - Device counts from SERVER_SCOPE
 */
function setupContractValidationListeners(expectedCounts) {
  // FIX: Only track domains that are enabled AND have configured devices (total > 0)
  const enabledDomains = widgetSettings.domainsEnabled || { energy: true, water: true, temperature: true };
  const activeDomains = ['energy', 'water', 'temperature'].filter((d) => {
    const isEnabled = enabledDomains[d];
    const hasDevices = expectedCounts[d]?.total > 0;
    if (isEnabled && !hasDevices) {
      LogHelper.log(
        `[RFC-0107] Domain ${d} enabled but has no configured devices (total=0), skipping validation`
      );
    }
    return isEnabled && hasDevices;
  });

  LogHelper.log('[RFC-0107] Active domains for validation:', activeDomains);

  // If no domains have configured devices, finalize immediately with current state
  if (activeDomains.length === 0) {
    LogHelper.log(
      '[RFC-0107] No domains with configured devices, finalizing contract validation immediately'
    );
    storeContractState(expectedCounts, { isValid: true, discrepancies: [] });
    return;
  }

  const domainsLoaded = {};
  const domainsFetchComplete = {};
  activeDomains.forEach((d) => {
    domainsLoaded[d] = false;
    domainsFetchComplete[d] = false;
  });

  let validationFinalized = false;
  let validationTimeoutId = null;

  // RFC-0107 FIX: Fallback timeout - finalize validation after 15 seconds even if not all domains reported
  // This prevents the user from having to navigate through all tabs to enable contract status
  const VALIDATION_TIMEOUT_MS = 15000;

  const finalizeWithTimeout = () => {
    if (validationFinalized) return;

    const loadedDomains = Object.entries(domainsLoaded)
      .filter(([_, loaded]) => loaded)
      .map(([d]) => d);
    const pendingDomains = Object.entries(domainsLoaded)
      .filter(([_, loaded]) => !loaded)
      .map(([d]) => d);

    LogHelper.warn(
      `[RFC-0107] Validation timeout after ${VALIDATION_TIMEOUT_MS}ms - finalizing with partial data`
    );
    LogHelper.log(
      `[RFC-0107] Loaded domains: [${loadedDomains.join(', ')}], Pending: [${pendingDomains.join(', ')}]`
    );

    validationFinalized = true;
    window.removeEventListener('myio:state:ready', handleStateReady);
    window.removeEventListener('myio:domain:fetch-complete', handleFetchComplete);

    // Finalize with whatever data we have - skip validation for pending domains
    storeContractState(expectedCounts, {
      isValid: true,
      discrepancies: [],
      partialLoad: pendingDomains.length > 0,
    });
  };

  validationTimeoutId = setTimeout(finalizeWithTimeout, VALIDATION_TIMEOUT_MS);

  // Listen for domain state-ready events (data is in STATE)
  const handleStateReady = (event) => {
    const { domain } = event.detail || {};
    if (!domain || !activeDomains.includes(domain)) return;

    LogHelper.log(`[RFC-0107] Domain ${domain} data ready`);
    domainsLoaded[domain] = true;

    // Check for validation discrepancies
    const state = window.STATE;
    let hasError = false;

    if (domain === 'energy' && state?.energy) {
      const actual =
        (state.energy.lojas?.count || 0) +
        (state.energy.entrada?.count || 0) +
        (state.energy.areacomum?.count || 0);
      hasError = expectedCounts.energy.total > 0 && actual !== expectedCounts.energy.total;
    } else if (domain === 'water' && state?.water) {
      const actual =
        (state.water.lojas?.count || 0) +
        (state.water.entrada?.count || 0) +
        (state.water.areacomum?.count || 0);
      hasError = expectedCounts.water.total > 0 && actual !== expectedCounts.water.total;
    } else if (domain === 'temperature' && state?.temperature) {
      const actual =
        (state.temperature.lojas?.count || 0) +
        (state.temperature.entrada?.count || 0) +
        (state.temperature.areacomum?.count || 0);
      hasError = expectedCounts.temperature.total > 0 && actual !== expectedCounts.temperature.total;
    }

    // Update modal domain status
    if (window.MyIOOrchestrator?.updateContractModalDomain) {
      window.MyIOOrchestrator.updateContractModalDomain(
        domain,
        expectedCounts[domain],
        true, // isLoaded
        hasError
      );
    }

    // Check if all domains are loaded and fetch complete
    checkAllComplete();
  };

  // RFC-0107 FIX: Listen for fetch-complete events (after Finally block)
  const handleFetchComplete = (event) => {
    const { domain } = event.detail || {};
    if (!domain || !activeDomains.includes(domain)) return;

    LogHelper.log(`[RFC-0107] Domain ${domain} fetch complete (finally block done)`);
    domainsFetchComplete[domain] = true;

    // Check if all domains are loaded and fetch complete
    checkAllComplete();
  };

  // Check if all domains have both state-ready and fetch-complete
  const checkAllComplete = () => {
    if (validationFinalized) return;

    const allStateReady = Object.values(domainsLoaded).every((loaded) => loaded);
    const allFetchComplete = Object.values(domainsFetchComplete).every((complete) => complete);

    LogHelper.log(
      `[RFC-0107] checkAllComplete: stateReady=${allStateReady}, fetchComplete=${allFetchComplete}`
    );

    if (allStateReady && allFetchComplete) {
      validationFinalized = true;
      // Clear the fallback timeout since validation completed normally
      if (validationTimeoutId) {
        clearTimeout(validationTimeoutId);
        validationTimeoutId = null;
      }
      LogHelper.log('[RFC-0107] All domains loaded AND fetch complete - finalizing validation');
      finalizeContractValidation(expectedCounts);
      window.removeEventListener('myio:state:ready', handleStateReady);
      window.removeEventListener('myio:domain:fetch-complete', handleFetchComplete);
    }
  };

  _onWindow('myio:state:ready', handleStateReady);
  _onWindow('myio:domain:fetch-complete', handleFetchComplete);

  // Also check for already-loaded domains (in case events were missed)
  setTimeout(() => {
    activeDomains.forEach((domain) => {
      if (!domainsLoaded[domain] && window.STATE?.isReady?.(domain)) {
        handleStateReady({ detail: { domain } });
      }
    });
  }, 100);
}

/**
 * RFC-0107: Finalizes contract validation and stores state
 * @param {Object} expectedCounts - Device counts from SERVER_SCOPE
 */
function finalizeContractValidation(expectedCounts) {
  LogHelper.log('[RFC-0107] All domains loaded, finalizing contract validation...');

  // Validate all domains
  const validationResult = validateDeviceCounts(expectedCounts);

  // Store final CONTRACT_STATE
  storeContractState(expectedCounts, validationResult);

  // Update modal status
  if (window.MyIOOrchestrator?.updateContractModalStatus) {
    const totalExpected =
      expectedCounts.energy.total + expectedCounts.water.total + expectedCounts.temperature.total;

    if (validationResult.isValid) {
      window.MyIOOrchestrator.updateContractModalStatus(
        true,
        `${totalExpected} dispositivos carregados com sucesso`
      );
    } else {
      const discrepancyDomains = validationResult.discrepancies.map((d) => d.domain).join(', ');
      window.MyIOOrchestrator.updateContractModalStatus(
        false,
        `Divergências detectadas em: ${discrepancyDomains}`
      );
    }
  }

  LogHelper.log('[RFC-0107] ✅ Contract validation complete:', validationResult);

  // Modal já fechou (cards na tela): o resultado da validação vai por toast
  if (window._contractBusyReleased) {
    const Toast = window.MyIOLibrary?.MyIOToast;
    const totalExpected =
      expectedCounts.energy.total + expectedCounts.water.total + expectedCounts.temperature.total;
    if (validationResult.isValid) {
      Toast?.success?.(`Contrato validado: ${totalExpected} dispositivos`, 3000);
    } else {
      // Quantidade contratada (atributos do cliente) × dispositivos carregados do ThingsBoard,
      // por domínio — sem repetir domínio (as divergências vêm por categoria)
      const LABEL = { energy: 'energia', water: 'água', temperature: 'temperatura' };
      const totals = validationResult.discrepancies.filter((d) => d.category === 'total');
      const domains = [...new Set(validationResult.discrepancies.map((d) => d.domain))];
      const detail = domains
        .map((d) => {
          const t = totals.find((x) => x.domain === d);
          return t
            ? `${LABEL[d] || d} ${t.expected} contratados × ${t.actual} carregados`
            : `${LABEL[d] || d} (por grupo)`;
        })
        .join(' · ');
      Toast?.warning?.(`Contrato diferente do cadastro — ${detail}`, 12000);
    }
    return;
  }

  // RFC-0107: Auto-close the contract loading modal after 15 seconds (if not paused)
  window._contractModalAutoCloseId = setTimeout(() => {
    if (window._contractModalPaused) {
      LogHelper.log('[RFC-0107] Auto-close skipped - modal is paused');
      return;
    }
    if (window.MyIOOrchestrator?.hideGlobalBusy) {
      LogHelper.log('[RFC-0107] Auto-closing contract loading modal after 15 seconds');
      // RFC-GAP-FIX: Pass 'contract' domain so energy/water/temp active requests are preserved.
      // Using hideGlobalBusy() with no domain clears ALL activeRequests, hiding the spinner even
      // when the energy domain is still loading, creating a blank-screen gap.
      window.MyIOOrchestrator.hideGlobalBusy('contract');
    }
  }, 15000);

  // Enable close button now that loading is complete
  const closeBtn = document.querySelector('#myio-orchestrator-busy-overlay .contract-close-btn');
  if (closeBtn) {
    closeBtn.disabled = false;
    closeBtn.style.opacity = '1';
    closeBtn.style.cursor = 'pointer';
  }
}
