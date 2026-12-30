// RFC-0245: Customer 3D — modelo puro (planta × cadastro GCDR) e leitura de páginas
import { describe, it, expect } from 'vitest';
import {
  aggregateStatus,
  buildCustomer3DModel,
  parseAssetCode,
  parsePlanCode,
} from '../../../src/components/customer-3d/customer3dModel';
import { extractPage } from '../../../src/components/customer-3d/gcdrFetch';
import type { Customer3DGcdrAsset, Customer3DGcdrDevice, Customer3DLayout } from '../../../src/components/customer-3d/types';

const asset = (id: string, name: string): Customer3DGcdrAsset => ({ id, name, displayName: name });
const device = (id: string, assetId: string, status: string, label = 'LOJA X'): Customer3DGcdrDevice => ({
  id,
  assetId,
  name: id,
  displayName: id,
  label,
  connectivityStatus: status,
});

const square: [number, number][] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
const layout: Customer3DLayout = {
  name: 't',
  source: 't',
  pxPerM: 1,
  bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
  floors: [{ id: 'L1', name: 'L1', hasUnits: true }],
  units: ['101A', '107B', '107C', 'Q105', 'Q105A', '103H'].map((code) => ({
    code,
    floor: 'L1',
    kind: code.startsWith('Q') ? ('KIOSK' as const) : ('UNIT' as const),
    category: 'SATELLITE' as const,
    areaM2: 10,
    approximate: false,
    polygon: square,
  })),
};

describe('parseAssetCode', () => {
  it('lê código, quiosque e piso do nome do asset', () => {
    expect(parseAssetCode('SCMS101A_L1')).toEqual({ kiosk: false, number: '101', letters: 'A', floor: 'L1' });
    expect(parseAssetCode('SCMSQ105_L1')).toEqual({ kiosk: true, number: '105', letters: '', floor: 'L1' });
    expect(parseAssetCode('SCMS107BCD_L1')?.letters).toBe('BCD');
    expect(parseAssetCode('SCMSD106D_L1')).toMatchObject({ number: '106', letters: 'D' });
  });

  it('sem sufixo de piso, usa o primeiro dígito do número da loja', () => {
    expect(parseAssetCode('SCMS203A')?.floor).toBe('L2');
    expect(parseAssetCode('SCMSQ108')?.floor).toBeNull();
  });

  it('ignora assets que não são loja', () => {
    expect(parseAssetCode('SCMSAC-ER3_L2')).toBeNull();
    expect(parseAssetCode('SCMSTEMP_MALL3_L2')).toBeNull();
    expect(parseAssetCode('Centrais do Shopping')).toBeNull();
  });

  it('parsePlanCode separa quiosque e letras', () => {
    expect(parsePlanCode('Q105A', 'L1')).toEqual({ kiosk: true, number: '105', letters: 'A', floor: 'L1' });
  });
});

describe('buildCustomer3DModel', () => {
  const assets = [
    asset('a1', 'SCMS101A_L1'),
    asset('a2', 'SCMS107BCD_L1'),
    asset('a3', 'SCMSQ105_L1'),
    asset('a4', 'SCMSAC-AR1_L1'),
    asset('a5', 'SCMS101A_L2'),
  ];
  const devices = [
    device('d1', 'a1', 'ONLINE', 'LOJA A'),
    device('d2', 'a1', 'ONLINE', 'LOJA A'),
    device('d3', 'a2', 'OFFLINE'),
    device('d4', 'a3', 'ONLINE'),
    device('d5', 'a4', 'ONLINE', 'AR'),
  ];
  const model = buildCustomer3DModel(layout, assets, devices);
  const unit = (code: string) => model.units.find((s) => s.code === code)!;

  it('casa código exato e usa o rótulo do dispositivo como nome', () => {
    expect(unit('101A')).toMatchObject({ assetId: 'a1', displayName: 'LOJA A', status: 'ONLINE', key: 'L1:101A' });
    expect(unit('101A').devices).toHaveLength(2);
  });

  it('casa por letra em comum quando o asset agrupa códigos', () => {
    expect(unit('107B').assetId).toBe('a2');
    expect(unit('107C').assetId).toBe('a2');
    expect(unit('107B').status).toBe('OFFLINE');
  });

  it('quiosque sem letra não casa com quiosque com letra', () => {
    expect(unit('Q105').assetId).toBe('a3');
    expect(unit('Q105A').assetId).toBeNull();
  });

  it('não inventa: loja sem asset fica sem dispositivo', () => {
    expect(unit('103H')).toMatchObject({ assetId: null, displayName: null, status: 'NO_DEVICE', devices: [] });
  });

  it('assets com dispositivos que não casaram vão para fora da planta', () => {
    expect(model.offPlan.map((a) => a.assetId)).toEqual(['a4']);
  });
});

describe('aggregateStatus', () => {
  const v = (s: 'ONLINE' | 'OFFLINE' | 'UNKNOWN') => ({ id: s, name: s, connectivityStatus: s });
  it('resume o status da loja pelos dispositivos', () => {
    expect(aggregateStatus([])).toBe('NO_DEVICE');
    expect(aggregateStatus([v('ONLINE'), v('ONLINE')])).toBe('ONLINE');
    expect(aggregateStatus([v('ONLINE'), v('OFFLINE')])).toBe('PARTIAL');
    expect(aggregateStatus([v('OFFLINE')])).toBe('OFFLINE');
    expect(aggregateStatus([v('UNKNOWN')])).toBe('UNKNOWN');
  });
});

describe('extractPage', () => {
  it('aceita os envelopes de lista e o cursor da próxima página', () => {
    expect(extractPage([{ id: 1 }])).toEqual({ items: [{ id: 1 }], nextCursor: null });
    expect(extractPage({ data: [{ id: 1 }], pagination: { hasMore: true, nextCursor: 'c2' } })).toEqual({
      items: [{ id: 1 }],
      nextCursor: 'c2',
    });
    expect(extractPage({ data: { items: [{ id: 2 }], pagination: { hasMore: false, nextCursor: 'x' } } })).toEqual({
      items: [{ id: 2 }],
      nextCursor: null,
    });
    expect(extractPage({ data: [], meta: { pagination: { hasMore: true, cursor: 'c3' } } }).nextCursor).toBe('c3');
    expect(extractPage({ erro: true }).items).toEqual([]);
  });
});

describe('buildCustomer3DModel — plan code equal to the asset name', () => {
  it('matches units whose code is the asset name itself, ignoring case, spaces, "-" and "_"', () => {
    const plan: Customer3DLayout = {
      ...layout,
      units: ['ABC01029', 'T-45', 'abc 0103-a'].map((code) => ({ ...layout.units[0], code })),
    };
    const model = buildCustomer3DModel(
      plan,
      [asset('x1', 'ABC01029'), asset('x2', 'ABC0103A'), asset('x3', 'ASSET_ABC_BOMBA')],
      [device('e1', 'x1', 'ONLINE'), device('e2', 'x2', 'OFFLINE'), device('e3', 'x3', 'ONLINE')]
    );
    expect(model.units.map((u) => u.status)).toEqual(['ONLINE', 'NO_DEVICE', 'OFFLINE']);
    expect(model.units[0].assetId).toBe('x1');
    expect(model.offPlan.map((o) => o.assetId)).toEqual(['x3']);
  });
});
