/**
 * RFC-0246 — badges do card de automação (alarmes, incidentes, OSs, chamados).
 *
 * Mesmas fontes e regras dos cards de telemetria do dashboard v-5.2.0 (TELEMETRY/controller.js):
 * os orquestradores que o MAIN_VIEW publica em `window` e os eventos que ele dispara quando
 * os mapas mudam. Fora do dashboard (showcase, testes) nada disso existe e os badges não aparecem.
 */
import type { AutomationUnit } from './types';

export interface AutomationCardBadges {
  alarms: number;
  incidents: number;
  /** Algum incidente CRITICAL: o badge fica vermelho em vez de violeta. */
  incidentCritical: boolean;
  workOrders: number;
  tickets: number;
}

export type AutomationBadgeProvider = (unit: AutomationUnit) => Partial<AutomationCardBadges> | null | undefined;

/** Eventos do dashboard que mudam alguma contagem: o painel redesenha os cards ao recebê-los. */
export const AUTOMATION_BADGE_EVENTS = [
  'myio:alarms-updated',
  'myio:offline-alarms-toggle',
  'myio:incidents-updated',
  'myio:tickets-ready',
  'myio:tickets-gate-changed',
  'myio:work-orders-ready',
  'myio:user-info-ready',
];

const OFFLINE_ALARM_TYPES = ['DEVICE OFFLINE', 'DISPOSITIVO OFFLINE'];

function isOfflineAlarm(alarm: any): boolean {
  const t = String((alarm?.title ?? alarm?.alarmType) || '').toUpperCase();
  return OFFLINE_ALARM_TYPES.some((ex) => t.startsWith(ex)) || alarm?.alarmType === 'connectivity';
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Chamados abertos (status 2, 3 ou 6) no atributo `tickets_items` do device. */
export function countOpenTicketItems(raw: unknown): number {
  if (!raw) return 0;
  try {
    const parsed: any = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const items = Array.isArray(parsed) ? parsed : (parsed?.items ?? []);
    return Array.isArray(items) ? items.filter((t: any) => [2, 3, 6].includes(t?.status)).length : 0;
  } catch {
    return 0;
  }
}

/** Lê os orquestradores do dashboard. Incidentes, OSs e chamados só para usuários @myio.com.br. */
export function readDashboardBadges(unit: AutomationUnit): AutomationCardBadges {
  const out: AutomationCardBadges = { alarms: 0, incidents: 0, incidentCritical: false, workOrders: 0, tickets: 0 };
  const w: any = typeof window !== 'undefined' ? window : null;
  if (!w) return out;
  const gcdrId = unit.gcdrDeviceId || '';
  try {
    const aso = w.AlarmServiceOrchestrator;
    if (aso && gcdrId) {
      if (w.MyIOOrchestrator?.showOfflineAlarms === true || typeof aso.getAlarmsForDevice !== 'function') out.alarms = num(aso.getAlarmCountForDevice?.(gcdrId));
      else out.alarms = (aso.getAlarmsForDevice(gcdrId) || []).filter((a: any) => !isOfflineAlarm(a)).length;
    }
    const isMyio = String(w.MyIOUtils?.currentUserEmail || '').toLowerCase().trim().endsWith('@myio.com.br');
    if (!isMyio) return out;
    const iso = w.IncidentServiceOrchestrator;
    if (iso && gcdrId) {
      out.incidents = num(iso.getIncidentCountForDevice?.(gcdrId));
      out.incidentCritical = iso.getIncidentSeverityForDevice?.(gcdrId) === 'CRITICAL';
    }
    const wso = w.WorkOrderServiceOrchestrator;
    if (wso && gcdrId) out.workOrders = num(wso.getWorkOrderCountForDevice?.(gcdrId));
    if (w.MyIOUtils?.ticketsEnabled === true && unit.identifier) {
      const tso = w.TicketServiceOrchestrator;
      out.tickets = Math.max(tso ? num(tso.getTicketCountForDevice?.(unit.identifier)) : 0, countOpenTicketItems(unit.ticketsItems));
    }
  } catch {
    /* orquestrador em estado inesperado: sem badge, nunca quebra o painel */
  }
  return out;
}
