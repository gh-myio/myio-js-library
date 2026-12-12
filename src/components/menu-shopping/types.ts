/**
 * RFC-0140: MenuShopping Component Types
 * Shopping Dashboard menu navigation with tabs, settings, and user info
 */

export const MENU_SHOPPING_CSS_PREFIX = 'msh';

/**
 * Theme mode for the component
 */
export type ThemeMode = 'light' | 'dark';

/**
 * Domain types for tab navigation
 */
export type DomainType = 'energy' | 'water' | 'temperature' | 'alarms' | null;

/**
 * Tab item configuration
 */
export interface MenuShoppingTab {
  id: string;
  domain: DomainType;
  label: string;
  icon: string;
  enabled: boolean;
  /**
   * RFC-0233 key under `menu` in the user's `restrict_view` (only read when the component gets
   * `isFeatureVisible`). Default: the tab's `domain`.
   */
  featureKey?: string;
}

/** Footer entries that can be hidden (RFC-0233 keys under `menu`). */
export type MenuShoppingEntry = 'reports' | 'goals' | 'settings';

/** RFC-0233 resolver, e.g. `window.MyIOUtils.isFeatureVisible`. */
export type MenuShoppingFeatureResolver = (path: string[]) => boolean;

/** ED-1400 deep-link options (`deepLink: true` = defaults). */
export interface MenuShoppingDeepLinkOptions {
  /** Injectable `location` / `history` (tests). Default: window's. */
  location?: { hash: string; href: string };
  history?: { state: unknown; replaceState(state: unknown, title: string, url: string): void };
  /**
   * Called when the hash points at a tab the user may not see (restrict_view). Default: the
   * premium message dialog "Acesso não permitido".
   */
  onDenied?(info: { domain: string; label: string }): void;
}

/**
 * User info for display
 */
export interface MenuShoppingUserInfo {
  name: string;
  email: string;
  avatarUrl?: string;
  isAdmin?: boolean;
  customerId?: string;
}

/**
 * Settings state
 */
export interface MenuShoppingSettings {
  temperatureUnit: 'celsius' | 'fahrenheit';
  contractView: 'all' | 'active' | 'inactive';
  measurementType: 'consumption' | 'demand';
}

/**
 * Dashboard state event detail
 */
export interface DashboardStateEvent {
  domain: DomainType;
  tab: string;
  timestamp: number;
}

/**
 * Configuration template for the component
 */
export interface MenuShoppingConfigTemplate {
  /** Show user info section */
  showUserInfo?: boolean;
  /** Show settings button */
  showSettingsButton?: boolean;
  /** Show shopping selector button (admin only) */
  showShoppingSelector?: boolean;
  /** Show logout button */
  showLogoutButton?: boolean;
  /** Show library version */
  showLibraryVersion?: boolean;
  /** Show hamburger toggle for collapse */
  showHamburgerToggle?: boolean;
  /** Show the floating collapse handle on the panel's right edge (default true) */
  showCollapseArrow?: boolean;
  /** Show the "Relatórios" entry (default false) */
  showReportsButton?: boolean;
  /** Show the "Metas" entry (default false) */
  showGoalsButton?: boolean;
  /** Show the light/dark theme toggle (default false) */
  showThemeToggle?: boolean;
  /** Available tabs */
  tabs?: MenuShoppingTab[];
  /** Initial domain */
  initialDomain?: DomainType;
  /** Collapsed state */
  collapsed?: boolean;
}

/**
 * Default configuration
 */
export const DEFAULT_MENU_SHOPPING_CONFIG: Required<MenuShoppingConfigTemplate> = {
  showUserInfo: true,
  showSettingsButton: true,
  showShoppingSelector: true,
  showLogoutButton: true,
  showLibraryVersion: true,
  showHamburgerToggle: true,
  showCollapseArrow: true,
  showReportsButton: false,
  showGoalsButton: false,
  showThemeToggle: false,
  tabs: [
    { id: 'tab-energy', domain: 'energy', label: 'Energia', icon: '⚡', enabled: true },
    { id: 'tab-water', domain: 'water', label: 'Agua', icon: '💧', enabled: true },
    { id: 'tab-temperature', domain: 'temperature', label: 'Temperatura', icon: '🌡️', enabled: true },
  ],
  initialDomain: 'energy',
  collapsed: false,
};

/**
 * Parameters for creating the component
 */
export interface MenuShoppingParams {
  /** Container element to render into */
  container: HTMLElement;
  /** Theme mode (light/dark), defaults to light */
  themeMode?: ThemeMode;
  /** User info to display */
  userInfo?: MenuShoppingUserInfo;
  /** Shopping / customer name to display in the selector sub-label */
  shoppingName?: string;
  /** Configuration template */
  configTemplate?: MenuShoppingConfigTemplate;
  /** Initial settings */
  settings?: Partial<MenuShoppingSettings>;
  /** Callback when tab changes */
  onTabChange?: (domain: DomainType, tabId: string) => void;
  /** Callback when settings button clicked */
  onSettingsClick?: () => void;
  /** Callback when shopping selector clicked */
  onShoppingSelectorClick?: () => void;
  /** Callback when logout clicked */
  onLogoutClick?: () => void;
  /** Callback when hamburger toggle clicked */
  onToggleCollapse?: (collapsed: boolean) => void;
  /** Panel whose right edge the collapse handle straddles (default: `container`). */
  collapseArrowAnchor?: HTMLElement;
  /** Callback when the "Relatórios" entry is clicked (needs `showReportsButton`) */
  onReportsClick?: () => void;
  /** Callback when the "Metas" entry is clicked (needs `showGoalsButton`) */
  onGoalsClick?: () => void;
  /**
   * Theme toggle (needs `showThemeToggle`): called with the new mode after the component applied
   * it and dispatched `myio:theme-change { mode, theme }`.
   */
  onThemeToggle?: (mode: ThemeMode) => void;
  /** localStorage key the toggled theme is saved under (see readStoredMenuThemeMode). Default: not saved. */
  themeStorageKey?: string;
  /**
   * Built-in logout (confirm → POST /api/auth/logout → clear session → login page). When absent
   * the logout button only fires `onLogoutClick`, as before.
   */
  logout?: import('./logout').MenuShoppingLogoutOptions;
  /**
   * RFC-0233: when given, tabs and entries hidden by the user's `restrict_view` (`['menu', key]`)
   * are not shown; re-applied on `myio:feature-visibility-ready`. Absent = nothing is hidden.
   */
  isFeatureVisible?: MenuShoppingFeatureResolver;
  /**
   * ED-1400: tab trail in the URL hash (`#<domain>`). The initial tab comes from the hash when it
   * names a visible tab; a click writes the hash. Absent / false = the hash is never touched.
   */
  deepLink?: boolean | MenuShoppingDeepLinkOptions;
}

/**
 * Instance returned by createMenuShoppingComponent
 */
export interface MenuShoppingInstance {
  /** Get current domain */
  getCurrentDomain(): DomainType;
  /** Set active tab/domain */
  setActiveDomain(domain: DomainType): void;
  /** Set theme mode (light/dark) */
  setThemeMode(mode: ThemeMode): void;
  /** Update user info */
  updateUserInfo(userInfo: MenuShoppingUserInfo): void;
  /** Set the shopping / customer name shown in the selector sub-label */
  setShoppingName(name: string): void;
  /** Set collapsed state */
  setCollapsed(collapsed: boolean): void;
  /** Get collapsed state */
  isCollapsed(): boolean;
  /** Enable/disable a tab */
  setTabEnabled(tabId: string, enabled: boolean): void;
  /** Update settings */
  updateSettings(settings: Partial<MenuShoppingSettings>): void;
  /** Get current settings */
  getSettings(): MenuShoppingSettings;
  /** Show/hide admin controls */
  setAdminMode(isAdmin: boolean): void;
  /** Show/hide a tab (a hidden active tab hands over to the first visible one) */
  setTabVisible(tabId: string, visible: boolean): void;
  /** Show/hide a footer entry */
  setEntryVisible(entry: MenuShoppingEntry, visible: boolean): void;
  /** Re-read `isFeatureVisible` and apply it to tabs and entries */
  applyFeatureVisibility(): void;
  /** Domains of the tabs currently visible, in order */
  getVisibleDomains(): string[];
  /** Current theme mode */
  getThemeMode(): ThemeMode;
  /** Deep link read from the hash at creation (null when absent / invalid / disabled) */
  getDeepLink(): import('./deepLink').MenuDeepLink | null;
  /** Destroy the component */
  destroy(): void;
  /** Get the root element */
  getElement(): HTMLElement;
  /** Subscribe to events */
  on(event: MenuShoppingEventType, handler: MenuShoppingEventHandler): void;
  /** Unsubscribe from events */
  off(event: MenuShoppingEventType, handler: MenuShoppingEventHandler): void;
}

/**
 * Event types emitted by the component
 */
export type MenuShoppingEventType =
  | 'tab-change'
  | 'settings-click'
  | 'shopping-selector-click'
  | 'logout-click'
  | 'collapse-toggle'
  | 'domain-changed'
  | 'reports-click'
  | 'goals-click'
  | 'theme-toggle';

/**
 * Event handler type
 */
export type MenuShoppingEventHandler = (...args: unknown[]) => void;
