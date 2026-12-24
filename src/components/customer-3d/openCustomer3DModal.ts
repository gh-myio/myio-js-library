/**
 * RFC-0245 — premium modal shell around createCustomer3DView.
 * The modal is only the frame; every feature lives in the view, so a host that
 * mounts the view inline (GCDR web) gets exactly the same behaviour.
 */
import { resolveOverlayZIndex } from '../premium-modals/dialog/stacking';
import { createCustomer3DView } from './Customer3DView';
import { CUSTOMER3D_I18N } from './i18n';
import type { Customer3DModalController, Customer3DModalOptions } from './types';

const BASE_Z_INDEX = 10600;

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

  const head = document.createElement('div');
  head.className = 'myio-customer3d-modal__head';
  const title = document.createElement('div');
  title.className = 'myio-customer3d-modal__title';
  title.textContent = options.title ?? t.title;
  title.id = `myio-customer3d-title-${Date.now().toString(36)}`;
  modal.setAttribute('aria-labelledby', title.id);
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'myio-customer3d-modal__close';
  closeBtn.setAttribute('aria-label', t.close);
  closeBtn.textContent = '×';
  head.append(title, closeBtn);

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
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('pointerdown', (ev) => {
    if (ev.target === overlay) close();
  });
  closeBtn.focus();

  return {
    close,
    refresh: () => view.refresh(),
    setColorBy: (c) => view.setColorBy(c),
    setVisibleFloors: (f) => view.setVisibleFloors(f),
    selectUnit: (k) => view.selectUnit(k),
    setTheme: (th) => {
      modal.setAttribute('data-theme', th === 'dark' ? 'dark' : 'light');
      view.setTheme(th);
    },
    setData: (d) => view.setData(d),
    getModel: () => view.getModel(),
  };
}
