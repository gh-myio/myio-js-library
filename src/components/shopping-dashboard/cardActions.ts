/**
 * Shopping dashboard — card action routing by device profile (port of the three card handlers of
 * the v-5.2.0 TELEMETRY widget: `handleActionDashboard`, `handleActionReport`,
 * `handleActionSettings`).
 *
 * The controller only hands over the context (tokens, hosts, period). Which modal opens, and with
 * which data source, is decided here from `deviceProfile` + the domain descriptor
 * (`descriptor.deviceKinds`): a meter opens the consumption chart / report of the Data Apps API, a
 * tank the level modal / report fed by the ThingsBoard timeseries, a thermostat the reading modal
 * / report with the sensor offset and the valid range applied.
 *
 * No credential lives here: tokens and client ids arrive in the context. The modal functions are
 * resolved at call time (`ctx.openers`, else `window.MyIOLibrary`), which keeps this module free
 * of DOM-heavy imports and lets tests inject fakes.
 */

import type { DomainDescriptor, DomainDeviceKind, DomainDeviceKindRule } from '../../types/domain/DomainDescriptor';
import { findDeviceKindRule, isReadingMissing } from '../telemetry-grid-shopping/cardEntity';

export type ShoppingCardAction = 'dashboard' | 'report' | 'settings';

export type ShoppingCardActionTarget =
  | 'consumption-dashboard'
  | 'level-dashboard'
  | 'reading-dashboard'
  | 'consumption-report'
  | 'level-report'
  | 'reading-report'
  | 'settings';

export interface ShoppingCardActionRoute {
  action: ShoppingCardAction;
  kind: DomainDeviceKind;
  target: ShoppingCardActionTarget;
  /** The descriptor rule the profile matched (carries the level keys / report domain), if any. */
  rule: DomainDeviceKindRule | null;
}

/** The fields of a grid device the actions read (`TelemetryDevice` is a superset). */
export interface ShoppingCardDevice {
  entityId?: string;
  gcdrDeviceId?: string;
  ingestionId?: string;
  labelOrName?: string;
  name?: string;
  deviceIdentifier?: string;
  identifier?: string;
  deviceProfile?: string;
  deviceStatus?: string;
  slaveId?: string | number;
  centralId?: string;
  centralName?: string;
  customerId?: string;
  customerName?: string;
  val?: number | null;
  [key: string]: unknown;
}

type DescriptorMap = Record<string, DomainDescriptor | undefined>;

const TARGETS: Record<DomainDeviceKind, Record<'dashboard' | 'report', ShoppingCardActionTarget>> = {
  meter: { dashboard: 'consumption-dashboard', report: 'consumption-report' },
  tank: { dashboard: 'level-dashboard', report: 'level-report' },
  thermostat: { dashboard: 'reading-dashboard', report: 'reading-report' },
};

/** Which modal a card action opens for a device. `null` for an unknown action. */
export function resolveCardAction(
  device: ShoppingCardDevice | null | undefined,
  action: string,
  opts: { domainDescriptor?: DomainDescriptor | null; domainMap?: DescriptorMap | null } = {}
): ShoppingCardActionRoute | null {
  if (action !== 'dashboard' && action !== 'report' && action !== 'settings') return null;
  const rule = findDeviceKindRule(device?.deviceProfile, opts.domainDescriptor, opts.domainMap);
  const kind: DomainDeviceKind = rule?.kind || opts.domainDescriptor?.deviceKinds?.default || 'meter';
  return { action, kind, rule, target: action === 'settings' ? 'settings' : TARGETS[kind][action] };
}

type Opener = (options: Record<string, unknown>) => unknown;

export interface ShoppingCardActionOpeners {
  openDashboardPopupEnergy: Opener;
  openDashboardPopupWaterTank: Opener;
  openTemperatureModal: Opener;
  openDashboardPopupReport: Opener;
  openDashboardPopupSettings: Opener;
  /** Optional 15-min aggregate source for the reading modal. */
  createIngestionTemperatureAggregateFetcher?: (cfg: Record<string, unknown>) => unknown;
}

export interface ShoppingCardActionContext {
  /** Domain code of the device (a tree code) — also the Data Apps path segment / report domain. */
  domainCode: string;
  domainDescriptor?: DomainDescriptor | null;
  domainMap?: DescriptorMap | null;
  /** Period of the header date picker. */
  period?: { startISO?: string | null; endISO?: string | null } | null;
  tbBaseUrl?: string;
  dataApiHost?: string;
  /** ThingsBoard JWT of the logged-in user. */
  getTbToken: () => string | null | undefined | Promise<string | null | undefined>;
  /** Data Apps (ingestion) bearer token. */
  getIngestionToken?: () => Promise<string | null | undefined>;
  credentials?: { clientId?: string; clientSecret?: string } | null;
  customerTbId?: string | null;
  customerName?: string;
  userEmail?: string;
  isSuperAdmin?: boolean;
  isHoldingAdmin?: boolean;
  enableAnnotationsOnboarding?: boolean;
  canShowDemandButtons?: unknown;
  /** Ideal range of an instant domain (customer limits). */
  idealRange?: { min?: number | null; max?: number | null } | null;
  /** Customer override of the descriptor's valid range. */
  clampRange?: { min?: number | null; max?: number | null } | null;
  /** Read the reading modal's series from the Data Apps API instead of ThingsBoard. */
  useIngestionReadings?: boolean;
  currentReadingMaxAgeMinutes?: number;
  palette?: unknown;
  timezone?: string;
  /** Prefetched alarm data for the settings modal's Alarms tab. */
  alarms?: { bundle?: unknown; customerAlarms?: unknown } | null;
  /** ED-1400: called with the TB id while the settings modal is open, with `null` when it closes. */
  setSettingsDeepLink?: (tbId: string | null) => void;
  toast?: { error?: (message: string, durationMs?: number) => unknown } | null;
  openers?: Partial<ShoppingCardActionOpeners>;
  fetchImpl?: typeof fetch;
  logger?: { log?: (...a: unknown[]) => void; warn?: (...a: unknown[]) => void; error?: (...a: unknown[]) => void };
}

export interface ShoppingCardActionResult {
  ok: boolean;
  target: ShoppingCardActionTarget | null;
  /** Why nothing opened (`unknown-action`, `no-auth`, `no-tb-id`, `no-ingestion-id`, `unavailable`, `error`). */
  reason?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// "1d" rows carry the São Paulo civil date (the report modal groups by timestamp.slice(0, 10)).
const SP_OFFSET_MS = 3 * 60 * 60 * 1000;
const spDate = (ts: number): string => new Date(ts - SP_OFFSET_MS).toISOString().slice(0, 10);

const labelOf = (d: ShoppingCardDevice): string => String(d.labelOrName || d.name || '');
const identifierOf = (d: ShoppingCardDevice): string => String(d.deviceIdentifier || d.identifier || '');
const finite = (v: unknown): number | null =>
  v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);

function rangeOf(r: { min?: number | null; max?: number | null } | null | undefined): { min: number; max: number } | null {
  const min = finite(r?.min);
  const max = finite(r?.max);
  return min !== null && max !== null ? { min, max } : null;
}

/** The ThingsBoard device id of a card, or null when the item only carries GCDR / ingestion ids. */
export function resolveCardTbId(device: ShoppingCardDevice | null | undefined): string | null {
  const id = String(device?.entityId || '').trim();
  if (!id || !UUID_RE.test(id)) return null;
  if (id === device?.gcdrDeviceId || id === device?.ingestionId) return null;
  return id;
}

/** User-facing text for a failed dashboard action (v-5.2.0 mapping). */
export function friendlyCardActionError(err: unknown): string {
  const raw = String((err as { message?: string })?.message || err || '').toLowerCase();
  if (/token.*expired|authentication token|token_expired/.test(raw)) {
    return 'Sessão expirada. Recarregue a página para continuar.';
  }
  if (/device not found|404/.test(raw)) {
    return 'Dispositivo não encontrado. Verifique a integração ou contate o suporte.';
  }
  if (/insufficient permissions|401|403|unauthorized|forbidden/.test(raw)) {
    return 'Sem permissão para acessar este dispositivo. Tente recarregar a página.';
  }
  if (/failed to fetch device/.test(raw)) {
    return 'Não foi possível carregar os dados do dispositivo. Tente novamente.';
  }
  return 'Não foi possível abrir o painel. Tente novamente.';
}

function opener<K extends keyof ShoppingCardActionOpeners>(
  ctx: ShoppingCardActionContext,
  name: K
): ShoppingCardActionOpeners[K] | undefined {
  const injected = ctx.openers?.[name];
  if (typeof injected === 'function') return injected as ShoppingCardActionOpeners[K];
  const lib = (globalThis as { MyIOLibrary?: Partial<ShoppingCardActionOpeners> }).MyIOLibrary;
  return typeof lib?.[name] === 'function' ? (lib[name] as ShoppingCardActionOpeners[K]) : undefined;
}

const fetchOf = (ctx: ShoppingCardActionContext): typeof fetch => ctx.fetchImpl || fetch;
const trimUrl = (u?: string): string => String(u || '').replace(/\/+$/, '');

interface Series {
  ts: number;
  value: number;
}

/** Hourly series of one device from the Data Apps API (`/telemetry/devices/{id}/{domainCode}`). */
async function fetchIngestionSeries(
  ctx: ShoppingCardActionContext,
  ingestionId: string,
  startISO: string,
  endISO: string
): Promise<Series[]> {
  const token = await ctx.getIngestionToken?.();
  const url =
    `${trimUrl(ctx.dataApiHost)}/telemetry/devices/${encodeURIComponent(ingestionId)}/${encodeURIComponent(ctx.domainCode)}` +
    `?startTime=${encodeURIComponent(startISO)}&endTime=${encodeURIComponent(endISO)}&granularity=1h&deep=0`;
  const res = await fetchOf(ctx)(url, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
  if (!res.ok) throw new Error(`Ingestion API error: ${res.status}`);
  const body = await res.json();
  const rows = (Array.isArray(body) ? body : [body]) as Array<{ id?: string; consumption?: unknown[] } | null>;
  const row = rows.find((r) => r && r.id === ingestionId) || rows[0] || null;
  const out: Series[] = [];
  for (const e of ((row && row.consumption) || []) as Array<{ timestamp?: string; value?: unknown } | null>) {
    const ts = new Date(String(e?.timestamp)).getTime();
    const value = Number(e?.value);
    if (Number.isFinite(ts) && Number.isFinite(value)) out.push({ ts, value });
  }
  return out;
}

const toReportRows = (deviceId: string, points: Series[], granularity: unknown) => [
  {
    deviceId,
    consumption: points.map((p) => ({
      timestamp: granularity === '1h' ? new Date(p.ts).toISOString() : `${spDate(p.ts)}T00:00:00-03:00`,
      value: p.value,
    })),
  },
];

function periodTs(ctx: ShoppingCardActionContext): { startTs: number; endTs: number } {
  const s = ctx.period?.startISO ? new Date(ctx.period.startISO).getTime() : NaN;
  const e = ctx.period?.endISO ? new Date(ctx.period.endISO).getTime() : NaN;
  return {
    startTs: Number.isFinite(s) ? s : Date.now() - 86400000,
    endTs: Number.isFinite(e) ? e : Date.now(),
  };
}

// ── dashboard ───────────────────────────────────────────────────────────────

async function openReadingDashboard(device: ShoppingCardDevice, ctx: ShoppingCardActionContext, jwt: string) {
  const open = opener(ctx, 'openTemperatureModal');
  if (!open) throw new Error('unavailable');
  const { startTs, endTs } = periodTs(ctx);
  const ingestionId = device.ingestionId || '';
  const offset = Number(device.temperatureOffset ?? device.offSetTemperature ?? 0) || 0;
  const ideal = ctx.idealRange || null;
  const clamp = rangeOf(ctx.clampRange);

  let dataFetcher: unknown = null;
  let aggregateFetcher: unknown = null;
  // Default: the same source the cards' values come from (descriptor.valueSource).
  const useIngestion = ctx.useIngestionReadings ?? ctx.domainDescriptor?.valueSource === 'device-latest';
  if (useIngestion && ingestionId && ctx.dataApiHost && ctx.getIngestionToken) {
    dataFetcher = (fromTs: number, toTs: number) =>
      fetchIngestionSeries(ctx, ingestionId, new Date(fromTs).toISOString(), new Date(toTs).toISOString());
    const gatewayId = device.centralId && device.centralId !== 'N/A' ? String(device.centralId) : '';
    const slaveId = Number(device.slaveId);
    const makeAggregate = opener(ctx, 'createIngestionTemperatureAggregateFetcher');
    if (makeAggregate && gatewayId && Number.isFinite(slaveId) && String(device.slaveId ?? '') !== '') {
      aggregateFetcher = makeAggregate({
        apiHost: trimUrl(ctx.dataApiHost),
        gatewayId,
        slaveId,
        timezone: ctx.timezone || 'America/Sao_Paulo',
        getToken: ctx.getIngestionToken,
        fetchImpl: ctx.fetchImpl,
      });
    }
  }

  return open({
    token: jwt,
    deviceId: device.entityId,
    startDate: new Date(startTs).toISOString(),
    endDate: new Date(endTs).toISOString(),
    label: labelOf(device) || 'Sensor',
    // No usable reading → the modal shows "N/A", never zero.
    currentTemperature: isReadingMissing(device as Record<string, unknown>) ? null : finite(device.val),
    temperatureMin: finite(device.temperatureMin) ?? finite(ideal?.min),
    temperatureMax: finite(device.temperatureMax) ?? finite(ideal?.max),
    temperatureStatus: device.temperatureStatus || undefined,
    temperatureOffset: offset,
    theme: 'light',
    deviceName: String(device.name || ''),
    customerName: device.customerName || ctx.customerName || '',
    palette: ctx.palette || undefined,
    locale: 'pt-BR',
    granularity: 'hour',
    ...(clamp ? { clampRange: clamp } : {}),
    ...(dataFetcher ? { dataFetcher } : {}),
    ...(aggregateFetcher ? { aggregateFetcher } : {}),
    currentTemperatureMaxAgeMinutes: ctx.currentReadingMaxAgeMinutes ?? 120,
  });
}

async function openLevelDashboard(
  device: ShoppingCardDevice,
  ctx: ShoppingCardActionContext,
  jwt: string,
  rule: DomainDeviceKindRule | null
) {
  const open = opener(ctx, 'openDashboardPopupWaterTank');
  if (!open) throw new Error('unavailable');
  const { startTs, endTs } = periodTs(ctx);
  const waterLevel = finite(device.waterLevel);
  const waterPercentage = finite(device.waterPercentage);
  // The fraction (0–1) wins; a bare level is taken as a percentage already.
  const currentLevel = waterPercentage !== null ? waterPercentage * 100 : waterLevel ?? 0;
  return open({
    deviceId: device.entityId,
    deviceType: device.deviceProfile, // legacy field name; the value is the profile
    tbJwtToken: jwt,
    startTs,
    endTs,
    label: labelOf(device) || 'Reservatório',
    currentLevel,
    currentLevelClamped: Math.min(100, Math.max(0, currentLevel)),
    waterLevel,
    waterPercentage,
    slaveId: device.slaveId,
    centralId: device.centralId,
    timezone: ctx.timezone || 'America/Sao_Paulo',
    ...(rule?.telemetryKeys ? { telemetryKeys: rule.telemetryKeys } : {}),
    onError: (error: { message?: string }) => {
      ctx.logger?.error?.('[card-actions] level modal error:', error);
      ctx.toast?.error?.(`Erro: ${error?.message || 'falha ao carregar'}`);
    },
  });
}

async function openConsumptionDashboard(device: ShoppingCardDevice, ctx: ShoppingCardActionContext, jwt: string) {
  const open = opener(ctx, 'openDashboardPopupEnergy');
  if (!open) throw new Error('unavailable');
  const ingestionToken = await ctx.getIngestionToken?.();
  return open({
    deviceId: device.entityId,
    readingType: ctx.domainCode,
    deviceProfile: device.deviceProfile || null,
    canShowDemandButtons: ctx.canShowDemandButtons,
    startDate: ctx.period?.startISO || undefined,
    endDate: ctx.period?.endISO || undefined,
    tbJwtToken: jwt,
    ingestionToken: ingestionToken || undefined,
    clientId: ctx.credentials?.clientId || undefined,
    clientSecret: ctx.credentials?.clientSecret || undefined,
    onError: (error: { message?: string }) => {
      ctx.logger?.error?.('[card-actions] consumption modal error:', error);
      ctx.toast?.error?.(`Erro: ${error?.message || 'falha ao carregar'}`);
    },
  });
}

// ── report ──────────────────────────────────────────────────────────────────

function reportBase(device: ShoppingCardDevice, ctx: ShoppingCardActionContext) {
  return {
    ingestionId: device.ingestionId || undefined,
    identifier: identifierOf(device) || undefined,
    label: labelOf(device),
    deviceName: String(device.name || ''),
    theme: ctx.palette || undefined,
    customerName: device.customerName || ctx.customerName || '',
  };
}

async function openLevelReport(
  device: ShoppingCardDevice,
  ctx: ShoppingCardActionContext,
  rule: DomainDeviceKindRule | null
) {
  const open = opener(ctx, 'openDashboardPopupReport');
  if (!open) throw new Error('unavailable');
  const tbId = String(device.entityId || '');
  const key = rule?.levelKey || '';
  // Reservoirs do not exist in the Data Apps API: the level is the TB timeseries (0–1 → %).
  const fetcher = async ({ startISO, endISO, granularity }: { startISO: string; endISO: string; granularity?: string }) => {
    const token = await ctx.getTbToken();
    const url =
      `${trimUrl(ctx.tbBaseUrl)}/api/plugins/telemetry/DEVICE/${encodeURIComponent(tbId)}/values/timeseries` +
      `?keys=${encodeURIComponent(key)}&startTs=${new Date(startISO).getTime()}&endTs=${new Date(endISO).getTime()}&limit=50000&agg=NONE`;
    const res = await fetchOf(ctx)(url, { headers: { 'X-Authorization': `Bearer ${token}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as Record<string, Array<{ ts: unknown; value: unknown }>>;
    const points = (body[key] || [])
      .map((p) => ({ ts: Number(p.ts), value: Number(p.value) * 100 }))
      .filter((p) => Number.isFinite(p.ts) && Number.isFinite(p.value));
    return toReportRows(tbId, points, granularity);
  };
  return open({
    ...reportBase(device, ctx),
    deviceId: tbId,
    domain: rule?.reportDomain || ctx.domainCode,
    fetcher,
    api: {
      dataApiBaseUrl: ctx.dataApiHost || undefined,
      clientId: ctx.credentials?.clientId || undefined,
      clientSecret: ctx.credentials?.clientSecret || undefined,
    },
  });
}

async function openReadingReport(device: ShoppingCardDevice, ctx: ShoppingCardActionContext) {
  const open = opener(ctx, 'openDashboardPopupReport');
  if (!open) throw new Error('unavailable');
  const ingestionId = String(device.ingestionId || '');
  const offset = Number(device.temperatureOffset ?? device.offSetTemperature ?? 0) || 0;
  // Customer clamp when configured, else the descriptor's valid range.
  const valid = rangeOf(ctx.clampRange) || rangeOf(ctx.domainDescriptor?.validRange);

  // Always the Data Apps series (the TB key can be stale): offset added to every reading,
  // readings outside the valid range dropped.
  const fetcher = async ({ startISO, endISO, granularity }: { startISO: string; endISO: string; granularity?: string }) => {
    const raw = await fetchIngestionSeries(ctx, ingestionId, startISO, endISO);
    const points: Series[] = [];
    let discarded = 0;
    for (const p of raw) {
      const value = p.value + offset;
      if (valid && (value < valid.min || value > valid.max)) {
        discarded++;
        continue;
      }
      points.push({ ts: p.ts, value });
    }
    if (discarded) ctx.logger?.log?.(`[card-actions] report: ${discarded} leituras fora da faixa válida descartadas`);
    return toReportRows(ingestionId, points, granularity);
  };

  const ideal = rangeOf(ctx.idealRange);
  return open({
    ...reportBase(device, ctx),
    ingestionId,
    deviceId: device.entityId,
    domain: ctx.domainCode,
    temperatureOffset: offset, // already applied by the fetcher — the modal only displays it
    temperatureIdealRange: ideal,
    fetcher,
    api: {
      dataApiBaseUrl: ctx.dataApiHost || undefined,
      clientId: ctx.credentials?.clientId || undefined,
      clientSecret: ctx.credentials?.clientSecret || undefined,
      ingestionToken: (await ctx.getIngestionToken?.()) || undefined,
    },
  });
}

async function openConsumptionReport(device: ShoppingCardDevice, ctx: ShoppingCardActionContext) {
  const open = opener(ctx, 'openDashboardPopupReport');
  if (!open) throw new Error('unavailable');
  const ingestionToken = await ctx.getIngestionToken?.();
  if (!ingestionToken) throw new Error('no-ingestion-token');
  return open({
    ...reportBase(device, ctx),
    domain: ctx.domainCode,
    api: {
      dataApiBaseUrl: ctx.dataApiHost || undefined,
      clientId: ctx.credentials?.clientId || undefined,
      clientSecret: ctx.credentials?.clientSecret || undefined,
      ingestionToken,
    },
  });
}

// ── settings ────────────────────────────────────────────────────────────────

async function fetchMasterAdminPassword(ctx: ShoppingCardActionContext, jwt: string): Promise<string | null> {
  if (!ctx.customerTbId) return null;
  try {
    const url = `${trimUrl(ctx.tbBaseUrl)}/api/plugins/telemetry/CUSTOMER/${encodeURIComponent(ctx.customerTbId)}/values/attributes/SERVER_SCOPE?keys=master_admin_password`;
    const res = await fetchOf(ctx)(url, { headers: { 'X-Authorization': `Bearer ${jwt}` } });
    if (!res.ok) return null;
    const data = await res.json();
    const attr = Array.isArray(data) ? data.find((a: { key?: string }) => a?.key === 'master_admin_password') : null;
    return attr?.value || null;
  } catch (e) {
    ctx.logger?.warn?.('[card-actions] master_admin_password indisponível:', e);
    return null;
  }
}

async function openSettings(device: ShoppingCardDevice, ctx: ShoppingCardActionContext, jwt: string, tbId: string) {
  const open = opener(ctx, 'openDashboardPopupSettings');
  if (!open) throw new Error('unavailable');
  // ED-1400: modal open → #<tab>&settings&<tbId>; closed / saved → #<tab>.
  const restore = () => ctx.setSettingsDeepLink?.(null);
  ctx.setSettingsDeepLink?.(tbId);
  try {
    const masterAdminPassword = await fetchMasterAdminPassword(ctx, jwt);
    return await open({
      deviceId: tbId,
      ingestionId: device.ingestionId || undefined,
      label: labelOf(device),
      deviceName: String(device.name || ''),
      jwtToken: jwt,
      domain: ctx.domainCode,
      deviceType: device.deviceProfile || undefined, // legacy field name; the value is the profile
      deviceProfile: device.deviceProfile || null,
      customerId: ctx.customerTbId || device.customerId || null,
      superadmin: ctx.isSuperAdmin === true,
      userEmail: ctx.userEmail || '',
      holdingAdmin: ctx.isHoldingAdmin === true,
      enableAnnotationsOnboarding: ctx.enableAnnotationsOnboarding === true,
      createdTime: device.createdTime ?? null,
      lastActivityTime: device.lastActivityTime ?? null,
      connectionData: {
        centralName: device.centralName,
        connectionStatusTime: device.connectionStatusTime ?? device.lastConnectTime ?? null,
        lastDisconnectTime: device.lastDisconnectTime ?? null,
        timeVal: device.timeVal ?? device.lastActivityTime ?? null,
        deviceStatus: device.deviceStatus || 'no_info',
      },
      ui: { title: 'Configurações', width: 1100 },
      mapInstantaneousPower: device.mapInstantaneousPower,
      deviceMapInstaneousPower: device.deviceMapInstaneousPower ?? null,
      gcdrDeviceId: device.gcdrDeviceId || null,
      prefetchedBundle: ctx.alarms?.bundle ?? null,
      prefetchedAlarms: ctx.alarms?.customerAlarms ?? null,
      masterAdminPassword,
      api: { tbBaseUrl: ctx.tbBaseUrl || undefined, dataApiBaseUrl: ctx.dataApiHost || undefined },
      onSaved: restore, // saving closes the modal without calling onClose
      onClose: restore,
    });
  } catch (e) {
    restore();
    throw e;
  }
}

// ── entry point ─────────────────────────────────────────────────────────────

/**
 * Run a card action. Never throws: a failure is reported through `ctx.toast` and the result.
 */
export async function openShoppingDeviceAction(
  action: string,
  device: ShoppingCardDevice | null | undefined,
  ctx: ShoppingCardActionContext
): Promise<ShoppingCardActionResult> {
  const route = resolveCardAction(device, action, ctx);
  if (!route || !device) {
    ctx.logger?.warn?.('[card-actions] ação desconhecida:', action);
    return { ok: false, target: null, reason: 'unknown-action' };
  }
  const fail = (reason: string, message: string): ShoppingCardActionResult => {
    ctx.toast?.error?.(message);
    return { ok: false, target: route.target, reason };
  };

  try {
    const jwt = await ctx.getTbToken();
    if (!jwt) return fail('no-auth', 'Autenticação necessária. Faça login novamente.');

    switch (route.target) {
      case 'settings': {
        const tbId = resolveCardTbId(device);
        if (!tbId) {
          ctx.logger?.warn?.('[card-actions] card sem id do ThingsBoard:', device.labelOrName, device.entityId);
          return fail('no-tb-id', 'Não foi possível identificar o deviceId do ThingsBoard para este card.');
        }
        await openSettings(device, ctx, jwt, tbId);
        break;
      }
      case 'reading-dashboard':
        await openReadingDashboard(device, ctx, jwt);
        break;
      case 'level-dashboard':
        await openLevelDashboard(device, ctx, jwt, route.rule);
        break;
      case 'consumption-dashboard':
        await openConsumptionDashboard(device, ctx, jwt);
        break;
      case 'level-report':
        await openLevelReport(device, ctx, route.rule);
        break;
      case 'reading-report':
        if (!device.ingestionId) {
          return fail('no-ingestion-id', 'Sensor sem ingestionId — não é possível gerar o relatório.');
        }
        await openReadingReport(device, ctx);
        break;
      case 'consumption-report':
        await openConsumptionReport(device, ctx);
        break;
    }
    return { ok: true, target: route.target };
  } catch (err) {
    const message = String((err as { message?: string })?.message || err);
    ctx.logger?.error?.('[card-actions] falha:', action, message);
    if (message === 'unavailable') {
      return fail('unavailable', 'Recurso indisponível nesta versão da biblioteca. Atualize a biblioteca MyIO.');
    }
    if (message === 'no-ingestion-token') {
      return fail('no-ingestion-token', 'Credenciais ainda carregando. Tente novamente em instantes.');
    }
    return fail(
      'error',
      route.action === 'dashboard'
        ? friendlyCardActionError(err)
        : route.action === 'report'
          ? 'Não foi possível abrir o relatório. Tente novamente.'
          : 'Não foi possível abrir as configurações. Tente novamente.'
    );
  }
}
