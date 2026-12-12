/**
 * RFC-0244 — nomes do wizard (funções puras). O nome é somente leitura: PRELIMINAR na Revisão,
 * CONGELADO no plano aceito.
 */

import {
  applyCustomerPrefix,
  assetLocalToken,
  isValidNamePrefix,
  nextNameSuffix,
  typePrefixFor,
} from '../../../utils/naming/deviceNaming';
import type { AddDeviceWizardContext, IdentifierCandidate, WizardAsset } from './types';

export { nextNameSuffix, isValidNamePrefix };

export const WIZARD_DEVICE_PROFILE = '3F_MEDIDOR' as const;

/** Identificador / LUC / SUC: maiúsculas, máx. 20. */
export const IDENTIFIER_PATTERN = /^[A-Z0-9][A-Z0-9._\-/]*$/;
export const IDENTIFIER_MAX = 20;
export const LABEL_MAX = 255;

export function normalizeIdentifier(value: unknown): string {
  return String(value ?? '').trim().toUpperCase().slice(0, IDENTIFIER_MAX);
}

export function normalizeLabel(value: unknown): string {
  return String(value ?? '').toUpperCase().slice(0, LABEL_MAX);
}

/** null = válido; senão a mensagem inline. */
export function identifierError(value: string): string | null {
  const v = String(value || '').trim();
  if (!v) return 'Informe o identificador (LUC / SUC).';
  if (v.length > IDENTIFIER_MAX) return `O identificador aceita no máximo ${IDENTIFIER_MAX} caracteres.`;
  if (!IDENTIFIER_PATTERN.test(v)) return 'Use letras maiúsculas, números e . _ - / (começando por letra ou número).';
  return null;
}

export function namePrefixError(value: string): string | null {
  if (!String(value || '').trim()) return 'Informe o prefixo do cliente.';
  if (!isValidNamePrefix(value)) return 'Prefixo inválido: 2 a 10 caracteres, só letras maiúsculas e números.';
  return null;
}

/** Nome do asset novo: `<namePrefix>_<IDENTIFIER>` (ex.: SMG_L501). */
export function assetNameFor(namePrefix: string, identifier: string): string {
  return applyCustomerPrefix(namePrefix, normalizeIdentifier(identifier));
}

/** Token normalizado do asset: sem acentos, espaços → `_`, maiúsculas. */
export function assetNameToken(assetName: string): string {
  return assetLocalToken(assetName).toUpperCase();
}

export type DeviceNameOrigin = 'prefix' | 'assetToken';

export interface DeviceNameBase {
  base: string;
  origin: DeviceNameOrigin;
}

export const ASSET_TOKEN_ORIGIN_LABEL = 'nome do asset (cliente sem prefixo)';

/**
 * Base do nome do device (sem o sufixo `_n`):
 * 1. customer com prefixo ⇒ `<tipo> <namePrefix>_<IDENTIFIER>` (ex.: "3F SMG_L501");
 * 2. sem prefixo (só asset existente) ⇒ `<tipo> <TOKEN_DO_ASSET>` (ex.: "3F LOJA_112_OUTBACK").
 * null = não dá para montar (falta identificador, ou asset novo sem prefixo).
 */
export function deviceNameFor(params: {
  deviceProfile?: string;
  namePrefix: string | null | undefined;
  identifier: string;
  asset: { mode: 'existing' | 'new'; name: string } | null;
}): DeviceNameBase | null {
  const type = typePrefixFor(params.deviceProfile || WIZARD_DEVICE_PROFILE);
  const prefix = String(params.namePrefix || '').trim();
  const identifier = normalizeIdentifier(params.identifier);
  if (prefix) {
    if (!identifier) return null;
    return { base: `${type} ${applyCustomerPrefix(prefix, identifier)}`, origin: 'prefix' };
  }
  if (params.asset?.mode === 'existing') {
    const token = assetNameToken(params.asset.name);
    if (!token) return null;
    return { base: `${type} ${token}`, origin: 'assetToken' };
  }
  return null;
}

// ── Assets ────────────────────────────────────────────────────────────────────

/** Assets técnicos fora da lista: `DevicesSemAsset*`, `*_DEVICES_MANUAIS`, assets de gateway. */
export function isTechnicalAsset(name: string): boolean {
  const n = String(name || '').trim();
  if (!n) return true;
  if (/^DevicesSemAsset/i.test(n)) return true;
  if (/_DEVICES_MANUAIS$/i.test(n)) return true;
  if (/gateway/i.test(n)) return true;
  return false;
}

/** Valores distintos de identificador de um asset, na ordem devices → assetName → luc. */
export function distinctCandidateValues(candidates: IdentifierCandidate[]): string[] {
  const out: string[] = [];
  (candidates || []).forEach((c) => {
    const v = normalizeIdentifier(c?.value);
    if (v && !out.includes(v)) out.push(v);
  });
  return out;
}

const ORIGIN_TEXT: Record<IdentifierCandidate['origin'], (count?: number) => string> = {
  devices: (count) => `de ${count ?? 1} ${count === 1 || count == null ? 'medidor existente' : 'medidores existentes'}`,
  assetName: () => 'do nome do asset',
  luc: () => 'do LUC do asset no GCDR',
};

/** "L501 — de 1 medidor existente" */
export function candidateLabel(c: IdentifierCandidate): string {
  return `${normalizeIdentifier(c.value)} — ${ORIGIN_TEXT[c.origin](c.count)}`;
}

export const IDENTIFIER_ORIGIN_LABEL: Record<string, string> = {
  devices: 'medidores do asset',
  assetName: 'nome do asset',
  luc: 'LUC do asset',
  typed: 'digitado',
  new: 'asset novo',
};

/** O identificador escolhido já é o LUC de OUTRO asset do mesmo customer? (aviso + reconfirmação) */
export function identifierUsedByOtherAsset(
  context: Pick<AddDeviceWizardContext, 'assets'>,
  assetTbId: string | undefined,
  identifier: string
): WizardAsset | null {
  const id = normalizeIdentifier(identifier);
  if (!id) return null;
  return (
    (context.assets || []).find(
      (a) => a.tbId !== assetTbId && distinctCandidateValues(a.identifierCandidates).includes(id)
    ) || null
  );
}

/** Asset do customer com este nome (para "Usar o asset existente SMG_L501"). */
export function findOwnAssetByName(context: Pick<AddDeviceWizardContext, 'assets'>, name: string): WizardAsset | null {
  const n = String(name || '').trim().toUpperCase();
  if (!n) return null;
  return (context.assets || []).find((a) => String(a.name || '').trim().toUpperCase() === n) || null;
}
