// RFC-0244 Slice C — cola do host no MAIN_VIEW (Shopping v-5.2.0).
// O controller é um script de widget: só o bloco entre os marcadores "RFC-0244 Slice C" é
// extraído e avaliado, com `fetch`, `window` e as constantes MANUAL_PROV_* FALSAS. O bloco de
// credenciais do arquivo não é lido por este teste; nenhuma requisição real é feita.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const SRC = readFileSync(
  resolve(process.cwd(), 'src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js'),
  'utf8'
);

function block(): string {
  const start = SRC.indexOf('// ── RFC-0244 Slice C BEGIN');
  const end = SRC.indexOf('// ── RFC-0244 Slice C END');
  if (start < 0 || end < 0) throw new Error('marcadores RFC-0244 Slice C não encontrados no MAIN_VIEW');
  return SRC.slice(start, end);
}

interface Env {
  superAdmin?: boolean;
  hasCore?: boolean;
  /** núcleo de uma lib anterior ao Slice D (sem planUndo/undo) */
  coreWithoutUndo?: boolean;
  ingestionToken?: string | null | Error;
  fetch?: (url: string, init: any) => Promise<any>;
}

function load(env: Env = {}) {
  const core: Record<string, any> = {
    context: vi.fn(async () => 'ctx'),
    plan: vi.fn(async () => 'plan'),
    apply: vi.fn(async () => 'applied'),
    lookup: vi.fn(async () => 'journal'),
    ...(env.coreWithoutUndo ? {} : { planUndo: vi.fn(async () => 'undo-plan'), undo: vi.fn(async () => 'undone') }),
  };
  const create = vi.fn(() => core);
  const fetchMock = vi.fn(env.fetch || (async () => ({ status: 200, text: async () => '{"ok":true}' })));
  const win: any = {
    MyIOUtils: { SuperAdmin: env.superAdmin !== false, customerName: 'Shopping Fictício', getFreshTbToken: async () => 'fake-tb-jwt' },
    MyIOLibrary: env.hasCore === false ? {} : { createAddDeviceProvisioner: create },
    MyIOOrchestrator: {
      gcdrApiBaseUrl: 'https://gcdr.fake.invalid/api/v1',
      gcdrCustomerId: 'fake-gcdr-customer-0001',
      getCredentials: () => ({ CUSTOMER_ING_ID: 'fake-ing-customer-0001' }),
    },
  };
  const ingestionToken = async () => {
    if (env.ingestionToken instanceof Error) throw env.ingestionToken;
    return env.ingestionToken === undefined ? 'fake-ing-jwt' : env.ingestionToken;
  };
  const factory = new Function(
    'window', 'fetch', 'localStorage', 'widgetSettings',
    'MANUAL_PROV_GCDR_API_KEY', 'MANUAL_PROV_GCDR_TENANT_ID', 'MANUAL_PROV_INGESTION_API', 'MANUAL_PROV_UUID_RE', 'MANUAL_PROV_CENTRAL_HOST', '_manualIngestionToken',
    `${block()}\nreturn { _wizardHttp, _wizardGcdr, _wizardIngestion, _wizardCentral, _wizardTb, _wizardHost, _addDeviceProvisioner, _wizardPublishedProvisioner };`
  );
  const api = factory(
    win, fetchMock, { getItem: () => null }, { customerTB_ID: 'fake-tb-customer-0001' },
    'fake-gcdr-key', 'fake-tenant', 'https://ingestion.fake.invalid/api/v1', /^[0-9a-f-]{36}$/i, (uuid: string) => `https://${uuid}.central.fake.invalid`, ingestionToken
  );
  return { api, win, core, create, fetchMock };
}

const CENTRAL = 'c1c1c1c1-0000-4000-8000-000000000001';

describe('MAIN_VIEW — _wizardHttp devolve o status cru e nunca lança', () => {
  it('2xx com JSON, 2xx vazio, 4xx com corpo, 5xx com HTML', async () => {
    const replies: Array<[number, string]> = [[200, '{"data":{"id":"x"}}'], [200, ''], [409, '{"message":"já existe"}'], [502, '<html>Bad Gateway</html>']];
    const { api } = load({ fetch: async () => { const [status, text] = replies.shift()!; return { status, text: async () => text }; } });
    expect(await api._wizardHttp('/a')).toEqual({ status: 200, body: { data: { id: 'x' } }, bodyParseable: true });
    expect(await api._wizardHttp('/b')).toEqual({ status: 200, body: null, bodyParseable: false });
    expect(await api._wizardHttp('/c')).toEqual({ status: 409, body: { message: 'já existe' }, bodyParseable: true });
    expect(await api._wizardHttp('/d')).toEqual({ status: 502, body: '<html>Bad Gateway</html>', bodyParseable: false });
  });

  it('falha de rede, corpo interrompido e timeout viram resultado (não exceção)', async () => {
    const net = load({ fetch: async () => { throw new TypeError('Failed to fetch'); } });
    expect(await net.api._wizardHttp('/a')).toEqual({ status: null, networkError: true, error: 'falha de rede' });
    const cut = load({ fetch: async () => ({ status: 200, text: async () => { throw new Error('aborted'); } }) });
    expect(await cut.api._wizardHttp('/a')).toMatchObject({ status: 200, bodyParseable: false });

    vi.useFakeTimers();
    try {
      const slow = load({ fetch: (_url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('AbortError')))) });
      const pending = slow.api._wizardHttp('/a', { method: 'POST', body: { a: 1 } });
      await vi.advanceTimersByTimeAsync(60000);
      expect(await pending).toEqual({ status: null, timeout: true, error: 'tempo esgotado' });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('MAIN_VIEW — transportes por sistema', () => {
  it('GCDR: base sem /api/v1 duplicado e cabeçalhos da credencial; Ingestion: Bearer; central: host pelo uuid; TB: X-Authorization', async () => {
    const { api, fetchMock } = load();
    await api._wizardGcdr('GET', '/customers/abc/tree?deep=1');
    await api._wizardIngestion('POST', '/devices/lookup', { pairs: [] });
    await api._wizardCentral(CENTRAL, 'GET', '/api/state');
    await api._wizardTb('GET', '/api/tenant/devices?deviceName=x');
    const calls = fetchMock.mock.calls.map(([url, init]: any) => [url, init.method, init.headers, init.body]);
    expect(calls[0][0]).toBe('https://gcdr.fake.invalid/api/v1/customers/abc/tree?deep=1');
    expect(calls[0][2]).toMatchObject({ 'X-API-Key': 'fake-gcdr-key', 'X-Tenant-ID': 'fake-tenant', Accept: 'application/json' });
    expect(calls[0][2]['Content-Type']).toBeUndefined();
    expect(calls[1].slice(0, 2)).toEqual(['https://ingestion.fake.invalid/api/v1/devices/lookup', 'POST']);
    expect(calls[1][2]).toMatchObject({ Authorization: 'Bearer fake-ing-jwt', 'Content-Type': 'application/json' });
    expect(calls[1][3]).toBe('{"pairs":[]}');
    expect(calls[2].slice(0, 2)).toEqual([`https://${CENTRAL}.central.fake.invalid/api/state`, 'GET']);
    expect(calls[3][0]).toBe('/api/tenant/devices?deviceName=x');
    expect(calls[3][2]).toMatchObject({ 'X-Authorization': 'Bearer fake-tb-jwt' });
  });

  it('sem credencial/uuid/token ⇒ resultado de erro, sem requisição', async () => {
    const noToken = load({ ingestionToken: null });
    expect(await noToken.api._wizardIngestion('GET', '/gateways/x')).toMatchObject({ status: null, networkError: true });
    const authFail = load({ ingestionToken: new Error('login falhou') });
    expect(await authFail.api._wizardIngestion('GET', '/gateways/x')).toMatchObject({ status: null, networkError: true });
    expect(await noToken.api._wizardCentral('não-é-uuid', 'POST', '/api/provision', {})).toMatchObject({ status: null, networkError: true });
    const noTb = load();
    noTb.win.MyIOUtils.getFreshTbToken = async () => null;
    expect(await noTb.api._wizardTb('POST', '/api/device', {})).toMatchObject({ status: null, networkError: true });
    expect(noToken.fetchMock).not.toHaveBeenCalled();
    expect(authFail.fetchMock).not.toHaveBeenCalled();
    expect(noTb.fetchMock).not.toHaveBeenCalled();
  });

  it('_wizardHost relê a identidade do dashboard a cada chamada', () => {
    const { api, win } = load();
    expect(api._wizardHost()).toEqual({ customerTB_ID: 'fake-tb-customer-0001', gcdrCustomerId: 'fake-gcdr-customer-0001', ingestionCustomerId: 'fake-ing-customer-0001', customerName: 'Shopping Fictício' });
    win.MyIOOrchestrator.gcdrCustomerId = 'fake-gcdr-customer-9999';
    expect(api._wizardHost().gcdrCustomerId).toBe('fake-gcdr-customer-9999');
  });
});

describe('MAIN_VIEW — provisioner publicado', () => {
  it('delegação à biblioteca com os quatro transportes e o host; o núcleo é criado uma vez', async () => {
    const { api, core, create } = load();
    const p = api._wizardPublishedProvisioner();
    expect(p).toBe(api._addDeviceProvisioner);
    expect(await p.context()).toBe('ctx');
    expect(await p.plan(['i'], 'd')).toBe('plan');
    const onEvent = () => undefined;
    const persist = () => undefined;
    expect(await p.apply({ batchId: 'b' }, onEvent, persist)).toBe('applied');
    expect(await p.lookup({ batchId: 'b' }, 'k')).toBe('journal');
    expect(create).toHaveBeenCalledTimes(1);
    const opts = (create.mock.calls[0] as any[])[0];
    expect(opts.http).toEqual({ gcdr: api._wizardGcdr, ingestion: api._wizardIngestion, tb: api._wizardTb, central: api._wizardCentral });
    expect(opts.host).toBe(api._wizardHost);
    expect(core.plan).toHaveBeenCalledWith(['i'], 'd');
    expect(core.apply).toHaveBeenCalledWith({ batchId: 'b' }, onEvent, persist);
    expect(core.lookup).toHaveBeenCalledWith({ batchId: 'b' }, 'k');
  });

  it('gate MYIO repetido no host: sem SuperAdmin, toda chamada é recusada e o núcleo nem é criado', async () => {
    const { api, create, fetchMock } = load({ superAdmin: false });
    for (const call of [
      () => api._addDeviceProvisioner.context(),
      () => api._addDeviceProvisioner.plan([], 'd'),
      () => api._addDeviceProvisioner.apply({}, () => undefined, () => undefined),
      () => api._addDeviceProvisioner.lookup({}, 'k'),
      () => api._addDeviceProvisioner.planUndo({}),
      () => api._addDeviceProvisioner.undo({}, null, () => undefined, () => undefined),
    ]) {
      await expect(call()).rejects.toThrow('Cadastro disponível apenas para usuários MYIO.');
    }
    expect(create).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('o gate é conferido a cada chamada (perder o SuperAdmin com o modal aberto bloqueia a gravação)', async () => {
    const { api, win, core } = load();
    await api._addDeviceProvisioner.context();
    win.MyIOUtils.SuperAdmin = false;
    await expect(api._addDeviceProvisioner.apply({}, () => undefined, () => undefined)).rejects.toThrow(/apenas para usuários MYIO/);
    expect(core.apply).not.toHaveBeenCalled();
  });

  it('Slice D: planUndo/undo delegam à biblioteca, atrás do MESMO gate MYIO, conferido a cada chamada', async () => {
    const { api, win, core } = load();
    const p = api._wizardPublishedProvisioner();
    const onEvent = () => undefined;
    const persist = () => undefined;
    const acceptance = { plan: { ok: true }, acceptedAt: 'x' };
    expect(await p.planUndo({ batchId: 'b' })).toBe('undo-plan');
    expect(await p.undo({ batchId: 'b' }, acceptance, onEvent, persist)).toBe('undone');
    expect(await p.undo({ batchId: 'b' }, null, onEvent, persist)).toBe('undone');
    expect(core.planUndo).toHaveBeenCalledWith({ batchId: 'b' });
    expect(core.undo).toHaveBeenNthCalledWith(1, { batchId: 'b' }, acceptance, onEvent, persist);
    expect(core.undo).toHaveBeenNthCalledWith(2, { batchId: 'b' }, null, onEvent, persist);

    // perder o SuperAdmin com o modal aberto bloqueia o desfazer (inclusive a retomada)
    win.MyIOUtils.SuperAdmin = false;
    await expect(p.planUndo({ batchId: 'b' })).rejects.toThrow(/apenas para usuários MYIO/);
    await expect(p.undo({ batchId: 'b' }, null, onEvent, persist)).rejects.toThrow(/apenas para usuários MYIO/);
    expect(core.planUndo).toHaveBeenCalledTimes(1);
    expect(core.undo).toHaveBeenCalledTimes(2);
  });

  it('Slice D: núcleo de uma lib sem o desfazer ⇒ erro claro, nenhuma requisição', async () => {
    const { api, fetchMock } = load({ coreWithoutUndo: true });
    await expect(api._addDeviceProvisioner.planUndo({})).rejects.toThrow(/sem o desfazer do wizard/);
    await expect(api._addDeviceProvisioner.undo({}, null, () => undefined, () => undefined)).rejects.toThrow(/sem o desfazer do wizard/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('biblioteca antiga (sem createAddDeviceProvisioner) ⇒ nada é publicado: o TELEMETRY cai no modal anterior', () => {
    const { api } = load({ hasCore: false });
    expect(api._wizardPublishedProvisioner()).toBeUndefined();
  });

  it('o bloco não introduz credencial nova nem monta DELETE/PUT por conta própria (o método vem da biblioteca)', () => {
    const b = block();
    expect(b).not.toMatch(/DELETE|'PUT'|"PUT"/);
    expect(b).not.toMatch(/(api[_-]?key|secret|password|senha)\s*[:=]\s*['"`]/i);
    expect(b.match(/MANUAL_PROV_[A-Z_]+/g)!.filter((v, i, a) => a.indexOf(v) === i).sort()).toEqual([
      'MANUAL_PROV_CENTRAL_HOST', 'MANUAL_PROV_GCDR_API_KEY', 'MANUAL_PROV_GCDR_TENANT_ID', 'MANUAL_PROV_INGESTION_API', 'MANUAL_PROV_UUID_RE',
    ]);
  });
});
