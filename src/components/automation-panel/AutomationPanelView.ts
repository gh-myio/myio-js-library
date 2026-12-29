/**
 * RFC-0246 — painel de automação: cards compactos de liga/desliga (fancoils).
 * Ocupa o lugar do TELEMETRY na aba "Automação" do dashboard shopping v-5.2.0.
 */
import { openConfirmDialog, openGenericModal } from '../premium-modals/dialog';
import { sendCentralOnOff } from './centralCommand';
import { openOnOffDeviceModal } from '../premium-modals/on-off-device';
import { openDashboardPopupReportOnOff } from '../premium-modals/report-device-on-off';
import { getDeviceIcon } from '../../utils/devices/deviceIcons';
import { InfoTooltip } from '../../utils/tooltips/InfoTooltip';
import { postAutomationCommandAudit } from './gcdrAutomation';
import { AUTOMATION_BADGE_EVENTS, readDashboardBadges } from './badges';
import { matchesAutomationSearch, summarizeAutomationUnits } from './model';
import { injectAutomationPanelStyles } from './styles';
import { createThingsboardAutomationSource, fetchConnectionSince, type AutomationConnectionSince } from './tbAutomation';
import type {
  AutomationAction,
  AutomationAnnotationType,
  AutomationCommandAudit,
  AutomationDataSource,
  AutomationPanelController,
  AutomationPanelParams,
  AutomationUnit,
} from './types';

const FAST_POLL_MS = 3000;

// Mesma ordem, cores e ícones do badge de anotações dos cards de telemetria (RFC-0105).
const ANNOTATION_ORDER: AutomationAnnotationType[] = ['pending', 'maintenance', 'activity', 'observation'];
const ANNOTATION_CONFIG: Record<AutomationAnnotationType, { color: string; icon: string; label: string }> = {
  pending: { color: '#d63031', icon: '⚠️', label: 'Pendência' },
  maintenance: { color: '#e17055', icon: '🔧', label: 'Manutenção' },
  activity: { color: '#00b894', icon: '✓', label: 'Atividade' },
  observation: { color: '#0984e3', icon: '📝', label: 'Observação' },
};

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

const CONNECTION_LABEL = { online: 'Online', offline: 'Offline', waiting: 'Aguardando', weak: 'Conexão fraca', unknown: 'Sem dados' } as const;
const MODE_LABEL = { auto: 'Automático', manual: 'Manual', unknown: '' } as const;
const POWER_LABEL = { on: 'ON', off: 'OFF', unknown: '—' } as const;
/** Chave do filtro de conexão do topo: "aguardando" conta junto com "sem dados". */
const connFilterKey = (c: AutomationUnit['connection']): string => 'c:' + (c === 'waiting' || c === 'unknown' ? 'noData' : c);
const pad2 = (n: number): string => String(n).padStart(2, '0');
const fmtDateTime = (ts: number): string => {
  const d = new Date(ts);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
};
/** Perfil usado para ícone e rótulos dos modais de detalhe. */
const DEVICE_PROFILE = 'FANCOIL';

export function createAutomationPanel(container: HTMLElement, params: AutomationPanelParams = {}): AutomationPanelController {
  if (!container) throw new Error('createAutomationPanel: container obrigatório');
  injectAutomationPanelStyles(container.ownerDocument || document);

  const source: AutomationDataSource | null = params.dataSource || (params.tb ? createThingsboardAutomationSource(params.tb) : null);
  const pollMs = params.pollMs ?? 15000;
  const confirmTimeoutMs = params.confirmTimeoutMs ?? 30000;

  let canOperate = params.canOperate === true;
  let theme: 'light' | 'dark' = params.theme === 'dark' ? 'dark' : 'light';
  let units: AutomationUnit[] = [];
  /** Contadores do topo desmarcados pelo usuário (ex.: 'c:online', 'p:off'). */
  const hiddenFilters = new Set<string>();
  let search = '';
  const since = new Map<string, AutomationConnectionSince>();
  const sinceBusy = new Set<string>();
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

  function sinceText(u: AutomationUnit): string {
    const s = since.get(u.key);
    if (!s || s.connection !== u.connection) return '';
    return s.open ? `${CONNECTION_LABEL[u.connection]} há mais de 7 dias` : `${CONNECTION_LABEL[u.connection]} desde ${fmtDateTime(s.sinceTs)}`;
  }

  /** Lê "desde quando" só para quem ainda não tem ou mudou de estado; atualiza o rodapé do card sem redesenhar. */
  async function loadSince(): Promise<void> {
    const tb = params.tb;
    if (!tb || params.dataSource) return;
    const todo = units.filter((u) => u.tbDeviceId && since.get(u.key)?.connection !== u.connection && !sinceBusy.has(u.key));
    await Promise.all(
      todo.map(async (u) => {
        sinceBusy.add(u.key);
        try {
          const s = await fetchConnectionSince(tb, u.tbDeviceId);
          if (s) since.set(u.key, s);
        } catch {
          /* rodapé fica vazio; o card continua funcionando */
        } finally {
          sinceBusy.delete(u.key);
        }
      })
    );
    if (destroyed) return;
    for (const u of units) {
      const el = root.querySelector(`[data-since="${u.key.replace(/"/g, '')}"]`);
      if (el) el.textContent = sinceText(u);
    }
  }

  function isVisible(u: AutomationUnit): boolean {
    return !hiddenFilters.has(connFilterKey(u.connection)) && !hiddenFilters.has('p:' + u.power) && matchesAutomationSearch(u, search);
  }

  function badgesHtml(u: AutomationUnit): string {
    const list = u.annotations || [];
    const b = params.getBadges === false ? null : (params.getBadges || readDashboardBadges)(u);
    const cap = (n: number): string => (n > 99 ? '99+' : String(n));
    const pl = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
    const sys = (kind: string, n: number | undefined, tip: string, icon: string, style = ''): string =>
      n && n > 0 ? `<span class="myio-auto__annot myio-auto__annot--${kind}"${style ? ` style="${style}"` : ''} title="${tip}" aria-label="${tip}">${icon}<b>${cap(n)}</b></span>` : '';
    const svg = (body: string, fill: boolean): string =>
      `<svg viewBox="0 0 24 24" width="12" height="12" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${body}</svg>`;
    const system = b
      ? sys('alarm', b.alarms, pl(b.alarms || 0, 'alarme ativo', 'alarmes ativos'), svg('<path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6V11c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/>', true)) +
        sys('incident', b.incidents, pl(b.incidents || 0, 'incidente aberto', 'incidentes abertos'), svg('<path d="M12 2L1 21h22L12 2z"/>', true), b.incidentCritical ? 'background:#dc2626' : '') +
        sys('wo', b.workOrders, pl(b.workOrders || 0, 'OS em aberto', 'OSs em aberto'), svg('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>', false)) +
        sys('ticket', b.tickets, pl(b.tickets || 0, 'chamado aberto', 'chamados abertos'), svg('<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z"/><path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>', false))
      : '';
    if (!list.length && !system) return '';
    const badges = ANNOTATION_ORDER.map((type) => {
      const n = list.filter((a) => a.type === type).length;
      if (!n) return '';
      const cfg = ANNOTATION_CONFIG[type];
      return `<span class="myio-auto__annot" style="background:${cfg.color}" data-annot="${type}" data-annot-key="${esc(u.key)}" aria-label="${n} ${cfg.label}"><span>${cfg.icon}</span><b>${n}</b></span>`;
    }).join('');
    // Como nos cards de telemetria: anotações na lateral direita, os demais na esquerda.
    return (system ? `<div class="myio-auto__annots myio-auto__annots--left">${system}</div>` : '') + (list.length ? `<div class="myio-auto__annots myio-auto__annots--right">${badges}</div>` : '');
  }

  function annotationTooltip(u: AutomationUnit, type: AutomationAnnotationType): string {
    const cfg = ANNOTATION_CONFIG[type];
    const list = (u.annotations || []).filter((a) => a.type === type);
    const now = Date.now();
    const overdue = list.filter((a) => a.dueDate && new Date(a.dueDate).getTime() < now).length;
    const day = (v?: string): string => (v ? new Date(v).toLocaleDateString('pt-BR') : '');
    const rows = list
      .slice(0, 5)
      .map(
        (a) => `<div class="myio-info-tooltip__row" style="flex-direction:column;align-items:flex-start;gap:4px;padding:8px 0;border-bottom:1px solid #f1f5f9;">
          <div style="font-weight:500;color:#1a1a2e;font-size:12px;line-height:1.4;">"${esc(a.text)}"</div>
          <div style="font-size:10px;color:#868e96;">${esc(a.createdByName || 'N/A')}${a.createdAt ? ` • ${day(a.createdAt)}` : ''}${a.dueDate ? ` • Vence: ${day(a.dueDate)}` : ''}</div>
        </div>`
      )
      .join('');
    return `<div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${cfg.color};"></span> ${cfg.label} (${list.length})</div>
      ${overdue ? `<div style="color:#d63031;padding:8px 12px;background:#fff5f5;border-radius:6px;margin-bottom:12px;font-size:11px;font-weight:500;">⚠️ ${overdue} anotação(ões) vencida(s)</div>` : ''}
      ${rows}
      ${list.length > 5 ? `<div style="font-size:11px;color:#6c757d;margin-top:8px;text-align:center;">+ ${list.length - 5} mais...</div>` : ''}
    </div>`;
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
    const canSchedule = canOperate && !!u.tbDeviceId;
    const schedWhy = canOperate ? `Agendamentos de ${u.label}` : 'Seu usuário não tem permissão para agendar';
    const scheduleBtn =
      params.onOpenSchedule === false
        ? ''
        : `<button type="button" class="myio-auto__action myio-auto__action--sched" data-schedule="${esc(u.key)}" aria-label="${esc(schedWhy)}" title="${canOperate ? 'Agendamentos' : esc(schedWhy)}"${canSchedule ? '' : ' disabled'}>🗓️</button>`;
    const cls = ['myio-auto__card', on ? 'myio-auto__card--on' : '', `myio-auto__card--conn-${u.connection}`].filter(Boolean).join(' ');
    const tip = `${u.label} (${u.deviceName}) - ${CONNECTION_LABEL[u.connection]}`;
    const powerTip = u.power === 'unknown' ? 'Estado desconhecido' : u.connection === 'offline' ? 'Último estado conhecido: o equipamento está offline' : '';
    const act = (kind: 'chart' | 'report' | 'settings', label: string, img: string, handler: unknown): string =>
      handler === false || !u.tbDeviceId
        ? ''
        : `<button type="button" class="myio-auto__action" data-action="${kind}" data-key="${esc(u.key)}" title="${label}" aria-label="${label} de ${esc(u.label)}"><img alt="" src="https://dashboard.myio-bas.com/api/images/public/${img}"/></button>`;
    const actions =
      act('chart', 'Gráfico', 'TAVXE0sTbCZylwGsMF9lIWdllBB3iFtS', params.onOpenChart) +
      act('report', 'Relatório', 'd9XuQwMYQCG2otvtNSlqUHGavGaSSpz4', params.onOpenReport) +
      act('settings', 'Configurações', '5n9tze6vED2uwIs5VvJxGzNNZ9eV4yoz', params.onOpenSettings) +
      scheduleBtn;
    return `<article class="${cls}${actions ? ' myio-auto__card--actions' : ''}" data-key="${esc(u.key)}" data-connection="${u.connection}" title="${esc(tip)}">
      ${actions ? `<div class="myio-auto__actions">${actions}</div>` : ''}
      ${badgesHtml(u)}
      ${u.mode !== 'unknown' ? `<span class="myio-auto__mode myio-auto__mode--${u.mode}" title="${MODE_LABEL[u.mode]}" aria-label="Modo ${MODE_LABEL[u.mode]}">${u.mode === 'manual' ? 'M' : 'A'}</span>` : ''}
      <div class="myio-auto__card-top">
        <div class="myio-auto__name">${esc(u.label)}</div>
        <div class="myio-auto__device">${esc(u.deviceName)}</div>
        <div class="myio-auto__icon" aria-hidden="true"><img alt="" src="${esc(getDeviceIcon(DEVICE_PROFILE))}"/></div>
      </div>
      ${note ? `<div class="myio-auto__msg myio-auto__msg--${note.kind}" role="status">${esc(note.text)}</div>` : ''}
      <div class="myio-auto__row">
        <button type="button" class="myio-auto__switch" role="switch" aria-checked="${on}" aria-label="${esc(why)}" title="${esc(why)}" data-toggle="${esc(u.key)}"${disabled ? ' disabled' : ''}></button>
        <span class="myio-auto__power" title="${powerTip}">${POWER_LABEL[u.power]}</span>
      </div>
      <div class="myio-auto__since" data-since="${esc(u.key)}">${esc(sinceText(u))}</div>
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
    else {
      const shown = units.filter(isVisible);
      body = shown.length
        ? `<div class="myio-auto__grid">${shown.map(cardHtml).join('')}</div>`
        : `<div class="myio-auto__state"><strong>Nenhum equipamento com os filtros atuais</strong>${search.trim() ? 'Limpe a busca ou clique' : 'Clique'} nos contadores tracejados do topo para voltar a exibir.</div>`;
    }
    const stat = (key: string, cls: string, n: number, label: string): string => {
      const off = hiddenFilters.has(key);
      return `<button type="button" class="myio-auto__stat myio-auto__stat--filter ${cls}${off ? ' is-off' : ''}" data-filter="${key}" aria-pressed="${!off}" title="${off ? 'Clique para exibir' : 'Clique para ocultar'}"><b>${n}</b> ${label}</button>`;
    };
    // O painel é redesenhado inteiro: preserva foco e cursor do campo de busca.
    const prev = root.querySelector('[data-search]') as HTMLInputElement | null;
    const hadFocus = !!prev && (prev.getRootNode() as Document | ShadowRoot).activeElement === prev;
    const caret = hadFocus ? [prev!.selectionStart, prev!.selectionEnd] : null;
    root.innerHTML = `
      <header class="myio-auto__head">
        <div class="myio-auto__title" role="heading" aria-level="2">${esc(params.title || 'Automação')}</div>
        <input type="search" class="myio-auto__search" data-search value="${esc(search)}" placeholder="Buscar equipamento…" aria-label="Buscar por etiqueta, nome ou identificador" title="Busca por etiqueta, nome do device ou identificador" autocomplete="off" spellcheck="false"/>
        <div class="myio-auto__stats">
          <span class="myio-auto__stat"><b>${s.total}</b> equipamentos</span>
          ${stat('p:on', 'myio-auto__stat--on', s.on, 'ON')}
          ${stat('p:off', '', s.off, 'OFF')}
          <span class="myio-auto__stat-sep" aria-hidden="true"></span>
          ${stat('c:online', 'myio-auto__stat--online', s.online, 'online')}
          ${s.weak || hiddenFilters.has('c:weak') ? stat('c:weak', 'myio-auto__stat--weak', s.weak, 'conexão fraca') : ''}
          ${s.offline || hiddenFilters.has('c:offline') ? stat('c:offline', 'myio-auto__stat--bad', s.offline, 'offline') : ''}
          ${s.noData || hiddenFilters.has('c:noData') ? stat('c:noData', '', s.noData, 'sem dados') : ''}
        </div>
        ${pollMs ? `<span class="myio-auto__live" title="Atualização automática a cada ${Math.round(pollMs / 1000)} s"><i></i>Ao vivo</span>` : ''}
        <button type="button" class="myio-auto__help" data-help title="Como funciona este painel" aria-label="Como funciona este painel">?</button>
        <button type="button" class="myio-auto__refresh" data-refresh${refreshing ? ' disabled' : ''}>${refreshing ? 'Atualizando…' : 'Atualizar'}</button>
      </header>
      ${canOperate ? '' : '<div class="myio-auto__note myio-auto__note--readonly">Somente leitura: seu usuário não tem permissão para ligar ou desligar equipamentos.</div>'}
      <div class="myio-auto__body">${body}</div>
      <footer class="myio-auto__foot">${lastUpdate ? `Atualizado às ${esc(lastUpdate.toLocaleTimeString('pt-BR'))}${pollMs ? ` · atualização automática a cada ${Math.round(pollMs / 1000)} s` : ''}` : 'Aguardando a primeira leitura'}</footer>`;
    if (hadFocus) {
      const next = root.querySelector('[data-search]') as HTMLInputElement | null;
      if (next) {
        next.focus({ preventScroll: true });
        try {
          next.setSelectionRange(caret![0] ?? search.length, caret![1] ?? search.length);
        } catch {
          /* type=search sem suporte a seleção */
        }
      }
    }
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
      void loadSince();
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

  function openHelp(): void {
    const secs = pollMs ? Math.round(pollMs / 1000) : 0;
    const tag = (bg: string, fg: string, text: string): string => `<span class="tag" style="background:${bg};color:${fg}">${text}</span>`;
    openGenericModal({
      title: 'Como funciona o painel de Automação',
      icon: '🎛️',
      theme,
      width: 600,
      bodyHtml: `<div class="myio-auto-help">
        <h4>O que cada card mostra</h4>
        <ul>
          <li>A <b>borda do card</b> indica a comunicação do equipamento com a central: ${tag('#e0edff', '#1d4ed8', 'azul = online')} ${tag('#fdf1dc', '#b45309', 'laranja piscando devagar = conexão fraca')} ${tag('#fbe6e3', '#c0392b', 'vermelha piscando = offline')} ${tag('#eef0f4', '#6b7385', 'cinza tracejada = sem dados')}</li>
          <li><b>Conexão fraca</b>: o equipamento responde, mas com sinal de rádio ruim; um comando pode demorar ou precisar ser repetido.</li>
          <li>O <b>rodapé do card</b> mostra desde quando o equipamento está nesse estado de conexão.</li>
          <li><b>ON / OFF</b>: estado da saída que liga o equipamento. Com o equipamento offline, é o último estado conhecido.</li>
          <li>${tag('#fdf1dc', '#b45309', 'M')} no canto do card = Manual: a chave seletora no painel elétrico do equipamento está em Manual: quem manda é a chave local, e o comando enviado daqui pode não ter efeito.</li>
          <li>${tag('#dcfce7', '#15803d', 'A')} = Automático: a chave está em Automático: o equipamento obedece aos comandos e agendamentos deste painel.</li>
        </ul>
        <h4>Contadores do topo</h4>
        <ul>
          <li>Clique em um contador (ON, OFF, online, conexão fraca, offline) para ocultar aquele grupo de cards; ele fica tracejado. Clique de novo para exibir.</li>
        </ul>
        <h4>Ligar e desligar</h4>
        <ul>
          <li>Use o botão deslizante à direita do card (para cima = ON). O painel pede confirmação antes de enviar.</li>
          <li>O comando vai para a central e o card mostra "aguardando" até o estado ser confirmado.</li>
          <li>Sem permissão de operação, o painel fica somente leitura.</li>
        </ul>
        <h4>Ícones à esquerda</h4>
        <ul>
          <li><b>Gráfico</b>: tempo de uso no período.</li>
          <li><b>Relatório</b>: tempo ON e OFF, acionamentos e lista de eventos, com exportação.</li>
          <li><b>Configurações</b>: dados do equipamento.</li>
          <li><b>Agendamentos</b>: horários para ligar e desligar por dia da semana.</li>
        </ul>
        <h4>Atualização</h4>
        <ul>
          <li>${secs ? `O selo <b>Ao vivo</b> indica atualização automática a cada ${secs} segundos.` : 'A atualização automática está desligada neste painel.'}</li>
          <li>O botão <b>Atualizar</b> força uma nova leitura na hora.</li>
        </ul>
      </div>`,
      buttons: [{ label: 'Entendi', value: 'ok', variant: 'primary', autoFocus: true }],
    });
  }

  function libVersion(): string | undefined {
    const lib = (globalThis as { MyIOLibrary?: { version?: string } }).MyIOLibrary;
    return lib?.version;
  }

  async function defaultConfirm(u: AutomationUnit, action: AutomationAction): Promise<boolean> {
    const verb = action === 'on' ? 'Ligar' : 'Desligar';
    const picked = await openConfirmDialog({
      title: `${verb} ${u.label}?`,
      message: `O comando de ${action === 'on' ? 'LIGAR' : 'DESLIGAR'} será enviado agora.`,
      theme,
      width: 480,
      footer: { customerName: params.customerName || '', libVersion: libVersion() },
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

  function openSchedule(key: string): void {
    const u = units.find((x) => x.key === key);
    if (!u || !canOperate || !u.tbDeviceId || params.onOpenSchedule === false) return;
    if (typeof params.onOpenSchedule === 'function') {
      params.onOpenSchedule(u);
      return;
    }
    openDetails(u, 'schedule');
  }

  function openAction(kind: string, key: string): void {
    const u = units.find((x) => x.key === key);
    if (!u || !u.tbDeviceId) return;
    const handler = kind === 'chart' ? params.onOpenChart : kind === 'report' ? params.onOpenReport : params.onOpenSettings;
    if (handler === false) return;
    if (typeof handler === 'function') {
      handler(u);
      return;
    }
    if (kind === 'chart') {
      openDetails(u, 'chart');
      return;
    }
    if (kind === 'report') {
      try {
        openDashboardPopupReportOnOff({
          deviceId: u.tbDeviceId,
          label: u.label,
          deviceName: u.deviceName,
          deviceProfile: DEVICE_PROFILE,
          customerName: params.customerName || '',
          getJwt: () => params.tb?.getJwt() || '',
          tbBaseUrl: params.tb?.baseUrl || '',
          ui: { theme },
        });
      } catch (err) {
        params.onError?.(err);
      }
      return;
    }
    // Resolvido em runtime: importar o modal de configurações aqui criaria um ciclo de módulos.
    const openSettings = (globalThis as { MyIOLibrary?: { openDashboardPopupSettings?: (p: unknown) => unknown } }).MyIOLibrary?.openDashboardPopupSettings;
    if (typeof openSettings !== 'function') {
      params.onError?.(new Error('Modal de configurações indisponível'));
      return;
    }
    try {
      void openSettings({
        deviceId: u.tbDeviceId,
        label: u.label,
        jwtToken: params.tb?.getJwt() || '',
        api: { tbBaseUrl: params.tb?.baseUrl || '' },
        domain: 'energy',
        deviceType: DEVICE_PROFILE,
        deviceProfile: DEVICE_PROFILE,
        customerName: params.customerName || '',
        singleCustomer: true,
        deviceName: u.deviceName,
        hidePowerLimits: true,
        connectionData: { centralName: params.customerName || '', deviceStatus: u.connection === 'online' ? 'power_on' : 'power_off' },
        ui: { title: `Configurações - ${u.label}`, width: 900 },
      });
    } catch (err) {
      params.onError?.(err);
    }
  }

  function openDetails(u: AutomationUnit, view: 'chart' | 'schedule'): void {
    try {
      openOnOffDeviceModal(
        {
          id: u.tbDeviceId,
          entityId: u.tbDeviceId,
          label: u.label,
          name: u.deviceName,
          deviceType: DEVICE_PROFILE,
          deviceProfile: DEVICE_PROFILE,
          status: u.connection === 'online' ? 'online' : u.connection === 'offline' ? 'offline' : 'unknown',
          statusValue: u.power === 'unknown' ? null : u.power,
          statusTs: u.lastStatusTs ?? null,
        },
        {
          deviceType: 'generic',
          initialView: view,
          premiumChrome: true,
          themeMode: theme,
          jwtToken: params.tb?.getJwt() || '',
          tbBaseUrl: params.tb?.baseUrl || '',
          centralId: u.centralId || '',
          entityName: u.deviceName,
          customerName: params.customerName || '',
          onStateChange: () => void refresh(),
          onClose: () => void refresh(),
        }
      );
    } catch (err) {
      params.onError?.(err);
    }
  }

  function onClick(ev: Event): void {
    const target = ev.target as HTMLElement | null;
    const actBtn = target?.closest?.('[data-action]') as HTMLElement | null;
    if (actBtn && root.contains(actBtn)) {
      openAction(actBtn.getAttribute('data-action') || '', actBtn.getAttribute('data-key') || '');
      return;
    }
    const sched = target?.closest?.('[data-schedule]') as HTMLElement | null;
    if (sched && root.contains(sched)) {
      openSchedule(sched.getAttribute('data-schedule') || '');
      return;
    }
    const sw = target?.closest?.('[data-toggle]') as HTMLElement | null;
    if (sw && root.contains(sw)) {
      void toggle(sw.getAttribute('data-toggle') || '');
      return;
    }
    const filter = target?.closest?.('[data-filter]') as HTMLElement | null;
    if (filter && root.contains(filter)) {
      const key = filter.getAttribute('data-filter') || '';
      if (hiddenFilters.has(key)) hiddenFilters.delete(key);
      else hiddenFilters.add(key);
      render();
      return;
    }
    if (target?.closest?.('[data-help]')) return openHelp();
    if (target?.closest?.('[data-refresh]')) void refresh();
  }
  root.addEventListener('click', onClick);
  function onInput(ev: Event): void {
    const el = ev.target as HTMLInputElement | null;
    if (!el?.matches?.('[data-search]')) return;
    search = el.value;
    render();
  }
  root.addEventListener('input', onInput);
  function onHover(ev: Event): void {
    const badge = (ev.target as HTMLElement | null)?.closest?.('[data-annot]') as HTMLElement | null;
    if (!badge || !root.contains(badge)) return;
    if (ev.type === 'mouseout') {
      if (!badge.contains((ev as MouseEvent).relatedTarget as Node | null)) InfoTooltip.startDelayedHide();
      return;
    }
    if (badge.contains((ev as MouseEvent).relatedTarget as Node | null)) return;
    const u = units.find((x) => x.key === badge.getAttribute('data-annot-key'));
    const type = badge.getAttribute('data-annot') as AutomationAnnotationType;
    if (!u || !ANNOTATION_CONFIG[type]) return;
    InfoTooltip.show(badge, { icon: ANNOTATION_CONFIG[type].icon, title: `${ANNOTATION_CONFIG[type].label} - ${u.label}`, content: annotationTooltip(u, type) });
  }
  root.addEventListener('mouseover', onHover);
  root.addEventListener('mouseout', onHover);
  // Contagens dos badges mudam por eventos do dashboard (alarmes, incidentes, chamados, OSs).
  const onBadgesChanged = (): void => render();
  if (params.getBadges !== false && typeof window !== 'undefined') for (const name of AUTOMATION_BADGE_EVENTS) window.addEventListener(name, onBadgesChanged);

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
      root.removeEventListener('input', onInput);
      root.removeEventListener('mouseover', onHover);
      if (typeof window !== 'undefined') for (const name of AUTOMATION_BADGE_EVENTS) window.removeEventListener(name, onBadgesChanged);
      root.removeEventListener('mouseout', onHover);
      root.remove();
    },
  };
}
