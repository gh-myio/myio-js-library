import { describe, expect, it } from 'vitest';
import {
  buildOnOffSegments,
  dailyOnOff,
  formatOnOffDuration,
  normalizeOnOffState,
  summarizeOnOff,
} from '../../../src/components/premium-modals/report-device-on-off/onOffReportModel';

const H = 3600 * 1000;
// 2026-12-10 00:00 em São Paulo (UTC−3)
const T0 = Date.parse('2026-12-10T00:00:00-03:00');

describe('relatório On/Off: modelo', () => {
  it('normaliza os valores de status; desconhecido não vira ligado nem desligado', () => {
    expect(normalizeOnOffState('on')).toBe('on');
    expect(normalizeOnOffState('OFF')).toBe('off');
    expect(normalizeOnOffState(1)).toBe('on');
    expect(normalizeOnOffState(false)).toBe('off');
    expect(normalizeOnOffState('banana')).toBe('unknown');
    expect(normalizeOnOffState(null)).toBe('unknown');
  });

  it('monta períodos, ignora repetição do mesmo estado e usa o estado anterior ao período', () => {
    const segs = buildOnOffSegments(
      [
        { ts: T0 + 2 * H, value: 'on' },
        { ts: T0 + 3 * H, value: 'on' },
        { ts: T0 + 5 * H, value: 'off' },
      ],
      T0,
      T0 + 10 * H,
      'off'
    );
    expect(segs.map((s) => [s.state, s.durationMs / H])).toEqual([
      ['off', 2],
      ['on', 3],
      ['off', 5],
    ]);
    const s = summarizeOnOff(segs);
    expect(s.onMs).toBe(3 * H);
    expect(s.offMs).toBe(7 * H);
    expect(s.activations).toBe(1);
    expect(s.longestOffMs).toBe(5 * H);
    expect(s.onPercent).toBeCloseTo(30);
  });

  it('sem estado anterior, o trecho até a primeira leitura é "sem informação" e não entra no %', () => {
    const segs = buildOnOffSegments([{ ts: T0 + 4 * H, value: 'on' }], T0, T0 + 8 * H);
    expect(segs[0]).toMatchObject({ state: 'unknown', durationMs: 4 * H });
    const s = summarizeOnOff(segs);
    expect(s.unknownMs).toBe(4 * H);
    expect(s.onPercent).toBe(100);
    expect(summarizeOnOff(buildOnOffSegments([], T0, T0 + H)).onPercent).toBeNull();
  });

  it('divide por dia de São Paulo o período que atravessa a meia-noite', () => {
    const segs = buildOnOffSegments(
      [
        { ts: T0 + 22 * H, value: 'on' },
        { ts: T0 + 26 * H, value: 'off' },
      ],
      T0,
      T0 + 48 * H,
      'off'
    );
    const days = dailyOnOff(segs);
    expect(days.map((d) => [d.date, d.onMs / H, d.offMs / H, d.activations])).toEqual([
      ['2026-12-10', 2, 22, 1],
      ['2026-12-11', 2, 22, 0],
    ]);
  });

  it('formata durações', () => {
    expect(formatOnOffDuration(0)).toBe('0min');
    expect(formatOnOffDuration(30 * 1000)).toBe('30s');
    expect(formatOnOffDuration(45 * 60 * 1000)).toBe('45min');
    expect(formatOnOffDuration(3 * H + 20 * 60 * 1000)).toBe('3h 20min');
    expect(formatOnOffDuration(26 * H + 5 * 60 * 1000)).toBe('1d 02h 05min');
  });
});
