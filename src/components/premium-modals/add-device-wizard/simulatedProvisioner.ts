/**
 * RFC-0244 Slice B — provisioner SIMULADO com injeção de falhas.
 *
 * NÃO fala com nenhum sistema real: GCDR, Ingestion, ThingsBoard e as centrais são stores em
 * memória (`SimWorld`). Serve à showcase e aos testes de injeção de falha; o provisioner real
 * (MAIN_VIEW, Slice C) implementa a mesma interface `AddDeviceProvisioner`.
 *
 * O "mundo" é separado do provisioner de propósito: para simular "aba fechada", descarta-se o
 * provisioner (e a view) e cria-se outro sobre o MESMO mundo e o MESMO storage persistido.
 *
 * Falhas injetáveis em qualquer chamada:
 * - `reject`               falha confirmada antes do commit (4xx com corpo)
 * - `lost-before-commit`   erro de rede; nada foi gravado
 * - `lost-after-commit`    o sistema gravou, mas a resposta se perdeu
 * - `conflict`             409
 * - `halt-before-commit` / `halt-after-commit`  o processo morre ali (aba fechada)
 * - `partial`              (central.provision / central.removeSlaves) aplica só o primeiro slave e responde erro
 *
 * Slice D — "Desfazer lote": a orquestração é a de `undo.ts` (a mesma do provisioner real); aqui ficam
 * só as portas sobre o mundo em memória. O Ingestion é modelado como o real: a remoção é LÓGICA
 * (`isDeleted`), o device some das leituras, mas o par (gateway, slaveId) continua reservado.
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
  UndoAcceptance,
  UndoBatchPlan,
  UndoBatchResult,
  WizardStepEvent,
} from './types';

// ── Mundo simulado ────────────────────────────────────────────────────────────

export interface SimCentral {
  /** `id` da ENTIDADE central no GCDR (referência: `centralId` dos devices, `gatewayId` do Ingestion) */
  id: string;
  /** uuid do hardware físico; null = o hardware usa o próprio `id`. A central só responde neste endereço. */
  hardwareId: string | null;
  name: string;
  role: CentralRole | null;
  online: boolean;
  /** `/api/state` responde algo que não é o JSON esperado */
  malformedState: boolean;
  mqtt: MqttStatus;
  slaves: CentralSlave[];
  /** Central com versão antiga do provisionamento: aceita o POST, mas ignora `remove` */
  ignoresRemove?: boolean;
}

export interface SimTbAsset {
  id: string;
  name: string;
  customerId: string;
  additionalInfo: Record<string, unknown>;
  attrs: Record<string, unknown>;
  relatedToCustomer: boolean;
}
export interface SimTbDevice {
  id: string;
  name: string;
  label: string;
  customerId: string;
  ownerOk: boolean;
  assetId: string | null;
  additionalInfo: Record<string, unknown>;
  attrs: Record<string, unknown>;
  /** Chaves de telemetria (timeseries) já recebidas pelo device */
  telemetryKeys?: string[];
}
export interface SimGcdrAsset {
  id: string;
  name: string;
  customerId: string;
  luc?: string;
  metadata: Record<string, unknown>;
}
export interface SimGcdrDevice {
  id: string;
  name: string;
  customerId: string;
  assetId: string;
  centralId: string;
  slaveId: number;
  label: string;
  identifier: string;
  metadata: Record<string, unknown>;
}
export interface SimIngestionAsset {
  id: string;
  name: string;
  customerId: string;
}
export interface SimIngestionDevice {
  id: string;
  name: string;
  customerId: string;
  assetId: string;
  gatewayId: string;
  slaveId: number;
  /** Remoção LÓGICA: some das leituras e do `/devices/lookup`, mas o par (gateway, slaveId) e o id seguem reservados */
  isDeleted?: boolean;
}

export interface SimWorld {
  customer: { tbId: string; gcdrId: string; ingestionId: string; name: string; namePrefix: string | null };
  centrals: Record<string, SimCentral>;
  tb: { assets: SimTbAsset[]; devices: SimTbDevice[] };
  gcdr: { assets: SimGcdrAsset[]; devices: SimGcdrDevice[] };
  ingestion: { assets: SimIngestionAsset[]; devices: SimIngestionDevice[] };
  /** Toda chamada feita (para provar "zero mutações" no dry run e no aborto). `host` = uuid usado para falar com a central. */
  log: Array<{ op: SimOp; mutation: boolean; key?: string; host?: string }>;
  seq: number;
}

export interface SimWorldSeed {
  customer: { tbId: string; gcdrId: string; ingestionId?: string; name: string; namePrefix?: string | null };
  centrals: Array<{
    id: string;
    /** uuid do hardware, quando difere do `id` (ex.: central com o hardware trocado) */
    hardwareId?: string | null;
    name: string;
    role?: CentralRole | null;
    online?: boolean;
    malformedState?: boolean;
    mqtt?: MqttStatus;
    slaves?: CentralSlave[];
  }>;
  assets?: Array<{
    name: string;
    /** 'other' = o asset é de OUTRO customer (nome igual ⇒ conflito, nunca aceito) */
    owner?: 'own' | 'other';
    luc?: string;
    /** Em quais sistemas o asset já existe (default: os três) */
    systems?: Array<'tb' | 'gcdr' | 'ingestion'>;
    devices?: Array<{ name: string; identifier?: string; centralId?: string; slaveId?: number; addrLow?: number; addrHigh?: number }>;
  }>;
  /** Nomes de device já tomados no tenant do TB por OUTROS customers */
  foreignTbDeviceNames?: string[];
}

const OTHER_CUSTOMER = { tb: 'sim-tb-other-customer', gcdr: 'sim-gcdr-other-customer', ingestion: 'sim-ing-other-customer' };

export function createSimWorld(seed: SimWorldSeed): SimWorld {
  const world: SimWorld = {
    customer: {
      tbId: seed.customer.tbId,
      gcdrId: seed.customer.gcdrId,
      ingestionId: seed.customer.ingestionId || `ing-${seed.customer.gcdrId}`,
      name: seed.customer.name,
      namePrefix: seed.customer.namePrefix ?? null,
    },
    centrals: {},
    tb: { assets: [], devices: [] },
    gcdr: { assets: [], devices: [] },
    ingestion: { assets: [], devices: [] },
    log: [],
    seq: 0,
  };
  const id = (p: string) => `sim-${p}-${++world.seq}`;
  seed.centrals.forEach((c) => {
    world.centrals[c.id] = {
      id: c.id,
      hardwareId: normalizeHardwareId(c.hardwareId),
      name: c.name,
      role: c.role ?? null,
      online: c.online ?? true,
      malformedState: c.malformedState ?? false,
      mqtt: c.mqtt ?? 'enable',
      slaves: (c.slaves || []).map((s) => ({ ...s })),
    };
  });
  (seed.assets || []).forEach((a) => {
    const own = a.owner !== 'other';
    const systems = a.systems || ['tb', 'gcdr', 'ingestion'];
    const tbAsset: SimTbAsset | null = systems.includes('tb')
      ? { id: id('tb-asset'), name: a.name, customerId: own ? world.customer.tbId : OTHER_CUSTOMER.tb, additionalInfo: {}, attrs: {}, relatedToCustomer: true }
      : null;
    const gcdrAsset: SimGcdrAsset | null = systems.includes('gcdr')
      ? {
          id: id('gcdr-asset'),
          name: a.name,
          customerId: own ? world.customer.gcdrId : OTHER_CUSTOMER.gcdr,
          ...(a.luc ? { luc: a.luc } : {}),
          metadata: tbAsset ? { tbId: tbAsset.id } : {},
        }
      : null;
    const ingAsset: SimIngestionAsset | null = systems.includes('ingestion')
      ? { id: id('ing-asset'), name: a.name, customerId: own ? world.customer.ingestionId : OTHER_CUSTOMER.ingestion }
      : null;
    if (tbAsset) {
      if (gcdrAsset) tbAsset.attrs = { gcdrAssetId: gcdrAsset.id, gcdrCustomerId: gcdrAsset.customerId };
      world.tb.assets.push(tbAsset);
    }
    if (gcdrAsset) world.gcdr.assets.push(gcdrAsset);
    if (ingAsset) world.ingestion.assets.push(ingAsset);
    (a.devices || []).forEach((d) => {
      const ingestionId = id('ing-dev');
      const gcdrId = id('gcdr-dev');
      const centralId = d.centralId || seed.centrals[0]?.id || '';
      const slaveId = d.slaveId ?? 0;
      world.tb.devices.push({
        id: id('tb-dev'),
        name: d.name,
        label: d.name,
        customerId: tbAsset?.customerId || world.customer.tbId,
        ownerOk: true,
        assetId: tbAsset?.id || null,
        additionalInfo: {},
        attrs: { identifier: d.identifier || '', deviceProfile: WIZARD_DEVICE_PROFILE, centralId, slaveId, ingestionId, gcdrDeviceId: gcdrId },
      });
      world.gcdr.devices.push({
        id: gcdrId,
        name: d.name,
        customerId: gcdrAsset?.customerId || world.customer.gcdrId,
        assetId: gcdrAsset?.id || '',
        centralId,
        slaveId,
        label: d.name,
        identifier: d.identifier || '',
        metadata: {},
      });
      world.ingestion.devices.push({
        id: ingestionId,
        name: d.name,
        customerId: ingAsset?.customerId || world.customer.ingestionId,
        assetId: ingAsset?.id || '',
        gatewayId: centralId,
        slaveId,
      });
      const central = world.centrals[centralId];
      if (central && slaveId && !central.slaves.some((s) => s.id === slaveId)) {
        const derived = modbusAddressFor(slaveId);
        central.slaves.push({ id: slaveId, name: d.name, addr_low: d.addrLow ?? derived?.addrLow ?? 0, addr_high: d.addrHigh ?? derived?.addrHigh ?? 0 });
      }
    });
  });
  (seed.foreignTbDeviceNames || []).forEach((name) => {
    world.tb.devices.push({
      id: id('tb-dev'),
      name,
      label: name,
      customerId: OTHER_CUSTOMER.tb,
      ownerOk: true,
      assetId: null,
      additionalInfo: {},
      attrs: {},
    });
  });
  return world;
}

// ── Injeção de falhas ─────────────────────────────────────────────────────────

export type SimOp =
  | 'gcdr.tree'
  | 'central.state'
  | 'central.mqttStatus'
  | 'central.setMqtt'
  | 'central.provision'
  | 'ingestion.auth'
  | 'ingestion.lookup'
  | 'ingestion.getDevice'
  | 'ingestion.createDevice'
  | 'ingestion.createAsset'
  | 'gcdr.lookupDevice'
  | 'gcdr.createDevice'
  | 'gcdr.createAsset'
  | 'tb.lookupDevice'
  | 'tb.lookupAsset'
  | 'tb.createAsset'
  | 'tb.assetRelation'
  | 'tb.assetLink'
  | 'tb.createDevice'
  | 'tb.deviceOwner'
  | 'tb.deviceRelation'
  | 'tb.deviceAttrs'
  // Slice D — desfazer
  | 'central.removeSlaves'
  | 'tb.getDevice'
  | 'tb.telemetryKeys'
  | 'tb.deleteDevice'
  | 'ingestion.deleteDevice'
  | 'gcdr.getDevice'
  | 'gcdr.deleteDevice'
  | 'tb.getAsset'
  | 'tb.assetOccupants'
  | 'tb.deleteAsset'
  | 'gcdr.getAsset'
  | 'gcdr.assetOccupants'
  | 'gcdr.deleteAsset';

export type SimFailureMode =
  | 'reject'
  | 'lost-before-commit'
  | 'lost-after-commit'
  | 'conflict'
  | 'halt-before-commit'
  | 'halt-after-commit'
  | 'partial';

export interface SimFailure {
  op: SimOp;
  mode: SimFailureMode;
  /** Nome do device/asset ou id da central; omitido = qualquer chamada dessa operação */
  match?: string;
  /** Quantas vezes dispara (default 1) */
  times?: number;
  /** Ignora as primeiras N chamadas que casam (ex.: falhar só no SEGUNDO setMqtt) */
  skip?: number;
}

/** O "processo morreu" (aba fechada): nada depois disso roda — nem a retomada do MQTT. */
export class SimHalt extends Error {
  constructor(public readonly at: string) {
    super(`[sim] processo interrompido em ${at}`);
    this.name = 'SimHalt';
  }
}

class SimHttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

class StorageStop extends Error {
  constructor(public readonly cause: unknown) {
    super('storage');
  }
}

interface CallResult<T> {
  outcome: TransportOutcome;
  body?: T;
  error?: string;
}

/** Operações que o dry run pode emitir além de leituras (allowlist do RFC). */
export const DRY_RUN_ALLOWLIST: SimOp[] = ['ingestion.auth', 'ingestion.lookup'];

export interface SimulatedProvisionerOptions {
  world: SimWorld;
  failures?: SimFailure[];
  /** Latência por chamada (showcase); default 0 */
  delayMs?: number;
  /** Espera do backoff da central (5 s / 15 s); default = `setTimeout` real */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  newId?: () => string;
  /** Customer ativo no dashboard (para a revalidação); default = o do mundo */
  activeCustomerTbId?: () => string;
}

export interface SimulatedAddDeviceProvisioner extends AddDeviceProvisioner {
  readonly world: SimWorld;
  inject(failure: SimFailure): void;
  clearFailures(): void;
  pendingFailures(): SimFailure[];
}

let fallbackSeq = 0;
function defaultNewId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  fallbackSeq += 1;
  return `sim-uuid-${Date.now().toString(16)}-${fallbackSeq}-${Math.random().toString(16).slice(2, 10)}`;
}

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const CENTRAL_BACKOFF_MS = [5000, 15000];

export function createSimulatedAddDeviceProvisioner(options: SimulatedProvisionerOptions): SimulatedAddDeviceProvisioner {
  const world = options.world;
  const failures: SimFailure[] = (options.failures || []).map((f) => ({ ...f }));
  const delayMs = options.delayMs ?? 0;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = options.now ?? (() => Date.now());
  const newId = options.newId ?? defaultNewId;
  const activeCustomer = options.activeCustomerTbId ?? (() => world.customer.tbId);
  const nextId = (p: string) => `sim-${p}-${++world.seq}`;

  function takeFailure(op: SimOp, key?: string): SimFailure | null {
    const i = failures.findIndex((f) => f.op === op && (f.match === undefined || f.match === key));
    if (i < 0) return null;
    const f = failures[i];
    if ((f.skip ?? 0) > 0) {
      f.skip = (f.skip ?? 0) - 1;
      return null;
    }
    f.times = (f.times ?? 1) - 1;
    if (f.times <= 0) failures.splice(i, 1);
    return f;
  }

  /** Uma "requisição": aplica a falha injetada e classifica o resultado pelo transporte. */
  async function call<T>(op: SimOp, key: string | undefined, mutation: boolean, commit: () => T, host?: string): Promise<CallResult<T>> {
    world.log.push({ op, mutation, ...(key ? { key } : {}), ...(host ? { host } : {}) });
    if (delayMs > 0) await new Promise<void>((r) => setTimeout(r, delayMs));
    const failure = takeFailure(op, key);
    const run = (): CallResult<T> => {
      try {
        const body = commit();
        return { outcome: classifyTransport({ status: 200, bodyParseable: true }), body };
      } catch (err) {
        if (err instanceof SimHttpError) {
          return { outcome: classifyTransport({ status: err.status, bodyParseable: true }), error: err.message };
        }
        throw err;
      }
    };
    if (!failure) return run();
    switch (failure.mode) {
      case 'reject':
        return { outcome: classifyTransport({ status: 400, bodyParseable: true }), error: `${op}: rejeitado (simulado)` };
      case 'conflict':
        return { outcome: classifyTransport({ status: 409, bodyParseable: true }), error: `${op}: 409 (simulado)` };
      case 'lost-before-commit':
        return { outcome: classifyTransport({ networkError: true }), error: `${op}: sem resposta (simulado)` };
      case 'lost-after-commit':
        run();
        return { outcome: classifyTransport({ status: 504 }), error: `${op}: resposta perdida após gravar (simulado)` };
      case 'halt-before-commit':
        throw new SimHalt(op);
      case 'halt-after-commit':
        run();
        throw new SimHalt(op);
      case 'partial': {
        const r = run();
        return { outcome: classifyTransport({ status: 500 }), error: `${op}: aceitou só parte (simulado)`, body: r.body };
      }
      default:
        return run();
    }
  }

  // ── Operações por sistema ──────────────────────────────────────────────────

  const ownTbAssets = () => world.tb.assets.filter((a) => a.customerId === world.customer.tbId);

  /** uuid do HOST da central física (`hardwareId || id`) — o único endereço em que ela responde. */
  const hostOf = (centralId: string): string => {
    const c = world.centrals[centralId];
    return c ? centralHostIdOf(c) : centralId;
  };
  /** A máquina que responde em um host (como a rede faria): nunca resolvida pelo `id` da entidade. */
  const machineAt = (host: string): SimCentral | undefined => Object.values(world.centrals).find((c) => centralHostIdOf(c) === host);
  /** Chamada à central física: registra o host usado e só encontra a máquina por ele. */
  function centralCall<T>(op: SimOp, centralId: string, mutation: boolean, commit: (c: SimCentral) => T): Promise<CallResult<T>> {
    const host = hostOf(centralId);
    return call(
      op,
      centralId,
      mutation,
      () => {
        const c = machineAt(host);
        if (!c || !c.online) throw new SimHttpError(503, 'central inacessível');
        return commit(c);
      },
      host
    );
  }

  function readCentralState(centralId: string): Promise<CallResult<CentralSlave[]>> {
    return centralCall('central.state', centralId, false, (c) => {
      if (c.malformedState) throw new SimHttpError(502, 'resposta inesperada');
      return c.slaves.map((s) => ({ ...s }));
    });
  }

  function readMqtt(centralId: string): Promise<CallResult<MqttStatus>> {
    return centralCall('central.mqttStatus', centralId, false, (c) => c.mqtt);
  }

  function setMqtt(centralId: string, value: 'enable' | 'disable'): Promise<CallResult<MqttStatus>> {
    return centralCall('central.setMqtt', centralId, true, (c) => {
      c.mqtt = value;
      return c.mqtt;
    });
  }

  async function lookupTbDevice(p: FrozenItemPlan): Promise<LookupResult> {
    const r = await call('tb.lookupDevice', p.name, false, () => world.tb.devices.filter((d) => d.name === p.name));
    if (r.outcome !== 'success' || !r.body) return { ok: false };
    if (r.body.length === 0) return { ok: true, found: false };
    if (r.body.length > 1) return { ok: true, found: true, ambiguous: true };
    const d = r.body[0];
    return {
      ok: true,
      found: true,
      id: d.id,
      customerMatches: d.customerId === world.customer.tbId,
      markerMatches: d.additionalInfo?.provisioningItemKey === p.itemKey,
    };
  }

  async function lookupGcdrDevice(p: FrozenItemPlan, assetGcdrId: string | undefined): Promise<LookupResult> {
    const r = await call('gcdr.lookupDevice', p.name, false, () =>
      world.gcdr.devices.filter((d) => d.name === p.name && d.customerId === world.customer.gcdrId)
    );
    if (r.outcome !== 'success' || !r.body) return { ok: false };
    if (r.body.length === 0) return { ok: true, found: false };
    if (r.body.length > 1) return { ok: true, found: true, ambiguous: true };
    const d = r.body[0];
    return {
      ok: true,
      found: true,
      id: d.id,
      customerMatches: d.customerId === world.customer.gcdrId,
      markerMatches: d.metadata?.provisioningItemKey === p.itemKey,
      assetMatches: !assetGcdrId || d.assetId === assetGcdrId,
    };
  }

  async function lookupIngestionDevice(p: FrozenItemPlan): Promise<LookupResult> {
    const r = await call('ingestion.getDevice', p.name, false, () => world.ingestion.devices.filter((d) => d.id === p.ingestionId && !d.isDeleted));
    if (r.outcome !== 'success' || !r.body) return { ok: false };
    if (r.body.length === 0) return { ok: true, found: false };
    const d = r.body[0];
    return {
      ok: true,
      found: true,
      id: d.id,
      customerMatches: d.customerId === world.customer.ingestionId,
      identityMatches: d.gatewayId === ingestionGatewayIdOf({ id: p.centralId }) && d.slaveId === p.slaveId && d.name === p.name,
    };
  }

  function slaveLookup(slaves: CentralSlave[], p: FrozenItemPlan): LookupResult {
    const s = slaves.find((x) => x.id === p.slaveId);
    if (!s) return { ok: true, found: false };
    return { ok: true, found: true, id: String(s.id), identityMatches: s.name === p.name && s.addr_low === p.addrLow && s.addr_high === p.addrHigh };
  }

  // ── context() ──────────────────────────────────────────────────────────────

  async function context(): Promise<AddDeviceWizardContext> {
    const tree = await call('gcdr.tree', undefined, false, () => true);
    if (tree.outcome !== 'success') throw new Error('Não foi possível carregar os dados do cliente no GCDR.');
    const prefix = isValidNamePrefix(world.customer.namePrefix) ? world.customer.namePrefix : null;
    const centrals = [] as AddDeviceWizardContext['centrals'];
    for (const c of Object.values(world.centrals)) {
      const state = await readCentralState(c.id);
      const gcdrIds = world.gcdr.devices.filter((d) => d.centralId === c.id).map((d) => d.slaveId);
      const slaves = state.outcome === 'success' && state.body ? state.body : null;
      centrals.push({
        id: c.id,
        name: c.name,
        role: c.role,
        hardwareId: c.hardwareId,
        deviceCount: world.gcdr.devices.filter((d) => d.centralId === c.id && d.customerId === world.customer.gcdrId).length,
        ...(slaves
          ? { maxSlaveId: Math.max(0, ...gcdrIds, ...slaves.map((s) => s.id)) }
          : {}),
      });
    }
    const assets = ownTbAssets().map((a) => {
      const devices = world.tb.devices.filter((d) => d.assetId === a.id);
      const candidates: IdentifierCandidate[] = [];
      const counts = new Map<string, number>();
      devices.forEach((d) => {
        const v = normalizeIdentifier(d.attrs?.identifier);
        if (v) counts.set(v, (counts.get(v) || 0) + 1);
      });
      counts.forEach((count, value) => candidates.push({ value, origin: 'devices', count }));
      if (prefix && a.name.toUpperCase().startsWith(`${prefix}_`)) {
        const rest = normalizeIdentifier(a.name.slice(prefix.length + 1));
        if (rest) candidates.push({ value: rest, origin: 'assetName' });
      }
      const gcdr = world.gcdr.assets.find((g) => g.metadata?.tbId === a.id || g.id === a.attrs?.gcdrAssetId);
      if (gcdr?.luc) candidates.push({ value: normalizeIdentifier(gcdr.luc), origin: 'luc' });
      return {
        tbId: a.id,
        name: a.name,
        ...(gcdr ? { gcdrId: gcdr.id } : {}),
        identifierCandidates: candidates,
        deviceCount: devices.length,
        deviceNames: devices.map((d) => d.name),
      };
    });
    return {
      customerTB_ID: world.customer.tbId,
      gcdrCustomerId: world.customer.gcdrId,
      customerName: world.customer.name,
      namePrefix: prefix,
      centrals,
      assets,
    };
  }

  // ── plan() — dry run, sem mutações de negócio ──────────────────────────────

  async function plan(items: AddDeviceItemInput[], draftId: string): Promise<AddDeviceBatchPlan> {
    const blockers: PlanBlocker[] = [];
    const warnings: PlanWarning[] = [];
    const title = (i: number) => `Dispositivo ${i + 1}${items[i]?.label ? ` — ${items[i].label}` : ''}`;
    const prefix = items.find((i) => i.namePrefix)?.namePrefix ?? null;
    const prefixOrigin = items.find((i) => i.namePrefix)?.namePrefixOrigin ?? null;
    const result = (planned: PlannedItem[], assetsToCreate: AddDeviceBatchPlan['assetsToCreate'], centrals: AddDeviceBatchPlan['centrals']): AddDeviceBatchPlan => ({
      draftId,
      ok: blockers.length === 0,
      customerTB_ID: world.customer.tbId,
      gcdrCustomerId: world.customer.gcdrId,
      customerName: world.customer.name,
      blockers,
      warnings,
      items: blockers.length === 0 ? planned : [],
      assetsToCreate,
      centrals,
      namePrefix: prefix,
      namePrefixOrigin: prefixOrigin,
    });

    // 1. customer
    if (activeCustomer() !== world.customer.tbId) {
      blockers.push({ kind: 'infrastructure', message: `Este cadastro pertence a outro shopping (${world.customer.name}) — abra o dashboard correto.` });
      return result([], [], []);
    }
    // 2. GCDR
    const tree = await call('gcdr.tree', undefined, false, () => true);
    if (tree.outcome !== 'success') {
      blockers.push({ kind: 'infrastructure', message: 'GCDR indisponível: não foi possível ler a árvore do cliente.' });
      return result([], [], []);
    }

    // 3–4. cada central do lote
    const centralIds = Array.from(new Set(items.map((i) => i.centralId)));
    const centralsInfo: AddDeviceBatchPlan['centrals'] = [];
    const slavesByCentral: Record<string, CentralSlave[] | undefined> = {};
    for (const id of centralIds) {
      const c = world.centrals[id];
      if (!c) {
        blockers.push({ kind: 'fixable', field: 'central', message: 'A central escolhida não pertence a este cliente.' });
        continue;
      }
      const state = await readCentralState(id);
      const mqtt = state.outcome === 'success' ? await readMqtt(id) : null;
      const mqttValue: MqttStatus = mqtt?.outcome === 'success' && mqtt.body ? mqtt.body : 'unknown';
      const online = state.outcome === 'success' && Array.isArray(state.body);
      centralsInfo.push({ id, name: c.name, online, mqtt: mqttValue, hardwareId: c.hardwareId });
      if (!online) {
        blockers.push({ kind: 'infrastructure', message: `Central ${c.name} offline ou com resposta inválida.` });
        continue;
      }
      slavesByCentral[id] = state.body;
      if (mqttValue === 'unknown') {
        blockers.push({ kind: 'infrastructure', message: `Central ${c.name}: status do MQTT Sync desconhecido.` });
      } else if (mqttValue === 'disable') {
        warnings.push({ message: `Central ${c.name}: o MQTT Sync já está pausado. A gravação será recusada enquanto outro processo estiver usando a central.` });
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

    // 5. slaveIds (sequenciais por central), capacidade e endereço CALCULADO do slaveId
    const slaveOf = new Map<string, number>();
    for (const id of centralIds) {
      const slaves = slavesByCentral[id];
      if (!slaves) continue;
      const batch = items.filter((i) => i.centralId === id);
      const used = [...world.gcdr.devices.filter((d) => d.centralId === id).map((d) => d.slaveId), ...slaves.map((s) => s.id)];
      const alloc = allocateSlaveIds(used, batch.length, slaves);
      const skippedMsg = skippedSlaveWarning(world.centrals[id].name, alloc.skipped);
      if (skippedMsg) warnings.push({ message: skippedMsg });
      alloc.ids.forEach((slaveId, k) => slaveOf.set(batch[k].itemKey, slaveId));
      if (alloc.overflowIndex >= 0) {
        const first = batch[alloc.overflowIndex];
        blockers.push(capacityBlocker(first.itemKey, title(items.indexOf(first)), world.centrals[id].name, alloc.max));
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

    // 6. Ingestion: credencial + pares livres
    const auth = await call('ingestion.auth', undefined, false, () => true);
    if (auth.outcome !== 'success') {
      blockers.push({ kind: 'infrastructure', message: 'Ingestion indisponível: não foi possível autenticar.' });
    } else {
      const pairs = await call('ingestion.lookup', undefined, false, () =>
        // como o `/devices/lookup` real: registros removidos logicamente NÃO aparecem (mas o par segue reservado na escrita)
        world.ingestion.devices.filter((d) => !d.isDeleted && items.some((it) => d.gatewayId === ingestionGatewayIdOf({ id: it.centralId }) && d.slaveId === slaveOf.get(it.itemKey)))
      );
      if (pairs.outcome !== 'success') {
        blockers.push({ kind: 'infrastructure', message: 'Ingestion indisponível: não foi possível conferir os pares central/slave.' });
      } else if (pairs.body && pairs.body.length) {
        blockers.push({ kind: 'infrastructure', message: `Ingestion: o par central/slave ${pairs.body[0].slaveId} já está em uso por "${pairs.body[0].name}".` });
      }
    }

    // 7. TB: assets e nomes
    const assetsToCreate: AddDeviceBatchPlan['assetsToCreate'] = [];
    const seenNew = new Map<string, number>();
    const assetOf = new Map<string, PlannedItem['asset']>();
    items.forEach((item, i) => {
      if (!item.asset) return;
      if (item.asset.mode === 'existing') {
        const tbId = item.asset.tbId;
        const tbAsset = world.tb.assets.find((a) => a.id === tbId);
        if (!tbAsset || tbAsset.customerId !== world.customer.tbId) {
          blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'asset', message: `${title(i)}: o asset escolhido não pertence a este cliente.` });
          return;
        }
        const gcdr = world.gcdr.assets.find((g) => g.metadata?.tbId === tbAsset.id || g.id === tbAsset.attrs?.gcdrAssetId);
        const ing = world.ingestion.assets.find((x) => x.name === tbAsset.name && x.customerId === world.customer.ingestionId);
        const missing: Array<'tb' | 'gcdr' | 'ingestion'> = [];
        if (!gcdr) missing.push('gcdr');
        if (!ing) missing.push('ingestion');
        if (missing.length && !assetsToCreate.some((a) => a.name === tbAsset.name)) assetsToCreate.push({ name: tbAsset.name, systems: missing });
        assetOf.set(item.itemKey, {
          mode: 'existing',
          name: tbAsset.name,
          tbId: tbAsset.id,
          ...(gcdr ? { gcdrId: gcdr.id } : {}),
          ...(ing ? { ingestionId: ing.id } : {}),
        });
        return;
      }
      if (!isValidNamePrefix(item.namePrefix) || identifierError(item.identifier)) return;
      const name = assetNameFor(item.namePrefix, item.identifier);
      const sameName = world.tb.assets.filter((a) => a.name.toUpperCase() === name.toUpperCase());
      const gcdrForeign = world.gcdr.assets.some((a) => a.name.toUpperCase() === name.toUpperCase() && a.customerId !== world.customer.gcdrId);
      if (sameName.some((a) => a.customerId !== world.customer.tbId) || gcdrForeign) {
        blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'asset', message: `${title(i)}: o asset ${name} já existe em OUTRO cliente — conflito; nada será criado.` });
        return;
      }
      if (sameName.length) {
        blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'asset', message: `${title(i)}: o asset ${name} já existe neste cliente — use o asset existente.` });
        return;
      }
      const earlier = seenNew.get(name);
      if (earlier !== undefined && !item.sharedNewAssetConfirmed) {
        blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'asset', message: `${title(i)}: cria o mesmo asset ${name} do dispositivo ${earlier + 1}. Confirme "usar o mesmo asset".` });
        return;
      }
      if (earlier === undefined) {
        seenNew.set(name, i);
        assetsToCreate.push({ name, systems: ['tb', 'gcdr', 'ingestion'] });
      }
      assetOf.set(item.itemKey, { mode: 'new', name });
    });

    // nomes: livres no TENANT do TB (lookup específico), com `_n` em colisão
    const taken = world.tb.devices.map((d) => d.name);
    world.log.push({ op: 'tb.lookupDevice', mutation: false });
    const planned: PlannedItem[] = [];
    items.forEach((item, i) => {
      const asset = assetOf.get(item.itemKey);
      const slaveId = slaveOf.get(item.itemKey);
      const addr = slaveId === undefined ? null : modbusAddressFor(slaveId);
      if (!asset || slaveId === undefined || !addr) return;
      const built = deviceNameFor({ namePrefix: item.namePrefix, identifier: item.identifier, asset });
      if (!built) {
        blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'identifier', message: `${title(i)}: não foi possível montar o nome do dispositivo.` });
        return;
      }
      const name = nextNameSuffix(built.base, taken);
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
    });
    return result(planned, assetsToCreate, centralsInfo);
  }

  // ── apply() ────────────────────────────────────────────────────────────────

  async function apply(
    opIn: OperationRecord,
    onEvent: (e: WizardStepEvent) => void,
    persist: (op: OperationRecord) => void
  ): Promise<AddDeviceBatchResult> {
    const op: OperationRecord = copy(opIn);
    op.attempts += 1;
    const attempt = op.attempts;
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
    const mqttRestoreFailed: string[] = [];
    const replannable: string[] = [];
    let outcome: BatchOutcome | null = null;
    let message: string | undefined;
    let halted = false;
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
    async function ensure(
      j: SystemJournal,
      send: () => Promise<CallResult<{ id: string }>>,
      lookup: () => Promise<LookupResult>
    ): Promise<ResourceState> {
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
        if (r.outcome === 'success' && r.body) {
          j.state = 'created';
          j.id = r.body.id;
          delete j.lastError;
          save();
          return j.state;
        }
        if (r.outcome === 'rejected') {
          j.state = 'absent';
          j.lastError = r.error || 'rejeitado';
          save();
          return j.state;
        }
        const found = await lookup();
        j.state = resolveResourceState(r.outcome, found);
        if (j.state === 'owned' && found.id) {
          j.id = found.id;
          delete j.lastError;
        } else {
          j.lastError = r.error || 'resposta perdida';
        }
        save();
        // ausente após resposta perdida ⇒ o MESMO pedido congelado pode ser reenviado (uma vez)
        if (j.state !== 'absent') return j.state;
      }
      return j.state;
    }

    try {
      save();

      // Revalidação do customer
      if (activeCustomer() !== op.customerTB_ID || world.customer.tbId !== op.customerTB_ID || world.customer.gcdrId !== op.gcdrCustomerId) {
        outcome = 'blocked';
        message = `Este cadastro pertence a outro shopping (${op.customerName || op.customerTB_ID}) — abra o dashboard correto.`;
        emit({ system: 'preflight', status: 'error', message });
        return finish();
      }
      if (op.undo) {
        // desfazer aceito ⇒ a gravação deste lote acabou (o `finally` ainda retoma o MQTT, se houver obrigação)
        outcome = 'blocked';
        message = 'O desfazer deste lote já foi aceito: a gravação não pode ser retomada. Nenhuma nova gravação foi feita.';
        emit({ system: 'preflight', status: 'error', message });
        return finish();
      }

      // ── Pre-flight (por central): leituras, sem escrita ───────────────────
      const centralIds = Object.keys(op.centrals);
      const working = centralIds.filter((id) => itemsOf(id).some((p) => !isClosed(p)));
      const states: Record<string, CentralSlave[]> = {};
      for (const id of working) {
        const cj = op.centrals[id];
        emit({ system: 'preflight', status: 'running', centralId: id });
        const state = await readCentralState(id);
        const mqtt = state.outcome === 'success' ? await readMqtt(id) : null;
        if (state.outcome !== 'success' || !state.body || mqtt?.outcome !== 'success' || !mqtt.body || mqtt.body === 'unknown') {
          outcome = 'blocked';
          message = `Central ${world.centrals[id]?.name || id} inacessível ou com status do MQTT desconhecido. Nenhuma nova gravação foi feita.`;
          emit({ system: 'preflight', status: 'error', centralId: id, message });
          return finish();
        }
        const ours = cj.mqtt.restoreRequired || cj.mqtt.pausedByUs;
        if (mqtt.body === 'disable' && !ours) {
          outcome = 'conflict';
          message = 'MQTT Sync desta central já está pausado por outro processo. Aguarde e tente de novo.';
          emit({ system: 'mqtt', status: 'conflict', centralId: id, message, mqtt: { initial: mqtt.body, pausedByUs: false } });
          return finish();
        }
        if (!ours) cj.mqtt.initial = mqtt.body;
        states[id] = state.body;

        // slaveIds / endereços congelados ainda livres?
        for (const p of itemsOf(id)) {
          const j = op.items[p.itemKey];
          if (isClosed(p) || isPresent(j.central)) continue;
          const sameId = state.body.find((s) => s.id === p.slaveId);
          const mine = !!sameId && sameId.name === p.name && sameId.addr_low === p.addrLow && sameId.addr_high === p.addrHigh;
          const pairTaken = state.body.find((s) => s.id !== p.slaveId && s.addr_low === p.addrLow && s.addr_high === p.addrHigh);
          const ingTaken = world.ingestion.devices.find((d) => !d.isDeleted && d.gatewayId === ingestionGatewayIdOf({ id }) && d.slaveId === p.slaveId && d.id !== p.ingestionId);
          world.log.push({ op: 'ingestion.lookup', mutation: false, key: p.name });
          if ((sameId && !mine) || pairTaken || ingTaken) {
            outcome = 'conflict';
            const why = sameId && !mine
              ? `o slaveId ${p.slaveId} agora pertence a "${sameId.name}"`
              : pairTaken
                ? `o endereço ${p.addrLow}/${p.addrHigh} agora é usado por "${pairTaken.name}"`
                : `o par central/slave ${p.slaveId} agora é de "${ingTaken?.name}" no Ingestion`;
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
        return finish();
      }

      // ── Guarda do MQTT: intenção → DISABLE → pausedByUs ───────────────────
      for (const id of working) {
        const cj = op.centrals[id];
        if (world.centrals[id].mqtt === 'disable' && (cj.mqtt.restoreRequired || cj.mqtt.pausedByUs)) {
          emit({ system: 'mqtt', status: 'skipped', centralId: id, mqtt: { initial: cj.mqtt.initial, pausedByUs: true }, message: 'MQTT Sync já pausado por esta operação.' });
          continue;
        }
        cj.mqtt.restoreRequired = true;
        delete cj.mqtt.restoredAt;
        save();
        emit({ system: 'mqtt', status: 'running', centralId: id, mqtt: { initial: cj.mqtt.initial, pausedByUs: false } });
        const paused = await setMqtt(id, 'disable');
        if (paused.outcome !== 'success') {
          outcome = 'blocked';
          message = `Não foi possível pausar o MQTT Sync da central ${world.centrals[id].name}. Nenhum dispositivo foi gravado.`;
          emit({ system: 'mqtt', status: 'error', centralId: id, message });
          return finish();
        }
        cj.mqtt.pausedByUs = true;
        save();
        emit({ system: 'mqtt', status: 'ok', centralId: id, mqtt: { initial: cj.mqtt.initial, pausedByUs: true } });
      }

      // ── Step 0 — assets ───────────────────────────────────────────────────
      const assetFailed = new Set<string>();
      const assetIds = new Map<string, { tbId?: string; gcdrId?: string; ingestionId?: string }>();
      op.plan.forEach((p) => {
        if (!assetIds.has(p.asset.name)) assetIds.set(p.asset.name, { tbId: p.asset.tbId, gcdrId: p.asset.gcdrId, ingestionId: p.asset.ingestionId });
      });
      for (const [name, aj] of Object.entries(op.assets) as Array<[string, AssetJournal]>) {
        if (!op.plan.some((p) => p.asset.name === name && !isClosed(p))) continue;
        const ids = assetIds.get(name) || {};
        emit({ system: 'asset', status: 'running', message: name });
        const marker = { provisioningBatchId: op.batchId };
        // TB
        if (ids.tbId && !isPresent(aj.tb)) aj.tb = { state: 'owned', id: ids.tbId };
        const tbState = await ensure(
          aj.tb,
          () =>
            call('tb.createAsset', name, true, () => {
              if (world.tb.assets.some((a) => a.name === name)) throw new SimHttpError(400, 'Asset with such name already exists!');
              const a: SimTbAsset = { id: nextId('tb-asset'), name, customerId: world.customer.tbId, additionalInfo: { ...marker }, attrs: {}, relatedToCustomer: false };
              world.tb.assets.push(a);
              return { id: a.id };
            }),
          async () => {
            const r = await call('tb.lookupAsset', name, false, () => world.tb.assets.filter((a) => a.name === name));
            if (r.outcome !== 'success' || !r.body) return { ok: false };
            if (!r.body.length) return { ok: true, found: false };
            const a = r.body[0];
            return { ok: true, found: true, id: a.id, customerMatches: a.customerId === world.customer.tbId, markerMatches: a.additionalInfo?.provisioningBatchId === op.batchId };
          }
        );
        // GCDR
        if (ids.gcdrId && !isPresent(aj.gcdr)) aj.gcdr = { state: 'owned', id: ids.gcdrId };
        const gcdrState = isPresent(aj.tb)
          ? await ensure(
              aj.gcdr,
              () =>
                call('gcdr.createAsset', name, true, () => {
                  const a: SimGcdrAsset = { id: nextId('gcdr-asset'), name, customerId: world.customer.gcdrId, metadata: { tbId: aj.tb.id, ...marker } };
                  world.gcdr.assets.push(a);
                  return { id: a.id };
                }),
              async () => {
                const found = world.gcdr.assets.filter((a) => a.name === name);
                world.log.push({ op: 'gcdr.lookupDevice', mutation: false, key: name });
                if (!found.length) return { ok: true, found: false };
                const a = found[0];
                return { ok: true, found: true, id: a.id, customerMatches: a.customerId === world.customer.gcdrId, markerMatches: a.metadata?.tbId === aj.tb.id };
              }
            )
          : 'absent';
        // Ingestion
        if (ids.ingestionId && !isPresent(aj.ingestion)) aj.ingestion = { state: 'owned', id: ids.ingestionId };
        const ingState = isPresent(aj.gcdr)
          ? await ensure(
              aj.ingestion,
              () =>
                call('ingestion.createAsset', name, true, () => {
                  const a: SimIngestionAsset = { id: nextId('ing-asset'), name, customerId: world.customer.ingestionId };
                  world.ingestion.assets.push(a);
                  return { id: a.id };
                }),
              async () => {
                const found = world.ingestion.assets.filter((a) => a.name === name && a.customerId === world.customer.ingestionId);
                if (!found.length) return { ok: true, found: false };
                return { ok: true, found: true, id: found[0].id, customerMatches: true };
              }
            )
          : 'absent';
        if (![tbState, gcdrState, ingState].every((s) => s === 'created' || s === 'owned')) {
          assetFailed.add(name);
          emit({ system: 'asset', status: 'error', message: `${name}: asset incompleto — os itens deste asset não foram gravados.` });
          continue;
        }
        assetIds.set(name, { tbId: aj.tb.id, gcdrId: aj.gcdr.id, ingestionId: aj.ingestion.id });
        // relação CUSTOMER → ASSET
        if (aj.relation !== 'done') {
          const rel = await call('tb.assetRelation', name, true, () => {
            const a = world.tb.assets.find((x) => x.id === aj.tb.id);
            if (a) a.relatedToCustomer = true;
            return true;
          });
          if (rel.outcome === 'success') aj.relation = 'done';
          save();
        }
        // vínculo por ÚLTIMO: só depois do id do GCDR confirmado
        if (aj.link !== 'done') {
          const link = await call('tb.assetLink', name, true, () => {
            const a = world.tb.assets.find((x) => x.id === aj.tb.id);
            if (a) a.attrs = { ...a.attrs, gcdrAssetId: aj.gcdr.id, gcdrCustomerId: world.customer.gcdrId };
            return true;
          });
          aj.link = link.outcome === 'success' ? 'done' : 'link-pending';
          save();
        }
        emit({ system: 'asset', status: 'ok', message: aj.link === 'link-pending' ? `${name}: vínculo gcdrAssetId pendente` : name, id: aj.tb.id });
      }

      // ── Steps 1–3 — por item, sequencial, fail-fast ───────────────────────
      for (const p of op.plan) {
        const j = op.items[p.itemKey];
        if (isClosed(p) || itemReadyForCentral(j)) continue;
        if (assetFailed.has(p.asset.name)) break;
        const ids = assetIds.get(p.asset.name) || {};
        const base = { itemKey: p.itemKey, centralId: p.centralId };
        const report = (system: 'gcdr' | 'ingestion' | 'tb', sj: SystemJournal) => {
          const ok = isPresent(sj);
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

        // 1. GCDR
        emit({ ...base, system: 'gcdr', status: 'running' });
        await ensure(
          j.gcdr,
          () =>
            call('gcdr.createDevice', p.name, true, () => {
              if (world.gcdr.devices.some((d) => d.name === p.name && d.customerId === world.customer.gcdrId)) throw new SimHttpError(409, 'device name already exists');
              const d: SimGcdrDevice = {
                id: nextId('gcdr-dev'),
                name: p.name,
                customerId: world.customer.gcdrId,
                assetId: ids.gcdrId || '',
                centralId: p.centralId,
                slaveId: p.slaveId,
                label: p.label,
                identifier: p.identifier,
                metadata: {
                  myioType: p.deviceProfile,
                  channels: [],
                  addr_low: p.addrLow,
                  addr_high: p.addrHigh,
                  provisioningBatchId: op.batchId,
                  provisioningItemKey: p.itemKey,
                  source: 'tb-add-device-wizard',
                },
              };
              world.gcdr.devices.push(d);
              return { id: d.id };
            }),
          () => lookupGcdrDevice(p, ids.gcdrId)
        );
        if (!report('gcdr', j.gcdr)) break;

        // 2. Ingestion
        emit({ ...base, system: 'ingestion', status: 'running' });
        await ensure(
          j.ingestion,
          () =>
            call('ingestion.createDevice', p.name, true, () => {
              if (world.ingestion.devices.some((d) => d.id === p.ingestionId)) throw new SimHttpError(400, 'duplicate key value violates unique constraint "devices_pkey"');
              const gatewayId = ingestionGatewayIdOf({ id: p.centralId });
              if (world.ingestion.devices.some((d) => d.gatewayId === gatewayId && d.slaveId === p.slaveId)) {
                throw new SimHttpError(400, 'duplicate key value violates unique constraint "devices_gateway_id_slave_id_key"');
              }
              world.ingestion.devices.push({ id: p.ingestionId, name: p.name, customerId: world.customer.ingestionId, assetId: ids.ingestionId || '', gatewayId, slaveId: p.slaveId });
              return { id: p.ingestionId };
            }),
          () => lookupIngestionDevice(p)
        );
        if (!report('ingestion', j.ingestion)) break;

        // 3. TB: POST com o marcador (atômico) → dono → relação → atributos
        emit({ ...base, system: 'tb', status: 'running' });
        await ensure(
          j.tb,
          () =>
            call('tb.createDevice', p.name, true, () => {
              if (world.tb.devices.some((d) => d.name === p.name)) throw new SimHttpError(400, 'Device with such name already exists!');
              const d: SimTbDevice = {
                id: nextId('tb-dev'),
                name: p.name,
                label: p.label,
                customerId: world.customer.tbId,
                ownerOk: false,
                assetId: null,
                additionalInfo: { provisioningBatchId: op.batchId, provisioningItemKey: p.itemKey },
                attrs: {},
              };
              world.tb.devices.push(d);
              return { id: d.id };
            }),
          () => lookupTbDevice(p)
        );
        if (isPresent(j.tb) && j.tb.completion !== 'done') {
          const device = () => world.tb.devices.find((d) => d.id === j.tb.id);
          const stepsTb: Array<{ step: 'owner' | 'relation' | 'attrs'; op: SimOp; run: () => void }> = [
            { step: 'owner', op: 'tb.deviceOwner', run: () => { const d = device(); if (d) d.ownerOk = true; } },
            { step: 'relation', op: 'tb.deviceRelation', run: () => { const d = device(); if (d) d.assetId = ids.tbId || null; } },
            {
              step: 'attrs',
              op: 'tb.deviceAttrs',
              run: () => {
                const d = device();
                if (d) {
                  d.attrs = {
                    ...d.attrs,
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
                  };
                }
              },
            },
          ];
          const from = Math.max(0, stepsTb.findIndex((s) => s.step === (j.tb.completion || 'owner')));
          let completed = true;
          for (const s of stepsTb.slice(from)) {
            j.tb.completion = s.step;
            save();
            const r = await call(s.op, p.name, true, () => { s.run(); return true; });
            if (r.outcome !== 'success') {
              // passos idempotentes: basta repetir na retomada, a partir do passo registrado
              j.tb.lastError = r.error || `falha em ${s.step}`;
              completed = false;
              save();
              break;
            }
          }
          if (completed) {
            j.tb.completion = 'done';
            delete j.tb.lastError;
            save();
          }
        }
        const tbOk = isPresent(j.tb) && j.tb.completion === 'done';
        emit({
          ...base,
          system: 'tb',
          status: tbOk ? 'ok' : j.tb.state === 'conflicting' ? 'conflict' : j.tb.state === 'inconclusive' ? 'pending-reconciliation' : 'error',
          resourceState: j.tb.state,
          ...(j.tb.id ? { id: j.tb.id } : {}),
          ...(j.tb.lastError && !tbOk ? { message: j.tb.lastError } : {}),
        });
        if (!tbOk) break;
      }

      // ── Step 4 — central: um POST por central, conferido em /api/state ────
      for (const id of working) {
        const cj = op.centrals[id];
        const ready = itemsOf(id).filter((p) => itemReadyForCentral(op.items[p.itemKey]) && !isPresent(op.items[p.itemKey].central) && !isClosed(p));
        if (!ready.length) continue;
        emit({ system: 'central', status: 'running', centralId: id });
        for (let round = 0; round <= CENTRAL_BACKOFF_MS.length; round++) {
          if (round > 0) await sleep(CENTRAL_BACKOFF_MS[round - 1]);
          // nunca reenviar um slave que já está presente
          const before = await readCentralState(id);
          if (before.outcome !== 'success' || !before.body) continue;
          const toSend = ready.filter((p) => {
            const j = op.items[p.itemKey];
            const st = classifyLookup(slaveLookup(before.body as CentralSlave[], p));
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
          const partialFirst = toSend[0];
          const post = await centralCall('central.provision', id, true, (c) => {
            toSend.forEach((p) => {
              const row = { id: p.slaveId, name: p.name, addr_low: p.addrLow, addr_high: p.addrHigh };
              const i = c.slaves.findIndex((s) => s.id === p.slaveId);
              // a central real SOBRESCREVE um slave_id existente (Q-13)
              if (i >= 0) c.slaves[i] = row;
              else c.slaves.push(row);
            });
            return true;
          });
          if (post.outcome !== 'success' && post.body === true) {
            // `partial`: a central ficou só com o primeiro slave
            const c = machineAt(hostOf(id)) as SimCentral;
            c.slaves = c.slaves.filter((s) => !toSend.some((p) => p !== partialFirst && p.slaveId === s.id));
          }
          const after = await readCentralState(id);
          toSend.forEach((p) => {
            const j = op.items[p.itemKey];
            if (after.outcome !== 'success' || !after.body) {
              j.central = { ...j.central, state: 'inconclusive', lastError: 'Não foi possível conferir a central após o envio.' };
              return;
            }
            const st = classifyLookup(slaveLookup(after.body, p));
            if (st === 'owned') {
              j.central = { state: (j.central.attempt || 1) > 1 ? 'owned' : 'created', id: String(p.slaveId), attempt: j.central.attempt };
            } else if (st === 'conflicting') {
              j.central = { ...j.central, state: 'conflicting', lastError: `O slaveId ${p.slaveId} está na central com outro nome/endereço.` };
            } else if (post.outcome === 'success') {
              j.central = { ...j.central, state: 'inconclusive', lastError: 'A central confirmou o envio, mas o slave não aparece no estado.' };
            } else {
              j.central = { ...j.central, state: 'absent', lastError: post.error || 'A central não respondeu.' };
            }
          });
          save();
          if (ready.every((p) => op.items[p.itemKey].central.state !== 'absent')) break;
        }
        const allOk = ready.every((p) => isPresent(op.items[p.itemKey].central));
        cj.provision.state = allOk ? 'created' : ready.some((p) => op.items[p.itemKey].central.state === 'conflicting') ? 'conflicting' : ready.some((p) => op.items[p.itemKey].central.state === 'inconclusive') ? 'inconclusive' : 'absent';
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
    } catch (err) {
      if (err instanceof SimHalt) {
        halted = true;
        throw err;
      }
      if (err instanceof StorageStop) {
        storageStopped = true;
        message = 'Armazenamento do navegador indisponível — exporte o registro.';
      } else {
        throw err;
      }
    } finally {
      if (!halted) {
        // Finally — por central com restoreRequired: ENABLE → restoredAt (mesmo se todos os devices já existem)
        for (const [id, cj] of Object.entries(op.centrals)) {
          if (!cj.mqtt.restoreRequired) continue;
          let restored = false;
          try {
            const r = await setMqtt(id, 'enable');
            restored = r.outcome === 'success';
          } catch (err) {
            if (err instanceof SimHalt) throw err;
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
    }
    return finish();
  }

  // ── lookup() — "Verificar de novo" ─────────────────────────────────────────

  async function lookup(op: OperationRecord, itemKey: string): Promise<ItemJournal> {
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
    apply1(j.gcdr, await lookupGcdrDevice(p, gcdrAssetId));
    apply1(j.ingestion, await lookupIngestionDevice(p));
    apply1(j.tb, await lookupTbDevice(p));
    const state = await readCentralState(p.centralId);
    apply1(j.central, state.outcome === 'success' && state.body ? slaveLookup(state.body, p) : { ok: false });
    j.status = deriveItemStatus(j);
    return j;
  }

  // ── Slice D — "Desfazer lote": as portas sobre o mundo simulado ─────────────

  function undoPorts(): UndoPorts {
    const cust = world.customer;
    const asRead = <T>(r: CallResult<T | null>): UndoRead<T> => {
      if (r.outcome !== 'success') return { ok: false, ...(r.error ? { error: r.error } : {}) };
      return r.body ? { ok: true, found: true, value: r.body } : { ok: true, found: false };
    };
    const asWrite = (r: CallResult<unknown>) => ({ outcome: r.outcome, ...(r.error ? { error: r.error } : {}) });
    const drop = <T extends { id: string }>(list: T[], id: string) => {
      const i = list.findIndex((x) => x.id === id);
      if (i < 0) throw new SimHttpError(404, 'não encontrado');
      list.splice(i, 1);
      return true;
    };
    return {
      customers: () => ({ tb: cust.tbId, gcdr: cust.gcdrId, ingestion: cust.ingestionId }),
      async revalidate(op) {
        if (activeCustomer() !== op.customerTB_ID || cust.tbId !== op.customerTB_ID || cust.gcdrId !== op.gcdrCustomerId) {
          return `Este cadastro pertence a outro shopping (${op.customerName || op.customerTB_ID}) — abra o dashboard correto.`;
        }
        const tree = await call('gcdr.tree', undefined, false, () => true);
        if (tree.outcome !== 'success') return 'GCDR indisponível: não foi possível revalidar o cliente. Nada foi removido.';
        for (const id of Array.from(new Set(op.plan.map((p) => p.centralId)))) {
          const c = world.centrals[id];
          if (!c) return `A central ${id} não pertence mais a este cliente no GCDR. Nada foi removido.`;
          const recorded = op.centrals[id]?.hardwareId;
          if (recorded !== undefined && centralHostIdOf({ id, hardwareId: recorded }) !== centralHostIdOf(c)) {
            return `O hardware da central ${c.name} mudou no GCDR depois da gravação deste lote. Nada foi removido — confira a central.`;
          }
        }
        return null;
      },
      centralName: (id) => world.centrals[id]?.name || id,
      async centralState(id) {
        const r = await readCentralState(id);
        return r.outcome === 'success' && r.body ? { ok: true, slaves: r.body } : { ok: false, ...(r.error ? { error: r.error } : {}) };
      },
      async mqttStatus(id) {
        const r = await readMqtt(id);
        return r.outcome === 'success' && r.body ? r.body : 'unknown';
      },
      async setMqtt(id, intent) {
        const value = intent === 'ENABLE' ? 'enable' : 'disable';
        await setMqtt(id, value);
        const r = await readMqtt(id);
        return r.outcome === 'success' && r.body === value;
      },
      async removeSlaves(centralId, slaveIds) {
        const snapshot = (machineAt(hostOf(centralId))?.slaves || []).map((s) => ({ ...s }));
        const r = await centralCall('central.removeSlaves', centralId, true, (c) => {
          if (!c.ignoresRemove) c.slaves = c.slaves.filter((s) => !slaveIds.includes(s.id));
          return true;
        });
        if (r.outcome !== 'success' && r.body === true) {
          // `partial`: a central removeu só o primeiro slave
          const c = machineAt(hostOf(centralId)) as SimCentral;
          snapshot.filter((s) => slaveIds.slice(1).includes(s.id) && !c.slaves.some((x) => x.id === s.id)).forEach((s) => c.slaves.push(s));
        }
        return asWrite(r);
      },
      async getDevice(system, id, name) {
        if (system === 'tb') {
          return asRead<UndoDeviceFacts>(
            await call('tb.getDevice', name, false, () => {
              const d = world.tb.devices.find((x) => x.id === id);
              return d ? { id: d.id, name: d.name, customerId: d.customerId, batchId: d.additionalInfo?.provisioningBatchId, itemKey: d.additionalInfo?.provisioningItemKey } : null;
            })
          );
        }
        if (system === 'gcdr') {
          return asRead<UndoDeviceFacts>(
            await call('gcdr.getDevice', name, false, () => {
              const d = world.gcdr.devices.find((x) => x.id === id);
              return d
                ? { id: d.id, name: d.name, customerId: d.customerId, batchId: d.metadata?.provisioningBatchId, itemKey: d.metadata?.provisioningItemKey, source: d.metadata?.source, centralId: d.centralId, slaveId: d.slaveId }
                : null;
            })
          );
        }
        return asRead<UndoDeviceFacts>(
          await call('ingestion.getDevice', name, false, () => {
            const d = world.ingestion.devices.find((x) => x.id === id && !x.isDeleted);
            return d ? { id: d.id, name: d.name, customerId: d.customerId, gatewayId: d.gatewayId, slaveId: d.slaveId } : null;
          })
        );
      },
      async tbTelemetryKeys(id, name) {
        const r = await call('tb.telemetryKeys', name, false, () => (world.tb.devices.find((x) => x.id === id)?.telemetryKeys || []).slice());
        return r.outcome === 'success' && r.body ? { ok: true, keys: r.body } : { ok: false };
      },
      async deleteDevice(system, id, name) {
        if (system === 'tb') return asWrite(await call('tb.deleteDevice', name, true, () => drop(world.tb.devices, id)));
        if (system === 'gcdr') return asWrite(await call('gcdr.deleteDevice', name, true, () => drop(world.gcdr.devices, id)));
        return asWrite(
          await call('ingestion.deleteDevice', name, true, () => {
            const d = world.ingestion.devices.find((x) => x.id === id && !x.isDeleted);
            if (!d) throw new SimHttpError(404, 'não encontrado');
            d.isDeleted = true; // remoção lógica: a linha (e o par gateway/slave) continua no banco
            return true;
          })
        );
      },
      async getAsset(system, id, name) {
        if (system === 'tb') {
          return asRead<UndoAssetFacts>(
            await call('tb.getAsset', name, false, () => {
              const a = world.tb.assets.find((x) => x.id === id);
              return a ? { id: a.id, name: a.name, customerId: a.customerId, batchId: a.additionalInfo?.provisioningBatchId } : null;
            })
          );
        }
        return asRead<UndoAssetFacts>(
          await call('gcdr.getAsset', name, false, () => {
            const a = world.gcdr.assets.find((x) => x.id === id);
            return a ? { id: a.id, name: a.name, customerId: a.customerId, batchId: a.metadata?.provisioningBatchId } : null;
          })
        );
      },
      async assetOccupants(system, id, name) {
        const r =
          system === 'tb'
            ? await call('tb.assetOccupants', name, false, () => world.tb.devices.filter((d) => d.assetId === id).length)
            : await call('gcdr.assetOccupants', name, false, () => world.gcdr.devices.filter((d) => d.assetId === id).length);
        return r.outcome === 'success' && typeof r.body === 'number' ? { ok: true, count: r.body } : { ok: false };
      },
      async deleteAsset(system, id, name) {
        if (system === 'tb') return asWrite(await call('tb.deleteAsset', name, true, () => drop(world.tb.assets, id)));
        return asWrite(await call('gcdr.deleteAsset', name, true, () => drop(world.gcdr.assets, id)));
      },
      sleep,
      now,
    };
  }

  /** Dry run do desfazer: só leituras do mundo simulado. */
  async function planUndo(op: OperationRecord): Promise<UndoBatchPlan> {
    return planUndoWith(op, undoPorts());
  }

  /**
   * Desfazer sobre o mundo simulado. Depois de um `halt-*` (aba fechada) o "processo morreu": nenhuma
   * porta responde, nada é persistido e nenhum evento sai — nem a retomada do MQTT.
   */
  async function undo(op: OperationRecord, acceptance: UndoAcceptance | null, onEvent: (e: WizardStepEvent) => void, persist: (op: OperationRecord) => void): Promise<UndoBatchResult> {
    let halted = false;
    const raw = undoPorts() as unknown as Record<string, unknown>;
    const ports: Record<string, unknown> = {};
    Object.keys(raw).forEach((k) => {
      const fn = raw[k] as (...a: unknown[]) => unknown;
      if (k === 'customers' || k === 'centralName' || k === 'now') {
        ports[k] = fn;
        return;
      }
      ports[k] = async (...a: unknown[]) => {
        if (halted) throw new SimHalt('após a interrupção');
        try {
          return await fn(...a);
        } catch (err) {
          if (err instanceof SimHalt) halted = true;
          throw err;
        }
      };
    });
    return runUndo(
      op,
      acceptance,
      ports as unknown as UndoPorts,
      (e) => {
        if (!halted) onEvent(e);
      },
      (o) => {
        if (!halted) persist(o);
      }
    );
  }

  return {
    world,
    context,
    plan,
    apply,
    lookup,
    planUndo,
    undo,
    inject: (failure) => {
      failures.push({ ...failure });
    },
    clearFailures: () => {
      failures.length = 0;
    },
    pendingFailures: () => failures.map((f) => ({ ...f })),
  };
}

/** Quantas chamadas do log são mutações de negócio (fora da allowlist do dry run). */
export function countMutations(world: SimWorld, fromIndex = 0): number {
  return world.log.slice(fromIndex).filter((l) => l.mutation && !DRY_RUN_ALLOWLIST.includes(l.op)).length;
}
