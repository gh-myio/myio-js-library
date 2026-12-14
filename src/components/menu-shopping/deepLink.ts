/**
 * ED-1400 — deep link in the URL hash, as a library module (v-5.2.0 keeps a copy of this in the
 * MAIN_VIEW controller). Shareable / reloadable trail:
 *   - menu tab         → #<domain>
 *   - settings modal   → #<domain>&settings&<tbId>   (tbId = ThingsBoard device UUID)
 *
 * Agnostic: the set of valid `<domain>` values is supplied by the caller (the menu's own tabs,
 * i.e. the classification tree's domain codes plus any extra view such as the alarm tab). The
 * content-state id (`<domain>_content`) is accepted as an alias. Anything invalid parses to null.
 */

export interface MenuDeepLink {
  domain: string;
  action: 'settings' | null;
  tbId: string | null;
}

export interface MenuDeepLinkOptions {
  /** Domains that accept the `&settings&<tbId>` trail. Default: every valid domain. */
  settingsDomains?: readonly string[];
}

/** Minimal `location` / `history` surface (injectable in tests). */
export interface MenuDeepLinkEnv {
  location?: { hash: string; href: string };
  history?: { state: unknown; replaceState(state: unknown, title: string, url: string): void };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTENT_SUFFIX = '_content';
const MAX_LEN = 200;

/** Canonical domain for a raw hash segment (case-insensitive, `<domain>_content` alias), or null. */
export function normalizeMenuDeepLinkDomain(raw: unknown, domains: readonly string[]): string | null {
  const d = String(raw == null ? '' : raw)
    .trim()
    .toLowerCase();
  if (!d) return null;
  const find = (v: string) => (domains || []).find((x) => String(x).toLowerCase() === v) ?? null;
  return find(d) ?? (d.endsWith(CONTENT_SUFFIX) ? find(d.slice(0, -CONTENT_SUFFIX.length)) : null);
}

/** '#x&settings&<uuid>' → { domain, action, tbId } | null (invalid). */
export function parseMenuDeepLinkHash(
  hash: unknown,
  domains: readonly string[],
  options: MenuDeepLinkOptions = {},
): MenuDeepLink | null {
  if (typeof hash !== 'string') return null;
  let raw = hash.trim();
  if (raw.startsWith('#')) raw = raw.slice(1);
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (!raw || raw.length > MAX_LEN) return null;
  const parts = raw.split('&').map((s) => s.trim());
  const domain = normalizeMenuDeepLinkDomain(parts[0], domains);
  if (!domain) return null;
  if (parts.length === 1) return { domain, action: null, tbId: null };
  const settingsDomains = options.settingsDomains ?? domains;
  // The 2nd segment can only be the settings trail: settings + a valid UUID (later segments ignored).
  if (
    parts.length >= 3 &&
    parts[1].toLowerCase() === 'settings' &&
    settingsDomains.includes(domain) &&
    UUID_RE.test(parts[2])
  ) {
    return { domain, action: 'settings', tbId: parts[2].toLowerCase() };
  }
  return null;
}

/** { domain, action?, tbId? } → '#x' | '#x&settings&<uuid>' | '' (invalid). */
export function buildMenuDeepLinkHash(
  link: Partial<MenuDeepLink> | null | undefined,
  domains: readonly string[],
  options: MenuDeepLinkOptions = {},
): string {
  const domain = normalizeMenuDeepLinkDomain(link?.domain, domains);
  if (!domain) return '';
  const tbId = String(link?.tbId || '').trim();
  const settingsDomains = options.settingsDomains ?? domains;
  if (link?.action === 'settings' && settingsDomains.includes(domain) && UUID_RE.test(tbId)) {
    return `#${domain}&settings&${tbId.toLowerCase()}`;
  }
  return `#${domain}`;
}

function env(e?: MenuDeepLinkEnv): Required<MenuDeepLinkEnv> {
  return {
    location: e?.location ?? window.location,
    history: e?.history ?? window.history,
  };
}

/** Replaces ONLY the hash (path / query intact), no reload, no new history entry. */
export function setMenuDeepLinkHash(
  link: Partial<MenuDeepLink>,
  domains: readonly string[],
  e?: MenuDeepLinkEnv,
  options: MenuDeepLinkOptions = {},
): boolean {
  try {
    const frag = buildMenuDeepLinkHash(link, domains, options);
    if (!frag) return false;
    const { location, history } = env(e);
    if (location.hash === frag) return true;
    history.replaceState(history.state, '', String(location.href).split('#')[0] + frag);
    return true;
  } catch {
    return false;
  }
}

/** Removes the trail (URL without '#…'), no reload, no new history entry. */
export function clearMenuDeepLinkHash(e?: MenuDeepLinkEnv): boolean {
  try {
    const { location, history } = env(e);
    const href = String(location.href);
    if (!href.includes('#')) return true;
    history.replaceState(history.state, '', href.split('#')[0]);
    return true;
  } catch {
    return false;
  }
}
