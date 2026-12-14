/**
 * RFC-0194 — "🏠 Dashboard Padrão" (SuperAdmin MyIO).
 *
 * Reads the current `customerDefaultDashboard` (handed in by the caller), searches the
 * customer's dashboards in ThingsBoard and, on "Salvar", writes the attribute (SERVER_SCOPE)
 * with an auditable changelog. Moved out of the v-5.4.0 controller (S11); the ThingsBoard
 * context is injected.
 */

import { ModalHeader } from '../../utils/ModalHeader';
import {
  errorMessage,
  escapeHtml,
  injectStyleOnce,
  mountSettingsModal,
  resolveSettingsModalRuntime,
  type SettingsModalContext,
  type SettingsModalHandle,
} from './settingsModalShared';

export interface DefaultDashboardChangelogEntry {
  changedAt: string;
  version?: string;
  previous?: { dashboardId: string; dashboardName: string } | null;
  next?: { dashboardId: string; dashboardName: string } | null;
  changedBy?: { userId?: string; name?: string; email?: string };
}

export interface DefaultDashboardConfig {
  dashboardName: string;
  dashboardId: string;
  updatedAt?: string;
  changelog?: DefaultDashboardChangelogEntry[];
}

export interface OpenDefaultDashboardModalOptions extends SettingsModalContext {
  /** Current value of `customerDefaultDashboard` (null = not configured). */
  currentConfig?: DefaultDashboardConfig | null;
  /** Called after a successful save with the stored value. */
  onSaved?: (config: DefaultDashboardConfig) => void;
  onClose?: () => void;
}

export const DEFAULT_DASHBOARD_ATTRIBUTE = 'customerDefaultDashboard';

const MODAL_ID = 'myio-default-dashboard';
const STYLE_ID = 'myio-default-dashboard-styles';
const HEADER_ID = 'mdd-modal';

const CSS = `
  .mdd-overlay{position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .2s ease;font-family:Nunito,Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  .mdd-overlay.show{opacity:1;pointer-events:auto}
  .mdd-bg{position:absolute;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(4px)}
  .mdd-card{position:relative;z-index:2;background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.28);width:min(1080px,95vw);max-height:90vh;display:flex;flex-direction:column;overflow:hidden;transform:translateY(12px) scale(.98);transition:transform .2s ease}
  .mdd-overlay.show .mdd-card{transform:translateY(0) scale(1)}
  .mdd-card.is-maximized{width:100vw!important;max-width:100vw!important;height:100vh!important;max-height:100vh!important;border-radius:0}
  .mdd-body{overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:14px;flex:1;min-height:0}
  .mdd-section{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
  .mdd-section-title{background:#F3ECF9;padding:8px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase}
  .mdd-no-config{margin:12px 14px;font-size:13px;color:#6B7280}
  .mdd-current{padding:12px 14px;display:flex;flex-direction:column;gap:3px}
  .mdd-current-name{font-size:14px;font-weight:600;color:#111827}
  .mdd-current-id{font-size:11px;font-family:monospace;color:#6B7280}
  .mdd-current-meta{font-size:12px;color:#9CA3AF;margin-top:2px}
  .mdd-search-row{display:flex;gap:8px;padding:12px 14px}
  .mdd-input{flex:1;border:1px solid #D1D5DB;border-radius:8px;padding:7px 10px;font-size:13px;color:#111827;outline:none;transition:border-color .15s;font-family:inherit}
  .mdd-input:focus{border-color:#7B2FF7;box-shadow:0 0 0 3px rgba(123,47,247,.12)}
  .mdd-results{max-height:200px;overflow-y:auto;padding:0 14px 12px}
  .mdd-result-item{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:8px;cursor:pointer;transition:background .12s}
  .mdd-result-item:hover{background:#F5F3FF}
  .mdd-result-item.selected{background:#EDE9FE;border:1px solid #C4B5FD}
  .mdd-result-name{font-size:13px;font-weight:500;color:#1F2937}
  .mdd-result-id{font-size:11px;font-family:monospace;color:#9CA3AF}
  .mdd-loading,.mdd-empty,.mdd-error{font-size:13px;color:#6B7280;text-align:center;padding:12px 0}
  .mdd-error{color:#DC2626}
  .mdd-btn{padding:7px 18px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:none;transition:all .15s;font-family:inherit}
  .mdd-btn-primary{background:#7B2FF7;color:#fff}.mdd-btn-primary:hover:not(:disabled){background:#6320d4}.mdd-btn-primary:disabled{background:#D1D5DB;color:#9CA3AF;cursor:not-allowed}
  .mdd-btn-secondary{background:#F3F4F6;color:#374151;border:1px solid #E5E7EB}.mdd-btn-secondary:hover{background:#E9EAEC}
  .mdd-btn-search{background:#6B7280;color:#fff}.mdd-btn-search:hover{background:#4B5563}
  .mdd-footer{display:flex;align-items:center;justify-content:flex-end;gap:10px;padding:14px 20px;border-top:1px solid #F3F4F6;flex-shrink:0}
  .mdd-selection-label{flex:1;font-size:12px;color:#5B2D8E;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .mdd-changelog{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
  .mdd-changelog summary{background:#F3ECF9;padding:8px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase;cursor:pointer;list-style:none;user-select:none}
  .mdd-changelog summary::after{content:' ▼';font-size:9px}.mdd-changelog[open] summary::after{content:' ▲';font-size:9px}
  .mdd-changelog-body{padding:12px 14px;display:flex;flex-direction:column;gap:10px;max-height:220px;overflow-y:auto}
  .mdd-log-entry{padding:8px 10px;background:#FAFAFA;border-radius:8px;border:1px solid #F3F4F6}
  .mdd-log-header{display:flex;align-items:center;gap:8px;margin-bottom:4px}
  .mdd-log-actor{font-size:12px;font-weight:600;color:#374151}
  .mdd-log-ts{font-size:11px;color:#9CA3AF;flex:1}
  .mdd-log-ver{font-size:10px;color:#7B2FF7;font-weight:600;background:#F5F3FF;padding:1px 6px;border-radius:4px}
  .mdd-log-change{font-size:12px;color:#4B5563}
`;

function formatTimestamp(value: unknown): string {
  if (!value) return '—';
  const d = new Date(String(value));
  return isNaN(d.getTime()) ? String(value) : d.toLocaleString('pt-BR');
}

function renderCurrentState(cfg: DefaultDashboardConfig | null): string {
  if (!cfg) return `<p class="mdd-no-config">Nenhum dashboard padrão configurado.</p>`;
  const last = cfg.changelog?.[0];
  const ts = last?.changedAt ? formatTimestamp(last.changedAt) : '—';
  const by = last?.changedBy ? ` por ${escapeHtml(last.changedBy.name)}` : '';
  return `
    <div class="mdd-current">
      <div class="mdd-current-name">${escapeHtml(cfg.dashboardName)}</div>
      <div class="mdd-current-id">${escapeHtml(cfg.dashboardId)}</div>
      <div class="mdd-current-meta">Atualizado em ${escapeHtml(ts)}${by}</div>
    </div>`;
}

function renderChangelog(cfg: DefaultDashboardConfig | null): string {
  const entries = cfg?.changelog;
  if (!Array.isArray(entries) || !entries.length) return '';
  // Ignore sentinels / malformed entries.
  const valid = entries.filter((e) => e && e.changedAt && e.next);
  if (!valid.length) return '';
  const rows = valid
    .map(
      (e) => `
      <div class="mdd-log-entry">
        <div class="mdd-log-header">
          <span class="mdd-log-actor">${escapeHtml(e.changedBy?.name || 'Desconhecido')}</span>
          <span class="mdd-log-ts">${escapeHtml(formatTimestamp(e.changedAt))}</span>
          <span class="mdd-log-ver">v${escapeHtml(e.version || '?')}</span>
        </div>
        <div class="mdd-log-change">${escapeHtml(e.previous?.dashboardName || '—')} → ${escapeHtml(e.next?.dashboardName || '—')}</div>
      </div>`
    )
    .join('');
  return `
    <details class="mdd-changelog">
      <summary>Histórico de Alterações (${valid.length})</summary>
      <div class="mdd-changelog-body">${rows}</div>
    </details>`;
}

export function openDefaultDashboardModal(
  options: OpenDefaultDashboardModalOptions
): SettingsModalHandle | null {
  const rt = resolveSettingsModalRuntime(options);
  if (!rt) return null;
  const { doc, customerId, tbBase, fetchImpl, authHeaders, jsonHeaders, logger, toastError } = rt;
  const user = options.currentUser || {};
  const customerName = options.customerName || '';
  const currentCfg = options.currentConfig || null;

  injectStyleOnce(doc, STYLE_ID, CSS);

  const headerHtml = ModalHeader.generateInlineHTML({
    icon: '🏠',
    title: `Dashboard Padrão${customerName ? ` — ${escapeHtml(customerName)}` : ''}`,
    modalId: HEADER_ID,
    showThemeToggle: false,
    showMaximize: true,
    showClose: true,
    draggable: false,
  });

  const shell = mountSettingsModal(doc, {
    id: MODAL_ID,
    className: 'mdd-overlay',
    theme: options.theme,
    onClose: options.onClose,
    html: `
    <div class="mdd-bg"></div>
    <div class="mdd-card">
      ${headerHtml}
      <div class="mdd-body">
        <div class="mdd-section">
          <div class="mdd-section-title">Configuração Atual</div>
          ${renderCurrentState(currentCfg)}
        </div>
        <div class="mdd-section">
          <div class="mdd-section-title">Alterar Dashboard</div>
          <div class="mdd-search-row">
            <input type="text" class="mdd-input" id="mdd-search-input" placeholder="Buscar por nome..." />
            <button class="mdd-btn mdd-btn-search" id="mdd-search-btn">Buscar</button>
          </div>
          <div id="mdd-results" class="mdd-results"></div>
        </div>
        ${renderChangelog(currentCfg)}
      </div>
      <div class="mdd-footer">
        <span id="mdd-selection-label" class="mdd-selection-label"></span>
        <button class="mdd-btn mdd-btn-secondary mdd-cancel-btn">Cancelar</button>
        <button class="mdd-btn mdd-btn-primary" id="mdd-save-btn" disabled>Salvar</button>
      </div>
    </div>
  `,
  });
  const { modal, close, q } = shell;

  const saveBtn = q<HTMLButtonElement>('#mdd-save-btn') as HTMLButtonElement;
  const searchInput = q<HTMLInputElement>('#mdd-search-input') as HTMLInputElement;
  const resultsEl = q('#mdd-results') as HTMLElement;
  const selectionLabel = q('#mdd-selection-label') as HTMLElement;

  q('.mdd-bg')?.addEventListener('click', close);
  q('.mdd-cancel-btn')?.addEventListener('click', close);
  q(`#${HEADER_ID}-close`)?.addEventListener('click', close);
  q(`#${HEADER_ID}-maximize`)?.addEventListener('click', () => {
    q('.mdd-card')?.classList.toggle('is-maximized');
  });

  let selected: { id: string; title: string } | null = null;

  // ── Dashboard search ──────────────────────────────────────────────────────
  async function searchDashboards(query: string): Promise<void> {
    resultsEl.innerHTML = '<div class="mdd-loading">Buscando...</div>';
    try {
      const qs = `pageSize=20&page=0&sortProperty=title&sortOrder=ASC${query ? '&textSearch=' + encodeURIComponent(query) : ''}`;
      const res = await fetchImpl(`${tbBase}/api/customer/${customerId}/dashboards?${qs}`, {
        headers: authHeaders,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { data?: Array<{ id?: { id?: string }; title?: string }> };
      const items = (json?.data || []).filter((d) => d?.id?.id);
      if (!items.length) {
        resultsEl.innerHTML = '<div class="mdd-empty">Nenhum dashboard encontrado.</div>';
        return;
      }
      resultsEl.innerHTML = items
        .map(
          (d) => `
        <div class="mdd-result-item" data-id="${escapeHtml(d.id?.id)}" data-title="${escapeHtml(d.title)}">
          <span class="mdd-result-name">${escapeHtml(d.title)}</span>
          <span class="mdd-result-id">${escapeHtml(d.id?.id)}</span>
        </div>`
        )
        .join('');
      const rows = resultsEl.querySelectorAll<HTMLElement>('.mdd-result-item');
      rows.forEach((item) => {
        item.addEventListener('click', () => {
          rows.forEach((i) => i.classList.remove('selected'));
          item.classList.add('selected');
          selected = { id: item.dataset.id || '', title: item.dataset.title || '' };
          selectionLabel.textContent = `Selecionado: ${selected.title}`;
          saveBtn.disabled = false;
        });
      });
    } catch (err) {
      resultsEl.innerHTML = `<div class="mdd-error">Erro ao buscar: ${escapeHtml(errorMessage(err))}</div>`;
    }
  }

  q('#mdd-search-btn')?.addEventListener('click', () => {
    void searchDashboards(searchInput.value.trim());
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void searchDashboards(searchInput.value.trim());
    }
  });

  // ── Save (explicit user action only) ──────────────────────────────────────
  saveBtn.addEventListener('click', async () => {
    if (!selected) return;
    const choice = selected;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Salvando...';
    try {
      const now = new Date().toISOString();
      const userName = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email || '';
      const entry: DefaultDashboardChangelogEntry = {
        changedAt: now,
        version: options.libVersion || '0.0.0',
        previous: currentCfg
          ? { dashboardId: currentCfg.dashboardId, dashboardName: currentCfg.dashboardName }
          : null,
        next: { dashboardId: choice.id, dashboardName: choice.title },
        changedBy: { userId: user.id || '', name: userName, email: user.email || '' },
      };
      const newCfg: DefaultDashboardConfig = {
        dashboardName: choice.title,
        dashboardId: choice.id,
        updatedAt: now,
        changelog: [entry, ...(currentCfg?.changelog || [])],
      };
      const res = await fetchImpl(
        `${tbBase}/api/plugins/telemetry/CUSTOMER/${customerId}/attributes/SERVER_SCOPE`,
        {
          method: 'POST',
          headers: jsonHeaders,
          body: JSON.stringify({ [DEFAULT_DASHBOARD_ATTRIBUTE]: newCfg }),
        }
      );
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}${errText ? ': ' + errText.slice(0, 120) : ''}`);
      }
      logger.log('RFC-0194: customerDefaultDashboard salvo:', newCfg.dashboardName);
      options.onSaved?.(newCfg);
      close();
    } catch (err) {
      logger.error('RFC-0194: Erro ao salvar customerDefaultDashboard:', err);
      saveBtn.disabled = false;
      saveBtn.textContent = 'Salvar';
      toastError('Erro ao salvar: ' + errorMessage(err));
    }
  });

  // Initial search (no filter).
  const ready = searchDashboards('');
  logger.log('RFC-0194: Default Dashboard settings modal opened');

  return { element: modal, ready, close };
}
