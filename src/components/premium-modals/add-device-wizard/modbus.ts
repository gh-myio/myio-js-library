/**
 * RFC-0244 — endereço Modbus e slaveId (funções puras).
 *
 * O endereço vem do medidor INSTALADO e é digitado pelo operador; o wizard nunca atribui um.
 * O slaveId é lógico (id da linha na central) e é alocado pelo plano: max + 1 … + N, até 999.
 */

import type { PlanBlocker } from './types';

/** Piloto 3F_MEDIDOR (Modbus RTU): 1–247 (a confirmar — Q-14). */
export const ADDR_LOW_MIN = 1;
export const ADDR_LOW_MAX = 247;
/** Limite do DTO do GCDR. */
export const MAX_SLAVE_ID = 999;

export interface CentralSlave {
  id: number;
  name: string;
  addr_low: number;
  addr_high: number;
}

export interface AddressItem {
  itemKey: string;
  centralId: string;
  addrLow: number | null;
  addrHigh: number | null;
  /** Rótulo para mensagens ("Dispositivo 2 — LOJA X") */
  title?: string;
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Converte o que foi digitado em inteiro; '' / inválido → null. */
export function parseAddress(value: unknown): number | null {
  const s = String(value ?? '').trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

export function addrLowError(value: number | null): string | null {
  if (value === null || value === undefined) return 'Informe o endereço Modbus lido no medidor.';
  if (!isInt(value) || value < ADDR_LOW_MIN || value > ADDR_LOW_MAX) {
    return `addr_low fora da faixa: use ${ADDR_LOW_MIN} a ${ADDR_LOW_MAX}.`;
  }
  return null;
}

/** `allowed` = valores de addr_high já em uso na central; um barramento novo não é oferecido no piloto. */
export function addrHighError(value: number | null, allowed: number[] | undefined): string | null {
  if (value === null || value === undefined) return 'Escolha o addr_high do barramento.';
  if (!isInt(value) || value < 0) return 'addr_high inválido.';
  if (allowed && !allowed.includes(value)) {
    return `addr_high ${value} não está em uso nesta central (valores: ${allowed.join(', ') || 'nenhum'}).`;
  }
  return null;
}

/** Valores de addr_high em uso, do mais usado para o menos usado. */
export function addrHighOptionsFromSlaves(slaves: CentralSlave[]): Array<{ value: number; count: number }> {
  const counts = new Map<number, number>();
  (slaves || []).forEach((s) => {
    if (isInt(s?.addr_high)) counts.set(s.addr_high, (counts.get(s.addr_high) || 0) + 1);
  });
  return Array.from(counts.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value - b.value);
}

const pairKey = (centralId: string, low: number, high: number) => `${centralId}|${low}|${high}`;

/**
 * Faixas + unicidade do par (addr_low, addr_high): nenhum slave existente na central (`/api/state`)
 * e nenhum outro item do lote pode usar o mesmo par. Tudo vira blocker ANTES de qualquer escrita.
 */
export function validateAddresses(
  items: AddressItem[],
  slavesByCentral: Record<string, CentralSlave[] | undefined>
): PlanBlocker[] {
  const blockers: PlanBlocker[] = [];
  const seen = new Map<string, AddressItem>();
  items.forEach((item) => {
    const who = item.title ? `${item.title}: ` : '';
    const slaves = slavesByCentral[item.centralId];
    const lowErr = addrLowError(item.addrLow);
    if (lowErr) blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'addrLow', message: who + lowErr });
    const allowed = slaves ? addrHighOptionsFromSlaves(slaves).map((o) => o.value) : undefined;
    const highErr = addrHighError(item.addrHigh, allowed);
    if (highErr) blockers.push({ kind: 'fixable', itemKey: item.itemKey, field: 'addrHigh', message: who + highErr });
    if (lowErr || highErr || item.addrLow === null || item.addrHigh === null) return;

    const taken = (slaves || []).find((s) => s.addr_low === item.addrLow && s.addr_high === item.addrHigh);
    if (taken) {
      blockers.push({
        kind: 'fixable',
        itemKey: item.itemKey,
        field: 'addrLow',
        message: `${who}o endereço ${item.addrLow}/${item.addrHigh} já é usado na central por "${taken.name}" (slave ${taken.id}).`,
      });
    }
    const key = pairKey(item.centralId, item.addrLow, item.addrHigh);
    const other = seen.get(key);
    if (other) {
      blockers.push({
        kind: 'fixable',
        itemKey: item.itemKey,
        field: 'addrLow',
        message: `${who}o endereço ${item.addrLow}/${item.addrHigh} está repetido no lote${other.title ? ` (${other.title})` : ''}.`,
      });
    } else {
      seen.set(key, item);
    }
  });
  return blockers;
}

export interface SlaveAllocation {
  /** slaveId por item, na ordem recebida (só os que cabem) */
  ids: number[];
  /** Índice do primeiro item que NÃO cabe (max + N > 999); -1 = todos cabem */
  overflowIndex: number;
  max: number;
}

/**
 * `usedIds` = slaveIds usados no GCDR para a central + ids das linhas da central.
 * Aloca max + 1 … max + count; o que passar de 999 não é alocado.
 */
export function allocateSlaveIds(usedIds: Iterable<number>, count: number): SlaveAllocation {
  let max = 0;
  for (const id of usedIds) if (isInt(id) && id > max) max = id;
  const ids: number[] = [];
  let overflowIndex = -1;
  for (let i = 0; i < count; i++) {
    const id = max + 1 + i;
    if (id > MAX_SLAVE_ID) {
      overflowIndex = i;
      break;
    }
    ids.push(id);
  }
  return { ids, overflowIndex, max };
}

export function capacityBlocker(itemKey: string, title: string, centralName: string, max: number): PlanBlocker {
  return {
    kind: 'capacity',
    itemKey,
    message: `Capacidade esgotada na central ${centralName}: o maior slaveId em uso é ${max} e o limite é ${MAX_SLAVE_ID}. O primeiro item que não cabe é ${title}. Nada foi gravado.`,
  };
}
