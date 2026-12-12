/**
 * v-5.4.0 widget migration — slice S0 (wiring defects).
 * Plan: docs/plans/v540-widget-migration-plan.md
 *
 *  - footer: `selectionDomains` makes the "clear on tab change" rule data-driven;
 *  - menu-shopping: `myio:dashboard-state` carries the DOMAIN in `detail.tab`;
 *  - v-5.4.0 controller: passes the params the footer actually reads.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFooterComponent } from '../../../src/components/footer';
import { createMenuShoppingComponent } from '../../../src/components/menu-shopping';

const CONTROLLER_SRC = readFileSync(
  resolve(process.cwd(), 'src/thingsboard/main-dashboard-shopping/v-5.4.0/controller.js'),
  'utf8'
);

function fakeStore() {
  const entities = new Map<string, any>();
  const handlers = new Map<string, Set<(...a: unknown[]) => void>>();
  const emit = (ev: string) => handlers.get(ev)?.forEach((h) => h());
  return {
    on: (ev: string, h: (...a: unknown[]) => void) => {
      if (!handlers.has(ev)) handlers.set(ev, new Set());
      handlers.get(ev)!.add(h);
    },
    off: (ev: string, h: (...a: unknown[]) => void) => handlers.get(ev)?.delete(h),
    add: (e: any) => {
      entities.set(e.id, e);
      emit('selection:change');
      return true;
    },
    remove: (id: string) => {
      entities.delete(id);
      emit('selection:change');
    },
    clear: vi.fn(() => {
      entities.clear();
      emit('selection:change');
    }),
    getSelectedEntities: () => [...entities.values()],
    getSelectionCount: () => entities.size,
  };
}

const ENTITY = { id: 'dev-1', name: 'Loja 1', icon: 'energy', group: 'g', lastValue: 10, unit: 'kWh' };

function dashboardState(detail: Record<string, unknown>) {
  window.dispatchEvent(new CustomEvent('myio:dashboard-state', { detail }));
}

describe('S0 — footer selectionDomains', () => {
  let footer: ReturnType<typeof createFooterComponent> | null = null;
  let host: HTMLElement | null = null;

  function mount(extra: Record<string, unknown> = {}) {
    host = document.createElement('div');
    document.body.appendChild(host);
    const store = fakeStore();
    footer = createFooterComponent({ container: host, selectionStore: store as any, ...extra });
    store.add(ENTITY);
    store.clear.mockClear();
    return store;
  }

  afterEach(() => {
    footer?.destroy();
    host?.remove();
    footer = null;
    host = null;
  });

  it('default list: an unknown domain code does not clear the selection', () => {
    const store = mount();
    dashboardState({ tab: 'gas' });
    expect(store.clear).not.toHaveBeenCalled();
    expect(store.getSelectionCount()).toBe(1);
  });

  it('default list: a built-in domain still clears (unchanged behaviour for other dashboards)', () => {
    const store = mount();
    dashboardState({ tab: 'water' });
    expect(store.clear).toHaveBeenCalledTimes(1);
  });

  it('caller-provided codes (GCDR tree) clear on an arbitrary domain', () => {
    const store = mount({ selectionDomains: ['gas', 'steam'] });
    dashboardState({ tab: 'gas' });
    expect(store.clear).toHaveBeenCalledTimes(1);
  });

  it('caller-provided codes replace the default list', () => {
    const store = mount({ selectionDomains: ['gas'] });
    dashboardState({ tab: 'energy' });
    expect(store.clear).not.toHaveBeenCalled();
  });
});

describe('S0 — menu-shopping dashboard-state contract', () => {
  it('detail.tab is the domain code and detail.tabId the element id', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const seen: any[] = [];
    const listener = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener('myio:dashboard-state', listener);

    const menu = createMenuShoppingComponent({
      container: host,
      configTemplate: {
        initialDomain: 'gas' as any,
        tabs: [
          { id: 'tab-gas', domain: 'gas' as any, label: 'Gás', icon: '•', enabled: true },
          { id: 'tab-steam', domain: 'steam' as any, label: 'Vapor', icon: '•', enabled: true },
        ],
      },
    } as any);

    seen.length = 0;
    menu.setActiveDomain('steam' as any);

    window.removeEventListener('myio:dashboard-state', listener);
    menu.destroy();
    host.remove();

    expect(seen.length).toBeGreaterThan(0);
    const last = seen[seen.length - 1];
    expect(last.domain).toBe('steam');
    expect(last.tab).toBe('steam');
    expect(last.tabId).toBe('tab-steam');
  });
});

describe('S0 — v-5.4.0 controller passes real footer params', () => {
  const start = CONTROLLER_SRC.indexOf('lib.createFooterComponent({');
  const block = CONTROLLER_SRC.slice(start, CONTROLLER_SRC.indexOf('});', start));

  it('uses `theme` (FooterComponentParams), not the ignored `themeMode`', () => {
    expect(start).toBeGreaterThan(-1);
    expect(block).toMatch(/\btheme: _currentThemeMode/);
    expect(block).not.toMatch(/\bthemeMode:/);
  });

  it('feeds selectionDomains from the classification tree', () => {
    expect(block).toMatch(/selectionDomains: \(_classificationTree\?\.domains \|\| \[\]\)\.map/);
  });
});
