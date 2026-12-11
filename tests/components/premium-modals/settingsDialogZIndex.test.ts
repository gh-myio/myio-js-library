// ED-1413 (teste no TB) — os diálogos da Settings abriam "ao fundo": montados dentro do overlay
// da modal (z-index 9999999) ficaram sob uma camada escura. Agora vão para o <body> com um
// z-index próprio acima do overlay (SETTINGS_DIALOG_Z_INDEX). Aqui: o `zIndex` do RFC-0205 e o
// repasse dele pelos caminhos da Settings (identificador e aba Perfil Disp.).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// central-settings estende SettingsModalView: importar antes evita o ciclo de import no jsdom
import '../../../src/components/premium-modals/central-settings';
import { openConfirmDialog, openMessageDialog } from '../../../src/components/premium-modals/dialog';
import { confirmIdentifierChange } from '../../../src/components/premium-modals/settings/spaceSiblings';
import { DeviceProfileTab } from '../../../src/components/premium-modals/settings/device-profile/DeviceProfileTab';
import { SETTINGS_DIALOG_Z_INDEX } from '../../../src/components/premium-modals/settings/SettingsModalView';

const SETTINGS_OVERLAY_Z = 9999999;
const TOAST_Z = 2147483647;
const tick = () => new Promise((r) => setTimeout(r, 0));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const overlayZ = () => Number(document.querySelector<HTMLElement>('.myio-dialog-overlay')!.style.zIndex);
const closeDialog = () => document.querySelector<HTMLButtonElement>('.myio-dialog__btn')!.click();

beforeEach(() => {
  document.body.innerHTML = '';
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  delete (window as any).MyIOUtils;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('openConfirmDialog / openMessageDialog — zIndex (RFC-0205)', () => {
  it('sem zIndex → a base de sempre (10500 + n)', async () => {
    const done = openConfirmDialog({ title: 't', message: 'm', buttons: [{ label: 'OK', value: 'ok' }] });
    expect(overlayZ()).toBeGreaterThan(10500);
    expect(overlayZ()).toBeLessThan(SETTINGS_OVERLAY_Z);
    closeDialog();
    await done;
  });

  it('zIndex informado vira a base do overlay', async () => {
    const done = openConfirmDialog({
      title: 't',
      message: 'm',
      buttons: [{ label: 'OK', value: 'ok' }],
      zIndex: SETTINGS_DIALOG_Z_INDEX,
    });
    expect(overlayZ()).toBeGreaterThan(SETTINGS_DIALOG_Z_INDEX);
    closeDialog();
    await done;
  });

  it('openMessageDialog repassa o zIndex', async () => {
    const done = openMessageDialog({ message: 'm', zIndex: SETTINGS_DIALOG_Z_INDEX });
    expect(overlayZ()).toBeGreaterThan(SETTINGS_DIALOG_Z_INDEX);
    closeDialog();
    await done;
  });

  it('a base da Settings fica acima do overlay e abaixo do toast', () => {
    expect(SETTINGS_DIALOG_Z_INDEX).toBeGreaterThan(SETTINGS_OVERLAY_Z);
    expect(SETTINGS_DIALOG_Z_INDEX).toBeLessThan(TOAST_Z);
  });
});

describe('Settings — repasse do zIndex', () => {
  it('confirmIdentifierChange passa container e zIndex ao diálogo', async () => {
    const openDialog = vi.fn(async () => 'one');
    await confirmIdentifierChange({
      from: 'LOJA-101',
      to: 'LOJA-102',
      siblings: [{ tbId: 'tb-2', label: 'Loja 101', name: 'HID-0017' }],
      container: document.body,
      zIndex: SETTINGS_DIALOG_Z_INDEX,
      openDialog,
    });
    expect(openDialog.mock.calls[0][0]).toMatchObject({ container: document.body, zIndex: SETTINGS_DIALOG_Z_INDEX });
  });

  it('DeviceProfileTab usa dialogContainer + dialogZIndex na confirmação (troca de owner)', async () => {
    (window as any).MyIOUtils = { customerTB_ID: 'cust-1' };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const u = String(url);
        if (init?.method === 'POST') return json({});
        if (u.includes('/api/customers?')) {
          return json({
            data: [
              { id: { id: 'cust-1' }, title: 'Shopping A' },
              { id: { id: 'cust-2' }, title: 'Shopping B' },
            ],
          });
        }
        if (u.includes('/api/customer/')) return json({ title: 'Shopping' });
        if (u.includes('/values/attributes/SERVER_SCOPE')) return json([]);
        return json({ id: { id: 'dev-1', entityType: 'DEVICE' }, name: 'D', label: 'LOJA 1', customerId: { id: 'cust-1' } });
      })
    );
    const container = document.createElement('div');
    document.body.appendChild(container);
    const openDialog = vi.fn(async () => 'cancel');
    const tab = new DeviceProfileTab({
      container,
      deviceId: 'dev-1',
      jwtToken: 'jwt',
      tbBaseUrl: 'https://tb.test',
      domain: 'energy',
      dialogContainer: document.body,
      dialogZIndex: SETTINGS_DIALOG_Z_INDEX,
      openDialog,
    });
    await tab.init();

    (container.querySelector('[data-field="owner"] [data-action="edit"]') as HTMLButtonElement).click();
    await tick();
    await tick();
    const select = container.querySelector('[data-field="owner"] [data-edit]') as HTMLSelectElement;
    select.value = 'cust-2';
    (container.querySelector('[data-field="owner"] [data-action="save"]') as HTMLButtonElement).click();
    for (let i = 0; i < 5; i++) await tick();

    expect(openDialog).toHaveBeenCalledTimes(1);
    expect(openDialog.mock.calls[0][0]).toMatchObject({ container: document.body, zIndex: SETTINGS_DIALOG_Z_INDEX });
  });
});
