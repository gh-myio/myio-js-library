/**
 * RFC-0148: TelemetryInfoShopping View
 * Renders category cards and pie chart
 * All class names use tis- prefix to avoid conflicts
 */

import {
  TelemetryDomain,
  ThemeMode,
  EnergySummary,
  WaterSummary,
  EnergyState,
  WaterState,
  TelemetryInfoShoppingParams,
  ChartColors,
  DEFAULT_CHART_COLORS,
  ENERGY_CATEGORY_CONFIG,
  WATER_CATEGORY_CONFIG,
  TOTAL_CARD_TOOLTIP,
  formatEnergy,
  formatWater,
  formatPercentage,
  CategoryType,
  GenericColumnSummary,
  GenericColumnDevices,
  GenericColumn,
  InfoAlarmFilterMode,
  InfoGroupDragPayload,
  InfoTooltipLike,
  InfoExporter,
  INFO_GROUP_DRAG_MIME,
} from './types';
import { injectStyles } from './styles';
import {
  computeInfoBreakdown,
  InfoBreakdownEntry,
  InfoBreakdownResult,
  InfoGroupFilter,
  INFO_RESIDUAL_KEY,
} from './breakdown';
import {
  buildInfoExportFooter,
  buildInfoGroupTooltipContent,
  infoDeviceLabel,
  infoDeviceValue,
  injectInfoTooltipPartsCss,
  toInfoExportRows,
  InfoColumnDevice,
  InfoExportFormat,
} from './groupTooltip';
import { InfoTooltip } from '../../utils/tooltips/InfoTooltip';
import { exportGridCsv, exportGridXls, exportGridPdf } from '../telemetry-grid-shopping/export';
import type { TelemetryDevice } from '../telemetry-grid-shopping/types';

let infoViewSeq = 0;
const TOTAL_KEY = 'total';
/** `data-tip` of the (i) beside the panel title: every column at a glance. */
const SUMMARY_KEY = '__summary';

// Chart.js type (loaded externally)
type ChartInstance = {
  data: { labels: string[]; datasets: { data: number[]; backgroundColor: string[] }[] };
  update: () => void;
  destroy: () => void;
};

type ChartConstructor = new (
  ctx: CanvasRenderingContext2D,
  config: {
    type: string;
    data: {
      labels: string[];
      datasets: { data: number[]; backgroundColor: string[]; borderWidth?: number }[];
    };
    options: Record<string, unknown>;
  }
) => ChartInstance;

export class TelemetryInfoShoppingView {
  private root: HTMLElement;
  private params: TelemetryInfoShoppingParams;
  private domain: TelemetryDomain;
  private themeMode: ThemeMode;
  private debugActive: boolean;
  private chartColors: ChartColors;

  // State
  private energyState: EnergyState | null = null;
  private waterState: WaterState | null = null;
  // Agnostic mode: per-column totals (keyed by the tree column key). Set when params.columns is given.
  private genericSummary: GenericColumnSummary | null = null;
  // Agnostic mode, v-5.2.0 parity: devices per column, RFC-0196 group filter, last breakdown.
  private genericDevices: GenericColumnDevices = {};
  private groupFilter: InfoGroupFilter = {};
  private breakdownResult: InfoBreakdownResult | null = null;
  private readonly uid = `tis-${++infoViewSeq}`;
  private cleanups: Array<() => void> = [];

  // Fallback palette for the generic pie chart (when no per-category chartColors apply).
  private static GENERIC_PALETTE = ['#7c3aed', '#2563eb', '#059669', '#d97706', '#dc2626', '#0891b2', '#9333ea', '#65a30d'];

  // Chart instances
  private mainChart: ChartInstance | null = null;
  private modalChart: ChartInstance | null = null;
  private modalOpen = false;
  private chartInitRetries = 0;
  private maxChartInitRetries = 10;

  // DOM references
  private modalEl: HTMLElement | null = null;
  private maximizeBtnEl: HTMLElement | null = null;

  // Maximize state
  private isMaximized = false;
  private originalParent: HTMLElement | null = null;
  private originalNextSibling: Node | null = null;

  constructor(params: TelemetryInfoShoppingParams) {
    this.params = params;
    this.domain = params.domain;
    this.themeMode = params.themeMode || 'light';
    this.debugActive = params.debugActive || false;
    this.chartColors = { ...DEFAULT_CHART_COLORS, ...params.chartColors };
    this.root = this.createRoot();
  }

  private log(...args: unknown[]): void {
    if (this.debugActive) {
      console.log('[TelemetryInfoShoppingView]', ...args);
    }
  }

  // =========================================================================
  // Render
  // =========================================================================

  render(): HTMLElement {
    injectStyles(this.root);
    this.root.innerHTML = this.buildHTML();
    this.cacheElements();
    this.bindEvents();
    this.bindGenericEvents();
    this.renderMaximizeButton();
    // Defer chart init to ensure container has dimensions
    // Use longer delay to ensure DOM is fully rendered
    requestAnimationFrame(() => {
      setTimeout(() => {
        this.log('Starting chart initialization after render...');
        this.initCharts();
      }, 300);
    });
    return this.root;
  }

  private createRoot(): HTMLElement {
    const root = document.createElement('div');
    root.className = 'telemetry-info-root';
    root.setAttribute('data-theme', this.themeMode);
    root.setAttribute('data-domain', this.domain);
    return root;
  }

  /** Agnostic mode: render one card per tree column instead of the fixed energy/water categories. */
  private get isGeneric(): boolean {
    return !!(this.params.columns && this.params.columns.length);
  }
  /** Unit for the generic formatter (default per domain). */
  private get unit(): string {
    return this.params.unit || (this.domain === 'water' ? 'm³' : this.domain === 'temperature' ? '°C' : 'kWh');
  }
  private formatGeneric(value: number): string {
    const v = Number(value) || 0;
    return `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${this.unit}`;
  }

  private buildHTML(): string {
    const title =
      this.params.labelWidget ||
      (this.isGeneric
        ? `Informações de ${this.domain.charAt(0).toUpperCase()}${this.domain.slice(1)}`
        : this.domain === 'energy'
          ? 'Informações de Energia'
          : 'Informações de Água');

    return `
      <header class="tis-header">
        <h2 class="tis-title" id="infoTitleHeader"><span id="infoTitleText">${title}</span>${
          this.isGeneric && this.params.deviceTooltips
            ? `<span class="tis-tooltip tis-tooltip-trigger tis-title-info" data-tip="${SUMMARY_KEY}" role="button" tabindex="0" aria-label="Resumo">ℹ️</span>`
            : ''
        }</h2>
        ${
          this.params.showExpandButton !== false
            ? `
        <button class="tis-btn-expand" id="btnExpandModal" title="Expandir visualização">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>
          </svg>
        </button>
        `
            : ''
        }
      </header>
      ${
        this.isGeneric && this.params.alarmFilterBanner
          ? `<div class="tis-alarm-banner tis-hidden" id="tisAlarmFilterBanner" role="status">
        <span>🔔</span><span id="tisAlarmFilterBannerText"></span>
      </div>`
          : ''
      }

      <div class="tis-grid" id="infoGrid">
        ${this.isGeneric ? this.buildGenericCards() : this.domain === 'energy' ? this.buildEnergyCards() : this.buildWaterCards()}
        ${this.params.showChart !== false ? this.buildChartCard() : ''}
      </div>

      ${this.buildModalHTML()}
    `;
  }

  /** One card per tree column + a Total card. Values filled by setColumnsData(). */
  private buildGenericCards(): string {
    const cols = this.params.columns || [];
    const rule = this.boundBreakdown;
    const groupAttrs = (c: GenericColumn) =>
      `${this.params.enableGroupFilter || this.params.enableGroupDrag ? ` data-group="${c.key}"` : ''}${
        this.params.enableGroupDrag ? ' draggable="true"' : ''
      }`;
    const colCards = cols
      .map((c) => {
        const isRef = c.key === rule?.referenceKey;
        const hint = isRef
          ? `Medição de referência (100%) de "${c.label}".`
          : this.isInstant
            ? `Média das leituras da coluna "${c.label}".`
            : `Consumo total da coluna "${c.label}".`;
        return `
      <div class="tis-card${isRef ? ' tis-reference-card' : ''}${this.params.enableGroupFilter ? ' tis-card--filterable' : ''}" data-category="${c.key}"${groupAttrs(c)}>
        <div class="tis-card-header">
          <span class="tis-card-icon">${c.icon || (isRef ? '📥' : '📦')}</span>
          <h3 class="tis-card-title">${c.label}</h3>
          ${this.genericTooltipSpan(c.key, hint)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="gen__${c.key}">${this.formatGeneric(0)}</span>
            <span class="tis-stat-perc" id="genperc__${c.key}">${isRef ? '(100%)' : '(0%)'}</span>
          </div>
        </div>
      </div>`;
      })
      .join('');

    const residualCard = rule?.residual
      ? `
      <div class="tis-card tis-residual-card" data-category="${rule.residual.key}">
        <div class="tis-card-header">
          <span class="tis-card-icon">${rule.residual.icon}</span>
          <h3 class="tis-card-title">${rule.residual.label}</h3>
          ${this.genericTooltipSpan(rule.residual.key, this.residualFormula())}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="gen__${rule.residual.key}">${this.formatGeneric(0)}</span>
            <span class="tis-stat-perc" id="genperc__${rule.residual.key}">(0%)</span>
          </div>
        </div>
      </div>`
      : '';

    return `
      ${colCards}
      ${residualCard}
      <div class="tis-card tis-total-card" data-category="${TOTAL_KEY}">
        <div class="tis-card-header">
          <span class="tis-card-icon">📊</span>
          <h3 class="tis-card-title">${this.totalCardTitle()}</h3>
          ${this.genericTooltipSpan(TOTAL_KEY, this.isInstant ? 'Média de todas as leituras.' : TOTAL_CARD_TOOLTIP)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="gen__total">${this.formatGeneric(0)}</span>
            <span class="tis-stat-perc" id="genperc__total">${this.isInstant ? '' : '(100%)'}</span>
          </div>
        </div>
      </div>
    `;
  }

  /** Breakdown rule, only while its reference column exists and the domain accumulates. */
  private get boundBreakdown() {
    const b = this.params.breakdown;
    if (!b || this.isInstant) return null;
    return (this.params.columns || []).some((c) => c.key === b.referenceKey) ? b : null;
  }
  private get isInstant(): boolean {
    return this.params.measureKind === 'instant';
  }
  private totalCardTitle(): string {
    if (this.isInstant) return 'Média Geral';
    return this.boundBreakdown ? 'Total dos Grupos' : 'Total';
  }
  private columnLabel(key: string): string {
    return (this.params.columns || []).find((c) => c.key === key)?.label || key;
  }
  /** "Entrada − (A + B)" with the labels of the tree. */
  private residualFormula(): string {
    const rule = this.boundBreakdown;
    if (!rule) return '';
    const parts = (this.params.columns || []).filter((c) => c.key !== rule.referenceKey).map((c) => c.label);
    return `${this.columnLabel(rule.referenceKey)} − (${parts.join(' + ')})`;
  }
  /** (i) of a generic card: InfoTooltip trigger when `deviceTooltips`, else the plain title. */
  private genericTooltipSpan(key: string, hint: string): string {
    if (!this.params.deviceTooltips) return this.tooltipSpan(hint);
    return `<span class="tis-tooltip tis-tooltip-trigger" data-tip="${key}">ℹ️</span>`;
  }

  private buildEnergyCards(): string {
    const config = ENERGY_CATEGORY_CONFIG;

    return `
      <div class="tis-card tis-entrada-card" data-category="entrada">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.entrada.icon}</span>
          <h3 class="tis-card-title">${config.entrada.label}</h3>
          ${this.tooltipSpan(config.entrada.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="entradaTotal">0,00 kWh</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-lojas-card" data-category="lojas">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.lojas.icon}</span>
          <h3 class="tis-card-title">${config.lojas.label}</h3>
          ${this.tooltipSpan(config.lojas.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="lojasTotal">0,00 kWh</span>
            <span class="tis-stat-perc" id="lojasPerc">(0%)</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-climatizacao-card" data-category="climatizacao">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.climatizacao.icon}</span>
          <h3 class="tis-card-title">${config.climatizacao.label}</h3>
          ${this.tooltipSpan(config.climatizacao.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="climatizacaoTotal">0,00 kWh</span>
            <span class="tis-stat-perc" id="climatizacaoPerc">(0%)</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-elevadores-card" data-category="elevadores">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.elevadores.icon}</span>
          <h3 class="tis-card-title">${config.elevadores.label}</h3>
          ${this.tooltipSpan(config.elevadores.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="elevadoresTotal">0,00 kWh</span>
            <span class="tis-stat-perc" id="elevadoresPerc">(0%)</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-escadas-card" data-category="escadasRolantes">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.escadasRolantes.icon}</span>
          <h3 class="tis-card-title">${config.escadasRolantes.label}</h3>
          ${this.tooltipSpan(config.escadasRolantes.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="escadasRolantesTotal">0,00 kWh</span>
            <span class="tis-stat-perc" id="escadasRolantesPerc">(0%)</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-outros-card" data-category="outros">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.outros.icon}</span>
          <h3 class="tis-card-title">${config.outros.label}</h3>
          ${this.tooltipSpan(config.outros.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="outrosTotal">0,00 kWh</span>
            <span class="tis-stat-perc" id="outrosPerc">(0%)</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-area-comum-card" data-category="areaComum">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.areaComum.icon}</span>
          <h3 class="tis-card-title">${config.areaComum.label}</h3>
          ${this.tooltipSpan(config.areaComum.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="areaComumTotal">0,00 kWh</span>
            <span class="tis-stat-perc" id="areaComumPerc">(0%)</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-total-card" data-category="total">
        <div class="tis-card-header">
          <span class="tis-card-icon">📊</span>
          <h3 class="tis-card-title">Total Consumidores</h3>
          ${this.tooltipSpan(TOTAL_CARD_TOOLTIP)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="consumidoresTotal">0,00 kWh</span>
            <span class="tis-stat-perc" id="consumidoresPerc">(100%)</span>
          </div>
        </div>
      </div>
    `;
  }

  // RFC-0211-info: single helper so every metric card renders the (i) MyIO tooltip
  // consistently (ported from v-5.2.0 TELEMETRY_INFO where (i) is on practically every metric).
  private tooltipSpan(tooltip?: string): string {
    if (!tooltip) return '';
    const safe = String(tooltip).replace(/"/g, '&quot;');
    return `<span class="tis-tooltip" title="${safe}">ℹ️</span>`;
  }

  private buildWaterCards(): string {
    const config = WATER_CATEGORY_CONFIG;

    return `
      <div class="tis-card tis-entrada-card" data-category="entrada">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.entrada.icon}</span>
          <h3 class="tis-card-title">${config.entrada.label}</h3>
          ${this.tooltipSpan(config.entrada.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="entradaTotal">0,000 m³</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-lojas-card" data-category="lojas">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.lojas.icon}</span>
          <h3 class="tis-card-title">${config.lojas.label}</h3>
          ${this.tooltipSpan(config.lojas.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="lojasTotal">0,000 m³</span>
            <span class="tis-stat-perc" id="lojasPerc">(0%)</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-banheiros-card" data-category="banheiros">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.banheiros.icon}</span>
          <h3 class="tis-card-title">${config.banheiros.label}</h3>
          ${this.tooltipSpan(config.banheiros.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="banheirosTotal">0,000 m³</span>
            <span class="tis-stat-perc" id="banheirosPerc">(0%)</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-area-comum-card" data-category="areaComum">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.areaComum.icon}</span>
          <h3 class="tis-card-title">${config.areaComum.label}</h3>
          ${this.tooltipSpan(config.areaComum.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="areaComumTotal">0,000 m³</span>
            <span class="tis-stat-perc" id="areaComumPerc">(0%)</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-nao-mapeados-card" data-category="pontosNaoMapeados">
        <div class="tis-card-header">
          <span class="tis-card-icon">${config.pontosNaoMapeados.icon}</span>
          <h3 class="tis-card-title">${config.pontosNaoMapeados.label}</h3>
          ${this.tooltipSpan(config.pontosNaoMapeados.tooltip)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="pontosNaoMapeadosTotal">0,000 m³</span>
            <span class="tis-stat-perc" id="pontosNaoMapeadosPerc">(0%)</span>
          </div>
        </div>
      </div>

      <div class="tis-card tis-total-card" data-category="total">
        <div class="tis-card-header">
          <span class="tis-card-icon">📊</span>
          <h3 class="tis-card-title">Total</h3>
          ${this.tooltipSpan(TOTAL_CARD_TOOLTIP)}
        </div>
        <div class="tis-card-body">
          <div class="tis-stat-row tis-main-stat">
            <span class="tis-stat-value" id="consumidoresTotal">0,000 m³</span>
            <span class="tis-stat-perc" id="consumidoresPerc">(100%)</span>
          </div>
        </div>
      </div>
    `;
  }

  private buildChartCard(): string {
    return `
      <div class="tis-card tis-chart-card">
        <div class="tis-card-header">
          <h3 class="tis-card-title">${this.isGeneric && this.isInstant ? 'Distribuição de Dispositivos' : 'Distribuição de Consumo'}</h3>
        </div>
        <div class="tis-card-body">
          <div class="tis-chart-container">
            <canvas id="consumptionPieChart" width="150" height="150" style="max-width: 150px; max-height: 150px;"></canvas>
          </div>
          <div class="tis-chart-legend" id="chartLegend"></div>
        </div>
      </div>
    `;
  }

  private buildModalHTML(): string {
    const title = this.isGeneric
      ? this.isInstant
        ? 'Distribuição de Dispositivos'
        : 'Distribuição de Consumo'
      : this.domain === 'energy'
        ? 'Distribuição de Consumo de Energia'
        : 'Distribuição de Consumo de Água';

    return `
      <div class="tis-modal-overlay tis-hidden" id="modalExpanded">
        <div class="tis-modal-container">
          <button class="tis-btn-close" id="btnCloseModal" title="Fechar">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>

          <div class="tis-modal-body">
            <h2 class="tis-modal-title" id="modalTitleHeader">${title}</h2>

            <div class="tis-modal-chart-container">
              <div class="tis-modal-chart-wrapper">
                <canvas id="modalConsumptionPieChart"></canvas>
              </div>
            </div>

            <div class="tis-modal-legend" id="modalChartLegend"></div>
          </div>
        </div>
      </div>
    `;
  }

  private cacheElements(): void {
    this.modalEl = this.root.querySelector('#modalExpanded');
  }

  private bindEvents(): void {
    // Listen for global theme changes
    window.addEventListener('myio:theme-change', ((e: CustomEvent<{ mode: 'light' | 'dark' }>) => {
      this.setThemeMode(e.detail.mode);
    }) as EventListener);

    // Mouse events for maximize button visibility
    this.root.addEventListener('mousemove', this.handleMouseMove.bind(this));
    this.root.addEventListener('mouseleave', this.handleMouseLeave.bind(this));

    // Expand button (now triggers maximize instead of modal)
    const btnExpand = this.root.querySelector('#btnExpandModal');
    btnExpand?.addEventListener('click', () => this.toggleMaximize());

    // Close modal (keep for backwards compatibility)
    const btnClose = this.root.querySelector('#btnCloseModal');
    btnClose?.addEventListener('click', () => this.closeModal());

    // Modal backdrop click
    this.modalEl?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).classList.contains('tis-modal-overlay')) {
        this.closeModal();
      }
    });

    // Category cards click
    this.root.querySelectorAll('.tis-card[data-category]').forEach((card) => {
      card.addEventListener('click', () => {
        const category = (card as HTMLElement).dataset.category as CategoryType;
        this.params.onCategoryClick?.(category);
      });
    });
  }

  // =========================================================================
  // Charts
  // =========================================================================

  private initCharts(): void {
    const Chart = (window as unknown as { Chart?: ChartConstructor }).Chart;
    if (!Chart) {
      this.chartInitRetries++;
      if (this.chartInitRetries >= this.maxChartInitRetries) {
        console.warn('[TelemetryInfoShoppingView] Chart.js not available after max retries - pie chart will not render');
        return;
      }

      const retryDelay = Math.min(500 * this.chartInitRetries, 3000); // Progressive backoff up to 3s
      this.log(
        `Chart.js not available (retry ${this.chartInitRetries}/${this.maxChartInitRetries}) - will retry in ${retryDelay}ms`
      );
      setTimeout(() => this.initCharts(), retryDelay);
      return;
    }

    // Reset retry counter on success
    this.chartInitRetries = 0;
    this.log('Chart.js found, initializing charts...');

    // Main chart
    const mainCanvas = this.root.querySelector('#consumptionPieChart') as HTMLCanvasElement;
    if (!mainCanvas) {
      this.log('Main canvas not found');
      return;
    }

    // Ensure canvas has dimensions
    const container = mainCanvas.parentElement;
    if (container) {
      const rect = container.getBoundingClientRect();
      this.log('Chart container dimensions:', rect.width, rect.height);
      if (rect.width === 0 || rect.height === 0) {
        this.log('Container has no dimensions, retrying...');
        setTimeout(() => this.initCharts(), 200);
        return;
      }
    }

    // Destroy existing chart if any
    if (this.mainChart) {
      this.mainChart.destroy();
      this.mainChart = null;
    }

    const ctx = mainCanvas.getContext('2d');
    if (ctx) {
      this.log('Creating main chart with canvas:', mainCanvas.width, mainCanvas.height);
      try {
        this.mainChart = new Chart(ctx, {
          type: 'pie',
          data: {
            labels: ['Sem dados'],
            datasets: [
              {
                data: [1],
                backgroundColor: ['#e0e0e0'],
                borderWidth: 0,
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
                  label: (context: { label: string; parsed: number }) => {
                    const formatter = this.chartValueFormatter();
                    return `${context.label}: ${formatter(context.parsed)}`;
                  },
                },
              },
            },
          },
        });
        this.log('Main chart created successfully');
        // RFC-0211-info: chart init is deferred (~300ms + retries) and can finish AFTER
        // setEnergyData/setWaterData already ran. Those earlier refreshChart() calls were
        // no-ops because mainChart was null, leaving the chart stuck on the gray
        // "Sem dados" placeholder. Re-apply any state we already hold now that the chart exists.
        if (this.energyState || this.waterState || this.genericSummary) {
          this.log('Re-applying existing state to freshly created chart');
          this.refreshChart();
        }
      } catch (err) {
        console.error('[TelemetryInfoShoppingView] Error creating chart:', err);
      }
    } else {
      this.log('Could not get 2D context from canvas');
    }
  }

  private initModalChart(): void {
    const Chart = (window as unknown as { Chart?: ChartConstructor }).Chart;
    if (!Chart) {
      this.log('Chart.js not available for modal');
      return;
    }

    const modalCanvas = this.root.querySelector('#modalConsumptionPieChart') as HTMLCanvasElement;
    if (!modalCanvas) {
      this.log('Modal canvas not found');
      return;
    }

    // Destroy existing chart if any
    if (this.modalChart) {
      this.modalChart.destroy();
      this.modalChart = null;
    }

    const ctx = modalCanvas.getContext('2d');
    if (ctx) {
      this.log('Creating modal chart');
      this.modalChart = new Chart(ctx, {
        type: 'pie',
        data: {
          labels: [],
          datasets: [
            {
              data: [],
              backgroundColor: [],
              borderWidth: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (context: { label: string; parsed: number }) => {
                  const formatter = this.chartValueFormatter();
                  return `${context.label}: ${formatter(context.parsed)}`;
                },
              },
            },
          },
        },
      });
    }
  }

  /** Formatter of a pie slice / legend value (agnostic mode: the panel's own unit or a device count). */
  private chartValueFormatter(): (v: number) => string {
    if (this.isGeneric) {
      return this.isInstant ? (v) => this.countLabel(v) : (v) => this.formatGeneric(v);
    }
    return this.domain === 'energy' ? formatEnergy : formatWater;
  }

  refreshChart(): void {
    const chartData = this.getChartData();
    this.log('Refreshing chart with data:', chartData);

    if (this.mainChart) {
      this.mainChart.data.labels = chartData.labels;
      this.mainChart.data.datasets[0].data = chartData.values;
      this.mainChart.data.datasets[0].backgroundColor = chartData.colors;
      this.mainChart.update();
      this.log('Main chart updated');
    } else {
      this.log('Main chart not initialized yet');
    }

    if (this.modalChart) {
      this.modalChart.data.labels = chartData.labels;
      this.modalChart.data.datasets[0].data = chartData.values;
      this.modalChart.data.datasets[0].backgroundColor = chartData.colors;
      this.modalChart.update();
      this.log('Modal chart updated');
    }

    // Update legends
    this.updateLegend('chartLegend', chartData);
    this.updateLegend('modalChartLegend', chartData);
  }

  private getChartData(): { labels: string[]; values: number[]; colors: string[] } {
    const labels: string[] = [];
    const values: number[] = [];
    const colors: string[] = [];

    if (this.isGeneric && this.genericSummary) {
      const palette = TelemetryInfoShoppingView.GENERIC_PALETTE;
      if (this.isInstant) {
        // A reading is never summed: the pie shows how the devices spread over the columns.
        (this.params.columns || []).forEach((c, i) => {
          const n = this.groupFilter[c.key] === false ? 0 : this.instantStats(c.key).count;
          if (n > 0) {
            labels.push(c.label);
            values.push(n);
            colors.push(palette[i % palette.length]);
          }
        });
        return { labels, values, colors };
      }
      // The reference column is the whole, not a slice; filtered-out groups leave the pie.
      (this.breakdownResult?.entries || []).forEach((e, i) => {
        if (e.role === 'reference' || !e.active || !(e.total > 0)) return;
        labels.push(e.label);
        values.push(e.total);
        colors.push(e.role === 'residual' ? '#94a3b8' : palette[i % palette.length]);
      });
      return { labels, values, colors };
    }

    if (this.domain === 'energy' && this.energyState) {
      const state = this.energyState;
      const categories = [
        { key: 'climatizacao', data: state.consumidores.climatizacao },
        { key: 'elevadores', data: state.consumidores.elevadores },
        { key: 'escadasRolantes', data: state.consumidores.escadasRolantes },
        { key: 'lojas', data: state.consumidores.lojas },
        { key: 'outros', data: state.consumidores.outros },
        { key: 'areaComum', data: state.consumidores.areaComum },
      ] as const;

      categories.forEach(({ key, data }) => {
        if (data.total > 0) {
          const config = ENERGY_CATEGORY_CONFIG[key];
          labels.push(config.label);
          values.push(data.total);
          colors.push(this.chartColors[key]);
        }
      });
    } else if (this.domain === 'water' && this.waterState) {
      const state = this.waterState;
      const categories = [
        { key: 'lojas' as const, data: state.lojas },
        { key: 'banheiros' as const, data: state.banheiros },
        { key: 'areaComum' as const, data: state.areaComum },
        { key: 'pontosNaoMapeados' as const, data: state.pontosNaoMapeados },
      ];

      categories.forEach(({ key, data }) => {
        if (data.total > 0) {
          const config = WATER_CATEGORY_CONFIG[key];
          labels.push(config.label);
          values.push(data.total);
          colors.push(this.chartColors[key]);
        }
      });
    }

    return { labels, values, colors };
  }

  private updateLegend(
    elementId: string,
    chartData: { labels: string[]; values: number[]; colors: string[] }
  ): void {
    const legendEl = this.root.querySelector(`#${elementId}`);
    if (!legendEl) return;

    const formatter = this.chartValueFormatter();

    legendEl.innerHTML = chartData.labels
      .map(
        (label, i) => `
      <div class="tis-legend-item">
        <span class="tis-legend-color" style="background-color: ${chartData.colors[i]}"></span>
        <span class="tis-legend-label">${label}</span>
        <span class="tis-legend-value">${formatter(chartData.values[i])}</span>
      </div>
    `
      )
      .join('');
  }

  // =========================================================================
  // Data Methods
  // =========================================================================

  setEnergyData(summary: EnergySummary): void {
    this.log('setEnergyData:', summary);

    const entrada = summary.entrada?.total || 0;
    const lojas = summary.lojas?.total || 0;
    const climatizacao = summary.climatizacao?.total || 0;
    const elevadores = summary.elevadores?.total || 0;
    const escadasRolantes = summary.escadasRolantes?.total || 0;
    const outros = summary.outros?.total || 0;

    const totalConsumidores = lojas + climatizacao + elevadores + escadasRolantes + outros;
    const areaComum = Math.max(0, entrada - totalConsumidores);

    const calcPerc = (val: number) => (entrada > 0 ? (val / entrada) * 100 : 0);

    this.energyState = {
      entrada: { total: entrada, perc: 100 },
      consumidores: {
        climatizacao: { total: climatizacao, perc: calcPerc(climatizacao) },
        elevadores: { total: elevadores, perc: calcPerc(elevadores) },
        escadasRolantes: { total: escadasRolantes, perc: calcPerc(escadasRolantes) },
        lojas: { total: lojas, perc: calcPerc(lojas) },
        outros: { total: outros, perc: calcPerc(outros) },
        areaComum: { total: areaComum, perc: calcPerc(areaComum) },
        totalGeral: totalConsumidores + areaComum,
      },
      grandTotal: entrada,
    };

    this.updateEnergyUI();
    this.refreshChart();
  }

  /** Agnostic mode: per-column totals keyed by the tree column key (params.columns). */
  setColumnsData(summary: GenericColumnSummary, devicesByColumn?: GenericColumnDevices | null): void {
    this.log('setColumnsData:', summary);
    this.genericSummary = summary || {};
    if (devicesByColumn !== undefined) this.genericDevices = devicesByColumn || {};
    this.updateGenericUI();
    this.refreshChart();
  }

  private updateGenericUI(): void {
    if (!this.genericSummary) return;
    const cols = this.params.columns || [];
    if (this.isInstant) {
      this.breakdownResult = null;
      this.updateInstantUI(cols);
      return;
    }
    const result = computeInfoBreakdown(cols, this.genericSummary, this.boundBreakdown, this.groupFilter);
    this.breakdownResult = result;
    for (const e of result.entries) {
      this.updateElement(`#gen__${e.key}`, this.formatGeneric(e.total));
      this.updateElement(`#genperc__${e.key}`, e.perc === null ? '' : `(${formatPercentage(e.perc)})`);
      this.cardOf(e.key)?.classList.toggle('tis-card--inactive', !e.active);
    }
    this.updateElement('#gen__total', this.formatGeneric(result.activeTotal));
    this.updateElement('#genperc__total', result.activeTotal > 0 ? '(100%)' : '');
    this.renderResidualNote(result);
    this.renderValidation(result);
  }

  /** Instant domain: mean reading per column and device count instead of a share. */
  private updateInstantUI(cols: GenericColumn[]): void {
    let sum = 0;
    let n = 0;
    for (const c of cols) {
      const active = this.groupFilter[c.key] !== false;
      const s = this.instantStats(c.key);
      this.updateElement(`#gen__${c.key}`, s.mean === null ? '—' : this.formatGeneric(s.mean));
      this.updateElement(`#genperc__${c.key}`, `(${this.countLabel(s.count)})`);
      this.cardOf(c.key)?.classList.toggle('tis-card--inactive', !active);
      if (active && s.mean !== null) {
        sum += s.mean * s.readings;
        n += s.readings;
      }
    }
    this.updateElement('#gen__total', n > 0 ? this.formatGeneric(sum / n) : '—');
    this.updateElement('#genperc__total', '');
  }

  /** Mean of the readings of a column (devices when fed, else total / count of the summary). */
  private instantStats(key: string): { mean: number | null; count: number; readings: number } {
    const devices = this.genericDevices[key];
    if (devices) {
      const vals = devices.map(infoDeviceValue).filter((v): v is number => v !== null);
      const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      return { mean, count: devices.length, readings: vals.length };
    }
    const s = this.genericSummary?.[key];
    const count = Number(s?.count) || 0;
    const total = Number(s?.total) || 0;
    return { mean: count > 0 ? total / count : null, count, readings: count };
  }

  private countLabel(n: number): string {
    const [one, many] = this.params.deviceNoun || ['dispositivo', 'dispositivos'];
    return `${n} ${n === 1 ? one : many}`;
  }

  private cardOf(key: string): HTMLElement | null {
    return this.root.querySelector(`.tis-card[data-category="${key}"]`);
  }

  /** The residual only holds while every group is active (RFC-0196). */
  private renderResidualNote(result: InfoBreakdownResult): void {
    const card = this.cardOf(INFO_RESIDUAL_KEY);
    if (!card) return;
    card.querySelector('.tis-residual-note')?.remove();
    if (result.residualValid) return;
    const note = document.createElement('span');
    note.className = 'tis-residual-note';
    note.title = 'O residual só é válido quando todos os grupos estão ativos';
    note.textContent = ' ⚠';
    card.querySelector('.tis-card-title')?.appendChild(note);
  }

  /** ±tolerance check: the parts may not exceed the reference (v-5.2.0 validation / RFC-0196 error). */
  private renderValidation(result: InfoBreakdownResult): void {
    const rule = this.boundBreakdown;
    if (!rule) return;
    const card = this.cardOf(rule.referenceKey);
    if (!card) return;
    const over = result.validation === 'over';
    card.classList.toggle('tis-card--error', over);
    card.querySelector('.tis-error-icon')?.remove();
    if (!over) return;
    const refLabel = this.columnLabel(rule.referenceKey);
    const message =
      `Total dos grupos (${this.formatGeneric(result.partsTotal)}) é maior que ${refLabel} ` +
      `(${this.formatGeneric(result.referenceTotal || 0)}) em mais de ${formatPercentage(rule.tolerance * 100)}. ` +
      'Verifique a classificação e a configuração dos medidores.';
    const icon = document.createElement('span');
    icon.className = 'tis-error-icon';
    icon.textContent = '⚠';
    icon.setAttribute('data-message', message);
    if (!this.params.deviceTooltips) icon.title = message;
    card.querySelector('.tis-card-title')?.appendChild(icon);
  }

  // =========================================================================
  // Agnostic mode — group filter, tooltips, drag, banner (v-5.2.0 TELEMETRY_INFO)
  // =========================================================================

  getGroupFilter(): InfoGroupFilter {
    const out: InfoGroupFilter = {};
    for (const c of this.params.columns || []) out[c.key] = this.groupFilter[c.key] !== false;
    return out;
  }

  setGroupFilter(groupFilter: InfoGroupFilter | null, announce = true): void {
    this.groupFilter = { ...(groupFilter || {}) };
    this.updateGenericUI();
    this.refreshChart();
    if (announce) this.announceGroupFilter();
  }

  getBreakdown(): InfoBreakdownResult | null {
    return this.breakdownResult;
  }

  private announceGroupFilter(): void {
    const groupFilter = this.getGroupFilter();
    window.dispatchEvent(
      new CustomEvent('myio:group-filter-changed', { detail: { domain: this.domain, groupFilter } })
    );
    this.params.onGroupFilterChange?.(groupFilter, this.domain);
  }

  setAlarmFilterMode(mode: InfoAlarmFilterMode | null | undefined): void {
    const banner = this.root.querySelector('#tisAlarmFilterBanner');
    if (!banner) return;
    const active = !!mode && mode !== 'ativado';
    banner.classList.toggle('tis-hidden', !active);
    if (!active) return;
    this.updateElement(
      '#tisAlarmFilterBannerText',
      mode === 'apenas_ativados'
        ? 'Filtro ativo: apenas dispositivos com alarmes'
        : 'Filtro ativo: apenas dispositivos sem alarmes'
    );
  }

  private get tooltipImpl(): InfoTooltipLike {
    return this.params.infoTooltip || (InfoTooltip as unknown as InfoTooltipLike);
  }

  private devicesOf(key: string): InfoColumnDevice[] {
    if (key === TOTAL_KEY) {
      const ref = this.boundBreakdown?.referenceKey;
      return (this.params.columns || [])
        .filter((c) => c.key !== ref && this.groupFilter[c.key] !== false)
        .flatMap((c) => this.genericDevices[c.key] || []);
    }
    return this.genericDevices[key] || [];
  }

  private entryOf(key: string): InfoBreakdownEntry | undefined {
    return this.breakdownResult?.entries.find((e) => e.key === key);
  }

  /** (i) beside the panel title: one row per column (value, share, devices) and the total. */
  private buildSummaryTooltip(): { icon: string; title: string; content: string } {
    const fmt = (v: number) => this.formatGeneric(v);
    const cols = this.params.columns || [];
    const rows: Array<[string, string]> = [];
    let devices = 0;
    if (this.isInstant) {
      for (const c of cols) {
        const s = this.instantStats(c.key);
        devices += s.count;
        rows.push([c.label, `${s.mean === null ? '—' : fmt(s.mean)} · ${this.countLabel(s.count)}`]);
      }
    } else {
      for (const e of this.breakdownResult?.entries || []) {
        const count = e.role === 'residual' ? 0 : this.devicesOf(e.key).length;
        devices += count;
        const share = e.perc == null ? '' : ` (${formatPercentage(e.perc)})`;
        rows.push([e.label, `${fmt(e.total)}${share}${count ? ` · ${this.countLabel(count)}` : ''}`]);
      }
      rows.push([this.totalCardTitle(), fmt(this.breakdownResult?.activeTotal || 0)]);
    }
    rows.push(['Dispositivos', String(devices)]);
    const title = this.root.querySelector('#infoTitleText')?.textContent?.trim() || '';
    return {
      icon: '📊',
      title: title ? `Resumo — ${title}` : 'Resumo',
      content: buildInfoGroupTooltipContent({ rows, formatValue: fmt }),
    };
  }

  /** InfoTooltip options for the (i) of one card. */
  private buildTooltip(key: string): { icon: string; title: string; content: string } {
    const devices = key === INFO_RESIDUAL_KEY ? [] : this.devicesOf(key);
    const footer = devices.length ? buildInfoExportFooter(this.uid, key) : '';
    const fmt = (v: number) => this.formatGeneric(v);
    const rule = this.boundBreakdown;

    if (key === SUMMARY_KEY) return this.buildSummaryTooltip();

    if (this.isInstant) {
      const stats =
        key === TOTAL_KEY
          ? (() => {
              const vals = devices.map(infoDeviceValue).filter((v): v is number => v !== null);
              return { mean: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, count: devices.length };
            })()
          : this.instantStats(key);
      return {
        icon: key === TOTAL_KEY ? '📊' : '📦',
        title: key === TOTAL_KEY ? this.totalCardTitle() : this.columnLabel(key),
        content: buildInfoGroupTooltipContent({
          rows: [
            ['Média', stats.mean === null ? '—' : fmt(stats.mean)],
            ['Dispositivos', String(stats.count)],
          ],
          devices,
          formatValue: fmt,
          footer,
        }),
      };
    }

    if (key === TOTAL_KEY) {
      const r = this.breakdownResult;
      return {
        icon: '📊',
        title: this.totalCardTitle(),
        content: buildInfoGroupTooltipContent({
          rows: [
            ['Total', fmt(r?.activeTotal || 0)],
            ['Dispositivos', String(devices.length)],
          ],
          devices,
          formatValue: fmt,
          notice: rule
            ? `Soma dos grupos ativos${rule.residual && r?.residualValid ? ` + ${rule.residual.label}` : ''}. Em condições normais é igual a ${this.columnLabel(rule.referenceKey)}.`
            : 'Soma de todas as colunas ativas.',
          footer,
        }),
      };
    }

    const e = this.entryOf(key);
    if (key === INFO_RESIDUAL_KEY) {
      return {
        icon: rule?.residual?.icon || '❓',
        title: rule?.residual?.label || '',
        content: buildInfoGroupTooltipContent({
          rows: [
            ['Total', fmt(e?.total || 0)],
            ['Participação', e?.perc == null ? '—' : formatPercentage(e.perc)],
          ],
          formatValue: fmt,
          notice: `Residual calculado: ${this.residualFormula()}. Sem dispositivos próprios.`,
        }),
      };
    }
    const rows: Array<[string, string]> = [['Total', fmt(e?.total || 0)]];
    if (e?.perc != null) rows.push(['Participação', formatPercentage(e.perc)]);
    rows.push(['Dispositivos', String(devices.length)]);
    return {
      icon: e?.role === 'reference' ? '📥' : '📦',
      title: this.columnLabel(key),
      content: buildInfoGroupTooltipContent({
        rows,
        devices,
        formatValue: fmt,
        notice: e?.role === 'reference' ? 'Referência de 100% do consumo.' : undefined,
        footer,
      }),
    };
  }

  /** Export of one card's device list through the grid exporters (CSV / XLS / PDF). */
  exportGroup(format: InfoExportFormat, key: string): boolean {
    const devices = this.devicesOf(key);
    if (!devices.length) return false;
    const defaults: Record<InfoExportFormat, InfoExporter> = {
      csv: (rows, ...rest) => exportGridCsv(rows as unknown as TelemetryDevice[], ...rest),
      xls: (rows, ...rest) => exportGridXls(rows as unknown as TelemetryDevice[], ...rest),
      pdf: (rows, ...rest) => exportGridPdf(rows as unknown as TelemetryDevice[], ...rest),
    };
    const run = this.params.exporters?.[format] || defaults[format];
    const label = key === TOTAL_KEY ? this.totalCardTitle() : this.columnLabel(key);
    try {
      run(
        toInfoExportRows(devices, !this.isInstant),
        label,
        this.unit,
        this.params.getExportPeriod?.() || null,
        this.params.getCustomerName?.() || null
      );
      return true;
    } catch (err) {
      console.error('[TelemetryInfoShoppingView] export failed:', err);
      return false;
    }
  }

  /** Drag payload of a column card + registration of its devices in the selection store. */
  private startGroupDrag(e: DragEvent, card: HTMLElement): void {
    const group = card.dataset.group || '';
    const devices = (this.genericDevices[group] || []).filter((d) => d.id || d.entityId);
    if (!group || !devices.length) {
      e.preventDefault(); // nothing to carry
      return;
    }
    type Store = { registerEntity?: (x: Record<string, unknown>) => void; entities?: Map<string, unknown> };
    const win = window as unknown as { MyIOLibrary?: { MyIOSelectionStore?: Store }; MyIOSelectionStore?: Store };
    const store: Store | null | undefined =
      this.params.selectionStore ?? win.MyIOLibrary?.MyIOSelectionStore ?? win.MyIOSelectionStore;
    const deviceIds: string[] = [];
    for (const d of devices) {
      const id = String(d.id || d.entityId);
      deviceIds.push(id);
      // A device card already registered itself: keep that entity (same unit type as a card selection).
      if (store?.entities?.has?.(id)) continue;
      try {
        const label = infoDeviceLabel(d);
        store?.registerEntity?.({
          id,
          name: label,
          label,
          value: infoDeviceValue(d) || 0,
          unit: this.unit,
          domain: this.domain,
          ingestionId: d.ingestionId || id,
          group,
        });
      } catch {
        /* the dock can still show the chip */
      }
    }
    const payload: InfoGroupDragPayload = {
      type: 'myio-group',
      group,
      label: this.columnLabel(group),
      domain: this.domain,
      deviceIds,
    };
    try {
      e.dataTransfer?.setData(INFO_GROUP_DRAG_MIME, JSON.stringify(payload));
      e.dataTransfer?.setData('text/plain', `myio-group:${group}:${deviceIds.join(',')}`);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
    } catch {
      /* some browsers reject non-text MIME types */
    }
    card.classList.add('tis-card--dragging');
  }

  private bindGenericEvents(): void {
    if (!this.isGeneric) return;
    const on = (
      target: HTMLElement | Document | Window,
      type: string,
      handler: (e: Event) => void,
      capture = false
    ) => {
      target.addEventListener(type, handler as EventListener, capture);
      this.cleanups.push(() => target.removeEventListener(type, handler as EventListener, capture));
    };

    if (this.params.enableGroupFilter) {
      on(this.root, 'click', (e) => {
        const target = e.target as HTMLElement;
        if (target.closest?.('.tis-tooltip, .tis-error-icon, .tis-residual-note')) return;
        const card = target.closest?.('.tis-card[data-group]') as HTMLElement | null;
        const group = card?.dataset.group;
        if (!group) return;
        this.setGroupFilter({ ...this.groupFilter, [group]: this.groupFilter[group] === false });
      });
    }

    if (this.params.enableGroupDrag) {
      on(this.root, 'dragstart', (e) => {
        const card = (e.target as HTMLElement).closest?.('.tis-card[data-group]') as HTMLElement | null;
        if (card) this.startGroupDrag(e as DragEvent, card);
      });
      on(this.root, 'dragend', (e) => {
        (e.target as HTMLElement).closest?.('.tis-card')?.classList.remove('tis-card--dragging');
      });
    }

    if (this.params.deviceTooltips) {
      injectInfoTooltipPartsCss();
      on(this.root, 'mouseover', (e) => {
        const target = e.target as HTMLElement;
        const tip = target.closest?.('.tis-tooltip-trigger') as HTMLElement | null;
        if (tip?.dataset.tip) {
          this.tooltipImpl.show(tip, this.buildTooltip(tip.dataset.tip));
          return;
        }
        const err = target.closest?.('.tis-error-icon') as HTMLElement | null;
        if (err) {
          this.tooltipImpl.show(err, {
            icon: '⚠️',
            title: 'Inconsistência de Dados',
            content: buildInfoGroupTooltipContent({
              rows: [],
              formatValue: (v) => this.formatGeneric(v),
              notice: err.getAttribute('data-message') || '',
            }),
          });
        }
      });
      on(this.root, 'mouseout', (e) => {
        if ((e.target as HTMLElement).closest?.('.tis-tooltip-trigger, .tis-error-icon')) {
          this.tooltipImpl.startDelayedHide();
        }
      });
      // The tooltip lives in <body> (and may be pinned as a clone): delegated, capture phase so
      // the click runs before the tooltip's own dismiss listeners.
      on(
        document,
        'click',
        (e) => {
          const target = e.target as HTMLElement;
          const expand = target.closest?.('.tis-tt-expand') as HTMLElement | null;
          if (expand) {
            const list = expand.closest('.tis-tt-devices-section')?.querySelector('.tis-tt-devices') as HTMLElement | null;
            if (!list) return;
            // One toggle per click, whichever panel's listener sees it first.
            e.stopImmediatePropagation();
            e.preventDefault();
            const open = list.style.display === 'none';
            list.style.display = open ? '' : 'none';
            expand.textContent = open ? '−' : '+';
            expand.setAttribute('aria-expanded', String(open));
            return;
          }
          const btn = target.closest?.('.tis-tt-export') as HTMLElement | null;
          if (!btn || btn.getAttribute('data-tis-owner') !== this.uid) return;
          e.stopImmediatePropagation();
          e.preventDefault();
          this.exportGroup(btn.getAttribute('data-format') as InfoExportFormat, btn.getAttribute('data-group') || '');
        },
        true
      );
    }

    if (this.params.alarmFilterBanner) {
      const onAlarmFilter = (e: Event) => this.setAlarmFilterMode((e as CustomEvent).detail?.mode);
      on(window, 'myio:global-alarm-filter', onAlarmFilter);
      on(window, 'myio:telemetry-alarm-filter-changed', onAlarmFilter);
    }
  }

  private updateEnergyUI(): void {
    if (!this.energyState) return;

    const state = this.energyState;

    this.updateElement('#entradaTotal', formatEnergy(state.entrada.total));
    this.updateElement('#lojasTotal', formatEnergy(state.consumidores.lojas.total));
    this.updateElement('#lojasPerc', `(${formatPercentage(state.consumidores.lojas.perc)})`);
    this.updateElement('#climatizacaoTotal', formatEnergy(state.consumidores.climatizacao.total));
    this.updateElement('#climatizacaoPerc', `(${formatPercentage(state.consumidores.climatizacao.perc)})`);
    this.updateElement('#elevadoresTotal', formatEnergy(state.consumidores.elevadores.total));
    this.updateElement('#elevadoresPerc', `(${formatPercentage(state.consumidores.elevadores.perc)})`);
    this.updateElement('#escadasRolantesTotal', formatEnergy(state.consumidores.escadasRolantes.total));
    this.updateElement(
      '#escadasRolantesPerc',
      `(${formatPercentage(state.consumidores.escadasRolantes.perc)})`
    );
    this.updateElement('#outrosTotal', formatEnergy(state.consumidores.outros.total));
    this.updateElement('#outrosPerc', `(${formatPercentage(state.consumidores.outros.perc)})`);
    this.updateElement('#areaComumTotal', formatEnergy(state.consumidores.areaComum.total));
    this.updateElement('#areaComumPerc', `(${formatPercentage(state.consumidores.areaComum.perc)})`);
    this.updateElement('#consumidoresTotal', formatEnergy(state.consumidores.totalGeral));
  }

  setWaterData(summary: WaterSummary): void {
    this.log('setWaterData:', summary);

    const entrada = summary.entrada?.total || 0;
    const lojas = summary.lojas?.total || 0;
    const banheiros = summary.banheiros?.total || 0;
    const areaComum = summary.areaComum?.total || 0;

    const totalMapeado = lojas + banheiros + areaComum;
    const pontosNaoMapeados = Math.max(0, entrada - totalMapeado);
    const hasInconsistency = pontosNaoMapeados < 0;

    const calcPerc = (val: number) => (entrada > 0 ? (val / entrada) * 100 : 0);

    this.waterState = {
      entrada: { total: entrada, perc: 100 },
      lojas: { total: lojas, perc: calcPerc(lojas) },
      banheiros: { total: banheiros, perc: calcPerc(banheiros) },
      areaComum: { total: areaComum, perc: calcPerc(areaComum) },
      pontosNaoMapeados: {
        total: pontosNaoMapeados,
        perc: calcPerc(pontosNaoMapeados),
        hasInconsistency,
      },
      grandTotal: entrada,
    };

    this.updateWaterUI();
    this.refreshChart();
  }

  private updateWaterUI(): void {
    if (!this.waterState) return;

    const state = this.waterState;

    this.updateElement('#entradaTotal', formatWater(state.entrada.total));
    this.updateElement('#lojasTotal', formatWater(state.lojas.total));
    this.updateElement('#lojasPerc', `(${formatPercentage(state.lojas.perc)})`);
    this.updateElement('#banheirosTotal', formatWater(state.banheiros.total));
    this.updateElement('#banheirosPerc', `(${formatPercentage(state.banheiros.perc)})`);
    this.updateElement('#areaComumTotal', formatWater(state.areaComum.total));
    this.updateElement('#areaComumPerc', `(${formatPercentage(state.areaComum.perc)})`);
    this.updateElement('#pontosNaoMapeadosTotal', formatWater(state.pontosNaoMapeados.total));
    this.updateElement('#pontosNaoMapeadosPerc', `(${formatPercentage(state.pontosNaoMapeados.perc)})`);
    this.updateElement('#consumidoresTotal', formatWater(state.grandTotal));
  }

  private updateElement(selector: string, value: string): void {
    const el = this.root.querySelector(selector);
    if (el) {
      el.textContent = value;
    }
  }

  clearData(): void {
    this.energyState = null;
    this.waterState = null;

    if (this.isGeneric) {
      // Agnostic mode: zero through the same path as real data (own unit, shares, validation).
      this.genericSummary = {};
      this.genericDevices = {};
      this.updateGenericUI();
      this.refreshChart();
      return;
    }

    // Reset all values to zero
    this.root.querySelectorAll('.tis-stat-value').forEach((el) => {
      const isWater = this.domain === 'water';
      el.textContent = isWater ? '0,000 m³' : '0,00 kWh';
    });
    this.root.querySelectorAll('.tis-stat-perc').forEach((el) => {
      el.textContent = '(0%)';
    });

    this.refreshChart();
  }

  getState(): EnergyState | WaterState | null {
    return this.domain === 'energy' ? this.energyState : this.waterState;
  }

  // =========================================================================
  // Modal
  // =========================================================================

  openModal(): void {
    this.log('openModal');
    this.modalOpen = true;
    this.modalEl?.classList.remove('tis-hidden');
    document.body.classList.add('modal-open-telemetry-info');

    // Initialize modal chart with delay to ensure DOM is ready
    requestAnimationFrame(() => {
      setTimeout(() => {
        this.initModalChart();
        this.refreshChart();
      }, 50);
    });

    this.params.onExpandClick?.();
  }

  closeModal(): void {
    this.log('closeModal');
    this.modalOpen = false;
    this.modalEl?.classList.add('tis-hidden');
    document.body.classList.remove('modal-open-telemetry-info');
  }

  isModalOpen(): boolean {
    return this.modalOpen;
  }

  // =========================================================================
  // Public Methods
  // =========================================================================

  setDomain(domain: TelemetryDomain): void {
    if (domain !== this.domain) {
      this.domain = domain;
      this.root.setAttribute('data-domain', domain);

      // Re-render the grid with new domain cards
      const gridEl = this.root.querySelector('#infoGrid');
      if (gridEl) {
        gridEl.innerHTML =
          (domain === 'energy' ? this.buildEnergyCards() : this.buildWaterCards()) +
          (this.params.showChart !== false ? this.buildChartCard() : '');
      }

      // Re-bind events for new cards
      this.bindEvents();
      this.initCharts();

      // Update modal title
      const modalTitle = this.root.querySelector('#modalTitleHeader');
      if (modalTitle) {
        modalTitle.textContent =
          domain === 'energy' ? 'Distribuição de Consumo de Energia' : 'Distribuição de Consumo de Água';
      }
    }
  }

  getDomain(): TelemetryDomain {
    return this.domain;
  }

  setThemeMode(mode: ThemeMode): void {
    this.themeMode = mode;
    this.root.setAttribute('data-theme', mode);
  }

  setLabel(label: string): void {
    const titleEl = this.root.querySelector('#infoTitleText') || this.root.querySelector('#infoTitleHeader');
    if (titleEl) {
      titleEl.textContent = label;
    }
  }

  destroy(): void {
    this.log('destroy');
    for (const off of this.cleanups.splice(0)) off();
    this.mainChart?.destroy();
    this.modalChart?.destroy();
    this.closeModal();
    this.root.remove();
  }

  getElement(): HTMLElement {
    return this.root;
  }

  // =========================================================================
  // Maximize
  // =========================================================================

  private renderMaximizeButton(): void {
    const maximizeBtnHTML = `
      <button class="tis-maximize-btn" title="Maximizar">
        <svg viewBox="0 0 24 24" width="18" height="18">
          <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" fill="currentColor"/>
        </svg>
      </button>
    `;
    this.root.insertAdjacentHTML('beforeend', maximizeBtnHTML);
    this.maximizeBtnEl = this.root.querySelector('.tis-maximize-btn');
    this.maximizeBtnEl?.addEventListener('click', this.toggleMaximize.bind(this));
  }

  private handleMouseMove(event: MouseEvent): void {
    if (this.isMaximized || !this.maximizeBtnEl) return;

    const rect = this.root.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const isNearTopRight = x > rect.width - 80 && y < 60;

    this.maximizeBtnEl.style.opacity = isNearTopRight ? '1' : '0';
  }

  private handleMouseLeave(): void {
    if (this.isMaximized || !this.maximizeBtnEl) return;
    this.maximizeBtnEl.style.opacity = '0';
  }

  private toggleMaximize(): void {
    this.isMaximized = !this.isMaximized;

    if (this.isMaximized) {
      // Save original position
      this.originalParent = this.root.parentElement;
      this.originalNextSibling = this.root.nextSibling;

      // Move to body for fullscreen
      document.body.appendChild(this.root);
      this.root.classList.add('tis-maximized');

      // Keep button visible when maximized
      if (this.maximizeBtnEl) {
        this.maximizeBtnEl.style.opacity = '1';
      }
    } else {
      // Restore original position
      this.root.classList.remove('tis-maximized');

      if (this.originalParent) {
        if (this.originalNextSibling) {
          this.originalParent.insertBefore(this.root, this.originalNextSibling);
        } else {
          this.originalParent.appendChild(this.root);
        }
      }

      // Reset button opacity
      if (this.maximizeBtnEl) {
        this.maximizeBtnEl.style.opacity = '0';
      }
    }

    // Update icon
    const icon = this.isMaximized
      ? '<path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" fill="currentColor"/>'
      : '<path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" fill="currentColor"/>';

    if (this.maximizeBtnEl) {
      this.maximizeBtnEl.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18">${icon}</svg>`;
    }

    this.syncMainChartSize();
    this.params.onExpandClick?.();
  }

  /**
   * Maximized: the canvas fills the chart area, so the chart must be drawn at that exact size
   * (no fixed aspect ratio) — otherwise its drawing buffer and its box differ and the pie is
   * squeezed. Back in the panel the fixed square canvas and the default ratio apply again.
   */
  private syncMainChartSize(): void {
    const apply = () => {
      const chart = this.mainChart as unknown as {
        options?: { maintainAspectRatio?: boolean };
        resize?: () => void;
        update?: () => void;
      } | null;
      if (!chart) return;
      try {
        if (chart.options) chart.options.maintainAspectRatio = !this.isMaximized;
        chart.resize?.();
        chart.update?.();
      } catch (err) {
        this.log('chart resize failed:', err);
      }
    };
    // After the layout of the new mode (and once more after the maximize animation).
    requestAnimationFrame(apply);
    setTimeout(apply, 350);
  }
}
