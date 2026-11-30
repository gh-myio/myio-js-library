// RFC-0242 phase 1b — GCDR RFC-0092 access in the widget and the client: status at mount,
// one fixture per access.reason, visibility auto/always, quota banner, customerId on
// status/create but never on messages, X-Bot-Client, per-turn codes, thread key with the
// company, setContext switching company, setTheme, insets, auth.thingsboard stub. Fake credentials only.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createMyIOBotClient } from '../../src/components/myio-bot';
import { createBotAuthStrategy } from '../../src/components/myio-bot/authStrategies';
import { botCustomerIdOf, botClientKeyOf } from '../../src/components/myio-bot/client';
import { createMyIOBotWidget, type MyIOBotWidgetHandle } from '../../src/components/myio-bot/widget';
import { decideAccess, quotaBannerOf, accessOf } from '../../src/components/myio-bot/widget/access';
import { anchorPoint, nearestAnchor, normalizeInsets } from '../../src/components/myio-bot/widget/drag';
import type { MyIOBotAccess, MyIOBotStatus } from '../../src/components/myio-bot/contract';
import { BASE, conv, fakeResponse, flush, ok, routedFetch, sse, statusData, turn } from './helpers';

const CUST = '84e0370e-1111-4222-8333-444455556666';
const CUST2 = '84e0370e-9999-4222-8333-444455556666';
const CID = '11111111-1111-1111-1111-111111111111';

const access = (over: Partial<MyIOBotAccess> = {}): MyIOBotAccess => ({
  available: true,
  reason: null,
  customer: { id: CUST, name: 'Moxuara', status: 'ACTIVE', statusReason: null },
  permissions: { read: true, write: false },
  quota: null,
  ...over,
});
const denied = (reason: string, over: Partial<MyIOBotAccess> = {}) => access({ available: false, reason, ...over });
const st = (a: MyIOBotAccess | null, over: Record<string, unknown> = {}) => statusData({ access: a, ...over });
const meter = (percent: number | null, included: number | null = 1000) => ({ included, hardCap: included ? included * 2 : null, used: (percent ?? 0) * 10, overage: 0, percent });

const fail = (status: number, code: string, message = code, details?: unknown) =>
  fakeResponse({ status, json: { success: false, error: { code, message, details }, meta: { requestId: 'rid-err' } } });

let handles: MyIOBotWidgetHandle[] = [];

function mount(routes: Parameters<typeof routedFetch>[0], extra: Record<string, unknown> = {}) {
  const r = routedFetch(routes);
  const client = createMyIOBotClient({ gcdrApiBaseUrl: BASE, auth: { apiKey: 'test-key' }, fetch: r.fetch, host: { app: 'tb-dash' } });
  const w = createMyIOBotWidget({ client, host: { app: 'tb-dash' }, context: { customerId: CUST, customerName: 'Moxuara' }, ...extra });
  handles.push(w);
  const shadow = () => (document.querySelector('[data-myio-bot-widget]') as HTMLElement).shadowRoot as ShadowRoot;
  const $ = (sel: string) => shadow().querySelector(sel) as HTMLElement | null;
  const pill = () => $('[data-part="launcher"]') as HTMLButtonElement;
  return { w, ...r, shadow, $, pill };
}

const routes = (statusBody: unknown, over: Parameters<typeof routedFetch>[0] = {}) => ({
  'GET /bot/status': () => ok(statusBody),
  'GET /bot/conversations': () => ok({ items: [] }),
  'GET /bot/conversations/{id}': () => ok({ ...conv(), messages: [] }),
  'POST /bot/conversations': () => ok(conv(), 201),
  'POST /bot/conversations/{id}/messages': () => fakeResponse({ chunks: [sse(['delta', { text: 'Olá' }], ['done', turn()])] }),
  ...over,
});

function typeAndSend(input: HTMLTextAreaElement, text: string) {
  input.value = text;
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  handles.forEach((h) => h.destroy());
  handles = [];
  document.body.innerHTML = '';
  vi.useRealTimers();
});

// ── pure decision table ───────────────────────────────────────────────────
describe('decideAccess (RFC table "Visibility and states")', () => {
  const s = (a: MyIOBotAccess | null, over: Partial<MyIOBotStatus> = {}) =>
    ({ ...statusData(), access: a, permissions: { use: true, execute: false, curate: false, curateAll: false, operate: false }, ...over }) as unknown as MyIOBotStatus;
  const rows: Array<[string, 'visible' | 'muted' | 'hidden', 'visible' | 'muted' | 'hidden', boolean, boolean]> = [
    // reason, pill auto, pill always, readable, usable
    ['BOT_PLATFORM_OFF', 'muted', 'muted', false, false],
    ['BOT_CUSTOMER_NOT_FOUND', 'hidden', 'muted', false, false],
    ['BOT_CUSTOMER_DISABLED', 'hidden', 'muted', false, false],
    ['BOT_CUSTOMER_SUSPENDED', 'muted', 'muted', false, false],
    ['BOT_CHANNEL_NOT_ALLOWED', 'hidden', 'muted', false, false],
    ['BOT_PERMISSION_MISSING', 'hidden', 'muted', false, false],
    ['BOT_LIMIT_REACHED', 'visible', 'visible', true, false],
    ['BOT_SOMETHING_NEW', 'muted', 'muted', false, false],
  ];
  for (const [reason, auto, always, readable, usable] of rows) {
    it(`${reason}: pill ${auto} (auto) / ${always} (always), readable=${readable}, usable=${usable}`, () => {
      const a = decideAccess(s(denied(reason)), 'auto');
      expect(a).toMatchObject({ pill: auto, readable, usable, code: reason });
      expect(decideAccess(s(denied(reason)), 'always').pill).toBe(always);
    });
  }
  it('available → visible, readable, usable', () => {
    expect(decideAccess(s(access()), 'auto')).toMatchObject({ pill: 'visible', readable: true, usable: true, phase: 'ready', code: null });
  });
  it('server without access (pre RFC-0092) → 0.1.598 behaviour, never hidden', () => {
    expect(decideAccess(s(null, { permissions: { use: false } as MyIOBotStatus['permissions'] }), 'auto')).toMatchObject({ pill: 'muted', phase: 'restricted' });
    expect(decideAccess(s(null, { master: false }), 'auto')).toMatchObject({ pill: 'muted', phase: 'off' });
    expect(decideAccess(s(null), 'auto')).toMatchObject({ pill: 'visible', usable: true });
    expect(accessOf(s(null, { master: false })).reason).toBe('BOT_PLATFORM_OFF');
  });
});

describe('quotaBannerOf (O-13)', () => {
  it('79 / 80 / 100 % of included: nothing / warn only when warnAt is given / full for everyone', () => {
    const q = (p: number) => access({ quota: { tokens: meter(p), messages: meter(10) } });
    expect(quotaBannerOf(q(79), 80)).toBeNull();
    expect(quotaBannerOf(q(80), 80)).toMatchObject({ level: 'warn', meter: 'tokens', percent: 80 });
    expect(quotaBannerOf(q(80))).toBeNull(); // default: 80 % is for admins only
    expect(quotaBannerOf(q(100))).toMatchObject({ level: 'full', meter: 'tokens' });
  });
  it('the meter closest to its limit wins; percent derived from used/included when null; no quota → null', () => {
    expect(quotaBannerOf(access({ quota: { tokens: meter(50), messages: meter(101) } }))).toMatchObject({ meter: 'messages', level: 'full' });
    expect(quotaBannerOf(access({ quota: { messages: { included: 100, hardCap: 200, used: 120, overage: 20, percent: null } } }))).toMatchObject({ level: 'full', percent: 120 });
    expect(quotaBannerOf(access({ quota: { usd: meter(null, null) } }), 80)).toBeNull();
    expect(quotaBannerOf(access())).toBeNull();
  });
});

// ── client ────────────────────────────────────────────────────────────────
describe('client (RFC-0092 wire)', () => {
  it('customerId reaches status() (?customerId=) and create()/resolve() (body), never POST …/messages', async () => {
    const r = routedFetch(routes(st(access()), { 'POST /bot/conversations/{id}/messages': () => ok(turn()) }));
    const c = createMyIOBotClient({ gcdrApiBaseUrl: BASE, auth: { apiKey: 'test-key' }, fetch: r.fetch, host: { app: 'tb-dash' } });
    await c.status({ customerId: CUST });
    await c.conversations.create({ title: 'x', customerId: CUST });
    await c.conversations.resolve('k', { customerId: CUST });
    await c.conversations.send(CID, { message: 'oi', context: { customerId: CUST } });
    expect(r.calls[0].url).toBe(`${BASE}/bot/status?customerId=${CUST}`);
    const creates = r.calls.filter((x) => x.method === 'POST' && x.path === '/bot/conversations');
    expect(creates).toHaveLength(2);
    for (const cr of creates) expect(cr.body).toMatchObject({ customerId: CUST });
    const msg = r.calls.find((x) => x.path.endsWith('/messages'))!;
    expect(Object.keys(msg.body as object)).toEqual(['message']);
  });

  it('a non-UUID customerId is not sent (GCDR would answer 400)', async () => {
    const r = routedFetch(routes(st(access())));
    const c = createMyIOBotClient({ gcdrApiBaseUrl: BASE, auth: { apiKey: 'test-key' }, fetch: r.fetch });
    await c.status({ customerId: 'cust-showcase' });
    await c.conversations.create({ customerId: 'cust-showcase' });
    expect(r.calls[0].url).toBe(`${BASE}/bot/status`);
    expect(r.calls[1].body).toEqual({});
    expect(botCustomerIdOf(` ${CUST} `)).toBe(CUST);
  });

  it('X-Bot-Client: <host.app> on every call; invalid values dropped; botClientKey overrides', async () => {
    const r = routedFetch(routes(st(access()), { 'POST /bot/conversations/{id}/messages': () => ok(turn()) }));
    const c = createMyIOBotClient({ gcdrApiBaseUrl: BASE, auth: { apiKey: 'test-key' }, fetch: r.fetch, host: { app: 'tb-dash' } });
    await c.status();
    await c.conversations.list();
    await c.conversations.send(CID, { message: 'oi' });
    for (const call of r.calls) expect(call.headers['X-Bot-Client']).toBe('tb-dash');
    expect(r.calls[0].headers['X-MyIO-Bot-Client']).toBeUndefined(); // still behind sendClientHeaders
    expect(botClientKeyOf(undefined, { app: 'tem espaço' })).toBeUndefined();
    expect(botClientKeyOf('tb:shopping.5-2', { app: 'x' })).toBe('tb:shopping.5-2');
    expect(botClientKeyOf(undefined, undefined)).toBeUndefined();
  });

  it('status(): normalizes access and permissions.execute; null access on an old server', async () => {
    const r = routedFetch({ 'GET /bot/status': () => ok(st(denied('BOT_CUSTOMER_DISABLED'), { permissions: { use: true, execute: true } })) });
    const c = createMyIOBotClient({ gcdrApiBaseUrl: BASE, auth: { apiKey: 'test-key' }, fetch: r.fetch });
    const s = await c.status();
    expect(s.permissions.execute).toBe(true);
    expect(s.access).toMatchObject({ available: false, reason: 'BOT_CUSTOMER_DISABLED', customer: { name: 'Moxuara' }, permissions: { read: true, write: false } });
    const r2 = routedFetch({ 'GET /bot/status': () => ok(statusData()) });
    const s2 = await createMyIOBotClient({ gcdrApiBaseUrl: BASE, auth: { apiKey: 'k' }, fetch: r2.fetch }).status();
    expect(s2.access).toBeNull();
  });

  it('auth.thingsboard is declared but refused with AUTH_UNSUPPORTED (RFC-0092 phase 2 / O-8)', () => {
    expect(() => createBotAuthStrategy({ thingsboard: { tbBaseUrl: 'https://tb.test', tbToken: 'x' } })).toThrow(expect.objectContaining({ code: 'AUTH_UNSUPPORTED' }));
  });
});

// ── widget ────────────────────────────────────────────────────────────────
describe('widget — access at mount', () => {
  it("'auto': no pill until status answers; available → visible; header names the company", async () => {
    const m = mount(routes(st(access())));
    expect(m.pill().style.display).toBe('none');
    await flush();
    expect(m.pill().style.display).toBe('');
    expect(m.pill().classList.contains('muted')).toBe(false);
    expect(m.calls[0].url).toBe(`${BASE}/bot/status?customerId=${CUST}`);
    m.w.open();
    await flush();
    expect(m.$('[data-part="title"]')!.textContent).toBe('MYIO Bot · Moxuara');
  });

  it("'always': the pill is drawn right away", () => {
    const m = mount(routes(st(access())), { visibility: 'always' });
    expect(m.pill().style.display).toBe('');
  });

  for (const reason of ['BOT_CUSTOMER_NOT_FOUND', 'BOT_CUSTOMER_DISABLED', 'BOT_CHANNEL_NOT_ALLOWED', 'BOT_PERMISSION_MISSING']) {
    it(`${reason}: hidden in 'auto', muted in 'always'; the panel explains, no composer`, async () => {
      const a = mount(routes(st(denied(reason, { customer: { id: CUST, name: 'Moxuara', status: 'INACTIVE', statusReason: 'contrato em análise' } }))));
      await flush();
      expect(a.pill().style.display).toBe('none');
      a.w.destroy();
      const b = mount(routes(st(denied(reason, { customer: { id: CUST, name: 'Moxuara', status: 'INACTIVE', statusReason: 'contrato em análise' } }))), { visibility: 'always' });
      await flush();
      expect(b.pill().style.display).toBe('');
      expect(b.pill().classList.contains('muted')).toBe(true);
      b.w.open();
      await flush();
      const card = b.$('[data-state="denied"]')!;
      expect(card.getAttribute('data-code')).toBe(reason);
      if (reason === 'BOT_CUSTOMER_DISABLED') {
        expect(card.textContent).toContain('não está habilitado para Moxuara');
        expect(b.$('[data-part="status-reason"]')!.textContent).toBe('contrato em análise');
      }
      expect(b.$('[data-part="composer"]')!.style.display).toBe('none');
      expect(b.calls.filter((c) => c.path.startsWith('/bot/conversations'))).toHaveLength(0);
    });
  }

  it('BOT_PLATFORM_OFF: muted pill even in auto; "desligado" panel, no composer', async () => {
    const m = mount(routes(st(denied('BOT_PLATFORM_OFF'))));
    await flush();
    expect(m.pill().style.display).toBe('');
    expect(m.pill().classList.contains('muted')).toBe(true);
    m.w.open();
    await flush();
    expect(m.$('[data-state="denied"]')!.textContent).toContain('desligado');
    expect(m.$('[data-part="composer"]')!.style.display).toBe('none');
  });

  it('BOT_CUSTOMER_SUSPENDED: muted pill; NO history request (no list, no get) even with a stored thread', async () => {
    localStorage.setItem(`myio:bot:thread:tb-dash:${CUST}:api_key`, CID);
    const m = mount(routes(st(denied('BOT_CUSTOMER_SUSPENDED', { customer: { id: CUST, name: 'Moxuara', status: 'SUSPENDED', statusReason: 'inadimplência' } }))));
    await flush();
    expect(m.pill().classList.contains('muted')).toBe(true);
    m.w.open();
    await flush();
    expect(m.$('[data-state="denied"]')!.textContent).toContain('suspenso para Moxuara');
    expect(m.calls.map((c) => `${c.method} ${c.path}`)).toEqual(['GET /bot/status']);
  });

  it('BOT_LIMIT_REACHED (status): pill visible, history readable, composer read-only with the limit note', async () => {
    localStorage.setItem(`myio:bot:thread:tb-dash:${CUST}:api_key`, CID);
    const m = mount(routes(st(denied('BOT_LIMIT_REACHED')), {
      'GET /bot/conversations/{id}': () => ok({ ...conv(), messages: [{ id: 1, seq: 1, role: 'user', content: 'oi', tier: null, provider: null, model: null, toolCalls: null, memoryIds: [], tokensIn: null, tokensOut: null, costEstimatedUsd: null, createdAt: 'x' }] }),
    }));
    await flush();
    expect(m.pill().classList.contains('muted')).toBe(false);
    m.w.open();
    await flush();
    expect(m.shadow().querySelectorAll('.msg')).toHaveLength(1);
    expect(m.$('[data-part="readonly"]')!.textContent).toContain('Limite de uso');
    await expect(m.w.ask('mais uma')).rejects.toMatchObject({ code: 'BOT_LIMIT_REACHED' });
  });

  it("server without access → 0.1.598 behaviour; 'access' event synthesized", async () => {
    const seen: unknown[] = [];
    const m = mount(routes(statusData({ master: false })));
    m.w.on('access', (a) => seen.push(a));
    await flush();
    expect(m.pill().style.display).toBe('');
    expect(m.pill().classList.contains('muted')).toBe(true);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ available: false, reason: 'BOT_PLATFORM_OFF', customer: null });
    expect(m.w.access).toMatchObject({ reason: 'BOT_PLATFORM_OFF' });
  });

  it('status failure at mount → muted pill (not hidden); open shows the failure', async () => {
    const m = mount({ 'GET /bot/status': () => { throw new TypeError('Failed to fetch'); } });
    await flush();
    expect(m.pill().style.display).toBe('');
    expect(m.pill().classList.contains('muted')).toBe(true);
    m.w.open();
    await flush();
    expect(m.$('[data-state="offline"]')).not.toBeNull();
  });
});

describe('widget — quota banner', () => {
  it('100 % → banner for everyone; 80 % only with quotaWarnAt', async () => {
    const full = mount(routes(st(access({ quota: { tokens: meter(100) } }))));
    full.w.open();
    await flush();
    expect(full.$('[data-part="quota"]')!.getAttribute('data-level')).toBe('full');
    full.w.destroy();
    const at80 = mount(routes(st(access({ quota: { tokens: meter(82.5) } }))));
    at80.w.open();
    await flush();
    expect(at80.$('[data-part="quota"]')).toBeNull();
    at80.w.destroy();
    const admin = mount(routes(st(access({ quota: { tokens: meter(82.5) } }))), { quotaWarnAt: 80 });
    admin.w.open();
    await flush();
    expect(admin.$('[data-part="quota"]')!.textContent).toContain('82%');
  });
});

describe('widget — turns', () => {
  it('thread key with the company and the user: `${app}:${customerId}:${userKey}`; customerId on create, not on messages', async () => {
    const m = mount(routes(st(access())), { userKey: 'ana@shopping.com' });
    m.w.open();
    await flush();
    typeAndSend(m.$('[data-part="input"]') as HTMLTextAreaElement, 'oi');
    await flush(20);
    const create = m.calls.find((c) => c.method === 'POST' && c.path === '/bot/conversations')!;
    expect(create.body).toMatchObject({ clientThreadKey: `tb-dash:${CUST}:ana@shopping.com`, customerId: CUST });
    const msg = m.calls.find((c) => c.path.endsWith('/messages'))!;
    expect((msg.body as Record<string, unknown>).customerId).toBeUndefined();
    expect(m.calls.every((c) => c.headers['X-Bot-Client'] === 'tb-dash')).toBe(true);
  });

  it('BOT_SESSION_ENDED: one silent retry, then the answer', async () => {
    let n = 0;
    const m = mount(routes(st(access()), {
      'POST /bot/conversations/{id}/messages': () => (++n === 1 ? fail(401, 'BOT_SESSION_ENDED', 'A sessão do MYIO Bot foi encerrada.') : fakeResponse({ chunks: [sse(['delta', { text: 'Voltei' }], ['done', turn({ answer: 'Voltei' })])] })),
    }));
    m.w.open();
    await flush();
    const t = await m.w.ask('oi');
    expect(t.answer).toBe('Voltei');
    expect(n).toBe(2);
    expect(m.$('[data-part="alert-error"]')).toBeNull();
  });

  it('BOT_MESSAGE_TOO_LONG: inline error with the server message, the text stays in the composer', async () => {
    const m = mount(routes(st(access()), { 'POST /bot/conversations/{id}/messages': () => fail(400, 'BOT_MESSAGE_TOO_LONG', 'A mensagem é longa demais para o MYIO Bot. Resuma e envie de novo.') }));
    m.w.open();
    await flush();
    const input = m.$('[data-part="input"]') as HTMLTextAreaElement;
    typeAndSend(input, 'texto enorme');
    await flush(20);
    const alert = m.$('[data-part="alert-error"]')!;
    expect(alert.getAttribute('data-code')).toBe('BOT_MESSAGE_TOO_LONG');
    expect(alert.textContent).toContain('Mensagem longa demais');
    expect(alert.textContent).toContain('Resuma e envie de novo');
    expect(input.value).toBe('texto enorme');
  });

  it('BOT_LIMIT_REACHED on a turn: composer disabled with details.resetAt and status re-checked', async () => {
    let statusCalls = 0;
    const m = mount(routes(st(access()), {
      'GET /bot/status': () => { statusCalls++; return ok(st(access())); },
      'POST /bot/conversations/{id}/messages': () => fail(429, 'BOT_LIMIT_REACHED', 'Limite de uso do MYIO Bot atingido.', { limit: 'messagesPerMinute', resetAt: '2026-12-01T03:00:00.000Z' }),
    }));
    m.w.open();
    await flush();
    await expect(m.w.ask('oi')).rejects.toMatchObject({ code: 'BOT_LIMIT_REACHED' });
    await flush();
    expect(statusCalls).toBe(2); // mount + re-check after the 429
    expect(m.$('[data-part="alert-error"]')!.textContent).toContain('volta em');
    // the re-check says "available" (per-minute limits never show in status): the hold stays until resetAt
    expect(m.$('[data-part="readonly"]')!.textContent).toContain('volta em');
    await expect(m.w.ask('de novo')).rejects.toMatchObject({ code: 'BOT_LIMIT_REACHED' });
  });

  it('a 403 mid-conversation re-evaluates status() and updates pill + panel', async () => {
    let statusBody: unknown = st(access());
    const m = mount(routes(st(access()), {
      'GET /bot/status': () => ok(statusBody),
      'POST /bot/conversations/{id}/messages': () => { statusBody = st(denied('BOT_CUSTOMER_SUSPENDED')); return fail(403, 'BOT_CUSTOMER_SUSPENDED', 'O MYIO Bot está suspenso para este cliente.'); },
    }));
    m.w.open();
    await flush();
    await expect(m.w.ask('oi')).rejects.toMatchObject({ code: 'BOT_CUSTOMER_SUSPENDED' });
    await flush();
    expect(m.pill().classList.contains('muted')).toBe(true);
    expect(m.$('[data-state="denied"]')).not.toBeNull();
  });

  it('access.permissions.write=false → the action card never renders', async () => {
    const m = mount(routes(st(access({ permissions: { read: true, write: false } })), {
      'POST /bot/conversations/{id}/messages': () => fakeResponse({ chunks: [sse(['done', turn({ pendingAction: { id: 'a1', tool: 't', summary: 's', arguments: {} } })])] }),
    }));
    m.w.open();
    await flush();
    await m.w.ask('inativar');
    expect(m.$('[data-part="action-card"]')).toBeNull();
    expect(m.pill().querySelector('.badge')).toBeNull();
  });
});

describe('widget — company switch, theme, insets, refresh', () => {
  it('setContext with another customerId → new status for it and another thread; same id → nothing', async () => {
    const m = mount(routes(st(access())));
    m.w.open();
    await flush();
    await m.w.ask('oi');
    const before = m.calls.length;
    m.w.setContext({ customerId: CUST, page: 'alarmes' });
    await flush();
    expect(m.calls.length).toBe(before);
    m.w.setContext({ customerId: CUST2, customerName: 'Outro' });
    await flush();
    const st2 = m.calls.filter((c) => c.path === '/bot/status');
    expect(st2[st2.length - 1].url).toContain(`customerId=${CUST2}`);
    expect(m.shadow().querySelectorAll('.msg')).toHaveLength(0);
    await m.w.ask('oi de novo');
    const creates = m.calls.filter((c) => c.method === 'POST' && c.path === '/bot/conversations');
    expect(creates[creates.length - 1].body).toMatchObject({ customerId: CUST2, clientThreadKey: `tb-dash:${CUST2}:api_key` });
  });

  it('setTheme switches dark and accent at runtime', () => {
    const m = mount(routes(st(access())));
    const root = m.shadow().querySelector('.mb') as HTMLElement;
    m.w.setTheme({ dark: true, accent: '#0a7' });
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.style.getPropertyValue('--mb-accent')).toBe('#0a7');
    m.w.setTheme({ dark: false });
    expect(root.classList.contains('dark')).toBe(false);
  });

  it('insets: CSS variables for the default corner; anchors stay inside them', () => {
    const m = mount(routes(st(access())), { insets: { bottom: 88 } });
    const root = m.shadow().querySelector('.mb') as HTMLElement;
    expect(root.style.getPropertyValue('--mb-ib')).toBe('88px');
    m.w.setInsets({ bottom: 46, left: 10 });
    expect(root.style.getPropertyValue('--mb-ib')).toBe('46px');
    expect(root.style.getPropertyValue('--mb-il')).toBe('10px');
    const ins = normalizeInsets({ bottom: 88, top: -5, left: NaN });
    expect(ins).toEqual({ top: 0, right: 0, bottom: 88, left: 0 });
    // 8 anchors of a 100×40 pill in 1000×800 with an 88 px footer
    expect(anchorPoint('br', 100, 40, 1000, 800, 24, ins)).toEqual({ left: 876, top: 800 - 88 - 40 - 24 });
    expect(anchorPoint('bc', 100, 40, 1000, 800, 24, ins).top).toBe(648);
    expect(anchorPoint('ml', 100, 40, 1000, 800, 24, ins).top).toBe(Math.round((800 - 88 - 40) / 2));
    expect(anchorPoint('tl', 100, 40, 1000, 800, 24, ins)).toEqual({ left: 24, top: 24 });
    // dropping the pill on the footer snaps it above the footer
    expect(nearestAnchor(950, 790, 100, 40, 1000, 800, ins)).toBe('br');
  });

  it('statusRefreshMs re-checks access periodically and a newly enabled company shows the pill', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let body: unknown = st(denied('BOT_CUSTOMER_DISABLED'));
    const m = mount(routes(st(access()), { 'GET /bot/status': () => ok(body) }), { statusRefreshMs: 1000 });
    await flush();
    expect(m.pill().style.display).toBe('none');
    body = st(access());
    vi.advanceTimersByTime(1000);
    await flush();
    expect(m.pill().style.display).toBe('');
    expect(m.calls.filter((c) => c.path === '/bot/status')).toHaveLength(2);
  });

  it("refreshAccess() resolves with the access; 'access' fires only when it changes", async () => {
    const seen: unknown[] = [];
    const m = mount(routes(st(access())));
    m.w.on('access', (a) => seen.push(a));
    await flush();
    const a = await m.w.refreshAccess();
    expect(a).toMatchObject({ available: true, customer: { name: 'Moxuara' } });
    expect(seen).toHaveLength(1);
  });
});
