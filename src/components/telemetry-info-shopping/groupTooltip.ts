/**
 * (i) tooltip content of an info card — port of the v-5.2.0 TELEMETRY_INFO "simple group"
 * tooltip (summary + expandable device list + export footer). Rendered inside the library
 * InfoTooltip, which lives in <body>: the buttons carry data attributes and are handled by a
 * delegated listener of the view (no inline handlers — the ThingsBoard CSP blocks them).
 */

/** A device as the dashboard feeds it (ShoppingDeviceMeta-compatible, every field optional). */
export interface InfoColumnDevice {
  id?: string;
  entityId?: string;
  ingestionId?: string;
  labelOrName?: string;
  label?: string;
  name?: string;
  identifier?: string;
  deviceIdentifier?: string;
  value?: number | null;
  [key: string]: unknown;
}

export type InfoExportFormat = 'csv' | 'xls' | 'pdf';

/** Row handed to the grid exporters (subset of TelemetryDevice). */
export interface InfoExportRow {
  entityId: string;
  labelOrName: string;
  name: string;
  deviceIdentifier: string;
  val: number | null;
  perc?: number;
}

const NAME_MAX = 23;

export function escapeInfoHtml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** "Fancoil 25 (Fancoil)" → "Fancoil 25" (v-5.2.0 rule). */
export function cleanInfoDeviceLabel(raw: unknown): string {
  const s = String(raw ?? '').trim();
  const stripped = s.replace(/\s*\([^()]*\)\s*$/, '').trim();
  return stripped || s;
}

export function infoDeviceLabel(d: InfoColumnDevice): string {
  return cleanInfoDeviceLabel(d.labelOrName || d.label || d.name || d.identifier || d.id || '—');
}

export function infoDeviceValue(d: InfoColumnDevice): number | null {
  if (d.value === null || d.value === undefined) return null;
  const n = Number(d.value);
  return Number.isFinite(n) ? n : null;
}

/** Devices sorted by value (desc), as export rows; `perc` only when `withShare`. */
export function toInfoExportRows(devices: InfoColumnDevice[], withShare = true): InfoExportRow[] {
  const total = devices.reduce((s, d) => s + (infoDeviceValue(d) || 0), 0);
  return [...devices]
    .sort((a, b) => (infoDeviceValue(b) || 0) - (infoDeviceValue(a) || 0))
    .map((d) => {
      const label = infoDeviceLabel(d);
      const val = infoDeviceValue(d);
      const row: InfoExportRow = {
        entityId: String(d.id || d.entityId || ''),
        labelOrName: label,
        name: label,
        deviceIdentifier: String(d.identifier || d.deviceIdentifier || ''),
        val,
      };
      if (withShare) row.perc = total > 0 ? ((val || 0) / total) * 100 : 0;
      return row;
    });
}

/** "+" toggle and the (hidden) device list it expands. */
export function buildInfoDeviceList(
  devices: InfoColumnDevice[],
  formatValue: (v: number) => string
): { toggle: string; list: string } {
  if (!devices.length) return { toggle: '', list: '' };
  const rows = [...devices]
    .sort((a, b) => (infoDeviceValue(b) || 0) - (infoDeviceValue(a) || 0))
    .map((d) => {
      const full = infoDeviceLabel(d);
      const shown = full.length > NAME_MAX ? `${full.slice(0, NAME_MAX)}…` : full;
      const v = infoDeviceValue(d);
      return `<div class="tis-tt-device">
        <span class="tis-tt-device__name" title="${escapeInfoHtml(full)}">${escapeInfoHtml(shown)}</span>
        <span class="tis-tt-device__value">${v === null ? '—' : escapeInfoHtml(formatValue(v))}</span>
      </div>`;
    })
    .join('');
  return {
    toggle: `<button type="button" class="tis-tt-expand" aria-expanded="false" title="Expandir lista">+</button>`,
    list: `<div class="tis-tt-devices" style="display:none">${rows}</div>`,
  };
}

/** CSV / XLS / PDF buttons; `owner` routes the click to the view that built the tooltip. */
export function buildInfoExportFooter(owner: string, group: string): string {
  const btn = (format: InfoExportFormat, icon: string, text: string, accent = false) =>
    `<button type="button" class="tis-tt-export${accent ? ' tis-tt-export--accent' : ''}" data-tis-owner="${escapeInfoHtml(owner)}" data-format="${format}" data-group="${escapeInfoHtml(group)}" title="Exportar ${text}">
      <span>${icon}</span><span>${text}</span>
    </button>`;
  return `<div class="tis-tt-export-footer" role="group" aria-label="Exportar relatório">
    ${btn('csv', '📄', 'CSV')}${btn('xls', '📊', 'XLS')}${btn('pdf', '📕', 'PDF', true)}
  </div>`;
}

export interface InfoGroupTooltipOptions {
  /** Summary rows, in order (label → already formatted value). */
  rows: Array<[string, string]>;
  devices?: InfoColumnDevice[];
  formatValue: (v: number) => string;
  notice?: string;
  /** Export footer HTML (omit for entries without devices). */
  footer?: string;
}

export function buildInfoGroupTooltipContent(opts: InfoGroupTooltipOptions): string {
  const rows = opts.rows
    .map(
      ([label, value]) => `<div class="myio-info-tooltip__row">
        <span class="myio-info-tooltip__label">${escapeInfoHtml(label)}:</span>
        <span class="myio-info-tooltip__value">${escapeInfoHtml(value)}</span>
      </div>`
    )
    .join('');
  const { toggle, list } = buildInfoDeviceList(opts.devices || [], opts.formatValue);
  const devicesSection = toggle
    ? `<div class="myio-info-tooltip__section tis-tt-devices-section">
        <div class="myio-info-tooltip__section-title"><span>📋</span> Dispositivos ${toggle}</div>
        ${list}
      </div>`
    : '';
  const notice = opts.notice
    ? `<div class="myio-info-tooltip__notice">
        <span class="myio-info-tooltip__notice-icon">💡</span>
        <div class="myio-info-tooltip__notice-text">${escapeInfoHtml(opts.notice)}</div>
      </div>`
    : '';
  const summary = rows
    ? `<div class="myio-info-tooltip__section">
      <div class="myio-info-tooltip__section-title"><span>📊</span> Resumo</div>
      ${rows}
    </div>`
    : '';
  return `${summary}
    ${devicesSection}
    ${notice}
    ${opts.footer || ''}`;
}

/** Styles of the tooltip parts above (the InfoTooltip lives in <body>, outside the panel root). */
export const INFO_TOOLTIP_PARTS_CSS = `
.tis-tt-expand{margin-left:6px;width:18px;height:18px;line-height:16px;padding:0;border:1px solid #cbd5e1;border-radius:4px;background:#fff;color:#475569;font-weight:700;font-size:12px;cursor:pointer;font-family:'Nunito',sans-serif}
.tis-tt-expand:hover{background:#f1f5f9}
.tis-tt-devices{margin-top:6px;max-height:220px;overflow-y:auto;border-top:1px dashed #e2e8f0;padding-top:4px}
.tis-tt-device{display:flex;justify-content:space-between;gap:12px;padding:2px 0;font-size:11px;font-family:'Nunito',sans-serif}
.tis-tt-device__name{color:#475569;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tis-tt-device__value{color:#1e293b;font-weight:600;white-space:nowrap}
.tis-tt-export-footer{display:flex;justify-content:flex-end;gap:6px;margin-top:10px;padding-top:8px;border-top:1px solid #e2e8f0}
.tis-tt-export{display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#334155;font-size:11px;font-weight:600;cursor:pointer;font-family:'Nunito',sans-serif}
.tis-tt-export:hover{background:#f1f5f9}
.tis-tt-export--accent{background:#3e1a7d;border-color:#3e1a7d;color:#fff}
.tis-tt-export--accent:hover{background:#52249f}
`;

export function injectInfoTooltipPartsCss(): void {
  const id = 'telemetry-info-shopping-tooltip-parts';
  if (typeof document === 'undefined' || document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = INFO_TOOLTIP_PARTS_CSS;
  document.head.appendChild(style);
}
