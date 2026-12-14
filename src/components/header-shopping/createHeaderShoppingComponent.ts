/**
 * RFC-0139: HeaderShopping Component Factory
 * Factory function for creating the Shopping Dashboard header toolbar
 *
 * This component provides:
 * - DateRangePicker for period selection
 * - Contract status icon with tooltip
 * - Load/Refresh/Report buttons
 * - Domain state tracking (energy/water)
 * - Event emission for myio:update-date
 */

import { HeaderShoppingView } from './HeaderShoppingView';
import {
  DomainType,
  HeaderShoppingPeriod,
  HeaderShoppingParams,
  HeaderShoppingInstance,
  HeaderShoppingEventType,
  HeaderShoppingEventHandler,
  ContractState,
  DEFAULT_HEADER_SHOPPING_CONFIG,
  ThemeMode,
  AlarmBadgeState,
  TicketBadgeState,
  AnnotationBadgeState,
  DEFAULT_HEADER_LOADABLE_DOMAINS,
  HeaderDeviceStatusOptions,
  HeaderDeviceStatusValue,
  HeaderNotifButtonKind,
  HeaderTaxonomyIssues,
} from './types';
import { openHeaderTaxonomyIssuesModal, type HeaderTaxonomyModalHandle } from './taxonomyIssues';

/** restrict_view keys of the notification buttons (v-5.2.0 HEADER: `['header', <key>]`). */
const NOTIF_FEATURE_KEYS: Array<[HeaderNotifButtonKind, string]> = [
  ['alarm', 'alarms'],
  ['annotation', 'annotations'],
  ['ticket', 'tickets'],
];

// Type-safe window access helpers (avoiding global declaration conflicts)
/* eslint-disable @typescript-eslint/no-explicit-any */
const getWindow = (): any => window;
const getLib = (): any => getWindow().MyIOLibrary;
const getOrchestrator = (): any => getWindow().MyIOOrchestrator;
const getUtils = (): any => getWindow().MyIOUtils;
const getMoment = (): any => getWindow().moment;

/**
 * Create a HeaderShopping Component instance
 */
export function createHeaderShoppingComponent(params: HeaderShoppingParams): HeaderShoppingInstance {
  const { container } = params;

  // Validate container
  if (!container || !(container instanceof HTMLElement)) {
    throw new Error('[HeaderShoppingComponent] Invalid container element');
  }

  // Configuration
  const config = { ...DEFAULT_HEADER_SHOPPING_CONFIG, ...params.configTemplate };
  const debug = config.enableDebugMode;
  const tz = config.timezone;

  // Logging helper
  const utilsLogHelper = getUtils()?.LogHelper;
  const LogHelper = utilsLogHelper || {
    log: (...args: unknown[]) => debug && console.log('[HeaderShopping]', ...args),
    warn: (...args: unknown[]) => console.warn('[HeaderShopping]', ...args),
    error: (...args: unknown[]) => console.error('[HeaderShopping]', ...args),
  };

  // Event handlers
  const eventHandlers = new Map<HeaderShoppingEventType, Set<HeaderShoppingEventHandler>>();

  // State
  let currentDomain: DomainType = getWindow().__myioCurrentDomain || null;
  let currentRange: { start: any; end: any } = { start: null, end: null };
  let lastEmission: Record<string, number> = {};

  // Auth instance (lazy)
  let myioAuth: { getToken: () => Promise<string> } | null = null;

  // Create view
  const themeMode: ThemeMode = params.themeMode || 'light';
  const view = new HeaderShoppingView(params.configTemplate, themeMode);
  const element = view.render();

  // Domain codes the date controls work for. Callers that pass nothing keep the two legacy codes.
  let loadableDomains: string[] = Array.isArray(params.loadableDomains)
    ? params.loadableDomains.filter(Boolean).map(String)
    : DEFAULT_HEADER_LOADABLE_DOMAINS.slice();
  const alarmTab: string | null = params.alarmTab || null;
  view.setLoadableDomains(loadableDomains, alarmTab);
  const isLoadable = (d: DomainType): boolean => !!d && loadableDomains.includes(d);
  const isAlarmTab = (d: DomainType): boolean => !!d && !!alarmTab && d === alarmTab;

  // Global filter toggles (opt-in, see params.globalFilters) + taxonomy indicator state
  let alarmFilterActive = false;
  let annotationFilterActive = false;
  let taxonomyIssues: HeaderTaxonomyIssues | null = null;
  let taxonomyModal: HeaderTaxonomyModalHandle | null = null;

  // ===========================================================================
  // Utility functions
  // ===========================================================================

  function toISO(dt: Date | number | string): string {
    const d = typeof dt === 'number' ? new Date(dt) : dt instanceof Date ? dt : new Date(String(dt));
    if (Number.isNaN(d.getTime())) throw new Error('Invalid date');

    const offset = -d.getTimezoneOffset();
    const offsetHours = Math.floor(Math.abs(offset) / 60);
    const offsetMins = Math.abs(offset) % 60;
    const offsetStr = `${offset >= 0 ? '+' : '-'}${String(offsetHours).padStart(2, '0')}:${String(
      offsetMins
    ).padStart(2, '0')}`;

    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hour = String(d.getHours()).padStart(2, '0');
    const minute = String(d.getMinutes()).padStart(2, '0');
    const second = String(d.getSeconds()).padStart(2, '0');

    return `${year}-${month}-${day}T${hour}:${minute}:${second}${offsetStr}`;
  }

  function calcGranularity(startISO: string, endISO: string): 'hour' | 'day' | 'month' {
    const start = new Date(startISO);
    const end = new Date(endISO);
    const diffDays = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays > 92) return 'month';
    if (diffDays > 3) return 'day';
    return 'hour';
  }

  function getDefaultPeriod(): { start: Date; end: Date } {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 0, 0);
    return { start, end };
  }

  function emitToAllContexts(eventName: string, detail: unknown): void {
    const now = Date.now();
    const key = `${eventName}:${JSON.stringify(detail)}`;

    if (lastEmission[key] && now - lastEmission[key] < 200) {
      LogHelper.warn(`Skipping duplicate ${eventName} emission`);
      return;
    }
    lastEmission[key] = now;

    window.dispatchEvent(new CustomEvent(eventName, { detail }));
    LogHelper.log(`Emitted ${eventName}`);
  }

  /** The picker's current range as ISO strings (default period when the picker is not ready). */
  function currentRangeISO(): { startISO: string; endISO: string } {
    const { start, end } = currentRange;
    if (start && end && typeof start.toDate === 'function') {
      return { startISO: toISO(start.toDate()), endISO: toISO(end.toDate()) };
    }
    const defaults = getDefaultPeriod();
    return { startISO: toISO(defaults.start), endISO: toISO(defaults.end) };
  }

  /** RFC-0178 (v-5.2.0 contract): the alarm view re-fetches for `{ from, to }`. */
  function emitAlarmFilterChange(): void {
    const { startISO, endISO } = currentRangeISO();
    const detail = { from: startISO, to: endISO };
    LogHelper.log('Emitting myio:alarm-filter-change:', detail);
    window.dispatchEvent(new CustomEvent('myio:alarm-filter-change', { detail }));
    emit('alarm-filter-change', detail);
  }

  // ===========================================================================
  // Initialize DateRangePicker
  // ===========================================================================

  async function initDateRangePicker(): Promise<void> {
    const dateInput = view.getDateRangeInput();
    if (!dateInput) {
      LogHelper.warn('Date range input not found');
      return;
    }

    // Determine preset dates
    let presetStart = params.presetStart;
    let presetEnd = params.presetEnd;

    if (!presetStart || !presetEnd) {
      const defaults = getDefaultPeriod();
      presetStart = presetStart || defaults.start;
      presetEnd = presetEnd || defaults.end;
    }

    const lib = getLib();
    if (!lib?.createDateRangePicker) {
      LogHelper.warn('createDateRangePicker not available in MyIOLibrary');
      // Fallback: just display the range
      const displayFmt = 'DD/MM/YYYY HH:mm';
      const m = getMoment();
      if (m) {
        const startM = m(presetStart);
        const endM = m(presetEnd);
        view.setDateRangeDisplay(`${startM.format(displayFmt)} - ${endM.format(displayFmt)}`);
        currentRange.start = startM;
        currentRange.end = endM;
      }
      return;
    }

    try {
      await lib.createDateRangePicker(dateInput, {
        presetStart,
        presetEnd,
        onApply: (result: { startISO: string; endISO: string }) => {
          LogHelper.log('DateRangePicker applied:', result);

          // Update internal range
          const m = getMoment();
          if (m && result.startISO && result.endISO) {
            currentRange.start = m(result.startISO);
            currentRange.end = m(result.endISO);
          }

          // Notify listeners
          emit('date-change', {
            startISO: result.startISO,
            endISO: result.endISO,
            granularity: calcGranularity(result.startISO, result.endISO),
            tz,
          });
          params.onDateChange?.({
            startISO: result.startISO,
            endISO: result.endISO,
            granularity: calcGranularity(result.startISO, result.endISO),
            tz,
          });

          // Aplicar do picker dispara o carregamento (paridade com o fix do
          // HEADER v-5.2.0): antes só atualizava o range e o dashboard ficava
          // no período anterior até o usuário clicar Carregar. triggerLoad()
          // (API pública, definida abaixo) clica o botão Carregar da view.
          triggerLoad();
        },
      });

      // Initialize range state
      const m = getMoment();
      if (m) {
        currentRange.start = m(presetStart);
        currentRange.end = m(presetEnd);
        const displayFmt = 'DD/MM/YYYY HH:mm';
        const startM = m(presetStart);
        const endM = m(presetEnd);
        view.setDateRangeDisplay(`${startM.format(displayFmt)} - ${endM.format(displayFmt)}`);
      }

      LogHelper.log('DateRangePicker initialized');
    } catch (err) {
      LogHelper.error('Failed to initialize DateRangePicker:', err);
    }
  }

  // ===========================================================================
  // Initialize Auth
  // ===========================================================================

  async function initAuth(): Promise<void> {
    const lib = getLib();
    if (!lib?.buildMyioIngestionAuth) return;

    const utils = getUtils();
    const dataApiHost =
      config.dataApiHost || utils?.DATA_API_HOST;

    if (!dataApiHost) {
      const msg = 'DATA_API_HOST não configurado. Verifique as configurações do widget.';
      LogHelper.warn('[HeaderShopping] initAuth:', msg);
      if (lib?.MyIOToast?.error) {
        lib?.MyIOToast.error(msg);
      } else {
        window.alert(msg);
      }
      return;
    }

    const clientId = params.credentials?.clientId || '';
    const clientSecret = params.credentials?.clientSecret || '';

    if (!clientId || !clientSecret) {
      LogHelper.warn('Missing credentials for auth');
      return;
    }

    myioAuth = lib.buildMyioIngestionAuth({
      dataApiHost,
      clientId,
      clientSecret,
    });

    LogHelper.log('Auth initialized');
  }

  // ===========================================================================
  // View event handlers
  // ===========================================================================

  view.on('load-click', () => {
    LogHelper.log('Load clicked, domain:', currentDomain);

    const lib = getLib();
    const MyIOToast = lib?.MyIOToast;

    // Validate domain
    if (!currentDomain) {
      // First loadable domain (callers without `loadableDomains` keep the legacy first code).
      const auto = loadableDomains[0] || DEFAULT_HEADER_LOADABLE_DOMAINS[0];
      LogHelper.warn(`No domain selected, attempting auto-select ${auto}`);
      currentDomain = auto;
      getWindow().__myioCurrentDomain = auto;
      window.dispatchEvent(new CustomEvent('myio:dashboard-state', { detail: { tab: auto } }));
    }

    // Alarm tab: "Carregar" is the alarm date filter, not a telemetry load.
    if (isAlarmTab(currentDomain)) {
      emitAlarmFilterChange();
      return;
    }

    if (!isLoadable(currentDomain)) {
      LogHelper.warn(`Domain ${currentDomain} not supported`);
      MyIOToast?.warning(`Dominio "${currentDomain}" nao suporta carregamento de dados.`, 5000);
      return;
    }

    // Build period from current range (default period when the picker is not ready)
    const { startISO, endISO } = currentRangeISO();

    const period: HeaderShoppingPeriod = {
      startISO,
      endISO,
      granularity: calcGranularity(startISO, endISO),
      tz,
    };

    LogHelper.log('Emitting period:', period);

    // Show busy overlay
    try {
      const orchestrator = getOrchestrator();
      if (orchestrator?.showGlobalBusy) {
        orchestrator.showGlobalBusy(currentDomain, 'Carregando dados...', 25000, { force: true });
      }
    } catch (err) {
      LogHelper.warn('Failed to show busy overlay:', err);
    }

    // Invalidate cache
    try {
      const orchestrator = getOrchestrator();
      if (orchestrator?.getSharedWidgetState) {
        const state = orchestrator.getSharedWidgetState();
        if (state?.lastProcessedPeriodKey) {
          state.lastProcessedPeriodKey = null;
        }
      }
      const orchData = getWindow().MyIOOrchestratorData;
      if (orchData?.[currentDomain]) {
        delete orchData[currentDomain];
      }
    } catch (err) {
      LogHelper.warn('Error clearing cache:', err);
    }

    // Emit event
    emitToAllContexts('myio:update-date', { period });
    getWindow().__myioInitialPeriod = period;

    // Legacy event
    emitToAllContexts('myio:update-date-legacy', {
      startDate: startISO,
      endDate: endISO,
    });

    // Callbacks
    emit('load', period);
    params.onLoad?.(period);
  });

  view.on('force-refresh-click', () => {
    LogHelper.log('Force refresh clicked');

    const lib = getLib();
    const MyIOToast = lib?.MyIOToast;

    // Show confirmation
    const confirmed = window.confirm('Isso vai limpar todo o cache e recarregar os dados. Continuar?');
    if (!confirmed) {
      LogHelper.log('Force refresh cancelled');
      return;
    }

    try {
      // Clear localStorage cache
      const utils = getUtils();
      const customerTbId = utils?.customerTB_ID || 'default';
      const keysToRemove: string[] = [];

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;

        if (loadableDomains.some((d) => key.startsWith(`myio:cache:${customerTbId}:${d}:`))) {
          keysToRemove.push(key);
        }
      }

      keysToRemove.forEach((key) => {
        localStorage.removeItem(key);
        LogHelper.log(`Removed cache key: ${key}`);
      });

      // Invalidate orchestrator cache
      const orchestrator = getOrchestrator();
      if (orchestrator?.invalidateCache) {
        loadableDomains.forEach((d) => orchestrator.invalidateCache(d));
      }

      // Emit clear event
      window.dispatchEvent(
        new CustomEvent('myio:telemetry:clear', {
          detail: { domain: currentDomain },
        })
      );

      MyIOToast?.success(
        "Cache limpo com sucesso! Clique em 'Carregar' para buscar dados atualizados.",
        5000
      );
      LogHelper.log('Force refresh completed');
    } catch (err) {
      LogHelper.error('Error during force refresh:', err);
      MyIOToast?.error('Erro ao limpar cache. Consulte o console para detalhes.', 5000);
    }

    emit('force-refresh');
    params.onForceRefresh?.();
  });

  view.on('report-click', async () => {
    LogHelper.log('Report clicked');

    const lib = getLib();

    if (!currentDomain || (currentDomain !== 'energy' && currentDomain !== 'water')) {
      const MyIOToast = lib?.MyIOToast;
      MyIOToast?.error('Dominio invalido. Por favor, selecione Energia ou Agua no menu.', 5000);
      return;
    }

    emit('report-click', currentDomain);
    params.onReportClick?.(currentDomain);

    // Open report modal if library available
    if (!lib?.openDashboardPopupAllReport) {
      LogHelper.warn('openDashboardPopupAllReport not available');
      return;
    }

    try {
      const ingestionToken = myioAuth ? await myioAuth.getToken() : '';

      const utils = getUtils();
      const dataApiHost =
        config.dataApiHost || utils?.DATA_API_HOST || 'https://api.data.apps.myio-bas.com';

      // Build items list from datasources if available
      let itemsList: unknown[] = [];
      if (
        params.tbContext?.datasources &&
        params.tbContext?.data &&
        lib.buildListItemsThingsboardByUniqueDatasource
      ) {
        itemsList = lib.buildListItemsThingsboardByUniqueDatasource(
          params.tbContext.datasources,
          params.tbContext.data
        );
        LogHelper.log(`Built ${itemsList.length} items for report`);
      }

      lib.openDashboardPopupAllReport({
        customerId: params.credentials?.ingestionId || '',
        domain: currentDomain,
        debug: 0,
        api: {
          clientId: params.credentials?.clientId || '',
          clientSecret: params.credentials?.clientSecret || '',
          dataApiBaseUrl: dataApiHost,
          ingestionToken,
        },
        itemsList,
        ui: { theme: 'light' },
      });
    } catch (err) {
      LogHelper.error('Failed to open report modal:', err);
      const MyIOToast = lib?.MyIOToast;
      MyIOToast?.error('Erro ao abrir relatorio geral. Tente novamente.', 5000);
    }
  });

  // RFC-0214: operational buttons → delegate to controller callbacks + re-emit on the bus.
  // Opt-in (params.globalFilters): the click also toggles the global filter, as the v-5.2.0
  // HEADER does — turning ON needs something to filter to, turning OFF is always allowed.
  function toggleGlobalAlarmFilter(): void {
    const gf = params.globalFilters;
    if (!gf) return;
    if (!alarmFilterActive) {
      if (gf.isAlarmsConfigured && !gf.isAlarmsConfigured()) return;
      if ((gf.getVisibleAlarmCount?.() ?? 0) <= 0) {
        LogHelper.log('alarm filter suppressed — no visible alarms');
        return;
      }
    }
    alarmFilterActive = !alarmFilterActive;
    view.setAlarmFilterActive(alarmFilterActive);
    const mode = alarmFilterActive ? 'apenas_ativados' : 'ativado';
    window.dispatchEvent(new CustomEvent('myio:global-alarm-filter', { detail: { mode } }));
  }

  function toggleGlobalAnnotationFilter(): void {
    const gf = params.globalFilters;
    if (!gf || view.isNotifButtonLoading('annotation')) return;
    if (!annotationFilterActive && (gf.getAnnotationCount?.() ?? 0) <= 0) {
      LogHelper.log('annotation filter suppressed — no annotations in scope');
      return;
    }
    annotationFilterActive = !annotationFilterActive;
    view.setAnnotationFilterActive(annotationFilterActive);
    const mode = annotationFilterActive ? 'apenas_com_anotacao' : 'ativado';
    window.dispatchEvent(new CustomEvent('myio:global-annotation-filter', { detail: { mode } }));
  }

  view.on('alarm-click', () => {
    LogHelper.log('Alarm clicked');
    toggleGlobalAlarmFilter();
    emit('alarm-click');
    params.onAlarmClick?.();
  });

  view.on('ticket-click', () => {
    LogHelper.log('Ticket clicked');
    emit('ticket-click');
    params.onTicketClick?.();
  });

  view.on('annotation-click', () => {
    LogHelper.log('Annotation clicked');
    toggleGlobalAnnotationFilter();
    emit('annotation-click');
    params.onAnnotationClick?.();
  });

  // Status Disp.: announce the choice; whoever feeds the cards filters and answers with
  // `myio:device-status-options`.
  function announceDeviceStatus(value: HeaderDeviceStatusValue): void {
    window.dispatchEvent(new CustomEvent('myio:device-status-filter', { detail: { value } }));
    emit('device-status-filter', value);
    params.onDeviceStatusFilterChange?.(value);
  }
  view.on('device-status-change', (value) => announceDeviceStatus(value as HeaderDeviceStatusValue));

  function setDeviceStatusOptions(options: HeaderDeviceStatusOptions | null | undefined): void {
    const fallback = view.setDeviceStatusOptions(options);
    if (fallback) announceDeviceStatus(fallback);
  }

  // Taxonomy indicator: the chip opens the list (profile × count + devices).
  function setTaxonomyIssues(issues: HeaderTaxonomyIssues | null | undefined): void {
    taxonomyIssues = issues || null;
    view.setTaxonomyIssues(taxonomyIssues);
    if (!taxonomyIssues?.visible || !(Number(taxonomyIssues.total) > 0)) taxonomyModal?.close();
  }
  view.on('taxonomy-click', () => {
    if (!taxonomyIssues?.visible || !(Number(taxonomyIssues.total) > 0)) return;
    taxonomyModal?.close();
    taxonomyModal = openHeaderTaxonomyIssuesModal(taxonomyIssues, {
      themeMode: view.getThemeMode(),
      onClose: () => {
        taxonomyModal = null;
      },
    });
  });

  // restrict_view (RFC-0233): only ever hides a button; gates set by the caller still apply.
  function applyFeatureVisibility(): void {
    const isVisible = params.isFeatureVisible;
    if (!isVisible) return;
    for (const [kind, key] of NOTIF_FEATURE_KEYS) {
      let visible = true;
      try {
        visible = isVisible(['header', key]) !== false;
      } catch {
        visible = true; // fail-open, same as the resolver
      }
      view.setNotifButtonRestricted(kind, !visible);
    }
  }

  view.on('contract-click', () => {
    LogHelper.log('Contract status clicked');

    const lib = getLib();
    const ContractSummaryTooltip = lib?.ContractSummaryTooltip;
    if (!ContractSummaryTooltip) {
      LogHelper.warn('ContractSummaryTooltip not available');
      return;
    }

    const contractState = getWindow().CONTRACT_STATE;
    if (!contractState?.isLoaded) {
      LogHelper.warn('Contract state not loaded');
      return;
    }

    try {
      const data = ContractSummaryTooltip.buildFromGlobalState();
      if (data) {
        const contractEl = view.getElement().querySelector('#tbx-contract-status');
        if (contractEl) {
          ContractSummaryTooltip.show(contractEl as HTMLElement, data);
        }
      }
    } catch (err) {
      LogHelper.error('Error showing ContractSummaryTooltip:', err);
    }
  });

  // ===========================================================================
  // Global event listeners
  // ===========================================================================

  function handleDashboardState(ev: Event): void {
    const { tab } = (ev as CustomEvent).detail || {};
    const previousDomain = currentDomain;

    LogHelper.log(`Dashboard state changed to: ${tab} (previous: ${previousDomain})`);

    currentDomain = tab;
    getWindow().__myioCurrentDomain = tab;

    view.updateControlsForDomain(tab);

    // Emit period when the domain changes to a loadable one
    if (isLoadable(tab) && params.emitPeriodOnDomainChange !== false) {
      setTimeout(() => {
        const startDate = currentRange.start;
        const endDate = currentRange.end;

        if (startDate && endDate && typeof startDate.toDate === 'function') {
          const startISO = toISO(startDate.toDate());
          const endISO = toISO(endDate.toDate());

          const period: HeaderShoppingPeriod = {
            startISO,
            endISO,
            granularity: calcGranularity(startISO, endISO),
            tz,
          };

          getWindow().__myioInitialPeriod = period;
          LogHelper.log(`Emitting period for domain ${tab}:`, period);
          emitToAllContexts('myio:update-date', { period });
        }
      }, 300);
    }

    emit('domain-change', tab);
  }

  function handleContractLoaded(ev: Event): void {
    const detail = (ev as CustomEvent).detail as ContractState;
    LogHelper.log('Contract loaded:', detail);
    view.updateContractStatus(detail);
  }

  function handleDataReady(): void {
    if (isLoadable(currentDomain) || isAlarmTab(currentDomain)) {
      view.updateControlsForDomain(currentDomain);
    }
  }

  // RFC-0178: entering "Histórico Fechados" in the alarm panel filters by the header's period
  // without a manual "Carregar".
  function handleClosedAlarmsToggle(ev: Event): void {
    if (!isAlarmTab(currentDomain)) return;
    if (!(ev as CustomEvent).detail?.enabled) return;
    emitAlarmFilterChange();
  }

  function handleDeviceStatusOptions(ev: Event): void {
    setDeviceStatusOptions((ev as CustomEvent).detail);
  }

  // Reverse sync: a grid changed the filter itself → mirror it on the button.
  function handleTelemetryAlarmFilter(ev: Event): void {
    alarmFilterActive = ((ev as CustomEvent).detail?.mode || 'ativado') === 'apenas_ativados';
    view.setAlarmFilterActive(alarmFilterActive);
  }
  function handleTelemetryAnnotationFilter(ev: Event): void {
    annotationFilterActive = ((ev as CustomEvent).detail?.mode || 'ativado') === 'apenas_com_anotacao';
    view.setAnnotationFilterActive(annotationFilterActive);
  }

  // Listeners only the opt-in features need (existing callers register none of them).
  const optionalListeners: Array<[string, EventListener]> = [];
  if (alarmTab) optionalListeners.push(['myio:closed-alarms-toggle', handleClosedAlarmsToggle]);
  if (config.showDeviceStatusFilter) optionalListeners.push(['myio:device-status-options', handleDeviceStatusOptions]);
  if (params.isFeatureVisible) optionalListeners.push(['myio:feature-visibility-ready', applyFeatureVisibility]);
  if (params.globalFilters) {
    optionalListeners.push(['myio:telemetry-alarm-filter-changed', handleTelemetryAlarmFilter]);
    optionalListeners.push(['myio:telemetry-annotation-filter-changed', handleTelemetryAnnotationFilter]);
  }

  function setupEventListeners(): void {
    optionalListeners.forEach(([type, h]) => window.addEventListener(type, h));
    window.addEventListener('myio:dashboard-state', handleDashboardState);
    window.addEventListener('myio:contract:loaded', handleContractLoaded);
    window.addEventListener('myio:energy-summary-ready', handleDataReady);
    window.addEventListener('myio:water-summary-ready', handleDataReady);
    window.addEventListener('myio:data-ready', handleDataReady);
    window.addEventListener('myio:telemetry:provide-data', handleDataReady);
    LogHelper.log('Event listeners registered');
  }

  function removeEventListeners(): void {
    optionalListeners.forEach(([type, h]) => window.removeEventListener(type, h));
    window.removeEventListener('myio:dashboard-state', handleDashboardState);
    window.removeEventListener('myio:contract:loaded', handleContractLoaded);
    window.removeEventListener('myio:energy-summary-ready', handleDataReady);
    window.removeEventListener('myio:water-summary-ready', handleDataReady);
    window.removeEventListener('myio:data-ready', handleDataReady);
    window.removeEventListener('myio:telemetry:provide-data', handleDataReady);
    LogHelper.log('Event listeners removed');
  }

  // ===========================================================================
  // Event emission
  // ===========================================================================

  function emit(event: HeaderShoppingEventType, ...args: unknown[]): void {
    const handlers = eventHandlers.get(event);
    if (handlers) {
      handlers.forEach((h) => h(...args));
    }
  }

  function on(event: HeaderShoppingEventType, handler: HeaderShoppingEventHandler): void {
    if (!eventHandlers.has(event)) {
      eventHandlers.set(event, new Set());
    }
    eventHandlers.get(event)!.add(handler);
  }

  function off(event: HeaderShoppingEventType, handler: HeaderShoppingEventHandler): void {
    eventHandlers.get(event)?.delete(handler);
  }

  // ===========================================================================
  // Instance methods
  // ===========================================================================

  function setDomain(domain: DomainType): void {
    currentDomain = domain;
    getWindow().__myioCurrentDomain = domain;
    view.updateControlsForDomain(domain);
  }

  function getDomain(): DomainType {
    return currentDomain;
  }

  function setThemeMode(mode: ThemeMode): void {
    view.setThemeMode(mode);
  }

  function getFilters(): {
    startDate: string | null;
    endDate: string | null;
    startAt: string | null;
    endAt: string | null;
    _displayRange: string | null;
  } {
    const startM = currentRange.start;
    const endM = currentRange.end;

    const displayFmt = 'DD/MM/YYYY HH:mm';
    const dateFmt = 'YYYY-MM-DD';
    const fullFmt = 'YYYY-MM-DD HH:mm:ss';

    return {
      startDate: startM?.format?.(dateFmt) ?? null,
      endDate: endM?.format?.(dateFmt) ?? null,
      startAt: startM?.format?.(fullFmt) ?? null,
      endAt: endM?.format?.(fullFmt) ?? null,
      _displayRange: startM && endM ? `${startM.format(displayFmt)} - ${endM.format(displayFmt)}` : null,
    };
  }

  function updateContractStatus(state: ContractState): void {
    view.updateContractStatus(state);
  }

  function setControlsEnabled(enabled: boolean): void {
    view.setControlsEnabled(enabled);
  }

  function triggerLoad(): void {
    view.clickLoad();
  }

  function triggerForceRefresh(skipConfirmation = false): void {
    if (skipConfirmation) {
      // Programmatic trigger - skip confirmation
      const btn = view.getElement().querySelector('#tbx-btn-force-refresh');
      if (btn) {
        btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }
    } else {
      view.clickForceRefresh();
    }
  }

  // RFC-0214: badge setters (controller pushes counts as orchestrators update).
  function setAlarmBadge(count: number, state?: AlarmBadgeState): void {
    view.setAlarmBadge(count, state);
  }
  function setTicketBadge(count: number, state?: TicketBadgeState): void {
    view.setTicketBadge(count, state);
  }
  function setAnnotationBadge(total: number, state?: AnnotationBadgeState): void {
    view.setAnnotationBadge(total, state);
  }
  function setAlarmFilterActive(active: boolean): void {
    alarmFilterActive = !!active;
    view.setAlarmFilterActive(active);
  }
  function setAnnotationFilterActive(active: boolean): void {
    annotationFilterActive = !!active;
    view.setAnnotationFilterActive(active);
  }
  function setLoadableDomains(codes: string[]): void {
    loadableDomains = Array.isArray(codes) ? codes.filter(Boolean).map(String) : [];
    view.setLoadableDomains(loadableDomains);
    if (currentDomain) view.updateControlsForDomain(currentDomain);
  }
  function setNotifButtonVisible(kind: HeaderNotifButtonKind, visible: boolean): void {
    view.setNotifButtonVisible(kind, visible);
  }

  function destroy(): void {
    LogHelper.log('Destroying component');
    taxonomyModal?.close();
    removeEventListeners();
    eventHandlers.clear();
    view.destroy();
  }

  // ===========================================================================
  // Initialize
  // ===========================================================================

  setupEventListeners();
  container.appendChild(element);

  // Initialize async components
  Promise.all([initDateRangePicker(), initAuth()]).catch((err) => {
    LogHelper.error('Initialization error:', err);
  });

  // Check if contract already loaded
  const existingContract = getWindow().CONTRACT_STATE;
  if (existingContract?.isLoaded) {
    view.updateContractStatus(existingContract);
  }

  // Check if domain already set
  if (isLoadable(currentDomain) || isAlarmTab(currentDomain)) {
    view.updateControlsForDomain(currentDomain);
  }

  // Opt-in features: restrict_view and a "Status Disp." state published before this mounted.
  applyFeatureVisibility();
  if (config.showDeviceStatusFilter) {
    setDeviceStatusOptions(getOrchestrator()?.deviceStatusFilterState);
  }

  LogHelper.log('Component mounted');

  // ===========================================================================
  // Return instance
  // ===========================================================================

  return {
    setDomain,
    getDomain,
    setThemeMode,
    getFilters,
    updateContractStatus,
    setControlsEnabled,
    triggerLoad,
    triggerForceRefresh,
    setAlarmBadge,
    setTicketBadge,
    setAnnotationBadge,
    setAlarmFilterActive,
    setAnnotationFilterActive,
    setLoadableDomains,
    setNotifButtonVisible,
    applyFeatureVisibility,
    setDeviceStatusOptions,
    setTaxonomyIssues,
    destroy,
    element,
    on,
    off,
  };
}
