/**
 * Header taxonomy indicator — list of the devices whose `deviceProfile` is not in the
 * classification taxonomy (profile × count, then the devices).
 *
 * The header shows a small chip with the count (MYIO users only); a click opens this list.
 * Closes with the button, Esc or a click outside. Mounted on `document.body` (no shadow root),
 * every lookup goes through the overlay element.
 */

import type { HeaderTaxonomyDevice, HeaderTaxonomyIssues, ThemeMode } from './types';

export const HEADER_TAXONOMY_MODAL_ID = 'myio-header-taxonomy-modal';

export interface HeaderTaxonomyModalHandle {
  element: HTMLElement;
  close(): void;
}

function esc(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string
  );
}

/** deviceProfile → count, most frequent first (ties by name). */
export function sortTaxonomyProfiles(unknownProfiles: Record<string, number> | null | undefined): Array<[string, number]> {
  return Object.entries(unknownProfiles || {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function deviceRow(d: HeaderTaxonomyDevice): string {
  const name = d.label || d.name || '—';
  return `<tr>
      <td>${esc(name)}</td>
      <td>${esc(d.identifier || '—')}</td>
      <td><code>${esc(String(d.deviceProfile || '').trim() || '(vazio)')}</code></td>
    </tr>`;
}

const PALETTE: Record<ThemeMode, Record<string, string>> = {
  light: { bg: '#ffffff', text: '#1f2937', muted: '#64748b', border: '#e2e8f0', soft: '#f8fafc', chip: '#fef3c7', chipText: '#92400e' },
  dark: { bg: '#1e293b', text: '#e2e8f0', muted: '#94a3b8', border: '#334155', soft: '#0f172a', chip: '#78350f', chipText: '#fde68a' },
};

export function openHeaderTaxonomyIssuesModal(
  issues: HeaderTaxonomyIssues,
  options: { themeMode?: ThemeMode; onClose?: () => void } = {}
): HeaderTaxonomyModalHandle {
  document.getElementById(HEADER_TAXONOMY_MODAL_ID)?.remove();

  const c = PALETTE[options.themeMode === 'dark' ? 'dark' : 'light'];
  const profiles = sortTaxonomyProfiles(issues.unknownProfiles);
  const devices = Array.isArray(issues.devices) ? issues.devices : [];
  const total = Number(issues.total) || devices.length;

  const overlay = document.createElement('div');
  overlay.id = HEADER_TAXONOMY_MODAL_ID;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Dispositivos fora da taxonomia');
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:100001;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.55);font-family:'Nunito',system-ui,-apple-system,sans-serif;";

  overlay.innerHTML = `
    <div data-role="dialog" style="width:min(720px,calc(100vw - 32px));max-height:min(80vh,720px);display:flex;flex-direction:column;background:${c.bg};color:${c.text};border:1px solid ${c.border};border-radius:12px;box-shadow:0 24px 64px rgba(0,0,0,.35);overflow:hidden;">
      <div style="display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid ${c.border};">
        <span aria-hidden="true">⚠️</span>
        <div style="flex:1;min-width:0;">
          <div style="font-size:15px;font-weight:800;">Dispositivos fora da taxonomia</div>
          <div style="font-size:12px;color:${c.muted};">${total} dispositivo(s) com deviceProfile não cadastrado na árvore de classificação — não aparecem nos cards.</div>
        </div>
        <button type="button" data-action="close" title="Fechar" aria-label="Fechar"
          style="border:1px solid ${c.border};background:transparent;color:${c.text};border-radius:8px;width:30px;height:30px;cursor:pointer;font-size:16px;line-height:1;">×</button>
      </div>
      <div data-role="body" style="overflow:auto;padding:14px 16px;">
        <div style="font-size:12px;font-weight:800;margin-bottom:6px;">Por deviceProfile</div>
        <div data-role="profiles" style="margin-bottom:14px;">
          ${
            profiles
              .map(
                ([p, n]) =>
                  `<span data-profile="${esc(p)}" style="display:inline-block;margin:0 6px 6px 0;padding:3px 10px;border-radius:999px;background:${c.chip};color:${c.chipText};font-size:12px;font-weight:700;">${esc(p)} × ${n}</span>`
              )
              .join('') || `<span style="font-size:12px;color:${c.muted};">Nenhum profile informado.</span>`
          }
        </div>
        <div style="font-size:12px;font-weight:800;margin-bottom:6px;">Dispositivos (${devices.length})</div>
        <table data-role="devices" style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="text-align:left;color:${c.muted};background:${c.soft};">
              <th style="padding:6px 8px;">Nome</th>
              <th style="padding:6px 8px;">Identificador</th>
              <th style="padding:6px 8px;">deviceProfile</th>
            </tr>
          </thead>
          <tbody>${devices.map(deviceRow).join('')}</tbody>
        </table>
      </div>
    </div>`;

  overlay.querySelectorAll('tbody td').forEach((td) => {
    (td as HTMLElement).style.cssText = `padding:6px 8px;border-top:1px solid ${c.border};`;
  });

  let closed = false;
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close();
  };
  function close(): void {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    options.onClose?.();
  }

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close(); // click outside the dialog
  });
  overlay.querySelector('[data-action="close"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    close();
  });
  document.addEventListener('keydown', onKey);

  document.body.appendChild(overlay);
  return { element: overlay, close };
}
