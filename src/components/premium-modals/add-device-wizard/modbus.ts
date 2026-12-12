/**
 * RFC-0244 — slaveId e endereço Modbus (funções puras).
 *
 * Decisão de 2026-12-12 (Rodrigo), que substitui a seção "Modbus address and slaveId" da RFC:
 * o operador NUNCA digita o endereço. O plano aloca o slaveId (sequencial por central, max + 1 … + N)
 * e o endereço `(addr_low, addr_high)` é DERIVADO do slaveId por `modbusAddressFor` — a única função
 * que conhece a regra. O instalador configura o medidor com o endereço do plano definitivo.
 *
 * Regra (a mesma fórmula do Pre-Setup, `presetup-nextjs/src/lib/utils.ts`; teto 253 confirmado pelo
 * time do Ingestion em 2026-12-12):
 *   addr_low  = ((slaveId - 1) % 253) + 1
 *   addr_high = 248 + floor((slaveId - 1) / 253)
 *   253 → 253/248 · 254 → 1/249 · 506 → 253/249
 * O Pre-Setup não para em 249 (507 → 1/250). O limite em 249 — slaveId 506 — é regra do dono do
 * produto (Rodrigo): se a central aceita addr_high acima de 249 não está confirmado em lugar nenhum.
 *
 * Centrais reais têm slaves FORA da fórmula (endereço digitado, importação por CSV, `slaveId = addr_low`)
 * e slaves virtuais em 249 (ex.: "MQTT Sync" em 200/249). Por isso o par calculado é sempre conferido
 * contra o `/api/state`: em colisão o plano PULA para o próximo slaveId cujo par esteja livre.
 */

import type { PlanBlocker } from './types';

/** Teto do `addr_low` em cada bloco (confirmado: 253). */
export const MODBUS_ADDR_LOW_CEIL = 253;
/** `addr_high` do primeiro bloco de slaveIds. */
export const MODBUS_ADDR_HIGH_FIRST = 248;
/** `addr_high` do segundo (e ÚLTIMO) bloco — regra do dono do produto, não imposta pelo Pre-Setup. */
export const MODBUS_ADDR_HIGH_SECOND = 249;
/** Limite da regra de endereço: dois blocos de CEIL slaves. */
export const MODBUS_MAX_SLAVE_ID = 2 * MODBUS_ADDR_LOW_CEIL;
/** Limite do DTO do GCDR (`slaveId ≤ 999`). */
export const GCDR_MAX_SLAVE_ID = 999;
/** Maior slaveId que o wizard aloca: o que vier primeiro entre a regra de endereço e o DTO do GCDR. */
export const MAX_SLAVE_ID = Math.min(MODBUS_MAX_SLAVE_ID, GCDR_MAX_SLAVE_ID);

export interface CentralSlave {
  id: number;
  name: string;
  addr_low: number;
  addr_high: number;
}

export interface ModbusAddress {
  addrLow: number;
  addrHigh: number;
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/**
 * slaveId → endereço Modbus. A ÚNICA fonte da regra.
 * Devolve null para um slaveId inválido ou além da capacidade (2 × CEIL, ou 999 do GCDR).
 */
export function modbusAddressFor(slaveId: number): ModbusAddress | null {
  if (!isInt(slaveId) || slaveId < 1 || slaveId > MAX_SLAVE_ID) return null;
  return {
    addrLow: ((slaveId - 1) % MODBUS_ADDR_LOW_CEIL) + 1,
    addrHigh: MODBUS_ADDR_HIGH_FIRST + Math.floor((slaveId - 1) / MODBUS_ADDR_LOW_CEIL),
  };
}

export interface AddressItem {
  itemKey: string;
  centralId: string;
  slaveId: number;
  addrLow: number;
  addrHigh: number;
  /** Rótulo para mensagens ("Dispositivo 2 — LOJA X") */
  title?: string;
}

const pairKey = (centralId: string, low: number, high: number) => `${centralId}|${low}|${high}`;

/**
 * Rede de segurança depois de `allocateSlaveIds` (que já pula pares ocupados): nenhum slave existente
 * na central (`/api/state`) e nenhum outro item do lote pode usar o mesmo (addr_low, addr_high).
 * Se algo passar, é blocker do plano — o operador não corrige digitando.
 */
export function validateAddresses(items: AddressItem[], slavesByCentral: Record<string, CentralSlave[] | undefined>): PlanBlocker[] {
  const blockers: PlanBlocker[] = [];
  const seen = new Map<string, AddressItem>();
  items.forEach((item) => {
    const who = item.title ? `${item.title}: ` : '';
    const taken = (slavesByCentral[item.centralId] || []).find((s) => s.addr_low === item.addrLow && s.addr_high === item.addrHigh);
    if (taken) {
      blockers.push({
        kind: 'capacity',
        itemKey: item.itemKey,
        message: `${who}o endereço calculado ${item.addrLow}/${item.addrHigh} (slaveId ${item.slaveId}) já é usado na central por "${taken.name}" (slave ${taken.id}). Regularize a central antes de cadastrar. Nada foi gravado.`,
      });
    }
    const key = pairKey(item.centralId, item.addrLow, item.addrHigh);
    const other = seen.get(key);
    if (other) {
      blockers.push({
        kind: 'capacity',
        itemKey: item.itemKey,
        message: `${who}o endereço calculado ${item.addrLow}/${item.addrHigh} está repetido no lote${other.title ? ` (${other.title})` : ''}. Nada foi gravado.`,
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
  /** Índice do primeiro item que NÃO cabe (nenhum slaveId ≤ limite com par livre); -1 = todos cabem */
  overflowIndex: number;
  max: number;
  /** slaveIds pulados porque o par calculado já é usado por outro slave da central */
  skipped: Array<{ slaveId: number; addrLow: number; addrHigh: number; takenBy: string }>;
}

/**
 * `usedIds` = slaveIds usados no GCDR para a central + ids das linhas da central.
 * Aloca a partir de max + 1 (o slaveId nunca reinicia). Um candidato cujo par calculado já é usado
 * por um slave da central (`slaves`, do `/api/state`) é PULADO: vale o próximo slaveId com par livre.
 * O que passar de `MAX_SLAVE_ID` não é alocado (capacidade).
 */
export function allocateSlaveIds(usedIds: Iterable<number>, count: number, slaves: CentralSlave[] = []): SlaveAllocation {
  let max = 0;
  for (const id of usedIds) if (isInt(id) && id > max) max = id;
  const ids: number[] = [];
  const skipped: SlaveAllocation['skipped'] = [];
  let overflowIndex = -1;
  let candidate = max + 1;
  for (let i = 0; i < count; i++) {
    let found = false;
    for (; candidate <= MAX_SLAVE_ID; candidate++) {
      const addr = modbusAddressFor(candidate) as ModbusAddress;
      const taken = slaves.find((s) => s.addr_low === addr.addrLow && s.addr_high === addr.addrHigh);
      if (taken) {
        skipped.push({ slaveId: candidate, addrLow: addr.addrLow, addrHigh: addr.addrHigh, takenBy: taken.name });
        continue;
      }
      ids.push(candidate++);
      found = true;
      break;
    }
    if (!found) {
      overflowIndex = i;
      break;
    }
  }
  return { ids, overflowIndex, max, skipped };
}

/** Aviso do plano para os slaveIds pulados por colisão de endereço. */
export function skippedSlaveWarning(centralName: string, skipped: SlaveAllocation['skipped']): string | null {
  if (!skipped.length) return null;
  const list = skipped.slice(0, 5).map((s) => `${s.slaveId} (${s.addrLow}/${s.addrHigh}, em uso por "${s.takenBy}")`).join(', ');
  return `Central ${centralName}: slaveId pulado porque o endereço calculado já está em uso na central — ${list}${skipped.length > 5 ? ` e mais ${skipped.length - 5}` : ''}.`;
}

export function capacityBlocker(itemKey: string, title: string, centralName: string, max: number): PlanBlocker {
  return {
    kind: 'capacity',
    itemKey,
    message: `Capacidade esgotada na central ${centralName}: o maior slaveId em uso é ${max}, o limite é ${MAX_SLAVE_ID} e não há slaveId com endereço livre até lá. O primeiro item que não cabe é ${title}. Nada foi gravado.`,
  };
}
