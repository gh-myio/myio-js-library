/**
 * v-5.4.0 widget migration — slice S7 extra: parallel value enrichment (`enrichDomainValues`).
 * Plan: docs/plans/v540-widget-migration-plan.md
 *
 * The harness fixture has devices in two domains (g-1 / g-2 in one, g-3 in another), so the
 * controller issues one Data Apps totals request per domain. Those requests are held open here
 * and settled one by one to observe the controller between them.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { loadController, summaryBody, type Harness } from './harness';

const DOMAIN_A = 'energy'; // g-1 (energy-stores), g-2 (energy-commonarea)
const DOMAIN_B = 'water'; // g-3 (water-stores)
const GRID_A1 = `${DOMAIN_A}::energy-stores`;
const GRID_A2 = `${DOMAIN_A}::energy-commonarea`;
const GRID_B = `${DOMAIN_B}::water-stores`;

// Totals rows join the devices by slaveId + gatewayId (= the GCDR centralId).
const rowsA = (v1: number, v2: number) => [
  { slaveId: 1, gatewayId: 'c-1', total_value: v1 },
  { slaveId: 2, gatewayId: 'c-1', total_value: v2 },
];
const rowsB = (v: number) => [{ slaveId: 3, gatewayId: 'c-2', total_value: v }];

interface PendingTotals {
  code: string;
  startTime: string | null;
  settled: boolean;
  resolve(rows: Array<Record<string, unknown>>): void;
  reject(err: Error): void;
}

/** Hold every customer `/summary` request open; everything else keeps the harness fixture. */
const isSummary = (url: string) => url.includes('/telemetry/customers/') && url.includes('/summary');
const isSummaryOf = (url: string, code: string) => isSummary(url) && url.includes(`readingType=${code}`);

function holdTotals(h: Harness): PendingTotals[] {
  const pending: PendingTotals[] = [];
  const base = h.fetchMock.getMockImplementation()!;
  h.fetchMock.mockImplementation((input: unknown, init?: unknown) => {
    const url = String(input);
    if (!isSummary(url)) return base(input, init);
    return new Promise((resolve, reject) => {
      const u = new URL(url);
      const entry: PendingTotals = {
        code: u.searchParams.get('readingType') || '',
        startTime: u.searchParams.get('startTime'),
        settled: false,
        resolve: (rows) => {
          entry.settled = true;
          resolve({ ok: true, status: 200, json: async () => summaryBody(rows) });
        },
        reject: (err) => {
          entry.settled = true;
          reject(err);
        },
      };
      pending.push(entry);
    }) as any;
  });
  return pending;
}

// The grid shape carries `dataLoading: true` only while loading (absent otherwise) — normalised here.
const card = (h: Harness, grid: string) => {
  const dev = h.instances.grids.get(grid).devices[0];
  return { ...dev, dataLoading: dev.dataLoading === true };
};

describe('S7 — enrichDomainValues fetches the domains in parallel', () => {
  let h: Harness | null = null;
  afterEach(() => {
    h?.dispose();
    h = null;
  });

  async function boot(): Promise<{ h: Harness; pending: PendingTotals[] }> {
    const harness = loadController();
    h = harness;
    const pending = holdTotals(harness);
    await harness.self.onInit();
    await harness.flush(10);
    return { h: harness, pending };
  }

  it('starts every domain request before any of them resolves', async () => {
    const { h, pending } = await boot();

    // One request per domain that has devices — the third tree domain has none in the fixture.
    expect(pending.map((p) => p.code).sort()).toEqual([DOMAIN_A, DOMAIN_B]);
    expect(pending.every((p) => !p.settled)).toBe(true);
    // Same period for all of them, and the cards show a spinner meanwhile.
    expect(new Set(pending.map((p) => p.startTime)).size).toBe(1);
    expect(card(h, GRID_A1).dataLoading).toBe(true);
    expect(card(h, GRID_B).dataLoading).toBe(true);
  });

  it('clears dataLoading of a domain when ITS value arrives, with the other still pending', async () => {
    const { h, pending } = await boot();
    const a = pending.find((p) => p.code === DOMAIN_A)!;
    const b = pending.find((p) => p.code === DOMAIN_B)!;

    b.resolve(rowsB(42));
    await h.flush(5);

    expect(card(h, GRID_B).dataLoading).toBe(false);
    expect(card(h, GRID_B).val).toBe(42);
    // The slower domain is untouched: still loading, no value.
    expect(a.settled).toBe(false);
    expect(card(h, GRID_A1).dataLoading).toBe(true);
    expect(card(h, GRID_A2).dataLoading).toBe(true);

    a.resolve(rowsA(10, 20));
    await h.flush(5);
    expect(card(h, GRID_A1)).toMatchObject({ dataLoading: false, val: 10 });
    expect(card(h, GRID_A2)).toMatchObject({ dataLoading: false, val: 20 });
    expect(card(h, GRID_B).val).toBe(42);
  });

  it('a run for an obsolete period applies nothing (period changed during the fetch)', async () => {
    const { h, pending } = await boot();
    const stale = pending.slice();
    expect(stale).toHaveLength(2);

    const next = { startISO: '2026-11-01T00:00:00-03:00', endISO: '2026-11-30T23:59:00-03:00' };
    window.dispatchEvent(new CustomEvent('myio:update-date', { detail: { period: next } }));
    await h.flush(10);

    const fresh = pending.filter((p) => !stale.includes(p));
    expect(fresh.map((p) => p.code).sort()).toEqual([DOMAIN_A, DOMAIN_B]);
    expect(fresh.every((p) => p.startTime === next.startISO)).toBe(true);

    // The old run answers first: its values must not reach the cards, nor stop their spinner.
    stale.find((p) => p.code === DOMAIN_A)!.resolve(rowsA(111, 111));
    stale.find((p) => p.code === DOMAIN_B)!.resolve(rowsB(111));
    await h.flush(5);
    expect(card(h, GRID_A1).val).not.toBe(111);
    expect(card(h, GRID_B).val).not.toBe(111);
    expect(card(h, GRID_A1).dataLoading).toBe(true);
    expect(card(h, GRID_B).dataLoading).toBe(true);

    fresh.find((p) => p.code === DOMAIN_A)!.resolve(rowsA(7, 8));
    fresh.find((p) => p.code === DOMAIN_B)!.resolve(rowsB(9));
    await h.flush(5);
    expect(card(h, GRID_A1)).toMatchObject({ dataLoading: false, val: 7 });
    expect(card(h, GRID_A2)).toMatchObject({ dataLoading: false, val: 8 });
    expect(card(h, GRID_B)).toMatchObject({ dataLoading: false, val: 9 });
  });

  it('a failing domain does not block the others and clears its own dataLoading', async () => {
    const { h, pending } = await boot();
    const a = pending.find((p) => p.code === DOMAIN_A)!;
    const b = pending.find((p) => p.code === DOMAIN_B)!;

    a.reject(new Error('boom'));
    await h.flush(5);

    expect(card(h, GRID_A1).dataLoading).toBe(false);
    expect(card(h, GRID_A2).dataLoading).toBe(false);
    expect(card(h, GRID_A1).val).not.toBe(10);
    expect(h.toast.error).toHaveBeenCalledWith(expect.stringContaining('Falha ao carregar consumo'));
    // The other domain is still waiting for its own answer…
    expect(card(h, GRID_B).dataLoading).toBe(true);

    // …and gets it.
    b.resolve(rowsB(5));
    await h.flush(5);
    expect(card(h, GRID_B)).toMatchObject({ dataLoading: false, val: 5 });
  });

  it('an HTTP error on one domain behaves the same', async () => {
    const harness = loadController();
    h = harness;
    const base = harness.fetchMock.getMockImplementation()!;
    harness.fetchMock.mockImplementation((input: unknown, init?: unknown) => {
      const url = String(input);
      if (isSummaryOf(url, DOMAIN_A)) {
        return Promise.resolve({ ok: false, status: 500, json: async () => ({}) }) as any;
      }
      if (isSummaryOf(url, DOMAIN_B)) {
        return Promise.resolve({ ok: true, status: 200, json: async () => summaryBody(rowsB(3)) }) as any;
      }
      return base(input, init);
    });
    await harness.self.onInit();
    await harness.flush(20);

    expect(card(harness, GRID_A1).dataLoading).toBe(false);
    expect(card(harness, GRID_B)).toMatchObject({ dataLoading: false, val: 3 });
    expect(harness.toast.error).toHaveBeenCalledWith(expect.stringContaining('Falha ao carregar consumo'));
  });
});
