// ED-1517 — dispositivos associados pelo LUC: resolução, texto do diálogo (1 campo / vários,
// 1 associado / vários), as três escolhas e a gravação por dispositivo (sem rollback).
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LUC_BTN_ALL,
  LUC_BTN_CANCEL,
  LUC_BTN_ONE,
  applicableAssociates,
  buildAssociatesDialog,
  confirmAssociatesChange,
  describeAssociateFailures,
  domainLabel,
  fieldsForAssociate,
  lucChanges,
  mergeAssociates,
  resolveLucAssociates,
  writeChangesToAssociates,
  type LucAssociate,
} from '../../../src/components/premium-modals/settings/lucAssociates';
import { buildDeviceChangesEntry } from '../../../src/components/premium-modals/settings/device-changes/deviceChangesQueue';
import type { GeneralFieldChange } from '../../../src/components/premium-modals/settings/generalFormChanges';

const LABEL: GeneralFieldChange = {
  field: 'label',
  label: 'Etiqueta',
  from: 'OUTBACK',
  to: 'OUTBACK STEAKHOUSE',
};
const FLOOR: GeneralFieldChange = { field: 'floor', label: 'Andar / Localização', from: 'L1', to: 'L2' };
const ABL: GeneralFieldChange = { field: 'abl', label: 'ABL', from: '100', to: '120' };
const ID: GeneralFieldChange = {
  field: 'identifier',
  label: 'Identificador / LUC / SUC',
  from: 'L-1',
  to: 'L-2',
};
const OFFSET: GeneralFieldChange = {
  field: 'offSetTemperature',
  label: 'Offset de temperatura',
  from: null,
  to: 1.5,
};

const HID: LucAssociate = {
  tbId: 'tb-hid',
  name: 'HID-0017',
  label: 'OUTBACK ÁGUA',
  deviceProfile: 'HIDROMETRO',
  domain: 'water',
  identifier: 'L-1',
  gcdrDeviceId: 'g-hid',
  source: 'sibling',
  current: {
    label: 'OUTBACK ÁGUA',
    floor: '',
    identifier: 'L-1',
    abl: '90',
    contract: '',
    segment: '',
    activity: '',
  },
};
const TEMP: LucAssociate = {
  tbId: 'tb-temp',
  name: 'TEMP-3',
  label: 'OUTBACK TEMP',
  deviceProfile: 'TERMOSTATO',
  domain: 'temperature',
  identifier: 'l-1 ',
  source: 'sibling',
  current: {
    label: 'OUTBACK TEMP',
    floor: 'L1',
    identifier: 'l-1',
    abl: '',
    contract: '',
    segment: '',
    activity: '',
  },
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('campos do ponto', () => {
  it('lucChanges: só os 7 campos de cadastro, offset/limites ficam de fora', () => {
    expect(lucChanges([LABEL, OFFSET, ABL]).map((c) => c.field)).toEqual(['label', 'abl']);
  });

  it('fieldsForAssociate: ABL/contrato/segmento/atividade só para lojas (3F_MEDIDOR / HIDROMETRO)', () => {
    expect(fieldsForAssociate(HID, [LABEL, ABL, ID]).map((c) => c.field)).toEqual([
      'label',
      'abl',
      'identifier',
    ]);
    expect(fieldsForAssociate(TEMP, [LABEL, ABL, ID]).map((c) => c.field)).toEqual(['label', 'identifier']);
    expect(applicableAssociates([HID, TEMP], [ABL]).map((a) => a.tbId)).toEqual(['tb-hid']);
    expect(applicableAssociates([TEMP], [OFFSET])).toEqual([]);
  });

  it('domainLabel: domínio do painel, senão pelo perfil, senão o próprio perfil', () => {
    expect(domainLabel(HID)).toBe('Água');
    expect(domainLabel({ tbId: 'x', deviceProfile: '3F_MEDIDOR' })).toBe('Energia');
    expect(domainLabel({ tbId: 'x', deviceProfile: 'TERMOSTATO' })).toBe('Temperatura');
    expect(domainLabel({ tbId: 'x', deviceProfile: 'CHILLER' })).toBe('CHILLER');
    expect(domainLabel({ tbId: 'x' })).toBe('');
  });
});

describe('resolução dos associados', () => {
  it('mergeAssociates: união irmão + gêmeo, de-dup por TB id, sem o aberto; gêmeo ganha o perfil oposto', () => {
    const out = mergeAssociates({
      deviceId: 'tb-open',
      deviceProfile: '3F_MEDIDOR',
      siblings: [
        { tbId: 'tb-open', name: 'self' },
        { tbId: 'tb-hid', name: 'HID-0017', label: 'Água' },
        { tbId: 'tb-hid', name: 'dup' },
        TEMP,
      ],
      twins: [
        { id: 'tb-hid', name: 'HID-0017', label: 'Água', attrs: { abl: '90' } },
        { id: 'tb-hid2', name: 'HID-0018', label: 'Água 2', attrs: { abl: '80' } },
        { id: 'tb-open', name: 'self', label: '', attrs: {} },
      ],
    });
    expect(out.map((a) => [a.tbId, a.source])).toEqual([
      ['tb-hid', 'both'],
      ['tb-temp', 'sibling'],
      ['tb-hid2', 'twin'],
    ]);
    expect(out[0]).toMatchObject({ deviceProfile: 'HIDROMETRO', current: { abl: '90' } });
    expect(out[2]).toMatchObject({ deviceProfile: 'HIDROMETRO', domain: 'water', current: { abl: '80' } });
  });

  it('sem identificador → [] sem consultar nada', async () => {
    const findSiblings = vi.fn(async () => [HID]);
    expect(await resolveLucAssociates({ deviceId: 'x', identifier: '  ', findSiblings })).toEqual([]);
    expect(findSiblings).not.toHaveBeenCalled();
  });

  it('LUC com espaços nas pontas → consulta aparada; valores atuais preenchem etiqueta e gcdrDeviceId', async () => {
    const findSiblings = vi.fn(async () => [
      { tbId: 'tb-temp', name: 'TEMP-3', label: 'velho', identifier: 'L-1' },
    ]);
    const out = await resolveLucAssociates({
      deviceId: 'tb-open',
      identifier: ' L-1 ',
      findSiblings,
      loadCurrent: async () => ({ label: 'OUTBACK TEMP', floor: 'L1', gcdrDeviceId: 'g-temp' }),
    });
    expect(findSiblings).toHaveBeenCalledWith('L-1');
    expect(out[0]).toMatchObject({
      label: 'OUTBACK TEMP',
      gcdrDeviceId: 'g-temp',
      current: { label: 'OUTBACK TEMP', floor: 'L1', abl: '' },
    });
  });

  it('os dois lados falhando → []; leitura que falha ou estoura o tempo → currentFailed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const boom = async () => {
      throw new Error('boom');
    };
    expect(
      await resolveLucAssociates({ deviceId: 'x', identifier: 'L-1', findSiblings: boom, findTwins: boom })
    ).toEqual([]);

    const out = await resolveLucAssociates({
      deviceId: 'tb-open',
      identifier: 'L-1',
      findSiblings: async () => [{ tbId: 'a' }, { tbId: 'b' }, { tbId: 'c' }],
      loadCurrent: async (id) => {
        if (id === 'a') throw new Error('HTTP 403');
        if (id === 'b') return new Promise(() => {}); // nunca responde
        return null;
      },
      timeoutMs: 20,
    });
    expect(out.map((a) => a.currentFailed)).toEqual([true, true, true]);
  });
});

describe('texto do diálogo', () => {
  it('1 campo, 1 associado: frase do ED-1515, domínio, valor atual e aviso de sobrescrita no singular', () => {
    const { title, message } = buildAssociatesDialog({
      changes: [LABEL],
      identifier: 'L-1',
      associates: [HID],
    });
    expect(title).toBe('Trocar etiqueta');
    expect(message).toContain('Você está trocando a etiqueta de "OUTBACK" para "OUTBACK STEAKHOUSE".');
    expect(message).toContain('Este identificador (LUC "L-1") tem outro dispositivo associado:');
    expect(message).toContain('• OUTBACK ÁGUA – HID-0017 (Água)\n   Etiqueta atual: "OUTBACK ÁGUA"');
    expect(message).toContain(
      'Deseja aplicar a alteração também nesse dispositivo? "Aplicar em todos" sobrescreve o valor atual dele;'
    );
    expect(message).toContain('"Apenas este" grava só no dispositivo aberto.');
  });

  it('vários campos, vários associados: de/para de cada campo, valores atuais, o que não se aplica e o que é só deste', () => {
    const failed: LucAssociate = {
      ...TEMP,
      tbId: 'tb-x',
      name: 'X-1',
      label: 'OUTRO',
      currentFailed: true,
      current: undefined,
    };
    const { title, message } = buildAssociatesDialog({
      changes: [LABEL, FLOOR, ABL, OFFSET],
      identifier: 'L-1',
      associates: [HID, TEMP, failed],
    });
    expect(title).toBe('Confirmar alterações');
    expect(message).toContain('Houve alterações nos seguintes campos:');
    expect(message).toContain('• Etiqueta: "OUTBACK" → "OUTBACK STEAKHOUSE"');
    expect(message).toContain('• ABL: "100" → "120"');
    expect(message).toContain('tem outros 3 dispositivos associados:');
    expect(message).toContain(
      '• OUTBACK ÁGUA – HID-0017 (Água)\n   Etiqueta atual: "OUTBACK ÁGUA" · Andar / Localização atual: "(vazio)" · ABL atual: "90"'
    );
    expect(message).toContain(
      '• OUTBACK TEMP – TEMP-3 (Temperatura)\n   Etiqueta atual: "OUTBACK TEMP" · Andar / Localização atual: "L1"\n   Não recebe: ABL (só lojas)'
    );
    expect(message).toContain('• OUTRO – X-1 (Temperatura)\n   (valor atual não carregado)');
    expect(message).toContain('Offset de temperatura vale só para este dispositivo.');
    expect(message).toContain(
      'Deseja aplicar as alterações também nesses dispositivos? "Aplicar em todos" sobrescreve o valor atual deles;'
    );
  });

  it('troca de identificador: entra como mais um campo, sem repetir o "valor atual" (é o mesmo LUC)', () => {
    const { message } = buildAssociatesDialog({ changes: [ID], identifier: 'L-1', associates: [HID] });
    expect(message).toContain('Você está trocando o identificador de "L-1" para "L-2".');
    expect(message).not.toContain('atual:');
  });
});

describe('as três escolhas', () => {
  it('botões Cancelar / Apenas este / Aplicar em todos; foco em "Apenas este"', async () => {
    const openDialog = vi.fn(async () => 'one');
    expect(
      await confirmAssociatesChange({ changes: [LABEL], identifier: 'L-1', associates: [HID], openDialog })
    ).toBe('one');
    const params = openDialog.mock.calls[0][0] as any;
    expect(params.buttons.map((b: any) => b.label)).toEqual([LUC_BTN_CANCEL, LUC_BTN_ONE, LUC_BTN_ALL]);
    expect(params.buttons.find((b: any) => b.autoFocus).label).toBe(LUC_BTN_ONE);
  });

  it.each([
    ['all', 'all'],
    ['cancel', 'cancel'],
    [null, 'cancel'], // Esc / × / backdrop
    ['qualquer', 'cancel'],
  ])('dialog → %s ⇒ %s', async (answer, expected) => {
    const openDialog = vi.fn(async () => answer as string | null);
    expect(
      await confirmAssociatesChange({ changes: [LABEL], identifier: 'L-1', associates: [HID], openDialog })
    ).toBe(expected);
  });

  it('diálogo real: Esc cancela', async () => {
    const pending = confirmAssociatesChange({ changes: [LABEL], identifier: 'L-1', associates: [HID] });
    await new Promise((r) => setTimeout(r, 0));
    expect(document.querySelector('.myio-dialog__message')!.textContent).toContain('OUTBACK ÁGUA – HID-0017');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(await pending).toBe('cancel');
  });
});

describe('gravação nos associados', () => {
  const ok = () => ({
    saveLabel: vi.fn(async (_id: string, label: string) => ({ ok: true, written: { label: label.trim() } })),
    saveAttributes: vi.fn(async (_id: string, payload: Record<string, unknown>) => ({
      ok: true,
      written: { ...payload },
    })),
  });

  it('etiqueta pela entidade, o resto num write SERVER_SCOPE; "de" = valor atual de cada um', async () => {
    const io = ok();
    const results = await writeChangesToAssociates({
      associates: [HID, TEMP],
      changes: [LABEL, FLOOR, ABL],
      ...io,
      extra: () => ({ lastUpdatedTime: 123 }),
    });
    expect(io.saveLabel.mock.calls).toEqual([
      ['tb-hid', 'OUTBACK STEAKHOUSE'],
      ['tb-temp', 'OUTBACK STEAKHOUSE'],
    ]);
    expect(io.saveAttributes.mock.calls).toEqual([
      ['tb-hid', { floor: 'L2', abl: '120', lastUpdatedTime: 123 }],
      ['tb-temp', { floor: 'L2', lastUpdatedTime: 123 }],
    ]);
    expect(results[0].written.map((c) => [c.field, c.from, c.to])).toEqual([
      ['label', 'OUTBACK ÁGUA', 'OUTBACK STEAKHOUSE'],
      ['floor', '', 'L2'],
      ['abl', '90', '120'],
    ]);
    expect(results.every((r) => r.failed.length === 0)).toBe(true);
  });

  it('falha parcial sem rollback: um dispositivo falha, o próximo ainda é gravado; leitura falhada → de = null', async () => {
    const io = ok();
    io.saveAttributes.mockImplementationOnce(
      async () =>
        ({
          ok: false,
          failedKeys: ['floor', 'lastUpdatedTime'],
          error: { message: 'HTTP 403' },
        }) as any
    );
    io.saveLabel.mockImplementationOnce(async () => {
      throw new Error('timeout');
    });
    const unknown: LucAssociate = { ...TEMP, currentFailed: true, current: undefined };
    const results = await writeChangesToAssociates({
      associates: [HID, unknown],
      changes: [LABEL, FLOOR],
      ...io,
    });

    expect(results[0]).toMatchObject({ failed: ['label', 'floor'], written: [], error: 'timeout; HTTP 403' });
    expect(results[1].failed).toEqual([]);
    expect(results[1].written.map((c) => c.from)).toEqual([null, null]);
    expect(describeAssociateFailures(results)).toBe(
      'Alteração não aplicada em 1 dispositivo do mesmo LUC: OUTBACK ÁGUA – HID-0017 (Etiqueta, Andar / Localização)'
    );
    expect(describeAssociateFailures([results[1]])).toBe('');
  });

  it('associado que não recebe nenhum campo não é gravado', async () => {
    const io = ok();
    expect(await writeChangesToAssociates({ associates: [TEMP], changes: [ABL], ...io })).toEqual([]);
    expect(io.saveAttributes).not.toHaveBeenCalled();
  });
});

describe('fila GCDR — origem da alteração replicada', () => {
  it('buildDeviceChangesEntry leva `origin` só quando informado', () => {
    const origin = { tbDeviceId: 'tb-open', gcdrDeviceId: 'g-open', label: 'OUTBACK', identifier: 'L-1' };
    const e = buildDeviceChangesEntry({
      gcdrDeviceId: 'g-hid',
      changes: [{ field: 'label', from: 'A', to: 'B' }],
      origin,
      batchId: 'b-1',
    });
    expect(e.body).toMatchObject({ origin, batchId: 'b-1' });
    expect(
      buildDeviceChangesEntry({ gcdrDeviceId: 'g', changes: [{ field: 'label', from: 'A', to: 'B' }] }).body
    ).not.toHaveProperty('origin');
  });
});
