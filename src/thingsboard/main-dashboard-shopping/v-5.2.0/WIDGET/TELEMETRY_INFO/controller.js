/* global self, window, document, sessionStorage, Chart */

/* =========================================================================
 * ThingsBoard Widget: TELEMETRY_INFO (MyIO v-5.2.0)
 * RFC-0056: 6 Categories + Light Mode + Grid 2 Columns
 * - Consolida informaÃ§Ãµes de entrada e consumidores
 * - GrÃ¡fico de pizza com distribuiÃ§Ã£o de consumo (5 categorias)
 * - Integrado com MyIO Orchestrator (RFC-0042)
 * - Ãrea Comum calculado como residual
 *
 * Autor: MyIO Team
 * Data: 2025-01-24
 * VersÃ£o: 2.0.0 (RFC-0056)
 * =========================================================================*/

// ===================== CONFIGURATION =====================

// RFC-0091: Use shared LogHelper from MAIN widget via window.MyIOUtils
const LogHelper = window.MyIOUtils?.LogHelper || {
  log: (...args) => console.log('[TELEMETRY_INFO]', ...args),
  warn: (...args) => console.warn('[TELEMETRY_INFO]', ...args),
  error: (...args) => console.error('[TELEMETRY_INFO]', ...args),
};

// Widget configuration
// NOTE: WIDGET_DOMAIN variable was removed - always use getWidgetDomain() function
let SHOW_DEVICES_LIST = false;

// RFC-0196: Group filter state — all groups active by default
let GROUP_FILTER = {
  energy: {
    entrada: true,
    lojas: true,
    climatizacao: true,
    elevadores: true,
    escadasRolantes: true,
    outros: true,
  },
  water: {
    entrada: true,
    lojas: true,
    banheiros: true,
    areaComum: true,
  },
};

/**
 * Get widget domain from settings.
 * @returns {string} The configured domain or empty string
 */
function getWidgetDomain() {
  return self.ctx.settings?.DOMAIN || '';
}

// Inject button styles into the host document so they reach the InfoTooltip,
// which is appended to document.body and lives outside the widget's CSS scope.
// Idempotent (id-guarded) — safe across multiple widget instances and re-inits.
(function _injectInfoTooltipButtonCss() {
  if (typeof document === 'undefined') return;
  const STYLE_ID = 'myio-tinfo-tooltip-buttons-css';
  if (document.getElementById(STYLE_ID)) return;
  const css = `
    /* +/- expand toggle inside (i) tooltip device lists */
    .rfc196-expand-btn {
      display: inline-flex; align-items: center; justify-content: center;
      width: 22px; height: 22px; padding: 0; line-height: 1;
      border-radius: 6px; border: 1px solid #c7d2fe;
      background: linear-gradient(180deg, #f5f7ff 0%, #e0e7ff 100%);
      color: #3730a3; font-size: 14px; font-weight: 700;
      cursor: pointer; margin-left: 8px; vertical-align: middle;
      box-shadow: 0 1px 2px rgba(67, 56, 202, 0.12);
      transition: background 0.15s, transform 0.08s, box-shadow 0.15s, border-color 0.15s;
      user-select: none;
    }
    .rfc196-expand-btn:hover {
      background: linear-gradient(180deg, #e0e7ff 0%, #c7d2fe 100%);
      border-color: #a5b4fc; box-shadow: 0 2px 5px rgba(67, 56, 202, 0.2);
    }
    .rfc196-expand-btn:active { transform: scale(0.94); }
    .rfc196-expand-btn:focus-visible { outline: 2px solid #6366f1; outline-offset: 1px; }
    .rfc196-expand-btn[aria-expanded="true"] {
      background: linear-gradient(180deg, #4338ca 0%, #3730a3 100%);
      border-color: #312e81; color: #ffffff;
      box-shadow: 0 2px 6px rgba(55, 48, 163, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.1);
    }
    .rfc196-device-list {
      margin-top: 6px; padding: 6px 10px;
      background: #f8fafc; border-radius: 6px; border: 1px solid #e2e8f0;
    }
    .rfc196-device-item {
      display: grid; grid-template-columns: 70% 30%; align-items: center;
      column-gap: 8px;
      padding: 4px 0; border-bottom: 1px dashed #e2e8f0;
      font-size: 11px; color: #475569;
    }
    .rfc196-device-item:last-child { border-bottom: none; }
    .rfc196-device-item__name {
      min-width: 0;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .rfc196-device-item__value {
      text-align: right; font-variant-numeric: tabular-nums;
      font-weight: 600; color: #1e293b; font-size: 11px;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }

    /* Export footer (CSV / XLS / PDF) — pinned at the bottom of the (i) modal */
    .tinfo-export-footer {
      display: flex; gap: 8px; justify-content: flex-end; align-items: center;
      margin: 14px -16px -16px -16px;
      padding: 10px 14px;
      background: linear-gradient(180deg, #f8fafc 0%, #eef2ff 100%);
      border-top: 1px solid #e2e8f0;
      border-radius: 0 0 11px 11px;
    }
    .tinfo-export-btn {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 6px 12px;
      border-radius: 6px; border: 1px solid #cbd5e1;
      background: #ffffff; color: #334155;
      font-size: 11px; font-weight: 600; letter-spacing: 0.2px;
      cursor: pointer; user-select: none; font-family: inherit; line-height: 1;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
      transition: background 0.15s, border-color 0.15s, box-shadow 0.15s, transform 0.08s;
    }
    .tinfo-export-btn:hover {
      background: #f1f5f9; border-color: #94a3b8;
      box-shadow: 0 2px 4px rgba(15, 23, 42, 0.1);
    }
    .tinfo-export-btn:active { transform: scale(0.97); }
    .tinfo-export-btn:focus-visible { outline: 2px solid #6366f1; outline-offset: 1px; }
    .tinfo-export-btn--accent {
      background: linear-gradient(180deg, #4338ca 0%, #3730a3 100%);
      border-color: #312e81; color: #ffffff;
      box-shadow: 0 2px 6px rgba(55, 48, 163, 0.25);
    }
    .tinfo-export-btn--accent:hover {
      background: linear-gradient(180deg, #3730a3 0%, #312e81 100%);
      border-color: #312e81;
    }
    .tinfo-export-btn__icon { font-size: 14px; line-height: 1; }
  `;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  document.head.appendChild(style);
})();

// RFC-0196: Inline toggle for expandable device lists inside (i) tooltips.
// Switched from capture-phase document listener to inline onclick on each
// button so the handler fires regardless of portal/clone/stopPropagation
// scenarios \u2014 see _installRfc196Toggle below for full notes.
//
// Original capture-phase listener kept as a SAFETY NET so the toggle still
// works if some legacy embed re-uses old HTML without the onclick attribute.

// Inline handler installed on `window` so the onclick attribute in the
// generated button HTML can call it directly. Idempotent across re-inits.
(function _installRfc196InlineToggle() {
  if (typeof window === 'undefined') return;
  if (window.__myioRfc196Toggle) return;
  window.__myioRfc196Toggle = function (btn, ev) {
    // Diagnostic trace \u2014 inspect via window.__rfc196LastCall in console.
    var trace = { stage: 'enter', btn: btn, ev: ev, ts: Date.now() };
    window.__rfc196LastCall = trace;
    try {
      if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
      if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
      if (!btn || !btn.getAttribute) { trace.stage = 'no-btn'; return false; }
      var id = btn.getAttribute('data-devtoggle');
      trace.id = id;
      if (!id) { trace.stage = 'no-id'; return false; }
      var doc = btn.ownerDocument || document;
      var el = null;
      var tooltipRoot =
        (btn.closest && (btn.closest('.myio-info-tooltip') ||
          btn.closest('.myio-info-tooltip__content') ||
          btn.closest('.tnt-tooltip') ||
          btn.closest('.ant-tooltip'))) ||
        null;
      trace.tooltipRoot = tooltipRoot;
      if (tooltipRoot) {
        el = tooltipRoot.querySelector('#rfc196-devlist-' + id);
        trace.viaTooltip = el;
      }
      if (!el && btn.parentElement) {
        el = btn.parentElement.querySelector('#rfc196-devlist-' + id);
        trace.viaParent = el;
        trace.parentHTML = btn.parentElement.innerHTML.slice(0, 500);
      }
      if (!el) {
        var all = doc.querySelectorAll('#rfc196-devlist-' + id);
        trace.queryAllCount = all.length;
        if (all.length === 1) el = all[0];
        else if (all.length > 1 && tooltipRoot) {
          for (var i = 0; i < all.length; i++) {
            if (tooltipRoot.contains(all[i])) { el = all[i]; break; }
          }
          if (!el) el = all[0];
        } else if (all.length > 0) {
          el = all[0];
        } else {
          el = doc.getElementById('rfc196-devlist-' + id);
          trace.viaGetById = el;
        }
      }
      trace.el = el;
      if (!el) {
        trace.stage = 'list-not-found';
        // Also dump sibling chain so we can see what IS there.
        if (btn.parentElement) {
          trace.siblings = Array.from(btn.parentElement.children).map(function (c) {
            return c.tagName + '#' + c.id + '.' + (c.className || '');
          });
        }
        console.warn('[rfc196] list not found', trace);
        return false;
      }
      var opening = el.style.display === 'none' || el.style.display === '';
      trace.displayBefore = el.style.display;
      trace.opening = opening;
      el.style.display = opening ? 'block' : 'none';
      btn.textContent = opening ? '\u2212' : '+';
      btn.setAttribute('aria-expanded', opening ? 'true' : 'false');
      trace.displayAfter = el.style.display;
      trace.stage = 'toggled';
    } catch (err) {
      trace.stage = 'error';
      trace.error = err && err.message;
      console.warn('[rfc196] toggle error', err);
    }
    return false;
  };
})();

// When the InfoTooltip is pinned a clone is created \u2014 both original and clone
// share the same id="rfc196-devlist-${id}". getElementById always returns the
// first in DOM order, so the clone's button toggled the original's hidden list
// and the clone's "+" appeared broken. Fix: scope the lookup to the button's
// closest tooltip container.
// Capture-phase listener (PRIMARY path). ThingsBoard widget CSP blocks inline
// onclick attributes, so the document-level listener is the only reliable way
// to receive clicks on `.rfc196-expand-btn` regardless of how the popup is
// mounted (portal, pinned clone, etc).
(function () {
  function _rfc196Toggle(e) {
    const btn = e.target && e.target.closest ? e.target.closest('.rfc196-expand-btn') : null;
    if (!btn) return;
    if (typeof window.__myioRfc196Toggle === 'function') {
      window.__myioRfc196Toggle(btn, e);
    }
  }
  document.addEventListener('click', _rfc196Toggle, true);
})();

// RFC-0056: Chart colors with MyIO palette (6 categories)
let CHART_COLORS = {
  climatizacao: '#00C896', // Teal (MyIO accent)
  elevadores: '#5B2EBC', // Purple (MyIO primary)
  escadasRolantes: '#FF6B6B', // Red
  lojas: '#FFC107', // Yellow
  outros: '#9C27B0', // Deep Purple
  areaComum: '#4CAF50', // Green (residual)
};

// ===================== ED-1388: TAXONOMIA GCDR DO CUSTOMER =====================

/**
 * ED-1388 — nomes das categorias de energia que existem na taxonomia ATIVA do
 * customer (aplicada pelo MAIN_VIEW em `MyIOUtils.deviceClassificationProfile`,
 * RFC-0234 v2). `null` = mostrar tudo, como antes: widget que não é de energia,
 * sem perfil aplicado, perfil sem `categories`, ou taxonomia degradada (piso
 * baked, que tem todas).
 * @returns {Set<string>|null}
 */
function getEnergyTaxonomyCategories() {
  // A taxonomia é de ENERGIA: no widget de água (ex.: modal da pizza, que roda em
  // qualquer domínio) nada é filtrado — comportamento de antes do ED-1388.
  if (getWidgetDomain() !== 'energy') return null;
  const u = window.MyIOUtils || {};
  if (u.deviceClassificationProfileSource?.degraded) return null;
  const profile = u.deviceClassificationProfile || u.deviceClassificationProfileRaw;
  const cats = profile?.domains?.energy?.categories;
  if (!cats || !Array.isArray(cats.rules)) return null;
  const names = new Set(cats.rules.map((r) => String(r?.name || '')));
  if (cats.fallback?.name) names.add(cats.fallback.name);
  return names;
}

/**
 * ED-1388 — o card/fatia/legenda de uma categoria de consumidores aparece?
 * Só Climatização, Elevadores e Esc. Rolantes dependem da taxonomia; Entrada,
 * Lojas, Outros (fallback) e Área Comum (residual) aparecem sempre.
 * @param {string} key - chave de STATE.consumidores
 * @returns {boolean}
 */
function isEnergyCategoryVisible(key) {
  const TAXONOMY = { climatizacao: 'climatizacao', elevadores: 'elevadores', escadasRolantes: 'escadas_rolantes' };
  if (!TAXONOMY[key]) return true;
  const names = getEnergyTaxonomyCategories();
  if (!names || names.has(TAXONOMY[key])) return true;
  // Nunca esconder consumo real (ex.: caminho legado processOrchestratorData, que classifica por nome).
  return (STATE.consumidores?.[key]?.total || 0) > 0;
}

/**
 * ED-1388 — fatias de consumidores para a pizza e as legendas, já filtradas pela
 * taxonomia (ordem e cores de sempre).
 * @param {{includeOutros?: boolean, includeAreaComum?: boolean}} [opts]
 * @returns {Array<{key:string,label:string,color:string,value:number,perc:number}>}
 */
function _energyChartSlices(opts) {
  const { includeOutros = true, includeAreaComum = true } = opts || {};
  const c = STATE.consumidores;
  const slice = (key, label) => ({
    key,
    label,
    color: CHART_COLORS[key],
    value: c[key] ? c[key].total || 0 : 0,
    perc: c[key] ? c[key].perc || 0 : 0,
  });
  return [
    slice('climatizacao', 'Climatização'),
    slice('elevadores', 'Elevadores'),
    slice('escadasRolantes', 'Esc. Rolantes'),
    slice('lojas', 'Lojas'),
    includeOutros && slice('outros', 'Outros'),
    includeAreaComum && slice('areaComum', 'Área Comum'),
  ].filter((s) => s && isEnergyCategoryVisible(s.key));
}

/** ED-1388 — rótulos das categorias principais visíveis (para textos/fórmulas). */
function _visibleMainCategoryLabels(labels) {
  const L = labels || { climatizacao: 'Climatização', elevadores: 'Elevadores', escadasRolantes: 'Esc. Rolantes' };
  return Object.keys(L)
    .filter((k) => isEnergyCategoryVisible(k))
    .map((k) => L[k]);
}

// RFC-0002: Domain labels for multi-domain support (energy, water, gas)
const DOMAIN_LABELS = {
  energy: {
    title: 'Energia',
    unit: 'kWh',
    icon: 'ℹ️',
  },
  water: {
    title: 'Água 111',
    unit: 'm³',
    icon: '💧',
  },
  gas: {
    title: 'Gás',
    unit: 'm³',
    icon: '🔥',
  },
};

/**
 * RFC-0002: Get domain label configuration
 * @param {string} domain - Domain identifier ('energy', 'water', 'gas')
 * @returns {Object} Domain configuration with title, unit, and icon
 */
function getDomainLabel(domain = 'energy') {
  // Always fallback to 'energy' if domain is invalid or undefined
  return DOMAIN_LABELS[domain] || DOMAIN_LABELS.energy;
}

/**
 * RFC-0105: Aggregate device status from MyIOOrchestratorData
 * This function runs in the widget context where orchestrator data is accessible.
 * Returns both counts AND device lists for the summary tooltip.
 *
 * @param {string} domain - Domain ('energy' or 'water')
 * @returns {Object} Status aggregation with counts and device lists
 */
function aggregateDeviceStatusFromOrchestrator(domain) {
  const result = {
    hasData: false,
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
    // Device lists
    waitingDevices: [],
    weakConnectionDevices: [],
    offlineDevices: [],
    normalDevices: [],
    alertDevices: [],
    failureDevices: [],
    standbyDevices: [],
    noConsumptionDevices: [],
  };

  // RFC-0105: Use items stored from processOrchestratorData (primary source)
  // Falls back to window.MyIOOrchestratorData if available
  let items = RECEIVED_ORCHESTRATOR_ITEMS;

  if (!items || items.length === 0) {
    // Fallback: try window.MyIOOrchestratorData - but validate customer first
    const orchestratorData = window.MyIOOrchestratorData || window.parent?.MyIOOrchestratorData;
    const currentCustomerId = window.MyIOUtils?.customerTB_ID;
    if (orchestratorData && orchestratorData[domain]) {
      // HARD: Validate that cached data belongs to current customer
      const cachedPeriodKey = orchestratorData[domain].periodKey || '';
      const cachedCustomerId = cachedPeriodKey.split(':')[0];
      if (currentCustomerId && cachedCustomerId && cachedCustomerId !== currentCustomerId) {
        LogHelper.warn(
          `[TELEMETRY_INFO] 🚫 MyIOOrchestratorData customer mismatch for ${domain} (cached: ${cachedCustomerId}, current: ${currentCustomerId}) - ignoring stale cache`
        );
        // Clear stale cache
        if (window.MyIOOrchestratorData) delete window.MyIOOrchestratorData[domain];
        items = [];
      } else {
        items = orchestratorData[domain].items || [];
      }
    }
  }

  if (!items || items.length === 0) {
    LogHelper.log('[RFC-0105] No items available for device status aggregation');
    return result;
  }

  result.hasData = true;
  LogHelper.log(`[RFC-0105] Aggregating device status from ${items.length} items`);

  // Threshold for "no consumption" - devices with value below this are considered zero
  const NO_CONSUMPTION_THRESHOLD = domain === 'water' ? 0.001 : 0.01; // m³ for water, kWh for energy

  // RFC-0109: Status mapping for consumption categories (online devices only)
  const consumptionStatusMapping = {
    power_on: 'normal',
    warning: 'alert',
    failure: 'failure',
    standby: 'standby',
  };

  items.forEach((item) => {
    // Build display label with identifier: "label (identifier)" format
    const baseLabel = item.label || item.entityLabel || item.name || '';
    const identifier = item.identifier || item.deviceIdentifier || '';
    const displayLabel =
      identifier && identifier !== baseLabel ? `${baseLabel} (${identifier})` : baseLabel || identifier;

    const deviceInfo = {
      id: item.id || item.deviceId || '',
      label: displayLabel,
      name: item.name || item.entityLabel || '',
    };

    const deviceStatus = item.deviceStatus || 'no_info';
    const connectionStatus = item.connectionStatus || '';
    const value = Number(item.value || item.val || 0);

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
      return;
    }

    // 2. WEAK CONNECTION
    const isWeakConnection =
      deviceStatus === 'weak_connection' ||
      ['bad', 'weak', 'unstable', 'poor', 'degraded'].includes(String(connectionStatus).toLowerCase());
    if (isWeakConnection) {
      result.weakConnection++;
      result.weakConnectionDevices.push(deviceInfo);
      return;
    }

    // 3. OFFLINE
    const isOffline =
      ['no_info', 'offline', 'maintenance', 'power_off'].includes(deviceStatus) ||
      ['offline', 'disconnected'].includes(String(connectionStatus).toLowerCase());
    if (isOffline) {
      result.offline++;
      result.offlineDevices.push(deviceInfo);
      return;
    }

    // 4. ONLINE device - check consumption value first
    // If no consumption (value ~= 0), goes to noConsumption category
    if (Math.abs(value) < NO_CONSUMPTION_THRESHOLD) {
      result.noConsumption++;
      result.noConsumptionDevices.push(deviceInfo);
      return;
    }

    // 5. ONLINE device with consumption - map to status category
    const consumptionCategory = consumptionStatusMapping[deviceStatus];
    if (consumptionCategory) {
      result[consumptionCategory]++;
      result[consumptionCategory + 'Devices'].push(deviceInfo);
    } else {
      // Unknown status for online device with consumption - default to normal
      result.normal++;
      result.normalDevices.push(deviceInfo);
    }
  });

  LogHelper.log(`[RFC-0105] Device status aggregation complete: ${items.length} items processed`);
  return result;
}

/**
 * RFC-0002: Format value based on domain
 * RFC-0108: Updated to use MyIOUtils measurement settings
 * @param {number} value - Numeric value
 * @param {string} domain - Domain ('energy' or 'water')
 * @returns {string} Formatted string with unit
 */
function formatValue(value, domain = 'energy') {
  if (domain === 'water') {
    // RFC-0108: Use MyIOUtils formatting if available, fallback to legacy
    if (window.MyIOUtils?.formatWaterWithSettings) {
      return window.MyIOUtils.formatWaterWithSettings(value);
    }
    // Fallback: Respect water settings
    const settings = window.MyIOUtils?.measurementSettings?.water || { unit: 'm3', decimalPlaces: 3 };
    const decimals = settings.decimalPlaces ?? 2;
    if (settings.unit === 'liters') {
      const liters = value * 1000;
      return (
        liters.toLocaleString('pt-BR', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }) + ' L'
      );
    }
    return (
      value.toLocaleString('pt-BR', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }) + ' m³'
    );
  }
  // Default: energy (kWh)
  return formatEnergy(value);
}

// ===================== STATE =====================

const STATE = {
  entrada: {
    devices: [],
    total: 0,
    perc: 100,
  },
  consumidores: {
    climatizacao: { devices: [], total: 0, perc: 0 },
    elevadores: { devices: [], total: 0, perc: 0 },
    escadasRolantes: { devices: [], total: 0, perc: 0 },
    lojas: { devices: [], total: 0, perc: 0 },
    outros: { devices: [], total: 0, perc: 0 }, // â† RFC-0056: Outros equipamentos de AreaComum
    areaComum: { devices: [], total: 0, perc: 0 }, // â† Residual
    totalGeral: 0,
    percGeral: 100,
  },
  grandTotal: 0,
};

// Chart instance
let pieChartInstance = null;

// Tipo do gráfico de distribuição: 'pie' ou 'bar'.
// Sem preferência salva, a visão alterna sozinha a cada N s (barrinha de contagem no cabeçalho);
// N vem do MAIN_VIEW (setting chartAutoRotateSeconds, padrão 8).
// Clicar numa visão fixa essa preferência (localStorage) e esconde a barrinha; clicar de novo
// na visão já fixada desfaz a preferência e a alternância volta.
const CHART_TYPE_STORAGE_KEY = 'myio:telemetry-info:chartType';
let _chartPref = (() => {
  try {
    const v = window.localStorage.getItem(CHART_TYPE_STORAGE_KEY);
    return v === 'pie' || v === 'bar' ? v : null;
  } catch (_e) {
    return null;
  }
})();
let _chartType = _chartPref || 'pie';

// Valor da fatia/barra no tooltip: número na pizza, { x, y } nas barras horizontais.
function _parsedValue(context) {
  const p = context?.parsed;
  if (p && typeof p === 'object') return Number(p.x) || 0;
  return Number(p) || 0;
}

// Converte a config da pizza em barras horizontais quando o usuário escolheu 'bar'.
// A legenda e o tooltip são os mesmos; só o desenho muda.
function _applyChartType(cfg) {
  if (_chartType !== 'bar') return cfg;
  cfg.type = 'bar';
  const ds = cfg.data.datasets[0];
  ds.borderWidth = 0;
  ds.hoverBorderWidth = 0;
  ds.borderRadius = 6;
  ds.maxBarThickness = 22;
  const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
  cfg.options = cfg.options || {};
  cfg.options.indexAxis = 'y';
  cfg.options.maintainAspectRatio = false;
  cfg.options.animation = { duration: 500, easing: 'easeOutQuart' };
  cfg.options.scales = {
    x: {
      beginAtZero: true,
      grid: { color: 'rgba(0, 0, 0, 0.06)' },
      border: { display: false },
      ticks: { maxTicksLimit: 4, font: { size: 9 }, callback: (v) => compact.format(v) },
    },
    y: {
      grid: { display: false },
      border: { display: false },
      ticks: { font: { size: 10 } },
    },
  };
  return cfg;
}

function _syncChartTypeToggle() {
  const pinned = !!_chartPref;
  $$('#chartTypeToggle')
    .attr('data-active', _chartType)
    .attr('data-pinned', pinned ? 'true' : 'false')
    .find('[data-chart-type]')
    .each(function () {
      const type = this.getAttribute('data-chart-type');
      const on = type === _chartType;
      const label = type === 'bar' ? 'Barras' : 'Pizza';
      this.classList.toggle('is-active', on);
      this.setAttribute('aria-pressed', pinned && on ? 'true' : 'false');
      this.setAttribute(
        'title',
        pinned && on ? `${label} (fixado — clique para voltar a alternar)` : `${label} (clique para fixar)`
      );
    });
  // Barrinha de contagem: visível só enquanto a visão alterna sozinha.
  // O tempo vem do MAIN_VIEW (setting chartAutoRotateSeconds → window.MyIOUtils); lido a cada
  // sincronização porque este widget pode iniciar antes do MAIN publicar o valor. Enquanto não
  // houver valor, vale o padrão do CSS.
  const $countdown = $$('#chartTypeCountdown').attr('data-running', pinned ? 'false' : 'true');
  const secs = Number(window.MyIOUtils?.chartAutoRotateSeconds);
  if ($countdown[0] && Number.isFinite(secs) && secs > 0) {
    $countdown[0].style.setProperty('--ctt-countdown-duration', `${secs}s`);
    $countdown.attr('title', `Alternando entre pizza e barras a cada ${secs} s`);
  }
}

function _renderDistributionChart() {
  if (getWidgetDomain() === 'water') renderWaterPieChart();
  else renderPieChart();
}

// Clique no seletor: fixa a visão; clicar na visão já fixada desfaz a preferência.
function _onChartTypeClick(type) {
  const next = type === 'bar' ? 'bar' : 'pie';
  if (_chartPref === next) {
    _chartPref = null;
    try {
      window.localStorage.removeItem(CHART_TYPE_STORAGE_KEY);
    } catch (_e) {
      /* sem storage */
    }
    _restartChartCountdown();
    _syncChartTypeToggle();
    return;
  }
  _chartPref = next;
  try {
    window.localStorage.setItem(CHART_TYPE_STORAGE_KEY, next);
  } catch (_e) {
    /* sem storage: vale só nesta sessão */
  }
  const changed = _chartType !== next;
  _chartType = next;
  _syncChartTypeToggle();
  if (changed) _renderDistributionChart();
}

// ===== Zoom no hover do card do gráfico (pizza ou barras) =====
// O card já ocupa a largura toda do widget e o ThingsBoard corta o que sai dele (overflow
// hidden). Para o zoom aparecer, os contêineres do widget são abertos só enquanto o card está
// ampliado e restaurados ao sair. O card cresce para o lado onde há espaço na tela.
const CHART_ZOOM_MAX = 1.6;
const CHART_ZOOM_DELAY_MS = 220;
let _chartZoomTimer = null;
let _chartZoomState = null; // { card, restore: [[el, prop, valorAnterior]] }

function _openChartZoom(card) {
  if (!card || _chartZoomState) return;
  try {
    const r = card.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const host = card.closest('gridster') || document.documentElement;
    const hr = host === document.documentElement
      ? { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
      : host.getBoundingClientRect();
    const M = 8;
    const left = Math.max(hr.left, 0) + M;
    const top = Math.max(hr.top, 0) + M;
    const right = Math.min(hr.right, window.innerWidth) - M;
    const bottom = Math.min(hr.bottom, window.innerHeight) - M;
    // Cresce para o lado com mais espaço
    const growLeft = r.left - left > right - r.right;
    const growUp = r.top - top > bottom - r.bottom;
    const roomX = growLeft ? r.right - left : right - r.left;
    const roomY = growUp ? r.bottom - top : bottom - r.top;
    const scale = Math.min(CHART_ZOOM_MAX, roomX / r.width, roomY / r.height);
    if (!(scale > 1.05)) return; // sem espaço: não amplia

    const restore = [];
    const set = (el, prop, value) => {
      restore.push([el, prop, el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)]);
      el.style.setProperty(prop, value, 'important');
    };
    // Abre os contêineres que cortam o card, até o item do grid do dashboard
    let p = card.parentElement;
    for (let i = 0; p && p !== document.body && i < 14; i++, p = p.parentElement) {
      const tag = p.tagName;
      if (tag === 'GRIDSTER') break;
      if (tag === 'GRIDSTER-ITEM') {
        set(p, 'z-index', '50');
        set(p, 'overflow', 'visible');
        break;
      }
      const cs = window.getComputedStyle(p);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') set(p, 'overflow', 'visible');
    }
    card.style.transformOrigin = `${growLeft ? 'right' : 'left'} ${growUp ? 'bottom' : 'top'}`;
    card.style.setProperty('--chart-zoom', String(Math.round(scale * 100) / 100));
    card.classList.add('chart-card--zoomed');
    _chartZoomState = { card, restore };
  } catch (_e) {
    /* sem medida: fica sem zoom */
  }
}

function _closeChartZoom() {
  const s = _chartZoomState;
  if (!s) return;
  _chartZoomState = null;
  s.card.classList.remove('chart-card--zoomed');
  // Restaura os contêineres depois da animação de volta, para o card não ser cortado no caminho
  setTimeout(() => {
    if (_chartZoomState) return; // ampliou de novo nesse meio-tempo
    s.restore.forEach(([el, prop, value, priority]) => {
      if (value) el.style.setProperty(prop, value, priority);
      else el.style.removeProperty(prop);
    });
  }, 200);
}

// Fim de um ciclo da barrinha: troca a visão (só quando não há preferência fixada).
function _onChartCountdownCycle() {
  if (_chartPref) return;
  _chartType = _chartType === 'bar' ? 'pie' : 'bar';
  _syncChartTypeToggle();
  _renderDistributionChart();
}

// Reinicia a animação da barrinha do zero (ao desfazer a preferência).
function _restartChartCountdown() {
  const fill = $$('#chartTypeCountdown .ctt-countdown-fill')[0];
  if (!fill) return;
  fill.style.animation = 'none';
  void fill.offsetWidth;
  fill.style.animation = '';
}

// RFC-0002: STATE for water domain (5 contexts with banheiros extracted from areaComum)
const STATE_WATER = {
  domain: 'water',
  entrada: {
    context: 'entrada',
    devices: [],
    total: 0,
    perc: 100,
    source: 'widget-telemetry-entrada',
  },
  lojas: {
    context: 'lojas',
    devices: [],
    total: 0,
    perc: 0,
    source: 'widget-telemetry-lojas',
  },
  banheiros: {
    context: 'banheiros',
    devices: [],
    total: 0,
    perc: 0,
    source: 'widget-telemetry-area-comum (banheiros breakdown)', // Extracted from areaComum by label/identifier
  },
  areaComum: {
    context: 'areaComum',
    devices: [],
    total: 0,
    perc: 0,
    source: 'widget-telemetry-area-comum (outros)',
  },
  pontosNaoMapeados: {
    context: 'pontosNaoMapeados',
    devices: [],
    total: 0,
    perc: 0,
    isCalculated: true,
    hasInconsistency: false,
  },
  grandTotal: 0,
  periodKey: null,
  lastUpdate: null,
  includeBathrooms: false, // Setting from widget config
};

// Event handlers
let dateUpdateHandler = null;
let dataProvideHandler = null;
let waterProvideHandler = null; // RFC-0002: Handler for water events
let clearCacheHandler = null;
let lastProcessedPeriodKey = null;

// RFC-0105: Store received orchestrator items for device status aggregation
let RECEIVED_ORCHESTRATOR_ITEMS = [];

// ===================== CATEGORIES (RFC-0056) =====================

const CATEGORIES = {
  ENTRADA: 'entrada',
  CLIMATIZACAO: 'climatizacao',
  ELEVADORES: 'elevadores',
  ESCADAS_ROLANTES: 'escadas_rolantes',
  LOJAS: 'lojas',
  AREA_COMUM: 'area_comum', // â† Residual (calculado)
};

// ===================== DOM HELPERS =====================

// Preserve global jQuery and avoid shadowing `$`
const $J = window.jQuery || window.$;
// Root jQuery object for this widget container
const $root = () => $J(self.ctx.$container);
// Find elements within this widget container
const $$ = (selector) => $root().find(selector);

// Telemetria ainda chegando (boot, troca de data ou cards provisórios do MAIN_VIEW com _loading):
// spinner sobre o painel em vez de mostrar tudo zerado. Some no primeiro dado real.
function setDataLoading(on) {
  const root = self.ctx?.$container?.[0]?.querySelector('.telemetry-info-root');
  if (!root) return;
  if (!document.getElementById('ti-data-loading-style')) {
    const st = document.createElement('style');
    st.id = 'ti-data-loading-style';
    st.textContent = `
      .telemetry-info-root .ti-loading-overlay {
        position: absolute; inset: 0; z-index: 5;
        display: none; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
        background: rgba(255, 255, 255, 0.82); backdrop-filter: blur(1px);
        color: #6f6787; font-size: 13px; font-weight: 500;
      }
      .telemetry-info-root.ti-data-loading .ti-loading-overlay { display: flex; }
      .telemetry-info-root .ti-loading-spinner {
        width: 28px; height: 28px; border-radius: 50%;
        border: 3px solid rgba(102, 58, 181, 0.18); border-top-color: #663ab5;
        animation: ti-loading-spin 0.8s linear infinite;
      }
      @keyframes ti-loading-spin { to { transform: rotate(360deg); } }
    `;
    document.head.appendChild(st);
  }
  let overlay = root.querySelector('.ti-loading-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'ti-loading-overlay';
    overlay.setAttribute('aria-busy', 'true');
    overlay.innerHTML = '<div class="ti-loading-spinner" aria-hidden="true"></div><span>Carregando dados…</span>';
    if (window.getComputedStyle(root).position === 'static') root.style.position = 'relative';
    root.appendChild(overlay);
  }
  root.classList.toggle('ti-data-loading', !!on);
}

// ===================== CLASSIFICATION LOGIC (RFC-0056) =====================

/**
 * Normalize label (remove accents, lowercase, trim)
 */
function normalizeLabel(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * RFC-0056: Classify device into 6 categories
 * @param {string} labelOrName - Device label or name
 * @param {string} datasourceAlias - Optional: ThingsBoard datasource alias
 * @returns {'entrada'|'climatizacao'|'elevadores'|'escadas_rolantes'|'lojas'|'area_comum'}
 */
function classifyDevice(labelOrName = '', datasourceAlias = '') {
  const s = normalizeLabel(labelOrName);

  // ========== 1. ENTRADA ==========
  // RFC-0098: Entrada is now handled via events (entrada_total) from TELEMETRY widget
  // This classification is DEPRECATED - kept only for backwards compatibility
  // The TELEMETRY widget detects entrada via alias and emits entrada_total event
  if (/\brelogio\b/.test(s)) return CATEGORIES.ENTRADA;
  if (/subesta/.test(s)) return CATEGORIES.ENTRADA;
  if (/\bentrada\b/.test(s)) return CATEGORIES.ENTRADA;
  if (/medicao/.test(s)) return CATEGORIES.ENTRADA;
  if (/medidor principal/.test(s)) return CATEGORIES.ENTRADA;
  if (/geracao/.test(s)) return CATEGORIES.ENTRADA;

  // ========== 2. CLIMATIZAÃ‡ÃƒO ==========
  // RFC-0098: Climatização classification now handled by TELEMETRY via deviceType
  // This label-based classification is DEPRECATED
  if (/chiller/.test(s)) return CATEGORIES.CLIMATIZACAO;
  if (/\bbomba\b/.test(s)) return CATEGORIES.CLIMATIZACAO;
  if (/bomba primaria/.test(s)) return CATEGORIES.CLIMATIZACAO;
  if (/bomba secundaria/.test(s)) return CATEGORIES.CLIMATIZACAO;
  if (/ar condicionado/.test(s)) return CATEGORIES.CLIMATIZACAO;
  if (/climatizacao/.test(s)) return CATEGORIES.CLIMATIZACAO;
  if (/hvac/.test(s)) return CATEGORIES.CLIMATIZACAO;
  if (/casa de maquinas/.test(s)) return CATEGORIES.CLIMATIZACAO;

  // ========== 3. ELEVADORES ==========
  if (/elevador/.test(s)) return CATEGORIES.ELEVADORES;
  if (/lift/.test(s)) return CATEGORIES.ELEVADORES; // EN

  // ========== 4. ESCADAS ROLANTES ==========
  if (/escada rolante/.test(s)) return CATEGORIES.ESCADAS_ROLANTES;
  if (/esc\. rolante/.test(s)) return CATEGORIES.ESCADAS_ROLANTES;
  if (/esc rolante/.test(s)) return CATEGORIES.ESCADAS_ROLANTES;
  if (/escalator/.test(s)) return CATEGORIES.ESCADAS_ROLANTES; // EN

  // ========== 5. LOJAS ==========
  // Check datasource alias first (more reliable)
  if (datasourceAlias && /lojas/i.test(datasourceAlias)) {
    return CATEGORIES.LOJAS;
  }
  // Fallback to label matching (DEPRECATED - lojas_total event preferred)
  if (/\bloja\b/.test(s)) return CATEGORIES.LOJAS;
  if (/\bstore\b/.test(s)) return CATEGORIES.LOJAS; // EN
  if (/varejo/.test(s)) return CATEGORIES.LOJAS;

  // ========== 6. ÃREA COMUM (Residual) ==========
  // Nota: Ãrea Comum NÃƒO Ã© classificado aqui, Ã© CALCULADO como residual!
  // Apenas itens explicitamente rotulados como "Ã¡rea comum" vÃ£o aqui
  if (/area comum/.test(s)) return CATEGORIES.AREA_COMUM;
  if (/iluminacao/.test(s)) return CATEGORIES.AREA_COMUM;
  if (/corredor/.test(s)) return CATEGORIES.AREA_COMUM;
  if (/hall/.test(s)) return CATEGORIES.AREA_COMUM;
  if (/estacionamento/.test(s)) return CATEGORIES.AREA_COMUM;

  // ========== DEFAULT ==========
  // Items nÃ£o classificados vÃ£o para LOJAS (comportamento padrÃ£o)
  return CATEGORIES.LOJAS;
}

// ===================== DATA PROCESSING (RFC-0056) =====================

/**
 * RFC-0056: Aggregate telemetry data with residual calculation for Ãrea Comum
 *
 * Formula:
 *   Ãrea Comum = Entrada - (ClimatizaÃ§Ã£o + Elevadores + Esc.Rolantes + Lojas)
 */
function aggregateData(items) {
  LogHelper.log('RFC-0056: Aggregating data with 6 categories:', items.length, 'items');

  // ========== 1. CLASSIFY DEVICES ==========
  const entrada = items.filter((i) => {
    const cat = classifyDevice(i.label, i.datasourceAlias);
    return cat === CATEGORIES.ENTRADA;
  });

  const climatizacao = items.filter((i) => {
    const cat = classifyDevice(i.label, i.datasourceAlias);
    return cat === CATEGORIES.CLIMATIZACAO;
  });

  const elevadores = items.filter((i) => {
    const cat = classifyDevice(i.label, i.datasourceAlias);
    return cat === CATEGORIES.ELEVADORES;
  });

  const escadasRolantes = items.filter((i) => {
    const cat = classifyDevice(i.label, i.datasourceAlias);
    return cat === CATEGORIES.ESCADAS_ROLANTES;
  });

  const lojas = items.filter((i) => {
    const cat = classifyDevice(i.label, i.datasourceAlias);
    return cat === CATEGORIES.LOJAS;
  });

  const areaComumExplicit = items.filter((i) => {
    const cat = classifyDevice(i.label, i.datasourceAlias);
    return cat === CATEGORIES.AREA_COMUM;
  });

  LogHelper.log('RFC-0056: Classification breakdown:', {
    entrada: entrada.length,
    climatizacao: climatizacao.length,
    elevadores: elevadores.length,
    escadasRolantes: escadasRolantes.length,
    lojas: lojas.length,
    areaComumExplicit: areaComumExplicit.length,
  });

  // ========== 2. CALCULATE TOTALS ==========
  const entradaTotal = entrada.reduce((sum, i) => sum + (i.value || 0), 0);
  const climatizacaoTotal = climatizacao.reduce((sum, i) => sum + (i.value || 0), 0);
  const elevadoresTotal = elevadores.reduce((sum, i) => sum + (i.value || 0), 0);
  const escadasRolantesTotal = escadasRolantes.reduce((sum, i) => sum + (i.value || 0), 0);
  const lojasTotal = lojas.reduce((sum, i) => sum + (i.value || 0), 0);
  const areaComumExplicitTotal = areaComumExplicit.reduce((sum, i) => sum + (i.value || 0), 0);

  // ========== 3. RESIDUAL CALCULATION ==========
  // Ãrea Comum = Entrada - (Todos os outros consumidores)
  // Inclui tambÃ©m devices explicitamente rotulados como "Ãrea Comum"
  const areaComumResidual =
    entradaTotal - (climatizacaoTotal + elevadoresTotal + escadasRolantesTotal + lojasTotal);
  const areaComumTotal = Math.max(0, areaComumResidual + areaComumExplicitTotal); // â† Nunca negativo

  // Total de consumidores = Entrada (sempre 100%)
  const consumidoresTotal =
    climatizacaoTotal + elevadoresTotal + escadasRolantesTotal + lojasTotal + areaComumTotal;
  const grandTotal = entradaTotal; // Entrada = referÃªncia 100%

  LogHelper.log('RFC-0056: Totals calculated:', {
    entradaTotal: entradaTotal.toFixed(2),
    climatizacaoTotal: climatizacaoTotal.toFixed(2),
    elevadoresTotal: elevadoresTotal.toFixed(2),
    escadasRolantesTotal: escadasRolantesTotal.toFixed(2),
    lojasTotal: lojasTotal.toFixed(2),
    areaComumResidual: areaComumResidual.toFixed(2),
    areaComumExplicitTotal: areaComumExplicitTotal.toFixed(2),
    areaComumTotal: areaComumTotal.toFixed(2),
    consumidoresTotal: consumidoresTotal.toFixed(2),
  });

  // ========== 4. CALCULATE PERCENTAGES ==========
  // RFC-0098: If we have entrada data from event (handleEntradaTotal), use it instead of label-classified data
  // This prevents the old label-based classification from overwriting event-based data
  if (RECEIVED_DATA.entrada_total !== null) {
    // Keep existing STATE.entrada from handleEntradaTotal - don't overwrite!
    LogHelper.log(
      '[RFC-0098] Preserving entrada data from event (not overwriting with label-classified data)'
    );
  } else {
    // Fallback to label-classified data (DEPRECATED)
    STATE.entrada = {
      devices: entrada,
      total: entradaTotal,
      perc: 100, // Entrada sempre 100%
    };
  }

  // Use entrada total from event if available, otherwise use label-classified
  const effectiveEntradaTotal = RECEIVED_DATA.entrada_total?.total_kWh ?? STATE.entrada.total;
  const grandTotalEffective = effectiveEntradaTotal > 0 ? effectiveEntradaTotal : grandTotal;

  STATE.consumidores = {
    climatizacao: {
      devices: climatizacao,
      total: climatizacaoTotal,
      perc: grandTotalEffective > 0 ? (climatizacaoTotal / grandTotalEffective) * 100 : 0,
    },
    elevadores: {
      devices: elevadores,
      total: elevadoresTotal,
      perc: grandTotalEffective > 0 ? (elevadoresTotal / grandTotalEffective) * 100 : 0,
    },
    escadasRolantes: {
      devices: escadasRolantes,
      total: escadasRolantesTotal,
      perc: grandTotalEffective > 0 ? (escadasRolantesTotal / grandTotalEffective) * 100 : 0,
    },
    lojas: {
      devices: lojas,
      total: lojasTotal,
      perc: grandTotalEffective > 0 ? (lojasTotal / grandTotalEffective) * 100 : 0,
    },
    areaComum: {
      devices: areaComumExplicit, // â† Apenas devices explÃ­citos (residual nÃ£o tem devices)
      total: areaComumTotal,
      perc: grandTotalEffective > 0 ? (areaComumTotal / grandTotalEffective) * 100 : 0,
    },
    totalGeral: consumidoresTotal,
    percGeral: 100, // â† Total sempre 100% (= entrada)
  };

  STATE.grandTotal = grandTotalEffective;

  LogHelper.log('RFC-0056: Percentages calculated:', {
    climatizacao: STATE.consumidores.climatizacao.perc.toFixed(2).replace('.', ',') + '%',
    elevadores: STATE.consumidores.elevadores.perc.toFixed(2).replace('.', ',') + '%',
    escadasRolantes: STATE.consumidores.escadasRolantes.perc.toFixed(2).replace('.', ',') + '%',
    lojas: STATE.consumidores.lojas.perc.toFixed(2).replace('.', ',') + '%',
    areaComum: STATE.consumidores.areaComum.perc.toFixed(2).replace('.', ',') + '%',
  });

  // ========== 5. VALIDATE TOTALS ==========
  validateTotals();
}

/**
 * RFC-0056: Validate that sum of consumers equals entrada total
 * Logs warning if mismatch > 10 Wh (0.01 kWh)
 */
function validateTotals() {
  const sum =
    STATE.consumidores.climatizacao.total +
    STATE.consumidores.elevadores.total +
    STATE.consumidores.escadasRolantes.total +
    STATE.consumidores.lojas.total +
    STATE.consumidores.areaComum.total;

  const entrada = STATE.entrada.total;
  const diff = Math.abs(entrada - sum);
  const tolerance = 0.01; // 10 Wh

  if (diff > tolerance) {
    LogHelper.warn('[WARNING] RFC-0056: Total validation FAILED!');
    LogHelper.warn('  Entrada:  ', entrada.toFixed(2), 'kWh');
    LogHelper.warn('  Sum:      ', sum.toFixed(2), 'kWh');
    LogHelper.warn('  Diff:     ', diff.toFixed(2), 'kWh');
    LogHelper.warn('  Breakdown:', {
      climatizacao: STATE.consumidores.climatizacao.total.toFixed(2),
      elevadores: STATE.consumidores.elevadores.total.toFixed(2),
      escadasRolantes: STATE.consumidores.escadasRolantes.total.toFixed(2),
      lojas: STATE.consumidores.lojas.total.toFixed(2),
      areaComum: STATE.consumidores.areaComum.total.toFixed(2),
    });
  } else {
    LogHelper.log('âœ… RFC-0056: Totals validated successfully');
    LogHelper.log('  Entrada = Sum =', entrada.toFixed(2), 'kWh (Diff:', diff.toFixed(4), 'kWh)');
  }
}

// ===================== RENDERING (RFC-0056) =====================

/**
 * Format energy value (kWh)
 * RFC-0108: Updated to use MyIOUtils measurement settings
 */
function formatEnergy(value) {
  // RFC-0108: Get settings for proper fallback unit
  const settings = window.MyIOUtils?.measurementSettings?.energy || {
    unit: 'auto',
    decimalPlaces: 3,
    forceUnit: false,
  };
  const fallbackZero = settings.unit === 'mwh' ? '0,000 MWh' : '0,00 kWh';

  if (typeof value !== 'number' || isNaN(value)) return fallbackZero;

  // RFC-0108: Use MyIOUtils formatting if available (respects measurement settings)
  if (window.MyIOUtils?.formatEnergyWithSettings) {
    return window.MyIOUtils.formatEnergyWithSettings(value);
  }

  // Lib formatting via the MyIOUtils bridge (only MAIN touches the lib directly).
  const f = window.MyIOUtils?.formatEnergy;
  if (typeof f === 'function') {
    return f(value);
  }

  // Strict: no functional fallback — log and return the neutral zero/unit string.
  console.error('[TELEMETRY_INFO] formatEnergy unavailable via MyIOUtils');
  return fallbackZero;
}

// ===================== RFC-0241 Part B + ED-1389: modo "R$ em vez de kWh/m³" =====================
// Estado e valoração na MAIN (MyIOUtils.getItemMoney / formatMoneyTotal = fonte única, a mesma
// dos cards e do FOOTER). Aqui só a apresentação. ED-1389: em modo R$ NENHUM valor físico fica
// visível no widget (o kWh/m³ vai só para o title):
//   - grupo/device com custo estimado completo → R$;
//   - cobertura parcial / sem tarifa / sem categoria / sem devices → "-" (+ chip de cobertura);
//   - Entrada e residuais calculados (Área Comum de energia, Pontos Não Mapeados de água,
//     saldo do pai da Climatização) → sempre "-" (RFC-0241 Q8: não valorados);
//   - percentuais e fatias da pizza continuam pela participação física (fecham 100%).
// Modo físico: os formatadores de sempre, sem nenhuma diferença.

// ED-1389 (revisão): enquanto a valoração do período atual não está pronta (troca de
// período, revalorando tarifas) o widget fica no FÍSICO — como o card v5 sem `money` —
// em vez de "-" com motivo "sem tarifa" falso. `myio:money-valuation-ready` re-renderiza.
function _moneyMode(domain = getWidgetDomain()) {
  const U = window.MyIOUtils;
  return (
    (domain === 'energy' || domain === 'water') &&
    U?.getValueDisplayMode?.() === 'money' &&
    typeof U?.formatMoneyTotal === 'function' &&
    (typeof U.isMoneyReady !== 'function' || U.isMoneyReady(domain) === true)
  );
}

const MONEY_DASH = '-';
const MONEY_TITLE_ENTRADA = 'Entrada não é valorada em R$';
const MONEY_TITLE_TRANSFORMADORES = 'Transformadores não são valorados em R$';
const MONEY_TITLE_RESIDUAL = 'Valor calculado (residual): não é valorado em R$';
const MONEY_TITLE_UNAVAILABLE = 'Custo estimado indisponível (sem tarifa ou sem categoria tarifária)';
const MONEY_TITLE_INCOMPLETE = 'Cobertura incompleta: nem todos os dispositivos têm custo estimado completo';
const MONEY_TITLE_NO_DEVICES = 'Sem dispositivos para valorar';
const _moneyChipStyle =
  'display:inline-block;margin-left:6px;padding:1px 6px;border-radius:999px;font:600 10px Nunito,sans-serif;' +
  'background:#fef3c7;color:#92400e;white-space:nowrap;';

function _moneyEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function _physicalText(value, domain = getWidgetDomain()) {
  return domain === 'water' ? formatValue(value, 'water') : formatEnergy(value);
}

/**
 * Valor exibido: `html` (com chip), `compact` (sem chip — legendas), `text` (texto puro —
 * tooltip do Chart.js), `title` (motivo + físico; vazio no modo físico).
 */
function _physicalDisplay(value, domain = getWidgetDomain()) {
  const t = _physicalText(value, domain);
  return { html: t, compact: t, text: t, title: '' };
}

/** "-" com o motivo (e o físico) no title; `chip` opcional ao lado. */
function _moneyDash(reason, physicalText, chip) {
  const title = physicalText ? `${reason} — ${physicalText}` : reason;
  const dash = `<span class="ti-money-dash" title="${_moneyEsc(title)}">${MONEY_DASH}</span>`;
  return { html: dash + (chip || ''), compact: dash, text: MONEY_DASH, title };
}

function _moneyAmount(text, physicalText) {
  return { html: text, compact: text, text, title: `Custo estimado — ${physicalText}` };
}

/** Chip "Cobertura incompleta (n de m)"; sem contagem quando não se aplica (residual). */
function _moneyIncompleteChip(covered, total, title) {
  const count = total ? ` (${covered} de ${total})` : '';
  return (
    `<span class="myio-money-coverage" data-money-coverage="incomplete" ` +
    `title="${_moneyEsc(title || MONEY_TITLE_INCOMPLETE)}" style="${_moneyChipStyle}">Cobertura incompleta${count}</span>`
  );
}

/**
 * Total em R$ de um conjunto de devices (só modo R$). Devices `excludedFromTotal` (somam 0 no
 * kWh — exclude_groups_totals) ficam fora, como no físico. R$ só com TODOS completos.
 */
function _moneyGroup(devices, physicalText, domain = getWidgetDomain()) {
  const members = (devices || []).filter((d) => d && !d.excludedFromTotal);
  if (!members.length) return _moneyDash(MONEY_TITLE_NO_DEVICES, physicalText);
  const t = window.MyIOUtils.formatMoneyTotal(members, domain);
  if (t && t.complete && t.text) return _moneyAmount(t.text, physicalText);
  if (t && t.total) return _moneyDash(MONEY_TITLE_INCOMPLETE, physicalText, _moneyIncompleteChip(t.covered, t.total));
  return _moneyDash(MONEY_TITLE_UNAVAILABLE, physicalText);
}

/** Valor de UM device (só modo R$): R$ quando completo; senão "-" + chip do estado. */
function _moneyDevice(device, physicalText, domain = getWidgetDomain()) {
  const U = window.MyIOUtils;
  const money = U.getItemMoney?.(device, domain) || null;
  const brl = U.formatItemMoney?.(money);
  if (brl) return _moneyAmount(brl, physicalText);
  if (!money) return _moneyDash(MONEY_TITLE_UNAVAILABLE, physicalText);
  return _moneyDash(U.moneyCoverageTitle?.(money) || MONEY_TITLE_UNAVAILABLE, physicalText, U.buildMoneyChipHTML?.(money) || '');
}

/** Valor de um conjunto qualquer de devices (subcategorias, listas): físico ou R$/"-". */
function _displayDevices(devices, physicalValue, domain = getWidgetDomain()) {
  if (!_moneyMode(domain)) return _physicalDisplay(physicalValue, domain);
  return _moneyGroup(devices, _physicalText(physicalValue, domain), domain);
}

/** Valor de UM device: físico ou R$/"-". */
function _displayDevice(device, physicalValue, domain = getWidgetDomain()) {
  if (!_moneyMode(domain)) return _physicalDisplay(physicalValue, domain);
  return _moneyDevice(device, _physicalText(physicalValue, domain), domain);
}

/** Valor que nunca é valorado (Entrada, residuais, saldo do pai): físico ou "-". */
function _displayNotValued(physicalValue, reason, domain = getWidgetDomain()) {
  if (!_moneyMode(domain)) return _physicalDisplay(physicalValue, domain);
  return _moneyDash(reason, _physicalText(physicalValue, domain));
}

/**
 * Devices que compõem o valor de um grupo do widget. `null` = grupo nunca valorado
 * (Entrada, residuais, transformadores) → "-".
 */
function _moneyMembersOf(key, domain = getWidgetDomain()) {
  if (domain === 'water') {
    const ac = STATE_WATER.areaComum?.devices || [];
    const ba = STATE_WATER.banheiros?.devices || [];
    switch (key) {
      case 'lojas':
        return STATE_WATER.lojas?.devices || [];
      case 'banheiros':
        return ba;
      case 'areaComum': // card "Área Comum" = _waterAreaComumDisplay()
        return STATE_WATER.includeBathrooms ? ac : [...ac, ...ba];
      case 'areaComumGroup': // grupo inteiro (área comum + banheiros)
        return [...ac, ...ba];
      case 'areaComumOnly': // só a parte sem banheiros
        return ac;
      default:
        return null; // entrada, pontosNaoMapeados
    }
  }
  const c = STATE.consumidores || {};
  switch (key) {
    case 'climatizacao': {
      // RFC-0207 "parent": com pai declarado o total do card é o valor dele (contém os filhos)
      const parents = c.climatizacao?.parents || [];
      return parents.length ? parents : c.climatizacao?.devices || [];
    }
    case 'lojas':
    case 'elevadores':
    case 'escadasRolantes':
    case 'outros':
      return c[key]?.devices || [];
    default:
      return null; // entrada, areaComum (residual), transformadores
  }
}

/** Valor exibido de um grupo do widget (cards, legendas, pizza, tooltips). */
function _displayGroup(key, physicalValue, domain = getWidgetDomain()) {
  if (!_moneyMode(domain)) return _physicalDisplay(physicalValue, domain);
  const physicalText = _physicalText(physicalValue, domain);
  const members = _moneyMembersOf(key, domain);
  if (members === null) return _moneyDash(key === 'entrada' ? MONEY_TITLE_ENTRADA : MONEY_TITLE_RESIDUAL, physicalText);
  return _moneyGroup(members, physicalText, domain);
}

/**
 * Total Consumidores (energia) / Total (água). Com `useFilter`, mesma composição de
 * _applyGroupFilterEnergy/_applyGroupFilterWater: o residual só entra com todos os grupos
 * ativos — e, sendo > 0, o total vira "-" (residual não é valorado).
 */
function _displayConsumersTotal(physicalValue, domain = getWidgetDomain(), useFilter = true) {
  if (!_moneyMode(domain)) return _physicalDisplay(physicalValue, domain);
  const physicalText = _physicalText(physicalValue, domain);
  const filter = (useFilter && GROUP_FILTER[domain]) || {};
  const on = (k) => !useFilter || !!filter[k];
  const allActive = !useFilter || Object.values(filter).every(Boolean);
  let keys;
  let residual;
  let residualLabel;
  if (domain === 'water') {
    keys = ['lojas', ...(STATE_WATER.includeBathrooms ? ['banheiros'] : []), 'areaComum'].filter(on);
    residual = allActive ? STATE_WATER.pontosNaoMapeados?.total || 0 : 0;
    residualLabel = 'Pontos Não Mapeados';
  } else {
    keys = ['lojas', 'climatizacao', 'elevadores', 'escadasRolantes', 'outros'].filter(on);
    residual = allActive ? STATE.consumidores?.areaComum?.total || 0 : 0;
    residualLabel = 'Área Comum';
  }
  if (residual > 0) {
    const why = `Inclui ${residualLabel} (residual calculado), que não é valorado em R$`;
    return _moneyDash(why, physicalText, _moneyIncompleteChip(0, 0, why));
  }
  return _moneyGroup(
    keys.flatMap((k) => _moneyMembersOf(k, domain) || []),
    physicalText,
    domain
  );
}

/**
 * Valor de uma fatia/linha de legenda da pizza. Modo físico: o formatador de sempre (o mesmo
 * que cada pizza já usava). Modo R$: R$/"-" do grupo — o tamanho da fatia e o % seguem físicos.
 */
function _sliceDisplay(key, value, physicalFormat) {
  if (!_moneyMode()) {
    const t = physicalFormat(value);
    return { html: t, compact: t, text: t, title: '' };
  }
  return _displayGroup(key, value);
}

/** Total físico de consumidores ativos — gravado pelo filtro de grupo (title do total em R$). */
const _activeConsumersTotal = { energy: 0, water: 0 };

/** Aplica o modo R$ nos cards de KPI já renderizados (fim de renderStats/renderWaterStats e do filtro). */
const _MONEY_STAT_IDS =
  '#entradaTotal, #lojasTotal, #climatizacaoTotal, #elevadoresTotal, #escadasRolantesTotal, #outrosTotal, ' +
  '#banheirosTotal, #areaComumTotal, #consumidoresTotal, #waterTotalConsumidores';
let _moneyStatsTouched = false; // títulos postos pelo modo R$ → limpar ao voltar ao físico
function _applyMoneyToStats(domain) {
  if (_moneyStatsTouched) {
    $$(_MONEY_STAT_IDS).removeAttr('title');
    _moneyStatsTouched = false;
  }
  if (!_moneyMode(domain)) return;
  _moneyStatsTouched = true;
  const put = (sel, out) => $$(sel).html(out.html).attr('title', out.title);
  if (domain === 'water') {
    put('#entradaTotal', _displayGroup('entrada', STATE_WATER.entrada?.total || 0, domain));
    put('#lojasTotal', _displayGroup('lojas', STATE_WATER.lojas?.total || 0, domain));
    if (STATE_WATER.includeBathrooms) {
      put('#banheirosTotal', _displayGroup('banheiros', STATE_WATER.banheiros?.total || 0, domain));
    }
    put('#areaComumTotal', _displayGroup('areaComum', _waterAreaComumDisplay(), domain));
    // .total-card é reaproveitado como "Pontos Não Mapeados" no domínio água
    put('#consumidoresTotal', _displayGroup('pontosNaoMapeados', STATE_WATER.pontosNaoMapeados?.total || 0, domain));
    put('#waterTotalConsumidores', _displayConsumersTotal(_activeConsumersTotal.water, domain));
    return;
  }
  const c = STATE.consumidores || {};
  put('#entradaTotal', _displayGroup('entrada', STATE.entrada?.total || 0, domain));
  [
    ['#lojasTotal', 'lojas'],
    ['#climatizacaoTotal', 'climatizacao'],
    ['#elevadoresTotal', 'elevadores'],
    ['#escadasRolantesTotal', 'escadasRolantes'],
    ['#outrosTotal', 'outros'],
  ].forEach(([sel, key]) => put(sel, _displayGroup(key, c[key]?.total || 0, domain)));
  put('#areaComumTotal', _displayGroup('areaComum', c.areaComum?.total || 0, domain));
  put('#consumidoresTotal', _displayConsumersTotal(_activeConsumersTotal.energy, domain));
}

/**
 * Devices de uma linha do tooltip de resumo (ℹ️ do header). `null` = nunca valorado → "-".
 * Energia: "Área Comum" do resumo é o GRUPO inteiro (com climatização etc.), não o residual
 * do card — vale a lista de devices do grupo.
 */
function _summaryMoneyDevices(id, domain) {
  if (domain === 'water') {
    if (id === 'lojas' || id === 'banheiros') return _moneyMembersOf(id, 'water');
    if (id === 'areaComum') return _moneyMembersOf('areaComumOnly', 'water'); // = state.areaComum
    return null; // entrada, pontosNaoMapeados
  }
  const bc = STATE.tooltipData?.byCategory || {};
  switch (id) {
    case 'entrada':
    case 'transformadores':
      return null;
    case 'lojas':
    case 'climatizacao':
    case 'elevadores':
    case 'escadasRolantes':
    case 'outros':
      return _moneyMembersOf(id, 'energy');
    case 'areaComum':
      return bc.areaComum?.details?.devices || [];
    default: {
      // subcategorias (chillers, fancoils, …, iluminacao, geradores, …)
      const sub = bc.climatizacao?.subcategories?.[id] || bc.outros?.subcategories?.[id];
      return sub?.details?.devices || [];
    }
  }
}

/** ED-1389: resumo do ℹ️ em R$ — cada linha R$/"-"; o "Consumo Total" (= Entrada) vira "-". */
function _applyMoneyToSummary(summary, domain) {
  if (!summary || !_moneyMode(domain)) return summary;
  const walk = (cats) =>
    (cats || []).forEach((cat) => {
      if (!cat) return;
      const devices = _summaryMoneyDevices(cat.id, domain);
      cat.displayValue = devices === null ? MONEY_DASH : _moneyGroup(devices, '', domain).text;
      walk(cat.children);
    });
  walk(summary.byCategory);
  summary.totalDisplayValue = MONEY_DASH; // total do resumo = Entrada (não valorada)
  summary.valueLabel = 'Custo estimado';
  summary.totalLabel = 'Custo estimado total';
  return summary;
}

/**
 * RFC-0056: Render statistics for 6 categories
 */
function renderStats() {
  LogHelper.log('RFC-0056: Rendering stats for 6 categories...');

  // Hide water-only cards (banheiros + water-total are water domain specific)
  $$('.banheiros-card').hide();
  $$('.water-total-card').hide();
  LogHelper.log('[RFC-0056] Hiding banheiros-card and water-total-card (energy domain)');

  // ========== ENTRADA ==========
  $$('#entradaTotal').text(formatEnergy(STATE.entrada.total));

  // ========== CONSUMIDORES ==========

  // ClimatizaÃ§Ã£o
  $$('#climatizacaoTotal').text(formatEnergy(STATE.consumidores.climatizacao.total));
  $$('#climatizacaoPerc').text(`(${STATE.consumidores.climatizacao.perc.toFixed(2).replace('.', ',')}%)`);

  // Elevadores
  $$('#elevadoresTotal').text(formatEnergy(STATE.consumidores.elevadores.total));
  $$('#elevadoresPerc').text(`(${STATE.consumidores.elevadores.perc.toFixed(2).replace('.', ',')}%)`);

  // Escadas Rolantes
  $$('#escadasRolantesTotal').text(formatEnergy(STATE.consumidores.escadasRolantes.total));
  $$('#escadasRolantesPerc').text(`(${STATE.consumidores.escadasRolantes.perc.toFixed(2).replace('.', ',')}%)`);

  // Lojas
  $$('#lojasTotal').text(formatEnergy(STATE.consumidores.lojas.total));
  $$('#lojasPerc').text(`(${STATE.consumidores.lojas.perc.toFixed(2).replace('.', ',')}%)`);

  // Outros Equipamentos (RFC-0056: Defensiva para compatibilidade)
  if (STATE.consumidores.outros) {
    $$('#outrosTotal').text(formatEnergy(STATE.consumidores.outros.total));
    $$('#outrosPerc').text(`(${STATE.consumidores.outros.perc.toFixed(2).replace('.', ',')}%)`);
  } else {
    // RFC-0108: Use formatEnergy(0) to respect measurement settings
    $$('#outrosTotal').text(formatEnergy(0));
    $$('#outrosPerc').text('(0%)');
  }

  // ED-1388: Climatização / Elevadores / Esc. Rolantes só aparecem se existirem na
  // taxonomia GCDR do customer. Com um número ímpar de cards nessa faixa, "Outros"
  // ocupa a linha inteira (o grid tem 2 colunas — evita um buraco ao lado dele).
  let _visibleSubCards = 1; // Outros (fallback) sempre aparece
  [
    ['climatizacao', '.climatizacao-card'],
    ['elevadores', '.elevadores-card'],
    ['escadasRolantes', '.escadas-card'],
  ].forEach(([key, sel]) => {
    const visible = isEnergyCategoryVisible(key);
    $$(sel).toggle(visible);
    if (visible) _visibleSubCards++;
  });
  $$('.outros-card').toggleClass('info-card--span', _visibleSubCards % 2 === 1);

  // Ãrea Comum (residual)
  $$('#areaComumTotal').text(formatEnergy(STATE.consumidores.areaComum.total));
  $$('#areaComumPerc').text(`(${STATE.consumidores.areaComum.perc.toFixed(2).replace('.', ',')}%)`);

  // RFC-0056: Hide Área Comum card when water domain has bathrooms enabled
  // Consolidate área comum into "Pontos não mapeados" instead
  if (getWidgetDomain() === 'water' && STATE_WATER.includeBathrooms) {
    $$('.area-comum-card').hide();
  } else {
    $$('.area-comum-card').show();
  }

  // ========== TOTAL ==========
  $$('#consumidoresTotal').text(formatEnergy(STATE.consumidores.totalGeral));
  $$('#consumidoresPerc').text('(100%)');

  // ========== DEVICES LIST (opcional) ==========
  if (SHOW_DEVICES_LIST) {
    const $list = $$('#entradaDevices').empty();
    STATE.entrada.devices.forEach((device) => {
      $list.append(`<div class="device-item">${device.label || device.identifier || device.id}</div>`);
    });
  } else {
    $$('#entradaDevices').empty();
  }

  // RFC-0196: Restore group filter visual state after data refresh
  // (RFC-0241 Part B / ED-1389: o modo R$ dos cards roda no fim do applyGroupFilter)
  applyGroupFilter('energy');
  // RFC-0196: Check for calculation errors (negative residuals / Entrada < Total)
  checkCalculationErrors();

  LogHelper.log('RFC-0056: Stats rendered successfully');
}

/**
 * RFC-0056: Render pie chart with 6 slices (no Entrada)
 */
function renderPieChart() {
  LogHelper.log('RFC-0056: Rendering pie chart with 6 categories...');

  const canvas = document.getElementById('consumptionPieChart');
  if (!canvas) {
    LogHelper.warn('Canvas element not found');
    return;
  }

  // Destroy previous chart instance (robust: use Chart.getChart to find any existing chart)
  if (pieChartInstance) {
    pieChartInstance.destroy();
    pieChartInstance = null;
  }
  // Also check Chart.js registry directly (handles cases where reference was lost)
  if (typeof Chart !== 'undefined' && typeof Chart.getChart === 'function') {
    const existingChart = Chart.getChart(canvas);
    if (existingChart) {
      LogHelper.log('Destroying orphaned chart instance from canvas');
      existingChart.destroy();
    }
  }

  // Check if Chart.js is available
  if (typeof Chart === 'undefined') {
    LogHelper.error('Chart.js library not loaded!');
    $J(canvas).parent().html(`
      <div class="empty-state">
        <div class="empty-state-icon">ðŸ“Š</div>
        <div class="empty-state-text">Chart.js nÃ£o carregado</div>
        <div class="empty-state-hint">
          <small>Adicione Chart.js v4.4.0 nos External Resources</small>
        </div>
      </div>
    `);
    return;
  }

  const ctx = canvas.getContext('2d');

  // ========== CHART DATA (6 slices or 5 if hiding Área Comum) ==========
  // RFC-0056: Hide Área Comum when water domain has bathrooms enabled
  const hideAreaComum = getWidgetDomain() === 'water' && STATE_WATER.includeBathrooms;

  // ED-1388: fatias filtradas pela taxonomia do customer (categoria ausente ⇒ sem fatia)
  const slices = _energyChartSlices({ includeOutros: true, includeAreaComum: !hideAreaComum });

  const data = {
    labels: slices.map((s) => s.label),
    datasets: [
      {
        data: slices.map((s) => s.value),
        backgroundColor: slices.map((s) => s.color),
        borderColor: '#FFFFFF', // â† Light border
        borderWidth: 2,
        hoverBorderWidth: 3,
        hoverBorderColor: '#222222',
      },
    ],
  };

  // ========== CHART CONFIG ==========
  _syncChartTypeToggle();
  pieChartInstance = new Chart(ctx, _applyChartType({
    type: 'pie',
    data: data,
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false, // Use custom legend below
        },
        tooltip: {
          backgroundColor: '#FFFFFF',
          borderColor: '#E0E0E0',
          borderWidth: 1,
          titleColor: '#222222',
          bodyColor: '#666666',
          padding: 12,
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
          callbacks: {
            label: function (context) {
              const label = context.label || '';
              const value = _parsedValue(context);
              const total = context.dataset.data.reduce((a, b) => a + b, 0);
              const perc = total > 0 ? ((value / total) * 100).toFixed(2).replace('.', ',') : 0;
              // ED-1389: modo R$ → R$/"-" (o % segue a participação física)
              return `${label}: ${_sliceDisplay(slices[context.dataIndex]?.key, value, formatEnergy).text} (${perc}%)`;
            },
          },
        },
      },
      animation: {
        animateRotate: true,
        animateScale: true,
        duration: 800,
        easing: 'easeOutQuart',
      },
    },
  }));

  // Render custom legend
  renderChartLegend();

  LogHelper.log('RFC-0056: Pie chart rendered successfully');
}

/**
 * RFC-0056: Render custom chart legend with 5 or 6 categories (hide Área Comum when water + bathrooms)
 */
function renderChartLegend() {
  const $legend = $$('#chartLegend').empty();

  const hideAreaComum = getWidgetDomain() === 'water' && STATE_WATER.includeBathrooms;

  // ED-1388: itens filtrados pela taxonomia. Esta legenda não mostra "Outros" (como antes).
  const items = _energyChartSlices({ includeOutros: false, includeAreaComum: !hideAreaComum });

  // Legenda em 2 colunas: só nome + percentual; o consumo aparece no hover (title).
  items.forEach((item) => {
    const consumo = _sliceDisplay(item.key, item.value, formatEnergy).compact;
    const perc = `${item.perc.toFixed(2).replace('.', ',')}%`;
    const html = `
      <div class="legend-item" title="${item.label}: ${consumo} (${perc})">
        <div class="legend-color" style="background: ${item.color};"></div>
        <span class="legend-label">${item.label}</span>
        <span class="legend-value">${perc}</span>
      </div>
    `;
    $legend.append(html);
  });

  LogHelper.log('RFC-0056: Chart legend rendered with 5 items');
}

// ===================== MODAL FUNCTIONS =====================

let modalPieChartInstance = null;

/**
 * Open expanded modal view
 */
function openModal() {
  console.log('[TELEMETRY_INFO] ðŸš€ openModal() called');
  LogHelper.log('Opening expanded modal...');

  const $modal = $J('#modalExpanded');

  if (!$modal || $modal.length === 0) {
    console.error('[TELEMETRY_INFO] âŒ Modal element #modalExpanded NOT FOUND!');
    return;
  }

  console.log('[TELEMETRY_INFO] Modal found:', $modal.length, 'elements');
  console.log('[TELEMETRY_INFO] Modal current parent:', $modal.parent()[0]?.tagName || 'NONE');

  // CRITICAL: ALWAYS remove and re-add to body to ensure it's the LAST element (highest stacking)
  console.log("[TELEMETRY_INFO] ðŸ“¦ Re-appending modal to body to ensure it's last element");
  $modal.detach().appendTo(document.body);
  console.log('[TELEMETRY_INFO] âœ… Modal is now last element in body');

  // RFC-0056 FIX: ULTRA-FORCE modal visibility with MAXIMUM z-index
  console.log('[TELEMETRY_INFO] ðŸŽ¨ Setting modal visibility with MAX z-index...');

  const MAX_Z_INDEX = '2147483647'; // Maximum 32-bit signed integer

  $modal.css({
    display: 'flex',
    visibility: 'visible',
    opacity: '1',
    'pointer-events': 'all',
    'z-index': MAX_Z_INDEX,
    position: 'fixed',
    top: '0',
    left: '0',
    right: '0',
    bottom: '0',
    width: '100vw',
    height: '100vh',
    background: 'rgba(0, 0, 0, 0.75)',
  });

  // Force with !important for ABSOLUTE override
  $modal[0].style.setProperty('display', 'flex', 'important');
  $modal[0].style.setProperty('visibility', 'visible', 'important');
  $modal[0].style.setProperty('opacity', '1', 'important');
  $modal[0].style.setProperty('position', 'fixed', 'important');
  $modal[0].style.setProperty('z-index', MAX_Z_INDEX, 'important');
  $modal[0].style.setProperty('width', '100vw', 'important');
  $modal[0].style.setProperty('height', '100vh', 'important');
  $modal[0].style.setProperty('top', '0', 'important');
  $modal[0].style.setProperty('left', '0', 'important');

  console.log('[TELEMETRY_INFO] âœ… Modal visibility styles applied with z-index:', MAX_Z_INDEX);

  // Add a class to body to prevent scrolling
  $J('body').addClass('modal-open-telemetry-info');

  // Update modal data with current STATE
  updateModalData();

  // Render modal chart
  renderModalChart();

  // Prevent body scroll
  $J('body').css('overflow', 'hidden');

  LogHelper.log('Modal opened successfully');
}

// RFC-0056 FIX: Expose openModal globally for onclick handler
window.TELEMETRY_INFO_openModal = openModal;

/**
 * Close expanded modal view
 */
function closeModal() {
  console.log('[TELEMETRY_INFO] ðŸ”’ closeModal() called');
  LogHelper.log('Closing expanded modal...');

  const $modal = $J('#modalExpanded');
  $modal.css('display', 'none');

  // Destroy modal chart instance
  if (modalPieChartInstance) {
    modalPieChartInstance.destroy();
    modalPieChartInstance = null;
  }

  // Remove body class
  $J('body').removeClass('modal-open-telemetry-info');

  // Restore body scroll
  $J('body').css('overflow', '');

  console.log('[TELEMETRY_INFO] âœ… Modal closed successfully');
  LogHelper.log('Modal closed successfully');
}

/**
 * Update modal cards with current STATE values
 */
function updateModalData() {
  // REMOVED: Modal redesigned as chart-only (no cards to update)
  LogHelper.log('Modal data update skipped (chart-only mode)');
}

/**
 * Render modal pie chart
 */
function renderModalChart() {
  LogHelper.log('Rendering modal chart...');

  const ctx = document.getElementById('modalConsumptionPieChart');
  if (!ctx) {
    LogHelper.warn('Modal chart canvas not found');
    return;
  }

  // Destroy existing instance (robust: use Chart.getChart to find any existing chart)
  if (modalPieChartInstance) {
    modalPieChartInstance.destroy();
    modalPieChartInstance = null;
  }
  // Also check Chart.js registry directly (handles cases where reference was lost)
  if (typeof Chart !== 'undefined' && typeof Chart.getChart === 'function') {
    const existingChart = Chart.getChart(ctx);
    if (existingChart) {
      LogHelper.log('Destroying orphaned modal chart instance from canvas');
      existingChart.destroy();
    }
  }

  // RFC-0056: 5 or 6 categories for pie chart (hide Área Comum when water + bathrooms)
  const hideAreaComum = getWidgetDomain() === 'water' && STATE_WATER.includeBathrooms;

  // ED-1388: fatias filtradas pela taxonomia do customer
  const slices = _energyChartSlices({ includeOutros: true, includeAreaComum: !hideAreaComum });
  const data = slices.map((s) => s.value);
  const colors = slices.map((s) => s.color);
  const labels = slices.map((s) => s.label);

  modalPieChartInstance = new Chart(ctx, {
    type: 'pie',
    data: {
      labels: labels,
      datasets: [
        {
          data: data,
          backgroundColor: colors,
          borderColor: '#FFFFFF',
          borderWidth: 3,
          hoverOffset: 12,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      layout: {
        padding: 0,
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          titleColor: '#FFFFFF',
          bodyColor: '#FFFFFF',
          borderColor: '#00C896',
          borderWidth: 1,
          padding: 12,
          displayColors: true,
          callbacks: {
            label: function (context) {
              const label = context.label || '';
              const value = _parsedValue(context);
              const total = context.dataset.data.reduce((a, b) => a + b, 0);
              const perc = total > 0 ? ((value / total) * 100).toFixed(2).replace('.', ',') : 0;
              // ED-1389: modo R$ → R$/"-" (o % segue a participação física)
              return `${label}: ${_sliceDisplay(slices[context.dataIndex]?.key, value, formatEnergy).text} (${perc}%)`;
            },
          },
        },
      },
      animation: {
        animateRotate: true,
        animateScale: true,
        duration: 800,
        easing: 'easeOutQuart',
      },
    },
  });

  // Render modal legend
  renderModalChartLegend();

  LogHelper.log('Modal chart rendered successfully');
}

/**
 * Render modal chart legend (hide Área Comum when water + bathrooms)
 */
function renderModalChartLegend() {
  const $legend = $J('#modalChartLegend').empty();

  const hideAreaComum = getWidgetDomain() === 'water' && STATE_WATER.includeBathrooms;

  // ED-1388: itens filtrados pela taxonomia do customer
  const items = _energyChartSlices({ includeOutros: true, includeAreaComum: !hideAreaComum });

  items.forEach((item) => {
    const html = `<div class="legend-item"><div class="legend-color" style="background: ${
      item.color
    }"></div><span class="legend-label">${item.label}:</span><span class="legend-value">${
      _sliceDisplay(item.key, item.value, formatEnergy).compact
    }</span></div>`;
    $legend.append(html);
  });

  LogHelper.log('Modal chart legend rendered (6 categories)');
}

/**
 * Update entire display
 * RFC-0002: Supports both energy and water domains
 */
function updateDisplay() {
  LogHelper.log(`Updating display for domain: ${getWidgetDomain()}...`);

  try {
    // RFC-0002: Domain-specific rendering
    if (getWidgetDomain() === 'water') {
      renderWaterStats();
      renderWaterPieChart();
      LogHelper.log('[RFC-0002 Water] Display updated successfully');
    } else {
      // Default: energy domain
      renderStats();
      renderPieChart();
      LogHelper.log('Display updated successfully');
    }
  } catch (error) {
    LogHelper.error('Error updating display:', error);
  }
}

// ===================== ORCHESTRATOR INTEGRATION =====================

/**
 * Process orchestrator data
 */
function processOrchestratorData(items) {
  LogHelper.log('Processing orchestrator data:', items.length, 'items');

  // RFC-0105: Store items for device status aggregation (used by summary tooltip)
  RECEIVED_ORCHESTRATOR_ITEMS = items || [];

  if (!items || items.length === 0) {
    LogHelper.warn('No data to process');

    // Reset to empty state
    STATE.entrada.devices = [];
    STATE.entrada.total = 0;
    STATE.consumidores.climatizacao.devices = [];
    STATE.consumidores.climatizacao.total = 0;
    STATE.consumidores.elevadores.devices = [];
    STATE.consumidores.elevadores.total = 0;
    STATE.consumidores.escadasRolantes.devices = [];
    STATE.consumidores.escadasRolantes.total = 0;
    STATE.consumidores.lojas.devices = [];
    STATE.consumidores.lojas.total = 0;
    STATE.consumidores.outros.devices = [];
    STATE.consumidores.outros.total = 0;
    STATE.consumidores.areaComum.devices = [];
    STATE.consumidores.areaComum.total = 0;
    STATE.consumidores.totalGeral = 0;
    STATE.grandTotal = 0;

    updateDisplay();
    return;
  }

  // Aggregate and classify
  aggregateData(items);

  // Update display
  updateDisplay();
}

/**
 * RFC-0106: Process STATE directly from window.STATE.summary
 * Uses pre-computed data from MAIN_VIEW - NO re-filtering needed!
 *
 * @param {string} domain - Domain ('energy', 'water', etc.)
 * @param {Object} summary - Summary from window.STATE.getSummary(domain)
 */
function processStateFromSummary(domain, summary) {
  LogHelper.log('[RFC-0106] Processing STATE from pre-computed summary for domain:', domain);

  // RFC-0106: All data is pre-computed in summary - just read it!
  const grandTotal = summary.total || 0;

  if (domain === 'water') {
    // ============ WATER DOMAIN ============
    processStateFromSummaryWater(summary, grandTotal);
  } else {
    // ============ ENERGY DOMAIN (default) ============
    processStateFromSummaryEnergy(summary, grandTotal);
  }

  // Update display
  updateDisplay();
}

/**
 * RFC-0106: Process energy domain summary into STATE
 */
function processStateFromSummaryEnergy(summary, _grandTotal) {
  // Store items for device status aggregation (from pre-computed details)
  const entradaDevices = summary.entrada?.details?.devices || [];
  const lojasDevices = summary.lojas?.details?.devices || [];
  const climatizacaoDevices = summary.climatizacao?.details?.devices || [];
  const elevadoresDevices = summary.elevadores?.details?.devices || [];
  const escadasRolantesDevices = summary.escadasRolantes?.details?.devices || [];
  const outrosDevices = summary.outros?.details?.devices || [];

  RECEIVED_ORCHESTRATOR_ITEMS = [
    ...entradaDevices,
    ...lojasDevices,
    ...climatizacaoDevices,
    ...elevadoresDevices,
    ...escadasRolantesDevices,
    ...outrosDevices,
  ];

  // Update STATE.entrada - read from pre-computed
  STATE.entrada = {
    devices: entradaDevices,
    total: summary.entrada?.summary?.total || 0,
    perc: 100, // Entrada is always 100% reference
  };

  // Compute Área Comum as a RESIDUAL to avoid double-counting.
  // summary.areaComum.summary.total = direct sum of ALL area_comum alias devices
  // (which already includes climatizacao + elevadores + escadas + outros as sub-groups).
  // The correct formula is: AreaComum = max(0, Entrada − (Lojas + Climat + Elev + Esc + Outros))
  const _entradaTot = summary.entrada?.summary?.total || 0;
  const _lojasTot = summary.lojas?.summary?.total || 0;
  const _climatTot = summary.climatizacao?.summary?.total || 0;
  const _elevTot = summary.elevadores?.summary?.total || 0;
  const _escTot = summary.escadasRolantes?.summary?.total || 0;
  const _outrosTot = summary.outros?.summary?.total || 0;

  const _consumidoresNamed = _lojasTot + _climatTot + _elevTot + _escTot + _outrosTot;
  const _areaComumResidual = Math.max(0, _entradaTot - _consumidoresNamed);
  const _totalConsum = _consumidoresNamed + _areaComumResidual;
  const _pct = (v) => (_totalConsum > 0 ? (v / _totalConsum) * 100 : 0);

  // Update STATE.consumidores - ALL from pre-computed data!
  STATE.consumidores = {
    climatizacao: {
      devices: climatizacaoDevices,
      total: _climatTot,
      perc: _pct(_climatTot),
      // Subcategories available for detailed tooltips
      subcategories: summary.climatizacao?.subcategories || null,
      // RFC-0207 "parent": device(s) que headam a composição. Quando presente e
      // não-vazio, o tooltip renderiza o pai no topo e a composição aninhada
      // abaixo dele. Ausente/vazio ⇒ composição plana (comportamento de antes).
      parents: summary.climatizacao?.parents || [],
    },
    elevadores: {
      devices: elevadoresDevices,
      total: _elevTot,
      perc: _pct(_elevTot),
    },
    escadasRolantes: {
      devices: escadasRolantesDevices,
      total: _escTot,
      perc: _pct(_escTot),
    },
    lojas: {
      devices: lojasDevices,
      total: _lojasTot,
      perc: _pct(_lojasTot),
    },
    outros: {
      devices: outrosDevices,
      total: _outrosTot,
      perc: _pct(_outrosTot),
      // Subcategories available for detailed tooltips
      subcategories: summary.outros?.subcategories || null,
    },
    areaComum: {
      devices: [], // residual — no specific devices attributed to this portion
      total: _areaComumResidual,
      perc: _pct(_areaComumResidual),
    },
    totalGeral: _totalConsum,
    percGeral: 100,
  };

  // grandTotal for charts: use entrada as the 100% reference when available,
  // otherwise fall back to total consumers.
  STATE.grandTotal = _entradaTot > 0 ? _entradaTot : _totalConsum;

  // RFC-0106: Store pre-computed tooltip data for EnergySummaryTooltip
  STATE.tooltipData = {
    resumo: summary.resumo,
    deviceStatusAggregation: summary.deviceStatusAggregation,
    byCategory: {
      entrada: summary.entrada,
      lojas: summary.lojas,
      climatizacao: summary.climatizacao,
      elevadores: summary.elevadores,
      escadasRolantes: summary.escadasRolantes,
      outros: summary.outros,
      areaComum: summary.areaComum,
      // RFC-0234: top-level group, excluded from grandTotal in buildSummary.
      transformadores: summary.transformadores,
    },
    // RFC: Excluded devices from CAG subtotal (for tooltip notice)
    excludedFromCAG: summary.excludedFromCAG || [],
    // RFC-0234: devices excluded from the Entrada total (for tooltip notice)
    excludedFromEntrada: summary.excludedFromEntrada || [],
  };

  LogHelper.log('[RFC-0106] STATE updated from pre-computed energy summary:', {
    entrada: STATE.entrada.total,
    lojas: STATE.consumidores.lojas.total,
    climatizacao: STATE.consumidores.climatizacao.total,
    elevadores: STATE.consumidores.elevadores.total,
    escadasRolantes: STATE.consumidores.escadasRolantes.total,
    outros: STATE.consumidores.outros.total,
    areaComum: STATE.consumidores.areaComum.total,
    grandTotal: STATE.grandTotal,
    hasTooltipData: !!STATE.tooltipData,
    excludedFromCAGCount: (summary.excludedFromCAG || []).length,
    excludedFromEntradaCount: (summary.excludedFromEntrada || []).length,
  });
}

/**
 * RFC-0106: Process water domain summary into STATE and STATE_WATER
 * Water has different categories: entrada, lojas, banheiros, areaComum, pontosNaoMapeados
 * NOTE: Water rendering uses STATE_WATER, so we populate both STATE and STATE_WATER
 */
function processStateFromSummaryWater(summary, grandTotal) {
  // Store items for device status aggregation (from pre-computed details)
  const entradaDevices = summary.entrada?.details?.devices || [];
  const lojasDevices = summary.lojas?.details?.devices || [];
  let banheirosDevices = summary.banheiros?.details?.devices || [];
  let areaComumDevices = summary.areaComum?.details?.devices || [];

  // RFC-0106 FIX: Extract banheiros from areaComum when summary doesn't have them separated.
  // Bathroom meters have deviceProfile = HIDROMETRO_AREA_COMUM and identifier containing BANHEIRO.
  let banheirosExtracted = false;
  let banheirosTotal = summary.banheiros?.summary?.total || 0;
  let areaComumTotal = summary.areaComum?.summary?.total || 0;

  if (banheirosDevices.length === 0 && areaComumDevices.length > 0) {
    const extractedBanheiros = [];
    const remainingAreaComum = [];

    areaComumDevices.forEach((device) => {
      // A bathroom meter = deviceProfile HIDROMETRO_AREA_COMUM + identifier contains BANHEIRO
      // (both are SERVER_SCOPE attributes on the TB device).
      const dp = String(device.deviceProfile || '').toUpperCase();
      const idf = String(device.identifier || device.id || '').toUpperCase();
      const isBanheiro = dp === 'HIDROMETRO_AREA_COMUM' && idf.includes('BANHEIRO');

      if (isBanheiro) {
        extractedBanheiros.push(device);
      } else {
        remainingAreaComum.push(device);
      }
    });

    if (extractedBanheiros.length > 0) {
      banheirosDevices = extractedBanheiros;
      areaComumDevices = remainingAreaComum;
      banheirosExtracted = true;

      // Recalculate totals from extracted devices
      banheirosTotal = extractedBanheiros.reduce((sum, d) => sum + (d.value || 0), 0);
      areaComumTotal = remainingAreaComum.reduce((sum, d) => sum + (d.value || 0), 0);

      LogHelper.log(
        `[RFC-0106] Extracted ${extractedBanheiros.length} banheiros (${banheirosTotal.toFixed(2)} m³) from areaComum (${remainingAreaComum.length} remaining, ${areaComumTotal.toFixed(2)} m³)`
      );
    }
  }

  RECEIVED_ORCHESTRATOR_ITEMS = [
    ...entradaDevices,
    ...lojasDevices,
    ...banheirosDevices,
    ...areaComumDevices,
  ];

  // ============ UPDATE STATE_WATER (for existing water rendering functions) ============
  STATE_WATER.entrada.devices = entradaDevices;
  STATE_WATER.entrada.total = summary.entrada?.summary?.total || 0;
  STATE_WATER.entrada.perc = 100;

  STATE_WATER.lojas.devices = lojasDevices;
  STATE_WATER.lojas.total = summary.lojas?.summary?.total || 0;
  STATE_WATER.lojas.perc = summary.lojas?.summary?.perc || 0;

  STATE_WATER.banheiros.devices = banheirosDevices;
  STATE_WATER.banheiros.total = banheirosTotal;
  STATE_WATER.banheiros.perc = grandTotal > 0 ? (banheirosTotal / grandTotal) * 100 : 0;

  STATE_WATER.areaComum.devices = areaComumDevices;
  STATE_WATER.areaComum.total = areaComumTotal;
  STATE_WATER.areaComum.perc = grandTotal > 0 ? (areaComumTotal / grandTotal) * 100 : 0;

  STATE_WATER.pontosNaoMapeados.devices = [];
  STATE_WATER.pontosNaoMapeados.total = summary.pontosNaoMapeados?.summary?.total || 0;
  STATE_WATER.pontosNaoMapeados.perc = summary.pontosNaoMapeados?.summary?.perc || 0;
  STATE_WATER.pontosNaoMapeados.isCalculated = true;
  STATE_WATER.pontosNaoMapeados.hasInconsistency =
    summary.pontosNaoMapeados?.summary?.hasInconsistency || false;

  STATE_WATER.grandTotal = grandTotal;
  STATE_WATER.periodKey = summary.periodKey;
  STATE_WATER.lastUpdate = Date.now();

  // ============ UPDATE STATE (for consistency) ============
  STATE.entrada = {
    devices: entradaDevices,
    total: summary.entrada?.summary?.total || 0,
    perc: 100,
  };

  // RFC-0106 FIX: Use recalculated totals for banheiros and areaComum (after extraction)
  const lojasTotal = summary.lojas?.summary?.total || 0;
  STATE.consumidores = {
    lojas: {
      devices: lojasDevices,
      total: lojasTotal,
      perc: summary.lojas?.summary?.perc || 0,
    },
    banheiros: {
      devices: banheirosDevices,
      total: banheirosTotal, // Use recalculated value
      perc: grandTotal > 0 ? (banheirosTotal / grandTotal) * 100 : 0,
    },
    areaComum: {
      devices: areaComumDevices,
      total: areaComumTotal, // Use recalculated value
      perc: grandTotal > 0 ? (areaComumTotal / grandTotal) * 100 : 0,
    },
    pontosNaoMapeados: {
      devices: [],
      total: summary.pontosNaoMapeados?.summary?.total || 0,
      perc: summary.pontosNaoMapeados?.summary?.perc || 0,
      isCalculated: true,
      hasInconsistency: summary.pontosNaoMapeados?.summary?.hasInconsistency || false,
    },
    totalGeral: lojasTotal + banheirosTotal + areaComumTotal, // Use recalculated values
    percGeral: 100,
  };

  STATE.grandTotal = grandTotal;

  // RFC-0106: Store pre-computed tooltip data for WaterSummaryTooltip
  // If banheiros were extracted, create updated category objects with correct values
  const banheirosForTooltip = banheirosExtracted
    ? {
        summary: {
          total: banheirosTotal,
          perc: grandTotal > 0 ? (banheirosTotal / grandTotal) * 100 : 0,
          count: banheirosDevices.length,
        },
        details: { devices: banheirosDevices },
      }
    : summary.banheiros;

  const areaComumForTooltip = banheirosExtracted
    ? {
        summary: {
          total: areaComumTotal,
          perc: grandTotal > 0 ? (areaComumTotal / grandTotal) * 100 : 0,
          count: areaComumDevices.length,
        },
        details: { devices: areaComumDevices },
      }
    : summary.areaComum;

  STATE.tooltipData = {
    resumo: summary.resumo,
    deviceStatusAggregation: summary.deviceStatusAggregation,
    byCategory: {
      entrada: summary.entrada,
      lojas: summary.lojas,
      banheiros: banheirosForTooltip,
      areaComum: areaComumForTooltip,
      pontosNaoMapeados: summary.pontosNaoMapeados,
    },
  };

  LogHelper.log('[RFC-0106] STATE_WATER and STATE updated from pre-computed water summary:', {
    entrada: STATE_WATER.entrada.total,
    lojas: STATE_WATER.lojas.total,
    banheiros: STATE_WATER.banheiros.total,
    banheirosDeviceCount: banheirosDevices.length,
    areaComum: STATE_WATER.areaComum.total,
    areaComumDeviceCount: areaComumDevices.length,
    pontosNaoMapeados: STATE_WATER.pontosNaoMapeados.total,
    grandTotal: STATE_WATER.grandTotal,
    banheirosExtracted: banheirosExtracted,
    hasTooltipData: !!STATE.tooltipData,
  });
}

// ===================== RFC-0056 FIX v1.1: RECEPTOR =====================

let telemetryUpdateHandler = null;
let debounceTimer = null;
let fallbackTimer = null;

// RFC-0056 FIX v1.1: Dados recebidos dos widgets TELEMETRY
const RECEIVED_DATA = {
  entrada_total: null, // RFC-0098: Entrada (medidor principal)
  lojas_total: null,
  climatizacao: null,
  elevadores: null,
  escadas_rolantes: null,
  outros: null,
};

/**
 * Configura listener consolidado para myio:telemetry:update
 * RFC-0056 FIX v1.1: Evento Ãºnico com detail.type discriminador
 */
function setupTelemetryListener() {
  telemetryUpdateHandler = function (ev) {
    const { type, domain, periodKey, timestamp, source, data } = ev.detail || {};

    LogHelper.log(
      `[RFC-0056] Received telemetry update: type=${type}, source=${source}, periodKey=${periodKey}`
    );

    // Validar domÃ­nio
    if (domain !== getWidgetDomain()) {
      LogHelper.log(`[RFC-0056] Ignoring domain: ${domain} (expecting: ${getWidgetDomain()})`);
      return;
    }

    // Validar periodKey (previne cross-period mix-ups)
    const currentPeriodKey = buildCurrentPeriodKey();
    if (periodKey !== currentPeriodKey) {
      LogHelper.warn(`[RFC-0056] Period mismatch: received ${periodKey}, current ${currentPeriodKey}`);
      return;
    }

    // Dispatch por tipo
    switch (type) {
      case 'entrada_total':
        // RFC-0098: Handle entrada total
        handleEntradaTotal(data, timestamp, periodKey);
        break;
      case 'lojas_total':
        handleLojasTotal(data, timestamp, periodKey);
        break;
      case 'areacomum_breakdown':
        handleAreaComumBreakdown(data, timestamp, periodKey);
        break;
      case 'request_refresh':
        handleRequestRefresh(periodKey);
        break;
      default:
        LogHelper.warn(`[RFC-0056] Unknown event type: ${type}`);
    }
  };

  window.addEventListener('myio:telemetry:update', telemetryUpdateHandler);

  // Tentar carregar do cache
  tryLoadFromCache();

  // Fallback: se apÃ³s 3s nÃ£o temos dados completos, solicitar refresh
  startFallbackTimeout();
}

/**
 * RFC-0098: Handler: entrada_total
 * Receives entrada (main meter) data from TELEMETRY widget
 */
function handleEntradaTotal(data, timestamp, periodKey) {
  RECEIVED_DATA.entrada_total = { ...data, timestamp, periodKey };
  LogHelper.log(`[RFC-0098] ✅ Entrada total updated: ${data.total_MWh} MWh (${data.device_count} devices)`);

  // Update STATE.entrada directly
  STATE.entrada.total = data.total_kWh || 0;
  STATE.entrada.devices = []; // Devices list not sent, just totals
  STATE.entrada.perc = 100; // Entrada is always 100% reference

  // Agendar recalculo com debounce
  scheduleRecalculation();
}

/**
 * Handler: lojas_total
 */
function handleLojasTotal(data, timestamp, periodKey) {
  RECEIVED_DATA.lojas_total = { ...data, timestamp, periodKey };
  LogHelper.log(`[RFC-0056] ✅ Lojas total updated: ${data.total_MWh} MWh`);

  // Agendar recalculo com debounce
  scheduleRecalculation();
}

/**
 * Handler: areacomum_breakdown
 * RFC-0096: Enhanced with device counts and climatização subcategories
 */
function handleAreaComumBreakdown(data, timestamp, periodKey) {
  RECEIVED_DATA.climatizacao = {
    total: data.climatizacao_kWh,
    totalMWh: data.climatizacao_MWh,
    count: data.climatizacao_count || 0,
    subcategories: data.climatizacao_subcategories || null,
    timestamp,
    periodKey,
  };
  RECEIVED_DATA.elevadores = {
    total: data.elevadores_kWh,
    totalMWh: data.elevadores_MWh,
    count: data.elevadores_count || 0,
    timestamp,
    periodKey,
  };
  RECEIVED_DATA.escadas_rolantes = {
    total: data.escadas_rolantes_kWh,
    totalMWh: data.escadas_rolantes_MWh,
    count: data.escadas_rolantes_count || 0,
    timestamp,
    periodKey,
  };
  RECEIVED_DATA.outros = {
    total: data.outros_kWh,
    totalMWh: data.outros_MWh,
    count: data.outros_count || 0,
    // RFC-0097: Subcategorias de "outros" agrupadas por deviceType
    subcategories: data.outros_subcategories || null,
    timestamp,
    periodKey,
  };

  LogHelper.log(`[RFC-0056] ✅ AreaComum breakdown updated:`, {
    climatizacao: `${data.climatizacao_MWh} MWh (${data.climatizacao_count || 0} devices)`,
    elevadores: `${data.elevadores_MWh} MWh (${data.elevadores_count || 0} devices)`,
    escadas_rolantes: `${data.escadas_rolantes_MWh} MWh (${data.escadas_rolantes_count || 0} devices)`,
    outros: `${data.outros_MWh} MWh (${data.outros_count || 0} devices)`,
  });

  // Agendar recalculo com debounce
  scheduleRecalculation();
}

/**
 * Handler: request_refresh
 * Outro widget solicita re-emissÃ£o dos dados (fallback)
 */
function handleRequestRefresh(periodKey) {
  LogHelper.log(`[RFC-0056] Received request_refresh for period: ${periodKey}`);

  // Este widget Ã© receptor, nÃ£o emissor - ignora
  // (apenas TELEMETRY responde a request_refresh)
}

/**
 * Agenda recalculo com debounce de 300ms
 * RFC-0056 FIX v1.1: Reduz recalculos redundantes quando ambos eventos chegam juntos
 */
function scheduleRecalculation() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }

  debounceTimer = setTimeout(() => {
    debounceTimer = null;

    if (canRecalculate()) {
      recalculateWithReceivedData();
    } else {
      LogHelper.warn('[RFC-0056] Cannot recalculate yet - waiting for more data');
    }
  }, 300);
}

/**
 * Verifica se temos dados suficientes para recalcular
 * RFC-0098: Added entrada check
 */
function canRecalculate() {
  const hasEntrada = RECEIVED_DATA.entrada_total !== null || STATE.entrada.total > 0;
  const hasLojas = RECEIVED_DATA.lojas_total !== null;
  const hasAreaComum =
    RECEIVED_DATA.climatizacao !== null &&
    RECEIVED_DATA.elevadores !== null &&
    RECEIVED_DATA.escadas_rolantes !== null &&
    RECEIVED_DATA.outros !== null;

  return hasEntrada && hasLojas && hasAreaComum;
}

/**
 * Recalcula valores usando dados recebidos
 * RFC-0056 FIX v1.1: Substitui cÃ¡lculo local por valores recebidos
 */
function recalculateWithReceivedData() {
  LogHelper.log('[RFC-0056] ðŸ”„ Recalculating with received data...');

  // Cancelar fallback timer (dados completos recebidos)
  if (fallbackTimer) {
    clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }

  // Atualizar STATE.consumidores com dados recebidos (RFC-0056: Defensive)
  // Ensure objects exist before setting properties
  if (!STATE.consumidores.lojas) STATE.consumidores.lojas = { total: 0, perc: 0 };
  if (!STATE.consumidores.climatizacao) STATE.consumidores.climatizacao = { total: 0, perc: 0 };
  if (!STATE.consumidores.elevadores) STATE.consumidores.elevadores = { total: 0, perc: 0 };
  if (!STATE.consumidores.escadasRolantes) STATE.consumidores.escadasRolantes = { total: 0, perc: 0 };
  if (!STATE.consumidores.outros) STATE.consumidores.outros = { total: 0, perc: 0 };

  STATE.consumidores.lojas.total = RECEIVED_DATA.lojas_total?.total_kWh || 0;
  STATE.consumidores.climatizacao.total = RECEIVED_DATA.climatizacao?.total || 0;
  STATE.consumidores.elevadores.total = RECEIVED_DATA.elevadores?.total || 0;
  STATE.consumidores.escadasRolantes.total = RECEIVED_DATA.escadas_rolantes?.total || 0;
  STATE.consumidores.outros.total = RECEIVED_DATA.outros?.total || 0;

  // Recalcular Ãrea Comum como residual (RFC-0056: Defensive calculation)
  const somaConsumidores =
    (STATE.consumidores.lojas?.total || 0) +
    (STATE.consumidores.climatizacao?.total || 0) +
    (STATE.consumidores.elevadores?.total || 0) +
    (STATE.consumidores.escadasRolantes?.total || 0) +
    (STATE.consumidores.outros?.total || 0);

  if (!STATE.consumidores.areaComum) STATE.consumidores.areaComum = { total: 0, perc: 0 };
  STATE.consumidores.areaComum.total = Math.max(0, STATE.entrada.total - somaConsumidores);

  // RFC-0056: When water domain has bathrooms, consolidate área comum into "outros"
  if (
    getWidgetDomain() === 'water' &&
    STATE_WATER.includeBathrooms &&
    STATE.consumidores.areaComum.total > 0
  ) {
    LogHelper.log(
      `[RFC-0056] Consolidating área comum (${STATE.consumidores.areaComum.total.toFixed(2)}) into outros`
    );
    STATE.consumidores.outros.total += STATE.consumidores.areaComum.total;
    LogHelper.log(`[RFC-0056] New outros total: ${STATE.consumidores.outros.total.toFixed(2)}`);
    // Set areaComum to 0 since it's now consolidated into outros
    STATE.consumidores.areaComum.total = 0;
  }

  // Recalcular total geral (SEM incluir entrada)
  // Note: Must recalculate if we consolidated área comum into outros
  const finalSomaConsumidores =
    (STATE.consumidores.lojas?.total || 0) +
    (STATE.consumidores.climatizacao?.total || 0) +
    (STATE.consumidores.elevadores?.total || 0) +
    (STATE.consumidores.escadasRolantes?.total || 0) +
    (STATE.consumidores.outros?.total || 0);

  STATE.consumidores.totalGeral = finalSomaConsumidores + STATE.consumidores.areaComum.total;

  // Recalcular percentuais (RFC-0056: Baseados em Total Consumidores, nÃ£o em Entrada)
  const totalConsumidores = STATE.consumidores.totalGeral;
  STATE.consumidores.lojas.perc =
    totalConsumidores > 0 ? (STATE.consumidores.lojas.total / totalConsumidores) * 100 : 0;
  STATE.consumidores.climatizacao.perc =
    totalConsumidores > 0 ? (STATE.consumidores.climatizacao.total / totalConsumidores) * 100 : 0;
  STATE.consumidores.elevadores.perc =
    totalConsumidores > 0 ? (STATE.consumidores.elevadores.total / totalConsumidores) * 100 : 0;
  STATE.consumidores.escadasRolantes.perc =
    totalConsumidores > 0 ? (STATE.consumidores.escadasRolantes.total / totalConsumidores) * 100 : 0;
  STATE.consumidores.outros.perc =
    totalConsumidores > 0 ? (STATE.consumidores.outros.total / totalConsumidores) * 100 : 0;
  STATE.consumidores.areaComum.perc =
    totalConsumidores > 0 ? (STATE.consumidores.areaComum.total / totalConsumidores) * 100 : 0;
  STATE.consumidores.percGeral = 100; // Total Consumidores Ã© sempre 100% de si mesmo

  // ValidaÃ§Ã£o: Total consumidores vs Entrada
  const diff = Math.abs(STATE.entrada.total - STATE.consumidores.totalGeral);
  const tolerance = STATE.entrada.total * 0.02; // 2%

  if (diff > tolerance) {
    LogHelper.warn(
      `[RFC-0056] Validation warning: Entrada (${STATE.entrada.total.toFixed(
        2
      )} kWh) != Total Consumidores (${STATE.consumidores.totalGeral.toFixed(2)} kWh), diff: ${diff.toFixed(
        2
      )} kWh`
    );
    showValidationWarning(diff);
  } else {
    hideValidationWarning();
  }

  // Atualizar display
  updateDisplay();

  LogHelper.log('[RFC-0056] âœ… Recalculation complete');
}

// ===================== RFC-0002: WATER DOMAIN FUNCTIONS =====================

/**
 * RFC-0002: Process water telemetry data from TELEMETRY widgets
 * @param {Object} eventDetail - Event detail with context, total, devices, periodKey, banheirosBreakdown
 */
function processWaterTelemetryData(eventDetail) {
  const { context, total, devices, periodKey, banheirosBreakdown } = eventDetail;

  LogHelper.log(
    `[RFC-0002 Water] Received data: context=${context}, total=${total} m³, devices=${devices?.length || 0}`
  );

  // Validate period key
  if (periodKey && STATE_WATER.periodKey && periodKey !== STATE_WATER.periodKey) {
    LogHelper.warn(
      `[RFC-0002 Water] Period mismatch: received ${periodKey}, current ${STATE_WATER.periodKey}`
    );
    return;
  }

  // Set period key if first time
  if (!STATE_WATER.periodKey) {
    STATE_WATER.periodKey = periodKey;
  }

  // Update state based on context
  switch (context) {
    case 'entrada':
      STATE_WATER.entrada.total = total || 0;
      STATE_WATER.entrada.devices = devices || [];
      STATE_WATER.entrada.perc = 100; // Always 100% of itself
      break;

    case 'lojas':
      STATE_WATER.lojas.total = total || 0;
      STATE_WATER.lojas.devices = devices || [];
      break;

    case 'areaComum':
      // RFC-0002: Extract banheiros from areaComum breakdown (devices classified by label/identifier)
      if (banheirosBreakdown && STATE_WATER.includeBathrooms) {
        // Banheiros data from areaComum widget (devices with "banheiro" in label/identifier)
        STATE_WATER.banheiros.total = banheirosBreakdown.banheiros?.total || 0;
        STATE_WATER.banheiros.devices = banheirosBreakdown.banheiros?.devices || [];
        LogHelper.log(
          `[RFC-0002 Water] Banheiros extracted from areaComum: ${STATE_WATER.banheiros.total.toFixed(
            2
          )} m³ (${STATE_WATER.banheiros.devices.length} devices)`
        );

        // Área Comum = only outros (non-bathroom devices)
        STATE_WATER.areaComum.total = banheirosBreakdown.outros?.total || 0;
        STATE_WATER.areaComum.devices = banheirosBreakdown.outros?.devices || [];
        LogHelper.log(
          `[RFC-0002 Water] Área Comum (outros): ${STATE_WATER.areaComum.total.toFixed(2)} m³ (${
            STATE_WATER.areaComum.devices.length
          } devices)`
        );
      } else {
        // No breakdown or banheiros disabled - use full areaComum
        STATE_WATER.areaComum.total = total || 0;
        STATE_WATER.areaComum.devices = devices || [];
      }
      break;

    default:
      LogHelper.warn(`[RFC-0002 Water] Unknown context: ${context}`);
      return;
  }

  // Recalculate pontos não mapeados and percentages
  calculateWaterPontosNaoMapeados();
  calculateWaterPercentages();

  // Update last update timestamp
  STATE_WATER.lastUpdate = new Date().toISOString();

  // Update display
  updateDisplay();

  LogHelper.log(`[RFC-0002 Water] State updated:`, {
    entrada: STATE_WATER.entrada.total,
    lojas: STATE_WATER.lojas.total,
    banheiros: STATE_WATER.banheiros.total,
    areaComum: STATE_WATER.areaComum.total,
    pontosNaoMapeados: STATE_WATER.pontosNaoMapeados.total,
  });
}

/**
 * RFC-0002: Calculate "Pontos Não Mapeados" as residual
 * Formula: entrada - (lojas + banheiros + areaComum) when includeBathrooms is true
 * Formula: entrada - (lojas + areaComum) when includeBathrooms is false
 */
// Effective "Área Comum" value for the card/chart. When the Banheiros card is not
// broken out (includeBathrooms = false) the whole água-comum group is shown
// (área comum + banheiros); with bathrooms on, only the non-bathroom part.
function _waterAreaComumDisplay() {
  const ac = STATE_WATER.areaComum?.total || 0;
  const ba = STATE_WATER.banheiros?.total || 0;
  return STATE_WATER.includeBathrooms ? ac : ac + ba;
}

function calculateWaterPontosNaoMapeados() {
  const entrada = STATE_WATER.entrada.total;
  const lojas = STATE_WATER.lojas.total;
  // Banheiros is always part of the measured group (a real meter) — count it always,
  // regardless of whether it gets its own card.
  const banheiros = STATE_WATER.banheiros.total || 0;
  const areaComum = STATE_WATER.areaComum.total;

  // Measured points: Lojas + (Banheiros + Área Comum) = Lojas + grupo Área Comum inteiro
  const medidosTotal = lojas + banheiros + areaComum;

  // Residual (difference)
  const naoMapeados = entrada - medidosTotal;

  // Check for inconsistency (negative indicates measurement error)
  const hasInconsistency = naoMapeados < 0;

  STATE_WATER.pontosNaoMapeados.total = hasInconsistency ? 0 : naoMapeados;
  STATE_WATER.pontosNaoMapeados.hasInconsistency = hasInconsistency;

  // Update grand total (sum of all measured, excluding entrada)
  STATE_WATER.grandTotal = medidosTotal + (hasInconsistency ? 0 : naoMapeados);

  if (hasInconsistency) {
    LogHelper.warn(
      `[RFC-0002 Water] [WARNING] Inconsistency detected: entrada (${entrada} m³) < medidos (${medidosTotal} m³)`
    );
  }

  LogHelper.log(
    `[RFC-0002 Water] Calculated pontos não mapeados: ${STATE_WATER.pontosNaoMapeados.total.toFixed(2)} m³`
  );
}

/**
 * RFC-0002: Calculate percentages relative to entrada
 */
function calculateWaterPercentages() {
  const entrada = STATE_WATER.entrada.total;

  if (entrada === 0) {
    // No entrada, all percentages are 0
    STATE_WATER.lojas.perc = 0;
    STATE_WATER.banheiros.perc = 0;
    STATE_WATER.areaComum.perc = 0;
    STATE_WATER.pontosNaoMapeados.perc = 0;
    return;
  }

  // Percentage relative to entrada
  STATE_WATER.lojas.perc = (STATE_WATER.lojas.total / entrada) * 100;
  STATE_WATER.banheiros.perc = (STATE_WATER.banheiros.total / entrada) * 100;
  STATE_WATER.areaComum.perc = (STATE_WATER.areaComum.total / entrada) * 100;
  STATE_WATER.pontosNaoMapeados.perc = (STATE_WATER.pontosNaoMapeados.total / entrada) * 100;

  LogHelper.log(`[RFC-0002 Water] Percentages:`, {
    lojas: STATE_WATER.lojas.perc.toFixed(2).replace('.', ',') + '%',
    banheiros: STATE_WATER.banheiros.perc.toFixed(2).replace('.', ',') + '%',
    areaComum: STATE_WATER.areaComum.perc.toFixed(2).replace('.', ',') + '%',
    naoMapeados: STATE_WATER.pontosNaoMapeados.perc.toFixed(2).replace('.', ',') + '%',
  });
}

/**
 * RFC-0002: Render water stats (5 cards with banheiros)
 * Reuses existing HTML structure but hides energy-only cards
 * Order: Entrada - Lojas - Banheiros - Área Comum - Pontos Não Mapeados
 */
function renderWaterStats() {
  LogHelper.log('[RFC-0002 Water] Rendering stats...');

  // Hide energy-only cards
  $$('.climatizacao-card').hide();
  $$('.elevadores-card').hide();
  $$('.escadas-card').hide();
  $$('.outros-card').hide();

  // Show/hide banheiros card based on setting
  if (STATE_WATER.includeBathrooms) {
    $$('.banheiros-card').show();
  } else {
    $$('.banheiros-card').hide();
  }

  // Update Entrada card
  $$('#entradaTotal').text(formatValue(STATE_WATER.entrada.total, 'water'));

  // Update Lojas card
  $$('#lojasTotal').text(formatValue(STATE_WATER.lojas.total, 'water'));
  $$('#lojasPerc').text(`(${STATE_WATER.lojas.perc.toFixed(2).replace('.', ',')}%)`);

  // Update Banheiros card (only if enabled)
  if (STATE_WATER.includeBathrooms) {
    $$('#banheirosTotal').text(formatValue(STATE_WATER.banheiros.total, 'water'));
    $$('#banheirosPerc').text(`(${STATE_WATER.banheiros.perc.toFixed(2).replace('.', ',')}%)`);
  }

  // Reuse "área comum" card for water área comum.
  // The card-title is static "Pontos Não Mapeados" (its energy-domain role) — relabel it
  // to "Área Comum" here, otherwise it duplicates the .total-card label below in water.
  $$('.area-comum-card .card-title').text('Área Comum');
  $$('#areaComumTotal').text(formatValue(_waterAreaComumDisplay(), 'water'));
  $$('#areaComumPerc').text(`(${STATE_WATER.areaComum.perc.toFixed(2).replace('.', ',')}%)`);

  // RFC-0056: Hide Área Comum card when bathrooms are included
  // Consolidate área comum into "Pontos não mapeados" instead
  if (STATE_WATER.includeBathrooms) {
    $$('.area-comum-card').hide();
    LogHelper.log('[RFC-0056] Hiding Área Comum card (water domain with bathrooms)');
  } else {
    $$('.area-comum-card').show();
    LogHelper.log('[RFC-0056] Showing Área Comum card (water domain without bathrooms)');
  }

  // Reuse "total consumidores" card for "pontos não mapeados"
  const $totalCard = $$('.total-card .card-title');
  if ($totalCard.length > 0) {
    $totalCard.text('Pontos Não Mapeados');
  }
  // Surface the (i) info icon on this card — only meaningful in water (Pontos Não Mapeados)
  $$('.total-card .info-tooltip').show();
  $$('#consumidoresTotal').text(formatValue(STATE_WATER.pontosNaoMapeados.total, 'water'));
  $$('#consumidoresPerc').text(`(${STATE_WATER.pontosNaoMapeados.perc.toFixed(2).replace('.', ',')}%)`);

  // Show warning if inconsistency
  if (STATE_WATER.pontosNaoMapeados.hasInconsistency) {
    const $totalCardTitle = $$('.total-card .card-title');
    if ($totalCardTitle.length && !$totalCardTitle.find('.validation-warning').length) {
      $totalCardTitle.append(
        ' <span class="validation-warning" style="color: #FF6B6B; font-size: 0.9em;" title="Inconsistência: soma dos medidos > entrada">[WARNING]</span>'
      );
    }
  } else {
    $$('.total-card .validation-warning').remove();
  }

  // RFC-0196: Show water-total-card and update its value
  const waterLojas = STATE_WATER.lojas?.total || 0;
  const waterBanheiros = STATE_WATER.includeBathrooms ? STATE_WATER.banheiros?.total || 0 : 0;
  const waterAreaComum = STATE_WATER.areaComum?.total || 0;
  const waterPontos = STATE_WATER.pontosNaoMapeados?.total || 0;
  const waterTotal = waterLojas + waterBanheiros + waterAreaComum + waterPontos;
  $$('.water-total-card').show();
  $$('#waterTotalConsumidores').text(formatValue(waterTotal, 'water'));
  $$('#waterTotalConsumidoresPerc').text('(100%)');

  // RFC-0196: Restore group filter visual state after data refresh
  // (RFC-0241 Part B / ED-1389: o modo R$ dos cards roda no fim do applyGroupFilter)
  applyGroupFilter('water');
  // RFC-0196: Check for calculation errors (negative residuals / Entrada < Total)
  checkCalculationErrors();

  LogHelper.log('[RFC-0002 Water] Stats rendered');
}

/**
 * RFC-0002: Render water pie chart (5 contexts with banheiros)
 */
function renderWaterPieChart() {
  LogHelper.log('[RFC-0002 Water] Rendering pie chart...');

  // Get colors from settings or use defaults
  const colors = {
    lojas: self.ctx.settings?.waterChartColors?.lojas || '#FFC107',
    banheiros: self.ctx.settings?.waterChartColors?.banheiros || '#2196F3',
    areaComum: self.ctx.settings?.waterChartColors?.areaComum || '#4CAF50',
    pontosNaoMapeados: self.ctx.settings?.waterChartColors?.pontosNaoMapeados || '#9E9E9E',
  };

  // Build chart data based on includeBathrooms setting
  // `key` = grupo para o valor em R$ (ED-1389); fora do modo R$ não é usado
  const chartData = [
    { key: 'lojas', label: 'Lojas', color: colors.lojas, value: STATE_WATER.lojas.total, perc: STATE_WATER.lojas.perc },
  ];

  // Add banheiros if enabled
  if (STATE_WATER.includeBathrooms) {
    chartData.push({
      key: 'banheiros',
      label: 'Banheiros',
      color: colors.banheiros,
      value: STATE_WATER.banheiros.total,
      perc: STATE_WATER.banheiros.perc,
    });
  }

  // Add remaining contexts
  chartData.push(
    {
      key: 'areaComum',
      label: 'Área Comum',
      color: colors.areaComum,
      value: _waterAreaComumDisplay(),
      perc: STATE_WATER.areaComum.perc,
    },
    {
      key: 'pontosNaoMapeados',
      label: 'Pontos Não Mapeados',
      color: colors.pontosNaoMapeados,
      value: STATE_WATER.pontosNaoMapeados.total,
      perc: STATE_WATER.pontosNaoMapeados.perc,
    }
  );

  // Filter out zero values
  const validData = chartData.filter((item) => item.value > 0);

  if (validData.length === 0) {
    LogHelper.warn('[RFC-0002 Water] No data to render chart');
    return;
  }

  // Render main widget chart
  const chartCanvas = $$('#consumptionPieChart')[0];
  if (chartCanvas) {
    // Destroy existing instance (robust: use Chart.getChart to find any existing chart)
    if (pieChartInstance) {
      pieChartInstance.destroy();
      pieChartInstance = null;
    }
    // Also check Chart.js registry directly (handles cases where reference was lost)
    if (typeof Chart !== 'undefined' && typeof Chart.getChart === 'function') {
      const existingChart = Chart.getChart(chartCanvas);
      if (existingChart) {
        LogHelper.log('[RFC-0002 Water] Destroying orphaned chart instance from canvas');
        existingChart.destroy();
      }
    }

    _syncChartTypeToggle();
    pieChartInstance = new Chart(chartCanvas.getContext('2d'), _applyChartType({
      type: 'pie',
      data: {
        labels: validData.map((item) => item.label),
        datasets: [
          {
            data: validData.map((item) => item.value),
            backgroundColor: validData.map((item) => item.color),
            borderWidth: 2,
            borderColor: '#fff',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (context) {
                const label = context.label || '';
                // ED-1389: modo R$ → R$/"-" (o % segue a participação física)
                const value = _sliceDisplay(validData[context.dataIndex].key, _parsedValue(context), (v) =>
                  formatValue(v, 'water')
                ).text;
                const perc = validData[context.dataIndex].perc.toFixed(2).replace('.', ',');
                return `${label}: ${value} (${perc}%)`;
              },
            },
          },
        },
      },
    }));
  }

  // Render legend
  const $legend = $$('#chartLegend');
  if ($legend.length > 0) {
    $legend.empty();
    // Legenda em 2 colunas: só nome + percentual; o consumo aparece no hover (title).
    validData.forEach((item) => {
      const consumo = _sliceDisplay(item.key, item.value, (v) => formatValue(v, 'water')).compact;
      const perc = `${item.perc.toFixed(2).replace('.', ',')}%`;
      $legend.append(`
        <div class="legend-item" title="${item.label}: ${consumo} (${perc})">
          <span class="legend-color" style="background-color: ${item.color};"></span>
          <span class="legend-label">${item.label}</span>
          <span class="legend-value">${perc}</span>
        </div>
      `);
    });
  }

  LogHelper.log('[RFC-0002 Water] Pie chart rendered');
}

/**
 * Tenta carregar dados do cache sessionStorage
 * RFC-0056 FIX v1.1: Performance < 100ms reload
 */
function tryLoadFromCache() {
  try {
    const periodKey = buildCurrentPeriodKey();

    const cacheKeyLojas = `myio:telemetry:lojas_${periodKey}`;
    const cacheKeyAreaComum = `myio:telemetry:areacomum_${periodKey}`;

    const cachedLojas = sessionStorage.getItem(cacheKeyLojas);
    const cachedAreaComum = sessionStorage.getItem(cacheKeyAreaComum);

    if (cachedLojas) {
      const payload = JSON.parse(cachedLojas);
      handleLojasTotal(payload.data, payload.timestamp, payload.periodKey);
      LogHelper.log('[RFC-0056] ðŸ“¦ Loaded lojas from cache');
    }

    if (cachedAreaComum) {
      const payload = JSON.parse(cachedAreaComum);
      handleAreaComumBreakdown(payload.data, payload.timestamp, payload.periodKey);
      LogHelper.log('[RFC-0056] ðŸ“¦ Loaded areacomum from cache');
    }
  } catch (err) {
    LogHelper.warn('[RFC-0056] Cache load failed:', err);
  }
}

/**
 * Inicia timer de fallback (3s)
 * RFC-0056 FIX v1.1: Se apÃ³s 3s nÃ£o recebemos dados, emite request_refresh
 */
function startFallbackTimeout() {
  fallbackTimer = setTimeout(() => {
    if (!canRecalculate()) {
      LogHelper.warn('[RFC-0056] â±ï¸ Fallback timeout - requesting refresh');

      const periodKey = buildCurrentPeriodKey();
      const event = new CustomEvent('myio:telemetry:update', {
        detail: {
          type: 'request_refresh',
          domain: getWidgetDomain(),
          periodKey: periodKey,
          timestamp: Date.now(),
          source: 'TELEMETRY_INFO',
        },
        bubbles: true,
        cancelable: false,
      });

      window.dispatchEvent(event);
    }
  }, 3000);
}

/**
 * ConstrÃ³i periodKey atual baseado no timewindow do widget
 */
function buildCurrentPeriodKey() {
  const timewindow = self.ctx?.defaultSubscription?.subscriptionTimewindow;

  if (!timewindow || timewindow.realtimeWindowMs) {
    return 'realtime';
  }

  const startMs = timewindow.fixedWindow?.startTimeMs || Date.now() - 86400000;
  const endMs = timewindow.fixedWindow?.endTimeMs || Date.now();

  const startDate = new Date(startMs).toISOString().split('T')[0];
  const endDate = new Date(endMs).toISOString().split('T')[0];

  return `${startDate}_${endDate}`;
}

/**
 * Exibe marker de warning de validaÃ§Ã£o na UI
 * RFC-0056 FIX v1.1: Ajuda debugging sem console
 */
function showValidationWarning(diff) {
  // Adicionar warning icon no card Total Consumidores
  const $totalCard = $$('.total-card .card-title');
  if ($totalCard.length && !$totalCard.find('.validation-warning').length) {
    $totalCard.append(
      ' <span class="validation-warning" style="color: #FF6B6B; font-size: 0.9em;" title="DiferenÃ§a de ' +
        diff.toFixed(2) +
        ' kWh detectada">!</span>'
    );
  }
}

/**
 * Remove marker de warning
 */
function hideValidationWarning() {
  $$('.validation-warning').remove();
}

// ===================== INFO TOOLTIP (RFC-0105: Using Library Component) =====================

// ===== Ícones (i): abrem só no CLIQUE (não mais no hover) =====
// Clique abre; clique de novo no mesmo ícone fecha; clique fora do ícone e do tooltip fecha.
const CLICK_TOOLTIP_ROOTS =
  '.myio-info-tooltip, .energy-summary-tooltip, .water-summary-tooltip, .myio-temp-sensor-tooltip';
let _clickTooltipState = null; // { el, close, onDoc }

function _isClickTooltipVisible() {
  try {
    return Array.from(document.querySelectorAll(CLICK_TOOLTIP_ROOTS)).some((n) => {
      if (/pinned/i.test(n.className || '')) return false; // cópia fixada pelo usuário não conta
      const r = n.getBoundingClientRect();
      const cs = window.getComputedStyle(n);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0;
    });
  } catch (_e) {
    return false;
  }
}

function _closeClickTooltip() {
  const s = _clickTooltipState;
  if (!s) return;
  _clickTooltipState = null;
  document.removeEventListener('mousedown', s.onDoc, true);
  try {
    s.close();
  } catch (_e) {
    /* tooltip já fechado */
  }
}

function _toggleClickTooltip(el, open, close) {
  // Mesmo ícone e o tooltip ainda na tela → fecha. (Se o tooltip já se fechou sozinho, reabre.)
  if (_clickTooltipState && _clickTooltipState.el === el && _isClickTooltipVisible()) {
    _closeClickTooltip();
    return;
  }
  _closeClickTooltip();
  open();
  const onDoc = (e) => {
    const t = e.target;
    if (el.contains(t)) return;
    if (t && t.closest && t.closest(CLICK_TOOLTIP_ROOTS)) return;
    _closeClickTooltip();
  };
  _clickTooltipState = { el, close, onDoc };
  document.addEventListener('mousedown', onDoc, true);
}

// Liga um ícone (i) ao clique. Devolve a função de limpeza.
function _attachClickTooltip(el, open, close) {
  if (!el) return () => {};
  el.style.cursor = 'pointer';
  const onClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    _toggleClickTooltip(el, () => open(e), close);
  };
  el.addEventListener('click', onClick);
  return () => {
    el.removeEventListener('click', onClick);
    if (_clickTooltipState && _clickTooltipState.el === el) _closeClickTooltip();
  };
}

/**
 * Get InfoTooltip from library
 * @returns {object|null} InfoTooltip component or null if not available
 */
function getInfoTooltip() {
  const t = window.MyIOUtils?.InfoTooltip;
  if (!t) console.error('[TELEMETRY_INFO] InfoTooltip unavailable via MyIOUtils (MAIN/lib not ready?)');
  return t || null;
}

/**
 * Build Área Comum tooltip content HTML (Energy domain)
 * @returns {string} HTML content
 */
function buildAreaComumContentEnergy() {
  const entrada = STATE.entrada.total || 0;
  const lojas = STATE.consumidores.lojas?.total || 0;
  const climatizacao = STATE.consumidores.climatizacao?.total || 0;
  const elevadores = STATE.consumidores.elevadores?.total || 0;
  const escadasRolantes = STATE.consumidores.escadasRolantes?.total || 0;
  const outros = STATE.consumidores.outros?.total || 0;
  const areaComum = STATE.consumidores.areaComum?.total || 0;

  // ED-1388: só as categorias que existem na taxonomia do customer entram na subtração.
  const _row = (key, label, value) =>
    isEnergyCategoryVisible(key)
      ? `
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">➖ ${label}:</span>
        <span class="myio-info-tooltip__value">${_displayGroup(key, value, 'energy').html}</span>
      </div>`
      : '';
  const _formulaTerms = ['Lojas', ..._visibleMainCategoryLabels(), 'Outros'].join(' + ');

  return `
    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">
        <span>📊</span> Valores Atuais
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">📥 Entrada (Total):</span>
        <span class="myio-info-tooltip__value">${_displayGroup('entrada', entrada, 'energy').html}</span>
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">➖ Lojas:</span>
        <span class="myio-info-tooltip__value">${_displayGroup('lojas', lojas, 'energy').html}</span>
      </div>${_row('climatizacao', 'Climatização', climatizacao)}${_row(
        'elevadores',
        'Elevadores',
        elevadores
      )}${_row('escadasRolantes', 'Esc. Rolantes', escadasRolantes)}
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">➖ Outros:</span>
        <span class="myio-info-tooltip__value">${_displayGroup('outros', outros, 'energy').html}</span>
      </div>
      <div class="myio-info-tooltip__row" style="border-top: 1px solid #e2e8f0; padding-top: 8px; margin-top: 6px;">
        <span class="myio-info-tooltip__label"><strong>= Área Comum:</strong></span>
        <span class="myio-info-tooltip__value myio-info-tooltip__value--highlight">${
          _displayGroup('areaComum', areaComum, 'energy').html
        }</span>
      </div>
    </div>

    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">📐 Fórmula</div>
      <div style="font-size: 11px; color: #475569; line-height: 1.5;">
        Área Comum = Entrada − (${_formulaTerms})
      </div>
    </div>

    <div class="myio-info-tooltip__notice">
      <span class="myio-info-tooltip__notice-icon">💡</span>
      <div class="myio-info-tooltip__notice-text">
        <strong>Área Comum</strong> representa o consumo residual do shopping que não está associado a nenhuma categoria específica (iluminação geral, tomadas, etc).
      </div>
    </div>
  `;
}

/**
 * Build Área Comum tooltip content HTML (Water domain)
 * @returns {string} HTML content
 */
function buildAreaComumContentWater() {
  const banheiros = STATE_WATER.banheiros?.total || 0;
  const areaComumSemBanheiros = STATE_WATER.areaComum?.total || 0;
  const includeBathrooms = STATE_WATER.includeBathrooms;
  const grupoAreaComum = areaComumSemBanheiros + banheiros;
  const areaComumCard = _waterAreaComumDisplay();

  let rows = `
    <div class="myio-info-tooltip__row">
      <span class="myio-info-tooltip__label">📥 Grupo Área Comum:</span>
      <span class="myio-info-tooltip__value">${_displayGroup('areaComumGroup', grupoAreaComum, 'water').html}</span>
    </div>
  `;

  if (includeBathrooms) {
    rows += `
    <div class="myio-info-tooltip__row">
      <span class="myio-info-tooltip__label">➖ Banheiros:</span>
      <span class="myio-info-tooltip__value">${_displayGroup('banheiros', banheiros, 'water').html}</span>
    </div>
    `;
  }

  rows += `
    <div class="myio-info-tooltip__row" style="border-top: 1px solid #e2e8f0; padding-top: 8px; margin-top: 6px;">
      <span class="myio-info-tooltip__label"><strong>= Área Comum:</strong></span>
      <span class="myio-info-tooltip__value myio-info-tooltip__value--highlight">${_displayGroup('areaComum', areaComumCard, 'water').html}</span>
    </div>
  `;

  const formula = includeBathrooms
    ? 'Área Comum = Grupo Área Comum − Banheiros'
    : 'Área Comum = Grupo Área Comum (banheiros incluídos)';

  return `
    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">
        <span>📊</span> Valores Atuais
      </div>
      ${rows}
    </div>

    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">📐 Fórmula</div>
      <div style="font-size: 11px; color: #475569; line-height: 1.5;">
        ${formula}
      </div>
    </div>

    <div class="myio-info-tooltip__notice">
      <span class="myio-info-tooltip__notice-icon">💡</span>
      <div class="myio-info-tooltip__notice-text">
        <strong>Área Comum</strong> é o consumo dos hidrômetros do grupo área comum
        (chafariz, bebedouros, lago, jardins, etc.)${includeBathrooms ? ', excluindo os banheiros' : ' — banheiros incluídos'}.
      </div>
    </div>
  `;
}

/**
 * Build Área Comum tooltip content HTML (auto-detects domain)
 * @returns {string} HTML content
 */
function buildAreaComumContent() {
  const domain = getWidgetDomain();
  return domain === 'water' ? buildAreaComumContentWater() : buildAreaComumContentEnergy();
}

/**
 * Build Climatização tooltip content HTML
 * RFC-0106: Now using pre-computed subcategories from STATE.consumidores
 * @returns {string} HTML content
 */
function buildClimatizacaoContent() {
  const climatizacao = STATE.consumidores.climatizacao?.total || 0;
  const climatizacaoPerc = STATE.consumidores.climatizacao?.perc || 0;
  // RFC-0106: Get count from STATE or calculate from devices
  const climatizacaoCount = STATE.consumidores.climatizacao?.devices?.length || 0;
  // RFC-0106: Get subcategories from STATE.consumidores (pre-computed in MAIN_VIEW)
  const subcategoriesData = STATE.consumidores.climatizacao?.subcategories || null;

  // RFC-0207 saldo/percentual: o modo "parent" (Dispositivos Específicos) publica
  // `parents[]` com o total do medidor pai. Precisamos dele ANTES de montar as
  // subcategorias para: (a) escolher a base do percentual de cada linha; (b) no
  // final, decompor o saldo do pai não itemizado ("Pontos não mapeados"). Sem pai
  // ⇒ base = total do card (header) e nenhuma linha de saldo é adicionada.
  const climParents = STATE.consumidores.climatizacao?.parents || [];
  const _hasClimParents = Array.isArray(climParents) && climParents.length > 0;
  const _parentTotalSum = _hasClimParents
    ? climParents.reduce((sum, p) => sum + (Number(p?.total) || 0), 0)
    : 0;
  // Base do percentual de cada linha da composição. COM pai ⇒ total do pai (as
  // linhas + "não mapeados" somam 100%). SEM pai ⇒ total do card (composição plana).
  const _pctBase = _hasClimParents ? _parentTotalSum : climatizacao;
  // pt-BR, uma casa decimal, vírgula. Guard div-por-zero ⇒ '' (sem artefato/NaN).
  const _fmtPct = (num, base) => {
    if (!(base > 0) || !isFinite(num) || !isFinite(base)) return '';
    const pct = (num / base) * 100;
    if (!isFinite(pct)) return '';
    return pct.toFixed(1).replace('.', ',') + '%';
  };
  // Span STRIPPÁVEL (classe própria) ⇒ remover o percentual devolve o HTML byte a
  // byte anterior (estrutura/totais intactos).
  const _pctSpan = (num, base) => {
    const t = _fmtPct(num, base);
    return t ? ` <span class="myio-info-tooltip__pct">(${t})</span>` : '';
  };

  // Subcategory icons
  const subcatIcons = {
    chillers: '🧊',
    fancoils: '💨',
    bombasClimatizacao: '💧',
    cag: '🌡️',
    hvacOutros: '❄️',
  };

  // Build subcategories HTML dynamically
  let subcatHtml = '';
  // Soma dos filhos EFETIVAMENTE renderizados (base do saldo do pai).
  let _childrenShownSum = 0;
  if (subcategoriesData && typeof subcategoriesData === 'object') {
    const sortedKeys = Object.keys(subcategoriesData).sort((a, b) => {
      // RFC-0106: New structure has .summary.total
      const totalA = subcategoriesData[a]?.summary?.total || 0;
      const totalB = subcategoriesData[b]?.summary?.total || 0;
      return totalB - totalA;
    });

    sortedKeys.forEach((key) => {
      const data = subcategoriesData[key];
      // RFC-0106: Access .summary.count and .summary.total
      const count = data?.summary?.count || 0;
      const total = data?.summary?.total || 0;
      if (count > 0 || total > 0) {
        // RFC-0106: Label comes from .details.name
        const label = data?.details?.name || key.toUpperCase();
        const icon = subcatIcons[key] || '❄️';
        const expandHtml = buildDeviceExpandList('clim_' + key, data?.details?.devices || [], formatEnergy);
        _childrenShownSum += Number(total) || 0;
        subcatHtml += `
          <div class="myio-info-tooltip__category myio-info-tooltip__category--climatizacao">
            <span class="myio-info-tooltip__category-icon">${icon}</span>
            <div class="myio-info-tooltip__category-info">
              <div class="myio-info-tooltip__category-name">${label} ${expandHtml}</div>
              <div class="myio-info-tooltip__category-desc">${count} equipamento(s)</div>
            </div>
            <span class="myio-info-tooltip__category-value">${
              _displayDevices(data?.details?.devices || [], total, 'energy').html
            }${_pctSpan(total, _pctBase)}</span>
          </div>
        `;
      }
    });
  }

  if (!subcatHtml) {
    subcatHtml = `
      <div class="myio-info-tooltip__category myio-info-tooltip__category--climatizacao">
        <span class="myio-info-tooltip__category-icon">ℹ️</span>
        <div class="myio-info-tooltip__category-info">
          <div class="myio-info-tooltip__category-name">Sem dados</div>
          <div class="myio-info-tooltip__category-desc">Aguardando dados de subcategorias</div>
        </div>
      </div>
    `;
  }

  // RFC-0207 "parent": quando um device foi declarado PAI da composição, ele
  // aparece como uma linha no TOPO da Composição (com o valor dele = total do
  // card) e as subcategorias existentes ficam ANINHADAS (indentadas) abaixo. O
  // pai NÃO é somado por cima da composição — o total já é o valor dele. Campo
  // ausente/vazio ⇒ composição plana, exatamente como antes.
  const _escClim = (s) =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  // climParents / _hasClimParents / _parentTotalSum já foram computados no topo.
  let composicaoHtml = subcatHtml;
  if (_hasClimParents) {
    const parentLines = climParents
      .map(
        (p) => `
          <div class="myio-info-tooltip__category myio-info-tooltip__category--climatizacao myio-info-tooltip__category--parent">
            <span class="myio-info-tooltip__category-icon">🔌</span>
            <div class="myio-info-tooltip__category-info">
              <div class="myio-info-tooltip__category-name">Grupo ${_escClim(p.label)}</div>
              <div class="myio-info-tooltip__category-desc">Valor master — composição abaixo</div>
            </div>
            <span class="myio-info-tooltip__category-value">${_displayDevice(p, p.total || 0, 'energy').html}</span>
          </div>
        `
      )
      .join('');

    // RFC-0207 "Pontos não mapeados": parcela do medidor pai que NENHUM submedidor
    // filho itemiza (saldo = total do pai − Σ filhos exibidos). É uma decomposição
    // SÓ DE EXIBIÇÃO do valor do pai — não altera o total de Climatização (segue =
    // total do pai) nem o residual da Área Comum. Genérico: nada específico de CAG.
    const _saldoTol = 0.5; // ruído de arredondamento / float no unidade de trabalho
    const _saldo = _parentTotalSum - _childrenShownSum;
    let naoMapeadosHtml = '';
    if (_saldo > _saldoTol) {
      naoMapeadosHtml = `
          <div class="myio-info-tooltip__category myio-info-tooltip__category--climatizacao myio-info-tooltip__category--nao-mapeados">
            <span class="myio-info-tooltip__category-icon">❓</span>
            <div class="myio-info-tooltip__category-info">
              <div class="myio-info-tooltip__category-name">Pontos não mapeados</div>
              <div class="myio-info-tooltip__category-desc">Consumo do medidor pai não itemizado por submedidores</div>
            </div>
            <span class="myio-info-tooltip__category-value">${
              _displayNotValued(_saldo, MONEY_TITLE_RESIDUAL, 'energy').html
            }${_pctSpan(_saldo, _parentTotalSum)}</span>
          </div>
        `;
    } else if (_saldo < -_saldoTol) {
      // Saldo NEGATIVO = a composição excede o pai (não deveria ocorrer sob
      // contenção — problema de dado/config). Não renderiza linha enganosa; avisa
      // uma única vez. Resolve o warn de forma segura no sandbox de teste (sem
      // depender do LogHelper de escopo de módulo).
      const _warnFn =
        (typeof LogHelper !== 'undefined' && LogHelper && LogHelper.warn) ||
        window.MyIOUtils?.LogHelper?.warn ||
        (typeof console !== 'undefined' ? console.warn : function () {});
      if (!window.__myioClimSaldoNegWarned) {
        window.__myioClimSaldoNegWarned = true;
        _warnFn(
          '[RFC-0207] Climatização: composição (' +
            _childrenShownSum +
            ') excede o medidor pai (' +
            _parentTotalSum +
            ') — saldo negativo suprimido.'
        );
      }
    }

    composicaoHtml = `${parentLines}
      <div class="myio-info-tooltip__nested" style="margin-left:16px; padding-left:10px; border-left:2px solid rgba(0,200,150,0.28);">
        ${subcatHtml}${naoMapeadosHtml}
      </div>`;
  }

  return `
    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">
        <span>📊</span> Consumo Total
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Climatização:</span>
        <span class="myio-info-tooltip__value myio-info-tooltip__value--highlight">${
          _displayGroup('climatizacao', climatizacao, 'energy').html
        }</span>
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Equipamentos:</span>
        <span class="myio-info-tooltip__value">${climatizacaoCount}</span>
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Participação:</span>
        <span class="myio-info-tooltip__value">${climatizacaoPerc.toFixed(2).replace('.', ',')}%</span>
      </div>
    </div>

    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">
        <span>📋</span> Composição
      </div>
      ${composicaoHtml}
    </div>

    <div class="myio-info-tooltip__notice">
      <span class="myio-info-tooltip__notice-icon">💡</span>
      <div class="myio-info-tooltip__notice-text">
        ${
          _hasClimParents
            ? 'O valor de <strong>Climatização</strong> é o do <strong>medidor pai</strong> da composição; as subcategorias abaixo dele são o detalhamento (não somam por cima).'
            : 'O valor de <strong>Climatização</strong> é calculado pela soma do consumo de todos os equipamentos classificados nestas categorias.'
        }
      </div>
    </div>
    ${buildExcludedFromCAGNotice()}
  `;
}

/**
 * Build notice for devices excluded from CAG subtotal
 * @returns {string} HTML content or empty string
 */
function buildExcludedFromCAGNotice() {
  const excludedDevices = STATE.tooltipData?.excludedFromCAG || [];

  if (excludedDevices.length === 0) {
    return '';
  }

  const deviceListHtml = excludedDevices
    .map(
      (device) => `
      <div class="myio-info-tooltip__row" style="padding: 4px 0; border-bottom: 1px dashed rgba(146, 64, 14, 0.2);">
        <span class="myio-info-tooltip__label" style="max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${device.label}">${device.label}</span>
        <span class="myio-info-tooltip__value">${_displayDevice(device, device.value, 'energy').html}</span>
      </div>
    `
    )
    .join('');

  const totalExcluded = excludedDevices.reduce((sum, d) => sum + (d.value || 0), 0);

  return `
    <div class="myio-info-tooltip__notice" style="background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border-color: #f59e0b; margin-top: 12px;">
      <span class="myio-info-tooltip__notice-icon">⚠️</span>
      <div class="myio-info-tooltip__notice-text" style="color: #92400e;">
        <div style="font-weight: 600; margin-bottom: 8px;">
          Dispositivos excluídos do subtotal CAG (${excludedDevices.length})
        </div>
        <div style="font-size: 11px;">
          ${deviceListHtml}
          <div class="myio-info-tooltip__row" style="padding-top: 6px; margin-top: 4px; border-top: 1px solid rgba(146, 64, 14, 0.3); font-weight: 600;">
            <span class="myio-info-tooltip__label">Total excluído:</span>
            <span class="myio-info-tooltip__value">${_displayDevices(excludedDevices, totalExcluded, 'energy').html}</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * RFC-0234 v2: Transformadores is its own top-level classification group
 * (GCDR `energy-transformers`), deliberately excluded from Entrada's total
 * (buildSummary's grandTotal) to avoid double-counting. It already shows up
 * correctly in the "Resumo de Energia" modal (EnergySummaryTooltip, via
 * STATE.tooltipData.byCategory.transformadores) — this section surfaces the
 * same data inside the Entrada InfoTooltip itself, since a shopping operator
 * looking at "Entrada" naturally expects to see the transformers there too,
 * clearly marked as informational (not summed into Entrada's own total).
 * @returns {string} HTML content or empty string
 */
function buildTransformadoresInfoSection() {
  const cat = STATE.tooltipData?.byCategory?.transformadores;
  const devices = cat?.details?.devices || [];
  if (devices.length === 0) return '';

  const deviceListHtml = devices
    .map(
      (device) => `
      <div class="myio-info-tooltip__row" style="padding: 4px 0; border-bottom: 1px dashed rgba(100, 116, 139, 0.2);">
        <span class="myio-info-tooltip__label" style="max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${device.label}">${device.label}</span>
        <span class="myio-info-tooltip__value">${_displayNotValued(device.value, MONEY_TITLE_TRANSFORMADORES, 'energy').html}</span>
      </div>
    `
    )
    .join('');

  const total = cat?.summary?.total || 0;

  return `
    <div class="myio-info-tooltip__section" style="margin-top: 12px;">
      <div class="myio-info-tooltip__section-title"><span>🔌</span> Transformadores (${devices.length})</div>
      <div style="font-size: 11px;">
        ${deviceListHtml}
        <div class="myio-info-tooltip__row" style="padding-top: 6px; margin-top: 4px; border-top: 1px solid rgba(100, 116, 139, 0.25); font-weight: 600;">
          <span class="myio-info-tooltip__label">Total:</span>
          <span class="myio-info-tooltip__value">${_displayNotValued(total, MONEY_TITLE_TRANSFORMADORES, 'energy').html}</span>
        </div>
      </div>
    </div>
    <div class="myio-info-tooltip__notice">
      <span class="myio-info-tooltip__notice-icon">💡</span>
      <div class="myio-info-tooltip__notice-text">
        Transformadores é um grupo próprio — não soma ao <strong>Total</strong> de Entrada acima, para não contar a mesma energia duas vezes.
      </div>
    </div>
  `;
}

/**
 * RFC-0234: Build notice for devices excluded from the Entrada total
 * (typically step-down transformers whose reading is redundant with an
 * upstream substation meter, or with equipment already metered under Área
 * Comum) — same shape/pattern as buildExcludedFromCAGNotice(), reading a
 * different STATE.tooltipData key.
 * @returns {string} HTML content or empty string
 */
function buildExcludedFromEntradaNotice() {
  const excludedDevices = STATE.tooltipData?.excludedFromEntrada || [];

  if (excludedDevices.length === 0) {
    return '';
  }

  const deviceListHtml = excludedDevices
    .map(
      (device) => `
      <div class="myio-info-tooltip__row" style="padding: 4px 0; border-bottom: 1px dashed rgba(146, 64, 14, 0.2);">
        <span class="myio-info-tooltip__label" style="max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${device.label}">${device.label}</span>
        <span class="myio-info-tooltip__value">${_displayNotValued(device.value, MONEY_TITLE_ENTRADA, 'energy').html}</span>
      </div>
    `
    )
    .join('');

  const totalExcluded = excludedDevices.reduce((sum, d) => sum + (d.value || 0), 0);

  return `
    <div class="myio-info-tooltip__notice" style="background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border-color: #f59e0b; margin-top: 12px;">
      <span class="myio-info-tooltip__notice-icon">⚠️</span>
      <div class="myio-info-tooltip__notice-text" style="color: #92400e;">
        <div style="font-weight: 600; margin-bottom: 8px;">
          Dispositivos excluídos do total de Entrada (${excludedDevices.length})
        </div>
        <div style="font-size: 11px;">
          ${deviceListHtml}
          <div class="myio-info-tooltip__row" style="padding-top: 6px; margin-top: 4px; border-top: 1px solid rgba(146, 64, 14, 0.3); font-weight: 600;">
            <span class="myio-info-tooltip__label">Total excluído:</span>
            <span class="myio-info-tooltip__value">${_displayNotValued(totalExcluded, MONEY_TITLE_ENTRADA, 'energy').html}</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Build Outros Equipamentos tooltip content HTML
 * RFC-0106: Now using pre-computed subcategories from STATE.consumidores
 * @returns {string} HTML content
 */
function buildOutrosContent() {
  const outros = STATE.consumidores.outros?.total || 0;
  const outrosPerc = STATE.consumidores.outros?.perc || 0;
  // RFC-0106: Get count from STATE or calculate from devices
  const outrosCount = STATE.consumidores.outros?.devices?.length || 0;
  // RFC-0106: Get subcategories from STATE.consumidores (pre-computed in MAIN_VIEW)
  const subcategoriesData = STATE.consumidores.outros?.subcategories || null;
  // ED-1388: categorias principais que existem na taxonomia do customer (para o aviso)
  const _outrosMainCats = _visibleMainCategoryLabels({
    climatizacao: 'Climatização',
    elevadores: 'Elevadores',
    escadasRolantes: 'Escadas Rolantes',
  });

  // Subcategory icons
  const subcatIcons = {
    iluminacao: '💡',
    bombasIncendio: '🔥',
    geradores: '🔋',
    geral: '⚙️',
  };

  let subcatHtml = '';
  if (subcategoriesData && typeof subcategoriesData === 'object') {
    const sortedKeys = Object.keys(subcategoriesData).sort((a, b) => {
      // RFC-0106: New structure has .summary.total
      const totalA = subcategoriesData[a]?.summary?.total || 0;
      const totalB = subcategoriesData[b]?.summary?.total || 0;
      return totalB - totalA;
    });

    sortedKeys.forEach((key) => {
      const data = subcategoriesData[key];
      // RFC-0106: Access .summary.count and .summary.total
      const count = data?.summary?.count || 0;
      const total = data?.summary?.total || 0;
      if (count > 0 || total > 0) {
        // RFC-0106: Label comes from .details.name
        const label = data?.details?.name || key.toUpperCase();
        const icon = subcatIcons[key] || '🔌';
        const expandHtml = buildDeviceExpandList('outros_' + key, data?.details?.devices || [], formatEnergy);
        subcatHtml += `
          <div class="myio-info-tooltip__category myio-info-tooltip__category--outros">
            <span class="myio-info-tooltip__category-icon">${icon}</span>
            <div class="myio-info-tooltip__category-info">
              <div class="myio-info-tooltip__category-name">${label} ${expandHtml}</div>
              <div class="myio-info-tooltip__category-desc">${count} equipamento(s)</div>
            </div>
            <span class="myio-info-tooltip__category-value">${
              _displayDevices(data?.details?.devices || [], total, 'energy').html
            }</span>
          </div>
        `;
      }
    });
  }

  if (!subcatHtml) {
    subcatHtml = `
      <div class="myio-info-tooltip__category myio-info-tooltip__category--outros">
        <span class="myio-info-tooltip__category-icon">ℹ️</span>
        <div class="myio-info-tooltip__category-info">
          <div class="myio-info-tooltip__category-name">Sem dados</div>
          <div class="myio-info-tooltip__category-desc">Aguardando dados de subcategorias</div>
        </div>
      </div>
    `;
  }

  return `
    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">
        <span>📊</span> Consumo Total
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Outros:</span>
        <span class="myio-info-tooltip__value myio-info-tooltip__value--highlight">${
          _displayGroup('outros', outros, 'energy').html
        }</span>
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Equipamentos:</span>
        <span class="myio-info-tooltip__value">${outrosCount}</span>
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Participação:</span>
        <span class="myio-info-tooltip__value">${outrosPerc.toFixed(2).replace('.', ',')}%</span>
      </div>
    </div>

    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">
        <span>📋</span> Composição por Tipo
      </div>
      ${subcatHtml}
    </div>

    <div class="myio-info-tooltip__notice">
      <span class="myio-info-tooltip__notice-icon">💡</span>
      <div class="myio-info-tooltip__notice-text">
        O valor de <strong>Outros Equipamentos</strong> inclui todos os dispositivos que não se enquadram nas categorias principais${_outrosMainCats.length ? ` (${_outrosMainCats.join(', ')})` : ''}.
      </div>
    </div>
  `;
}

/**
 * RFC-0106: Build Banheiros tooltip content HTML (water domain)
 * @returns {string} HTML content
 */
function buildBanheirosContent() {
  const banheiros = STATE_WATER.banheiros?.total || 0;
  const banheirosPerc = STATE_WATER.banheiros?.perc || 0;
  const banheirosCount = STATE_WATER.banheiros?.devices?.length || 0;

  // Build device list if available
  let deviceListHtml = '';
  const devices = STATE_WATER.banheiros?.devices || [];
  if (devices.length > 0) {
    const sortedDevices = [...devices].sort((a, b) => (b.value || 0) - (a.value || 0));
    const topDevices = sortedDevices.slice(0, 5);

    topDevices.forEach((device) => {
      const value = device.value || 0;
      const label = device.label || device.name || 'Sem nome';
      deviceListHtml += `
        <div class="myio-info-tooltip__category myio-info-tooltip__category--water">
          <span class="myio-info-tooltip__category-icon">🚿</span>
          <div class="myio-info-tooltip__category-info">
            <div class="myio-info-tooltip__category-name">${label}</div>
          </div>
          <span class="myio-info-tooltip__category-value">${_displayDevice(device, value, 'water').html}</span>
        </div>
      `;
    });

    if (devices.length > 5) {
      deviceListHtml += `
        <div class="myio-info-tooltip__category myio-info-tooltip__category--more">
          <span class="myio-info-tooltip__category-icon">...</span>
          <div class="myio-info-tooltip__category-info">
            <div class="myio-info-tooltip__category-name">+${devices.length - 5} outros pontos</div>
          </div>
        </div>
      `;
    }
  }

  if (!deviceListHtml) {
    deviceListHtml = `
      <div class="myio-info-tooltip__category myio-info-tooltip__category--empty">
        <span class="myio-info-tooltip__category-icon">📭</span>
        <div class="myio-info-tooltip__category-info">
          <div class="myio-info-tooltip__category-name">Sem dados disponíveis</div>
        </div>
      </div>
    `;
  }

  return `
    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">
        <span>📊</span> Resumo
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Total:</span>
        <span class="myio-info-tooltip__value">${_displayGroup('banheiros', banheiros, 'water').html}</span>
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Percentual:</span>
        <span class="myio-info-tooltip__value">${banheirosPerc.toFixed(2).replace('.', ',')}% da entrada</span>
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Pontos de medição:</span>
        <span class="myio-info-tooltip__value">${banheirosCount}</span>
      </div>
    </div>

    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">
        <span>🚿</span> Detalhes por Ponto
      </div>
      ${deviceListHtml}
    </div>

    <div class="myio-info-tooltip__notice">
      <span class="myio-info-tooltip__notice-icon">💡</span>
      <div class="myio-info-tooltip__notice-text">
        <strong>Banheiros</strong> representa o consumo de água dos sanitários e lavatórios do shopping.
      </div>
    </div>
  `;
}

/**
 * RFC-0106: Build Pontos Não Mapeados tooltip content HTML (water domain)
 * @returns {string} HTML content
 */
function buildPontosNaoMapeadosContent() {
  const pontosNaoMapeados = STATE_WATER.pontosNaoMapeados?.total || 0;
  const pontosNaoMapeadosPerc = STATE_WATER.pontosNaoMapeados?.perc || 0;
  const hasInconsistency = STATE_WATER.pontosNaoMapeados?.hasInconsistency || false;

  const entrada = STATE_WATER.entrada?.total || 0;
  const lojas = STATE_WATER.lojas?.total || 0;
  const banheiros = STATE_WATER.includeBathrooms ? STATE_WATER.banheiros?.total || 0 : 0;
  const areaComum = STATE_WATER.areaComum?.total || 0;

  const formulaTerms = STATE_WATER.includeBathrooms ? 'Lojas + Banheiros + Área Comum' : 'Lojas + Área Comum';

  const warningHtml = hasInconsistency
    ? `
      <div class="myio-info-tooltip__warning">
        <span class="myio-info-tooltip__warning-icon">⚠️</span>
        <div class="myio-info-tooltip__warning-text">
          <strong>Inconsistência detectada:</strong> A soma dos consumidores excede a entrada em mais de 5%. Verifique os medidores.
        </div>
      </div>
    `
    : '';

  return `
    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">
        <span>📊</span> Valores Atuais
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">📥 Entrada (Total):</span>
        <span class="myio-info-tooltip__value">${_displayGroup('entrada', entrada, 'water').html}</span>
      </div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">➖ Lojas:</span>
        <span class="myio-info-tooltip__value">${_displayGroup('lojas', lojas, 'water').html}</span>
      </div>
      ${
        STATE_WATER.includeBathrooms
          ? `
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">➖ Banheiros:</span>
        <span class="myio-info-tooltip__value">${_displayGroup('banheiros', banheiros, 'water').html}</span>
      </div>
      `
          : ''
      }
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">➖ Área Comum:</span>
        <span class="myio-info-tooltip__value">${_displayGroup('areaComumOnly', areaComum, 'water').html}</span>
      </div>
      <div class="myio-info-tooltip__row" style="border-top: 1px solid #e2e8f0; padding-top: 8px; margin-top: 6px;">
        <span class="myio-info-tooltip__label"><strong>= Não Mapeados:</strong></span>
        <span class="myio-info-tooltip__value myio-info-tooltip__value--highlight">${_displayGroup('pontosNaoMapeados', pontosNaoMapeados, 'water').html} (${pontosNaoMapeadosPerc.toFixed(2).replace('.', ',')}%)</span>
      </div>
    </div>

    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">📐 Fórmula</div>
      <div style="font-size: 11px; color: #475569; line-height: 1.5;">
        Pontos Não Mapeados = Entrada − (${formulaTerms})
      </div>
    </div>

    ${warningHtml}

    <div class="myio-info-tooltip__notice">
      <span class="myio-info-tooltip__notice-icon">💡</span>
      <div class="myio-info-tooltip__notice-text">
        <strong>Pontos Não Mapeados</strong> representa a diferença entre a entrada total e os consumidores identificados. Pode incluir perdas, vazamentos ou pontos de consumo não monitorados.
      </div>
    </div>
  `;
}

/**
 * Show Área Comum tooltip using library InfoTooltip
 * @param {HTMLElement} triggerElement - Element that triggered the tooltip
 */
function showAreaComumTooltip(triggerElement) {
  const InfoTooltip = getInfoTooltip();
  if (!InfoTooltip) {
    LogHelper.warn('[Tooltip] InfoTooltip not available in library');
    return;
  }
  InfoTooltip.show(triggerElement, {
    icon: '🏢',
    title: 'Área Comum - Detalhes',
    content: buildAreaComumContent() + buildExportFooter(getWidgetDomain() === 'water' ? 'water' : 'energy', 'areaComum'),
  });
}

/**
 * Show Climatização tooltip using library InfoTooltip
 * @param {HTMLElement} triggerElement - Element that triggered the tooltip
 */
function showClimatizacaoTooltip(triggerElement) {
  const InfoTooltip = getInfoTooltip();
  if (!InfoTooltip) {
    LogHelper.warn('[Tooltip] InfoTooltip not available in library');
    return;
  }
  InfoTooltip.show(triggerElement, {
    icon: '❄️',
    title: 'Climatização - Detalhes',
    content: buildClimatizacaoContent() + buildExportFooter('energy', 'climatizacao'),
  });
}

/**
 * Show Outros Equipamentos tooltip using library InfoTooltip
 * @param {HTMLElement} triggerElement - Element that triggered the tooltip
 */
function showOutrosTooltip(triggerElement) {
  const InfoTooltip = getInfoTooltip();
  if (!InfoTooltip) {
    LogHelper.warn('[Tooltip] InfoTooltip not available in library');
    return;
  }
  InfoTooltip.show(triggerElement, {
    icon: '🔌',
    title: 'Outros Equipamentos - Detalhes',
    content: buildOutrosContent() + buildExportFooter('energy', 'outros'),
  });
}

/**
 * RFC-0106: Show Banheiros tooltip using library InfoTooltip (water domain)
 * @param {HTMLElement} triggerElement - Element that triggered the tooltip
 */
function showBanheirosTooltip(triggerElement) {
  const InfoTooltip = getInfoTooltip();
  if (!InfoTooltip) {
    LogHelper.warn('[Tooltip] InfoTooltip not available in library');
    return;
  }
  InfoTooltip.show(triggerElement, {
    icon: '🚿',
    title: 'Banheiros - Detalhes',
    content: buildBanheirosContent() + buildExportFooter('water', 'banheiros'),
  });
}

/**
 * RFC-0106: Show Pontos Não Mapeados tooltip using library InfoTooltip (water domain)
 * @param {HTMLElement} triggerElement - Element that triggered the tooltip
 */
function showPontosNaoMapeadosTooltip(triggerElement) {
  const InfoTooltip = getInfoTooltip();
  if (!InfoTooltip) {
    LogHelper.warn('[Tooltip] InfoTooltip not available in library');
    return;
  }
  InfoTooltip.show(triggerElement, {
    icon: '❓',
    title: 'Pontos Não Mapeados - Detalhes',
    content: buildPontosNaoMapeadosContent() + buildExportFooter('water', 'pontosNaoMapeados'),
  });
}

// ===================== EXPORT FOOTER (PDF / XLS / CSV) =====================
// Appended at the bottom of every (i) tooltip content. Each button carries the
// group + domain in data-* so the global delegated handler can resolve the
// right device list at click time.

function buildExportFooter(domain, group) {
  const d = String(domain || 'energy');
  const g = String(group || '');
  return `
    <div class="tinfo-export-footer" role="group" aria-label="Exportar relatório">
      <button type="button" class="tinfo-export-btn" data-format="csv" data-domain="${d}" data-group="${g}" title="Exportar CSV">
        <span class="tinfo-export-btn__icon">📄</span><span>CSV</span>
      </button>
      <button type="button" class="tinfo-export-btn" data-format="xls" data-domain="${d}" data-group="${g}" title="Exportar XLS">
        <span class="tinfo-export-btn__icon">📊</span><span>XLS</span>
      </button>
      <button type="button" class="tinfo-export-btn tinfo-export-btn--accent" data-format="pdf" data-domain="${d}" data-group="${g}" title="Exportar PDF">
        <span class="tinfo-export-btn__icon">📕</span><span>PDF</span>
      </button>
    </div>
  `;
}

// Returns the (sanitized) device list for a group in TelemetryDevice-ish
// shape, so it can be fed directly to the shared lib exporters.
function _getExportDevices(domain, group) {
  const cleanLabel = (raw) => {
    const s = String(raw || '').trim();
    const stripped = s.replace(/\s*\([^()]*\)\s*$/, '').trim();
    return stripped || s;
  };
  let raw = [];
  if (domain === 'water') {
    const ST = (typeof STATE_WATER !== 'undefined' && STATE_WATER) ? STATE_WATER : null;
    if (!ST) return [];
    if (group === 'entrada') raw = ST.entrada?.devices || [];
    else if (group === 'banheiros') raw = ST.banheiros?.devices || [];
    else if (group === 'areaComum') raw = ST.areaComum?.devices || [];
    else if (group === 'lojas') raw = ST.consumidores?.lojas?.devices || ST.lojas?.devices || [];
    else if (group === 'totalConsumidores') {
      const c = ST.consumidores || {};
      raw = [
        ...(c.lojas?.devices || ST.lojas?.devices || []),
        ...(c.banheiros?.devices || ST.banheiros?.devices || []),
        ...(c.areaComum?.devices || ST.areaComum?.devices || []),
      ];
    } else if (group === 'pontosNaoMapeados') {
      raw = []; // synthetic residual — no per-device list
    }
  } else {
    if (!STATE) return [];
    if (group === 'entrada') raw = STATE.entrada?.devices || [];
    else if (group === 'climatizacao') raw = STATE.consumidores?.climatizacao?.devices || [];
    else if (group === 'elevadores') raw = STATE.consumidores?.elevadores?.devices || [];
    else if (group === 'escadasRolantes') raw = STATE.consumidores?.escadasRolantes?.devices || [];
    else if (group === 'lojas') raw = STATE.consumidores?.lojas?.devices || [];
    else if (group === 'outros') raw = STATE.consumidores?.outros?.devices || [];
    else if (group === 'areaComum') raw = STATE.consumidores?.areaComum?.devices || [];
    else if (group === 'totalConsumidores') {
      const c = STATE.consumidores || {};
      raw = [
        ...(c.climatizacao?.devices || []),
        ...(c.elevadores?.devices || []),
        ...(c.escadasRolantes?.devices || []),
        ...(c.lojas?.devices || []),
        ...(c.outros?.devices || []),
        ...(c.areaComum?.devices || []),
      ];
    }
  }
  const total = raw.reduce((s, d) => s + (Number(d.value) || 0), 0);
  return [...raw]
    .sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))
    .map((d) => {
      const display = cleanLabel(d.label || d.name || d.identifier || d.id || '—');
      const val = Number(d.value) || 0;
      return {
        labelOrName: display,
        name: display,
        deviceIdentifier: d.identifier || d.id || '',
        val,
        perc: total > 0 ? (val / total) * 100 : 0,
      };
    });
}

function _exportGetUnit(domain) {
  return domain === 'water' ? 'm³' : 'kWh';
}

function _exportGetLabel(domain, group) {
  const titles = {
    entrada: 'Entrada',
    lojas: 'Lojas',
    climatizacao: 'Climatização',
    elevadores: 'Elevadores',
    escadasRolantes: 'Escadas Rolantes',
    outros: 'Outros Equipamentos',
    areaComum: domain === 'water' ? 'Área Comum (água)' : 'Pontos Não Mapeados',
    banheiros: 'Banheiros',
    totalConsumidores: 'Total Consumidores',
    pontosNaoMapeados: 'Pontos Não Mapeados',
  };
  return titles[group] || group;
}

function _exportGetPeriod() {
  // Best-effort: the orchestrator exposes the current period when available.
  const ts = window.MyIOOrchestratorData?.[getWidgetDomain() === 'water' ? 'water' : 'energy']?.periodKey;
  if (!ts) return null;
  // periodKey shape is "<customerId>:<startISO>:<endISO>" — extract the timestamps.
  const parts = String(ts).split(':');
  if (parts.length >= 3) {
    return { startISO: parts.slice(1, -1).join(':') || null, endISO: parts[parts.length - 1] || null };
  }
  return null;
}

function _exportRunCsv(domain, group) {
  const devices = _getExportDevices(domain, group);
  if (!devices.length) {
    LogHelper.warn('[Export] No devices for', domain, group);
    return;
  }
  const unit = _exportGetUnit(domain);
  const label = _exportGetLabel(domain, group);
  const rows = [
    ['#', 'Nome', 'Identificador', `Consumo (${unit})`, '%'],
    ...devices.map((d, i) => [
      String(i + 1),
      d.labelOrName,
      d.deviceIdentifier,
      Number(d.val).toLocaleString('pt-BR', { maximumFractionDigits: 3, useGrouping: false }),
      `${(d.perc || 0).toFixed(2).replace('.', ',')}%`,
    ]),
  ];
  const escCell = (s) => {
    const v = String(s ?? '');
    return /[",;\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  const csv = rows.map((r) => r.map(escCell).join(';')).join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${label.replace(/[^\w-]+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
}

function _exportRunLibrary(format, domain, group) {
  const fn = format === 'pdf' ? window.MyIOUtils?.exportGridPdf : window.MyIOUtils?.exportGridXls;
  if (typeof fn !== 'function') {
    console.error('[TELEMETRY_INFO][Export] exportGrid' + format.toUpperCase() + ' unavailable via MyIOUtils');
    return;
  }
  const devices = _getExportDevices(domain, group);
  if (!devices.length) {
    LogHelper.warn('[Export] No devices for', domain, group);
    return;
  }
  try {
    fn(devices, _exportGetLabel(domain, group), _exportGetUnit(domain), _exportGetPeriod(), null);
  } catch (err) {
    LogHelper.error('[Export] Library call failed:', err);
  }
}

// Global delegated handler — capture phase so the click runs before the
// InfoTooltip's auto-dismiss listeners get a chance to close the panel.
(function () {
  function _onExportClick(e) {
    const btn = e.target && e.target.closest ? e.target.closest('.tinfo-export-btn') : null;
    if (!btn) return;
    e.stopPropagation();
    e.preventDefault();
    const format = btn.getAttribute('data-format');
    const domain = btn.getAttribute('data-domain') || 'energy';
    const group = btn.getAttribute('data-group') || '';
    if (format === 'csv') {
      _exportRunCsv(domain, group);
    } else if (format === 'xls' || format === 'pdf') {
      _exportRunLibrary(format, domain, group);
    }
  }
  document.addEventListener('click', _onExportClick, true);
})();

// ===================== NEW (i) TOOLTIPS — Energy: Entrada / Lojas / Elevadores / Esc. Rolantes / Total Consumidores =====================
//
// All five share the same lightweight layout: KPI summary, expandable device
// list, then the export footer. They reuse buildDeviceExpandList (with the
// stripping + 23-char truncation already applied) and formatEnergy.

function _buildSimpleGroupContent(opts) {
  const { id, icon, total, perc, count, devices, formatFn, footerHtml, noticeText } = opts;
  const percRow = (perc === undefined || perc === null) ? '' : `
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Participação:</span>
        <span class="myio-info-tooltip__value">${Number(perc).toFixed(2).replace('.', ',')}%</span>
      </div>`;
  const expandHtml = devices && devices.length ? buildDeviceExpandList(id, devices, formatFn) : '';
  // RFC-0241 Part B / ED-1389: modo R$ → total em R$ ou "-" (+ chip), via `moneyDisplay`
  // (Entrada e totais com residual são sempre "-"). Modo físico: formatFn de sempre.
  const totalHtml = _moneyMode() && typeof opts.moneyDisplay === 'function' ? opts.moneyDisplay().html : formatFn(total);
  const devicesSection = expandHtml ? `
    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title">
        <span>${icon}</span> Dispositivos ${expandHtml.split('</button>')[0]}</button>
      </div>
      ${expandHtml.split('</button>')[1] || ''}
    </div>` : '';
  return `
    <div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title"><span>📊</span> Resumo</div>
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Total:</span>
        <span class="myio-info-tooltip__value">${totalHtml}</span>
      </div>
      ${percRow}
      <div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">Dispositivos:</span>
        <span class="myio-info-tooltip__value">${count}</span>
      </div>
    </div>
    ${devicesSection}
    ${noticeText ? `
    <div class="myio-info-tooltip__notice">
      <span class="myio-info-tooltip__notice-icon">💡</span>
      <div class="myio-info-tooltip__notice-text">${noticeText}</div>
    </div>` : ''}
    ${footerHtml}
  `;
}

function buildEntradaContent() {
  const devices = STATE?.entrada?.devices || [];
  return (
    _buildSimpleGroupContent({
      id: 'entrada',
      icon: '📥',
      total: STATE?.entrada?.total || 0,
      perc: null,
      count: devices.length,
      devices,
      formatFn: formatEnergy,
      footerHtml: buildExportFooter('energy', 'entrada'),
      moneyDisplay: () => _displayGroup('entrada', STATE?.entrada?.total || 0),
      noticeText: 'Soma de todos os medidores de <strong>Entrada</strong> do shopping (transformadores e relógios principais).',
    }) + buildTransformadoresInfoSection() + buildExcludedFromEntradaNotice()
  ); // RFC-0234
}

function buildLojasContent() {
  const devices = STATE?.consumidores?.lojas?.devices || [];
  return _buildSimpleGroupContent({
    id: 'lojas',
    icon: '🏪',
    total: STATE?.consumidores?.lojas?.total || 0,
    perc: STATE?.consumidores?.lojas?.perc || 0,
    count: devices.length,
    devices,
    formatFn: formatEnergy,
    footerHtml: buildExportFooter('energy', 'lojas'),
    moneyDisplay: () => _displayGroup('lojas', STATE?.consumidores?.lojas?.total || 0),
    noticeText: 'Consumo agregado das lojas medidas individualmente.',
  });
}

function buildElevadoresContent() {
  const devices = STATE?.consumidores?.elevadores?.devices || [];
  return _buildSimpleGroupContent({
    id: 'elevadores',
    icon: '🛗',
    total: STATE?.consumidores?.elevadores?.total || 0,
    perc: STATE?.consumidores?.elevadores?.perc || 0,
    count: devices.length,
    devices,
    formatFn: formatEnergy,
    footerHtml: buildExportFooter('energy', 'elevadores'),
    moneyDisplay: () => _displayGroup('elevadores', STATE?.consumidores?.elevadores?.total || 0),
    noticeText: 'Consumo dos elevadores do shopping.',
  });
}

function buildEscadasRolantesContent() {
  const devices = STATE?.consumidores?.escadasRolantes?.devices || [];
  return _buildSimpleGroupContent({
    id: 'escadas',
    icon: '🎢',
    total: STATE?.consumidores?.escadasRolantes?.total || 0,
    perc: STATE?.consumidores?.escadasRolantes?.perc || 0,
    count: devices.length,
    devices,
    formatFn: formatEnergy,
    footerHtml: buildExportFooter('energy', 'escadasRolantes'),
    moneyDisplay: () => _displayGroup('escadasRolantes', STATE?.consumidores?.escadasRolantes?.total || 0),
    noticeText: 'Consumo das escadas rolantes do shopping.',
  });
}

function buildTotalConsumidoresContent() {
  const c = STATE?.consumidores || {};
  const groups = ['climatizacao', 'elevadores', 'escadasRolantes', 'lojas', 'outros', 'areaComum'];
  const allDevices = groups.flatMap((g) => c[g]?.devices || []);
  const total = c.totalGeral || allDevices.reduce((s, d) => s + (Number(d.value) || 0), 0);
  return _buildSimpleGroupContent({
    id: 'totalConsumidores',
    icon: '📊',
    total,
    perc: 100,
    count: allDevices.length,
    devices: allDevices,
    formatFn: formatEnergy,
    footerHtml: buildExportFooter('energy', 'totalConsumidores'),
    // ED-1388: só as categorias que existem na taxonomia do customer
    noticeText: `Soma de todos os consumidores: ${['Lojas', ..._visibleMainCategoryLabels(), 'Outros', 'Área Comum'].join(' + ')}.`,
    // RFC-0241 Part B / ED-1389: todos os grupos (sem filtro); residual > 0 ⇒ "-"
    moneyDisplay: () => _displayConsumersTotal(total, getWidgetDomain(), false),
  });
}

function showEntradaTooltip(t) {
  const I = getInfoTooltip(); if (!I) return;
  I.show(t, { icon: '📥', title: 'Entrada - Detalhes', content: buildEntradaContent() });
}
function showLojasTooltip(t) {
  const I = getInfoTooltip(); if (!I) return;
  I.show(t, { icon: '🏪', title: 'Lojas - Detalhes', content: buildLojasContent() });
}
function showElevadoresTooltip(t) {
  const I = getInfoTooltip(); if (!I) return;
  I.show(t, { icon: '🛗', title: 'Elevadores - Detalhes', content: buildElevadoresContent() });
}
function showEscadasRolantesTooltip(t) {
  const I = getInfoTooltip(); if (!I) return;
  I.show(t, { icon: '🎢', title: 'Escadas Rolantes - Detalhes', content: buildEscadasRolantesContent() });
}
function showTotalConsumidoresTooltip(t) {
  const I = getInfoTooltip(); if (!I) return;
  I.show(t, { icon: '📊', title: 'Total Consumidores - Detalhes', content: buildTotalConsumidoresContent() });
}

// ===================== RFC-0196: GROUP FILTER + ERROR INDICATORS =====================

/**
 * RFC-0196: Build expandable device list HTML for use inside InfoTooltip content.
 * @param {string} id        - Unique ID suffix (no spaces)
 * @param {Array}  devices   - Array of {label, identifier, value} objects
 * @param {Function} formatFn - Value formatter (formatEnergy or formatValue)
 * @returns {string} HTML: a (+) toggle button + hidden device list div
 */
function buildDeviceExpandList(id, devices, formatFn) {
  if (!devices || devices.length === 0) return '';
  const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, '_');
  const sorted = [...devices].sort((a, b) => (b.value || 0) - (a.value || 0));
  // Strip a trailing parenthetical from the label (e.g. "Fancoil 25 (Fancoil)" → "Fancoil 25").
  const cleanLabel = (raw) => {
    const s = String(raw || '').trim();
    const stripped = s.replace(/\s*\([^()]*\)\s*$/, '').trim();
    return stripped || s;
  };
  const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  // Truncate long names — full name stays in the hover title.
  const MAX = 23;
  const truncate = (s) => (s.length > MAX ? s.slice(0, MAX) + '…' : s);
  const rows = sorted
    .map((d) => {
      const full = cleanLabel(d.label || d.identifier || d.name || '—');
      const display = truncate(full);
      // RFC-0241 Part B / ED-1389: modo R$ → R$ do device ou "-" + chip (físico só no title).
      // Devices da Entrada nunca são valorados → "-" com o motivo certo (não "sem tarifa").
      let val = '—';
      if (typeof d.value === 'number') {
        if (!_moneyMode()) val = formatFn(d.value);
        else if (id === 'entrada') val = _moneyDash(MONEY_TITLE_ENTRADA, formatFn(d.value)).html;
        else val = _moneyDevice(d, formatFn(d.value)).html;
      }
      return `<div class="rfc196-device-item">
      <span class="rfc196-device-item__name" title="${escAttr(full)}">${escAttr(display)}</span>
      <span class="rfc196-device-item__value">${val}</span>
    </div>`;
    })
    .join('');
  // No inline onclick — ThingsBoard CSP blocks inline event handlers.
  // The capture-phase document listener registered at the top of this file
  // handles all clicks on `.rfc196-expand-btn`.
  return (
    `<button type="button" class="rfc196-expand-btn" data-devtoggle="${safeId}" ` +
    `aria-expanded="false" title="Expandir lista">+</button>` +
    `<div id="rfc196-devlist-${safeId}" style="display:none" class="rfc196-device-list">${rows}</div>`
  );
}

/**
 * RFC-0196: Setup click handlers on filterable category cards.
 * Called once from onInit after DOM is ready.
 */
function setupGroupFilterCards() {
  const $container = $root();
  $container.on('click.rfc196filter', '.info-card[data-group]', function (e) {
    // Ignore clicks on the ℹ️ tooltip trigger
    if ($J(e.target).closest('.info-tooltip, .info-tooltip-trigger, .btn-info-summary').length) return;
    const group = $J(this).data('group');
    if (!group) return;
    const domain = getWidgetDomain() === 'water' ? 'water' : 'energy';
    if (!(group in GROUP_FILTER[domain])) return;
    GROUP_FILTER[domain][group] = !GROUP_FILTER[domain][group];
    applyGroupFilter(domain);
  });
  LogHelper.log('[RFC-0196] Group filter card click handlers registered');
}

/**
 * Resolve the device list for a given card group. Returns plain objects
 * like { id, label, name } ready to be fed to MyIOSelectionStore.
 *
 * @param {string} group - value of the data-group attribute on the card
 * @returns {Array<{id:string,label:string,name:string}>}
 */
function _getDevicesForGroup(group) {
  if (!group || !STATE) return [];
  // Entrada is the top-of-chain node with its own device list.
  if (group === 'entrada') return Array.isArray(STATE.entrada?.devices) ? STATE.entrada.devices : [];
  // All other consumer groups live under STATE.consumidores
  const groupData = STATE.consumidores?.[group];
  return Array.isArray(groupData?.devices) ? groupData.devices : [];
}

/**
 * Enables dragging an info-card onto the footer dock to bulk-add every
 * device belonging to that group. The drop is handled by the FOOTER
 * widget, which reads the `application/x-myio-group` payload.
 *
 * The footer's MyIOSelectionStore enforces the max-selection limit; if
 * we exceed it during the iteration the store fires `selection:limit-reached`
 * which the footer already surfaces via the premium alert modal.
 */
function setupGroupDragCards() {
  const $container = $root();

  $container.find('.info-card[data-group]').each(function () {
    const $card = $J(this);
    const group = $card.data('group');
    if (!group) return;

    // areaComum is residual in the energy domain (no explicit devices),
    // and banheiros is water-only with its own state; keep them clickable
    // for filter but don't make them draggable unless they actually have
    // devices at drag time.
    this.setAttribute('draggable', 'true');
    $card.addClass('info-card--draggable');
  });

  $container.on('dragstart.myioGroupDrag', '.info-card[data-group]', function (e) {
    const devices = _getDevicesForGroup($J(this).data('group'));
    if (!devices.length) {
      // Nothing to drag — cancel so the browser doesn't start a generic drag.
      e.preventDefault();
      return;
    }

    const group = $J(this).data('group');
    const deviceIds = devices.map((d) => d.id).filter(Boolean);

    // Register each device's metadata with the SelectionStore so footer
    // chips render with label/name + consumption value.
    // - `value` is the per-device consumption (SelectionStore picks it up as
    //   lastValue, otherwise the chip shows "Sem dados").
    // - `domain` lets the store auto-derive the unit (kWh / m³).
    // - The label is sanitized to drop a trailing parenthetical like
    //   "Fancoil 25 (Fancoil)" → "Fancoil 25".
    const store = window.MyIOUtils?.MyIOSelectionStore;
    if (!store) console.error('[TELEMETRY_INFO] MyIOSelectionStore unavailable via MyIOUtils');
    if (store && typeof store.registerEntity === 'function') {
      const cleanLabel = (raw) => {
        const s = String(raw || '').trim();
        const stripped = s.replace(/\s*\([^()]*\)\s*$/, '').trim();
        return stripped || s;
      };
      devices.forEach((d) => {
        if (!d.id) return;
        try {
          const display = cleanLabel(d.label || d.name || d.id);
          store.registerEntity({
            id: d.id,
            name: display,
            label: display,
            value: Number(d.value) || 0,
            domain: getWidgetDomain() === 'water' ? 'water' : 'energy',
          });
        } catch {
          /* ignore — footer can still display the chip */
        }
      });
    }

    const payload = {
      type: 'myio-group',
      group,
      domain: getWidgetDomain() === 'water' ? 'water' : 'energy',
      deviceIds,
    };

    const dt = e.originalEvent?.dataTransfer || e.dataTransfer;
    if (!dt) return;
    try {
      dt.setData('application/x-myio-group', JSON.stringify(payload));
      dt.setData('text/plain', `myio-group:${group}:${deviceIds.join(',')}`);
      dt.effectAllowed = 'copy';
    } catch {
      /* some older browsers reject non-text MIME types */
    }

    this.classList.add('info-card--dragging');
    LogHelper.log('[TELEMETRY_INFO] Drag start — group:', group, 'devices:', deviceIds.length);
  });

  $container.on('dragend.myioGroupDrag', '.info-card[data-group]', function () {
    this.classList.remove('info-card--dragging');
  });

  LogHelper.log('[TELEMETRY_INFO] Group drag handlers registered');
}

/**
 * RFC-0196: Apply the current GROUP_FILTER state:
 *   - Dim inactive cards
 *   - Recalculate percentages for active groups
 *   - Update Total Consumidores
 *   - Dispatch myio:group-filter-changed for TELEMETRY
 */
function applyGroupFilter(domain) {
  domain = domain || (getWidgetDomain() === 'water' ? 'water' : 'energy');
  const filter = GROUP_FILTER[domain];
  const $container = $root();

  if (domain === 'water') {
    _applyGroupFilterWater(filter, $container);
  } else {
    _applyGroupFilterEnergy(filter, $container);
  }

  window.dispatchEvent(
    new CustomEvent('myio:group-filter-changed', {
      detail: { domain, groupFilter: { ...filter } },
    })
  );
  LogHelper.log('[RFC-0196] Group filter applied:', domain, filter);
}

function _applyGroupFilterEnergy(filter, $container) {
  const allActive = Object.values(filter).every(Boolean);

  // Toggle inactive class on each filterable card
  Object.keys(filter).forEach((group) => {
    $container.find(`.info-card[data-group="${group}"]`).toggleClass('info-card--inactive', !filter[group]);
  });

  // Area Comum is dimmed whenever any group is inactive (it's a residual — only valid with all groups)
  const $areaComumCard = $container.find('.area-comum-card');
  $areaComumCard.toggleClass('info-card--inactive', !allActive);
  // RFC-0196: Update area-comum card title tooltip when dimmed
  const $areaComumTitle = $areaComumCard.find('.card-title');
  if (!allActive) {
    if (!$areaComumTitle.find('.rfc196-residual-note').length) {
      $areaComumTitle.append(
        '<span class="rfc196-residual-note" title="Área Comum é um residual e só é válido quando todos os grupos estão ativos"> ⚠</span>'
      );
    }
  } else {
    $areaComumTitle.find('.rfc196-residual-note').remove();
  }

  // Recalculate active totals and percentages
  const cons = STATE.consumidores;
  let activeTotal = 0;
  if (filter.lojas) activeTotal += cons.lojas?.total || 0;
  if (filter.climatizacao) activeTotal += cons.climatizacao?.total || 0;
  if (filter.elevadores) activeTotal += cons.elevadores?.total || 0;
  if (filter.escadasRolantes) activeTotal += cons.escadasRolantes?.total || 0;
  if (filter.outros) activeTotal += cons.outros?.total || 0;
  if (allActive) activeTotal += cons.areaComum?.total || 0;

  // Update percentage displays for active cards
  const safePerc = (val) => (activeTotal > 0 ? ((val / activeTotal) * 100).toFixed(2).replace('.', ',') : '0,00');
  if (filter.lojas) $$('#lojasPerc').text(`(${safePerc(cons.lojas?.total || 0)}%)`);
  else $$('#lojasPerc').text('');
  if (filter.climatizacao) $$('#climatizacaoPerc').text(`(${safePerc(cons.climatizacao?.total || 0)}%)`);
  else $$('#climatizacaoPerc').text('');
  if (filter.elevadores) $$('#elevadoresPerc').text(`(${safePerc(cons.elevadores?.total || 0)}%)`);
  else $$('#elevadoresPerc').text('');
  if (filter.escadasRolantes)
    $$('#escadasRolantesPerc').text(`(${safePerc(cons.escadasRolantes?.total || 0)}%)`);
  else $$('#escadasRolantesPerc').text('');
  if (filter.outros) $$('#outrosPerc').text(`(${safePerc(cons.outros?.total || 0)}%)`);
  else $$('#outrosPerc').text('');
  if (allActive) $$('#areaComumPerc').text(`(${safePerc(cons.areaComum?.total || 0)}%)`);
  else $$('#areaComumPerc').text('');

  // Update Total Consumidores
  $$('#consumidoresTotal').text(formatEnergy(activeTotal));
  $$('#consumidoresPerc').text(activeTotal > 0 ? '(100%)' : '');
  // ED-1389: modo R$ — o total (e os demais cards) em R$/"-" com a mesma composição
  _activeConsumersTotal.energy = activeTotal;
  _applyMoneyToStats('energy');
}

function _applyGroupFilterWater(filter, $container) {
  const allActive = Object.values(filter).every(Boolean);

  Object.keys(filter).forEach((group) => {
    $container.find(`.info-card[data-group="${group}"]`).toggleClass('info-card--inactive', !filter[group]);
  });

  let activeTotal = 0;
  if (filter.lojas) activeTotal += STATE_WATER.lojas?.total || 0;
  if (filter.banheiros && STATE_WATER.includeBathrooms) activeTotal += STATE_WATER.banheiros?.total || 0;
  if (filter.areaComum) activeTotal += _waterAreaComumDisplay();
  if (allActive) activeTotal += STATE_WATER.pontosNaoMapeados?.total || 0;

  const safePerc = (val) => (activeTotal > 0 ? ((val / activeTotal) * 100).toFixed(2).replace('.', ',') : '0,00');
  if (filter.lojas) $$('#lojasPerc').text(`(${safePerc(STATE_WATER.lojas?.total || 0)}%)`);
  else $$('#lojasPerc').text('');
  if (filter.banheiros && STATE_WATER.includeBathrooms)
    $$('#banheirosPerc').text(`(${safePerc(STATE_WATER.banheiros?.total || 0)}%)`);
  else $$('#banheirosPerc').text('');
  if (filter.areaComum) $$('#areaComumPerc').text(`(${safePerc(_waterAreaComumDisplay())}%)`);
  else $$('#areaComumPerc').text('');

  // Update water Total Consumidores card
  $$('#waterTotalConsumidores').text(formatValue(activeTotal, 'water'));
  $$('#waterTotalConsumidoresPerc').text(activeTotal > 0 ? '(100%)' : '');
  // ED-1389: modo R$ — o total (e os demais cards) em R$/"-" com a mesma composição
  _activeConsumersTotal.water = activeTotal;
  _applyMoneyToStats('water');
}

/**
 * RFC-0196: Check for negative residuals and Total > Entrada, add/remove error class+icon.
 *
 * Energy checks:
 *   1. Área Comum < 0        → error on .area-comum-card
 *   2. Total Consumidores > Entrada → error on .entrada-card
 *
 * Water checks:
 *   1. Pontos Não Mapeados < 0        → error on .total-card (reused as PNM in water mode)
 *   2. Total Consumidores > Entrada   → error on .entrada-card
 */
function checkCalculationErrors() {
  const domain = getWidgetDomain();
  const $container = $root();

  if (domain === 'water') {
    const entradaTotal = STATE_WATER.entrada?.total || 0;
    if (entradaTotal <= 0) return; // No data yet — skip

    const pontosTotal = STATE_WATER.pontosNaoMapeados?.total || 0;
    // .total-card is reused as "Pontos Não Mapeados" by renderWaterStats()
    _setCardError(
      $container,
      '.total-card',
      pontosTotal < 0,
      'Pontos Nao Mapeados e negativo (' +
        formatValue(pontosTotal, 'water') +
        '). ' +
        'Formula: Entrada - (Lojas + Banheiros + Area Comum). Verifique a classificacao dos dispositivos.'
    );

    // RFC-0196: Total Consumidores > Entrada
    const waterLojas = STATE_WATER.lojas?.total || 0;
    const waterBanheiros = STATE_WATER.includeBathrooms ? STATE_WATER.banheiros?.total || 0 : 0;
    const waterAreaComum = STATE_WATER.areaComum?.total || 0;
    const waterTotalCons = waterLojas + waterBanheiros + waterAreaComum + pontosTotal;
    _setCardError(
      $container,
      '.entrada-card',
      waterTotalCons > entradaTotal,
      'Total Consumidores (' +
        formatValue(waterTotalCons, 'water') +
        ') e maior que Entrada (' +
        formatValue(entradaTotal, 'water') +
        '). Verifique a configuracao dos medidores.'
    );
  } else {
    const entradaTotal = STATE.entrada?.total || 0;
    if (entradaTotal <= 0) return; // No data yet — skip

    const areaComumTotal = STATE.consumidores?.areaComum?.total || 0;
    _setCardError(
      $container,
      '.area-comum-card',
      areaComumTotal < 0,
      'Area Comum e negativa (' +
        formatEnergy(areaComumTotal) +
        '). ' +
        'Formula: Entrada - (Lojas + Climatizacao + Elevadores + Esc. Rolantes + Outros). Verifique a classificacao dos dispositivos.'
    );

    // RFC-0196: Total Consumidores > Entrada
    const totalCons = STATE.consumidores?.totalGeral || 0;
    _setCardError(
      $container,
      '.entrada-card',
      totalCons > entradaTotal,
      'Total Consumidores (' +
        formatEnergy(totalCons) +
        ') e maior que Entrada (' +
        formatEnergy(entradaTotal) +
        '). Verifique a configuracao dos medidores.'
    );
  }
}

function _setCardError($container, selector, hasError, message) {
  const $card = $container.find(selector);
  if (!$card.length) return;
  $card.toggleClass('info-card--error', hasError);
  $card.find('.rfc196-error-icon').remove();
  if (hasError) {
    const $icon = $J(
      `<span class="rfc196-error-icon info-tooltip-trigger" title="${message.replace(/"/g, '&quot;')}">⚠</span>`
    );
    $card.find('.card-title').first().append($icon);

    const InfoTooltip = getInfoTooltip();
    if (InfoTooltip) {
      $icon
        .on('mouseenter.rfc196error', function () {
          InfoTooltip.show(this, {
            icon: '⚠️',
            title: 'Inconsistência de Dados',
            content: _buildErrorTooltipContent(message),
          });
        })
        .on('mouseleave.rfc196error', function () {
          InfoTooltip.startDelayedHide();
        });
    }
  }
}

function _buildErrorTooltipContent(message) {
  // Split "X (valor) e maior/negativo... Verifique..." into sentences for structured display
  const sentences = message.split(/\.\s+/);
  const rows = sentences
    .filter((s) => s.trim())
    .map((s) => s.trim().replace(/\.$/, ''))
    .map(
      (s) => `
      <div class="myio-info-tooltip__row" style="align-items:flex-start;padding:2px 0;">
        <span class="myio-info-tooltip__label" style="font-size:11px;line-height:1.5;white-space:normal;">${s}.</span>
      </div>`
    )
    .join('');
  return `
    <div class="myio-info-tooltip__section" style="max-width:260px;">
      ${rows}
    </div>
    <div class="myio-info-tooltip__notice">
      <span class="myio-info-tooltip__notice-icon">💡</span>
      <span>O card voltará ao normal quando os valores estiverem consistentes.</span>
    </div>
  `;
}

/**
 * Setup tooltip triggers for all info icons
 * RFC-0105: Now using library InfoTooltip component
 */
function setupInfoTooltips() {
  const $container = $root();
  const InfoTooltip = getInfoTooltip();

  if (!InfoTooltip) {
    LogHelper.warn('[Tooltip] InfoTooltip not available - tooltips disabled');
    return;
  }

  // Área Comum tooltip trigger
  const $areaComumTrigger = $container.find('.area-comum-card .info-tooltip');
  if ($areaComumTrigger.length) {
    $areaComumTrigger
      .addClass('info-tooltip-trigger')
      .removeAttr('title')
      .off('mouseenter.infoTooltip mouseleave.infoTooltip click.infoTooltip')
      .css('cursor', 'pointer')
      .on('click.infoTooltip', function (e) {
        e.preventDefault();
        e.stopPropagation();
        _toggleClickTooltip(
          this,
          () => {
            showAreaComumTooltip(this);
          },
          () => InfoTooltip.hide()
        );
      });
    LogHelper.log('[Tooltip] Área Comum trigger bound');
  }

  // Climatização tooltip trigger
  const $climatizacaoTrigger = $container.find('.climatizacao-card .info-tooltip');
  if ($climatizacaoTrigger.length) {
    $climatizacaoTrigger
      .addClass('info-tooltip-trigger')
      .removeAttr('title')
      .off('mouseenter.infoTooltip mouseleave.infoTooltip click.infoTooltip')
      .css('cursor', 'pointer')
      .on('click.infoTooltip', function (e) {
        e.preventDefault();
        e.stopPropagation();
        _toggleClickTooltip(
          this,
          () => {
            showClimatizacaoTooltip(this);
          },
          () => InfoTooltip.hide()
        );
      });
    LogHelper.log('[Tooltip] Climatização trigger bound');
  }

  // RFC-0097: Outros Equipamentos tooltip trigger
  const $outrosTrigger = $container.find('.outros-card .info-tooltip');
  if ($outrosTrigger.length) {
    $outrosTrigger
      .addClass('info-tooltip-trigger')
      .removeAttr('title')
      .off('mouseenter.infoTooltip mouseleave.infoTooltip click.infoTooltip')
      .css('cursor', 'pointer')
      .on('click.infoTooltip', function (e) {
        e.preventDefault();
        e.stopPropagation();
        _toggleClickTooltip(
          this,
          () => {
            showOutrosTooltip(this);
          },
          () => InfoTooltip.hide()
        );
      });
    LogHelper.log('[Tooltip] Outros Equipamentos trigger bound');
  }

  // RFC-0106: Banheiros tooltip trigger (water domain)
  const $banheirosTrigger = $container.find('.banheiros-card .info-tooltip');
  if ($banheirosTrigger.length) {
    $banheirosTrigger
      .addClass('info-tooltip-trigger')
      .removeAttr('title')
      .off('mouseenter.infoTooltip mouseleave.infoTooltip click.infoTooltip')
      .css('cursor', 'pointer')
      .on('click.infoTooltip', function (e) {
        e.preventDefault();
        e.stopPropagation();
        _toggleClickTooltip(
          this,
          () => {
            showBanheirosTooltip(this);
          },
          () => InfoTooltip.hide()
        );
      });
    LogHelper.log('[Tooltip] Banheiros trigger bound');
  }

  // RFC-0106: total-card tooltip trigger — routed by domain.
  //   - Water: card is reused as "Pontos Não Mapeados" → showPontosNaoMapeadosTooltip
  //   - Energy: card stays "Total Consumidores" → showTotalConsumidoresTooltip
  const $totalCardTrigger = $container.find('.total-card .info-tooltip');
  if ($totalCardTrigger.length) {
    $totalCardTrigger
      .addClass('info-tooltip-trigger')
      .removeAttr('title')
      .off('mouseenter.infoTooltip mouseleave.infoTooltip click.infoTooltip')
      .css('cursor', 'pointer')
      .on('click.infoTooltip', function (e) {
        e.preventDefault();
        e.stopPropagation();
        _toggleClickTooltip(
          this,
          () => {
            if (getWidgetDomain() === 'water') showPontosNaoMapeadosTooltip(this);
            else showTotalConsumidoresTooltip(this);
          },
          () => InfoTooltip.hide()
        );
      });
    LogHelper.log('[Tooltip] total-card trigger bound (routed by domain)');
  }

  // Energy-only triggers — Entrada / Lojas / Elevadores / Esc. Rolantes.
  const _bindTrigger = (sel, showFn, name) => {
    const $t = $container.find(sel);
    if (!$t.length) return;
    $t.addClass('info-tooltip-trigger')
      .removeAttr('title')
      .off('mouseenter.infoTooltip mouseleave.infoTooltip click.infoTooltip')
      .css('cursor', 'pointer')
      .on('click.infoTooltip', function (e) {
        e.preventDefault();
        e.stopPropagation();
        _toggleClickTooltip(
          this,
          () => showFn(this),
          () => InfoTooltip.hide()
        );
      });
    LogHelper.log('[Tooltip] ' + name + ' trigger bound');
  };
  _bindTrigger('.entrada-card .info-tooltip',    showEntradaTooltip,         'Entrada');
  _bindTrigger('.lojas-card .info-tooltip',      showLojasTooltip,           'Lojas');
  _bindTrigger('.elevadores-card .info-tooltip', showElevadoresTooltip,      'Elevadores');
  _bindTrigger('.escadas-card .info-tooltip',    showEscadasRolantesTooltip, 'Esc. Rolantes');

  LogHelper.log('[Tooltip] All info tooltips configured');
}

// NOTE: Legacy tooltip CSS removed - now using InfoTooltip from library
// See RFC-0105 for standardized tooltip implementation

// ===================== RFC-0105: SUMMARY TOOLTIP (ENERGY/WATER) =====================

let summaryTooltipCleanup = null;

/**
 * RFC-0105: Setup Summary Tooltip (Energy or Water based on domain)
 * Premium tooltip showing dashboard summary on header info button hover
 */
function setupSummaryTooltip() {
  const domain = getWidgetDomain();
  const isWater = domain === 'water';
  const tooltipType = isWater ? 'Water' : 'Energy';

  LogHelper.log(`[RFC-0105] Setting up ${tooltipType} Summary Tooltip...`);

  const $container = $root();
  let $trigger = $container.find('#btnInfoSummary');

  // Se o botão não existir, criar dinamicamente
  if (!$trigger.length) {
    LogHelper.log('[RFC-0105] Creating btnInfoSummary dynamically...');
    const $title = $container.find('#infoTitleHeader');

    if ($title.length) {
      const $btn = $J(
        '<span class="info-tooltip btn-info-summary" id="btnInfoSummary" title="Ver resumo do dashboard" style="cursor: pointer; margin-left: 8px;">ℹ️</span>'
      );
      $title.append($btn);
      $trigger = $btn;
      LogHelper.log('[RFC-0105] btnInfoSummary created and appended to title');
    } else {
      LogHelper.warn('[RFC-0105] Info title header not found, cannot create button');
      return;
    }
  }

  // Get appropriate tooltip from the lib via the MyIOUtils bridge, by domain.
  const SummaryTooltip = isWater
    ? window.MyIOUtils?.WaterSummaryTooltip
    : window.MyIOUtils?.EnergySummaryTooltip;

  if (!SummaryTooltip) {
    console.error(
      `[RFC-0105] ${tooltipType}SummaryTooltip unavailable via MyIOUtils. Tooltip will not work.`
    );
    return;
  }

  // Build summary data function based on domain
  // RFC-0106: Use pre-computed tooltip data from MAIN_VIEW when available
  const buildSummaryData = () => {
    if (isWater) {
      // Water still uses the old method
      const deviceStatusData = aggregateDeviceStatusFromOrchestrator(domain);
      const enrichedData = { ...RECEIVED_DATA, deviceStatusAggregation: deviceStatusData };
      return SummaryTooltip.buildSummaryFromState(
        STATE_WATER,
        enrichedData,
        STATE_WATER.includeBathrooms,
        'water'
      );
    }

    // RFC-0106: For energy, use pre-computed tooltip data if available
    if (STATE.tooltipData?.deviceStatusAggregation) {
      LogHelper.log('[RFC-0106] Using pre-computed tooltip data from MAIN_VIEW');

      // Build DashboardEnergySummary directly from pre-computed data
      const tooltipData = STATE.tooltipData;
      const resumo = tooltipData.resumo;
      const byCategory = tooltipData.byCategory;

      // RFC-0108: Get energy unit from measurement settings
      const energySettings = window.MyIOUtils?.measurementSettings?.energy || { unit: 'auto' };
      const energyUnit = energySettings.unit === 'mwh' ? 'MWh' : 'kWh';

      return {
        totalDevices: resumo?.summary?.count || 0,
        totalConsumption: resumo?.summary?.total || STATE.grandTotal || 0,
        unit: energyUnit,
        byCategory: [
          {
            id: 'entrada',
            name: 'Entrada',
            icon: '📥',
            deviceCount: byCategory.entrada?.summary?.count || 0,
            consumption: byCategory.entrada?.summary?.total || 0,
            percentage: 100,
            // RFC-0234: Transformadores — its own top-level group, shown here as a
            // nested, informational child (never a slice of Entrada's 100%, hence
            // percentage: 0 — matches the existing convention already used by
            // climatizacao's own non-dividing children (chillers/fancoils/…) rather
            // than a nullable percentage EnergySummaryTooltip's contract doesn't
            // support).
            children:
              (byCategory.transformadores?.summary?.count || 0) > 0
                ? [
                    {
                      id: 'transformadores',
                      name: 'Transformadores',
                      icon: '🔌',
                      deviceCount: byCategory.transformadores.summary.count,
                      consumption: byCategory.transformadores.summary.total,
                      percentage: 0,
                    },
                  ]
                : undefined,
          },
          {
            id: 'lojas',
            name: 'Lojas',
            icon: '🏪',
            deviceCount: byCategory.lojas?.summary?.count || 0,
            consumption: byCategory.lojas?.summary?.total || 0,
            percentage: byCategory.lojas?.summary?.perc || 0,
          },
          {
            id: 'areaComum',
            name: 'Área Comum',
            icon: '🏢',
            deviceCount: byCategory.areaComum?.summary?.count || 0,
            consumption: byCategory.areaComum?.summary?.total || 0,
            percentage: byCategory.areaComum?.summary?.perc || 0,
            children: [
              {
                id: 'climatizacao',
                name: 'Climatização',
                icon: '❄️',
                deviceCount: byCategory.climatizacao?.summary?.count || 0,
                consumption: byCategory.climatizacao?.summary?.total || 0,
                percentage: byCategory.climatizacao?.summary?.perc || 0,
                // Subcategories within climatização
                children: byCategory.climatizacao?.subcategories
                  ? [
                      {
                        id: 'chillers',
                        name: 'Chillers',
                        icon: '🧊',
                        deviceCount: byCategory.climatizacao.subcategories.chillers?.summary?.count || 0,
                        consumption: byCategory.climatizacao.subcategories.chillers?.summary?.total || 0,
                        percentage: byCategory.climatizacao.subcategories.chillers?.summary?.perc || 0,
                      },
                      {
                        id: 'fancoils',
                        name: 'Fancoils',
                        icon: '💨',
                        deviceCount: byCategory.climatizacao.subcategories.fancoils?.summary?.count || 0,
                        consumption: byCategory.climatizacao.subcategories.fancoils?.summary?.total || 0,
                        percentage: byCategory.climatizacao.subcategories.fancoils?.summary?.perc || 0,
                      },
                      {
                        id: 'bombasClimatizacao',
                        // "Bombas" genérico: pós-fix, este balde só tem bombas de
                        // climatização (CAG/secundária), não recalque hidráulico.
                        name: 'Bombas',
                        icon: '💧',
                        deviceCount:
                          byCategory.climatizacao.subcategories.bombasClimatizacao?.summary?.count || 0,
                        consumption:
                          byCategory.climatizacao.subcategories.bombasClimatizacao?.summary?.total || 0,
                        percentage:
                          byCategory.climatizacao.subcategories.bombasClimatizacao?.summary?.perc || 0,
                      },
                      {
                        id: 'cag',
                        name: 'CAG',
                        icon: '🌡️',
                        deviceCount: byCategory.climatizacao.subcategories.cag?.summary?.count || 0,
                        consumption: byCategory.climatizacao.subcategories.cag?.summary?.total || 0,
                        percentage: byCategory.climatizacao.subcategories.cag?.summary?.perc || 0,
                      },
                    ].filter((c) => c.deviceCount > 0)
                  : undefined,
              },
              {
                id: 'elevadores',
                name: 'Elevadores',
                icon: '🛗',
                deviceCount: byCategory.elevadores?.summary?.count || 0,
                consumption: byCategory.elevadores?.summary?.total || 0,
                percentage: byCategory.elevadores?.summary?.perc || 0,
              },
              {
                id: 'escadasRolantes',
                name: 'Esc. Rolantes',
                icon: '🎢',
                deviceCount: byCategory.escadasRolantes?.summary?.count || 0,
                consumption: byCategory.escadasRolantes?.summary?.total || 0,
                percentage: byCategory.escadasRolantes?.summary?.perc || 0,
              },
              {
                id: 'outros',
                name: 'Outros',
                icon: '⚙️',
                deviceCount: byCategory.outros?.summary?.count || 0,
                consumption: byCategory.outros?.summary?.total || 0,
                percentage: byCategory.outros?.summary?.perc || 0,
                // Subcategories within outros
                children: byCategory.outros?.subcategories
                  ? [
                      {
                        id: 'iluminacao',
                        name: 'Iluminação',
                        icon: '💡',
                        deviceCount: byCategory.outros.subcategories.iluminacao?.summary?.count || 0,
                        consumption: byCategory.outros.subcategories.iluminacao?.summary?.total || 0,
                        percentage: byCategory.outros.subcategories.iluminacao?.summary?.perc || 0,
                      },
                      {
                        id: 'bombasIncendio',
                        name: 'Bombas Incêndio',
                        icon: '🔥',
                        deviceCount: byCategory.outros.subcategories.bombasIncendio?.summary?.count || 0,
                        consumption: byCategory.outros.subcategories.bombasIncendio?.summary?.total || 0,
                        percentage: byCategory.outros.subcategories.bombasIncendio?.summary?.perc || 0,
                      },
                      {
                        id: 'geradores',
                        name: 'Geradores',
                        icon: '🔋',
                        deviceCount: byCategory.outros.subcategories.geradores?.summary?.count || 0,
                        consumption: byCategory.outros.subcategories.geradores?.summary?.total || 0,
                        percentage: byCategory.outros.subcategories.geradores?.summary?.perc || 0,
                      },
                    ].filter((c) => c.deviceCount > 0)
                  : undefined,
              },
              // ED-1388: categoria ausente na taxonomia do customer não aparece no resumo
            ].filter((c) => isEnergyCategoryVisible(c.id)),
          },
        ],
        byStatus: tooltipData.deviceStatusAggregation,
        lastUpdated: new Date().toISOString(),
      };
    }

    // Fallback: use old method with buildSummaryFromState
    LogHelper.log('[RFC-0106] Fallback: Building tooltip data from STATE');
    const deviceStatusData = aggregateDeviceStatusFromOrchestrator(domain);
    const enrichedData = { ...RECEIVED_DATA, deviceStatusAggregation: deviceStatusData };
    return SummaryTooltip.buildSummaryFromState(
      { entrada: STATE.entrada, consumidores: STATE.consumidores, grandTotal: STATE.grandTotal },
      enrichedData,
      'energy'
    );
  };

  // ED-1389: modo R$ → valores do resumo em R$/"-" (lido a cada abertura do tooltip)
  const getSummaryData = () => _applyMoneyToSummary(buildSummaryData(), domain);

  // (i) do título: abre só no clique (antes: SummaryTooltip.attach, no hover)
  summaryTooltipCleanup = _attachClickTooltip(
    $trigger[0],
    (e) => {
      const summary = getSummaryData();
      if (summary && summary.totalDevices > 0) SummaryTooltip.show($trigger[0], summary, e);
    },
    () => SummaryTooltip.hide()
  );

  LogHelper.log(`[RFC-0105] ${tooltipType} Summary Tooltip attached successfully`);
}

// NOTE: Fallback tooltip removed - library component is required
// If SummaryTooltip is not available, a console.error will be logged

// ===================== WIDGET LIFECYCLE =====================

self.onInit = async function () {
  LogHelper.log('Widget initializing (RFC-0056)...');

  // RFC-0196 BULLETPROOF FIX: stamp data-widget-domain on the raw container DOM element
  // immediately — before any await — using self.ctx.$container[0] (DOM ref, not jQuery).
  // This is immune to 'self' being overwritten by another widget instance later, because
  // we capture the DOM element reference now and set the attribute synchronously.
  // CSS rules [data-widget-domain="energy"] .water-total-card { display:none !important }
  // then permanently prevent wrong-domain cards from showing, even if renderWaterStats()
  // is accidentally called in this widget's scope.
  (function () {
    const _el = self.ctx && self.ctx.$container && self.ctx.$container[0];
    const _dom = (self.ctx && self.ctx.settings && self.ctx.settings.DOMAIN) || '';
    if (_el && _dom) _el.setAttribute('data-widget-domain', _dom);
  })();

  // RFC-0056 FIX: Expose openModal globally IMMEDIATELY for onclick handler
  window.TELEMETRY_INFO_openModal = openModal;
  window.TELEMETRY_INFO_closeModal = closeModal;
  LogHelper.log('âœ… Modal functions exposed globally');

  // RFC-0056 FIX: Move modal to body immediately (but keep it hidden) to escape widget constraints
  setTimeout(() => {
    const $modal = $J('#modalExpanded');
    if ($modal.length > 0 && $modal.parent()[0] !== document.body) {
      console.log('[TELEMETRY_INFO] ðŸ“¦ INIT: Moving modal to body (keeping it hidden)');
      $modal.detach().appendTo(document.body);
      // Ensure it stays hidden with ULTRA z-index
      $modal.css({
        display: 'none',
        'z-index': '2147483647', // Maximum 32-bit integer
      });
      console.log('[TELEMETRY_INFO] âœ… INIT: Modal moved to body and hidden with max z-index');
    }
  }, 100);

  // Setup container styles
  $root().css({
    height: '100%',
    overflow: 'auto',
    display: 'flex',
    flexDirection: 'column',
    position: 'relative',
  });

  // Sem dado ainda: spinner em vez de zeros (sai no primeiro provide-data real). Trava de
  // segurança: se nada chegar em 60 s, libera o painel como antes (não fica girando para sempre).
  setDataLoading(true);
  setTimeout(() => setDataLoading(false), 60000);

  // Load settings (WIDGET_DOMAIN removed - use getWidgetDomain() instead)
  SHOW_DEVICES_LIST = self.ctx.settings?.showDevicesList || false;

  // RFC-0002: Water domain - load banheiros setting
  STATE_WATER.includeBathrooms = self.ctx.settings?.waterIncludeBathrooms || false;
  LogHelper.log(`[RFC-0002 Water] includeBathrooms setting: ${STATE_WATER.includeBathrooms}`);

  // RFC-0056: Load chart colors (with defaults) - 6 categories
  CHART_COLORS = {
    climatizacao: self.ctx.settings?.chartColors?.climatizacao || '#00C896',
    elevadores: self.ctx.settings?.chartColors?.elevadores || '#5B2EBC',
    escadasRolantes: self.ctx.settings?.chartColors?.escadasRolantes || '#FF6B6B',
    lojas: self.ctx.settings?.chartColors?.lojas || '#FFC107',
    outros: self.ctx.settings?.chartColors?.outros || '#9C27B0',
    areaComum: self.ctx.settings?.chartColors?.areaComum || '#4CAF50',
  };

  LogHelper.log('Settings loaded:', {
    domain: getWidgetDomain(),
    showDevicesList: SHOW_DEVICES_LIST,
    chartColors: CHART_COLORS,
  });

  // RFC-0056: Immediately hide water-only cards for non-water domains (init-time guard).
  // renderStats() also hides them after data loads, but this prevents any flash during init.
  if (getWidgetDomain() !== 'water') {
    $$('.water-total-card').hide();
    $$('.banheiros-card').hide();
  }

  // RFC-0056: Migration - Ensure 'outros' exists in STATE (for backwards compatibility)
  if (!STATE.consumidores.outros) {
    LogHelper.warn("[RFC-0056] Migration: Adding 'outros' to STATE.consumidores");
    STATE.consumidores.outros = { devices: [], total: 0, perc: 0 };
  }
  if (!RECEIVED_DATA.outros) {
    RECEIVED_DATA.outros = null;
  }

  // RFC-0002: Set widget label (dynamic based on domain)
  const domainConfig = getDomainLabel(getWidgetDomain());

  // Priority: 1) Manual config from settings, 2) Auto from domain
  const widgetLabel =
    self.ctx.settings?.labelWidget || `${domainConfig.icon} Informações de ${domainConfig.title}`;
  const modalLabel = self.ctx.settings?.modalTitle || `Distribuição de Consumo de ${domainConfig.title}`;

  // Update header title
  const $infoTitle = $root().find('.info-title');
  if ($infoTitle.length > 0) {
    $infoTitle.html(widgetLabel);
  }

  // Update modal title (using ID for safer targeting)
  const $modalTitle = $J('#modalTitleHeader');
  if ($modalTitle.length > 0) {
    $modalTitle.text(modalLabel);
  }

  LogHelper.log(`[RFC-0002] Títulos atualizados: domain=${getWidgetDomain()}, title=${domainConfig.title}`);

  // Listen for orchestrator data
  dataProvideHandler = function (ev) {
    const { domain, periodKey } = ev.detail;

    // Only process my domain
    if (domain !== getWidgetDomain()) {
      LogHelper.log(`Ignoring data for domain: ${domain} (expecting: ${getWidgetDomain()})`);
      return;
    }

    // Cards provisórios do MAIN_VIEW (telemetria ainda chegando): spinner, sem processar zeros
    const _items = ev.detail.items;
    if (Array.isArray(_items) && _items.some((it) => it && it._loading)) {
      setDataLoading(true);
      return;
    }
    setDataLoading(false);

    // Detect shopping change by comparing customerTB_ID in periodKey
    // periodKey format: "customerTB_ID:domain:startISO:endISO:granularity"
    const currentCustomerId = periodKey?.split(':')[0];
    const lastCustomerId = lastProcessedPeriodKey?.split(':')[0];
    if (lastCustomerId && currentCustomerId !== lastCustomerId) {
      LogHelper.warn(
        `[TELEMETRY_INFO] 🔄 Shopping changed (${lastCustomerId} → ${currentCustomerId}) - clearing state`
      );
      // Clear all state to prevent stale devices from previous customer
      RECEIVED_ORCHESTRATOR_ITEMS = [];
      STATE.entrada = { devices: [], total: 0, perc: 100 };
      STATE.consumidores = {
        climatizacao: { devices: [], total: 0, perc: 0 },
        elevadores: { devices: [], total: 0, perc: 0 },
        escadasRolantes: { devices: [], total: 0, perc: 0 },
        lojas: { devices: [], total: 0, perc: 0 },
        outros: { devices: [], total: 0, perc: 0 },
        areaComum: { devices: [], total: 0, perc: 0 },
        totalGeral: 0,
        percGeral: 0,
      };
      STATE.grandTotal = 0;
      STATE_WATER.entrada = {
        context: 'entrada',
        devices: [],
        total: 0,
        perc: 100,
        source: 'widget-telemetry-entrada',
      };
      STATE_WATER.lojas = {
        context: 'lojas',
        devices: [],
        total: 0,
        perc: 0,
        source: 'widget-telemetry-lojas',
      };
      STATE_WATER.banheiros = {
        context: 'banheiros',
        devices: [],
        total: 0,
        perc: 0,
        source: 'widget-telemetry-area-comum (banheiros breakdown)',
      };
      STATE_WATER.areaComum = {
        context: 'areaComum',
        devices: [],
        total: 0,
        perc: 0,
        source: 'widget-telemetry-area-comum (outros)',
      };
      STATE_WATER.pontosNaoMapeados = {
        context: 'pontosNaoMapeados',
        devices: [],
        total: 0,
        perc: 0,
        isCalculated: true,
        hasInconsistency: false,
      };
      STATE_WATER.grandTotal = 0;
      STATE_WATER.periodKey = null;
      STATE_WATER.lastUpdate = null;
      lastProcessedPeriodKey = null;
    }

    // Prevent duplicate processing
    if (lastProcessedPeriodKey === periodKey) {
      LogHelper.log(`Skipping duplicate periodKey: ${periodKey}`);
      return;
    }
    lastProcessedPeriodKey = periodKey;

    // RFC-0106: Read directly from window.STATE instead of processing event items
    if (window.STATE?.isReady(domain)) {
      const summary = window.STATE.getSummary(domain);
      if (summary) {
        LogHelper.log(`[RFC-0106] Reading summary from window.STATE for domain ${domain}:`, {
          total: summary.total,
          lojas: summary.byGroup.lojas.total,
          entrada: summary.byGroup.entrada.total,
          areacomum: summary.byGroup.areacomum.total,
        });

        // Update STATE directly from window.STATE.summary
        processStateFromSummary(domain, summary);
        return;
      }
    }

    // Fallback: process items from event (backwards compatibility)
    const items = ev.detail.items || [];
    LogHelper.log(`[RFC-0106] Fallback: Received data from event, items=${items.length}`);
    processOrchestratorData(items);
  };

  window.addEventListener('myio:telemetry:provide-data', dataProvideHandler);

  // Alarm filter banner: shown when HEADER or TELEMETRY has an active alarm filter
  function _updateAlarmFilterBanner(mode) {
    const banner = document.getElementById('tiAlarmFilterBanner');
    const text = document.getElementById('tiAlarmFilterBannerText');
    if (!banner) return;
    if (!mode || mode === 'ativado') {
      banner.style.display = 'none';
    } else {
      banner.style.display = 'flex';
      if (text)
        text.textContent =
          mode === 'apenas_ativados'
            ? 'Filtro ativo: apenas dispositivos com alarmes'
            : 'Filtro ativo: apenas dispositivos sem alarmes';
    }
  }
  window.addEventListener('myio:global-alarm-filter', (ev) => {
    _updateAlarmFilterBanner(ev.detail?.mode);
  });
  window.addEventListener('myio:telemetry-alarm-filter-changed', (ev) => {
    _updateAlarmFilterBanner(ev.detail?.mode);
  });

  // RFC-0002: Listen for water domain events
  if (getWidgetDomain() === 'water') {
    waterProvideHandler = function (ev) {
      const { domain, context } = ev.detail;

      // Only process water domain
      if (domain !== 'water') {
        LogHelper.log(`[RFC-0002 Water] Ignoring event for domain: ${domain}`);
        return;
      }

      LogHelper.log(`[RFC-0002 Water] Received event: context=${context}, domain=${domain}`);

      setDataLoading(false);
      processWaterTelemetryData(ev.detail);
    };

    window.addEventListener('myio:telemetry:provide-water', waterProvideHandler);
    LogHelper.log('[RFC-0002 Water] Listener configured for myio:telemetry:provide-water');
  }

  // Listen for clear cache event from HEADER
  clearCacheHandler = function (ev) {
    const { domain } = ev.detail || {};

    // Only process if it's for my domain
    if (domain !== getWidgetDomain()) {
      LogHelper.log(`Ignoring clear event for domain: ${domain} (expecting: ${getWidgetDomain()})`);
      return;
    }

    LogHelper.log(`[CLEAR] Received clear cache event for domain: ${domain}`);

    // RFC-0002: Clear domain-specific STATE
    if (domain === 'water') {
      // Clear water state
      STATE_WATER.entrada = {
        context: 'entrada',
        devices: [],
        total: 0,
        perc: 100,
        source: 'widget-telemetry-entrada',
      };
      STATE_WATER.lojas = {
        context: 'lojas',
        devices: [],
        total: 0,
        perc: 0,
        source: 'widget-telemetry-lojas',
      };
      STATE_WATER.banheiros = {
        context: 'banheiros',
        devices: [],
        total: 0,
        perc: 0,
        source: 'widget-telemetry-area-comum (banheiros breakdown)',
      };
      STATE_WATER.areaComum = {
        context: 'areaComum',
        devices: [],
        total: 0,
        perc: 0,
        source: 'widget-telemetry-area-comum (outros)',
      };
      STATE_WATER.pontosNaoMapeados = {
        context: 'pontosNaoMapeados',
        devices: [],
        total: 0,
        perc: 0,
        isCalculated: true,
        hasInconsistency: false,
      };
      STATE_WATER.grandTotal = 0;
      STATE_WATER.periodKey = null;
      STATE_WATER.lastUpdate = null;
      // Note: includeBathrooms is preserved from settings, not cleared
      LogHelper.log('[CLEAR] Water state cleared');
    } else {
      // Clear energy state (default)
      STATE.entrada = { devices: [], total: 0, perc: 100 };
      STATE.consumidores = {
        climatizacao: { devices: [], total: 0, perc: 0 },
        elevadores: { devices: [], total: 0, perc: 0 },
        escadasRolantes: { devices: [], total: 0, perc: 0 },
        lojas: { devices: [], total: 0, perc: 0 },
        outros: { devices: [], total: 0, perc: 0 },
        areaComum: { devices: [], total: 0, perc: 0 },
        totalGeral: 0,
        percGeral: 0,
      };

      // Clear RECEIVED_DATA
      RECEIVED_DATA.entrada = null;
      RECEIVED_DATA.climatizacao = null;
      RECEIVED_DATA.elevadores = null;
      RECEIVED_DATA.escadasRolantes = null;
      RECEIVED_DATA.lojas = null;
      RECEIVED_DATA.outros = null;

      // HARD: Also clear grandTotal
      STATE.grandTotal = 0;

      LogHelper.log('[CLEAR] Energy state cleared');
    }

    // Clear RECEIVED_ORCHESTRATOR_ITEMS to prevent stale devices from previous customer
    RECEIVED_ORCHESTRATOR_ITEMS = [];
    LogHelper.log('[CLEAR] RECEIVED_ORCHESTRATOR_ITEMS cleared');

    // Reset period key
    lastProcessedPeriodKey = null;

    // HARD: Destroy chart instances to prevent stale data
    if (pieChartInstance) {
      pieChartInstance.destroy();
      pieChartInstance = null;
      LogHelper.log('[CLEAR] pieChartInstance destroyed');
    }
    if (modalPieChartInstance) {
      modalPieChartInstance.destroy();
      modalPieChartInstance = null;
      LogHelper.log('[CLEAR] modalPieChartInstance destroyed');
    }

    // Update display with cleared data
    updateDisplay();

    LogHelper.log('[CLEAR] ✅ Widget data cleared and display updated');
  };

  window.addEventListener('myio:telemetry:clear', clearCacheHandler);

  // RFC-0056 FIX v1.1: Listen for consolidated telemetry updates
  setupTelemetryListener();

  // Listen for date updates
  dateUpdateHandler = function (ev) {
    LogHelper.log('Date updated:', ev.detail);

    // Update widget scope
    const { startISO, endISO } = ev.detail.period || {};
    if (startISO && endISO) {
      self.ctx.scope = self.ctx.scope || {};
      self.ctx.scope.startDateISO = startISO;
      self.ctx.scope.endDateISO = endISO;
      lastProcessedPeriodKey = null; // Reset to allow reprocessing
    }
  };

  window.addEventListener('myio:update-date', dateUpdateHandler);

  // Check for stored orchestrator data (warm start)
  setTimeout(() => {
    const orchestratorData = window.MyIOOrchestratorData || window.parent?.MyIOOrchestratorData;
    const currentCustomerId = window.MyIOUtils?.customerTB_ID;
    const domain = getWidgetDomain();

    if (orchestratorData && orchestratorData[domain]) {
      const storedData = orchestratorData[domain];
      const age = Date.now() - storedData.timestamp;

      // HARD: Validate that cached data belongs to current customer
      const cachedPeriodKey = storedData.periodKey || '';
      const cachedCustomerId = cachedPeriodKey.split(':')[0];
      if (currentCustomerId && cachedCustomerId && cachedCustomerId !== currentCustomerId) {
        LogHelper.warn(
          `[TELEMETRY_INFO] 🚫 Stored data customer mismatch for ${domain} - ignoring stale cache`
        );
        if (window.MyIOOrchestratorData) delete window.MyIOOrchestratorData[domain];
      } else {
        // Use stored data if less than 30 seconds old
        if (storedData.items?.some?.((it) => it && it._loading)) {
          // Cards provisórios guardados: telemetria ainda chegando — mantém o spinner
          LogHelper.log('Stored orchestrator data is still loading — keeping spinner');
        } else if (age < 30000 && storedData.items && storedData.items.length > 0) {
          LogHelper.log('Using stored orchestrator data (age:', age, 'ms)');
          setDataLoading(false);
          processOrchestratorData(storedData.items);
        } else {
          LogHelper.log('Stored data is stale or empty (age:', age, 'ms)');
        }
      }
    } else {
      LogHelper.log('No stored orchestrator data found');
    }
  }, 500);

  // Setup modal event listeners (RFC-0056: Using event delegation for robustness)
  const $container = $root();

  LogHelper.log('Setting up modal event listeners...');
  LogHelper.log('Container:', $container.length > 0 ? 'found' : 'NOT FOUND');

  // RFC-0056 FIX: Immediate button binding (no setTimeout)
  // Use multiple selectors to ensure button is found
  const bindExpandButton = () => {
    // Try multiple selection strategies
    const $btn1 = $container.find('#btnExpandModal');
    const $btn2 = $container.find('.btn-expand');
    const $btn3 = $root().find('#btnExpandModal');

    const $btn = $btn1.length > 0 ? $btn1 : $btn2.length > 0 ? $btn2 : $btn3;

    LogHelper.log('Expand button found:', $btn.length > 0 ? 'YES' : 'NO');

    if ($btn.length > 0) {
      LogHelper.log('Button HTML:', $btn[0].outerHTML);

      // DIRECT binding (no delegation needed since button is in widget container)
      $btn.off('click').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        console.log('[TELEMETRY_INFO] âœ… DIRECT Expand button clicked!'); // Force log
        openModal();
      });
      LogHelper.log('âœ… Direct click handler attached to button');
      return true;
    } else {
      // Silent: button may not be rendered yet, delegation fallbacks will handle clicks
      return false;
    }
  };

  // Try binding immediately
  if (!bindExpandButton()) {
    // If not found, retry after DOM settles
    setTimeout(bindExpandButton, 100);
    setTimeout(bindExpandButton, 500);
    setTimeout(bindExpandButton, 1000);
  }

  // Seletor pizza / barras no cabeçalho do card do gráfico
  $container.on('click', '#chartTypeToggle [data-chart-type]', function (e) {
    e.preventDefault();
    e.stopPropagation();
    _onChartTypeClick(this.getAttribute('data-chart-type'));
  });
  // A própria animação CSS da barrinha marca o tempo: cada volta dispara a troca de visão.
  // (pausa junto com a animação: mouse sobre o card do gráfico ou aba em segundo plano)
  const containerEl = $container[0];
  if (containerEl && !containerEl.__myioChartCountdownBound) {
    containerEl.__myioChartCountdownBound = true;
    containerEl.addEventListener('animationiteration', function (e) {
      if (e.target?.classList?.contains('ctt-countdown-fill')) _onChartCountdownCycle();
    });
  }
  _syncChartTypeToggle();

  // Zoom no hover dos cards: a origem do zoom segue a posição do card para não sair do widget
  $container.on('mouseenter', '.info-card:not(.chart-card)', function () {
    try {
      const grid = this.parentElement.getBoundingClientRect();
      const r = this.getBoundingClientRect();
      const full = r.width > grid.width * 0.75;
      const ox = full ? 'center' : r.left + r.width / 2 < grid.left + grid.width / 2 ? 'left' : 'right';
      const oy = r.top - grid.top < 8 ? 'top' : 'center';
      this.style.transformOrigin = `${ox} ${oy}`;
    } catch (_e) {
      /* sem medida: usa a origem padrão do CSS */
    }
  });

  // Zoom do card do gráfico (pizza ou barras): só dispara com o mouse parado sobre a área do
  // gráfico — não sobre o título/seletor, para o seletor não "fugir" do cursor.
  $container.on('mouseenter', '.chart-card .chart-container', function () {
    const card = this.closest('.chart-card');
    clearTimeout(_chartZoomTimer);
    _chartZoomTimer = setTimeout(() => _openChartZoom(card), CHART_ZOOM_DELAY_MS);
  });
  $container.on('mouseleave', '.chart-card .chart-container', function () {
    clearTimeout(_chartZoomTimer);
  });
  $container.on('mouseleave', '.chart-card', function () {
    clearTimeout(_chartZoomTimer);
    _closeChartZoom();
  });

  // Expand button - use delegation on container (PRIMARY)
  $container.on('click', '#btnExpandModal, .btn-expand', function (e) {
    e.preventDefault();
    e.stopPropagation();
    console.log('[TELEMETRY_INFO] âœ… DELEGATED Expand button clicked!'); // Force log even if DEBUG off
    LogHelper.log('Expand button clicked (delegated)');
    openModal();
  });

  // Fallback: native DOM listener directly on the element (in case jQuery delegation fails)
  const nativeBtn = document.getElementById('btnExpandModal');
  if (nativeBtn) {
    nativeBtn.addEventListener(
      'click',
      function (e) {
        e.preventDefault();
        e.stopPropagation();
        console.log('[TELEMETRY_INFO] âœ… NATIVE Expand button clicked!');
        openModal();
      },
      { capture: false }
    );
  }
  // Also bind by class, in case id changes or duplicates
  const nativeBtnsByClass = document.getElementsByClassName('btn-expand');
  if (nativeBtnsByClass && nativeBtnsByClass.length) {
    Array.prototype.forEach.call(nativeBtnsByClass, function (el) {
      el.addEventListener(
        'click',
        function (e) {
          e.preventDefault();
          e.stopPropagation();
          console.log('[TELEMETRY_INFO] âœ… NATIVE(.btn-expand) Expand button clicked!');
          openModal();
        },
        { capture: false }
      );
    });
  }

  // Ultimate fallback: capture-phase on window to intercept the click
  window.addEventListener(
    'click',
    function (e) {
      const t = e.target;
      if (!t) return;
      // match self or svg/path inside the button
      let btn = t.id === 'btnExpandModal' ? t : t.closest ? t.closest('#btnExpandModal') : null;
      if (!btn && t.closest) {
        btn = t.closest('.btn-expand');
      }
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        console.log('[TELEMETRY_INFO] âœ… CAPTURE Expand button clicked!');
        openModal();
      }
    },
    true
  );

  // Close button - delegate to body since modal moves there
  $J('body').on('click', '#btnCloseModal', function (e) {
    e.preventDefault();
    e.stopPropagation();
    LogHelper.log('Close button clicked');
    closeModal();
  });

  // Close modal on overlay click
  $J('body').on('click', '#modalExpanded', function (e) {
    if (e.target.id === 'modalExpanded') {
      LogHelper.log('Modal overlay clicked');
      closeModal();
    }
  });

  // Close modal on ESC key
  $J(document).on('keydown.telemetryInfoModal', function (e) {
    if (e.key === 'Escape' && $J('#modalExpanded').css('display') === 'flex') {
      LogHelper.log('ESC key pressed - closing modal');
      closeModal();
    }
  });

  // RFC-0196: Setup clickable group filter cards
  setupGroupFilterCards();

  // Drag support: drop an info-card on the footer dock to bulk-add all
  // devices belonging to that group.
  setupGroupDragCards();

  // Setup info tooltips (premium style)
  setTimeout(() => {
    setupInfoTooltips();
  }, 200);

  // RFC-0105: Setup Summary Tooltip (Energy or Water based on domain)
  setTimeout(() => {
    setupSummaryTooltip();
  }, 300);

  // RFC-0108: Listen for measurement settings changes to re-render with new formatting
  const measurementSettingsHandler = (ev) => {
    LogHelper.log('[RFC-0108] Measurement settings updated, re-rendering TELEMETRY_INFO...', ev?.detail);

    // Re-render based on domain
    const domain = getWidgetDomain();
    if (domain === 'water') {
      // Re-render water stats
      if (STATE_WATER.entrada.total > 0 || RECEIVED_ORCHESTRATOR_ITEMS.length > 0) {
        renderWaterStats();
        renderWaterPieChart();
        LogHelper.log('[RFC-0108] Water stats re-rendered');
      }
    } else {
      // Re-render energy stats
      if (STATE.entrada.total > 0 || STATE.consumidores.totalGeral > 0) {
        renderStats();
        renderPieChart();
        LogHelper.log('[RFC-0108] Energy stats re-rendered');
      }
    }
  };
  window.addEventListener('myio:measurement-settings-updated', measurementSettingsHandler);

  // RFC-0241 Part B: kWh/m³ ↔ R$ e valoração pronta → mesmo re-render do RFC-0108
  // (fatias da pizza continuam em proporções físicas; valores em R$/"-" — ED-1389).
  const moneyDisplayHandler = (ev) => {
    const d = ev?.detail?.domain;
    if (d && d !== getWidgetDomain()) return;
    measurementSettingsHandler(ev);
    // ED-1389: modal expandido aberto → legenda/tooltip da pizza acompanham sem reabrir
    const $modal = $J('#modalExpanded');
    if ($modal.length && $modal.css('display') !== 'none') renderModalChart();
  };
  window.addEventListener('myio:value-display-mode-updated', moneyDisplayHandler);
  window.addEventListener('myio:money-valuation-ready', moneyDisplayHandler);

  LogHelper.log('Widget initialized successfully (RFC-0056)');
};

self.onDataUpdated = function () {
  // No-op: We rely on orchestrator events, not ThingsBoard datasources
  LogHelper.log('onDataUpdated called (no-op in orchestrator mode)');
};

self.onResize = function () {
  LogHelper.log('Widget resized');

  // Resize chart if it exists
  if (pieChartInstance) {
    try {
      pieChartInstance.resize();
      LogHelper.log('Chart resized');
    } catch (error) {
      LogHelper.warn('Error resizing chart:', error);
    }
  }
};

self.onDestroy = function () {
  LogHelper.log('Widget destroying...');

  // Remove event listeners
  if (dateUpdateHandler) {
    window.removeEventListener('myio:update-date', dateUpdateHandler);
    dateUpdateHandler = null;
  }

  if (dataProvideHandler) {
    window.removeEventListener('myio:telemetry:provide-data', dataProvideHandler);
    dataProvideHandler = null;
  }

  if (clearCacheHandler) {
    window.removeEventListener('myio:telemetry:clear', clearCacheHandler);
    clearCacheHandler = null;
  }

  // RFC-0056 FIX v1.1: Remove telemetry listener
  if (telemetryUpdateHandler) {
    window.removeEventListener('myio:telemetry:update', telemetryUpdateHandler);
    telemetryUpdateHandler = null;
  }

  // RFC-0056 FIX v1.1: Clear timers
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (fallbackTimer) {
    clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }

  // RFC-0105: Cleanup Summary Tooltip
  if (summaryTooltipCleanup) {
    try {
      summaryTooltipCleanup();
      summaryTooltipCleanup = null;
      LogHelper.log('[RFC-0105] Summary Tooltip cleaned up');
    } catch (error) {
      LogHelper.warn('[RFC-0105] Error cleaning up Summary Tooltip:', error);
    }
  }

  // Destroy chart
  if (pieChartInstance) {
    try {
      pieChartInstance.destroy();
      pieChartInstance = null;
      LogHelper.log('Chart destroyed');
    } catch (error) {
      LogHelper.warn('Error destroying chart:', error);
    }
  }

  // Destroy modal chart
  if (modalPieChartInstance) {
    try {
      modalPieChartInstance.destroy();
      modalPieChartInstance = null;
      LogHelper.log('Modal chart destroyed');
    } catch (error) {
      LogHelper.warn('Error destroying modal chart:', error);
    }
  }

  // Remove modal event listeners (RFC-0056: Cleanup delegated events)
  try {
    const $container = $root();
    $container.off('click', '#btnExpandModal');
    $J('body').off('click', '#btnCloseModal');
    $J('body').off('click', '#modalExpanded');
    $J(document).off('keydown.telemetryInfoModal');
    LogHelper.log('Modal event listeners removed');
  } catch (error) {
    LogHelper.warn('Error removing modal listeners:', error);
  }

  // Remove modal from body if it was moved there
  try {
    const $modal = $J('#modalExpanded');
    if ($modal.parent()[0] === document.body) {
      LogHelper.log('Removing modal from body');
      $modal.remove();
    }
  } catch (error) {
    LogHelper.warn('Error removing modal from body:', error);
  }

  // Clear jQuery event handlers
  try {
    $root().off();
  } catch {
    // jQuery cleanup may fail if element no longer exists
  }

  LogHelper.log('Widget destroyed successfully');
};
