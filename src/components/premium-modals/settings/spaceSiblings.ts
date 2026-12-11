/**
 * RFC-0243 §3.6 (fatia A2) — identifier (LUC) compartilhado pelos sensores de um espaço.
 *
 * Um espaço (loja) pode ter vários sensores com o MESMO identifier (ex.: 3 `3F_MEDIDOR` +
 * 2 `HIDROMETRO`); esse identifier é o único elo entre eles. Trocar o LUC de um sensor
 * quebra o elo em silêncio — por isso, antes de gravar, o modal lista os "irmãos" do
 * espaço e pergunta: atualizar apenas este, atualizar todos ou cancelar.
 *
 *  - `findSpaceSiblings`: resolve os irmãos (Strategy). O resolver padrão é
 *    `window.MyIOOrchestrator.findDevicesByIdentifier` (MAIN_VIEW v-5.2.0: todas as linhas
 *    do datasource, todos os aliases). Sem resolver → `[]` = sem diálogo, comportamento de hoje.
 *  - Os irmãos são resolvidos ANTES da gravação, com o identifier ANTIGO.
 *  - `confirmIdentifierChange`: diálogo `openConfirmDialog` (RFC-0205) de 3 opções, só
 *    quando há irmãos.
 *  - `writeIdentifierToSiblings`: grava o identifier em cada irmão (uma requisição por TB id),
 *    resultado por id, sem rollback.
 */

import { openConfirmDialog } from '../dialog';
import type { ConfirmDialogParams } from '../dialog/types';
import { formatChangeLines, SAVE_CONFIRM_MANY_HEADER, type GeneralFieldChange } from './generalFormChanges';

/** One device of this dashboard that shares the identifier (MAIN `findDevicesByIdentifier`). */
export interface SpaceSibling {
  /** ThingsBoard device UUID */
  tbId: string;
  /** TB technical name */
  name?: string;
  label?: string;
  deviceProfile?: string;
  domain?: string;
  /** The sibling's own identifier as on the dashboard (may differ in case/spaces). */
  identifier?: string;
  /** Needed for the GCDR history (ED-1413 queue); absent → that device is not recorded. */
  gcdrDeviceId?: string;
}

/** Strategy: devices of the dashboard whose identifier matches (case-insensitive, trimmed). */
export type SpaceSiblingsResolver = (
  identifier: string
) => SpaceSibling[] | null | undefined | Promise<SpaceSibling[] | null | undefined>;

/** "Apenas este" | "Todos" | "Cancelar". */
export type IdentifierChangeScope = 'one' | 'all' | 'cancel';

export const IDENTIFIER_SCOPE_ONE = 'one' as const;
export const IDENTIFIER_SCOPE_ALL = 'all' as const;
export const IDENTIFIER_SCOPE_CANCEL = 'cancel' as const;

/** Comparable form of an identifier (LUC): trimmed, case-insensitive. */
export function normalizeIdentifier(value: unknown): string {
  if (value === undefined || value === null) return '';
  return String(value).trim().toLowerCase();
}

/** True when `to` really differs from `from` (trimmed; a case-only change IS a change in TB). */
export function identifierChanged(from: unknown, to: unknown): boolean {
  const a = from === undefined || from === null ? '' : String(from).trim();
  const b = to === undefined || to === null ? '' : String(to).trim();
  return !!b && a !== b;
}

/** Default resolver: `window.MyIOOrchestrator.findDevicesByIdentifier` (older MAIN → null). */
export function defaultSpaceSiblingsResolver(): SpaceSiblingsResolver | null {
  try {
    const orch = (globalThis as { window?: { MyIOOrchestrator?: Record<string, unknown> } }).window
      ?.MyIOOrchestrator;
    const fn = orch?.findDevicesByIdentifier;
    return typeof fn === 'function' ? (identifier: string) => (fn as SpaceSiblingsResolver).call(orch, identifier) : null;
  } catch {
    return null;
  }
}

/**
 * The other sensors of the space: same identifier (case-insensitive, trimmed), any profile or
 * domain, the open device excluded, de-duplicated by TB id. No identifier, no resolver or a
 * failing resolver → `[]` (no dialog: today's behaviour).
 *
 * @param resolver `undefined` → default (MAIN); `null` → explicitly none.
 */
export async function findSpaceSiblings(input: {
  identifier: unknown;
  deviceId: string;
  resolver?: SpaceSiblingsResolver | null;
}): Promise<SpaceSibling[]> {
  const wanted = normalizeIdentifier(input.identifier);
  if (!wanted) return [];
  const resolver = input.resolver === undefined ? defaultSpaceSiblingsResolver() : input.resolver;
  if (typeof resolver !== 'function') return [];

  let found: SpaceSibling[] | null | undefined;
  try {
    found = await resolver(String(input.identifier).trim());
  } catch (error) {
    console.warn('[SpaceSiblings] RFC-0243: resolver falhou — seguindo sem irmãos:', error);
    return [];
  }
  if (!Array.isArray(found)) return [];

  const self = String(input.deviceId || '');
  const seen = new Set<string>();
  const out: SpaceSibling[] = [];
  for (const s of found) {
    const tbId = String(s?.tbId || '').trim();
    if (!tbId || tbId === self || seen.has(tbId)) continue;
    // Defensive: a resolver that returns its own matches must still match the identifier
    if (s.identifier !== undefined && s.identifier !== null && normalizeIdentifier(s.identifier) !== wanted) continue;
    seen.add(tbId);
    out.push({ ...s, tbId });
  }
  return out;
}

/** "label – name" (or whichever exists). */
export function formatSiblingLine(s: SpaceSibling): string {
  const label = String(s.label ?? '').trim();
  const name = String(s.name ?? '').trim();
  if (label && name && label !== name) return `${label} – ${name}`;
  return label || name || s.tbId;
}

/** Plain-text message of the dialog (openConfirmDialog escapes it and keeps the line breaks). */
export function buildIdentifierDialogMessage(from: string, to: string, siblings: SpaceSibling[]): string {
  const lines = siblings.map((s) => `• ${formatSiblingLine(s)}`).join('\n');
  return (
    `⚠️ Você está alterando o LUC "${from}" de um espaço que tem outros sensores cadastrados:\n` +
    `${lines}\n\n` +
    `Novo LUC: "${to}".`
  );
}

export const IDENTIFIER_DIALOG_TITLE = 'Alterar LUC do espaço';
export const IDENTIFIER_BTN_ONE = 'Ok, ciente — atualizar apenas este';
export const IDENTIFIER_BTN_ALL = 'Ok, ciente — atualizar todos';
export const IDENTIFIER_BTN_CANCEL = 'Cancelar';

/**
 * Asks "apenas este / todos / cancelar" — only when there are siblings. Zero siblings →
 * `'one'` without a dialog. Dismissal (Esc / × / backdrop) = cancel.
 */
export async function confirmIdentifierChange(input: {
  from: string;
  to: string;
  siblings: SpaceSibling[];
  /**
   * Every General-form change of this save (the identifier included). With 2+, the same
   * dialog also lists them — the user confirms the whole save once, never twice.
   */
  changes?: GeneralFieldChange[];
  container?: HTMLElement;
  theme?: 'light' | 'dark';
  /** Test seam; default `openConfirmDialog` (RFC-0205). */
  openDialog?: (params: ConfirmDialogParams) => Promise<string | null>;
}): Promise<IdentifierChangeScope> {
  if (!input.siblings || input.siblings.length === 0) return IDENTIFIER_SCOPE_ONE;
  const open = input.openDialog ?? openConfirmDialog;
  const choice = await open({
    title: IDENTIFIER_DIALOG_TITLE,
    message:
      (input.changes && input.changes.length > 1
        ? `${SAVE_CONFIRM_MANY_HEADER}\n${formatChangeLines(input.changes)}\n\n`
        : '') + buildIdentifierDialogMessage(input.from, input.to, input.siblings),
    buttons: [
      { label: IDENTIFIER_BTN_ONE, variant: 'secondary', value: IDENTIFIER_SCOPE_ONE },
      { label: IDENTIFIER_BTN_ALL, variant: 'primary', value: IDENTIFIER_SCOPE_ALL },
      { label: IDENTIFIER_BTN_CANCEL, variant: 'secondary', value: IDENTIFIER_SCOPE_CANCEL, autoFocus: true },
    ],
    width: 560,
    theme: input.theme,
    container: input.container,
  });
  if (choice === IDENTIFIER_SCOPE_ONE || choice === IDENTIFIER_SCOPE_ALL) return choice;
  return IDENTIFIER_SCOPE_CANCEL;
}

/** Shared id of the devices written by one "atualizar todos". */
export function newIdentifierBatchId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export interface SiblingWriteResult {
  sibling: SpaceSibling;
  ok: boolean;
  /** Payload actually sent (only when ok). */
  written?: Record<string, unknown>;
  error?: string;
}

/**
 * "Atualizar todos": one SERVER_SCOPE write per sibling TB id, sequential, result per id.
 * Never throws; a failed sibling keeps the old LUC (no rollback of the others).
 */
export async function writeIdentifierToSiblings(input: {
  siblings: SpaceSibling[];
  identifier: string;
  /** Writes the payload on that TB device; resolves ok/failed (throwing = failed). */
  save: (tbId: string, payload: Record<string, unknown>) => Promise<{ ok: boolean; written?: Record<string, unknown>; error?: unknown }>;
  /** Extra keys stamped on every write (e.g. `lastUpdatedTime`). */
  extra?: () => Record<string, unknown>;
}): Promise<SiblingWriteResult[]> {
  const results: SiblingWriteResult[] = [];
  for (const sibling of input.siblings) {
    const payload = { identifier: input.identifier, ...(input.extra?.() || {}) };
    try {
      const res = await input.save(sibling.tbId, payload);
      if (res?.ok) results.push({ sibling, ok: true, written: res.written ?? payload });
      else results.push({ sibling, ok: false, error: errorText(res?.error) });
    } catch (error) {
      results.push({ sibling, ok: false, error: errorText(error) });
    }
  }
  return results;
}

function errorText(error: unknown): string {
  if (!error) return 'erro';
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && 'message' in (error as Record<string, unknown>)) {
    return String((error as { message: unknown }).message);
  }
  return String(error);
}

/** Modal message for a partial "atualizar todos": the sensors that kept the old LUC. */
export function describeSiblingFailures(failed: SpaceSibling[], oldIdentifier: string): string {
  if (!failed.length) return '';
  const names = failed.map((s) => formatSiblingLine(s)).join(', ');
  return `LUC não atualizado em ${failed.length} sensor(es) — mantêm o LUC antigo "${oldIdentifier}": ${names}`;
}
