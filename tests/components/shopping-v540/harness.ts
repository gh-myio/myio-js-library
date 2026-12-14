/**
 * Test harness for the Shopping v-5.4.0 single controller.
 * Plan: docs/plans/v540-widget-migration-plan.md
 *
 * The controller is a ThingsBoard widget script (classic script, uses `self`), so — same
 * technique as tests/components/goals-tariffs-hub/v520MoneyMode.test.ts — the source is read
 * from disk and evaluated with `new Function`, here as a whole. Collaborators:
 *  - `window.MyIOLibrary`: REAL data/logic functions from `src/`, FAKE UI component factories
 *    (the components have their own tests; here we assert the controller's wiring);
 *  - `fetch`: routed by URL to fixtures (TB SERVER_SCOPE, GCDR tree/devices, alarms, Data Apps).
 *
 * No network, no ThingsBoard. Credentials in the fixtures are obvious placeholders.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';
import { parseClassificationEntities } from '../../../src/utils/devices/classificationTree';
import { exportMapDomain } from '../../../src/utils/exportMapDomain';
import { buildByStatusFromDevices } from '../../../src/utils/thingsboard/deviceClassification';
import * as AlarmOrch from '../../../src/services/alarm/AlarmServiceOrchestrator';
import * as ShoppingEngine from '../../../src/components/shopping-dashboard';
import { bootstrapMyIOAuthContext } from '../../../src/components/gcdr-auth';
import { attachHeaderShoppingNotifTooltips } from '../../../src/components/header-shopping/notifTooltips';
import { createShoppingAlarmsView } from '../../../src/components/shopping-alarms';
import { isFeatureVisible, fetchUserFeatureVisibility } from '../../../src/utils/featureVisibility';
import { MENU_THEME_STORAGE_KEY, readStoredMenuThemeMode } from '../../../src/components/menu-shopping/theme';
import { resolveTicketsGate } from '../../../src/components/header-shopping/ticketsGate';
import { resolveInfoBreakdown } from '../../../src/components/telemetry-info-shopping/breakdown';

export const CONTROLLER_PATH = 'src/thingsboard/main-dashboard-shopping/v-5.4.0/controller.js';
export const CONTROLLER_SRC = readFileSync(resolve(process.cwd(), CONTROLLER_PATH), 'utf8');
export const TREE_FIXTURE = JSON.parse(
  readFileSync(
    resolve(process.cwd(), 'src/thingsboard/main-dashboard-shopping/v-5.4.0/responseEntity.json'),
    'utf8'
  )
);

export const TB_URL = 'https://tb.test';
export const GCDR_URL = 'https://gcdr.test/api/v1';
export const ALARMS_URL = 'https://alarms.test/api/v1';
export const DATA_URL = 'https://data.test';
export const CUSTOMER_TB_ID = 'tb-customer-1';
export const GCDR_CUSTOMER_ID = 'gcdr-customer-1';

export interface GcdrDeviceFixture {
  id: string;
  name: string;
  label?: string;
  deviceProfile: string;
  identifier?: string;
  slaveId?: number;
  centralId?: string;
  ingestionId?: string;
  connectivityStatus?: string;
  /** GCDR registry status (ACTIVE / INACTIVE / DELETED). */
  status?: string;
  metadata?: { tbId?: string };
}

export const DEFAULT_DEVICES: GcdrDeviceFixture[] = [
  { id: 'g-1', name: 'Loja 101', label: 'Loja 101', deviceProfile: '3F_MEDIDOR', identifier: 'L101', slaveId: 1, centralId: 'c-1', ingestionId: 'ing-1', connectivityStatus: 'online', metadata: { tbId: 'tb-1' } },
  { id: 'g-2', name: 'Chiller 1', label: 'Chiller 1', deviceProfile: 'CHILLER', identifier: 'CAG-1', slaveId: 2, centralId: 'c-1', ingestionId: 'ing-2', connectivityStatus: 'offline', metadata: { tbId: 'tb-2' } },
  { id: 'g-3', name: 'Hidrômetro Loja 7', label: 'Hidrômetro Loja 7', deviceProfile: 'HIDROMETRO', identifier: 'H7', slaveId: 3, centralId: 'c-2', ingestionId: 'ing-3', connectivityStatus: 'online', metadata: { tbId: 'tb-3' } },
  { id: 'g-9', name: 'Fora da árvore', deviceProfile: 'PERFIL_DESCONHECIDO', ingestionId: 'ing-9' },
];

export interface HarnessOptions {
  settings?: Record<string, unknown>;
  devices?: GcdrDeviceFixture[];
  alarms?: Array<Record<string, unknown>>;
  /** Customer SERVER_SCOPE attributes (key → value). */
  serverScope?: Record<string, unknown>;
  /** Logged-in USER SERVER_SCOPE attributes (key → value), e.g. `restrict_view`. */
  userScope?: Record<string, unknown>;
  /** Extra / overriding MyIOLibrary members. */
  lib?: Record<string, unknown>;
  /** TB `/api/auth/user` payload. */
  tbUser?: Record<string, unknown>;
  /** Data Apps totals rows per domain code. */
  totals?: Record<string, Array<Record<string, unknown>>>;
  currentUser?: Record<string, unknown>;
}

export interface Harness {
  self: any;
  lib: Record<string, any>;
  fetchMock: ReturnType<typeof vi.fn>;
  /** Mutable: tests change it to simulate a later alarms refresh. */
  alarms: Array<Record<string, unknown>>;
  events: Array<{ type: string; detail: any }>;
  toast: { error: any; warning: any; success: any; info: any };
  instances: {
    header: any;
    menu: any;
    footer: any;
    /** Fake alarms panel (created only when the alarm view mounts). */
    alarmPanel: any;
    /** Fake AlarmService handed to the alarm view. */
    alarmService: any;
    grids: Map<string, any>;
    infos: Map<string, any>;
    created: Record<string, any[]>;
  };
  flush: (ms?: number) => Promise<void>;
  dispose: () => void;
}

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) };
}

const TRACKED_EVENTS = [
  'myio:alarms-updated',
  'myio:data-ready',
  'myio:orchestrated-devices-updated',
  'myio:dashboard-state',
  'myio:alarm-content-activated',
  'myio:global-alarm-filter',
  'myio:theme-change',
];

/** Totals-style rows (`total_value`) → body of the customer `/summary` route (single page). */
export function summaryBody(rows: Array<Record<string, unknown>>): Record<string, unknown> {
  const devices = rows.map((r) => ({
    id: r.id ?? null,
    name: r.name ?? '',
    slaveId: r.slaveId ?? null,
    gatewayId: r.gatewayId ?? null,
    total: r.total_value ?? r.total ?? null,
  }));
  return { devices, pagination: { total: devices.length }, period: {}, summary: null };
}

export function loadController(options: HarnessOptions = {}): Harness {
  const alarms = options.alarms ? [...options.alarms] : [];
  const devices = options.devices ?? DEFAULT_DEVICES;
  const serverScope: Record<string, unknown> = {
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    customerId: 'ing-customer-1',
    gcdrCustomerId: GCDR_CUSTOMER_ID,
    gcdrTenantId: 'gcdr-tenant-1',
    gcdrApiKey: 'test-gcdr-key',
    ...(options.serverScope || {}),
  };

  // ── fetch router ──────────────────────────────────────────────────────────
  const fetchMock = vi.fn(async (input: unknown, _init?: unknown) => {
    const url = String(input);
    if (url.includes('/telemetry/USER/')) {
      return json(Object.entries(options.userScope || {}).map(([key, value]) => ({ key, value })));
    }
    if (url.includes('/values/attributes/SERVER_SCOPE')) {
      return json(Object.entries(serverScope).map(([key, value]) => ({ key, value })));
    }
    if (url.startsWith(`${GCDR_URL}/entities/resolve`)) {
      return json({ success: true, data: { source: 'customer', version: 1, roots: TREE_FIXTURE.data.items } });
    }
    if (url.startsWith(`${GCDR_URL}/devices`)) {
      return json({ success: true, data: { items: devices, pagination: { hasMore: false } } });
    }
    if (url.startsWith(`${ALARMS_URL}/alarms`)) {
      return json({ data: harness.alarms });
    }
    if (url.includes('/api/auth/user')) {
      return json(options.tbUser ?? { id: { id: 'tb-user-1' }, email: 'ops@cliente.com', authority: 'CUSTOMER_USER', firstName: 'Ops' });
    }
    if (url.includes('/telemetry/customers/') && url.includes('/summary')) {
      const code = new URL(url).searchParams.get('readingType') || '';
      return json(summaryBody(options.totals?.[code] ?? []));
    }
    return json({}, 404);
  });

  // ── MyIOLibrary: real logic, fake UI ──────────────────────────────────────
  const toast = { error: vi.fn(), warning: vi.fn(), success: vi.fn(), info: vi.fn() };
  const created: Record<string, any[]> = {};
  const track = (name: string, inst: any, params: any) => {
    (created[name] ||= []).push({ params, inst });
    return inst;
  };
  const instances: Harness['instances'] = {
    header: null,
    menu: null,
    footer: null,
    alarmPanel: null,
    alarmService: {
      configure: vi.fn(),
      clearCache: vi.fn(),
      getAlarms: vi.fn(async () => ({ data: [], summary: null })),
      getAlarmTrend: vi.fn(async () => []),
      batchAcknowledge: vi.fn(async () => ({ successCount: 1, failureCount: 0 })),
      batchSilence: vi.fn(async () => ({ successCount: 1, failureCount: 0 })),
      batchEscalate: vi.fn(async () => ({ successCount: 1, failureCount: 0 })),
      batchClose: vi.fn(async () => ({ successCount: 1, failureCount: 0 })),
    },
    grids: new Map(),
    infos: new Map(),
    created,
  };

  const lib: Record<string, any> = {
    version: '0.0.0-test',
    MyIOToast: toast,
    parseClassificationEntities,
    exportMapDomain,
    buildByStatusFromDevices,
    ...AlarmOrch,
    ...ShoppingEngine,
    bootstrapMyIOAuthContext,
    attachHeaderShoppingNotifTooltips,
    createShoppingAlarmsView,
    isFeatureVisible,
    fetchUserFeatureVisibility,
    MENU_THEME_STORAGE_KEY,
    readStoredMenuThemeMode,
    resolveTicketsGate,
    resolveInfoBreakdown,
    AlarmService: instances.alarmService,
    createAlarmsNotificationsPanelComponent: vi.fn((params: any) => {
      const element = document.createElement('div');
      params.container.appendChild(element);
      instances.alarmPanel = {
        params,
        element,
        alarms: [] as any[],
        updateAlarms: vi.fn((a: any[]) => (instances.alarmPanel.alarms = a)),
        updateStats: vi.fn(),
        updateTrendData: vi.fn(),
        getAlarms: vi.fn(() => instances.alarmPanel.alarms),
        setLoading: vi.fn(),
        setThemeMode: vi.fn(),
        destroy: vi.fn(() => element.remove()),
      };
      return track('alarmPanel', instances.alarmPanel, params);
    }),
    buildMyioIngestionAuth: vi.fn(() => ({ getToken: async () => 'ingestion-token' })),
    createMenuShoppingComponent: vi.fn((params: any) => {
      instances.menu = {
        params,
        updateUserInfo: vi.fn(),
        setShoppingName: vi.fn(),
        setActiveDomain: vi.fn(),
        destroy: vi.fn(),
      };
      return track('menu', instances.menu, params);
    }),
    createHeaderShoppingComponent: vi.fn((params: any) => {
      const element = document.createElement('div');
      element.innerHTML =
        '<button id="tbx-btn-alarm-notif"></button><button id="tbx-btn-ticket-notif"></button><button id="tbx-btn-annotation-notif"></button>';
      params.container.appendChild(element);
      instances.header = {
        params,
        element,
        setAlarmBadge: vi.fn(),
        setTicketBadge: vi.fn(),
        setAnnotationBadge: vi.fn(),
        setAlarmFilterActive: vi.fn(),
        setAnnotationFilterActive: vi.fn(),
        setNotifButtonVisible: vi.fn(),
        setDeviceStatusOptions: vi.fn(),
        setTaxonomyIssues: vi.fn(),
        destroy: vi.fn(),
      };
      return track('header', instances.header, params);
    }),
    createFooterComponent: vi.fn((params: any) => {
      instances.footer = { params, destroy: vi.fn() };
      return track('footer', instances.footer, params);
    }),
    createTelemetryGridShoppingComponent: vi.fn((params: any) => {
      const inst = { params, devices: [] as any[], updateDevices: vi.fn((d: any[]) => (inst.devices = d)), destroy: vi.fn() };
      instances.grids.set(`${params.domain}::${params.context}`, inst);
      return track('grid', inst, params);
    }),
    createTelemetryInfoShoppingComponent: vi.fn((params: any) => {
      const inst = { params, setColumnsData: vi.fn(), setAlarmFilterMode: vi.fn(), destroy: vi.fn() };
      instances.infos.set(params.domain, inst);
      return track('info', inst, params);
    }),
    ...(options.lib || {}),
  };

  // ── DOM (template.html containers) ────────────────────────────────────────
  const host = document.createElement('div');
  host.innerHTML = readFileSync(
    resolve(process.cwd(), 'src/thingsboard/main-dashboard-shopping/v-5.4.0/template.html'),
    'utf8'
  );
  document.body.appendChild(host);

  // ── globals ───────────────────────────────────────────────────────────────
  const w = window as any;
  w.MyIOLibrary = lib;
  delete w.MyIOUtils;
  delete w.MyIOOrchestrator;
  delete w.AlarmServiceOrchestrator;
  delete w.AnnotationServiceOrchestrator;
  delete w.TicketServiceOrchestrator;
  delete w.MyIOAuthContext;
  delete w.STATE;
  localStorage.setItem('jwt_token', 'test-jwt');

  // Track module-level window listeners so dispose() removes them.
  const listeners: Array<[string, EventListenerOrEventListenerObject]> = [];
  const realAdd = window.addEventListener.bind(window);
  const addSpy = vi
    .spyOn(window, 'addEventListener')
    .mockImplementation((type: string, handler: any, opts?: any) => {
      listeners.push([type, handler]);
      realAdd(type, handler, opts);
    });

  const events: Harness['events'] = [];
  const recorders = TRACKED_EVENTS.map((type) => {
    const h = (e: Event) => events.push({ type, detail: (e as CustomEvent).detail });
    realAdd(type, h);
    return [type, h] as const;
  });

  const self: any = {
    ctx: {
      settings: {
        customerTB_ID: CUSTOMER_TB_ID,
        thingsboardUrl: TB_URL,
        dataApiHost: DATA_URL,
        gcdrApiBaseUrl: GCDR_URL,
        alarmsApiBaseUrl: ALARMS_URL,
        alarmsApiKey: 'test-alarms-key',
        defaultThemeMode: 'light',
        ...(options.settings || {}),
      },
      currentUser: options.currentUser ?? { email: 'ops@cliente.com', firstName: 'Ops', authority: 'CUSTOMER_USER' },
      datasources: [],
      data: [],
      http: { getServerCredentials: () => ({ token: 'test-jwt' }) },
      scope: {},
    },
  };

  const run = new Function(
    'self',
    'window',
    'document',
    'localStorage',
    'fetch',
    `${CONTROLLER_SRC}\n//# sourceURL=v-5.4.0/controller.js`
  );
  const realFetch = (globalThis as any).fetch;
  (globalThis as any).fetch = fetchMock;
  run.call(self, self, window, document, localStorage, fetchMock);

  const harness: Harness = {
    self,
    lib,
    fetchMock,
    alarms,
    events,
    toast,
    instances,
    flush: async (ms = 0) => {
      await new Promise((r) => setTimeout(r, ms));
      await Promise.resolve();
    },
    dispose: () => {
      try {
        self.onDestroy?.();
      } catch {
        /* the controller under test may be mid-refactor; cleanup must still run */
      }
      for (const [type, h] of listeners) window.removeEventListener(type, h);
      for (const [type, h] of recorders) window.removeEventListener(type, h);
      addSpy.mockRestore();
      host.remove();
      document.getElementById('myio-header-hover-tip')?.remove();
      (globalThis as any).fetch = realFetch;
      delete w.MyIOLibrary;
      delete w.MyIOUtils;
      delete w.MyIOOrchestrator;
      delete w.AlarmServiceOrchestrator;
      delete w.AnnotationServiceOrchestrator;
      delete w.TicketServiceOrchestrator;
      delete w.MyIOAuthContext;
      delete w.STATE;
      localStorage.clear();
    },
  };
  return harness;
}
