/**
 * RFC-0243 fatia C (AC-14) — sugestões do combobox de `deviceProfile` + prévia do destino.
 *
 * Funções puras (sem DOM). O `DeviceProfileTab` as usa no ✏️ inline do Perfil Disp.:
 *
 *  - `getDeviceProfileSuggestions`: perfis citados pelas regras ATIVAS do customer/domínio
 *    (`groups.rules[].deviceProfiles`, `categories.storeDeviceProfile`,
 *    `categories.rules[].deviceProfiles`, `conditional.deviceProfiles`) + perfis OBSERVADOS nos
 *    itens deste dashboard (MAIN `MyIOOrchestrator.getObservedDeviceProfiles(domain)`),
 *    sem repetição (case-insensitive). Observado E com regra primeiro, depois só observado,
 *    depois só regra.
 *  - `previewDeviceProfileDestination`: para onde o card vai com aquele valor, com as MESMAS
 *    regras do dashboard — `resolveGroup` + `resolveCategory` numa cópia do item com o
 *    `deviceProfile` editado, no domínio de destino (regra única `settingsProfileDomain`, fatia B).
 *
 * Degradação: sem perfil de classificação (`customerProfile` null) as sugestões vêm só dos
 * observados e a prévia diz "destino indisponível"; sem MAIN (ou MAIN antiga) os observados
 * são `[]`.
 */

import {
  resolveCategory,
  resolveGroup,
  type ClassifiableItem,
  type ClassificationDomain,
  type DeviceClassificationProfile,
  type DomainProfile,
} from '../../../../utils/devices/deviceClassificationProfile';
import { settingsProfileDomain } from '../deviceSettingsEvents';

/** Nomes legíveis dos grupos/categorias/domínios (aviso inline + prévia). */
export const DEVICE_PROFILE_GROUP_LABELS: Record<string, string> = {
  lojas: 'Lojas',
  entrada: 'Entrada',
  areacomum: 'Área Comum',
  transformadores: 'Transformadores',
  ocultos: 'Ocultos',
  banheiros: 'Banheiros',
  caixadagua: "Caixa d'Água",
  climatizavel: 'Climatizável',
  nao_climatizavel: 'Não climatizável',
};
export const DEVICE_PROFILE_CATEGORY_LABELS: Record<string, string> = {
  climatizacao: 'Climatização',
  elevadores: 'Elevadores',
  escadas_rolantes: 'Escadas Rolantes',
  outros: 'Outros',
};
export const DEVICE_PROFILE_DOMAIN_LABELS: Record<string, string> = {
  energy: 'Energia',
  water: 'Água',
  temperature: 'Temperatura',
};

/** Um perfil observado no dashboard: string simples ou `{ profile, count }` (MAIN). */
export type ObservedDeviceProfile = string | { profile?: string | null; count?: number | null };

/** Strategy: perfis observados nos itens deste dashboard, por domínio. */
export type ObservedProfilesResolver = (
  domain: string
) => ObservedDeviceProfile[] | null | undefined;

export interface DeviceProfileSuggestion {
  /** Valor a gravar (grafia do primeiro que apareceu: regra > observado). */
  value: string;
  /** Citado por uma regra ativa do customer/domínio. */
  ruleBacked: boolean;
  /** Visto nos itens deste dashboard. */
  observed: boolean;
  /** Quantos devices do dashboard usam o perfil (0 quando só regra). */
  count: number;
}

const norm = (v: unknown): string => String(v ?? '').trim().toUpperCase();

function domainOf(profile: DeviceClassificationProfile | null | undefined, domain: string): DomainProfile | null {
  const dom = profile?.domains?.[domain as ClassificationDomain];
  return dom && typeof dom === 'object' ? dom : null;
}

/** Perfis citados pelas regras de um domínio do perfil ativo (sem padrões de substring). */
export function ruleDeviceProfiles(
  profile: DeviceClassificationProfile | null | undefined,
  domain: string
): string[] {
  const dom = domainOf(profile, domain);
  if (!dom) return [];
  const out: string[] = [];
  const push = (v: unknown) => {
    const s = String(v ?? '').trim();
    if (s) out.push(s);
  };
  for (const rule of dom.groups?.rules ?? []) for (const p of rule?.deviceProfiles ?? []) push(p);
  const cats = dom.categories;
  if (cats) {
    push(cats.storeDeviceProfile);
    for (const rule of cats.rules ?? []) {
      for (const p of rule?.deviceProfiles ?? []) push(p);
      for (const p of rule?.conditional?.deviceProfiles ?? []) push(p);
    }
  }
  return out;
}

/**
 * Sugestões do combobox: regras ativas do customer/domínio + observados, sem repetição
 * (case-insensitive). Ordem: observado+regra, só observado, só regra; dentro de cada faixa,
 * mais usados primeiro e depois alfabética. `query` filtra por substring (case-insensitive).
 */
export function getDeviceProfileSuggestions(input: {
  domain?: string | null;
  customerProfile?: DeviceClassificationProfile | null;
  observedProfiles?: ObservedDeviceProfile[] | null;
  query?: string | null;
  limit?: number;
}): DeviceProfileSuggestion[] {
  const domain = String(input.domain || 'energy');
  const byKey = new Map<string, DeviceProfileSuggestion>();

  for (const value of ruleDeviceProfiles(input.customerProfile, domain)) {
    const key = norm(value);
    if (!byKey.has(key)) byKey.set(key, { value, ruleBacked: true, observed: false, count: 0 });
  }
  for (const raw of Array.isArray(input.observedProfiles) ? input.observedProfiles : []) {
    const value = String((typeof raw === 'string' ? raw : raw?.profile) ?? '').trim();
    if (!value) continue;
    const n = typeof raw === 'object' && raw && Number.isFinite(Number(raw.count)) ? Number(raw.count) : 1;
    const key = norm(value);
    const prev = byKey.get(key);
    if (prev) {
      prev.observed = true;
      prev.count += Math.max(n, 1);
    } else {
      byKey.set(key, { value, ruleBacked: false, observed: true, count: Math.max(n, 1) });
    }
  }

  const tier = (s: DeviceProfileSuggestion) => (s.observed && s.ruleBacked ? 0 : s.observed ? 1 : 2);
  const q = norm(input.query);
  const list = Array.from(byKey.values())
    .filter((s) => !q || norm(s.value).includes(q))
    .sort((a, b) => tier(a) - tier(b) || b.count - a.count || a.value.localeCompare(b.value));
  return input.limit && input.limit > 0 ? list.slice(0, input.limit) : list;
}

export interface DeviceProfileDestination {
  /** Valor avaliado (aparado). */
  value: string;
  /** Domínio de destino (regra única `settingsProfileDomain`; vazio → domínio atual). */
  domain: string;
  /** O valor tira o device do domínio atual (MOVE-DOMAIN, fatia B). */
  crossDomain: boolean;
  group: string | null;
  /** Categoria do breakdown, só quando o grupo é o residual de um domínio com breakdown. */
  category: string | null;
  /** Classificado como `ocultos` (padrão de substring) — some do dashboard. */
  hidden: boolean;
  /** Casou alguma regra explícita (grupo ou categoria) — false = caiu só no residual. */
  ruleMatched: boolean;
  /** Sem regra explícita e não observado no dashboard: texto livre desconhecido. */
  unknown: boolean;
  /** Sem perfil de classificação → destino indisponível. */
  unavailable: boolean;
  /** Texto curto da prévia, ex.: "Área Comum › Elevadores". */
  text: string;
  tone: 'info' | 'warn';
}

/**
 * Para onde o card vai com `deviceProfile` = `value`: domínio (regra única), grupo
 * (`resolveGroup`) e categoria (`resolveCategory`) numa cópia do item com o perfil editado
 * (o `identifier` conta: `ELV-`/`ESC-`/`CAG`), usando as regras do domínio de DESTINO.
 */
export function previewDeviceProfileDestination(input: {
  value: string | null | undefined;
  /** Item atual (só `identifier` é lido além do perfil). */
  item?: ClassifiableItem | null;
  /** Domínio atual do device (o do perfil atual ou o do opener). */
  currentDomain?: string | null;
  customerProfile?: DeviceClassificationProfile | null;
  /** Perfis observados no dashboard: um valor observado sem regra não é "desconhecido". */
  observedProfiles?: ObservedDeviceProfile[] | null;
}): DeviceProfileDestination {
  const value = String(input.value ?? '').trim();
  const current = String(input.currentDomain || 'energy');
  const domain = settingsProfileDomain(value) || current;
  const crossDomain = !!value && domain !== current;
  const domainPrefix = crossDomain ? `${DEVICE_PROFILE_DOMAIN_LABELS[domain] || domain} › ` : '';
  const base = { value, domain, crossDomain };

  const profile = input.customerProfile;
  if (!profile || !domainOf(profile, 'energy')) {
    return {
      ...base,
      group: null,
      category: null,
      hidden: false,
      ruleMatched: false,
      unknown: false,
      unavailable: true,
      text: `${domainPrefix}destino indisponível`,
      tone: 'warn',
    };
  }

  const item: ClassifiableItem = { ...(input.item || {}), deviceProfile: value };
  const dom = domain as ClassificationDomain;
  const g = resolveGroup(item, profile, dom);
  const groupLabel = DEVICE_PROFILE_GROUP_LABELS[g.group] || g.group;

  if (g.group === 'ocultos') {
    return {
      ...base,
      group: 'ocultos',
      category: null,
      hidden: true,
      ruleMatched: true,
      unknown: false,
      unavailable: false,
      text: `${domainPrefix}ocultos ⚠`,
      tone: 'warn',
    };
  }

  let category: string | null = null;
  let categoryMatched = false;
  const dp = domainOf(profile, domain);
  // Breakdown só no residual de um domínio com categorias (energia → Área Comum)
  if (g.matchedBy === 'fallback' && dp?.categories) {
    const c = resolveCategory(item, profile, dom);
    category = c.category;
    categoryMatched = c.matchedBy !== 'fallback';
  }
  const ruleMatched = g.matchedBy !== 'fallback' || categoryMatched;
  const observed = new Set(
    (Array.isArray(input.observedProfiles) ? input.observedProfiles : []).map((o) =>
      norm(typeof o === 'string' ? o : o?.profile)
    )
  );
  const unknown = !!value && !ruleMatched && !observed.has(norm(value));

  let text = `${domainPrefix}${groupLabel}`;
  if (categoryMatched && category && category !== 'lojas') {
    text += ` › ${DEVICE_PROFILE_CATEGORY_LABELS[category] || category}`;
  } else if (!ruleMatched) {
    if (!value) text += ' (sem perfil)';
    else if (unknown) text += ' (não reconhecido)';
    else text += ' (sem regra explícita)';
  }
  return {
    ...base,
    group: g.group,
    category,
    hidden: false,
    ruleMatched,
    unknown,
    unavailable: false,
    text,
    tone: unknown ? 'warn' : 'info',
  };
}

/**
 * Perfis observados deste dashboard: resolver explícito, senão
 * `window.MyIOOrchestrator.getObservedDeviceProfiles(domain)`. MAIN antiga, sem MAIN ou erro → `[]`.
 * @param resolver `undefined` → padrão (MAIN); `null` → nenhum.
 */
export function resolveObservedDeviceProfiles(
  domain: string,
  resolver?: ObservedProfilesResolver | null
): ObservedDeviceProfile[] {
  try {
    let fn = resolver;
    if (fn === undefined) {
      const orch = (globalThis as { window?: { MyIOOrchestrator?: Record<string, unknown> } }).window
        ?.MyIOOrchestrator;
      const m = orch?.getObservedDeviceProfiles;
      fn = typeof m === 'function' ? (d: string) => (m as ObservedProfilesResolver).call(orch, d) : null;
    }
    if (typeof fn !== 'function') return [];
    const out = fn(domain);
    return Array.isArray(out) ? out : [];
  } catch (error) {
    console.warn('[deviceProfileSuggestions] RFC-0243: perfis observados indisponíveis:', error);
    return [];
  }
}
