// RFC-0244 Slice D — "Desfazer lote" na view do wizard (jsdom) contra o provisioner SIMULADO.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createMemoryStorageBackend,
  createSimulatedAddDeviceProvisioner,
  createSimWorld,
  createWizardStorage,
  DEVICES_UNPROVISIONED_EVENT,
  openAddDeviceWizard,
} from '../../../../src/components/premium-modals/add-device-wizard';
import type {
  AddDeviceProvisioner,
  AddDeviceWizardInstance,
  SimFailure,
  SimWorld,
  WizardStorageBackend,
} from '../../../../src/components/premium-modals/add-device-wizard';
import { CENTRAL_ID, outbackSeed, USER_ID } from './fixtures';

const A = '3F SMG_L501_2';
const B = '3F SMG_L501_3';

let seq = 0;
const ids = () => `undo-view-id-${++seq}`;

interface Opened {
  w: AddDeviceWizardInstance;
  root: HTMLElement;
  world: SimWorld;
  backend: WizardStorageBackend;
  reload: ReturnType<typeof vi.fn>;
}

async function open(opts: { world?: SimWorld; backend?: WizardStorageBackend; failures?: SimFailure[]; strip?: boolean } = {}): Promise<Opened> {
  const world = opts.world ?? createSimWorld(outbackSeed());
  const backend = opts.backend ?? createMemoryStorageBackend();
  const reload = vi.fn();
  const sim = createSimulatedAddDeviceProvisioner({ world, failures: opts.failures, sleep: async () => undefined, newId: ids });
  // `strip` = host que NÃO oferece o desfazer (provisioner só com as 4 operações da gravação)
  const provisioner: AddDeviceProvisioner = opts.strip ? { context: sim.context, plan: sim.plan, apply: sim.apply, lookup: sim.lookup } : sim;
  const w = openAddDeviceWizard({ provisioner, userId: USER_ID, userEmail: 'operador@exemplo.invalid', storage: backend, onReload: reload, newId: ids });
  await w.whenIdle();
  return { w, root: w.getRoot(), world, backend, reload };
}

const btn = (root: HTMLElement, value: string) => root.querySelector<HTMLButtonElement>(`.myio-stdmodal__btn[data-value="${value}"]`)!;
async function press(o: Opened, value: 'next' | 'back' | 'aux' | 'cancel') {
  btn(o.root, value).click();
  await o.w.whenIdle();
}
function type(root: HTMLElement, selector: string, text: string) {
  const el = root.querySelector<HTMLInputElement>(selector)!;
  expect(el, selector).toBeTruthy();
  el.value = text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
function check(root: HTMLElement, selector: string) {
  const el = root.querySelector<HTMLInputElement>(selector)!;
  el.checked = true;
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
async function click(o: Opened, selector: string) {
  const el = o.root.querySelector<HTMLElement>(selector)!;
  expect(el, selector).toBeTruthy();
  el.click();
  await o.w.whenIdle();
}
const text = (root: HTMLElement) => (root.textContent || '').replace(/\s+/g, ' ');

/** Grava um lote de 2 irmãos pela própria view e para na tela de resultado. */
async function recordBatch(o: Opened) {
  if (o.w.getState().phase === 'entry') await press(o, 'next');
  check(o.root, 'input[data-act="mode"][value="batch"]');
  type(o.root, 'input[data-act="quantity"]', '2');
  check(o.root, 'input[data-act="same-asset"]');
  await press(o, 'next');
  await click(o, '[data-act="select-asset"][data-id="' + o.w.getState().context!.assets.find((a) => a.name === 'SMG_L501')!.tbId + '"]');
  await press(o, 'next');
  for (let i = 0; i < 2; i++) {
    type(o.root, 'input[data-field="label"]', `loja outback ${i + 2}`);
    await press(o, 'next');
  }
  await press(o, 'next'); // Validar
  expect(o.w.getState().phase).toBe('plan');
  await press(o, 'next'); // Aceitar plano e cadastrar
  expect(o.w.getState().phase).toBe('result');
  expect(present(o.world, A)).toEqual([true, true, true, true]);
}

/** [gcdr, ingestion, tb, central] */
function present(w: SimWorld, name: string) {
  return [
    w.gcdr.devices.some((d) => d.name === name),
    w.ingestion.devices.some((d) => d.name === name && !d.isDeleted),
    w.tb.devices.some((d) => d.name === name),
    w.centrals[CENTRAL_ID].slaves.some((s) => s.name === name),
  ];
}
const GONE = [false, false, false, false];
const HERE = [true, true, true, true];
const mutations = (w: SimWorld, from: number) => w.log.slice(from).filter((l) => l.mutation).map((l) => l.op);

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('wizard — Desfazer lote', () => {
  it('fluxo completo: resultado → "Desfazer lote…" → plano de desfazer → DESFAZER digitado → lote desfeito', async () => {
    const o = await open();
    await recordBatch(o);
    const removedEvents: any[] = [];
    window.addEventListener(DEVICES_UNPROVISIONED_EVENT, (e) => removedEvents.push((e as CustomEvent).detail));

    // 1) o botão abre o DRY RUN: nada é removido para montar o plano
    const from = o.world.log.length;
    await click(o, '[data-act="undo-plan"]');
    expect(o.w.getState().phase).toBe('undo-plan');
    expect(mutations(o.world, from)).toEqual([]);
    expect(o.root.querySelector('[data-undo-warning]')!.textContent).toMatch(/REMOVE dispositivos dos sistemas reais/);
    expect(Array.from(o.root.querySelectorAll<HTMLElement>('[data-undo-item]')).map((el) => el.dataset.action)).toEqual(['remove', 'remove']);
    expect(text(o.root)).toContain(A);
    expect(text(o.root)).toMatch(/o slave sai da central e a ausência é conferida/);
    expect(btn(o.root, 'next').textContent).toBe('Desfazer lote');
    expect(btn(o.root, 'next').disabled).toBe(false);

    // 2) sem a palavra digitada (ou com ela errada) nada acontece
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('undo-plan');
    expect(text(o.root)).toMatch(/digite exatamente: DESFAZER/);
    type(o.root, '[data-undo-confirm]', 'desfazer');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('undo-plan');
    expect(mutations(o.world, from)).toEqual([]);
    expect(present(o.world, A)).toEqual(HERE);

    // 3) aceite explícito ⇒ remoção
    type(o.root, '[data-undo-confirm]', 'DESFAZER');
    await press(o, 'next');
    expect(o.w.getState().phase).toBe('undo-result');
    expect(o.root.querySelector('[data-undo-outcome]')!.getAttribute('data-undo-outcome')).toBe('undone');
    expect(present(o.world, A)).toEqual(GONE);
    expect(present(o.world, B)).toEqual(GONE);
    expect(present(o.world, '3F SMG_L501')).toEqual(HERE);
    expect(o.world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(Array.from(o.root.querySelectorAll<HTMLElement>('[data-undo-item]')).map((el) => el.dataset.status)).toEqual(['undone', 'undone']);
    expect(text(o.root)).toMatch(/Aceito por operador@exemplo.invalid/);
    expect(removedEvents).toHaveLength(1);
    expect(removedEvents[0].devices.map((d: any) => d.name)).toEqual([A, B]);
    expect(removedEvents[0].partial).toBe(false);

    // 4) operação desfeita: arquivar / recarregar; nunca mais "Desfazer lote" nem "Tentar de novo"
    expect(btn(o.root, 'aux').textContent).toBe('Arquivar');
    expect(btn(o.root, 'next').textContent).toBe('Recarregar dashboard');
    expect(o.root.querySelector('[data-act="undo-plan"]')).toBeNull();
    const storage = createWizardStorage({ backend: o.backend, userId: USER_ID });
    expect(storage.listOperations()).toHaveLength(1);
    await press(o, 'aux');
    expect(storage.listOperations()).toHaveLength(0);
  });

  it('"Voltar" no plano de desfazer descarta o plano: nada é removido', async () => {
    const o = await open();
    await recordBatch(o);
    await click(o, '[data-act="undo-plan"]');
    const from = o.world.log.length;
    await press(o, 'back');
    expect(o.w.getState().phase).toBe('result');
    expect(o.w.getState().undoPlan).toBeNull();
    expect(mutations(o.world, from)).toEqual([]);
    expect(present(o.world, A)).toEqual(HERE);
    expect(createWizardStorage({ backend: o.backend, userId: USER_ID }).listOperations()[0].undo).toBeUndefined();
  });

  it('central offline ⇒ o plano mostra o bloqueio e o botão de desfazer fica desabilitado', async () => {
    const o = await open();
    await recordBatch(o);
    o.world.centrals[CENTRAL_ID].online = false;
    await click(o, '[data-act="undo-plan"]');
    expect(o.w.getState().phase).toBe('undo-plan');
    expect(o.root.querySelector('[data-undo-blocker]')!.textContent).toMatch(/inacessível/);
    expect(btn(o.root, 'next').disabled).toBe(true);
    expect(o.root.querySelector('[data-undo-confirm]')).toBeNull();
    expect(present(o.world, A)).toEqual(HERE);
  });

  it('device que já recebeu telemetria aparece como "Não será tocado", com o motivo — e fica', async () => {
    const o = await open();
    await recordBatch(o);
    o.world.tb.devices.find((d) => d.name === A)!.telemetryKeys = ['consumption'];
    await click(o, '[data-act="undo-plan"]');
    const cards = Array.from(o.root.querySelectorAll<HTMLElement>('[data-undo-item]'));
    expect(cards.map((el) => el.dataset.action)).toEqual(['refuse', 'remove']);
    expect(cards[0].textContent).toMatch(/Não será tocado/);
    expect(cards[0].querySelector('[data-undo-reason]')!.textContent).toMatch(/já recebeu telemetria/);
    type(o.root, '[data-undo-confirm]', 'DESFAZER');
    await press(o, 'next');
    expect(o.root.querySelector('[data-undo-outcome]')!.getAttribute('data-undo-outcome')).toBe('undone-with-refusals');
    expect(present(o.world, A)).toEqual(HERE);
    expect(present(o.world, B)).toEqual(GONE);
    expect(btn(o.root, 'aux').textContent).toBe('Arquivar');
  });

  it('desfazer interrompido (aba fechada) ⇒ ao reabrir, o painel oferece "Retomar desfazer" e conclui sem novo aceite', async () => {
    const world = createSimWorld(outbackSeed());
    const backend = createMemoryStorageBackend();
    const first = await open({ world, backend, failures: [{ op: 'tb.deleteDevice', mode: 'halt-after-commit', match: A }] });
    await recordBatch(first);
    await click(first, '[data-act="undo-plan"]');
    type(first.root, '[data-undo-confirm]', 'DESFAZER');
    await press(first, 'next');
    // o "processo morreu" no meio: TB do primeiro item apagado, resto não; MQTT ficou pausado
    expect(present(world, A)).toEqual([true, true, false, false]);
    expect(world.centrals[CENTRAL_ID].mqtt).toBe('disable');
    first.w.close();
    document.body.innerHTML = '';

    const second = await open({ world, backend });
    expect(second.w.getState().phase).toBe('entry');
    const card = second.root.querySelector<HTMLElement>('[data-op]')!;
    expect(card.textContent).toMatch(/Desfazer parcial — retomar/);
    expect(card.querySelector('[data-act="resume-op"]')!.textContent).toBe('Retomar desfazer');
    expect(card.querySelector('[data-act="undo-plan"]')).toBeNull(); // já aceito: não se monta outro plano
    await click(second, '[data-act="resume-op"]');
    expect(second.w.getState().phase).toBe('undo-result');
    expect(second.root.querySelector('[data-undo-outcome]')!.getAttribute('data-undo-outcome')).toBe('undone');
    expect(present(world, A)).toEqual(GONE);
    expect(present(world, B)).toEqual(GONE);
    expect(world.centrals[CENTRAL_ID].mqtt).toBe('enable');
    expect(text(second.root)).toMatch(/tentativa 2/);
  });

  it('desfazer parcial (central não removeu) ⇒ "Retomar desfazer" no rodapé; a gravação não volta', async () => {
    const o = await open();
    await recordBatch(o);
    o.world.centrals[CENTRAL_ID].ignoresRemove = true;
    await click(o, '[data-act="undo-plan"]');
    type(o.root, '[data-undo-confirm]', 'DESFAZER');
    await press(o, 'next');
    expect(o.root.querySelector('[data-undo-outcome]')!.getAttribute('data-undo-outcome')).toBe('partial');
    expect(btn(o.root, 'next').textContent).toBe('Retomar desfazer');
    expect(present(o.world, A)).toEqual(HERE);
    o.world.centrals[CENTRAL_ID].ignoresRemove = false;
    await press(o, 'next');
    expect(o.root.querySelector('[data-undo-outcome]')!.getAttribute('data-undo-outcome')).toBe('undone');
    expect(present(o.world, A)).toEqual(GONE);
  });

  it('o painel de operações oferece "Desfazer lote…" para um lote já gravado', async () => {
    const world = createSimWorld(outbackSeed());
    const backend = createMemoryStorageBackend();
    const first = await open({ world, backend });
    await recordBatch(first);
    first.w.close();
    document.body.innerHTML = '';
    const second = await open({ world, backend });
    const card = second.root.querySelector<HTMLElement>('[data-op]')!;
    expect(card.querySelector('[data-act="undo-plan"]')!.textContent).toBe('Desfazer lote…');
    expect(text(second.root)).toMatch(/retomar ou desfazer o lote/);
    await click(second, '[data-op] [data-act="undo-plan"]');
    expect(second.w.getState().phase).toBe('undo-plan');
    expect(present(world, A)).toEqual(HERE);
  });

  it('host que não oferece o desfazer (provisioner sem planUndo/undo) ⇒ nenhum botão de desfazer', async () => {
    const world = createSimWorld(outbackSeed());
    const backend = createMemoryStorageBackend();
    const o = await open({ world, backend, strip: true });
    await recordBatch(o);
    expect(o.root.querySelector('[data-act="undo-plan"]')).toBeNull();
    o.w.close();
    document.body.innerHTML = '';
    const again = await open({ world, backend, strip: true });
    expect(again.root.querySelector('[data-act="undo-plan"]')).toBeNull();
    expect(text(again.root)).not.toMatch(/desfazer/i);
  });
});
