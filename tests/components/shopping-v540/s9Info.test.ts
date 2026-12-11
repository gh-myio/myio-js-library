/**
 * v-5.4.0 widget migration — slice S9 (info panel parity).
 * Plan: docs/plans/v540-widget-migration-plan.md
 *
 * Library tests run the real breakdown functions and the real info component in jsdom (the
 * InfoTooltip, the exporters and the selection store are injected fakes; the chart never
 * starts). Controller tests use the harness. No network.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportMapDomain } from '../../../src/utils/exportMapDomain';
import { parseClassificationEntities } from '../../../src/utils/devices/classificationTree';
import {
  computeInfoBreakdown,
  createTelemetryInfoShoppingComponent,
  INFO_GROUP_DRAG_MIME,
  INFO_RESIDUAL_KEY,
  resolveInfoBreakdown,
  toInfoExportRows,
} from '../../../src/components/telemetry-info-shopping';
import { CONTROLLER_SRC, loadController, TREE_FIXTURE, type Harness } from './harness';

const DOMAIN = exportMapDomain() as Record<string, any>;
const [CODE_A, , CODE_C] = Object.keys(DOMAIN); // accumulated with a breakdown rule, …, instant
const TREE = parseClassificationEntities(TREE_FIXTURE.data.items);
const TREE_A = TREE.domains.find((d) => d.code === CODE_A)!;
const TREE_C = TREE.domains.find((d) => d.code === CODE_C)!;

const COLS = [
  { key: 'in', label: 'Entrada', profiles: ['REF_METER'] },
  { key: 'a', label: 'Grupo A', profiles: ['PA'] },
  { key: 'b', label: 'Grupo B', profiles: ['PB'] },
];
const RULE = { referenceProfiles: ['ref_meter'], residualLabel: 'Resto', residualIcon: '🧩' };
const BOUND = resolveInfoBreakdown(COLS, RULE)!;

const sum = (inn: number, a: number, b: number) => ({
  in: { total: inn, count: 1 },
  a: { total: a, count: 2 },
  b: { total: b, count: 1 },
});
const entry = (r: ReturnType<typeof computeInfoBreakdown>, key: string) => r.entries.find((e) => e.key === key)!;

describe('S9 — breakdown rule bound to the tree (lib)', () => {
  it('finds the reference column by deviceProfile, case-insensitively', () => {
    expect(BOUND.referenceKey).toBe('in');
    expect(BOUND.residual).toEqual({ key: INFO_RESIDUAL_KEY, label: 'Resto', icon: '🧩' });
    expect(BOUND.tolerance).toBe(0.02);
  });

  it('binds the descriptor rule to the real tree fixture', () => {
    const rule = DOMAIN[CODE_A].breakdown;
    const bound = resolveInfoBreakdown(TREE_A.columns, rule)!;
    const refColumn = TREE_A.columns.find((c) => c.key === bound.referenceKey)!;
    expect(refColumn.profiles.some((p) => rule.referenceProfiles.includes(p))).toBe(true);
    // Only one column of the domain holds a reference profile.
    const holders = TREE_A.columns.filter((c) => c.profiles.some((p) => rule.referenceProfiles.includes(p)));
    expect(holders).toHaveLength(1);
  });

  it('returns null without a rule, without a matching column, or with a single column', () => {
    expect(resolveInfoBreakdown(COLS, null)).toBeNull();
    expect(resolveInfoBreakdown(COLS, { referenceProfiles: ['OTHER'] })).toBeNull();
    expect(resolveInfoBreakdown([COLS[0]], RULE)).toBeNull();
    expect(DOMAIN[CODE_C].breakdown).toBeUndefined();
    expect(resolveInfoBreakdown(TREE_C.columns, DOMAIN[CODE_C].breakdown)).toBeNull();
  });

  it('no residual entry when the rule has no residual label', () => {
    expect(resolveInfoBreakdown(COLS, { referenceProfiles: ['REF_METER'] })!.residual).toBeNull();
  });
});

describe('S9 — residual, percentage base and validation (lib)', () => {
  it('residual = reference − Σ parts; shares over parts + residual; reference is 100 %', () => {
    const r = computeInfoBreakdown(COLS, sum(100, 30, 20), BOUND);
    expect(entry(r, 'in')).toMatchObject({ role: 'reference', total: 100, perc: 100 });
    expect(entry(r, 'a')).toMatchObject({ role: 'part', total: 30, perc: 30 });
    expect(entry(r, 'b').perc).toBe(20);
    expect(entry(r, INFO_RESIDUAL_KEY)).toMatchObject({ role: 'residual', total: 50, perc: 50 });
    expect(r.activeTotal).toBe(100);
    expect(r.validation).toBe('ok');
  });

  it('parts above the reference within the tolerance: residual clamps to 0, still ok', () => {
    const r = computeInfoBreakdown(COLS, sum(100, 60, 41), BOUND);
    expect(entry(r, INFO_RESIDUAL_KEY).total).toBe(0);
    expect(r.residualRaw).toBe(-1);
    expect(r.validation).toBe('ok');
    expect(r.activeTotal).toBe(101);
  });

  it('parts above the reference by more than the tolerance are flagged', () => {
    const r = computeInfoBreakdown(COLS, sum(100, 60, 43), BOUND);
    expect(r.validation).toBe('over');
    expect(r.excess).toBe(3);
  });

  it('exactly at the tolerance is not flagged', () => {
    expect(computeInfoBreakdown(COLS, sum(100, 60, 42), BOUND).validation).toBe('ok');
  });

  it('reference without a value: no residual, no validation, shares over the parts', () => {
    const r = computeInfoBreakdown(COLS, sum(0, 30, 10), BOUND);
    expect(r.validation).toBe('none');
    expect(entry(r, INFO_RESIDUAL_KEY).total).toBe(0);
    expect(entry(r, 'a').perc).toBe(75);
    expect(r.activeTotal).toBe(40);
  });

  it('without a rule the columns are peers: plain shares of their sum', () => {
    const r = computeInfoBreakdown(COLS, sum(50, 30, 20), null);
    expect(r.entries.map((e) => e.role)).toEqual(['part', 'part', 'part']);
    expect(entry(r, 'in').perc).toBe(50);
    expect(r.activeTotal).toBe(100);
    expect(r.referenceTotal).toBeNull();
    expect(r.validation).toBe('none');
  });

  it('group filter: an inactive group leaves the base and invalidates the residual', () => {
    const r = computeInfoBreakdown(COLS, sum(100, 30, 20), BOUND, { a: false });
    expect(entry(r, 'a')).toMatchObject({ active: false, perc: null });
    expect(entry(r, 'b').perc).toBe(100);
    expect(entry(r, INFO_RESIDUAL_KEY)).toMatchObject({ active: false, perc: null });
    expect(r.residualValid).toBe(false);
    expect(r.activeTotal).toBe(20);
  });

  it('export rows: sorted by value, cleaned label, share of the list', () => {
    const rows = toInfoExportRows([
      { id: '1', label: 'Fancoil 25 (Fancoil)', identifier: 'F25', value: 10 },
      { id: '2', labelOrName: 'Chiller', value: 30 },
      { id: '3', name: 'Sem leitura', value: null },
    ]);
    expect(rows.map((r) => r.labelOrName)).toEqual(['Chiller', 'Fancoil 25', 'Sem leitura']);
    expect(rows[0]).toMatchObject({ entityId: '2', val: 30, perc: 75 });
    expect(rows[1].deviceIdentifier).toBe('F25');
    expect(rows[2].val).toBeNull();
  });
});

describe('S9 — info panel component (agnostic mode)', () => {
  let container: HTMLElement;
  let inst: ReturnType<typeof createTelemetryInfoShoppingComponent> | null = null;
  const tooltip = { show: vi.fn(), startDelayedHide: vi.fn() };
  const exporters = { csv: vi.fn(), xls: vi.fn(), pdf: vi.fn() };
  const store = { registerEntity: vi.fn() };

  const DEVICES = {
    in: [{ id: 'd-in', label: 'Relógio', identifier: 'REL', value: 100 }],
    a: [
      { id: 'd-a1', label: 'Chiller 1 (Chiller)', identifier: 'CH1', value: 10, ingestionId: 'ing-a1' },
      { id: 'd-a2', label: 'Bomba 2', identifier: 'B2', value: 20 },
    ],
    b: [{ id: 'd-b1', label: 'Loja 7', identifier: 'L7', value: 20 }],
  };

  function mount(over: Record<string, unknown> = {}) {
    inst = createTelemetryInfoShoppingComponent({
      container,
      domain: 'dom-x' as any,
      columns: COLS,
      unit: 'u',
      breakdown: BOUND,
      enableGroupFilter: true,
      deviceTooltips: true,
      enableGroupDrag: true,
      alarmFilterBanner: true,
      infoTooltip: tooltip,
      exporters,
      selectionStore: store,
      getExportPeriod: () => ({ startISO: '2026-12-01T00:00:00Z', endISO: '2026-12-11T00:00:00Z' }),
      getCustomerName: () => 'Shopping Teste',
      ...over,
    } as any);
    return inst;
  }
  const text = (sel: string) => inst!.element.querySelector(sel)?.textContent?.trim();
  const card = (key: string) => inst!.element.querySelector(`.tis-card[data-category="${key}"]`) as HTMLElement;

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 0); // the pie chart never starts in jsdom
    container = document.createElement('div');
    document.body.appendChild(container);
    vi.clearAllMocks();
  });
  afterEach(() => {
    inst?.destroy();
    inst = null;
    container.remove();
    vi.unstubAllGlobals();
  });

  it('renders one card per column, the residual and the total with the computed values', () => {
    mount();
    inst!.setColumnsData(sum(100, 30, 20), DEVICES);
    expect(text('#gen__in')).toBe('100,00 u');
    expect(text('#genperc__in')).toBe('(100,0%)');
    expect(text('#gen__a')).toBe('30,00 u');
    expect(text('#genperc__a')).toBe('(30,0%)');
    expect(text(`#gen__${INFO_RESIDUAL_KEY}`)).toBe('50,00 u');
    expect(text(`#genperc__${INFO_RESIDUAL_KEY}`)).toBe('(50,0%)');
    expect(text('#gen__total')).toBe('100,00 u');
    expect(card(INFO_RESIDUAL_KEY).textContent).toContain('Resto');
    expect(inst!.getBreakdown()!.validation).toBe('ok');
  });

  it('RFC-0196: a card click toggles its group and announces myio:group-filter-changed', () => {
    mount();
    inst!.setColumnsData(sum(100, 30, 20), DEVICES);
    const seen: any[] = [];
    const h = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener('myio:group-filter-changed', h);
    try {
      card('a').click();
      expect(seen).toEqual([{ domain: 'dom-x', groupFilter: { in: true, a: false, b: true } }]);
      expect(card('a').classList.contains('tis-card--inactive')).toBe(true);
      expect(text('#genperc__a')).toBe('');
      expect(text('#gen__total')).toBe('20,00 u'); // residual out while a group is off
      expect(card(INFO_RESIDUAL_KEY).classList.contains('tis-card--inactive')).toBe(true);
      expect(card(INFO_RESIDUAL_KEY).querySelector('.tis-residual-note')).not.toBeNull();

      card('a').click();
      expect(seen[1].groupFilter).toEqual({ in: true, a: true, b: true });
      expect(card('a').classList.contains('tis-card--inactive')).toBe(false);
      expect(card(INFO_RESIDUAL_KEY).querySelector('.tis-residual-note')).toBeNull();
      expect(text('#gen__total')).toBe('100,00 u');
    } finally {
      window.removeEventListener('myio:group-filter-changed', h);
    }
  });

  it('the (i), the residual and the total cards do not toggle a group', () => {
    mount();
    inst!.setColumnsData(sum(100, 30, 20), DEVICES);
    const spy = vi.fn();
    window.addEventListener('myio:group-filter-changed', spy);
    try {
      (card('a').querySelector('.tis-tooltip') as HTMLElement).click();
      card(INFO_RESIDUAL_KEY).click();
      card('total').click();
      expect(spy).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('myio:group-filter-changed', spy);
    }
  });

  it('(i) opens the InfoTooltip with summary, device list and export footer', () => {
    mount();
    inst!.setColumnsData(sum(100, 30, 20), DEVICES);
    const tip = card('a').querySelector('.tis-tooltip-trigger') as HTMLElement;
    tip.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(tooltip.show).toHaveBeenCalledTimes(1);
    const [trigger, opts] = tooltip.show.mock.calls[0];
    expect(trigger).toBe(tip);
    expect(opts.title).toBe('Grupo A');
    expect(opts.content).toContain('30,00 u');
    expect(opts.content).toContain('30,0%');
    // sorted by value, trailing parenthetical dropped
    expect(opts.content.indexOf('Bomba 2')).toBeLessThan(opts.content.indexOf('Chiller 1'));
    expect(opts.content).not.toContain('(Chiller)');
    expect(opts.content).toContain('data-format="pdf"');
    tip.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    expect(tooltip.startDelayedHide).toHaveBeenCalled();
  });

  it('residual tooltip: formula from the tree labels, no device list, no export', () => {
    mount();
    inst!.setColumnsData(sum(100, 30, 20), DEVICES);
    const tip = card(INFO_RESIDUAL_KEY).querySelector('.tis-tooltip-trigger') as HTMLElement;
    tip.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    const opts = tooltip.show.mock.calls[0][1];
    expect(opts.content).toContain('Entrada − (Grupo A + Grupo B)');
    expect(opts.content).not.toContain('tis-tt-export');
    expect(opts.content).not.toContain('tis-tt-expand');
  });

  it('tooltip buttons (rendered in <body>): "+" expands the list, export calls the exporter', () => {
    mount();
    inst!.setColumnsData(sum(100, 30, 20), DEVICES);
    (card('a').querySelector('.tis-tooltip-trigger') as HTMLElement).dispatchEvent(
      new MouseEvent('mouseover', { bubbles: true })
    );
    const portal = document.createElement('div');
    portal.innerHTML = tooltip.show.mock.calls[0][1].content;
    document.body.appendChild(portal);
    try {
      const list = portal.querySelector('.tis-tt-devices') as HTMLElement;
      const expand = portal.querySelector('.tis-tt-expand') as HTMLElement;
      expect(list.style.display).toBe('none');
      expand.click();
      expect(list.style.display).toBe('');
      expect(expand.getAttribute('aria-expanded')).toBe('true');
      expand.click();
      expect(list.style.display).toBe('none');

      (portal.querySelector('.tis-tt-export[data-format="xls"]') as HTMLElement).click();
      expect(exporters.xls).toHaveBeenCalledTimes(1);
      const [rows, label, unit, period, customer] = exporters.xls.mock.calls[0];
      expect(rows.map((r: any) => r.labelOrName)).toEqual(['Bomba 2', 'Chiller 1']);
      expect(label).toBe('Grupo A');
      expect(unit).toBe('u');
      expect(period.startISO).toBe('2026-12-01T00:00:00Z');
      expect(customer).toBe('Shopping Teste');
      expect(exporters.csv).not.toHaveBeenCalled();
    } finally {
      portal.remove();
    }
  });

  it('total tooltip exports the devices of the active part columns only', () => {
    mount();
    inst!.setColumnsData(sum(100, 30, 20), DEVICES);
    inst!.setGroupFilter({ b: false });
    (card('total').querySelector('.tis-tooltip-trigger') as HTMLElement).dispatchEvent(
      new MouseEvent('mouseover', { bubbles: true })
    );
    const portal = document.createElement('div');
    portal.innerHTML = tooltip.show.mock.calls[0][1].content;
    document.body.appendChild(portal);
    try {
      (portal.querySelector('.tis-tt-export[data-format="csv"]') as HTMLElement).click();
      const rows = exporters.csv.mock.calls[0][0];
      expect(rows.map((r: any) => r.entityId).sort()).toEqual(['d-a1', 'd-a2']);
    } finally {
      portal.remove();
    }
  });

  function drag(el: HTMLElement) {
    const data: Record<string, string> = {};
    const ev = new Event('dragstart', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', {
      value: { setData: (k: string, v: string) => (data[k] = v), effectAllowed: '' },
    });
    el.dispatchEvent(ev);
    return { data, ev };
  }

  it('dragging a column card carries the group payload and registers its devices', () => {
    mount();
    inst!.setColumnsData(sum(100, 30, 20), DEVICES);
    expect(card('a').getAttribute('draggable')).toBe('true');
    const { data } = drag(card('a'));
    expect(JSON.parse(data[INFO_GROUP_DRAG_MIME])).toEqual({
      type: 'myio-group',
      group: 'a',
      label: 'Grupo A',
      domain: 'dom-x',
      deviceIds: ['d-a1', 'd-a2'],
    });
    expect(data['text/plain']).toBe('myio-group:a:d-a1,d-a2');
    expect(store.registerEntity).toHaveBeenCalledTimes(2);
    expect(store.registerEntity.mock.calls[0][0]).toMatchObject({
      id: 'd-a1',
      name: 'Chiller 1',
      value: 10,
      unit: 'u',
      domain: 'dom-x',
      ingestionId: 'ing-a1',
    });
  });

  it('a column without devices does not start a drag; residual / total are not draggable', () => {
    mount();
    inst!.setColumnsData(sum(100, 30, 20), { ...DEVICES, b: [] });
    const { ev, data } = drag(card('b'));
    expect(ev.defaultPrevented).toBe(true);
    expect(data[INFO_GROUP_DRAG_MIME]).toBeUndefined();
    expect(card(INFO_RESIDUAL_KEY).hasAttribute('draggable')).toBe(false);
    expect(card('total').hasAttribute('draggable')).toBe(false);
  });

  it('alarm-filter banner follows the header and the grid events', () => {
    mount();
    const banner = inst!.element.querySelector('#tisAlarmFilterBanner') as HTMLElement;
    expect(banner.classList.contains('tis-hidden')).toBe(true);
    window.dispatchEvent(new CustomEvent('myio:global-alarm-filter', { detail: { mode: 'apenas_ativados' } }));
    expect(banner.classList.contains('tis-hidden')).toBe(false);
    expect(banner.textContent).toContain('apenas dispositivos com alarmes');
    window.dispatchEvent(
      new CustomEvent('myio:telemetry-alarm-filter-changed', { detail: { mode: 'apenas_desativados' } })
    );
    expect(banner.textContent).toContain('sem alarmes');
    window.dispatchEvent(new CustomEvent('myio:global-alarm-filter', { detail: { mode: 'ativado' } }));
    expect(banner.classList.contains('tis-hidden')).toBe(true);
  });

  it('validation: parts above the reference flag the reference card, and the flag clears', () => {
    mount();
    inst!.setColumnsData(sum(100, 60, 43), DEVICES);
    expect(card('in').classList.contains('tis-card--error')).toBe(true);
    const icon = card('in').querySelector('.tis-error-icon') as HTMLElement;
    expect(icon.getAttribute('data-message')).toContain('103,00 u');
    icon.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(tooltip.show.mock.calls[0][1].title).toBe('Inconsistência de Dados');

    inst!.setColumnsData(sum(100, 30, 20), DEVICES);
    expect(card('in').classList.contains('tis-card--error')).toBe(false);
    expect(card('in').querySelector('.tis-error-icon')).toBeNull();
  });

  it('instant domain: mean per column and device count, never a share or a residual', () => {
    mount({ measureKind: 'instant', deviceNoun: ['sensor', 'sensores'] });
    inst!.setColumnsData(sum(0, 0, 0), {
      in: [{ id: 's1', value: 20 }],
      a: [{ id: 's2', value: 22 }, { id: 's3', value: 26 }, { id: 's4', value: null }],
      b: [],
    });
    expect(card(INFO_RESIDUAL_KEY)).toBeNull();
    expect(text('#gen__a')).toBe('24,00 u');
    expect(text('#genperc__a')).toBe('(3 sensores)');
    expect(text('#genperc__in')).toBe('(1 sensor)');
    expect(text('#gen__b')).toBe('—');
    expect(text('#gen__total')).toBe('22,67 u'); // mean of the 3 readings
  });

  it('clearData zeroes through the panel unit', () => {
    mount();
    inst!.setColumnsData(sum(100, 30, 20), DEVICES);
    inst!.clearData();
    expect(text('#gen__a')).toBe('0,00 u');
    expect(text('#gen__total')).toBe('0,00 u');
  });

  it('destroy removes the window / document listeners', () => {
    mount();
    inst!.setColumnsData(sum(100, 30, 20), DEVICES);
    const el = inst!.element;
    inst!.destroy();
    inst = null;
    window.dispatchEvent(new CustomEvent('myio:global-alarm-filter', { detail: { mode: 'apenas_ativados' } }));
    expect(el.querySelector('#tisAlarmFilterBanner')!.classList.contains('tis-hidden')).toBe(true);
    const portal = document.createElement('div');
    portal.innerHTML = '<button class="tis-tt-export" data-tis-owner="tis-1" data-format="csv" data-group="a"></button>';
    document.body.appendChild(portal);
    (portal.firstElementChild as HTMLElement).click();
    portal.remove();
    expect(exporters.csv).not.toHaveBeenCalled();
  });

  it('options are opt-in: a plain columns panel keeps the old behaviour', () => {
    inst = createTelemetryInfoShoppingComponent({
      container,
      domain: 'dom-x' as any,
      columns: COLS,
      unit: 'u',
    } as any);
    inst.setColumnsData({ in: { total: 50 }, a: { total: 30 }, b: { total: 20 } });
    expect(text('#gen__total')).toBe('100,00 u');
    expect(text('#genperc__in')).toBe('(50,0%)');
    expect(card('a').hasAttribute('data-group')).toBe(false);
    expect(card('a').hasAttribute('draggable')).toBe(false);
    expect(inst.element.querySelector('#tisAlarmFilterBanner')).toBeNull();
    expect(inst.element.querySelector('.tis-tooltip-trigger')).toBeNull();
    const spy = vi.fn();
    window.addEventListener('myio:group-filter-changed', spy);
    card('a').click();
    window.removeEventListener('myio:group-filter-changed', spy);
    expect(spy).not.toHaveBeenCalled();
  });

  it('legacy fixed-category mode is untouched', () => {
    inst = createTelemetryInfoShoppingComponent({ container, domain: Object.keys(DOMAIN)[0] as any });
    inst.setEnergyData({ entrada: { total: 100 }, lojas: { total: 40 } });
    expect(text('#lojasPerc')).toBe('(40,0%)');
    expect(inst.getGroupFilter()).toEqual({});
  });
});

describe('S9 — controller wiring (harness)', () => {
  let h: Harness;
  const goTo = (tab: string) => h.instances.menu.params.onTabChange(tab);

  async function boot(options: Parameters<typeof loadController>[0] = {}, wait = 260): Promise<Harness> {
    h = loadController(options);
    await h.self.onInit();
    await h.flush(wait);
    return h;
  }
  afterEach(() => h?.dispose());

  it('creates the info panel with the breakdown bound from descriptor + tree and the parity options', async () => {
    await boot();
    goTo(CODE_A);
    await h.flush(20);
    const info = h.instances.infos.get(CODE_A);
    expect(info).toBeTruthy();
    const p = info.params;
    const expected = resolveInfoBreakdown(TREE_A.columns, DOMAIN[CODE_A].breakdown)!;
    expect(p.breakdown).toEqual(expected);
    expect(p.columns.find((c: any) => c.key === expected.referenceKey).profiles.length).toBeGreaterThan(0);
    expect(p).toMatchObject({
      enableGroupFilter: true,
      deviceTooltips: true,
      enableGroupDrag: true,
      alarmFilterBanner: true,
      measureKind: DOMAIN[CODE_A].measureKind,
    });
    expect(typeof p.getExportPeriod).toBe('function');
    // title from the tree's label, never the raw domain code
    expect(p.labelWidget).toBe(`Informações de ${TREE_A.label}`);
  });

  it('feeds the panel with the devices behind each column', async () => {
    await boot();
    goTo(CODE_A);
    await h.flush(20);
    const info = h.instances.infos.get(CODE_A);
    const [summary, devices] = info.setColumnsData.mock.calls.at(-1);
    expect(Object.keys(summary).sort()).toEqual(TREE_A.columns.map((c) => c.key).sort());
    const all = Object.values(devices as Record<string, any[]>).flat();
    expect(all.map((d) => d.name)).toContain('Loja 101');
    expect(all.every((d) => d.domain === CODE_A)).toBe(true);
  });

  it('an instant domain gets no breakdown', async () => {
    await boot();
    goTo(CODE_C);
    await h.flush(20);
    const p = h.instances.infos.get(CODE_C).params;
    expect(p.breakdown).toBeNull();
    expect(p.measureKind).toBe('instant');
  });

  it('a panel created while the alarm filter is on shows the banner', async () => {
    await boot();
    window.dispatchEvent(new CustomEvent('myio:global-alarm-filter', { detail: { mode: 'apenas_ativados' } }));
    const other = TREE.domains.map((d) => d.code).find((c) => !h.instances.infos.has(c))!;
    goTo(other);
    await h.flush(20);
    expect(h.instances.infos.get(other).setAlarmFilterMode).toHaveBeenCalledWith('apenas_ativados');
  });

  it('the controller carries no breakdown rule of its own', () => {
    expect(CONTROLLER_SRC).not.toMatch(/referenceProfiles\s*:/);
    expect(CONTROLLER_SRC).not.toMatch(/residualLabel\s*:/);
    expect(CONTROLLER_SRC).not.toContain('Não Mapeado');
    expect(CONTROLLER_SRC).toContain('resolveInfoBreakdown');
  });
});
