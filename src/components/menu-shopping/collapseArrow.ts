/**
 * Floating "recolher menu" handle (parity with the v-5.2.0 MENU widget).
 *
 * A vertical pill that straddles the right edge of the menu panel, vertically centered. It is
 * appended to document.body with `position: fixed` and its own unscoped <style>: inside a
 * ThingsBoard widget the panel clips its overflow and the widget CSS is view-encapsulated, so an
 * in-panel element half outside the edge would be cut off.
 */

const STYLE_ID = 'myio-menu-collapse-arrow-styles';
const ARROW_CLASS = 'myio-menu-collapse-arrow';

function injectStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .${ARROW_CLASS} {
      position: fixed;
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
      opacity: 0.6;
      /* Below every overlay/modal (TB dialogs use 1000), above dashboard content. */
      z-index: 999;
      transition: background 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease;
    }
    .${ARROW_CLASS}:hover,
    .${ARROW_CLASS}:focus-visible { opacity: 1; }
    .${ARROW_CLASS}:hover {
      background: #dde0e6;
      box-shadow: 0 2px 10px rgba(31, 28, 53, 0.22);
    }
    .${ARROW_CLASS}:focus-visible {
      outline: 3px solid rgba(123, 93, 251, 0.4);
      outline-offset: 2px;
    }
    .${ARROW_CLASS}[data-theme="dark"] {
      border-color: #3a3f55;
      background: #262b3f;
      color: #d7dbea;
    }
    .${ARROW_CLASS}__icon {
      font-size: 12px;
      line-height: 1;
      transition: transform 0.2s ease;
    }
    .${ARROW_CLASS}.is-collapsed .${ARROW_CLASS}__icon { transform: rotate(180deg); }
  `;
  doc.head.appendChild(style);
}

export interface MenuCollapseArrow {
  setCollapsed(collapsed: boolean): void;
  setTheme(theme: string): void;
  reposition(): void;
  destroy(): void;
}

export interface MenuCollapseArrowOptions {
  /** Element whose right edge the handle straddles (the menu panel). */
  anchor: HTMLElement;
  collapsed: boolean;
  theme?: string;
  onToggle: () => void;
}

export function createMenuCollapseArrow(options: MenuCollapseArrowOptions): MenuCollapseArrow {
  const { anchor, onToggle } = options;
  const doc = anchor.ownerDocument;
  const win = doc.defaultView;
  injectStyles(doc);

  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = ARROW_CLASS;
  btn.innerHTML = `<span class="${ARROW_CLASS}__icon">‹</span>`;
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    onToggle();
  });

  const reposition = (): void => {
    if (!anchor.isConnected) {
      btn.style.display = 'none';
      return;
    }
    const rect = anchor.getBoundingClientRect();
    btn.style.display = rect.width > 0 && rect.height > 0 ? '' : 'none';
    const halfWidth = btn.offsetWidth / 2 || 14;
    const halfHeight = btn.offsetHeight / 2 || 30;
    btn.style.left = `${Math.round(rect.right - halfWidth)}px`;
    btn.style.top = `${Math.round(rect.top + rect.height / 2 - halfHeight)}px`;
  };

  const setCollapsed = (collapsed: boolean): void => {
    btn.classList.toggle('is-collapsed', collapsed);
    const label = collapsed ? 'Expandir menu' : 'Recolher menu';
    btn.title = label;
    btn.setAttribute('aria-label', label);
    reposition();
  };

  doc.body.appendChild(btn);
  btn.dataset.theme = options.theme || 'light';
  setCollapsed(options.collapsed);

  // The panel width animates and the dashboard can reflow without a window resize: a light
  // poll keeps the handle glued to the edge (same approach as v-5.2.0).
  win?.addEventListener('resize', reposition);
  const timer = win ? win.setInterval(reposition, 300) : null;

  return {
    setCollapsed,
    setTheme(theme: string): void {
      btn.dataset.theme = theme;
    },
    reposition,
    destroy(): void {
      win?.removeEventListener('resize', reposition);
      if (timer != null) win?.clearInterval(timer);
      btn.remove();
    },
  };
}
