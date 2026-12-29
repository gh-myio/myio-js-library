/**
 * RFC-0246 — modelo: nomes padronizados → unidades de automação.
 * Padrão de nome (central e ThingsBoard): `SW <PREFIXO>_FANCOIL_<NN>[_AUTOMATICO|_S2]`.
 */
import type {
  AutomationAnnotation,
  AutomationAnnotationType,
  AutomationConnection,
  AutomationMode,
  AutomationParsedName,
  AutomationPowerState,
  AutomationRawDevice,
  AutomationUnit,
} from './types';

const NAME_RE = /^SW\s+([A-Z0-9]+)_(FANCOIL)_(\d{1,3})(?:_(AUTOMATICO|S2))?$/i;

export function parseAutomationDeviceName(name: unknown): AutomationParsedName | null {
  const m = NAME_RE.exec(String(name == null ? '' : name).trim());
  if (!m) return null;
  const suffix = (m[4] || '').toUpperCase();
  return {
    prefix: m[1].toUpperCase(),
    kind: 'FANCOIL',
    number: m[3],
    role: suffix === 'AUTOMATICO' ? 'auto' : suffix === 'S2' ? 's2' : 'power',
  };
}

export function normalizePower(value: unknown): AutomationPowerState {
  const v = String(value == null ? '' : value).trim().toLowerCase();
  if (v === 'on' || v === 'true' || v === '1' || v === 'ligado') return 'on';
  if (v === 'off' || v === 'false' || v === '0' || v === 'desligado') return 'off';
  return 'unknown';
}

export function normalizeConnection(value: unknown): AutomationConnection {
  const v = String(value == null ? '' : value).trim().toLowerCase();
  if (v === 'online') return 'online';
  if (v === 'offline') return 'offline';
  if (v === 'waiting') return 'waiting';
  // Mesmos valores de "conexão fraca" do restante do dashboard (calculateDeviceStatusMasterRules).
  if (v === 'bad' || v === 'weak' || v === 'weak_connection' || v === 'conexao_fraca') return 'weak';
  return 'unknown';
}

/** Canal `_AUTOMATICO` é uma entrada: detectado = chave na posição automático. */
export function normalizeMode(value: unknown): AutomationMode {
  const v = String(value == null ? '' : value).trim().toLowerCase();
  if (v === 'detected' || v === 'on' || v === 'true' || v === '1') return 'auto';
  if (v === 'not_detected' || v === 'off' || v === 'false' || v === '0') return 'manual';
  return 'unknown';
}

function toSlaveId(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Agrupa devices crus em unidades. Device fora do padrão é ignorado; unidade sem device de
 * acionamento (só `_AUTOMATICO`) também, porque não há o que comandar.
 */
export function buildAutomationUnits(devices: AutomationRawDevice[]): AutomationUnit[] {
  const groups = new Map<string, { power?: AutomationRawDevice; auto?: AutomationRawDevice; parsed: AutomationParsedName }>();
  for (const d of devices || []) {
    const parsed = parseAutomationDeviceName(d?.name);
    if (!parsed || parsed.role === 's2') continue;
    const key = `${parsed.prefix}_${parsed.kind}_${parsed.number}`;
    const g = groups.get(key) || { parsed };
    if (parsed.role === 'power') g.power = d;
    else g.auto = d;
    groups.set(key, g);
  }
  const units: AutomationUnit[] = [];
  for (const [key, g] of groups) {
    const p = g.power;
    if (!p) continue;
    units.push({
      key,
      kind: g.parsed.kind,
      number: g.parsed.number,
      label: (p.label && String(p.label).trim()) || `Fancoil ${g.parsed.number}`,
      deviceName: p.name,
      identifier: p.identifier ? String(p.identifier).trim() : '',
      annotations: parseActiveAnnotations(p.logAnnotations),
      gcdrDeviceId: p.gcdrDeviceId ? String(p.gcdrDeviceId).trim() : '',
      ticketsItems: p.ticketsItems ?? null,
      tbDeviceId: p.tbId,
      centralId: p.centralId ? String(p.centralId) : null,
      slaveId: toSlaveId(p.slaveId),
      channel: 0,
      power: normalizePower(p.status),
      connection: normalizeConnection(p.connectionStatus),
      mode: g.auto ? normalizeMode(g.auto.status) : 'unknown',
      lastStatusTs: p.statusTs ?? null,
    });
  }
  units.sort((a, b) => Number(a.number) - Number(b.number) || a.key.localeCompare(b.key));
  return units;
}

const ANNOTATION_TYPES: AutomationAnnotationType[] = ['pending', 'maintenance', 'activity', 'observation'];

/**
 * Lê `log_annotations` (string JSON, objeto `{annotations: []}` ou array) e devolve só as
 * anotações ativas dos tipos conhecidos — mesma regra do badge dos cards de telemetria.
 */
export function parseActiveAnnotations(raw: unknown): AutomationAnnotation[] {
  let parsed: unknown = raw;
  if (typeof parsed === 'string') {
    if (!parsed.trim()) return [];
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }
  const list = Array.isArray(parsed) ? parsed : Array.isArray((parsed as { annotations?: unknown })?.annotations) ? (parsed as { annotations: unknown[] }).annotations : [];
  const out: AutomationAnnotation[] = [];
  for (const a of list as Array<Record<string, any>>) {
    if (!a || a.status === 'archived' || !ANNOTATION_TYPES.includes(a.type)) continue;
    out.push({
      type: a.type,
      text: String(a.text ?? ''),
      createdAt: a.createdAt ? String(a.createdAt) : undefined,
      createdByName: a.createdBy?.name ? String(a.createdBy.name) : undefined,
      dueDate: a.dueDate ? String(a.dueDate) : undefined,
    });
  }
  return out;
}

/** Minúsculas e sem acentos, para busca de texto. */
export function foldSearchText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Busca por etiqueta, nome do device ou identifier; ignora maiúsculas e acentos. Todos os termos precisam aparecer. */
export function matchesAutomationSearch(u: AutomationUnit, query: string): boolean {
  const terms = foldSearchText(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const hay = foldSearchText(`${u.label} ${u.deviceName} ${u.identifier || ''}`);
  return terms.every((t) => hay.includes(t));
}

export function summarizeAutomationUnits(units: AutomationUnit[]): {
  total: number; on: number; off: number; online: number; weak: number; offline: number; noData: number;
} {
  let on = 0;
  let off = 0;
  let online = 0;
  let weak = 0;
  let offline = 0;
  let noData = 0;
  for (const u of units) {
    if (u.connection === 'online') online++;
    else if (u.connection === 'weak') weak++;
    else if (u.connection === 'offline') offline++;
    else noData++; // aguardando ou sem leitura de conexão
    if (u.power === 'on') on++;
    else if (u.power === 'off') off++;
  }
  return { total: units.length, on, off, online, weak, offline, noData };
}
