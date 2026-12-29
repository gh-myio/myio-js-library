/**
 * RFC-0246 — Relatório On/Off por device.
 * Mesmo molde do `report-device` (shell premium, período, KPIs, tabela, footer com PDF/CSV/XLSX),
 * mas para equipamentos liga/desliga: tempo ligado, tempo desligado, acionamentos e eventos.
 * Dados: telemetria `status` do device no ThingsBoard.
 */
import { createModal } from '../internal/ModalPremiumShell';
import { toCsv } from '../internal/engines/CsvExporter';
import { attach as attachDateRangePicker, DateRangeControl } from '../internal/DateRangePickerJQ';
import { ModalHandle } from '../types';
import { createModalFooter } from '../footer-modal';
import type { ModalFooterInstance } from '../footer-modal';
import { exportGridPdf, exportGridXls } from '../../telemetry-grid-shopping/export';
import type { TelemetryDevice } from '../../telemetry-grid-shopping/types';
import { getDeviceIcon } from '../../../utils/devices/deviceIcons';
import {
  buildOnOffSegments,
  dailyOnOff,
  formatOnOffDuration,
  formatOnOffPercent,
  normalizeOnOffState,
  summarizeOnOff,
  type OnOffDayRow,
  type OnOffPoint,
  type OnOffSegment,
  type OnOffState,
  type OnOffSummary,
} from './onOffReportModel';

export interface OnOffReportData {
  points: OnOffPoint[];
  /** Último estado conhecido antes do início do período. */
  priorState?: OnOffState;
}

export interface DeviceOnOffReportParams {
  /** UUID do device no ThingsBoard. */
  deviceId: string;
  label: string;
  /** Nome do device no ThingsBoard (aparece no título e nos exports). */
  deviceName?: string;
  /** Perfil do device — define o ícone do título (ex.: 'FANCOIL'). */
  deviceProfile?: string;
  customerName?: string;
  /** JWT do ThingsBoard, lido a cada consulta. */
  getJwt?: () => string | null | undefined;
  /** Default: mesma origem. */
  tbBaseUrl?: string;
  /** Chave de telemetria do estado. Default: 'status'. */
  telemetryKey?: string;
  labelOn?: string;
  labelOff?: string;
  /** Substitui a consulta ao ThingsBoard (testes/showcase). */
  fetcher?: (range: { startTs: number; endTs: number }) => Promise<OnOffReportData>;
  ui?: { theme?: 'light' | 'dark' };
  /** Paleta do dashboard (createMyIOTheme ou mapa de CSS vars). */
  theme?: unknown;
}

const esc = (s: unknown): string =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const fmtDay = (ymd: string): string => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
const fmtInstant = (ts: number): string =>
  new Date(ts).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export class DeviceOnOffReportModal {
  private modal!: ReturnType<typeof createModal>;
  private footer: ModalFooterInstance | null = null;
  private picker: DateRangeControl | null = null;
  private root: HTMLElement | null = null;
  private loading = false;
  private segments: OnOffSegment[] = [];
  private days: OnOffDayRow[] = [];
  private summary: OnOffSummary | null = null;
  private period: { startISO: string; endISO: string } | null = null;
  private tab: 'days' | 'events' = 'days';
  private handlers: Record<string, Array<(p?: unknown) => void>> = {};

  constructor(private params: DeviceOnOffReportParams) {}

  private get labelOn(): string {
    return this.params.labelOn || 'ON';
  }
  private get labelOff(): string {
    return this.params.labelOff || 'OFF';
  }
  private stateLabel(state: OnOffState): string {
    return state === 'on' ? this.labelOn : state === 'off' ? this.labelOff : 'Sem informação';
  }

  private customerName(): string {
    if (this.params.customerName) return this.params.customerName;
    if (typeof window === 'undefined') return '';
    const w = window as { MyIOOrchestrator?: { customerName?: string }; MyIOUtils?: { customerName?: string } };
    return w.MyIOOrchestrator?.customerName || w.MyIOUtils?.customerName || '';
  }

  private titleText(): string {
    const dev = this.params.deviceName ? ` (${this.params.deviceName})` : '';
    return `Relatório On/Off - ${this.params.label || 'SEM ETIQUETA'}${dev}`;
  }

  public show(): ModalHandle {
    const icon = getDeviceIcon(this.params.deviceProfile);
    const iconHTML = icon ? `<img src="${esc(icon)}" alt="" style="height:1.3em;width:auto;vertical-align:middle;margin-right:8px;">` : '';
    const devHTML = this.params.deviceName
      ? `<span style="margin-left:10px;font-size:0.72em;font-weight:400;opacity:.75;vertical-align:middle;">${esc(this.params.deviceName)}</span>`
      : '';
    this.modal = createModal({
      title: `${iconHTML}${esc(`Relatório On/Off - ${this.params.label || 'SEM ETIQUETA'}`)}${devHTML}`,
      width: '80vw',
      height: '90vh',
      theme: this.params.ui?.theme || 'light',
    });
    this.render();
    this.mountFooter();
    this.modal.on('close', () => {
      this.footer?.destroy();
      this.footer = null;
      this.picker?.destroy();
      this.picker = null;
      this.emit('close');
    });
    return { close: () => this.modal.close(), on: (event, handler) => this.on(event, handler) };
  }

  private q<T extends HTMLElement>(sel: string): T | null {
    return (this.root?.querySelector(sel) as T | null) || null;
  }

  private render(): void {
    const content = document.createElement('div');
    content.innerHTML = `
      <div class="myio-modal-scope">
        <div style="display:flex;gap:16px;align-items:end;margin-bottom:16px;flex-wrap:wrap;">
          <div class="myio-form-group" style="margin-bottom:0;">
            <label class="myio-label">Período</label>
            <input type="text" data-el="range" class="myio-input" readonly placeholder="Selecione o período" style="width:300px;">
          </div>
          <button data-el="load" class="myio-btn myio-btn-primary">
            <span class="myio-spinner" data-el="spinner" style="display:none;"></span>
            Carregar
          </button>
        </div>
        <div data-el="error" style="display:none;background:#ffebee;color:#c62828;padding:12px;border-radius:6px;margin-bottom:16px;"></div>
        <div data-el="summary" style="display:none;margin-bottom:16px;"></div>
        <div data-el="tabs" style="display:none;gap:8px;margin-bottom:10px;">
          <button type="button" class="myio-btn" data-tab="days">Por dia</button>
          <button type="button" class="myio-btn" data-tab="events">Eventos</button>
        </div>
        <div data-el="table">
          <div style="text-align:center;padding:40px;color:var(--myio-text-muted);">Carregando…</div>
        </div>
      </div>`;
    this.modal.setContent(content);
    this.root = content;
    this.applyTheme();
    this.q('[data-el="load"]')?.addEventListener('click', () => void this.load());
    content.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) =>
      b.addEventListener('click', () => {
        this.tab = b.getAttribute('data-tab') === 'events' ? 'events' : 'days';
        this.renderTable();
      })
    );
    void this.initPicker();
  }

  private applyTheme(): void {
    const theme = (this.params.theme ?? (typeof window !== 'undefined' ? (window as { MyIOUtils?: { theme?: unknown } }).MyIOUtils?.theme : undefined)) as
      | { cssVars?: () => Record<string, string> }
      | Record<string, string>
      | undefined;
    if (!theme) return;
    const vars = typeof (theme as { cssVars?: unknown }).cssVars === 'function' ? (theme as { cssVars(): Record<string, string> }).cssVars() : (theme as Record<string, string>);
    const el = this.modal?.element as HTMLElement | undefined;
    const root = (el?.closest?.('.myio-modal') as HTMLElement | null) || el;
    if (!vars || !root) return;
    Object.entries(vars).forEach(([k, v]) => {
      if (k.startsWith('--') && typeof v === 'string') root.style.setProperty(k, v);
    });
  }

  private mountFooter(): void {
    const lib = typeof window !== 'undefined' ? (window as { MyIOLibrary?: { version?: string } }).MyIOLibrary : undefined;
    this.footer = createModalFooter({
      customerName: this.customerName(),
      libVersion: { current: lib?.version },
      themeMode: this.params.ui?.theme === 'dark' ? 'dark' : 'light',
      exports: {
        pdf: { onClick: () => this.exportPDF(), disabled: true, tooltipText: 'Exporta em PDF — KPIs e tempo ligado por dia' },
        csv: { onClick: () => this.exportCSV(), disabled: true, tooltipText: 'Exporta em CSV — KPIs, totais por dia e lista de eventos' },
        xls: { onClick: () => this.exportXLS(), disabled: true, tooltipText: 'Exporta em XLSX — tempo ligado por dia' },
      },
    });
    const root = ((this.modal?.element as HTMLElement | undefined)?.closest('.myio-modal') as HTMLElement | null) || (this.modal?.element as HTMLElement | undefined);
    root?.appendChild(this.footer.element);
  }

  private setExports(disabled: boolean): void {
    (['pdf', 'csv', 'xls'] as const).forEach((k) => this.footer?.setExportDisabled(k, disabled));
  }

  private async initPicker(): Promise<void> {
    const input = this.q<HTMLInputElement>('[data-el="range"]');
    if (!input) return;
    // Padrão: últimos 7 dias (São Paulo), dias inteiros.
    const today = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
    const start = new Date(Date.now() - 3 * 3600 * 1000 - 6 * 86400 * 1000).toISOString().slice(0, 10);
    try {
      this.picker = await attachDateRangePicker(input, {
        presetStart: `${start}T00:00:00-03:00`,
        presetEnd: `${today}T23:59:59-03:00`,
        maxRangeDays: 32,
        includeTime: true,
        timePrecision: 'minute',
        parentEl: this.modal.element,
        onApply: () => this.showError(''),
      });
    } catch (err) {
      console.warn('[DeviceOnOffReportModal] DateRangePicker indisponível:', err);
    }
    if (this.picker) void this.load();
    else this.showError('Seletor de data não inicializado.');
  }

  private showError(message: string): void {
    const el = this.q('[data-el="error"]');
    if (!el) return;
    el.textContent = message;
    el.style.display = message ? 'block' : 'none';
  }

  private async fetchFromThingsboard(startTs: number, endTs: number): Promise<OnOffReportData> {
    const base = (this.params.tbBaseUrl || '').replace(/\/+$/, '');
    const key = this.params.telemetryKey || 'status';
    const headers = { 'X-Authorization': `Bearer ${this.params.getJwt?.() || ''}`, 'Content-Type': 'application/json' };
    const url = (from: number, to: number, limit: number, order: 'ASC' | 'DESC'): string =>
      `${base}/api/plugins/telemetry/DEVICE/${encodeURIComponent(this.params.deviceId)}/values/timeseries?keys=${encodeURIComponent(key)}&startTs=${from}&endTs=${to}&limit=${limit}&agg=NONE&orderBy=${order}`;
    const res = await fetch(url(startTs, endTs, 50000, 'ASC'), { headers });
    if (!res.ok) throw new Error(`ThingsBoard respondeu ${res.status} ao consultar o histórico`);
    const body = await res.json();
    const points: OnOffPoint[] = (body?.[key] || []).map((p: { ts: number; value: unknown }) => ({ ts: Number(p.ts), value: p.value }));
    // Estado vigente no início do período: última leitura nos 30 dias anteriores.
    let priorState: OnOffState = 'unknown';
    try {
      const prev = await fetch(url(startTs - 30 * 86400 * 1000, startTs - 1, 1, 'DESC'), { headers });
      if (prev.ok) {
        const last = (await prev.json())?.[key]?.[0];
        if (last) priorState = normalizeOnOffState(last.value);
      }
    } catch {
      /* sem estado anterior: o início do período fica como "Sem informação" */
    }
    return { points, priorState };
  }

  private async load(): Promise<void> {
    if (this.loading || !this.picker) return;
    const range = this.picker.getDates();
    const startTs = Date.parse(range.startISO);
    const requestedEnd = Date.parse(range.endISO);
    if (!Number.isFinite(startTs) || !Number.isFinite(requestedEnd) || requestedEnd <= startTs) {
      this.showError('Período inválido.');
      return;
    }
    // Não se contabiliza tempo que ainda não aconteceu.
    const endTs = Math.min(requestedEnd, Date.now());
    if (endTs <= startTs) {
      this.showError('O período selecionado ainda não começou.');
      return;
    }
    this.loading = true;
    this.showError('');
    this.setExports(true);
    const btn = this.q<HTMLButtonElement>('[data-el="load"]');
    const spinner = this.q('[data-el="spinner"]');
    if (btn) btn.disabled = true;
    if (spinner) spinner.style.display = 'inline-block';
    try {
      const data = this.params.fetcher ? await this.params.fetcher({ startTs, endTs }) : await this.fetchFromThingsboard(startTs, endTs);
      this.segments = buildOnOffSegments(data.points || [], startTs, endTs, data.priorState || 'unknown');
      this.days = dailyOnOff(this.segments);
      this.summary = summarizeOnOff(this.segments);
      this.period = { startISO: range.startISO, endISO: new Date(endTs).toISOString() };
      this.renderSummary();
      this.renderTable();
      this.setExports(false);
      this.emit('loaded');
    } catch (err) {
      this.segments = [];
      this.days = [];
      this.summary = null;
      this.renderSummary();
      this.renderTable();
      this.showError((err as Error)?.message || 'Não foi possível carregar o relatório.');
      this.emit('error', err);
    } finally {
      this.loading = false;
      if (btn) btn.disabled = false;
      if (spinner) spinner.style.display = 'none';
    }
  }

  private kpis(): Array<{ value: string; label: string; sub?: string }> {
    const s = this.summary;
    if (!s) return [];
    const out = [
      { value: formatOnOffDuration(s.onMs), label: `Tempo ${this.labelOn}`, sub: `${formatOnOffPercent(s.onPercent)} do período com informação` },
      { value: formatOnOffDuration(s.offMs), label: `Tempo ${this.labelOff}` },
      { value: String(s.activations), label: 'Acionamentos', sub: `vezes em que passou a ${this.labelOn}` },
      { value: formatOnOffDuration(s.longestOnMs), label: `Maior período ${this.labelOn}` },
      { value: formatOnOffDuration(s.longestOffMs), label: `Maior período ${this.labelOff}` },
    ];
    if (s.unknownMs > 0) out.push({ value: formatOnOffDuration(s.unknownMs), label: 'Sem informação', sub: 'sem leitura de estado' });
    return out;
  }

  private renderSummary(): void {
    const el = this.q('[data-el="summary"]');
    const tabs = this.q('[data-el="tabs"]');
    if (!el) return;
    if (!this.summary) {
      el.style.display = 'none';
      if (tabs) tabs.style.display = 'none';
      return;
    }
    el.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:16px;padding:16px;background:var(--myio-bg);border-radius:6px;">${this.kpis()
      .map(
        (k) => `<div style="text-align:center;">
          <div style="font-size:17px;font-weight:bold;color:var(--myio-primary);">${esc(k.value)}</div>
          <div style="font-size:12px;color:var(--myio-text-muted);">${esc(k.label)}</div>
          ${k.sub ? `<div style="font-size:10px;color:var(--myio-text-muted);">${esc(k.sub)}</div>` : ''}
        </div>`
      )
      .join('')}</div>`;
    el.style.display = 'block';
    if (tabs) tabs.style.display = 'flex';
  }

  private bar(row: OnOffDayRow): string {
    const total = row.onMs + row.offMs + row.unknownMs || 1;
    const w = (ms: number): string => `${((ms / total) * 100).toFixed(2)}%`;
    return `<div title="${esc(`${this.labelOn} ${formatOnOffDuration(row.onMs)} · ${this.labelOff} ${formatOnOffDuration(row.offMs)}`)}" style="display:flex;height:10px;border-radius:5px;overflow:hidden;background:#e5e7eb;min-width:120px;">
      <span style="width:${w(row.onMs)};background:#16a34a;"></span><span style="width:${w(row.offMs)};background:#94a3b8;"></span>
    </div>`;
  }

  private renderTable(): void {
    const el = this.q('[data-el="table"]');
    if (!el) return;
    this.root?.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => {
      const active = b.getAttribute('data-tab') === this.tab;
      b.classList.toggle('myio-btn-primary', active);
    });
    if (!this.summary) {
      el.innerHTML = '<div style="text-align:center;padding:40px;color:var(--myio-text-muted);">Selecione um período e clique em "Carregar".</div>';
      return;
    }
    const wrap = (head: string, body: string): string =>
      `<div style="max-height:400px;overflow-y:auto;border:1px solid var(--myio-border);border-radius:6px;"><table class="myio-table"><thead style="position:sticky;top:0;background:var(--myio-bg);z-index:1;"><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
    const r = 'style="text-align:right;"';
    if (this.tab === 'days') {
      el.innerHTML = wrap(
        `<th>Data</th><th ${r}>${esc(this.labelOn)}</th><th ${r}>${esc(this.labelOff)}</th><th ${r}>% ${esc(this.labelOn)}</th><th ${r}>Acionamentos</th><th>Distribuição</th>`,
        this.days
          .map(
            (d) => `<tr><td>${fmtDay(d.date)}</td><td ${r}>${formatOnOffDuration(d.onMs)}</td><td ${r}>${formatOnOffDuration(d.offMs)}</td><td ${r}>${formatOnOffPercent(d.onPercent)}</td><td ${r}>${d.activations}</td><td>${this.bar(d)}</td></tr>`
          )
          .join('')
      );
      return;
    }
    const chip = (state: OnOffState): string => {
      const c = state === 'on' ? ['#dcfce7', '#166534'] : state === 'off' ? ['#e2e8f0', '#334155'] : ['#fef3c7', '#92400e'];
      return `<span style="display:inline-block;padding:2px 10px;border-radius:999px;font-weight:700;font-size:12px;background:${c[0]};color:${c[1]};">${esc(this.stateLabel(state))}</span>`;
    };
    el.innerHTML = wrap(
      `<th>Início</th><th>Fim</th><th>Estado</th><th ${r}>Duração</th>`,
      [...this.segments]
        .reverse()
        .map((s) => `<tr><td>${fmtInstant(s.startTs)}</td><td>${fmtInstant(s.endTs)}</td><td>${chip(s.state)}</td><td ${r}>${formatOnOffDuration(s.durationMs)}</td></tr>`)
        .join('')
    );
  }

  private exportCSV(): void {
    if (!this.summary) return;
    const now = new Date();
    const p = this.period;
    const rows: Array<Array<string | number>> = [
      ['Dispositivo', this.params.label || '', this.params.deviceName || ''],
      ...(this.customerName() ? [['Cliente', this.customerName(), '']] : []),
      ...(p ? [['Período', `${fmtInstant(Date.parse(p.startISO))} — ${fmtInstant(Date.parse(p.endISO))}`, '']] : []),
      ['DATA EMISSÃO', `${now.toLocaleDateString('pt-BR')} - ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`, ''],
      [],
      ...this.kpis().map((k) => [k.label, k.value, k.sub || '']),
      [],
      ['Data', this.labelOn, this.labelOff, `% ${this.labelOn}`, 'Acionamentos'],
      ...this.days.map((d) => [fmtDay(d.date), formatOnOffDuration(d.onMs), formatOnOffDuration(d.offMs), formatOnOffPercent(d.onPercent), d.activations]),
      [],
      ['Início', 'Fim', 'Estado', 'Duração'],
      ...this.segments.map((s) => [fmtInstant(s.startTs), fmtInstant(s.endTs), this.stateLabel(s.state), formatOnOffDuration(s.durationMs)]),
    ];
    const blob = new Blob(['\uFEFF' + toCsv(rows as never)], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = `relatorio-on-off-${(this.params.deviceName || this.params.label || 'dispositivo').replace(/[^\w-]+/g, '_')}-${new Date().toISOString().split('T')[0]}.csv`;
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  /** Linhas dos exporters do grid: Data | horas ligado | % ligado. */
  private exportRows(): TelemetryDevice[] {
    return this.days.map((d) => ({
      labelOrName: fmtDay(d.date),
      name: fmtDay(d.date),
      val: d.onMs / 3600000,
      ...(d.onPercent == null ? {} : { perc: d.onPercent }),
    })) as unknown as TelemetryDevice[];
  }

  private exportColumns() {
    return { nameLabel: 'Data', hideIdentifier: true, valueLabel: `Tempo ${this.labelOn} (h)`, valueDecimals: 2, percLabel: `% ${this.labelOn}`, countLabel: 'dia(s)' };
  }

  private accent(): string | undefined {
    const el = this.modal?.element as HTMLElement | undefined;
    const root = (el?.closest?.('.myio-modal') as HTMLElement | null) || el;
    const v = root ? getComputedStyle(root).getPropertyValue('--myio-brand-700').trim() : '';
    return /^#[0-9a-f]{6}$/i.test(v) ? v : undefined;
  }

  private exportPDF(): void {
    if (!this.summary) return;
    exportGridPdf(this.exportRows(), this.titleText(), 'h', this.period, this.customerName() || null, {
      accentColor: this.accent(),
      kpis: this.kpis(),
      columns: this.exportColumns(),
    });
  }

  private exportXLS(): void {
    if (!this.summary) return;
    exportGridXls(this.exportRows(), this.titleText(), 'h', this.period, this.customerName() || null, {
      accentColor: this.accent(),
      kpis: this.kpis(),
      columns: this.exportColumns(),
    });
  }

  private on(event: string, handler: (p?: unknown) => void): void {
    (this.handlers[event] = this.handlers[event] || []).push(handler);
  }

  private emit(event: string, payload?: unknown): void {
    (this.handlers[event] || []).forEach((h) => {
      try {
        h(payload);
      } catch {
        /* handler do integrador não pode quebrar o modal */
      }
    });
  }
}

export function openDashboardPopupReportOnOff(params: DeviceOnOffReportParams): ModalHandle {
  return new DeviceOnOffReportModal(params).show();
}
