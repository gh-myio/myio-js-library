/**
 * RFC-0198 — effective "tickets enabled" gate (v-5.2.0 MAIN_VIEW `_applyTicketsGate`).
 *
 *  - `tickets_enabled` (customer attribute) must be true — default OFF;
 *  - `tickets_only_to_myio` defaults to TRUE: only `@myio.com.br` users see tickets unless the
 *    attribute is explicitly false.
 */

export interface TicketsGateInput {
  /** Raw `tickets_enabled` attribute (boolean or its string form). */
  ticketsEnabled?: unknown;
  /** Raw `tickets_only_to_myio` attribute (boolean or its string form; absent = true). */
  ticketsOnlyToMyio?: unknown;
  currentUserEmail?: string | null;
}

export interface TicketsGateResult {
  enabled: boolean;
  rawEnabled: boolean;
  onlyMyio: boolean;
  userAllowed: boolean;
}

export function resolveTicketsGate(input: TicketsGateInput | null | undefined): TicketsGateResult {
  const i = input || {};
  const rawEnabled = i.ticketsEnabled === true || String(i.ticketsEnabled) === 'true';
  const onlyMyio =
    i.ticketsOnlyToMyio === undefined || i.ticketsOnlyToMyio === null
      ? true
      : String(i.ticketsOnlyToMyio) !== 'false';
  const email = String(i.currentUserEmail || '')
    .toLowerCase()
    .trim();
  const userAllowed = !onlyMyio || email.endsWith('@myio.com.br');
  return { enabled: rawEnabled && userAllowed, rawEnabled, onlyMyio, userAllowed };
}
