/**
 * Styles of the enhanced filter modal (quick filters, value range, summary card). Kept apart from
 * `styles.ts` so grids that do not opt in inject nothing extra. The modal lives in <body>, so the
 * rules are scoped by `.shops-modal--enhanced`.
 */

const STYLE_ID = 'telemetry-grid-shopping-enhanced-filter-styles';

const CSS = `
.shops-modal--enhanced .shops-modal-card { width: min(1080px, 96vw); max-width: 96vw; font-family: 'Nunito', sans-serif; }
.shops-modal--enhanced .shops-modal-body--cols { display: grid; grid-template-columns: 200px minmax(0, 1fr) 280px; gap: 16px; align-items: start; }
.shops-modal--enhanced .filter-col { min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.shops-modal--enhanced .filter-col--tabs { max-height: 60vh; overflow-y: auto; }
.shops-modal--enhanced .filter-group { display: flex; flex-direction: column; gap: 4px; }
.shops-modal--enhanced .filter-group-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: #64748b; }
.shops-modal--enhanced .filter-group-tabs { display: flex; flex-direction: column; gap: 4px; }
.shops-modal--enhanced .filter-tab { display: flex; align-items: center; justify-content: space-between; gap: 6px; width: 100%; padding: 6px 10px; border: 1px solid #d6e1ec; border-radius: 8px; background: #fff; color: #1c2743; font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
.shops-modal--enhanced .filter-tab:hover { border-color: #3e1a7d; }
.shops-modal--enhanced .filter-tab.active { background: rgba(62, 26, 125, .1); border-color: #3e1a7d; color: #3e1a7d; font-weight: 700; }
.shops-modal--enhanced .filter-tabs-empty { font-size: 12px; color: #94a3b8; font-style: italic; }
.shops-modal--enhanced .cons-range-inputs { display: flex; align-items: center; gap: 4px; }
.shops-modal--enhanced .cons-range-inputs input { flex: 1; min-width: 0; height: 32px; padding: 0 8px; border: 1px solid #d6e1ec; border-radius: 8px; font: inherit; font-size: 12px; }
.shops-modal--enhanced .cons-range-clear { width: 24px; height: 24px; border: 0; border-radius: 6px; background: transparent; color: #94a3b8; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.shops-modal--enhanced .cons-range-clear:hover { background: #f1f5f9; color: #475569; }
.shops-modal--enhanced .cons-range-clear svg { fill: currentColor; }
.shops-modal--enhanced .check-item { gap: 8px; }
.shops-modal--enhanced .check-item .check-item-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.shops-modal--enhanced .check-item .check-item-value { flex: none; font-size: 12px; font-weight: 700; color: #16a34a; }
.shops-modal--enhanced .check-item .check-item-pct { flex: none; width: 56px; text-align: right; font-size: 11px; color: #64748b; }
.shops-modal--enhanced .is-muted { color: #94a3b8 !important; }
.shops-modal--enhanced #alarmFilterSelect { width: 100%; height: 34px; padding: 0 8px; border: 1px solid #d6e1ec; border-radius: 8px; background: #fff; font: inherit; font-size: 13px; }
.shops-modal--enhanced .filter-stats-card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; background: #f8fafc; display: flex; flex-direction: column; gap: 10px; }
.shops-modal--enhanced .filter-stats-card:empty { display: none; }
.shops-modal--enhanced .filter-stats-head { font-size: 13px; font-weight: 800; color: #1c2743; }
.shops-modal--enhanced .filter-stats-avg { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
.shops-modal--enhanced .filter-stats-avg-val { font-weight: 800; color: #3e1a7d; }
.shops-modal--enhanced .filter-stats-group { display: flex; flex-direction: column; gap: 2px; }
.shops-modal--enhanced .filter-stats-group-label { font-size: 11px; font-weight: 700; color: #64748b; }
.shops-modal--enhanced .filter-stats-row { display: flex; align-items: center; gap: 6px; font-size: 11px; }
.shops-modal--enhanced .filter-stats-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.shops-modal--enhanced .filter-stats-val { flex: none; font-weight: 700; color: #16a34a; }
.shops-modal--enhanced .filter-stats-pct { flex: none; width: 52px; text-align: right; color: #64748b; }
`;

export function injectEnhancedFilterStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.appendChild(el);
}
