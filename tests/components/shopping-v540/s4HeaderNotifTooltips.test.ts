/**
 * v-5.4.0 widget migration — slice S4 (header notification hover panels in the library).
 * Plan: docs/plans/v540-widget-migration-plan.md
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HEADER_NOTIF_TOOLTIP_ID,
  attachHeaderShoppingNotifTooltips,
  buildAlarmSummaryHtml,
  buildTicketSummaryHtml,
} from '../../../src/components/header-shopping/notifTooltips';
import { CONTROLLER_SRC, loadController, type Harness } from './harness';

function makeRoot(): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML =
    '<button id="tbx-btn-alarm-notif"></button><button id="tbx-btn-ticket-notif"></button><button id="tbx-btn-annotation-notif"></button>';
  document.body.appendChild(root);
  return root;
}
const hover = (el: Element) => el.dispatchEvent(new MouseEvent('mouseenter'));
const leave = (el: Element) => el.dispatchEvent(new MouseEvent('mouseleave'));

describe('S4 — summary HTML builders', () => {
  it('alarms: counts by state, hides offline alarms unless asked, escapes text', () => {
    const alarms = [
      { id: '1', title: '<b>Alta</b>', severity: 'HIGH', state: 'OPEN' },
      { id: '2', title: 'Outro', state: 'ACK' },
      { id: '3', title: 'Dispositivo offline', alarmType: 'DEVICE_OFFLINE', state: 'OPEN' },
    ] as any[];
    const html = buildAlarmSummaryHtml(alarms);
    const all = buildAlarmSummaryHtml(alarms, { showOffline: true });
    expect(html).toContain('&lt;b&gt;Alta&lt;/b&gt;');
    expect(html).not.toContain('<b>Alta</b>');
    expect(all).toContain('Alarmes (3)');
    expect(html).toMatch(/Alarmes \((2|3)\)/);
    expect(buildAlarmSummaryHtml(null)).toContain('Sem alarmes ativos');
  });

  it('tickets: status labels, at most 10 rows, clickable ids', () => {
    const tickets = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, subject: `Assunto ${i + 1}`, status: i < 5 ? 2 : 9 }));
    const html = buildTicketSummaryHtml(tickets);
    expect(html).toContain('Chamados (12)');
    expect(html).toContain('Aberto: 5');
    expect(html).toContain('Status 9: 7');
    expect(html.match(/data-ticket-id=/g)).toHaveLength(10);
    expect(buildTicketSummaryHtml([])).toContain('Sem chamados');
  });
});

describe('S4 — attachHeaderShoppingNotifTooltips', () => {
  let root: HTMLElement;
  let inst: ReturnType<typeof attachHeaderShoppingNotifTooltips> | null = null;
  afterEach(() => {
    inst?.destroy();
    inst = null;
    root?.remove();
    vi.useRealTimers();
  });

  it('ticket hover shows the panel; a row click opens that ticket; leave hides after the delay', () => {
    vi.useFakeTimers();
    root = makeRoot();
    const tickets = [{ id: 7, subject: 'Sem leitura', status: 2 }, { id: 8, subject: 'Outro', status: 3 }];
    const onTicketOpen = vi.fn();
    inst = attachHeaderShoppingNotifTooltips({ root, getTickets: () => tickets, onTicketOpen, hideDelayMs: 50 });
    const btn = root.querySelector('#tbx-btn-ticket-notif')!;
    expect(inst.getPanel()).toBeNull();
    hover(btn);
    const panel = document.getElementById(HEADER_NOTIF_TOOLTIP_ID)!;
    expect(panel.style.display).toBe('block');
    expect(panel.textContent).toContain('#7 — Sem leitura');
    (panel.querySelector('[data-ticket-id="8"] div') as HTMLElement).click();
    expect(onTicketOpen).toHaveBeenCalledWith(tickets[1]);
    leave(btn);
    expect(panel.style.display).toBe('block');
    vi.advanceTimersByTime(60);
    expect(panel.style.display).toBe('none');
  });

  it('entering the panel cancels the pending hide', () => {
    vi.useFakeTimers();
    root = makeRoot();
    inst = attachHeaderShoppingNotifTooltips({ root, getTickets: () => [], hideDelayMs: 50 });
    const btn = root.querySelector('#tbx-btn-ticket-notif')!;
    hover(btn);
    leave(btn);
    const panel = inst.getPanel()!;
    panel.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(200);
    expect(panel.style.display).toBe('block');
  });

  it('alarm hover: summary fallback without the rich tooltip, rich tooltip when provided', () => {
    root = makeRoot();
    let rich: any = null;
    inst = attachHeaderShoppingNotifTooltips({
      root,
      getAlarms: () => [{ id: '1', title: 'Temperatura alta', state: 'OPEN' }] as any,
      getAlarmTooltip: () => rich,
    });
    const btn = root.querySelector('#tbx-btn-alarm-notif') as HTMLElement;
    hover(btn);
    expect(inst.getPanel()!.textContent).toContain('Temperatura alta');
    inst.hide();

    rich = { show: vi.fn(), hide: vi.fn(), _hideTimer: setTimeout(() => {}, 10_000), _isMouseOver: false, _isPinned: false };
    hover(btn);
    expect(rich.show).toHaveBeenCalledWith(btn);
    expect(rich._hideTimer).toBeNull();
    expect(inst.getPanel()!.style.display).toBe('none');
    leave(btn);
    expect(rich.hide).toHaveBeenCalledTimes(1);
    rich._isPinned = true;
    leave(btn);
    expect(rich.hide).toHaveBeenCalledTimes(1);
  });

  it('annotation hover delegates to the panel (hover API preferred, show/hide fallback)', () => {
    root = makeRoot();
    let p: any = { showFromHover: vi.fn(), startDelayedHide: vi.fn(), show: vi.fn(), hide: vi.fn() };
    inst = attachHeaderShoppingNotifTooltips({ root, getAnnotationsPanel: () => p });
    const btn = root.querySelector('#tbx-btn-annotation-notif') as HTMLElement;
    hover(btn);
    leave(btn);
    expect(p.showFromHover).toHaveBeenCalledWith(btn);
    expect(p.startDelayedHide).toHaveBeenCalled();
    expect(p.show).not.toHaveBeenCalled();
    p = { show: vi.fn(), hide: vi.fn() };
    hover(btn);
    leave(btn);
    expect(p.show).toHaveBeenCalledWith(btn);
    expect(p.hide).toHaveBeenCalled();
  });

  it('a loading button shows nothing; binding is guarded; destroy unbinds and removes the panel', () => {
    root = makeRoot();
    const getTickets = vi.fn(() => []);
    inst = attachHeaderShoppingNotifTooltips({ root, getTickets });
    const second = attachHeaderShoppingNotifTooltips({ root, getTickets });
    const btn = root.querySelector('#tbx-btn-ticket-notif') as HTMLElement;
    btn.classList.add('is-loading');
    hover(btn);
    expect(getTickets).not.toHaveBeenCalled();
    btn.classList.remove('is-loading');
    hover(btn);
    expect(getTickets).toHaveBeenCalledTimes(1); // bound once, not twice
    second.destroy();
    inst.destroy();
    expect(document.getElementById(HEADER_NOTIF_TOOLTIP_ID)).toBeNull();
    expect(btn.hasAttribute('data-notif-tooltip-bound')).toBe(false);
    hover(btn);
    expect(getTickets).toHaveBeenCalledTimes(1);
  });

  it('missing buttons are tolerated', () => {
    root = document.createElement('div');
    expect(() => (inst = attachHeaderShoppingNotifTooltips({ root }))).not.toThrow();
  });
});

describe('S4 — v-5.4.0 controller delegates the hover panels to the library', () => {
  let h: Harness | null = null;
  afterEach(() => {
    h?.dispose();
    h = null;
  });

  it('no inline tooltip code is left in the controller', () => {
    expect(CONTROLLER_SRC).not.toMatch(/_hdrTip|_alarmTipHtml|_ticketTipHtml|_attachHoverTip/);
    expect(CONTROLLER_SRC).toMatch(/attachHeaderShoppingNotifTooltips/);
  });

  it('hovering the ticket button lists the orchestrator tickets; onDestroy removes the panel', async () => {
    h = loadController();
    await h.self.onInit();
    await h.flush(20);
    (window as any).TicketServiceOrchestrator = { tickets: [{ id: 42, subject: 'Medidor parado', status: 2 }] };
    const btn = h.instances.header.element.querySelector('#tbx-btn-ticket-notif');
    hover(btn);
    const panel = document.getElementById(HEADER_NOTIF_TOOLTIP_ID)!;
    expect(panel.textContent).toContain('#42 — Medidor parado');
    h.self.onDestroy();
    expect(document.getElementById(HEADER_NOTIF_TOOLTIP_ID)).toBeNull();
    delete (window as any).TicketServiceOrchestrator;
  });
});
