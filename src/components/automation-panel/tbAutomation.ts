/**
 * RFC-0246 — ThingsBoard: lista os devices de automação do customer e lê os últimos valores.
 * Somente leitura (GET + entitiesQuery). O JWT é lido do chamador a cada request.
 */
import { buildAutomationUnits, parseAutomationDeviceName } from './model';
import type { AutomationDataSource, AutomationRawDevice, AutomationTbOptions, AutomationUnit } from './types';

const PAGE_SIZE = 500;
const MAX_PAGES = 4;

function headers(tb: AutomationTbOptions): Record<string, string> {
  const jwt = tb.getJwt();
  if (!jwt) throw new Error('ThingsBoard: sessão sem token');
  return { 'Content-Type': 'application/json', 'X-Authorization': `Bearer ${jwt}` };
}

function url(tb: AutomationTbOptions, path: string): string {
  return String(tb.baseUrl || '').replace(/\/+$/, '') + path;
}

async function listDevices(tb: AutomationTbOptions, signal?: AbortSignal): Promise<AutomationRawDevice[]> {
  const out: AutomationRawDevice[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await fetch(
      url(tb, `/api/customer/${encodeURIComponent(tb.customerId)}/deviceInfos?pageSize=${PAGE_SIZE}&page=${page}&textSearch=FANCOIL`),
      { method: 'GET', headers: headers(tb), signal }
    );
    if (!res.ok) throw new Error(`ThingsBoard ${res.status} ao listar devices`);
    const body = await res.json();
    for (const d of body?.data || []) {
      if (!d?.id?.id || !parseAutomationDeviceName(d.name)) continue;
      out.push({ tbId: d.id.id, name: d.name, label: d.label || null });
    }
    if (!body?.hasNext) break;
  }
  return out;
}

const LATEST = [
  { type: 'TIME_SERIES', key: 'status' },
  { type: 'TIME_SERIES', key: 'connectionStatus' },
  { type: 'ATTRIBUTE', key: 'centralId' },
  { type: 'ATTRIBUTE', key: 'slaveId' },
];

async function fillLatest(tb: AutomationTbOptions, devices: AutomationRawDevice[], signal?: AbortSignal): Promise<void> {
  if (!devices.length) return;
  const byId = new Map(devices.map((d) => [d.tbId, d]));
  const res = await fetch(url(tb, '/api/entitiesQuery/find'), {
    method: 'POST',
    headers: headers(tb),
    signal,
    body: JSON.stringify({
      entityFilter: { type: 'entityList', entityType: 'DEVICE', entityList: devices.map((d) => d.tbId) },
      pageLink: { page: 0, pageSize: Math.max(devices.length, 1) },
      entityFields: [{ type: 'ENTITY_FIELD', key: 'name' }],
      latestValues: LATEST,
    }),
  });
  if (!res.ok) throw new Error(`ThingsBoard ${res.status} ao ler os últimos valores`);
  const body = await res.json();
  for (const row of body?.data || []) {
    const d = byId.get(row?.entityId?.id);
    if (!d) continue;
    const ts = row?.latest?.TIME_SERIES || {};
    const at = row?.latest?.ATTRIBUTE || {};
    // ThingsBoard devolve chave ausente com valor vazio e ts 0.
    const val = (o: { value?: unknown; ts?: number } | undefined) => (o && o.value !== '' && o.value != null ? String(o.value) : null);
    d.status = val(ts.status);
    d.statusTs = ts.status?.ts || null;
    d.connectionStatus = val(ts.connectionStatus);
    d.connectionTs = ts.connectionStatus?.ts || null;
    d.centralId = val(at.centralId);
    d.slaveId = val(at.slaveId);
  }
}

/**
 * Fonte de dados padrão: devices do customer com nome no padrão `SW <PREFIXO>_FANCOIL_<NN>`.
 * A lista de devices é lida uma vez e reaproveitada; cada `listUnits()` relê só os últimos valores.
 */
export function createThingsboardAutomationSource(tb: AutomationTbOptions): AutomationDataSource {
  let cache: AutomationRawDevice[] | null = null;
  return {
    async listUnits(signal?: AbortSignal): Promise<AutomationUnit[]> {
      if (!tb?.customerId) throw new Error('ThingsBoard: customer não informado');
      if (!cache) cache = await listDevices(tb, signal);
      await fillLatest(tb, cache, signal);
      return buildAutomationUnits(cache);
    },
  };
}
