/**
 * RFC-0214 — hover panels for the header-shopping notification buttons
 * (🔔 alarms / 🎫 tickets / ✏️ annotations).
 *
 * Moved out of the v-5.4.0 controller so the controller only wires data sources:
 *  - 🔔 alarms      → the rich `AlarmNotificationTooltip` when the caller provides it, otherwise a
 *                     lightweight summary (count by state + the 10 most recent);
 *  - 🎫 tickets     → lightweight summary (count by status + the 10 most recent); a row click
 *                     calls `onTicketOpen`;
 *  - ✏️ annotations → the `HeaderAnnotationsPanel` (hover open / delayed hide).
 *
 * The component depends on callbacks only (no `window.*Orchestrator` access), and queries the
 * buttons through `root.querySelector` (works inside a shadow root) with a `data-bound` guard.
 */

import { selectVisibleAlarms, type RawCustomerAlarm } from '../../services/alarm/AlarmServiceOrchestrator';

export interface HeaderNotifTicket {
  id: string | number;
  subject?: string;
  /** FreshDesk status code (2 open, 3 pending, 6 waiting…). */
  status?: string | number;
  [key: string]: unknown;
}

/** Subset of the library `AlarmNotificationTooltip` singleton used here. */
export interface HeaderAlarmTooltipLike {
  show(anchor: HTMLElement): void;
  hide(): void;
  _hideTimer?: ReturnType<typeof setTimeout> | null;
  _isMouseOver?: boolean;
  _isPinned?: boolean;
  /** The library tooltip's `configure` (toggle / footer handlers). */
  configure?(opts: Record<string, unknown>): void;
}

/** Customer flags the alarm panel's toggles change (ThingsBoard customer SERVER_SCOPE keys). */
export type HeaderAlarmSettingKey = 'alarmNotificationsEnabled' | 'showOfflineAlarms' | 'isInternalSupportRule';

/** Subset of the library `HeaderAnnotationsPanel` used here. */
export interface HeaderAnnotationsPanelLike {
  show?(anchor: HTMLElement): void;
  hide?(): void;
  showFromHover?(anchor: HTMLElement): void;
  startDelayedHide?(): void;
}

export interface HeaderShoppingNotifTooltipsParams {
  /** Header root (or shadow root) containing the `tbx-btn-*-notif` buttons. */
  root: HTMLElement | ShadowRoot;
  getAlarms?: () => RawCustomerAlarm[] | null | undefined;
  /** When true, connectivity ("device offline") alarms are listed too. Default false. */
  getShowOfflineAlarms?: () => boolean;
  getTickets?: () => HeaderNotifTicket[] | null | undefined;
  onTicketOpen?: (ticket: HeaderNotifTicket) => void;
  /** Rich alarm tooltip. Resolved lazily on every hover; falls back to the summary panel. */
  getAlarmTooltip?: () => HeaderAlarmTooltipLike | null | undefined;
  getAnnotationsPanel?: () => HeaderAnnotationsPanelLike | null | undefined;
  /**
   * Persist a toggle of the rich alarm panel. The panel itself only changes the in-memory flag
   * and dispatches its event (`myio:offline-alarms-toggle`, `myio:internal-support-rule-changed`);
   * nothing is written anywhere unless the caller implements this. When the rich tooltip is
   * attached through here its own default ThingsBoard write is always replaced by this callback.
   */
  onPersistAlarmSetting?: (key: HeaderAlarmSettingKey, value: boolean) => void;
  /** "Regras de Alarmes" button of the rich alarm panel. Default: the tooltip's own handler. */
  onOpenAlarmMap?: () => void;
  /** Delay before the summary panel hides after the pointer leaves (ms). Default 200. */
  hideDelayMs?: number;
}

export interface HeaderShoppingNotifTooltipsInstance {
  /** The summary panel element (created on first hover), for tests / theming. */
  getPanel(): HTMLElement | null;
  hide(): void;
  destroy(): void;
}

export const HEADER_NOTIF_TOOLTIP_ID = 'myio-header-hover-tip';

const TICKET_STATUS_LABELS: Record<string, string> = { 2: 'Aberto', 3: 'Pendente', 6: 'Aguardando' };

function esc(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string
  );
}

function chip(text: string): string {
  return `<span style="display:inline-block;padding:2px 8px;margin:0 4px 4px 0;border-radius:10px;background:#334155;font-weight:700">${esc(text)}</span>`;
}

/** Summary HTML for the alarm button (count by state + the 10 most recent). */
export function buildAlarmSummaryHtml(
  alarms: RawCustomerAlarm[] | null | undefined,
  options: { showOffline?: boolean } = {}
): string {
  const visible = selectVisibleAlarms(alarms, options);
  const byState: Record<string, number> = {};
  for (const a of visible) {
    const s = String(a.state || 'OPEN');
    byState[s] = (byState[s] || 0) + 1;
  }
  const chips =
    Object.entries(byState)
      .map(([s, n]) => chip(`${s}: ${n}`))
      .join('') || '<span style="opacity:.7">Sem alarmes ativos</span>';
  const rows = visible
    .slice(0, 10)
    .map(
      (a) => `<div style="padding:6px 0;border-top:1px solid #334155">
       <div style="font-weight:600">${esc(a.title || a.alarmType || 'Alarme')}</div>
       <div style="opacity:.7">${esc(a.severity || '')} · ${esc(a.state || '')}</div>
     </div>`
    )
    .join('');
  return `<div style="font-weight:800;font-size:13px;margin-bottom:8px">🔔 Alarmes (${visible.length})</div>
    <div style="margin-bottom:6px">${chips}</div>${rows}`;
}

/** Summary HTML for the ticket button (count by status + the 10 most recent, clickable). */
export function buildTicketSummaryHtml(tickets: HeaderNotifTicket[] | null | undefined): string {
  const list = Array.isArray(tickets) ? tickets : [];
  const byStatus: Record<string, number> = {};
  for (const t of list) {
    const k = String(t.status ?? '');
    byStatus[k] = (byStatus[k] || 0) + 1;
  }
  const chips =
    Object.entries(byStatus)
      .map(([s, n]) => chip(`${TICKET_STATUS_LABELS[s] || 'Status ' + s}: ${n}`))
      .join('') || '<span style="opacity:.7">Sem chamados</span>';
  const rows = list
    .slice(0, 10)
    .map(
      (t) => `<div data-ticket-id="${esc(t.id)}" style="padding:6px 0;border-top:1px solid #334155;cursor:pointer">
       <div style="font-weight:600">#${esc(t.id)} — ${esc(t.subject || '')}</div>
     </div>`
    )
    .join('');
  return `<div style="font-weight:800;font-size:13px;margin-bottom:8px">🎫 Chamados (${list.length})</div>
    <div style="margin-bottom:6px">${chips}</div>${rows}`;
}

export function attachHeaderShoppingNotifTooltips(
  params: HeaderShoppingNotifTooltipsParams
): HeaderShoppingNotifTooltipsInstance {
  const hideDelay = params.hideDelayMs ?? 200;
  let panel: HTMLElement | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  const cleanups: Array<() => void> = [];

  const clearHideTimer = (): void => {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = null;
  };

  function ensurePanel(): HTMLElement {
    if (panel && document.body.contains(panel)) return panel;
    const el = document.createElement('div');
    el.id = HEADER_NOTIF_TOOLTIP_ID;
    Object.assign(el.style, {
      position: 'fixed',
      zIndex: '100000',
      minWidth: '260px',
      maxWidth: '360px',
      maxHeight: '60vh',
      overflow: 'auto',
      background: '#1e293b',
      color: '#e2e8f0',
      border: '1px solid #334155',
      borderRadius: '10px',
      boxShadow: '0 12px 40px rgba(0,0,0,.45)',
      padding: '12px 14px',
      font: "12px 'Nunito', system-ui, -apple-system, sans-serif",
      display: 'none',
    });
    el.addEventListener('mouseenter', clearHideTimer);
    el.addEventListener('mouseleave', scheduleHide);
    el.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement | null)?.closest?.('[data-ticket-id]') as HTMLElement | null;
      if (!row) return;
      const ticket = (params.getTickets?.() || []).find((t) => String(t.id) === row.dataset.ticketId);
      if (ticket) params.onTicketOpen?.(ticket);
    });
    document.body.appendChild(el);
    panel = el;
    return el;
  }

  function showPanel(anchor: HTMLElement, html: string): void {
    const tip = ensurePanel();
    clearHideTimer();
    tip.innerHTML = html;
    tip.style.display = 'block';
    const r = anchor.getBoundingClientRect();
    const tw = Math.min(360, window.innerWidth - 16);
    let left = r.left;
    if (left + tw > window.innerWidth - 8) left = window.innerWidth - tw - 8;
    tip.style.left = Math.max(8, left) + 'px';
    tip.style.top = r.bottom + 8 + 'px';
  }

  function hideNow(): void {
    clearHideTimer();
    if (panel) panel.style.display = 'none';
  }

  function scheduleHide(): void {
    clearHideTimer();
    hideTimer = setTimeout(hideNow, hideDelay);
  }

  /** Bind hover handlers once per button (`data-bound` guard) and remember how to unbind. */
  function bind(selector: string, onEnter: (btn: HTMLElement) => void, onLeave: (btn: HTMLElement) => void): void {
    const btn = params.root.querySelector(selector) as HTMLElement | null;
    if (!btn || btn.hasAttribute('data-notif-tooltip-bound')) return;
    btn.setAttribute('data-notif-tooltip-bound', 'true');
    const enter = (): void => {
      // A button still loading its data shows nothing (it has a spinner, not a count).
      if (btn.classList.contains('is-loading')) return;
      onEnter(btn);
    };
    const leave = (): void => onLeave(btn);
    btn.addEventListener('mouseenter', enter);
    btn.addEventListener('mouseleave', leave);
    cleanups.push(() => {
      btn.removeEventListener('mouseenter', enter);
      btn.removeEventListener('mouseleave', leave);
      btn.removeAttribute('data-notif-tooltip-bound');
    });
  }

  // Route the rich panel's toggles through the caller: in memory + event only, persistence
  // injected. Done once per tooltip object (it is resolved lazily, so also on first hover).
  const configured = new WeakSet<object>();
  function configureRich(rich: HeaderAlarmTooltipLike | null | undefined): void {
    if (!rich || typeof rich.configure !== 'function' || configured.has(rich)) return;
    configured.add(rich);
    const persist =
      (key: HeaderAlarmSettingKey) =>
      (ctx: { value?: boolean } | undefined): void =>
        params.onPersistAlarmSetting?.(key, ctx?.value === true);
    const opts: Record<string, unknown> = {
      onToggleNotifications: persist('alarmNotificationsEnabled'),
      onToggleOffline: persist('showOfflineAlarms'),
      onToggleInternalRule: persist('isInternalSupportRule'),
    };
    if (params.onOpenAlarmMap) opts.onOpenAlarmMap = params.onOpenAlarmMap;
    rich.configure(opts);
  }
  configureRich(params.getAlarmTooltip?.());

  // 🔔 alarms
  bind(
    '#tbx-btn-alarm-notif',
    (btn) => {
      const rich = params.getAlarmTooltip?.();
      if (rich) {
        configureRich(rich);
        if (rich._hideTimer) {
          clearTimeout(rich._hideTimer);
          rich._hideTimer = null;
        }
        rich.show(btn);
        return;
      }
      showPanel(
        btn,
        buildAlarmSummaryHtml(params.getAlarms?.(), { showOffline: params.getShowOfflineAlarms?.() === true })
      );
    },
    () => {
      const rich = params.getAlarmTooltip?.();
      if (rich) {
        if (!rich._isMouseOver && !rich._isPinned) rich.hide();
        return;
      }
      scheduleHide();
    }
  );

  // 🎫 tickets
  bind(
    '#tbx-btn-ticket-notif',
    (btn) => showPanel(btn, buildTicketSummaryHtml(params.getTickets?.())),
    () => scheduleHide()
  );

  // ✏️ annotations
  bind(
    '#tbx-btn-annotation-notif',
    (btn) => {
      const p = params.getAnnotationsPanel?.();
      if (p?.showFromHover) p.showFromHover(btn);
      else p?.show?.(btn);
    },
    () => {
      const p = params.getAnnotationsPanel?.();
      if (p?.startDelayedHide) p.startDelayedHide();
      else p?.hide?.();
    }
  );

  return {
    getPanel: () => panel,
    hide: hideNow,
    destroy: () => {
      clearHideTimer();
      cleanups.splice(0).forEach((fn) => fn());
      panel?.remove();
      panel = null;
    },
  };
}
