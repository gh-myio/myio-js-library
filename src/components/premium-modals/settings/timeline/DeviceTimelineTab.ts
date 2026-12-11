/**
 * ED-1516: aba "Timeline" do SettingsModal — histórico do device em ordem cronológica,
 * no formato da Timeline do device no gcdr-web (ver `timelineModel.ts`).
 *
 * - Somente leitura. Carregada na primeira abertura da aba (lazy, quem chama decide).
 * - Funciona em shadow DOM: todo acesso passa por `this.container` e o CSS é injetado no
 *   `getRootNode()` do container (ShadowRoot ou `document.head`).
 * - OSs só quando `showWorkOrders` (usuários @myio — mesmo gate da aba OSs).
 */

import type { Annotation } from '../annotations/types';
import { fetchAllDeviceWorkOrders } from '../myio-ops/DeviceOpsTabs';
import type { DeviceOpsApiConfig, DeviceWorkOrder } from '../myio-ops/DeviceOpsTabs';
import {
  applyFilters,
  buildTimelineEvents,
  countLabel,
  facetCounts,
  formatDateTime,
  formatTime,
  groupByDay,
  isActiveAnnotation,
  relativeTime,
  sortEvents,
} from './timelineModel';
import type {
  FacetOption,
  TimelineEvent,
  TimelineFilters,
  TimelineIcon,
  TimelineOrder,
} from './timelineModel';

export interface DeviceTimelineDeviceInfo {
  label?: string | null;
  createdTime?: number | null;
  lastUpdatedTime?: number | null;
  lastActivityTime?: number | null;
}

/** Anotações + aviso de falha parcial (ex.: TB ok, GCDR fora). */
export interface TimelineAnnotationsResult {
  annotations: Annotation[];
  warning?: string | null;
}

export interface DeviceTimelineTabConfig {
  container: HTMLElement;
  /** Credenciais/ids do GCDR — mesmo `DeviceOpsApiConfig` das abas OSs/Incidentes. */
  api: DeviceOpsApiConfig;
  device: DeviceTimelineDeviceInfo;
  /** Busca e mostra as OSs (e os filtros Status/Tipo). Só para usuários @myio. */
  showWorkOrders: boolean;
  /**
   * Anotações ativas do device (a mesma lista da aba Anotações). `refresh` = recarregar da origem.
   * Rejeita quando nenhuma origem respondeu; falha parcial volta como `warning`.
   */
  loadAnnotations: (opts: { refresh: boolean }) => Promise<Annotation[] | TimelineAnnotationsResult>;
  /** Override para testes. Padrão: `fetchAllDeviceWorkOrders`. */
  fetchWorkOrders?: (api: DeviceOpsApiConfig) => Promise<DeviceWorkOrder[]>;
  /** Relógio (testes). */
  now?: () => number;
}

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

const STYLE_ID = 'myio-device-timeline-styles';

function esc(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string
  );
}

const ICONS: Record<
  TimelineIcon | 'chevron' | 'expand' | 'collapse' | 'refresh-btn' | 'filter' | 'inbox',
  string
> = {
  sparkles:
    '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  refresh:
    '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M3 21v-5h5"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  message:
    '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>',
  device: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 7h6M9 11h6M12 17h.01"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  collapse: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
  'refresh-btn':
    '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M3 21v-5h5"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  inbox:
    '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z"/>',
};

function icon(name: keyof typeof ICONS, size = 14): string {
  return `<svg class="dtl-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}

export class DeviceTimelineTab {
  private readonly container: HTMLElement;
  private readonly config: DeviceTimelineTabConfig;
  private readonly now: () => number;

  private state: LoadState = 'idle';
  private workOrders: DeviceWorkOrder[] = [];
  private annotations: Annotation[] = [];
  private woError: string | null = null;
  private annError: string | null = null;
  private loadSeq = 0;

  private filters: TimelineFilters = { statuses: [], types: [], showAnnotations: true };
  private order: TimelineOrder = 'desc';
  private filtersOpen = true;
  private timelineOpen = true;
  private fullscreen = false;

  private readonly onClick = (e: Event) => this.handleClick(e);
  private readonly onChange = (e: Event) => this.handleChange(e);
  private readonly onKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);

  constructor(config: DeviceTimelineTabConfig) {
    this.config = config;
    this.container = config.container;
    this.now = config.now ?? (() => Date.now());
  }

  /** Primeira carga: CSS, listeners e dados. */
  async init(): Promise<void> {
    this.injectStyles();
    this.container.addEventListener('click', this.onClick);
    this.container.addEventListener('change', this.onChange);
    this.container.addEventListener('keydown', this.onKeyDown);
    await this.load(false);
  }

  /** Recarrega OSs e anotações (botão Atualizar / Tentar novamente). */
  async reload(): Promise<void> {
    await this.load(true);
  }

  destroy(): void {
    this.loadSeq++;
    this.container.removeEventListener('click', this.onClick);
    this.container.removeEventListener('change', this.onChange);
    this.container.removeEventListener('keydown', this.onKeyDown);
    this.container.innerHTML = '';
  }

  // ── Data ──────────────────────────────────────────────────────────────

  private get hasGcdr(): boolean {
    return !!this.config.api.gcdrDeviceId;
  }

  private get loadsWorkOrders(): boolean {
    return this.config.showWorkOrders && this.hasGcdr;
  }

  private async load(refresh: boolean): Promise<void> {
    const seq = ++this.loadSeq;
    this.state = 'loading';
    this.render();

    const fetchWo =
      this.config.fetchWorkOrders ?? ((api: DeviceOpsApiConfig) => fetchAllDeviceWorkOrders(api));
    const [wo, ann] = await Promise.allSettled([
      this.loadsWorkOrders ? fetchWo(this.config.api) : Promise.resolve([] as DeviceWorkOrder[]),
      this.config.loadAnnotations({ refresh }),
    ]);
    if (seq !== this.loadSeq) return; // destruída ou recarregada no meio

    this.workOrders = wo.status === 'fulfilled' ? (wo.value ?? []) : [];
    this.woError = wo.status === 'rejected' ? this.describeError(wo.reason, 'OSs') : null;
    const annResult: TimelineAnnotationsResult =
      ann.status !== 'fulfilled'
        ? { annotations: [] }
        : Array.isArray(ann.value)
          ? { annotations: ann.value }
          : (ann.value ?? { annotations: [] });
    this.annotations = (annResult.annotations ?? []).filter(isActiveAnnotation);
    this.annError =
      ann.status === 'rejected' ? this.describeError(ann.reason, 'Anotações') : annResult.warning || null;
    if (wo.status === 'rejected') console.warn('[DeviceTimelineTab] work orders failed:', wo.reason);
    if (ann.status === 'rejected') console.warn('[DeviceTimelineTab] annotations failed:', ann.reason);

    // Nada carregou → estado de erro. Com uma das fontes ok, mostra o que veio e avisa.
    const annFailed = ann.status === 'rejected';
    const woFailedOrSkipped = !this.loadsWorkOrders || wo.status === 'rejected';
    this.state = annFailed && woFailedOrSkipped ? 'error' : 'ready';
    this.render();
  }

  private describeError(reason: unknown, what: string): string {
    const status = (reason as { status?: number })?.status;
    if (status === 401 || status === 403) return `${what} indisponíveis: sem permissão de leitura no GCDR.`;
    return `${what} indisponíveis no momento.`;
  }

  /** Eventos visíveis com filtros e ordem atuais (também usado nos testes via DOM). */
  private visibleEvents(): TimelineEvent[] {
    const all = buildTimelineEvents({
      device: { label: this.config.device.label, createdTime: this.config.device.createdTime },
      workOrders: this.workOrders,
      annotations: this.annotations,
    });
    return sortEvents(applyFilters(all, this.filters), this.order);
  }

  // ── Render ────────────────────────────────────────────────────────────

  private render(): void {
    if (this.state === 'loading' || this.state === 'idle') {
      this.container.innerHTML = `
        <div class="dtl-root">
          <div class="dtl-state dtl-state--loading" role="status">
            <span class="dtl-spinner" aria-hidden="true"></span>Carregando timeline…
          </div>
        </div>`;
      return;
    }
    if (this.state === 'error') {
      this.container.innerHTML = `
        <div class="dtl-root">
          ${this.noGcdrHTML()}
          <div class="dtl-state dtl-state--error" role="alert">
            <p>Não foi possível carregar a timeline.</p>
            <button type="button" class="dtl-btn" data-action="retry">${icon('refresh-btn')} Tentar novamente</button>
          </div>
        </div>`;
      return;
    }

    const events = this.visibleEvents();
    const warnings = [this.woError, this.annError].filter(Boolean) as string[];
    this.container.innerHTML = `
      <div class="dtl-root">
        ${this.noGcdrHTML()}
        ${warnings.map((w) => `<div class="dtl-warn" role="status">${esc(w)}</div>`).join('')}
        ${this.filtersHTML()}
        ${this.timelineHTML(events)}
      </div>`;
    if (this.fullscreen) this.container.querySelector<HTMLElement>('.dtl-timeline')?.focus();
  }

  private noGcdrHTML(): string {
    if (this.hasGcdr) return '';
    const d = this.config.device;
    return `
      <div class="dtl-notice" role="note">
        Dispositivo sem vínculo com o GCDR: a timeline completa não está disponível.
      </div>
      <div class="dtl-summary">
        <div class="dtl-summary__item"><span>Criado em</span><b>${esc(formatDateTime(d.createdTime))}</b></div>
        <div class="dtl-summary__item"><span>Última alteração</span><b>${esc(formatDateTime(d.lastUpdatedTime))}</b></div>
        <div class="dtl-summary__item"><span>Última atividade</span><b>${esc(formatDateTime(d.lastActivityTime))}</b></div>
      </div>`;
  }

  private facetHTML(
    name: 'status' | 'type',
    label: string,
    options: FacetOption[],
    selected: string[]
  ): string {
    if (!options.length) return '';
    const pills = options
      .map((o) => {
        const on = selected.includes(o.value);
        return `<button type="button" class="dtl-pill${on ? ' is-on' : ''}" data-facet="${name}" data-value="${esc(o.value)}" aria-pressed="${on}">
          ${esc(o.label)} <span class="dtl-pill__count">${o.count}</span>
        </button>`;
      })
      .join('');
    return `<div class="dtl-field"><span class="dtl-field__label">${label}</span><div class="dtl-pills" role="group" aria-label="${label}">${pills}</div></div>`;
  }

  private filtersHTML(): string {
    const facets = this.config.showWorkOrders ? facetCounts(this.workOrders) : { statuses: [], types: [] };
    const anyFacet = this.filters.statuses.length > 0 || this.filters.types.length > 0;
    return `
      <section class="dtl-card dtl-filters${this.filtersOpen ? '' : ' is-collapsed'}">
        <header class="dtl-card__header">
          <button type="button" class="dtl-card__toggle" data-action="toggle-filters" aria-expanded="${this.filtersOpen}">
            ${icon('filter')}<span class="dtl-card__title">Filtros</span>${icon('chevron')}
          </button>
        </header>
        <div class="dtl-card__body"${this.filtersOpen ? '' : ' hidden'}>
          ${this.facetHTML('status', 'Status', facets.statuses, this.filters.statuses)}
          ${this.facetHTML('type', 'Tipo', facets.types, this.filters.types)}
          <div class="dtl-filters__row">
            <label class="dtl-field dtl-field--inline">
              <span class="dtl-field__label">Ordenar</span>
              <select class="dtl-select" data-role="order">
                <option value="desc"${this.order === 'desc' ? ' selected' : ''}>Mais recentes</option>
                <option value="asc"${this.order === 'asc' ? ' selected' : ''}>Mais antigas</option>
              </select>
            </label>
            <label class="dtl-check">
              <input type="checkbox" data-role="annotations"${this.filters.showAnnotations ? ' checked' : ''} />
              <span>Anotações</span>
              <span class="dtl-badge" data-role="annotations-count">${this.annotations.length}</span>
            </label>
            ${anyFacet ? '<button type="button" class="dtl-link" data-action="clear-filters">Limpar filtros</button>' : ''}
          </div>
        </div>
      </section>`;
  }

  private eventHTML(e: TimelineEvent): string {
    const now = this.now();
    const scheduled =
      e.scheduledAt != null && e.scheduledAt > now
        ? `<span class="dtl-event__scheduled">Agendada para ${esc(formatDateTime(e.scheduledAt))}</span>`
        : '';
    const badges = e.badges
      .map((b) => `<span class="dtl-chip dtl-chip--${b.tone}">${esc(b.label)}</span>`)
      .join('');
    return `
      <li class="dtl-event" data-kind="${e.kind}" data-id="${esc(e.id)}">
        <span class="dtl-marker dtl-tone--${e.tone}" data-icon="${e.icon}">${icon(e.icon, 12)}</span>
        <div class="dtl-event__body">
          <div class="dtl-event__head">
            <span class="dtl-event__kind">${esc(e.itemLabel)}</span>
            <b class="dtl-event__title">${esc(e.title)}</b>
            ${badges}
          </div>
          ${e.text ? `<p class="dtl-event__text">${esc(e.text)}</p>` : ''}
          <div class="dtl-event__time">
            <span>${esc(formatTime(e.at))}</span>
            <span class="dtl-muted">· ${esc(relativeTime(e.at, now))}</span>
            ${scheduled}
          </div>
        </div>
      </li>`;
  }

  private timelineHTML(events: TimelineEvent[]): string {
    const groups = groupByDay(events, this.now());
    const body = events.length
      ? `<ol class="dtl-days">${groups
          .map(
            (g) => `
          <li class="dtl-day" data-day="${g.key}">
            <div class="dtl-day__header"><span>${esc(g.label)}</span> <span class="dtl-day__count">· ${esc(g.countLabel)}</span></div>
            <ol class="dtl-events">${g.events.map((e) => this.eventHTML(e)).join('')}</ol>
          </li>`
          )
          .join('')}</ol>`
      : `<div class="dtl-state dtl-state--empty">${icon('inbox', 28)}<p>Nenhum evento</p></div>`;
    return `
      <section class="dtl-card dtl-timeline${this.timelineOpen ? '' : ' is-collapsed'}${this.fullscreen ? ' is-fullscreen' : ''}" tabindex="-1"${
        this.fullscreen ? ' role="dialog" aria-modal="true" aria-label="Timeline"' : ''
      }>
        <header class="dtl-card__header">
          <button type="button" class="dtl-card__toggle" data-action="toggle-timeline" aria-expanded="${this.timelineOpen}">
            <span class="dtl-card__title">Timeline</span>
            <span class="dtl-card__meta" data-role="total">· ${esc(countLabel(events.length))}</span>
            ${icon('chevron')}
          </button>
          <div class="dtl-card__actions">
            <button type="button" class="dtl-icon-btn" data-action="refresh" title="Atualizar" aria-label="Atualizar">${icon('refresh-btn')}</button>
            <button type="button" class="dtl-icon-btn" data-action="fullscreen" title="${this.fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}" aria-label="${
              this.fullscreen ? 'Sair da tela cheia' : 'Tela cheia'
            }" aria-pressed="${this.fullscreen}">${icon(this.fullscreen ? 'collapse' : 'expand')}</button>
          </div>
        </header>
        <div class="dtl-card__body"${this.timelineOpen ? '' : ' hidden'}>${body}</div>
      </section>`;
  }

  // ── Events ────────────────────────────────────────────────────────────

  private handleClick(e: Event): void {
    const target = e.target as HTMLElement | null;
    const el = target?.closest<HTMLElement>('[data-action], [data-facet]');
    if (!el || !this.container.contains(el)) return;

    const facet = el.dataset.facet;
    if (facet) {
      const key = facet === 'status' ? 'statuses' : 'types';
      const value = String(el.dataset.value);
      const list = this.filters[key];
      this.filters = {
        ...this.filters,
        [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value],
      };
      this.render();
      return;
    }

    switch (el.dataset.action) {
      case 'toggle-filters':
        this.filtersOpen = !this.filtersOpen;
        this.render();
        break;
      case 'toggle-timeline':
        this.timelineOpen = !this.timelineOpen;
        this.render();
        break;
      case 'fullscreen':
        this.fullscreen = !this.fullscreen;
        if (this.fullscreen) this.timelineOpen = true;
        this.render();
        break;
      case 'clear-filters':
        this.filters = { ...this.filters, statuses: [], types: [] };
        this.render();
        break;
      case 'refresh':
      case 'retry':
        void this.reload();
        break;
    }
  }

  private handleChange(e: Event): void {
    const el = e.target as HTMLInputElement | HTMLSelectElement | null;
    const role = el?.dataset?.role;
    if (role === 'order') {
      this.order = el!.value === 'asc' ? 'asc' : 'desc';
      this.render();
    } else if (role === 'annotations') {
      this.filters = { ...this.filters, showAnnotations: (el as HTMLInputElement).checked };
      this.render();
    }
  }

  /** Esc sai da tela cheia sem fechar a modal (o keydown da modal escuta mais acima). */
  private handleKeyDown(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || !this.fullscreen) return;
    e.preventDefault();
    e.stopPropagation();
    this.fullscreen = false;
    this.render();
  }

  // ── Styles ────────────────────────────────────────────────────────────

  private injectStyles(): void {
    const rootNode = this.container.getRootNode();
    const isShadow = typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot;
    const host: ParentNode & Node = isShadow ? (rootNode as ShadowRoot) : document.head;
    if (host.querySelector(`style[data-style-id="${STYLE_ID}"]`)) return;
    const style = document.createElement('style');
    style.setAttribute('data-style-id', STYLE_ID);
    style.textContent = TIMELINE_CSS;
    host.appendChild(style);
  }
}

const TIMELINE_CSS = `
  .dtl-root { font-family: 'Nunito', system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1f2937; padding: 4px 2px 20px; display: flex; flex-direction: column; gap: 12px; }
  .dtl-root button, .dtl-root select, .dtl-root input { font-family: inherit; }
  .dtl-icon { flex: 0 0 auto; display: inline-block; vertical-align: middle; }
  .dtl-muted { color: #9ca3af; }

  .dtl-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; box-shadow: 0 1px 2px rgba(16,24,40,.05); overflow: hidden; }
  .dtl-card__header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 14px; border-bottom: 1px solid #f1f5f9; }
  .dtl-card.is-collapsed .dtl-card__header { border-bottom: none; }
  .dtl-card__toggle { display: inline-flex; align-items: center; gap: 8px; background: none; border: none; padding: 0; cursor: pointer; color: #111827; font-size: 14px; font-weight: 700; }
  .dtl-card__toggle .dtl-icon:last-child { transition: transform .15s ease; color: #6b7280; }
  .dtl-card.is-collapsed .dtl-card__toggle .dtl-icon:last-child { transform: rotate(-90deg); }
  .dtl-card__meta { font-size: 12px; font-weight: 600; color: #6b7280; }
  .dtl-card__actions { display: inline-flex; gap: 4px; }
  .dtl-card__body { padding: 12px 14px; background: #fff; }
  .dtl-card__body[hidden] { display: none; }
  .dtl-icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 8px; border: 1px solid #e5e7eb; background: #fff; color: #4b5563; cursor: pointer; }
  .dtl-icon-btn:hover { background: #f3f4f6; color: #111827; }

  .dtl-field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 10px; }
  .dtl-field--inline { flex-direction: row; align-items: center; gap: 8px; margin-bottom: 0; }
  .dtl-field__label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: #6b7280; }
  .dtl-pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .dtl-pill { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; border: 1px solid #e5e7eb; background: #f9fafb; color: #374151; font-size: 12px; font-weight: 600; cursor: pointer; }
  .dtl-pill.is-on { background: #ede9fe; border-color: #a78bfa; color: #5b21b6; }
  .dtl-pill__count { font-size: 11px; color: #6b7280; }
  .dtl-pill.is-on .dtl-pill__count { color: #6d28d9; }
  .dtl-filters__row { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; }
  .dtl-select { font-size: 12px; padding: 4px 8px; border-radius: 8px; border: 1px solid #d1d5db; background: #fff; color: #111827; }
  .dtl-check { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: #374151; cursor: pointer; }
  .dtl-badge { display: inline-block; min-width: 20px; padding: 1px 7px; border-radius: 999px; background: #e0f2fe; color: #0369a1; font-size: 11px; font-weight: 700; text-align: center; }
  .dtl-link { background: none; border: none; padding: 0; color: #6d28d9; font-size: 12px; font-weight: 600; cursor: pointer; text-decoration: underline; }

  .dtl-days, .dtl-events { list-style: none; margin: 0; padding: 0; }
  .dtl-day + .dtl-day { margin-top: 14px; }
  .dtl-day__header { position: sticky; top: 0; z-index: 1; display: flex; gap: 6px; padding: 6px 0; background: #fff; font-size: 11px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: #4b5563; }
  .dtl-day__count { color: #9ca3af; font-weight: 700; }
  .dtl-events { position: relative; margin-left: 12px; padding-left: 24px; border-left: 2px solid #e5e7eb; }
  .dtl-event { position: relative; padding: 6px 0 10px; }
  .dtl-marker { position: absolute; left: -37px; top: 6px; display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; color: #fff; box-shadow: 0 0 0 4px #fff; }
  .dtl-event__head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .dtl-event__kind { font-size: 11px; font-weight: 600; color: #9ca3af; }
  .dtl-event__title { font-size: 13px; font-weight: 700; color: #111827; }
  .dtl-event__text { margin: 4px 0 0; font-size: 13px; line-height: 1.45; color: #374151; white-space: pre-line; overflow-wrap: anywhere; }
  .dtl-event__time { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; font-size: 11.5px; color: #6b7280; font-variant-numeric: tabular-nums; }
  .dtl-event__scheduled { color: #b45309; font-weight: 600; }

  .dtl-chip { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; white-space: nowrap; background: #f3f4f6; color: #374151; }
  .dtl-chip--blue { background: #dbeafe; color: #1d4ed8; }
  .dtl-chip--red { background: #fee2e2; color: #b91c1c; }
  .dtl-chip--amber { background: #fef3c7; color: #b45309; }
  .dtl-chip--green { background: #dcfce7; color: #15803d; }
  .dtl-chip--purple, .dtl-chip--violet { background: #ede9fe; color: #6d28d9; }
  .dtl-chip--slate { background: #e2e8f0; color: #334155; }
  .dtl-chip--sky { background: #e0f2fe; color: #0369a1; }
  .dtl-chip--emerald { background: #d1fae5; color: #047857; }

  .dtl-tone--gray { background: #9ca3af; }
  .dtl-tone--blue { background: #3b82f6; }
  .dtl-tone--red { background: #ef4444; }
  .dtl-tone--amber { background: #f59e0b; }
  .dtl-tone--green { background: #22c55e; }
  .dtl-tone--purple { background: #a855f7; }
  .dtl-tone--violet { background: #8b5cf6; }
  .dtl-tone--slate { background: #64748b; }
  .dtl-tone--sky { background: #0ea5e9; }
  .dtl-tone--emerald { background: #10b981; }

  .dtl-state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 32px 16px; text-align: center; color: #6b7280; font-size: 13px; }
  .dtl-state p { margin: 0; }
  .dtl-state--loading { flex-direction: row; }
  .dtl-state--error { color: #b91c1c; }
  .dtl-spinner { width: 16px; height: 16px; border-radius: 50%; border: 2px solid #e5e7eb; border-top-color: #7c3aed; animation: dtl-spin .8s linear infinite; }
  @keyframes dtl-spin { to { transform: rotate(360deg); } }
  .dtl-btn { display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; border-radius: 8px; border: 1px solid #d1d5db; background: #fff; color: #111827; font-size: 13px; font-weight: 600; cursor: pointer; }
  .dtl-btn:hover { background: #f3f4f6; }

  .dtl-notice { background: #f1ecfa; color: #3e1a7d; border-radius: 8px; padding: 8px 12px; font-size: 12px; }
  .dtl-warn { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; border-radius: 8px; padding: 8px 12px; font-size: 12px; }
  .dtl-summary { display: flex; flex-wrap: wrap; gap: 10px; }
  .dtl-summary__item { flex: 1 1 150px; border: 1px solid #e5e7eb; border-radius: 10px; padding: 8px 12px; background: #fff; }
  .dtl-summary__item span { display: block; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: #6b7280; }
  .dtl-summary__item b { font-size: 13px; color: #111827; }

  .dtl-timeline.is-fullscreen { position: fixed; inset: 16px; z-index: 2147483000; display: flex; flex-direction: column; box-shadow: 0 24px 64px rgba(0,0,0,.35); }
  .dtl-timeline.is-fullscreen .dtl-card__body { flex: 1 1 auto; overflow: auto; }
  .dtl-timeline:focus { outline: none; }

  .theme-dark .dtl-root { color: #e5e7eb; }
  .theme-dark .dtl-card, .theme-dark .dtl-card__body, .theme-dark .dtl-summary__item, .theme-dark .dtl-icon-btn, .theme-dark .dtl-btn, .theme-dark .dtl-select { background: #111827; border-color: #374151; color: #e5e7eb; }
  .theme-dark .dtl-card__header { border-color: #1f2937; }
  .theme-dark .dtl-card__toggle, .theme-dark .dtl-event__title, .theme-dark .dtl-summary__item b { color: #f9fafb; }
  .theme-dark .dtl-event__text, .theme-dark .dtl-check { color: #d1d5db; }
  .theme-dark .dtl-day__header { color: #d1d5db; background: #111827; }
  .theme-dark .dtl-events { border-color: #374151; }
  .theme-dark .dtl-marker { box-shadow: 0 0 0 4px #111827; }
  .theme-dark .dtl-pill { background: #1f2937; border-color: #374151; color: #e5e7eb; }
  .theme-dark .dtl-pill.is-on { background: #4c1d95; border-color: #7c3aed; color: #ede9fe; }
  .theme-dark .dtl-pill.is-on .dtl-pill__count { color: #ddd6fe; }
  .theme-dark .dtl-icon-btn:hover, .theme-dark .dtl-btn:hover { background: #1f2937; }
  .theme-dark .dtl-chip { background: #1f2937; color: #e5e7eb; }
  .theme-dark .dtl-chip--blue { background: rgba(30,58,138,.45); color: #93c5fd; }
  .theme-dark .dtl-chip--red { background: rgba(127,29,29,.45); color: #fca5a5; }
  .theme-dark .dtl-chip--amber { background: rgba(120,53,15,.45); color: #fcd34d; }
  .theme-dark .dtl-chip--green { background: rgba(20,83,45,.45); color: #86efac; }
  .theme-dark .dtl-chip--purple, .theme-dark .dtl-chip--violet { background: rgba(76,29,149,.45); color: #c4b5fd; }
  .theme-dark .dtl-chip--slate { background: #334155; color: #e2e8f0; }
  .theme-dark .dtl-chip--sky { background: rgba(12,74,110,.5); color: #7dd3fc; }
  .theme-dark .dtl-chip--emerald { background: rgba(6,78,59,.5); color: #6ee7b7; }
  .theme-dark .dtl-badge { background: rgba(12,74,110,.5); color: #7dd3fc; }
  .theme-dark .dtl-notice { background: #2e1065; color: #ddd6fe; }
  .theme-dark .dtl-warn { background: rgba(120,53,15,.35); color: #fcd34d; border-color: #78350f; }
  .theme-dark .dtl-link { color: #c4b5fd; }
`;
