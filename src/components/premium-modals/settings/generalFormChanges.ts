/**
 * Settings modal, aba Geral — what the user changed in the form (extension of ED-1413).
 *
 * Single source of the rules shared by the "campo alterado" indicator, the save
 * confirmation (de → para) and the GCDR history entry (one per save):
 *   - a field changed when its normalized form value differs from the loaded one
 *     (label: upper-case `labelCase`; text: trimmed; numbers: as numbers);
 *   - an emptied field is NOT a change: `getFormData`/`extractAttributes` never write
 *     an empty value, so ThingsBoard keeps the old one;
 *   - the 8 power-limit inputs are one logical field (`instantaneousLimits`), valued as
 *     the persister writes it (`buildDevicePowerJson`: a blank input → null; all blank →
 *     nothing written).
 * Pure — no DOM — so the view, the controller and the tests share it.
 */

export type GeneralFieldKey =
  | 'label'
  | 'floor'
  | 'identifier'
  | 'abl'
  | 'contract'
  | 'segment'
  | 'activity'
  | 'offSetTemperature'
  | 'instantaneousLimits';

export const LIMIT_STATUSES = ['standby', 'normal', 'alert', 'failure'] as const;
export type LimitStatus = (typeof LIMIT_STATUSES)[number];

export interface LimitRange {
  down: number | null;
  up: number | null;
}
/** Power limits by device status, as written to ThingsBoard (`deviceMapInstaneousPower`). */
export type LimitsMap = Record<LimitStatus, LimitRange>;

/** Comparable values of the General form (absent / empty = '' or null). */
export interface GeneralFormValues {
  label: string;
  floor: string;
  identifier: string;
  abl: string;
  contract: string;
  segment: string;
  activity: string;
  offSetTemperature: number | null;
  instantaneousLimits: LimitsMap | null;
}

/** One confirmed change of the General form. `field` is also the GCDR G-2 field name. */
export interface GeneralFieldChange {
  field: GeneralFieldKey;
  /** pt-BR label shown in the dialog / annotation. */
  label: string;
  from: string | number | LimitsMap | null;
  to: string | number | LimitsMap;
}

/** Order of the fields in the dialog and in the GCDR entry (form order). */
export const GENERAL_FIELD_ORDER: readonly GeneralFieldKey[] = [
  'label',
  'floor',
  'identifier',
  'abl',
  'contract',
  'segment',
  'activity',
  'offSetTemperature',
  'instantaneousLimits',
];

export const GENERAL_FIELD_LABELS: Record<GeneralFieldKey, string> = {
  label: 'Etiqueta',
  floor: 'Andar / Localização',
  identifier: 'Identificador / LUC / SUC',
  abl: 'ABL',
  contract: 'Contrato',
  segment: 'Segmento',
  activity: 'Atividade',
  offSetTemperature: 'Offset de temperatura',
  instantaneousLimits: 'Limites de telemetria instantânea',
};

/** "Trocar <phrase> de X para Y?" — article + noun per field. */
export const GENERAL_FIELD_PHRASES: Record<GeneralFieldKey, string> = {
  label: 'a etiqueta',
  floor: 'o andar / localização',
  identifier: 'o identificador',
  abl: 'a ABL',
  contract: 'o contrato',
  segment: 'o segmento',
  activity: 'a atividade',
  offSetTemperature: 'o offset de temperatura',
  instantaneousLimits: 'os limites de telemetria instantânea',
};

export const LIMIT_STATUS_LABELS: Record<LimitStatus, string> = {
  standby: 'StandBy',
  normal: 'Normal',
  alert: 'Alerta',
  failure: 'Falha',
};

/** Form input names of one status' limits. */
export function limitInputNames(status: LimitStatus): { down: string; up: string } {
  return { down: `${status}LimitDownConsumption`, up: `${status}LimitUpConsumption` };
}

const TEXT_FIELDS = ['floor', 'identifier', 'abl', 'contract', 'segment', 'activity'] as const;
const OFFSET_MIN = -99.99;
const OFFSET_MAX = 99.99;

function text(value: unknown): string {
  return value === undefined || value === null ? '' : String(value).trim();
}

function num(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const n = typeof value === 'number' ? value : parseFloat(String(value));
  return Number.isFinite(n) ? n : null;
}

/** Limits as the persister writes them; null when no limit is filled (nothing is written). */
export function readLimits(source: Record<string, unknown>): LimitsMap | null {
  const map = {} as LimitsMap;
  let any = false;
  for (const status of LIMIT_STATUSES) {
    const names = limitInputNames(status);
    const range = { down: num(source[names.down]), up: num(source[names.up]) };
    if (range.down !== null || range.up !== null) any = true;
    map[status] = range;
  }
  return any ? map : null;
}

/**
 * Normalized values of the General form, from the loaded data (`populateForm`) or from
 * `getFormData()` — the same function for both, so the comparison is like for like.
 * `labelCase` = the modal's label normalization (upper-case for devices).
 */
export function readGeneralValues(
  source: Record<string, unknown>,
  labelCase: (value: unknown) => string = (v) => String(v ?? '')
): GeneralFormValues {
  const offset = num(source.offSetTemperature);
  const values = {
    label: text(labelCase(source.label ?? '')),
    offSetTemperature: offset !== null && offset >= OFFSET_MIN && offset <= OFFSET_MAX ? offset : null,
    instantaneousLimits: readLimits(source),
  } as GeneralFormValues;
  for (const key of TEXT_FIELDS) values[key] = text(source[key]);
  return values;
}

function sameRange(a: LimitRange | undefined, b: LimitRange | undefined): boolean {
  return (a?.down ?? null) === (b?.down ?? null) && (a?.up ?? null) === (b?.up ?? null);
}

/** Statuses whose limits differ (current must be written, i.e. non-null). */
export function changedLimitStatuses(from: LimitsMap | null, to: LimitsMap | null): LimitStatus[] {
  if (!to) return [];
  return LIMIT_STATUSES.filter((s) => !sameRange(from?.[s], to[s]));
}

/**
 * The fields the save would change in ThingsBoard, in form order. `labelFrom` = the label
 * exactly as ThingsBoard has it (the "de" of the change; comparison stays normalized).
 */
export function diffGeneralForm(
  loaded: GeneralFormValues,
  current: GeneralFormValues,
  opts: { labelFrom?: string } = {}
): GeneralFieldChange[] {
  const changes: GeneralFieldChange[] = [];
  for (const field of GENERAL_FIELD_ORDER) {
    const label = GENERAL_FIELD_LABELS[field];
    if (field === 'instantaneousLimits') {
      if (changedLimitStatuses(loaded.instantaneousLimits, current.instantaneousLimits).length > 0) {
        changes.push({ field, label, from: loaded.instantaneousLimits, to: current.instantaneousLimits! });
      }
      continue;
    }
    if (field === 'offSetTemperature') {
      const to = current.offSetTemperature;
      if (to !== null && to !== loaded.offSetTemperature) {
        changes.push({ field, label, from: loaded.offSetTemperature, to });
      }
      continue;
    }
    const to = current[field];
    if (!to || to === loaded[field]) continue; // emptied = not written = not a change
    const from = field === 'label' && opts.labelFrom !== undefined ? opts.labelFrom : loaded[field];
    changes.push({ field, label, from, to });
  }
  return changes;
}

/** Form input names to flag as "campo alterado" (each limit input on its own). */
export function changedInputNames(loaded: GeneralFormValues, current: GeneralFormValues): Set<string> {
  const names = new Set<string>();
  for (const change of diffGeneralForm(loaded, current)) {
    if (change.field !== 'instantaneousLimits') {
      names.add(change.field);
      continue;
    }
    const from = loaded.instantaneousLimits;
    const to = current.instantaneousLimits!;
    for (const status of changedLimitStatuses(from, to)) {
      const input = limitInputNames(status);
      if ((from?.[status]?.down ?? null) !== to[status].down) names.add(input.down);
      if ((from?.[status]?.up ?? null) !== to[status].up) names.add(input.up);
    }
  }
  return names;
}

// ─── Texts (dialog) ──────────────────────────────────────────────────────────

/** A value as shown in the dialog: "(sem etiqueta)" / "(vazio)" when empty. */
export function displayChangeValue(field: GeneralFieldKey, value: unknown): string {
  if (value === undefined || value === null || value === '') {
    return field === 'label' ? '(sem etiqueta)' : '(vazio)';
  }
  return String(value);
}

function rangeText(range: LimitRange | undefined | null): string {
  if (!range || (range.down === null && range.up === null)) return '(vazio)';
  return `${range.down ?? '—'}–${range.up ?? '—'} W`;
}

/** "Normal: 0–150 W → 0–200 W", one line per status that changed. */
export function formatLimitsChange(from: LimitsMap | null, to: LimitsMap | null): string[] {
  return changedLimitStatuses(from, to).map(
    (s) => `${LIMIT_STATUS_LABELS[s]}: ${rangeText(from?.[s])} → ${rangeText(to?.[s])}`
  );
}

/** Bullet lines of the changes: `• Etiqueta: "A" → "B"` (limits: one sub-line per status). */
export function formatChangeLines(changes: GeneralFieldChange[]): string {
  return changes
    .map((c) => {
      if (c.field === 'instantaneousLimits') {
        const sub = formatLimitsChange(c.from as LimitsMap | null, c.to as LimitsMap)
          .map((l) => `   ${l}`)
          .join('\n');
        return `• ${c.label}:\n${sub}`;
      }
      return `• ${c.label}: "${displayChangeValue(c.field, c.from)}" → "${displayChangeValue(c.field, c.to)}"`;
    })
    .join('\n');
}

export const SAVE_CONFIRM_TITLE_MANY = 'Confirmar alterações';
export const SAVE_CONFIRM_MANY_HEADER = 'Houve alterações nos seguintes campos:';
const HISTORY_NOTE_ONE = 'Essa alteração fica registrada no histórico do dispositivo.';
const HISTORY_NOTE_MANY = 'Essas alterações ficam registradas no histórico do dispositivo.';

/**
 * Title + plain-text message of the save confirmation (openConfirmDialog escapes it and
 * keeps the line breaks). 1 field: "Trocar <campo> de "A" para "B"?" (label: today's
 * text); 2+: the list of de → para.
 */
export function buildSaveConfirmation(changes: GeneralFieldChange[]): { title: string; message: string } {
  if (changes.length === 1) {
    const [c] = changes;
    if (c.field === 'instantaneousLimits') {
      const lines = formatLimitsChange(c.from as LimitsMap | null, c.to as LimitsMap).join('\n');
      return {
        title: `Alterar ${c.label.toLocaleLowerCase('pt-BR')}`,
        message: `Alterar ${GENERAL_FIELD_PHRASES[c.field]}?\n${lines}\n${HISTORY_NOTE_ONE}`,
      };
    }
    const title = c.field === 'label' ? 'Trocar etiqueta' : `Alterar ${c.label}`;
    return {
      title,
      message:
        `Trocar ${GENERAL_FIELD_PHRASES[c.field]} de "${displayChangeValue(c.field, c.from)}" ` +
        `para "${displayChangeValue(c.field, c.to)}"?\n${HISTORY_NOTE_ONE}`,
    };
  }
  return {
    title: SAVE_CONFIRM_TITLE_MANY,
    message: `${SAVE_CONFIRM_MANY_HEADER}\n${formatChangeLines(changes)}\n\nConfirmar as alterações?\n${HISTORY_NOTE_MANY}`,
  };
}
