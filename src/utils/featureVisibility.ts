/**
 * RFC-0233 — per-user feature visibility (`restrict_view`).
 *
 * Library version of the resolver the Shopping v-5.2.0 MAIN_VIEW widget keeps inline: the tree
 * comes from the USER SERVER_SCOPE attribute `restrict_view` and can only ever NARROW visibility.
 * Everything here fails open — an absent / malformed attribute, a failed request or a missing
 * key at any level all mean "visible".
 */

export type FeatureVisibilityTree = Record<string, unknown> | null;

export interface FetchUserFeatureVisibilityParams {
  /** ThingsBoard base URL (no trailing slash needed). */
  tbBaseUrl: string;
  /** ThingsBoard JWT. */
  jwtToken: string;
  /** TB user id. When omitted it is resolved through `/api/auth/user`. */
  userId?: string;
  fetchImpl?: typeof fetch;
  logger?: { log?: (...a: unknown[]) => void; warn?: (...a: unknown[]) => void };
}

/** Parse a raw `restrict_view` attribute value (object or JSON string). Malformed → null. */
export function parseRestrictView(value: unknown): FeatureVisibilityTree {
  if (value == null || value === '') return null;
  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      return null;
    }
  }
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
}

/**
 * Is the feature at `path` visible under `tree`?
 * Only an explicit `false` (or `{ enabled: false }`) restricts; a boolean found on the way down
 * applies to everything below it.
 */
export function isFeatureVisible(tree: FeatureVisibilityTree | undefined, path: string[]): boolean {
  if (!tree) return true;
  let node: unknown = tree;
  for (let i = 0; i < path.length; i++) {
    if (node == null) return true;
    if (typeof node === 'boolean') return node;
    node = (node as Record<string, unknown>)[path[i]];
  }
  if (node == null) return true;
  if (typeof node === 'boolean') return node;
  if (typeof node === 'object') return (node as { enabled?: unknown }).enabled !== false;
  return true;
}

/**
 * Read the logged-in user's `restrict_view` from ThingsBoard. Never throws; returns `null`
 * (nothing restricted) on any failure.
 */
export async function fetchUserFeatureVisibility(
  params: FetchUserFeatureVisibilityParams
): Promise<FeatureVisibilityTree> {
  const { jwtToken, logger } = params;
  const base = String(params.tbBaseUrl || '').replace(/\/+$/, '');
  const doFetch = params.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!base || !jwtToken || !doFetch) return null;
  const headers = { 'X-Authorization': `Bearer ${jwtToken}` };

  try {
    let userId = params.userId || '';
    if (!userId) {
      const userResp = await doFetch(`${base}/api/auth/user`, { headers });
      if (!userResp.ok) return null;
      const user = await userResp.json();
      userId = user?.id?.id || (typeof user?.id === 'string' ? user.id : '') || '';
    }
    if (!userId) return null;

    const resp = await doFetch(
      `${base}/api/plugins/telemetry/USER/${encodeURIComponent(userId)}/values/attributes/SERVER_SCOPE`,
      { headers }
    );
    if (!resp.ok) return null;
    const attrs = await resp.json();
    const attr = Array.isArray(attrs) ? attrs.find((a) => a?.key === 'restrict_view') : null;
    const tree = parseRestrictView(attr?.value);
    if (attr && attr.value != null && !tree) {
      logger?.warn?.('[RFC-0233] restrict_view malformado — ignorado (fail-open).');
    }
    return tree;
  } catch (err) {
    logger?.warn?.('[RFC-0233] restrict_view não pôde ser lido — nada é restringido.', err);
    return null;
  }
}
