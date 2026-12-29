/**
 * RFC-0246 — Relatório On/Off por device: modelo puro (sem DOM, sem rede).
 * Transforma a telemetria `status` do ThingsBoard em períodos ligado/desligado e nos totais do relatório.
 */

export type OnOffState = 'on' | 'off' | 'unknown';

export interface OnOffPoint {
  ts: number;
  value: unknown;
}

export interface OnOffSegment {
  startTs: number;
  endTs: number;
  state: OnOffState;
  durationMs: number;
}

export interface OnOffSummary {
  totalMs: number;
  onMs: number;
  offMs: number;
  unknownMs: number;
  /** % ligado sobre o tempo com informação (ligado + desligado). `null` sem informação. */
  onPercent: number | null;
  /** Vezes em que passou a ligado dentro do período. */
  activations: number;
  longestOnMs: number;
  longestOffMs: number;
}

export interface OnOffDayRow {
  /** Dia em São Paulo, `YYYY-MM-DD`. */
  date: string;
  onMs: number;
  offMs: number;
  unknownMs: number;
  onPercent: number | null;
  activations: number;
}

const SP_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Normaliza o valor de `status` em ligado/desligado; valor não reconhecido = desconhecido. */
export function normalizeOnOffState(value: unknown): OnOffState {
  if (value === true || value === 1) return 'on';
  if (value === false || value === 0) return 'off';
  const v = String(value ?? '').trim().toLowerCase();
  if (['on', 'true', '1', 'ligado', 'aberta', 'open'].includes(v)) return 'on';
  if (['off', 'false', '0', 'desligado', 'fechada', 'closed'].includes(v)) return 'off';
  return 'unknown';
}

/**
 * Monta os períodos contínuos de cada estado dentro de [startTs, endTs).
 * `priorState` é o último estado conhecido ANTES do início; sem ele, o trecho até a primeira
 * leitura fica como desconhecido (não se inventa estado).
 */
export function buildOnOffSegments(points: OnOffPoint[], startTs: number, endTs: number, priorState: OnOffState = 'unknown'): OnOffSegment[] {
  if (!(endTs > startTs)) return [];
  const sorted = points
    .filter((p) => Number.isFinite(p.ts) && p.ts >= startTs && p.ts < endTs)
    .sort((a, b) => a.ts - b.ts);
  const segments: OnOffSegment[] = [];
  let state = priorState;
  let cursor = startTs;
  const push = (to: number): void => {
    if (to <= cursor) return;
    const last = segments[segments.length - 1];
    if (last && last.state === state && last.endTs === cursor) {
      last.endTs = to;
      last.durationMs = last.endTs - last.startTs;
    } else segments.push({ startTs: cursor, endTs: to, state, durationMs: to - cursor });
    cursor = to;
  };
  for (const p of sorted) {
    const next = normalizeOnOffState(p.value);
    if (next === 'unknown' || next === state) continue;
    push(p.ts);
    state = next;
  }
  push(endTs);
  return segments;
}

function countActivations(segments: OnOffSegment[]): number {
  let n = 0;
  for (let i = 1; i < segments.length; i++) if (segments[i].state === 'on' && segments[i - 1].state !== 'on') n++;
  return n;
}

export function summarizeOnOff(segments: OnOffSegment[]): OnOffSummary {
  const s: OnOffSummary = { totalMs: 0, onMs: 0, offMs: 0, unknownMs: 0, onPercent: null, activations: countActivations(segments), longestOnMs: 0, longestOffMs: 0 };
  for (const seg of segments) {
    s.totalMs += seg.durationMs;
    if (seg.state === 'on') {
      s.onMs += seg.durationMs;
      s.longestOnMs = Math.max(s.longestOnMs, seg.durationMs);
    } else if (seg.state === 'off') {
      s.offMs += seg.durationMs;
      s.longestOffMs = Math.max(s.longestOffMs, seg.durationMs);
    } else s.unknownMs += seg.durationMs;
  }
  const known = s.onMs + s.offMs;
  s.onPercent = known > 0 ? (s.onMs / known) * 100 : null;
  return s;
}

/** Dia (São Paulo) de um instante, `YYYY-MM-DD`. */
export function spDay(ts: number): string {
  return new Date(ts - SP_OFFSET_MS).toISOString().slice(0, 10);
}

/** Início (00:00 de São Paulo) do dia que contém `ts`. */
function spDayStart(ts: number): number {
  return Math.floor((ts - SP_OFFSET_MS) / DAY_MS) * DAY_MS + SP_OFFSET_MS;
}

/** Totais por dia (São Paulo). Um período que atravessa a meia-noite é dividido entre os dias. */
export function dailyOnOff(segments: OnOffSegment[]): OnOffDayRow[] {
  const rows = new Map<string, OnOffDayRow>();
  const row = (date: string): OnOffDayRow => {
    let r = rows.get(date);
    if (!r) {
      r = { date, onMs: 0, offMs: 0, unknownMs: 0, onPercent: null, activations: 0 };
      rows.set(date, r);
    }
    return r;
  };
  segments.forEach((seg, i) => {
    if (seg.state === 'on' && i > 0 && segments[i - 1].state !== 'on') row(spDay(seg.startTs)).activations++;
    let from = seg.startTs;
    while (from < seg.endTs) {
      const to = Math.min(seg.endTs, spDayStart(from) + DAY_MS);
      const r = row(spDay(from));
      if (seg.state === 'on') r.onMs += to - from;
      else if (seg.state === 'off') r.offMs += to - from;
      else r.unknownMs += to - from;
      from = to;
    }
  });
  const out = [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
  for (const r of out) {
    const known = r.onMs + r.offMs;
    r.onPercent = known > 0 ? (r.onMs / known) * 100 : null;
  }
  return out;
}

/** `1d 02h 05min`, `3h 20min`, `45min`, `30s`. */
export function formatOnOffDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0min';
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const totalMin = Math.round(totalSec / 60);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  const pad = (n: number): string => String(n).padStart(2, '0');
  if (d > 0) return `${d}d ${pad(h)}h ${pad(m)}min`;
  if (h > 0) return `${h}h ${pad(m)}min`;
  return `${m}min`;
}

export function formatOnOffPercent(p: number | null): string {
  return p == null ? '—' : `${p.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}
