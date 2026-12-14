/**
 * RFC-0145: TelemetryGridShopping View
 * Handles DOM rendering and user interaction
 */

import {
  TelemetryDevice,
  TelemetryDomain,
  TelemetryContext,
  ThemeMode,
  SortMode,
  TelemetryGridShoppingParams,
  DOMAIN_CONFIG,
  CONTEXT_CONFIG,
  CardAction,
} from './types';
import { TelemetryGridShoppingController } from './TelemetryGridShoppingController';
import { injectStyles } from './styles';
import { exportGridCsv, exportGridXls, exportGridPdf } from './export';
import {
  buildGridCardEntity,
  formatDomainValue,
  formatGridTotal,
  isInstantDomain,
  isReadingMissing,
  summarizeReadings,
} from './cardEntity';
import {
  AlarmFilterMode,
  buildFilterStats,
  buildQuickFilterGroups,
  countVisibleDeviceAlarms,
  filterValueLabels,
  formatShare,
  matchesValueRange,
  normalizeAlarmFilterMode,
  quickFilterTags,
} from './gridFilters';
import { injectEnhancedFilterStyles } from './enhancedFilterStyles';
import { ColumnSummaryTooltip } from '../../utils/tooltips/ColumnSummaryTooltip';
import type { ColumnSummaryData } from '../../utils/tooltips/ColumnSummaryTooltip';
import { isOfflineAlarm } from '../../services/alarm/AlarmServiceOrchestrator';
import { setAnnotationBadges } from '../card-badges';
import type { AnnotationBadgeOptions, CardAnnotation } from '../card-badges';

const ANNOTATION_EVENTS = ['myio:annotations-ready', 'myio:annotations-refreshed', 'myio:annotation-changed'];

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Type for MyIOLibrary card component (jQuery-like object)
interface CardInstance {
  [0]?: HTMLElement;
  update?: (entity: TelemetryDevice) => void;
  destroy?: () => void;
}

export class TelemetryGridShoppingView {
  private root: HTMLElement;
  private controller: TelemetryGridShoppingController;
  private params: TelemetryGridShoppingParams;
  private debugActive: boolean;

  // DOM references
  private shopsListEl: HTMLElement | null = null;
  private shopsCountEl: HTMLElement | null = null;
  private columnSummaryCleanups: Array<() => void> = [];
  private shopsTotalEl: HTMLElement | null = null;
  private searchWrapEl: HTMLElement | null = null;
  private searchInputEl: HTMLInputElement | null = null;
  private filterModalEl: HTMLElement | null = null;
  private loadingOverlayEl: HTMLElement | null = null;
  private maximizeBtnEl: HTMLElement | null = null;

  // Card instances for cleanup
  private cardInstances: Map<string, CardInstance> = new Map();
  private isMaximized = false;
  private _alarmBadgeStylesInjected = false;
  private _ticketBadgeStylesInjected = false;
  private originalParent: HTMLElement | null = null;
  private originalNextSibling: Node | null = null;
  // Window listeners kept as fields so destroy() can remove them (one grid per tree column —
  // anonymous listeners would pile up on every re-creation).
  private readonly onThemeChange = ((e: CustomEvent<{ mode: 'light' | 'dark' }>) => {
    this.applyThemeMode(e.detail.mode);
  }) as EventListener;
  private readonly onTicketsReady = (): void => this._refreshTicketBadges();
  private readonly onAlarmsUpdated = (): void => {
    // With an alarm filter on, the set of visible cards depends on the alarms.
    if (this.controller.getAlarmFilter() !== 'ativado') {
      this.controller.reapplyFilters();
      this.refresh();
    } else {
      this._refreshAlarmBadges();
    }
  };
  // Shopping v-5.4.0 parity (each listener is registered only when its option is on).
  private activeQuickFilter = 'all';
  private groupActive = true;
  private readonly onGlobalAlarmFilter = ((e: CustomEvent<{ mode?: string }>) => {
    this.applyAlarmFilter(normalizeAlarmFilterMode(e.detail?.mode), false);
  }) as EventListener;
  private readonly onGroupFilterChanged = ((
    e: CustomEvent<{ domain?: string; groupFilter?: Record<string, boolean> }>
  ) => {
    const { domain, groupFilter } = e.detail || {};
    if (!groupFilter || !this.params.groupKey) return;
    if (domain && domain !== this.controller.getDomain()) return;
    this.setGroupActive(groupFilter[this.params.groupKey] !== false);
  }) as EventListener;
  private readonly onAnnotationsChanged = (): void => this._refreshAnnotationBadges();

  constructor(params: TelemetryGridShoppingParams, controller: TelemetryGridShoppingController) {
    this.params = params;
    this.controller = controller;
    this.debugActive = params.debugActive || false;
    this.root = this.createRoot();
    this.controller.setAlarmCounter((id) => this.alarmCountFor(id));
  }

  /** Alarms of a device that count on its card (offline rule when the option is on). */
  private alarmCountFor(gcdrDeviceId: string | null | undefined): number {
    const w = window as unknown as {
      AlarmServiceOrchestrator?: {
        getAlarmCountForDevice?: (id: string) => number;
        getAlarmsForDevice?: (id: string) => unknown[];
      };
      MyIOOrchestrator?: { showOfflineAlarms?: boolean };
    };
    const aso = w.AlarmServiceOrchestrator;
    if (!aso || !gcdrDeviceId) return 0;
    if (!this.params.respectOfflineAlarmRule) return aso.getAlarmCountForDevice?.(gcdrDeviceId) ?? 0;
    return countVisibleDeviceAlarms(gcdrDeviceId, {
      orchestrator: aso,
      showOffline: w.MyIOOrchestrator?.showOfflineAlarms === true,
      isOffline: (a) => isOfflineAlarm(a as Parameters<typeof isOfflineAlarm>[0]),
    });
  }

  private get descriptor() {
    return this.params.domainDescriptor || null;
  }

  /** Header / export unit: the descriptor's when given, else the fixed domain config. */
  private unitText(): string {
    return this.descriptor?.unit ?? DOMAIN_CONFIG[this.params.domain]?.unit ?? '';
  }

  /** Payload of the (i) "Resumo — <coluna>" tooltip, rebuilt at every hover. */
  private buildColumnSummaryData(): ColumnSummaryData {
    const instant = isInstantDomain(this.descriptor);
    const devices = this.groupActive ? this.controller.getFilteredDevices() : [];
    const fixed = DOMAIN_CONFIG[this.controller.getDomain()];
    const unit = this.unitText();
    const period = this.params.getExportPeriod?.();
    // Local calendar day: the period end is 23:59 local, already the next day in UTC.
    const day = (iso?: string | null) => {
      const d = iso ? new Date(iso) : null;
      return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR') : '';
    };
    const start = day(period?.startISO);
    const end = day(period?.endISO);
    return {
      title: this.params.labelWidget || CONTEXT_CONFIG[this.params.context]?.headerLabel || '',
      periodLabel: start && end ? `${start} — ${end}` : start || end,
      unit,
      devices: devices.map((d) => ({
        name: d.labelOrName || d.name || d.deviceIdentifier || d.entityId || 'Sem nome',
        value: Number(d.val) || 0,
        ...(instant ? { offline: d.val === null || d.val === undefined || !Number.isFinite(Number(d.val)) } : {}),
      })),
      formatValue: (v: number) => {
        const text =
          this.descriptor || !fixed ? formatDomainValue(v, this.descriptor, { withUnit: false }) : fixed.formatValue(v);
        return unit ? `${text} ${unit}` : text;
      },
      ...(instant ? { mode: 'average' as const, measureLabel: this.descriptor?.name || undefined } : {}),
    };
  }

  private attachColumnSummary(el: HTMLElement | null): void {
    if (!el) return;
    this.columnSummaryCleanups.push(ColumnSummaryTooltip.attach(el, () => this.buildColumnSummaryData()));
  }

  /** Pipe-delimited map of every device of this grid (support export, gated by `canExportDeviceMap`). */
  private downloadDeviceMap(): void {
    const cols = [
      'tbId', 'deviceName', 'label', 'identifier', 'deviceType', 'deviceProfile', 'slaveId', 'centralId',
      'gcdrCustomerId', 'gcdrAssetId', 'gcdrDeviceId', 'gcdrSyncAt',
    ];
    const clean = (v: unknown) => String(v ?? '').replace(/[|\r\n]+/g, ' ').trim();
    const rows = this.controller.getDevices().map((d) => {
      const x = d as TelemetryDevice & Record<string, unknown>;
      return [
        x.entityId, x.name || x.entityName, x.labelOrName, x.identifier || x.deviceIdentifier, x.deviceType,
        x.deviceProfile, x.slaveId, x.centralId, x.gcdrCustomerId || x.customerId, x.gcdrAssetId, x.gcdrDeviceId,
        x.gcdrSyncAt,
      ].map(clean).join('|');
    });
    if (!rows.length) return;
    const slug = (v: string) => v.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const group = slug(String(this.params.groupKey || this.params.labelWidget || this.params.context || 'grid'));
    const blob = new Blob([`${cols.join('|')}\n${rows.join('\n')}`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `device-map-${this.controller.getDomain()}-${new Date().toISOString().slice(0, 10)}-${group}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  private log(...args: unknown[]): void {
    if (this.debugActive) {
      console.log('[TelemetryGridShoppingView]', ...args);
    }
  }

  // =========================================================================
  // Render
  // =========================================================================

  render(): HTMLElement {
    injectStyles(this.root);
    if (this.params.enhancedFilters) injectEnhancedFilterStyles();
    this.root.innerHTML = this.buildHTML();
    this.cacheElements();
    this.bindEvents();
    this.renderCards();
    this.updateStats();

    // Move filter modal to body to escape stacking context issues
    if (this.filterModalEl) {
      document.body.appendChild(this.filterModalEl);
    }

    return this.root;
  }

  private createRoot(): HTMLElement {
    const root = document.createElement('div');
    root.className = 'shops-root';
    root.setAttribute('data-theme', this.params.themeMode || 'light');
    root.setAttribute('data-domain', this.params.domain);
    root.setAttribute('data-context', this.params.context);
    return root;
  }

  private buildHTML(): string {
    const labelWidget =
      this.params.labelWidget || CONTEXT_CONFIG[this.params.context]?.headerLabel || 'Dispositivos';

    return `
      <!-- Header -->
      <header class="shops-header">
        <!-- Row 1: action buttons -->
        <div class="shops-header-btns">
          <div class="search-wrap" id="searchWrap">
            <input type="text" id="shopsSearch" placeholder="Buscar..." autocomplete="off" />
          </div>

          <button class="icon-btn" id="btnSearch" title="Buscar" aria-label="Buscar">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79L20 21.5 21.5 20l-6-6zM4 9.5C4 6.46 6.46 4 9.5 4S15 6.46 15 9.5 12.54 15 9.5 15 4 12.54 4 9.5z"/>
            </svg>
          </button>

          <button class="icon-btn" id="btnFilter" title="Filtros" aria-label="Filtros">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M3 4h18l-7 8v6l-4 2v-8L3 4z"/>
            </svg>
          </button>

          <button class="export-btn export-btn--pdf" id="btnExportPdf" title="Exportar PDF" aria-label="Exportar PDF">PDF</button>
          <button class="export-btn export-btn--xls" id="btnExportXls" title="Exportar XLS" aria-label="Exportar XLS">XLS</button>
          <button class="export-btn export-btn--csv" id="btnExportCsv" title="Exportar CSV" aria-label="Exportar CSV">CSV</button>

          ${this.params.onPresetupClick ? `
          <button class="icon-btn shops-presetup-btn" id="btnPresetup"
            title="Adicionar dispositivo (PresetupGateway)" aria-label="Adicionar dispositivo">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/>
            </svg>
          </button>` : ''}

          <button class="icon-btn maximize-btn" id="btnMaximize" title="Maximizar" aria-label="Maximizar">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/>
            </svg>
          </button>
        </div>

        <!-- Row 2: label + consumo -->
        <div class="shops-header-info">
          <div class="shops-header-left">
            <h2 class="shops-title" id="labelWidgetId">${labelWidget}</h2>
            <span class="shops-count-wrap">
              <span class="shops-count" id="shopsCount">(0)</span>
              <span class="shops-col-info" id="shopsColInfo" role="button" tabindex="0" aria-label="Resumo da coluna">ℹ️</span>
            </span>
          </div>
          <a class="shops-total" id="shopsTotal">0,00</a>
        </div>
      </header>

      <!-- Cards List -->
      <section id="shopsList" class="shops-list"></section>

      <!-- Loading Overlay -->
      <div class="loading-overlay hidden" id="loadingOverlay">
        <div class="loading-spinner"></div>
        <div class="loading-text" id="loadingText">Carregando...</div>
      </div>

      <!-- Filter Modal -->
      ${this.buildFilterModalHTML()}
    `;
  }

  /** Filter modal with quick filters, value range, alarm filter and the summary card. */
  private buildEnhancedFilterModalHTML(): string {
    const lbl = filterValueLabels(this.descriptor);
    const closeIcon =
      '<svg viewBox="0 0 24 24" width="14" height="14"><path d="M18.3 5.71 12 12l6.3 6.29-1.41 1.42L10.59 13.4 4.29 19.7 2.88 18.29 9.17 12 2.88 5.71 4.29 4.3l6.3 6.29 6.29-6.3z"/></svg>';
    return `
      <div id="filterModal" class="shops-modal shops-modal--enhanced hidden" role="dialog" aria-modal="true" aria-labelledby="filterTitle">
        <div class="shops-modal-card">
          <header class="shops-modal-header">
            <div class="shops-modal-title-wrap">
              <h3 id="filterTitle">Filtros & Ordenação</h3>
              <span class="shops-col-info" id="filterColInfo" role="button" tabindex="0" aria-label="Resumo da coluna">ℹ️</span>
            </div>
            <button class="icon-btn" id="closeFilter" aria-label="Fechar">${closeIcon.replace(/14/g, '18')}</button>
          </header>

          <section class="shops-modal-body shops-modal-body--cols">
            <aside class="filter-col filter-col--tabs" id="quickFilterTabs"></aside>

            <div class="filter-col filter-col--list">
              <div class="inline-actions">
                <button id="selectAll" class="tiny-btn">Selecionar todos</button>
                <button id="clearAll" class="tiny-btn">Limpar</button>
              </div>
              <div class="filter-search">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79L20 21.5 21.5 20l-6-6zM4 9.5C4 6.46 6.46 4 9.5 4S15 6.46 15 9.5 12.54 15 9.5 15 4 12.54 4 9.5z"/>
                </svg>
                <input id="filterDeviceSearch" type="text" placeholder="Buscar dispositivos..." autocomplete="off" />
                <button class="clear-x" id="filterDeviceClear" title="Limpar" aria-label="Limpar">${closeIcon}</button>
              </div>
              <div class="cons-range">
                <label class="block-label"><span id="consRangeLabel">${escapeHtml(lbl.rangeLabel)}</span> <span id="consRangeUnit">${escapeHtml(lbl.unit)}</span></label>
                <div class="cons-range-inputs">
                  <input id="consMin" type="number" step="any" placeholder="Mín." aria-label="Valor mínimo" />
                  <button class="cons-range-clear" data-clear="consMin" title="Limpar mínimo" aria-label="Limpar mínimo">${closeIcon}</button>
                  <input id="consMax" type="number" step="any" placeholder="Máx." aria-label="Valor máximo" />
                  <button class="cons-range-clear" data-clear="consMax" title="Limpar máximo" aria-label="Limpar máximo">${closeIcon}</button>
                </div>
              </div>
              <div id="deviceChecklist" class="checklist" role="listbox" aria-multiselectable="true"></div>
            </div>

            <div class="filter-col filter-col--side">
              <div class="filter-block">
                <label class="block-label">Ordenação</label>
                <div class="radio-grid">
                  <label><input type="radio" name="sortMode" value="cons_desc" checked /> ${escapeHtml(lbl.sortDesc)} (padrão)</label>
                  <label><input type="radio" name="sortMode" value="cons_asc" /> ${escapeHtml(lbl.sortAsc)}</label>
                  <label><input type="radio" name="sortMode" value="alpha_asc" /> A → Z</label>
                  <label><input type="radio" name="sortMode" value="alpha_desc" /> Z → A</label>
                </div>
              </div>
              <div class="filter-block">
                <label class="block-label" for="alarmFilterSelect">Filtro de Alarmes</label>
                <select id="alarmFilterSelect">
                  <option value="ativado">Mostrar todos</option>
                  <option value="apenas_ativados">Apenas com alarmes</option>
                  <option value="apenas_sem_alarmes">Apenas sem alarmes</option>
                </select>
              </div>
              <div id="filterStatsCard" class="filter-stats-card"></div>
            </div>
          </section>

          <footer class="shops-modal-footer">
            <button id="applyFilters" class="btn primary">Aplicar</button>
            <button id="resetFilters" class="btn">Resetar</button>
            <button id="btnDownloadDeviceMap" class="btn btn-device-map" style="display:none" title="Download do mapeamento dos dispositivos">⬇ Device Map</button>
          </footer>
        </div>
      </div>
    `;
  }

  private buildFilterModalHTML(): string {
    if (this.params.enhancedFilters) return this.buildEnhancedFilterModalHTML();
    return `
      <div id="filterModal" class="shops-modal hidden" role="dialog" aria-modal="true" aria-labelledby="filterTitle">
        <div class="shops-modal-card">
          <header class="shops-modal-header">
            <h3 id="filterTitle">Filtros & Ordenação</h3>
            <button class="icon-btn" id="closeFilter" aria-label="Fechar">
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path d="M18.3 5.71 12 12l6.3 6.29-1.41 1.42L10.59 13.4 4.29 19.7 2.88 18.29 9.17 12 2.88 5.71 4.29 4.3l6.3 6.29 6.29-6.3z"/>
              </svg>
            </button>
          </header>

          <section class="shops-modal-body">
            <div class="filter-block">
              <label class="block-label">Selecionar Dispositivos</label>
              <div class="inline-actions">
                <button id="selectAll" class="tiny-btn">Selecionar todos</button>
                <button id="clearAll" class="tiny-btn">Limpar</button>
              </div>

              <div class="filter-search">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79L20 21.5 21.5 20l-6-6zM4 9.5C4 6.46 6.46 4 9.5 4S15 6.46 15 9.5 12.54 15 9.5 15 4 12.54 4 9.5z"/>
                </svg>
                <input id="filterDeviceSearch" type="text" placeholder="Buscar dispositivos..." autocomplete="off" />
                <button class="clear-x" id="filterDeviceClear" title="Limpar" aria-label="Limpar">
                  <svg viewBox="0 0 24 24" width="14" height="14">
                    <path d="M18.3 5.71 12 12l6.3 6.29-1.41 1.42L10.59 13.4 4.29 19.7 2.88 18.29 9.17 12 2.88 5.71 4.29 4.3l6.3 6.29 6.29-6.3z"/>
                  </svg>
                </button>
              </div>
              <div id="deviceChecklist" class="checklist" role="listbox" aria-multiselectable="true"></div>
            </div>

            <div class="filter-block">
              <label class="block-label">Ordenação</label>
              <div class="radio-grid">
                <label><input type="radio" name="sortMode" value="cons_desc" checked /> Consumo ↓ (padrão)</label>
                <label><input type="radio" name="sortMode" value="cons_asc" /> Consumo ↑</label>
                <label><input type="radio" name="sortMode" value="alpha_asc" /> A → Z</label>
                <label><input type="radio" name="sortMode" value="alpha_desc" /> Z → A</label>
              </div>
              <p class="muted">Caso o consumo seja o mesmo, é considerada a ordem alfabética.</p>
            </div>
          </section>

          <footer class="shops-modal-footer">
            <button id="applyFilters" class="btn primary">Aplicar</button>
            <button id="resetFilters" class="btn">Resetar</button>
          </footer>
        </div>
      </div>
    `;
  }

  private cacheElements(): void {
    this.shopsListEl = this.root.querySelector('#shopsList');
    this.shopsCountEl = this.root.querySelector('#shopsCount');
    this.attachColumnSummary(this.root.querySelector<HTMLElement>('#shopsColInfo'));
    this.shopsTotalEl = this.root.querySelector('#shopsTotal');
    this.searchWrapEl = this.root.querySelector('#searchWrap');
    this.searchInputEl = this.root.querySelector('#shopsSearch');
    this.filterModalEl = this.root.querySelector('#filterModal');
    this.loadingOverlayEl = this.root.querySelector('#loadingOverlay');
    this.maximizeBtnEl = this.root.querySelector('.maximize-btn');
  }

  private bindEvents(): void {
    // Listen for global theme changes
    window.addEventListener('myio:theme-change', this.onThemeChange);

    // RFC-0198: Re-inject ticket badges when TicketServiceOrchestrator refreshes
    window.addEventListener('myio:tickets-ready', this.onTicketsReady);

    // RFC-0183: Re-inject alarm badges when AlarmServiceOrchestrator is (re)built. Alarms are
    // prefetched asynchronously, so they usually arrive AFTER the cards rendered.
    window.addEventListener('myio:alarms-updated', this.onAlarmsUpdated);

    // Search toggle
    const btnSearch = this.root.querySelector('#btnSearch');
    btnSearch?.addEventListener('click', () => this.toggleSearch());

    // Search input
    this.searchInputEl?.addEventListener('input', (e) => {
      const term = (e.target as HTMLInputElement).value;
      this.controller.setSearchTerm(term);
      this.renderCards();
      this.updateStats();
    });

    // Filter button (this is in root)
    const btnFilter = this.root.querySelector('#btnFilter');
    btnFilter?.addEventListener('click', () => this.openFilterModal());

    // RFC-0185: Presetup button — opens PresetupGateway for this grid
    const btnPresetup = this.root.querySelector('#btnPresetup');
    btnPresetup?.addEventListener('click', () => this.params.onPresetupClick?.());

    // Maximize button — now permanently in the header (no hover magic needed)
    this.maximizeBtnEl = this.root.querySelector('#btnMaximize');
    this.maximizeBtnEl?.addEventListener('click', this.toggleMaximize.bind(this));

    // Export buttons — PDF / XLS / CSV
    const label = this.params.labelWidget
      || CONTEXT_CONFIG[this.params.context]?.headerLabel
      || 'Dispositivos';
    const unit = this.unitText();

    const resolveCustomerName = (): string | null => {
      const given = this.params.getCustomerName?.();
      if (given && String(given).trim()) return String(given).trim();
      // Devices share the same customer in a grid; use the first available.
      const devs = this.controller.getFilteredDevices();
      const name = devs.find(d => d.customerName)?.customerName;
      return name ? String(name).trim() : null;
    };
    // Period of the header date picker, printed in the export (v-5.2.0 parity).
    const resolvePeriod = (): { startISO: string; endISO?: string } | null => {
      const p = this.params.getExportPeriod?.();
      return p?.startISO ? { startISO: p.startISO, endISO: p.endISO || undefined } : null;
    };
    // A hidden group exports nothing, as it shows nothing.
    const exportDevices = (): TelemetryDevice[] => (this.groupActive ? this.controller.getFilteredDevices() : []);

    this.root.querySelector('#btnExportPdf')?.addEventListener('click', () => {
      exportGridPdf(exportDevices(), label, unit, resolvePeriod(), resolveCustomerName());
    });
    this.root.querySelector('#btnExportXls')?.addEventListener('click', () => {
      exportGridXls(exportDevices(), label, unit, resolvePeriod(), resolveCustomerName());
    });
    this.root.querySelector('#btnExportCsv')?.addEventListener('click', () => {
      exportGridCsv(exportDevices(), label, unit, resolvePeriod(), resolveCustomerName());
    });

    // Shopping v-5.4.0 parity — opt-in window listeners.
    if (this.params.syncGlobalAlarmFilter) {
      window.addEventListener('myio:global-alarm-filter', this.onGlobalAlarmFilter);
    }
    if (this.params.respectOfflineAlarmRule) {
      window.addEventListener('myio:offline-alarms-toggle', this.onAlarmsUpdated);
    }
    if (this.params.groupKey) {
      window.addEventListener('myio:group-filter-changed', this.onGroupFilterChanged);
    }
    if (this.params.annotationBadges) {
      ANNOTATION_EVENTS.forEach((t) => window.addEventListener(t, this.onAnnotationsChanged));
    }

    // Bind filter modal events after it's cached but before moving to body
    this.bindFilterModalEvents();
  }

  /**
   * Bind events for the filter modal (called before modal is moved to body)
   */
  private bindFilterModalEvents(): void {
    if (!this.filterModalEl) return;

    // Filter modal close
    const closeFilter = this.filterModalEl.querySelector('#closeFilter');
    closeFilter?.addEventListener('click', () => this.closeFilterModal());

    // Filter modal backdrop
    this.filterModalEl.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).classList.contains('shops-modal')) {
        this.closeFilterModal();
      }
    });

    // Select all / Clear all
    const selectAll = this.filterModalEl.querySelector('#selectAll');
    selectAll?.addEventListener('click', () => this.selectAllDevices());

    const clearAll = this.filterModalEl.querySelector('#clearAll');
    clearAll?.addEventListener('click', () => this.clearAllDevices());

    // Filter device search
    const filterDeviceSearch = this.filterModalEl.querySelector('#filterDeviceSearch') as HTMLInputElement;
    filterDeviceSearch?.addEventListener('input', (e) => {
      this.filterDeviceChecklist((e.target as HTMLInputElement).value);
    });

    const filterDeviceClear = this.filterModalEl.querySelector('#filterDeviceClear');
    filterDeviceClear?.addEventListener('click', () => {
      if (filterDeviceSearch) {
        filterDeviceSearch.value = '';
        this.filterDeviceChecklist('');
      }
    });

    // Sort mode
    const sortRadios = this.filterModalEl.querySelectorAll('input[name="sortMode"]');
    sortRadios.forEach((radio) => {
      radio.addEventListener('change', (e) => {
        const mode = (e.target as HTMLInputElement).value as SortMode;
        this.controller.setSortMode(mode);
        if (this.params.enhancedFilters) this.sortChecklistDom();
      });
    });

    // Apply filters
    const applyFilters = this.filterModalEl.querySelector('#applyFilters');
    applyFilters?.addEventListener('click', () => {
      this.applySelectedFilters();
      this.closeFilterModal();
      this.renderCards();
      this.updateStats();
    });

    // Reset filters
    const resetFilters = this.filterModalEl.querySelector('#resetFilters');
    resetFilters?.addEventListener('click', () => {
      const hadAlarmFilter = this.controller.getAlarmFilter() !== 'ativado';
      this.controller.clearFilters();
      this.activeQuickFilter = 'all';
      if (this.params.enhancedFilters) {
        this.filterModalEl
          ?.querySelectorAll<HTMLInputElement>('#consMin, #consMax, #filterDeviceSearch')
          .forEach((el) => (el.value = ''));
        if (hadAlarmFilter) this.announceAlarmFilter('ativado');
      }
      this.closeFilterModal();
      this.renderCards();
      this.updateStats();
    });

    if (this.params.enhancedFilters) this.bindEnhancedFilterEvents();
    this.attachColumnSummary(this.filterModalEl.querySelector<HTMLElement>('#filterColInfo'));
    this.filterModalEl
      .querySelector('#btnDownloadDeviceMap')
      ?.addEventListener('click', (e) => {
        e.preventDefault();
        this.downloadDeviceMap();
      });
  }

  /** Quick-filter tabs, value range and the (+) device list of the enhanced modal. */
  private bindEnhancedFilterEvents(): void {
    const modal = this.filterModalEl;
    if (!modal) return;

    // Tab click: narrow the list to that category AND check its rows (v-5.2.0 behaviour).
    modal.querySelector('#quickFilterTabs')?.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('.filter-tab-expand')) return;
      const tab = target.closest<HTMLElement>('.filter-tab');
      if (!tab) return;
      e.preventDefault();
      this.activeQuickFilter = tab.dataset.filter || 'all';
      modal.querySelectorAll('.filter-tab').forEach((t) => t.classList.toggle('active', t === tab));
      this.applyChecklistVisibility();
      this.visibleCheckItems().forEach((item) => this.setItemChecked(item, true));
    });

    modal.querySelectorAll<HTMLInputElement>('#consMin, #consMax').forEach((input) => {
      input.addEventListener('input', () => this.applyChecklistVisibility());
    });
    modal.querySelectorAll<HTMLElement>('.cons-range-clear').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const input = modal.querySelector<HTMLInputElement>(`#${btn.dataset.clear}`);
        if (input) {
          input.value = '';
          input.focus();
        }
        this.applyChecklistVisibility();
      });
    });
  }

  private visibleCheckItems(): HTMLElement[] {
    return Array.from(this.filterModalEl?.querySelectorAll<HTMLElement>('#deviceChecklist .check-item') || []).filter(
      (item) => item.style.display !== 'none'
    );
  }

  private setItemChecked(item: HTMLElement, checked: boolean): void {
    const checkbox = item.querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (checkbox) checkbox.checked = checked;
    item.classList.toggle('selected', checked);
  }

  /** Show a checklist row only when it passes the quick filter, the search and the range. */
  private applyChecklistVisibility(): void {
    const modal = this.filterModalEl;
    if (!modal) return;
    const q = (modal.querySelector<HTMLInputElement>('#filterDeviceSearch')?.value || '').trim().toLowerCase();
    const min = modal.querySelector<HTMLInputElement>('#consMin')?.value;
    const max = modal.querySelector<HTMLInputElement>('#consMax')?.value;
    const f = this.activeQuickFilter;
    modal.querySelectorAll<HTMLElement>('#deviceChecklist .check-item').forEach((item) => {
      const tags = (item.dataset.filterTags || '').split('|');
      const ok =
        (f === 'all' || tags.includes(f)) &&
        (!q || (item.querySelector('.check-item-name')?.textContent || '').toLowerCase().includes(q)) &&
        matchesValueRange(item.dataset.value, min, max);
      item.style.display = ok ? '' : 'none';
    });
  }

  /** Reorder the checklist rows by the selected sort mode (raw value, never the formatted text). */
  private sortChecklistDom(): void {
    const list = this.filterModalEl?.querySelector('#deviceChecklist');
    if (!list) return;
    const mode = this.controller.getFilterState().sortMode;
    const valOf = (n: HTMLElement) => parseFloat(n.dataset.value || '') || 0;
    const nameOf = (n: HTMLElement) => (n.querySelector('.check-item-name')?.textContent || '').trim();
    const nodes = Array.from(list.querySelectorAll<HTMLElement>('.check-item'));
    nodes.sort((a, b) => {
      if (mode === 'cons_desc') return valOf(b) - valOf(a);
      if (mode === 'cons_asc') return valOf(a) - valOf(b);
      const cmp = nameOf(a).localeCompare(nameOf(b), 'pt-BR', { sensitivity: 'base' });
      return mode === 'alpha_desc' ? -cmp : cmp;
    });
    nodes.forEach((n) => list.appendChild(n));
  }

  private renderQuickFilterTabs(devices: TelemetryDevice[]): void {
    const host = this.filterModalEl?.querySelector('#quickFilterTabs');
    if (!host) return;
    if (!devices.length) {
      host.innerHTML = '<div class="filter-tabs-empty">Sem dispositivos.</div>';
      return;
    }
    const groups = buildQuickFilterGroups(devices, this.descriptor, this.params.profileLabels);
    const active = this.activeQuickFilter;
    // The active tab may have lost its last device since the modal was last open.
    if (active !== 'all' && !groups.some((g) => g.filters.some((t) => t.id === active))) {
      this.activeQuickFilter = 'all';
    }
    const tab = (id: string, label: string, count: number) =>
      `<button class="filter-tab ${this.activeQuickFilter === id ? 'active' : ''}" data-filter="${escapeHtml(id)}">
        <span class="filter-tab-label">${escapeHtml(label)} (${count})</span>
      </button>`;
    host.innerHTML =
      `<div class="filter-group filter-group-all">${tab('all', 'Todos', devices.length)}</div>` +
      groups
        .map(
          (g) => `<div class="filter-group">
            <span class="filter-group-label">${escapeHtml(g.label)}</span>
            <div class="filter-group-tabs">${g.filters.map((t) => tab(t.id, t.label, t.count)).join('')}</div>
          </div>`
        )
        .join('');
  }

  private renderFilterStats(devices: TelemetryDevice[]): void {
    const card = this.filterModalEl?.querySelector('#filterStatsCard');
    if (!card) return;
    if (!devices.length) {
      card.innerHTML = '';
      return;
    }
    const stats = buildFilterStats(devices, this.descriptor);
    const row = (x: (typeof stats.top)[number]) => `<div class="filter-stats-row">
        <span class="filter-stats-name" title="${escapeHtml(x.name)}">${escapeHtml(x.name)}</span>
        <span class="filter-stats-val${x.missing || (!stats.instant && x.value <= 0) ? ' is-muted' : ''}">${escapeHtml(x.text)}</span>
        ${x.share ? `<span class="filter-stats-pct">${escapeHtml(x.share)}</span>` : ''}
      </div>`;
    const group = (label: string, rows: typeof stats.top) =>
      rows.length
        ? `<div class="filter-stats-group"><span class="filter-stats-group-label">${label}</span>${rows.map(row).join('')}</div>`
        : '';
    const avgLabel = stats.instant
      ? `Média (${stats.count} com leitura · ${stats.missing.length} sem leitura)`
      : `Média (${stats.count})`;
    card.innerHTML = `
      <div class="filter-stats-head">📊 ${escapeHtml(stats.title)}</div>
      <div class="filter-stats-avg">
        <span class="filter-stats-avg-label">${avgLabel}</span>
        <span class="filter-stats-avg-val">${escapeHtml(stats.averageText)}</span>
      </div>
      ${group('▲ 3 maiores', stats.top)}
      ${group('▼ 3 menores', stats.bottom)}
      ${group('● 3 na média', stats.nearAverage)}
      ${stats.instant ? group(`⚪ Offline / sem leitura (${stats.missing.length})`, stats.missing) : ''}
    `;
  }

  /** Fill the enhanced checklist: name, value, share, quick-filter tags and the raw value. */
  private populateEnhancedChecklist(checklist: Element, devices: TelemetryDevice[], selectedIds: Set<string>): void {
    const instant = isInstantDomain(this.descriptor);
    const total = instant ? 0 : devices.reduce((s, d) => s + (Number(d.val) || 0), 0);
    checklist.innerHTML = devices
      .map((d) => {
        const isSelected = selectedIds.size === 0 || selectedIds.has(d.entityId);
        const v = Number(d.val) || 0;
        const missing = instant && isReadingMissing(d as TelemetryDevice & Record<string, unknown>);
        const text = missing ? 'sem leitura' : formatDomainValue(v, this.descriptor);
        const muted = missing || (!instant && v <= 0);
        return `
          <label class="check-item ${isSelected ? 'selected' : ''}" role="option" data-device-id="${escapeHtml(d.entityId)}"
                 data-filter-tags="${escapeHtml(quickFilterTags(d as TelemetryDevice & Record<string, unknown>, this.descriptor).join('|'))}" data-value="${v}">
            <input type="checkbox" ${isSelected ? 'checked' : ''} />
            <span class="check-item-name">${escapeHtml(d.labelOrName || d.name || d.deviceIdentifier)}</span>
            <span class="check-item-value${muted ? ' is-muted' : ''}">${escapeHtml(text)}</span>
            ${instant ? '' : `<span class="check-item-pct">${formatShare(v, total)}</span>`}
          </label>
        `;
      })
      .join('');
  }

  /** Set the alarm filter; `announce` tells the header (modal change), a global event does not. */
  applyAlarmFilter(mode: AlarmFilterMode, announce: boolean): void {
    if (mode === this.controller.getAlarmFilter()) return;
    this.controller.setAlarmFilter(mode);
    const select = this.filterModalEl?.querySelector<HTMLSelectElement>('#alarmFilterSelect');
    if (select) select.value = mode;
    this.refresh();
    if (announce) this.announceAlarmFilter(mode);
  }

  // v-5.2.0 contract: the header mirrors the bell button from this event.
  private announceAlarmFilter(mode: AlarmFilterMode): void {
    if (!this.params.syncGlobalAlarmFilter) return;
    window.dispatchEvent(new CustomEvent('myio:telemetry-alarm-filter-changed', { detail: { mode } }));
  }

  /** Group filter: an inactive group shows no card and a zeroed header. */
  setGroupActive(active: boolean): void {
    if (this.groupActive === active) return;
    this.groupActive = active;
    this.root.classList.toggle('shops-root--group-off', !active);
    if (this.shopsListEl) this.shopsListEl.style.display = active ? '' : 'none';
    this.updateStats();
  }

  isGroupActive(): boolean {
    return this.groupActive;
  }

  // =========================================================================
  // Search
  // =========================================================================

  private toggleSearch(): void {
    this.searchWrapEl?.classList.toggle('active');
    if (this.searchWrapEl?.classList.contains('active')) {
      this.searchInputEl?.focus();
    } else {
      if (this.searchInputEl) {
        this.searchInputEl.value = '';
        this.controller.setSearchTerm('');
        this.renderCards();
        this.updateStats();
      }
    }
  }

  // =========================================================================
  // Filter Modal
  // =========================================================================

  openFilterModal(): void {
    this.log('openFilterModal');
    this.populateDeviceChecklist();
    this.filterModalEl?.classList.remove('hidden');
  }

  closeFilterModal(): void {
    this.log('closeFilterModal');
    this.filterModalEl?.classList.add('hidden');
  }

  private populateDeviceChecklist(): void {
    // Modal is moved to body, so query from filterModalEl instead of root
    const checklist = this.filterModalEl?.querySelector('#deviceChecklist');
    if (!checklist) {
      this.log('deviceChecklist not found in filterModalEl');
      return;
    }

    const devices = this.controller.getDevices();
    this.log('populateDeviceChecklist: found', devices.length, 'devices');
    // Evaluated at every open: the permission may be resolved after the grid was created.
    const mapBtn = this.filterModalEl?.querySelector<HTMLElement>('#btnDownloadDeviceMap');
    if (mapBtn) mapBtn.style.display = this.params.canExportDeviceMap?.() ? '' : 'none';
    const filterState = this.controller.getFilterState();
    const selectedIds = new Set(filterState.selectedDeviceIds);

    if (this.params.enhancedFilters) {
      this.renderQuickFilterTabs(devices);
      this.renderFilterStats(devices);
      const select = this.filterModalEl?.querySelector<HTMLSelectElement>('#alarmFilterSelect');
      if (select) select.value = this.controller.getAlarmFilter();
      this.filterModalEl
        ?.querySelectorAll<HTMLInputElement>('input[name="sortMode"]')
        .forEach((r) => (r.checked = r.value === filterState.sortMode));
    }

    if (devices.length === 0) {
      checklist.innerHTML = '<div class="empty-checklist">Nenhum dispositivo disponível</div>';
      return;
    }

    if (this.params.enhancedFilters) {
      this.populateEnhancedChecklist(checklist, devices, selectedIds);
      this.sortChecklistDom();
      this.applyChecklistVisibility();
    } else checklist.innerHTML = devices
      .map((d) => {
        const isSelected = selectedIds.size === 0 || selectedIds.has(d.entityId);
        return `
          <label class="check-item ${isSelected ? 'selected' : ''}" data-device-id="${d.entityId}">
            <input type="checkbox" ${isSelected ? 'checked' : ''} />
            <span>${d.labelOrName || d.name || d.deviceIdentifier}</span>
          </label>
        `;
      })
      .join('');

    // Bind checkbox events
    checklist.querySelectorAll('.check-item').forEach((item) => {
      const checkbox = item.querySelector('input[type="checkbox"]') as HTMLInputElement;
      checkbox?.addEventListener('change', () => {
        item.classList.toggle('selected', checkbox.checked);
      });
    });
  }

  private filterDeviceChecklist(term: string): void {
    const checklist = this.filterModalEl?.querySelector('#deviceChecklist');
    if (!checklist) return;
    if (this.params.enhancedFilters) {
      // The search combines with the quick filter and the range.
      this.applyChecklistVisibility();
      return;
    }

    const items = checklist.querySelectorAll('.check-item');
    const lowerTerm = term.toLowerCase();

    items.forEach((item) => {
      const text = item.querySelector('span')?.textContent?.toLowerCase() || '';
      (item as HTMLElement).style.display = text.includes(lowerTerm) ? '' : 'none';
    });
  }

  private selectAllDevices(): void {
    const checklist = this.filterModalEl?.querySelector('#deviceChecklist');
    checklist?.querySelectorAll('.check-item').forEach((item) => {
      const checkbox = item.querySelector('input[type="checkbox"]') as HTMLInputElement;
      if (checkbox && (item as HTMLElement).style.display !== 'none') {
        checkbox.checked = true;
        item.classList.add('selected');
      }
    });
  }

  private clearAllDevices(): void {
    const checklist = this.filterModalEl?.querySelector('#deviceChecklist');
    checklist?.querySelectorAll('.check-item').forEach((item) => {
      const checkbox = item.querySelector('input[type="checkbox"]') as HTMLInputElement;
      if (checkbox) {
        checkbox.checked = false;
        item.classList.remove('selected');
      }
    });
  }

  private applySelectedFilters(): void {
    const checklist = this.filterModalEl?.querySelector('#deviceChecklist');
    if (!checklist) return;

    if (this.params.enhancedFilters) {
      // Only rows that are checked AND still visible (quick filter, search, range) — the grid
      // shows what was filtered. Nothing left, or everything, means no device filter.
      const ids = this.visibleCheckItems()
        .filter((item) => item.classList.contains('selected'))
        .map((item) => item.dataset.deviceId || '')
        .filter(Boolean);
      const totalRows = checklist.querySelectorAll('.check-item').length;
      this.controller.setSelectedDeviceIds(ids.length === 0 || ids.length === totalRows ? [] : ids);
      const mode = normalizeAlarmFilterMode(
        this.filterModalEl?.querySelector<HTMLSelectElement>('#alarmFilterSelect')?.value
      );
      if (mode !== this.controller.getAlarmFilter()) {
        this.controller.setAlarmFilter(mode);
        this.announceAlarmFilter(mode);
      }
      return;
    }

    const selectedIds: string[] = [];
    checklist.querySelectorAll('.check-item.selected').forEach((item) => {
      const id = (item as HTMLElement).dataset.deviceId;
      if (id) selectedIds.push(id);
    });

    // If all are selected, clear the filter (show all)
    const totalItems = checklist.querySelectorAll('.check-item').length;
    if (selectedIds.length === totalItems) {
      this.controller.setSelectedDeviceIds([]);
    } else {
      this.controller.setSelectedDeviceIds(selectedIds);
    }
  }

  // =========================================================================
  // Card Rendering
  // =========================================================================

  renderCards(): void {
    if (!this.shopsListEl) return;

    const devices = this.controller.getFilteredDevices();
    this.log('renderCards:', devices.length, 'devices');

    // Clear existing cards
    this.destroyCards();
    this.shopsListEl.innerHTML = '';

    if (devices.length === 0) {
      this.shopsListEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📭</div>
          <div class="empty-state-title">Nenhum dispositivo encontrado</div>
          <div class="empty-state-text">Tente ajustar os filtros ou aguarde os dados carregarem.</div>
        </div>
      `;
      return;
    }

    // Check if MyIOLibrary.renderCardComponentV5 is available
    const MyIOLibrary = (
      window as unknown as { MyIOLibrary?: { renderCardComponentV5?: (opts: unknown) => CardInstance } }
    ).MyIOLibrary;

    // Profile-driven entity (only with a descriptor; without one the device goes in as it is).
    const descriptor = this.descriptor;
    const entityCtx = descriptor
      ? {
          descriptor,
          domainMap: this.params.domainMap,
          idealRange: this.params.getIdealRange?.() || null,
          readings: isInstantDomain(descriptor)
            ? summarizeReadings(devices as Array<TelemetryDevice & Record<string, unknown>>)
            : null,
        }
      : null;

    if (MyIOLibrary?.renderCardComponentV5) {
      devices.forEach((device) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'card-wrapper';
        wrapper.dataset.entityId = device.entityId;
        // Keys the badge refreshers resolve counts by (alarms: GCDR device id; tickets: identifier).
        if (device.gcdrDeviceId) wrapper.dataset.gcdrDeviceId = device.gcdrDeviceId;
        if (device.deviceIdentifier) wrapper.dataset.deviceIdentifier = device.deviceIdentifier;
        if (device.labelOrName) wrapper.dataset.label = device.labelOrName;
        this.shopsListEl!.appendChild(wrapper);

        try {
          const $card = MyIOLibrary.renderCardComponentV5({
            entityObject: entityCtx
              ? buildGridCardEntity(device as TelemetryDevice & Record<string, unknown>, entityCtx)
              : device,
            useNewComponents: true,
            enableSelection: this.params.enableSelection ?? true,
            enableDragDrop: this.params.enableDragDrop ?? false,
            showEnergyRangeTooltip: false,
            showPercentageTooltip: false,
            showTempComparisonTooltip: false,
            showTempRangeTooltip: false,
            // With a built entity the callbacks hand back the grid's own device (the entity is
            // a display shape: upper-cased label, 'N/A' placeholders).
            handleActionDashboard: (entity: TelemetryDevice) => {
              this.params.onCardAction?.('dashboard', entityCtx ? device : entity);
            },
            handleActionReport: (entity: TelemetryDevice) => {
              this.params.onCardAction?.('report', entityCtx ? device : entity);
            },
            handleActionSettings: (entity: TelemetryDevice) => {
              this.params.onCardAction?.('settings', entityCtx ? device : entity);
            },
            handleSelect: (_checked: boolean, _entity: TelemetryDevice) => {
              // Selection handled externally
            },
            handleClickCard: (entity: TelemetryDevice) => {
              this.log('Card clicked:', entity.labelOrName);
            },
          });

          // $card is jQuery-like object, [0] gets the DOM element
          const cardElement = $card?.[0] as HTMLElement | undefined;
          if (cardElement) {
            wrapper.appendChild(cardElement);
            this.cardInstances.set(device.entityId, $card);

            // RFC-0183: Inject alarm badge if device has active alarms
            const count = this.alarmCountFor(device.gcdrDeviceId);
            if (count > 0) {
              wrapper.appendChild(this._createAlarmBadge(count));
            }

            // RFC-0198: Inject ticket badge if device has open FreshDesk tickets
            const tso = (window as unknown as { TicketServiceOrchestrator?: {
              getTicketCountForDevice: (id: string) => number;
            } }).TicketServiceOrchestrator;
            if (tso && device.deviceIdentifier) {
              const ticketCount = tso.getTicketCountForDevice(device.deviceIdentifier);
              if (ticketCount > 0) {
                wrapper.appendChild(this._createTicketBadge(ticketCount));
              }
            }

            if (this.params.annotationBadges) this._setAnnotationBadges(wrapper, device);
            // Extension point (incident / work-order badges of orchestrators unknown here).
            try {
              this.params.decorateCard?.(wrapper, device);
            } catch (err) {
              this.log('decorateCard failed:', device.labelOrName, err);
            }

          } else {
            this.log('Card element not found for:', device.labelOrName);
            wrapper.innerHTML = this.buildFallbackCard(device);
          }
        } catch (err) {
          this.log('Error rendering card:', device.labelOrName, err);
          wrapper.innerHTML = this.buildFallbackCard(device);
        }
      });
    } else {
      // Fallback: Simple card rendering
      this.log('MyIOLibrary.renderCardComponentV5 not available, using fallback');
      devices.forEach((device) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'card-wrapper';
        wrapper.innerHTML = this.buildFallbackCard(device);
        this.shopsListEl!.appendChild(wrapper);
      });
    }
  }

  private buildFallbackCard(device: TelemetryDevice): string {
    const fixed = DOMAIN_CONFIG[this.controller.getDomain()];
    const config = {
      unit: this.unitText(),
      formatValue: (v: number | null) =>
        this.descriptor || !fixed ? formatDomainValue(v, this.descriptor, { withUnit: false }) : fixed.formatValue(v),
    };
    const value = config.formatValue(device.val);
    const perc = device.perc?.toFixed(1) || '0.0';

    return `
      <div style="
        background: var(--card);
        border: 1px solid var(--bd);
        border-radius: 12px;
        padding: 16px;
        width: 100%;
        box-shadow: var(--shadow);
      ">
        <div style="font-weight: 700; color: var(--ink-1); margin-bottom: 8px;">
          ${device.labelOrName || device.name || device.deviceIdentifier}
        </div>
        <div style="font-size: 20px; font-weight: 800; color: var(--brand);">
          ${value} ${config.unit}
        </div>
        <div style="font-size: 12px; color: var(--ink-2);">
          ${perc}% do total
        </div>
      </div>
    `;
  }

  private destroyCards(): void {
    this.cardInstances.forEach((instance) => {
      instance.destroy?.();
    });
    this.cardInstances.clear();
  }

  // =========================================================================
  // Stats Update
  // =========================================================================

  private updateStats(): void {
    const stats = this.controller.getStats();
    const config = DOMAIN_CONFIG[this.controller.getDomain()];
    // A group switched off by the group filter counts nothing (v-5.2.0 parity).
    const count = this.groupActive ? stats.filteredCount : 0;
    const total = this.groupActive ? stats.totalConsumption : 0;

    if (this.shopsCountEl) {
      this.shopsCountEl.textContent = `(${count})`;
    }

    if (this.shopsTotalEl) {
      this.shopsTotalEl.textContent =
        this.descriptor || !config
          ? formatGridTotal(total, count, this.descriptor)
          : `${config.formatValue(total)} ${config.unit}`;
    }
  }

  // =========================================================================
  // RFC-0105 / RFC-0203: annotation indicator
  // =========================================================================

  private _setAnnotationBadges(wrapper: HTMLElement, device: { entityId: string; labelOrName?: string }): void {
    const w = window as unknown as {
      AnnotationServiceOrchestrator?: { getByDevice?: (id: string) => { annotations?: unknown[] } | null };
      MyIOLibrary?: { InfoTooltip?: AnnotationBadgeOptions['tooltip'] };
    };
    const annotations = w.AnnotationServiceOrchestrator?.getByDevice?.(device.entityId)?.annotations || [];
    setAnnotationBadges(wrapper, annotations as CardAnnotation[], {
      deviceLabel: device.labelOrName,
      tooltip: w.MyIOLibrary?.InfoTooltip || null,
    });
  }

  /** Annotations loaded / changed after the cards rendered: update the indicators in place. */
  private _refreshAnnotationBadges(): void {
    this.root.querySelectorAll<HTMLElement>('.card-wrapper[data-entity-id]').forEach((wrapper) => {
      const entityId = wrapper.dataset.entityId || '';
      if (!entityId) return;
      this._setAnnotationBadges(wrapper, { entityId, labelOrName: wrapper.dataset.label });
    });
  }

  // =========================================================================
  // Public Methods
  // =========================================================================

  refresh(): void {
    this.renderCards();
    this.updateStats();
  }

  applyThemeMode(mode: ThemeMode): void {
    this.root.setAttribute('data-theme', mode);
  }

  applyDomainTheme(domain: TelemetryDomain): void {
    this.root.setAttribute('data-domain', domain);
  }

  applyContextAttribute(context: TelemetryContext): void {
    this.root.setAttribute('data-context', context);
  }

  updateLabel(label: string): void {
    const labelEl = this.root.querySelector('#labelWidgetId');
    if (labelEl) {
      labelEl.textContent = label;
    }
  }

  showLoading(show: boolean, message?: string): void {
    if (this.loadingOverlayEl) {
      this.loadingOverlayEl.classList.toggle('hidden', !show);
      const textEl = this.loadingOverlayEl.querySelector('#loadingText');
      if (textEl && message) {
        textEl.textContent = message;
      }
    }
  }

  // =========================================================================
  // RFC-0183: Alarm Badge
  // =========================================================================

  private _createAlarmBadge(count: number): HTMLElement {
    this._injectAlarmBadgeStyles();
    const badge = document.createElement('div');
    badge.className = 'myio-alarm-badge';
    badge.title = `${count} alarme${count !== 1 ? 's' : ''} ativo${count !== 1 ? 's' : ''}`;
    badge.innerHTML = `
      <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" aria-hidden="true">
        <path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6V11c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/>
      </svg>
      <span>${count > 99 ? '99+' : count}</span>
    `;
    return badge;
  }

  private _injectAlarmBadgeStyles(): void {
    if (this._alarmBadgeStylesInjected) return;
    this._alarmBadgeStylesInjected = true;
    if (document.getElementById('myio-alarm-badge-styles')) return;
    const s = document.createElement('style');
    s.id = 'myio-alarm-badge-styles';
    s.textContent = `
      .myio-alarm-badge {
        position: absolute;
        top: 6px;
        left: 6px;
        background: #dc2626;
        color: #fff;
        border-radius: 10px;
        padding: 2px 5px;
        font-size: 10px;
        font-weight: 700;
        display: flex;
        align-items: center;
        gap: 2px;
        z-index: 10;
        pointer-events: none;
        line-height: 1.3;
      }
    `;
    document.head.appendChild(s);
  }

  // =========================================================================
  // RFC-0198: Ticket Badge
  // =========================================================================

  private _createTicketBadge(count: number): HTMLElement {
    this._injectTicketBadgeStyles();
    const badge = document.createElement('div');
    badge.className = 'myio-ticket-badge';
    badge.title = `${count} chamado${count !== 1 ? 's' : ''} aberto${count !== 1 ? 's' : ''}`;
    badge.innerHTML = `
      <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" aria-hidden="true">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
      <span>${count > 99 ? '99+' : count}</span>
    `;
    return badge;
  }

  private _injectTicketBadgeStyles(): void {
    if (this._ticketBadgeStylesInjected) return;
    this._ticketBadgeStylesInjected = true;
    if (document.getElementById('myio-ticket-badge-styles')) return;
    const s = document.createElement('style');
    s.id = 'myio-ticket-badge-styles';
    s.textContent = `
      .myio-ticket-badge {
        position: absolute;
        bottom: 6px;
        left: 6px;
        background: #f59e0b;
        color: #fff;
        border-radius: 10px;
        padding: 2px 5px;
        font-size: 10px;
        font-weight: 700;
        display: flex;
        align-items: center;
        gap: 2px;
        z-index: 10;
        pointer-events: none;
        line-height: 1.3;
      }
    `;
    document.head.appendChild(s);
  }

  /**
   * RFC-0198: Called on myio:tickets-ready — refreshes ticket badge counts on all visible
   * card wrappers without re-rendering the grid.
   */
  private _refreshTicketBadges(): void {
    const tso = (
      window as unknown as { TicketServiceOrchestrator?: {
        getTicketCountForDevice: (id: string) => number;
      } }
    ).TicketServiceOrchestrator;
    if (!tso) return;

    const wrappers = this.root.querySelectorAll<HTMLElement>('[data-entity-id]');
    wrappers.forEach((wrapper) => {
      const identifier = wrapper.getAttribute('data-device-identifier') ?? '';
      if (!identifier) return;

      const count = tso.getTicketCountForDevice(identifier);

      // Remove existing badge
      wrapper.querySelector('.myio-ticket-badge')?.remove();

      if (count > 0) {
        wrapper.appendChild(this._createTicketBadge(count));
      }
    });
  }

  /**
   * RFC-0183: Called on myio:alarms-updated — refreshes alarm badge counts on all visible card
   * wrappers without re-rendering the grid.
   */
  private _refreshAlarmBadges(): void {
    const aso = (
      window as unknown as { AlarmServiceOrchestrator?: {
        getAlarmCountForDevice: (id: string) => number;
      } }
    ).AlarmServiceOrchestrator;
    if (!aso) return;

    const wrappers = this.root.querySelectorAll<HTMLElement>('[data-entity-id]');
    wrappers.forEach((wrapper) => {
      const gcdrDeviceId = wrapper.getAttribute('data-gcdr-device-id') ?? '';
      if (!gcdrDeviceId) return;

      const count = this.alarmCountFor(gcdrDeviceId);
      wrapper.querySelector('.myio-alarm-badge')?.remove();
      if (count > 0) {
        wrapper.appendChild(this._createAlarmBadge(count));
      }
    });
  }

  destroy(): void {
    this.log('destroy');
    for (const off of this.columnSummaryCleanups.splice(0)) off();
    window.removeEventListener('myio:theme-change', this.onThemeChange);
    window.removeEventListener('myio:tickets-ready', this.onTicketsReady);
    window.removeEventListener('myio:alarms-updated', this.onAlarmsUpdated);
    window.removeEventListener('myio:global-alarm-filter', this.onGlobalAlarmFilter);
    window.removeEventListener('myio:offline-alarms-toggle', this.onAlarmsUpdated);
    window.removeEventListener('myio:group-filter-changed', this.onGroupFilterChanged);
    ANNOTATION_EVENTS.forEach((t) => window.removeEventListener(t, this.onAnnotationsChanged));
    this.destroyCards();
    // Remove modal from body if it was moved there
    this.filterModalEl?.remove();
    this.root.remove();
  }

  getElement(): HTMLElement {
    return this.root;
  }

  private toggleMaximize(): void {
    this.isMaximized = !this.isMaximized;

    if (this.isMaximized) {
      this.originalParent = this.root.parentElement;
      this.originalNextSibling = this.root.nextSibling;
      document.body.appendChild(this.root);
      this.root.classList.add('maximized');
    } else {
      this.root.classList.remove('maximized');
      if (this.originalParent) {
        if (this.originalNextSibling) {
          this.originalParent.insertBefore(this.root, this.originalNextSibling);
        } else {
          this.originalParent.appendChild(this.root);
        }
      }
    }

    // Update icon
    const icon = this.isMaximized
      ? '<path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/>'
      : '<path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/>';
    this.maximizeBtnEl!.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18">${icon}</svg>`;
  }
}
