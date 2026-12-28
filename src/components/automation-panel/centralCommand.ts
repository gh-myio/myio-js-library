/**
 * RFC-0246 — comando liga/desliga direto na central (mesmo contrato do widget
 * acionamento-solenoide-com-on-off e do OnOffDeviceModal):
 *   POST https://<centralId>.y.myio.com.br/api/OnOff  { device, status: 'on'|'off', relatedDevices }
 * O GCDR não está no caminho do comando.
 */
import type { AutomationAction } from './types';

const CENTRAL_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildCentralOnOffUrl(centralId: string): string {
  if (!CENTRAL_ID_RE.test(String(centralId || ''))) throw new Error('Central inválida para o comando');
  return `https://${String(centralId).toLowerCase()}.y.myio.com.br/api/OnOff`;
}

export async function sendCentralOnOff(params: { centralId: string; deviceName: string; action: AutomationAction; timeoutMs?: number }): Promise<void> {
  const { centralId, deviceName, action } = params;
  if (!deviceName) throw new Error('Device sem nome para o comando');
  if (action !== 'on' && action !== 'off') throw new Error('Ação inválida');
  const target = buildCentralOnOffUrl(centralId);
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), params.timeoutMs ?? 15000) : null;
  try {
    const res = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device: deviceName, status: action, relatedDevices: [] }),
      signal: ctl?.signal,
    });
    if (!res.ok) throw new Error(`A central respondeu ${res.status}`);
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw new Error('A central não respondeu a tempo');
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
