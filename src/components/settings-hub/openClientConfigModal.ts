/**
 * "🏢 Configurações Cliente" (SuperAdmin MyIO).
 *
 * Reads the feature flags `canShowDemandButtons`, `tickets_enabled`, `tickets_only_to_myio`
 * (customer SERVER_SCOPE) and, on "Salvar", writes them — plus `master_admin_password` when a
 * new one was typed. Moved out of the v-5.4.0 controller (S11); the ThingsBoard context is
 * injected.
 *
 * The master password is write-only here: its current value is never read, shown or logged.
 */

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

export interface ClientConfigPayload {
  canShowDemandButtons: boolean;
  tickets_enabled: boolean;
  tickets_only_to_myio: boolean;
  master_admin_password?: string;
}

/** What `onSaved` receives: the saved flags, never the password. */
export interface ClientConfigSavedInfo {
  canShowDemandButtons: boolean;
  tickets_enabled: boolean;
  tickets_only_to_myio: boolean;
  masterPasswordChanged: boolean;
}

export interface OpenClientConfigModalOptions extends SettingsModalContext {
  onSaved?: (saved: ClientConfigSavedInfo) => void;
  onClose?: () => void;
}

/** Attributes read when the modal opens (the password is not among them). */
export const CLIENT_CONFIG_READ_KEYS = ['canShowDemandButtons', 'tickets_enabled', 'tickets_only_to_myio'];

const MODAL_ID = 'myio-client-config-modal';
const STYLE_ID = 'myio-client-config-styles';

const CSS = `
  .mcc-overlay{position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .2s ease;font-family:Nunito,Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  .mcc-overlay.show{opacity:1;pointer-events:auto}
  .mcc-bg{position:absolute;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(4px)}
  .mcc-card{position:relative;z-index:2;background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.28);width:min(520px,95vw);display:flex;flex-direction:column;overflow:hidden;transform:translateY(12px) scale(.98);transition:transform .2s ease}
  .mcc-overlay.show .mcc-card{transform:translateY(0) scale(1)}
  .mcc-header{display:flex;align-items:center;justify-content:space-between;padding:10px 16px;background:var(--myio-brand-700,#3e1a7d);color:#fff;min-height:36px}
  .mcc-header h3{margin:0;font-size:14px;font-weight:600;display:flex;align-items:center;gap:8px}
  .mcc-close{background:transparent;border:none;color:#fff;font-size:24px;line-height:1;cursor:pointer;padding:4px;border-radius:4px;transition:background .15s}
  .mcc-close:hover{background:rgba(255,255,255,.15)}
  .mcc-body{padding:20px;display:flex;flex-direction:column;gap:18px}
  .mcc-loading{display:flex;align-items:center;justify-content:center;gap:10px;padding:32px 0;color:#6B7280;font-size:13px}
  .mcc-spinner{width:18px;height:18px;border:2px solid #E9E0FA;border-top-color:#7B2FF7;border-radius:50%;animation:mcc-spin .7s linear infinite;flex-shrink:0}
  @keyframes mcc-spin{to{transform:rotate(360deg)}}
  .mcc-section{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
  .mcc-section-title{background:#F3ECF9;padding:8px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase}
  .mcc-field{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;gap:12px}
  .mcc-field + .mcc-field{border-top:1px solid #F3F4F6}
  .mcc-field-label{display:flex;flex-direction:column;gap:3px;min-width:0}
  .mcc-field-name{font-size:13px;font-weight:600;color:#1F2937}
  .mcc-field-desc{font-size:11px;color:#6B7280;line-height:1.3}
  .mcc-toggle{position:relative;width:42px;height:24px;flex-shrink:0}
  .mcc-toggle input{opacity:0;width:0;height:0;position:absolute}
  .mcc-toggle-track{position:absolute;inset:0;background:#D1D5DB;border-radius:24px;cursor:pointer;transition:background .2s}
  .mcc-toggle input:checked + .mcc-toggle-track{background:#7B2FF7}
  .mcc-toggle-thumb{position:absolute;top:3px;left:3px;width:18px;height:18px;background:#fff;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.2);transition:transform .2s;pointer-events:none}
  .mcc-toggle input:checked ~ .mcc-toggle-thumb{transform:translateX(18px)}
  .mcc-password-wrap{display:flex;gap:8px;align-items:center}
  .mcc-input{flex:1;padding:8px 10px;border:1px solid #D1D5DB;border-radius:8px;font-size:13px;color:#1F2937;outline:none;transition:border-color .15s;font-family:inherit}
  .mcc-input:focus{border-color:#7B2FF7;box-shadow:0 0 0 3px rgba(123,47,247,.1)}
  .mcc-footer{display:flex;justify-content:flex-end;gap:10px;padding:14px 20px;border-top:1px solid #F3F4F6}
  .mcc-btn{padding:8px 20px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;transition:all .15s;border:none;font-family:inherit}
  .mcc-btn-cancel{background:#F3F4F6;color:#374151}
  .mcc-btn-cancel:hover{background:#E5E7EB}
  .mcc-btn-save{background:#7B2FF7;color:#fff}
  .mcc-btn-save:hover:not(:disabled){background:#6a25e0}
  .mcc-btn-save:disabled{opacity:.5;cursor:not-allowed}
  .mcc-error{font-size:12px;color:#DC2626;padding:0 20px 12px;text-align:right}
`;

const UNSET = (text: string): string => ` <span style="color:#F59E0B">(${text})</span>`;

function isUnset(value: unknown): boolean {
  return value === undefined || value === null;
}

function toggleFieldHtml(p: {
  id: string;
  attr: string;
  name: string;
  desc: string;
  note: string;
  checked: boolean;
  disabled?: boolean;
  rowId?: string;
  nested?: boolean;
}): string {
  const rowAttrs =
    (p.rowId ? ` id="${p.rowId}"` : '') + (p.disabled ? ' style="opacity:.4;pointer-events:none;"' : '');
  const labelStyle = p.nested ? ' style="padding-left:12px;border-left:3px solid #E9E0FA;"' : '';
  return `
    <div class="mcc-field"${rowAttrs}>
      <div class="mcc-field-label"${labelStyle}>
        <span class="mcc-field-name">${p.name}</span>
        <span class="mcc-field-desc">
          ${p.desc}<br>
          <em>Atributo:</em> <code>${p.attr}</code>${p.note}
        </span>
      </div>
      <label class="mcc-toggle" title="${p.attr}">
        <input type="checkbox" id="${p.id}" ${p.checked ? 'checked' : ''} ${p.disabled ? 'disabled' : ''}>
        <span class="mcc-toggle-track"></span>
        <span class="mcc-toggle-thumb"></span>
      </label>
    </div>`;
}

export function openClientConfigModal(options: OpenClientConfigModalOptions): SettingsModalHandle | null {
  const rt = resolveSettingsModalRuntime(options);
  if (!rt) return null;
  const { doc, customerId, tbBase, fetchImpl, authHeaders, jsonHeaders, logger } = rt;
  const customerName = options.customerName || '';

  injectStyleOnce(doc, STYLE_ID, CSS);

  const { modal, close, q } = mountSettingsModal(doc, {
    id: MODAL_ID,
    className: 'mcc-overlay',
    theme: options.theme,
    onClose: options.onClose,
    html: `
    <div class="mcc-bg"></div>
    <div class="mcc-card">
      <div class="mcc-header">
        <h3>🏢 Configurações Cliente${customerName ? ` — ${escapeHtml(customerName)}` : ''}</h3>
        <button class="mcc-close" aria-label="Fechar">&times;</button>
      </div>
      <div class="mcc-body">
        <div class="mcc-loading">
          <span class="mcc-spinner"></span>
          Carregando configurações…
        </div>
      </div>
      <div class="mcc-footer" style="display:none">
        <button class="mcc-btn mcc-btn-cancel">Cancelar</button>
        <button class="mcc-btn mcc-btn-save" disabled>Salvar</button>
      </div>
    </div>
  `,
  });

  const body = q('.mcc-body') as HTMLElement;
  const footer = q('.mcc-footer') as HTMLElement;
  const saveBtn = q<HTMLButtonElement>('.mcc-btn-save') as HTMLButtonElement;

  q('.mcc-bg')?.addEventListener('click', close);
  q('.mcc-close')?.addEventListener('click', close);
  q('.mcc-btn-cancel')?.addEventListener('click', close);

  function renderForm(attrMap: Record<string, unknown>): void {
    const rawDemand = attrMap.canShowDemandButtons;
    const rawTickets = attrMap.tickets_enabled;
    const ticketsOn = rawTickets === true || rawTickets === 'true' || rawTickets === 1 || rawTickets === '1';
    const rawOnlyMyio = attrMap.tickets_only_to_myio;
    // Default TRUE — only false when explicitly set to false / 0 / 'false' / '0'.
    const onlyMyio = !(rawOnlyMyio === false || rawOnlyMyio === 'false' || rawOnlyMyio === 0 || rawOnlyMyio === '0');

    body.innerHTML = `
      <div class="mcc-section">
        <div class="mcc-section-title">Funcionalidades</div>
        ${toggleFieldHtml({
          id: 'mcc-demand-toggle',
          attr: 'canShowDemandButtons',
          name: 'Pico de Demanda / Telemetrias Instantâneas',
          desc: 'Exibe os botões de análise avançada no modal de energia.',
          note: isUnset(rawDemand) ? UNSET('não definido — fallback: deviceProfile') : '',
          checked: rawDemand === true,
        })}
        ${toggleFieldHtml({
          id: 'mcc-tickets-toggle',
          attr: 'tickets_enabled',
          name: 'Módulo de Chamados (FreshDesk)',
          desc: 'Habilita a aba Chamados, o botão no HEADER e o badge nos devices.',
          note: isUnset(rawTickets) ? UNSET('não definido — padrão: desabilitado') : '',
          checked: ticketsOn,
        })}
        ${toggleFieldHtml({
          id: 'mcc-only-myio-toggle',
          rowId: 'mcc-only-myio-row',
          nested: true,
          attr: 'tickets_only_to_myio',
          name: 'Restringir apenas para @myio.com.br',
          desc: 'Se ativado, a feature de chamados fica visível apenas para usuários com e-mail <code>@myio.com.br</code>.',
          note: isUnset(rawOnlyMyio) ? UNSET('não definido — padrão: apenas @myio.com.br') : '',
          checked: onlyMyio,
          disabled: !ticketsOn,
        })}
      </div>
      <div class="mcc-section">
        <div class="mcc-section-title">Segurança</div>
        <div class="mcc-field">
          <div class="mcc-field-label">
            <span class="mcc-field-name">Senha Master Admin</span>
            <span class="mcc-field-desc">
              Senha exigida para ações administrativas sensíveis.<br>
              <em>Atributo:</em> <code>master_admin_password</code>
            </span>
          </div>
          <div class="mcc-password-wrap">
            <input type="password" id="mcc-password-input" class="mcc-input" placeholder="Nova senha…" autocomplete="new-password" style="width:180px">
          </div>
        </div>
      </div>
      <div class="mcc-error" id="mcc-error-msg" style="display:none"></div>
    `;
    footer.style.display = '';

    const demandToggle = q<HTMLInputElement>('#mcc-demand-toggle') as HTMLInputElement;
    const ticketsToggle = q<HTMLInputElement>('#mcc-tickets-toggle') as HTMLInputElement;
    const onlyMyioToggle = q<HTMLInputElement>('#mcc-only-myio-toggle') as HTMLInputElement;
    const onlyMyioRow = q('#mcc-only-myio-row') as HTMLElement;
    const passwordInput = q<HTMLInputElement>('#mcc-password-input') as HTMLInputElement;
    const errEl = q('#mcc-error-msg') as HTMLElement;

    // "Salvar" stays disabled until something changes.
    const enableSave = (): void => {
      saveBtn.disabled = false;
    };
    demandToggle.addEventListener('change', enableSave);
    ticketsToggle.addEventListener('change', () => {
      enableSave();
      const on = ticketsToggle.checked;
      onlyMyioRow.style.opacity = on ? '' : '.4';
      onlyMyioRow.style.pointerEvents = on ? '' : 'none';
      onlyMyioToggle.disabled = !on;
    });
    onlyMyioToggle.addEventListener('change', enableSave);
    passwordInput.addEventListener('input', enableSave);

    // ── Save (explicit user action only) ────────────────────────────────────
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Salvando…';
      errEl.style.display = 'none';

      const ticketsValue = ticketsToggle.checked;
      const passwordValue = passwordInput.value.trim();
      const payload: ClientConfigPayload = {
        canShowDemandButtons: demandToggle.checked,
        tickets_enabled: ticketsValue,
        tickets_only_to_myio: ticketsValue ? onlyMyioToggle.checked : false,
      };
      if (passwordValue) payload.master_admin_password = passwordValue;

      try {
        const res = await fetchImpl(
          `${tbBase}/api/plugins/telemetry/CUSTOMER/${customerId}/attributes/SERVER_SCOPE`,
          { method: 'POST', headers: jsonHeaders, body: JSON.stringify(payload) }
        );
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw new Error(`HTTP ${res.status}${errText ? ': ' + errText.slice(0, 120) : ''}`);
        }
        const saved: ClientConfigSavedInfo = {
          canShowDemandButtons: payload.canShowDemandButtons,
          tickets_enabled: payload.tickets_enabled,
          tickets_only_to_myio: payload.tickets_only_to_myio,
          masterPasswordChanged: !!passwordValue,
        };
        // Flags only — the password never reaches the logger.
        logger.log('Configurações Cliente salvas:', saved);
        options.onSaved?.(saved);
        saveBtn.textContent = '✓ Salvo';
        saveBtn.style.background = '#16A34A';
        setTimeout(() => {
          saveBtn.textContent = 'Salvar';
          saveBtn.style.background = '';
          saveBtn.disabled = true;
        }, 2000);
      } catch (err) {
        logger.error('Erro ao salvar Configurações Cliente:', err);
        errEl.textContent = 'Erro ao salvar: ' + errorMessage(err);
        errEl.style.display = 'block';
        saveBtn.disabled = false;
        saveBtn.textContent = 'Salvar';
      }
    });
  }

  async function load(): Promise<void> {
    try {
      const res = await fetchImpl(serverScopeValuesUrl(tbBase, customerId, CLIENT_CONFIG_READ_KEYS), {
        headers: authHeaders,
      });
      const attrs: unknown = res.ok ? await res.json().catch(() => []) : [];
      renderForm(attrsToMap(attrs));
    } catch (err) {
      logger.error('Erro ao carregar Configurações Cliente:', err);
      body.innerHTML = `<div style="padding:24px;text-align:center;color:#DC2626;font-size:13px">Erro ao carregar configurações: ${escapeHtml(errorMessage(err))}</div>`;
      footer.style.display = '';
    }
  }

  const ready = load();
  logger.log('Configurações Cliente modal aberta para customer:', customerId);

  return { element: modal, ready, close };
}
