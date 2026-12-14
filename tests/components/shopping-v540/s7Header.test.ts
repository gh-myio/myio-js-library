/**
 * v-5.4.0 widget migration — slice S7 (header parity) + the taxonomy indicator.
 * Plan: docs/plans/v540-widget-migration-plan.md
 *
 * Component tests use the real `createHeaderShoppingComponent` in jsdom; controller tests use the
 * harness (real library logic, fake UI factories). No network: `fetch` is the harness router or
 * a spy, and the only ThingsBoard "write" exercised goes to that mock.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHeaderShoppingComponent } from '../../../src/components/header-shopping';
import {
  HEADER_TAXONOMY_MODAL_ID,
  openHeaderTaxonomyIssuesModal,
  sortTaxonomyProfiles,
} from '../../../src/components/header-shopping/taxonomyIssues';
import { resolveTicketsGate } from '../../../src/components/header-shopping/ticketsGate';
import { attachHeaderShoppingNotifTooltips } from '../../../src/components/header-shopping/notifTooltips';
import { AlarmNotificationTooltip } from '../../../src/utils/tooltips/AlarmNotificationTooltip';
import {
  buildDeviceStatusOptions,
  filterDashboardDevices,
  gcdrDeviceToMeta,
  resolveGcdrDeviceStatus,
} from '../../../src/components/shopping-dashboard';
import type { HeaderShoppingParams } from '../../../src/components/header-shopping/types';
import {
  CONTROLLER_SRC,
  CUSTOMER_TB_ID,
  DEFAULT_DEVICES,
  TB_URL,
  loadController,
  type Harness,
} from './harness';

const $ = (sel: string, root: ParentNode = document) => root.querySelector(sel) as HTMLElement | null;

// ── real header component ────────────────────────────────────────────────────
const headers: Array<{ destroy(): void }> = [];
const cleanups: Array<() => void> = [];

function capture(type: string): any[] {
  const seen: any[] = [];
  const h = (e: Event) => seen.push((e as CustomEvent).detail);
  window.addEventListener(type, h);
  cleanups.push(() => window.removeEventListener(type, h));
  return seen;
}

function makeHeader(over: Partial<HeaderShoppingParams> = {}, template: Record<string, unknown> = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const header = createHeaderShoppingComponent({
    container,
    ...over,
    configTemplate: { showAlarmButton: true, showTicketButton: true, showAnnotationButton: true, ...template },
  });
  headers.push(header);
  const el = (sel: string) => $(sel, container) as HTMLButtonElement;
  return { header, container, el, load: () => el('#tbx-btn-load') };
}

const goTo = (tab: string) => window.dispatchEvent(new CustomEvent('myio:dashboard-state', { detail: { tab } }));

beforeEach(() => {
  document.body.innerHTML = '';
  delete (window as any).__myioCurrentDomain;
  delete (window as any).MyIOOrchestrator;
  delete (window as any).MyIOUtils;
  delete (window as any).MyIOLibrary;
  delete (window as any).moment;
  // The component reports a missing date picker / library through console.warn — noise here.
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  cleanups.push(() => warn.mockRestore());
});
afterEach(() => {
  while (headers.length) headers.pop()!.destroy();
  while (cleanups.length) cleanups.pop()!();
  document.getElementById(HEADER_TAXONOMY_MODAL_ID)?.remove();
  delete (window as any).__myioCurrentDomain;
  delete (window as any).moment;
  vi.useRealTimers();
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S7 — loadable domains come from the caller, not from two fixed codes', () => {
  it('default (existing callers): only the two legacy codes load', () => {
    const { load } = makeHeader();
    const updates = capture('myio:update-date');
    goTo('energy');
    expect(load().disabled).toBe(false);
    goTo('solar');
    expect(load().disabled).toBe(true);
    load().disabled = false; // even a forced click does nothing for a non-loadable domain
    load().click();
    expect(updates).toHaveLength(0);
  });

  it('with loadableDomains: any listed code loads and emits myio:update-date; others do not', () => {
    const onLoad = vi.fn();
    const { load, el } = makeHeader({ loadableDomains: ['solar', 'gas'], onLoad });
    const updates = capture('myio:update-date');

    goTo('solar');
    expect(load().disabled).toBe(false);
    expect((el('input[name="startDatetimes"]') as unknown as HTMLInputElement).disabled).toBe(false);
    load().click();
    expect(updates).toHaveLength(1);
    expect(updates[0].period).toMatchObject({ tz: 'America/Sao_Paulo' });
    expect(new Date(updates[0].period.startISO).getTime()).toBeLessThan(new Date(updates[0].period.endISO).getTime());
    expect(onLoad).toHaveBeenCalledTimes(1);

    goTo('energy'); // a legacy code that this caller did not list
    expect(load().disabled).toBe(true);
  });

  it('no active tab: the first loadable domain is auto-selected', () => {
    const { header, load } = makeHeader({ loadableDomains: ['gas', 'solar'] });
    const states = capture('myio:dashboard-state');
    load().click();
    expect(states).toEqual([{ tab: 'gas' }]);
    expect(header.getDomain()).toBe('gas');
  });

  it('setLoadableDomains replaces the list at runtime', () => {
    const { header, load } = makeHeader({ loadableDomains: ['gas'] });
    goTo('solar');
    expect(load().disabled).toBe(true);
    header.setLoadableDomains(['solar']);
    expect(load().disabled).toBe(false);
  });

  it('the period is re-emitted on a tab change by default, and not with emitPeriodOnDomainChange: false', () => {
    vi.useFakeTimers();
    (window as any).moment = (d: unknown) => ({ toDate: () => new Date(d as string), format: () => '' });
    const range = { presetStart: new Date(2026, 10, 1), presetEnd: new Date(2026, 10, 30, 23, 59) };
    const updates = capture('myio:update-date');

    makeHeader({ loadableDomains: ['solar'], ...range });
    goTo('solar');
    vi.advanceTimersByTime(350);
    expect(updates).toHaveLength(1);
    headers.pop()!.destroy();

    makeHeader({ loadableDomains: ['solar'], emitPeriodOnDomainChange: false, ...range });
    goTo('solar');
    vi.advanceTimersByTime(350);
    expect(updates).toHaveLength(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S7 — alarm tab: "Carregar" is the alarm date filter', () => {
  it('emits myio:alarm-filter-change { from, to } and no telemetry load', () => {
    const onLoad = vi.fn();
    const { load } = makeHeader({ loadableDomains: ['solar'], alarmTab: 'alarm', onLoad });
    const filters = capture('myio:alarm-filter-change');
    const updates = capture('myio:update-date');

    goTo('alarm');
    expect(load().disabled).toBe(false);
    load().click();

    expect(filters).toHaveLength(1);
    expect(Object.keys(filters[0]).sort()).toEqual(['from', 'to']);
    expect(new Date(filters[0].from).getTime()).toBeLessThan(new Date(filters[0].to).getTime());
    expect(updates).toHaveLength(0);
    expect(onLoad).not.toHaveBeenCalled();
  });

  it('without alarmTab (existing callers) the alarm tab emits nothing', () => {
    const { load } = makeHeader();
    const filters = capture('myio:alarm-filter-change');
    goTo('alarm');
    expect(load().disabled).toBe(true);
    load().disabled = false;
    load().click();
    expect(filters).toHaveLength(0);
  });

  it('entering the closed-alarms history on the alarm tab filters by the header period', () => {
    makeHeader({ loadableDomains: ['solar'], alarmTab: 'alarm' });
    const filters = capture('myio:alarm-filter-change');
    const toggle = (enabled: boolean) =>
      window.dispatchEvent(new CustomEvent('myio:closed-alarms-toggle', { detail: { enabled } }));

    goTo('solar');
    toggle(true);
    expect(filters).toHaveLength(0); // not on the alarm tab

    goTo('alarm');
    toggle(false);
    expect(filters).toHaveLength(0); // leaving the history emits nothing
    toggle(true);
    expect(filters).toHaveLength(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S7 — "Status Disp." slider', () => {
  const OPTIONS = {
    available: true,
    value: 'all',
    counts: { all: 5, ACTIVE: 3, INACTIVE: 2, UNKNOWN: 0 },
    hasUnknown: false,
    domain: 'solar',
    domainLabel: 'Solar',
  };
  const publish = (detail: unknown) =>
    window.dispatchEvent(new CustomEvent('myio:device-status-options', { detail }));

  it('not rendered unless enabled', () => {
    const { el } = makeHeader();
    expect(el('#tbx-device-status-filter')).toBeNull();
  });

  it('hidden until options arrive; renders counts; a click announces myio:device-status-filter', () => {
    const onChange = vi.fn();
    const { el, container } = makeHeader({ onDeviceStatusFilterChange: onChange }, { showDeviceStatusFilter: true });
    const chosen = capture('myio:device-status-filter');
    const root = el('#tbx-device-status-filter');
    const opt = (s: string) => $(`.tbx-status-opt[data-status="${s}"]`, container) as HTMLButtonElement;

    expect(root.style.display).toBe('none');
    publish({ available: false });
    expect(root.style.display).toBe('none');

    publish(OPTIONS);
    expect(root.style.display).toBe('');
    expect(opt('ACTIVE').querySelector('.tbx-status-count')!.textContent).toBe('3');
    expect(opt('ACTIVE').title).toContain('3 dispositivo(s)');
    expect(opt('ACTIVE').title).toContain('Solar');
    expect(opt('UNKNOWN').style.display).toBe('none');
    expect(opt('all').getAttribute('aria-checked')).toBe('true');

    opt('ACTIVE').click();
    expect(chosen).toEqual([{ value: 'ACTIVE' }]);
    expect(onChange).toHaveBeenCalledWith('ACTIVE');
    expect(opt('ACTIVE').classList.contains('is-active')).toBe(true);
    opt('ACTIVE').click(); // already selected
    expect(chosen).toHaveLength(1);
  });

  it('UNKNOWN selected with no unknown device left → back to "all"', () => {
    const { container } = makeHeader({}, { showDeviceStatusFilter: true });
    const chosen = capture('myio:device-status-filter');
    publish({ ...OPTIONS, value: 'UNKNOWN', hasUnknown: false });
    expect(chosen).toEqual([{ value: 'all' }]);
    expect($('.tbx-status-opt[data-status="all"]', container)!.classList.contains('is-active')).toBe(true);
  });

  it('reads a state published before the header mounted', () => {
    (window as any).MyIOOrchestrator = { deviceStatusFilterState: { ...OPTIONS, value: 'INACTIVE', hasUnknown: true } };
    const { el, container } = makeHeader({}, { showDeviceStatusFilter: true });
    expect(el('#tbx-device-status-filter').style.display).toBe('');
    expect($('.tbx-status-opt[data-status="INACTIVE"]', container)!.getAttribute('aria-checked')).toBe('true');
    expect(($('.tbx-status-opt[data-status="UNKNOWN"]', container) as HTMLElement).style.display).toBe('');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S7 — 🔔 / ✏️ global filters (opt-in)', () => {
  it('existing callers: a click only calls the callback', () => {
    const onAlarmClick = vi.fn();
    const { el } = makeHeader({ onAlarmClick });
    const filters = capture('myio:global-alarm-filter');
    el('#tbx-btn-alarm-notif').click();
    expect(onAlarmClick).toHaveBeenCalledTimes(1);
    expect(filters).toHaveLength(0);
  });

  it('bell: turns on only with visible alarms and alarms configured; always turns off', () => {
    let count = 0;
    let configured = false;
    const { el } = makeHeader({
      globalFilters: { isAlarmsConfigured: () => configured, getVisibleAlarmCount: () => count },
    });
    const filters = capture('myio:global-alarm-filter');
    const bell = el('#tbx-btn-alarm-notif');

    count = 3;
    bell.click();
    expect(filters).toHaveLength(0); // not configured
    configured = true;
    count = 0;
    bell.click();
    expect(filters).toHaveLength(0); // nothing to filter to

    count = 2;
    bell.click();
    expect(filters).toEqual([{ mode: 'apenas_ativados' }]);
    expect(bell.classList.contains('alarm-filter-active')).toBe(true);

    count = 0; // turning off is always allowed
    bell.click();
    expect(filters[1]).toEqual({ mode: 'ativado' });
    expect(bell.classList.contains('alarm-filter-active')).toBe(false);
  });

  it('annotations: same rule, ignored while the button is loading', () => {
    let total = 4;
    const { header, el } = makeHeader({ globalFilters: { getAnnotationCount: () => total } });
    const filters = capture('myio:global-annotation-filter');
    const btn = el('#tbx-btn-annotation-notif');

    btn.click(); // still loading (spinner)
    expect(filters).toHaveLength(0);

    header.setAnnotationBadge(4, { loading: false });
    btn.click();
    expect(filters).toEqual([{ mode: 'apenas_com_anotacao' }]);
    expect(btn.classList.contains('annotation-filter-active')).toBe(true);
    btn.click();
    expect(filters[1]).toEqual({ mode: 'ativado' });

    total = 0;
    btn.click();
    expect(filters).toHaveLength(2);
  });

  it('mirrors a filter changed elsewhere (reverse sync)', () => {
    const { el } = makeHeader({ globalFilters: { getVisibleAlarmCount: () => 1 } });
    const filters = capture('myio:global-alarm-filter');
    window.dispatchEvent(new CustomEvent('myio:telemetry-alarm-filter-changed', { detail: { mode: 'apenas_ativados' } }));
    window.dispatchEvent(
      new CustomEvent('myio:telemetry-annotation-filter-changed', { detail: { mode: 'apenas_com_anotacao' } })
    );
    expect(el('#tbx-btn-alarm-notif').classList.contains('alarm-filter-active')).toBe(true);
    expect(el('#tbx-btn-annotation-notif').classList.contains('annotation-filter-active')).toBe(true);
    // the mirrored state is the real state: the next click turns it off
    el('#tbx-btn-alarm-notif').click();
    expect(filters).toEqual([{ mode: 'ativado' }]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S7 — restrict_view and gates on the header buttons', () => {
  it('without a resolver nothing is hidden', () => {
    const { el } = makeHeader();
    expect(el('#tbx-btn-alarm-notif').style.display).toBe('');
    expect(el('#tbx-btn-ticket-notif').style.display).toBe('');
  });

  it("hides the buttons restricted under ['header', alarms | tickets | annotations]; re-applies on the ready event", () => {
    const denied = new Set(['tickets']);
    const seen: string[][] = [];
    const { el } = makeHeader({
      isFeatureVisible: (path) => {
        seen.push(path);
        return !(path[0] === 'header' && denied.has(path[1]));
      },
    });
    expect(seen).toEqual(expect.arrayContaining([['header', 'alarms'], ['header', 'tickets'], ['header', 'annotations']]));
    expect(el('#tbx-btn-ticket-notif').style.display).toBe('none');
    expect(el('#tbx-btn-alarm-notif').style.display).toBe('');

    denied.add('alarms');
    denied.delete('tickets');
    window.dispatchEvent(new CustomEvent('myio:feature-visibility-ready'));
    expect(el('#tbx-btn-alarm-notif').style.display).toBe('none');
    expect(el('#tbx-btn-ticket-notif').style.display).toBe('');
  });

  it('a gate and a restriction combine: the button shows only when both allow it', () => {
    let restricted = true;
    const { header, el } = makeHeader({ isFeatureVisible: (p) => !(restricted && p[1] === 'tickets') });
    const btn = el('#tbx-btn-ticket-notif');
    header.setNotifButtonVisible('ticket', true);
    expect(btn.style.display).toBe('none'); // still restricted
    restricted = false;
    header.applyFeatureVisibility();
    expect(btn.style.display).toBe('');
    header.setNotifButtonVisible('ticket', false);
    expect(btn.style.display).toBe('none');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S7 — tickets gate', () => {
  it('tickets_enabled defaults OFF; tickets_only_to_myio defaults ON', () => {
    expect(resolveTicketsGate(null).enabled).toBe(false);
    expect(resolveTicketsGate({ ticketsEnabled: true, currentUserEmail: 'ops@cliente.com' })).toMatchObject({
      enabled: false, rawEnabled: true, onlyMyio: true, userAllowed: false,
    });
    expect(resolveTicketsGate({ ticketsEnabled: 'true', currentUserEmail: ' Dev@MYIO.com.br ' }).enabled).toBe(true);
    expect(
      resolveTicketsGate({ ticketsEnabled: true, ticketsOnlyToMyio: 'false', currentUserEmail: 'ops@cliente.com' }).enabled
    ).toBe(true);
    expect(resolveTicketsGate({ ticketsEnabled: false, ticketsOnlyToMyio: false, currentUserEmail: 'a@myio.com.br' }).enabled).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S7 — taxonomy indicator', () => {
  const ISSUES = {
    total: 3,
    unknownProfiles: { PERFIL_B: 1, PERFIL_A: 2 },
    devices: [
      { name: 'Dev 1', label: 'Rótulo <1>', identifier: 'ID-1', deviceProfile: 'PERFIL_A' },
      { name: 'Dev 2', identifier: 'ID-2', deviceProfile: 'PERFIL_A' },
      { name: 'Dev 3', deviceProfile: '' },
    ],
  };
  const modal = () => document.getElementById(HEADER_TAXONOMY_MODAL_ID);

  it('profiles sort by count, then name', () => {
    expect(sortTaxonomyProfiles({ B: 1, A: 1, C: 5 })).toEqual([['C', 5], ['A', 1], ['B', 1]]);
    expect(sortTaxonomyProfiles(null)).toEqual([]);
  });

  it('the chip is hidden by default, for users that may not see it, and when there is nothing to show', () => {
    const { header, el } = makeHeader();
    const chip = el('#tbx-taxonomy-chip');
    expect(chip.style.display).toBe('none');
    header.setTaxonomyIssues({ ...ISSUES, visible: false });
    expect(chip.style.display).toBe('none');
    header.setTaxonomyIssues({ total: 0, visible: true });
    expect(chip.style.display).toBe('none');
    chip.click(); // a hidden chip opens nothing
    expect(modal()).toBeNull();
  });

  it('shows the count when allowed and reacts when the permission changes later', () => {
    const { header, el } = makeHeader();
    const chip = el('#tbx-taxonomy-chip');
    header.setTaxonomyIssues({ ...ISSUES, visible: false });
    header.setTaxonomyIssues({ ...ISSUES, visible: true }); // SuperAdmin flag refined
    expect(chip.style.display).toBe('');
    expect(chip.querySelector('.tbx-taxonomy-count')!.textContent).toBe('3');
    expect(chip.getAttribute('aria-label')).toContain('3 dispositivo(s)');

    chip.click();
    expect(modal()).not.toBeNull();
    header.setTaxonomyIssues({ ...ISSUES, visible: false }); // permission lost → list closes too
    expect(chip.style.display).toBe('none');
    expect(modal()).toBeNull();
  });

  it('a click opens the list: profile × count, then the devices, escaped, in Nunito', () => {
    const { header, el } = makeHeader();
    header.setTaxonomyIssues({ ...ISSUES, visible: true });
    el('#tbx-taxonomy-chip').click();

    const m = modal()!;
    expect(m.style.fontFamily).toContain('Nunito');
    const chips = Array.from(m.querySelectorAll('[data-profile]')).map((c) => c.textContent);
    expect(chips).toEqual(['PERFIL_A × 2', 'PERFIL_B × 1']);
    const rows = Array.from(m.querySelectorAll('[data-role="devices"] tbody tr')).map((r) =>
      Array.from(r.querySelectorAll('td')).map((td) => td.textContent)
    );
    expect(rows).toEqual([
      ['Rótulo <1>', 'ID-1', 'PERFIL_A'],
      ['Dev 2', 'ID-2', 'PERFIL_A'],
      ['Dev 3', '—', '(vazio)'],
    ]);
    expect(m.innerHTML).not.toContain('Rótulo <1>'); // escaped in the markup
    expect((m.querySelector('[data-role="body"]') as HTMLElement).style.overflow).toBe('auto');
  });

  it('closes with the button, with Esc and with a click outside — not with a click inside', () => {
    const open = () => openHeaderTaxonomyIssuesModal({ ...ISSUES, visible: true });

    open();
    (modal()!.querySelector('[data-action="close"]') as HTMLElement).click();
    expect(modal()).toBeNull();

    open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(modal()).toBeNull();

    const onClose = vi.fn();
    openHeaderTaxonomyIssuesModal({ ...ISSUES, visible: true }, { onClose });
    (modal()!.querySelector('[data-role="dialog"]') as HTMLElement).click();
    expect(modal()).not.toBeNull();
    modal()!.click(); // the overlay itself = outside
    expect(modal()).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('destroying the header closes the list', () => {
    const { header, el } = makeHeader();
    header.setTaxonomyIssues({ ...ISSUES, visible: true });
    el('#tbx-taxonomy-chip').click();
    expect(modal()).not.toBeNull();
    headers.pop()!.destroy();
    expect(modal()).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S7 — bell panel toggles: in memory + event, persistence injected', () => {
  function bellRoot(): HTMLElement {
    const root = document.createElement('div');
    root.innerHTML = '<button id="tbx-btn-alarm-notif"></button>';
    document.body.appendChild(root);
    return root;
  }

  it('routes the rich tooltip toggles to onPersistAlarmSetting', () => {
    const rich = { show: vi.fn(), hide: vi.fn(), configure: vi.fn() };
    const onPersist = vi.fn();
    const onOpenAlarmMap = vi.fn();
    const inst = attachHeaderShoppingNotifTooltips({
      root: bellRoot(),
      getAlarmTooltip: () => rich,
      onPersistAlarmSetting: onPersist,
      onOpenAlarmMap,
    });
    expect(rich.configure).toHaveBeenCalledTimes(1);
    const opts = rich.configure.mock.calls[0][0];
    opts.onToggleOffline({ value: true });
    opts.onToggleInternalRule({ value: false });
    opts.onToggleNotifications({ value: true });
    expect(onPersist.mock.calls).toEqual([
      ['showOfflineAlarms', true],
      ['isInternalSupportRule', false],
      ['alarmNotificationsEnabled', true],
    ]);
    expect(opts.onOpenAlarmMap).toBe(onOpenAlarmMap);
    inst.destroy();
  });

  it('real AlarmNotificationTooltip: toggling "offline" sets the flag, fires the event and writes nothing', () => {
    const fetchSpy = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    const realFetch = (globalThis as any).fetch;
    (globalThis as any).fetch = fetchSpy;
    localStorage.setItem('jwt_token', 'test-jwt');
    (window as any).MyIOOrchestrator = {
      alarmsConfigured: true, customerAlarms: [], customerTB_ID: CUSTOMER_TB_ID, showOfflineAlarms: false,
    };
    const toggled = capture('myio:offline-alarms-toggle');
    const root = bellRoot();
    // No onPersistAlarmSetting on purpose: the toggle must stay in memory only.
    const inst = attachHeaderShoppingNotifTooltips({ root, getAlarmTooltip: () => AlarmNotificationTooltip });
    try {
      $('#tbx-btn-alarm-notif', root)!.dispatchEvent(new MouseEvent('mouseenter'));
      const toggle = document.querySelector('#ant-offline-toggle') as HTMLInputElement;
      expect(toggle).not.toBeNull();
      toggle.checked = true;
      toggle.dispatchEvent(new Event('change'));

      expect((window as any).MyIOOrchestrator.showOfflineAlarms).toBe(true);
      expect(toggled).toEqual([{ show: true }]);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      AlarmNotificationTooltip.hide(true);
      document.getElementById(AlarmNotificationTooltip.containerId)?.remove();
      inst.destroy();
      (globalThis as any).fetch = realFetch;
      localStorage.clear();
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S7 — device filters in the data engine', () => {
  it('registry status: ACTIVE, INACTIVE (also DELETED), UNKNOWN for anything else', () => {
    expect(resolveGcdrDeviceStatus('ACTIVE')).toBe('ACTIVE');
    expect(resolveGcdrDeviceStatus(' active ')).toBe('ACTIVE');
    expect(resolveGcdrDeviceStatus('INACTIVE')).toBe('INACTIVE');
    expect(resolveGcdrDeviceStatus('DELETED')).toBe('INACTIVE');
    expect(resolveGcdrDeviceStatus(undefined)).toBe('UNKNOWN');
    expect(resolveGcdrDeviceStatus('offline')).toBe('UNKNOWN');
    expect(gcdrDeviceToMeta({ id: 'g', status: 'ACTIVE' }).gcdrStatus).toBe('ACTIVE');
    expect(gcdrDeviceToMeta({ id: 'g' }).gcdrStatus).toBe('UNKNOWN');
  });

  const items = [
    { id: 'tb-1', gcdrDeviceId: 'g-1', gcdrStatus: 'ACTIVE' },
    { id: 'tb-2', gcdrDeviceId: 'g-2', gcdrStatus: 'INACTIVE' },
    { id: 'tb-3', gcdrDeviceId: 'g-3', gcdrStatus: 'ACTIVE' },
    { id: 'tb-4', gcdrDeviceId: 'g-4' },
  ] as any[];
  const ids = (list: any[]) => list.map((x) => x.gcdrDeviceId);

  it('filterDashboardDevices: each filter is optional and they combine (same objects)', () => {
    expect(filterDashboardDevices(items, null)).toEqual(items);
    expect(filterDashboardDevices(items, { deviceStatus: 'all' })).toHaveLength(4);
    expect(ids(filterDashboardDevices(items, { deviceStatus: 'ACTIVE' }))).toEqual(['g-1', 'g-3']);
    expect(ids(filterDashboardDevices(items, { deviceStatus: 'UNKNOWN' }))).toEqual(['g-4']);
    expect(ids(filterDashboardDevices(items, { alarmDeviceIds: new Set(['g-2', 'g-3']) }))).toEqual(['g-2', 'g-3']);
    expect(ids(filterDashboardDevices(items, { hasAnnotation: (it) => it.id === 'tb-3' }))).toEqual(['g-3']);
    const both = filterDashboardDevices(items, { deviceStatus: 'ACTIVE', alarmDeviceIds: new Set(['g-2', 'g-3']) });
    expect(both).toEqual([items[2]]);
    expect(both[0]).toBe(items[2]);
    expect(filterDashboardDevices(null, { deviceStatus: 'ACTIVE' })).toEqual([]);
  });

  it('buildDeviceStatusOptions counts the unfiltered list', () => {
    expect(buildDeviceStatusOptions(items, 'ACTIVE', { domain: 'solar', domainLabel: 'Solar' })).toEqual({
      available: true,
      value: 'ACTIVE',
      counts: { all: 4, ACTIVE: 2, INACTIVE: 1, UNKNOWN: 1 },
      hasUnknown: true,
      domain: 'solar',
      domainLabel: 'Solar',
    });
    expect(buildDeviceStatusOptions([])).toMatchObject({ available: false, value: 'all', hasUnknown: false, domain: null });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S7 — v-5.4.0 controller wiring', () => {
  let h: Harness | null = null;
  afterEach(() => {
    h?.dispose();
    h = null;
  });

  const WITH_STATUS = DEFAULT_DEVICES.map((d) => ({
    ...d,
    status: d.id === 'g-1' ? 'ACTIVE' : d.id === 'g-2' ? 'INACTIVE' : d.id === 'g-3' ? 'ACTIVE' : undefined,
  }));
  const gridIds = (key: string) => h!.instances.grids.get(key).devices.map((d: any) => d.gcdrDeviceId);
  const STORES_A = 'energy::energy-stores'; // g-1
  const COMMON_A = 'energy::energy-commonarea'; // g-2
  const STORES_B = 'water::water-stores'; // g-3

  async function boot(options: Parameters<typeof loadController>[0] = {}, wait = 20): Promise<Harness> {
    h = loadController(options);
    await h.self.onInit();
    await h.flush(wait);
    return h;
  }

  it('source: no taxonomy toast, no header logic left in the controller', () => {
    expect(CONTROLLER_SRC).not.toMatch(/fora da taxonomia GCDR/);
    expect(CONTROLLER_SRC).not.toMatch(/function toggleAlarmFilter|function openAnnotationsPanel/);
    expect(CONTROLLER_SRC).toMatch(/setTaxonomyIssues/);
  });

  it('header params: loadable domains = the tree, alarm tab, restrict_view resolver, no reload per tab', async () => {
    const h = await boot({ userScope: { restrict_view: { header: { tickets: false } } } });
    const p = h.instances.header.params;
    const codes = Object.keys((window as any).STATE.classified);
    expect(p.loadableDomains).toEqual(codes);
    expect(p.alarmTab).toBe('alarm');
    expect(p.emitPeriodOnDomainChange).toBe(false);
    expect(p.configTemplate.showDeviceStatusFilter).toBe(true);
    expect(p.isFeatureVisible(['header', 'tickets'])).toBe(false);
    expect(p.isFeatureVisible(['header', 'alarms'])).toBe(true);
    expect(typeof p.globalFilters.getVisibleAlarmCount).toBe('function');
  });

  it('"Carregar": the controller does not dispatch a second myio:update-date', async () => {
    const h = await boot();
    const updates = capture('myio:update-date');
    h.instances.header.params.onLoad({ startISO: '2026-11-01T00:00:00-03:00', endISO: '2026-11-30T23:59:00-03:00' });
    expect(updates).toHaveLength(0);
  });

  it('taxonomy: no toast; the header gets count, profiles and devices — hidden for a customer user', async () => {
    const h = await boot();
    expect(h.toast.warning).not.toHaveBeenCalledWith(expect.stringContaining('taxonomia'));
    const calls = h.instances.header.setTaxonomyIssues.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    const last = calls[calls.length - 1][0];
    expect(last).toMatchObject({ total: 1, unknownProfiles: { PERFIL_DESCONHECIDO: 1 }, visible: false });
    expect(last.devices).toEqual([
      { name: 'Fora da árvore', label: 'Fora da árvore', identifier: '', deviceProfile: 'PERFIL_DESCONHECIDO' },
    ]);
    expect(calls.every((c: any[]) => c[0].visible === false)).toBe(true);
  });

  it('taxonomy: visible for a MYIO user', async () => {
    const h = await boot({ currentUser: { email: 'dev@myio.com.br', authority: 'CUSTOMER_USER' } });
    const calls = h.instances.header.setTaxonomyIssues.mock.calls;
    expect(calls[calls.length - 1][0]).toMatchObject({ total: 1, visible: true });
  });

  it('taxonomy: follows the SuperAdmin flag when it is only resolved later (context user without e-mail)', async () => {
    const h = await boot({
      currentUser: { firstName: 'Dev', authority: 'CUSTOMER_USER' },
      tbUser: { id: { id: 'tb-user-9' }, email: 'dev@myio.com.br', authority: 'CUSTOMER_USER', firstName: 'Dev' },
    });
    const visible = h.instances.header.setTaxonomyIssues.mock.calls.map((c: any[]) => c[0].visible);
    expect(visible[0]).toBe(false); // first push: flag not refined yet
    expect(visible[visible.length - 1]).toBe(true);
    expect((window as any).MyIOUtils.SuperAdmin).toBe(true);
  });

  it('taxonomy: nothing outside the tree → total 0', async () => {
    const h = await boot({ devices: DEFAULT_DEVICES.filter((d) => d.id !== 'g-9') });
    const calls = h.instances.header.setTaxonomyIssues.mock.calls;
    expect(calls[calls.length - 1][0]).toMatchObject({ total: 0, devices: [] });
  });

  it('device-status filter: cards and totals follow it; options are published for the open tab', async () => {
    const options = capture('myio:device-status-options');
    const h = await boot({ devices: WITH_STATUS }, 260); // past the first content-state switch
    const w = window as any;
    const firstTab = Object.keys(w.STATE.classified)[0];

    const initial = options[options.length - 1];
    expect(initial).toMatchObject({ available: true, value: 'all', domain: firstTab });
    expect(initial.counts).toEqual({ all: 2, ACTIVE: 1, INACTIVE: 1, UNKNOWN: 0 });
    expect(w.MyIOOrchestrator.deviceStatusFilterState).toEqual(initial);

    const summaryEvent = w.MyIOUtils.DOMAIN[firstTab].summaryEvent;
    const summaries = capture(summaryEvent);
    window.dispatchEvent(new CustomEvent('myio:device-status-filter', { detail: { value: 'ACTIVE' } }));

    expect(gridIds(STORES_A)).toEqual(['g-1']);
    expect(gridIds(COMMON_A)).toEqual([]); // g-2 is INACTIVE
    expect(gridIds(STORES_B)).toEqual(['g-3']);
    expect(summaries[summaries.length - 1].totalDevices).toBe(1);
    expect(options[options.length - 1]).toMatchObject({ value: 'ACTIVE', counts: { all: 2, ACTIVE: 1, INACTIVE: 1, UNKNOWN: 0 } });
    // the full classification is untouched (reports, itemsBase)
    expect(w.STATE.itemsBase).toHaveLength(3);

    const before = options.length;
    window.dispatchEvent(new CustomEvent('myio:device-status-filter', { detail: { value: 'nonsense' } }));
    window.dispatchEvent(new CustomEvent('myio:device-status-filter', { detail: { value: 'ACTIVE' } }));
    expect(options).toHaveLength(before); // invalid / unchanged values are ignored

    window.dispatchEvent(new CustomEvent('myio:device-status-filter', { detail: { value: 'all' } }));
    expect(gridIds(COMMON_A)).toEqual(['g-2']);
    expect(summaries[summaries.length - 1].totalDevices).toBe(2);
    expect(h.instances.grids.size).toBeGreaterThan(0);
  });

  it('device-status options are scoped to every domain on a tab that is not a tree domain', async () => {
    const options = capture('myio:device-status-options');
    await boot({ devices: WITH_STATUS });
    // before the first content state: no tab → every classified device
    expect(options[options.length - 1]).toMatchObject({ domain: null, counts: { all: 3, ACTIVE: 2, INACTIVE: 1, UNKNOWN: 0 } });
  });

  const A = (id: string, deviceId: string, over: Record<string, unknown> = {}) => ({
    id, deviceId, title: 'Alarme', alarmType: 'threshold', severity: 'HIGH', state: 'OPEN', ...over,
  });
  const ALARMS = [A('a1', 'g-1'), A('a2', 'g-2', { alarmType: 'connectivity', title: 'DEVICE OFFLINE' })];

  it('global alarm filter: only devices with a visible alarm; the offline toggle widens it', async () => {
    const h = await boot({ alarms: ALARMS });
    const w = window as any;
    const p = h.instances.header.params;
    expect(p.globalFilters.isAlarmsConfigured()).toBe(true);
    expect(p.globalFilters.getVisibleAlarmCount()).toBe(1); // the offline alarm does not count

    window.dispatchEvent(new CustomEvent('myio:global-alarm-filter', { detail: { mode: 'apenas_ativados' } }));
    expect(gridIds(STORES_A)).toEqual(['g-1']);
    expect(gridIds(COMMON_A)).toEqual([]);
    expect(gridIds(STORES_B)).toEqual([]);
    expect(h.instances.header.setAlarmFilterActive).toHaveBeenLastCalledWith(true);

    // bell panel toggle: the panel sets the flag and dispatches the event
    w.MyIOOrchestrator.showOfflineAlarms = true;
    window.dispatchEvent(new CustomEvent('myio:offline-alarms-toggle', { detail: { show: true } }));
    expect(gridIds(COMMON_A)).toEqual(['g-2']);
    const badge = h.instances.header.setAlarmBadge.mock.calls;
    expect(badge[badge.length - 1][0]).toBe(2);
    expect(p.globalFilters.getVisibleAlarmCount()).toBe(2);

    window.dispatchEvent(new CustomEvent('myio:global-alarm-filter', { detail: { mode: 'ativado' } }));
    expect(gridIds(STORES_B)).toEqual(['g-3']);
    expect(h.instances.header.setAlarmFilterActive).toHaveBeenLastCalledWith(false);
  });

  it('global annotation filter: only devices with a non-archived annotation; echoed', async () => {
    await boot();
    const echo = capture('myio:telemetry-annotation-filter-changed');
    const byDevice: Record<string, any> = {
      'tb-1': { annotations: [{ status: 'archived' }] },
      'tb-3': { annotations: [{ status: 'archived' }, { status: 'pending' }] },
    };
    (window as any).AnnotationServiceOrchestrator = { getByDevice: (id: string) => byDevice[id] ?? null, getTotalCount: () => 3 };
    expect(h!.instances.header.params.globalFilters.getAnnotationCount()).toBe(3);

    window.dispatchEvent(new CustomEvent('myio:global-annotation-filter', { detail: { mode: 'apenas_com_anotacao' } }));
    expect(gridIds(STORES_A)).toEqual([]);
    expect(gridIds(STORES_B)).toEqual(['g-3']);
    expect(echo).toEqual([{ mode: 'apenas_com_anotacao' }]);

    window.dispatchEvent(new CustomEvent('myio:global-annotation-filter', { detail: { mode: 'ativado' } }));
    expect(gridIds(STORES_A)).toEqual(['g-1']);
  });

  it('internal support rule changed → the alarms are fetched again with the new flag', async () => {
    const h = await boot({ alarms: ALARMS });
    const alarmCalls = () => h.fetchMock.mock.calls.map((c) => String(c[0])).filter((u) => u.includes('/alarms?'));
    const before = alarmCalls().length;
    expect(alarmCalls()[before - 1]).toContain('isInternalSupportRule=false');

    (window as any).MyIOOrchestrator.isInternalSupportRule = true; // what the panel toggle does
    window.dispatchEvent(new CustomEvent('myio:internal-support-rule-changed', { detail: { value: true } }));
    await h.flush(10);
    expect(alarmCalls()).toHaveLength(before + 1);
    expect(alarmCalls()[before]).toContain('isInternalSupportRule=true');
  });

  it('bell toggles are persisted only through the injected callback (same TB endpoint as v-5.2.0)', async () => {
    const rich = { show: vi.fn(), hide: vi.fn(), configure: vi.fn() };
    const h = await boot({ lib: { AlarmNotificationTooltip: rich } });
    const posts = () => h.fetchMock.mock.calls.filter((c) => (c[1] as any)?.method === 'POST');
    expect(posts()).toHaveLength(0); // nothing is written while the dashboard loads
    expect(rich.configure).toHaveBeenCalled();

    const opts = rich.configure.mock.calls[0][0];
    opts.onToggleOffline({ value: true });
    await h.flush(5);
    expect(posts()).toHaveLength(1);
    const [url, init] = posts()[0] as [string, any];
    expect(url).toBe(`${TB_URL}/api/plugins/telemetry/CUSTOMER/${CUSTOMER_TB_ID}/attributes/SERVER_SCOPE`);
    expect(JSON.parse(init.body)).toEqual({ showOfflineAlarms: true });

    opts.onToggleInternalRule({ value: false });
    await h.flush(5);
    expect(JSON.parse((posts()[1][1] as any).body)).toEqual({ isInternalSupportRule: false });
  });

  describe('tickets', () => {
    const wizard = { open: vi.fn(), close: vi.fn() };
    const ticketLib = () => ({
      FreshdeskClient: class {},
      buildTicketServiceOrchestrator: vi.fn(async () => ({ tickets: [], deviceTicketMap: new Map() })),
      createNewTicketWizard: vi.fn(() => wizard),
    });
    const settings = { freshdeskApiKey: 'test-freshdesk-key' };
    beforeEach(() => wizard.open.mockClear());

    it('gate closed (customer user, tickets_only_to_myio default): button hidden, nothing built, no wizard', async () => {
      const lib = ticketLib();
      const gate = capture('myio:tickets-gate-changed');
      const h = await boot({ settings, serverScope: { tickets_enabled: true }, lib });
      expect((window as any).MyIOUtils.ticketsEnabled).toBe(false);
      expect(gate).toEqual([{ ticketsEnabled: false }]);
      expect(h.instances.header.setNotifButtonVisible).toHaveBeenLastCalledWith('ticket', false);
      expect(lib.buildTicketServiceOrchestrator).not.toHaveBeenCalled();
      h.instances.header.params.onTicketClick();
      expect(lib.createNewTicketWizard).not.toHaveBeenCalled();
    });

    it('gate open: orchestrator built once; the click opens the new-ticket wizard with the dashboard devices', async () => {
      const lib = ticketLib();
      const h = await boot({
        settings, serverScope: { tickets_enabled: true }, lib,
        currentUser: { email: 'dev@myio.com.br', authority: 'CUSTOMER_USER' },
      });
      expect((window as any).MyIOUtils.ticketsEnabled).toBe(true);
      expect(h.instances.header.setNotifButtonVisible).toHaveBeenLastCalledWith('ticket', true);
      expect(lib.buildTicketServiceOrchestrator).toHaveBeenCalledTimes(1);

      h.instances.header.params.onTicketClick();
      h.instances.header.params.onTicketClick();
      expect(lib.createNewTicketWizard).toHaveBeenCalledTimes(1); // one wizard, reused
      expect(wizard.open).toHaveBeenCalledTimes(2);
      const cfg = (lib.createNewTicketWizard.mock.calls[0] as any[])[0];
      expect(cfg.freshdeskApiKey).toBe('test-freshdesk-key');
      // STATE.itemsBase order (tree order); compared by identifier here.
      const offered = cfg.getDevices().sort((a: any, b: any) => a.identifier.localeCompare(b.identifier));
      expect(offered).toEqual([
        { identifier: 'CAG-1', label: 'Chiller 1', domain: 'energy', deviceProfile: 'CHILLER' },
        { identifier: 'H7', label: 'Hidrômetro Loja 7', domain: 'water', deviceProfile: 'HIDROMETRO' },
        { identifier: 'L101', label: 'Loja 101', domain: 'energy', deviceProfile: '3F_MEDIDOR' },
      ]);
    });

    it('gate opens later, when the user e-mail is only known from the API', async () => {
      const lib = ticketLib();
      const gate = capture('myio:tickets-gate-changed');
      await boot({
        settings, serverScope: { tickets_enabled: true }, lib,
        currentUser: { firstName: 'Dev', authority: 'CUSTOMER_USER' },
        tbUser: { id: { id: 'tb-user-9' }, email: 'dev@myio.com.br', authority: 'CUSTOMER_USER', firstName: 'Dev' },
      });
      expect(gate).toEqual([{ ticketsEnabled: false }, { ticketsEnabled: true }]);
      expect(lib.buildTicketServiceOrchestrator).toHaveBeenCalledTimes(1);
      expect((window as any).TicketServiceOrchestrator).toBeTruthy();
    });

    it('tickets_enabled off: closed for everyone', async () => {
      const lib = ticketLib();
      await boot({ settings, lib, currentUser: { email: 'dev@myio.com.br', authority: 'CUSTOMER_USER' } });
      expect((window as any).MyIOUtils.ticketsEnabled).toBe(false);
      expect(lib.buildTicketServiceOrchestrator).not.toHaveBeenCalled();
    });
  });
});
