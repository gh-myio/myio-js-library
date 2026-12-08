// ED-1413 (review PR #178) — o toast precisa ficar acima de qualquer modal: o overlay da
// Settings usa z-index 9999999, e um aviso de falha atrás dela não seria visto.
import { afterEach, describe, expect, it } from 'vitest';
import { MyIOToast } from '../../src/components/MyIOToast';

const SETTINGS_OVERLAY_Z = 9999999;
const container = () => document.getElementById('myio-global-toast-container') as HTMLElement | null;

afterEach(() => {
  MyIOToast.hide();
  document.body.innerHTML = '';
});

describe('MyIOToast — z-index acima das modais', () => {
  it('o container fica acima do overlay da Settings (inline e no CSS)', () => {
    MyIOToast.warning('Etiqueta salva, mas o registro no histórico falhou', 1000);

    expect(Number(container()!.style.zIndex)).toBeGreaterThan(SETTINGS_OVERLAY_Z);
    const css = document.getElementById('myio-global-toast-styles')!.textContent!;
    const cssZ = Number(/#myio-global-toast-container\s*{[^}]*z-index:\s*(\d+)/.exec(css)![1]);
    expect(cssZ).toBeGreaterThan(SETTINGS_OVERLAY_Z);
  });

  it('vence a regra legada com o mesmo id (template-card v5/v6 usa z-index 99999)', () => {
    const legacy = document.createElement('style');
    legacy.textContent = '#myio-global-toast-container { z-index: 99999; }';
    document.head.appendChild(legacy);

    MyIOToast.warning('aviso', 1000);

    expect(Number(container()!.style.zIndex)).toBeGreaterThan(SETTINGS_OVERLAY_Z);
    legacy.remove();
  });

  it('reaproveita um container pré-existente e também sobe o z-index dele', () => {
    const existing = document.createElement('div');
    existing.id = 'myio-global-toast-container';
    existing.style.zIndex = '99999';
    document.body.appendChild(existing);

    MyIOToast.warning('aviso', 1000);

    expect(container()).toBe(existing);
    expect(Number(existing.style.zIndex)).toBeGreaterThan(SETTINGS_OVERLAY_Z);
  });
});
