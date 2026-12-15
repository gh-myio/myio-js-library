// ED-1413 — SettingsModalView: trocar a etiqueta pede confirmação (de → para) antes de salvar.
// Cancelar/Esc não salva nada e mantém a modal aberta com o valor editado.
import { afterEach, describe, expect, it, vi } from 'vitest';
// central-settings estende SettingsModalView: importar antes evita o ciclo de import no jsdom
import '../../../src/components/premium-modals/central-settings';
import {
  SETTINGS_DIALOG_Z_INDEX,
  SettingsModalView,
} from '../../../src/components/premium-modals/settings/SettingsModalView';

const flush = () => new Promise((r) => setTimeout(r, 0));

const make = (extra: Record<string, unknown> = {}) => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })));
  document.body.innerHTML = '';
  const onSave = vi.fn(async () => undefined);
  const view = new SettingsModalView({
    deviceId: 'dev-1',
    customerId: 'customer-1',
    jwtToken: 'jwt',
    tbBaseUrl: 'https://thingsboard.test',
    domain: 'energy',
    themeMode: 'light',
    deviceLabel: 'outback',
    userEmail: 'operador@example.com',
    onSave,
    onClose: () => undefined,
    ...extra,
  } as any);
  view.render({ label: 'outback', floor: 'L3' });
  const label = document.querySelector<HTMLInputElement>('#label')!;
  const saveBtn = document.querySelector<HTMLButtonElement>('.btn-save')!;
  const overlay = document.querySelector<HTMLElement>('.myio-device-settings-overlay')!;
  const typeLabel = (value: string) => {
    label.value = value;
    label.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return { view, label, saveBtn, overlay, onSave, typeLabel };
};

const dialog = () => document.querySelector<HTMLElement>('.myio-dialog-overlay');
const dialogButton = (variant: 'primary' | 'secondary') =>
  dialog()!.querySelector<HTMLButtonElement>(`.myio-dialog__btn--${variant}`)!;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('SettingsModalView — confirmação da troca de etiqueta (ED-1413)', () => {
  it('etiqueta alterada → abre a confirmação de→para acima da modal, sem salvar ainda', async () => {
    const { saveBtn, overlay, onSave, typeLabel } = make();
    typeLabel('nova loja');
    saveBtn.click();
    await flush();

    const d = dialog();
    expect(d).not.toBeNull();
    // No <body>, acima do overlay da Settings (9999999): montado dentro dele, no TB o diálogo
    // ficou sob uma camada escura ("abre ao fundo").
    expect(d!.parentElement).toBe(document.body);
    expect(overlay.contains(d)).toBe(false);
    expect(Number(d!.style.zIndex)).toBeGreaterThanOrEqual(SETTINGS_DIALOG_Z_INDEX);
    expect(Number(d!.style.zIndex)).toBeGreaterThan(Number(getComputedStyle(overlay).zIndex) || 9999999);
    const message = d!.querySelector('.myio-dialog__message')!.textContent!;
    // "de" = etiqueta como está no ThingsBoard (não normalizada); "para" = o que será gravado
    expect(message).toContain('Trocar a etiqueta de "outback" para "NOVA LOJA"?');
    expect(message).toContain('Essa alteração fica registrada no histórico do dispositivo.');
    expect(dialogButton('secondary').textContent).toBe('Cancelar');
    expect(dialogButton('primary').textContent).toBe('Confirmar');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('Cancelar → nada é salvo e a modal continua aberta com o valor editado', async () => {
    const { label, saveBtn, onSave, typeLabel } = make();
    typeLabel('nova loja');
    saveBtn.click();
    await flush();
    dialogButton('secondary').click();
    await flush();

    expect(onSave).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
    expect(document.querySelector('.myio-device-settings-modal')).not.toBeNull();
    expect(label.value).toBe('NOVA LOJA');
  });

  it('Esc no diálogo equivale a Cancelar e não fecha a modal de Settings', async () => {
    const onClose = vi.fn();
    const { saveBtn, onSave, typeLabel } = make({ onClose });
    typeLabel('nova loja');
    saveBtn.click();
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flush();

    expect(dialog()).toBeNull();
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Confirmar → onSave com o formData e o labelChange (de→para) + autor', async () => {
    const { saveBtn, onSave, typeLabel } = make();
    typeLabel('nova loja');
    saveBtn.click();
    await flush();
    dialogButton('primary').click();
    await flush();

    expect(onSave).toHaveBeenCalledTimes(1);
    const [formData, meta] = onSave.mock.calls[0] as unknown as [Record<string, unknown>, Record<string, unknown>];
    expect(formData.label).toBe('NOVA LOJA');
    expect(formData.floor).toBe('L3');
    expect(meta).toEqual({
      labelChange: { from: 'outback', to: 'NOVA LOJA' },
      changedBy: { id: '', email: 'operador@example.com', name: '' },
    });
  });

  it('"de" vem exatamente como no TB (Loja 101), inclusive no diálogo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })));
    const onSave = vi.fn(async () => undefined);
    const view = new SettingsModalView({
      deviceId: 'dev-1',
      jwtToken: 'jwt',
      tbBaseUrl: 'https://thingsboard.test',
      domain: 'energy',
      themeMode: 'light',
      deviceLabel: 'Loja 101',
      userEmail: 'operador@example.com',
      onSave,
      onClose: () => undefined,
    } as any);
    view.render({ label: '  Loja 101 ' });
    const label = document.querySelector<HTMLInputElement>('#label')!;
    label.value = 'loja 102';
    label.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector<HTMLButtonElement>('.btn-save')!.click();
    await flush();

    expect(dialog()!.querySelector('.myio-dialog__message')!.textContent).toContain(
      'Trocar a etiqueta de "Loja 101" para "LOJA 102"?'
    );
    dialogButton('primary').click();
    await flush();
    const [, meta] = onSave.mock.calls[0] as unknown as [unknown, { labelChange: unknown }];
    expect(meta.labelChange).toEqual({ from: 'Loja 101', to: 'LOJA 102' });
  });

  it('etiqueta apagada → sem confirmação e sem labelChange (o TB também mantém a antiga)', async () => {
    const { saveBtn, onSave, typeLabel } = make();
    typeLabel('');
    saveBtn.click();
    await flush();

    expect(dialog()).toBeNull();
    expect(onSave).toHaveBeenCalledTimes(1);
    const [formData, meta] = onSave.mock.calls[0] as unknown as [Record<string, unknown>, unknown];
    expect(formData.label).toBeUndefined();
    expect(meta).toBeUndefined();
  });

  it('depois do TB salvar, a próxima troca usa a etiqueta gravada como "de"', async () => {
    const { view, saveBtn, onSave, typeLabel } = make();
    view.setLoadedLabel('NOVA LOJA');
    typeLabel('outra loja');
    saveBtn.click();
    await flush();
    dialogButton('primary').click();
    await flush();

    const [, meta] = onSave.mock.calls[0] as unknown as [unknown, { labelChange: unknown }];
    expect(meta.labelChange).toEqual({ from: 'NOVA LOJA', to: 'OUTRA LOJA' });
  });

  it('o submit do formulário passa pela mesma confirmação', async () => {
    const { onSave, typeLabel } = make();
    typeLabel('nova loja');
    document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();

    expect(dialog()).not.toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('salvar sem mudar a etiqueta → sem confirmação e sem labelChange', async () => {
    const { saveBtn, onSave } = make();
    saveBtn.click();
    await flush();

    expect(dialog()).toBeNull();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]).toHaveLength(1);
  });

  it('só muda a caixa (outback → OUTBACK) não conta como troca', async () => {
    const { saveBtn, onSave, label } = make();
    label.value = 'outback'; // sem evento input: getFormData normaliza para OUTBACK
    saveBtn.click();
    await flush();

    expect(dialog()).toBeNull();
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('clique duplo no Salvar abre um único diálogo', async () => {
    const { saveBtn, typeLabel } = make();
    typeLabel('nova loja');
    saveBtn.click();
    saveBtn.click();
    await flush();

    expect(document.querySelectorAll('.myio-dialog-overlay')).toHaveLength(1);
  });

  it('depois do TB salvar (setLoadedLabel), um novo Salvar com a mesma etiqueta não pede confirmação', async () => {
    const { view, saveBtn, onSave, typeLabel } = make();
    typeLabel('nova loja');
    view.setLoadedLabel('NOVA LOJA');
    saveBtn.click();
    await flush();

    expect(dialog()).toBeNull();
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('central (isGateway) não pede confirmação', async () => {
    const { saveBtn, onSave, typeLabel } = make({ isGateway: true, deviceLabel: 'Central Campinas' });
    typeLabel('Central Campinas 2');
    saveBtn.click();
    await flush();

    expect(dialog()).toBeNull();
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
