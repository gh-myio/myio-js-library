/**
 * RFC-0244 — rascunhos e operações no `localStorage`.
 *
 * - **Rascunho**: entradas editáveis, sem efeito externo. Máx. 10 por usuário, expira em 30 dias.
 * - **Operação**: plano congelado + diário. NUNCA é despejada, expira ou é descartada sozinha.
 *
 * Cada registro tem a SUA chave (dois rascunhos nunca reescrevem a mesma lista):
 *   myio:add-device:v2:<tbUserId>:draft:<itemsetId>
 *   myio:add-device:v2:<tbUserId>:op:<batchId>
 *   myio:add-device:v2:<tbUserId>:lock:<batchId>
 *
 * Nenhum registro guarda token, credencial ou resposta bruta de API.
 */

import { isOperationComplete } from './classify';
import type { DraftRecord, OperationRecord, WizardStorageBackend } from './types';

export const STORAGE_PREFIX = 'myio:add-device:v2';
export const DRAFT_CAP = 10;
export const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const LOCK_HEARTBEAT_MS = 30 * 1000;
export const LOCK_TTL_MS = 2 * 60 * 1000;

export const PLAN_NOT_SAVED_MESSAGE = 'Não foi possível salvar o plano neste navegador — nada foi gravado.';

export class WizardStorageError extends Error {
  constructor(message: string, public readonly detail?: string) {
    super(message);
    this.name = 'WizardStorageError';
  }
}

const SECRET_KEY_RE = /token|secret|password|passwd|senha|api[-_]?key|authorization|credential|bearer/i;

/** Caminhos de chaves com cara de segredo (o registro é recusado se houver algum). */
export function findSecretKeys(value: unknown, path = ''): string[] {
  if (!value || typeof value !== 'object') return [];
  const out: string[] = [];
  Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
    const p = path ? `${path}.${k}` : k;
    // As chaves de `assets`/`items`/`centrals` são nomes/ids, não nomes de campo
    const isRecordKey = /(^|\.)(assets|items|centrals)$/.test(path);
    if (!isRecordKey && SECRET_KEY_RE.test(k)) out.push(p);
    out.push(...findSecretKeys(v, p));
  });
  return out;
}

export interface LockInfo {
  tabId: string;
  heartbeatAt: number;
}

export type LockAttempt =
  | { ok: true }
  /** `live` = outra aba está processando; `stale` = a outra aba parou de responder (pode assumir) */
  | { ok: false; reason: 'live' | 'stale'; holder: LockInfo };

export interface WizardStorage {
  readonly userId: string;
  draftKey(itemsetId: string): string;
  operationKey(batchId: string): string;
  lockKey(batchId: string): string;

  saveDraft(draft: DraftRecord): void;
  getDraft(itemsetId: string): DraftRecord | null;
  /** Rascunhos do usuário (não expirados), mais recentes primeiro; com `customerTB_ID`, só os desse shopping */
  listDrafts(customerTB_ID?: string): DraftRecord[];
  discardDraft(itemsetId: string): void;

  /** Grava e CONFERE por releitura; lança `WizardStorageError` se algo falhar. */
  saveOperation(op: OperationRecord): void;
  getOperation(batchId: string): OperationRecord | null;
  listOperations(customerTB_ID?: string): OperationRecord[];
  /** Só remove operação completa (todo item done/resolved-manually e MQTT em dia). */
  archiveOperation(batchId: string): boolean;

  acquireLock(batchId: string, tabId: string): LockAttempt;
  /** Assume um lock parado (após a confirmação do operador). */
  takeOverLock(batchId: string, tabId: string): void;
  heartbeat(batchId: string, tabId: string): boolean;
  releaseLock(batchId: string, tabId: string): void;
  /** Batimento a cada 30 s; devolve a função que para. */
  startHeartbeat(batchId: string, tabId: string): () => void;
}

export function createWizardStorage(params: {
  backend: WizardStorageBackend;
  userId: string;
  now?: () => number;
}): WizardStorage {
  const { backend } = params;
  const userId = String(params.userId || 'anon');
  const now = params.now ?? (() => Date.now());
  const base = `${STORAGE_PREFIX}:${userId}`;
  const draftKey = (id: string) => `${base}:draft:${id}`;
  const operationKey = (id: string) => `${base}:op:${id}`;
  const lockKey = (id: string) => `${base}:lock:${id}`;

  const keysWith = (prefix: string): string[] => {
    const keys: string[] = [];
    let n = 0;
    try {
      n = backend.length;
    } catch {
      return keys;
    }
    for (let i = 0; i < n; i++) {
      const k = backend.key(i);
      if (k && k.startsWith(prefix)) keys.push(k);
    }
    return keys;
  };

  const read = <T>(key: string): T | null => {
    try {
      const raw = backend.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as T) : null;
    } catch {
      return null;
    }
  };

  const write = (key: string, record: unknown, what: string): string => {
    const secrets = findSecretKeys(record);
    if (secrets.length) {
      throw new WizardStorageError(`O ${what} contém campo sensível e não foi salvo.`, secrets.join(', '));
    }
    const raw = JSON.stringify(record);
    try {
      backend.setItem(key, raw);
    } catch (err) {
      throw new WizardStorageError(`Não foi possível salvar o ${what} neste navegador.`, String((err as Error)?.message || err));
    }
    return raw;
  };

  const expired = (d: DraftRecord) => now() - Date.parse(d.savedAt) > DRAFT_TTL_MS;

  const allDrafts = (): DraftRecord[] =>
    keysWith(`${base}:draft:`)
      .map((k) => read<DraftRecord>(k))
      .filter((d): d is DraftRecord => !!d && d.version === 2 && !!d.itemsetId);

  /** Expiração e teto valem SÓ para rascunhos. */
  const pruneDrafts = (keepId?: string): void => {
    const live: DraftRecord[] = [];
    allDrafts().forEach((d) => {
      if (expired(d) && d.itemsetId !== keepId) backend.removeItem(draftKey(d.itemsetId));
      else live.push(d);
    });
    live.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
    const ordered = keepId ? [...live.filter((d) => d.itemsetId === keepId), ...live.filter((d) => d.itemsetId !== keepId)] : live;
    ordered.slice(DRAFT_CAP).forEach((d) => backend.removeItem(draftKey(d.itemsetId)));
  };

  const readLock = (batchId: string) => read<LockInfo>(lockKey(batchId));
  const writeLock = (batchId: string, tabId: string) => {
    try {
      const info: LockInfo = { tabId, heartbeatAt: now() };
      backend.setItem(lockKey(batchId), JSON.stringify(info));
      return true;
    } catch {
      return false;
    }
  };

  const api: WizardStorage = {
    userId,
    draftKey,
    operationKey,
    lockKey,

    saveDraft(draft) {
      write(draftKey(draft.itemsetId), draft, 'rascunho');
      try {
        pruneDrafts(draft.itemsetId);
      } catch {
        /* a limpeza é best-effort */
      }
    },
    getDraft(itemsetId) {
      const d = read<DraftRecord>(draftKey(itemsetId));
      return d && !expired(d) ? d : null;
    },
    listDrafts(customerTB_ID) {
      return allDrafts()
        .filter((d) => !expired(d) && (!customerTB_ID || d.customerTB_ID === customerTB_ID))
        .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
    },
    discardDraft(itemsetId) {
      backend.removeItem(draftKey(itemsetId));
    },

    saveOperation(op) {
      const key = operationKey(op.batchId);
      const raw = write(key, op, 'plano');
      let back: string | null = null;
      try {
        back = backend.getItem(key);
      } catch (err) {
        throw new WizardStorageError('Não foi possível conferir o plano salvo.', String((err as Error)?.message || err));
      }
      if (back !== raw) throw new WizardStorageError('O plano salvo não confere com o que foi gravado.', 'read-back mismatch');
    },
    getOperation(batchId) {
      const op = read<OperationRecord>(operationKey(batchId));
      return op && op.version === 2 ? op : null;
    },
    listOperations(customerTB_ID) {
      return keysWith(`${base}:op:`)
        .map((k) => read<OperationRecord>(k))
        .filter((o): o is OperationRecord => !!o && o.version === 2 && !!o.batchId)
        .filter((o) => !customerTB_ID || o.customerTB_ID === customerTB_ID)
        .sort((a, b) => Date.parse(b.acceptedAt) - Date.parse(a.acceptedAt));
    },
    archiveOperation(batchId) {
      const op = api.getOperation(batchId);
      if (!op || !isOperationComplete(op)) return false;
      backend.removeItem(operationKey(batchId));
      backend.removeItem(lockKey(batchId));
      return true;
    },

    acquireLock(batchId, tabId) {
      const holder = readLock(batchId);
      if (holder && holder.tabId !== tabId) {
        const stale = now() - Number(holder.heartbeatAt || 0) > LOCK_TTL_MS;
        return { ok: false, reason: stale ? 'stale' : 'live', holder };
      }
      writeLock(batchId, tabId);
      return { ok: true };
    },
    takeOverLock(batchId, tabId) {
      writeLock(batchId, tabId);
    },
    heartbeat(batchId, tabId) {
      const holder = readLock(batchId);
      if (holder && holder.tabId !== tabId) return false;
      return writeLock(batchId, tabId);
    },
    releaseLock(batchId, tabId) {
      const holder = readLock(batchId);
      if (!holder || holder.tabId === tabId) {
        try {
          backend.removeItem(lockKey(batchId));
        } catch {
          /* ignore */
        }
      }
    },
    startHeartbeat(batchId, tabId) {
      const timer = setInterval(() => api.heartbeat(batchId, tabId), LOCK_HEARTBEAT_MS);
      return () => clearInterval(timer);
    },
  };
  return api;
}

/** Backend em memória (testes, showcase, fallback sem `localStorage`). */
export function createMemoryStorageBackend(initial?: Record<string, string>): WizardStorageBackend & {
  dump(): Record<string, string>;
} {
  const map = new Map<string, string>(Object.entries(initial || {}));
  return {
    get length() {
      return map.size;
    },
    key: (i) => Array.from(map.keys())[i] ?? null,
    getItem: (k) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

/** Exportação do diário (Copiar JSON / Baixar): plano congelado + diário, sem segredos. */
export function exportOperationJson(op: OperationRecord): string {
  const secrets = findSecretKeys(op);
  if (secrets.length) throw new WizardStorageError('O registro contém campo sensível.', secrets.join(', '));
  return JSON.stringify(op, null, 2);
}
