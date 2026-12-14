/**
 * v-5.4.0 widget migration — slice S6 (menu parity: reports hub from the tree, logout, version
 * checker, theme toggle, restrict_view on tabs, hash deep links).
 * Plan: docs/plans/v540-widget-migration-plan.md
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/components/library-version-checker', () => ({
  createLibraryVersionChecker: vi.fn(() => ({ destroy: vi.fn(), setTheme: vi.fn() })),
}));

import { createLibraryVersionChecker } from '../../../src/components/library-version-checker';
import {
  buildMenuDeepLinkHash,
  clearMenuDeepLinkHash,
  createMenuShoppingComponent,
  parseMenuDeepLinkHash,
  performMenuShoppingLogout,
  readStoredMenuThemeMode,
  setMenuDeepLinkHash,
} from '../../../src/components/menu-shopping';
import type { MenuShoppingParams } from '../../../src/components/menu-shopping';
import {
  buildTreeReportCatalog,
  openTreeReportsHub,
  TREE_REPORT_ALL_ID,
  TREE_REPORT_KIND,
} from '../../../src/components/premium-modals/reports-hub';
import { classifyGcdrDevices } from '../../../src/components/shopping-dashboard';
import { parseClassificationEntities } from '../../../src/utils/devices/classificationTree';
import { exportMapDomain } from '../../../src/utils/exportMapDomain';
import { isFeatureVisible } from '../../../src/utils/featureVisibility';
import { CONTROLLER_SRC, DEFAULT_DEVICES, TB_URL, TREE_FIXTURE, loadController, type Harness } from './harness';

const checker = vi.mocked(createLibraryVersionChecker);
const tree = parseClassificationEntities(TREE_FIXTURE);
const DEVICES = [
  ...DEFAULT_DEVICES,
  { id: 'g-5', name: 'Loja 102', label: 'Loja 102', deviceProfile: '3F_MEDIDOR', identifier: 'L102', ingestionId: 'ing-5' },
];
const classified = classifyGcdrDevices(DEVICES as any, tree).byDomainColumn;
const DOMAIN = exportMapDomain();
const FIRST = tree.domains[0];
const SECOND = tree.domains[1];

const flush = async (n = 8) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
const $ = (sel: string, root: ParentNode = document) => root.querySelector(sel) as HTMLElement | null;
const card = (domain: string, item: string) =>
  $(`.rh-card[data-domain="${domain}"][data-item="${item}"]`) as HTMLButtonElement | null;

const treeTabs = () =>
  tree.domains.map((d) => ({ id: `tab-${d.code}`, domain: d.code as any, label: d.label, icon: '•', enabled: true }));
const ALARM_TAB = { id: 'tab-alarm', domain: 'alarm' as any, label: 'Alarmes', icon: '🔔', enabled: true, featureKey: 'alarms' };

function fakeEnv(hash = '') {
  const location = { hash, href: `https://tb.test/dashboards/abc${hash}` };
  const history = {
    state: null as unknown,
    replaceState: vi.fn((_s: unknown, _t: string, url: string) => {
      location.href = url;
      location.hash = url.includes('#') ? `#${url.split('#')[1]}` : '';
    }),
  };
  return { location, history };
}

const menus: Array<{ destroy(): void }> = [];
function makeMenu(over: Partial<MenuShoppingParams> = {}, template: Record<string, unknown> = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const onTabChange = vi.fn();
  const menu = createMenuShoppingComponent({
    container,
    onTabChange,
    ...over,
    configTemplate: { initialDomain: FIRST.code as any, tabs: [...treeTabs(), ALARM_TAB], ...template },
  });
  menus.push(menu);
  const tabEl = (domain: string) => $(`.msh-tab[data-domain="${domain}"]`, container) as HTMLButtonElement;
  return { menu, container, onTabChange, tabEl };
}

beforeEach(() => {
  document.body.innerHTML = '';
  checker.mockClear();
  localStorage.clear();
});
afterEach(() => {
  while (menus.length) menus.pop()!.destroy();
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S6 — reports catalog follows the classification tree', () => {
  it('one item per column of each domain plus one with every column; no fixed list', () => {
    const built = buildTreeReportCatalog(tree, classified, DOMAIN, { itemsDefault: true });
    expect(built.catalogDomains).toEqual(tree.domains.map((d) => d.code));
    for (const d of tree.domains) {
      const entry = built.catalog.find((c) => c.id === d.code)!;
      const expected = d.columns.map((c) => c.key);
      if (expected.length > 1) expected.push(TREE_REPORT_ALL_ID);
      expect(entry.items.map((i) => i.id)).toEqual(expected);
      expect(entry.items.every((i) => i.kind === TREE_REPORT_KIND)).toBe(true);
      expect(entry.label).toContain(d.label);
      d.columns.forEach((c, i) => expect(entry.items[i].label).toBe(c.label));
    }
    expect(built.itemKeys).toContain(`${FIRST.code}_${FIRST.columns[0].key}`);
  });

  it('follows an arbitrary tree: only domains the report modal can serve, whatever the columns', () => {
    const custom = {
      domains: [
        { code: 'gas', label: 'Gás', order: 0, columns: [{ key: 'gas-kitchens', label: 'Cozinhas', order: 0, profiles: [] }] },
        { code: FIRST.code, label: 'Qualquer', order: 1, columns: [{ key: 'col-x', label: 'Coluna X', order: 0, profiles: [] }] },
      ],
      profileIndex: {},
    };
    const built = buildTreeReportCatalog(custom, { [FIRST.code]: { 'col-x': [{ ingestionId: 'i-1', label: 'D1' }] } }, null, {
      itemsDefault: true,
    });
    expect(built.catalogDomains).toEqual([FIRST.code]);
    // single column → no aggregate item
    expect(built.catalog[0].items.map((i) => i.id)).toEqual(['col-x']);
    expect(built.getItemsList(FIRST.code, 'col-x').map((i) => i.id)).toEqual(['i-1']);
    // the caller can widen what the destination serves
    expect(
      buildTreeReportCatalog(custom, {}, null, { supportedDomains: ['gas', FIRST.code] }).catalogDomains
    ).toEqual(['gas', FIRST.code]);
  });

  it('itemsList of a column carries only that column, id = ingestionId; "todos" labels each column', () => {
    const built = buildTreeReportCatalog(tree, classified, DOMAIN);
    const stores = built.getItemsList('energy', 'energy-stores');
    expect(stores.map((i) => i.id)).toEqual(['ing-1', 'ing-5']);
    expect(stores[0]).toMatchObject({ identifier: 'L101', label: 'Loja 101' });
    expect(stores[0].groupLabel).toBeUndefined();
    expect(built.getItemsList('energy', 'energy-commonarea').map((i) => i.id)).toEqual(['ing-2']);
    const all = built.getItemsList('energy', TREE_REPORT_ALL_ID);
    expect(all.map((i) => i.id).sort()).toEqual(['ing-1', 'ing-2', 'ing-5']);
    const storesLabel = FIRST.columns.find((c) => c.key === 'energy-stores')!.label;
    expect(all.find((i) => i.id === 'ing-1')!.groupLabel).toBe(storesLabel);
    expect(built.getItemsList('energy', 'nope')).toEqual([]);
    expect(built.getItemsList('nope', 'energy-stores')).toEqual([]);
  });

  it('enablement: free-form tree-keyed map (object or JSON text) + default for absent keys', () => {
    const off = buildTreeReportCatalog(tree, classified, DOMAIN);
    expect(Object.values(off.enabledItems).every((v) => v === false)).toBe(true);
    const some = buildTreeReportCatalog(tree, classified, DOMAIN, {
      enabledItems: { 'energy_energy-stores': true, energy_todos: 'yes' },
    });
    expect(some.enabledItems['energy_energy-stores']).toBe(true);
    expect(some.enabledItems.energy_todos).toBe(false); // only booleans count
    const text = buildTreeReportCatalog(tree, classified, DOMAIN, {
      enabledItems: '{"energy_energy-stores":false}',
      itemsDefault: true,
    });
    expect(text.enabledItems['energy_energy-stores']).toBe(false);
    expect(text.enabledItems.energy_todos).toBe(true);
    expect(buildTreeReportCatalog(tree, classified, DOMAIN, { enabledItems: '{broken' }).enabledItems.energy_todos).toBe(false);
  });
});

describe('S6 — reports hub opens a report with the devices of the chosen group only', () => {
  const handles: Array<{ close(): void }> = [];
  afterEach(() => {
    while (handles.length) handles.pop()!.close();
  });
  const base = () => ({ customerId: 'ing-cust', api: { clientId: 'c', clientSecret: 's' }, ui: { theme: 'light' } }) as any;

  it('column card → same report modal, itemsList = that column', async () => {
    const openAllReport = vi.fn();
    const ensureReady = vi.fn(async () => undefined);
    const onOpenReport = vi.fn();
    handles.push(
      openTreeReportsHub({
        tree, classified, domainMap: DOMAIN, itemsDefault: true, getAllReportBase: base, ensureReady,
        openAllReport, onOpenReport, customerName: 'Shopping Teste',
      })
    );
    expect($('#myio-reports-hub')).toBeTruthy();
    expect(card('energy', 'energy-stores')!.dataset.state).toBe('enabled');
    card('energy', 'energy-stores')!.click();
    await flush();
    expect(ensureReady).toHaveBeenCalledTimes(1);
    expect(openAllReport).toHaveBeenCalledTimes(1);
    const p = openAllReport.mock.calls[0][0];
    expect(p).toMatchObject({ customerId: 'ing-cust', domain: 'energy', group: 'energy-stores', customerName: 'Shopping Teste' });
    expect(p.groupTitle).toBe(FIRST.columns.find((c) => c.key === 'energy-stores')!.label);
    expect(p.itemsList.map((i: any) => i.id)).toEqual(['ing-1', 'ing-5']);
    expect(onOpenReport).toHaveBeenCalledWith(expect.objectContaining({ domain: 'energy', item: 'energy-stores', itemsCount: 2 }));
    expect($('#myio-reports-hub')).toBeNull(); // the hub closes once the report opens
  });

  it('"todos" card → every column of that domain, never another domain', async () => {
    const openAllReport = vi.fn();
    handles.push(openTreeReportsHub({ tree, classified, itemsDefault: true, getAllReportBase: base, openAllReport }));
    card('energy', TREE_REPORT_ALL_ID)!.click();
    await flush();
    const ids = openAllReport.mock.calls[0][0].itemsList.map((i: any) => i.id).sort();
    expect(ids).toEqual(['ing-1', 'ing-2', 'ing-5']);
    expect(ids).not.toContain('ing-3'); // the water meter
  });

  it('items are locked unless enabled; the initial tab is the active domain', async () => {
    const openAllReport = vi.fn();
    handles.push(
      openTreeReportsHub({
        tree, classified, getAllReportBase: base, openAllReport, initialDomain: SECOND.code,
        enabledItems: { [`${SECOND.code}_${SECOND.columns[0].key}`]: true },
      })
    );
    expect(card('energy', 'energy-stores')!.dataset.state).toBe('locked');
    card('energy', 'energy-stores')!.click();
    await flush();
    expect(openAllReport).not.toHaveBeenCalled();
    expect($(`.rh-tab[data-domain="${SECOND.code}"]`)!.getAttribute('aria-selected')).toBe('true');
    expect(card(SECOND.code, SECOND.columns[0].key)!.dataset.state).toBe('enabled');
  });

  it('a failing ensureReady keeps the hub open and opens nothing', async () => {
    const openAllReport = vi.fn();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const onError = vi.fn();
    handles.push(
      openTreeReportsHub({
        tree, classified, itemsDefault: true, getAllReportBase: base, openAllReport, onError,
        ensureReady: async () => {
          throw new Error('token');
        },
      })
    );
    card('energy', 'energy-stores')!.click();
    await flush();
    expect(openAllReport).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ phase: 'prepare' }));
    expect($('#myio-reports-hub')).toBeTruthy();
    warn.mockRestore();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S6 — menu entries (reports / goals) are opt-in', () => {
  it('not rendered by default; rendered and wired when enabled', () => {
    const plain = makeMenu();
    expect($('[data-entry="reports"]', plain.container)).toBeNull();
    expect($('[data-entry="goals"]', plain.container)).toBeNull();
    expect($('.msh-theme-toggle', plain.container)).toBeNull();

    const onReportsClick = vi.fn();
    const onGoalsClick = vi.fn();
    const m = makeMenu({ onReportsClick, onGoalsClick }, { showReportsButton: true, showGoalsButton: true });
    $('[data-entry="reports"]', m.container)!.click();
    $('[data-entry="goals"]', m.container)!.click();
    expect(onReportsClick).toHaveBeenCalledTimes(1);
    expect(onGoalsClick).toHaveBeenCalledTimes(1);
    // an entry is not a tab: no tab change, the active tab stays
    expect(m.onTabChange).not.toHaveBeenCalled();
    expect(m.menu.getCurrentDomain()).toBe(FIRST.code);
  });
});

describe('S6 — logout', () => {
  const storage = () => ({
    local: { getItem: vi.fn(() => 'jwt-abc'), removeItem: vi.fn() },
    session: { clear: vi.fn() },
  });

  it('confirm → POST /api/auth/logout on the TB host → session cleared → login page', async () => {
    const st = storage();
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200 })) as any;
    const redirect = vi.fn();
    const onSessionCleared = vi.fn();
    const r = await performMenuShoppingLogout({
      tbBaseUrl: TB_URL, fetchImpl, redirect, onSessionCleared, storage: st, confirm: () => true,
    });
    expect(r).toBe('done');
    expect(fetchImpl).toHaveBeenCalledWith(
      `${TB_URL}/api/auth/logout`,
      expect.objectContaining({ method: 'POST', headers: expect.objectContaining({ 'X-Authorization': 'Bearer jwt-abc' }) })
    );
    expect(st.local.removeItem).toHaveBeenCalledWith('jwt_token');
    expect(st.session.clear).toHaveBeenCalled();
    expect(onSessionCleared).toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith('/login');
  });

  it('cancelled: nothing happens', async () => {
    const st = storage();
    const fetchImpl = vi.fn() as any;
    const redirect = vi.fn();
    expect(await performMenuShoppingLogout({ fetchImpl, redirect, storage: st, confirm: async () => false })).toBe('cancelled');
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(st.local.removeItem).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it('401 counts as logged out; any other failure still clears and redirects', async () => {
    const a = storage();
    const redirectA = vi.fn();
    expect(
      await performMenuShoppingLogout({
        fetchImpl: (async () => ({ ok: false, status: 401 })) as any, redirect: redirectA, storage: a, confirm: () => true,
      })
    ).toBe('done');
    expect(redirectA).toHaveBeenCalledWith('/login');

    const b = storage();
    const redirectB = vi.fn();
    const onError = vi.fn();
    expect(
      await performMenuShoppingLogout({
        fetchImpl: (async () => ({ ok: false, status: 500 })) as any, redirect: redirectB, onError, storage: b, confirm: () => true,
      })
    ).toBe('forced');
    expect(onError).toHaveBeenCalledTimes(1);
    expect(b.local.removeItem).toHaveBeenCalledWith('jwt_token');
    expect(redirectB).toHaveBeenCalledWith('/login');
  });

  it('menu button runs the built-in logout only when `logout` is configured', async () => {
    const legacyClick = vi.fn();
    const legacy = makeMenu({ onLogoutClick: legacyClick });
    $('.msh-footer-btn.logout', legacy.container)!.click();
    expect(legacyClick).toHaveBeenCalledTimes(1);

    const st = storage();
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200 })) as any;
    const redirect = vi.fn();
    const m = makeMenu({ logout: { tbBaseUrl: TB_URL, fetchImpl, redirect, storage: st, confirm: () => true } });
    const btn = $('.msh-footer-btn.logout', m.container) as HTMLButtonElement;
    btn.click();
    btn.click(); // a second click while in flight is ignored
    await flush();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenCalledWith('/login');
    expect(btn.disabled).toBe(false);
  });
});

describe('S6 — library version checker', () => {
  it('mounts the checker in the menu footer with the running library version and follows the theme', () => {
    (window as any).MyIOLibrary = { version: '9.9.9-test' };
    try {
      const m = makeMenu({ themeMode: 'dark' }, { showThemeToggle: true });
      expect(checker).toHaveBeenCalledTimes(1);
      const [container, opts] = checker.mock.calls[0] as any;
      expect(container.id).toBe('msh-version-container');
      expect(m.container.contains(container)).toBe(true);
      expect(opts).toMatchObject({ packageName: 'myio-js-library', currentVersion: '9.9.9-test', theme: 'dark' });
      const inst = checker.mock.results[0].value as any;
      $('.msh-theme-toggle', m.container)!.click();
      expect(inst.setTheme).toHaveBeenCalledWith('light');
      m.menu.destroy();
      menus.pop();
      expect(inst.destroy).toHaveBeenCalledTimes(1);
    } finally {
      delete (window as any).MyIOLibrary;
    }
  });

  it('showLibraryVersion: false → no checker', () => {
    makeMenu({}, { showLibraryVersion: false });
    expect(checker).not.toHaveBeenCalled();
  });
});

describe('S6 — theme toggle', () => {
  it('flips the mode, announces myio:theme-change, saves the choice', () => {
    const seen: any[] = [];
    const listener = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener('myio:theme-change', listener);
    try {
      const onThemeToggle = vi.fn();
      const m = makeMenu({ onThemeToggle, themeStorageKey: 'myio:theme' }, { showThemeToggle: true });
      const btn = $('.msh-theme-toggle', m.container)!;
      const root = m.menu.getElement();
      expect(btn.textContent).toBe('☀️');
      expect(readStoredMenuThemeMode()).toBeNull();

      btn.click();
      expect(seen).toEqual([{ mode: 'dark', theme: 'dark' }]);
      expect(root.getAttribute('data-theme')).toBe('dark');
      expect(m.menu.getThemeMode()).toBe('dark');
      expect(btn.textContent).toBe('🌙');
      expect(btn.title).toBe('Tema escuro ativo');
      expect(onThemeToggle).toHaveBeenCalledWith('dark');
      expect(readStoredMenuThemeMode()).toBe('dark');

      btn.click();
      expect(m.menu.getThemeMode()).toBe('light');
      expect(readStoredMenuThemeMode()).toBe('light');
    } finally {
      window.removeEventListener('myio:theme-change', listener);
    }
  });

  it('without themeStorageKey nothing is stored; an external theme event updates the icon', () => {
    const m = makeMenu({}, { showThemeToggle: true });
    $('.msh-theme-toggle', m.container)!.click();
    expect(readStoredMenuThemeMode()).toBeNull();
    window.dispatchEvent(new CustomEvent('myio:theme-change', { detail: { mode: 'light' } }));
    expect($('.msh-theme-toggle', m.container)!.textContent).toBe('☀️');
  });
});

describe('S6 — restrict_view hides tabs and entries (RFC-0233)', () => {
  const resolver = (rv: () => unknown) => (path: string[]) => isFeatureVisible(rv() as any, path);

  it('without a resolver nothing is hidden (existing callers)', () => {
    const m = makeMenu({}, { showReportsButton: true });
    expect(m.menu.getVisibleDomains()).toEqual([...tree.domains.map((d) => d.code), 'alarm']);
    expect(m.tabEl(SECOND.code).hidden).toBe(false);
  });

  it('keys: the tab domain code under `menu` (featureKey overrides), reports, settings', () => {
    const rv = { menu: { [SECOND.code]: false, alarms: false, reports: false, settings: false } };
    const m = makeMenu({ isFeatureVisible: resolver(() => rv) }, { showReportsButton: true });
    expect(m.tabEl(SECOND.code).hidden).toBe(true);
    expect(m.tabEl('alarm').hidden).toBe(true);
    expect(m.tabEl(FIRST.code).hidden).toBe(false);
    expect($('[data-entry="reports"]', m.container)!.hidden).toBe(true);
    expect($('.msh-footer-btn.settings', m.container)!.hidden).toBe(true);
    expect(m.menu.getVisibleDomains()).toEqual(
      tree.domains.map((d) => d.code).filter((c) => c !== SECOND.code)
    );
  });

  it('a hidden initial tab hands over to the first visible one, silently', () => {
    const m = makeMenu({ isFeatureVisible: resolver(() => ({ menu: { [FIRST.code]: false } })) });
    expect(m.menu.getCurrentDomain()).toBe(SECOND.code);
    expect(m.tabEl(SECOND.code).classList.contains('active')).toBe(true);
    expect(m.onTabChange).not.toHaveBeenCalled();
  });

  it('restrict_view arriving later hides the active tab and selects the next (same path as a click)', () => {
    let rv: unknown = null;
    const states: any[] = [];
    const listener = (e: Event) => states.push((e as CustomEvent).detail);
    window.addEventListener('myio:dashboard-state', listener);
    try {
      const m = makeMenu({ isFeatureVisible: resolver(() => rv) });
      expect(m.menu.getCurrentDomain()).toBe(FIRST.code);
      rv = { menu: { [FIRST.code]: false } };
      window.dispatchEvent(new CustomEvent('myio:feature-visibility-ready'));
      expect(m.tabEl(FIRST.code).hidden).toBe(true);
      expect(m.menu.getCurrentDomain()).toBe(SECOND.code);
      expect(m.onTabChange).toHaveBeenCalledWith(SECOND.code, `tab-${SECOND.code}`);
      expect(states.pop()).toMatchObject({ tab: SECOND.code });
    } finally {
      window.removeEventListener('myio:dashboard-state', listener);
    }
  });

  it('setTabVisible / setEntryVisible work without a resolver', () => {
    const m = makeMenu({}, { showReportsButton: true });
    m.menu.setTabVisible(`tab-${SECOND.code}`, false);
    m.menu.setEntryVisible('reports', false);
    expect(m.tabEl(SECOND.code).hidden).toBe(true);
    expect($('[data-entry="reports"]', m.container)!.hidden).toBe(true);
    m.menu.setTabVisible(`tab-${SECOND.code}`, true);
    expect(m.tabEl(SECOND.code).hidden).toBe(false);
  });
});

describe('S6 — hash deep links (ED-1400)', () => {
  const codes = [...tree.domains.map((d) => d.code), 'alarm'];
  const UUID = '123e4567-e89b-12d3-a456-426614174000';

  it('parse / build are driven by the supplied codes', () => {
    expect(parseMenuDeepLinkHash(`#${SECOND.code}`, codes)).toEqual({ domain: SECOND.code, action: null, tbId: null });
    expect(parseMenuDeepLinkHash(`#${SECOND.code.toUpperCase()}`, codes)?.domain).toBe(SECOND.code);
    expect(parseMenuDeepLinkHash(`#${SECOND.code}_content`, codes)?.domain).toBe(SECOND.code);
    expect(parseMenuDeepLinkHash('#alarm', codes)?.domain).toBe('alarm');
    expect(parseMenuDeepLinkHash('#gas', codes)).toBeNull();
    expect(parseMenuDeepLinkHash('#gas', ['gas'])?.domain).toBe('gas');
    expect(parseMenuDeepLinkHash('', codes)).toBeNull();
    expect(parseMenuDeepLinkHash('#%E0%A4%A', codes)).toBeNull();
    expect(parseMenuDeepLinkHash(`#${FIRST.code}&settings&${UUID.toUpperCase()}`, codes)).toEqual({
      domain: FIRST.code, action: 'settings', tbId: UUID,
    });
    expect(parseMenuDeepLinkHash(`#${FIRST.code}&settings&not-a-uuid`, codes)).toBeNull();
    expect(parseMenuDeepLinkHash(`#alarm&settings&${UUID}`, codes, { settingsDomains: [FIRST.code] })).toBeNull();
    expect(buildMenuDeepLinkHash({ domain: SECOND.code }, codes)).toBe(`#${SECOND.code}`);
    expect(buildMenuDeepLinkHash({ domain: FIRST.code, action: 'settings', tbId: UUID }, codes)).toBe(
      `#${FIRST.code}&settings&${UUID}`
    );
    expect(buildMenuDeepLinkHash({ domain: 'gas' }, codes)).toBe('');
  });

  it('set / clear replace only the hash, without a history entry', () => {
    const env = fakeEnv();
    expect(setMenuDeepLinkHash({ domain: SECOND.code }, codes, env)).toBe(true);
    expect(env.location.href).toBe(`https://tb.test/dashboards/abc#${SECOND.code}`);
    expect(setMenuDeepLinkHash({ domain: SECOND.code }, codes, env)).toBe(true);
    expect(env.history.replaceState).toHaveBeenCalledTimes(1); // already there
    expect(setMenuDeepLinkHash({ domain: 'gas' }, codes, env)).toBe(false);
    expect(clearMenuDeepLinkHash(env)).toBe(true);
    expect(env.location.href).toBe('https://tb.test/dashboards/abc');
  });

  it('disabled by default: the hash is neither read nor written', () => {
    const before = window.location.href;
    const m = makeMenu();
    m.tabEl(SECOND.code).click();
    expect(window.location.href).toBe(before);
    expect(m.menu.getDeepLink()).toBeNull();
  });

  it('the hash selects the initial tab; a click writes the new trail', () => {
    const env = fakeEnv(`#${SECOND.code}`);
    const m = makeMenu({ deepLink: env });
    expect(m.menu.getCurrentDomain()).toBe(SECOND.code);
    expect(m.tabEl(SECOND.code).classList.contains('active')).toBe(true);
    expect(m.menu.getDeepLink()).toEqual({ domain: SECOND.code, action: null, tbId: null });
    expect(env.history.replaceState).not.toHaveBeenCalled();

    m.tabEl('alarm').click();
    expect(m.onTabChange).toHaveBeenCalledWith('alarm', 'tab-alarm');
    expect(env.location.hash).toBe('#alarm');
    m.tabEl(FIRST.code).click();
    expect(env.location.hash).toBe(`#${FIRST.code}`);
  });

  it('an unknown hash is removed and the default tab stays', () => {
    const env = fakeEnv('#gas');
    const m = makeMenu({ deepLink: env });
    expect(m.menu.getCurrentDomain()).toBe(FIRST.code);
    expect(env.location.href).toBe('https://tb.test/dashboards/abc');
    expect(m.menu.getDeepLink()).toBeNull();
  });

  it('a hash for a tab hidden by restrict_view is denied: hash cleared, default tab, notice', () => {
    const env = fakeEnv(`#${SECOND.code}`);
    const onDenied = vi.fn();
    const m = makeMenu({
      deepLink: { ...env, onDenied },
      isFeatureVisible: (path) => isFeatureVisible({ menu: { [SECOND.code]: false } } as any, path),
    });
    expect(m.menu.getCurrentDomain()).toBe(FIRST.code);
    expect(env.location.href).toBe('https://tb.test/dashboards/abc');
    expect(onDenied).toHaveBeenCalledWith({ domain: SECOND.code, label: SECOND.label });
    expect(m.menu.getDeepLink()).toBeNull();
  });

  it('restrict_view arriving after the deep link was applied denies it too', () => {
    let rv: unknown = null;
    const env = fakeEnv(`#${SECOND.code}`);
    const onDenied = vi.fn();
    const m = makeMenu({ deepLink: { ...env, onDenied }, isFeatureVisible: (path) => isFeatureVisible(rv as any, path) });
    expect(m.menu.getCurrentDomain()).toBe(SECOND.code);
    rv = { menu: { [SECOND.code]: false } };
    m.menu.applyFeatureVisibility();
    expect(m.menu.getCurrentDomain()).toBe(FIRST.code);
    expect(m.onTabChange).toHaveBeenCalledWith(FIRST.code, `tab-${FIRST.code}`);
    expect(onDenied).toHaveBeenCalledTimes(1);
    expect(env.location.href).toBe('https://tb.test/dashboards/abc');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S6 — v-5.4.0 controller wiring', () => {
  let h: Harness;
  beforeEach(() => {
    document.body.innerHTML = '';
  });
  afterEach(() => {
    h?.dispose();
    window.history.replaceState(null, '', window.location.href.split('#')[0]);
  });

  it('source: no menu logic, no fixed report list', () => {
    expect(CONTROLLER_SRC).not.toMatch(/api\/auth\/logout/);
    expect(CONTROLLER_SRC).not.toMatch(/replaceState|location\.hash/);
    expect(CONTROLLER_SRC).not.toMatch(/_lojas|_entrada|area_comum|climatizavel|demand_telemetry/);
    expect(CONTROLLER_SRC).not.toMatch(/function toggleTheme/);
    expect(CONTROLLER_SRC).toMatch(/openTreeReportsHub/);
  });

  it('hands the menu its callbacks and data; the reports entry needs the lib function', async () => {
    h = loadController();
    await h.self.onInit();
    await h.flush(20);
    const p = h.instances.menu.params;
    expect(p.configTemplate.showReportsButton).toBe(false); // harness lib has no openTreeReportsHub
    expect(p.configTemplate.showThemeToggle).toBe(true);
    expect(p.deepLink).toBe(true);
    expect(p.themeStorageKey).toBe('myio:theme');
    expect(p.logout.tbBaseUrl).toBe(TB_URL);
    expect(p.logout.getJwt()).toBe('test-jwt');
    expect(typeof p.isFeatureVisible).toBe('function');
    expect(p.isFeatureVisible(['menu', 'anything'])).toBe(true);
    // tabs: tree codes, no featureKey (the component derives it from the code); alarm → 'alarms'
    const tabs = p.configTemplate.tabs;
    expect(tabs.filter((t: any) => t.domain !== 'alarm').map((t: any) => t.domain)).toEqual(tree.domains.map((d) => d.code));
    expect(tabs.filter((t: any) => t.domain !== 'alarm').every((t: any) => t.featureKey === undefined)).toBe(true);
    expect(tabs.find((t: any) => t.domain === 'alarm').featureKey).toBe('alarms');
  });

  it('restrict_view reaches the menu resolver', async () => {
    h = loadController({ userScope: { restrict_view: { menu: { [SECOND.code]: false, reports: false } } } });
    await h.self.onInit();
    await h.flush(20);
    const fv = h.instances.menu.params.isFeatureVisible;
    expect(fv(['menu', SECOND.code])).toBe(false);
    expect(fv(['menu', 'reports'])).toBe(false);
    expect(fv(['menu', FIRST.code])).toBe(true);
  });

  it('reports: the controller passes tree + classified devices; a card opens only its column', async () => {
    const openAllReport = vi.fn();
    const spy = vi.fn((params: any) => openTreeReportsHub({ ...params, openAllReport }));
    h = loadController({
      devices: DEVICES as any,
      settings: { reportItemsDefault: true },
      lib: { openTreeReportsHub: spy },
    });
    await h.self.onInit();
    await h.flush(20);
    const p = h.instances.menu.params;
    expect(p.configTemplate.showReportsButton).toBe(true);
    p.onReportsClick();
    expect(spy).toHaveBeenCalledTimes(1);
    const arg = spy.mock.calls[0][0];
    expect(arg.tree.domains.map((d: any) => d.code)).toEqual(tree.domains.map((d) => d.code));
    expect(arg.classified).toBe((window as any).STATE.classified);
    expect(arg.itemsDefault).toBe(true);
    expect(arg.catalog).toBeUndefined(); // no list built in the controller

    card('energy', 'energy-stores')!.click();
    await h.flush(5);
    expect(openAllReport).toHaveBeenCalledTimes(1);
    const rp = openAllReport.mock.calls[0][0];
    expect(rp.itemsList.map((i: any) => i.id)).toEqual(['ing-1', 'ing-5']);
    expect(rp).toMatchObject({ domain: 'energy', group: 'energy-stores', customerId: 'ing-customer-1' });
    expect(rp.api).toMatchObject({ dataApiBaseUrl: 'https://data.test/api/v1', ingestionToken: 'ingestion-token' });
  });

  it('reports default to locked (reportItemsDefault off) and honour enabledReportItems', async () => {
    const openAllReport = vi.fn();
    h = loadController({
      settings: { enabledReportItems: '{"energy_energy-stores":true}' },
      lib: { openTreeReportsHub: (params: any) => openTreeReportsHub({ ...params, openAllReport }) },
    });
    await h.self.onInit();
    await h.flush(20);
    h.instances.menu.params.onReportsClick();
    expect(card('energy', 'energy-stores')!.dataset.state).toBe('enabled');
    expect(card('energy', 'energy-commonarea')!.dataset.state).toBe('locked');
  });

  it('with the real menu: #<domain> picks the first content state; toggle switches the page theme', async () => {
    window.history.replaceState(null, '', `#${SECOND.code}`);
    h = loadController({ lib: { createMenuShoppingComponent } });
    await h.self.onInit();
    await h.flush(260);
    const state = (code: string) => document.querySelector(`[data-content-state="${code}_content"]`) as HTMLElement;
    expect(state(SECOND.code).style.display).toBe('grid');
    expect(state(FIRST.code).style.display).toBe('none');
    expect((window as any).MyIOUtils.getDeepLink()).toEqual({ domain: SECOND.code, action: null, tbId: null });

    // click another tab → content switches and the trail follows
    ($(`.msh-tab[data-domain="${FIRST.code}"]`) as HTMLElement).click();
    expect(state(FIRST.code).style.display).toBe('grid');
    expect(window.location.hash).toBe(`#${FIRST.code}`);

    ($('.msh-theme-toggle') as HTMLElement).click();
    expect(document.getElementById('myio-root')!.getAttribute('data-theme')).toBe('dark');
    expect((window as any).MyIOUtils.currentTheme).toBe('dark');
    expect(h.events.filter((e) => e.type === 'myio:theme-change').pop()?.detail).toMatchObject({ mode: 'dark' });
    expect(localStorage.getItem('myio:theme')).toBe('dark');
  });

  it('with the real menu: restrict_view hides a tree tab and the first visible tab is shown', async () => {
    h = loadController({
      lib: { createMenuShoppingComponent },
      userScope: { restrict_view: { menu: { [FIRST.code]: false } } },
    });
    await h.self.onInit();
    await h.flush(260);
    expect(($(`.msh-tab[data-domain="${FIRST.code}"]`) as HTMLElement).hidden).toBe(true);
    const state = (code: string) => document.querySelector(`[data-content-state="${code}_content"]`) as HTMLElement;
    expect(state(SECOND.code).style.display).toBe('grid');
  });

  it('the theme saved by the toggle wins over the default on the next load', async () => {
    localStorage.setItem('myio:theme', 'dark');
    h = loadController();
    await h.self.onInit();
    await h.flush(20);
    expect(h.instances.menu.params.themeMode).toBe('dark');
    expect((window as any).MyIOUtils.currentTheme).toBe('dark');
  });
});
