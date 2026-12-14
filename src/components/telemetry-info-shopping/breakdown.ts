/**
 * Info-panel breakdown for the agnostic (tree columns) mode — port of the v-5.2.0
 * TELEMETRY_INFO arithmetic (residual, percentage base, ±2 % validation, group filter),
 * without any group name: the rule comes from the domain descriptor (`breakdown`) and is
 * bound to the tree columns by `deviceProfile`.
 *
 * Pure functions, no DOM.
 */

import type { DomainBreakdownRule } from '../../types/domain/DomainDescriptor';

/** Key of the synthetic residual entry (never a tree column key). */
export const INFO_RESIDUAL_KEY = '__residual__';

/** Default tolerance of the reference × parts validation (v-5.2.0: 2 %). */
export const INFO_DEFAULT_TOLERANCE = 0.02;

export interface InfoBreakdownColumn {
  key: string;
  label: string;
  /** deviceProfiles (upper-case) the tree maps to this column. */
  profiles?: string[];
}

/** The descriptor rule bound to one domain's columns. */
export interface InfoBreakdown {
  /** Column that measures the whole (100 % reference); the others are its parts. */
  referenceKey: string;
  /** Residual entry (reference − Σ parts); absent when the descriptor declares no label. */
  residual: { key: string; label: string; icon: string } | null;
  /** Fraction of the reference the parts may exceed it by before the panel flags it. */
  tolerance: number;
}

export type InfoGroupFilter = Record<string, boolean>;

export interface InfoBreakdownEntry {
  key: string;
  label: string;
  role: 'reference' | 'part' | 'residual';
  total: number;
  /** Share of the base, 0–100; `null` when the entry is filtered out or has no base. */
  perc: number | null;
  active: boolean;
  count: number;
}

export interface InfoBreakdownResult {
  entries: InfoBreakdownEntry[];
  /** Total of the reference column; `null` when the domain has no reference rule. */
  referenceTotal: number | null;
  /** Σ of every part column, whatever the filter. */
  partsTotal: number;
  /** What the "Total" card shows and the base of every percentage: Σ active parts (+ residual). */
  activeTotal: number;
  /** Reference − Σ parts before clamping (negative = parts above the reference). */
  residualRaw: number | null;
  /** The residual only holds while every group is active. */
  residualValid: boolean;
  allActive: boolean;
  /**
   * - `none`: no reference rule, or the reference has no value yet;
   * - `ok`: parts within the reference (+ tolerance);
   * - `over`: parts exceed the reference by more than the tolerance.
   */
  validation: 'none' | 'ok' | 'over';
  /** Parts − reference when `validation === 'over'`, else 0. */
  excess: number;
}

function up(s: unknown): string {
  return String(s ?? '').trim().toUpperCase();
}

/**
 * Binds the descriptor's breakdown rule to the domain's tree columns: the reference column is
 * the first one whose profiles include a `referenceProfiles` entry. Returns `null` when the
 * descriptor has no rule, no column matches, or the domain has a single column (no parts).
 */
export function resolveInfoBreakdown(
  columns: InfoBreakdownColumn[] | null | undefined,
  rule: DomainBreakdownRule | null | undefined
): InfoBreakdown | null {
  const cols = columns || [];
  const wanted = (rule?.referenceProfiles || []).map(up).filter(Boolean);
  if (!wanted.length || cols.length < 2) return null;
  const reference = cols.find((c) => (c.profiles || []).some((p) => wanted.includes(up(p))));
  if (!reference) return null;
  const tolerance = Number(rule?.tolerance);
  return {
    referenceKey: reference.key,
    residual: rule?.residualLabel
      ? { key: INFO_RESIDUAL_KEY, label: rule.residualLabel, icon: rule.residualIcon || '❓' }
      : null,
    tolerance: Number.isFinite(tolerance) && tolerance >= 0 ? tolerance : INFO_DEFAULT_TOLERANCE,
  };
}

/**
 * Totals, shares and validation for the info panel.
 *
 * With a rule (v-5.2.0 semantics): residual = max(0, reference − Σ parts); the percentage base
 * is Σ active parts + residual (the residual only counts while every group is active); the
 * reference itself is always 100 %. Without a rule: plain shares of Σ active columns.
 */
export function computeInfoBreakdown(
  columns: InfoBreakdownColumn[] | null | undefined,
  summary: Record<string, { total?: number; count?: number } | undefined> | null | undefined,
  breakdown?: InfoBreakdown | null,
  groupFilter?: InfoGroupFilter | null
): InfoBreakdownResult {
  const cols = columns || [];
  const totalOf = (key: string) => {
    const n = Number(summary?.[key]?.total);
    return Number.isFinite(n) ? n : 0;
  };
  const countOf = (key: string) => Number(summary?.[key]?.count) || 0;
  const isActive = (key: string) => groupFilter?.[key] !== false;

  const refKey = breakdown && cols.some((c) => c.key === breakdown.referenceKey) ? breakdown.referenceKey : null;
  const parts = cols.filter((c) => c.key !== refKey);
  const allActive = cols.every((c) => isActive(c.key));
  const partsTotal = parts.reduce((s, c) => s + totalOf(c.key), 0);
  const activeParts = parts.reduce((s, c) => s + (isActive(c.key) ? totalOf(c.key) : 0), 0);

  const referenceTotal = refKey ? totalOf(refKey) : null;
  const hasReference = referenceTotal !== null && referenceTotal > 0;
  const residualRaw = hasReference ? (referenceTotal as number) - partsTotal : null;
  const residual = breakdown?.residual && refKey ? breakdown.residual : null;
  const residualTotal = residual && residualRaw !== null ? Math.max(0, residualRaw) : 0;
  const activeTotal = activeParts + (allActive ? residualTotal : 0);
  const share = (v: number) => (activeTotal > 0 ? (v / activeTotal) * 100 : 0);

  const entries: InfoBreakdownEntry[] = cols.map((c) => {
    const total = totalOf(c.key);
    const active = isActive(c.key);
    if (c.key === refKey) {
      return { key: c.key, label: c.label, role: 'reference', total, perc: active ? 100 : null, active, count: countOf(c.key) };
    }
    return { key: c.key, label: c.label, role: 'part', total, perc: active ? share(total) : null, active, count: countOf(c.key) };
  });
  if (residual) {
    entries.push({
      key: residual.key,
      label: residual.label,
      role: 'residual',
      total: residualTotal,
      perc: allActive ? share(residualTotal) : null,
      active: allActive,
      count: 0,
    });
  }

  let validation: InfoBreakdownResult['validation'] = 'none';
  let excess = 0;
  if (hasReference && breakdown) {
    const over = partsTotal - (referenceTotal as number);
    if (over > (referenceTotal as number) * breakdown.tolerance) {
      validation = 'over';
      excess = over;
    } else {
      validation = 'ok';
    }
  }

  return {
    entries,
    referenceTotal,
    partsTotal,
    activeTotal,
    residualRaw,
    residualValid: allActive,
    allActive,
    validation,
    excess,
  };
}
