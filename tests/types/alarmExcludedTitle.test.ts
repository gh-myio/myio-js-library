import { describe, expect, it } from 'vitest';
import { isDefaultExcludedAlarmTitle } from '../../src/types/alarm';

describe('isDefaultExcludedAlarmTitle', () => {
  it('reconhece o alarme offline com e sem prefixo do cliente', () => {
    expect(isDefaultExcludedAlarmTitle('Dispositivo Offline')).toBe(true);
    expect(isDefaultExcludedAlarmTitle('DEVICE OFFLINE - 3F X')).toBe(true);
    expect(isDefaultExcludedAlarmTitle('[Montserrat] Dispositivo Offline')).toBe(true);
    expect(isDefaultExcludedAlarmTitle('  [A] [B]  device offline')).toBe(true);
  });

  it('não exclui outros tipos', () => {
    expect(isDefaultExcludedAlarmTitle('[Montserrat] Consumo Alto')).toBe(false);
    expect(isDefaultExcludedAlarmTitle('Central Offline')).toBe(false);
    expect(isDefaultExcludedAlarmTitle('')).toBe(false);
    expect(isDefaultExcludedAlarmTitle(null)).toBe(false);
  });
});
