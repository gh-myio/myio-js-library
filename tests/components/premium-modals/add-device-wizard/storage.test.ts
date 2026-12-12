// RFC-0244 — rascunhos × operações: chave por registro, releitura, teto/expiração só de rascunho, lock.
import { describe, expect, it, vi } from 'vitest';
import {
  createMemoryStorageBackend,
  createWizardStorage,
  DRAFT_CAP,
  DRAFT_TTL_MS,
  emptyItemJournal,
  exportOperationJson,
  findSecretKeys,
  LOCK_HEARTBEAT_MS,
  LOCK_TTL_MS,
  WizardStorageError,
} from '../../../../src/components/premium-modals/add-device-wizard';
import type { DraftRecord, OperationRecord } from '../../../../src/components/premium-modals/add-device-wizard';

const T0 = Date.parse('2026-12-12T12:00:00.000Z');

function draft(id: string, savedAtMs = T0, customerTB_ID = 'fake-cust-tb-1'): DraftRecord {
  return {
    version: 2,
    itemsetId: id,
    customerTB_ID,
    gcdrCustomerId: 'fake-cust-gcdr-1',
    customerName: 'Shopping Fictício',
    savedAt: new Date(savedAtMs).toISOString(),
    mode: 'single',
    sameAsset: false,
    typedPrefix: '',
    items: [
      { itemKey: `${id}-k1`, centralId: 'c1', asset: null, label: 'LOJA', identifier: 'L1', identifierOrigin: null, addrLow: 17, addrHigh: 248, namePrefix: 'SMG', namePrefixOrigin: 'gcdr' },
    ],
    lastReasons: ['Central SMG-LOJAS offline'],
  };
}

function operation(batchId: string, acceptedAtMs = T0): OperationRecord {
  return {
    version: 2,
    batchId,
    customerTB_ID: 'fake-cust-tb-1',
    gcdrCustomerId: 'fake-cust-gcdr-1',
    acceptedAt: new Date(acceptedAtMs).toISOString(),
    attempts: 0,
    plan: [
      { itemKey: 'k1', batchId, name: '3F SMG_L501_2', label: 'LOJA', identifier: 'L501', identifierOrigin: 'devices', deviceProfile: '3F_MEDIDOR', asset: { mode: 'existing', name: 'SMG_L501', tbId: 'a1' }, centralId: 'c1', slaveId: 323, addrLow: 17, addrHigh: 248, ingestionId: 'fake-ing-1' },
    ],
    assets: {},
    items: { k1: emptyItemJournal() },
    centrals: { c1: { mqtt: { initial: 'enable', pausedByUs: false, restoreRequired: false }, provision: { attempts: 0, state: 'absent' } } },
    announced: [],
  };
}

function setup(nowRef = { t: T0 }) {
  const backend = createMemoryStorageBackend();
  const storage = createWizardStorage({ backend, userId: 'fake-user-1', now: () => nowRef.t });
  return { backend, storage, nowRef };
}

describe('wizard storage', () => {
  it('cada registro tem a sua chave: dois rascunhos em sequência não se sobrescrevem', () => {
    const { backend, storage } = setup();
    storage.saveDraft(draft('d1'));
    storage.saveDraft(draft('d2', T0 + 1000));
    storage.saveOperation(operation('b1'));
    expect(Object.keys(backend.dump()).sort()).toEqual([
      'myio:add-device:v2:fake-user-1:draft:d1',
      'myio:add-device:v2:fake-user-1:draft:d2',
      'myio:add-device:v2:fake-user-1:op:b1',
    ]);
    expect(storage.listDrafts().map((d) => d.itemsetId)).toEqual(['d2', 'd1']);
    expect(storage.getDraft('d1')?.items[0].itemKey).toBe('d1-k1');
  });

  it('rascunhos são por usuário e por shopping', () => {
    const backend = createMemoryStorageBackend();
    const a = createWizardStorage({ backend, userId: 'fake-user-a', now: () => T0 });
    const b = createWizardStorage({ backend, userId: 'fake-user-b', now: () => T0 });
    a.saveDraft(draft('d1'));
    a.saveDraft(draft('d2', T0, 'fake-cust-tb-2'));
    expect(b.listDrafts()).toEqual([]);
    expect(a.listDrafts('fake-cust-tb-1').map((d) => d.itemsetId)).toEqual(['d1']);
    expect(a.listDrafts('fake-cust-tb-2').map((d) => d.itemsetId)).toEqual(['d2']);
  });

  it('teto de 10 e expiração de 30 dias valem SÓ para rascunhos; operações nunca saem', () => {
    const { storage, nowRef } = setup();
    for (let i = 0; i < 14; i++) storage.saveOperation(operation(`b${i}`, T0 - 400 * 24 * 3600 * 1000 + i));
    for (let i = 0; i < DRAFT_CAP + 3; i++) storage.saveDraft(draft(`d${i}`, T0 + i * 1000));
    const ids = storage.listDrafts().map((d) => d.itemsetId);
    expect(ids).toHaveLength(DRAFT_CAP);
    expect(ids[0]).toBe('d12');
    expect(ids).not.toContain('d0');
    expect(storage.listOperations()).toHaveLength(14);

    nowRef.t = T0 + DRAFT_TTL_MS + 60 * 60 * 1000;
    expect(storage.listDrafts()).toEqual([]);
    expect(storage.getDraft('d12')).toBeNull();
    storage.saveDraft(draft('novo', nowRef.t));
    expect(storage.listDrafts().map((d) => d.itemsetId)).toEqual(['novo']);
    expect(storage.listOperations()).toHaveLength(14); // mais de 1 ano e seguem lá
  });

  it('operação é conferida por releitura; falha de gravação ou de releitura lança', () => {
    const { storage } = setup();
    storage.saveOperation(operation('ok'));
    expect(storage.getOperation('ok')?.plan[0].name).toBe('3F SMG_L501_2');

    const full = createMemoryStorageBackend();
    const quota = createWizardStorage({ backend: { ...full, get length() { return full.length; }, setItem: () => { throw new Error('QuotaExceededError'); } }, userId: 'u' });
    expect(() => quota.saveOperation(operation('x'))).toThrow(WizardStorageError);

    // grava "com sucesso" mas devolve outra coisa na releitura (storage corrompido / truncado)
    const lying = createWizardStorage({ backend: { ...full, get length() { return full.length; }, getItem: () => '{"truncado":true}' }, userId: 'u' });
    expect(() => lying.saveOperation(operation('y'))).toThrow(/não confere/);
  });

  it('nenhum registro guarda segredo: chave com cara de token/senha é recusada', () => {
    const { storage } = setup();
    const bad = { ...operation('s1'), accessToken: 'valor-falso' } as unknown as OperationRecord;
    expect(() => storage.saveOperation(bad)).toThrow(/sensível/);
    expect(findSecretKeys({ a: { clientSecret: 'x' }, items: { 'TOKEN-ITEM': { ok: 1 } } })).toEqual(['a.clientSecret']);
    const json = exportOperationJson(operation('s2'));
    expect(json).toContain('"batchId": "s2"');
    expect(json).not.toMatch(/token|secret|password|authorization/i);
  });

  it('só operação completa pode ser arquivada', () => {
    const { storage } = setup();
    const op = operation('b1');
    storage.saveOperation(op);
    expect(storage.archiveOperation('b1')).toBe(false);
    op.items.k1.status = 'done';
    op.centrals.c1.mqtt.restoreRequired = true;
    storage.saveOperation(op);
    expect(storage.archiveOperation('b1')).toBe(false); // obrigação de MQTT pendente
    op.centrals.c1.mqtt.restoreRequired = false;
    storage.saveOperation(op);
    expect(storage.archiveOperation('b1')).toBe(true);
    expect(storage.getOperation('b1')).toBeNull();
  });

  it('lock: aba viva bloqueia; lock parado (TTL 2 min) pode ser assumido; batimento a cada 30 s', () => {
    vi.useFakeTimers();
    try {
      const { storage, nowRef } = setup();
      expect(storage.acquireLock('b1', 'aba-1')).toEqual({ ok: true });
      expect(storage.acquireLock('b1', 'aba-1')).toEqual({ ok: true });
      expect(storage.acquireLock('b1', 'aba-2')).toMatchObject({ ok: false, reason: 'live' });

      const stop = storage.startHeartbeat('b1', 'aba-1');
      nowRef.t += LOCK_HEARTBEAT_MS;
      vi.advanceTimersByTime(LOCK_HEARTBEAT_MS);
      nowRef.t += LOCK_TTL_MS - 1000;
      expect(storage.acquireLock('b1', 'aba-2')).toMatchObject({ ok: false, reason: 'live' }); // o batimento renovou
      stop();

      nowRef.t += 2000;
      expect(storage.acquireLock('b1', 'aba-2')).toMatchObject({ ok: false, reason: 'stale', holder: { tabId: 'aba-1' } });
      storage.takeOverLock('b1', 'aba-2');
      expect(storage.acquireLock('b1', 'aba-2')).toEqual({ ok: true });
      expect(storage.heartbeat('b1', 'aba-1')).toBe(false);
      storage.releaseLock('b1', 'aba-1'); // quem não é o dono não solta
      expect(storage.acquireLock('b1', 'aba-3')).toMatchObject({ ok: false, reason: 'live' });
      storage.releaseLock('b1', 'aba-2');
      expect(storage.acquireLock('b1', 'aba-3')).toEqual({ ok: true });
    } finally {
      vi.useRealTimers();
    }
  });
});
