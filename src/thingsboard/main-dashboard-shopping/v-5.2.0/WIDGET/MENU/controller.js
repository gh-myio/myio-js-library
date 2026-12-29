/* global self, window, document, localStorage, sessionStorage, requestAnimationFrame, MutationObserver */

// RFC-0091: Use shared LogHelper from MAIN widget via window.MyIOUtils
const LogHelper = window.MyIOUtils?.LogHelper || {
  log: (...args) => console.log(...args),
  warn: (...args) => console.warn(...args),
  error: (...args) => console.error(...args),
};

// Error toast helper for the MENU (child widget). Reads MyIOToast via the
// window.MyIOUtils bridge (only MAIN_VIEW references window.MyIOLibrary). No
// window.alert fallback — degrade to LogHelper.error when the toast is unavailable.
function toastError(message) {
  const MyIOToast = window.MyIOUtils?.MyIOToast;
  if (MyIOToast?.error) MyIOToast.error(message, 6000);
  else LogHelper.error('[MENU] ' + message);
}

self.onInit = function () {
  // Guard contra re-inicialização (evita footer/listeners duplicados)
  if (self.ctx.$scope.__menuInitialized) {
    LogHelper.log('[MENU] Já inicializado, pulando re-init');
    return;
  }
  self.ctx.$scope.__menuInitialized = true;

  const settings = self.ctx.settings || {};
  const scope = self.ctx.$scope;

  scope.links = settings.links || [];

  // guarda último nome válido para reaproveitar em edge cases
  const STORAGE_KEY = 'myio:current-shopping-name';

  function updateShoppingLabel() {
    const name = getCurrentDashboardTitle();
    setShoppingButtonLabel(name);
  }

  // pega o título do dashboard de forma resiliente (várias versões do TB)
  function getCurrentDashboardTitle() {
    // Primeiro tenta pegar do dashboard (caso um dia alguém ative o título)
    const name =
      self.ctx?.dashboard?.title ||
      self.ctx?.dashboard?.dashboard?.title ||
      self.ctx?.dashboard?.config?.title ||
      self.ctx?.dashboard?.configuration?.title ||
      null;

    console.log('self.ctx?.dashboard', self.ctx?.dashboard);
    console.log('Dashboard title found:', name);
    console.log('Datasources:', self.ctx?.datasources);

    if (name) return name;

    // ✅ Se não estiver no dashboard, pega do datasource principal
    try {
      const ds = self.ctx?.datasources?.[0];
      if (ds?.name) return ds.name.trim();
    } catch {
      // Ignore datasource access errors
    }

    return null;
  }

  function setShoppingButtonLabel(name) {
    const el = document.getElementById('ssb-current-shopping');
    if (!el) return;
    const has = !!(name && name.trim());
    el.textContent = has ? name.trim() : '';
    el.style.display = has ? 'block' : 'none';

    // Keep the collapsed-state hover tooltip (aria-label, see styles.css
    // .collapsed [aria-label]::after) showing the actual current shopping
    // name instead of the generic "Trocar Shopping" — most useful precisely
    // when collapsed, since that's when the name text itself is hidden.
    const btn = document.getElementById('shopping-selector-btn');
    if (btn) {
      btn.setAttribute('aria-label', has ? `Trocar Shopping (atual: ${name.trim()})` : 'Trocar Shopping');
    }
  }

  // chama e persiste o nome atual
  function updateShoppingLabelFromDashboard() {
    const title = getCurrentDashboardTitle();
    if (title) {
      setShoppingButtonLabel(title);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(title));
      } catch {
        // Ignore localStorage errors (quota exceeded, private mode, etc.)
      }
    } else {
      setShoppingButtonLabel(null);
    }
  }

  // Function to get icon for each menu item based on stateId
  scope.getMenuIcon = function (stateId) {
    const icons = {
      telemetry_content: '⚡',
      water_content: '💧',
      temperature_content: '🌡️',
      alarm_content: '🔔',
      metas_content: '🎯',
      customer3d_modal: '🏬', // RFC-0245
      automation_content: '🎛️', // RFC-0246
    };
    return icons[stateId] || '📄';
  };

  // Hamburger menu toggle
  const hamburgerBtn = document.querySelector('.hamburger-btn');
  const menuRoot = document.querySelector('.shops-menu-root');
  let isMenuCollapsed = false;

  // Theme palette (window.MyIOUtils.theme, from createMyIOTheme in MAIN_VIEW):
  // aplica as CSS vars --myio-brand-* no root do MENU para que o item ativo/
  // selecionado (.menu-item.active → var(--brand) = var(--myio-brand-700)) siga
  // o accent do dashboard em vez do roxo MYIO fixo. Sem tema configurado, os
  // fallbacks var(..., #3e1a7d) do styles.css preservam o visual atual.
  (function applyMenuTheme() {
    try {
      const theme = window.MyIOUtils?.theme;
      if (!theme || typeof theme.cssVars !== 'function') return; // fallbacks preservam o roxo atual
      const vars = theme.cssVars();
      if (!vars) return;
      const targets = [menuRoot, self.ctx?.$container?.[0]].filter(Boolean);
      targets.forEach((el) => {
        Object.entries(vars).forEach(([k, v]) => {
          if (k && k.startsWith('--') && typeof v === 'string') el.style.setProperty(k, v);
        });
      });
      LogHelper.log('[MENU] theme palette applied to menu root:', { accent: theme.accent });
    } catch (themeErr) {
      LogHelper.warn('[MENU] theme palette apply failed (keeping default purple):', themeErr?.message);
    }
  })();

  // Shared by the hamburger button AND the floating collapse arrow — both
  // trigger the exact same collapse/expand behavior.
  function toggleMenuCollapse() {
    isMenuCollapsed = !isMenuCollapsed;

    if (isMenuCollapsed) {
      menuRoot.classList.add('collapsed');
      LogHelper.log('[MENU] Menu collapsed');
    } else {
      menuRoot.classList.remove('collapsed');
      LogHelper.log('[MENU] Menu expanded');
    }

    if (collapseArrowBtn) {
      collapseArrowBtn.classList.toggle('is-collapsed', isMenuCollapsed);
      collapseArrowBtn.title = isMenuCollapsed ? 'Expandir menu' : 'Recolher menu';
      collapseArrowBtn.setAttribute('aria-label', collapseArrowBtn.title);
    }
    // Reposition on the next frame — the menu's width transitions, so wait a
    // tick for layout to settle before reading its new boundingClientRect.
    requestAnimationFrame(positionCollapseArrow);

    // Emit event to notify other widgets (like MAIN_VIEW)
    window.dispatchEvent(
      new CustomEvent('myio:menu-toggle', {
        detail: { collapsed: isMenuCollapsed },
      })
    );
  }

  if (hamburgerBtn && menuRoot) {
    hamburgerBtn.addEventListener('click', function (e) {
      e.preventDefault();
      toggleMenuCollapse();
    });
  }

  // Floating collapse-arrow toggle — same action as the hamburger, but
  // rendered as a small circular button straddling the menu's right edge
  // (50% inside, 50% outside), matching sidebar-collapse patterns from other
  // admin UIs. MUST live outside .shops-menu-root: the ThingsBoard widget
  // frame around the menu has overflow:hidden (confirmed live via CDP), so a
  // half-outside element placed *inside* the menu gets silently clipped —
  // exactly the bug that made the footer buttons disappear when collapsed.
  // Appended to document.body instead, `position:fixed`, JS-positioned.
  let collapseArrowBtn = null;

  // The button lives in document.body, OUTSIDE this widget's own Angular
  // component tree — this widget's own `templateCss` is view-encapsulation
  // scoped by Angular to elements *inside* the component, so it silently
  // never matches an externally-appended body child (confirmed live: the
  // button's `position:fixed` inline style was set correctly, but computed
  // `position` never actually applied — it just fell into normal document
  // flow at the bottom of <body>). A plain, unscoped <style> tag bypasses
  // that scoping entirely — same pattern already used by the premium modals
  // (e.g. openGenericModal.ts's injectDialogStyles()).
  function injectMenuCollapseArrowStyles() {
    if (document.getElementById('menu-collapse-arrow-styles')) return;
    const style = document.createElement('style');
    style.id = 'menu-collapse-arrow-styles';
    style.textContent = `
      .menu-collapse-arrow {
        position: fixed;
        /* Vertical pill instead of a circle — same 50%-in/50%-out straddle,
           but a much taller click/touch target (was a 22x22 circle, easy to
           miss). Pattern matches VS Code / Notion sidebar collapse handles. */
        width: 28px;
        height: 60px;
        border-radius: 10px;
        border: 1px solid #d5d8de;
        background: #e9ebef;
        color: #4b5060;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        cursor: pointer;
        box-shadow: 0 1px 6px rgba(31, 28, 53, 0.18);
        /* Quieter at rest than the old circle (this is a much bigger shape,
           full-strength all the time would read as heavy/intrusive on the
           menu edge) — full opacity only on hover/focus. */
        opacity: 0.6;
        /* Must stay BELOW every overlay/modal — busy overlays (99999), premium
           modals (999999) and also the lower ones: TemperatureModal overlay is
           9998 (found live: at 10000 the arrow showed on top of its backdrop)
           and Angular Material's cdk-overlay-container (TB dialogs/menus) is
           1000. 999 still clears dashboard widget content (max seen: 150,
           .tb-widget-actions). */
        z-index: 999;
        transition: background 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease;
      }
      .menu-collapse-arrow:hover,
      .menu-collapse-arrow:focus-visible {
        opacity: 1;
      }
      .menu-collapse-arrow:hover {
        background: #dde0e6;
        box-shadow: 0 2px 10px rgba(31, 28, 53, 0.22);
      }
      .menu-collapse-arrow:focus-visible {
        outline: 3px solid rgba(123, 93, 251, 0.4);
        outline-offset: 2px;
      }
      .menu-collapse-arrow .menu-collapse-arrow__icon {
        font-size: 12px;
        line-height: 1;
        transition: transform 0.2s ease;
      }
      .menu-collapse-arrow.is-collapsed .menu-collapse-arrow__icon {
        transform: rotate(180deg);
      }
    `;
    document.head.appendChild(style);
  }

  function positionCollapseArrow() {
    if (!collapseArrowBtn || !menuRoot) return;
    const rect = menuRoot.getBoundingClientRect();
    // Width != height now (vertical pill, not a circle) — straddle the edge
    // using half the button's own width, and vertically center it using half
    // its own height, instead of reusing one "half" value for both axes.
    const halfWidth = collapseArrowBtn.offsetWidth / 2 || 14;
    const halfHeight = collapseArrowBtn.offsetHeight / 2 || 30;
    collapseArrowBtn.style.left = Math.round(rect.right - halfWidth) + 'px';
    collapseArrowBtn.style.top = Math.round(rect.top + rect.height / 2 - halfHeight) + 'px';
  }

  (function initCollapseArrow() {
    // Idempotent: remove any leftover instance from a previous init (mirrors
    // the lib-version-display guard above) — this button lives in
    // document.body, outside the widget's own DOM, so TB re-running onInit
    // wouldn't naturally clean it up on its own.
    const existing = document.getElementById('menu-collapse-arrow');
    if (existing) existing.remove();

    if (!menuRoot) return;

    injectMenuCollapseArrowStyles();

    collapseArrowBtn = document.createElement('button');
    collapseArrowBtn.id = 'menu-collapse-arrow';
    collapseArrowBtn.type = 'button';
    collapseArrowBtn.className = 'menu-collapse-arrow';
    collapseArrowBtn.title = 'Recolher menu';
    collapseArrowBtn.setAttribute('aria-label', 'Recolher menu');
    collapseArrowBtn.innerHTML = '<span class="menu-collapse-arrow__icon">‹</span>';
    collapseArrowBtn.addEventListener('click', function (e) {
      e.preventDefault();
      toggleMenuCollapse();
    });

    document.body.appendChild(collapseArrowBtn);
    positionCollapseArrow();

    window.addEventListener('resize', positionCollapseArrow);
    // The menu's own width can also change without a window resize (e.g. the
    // dashboard layout reflowing) — a lightweight polling fallback keeps the
    // arrow glued to the edge without needing a ResizeObserver dependency.
    const repositionInterval = setInterval(positionCollapseArrow, 500);

    const oldDestroy2 = self.onDestroy;
    self.onDestroy = function () {
      if (typeof oldDestroy2 === 'function') oldDestroy2();
      window.removeEventListener('resize', positionCollapseArrow);
      clearInterval(repositionInterval);
      if (collapseArrowBtn) {
        collapseArrowBtn.remove();
        collapseArrowBtn = null;
      }
    };
  })();

  // Hover tooltip for the icon-only footer buttons (+ lib version) when the
  // menu is collapsed. A CSS-only ::after tooltip (position:relative on the
  // button, absolute child) was tried first but reads its content from
  // `aria-label` and extends past the collapsed menu's 48px width — the same
  // overflow:hidden clipping bug that made the footer buttons themselves
  // disappear. Fixed the same way as the collapse arrow: a single floating
  // element appended to document.body, `position:fixed`, JS-positioned next
  // to whichever button is hovered, with its own unscoped injected <style>.
  let hoverTooltipEl = null;

  function injectCollapseHoverTooltipStyles() {
    if (document.getElementById('menu-collapse-tooltip-styles')) return;
    const style = document.createElement('style');
    style.id = 'menu-collapse-tooltip-styles';
    style.textContent = `
      .menu-collapse-hover-tooltip {
        position: fixed;
        background: #1e2638;
        color: #fff;
        font: 500 11px/1.4 'Nunito', system-ui, sans-serif;
        white-space: nowrap;
        padding: 4px 8px;
        border-radius: 5px;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.12s ease;
        z-index: 10001;
      }
      .menu-collapse-hover-tooltip.is-visible {
        opacity: 1;
      }
    `;
    document.head.appendChild(style);
  }

  function ensureHoverTooltipEl() {
    if (hoverTooltipEl) return hoverTooltipEl;
    injectCollapseHoverTooltipStyles();
    hoverTooltipEl = document.createElement('div');
    hoverTooltipEl.id = 'menu-collapse-hover-tooltip';
    hoverTooltipEl.className = 'menu-collapse-hover-tooltip';
    document.body.appendChild(hoverTooltipEl);
    return hoverTooltipEl;
  }

  function showHoverTooltipFor(targetEl, text) {
    if (!isMenuCollapsed || !text) return;
    const tip = ensureHoverTooltipEl();
    tip.textContent = text;
    const rect = targetEl.getBoundingClientRect();
    tip.style.left = Math.round(rect.right + 10) + 'px';
    tip.style.top = Math.round(rect.top + rect.height / 2) + 'px';
    tip.style.transform = 'translateY(-50%)';
    tip.classList.add('is-visible');
  }

  function hideHoverTooltip() {
    if (hoverTooltipEl) hoverTooltipEl.classList.remove('is-visible');
  }

  // Delegated on menuRoot (capture phase, since mouseover/mouseout are used
  // instead of non-bubbling mouseenter/mouseleave) rather than bound directly
  // to each button: #shopping-selector-btn and #settings-menu-btn are created
  // asynchronously later in onInit (inside fetchUserInfo()), so binding here
  // at init time would silently find them null. Delegation also survives TB
  // re-running onInit and rebuilding these buttons.
  const HOVER_TOOLTIP_SELECTOR = '#shopping-selector-btn, #settings-menu-btn, .logout-btn, #lib-version-display';

  (function initCollapseHoverTooltip() {
    if (!menuRoot) return;

    menuRoot.addEventListener('mouseover', (e) => {
      const el = e.target.closest(HOVER_TOOLTIP_SELECTOR);
      if (!el || !menuRoot.contains(el)) return;
      const text = el.getAttribute('aria-label') || el.querySelector('[aria-label]')?.getAttribute('aria-label');
      showHoverTooltipFor(el, text);
    });

    menuRoot.addEventListener('mouseout', (e) => {
      const el = e.target.closest(HOVER_TOOLTIP_SELECTOR);
      if (!el) return;
      hideHoverTooltip();
    });

    const oldDestroy3 = self.onDestroy;
    self.onDestroy = function () {
      if (typeof oldDestroy3 === 'function') oldDestroy3();
      if (hoverTooltipEl) {
        hoverTooltipEl.remove();
        hoverTooltipEl = null;
      }
    };
  })();

  // RFC-0239: Reports Hub (lib) handle — closed on widget teardown
  let _reportsHubHandle = null;
  (function wireReportsHubTeardown() {
    const oldDestroyReports = self.onDestroy;
    self.onDestroy = function () {
      if (typeof oldDestroyReports === 'function') oldDestroyReports();
      try {
        _reportsHubHandle?.close();
      } catch {
        /* hub already gone */
      }
      _reportsHubHandle = null;
    };
  })();

  // Shared auth headers helper (used by fetchUserInfo and openIntegrationSetupModal)
  function buildAuthHeaders() {
    const token = localStorage.getItem('jwt_token');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['X-Authorization'] = 'Bearer ' + token;
    return headers;
  }

  // RFC-0241: usuário logado (preenchido por fetchUserInfo) — usado para criar o ⚙️ também
  // para SuperAdmin sem isUserAdmin quando a MAIN resolver o perfil depois.
  let _settingsUser = null;

  // Fetch and display user info
  fetchUserInfo();

  async function fetchUserInfo() {
    try {
      const response = await fetch('/api/auth/user', {
        method: 'GET',
        headers: buildAuthHeaders(),
        credentials: 'include',
      });

      if (!response.ok) {
        LogHelper.warn('[MENU] /api/auth/user status:', response.status);
        if (response.status === 401) {
          // token expirado/invalidado → força login
          localStorage.removeItem('jwt_token');
          sessionStorage.clear();
          window.location.href = '/login';
          return;
        }
        throw new Error(`Failed to fetch user info: ${response.status}`);
      }

      const user = await response.json();
      console.log('user >>>>>>>>>>>>>>>>', user);

      // Atualiza UI do usuário imediatamente (mesmo que a busca de atributos falhe)
      const userNameEl = document.getElementById('user-name');
      const userEmailEl = document.getElementById('user-email');

      if (userNameEl) {
        const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || 'Usuário';
        userNameEl.textContent = fullName;
      }
      if (userEmailEl && user?.email) {
        userEmailEl.textContent = user.email;
      }

      // RFC-0064: Check if user is TENANT_ADMIN first (skip attributes fetch)
      let isUserAdmin = false;
      if (user.authority === 'TENANT_ADMIN') {
        LogHelper.log('[MENU] User is TENANT_ADMIN - granting admin access without attributes check');
        isUserAdmin = true;
      } else {
        // isUserAdmin é permissão do USUÁRIO (USER SERVER_SCOPE), nunca do CUSTOMER:
        // no customer a flag liberava admin a todos os usuários do shopping.
        try {
          const attrRes = await fetch(
            `/api/plugins/telemetry/USER/${user.id.id}/values/attributes/SERVER_SCOPE?keys=isUserAdmin`,
            {
              method: 'GET',
              headers: buildAuthHeaders(),
              credentials: 'include',
            }
          );

          if (attrRes.ok) {
            // pode vir vazio ou não-JSON em alguns casos; defenda o parse
            const userAttributes = await attrRes.json().catch(() => []);
            LogHelper.log('[MENU] User attributes received:', userAttributes);

            if (Array.isArray(userAttributes)) {
              for (const attr of userAttributes) {
                if (attr && attr.key === 'isUserAdmin') {
                  isUserAdmin = attr.value === true || attr.value === 'true';
                  break;
                }
              }
            }
          } else if (attrRes.status === 400 || attrRes.status === 404) {
            // Sem atributos → segue fluxo normal
            LogHelper.warn('[MENU] USER attributes not found (400/404). Proceeding without admin.');
          } else if (attrRes.status === 401) {
            // token expirado durante a segunda chamada
            localStorage.removeItem('jwt_token');
            sessionStorage.clear();
            window.location.href = '/login';
            return;
          } else {
            LogHelper.warn('[MENU] Unexpected attributes status:', attrRes.status);
          }
        } catch (attrErr) {
          // Não quebre a exibição do usuário por causa dos atributos
          LogHelper.warn('[MENU] Ignoring attributes error:', attrErr);
        }
      } // End of else block (non-TENANT_ADMIN users)

      // Habilita botão de troca de shopping apenas para admin
      if (isUserAdmin) {
        LogHelper.log('[MENU] User admin detected - enabling shopping selector and settings buttons');
        addShoppingSelectorButton();
        addSettingsMenuButton(user); // RFC-0108: Consolidated settings menu
        _applySettingsButtonVisibility(); // RFC-0233: check immediately in case restrict_view already resolved
        updateShoppingLabel();
      }

      // RFC-0241: SuperAdmin (@myio.com.br) sem isUserAdmin também recebe o ⚙️ (card
      // "Metas e Tarifas"). Checa já e de novo em myio:user-info-ready (a MAIN não aguarda
      // detectSuperAdmin) — check-immediately-and-subscribe.
      _settingsUser = user;
      _ensureSettingsButtonForSuperAdmin();

      // (RFC-0181: reports intercept is handled inside changeDashboardState)
    } catch (err) {
      LogHelper.error('[MENU] Error fetching user info:', err);

      // Fallback UI
      const userNameEl = document.getElementById('user-name');
      const userEmailEl = document.getElementById('user-email');

      if (userNameEl) userNameEl.textContent = 'Usuário';
      if (userEmailEl) userEmailEl.textContent = '';
    }
  }

  // RFC-0042: State ID to Domain mapping
  const DOMAIN_BY_STATE = {
    telemetry_content: 'energy',
    water_content: 'water',
    devices_manuals: 'manual', // devices *_MANUAL (energia + água), TELEMETRY com label "…_MANUAL"
    temperature_content: 'temperature',
    alarm_content: 'alarm',
    automation_content: 'automation', // RFC-0246 (link dinâmico; conteúdo montado pela MAIN, sem estado no TB)
  };

  // RFC-0233: per-user feature visibility (restrict_view) — MENU consumer.
  // Reuses the same domain map above, plus the exact same Relatórios/Metas
  // label-regex heuristic changeDashboardState() already uses to intercept
  // those two clicks (no stable featureKey on links[] yet — see RFC's
  // "Unresolved questions" #4).
  const MENU_KEY_BY_DOMAIN = { energy: 'energy', water: 'water', temperature: 'temperature', alarm: 'alarms' };
  const _originalMenuLinks = settings.links || [];

  function _menuFeatureKeyForLink(link) {
    const content = link?.content || '';
    if (/relat/i.test(content)) return 'reports';
    if (/metas/i.test(content)) return 'goals';
    const domain = DOMAIN_BY_STATE[link?.stateId];
    return domain ? MENU_KEY_BY_DOMAIN[domain] : null;
  }

  // RFC-0245: Customer 3D — link dinâmico "3D". Não vem de settings.links: só existe quando a MAIN
  // resolveu que o cliente tem o 3D habilitado no GCDR e o usuário tem a permissão
  // (window.MyIOUtils.customer3d). restrict_view (menu.customer3d) ainda pode esconder.
  const CUSTOMER3D_STATE_ID = 'customer3d_modal';
  const CUSTOMER3D_MENU_LINK = { content: '3D', stateId: CUSTOMER3D_STATE_ID, enableLink: false };
  let _customer3dHandle = null;

  function _isCustomer3DLinkVisible() {
    const m = window.MyIOUtils?.customer3d;
    if (!m || !m.ready || !m.enabled || !m.canView || typeof m.open !== 'function') return false;
    const isFV = window.MyIOUtils?.isFeatureVisible;
    return !isFV || isFV(['menu', 'customer3d']);
  }

  // RFC-0246: Automação — link dinâmico "Automação". Como o 3D, não vem de settings.links: só existe
  // quando a MAIN resolveu que o cliente tem a automação habilitada no GCDR e o usuário pode ver
  // (window.MyIOUtils.automation). restrict_view (menu.automation) ainda pode esconder.
  // Diferente do 3D, é uma ABA: troca o conteúdo no lugar do TELEMETRY.
  const AUTOMATION_STATE_ID = 'automation_content';
  const AUTOMATION_MENU_LINK = { content: 'Automação', stateId: AUTOMATION_STATE_ID, enableLink: false };

  function _isAutomationLinkVisible() {
    const m = window.MyIOUtils?.automation;
    if (!m || !m.ready || !m.enabled || !m.canView || typeof m.mount !== 'function') return false;
    const isFV = window.MyIOUtils?.isFeatureVisible;
    return !isFV || isFV(['menu', 'automation']);
  }

  function openCustomer3DFromMenu() {
    // Segundo clique fecha, como no Relatórios.
    if (_customer3dHandle) {
      try {
        _customer3dHandle.close();
      } catch {
        /* já fechado */
      }
      _customer3dHandle = null;
      return;
    }
    const m = window.MyIOUtils?.customer3d;
    if (!_isCustomer3DLinkVisible()) {
      toastError('Visão 3D indisponível para este cliente ou usuário.');
      return;
    }
    try {
      _customer3dHandle = m.open();
      // openCustomer3DModal não avisa o fechamento por Esc/×; zera o handle quando o overlay sai do DOM.
      const overlay = document.querySelector('.myio-customer3d-overlay');
      if (overlay && typeof MutationObserver === 'function') {
        const mo = new MutationObserver(() => {
          if (!overlay.isConnected) {
            _customer3dHandle = null;
            mo.disconnect();
          }
        });
        mo.observe(overlay.parentNode || document.body, { childList: true });
      }
    } catch (err) {
      _customer3dHandle = null;
      LogHelper.error('[MENU RFC-0245] Customer 3D failed to open:', err?.message || err);
      toastError('Não foi possível abrir a visão 3D agora.');
    }
  }

  function applyMenuFeatureVisibility() {
    const isFV = window.MyIOUtils?.isFeatureVisible;
    const show3d = _isCustomer3DLinkVisible();
    const has3d = (scope.links || []).indexOf(CUSTOMER3D_MENU_LINK) >= 0;
    const showAuto = _isAutomationLinkVisible();
    const hasAuto = (scope.links || []).indexOf(AUTOMATION_MENU_LINK) >= 0;
    // resolver not attached yet and no dynamic link to add or remove — nothing to do
    if (!isFV && !show3d && !has3d && !showAuto && !hasAuto) return;
    const base = isFV
      ? _originalMenuLinks.filter((link) => {
          const key = _menuFeatureKeyForLink(link);
          return !key || isFV(['menu', key]);
        })
      : _originalMenuLinks;
    const dynamic = [];
    if (showAuto) dynamic.push(AUTOMATION_MENU_LINK);
    if (show3d) dynamic.push(CUSTOMER3D_MENU_LINK);
    scope.links = dynamic.length ? base.concat(dynamic) : base;
    self.ctx.detectChanges?.();
  }

  function _applySettingsButtonVisibility() {
    const isFV = window.MyIOUtils?.isFeatureVisible;
    const visible = !isFV || isFV(['menu', 'settings']);
    const btn = document.getElementById('settings-menu-btn');
    if (btn) btn.style.display = visible ? '' : 'none';
  }

  // Check immediately (MAIN_VIEW may have resolved restrict_view before this
  // widget's onInit ran) and subscribe (MENU may have initialized first) —
  // mirrors _applyPresetupVisibility's check-immediately-and-subscribe idiom.
  applyMenuFeatureVisibility();
  window.addEventListener('myio:feature-visibility-ready', () => {
    applyMenuFeatureVisibility();
    _applySettingsButtonVisibility();
  });
  // RFC-0245: a MAIN resolve o Customer 3D de forma assíncrona (GCDR + permissões).
  window.addEventListener('myio:customer3d-ready', applyMenuFeatureVisibility);
  // RFC-0246: idem para a aba Automação.
  window.addEventListener('myio:automation-ready', () => {
    applyMenuFeatureVisibility();
    _openAutomationFromHash();
  });

  // ===================== ED-1400: deep link no hash (#<domain>[&settings&<tbId>])
  // Parser/escrita moram na MAIN_VIEW (MyIOUtils.getDeepLink / setDeepLinkHash).
  function writeDomainDeepLinkHash(domain) {
    try {
      if (typeof window.MyIOUtils?.setDeepLinkHash === 'function') {
        window.MyIOUtils.setDeepLinkHash({ domain });
        return;
      }
      // fallback (MAIN sem o helper): troca só o hash, sem reload
      const frag = `#${domain}`;
      if (window.location.hash === frag) return;
      window.history.replaceState(window.history.state, '', String(window.location.href).split('#')[0] + frag);
    } catch (err) {
      LogHelper.warn('[MENU] ED-1400: falha ao gravar hash:', err);
    }
  }

  // RFC-0246: trilha '#automation'. A aba só existe depois que a MAIN consulta o GCDR, então o
  // link direto é atendido quando 'myio:automation-ready' chega (uma única vez, e só se o hash
  // inicial era '#automation').
  const AUTOMATION_HASH = '#automation';
  let _automationHashPending =
    window.__myioAutomationHashPending === true ||
    String(window.location.hash || '').toLowerCase() === AUTOMATION_HASH;
  window.__myioAutomationHashPending = false; // consumido: vale só para este carregamento

  function writeAutomationHash() {
    try {
      if (window.location.hash === AUTOMATION_HASH) return;
      window.history.replaceState(
        window.history.state,
        '',
        String(window.location.href).split('#')[0] + AUTOMATION_HASH
      );
    } catch (err) {
      LogHelper.warn('[MENU RFC-0246] falha ao gravar hash:', err);
    }
  }

  function _openAutomationFromHash() {
    if (!_automationHashPending) return;
    const idx = (scope.links || []).indexOf(AUTOMATION_MENU_LINK);
    if (idx < 0) return; // ainda não visível (ou sem permissão): fica na aba padrão
    _automationHashPending = false;
    scope.changeDashboardState({ preventDefault() {}, __deepLink: true }, AUTOMATION_STATE_ID, idx);
    self.ctx.detectChanges?.();
  }
  // A MAIN pode ter resolvido a automação antes deste widget iniciar (evento já passou).
  setTimeout(_openAutomationFromHash, 0);

  // Relatórios / Metas abrem modais (interceptados em changeDashboardState) — nunca são aba
  function isInterceptedMenuLink(link) {
    const content = (link && link.content) || '';
    return /relat/i.test(content) || /metas/i.test(content) || link?.stateId === CUSTOMER3D_STATE_ID;
  }

  /** Índice (em links já filtrados por restrict_view) da aba do deep link, ou -1 */
  function findDeepLinkMenuIndex(links, deepLink) {
    if (!deepLink || !deepLink.domain || !Array.isArray(links)) return -1;
    return links.findIndex(
      (link) => link && !isInterceptedMenuLink(link) && DOMAIN_BY_STATE[link.stateId] === deepLink.domain
    );
  }

  // Domínio aplicado pelo deep link no carregamento (até o primeiro clique do usuário)
  let _deepLinkAppliedDomain = null;

  const DEEP_LINK_TAB_LABELS = {
    energy: 'Energia',
    water: 'Água',
    temperature: 'Temperatura',
    alarm: 'Alarmes',
    manual: 'Disp. Manuais',
  };

  /** Nome da aba como aparece no MENU (links originais, antes do restrict_view) */
  function deepLinkTabName(domain) {
    const link = _originalMenuLinks.find(
      (l) => l && !isInterceptedMenuLink(l) && DOMAIN_BY_STATE[l.stateId] === domain
    );
    const text = String((link && link.content) || '')
      .replace(/<[^>]*>/g, '')
      .trim();
    return text || DEEP_LINK_TAB_LABELS[domain] || domain;
  }

  /** URL do dashboard sem trilha ('#…' removido), sem reload */
  function clearDeepLinkHashFromMenu() {
    try {
      if (typeof window.MyIOUtils?.clearDeepLinkHash === 'function') {
        window.MyIOUtils.clearDeepLinkHash();
        return;
      }
      const href = String(window.location.href);
      if (href.includes('#')) window.history.replaceState(window.history.state, '', href.split('#')[0]);
    } catch (err) {
      LogHelper.warn('[MENU] ED-1400: falha ao limpar hash:', err);
    }
  }

  /** Seleciona a aba padrão (1ª visível com domínio) sem gravar trilha no hash */
  function selectDefaultMenuTab() {
    const idx = (scope.links || []).findIndex(
      (link) => link && !isInterceptedMenuLink(link) && DOMAIN_BY_STATE[link.stateId]
    );
    if (idx < 0) return false;
    scope.changeDashboardState(
      { preventDefault() {}, __deepLink: true, __deepLinkNoHash: true },
      scope.links[idx].stateId,
      idx
    );
    self.ctx.detectChanges?.();
    return true;
  }

  /**
   * Deep link para aba que o usuário NÃO pode ver (restrict_view): cancela a pendência de
   * Configurações, limpa o hash, volta para a aba padrão (MENU + conteúdo + dashboard-state →
   * orquestrador/HEADER) e avisa no diálogo premium. Retorna se a aba padrão foi selecionada.
   */
  function denyDeepLinkTab(domain) {
    LogHelper.warn(`[MENU] ED-1400: deep link para aba restrita (${domain}) — redirecionando para a aba padrão`);
    window.__myioDeepLinkPending = null;
    _deepLinkAppliedDomain = null;
    clearDeepLinkHashFromMenu();
    const selected = selectDefaultMenuTab();

    const title = 'Acesso não permitido';
    const message = `Você não tem permissão para acessar a aba ${deepLinkTabName(
      domain
    )} deste painel. Você será redirecionado para a página inicial do painel.`;
    const openMessageDialog = window.MyIOUtils?.openMessageDialog;
    if (typeof openMessageDialog === 'function') {
      try {
        Promise.resolve(openMessageDialog({ title, message, severity: 'error', buttonLabel: 'OK' })).catch((err) =>
          LogHelper.warn('[MENU] ED-1400: diálogo de permissão falhou:', err)
        );
      } catch (err) {
        LogHelper.warn('[MENU] ED-1400: diálogo de permissão falhou:', err);
      }
    } else {
      LogHelper.warn(`[MENU] ED-1400: ${title} — ${message}`);
    }
    return selected;
  }

  // restrict_view chegou depois e escondeu a aba do deep link → mesmo tratamento de aba restrita
  function _onDeepLinkFeatureVisibility() {
    const applied = _deepLinkAppliedDomain;
    if (!applied) return;
    _deepLinkAppliedDomain = null;
    if (findDeepLinkMenuIndex(scope.links, { domain: applied }) >= 0) return;
    denyDeepLinkTab(applied);
  }
  // registrado DEPOIS do applyMenuFeatureVisibility acima (roda com scope.links já filtrado)
  window.addEventListener('myio:feature-visibility-ready', _onDeepLinkFeatureVisibility);
  (function wireDeepLinkTeardown() {
    const oldDestroyDeepLink = self.onDestroy;
    self.onDestroy = function () {
      if (typeof oldDestroyDeepLink === 'function') oldDestroyDeepLink();
      window.removeEventListener('myio:feature-visibility-ready', _onDeepLinkFeatureVisibility);
    };
  })();

  // RFC-0241: ⚙️ para SuperAdmin sem isUserAdmin (addSettingsMenuButton é idempotente).
  function _ensureSettingsButtonForSuperAdmin() {
    if (!_settingsUser || window.MyIOUtils?.SuperAdmin !== true) return;
    addSettingsMenuButton(_settingsUser);
    _applySettingsButtonVisibility();
  }
  // RFC-0241: "Metas × Consumo" do picker Metas e Tarifas — a MAIN pede por evento e o
  // MENU reaproveita a implementação única do GoalsModal (openGoalsModal).
  const _onOpenGoalsModalRequest = () => openGoalsModal();
  window.addEventListener('myio:user-info-ready', _ensureSettingsButtonForSuperAdmin);
  window.addEventListener('myio:open-goals-modal', _onOpenGoalsModalRequest);
  (function wireGoalsTariffsTeardown() {
    const oldDestroyGoalsTariffs = self.onDestroy;
    self.onDestroy = function () {
      if (typeof oldDestroyGoalsTariffs === 'function') oldDestroyGoalsTariffs();
      window.removeEventListener('myio:user-info-ready', _ensureSettingsButtonForSuperAdmin);
      window.removeEventListener('myio:open-goals-modal', _onOpenGoalsModalRequest);
    };
  })();

  scope.changeDashboardState = function (e, stateId, index) {
    e.preventDefault();

    // RFC-0181: Intercept Relatórios link — open picker instead of navigating
    const clickedLink = scope.links[index];
    // RFC-0245: link dinâmico "3D" abre a modal da planta 3D (nunca é aba)
    if (clickedLink && clickedLink.stateId === CUSTOMER3D_STATE_ID) {
      LogHelper.log('[MENU RFC-0245] 3D clicked – opening Customer 3D modal');
      openCustomer3DFromMenu();
      return;
    }
    if (clickedLink && /relat/i.test(clickedLink.content || '')) {
      LogHelper.log('[MENU RFC-0181] Relatórios link clicked – opening reports picker');
      openReportsPickerModal();
      return;
    }

    if (clickedLink && /metas/i.test(clickedLink.content || '')) {
      LogHelper.log('[MENU] Metas clicked – abrindo modal de consumo 7 dias');
      openGoalsModal();
      return;
    }

    // Marca o link selecionado e desmarca os outros
    scope.links.forEach((link, i) => (link.enableLink = i === index));

    // RFC-0042: Notify orchestrator of tab change
    const domain = DOMAIN_BY_STATE[stateId];

    // ALWAYS dispatch event, even for null domain (alarms, etc)
    // This ensures HEADER can disable buttons for unsupported domains
    //LogHelper.log(`[MENU] Tab changed to domain: ${domain || 'null (unsupported)'}`);
    window.dispatchEvent(
      new CustomEvent('myio:dashboard-state', {
        detail: { tab: domain },
      })
    );

    // ED-1400: trilha no hash (#energy, #water, …) — só abas com domínio. Seleção vinda de um
    // deep link de Configurações mantém o '&settings&<tbId>' (o TELEMETRY ainda vai abrir o modal).
    if (!e || !e.__deepLink) _deepLinkAppliedDomain = null; // clique do usuário: fallback não se aplica
    // RFC-0246: a Automação grava '#automation' direto (o helper da MAIN só conhece os domínios de
    // telemetria); a volta pelo link é tratada em _openAutomationFromHash.
    if (domain === 'automation') writeAutomationHash();
    else if (domain && !(e && (e.__deepLinkSettings || e.__deepLinkNoHash))) writeDomainDeepLinkHash(domain);

    // RFC-0246: saindo da Automação (aberta por show/hide) para outra aba: devolve o container da aba
    // de destino antes de seguir, porque a navegação por estado do TB não mexe nesses containers.
    if (stateId !== AUTOMATION_STATE_ID) {
      try {
        const autoDiv = document.querySelector(`[data-content-state="${AUTOMATION_STATE_ID}"]`);
        if (autoDiv && autoDiv.style.display !== 'none') {
          autoDiv.style.display = 'none';
          const target = autoDiv.parentElement?.querySelector(`[data-content-state="${stateId}"]`);
          if (target) target.style.display = 'block';
        }
      } catch (err) {
        LogHelper.warn('[MENU RFC-0246] Falha ao ocultar a Automação:', err);
      }
    }

    // RFC-0053: Navegação via Estados do ThingsBoard (preferido)
    // RFC-0246: 'automation_content' não é estado do dashboard no TB — sempre pelo show/hide abaixo.
    try {
      if (
        stateId !== AUTOMATION_STATE_ID &&
        self.ctx?.dashboard &&
        typeof self.ctx.dashboard.openDashboardState === 'function'
      ) {
        LogHelper.log(`[MENU] RFC-0053: Navegando para estado TB: ${stateId}`);
        self.ctx.dashboard.openDashboardState(stateId);
        return; // já navegou via TB; não usar fallback
      }
    } catch (err) {
      LogHelper.warn('[MENU] RFC-0053: openDashboardState indisponível:', err);
    }

    // RFC-0053: Use content containers with show/hide logic (no iframes!)
    try {
      const main = document.getElementsByTagName('main')[0];
      if (!main) {
        LogHelper.error('[MENU] <main> element not found in DOM');
        return;
      }

      // Find all content containers with data-content-state attribute
      const allContents = main.querySelectorAll('[data-content-state]');

      if (allContents.length === 0) {
        LogHelper.error('[MENU] No content containers found with data-content-state attribute');
        main.innerHTML = `<div style="padding: 20px; text-align: center; color: #666;">
          <p><strong>Error: Content containers not configured</strong></p>
          <p>Expected containers with data-content-state attribute in MAIN_VIEW template.html</p>
        </div>`;
        return;
      }

      // Hide all content containers
      allContents.forEach((content) => {
        content.style.display = 'none';
      });

      // Show target container
      const targetContent = main.querySelector(`[data-content-state="${stateId}"]`);
      if (targetContent) {
        main.querySelector('.myio-menu-state-missing')?.remove();
        targetContent.style.display = 'block';
        LogHelper.log(`[MENU] ✅ RFC-0053: Showing content container for ${stateId} (no iframe!)`);
      } else {
        LogHelper.warn(`[MENU] Content container not found for ${stateId}`);
        // Não destruir o <main> (innerHTML apagava todos os containers até recarregar a página):
        // aviso num elemento próprio, removido na próxima troca bem-sucedida.
        let warn = main.querySelector('.myio-menu-state-missing');
        if (!warn) {
          warn = document.createElement('div');
          warn.className = 'myio-menu-state-missing';
          warn.style.cssText = 'padding: 20px; text-align: center; color: #ff6b6b;';
          main.appendChild(warn);
        }
        warn.innerHTML = `<p><strong>State "${stateId}" not configured</strong></p>
          <p>Available containers: ${Array.from(allContents)
            .map((c) => c.getAttribute('data-content-state'))
            .join(', ')}</p>
          <p>Adicione &lt;div data-content-state="${stateId}"&gt; no template.html do MAIN_VIEW.</p>`;
      }
    } catch (err) {
      LogHelper.error('[MENU] RFC-0053: Failed to switch content container:', err);
    }
  };

  // Logout handler
  scope.handleLogout = async function (e) {
    e.preventDefault();

    //LogHelper.log("[MENU] Logout button clicked");

    // Confirm before logout
    const confirmed = window.confirm('Tem certeza que deseja sair?');
    if (!confirmed) {
      LogHelper.log('[MENU] Logout cancelled by user');
      return;
    }

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.disabled = true;
      logoutBtn.querySelector('.logout-text').textContent = 'Saindo...';
    }

    try {
      //LogHelper.log("[MENU] Sending logout request to /api/auth/logout");

      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Authorization': 'Bearer ' + localStorage.getItem('jwt_token'),
        },
        credentials: 'include',
      });

      //LogHelper.log("[MENU] Logout response status:", response.status);

      if (response.ok || response.status === 200 || response.status === 401) {
        // Clear local storage
        LogHelper.log('[MENU] Clearing local storage and session data');
        localStorage.removeItem('jwt_token');
        sessionStorage.clear();

        // Clear orchestrator cache if available
        if (window.MyIOOrchestrator) {
          try {
            window.MyIOOrchestrator.invalidateCache('*');
            LogHelper.log('[MENU] Orchestrator cache cleared');
          } catch (err) {
            LogHelper.warn('[MENU] Failed to clear orchestrator cache:', err);
          }
        }

        LogHelper.log('[MENU] Redirecting to login page');

        // Redirect to login page
        window.location.href = '/login';
      } else {
        throw new Error(`Logout failed with status: ${response.status}`);
      }
    } catch (err) {
      LogHelper.error('[MENU] Logout error:', err);
      toastError('Erro ao fazer logout. Você será redirecionado para a tela de login.');

      // Force redirect even on error
      localStorage.removeItem('jwt_token');
      sessionStorage.clear();
      window.location.href = '/login';
    } finally {
      if (logoutBtn) {
        logoutBtn.disabled = false;
        logoutBtn.querySelector('.logout-text').textContent = 'Sair';
      }
    }
  };

  // RFC-0108: Consolidated Settings Menu Button
  function addSettingsMenuButton(user) {
    if (document.getElementById('settings-menu-btn')) {
      LogHelper.log('[MENU] Settings menu button already exists');
      return;
    }

    const menuFooter = document.querySelector('.shops-menu-root .menu-footer');
    const logoutBtn = document.getElementById('logout-btn');
    if (!menuFooter) {
      LogHelper.error('[MENU] Menu footer not found - cannot add settings menu button');
      return;
    }

    const settingsMenuBtn = document.createElement('button');
    settingsMenuBtn.id = 'settings-menu-btn';
    settingsMenuBtn.className = 'settings-menu-btn';
    settingsMenuBtn.type = 'button';
    settingsMenuBtn.setAttribute('aria-label', 'Configurações');

    settingsMenuBtn.innerHTML = `
      <span class="settings-menu-icon">⚙️</span>
      <span class="settings-menu-text">Configurações</span>
    `;

    // Insert before logout button
    if (logoutBtn) menuFooter.insertBefore(settingsMenuBtn, logoutBtn);
    else menuFooter.appendChild(settingsMenuBtn);

    // Click handler - show settings modal
    settingsMenuBtn.addEventListener('click', () => {
      LogHelper.log('[MENU] Settings menu button clicked');
      showSettingsModal(user);
    });

    LogHelper.log('[MENU] Settings menu button added successfully');
  }

  // RFC-0108: Show centered settings modal with options
  function showSettingsModal(user) {
    // RFC-0215 Phase 3: prefer the shared lib hub (single source with v-5.4.0).
    // Falls back to the inline hub below when the deployed lib doesn't export
    // the symbol yet (older bundle) — zero-regression migration path.
    const libHub = window.MyIOUtils?.openSettingsHubModal;
    if (typeof libHub === 'function') {
      libHub({
        customerName: user?.customerTitle || user?.customerName || getCurrentDashboardTitle() || '',
        isSuperAdmin: window.MyIOUtils?.SuperAdmin === true,
        // Paleta do dashboard (MyIOUtils.theme) — o hub aplica as CSS vars --myio-*
        // no próprio root (lado que aplica: componente settings-hub da lib).
        theme: window.MyIOUtils?.theme || undefined,
        handlers: {
          temperature: () => openTemperatureSettings(user),
          contract: () => openContractDevicesSettings(user),
          measurement: () => openMeasurementSettings(user),
          integration: () => openIntegrationSetupModal(user),
          'user-management': () => openUserManagementModal(user),
          'default-dashboard': () => openDefaultDashboardSettings(user),
          'client-config': () => openClientConfigModal(user),
          'device-profile': () => openDeviceProfileSettings(user),
          // RFC-0241: Metas e Tarifas — orquestrado pela MAIN (credenciais ficam lá).
          'goals-tariffs': () => window.MyIOUtils?.openGoalsTariffs?.({ source: 'settings-hub' }),
        },
        // RFC-0241: card visível só p/ SuperAdmin ou admin do usuário (+ restrict_view),
        // decidido pela MAIN em MyIOUtils.canManageGoalsTariffs.
        permissions: { 'goals-tariffs': window.MyIOUtils?.canManageGoalsTariffs === true },
      });
      LogHelper.log('[MENU] Settings hub opened via lib openSettingsHubModal (RFC-0215)');
      return;
    }

    // Use top-level document to ensure modal appears above everything
    const topWin = window.top || window;
    const topDoc = (() => {
      try {
        return topWin.document;
      } catch {
        return document;
      }
    })();

    // Inject styles if not present
    const STYLE_ID = 'myio-conf-picker-styles';
    if (!topDoc.getElementById(STYLE_ID)) {
      const style = topDoc.createElement('style');
      style.id = STYLE_ID;
      style.textContent = `
        .myio-conf-picker {
          position: fixed;
          inset: 0;
          z-index: 999999;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.2s ease;
          font-family: 'Nunito', system-ui, sans-serif;
        }
        .myio-conf-picker.show {
          opacity: 1;
          pointer-events: auto;
        }
        .myio-conf-picker__overlay {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.5);
          backdrop-filter: blur(4px);
        }
        .myio-conf-picker__content {
          position: relative;
          z-index: 2;
          background: #FFFFFF;
          border-radius: 16px;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.25);
          width: min(640px, 90vw);
          max-height: 90vh;
          overflow: hidden;
          transform: translateY(10px) scale(0.98);
          transition: transform 0.2s ease;
        }
        .myio-conf-picker.show .myio-conf-picker__content {
          transform: translateY(0) scale(1);
        }
        .myio-conf-picker__header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 8px 12px;
          background: #3e1a7d;
          color: white;
          min-height: 32px;
        }
        .myio-conf-picker__header h3 {
          margin: 0;
          font-size: 14px;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .myio-conf-picker__close {
          background: transparent;
          border: none;
          color: white;
          font-size: 24px;
          line-height: 1;
          cursor: pointer;
          padding: 4px;
          border-radius: 4px;
          transition: background 0.15s ease;
        }
        .myio-conf-picker__close:hover {
          background: rgba(255, 255, 255, 0.15);
        }
        .myio-conf-picker__body {
          padding: 16px;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        .myio-settings-option {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 14px 16px;
          border: 1px solid #E5E7EB;
          border-radius: 12px;
          background: #FAFAFA;
          cursor: pointer;
          transition: all 0.15s ease;
          text-align: left;
          width: 100%;
        }
        .myio-settings-option:hover {
          background: #F3E5F5;
          border-color: #CE93D8;
          transform: translateX(4px);
          box-shadow: 0 4px 12px rgba(123, 31, 162, 0.1);
        }
        .myio-settings-option:active {
          transform: translateX(2px);
        }
        .myio-settings-option__icon {
          width: 44px;
          height: 44px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 12px;
          background: white;
          font-size: 22px;
          flex-shrink: 0;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
        }
        .myio-settings-option__text {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }
        .myio-settings-option__title {
          font-size: 14px;
          font-weight: 600;
          color: #1F2937;
        }
        .myio-settings-option__desc {
          font-size: 12px;
          color: #6B7280;
          line-height: 1.3;
        }
      `;
      topDoc.head.appendChild(style);
    }

    // Remove existing modal if any
    const existingModal = topDoc.getElementById('myio-conf-picker');
    if (existingModal) existingModal.remove();

    const isSuperAdmin = window.MyIOUtils?.SuperAdmin === true;
    const customerName = user?.customerTitle || user?.customerName || getCurrentDashboardTitle() || '';

    const modal = topDoc.createElement('div');
    modal.id = 'myio-conf-picker';
    modal.className = 'myio-conf-picker';
    modal.innerHTML = `
      <div class="myio-conf-picker__overlay"></div>
      <div class="myio-conf-picker__content">
        <div class="myio-conf-picker__header">
          <h3>⚙️ Configurações${customerName ? ` — ${customerName}` : ''}</h3>
          <button class="myio-conf-picker__close" aria-label="Fechar">&times;</button>
        </div>
        <div class="myio-conf-picker__body">
          <button class="myio-settings-option" data-action="temperature">
            <span class="myio-settings-option__icon">🌡️</span>
            <div class="myio-settings-option__text">
              <span class="myio-settings-option__title">Config. Temperatura</span>
              <span class="myio-settings-option__desc">Limites e alertas de temperatura</span>
            </div>
          </button>
          <button class="myio-settings-option" data-action="contract">
            <span class="myio-settings-option__icon">📋</span>
            <div class="myio-settings-option__text">
              <span class="myio-settings-option__title">Dispositivos Contratados</span>
              <span class="myio-settings-option__desc">Quantidade de dispositivos por domínio</span>
            </div>
          </button>
          <button class="myio-settings-option" data-action="measurement">
            <span class="myio-settings-option__icon">📐</span>
            <div class="myio-settings-option__text">
              <span class="myio-settings-option__title">Config. Medidas</span>
              <span class="myio-settings-option__desc">Unidades e casas decimais</span>
            </div>
          </button>
          ${
            isSuperAdmin
              ? `
          <button class="myio-settings-option myio-settings-option--myio" data-action="integration">
            <span class="myio-settings-option__icon">🔗</span>
            <div class="myio-settings-option__text">
              <span class="myio-settings-option__title">Setup de Integração</span>
              <span class="myio-settings-option__desc">Ingestion · GCDR — apenas MyIO</span>
            </div>
          </button>`
              : ''
          }
          ${
            isSuperAdmin
              ? `
          <button class="myio-settings-option myio-settings-option--myio" data-action="user-management">
            <span class="myio-settings-option__icon">👥</span>
            <div class="myio-settings-option__text">
              <span class="myio-settings-option__title">Gestão de Usuários</span>
              <span class="myio-settings-option__desc">Usuários e perfis — apenas MyIO</span>
            </div>
          </button>`
              : ''
          }
          ${
            isSuperAdmin
              ? `
          <button class="myio-settings-option myio-settings-option--myio" data-action="default-dashboard">
            <span class="myio-settings-option__icon">🏠</span>
            <div class="myio-settings-option__text">
              <span class="myio-settings-option__title">Dashboard Padrão</span>
              <span class="myio-settings-option__desc">Dashboard exibido ao criar novos usuários — apenas MyIO</span>
            </div>
          </button>`
              : ''
          }
          ${
            isSuperAdmin
              ? `
          <button class="myio-settings-option myio-settings-option--myio" data-action="client-config">
            <span class="myio-settings-option__icon">🏢</span>
            <div class="myio-settings-option__text">
              <span class="myio-settings-option__title">Configurações Cliente</span>
              <span class="myio-settings-option__desc">Funcionalidades e senha master — apenas MyIO</span>
            </div>
          </button>`
              : ''
          }
          ${
            isSuperAdmin
              ? `
          <button class="myio-settings-option myio-settings-option--myio" data-action="device-profile">
            <span class="myio-settings-option__icon">🧩</span>
            <div class="myio-settings-option__text">
              <span class="myio-settings-option__title">Gestão de Perfil de Dispositivos</span>
              <span class="myio-settings-option__desc">Regras de classificação (colunas e breakdown) — apenas MyIO</span>
            </div>
          </button>`
              : ''
          }
        </div>
      </div>
    `;

    topDoc.body.appendChild(modal);

    // Animate in
    requestAnimationFrame(() => modal.classList.add('show'));

    // Close handlers
    const closeModal = () => {
      modal.classList.remove('show');
      setTimeout(() => modal.remove(), 200);
    };

    modal.querySelector('.myio-conf-picker__overlay').addEventListener('click', closeModal);
    modal.querySelector('.myio-conf-picker__close').addEventListener('click', closeModal);

    // ESC key to close
    const escHandler = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        topDoc.removeEventListener('keydown', escHandler);
      }
    };
    topDoc.addEventListener('keydown', escHandler);

    // Option click handlers
    modal.querySelectorAll('.myio-settings-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        closeModal();

        // Small delay to let modal close animation complete
        setTimeout(() => {
          if (action === 'temperature') {
            openTemperatureSettings(user);
          } else if (action === 'contract') {
            openContractDevicesSettings(user);
          } else if (action === 'measurement') {
            openMeasurementSettings(user);
          } else if (action === 'integration') {
            openIntegrationSetupModal(user);
          } else if (action === 'user-management') {
            openUserManagementModal(user);
          } else if (action === 'default-dashboard') {
            openDefaultDashboardSettings(user);
          } else if (action === 'client-config') {
            openClientConfigModal(user);
          } else if (action === 'device-profile') {
            openDeviceProfileSettings(user);
          }
        }, 250);
      });
    });

    LogHelper.log('[MENU] Settings modal opened');
  }

  // RFC-0207 Phase B: open the Device Classification Profile management modal.
  function openDeviceProfileSettings(user) {
    const Lib = window.MyIOUtils;
    if (!Lib || typeof Lib.openDeviceProfileModal !== 'function') {
      const msg = 'Componente de Perfil de Dispositivos indisponível. Atualize a biblioteca MyIO.';
      const MyIOToast = Lib?.MyIOToast;
      if (MyIOToast?.error) {
        MyIOToast.error(msg, 6000);
      } else {
        LogHelper.error('[MENU] ' + msg);
      }
      return;
    }
    const customerId = window.MyIOUtils?.customerTB_ID || self.ctx?.settings?.customerTB_ID || '';
    const profile =
      window.MyIOUtils?.deviceClassificationProfile ||
      (typeof Lib.getActiveProfile === 'function' ? Lib.getActiveProfile() : null);

    // RFC-0207 §D: o MENU é endpoint-agnóstico. A persistência pertence ao
    // MAIN_VIEW — só ele conhece a chave e a URL do store (SERVER_SCOPE na v3.1,
    // GCDR na v3.2). O MENU e a lib nunca escrevem no ThingsBoard. Se o saver não
    // estiver conectado, falha alto em vez de fingir que salvou.
    const saveProfile = async (next) => {
      const saver = window.MyIOOrchestrator?.saveDeviceClassificationProfile;
      if (typeof saver !== 'function') {
        throw new Error(
          'Persistência do perfil indisponível: MAIN_VIEW.saveDeviceClassificationProfile não conectado (atualize o widget MAIN_VIEW).',
        );
      }
      await saver(next);
    };

    // Domain-aware: the modal asks for the device set of the active tab
    // (energy | water | temperature) so each tab's preview is accurate.
    const getDevices = (domain) => {
      const d = window.MyIOOrchestratorData || {};
      if (domain === 'water') return (d.water && d.water.items) || [];
      if (domain === 'temperature') return (d.temperature && d.temperature.items) || [];
      return (d.energy && d.energy.items) || [];
    };

    Lib.openDeviceProfileModal({
      customerId,
      profile,
      // Paleta do dashboard (MyIOUtils.theme) — lado que aplica no componente da lib.
      theme: window.MyIOUtils?.theme || undefined,
      canEdit: true, // option only rendered for superadmin (isSuperAdmin gate above)
      getDevices,
      userName: (user && (user.email || user.name)) || 'user',
      onSave: saveProfile, // RFC-0207 v3: persistence delegated to MAIN_VIEW (GCDR), not TB
      onSaved: () => {
        // Re-classify: invalidate cache + re-hydrate (same path as the refresh button).
        try {
          window.MyIOOrchestrator?.invalidateCache?.('*');
        } catch {
          /* noop */
        }
        try {
          window.dispatchEvent(new CustomEvent('myio:update-date', { detail: {} }));
        } catch {
          /* noop */
        }
        LogHelper.log('[MENU] RFC-0207: classification profile saved → re-classify triggered');
      },
    });
  }

  // ── RFC-0190: Gestão de Usuários (apenas SuperAdmin MyIO) ───────────────────
  function openUserManagementModal(user) {
    if (!window.MyIOUtils?.openUserManagementModal) {
      LogHelper.warn('[MENU] openUserManagementModal not available in MyIOBridge');
      return;
    }
    const jwt = localStorage.getItem('jwt_token') || '';
    const orch = window.MyIOOrchestrator;
    window.MyIOUtils.openUserManagementModal({
      // Paleta do dashboard (MyIOUtils.theme) — lado que aplica no componente da lib.
      theme: window.MyIOUtils?.theme || undefined,
      customerId: orch?.customerTB_ID || self.ctx.settings?.customerTB_ID || '',
      tenantId: user.tenantId?.id || '',
      customerName:
        orch?.customerName || user?.customerTitle || user?.customerName || getCurrentDashboardTitle() || '',
      jwtToken: jwt,
      tbBaseUrl: self.ctx.settings?.tbBaseUrl || '',
      currentUser: {
        id: user.id?.id || '',
        email: user.email || '',
        firstName: user.firstName || '',
        lastName: user.lastName || '',
      },
    });
  }

  // ── RFC-0194: Dashboard Padrão (apenas SuperAdmin MyIO) ──────────────────────
  // Lê/salva customerDefaultDashboard (SERVER_SCOPE) com changelog auditável.
  function openDefaultDashboardSettings(user) {
    const topWin = window.top || window;
    const topDoc = (() => {
      try {
        return topWin.document;
      } catch {
        return document;
      }
    })();

    const jwtToken = localStorage.getItem('jwt_token');
    if (!jwtToken) {
      toastError('Token não encontrado. Faça login novamente.');
      return;
    }

    const orch = window.MyIOOrchestrator;
    const customerId = orch?.customerTB_ID || user?.customerId?.id;
    if (!customerId) {
      toastError('ID do cliente não encontrado.');
      return;
    }

    const customerName =
      orch?.customerName || user?.customerTitle || user?.customerName || getCurrentDashboardTitle() || '';

    const tbBase = self.ctx?.settings?.tbBaseUrl || '';

    // ── CSS ──────────────────────────────────────────────────────────────────
    const STYLE_ID = 'myio-default-dashboard-styles';
    if (!topDoc.getElementById(STYLE_ID)) {
      const s = topDoc.createElement('style');
      s.id = STYLE_ID;
      s.textContent = `
        .mdd-overlay{position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .2s ease;font-family:'Nunito',system-ui,sans-serif}
        .mdd-overlay.show{opacity:1;pointer-events:auto}
        .mdd-bg{position:absolute;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(4px)}
        .mdd-card{position:relative;z-index:2;background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.28);width:min(1080px,95vw);max-height:90vh;display:flex;flex-direction:column;overflow:hidden;transform:translateY(12px) scale(.98);transition:transform .2s ease}
        .mdd-overlay.show .mdd-card{transform:translateY(0) scale(1)}
        /* Header: ModalHeader (RFC-0121) */
        .mdd-card.is-maximized{width:100vw!important;max-width:100vw!important;height:100vh!important;max-height:100vh!important;border-radius:0}
        .mdd-body{overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:14px;flex:1;min-height:0}
        .mdd-section{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
        .mdd-section-title{background:#F3ECF9;padding:8px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase}
        .mdd-no-config{margin:12px 14px;font-size:13px;color:#6B7280}
        .mdd-current{padding:12px 14px;display:flex;flex-direction:column;gap:3px}
        .mdd-current-name{font-size:14px;font-weight:600;color:#111827}
        .mdd-current-id{font-size:11px;font-family:monospace;color:#6B7280}
        .mdd-current-meta{font-size:12px;color:#9CA3AF;margin-top:2px}
        .mdd-search-row{display:flex;gap:8px;padding:12px 14px}
        .mdd-input{flex:1;border:1px solid #D1D5DB;border-radius:8px;padding:7px 10px;font-size:13px;color:#111827;outline:none;transition:border-color .15s;font-family:inherit}
        .mdd-input:focus{border-color:#7B2FF7;box-shadow:0 0 0 3px rgba(123,47,247,.12)}
        .mdd-results{max-height:200px;overflow-y:auto;padding:0 14px 12px}
        .mdd-result-item{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:8px;cursor:pointer;transition:background .12s}
        .mdd-result-item:hover{background:#F5F3FF}
        .mdd-result-item.selected{background:#EDE9FE;border:1px solid #C4B5FD}
        .mdd-result-name{font-size:13px;font-weight:500;color:#1F2937}
        .mdd-result-id{font-size:11px;font-family:monospace;color:#9CA3AF}
        .mdd-loading,.mdd-empty,.mdd-error{font-size:13px;color:#6B7280;text-align:center;padding:12px 0}
        .mdd-error{color:#DC2626}
        .mdd-btn{padding:7px 18px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:none;transition:all .15s;font-family:inherit}
        .mdd-btn-primary{background:#7B2FF7;color:#fff}.mdd-btn-primary:hover:not(:disabled){background:#6320d4}.mdd-btn-primary:disabled{background:#D1D5DB;color:#9CA3AF;cursor:not-allowed}
        .mdd-btn-secondary{background:#F3F4F6;color:#374151;border:1px solid #E5E7EB}.mdd-btn-secondary:hover{background:#E9EAEC}
        .mdd-btn-search{background:#6B7280;color:#fff}.mdd-btn-search:hover{background:#4B5563}
        .mdd-footer{display:flex;align-items:center;justify-content:flex-end;gap:10px;padding:14px 20px;border-top:1px solid #F3F4F6;flex-shrink:0}
        .mdd-selection-label{flex:1;font-size:12px;color:#5B2D8E;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .mdd-changelog{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
        .mdd-changelog summary{background:#F3ECF9;padding:8px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase;cursor:pointer;list-style:none;user-select:none}
        .mdd-changelog summary::after{content:' ▼';font-size:9px}.mdd-changelog[open] summary::after{content:' ▲';font-size:9px}
        .mdd-changelog-body{padding:12px 14px;display:flex;flex-direction:column;gap:10px;max-height:220px;overflow-y:auto}
        .mdd-log-entry{padding:8px 10px;background:#FAFAFA;border-radius:8px;border:1px solid #F3F4F6}
        .mdd-log-header{display:flex;align-items:center;gap:8px;margin-bottom:4px}
        .mdd-log-actor{font-size:12px;font-weight:600;color:#374151}
        .mdd-log-ts{font-size:11px;color:#9CA3AF;flex:1}
        .mdd-log-ver{font-size:10px;color:#7B2FF7;font-weight:600;background:#F5F3FF;padding:1px 6px;border-radius:4px}
        .mdd-log-change{font-size:12px;color:#4B5563}
      `;
      topDoc.head.appendChild(s);
    }

    // Remove modal existente
    const existing = topDoc.getElementById('myio-default-dashboard');
    if (existing) existing.remove();

    const currentCfg = orch?.defaultDashboardCfg || null;

    function renderCurrentState() {
      if (!currentCfg) return `<p class="mdd-no-config">Nenhum dashboard padrão configurado.</p>`;
      const last = currentCfg.changelog?.[0];
      const ts = last?.changedAt ? new Date(last.changedAt).toLocaleString('pt-BR') : '—';
      return `
        <div class="mdd-current">
          <div class="mdd-current-name">${currentCfg.dashboardName}</div>
          <div class="mdd-current-id">${currentCfg.dashboardId}</div>
          <div class="mdd-current-meta">Atualizado em ${ts}${last?.changedBy ? ` por ${last.changedBy.name}` : ''}</div>
        </div>`;
    }

    function renderChangelog() {
      const entries = currentCfg?.changelog;
      if (!entries?.length) return '';
      // Filtra entradas válidas (ignorar sentinels ou objetos malformados)
      const valid = entries.filter((e) => e && e.changedAt && e.next);
      if (!valid.length) return '';
      const rows = valid
        .map((e) => {
          const d = new Date(e.changedAt);
          const ts = isNaN(d.getTime()) ? e.changedAt : d.toLocaleString('pt-BR');
          const prev = e.previous?.dashboardName || '—';
          const next = e.next?.dashboardName || '—';
          return `
          <div class="mdd-log-entry">
            <div class="mdd-log-header">
              <span class="mdd-log-actor">${e.changedBy?.name || 'Desconhecido'}</span>
              <span class="mdd-log-ts">${ts}</span>
              <span class="mdd-log-ver">v${e.version || '?'}</span>
            </div>
            <div class="mdd-log-change">${prev} → ${next}</div>
          </div>`;
        })
        .join('');
      return `
        <details class="mdd-changelog">
          <summary>Histórico de Alterações (${valid.length})</summary>
          <div class="mdd-changelog-body">${rows}</div>
        </details>`;
    }

    // ── Modal ──────────────────────────────────────────────────────────────────
    const mddHeaderHtml =
      window.MyIOUtils?.ModalHeader?.generateInlineHTML({
        icon: '🏠',
        title: `Dashboard Padrão${customerName ? ` — ${customerName}` : ''}`,
        modalId: 'mdd-modal',
        showThemeToggle: false,
        showMaximize: true,
        showClose: true,
        draggable: false,
      }) ??
      `<div style="padding:12px 20px;background:#3e1a7d;color:#fff;font-weight:600">🏠 Dashboard Padrão</div>`;

    const modal = topDoc.createElement('div');
    modal.id = 'myio-default-dashboard';
    modal.className = 'mdd-overlay';
    modal.innerHTML = `
      <div class="mdd-bg"></div>
      <div class="mdd-card">
        ${mddHeaderHtml}
        <div class="mdd-body">
          <div class="mdd-section">
            <div class="mdd-section-title">Configuração Atual</div>
            ${renderCurrentState()}
          </div>
          <div class="mdd-section">
            <div class="mdd-section-title">Alterar Dashboard</div>
            <div class="mdd-search-row">
              <input type="text" class="mdd-input" id="mdd-search-input" placeholder="Buscar por nome..." />
              <button class="mdd-btn mdd-btn-search" id="mdd-search-btn">Buscar</button>
            </div>
            <div id="mdd-results" class="mdd-results"></div>
          </div>
          ${renderChangelog()}
        </div>
        <div class="mdd-footer">
          <span id="mdd-selection-label" class="mdd-selection-label"></span>
          <button class="mdd-btn mdd-btn-secondary mdd-cancel-btn">Cancelar</button>
          <button class="mdd-btn mdd-btn-primary" id="mdd-save-btn" disabled>Salvar</button>
        </div>
      </div>
    `;

    topDoc.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add('show'));

    let selectedDashboard = null;
    let mddChrome = null;

    const closeModal = () => {
      mddChrome?.destroy();
      mddChrome = null;
      modal.classList.remove('show');
      setTimeout(() => modal.remove(), 200);
    };

    modal.querySelector('.mdd-bg').addEventListener('click', closeModal);
    modal.querySelector('.mdd-cancel-btn').addEventListener('click', closeModal);
    modal.querySelector('#mdd-modal-close')?.addEventListener('click', closeModal);
    modal.querySelector('#mdd-modal-maximize')?.addEventListener('click', () => {
      modal.querySelector('.mdd-card').classList.toggle('is-maximized');
    });

    // Moldura padrão (lib via ponte MyIOUtils): header no acento do tema + footer premium.
    // Sem a lib nova, fica o header atual.
    const mddCard = modal.querySelector('.mdd-card');
    mddChrome =
      window.MyIOUtils?.createPremiumModalChrome?.({
        modalId: 'mdd-modal',
        icon: '🏠',
        title: `Dashboard Padrão${customerName ? ` — ${customerName}` : ''}`,
        modalEl: mddCard,
        headerSlot: mddCard.firstElementChild,
        headerRadius: '16px 16px 0 0',
        onClose: closeModal,
        footer: { customerName },
      }) || null;

    const escHandler = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        topDoc.removeEventListener('keydown', escHandler);
      }
    };
    topDoc.addEventListener('keydown', escHandler);

    // ── Busca de dashboards ───────────────────────────────────────────────────
    async function searchDashboards(query) {
      const resultsEl = modal.querySelector('#mdd-results');
      resultsEl.innerHTML = '<div class="mdd-loading">Buscando...</div>';
      try {
        const qs = `pageSize=20&page=0&sortProperty=title&sortOrder=ASC${query ? '&textSearch=' + encodeURIComponent(query) : ''}`;
        const res = await fetch(`${tbBase}/api/customer/${customerId}/dashboards?${qs}`, {
          headers: { 'X-Authorization': `Bearer ${jwtToken}` },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const items = json.data || [];
        if (!items.length) {
          resultsEl.innerHTML = '<div class="mdd-empty">Nenhum dashboard encontrado.</div>';
          return;
        }
        resultsEl.innerHTML = items
          .map(
            (d) => `
          <div class="mdd-result-item" data-id="${d.id.id}" data-title="${d.title}">
            <span class="mdd-result-name">${d.title}</span>
            <span class="mdd-result-id">${d.id.id}</span>
          </div>
        `
          )
          .join('');
        resultsEl.querySelectorAll('.mdd-result-item').forEach((item) => {
          item.addEventListener('click', () => {
            resultsEl.querySelectorAll('.mdd-result-item').forEach((i) => i.classList.remove('selected'));
            item.classList.add('selected');
            selectedDashboard = { id: item.dataset.id, title: item.dataset.title };
            modal.querySelector('#mdd-selection-label').textContent =
              `Selecionado: ${selectedDashboard.title}`;
            modal.querySelector('#mdd-save-btn').disabled = false;
          });
        });
      } catch (err) {
        resultsEl.innerHTML = `<div class="mdd-error">Erro ao buscar: ${err.message}</div>`;
      }
    }

    modal.querySelector('#mdd-search-btn').addEventListener('click', () => {
      searchDashboards(modal.querySelector('#mdd-search-input').value.trim());
    });
    modal.querySelector('#mdd-search-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        searchDashboards(e.target.value.trim());
      }
    });

    // ── Salvar ────────────────────────────────────────────────────────────────
    modal.querySelector('#mdd-save-btn').addEventListener('click', async () => {
      if (!selectedDashboard) return;
      const saveBtn = modal.querySelector('#mdd-save-btn');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Salvando...';
      try {
        const version = window.MyIOUtils?.version || '0.0.0';
        const now = new Date().toISOString();
        const currentUserName =
          [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || '';
        const newEntry = {
          changedAt: now,
          version,
          previous: currentCfg
            ? { dashboardId: currentCfg.dashboardId, dashboardName: currentCfg.dashboardName }
            : null,
          next: { dashboardId: selectedDashboard.id, dashboardName: selectedDashboard.title },
          changedBy: { userId: user?.id?.id || '', name: currentUserName, email: user?.email || '' },
        };
        const newCfg = {
          dashboardName: selectedDashboard.title,
          dashboardId: selectedDashboard.id,
          updatedAt: now,
          changelog: [newEntry, ...(currentCfg?.changelog || [])],
        };
        const res = await fetch(
          `${tbBase}/api/plugins/telemetry/CUSTOMER/${customerId}/attributes/SERVER_SCOPE`,
          {
            method: 'POST',
            headers: { 'X-Authorization': `Bearer ${jwtToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ customerDefaultDashboard: newCfg }),
          }
        );
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw new Error(`HTTP ${res.status}${errText ? ': ' + errText.slice(0, 120) : ''}`);
        }
        // Atualiza orquestrador em memória
        if (window.MyIOOrchestrator) {
          window.MyIOOrchestrator.defaultDashboardId = selectedDashboard.id;
          window.MyIOOrchestrator.defaultDashboardCfg = newCfg;
        }
        LogHelper.log('[MENU] RFC-0194: customerDefaultDashboard salvo:', newCfg.dashboardName);
        closeModal();
      } catch (err) {
        LogHelper.error('[MENU] RFC-0194: Erro ao salvar customerDefaultDashboard:', err);
        saveBtn.disabled = false;
        saveBtn.textContent = 'Salvar';
        toastError('Erro ao salvar: ' + err.message);
      }
    });

    // Busca inicial (sem filtro)
    searchDashboards('');

    LogHelper.log('[MENU] RFC-0194: Default Dashboard settings modal opened');
  }

  // ── Setup de Integração (apenas MyIO) ────────────────────────────────────────
  // Lê/salva integration_setup (SERVER_SCOPE) no customer do ThingsBoard.
  // Schema v1.0.0 — seções: ingestion, gcdr, gateways (tb / ingestion / gcdr).
  function openIntegrationSetupModal(user) {
    const topWin = window.top || window;
    const topDoc = (() => {
      try {
        return topWin.document;
      } catch {
        return document;
      }
    })();

    const jwtToken = localStorage.getItem('jwt_token');
    if (!jwtToken) {
      toastError('Token não encontrado. Faça login novamente.');
      return;
    }

    const customerId = window.MyIOOrchestrator?.customerTB_ID || user?.customerId?.id;
    if (!customerId) {
      toastError('ID do cliente não encontrado.');
      return;
    }

    // ── CSS ──────────────────────────────────────────────────────────────────
    const STYLE_ID = 'myio-integration-setup-styles';
    if (!topDoc.getElementById(STYLE_ID)) {
      const s = topDoc.createElement('style');
      s.id = STYLE_ID;
      s.textContent = `
        .myio-isetup{position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .2s ease;font-family:'Nunito',system-ui,sans-serif}
        .myio-isetup.show{opacity:1;pointer-events:auto}
        .myio-isetup__overlay{position:absolute;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(4px)}
        .myio-isetup__card{position:relative;z-index:2;background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.28);width:min(860px,97vw);max-height:92vh;display:flex;flex-direction:column;overflow:hidden;transform:translateY(12px) scale(.98);transition:transform .2s ease}
        .myio-isetup.show .myio-isetup__card{transform:translateY(0) scale(1)}
        /* Header: ModalHeader (RFC-0121) */
        .myio-isetup__card.is-maximized{width:100vw!important;max-width:100vw!important;height:100vh!important;max-height:100vh!important;border-radius:0}
        .myio-isetup__body{overflow-y:auto;padding:18px 20px;display:flex;flex-direction:column;gap:16px;flex:1;min-height:0}
        .myio-isetup__loading{display:flex;align-items:center;justify-content:center;gap:10px;padding:40px 0;color:#6B7280;font-size:13px}
        .myio-isetup__spinner{width:20px;height:20px;border:2px solid #E9E0FA;border-top-color:#7B2FF7;border-radius:50%;animation:isetup-spin .7s linear infinite}
        @keyframes isetup-spin{to{transform:rotate(360deg)}}
        .myio-isetup__section{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
        .myio-isetup__section-title{background:#F3ECF9;padding:9px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase}
        .myio-isetup__fields{padding:14px;display:flex;flex-direction:column;gap:10px}
        .myio-isetup__row{display:grid;gap:8px}
        .myio-isetup__row--2{grid-template-columns:1fr 1fr}
        .myio-isetup__row--3{grid-template-columns:1fr 1fr 1fr}
        .myio-isetup__row--4{grid-template-columns:1fr 1fr 1fr 1fr}
        .myio-isetup__field{display:flex;flex-direction:column;gap:4px}
        .myio-isetup__label{font-size:11px;font-weight:600;color:#4B5563}
        .myio-isetup__label span{font-weight:400;color:#9CA3AF;margin-left:4px}
        .myio-isetup__input{border:1px solid #D1D5DB;border-radius:8px;padding:7px 10px;font-size:13px;color:#111827;outline:none;transition:border-color .15s,box-shadow .15s;font-family:inherit;width:100%;box-sizing:border-box}
        .myio-isetup__input:focus{border-color:#7B2FF7;box-shadow:0 0 0 3px rgba(123,47,247,.12)}
        .myio-isetup__input[readonly]{background:#F9FAFB;color:#6B7280;cursor:default}
        .myio-isetup__footer{display:flex;align-items:center;justify-content:flex-end;gap:10px;padding:14px 20px;border-top:1px solid #F3F4F6;flex-shrink:0}
        .myio-isetup__btn{padding:8px 20px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:none;transition:all .15s}
        .myio-isetup__btn--cancel{background:#F3F4F6;color:#374151}
        .myio-isetup__btn--cancel:hover{background:#E5E7EB}
        .myio-isetup__btn--save{background:linear-gradient(135deg,#3E1A7D,#6A2FC0);color:#fff}
        .myio-isetup__btn--save:hover{opacity:.9;transform:translateY(-1px)}
        .myio-isetup__btn--save:disabled{opacity:.5;cursor:not-allowed;transform:none}
        .myio-isetup__status{font-size:12px;margin-right:auto}
        .myio-isetup__status.ok{color:#059669}
        .myio-isetup__status.err{color:#DC2626}
        .myio-settings-option--myio .myio-settings-option__icon{background:linear-gradient(135deg,#3E1A7D22,#6A2FC022)}
        .myio-settings-option--myio .myio-settings-option__desc{color:#7B2FF7}
        /* ── Gateway tabs ── */
        .myio-igw-tabs{display:flex;border-bottom:1px solid #E9E0FA;padding:0 2px}
        .myio-igw-tab{padding:8px 16px;font-size:11px;font-weight:700;cursor:pointer;border:none;background:none;color:#6B7280;border-bottom:2px solid transparent;margin-bottom:-1px;transition:all .15s;letter-spacing:.3px}
        .myio-igw-tab.active{color:#5B2D8E;border-bottom-color:#7B2FF7}
        .myio-igw-tab:hover:not(.active){color:#374151}
        .myio-igw-panel{display:none;flex-direction:column;gap:8px;padding:14px}
        .myio-igw-panel.active{display:flex}
        /* ── Gateway items ── */
        .myio-igw-item{border:1px solid #E9E0FA;border-radius:10px;overflow:hidden}
        .myio-igw-item__head{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#FAFAFA;cursor:pointer;user-select:none;gap:8px}
        .myio-igw-item__head:hover{background:#F3ECF9}
        .myio-igw-item__title{font-size:12px;font-weight:600;color:#374151;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .myio-igw-item__toggle{font-size:10px;color:#9CA3AF;flex-shrink:0}
        .myio-igw-item__del{background:none;border:none;color:#9CA3AF;cursor:pointer;font-size:18px;padding:0 2px;line-height:1;flex-shrink:0;transition:color .15s}
        .myio-igw-item__del:hover{color:#DC2626}
        .myio-igw-item__body{padding:12px;display:flex;flex-direction:column;gap:8px;background:#fff;border-top:1px solid #F3F4F6}
        .myio-igw-item__body.collapsed{display:none}
        .myio-igw-add{display:flex;align-items:center;justify-content:center;gap:6px;padding:9px;border:1.5px dashed #D1D5DB;border-radius:10px;background:none;cursor:pointer;color:#6B7280;font-size:12px;font-weight:600;width:100%;transition:all .15s}
        .myio-igw-add:hover{border-color:#7B2FF7;color:#5B2D8E;background:#F3ECF9}
        .myio-igw-pause{display:flex;align-items:center;gap:8px}
        .myio-igw-pause input[type=checkbox]{width:15px;height:15px;cursor:pointer;accent-color:#7B2FF7}
      `;
      topDoc.head.appendChild(s);
    }

    // ── Render modal imediatamente (loading state) ────────────────────────────
    const existing = topDoc.getElementById('myio-isetup');
    if (existing) existing.remove();

    const isetupHeaderHtml =
      window.MyIOUtils?.ModalHeader?.generateInlineHTML({
        icon: '🔗',
        title: 'Setup de Integração',
        modalId: 'isetup-modal',
        showThemeToggle: false,
        showMaximize: true,
        showClose: true,
        draggable: false,
      }) ??
      `<div style="padding:8px 12px;background:#3e1a7d;color:#fff;font-weight:600;min-height:32px;display:flex;align-items:center">🔗 Setup de Integração</div>`;

    const modal = topDoc.createElement('div');
    modal.id = 'myio-isetup';
    modal.className = 'myio-isetup';
    modal.innerHTML = `
      <div class="myio-isetup__overlay"></div>
      <div class="myio-isetup__card">
        ${isetupHeaderHtml}
        <div class="myio-isetup__body">

          <div class="myio-isetup__loading" id="isetup-loading">
            <div class="myio-isetup__spinner"></div>
            Carregando configurações…
          </div>

          <div id="isetup-form" style="display:none">

            <!-- Seção 1: Ingestion -->
            <div class="myio-isetup__section">
              <div class="myio-isetup__section-title">1 · Ingestion</div>
              <div class="myio-isetup__fields">
                <div class="myio-isetup__row myio-isetup__row--3">
                  <div class="myio-isetup__field">
                    <label class="myio-isetup__label">1.1 Ingestion ID <span>UUID</span></label>
                    <input class="myio-isetup__input" id="isetup-ingestionId" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
                  </div>
                  <div class="myio-isetup__field">
                    <label class="myio-isetup__label">1.2 Client ID</label>
                    <input class="myio-isetup__input" id="isetup-clientId" type="text" placeholder="client_id" />
                  </div>
                  <div class="myio-isetup__field">
                    <label class="myio-isetup__label">1.3 Client Secret <span>máx 256</span></label>
                    <input class="myio-isetup__input" id="isetup-clientSecret" type="password" maxlength="256" placeholder="••••••••" />
                  </div>
                </div>
              </div>
            </div>

            <!-- Seção 2: GCDR -->
            <div class="myio-isetup__section">
              <div class="myio-isetup__section-title">2 · GCDR — Base Única</div>
              <div class="myio-isetup__fields">
                <div class="myio-isetup__row myio-isetup__row--2">
                  <div class="myio-isetup__field">
                    <label class="myio-isetup__label">2.1 GCDR Customer ID <span>UUID</span></label>
                    <input class="myio-isetup__input" id="isetup-gcdrCustomerId" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
                  </div>
                  <div class="myio-isetup__field">
                    <label class="myio-isetup__label">2.2 GCDR API Key <span>máx 256</span></label>
                    <input class="myio-isetup__input" id="isetup-gcdrApiKey" type="password" maxlength="256" placeholder="••••••••" />
                  </div>
                </div>
                <div class="myio-isetup__row myio-isetup__row--2">
                  <div class="myio-isetup__field">
                    <label class="myio-isetup__label">2.3 GCDR Tenant ID <span>UUID</span></label>
                    <input class="myio-isetup__input" id="isetup-gcdrTenantId" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
                  </div>
                  <div class="myio-isetup__field">
                    <label class="myio-isetup__label">2.4 GCDR Synced At <span>readonly</span></label>
                    <input class="myio-isetup__input" id="isetup-gcdrSyncedAt" type="text" readonly placeholder="—" />
                  </div>
                </div>
              </div>
            </div>

            <!-- Seção 3: Gateways / Centrais -->
            <div class="myio-isetup__section">
              <div class="myio-isetup__section-title">3 · Gateways / Centrais</div>
              <div class="myio-igw-tabs">
                <button class="myio-igw-tab active" data-gw-tab="tb">ThingsBoard</button>
                <button class="myio-igw-tab" data-gw-tab="ingestion">Ingestion</button>
                <button class="myio-igw-tab" data-gw-tab="gcdr">GCDR</button>
              </div>
              <div id="isetup-gw-tb"        class="myio-igw-panel active"></div>
              <div id="isetup-gw-ingestion"  class="myio-igw-panel"></div>
              <div id="isetup-gw-gcdr"       class="myio-igw-panel"></div>
            </div>

          </div><!-- /isetup-form -->

        </div><!-- /body -->
        <div class="myio-isetup__footer">
          <span class="myio-isetup__status" id="isetup-status"></span>
          <button class="myio-isetup__btn myio-isetup__btn--cancel" id="isetup-cancel">Cancelar</button>
          <button class="myio-isetup__btn myio-isetup__btn--save" id="isetup-save" disabled>Salvar</button>
        </div>
      </div>
    `;

    topDoc.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add('show'));

    let isetupChrome = null;
    const closeModal = () => {
      isetupChrome?.destroy();
      isetupChrome = null;
      modal.classList.remove('show');
      setTimeout(() => modal.remove(), 200);
    };

    modal.querySelector('.myio-isetup__overlay').addEventListener('click', closeModal);
    modal.querySelector('#isetup-modal-close')?.addEventListener('click', closeModal);
    modal.querySelector('#isetup-modal-maximize')?.addEventListener('click', () => {
      modal.querySelector('.myio-isetup__card').classList.toggle('is-maximized');
    });

    // Moldura padrão (lib via ponte MyIOUtils): header no acento do tema + footer premium
    const isetupCard = modal.querySelector('.myio-isetup__card');
    isetupChrome =
      window.MyIOUtils?.createPremiumModalChrome?.({
        modalId: 'isetup-modal',
        icon: '🔗',
        title: 'Setup de Integração',
        modalEl: isetupCard,
        headerSlot: isetupCard.firstElementChild,
        headerRadius: '16px 16px 0 0',
        onClose: closeModal,
      }) || null;
    modal.querySelector('#isetup-cancel').addEventListener('click', closeModal);

    const escHandler = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        topDoc.removeEventListener('keydown', escHandler);
      }
    };
    topDoc.addEventListener('keydown', escHandler);

    // ── Tab switching (gateways) ──────────────────────────────────────────────
    modal.querySelectorAll('.myio-igw-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        modal.querySelectorAll('.myio-igw-tab').forEach((t) => t.classList.remove('active'));
        modal.querySelectorAll('.myio-igw-panel').forEach((p) => p.classList.remove('active'));
        tab.classList.add('active');
        modal.querySelector('#isetup-gw-' + tab.dataset.gwTab).classList.add('active');
      });
    });

    // ── Gateway state & helpers ───────────────────────────────────────────────
    const _gwData = { tb: [], ingestion: [], gcdr: [] };

    const GW_DEFAULTS = {
      tb: () => ({ uuid: '', name: '', assetParent: '', mqtt: { clientId: '', userName: '', password: '' } }),
      ingestion: () => ({
        uuid: '',
        hardwareId: '',
        name: '',
        assetParent: '',
        legacyFetchInterval: 30000,
        energyFetchInterval: 300000,
        waterFetchInterval: 300000,
        temperatureFetchInterval: 60000,
        pauseGateway: false,
        lastEnergyFetch: null,
        lastWaterFetch: null,
        lastTemperatureFetch: null,
      }),
      gcdr: () => ({ uuid: '', name: '', assetParent: '', bundleVersion: '' }),
    };

    const fmtDate = (v) => {
      if (!v) return '';
      try {
        return new Date(v).toLocaleString('pt-BR');
      } catch {
        return String(v);
      }
    };
    const e = escHtml;

    function makeGwItem(type, item, idx) {
      const title = e(item.name) || 'Gateway ' + (idx + 1);

      if (type === 'tb')
        return `
        <div class="myio-igw-item" data-gw-idx="${idx}">
          <div class="myio-igw-item__head">
            <span class="myio-igw-item__title">${title}</span>
            <span class="myio-igw-item__toggle">▼</span>
            <button class="myio-igw-item__del" data-gw-del="${idx}" title="Remover">×</button>
          </div>
          <div class="myio-igw-item__body">
            <div class="myio-isetup__row myio-isetup__row--2">
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">UUID</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="uuid" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value="${e(item.uuid)}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Name</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="name" type="text" placeholder="Gateway name" value="${e(item.name)}" />
              </div>
            </div>
            <div class="myio-isetup__field">
              <label class="myio-isetup__label">Asset Parent</label>
              <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="assetParent" type="text" placeholder="UUID or name" value="${e(item.assetParent)}" />
            </div>
            <div class="myio-isetup__row myio-isetup__row--3">
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">MQTT Client ID</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="mqtt.clientId" type="text" placeholder="client_id" value="${e(item.mqtt?.clientId ?? '')}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">MQTT User</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="mqtt.userName" type="text" placeholder="username" value="${e(item.mqtt?.userName ?? '')}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">MQTT Password</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="mqtt.password" type="password" placeholder="••••••••" value="${e(item.mqtt?.password ?? '')}" />
              </div>
            </div>
          </div>
        </div>`;

      if (type === 'ingestion')
        return `
        <div class="myio-igw-item" data-gw-idx="${idx}">
          <div class="myio-igw-item__head">
            <span class="myio-igw-item__title">${title}</span>
            <span class="myio-igw-item__toggle">▼</span>
            <button class="myio-igw-item__del" data-gw-del="${idx}" title="Remover">×</button>
          </div>
          <div class="myio-igw-item__body">
            <div class="myio-isetup__row myio-isetup__row--2">
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">UUID</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="uuid" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value="${e(item.uuid)}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Hardware ID</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="hardwareId" type="text" placeholder="hardware_id" value="${e(item.hardwareId)}" />
              </div>
            </div>
            <div class="myio-isetup__row myio-isetup__row--2">
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Name</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="name" type="text" placeholder="Gateway name" value="${e(item.name)}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Asset Parent</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="assetParent" type="text" placeholder="UUID or name" value="${e(item.assetParent)}" />
              </div>
            </div>
            <div class="myio-isetup__row myio-isetup__row--4">
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Legacy <span>ms</span></label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="legacyFetchInterval" type="number" min="0" step="1000" placeholder="30000" value="${item.legacyFetchInterval ?? 30000}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Energy <span>ms</span></label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="energyFetchInterval" type="number" min="0" step="1000" placeholder="300000" value="${item.energyFetchInterval ?? 300000}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Water <span>ms</span></label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="waterFetchInterval" type="number" min="0" step="1000" placeholder="300000" value="${item.waterFetchInterval ?? 300000}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Temp <span>ms</span></label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="temperatureFetchInterval" type="number" min="0" step="1000" placeholder="60000" value="${item.temperatureFetchInterval ?? 60000}" />
              </div>
            </div>
            <div class="myio-isetup__row myio-isetup__row--3">
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Last Energy Fetch <span>readonly</span></label>
                <input class="myio-isetup__input" type="text" readonly placeholder="—" value="${fmtDate(item.lastEnergyFetch)}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Last Water Fetch <span>readonly</span></label>
                <input class="myio-isetup__input" type="text" readonly placeholder="—" value="${fmtDate(item.lastWaterFetch)}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Last Temp Fetch <span>readonly</span></label>
                <input class="myio-isetup__input" type="text" readonly placeholder="—" value="${fmtDate(item.lastTemperatureFetch)}" />
              </div>
            </div>
            <div class="myio-igw-pause">
              <input type="checkbox" data-gw-idx="${idx}" data-gw-field="pauseGateway" id="isetup-pause-ing-${idx}" ${item.pauseGateway ? 'checked' : ''} />
              <label class="myio-isetup__label" for="isetup-pause-ing-${idx}" style="cursor:pointer;margin:0">Pause Gateway</label>
            </div>
          </div>
        </div>`;

      if (type === 'gcdr')
        return `
        <div class="myio-igw-item" data-gw-idx="${idx}">
          <div class="myio-igw-item__head">
            <span class="myio-igw-item__title">${title}</span>
            <span class="myio-igw-item__toggle">▼</span>
            <button class="myio-igw-item__del" data-gw-del="${idx}" title="Remover">×</button>
          </div>
          <div class="myio-igw-item__body">
            <div class="myio-isetup__row myio-isetup__row--2">
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">UUID</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="uuid" type="text" maxlength="36" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value="${e(item.uuid)}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Name</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="name" type="text" placeholder="Gateway name" value="${e(item.name)}" />
              </div>
            </div>
            <div class="myio-isetup__row myio-isetup__row--2">
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Asset Parent</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="assetParent" type="text" placeholder="UUID or name" value="${e(item.assetParent)}" />
              </div>
              <div class="myio-isetup__field">
                <label class="myio-isetup__label">Bundle Version</label>
                <input class="myio-isetup__input" data-gw-idx="${idx}" data-gw-field="bundleVersion" type="text" placeholder="1.0.0" value="${e(item.bundleVersion)}" />
              </div>
            </div>
          </div>
        </div>`;

      return '';
    }

    function setNestedField(obj, path, value) {
      const parts = path.split('.');
      let cur = obj;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!cur[parts[i]]) cur[parts[i]] = {};
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = value;
    }

    function renderGwList(type) {
      const panel = modal.querySelector('#isetup-gw-' + type);
      const items = _gwData[type];
      panel.innerHTML =
        items.map((item, idx) => makeGwItem(type, item, idx)).join('') +
        `<button class="myio-igw-add" data-gw-add="${type}">＋ Adicionar gateway</button>`;

      // Collapse toggle
      panel.querySelectorAll('.myio-igw-item__head').forEach((head) => {
        head.addEventListener('click', (ev) => {
          if (ev.target.closest('[data-gw-del]')) return;
          const body = head.nextElementSibling;
          const tog = head.querySelector('.myio-igw-item__toggle');
          const collapsed = body.classList.toggle('collapsed');
          if (tog) tog.textContent = collapsed ? '▶' : '▼';
        });
      });

      // Field input → update _gwData reactively
      panel.querySelectorAll('[data-gw-field]').forEach((input) => {
        input.addEventListener('input', () => {
          const idx = parseInt(input.dataset.gwIdx);
          const field = input.dataset.gwField;
          const val =
            input.type === 'checkbox'
              ? input.checked
              : input.type === 'number'
                ? Number(input.value)
                : input.value;
          setNestedField(_gwData[type][idx], field, val);
          // Update card title if name changed
          if (field === 'name') {
            const titleEl = panel.querySelector(`[data-gw-idx="${idx}"] .myio-igw-item__title`);
            if (titleEl) titleEl.textContent = input.value || 'Gateway ' + (idx + 1);
          }
        });
        // Checkbox change event
        if (input.type === 'checkbox') {
          input.addEventListener('change', () => {
            const idx = parseInt(input.dataset.gwIdx);
            const field = input.dataset.gwField;
            setNestedField(_gwData[type][idx], field, input.checked);
          });
        }
      });

      // Delete
      panel.querySelectorAll('[data-gw-del]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const idx = parseInt(btn.dataset.gwDel);
          _gwData[type].splice(idx, 1);
          renderGwList(type);
        });
      });

      // Add
      const addBtn = panel.querySelector('[data-gw-add]');
      if (addBtn)
        addBtn.addEventListener('click', () => {
          _gwData[type].push(GW_DEFAULTS[type]());
          renderGwList(type);
          // scroll last item into view
          const last = panel.querySelector('.myio-igw-item:last-of-type');
          if (last) last.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
    }

    // ── Fetch dados do customer (SERVER_SCOPE) ────────────────────────────────
    const EMPTY_DATA = {
      schema_version: '1.0.0',
      ingestion: { ingestionId: '', client_id: '', client_secret: '' },
      gcdr: { gcdrCustomerId: '', gcdrApiKey: '', gcdrTenantId: '', gcdrSyncedAt: null },
      gateways: { tb: [], ingestion: [], gcdr: [] },
    };
    let gcdrSyncedAt = null;

    fetch(
      `/api/plugins/telemetry/CUSTOMER/${customerId}/values/attributes/SERVER_SCOPE?keys=integration_setup`,
      { headers: buildAuthHeaders(), credentials: 'include' }
    )
      .then((res) => (res.ok ? res.json().catch(() => []) : []))
      .then((attrs) => {
        const attr = Array.isArray(attrs) ? attrs.find((a) => a.key === 'integration_setup') : null;
        const parsed = attr?.value
          ? typeof attr.value === 'string'
            ? JSON.parse(attr.value)
            : attr.value
          : {};

        const ing = { ...EMPTY_DATA.ingestion, ...(parsed.ingestion || {}) };
        const gcdr = { ...EMPTY_DATA.gcdr, ...(parsed.gcdr || {}) };
        const gw = parsed.gateways || EMPTY_DATA.gateways;
        gcdrSyncedAt = gcdr.gcdrSyncedAt;

        // Seções 1 e 2 — campos simples
        modal.querySelector('#isetup-ingestionId').value = ing.ingestionId;
        modal.querySelector('#isetup-clientId').value = ing.client_id;
        modal.querySelector('#isetup-clientSecret').value = ing.client_secret;
        modal.querySelector('#isetup-gcdrCustomerId').value = gcdr.gcdrCustomerId;
        modal.querySelector('#isetup-gcdrApiKey').value = gcdr.gcdrApiKey;
        modal.querySelector('#isetup-gcdrTenantId').value = gcdr.gcdrTenantId;
        modal.querySelector('#isetup-gcdrSyncedAt').value = fmtDate(gcdr.gcdrSyncedAt);

        // Seção 3 — gateways
        _gwData.tb = Array.isArray(gw.tb)
          ? gw.tb.map((i) => ({
              ...GW_DEFAULTS.tb(),
              ...i,
              mqtt: { ...GW_DEFAULTS.tb().mqtt, ...(i.mqtt || {}) },
            }))
          : [];
        _gwData.ingestion = Array.isArray(gw.ingestion)
          ? gw.ingestion.map((i) => ({ ...GW_DEFAULTS.ingestion(), ...i }))
          : [];
        _gwData.gcdr = Array.isArray(gw.gcdr) ? gw.gcdr.map((i) => ({ ...GW_DEFAULTS.gcdr(), ...i })) : [];

        renderGwList('tb');
        renderGwList('ingestion');
        renderGwList('gcdr');

        LogHelper.log('[MENU] integration_setup loaded', { ing, gcdr, gw });
      })
      .catch((err) => {
        LogHelper.warn('[MENU] Error loading integration_setup:', err);
        modal.querySelector('#isetup-status').textContent =
          'Aviso: não foi possível carregar dados existentes.';
        modal.querySelector('#isetup-status').className = 'myio-isetup__status err';
        // render empty lists so user can still add items
        renderGwList('tb');
        renderGwList('ingestion');
        renderGwList('gcdr');
      })
      .finally(() => {
        modal.querySelector('#isetup-loading').style.display = 'none';
        modal.querySelector('#isetup-form').style.display = 'flex';
        modal.querySelector('#isetup-form').style.flexDirection = 'column';
        modal.querySelector('#isetup-form').style.gap = '16px';
        modal.querySelector('#isetup-save').disabled = false;
      });

    // ── Save ─────────────────────────────────────────────────────────────────
    modal.querySelector('#isetup-save').addEventListener('click', async () => {
      const statusEl = modal.querySelector('#isetup-status');
      const saveBtn = modal.querySelector('#isetup-save');

      const payload = {
        schema_version: '1.0.0',
        updated_at: new Date().toISOString(),
        updated_by: window.MyIOUtils?.currentUserEmail || user?.email || 'unknown',
        ingestion: {
          ingestionId: modal.querySelector('#isetup-ingestionId').value.trim(),
          client_id: modal.querySelector('#isetup-clientId').value.trim(),
          client_secret: modal.querySelector('#isetup-clientSecret').value,
        },
        gcdr: {
          gcdrCustomerId: modal.querySelector('#isetup-gcdrCustomerId').value.trim(),
          gcdrApiKey: modal.querySelector('#isetup-gcdrApiKey').value,
          gcdrTenantId: modal.querySelector('#isetup-gcdrTenantId').value.trim(),
          gcdrSyncedAt: gcdrSyncedAt,
        },
        gateways: {
          tb: JSON.parse(JSON.stringify(_gwData.tb)),
          ingestion: JSON.parse(JSON.stringify(_gwData.ingestion)),
          gcdr: JSON.parse(JSON.stringify(_gwData.gcdr)),
        },
      };

      saveBtn.disabled = true;
      statusEl.textContent = 'Salvando…';
      statusEl.className = 'myio-isetup__status';

      try {
        const res = await fetch(`/api/plugins/telemetry/CUSTOMER/${customerId}/SERVER_SCOPE`, {
          method: 'POST',
          headers: { ...buildAuthHeaders(), 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ integration_setup: payload }),
        });

        if (res.ok) {
          statusEl.textContent = '✓ Salvo com sucesso';
          statusEl.className = 'myio-isetup__status ok';
          window.dispatchEvent(new CustomEvent('myio:integration-setup-updated', { detail: payload }));
          setTimeout(closeModal, 1200);
        } else {
          const body = await res.text().catch(() => '');
          statusEl.textContent = `Erro ${res.status}${body ? ': ' + body.slice(0, 80) : ''}`;
          statusEl.className = 'myio-isetup__status err';
        }
      } catch (err) {
        statusEl.textContent = 'Erro de rede: ' + (err.message || err);
        statusEl.className = 'myio-isetup__status err';
      } finally {
        saveBtn.disabled = false;
      }
    });

    LogHelper.log('[MENU] Integration setup modal opened for customer:', customerId);
  }

  // Helper: escape HTML for safe insertion in innerHTML
  function escHtml(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // RFC-0108: Open temperature settings modal
  function openTemperatureSettings(user) {
    const MyIOBridge = window.MyIOUtils;
    if (!MyIOBridge?.openTemperatureSettingsModal) {
      LogHelper.error('[MENU] openTemperatureSettingsModal not available');
      toastError('Componente de configuração de temperatura não disponível.');
      return;
    }

    const jwtToken = localStorage.getItem('jwt_token');
    if (!jwtToken) {
      toastError('Token de autenticação não encontrado. Faça login novamente.');
      return;
    }

    const customerId = window.MyIOOrchestrator?.customerTB_ID;
    const customerName = user?.customerTitle || user?.customerName || getCurrentDashboardTitle() || 'Cliente';

    if (!customerId) {
      toastError('ID do cliente não encontrado. Verifique configuração do dashboard.');
      return;
    }

    MyIOBridge.openTemperatureSettingsModal({
      token: jwtToken,
      customerId: customerId,
      customerName: customerName,
      theme: 'light',
      isSuperAdmin: window.MyIOUtils?.SuperAdmin || false,
      onSave: (settings) => {
        LogHelper.log('[MENU] Temperature settings saved:', settings);
        // Update in-memory clamp range when superadmin saves new values
        if (settings.temperatureClampMin !== undefined && settings.temperatureClampMax !== undefined) {
          window.MyIOUtils.temperatureClampRange = {
            min: settings.temperatureClampMin,
            max: settings.temperatureClampMax,
          };
        }
        window.dispatchEvent(new CustomEvent('myio:temperature-settings-updated', { detail: settings }));
      },
      onClose: () => LogHelper.log('[MENU] Temperature settings modal closed'),
    });
  }

  // RFC-0108: Open contract devices modal
  function openContractDevicesSettings(user) {
    const MyIOBridge = window.MyIOUtils;
    if (!MyIOBridge?.openContractDevicesModal) {
      LogHelper.error('[MENU] openContractDevicesModal not available');
      toastError('Componente de dispositivos contratados não disponível.');
      return;
    }

    const jwtToken = localStorage.getItem('jwt_token');
    if (!jwtToken) {
      toastError('Token de autenticação não encontrado. Faça login novamente.');
      return;
    }

    const customerId = window.MyIOOrchestrator?.customerTB_ID;
    const customerName = user?.customerTitle || user?.customerName || getCurrentDashboardTitle() || 'Cliente';

    if (!customerId) {
      toastError('ID do cliente não encontrado. Verifique configuração do dashboard.');
      return;
    }

    MyIOBridge.openContractDevicesModal({
      customerId: customerId,
      customerName: customerName,
      jwtToken: jwtToken,
      userEmail: user?.email,
      ui: {
        width: 1100,
      },
      onSaved: (result) => {
        LogHelper.log('[MENU] Contract devices saved:', result);
        window.dispatchEvent(new CustomEvent('myio:contract-devices-updated', { detail: result }));
      },
      onClose: () => LogHelper.log('[MENU] Contract devices modal closed'),
      onError: (error) => {
        LogHelper.error('[MENU] Contract devices error:', error);
        toastError('Erro ao salvar: ' + (error.message || 'Erro desconhecido'));
      },
    });
  }

  // RFC-0108: Open measurement setup modal
  function openMeasurementSettings(user) {
    const MyIOBridge = window.MyIOUtils;
    if (!MyIOBridge?.openMeasurementSetupModal) {
      LogHelper.error('[MENU] openMeasurementSetupModal not available');
      toastError('Componente de configuração de medidas não disponível.');
      return;
    }

    const jwtToken = localStorage.getItem('jwt_token');
    if (!jwtToken) {
      toastError('Token de autenticação não encontrado. Faça login novamente.');
      return;
    }

    const customerId = window.MyIOOrchestrator?.customerTB_ID;
    if (!customerId) {
      toastError('ID do cliente não encontrado. Verifique configuração do dashboard.');
      return;
    }

    const existingSettings =
      window.MyIOOrchestrator?.measurementDisplaySettings ||
      (window.MyIOUtils?.measurementSettings
        ? {
            water: { ...window.MyIOUtils.measurementSettings.water },
            energy: { ...window.MyIOUtils.measurementSettings.energy },
            temperature: { ...window.MyIOUtils.measurementSettings.temperature },
          }
        : null);

    MyIOBridge.openMeasurementSetupModal({
      token: jwtToken,
      customerId: customerId,
      existingSettings: existingSettings,
      userName: user?.firstName || user?.email || '',
      onSave: (settings) => {
        LogHelper.log('[MENU] Measurement settings saved:', settings);
        if (window.MyIOUtils?.updateMeasurementSettings) {
          window.MyIOUtils.updateMeasurementSettings(settings);
        }
        if (window.MyIOOrchestrator) {
          window.MyIOOrchestrator.measurementDisplaySettings = settings;
        }
        window.dispatchEvent(new CustomEvent('myio:measurement-settings-updated', { detail: settings }));
      },
      onClose: () => LogHelper.log('[MENU] Measurement setup modal closed'),
    });
  }

  // RFC-0055: Add shopping selector button for sacavalcante.com.br users
  function addShoppingSelectorButton() {
    if (document.getElementById('shopping-selector-btn')) {
      LogHelper.log('[MENU] Shopping selector button already exists');
      return;
    }

    const menuFooter = document.querySelector('.shops-menu-root .menu-footer');
    const logoutBtn = document.getElementById('logout-btn');
    if (!menuFooter) {
      LogHelper.error('[MENU] Menu footer not found - cannot add shopping selector');
      return;
    }

    const shoppingSelectorBtn = document.createElement('button');
    shoppingSelectorBtn.id = 'shopping-selector-btn';
    shoppingSelectorBtn.className = 'shopping-selector-btn';
    shoppingSelectorBtn.type = 'button';
    shoppingSelectorBtn.setAttribute('aria-label', 'Trocar Shopping');

    // detecta Mac uma vez e injeta direto no template
    const isMac = /mac/i.test(navigator.userAgent);
    shoppingSelectorBtn.innerHTML = `
    <div class="ssb-grid">
      <span class="ssb-icon" aria-hidden="true">🏬</span>
      <div class="ssb-text">
        <span class="ssb-title" style="display: none;">Trocar Shopping</span>
        <span class="ssb-sub" id="ssb-current-shopping"></span>
      </div>
      <span class="ssb-kbd" aria-hidden="true" style="display: none;">${isMac ? '⌘K' : 'Ctrl+K'}</span>
    </div>
  `;

    if (logoutBtn) menuFooter.insertBefore(shoppingSelectorBtn, logoutBtn);
    else menuFooter.appendChild(shoppingSelectorBtn);

    // rótulo inicial
    updateShoppingLabelFromDashboard();

    // clique
    shoppingSelectorBtn.addEventListener('click', () => {
      LogHelper.log('[MENU] Shopping selector clicked');
      //showShoppingModal();
    });

    LogHelper.log('[MENU] Shopping selector button added successfully');
  }

  // RFC-0085: Add temperature settings button for admin users
  // eslint-disable-next-line no-unused-vars -- parked: re-enable when temperature settings ship
  function addTemperatureSettingsButton(user) {
    if (document.getElementById('temp-settings-btn')) {
      LogHelper.log('[MENU] Temperature settings button already exists');
      return;
    }

    const menuFooter = document.querySelector('.shops-menu-root .menu-footer');
    const logoutBtn = document.getElementById('logout-btn');
    if (!menuFooter) {
      LogHelper.error('[MENU] Menu footer not found - cannot add temperature settings');
      return;
    }

    const tempSettingsBtn = document.createElement('button');
    tempSettingsBtn.id = 'temp-settings-btn';
    tempSettingsBtn.className = 'temp-settings-btn';
    tempSettingsBtn.type = 'button';
    tempSettingsBtn.setAttribute('aria-label', 'Configurar Temperatura');
    // Styling handled by CSS in style.css (#temp-settings-btn.temp-settings-btn)

    tempSettingsBtn.innerHTML = `
      <span class="temp-icon">🌡️</span>
      <span class="temp-text">Config. Temperatura</span>
    `;

    // Insert before logout button
    if (logoutBtn) menuFooter.insertBefore(tempSettingsBtn, logoutBtn);
    else menuFooter.appendChild(tempSettingsBtn);

    // Click handler
    tempSettingsBtn.addEventListener('click', () => {
      LogHelper.log('[MENU] Temperature settings clicked');

      const MyIOBridge = window.MyIOUtils;
      if (!MyIOBridge?.openTemperatureSettingsModal) {
        LogHelper.error('[MENU] openTemperatureSettingsModal not available');
        toastError('Componente de configuração de temperatura não disponível.');
        return;
      }

      const jwtToken = localStorage.getItem('jwt_token');
      if (!jwtToken) {
        toastError('Token de autenticação não encontrado. Faça login novamente.');
        return;
      }

      // RFC-0085: Get customerTB_ID from MAIN_VIEW orchestrator (single source of truth)
      const customerId = window.MyIOOrchestrator?.customerTB_ID;
      const customerName =
        user?.customerTitle || user?.customerName || getCurrentDashboardTitle() || 'Cliente';

      if (!customerId) {
        LogHelper.error(
          '[MENU] customerTB_ID not found in MyIOOrchestrator - ensure MAIN_VIEW is configured'
        );
        toastError('ID do cliente não encontrado. Verifique configuração do dashboard.');
        return;
      }

      LogHelper.log('[MENU] Opening temperature settings for customer:', { customerId, customerName });

      MyIOBridge.openTemperatureSettingsModal({
        token: jwtToken,
        customerId: customerId,
        customerName: customerName,
        theme: 'dark',
        onSave: (settings) => {
          LogHelper.log('[MENU] Temperature settings saved:', settings);
          // Dispatch event to notify other widgets
          window.dispatchEvent(
            new CustomEvent('myio:temperature-settings-updated', {
              detail: settings,
            })
          );
        },
        onClose: () => {
          LogHelper.log('[MENU] Temperature settings modal closed');
        },
      });
    });

    LogHelper.log('[MENU] Temperature settings button added successfully');
  }

  // RFC-0107: Add contract devices button for admin users
  // eslint-disable-next-line no-unused-vars -- parked: re-enable when contract devices ship
  function addContractDevicesButton(user) {
    if (document.getElementById('contract-devices-btn')) {
      LogHelper.log('[MENU] Contract devices button already exists');
      return;
    }

    const menuFooter = document.querySelector('.shops-menu-root .menu-footer');
    const logoutBtn = document.getElementById('logout-btn');
    if (!menuFooter) {
      LogHelper.error('[MENU] Menu footer not found - cannot add contract devices button');
      return;
    }

    const contractDevicesBtn = document.createElement('button');
    contractDevicesBtn.id = 'contract-devices-btn';
    contractDevicesBtn.className = 'contract-devices-btn';
    contractDevicesBtn.type = 'button';
    contractDevicesBtn.setAttribute('aria-label', 'Dispositivos Contratados');

    contractDevicesBtn.innerHTML = `
      <span class="contract-icon">📋</span>
      <span class="contract-text">Dispositivos Contratados</span>
    `;

    // Insert before logout button
    if (logoutBtn) menuFooter.insertBefore(contractDevicesBtn, logoutBtn);
    else menuFooter.appendChild(contractDevicesBtn);

    // Click handler
    contractDevicesBtn.addEventListener('click', () => {
      LogHelper.log('[MENU] Contract devices clicked');

      const MyIOBridge = window.MyIOUtils;
      if (!MyIOBridge?.openContractDevicesModal) {
        LogHelper.error('[MENU] openContractDevicesModal not available');
        toastError('Componente de dispositivos contratados nao disponivel.');
        return;
      }

      const jwtToken = localStorage.getItem('jwt_token');
      if (!jwtToken) {
        toastError('Token de autenticacao nao encontrado. Faca login novamente.');
        return;
      }

      // RFC-0107: Get customerTB_ID from MAIN_VIEW orchestrator (single source of truth)
      const customerId = window.MyIOOrchestrator?.customerTB_ID;
      const customerName =
        user?.customerTitle || user?.customerName || getCurrentDashboardTitle() || 'Cliente';

      if (!customerId) {
        LogHelper.error(
          '[MENU] customerTB_ID not found in MyIOOrchestrator - ensure MAIN_VIEW is configured'
        );
        toastError('ID do cliente nao encontrado. Verifique configuracao do dashboard.');
        return;
      }

      LogHelper.log('[MENU] Opening contract devices modal for customer:', { customerId, customerName });

      MyIOBridge.openContractDevicesModal({
        customerId: customerId,
        customerName: customerName,
        jwtToken: jwtToken,
        userEmail: user?.email,
        ui: {
          width: 1100,
        },
        onSaved: (result) => {
          LogHelper.log('[MENU] Contract devices saved:', result);
          // Dispatch event to notify other widgets
          window.dispatchEvent(
            new CustomEvent('myio:contract-devices-updated', {
              detail: result,
            })
          );
        },
        onClose: () => {
          LogHelper.log('[MENU] Contract devices modal closed');
        },
        onError: (error) => {
          LogHelper.error('[MENU] Contract devices error:', error);
          toastError('Erro ao salvar: ' + (error.message || 'Erro desconhecido'));
        },
      });
    });

    LogHelper.log('[MENU] Contract devices button added successfully');
  }

  // RFC-0108: Add measurement setup button for admin users
  // eslint-disable-next-line no-unused-vars -- parked: re-enable when measurement setup ships
  function addMeasurementSetupButton(user) {
    if (document.getElementById('measurement-setup-btn')) {
      LogHelper.log('[MENU] Measurement setup button already exists');
      return;
    }

    const menuFooter = document.querySelector('.shops-menu-root .menu-footer');
    const logoutBtn = document.getElementById('logout-btn');
    if (!menuFooter) {
      LogHelper.error('[MENU] Menu footer not found - cannot add measurement setup button');
      return;
    }

    const measurementSetupBtn = document.createElement('button');
    measurementSetupBtn.id = 'measurement-setup-btn';
    measurementSetupBtn.className = 'measurement-setup-btn';
    measurementSetupBtn.type = 'button';
    measurementSetupBtn.setAttribute('aria-label', 'Configurar Medidas');

    measurementSetupBtn.innerHTML = `
      <span class="measurement-icon">📐</span>
      <span class="measurement-text">Config. Medidas</span>
    `;

    // Insert before logout button
    if (logoutBtn) menuFooter.insertBefore(measurementSetupBtn, logoutBtn);
    else menuFooter.appendChild(measurementSetupBtn);

    // Click handler
    measurementSetupBtn.addEventListener('click', () => {
      LogHelper.log('[MENU] Measurement setup clicked');

      const MyIOBridge = window.MyIOUtils;
      if (!MyIOBridge?.openMeasurementSetupModal) {
        LogHelper.error('[MENU] openMeasurementSetupModal not available');
        toastError('Componente de configuração de medidas não disponível.');
        return;
      }

      const jwtToken = localStorage.getItem('jwt_token');
      if (!jwtToken) {
        toastError('Token de autenticação não encontrado. Faça login novamente.');
        return;
      }

      // RFC-0108: Get customerTB_ID from MAIN_VIEW orchestrator (single source of truth)
      const customerId = window.MyIOOrchestrator?.customerTB_ID;
      const customerName =
        user?.customerTitle || user?.customerName || getCurrentDashboardTitle() || 'Cliente';

      if (!customerId) {
        LogHelper.error(
          '[MENU] customerTB_ID not found in MyIOOrchestrator - ensure MAIN_VIEW is configured'
        );
        toastError('ID do cliente não encontrado. Verifique configuração do dashboard.');
        return;
      }

      LogHelper.log('[MENU] Opening measurement setup modal for customer:', { customerId, customerName });

      // RFC-0108: Get existing settings from orchestrator or MyIOUtils defaults
      const existingSettings =
        window.MyIOOrchestrator?.measurementDisplaySettings ||
        (window.MyIOUtils?.measurementSettings
          ? {
              water: { ...window.MyIOUtils.measurementSettings.water },
              energy: { ...window.MyIOUtils.measurementSettings.energy },
              temperature: { ...window.MyIOUtils.measurementSettings.temperature },
            }
          : null);

      MyIOBridge.openMeasurementSetupModal({
        token: jwtToken,
        customerId: customerId,
        existingSettings: existingSettings,
        userName: user?.firstName || user?.email || '',
        onSave: (settings) => {
          LogHelper.log('[MENU] Measurement settings saved:', settings);
          // RFC-0108: Update MyIOUtils shared settings directly
          if (window.MyIOUtils?.updateMeasurementSettings) {
            window.MyIOUtils.updateMeasurementSettings(settings);
          }
          // Update orchestrator with new settings
          if (window.MyIOOrchestrator) {
            window.MyIOOrchestrator.measurementDisplaySettings = settings;
          }
          // Dispatch event to notify other widgets (TELEMETRY, MAIN_VIEW, etc.)
          window.dispatchEvent(
            new CustomEvent('myio:measurement-settings-updated', {
              detail: settings,
            })
          );
        },
        onClose: () => {
          LogHelper.log('[MENU] Measurement setup modal closed');
        },
      });
    });

    LogHelper.log('[MENU] Measurement setup button added successfully');
  }

// ── Metas: GoalsModal (novo componente — sem requisições no MENU) ─────────────
// Goals JSON é carregado pelo MAIN_VIEW e cacheado em window.MyIOUtils.goalsData.
// O MENU apenas abre o modal e injeta os callbacks de consumo.
const _GOALS_ENTRADA_GROUP_ID = 'f431d17a-ec11-45e0-b92c-83a0d3b6d942';

// Callback de consumo do GoalsModal: totais diários por device via MyIOUtils.fetchGoalsDayTotals.
// Energy é filtrado pelo grupo de entrada; demais domínios vão sem filtro (curados pelo orchestrator).
async function _goalsFetchConsumption(domain, startTs, endTs, granularity, groupId) {
  const custId =
    window.MyIOOrchestrator?.getCredentials?.()?.CUSTOMER_ING_ID || window.MyIOUtils?.customerTB_ID;
  const fn = window.MyIOUtils?.fetchGoalsDayTotals;
  if (!custId || typeof fn !== 'function') return [];
  const gId = domain === 'energy' ? (_GOALS_ENTRADA_GROUP_ID || groupId || null) : null;
  try {
    return await fn(custId, domain, startTs, endTs, granularity, gId);
  } catch (err) {
    LogHelper.warn('[MENU] GoalsModal fetchConsumption falhou:', err?.message);
    return [];
  }
}

// Série de consumo em UMA request (endpoint agregado /{domain}/) — preferida pelo GoalsModal.
// Retorna [{ timestamp, value }] do range inteiro, evitando N requests por dia.
async function _goalsFetchConsumptionSeries(domain, startTs, endTs, granularity, groupId) {
  const custId =
    window.MyIOOrchestrator?.getCredentials?.()?.CUSTOMER_ING_ID || window.MyIOUtils?.customerTB_ID;
  const fn = window.MyIOUtils?.fetchGoalsConsumptionSeries;
  if (!custId || typeof fn !== 'function') return [];
  const gId = domain === 'energy' ? (_GOALS_ENTRADA_GROUP_ID || groupId || null) : null;
  try {
    return await fn(custId, domain, startTs, endTs, granularity, gId);
  } catch (err) {
    LogHelper.warn('[MENU] GoalsModal fetchConsumptionSeries falhou:', err?.message);
    return [];
  }
}

function openGoalsModal() {
  // RFC bridge: child widgets read lib symbols via window.MyIOUtils (only MAIN_VIEW
  // references window.MyIOLibrary). 'GoalsModal' is wired in MAIN_VIEW LIB_SYMBOLS.
  const GoalsModal = window.MyIOUtils?.GoalsModal;
  if (!GoalsModal) {
    toastError('Componente GoalsModal indisponível. Atualize a biblioteca MyIO.');
    return;
  }

  const initialDomain = (() => {
    const tab = window.MyIOOrchestrator?.getVisibleTab?.();
    return ['energy', 'water', 'temperature'].includes(tab) ? tab : 'energy';
  })();

  GoalsModal.open({
    initialDomain,
    // Paleta do dashboard (createMyIOTheme, exposta pela MAIN em MyIOUtils.theme):
    // a modal aplica as CSS vars --myio-* no próprio root (header/tabs/spinner).
    theme: window.MyIOUtils?.theme || undefined,
    // Config vinda das settings do MAIN_VIEW via bridge (fallback aplicado na MAIN).
    // Ajuste da meta: RFC-0052 (GCDR) — o adjustedValue já vem da API por
    // customer × domínio × ano; nenhum delta client-side é injetado aqui.
    defaultPeriodDays: window.MyIOUtils?.goalsDefaultPeriodDays,
    // Throttle das requisições de consumo — fonte única/fallback nas settings do MAIN_VIEW,
    // exposto via window.MyIOUtils.goalsThrottle (já com defaults aplicados na MAIN).
    throttlePerReqMs: window.MyIOUtils?.goalsThrottle?.perReqMs,
    throttleBatchSize: window.MyIOUtils?.goalsThrottle?.batchSize,
    throttleBatchPauseMs: window.MyIOUtils?.goalsThrottle?.batchPauseMs,
    // Preferido: 1 request para o range inteiro (série). O fetchConsumption por-boundary
    // fica como fallback (throttled) caso a série não esteja disponível.
    fetchConsumptionSeries: _goalsFetchConsumptionSeries,
    fetchConsumption: _goalsFetchConsumption,
    fetchTemperature: window.MyIOUtils?.fetchGoalsTemperature
      ? (startTs, endTs) => window.MyIOUtils.fetchGoalsTemperature(startTs, endTs, '1d')
      : undefined,
  });
}

  // RFC-0181/0239: Relatórios → Reports Hub (library). Catalog, defaults, device lists, lazy
  // water/temperature loading and routing (AllReport / Demand Panel v2) live in the lib.
  // Settled data only: provisional ':loading' / ':failed' emissions are not "loaded".
  function isDomainSettled(data) {
    return !!data?.items?.length && !/:(loading|failed)$/.test(String(data.periodKey || ''));
  }

  function openReportsPickerModal() {
    // Second click closes, even if the context could no longer be built.
    if (_reportsHubHandle?.isOpen) {
      _reportsHubHandle.close();
      _reportsHubHandle = null;
      return;
    }
    const U = window.MyIOUtils || {};
    if (typeof U.openReportsHub !== 'function' || typeof U.createDashboardReportsHubContext !== 'function') {
      toastError('Relatórios indisponíveis nesta versão da biblioteca. Atualize a biblioteca MyIO.');
      return;
    }
    try {
      const orch = window.MyIOOrchestrator;
      _reportsHubHandle = U.openReportsHub({
        context: U.createDashboardReportsHubContext({
          orchestrator: orch,
          tbCustomerId: settings.customerTB_ID || window.__myioCustomerTB_ID || '',
          tbBaseUrl: settings.tbBaseUrl || '',
          getJwt: () => localStorage.getItem('jwt_token') || '',
          getDataApiHost: () => U.getDataApiHost?.(),
          isDomainLoaded: (d) => isDomainSettled(window.MyIOOrchestratorData?.[d]),
          temperatureClampRange: U.temperatureClampRange,
          temperatureLimits: U.temperatureLimits,
        }),
        enabledItems: U.enabledReportItems,
        theme: U.theme,
        customerName: orch?.customerName || getCurrentDashboardTitle() || '',
        onOpenReport: (e) => LogHelper.log(`[MENU RFC-0239] Opening report ${e.domain}/${e.item}`),
        onError: (e) => LogHelper.warn(`[MENU RFC-0239] Report ${e.domain}/${e.item} (${e.phase}): ${e.message}`),
      });
    } catch (err) {
      LogHelper.error('[MENU RFC-0239] Reports Hub failed to open:', err?.message || err);
      toastError('Não foi possível abrir os relatórios agora.');
    }
  }

  // RFC-0055: Show modal with shopping options
  // eslint-disable-next-line no-unused-vars -- parked: disabled (see TODO in onDestroy); kept for re-enable
  function showShoppingModal() {
    // tenta usar o documento de nível mais alto (dashboard inteiro)
    const topWin = window.top || window;
    const topDoc = (() => {
      try {
        return topWin.document;
      } catch {
        // Cross-origin access may fail, fallback to current document
        return document;
      }
    })();

    const SCOPE = topDoc; // onde vamos injetar (top-level ou fallback)
    const STYLE_ID = 'myio-shopping-modal-global-styles';
    const MODAL_ID = 'myio-shopping-modal';

    // remove se já existir
    const old = SCOPE.getElementById(MODAL_ID);
    if (old) old.remove();

    // injeta css global uma única vez
    if (!SCOPE.getElementById(STYLE_ID)) {
      const style = SCOPE.createElement('style');
      style.id = STYLE_ID;
      style.textContent = `
      /* overlay global, cobre a viewport toda */
      .myio-modal {
        position: fixed;
        inset: 0;
        z-index: 999999; /* bem alto pra passar por cima de tudo */
        display: flex;
        align-items: center;
        justify-content: center;
        opacity: 0;
        pointer-events: none;
        transition: opacity .2s ease;
        font-family: 'Nunito', system-ui, sans-serif;
      }
      .myio-modal.show { opacity: 1; pointer-events: auto; }
      .myio-modal__overlay {
        position: absolute; inset: 0;
        background: rgba(0,0,0,.55);
        backdrop-filter: blur(3px);
      }
      .myio-modal__window {
        position: relative; z-index: 2;
        background: #fff;
        width: min(480px, 92vw);
        border-radius: 18px;
        box-shadow: 0 18px 60px rgba(0,0,0,.35);
        overflow: hidden;
        transform: translateY(12px) scale(.98);
        transition: transform .25s ease;
      }
      .myio-modal.show .myio-modal__window {
        transform: translateY(0) scale(1);
      }
      .myio-modal__header {
        display:flex; align-items:center; justify-content:space-between;
        padding: 14px 18px;
        background: #5B3CC4; color: #fff;
      }
      .myio-modal__header h3 { margin: 0; font-size: 1.05rem; font-weight: 600; }
      .myio-modal__close {
        background: transparent; border: 0; color: #fff;
        font-size: 22px; line-height: 1; cursor: pointer;
      }
      .myio-modal__body {
        padding: 14px;
        display: grid; gap: 10px;
      }
      .myio-shop {
        display:flex; align-items:center; gap: 12px;
        background: #fafafa; border: 1px solid #e6e6e6;
        border-radius: 12px; padding: 12px 14px; cursor:pointer;
        transition: background .15s, transform .15s, border-color .15s;
      }
      .myio-shop:hover { background:#f2ecff; border-color:#7b5dfb; transform: translateY(-1px); }
      .myio-shop__icon { font-size: 26px; }
      .myio-shop__title { margin:0; font-size: 1rem; color:#222; }
      .myio-shop__sub { margin:0; font-size:.8rem; color:#666; }
      @media (max-width: 480px){
        .myio-modal__window{ width: 94vw; }
      }
    `;
      SCOPE.head.appendChild(style);
    }

    // cria o modal no topo
    const modal = SCOPE.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'myio-modal';
    modal.innerHTML = `
    <div class="myio-modal__overlay" role="presentation"></div>
    <div class="myio-modal__window" role="dialog" aria-modal="true" aria-labelledby="myio-modal-title">
      <div class="myio-modal__header">
        <h3 id="myio-modal-title">Selecione o Shopping</h3>
        <button class="myio-modal__close" aria-label="Fechar">&times;</button>
      </div>
      <div class="myio-modal__body">
        <div class="myio-shop" data-url="https://dashboard.myio-bas.com/dashboards/all/ed5a0dd0-a3b7-11f0-afe1-175479a33d89">
          <div class="myio-shop__icon">🏢</div>
          <div>
            <p class="myio-shop__title">Mestre Álvaro</p>
            <p class="myio-shop__sub">Vitória - ES</p>
          </div>
        </div>
        <div class="myio-shop" data-url="https://dashboard.myio-bas.com/dashboards/all/1e785950-af55-11f0-9722-210aa9448abc">
          <div class="myio-shop__icon">🏬</div>
          <div>
            <p class="myio-shop__title">Mont Serrat</p>
            <p class="myio-shop__sub">Serra - ES</p>
          </div>
        </div>
      </div>
    </div>
  `;
    SCOPE.body.appendChild(modal);

    // bloqueia scroll do dashboard enquanto o modal está aberto
    const prevOverflow = SCOPE.body.style.overflow;
    SCOPE.body.style.overflow = 'hidden';

    const overlay = modal.querySelector('.myio-modal__overlay');
    const btnClose = modal.querySelector('.myio-modal__close');

    const close = () => {
      modal.classList.remove('show');
      setTimeout(() => {
        modal.remove();
        SCOPE.body.style.overflow = prevOverflow || '';
      }, 220);
    };

    overlay.addEventListener('click', close);
    btnClose.addEventListener('click', close);
    SCOPE.addEventListener('keydown', escCloseOnce, true);
    function escCloseOnce(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
        SCOPE.removeEventListener('keydown', escCloseOnce, true);
      }
    }

    modal.querySelectorAll('.myio-shop').forEach((el) => {
      el.addEventListener('click', () => {
        const url = el.getAttribute('data-url');
        LogHelper.log('[MENU] Trocar shopping:', url);
        close();
        setTimeout(() => {
          topWin.location.href = url;
        }, 240);
      });
    });

    // anima
    requestAnimationFrame(() => modal.classList.add('show'));
  }

  // RFC-0056 FIX: Emit initial dashboard-state to prevent race condition
  // The first link is usually the default (energy/telemetry)
  // This ensures HEADER and other widgets know the initial domain immediately
  function emitInitialDashboardState() {
    // ED-1400: deep link (#water, #alarm&…) para uma aba visível (scope.links já respeita
    // restrict_view) → seleciona ESSA aba pelo mesmo caminho do clique (dispatch + troca de
    // conteúdo). Aba restrita/desconhecida → padrão abaixo (1ª aba), como sempre.
    const deepLink = window.MyIOUtils?.getDeepLink?.() || null;
    const dlIndex = findDeepLinkMenuIndex(scope.links, deepLink);
    if (dlIndex >= 0) {
      LogHelper.log(`[MENU] ED-1400: deep link → aba inicial ${deepLink.domain}`);
      scope.changeDashboardState(
        { preventDefault() {}, __deepLink: true, __deepLinkSettings: deepLink.action === 'settings' },
        scope.links[dlIndex].stateId,
        dlIndex
      );
      _deepLinkAppliedDomain = deepLink.domain;
      self.ctx.detectChanges?.();
      return;
    }
    if (deepLink) {
      if (findDeepLinkMenuIndex(_originalMenuLinks, deepLink) >= 0) {
        // a aba existe no MENU mas o restrict_view a escondeu → modal + redirect
        if (denyDeepLinkTab(deepLink.domain)) return;
      } else {
        // domínio sem aba neste painel → desconhecido: só limpa o hash e segue o padrão
        LogHelper.warn(`[MENU] ED-1400: deep link sem aba no MENU (${deepLink.domain}) — hash removido`);
        window.__myioDeepLinkPending = null;
        clearDeepLinkHashFromMenu();
      }
    }

    const firstLink = scope.links && scope.links[0];
    if (firstLink && firstLink.enableLink !== false) {
      const firstStateId = firstLink.stateId || 'telemetry_content';
      const firstDomain = DOMAIN_BY_STATE[firstStateId] || 'energy';

      LogHelper.log(`[MENU] RFC-0056 FIX: Emitting initial dashboard-state for domain: ${firstDomain}`);

      window.dispatchEvent(
        new CustomEvent('myio:dashboard-state', {
          detail: { tab: firstDomain },
        })
      );
    } else {
      // Fallback: emit energy as default
      LogHelper.log(`[MENU] RFC-0056 FIX: No first link found, emitting default domain: energy`);

      window.dispatchEvent(
        new CustomEvent('myio:dashboard-state', {
          detail: { tab: 'energy' },
        })
      );
    }
  }
  setTimeout(emitInitialDashboardState, 100); //Small delay to ensure HEADER is ready to listen

  // === Atalho global para abrir o modal (Ctrl+K / ⌘K) ===
  (function attachGlobalHotkey() {
    const topDoc = (window.top && window.top.document) || document;
    const isEditable = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

    function onKeyDown(e) {
      // Mac = meta (⌘), Win/Linux = ctrl

      const isMac = /mac/i.test(navigator.userAgent);
      const meta = isMac ? e.metaKey : e.ctrlKey;

      if (!meta) return;
      // aceita 'k' min/maiúscula
      if ((e.key && e.key.toLowerCase() === 'k') || e.code === 'KeyK') {
        // não acione se o foco estiver digitando em um campo
        if (isEditable(e.target)) return;
        e.preventDefault();
        // TODO: showShoppingModal() disabled for now
      }
    }

    topDoc.addEventListener('keydown', onKeyDown, true);

    // garanta limpeza quando o widget sair
    const oldDestroy = self.onDestroy;
    self.onDestroy = function () {
      try {
        topDoc.removeEventListener('keydown', onKeyDown, true);
      } catch {
        // Ignore cleanup errors (topDoc may no longer be accessible)
      }
      if (versionCheckerInstance?.destroy) {
        try { versionCheckerInstance.destroy(); } catch { /* ignore */ }
        versionCheckerInstance = null;
      }
      self.ctx.$scope.__menuInitialized = false; 
      if (typeof oldDestroy === 'function') oldDestroy();
    };
  })();

  // RFC-0139: Theme toggle icon listener
  // Listen for theme changes from MAIN and update icon
  // State: 'light' (default) or 'dark'
  let currentTheme = 'light';
  let versionCheckerInstance = null;

  (function initThemeToggleListener() {
    const themeIcon = document.getElementById('theme-toggle-icon');
    if (!themeIcon) {
      LogHelper.warn('[MENU] RFC-0139: theme-toggle-icon element not found');
      return;
    }

    // Update icon based on theme
    function updateThemeIcon(theme) {
      currentTheme = theme;
      themeIcon.textContent = theme === 'dark' ? '🌙' : '☀️';
      themeIcon.title = theme === 'dark' ? 'Tema escuro ativo' : 'Tema claro ativo';
      LogHelper.log(`[MENU] RFC-0139: Theme icon updated to ${theme === 'dark' ? '🌙' : '☀️'}`);

      // RFC-0139: Update LibraryVersionChecker theme if instance exists
      if (versionCheckerInstance && typeof versionCheckerInstance.setTheme === 'function') {
        versionCheckerInstance.setTheme(theme);
        LogHelper.log(`[MENU] RFC-0139: LibraryVersionChecker theme updated to ${theme}`);
      }
    }

    // Listen for theme changes from MAIN
    window.addEventListener('myio:theme-changed', (ev) => {
      const { theme } = ev.detail || {};
      if (theme === 'dark' || theme === 'light') {
        updateThemeIcon(theme);
      } else {
        LogHelper.warn(`[MENU] RFC-0139: Invalid theme received: ${theme}`);
      }
    });

    // Click handler: toggle theme via MyIOUtils (RFC-0139)
    themeIcon.style.cursor = 'pointer';
    themeIcon.addEventListener('click', () => {
      if (window.MyIOUtils?.toggleTheme) {
        window.MyIOUtils.toggleTheme();
      } else {
        // Fallback if MyIOUtils not yet available
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        updateThemeIcon(newTheme);
        window.dispatchEvent(new CustomEvent('myio:theme-changed', { detail: { theme: newTheme } }));
      }
    });

    // Ícone inicial = tema atual. O MENU pode carregar antes da MAIN, então também lê a escolha
    // salva no navegador (mesma chave 'myio:theme' da MAIN); light é o padrão.
    let initialTheme = window.MyIOUtils?.getTheme?.();
    if (initialTheme !== 'dark' && initialTheme !== 'light') {
      try {
        initialTheme = localStorage.getItem('myio:theme');
      } catch {
        initialTheme = null;
      }
    }
    updateThemeIcon(initialTheme === 'dark' ? 'dark' : 'light');
    LogHelper.log('[MENU] RFC-0139: Theme toggle listener initialized');
  })();

  // ── Configurações Cliente (apenas MyIO @myio.com.br) ─────────────────────────
  // Gerencia atributos SERVER_SCOPE do Customer: canShowDemandButtons, master_admin_password
  function openClientConfigModal(user) {
    const topWin = window.top || window;
    const topDoc = (() => {
      try {
        return topWin.document;
      } catch {
        return document;
      }
    })();

    const jwtToken = localStorage.getItem('jwt_token');
    if (!jwtToken) {
      toastError('Token não encontrado. Faça login novamente.');
      return;
    }

    const orch = window.MyIOOrchestrator;
    const customerId = orch?.customerTB_ID || user?.customerId?.id;
    if (!customerId) {
      toastError('ID do cliente não encontrado.');
      return;
    }

    const customerName =
      orch?.customerName || user?.customerTitle || user?.customerName || getCurrentDashboardTitle() || '';
    const tbBase = self.ctx?.settings?.tbBaseUrl || '';

    // ── CSS ──────────────────────────────────────────────────────────────────
    const STYLE_ID = 'myio-client-config-styles';
    if (!topDoc.getElementById(STYLE_ID)) {
      const s = topDoc.createElement('style');
      s.id = STYLE_ID;
      s.textContent = `
        .mcc-overlay{position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .2s ease;font-family:'Nunito',system-ui,sans-serif}
        .mcc-overlay.show{opacity:1;pointer-events:auto}
        .mcc-bg{position:absolute;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(4px)}
        .mcc-card{position:relative;z-index:2;background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.28);width:min(520px,95vw);max-height:90vh;display:flex;flex-direction:column;overflow:hidden;transform:translateY(12px) scale(.98);transition:transform .2s ease}
        .mcc-card.is-maximized{width:100vw!important;max-width:100vw!important;height:100vh!important;max-height:100vh!important;border-radius:0}
        .mcc-overlay.show .mcc-card{transform:translateY(0) scale(1)}
        .mcc-header{display:flex;align-items:center;justify-content:space-between;padding:10px 16px;background:#3e1a7d;color:#fff;min-height:36px}
        .mcc-header h3{margin:0;font-size:14px;font-weight:600;display:flex;align-items:center;gap:8px}
        .mcc-close{background:transparent;border:none;color:#fff;font-size:24px;line-height:1;cursor:pointer;padding:4px;border-radius:4px;transition:background .15s}
        .mcc-close:hover{background:rgba(255,255,255,.15)}
        .mcc-body{padding:20px;display:flex;flex-direction:column;gap:18px;overflow-y:auto;flex:1;min-height:0}
        .mcc-loading{display:flex;align-items:center;justify-content:center;gap:10px;padding:32px 0;color:#6B7280;font-size:13px}
        .mcc-spinner{width:18px;height:18px;border:2px solid #E9E0FA;border-top-color:#7B2FF7;border-radius:50%;animation:mcc-spin .7s linear infinite;flex-shrink:0}
        @keyframes mcc-spin{to{transform:rotate(360deg)}}
        .mcc-section{border:1px solid #E9E0FA;border-radius:12px;overflow:hidden}
        .mcc-section-title{background:#F3ECF9;padding:8px 14px;font-size:11px;font-weight:700;color:#5B2D8E;letter-spacing:.6px;text-transform:uppercase}
        .mcc-field{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;gap:12px}
        .mcc-field + .mcc-field{border-top:1px solid #F3F4F6}
        .mcc-field-label{display:flex;flex-direction:column;gap:3px;min-width:0}
        .mcc-field-name{font-size:13px;font-weight:600;color:#1F2937}
        .mcc-field-desc{font-size:11px;color:#6B7280;line-height:1.3}
        .mcc-toggle{position:relative;width:42px;height:24px;flex-shrink:0}
        .mcc-toggle input{opacity:0;width:0;height:0;position:absolute}
        .mcc-toggle-track{position:absolute;inset:0;background:#D1D5DB;border-radius:24px;cursor:pointer;transition:background .2s}
        .mcc-toggle input:checked + .mcc-toggle-track{background:#7B2FF7}
        .mcc-toggle-thumb{position:absolute;top:3px;left:3px;width:18px;height:18px;background:#fff;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.2);transition:transform .2s;pointer-events:none}
        .mcc-toggle input:checked ~ .mcc-toggle-thumb{transform:translateX(18px)}
        .mcc-password-wrap{display:flex;gap:8px;align-items:center}
        .mcc-input{flex:1;padding:8px 10px;border:1px solid #D1D5DB;border-radius:8px;font-size:13px;color:#1F2937;outline:none;transition:border-color .15s}
        .mcc-input:focus{border-color:#7B2FF7;box-shadow:0 0 0 3px rgba(123,47,247,.1)}
        .mcc-footer{display:flex;justify-content:flex-end;gap:10px;padding:14px 20px;border-top:1px solid #F3F4F6}
        .mcc-btn{padding:8px 20px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;transition:all .15s;border:none}
        .mcc-btn-cancel{background:#F3F4F6;color:#374151}
        .mcc-btn-cancel:hover{background:#E5E7EB}
        .mcc-btn-save{background:#7B2FF7;color:#fff}
        .mcc-btn-save:hover:not(:disabled){background:#6a25e0}
        .mcc-btn-save:disabled{opacity:.5;cursor:not-allowed}
        .mcc-error{font-size:12px;color:#DC2626;padding:0 20px 12px;text-align:right}
      `;
      topDoc.head.appendChild(s);
    }

    // Remove modal anterior
    const existing = topDoc.getElementById('myio-client-config-modal');
    if (existing) existing.remove();

    const modal = topDoc.createElement('div');
    modal.id = 'myio-client-config-modal';
    modal.className = 'mcc-overlay';
    modal.innerHTML = `
      <div class="mcc-bg"></div>
      <div class="mcc-card">
        <div class="mcc-header">
          <h3>🏢 Configurações Cliente${customerName ? ` — ${customerName}` : ''}</h3>
          <button class="mcc-close" aria-label="Fechar">&times;</button>
        </div>
        <div class="mcc-body">
          <div class="mcc-loading">
            <span class="mcc-spinner"></span>
            Carregando configurações…
          </div>
        </div>
        <div class="mcc-footer" style="display:none">
          <button class="mcc-btn mcc-btn-cancel">Cancelar</button>
          <button class="mcc-btn mcc-btn-save" disabled>Salvar</button>
        </div>
      </div>
    `;
    topDoc.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add('show'));

    let mccChrome = null;
    const closeModal = () => {
      mccChrome?.destroy();
      mccChrome = null;
      modal.classList.remove('show');
      setTimeout(() => modal.remove(), 200);
    };
    modal.querySelector('.mcc-bg').addEventListener('click', closeModal);
    modal.querySelector('.mcc-close').addEventListener('click', closeModal);
    modal.querySelector('.mcc-btn-cancel').addEventListener('click', closeModal);

    // Moldura padrão (lib via ponte MyIOUtils): header no acento do tema (com maximizar) +
    // footer premium. Sem a lib nova, fica o header atual.
    const mccCard = modal.querySelector('.mcc-card');
    mccChrome =
      window.MyIOUtils?.createPremiumModalChrome?.({
        modalId: 'mcc-modal',
        icon: '🏢',
        title: `Configurações Cliente${customerName ? ` — ${customerName}` : ''}`,
        modalEl: mccCard,
        headerSlot: mccCard.querySelector('.mcc-header'),
        headerRadius: '16px 16px 0 0',
        onClose: closeModal,
        footer: { customerName },
      }) || null;
    const escHandler = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        topDoc.removeEventListener('keydown', escHandler);
      }
    };
    topDoc.addEventListener('keydown', escHandler);

    // ── Carrega atributos atuais ──────────────────────────────────────────────
    const KEYS = ['canShowDemandButtons', 'tickets_enabled', 'tickets_only_to_myio', 'master_admin_password'];
    const fetchUrl = `${tbBase}/api/plugins/telemetry/CUSTOMER/${customerId}/values/attributes/SERVER_SCOPE?keys=${KEYS.join(',')}`;

    fetch(fetchUrl, { headers: { 'X-Authorization': `Bearer ${jwtToken}` } })
      .then((r) => (r.ok ? r.json().catch(() => []) : []))
      .then((attrs) => {
        const attrMap = {};
        if (Array.isArray(attrs))
          attrs.forEach((a) => {
            attrMap[a.key] = a.value;
          });

        const currentDemand = attrMap['canShowDemandButtons'] ?? null;
        const rawTickets = attrMap['tickets_enabled'];
        const currentTickets =
          rawTickets === true || rawTickets === 'true' || rawTickets === 1 || rawTickets === '1';
        const rawOnlyMyio = attrMap['tickets_only_to_myio'];
        // Default TRUE — only false when explicitly set to false/0/'false'/'0'
        const currentOnlyMyio = !(
          rawOnlyMyio === false ||
          rawOnlyMyio === 'false' ||
          rawOnlyMyio === 0 ||
          rawOnlyMyio === '0'
        );

        const body = modal.querySelector('.mcc-body');
        const footer = modal.querySelector('.mcc-footer');

        body.innerHTML = `
          <div class="mcc-section">
            <div class="mcc-section-title">Funcionalidades</div>
            <div class="mcc-field">
              <div class="mcc-field-label">
                <span class="mcc-field-name">Pico de Demanda + Telemetrias Instantâneas (modal de energia)</span>
                <span class="mcc-field-desc">
                  Controla <strong>em conjunto</strong> os dois botões do modal de energia — <strong>📊 Pico de Demanda</strong> e <strong>⚡ Telemetrias Instantâneas</strong> (não há controle separado por botão).<br>
                  <strong>Ligado:</strong> exibe os dois botões em todos os medidores de energia.<br>
                  <strong>Desligado:</strong> oculta os dois em todos os medidores.<br>
                  <strong>Não definido:</strong> regra automática por tipo — exibe em Entrada e Área Comum, oculta em Lojas (<code>deviceProfile = 3F_MEDIDOR</code>).<br>
                  <em>Atributo:</em> <code>canShowDemandButtons</code>
                  ${currentDemand === null ? ' <span style="color:#F59E0B">(não definido — usando a regra automática por tipo)</span>' : ''}
                </span>
              </div>
              <label class="mcc-toggle" title="canShowDemandButtons">
                <input type="checkbox" id="mcc-demand-toggle" ${currentDemand === true ? 'checked' : ''}>
                <span class="mcc-toggle-track"></span>
                <span class="mcc-toggle-thumb"></span>
              </label>
            </div>
            <div class="mcc-field">
              <div class="mcc-field-label">
                <span class="mcc-field-name">Módulo de Chamados (FreshDesk)</span>
                <span class="mcc-field-desc">
                  Habilita a aba Chamados, o botão no HEADER e o badge nos devices.<br>
                  <em>Atributo:</em> <code>tickets_enabled</code>
                  ${rawTickets === undefined || rawTickets === null ? ' <span style="color:#F59E0B">(não definido — padrão: desabilitado)</span>' : ''}
                </span>
              </div>
              <label class="mcc-toggle" title="tickets_enabled">
                <input type="checkbox" id="mcc-tickets-toggle" ${currentTickets ? 'checked' : ''}>
                <span class="mcc-toggle-track"></span>
                <span class="mcc-toggle-thumb"></span>
              </label>
            </div>
            <div class="mcc-field" id="mcc-only-myio-row" style="${currentTickets ? '' : 'opacity:.4;pointer-events:none;'}">
              <div class="mcc-field-label" style="padding-left:12px;border-left:3px solid #E9E0FA;">
                <span class="mcc-field-name">Restringir apenas para @myio.com.br</span>
                <span class="mcc-field-desc">
                  Se ativado, a feature de chamados fica visível apenas para usuários com e-mail <code>@myio.com.br</code>.<br>
                  <em>Atributo:</em> <code>tickets_only_to_myio</code>
                  ${rawOnlyMyio === undefined || rawOnlyMyio === null ? ' <span style="color:#F59E0B">(não definido — padrão: apenas @myio.com.br)</span>' : ''}
                </span>
              </div>
              <label class="mcc-toggle" title="tickets_only_to_myio">
                <input type="checkbox" id="mcc-only-myio-toggle" ${currentOnlyMyio ? 'checked' : ''} ${currentTickets ? '' : 'disabled'}>
                <span class="mcc-toggle-track"></span>
                <span class="mcc-toggle-thumb"></span>
              </label>
            </div>
          </div>
          <div class="mcc-section">
            <div class="mcc-section-title">Segurança</div>
            <div class="mcc-field">
              <div class="mcc-field-label">
                <span class="mcc-field-name">Senha Master Admin</span>
                <span class="mcc-field-desc">
                  Senha exigida para ações administrativas sensíveis.<br>
                  <em>Atributo:</em> <code>master_admin_password</code>
                </span>
              </div>
              <div class="mcc-password-wrap">
                <input type="password" id="mcc-password-input" class="mcc-input" placeholder="Nova senha…" autocomplete="new-password" style="width:180px">
              </div>
            </div>
          </div>
          <div class="mcc-error" id="mcc-error-msg" style="display:none"></div>
        `;

        footer.style.display = '';
        const saveBtn = footer.querySelector('.mcc-btn-save');

        // Habilita salvar ao detectar qualquer mudança
        const enableSave = () => {
          saveBtn.disabled = false;
        };
        modal.querySelector('#mcc-demand-toggle').addEventListener('change', enableSave);
        modal.querySelector('#mcc-tickets-toggle').addEventListener('change', (e) => {
          enableSave();
          const onlyMyioRow = modal.querySelector('#mcc-only-myio-row');
          const onlyMyioToggle = modal.querySelector('#mcc-only-myio-toggle');
          const on = e.target.checked;
          if (onlyMyioRow) {
            onlyMyioRow.style.opacity = on ? '' : '.4';
            onlyMyioRow.style.pointerEvents = on ? '' : 'none';
          }
          if (onlyMyioToggle) onlyMyioToggle.disabled = !on;
        });
        modal.querySelector('#mcc-only-myio-toggle').addEventListener('change', enableSave);
        modal.querySelector('#mcc-password-input').addEventListener('input', enableSave);

        // ── Salvar ────────────────────────────────────────────────────────────
        saveBtn.addEventListener('click', async () => {
          saveBtn.disabled = true;
          saveBtn.textContent = 'Salvando…';
          const errEl = modal.querySelector('#mcc-error-msg');
          errEl.style.display = 'none';

          const demandValue = modal.querySelector('#mcc-demand-toggle').checked;
          const ticketsValue = modal.querySelector('#mcc-tickets-toggle').checked;
          const onlyMyioValue = modal.querySelector('#mcc-only-myio-toggle').checked;
          const passwordValue = modal.querySelector('#mcc-password-input').value.trim();

          const payload = {
            canShowDemandButtons: demandValue,
            tickets_enabled: ticketsValue,
            tickets_only_to_myio: ticketsValue ? onlyMyioValue : false,
          };
          if (passwordValue) payload.master_admin_password = passwordValue;

          try {
            const res = await fetch(
              `${tbBase}/api/plugins/telemetry/CUSTOMER/${customerId}/attributes/SERVER_SCOPE`,
              {
                method: 'POST',
                headers: { 'X-Authorization': `Bearer ${jwtToken}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              }
            );
            if (!res.ok) {
              const errText = await res.text().catch(() => '');
              throw new Error(`HTTP ${res.status}${errText ? ': ' + errText.slice(0, 120) : ''}`);
            }
            LogHelper.log('[MENU] Configurações Cliente salvas:', payload);
            saveBtn.textContent = '✓ Salvo';
            saveBtn.style.background = '#16A34A';
            setTimeout(() => {
              saveBtn.textContent = 'Salvar';
              saveBtn.style.background = '';
              saveBtn.disabled = true;
            }, 2000);
          } catch (err) {
            LogHelper.error('[MENU] Erro ao salvar Configurações Cliente:', err);
            errEl.textContent = 'Erro ao salvar: ' + err.message;
            errEl.style.display = 'block';
            saveBtn.disabled = false;
            saveBtn.textContent = 'Salvar';
          }
        });
      })
      .catch((err) => {
        LogHelper.error('[MENU] Erro ao carregar Configurações Cliente:', err);
        modal.querySelector('.mcc-body').innerHTML =
          `<div style="padding:24px;text-align:center;color:#DC2626;font-size:13px">Erro ao carregar configurações: ${err.message}</div>`;
        modal.querySelector('.mcc-footer').style.display = '';
      });

    LogHelper.log('[MENU] Configurações Cliente modal aberta para customer:', customerId);
  }

  // RFC-0137: Initialize LibraryVersionChecker component
  (function initLibraryVersionChecker() {
    const container = document.getElementById('lib-version-display');
    if (!container) {
      LogHelper.warn('[MENU] RFC-0137: lib-version-display container not found');
      return;
    }

    // Idempotent mount: TB re-runs onInit (resize/state change/reconfig) and the
    // version checker appends to the container — without this, each re-init stacks
    // another badge. Destroy the prior instance (stops its toast interval) and
    // clear the container before mounting a fresh one.
    if (versionCheckerInstance && typeof versionCheckerInstance.destroy === 'function') {
      versionCheckerInstance.destroy();
      versionCheckerInstance = null;
    }
    container.innerHTML = '';

    const MyIOLib = window.MyIOUtils;
    // Collapsed-state hover tooltip (see initCollapseHoverTooltip) reads this
    // aria-label — the badge's own inner markup comes from the library
    // component below and isn't ours to annotate directly.
    container.setAttribute('aria-label', `MyIO Lib v${MyIOLib?.version || 'unknown'}`);
    if (MyIOLib && typeof MyIOLib.createLibraryVersionChecker === 'function') {
      // Homolog channel toggle from MAIN_VIEW (settingsSchema.homologMode). When
      // ON, validate against the latest -homolog build instead of latest stable.
      const preferHomolog = window.MyIOUtils?.homologMode === true;
      // RFC-0139: Store instance for theme updates
      versionCheckerInstance = MyIOLib.createLibraryVersionChecker(container, {
        packageName: 'myio-js-library',
        currentVersion: MyIOLib.version || 'unknown',
        preferHomolog,
        theme: currentTheme, // Use current theme state
        onStatusChange: (status, currentVer, latestVer) => {
          LogHelper.log(
            `[MENU] RFC-0137: Version status: ${status} (current: ${currentVer}, latest: ${latestVer}, channel: ${preferHomolog ? 'homolog' : 'stable'})`
          );
        },
      });
    } else {
      LogHelper.warn('[MENU] RFC-0137: createLibraryVersionChecker not available in MyIOBridge');
      // Fallback: show version only
      const version = MyIOLib?.version || 'unknown';
      container.innerHTML = `<span style="font-size:12px;color:#9CA3AF;opacity:0.8;">v${version}</span>`;
    }
  })();
};
