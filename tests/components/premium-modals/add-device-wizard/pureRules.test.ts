// RFC-0244 — regras puras: roteamento da central, nomes, Modbus, classificação, reducer.
import { describe, expect, it } from 'vitest';
import {
  modbusAddressFor,
  skippedSlaveWarning,
  MAX_SLAVE_ID,
  MODBUS_ADDR_LOW_CEIL,
  MODBUS_ADDR_HIGH_FIRST,
  MODBUS_ADDR_HIGH_SECOND,
  MODBUS_MAX_SLAVE_ID,
  GCDR_MAX_SLAVE_ID,
  allocateSlaveIds,
  assetNameFor,
  buildOperation,
  classifyLookup,
  classifyTransport,
  deriveItemStatus,
  deviceNameFor,
  diffPlans,
  dotStates,
  emptyItemJournal,
  identifierError,
  initialWizardState,
  isTechnicalAsset,
  isValidNamePrefix,
  itemHasEffects,
  nextNameSuffix,
  pickCentral,
  preliminaryRows,
  replannableItemKeys,
  resolveResourceState,
  validateAddresses,
  validateItem,
  wizardReducer,
} from '../../../../src/components/premium-modals/add-device-wizard';
import type {
  AddDeviceBatchPlan,
  AddDeviceWizardContext,
  WizardAction,
  WizardCentral,
  WizardState,
} from '../../../../src/components/premium-modals/add-device-wizard';
import { applyCustomerPrefix, assetLocalToken, typePrefixFor } from '../../../../src/utils/naming/deviceNaming';

const central = (id: string, role: WizardCentral['role'] = null): WizardCentral => ({ id, name: `Central ${id}`, deviceCount: 1, role });

describe('pickCentral — precedência (rev. 2)', () => {
  it('0 centrais ⇒ blocker', () => {
    expect(pickCentral({ group: 'lojas', centrals: [] })).toEqual({ kind: 'blocker', message: 'Nenhuma central do customer no GCDR.' });
  });
  it('exatamente 1 central (qualquer papel, inclusive nenhum) ⇒ automática', () => {
    for (const role of [null, 'entrada', 'lojas'] as const) {
      const r = pickCentral({ group: 'lojas', centrals: [central('a', role)] });
      expect(r).toMatchObject({ kind: 'auto', reason: 'single' });
    }
  });
  it('≥2 e exatamente uma com papel lojas ⇒ essa', () => {
    const r = pickCentral({ group: 'lojas', centrals: [central('a', 'entrada'), central('b', 'lojas'), central('c')] });
    expect(r).toMatchObject({ kind: 'auto', reason: 'role', central: { id: 'b' } });
  });
  it('entrada + sem papel ⇒ escolha explícita (nunca por eliminação)', () => {
    expect(pickCentral({ group: 'lojas', centrals: [central('a', 'entrada'), central('b')] }).kind).toBe('choose');
  });
  it('várias lojas, nenhuma lojas, todas sem papel ⇒ escolha explícita', () => {
    expect(pickCentral({ group: 'lojas', centrals: [central('a', 'lojas'), central('b', 'lojas')] }).kind).toBe('choose');
    expect(pickCentral({ group: 'lojas', centrals: [central('a', 'entrada'), central('b', 'entrada')] }).kind).toBe('choose');
    expect(pickCentral({ group: 'lojas', centrals: [central('a'), central('b')] }).kind).toBe('choose');
  });
});

describe('naming', () => {
  it('porta do Pre-Setup: typePrefixFor, applyCustomerPrefix, assetLocalToken', () => {
    expect(typePrefixFor('3F_MEDIDOR')).toBe('3F');
    expect(typePrefixFor('DESCONHECIDO')).toBe('DEV.');
    expect(applyCustomerPrefix('SMG', 'L501')).toBe('SMG_L501');
    expect(applyCustomerPrefix('', 'L501')).toBe('L501');
    expect(assetLocalToken('ASSET QGBT ADM Iluminação')).toBe('QGBT_ADM_Iluminacao');
  });
  it('prefixo: ^[A-Z0-9]{2,10}$', () => {
    expect(isValidNamePrefix('SMG')).toBe(true);
    expect(isValidNamePrefix('HBSMG')).toBe(true);
    expect(isValidNamePrefix('S')).toBe(false);
    expect(isValidNamePrefix('smg')).toBe(false);
    expect(isValidNamePrefix('SMG_1')).toBe(false);
    expect(isValidNamePrefix('ABCDEFGHIJK')).toBe(false);
    expect(isValidNamePrefix(null)).toBe(false);
  });
  it('com prefixo: "3F <PREFIX>_<IDENTIFIER>"; asset novo: "<PREFIX>_<IDENTIFIER>"', () => {
    expect(deviceNameFor({ namePrefix: 'SMG', identifier: 'l501', asset: { mode: 'new', name: 'SMG_L501' } })).toEqual({ base: '3F SMG_L501', origin: 'prefix' });
    expect(assetNameFor('SMG', 'l501')).toBe('SMG_L501');
  });
  it('sem prefixo (asset existente): token do asset, sem acentos, maiúsculas', () => {
    expect(deviceNameFor({ namePrefix: null, identifier: 'L112', asset: { mode: 'existing', name: 'Loja 112 Outback' } })).toEqual({
      base: '3F LOJA_112_OUTBACK',
      origin: 'assetToken',
    });
    expect(deviceNameFor({ namePrefix: null, identifier: 'L1', asset: { mode: 'new', name: '' } })).toBeNull();
  });
  it('sufixo _n: colisão no tenant e dentro do lote (Outback ⇒ _2, _3, _4)', () => {
    const taken = ['3F SMG_L501'];
    const names: string[] = [];
    for (let i = 0; i < 3; i++) {
      const n = nextNameSuffix('3F SMG_L501', [...taken, ...names]);
      names.push(n);
    }
    expect(names).toEqual(['3F SMG_L501_2', '3F SMG_L501_3', '3F SMG_L501_4']);
    expect(nextNameSuffix('3F SMG_L900', taken)).toBe('3F SMG_L900');
    expect(nextNameSuffix('3F SMG_L501', ['3f smg_l501 ', '3F SMG_L501_2'])).toBe('3F SMG_L501_3');
  });
  it('identificador: obrigatório, máx. 20, maiúsculas e . _ - /', () => {
    expect(identifierError('')).toMatch(/Informe/);
    expect(identifierError('L501')).toBeNull();
    expect(identifierError('L-5.01/A_B')).toBeNull();
    expect(identifierError('_L501')).toMatch(/maiúsculas/);
    expect(identifierError('A'.repeat(21))).toMatch(/máximo 20/);
  });
  it('assets técnicos ficam fora da lista', () => {
    expect(isTechnicalAsset('DevicesSemAssetShopping')).toBe(true);
    expect(isTechnicalAsset('ASSET_STB_DEVICES_MANUAIS')).toBe(true);
    expect(isTechnicalAsset('Gateway Central 1')).toBe(true);
    expect(isTechnicalAsset('SMG_L501')).toBe(false);
  });
});

describe('Modbus', () => {
  it('constantes da regra: teto 253, addr_high 248 e 249, limite = 2 × teto', () => {
    expect(MODBUS_ADDR_LOW_CEIL).toBe(253);
    expect([MODBUS_ADDR_HIGH_FIRST, MODBUS_ADDR_HIGH_SECOND]).toEqual([248, 249]);
    expect(MODBUS_MAX_SLAVE_ID).toBe(2 * MODBUS_ADDR_LOW_CEIL);
    expect(GCDR_MAX_SLAVE_ID).toBe(999);
    // o que vier primeiro: a regra de endereço (506) ou o DTO do GCDR (999)
    expect(MAX_SLAVE_ID).toBe(Math.min(MODBUS_MAX_SLAVE_ID, GCDR_MAX_SLAVE_ID));
    expect(MAX_SLAVE_ID).toBe(506);
  });
  it('slaveId → endereço: primeiro bloco em 248, de 1 até o teto', () => {
    expect(modbusAddressFor(1)).toEqual({ addrLow: 1, addrHigh: 248 });
    expect(modbusAddressFor(17)).toEqual({ addrLow: 17, addrHigh: 248 });
    expect(modbusAddressFor(253)).toEqual({ addrLow: 253, addrHigh: 248 });
  });
  it('depois do teto o addr_low recomeça em 1 com addr_high 249 e o slaveId segue contando', () => {
    expect(modbusAddressFor(254)).toEqual({ addrLow: 1, addrHigh: 249 });
    expect(modbusAddressFor(323)).toEqual({ addrLow: 70, addrHigh: 249 });
    expect(modbusAddressFor(506)).toEqual({ addrLow: 253, addrHigh: 249 });
  });
  it('é a fórmula do Pre-Setup: ((id - 1) % 253) + 1 e 248 + floor((id - 1) / 253), até 506', () => {
    for (let id = 1; id <= MAX_SLAVE_ID; id++) {
      expect(modbusAddressFor(id)).toEqual({ addrLow: ((id - 1) % 253) + 1, addrHigh: 248 + Math.floor((id - 1) / 253) });
    }
  });
  it('além de 2 × teto (ou slaveId inválido) não há endereço: capacidade esgotada', () => {
    expect(modbusAddressFor(507)).toBeNull();
    expect(modbusAddressFor(999)).toBeNull();
    expect(modbusAddressFor(0)).toBeNull();
    expect(modbusAddressFor(-3)).toBeNull();
    expect(modbusAddressFor(1.5)).toBeNull();
    expect(modbusAddressFor(Number.NaN)).toBeNull();
  });
  it('todo slaveId válido tem um par único (nenhuma colisão entre 1 e o limite)', () => {
    const seen = new Set<string>();
    for (let id = 1; id <= MAX_SLAVE_ID; id++) {
      const a = modbusAddressFor(id)!;
      expect(a.addrLow).toBeGreaterThanOrEqual(1);
      expect(a.addrLow).toBeLessThanOrEqual(MODBUS_ADDR_LOW_CEIL);
      seen.add(`${a.addrLow}/${a.addrHigh}`);
    }
    expect(seen.size).toBe(MAX_SLAVE_ID);
  });
  it('par calculado já usado na central (slave fora da regra) ou repetido no lote ⇒ blocker do plano', () => {
    const slaves = { c: [{ id: 5, name: 'X', addr_low: 17, addr_high: 248 }] };
    const blockers = validateAddresses(
      [
        { itemKey: 'a', centralId: 'c', slaveId: 17, addrLow: 17, addrHigh: 248 },
        { itemKey: 'b', centralId: 'c', slaveId: 18, addrLow: 18, addrHigh: 248 },
        { itemKey: 'd', centralId: 'c', slaveId: 18, addrLow: 18, addrHigh: 248 },
      ],
      slaves
    );
    expect(blockers.find((b) => b.itemKey === 'a')?.message).toMatch(/já é usado na central por "X"/);
    expect(blockers.find((b) => b.itemKey === 'd')?.message).toMatch(/repetido no lote/);
    expect(blockers.some((b) => b.itemKey === 'b')).toBe(false);
    // não é algo que o operador corrige digitando: não aponta campo e não é "fixable"
    expect(blockers.every((b) => b.kind === 'capacity' && b.field === undefined)).toBe(true);
  });
  it('slaveId = max + 1 … + N; capacidade (506) com o ÚLTIMO item excedendo', () => {
    expect(allocateSlaveIds([322, 10, 5], 3)).toEqual({ ids: [323, 324, 325], overflowIndex: -1, max: 322, skipped: [] });
    expect(allocateSlaveIds([504], 3)).toEqual({ ids: [505, 506], overflowIndex: 2, max: 504, skipped: [] });
  });
  it('par calculado em uso na central (slave fora da fórmula / virtual) ⇒ pula para o próximo slaveId livre', () => {
    const slaves = [
      { id: 40, name: 'Medidor antigo', addr_low: 71, addr_high: 249 }, // par do slaveId 324
      { id: 200, name: 'MQTT Sync', addr_low: 72, addr_high: 249 }, // par do slaveId 325 (slave virtual)
    ];
    const alloc = allocateSlaveIds([322, 40, 200], 3, slaves);
    expect(alloc.ids).toEqual([323, 326, 327]);
    expect(alloc.overflowIndex).toBe(-1);
    expect(alloc.skipped).toEqual([
      { slaveId: 324, addrLow: 71, addrHigh: 249, takenBy: 'Medidor antigo' },
      { slaveId: 325, addrLow: 72, addrHigh: 249, takenBy: 'MQTT Sync' },
    ]);
    expect(skippedSlaveWarning('Central X', alloc.skipped)).toMatch(/324 \(71\/249, em uso por "Medidor antigo"\), 325 \(72\/249/);
    expect(skippedSlaveWarning('Central X', [])).toBeNull();
    // os pares alocados nunca colidem com a central
    expect(validateAddresses(alloc.ids.map((id) => ({ itemKey: String(id), centralId: 'c', slaveId: id, ...modbusAddressFor(id)! })), { c: slaves })).toEqual([]);
  });
  it('nenhum slaveId ≤ 506 com par livre ⇒ capacidade (o pulo não passa do limite)', () => {
    const slaves = [
      { id: 9, name: 'A', addr_low: 252, addr_high: 249 }, // par do 505
      { id: 8, name: 'B', addr_low: 253, addr_high: 249 }, // par do 506
    ];
    const alloc = allocateSlaveIds([504], 1, slaves);
    expect(alloc.ids).toEqual([]);
    expect(alloc.overflowIndex).toBe(0);
    expect(alloc.skipped.map((s) => s.slaveId)).toEqual([505, 506]);
    expect(allocateSlaveIds([], 1).ids).toEqual([1]);
  });
});

describe('classificação', () => {
  it('transporte: 2xx / 4xx / 409 / 408 / 5xx / rede', () => {
    expect(classifyTransport({ status: 200, bodyParseable: true })).toBe('success');
    expect(classifyTransport({ status: 200, emptyBodyExpected: true })).toBe('success');
    expect(classifyTransport({ status: 201, bodyParseable: false })).toBe('lost');
    expect(classifyTransport({ status: 400, bodyParseable: true })).toBe('rejected');
    expect(classifyTransport({ status: 422, bodyParseable: true })).toBe('rejected');
    expect(classifyTransport({ status: 409, bodyParseable: true })).toBe('conflict');
    expect(classifyTransport({ status: 408, bodyParseable: true })).toBe('lost');
    for (const status of [500, 502, 503, 504]) expect(classifyTransport({ status })).toBe('lost');
    expect(classifyTransport({ networkError: true })).toBe('lost');
    expect(classifyTransport({ timeout: true })).toBe('lost');
    expect(classifyTransport({ aborted: true, status: 200, bodyParseable: true })).toBe('lost');
    expect(classifyTransport({})).toBe('lost');
  });
  it('ResourceState: created / absent / owned / conflicting / inconclusive', () => {
    expect(resolveResourceState('success')).toBe('created');
    expect(resolveResourceState('rejected')).toBe('absent');
    expect(resolveResourceState('lost')).toBe('inconclusive');
    expect(resolveResourceState('lost', { ok: true, found: false })).toBe('absent');
    expect(resolveResourceState('lost', { ok: true, found: true, markerMatches: true, customerMatches: true })).toBe('owned');
    expect(resolveResourceState('conflict', { ok: true, found: true, markerMatches: false, customerMatches: true })).toBe('conflicting');
    expect(resolveResourceState('lost', { ok: true, found: true, markerMatches: true, customerMatches: false })).toBe('conflicting');
    expect(resolveResourceState('lost', { ok: false })).toBe('inconclusive');
    expect(classifyLookup({ ok: true, found: true, ambiguous: true })).toBe('inconclusive');
  });
  it('status do item e "efeito externo"', () => {
    const j = emptyItemJournal();
    expect(deriveItemStatus(j)).toBe('planned');
    expect(itemHasEffects(j)).toBe(false);
    j.gcdr.state = 'inconclusive';
    expect(deriveItemStatus(j)).toBe('pending-reconciliation');
    expect(itemHasEffects(j)).toBe(true);
    j.gcdr.state = 'created';
    expect(deriveItemStatus(j)).toBe('in-progress');
    j.ingestion.state = 'owned';
    j.tb = { state: 'created', completion: 'attrs' };
    j.central.state = 'created';
    expect(deriveItemStatus(j)).toBe('in-progress');
    j.tb.completion = 'done';
    expect(deriveItemStatus(j)).toBe('done');
    j.central.state = 'conflicting';
    expect(deriveItemStatus(j)).toBe('conflict');
  });
});

// ── reducer ───────────────────────────────────────────────────────────────────

const CTX: AddDeviceWizardContext = {
  customerTB_ID: 'fake-cust-tb-1',
  gcdrCustomerId: 'fake-cust-gcdr-1',
  customerName: 'Shopping Fictício',
  namePrefix: 'SMG',
  centrals: [{ id: 'c1', name: 'Central Única', deviceCount: 10, role: null, maxSlaveId: 322 }],
  assets: [
    { tbId: 'a1', name: 'SMG_L501', identifierCandidates: [{ value: 'L501', origin: 'devices', count: 1 }, { value: 'L501', origin: 'assetName' }], deviceCount: 1, deviceNames: ['3F SMG_L501'] },
    { tbId: 'a2', name: 'SMG_DUPLA', identifierCandidates: [{ value: 'L10', origin: 'devices', count: 1 }, { value: 'L501', origin: 'luc' }], deviceCount: 2 },
    { tbId: 'a3', name: 'Loja 112 Outback', identifierCandidates: [], deviceCount: 0 },
    { tbId: 'a4', name: 'DevicesSemAssetX', identifierCandidates: [], deviceCount: 0 },
  ],
};

function run(actions: WizardAction[], context: AddDeviceWizardContext = CTX): WizardState {
  let s = wizardReducer(initialWizardState(), { type: 'CONTEXT_LOADED', context, hasRecords: false, draftId: 'draft-1' });
  actions.forEach((a) => (s = wizardReducer(s, a)));
  return s;
}

describe('wizardReducer', () => {
  it('lote aceita N de 2 a 20', () => {
    for (const n of [1, 21, 2.5]) {
      const s = run([{ type: 'SET_MODE', mode: 'batch' }, { type: 'SET_QUANTITY', quantity: n }, { type: 'NEXT' }]);
      expect(s.phase).toBe('mode');
      expect(s.errors.quantity).toMatch(/2 a 20/);
    }
    for (const n of [2, 20]) {
      const s = run([{ type: 'SET_MODE', mode: 'batch' }, { type: 'SET_QUANTITY', quantity: n }, { type: 'NEXT' }]);
      expect(s.items).toHaveLength(n);
      expect(s.phase).toBe('asset');
    }
  });

  it('central única ⇒ etapa pulada, ponto "done" com o nome no tooltip', () => {
    const s = run([{ type: 'NEXT', itemKeys: ['k1'] }]);
    expect(s.phase).toBe('asset');
    expect(s.items[0].centralId).toBe('c1');
    const dots = dotStates(s);
    expect(dots.map((d) => d.label)).toEqual(['Modo', 'Central', 'Asset', 'Dados', 'Revisão']);
    expect(dots[1]).toMatchObject({ state: 'done', tooltip: 'Central definida automaticamente: Central Única' });
    expect(dots[2].state).toBe('active');
  });

  it('entrada + sem papel ⇒ etapa Central obrigatória; 0 centrais ⇒ bloqueio', () => {
    const two = { ...CTX, centrals: [{ id: 'e', name: 'Entrada', deviceCount: 2, role: 'entrada' as const }, { id: 'x', name: 'Sem papel', deviceCount: 9, role: null }] };
    let s = run([{ type: 'NEXT', itemKeys: ['k1'] }], two);
    expect(s.phase).toBe('central');
    s = wizardReducer(s, { type: 'NEXT' });
    expect(s.errors.central).toBe('Escolha a central.');
    s = wizardReducer(wizardReducer(s, { type: 'SET_CENTRAL', centralId: 'x' }), { type: 'NEXT' });
    expect(s.phase).toBe('asset');
    expect(run([], { ...CTX, centrals: [] })).toMatchObject({ phase: 'fatal', fatal: 'Nenhuma central do customer no GCDR.' });
  });

  it('asset com 1 candidato distinto ⇒ identificador travado; vários ⇒ escolha sem texto livre', () => {
    let s = run([{ type: 'NEXT', itemKeys: ['k1'] }, { type: 'SELECT_ASSET', tbId: 'a1' }]);
    expect(s.items[0]).toMatchObject({ identifier: 'L501', identifierOrigin: 'devices', asset: { mode: 'existing', tbId: 'a1' } });
    s = wizardReducer(s, { type: 'NEXT' });
    s = wizardReducer(s, { type: 'SET_FIELD', field: 'identifier', value: 'OUTRO' });
    expect(s.items[0].identifier).toBe('L501');

    s = run([{ type: 'NEXT', itemKeys: ['k1'] }, { type: 'SELECT_ASSET', tbId: 'a2' }, { type: 'NEXT' }]);
    expect(s.phase).toBe('data');
    expect(s.items[0].identifier).toBe('');
    s = wizardReducer(s, { type: 'SET_FIELD', field: 'identifier', value: 'LIVRE' });
    expect(validateItem(s, 0).identifier).toMatch(/Escolha um dos identificadores/);
    s = wizardReducer(s, { type: 'SET_FIELD', field: 'identifier', value: 'L10' });
    expect(validateItem(s, 0).identifier).toBeUndefined();
    expect(s.items[0].identifierOrigin).toBe('devices');
  });

  it('identificador que já é o LUC de OUTRO asset pede reconfirmação', () => {
    let s = run([{ type: 'NEXT', itemKeys: ['k1'] }, { type: 'SELECT_ASSET', tbId: 'a2' }, { type: 'NEXT' }, { type: 'SET_FIELD', field: 'identifier', value: 'L501' }]);
    expect(validateItem(s, 0).identifierConfirmed).toMatch(/Confirmo que o LUC desta loja é L501/);
    s = wizardReducer(s, { type: 'SET_FIELD', field: 'identifierConfirmed', value: true });
    expect(validateItem(s, 0).identifierConfirmed).toBeUndefined();
  });

  it('asset legado sem candidato ⇒ identificador digitado + reconfirmação', () => {
    let s = run([{ type: 'NEXT', itemKeys: ['k1'] }, { type: 'SELECT_ASSET', tbId: 'a3' }, { type: 'NEXT' }]);
    expect(validateItem(s, 0).identifier).toMatch(/Informe o identificador/);
    s = wizardReducer(s, { type: 'SET_FIELD', field: 'identifier', value: 'l112' });
    expect(s.items[0]).toMatchObject({ identifier: 'L112', identifierOrigin: 'typed' });
    expect(validateItem(s, 0).identifierConfirmed).toBeDefined();
    s = wizardReducer(s, { type: 'SET_FIELD', field: 'identifierConfirmed', value: true });
    expect(validateItem(s, 0).identifierConfirmed).toBeUndefined();
  });

  it('asset novo: chip <PREFIX>_<IDENTIFIER> e nome preliminar "3F SMG_L777"', () => {
    const s = run([{ type: 'NEXT', itemKeys: ['k1'] }, { type: 'SET_ASSET_TAB', tab: 'new' }, { type: 'SET_FIELD', field: 'identifier', value: 'l777' }]);
    expect(s.items[0].asset).toEqual({ mode: 'new', name: 'SMG_L777' });
    expect(preliminaryRows(s)[0]).toMatchObject({ name: '3F SMG_L777', nameOrigin: 'prefix', slaveId: 323 });
  });

  it('asset novo com nome que já existe no cliente ⇒ erro que oferece o existente', () => {
    const s = run([{ type: 'NEXT', itemKeys: ['k1'] }, { type: 'SET_ASSET_TAB', tab: 'new' }, { type: 'SET_FIELD', field: 'identifier', value: 'L501' }, { type: 'NEXT' }]);
    expect(s.phase).toBe('asset');
    expect(s.errors.asset).toMatch(/SMG_L501 já existe neste cliente/);
  });

  it('sem namePrefix: "Novo asset" exige prefixo digitado válido; origem "typed"', () => {
    const ctx = { ...CTX, namePrefix: null };
    let s = run([{ type: 'NEXT', itemKeys: ['k1'] }, { type: 'SET_ASSET_TAB', tab: 'new' }, { type: 'SET_FIELD', field: 'identifier', value: 'L9' }, { type: 'NEXT' }], ctx);
    expect(s.phase).toBe('asset');
    expect(s.errors.prefix).toBeDefined();
    s = wizardReducer(s, { type: 'SET_TYPED_PREFIX', value: 'x' });
    expect(wizardReducer(s, { type: 'NEXT' }).errors.prefix).toMatch(/2 a 10/);
    s = wizardReducer(wizardReducer(s, { type: 'SET_TYPED_PREFIX', value: 'abc' }), { type: 'NEXT' });
    expect(s.phase).toBe('data');
    expect(s.items[0].asset).toEqual({ mode: 'new', name: 'ABC_L9' });
    expect(preliminaryRows(s)[0].name).toBe('3F ABC_L9');
    // asset existente continua funcionando sem prefixo: nome pelo token do asset
    const t = run([{ type: 'NEXT', itemKeys: ['k1'] }, { type: 'SELECT_ASSET', tbId: 'a3' }, { type: 'NEXT' }, { type: 'SET_FIELD', field: 'identifier', value: 'L112' }], ctx);
    expect(preliminaryRows(t)[0]).toMatchObject({ name: '3F LOJA_112_OUTBACK', nameOrigin: 'assetToken' });
  });

  it('"Mesmo asset para todos" pergunta o asset uma vez; preliminar _2, _3, _4', () => {
    let s = run([
      { type: 'SET_MODE', mode: 'batch' },
      { type: 'SET_QUANTITY', quantity: 3 },
      { type: 'SET_SAME_ASSET', value: true },
      { type: 'NEXT', itemKeys: ['k1', 'k2', 'k3'] },
      { type: 'SELECT_ASSET', tbId: 'a1' },
      { type: 'NEXT' },
    ]);
    expect(s.phase).toBe('data');
    for (let i = 0; i < 3; i++) {
      expect(s.cursor).toBe(i);
      expect(s.phase).toBe('data'); // itens 2 e 3 não passam pela etapa Asset
      s = wizardReducer(s, { type: 'SET_FIELD', field: 'label', value: `loja ${i}` });
      s = wizardReducer(s, { type: 'NEXT' });
    }
    expect(s.phase).toBe('review');
    expect(s.items.map((i) => i.itemKey)).toEqual(['k1', 'k2', 'k3']);
    expect(s.items.map((i) => i.label)).toEqual(['LOJA 0', 'LOJA 1', 'LOJA 2']);
    expect(s.items.every((i) => i.asset?.mode === 'existing' && i.identifier === 'L501')).toBe(true);
    expect(preliminaryRows(s).map((r) => r.name)).toEqual(['3F SMG_L501_2', '3F SMG_L501_3', '3F SMG_L501_4']);
    expect(preliminaryRows(s).map((r) => r.slaveId)).toEqual([323, 324, 325]);
    // o endereço preliminar é derivado do slaveId — nunca digitado
    expect(preliminaryRows(s).map((r) => r.address)).toEqual([{ addrLow: 70, addrHigh: 249 }, { addrLow: 71, addrHigh: 249 }, { addrLow: 72, addrHigh: 249 }]);
    expect(s.items.every((i) => !('addrLow' in i) && !('addrHigh' in i))).toBe(true);
  });

  it('dois itens novos com o mesmo identificador pedem "usar o mesmo asset"', () => {
    let s = run([
      { type: 'SET_MODE', mode: 'batch' },
      { type: 'SET_QUANTITY', quantity: 2 },
      { type: 'NEXT', itemKeys: ['k1', 'k2'] },
      { type: 'SET_ASSET_TAB', tab: 'new' },
      { type: 'SET_FIELD', field: 'identifier', value: 'L800' },
      { type: 'NEXT' },
      { type: 'SET_FIELD', field: 'label', value: 'A' },
      { type: 'NEXT' },
      { type: 'SET_ASSET_TAB', tab: 'new' },
      { type: 'SET_FIELD', field: 'identifier', value: 'L800' },
      { type: 'NEXT' },
    ]);
    expect(s.cursor).toBe(1);
    expect(s.phase).toBe('asset');
    expect(s.errors.sharedNewAsset).toMatch(/Usar o mesmo asset para os dois\?/);
    s = wizardReducer(wizardReducer(s, { type: 'SET_FIELD', field: 'sharedNewAssetConfirmed', value: true }), { type: 'NEXT' });
    expect(s.phase).toBe('data');
  });

  it('bloqueio corrigível volta à Revisão; de infraestrutura/capacidade vira rascunho salvo', () => {
    const base: AddDeviceBatchPlan = {
      draftId: 'd', ok: false, customerTB_ID: 'x', gcdrCustomerId: 'y', customerName: 'z', blockers: [], warnings: [], items: [], assetsToCreate: [], centrals: [], namePrefix: 'SMG', namePrefixOrigin: 'gcdr',
    };
    let s = run([{ type: 'NEXT', itemKeys: ['k1'] }]);
    s = { ...s, phase: 'validating' };
    const fix = wizardReducer(s, { type: 'PLAN_RESULT', plan: { ...base, blockers: [{ kind: 'fixable', itemKey: 'k1', message: 'endereço' }] } });
    expect(fix.phase).toBe('review');
    expect(fix.blockers).toHaveLength(1);
    const infra = wizardReducer(s, { type: 'PLAN_RESULT', plan: { ...base, blockers: [{ kind: 'infrastructure', message: 'Central SMG-LOJAS offline' }] } });
    expect(infra.phase).toBe('draft-saved');
    expect(infra.message).toBe('Nada foi gravado. Rascunho salvo — tente de novo quando a central estiver online.');
    expect(infra.lastReasons).toEqual(['Central SMG-LOJAS offline']);
    expect(wizardReducer(s, { type: 'PLAN_RESULT', plan: { ...base, blockers: [{ kind: 'capacity', message: 'cheio' }] } }).phase).toBe('draft-saved');
  });

  it('mudar endereço ou slaveId já mostrado é destacado no novo plano (AC-20)', () => {
    const shown = [{ itemKey: 'a', addrLow: 17, addrHigh: 248, slaveId: 323, name: 'N1' }, { itemKey: 'b', addrLow: 18, addrHigh: 248, slaveId: 324, name: 'N2' }];
    expect(diffPlans(null, shown)).toEqual({});
    expect(diffPlans(shown, shown)).toEqual({});
    expect(
      diffPlans(shown, [{ itemKey: 'a', addrLow: 19, addrHigh: 248, slaveId: 323, name: 'N1' }, { itemKey: 'b', addrLow: 18, addrHigh: 248, slaveId: 330, name: 'N2' }])
    ).toEqual({ a: { addrLow: 17 }, b: { slaveId: 324 } });
  });

  it('buildOperation congela o plano com batchId e diário zerado; só itens sem efeito são replanejáveis', () => {
    const plan: AddDeviceBatchPlan = {
      draftId: 'd', ok: true, customerTB_ID: 'tb', gcdrCustomerId: 'g', customerName: 'Shopping', blockers: [], warnings: [],
      items: ['a', 'b'].map((k, i) => ({
        itemKey: k, name: `3F SMG_L501_${i + 2}`, label: 'L', identifier: 'L501', identifierOrigin: 'devices' as const, deviceProfile: '3F_MEDIDOR' as const,
        asset: { mode: 'existing' as const, name: 'SMG_L501', tbId: 'a1' }, centralId: 'c1', slaveId: 323 + i, addrLow: 17 + i, addrHigh: 248, ingestionId: `ing-${k}`,
      })),
      assetsToCreate: [{ name: 'SMG_NOVO', systems: ['tb', 'gcdr', 'ingestion'] }],
      centrals: [{ id: 'c1', name: 'Central', online: true, mqtt: 'enable' }], namePrefix: 'SMG', namePrefixOrigin: 'gcdr',
    };
    const op = buildOperation(plan, 'batch-9', '2026-12-12T10:00:00.000Z');
    expect(op.plan.every((p) => p.batchId === 'batch-9')).toBe(true);
    expect(op.items.a.status).toBe('planned');
    expect(op.centrals.c1.mqtt).toEqual({ initial: 'enable', pausedByUs: false, restoreRequired: false });
    expect(Object.keys(op.assets)).toEqual(['SMG_NOVO']);
    expect(op.announced).toEqual([]);
    op.items.a.gcdr.state = 'created';
    expect(replannableItemKeys(op)).toEqual(['b']);
  });
});
