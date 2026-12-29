// RFC-0246: painel de automação — modelo, GCDR (flag + auditoria), comando na central e a tela
import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  buildAutomationUnits,
  buildCentralOnOffUrl,
  createAutomationPanel,
  fetchAutomationAvailability,
  parseAutomationDeviceName,
  postAutomationCommandAudit,
  sendCentralOnOff,
  summarizeAutomationUnits,
} from '../../../src/components/automation-panel';
import type { AutomationRawDevice, AutomationUnit } from '../../../src/components/automation-panel';

const CENTRAL = '11111111-2222-4333-8444-555555555555';
const gcdr = { baseUrl: 'https://gcdr.test/api/v1', getAuthHeaders: () => ({ 'X-API-Key': 'k' }) };
const flush = () => new Promise((r) => setTimeout(r, 0));
const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

function raw(n: string, extra: Partial<AutomationRawDevice> = {}): AutomationRawDevice {
  return { tbId: `tb-${n}`, name: `SW XX_FANCOIL_${n}`, centralId: CENTRAL, slaveId: 300 + Number(n), status: 'off', connectionStatus: 'online', ...extra };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('modelo', () => {
  it('reconhece o padrão SW <prefixo>_FANCOIL_<nn> e os sufixos', () => {
    expect(parseAutomationDeviceName('SW STB_FANCOIL_07')).toEqual({ prefix: 'STB', kind: 'FANCOIL', number: '07', role: 'power' });
    expect(parseAutomationDeviceName('SW STB_FANCOIL_07_AUTOMATICO')?.role).toBe('auto');
    expect(parseAutomationDeviceName('SW STB_FANCOIL_14_S2')?.role).toBe('s2');
    expect(parseAutomationDeviceName('Fancoil 7')).toBeNull();
    expect(parseAutomationDeviceName('3F STB_FANCOIL_07')).toBeNull();
    expect(parseAutomationDeviceName('SW STB_REPETIDOR_11')).toBeNull();
  });

  it('agrupa acionamento + modo automático, ignora S2 e ordena por número', () => {
    const units = buildAutomationUnits([
      raw('10', { status: 'on' }),
      raw('02'),
      { tbId: 'a2', name: 'SW XX_FANCOIL_02_AUTOMATICO', status: 'detected' },
      { tbId: 'a10', name: 'SW XX_FANCOIL_10_AUTOMATICO', status: 'not_detected' },
      { tbId: 's2', name: 'SW XX_FANCOIL_10_S2', status: 'on' },
      { tbId: 'orf', name: 'SW XX_FANCOIL_99_AUTOMATICO', status: 'detected' },
      { tbId: 'x', name: 'Fancoil solto' },
    ]);
    expect(units.map((u) => u.number)).toEqual(['02', '10']);
    expect(units[0]).toMatchObject({ label: 'Fancoil 02', power: 'off', mode: 'auto', slaveId: 302, channel: 0, centralId: CENTRAL });
    expect(units[1]).toMatchObject({ power: 'on', mode: 'manual' });
    expect(summarizeAutomationUnits(units)).toMatchObject({ total: 2, on: 1, off: 1, offline: 0, weak: 0 });
    const s = summarizeAutomationUnits(units);
    expect(s.online + s.weak + s.offline + s.noData).toBe(2);
  });

  it('estado ausente vira desconhecido, nunca ligado/desligado', () => {
    const [u] = buildAutomationUnits([raw('05', { status: null, connectionStatus: null, slaveId: 'abc' })]);
    expect(u).toMatchObject({ power: 'unknown', connection: 'unknown', mode: 'unknown', slaveId: null });
  });
});

describe('GCDR: disponibilidade', () => {
  it('endpoint próprio decide, inclusive quando diz desligado (não consulta o metadata)', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(200, { success: true, data: { enabled: false, version: 0, updatedAt: null } }));
    expect(await fetchAutomationAvailability(gcdr, 'c1')).toMatchObject({ enabled: false, source: 'endpoint', reason: 'disabled' });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toBe('https://gcdr.test/api/v1/customers/c1/automation?summary=true');
  });

  it('404 no endpoint cai para customer.metadata.automation.enabled', async () => {
    const f = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json(404, {}))
      .mockResolvedValueOnce(json(200, { data: { id: 'c1', metadata: { automation: { enabled: true } } } }));
    expect(await fetchAutomationAvailability(gcdr, 'c1')).toMatchObject({ enabled: true, source: 'metadata' });
    expect(String(f.mock.calls[1][0])).toBe('https://gcdr.test/api/v1/customers/c1');
  });

  it('só `true` estrito habilita; erro e rede fora do ar = desligado', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(json(404, {})).mockResolvedValueOnce(json(200, { data: { metadata: { automation: { enabled: 'true' } } } }));
    expect((await fetchAutomationAvailability(gcdr, 'c1')).enabled).toBe(false);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(500, {}));
    expect(await fetchAutomationAvailability(gcdr, 'c1')).toMatchObject({ enabled: false, reason: 'error' });
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    expect(await fetchAutomationAvailability(gcdr, 'c1')).toMatchObject({ enabled: false, reason: 'error' });
    expect(await fetchAutomationAvailability(gcdr, '')).toMatchObject({ enabled: false });
  });

  it('auditoria nunca lança', async () => {
    const audit = { commandId: 'x', centralId: CENTRAL, slaveId: 1, channel: 0, target: 'power' as const, action: 'on' as const, result: 'success' as const, requestedAt: 't' };
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    expect(await postAutomationCommandAudit(gcdr, 'c1', audit)).toEqual({ ok: false, status: 0 });
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(403, {}));
    expect(await postAutomationCommandAudit(gcdr, 'c1', audit)).toEqual({ ok: false, status: 403 });
    expect(String(f.mock.calls[0][0])).toBe('https://gcdr.test/api/v1/customers/c1/automation/commands');
    expect((f.mock.calls[0][1] as RequestInit).method).toBe('POST');
  });
});

describe('comando na central', () => {
  it('só aceita UUID como central (não deixa montar host arbitrário)', () => {
    expect(buildCentralOnOffUrl(CENTRAL)).toBe(`https://${CENTRAL}.y.myio.com.br/api/OnOff`);
    expect(() => buildCentralOnOffUrl('evil.example.com/x?')).toThrow();
    expect(() => buildCentralOnOffUrl('')).toThrow();
  });

  it('envia { device, status, relatedDevices } e falha quando a central recusa', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(200, {}));
    await sendCentralOnOff({ centralId: CENTRAL, deviceName: 'SW XX_FANCOIL_07', action: 'on' });
    expect(JSON.parse(String((f.mock.calls[0][1] as RequestInit).body))).toEqual({ device: 'SW XX_FANCOIL_07', status: 'on', relatedDevices: [] });
    f.mockResolvedValue(json(500, {}));
    await expect(sendCentralOnOff({ centralId: CENTRAL, deviceName: 'SW XX_FANCOIL_07', action: 'off' })).rejects.toThrow(/500/);
  });
});

describe('painel', () => {
  function mount(opts: { canOperate?: boolean; units?: AutomationUnit[]; send?: ReturnType<typeof vi.fn>; confirm?: boolean; withGcdr?: boolean } = {}) {
    const state = { units: opts.units || buildAutomationUnits([raw('02'), raw('07', { status: 'on' })]) };
    const host = document.createElement('div');
    document.body.appendChild(host);
    const send = opts.send || vi.fn().mockResolvedValue(undefined);
    const onCommand = vi.fn();
    const panel = createAutomationPanel(host, {
      title: 'Automação — Teste',
      canOperate: opts.canOperate,
      pollMs: 0,
      dataSource: { listUnits: async () => state.units.map((u) => ({ ...u })) },
      sendCommand: send,
      confirm: async () => opts.confirm !== false,
      onCommand,
      user: { email: 'op@test' },
      ...(opts.withGcdr ? { gcdr, gcdrCustomerId: 'c1' } : {}),
    });
    return { host, panel, send, onCommand, state };
  }

  it('renderiza cards e resumo; sem permissão fica somente leitura (fail-closed por padrão)', async () => {
    const { host, send } = mount();
    await flush();
    expect(host.querySelectorAll('.myio-auto__card')).toHaveLength(2);
    expect(host.textContent).toContain('Fancoil 07');
    expect(host.textContent).toContain('Somente leitura');
    const switches = Array.from(host.querySelectorAll<HTMLButtonElement>('.myio-auto__switch'));
    expect(switches.every((s) => s.disabled)).toBe(true);
    expect(switches.map((s) => s.getAttribute('aria-checked'))).toEqual(['false', 'true']);
    switches[0].click();
    await flush();
    expect(send).not.toHaveBeenCalled();
  });

  it('com permissão: confirma, envia, audita e espera a central confirmar o estado', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(201, {}));
    const { host, panel, send, onCommand, state } = mount({ canOperate: true, withGcdr: true });
    await flush();
    host.querySelector<HTMLButtonElement>('[data-toggle="XX_FANCOIL_02"]')!.click();
    await flush();
    await flush();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1]).toBe('on');
    expect(onCommand.mock.calls[0][0]).toMatchObject({ action: 'on', result: 'success', target: 'power', centralId: CENTRAL, slaveId: 302, channel: 0, userEmail: 'op@test' });
    expect(String(f.mock.calls[0][0])).toContain('/customers/c1/automation/commands');
    expect(host.textContent).toContain('Aguardando a central confirmar');
    // enquanto aguarda, o switch fica travado
    expect(host.querySelector<HTMLButtonElement>('[data-toggle="XX_FANCOIL_02"]')!.disabled).toBe(true);
    state.units = state.units.map((u) => (u.number === '02' ? { ...u, power: 'on' as const } : u));
    await panel.refresh();
    expect(host.textContent).not.toContain('Aguardando a central confirmar');
    expect(host.querySelector('[data-toggle="XX_FANCOIL_02"]')!.getAttribute('aria-checked')).toBe('true');
    panel.destroy();
  });

  it('cancelar a confirmação não envia nada', async () => {
    const { host, send, onCommand } = mount({ canOperate: true, confirm: false });
    await flush();
    host.querySelector<HTMLButtonElement>('[data-toggle="XX_FANCOIL_07"]')!.click();
    await flush();
    expect(send).not.toHaveBeenCalled();
    expect(onCommand).not.toHaveBeenCalled();
  });

  it('falha no envio aparece no card, é auditada como erro e não muda o estado', async () => {
    const send = vi.fn().mockRejectedValue(new Error('A central respondeu 500'));
    const { host, onCommand } = mount({ canOperate: true, send });
    await flush();
    host.querySelector<HTMLButtonElement>('[data-toggle="XX_FANCOIL_07"]')!.click();
    await flush();
    await flush();
    expect(host.querySelector('.myio-auto__msg--error')?.textContent).toContain('A central respondeu 500');
    expect(onCommand.mock.calls[0][0]).toMatchObject({ action: 'off', result: 'error' });
    expect(host.querySelector('[data-toggle="XX_FANCOIL_07"]')!.getAttribute('aria-checked')).toBe('true');
  });

  it('device sem central não é acionável sem comando injetado; nomes são escapados', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const units = buildAutomationUnits([raw('03', { centralId: null, label: '<img src=x onerror=1>' })]);
    createAutomationPanel(host, { canOperate: true, pollMs: 0, dataSource: { listUnits: async () => units } });
    await flush();
    expect(host.querySelector<HTMLButtonElement>('.myio-auto__switch')!.disabled).toBe(true);
    expect(host.querySelector('img[onerror], img[src="x"]')).toBeNull();
    expect(host.textContent).toContain('<img src=x onerror=1>');
  });

  it('erro na primeira leitura mostra estado de erro; lista vazia mostra orientação', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    createAutomationPanel(host, { pollMs: 0, dataSource: { listUnits: async () => { throw new Error('ThingsBoard 401 ao listar devices'); } } });
    await flush();
    expect(host.textContent).toContain('Não foi possível carregar a automação');
    const host2 = document.createElement('div');
    document.body.appendChild(host2);
    createAutomationPanel(host2, { pollMs: 0, dataSource: { listUnits: async () => [] } });
    await flush();
    expect(host2.textContent).toContain('Nenhum equipamento de automação encontrado');
  });
  it('botão Agendar: só com permissão; chama onOpenSchedule com a unidade; `false` esconde', async () => {
    const mk = (opts: Record<string, unknown>) => {
      const host = document.createElement('div');
      document.body.appendChild(host);
      createAutomationPanel(host, { pollMs: 0, dataSource: { listUnits: async () => buildAutomationUnits([raw('07')]) }, ...opts });
      return host;
    };
    const onOpenSchedule = vi.fn();
    const ro = mk({ onOpenSchedule });
    const rw = mk({ canOperate: true, onOpenSchedule });
    const off = mk({ canOperate: true, onOpenSchedule: false });
    await flush();
    expect(ro.querySelector<HTMLButtonElement>('[data-schedule]')!.disabled).toBe(true);
    expect(off.querySelector('[data-schedule]')).toBeNull();
    const btn = rw.querySelector<HTMLButtonElement>('[data-schedule]')!;
    expect(btn.disabled).toBe(false);
    btn.click();
    expect(onOpenSchedule).toHaveBeenCalledTimes(1);
    expect(onOpenSchedule.mock.calls[0][0]).toMatchObject({ deviceName: 'SW XX_FANCOIL_07' });
  });
  it('menus à esquerda (Gráfico, Relatório, Configurações) chamam o handler; `false` esconde o menu', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const onOpenChart = vi.fn();
    const onOpenSettings = vi.fn();
    createAutomationPanel(host, { pollMs: 0, onOpenChart, onOpenSettings, onOpenReport: false, dataSource: { listUnits: async () => buildAutomationUnits([raw('07')]) } });
    await flush();
    expect(host.querySelector('[data-action="report"]')).toBeNull();
    host.querySelector<HTMLButtonElement>('[data-action="chart"]')!.click();
    host.querySelector<HTMLButtonElement>('[data-action="settings"]')!.click();
    expect(onOpenChart.mock.calls[0][0]).toMatchObject({ deviceName: 'SW XX_FANCOIL_07' });
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});

describe('conexão fraca', () => {
  it('status "bad" da central vira conexão fraca, não "sem informação"', async () => {
    const { normalizeConnection } = await import('../../../src/components/automation-panel/model');
    expect(normalizeConnection('bad')).toBe('weak');
    expect(normalizeConnection('conexao_fraca')).toBe('weak');
    expect(normalizeConnection('online')).toBe('online');
    expect(normalizeConnection('qualquer')).toBe('unknown');
  });
});

describe('desde quando está no estado de conexão', () => {
  it('acha a primeira mudança numa série DESC e marca janela aberta quando não há mudança', async () => {
    const { connectionSinceFromPoints } = await import('../../../src/components/automation-panel/tbAutomation');
    const pts = [
      { ts: 500, value: 'bad' },
      { ts: 400, value: 'weak_connection' },
      { ts: 300, value: 'online' },
    ];
    expect(connectionSinceFromPoints(pts, 3000)).toEqual({ connection: 'weak', sinceTs: 400, open: false });
    expect(connectionSinceFromPoints([{ ts: 9, value: 'online' }, { ts: 8, value: 'online' }], 3000)).toEqual({ connection: 'online', sinceTs: 8, open: true });
    expect(connectionSinceFromPoints([], 3000)).toBeNull();
  });
});

describe('automation search (RFC-0246)', () => {
  it('ignores case and accents and looks at label, device name and identifier', async () => {
    const { matchesAutomationSearch } = await import('../../../src/components/automation-panel/model');
    const u = { label: 'Fancoil Praça Alimentação', deviceName: 'SW STB_FANCOIL_05', identifier: 'FC-L2-05' } as AutomationUnit;
    expect(matchesAutomationSearch(u, '')).toBe(true);
    expect(matchesAutomationSearch(u, 'PRACA alimentacao')).toBe(true);
    expect(matchesAutomationSearch(u, 'stb_fancoil_05')).toBe(true);
    expect(matchesAutomationSearch(u, 'fc-l2')).toBe(true);
    expect(matchesAutomationSearch(u, 'praça 05')).toBe(true);
    expect(matchesAutomationSearch(u, 'fancoil 06')).toBe(false);
    expect(matchesAutomationSearch({ ...u, identifier: undefined } as AutomationUnit, 'fc-l2')).toBe(false);
  });
});

describe('automation annotations (RFC-0246)', () => {
  it('keeps only active annotations of known types, from string or object', async () => {
    const { parseActiveAnnotations } = await import('../../../src/components/automation-panel/model');
    const list = [
      { type: 'pending', text: 'trocar correia', status: 'created', createdBy: { name: 'Ana' } },
      { type: 'observation', text: 'ok', status: 'archived' },
      { type: 'other', text: 'x' },
    ];
    expect(parseActiveAnnotations(JSON.stringify({ annotations: list }))).toEqual([
      { type: 'pending', text: 'trocar correia', createdAt: undefined, createdByName: 'Ana', dueDate: undefined },
    ]);
    expect(parseActiveAnnotations(list)).toHaveLength(1);
    expect(parseActiveAnnotations('not json')).toEqual([]);
    expect(parseActiveAnnotations(null)).toEqual([]);
  });
});

describe('automation card badges (RFC-0246)', () => {
  afterEach(() => {
    for (const k of ['AlarmServiceOrchestrator', 'IncidentServiceOrchestrator', 'WorkOrderServiceOrchestrator', 'TicketServiceOrchestrator', 'MyIOUtils', 'MyIOOrchestrator']) delete (window as any)[k];
  });

  it('reads the dashboard orchestrators with the same gates as the telemetry cards', async () => {
    const { readDashboardBadges, countOpenTicketItems } = await import('../../../src/components/automation-panel/badges');
    const u = { gcdrDeviceId: 'g1', identifier: 'FC-05', ticketsItems: JSON.stringify([{ status: 2 }, { status: 5 }, { status: 6 }]) } as AutomationUnit;
    expect(readDashboardBadges(u)).toEqual({ alarms: 0, incidents: 0, incidentCritical: false, workOrders: 0, tickets: 0 });
    expect(countOpenTicketItems(u.ticketsItems)).toBe(2);

    const w = window as any;
    w.AlarmServiceOrchestrator = { getAlarmCountForDevice: () => 3, getAlarmsForDevice: () => [{ title: 'Device Offline' }, { title: 'Temperatura alta' }, { alarmType: 'connectivity' }] };
    w.IncidentServiceOrchestrator = { getIncidentCountForDevice: () => 2, getIncidentSeverityForDevice: () => 'CRITICAL' };
    w.WorkOrderServiceOrchestrator = { getWorkOrderCountForDevice: () => 1 };
    w.TicketServiceOrchestrator = { getTicketCountForDevice: () => 1 };
    w.MyIOUtils = { currentUserEmail: 'cliente@shopping.com', ticketsEnabled: true };
    // usuário de fora: só alarmes, sem os de dispositivo offline
    expect(readDashboardBadges(u)).toEqual({ alarms: 1, incidents: 0, incidentCritical: false, workOrders: 0, tickets: 0 });

    w.MyIOUtils.currentUserEmail = 'alguem@myio.com.br';
    w.MyIOOrchestrator = { showOfflineAlarms: true };
    expect(readDashboardBadges(u)).toEqual({ alarms: 3, incidents: 2, incidentCritical: true, workOrders: 1, tickets: 2 });
    expect(readDashboardBadges({ ...u, gcdrDeviceId: '' } as AutomationUnit)).toMatchObject({ alarms: 0, incidents: 0, workOrders: 0, tickets: 2 });
  });
});
