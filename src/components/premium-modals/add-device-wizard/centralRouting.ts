/**
 * RFC-0244 — roteamento da central (função pura). Precedência fixada na rev. 2:
 *
 * | # | Situação                                         | Resultado                         |
 * |---|--------------------------------------------------|-----------------------------------|
 * | 1 | 0 centrais                                       | blocker                           |
 * | 2 | exatamente 1 central (qualquer papel)            | pré-selecionada, etapa pulada     |
 * | 3 | ≥2 e exatamente uma com o papel do grupo         | essa, etapa pulada                |
 * | 4 | ≥2, qualquer outro caso                          | escolha explícita                 |
 *
 * Uma central de papel desconhecido NUNCA é escolhida por eliminação.
 */

import type { CentralRole, WizardCentral } from './types';

export const NO_CENTRAL_MESSAGE = 'Nenhuma central do customer no GCDR.';

export type PickCentralResult =
  | { kind: 'blocker'; message: string }
  | { kind: 'auto'; central: WizardCentral; reason: 'single' | 'role' }
  | { kind: 'choose'; centrals: WizardCentral[] };

export function pickCentral(params: { group: CentralRole; centrals: WizardCentral[] }): PickCentralResult {
  const centrals = Array.isArray(params.centrals) ? params.centrals.filter((c) => c && c.id) : [];
  if (centrals.length === 0) return { kind: 'blocker', message: NO_CENTRAL_MESSAGE };
  if (centrals.length === 1) return { kind: 'auto', central: centrals[0], reason: 'single' };
  const withRole = centrals.filter((c) => c.role === params.group);
  if (withRole.length === 1) return { kind: 'auto', central: withRole[0], reason: 'role' };
  return { kind: 'choose', centrals };
}

/** uuid curto para a lista de escolha (primeiro bloco). */
export function shortCentralId(id: string): string {
  return String(id || '').split('-')[0].slice(0, 8);
}

export function centralRoleLabel(role: CentralRole | null | undefined): string {
  if (role === 'lojas') return 'lojas';
  if (role === 'entrada') return 'entrada';
  return 'sem papel';
}
