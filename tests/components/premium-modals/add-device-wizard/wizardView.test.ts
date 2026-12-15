// RFC-0244 — view do wizard (jsdom) contra o provisioner SIMULADO.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  countMutations,
  createMemoryStorageBackend,
  createSimulatedAddDeviceProvisioner,
  createSimWorld,
  createWizardStorage,
  DEVICES_PROVISIONED_EVENT,
  openAddDeviceWizard,
} from '../../../../src/components/premium-modals/add-device-wizard';
import type {
  AddDeviceWizardInstance,
  SimFailure,
  SimWorld,
  SimWorldSeed,
  WizardStorageBackend,
} from '../../../../src/components/premium-modals/add-device-wizard';
import { LEGACY_STANDARD_NOTICE, openManualDeviceModal } from '../../../../src/components/premium-modals/manual-device';
import { CENTRAL_ENTRADA_ID, CENTRAL_ID, outbackSeed, quotaBackend, USER_ID } from './fixtures';

let seq = 0;
const ids = () => `view-id-${++seq}`;

interface Opened {
  w: AddDeviceWizardInstance;
  root: HTMLElement;
  world: SimWorld;
  backend: WizardStorageBackend;
  reload: ReturnType<typeof vi.fn>;
}

async function open(
  opts: { seed?: SimWorldSeed; world?: SimWorld; backend?: WizardStorageBackend; failures?: SimFailure[] } = {}
): Promise<Opened> {
  const world = opts.world ?? createSimWorld(opts.seed ?? outbackSeed());
  const backend = opts.backend ?? createMemoryStorageBackend();
  const reload = vi.fn();
  const provisioner = createSimulatedAddDeviceProvisioner({ world, failures: opts.failures, sleep: async () => undefined, newId: ids });
  const w = openAddDeviceWizard({ provisioner, userId: USER_ID, userEmail: 'operador@exemplo.invalid', storage: backend, onReload: reload, newId: ids });
  await w.whenIdle();
  return { w, root: w.getRoot(), world, backend, reload };
}

const btn = (root: HTMLElement, value: string) => root.querySelector<HTMLButtonElement>(`.myio-stdmodal__btn[data-value="${value}"]`)!;
const visible = (el: HTMLElement) => el.style.display !== 'none';
async function press(o: Opened, value: 'next' | 'back' | 'aux' | 'cancel') {
  btn(o.root, value).click();
  await o.w.whenIdle();
}
function type(root: HTMLElement, selector: string, text: string): HTMLInputElement {
  const el = root.querySelector<HTMLInputElement>(selector)!;
  expect(el, selector).toBeTruthy();
  el.focus();
  el.value = text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return el;
}
function pick(root: HTMLElement, selector: string, value: string) {
  const el = root.querySelector<HTMLSelectElement>(selector)!;
  el.value = value;
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
function check(root: HTMLElement, selector: string, on = true) {
  const el = root.querySelector<HTMLInputElement>(selector)!;
  el.checked = on;
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
const click = (root: HTMLElement, selector: string) => root.querySelector<HTMLElement>(selector)!.click();
const text = (root: HTMLElement) => (root.textContent || '').replace(/\s+/g, ' ');
const dot = (root: HTMLElement, key: string) => root.querySelector<HTMLElement>(`[data-dot="${key}"]`)!;

/** Lote de N no asset existente SMG_L501 até a Revisão. */
async function fillSiblings(o: Opened, n: number) {
  if (n > 1) {
    check(o.root, 'input[data-act="mode"][value="batch"]');
    type(o.root, 'input[data-act="quantity"]', String(n));
    check(o.root, 'input[data-act="same-asset"]');
  }
  await press(o, 'next');
  click(o.root, '[data-act="select-asset"][data-id="' + o.w.getState().context!.assets.find((a) => a.name === 'SMG_L501')!.tbId + '"]');
  await press(o, 'next');
  for (let i = 0; i < n; i++) {
    type(o.root, 'input[data-field="label"]', `loja outback ${i + 2}`);
    await press(o, 'next');
  }
  expect(o.w.getState().phase).toBe('review');
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('wizard — etapas e pontos de progresso', () => {
  it('5 pontos (Modo, Central, Asset, Dados, Revisão) com active/done; "Dispositivo i de N" no lote', async () => {
    const o = await open();
    const labels = Array.from(o.root.querySelectorAll('[data-dot]')).map((d) => d.textContent?.replace(/[\d✓\s]/g, ''));
    expect(labels).toEqual(['Modo', 'Central', 'Asset', 'Dados', 'Revisão']);
    expect(dot(o.root, 'mode').dataset.state).toBe('active');
    expect(dot(o.root, 'review').dataset.state).toBe('pending');

    check(o.root, 'input[data-act="mode"][value="batch"]');
    type(o.root, 'input[data-act="quantity"]', '3');
    await press(o, 'next');
    // central única ⇒ etapa pulada: ponto "done" com o nome no tooltip
    expect(o.w.getState().phase).toBe('asset');
    expect(dot(o.root, 'mode').dataset.state).toBe('done');
    expect(dot(o.root, 'central').dataset.state).toBe('done');
    expect(dot(o.root, 'central').title).toBe('Central definida automaticamente: Central SMG-LOJAS');
    expect(dot(o.root, 'asset').dataset.state).toBe('active');
    expect(o.root.querySelector('.myio-adw__sub')?.textContent).toBe('Dispositivo 1 de 3');
  });

  it('quantidade fora de 2–20 mostra erro inline e não avança', async () => {
    const o = await open();
    check(o.root, 'input[data-act="mode"][value="batch"]');
    type(o.root, 'input[data-act="quantity"]', '21');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('mode');
    expect(o.root.querySelector('[data-err="quantity"]')?.textContent).toMatch(/2 a 20/);
  });

  it('entrada + central sem papel ⇒ escolha explícita, com chip "sem papel"', async () => {
    const seed = outbackSeed();
    seed.centrals = [
      { id: CENTRAL_ENTRADA_ID, name: 'Central Entrada', role: 'entrada', slaves: [] },
      { id: CENTRAL_ID, name: 'Central Sem Papel', role: null, slaves: seed.centrals[0].slaves },
    ];
    const o = await open({ seed });
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('central');
    expect(text(o.root)).toContain('sem papel');
    expect(o.root.querySelectorAll('input[data-act="central"]:checked')).toHaveLength(0);
    await press(o, 'next');
    expect(o.root.querySelector('[data-err="central"]')?.textContent).toBe('Escolha a central.');
    check(o.root, `input[data-act="central"][value="${CENTRAL_ID}"]`);
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('asset');
  });

  it('sem centrais no GCDR ⇒ bloqueio', async () => {
    const seed = outbackSeed();
    seed.centrals = [];
    seed.assets = [];
    const o = await open({ seed });
    expect(text(o.root)).toContain('Nenhuma central do customer no GCDR.');
    expect(visible(btn(o.root, 'next'))).toBe(false);
  });
});

describe('wizard — asset, identificador e dados', () => {
  it('lista de assets sem os técnicos; candidatos com a origem; 1 candidato ⇒ travado; tipo travado', async () => {
    const o = await open();
    await press(o, 'next');
    const names = Array.from(o.root.querySelectorAll('[data-act="select-asset"] strong')).map((e) => e.textContent);
    expect(names.sort()).toEqual(['SMG_L400', 'SMG_L501']);
    expect(text(o.root)).toContain('L501 — de 1 medidor existente');
    type(o.root, 'input[data-act="asset-filter"]', '501');
    expect(o.root.querySelectorAll('[data-act="select-asset"]')).toHaveLength(1);
    click(o.root, '[data-act="select-asset"]');
    await press(o, 'next');

    expect(o.w.getState().phase).toBe('data');
    const locked = o.root.querySelector<HTMLInputElement>('[data-identifier-locked]')!;
    expect(locked.disabled).toBe(true);
    expect(locked.value).toBe('L501');
    expect(o.root.querySelector('[data-type-chip]')?.textContent).toContain('3F_MEDIDOR');
    // o tipo não é perguntado: nenhum campo de profile
    expect(o.root.querySelector('[name="deviceProfile"], [data-field="deviceProfile"]')).toBeNull();
    expect(o.root.querySelector('[data-derived="name"]')?.textContent).toContain('3F SMG_L501_2');
    expect(o.root.querySelector('[data-derived="name"]')?.textContent).toContain('preliminar');
    // o endereço Modbus NÃO é digitado: nenhum campo; só o valor calculado do slaveId, como preliminar
    expect(o.root.querySelector('[data-field="addrLow"], [data-field="addrHigh"]')).toBeNull();
    const address = o.root.querySelector('[data-derived="address"]')!;
    expect(address.textContent).toContain('70 / 249');
    expect(address.textContent).toContain('preliminar');
    expect(address.textContent).toMatch(/Configure o medidor com o endereço do plano definitivo/);
    expect('addrLow' in o.w.getState().items[0]).toBe(false);
  });

  it('etiqueta e identificador obrigatórios; erros inline; etiqueta em maiúsculas', async () => {
    const o = await open();
    await press(o, 'next');
    click(o.root, '[data-act="tab"][data-tab="new"]');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('asset');
    expect(o.root.querySelector('[data-err="identifier"]')?.textContent).toMatch(/Informe o identificador/);
    const id = type(o.root, 'input[data-field="identifier"]', 'l777');
    expect(id.value).toBe('L777');
    expect(id.maxLength).toBe(20);
    expect(o.root.querySelector('[data-asset-chip]')?.textContent).toContain('SMG_L777');
    expect(text(o.root)).toContain('Medidor de energia');
    await press(o, 'next');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('data');
    expect(o.root.querySelector('[data-err="label"]')?.textContent).toBe('Informe a etiqueta.');
    const label = type(o.root, 'input[data-field="label"]', 'Loja Nova');
    expect(label.value).toBe('LOJA NOVA');
    expect(o.root.querySelector('[data-derived="name"]')?.textContent).toContain('3F SMG_L777');
  });

  it('"L0": digitar L01 caractere a caractere mantém o foco e guarda os 3 caracteres', async () => {
    const o = await open();
    await press(o, 'next');
    // filtro de assets
    const filter = o.root.querySelector<HTMLInputElement>('input[data-act="asset-filter"]')!;
    filter.focus();
    for (const partial of ['L', 'L0', 'L01']) {
      filter.value = partial;
      filter.dispatchEvent(new Event('input', { bubbles: true }));
      expect(document.activeElement).toBe(filter);
      expect(filter.isConnected).toBe(true);
    }
    expect(filter.value).toBe('L01');
    filter.value = '';
    filter.dispatchEvent(new Event('input', { bubbles: true }));

    // identificador do asset novo
    click(o.root, '[data-act="tab"][data-tab="new"]');
    const ident = o.root.querySelector<HTMLInputElement>('input[data-field="identifier"]')!;
    ident.focus();
    for (const partial of ['l', 'l0', 'l01']) {
      ident.value = partial;
      ident.dispatchEvent(new Event('input', { bubbles: true }));
      expect(document.activeElement).toBe(ident);
      expect(ident.isConnected).toBe(true);
    }
    expect(ident.value).toBe('L01');
    expect(o.w.getState().items[0].identifier).toBe('L01');
    expect(o.root.querySelector('[data-asset-chip]')?.textContent).toContain('SMG_L01');

    // etiqueta e ABL na etapa Dados
    await press(o, 'next');
    for (const [selector, final] of [['input[data-field="label"]', 'L01'], ['input[data-field="abl"]', 'L01']] as const) {
      const el = o.root.querySelector<HTMLInputElement>(selector)!;
      el.focus();
      for (let i = 1; i <= final.length; i++) {
        el.value = final.slice(0, i);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        expect(document.activeElement, selector).toBe(el);
        expect(el.isConnected, selector).toBe(true);
      }
      expect(el.value).toBe(final);
    }
    // colar de uma vez também
    const label = type(o.root, 'input[data-field="label"]', 'L01');
    expect(document.activeElement).toBe(label);
    expect(o.w.getState().items[0]).toMatchObject({ label: 'L01', commercial: { abl: 'L01' } });
  });

  it('dados de cadastro opcionais: catálogo do Settings em cascata, chaves abl/contract/segment/activity', async () => {
    const o = await open();
    await press(o, 'next');
    click(o.root, '[data-act="select-asset"]');
    await press(o, 'next');
    type(o.root, 'input[data-field="abl"]', '120,5');
    type(o.root, 'input[data-field="contract"]', 'CT-001');
    const segment = o.root.querySelector<HTMLSelectElement>('select[data-field="segment"]')!;
    const firstSegment = segment.options[1].value;
    pick(o.root, 'select[data-field="segment"]', firstSegment);
    const activity = o.root.querySelector<HTMLSelectElement>('select[data-field="activity"]')!;
    expect(activity.options.length).toBeGreaterThan(1);
    pick(o.root, 'select[data-field="activity"]', activity.options[1].value);
    expect(o.w.getState().items[0].commercial).toEqual({ abl: '120,5', contract: 'CT-001', segment: firstSegment, activity: activity.options[1].value });
    // sem dados de cadastro o item continua válido (são opcionais)
    type(o.root, 'input[data-field="label"]', 'x');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('review');
    expect(text(o.root)).toContain('💼');
  });

  it('cliente sem namePrefix: avisa, pede o prefixo, "Novo asset" só habilita com prefixo válido; Revisão mostra "digitado"', async () => {
    const seed = outbackSeed();
    seed.customer.namePrefix = null;
    seed.assets = [{ name: 'Loja 112 Outback' }];
    const o = await open({ seed });
    await press(o, 'next');
    expect(text(o.root)).toContain('Cliente sem prefixo cadastrado no GCDR (metadata.namePrefix)');
    const newTab = o.root.querySelector<HTMLButtonElement>('[data-act="tab"][data-tab="new"]')!;
    expect(newTab.disabled).toBe(true);
    expect(newTab.title).toMatch(/sem prefixo/);
    const prefix = type(o.root, 'input[data-act="prefix"]', 'a');
    expect(newTab.disabled).toBe(true);
    type(o.root, 'input[data-act="prefix"]', 'abc');
    expect(prefix.value).toBe('ABC');
    expect(document.activeElement).toBe(prefix);
    expect(newTab.disabled).toBe(false);
    newTab.click();
    type(o.root, 'input[data-field="identifier"]', 'L9');
    expect(o.root.querySelector('[data-asset-chip]')?.textContent).toContain('ABC_L9');
    await press(o, 'next');
    type(o.root, 'input[data-field="label"]', 'nova');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('review');
    expect(o.root.querySelector('[data-prefix-origin]')?.textContent).toMatch(/ABC — origem: digitado/);
    // Q-17: o prefixo digitado NÃO é gravado no GCDR
    expect(o.world.customer.namePrefix).toBeNull();
    expect(countMutations(o.world)).toBe(0);
  });

  it('sem namePrefix, asset existente usa o token do asset, com a origem; identificador digitado exige reconfirmação', async () => {
    const seed = outbackSeed();
    seed.customer.namePrefix = null;
    seed.assets = [{ name: 'Loja 112 Outback' }];
    const o = await open({ seed });
    await press(o, 'next');
    click(o.root, '[data-act="select-asset"]');
    await press(o, 'next');
    type(o.root, 'input[data-field="identifier"]', 'l112');
    type(o.root, 'input[data-field="label"]', 'outback');
    expect(o.root.querySelector('[data-derived="name"]')?.textContent).toContain('3F LOJA_112_OUTBACK');
    expect(o.root.querySelector('[data-derived="name"]')?.textContent).toContain('nome do asset (cliente sem prefixo)');
    expect(text(o.root)).toContain('Confirmo que o LUC desta loja é L112');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('data');
    expect(o.root.querySelector('[data-err="identifierConfirmed"]')?.textContent).toMatch(/Confirmo que o LUC desta loja é L112/);
    check(o.root, 'input[data-act="identifier-confirmed"]');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('review');
    expect(text(o.root)).toContain('digitado');
  });

  it('asset novo cujo nome já existe no cliente oferece "Usar o asset existente"', async () => {
    const o = await open();
    await press(o, 'next');
    click(o.root, '[data-act="tab"][data-tab="new"]');
    type(o.root, 'input[data-field="identifier"]', 'L501');
    const offer = o.root.querySelector<HTMLButtonElement>('[data-act="use-existing"]')!;
    expect(offer.textContent).toBe('Usar o asset existente SMG_L501');
    offer.click();
    expect(o.w.getState().items[0].asset).toMatchObject({ mode: 'existing', name: 'SMG_L501' });
    expect(o.w.getState().items[0].identifier).toBe('L501');
  });
});

describe('wizard — revisão, plano definitivo e gravação (simulada)', () => {
  it('fluxo completo: 3 medidores no mesmo asset ⇒ preliminar → plano definitivo → gravação → Concluídos', async () => {
    const o = await open();
    const announced: CustomEvent[] = [];
    const onEvt = (e: Event) => announced.push(e as CustomEvent);
    window.addEventListener(DEVICES_PROVISIONED_EVENT, onEvt);
    try {
      await fillSiblings(o, 3);
      // Revisão: nome e slaveId rotulados "preliminar"; central sempre visível
      const rows = Array.from(o.root.querySelectorAll('tbody tr'));
      expect(rows).toHaveLength(3);
      rows.forEach((r) => {
        expect(r.querySelectorAll('.myio-adw__prelim')).toHaveLength(3);
        expect(r.querySelector('[data-central-name]')?.textContent).toBe('Central SMG-LOJAS');
        expect(r.querySelector('[data-act="edit"]')).toBeTruthy();
        expect(r.querySelector('[data-act="remove"]')).toBeTruthy();
      });
      expect(text(o.root)).toContain('3F SMG_L501_2');
      expect(btn(o.root, 'next').textContent).toBe('Validar');
      expect(btn(o.root, 'aux').textContent).toBe('Salvar rascunho');

      await press(o, 'next');
      expect(o.w.getState().phase).toBe('plan');
      expect(text(o.root)).toContain('Plano definitivo');
      expect(o.root.querySelectorAll('.myio-adw__prelim')).toHaveLength(0);
      expect(Array.from(o.root.querySelectorAll('tbody tr code')).map((c) => c.textContent)).toEqual(['3F SMG_L501_2', '3F SMG_L501_3', '3F SMG_L501_4']);
      expect(btn(o.root, 'next').textContent).toBe('Aceitar plano e cadastrar');
      expect(countMutations(o.world)).toBe(0); // nada gravado até o aceite

      await press(o, 'next');
      expect(o.w.getState().phase).toBe('result');
      expect(text(o.root)).toContain('Concluídos');
      expect(text(o.root)).not.toContain('Precisam de ação');
      expect(o.root.querySelectorAll('[data-done]')).toHaveLength(3);
      expect(o.world.tb.devices.map((d) => d.name).filter((n) => n.startsWith('3F SMG_L501')).sort()).toEqual(['3F SMG_L501', '3F SMG_L501_2', '3F SMG_L501_3', '3F SMG_L501_4']);
      expect(o.world.tb.devices.find((d) => d.name === '3F SMG_L501_2')?.label).toBe('LOJA OUTBACK 2');
      expect(o.world.centrals[CENTRAL_ID].mqtt).toBe('enable');

      expect(announced).toHaveLength(1);
      expect(announced[0].detail).toMatchObject({ customerTB_ID: 'fake-cust-tb-1', attempt: 1, partial: false, pending: [] });
      expect(announced[0].detail.devices.map((d: { name: string }) => d.name)).toEqual(['3F SMG_L501_2', '3F SMG_L501_3', '3F SMG_L501_4']);

      // o rascunho virou operação; "Recarregar dashboard" recarrega
      const storage = createWizardStorage({ backend: o.backend, userId: USER_ID });
      expect(storage.listDrafts()).toEqual([]);
      expect(storage.listOperations()).toHaveLength(1);
      expect(btn(o.root, 'next').textContent).toBe('Recarregar dashboard');
      await press(o, 'next');
      expect(o.reload).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(DEVICES_PROVISIONED_EVENT, onEvt);
    }
  });

  it('"Aceitar plano" com armazenamento cheio ⇒ "nada foi gravado" e zero escritas', async () => {
    const o = await open({ backend: quotaBackend(1) });
    await fillSiblings(o, 2);
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('plan');
    const mark = o.world.log.length;
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('aborted');
    expect(o.root.querySelector('[data-aborted]')?.textContent).toBe('Não foi possível salvar o plano neste navegador — nada foi gravado.');
    expect(o.world.log.length).toBe(mark); // nenhuma requisição depois do aceite
    expect(countMutations(o.world)).toBe(0);
    expect(o.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(o.world.gcdr.devices).toHaveLength(2);
  });

  it('armazenamento cheio no meio da gravação ⇒ tela de exportação (Copiar JSON / Baixar), MQTT retomado', async () => {
    const o = await open({ backend: quotaBackend(9) });
    await fillSiblings(o, 3);
    await press(o, 'next');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('storage-stop');
    expect(text(o.root)).toContain('Armazenamento do navegador indisponível — exporte o registro');
    expect(o.root.querySelector('[data-act="copy-json"]')?.textContent).toBe('Copiar JSON');
    expect(o.root.querySelector('[data-act="download-json"]')?.textContent).toBe('Baixar');
    const exported = JSON.parse(o.root.querySelector('[data-export]')!.textContent || '{}');
    expect(exported.plan).toHaveLength(3);
    expect(JSON.stringify(exported)).not.toMatch(/token|secret|password|authorization/i);
    expect(o.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(o.root.querySelector('[data-mqtt-failed]')).toBeNull();
  });

  it('endereço/slaveId já mostrados no plano definitivo que mudam na nova validação exigem novo aceite, com a mudança destacada', async () => {
    const o = await open();
    await fillSiblings(o, 2);
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('plan');
    expect(o.w.getState().plan!.items.map((i) => [i.slaveId, i.addrLow, i.addrHigh])).toEqual([[323, 70, 249], [324, 71, 249]]);
    expect(o.root.querySelector('[data-plan-changed]')).toBeNull();
    await press(o, 'back'); // "Voltar": plano descartado, nada gravado
    expect(o.w.getState().phase).toBe('review');
    expect(countMutations(o.world)).toBe(0);
    // entre as duas validações, outro processo ocupou na central o par que o slaveId 324 receberia
    o.world.centrals[CENTRAL_ID].slaves.push({ id: 41, name: 'Medidor de outro processo', addr_low: 71, addr_high: 249 });
    await press(o, 'next'); // Validar de novo
    expect(o.w.getState().phase).toBe('plan');
    expect(o.w.getState().plan!.items.map((i) => [i.slaveId, i.addrLow, i.addrHigh])).toEqual([[323, 70, 249], [325, 72, 249]]);
    expect(o.root.querySelector('[data-plan-changed]')).toBeTruthy();
    const changed = Array.from(o.root.querySelectorAll('[data-changed]'));
    expect(changed.map((c) => c.getAttribute('data-changed')).sort()).toEqual(['addrLow', 'slaveId']);
    expect(changed.find((c) => c.getAttribute('data-changed') === 'addrLow')!.textContent).toContain('72');
    expect(changed.find((c) => c.getAttribute('data-changed') === 'addrLow')!.textContent).toContain('antes: 71');
    expect(changed.find((c) => c.getAttribute('data-changed') === 'slaveId')!.textContent).toContain('antes: 324');
    expect(btn(o.root, 'next').textContent).toBe('Aceitar plano e cadastrar');
  });

  it('bloqueio corrigível do dry run volta à Revisão com o item marcado', async () => {
    const o = await open();
    await press(o, 'next');
    click(o.root, '[data-act="tab"][data-tab="new"]');
    type(o.root, 'input[data-field="identifier"]', 'L777');
    await press(o, 'next');
    type(o.root, 'input[data-field="label"]', 'loja nova');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('review');
    // entre a Revisão e o "Validar", o asset SMG_L777 foi criado neste cliente por outro processo
    o.world.tb.assets.push({ id: 'fake-tb-asset-l777', name: 'SMG_L777', customerId: o.world.customer.tbId, additionalInfo: {}, attrs: {}, relatedToCustomer: true });
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('review');
    expect(text(o.root)).toMatch(/já existe neste cliente — use o asset existente/);
    expect(o.root.querySelector('tbody tr')?.getAttribute('data-blocked')).toBe('true');
    expect(countMutations(o.world)).toBe(0);
  });
});

describe('wizard — rascunhos e operações', () => {
  it('central offline no dry run ⇒ "Nada foi gravado. Rascunho salvo…"; reabrir mostra o rascunho com o motivo; Retomar restaura entradas e itemKeys', async () => {
    const o = await open();
    await fillSiblings(o, 2);
    const keys = o.w.getState().items.map((i) => i.itemKey);
    o.world.centrals[CENTRAL_ID].online = false;
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('draft-saved');
    expect(o.root.querySelector('[data-draft-saved]')?.textContent).toBe('Nada foi gravado. Rascunho salvo — tente de novo quando a central estiver online.');
    expect(countMutations(o.world)).toBe(0);
    o.w.close();

    o.world.centrals[CENTRAL_ID].online = true;
    const again = await open({ world: o.world, backend: o.backend });
    expect(again.w.getState().phase).toBe('entry');
    expect(text(again.root)).toContain('Rascunhos de pré-setup não concluídos');
    expect(text(again.root)).toContain('Rascunhos');
    expect(text(again.root)).not.toContain('Operações em andamento');
    expect(text(again.root)).toContain('Central SMG-LOJAS offline');
    expect(text(again.root)).toMatch(/2 itens · (agora|há \d+ min)/);
    expect(again.root.querySelector('[data-act="resume-draft"]')).toBeTruthy();
    expect(again.root.querySelector('[data-act="discard-draft"]')).toBeTruthy();
    expect(btn(again.root, 'next').textContent).toBe('Novo cadastro');

    click(again.root, '[data-act="resume-draft"]');
    expect(again.w.getState().phase).toBe('review');
    expect(again.w.getState().items.map((i) => i.itemKey)).toEqual(keys);
    expect(again.w.getState().items.map((i) => [i.label, i.identifier])).toEqual([['LOJA OUTBACK 2', 'L501'], ['LOJA OUTBACK 3', 'L501']]);
    await press(again, 'next');
    expect(again.w.getState().phase).toBe('plan');
  });

  it('fechar com dados digitados e não enviados salva um rascunho; "Salvar rascunho" e "Descartar"', async () => {
    const o = await open();
    await fillSiblings(o, 1);
    await press(o, 'aux');
    const storage = createWizardStorage({ backend: o.backend, userId: USER_ID });
    expect(storage.listDrafts()).toHaveLength(1);
    expect(text(o.root)).toContain('Rascunho salvo');
    o.w.close();
    expect(storage.listDrafts()).toHaveLength(1); // mesma chave: não duplica

    const p = await open({ world: o.world, backend: o.backend });
    await press(p, 'next'); // Novo cadastro
    await press(p, 'next');
    click(p.root, '[data-act="select-asset"]');
    p.w.close();
    expect(storage.listDrafts()).toHaveLength(2);

    const q = await open({ world: o.world, backend: o.backend });
    click(q.root, '[data-act="discard-draft"]');
    expect(storage.listDrafts()).toHaveLength(1);
  });

  it('operação com efeito externo: "Retomar" ou "Desfazer lote…" (Slice D) — sem editar, remover nem descartar; a retomada repete o plano congelado', async () => {
    const o = await open({ failures: [{ op: 'tb.createDevice', mode: 'reject', match: '3F SMG_L501_3' }] });
    await fillSiblings(o, 3);
    await press(o, 'next');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('result');
    expect(text(o.root)).toContain('Concluídos');
    expect(text(o.root)).toContain('Precisam de ação');
    expect(o.root.querySelectorAll('[data-done]')).toHaveLength(1);
    expect(o.root.querySelectorAll('[data-todo]')).toHaveLength(2);
    expect(o.root.querySelector('[data-act="edit"], [data-act="remove"]')).toBeNull();
    expect(text(o.root)).toContain('com efeito externo — só retomar');
    expect(btn(o.root, 'next').textContent).toBe('Tentar de novo');
    // recuperação guiada: valores congelados e ids por sistema; sem botão de excluir
    click(o.root, '[data-act="recovery"]');
    const rec = o.root.querySelector('[data-recovery]')!;
    expect(rec.textContent).toContain('Valores congelados');
    expect(rec.textContent).toContain('3F SMG_L501_3');
    expect(rec.textContent).toMatch(/slaveId 324/);
    expect(rec.querySelector('[data-act="verify"]')?.textContent).toBe('Verificar de novo');
    // não há exclusão direta: a única remoção é o "Desfazer lote…" (Slice D), que só abre o plano de desfazer (dry run)
    expect(o.root.querySelector('[data-act*="delete"]')).toBeNull();
    expect(Array.from(o.root.querySelectorAll('[data-act*="undo"]')).map((b) => b.textContent)).toEqual(['Desfazer lote…']);
    o.w.close();

    // reabrir: a operação aparece em "Operações em andamento", com Retomar e Desfazer lote…
    const again = await open({ world: o.world, backend: o.backend });
    expect(again.w.getState().phase).toBe('entry');
    expect(text(again.root)).toContain('Operações em andamento');
    expect(text(again.root)).toContain('Gravação parcial — retomar');
    const card = again.root.querySelector('[data-op]')!;
    expect(Array.from(card.querySelectorAll('button')).map((b) => b.textContent)).toEqual(['Retomar', 'Desfazer lote…']);
    expect(again.root.querySelector('[data-act="discard-draft"], [data-act="archive-op"], [data-act="edit"], [data-act="remove"]')).toBeNull();

    click(again.root, '[data-act="resume-op"]');
    await again.w.whenIdle();
    expect(again.w.getState().phase).toBe('result');
    expect(again.root.querySelectorAll('[data-done]')).toHaveLength(3);
    const names = o.world.gcdr.devices.map((d) => d.name).filter((n) => n.startsWith('3F SMG_L501')).sort();
    expect(names).toEqual(['3F SMG_L501', '3F SMG_L501_2', '3F SMG_L501_3', '3F SMG_L501_4']);
    // completa ⇒ "Arquivar" é oferecido
    expect(btn(again.root, 'aux').textContent).toBe('Arquivar');
    await press(again, 'aux');
    expect(createWizardStorage({ backend: o.backend, userId: USER_ID }).listOperations()).toEqual([]);
  });

  it('operação em processamento em outra aba (lock vivo) não é retomada', async () => {
    const o = await open({ failures: [{ op: 'tb.createDevice', mode: 'reject', match: '3F SMG_L501_2' }] });
    await fillSiblings(o, 1);
    await press(o, 'next');
    await press(o, 'next');
    o.w.close();
    const storage = createWizardStorage({ backend: o.backend, userId: USER_ID });
    const op = storage.listOperations()[0];
    storage.acquireLock(op.batchId, 'outra-aba');
    const again = await open({ world: o.world, backend: o.backend });
    const mark = o.world.log.length;
    click(again.root, '[data-act="resume-op"]');
    await again.w.whenIdle();
    expect(text(again.root)).toContain('Esta operação está sendo processada em outra aba.');
    expect(o.world.log.length).toBe(mark);
  });
});

describe('aviso do fluxo anterior (legado)', () => {
  it('openManualDeviceModal kind standard mostra o aviso de central offline quando `legacyNotice`', () => {
    const provisioner = { plan: vi.fn(), apply: vi.fn() };
    const withNotice = openManualDeviceModal({ domain: 'energy', kind: 'standard', customerId: 'fake-c', token: 'fake', provisioner, legacyNotice: true });
    const note = withNotice.getRoot().querySelector('[data-legacy-notice]');
    expect(note?.textContent).toContain(LEGACY_STANDARD_NOTICE);
    expect(LEGACY_STANDARD_NOTICE).toBe(
      'Cadastro simples (fluxo anterior): se a central estiver inacessível, o dispositivo é criado no GCDR, Ingestion e ThingsBoard e a central fica pendente.'
    );
    withNotice.close();
    // default inalterado: sem aviso (widget manual e chamadas antigas)
    const plain = openManualDeviceModal({ domain: 'energy', kind: 'standard', customerId: 'fake-c', token: 'fake', provisioner });
    expect(plain.getRoot().querySelector('[data-legacy-notice]')).toBeNull();
    plain.close();
    const manual = openManualDeviceModal({ domain: 'energy', kind: 'manual', customerId: 'fake-c', token: 'fake', provisioner, legacyNotice: true });
    expect(manual.getRoot().querySelector('[data-legacy-notice]')).toBeNull();
    manual.close();
  });
});
