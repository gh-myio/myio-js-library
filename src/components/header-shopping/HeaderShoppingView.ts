/**
 * RFC-0139: HeaderShopping View
 * UI rendering and DOM management for the Shopping Dashboard header toolbar
 */

import {
  DomainType,
  ContractState,
  HeaderShoppingConfigTemplate,
  DEFAULT_HEADER_SHOPPING_CONFIG,
  ThemeMode,
  DEFAULT_HEADER_LOADABLE_DOMAINS,
  HeaderDeviceStatusOptions,
  HeaderDeviceStatusValue,
  HeaderNotifButtonKind,
  HeaderTaxonomyIssues,
} from './types';
import { injectHeaderShoppingStyles } from './styles';

const DEVICE_STATUS_LABELS: Record<HeaderDeviceStatusValue, string> = {
  all: 'Todos',
  ACTIVE: 'Ativos',
  INACTIVE: 'Inativos',
  UNKNOWN: 'Desconhecidos (sem status no cadastro)',
};

type ViewEventType =
  | 'device-status-change'
  | 'taxonomy-click'
  | 'load-click'
  | 'force-refresh-click'
  | 'report-click'
  | 'date-change'
  | 'contract-click'
  | 'theme-change'
  | 'alarm-click'
  | 'ticket-click'
  | 'annotation-click';

type ViewEventHandler = (...args: unknown[]) => void;

export class HeaderShoppingView {
  private root: HTMLElement;
  private config: Required<HeaderShoppingConfigTemplate>;
  private eventHandlers = new Map<ViewEventType, Set<ViewEventHandler>>();
  private themeMode: ThemeMode = 'light';

  // DOM elements
  private contractStatusEl: HTMLElement | null = null;
  private contractIconEl: HTMLElement | null = null;
  private contractCountEl: HTMLElement | null = null;
  private dateRangeInput: HTMLInputElement | null = null;
  private btnLoad: HTMLButtonElement | null = null;
  private btnForceRefresh: HTMLButtonElement | null = null;
  private btnReport: HTMLButtonElement | null = null;
  private btnReportText: HTMLSpanElement | null = null;
  // RFC-0214: operational buttons (alarm / ticket / annotation) + their badges
  private btnAlarm: HTMLButtonElement | null = null;
  private alarmBadgeEl: HTMLElement | null = null;
  private btnTicket: HTMLButtonElement | null = null;
  private ticketBadgeEl: HTMLElement | null = null;
  private btnAnnotation: HTMLButtonElement | null = null;
  private annotationBadgeEl: HTMLElement | null = null;
  private themeSelectorEl: HTMLElement | null = null;
  private btnThemeLight: HTMLButtonElement | null = null;
  private btnThemeDark: HTMLButtonElement | null = null;
  // "Status Disp." slider
  private statusFilterEl: HTMLElement | null = null;
  private statusThumbEl: HTMLElement | null = null;
  private statusOpts: HTMLButtonElement[] = [];
  private statusValue: HeaderDeviceStatusValue = 'all';
  // Taxonomy indicator
  private taxonomyChipEl: HTMLButtonElement | null = null;
  private taxonomyCountEl: HTMLElement | null = null;
  // Domain codes the date controls work for (+ the alarm tab, when the caller has one)
  private loadableDomains: string[] = DEFAULT_HEADER_LOADABLE_DOMAINS.slice();
  private alarmTab: string | null = null;
  // Why a notif button is hidden: a gate (setNotifButtonVisible) and/or restrict_view
  private notifHidden: Record<HeaderNotifButtonKind, { gate: boolean; feature: boolean }> = {
    alarm: { gate: false, feature: false },
    ticket: { gate: false, feature: false },
    annotation: { gate: false, feature: false },
  };
  private readonly onWindowResize = (): void => this.moveStatusThumb();

  constructor(configTemplate?: HeaderShoppingConfigTemplate, themeMode?: ThemeMode) {
    this.config = { ...DEFAULT_HEADER_SHOPPING_CONFIG, ...configTemplate };
    this.themeMode = themeMode || 'light';

    // Inject styles
    injectHeaderShoppingStyles();

    // Create root element
    this.root = document.createElement('section');
    this.root.className = 'tbx-toolbar';
    this.root.setAttribute('aria-label', 'Filtros e acoes');
    this.root.setAttribute('data-theme', this.themeMode);
  }

  /**
   * Set theme mode (light/dark)
   */
  setThemeMode(mode: ThemeMode): void {
    this.themeMode = mode;
    this.root.setAttribute('data-theme', mode);
    this.updateThemeSelector();
  }

  /**
   * Select a specific theme
   */
  selectTheme(mode: ThemeMode): void {
    if (mode === this.themeMode) return;

    this.setThemeMode(mode);
    this.emit('theme-change', mode);

    // Dispatch global event for other components
    window.dispatchEvent(
      new CustomEvent('myio:theme-change', {
        detail: { mode },
      })
    );
  }

  /**
   * Update theme selector active state
   */
  private updateThemeSelector(): void {
    if (this.btnThemeLight && this.btnThemeDark) {
      this.btnThemeLight.classList.toggle('active', this.themeMode === 'light');
      this.btnThemeDark.classList.toggle('active', this.themeMode === 'dark');
    }
  }

  /**
   * Get current theme mode
   */
  getThemeMode(): ThemeMode {
    return this.themeMode;
  }

  /**
   * Render the header toolbar HTML
   */
  render(): HTMLElement {
    const showContract = this.config.showContractStatus;
    const showReport = this.config.showReportButton;
    const showForceRefresh = this.config.showForceRefreshButton;
    const showAlarm = this.config.showAlarmButton;
    const showTicket = this.config.showTicketButton;
    const showAnnotation = this.config.showAnnotationButton;

    // RFC-0214: a notif button starts in a loading state (spinner) until the controller pushes
    // a badge with loading:false. Element ids/classes match v-5.2.0 (tbx-btn-*-notif, tbx-*-badge,
    // tbx-loading-spinner, alarm-filter-active) so the v-5.2.0 CSS/tooltip code ports cleanly.
    const notifBtn = (id: string, badgeId: string, emoji: string, label: string) => `
          <button class="tbx-btn tbx-btn-notif is-loading" id="${id}" title="${label}" aria-label="${label}">
            <span class="tbx-loading-spinner" aria-hidden="true"></span>
            <span class="tbx-btn-emoji" aria-hidden="true">${emoji}</span>
            <span id="${badgeId}" class="tbx-badge" style="display: none">0</span>
          </button>`;

    this.root.innerHTML = `
      <div class="tbx-row">
        <div class="tbx-col tbx-col-left">
          ${
            showContract
              ? `
          <div id="tbx-contract-status" class="tbx-contract-status">
            <span class="tbx-contract-icon"></span>
            <span class="tbx-contract-count">--</span>
          </div>
          `
              : ''
          }

          <!-- Hidden date inputs for compatibility -->
          <label class="tbx-field" style="display: none">
            <input id="tbx-date-start" type="date" />
          </label>
          <span class="tbx-ate" style="display: none">ate</span>
          <label class="tbx-field" style="display: none">
            <input id="tbx-date-end" type="date" />
          </label>

          <!-- Date range picker input -->
          <label aria-label="Periodo" class="tbx-field">
            <span class="tbx-ico tbx-ico-cal"></span>
            <input
              type="text"
              name="startDatetimes"
              placeholder="Digite a data ou periodo"
              readonly
              title="Clique aqui para alterar o intervalo de datas"
            />
          </label>

          <!-- Load button -->
          <button
            class="tbx-btn tbx-btn-primary"
            id="tbx-btn-load"
            title="Carregar"
          >
            <span class="tbx-ico rotate"></span>
            <span>Carregar</span>
          </button>

          ${
            showForceRefresh
              ? `
          <!-- Force refresh button -->
          <button
            class="tbx-btn tbx-btn-secondary"
            id="tbx-btn-force-refresh"
            title="Limpar cache e recarregar (use se os dados ficarem travados)"
          >
            <span class="tbx-ico"></span>
            <span>Limpar</span>
          </button>
          `
              : ''
          }

          <!-- RFC-0214: operational buttons -->
          ${showAlarm ? notifBtn('tbx-btn-alarm-notif', 'tbx-alarm-badge', '🔔', 'Alarmes') : ''}
          ${showTicket ? notifBtn('tbx-btn-ticket-notif', 'tbx-ticket-badge', '🎫', 'Chamados') : ''}
          ${showAnnotation ? notifBtn('tbx-btn-annotation-notif', 'tbx-annotation-badge', '✏️', 'Anotações') : ''}

          ${
            this.config.showDeviceStatusFilter
              ? `
          <!-- Status Disp. (hidden until options arrive) -->
          <div class="tbx-status-filter" id="tbx-device-status-filter" role="radiogroup"
               aria-label="Status dos dispositivos" style="display: none">
            <span class="tbx-status-filter-label">Status Disp.:</span>
            <div class="tbx-status-track">
              <span class="tbx-status-thumb" aria-hidden="true"></span>
              <button type="button" class="tbx-status-opt is-active" data-status="all" role="radio" aria-checked="true">Todos <span class="tbx-status-count" aria-hidden="true"></span></button>
              <button type="button" class="tbx-status-opt" data-status="ACTIVE" role="radio" aria-checked="false">Ativos <span class="tbx-status-count" aria-hidden="true"></span></button>
              <button type="button" class="tbx-status-opt" data-status="INACTIVE" role="radio" aria-checked="false">Inativos <span class="tbx-status-count" aria-hidden="true"></span></button>
              <button type="button" class="tbx-status-opt" data-status="UNKNOWN" role="radio" aria-checked="false" aria-label="Desconhecidos" style="display: none">Desc. <span class="tbx-status-count" aria-hidden="true"></span></button>
            </div>
          </div>
          `
              : ''
          }

          ${
            showReport
              ? `
          <!-- Report button -->
          <button
            class="tbx-btn tbx-btn-primary"
            id="tbx-btn-report-general"
            title="Relatorio Consumo Geral"
            disabled
          >
            <span class="tbx-ico"></span>
            <span id="tbx-btn-report-general-text">Relatorio Consumo Geral</span>
          </button>
          `
              : ''
          }

          <!-- Theme selector tabs -->
          <div class="tbx-theme-selector" id="tbx-theme-selector">
            <button
              class="tbx-theme-tab ${this.themeMode === 'light' ? 'active' : ''}"
              id="tbx-theme-light"
              title="Tema claro"
              data-theme="light"
            >
              <span class="tbx-theme-icon">☀️</span>
            </button>
            <button
              class="tbx-theme-tab ${this.themeMode === 'dark' ? 'active' : ''}"
              id="tbx-theme-dark"
              title="Tema escuro"
              data-theme="dark"
            >
              <span class="tbx-theme-icon">🌙</span>
            </button>
          </div>

          <!-- Taxonomy indicator (MYIO users only; hidden until setTaxonomyIssues says otherwise) -->
          <button type="button" class="tbx-taxonomy-chip" id="tbx-taxonomy-chip" style="display: none"
                  aria-haspopup="dialog">
            <span aria-hidden="true">⚠</span>
            <span class="tbx-taxonomy-count">0</span>
          </button>
        </div>
      </div>
    `;

    this.cacheElements();
    this.bindEvents();

    return this.root;
  }

  /**
   * Cache DOM element references
   */
  private cacheElements(): void {
    this.contractStatusEl = this.root.querySelector('#tbx-contract-status');
    this.contractIconEl = this.root.querySelector('.tbx-contract-icon');
    this.contractCountEl = this.root.querySelector('.tbx-contract-count');
    this.dateRangeInput = this.root.querySelector('input[name="startDatetimes"]');
    this.btnLoad = this.root.querySelector('#tbx-btn-load');
    this.btnForceRefresh = this.root.querySelector('#tbx-btn-force-refresh');
    this.btnReport = this.root.querySelector('#tbx-btn-report-general');
    this.btnReportText = this.root.querySelector('#tbx-btn-report-general-text');
    this.btnAlarm = this.root.querySelector('#tbx-btn-alarm-notif');
    this.alarmBadgeEl = this.root.querySelector('#tbx-alarm-badge');
    this.btnTicket = this.root.querySelector('#tbx-btn-ticket-notif');
    this.ticketBadgeEl = this.root.querySelector('#tbx-ticket-badge');
    this.btnAnnotation = this.root.querySelector('#tbx-btn-annotation-notif');
    this.annotationBadgeEl = this.root.querySelector('#tbx-annotation-badge');
    this.themeSelectorEl = this.root.querySelector('#tbx-theme-selector');
    this.btnThemeLight = this.root.querySelector('#tbx-theme-light');
    this.btnThemeDark = this.root.querySelector('#tbx-theme-dark');
    this.statusFilterEl = this.root.querySelector('#tbx-device-status-filter');
    this.statusThumbEl = this.root.querySelector('.tbx-status-thumb');
    this.statusOpts = Array.from(this.root.querySelectorAll<HTMLButtonElement>('.tbx-status-opt'));
    this.taxonomyChipEl = this.root.querySelector('#tbx-taxonomy-chip');
    this.taxonomyCountEl = this.root.querySelector('.tbx-taxonomy-count');
  }

  /**
   * Bind DOM event handlers
   */
  private bindEvents(): void {
    // Load button
    this.btnLoad?.addEventListener('click', () => {
      this.emit('load-click');
    });

    // Force refresh button
    this.btnForceRefresh?.addEventListener('click', () => {
      this.emit('force-refresh-click');
    });

    // Report button
    this.btnReport?.addEventListener('click', () => {
      this.emit('report-click');
    });

    // RFC-0214: operational buttons
    this.btnAlarm?.addEventListener('click', () => this.emit('alarm-click'));
    this.btnTicket?.addEventListener('click', () => this.emit('ticket-click'));
    this.btnAnnotation?.addEventListener('click', () => this.emit('annotation-click'));

    // Status Disp.: the header only chooses; whoever feeds the cards applies the filter.
    this.statusOpts.forEach((b) => {
      b.addEventListener('click', () => {
        const value = b.dataset.status as HeaderDeviceStatusValue;
        if (!value || value === this.statusValue) return;
        this.setDeviceStatusActive(value);
        this.emit('device-status-change', value);
      });
    });
    if (this.statusFilterEl) window.addEventListener('resize', this.onWindowResize);

    this.taxonomyChipEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.emit('taxonomy-click');
    });

    // Contract status click
    this.contractStatusEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.emit('contract-click');
    });

    // Theme selector tabs
    this.btnThemeLight?.addEventListener('click', () => {
      this.selectTheme('light');
    });

    this.btnThemeDark?.addEventListener('click', () => {
      this.selectTheme('dark');
    });

    // Setup tooltip for date range input
    this.setupTooltip(this.dateRangeInput, 'Clique para alterar o intervalo de datas');
  }

  /**
   * Setup premium tooltip for an element
   */
  private setupTooltip(target: HTMLElement | null, text: string): void {
    if (!target) return;

    let tip = document.getElementById('tbx-global-tooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'tbx-global-tooltip';
      document.body.appendChild(tip);
    }

    const pad = 10;

    const position = (ev: MouseEvent) => {
      if (!tip) return;
      tip.textContent = text;

      let x = ev.clientX + 12;
      let y = ev.clientY - 36;
      const vw = window.innerWidth;
      const rect = tip.getBoundingClientRect();

      if (x + rect.width + pad > vw) x = vw - rect.width - pad;
      if (y < pad) y = ev.clientY + 18;

      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    };

    const show = (ev?: MouseEvent) => {
      if (ev) position(ev);
      tip?.classList.add('show');
    };

    const hide = () => {
      tip?.classList.remove('show');
    };

    target.addEventListener('mouseenter', show as EventListener);
    target.addEventListener('mousemove', position as EventListener);
    target.addEventListener('mouseleave', hide);
    target.addEventListener('focus', (e) => {
      const r = (e.target as HTMLElement).getBoundingClientRect();
      show({ clientX: r.left + 20, clientY: r.top - 8 } as MouseEvent);
    });
    target.addEventListener('blur', hide);
  }

  /**
   * Get the date range input element (for DateRangePicker integration)
   */
  getDateRangeInput(): HTMLInputElement | null {
    return this.dateRangeInput;
  }

  /**
   * Update the date range display
   */
  setDateRangeDisplay(display: string): void {
    if (this.dateRangeInput) {
      this.dateRangeInput.value = display;
    }
  }

  /**
   * Update contract status display
   */
  updateContractStatus(state: ContractState): void {
    if (!this.contractStatusEl || !this.contractIconEl || !this.contractCountEl) {
      return;
    }

    if (!state || !state.isLoaded) {
      this.contractStatusEl.style.display = 'none';
      return;
    }

    const totalDevices =
      (state.energy?.total || 0) + (state.water?.total || 0) + (state.temperature?.total || 0);

    // Update icon
    if (state.isValid) {
      this.contractIconEl.textContent = '\u2713'; // checkmark
      this.contractIconEl.className = 'tbx-contract-icon tbx-contract-icon--valid';
    } else {
      this.contractIconEl.textContent = '!';
      this.contractIconEl.className = 'tbx-contract-icon tbx-contract-icon--invalid';
    }

    // Update count
    this.contractCountEl.textContent = `${totalDevices} disp.`;
    this.contractCountEl.style.color = state.isValid ? '#81c784' : '#ef5350';

    // Show container
    this.contractStatusEl.style.display = 'flex';
  }

  /**
   * Update controls state based on current domain
   */
  updateControlsForDomain(domain: DomainType): void {
    const domainLabels: Record<string, string> = {
      energy: 'Relatorio Consumo Geral de Energia por Loja',
      water: 'Relatorio Consumo Geral de Agua por Loja',
    };

    // Alarm tab (v-5.2.0 RFC-0178): the date controls stay enabled — "Carregar" filters the alarms.
    const isAlarmTab = !!domain && !!this.alarmTab && domain === this.alarmTab;
    const isLoadable = !!domain && this.loadableDomains.includes(domain);
    const isSupported = isLoadable || isAlarmTab;

    // Update report button (the general report only exists for the domains it has a title for)
    if (this.btnReport && this.btnReportText) {
      if (domain && domainLabels[domain]) {
        this.btnReportText.textContent = domainLabels[domain];
        this.btnReport.title = domainLabels[domain];
      } else {
        this.btnReportText.textContent = 'Relatorio Consumo Geral';
        this.btnReport.title = 'Relatorio Consumo Geral';
      }
      this.btnReport.disabled = !(isLoadable && !!domain && !!domainLabels[domain]);
      this.btnReport.style.display = isAlarmTab ? 'none' : '';
    }

    // Update date range input
    if (this.dateRangeInput) {
      this.dateRangeInput.disabled = !isSupported;
    }

    // Update load button
    if (this.btnLoad) {
      this.btnLoad.disabled = !isSupported;
    }

    // Update force refresh button
    if (this.btnForceRefresh) {
      this.btnForceRefresh.disabled = !isSupported;
    }
  }

  /**
   * Enable or disable all controls
   */
  setControlsEnabled(enabled: boolean): void {
    if (this.dateRangeInput) this.dateRangeInput.disabled = !enabled;
    if (this.btnLoad) this.btnLoad.disabled = !enabled;
    if (this.btnForceRefresh) this.btnForceRefresh.disabled = !enabled;
    if (this.btnReport) this.btnReport.disabled = !enabled;
  }

  // ===========================================================================
  // RFC-0214: operational badges (alarm / ticket / annotation)
  // ===========================================================================

  /** Common badge render: toggle loading spinner + show/hide the count. */
  private applyBadge(
    btn: HTMLButtonElement | null,
    badgeEl: HTMLElement | null,
    count: number,
    loading?: boolean
  ): void {
    if (!btn) return;
    btn.classList.toggle('is-loading', !!loading);
    if (badgeEl) {
      const n = Number(count) || 0;
      badgeEl.textContent = n > 99 ? '99+' : String(n);
      badgeEl.style.display = !loading && n > 0 ? 'inline-flex' : 'none';
    }
  }

  /** Update the 🔔 alarm badge. */
  setAlarmBadge(count: number, state: { loading?: boolean; configured?: boolean } = {}): void {
    this.applyBadge(this.btnAlarm, this.alarmBadgeEl, count, state.loading);
    if (this.btnAlarm && state.configured === false) {
      this.btnAlarm.classList.add('is-disabled');
      this.btnAlarm.title = 'Alarmes não configurados';
    } else if (this.btnAlarm) {
      this.btnAlarm.classList.remove('is-disabled');
    }
  }

  /** Update the 🎫 ticket badge. */
  setTicketBadge(count: number, state: { loading?: boolean; error?: boolean } = {}): void {
    this.applyBadge(this.btnTicket, this.ticketBadgeEl, count, state.loading);
    this.btnTicket?.classList.toggle('tbx-ticket-error', !!state.error);
  }

  /** Update the ✏️ annotation badge (total + pending/overdue in the aria-label). */
  setAnnotationBadge(
    total: number,
    state: { pending?: number; overdue?: number; loading?: boolean } = {}
  ): void {
    this.applyBadge(this.btnAnnotation, this.annotationBadgeEl, total, state.loading);
    if (this.btnAnnotation) {
      const parts: string[] = [];
      if (state.pending) parts.push(`${state.pending} pendente(s)`);
      if (state.overdue) parts.push(`${state.overdue} atrasada(s)`);
      this.btnAnnotation.setAttribute(
        'aria-label',
        `Anotações${parts.length ? ' — ' + parts.join(', ') : ''}`
      );
    }
  }

  /** Toggle the alarm-filter-active highlight on the bell. */
  setAlarmFilterActive(active: boolean): void {
    this.btnAlarm?.classList.toggle('alarm-filter-active', !!active);
  }

  /** Toggle the annotation-filter-active highlight on the ✏️ button. */
  setAnnotationFilterActive(active: boolean): void {
    this.btnAnnotation?.classList.toggle('annotation-filter-active', !!active);
  }

  /** Whether a notif button is still waiting for its data (spinner; clicks do nothing). */
  isNotifButtonLoading(kind: HeaderNotifButtonKind): boolean {
    return !!this.notifButton(kind)?.classList.contains('is-loading');
  }

  private notifButton(kind: HeaderNotifButtonKind): HTMLButtonElement | null {
    return kind === 'alarm' ? this.btnAlarm : kind === 'ticket' ? this.btnTicket : this.btnAnnotation;
  }

  private applyNotifVisibility(kind: HeaderNotifButtonKind): void {
    const btn = this.notifButton(kind);
    if (!btn) return;
    const h = this.notifHidden[kind];
    btn.style.display = h.gate || h.feature ? 'none' : '';
  }

  /** Gate visibility (e.g. tickets disabled for this customer / user). */
  setNotifButtonVisible(kind: HeaderNotifButtonKind, visible: boolean): void {
    this.notifHidden[kind].gate = !visible;
    this.applyNotifVisibility(kind);
  }

  /** restrict_view visibility (RFC-0233): only ever hides; the gate above still applies. */
  setNotifButtonRestricted(kind: HeaderNotifButtonKind, restricted: boolean): void {
    this.notifHidden[kind].feature = !!restricted;
    this.applyNotifVisibility(kind);
  }

  // ===========================================================================
  // Loadable domains / alarm tab
  // ===========================================================================

  setLoadableDomains(codes: string[] | null | undefined, alarmTab?: string | null): void {
    this.loadableDomains = Array.isArray(codes) ? codes.filter(Boolean).map(String) : [];
    if (alarmTab !== undefined) this.alarmTab = alarmTab || null;
  }

  // ===========================================================================
  // "Status Disp." slider (v-5.2.0 HEADER _initDeviceStatusFilter)
  // ===========================================================================

  private moveStatusThumb(): void {
    const active = this.statusOpts.find((b) => b.dataset.status === this.statusValue);
    if (!active || !this.statusThumbEl) return;
    this.statusThumbEl.style.left = `${active.offsetLeft}px`;
    this.statusThumbEl.style.width = `${active.offsetWidth}px`;
  }

  private setDeviceStatusActive(value: HeaderDeviceStatusValue): void {
    this.statusValue = value;
    this.statusOpts.forEach((b) => {
      const on = b.dataset.status === value;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    this.moveStatusThumb();
  }

  getDeviceStatusValue(): HeaderDeviceStatusValue {
    return this.statusValue;
  }

  /**
   * Render options / counts. Returns the value the caller must announce when the current one
   * stopped being valid (UNKNOWN selected and no unknown device left → back to `all`), else null.
   */
  setDeviceStatusOptions(state: HeaderDeviceStatusOptions | null | undefined): HeaderDeviceStatusValue | null {
    if (!this.statusFilterEl || !state || !state.available) return null;
    const counts = state.counts || {};
    const scope = state.domainLabel ? ` · ${state.domainLabel}` : '';
    this.statusOpts.forEach((b) => {
      const s = b.dataset.status as HeaderDeviceStatusValue;
      if (s === 'UNKNOWN') b.style.display = state.hasUnknown ? '' : 'none';
      b.title = `${DEVICE_STATUS_LABELS[s]}: ${counts[s] ?? 0} dispositivo(s)${scope}`;
      const badge = b.querySelector('.tbx-status-count');
      if (badge) badge.textContent = Number(counts[s] ?? 0).toLocaleString('pt-BR');
    });
    this.statusFilterEl.style.display = '';
    if (state.value === 'UNKNOWN' && !state.hasUnknown) {
      this.setDeviceStatusActive('all');
      return 'all';
    }
    this.setDeviceStatusActive(state.value || 'all');
    return null;
  }

  // ===========================================================================
  // Taxonomy indicator
  // ===========================================================================

  setTaxonomyIssues(issues: HeaderTaxonomyIssues | null | undefined): void {
    if (!this.taxonomyChipEl) return;
    const total = Number(issues?.total) || 0;
    const show = !!issues?.visible && total > 0;
    this.taxonomyChipEl.style.display = show ? '' : 'none';
    if (this.taxonomyCountEl) this.taxonomyCountEl.textContent = total > 999 ? '999+' : String(total);
    const label = `${total} dispositivo(s) fora da taxonomia — clique para ver a lista`;
    this.taxonomyChipEl.title = label;
    this.taxonomyChipEl.setAttribute('aria-label', label);
  }

  /**
   * Programmatically click load button
   */
  clickLoad(): void {
    this.btnLoad?.click();
  }

  /**
   * Programmatically click force refresh button
   */
  clickForceRefresh(): void {
    this.btnForceRefresh?.click();
  }

  /**
   * Event emission
   */
  private emit(event: ViewEventType, ...args: unknown[]): void {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      handlers.forEach((h) => h(...args));
    }
  }

  /**
   * Register event handler
   */
  on(event: ViewEventType, handler: ViewEventHandler): void {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, new Set());
    }
    this.eventHandlers.get(event)!.add(handler);
  }

  /**
   * Remove event handler
   */
  off(event: ViewEventType, handler: ViewEventHandler): void {
    this.eventHandlers.get(event)?.delete(handler);
  }

  /**
   * Destroy the view
   */
  destroy(): void {
    window.removeEventListener('resize', this.onWindowResize);
    this.eventHandlers.clear();
    this.root.remove();
  }

  /**
   * Get root element
   */
  getElement(): HTMLElement {
    return this.root;
  }
}
