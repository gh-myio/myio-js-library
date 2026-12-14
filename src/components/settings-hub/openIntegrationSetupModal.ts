/**
 * "🔗 Setup de Integração" (SuperAdmin MyIO).
 *
 * Reads / writes the customer attribute `integration_setup` (SERVER_SCOPE), schema v1.0.0:
 * sections ingestion, gcdr and gateways (tb / ingestion / gcdr). Moved out of the v-5.4.0
 * controller (S11); the ThingsBoard context is injected.
 *
 * The attribute holds credentials (client secret, API key, MQTT passwords): they are shown in
 * `type="password"` inputs, written only on "Salvar" and never logged.
 */

import { ModalHeader } from '../../utils/ModalHeader';
import {
  attrsToMap,
  errorMessage,
  escapeHtml,
  injectStyleOnce,
  mountSettingsModal,
  resolveSettingsModalRuntime,
  serverScopeValuesUrl,
  type SettingsModalContext,
  type SettingsModalHandle,
} from './settingsModalShared';

export type IntegrationGatewayKind = 'tb' | 'ingestion' | 'gcdr';
export type IntegrationGatewayItem = Record<string, unknown>;

export interface IntegrationSetupPayload {
  schema_version: string;
  updated_at: string;
  updated_by: string;
  ingestion: { ingestionId: string; client_id: string; client_secret: string };
  gcdr: { gcdrCustomerId: string; gcdrApiKey: string; gcdrTenantId: string; gcdrSyncedAt: unknown };
  gateways: Record<IntegrationGatewayKind, IntegrationGatewayItem[]>;
}

export interface OpenIntegrationSetupModalOptions extends SettingsModalContext {
  /** Called after a successful save (the same payload travels in the event detail). */
  onSaved?: (payload: IntegrationSetupPayload) => void;
  onClose?: () => void;
}

export const INTEGRATION_SETUP_ATTRIBUTE = 'integration_setup';
export const INTEGRATION_SETUP_UPDATED_EVENT = 'myio:integration-setup-updated';

const MODAL_ID = 'myio-isetup';
const STYLE_ID = 'myio-integration-setup-styles';
const HEADER_ID = 'isetup-modal';
const GATEWAY_KINDS: IntegrationGatewayKind[] = ['tb', 'ingestion', 'gcdr'];
const UUID_PLACEHOLDER = 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx';

const CSS = `
  .myio-isetup{position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .2s ease;font-family:Nunito,Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  .myio-isetup.show{opacity:1;pointer-events:auto}
  .myio-isetup__overlay{position:absolute;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(4px)}
  .myio-isetup__card{position:relative;z-index:2;background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.28);width:min(860px,97vw);max-height:92vh;display:flex;flex-direction:column;overflow:hidden;transform:translateY(12px) scale(.98);transition:transform .2s ease}
  .myio-isetup.show .myio-isetup__card{transform:translateY(0) scale(1)}
  .myio-isetup__card.is-maximized{width:100vw!important;max-width:100vw!important;height:100vh!important;max-height:100vh!important;border-radius:0}
  .myio-isetup__body{overflow-y:auto;padding:18px 20px;display:flex;flex-direction:column;gap:16px}
  .myio-isetup__loading{display:flex;align-items:center;justify-content:center;gap:10px;padding:40px 0;color:#6B7280;font-size:13px}
  .myio-isetup__spinner{width:20px;height:20px;border:2px solid #E9E0FA;border-top-color:#7B2FF7;border-radius:50%;animation:isetup-spin .7s linear infinite}
  @keyframes isetup-spin{to{transform:rotate(360deg)}}
  .myio-isetup__section{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
  .myio-isetup__section-title{background:#F3ECF9;padding:9px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase}
  .myio-isetup__fields{padding:14px;display:flex;flex-direction:column;gap:10px}
  .myio-isetup__row{display:grid;gap:8px}
  .myio-isetup__row--2{grid-template-columns:1fr 1fr}
  .myio-isetup__row--3{grid-template-columns:1fr 1fr 1fr}
  .myio-isetup__row--4{grid-template-columns:1fr 1fr 1fr 1fr}
  .myio-isetup__field{display:flex;flex-direction:column;gap:4px}
  .myio-isetup__label{font-size:11px;font-weight:600;color:#4B5563}
  .myio-isetup__label span{font-weight:400;color:#9CA3AF;margin-left:4px}
  .myio-isetup__input{border:1px solid #D1D5DB;border-radius:8px;padding:7px 10px;font-size:13px;color:#111827;outline:none;transition:border-color .15s,box-shadow .15s;font-family:inherit;width:100%;box-sizing:border-box}
  .myio-isetup__input:focus{border-color:#7B2FF7;box-shadow:0 0 0 3px rgba(123,47,247,.12)}
  .myio-isetup__input[readonly]{background:#F9FAFB;color:#6B7280;cursor:default}
  .myio-isetup__footer{display:flex;align-items:center;justify-content:flex-end;gap:10px;padding:14px 20px;border-top:1px solid #F3F4F6;flex-shrink:0}
  .myio-isetup__btn{padding:8px 20px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:none;transition:all .15s;font-family:inherit}
  .myio-isetup__btn--cancel{background:#F3F4F6;color:#374151}
  .myio-isetup__btn--cancel:hover{background:#E5E7EB}
  .myio-isetup__btn--save{background:linear-gradient(135deg,#3E1A7D,#6A2FC0);color:#fff}
  .myio-isetup__btn--save:hover{opacity:.9;transform:translateY(-1px)}
  .myio-isetup__btn--save:disabled{opacity:.5;cursor:not-allowed;transform:none}
  .myio-isetup__status{font-size:12px;margin-right:auto}
  .myio-isetup__status.ok{color:#059669}
  .myio-isetup__status.err{color:#DC2626}
  .myio-igw-tabs{display:flex;border-bottom:1px solid #E9E0FA;padding:0 2px}
  .myio-igw-tab{padding:8px 16px;font-size:11px;font-weight:700;cursor:pointer;border:none;background:none;color:#6B7280;border-bottom:2px solid transparent;margin-bottom:-1px;transition:all .15s;letter-spacing:.3px;font-family:inherit}
  .myio-igw-tab.active{color:#5B2D8E;border-bottom-color:#7B2FF7}
  .myio-igw-tab:hover:not(.active){color:#374151}
  .myio-igw-panel{display:none;flex-direction:column;gap:8px;padding:14px}
  .myio-igw-panel.active{display:flex}
  .myio-igw-item{border:1px solid #E9E0FA;border-radius:10px;overflow:hidden}
  .myio-igw-item__head{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#FAFAFA;cursor:pointer;user-select:none;gap:8px}
  .myio-igw-item__head:hover{background:#F3ECF9}
  .myio-igw-item__title{font-size:12px;font-weight:600;color:#374151;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .myio-igw-item__toggle{font-size:10px;color:#9CA3AF;flex-shrink:0}
  .myio-igw-item__del{background:none;border:none;color:#9CA3AF;cursor:pointer;font-size:18px;padding:0 2px;line-height:1;flex-shrink:0;transition:color .15s}
  .myio-igw-item__del:hover{color:#DC2626}
  .myio-igw-item__body{padding:12px;display:flex;flex-direction:column;gap:8px;background:#fff;border-top:1px solid #F3F4F6}
  .myio-igw-item__body.collapsed{display:none}
  .myio-igw-add{display:flex;align-items:center;justify-content:center;gap:6px;padding:9px;border:1.5px dashed #D1D5DB;border-radius:10px;background:none;cursor:pointer;color:#6B7280;font-size:12px;font-weight:600;width:100%;transition:all .15s;font-family:inherit}
  .myio-igw-add:hover{border-color:#7B2FF7;color:#5B2D8E;background:#F3ECF9}
  .myio-igw-pause{display:flex;align-items:center;gap:8px}
  .myio-igw-pause input[type=checkbox]{width:15px;height:15px;cursor:pointer;accent-color:#7B2FF7}
`;

const GW_DEFAULTS: Record<IntegrationGatewayKind, () => IntegrationGatewayItem> = {
  tb: () => ({ uuid: '', name: '', assetParent: '', mqtt: { clientId: '', userName: '', password: '' } }),
  ingestion: () => ({
    uuid: '',
    hardwareId: '',
    name: '',
    assetParent: '',
    legacyFetchInterval: 30000,
    energyFetchInterval: 300000,
    waterFetchInterval: 300000,
    temperatureFetchInterval: 60000,
    pauseGateway: false,
    lastEnergyFetch: null,
    lastWaterFetch: null,
    lastTemperatureFetch: null,
  }),
  gcdr: () => ({ uuid: '', name: '', assetParent: '', bundleVersion: '' }),
};

function fmtDate(value: unknown): string {
  if (!value) return '';
  try {
    return new Date(value as string | number).toLocaleString('pt-BR');
  } catch {
    return String(value);
  }
}

function setNestedField(obj: IntegrationGatewayItem, path: string, value: unknown): void {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
    cur = cur[parts[i]] as IntegrationGatewayItem;
  }
  cur[parts[parts.length - 1]] = value;
}

interface FieldDef {
  label: string;
  field?: string;
  hint?: string;
  type?: 'text' | 'password' | 'number';
  placeholder?: string;
  maxlength?: number;
  value: unknown;
  readonly?: boolean;
}

function fieldHtml(idx: number, f: FieldDef): string {
  const bind = f.field ? ` data-gw-idx="${idx}" data-gw-field="${escapeHtml(f.field)}"` : '';
  const extra =
    (f.maxlength ? ` maxlength="${f.maxlength}"` : '') +
    (f.type === 'number' ? ' min="0" step="1000"' : '') +
    (f.readonly ? ' readonly' : '');
  return `
    <div class="myio-isetup__field">
      <label class="myio-isetup__label">${escapeHtml(f.label)}${f.hint ? ` <span>${escapeHtml(f.hint)}</span>` : ''}</label>
      <input class="myio-isetup__input"${bind} type="${f.type || 'text'}"${extra} placeholder="${escapeHtml(f.placeholder ?? '')}" value="${escapeHtml(f.value)}" />
    </div>`;
}

function rowHtml(cols: number, idx: number, fields: FieldDef[]): string {
  const body = fields.map((f) => fieldHtml(idx, f)).join('');
  return cols > 1 ? `<div class="myio-isetup__row myio-isetup__row--${cols}">${body}</div>` : body;
}

function gatewayBodyHtml(kind: IntegrationGatewayKind, item: IntegrationGatewayItem, idx: number): string {
  const uuid: FieldDef = { label: 'UUID', field: 'uuid', maxlength: 36, placeholder: UUID_PLACEHOLDER, value: item.uuid };
  const name: FieldDef = { label: 'Name', field: 'name', placeholder: 'Gateway name', value: item.name };
  const parent: FieldDef = { label: 'Asset Parent', field: 'assetParent', placeholder: 'UUID or name', value: item.assetParent };

  if (kind === 'tb') {
    const mqtt = (item.mqtt && typeof item.mqtt === 'object' ? item.mqtt : {}) as Record<string, unknown>;
    return (
      rowHtml(2, idx, [uuid, name]) +
      rowHtml(1, idx, [parent]) +
      rowHtml(3, idx, [
        { label: 'MQTT Client ID', field: 'mqtt.clientId', placeholder: 'client_id', value: mqtt.clientId },
        { label: 'MQTT User', field: 'mqtt.userName', placeholder: 'username', value: mqtt.userName },
        { label: 'MQTT Password', field: 'mqtt.password', type: 'password', placeholder: '••••••••', value: mqtt.password },
      ])
    );
  }

  if (kind === 'ingestion') {
    const interval = (label: string, field: string, fallback: number): FieldDef => ({
      label,
      hint: 'ms',
      field,
      type: 'number',
      placeholder: String(fallback),
      value: item[field] ?? fallback,
    });
    const last = (label: string, field: string): FieldDef => ({
      label,
      hint: 'readonly',
      readonly: true,
      placeholder: '—',
      value: fmtDate(item[field]),
    });
    return (
      rowHtml(2, idx, [uuid, { label: 'Hardware ID', field: 'hardwareId', placeholder: 'hardware_id', value: item.hardwareId }]) +
      rowHtml(2, idx, [name, parent]) +
      rowHtml(4, idx, [
        interval('Legacy', 'legacyFetchInterval', 30000),
        interval('Energy', 'energyFetchInterval', 300000),
        interval('Water', 'waterFetchInterval', 300000),
        interval('Temp', 'temperatureFetchInterval', 60000),
      ]) +
      rowHtml(3, idx, [
        last('Last Energy Fetch', 'lastEnergyFetch'),
        last('Last Water Fetch', 'lastWaterFetch'),
        last('Last Temp Fetch', 'lastTemperatureFetch'),
      ]) +
      `
      <div class="myio-igw-pause">
        <input type="checkbox" data-gw-idx="${idx}" data-gw-field="pauseGateway" id="isetup-pause-ing-${idx}" ${item.pauseGateway ? 'checked' : ''} />
        <label class="myio-isetup__label" for="isetup-pause-ing-${idx}" style="cursor:pointer;margin:0">Pause Gateway</label>
      </div>`
    );
  }

  return (
    rowHtml(2, idx, [uuid, name]) +
    rowHtml(2, idx, [
      parent,
      { label: 'Bundle Version', field: 'bundleVersion', placeholder: '1.0.0', value: item.bundleVersion },
    ])
  );
}

function gatewayItemHtml(kind: IntegrationGatewayKind, item: IntegrationGatewayItem, idx: number): string {
  const title = escapeHtml(item.name) || 'Gateway ' + (idx + 1);
  return `
    <div class="myio-igw-item" data-gw-idx="${idx}">
      <div class="myio-igw-item__head">
        <span class="myio-igw-item__title">${title}</span>
        <span class="myio-igw-item__toggle">▼</span>
        <button class="myio-igw-item__del" data-gw-del="${idx}" title="Remover">×</button>
      </div>
      <div class="myio-igw-item__body">${gatewayBodyHtml(kind, item, idx)}</div>
    </div>`;
}

const FORM_HTML = `
  <div class="myio-isetup__section">
    <div class="myio-isetup__section-title">1 · Ingestion</div>
    <div class="myio-isetup__fields">
      <div class="myio-isetup__row myio-isetup__row--3">
        <div class="myio-isetup__field">
          <label class="myio-isetup__label">1.1 Ingestion ID <span>UUID</span></label>
          <input class="myio-isetup__input" id="isetup-ingestionId" type="text" maxlength="36" placeholder="${UUID_PLACEHOLDER}" />
        </div>
        <div class="myio-isetup__field">
          <label class="myio-isetup__label">1.2 Client ID</label>
          <input class="myio-isetup__input" id="isetup-clientId" type="text" placeholder="client_id" />
        </div>
        <div class="myio-isetup__field">
          <label class="myio-isetup__label">1.3 Client Secret <span>máx 256</span></label>
          <input class="myio-isetup__input" id="isetup-clientSecret" type="password" maxlength="256" placeholder="••••••••" autocomplete="off" />
        </div>
      </div>
    </div>
  </div>

  <div class="myio-isetup__section">
    <div class="myio-isetup__section-title">2 · GCDR — Base Única</div>
    <div class="myio-isetup__fields">
      <div class="myio-isetup__row myio-isetup__row--2">
        <div class="myio-isetup__field">
          <label class="myio-isetup__label">2.1 GCDR Customer ID <span>UUID</span></label>
          <input class="myio-isetup__input" id="isetup-gcdrCustomerId" type="text" maxlength="36" placeholder="${UUID_PLACEHOLDER}" />
        </div>
        <div class="myio-isetup__field">
          <label class="myio-isetup__label">2.2 GCDR API Key <span>máx 256</span></label>
          <input class="myio-isetup__input" id="isetup-gcdrApiKey" type="password" maxlength="256" placeholder="••••••••" autocomplete="off" />
        </div>
      </div>
      <div class="myio-isetup__row myio-isetup__row--2">
        <div class="myio-isetup__field">
          <label class="myio-isetup__label">2.3 GCDR Tenant ID <span>UUID</span></label>
          <input class="myio-isetup__input" id="isetup-gcdrTenantId" type="text" maxlength="36" placeholder="${UUID_PLACEHOLDER}" />
        </div>
        <div class="myio-isetup__field">
          <label class="myio-isetup__label">2.4 GCDR Synced At <span>readonly</span></label>
          <input class="myio-isetup__input" id="isetup-gcdrSyncedAt" type="text" readonly placeholder="—" />
        </div>
      </div>
    </div>
  </div>

  <div class="myio-isetup__section">
    <div class="myio-isetup__section-title">3 · Gateways / Centrais</div>
    <div class="myio-igw-tabs">
      <button class="myio-igw-tab active" data-gw-tab="tb">ThingsBoard</button>
      <button class="myio-igw-tab" data-gw-tab="ingestion">Ingestion</button>
      <button class="myio-igw-tab" data-gw-tab="gcdr">GCDR</button>
    </div>
    <div id="isetup-gw-tb" class="myio-igw-panel active"></div>
    <div id="isetup-gw-ingestion" class="myio-igw-panel"></div>
    <div id="isetup-gw-gcdr" class="myio-igw-panel"></div>
  </div>
`;

export function openIntegrationSetupModal(
  options: OpenIntegrationSetupModalOptions
): SettingsModalHandle | null {
  const rt = resolveSettingsModalRuntime(options);
  if (!rt) return null;
  const { doc, customerId, tbBase, fetchImpl, authHeaders, jsonHeaders, eventTarget, logger } = rt;

  injectStyleOnce(doc, STYLE_ID, CSS);

  const headerHtml = ModalHeader.generateInlineHTML({
    icon: '🔗',
    title: 'Setup de Integração',
    modalId: HEADER_ID,
    showThemeToggle: false,
    showMaximize: true,
    showClose: true,
    draggable: false,
  });

  const { modal, close, q } = mountSettingsModal(doc, {
    id: MODAL_ID,
    className: 'myio-isetup',
    theme: options.theme,
    onClose: options.onClose,
    html: `
    <div class="myio-isetup__overlay"></div>
    <div class="myio-isetup__card">
      ${headerHtml}
      <div class="myio-isetup__body">
        <div class="myio-isetup__loading" id="isetup-loading">
          <div class="myio-isetup__spinner"></div>
          Carregando configurações…
        </div>
        <div id="isetup-form" style="display:none">${FORM_HTML}</div>
      </div>
      <div class="myio-isetup__footer">
        <span class="myio-isetup__status" id="isetup-status"></span>
        <button class="myio-isetup__btn myio-isetup__btn--cancel" id="isetup-cancel">Cancelar</button>
        <button class="myio-isetup__btn myio-isetup__btn--save" id="isetup-save" disabled>Salvar</button>
      </div>
    </div>
  `,
  });

  const input = (id: string): HTMLInputElement => q<HTMLInputElement>(`#isetup-${id}`) as HTMLInputElement;
  const statusEl = q('#isetup-status') as HTMLElement;
  const saveBtn = q<HTMLButtonElement>('#isetup-save') as HTMLButtonElement;
  const setStatus = (text: string, kind: '' | 'ok' | 'err' = ''): void => {
    statusEl.textContent = text;
    statusEl.className = `myio-isetup__status${kind ? ' ' + kind : ''}`;
  };

  q('.myio-isetup__overlay')?.addEventListener('click', close);
  q(`#${HEADER_ID}-close`)?.addEventListener('click', close);
  q(`#${HEADER_ID}-maximize`)?.addEventListener('click', () => {
    q('.myio-isetup__card')?.classList.toggle('is-maximized');
  });
  q('#isetup-cancel')?.addEventListener('click', close);

  // ── Gateway tabs ──────────────────────────────────────────────────────────
  const tabs = modal.querySelectorAll<HTMLElement>('.myio-igw-tab');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.remove('active'));
      modal.querySelectorAll('.myio-igw-panel').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      q(`#isetup-gw-${tab.dataset.gwTab}`)?.classList.add('active');
    });
  });

  // ── Gateway state ─────────────────────────────────────────────────────────
  const gwData: Record<IntegrationGatewayKind, IntegrationGatewayItem[]> = { tb: [], ingestion: [], gcdr: [] };

  function renderGwList(kind: IntegrationGatewayKind): void {
    const panel = q(`#isetup-gw-${kind}`);
    if (!panel) return;
    const items = gwData[kind];
    panel.innerHTML =
      items.map((item, idx) => gatewayItemHtml(kind, item, idx)).join('') +
      `<button class="myio-igw-add" data-gw-add="${kind}">＋ Adicionar gateway</button>`;

    // Collapse toggle
    panel.querySelectorAll<HTMLElement>('.myio-igw-item__head').forEach((head) => {
      head.addEventListener('click', (ev) => {
        if ((ev.target as HTMLElement | null)?.closest?.('[data-gw-del]')) return;
        const body = head.nextElementSibling;
        const tog = head.querySelector('.myio-igw-item__toggle');
        const collapsed = !!body?.classList.toggle('collapsed');
        if (tog) tog.textContent = collapsed ? '▶' : '▼';
      });
    });

    // Field input → state
    panel.querySelectorAll<HTMLInputElement>('[data-gw-field]').forEach((field) => {
      const sync = (): void => {
        const idx = parseInt(field.dataset.gwIdx || '', 10);
        const path = field.dataset.gwField || '';
        const target = gwData[kind][idx];
        if (!target || !path) return;
        const val =
          field.type === 'checkbox' ? field.checked : field.type === 'number' ? Number(field.value) : field.value;
        setNestedField(target, path, val);
        if (path === 'name') {
          const titleEl = panel.querySelector(`.myio-igw-item[data-gw-idx="${idx}"] .myio-igw-item__title`);
          if (titleEl) titleEl.textContent = field.value || 'Gateway ' + (idx + 1);
        }
      };
      field.addEventListener('input', sync);
      if (field.type === 'checkbox') field.addEventListener('change', sync);
    });

    // Delete
    panel.querySelectorAll<HTMLElement>('[data-gw-del]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        gwData[kind].splice(parseInt(btn.dataset.gwDel || '', 10), 1);
        renderGwList(kind);
      });
    });

    // Add
    panel.querySelector('[data-gw-add]')?.addEventListener('click', () => {
      gwData[kind].push(GW_DEFAULTS[kind]());
      renderGwList(kind);
      const all = panel.querySelectorAll<HTMLElement>('.myio-igw-item');
      all[all.length - 1]?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    });
  }

  // ── Load current attribute ────────────────────────────────────────────────
  let gcdrSyncedAt: unknown = null;

  async function load(): Promise<void> {
    try {
      const res = await fetchImpl(serverScopeValuesUrl(tbBase, customerId, [INTEGRATION_SETUP_ATTRIBUTE]), {
        headers: authHeaders,
      });
      const attrs: unknown = res.ok ? await res.json().catch(() => []) : [];
      const raw = attrsToMap(attrs)[INTEGRATION_SETUP_ATTRIBUTE];
      const parsed = (raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {}) as Record<string, any>;

      const ing = { ingestionId: '', client_id: '', client_secret: '', ...(parsed.ingestion || {}) };
      const gcdr = { gcdrCustomerId: '', gcdrApiKey: '', gcdrTenantId: '', gcdrSyncedAt: null, ...(parsed.gcdr || {}) };
      const gw = (parsed.gateways || {}) as Record<string, unknown>;
      gcdrSyncedAt = gcdr.gcdrSyncedAt;

      input('ingestionId').value = String(ing.ingestionId ?? '');
      input('clientId').value = String(ing.client_id ?? '');
      input('clientSecret').value = String(ing.client_secret ?? '');
      input('gcdrCustomerId').value = String(gcdr.gcdrCustomerId ?? '');
      input('gcdrApiKey').value = String(gcdr.gcdrApiKey ?? '');
      input('gcdrTenantId').value = String(gcdr.gcdrTenantId ?? '');
      input('gcdrSyncedAt').value = fmtDate(gcdr.gcdrSyncedAt);

      GATEWAY_KINDS.forEach((kind) => {
        const list = Array.isArray(gw[kind]) ? (gw[kind] as IntegrationGatewayItem[]) : [];
        gwData[kind] = list.map((i) => {
          const base = GW_DEFAULTS[kind]();
          const merged: IntegrationGatewayItem = { ...base, ...(i || {}) };
          if (kind === 'tb') {
            merged.mqtt = { ...(base.mqtt as object), ...((i?.mqtt as object | undefined) || {}) };
          }
          return merged;
        });
      });

      // Counts only — the attribute carries credentials.
      logger.log('integration_setup loaded', {
        gateways: { tb: gwData.tb.length, ingestion: gwData.ingestion.length, gcdr: gwData.gcdr.length },
      });
    } catch (err) {
      logger.warn('Error loading integration_setup:', errorMessage(err));
      setStatus('Aviso: não foi possível carregar dados existentes.', 'err');
    } finally {
      // Lists are rendered even after a failure so the user can still add items.
      GATEWAY_KINDS.forEach(renderGwList);
      const loading = q('#isetup-loading');
      const form = q('#isetup-form');
      if (loading) loading.style.display = 'none';
      if (form) {
        form.style.display = 'flex';
        form.style.flexDirection = 'column';
        form.style.gap = '16px';
      }
      saveBtn.disabled = false;
    }
  }

  // ── Save (explicit user action only) ──────────────────────────────────────
  saveBtn.addEventListener('click', async () => {
    const payload: IntegrationSetupPayload = {
      schema_version: '1.0.0',
      updated_at: new Date().toISOString(),
      updated_by: options.currentUser?.email || 'unknown',
      ingestion: {
        ingestionId: input('ingestionId').value.trim(),
        client_id: input('clientId').value.trim(),
        client_secret: input('clientSecret').value,
      },
      gcdr: {
        gcdrCustomerId: input('gcdrCustomerId').value.trim(),
        gcdrApiKey: input('gcdrApiKey').value,
        gcdrTenantId: input('gcdrTenantId').value.trim(),
        gcdrSyncedAt,
      },
      gateways: {
        tb: JSON.parse(JSON.stringify(gwData.tb)),
        ingestion: JSON.parse(JSON.stringify(gwData.ingestion)),
        gcdr: JSON.parse(JSON.stringify(gwData.gcdr)),
      },
    };

    saveBtn.disabled = true;
    setStatus('Salvando…');

    try {
      const res = await fetchImpl(`${tbBase}/api/plugins/telemetry/CUSTOMER/${customerId}/SERVER_SCOPE`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ [INTEGRATION_SETUP_ATTRIBUTE]: payload }),
      });

      if (res.ok) {
        setStatus('✓ Salvo com sucesso', 'ok');
        eventTarget.dispatchEvent(new CustomEvent(INTEGRATION_SETUP_UPDATED_EVENT, { detail: payload }));
        options.onSaved?.(payload);
        setTimeout(close, 1200);
      } else {
        const body = await res.text().catch(() => '');
        setStatus(`Erro ${res.status}${body ? ': ' + body.slice(0, 80) : ''}`, 'err');
      }
    } catch (err) {
      setStatus('Erro de rede: ' + errorMessage(err), 'err');
    } finally {
      saveBtn.disabled = false;
    }
  });

  const ready = load();
  logger.log('Integration setup modal opened for customer:', customerId);

  return { element: modal, ready, close };
}
