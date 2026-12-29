/**
 * RFC-0246 — painel de automação: cards compactos de liga/desliga (fancoils).
 * Ocupa o lugar do TELEMETRY na aba "Automação" do dashboard shopping v-5.2.0.
 */
import { openConfirmDialog } from '../premium-modals/dialog';
import { sendCentralOnOff } from './centralCommand';
import { postAutomationCommandAudit } from './gcdrAutomation';
import { summarizeAutomationUnits } from './model';
import { injectAutomationPanelStyles } from './styles';
import { createThingsboardAutomationSource } from './tbAutomation';
import type {
  AutomationAction,
  AutomationCommandAudit,
  AutomationDataSource,
  AutomationPanelController,
  AutomationPanelParams,
  AutomationUnit,
} from './types';

const FAST_POLL_MS = 3000;

interface CardNote {
  kind: 'pending' | 'warn' | 'error';
  text: string;
  /** Estado que o comando pediu; a nota some quando o estado lido bate com ele. */
  expect?: AutomationAction;
  startedAt?: number;
}

function esc(value: unknown): string {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function uuid(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function isHidden(el: HTMLElement): boolean {
  if (!el.isConnected) return true;
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    if (n.style && n.style.display === 'none') return true;
  }
  return false;
}

const CONNECTION_LABEL = { online: 'Online', offline: 'Offline', waiting: 'Aguardando', unknown: 'Sem informação' } as const;
const MODE_LABEL = { auto: 'Automático', manual: 'Manual', unknown: '' } as const;
const POWER_LABEL = { on: 'Ligado', off: 'Desligado', unknown: 'Estado desconhecido' } as const;

export function createAutomationPanel(container: HTMLElement, params: AutomationPanelParams = {}): AutomationPanelController {
  if (!container) throw new Error('createAutomationPanel: container obrigatório');
  injectAutomationPanelStyles(container.ownerDocument || document);

  const source: AutomationDataSource | null = params.dataSource || (params.tb ? createThingsboardAutomationSource(params.tb) : null);
  const pollMs = params.pollMs ?? 15000;
  const confirmTimeoutMs = params.confirmTimeoutMs ?? 30000;

  let canOperate = params.canOperate === true;
  let theme: 'light' | 'dark' = params.theme === 'dark' ? 'dark' : 'light';
  let units: AutomationUnit[] = [];
  let loadState: 'loading' | 'ready' | 'error' = 'loading';
  let loadError = '';
  let lastUpdate: Date | null = null;
  let refreshing = false;
  let destroyed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const notes = new Map<string, CardNote>();
  const busy = new Set<string>();

  const root = document.createElement('section');
  root.className = 'myio-auto';
  root.setAttribute('aria-label', params.title || 'Automação');
  container.appendChild(root);

  function hasPending(): boolean {
    for (const n of notes.values()) if (n.kind === 'pending') return true;
    return false;
  }

  function schedule(): void {
    if (timer) clearTimeout(timer);
    timer = null;
    if (destroyed) return;
    const ms = hasPending() ? FAST_POLL_MS : pollMs;
    if (!ms) return;
    timer = setTimeout(() => {
      if (isHidden(root) && !hasPending()) return schedule();
      void refresh();
    }, ms);
  }

  function settleNotes(): void {
    const now = Date.now();
    for (const u of units) {
      const n = notes.get(u.key);
      if (!n || n.kind !== 'pending' || !n.expect) continue;
      if (u.power === n.expect) notes.delete(u.key);
      else if (now - (n.startedAt || now) > confirmTimeoutMs) {
        notes.set(u.key, { kind: 'warn', text: 'A central aceitou o comando, mas o novo estado ainda não foi confirmado.' });
      }
    }
  }

  function cardHtml(u: AutomationUnit): string {
    const note = notes.get(u.key);
    const pending = note?.kind === 'pending';
    const on = u.power === 'on';
    const commandable = !!u.centralId || typeof params.sendCommand === 'function';
    const disabled = !canOperate || pending || busy.has(u.key) || !commandable;
    const why = !canOperate
      ? 'Seu usuário não tem permissão para acionar'
      : !commandable
        ? 'Device sem central configurada'
        : on
          ? `Desligar ${u.label}`
          : `Ligar ${u.label}`;
    const cls = ['myio-auto__card', on ? 'myio-auto__card--on' : '', u.connection === 'offline' ? 'myio-auto__card--offline' : ''].filter(Boolean).join(' ');
    return `<article class="${cls}" data-key="${esc(u.key)}">
      <div class="myio-auto__card-top">
        <div class="myio-auto__icon" aria-hidden="true">❄️</div>
        <div>
          <div class="myio-auto__name">${esc(u.label)}</div>
          <div class="myio-auto__device">${esc(u.deviceName)}</div>
        </div>
      </div>
      <div class="myio-auto__chips">
        <span class="myio-auto__chip myio-auto__chip--${u.connection}"><i></i>${CONNECTION_LABEL[u.connection]}</span>
        ${u.mode !== 'unknown' ? `<span class="myio-auto__chip myio-auto__chip--${u.mode}">${MODE_LABEL[u.mode]}</span>` : ''}
      </div>
      ${note ? `<div class="myio-auto__msg myio-auto__msg--${note.kind}" role="status">${esc(note.text)}</div>` : ''}
      <div class="myio-auto__row">
        <span class="myio-auto__power">${POWER_LABEL[u.power]}</span>
        <button type="button" class="myio-auto__switch" role="switch" aria-checked="${on}" aria-label="${esc(why)}" title="${esc(why)}" data-toggle="${esc(u.key)}"${disabled ? ' disabled' : ''}></button>
      </div>
    </article>`;
  }

  function render(): void {
    if (destroyed) return;
    root.className = 'myio-auto' + (theme === 'dark' ? ' myio-auto--dark' : '');
    if (params.accentColor && /^#[0-9a-f]{3,8}$/i.test(params.accentColor)) root.style.setProperty('--auto-accent', params.accentColor);
    const s = summarizeAutomationUnits(units);
    let body: string;
    if (loadState === 'loading') body = '<div class="myio-auto__state"><strong>Carregando equipamentos…</strong></div>';
    else if (loadState === 'error') body = `<div class="myio-auto__state"><strong>Não foi possível carregar a automação</strong>${esc(loadError)}</div>`;
    else if (!units.length) body = '<div class="myio-auto__state"><strong>Nenhum equipamento de automação encontrado</strong>Os equipamentos aparecem aqui quando seguem o padrão de nome SW &lt;prefixo&gt;_FANCOIL_&lt;número&gt;.</div>';
    else body = `<div class="myio-auto__grid">${units.map(cardHtml).join('')}</div>`;
    root.innerHTML = `
      <header class="myio-auto__head">
        <h2 class="myio-auto__title"><span class="myio-auto__title-bar"></span>${esc(params.title || 'Automação')}</h2>
        <div class="myio-auto__stats">
          <span class="myio-auto__stat"><b>${s.total}</b> equipamentos</span>
          <span class="myio-auto__stat myio-auto__stat--on"><b>${s.on}</b> ligados</span>
          <span class="myio-auto__stat"><b>${s.off}</b> desligados</span>
          ${s.offline ? `<span class="myio-auto__stat myio-auto__stat--bad"><b>${s.offline}</b> offline</span>` : ''}
        </div>
        <button type="button" class="myio-auto__refresh" data-refresh${refreshing ? ' disabled' : ''}>${refreshing ? 'Atualizando…' : 'Atualizar'}</button>
      </header>
      ${canOperate ? '' : '<div class="myio-auto__note myio-auto__note--readonly">Somente leitura: seu usuário não tem permissão para ligar ou desligar equipamentos.</div>'}
      <div class="myio-auto__body">${body}</div>
      <footer class="myio-auto__foot">${lastUpdate ? `Atualizado às ${esc(lastUpdate.toLocaleTimeString('pt-BR'))}` : 'Aguardando a primeira leitura'}</footer>`;
  }

  async function refresh(): Promise<void> {
    if (destroyed || refreshing) return;
    if (!source) {
      loadState = 'error';
      loadError = 'Fonte de dados não configurada.';
      render();
      return;
    }
    refreshing = true;
    if (loadState !== 'loading') render();
    try {
      units = await source.listUnits();
      loadState = 'ready';
      loadError = '';
      lastUpdate = new Date();
      settleNotes();
    } catch (err) {
      // Mantém os cards da última leitura boa; só vira tela de erro se nunca carregou.
      if (!units.length) {
        loadState = 'error';
        loadError = (err as Error)?.message || 'Erro ao consultar o ThingsBoard.';
      }
      params.onError?.(err);
    } finally {
      refreshing = false;
      render();
      schedule();
    }
  }

  async function defaultConfirm(u: AutomationUnit, action: AutomationAction): Promise<boolean> {
    const verb = action === 'on' ? 'Ligar' : 'Desligar';
    const extra = u.mode === 'manual' ? '\n\nA chave do equipamento está em Manual: o comando pode não ter efeito.' : '';
    const picked = await openConfirmDialog({
      title: `${verb} ${u.label}?`,
      message: `O comando será enviado agora para ${u.deviceName}.${extra}`,
      theme,
      buttons: [
        { label: 'Cancelar', value: 'cancel', variant: 'secondary' },
        { label: verb, value: 'ok', variant: action === 'on' ? 'success' : 'danger', autoFocus: true },
      ],
    });
    return picked === 'ok';
  }

  function audit(u: AutomationUnit, action: AutomationAction, requestedAt: string, error: string | null): void {
    if (!u.centralId || u.slaveId == null) return;
    const record: AutomationCommandAudit = {
      commandId: uuid(),
      centralId: u.centralId,
      slaveId: u.slaveId,
      channel: u.channel,
      target: 'power',
      action,
      result: error ? 'error' : 'success',
      requestedAt,
      deviceName: u.deviceName,
      tbDeviceId: u.tbDeviceId,
    };
    if (error) record.errorMessage = error.slice(0, 300);
    if (params.user?.email) record.userEmail = params.user.email;
    if (params.user?.id) record.userId = params.user.id;
    try {
      params.onCommand?.(record);
    } catch (_e) {
      /* callback do integrador não pode quebrar o painel */
    }
    if (params.gcdr && params.gcdrCustomerId) void postAutomationCommandAudit(params.gcdr, params.gcdrCustomerId, record);
  }

  async function toggle(key: string): Promise<void> {
    const u = units.find((x) => x.key === key);
    if (!u || !canOperate || busy.has(key) || notes.get(key)?.kind === 'pending') return;
    const action: AutomationAction = u.power === 'on' ? 'off' : 'on';
    busy.add(key);
    try {
      const ok = await (params.confirm ? params.confirm(u, action) : defaultConfirm(u, action));
      if (!ok || destroyed) return;
      const requestedAt = new Date().toISOString();
      notes.set(key, { kind: 'pending', text: action === 'on' ? 'Enviando comando para ligar…' : 'Enviando comando para desligar…', startedAt: Date.now() });
      render();
      try {
        if (params.sendCommand) await params.sendCommand(u, action);
        else await sendCentralOnOff({ centralId: u.centralId || '', deviceName: u.deviceName, action });
      } catch (err) {
        const message = (err as Error)?.message || 'Falha ao enviar o comando';
        notes.set(key, { kind: 'error', text: `Comando não enviado: ${message}.` });
        audit(u, action, requestedAt, message);
        params.onError?.(err);
        return;
      }
      audit(u, action, requestedAt, null);
      notes.set(key, { kind: 'pending', text: 'Comando enviado. Aguardando a central confirmar…', expect: action, startedAt: Date.now() });
    } finally {
      busy.delete(key);
      if (!destroyed) {
        render();
        schedule();
      }
    }
  }

  function onClick(ev: Event): void {
    const target = ev.target as HTMLElement | null;
    const sw = target?.closest?.('[data-toggle]') as HTMLElement | null;
    if (sw && root.contains(sw)) {
      void toggle(sw.getAttribute('data-toggle') || '');
      return;
    }
    if (target?.closest?.('[data-refresh]')) void refresh();
  }
  root.addEventListener('click', onClick);

  render();
  void refresh();

  return {
    refresh,
    setCanOperate(value: boolean) {
      canOperate = value === true;
      render();
    },
    setTheme(value: 'light' | 'dark') {
      theme = value === 'dark' ? 'dark' : 'light';
      render();
    },
    getUnits: () => units.slice(),
    destroy() {
      destroyed = true;
      if (timer) clearTimeout(timer);
      timer = null;
      root.removeEventListener('click', onClick);
      root.remove();
    },
  };
}
