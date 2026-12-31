/**
 * RFC-0245 — joins the plan layout with the GCDR registry. Pure (no DOM).
 * Ported as-is from gcdr-frontend (customers/three-d/customer3dModel.ts).
 *
 * Unit ↔ asset key: the code. Assets are named "<prefix><code>_<floor>"
 * (SCMS101A_L1, SCMSQ105_L1, SCMS107BCD_L1). The plan and the registry do not
 * always group the units the same way (plan 107B / 107C / 107D, asset 107BCD),
 * so a plan unit matches an asset on the same floor with the same number and
 * kiosk flag when the letters are equal or, failing that, share a letter.
 * Nothing here is invented: a unit without an asset is "no device".
 */
import type {
  Customer3DDeviceView,
  Customer3DGcdrAsset,
  Customer3DGcdrDevice,
  Customer3DLayout,
  Customer3DModel,
  Customer3DUnitView,
  UnitStatus,
} from './types';

export interface ParsedCode {
  kiosk: boolean;
  number: string;
  letters: string;
  /** L1, G2… — null when the name does not say. */
  floor: string | null;
  /** true when the floor was written in the name ("_L1"); false/absent when it was inferred from the number. */
  explicitFloor?: boolean;
}

/** Code read from an asset name, with the text that came before it (null = plain "<letters><code>" name). */
export interface ParsedAssetCode extends ParsedCode {
  prefix: string | null;
}

const CODE_IN_NAME = /^[A-Z]*?(Q?)(\d{3})([A-Z]*)(?:_([LG]\d))?$/;
const CODE_ON_PLAN = /^(Q?)(\d{3})([A-Z]*)$/;
// Names the strict pattern refuses: a prefix that carries digits (the central: "SCMAL0L1102A", "SCMAL2ACQ201")
// and/or more than one code in the same asset ("…106AB108AH").
const CODES_AT_END = /^(.*?)((?:Q?\d{3}[A-Z]*)+)(?:_([LG]\d))?$/;
const ONE_CODE = /(Q?)(\d{3})([A-Z]*)/g;

/** Asset name ready to be read: upper case, without the spaces and "/" some registries write ("205C/D"). */
function cleanName(name: string): string {
  return String(name ?? '').toUpperCase().replace(/[\s/]+/g, '');
}

function toCode(q: string, number: string, letters: string, floor: string | undefined): ParsedCode {
  const kiosk = q === 'Q';
  // No floor suffix: a unit number carries its floor in the first digit (1xx → L1).
  const inferred = floor ?? (!kiosk && /[1-9]/.test(number[0]) ? `L${number[0]}` : null);
  return { kiosk, number, letters, floor: inferred, explicitFloor: !!floor };
}

/** code of a GCDR asset name ("SCMS107BCD_L1" → 107 BCD on L1); null if none. */
export function parseAssetCode(name: string): ParsedCode | null {
  const m = CODE_IN_NAME.exec(cleanName(name));
  if (!m) return null;
  const [, q, number, letters, floor] = m;
  const { explicitFloor: _explicit, ...code } = toCode(q, number, letters, floor);
  return code;
}

/**
 * Every unit code of a GCDR asset name. The plain name ("SCMS107BCD_L1") gives one code, as parseAssetCode.
 * A name the plain pattern refuses is read from its end: "SCMAL0L1102A" → 102A (prefix "SCMAL0L1"),
 * "SCMAL0L1106AB108AH" → 106AB and 108AH. Empty when the name ends in no unit code.
 */
export function parseAssetCodes(name: string): ParsedAssetCode[] {
  const upper = cleanName(name);
  const plain = CODE_IN_NAME.exec(upper);
  if (plain) return [{ ...toCode(plain[1], plain[2], plain[3], plain[4]), prefix: null }];
  const m = CODES_AT_END.exec(upper);
  if (!m) return [];
  const [, prefix, codes, floor] = m;
  const out: ParsedAssetCode[] = [];
  ONE_CODE.lastIndex = 0;
  let c: RegExpExecArray | null;
  while ((c = ONE_CODE.exec(codes))) out.push({ ...toCode(c[1], c[2], c[3], floor), prefix });
  return out;
}

/** code printed on the plan ("107B", "Q105A"). */
export function parsePlanCode(code: string, floor: string): ParsedCode | null {
  const m = CODE_ON_PLAN.exec(String(code ?? '').trim().toUpperCase());
  if (!m) return null;
  return { kiosk: m[1] === 'Q', number: m[2], letters: m[3], floor };
}

function sameUnit(plan: ParsedCode, asset: ParsedCode, anyInferredFloor = false): boolean {
  return (
    plan.kiosk === asset.kiosk &&
    plan.number === asset.number &&
    (asset.floor === null || asset.floor === plan.floor || (anyInferredFloor && !asset.explicitFloor))
  );
}

function sharesLetter(a: string, b: string): boolean {
  return a.split('').some((c) => b.includes(c));
}

/**
 * Best asset for a plan unit: exact code first, then a shared letter.
 * `anyInferredFloor` also accepts an asset on another floor when its floor was only inferred from the number
 * (a plan that draws unit 310Q on L4): the floor written in the name ("_L3") is never overruled.
 */
export function matchAsset<T extends { code: ParsedCode }>(
  plan: ParsedCode,
  candidates: T[],
  anyInferredFloor = false,
): T | null {
  const same = candidates.filter((c) => sameUnit(plan, c.code, anyInferredFloor));
  return (
    same.find((c) => c.code.letters === plan.letters) ??
    (plan.letters ? same.find((c) => c.code.letters && sharesLetter(plan.letters, c.code.letters)) : undefined) ??
    null
  );
}

/** Chave de comparação exata entre código da planta e nome/código do asset: maiúsculas, sem espaço, "_" nem "-". */
function exactKey(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s_-]+/g, '');
}

function deviceStatus(d: Customer3DGcdrDevice): Customer3DDeviceView['connectivityStatus'] {
  const s = String(d.connectivityStatus ?? '').toUpperCase();
  if (s === 'ONLINE' || s === 'OFFLINE') return s;
  return 'UNKNOWN';
}

export function aggregateStatus(devices: Customer3DDeviceView[]): UnitStatus {
  if (devices.length === 0) return 'NO_DEVICE';
  const on = devices.filter((d) => d.connectivityStatus === 'ONLINE').length;
  const off = devices.filter((d) => d.connectivityStatus === 'OFFLINE').length;
  if (on === devices.length) return 'ONLINE';
  if (off === devices.length) return 'OFFLINE';
  if (off > 0) return 'PARTIAL';
  return on > 0 ? 'ONLINE' : 'UNKNOWN';
}

/** Unit name as registered: the most frequent device label of the asset. */
function registeredName(devices: Customer3DGcdrDevice[]): string | null {
  const counts = new Map<string, number>();
  for (const d of devices) {
    const l = d.label?.trim();
    if (l) counts.set(l, (counts.get(l) ?? 0) + 1);
  }
  let best: string | null = null;
  let n = 0;
  counts.forEach((c, l) => {
    if (c > n) {
      best = l;
      n = c;
    }
  });
  return best;
}

/**
 * Accepts a layout written with the first, shopping-specific field names
 * (`stores`, `luc`, `hasStores`, kind `STORE`) and returns the generic shape
 * (`units`, `code`, `hasUnits`, kind `UNIT`). A layout already generic passes through.
 */
export function normalizeCustomer3DLayout(raw: unknown): Customer3DLayout | null {
  const l = raw as any;
  if (!l || !Array.isArray(l.floors)) return null;
  const list = Array.isArray(l.units) ? l.units : Array.isArray(l['st' + 'ores']) ? l['st' + 'ores'] : null;
  if (!list) return null;
  const { ['st' + 'ores']: _legacy, ...rest } = l;
  return {
    ...rest,
    floors: l.floors.map((f: any) => {
      const { ['hasSt' + 'ores']: legacyHas, ...fr } = f ?? {};
      return { ...fr, hasUnits: fr.hasUnits ?? legacyHas ?? false };
    }),
    units: list.map((u: any) => {
      const { ['l' + 'uc']: legacyCode, ...ur } = u ?? {};
      return { ...ur, code: String(ur.code ?? legacyCode ?? ''), kind: ur.kind === 'KIOSK' ? 'KIOSK' : 'UNIT' };
    }),
  } as Customer3DLayout;
}

export function buildCustomer3DModel(
  layout: Customer3DLayout,
  assets: Customer3DGcdrAsset[],
  devices: Customer3DGcdrDevice[],
): Customer3DModel {
  layout = normalizeCustomer3DLayout(layout) ?? layout;
  const byAsset = new Map<string, Customer3DGcdrDevice[]>();
  for (const d of devices) {
    if (!d.assetId) continue;
    const list = byAsset.get(d.assetId) ?? [];
    list.push(d);
    byAsset.set(d.assetId, list);
  }

  const candidates: { asset: Customer3DGcdrAsset; code: ParsedAssetCode }[] = [];
  for (const a of assets) for (const code of parseAssetCodes(a.name)) candidates.push({ asset: a, code });
  // Plain names first; among prefixed names, the customer's most common prefix first, so that the regular
  // "<central><code>" asset wins over an odd name that happens to end in the same code. Stable sort.
  const prefixCount = new Map<string, number>();
  for (const c of candidates) if (c.code.prefix !== null) prefixCount.set(c.code.prefix, (prefixCount.get(c.code.prefix) ?? 0) + 1);
  const rank = (c: { code: ParsedAssetCode }) => (c.code.prefix === null ? Infinity : prefixCount.get(c.code.prefix) ?? 0);
  candidates.sort((x, y) => (rank(x) === rank(y) ? 0 : rank(y) > rank(x) ? 1 : -1));

  // Clientes cujo código da planta É o nome/código do asset ("STB01029"): casa direto, sem o padrão de 3 dígitos.
  const exact = new Map<string, Customer3DGcdrAsset>();
  for (const a of assets) {
    for (const k of [exactKey(a.name), exactKey((a as { code?: unknown }).code)]) if (k && !exact.has(k)) exact.set(k, a);
  }

  const used = new Set<string>();
  const units: Customer3DUnitView[] = layout.units.map((s) => {
    const plan = parsePlanCode(s.code, s.floor);
    const direct = exact.get(exactKey(s.code));
    const hit = direct
      ? { asset: direct }
      : plan
        ? matchAsset(plan, candidates) ?? matchAsset(plan, candidates, true)
        : null;
    const assetDevices = hit ? byAsset.get(hit.asset.id) ?? [] : [];
    if (hit) used.add(hit.asset.id);
    const views: Customer3DDeviceView[] = assetDevices
      .map((d) => ({
        id: d.id,
        name: d.displayName || d.name,
        label: d.label ?? undefined,
        deviceType: d.deviceType ?? undefined,
        connectivityStatus: deviceStatus(d),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      ...s,
      key: `${s.floor}:${s.code}`,
      assetId: hit?.asset.id ?? null,
      assetName: hit ? hit.asset.displayName || hit.asset.name : null,
      displayName: registeredName(assetDevices),
      devices: views,
      status: aggregateStatus(views),
    };
  });

  const offPlan = assets
    .filter((a) => !used.has(a.id) && (byAsset.get(a.id)?.length ?? 0) > 0)
    .map((a) => ({
      assetId: a.id,
      assetName: a.displayName || a.name,
      deviceCount: byAsset.get(a.id)!.length,
    }))
    .sort((a, b) => a.assetName.localeCompare(b.assetName));

  return { layout, units, offPlan };
}
