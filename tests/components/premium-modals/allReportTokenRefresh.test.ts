// AllReportModal — token do Ingestion vencido (401): reautentica, repete a chamada uma vez
// e devolve o token novo ao host. Também: rótulo de período com hora nos exports.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AllReportModal } from '../../../src/components/premium-modals/report-all/AllReportModal';
import { fmtPeriod } from '../../../src/components/telemetry-grid-shopping/export';

const URL_TOTALS = 'https://api.example.com/api/v1/telemetry/customers/cust-1/energy/devices/totals';

function make(apiExtra: Record<string, unknown> = {}): any {
  return new AllReportModal({
    customerId: 'cust-1',
    domain: 'energy',
    group: 'entrada',
    api: {
      clientId: 'c',
      clientSecret: 's',
      dataApiBaseUrl: 'https://api.example.com/api/v1',
      ingestionToken: 'old-token',
      ...apiExtra,
    },
  } as any);
}

const res = (status: number, body: unknown = {}) =>
  ({ ok: status >= 200 && status < 300, status, statusText: '', json: async () => body }) as Response;

const bearer = (call: unknown[]) => (call[1] as RequestInit).headers as Record<string, string>;

describe('AllReportModal — renovação do token do Ingestion', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('200: usa o token do host e não reautentica', async () => {
    const m = make();
    const getBearer = vi.spyOn(m.authClient, 'getBearer');
    fetchMock.mockResolvedValueOnce(res(200));
    const r = await m.fetchIngestion(URL_TOTALS);
    expect(r.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bearer(fetchMock.mock.calls[0]).Authorization).toBe('Bearer old-token');
    expect(getBearer).not.toHaveBeenCalled();
  });

  it('401: reautentica, repete com o token novo e avisa o host', async () => {
    const onIngestionTokenRefreshed = vi.fn();
    const m = make({ onIngestionTokenRefreshed });
    const clear = vi.spyOn(m.authClient, 'clearCache');
    vi.spyOn(m.authClient, 'getBearer').mockResolvedValue('new-token');
    fetchMock.mockResolvedValueOnce(res(401)).mockResolvedValueOnce(res(200));

    const r = await m.fetchIngestion(URL_TOTALS);

    expect(r.status).toBe(200);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(bearer(fetchMock.mock.calls[1]).Authorization).toBe('Bearer new-token');
    expect(onIngestionTokenRefreshed).toHaveBeenCalledWith('new-token');
    // próximas chamadas já saem com o token renovado
    fetchMock.mockResolvedValueOnce(res(200));
    await m.fetchIngestion(URL_TOTALS);
    expect(bearer(fetchMock.mock.calls[2]).Authorization).toBe('Bearer new-token');
  });

  it('401 em chamadas paralelas: uma única reautenticação', async () => {
    const m = make();
    const getBearer = vi.spyOn(m.authClient, 'getBearer').mockResolvedValue('new-token');
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) =>
      (init.headers as Record<string, string>).Authorization === 'Bearer new-token' ? res(200) : res(401),
    );
    const out = await Promise.all([1, 2, 3, 4].map(() => m.fetchIngestion(URL_TOTALS)));
    expect(out.every((r: Response) => r.status === 200)).toBe(true);
    expect(getBearer).toHaveBeenCalledTimes(1);
  });

  it('401 de novo após renovar: devolve o 401, sem laço', async () => {
    const m = make();
    const getBearer = vi.spyOn(m.authClient, 'getBearer').mockResolvedValue('new-token');
    fetchMock.mockResolvedValue(res(401));
    const r = await m.fetchIngestion(URL_TOTALS);
    expect(r.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getBearer).toHaveBeenCalledTimes(1);
  });

  it('reautenticação falha: erro claro para o usuário', async () => {
    const m = make();
    vi.spyOn(m.authClient, 'getBearer').mockRejectedValue(new Error('Auth failed: HTTP 500'));
    fetchMock.mockResolvedValueOnce(res(401));
    await expect(m.fetchIngestion(URL_TOTALS)).rejects.toThrow(/nova autenticação falhou/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('outros erros (500) não disparam reautenticação', async () => {
    const m = make();
    const getBearer = vi.spyOn(m.authClient, 'getBearer');
    fetchMock.mockResolvedValueOnce(res(500));
    const r = await m.fetchIngestion(URL_TOTALS);
    expect(r.status).toBe(500);
    expect(getBearer).not.toHaveBeenCalled();
  });
});

describe('fmtPeriod — rótulo do período nos exports', () => {
  it('dias inteiros: só a data', () => {
    expect(fmtPeriod({ startISO: '2026-12-01T00:00:00-03:00', endISO: '2026-12-18T23:59:59-03:00' })).toBe(
      '01/12/2026 — 18/12/2026',
    );
  });

  it('recorte com hora: data e hora', () => {
    expect(fmtPeriod({ startISO: '2026-12-17T06:00:00-03:00', endISO: '2026-12-17T12:00:00-03:00' })).toBe(
      '17/12/2026 06:00 — 17/12/2026 12:00',
    );
  });

  it('sem período: vazio', () => {
    expect(fmtPeriod(null)).toBe('');
  });
});

describe('MyIOToast — limite da pilha', () => {
  it('o 7º toast empilhado descarta o mais antigo sem travar', async () => {
    const { MyIOToast } = await import('../../../src/components/MyIOToast.js');
    MyIOToast.hide();
    for (let i = 1; i <= 9; i++) MyIOToast.info(`toast ${i}`, 0);
    const msgs = Array.from(document.querySelectorAll('.myio-toast .myio-toast-msg')).map((e) => e.textContent);
    expect(msgs.length).toBe(6);
    expect(msgs[0]).toBe('toast 4');
    expect(msgs[5]).toBe('toast 9');
    MyIOToast.hide();
  });
});
