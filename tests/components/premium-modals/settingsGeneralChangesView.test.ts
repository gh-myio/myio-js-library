// ED-1413 (aba Geral) — SettingsModalView: indicador "campo alterado" e UMA confirmação
// com o de/para de todos os campos do form; Cancelar não salva nada.
import { afterEach, describe, expect, it, vi } from 'vitest';
// central-settings estende SettingsModalView: importar antes evita o ciclo de import no jsdom
import '../../../src/components/premium-modals/central-settings';
import { SettingsModalView } from '../../../src/components/premium-modals/settings/SettingsModalView';

const flush = () => new Promise((r) => setTimeout(r, 0));

const CATALOG = [
  { segment: 'Alimentação', activities: ['Restaurante', 'Café'] },
  { segment: 'Moda', activities: ['Calçados'] },
];

const LOADED = {
  label: 'outback',
  floor: 'L3',
  identifier: 'L-1',
  abl: '100',
  contract: 'C-1',
  segment: 'Alimentação',
  activity: 'Restaurante',
};

async function make(extra: Record<string, unknown> = {}, data: Record<string, unknown> = LOADED) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })));
  document.body.innerHTML = '';
  const onSave = vi.fn(async () => undefined);
  const view = new SettingsModalView({
    deviceId: 'dev-1',
    jwtToken: 'jwt',
    tbBaseUrl: 'https://thingsboard.test',
    domain: 'energy',
    deviceType: '3F_MEDIDOR',
    deviceProfile: '3F_MEDIDOR', // loja: tem os dados de cadastro
    holdingAdmin: true, // Identificador e dados comerciais editáveis
    segmentCatalog: CATALOG,
    spaceSiblingsResolver: null,
    themeMode: 'light',
    deviceLabel: 'outback',
    userEmail: 'operador@example.com',
    onSave,
    onClose: () => undefined,
    ...extra,
  } as any);
  view.render(data);
  await flush(); // catálogo de segmentos
  const set = (name: string, value: string) => {
    const el = document.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)!;
    el.value = value;
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  };
  const save = async () => {
    document.querySelector<HTMLButtonElement>('.btn-save')!.click();
    await flush();
  };
  return { view, onSave, set, save };
}

const dialogs = () => document.querySelectorAll<HTMLElement>('.myio-dialog-overlay');
const message = () => document.querySelector('.myio-dialog__message')!.textContent!;
const clickDialog = (label: string) => {
  const btn = Array.from(document.querySelectorAll<HTMLButtonElement>('.myio-dialog__btn')).find(
    (b) => b.textContent === label
  );
  if (!btn) throw new Error(`dialog button "${label}" not found`);
  btn.click();
};
/** The labels currently flagged as changed (text without the dot). */
const flagged = () =>
  Array.from(document.querySelectorAll('.field-changed-dot')).map((d) => d.parentElement!.textContent!.trim());

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('indicador "campo alterado"', () => {
  it('aparece ao lado do label de cada um dos 7 campos alterados, com tooltip', async () => {
    const { set } = await make();
    expect(flagged()).toEqual([]);

    set('label', 'nova');
    set('floor', 'L4');
    set('identifier', 'L-2');
    set('abl', '120');
    set('contract', 'C-2');
    set('activity', 'Café');
    expect(flagged()).toEqual(['Etiqueta', 'Andar / Localização', 'Identificador / LUC / SUC', 'ABL', 'Contrato', 'Atividade']);

    set('segment', 'Moda'); // a cascata zera a Atividade: vazio não é alteração
    expect(flagged()).toEqual(['Etiqueta', 'Andar / Localização', 'Identificador / LUC / SUC', 'ABL', 'Contrato', 'Segmento']);
    expect(document.querySelector('.field-changed-dot')!.getAttribute('title')).toBe('Campo alterado (ainda não salvo)');
  });

  it('desfazer a alteração tira o indicador; só a caixa da etiqueta não conta', async () => {
    const { set } = await make();
    set('floor', 'L4');
    expect(flagged()).toEqual(['Andar / Localização']);
    set('floor', ' L3 ');
    expect(flagged()).toEqual([]);
    set('label', 'OUTBACK');
    expect(flagged()).toEqual([]);
  });

  it('depois de gravado (setLoadedGeneral), o indicador some e um novo Salvar não pergunta', async () => {
    const { view, set, save, onSave } = await make();
    set('floor', 'L4');
    view.setLoadedGeneral([{ field: 'floor', label: 'Andar / Localização', from: 'L3', to: 'L4' }]);
    expect(flagged()).toEqual([]);

    await save();
    expect(dialogs()).toHaveLength(0);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('limites: o ponto vai na linha do status alterado', async () => {
    const { set } = await make({ deviceType: 'ELEVADOR', deviceProfile: 'ELEVADOR' }, { label: 'elevador 1' });
    set('normalLimitUpConsumption', '500');
    expect(flagged()).toEqual(['⚡ Normal']);
  });
});

describe('confirmação única ao Salvar', () => {
  it('só o LUC alterado também pergunta, com o de/para dele', async () => {
    const { set, save, onSave } = await make();
    set('identifier', 'L-2');
    await save();

    expect(dialogs()).toHaveLength(1);
    expect(message()).toContain('Trocar o identificador de "L-1" para "L-2"?');
    expect(onSave).not.toHaveBeenCalled();

    clickDialog('Confirmar');
    await flush();
    const [, meta] = onSave.mock.calls[0] as unknown as [unknown, Record<string, any>];
    expect(meta.generalChanges).toEqual([
      { field: 'identifier', label: 'Identificador / LUC / SUC', from: 'L-1', to: 'L-2' },
    ]);
    expect(meta.identifierChange).toEqual({ from: 'L-1', to: 'L-2', scope: 'one', siblings: [] });
    expect(meta.labelChange).toBeUndefined();
  });

  it('2+ campos → "Houve alterações nos seguintes campos" com o de/para de cada um', async () => {
    const { set, save, onSave } = await make();
    set('floor', 'L4');
    set('abl', '120');
    set('segment', 'Moda');
    await save();

    expect(dialogs()).toHaveLength(1);
    expect(document.querySelector('.myio-dialog__title')!.textContent).toBe('Confirmar alterações');
    const text = message();
    expect(text).toContain('Houve alterações nos seguintes campos:');
    expect(text).toContain('• Andar / Localização: "L3" → "L4"');
    expect(text).toContain('• ABL: "100" → "120"');
    expect(text).toContain('• Segmento: "Alimentação" → "Moda"');

    clickDialog('Confirmar');
    await flush();
    expect(onSave).toHaveBeenCalledTimes(1);
    const [formData, meta] = onSave.mock.calls[0] as unknown as [Record<string, unknown>, Record<string, any>];
    expect(formData).toMatchObject({ floor: 'L4', abl: '120', segment: 'Moda' });
    expect(meta.generalChanges.map((c: any) => c.field)).toEqual(['floor', 'abl', 'segment']);
    expect(meta.changedBy).toEqual({ id: '', email: 'operador@example.com', name: '' });
  });

  it('Cancelar → nada salvo; a modal segue aberta com os valores digitados e os indicadores', async () => {
    const { set, save, onSave } = await make();
    set('floor', 'L4');
    set('contract', 'C-9');
    await save();
    clickDialog('Cancelar');
    await flush();

    expect(onSave).not.toHaveBeenCalled();
    expect(dialogs()).toHaveLength(0);
    expect(document.querySelector<HTMLInputElement>('#floor')!.value).toBe('L4');
    expect(flagged()).toEqual(['Andar / Localização', 'Contrato']);
  });

  it('sem nenhum campo alterado → sem diálogo e sem generalChanges', async () => {
    const { save, onSave } = await make();
    await save();
    expect(dialogs()).toHaveLength(0);
    expect(onSave.mock.calls[0]).toHaveLength(1);
  });

  it('LUC com irmãos + outro campo → UM diálogo dos associados que também lista as alterações', async () => {
    const resolver = vi.fn(() => [
      { tbId: 'dev-1', name: '3F-0001', identifier: 'L-1' },
      { tbId: 'tb-hid', name: 'HID-0017', label: 'Loja 1 – Água', identifier: 'L-1' },
    ]);
    const { set, save, onSave } = await make({ spaceSiblingsResolver: resolver });
    set('identifier', 'L-2');
    set('floor', 'L4');
    await save();
    await flush();

    expect(resolver).toHaveBeenCalledWith('L-1');
    expect(dialogs()).toHaveLength(1);
    const text = message();
    expect(text).toContain('Houve alterações nos seguintes campos:');
    expect(text).toContain('• Identificador / LUC / SUC: "L-1" → "L-2"');
    expect(text).toContain('• Andar / Localização: "L3" → "L4"');
    expect(text).toContain('Loja 1 – Água – HID-0017');

    clickDialog('Aplicar em todos');
    await flush();
    expect(dialogs()).toHaveLength(0); // nenhum segundo diálogo
    expect(onSave).toHaveBeenCalledTimes(1);
    const [, meta] = onSave.mock.calls[0] as unknown as [unknown, Record<string, any>];
    expect(meta.generalChanges.map((c: any) => c.field)).toEqual(['floor', 'identifier']);
    // o identificador do aberto continua no meta; os associados vão em associatesChange
    expect(meta.identifierChange).toEqual({ from: 'L-1', to: 'L-2', scope: 'one', siblings: [] });
    expect(meta.associatesChange.scope).toBe('all');
    expect(meta.associatesChange.lookupIdentifier).toBe('L-1');
    expect(meta.associatesChange.associates.map((s: any) => s.tbId)).toEqual(['tb-hid']);
  });
});

// ─── ED-1517: associados do mesmo LUC (Cancelar / Apenas este / Aplicar em todos) ───

describe('ED-1517 — diálogo dos associados do LUC', () => {
  const HID = {
    tbId: 'tb-hid',
    name: 'HID-0017',
    label: 'OUTBACK ÁGUA',
    deviceProfile: 'HIDROMETRO',
    domain: 'water',
    identifier: 'L-1',
    source: 'sibling',
    current: { label: 'OUTBACK ÁGUA', floor: '', identifier: 'L-1', abl: '90', contract: '', segment: '', activity: '' },
  };
  const TEMP = {
    tbId: 'tb-temp',
    name: 'TEMP-3',
    label: 'OUTBACK TEMP',
    deviceProfile: 'TERMOSTATO',
    domain: 'temperature',
    identifier: 'L-1',
    source: 'sibling',
    currentFailed: true,
  };

  it('1 campo, 2 associados de domínios diferentes → UM diálogo com o valor atual de cada um', async () => {
    const resolveLucAssociates = vi.fn(async () => [HID, TEMP]);
    const { set, save, onSave } = await make({ resolveLucAssociates });
    set('label', 'outback steakhouse');
    await save();
    await flush();

    expect(resolveLucAssociates).toHaveBeenCalledWith('L-1');
    expect(dialogs()).toHaveLength(1);
    const text = message();
    expect(text).toContain('Você está trocando a etiqueta de "outback" para "OUTBACK STEAKHOUSE".');
    expect(text).toContain('Este identificador (LUC "L-1") tem outros 2 dispositivos associados:');
    expect(text).toContain('• OUTBACK ÁGUA – HID-0017 (Água)');
    expect(text).toContain('Etiqueta atual: "OUTBACK ÁGUA"');
    expect(text).toContain('• OUTBACK TEMP – TEMP-3 (Temperatura)');
    expect(text).toContain('(valor atual não carregado)');
    expect(text).toContain('"Aplicar em todos" sobrescreve o valor atual deles');
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.myio-dialog__btn')).map((b) => b.textContent);
    expect(buttons).toEqual(['Cancelar', 'Apenas este', 'Aplicar em todos']);
    expect(document.activeElement?.textContent).toBe('Apenas este'); // caminho seguro com o foco

    clickDialog('Apenas este');
    await flush();
    const [, meta] = onSave.mock.calls[0] as unknown as [unknown, Record<string, any>];
    expect(meta.associatesChange.scope).toBe('one');
    expect(meta.associatesChange.associates).toEqual([]);
    expect(meta.associatesChange.origin).toMatchObject({ tbDeviceId: 'dev-1', label: 'OUTBACK STEAKHOUSE', identifier: 'L-1' });
  });

  it('Cancelar → nada é salvo e a modal continua com o valor editado', async () => {
    const { set, save, onSave } = await make({ resolveLucAssociates: async () => [HID] });
    set('label', 'outback 2');
    await save();
    await flush();
    clickDialog('Cancelar');
    await flush();
    expect(onSave).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLInputElement>('[name="label"]')!.value).toBe('OUTBACK 2');
  });

  it('vários campos → um único diálogo; "todos" leva todos os campos; o sensor de temperatura não recebe ABL', async () => {
    const { set, save, onSave } = await make({ resolveLucAssociates: async () => [HID, TEMP] });
    set('floor', 'L4');
    set('abl', '120');
    await save();
    await flush();

    expect(dialogs()).toHaveLength(1);
    const text = message();
    expect(text).toContain('• Andar / Localização: "L3" → "L4"');
    expect(text).toContain('• ABL: "100" → "120"');
    expect(text).toContain('Andar / Localização atual: "(vazio)" · ABL atual: "90"');
    expect(text).toContain('Não recebe: ABL (só lojas)');
    clickDialog('Aplicar em todos');
    await flush();
    const [, meta] = onSave.mock.calls[0] as unknown as [unknown, Record<string, any>];
    expect(meta.associatesChange.associates.map((a: any) => a.tbId)).toEqual(['tb-hid', 'tb-temp']);
  });

  it('só ABL alterada e o único associado é sensor de temperatura → confirmação simples (ED-1515)', async () => {
    const { set, save } = await make({ resolveLucAssociates: async () => [TEMP] });
    set('abl', '120');
    await save();
    await flush();
    expect(message()).toContain('Trocar a ABL de "100" para "120"?');
    expect(document.body.textContent).not.toContain('Aplicar em todos');
  });

  it('sem associados → confirmação simples do ED-1515', async () => {
    const resolveLucAssociates = vi.fn(async () => []);
    const { set, save } = await make({ resolveLucAssociates });
    set('label', 'outback 3');
    await save();
    await flush();
    expect(resolveLucAssociates).toHaveBeenCalledTimes(1);
    expect(message()).toContain('Trocar a etiqueta de "outback" para "OUTBACK 3"?');
  });

  it('resolver que falha → segue com a confirmação simples', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { set, save } = await make({
      resolveLucAssociates: async () => {
        throw new Error('boom');
      },
    });
    set('label', 'outback 4');
    await save();
    await flush();
    expect(message()).toContain('Trocar a etiqueta de "outback" para "OUTBACK 4"?');
  });
});
