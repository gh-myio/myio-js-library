/**
 * ED-1517 — devices associated by the identifier (LUC / SUC) of a store / point.
 *
 * One space (store) may have several devices sharing the same identifier: a 3F meter,
 * one or more water meters, sometimes a temperature sensor. The registration data of the
 * General tab (label, floor, identifier, ABL, contract, segment, activity) belongs to the
 * point, so a save that changes any of them offers to apply the change on the others too:
 * ONE dialog with the de → para of every changed field, the associated devices (with their
 * current values) and three options — Cancelar / Apenas este / Aplicar em todos.
 *
 *  - associates = union of the space siblings on this dashboard (`findSpaceSiblings`, any
 *    domain) and the ThingsBoard commercial twin(s) (`findCommercialTwins`, same customer),
 *    de-duplicated by TB id, the open device excluded; resolved with the OLD identifier,
 *    before the write. Replaces the silent commercial sync of RFC-0243 O-11.
 *  - ABL / contrato / segmento / atividade only make sense for store meters (3F_MEDIDOR /
 *    HIDROMETRO): a temperature sensor receives label / floor / identifier only.
 *  - `writeChangesToAssociates`: per device, sequential, no rollback (as
 *    `writeIdentifierToSiblings`); the caller reports the failures.
 * Pure (no DOM) apart from the dialog seam, so the view, the controller and the tests share it.
 */

import { openConfirmDialog } from '../dialog';
import type { ConfirmDialogParams } from '../dialog/types';
import { isCommercialProfile, normalizeProfile, twinProfileOf, type CommercialTwin } from './commercialTwin';
import {
  displayChangeValue,
  formatChangeLines,
  GENERAL_FIELD_LABELS,
  GENERAL_FIELD_PHRASES,
  SAVE_CONFIRM_MANY_HEADER,
  SAVE_CONFIRM_TITLE_MANY,
  type GeneralFieldChange,
  type GeneralFieldKey,
} from './generalFormChanges';
import { formatSiblingLine, normalizeIdentifier, type SpaceSibling } from './spaceSiblings';

/** General-form fields of the point (applied to the associates). Offset / limits are per device. */
export const LUC_FIELDS = ['label', 'floor', 'identifier', 'abl', 'contract', 'segment', 'activity'] as const;
export type LucField = (typeof LUC_FIELDS)[number];

/** Only store meters (3F_MEDIDOR / HIDROMETRO) receive these. */
export const LUC_STORE_ONLY_FIELDS: readonly LucField[] = ['abl', 'contract', 'segment', 'activity'];

export type LucAssociateSource = 'sibling' | 'twin' | 'both';

/** One device associated by the identifier, with its current values (read before the dialog). */
export interface LucAssociate extends SpaceSibling {
  source: LucAssociateSource;
  /** Current value of each LUC field on this device ('' = empty). */
  current?: Partial<Record<LucField, string>>;
  /** Reading the current values failed: the dialog says so and the GCDR "from" is null. */
  currentFailed?: boolean;
}

/** "Cancelar" | "Apenas este" | "Aplicar em todos". */
export type LucScope = 'one' | 'all' | 'cancel';

export const LUC_SCOPE_ONE = 'one' as const;
export const LUC_SCOPE_ALL = 'all' as const;
export const LUC_SCOPE_CANCEL = 'cancel' as const;

export const LUC_BTN_CANCEL = 'Cancelar';
export const LUC_BTN_ONE = 'Apenas este';
export const LUC_BTN_ALL = 'Aplicar em todos';

/** Shown in the dialog when the current values of an associate could not be read. */
export const LUC_CURRENT_UNKNOWN = 'valor atual não carregado';

/** Default timeout of the current-values read of one associate. */
export const LUC_CURRENT_TIMEOUT_MS = 6000;

const LUC_FIELD_SET: ReadonlySet<string> = new Set(LUC_FIELDS);
const STORE_ONLY_SET: ReadonlySet<string> = new Set(LUC_STORE_ONLY_FIELDS);

export function isLucField(field: string): field is LucField {
  return LUC_FIELD_SET.has(field);
}

/** The changes that belong to the point (applied to the associates), in form order. */
export function lucChanges(changes: GeneralFieldChange[]): GeneralFieldChange[] {
  return (changes || []).filter((c) => isLucField(c.field));
}

/** The changes this associate receives: commercial fields only on store meters. */
export function fieldsForAssociate(
  associate: SpaceSibling,
  changes: GeneralFieldChange[]
): GeneralFieldChange[] {
  const store = isCommercialProfile(associate.deviceProfile);
  return lucChanges(changes).filter((c) => store || !STORE_ONLY_SET.has(c.field));
}

/** Associates that receive at least one of the changes. */
export function applicableAssociates<T extends SpaceSibling>(
  associates: T[],
  changes: GeneralFieldChange[]
): T[] {
  return (associates || []).filter((a) => fieldsForAssociate(a, changes).length > 0);
}

const DOMAIN_LABELS: Record<string, string> = {
  energy: 'Energia',
  water: 'Água',
  temperature: 'Temperatura',
};

function domainOfProfile(profile?: string | null): string | null {
  const p = normalizeProfile(profile);
  if (!p) return null;
  if (p.includes('HIDROMETRO')) return 'water';
  if (p.includes('TERMOSTATO')) return 'temperature';
  if (p === '3F_MEDIDOR') return 'energy';
  return null;
}

/** "Água" / "Energia" / "Temperatura" — else the device profile, else ''. */
export function domainLabel(associate: SpaceSibling): string {
  const domain =
    String(associate.domain || '').toLowerCase() || domainOfProfile(associate.deviceProfile) || '';
  return DOMAIN_LABELS[domain] || String(associate.deviceProfile || '').trim();
}

/**
 * Union of the dashboard siblings and the TB commercial twins: de-duplicated by TB id, the
 * open device excluded, siblings first (they carry domain / profile / gcdrDeviceId). A twin
 * is the opposite store profile of the open device and brings its commercial values.
 */
export function mergeAssociates(input: {
  deviceId: string;
  deviceProfile?: string | null;
  siblings?: SpaceSibling[] | null;
  twins?: CommercialTwin[] | null;
}): LucAssociate[] {
  const self = String(input.deviceId || '');
  const byId = new Map<string, LucAssociate>();
  for (const s of input.siblings || []) {
    const tbId = String(s?.tbId || '').trim();
    if (!tbId || tbId === self || byId.has(tbId)) continue;
    byId.set(tbId, { ...s, tbId, source: 'sibling' });
  }
  const twinProfile = twinProfileOf(input.deviceProfile);
  for (const t of input.twins || []) {
    const tbId = String(t?.id || '').trim();
    if (!tbId || tbId === self) continue;
    const current = { ...(t.attrs || {}) } as Partial<Record<LucField, string>>;
    const existing = byId.get(tbId);
    if (existing) {
      if (existing.source === 'sibling') existing.source = 'both';
      if (!existing.deviceProfile && twinProfile) existing.deviceProfile = twinProfile;
      existing.current = { ...current, ...(existing.current || {}) };
      continue;
    }
    byId.set(tbId, {
      tbId,
      name: t.name || '',
      label: t.label || t.name || '',
      deviceProfile: twinProfile || undefined,
      domain: domainOfProfile(twinProfile) || undefined,
      source: 'twin',
      current,
    });
  }
  return Array.from(byId.values());
}

/** Flat current values of a device: `label` (TB entity) + SERVER_SCOPE attributes. */
export type LucCurrentValues = Record<string, unknown>;

function asText(value: unknown): string {
  return value === undefined || value === null ? '' : String(value).trim();
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * The associated devices of an identifier, with their current values. No identifier → [].
 * The dashboard siblings and the TB twins are resolved in parallel — one failing side does
 * not drop the other; both failing → []. A device whose current values cannot be read
 * (error / timeout) is kept with `currentFailed`.
 */
export async function resolveLucAssociates(input: {
  deviceId: string;
  deviceProfile?: string | null;
  identifier: unknown;
  findSiblings: (identifier: string) => Promise<SpaceSibling[]>;
  findTwins?: (identifier: string) => Promise<CommercialTwin[]>;
  loadCurrent?: (tbId: string) => Promise<LucCurrentValues | null | undefined>;
  timeoutMs?: number;
}): Promise<LucAssociate[]> {
  const wanted = normalizeIdentifier(input.identifier);
  if (!wanted) return [];
  const identifier = String(input.identifier).trim();
  const [siblingsRes, twinsRes] = await Promise.allSettled([
    Promise.resolve().then(() => input.findSiblings(identifier)),
    Promise.resolve().then(() => (input.findTwins ? input.findTwins(identifier) : [])),
  ]);
  if (siblingsRes.status === 'rejected') {
    console.warn('[LucAssociates] ED-1517: irmãos do painel indisponíveis:', siblingsRes.reason);
  }
  if (twinsRes.status === 'rejected') {
    console.warn('[LucAssociates] ED-1517: busca do gêmeo no TB falhou:', twinsRes.reason);
  }
  const associates = mergeAssociates({
    deviceId: input.deviceId,
    deviceProfile: input.deviceProfile,
    siblings: siblingsRes.status === 'fulfilled' && Array.isArray(siblingsRes.value) ? siblingsRes.value : [],
    twins: twinsRes.status === 'fulfilled' && Array.isArray(twinsRes.value) ? twinsRes.value : [],
  });
  if (!input.loadCurrent || associates.length === 0) return associates;

  const load = input.loadCurrent;
  const ms = input.timeoutMs ?? LUC_CURRENT_TIMEOUT_MS;
  await Promise.all(
    associates.map(async (a) => {
      let values: LucCurrentValues | null | undefined;
      try {
        values = await withTimeout(
          Promise.resolve().then(() => load(a.tbId)),
          ms
        );
      } catch (error) {
        console.warn('[LucAssociates] ED-1517: leitura dos valores atuais falhou:', a.tbId, error);
        values = undefined;
      }
      if (!values) {
        a.currentFailed = true;
        return;
      }
      const current: Partial<Record<LucField, string>> = {};
      for (const field of LUC_FIELDS) current[field] = asText(values[field]);
      a.current = current;
      if (!a.gcdrDeviceId && values.gcdrDeviceId) a.gcdrDeviceId = String(values.gcdrDeviceId);
      if (current.label) a.label = current.label;
    })
  );
  return associates;
}

// ─── Dialog ──────────────────────────────────────────────────────────────────

/** "  Etiqueta atual: "HID A" · Andar / Localização atual: "(vazio)"" for the fields it receives. */
function currentLine(associate: LucAssociate, fields: GeneralFieldChange[]): string {
  const shown = fields.filter((c) => c.field !== 'identifier'); // same LUC by definition
  if (shown.length === 0) return '';
  if (associate.currentFailed || !associate.current) return `   (${LUC_CURRENT_UNKNOWN})`;
  const parts = shown.map(
    (c) =>
      `${GENERAL_FIELD_LABELS[c.field]} atual: "${displayChangeValue(c.field, associate.current?.[c.field as LucField])}"`
  );
  return `   ${parts.join(' · ')}`;
}

function joinPt(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

/**
 * Title + plain-text message of the dialog (openConfirmDialog escapes it and keeps the line
 * breaks): the de → para (ED-1515 format), the associated devices with domain and current
 * values, what does not apply, and the overwrite warning.
 */
export function buildAssociatesDialog(input: {
  changes: GeneralFieldChange[];
  identifier: string;
  associates: LucAssociate[];
}): { title: string; message: string } {
  const { changes, associates } = input;
  const luc = lucChanges(changes);
  const n = associates.length;

  let head: string;
  let title: string;
  if (changes.length === 1) {
    const [c] = changes;
    title = c.field === 'label' ? 'Trocar etiqueta' : `Alterar ${c.label}`;
    head =
      `Você está trocando ${GENERAL_FIELD_PHRASES[c.field]} de "${displayChangeValue(c.field, c.from)}" ` +
      `para "${displayChangeValue(c.field, c.to)}".`;
  } else {
    title = SAVE_CONFIRM_TITLE_MANY;
    head = `${SAVE_CONFIRM_MANY_HEADER}\n${formatChangeLines(changes)}`;
  }

  const lines: string[] = [];
  for (const a of associates) {
    const fields = fieldsForAssociate(a, luc);
    const domain = domainLabel(a);
    lines.push(`• ${formatSiblingLine(a)}${domain ? ` (${domain})` : ''}`);
    const current = currentLine(a, fields);
    if (current) lines.push(current);
    const skipped = luc.filter((c) => !fields.includes(c)).map((c) => c.label);
    if (skipped.length > 0) lines.push(`   Não recebe: ${joinPt(skipped)} (só lojas)`);
  }

  const local = changes.filter((c) => !isLucField(c.field)).map((c) => c.label);
  const localNote =
    local.length > 0
      ? `\n${joinPt(local)} ${local.length === 1 ? 'vale' : 'valem'} só para este dispositivo.`
      : '';

  const what = luc.length === 1 ? 'a alteração' : 'as alterações';
  const where = n === 1 ? 'nesse dispositivo' : 'nesses dispositivos';
  const whose = n === 1 ? 'dele' : 'deles';
  const message =
    `${head}\n\n` +
    `Este identificador (LUC "${input.identifier}") tem ${n === 1 ? 'outro dispositivo associado' : `outros ${n} dispositivos associados`}:\n` +
    `${lines.join('\n')}\n` +
    `${localNote}\n` +
    `Deseja aplicar ${what} também ${where}? "${LUC_BTN_ALL}" sobrescreve o valor atual ${whose}; ` +
    `"${LUC_BTN_ONE}" grava só no dispositivo aberto.\n` +
    `Cada dispositivo alterado fica com o registro no histórico.`;
  return { title, message };
}

/**
 * Asks Cancelar / Apenas este / Aplicar em todos. "Apenas este" has the initial focus (the
 * safe, easy path); "Aplicar em todos" needs an explicit click. Dismissal (Esc / × /
 * backdrop) = cancel.
 */
export async function confirmAssociatesChange(input: {
  changes: GeneralFieldChange[];
  identifier: string;
  associates: LucAssociate[];
  container?: HTMLElement;
  theme?: 'light' | 'dark';
  /** Test seam; default `openConfirmDialog` (RFC-0205). */
  openDialog?: (params: ConfirmDialogParams) => Promise<string | null>;
}): Promise<LucScope> {
  const open = input.openDialog ?? openConfirmDialog;
  const { title, message } = buildAssociatesDialog(input);
  const choice = await open({
    title,
    message,
    buttons: [
      { label: LUC_BTN_CANCEL, variant: 'secondary', value: LUC_SCOPE_CANCEL },
      { label: LUC_BTN_ONE, variant: 'primary', value: LUC_SCOPE_ONE, autoFocus: true },
      { label: LUC_BTN_ALL, variant: 'secondary', value: LUC_SCOPE_ALL },
    ],
    width: 600,
    theme: input.theme,
    container: input.container,
  });
  if (choice === LUC_SCOPE_ONE || choice === LUC_SCOPE_ALL) return choice;
  return LUC_SCOPE_CANCEL;
}

// ─── Write ───────────────────────────────────────────────────────────────────

export interface AssociateWriteResult {
  associate: LucAssociate;
  /** The changes this device was asked to receive. */
  attempted: GeneralFieldChange[];
  /** The changes that reached ThingsBoard (`from` = this device's current value). */
  written: GeneralFieldChange[];
  /** Fields whose write failed. */
  failed: GeneralFieldKey[];
  /** Label actually sent (sanitized by the persister), when written. */
  label?: string;
  /** SERVER_SCOPE payload actually sent, when written. */
  attributes?: Record<string, unknown>;
  error?: string;
}

type SaveOutcome = { ok: boolean; error?: unknown };

/**
 * "Aplicar em todos": per associate (sequential), the label through the TB entity and the
 * other fields in ONE SERVER_SCOPE write (+ `extra`, e.g. `lastUpdatedTime`). Result per
 * device; a failure never undoes the others (no rollback). Never throws.
 */
export async function writeChangesToAssociates(input: {
  associates: LucAssociate[];
  changes: GeneralFieldChange[];
  saveLabel: (tbId: string, label: string) => Promise<SaveOutcome & { written?: { label?: string } }>;
  saveAttributes: (
    tbId: string,
    payload: Record<string, unknown>
  ) => Promise<SaveOutcome & { written?: Record<string, unknown>; failedKeys?: string[] }>;
  extra?: () => Record<string, unknown>;
}): Promise<AssociateWriteResult[]> {
  const results: AssociateWriteResult[] = [];
  for (const associate of input.associates) {
    const attempted = fieldsForAssociate(associate, input.changes);
    if (attempted.length === 0) continue;
    const withFrom = (c: GeneralFieldChange): GeneralFieldChange => ({
      ...c,
      from:
        associate.currentFailed || !associate.current ? null : (associate.current[c.field as LucField] ?? ''),
    });
    const result: AssociateWriteResult = { associate, attempted, written: [], failed: [] };
    const errors: string[] = [];

    const labelChange = attempted.find((c) => c.field === 'label');
    if (labelChange) {
      try {
        const res = await input.saveLabel(associate.tbId, String(labelChange.to));
        if (res?.ok) {
          result.label = res.written?.label ?? String(labelChange.to).trim();
          result.written.push({ ...withFrom(labelChange), to: result.label });
        } else {
          result.failed.push('label');
          errors.push(errorText(res?.error));
        }
      } catch (error) {
        result.failed.push('label');
        errors.push(errorText(error));
      }
    }

    const attrChanges = attempted.filter((c) => c.field !== 'label');
    if (attrChanges.length > 0) {
      const payload: Record<string, unknown> = {};
      for (const c of attrChanges) payload[c.field] = c.to;
      Object.assign(payload, input.extra?.() || {});
      try {
        const res = await input.saveAttributes(associate.tbId, payload);
        if (res?.ok) {
          result.attributes = res.written ?? payload;
          for (const c of attrChanges) result.written.push(withFrom(c));
        } else {
          const failedKeys = new Set(res?.failedKeys ?? Object.keys(payload));
          for (const c of attrChanges) {
            if (failedKeys.has(c.field)) result.failed.push(c.field);
            else result.written.push(withFrom(c));
          }
          errors.push(errorText(res?.error));
        }
      } catch (error) {
        for (const c of attrChanges) result.failed.push(c.field);
        errors.push(errorText(error));
      }
    }

    if (errors.length > 0) result.error = errors.join('; ');
    results.push(result);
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

/** "Não aplicado em 1 dispositivo: HIDRÔMETRO X – HID-1 (Etiqueta, Andar / Localização)". */
export function describeAssociateFailures(results: AssociateWriteResult[]): string {
  const failed = (results || []).filter((r) => r.failed.length > 0);
  if (failed.length === 0) return '';
  const items = failed.map(
    (r) => `${formatSiblingLine(r.associate)} (${r.failed.map((f) => GENERAL_FIELD_LABELS[f]).join(', ')})`
  );
  const count = failed.length === 1 ? '1 dispositivo' : `${failed.length} dispositivos`;
  return `Alteração não aplicada em ${count} do mesmo LUC: ${items.join('; ')}`;
}
