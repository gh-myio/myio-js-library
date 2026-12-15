/**
 * RFC-0244 — os DOIS ids de uma central (funções puras).
 *
 * A entidade central do GCDR tem `id` e `hardwareId` (uuid, anulável — coluna `centrals.hardware_id`):
 *
 * | Para quê                                                        | Qual id                     |
 * |-----------------------------------------------------------------|-----------------------------|
 * | Falar COM a central física (`/api/state`, `/api/provision`,     | `hardwareId`, ou `id`       |
 * | `/api/mqttSyncStatus`, `/api/setMqttSyncStatus`)                | quando `hardwareId` é nulo  |
 * | Referência no GCDR (`centralId` do device), roteamento, plano,  | `id`                        |
 * | diário, unicidade do slaveId por central                        |                             |
 * | `gatewayId` no Ingestion                                        | `id`                        |
 *
 * Depois de uma troca de hardware, `id ≠ hardwareId` é um estado normal e permanente: o `id` é a
 * âncora estável (devices do GCDR, gateway e telemetria do Ingestion), o `hardwareId` é só o
 * endereço da máquina. O próprio GCDR monta o host da central com `hardwareId ?? id`.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CentralIds {
  id: string;
  hardwareId?: string | null;
}

/** `hardwareId` normalizado: uuid válido ou null (vazio, ausente ou fora do formato = "não tem"). */
export function normalizeHardwareId(value: unknown): string | null {
  const v = String(value ?? '').trim();
  return UUID_RE.test(v) ? v : null;
}

/** UUID para falar COM a central física: `hardwareId`, ou o `id` quando não há `hardwareId`. */
export function centralHostIdOf(central: CentralIds): string {
  return normalizeHardwareId(central?.hardwareId) || String(central?.id || '');
}

/**
 * `gatewayId` do Ingestion para uma central.
 *
 * REGRA (confirmada com o time do Ingestion, dados + código de produção, 2026-12-12): o gateway é
 * identificado por `gateways.id`, que é o `id` da ENTIDADE central do GCDR — a âncora estável da
 * telemetria (devices ligados por `(gateway_id, slave_id)`). Enviar SEMPRE `central.id`, NUNCA o
 * `hardwareId`: sob o uuid do hardware pode existir um gateway "perdido", criado sozinho
 * (nome nulo, `isRegistered = false`, 0 devices), que não é o gateway da central.
 *
 * Toda chamada ao Ingestion do wizard passa por esta função; mudar a regra é mudar esta linha.
 */
export function ingestionGatewayIdOf(central: CentralIds): string {
  return String(central?.id || '');
}

/** O hardware da central tem um uuid diferente do `id` da entidade (vale mostrar ao operador). */
export function hasDistinctHardware(central: CentralIds): boolean {
  const hw = normalizeHardwareId(central?.hardwareId);
  return !!hw && hw.toLowerCase() !== String(central?.id || '').toLowerCase();
}
