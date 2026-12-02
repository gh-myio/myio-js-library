// RFC-0243 fatia B (ED-1462) — lado da lib: confirmação do owner (AC-5) só quando o device sai
// deste dashboard, `myio:settings-modal-closed` no fechamento do modal (O-7) e o documento de
// anotações sem `system` (AC-6). A confirmação da troca de domínio (AC-13) está em
// settingsLiveUpdateEmitters.test.ts, junto dos outros casos do Perfil Disp.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// central-settings estende SettingsModalView: importar antes evita o ciclo de import no jsdom
import '../../../src/components/premium-modals/central-settings';
import { DeviceProfileTab } from '../../../src/components/premium-modals/settings/device-profile/DeviceProfileTab';
import { AnnotationsTab } from '../../../src/components/premium-modals/settings/annotations/AnnotationsTab';
import {
  DEVICE_SETTINGS_CHANGED_EVENT,
  SETTINGS_MODAL_CLOSED_EVENT,
  emitSettingsModalClosed,
} from '../../../src/components/premium-modals/settings/deviceSettingsEvents';

const tick = () => new Promise((r) => setTimeout(r, 0));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let events: any[] = [];
const onEvt = (e: Event) => events.push((e as CustomEvent).detail);

beforeEach(() => {
  events = [];
  document.body.innerHTML = '';
  window.addEventListener(DEVICE_SETTINGS_CHANGED_EVENT, onEvt);
  (window as any).MyIOUtils = { customerTB_ID: 'cust-1' };
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  window.removeEventListener(DEVICE_SETTINGS_CHANGED_EVENT, onEvt);
  delete (window as any).MyIOUtils;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('DeviceProfileTab — owner (fatia B, AC-5)', () => {
  const openOwner = async (opts: { ownerStatus?: number; openDialog: (p: any) => Promise<string | null> }) => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (init?.method === 'POST') {
        if (u.includes('/api/owner/')) {
          return opts.ownerStatus ? new Response('x', { status: opts.ownerStatus }) : json({});
        }
        return json({});
      }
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
    });
    vi.stubGlobal('fetch', fetchMock);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const tab = new DeviceProfileTab({
      container,
      deviceId: 'dev-1',
      jwtToken: 'jwt',
      tbBaseUrl: 'https://tb.test',
      domain: 'energy',
      openDialog: opts.openDialog,
    });
    await tab.init();
    const choose = async (customerId: string) => {
      (container.querySelector('[data-field="owner"] [data-action="edit"]') as HTMLButtonElement).click();
      await tick();
      await tick();
      const select = container.querySelector('[data-field="owner"] [data-edit]') as HTMLSelectElement;
      select.value = customerId;
      (container.querySelector('[data-field="owner"] [data-action="save"]') as HTMLButtonElement).click();
      for (let i = 0; i < 5; i++) await tick();
    };
    const ownerPosts = () =>
      fetchMock.mock.calls.filter(
        ([u, i]) => (i as RequestInit)?.method === 'POST' && String(u).includes('/api/owner/')
      );
    return { container, choose, ownerPosts };
  };

  it('owner de outro customer → confirma "sairá deste dashboard", grava e emite ownerCustomerId', async () => {
    const openDialog = vi.fn(async () => 'confirm');
    const { container, choose, ownerPosts } = await openOwner({ openDialog });
    await choose('cust-2');
    expect(openDialog).toHaveBeenCalledTimes(1);
    expect(openDialog.mock.calls[0][0].message).toMatch(/sairá deste dashboard/);
    expect(ownerPosts()).toHaveLength(1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      dashboardCustomerId: 'cust-1',
      entities: [{ deviceId: 'dev-1', changes: { ownerCustomerId: { from: 'cust-1', to: 'cust-2' } } }],
    });
    expect(container.querySelector('[data-notice-for="owner"]')!.textContent).toMatch(/removido deste dashboard/);
  });

  it('Cancelar → nada gravado, nenhum evento, editor aberto e editável', async () => {
    const openDialog = vi.fn(async () => 'cancel');
    const { container, choose, ownerPosts } = await openOwner({ openDialog });
    await choose('cust-2');
    expect(openDialog).toHaveBeenCalledTimes(1);
    expect(ownerPosts()).toHaveLength(0);
    expect(events).toHaveLength(0);
    const save = container.querySelector('[data-field="owner"] [data-action="save"]') as HTMLButtonElement;
    expect(save).not.toBeNull();
    expect(save.disabled).toBe(false);
    expect((container.querySelector('[data-field="owner"] [data-edit]') as HTMLSelectElement).value).toBe('cust-2');
  });

  it('gravação falhou → erro inline, editor aberto, sem evento', async () => {
    const openDialog = vi.fn(async () => 'confirm');
    const { container, choose } = await openOwner({ openDialog, ownerStatus: 500 });
    await choose('cust-2');
    expect(events).toHaveLength(0);
    expect(container.querySelector('[data-notice-for="owner"]')!.className).toContain('dpt-row-notice--error');
    const save = container.querySelector('[data-field="owner"] [data-action="save"]') as HTMLButtonElement;
    expect(save.disabled).toBe(false);
  });

  it('o device continua no escopo do painel (owner = customer do dashboard) → sem diálogo', async () => {
    const openDialog = vi.fn(async () => 'confirm');
    (window as any).MyIOUtils = { customerTB_ID: 'cust-2' };
    const { choose, ownerPosts } = await openOwner({ openDialog });
    await choose('cust-2');
    expect(openDialog).not.toHaveBeenCalled();
    expect(ownerPosts()).toHaveLength(1);
  });
});

describe('myio:settings-modal-closed (O-7)', () => {
  it('emitSettingsModalClosed despacha { deviceId }; sem id não despacha', () => {
    const seen: any[] = [];
    const h = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener(SETTINGS_MODAL_CLOSED_EVENT, h);
    expect(emitSettingsModalClosed('dev-9')).toBe(true);
    expect(emitSettingsModalClosed('')).toBe(false);
    window.removeEventListener(SETTINGS_MODAL_CLOSED_EVENT, h);
    expect(seen).toEqual([{ deviceId: 'dev-9' }]);
  });
});

describe('AnnotationsTab — documento confirmado sem `system` (AC-6)', () => {
  it('uma anotação `system` fora de gcdrReadOnlyIds também não vai para o TB nem para o evento', async () => {
    const fetchMock = vi.fn(async () => json({}));
    vi.stubGlobal('fetch', fetchMock);
    const tab = new AnnotationsTab({
      container: document.createElement('div'),
      deviceId: 'dev-1',
      jwtToken: 'jwt',
      tbBaseUrl: 'https://tb.test',
      currentUser: { id: 'u1', email: 'a@b.c', name: 'A' } as any,
      permissions: {} as any,
      domain: 'energy',
    });
    (tab as any).annotations = [
      { id: 'tb-1', text: 'nota', type: 'observation', status: 'created' },
      { id: 'sys-x', text: 'Identificador alterado', type: 'system', status: 'created' },
    ];
    await expect((tab as any).saveAnnotations()).resolves.toBe(true);
    const persisted = JSON.parse(String((fetchMock.mock.calls[0] as any[])[1].body)).log_annotations.annotations;
    expect(persisted.map((a: any) => a.id)).toEqual(['tb-1']);
    expect(events[0].entities[0].changes.log_annotations.to.annotations.map((a: any) => a.id)).toEqual(['tb-1']);
  });
});
