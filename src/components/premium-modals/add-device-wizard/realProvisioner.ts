/**
 * RFC-0244 Slice C — provisioner REAL do wizard "Novo medidor" (GCDR, Ingestion, ThingsBoard, central).
 *
 * Este módulo não conhece URL, token nem credencial: quem fala com a rede é o `http` injetado pelo
 * host (MAIN_VIEW v-5.2.0), um transporte por sistema que NUNCA lança e devolve o status cru. Aqui
 * ficam a ordem das escritas, a classificação de transporte, o diário e as regras de retomada — o
 * mesmo contrato `AddDeviceProvisioner` do provisioner simulado, que é a referência de comportamento.
 *
 * Regras que este arquivo garante:
 * - dry run (`plan`) só emite GET e `POST /devices/lookup` (leitura) — nenhuma mutação de negócio;
 * - nada é gravado com central offline, `/api/state` malformado ou MQTT Sync desconhecido;
 * - retomada repete o plano congelado: nomes, slaveIds, endereços e `ingestionId` nunca são recalculados;
 * - resposta perdida ⇒ lookup; inconclusivo ⇒ reconciliação pendente (sem rename, recriação ou delete);
 * - a gravação nunca apaga nada. Os únicos DELETE deste arquivo estão em `undoPorts()` ("Desfazer lote",
 *   Slice D) e só são emitidos pela orquestração de `undo.ts`: plano de desfazer aceito, posse conferida
 *   recurso a recurso pelos marcadores do lote, central primeiro e conferida.
 */

import {
  classifyLookup,
  classifyTransport,
  deriveItemStatus,
  isPresent,
  itemHasEffects,
  itemReadyForCentral,
  resolveResourceState,
  type LookupResult,
  type TransportOutcome,
} from './classify';
import { centralHostIdOf, ingestionGatewayIdOf, normalizeHardwareId } from './centralIdentity';
import { planUndo as planUndoWith, runUndo, type UndoAssetFacts, type UndoDeviceFacts, type UndoPorts, type UndoRead } from './undo';
import { allocateSlaveIds, capacityBlocker, modbusAddressFor, skippedSlaveWarning, validateAddresses, type CentralSlave } from './modbus';
import {
  assetNameFor,
  deviceNameFor,
  identifierError,
  isValidNamePrefix,
  nextNameSuffix,
  normalizeIdentifier,
  WIZARD_DEVICE_PROFILE,
} from './naming';
import type {
  AddDeviceBatchPlan,
  AddDeviceBatchResult,
  AddDeviceItemInput,
  AddDeviceProvisioner,
  AddDeviceWizardContext,
  AssetJournal,
  BatchOutcome,
  CentralRole,
  FrozenItemPlan,
  IdentifierCandidate,
  ItemJournal,
  MqttStatus,
  OperationRecord,
  PlanBlocker,
  PlannedItem,
  PlanWarning,
  ProvisionedDevice,
  ResourceState,
  SystemJournal,
  TbCompletion,
  UndoAcceptance,
  UndoBatchPlan,
  UndoBatchResult,
  WizardStepEvent,
} from './types';

// ── Pontos em aberto isolados em UMA constante cada ──────────────────────────
/** Q-11 (GCDR): tipo do asset LUC. Os assets de Moxuara são todos `OTHER`; outros shoppings não foram conferidos. */
export const WIZARD_GCDR_ASSET_TYPE = 'OTHER';
/** Q-11 (ThingsBoard): tipo do asset LUC. NÃO confirmado — proposta do piloto (o mesmo do fluxo RFC-0240). */
export const WIZARD_TB_ASSET_TYPE = 'default';
/** Tipo do slave 3F na central (`/api/provision`). */
export const WIZARD_CENTRAL_SLAVE_TYPE = 'three_phase_sensor';
/** Marcador `metadata.source` no GCDR. */
export const WIZARD_SOURCE_MARKER = 'tb-add-device-wizard';
/** Espera antes de cada nova tentativa na central (só para slaves AUSENTES). */
export const WIZARD_CENTRAL_BACKOFF_MS = [5000, 15000];

// ── Transporte injetado ──────────────────────────────────────────────────────

/** Resposta crua de um sistema. O transporte nunca lança: erro de rede vira `networkError`. */
export interface WizardHttpResponse {
  /** Status HTTP; null = nenhuma resposta chegou */
  status: number | null;
  /** JSON interpretado; quando o corpo não é JSON, o texto cru */
  body?: unknown;
  /** O corpo veio e é JSON válido */
  bodyParseable?: boolean;
  networkError?: boolean;
  timeout?: boolean;
  aborted?: boolean;
  /** Mensagem curta para o diário (nunca token, chave ou resposta crua) */
  error?: string;
}

export type WizardHttp = (method: string, path: string, body?: unknown) => Promise<WizardHttpResponse>;

export interface WizardHttpSystems {
  /** Caminho relativo a `/api/v1` do GCDR (ex.: `/devices`) */
  gcdr: WizardHttp;
  /** Caminho relativo à API de gestão do Ingestion (ex.: `/devices/lookup`); a autenticação é do host */
  ingestion: WizardHttp;
  /** Caminho absoluto do ThingsBoard (ex.: `/api/device`) */
  tb: WizardHttp;
  /**
   * Caminho na central (ex.: `/api/state`). O primeiro argumento é o uuid do HOST da central física
   * (`centralHostIdOf`: `hardwareId`, ou o `id` quando não há) — nunca use o `id` da entidade para montar a URL.
   */
  central: (centralHostId: string, method: string, path: string, body?: unknown) => Promise<WizardHttpResponse>;
}

/** Identidade do dashboard ATIVO — relida em todo `plan`, `apply`, `lookup` (revalidação do customer). */
export interface RealProvisionerHost {
  customerTB_ID: string;
  gcdrCustomerId: string;
  ingestionCustomerId: string;
  customerName: string;
}

export interface RealProvisionerOptions {
  http: WizardHttpSystems;
  host: () => RealProvisionerHost;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  newId?: () => string;
  /** Q-11 — default `WIZARD_GCDR_ASSET_TYPE` */
  gcdrAssetType?: string;
  /** Q-11 — default `WIZARD_TB_ASSET_TYPE` */
  tbAssetType?: string;
}

type System = 'gcdr' | 'ingestion' | 'tb' | 'central';

interface Call {
  outcome: TransportOutcome;
  status: number | null;
  body: any;
  error: string;
}

interface SendResult {
  outcome: TransportOutcome;
  id?: string;
  error?: string;
  /** Corpo da resposta de sucesso (para aproveitar campos além do id) */
  body?: any;
}

class StorageStop extends Error {
  constructor(public readonly cause: unknown) {
    super('storage');
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM_LABEL: Record<System, string> = { gcdr: 'GCDR', ingestion: 'Ingestion', tb: 'ThingsBoard', central: 'Central' };
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const enc = encodeURIComponent;
const sameText = (a: unknown, b: unknown) => String(a ?? '').trim().toUpperCase() === String(b ?? '').trim().toUpperCase();
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

let fallbackSeq = 0;
function defaultNewId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  // uuid v4 sem `crypto.randomUUID` (o Ingestion exige uuid no id)
  fallbackSeq += 1;
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Lista de uma resposta paginada (GCDR / Ingestion): array, `items`, `data` ou `data.items`. */
export function listOf(body: unknown): any[] {
  if (Array.isArray(body)) return body;
  if (!isObj(body)) return [];
  if (Array.isArray(body.items)) return body.items;
  if (Array.isArray(body.data)) return body.data;
  if (isObj(body.data) && Array.isArray(body.data.items)) return body.data.items;
  return [];
}

/** `/api/state` → slaves; null = resposta fora do formato esperado (`slaves[]` com id inteiro). */
export function parseCentralState(body: unknown): CentralSlave[] | null {
  if (!isObj(body) || !Array.isArray(body.slaves)) return null;
  const out: CentralSlave[] = [];
  for (const s of body.slaves) {
    const id = Number(s?.id);
    if (!isObj(s) || !Number.isInteger(id)) return null;
    out.push({ id, name: String(s.name ?? ''), addr_low: Number(s.addr_low), addr_high: Number(s.addr_high) });
  }
  return out;
}

/** `/api/mqttSyncStatus`: `"enable"` vem como texto JSON (com aspas) ou cru, conforme a versão da central. */
export function parseMqttStatus(body: unknown): MqttStatus {
  if (typeof body !== 'string') return 'unknown';
  const v = body.replace(/"/g, '').trim().toLowerCase();
  return v === 'enable' || v === 'disable' ? v : 'unknown';
}

/** `metadata.centralRole` do GCDR; qualquer outro valor (ou ausência) é "sem papel" — nunca inferido do nome. */
export function centralRoleOf(metadata: unknown): CentralRole | null {
  const v = isObj(metadata) ? metadata.centralRole : null;
  return v === 'entrada' || v === 'lojas' ? v : null;
}

function errorText(r: WizardHttpResponse): string {
  const b = r.body as any;
  const fromBody = isObj(b) ? (isObj(b.error) ? b.error.message : b.error) || b.message : typeof b === 'string' ? b : '';
  const msg = String(r.error || fromBody || '').slice(0, 200);
  if (r.status === null || r.status === undefined) return msg || 'sem resposta';
  return `HTTP ${r.status}${msg ? `: ${msg}` : ''}`;
}

export function createAddDeviceProvisioner(options: RealProvisionerOptions): AddDeviceProvisioner {
  const { http } = options;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = options.now ?? (() => Date.now());
  const newId = options.newId ?? defaultNewId;
  const gcdrAssetType = options.gcdrAssetType ?? WIZARD_GCDR_ASSET_TYPE;
  const tbAssetType = options.tbAssetType ?? WIZARD_TB_ASSET_TYPE;

  const hostNow = (): RealProvisionerHost => {
    const h = options.host() || ({} as RealProvisionerHost);
    return {
      customerTB_ID: String(h.customerTB_ID || ''),
      gcdrCustomerId: String(h.gcdrCustomerId || ''),
      ingestionCustomerId: String(h.ingestionCustomerId || ''),
      customerName: String(h.customerName || ''),
    };
  };

  /**
   * id da ENTIDADE central → uuid do HOST físico (`hardwareId || id`). Preenchido pela árvore do GCDR
   * (toda leitura da árvore atualiza) e, na falta dela, pelo que a operação registrou no aceite.
   * Central sem host conhecido NÃO é chamada: nunca se adivinha o endereço pelo `id`.
   */
  const centralHosts = new Map<string, string>();
  const rememberCentrals = (tree: any) => {
    (Array.isArray(tree?.centrals) ? tree.centrals : []).forEach((c: any) => {
      if (UUID_RE.test(String(c?.id || ''))) centralHosts.set(String(c.id), centralHostIdOf({ id: String(c.id), hardwareId: c.hardwareId }));
    });
  };
  /** Semeia o mapa com o hardware registrado na operação (só para centrais que a árvore ainda não informou). */
  const seedCentralHosts = (op: OperationRecord) => {
    Object.entries(op.centrals || {}).forEach(([id, cj]) => {
      if (!centralHosts.has(id) && cj.hardwareId !== undefined) centralHosts.set(id, centralHostIdOf({ id, hardwareId: cj.hardwareId }));
    });
  };

  /** Uma requisição classificada pelo transporte. `anyBody` = 2xx vale mesmo com corpo vazio/não-JSON. */
  async function call(system: System, method: string, path: string, body?: unknown, o: { centralId?: string; anyBody?: boolean } = {}): Promise<Call> {
    let r: WizardHttpResponse;
    try {
      if (system === 'central') {
        const hostId = centralHosts.get(o.centralId || '');
        r = hostId ? await http.central(hostId, method, path, body) : { status: null, networkError: true, error: 'endereço (hardware) da central desconhecido — o GCDR não foi lido' };
      } else {
        r = await http[system](method, path, body);
      }
    } catch (err) {
      r = { status: null, networkError: true, error: String((err as Error)?.message || err).slice(0, 200) };
    }
    if (!r || typeof r !== 'object') r = { status: null, networkError: true };
    const outcome = classifyTransport({
      status: r.status,
      bodyParseable: r.bodyParseable,
      emptyBodyExpected: o.anyBody,
      networkError: r.networkError,
      timeout: r.timeout,
      aborted: r.aborted,
    });
    let data: any = r.body;
    // GCDR e Ingestion embrulham a resposta em `{ data }`
    if ((system === 'gcdr' || system === 'ingestion') && isObj(data) && 'data' in data && !Array.isArray(data.items)) data = data.data;
    return { outcome, status: r.status ?? null, body: data, error: outcome === 'success' ? '' : `${SYSTEM_LABEL[system]} ${errorText(r)}` };
  }

  const notFound = (c: Call) => c.status === 404;

  // ── Leituras por sistema ───────────────────────────────────────────────────

  async function loadTree(gcdrCustomerId: string): Promise<{ ok: boolean; tree?: any; error?: string }> {
    const r = await call('gcdr', 'GET', `/customers/${enc(gcdrCustomerId)}/tree?deep=1`);
    if (r.outcome !== 'success' || !isObj(r.body)) return { ok: false, error: r.error || 'GCDR: resposta inesperada' };
    const tree = isObj(r.body.tree) ? r.body.tree : r.body;
    rememberCentrals(tree);
    return { ok: true, tree };
  }

  const treeCentrals = (tree: any): any[] => (Array.isArray(tree?.centrals) ? tree.centrals : []).filter((c: any) => UUID_RE.test(String(c?.id || '')));
  const treeDevices = (tree: any): any[] => (Array.isArray(tree?.devices) ? tree.devices : []);
  const treeAssets = (tree: any): any[] => (Array.isArray(tree?.assets) ? tree.assets : []);
  const centralLabel = (c: any) => String(c?.name || c?.displayName || c?.id || '');

  async function readCentralState(centralId: string): Promise<{ ok: boolean; slaves?: CentralSlave[]; error?: string }> {
    const r = await call('central', 'GET', '/api/state', undefined, { centralId });
    if (r.outcome !== 'success') return { ok: false, error: r.error };
    const slaves = parseCentralState(r.body);
    return slaves ? { ok: true, slaves } : { ok: false, error: 'Central: /api/state fora do formato esperado' };
  }

  async function readMqtt(centralId: string): Promise<MqttStatus> {
    const r = await call('central', 'GET', '/api/mqttSyncStatus', undefined, { centralId, anyBody: true });
    return r.outcome === 'success' ? parseMqttStatus(r.body) : 'unknown';
  }

  /** POST do semáforo + releitura: só vale o que a central diz depois. */
  async function setMqtt(centralId: string, intent: 'ENABLE' | 'DISABLE'): Promise<boolean> {
    await call('central', 'POST', '/api/setMqttSyncStatus', { intent }, { centralId, anyBody: true });
    return (await readMqtt(centralId)) === (intent === 'ENABLE' ? 'enable' : 'disable');
  }

  /** TB: asset por nome no TENANT (nomes são únicos por tenant). */
  async function tbAssetByName(name: string): Promise<{ ok: boolean; asset?: any }> {
    const r = await call('tb', 'GET', `/api/tenant/assets?assetName=${enc(name)}`);
    if (notFound(r)) return { ok: true };
    if (r.outcome !== 'success' || !r.body?.id?.id) return { ok: false };
    return { ok: true, asset: r.body };
  }

  /** TB: device por nome no TENANT — o veredito de "nome livre" (nunca a árvore com teto de 1000). */
  async function tbDeviceByName(name: string): Promise<{ ok: boolean; device?: any }> {
    const r = await call('tb', 'GET', `/api/tenant/devices?deviceName=${enc(name)}`);
    if (notFound(r)) return { ok: true };
    if (r.outcome !== 'success' || !r.body?.id?.id) return { ok: false };
    return { ok: true, device: r.body };
  }

  /** GCDR: `GET /devices/exists?name=&customerId=` → `{ exists, count }`. */
  async function gcdrDeviceExists(name: string, gcdrCustomerId: string): Promise<{ ok: boolean; exists?: boolean }> {
    const r = await call('gcdr', 'GET', `/devices/exists?name=${enc(name)}&customerId=${enc(gcdrCustomerId)}&caseSensitive=false`);
    if (r.outcome !== 'success' || !isObj(r.body) || typeof r.body.exists !== 'boolean') return { ok: false };
    return { ok: true, exists: r.body.exists };
  }

  /** GCDR: assets do customer com exatamente este nome (busca paginada, sem o teto da árvore). */
  async function gcdrAssetsByName(name: string, gcdrCustomerId: string): Promise<{ ok: boolean; assets: any[] }> {
    const r = await call('gcdr', 'GET', `/assets?customerId=${enc(gcdrCustomerId)}&search=${enc(name)}&limit=100`);
    if (r.outcome !== 'success') return { ok: false, assets: [] };
    return { ok: true, assets: listOf(r.body).filter((a) => sameText(a?.name, name)) };
  }

  /** Ingestion: assets do customer com exatamente este rótulo. */
  async function ingestionAssetsByLabel(name: string, ingestionCustomerId: string): Promise<{ ok: boolean; assets: any[] }> {
    const r = await call('ingestion', 'GET', `/assets?customerId=${enc(ingestionCustomerId)}&search=${enc(name)}&limit=50`);
    if (r.outcome !== 'success') return { ok: false, assets: [] };
    return { ok: true, assets: listOf(r.body).filter((a) => sameText(a?.label || a?.name, name)) };
  }

  /** Ingestion: pares (gateway, slaveId) já usados. Leitura (`POST /devices/lookup`). */
  async function ingestionPairs(pairs: Array<{ gatewayId: string; slaveId: number }>): Promise<{ ok: boolean; hits: any[]; error?: string }> {
    if (!pairs.length) return { ok: true, hits: [] };
    const r = await call('ingestion', 'POST', '/devices/lookup', { pairs });
    if (r.outcome !== 'success') return { ok: false, hits: [], error: r.error };
    return { ok: true, hits: listOf(r.body).filter((h) => h?.deviceId) };
  }

  // ── Lookups de identidade (resposta perdida / "Verificar de novo") ─────────

  async function lookupTbDevice(p: FrozenItemPlan, h: RealProvisionerHost): Promise<LookupResult> {
    const r = await tbDeviceByName(p.name);
    if (!r.ok) return { ok: false };
    if (!r.device) return { ok: true, found: false };
    return {
      ok: true,
      found: true,
      id: r.device.id.id,
      customerMatches: r.device.customerId?.id === h.customerTB_ID,
      markerMatches: r.device.additionalInfo?.provisioningItemKey === p.itemKey,
    };
  }

  async function lookupGcdrDevice(p: FrozenItemPlan, h: RealProvisionerHost, assetGcdrId: string | undefined): Promise<LookupResult> {
    const r = await call('gcdr', 'GET', `/devices?customerId=${enc(h.gcdrCustomerId)}&search=${enc(p.name)}&limit=100`);
    if (r.outcome !== 'success') return { ok: false };
    const exact = listOf(r.body).filter((d) => String(d?.name ?? '') === p.name);
    if (exact.length > 1) return { ok: true, found: true, ambiguous: true };
    if (!exact.length) {
      // a busca é paginada: "não veio" só vira "ausente" com o `exists` específico confirmando
      const ex = await gcdrDeviceExists(p.name, h.gcdrCustomerId);
      if (!ex.ok || ex.exists) return { ok: false };
      return { ok: true, found: false };
    }
    const d = exact[0];
    return {
      ok: true,
      found: true,
      id: String(d.id),
      customerMatches: !d.customerId || d.customerId === h.gcdrCustomerId,
      markerMatches: d.metadata?.provisioningItemKey === p.itemKey,
      assetMatches: !assetGcdrId || !d.assetId || d.assetId === assetGcdrId,
    };
  }

  async function lookupIngestionDevice(p: FrozenItemPlan, h: RealProvisionerHost): Promise<LookupResult> {
    const r = await call('ingestion', 'GET', `/devices/${enc(p.ingestionId)}`);
    if (notFound(r)) return { ok: true, found: false };
    if (r.outcome !== 'success' || !isObj(r.body) || !r.body.id) return { ok: false };
    const d = r.body;
    return {
      ok: true,
      found: true,
      id: String(d.id),
      customerMatches: d.customerId === h.ingestionCustomerId,
      identityMatches: d.gatewayId === ingestionGatewayIdOf({ id: p.centralId }) && Number(d.slaveId) === p.slaveId && d.name === p.name,
    };
  }

  function slaveLookup(slaves: CentralSlave[], p: FrozenItemPlan): LookupResult {
    const s = slaves.find((x) => x.id === p.slaveId);
    if (!s) return { ok: true, found: false };
    return { ok: true, found: true, id: String(s.id), identityMatches: s.name === p.name && s.addr_low === p.addrLow && s.addr_high === p.addrHigh };
  }

  // ── context() ──────────────────────────────────────────────────────────────

  async function tbCustomerAssets(customerTB_ID: string): Promise<any[] | null> {
    const all: any[] = [];
    for (let page = 0; page < 20; page++) {
      const r = await call('tb', 'GET', `/api/customer/${enc(customerTB_ID)}/assets?pageSize=1000&page=${page}`);
      if (r.outcome !== 'success' || !isObj(r.body)) return null;
      all.push(...(Array.isArray(r.body.data) ? r.body.data : []));
      if (!r.body.hasNext) break;
    }
    return all;
  }

  async function context(): Promise<AddDeviceWizardContext> {
    const h = hostNow();
    if (!h.customerTB_ID) throw new Error('Cliente do dashboard não identificado.');
    if (!h.gcdrCustomerId) throw new Error('Customer sem gcdrCustomerId no ThingsBoard.');
    const loaded = await loadTree(h.gcdrCustomerId);
    if (!loaded.ok) throw new Error('Não foi possível carregar os dados do cliente no GCDR.');
    const tree = loaded.tree;
    const rawPrefix = String(tree?.customer?.metadata?.namePrefix ?? '').trim().toUpperCase();
    const prefix = isValidNamePrefix(rawPrefix) ? rawPrefix : null;
    const gDevices = treeDevices(tree);
    const gAssets = treeAssets(tree);

    // centrais: papel só do metadata; estado da central é melhor esforço (alimenta apenas valores PRELIMINARES)
    const centrals = await Promise.all(
      treeCentrals(tree).map(async (c) => {
        const state = await readCentralState(c.id);
        const gcdrIds = gDevices.filter((d) => d?.centralId === c.id).map((d) => Number(d.slaveId)).filter((n) => Number.isInteger(n));
        return {
          id: String(c.id),
          name: centralLabel(c),
          role: centralRoleOf(c.metadata),
          hardwareId: normalizeHardwareId(c.hardwareId),
          deviceCount: gDevices.filter((d) => d?.centralId === c.id).length,
          ...(state.ok && state.slaves ? { maxSlaveId: Math.max(0, ...gcdrIds, ...state.slaves.map((s) => s.id)) } : {}),
        };
      })
    );

    const tbAssets = await tbCustomerAssets(h.customerTB_ID);
    if (!tbAssets) throw new Error('Não foi possível carregar os assets do cliente no ThingsBoard.');
    const assets = tbAssets
      .filter((a) => a?.id?.id && a?.name)
      .map((a) => {
        const tbId = String(a.id.id);
        // identidade confirmada: `metadata.tbId`. O casamento por nome (único na árvore do customer) é só DESCOBERTA
        const linked = gAssets.find((g) => g?.metadata?.tbId === tbId);
        const sameName = gAssets.filter((g) => sameText(g?.name, a.name));
        const discovered = linked || (sameName.length === 1 ? sameName[0] : null);
        const devices = discovered ? gDevices.filter((d) => d?.assetId === discovered.id) : [];
        const candidates: IdentifierCandidate[] = [];
        const counts = new Map<string, number>();
        devices.forEach((d) => {
          const v = normalizeIdentifier(d?.identifier);
          if (v) counts.set(v, (counts.get(v) || 0) + 1);
        });
        counts.forEach((count, value) => candidates.push({ value, origin: 'devices', count }));
        if (prefix && String(a.name).toUpperCase().startsWith(`${prefix}_`)) {
          const rest = normalizeIdentifier(String(a.name).slice(prefix.length + 1));
          if (rest) candidates.push({ value: rest, origin: 'assetName' });
        }
        const luc = normalizeIdentifier(discovered?.luc ?? discovered?.metadata?.luc);
        if (luc) candidates.push({ value: luc, origin: 'luc' });
        return {
          tbId,
          name: String(a.name),
          ...(linked ? { gcdrId: String(linked.id) } : {}),
          identifierCandidates: candidates,
          deviceCount: devices.length,
          deviceNames: devices.map((d) => String(d?.name || '')).filter(Boolean),
        };
      });

    return {
      customerTB_ID: h.customerTB_ID,
      gcdrCustomerId: h.gcdrCustomerId,
      customerName: h.customerName || String(tree?.customer?.name || ''),
      namePrefix: prefix,
      centrals,
      assets,
    };
  }

  // ── plan() — dry run, sem mutações de negócio ──────────────────────────────

  /** Asset EXISTENTE: identidade por id confirmado + customer, nos três sistemas. */
  async function resolveExistingAsset(
    tbId: string,
    h: RealProvisionerHost
  ): Promise<{ blocker?: { kind: 'fixable' | 'infrastructure'; message: string }; name?: string; gcdrId?: string; ingestionId?: string }> {
    const a = await call('tb', 'GET', `/api/asset/${enc(tbId)}`);
    if (notFound(a) || (a.outcome === 'success' && a.body?.customerId?.id !== h.customerTB_ID)) {
      return { blocker: { kind: 'fixable', message: 'o asset escolhido não pertence a este cliente.' } };
    }
    if (a.outcome !== 'success' || !a.body?.name) return { blocker: { kind: 'infrastructure', message: `ThingsBoard indisponível: não foi possível conferir o asset (${a.error}).` } };
    const name = String(a.body.name);

    // GCDR: vínculo `gcdrAssetId` (SERVER_SCOPE do asset no TB) ou `metadata.tbId` — nunca só o nome
    const attrs = await call('tb', 'GET', `/api/plugins/telemetry/ASSET/${enc(tbId)}/values/attributes/SERVER_SCOPE?keys=gcdrAssetId`);
    if (attrs.outcome !== 'success') return { blocker: { kind: 'infrastructure', message: `ThingsBoard indisponível: não foi possível ler o vínculo do asset ${name}.` } };
    const linkedId = String((Array.isArray(attrs.body) ? attrs.body : []).find((x: any) => x?.key === 'gcdrAssetId')?.value || '');
    let gcdrId: string | undefined;
    if (linkedId) {
      const g = await call('gcdr', 'GET', `/assets/${enc(linkedId)}`);
      if (notFound(g)) return { blocker: { kind: 'infrastructure', message: `o asset ${name} aponta para um asset do GCDR que não existe (gcdrAssetId ${linkedId}). Corrija o vínculo antes de cadastrar.` } };
      if (g.outcome !== 'success' || !isObj(g.body)) return { blocker: { kind: 'infrastructure', message: `GCDR indisponível: não foi possível conferir o asset ${name}.` } };
      if (g.body.customerId && g.body.customerId !== h.gcdrCustomerId) return { blocker: { kind: 'fixable', message: `o asset ${name} está vinculado a um asset de OUTRO cliente no GCDR — conflito.` } };
      gcdrId = linkedId;
    } else {
      const found = await gcdrAssetsByName(name, h.gcdrCustomerId);
      if (!found.ok) return { blocker: { kind: 'infrastructure', message: `GCDR indisponível: não foi possível conferir o asset ${name}.` } };
      const mine = found.assets.filter((g) => g?.metadata?.tbId === tbId);
      if (mine.length > 1) return { blocker: { kind: 'infrastructure', message: `o asset ${name} tem mais de um asset vinculado no GCDR. Corrija antes de cadastrar.` } };
      if (mine.length === 1) gcdrId = String(mine[0].id);
      else if (found.assets.length) {
        // existe um asset de mesmo nome no GCDR, mas sem vínculo confirmado: nome sozinho não é identidade
        return { blocker: { kind: 'infrastructure', message: `o asset ${name} existe no GCDR sem vínculo confirmado com o ThingsBoard (gcdrAssetId / metadata.tbId). Corrija o vínculo antes de cadastrar.` } };
      }
    }

    let ingestionId: string | undefined;
    if (h.ingestionCustomerId) {
      const ing = await ingestionAssetsByLabel(name, h.ingestionCustomerId);
      if (!ing.ok) return { blocker: { kind: 'infrastructure', message: `Ingestion indisponível: não foi possível conferir o asset ${name}.` } };
      if (ing.assets.length > 1) return { blocker: { kind: 'infrastructure', message: `o asset ${name} aparece mais de uma vez no Ingestion deste cliente. Corrija antes de cadastrar.` } };
      if (ing.assets.length === 1) ingestionId = String(ing.assets[0].id);
    }
    return { name, ...(gcdrId ? { gcdrId } : {}), ...(ingestionId ? { ingestionId } : {}) };
  }

  async function plan(items: AddDeviceItemInput[], draftId: string): Promise<AddDeviceBatchPlan> {
    const h = hostNow();
    const blockers: PlanBlocker[] = [];
    const warnings: PlanWarning[] = [];
    const title = (i: number) => `Dispositivo ${i + 1}${items[i]?.label ? ` — ${items[i].label}` : ''}`;
    const prefix = items.find((i) => i.namePrefix)?.namePrefix ?? null;
    const prefixOrigin = items.find((i) => i.namePrefix)?.namePrefixOrigin ?? null;
    let customerName = h.customerName;
    const result = (planned: PlannedItem[], assetsToCreate: AddDeviceBatchPlan['assetsToCreate'], centrals: AddDeviceBatchPlan['centrals']): AddDeviceBatchPlan => ({
      draftId,
      ok: blockers.length === 0,
      customerTB_ID: h.customerTB_ID,
      gcdrCustomerId: h.gcdrCustomerId,
      customerName,
      blockers,
      warnings,
      items: blockers.length === 0 ? planned : [],
      assetsToCreate,
      centrals,
      namePrefix: prefix,
      namePrefixOrigin: prefixOrigin,
    });
    const infra = (message: string) => blockers.push({ kind: 'infrastructure', message });

    // 1–2. customer + GCDR
    if (!h.customerTB_ID || !h.gcdrCustomerId) {
      infra(!h.customerTB_ID ? 'Cliente do dashboard não identificado.' : 'Customer sem gcdrCustomerId no ThingsBoard.');
      return result([], [], []);
    }
    const loaded = await loadTree(h.gcdrCustomerId);
    if (!loaded.ok) {
      infra('GCDR indisponível: não foi possível ler a árvore do cliente.');
      return result([], [], []);
    }
    const tree = loaded.tree;
    if (tree?.customer?.id && tree.customer.id !== h.gcdrCustomerId) {
      infra('O GCDR devolveu a árvore de outro cliente — nada foi gravado.');
      return result([], [], []);
    }
    customerName = customerName || String(tree?.customer?.name || '');
    const centralsOfCustomer = treeCentrals(tree);
    const gDevices = treeDevices(tree);

    // 3–4. cada central do lote
    const centralIds = Array.from(new Set(items.map((i) => i.centralId)));
    const centralsInfo: AddDeviceBatchPlan['centrals'] = [];
    const slavesByCentral: Record<string, CentralSlave[] | undefined> = {};
    const centralName: Record<string, string> = {};
    for (const id of centralIds) {
      const c = centralsOfCustomer.find((x) => x.id === id);
      if (!c) {
        // central de outro shopping (ou shopping trocado com o modal aberto)
        blockers.push({ kind: 'fixable', field: 'central', message: 'A central escolhida não pertence a este cliente — este cadastro pertence a outro shopping? Abra o dashboard correto.' });
        continue;
      }
      centralName[id] = centralLabel(c);
      const state = await readCentralState(id);
      const mqtt: MqttStatus = state.ok ? await readMqtt(id) : 'unknown';
      centralsInfo.push({ id, name: centralName[id], online: state.ok, mqtt, hardwareId: normalizeHardwareId(c.hardwareId) });
      if (!state.ok || !state.slaves) {
        infra(`Central ${centralName[id]} offline ou com resposta inválida.`);
        continue;
      }
      slavesByCentral[id] = state.slaves;
      if (mqtt === 'unknown') infra(`Central ${centralName[id]}: status do MQTT Sync desconhecido.`);
      else if (mqtt === 'disable') {
        warnings.push({ message: `Central ${centralName[id]}: o MQTT Sync já está pausado. A gravação será recusada enquanto outro processo estiver usando a central.` });
      }
    }

    // 8. lote: campos e identificadores
    items.forEach((item, i) => {
      if (!String(item.label || '').trim()) blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'label', message: `${title(i)}: informe a etiqueta.` });
      if (!item.asset) {
        blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'asset', message: `${title(i)}: escolha o asset.` });
        return;
      }
      const idErr = identifierError(item.identifier);
      if (idErr) blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'identifier', message: `${title(i)}: identificador não resolvido. ${idErr}` });
      if (item.asset.mode === 'new' && !isValidNamePrefix(item.namePrefix)) {
        blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'prefix', message: `${title(i)}: asset novo exige o prefixo do cliente.` });
      }
    });

    // 5. slaveIds (sequenciais por central), capacidade e endereço CALCULADO do slaveId (nunca digitado)
    const slaveOf = new Map<string, number>();
    for (const id of centralIds) {
      const slaves = slavesByCentral[id];
      if (!slaves) continue;
      const batch = items.filter((i) => i.centralId === id);
      const used = [...gDevices.filter((d) => d?.centralId === id).map((d) => Number(d.slaveId)), ...slaves.map((s) => s.id)];
      const alloc = allocateSlaveIds(used, batch.length, slaves);
      const skippedMsg = skippedSlaveWarning(centralName[id], alloc.skipped);
      if (skippedMsg) warnings.push({ message: skippedMsg });
      alloc.ids.forEach((slaveId, k) => slaveOf.set(batch[k].itemKey, slaveId));
      if (alloc.overflowIndex >= 0) {
        const first = batch[alloc.overflowIndex];
        blockers.push(capacityBlocker(first.itemKey, title(items.indexOf(first)), centralName[id], alloc.max));
      }
    }
    blockers.push(
      ...validateAddresses(
        items
          .filter((it) => slaveOf.has(it.itemKey))
          .map((it) => {
            const slaveId = slaveOf.get(it.itemKey) as number;
            const addr = modbusAddressFor(slaveId) as { addrLow: number; addrHigh: number };
            return { itemKey: it.itemKey, centralId: it.centralId, slaveId, addrLow: addr.addrLow, addrHigh: addr.addrHigh, title: title(items.indexOf(it)) };
          }),
        slavesByCentral
      )
    );

    // 6. Ingestion: customer, gateway (= `id` da ENTIDADE central, nunca o uuid do hardware) e pares livres
    if (!h.ingestionCustomerId) {
      infra('Customer sem ingestionId no ThingsBoard.');
    } else {
      let gatewaysOk = true;
      for (const id of centralIds) {
        if (!slavesByCentral[id]) continue;
        // só pelo `id` da entidade: sob o uuid do hardware pode existir um gateway "perdido" (auto-criado)
        const gw = await call('ingestion', 'GET', `/gateways/${enc(ingestionGatewayIdOf({ id }))}`);
        if (gw.outcome === 'success' && gw.body?.id) {
          const unnamed = 'name' in gw.body && !String(gw.body.name ?? '').trim();
          if (gw.body.isRegistered === false) {
            gatewaysOk = false;
            infra(`Central ${centralName[id]}: o gateway no Ingestion não está registrado (isRegistered = false${unnamed ? ', sem nome' : ''}). Regularize o gateway antes de cadastrar.`);
            break;
          }
          if (unnamed) warnings.push({ message: `Central ${centralName[id]}: o gateway no Ingestion está sem nome — confira se é o gateway correto desta central.` });
          continue;
        }
        gatewaysOk = false;
        infra(notFound(gw) ? `Central ${centralName[id]} não existe como gateway no Ingestion.` : `Ingestion indisponível: não foi possível conferir o gateway (${gw.error}).`);
        break;
      }
      if (gatewaysOk) {
        const pairs = items.filter((it) => slaveOf.has(it.itemKey)).map((it) => ({ gatewayId: ingestionGatewayIdOf({ id: it.centralId }), slaveId: slaveOf.get(it.itemKey) as number }));
        const lk = await ingestionPairs(pairs);
        if (!lk.ok) infra('Ingestion indisponível: não foi possível conferir os pares central/slave.');
        else if (lk.hits.length) infra(`Ingestion: o par central/slave ${lk.hits[0].slaveId} já está em uso pelo device ${lk.hits[0].deviceId}.`);
      }
    }

    // 7. TB (+ GCDR / Ingestion): assets
    const assetsToCreate: AddDeviceBatchPlan['assetsToCreate'] = [];
    const seenNew = new Map<string, number>();
    const assetOf = new Map<string, PlannedItem['asset']>();
    const existingCache = new Map<string, Awaited<ReturnType<typeof resolveExistingAsset>>>();
    const newCache = new Map<string, { blocker?: PlanBlocker['message']; kind?: 'fixable' | 'infrastructure'; ingestionId?: string }>();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.asset) continue;
      if (item.asset.mode === 'existing') {
        const tbId = item.asset.tbId;
        if (!existingCache.has(tbId)) existingCache.set(tbId, await resolveExistingAsset(tbId, h));
        const r = existingCache.get(tbId)!;
        if (r.blocker || !r.name) {
          blockers.push({ kind: r.blocker?.kind || 'fixable', itemKey: item.itemKey, field: 'asset', message: `${title(i)}: ${r.blocker?.message || 'asset não resolvido.'}` });
          continue;
        }
        const missing: Array<'tb' | 'gcdr' | 'ingestion'> = [];
        if (!r.gcdrId) missing.push('gcdr');
        if (!r.ingestionId) missing.push('ingestion');
        if (missing.length && !assetsToCreate.some((a) => a.name === r.name)) assetsToCreate.push({ name: r.name, systems: missing });
        assetOf.set(item.itemKey, { mode: 'existing', name: r.name, tbId, ...(r.gcdrId ? { gcdrId: r.gcdrId } : {}), ...(r.ingestionId ? { ingestionId: r.ingestionId } : {}) });
        continue;
      }
      if (!isValidNamePrefix(item.namePrefix) || identifierError(item.identifier)) continue;
      const name = assetNameFor(item.namePrefix, item.identifier);
      if (!newCache.has(name)) {
        // veredito de "nome livre": lookup específico no tenant do TB + busca no customer do GCDR
        const tb = await tbAssetByName(name);
        if (!tb.ok) newCache.set(name, { kind: 'infrastructure', blocker: `ThingsBoard indisponível: não foi possível conferir o nome do asset ${name}.` });
        else if (tb.asset && tb.asset.customerId?.id !== h.customerTB_ID) newCache.set(name, { kind: 'fixable', blocker: `o asset ${name} já existe em OUTRO cliente — conflito; nada será criado.` });
        else if (tb.asset) newCache.set(name, { kind: 'fixable', blocker: `o asset ${name} já existe neste cliente — use o asset existente.` });
        else {
          const g = await gcdrAssetsByName(name, h.gcdrCustomerId);
          const ing = h.ingestionCustomerId ? await ingestionAssetsByLabel(name, h.ingestionCustomerId) : { ok: true, assets: [] as any[] };
          if (!g.ok) newCache.set(name, { kind: 'infrastructure', blocker: `GCDR indisponível: não foi possível conferir o nome do asset ${name}.` });
          else if (g.assets.length) newCache.set(name, { kind: 'infrastructure', blocker: `o asset ${name} já existe no GCDR deste cliente, mas não no ThingsBoard. Regularize o asset antes de cadastrar.` });
          else if (!ing.ok) newCache.set(name, { kind: 'infrastructure', blocker: `Ingestion indisponível: não foi possível conferir o asset ${name}.` });
          else if (ing.assets.length > 1) newCache.set(name, { kind: 'infrastructure', blocker: `o asset ${name} aparece mais de uma vez no Ingestion deste cliente. Corrija antes de cadastrar.` });
          else newCache.set(name, ing.assets.length === 1 ? { ingestionId: String(ing.assets[0].id) } : {});
        }
      }
      const verdict = newCache.get(name)!;
      if (verdict.blocker) {
        blockers.push({ kind: verdict.kind || 'fixable', itemKey: item.itemKey, field: 'asset', message: `${title(i)}: ${verdict.blocker}` });
        continue;
      }
      const earlier = seenNew.get(name);
      if (earlier !== undefined && !item.sharedNewAssetConfirmed) {
        blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'asset', message: `${title(i)}: cria o mesmo asset ${name} do dispositivo ${earlier + 1}. Confirme "usar o mesmo asset".` });
        continue;
      }
      if (earlier === undefined) {
        seenNew.set(name, i);
        assetsToCreate.push({ name, systems: verdict.ingestionId ? ['tb', 'gcdr'] : ['tb', 'gcdr', 'ingestion'] });
      }
      assetOf.set(item.itemKey, { mode: 'new', name, ...(verdict.ingestionId ? { ingestionId: verdict.ingestionId } : {}) });
    }

    // nomes: livres no TENANT do TB e no customer do GCDR (lookups específicos), com `_n` em colisão.
    // A árvore (teto de 1000) só adianta colisões conhecidas; quem decide é o lookup.
    const taken = gDevices.map((d) => String(d?.name || '')).filter(Boolean);
    const planned: PlannedItem[] = [];
    let namesOk = true;
    for (let i = 0; i < items.length && namesOk; i++) {
      const item = items[i];
      const asset = assetOf.get(item.itemKey);
      const slaveId = slaveOf.get(item.itemKey);
      const addr = slaveId === undefined ? null : modbusAddressFor(slaveId);
      if (!asset || slaveId === undefined || !addr) continue;
      const built = deviceNameFor({ namePrefix: item.namePrefix, identifier: item.identifier, asset });
      if (!built) {
        blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'identifier', message: `${title(i)}: não foi possível montar o nome do dispositivo.` });
        continue;
      }
      let name = '';
      for (let tries = 0; tries < 60; tries++) {
        const candidate = nextNameSuffix(built.base, taken);
        const tb = await tbDeviceByName(candidate);
        const g = tb.ok && !tb.device ? await gcdrDeviceExists(candidate, h.gcdrCustomerId) : { ok: tb.ok, exists: true };
        if (!tb.ok || !g.ok) {
          infra(`Não foi possível conferir se o nome "${candidate}" está livre (${!tb.ok ? 'ThingsBoard' : 'GCDR'} indisponível).`);
          namesOk = false;
          break;
        }
        if (!tb.device && !g.exists) {
          name = candidate;
          break;
        }
        taken.push(candidate);
      }
      if (!namesOk) break;
      if (!name) {
        blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'identifier', message: `${title(i)}: não há sufixo livre para "${built.base}".` });
        continue;
      }
      if (name !== built.base) warnings.push({ itemKey: item.itemKey, message: `${title(i)}: "${built.base}" já existe; o nome será "${name}".` });
      taken.push(name);
      planned.push({
        itemKey: item.itemKey,
        name,
        label: String(item.label).trim(),
        identifier: normalizeIdentifier(item.identifier),
        identifierOrigin: item.identifierOrigin || (asset.mode === 'new' ? 'new' : 'typed'),
        deviceProfile: WIZARD_DEVICE_PROFILE,
        asset,
        centralId: item.centralId,
        slaveId,
        addrLow: addr.addrLow,
        addrHigh: addr.addrHigh,
        ingestionId: newId(),
        ...(item.commercial && Object.keys(item.commercial).length ? { commercial: { ...item.commercial } } : {}),
      });
    }
    return result(planned, assetsToCreate, centralsInfo);
  }

  // ── apply() ────────────────────────────────────────────────────────────────

  async function apply(opIn: OperationRecord, onEvent: (e: WizardStepEvent) => void, persist: (op: OperationRecord) => void): Promise<AddDeviceBatchResult> {
    const op: OperationRecord = copy(opIn);
    op.attempts += 1;
    const attempt = op.attempts;
    const h = hostNow();
    const emit = (e: Omit<WizardStepEvent, 'batchId' | 'attempt'>) => {
      try {
        onEvent({ batchId: op.batchId, attempt, ...e });
      } catch {
        /* o listener não derruba a gravação */
      }
    };
    const save = () => {
      try {
        persist(copy(op));
      } catch (err) {
        throw new StorageStop(err);
      }
    };
    const safeSave = () => {
      try {
        persist(copy(op));
      } catch {
        /* armazenamento indisponível: o diário segue em memória */
      }
    };

    const itemsOf = (centralId: string) => op.plan.filter((p) => p.centralId === centralId);
    const isClosed = (p: FrozenItemPlan) => ['done', 'resolved-manually'].includes(op.items[p.itemKey].status);
    const centralName: Record<string, string> = {};
    const nameOfCentral = (id: string) => centralName[id] || id;
    const mqttRestoreFailed: string[] = [];
    const replannable: string[] = [];
    let outcome: BatchOutcome | null = null;
    let message: string | undefined;
    let storageStopped = false;

    const finish = (): AddDeviceBatchResult => {
      op.plan.forEach((p) => {
        op.items[p.itemKey].status = deriveItemStatus(op.items[p.itemKey]);
      });
      const devices: ProvisionedDevice[] = [];
      op.plan.forEach((p) => {
        const j = op.items[p.itemKey];
        if (j.status === 'done' && !op.announced.includes(p.itemKey)) {
          op.announced.push(p.itemKey);
          devices.push({
            itemKey: p.itemKey,
            centralId: p.centralId,
            tbId: j.tb.id || '',
            name: p.name,
            label: p.label,
            identifier: p.identifier,
            deviceProfile: p.deviceProfile,
            gcdrDeviceId: j.gcdr.id || '',
            ingestionId: p.ingestionId,
          });
        }
      });
      if (!storageStopped) safeSave();
      const statuses = op.plan.map((p) => op.items[p.itemKey].status);
      let final: BatchOutcome;
      if (storageStopped) final = 'storage-stop';
      else if (outcome === 'blocked') final = 'blocked';
      else if (statuses.every((s) => s === 'done' || s === 'resolved-manually')) final = 'done';
      else if (statuses.includes('pending-reconciliation')) final = 'reconcile';
      else if (statuses.includes('conflict') || outcome === 'conflict') final = 'conflict';
      else final = 'partial';
      const pending = op.plan
        .filter((p) => !['done', 'resolved-manually'].includes(op.items[p.itemKey].status))
        .map((p) => {
          const j = op.items[p.itemKey];
          const reason =
            [j.gcdr, j.ingestion, j.tb, j.central].map((s) => s.lastError).filter(Boolean)[0] ||
            (j.status === 'planned' ? 'Ainda não gravado.' : j.status === 'in-progress' ? 'Gravação incompleta.' : 'Precisa de verificação.');
          return { itemKey: p.itemKey, status: j.status, reason: String(reason) };
        });
      return {
        batchId: op.batchId,
        attempt,
        outcome: final,
        op,
        devices,
        pending,
        ...(message ? { message } : {}),
        ...(mqttRestoreFailed.length ? { mqttRestoreFailed } : {}),
        ...(replannable.length ? { replannable } : {}),
      };
    };

    /** Garante um recurso: intenção no diário → POST → resultado no diário (com lookup se preciso). */
    async function ensure(j: SystemJournal, send: () => Promise<SendResult>, lookup: () => Promise<LookupResult>, onCreated?: (body: any) => void): Promise<ResourceState> {
      if (isPresent(j)) return j.state;
      if (j.state === 'inconclusive' || j.state === 'conflicting') {
        // intenção anterior sem desfecho (aba fechada / resposta perdida): nunca reenviar às cegas
        const found = await lookup();
        const st = classifyLookup(found);
        if (st !== 'absent') {
          j.state = st;
          if (st === 'owned' && found.id) j.id = found.id;
          if (st === 'owned') delete j.lastError;
          save();
          return st;
        }
        j.state = 'absent';
      }
      for (let tries = 0; tries < 2; tries++) {
        const before = j.state;
        j.state = 'inconclusive';
        j.attempt = (j.attempt || 0) + 1;
        try {
          save();
        } catch (err) {
          j.state = before;
          j.attempt -= 1;
          throw err;
        }
        const r = await send();
        if (r.outcome === 'success' && r.id) {
          j.state = 'created';
          j.id = r.id;
          delete j.lastError;
          onCreated?.(r.body);
          save();
          return j.state;
        }
        if (r.outcome === 'rejected') {
          j.state = 'absent';
          j.lastError = r.error || 'rejeitado';
          save();
          return j.state;
        }
        // resposta perdida, 409 ou 2xx sem id: pode ter gravado ⇒ lookup antes de qualquer reenvio
        const found = await lookup();
        j.state = resolveResourceState(r.outcome === 'success' ? 'lost' : r.outcome, found);
        if (j.state === 'owned' && found.id) {
          j.id = found.id;
          delete j.lastError;
        } else {
          j.lastError = r.error || 'resposta perdida';
        }
        save();
        // ausente após resposta PERDIDA ⇒ o MESMO pedido congelado pode ser reenviado (uma vez);
        // ausente após "já existe" ⇒ a identidade é de outro recurso que o lookup não enxerga: conflito
        if (j.state === 'absent' && r.outcome === 'conflict') {
          j.state = 'conflicting';
          save();
        }
        if (j.state !== 'absent') return j.state;
      }
      return j.state;
    }

    /** POST de criação → resultado de transporte + id. `mayExist` = rejeição que significa "já existe". */
    async function post(system: System, path: string, body: unknown, idOf: (b: any) => unknown, mayExist?: RegExp): Promise<SendResult> {
      const r = await call(system, 'POST', path, body);
      if (r.outcome === 'success') {
        const id = idOf(r.body);
        return id ? { outcome: 'success', id: String(id), body: r.body } : { outcome: 'lost', error: `${SYSTEM_LABEL[system]} não devolveu o id.` };
      }
      if (r.outcome === 'rejected' && mayExist && mayExist.test(r.error)) return { outcome: 'conflict', error: r.error };
      return { outcome: r.outcome, error: r.error };
    }

    const run = async (): Promise<void> => {
      save();

      // ── Revalidação do customer (dashboard ativo × operação) ──────────────
      const block = (msg: string, centralId?: string) => {
        outcome = 'blocked';
        message = msg;
        emit({ system: 'preflight', status: 'error', ...(centralId ? { centralId } : {}), message: msg });
      };
      const foreign = `Este cadastro pertence a outro shopping (${op.customerName || op.customerTB_ID}) — abra o dashboard correto.`;
      if (!h.customerTB_ID || h.customerTB_ID !== op.customerTB_ID || h.gcdrCustomerId !== op.gcdrCustomerId) return block(foreign);
      // desfazer aceito ⇒ a gravação deste lote acabou (o `finally` ainda retoma o MQTT, se houver obrigação)
      if (op.undo) return block('O desfazer deste lote já foi aceito: a gravação não pode ser retomada. Nenhuma nova gravação foi feita.');
      const working = Object.keys(op.centrals).filter((id) => itemsOf(id).some((p) => !isClosed(p)));
      const pendingAssetWork = (Object.values(op.assets) as AssetJournal[]).some((a) => isPresent(a.tb) && isPresent(a.gcdr) && (a.link !== 'done' || a.relation !== 'done'));

      const states: Record<string, CentralSlave[]> = {};
      const mqttNow: Record<string, MqttStatus> = {};
      seedCentralHosts(op);
      if (!(working.length || pendingAssetWork) && Object.entries(op.centrals).some(([id, cj]) => cj.mqtt.restoreRequired && !centralHosts.has(id))) {
        // só falta retomar o MQTT de uma central cujo endereço este registro (antigo) não guardou: lê o GCDR
        await loadTree(h.gcdrCustomerId);
      }
      if (working.length || pendingAssetWork) {
        if (!h.ingestionCustomerId) return block('Customer sem ingestionId no ThingsBoard. Nenhuma nova gravação foi feita.');
        const loaded = await loadTree(h.gcdrCustomerId);
        if (!loaded.ok) return block('GCDR indisponível: não foi possível revalidar o cliente. Nenhuma nova gravação foi feita.');
        if (loaded.tree?.customer?.id && loaded.tree.customer.id !== h.gcdrCustomerId) return block(foreign);
        const centralsOfCustomer = treeCentrals(loaded.tree);
        for (const id of Object.keys(op.centrals)) {
          const c = centralsOfCustomer.find((x) => x.id === id);
          if (c) centralName[id] = centralLabel(c);
          else if (working.includes(id)) return block(`A central ${id} não pertence mais a este cliente no GCDR. Nenhuma nova gravação foi feita.`, id);
          if (!c) continue;
          // hardware da central: o plano foi validado contra uma máquina; se ela foi trocada depois, parar
          const hw = normalizeHardwareId(c.hardwareId);
          const recorded = op.centrals[id].hardwareId;
          if (recorded !== undefined && centralHostIdOf({ id, hardwareId: recorded }) !== centralHostIdOf({ id, hardwareId: hw })) {
            // a retomada do MQTT (se houver) vai para o hardware em que a pausa foi feita
            centralHosts.set(id, centralHostIdOf({ id, hardwareId: recorded }));
            return block(`O hardware da central ${centralName[id]} mudou no GCDR depois do aceite do plano. Nenhuma nova gravação foi feita — confira a central e refaça o cadastro.`, id);
          }
          op.centrals[id].hardwareId = hw;
        }
        // posse de cada asset EXISTENTE do plano (TB: customer; GCDR: customerId)
        const checked = new Set<string>();
        for (const p of op.plan) {
          if (isClosed(p) || p.asset.mode !== 'existing' || !p.asset.tbId || checked.has(p.asset.tbId)) continue;
          checked.add(p.asset.tbId);
          const a = await call('tb', 'GET', `/api/asset/${enc(p.asset.tbId)}`);
          if (notFound(a) || (a.outcome === 'success' && a.body?.customerId?.id !== h.customerTB_ID)) return block(`O asset ${p.asset.name} não pertence mais a este cliente no ThingsBoard. Nenhuma nova gravação foi feita.`);
          if (a.outcome !== 'success') return block(`ThingsBoard indisponível: não foi possível revalidar o asset ${p.asset.name}. Nenhuma nova gravação foi feita.`);
          if (p.asset.gcdrId) {
            const g = await call('gcdr', 'GET', `/assets/${enc(p.asset.gcdrId)}`);
            if (notFound(g) || (g.outcome === 'success' && isObj(g.body) && g.body.customerId && g.body.customerId !== h.gcdrCustomerId)) return block(`O asset ${p.asset.name} não pertence mais a este cliente no GCDR. Nenhuma nova gravação foi feita.`);
            if (g.outcome !== 'success') return block(`GCDR indisponível: não foi possível revalidar o asset ${p.asset.name}. Nenhuma nova gravação foi feita.`);
          }
        }
      }

      // ── Pre-flight (por central): leituras, sem escrita ───────────────────
      for (const id of working) {
        const cj = op.centrals[id];
        emit({ system: 'preflight', status: 'running', centralId: id });
        const state = await readCentralState(id);
        const mqtt: MqttStatus = state.ok ? await readMqtt(id) : 'unknown';
        if (!state.ok || !state.slaves || mqtt === 'unknown') {
          return block(`Central ${nameOfCentral(id)} inacessível ou com status do MQTT desconhecido. Nenhuma nova gravação foi feita.`, id);
        }
        const ours = cj.mqtt.restoreRequired || cj.mqtt.pausedByUs;
        if (mqtt === 'disable' && !ours) {
          outcome = 'conflict';
          message = 'MQTT Sync desta central já está pausado por outro processo. Aguarde e tente de novo.';
          emit({ system: 'mqtt', status: 'conflict', centralId: id, message, mqtt: { initial: mqtt, pausedByUs: false } });
          return;
        }
        if (!ours) cj.mqtt.initial = mqtt;
        states[id] = state.slaves;
        mqttNow[id] = mqtt;

        // pares (gateway, slaveId) no Ingestion: só o Ingestion impõe a unicidade na escrita (Q-13)
        const open = itemsOf(id).filter((p) => !isClosed(p) && !isPresent(op.items[p.itemKey].central));
        const lk = await ingestionPairs(open.filter((p) => !isPresent(op.items[p.itemKey].ingestion)).map((p) => ({ gatewayId: ingestionGatewayIdOf({ id }), slaveId: p.slaveId })));
        if (!lk.ok) return block(`Ingestion indisponível: não foi possível conferir os pares da central ${nameOfCentral(id)}. Nenhuma nova gravação foi feita.`, id);

        // slaveIds / endereços congelados ainda livres?
        for (const p of open) {
          const j = op.items[p.itemKey];
          const sameId = state.slaves.find((s) => s.id === p.slaveId);
          const mine = !!sameId && sameId.name === p.name && sameId.addr_low === p.addrLow && sameId.addr_high === p.addrHigh;
          const pairTaken = state.slaves.find((s) => s.id !== p.slaveId && s.addr_low === p.addrLow && s.addr_high === p.addrHigh);
          const ingTaken = isPresent(j.ingestion) ? undefined : lk.hits.find((x) => Number(x.slaveId) === p.slaveId && String(x.deviceId) !== p.ingestionId);
          if ((sameId && !mine) || pairTaken || ingTaken) {
            outcome = 'conflict';
            const why =
              sameId && !mine
                ? `o slaveId ${p.slaveId} agora pertence a "${sameId.name}"`
                : pairTaken
                  ? `o endereço ${p.addrLow}/${p.addrHigh} agora é usado por "${pairTaken.name}"`
                  : `o par central/slave ${p.slaveId} agora é do device ${ingTaken?.deviceId} no Ingestion`;
            if (itemHasEffects(j)) {
              j.central = { ...j.central, state: 'conflicting', lastError: `Conflito: ${why}.` };
            } else {
              j.central = { ...j.central, state: 'absent', lastError: `Conflito: ${why}. Replaneje este item.` };
              replannable.push(p.itemKey);
            }
            emit({ system: 'preflight', status: 'conflict', centralId: id, itemKey: p.itemKey, resourceState: j.central.state, message: j.central.lastError });
          } else if (j.central.state === 'conflicting') {
            j.central = { state: 'absent', ...(j.central.attempt ? { attempt: j.central.attempt } : {}) };
          }
        }
        emit({ system: 'preflight', status: outcome === 'conflict' ? 'conflict' : 'ok', centralId: id });
      }
      if (outcome === 'conflict') {
        message = 'Um slaveId ou endereço do plano congelado foi tomado. Nada novo foi gravado.';
        save();
        return;
      }

      // ── Guarda do MQTT: intenção → DISABLE → pausedByUs ───────────────────
      for (const id of working) {
        const cj = op.centrals[id];
        if (mqttNow[id] === 'disable' && (cj.mqtt.restoreRequired || cj.mqtt.pausedByUs)) {
          emit({ system: 'mqtt', status: 'skipped', centralId: id, mqtt: { initial: cj.mqtt.initial, pausedByUs: true }, message: 'MQTT Sync já pausado por esta operação.' });
          continue;
        }
        cj.mqtt.restoreRequired = true;
        delete cj.mqtt.restoredAt;
        save();
        emit({ system: 'mqtt', status: 'running', centralId: id, mqtt: { initial: cj.mqtt.initial, pausedByUs: false } });
        if (!(await setMqtt(id, 'DISABLE'))) {
          // a obrigação de retomar fica registrada: o `finally` tenta o ENABLE de qualquer forma
          return block(`Não foi possível pausar o MQTT Sync da central ${nameOfCentral(id)}. Nenhum dispositivo foi gravado.`, id);
        }
        cj.mqtt.pausedByUs = true;
        save();
        emit({ system: 'mqtt', status: 'ok', centralId: id, mqtt: { initial: cj.mqtt.initial, pausedByUs: true } });
      }

      // ── Step 0 — assets: TB → GCDR → Ingestion → relação → vínculo (por último) ──
      const assetFailed = new Set<string>();
      const assetIds = new Map<string, { tbId?: string; gcdrId?: string; ingestionId?: string }>();
      op.plan.forEach((p) => {
        if (!assetIds.has(p.asset.name)) assetIds.set(p.asset.name, { tbId: p.asset.tbId, gcdrId: p.asset.gcdrId, ingestionId: p.asset.ingestionId });
      });
      for (const [name, aj] of Object.entries(op.assets) as Array<[string, AssetJournal]>) {
        const hasOpenItems = op.plan.some((p) => p.asset.name === name && !isClosed(p));
        const linkRetry = isPresent(aj.tb) && isPresent(aj.gcdr) && (aj.link !== 'done' || aj.relation !== 'done');
        if (!hasOpenItems && !linkRetry) continue;
        const ids = assetIds.get(name) || {};
        emit({ system: 'asset', status: 'running', message: name });
        const marker = { provisioningBatchId: op.batchId };
        // TB
        if (ids.tbId && !isPresent(aj.tb)) aj.tb = { state: 'owned', id: ids.tbId };
        const tbState = await ensure(
          aj.tb,
          () =>
            post(
              'tb',
              '/api/asset',
              { name, type: tbAssetType, label: name, customerId: { id: h.customerTB_ID, entityType: 'CUSTOMER' }, additionalInfo: { ...marker, source: WIZARD_SOURCE_MARKER } },
              (b) => b?.id?.id,
              /already exists|já existe/i
            ),
          async () => {
            const r = await tbAssetByName(name);
            if (!r.ok) return { ok: false };
            if (!r.asset) return { ok: true, found: false };
            return { ok: true, found: true, id: r.asset.id.id, customerMatches: r.asset.customerId?.id === h.customerTB_ID, markerMatches: r.asset.additionalInfo?.provisioningBatchId === op.batchId };
          }
        );
        // GCDR
        if (ids.gcdrId && !isPresent(aj.gcdr)) aj.gcdr = { state: 'owned', id: ids.gcdrId };
        const gcdrState = isPresent(aj.tb)
          ? await ensure(
              aj.gcdr,
              () =>
                post(
                  'gcdr',
                  '/assets',
                  { customerId: h.gcdrCustomerId, parentAssetId: null, name, displayName: name, code: name, type: gcdrAssetType, metadata: { tbId: aj.tb.id, ...marker, source: WIZARD_SOURCE_MARKER } },
                  (b) => b?.id || b?.asset?.id
                ),
              async () => {
                const r = await gcdrAssetsByName(name, h.gcdrCustomerId);
                if (!r.ok) return { ok: false };
                if (!r.assets.length) return { ok: true, found: false };
                if (r.assets.length > 1) return { ok: true, found: true, ambiguous: true };
                const a = r.assets[0];
                return { ok: true, found: true, id: String(a.id), customerMatches: !a.customerId || a.customerId === h.gcdrCustomerId, markerMatches: a.metadata?.tbId === aj.tb.id };
              }
            )
          : 'absent';
        // Ingestion
        if (ids.ingestionId && !isPresent(aj.ingestion)) aj.ingestion = { state: 'owned', id: ids.ingestionId };
        const ingState = isPresent(aj.gcdr)
          ? await ensure(
              aj.ingestion,
              () => post('ingestion', '/assets', { label: name, customerId: h.ingestionCustomerId, status: 'active' }, (b) => b?.id),
              async () => {
                const r = await ingestionAssetsByLabel(name, h.ingestionCustomerId);
                if (!r.ok) return { ok: false };
                if (!r.assets.length) return { ok: true, found: false };
                if (r.assets.length > 1) return { ok: true, found: true, ambiguous: true };
                return { ok: true, found: true, id: String(r.assets[0].id), customerMatches: true };
              }
            )
          : 'absent';
        if (![tbState, gcdrState, ingState].every((s) => s === 'created' || s === 'owned')) {
          assetFailed.add(name);
          const why = [aj.tb, aj.gcdr, aj.ingestion].map((s) => s.lastError).filter(Boolean)[0];
          emit({ system: 'asset', status: 'error', message: `${name}: asset incompleto — os itens deste asset não foram gravados.${why ? ` (${why})` : ''}` });
          continue;
        }
        assetIds.set(name, { tbId: aj.tb.id, gcdrId: aj.gcdr.id, ingestionId: aj.ingestion.id });
        // relação CUSTOMER → ASSET (idempotente no ThingsBoard)
        if (aj.relation !== 'done') {
          const rel = await call(
            'tb',
            'POST',
            '/api/relation',
            { from: { id: h.customerTB_ID, entityType: 'CUSTOMER' }, to: { id: aj.tb.id, entityType: 'ASSET' }, type: 'Contains', typeGroup: 'COMMON' },
            { anyBody: true }
          );
          if (rel.outcome === 'success') aj.relation = 'done';
          save();
        }
        // vínculo por ÚLTIMO: só depois do id do GCDR confirmado. Falha ⇒ `link-pending` (tentado na retomada)
        if (aj.link !== 'done') {
          const link = await call(
            'tb',
            'POST',
            `/api/plugins/telemetry/ASSET/${enc(String(aj.tb.id))}/attributes/SERVER_SCOPE`,
            { gcdrAssetId: aj.gcdr.id, gcdrCustomerId: h.gcdrCustomerId },
            { anyBody: true }
          );
          aj.link = link.outcome === 'success' ? 'done' : 'link-pending';
          save();
        }
        emit({ system: 'asset', status: 'ok', message: aj.link === 'link-pending' ? `${name}: vínculo gcdrAssetId pendente` : name, id: aj.tb.id });
      }

      // ── Steps 1–3 — por item, sequencial, fail-fast ───────────────────────
      let profileRef: { id: string; entityType: 'DEVICE_PROFILE' } | null | undefined;
      const deviceProfileRef = async (profile: string) => {
        if (profileRef !== undefined) return profileRef;
        const r = await call('tb', 'GET', `/api/deviceProfileInfos?pageSize=50&page=0&textSearch=${enc(profile)}`);
        const hit = r.outcome === 'success' ? (Array.isArray(r.body?.data) ? r.body.data : []).find((x: any) => x?.name === profile) : null;
        profileRef = hit?.id?.id ? { id: hit.id.id, entityType: 'DEVICE_PROFILE' } : null;
        return profileRef;
      };

      for (const p of op.plan) {
        const j = op.items[p.itemKey];
        if (isClosed(p) || itemReadyForCentral(j)) continue;
        if (assetFailed.has(p.asset.name)) break;
        const ids = assetIds.get(p.asset.name) || {};
        const base = { itemKey: p.itemKey, centralId: p.centralId };
        const report = (system: 'gcdr' | 'ingestion' | 'tb', sj: SystemJournal, ok = isPresent(sj)) => {
          emit({
            ...base,
            system,
            status: ok ? 'ok' : sj.state === 'conflicting' ? 'conflict' : sj.state === 'inconclusive' ? 'pending-reconciliation' : 'error',
            resourceState: sj.state,
            ...(sj.id ? { id: sj.id } : {}),
            ...(sj.lastError && !ok ? { message: sj.lastError } : {}),
          });
          return ok;
        };
        if (!ids.tbId || !ids.gcdrId || !ids.ingestionId) {
          j.gcdr.lastError = `Asset ${p.asset.name} sem id confirmado em ${[!ids.tbId && 'ThingsBoard', !ids.gcdrId && 'GCDR', !ids.ingestionId && 'Ingestion'].filter(Boolean).join(' / ')}.`;
          save();
          report('gcdr', j.gcdr, false);
          break;
        }

        // 1. GCDR (fonte da verdade)
        emit({ ...base, system: 'gcdr', status: 'running' });
        await ensure(
          j.gcdr,
          () =>
            post(
              'gcdr',
              '/devices',
              {
                assetId: ids.gcdrId,
                name: p.name,
                type: 'METER',
                deviceType: p.deviceProfile,
                deviceProfile: p.deviceProfile,
                label: p.label,
                displayName: p.label,
                identifier: p.identifier,
                slaveId: p.slaveId,
                centralId: p.centralId,
                metadata: {
                  myioType: p.deviceProfile,
                  channels: [],
                  addr_low: p.addrLow,
                  addr_high: p.addrHigh,
                  provisioningBatchId: op.batchId,
                  provisioningItemKey: p.itemKey,
                  source: WIZARD_SOURCE_MARKER,
                },
              },
              (b) => b?.id || b?.device?.id,
              /already exists|já existe|duplicate/i
            ),
          () => lookupGcdrDevice(p, h, ids.gcdrId)
        );
        if (!report('gcdr', j.gcdr)) break;

        // 2. Ingestion — `id` congelado; o par (gateway, slaveId) é único no banco (Q-13: HTTP 400, não 409)
        emit({ ...base, system: 'ingestion', status: 'running' });
        await ensure(
          j.ingestion,
          () =>
            post(
              'ingestion',
              '/devices',
              { id: p.ingestionId, name: p.name, deviceType: 'energy', customerId: h.ingestionCustomerId, assetId: ids.ingestionId, gatewayId: ingestionGatewayIdOf({ id: p.centralId }), slaveId: p.slaveId, multipliers: {} },
              (b) => b?.id || p.ingestionId,
              /duplicate key|devices_gateway_id_slave_id_key|devices_pkey|already exists/i
            ),
          () => lookupIngestionDevice(p, h)
        );
        if (!report('ingestion', j.ingestion)) break;

        // 3. TB: POST com o marcador (atômico com o device) → dono → relação → atributos.
        //    Mesma sequência de `createManualDevice` com `compensateOnError: false` (sem DELETE),
        //    feita aqui para que cada resposta passe pela classificação de transporte.
        emit({ ...base, system: 'tb', status: 'running' });
        let ownerSet = false;
        const wasPresent = isPresent(j.tb);
        await ensure(
          j.tb,
          async () => {
            const ref = await deviceProfileRef(p.deviceProfile);
            return post(
              'tb',
              '/api/device',
              {
                name: p.name,
                label: p.label,
                ...(ref ? { deviceProfileId: ref } : { type: p.deviceProfile }),
                customerId: { id: h.customerTB_ID, entityType: 'CUSTOMER' },
                additionalInfo: { provisioningBatchId: op.batchId, provisioningItemKey: p.itemKey },
              },
              (b) => b?.id?.id,
              /already exists|já existe/i
            );
          },
          () => lookupTbDevice(p, h),
          (body) => {
            ownerSet = body?.customerId?.id === h.customerTB_ID;
          }
        );
        if (isPresent(j.tb) && j.tb.completion !== 'done') {
          const deviceId = String(j.tb.id);
          let completed = true;
          const fail = (msg: string, state?: ResourceState) => {
            j.tb.lastError = msg;
            if (state) j.tb.state = state;
            completed = false;
            save();
          };
          // antes de reaproveitar um id (retomada / lookup): conferir customer e marcador
          if (wasPresent || j.tb.state === 'owned') {
            const d = await call('tb', 'GET', `/api/device/${enc(deviceId)}`);
            if (d.outcome !== 'success' || !d.body?.id?.id) fail(`Não foi possível conferir o device no ThingsBoard (${d.error || 'resposta inesperada'}).`);
            else if (d.body.additionalInfo?.provisioningItemKey !== p.itemKey || d.body.name !== p.name) fail('O device do ThingsBoard com este id não tem o marcador deste item.', 'conflicting');
            else ownerSet = d.body.customerId?.id === h.customerTB_ID;
          }
          const cid = enc(h.customerTB_ID);
          const stepsTb: Array<{ step: Exclude<TbCompletion, 'done'>; run: () => Promise<Call | null> }> = [
            {
              step: 'owner',
              run: async () => {
                if (ownerSet) return null;
                const r = await call('tb', 'POST', `/api/owner/CUSTOMER/${cid}/DEVICE/${enc(deviceId)}`, undefined, { anyBody: true });
                return r.outcome === 'success' ? r : call('tb', 'POST', `/api/customer/${cid}/device/${enc(deviceId)}`, undefined, { anyBody: true });
              },
            },
            {
              step: 'relation',
              run: () =>
                call('tb', 'POST', '/api/relation', { from: { id: ids.tbId, entityType: 'ASSET' }, to: { id: deviceId, entityType: 'DEVICE' }, type: 'Contains', typeGroup: 'COMMON' }, { anyBody: true }),
            },
            {
              step: 'attrs',
              run: () =>
                call(
                  'tb',
                  'POST',
                  `/api/plugins/telemetry/DEVICE/${enc(deviceId)}/attributes/SERVER_SCOPE`,
                  {
                    centralId: p.centralId,
                    slaveId: p.slaveId,
                    addrLow: p.addrLow,
                    addrHigh: p.addrHigh,
                    ingestionId: p.ingestionId,
                    gcdrDeviceId: j.gcdr.id,
                    identifier: p.identifier,
                    deviceProfile: p.deviceProfile,
                    provisioningBatchId: op.batchId,
                    provisioningItemKey: p.itemKey,
                    ...(p.commercial || {}),
                  },
                  { anyBody: true }
                ),
            },
          ];
          if (completed) {
            const from = Math.max(0, stepsTb.findIndex((s) => s.step === (j.tb.completion || 'owner')));
            for (const s of stepsTb.slice(from)) {
              j.tb.completion = s.step;
              save();
              const r = await s.run();
              if (r && r.outcome !== 'success') {
                // passos idempotentes: basta repetir na retomada, a partir do passo registrado
                fail(r.error || `falha em ${s.step}`);
                break;
              }
            }
          }
          if (completed) {
            j.tb.completion = 'done';
            delete j.tb.lastError;
            save();
          }
        }
        if (!report('tb', j.tb, isPresent(j.tb) && j.tb.completion === 'done')) break;
      }

      // ── Step 4 — central: um POST por central, conferido em /api/state ────
      for (const id of working) {
        const cj = op.centrals[id];
        const ready = itemsOf(id).filter((p) => itemReadyForCentral(op.items[p.itemKey]) && !isPresent(op.items[p.itemKey].central) && !isClosed(p));
        if (!ready.length) continue;
        emit({ system: 'central', status: 'running', centralId: id });
        for (let round = 0; round <= WIZARD_CENTRAL_BACKOFF_MS.length; round++) {
          if (round > 0) await sleep(WIZARD_CENTRAL_BACKOFF_MS[round - 1]);
          // releitura imediatamente antes do POST: nunca reenviar um slave presente, nunca sobrescrever um alheio
          // (a central SOBRESCREVE um slave_id existente — Q-13)
          const before = await readCentralState(id);
          if (!before.ok || !before.slaves) continue;
          const toSend = ready.filter((p) => {
            const j = op.items[p.itemKey];
            const st = classifyLookup(slaveLookup(before.slaves as CentralSlave[], p));
            if (st === 'owned') {
              j.central = { ...j.central, state: 'owned', id: String(p.slaveId) };
              delete j.central.lastError;
              return false;
            }
            if (st === 'conflicting') {
              j.central = { ...j.central, state: 'conflicting', lastError: `O slaveId ${p.slaveId} está na central com outro nome/endereço.` };
              return false;
            }
            return true;
          });
          if (!toSend.length) break;
          toSend.forEach((p) => {
            const j = op.items[p.itemKey];
            j.central = { ...j.central, state: 'inconclusive', attempt: (j.central.attempt || 0) + 1 };
          });
          cj.provision.attempts += 1;
          cj.provision.state = 'inconclusive';
          save();
          const posted = await call(
            'central',
            'POST',
            '/api/provision',
            {
              devices: toSend.map((p) => ({
                name: p.name,
                type: WIZARD_CENTRAL_SLAVE_TYPE,
                addr_low: p.addrLow,
                addr_high: p.addrHigh,
                hierarchyPath: [h.customerName || op.customerName || '', p.asset.name],
                slave_id: p.slaveId,
                channels: [],
              })),
              remove: [],
              rename: [],
            },
            { centralId: id, anyBody: true }
          );
          const after = await readCentralState(id);
          toSend.forEach((p) => {
            const j = op.items[p.itemKey];
            if (!after.ok || !after.slaves) {
              j.central = { ...j.central, state: 'inconclusive', lastError: 'Não foi possível conferir a central após o envio.' };
              return;
            }
            const st = classifyLookup(slaveLookup(after.slaves, p));
            if (st === 'owned') {
              j.central = { state: (j.central.attempt || 1) > 1 ? 'owned' : 'created', id: String(p.slaveId), attempt: j.central.attempt };
            } else if (st === 'conflicting') {
              j.central = { ...j.central, state: 'conflicting', lastError: `O slaveId ${p.slaveId} está na central com outro nome/endereço.` };
            } else if (posted.outcome === 'success') {
              j.central = { ...j.central, state: 'inconclusive', lastError: 'A central confirmou o envio, mas o slave não aparece no estado.' };
            } else {
              j.central = { ...j.central, state: 'absent', lastError: posted.error || 'A central não respondeu.' };
            }
          });
          save();
          if (ready.every((p) => op.items[p.itemKey].central.state !== 'absent')) break;
        }
        // nenhuma rodada conseguiu ler a central: os slaves seguem ausentes (reenviáveis)
        ready.forEach((p) => {
          const cjItem = op.items[p.itemKey].central;
          if (cjItem.state === 'absent' && !cjItem.lastError) cjItem.lastError = 'A central não respondeu.';
        });
        const allOk = ready.every((p) => isPresent(op.items[p.itemKey].central));
        cj.provision.state = allOk
          ? 'created'
          : ready.some((p) => op.items[p.itemKey].central.state === 'conflicting')
            ? 'conflicting'
            : ready.some((p) => op.items[p.itemKey].central.state === 'inconclusive')
              ? 'inconclusive'
              : 'absent';
        save();
        ready.forEach((p) => {
          const cjItem = op.items[p.itemKey].central;
          emit({
            system: 'central',
            centralId: id,
            itemKey: p.itemKey,
            status: isPresent(cjItem) ? 'ok' : cjItem.state === 'conflicting' ? 'conflict' : cjItem.state === 'inconclusive' ? 'pending-reconciliation' : 'error',
            resourceState: cjItem.state,
            ...(cjItem.lastError && !isPresent(cjItem) ? { message: cjItem.lastError } : {}),
          });
        });
        if (!allOk && !message) message = 'Parcial — central pendente. Use "Tentar de novo" para reenviar só os slaves ausentes.';
      }
    };

    try {
      await run();
    } catch (err) {
      if (err instanceof StorageStop) {
        storageStopped = true;
        message = 'Armazenamento do navegador indisponível — exporte o registro.';
      } else {
        throw err;
      }
    } finally {
      // Finally — por central com restoreRequired: ENABLE → restoredAt (mesmo se todos os devices já existem,
      // mesmo após falha de armazenamento, mesmo se a operação foi bloqueada)
      for (const [id, cj] of Object.entries(op.centrals)) {
        if (!cj.mqtt.restoreRequired) continue;
        let restored = false;
        try {
          restored = await setMqtt(id, 'ENABLE');
        } catch {
          restored = false;
        }
        if (restored) {
          cj.mqtt.restoreRequired = false;
          cj.mqtt.pausedByUs = false;
          cj.mqtt.restoredAt = new Date(now()).toISOString();
        } else {
          mqttRestoreFailed.push(id);
        }
        if (!storageStopped) safeSave();
        emit({
          system: 'mqtt',
          centralId: id,
          status: restored ? 'ok' : 'error',
          mqtt: { initial: cj.mqtt.initial, pausedByUs: !restored, restored },
          ...(restored ? {} : { message: 'MQTT Sync NÃO foi retomado — reativar na central.' }),
        });
      }
    }
    return finish();
  }

  // ── lookup() — "Verificar de novo" ─────────────────────────────────────────

  async function lookup(op: OperationRecord, itemKey: string): Promise<ItemJournal> {
    const h = hostNow();
    if (!h.customerTB_ID || h.customerTB_ID !== op.customerTB_ID || h.gcdrCustomerId !== op.gcdrCustomerId) {
      throw new Error(`Este cadastro pertence a outro shopping (${op.customerName || op.customerTB_ID}) — abra o dashboard correto.`);
    }
    const p = op.plan.find((x) => x.itemKey === itemKey);
    const j: ItemJournal | undefined = op.items[itemKey] ? copy(op.items[itemKey]) : undefined;
    if (!p || !j) throw new Error('Item não encontrado na operação.');
    const apply1 = (sj: SystemJournal, found: LookupResult) => {
      const st = classifyLookup(found);
      // um recurso criado por este item continua `created`
      sj.state = st === 'owned' && sj.state === 'created' ? 'created' : st;
      if (st === 'owned' && found.id) sj.id = found.id;
      if (st === 'owned') delete sj.lastError;
    };
    const gcdrAssetId = op.assets[p.asset.name]?.gcdr.id || p.asset.gcdrId;
    apply1(j.gcdr, await lookupGcdrDevice(p, h, gcdrAssetId));
    apply1(j.ingestion, await lookupIngestionDevice(p, h));
    apply1(j.tb, await lookupTbDevice(p, h));
    seedCentralHosts(op);
    if (!centralHosts.has(p.centralId)) await loadTree(h.gcdrCustomerId);
    const state = await readCentralState(p.centralId);
    apply1(j.central, state.ok && state.slaves ? slaveLookup(state.slaves, p) : { ok: false });
    j.status = deriveItemStatus(j);
    return j;
  }

  // ── Slice D — "Desfazer lote": as portas (leituras e remoções) sobre os transportes injetados ──

  /** Lista ESTRITA: formato desconhecido é `null` (nunca "lista vazia" — vazio autoriza remover um asset). */
  const strictList = (body: unknown): any[] | null => {
    if (Array.isArray(body)) return body;
    if (!isObj(body)) return null;
    if (Array.isArray(body.items)) return body.items;
    if (Array.isArray(body.data)) return body.data;
    if (isObj(body.data) && Array.isArray(body.data.items)) return body.data.items;
    return null;
  };

  function undoPorts(): UndoPorts {
    const h = hostNow();
    const names: Record<string, string> = {};
    const write = (c: Call) => ({ outcome: c.outcome, ...(c.error ? { error: c.error } : {}) });
    const read = async <T>(system: 'gcdr' | 'ingestion' | 'tb', path: string, id: string, facts: (b: any) => T, idOf: (b: any) => unknown): Promise<UndoRead<T>> => {
      const r = await call(system, 'GET', path);
      if (notFound(r)) return { ok: true, found: false };
      // só vale a resposta que é comprovadamente DESTE id; qualquer outra coisa é "não foi possível conferir"
      if (r.outcome !== 'success' || !isObj(r.body) || String(idOf(r.body) ?? '') !== id) return { ok: false, error: r.error || 'resposta inesperada' };
      // GCDR e Ingestion fazem remoção LÓGICA: um registro marcado como removido não existe mais
      if (r.body.deletedAt || r.body.isDeleted === true) return { ok: true, found: false };
      return { ok: true, found: true, value: facts(r.body) };
    };
    return {
      customers: () => ({ tb: h.customerTB_ID, gcdr: h.gcdrCustomerId, ingestion: h.ingestionCustomerId }),
      async revalidate(op) {
        const foreign = `Este cadastro pertence a outro shopping (${op.customerName || op.customerTB_ID}) — abra o dashboard correto.`;
        if (!h.customerTB_ID || h.customerTB_ID !== op.customerTB_ID || h.gcdrCustomerId !== op.gcdrCustomerId) return foreign;
        if (!h.ingestionCustomerId) return 'Customer sem ingestionId no ThingsBoard. Nada foi removido.';
        const loaded = await loadTree(h.gcdrCustomerId);
        if (!loaded.ok) return 'GCDR indisponível: não foi possível revalidar o cliente. Nada foi removido.';
        if (loaded.tree?.customer?.id && loaded.tree.customer.id !== h.gcdrCustomerId) return foreign;
        const list = treeCentrals(loaded.tree);
        for (const id of Array.from(new Set(op.plan.map((p) => p.centralId)))) {
          const c = list.find((x) => x.id === id);
          if (!c) return `A central ${id} não pertence mais a este cliente no GCDR. Nada foi removido.`;
          names[id] = centralLabel(c);
          const recorded = op.centrals[id]?.hardwareId;
          if (recorded !== undefined && centralHostIdOf({ id, hardwareId: recorded }) !== centralHostIdOf({ id, hardwareId: c.hardwareId })) {
            // o MQTT (se houver obrigação) é retomado no hardware em que a pausa foi feita
            centralHosts.set(id, centralHostIdOf({ id, hardwareId: recorded }));
            return `O hardware da central ${names[id]} mudou no GCDR depois da gravação deste lote. Nada foi removido — confira a central.`;
          }
        }
        return null;
      },
      centralName: (id) => names[id] || id,
      centralState: readCentralState,
      mqttStatus: readMqtt,
      setMqtt,
      async removeSlaves(centralId, slaveIds) {
        // mesmo endpoint da gravação; a central remove por `slave_id` (sem conferir nome) — por isso a releitura antes e depois
        return write(await call('central', 'POST', '/api/provision', { devices: [], remove: slaveIds.map((slave_id) => ({ slave_id })), rename: [] }, { centralId, anyBody: true }));
      },
      getDevice(system, id) {
        if (system === 'tb') {
          return read<UndoDeviceFacts>('tb', `/api/device/${enc(id)}`, id, (b) => ({ id, name: b.name, customerId: b.customerId?.id, batchId: b.additionalInfo?.provisioningBatchId, itemKey: b.additionalInfo?.provisioningItemKey }), (b) => b.id?.id);
        }
        if (system === 'gcdr') {
          return read<UndoDeviceFacts>(
            'gcdr',
            `/devices/${enc(id)}`,
            id,
            (b) => ({ id, name: b.name, customerId: b.customerId, batchId: b.metadata?.provisioningBatchId, itemKey: b.metadata?.provisioningItemKey, source: b.metadata?.source, centralId: b.centralId, slaveId: b.slaveId }),
            (b) => b.id
          );
        }
        return read<UndoDeviceFacts>('ingestion', `/devices/${enc(id)}`, id, (b) => ({ id, name: b.name, customerId: b.customerId, gatewayId: b.gatewayId, slaveId: b.slaveId }), (b) => b.id);
      },
      async tbTelemetryKeys(id) {
        const r = await call('tb', 'GET', `/api/plugins/telemetry/DEVICE/${enc(id)}/keys/timeseries`);
        if (r.outcome !== 'success' || !Array.isArray(r.body)) return { ok: false };
        return { ok: true, keys: r.body.map((k: unknown) => String(k)) };
      },
      async deleteDevice(system, id) {
        return write(await call(system, 'DELETE', system === 'tb' ? `/api/device/${enc(id)}` : `/devices/${enc(id)}`, undefined, { anyBody: true }));
      },
      getAsset(system, id) {
        if (system === 'tb') {
          return read<UndoAssetFacts>('tb', `/api/asset/${enc(id)}`, id, (b) => ({ id, name: b.name, customerId: b.customerId?.id, batchId: b.additionalInfo?.provisioningBatchId }), (b) => b.id?.id);
        }
        return read<UndoAssetFacts>('gcdr', `/assets/${enc(id)}`, id, (b) => ({ id, name: b.name, customerId: b.customerId, batchId: b.metadata?.provisioningBatchId }), (b) => b.id);
      },
      async assetOccupants(system, id) {
        if (system === 'tb') {
          // qualquer relação que PARTE do asset (devices, sub-assets) conta como ocupante
          const r = await call('tb', 'GET', `/api/relations?fromId=${enc(id)}&fromType=ASSET`);
          return r.outcome === 'success' && Array.isArray(r.body) ? { ok: true, count: r.body.length } : { ok: false };
        }
        const d = await call('gcdr', 'GET', `/devices?assetId=${enc(id)}&limit=1`);
        const devices = d.outcome === 'success' ? strictList(d.body) : null;
        if (!devices) return { ok: false };
        const c = await call('gcdr', 'GET', `/assets/${enc(id)}/children`);
        const children = c.outcome === 'success' ? strictList(c.body) : null;
        if (!children) return { ok: false };
        return { ok: true, count: devices.length + children.length };
      },
      async deleteAsset(system, id) {
        return write(await call(system, 'DELETE', system === 'tb' ? `/api/asset/${enc(id)}` : `/assets/${enc(id)}`, undefined, { anyBody: true }));
      },
      sleep,
      now,
    };
  }

  /** Dry run do desfazer: só leituras. */
  async function planUndo(op: OperationRecord): Promise<UndoBatchPlan> {
    seedCentralHosts(op);
    return planUndoWith(op, undoPorts());
  }

  /** Executa (ou, com `acceptance = null`, retoma) o desfazer aceito. */
  async function undo(op: OperationRecord, acceptance: UndoAcceptance | null, onEvent: (e: WizardStepEvent) => void, persist: (op: OperationRecord) => void): Promise<UndoBatchResult> {
    seedCentralHosts(op);
    return runUndo(op, acceptance, undoPorts(), onEvent, persist);
  }

  return { context, plan, apply, lookup, planUndo, undo };
}
