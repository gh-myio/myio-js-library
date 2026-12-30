/**
 * ED-1516: modelo puro (sem DOM) da aba "Timeline" do SettingsModal.
 *
 * Replica a montagem da Timeline do device no gcdr-web
 * (`gcdr-frontend/src/components/devices/deviceActivityTabs.tsx`, `DeviceTimelineTab`),
 * que não tem endpoint próprio — tudo é composto no cliente:
 *
 * - OS: marcador "criada" em `createdAt` e, quando mudou depois (> 60 s), "atualizada"
 *   em `updatedAt`. Cor do marcador = status da OS.
 * - Anotação: 1 marcador em `createdAt` (excluídas/arquivadas ficam de fora). Violeta para
 *   o `orchestrator-devices`, ardósia para `system` (alterações de cadastro, ED-1413/ED-1515),
 *   azul-céu para as de usuário.
 * - Criação do device (pedido do ED-1516; o gcdr-web não tem): 1 marcador em `createdTime`.
 *
 * Filtros Status/Tipo valem só para as OSs; o checkbox "Anotações" liga/desliga as anotações.
 */

import { ANNOTATION_TYPE_LABELS } from '../annotations/types';
import type { Annotation } from '../annotations/types';
import { WO_STATUS_LABELS, WO_TYPE_LABELS } from '../myio-ops/DeviceOpsTabs';
import type { DeviceWorkOrder } from '../myio-ops/DeviceOpsTabs';

export type TimelineEventKind = 'device-created' | 'wo-created' | 'wo-updated' | 'annotation';

export type TimelineTone =
  'gray' | 'blue' | 'red' | 'amber' | 'green' | 'purple' | 'violet' | 'slate' | 'sky' | 'emerald';

export type TimelineIcon = 'sparkles' | 'refresh' | 'cpu' | 'message' | 'device';

export interface TimelineBadge {
  label: string;
  tone: TimelineTone;
}

export interface TimelineEvent {
  id: string;
  kind: TimelineEventKind;
  /** Epoch ms. */
  at: number;
  /** Rótulo pequeno do tipo do item ("Anotação", "OS criada", …). */
  itemLabel: string;
  /** Linha em negrito: autor da anotação, código da OS ou nome do device. */
  title: string;
  text: string;
  badges: TimelineBadge[];
  /** Cor do marcador circular. */
  tone: TimelineTone;
  icon: TimelineIcon;
  woType?: string;
  woStatus?: string;
  /** Epoch ms — só para OS com agendamento. */
  scheduledAt?: number | null;
  annotationType?: string;
}

export type TimelineOrder = 'desc' | 'asc';

export interface TimelineFilters {
  /** Status de OS selecionados (vazio = todos). */
  statuses: string[];
  /** Tipos de OS selecionados (vazio = todos). */
  types: string[];
  showAnnotations: boolean;
}

export interface TimelineDayGroup {
  key: string;
  label: string;
  countLabel: string;
  events: TimelineEvent[];
}

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

/** Ordem canônica dos filtros (gcdr-web `WORK_ORDER_STATUSES` / `WORK_ORDER_TYPES`). */
export const WO_STATUS_ORDER = [
  'PLANEJADA',
  'EM_ANDAMENTO',
  'INTERROMPIDA',
  'AGUARDANDO',
  'REAGENDADA',
  'FINALIZADA',
  'CANCELADA',
] as const;
export const WO_TYPE_ORDER = [
  'INSTALACAO',
  'MANUTENCAO',
  'VISITA_TECNICA',
  'IMPLANTACAO',
  'RETIRADA',
  'RECONFIGURACAO_REDE',
  'CHAMADO',
  'GRUPO',
] as const;

/** Cor do marcador da OS pelo status (gcdr-web `WO_STATUS_DOT`). */
export const WO_STATUS_TONE: Record<string, TimelineTone> = {
  PLANEJADA: 'gray',
  EM_ANDAMENTO: 'blue',
  INTERROMPIDA: 'red',
  AGUARDANDO: 'amber',
  REAGENDADA: 'amber',
  FINALIZADA: 'green',
  CANCELADA: 'red',
};

/** Cor do badge de tipo da OS (gcdr-web `WO_TYPE_VARIANT`). */
export const WO_TYPE_TONE: Record<string, TimelineTone> = {
  INSTALACAO: 'blue',
  MANUTENCAO: 'amber',
  VISITA_TECNICA: 'gray',
  IMPLANTACAO: 'blue',
  RETIRADA: 'amber',
  RECONFIGURACAO_REDE: 'green',
  GRUPO: 'purple',
};

/** Autor das anotações automáticas do orquestrador de devices no GCDR. */
export const ORCHESTRATOR_AUTHOR_ID = 'orchestrator-devices';

export const DEVICE_CREATED_TONE: TimelineTone = 'emerald';

/** Diferença mínima entre criação e atualização para a OS ganhar o marcador "atualizada". */
export const WO_UPDATED_THRESHOLD_MS = 60_000;

export const ITEM_LABELS: Record<TimelineEventKind, string> = {
  'device-created': 'Dispositivo criado',
  'wo-created': 'OS criada',
  'wo-updated': 'OS atualizada',
  annotation: 'Anotação',
};

function toMs(value: unknown): number | null {
  if (value == null || value === '') return null;
  const ms = typeof value === 'number' ? value : new Date(String(value)).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/** gcdr-web `woRef`: código da OS ou `#` + 8 primeiros caracteres do id. */
export function woRef(wo: { code?: string | null; id: string }): string {
  return wo.code || `#${String(wo.id).slice(0, 8)}`;
}

/** gcdr-web `actorLabel`. */
export function authorLabel(user?: { name?: string; email?: string; id?: string } | null): string {
  return user?.name || user?.email || user?.id || '—';
}

/** gcdr-web `plainAnnotationText`: o texto `system` vem com `**negrito**` em markdown. */
export function plainAnnotationText(a: { type?: string; text?: string }): string {
  const text = String(a.text ?? '');
  return a.type === 'system' ? text.replace(/\*\*/g, '') : text;
}

/** Anotação que conta na Timeline (e no contador do checkbox): nem arquivada nem excluída. */
export function isActiveAnnotation(a: Annotation): boolean {
  return a.status !== 'archived' && !(a as unknown as { deletedAt?: unknown }).deletedAt;
}

export function annotationTone(a: Pick<Annotation, 'type' | 'createdBy'>): TimelineTone {
  if (a.createdBy?.id === ORCHESTRATOR_AUTHOR_ID) return 'violet';
  if (a.type === 'system') return 'slate';
  return 'sky';
}

export function woTypeLabel(type?: string | null): string {
  return WO_TYPE_LABELS[String(type)] || String(type || '—');
}

export function woStatusLabel(status?: string | null): string {
  return WO_STATUS_LABELS[String(status)] || String(status || '—');
}

function woEvents(wo: DeviceWorkOrder): TimelineEvent[] {
  const createdAt = toMs(wo.createdAt);
  if (createdAt == null) return [];
  const base = {
    title: woRef(wo),
    text: String(wo.title || ''),
    badges: [
      { label: woTypeLabel(wo.type), tone: WO_TYPE_TONE[String(wo.type)] ?? 'gray' },
      { label: woStatusLabel(wo.status), tone: WO_STATUS_TONE[String(wo.status)] ?? 'gray' },
    ],
    tone: WO_STATUS_TONE[String(wo.status)] ?? 'gray',
    woType: wo.type ? String(wo.type) : undefined,
    woStatus: wo.status ? String(wo.status) : undefined,
    scheduledAt: toMs(wo.scheduledAt),
  };
  const out: TimelineEvent[] = [
    {
      ...base,
      id: `wo-${wo.id}-created`,
      kind: 'wo-created',
      at: createdAt,
      itemLabel: ITEM_LABELS['wo-created'],
      icon: 'sparkles',
    },
  ];
  const updatedAt = toMs(wo.updatedAt);
  if (updatedAt != null && updatedAt - createdAt > WO_UPDATED_THRESHOLD_MS) {
    out.push({
      ...base,
      id: `wo-${wo.id}-updated`,
      kind: 'wo-updated',
      at: updatedAt,
      itemLabel: ITEM_LABELS['wo-updated'],
      icon: 'refresh',
    });
  }
  return out;
}

function annotationEvent(a: Annotation): TimelineEvent | null {
  const at = toMs(a.createdAt);
  if (at == null) return null;
  const isSystem = a.type === 'system';
  return {
    id: `ann-${a.id}`,
    kind: 'annotation',
    at,
    itemLabel: ITEM_LABELS.annotation,
    title: authorLabel(a.createdBy),
    text: plainAnnotationText(a),
    badges: [
      {
        label: ANNOTATION_TYPE_LABELS[a.type as keyof typeof ANNOTATION_TYPE_LABELS] ?? String(a.type || '—'),
        tone: isSystem ? 'slate' : 'gray',
      },
    ],
    tone: annotationTone(a),
    icon: isSystem ? 'cpu' : 'message',
    annotationType: a.type,
  };
}

export interface BuildTimelineInput {
  device?: { label?: string | null; createdTime?: number | string | null };
  workOrders?: DeviceWorkOrder[];
  annotations?: Annotation[];
}

/** Todos os eventos, sem filtro nem ordem. */
export function buildTimelineEvents(input: BuildTimelineInput): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const createdTime = toMs(input.device?.createdTime);
  if (createdTime != null) {
    events.push({
      id: 'device-created',
      kind: 'device-created',
      at: createdTime,
      itemLabel: ITEM_LABELS['device-created'],
      title: String(input.device?.label || 'Dispositivo'),
      text: 'Cadastro do dispositivo.',
      badges: [{ label: 'Cadastro', tone: DEVICE_CREATED_TONE }],
      tone: DEVICE_CREATED_TONE,
      icon: 'device',
    });
  }
  for (const wo of input.workOrders ?? []) events.push(...woEvents(wo));
  for (const a of input.annotations ?? []) {
    if (!isActiveAnnotation(a)) continue;
    const ev = annotationEvent(a);
    if (ev) events.push(ev);
  }
  return events;
}

/** Status/Tipo filtram só as OSs; o checkbox esconde as anotações; a criação do device sempre aparece. */
export function applyFilters(events: TimelineEvent[], filters: TimelineFilters): TimelineEvent[] {
  return events.filter((e) => {
    if (e.kind === 'annotation') return filters.showAnnotations;
    if (e.kind === 'wo-created' || e.kind === 'wo-updated') {
      if (filters.statuses.length && !filters.statuses.includes(String(e.woStatus))) return false;
      if (filters.types.length && !filters.types.includes(String(e.woType))) return false;
    }
    return true;
  });
}

/** Ordena por `at`; empate mantém a ordem de chegada. */
export function sortEvents(events: TimelineEvent[], order: TimelineOrder): TimelineEvent[] {
  return events
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (order === 'desc' ? b.e.at - a.e.at : a.e.at - b.e.at) || a.i - b.i)
    .map(({ e }) => e);
}

/** Dia local `YYYY-MM-DD`. */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function capitalizeFirst(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** "Hoje", "Ontem" ou "Quarta-feira, 09 de dezembro". */
export function dayLabel(ms: number, now: number): string {
  const key = dayKey(ms);
  if (key === dayKey(now)) return 'Hoje';
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (key === dayKey(yesterday.getTime())) return 'Ontem';
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  const label = d.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  return capitalizeFirst(label);
}

export function countLabel(n: number): string {
  return `${n} ${n === 1 ? 'evento' : 'eventos'}`;
}

/** Agrupa eventos já ordenados por dia local, mantendo a ordem. */
export function groupByDay(events: TimelineEvent[], now: number): TimelineDayGroup[] {
  const groups = new Map<string, TimelineDayGroup>();
  for (const e of events) {
    const key = dayKey(e.at);
    let g = groups.get(key);
    if (!g) {
      g = { key, label: dayLabel(e.at, now), countLabel: '', events: [] };
      groups.set(key, g);
    }
    g.events.push(e);
  }
  const out = [...groups.values()];
  out.forEach((g) => (g.countLabel = countLabel(g.events.length)));
  return out;
}

function facet(values: string[], order: readonly string[], labelOf: (v: string) => string): FacetOption[] {
  const counts = new Map<string, number>();
  values.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
  const known = order.filter((v) => counts.has(v));
  const unknown = [...counts.keys()].filter((v) => !order.includes(v)).sort();
  return [...known, ...unknown].map((v) => ({ value: v, label: labelOf(v), count: counts.get(v) || 0 }));
}

/** Opções dos filtros Status/Tipo com a contagem de OSs (como o `WoFacetFilter` do gcdr-web). */
export function facetCounts(workOrders: DeviceWorkOrder[]): {
  statuses: FacetOption[];
  types: FacetOption[];
} {
  return {
    statuses: facet(
      workOrders.map((w) => String(w.status || '')).filter(Boolean),
      WO_STATUS_ORDER,
      woStatusLabel
    ),
    types: facet(workOrders.map((w) => String(w.type || '')).filter(Boolean), WO_TYPE_ORDER, woTypeLabel),
  };
}

/** `HH:mm:ss` local. */
export function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** `dd/mm/aaaa HH:mm`. */
export function formatDateTime(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

const RELATIVE_STEPS: Array<{ unit: Intl.RelativeTimeFormatUnit; ms: number; max: number }> = [
  { unit: 'minute', ms: 60_000, max: 60 },
  { unit: 'hour', ms: 3_600_000, max: 24 },
  { unit: 'day', ms: 86_400_000, max: 30 },
  { unit: 'month', ms: 2_592_000_000, max: 12 },
  { unit: 'year', ms: 31_536_000_000, max: Infinity },
];

/** "há 14 minutos", "há 3 horas", "há 2 dias", "em 5 dias" (pt-BR). */
export function relativeTime(at: number, now: number): string {
  const diff = at - now;
  const abs = Math.abs(diff);
  if (abs < 60_000) return diff <= 0 ? 'há menos de 1 minuto' : 'em menos de 1 minuto';
  const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'always' });
  for (const step of RELATIVE_STEPS) {
    const value = Math.round(abs / step.ms);
    if (value < step.max) return rtf.format(diff < 0 ? -value : value, step.unit);
  }
  return rtf.format(Math.round(diff / 31_536_000_000), 'year');
}
