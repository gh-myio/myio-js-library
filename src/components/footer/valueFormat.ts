/**
 * Measurement-aware value formatting for the selection dock — port of the v-5.2.0
 * `format<Domain>WithSettings` helpers, driven by the domain descriptor (`displayUnits` /
 * `displayDefault`) instead of one function per domain.
 */

import type { DomainDescriptor } from '../../types/domain/DomainDescriptor';

/** What the dock needs from a domain descriptor (every field optional). */
export type FooterDomainDescriptor = Partial<DomainDescriptor>;

/** One domain's entry of the customer's `measurementDisplaySettings`. */
export interface DomainMeasureSetting {
  unit?: string;
  decimalPlaces?: number;
  /** Keeps the chosen unit even where it would scale (RFC-0108 energy `forceUnit`). */
  forceUnit?: boolean;
}

/** `measurementDisplaySettings` (object or its JSON text) → the entry of one domain code. */
export function resolveMeasureSetting(settings: unknown, code: string): DomainMeasureSetting | null {
  let all: unknown = settings;
  if (typeof all === 'string') {
    try {
      all = JSON.parse(all);
    } catch {
      return null;
    }
  }
  const entry = (all as Record<string, unknown> | null | undefined)?.[code];
  return entry && typeof entry === 'object' ? (entry as DomainMeasureSetting) : null;
}

function formatNumberBR(value: number, decimals: number): string {
  const d = Math.min(6, Math.max(0, Math.floor(Number(decimals)) || 0));
  return value.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
}

/**
 * Value in the descriptor's base unit → text with unit, honouring the customer's choice.
 * Without `displayUnits` the base unit and the descriptor decimals are used.
 */
export function formatDomainMeasure(
  value: number | null | undefined,
  descriptor: FooterDomainDescriptor | null | undefined,
  setting?: DomainMeasureSetting | null
): string {
  const units = descriptor?.displayUnits || {};
  const fallback = descriptor?.displayDefault;
  const decimalsRaw = setting?.decimalPlaces ?? fallback?.decimalPlaces ?? descriptor?.decimalPlaces ?? 2;
  const decimals = Number.isFinite(Number(decimalsRaw)) ? Number(decimalsRaw) : 2;
  const n = Number(value);
  if (value === null || value === undefined || !Number.isFinite(n)) return 'Sem dados';

  let unit = units[String(setting?.unit ?? '')] || units[String(fallback?.unit ?? '')] || null;
  if (unit?.scaleTo && unit.scaleAt !== undefined && !setting?.forceUnit && n >= unit.scaleAt) {
    unit = units[unit.scaleTo] || unit;
  }
  if (!unit) {
    const text = formatNumberBR(n, decimals);
    return descriptor?.unit ? `${text} ${descriptor.unit}` : text;
  }
  const shown = n * (unit.factor ?? 1) + (unit.offset ?? 0);
  return `${formatNumberBR(shown, decimals)} ${unit.symbol}`;
}
