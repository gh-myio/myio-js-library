/**
 * DeviceProfileTab
 *
 * MyIO-admin-only tab in SettingsModalView: ThingsBoard identity + SERVER_SCOPE
 * attribute dump for a device, with inline editing for the fields support
 * actually needs to fix ("force" in the GCDR-Upsell-Setup vocabulary):
 * Type (TB device profile entity), Label, Device Profile (app attribute),
 * Identifier, Ingestion ID (+ single-device sync), GCDR Device/Customer/Asset
 * ID, and Owner (customer reassignment).
 *
 * Every write mirrors the exact API call already used and proven in
 * `src/components/premium-modals/upsell/openUpsellModal.ts` (GCDR-Upsell-Setup's
 * bulk "Forçar Atributo" / "Forçar Device Profile" / "Atribuir Owner" / "Sync
 * Ingestion ID" tools) — just scoped to one device instead of a bulk selection:
 *   - SERVER_SCOPE attribute: `POST /api/plugins/telemetry/DEVICE/{id}/attributes/SERVER_SCOPE`
 *   - Label / Type (TB): fetch `GET /api/device/{id}`, patch the field, `POST /api/device`
 *   - Owner: `POST /api/owner/CUSTOMER/{customerId}/DEVICE/{id}` (falls back to
 *     `POST /api/customer/{customerId}/device/{id}` on CE instances, no /api/owner route)
 *   - Ingestion ID sync: same ingestion-API match-by-centralId+slaveId algorithm
 *     as the bulk tool's "Sync Ingestion ID", for this one device.
 *
 * Self-contained, same shape as ExclusionGroupsTab: constructor(config) ->
 * init() (fetch + render) -> destroy(). Gated to MyIO admins by the caller
 * (SettingsModalView only mounts/shows this tab when isSuperAdmin()).
 */

import { TariffApiClient, type WireTariffCategory } from '../../../pricing-panel/tariffApiClient';
import { openConfirmDialog, openMessageDialog } from '../../dialog';
import type { ConfirmDialogParams } from '../../dialog/types';
import {
  addFieldChange,
  emitDeviceSettingsChanged,
  resolveDashboardCustomerId,
  settingsProfileDomain,
  type DeviceFieldChanges,
} from '../deviceSettingsEvents';
import {
  confirmIdentifierChange,
  describeSiblingFailures,
  findSpaceSiblings,
  identifierChanged,
  newIdentifierBatchId,
  writeIdentifierToSiblings,
  type SpaceSibling,
  type SpaceSiblingsResolver,
} from '../spaceSiblings';
import { recordIdentifierChanges, type IdentifierChangeTarget } from '../device-changes/deviceChangesQueue';
import type { DeviceSettingsEntityResult } from '../deviceSettingsEvents';
import type { ChangeAuthor } from '../types';
import {
  getActiveProfile,
  resolveCategory,
  resolveGroup,
  type ClassificationDomain,
  type DeviceClassificationProfile,
} from '../../../../utils/devices/deviceClassificationProfile';
import {
  DEVICE_PROFILE_CATEGORY_LABELS,
  DEVICE_PROFILE_DOMAIN_LABELS,
  DEVICE_PROFILE_GROUP_LABELS,
  getDeviceProfileSuggestions,
  previewDeviceProfileDestination,
  resolveObservedDeviceProfiles,
  type DeviceProfileDestination,
  type ObservedDeviceProfile,
  type ObservedProfilesResolver,
} from './deviceProfileSuggestions';

export interface DeviceProfileTabConfig {
  container: HTMLElement;
  /** ThingsBoard Device UUID */
  deviceId: string;
  jwtToken: string;
  tbBaseUrl: string;
  /**
   * GCDR (RFC-0081): mostra e altera a categoria de tarifa do device. Sem `baseUrl`
   * ou sem gcdrDeviceId (config ou atributo SERVER_SCOPE) a linha avisa o motivo.
   */
  gcdr?: {
    baseUrl?: string;
    apiKey?: string;
    tenantId?: string;
    /** Default: atributo SERVER_SCOPE `gcdrDeviceId` */
    deviceId?: string;
  };
  /** RFC-0243: domain of the opener — hint for the event and base of the inline "card movido" notice. */
  domain?: 'energy' | 'water' | 'temperature';
  /** RFC-0243: TB customer of the dashboard (default `MyIOUtils.customerTB_ID`). */
  dashboardCustomerId?: string;
  /** RFC-0243: mount target of `openMessageDialog` (the Settings overlay; default document.body). */
  dialogContainer?: HTMLElement;
  /** ED-1413: base z-index of this tab's dialogs (the Settings modal passes one above its overlay). */
  dialogZIndex?: number;
  /**
   * RFC-0243 A2: devices of this dashboard sharing the identifier (space siblings).
   * Default: `window.MyIOOrchestrator.findDevicesByIdentifier`; none → no siblings dialog.
   */
  spaceSiblingsResolver?: SpaceSiblingsResolver | null;
  /** RFC-0243 A2: who made the change (GCDR history — the customer API key carries no user). */
  changedBy?: () => ChangeAuthor | undefined;
  /** RFC-0243 A2: customer scope of the ED-1413 queue entries (gcdrCustomerId / tenant). */
  gcdrScope?: string;
  /** RFC-0243 B: confirmation dialog (owner leaves / domain move). Default `openConfirmDialog` (RFC-0205). */
  openDialog?: (params: ConfirmDialogParams) => Promise<string | null>;
  /**
   * RFC-0243 C (AC-14): `deviceProfile` values observed on this dashboard, per domain.
   * Default: `window.MyIOOrchestrator.getObservedDeviceProfiles`; older MAIN / none → `[]`.
   */
  observedProfilesResolver?: ObservedProfilesResolver | null;
  /**
   * RFC-0243 C (AC-14): active classification profile of the dashboard (combobox rules + preview).
   * Default: `MyIOUtils.deviceClassificationProfile` (MAIN) → `getActiveProfile()`.
   * `null` → no rules: suggestions from observed values only, preview "destino indisponível".
   */
  classificationProfile?: DeviceClassificationProfile | null;
}

/** RFC-0243: inline message under a row (destination of the card, or the error of a write). */
interface RowNotice {
  text: string;
  tone: 'info' | 'warn' | 'error';
}

/** RFC-0243: human names of the classification groups/categories used in the inline notice. */
const GROUP_LABELS = DEVICE_PROFILE_GROUP_LABELS;
const CATEGORY_LABELS = DEVICE_PROFILE_CATEGORY_LABELS;
const DOMAIN_LABELS = DEVICE_PROFILE_DOMAIN_LABELS;

/** RFC-0243 C: max suggestions rendered in the `deviceProfile` combobox. */
const PROFILE_SUGGESTIONS_LIMIT = 50;
let comboSeq = 0;

const DEVICE_PROFILE_UNDEFINED_TOOLTIP = 'Sem perfil: este device é contabilizado como Área Comum';

/** Estado da categoria de tarifa (GCDR) do device. */
interface TariffCategoryState {
  status: 'loading' | 'ok' | 'unavailable' | 'error';
  current: string | null;
  categories: WireTariffCategory[];
  message?: string;
}

interface TbEntityRef {
  id: string;
  entityType: string;
}

interface TbDeviceEntity {
  id?: TbEntityRef;
  name?: string;
  type?: string;
  label?: string;
  deviceProfileId?: TbEntityRef;
  deviceProfileName?: string;
  customerId?: TbEntityRef;
  createdTime?: number;
  [key: string]: unknown;
}

interface TbAttribute {
  key: string;
  value: unknown;
}

interface DeviceProfileOption {
  id: string;
  name: string;
}

interface CustomerOption {
  id: string;
  title: string;
}

// ThingsBoard's placeholder customerId for "no customer assigned" (public/tenant-owned devices).
const TB_NULL_CUSTOMER_ID = '13814000-1dd2-11b2-8080-808080808080';

const STYLES_ID = 'dpt-styles';

/** Plain SERVER_SCOPE attributes editable inline as free text. */
const EDITABLE_ATTRS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'deviceProfile', label: 'Device Profile' },
  { key: 'identifier', label: 'Identifier' },
  { key: 'gcdrDeviceId', label: 'GCDR Device ID' },
  { key: 'gcdrCustomerId', label: 'GCDR Customer ID' },
  { key: 'gcdrAssetId', label: 'GCDR Asset ID' },
];

/**
 * Atributos da seção "Todos os atributos SERVER_SCOPE" editáveis inline (texto livre).
 * Aparecem mesmo quando ainda não existem no device, para poderem ser criados.
 */
const EDITABLE_OTHER_ATTRS: ReadonlyArray<string> = ['contract', 'floor'];

/** Epoch em ms plausível (2001 → 2286): evita tratar contadores/IDs numéricos como data. */
const MIN_EPOCH_MS = 1e12;
const MAX_EPOCH_MS = 1e13;

/**
 * Atributo de data/hora? Chaves terminadas em Time / At / Ts / Timestamp (ex.: lastActivityTime,
 * gcdrSyncAt, inactivityAlarmTime) com valor epoch-ms ou ISO-8601.
 */
export function attrTimestampMs(key: string, value: unknown): number | null {
  if (!/(Time|At|Ts|Timestamp)$/.test(key)) return null;
  if (typeof value === 'number' || (typeof value === 'string' && /^\d{12,13}$/.test(value.trim()))) {
    const n = Number(value);
    return n >= MIN_EPOCH_MS && n < MAX_EPOCH_MS ? n : null;
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const n = Date.parse(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** "há 5 min" / "há 2 h" / "há 3 dias" / "em 4 min" relativo a `now`. */
export function relativeTime(ts: number, now = Date.now()): string {
  const diff = now - ts;
  const abs = Math.abs(diff);
  const min = Math.round(abs / 60000);
  let txt: string;
  if (min < 1) txt = 'menos de 1 min';
  else if (min < 60) txt = `${min} min`;
  else if (min < 48 * 60) txt = `${Math.round(min / 60)} h`;
  else txt = `${Math.round(min / 1440)} dias`;
  return diff >= 0 ? `há ${txt}` : `em ${txt}`;
}

/** Read-only classification attrs shown alongside the editable ones. */
const READONLY_ATTRS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'deviceType', label: 'Device Type' },
  { key: 'slaveId', label: 'Slave ID' },
  { key: 'centralId', label: 'Central ID' },
  { key: 'centralName', label: 'Central' },
];

export class DeviceProfileTab {
  private config: DeviceProfileTabConfig;
  private entity: TbDeviceEntity | null = null;
  private attributes: TbAttribute[] = [];
  private ownerName: string | null = null;
  private deviceProfileOptions: DeviceProfileOption[] | null = null;
  private customerOptions: CustomerOption[] | null = null;
  private tariff: TariffCategoryState = { status: 'loading', current: null, categories: [] };
  /** RFC-0243: inline notice per row field — survives the re-render after a save. */
  private rowNotices = new Map<string, RowNotice>();
  /** RFC-0243 C: observed `deviceProfile` values per domain (read once per tab). */
  private observedCache = new Map<string, ObservedDeviceProfile[]>();

  constructor(config: DeviceProfileTabConfig) {
    this.config = config;
  }

  async init(): Promise<void> {
    this.config.container.innerHTML = this.getLoadingHTML();
    this.injectStyles();
    await this.loadAll();
    this.renderAndAttach();
  }

  destroy(): void {
    // No external resources to clean up (no timers, no global listeners).
  }

  // --------------------------------------------------------------------------
  // Private — data
  // --------------------------------------------------------------------------

  private headers(extra?: Record<string, string>): Record<string, string> {
    return { 'X-Authorization': `Bearer ${this.config.jwtToken}`, ...(extra || {}) };
  }

  private async loadAll(): Promise<void> {
    const [entity, attributes] = await Promise.all([this.fetchEntity(), this.fetchAttributes()]);
    this.entity = entity;
    this.attributes = attributes;

    const customerId = entity?.customerId?.id;
    const [ownerName] = await Promise.all([
      customerId && customerId !== TB_NULL_CUSTOMER_ID ? this.fetchCustomerName(customerId) : Promise.resolve(null),
      this.loadTariffCategory(),
    ]);
    this.ownerName = ownerName;
  }

  // ---- Categoria de tarifa (GCDR RFC-0081) ----------------------------------

  private gcdrClient(): TariffApiClient | null {
    const g = this.config.gcdr;
    if (!g?.baseUrl || (!g.apiKey && !g.tenantId)) return null;
    return new TariffApiClient({
      baseUrl: String(g.baseUrl).replace(/\/api\/v1\/?$/, ''),
      apiKey: g.apiKey,
      tenantId: g.tenantId,
    });
  }

  private gcdrDeviceId(): string {
    return String(this.config.gcdr?.deviceId || this.attrValue('gcdrDeviceId') || '').trim();
  }

  /** Categoria atual do device + categorias do customer (globais + próprias) no GCDR. */
  private async loadTariffCategory(): Promise<void> {
    const client = this.gcdrClient();
    const id = this.gcdrDeviceId();
    if (!client) {
      this.tariff = { status: 'unavailable', current: null, categories: [], message: 'GCDR não configurado no dashboard' };
      return;
    }
    if (!id) {
      this.tariff = { status: 'unavailable', current: null, categories: [], message: 'Device sem gcdrDeviceId' };
      return;
    }
    try {
      const device = await client.getDevice(id);
      const categories = device.customerId
        ? await client.listCategories(device.customerId, { includeInactive: true })
        : [];
      this.tariff = { status: 'ok', current: device.tariffCategory, categories };
    } catch (e) {
      const code = (e as { code?: string })?.code;
      this.tariff = {
        status: 'error',
        current: null,
        categories: [],
        message: `Não foi possível ler o GCDR${code ? ` (${code})` : ''}`,
      };
    }
  }

  private tariffCategoryLabel(key: string | null): string {
    if (!key) return '— sem categoria —';
    const c = this.tariff.categories.find((x) => x.key === key);
    return c ? `${c.label}${c.isActive === false ? ' (inativa)' : ''}` : key;
  }

  private renderTariffCategoryRow(): string {
    const t = this.tariff;
    if (t.status !== 'ok') {
      const text = t.status === 'loading' ? 'Carregando…' : t.message || '—';
      return `
        <div class="dpt-row" data-field="tariffCategory">
          <span class="dpt-label">Categoria de tarifa</span>
          <span class="dpt-value dpt-muted" data-testid="dpt-tariff-category">${this.esc(text)}</span>
        </div>`;
    }
    return `
      <div class="dpt-row dpt-row--editable" data-field="tariffCategory" data-kind="tariff-category">
        <span class="dpt-label">Categoria de tarifa</span>
        <span class="dpt-value-wrap">
          <span class="dpt-value" data-view data-testid="dpt-tariff-category">${this.esc(this.tariffCategoryLabel(t.current))}</span>
          <button type="button" class="dpt-icon-btn" data-action="edit" title="Alterar categoria">✏️</button>
        </span>
      </div>`;
  }

  private async fetchEntity(): Promise<TbDeviceEntity | null> {
    try {
      const { tbBaseUrl, deviceId } = this.config;
      const res = await fetch(`${tbBaseUrl}/api/device/${deviceId}`, { headers: this.headers() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as TbDeviceEntity;
    } catch (e) {
      console.warn('[DeviceProfileTab] Failed to fetch device entity:', e);
      return null;
    }
  }

  private async fetchAttributes(): Promise<TbAttribute[]> {
    try {
      const { tbBaseUrl, deviceId } = this.config;
      const res = await fetch(
        `${tbBaseUrl}/api/plugins/telemetry/DEVICE/${deviceId}/values/attributes/SERVER_SCOPE`,
        { headers: this.headers() },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = await res.json();
      return Array.isArray(raw) ? (raw as TbAttribute[]) : [];
    } catch (e) {
      console.warn('[DeviceProfileTab] Failed to fetch device attributes:', e);
      return [];
    }
  }

  private async fetchCustomerName(customerId: string): Promise<string | null> {
    try {
      const res = await fetch(`${this.config.tbBaseUrl}/api/customer/${customerId}`, {
        headers: this.headers(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const c = await res.json();
      return c?.title || c?.name || null;
    } catch (e) {
      console.warn('[DeviceProfileTab] Failed to fetch customer name:', e);
      return null;
    }
  }

  private async fetchDeviceProfileOptions(): Promise<DeviceProfileOption[]> {
    if (this.deviceProfileOptions) return this.deviceProfileOptions;
    try {
      const res = await fetch(`${this.config.tbBaseUrl}/api/deviceProfile/names?activeOnly=true`, {
        headers: this.headers(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = (await res.json()) as Array<{ id: { id: string }; name: string }>;
      this.deviceProfileOptions = raw.map((p) => ({ id: p.id.id, name: p.name }));
    } catch (e) {
      console.warn('[DeviceProfileTab] Failed to fetch device profiles:', e);
      this.deviceProfileOptions = [];
    }
    return this.deviceProfileOptions;
  }

  private async fetchCustomerOptions(): Promise<CustomerOption[]> {
    if (this.customerOptions) return this.customerOptions;
    try {
      const res = await fetch(
        `${this.config.tbBaseUrl}/api/customers?pageSize=200&page=0&sortProperty=title&sortOrder=ASC`,
        { headers: this.headers() },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const data = (json?.data || []) as Array<{ id: { id: string }; title: string }>;
      this.customerOptions = data.map((c) => ({ id: c.id.id, title: c.title }));
    } catch (e) {
      console.warn('[DeviceProfileTab] Failed to fetch customers:', e);
      this.customerOptions = [];
    }
    return this.customerOptions;
  }

  private attrValue(key: string): unknown {
    return this.attributes.find((a) => a.key === key)?.value;
  }

  // --------------------------------------------------------------------------
  // Private — writes (one call per field, mirroring openUpsellModal.ts 1:1)
  // --------------------------------------------------------------------------

  /** `POST .../attributes/SERVER_SCOPE` — same call as the bulk "Forçar Atributo" tool. */
  private async saveAttribute(key: string, value: string): Promise<void> {
    const { tbBaseUrl, deviceId } = this.config;
    const res = await fetch(`${tbBaseUrl}/api/plugins/telemetry/DEVICE/${deviceId}/attributes/SERVER_SCOPE`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ [key]: value }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const idx = this.attributes.findIndex((a) => a.key === key);
    if (idx >= 0) this.attributes[idx] = { key, value };
    else this.attributes.push({ key, value });
  }

  /** RFC-0243 A2: the same SERVER_SCOPE write on ANOTHER device (a space sibling). Never throws. */
  private async saveAttributesFor(
    tbDeviceId: string,
    payload: Record<string, unknown>
  ): Promise<{ ok: boolean; written?: Record<string, unknown>; error?: unknown }> {
    try {
      const res = await fetch(
        `${this.config.tbBaseUrl}/api/plugins/telemetry/DEVICE/${tbDeviceId}/attributes/SERVER_SCOPE`,
        {
          method: 'POST',
          headers: this.headers({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(payload),
        }
      );
      return res.ok ? { ok: true, written: { ...payload } } : { ok: false, error: `HTTP ${res.status}` };
    } catch (error) {
      return { ok: false, error };
    }
  }

  /**
   * RFC-0243 A2 — inline ✏️ of `identifier`: resolves the space siblings with the OLD value
   * (before the write), asks "apenas este / todos / cancelar" when there are any, writes, then
   * publishes ONE event (entities[] + batchId) and records the GCDR history (ED-1413 queue).
   * @returns false when the user cancelled (nothing written).
   */
  private async commitIdentifier(value: string): Promise<boolean> {
    const deviceId = this.config.deviceId;
    const previous = String(this.attrValue('identifier') ?? '').trim();
    if (!identifierChanged(previous, value)) {
      // Same LUC (or cleared): plain write, as before
      await this.saveAttribute('identifier', value);
      this.emitChange('identifier', previous, value);
      return true;
    }

    const siblings = previous
      ? await findSpaceSiblings({ identifier: previous, deviceId, resolver: this.config.spaceSiblingsResolver })
      : [];
    const scope = await confirmIdentifierChange({
      from: previous,
      to: value,
      siblings,
      container: this.config.dialogContainer,
      zIndex: this.config.dialogZIndex,
    });
    if (scope === 'cancel') return false;

    await this.saveAttribute('identifier', value); // failure → row error, siblings untouched

    const entities: DeviceSettingsEntityResult[] = [];
    const own: Partial<DeviceFieldChanges> = {};
    addFieldChange(own, 'identifier', previous, value);
    entities.push({ deviceId, changes: own });
    const targets: IdentifierChangeTarget[] = [
      { tbDeviceId: deviceId, gcdrDeviceId: this.gcdrDeviceId(), from: previous, label: this.entity?.label },
    ];

    let batchId: string | undefined;
    if (scope === 'all' && siblings.length > 0) {
      batchId = newIdentifierBatchId();
      const results = await writeIdentifierToSiblings({
        siblings,
        identifier: value,
        save: (tbId, payload) => this.saveAttributesFor(tbId, payload),
      });
      const failed: SpaceSibling[] = [];
      for (const r of results) {
        const from = String(r.sibling.identifier ?? previous).trim();
        if (!r.ok) {
          failed.push(r.sibling);
          continue;
        }
        const changes: Partial<DeviceFieldChanges> = {};
        addFieldChange(changes, 'identifier', from, value);
        entities.push({ deviceId: r.sibling.tbId, changes });
        targets.push({
          tbDeviceId: r.sibling.tbId,
          gcdrDeviceId: r.sibling.gcdrDeviceId,
          from,
          label: r.sibling.label || r.sibling.name,
        });
      }
      this.rowNotices.set(
        'identifier',
        failed.length
          ? { tone: 'error', text: describeSiblingFailures(failed, previous) }
          : { tone: 'info', text: `LUC atualizado em ${results.length + 1} sensores do espaço` }
      );
    }

    try {
      emitDeviceSettingsChanged({
        source: 'device-profile',
        domain: this.config.domain,
        dashboardCustomerId: resolveDashboardCustomerId(this.config.dashboardCustomerId),
        ...(batchId ? { batchId } : {}),
        entities,
      });
    } catch (e) {
      console.warn('[DeviceProfileTab] RFC-0243: failed to emit device-settings-changed:', e);
    }

    try {
      const g = this.config.gcdr || {};
      recordIdentifierChanges(
        { targets, to: value, changedBy: this.config.changedBy?.(), batchId },
        {
          api: { gcdrApiBaseUrl: g.baseUrl, gcdrApiKey: g.apiKey, gcdrTenantId: g.tenantId },
          scope: this.config.gcdrScope,
        }
      );
    } catch (e) {
      console.error('[DeviceProfileTab] RFC-0243: failed to record identifier change in GCDR:', e);
    }
    return true;
  }

  /** Fetch → patch one field → `POST /api/device` (same pattern as saveEntityLabel/changeDeviceProfile). */
  private async saveEntityField(patch: Partial<TbDeviceEntity>): Promise<void> {
    const { tbBaseUrl, deviceId } = this.config;
    const getRes = await fetch(`${tbBaseUrl}/api/device/${deviceId}`, { headers: this.headers() });
    if (!getRes.ok) throw new Error(`HTTP ${getRes.status}`);
    const device = await getRes.json();
    const postRes = await fetch(`${tbBaseUrl}/api/device`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...device, ...patch }),
    });
    if (!postRes.ok) throw new Error(`HTTP ${postRes.status}`);
    this.entity = { ...this.entity, ...patch } as TbDeviceEntity;
  }

  /** `POST /api/owner/CUSTOMER/{id}/DEVICE/{id}` with CE fallback — same as changeDeviceOwner(). */
  private async saveOwner(newCustomerId: string): Promise<void> {
    const { tbBaseUrl, deviceId } = this.config;
    const peRes = await fetch(`${tbBaseUrl}/api/owner/CUSTOMER/${newCustomerId}/DEVICE/${deviceId}`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify([]),
    });
    if (!peRes.ok) {
      if (peRes.status !== 404) throw new Error(`HTTP ${peRes.status}`);
      const ceRes = await fetch(`${tbBaseUrl}/api/customer/${newCustomerId}/device/${deviceId}`, {
        method: 'POST',
        headers: this.headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({}),
      });
      if (!ceRes.ok) throw new Error(`HTTP ${ceRes.status}`);
    }
    this.entity = { ...this.entity, customerId: { id: newCustomerId, entityType: 'CUSTOMER' } } as TbDeviceEntity;
    this.ownerName = await this.fetchCustomerName(newCustomerId);
  }

  /**
   * Single-device "Sync Ingestion ID" — identical match algorithm to the bulk
   * tool (customer's `ingestionId` attr → this device's centralId+slaveId →
   * paged ingestion-API device list → match by gateway hardwareUuid+slaveId),
   * scoped to one device. Reuses the same ingestion-API app credentials
   * already shipped in openUpsellModal.ts (not a new secret).
   */
  private async syncIngestionId(): Promise<{ ok: boolean; message: string }> {
    const INGESTION_AUTH_URL = 'https://api.data.apps.myio-bas.com/api/v1/auth';
    const INGESTION_API_BASE = 'https://api.data.apps.myio-bas.com/api/v1';
    const INGESTION_CLIENT_ID = 'myioadmi_mekj7xw7_sccibe';
    const INGESTION_CLIENT_SECRET = 'KmXhNZu0uydeWZ8scAi43h7P2pntGoWkdzNVMSjbVj3slEsZ5hGVXyayshgJAoqA';

    const centralId = this.attrValue('centralId') as string | undefined;
    const slaveId = this.attrValue('slaveId') as string | number | undefined;
    if (!centralId || slaveId === undefined || slaveId === null || slaveId === '') {
      return { ok: false, message: 'Device sem centralId/slaveId — não é possível localizar na Ingestion API.' };
    }

    const customerId = this.entity?.customerId?.id;
    if (!customerId || customerId === TB_NULL_CUSTOMER_ID) {
      return { ok: false, message: 'Device sem Owner (customer) — não é possível resolver o customer da Ingestion API.' };
    }
    const customerAttrs = await this.fetchCustomerAttrs(customerId);
    const ingestionCustomerId = customerAttrs.find((a) => a.key === 'ingestionId')?.value as string | undefined;
    if (!ingestionCustomerId) {
      return { ok: false, message: 'Customer não tem atributo ingestionId configurado no ThingsBoard.' };
    }

    const authRes = await fetch(INGESTION_AUTH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: INGESTION_CLIENT_ID, client_secret: INGESTION_CLIENT_SECRET }),
    });
    if (!authRes.ok) throw new Error(`Ingestion auth HTTP ${authRes.status}`);
    const authJson = await authRes.json();
    const token = authJson?.access_token;
    if (!token) throw new Error('Ingestion auth: access_token ausente na resposta.');

    const slaveIdNum = typeof slaveId === 'string' ? parseInt(slaveId, 10) : slaveId;
    let page = 1;
    let match: { id: string } | null = null;
    let fallback: { id: string } | null = null;
    // Bounded to 50 pages (5000 devices) — matches the bulk tool's page=100/req ceiling in practice.
    for (; page <= 50 && !match; page++) {
      const res = await fetch(
        `${INGESTION_API_BASE}/management/devices?page=${page}&limit=100&customerId=${encodeURIComponent(
          ingestionCustomerId,
        )}&includeInactive=false&sortBy=name&sortOrder=asc`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (!res.ok) throw new Error(`Ingestion devices HTTP ${res.status}`);
      const json = await res.json();
      const list: Array<{ id: string; slaveId?: number; gatewayId?: string; gateway?: { hardwareUuid?: string; id?: string } }> =
        json?.data || [];
      // hardwareUuid first; if none matches on any page, fall back to gatewayId / gateway.id
      // (replaced central: ingestion gateway keeps the OLD uuid as id — same rule as the bulk sync).
      for (const d of list) {
        if (d.slaveId !== slaveIdNum) continue;
        if (d.gateway?.hardwareUuid === centralId) {
          match = { id: d.id };
          break;
        }
        if (!fallback && (d.gatewayId === centralId || d.gateway?.id === centralId)) fallback = { id: d.id };
      }
      if (match) break;
      const totalPages = json?.pagination?.pages || 1;
      if (page >= totalPages) break;
    }
    if (!match && fallback) match = fallback;

    if (!match) {
      return { ok: false, message: `Nenhum device na Ingestion API com centralId=${centralId} e slaveId=${slaveIdNum}.` };
    }

    const previousIngestionId = this.attrValue('ingestionId');
    await this.saveAttribute('ingestionId', match.id);
    // RFC-0243: the sync is a write outside commitEdit — publish it too
    this.emitChange('ingestionId', previousIngestionId, match.id);
    return { ok: true, message: `ingestionId atualizado: ${match.id}` };
  }

  // --------------------------------------------------------------------------
  // RFC-0243 — live update of the dashboard + inline feedback
  // --------------------------------------------------------------------------

  /** Emits `myio:device-settings-changed` for one confirmed write (no-op when nothing changed). */
  private emitChange(key: string, from: unknown, to: unknown, extra?: (changes: Partial<DeviceFieldChanges>) => void): void {
    try {
      const changes: Partial<DeviceFieldChanges> = {};
      addFieldChange(changes, key, from, to);
      extra?.(changes);
      emitDeviceSettingsChanged({
        source: 'device-profile',
        domain: this.config.domain,
        dashboardCustomerId: resolveDashboardCustomerId(this.config.dashboardCustomerId),
        entities: [{ deviceId: this.config.deviceId, changes }],
      });
    } catch (e) {
      console.warn('[DeviceProfileTab] RFC-0243: failed to emit device-settings-changed:', e);
    }
  }

  /** Domain of the open device before/after a `deviceProfile` change (single rule — settingsProfileDomain). */
  private profileDomains(fromProfile: string, toProfile: string): { from: string; to: string } {
    const base = this.config.domain || 'energy';
    const from = settingsProfileDomain(fromProfile) || base;
    const to = settingsProfileDomain(toProfile) || from;
    return { from, to };
  }

  /**
   * RFC-0243 fatia B §3.5 — a `deviceProfile` of another domain is never blocked, but asks first:
   * "Este device vai sair de Energia e passar para Água". Same domain → no dialog.
   * @returns false when the user cancelled or dismissed (nothing is written).
   */
  private async confirmDomainMove(fromProfile: string, toProfile: string): Promise<boolean> {
    if (!toProfile) return true;
    const { from, to } = this.profileDomains(fromProfile, toProfile);
    if (from === to) return true;
    const choice = await (this.config.openDialog ?? openConfirmDialog)({
      title: 'Mudança de domínio',
      message: `Este device vai sair de ${DOMAIN_LABELS[from] || from} e passar para ${DOMAIN_LABELS[to] || to}.`,
      buttons: [
        { label: 'Cancelar', variant: 'secondary', value: 'cancel', autoFocus: true },
        { label: `Mover para ${DOMAIN_LABELS[to] || to}`, variant: 'primary', value: 'confirm' },
      ],
      container: this.config.dialogContainer,
      zIndex: this.config.dialogZIndex,
    });
    return choice === 'confirm';
  }

  /**
   * RFC-0243 fatia B AC-5 — owner change: asks ONLY when the device really leaves this dashboard
   * (new owner ≠ dashboard customer). Unknown dashboard customer, or the device coming back to it
   * → no dialog. No "Desfazer" (O-6).
   * @returns false when the user cancelled or dismissed (nothing is written).
   */
  private async confirmOwnerLeave(newCustomerId: string): Promise<boolean> {
    if (!this.ownerLeavesDashboard(newCustomerId)) return true;
    const choice = await (this.config.openDialog ?? openConfirmDialog)({
      title: 'Alterar owner',
      message:
        'Este device sairá deste dashboard: o card e os totais deixam de contar com ele. ' +
        'Para voltar, será preciso alterar o owner novamente.',
      buttons: [
        { label: 'Cancelar', variant: 'secondary', value: 'cancel', autoFocus: true },
        { label: 'Alterar owner', variant: 'danger', value: 'confirm' },
      ],
      container: this.config.dialogContainer,
      zIndex: this.config.dialogZIndex,
    });
    return choice === 'confirm';
  }

  private ownerLeavesDashboard(newCustomerId: string): boolean {
    const dashboard = resolveDashboardCustomerId(this.config.dashboardCustomerId);
    return !!dashboard && !!newCustomerId && String(newCustomerId) !== String(dashboard);
  }

  /**
   * Where the card goes after a `deviceProfile` change (same active classification
   * profile the dashboard uses), including a move to another domain (fatia B).
   */
  private describeProfileMove(fromProfile: string, toProfile: string): RowNotice | null {
    try {
      const baseDomain = (this.config.domain || 'energy') as ClassificationDomain;
      // Same domain rule as MAIN_VIEW (settingsProfileDomain): the notice says what the dashboard does
      const fromDomain = (settingsProfileDomain(fromProfile) || baseDomain) as ClassificationDomain;
      const toDomain = (settingsProfileDomain(toProfile) || fromDomain) as ClassificationDomain;
      const identifier = String(this.attrValue('identifier') ?? '');
      const profile = this.classificationProfile() ?? getActiveProfile();
      if (toProfile && toDomain !== fromDomain) {
        // Fatia B: o dashboard move o card de domínio ao vivo (MAIN MOVE-DOMAIN)
        const group = resolveGroup({ deviceProfile: toProfile, identifier }, profile, toDomain).group;
        const where = group && group !== 'ocultos' ? ` → ${GROUP_LABELS[group] || group}` : '';
        return { tone: 'info', text: `Card movido para ${DOMAIN_LABELS[toDomain] || toDomain}${where}` };
      }
      const before = resolveGroup({ deviceProfile: fromProfile, identifier }, profile, baseDomain).group;
      const after = resolveGroup({ deviceProfile: toProfile, identifier }, profile, baseDomain).group;
      if (after === 'ocultos') {
        return before === 'ocultos'
          ? null
          : { tone: 'warn', text: 'Card oculto do dashboard (perfil classificado como Ocultos)' };
      }
      const groupLabel = GROUP_LABELS[after] || after;
      let destination = groupLabel;
      let categoryChanged = false;
      if (baseDomain === 'energy' && after === 'areacomum') {
        const category = resolveCategory({ deviceProfile: toProfile, identifier }, profile, 'energy').category;
        const previous = resolveCategory({ deviceProfile: fromProfile, identifier }, profile, 'energy').category;
        categoryChanged = category !== previous;
        if (category && category !== 'lojas') destination = `${groupLabel} → ${CATEGORY_LABELS[category] || category}`;
      }
      if (after === before && !categoryChanged) return null;
      return { tone: 'info', text: `Card movido para ${destination}` };
    } catch (e) {
      console.warn('[DeviceProfileTab] RFC-0243: could not resolve the destination group:', e);
      return null;
    }
  }

  // --------------------------------------------------------------------------
  // RFC-0243 fatia C (AC-14) — deviceProfile combobox + destination preview
  // --------------------------------------------------------------------------

  /** Active classification profile of the dashboard: config → MAIN (`MyIOUtils`) → library active one. */
  private classificationProfile(): DeviceClassificationProfile | null {
    if (this.config.classificationProfile !== undefined) return this.config.classificationProfile;
    try {
      const fromMain = (window as unknown as { MyIOUtils?: { deviceClassificationProfile?: unknown } }).MyIOUtils
        ?.deviceClassificationProfile as DeviceClassificationProfile | undefined;
      if (fromMain && typeof fromMain === 'object' && fromMain.domains?.energy) return fromMain;
    } catch {
      // sem window (testes/SSR)
    }
    try {
      return getActiveProfile() ?? null;
    } catch {
      return null;
    }
  }

  /** Domain of the device as it is now (profile rule, else the opener's domain). */
  private currentProfileDomain(): string {
    return settingsProfileDomain(String(this.attrValue('deviceProfile') ?? '').trim()) || this.config.domain || 'energy';
  }

  private observedFor(domain: string): ObservedDeviceProfile[] {
    let list = this.observedCache.get(domain);
    if (!list) {
      list = resolveObservedDeviceProfiles(domain, this.config.observedProfilesResolver);
      this.observedCache.set(domain, list);
    }
    return list;
  }

  /** Where the card goes with `value` — same rules as the dashboard, target domain's rules. */
  private profilePreview(value: string): DeviceProfileDestination {
    const currentDomain = this.currentProfileDomain();
    const target = settingsProfileDomain(value) || currentDomain;
    return previewDeviceProfileDestination({
      value,
      item: { identifier: String(this.attrValue('identifier') ?? '') },
      currentDomain,
      customerProfile: this.classificationProfile(),
      observedProfiles: this.observedFor(target),
    });
  }

  /**
   * ✏️ of `deviceProfile`: accessible combobox (free text allowed) with suggestions from the
   * active rules + observed profiles and the destination of each one, plus a live preview of the
   * typed value. ↑/↓ move, Enter picks (or saves when the list is closed), Esc closes the list.
   */
  private beginProfileCombobox(row: HTMLElement, wrap: HTMLElement): void {
    const current = String(this.attrValue('deviceProfile') ?? '').trim();
    const domain = this.currentProfileDomain();
    const listId = `dpt-dp-list-${++comboSeq}`;
    const previewId = `${listId}-preview`;
    wrap.innerHTML = this.editorHtml(
      `<span class="dpt-combo">
        <input class="dpt-input dpt-combo-input" data-edit type="text" role="combobox" aria-autocomplete="list"
          aria-haspopup="listbox" aria-expanded="false" aria-controls="${listId}" aria-describedby="${previewId}"
          aria-label="Device Profile" autocomplete="off" spellcheck="false" value="${this.esc(current)}" />
        <ul class="dpt-combo-list" id="${listId}" role="listbox" aria-label="Sugestões de Device Profile" hidden></ul>
      </span>`
    );
    row.parentElement?.querySelector(`[data-preview-for="deviceProfile"]`)?.remove();
    row.insertAdjacentHTML(
      'afterend',
      `<div class="dpt-row-notice dpt-combo-preview" id="${previewId}" data-preview-for="deviceProfile" data-testid="dpt-profile-preview" role="status" aria-live="polite"></div>`
    );

    const input = wrap.querySelector('input[data-edit]') as HTMLInputElement;
    const list = wrap.querySelector('ul[role="listbox"]') as HTMLUListElement;
    const preview = row.nextElementSibling as HTMLElement;
    if (!input || !list || !preview) return;

    let options: string[] = [];
    let active = -1;
    let dirty = false; // before typing, every suggestion is listed (the input holds the current value)

    const updatePreview = (): void => {
      const value = input.value.trim();
      const p = this.profilePreview(value);
      preview.className = `dpt-row-notice dpt-row-notice--${p.tone} dpt-combo-preview`;
      preview.dataset.unknown = String(p.unknown);
      preview.textContent = `Destino ao salvar: ${value || '(vazio)'} → ${p.text}`;
    };
    const setActive = (i: number): void => {
      active = i;
      list.querySelectorAll<HTMLElement>('[role="option"]').forEach((el, idx) => {
        el.setAttribute('aria-selected', String(idx === i));
        el.classList.toggle('dpt-combo-opt--active', idx === i);
        if (idx === i) el.scrollIntoView?.({ block: 'nearest' });
      });
      if (i >= 0) input.setAttribute('aria-activedescendant', `${listId}-opt-${i}`);
      else input.removeAttribute('aria-activedescendant');
    };
    const close = (): void => {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      setActive(-1);
    };
    const open = (): void => {
      const suggestions = getDeviceProfileSuggestions({
        domain,
        customerProfile: this.classificationProfile(),
        observedProfiles: this.observedFor(domain),
        query: dirty ? input.value : '',
        limit: PROFILE_SUGGESTIONS_LIMIT,
      });
      options = suggestions.map((s) => s.value);
      if (options.length === 0) {
        list.innerHTML = '';
        close();
        return;
      }
      list.innerHTML = suggestions
        .map((s, i) => {
          const p = this.profilePreview(s.value);
          const tags = [
            s.value.toUpperCase() === current.toUpperCase() ? 'atual' : '',
            s.observed ? `${s.count} no painel` : '',
            s.ruleBacked ? 'regra' : '',
          ].filter(Boolean);
          return `<li role="option" id="${listId}-opt-${i}" class="dpt-combo-opt" data-index="${i}" aria-selected="false">
            <span class="dpt-combo-val">${this.esc(s.value)}</span>
            <span class="dpt-combo-dest dpt-combo-dest--${p.tone}">→ ${this.esc(p.text)}</span>
            ${tags.length ? `<span class="dpt-combo-tags">${this.esc(tags.join(' · '))}</span>` : ''}
          </li>`;
        })
        .join('');
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      setActive(-1);
    };
    const choose = (i: number): void => {
      if (i < 0 || i >= options.length) return;
      input.value = options[i];
      dirty = true;
      close();
      updatePreview();
      input.focus();
    };

    input.addEventListener('input', () => {
      dirty = true;
      updatePreview();
      open();
    });
    input.addEventListener('keydown', (ev: KeyboardEvent) => {
      const isOpen = !list.hidden;
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (!isOpen) open();
        if (options.length) setActive(Math.min(active + 1, options.length - 1));
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (!isOpen) {
          open();
          if (options.length) setActive(options.length - 1);
        } else if (options.length) setActive(Math.max(active - 1, 0));
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        if (isOpen && active >= 0) choose(active);
        else (row.querySelector('button[data-action="save"]') as HTMLButtonElement | null)?.click();
      } else if (ev.key === 'Escape') {
        if (isOpen) {
          // only closes the list — the Settings modal stays open
          ev.preventDefault();
          ev.stopPropagation();
          close();
        }
      } else if (ev.key === 'Tab') {
        close();
      }
    });
    input.addEventListener('blur', () => close());
    // mousedown keeps the focus on the input (no blur before the click)
    list.addEventListener('mousedown', (ev) => ev.preventDefault());
    list.addEventListener('click', (ev) => {
      const li = (ev.target as HTMLElement).closest('[role="option"]') as HTMLElement | null;
      if (li) choose(Number(li.dataset.index));
    });

    updatePreview();
    input.focus();
    input.select();
    open();
  }

  /** Inline error on the row; `openMessageDialog` when the row is not on screen. */
  private showRowError(field: string, message: string): void {
    this.rowNotices.set(field, { tone: 'error', text: message });
    const row = this.findRow(field);
    if (row) {
      this.paintRowNotice(row, field);
      return;
    }
    void openMessageDialog({
      title: 'Perfil do dispositivo',
      message,
      severity: 'error',
      container: this.config.dialogContainer,
      zIndex: this.config.dialogZIndex,
    });
  }

  private findRow(field: string): HTMLElement | null {
    const rows = this.config.container.querySelectorAll<HTMLElement>('.dpt-row[data-field]');
    for (const row of Array.from(rows)) if (row.dataset.field === field) return row;
    return null;
  }

  private rowNoticeHtml(field: string): string {
    const n = this.rowNotices.get(field);
    if (!n) return '';
    return `<div class="dpt-row-notice dpt-row-notice--${n.tone}" data-notice-for="${this.esc(field)}" role="${
      n.tone === 'error' ? 'alert' : 'status'
    }">${this.esc(n.text)}</div>`;
  }

  /** Repaints the notice of one row without re-rendering the tab (keeps an open editor). */
  private paintRowNotice(row: HTMLElement, field: string): void {
    const next = row.nextElementSibling as HTMLElement | null;
    if (next?.dataset?.noticeFor === field) next.remove();
    const html = this.rowNoticeHtml(field);
    if (html) row.insertAdjacentHTML('afterend', html);
  }

  private async fetchCustomerAttrs(customerId: string): Promise<TbAttribute[]> {
    const res = await fetch(
      `${this.config.tbBaseUrl}/api/plugins/telemetry/CUSTOMER/${customerId}/values/attributes/SERVER_SCOPE`,
      { headers: this.headers() },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    return Array.isArray(raw) ? (raw as TbAttribute[]) : [];
  }

  // --------------------------------------------------------------------------
  // Private — render
  // --------------------------------------------------------------------------

  private esc(s: string): string {
    return s.replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
    );
  }

  private displayText(value: unknown): string {
    if (value === undefined || value === null || value === '') return '—';
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    }
    return String(value);
  }

  private formatDate(ts: number | undefined | null): string {
    if (!ts) return '—';
    try {
      return new Date(ts).toLocaleString('pt-BR');
    } catch {
      return String(ts);
    }
  }

  private getLoadingHTML(): string {
    return `
      <div style="padding: 20px; text-align: center; color: #6c757d;">
        <div class="loading-spinner"></div>
        <p>Carregando perfil do dispositivo...</p>
      </div>`;
  }

  /** One editable/read-only key-value row. `kind` picks the edit widget. */
  private renderRow(
    field: string,
    label: string,
    value: unknown,
    kind: 'readonly' | 'attr-text' | 'entity-label' | 'entity-profile' | 'owner' | 'ingestion',
  ): string {
    const text = this.esc(this.displayText(value));
    if (kind === 'readonly') {
      // Data/hora (epoch ms ou ISO): exibe legível + relativo; valor bruto no tooltip
      const ts = attrTimestampMs(field, value);
      const valueHtml =
        ts !== null
          ? `<span class="dpt-value" title="${text}">${this.esc(this.formatDate(ts))} <span class="dpt-rel">(${this.esc(relativeTime(ts))})</span></span>`
          : `<span class="dpt-value">${text}</span>`;
      return `
        <div class="dpt-row" data-field="${this.esc(field)}">
          <span class="dpt-label">${this.esc(label)}</span>
          ${valueHtml}
        </div>${this.rowNoticeHtml(field)}`;
    }

    const syncBtn =
      kind === 'ingestion'
        ? `<button type="button" class="dpt-icon-btn" data-action="sync-ingestion" title="Buscar ingestionId na Ingestion API">🔄</button>`
        : '';

    // RFC-0243 §5: an absent deviceProfile is shown (amber) — the device counts as Área Comum; ✏️ creates it.
    const profileUndefined =
      field === 'deviceProfile' && kind === 'attr-text' && (value === undefined || value === null || String(value).trim() === '');
    const viewHtml = profileUndefined
      ? `<span class="dpt-value dpt-undefined" data-view data-testid="dpt-profile-undefined" title="${this.esc(
          DEVICE_PROFILE_UNDEFINED_TOOLTIP
        )}">— (não definido)</span>`
      : `<span class="dpt-value" data-view>${text}</span>`;

    return `
      <div class="dpt-row dpt-row--editable" data-field="${this.esc(field)}" data-kind="${kind}">
        <span class="dpt-label">${this.esc(label)}</span>
        <span class="dpt-value-wrap">
          ${viewHtml}
          ${syncBtn}
          <button type="button" class="dpt-icon-btn" data-action="edit" title="${profileUndefined ? 'Definir' : 'Editar'}">✏️</button>
        </span>
      </div>${this.rowNoticeHtml(field)}`;
  }

  private renderTab(): string {
    const e = this.entity;
    const ownerId = e?.customerId?.id;
    const ownerDisplay =
      ownerId && ownerId !== TB_NULL_CUSTOMER_ID ? this.ownerName || ownerId : '— (sem customer)';

    const highlightedRows = [
      this.renderRow('type', 'Type (TB)', e?.type, 'entity-profile'),
      this.renderRow('label', 'Label', e?.label, 'entity-label'),
      this.renderRow('owner', 'Owner', ownerDisplay, 'owner'),
    ].join('');

    const editableAttrRows = EDITABLE_ATTRS.map(({ key, label }) =>
      key === 'ingestionId'
        ? ''
        : this.renderRow(key, label, this.attrValue(key), 'attr-text'),
    ).join('');
    const ingestionRow = this.renderRow('ingestionId', 'Ingestion ID', this.attrValue('ingestionId'), 'ingestion');

    const readonlyRows = READONLY_ATTRS.map(({ key, label }) =>
      this.renderRow(key, label, this.attrValue(key), 'readonly'),
    ).join('');

    const highlightedKeys = new Set([...EDITABLE_ATTRS.map((a) => a.key), ...READONLY_ATTRS.map((a) => a.key)]);
    const otherAttrs = this.attributes.filter((a) => !highlightedKeys.has(a.key));
    // contract / floor: sempre listados (editáveis), mesmo que o atributo ainda não exista
    EDITABLE_OTHER_ATTRS.forEach((key) => {
      if (!otherAttrs.some((a) => a.key === key)) otherAttrs.push({ key, value: undefined });
    });
    otherAttrs.sort((a, b) => a.key.localeCompare(b.key));
    const otherRows = otherAttrs.length
      ? otherAttrs
          .map((a) =>
            this.renderRow(a.key, a.key, a.value, EDITABLE_OTHER_ATTRS.includes(a.key) ? 'attr-text' : 'readonly'),
          )
          .join('')
      : `<div class="dpt-empty">Nenhum outro atributo SERVER_SCOPE.</div>`;

    return `
      <div class="dpt-tab">
        <div class="dpt-notice">🔒 Aba visível apenas para administradores MyIO — altera dados direto no ThingsBoard.</div>

        <div class="dpt-section">
          <div class="dpt-section-title">Identificação (ThingsBoard)</div>
          <div class="dpt-card">
            ${highlightedRows}
            <div class="dpt-row"><span class="dpt-label">Nome</span><span class="dpt-value">${this.esc(this.displayText(e?.name))}</span></div>
            <div class="dpt-row"><span class="dpt-label">Device Profile (TB)</span><span class="dpt-value">${this.esc(this.displayText(e?.deviceProfileName))}</span></div>
            <div class="dpt-row"><span class="dpt-label">ID</span><span class="dpt-value dpt-mono">${this.esc(this.displayText(e?.id?.id || this.config.deviceId))}</span></div>
            <div class="dpt-row"><span class="dpt-label">Criado em</span><span class="dpt-value">${this.formatDate(e?.createdTime)}</span></div>
          </div>
        </div>

        <div class="dpt-section">
          <div class="dpt-section-title">Classificação (atributos da aplicação)</div>
          <div class="dpt-card">
            ${this.renderTariffCategoryRow()}
            ${editableAttrRows}
            ${ingestionRow}
            ${readonlyRows}
          </div>
        </div>

        <div class="dpt-section">
          <div class="dpt-section-title">Todos os atributos SERVER_SCOPE (${this.attributes.length})</div>
          <div class="dpt-card dpt-card--scroll">
            ${otherRows}
          </div>
        </div>
      </div>`;
  }

  private renderAndAttach(): void {
    this.config.container.innerHTML = this.renderTab();
    this.attachListeners();
  }

  // --------------------------------------------------------------------------
  // Private — interaction
  // --------------------------------------------------------------------------

  private attachListeners(): void {
    const root = this.config.container;
    root.addEventListener('click', (ev) => this.onClick(ev));
  }

  private async onClick(ev: MouseEvent): Promise<void> {
    const target = ev.target as HTMLElement;
    const btn = target.closest('button[data-action]') as HTMLButtonElement | null;
    if (!btn) return;
    const row = btn.closest('.dpt-row') as HTMLElement | null;
    if (!row) return;
    const field = row.dataset.field || '';
    const kind = row.dataset.kind || '';
    const action = btn.dataset.action;

    if (action === 'sync-ingestion') {
      await this.handleSyncIngestion(row, btn);
      return;
    }
    if (action === 'edit') {
      await this.beginEdit(row, field, kind);
      return;
    }
    if (action === 'save') {
      await this.commitEdit(row, field, kind);
      return;
    }
    if (action === 'cancel') {
      this.renderAndAttach();
    }
  }

  private async handleSyncIngestion(row: HTMLElement, btn: HTMLButtonElement): Promise<void> {
    const field = row.dataset.field || 'ingestionId';
    btn.disabled = true;
    const original = btn.textContent;
    btn.textContent = '⏳';
    this.rowNotices.delete(field);
    this.paintRowNotice(row, field);
    try {
      const result = await this.syncIngestionId();
      if (result.ok) {
        this.renderAndAttach();
      } else {
        // RFC-0243 §5: no alert() — inline row error
        this.showRowError(field, result.message);
      }
    } catch (e) {
      this.showRowError(field, 'Erro ao sincronizar ingestionId: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      btn.disabled = false;
      btn.textContent = original;
    }
  }

  private async beginEdit(row: HTMLElement, field: string, kind: string): Promise<void> {
    const wrap = row.querySelector('.dpt-value-wrap') as HTMLElement;
    if (!wrap) return;
    // RFC-0243: a new edit clears the previous notice of this row
    if (this.rowNotices.delete(field)) this.paintRowNotice(row, field);

    if (kind === 'tariff-category') {
      // ativas (+ a atual, mesmo inativa); um device tem no máximo uma categoria
      const current = this.tariff.current;
      const options = this.tariff.categories.filter((c) => c.isActive !== false || c.key === current);
      wrap.innerHTML = this.editorHtml(
        `<select class="dpt-input" data-edit data-testid="dpt-tariff-category-select">
          <option value="" ${current ? '' : 'selected'}>— sem categoria —</option>
          ${options
            .map(
              (c) =>
                `<option value="${this.esc(c.key)}" ${c.key === current ? 'selected' : ''}>${this.esc(
                  c.label + (c.isActive === false ? ' (inativa)' : '')
                )}</option>`
            )
            .join('')}
        </select>`,
      );
    } else if (kind === 'entity-profile') {
      const options = await this.fetchDeviceProfileOptions();
      const currentId = this.entity?.deviceProfileId?.id || '';
      wrap.innerHTML = this.editorHtml(
        `<select class="dpt-input" data-edit>
          ${options
            .map((o) => `<option value="${this.esc(o.id)}" ${o.id === currentId ? 'selected' : ''}>${this.esc(o.name)}</option>`)
            .join('')}
        </select>`,
      );
    } else if (kind === 'owner') {
      const options = await this.fetchCustomerOptions();
      const currentId = this.entity?.customerId?.id || '';
      wrap.innerHTML = this.editorHtml(
        `<select class="dpt-input" data-edit>
          <option value="">— selecione —</option>
          ${options
            .map((o) => `<option value="${this.esc(o.id)}" ${o.id === currentId ? 'selected' : ''}>${this.esc(o.title)}</option>`)
            .join('')}
        </select>`,
      );
    } else if (field === 'deviceProfile' && kind === 'attr-text') {
      // RFC-0243 C (AC-14): combobox with the destination preview
      this.beginProfileCombobox(row, wrap);
    } else {
      const currentValue =
        kind === 'entity-label' ? this.entity?.label || '' : (this.attrValue(field) as string | undefined) || '';
      wrap.innerHTML = this.editorHtml(
        `<input class="dpt-input" data-edit type="text" value="${this.esc(String(currentValue))}" />`,
      );
      const input = wrap.querySelector('input[data-edit]') as HTMLInputElement;
      input?.focus();
      input?.select();
    }
  }

  private editorHtml(inputHtml: string): string {
    return `
      ${inputHtml}
      <button type="button" class="dpt-icon-btn" data-action="save" title="Salvar">✔️</button>
      <button type="button" class="dpt-icon-btn" data-action="cancel" title="Cancelar">✖️</button>
    `;
  }

  private async commitEdit(row: HTMLElement, field: string, kind: string): Promise<void> {
    const editEl = row.querySelector('[data-edit]') as HTMLInputElement | HTMLSelectElement | null;
    if (!editEl) return;
    const value = editEl.value.trim();
    const saveBtn = row.querySelector('button[data-action="save"]') as HTMLButtonElement | null;
    const cancelBtn = row.querySelector('button[data-action="cancel"]') as HTMLButtonElement | null;
    const saveBtnHtml = saveBtn?.innerHTML ?? '';
    // RFC-0243 §5: spinner on ✔️ while the TB write is in flight (✔️/✖️ disabled)
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.setAttribute('aria-busy', 'true');
      saveBtn.innerHTML = '<span class="dpt-spinner" aria-hidden="true"></span>';
    }
    if (cancelBtn) cancelBtn.disabled = true;
    this.rowNotices.delete(field);
    this.paintRowNotice(row, field);
    const restoreButtons = (): void => {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.removeAttribute('aria-busy');
        saveBtn.innerHTML = saveBtnHtml;
      }
      if (cancelBtn) cancelBtn.disabled = false;
    };

    try {
      if (kind === 'tariff-category') {
        const client = this.gcdrClient();
        if (!client) throw new Error('GCDR não configurado.');
        const updated = await client.setDeviceCategory(this.gcdrDeviceId(), value || null);
        this.tariff = { ...this.tariff, current: updated.id ? updated.tariffCategory : value || null };
        // Dashboard em modo R$ revalora com a nova categoria (MAIN escuta este evento).
        try {
          window.dispatchEvent(
            new CustomEvent('myio:tariffs-updated', {
              detail: { source: 'device-category', deviceId: this.gcdrDeviceId(), category: value || null, ts: Date.now() },
            })
          );
        } catch {
          /* sem window (testes/SSR) */
        }
      } else if (kind === 'entity-label') {
        const previousLabel = this.entity?.label ?? '';
        await this.saveEntityField({ label: value });
        this.emitChange('label', previousLabel, value);
      } else if (kind === 'entity-profile') {
        if (!value) throw new Error('Selecione um Device Profile.');
        const previousId = this.entity?.deviceProfileId?.id ?? '';
        const previousName = this.entity?.deviceProfileName ?? this.entity?.type ?? '';
        await this.saveEntityField({ deviceProfileId: { id: value, entityType: 'DEVICE_PROFILE' } });
        const nextName = this.deviceProfileOptions?.find((o) => o.id === value)?.name;
        if (nextName) this.entity = { ...this.entity, type: nextName, deviceProfileName: nextName } as TbDeviceEntity;
        // Informational only — "Type (TB)" never feeds classification (RFC-0207)
        this.emitChange('tbDeviceProfileId', previousId, value, (changes) => {
          if (nextName) addFieldChange(changes, 'tbDeviceProfileName', previousName, nextName);
        });
      } else if (kind === 'owner') {
        if (!value) throw new Error('Selecione um Owner.');
        const previousOwner = this.entity?.customerId?.id ?? '';
        // RFC-0243 B (AC-5): confirma só quando o device sai deste dashboard; Cancelar = nada gravado
        if (value !== previousOwner && !(await this.confirmOwnerLeave(value))) {
          restoreButtons();
          return;
        }
        await this.saveOwner(value);
        this.emitChange('ownerCustomerId', previousOwner, value);
        if (value !== previousOwner && this.ownerLeavesDashboard(value)) {
          this.rowNotices.set(field, { tone: 'warn', text: 'Device removido deste dashboard (owner alterado)' });
        }
      } else if (field === 'identifier') {
        // RFC-0243 A2: same siblings helper / dialog / write path as the Geral save
        const committed = await this.commitIdentifier(value);
        if (!committed) {
          // Cancelar: nothing written — the editor stays open with the typed value
          restoreButtons();
          return;
        }
      } else {
        const previousValue = this.attrValue(field);
        // RFC-0243 B (AC-13): perfil de outro domínio nunca é bloqueado, mas pede confirmação
        if (
          field === 'deviceProfile' &&
          !(await this.confirmDomainMove(String(previousValue ?? '').trim(), value))
        ) {
          restoreButtons();
          return;
        }
        await this.saveAttribute(field, value);
        this.emitChange(field, previousValue, value);
        if (field === 'deviceProfile' && String(previousValue ?? '').trim() !== value) {
          const notice = this.describeProfileMove(String(previousValue ?? '').trim(), value);
          if (notice) this.rowNotices.set(field, notice);
        }
      }
      this.renderAndAttach();
    } catch (e) {
      // RFC-0243 §5: no alert() — the error stays on the row, the editor stays open
      restoreButtons();
      this.showRowError(field, 'Erro ao salvar: ' + (e instanceof Error ? e.message : String(e)));
    }
  }

  private injectStyles(): void {
    if (document.getElementById(STYLES_ID)) return;
    const style = document.createElement('style');
    style.id = STYLES_ID;
    style.textContent = `
      .dpt-tab { padding: 4px 2px 20px; }
      .dpt-notice {
        background: #fef3c7; border: 1px solid #f59e0b; color: #92400e;
        border-radius: 8px; padding: 8px 12px; font-size: 12px; margin-bottom: 16px;
      }
      .dpt-section { margin-bottom: 20px; }
      .dpt-section-title {
        font-size: 12px; font-weight: 700; text-transform: uppercase;
        letter-spacing: 0.6px; color: #6b7280; margin-bottom: 8px;
      }
      .dpt-card {
        background: #fff; border: 1px solid #e5e7eb; border-radius: 10px;
        padding: 4px 16px;
      }
      .dpt-card--scroll { max-height: 280px; overflow-y: auto; }
      .dpt-row {
        display: flex; align-items: center; justify-content: space-between;
        gap: 12px; padding: 9px 0; border-bottom: 1px solid #f1f5f9;
      }
      .dpt-row:last-child { border-bottom: none; }
      .dpt-label { font-size: 12px; color: #6b7280; font-weight: 600; white-space: nowrap; }
      .dpt-value { font-size: 13px; color: #111827; text-align: right; word-break: break-word; }
      .dpt-value-wrap { display: flex; align-items: center; gap: 6px; }
      .dpt-rel { color: #9ca3af; font-size: 12px; }
      .dpt-muted { color: #9ca3af; font-size: 12px; }
      .dpt-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
      .dpt-empty { padding: 16px 0; text-align: center; color: #9ca3af; font-size: 13px; }
      .dpt-icon-btn {
        border: none; background: transparent; cursor: pointer; font-size: 13px;
        padding: 2px 4px; border-radius: 6px; line-height: 1;
      }
      .dpt-icon-btn:hover { background: #f3f4f6; }
      .dpt-input {
        font-size: 12px; padding: 4px 6px; border: 1px solid #d1d5db; border-radius: 6px;
        max-width: 220px;
      }
      .dpt-icon-btn:disabled { cursor: default; opacity: 0.7; }
      .dpt-undefined { color: #b45309; font-weight: 600; cursor: help; }
      .dpt-spinner {
        display: inline-block; width: 12px; height: 12px; vertical-align: middle;
        border: 2px solid #d1d5db; border-top-color: #7c3aed; border-radius: 50%;
        animation: dpt-spin 0.8s linear infinite;
      }
      @keyframes dpt-spin { to { transform: rotate(360deg); } }
      .dpt-row-notice {
        font-size: 12px; line-height: 1.4; margin: -4px 0 8px; padding: 6px 10px; border-radius: 6px;
      }
      .dpt-row-notice--info { background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; }
      .dpt-row-notice--warn { background: #fffbeb; color: #92400e; border: 1px solid #fcd34d; }
      .dpt-row-notice--error { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
      .dpt-combo { position: relative; display: inline-flex; }
      .dpt-combo-input { width: 220px; font-family: inherit; }
      .dpt-combo-input:focus { outline: 2px solid #c4b5fd; outline-offset: 1px; border-color: #7c3aed; }
      .dpt-combo-list {
        position: absolute; top: calc(100% + 4px); right: 0; z-index: 30; margin: 0; padding: 4px;
        list-style: none; width: 340px; max-height: 240px; overflow-y: auto; background: #fff;
        border: 1px solid #e5e7eb; border-radius: 10px; box-shadow: 0 10px 24px rgba(17, 24, 39, 0.14);
        font-family: inherit; text-align: left;
      }
      .dpt-combo-list[hidden] { display: none; }
      .dpt-combo-opt {
        display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; padding: 6px 8px;
        border-radius: 6px; cursor: pointer; font-size: 12px;
      }
      .dpt-combo-opt:hover, .dpt-combo-opt--active { background: #f5f3ff; }
      .dpt-combo-opt--active { box-shadow: inset 2px 0 0 #7c3aed; }
      .dpt-combo-val { font-weight: 700; color: #111827; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
      .dpt-combo-dest { color: #4b5563; }
      .dpt-combo-dest--warn { color: #b45309; }
      .dpt-combo-tags { flex-basis: 100%; color: #9ca3af; font-size: 11px; }
      .dpt-combo-preview { margin-top: 0; }
    `;
    document.head.appendChild(style);
  }
}
