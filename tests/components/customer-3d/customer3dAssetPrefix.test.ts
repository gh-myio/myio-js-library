// RFC-0245: Customer 3D — nome de asset com o prefixo da central ("<cliente><central><código>") e com mais de um código
import { describe, it, expect } from 'vitest';
import { buildCustomer3DModel, parseAssetCodes } from '../../../src/components/customer-3d/customer3dModel';
import type { Customer3DGcdrAsset, Customer3DGcdrDevice, Customer3DLayout } from '../../../src/components/customer-3d/types';

const asset = (name: string): Customer3DGcdrAsset => ({ id: `a-${name}`, name, displayName: name });
const device = (assetName: string, status = 'ONLINE'): Customer3DGcdrDevice => ({
  id: `d-${assetName}`,
  assetId: `a-${assetName}`,
  name: `d-${assetName}`,
  displayName: `d-${assetName}`,
  label: 'UNIDADE X',
  connectivityStatus: status,
});

const square: [number, number][] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
const layoutOf = (units: [string, string][]): Customer3DLayout => ({
  name: 't',
  source: 't',
  pxPerM: 1,
  bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
  floors: [...new Set(units.map((u) => u[0]))].map((id) => ({ id, name: id, hasUnits: true })),
  units: units.map(([floor, code]) => ({
    code,
    floor,
    kind: code.startsWith('Q') ? ('KIOSK' as const) : ('UNIT' as const),
    category: 'SATELLITE' as const,
    areaM2: 10,
    approximate: false,
    cx: 0,
    cz: 0,
    poly: square,
  })),
});
const statusOf = (m: ReturnType<typeof buildCustomer3DModel>, code: string) => m.units.find((u) => u.code === code)!;

describe('parseAssetCodes', () => {
  it('keeps the plain name as one code without prefix', () => {
    expect(parseAssetCodes('XXYY107BCD_L1')).toEqual([
      { kiosk: false, number: '107', letters: 'BCD', floor: 'L1', explicitFloor: true, prefix: null },
    ]);
  });

  it('reads the code after a prefix that carries digits', () => {
    expect(parseAssetCodes('XXAL0L1102A')).toMatchObject([{ number: '102', letters: 'A', floor: 'L1', kiosk: false, prefix: 'XXAL0L1' }]);
    expect(parseAssetCodes('XXAL2ACQ201W')).toMatchObject([{ number: '201', letters: 'W', kiosk: true, floor: null, prefix: 'XXAL2AC' }]);
    expect(parseAssetCodes('XXAL3L4311')).toMatchObject([{ number: '311', letters: '', floor: 'L3', prefix: 'XXAL3L4' }]);
  });

  it('reads every code of an asset that covers two units', () => {
    expect(parseAssetCodes('XXAL0L1106AB108AH').map((c) => c.number + c.letters)).toEqual(['106AB', '108AH']);
  });

  it('ignores spaces and "/" written inside the code', () => {
    expect(parseAssetCodes('XXYY205C/D')).toMatchObject([{ number: '205', letters: 'CD', prefix: null }]);
    expect(parseAssetCodes('XXAL0L1 406A/B')).toMatchObject([{ number: '406', letters: 'AB', prefix: 'XXAL0L1' }]);
  });

  it('gives nothing for a name that ends in no unit code', () => {
    expect(parseAssetCodes('XXAL2ACFANCOIL')).toEqual([]);
    expect(parseAssetCodes('XXAC-ER12')).toEqual([]);
    expect(parseAssetCodes('Central do cliente')).toEqual([]);
  });
});

describe('buildCustomer3DModel with central-prefixed asset names', () => {
  it('joins the plan with "<central><code>" assets, kiosks included', () => {
    const names = ['XXAL0L1102A', 'XXAL0L1Q101', 'XXAL2AC201KLM', 'XXAL3L4311', 'XXAL2ACFANCOIL'];
    const m = buildCustomer3DModel(
      layoutOf([['L1', '102A'], ['L1', 'Q101'], ['L2', '201KLM'], ['L3', '311'], ['L3', '399']]),
      names.map(asset),
      [device('XXAL0L1102A'), device('XXAL0L1Q101', 'OFFLINE'), device('XXAL2AC201KLM'), device('XXAL3L4311'), device('XXAL2ACFANCOIL')],
    );
    expect(statusOf(m, '102A').status).toBe('ONLINE');
    expect(statusOf(m, 'Q101').status).toBe('OFFLINE');
    expect(statusOf(m, '201KLM').assetName).toBe('XXAL2AC201KLM');
    expect(statusOf(m, '311').status).toBe('ONLINE');
    expect(statusOf(m, '399').status).toBe('NO_DEVICE');
    expect(m.offPlan.map((o) => o.assetName)).toEqual(['XXAL2ACFANCOIL']);
  });

  it('gives both units of a two-code asset the same asset', () => {
    const m = buildCustomer3DModel(layoutOf([['L1', '106AB'], ['L1', '108AH']]), [asset('XXAL0L1106AB108AH')], [device('XXAL0L1106AB108AH')]);
    expect(statusOf(m, '106AB').assetName).toBe('XXAL0L1106AB108AH');
    expect(statusOf(m, '108AH').assetName).toBe('XXAL0L1106AB108AH');
    expect(m.offPlan).toEqual([]);
  });

  it('prefers the customer\'s usual prefix when two names end in the same code', () => {
    // "XXAL0L102A" (odd, listed first) also reads as 102A; the regular "XXAL0L1…" asset must win.
    const names = ['XXAL0L102A', 'XXAL0L1102A', 'XXAL0L1103B', 'XXAL0L1104C'];
    const m = buildCustomer3DModel(layoutOf([['L1', '102A']]), names.map(asset), names.map((n) => device(n)));
    expect(statusOf(m, '102A').assetName).toBe('XXAL0L1102A');
  });

  it('accepts another floor only when the asset floor was inferred from the number', () => {
    const plan = layoutOf([['L4', '310Q'], ['L4', '320A']]);
    const m = buildCustomer3DModel(plan, [asset('XXYY310Q'), asset('XXYY320A_L3')], [device('XXYY310Q'), device('XXYY320A_L3')]);
    expect(statusOf(m, '310Q').assetName).toBe('XXYY310Q');
    expect(statusOf(m, '320A').status).toBe('NO_DEVICE');
  });

  it('keeps the same-floor asset ahead of an inferred-floor one', () => {
    const plan = layoutOf([['L3', '310Q'], ['L4', '310Q']]);
    const m = buildCustomer3DModel(plan, [asset('XXYY310Q')], [device('XXYY310Q')]);
    expect(m.units[0].assetName).toBe('XXYY310Q');
  });
});
