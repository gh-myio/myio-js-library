/**
 * RFC-0244 — regras puras de nome de device/asset, portadas do Pre-Setup 2.0 (Next.js).
 *
 * KEEP IN SYNC com `data-ingestion-prod.git/packages/presetup-nextjs/src/lib/naming-rules.ts`
 * (`TYPE_PREFIX_MAP`, `typePrefixFor`, `applyCustomerPrefix`, `assetLocalToken`) e
 * `lib/utils.ts` (`generateDeviceNameWithPrefix`, regra do sufixo `_2`/`_3`). O Pre-Setup já consome
 * a biblioteca; quando ele passar a importar daqui, esta cópia vira a fonte única.
 */

/** Prefixo de tipo no nome do device (ex.: `3F_MEDIDOR` → "3F"). */
export const TYPE_PREFIX_MAP: Record<string, string> = {
  COMPRESSOR: '3F COMP.',
  VENTILADOR: '3F VENT.',
  SELETOR_AUTO_MANUAL: 'S_AUTO_MANUAL.',
  TERMOSTATO: 'TEMP.',
  '3F_MEDIDOR': '3F',
  MOTOR: '3F MOTR.',
  ESCADA_ROLANTE: '3F ESRL.',
  ELEVADOR: '3F ELEV.',
  CHILLER: '3F CHILLER',
  TRANSFORMADOR: '3F TRAFO',
  TRAFO: '3F TRAFO',
  ENTRADA: '3F ENTRADA',
  HIDROMETRO: 'HIDR.',
  SOLENOIDE: 'ABFE.',
  CONTROLE_REMOTO: 'AC',
  CAIXA_D_AGUA: 'SCD',
  CONTROLE_AUTOMACAO: 'GW_AUTO.',
  SW_ILUMINACAO: 'SW',
  SW_COMPRESSOR: 'SW',
  SW_GERADOR: 'SW',
  SW_REDE: 'SW',
  SWITCH: 'SW',
  REPETIDOR_RM: 'RM',
};

/** Prefixo registrado do tipo, ou "DEV." como default. */
export function typePrefixFor(deviceType: string | undefined): string {
  return TYPE_PREFIX_MAP[deviceType || ''] || 'DEV.';
}

/** `customer.metadata.namePrefix` válido: 2–10 caracteres, A–Z e 0–9. */
export const NAME_PREFIX_PATTERN = /^[A-Z0-9]{2,10}$/;

export function isValidNamePrefix(prefix: unknown): prefix is string {
  return typeof prefix === 'string' && NAME_PREFIX_PATTERN.test(prefix);
}

/**
 * Regra 2 do Pre-Setup: `<namePrefix>_<token>` (ex.: "SMG" + "L501" → "SMG_L501").
 * Sem prefixo devolve só o token; sem token, só o prefixo.
 */
export function applyCustomerPrefix(namePrefix: string | null | undefined, token: string | null | undefined): string {
  const prefix = String(namePrefix || '').trim();
  const tok = String(token || '').trim();
  if (!prefix) return tok;
  if (!tok) return prefix;
  return `${prefix}_${tok}`;
}

/**
 * Token do asset usado em nomes: remove o prefixo "ASSET ", tira acentos e troca espaços por "_".
 * Ex.: "ASSET QGBT ADM Iluminação" → "QGBT_ADM_Iluminacao". (Não altera a caixa.)
 */
export function assetLocalToken(assetName: string | undefined | null): string {
  return String(assetName || '')
    .replace(/^ASSET\s+/i, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .replace(/\s+/g, '_');
}

/**
 * Sufixo de colisão: o primeiro device fica sem sufixo; os seguintes viram `base_2`, `base_3`…
 * `taken` = nomes já existentes (tenant do TB) + nomes reservados por itens anteriores do lote.
 * A comparação ignora caixa e espaços nas pontas.
 */
export function nextNameSuffix(base: string, taken: Iterable<string>): string {
  const norm = (s: string) => String(s || '').trim().toUpperCase();
  const set = new Set<string>();
  for (const t of taken) set.add(norm(t));
  if (!set.has(norm(base))) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}_${n}`;
    if (!set.has(norm(candidate))) return candidate;
  }
}
