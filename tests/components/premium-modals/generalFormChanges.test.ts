// ED-1413 (aba Geral) — regras de "campo alterado": detecção por campo, textos da
// confirmação (1 campo × vários) e valores dos limites como o persister grava.
import { describe, expect, it } from 'vitest';
import {
  SAVE_CONFIRM_MANY_HEADER,
  buildSaveConfirmation,
  changedInputNames,
  diffGeneralForm,
  formatChangeLines,
  readGeneralValues,
} from '../../../src/components/premium-modals/settings/generalFormChanges';

const upper = (v: unknown) => String(v ?? '').toLocaleUpperCase('pt-BR');

const LOADED = {
  label: 'outback',
  floor: 'L3',
  identifier: 'L-1',
  abl: '100',
  contract: 'C-1',
  segment: 'Alimentação',
  activity: 'Restaurante',
  offSetTemperature: 1.5,
  normalLimitDownConsumption: 0,
  normalLimitUpConsumption: 150,
};

const loaded = readGeneralValues(LOADED, upper);
const diff = (current: Record<string, unknown>) =>
  diffGeneralForm(loaded, readGeneralValues({ ...LOADED, ...current }, upper), { labelFrom: 'outback' });

describe('readGeneralValues', () => {
  it('normaliza: etiqueta em maiúsculas, texto aparado, offset fora da faixa = vazio', () => {
    const v = readGeneralValues({ label: ' loja ', floor: ' L2 ', offSetTemperature: '120' }, upper);
    expect(v.label).toBe('LOJA');
    expect(v.floor).toBe('L2');
    expect(v.identifier).toBe('');
    expect(v.offSetTemperature).toBeNull();
  });

  it('limites como o persister grava: input vazio = null; nenhum preenchido = null (nada gravado)', () => {
    expect(readGeneralValues({}).instantaneousLimits).toBeNull();
    const v = readGeneralValues({ alertLimitUpConsumption: '900' });
    expect(v.instantaneousLimits).toEqual({
      standby: { down: null, up: null },
      normal: { down: null, up: null },
      alert: { down: null, up: 900 },
      failure: { down: null, up: null },
    });
  });
});

describe('diffGeneralForm', () => {
  it('nada mudou → []', () => {
    expect(diff({})).toEqual([]);
  });

  it('etiqueta: só a caixa não é troca; "de" = valor do TB', () => {
    expect(diff({ label: 'OUTBACK' })).toEqual([]);
    expect(diff({ label: 'nova loja' })).toEqual([
      { field: 'label', label: 'Etiqueta', from: 'outback', to: 'NOVA LOJA' },
    ]);
  });

  it('campo esvaziado não é alteração (o TB mantém o valor antigo)', () => {
    expect(diff({ floor: '', abl: '  ', segment: '', offSetTemperature: '' })).toEqual([]);
  });

  it('identificador: mudar só a caixa É troca (como no TB)', () => {
    expect(diff({ identifier: 'l-1' })).toEqual([
      { field: 'identifier', label: 'Identificador / LUC / SUC', from: 'L-1', to: 'l-1' },
    ]);
  });

  it('cada campo de cadastro, na ordem do form', () => {
    const changes = diff({
      activity: 'Café',
      floor: 'L4',
      contract: 'C-2',
      segment: 'Moda',
      abl: '120',
      identifier: 'L-2',
      label: 'nova',
    });
    expect(changes.map((c) => c.field)).toEqual([
      'label',
      'floor',
      'identifier',
      'abl',
      'contract',
      'segment',
      'activity',
    ]);
  });

  it('valor vazio no carregado vira "de" vazio', () => {
    const fromEmpty = diffGeneralForm(readGeneralValues({}, upper), readGeneralValues({ abl: '50' }, upper));
    expect(fromEmpty).toEqual([{ field: 'abl', label: 'ABL', from: '', to: '50' }]);
  });

  it('offset comparado como número', () => {
    expect(diff({ offSetTemperature: '1.50' })).toEqual([]);
    expect(diff({ offSetTemperature: '-2' })).toEqual([
      { field: 'offSetTemperature', label: 'Offset de temperatura', from: 1.5, to: -2 },
    ]);
  });

  it('limites = 1 campo lógico; limpar todos não é alteração; limpar um com outros preenchidos é', () => {
    const [change] = diff({ normalLimitUpConsumption: '200' });
    expect(change.field).toBe('instantaneousLimits');
    expect((change.to as any).normal).toEqual({ down: 0, up: 200 });

    expect(diff({ normalLimitDownConsumption: '', normalLimitUpConsumption: '' })).toEqual([]);

    const [cleared] = diff({ normalLimitDownConsumption: '' });
    expect((cleared.to as any).normal).toEqual({ down: null, up: 150 });
  });
});

describe('changedInputNames', () => {
  it('um nome por campo; cada input de limite separado', () => {
    const names = changedInputNames(
      loaded,
      readGeneralValues({ ...LOADED, floor: 'L4', normalLimitUpConsumption: '200', alertLimitDownConsumption: '5' }, upper)
    );
    expect([...names].sort()).toEqual(['alertLimitDownConsumption', 'floor', 'normalLimitUpConsumption']);
  });
});

describe('buildSaveConfirmation', () => {
  it('só a etiqueta → o texto de hoje', () => {
    const { title, message } = buildSaveConfirmation(diff({ label: 'nova loja' }));
    expect(title).toBe('Trocar etiqueta');
    expect(message).toBe(
      'Trocar a etiqueta de "outback" para "NOVA LOJA"?\nEssa alteração fica registrada no histórico do dispositivo.'
    );
  });

  it('1 campo (LUC) → "Trocar o identificador de "A" para "B"?"', () => {
    const { title, message } = buildSaveConfirmation(diff({ identifier: 'L-2' }));
    expect(title).toBe('Alterar Identificador / LUC / SUC');
    expect(message).toContain('Trocar o identificador de "L-1" para "L-2"?');
  });

  it('vazio aparece como "(vazio)" / "(sem etiqueta)"', () => {
    const empty = readGeneralValues({}, upper);
    const abl = diffGeneralForm(empty, readGeneralValues({ abl: '50' }, upper));
    expect(buildSaveConfirmation(abl).message).toContain('Trocar a ABL de "(vazio)" para "50"?');
    const label = diffGeneralForm(empty, readGeneralValues({ label: 'x' }, upper), { labelFrom: '' });
    expect(buildSaveConfirmation(label).message).toContain('Trocar a etiqueta de "(sem etiqueta)" para "X"?');
  });

  it('2+ campos → "Houve alterações nos seguintes campos:" + de/para de cada um', () => {
    const { title, message } = buildSaveConfirmation(diff({ floor: 'L4', abl: '120', segment: 'Moda' }));
    expect(title).toBe('Confirmar alterações');
    expect(message).toContain(SAVE_CONFIRM_MANY_HEADER);
    expect(message).toContain('• Andar / Localização: "L3" → "L4"');
    expect(message).toContain('• ABL: "100" → "120"');
    expect(message).toContain('• Segmento: "Alimentação" → "Moda"');
    expect(message).toContain('Confirmar as alterações?');
    expect(message).toContain('Essas alterações ficam registradas no histórico do dispositivo.');
  });

  it('limites → só as faixas que mudaram', () => {
    const { message } = buildSaveConfirmation(diff({ normalLimitUpConsumption: '200', alertLimitUpConsumption: '900' }));
    expect(message).toContain('Alterar os limites de telemetria instantânea?');
    expect(message).toContain('Normal: 0–150 W → 0–200 W');
    expect(message).toContain('Alerta: (vazio) → —–900 W');
    expect(message).not.toContain('StandBy');
  });

  it('lista com limites: subitens indentados', () => {
    const lines = formatChangeLines(diff({ floor: 'L4', normalLimitUpConsumption: '200' }));
    expect(lines).toBe(
      '• Andar / Localização: "L3" → "L4"\n• Limites de telemetria instantânea:\n   Normal: 0–150 W → 0–200 W'
    );
  });
});
