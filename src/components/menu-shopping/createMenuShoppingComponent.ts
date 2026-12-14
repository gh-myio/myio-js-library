/**
 * RFC-0140: MenuShopping Component Factory
 * Creates and manages the Shopping Dashboard menu navigation component
 */

import { MenuShoppingView } from './MenuShoppingView';
import {
  DomainType,
  ThemeMode,
  MenuShoppingParams,
  MenuShoppingInstance,
  MenuShoppingSettings,
  MenuShoppingUserInfo,
  MenuShoppingEventType,
  MenuShoppingEventHandler,
  MenuShoppingEntry,
  MenuShoppingTab,
  DEFAULT_MENU_SHOPPING_CONFIG,
  MENU_SHOPPING_CSS_PREFIX,
} from './types';
import { createLibraryVersionChecker } from '../library-version-checker';
import { openMessageDialog } from '../premium-modals/dialog';
import { clearMenuDeepLinkHash, parseMenuDeepLinkHash, setMenuDeepLinkHash } from './deepLink';
import type { MenuDeepLink } from './deepLink';
import { performMenuShoppingLogout } from './logout';
import { storeMenuThemeMode } from './theme';
import { createMenuCollapseArrow } from './collapseArrow';
import type { MenuCollapseArrow } from './collapseArrow';

// Type-safe window access helpers to avoid global declaration conflicts
const getWindow = (): any => window;
const getLib = (): any => getWindow().MyIOLibrary;

/**
 * Default settings
 */
const DEFAULT_SETTINGS: MenuShoppingSettings = {
  temperatureUnit: 'celsius',
  contractView: 'all',
  measurementType: 'consumption',
};

/**
 * Create a MenuShopping component instance
 */
export function createMenuShoppingComponent(params: MenuShoppingParams): MenuShoppingInstance {
  const {
    container,
    themeMode: initialThemeMode,
    userInfo,
    shoppingName,
    configTemplate,
    settings: initialSettings,
    onTabChange,
    onSettingsClick,
    onShoppingSelectorClick,
    onLogoutClick,
    onToggleCollapse,
    collapseArrowAnchor,
    onReportsClick,
    onGoalsClick,
    onThemeToggle,
    isFeatureVisible,
  } = params;

  // Merge config with defaults
  const config = { ...DEFAULT_MENU_SHOPPING_CONFIG, ...configTemplate };

  // Initialize state
  let currentDomain: DomainType = config.initialDomain;
  let currentSettings: MenuShoppingSettings = { ...DEFAULT_SETTINGS, ...initialSettings };
  let collapsed = config.collapsed;
  let themeMode: ThemeMode = initialThemeMode || 'light';

  // Event handlers
  const eventHandlers = new Map<MenuShoppingEventType, Set<MenuShoppingEventHandler>>();

  // Create view with theme mode
  const view = new MenuShoppingView(configTemplate, themeMode);

  // Render view into container
  const element = view.render();
  container.appendChild(element);

  // Collapse: one path for the hamburger and the floating handle.
  let collapseArrow: MenuCollapseArrow | null = null;
  function toggleCollapse(): void {
    collapsed = !collapsed;
    view.setCollapsed(collapsed);
    collapseArrow?.setCollapsed(collapsed);
    emitEvent('collapse-toggle', collapsed);
    onToggleCollapse?.(collapsed);
  }
  if (config.showCollapseArrow) {
    collapseArrow = createMenuCollapseArrow({
      anchor: collapseArrowAnchor || container,
      collapsed,
      theme: themeMode,
      onToggle: toggleCollapse,
    });
  }

  // Set initial user info if provided
  if (userInfo) {
    view.updateUserInfo(userInfo);
  }

  // Set initial shopping/customer name if provided
  if (shoppingName) {
    view.setShoppingName(shoppingName);
  }

  // RFC-0233 (restrict_view) + manual visibility. Nothing is hidden unless the caller passes
  // `isFeatureVisible` or calls setTabVisible / setEntryVisible.
  const tabs: MenuShoppingTab[] = config.tabs || [];
  const hiddenTabs = new Set<string>();
  const hiddenEntries = new Set<MenuShoppingEntry>();
  const ENTRIES: MenuShoppingEntry[] = ['reports', 'goals', 'settings'];
  const featureAllows = (key: string): boolean => {
    if (!isFeatureVisible || !key) return true;
    try {
      return isFeatureVisible(['menu', key]) !== false;
    } catch {
      return true; // fail-open, same as the resolver
    }
  };
  const tabVisible = (t: MenuShoppingTab): boolean =>
    !hiddenTabs.has(t.id) && featureAllows(t.featureKey || String(t.domain || ''));
  const tabOf = (domain: unknown): MenuShoppingTab | undefined =>
    domain ? tabs.find((t) => t.domain === domain) : undefined;
  const defaultTab = (): MenuShoppingTab | undefined =>
    tabs.find((t) => t.domain && t.enabled !== false && tabVisible(t));

  // ED-1400 deep link (off unless `deepLink` is passed)
  const deepLinkCfg = params.deepLink ? (params.deepLink === true ? {} : params.deepLink) : null;
  const deepLinkEnv = deepLinkCfg ? { location: deepLinkCfg.location, history: deepLinkCfg.history } : undefined;
  const linkDomains = (): string[] => tabs.map((t) => String(t.domain || '')).filter(Boolean);
  let initialDeepLink: MenuDeepLink | null = null;
  // Domain applied from the hash at load (until the first user click)
  let deepLinkApplied: string | null = null;

  applyVisibilityToView();
  resolveInitialDomain();

  // Version checker instance reference
  let versionCheckerInstance: { destroy: () => void; setTheme?: (theme: string) => void } | null =
    null;

  // Try to get library version
  trySetLibraryVersionChecker();

  // Bind view events to component logic
  bindViewEvents();

  // Listen for global events
  bindGlobalEvents();

  /**
   * Initialize the library version checker component
   */
  function trySetLibraryVersionChecker(): void {
    try {
      const versionContainer = element.querySelector(`#${MENU_SHOPPING_CSS_PREFIX}-version-container`);
      if (!versionContainer) {
        return;
      }

      const lib = getLib();
      const currentVersion = lib?.version || 'unknown';

      // Use createLibraryVersionChecker for full version checking functionality
      versionCheckerInstance = createLibraryVersionChecker(versionContainer as HTMLElement, {
        packageName: 'myio-js-library',
        currentVersion,
        theme: themeMode,
        onStatusChange: (status: string, current: string, latest: string) => {
          if (status === 'outdated') {
            console.log(`[MENU] Library version outdated: ${current} → ${latest}`);
          }
        },
      });
    } catch (err) {
      // Fallback: just show version text
      const lib = getLib();
      if (lib?.version) {
        view.setVersion(lib.version);
      }
    }
  }

  function applyVisibilityToView(): void {
    tabs.forEach((t) => view.setTabVisible(t.id, tabVisible(t)));
    ENTRIES.forEach((e) => view.setEntryVisible(e, !hiddenEntries.has(e) && featureAllows(e)));
  }

  /** Same path as a click: state, events, `myio:dashboard-state`, callback. */
  function selectTab(domainType: DomainType, tabIdStr: string): void {
    currentDomain = domainType;
    view.setActiveDomain(domainType);
    emitEvent('tab-change', domainType, tabIdStr);
    emitEvent('domain-changed', domainType);
    dispatchDashboardState(domainType, tabIdStr);
    onTabChange?.(domainType, tabIdStr);
  }

  function writeHash(domain: DomainType): void {
    if (deepLinkCfg && domain) setMenuDeepLinkHash({ domain: String(domain) }, linkDomains(), deepLinkEnv);
  }

  function denyDeepLink(domain: string): void {
    deepLinkApplied = null;
    clearMenuDeepLinkHash(deepLinkEnv);
    const label = tabOf(domain)?.label || domain;
    if (deepLinkCfg?.onDenied) {
      deepLinkCfg.onDenied({ domain, label });
      return;
    }
    try {
      void openMessageDialog({
        title: 'Acesso não permitido',
        message: `Você não tem permissão para acessar a aba ${label} deste painel. Você será redirecionado para a página inicial do painel.`,
        severity: 'error',
        buttonLabel: 'OK',
        theme: themeMode,
      }).catch(() => undefined);
    } catch {
      // dialog unavailable: the redirect to the default tab already happened
    }
  }

  /** Silent (no events): the host reads getCurrentDomain() to show the first content. */
  function resolveInitialDomain(): void {
    const active = tabOf(currentDomain);
    if (active && !tabVisible(active)) {
      currentDomain = (defaultTab()?.domain ?? null) as DomainType;
      view.setActiveDomain(currentDomain);
    }
    if (!deepLinkCfg) return;
    const loc = deepLinkCfg.location ?? getWindow().location;
    const hash = String(loc?.hash || '');
    const link = parseMenuDeepLinkHash(hash, linkDomains());
    if (!link) {
      // present but invalid / unknown → just remove it
      if (hash && hash !== '#') clearMenuDeepLinkHash(deepLinkEnv);
      return;
    }
    const tab = tabOf(link.domain);
    if (tab && tab.enabled !== false && tabVisible(tab)) {
      initialDeepLink = link;
      deepLinkApplied = link.domain;
      currentDomain = tab.domain;
      view.setActiveDomain(currentDomain);
    } else {
      denyDeepLink(link.domain);
    }
  }

  /** restrict_view arrived / changed: hide what it hides; a hidden active tab hands over. */
  function applyFeatureVisibility(): void {
    applyVisibilityToView();
    const active = tabOf(currentDomain);
    if (!active || tabVisible(active)) return;
    const wasDeepLink = deepLinkApplied === active.domain;
    const next = defaultTab();
    if (next) selectTab(next.domain, next.id);
    if (wasDeepLink) denyDeepLink(String(active.domain));
  }

  /**
   * Bind view events to component logic
   */
  function bindViewEvents(): void {
    // Tab click
    view.on('tab-click', (domain: unknown, tabId: unknown) => {
      const domainType = domain as DomainType;
      const tabIdStr = tabId as string;

      deepLinkApplied = null; // user click: the load-time deep link no longer applies
      if (domainType !== currentDomain) {
        selectTab(domainType, tabIdStr);
      }
      writeHash(domainType);
    });

    // Reports / goals entries
    view.on('reports-click', () => {
      emitEvent('reports-click');
      onReportsClick?.();
    });
    view.on('goals-click', () => {
      emitEvent('goals-click');
      onGoalsClick?.();
    });

    // Theme toggle
    view.on('theme-toggle-click', () => {
      const next: ThemeMode = themeMode === 'dark' ? 'light' : 'dark';
      if (params.themeStorageKey) storeMenuThemeMode(next, params.themeStorageKey);
      // Listeners (this component included) apply the mode from the event.
      getWindow().dispatchEvent(
        new CustomEvent('myio:theme-change', { detail: { mode: next, theme: next } })
      );
      emitEvent('theme-toggle', next);
      onThemeToggle?.(next);
    });

    // Hamburger click
    view.on('hamburger-click', toggleCollapse);

    // Settings click
    view.on('settings-click', () => {
      emitEvent('settings-click');
      onSettingsClick?.();
    });

    // Shopping selector click
    view.on('shopping-selector-click', () => {
      emitEvent('shopping-selector-click');
      onShoppingSelectorClick?.();
    });

    // Logout click
    let loggingOut = false;
    view.on('logout-click', () => {
      emitEvent('logout-click');
      onLogoutClick?.();
      if (!params.logout || loggingOut) return;
      loggingOut = true;
      void performMenuShoppingLogout({
        themeMode,
        ...params.logout,
        onConfirmed: () => {
          view.setLogoutBusy(true);
          params.logout?.onConfirmed?.();
        },
      })
        .catch(() => undefined)
        .then(() => {
          loggingOut = false;
          view.setLogoutBusy(false);
        });
    });
  }

  /**
   * Bind global window events
   */
  function bindGlobalEvents(): void {
    // Listen for theme changes (both event formats)
    getWindow().addEventListener('myio:theme-changed', handleThemeChange);
    getWindow().addEventListener('myio:theme-change', handleThemeChange);

    // Listen for external domain change requests
    getWindow().addEventListener('myio:set-domain', handleExternalDomainChange);

    // RFC-0233: restrict_view may resolve after the menu exists
    if (isFeatureVisible) {
      getWindow().addEventListener('myio:feature-visibility-ready', applyFeatureVisibility);
    }
  }

  /**
   * Handle theme change event
   */
  function handleThemeChange(event: CustomEvent): void {
    const theme = event.detail?.theme || event.detail?.mode;
    if (theme) {
      themeMode = theme;
      element.setAttribute('data-theme', theme);
      view.setThemeMode(theme);
      collapseArrow?.setTheme(theme);
      // Also update version checker theme
      if (versionCheckerInstance?.setTheme) {
        versionCheckerInstance.setTheme(theme);
      }
    }
  }

  /**
   * Handle external domain change request
   */
  function handleExternalDomainChange(event: CustomEvent): void {
    const domain = event.detail?.domain as DomainType;
    if (domain && domain !== currentDomain) {
      instance.setActiveDomain(domain);
    }
  }

  /**
   * Dispatch dashboard state event
   */
  function dispatchDashboardState(domain: DomainType, tabId: string): void {
    const event = new CustomEvent('myio:dashboard-state', {
      // `tab` carries the DOMAIN code — the contract every listener relies on (v-5.2.0 MENU
      // dispatches `{ tab: domain }`; header-shopping and the footer read `detail.tab`). It used
      // to carry the tab element id ("tab-<domain>"), which those listeners took for a domain.
      // The element id stays available as `tabId`.
      detail: {
        domain,
        tab: domain,
        tabId,
        timestamp: Date.now(),
      },
      bubbles: true,
    });
    getWindow().dispatchEvent(event);
  }

  /**
   * Emit event to handlers
   */
  function emitEvent(event: MenuShoppingEventType, ...args: unknown[]): void {
    const handlers = eventHandlers.get(event);
    if (handlers) {
      handlers.forEach((h) => h(...args));
    }
  }

  /**
   * Cleanup function
   */
  function cleanup(): void {
    getWindow().removeEventListener('myio:theme-changed', handleThemeChange);
    getWindow().removeEventListener('myio:theme-change', handleThemeChange);
    getWindow().removeEventListener('myio:set-domain', handleExternalDomainChange);
    getWindow().removeEventListener('myio:feature-visibility-ready', applyFeatureVisibility);
    eventHandlers.clear();
    // Destroy version checker
    if (versionCheckerInstance?.destroy) {
      versionCheckerInstance.destroy();
      versionCheckerInstance = null;
    }
    collapseArrow?.destroy();
    collapseArrow = null;
    view.destroy();
  }

  // Create instance object
  const instance: MenuShoppingInstance = {
    getCurrentDomain(): DomainType {
      return currentDomain;
    },

    setActiveDomain(domain: DomainType): void {
      if (domain !== currentDomain) {
        currentDomain = domain;
        view.setActiveDomain(domain);
        emitEvent('domain-changed', domain);
        dispatchDashboardState(domain, `tab-${domain}`);
        writeHash(domain);
      }
    },

    setThemeMode(mode: ThemeMode): void {
      themeMode = mode;
      view.setThemeMode(mode);
    },

    updateUserInfo(info: MenuShoppingUserInfo): void {
      view.updateUserInfo(info);
    },

    setShoppingName(name: string): void {
      view.setShoppingName(name);
    },

    setCollapsed(isCollapsed: boolean): void {
      collapsed = isCollapsed;
      view.setCollapsed(isCollapsed);
      collapseArrow?.setCollapsed(isCollapsed);
    },

    isCollapsed(): boolean {
      return collapsed;
    },

    setTabEnabled(tabId: string, enabled: boolean): void {
      view.setTabEnabled(tabId, enabled);
    },

    updateSettings(newSettings: Partial<MenuShoppingSettings>): void {
      currentSettings = { ...currentSettings, ...newSettings };
    },

    getSettings(): MenuShoppingSettings {
      return { ...currentSettings };
    },

    setAdminMode(isAdmin: boolean): void {
      view.setAdminMode(isAdmin);
    },

    setTabVisible(tabId: string, visible: boolean): void {
      if (visible) hiddenTabs.delete(tabId);
      else hiddenTabs.add(tabId);
      applyFeatureVisibility();
    },

    setEntryVisible(entry: MenuShoppingEntry, visible: boolean): void {
      if (visible) hiddenEntries.delete(entry);
      else hiddenEntries.add(entry);
      applyVisibilityToView();
    },

    applyFeatureVisibility(): void {
      applyFeatureVisibility();
    },

    getVisibleDomains(): string[] {
      return tabs.filter((t) => t.domain && tabVisible(t)).map((t) => String(t.domain));
    },

    getThemeMode(): ThemeMode {
      return themeMode;
    },

    getDeepLink(): MenuDeepLink | null {
      return initialDeepLink ? { ...initialDeepLink } : null;
    },

    destroy(): void {
      cleanup();
    },

    getElement(): HTMLElement {
      return element;
    },

    on(event: MenuShoppingEventType, handler: MenuShoppingEventHandler): void {
      if (!eventHandlers.has(event)) {
        eventHandlers.set(event, new Set());
      }
      eventHandlers.get(event)!.add(handler);
    },

    off(event: MenuShoppingEventType, handler: MenuShoppingEventHandler): void {
      eventHandlers.get(event)?.delete(handler);
    },
  };

  return instance;
}
