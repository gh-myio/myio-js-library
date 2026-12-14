/**
 * S11 — SuperAdmin settings modals out of the v-5.4.0 controller.
 * Plan: docs/plans/v540-widget-migration-plan.md (§3 G15, §5 S11)
 *
 * The three modals (integration setup, default dashboard, client config) live in
 * src/components/settings-hub with the ThingsBoard context injected. Everything here runs
 * against a fake fetch; every credential-looking value is an obvious placeholder.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLIENT_CONFIG_READ_KEYS,
  createSettingsHubDomainHandlers,
  openClientConfigModal,
  openDefaultDashboardModal,
  openIntegrationSetupModal,
  openSettingsHubModal,
  type SettingsModalContext,
} from '../../../src/components/settings-hub';
import { CONTROLLER_SRC, CUSTOMER_TB_ID, TB_URL, loadController, type Harness } from './harness';

const TB = 'https://tb.test';
const CUSTOMER = 'cust-tb-1';
const JWT = 'placeholder-jwt';
const SECRETS = {
  clientSecret: 'placeholder-client-secret',
  apiKey: 'placeholder-gcdr-api-key',
  mqttPassword: 'placeholder-mqtt-password',
  masterPassword: 'placeholder-master-password',
};

type FetchCall = { url: string; method: string; headers: Record<string, string>; body: any };

function res(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

/** Fake fetch: `routes` are tried in order; the first whose predicate matches answers. */
function makeFetch(routes: Array<[(c: FetchCall) => boolean, (c: FetchCall) => unknown]>) {
  const calls: FetchCall[] = [];
  const fetchImpl = vi.fn(async (input: unknown, init?: any) => {
    const call: FetchCall = {
      url: String(input),
      method: String(init?.method || 'GET').toUpperCase(),
      headers: (init?.headers || {}) as Record<string, string>,
      body: init?.body ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    for (const [match, answer] of routes) {
      if (match(call)) {
        const out = answer(call);
        if (out instanceof Error) throw out;
        return out;
      }
    }
    return res({}, 404);
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls, posts: () => calls.filter((c) => c.method === 'POST') };
}

function makeCtx(fetchImpl: typeof fetch, extra: Partial<SettingsModalContext> = {}) {
  const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const toast = { error: vi.fn() };
  const ctx: SettingsModalContext = {
    tbBaseUrl: TB,
    customerTbId: CUSTOMER,
    getJwt: () => JWT,
    fetchImpl,
    customerName: 'Shopping Teste',
    currentUser: { id: 'user-1', email: 'admin@myio.com.br', firstName: 'Ada', lastName: 'Admin' },
    isSuperAdmin: true,
    libVersion: '9.9.9-test',
    toast,
    logger,
    ...extra,
  };
  return { ctx, logger, toast };
}

const isGet = (c: FetchCall) => c.method === 'GET';
const isPost = (c: FetchCall) => c.method === 'POST';
const click = (el: Element | null) => (el as HTMLElement).click();
const type = (el: HTMLInputElement, value: string) => {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
};
const pressEsc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

/** Everything a logger / console spy received, as one string. */
function dump(...spies: Array<{ mock: { calls: unknown[][] } }>): string {
  return spies
    .flatMap((s) => s.mock.calls)
    .map((args) =>
      args
        .map((a) => {
          try {
            return typeof a === 'string' ? a : JSON.stringify(a);
          } catch {
            return String(a);
          }
        })
        .join(' ')
    )
    .join('\n');
}

let consoleSpies: Array<ReturnType<typeof vi.spyOn>> = [];

beforeEach(() => {
  vi.useFakeTimers();
  consoleSpies = [
    vi.spyOn(console, 'log').mockImplementation(() => undefined),
    vi.spyOn(console, 'warn').mockImplementation(() => undefined),
    vi.spyOn(console, 'error').mockImplementation(() => undefined),
  ];
});

afterEach(() => {
  consoleSpies.forEach((s) => s.mockRestore());
  vi.useRealTimers();
  document.body.innerHTML = '';
  document.head.querySelectorAll('style').forEach((s) => s.remove());
});

function expectNoSecretLogged(logger: { log: any; warn: any; error: any }) {
  const text = dump(logger.log, logger.warn, logger.error, ...(consoleSpies as any[]));
  Object.values(SECRETS).forEach((secret) => expect(text).not.toContain(secret));
  expect(text).not.toContain(JWT);
}

// ============================================================================
// Guards
// ============================================================================
describe('S11 — context guards', () => {
  it('opens nothing and toasts when there is no JWT', () => {
    const { fetchImpl, calls } = makeFetch([]);
    const { ctx, toast } = makeCtx(fetchImpl, { getJwt: () => null });
    expect(openIntegrationSetupModal(ctx)).toBeNull();
    expect(openDefaultDashboardModal(ctx)).toBeNull();
    expect(openClientConfigModal(ctx)).toBeNull();
    expect(toast.error).toHaveBeenCalledTimes(3);
    expect(toast.error.mock.calls[0][0]).toMatch(/Token não encontrado/);
    expect(calls).toHaveLength(0);
    for (const id of ['myio-isetup', 'myio-default-dashboard', 'myio-client-config-modal']) {
      expect(document.getElementById(id)).toBeNull();
    }
  });

  it('opens nothing and toasts when there is no customer id', () => {
    const { fetchImpl, calls } = makeFetch([]);
    const { ctx, toast } = makeCtx(fetchImpl, { customerTbId: '' });
    expect(openClientConfigModal(ctx)).toBeNull();
    expect(toast.error.mock.calls[0][0]).toMatch(/ID do cliente não encontrado/);
    expect(calls).toHaveLength(0);
  });
});

// ============================================================================
// Integration setup
// ============================================================================
const INTEGRATION_ATTR = {
  schema_version: '1.0.0',
  ingestion: { ingestionId: 'ing-id-1', client_id: 'client-1', client_secret: SECRETS.clientSecret },
  gcdr: { gcdrCustomerId: 'gcdr-cust-1', gcdrApiKey: SECRETS.apiKey, gcdrTenantId: 'gcdr-tenant-1', gcdrSyncedAt: '2026-01-02T03:04:05.000Z' },
  gateways: {
    tb: [{ uuid: 'gw-tb-1', name: 'Central <b>A</b>', assetParent: 'asset-1', mqtt: { clientId: 'mqtt-client', userName: 'mqtt-user', password: SECRETS.mqttPassword } }],
    ingestion: [{ uuid: 'gw-ing-1', hardwareId: 'hw-1', name: 'Ing 1', pauseGateway: true }],
    gcdr: [],
  },
};

function integrationFetch(overrides: { get?: (c: FetchCall) => unknown; post?: (c: FetchCall) => unknown } = {}) {
  return makeFetch([
    [isGet, overrides.get || (() => res([{ key: 'integration_setup', value: INTEGRATION_ATTR }]))],
    [isPost, overrides.post || (() => res({}))],
  ]);
}

describe('S11 — openIntegrationSetupModal', () => {
  it('opens in loading state, reads integration_setup and fills the form', async () => {
    const f = integrationFetch();
    const { ctx, logger } = makeCtx(f.fetchImpl);
    const handle = openIntegrationSetupModal(ctx)!;
    const root = handle.element;

    expect(document.getElementById('myio-isetup')).toBe(root);
    expect((root.querySelector('#isetup-save') as HTMLButtonElement).disabled).toBe(true);
    expect((root.querySelector('#isetup-form') as HTMLElement).style.display).toBe('none');

    await handle.ready;

    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).toBe(
      `${TB}/api/plugins/telemetry/CUSTOMER/${CUSTOMER}/values/attributes/SERVER_SCOPE?keys=integration_setup`
    );
    expect(f.calls[0].headers['X-Authorization']).toBe(`Bearer ${JWT}`);

    const val = (id: string) => (root.querySelector(`#isetup-${id}`) as HTMLInputElement).value;
    expect(val('ingestionId')).toBe('ing-id-1');
    expect(val('clientId')).toBe('client-1');
    expect(val('gcdrCustomerId')).toBe('gcdr-cust-1');
    expect(val('gcdrTenantId')).toBe('gcdr-tenant-1');
    expect(val('gcdrSyncedAt')).not.toBe('');
    expect((root.querySelector('#isetup-gcdrSyncedAt') as HTMLInputElement).readOnly).toBe(true);
    expect((root.querySelector('#isetup-form') as HTMLElement).style.display).toBe('flex');
    expect((root.querySelector('#isetup-save') as HTMLButtonElement).disabled).toBe(false);

    // gateways per kind
    expect(root.querySelectorAll('#isetup-gw-tb .myio-igw-item')).toHaveLength(1);
    expect(root.querySelectorAll('#isetup-gw-ingestion .myio-igw-item')).toHaveLength(1);
    expect(root.querySelectorAll('#isetup-gw-gcdr .myio-igw-item')).toHaveLength(0);
    expect((root.querySelector('#isetup-gw-ingestion [data-gw-field="pauseGateway"]') as HTMLInputElement).checked).toBe(true);

    // no write on open / load
    expect(f.posts()).toHaveLength(0);
    expectNoSecretLogged(logger);
  });

  it('keeps secrets in password inputs and escapes attribute values', async () => {
    const f = integrationFetch();
    const handle = openIntegrationSetupModal(makeCtx(f.fetchImpl).ctx)!;
    await handle.ready;
    const root = handle.element;

    for (const sel of ['#isetup-clientSecret', '#isetup-gcdrApiKey', '[data-gw-field="mqtt.password"]']) {
      expect((root.querySelector(sel) as HTMLInputElement).type).toBe('password');
    }
    expect((root.querySelector('#isetup-clientSecret') as HTMLInputElement).value).toBe(SECRETS.clientSecret);
    // secrets never appear as visible text
    expect(root.textContent).not.toContain(SECRETS.clientSecret);
    expect(root.textContent).not.toContain(SECRETS.mqttPassword);

    // gateway name with markup is rendered as text
    const title = root.querySelector('#isetup-gw-tb .myio-igw-item__title') as HTMLElement;
    expect(title.textContent).toBe('Central <b>A</b>');
    expect(title.querySelector('b')).toBeNull();
    expect((root.querySelector('#isetup-gw-tb [data-gw-field="name"]') as HTMLInputElement).value).toBe('Central <b>A</b>');
  });

  it('switches gateway tabs, adds, edits and removes gateways', async () => {
    const f = integrationFetch();
    const handle = openIntegrationSetupModal(makeCtx(f.fetchImpl).ctx)!;
    await handle.ready;
    const root = handle.element;

    click(root.querySelector('[data-gw-tab="gcdr"]'));
    expect(root.querySelector('#isetup-gw-gcdr')!.classList.contains('active')).toBe(true);
    expect(root.querySelector('#isetup-gw-tb')!.classList.contains('active')).toBe(false);

    click(root.querySelector('#isetup-gw-gcdr [data-gw-add]'));
    expect(root.querySelectorAll('#isetup-gw-gcdr .myio-igw-item')).toHaveLength(1);
    type(root.querySelector('#isetup-gw-gcdr [data-gw-field="name"]') as HTMLInputElement, 'Central GCDR');
    expect(root.querySelector('#isetup-gw-gcdr .myio-igw-item__title')!.textContent).toBe('Central GCDR');

    click(root.querySelector('#isetup-gw-ingestion [data-gw-del]'));
    expect(root.querySelectorAll('#isetup-gw-ingestion .myio-igw-item')).toHaveLength(0);

    // collapse toggle
    const head = root.querySelector('#isetup-gw-tb .myio-igw-item__head') as HTMLElement;
    click(head);
    expect(head.nextElementSibling!.classList.contains('collapsed')).toBe(true);
  });

  it('saves only on "Salvar": right endpoint, payload, event, onSaved, then closes', async () => {
    const f = integrationFetch();
    const onSaved = vi.fn();
    const { ctx, logger } = makeCtx(f.fetchImpl);
    const events: any[] = [];
    const listener = (e: Event) => events.push((e as CustomEvent).detail);
    window.addEventListener('myio:integration-setup-updated', listener);

    const handle = openIntegrationSetupModal({ ...ctx, onSaved })!;
    await handle.ready;
    const root = handle.element;

    type(root.querySelector('#isetup-ingestionId') as HTMLInputElement, '  ing-id-2  ');
    type(root.querySelector('#isetup-gw-tb [data-gw-field="mqtt.userName"]') as HTMLInputElement, 'mqtt-user-2');
    const interval = root.querySelector('#isetup-gw-ingestion [data-gw-field="legacyFetchInterval"]') as HTMLInputElement;
    type(interval, '45000');
    expect(f.posts()).toHaveLength(0);

    click(root.querySelector('#isetup-save'));
    await vi.advanceTimersByTimeAsync(0);

    const posts = f.posts();
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe(`${TB}/api/plugins/telemetry/CUSTOMER/${CUSTOMER}/SERVER_SCOPE`);
    expect(posts[0].headers['X-Authorization']).toBe(`Bearer ${JWT}`);
    expect(posts[0].headers['Content-Type']).toBe('application/json');
    expect(Object.keys(posts[0].body)).toEqual(['integration_setup']);

    const saved = posts[0].body.integration_setup;
    expect(saved.schema_version).toBe('1.0.0');
    expect(saved.updated_by).toBe('admin@myio.com.br');
    expect(typeof saved.updated_at).toBe('string');
    expect(saved.ingestion).toEqual({ ingestionId: 'ing-id-2', client_id: 'client-1', client_secret: SECRETS.clientSecret });
    expect(saved.gcdr).toEqual(INTEGRATION_ATTR.gcdr); // gcdrSyncedAt carried through untouched
    expect(saved.gateways.tb[0].mqtt).toEqual({ clientId: 'mqtt-client', userName: 'mqtt-user-2', password: SECRETS.mqttPassword });
    expect(saved.gateways.ingestion[0]).toMatchObject({ uuid: 'gw-ing-1', legacyFetchInterval: 45000, pauseGateway: true });
    expect(saved.gateways.gcdr).toEqual([]);

    expect(events).toHaveLength(1);
    expect(events[0]).toEqual(saved);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(root.querySelector('#isetup-status')!.textContent).toMatch(/Salvo com sucesso/);

    // closes by itself after the confirmation
    expect(document.getElementById('myio-isetup')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1500);
    expect(document.getElementById('myio-isetup')).toBeNull();

    expectNoSecretLogged(logger);
    window.removeEventListener('myio:integration-setup-updated', listener);
  });

  it('a failed save shows the error, dispatches nothing and keeps the modal open', async () => {
    const f = integrationFetch({ post: () => res('forbidden', 403) });
    const onSaved = vi.fn();
    const dispatched = vi.fn();
    window.addEventListener('myio:integration-setup-updated', dispatched);
    const handle = openIntegrationSetupModal({ ...makeCtx(f.fetchImpl).ctx, onSaved })!;
    await handle.ready;

    click(handle.element.querySelector('#isetup-save'));
    await vi.advanceTimersByTimeAsync(2000);

    const status = handle.element.querySelector('#isetup-status') as HTMLElement;
    expect(status.textContent).toContain('Erro 403');
    expect(status.className).toContain('err');
    expect(dispatched).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(document.getElementById('myio-isetup')).not.toBeNull();
    expect((handle.element.querySelector('#isetup-save') as HTMLButtonElement).disabled).toBe(false);
    window.removeEventListener('myio:integration-setup-updated', dispatched);
  });

  it('a failed load warns and still lets the user build a setup from scratch', async () => {
    const f = integrationFetch({ get: () => new Error('network down') });
    const { ctx, logger } = makeCtx(f.fetchImpl);
    const handle = openIntegrationSetupModal(ctx)!;
    await handle.ready;
    const root = handle.element;

    expect(root.querySelector('#isetup-status')!.textContent).toMatch(/não foi possível carregar/);
    expect(logger.warn).toHaveBeenCalled();
    expect((root.querySelector('#isetup-save') as HTMLButtonElement).disabled).toBe(false);
    click(root.querySelector('#isetup-gw-tb [data-gw-add]'));
    expect(root.querySelectorAll('#isetup-gw-tb .myio-igw-item')).toHaveLength(1);
  });

  it('closes on Esc, on "Cancelar" and on the header ✕ (Esc listener released)', async () => {
    const f = integrationFetch();
    const onClose = vi.fn();
    let handle = openIntegrationSetupModal({ ...makeCtx(f.fetchImpl).ctx, onClose })!;
    await handle.ready;
    pressEsc();
    await vi.advanceTimersByTimeAsync(250);
    expect(document.getElementById('myio-isetup')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    pressEsc(); // listener gone → no second close
    expect(onClose).toHaveBeenCalledTimes(1);

    handle = openIntegrationSetupModal(makeCtx(f.fetchImpl).ctx)!;
    await handle.ready;
    click(handle.element.querySelector('#isetup-cancel'));
    await vi.advanceTimersByTimeAsync(250);
    expect(document.getElementById('myio-isetup')).toBeNull();

    handle = openIntegrationSetupModal(makeCtx(f.fetchImpl).ctx)!;
    await handle.ready;
    click(handle.element.querySelector('#isetup-modal-close'));
    await vi.advanceTimersByTimeAsync(250);
    expect(document.getElementById('myio-isetup')).toBeNull();
    expect(f.posts()).toHaveLength(0);
  });

  it('uses Nunito and a single style tag / modal instance', async () => {
    const f = integrationFetch();
    openIntegrationSetupModal(makeCtx(f.fetchImpl).ctx);
    const second = openIntegrationSetupModal(makeCtx(f.fetchImpl).ctx)!;
    await second.ready;
    expect(document.querySelectorAll('#myio-isetup')).toHaveLength(1);
    expect(document.querySelectorAll('#myio-integration-setup-styles')).toHaveLength(1);
    expect(document.getElementById('myio-integration-setup-styles')!.textContent).toContain('font-family:Nunito');
  });
});

// ============================================================================
// Default dashboard
// ============================================================================
const DASHBOARDS = [
  { id: { id: 'dash-1' }, title: 'Dashboard Principal' },
  { id: { id: 'dash-2' }, title: 'Painel <i>Novo</i> "B"' },
];
const CURRENT_CFG = {
  dashboardName: 'Dashboard Antigo',
  dashboardId: 'dash-0',
  updatedAt: '2026-01-01T00:00:00.000Z',
  changelog: [
    {
      changedAt: '2026-01-01T00:00:00.000Z',
      version: '1.0.0',
      previous: null,
      next: { dashboardId: 'dash-0', dashboardName: 'Dashboard Antigo' },
      changedBy: { userId: 'u-0', name: 'Fulano <script>', email: 'fulano@myio.com.br' },
    },
  ],
};

function dashboardFetch(post: (c: FetchCall) => unknown = () => res({})) {
  return makeFetch([
    [(c) => isGet(c) && c.url.includes('/dashboards?'), () => res({ data: DASHBOARDS })],
    [isPost, post],
  ]);
}

describe('S11 — openDefaultDashboardModal', () => {
  it('shows the current config + changelog and lists the customer dashboards', async () => {
    const f = dashboardFetch();
    const handle = openDefaultDashboardModal({ ...makeCtx(f.fetchImpl).ctx, currentConfig: CURRENT_CFG })!;
    await handle.ready;
    const root = handle.element;

    expect(root.querySelector('.mdd-current-name')!.textContent).toBe('Dashboard Antigo');
    expect(root.querySelector('.mdd-current-id')!.textContent).toBe('dash-0');
    expect(root.querySelector('.mdd-changelog summary')!.textContent).toContain('(1)');
    expect(root.querySelector('.mdd-log-actor')!.textContent).toBe('Fulano <script>');
    expect(root.querySelector('script')).toBeNull();
    expect(root.textContent).toContain('Shopping Teste');

    expect(f.calls[0].url).toBe(
      `${TB}/api/customer/${CUSTOMER}/dashboards?pageSize=20&page=0&sortProperty=title&sortOrder=ASC`
    );
    expect(f.calls[0].headers['X-Authorization']).toBe(`Bearer ${JWT}`);

    const rows = root.querySelectorAll('.mdd-result-item');
    expect(rows).toHaveLength(2);
    expect(rows[1].querySelector('.mdd-result-name')!.textContent).toBe('Painel <i>Novo</i> "B"');
    expect(rows[1].querySelector('i')).toBeNull();
    expect((root.querySelector('#mdd-save-btn') as HTMLButtonElement).disabled).toBe(true);
    expect(f.posts()).toHaveLength(0);
  });

  it('says so when nothing is configured', async () => {
    const f = dashboardFetch();
    const handle = openDefaultDashboardModal(makeCtx(f.fetchImpl).ctx)!;
    await handle.ready;
    expect(handle.element.querySelector('.mdd-no-config')).not.toBeNull();
    expect(handle.element.querySelector('.mdd-changelog')).toBeNull();
  });

  it('searches by text (button and Enter)', async () => {
    const f = dashboardFetch();
    const handle = openDefaultDashboardModal(makeCtx(f.fetchImpl).ctx)!;
    await handle.ready;
    const input = handle.element.querySelector('#mdd-search-input') as HTMLInputElement;

    input.value = ' loja & cia ';
    click(handle.element.querySelector('#mdd-search-btn'));
    await vi.advanceTimersByTimeAsync(0);
    expect(f.calls[1].url).toContain('&textSearch=' + encodeURIComponent('loja & cia'));

    input.value = 'outro';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await vi.advanceTimersByTimeAsync(0);
    expect(f.calls[2].url).toContain('&textSearch=outro');
  });

  it('requires a selection, then saves customerDefaultDashboard with an audit entry and closes', async () => {
    const f = dashboardFetch();
    const onSaved = vi.fn();
    const { ctx, logger } = makeCtx(f.fetchImpl);
    const handle = openDefaultDashboardModal({ ...ctx, currentConfig: CURRENT_CFG, onSaved })!;
    await handle.ready;
    const root = handle.element;
    const saveBtn = root.querySelector('#mdd-save-btn') as HTMLButtonElement;

    click(saveBtn); // disabled → nothing
    await vi.advanceTimersByTimeAsync(0);
    expect(f.posts()).toHaveLength(0);

    click(root.querySelectorAll('.mdd-result-item')[1]);
    expect(saveBtn.disabled).toBe(false);
    expect(root.querySelector('#mdd-selection-label')!.textContent).toBe('Selecionado: Painel <i>Novo</i> "B"');

    click(saveBtn);
    await vi.advanceTimersByTimeAsync(0);

    const posts = f.posts();
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe(`${TB}/api/plugins/telemetry/CUSTOMER/${CUSTOMER}/attributes/SERVER_SCOPE`);
    expect(Object.keys(posts[0].body)).toEqual(['customerDefaultDashboard']);
    const cfg = posts[0].body.customerDefaultDashboard;
    expect(cfg.dashboardId).toBe('dash-2');
    expect(cfg.dashboardName).toBe('Painel <i>Novo</i> "B"');
    expect(cfg.changelog).toHaveLength(2);
    expect(cfg.changelog[0]).toMatchObject({
      version: '9.9.9-test',
      previous: { dashboardId: 'dash-0', dashboardName: 'Dashboard Antigo' },
      next: { dashboardId: 'dash-2', dashboardName: 'Painel <i>Novo</i> "B"' },
      changedBy: { userId: 'user-1', name: 'Ada Admin', email: 'admin@myio.com.br' },
    });
    expect(cfg.changelog[1]).toEqual(CURRENT_CFG.changelog[0]);
    expect(cfg.updatedAt).toBe(cfg.changelog[0].changedAt);

    expect(onSaved).toHaveBeenCalledWith(cfg);
    await vi.advanceTimersByTimeAsync(250);
    expect(document.getElementById('myio-default-dashboard')).toBeNull();
    expectNoSecretLogged(logger);
  });

  it('a failed save toasts, re-enables the button and keeps the modal', async () => {
    const f = dashboardFetch(() => res('boom', 500));
    const onSaved = vi.fn();
    const { ctx, toast } = makeCtx(f.fetchImpl);
    const handle = openDefaultDashboardModal({ ...ctx, onSaved })!;
    await handle.ready;
    click(handle.element.querySelector('.mdd-result-item'));
    click(handle.element.querySelector('#mdd-save-btn'));
    await vi.advanceTimersByTimeAsync(300);

    expect(toast.error.mock.calls[0][0]).toContain('HTTP 500');
    expect(onSaved).not.toHaveBeenCalled();
    const btn = handle.element.querySelector('#mdd-save-btn') as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    expect(btn.textContent).toBe('Salvar');
    expect(document.getElementById('myio-default-dashboard')).not.toBeNull();
  });

  it('shows a search error and closes on Esc / "Cancelar"', async () => {
    const f = makeFetch([[isGet, () => res({}, 500)]]);
    let handle = openDefaultDashboardModal(makeCtx(f.fetchImpl).ctx)!;
    await handle.ready;
    expect(handle.element.querySelector('.mdd-error')!.textContent).toContain('HTTP 500');

    pressEsc();
    await vi.advanceTimersByTimeAsync(250);
    expect(document.getElementById('myio-default-dashboard')).toBeNull();

    handle = openDefaultDashboardModal(makeCtx(f.fetchImpl).ctx)!;
    await handle.ready;
    click(handle.element.querySelector('.mdd-cancel-btn'));
    await vi.advanceTimersByTimeAsync(250);
    expect(document.getElementById('myio-default-dashboard')).toBeNull();
  });
});

// ============================================================================
// Client config
// ============================================================================
function clientConfigFetch(attrs: Record<string, unknown>, post: (c: FetchCall) => unknown = () => res({})) {
  return makeFetch([
    [isGet, () => res(Object.entries(attrs).map(([key, value]) => ({ key, value })))],
    [isPost, post],
  ]);
}

describe('S11 — openClientConfigModal', () => {
  it('reads only the feature flags (never the master password) and reflects them', async () => {
    const f = clientConfigFetch({ canShowDemandButtons: true, tickets_enabled: 'true', tickets_only_to_myio: false });
    const handle = openClientConfigModal(makeCtx(f.fetchImpl).ctx)!;
    expect(handle.element.querySelector('.mcc-loading')).not.toBeNull();
    await handle.ready;
    const root = handle.element;

    expect(CLIENT_CONFIG_READ_KEYS).not.toContain('master_admin_password');
    expect(f.calls[0].url).toBe(
      `${TB}/api/plugins/telemetry/CUSTOMER/${CUSTOMER}/values/attributes/SERVER_SCOPE?keys=canShowDemandButtons,tickets_enabled,tickets_only_to_myio`
    );
    expect(f.calls[0].headers['X-Authorization']).toBe(`Bearer ${JWT}`);

    const checked = (id: string) => (root.querySelector(id) as HTMLInputElement).checked;
    expect(checked('#mcc-demand-toggle')).toBe(true);
    expect(checked('#mcc-tickets-toggle')).toBe(true);
    expect(checked('#mcc-only-myio-toggle')).toBe(false);
    expect((root.querySelector('#mcc-only-myio-toggle') as HTMLInputElement).disabled).toBe(false);

    const pwd = root.querySelector('#mcc-password-input') as HTMLInputElement;
    expect(pwd.type).toBe('password');
    expect(pwd.value).toBe('');
    expect(root.querySelector('.mcc-header h3')!.textContent).toContain('Shopping Teste');
    expect((root.querySelector('.mcc-btn-save') as HTMLButtonElement).disabled).toBe(true);
    expect(f.posts()).toHaveLength(0);
  });

  it('defaults: unset flags → demand off, tickets off, "only MyIO" on but locked', async () => {
    const f = clientConfigFetch({});
    const handle = openClientConfigModal(makeCtx(f.fetchImpl).ctx)!;
    await handle.ready;
    const root = handle.element;
    const only = root.querySelector('#mcc-only-myio-toggle') as HTMLInputElement;

    expect((root.querySelector('#mcc-demand-toggle') as HTMLInputElement).checked).toBe(false);
    expect((root.querySelector('#mcc-tickets-toggle') as HTMLInputElement).checked).toBe(false);
    expect(only.checked).toBe(true);
    expect(only.disabled).toBe(true);
    expect(root.textContent).toContain('não definido');

    // turning tickets on unlocks the dependent toggle
    const tickets = root.querySelector('#mcc-tickets-toggle') as HTMLInputElement;
    tickets.checked = true;
    tickets.dispatchEvent(new Event('change', { bubbles: true }));
    expect(only.disabled).toBe(false);
    expect((root.querySelector('.mcc-btn-save') as HTMLButtonElement).disabled).toBe(false);
  });

  it('saves the flags without a password when none was typed', async () => {
    const f = clientConfigFetch({ canShowDemandButtons: false, tickets_enabled: true, tickets_only_to_myio: true });
    const onSaved = vi.fn();
    const handle = openClientConfigModal({ ...makeCtx(f.fetchImpl).ctx, onSaved })!;
    await handle.ready;
    const root = handle.element;

    const demand = root.querySelector('#mcc-demand-toggle') as HTMLInputElement;
    demand.checked = true;
    demand.dispatchEvent(new Event('change', { bubbles: true }));
    click(root.querySelector('.mcc-btn-save'));
    await vi.advanceTimersByTimeAsync(0);

    const posts = f.posts();
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe(`${TB}/api/plugins/telemetry/CUSTOMER/${CUSTOMER}/attributes/SERVER_SCOPE`);
    expect(posts[0].headers['Content-Type']).toBe('application/json');
    expect(posts[0].body).toEqual({ canShowDemandButtons: true, tickets_enabled: true, tickets_only_to_myio: true });
    expect(onSaved).toHaveBeenCalledWith({
      canShowDemandButtons: true,
      tickets_enabled: true,
      tickets_only_to_myio: true,
      masterPasswordChanged: false,
    });

    const btn = root.querySelector('.mcc-btn-save') as HTMLButtonElement;
    expect(btn.textContent).toBe('✓ Salvo');
    await vi.advanceTimersByTimeAsync(2100);
    expect(btn.textContent).toBe('Salvar');
    expect(btn.disabled).toBe(true);
    expect(document.getElementById('myio-client-config-modal')).not.toBeNull(); // stays open, as before
  });

  it('writes the master password only when typed, forces "only MyIO" off with tickets off, logs no secret', async () => {
    const f = clientConfigFetch({ canShowDemandButtons: true, tickets_enabled: true, tickets_only_to_myio: true });
    const onSaved = vi.fn();
    const { ctx, logger } = makeCtx(f.fetchImpl);
    const handle = openClientConfigModal({ ...ctx, onSaved })!;
    await handle.ready;
    const root = handle.element;

    const tickets = root.querySelector('#mcc-tickets-toggle') as HTMLInputElement;
    tickets.checked = false;
    tickets.dispatchEvent(new Event('change', { bubbles: true }));
    type(root.querySelector('#mcc-password-input') as HTMLInputElement, `  ${SECRETS.masterPassword}  `);
    click(root.querySelector('.mcc-btn-save'));
    await vi.advanceTimersByTimeAsync(0);

    expect(f.posts()[0].body).toEqual({
      canShowDemandButtons: true,
      tickets_enabled: false,
      tickets_only_to_myio: false,
      master_admin_password: SECRETS.masterPassword,
    });
    expect(onSaved.mock.calls[0][0]).toEqual({
      canShowDemandButtons: true,
      tickets_enabled: false,
      tickets_only_to_myio: false,
      masterPasswordChanged: true,
    });
    expect(JSON.stringify(onSaved.mock.calls)).not.toContain(SECRETS.masterPassword);
    expect(logger.log).toHaveBeenCalled();
    expectNoSecretLogged(logger);
  });

  it('a failed save shows the error inline and re-enables "Salvar"', async () => {
    const f = clientConfigFetch({}, () => res('nope', 401));
    const onSaved = vi.fn();
    const handle = openClientConfigModal({ ...makeCtx(f.fetchImpl).ctx, onSaved })!;
    await handle.ready;
    const root = handle.element;
    type(root.querySelector('#mcc-password-input') as HTMLInputElement, SECRETS.masterPassword);
    click(root.querySelector('.mcc-btn-save'));
    await vi.advanceTimersByTimeAsync(0);

    const err = root.querySelector('#mcc-error-msg') as HTMLElement;
    expect(err.style.display).toBe('block');
    expect(err.textContent).toContain('HTTP 401');
    expect(onSaved).not.toHaveBeenCalled();
    expect((root.querySelector('.mcc-btn-save') as HTMLButtonElement).disabled).toBe(false);
  });

  it('a failed load shows an escaped error; closes on ✕ / Esc / backdrop', async () => {
    const f = makeFetch([[isGet, () => new Error('<img src=x> falhou')]]);
    let handle = openClientConfigModal(makeCtx(f.fetchImpl).ctx)!;
    await handle.ready;
    expect(handle.element.querySelector('.mcc-body')!.textContent).toContain('<img src=x> falhou');
    expect(handle.element.querySelector('img')).toBeNull();
    click(handle.element.querySelector('.mcc-close'));
    await vi.advanceTimersByTimeAsync(250);
    expect(document.getElementById('myio-client-config-modal')).toBeNull();

    const ok = clientConfigFetch({});
    handle = openClientConfigModal(makeCtx(ok.fetchImpl).ctx)!;
    await handle.ready;
    pressEsc();
    await vi.advanceTimersByTimeAsync(250);
    expect(document.getElementById('myio-client-config-modal')).toBeNull();

    handle = openClientConfigModal(makeCtx(ok.fetchImpl).ctx)!;
    await handle.ready;
    click(handle.element.querySelector('.mcc-bg'));
    await vi.advanceTimersByTimeAsync(250);
    expect(document.getElementById('myio-client-config-modal')).toBeNull();
    expect(ok.posts()).toHaveLength(0);
  });
});

// ============================================================================
// Hub wiring
// ============================================================================
describe('S11 — hub handlers', () => {
  it('createSettingsHubDomainHandlers: the domain-keyed option opens its modal and announces a save', () => {
    const { fetchImpl } = makeFetch([]);
    const { ctx } = makeCtx(fetchImpl, { customerName: '' });
    const opener = vi.fn();
    const handlers = createSettingsHubDomainHandlers(ctx, { openTemperatureSettings: opener as any });
    const keys = Object.keys(handlers);
    expect(keys).toHaveLength(1);

    (window as any).MyIOUtils = {};
    const announced = vi.fn();
    window.addEventListener(`myio:${keys[0]}-settings-updated`, announced);
    (handlers as any)[keys[0]]();

    expect(opener).toHaveBeenCalledTimes(1);
    const params = opener.mock.calls[0][0];
    expect(params).toMatchObject({ token: JWT, customerId: CUSTOMER, customerName: 'Cliente', isSuperAdmin: true });

    const settings = { minTemperature: 20, maxTemperature: 24, temperatureClampMin: 10, temperatureClampMax: 40 };
    params.onSave(settings);
    expect(announced).toHaveBeenCalledTimes(1);
    expect((announced.mock.calls[0][0] as CustomEvent).detail).toEqual(settings);
    expect((window as any).MyIOUtils.temperatureClampRange).toEqual({ min: 10, max: 40 });

    window.removeEventListener(`myio:${keys[0]}-settings-updated`, announced);
    delete (window as any).MyIOUtils;
  });

  it('createSettingsHubDomainHandlers: no JWT → toast, nothing opened', () => {
    const { ctx, toast } = makeCtx(makeFetch([]).fetchImpl, { getJwt: () => '' });
    const opener = vi.fn();
    const handlers = createSettingsHubDomainHandlers(ctx, { openTemperatureSettings: opener as any });
    Object.values(handlers).forEach((h) => h!());
    expect(opener).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('the hub routes a card click to the modal of that option', async () => {
    const f = clientConfigFetch({});
    const { ctx } = makeCtx(f.fetchImpl);
    const integration = vi.fn();
    openSettingsHubModal({
      isSuperAdmin: true,
      targetDocument: document,
      handlers: { integration, 'client-config': () => openClientConfigModal(ctx) },
    });
    const hub = document.getElementById('myio-conf-picker')!;
    expect(hub.querySelectorAll('.myio-settings-option')).toHaveLength(2);

    click(hub.querySelector('[data-action="client-config"]'));
    await vi.advanceTimersByTimeAsync(300);
    expect(integration).not.toHaveBeenCalled();
    expect(document.getElementById('myio-client-config-modal')).not.toBeNull();
    expect(document.getElementById('myio-conf-picker')).toBeNull();
  });

  it('non-SuperAdmin users never get the SuperAdmin options', () => {
    openSettingsHubModal({
      isSuperAdmin: false,
      targetDocument: document,
      handlers: { integration: vi.fn(), 'default-dashboard': vi.fn(), 'client-config': vi.fn(), contract: vi.fn() },
    });
    const actions = [...document.querySelectorAll('#myio-conf-picker .myio-settings-option')].map(
      (b) => (b as HTMLElement).dataset.action
    );
    expect(actions).toEqual(['contract']);
  });
});

// ============================================================================
// Library exports
// ============================================================================
describe('S11 — library exports', () => {
  // Source-level: importing src/index here would install the real window.MyIOLibrary and
  // break the controller harness below. The DTS build checks that the names resolve.
  it('src/index.ts re-exports the modals and the hub helper from settings-hub', () => {
    const indexSrc = readFileSync(resolve(process.cwd(), 'src/index.ts'), 'utf8');
    const block = indexSrc
      .split(/\n(?=export )/)
      .filter((b) => /from '\.\/components\/settings-hub'/.test(b))
      .join('\n');
    for (const name of [
      'openIntegrationSetupModal',
      'openDefaultDashboardModal',
      'openClientConfigModal',
      'createSettingsHubDomainHandlers',
      'openSettingsHubModal',
    ]) {
      expect(block).toMatch(new RegExp(`\\b${name}\\b`));
    }
  });
});

// ============================================================================
// Controller: delegates only
// ============================================================================
function stripJsComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

describe('S11 — v-5.4.0 controller only delegates', () => {
  const DOMAIN_WORDS = /energy|water|temperature|kwh|m³|°c/i;

  it('source: no inline SuperAdmin modal left', () => {
    for (const marker of [
      '_customModalCtx',
      '_escapeHtmlHdr',
      'mdd-overlay',
      'myio-isetup',
      'mcc-overlay',
      'master_admin_password',
      'client_secret:',
      'function openIntegrationSetupModal',
      'function openClientConfigModal',
      'function openDefaultDashboardSettings',
    ]) {
      expect(CONTROLLER_SRC).not.toContain(marker);
    }
    expect(CONTROLLER_SRC.split('\n').length).toBeLessThan(2800);
  });

  it('source: controller has no domain / unit word outside comments (identifiers included)', () => {
    const code = stripJsComments(CONTROLLER_SRC);
    const hits = code.split('\n').filter((line) => DOMAIN_WORDS.test(line));
    expect(hits).toEqual([]);
  });

  it('source: template.html has no domain / unit word outside comments', () => {
    const html = readFileSync(
      resolve(process.cwd(), 'src/thingsboard/main-dashboard-shopping/v-5.4.0/template.html'),
      'utf8'
    ).replace(/<!--[\s\S]*?-->/g, '');
    expect(html.split('\n').filter((line) => DOMAIN_WORDS.test(line))).toEqual([]);
  });

  describe('runtime', () => {
    let h: Harness | null = null;
    afterEach(() => {
      h?.dispose();
      h = null;
    });

    it('the hub handlers hand the ThingsBoard context to the lib and write nothing themselves', async () => {
      vi.useRealTimers();
      const spies = {
        openSettingsHubModal: vi.fn(),
        openIntegrationSetupModal: vi.fn(),
        openDefaultDashboardModal: vi.fn(),
        openClientConfigModal: vi.fn(),
        createSettingsHubDomainHandlers: vi.fn(() => ({ 'from-lib': vi.fn() })),
      };
      h = loadController({ lib: spies });
      await h.self.onInit();
      await h.flush(20);
      const w = window as any;
      w.MyIOUtils.SuperAdmin = true;
      const fetchesBefore = h.fetchMock.mock.calls.length;

      h.instances.menu.params.onSettingsClick();
      expect(spies.openSettingsHubModal).toHaveBeenCalledTimes(1);
      const hub = spies.openSettingsHubModal.mock.calls[0][0];
      expect(hub.isSuperAdmin).toBe(true);
      expect(Object.keys(hub.handlers).sort()).toEqual(
        ['client-config', 'contract', 'default-dashboard', 'device-profile', 'from-lib', 'integration', 'measurement', 'user-management'].sort()
      );
      expect(spies.createSettingsHubDomainHandlers).toHaveBeenCalledTimes(1);

      const expectCtx = (ctx: any) => {
        expect(ctx.tbBaseUrl).toBe(TB_URL);
        expect(ctx.customerTbId).toBe(CUSTOMER_TB_ID);
        expect(ctx.getJwt()).toBe('test-jwt');
        expect(ctx.isSuperAdmin).toBe(true);
        expect(typeof ctx.toast.error).toBe('function');
        expect(typeof ctx.logger.log).toBe('function');
        expect(ctx.fetchImpl).toBeUndefined(); // the lib defaults to the global fetch
        expect(JSON.stringify(ctx)).not.toContain('test-jwt'); // the token is not stored in the context
      };
      expectCtx(spies.createSettingsHubDomainHandlers.mock.calls[0][0]);

      hub.handlers.integration();
      expect(spies.openIntegrationSetupModal).toHaveBeenCalledTimes(1);
      expectCtx(spies.openIntegrationSetupModal.mock.calls[0][0]);

      hub.handlers['client-config']();
      expect(spies.openClientConfigModal).toHaveBeenCalledTimes(1);
      expectCtx(spies.openClientConfigModal.mock.calls[0][0]);

      w.MyIOOrchestrator.defaultDashboardCfg = { dashboardId: 'dash-0', dashboardName: 'Antigo' };
      hub.handlers['default-dashboard']();
      const ddParams = spies.openDefaultDashboardModal.mock.calls[0][0];
      expectCtx(ddParams);
      expect(ddParams.currentConfig).toEqual({ dashboardId: 'dash-0', dashboardName: 'Antigo' });
      ddParams.onSaved({ dashboardId: 'dash-9', dashboardName: 'Novo' });
      expect(w.MyIOOrchestrator.defaultDashboardId).toBe('dash-9');
      expect(w.MyIOOrchestrator.defaultDashboardCfg.dashboardName).toBe('Novo');

      // opening the hub and routing to the lib made no request
      expect(h.fetchMock.mock.calls.length).toBe(fetchesBefore);
    });

    it('a library without the modal → toast instead of a silent no-op', async () => {
      vi.useRealTimers();
      const openSettingsHubModal = vi.fn();
      h = loadController({ lib: { openSettingsHubModal } });
      await h.self.onInit();
      await h.flush(20);
      h.instances.menu.params.onSettingsClick();
      openSettingsHubModal.mock.calls[0][0].handlers.integration();
      expect(h.toast.error).toHaveBeenCalledWith(expect.stringMatching(/não disponível/));
    });
  });
});
