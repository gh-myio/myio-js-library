/**
 * RFC-0246 — GCDR: disponibilidade da automação por customer + auditoria de comando.
 * Os headers vêm do chamador a cada request; nada é guardado.
 */
import type { AutomationAvailability, AutomationCommandAudit, AutomationGcdrOptions } from './types';

function joinUrl(baseUrl: string, path: string): string {
  return baseUrl.replace(/\/+$/, '') + path;
}

async function request(gcdr: AutomationGcdrOptions, method: 'GET' | 'POST', path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json', ...(await gcdr.getAuthHeaders()) };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(joinUrl(gcdr.baseUrl, path), { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal });
}

/**
 * Decide se o customer tem a automação habilitada. Nunca lança.
 * 1. `GET /customers/:id/automation?summary=true` — quando responde 200, ele decide (mesmo `enabled:false`).
 * 2. Só se o endpoint responder 404 (ainda não publicado): `GET /customers/:id` e
 *    `metadata.automation.enabled === true`.
 * Qualquer outra coisa = desligado (fail-closed).
 */
export async function fetchAutomationAvailability(gcdr: AutomationGcdrOptions, customerId: string, signal?: AbortSignal): Promise<AutomationAvailability> {
  if (!gcdr?.baseUrl || !customerId) return { enabled: false, source: null, reason: 'error' };
  const id = encodeURIComponent(customerId);
  try {
    const res = await request(gcdr, 'GET', `/customers/${id}/automation?summary=true`, undefined, signal);
    if (res.ok) {
      const body = await res.json();
      const d = body?.data ?? body ?? {};
      const enabled = d.enabled === true;
      return { enabled, source: 'endpoint', version: d.version, updatedAt: d.updatedAt ?? null, reason: enabled ? undefined : 'disabled' };
    }
    if (res.status !== 404) return { enabled: false, source: null, reason: 'error' };
  } catch (_e) {
    return { enabled: false, source: null, reason: 'error' };
  }
  try {
    const res = await request(gcdr, 'GET', `/customers/${id}`, undefined, signal);
    if (!res.ok) return { enabled: false, source: null, reason: res.status === 404 ? 'not_found' : 'error' };
    const body = await res.json();
    const customer = body?.data ?? body ?? {};
    const enabled = customer?.metadata?.automation?.enabled === true;
    return { enabled, source: 'metadata', reason: enabled ? undefined : 'disabled' };
  } catch (_e) {
    return { enabled: false, source: null, reason: 'error' };
  }
}

/**
 * Registra o comando no GCDR (`POST /customers/:id/automation/commands`). Nunca lança e nunca
 * bloqueia a tela: sem endpoint, sem scope ou sem rede, devolve `{ ok: false }`.
 */
export async function postAutomationCommandAudit(gcdr: AutomationGcdrOptions, customerId: string, audit: AutomationCommandAudit, signal?: AbortSignal): Promise<{ ok: boolean; status: number }> {
  if (!gcdr?.baseUrl || !customerId) return { ok: false, status: 0 };
  try {
    const res = await request(gcdr, 'POST', `/customers/${encodeURIComponent(customerId)}/automation/commands`, audit, signal);
    return { ok: res.ok, status: res.status };
  } catch (_e) {
    return { ok: false, status: 0 };
  }
}
