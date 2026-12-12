/**
 * RFC-0139 — the theme the user picked with the menu toggle, kept in the browser (same key as
 * the v-5.2.0 dashboard).
 */
export const MENU_THEME_STORAGE_KEY = 'myio:theme';

/** Stored theme mode, or null when none / invalid / storage unavailable. */
export function readStoredMenuThemeMode(key: string = MENU_THEME_STORAGE_KEY): 'light' | 'dark' | null {
  try {
    const t = window.localStorage.getItem(key);
    return t === 'dark' || t === 'light' ? t : null;
  } catch {
    return null;
  }
}

export function storeMenuThemeMode(mode: 'light' | 'dark', key: string = MENU_THEME_STORAGE_KEY): void {
  try {
    window.localStorage.setItem(key, mode);
  } catch {
    // no storage: the choice lasts for this session only
  }
}
