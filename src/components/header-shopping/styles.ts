/**
 * RFC-0139: HeaderShopping Component Styles
 * CSS styles for the Shopping Dashboard header toolbar
 */

export const HEADER_SHOPPING_STYLES = `
/* ===== CSS Variables ===== */
/* Light mode (default) */
.tbx-toolbar {
    --tbx-bg: #ffffff;
    --tbx-bg-secondary: #f9fafb;
    --tbx-text: #1f2937;
    --tbx-text-secondary: #6b7280;
    --tbx-border: #dbe2ea;
    --tbx-primary: #5B2EBC;
    --tbx-primary-hover: #4a2599;
    --tbx-accent: #00C896;
    --tbx-field-bg: #ffffff;
    --tbx-shadow: rgba(16, 24, 40, 0.06);
}

/* Light mode explicit */
.tbx-toolbar[data-theme="light"] {
    --tbx-bg: #ffffff;
    --tbx-bg-secondary: #f9fafb;
    --tbx-text: #1f2937;
    --tbx-text-secondary: #6b7280;
    --tbx-border: #dbe2ea;
    --tbx-primary: #5B2EBC;
    --tbx-primary-hover: #4a2599;
    --tbx-accent: #00C896;
    --tbx-field-bg: #ffffff;
    --tbx-shadow: rgba(16, 24, 40, 0.06);
}

/* Dark mode */
.tbx-toolbar[data-theme="dark"] {
    --tbx-bg: #1e293b;
    --tbx-bg-secondary: #334155;
    --tbx-text: #f1f5f9;
    --tbx-text-secondary: #94a3b8;
    --tbx-border: #475569;
    --tbx-primary: #a78bfa;
    --tbx-primary-hover: #8b5cf6;
    --tbx-accent: #34d399;
    --tbx-field-bg: #334155;
    --tbx-shadow: rgba(0, 0, 0, 0.2);
}

/* ===== Base ===== */
.tbx-toolbar {
    font-family: 'Nunito', system-ui, sans-serif;
    color: var(--tbx-text);
    background: var(--tbx-bg);
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: space-around;
    box-sizing: border-box;
}

/* Linha com 2 colunas 50/50 */
.tbx-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: nowrap;
    min-width: 0;
}

.tbx-col {
    flex: 1 1 50%;
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
}

.tbx-col-right {
    justify-content: center;
}

/* Campos */
.tbx-field {
    flex-grow: 3;
    flex-shrink: 2;
    flex-basis: 0;
    min-width: 350px;
    padding: 6px 10px;
    font-size: 0.9rem;
    border: 1px solid var(--tbx-border);
    border-radius: 6px;
    background: var(--tbx-field-bg);
    box-sizing: border-box;
    align-items: center;
    justify-content: center;
    text-align: center;
    cursor: pointer;
    white-space: normal;
    overflow: auto;
}

/* Campos & Botoes */
.tbx-field,
.tbx-btn {
    display: inline-flex;
    height: 36px;
    box-shadow: 0 1px 2px var(--tbx-shadow);
}

.tbx-field {
    position: relative;
    align-items: center;
    background: var(--tbx-field-bg);
    border: 1px solid var(--tbx-border);
    border-radius: 6px;
    padding: 0 10px;
}

.tbx-field input[type="date"],
.tbx-field input[type="text"] {
    border: none;
    outline: 0;
    height: 100%;
    cursor: pointer;
    font-size: 14px;
    min-width: 300px;
    background: transparent;
    color: var(--tbx-text);
    text-align: center;
}

.tbx-field input::placeholder {
    color: var(--tbx-text-secondary);
}

/* Botoes */
.tbx-btn {
    align-items: center;
    gap: 8px;
    padding: 8px 14px;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    user-select: none;
    white-space: nowrap;
    transition: transform .02s, background-color .15s, box-shadow .15s;
    font-weight: 600;
    font-size: 14px;
}

.tbx-btn-primary {
    background: #1989ff;
    color: #fff;
}

.tbx-btn-primary:hover {
    background: #0f78e6;
}

.tbx-btn-primary:active {
    background: #0a67c7;
    transform: translateY(1px);
}

.tbx-btn-secondary {
    background: var(--tbx-primary);
    color: #fff;
}

.tbx-btn-secondary:hover {
    background: var(--tbx-primary-hover);
}

.tbx-btn-secondary:active {
    background: var(--tbx-primary-hover);
    transform: translateY(1px);
}

/* Theme selector tabs */
.tbx-theme-selector {
    display: flex;
    align-items: center;
    gap: 0;
    background: var(--tbx-bg-secondary);
    border: 1px solid var(--tbx-border);
    border-radius: 8px;
    padding: 3px;
    margin-left: 8px;
}

.tbx-theme-tab {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 30px;
    border: none;
    border-radius: 6px;
    background: transparent;
    cursor: pointer;
    transition: all 0.2s ease;
    padding: 0;
}

.tbx-theme-tab:hover {
    background: var(--tbx-border);
}

.tbx-theme-tab.active {
    background: var(--tbx-primary);
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
}

.tbx-theme-tab .tbx-theme-icon {
    font-size: 16px;
    line-height: 1;
    filter: grayscale(0.3);
    opacity: 0.7;
    transition: filter 0.2s ease, opacity 0.2s ease;
}

.tbx-theme-tab.active .tbx-theme-icon {
    filter: grayscale(0);
    opacity: 1;
}

.tbx-theme-tab:hover .tbx-theme-icon {
    filter: grayscale(0);
    opacity: 1;
}

/* Botoes disabled */
.tbx-btn:disabled,
.tbx-btn[disabled] {
    background: #e5e7eb !important;
    color: #9ca3af !important;
    cursor: not-allowed !important;
    opacity: 0.6;
    box-shadow: none !important;
    transform: none !important;
}

.tbx-btn-primary:disabled,
.tbx-btn-primary[disabled] {
    background: #d1d5db !important;
    color: #6b7280 !important;
}

/* Icones */
.tbx-ico {
    display: inline-block;
    transform-origin: center;
}

.tbx-ico.rotate {
    transition: transform .3s;
}

.tbx-btn:active .tbx-ico.rotate {
    transform: rotate(-90deg);
}

/* Contract Status */
.tbx-contract-status {
    display: none;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    background: rgba(45, 20, 88, 0.9);
    border-radius: 8px;
    cursor: pointer;
    border: 1px solid rgba(255,255,255,0.15);
    margin-right: 8px;
    transition: all 0.2s ease;
    font-size: 13px;
    color: #fff;
}

.tbx-contract-status:hover {
    background: rgba(45, 20, 88, 1);
    border-color: rgba(255,255,255,0.3);
}

.tbx-contract-icon {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: bold;
}

.tbx-contract-icon--valid {
    background: rgba(76, 175, 80, 0.3);
    color: #81c784;
}

.tbx-contract-icon--invalid {
    background: rgba(244, 67, 54, 0.3);
    color: #ef5350;
}

/* Global Tooltip */
#tbx-global-tooltip {
    position: fixed;
    z-index: 99999;
    background: rgba(30,30,30,0.95);
    color: #fff;
    padding: 8px 14px;
    border-radius: 6px;
    font-size: 13px;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.15s ease;
    max-width: 280px;
    white-space: nowrap;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
}

#tbx-global-tooltip.show {
    opacity: 1;
}

/* ===== Responsivo ===== */
@media (max-width: 980px) {
    .tbx-row {
        flex-wrap: wrap;
    }

    .tbx-col {
        flex: 1 1 100%;
    }

    .tbx-col-right {
        justify-content: flex-start;
    }
}

/* ===========================================================================
   RFC-0214: operational notif buttons (🔔 alarm / 🎫 ticket / ✏️ annotation)
   =========================================================================== */
.tbx-toolbar .tbx-btn-notif {
    position: relative;
    min-width: 40px;
    padding: 8px 10px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0;
}
.tbx-toolbar .tbx-btn-notif .tbx-btn-emoji {
    font-size: 16px;
    line-height: 1;
}
.tbx-toolbar .tbx-btn-notif.is-disabled {
    opacity: 0.5;
    cursor: not-allowed;
}
.tbx-toolbar .tbx-btn-notif.tbx-ticket-error {
    border-color: #ef5350;
}

/* count badge, top-right corner */
.tbx-toolbar .tbx-btn-notif .tbx-badge {
    position: absolute;
    top: -6px;
    right: -6px;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: 8px;
    background: #ef5350;
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    line-height: 16px;
    text-align: center;
    box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.15);
    align-items: center;
    justify-content: center;
}

/* loading spinner — shown only while .is-loading; hides the emoji */
.tbx-toolbar .tbx-btn-notif .tbx-loading-spinner {
    display: none;
    width: 14px;
    height: 14px;
    border: 2px solid rgba(255, 255, 255, 0.35);
    border-top-color: currentColor;
    border-radius: 50%;
    animation: tbx-notif-spin 0.7s linear infinite;
}
.tbx-toolbar .tbx-btn-notif.is-loading .tbx-loading-spinner {
    display: inline-block;
}
.tbx-toolbar .tbx-btn-notif.is-loading .tbx-btn-emoji,
.tbx-toolbar .tbx-btn-notif.is-loading .tbx-badge {
    display: none !important;
}
@keyframes tbx-notif-spin {
    to { transform: rotate(360deg); }
}

/* active alarm filter highlight on the bell */
.tbx-toolbar .tbx-btn-notif.alarm-filter-active {
    background: #7c3aed;
    border-color: #7c3aed;
    box-shadow: 0 0 0 2px rgba(124, 58, 237, 0.35);
}
/* active annotation filter highlight on the ✏️ button (RFC-0203 colour) */
.tbx-toolbar .tbx-btn-notif.annotation-filter-active {
    background: #6c5ce7;
    border-color: #6c5ce7;
    box-shadow: 0 0 0 2px rgba(108, 92, 231, 0.35);
}

/* ===========================================================================
   "Status Disp." slider (ported from the v-5.2.0 HEADER)
   =========================================================================== */
.tbx-toolbar .tbx-status-filter {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 36px;
}
.tbx-toolbar .tbx-status-filter-label {
    font-size: 13px;
    font-weight: 600;
    color: #475569;
    white-space: nowrap;
}
.tbx-toolbar .tbx-status-track {
    position: relative;
    display: inline-flex;
    align-items: center;
    height: 36px;
    padding: 3px;
    box-sizing: border-box;
    background: #eef1f6;
    border: 1px solid #dbe2ea;
    border-radius: 9px;
    box-shadow: 0 1px 2px rgba(16, 24, 40, 0.06);
}
.tbx-toolbar .tbx-status-thumb {
    position: absolute;
    top: 3px;
    bottom: 3px;
    left: 3px;
    width: 0;
    border-radius: 6px;
    background: var(--myio-brand-700, #3e1a7d);
    box-shadow: 0 1px 3px rgba(16, 24, 40, 0.2);
    transition: left 0.2s ease, width 0.2s ease;
}
.tbx-toolbar .tbx-status-opt {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 100%;
    padding: 0 12px;
    border: none;
    background: transparent;
    color: #475569;
    font-family: inherit;
    font-size: 12px;
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;
    border-radius: 6px;
}
.tbx-toolbar .tbx-status-opt:hover {
    color: #1f2937;
}
.tbx-toolbar .tbx-status-opt.is-active {
    color: #fff;
    background: var(--myio-brand-700, #3e1a7d);
}
.tbx-toolbar .tbx-status-count {
    min-width: 18px;
    padding: 1px 6px;
    box-sizing: border-box;
    border-radius: 999px;
    background: rgba(71, 85, 105, 0.12);
    color: #64748b;
    font-size: 10px;
    font-weight: 600;
    line-height: 14px;
    text-align: center;
    font-variant-numeric: tabular-nums;
}
.tbx-toolbar .tbx-status-count:empty {
    display: none;
}
.tbx-toolbar .tbx-status-opt.is-active .tbx-status-count {
    background: rgba(255, 255, 255, 0.22);
    color: #fff;
}
.tbx-toolbar .tbx-status-opt:focus-visible {
    outline: 2px solid var(--myio-brand-600, #2d1458);
    outline-offset: 1px;
}
.tbx-toolbar[data-theme="dark"] .tbx-status-filter-label {
    color: #cbd5e1;
}
.tbx-toolbar[data-theme="dark"] .tbx-status-track {
    background: rgba(15, 23, 42, 0.5);
    border-color: #334155;
}
.tbx-toolbar[data-theme="dark"] .tbx-status-opt {
    color: #cbd5e1;
}
.tbx-toolbar[data-theme="dark"] .tbx-status-opt:hover,
.tbx-toolbar[data-theme="dark"] .tbx-status-opt.is-active {
    color: #fff;
}
.tbx-toolbar[data-theme="dark"] .tbx-status-count {
    background: rgba(203, 213, 225, 0.16);
    color: #cbd5e1;
}

/* ===========================================================================
   Taxonomy indicator — small, discreet chip (MYIO users only)
   =========================================================================== */
.tbx-toolbar .tbx-taxonomy-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 22px;
    padding: 0 8px;
    border: 1px solid rgba(217, 119, 6, 0.45);
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.12);
    color: #b45309;
    font-family: inherit;
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    opacity: 0.85;
}
.tbx-toolbar .tbx-taxonomy-chip:hover,
.tbx-toolbar .tbx-taxonomy-chip:focus-visible {
    opacity: 1;
    background: rgba(245, 158, 11, 0.22);
}
.tbx-toolbar[data-theme="dark"] .tbx-taxonomy-chip {
    color: #fcd34d;
    border-color: rgba(252, 211, 77, 0.45);
}
`;

let stylesInjected = false;

/**
 * Inject HeaderShopping styles into the document
 */
export function injectHeaderShoppingStyles(): void {
  if (stylesInjected) return;

  const styleEl = document.createElement('style');
  styleEl.id = 'myio-header-shopping-styles';
  styleEl.textContent = HEADER_SHOPPING_STYLES;
  document.head.appendChild(styleEl);

  stylesInjected = true;
}
