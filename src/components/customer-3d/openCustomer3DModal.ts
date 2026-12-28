/**
 * RFC-0245 — premium modal shell around createCustomer3DView.
 * The modal is only the frame; every feature lives in the view, so a host that
 * mounts the view inline (GCDR web) gets exactly the same behaviour.
 */
import { ModalHeader } from '../../utils/ModalHeader';
import { resolveOverlayZIndex } from '../premium-modals/dialog/stacking';
import { createCustomer3DView } from './Customer3DView';
import { CUSTOMER3D_I18N } from './i18n';
import type { Customer3DModalController, Customer3DModalOptions, Customer3DThemePalette } from './types';

const BASE_Z_INDEX = 10600;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * Paleta do dashboard (createMyIOTheme ou mapa plano de --myio-*), a mesma fonte do
 * Settings: `themePalette` explícito ou `window.MyIOUtils.theme`. Sem paleta, ficam os
 * defaults MYIO do ModalHeader e da view.
 */
function applyPalette(modal: HTMLElement, head: HTMLElement, palette?: Customer3DThemePalette): void {
  const source =
    palette ??
    (typeof window !== 'undefined'
      ? (window as { MyIOUtils?: { theme?: Customer3DThemePalette } }).MyIOUtils?.theme
      : undefined);
  if (!source) return;
  const vars =
    typeof (source as { cssVars?: unknown }).cssVars === 'function'
      ? (source as { cssVars(): Record<string, string> }).cssVars()
      : (source as Record<string, string>);
  if (!vars || typeof vars !== 'object') return;
  Object.entries(vars).forEach(([k, v]) => {
    if (k.startsWith('--') && typeof v === 'string') modal.style.setProperty(k, v);
  });
  const accent = vars['--myio-brand-700'] || vars['--myio-primary'];
  if (accent) head.style.setProperty('--modal-header-bg', accent);
}

export function openCustomer3DModal(options: Customer3DModalOptions = {}): Customer3DModalController {
  const t = CUSTOMER3D_I18N[options.locale === 'en' ? 'en' : 'pt-BR'];
  const target = options.container ?? document.body;
  const previousFocus = document.activeElement as HTMLElement | null;

  const overlay = document.createElement('div');
  overlay.className = 'myio-customer3d-overlay';
  overlay.style.zIndex = String(resolveOverlayZIndex(target, BASE_Z_INDEX));

  const modal = document.createElement('div');
  modal.className = 'myio-customer3d-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('data-theme', options.theme === 'dark' ? 'dark' : 'light');

  // Cabeçalho padrão das modais premium (RFC-0121 ModalHeader), o mesmo do Settings:
  // ícone + título, tema, maximizar e fechar; cor de fundo vinda da paleta do cliente.
  const title = options.title ?? t.title;
  const modalId = `myio-customer3d-${Date.now().toString(36)}`;
  let theme: 'dark' | 'light' = options.theme === 'dark' ? 'dark' : 'light';
  modal.setAttribute('aria-label', title);
  const headWrap = document.createElement('div');
  headWrap.innerHTML = ModalHeader.generateHTML({
    icon: '🏬',
    title: escapeHtml(title),
    modalId,
    showThemeToggle: true,
    showMaximize: true,
    showClose: true,
    draggable: false,
  });
  const head = headWrap.firstElementChild as HTMLElement;
  applyPalette(modal, head, options.themePalette);

  const body = document.createElement('div');
  body.className = 'myio-customer3d-modal__body';
  modal.append(head, body);
  overlay.appendChild(modal);
  target.appendChild(overlay);

  const view = createCustomer3DView(body, options);
  let closed = false;

  function close(): void {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    header.destroy();
    view.destroy();
    overlay.remove();
    try {
      previousFocus?.focus?.();
    } catch {
      /* element may be gone */
    }
    options.onClose?.();
  }

  function onKey(ev: KeyboardEvent): void {
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      close();
    }
  }

  document.addEventListener('keydown', onKey, true);
  const header = ModalHeader.createController({
    modalId,
    theme,
    maximizeTarget: modal,
    maximizedClass: 'is-maximized',
    onClose: close,
    onThemeChange: (next) => {
      theme = next;
      modal.setAttribute('data-theme', next);
      view.setTheme(next);
    },
  });
  ModalHeader.updateState(modalId, { theme });
  overlay.addEventListener('pointerdown', (ev) => {
    if (ev.target === overlay) close();
  });
  (head.querySelector(`#${modalId}-close`) as HTMLElement | null)?.focus();

  return {
    close,
    refresh: () => view.refresh(),
    setColorBy: (c) => view.setColorBy(c),
    setVisibleFloors: (f) => view.setVisibleFloors(f),
    selectUnit: (k) => view.selectUnit(k),
    setTheme: (th) => {
      const next = th === 'dark' ? 'dark' : 'light';
      if (header.getTheme() !== next) header.setTheme(next);
      else {
        modal.setAttribute('data-theme', next);
        view.setTheme(next);
      }
    },
    setData: (d) => view.setData(d),
    getModel: () => view.getModel(),
  };
}
