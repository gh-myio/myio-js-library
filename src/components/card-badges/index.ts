/**
 * Card alarm/ticket/incident badges — shared decoration helpers
 * (RFC-0183 / RFC-0198 / RFC-0232).
 *
 * Lifted from the v-5.2.0 TELEMETRY widget controller so every consumer that
 * renders device cards (TELEMETRY, MAIN_BAS, v-5.4.0 grid) can decorate them
 * from a single source instead of keeping private copies.
 *
 * Data sources (window globals, all optional):
 * - `window.AlarmServiceOrchestrator.getAlarmCountForDevice(gcdrDeviceId)`
 * - `window.TicketServiceOrchestrator.getTicketCountForDevice(identifier)`
 *   with a per-device `tickets_items` SERVER_SCOPE JSON fallback, gated by
 *   `window.MyIOUtils.ticketsEnabled === true`.
 * - `window.IncidentServiceOrchestrator.getIncidentCountForDevice(gcdrDeviceId)`
 *   — count of interpolated/fabricated readings (RFC-0232 "Incidentes").
 *
 * All three badges are always inserted in the DOM (hidden when count = 0) so
 * the refresh functions can light them up when the orchestrators finish
 * loading after the cards rendered — the common case outside the shopping
 * dashboard, where panels mount before the prefetch resolves.
 */

const ALARM_STYLES_ID = 'myio-alarm-badge-styles';
const TICKET_STYLES_ID = 'myio-ticket-badge-styles';
const INCIDENT_STYLES_ID = 'myio-incident-badge-styles';

declare global {
  interface Window {
    AlarmServiceOrchestrator?: {
      getAlarmCountForDevice?: (gcdrDeviceId: string) => number;
    };
    TicketServiceOrchestrator?: {
      getTicketCountForDevice?: (identifier: string) => number;
    };
    IncidentServiceOrchestrator?: {
      getIncidentCountForDevice?: (gcdrDeviceId: string) => number;
    };
  }
}

export interface AlarmBadgeOptions {
  /** Custom counter (e.g. to filter offline alarms). Default: AlarmServiceOrchestrator. */
  getCount?: (gcdrDeviceId: string) => number;
}

export interface TicketBadgeOptions {
  /** Overrides the `window.MyIOUtils.ticketsEnabled === true` gate. */
  gateOpen?: boolean;
}

export interface IncidentBadgeOptions {
  /** Custom counter. Default: IncidentServiceOrchestrator. */
  getCount?: (gcdrDeviceId: string) => number;
}

function injectAlarmBadgeStyles(): void {
  if (document.getElementById(ALARM_STYLES_ID)) return;
  const s = document.createElement('style');
  s.id = ALARM_STYLES_ID;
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

function injectTicketBadgeStyles(): void {
  if (document.getElementById(TICKET_STYLES_ID)) return;
  const s = document.createElement('style');
  s.id = TICKET_STYLES_ID;
  s.textContent = `
    /* Mini clone of .tbx-btn-ticket-notif */
    .myio-ticket-badge {
      position: absolute;
      bottom: 6px;
      left: 6px;
      width: 24px;
      height: 24px;
      background: rgba(8, 145, 178, 0.12);
      color: #0891b2;
      border: 1px solid rgba(8, 145, 178, 0.25);
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s;
    }
    .myio-ticket-badge:hover {
      background: rgba(8, 145, 178, 0.22);
      border-color: rgba(8, 145, 178, 0.45);
    }
    /* Count pill — clone of .tbx-ticket-badge */
    .myio-ticket-badge-count {
      position: absolute;
      top: -5px;
      right: -5px;
      min-width: 14px;
      height: 14px;
      padding: 0 3px;
      border-radius: 7px;
      background: #0891b2;
      color: #fff;
      font-size: 9px;
      font-weight: 700;
      line-height: 14px;
      text-align: center;
      pointer-events: none;
      box-shadow: 0 1px 3px rgba(0,0,0,0.3);
    }
  `;
  document.head.appendChild(s);
}

function injectIncidentBadgeStyles(): void {
  if (document.getElementById(INCIDENT_STYLES_ID)) return;
  const s = document.createElement('style');
  s.id = INCIDENT_STYLES_ID;
  s.textContent = `
    /* Stacked directly under .myio-alarm-badge (same corner, same shape) */
    .myio-incident-badge {
      position: absolute;
      top: 28px;
      left: 6px;
      background: #7C3AED;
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

function defaultAlarmCount(gcdrDeviceId: string): number {
  const aso = window.AlarmServiceOrchestrator;
  return aso?.getAlarmCountForDevice?.(gcdrDeviceId) ?? 0;
}

function alarmTitle(count: number): string {
  return `${count} alarme${count !== 1 ? 's' : ''} ativo${count !== 1 ? 's' : ''}`;
}

function ticketTitle(count: number): string {
  return count > 0 ? `${count} chamado${count !== 1 ? 's' : ''} aberto${count !== 1 ? 's' : ''}` : 'Chamados';
}

function defaultIncidentCount(gcdrDeviceId: string): number {
  const iso = window.IncidentServiceOrchestrator;
  return iso?.getIncidentCountForDevice?.(gcdrDeviceId) ?? 0;
}

function incidentTitle(count: number): string {
  return `${count} incidente${count !== 1 ? 's' : ''} de interpolação`;
}

/**
 * RFC-0183: Append an alarm badge (red bell) to a card element. The badge is
 * always inserted (hidden when count = 0) so refreshAlarmBadges() can update
 * it when the AlarmServiceOrchestrator loads later.
 */
export function addAlarmBadge(
  cardElement: HTMLElement | null | undefined,
  gcdrDeviceId: string | null | undefined,
  opts?: AlarmBadgeOptions,
): void {
  if (!cardElement || !gcdrDeviceId) return;
  if (cardElement.querySelector(`[data-alarm-device-id="${gcdrDeviceId}"]`)) return;

  const count = (opts?.getCount ?? defaultAlarmCount)(gcdrDeviceId);

  injectAlarmBadgeStyles();
  if (cardElement.style) cardElement.style.position = 'relative';

  const badge = document.createElement('div');
  badge.className = 'myio-alarm-badge';
  badge.setAttribute('data-alarm-device-id', gcdrDeviceId);
  badge.style.display = count > 0 ? '' : 'none';
  badge.title = alarmTitle(count);
  badge.innerHTML =
    '<svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" aria-hidden="true">' +
    '<path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6V11c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/>' +
    '</svg>' +
    `<span>${count > 99 ? '99+' : count}</span>`;
  cardElement.appendChild(badge);
}

/**
 * Refresh every alarm badge on the page (e.g. on myio:alarms-updated or after
 * the alarm prefetch resolves) without re-rendering the cards.
 */
export function refreshAlarmBadges(opts?: AlarmBadgeOptions): void {
  const getCount = opts?.getCount ?? defaultAlarmCount;
  document.querySelectorAll<HTMLElement>('.myio-alarm-badge[data-alarm-device-id]').forEach((badge) => {
    const gcdrDeviceId = badge.getAttribute('data-alarm-device-id');
    if (!gcdrDeviceId) return;
    const count = getCount(gcdrDeviceId);
    const span = badge.querySelector('span');
    if (count > 0) {
      badge.style.display = '';
      badge.title = alarmTitle(count);
      if (span) span.textContent = count > 99 ? '99+' : String(count);
    } else {
      badge.style.display = 'none';
    }
  });
}

/**
 * RFC-0198: Append a ticket badge (headphone icon + count pill) to a card
 * element. Always inserted (hidden when count = 0 or the tickets gate is
 * closed) so refreshTicketBadges() can update it on myio:tickets-ready.
 * Count source: TicketServiceOrchestrator, falling back to the device's
 * `tickets_items` SERVER_SCOPE JSON (open states: 2, 3, 6).
 */
export function addTicketBadge(
  cardElement: HTMLElement | null | undefined,
  identifier: string | null | undefined,
  ticketsItemsRaw?: unknown,
  opts?: TicketBadgeOptions,
): void {
  if (!cardElement || !identifier) return;
  if (cardElement.querySelector(`[data-ticket-identifier="${identifier}"]`)) return;

  const tso = window.TicketServiceOrchestrator;
  let count = tso?.getTicketCountForDevice?.(identifier) ?? 0;

  if (count === 0 && ticketsItemsRaw) {
    try {
      const parsed =
        typeof ticketsItemsRaw === 'string' ? JSON.parse(ticketsItemsRaw) : ticketsItemsRaw;
      const summaries = Array.isArray(parsed)
        ? parsed
        : ((parsed as { items?: unknown[] })?.items ?? []);
      count = (summaries as Array<{ status?: number }>).filter((t) =>
        [2, 3, 6].includes(t?.status as number),
      ).length;
    } catch {
      /* malformed attribute — keep count = 0 */
    }
  }

  injectTicketBadgeStyles();
  if (cardElement.style) cardElement.style.position = 'relative';

  const gateOpen =
    opts?.gateOpen ?? (window as { MyIOUtils?: { ticketsEnabled?: boolean } }).MyIOUtils?.ticketsEnabled === true;

  const badge = document.createElement('div');
  badge.className = 'myio-ticket-badge';
  badge.setAttribute('data-ticket-identifier', identifier);
  badge.style.display = count > 0 && gateOpen ? '' : 'none';
  badge.title = ticketTitle(count);
  badge.innerHTML =
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/>' +
    '<path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z"/>' +
    '<path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>' +
    '</svg>' +
    (count > 0 ? `<span class="myio-ticket-badge-count">${count > 99 ? '99+' : count}</span>` : '');
  cardElement.appendChild(badge);
}

/**
 * Refresh every ticket badge on the page (call on myio:tickets-ready).
 */
export function refreshTicketBadges(opts?: TicketBadgeOptions): void {
  const tso = window.TicketServiceOrchestrator;
  if (!tso?.getTicketCountForDevice) return;
  const gateOpen =
    opts?.gateOpen ?? (window as { MyIOUtils?: { ticketsEnabled?: boolean } }).MyIOUtils?.ticketsEnabled === true;

  if (!gateOpen) {
    document.querySelectorAll<HTMLElement>('.myio-ticket-badge').forEach((el) => {
      el.style.display = 'none';
    });
    return;
  }

  document
    .querySelectorAll<HTMLElement>('.myio-ticket-badge[data-ticket-identifier]')
    .forEach((badge) => {
      const identifier = badge.getAttribute('data-ticket-identifier');
      if (!identifier) return;
      const count = tso.getTicketCountForDevice!(identifier);
      if (count > 0) {
        badge.style.display = '';
        badge.title = ticketTitle(count);
        let pill = badge.querySelector<HTMLElement>('.myio-ticket-badge-count');
        if (!pill) {
          pill = document.createElement('span');
          pill.className = 'myio-ticket-badge-count';
          badge.appendChild(pill);
        }
        pill.textContent = count > 99 ? '99+' : String(count);
      } else {
        badge.style.display = 'none';
      }
    });
}

/**
 * RFC-0232: Append an incident badge (violet warning triangle) directly below
 * the alarm badge, for devices with interpolated/fabricated telemetry slots
 * (see the Central Settings "Incidentes" admin tab). Always inserted (hidden
 * when count = 0) so refreshIncidentBadges() can update it when
 * IncidentServiceOrchestrator loads later.
 */
export function addIncidentBadge(
  cardElement: HTMLElement | null | undefined,
  gcdrDeviceId: string | null | undefined,
  opts?: IncidentBadgeOptions,
): void {
  if (!cardElement || !gcdrDeviceId) return;
  if (cardElement.querySelector(`[data-incident-device-id="${gcdrDeviceId}"]`)) return;

  const count = (opts?.getCount ?? defaultIncidentCount)(gcdrDeviceId);

  injectIncidentBadgeStyles();
  if (cardElement.style) cardElement.style.position = 'relative';

  const badge = document.createElement('div');
  badge.className = 'myio-incident-badge';
  badge.setAttribute('data-incident-device-id', gcdrDeviceId);
  badge.style.display = count > 0 ? '' : 'none';
  badge.title = incidentTitle(count);
  badge.innerHTML =
    '<svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" aria-hidden="true">' +
    '<path d="M12 2L1 21h22L12 2z"/>' +
    '</svg>' +
    `<span>${count > 99 ? '99+' : count}</span>`;
  cardElement.appendChild(badge);
}

/**
 * Refresh every incident badge on the page (e.g. on myio:incidents-updated)
 * without re-rendering the cards.
 */
export function refreshIncidentBadges(opts?: IncidentBadgeOptions): void {
  const getCount = opts?.getCount ?? defaultIncidentCount;
  document.querySelectorAll<HTMLElement>('.myio-incident-badge[data-incident-device-id]').forEach((badge) => {
    const gcdrDeviceId = badge.getAttribute('data-incident-device-id');
    if (!gcdrDeviceId) return;
    const count = getCount(gcdrDeviceId);
    const span = badge.querySelector('span');
    if (count > 0) {
      badge.style.display = '';
      badge.title = incidentTitle(count);
      if (span) span.textContent = count > 99 ? '99+' : String(count);
    } else {
      badge.style.display = 'none';
    }
  });
}

// ============================================================================
// RFC-0105 / RFC-0203: annotation indicator (one mini badge per annotation type)
// ============================================================================

const ANNOTATION_STYLES_ID = 'annotation-type-badges-styles';

/** The fields of an annotation the indicator reads (RFC-0104 `Annotation` is a superset). */
export interface CardAnnotation {
  type?: string;
  status?: string;
  text?: string;
  createdAt?: string;
  dueDate?: string;
  createdBy?: { name?: string } | null;
}

export interface AnnotationBadgeOptions {
  /** Device label for the tooltip title. */
  deviceLabel?: string;
  /** Premium tooltip (the library `InfoTooltip`); without it the badge only carries a `title`. */
  tooltip?: {
    show: (trigger: HTMLElement, options: { icon: string; title: string; content: string }) => void;
    startDelayedHide: () => void;
  } | null;
}

const ANNOTATION_TYPE_ORDER = ['pending', 'maintenance', 'activity', 'observation'] as const;
const ANNOTATION_TYPE_CONFIG: Record<string, { color: string; icon: string; label: string }> = {
  pending: { color: '#d63031', icon: '⚠️', label: 'Pendência' },
  maintenance: { color: '#e17055', icon: '🔧', label: 'Manutenção' },
  activity: { color: '#00b894', icon: '✓', label: 'Atividade' },
  observation: { color: '#0984e3', icon: '📝', label: 'Observação' },
};

function injectAnnotationBadgeStyles(): void {
  if (document.getElementById(ANNOTATION_STYLES_ID)) return;
  const s = document.createElement('style');
  s.id = ANNOTATION_STYLES_ID;
  s.textContent = `
    .annotation-type-badges {
      position: absolute;
      top: 50%;
      right: 6px;
      transform: translateY(-50%);
      display: flex;
      flex-direction: column;
      gap: 4px;
      z-index: 10;
    }
    .annotation-type-badge {
      position: relative;
      width: 22px;
      height: 22px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      cursor: pointer;
      transition: all 0.2s ease;
      box-shadow: 0 1px 3px rgba(0,0,0,0.15);
    }
    .annotation-type-badge:hover {
      transform: scale(1.15);
      box-shadow: 0 2px 8px rgba(0,0,0,0.25);
    }
    .annotation-type-badge__count {
      position: absolute;
      top: -4px;
      right: -4px;
      min-width: 14px;
      height: 14px;
      padding: 0 3px;
      background: #1a1a2e;
      color: white;
      border-radius: 7px;
      font-size: 9px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
    }
  `;
  document.head.appendChild(s);
}

function escapeBadgeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function annotationDate(iso?: string): string {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR') : '';
}

function annotationTooltipContent(
  list: CardAnnotation[],
  config: { color: string; label: string },
): string {
  const now = Date.now();
  const overdue = list.filter((a) => a.dueDate && new Date(a.dueDate).getTime() < now).length;
  const warning = overdue
    ? `<div style="color:#d63031;padding:8px 12px;background:#fff5f5;border-radius:6px;margin-bottom:12px;font-size:11px;font-weight:500;">⚠️ ${overdue} anotação(ões) vencida(s)</div>`
    : '';
  const rows = list
    .slice(0, 5)
    .map((a) => {
      const due = annotationDate(a.dueDate);
      return `<div class="myio-info-tooltip__row" style="flex-direction:column;align-items:flex-start;gap:4px;padding:8px 0;border-bottom:1px solid #f1f5f9;">
        <div style="font-weight:500;color:#1a1a2e;font-size:12px;line-height:1.4;">"${escapeBadgeHtml(a.text)}"</div>
        <div style="font-size:10px;color:#868e96;">${escapeBadgeHtml(a.createdBy?.name || 'N/A')} • ${annotationDate(a.createdAt)}${due ? ` • Vence: ${due}` : ''}</div>
      </div>`;
    })
    .join('');
  const more =
    list.length > 5
      ? `<div style="font-size:11px;color:#6c757d;margin-top:8px;text-align:center;">+ ${list.length - 5} mais...</div>`
      : '';
  return `<div class="myio-info-tooltip__section">
    <div class="myio-info-tooltip__section-title">
      <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${config.color};"></span>
      ${config.label} (${list.length})
    </div>
    ${warning}${rows}${more}
  </div>`;
}

/**
 * Replace a card's annotation indicator with one mini badge per annotation type that has at
 * least one non-archived annotation (pending, maintenance, activity, observation — `system`
 * annotations are not user-facing). Passing no active annotation removes the indicator, so the
 * same call serves the first render and every later refresh. Returns the container, or null.
 */
export function setAnnotationBadges(
  cardElement: HTMLElement | null | undefined,
  annotations: CardAnnotation[] | null | undefined,
  opts: AnnotationBadgeOptions = {},
): HTMLElement | null {
  if (!cardElement) return null;
  cardElement.querySelector(':scope > .annotation-type-badges')?.remove();

  const active = (annotations || []).filter((a) => a && a.status !== 'archived');
  const byType: Record<string, CardAnnotation[]> = {};
  for (const a of active) {
    if (a.type && ANNOTATION_TYPE_CONFIG[a.type]) (byType[a.type] ||= []).push(a);
  }
  const types = ANNOTATION_TYPE_ORDER.filter((t) => byType[t]?.length);
  if (!types.length) return null;

  injectAnnotationBadgeStyles();
  if (cardElement.style) cardElement.style.position = 'relative';

  const container = document.createElement('div');
  container.className = 'annotation-type-badges';
  for (const type of types) {
    const config = ANNOTATION_TYPE_CONFIG[type];
    const list = byType[type];
    const badge = document.createElement('div');
    badge.className = 'annotation-type-badge';
    badge.setAttribute('data-annotation-type', type);
    badge.style.background = config.color;
    badge.innerHTML = `<span>${config.icon}</span><span class="annotation-type-badge__count">${list.length}</span>`;
    const tooltip = opts.tooltip;
    if (tooltip) {
      badge.addEventListener('mouseenter', () => {
        tooltip.show(badge, {
          icon: config.icon,
          title: opts.deviceLabel ? `${config.label} - ${opts.deviceLabel}` : config.label,
          content: annotationTooltipContent(list, config),
        });
      });
      badge.addEventListener('mouseleave', () => tooltip.startDelayedHide());
    } else {
      badge.title = `${config.label} (${list.length})`;
    }
    container.appendChild(badge);
  }
  cardElement.appendChild(container);
  return container;
}
