/**
 * Dados de cadastro comerciais (ABL / Contrato / Segmento / Atividade) — só fazem
 * sentido para LOJAS: medidor de energia (deviceProfile 3F_MEDIDOR) e hidrômetro
 * (deviceProfile HIDROMETRO). Os dois devices de uma mesma loja compartilham o
 * mesmo `identifier` (SERVER_SCOPE) e devem ter os MESMOS dados comerciais:
 *  - ao abrir, o hidrômetro herda os valores do medidor de energia "gêmeo"
 *    (mesmo identifier, mesmo customer); o medidor de energia só completa o que
 *    lhe falta com os valores do hidrômetro;
 *  - ao salvar (em qualquer um dos dois), os 4 campos são gravados em ambos.
 * Outros deviceProfiles não exibem a seção.
 *
 * RFC-0243 O-11 (união): no save, os dados comerciais vão para a UNIÃO de
 *  (a) o(s) gêmeo(s) do ThingsBoard (`findCommercialTwins`, como sempre) e
 *  (b) os irmãos do espaço NESTE painel (`findSpaceSiblings`, só perfis de loja),
 * de-duplicada por TB id e sem o device aberto (`unionCommercialTargets` /
 * `resolveCommercialTargets`).
 */

import type { SpaceSibling } from './spaceSiblings';

export const COMMERCIAL_KEYS = ['abl', 'contract', 'segment', 'activity'] as const;
export type CommercialKey = (typeof COMMERCIAL_KEYS)[number];

const ENERGY_STORE_PROFILE = '3F_MEDIDOR';
const WATER_STORE_PROFILE = 'HIDROMETRO';

export function normalizeProfile(profile?: string | null): string {
  return String(profile || '').trim().toUpperCase();
}

/** A seção de dados de cadastro só existe para 3F_MEDIDOR e HIDROMETRO. */
export function isCommercialProfile(profile?: string | null): boolean {
  const p = normalizeProfile(profile);
  return p === ENERGY_STORE_PROFILE || p === WATER_STORE_PROFILE;
}

/** Profile do device "gêmeo" da mesma loja (energia ↔ água), ou null. */
export function twinProfileOf(profile?: string | null): string | null {
  const p = normalizeProfile(profile);
  if (p === ENERGY_STORE_PROFILE) return WATER_STORE_PROFILE;
  if (p === WATER_STORE_PROFILE) return ENERGY_STORE_PROFILE;
  return null;
}

export interface CommercialTwin {
  id: string;
  name: string;
  label: string;
  attrs: Partial<Record<CommercialKey, string>>;
}

const isFilled = (v: unknown): boolean => v !== undefined && v !== null && String(v).trim() !== '';

/**
 * Mescla os dados comerciais do gêmeo nos dados do device aberto.
 *  - HIDROMETRO: herda do medidor de energia (valor preenchido do gêmeo prevalece).
 *  - 3F_MEDIDOR: mantém os próprios; só completa campos vazios com os do hidrômetro.
 */
export function mergeTwinCommercial(
  own: Record<string, any>,
  twinAttrs: Partial<Record<CommercialKey, string>> | undefined,
  ownProfile?: string | null
): Record<string, any> {
  if (!twinAttrs) return own;
  const merged = { ...own };
  const inheritsFromTwin = normalizeProfile(ownProfile) === WATER_STORE_PROFILE;
  for (const key of COMMERCIAL_KEYS) {
    const twinValue = twinAttrs[key];
    if (!isFilled(twinValue)) continue;
    if (inheritsFromTwin || !isFilled(merged[key])) merged[key] = String(twinValue).trim();
  }
  return merged;
}

/** Só os campos comerciais preenchidos do formulário (mesma regra do save: vazio não é gravado). */
export function pickCommercial(formData: Record<string, any>): Partial<Record<CommercialKey, string>> {
  const out: Partial<Record<CommercialKey, string>> = {};
  for (const key of COMMERCIAL_KEYS) {
    if (isFilled(formData[key])) out[key] = String(formData[key]).trim();
  }
  return out;
}

export interface FindCommercialTwinsParams {
  tbBaseUrl: string;
  jwtToken: string;
  customerId?: string | null;
  deviceId: string;
  deviceProfile?: string | null;
  identifier?: string | null;
  fetchImpl?: typeof fetch;
}

/**
 * Busca no ThingsBoard os devices gêmeos: profile oposto (3F_MEDIDOR ↔ HIDROMETRO),
 * mesmo `identifier` (SERVER_SCOPE) e MESMO customer. Sem customerId não busca
 * (um tenant admin enxergaria lojas de outros shoppings com o mesmo identifier).
 */
export async function findCommercialTwins(params: FindCommercialTwinsParams): Promise<CommercialTwin[]> {
  const { tbBaseUrl, jwtToken, customerId, deviceId } = params;
  const doFetch = params.fetchImpl || fetch;
  const twinProfile = twinProfileOf(params.deviceProfile);
  const identifier = String(params.identifier || '').trim();
  if (!twinProfile || !identifier || !customerId || !jwtToken) return [];

  const headers = { 'X-Authorization': `Bearer ${jwtToken}`, 'Content-Type': 'application/json' };
  const body = {
    entityFilter: { type: 'deviceType', deviceType: twinProfile, deviceTypes: [twinProfile], deviceNameFilter: '' },
    keyFilters: [
      {
        key: { type: 'SERVER_ATTRIBUTE', key: 'identifier' },
        valueType: 'STRING',
        predicate: { type: 'STRING', operation: 'EQUAL', value: { defaultValue: identifier }, ignoreCase: true },
      },
    ],
    entityFields: [
      { type: 'ENTITY_FIELD', key: 'name' },
      { type: 'ENTITY_FIELD', key: 'label' },
    ],
    latestValues: [
      { type: 'SERVER_ATTRIBUTE', key: 'identifier' },
      ...COMMERCIAL_KEYS.map((key) => ({ type: 'SERVER_ATTRIBUTE', key })),
    ],
    pageLink: { page: 0, pageSize: 20 },
  };

  const res = await doFetch(`${tbBaseUrl}/api/entitiesQuery/find`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`entitiesQuery HTTP ${res.status}`);
  const json = await res.json();

  const candidates: CommercialTwin[] = [];
  for (const row of json?.data || []) {
    const id = row?.entityId?.id;
    if (!id || id === deviceId) continue;
    const attrValue = (k: string) => row?.latest?.SERVER_ATTRIBUTE?.[k]?.value;
    // keyFilter já filtra; confere de novo (trim) para não casar por acidente
    if (String(attrValue('identifier') || '').trim().toUpperCase() !== identifier.toUpperCase()) continue;
    const attrs: Partial<Record<CommercialKey, string>> = {};
    for (const key of COMMERCIAL_KEYS) {
      const v = attrValue(key);
      if (isFilled(v)) attrs[key] = String(v).trim();
    }
    candidates.push({
      id,
      name: String(row?.latest?.ENTITY_FIELD?.name?.value || ''),
      label: String(row?.latest?.ENTITY_FIELD?.label?.value || ''),
      attrs,
    });
  }

  // Mesmo customer: confirma device a device (poucos candidatos)
  const twins: CommercialTwin[] = [];
  for (const c of candidates) {
    try {
      const r = await doFetch(`${tbBaseUrl}/api/device/${c.id}`, { headers });
      if (!r.ok) continue;
      const device = await r.json();
      if (device?.customerId?.id === customerId) twins.push(c);
    } catch {
      // device inacessível: não é tratado como gêmeo
    }
  }
  return twins;
}

// ─── RFC-0243 O-11: união gêmeo do TB + irmãos do painel ─────────────────────

/** De onde veio o alvo da sincronização comercial. */
export type CommercialTargetSource = 'twin' | 'sibling' | 'both';

/** Um device que recebe os dados comerciais no save. */
export interface CommercialSyncTarget {
  /** TB device UUID */
  id: string;
  /** Nome exibido nas mensagens ("label – name" ou o que existir). */
  name: string;
  source: CommercialTargetSource;
  /** Valores comerciais conhecidos ANTES da gravação (só os do gêmeo do TB; irmão = {}). */
  attrs: Partial<Record<CommercialKey, string>>;
}

function siblingDisplayName(s: SpaceSibling): string {
  const label = String(s.label ?? '').trim();
  const name = String(s.name ?? '').trim();
  if (label && name && label !== name) return `${label} – ${name}`;
  return label || name || s.tbId;
}

/**
 * União (a) gêmeos do TB + (b) irmãos do espaço: de-duplicada por TB id, sem o device aberto.
 * Dos irmãos entram só os sensores de loja (3F_MEDIDOR / HIDROMETRO, RFC-0243 §3.6) — um irmão
 * sem `deviceProfile` conhecido não recebe ABL/contrato (o gêmeo do TB continua coberto por (a)).
 * Ordem: gêmeos primeiro (como hoje), depois os irmãos novos.
 */
export function unionCommercialTargets(input: {
  deviceId: string;
  twins?: CommercialTwin[] | null;
  siblings?: SpaceSibling[] | null;
}): CommercialSyncTarget[] {
  const self = String(input.deviceId || '');
  const byId = new Map<string, CommercialSyncTarget>();
  for (const t of input.twins || []) {
    const id = String(t?.id || '').trim();
    if (!id || id === self || byId.has(id)) continue;
    byId.set(id, { id, name: t.label || t.name || id, source: 'twin', attrs: { ...(t.attrs || {}) } });
  }
  for (const s of input.siblings || []) {
    const id = String(s?.tbId || '').trim();
    if (!id || id === self) continue;
    if (!isCommercialProfile(s.deviceProfile)) continue;
    const existing = byId.get(id);
    if (existing) {
      if (existing.source === 'twin') existing.source = 'both';
      continue;
    }
    byId.set(id, { id, name: siblingDisplayName(s), source: 'sibling', attrs: {} });
  }
  return Array.from(byId.values());
}

export interface ResolveCommercialTargetsResult {
  targets: CommercialSyncTarget[];
  /** Gêmeos do TB encontrados (para a herança ao abrir). */
  twins: CommercialTwin[];
  /** A busca no TB falhou — os irmãos (b) ainda entram. */
  twinsFailed: boolean;
  /** O resolver do painel falhou — os gêmeos (a) ainda entram. */
  siblingsFailed: boolean;
}

/**
 * Resolve (a) e (b) em paralelo; a falha de um lado não derruba o outro.
 * `extraSiblings`: irmãos que acabaram de receber o LUC novo neste save ("atualizar todos") —
 * o índice da MAIN só os enxerga no LUC novo depois do evento.
 */
export async function resolveCommercialTargets(input: {
  deviceId: string;
  findTwins: () => Promise<CommercialTwin[]>;
  findSiblings: () => Promise<SpaceSibling[]>;
  extraSiblings?: SpaceSibling[];
}): Promise<ResolveCommercialTargetsResult> {
  const [twinsRes, siblingsRes] = await Promise.allSettled([
    Promise.resolve().then(() => input.findTwins()),
    Promise.resolve().then(() => input.findSiblings()),
  ]);
  const twinsFailed = twinsRes.status === 'rejected';
  const siblingsFailed = siblingsRes.status === 'rejected';
  if (twinsFailed) {
    console.warn(
      '[SettingsModal] RFC-0243 O-11: busca do gêmeo no TB falhou — segue com os irmãos do painel:',
      twinsRes.reason
    );
  }
  if (siblingsFailed) {
    console.warn(
      '[SettingsModal] RFC-0243 O-11: irmãos do painel indisponíveis — segue com o gêmeo do TB:',
      siblingsRes.reason
    );
  }
  const twins = twinsRes.status === 'fulfilled' && Array.isArray(twinsRes.value) ? twinsRes.value : [];
  const siblings = siblingsRes.status === 'fulfilled' && Array.isArray(siblingsRes.value) ? siblingsRes.value : [];
  const targets = unionCommercialTargets({
    deviceId: input.deviceId,
    twins,
    siblings: [...siblings, ...(input.extraSiblings || [])],
  });
  return { targets, twins, twinsFailed, siblingsFailed };
}
