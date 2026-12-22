/**
 * RFC-0245 — joins the plan layout with the GCDR registry. Pure (no DOM).
 * Ported as-is from gcdr-frontend (customers/three-d/mallModel.ts).
 *
 * Store ↔ asset key: the LUC. Assets are named "<prefix><LUC>_<floor>"
 * (SCMS101A_L1, SCMSQ105_L1, SCMS107BCD_L1). The plan and the registry do not
 * always group the units the same way (plan 107B / 107C / 107D, asset 107BCD),
 * so a plan store matches an asset on the same floor with the same number and
 * kiosk flag when the letters are equal or, failing that, share a letter.
 * Nothing here is invented: a store without an asset is "no device".
 */
import type {
  MallDeviceView,
  MallGcdrAsset,
  MallGcdrDevice,
  MallLayout,
  MallModel,
  MallStoreView,
  StoreStatus,
} from './types';

export interface ParsedLuc {
  kiosk: boolean;
  number: string;
  letters: string;
  /** L1, G2… — null when the name does not say. */
  floor: string | null;
}

const LUC_IN_NAME = /^[A-Z]*?(Q?)(\d{3})([A-Z]*)(?:_([LG]\d))?$/;
const LUC_ON_PLAN = /^(Q?)(\d{3})([A-Z]*)$/;

/** LUC of a GCDR asset name ("SCMS107BCD_L1" → 107 BCD on L1); null if none. */
export function parseAssetLuc(name: string): ParsedLuc | null {
  const m = LUC_IN_NAME.exec(String(name ?? '').trim().toUpperCase());
  if (!m) return null;
  const [, q, number, letters, floor] = m;
  const kiosk = q === 'Q';
  // No floor suffix: a store number carries its floor in the first digit (1xx → L1).
  const inferred = floor ?? (!kiosk && /[1-9]/.test(number[0]) ? `L${number[0]}` : null);
  return { kiosk, number, letters, floor: inferred };
}

/** LUC printed on the plan ("107B", "Q105A"). */
export function parsePlanLuc(luc: string, floor: string): ParsedLuc | null {
  const m = LUC_ON_PLAN.exec(String(luc ?? '').trim().toUpperCase());
  if (!m) return null;
  return { kiosk: m[1] === 'Q', number: m[2], letters: m[3], floor };
}

function sameUnit(plan: ParsedLuc, asset: ParsedLuc): boolean {
  return (
    plan.kiosk === asset.kiosk &&
    plan.number === asset.number &&
    (asset.floor === null || asset.floor === plan.floor)
  );
}

function sharesLetter(a: string, b: string): boolean {
  return a.split('').some((c) => b.includes(c));
}

/** Best asset for a plan store: exact LUC first, then a shared letter. */
export function matchAsset<T extends { luc: ParsedLuc }>(plan: ParsedLuc, candidates: T[]): T | null {
  const same = candidates.filter((c) => sameUnit(plan, c.luc));
  return (
    same.find((c) => c.luc.letters === plan.letters) ??
    (plan.letters ? same.find((c) => c.luc.letters && sharesLetter(plan.letters, c.luc.letters)) : undefined) ??
    null
  );
}

function deviceStatus(d: MallGcdrDevice): MallDeviceView['connectivityStatus'] {
  const s = String(d.connectivityStatus ?? '').toUpperCase();
  if (s === 'ONLINE' || s === 'OFFLINE') return s;
  return 'UNKNOWN';
}

export function aggregateStatus(devices: MallDeviceView[]): StoreStatus {
  if (devices.length === 0) return 'NO_DEVICE';
  const on = devices.filter((d) => d.connectivityStatus === 'ONLINE').length;
  const off = devices.filter((d) => d.connectivityStatus === 'OFFLINE').length;
  if (on === devices.length) return 'ONLINE';
  if (off === devices.length) return 'OFFLINE';
  if (off > 0) return 'PARTIAL';
  return on > 0 ? 'ONLINE' : 'UNKNOWN';
}

/** Store name as registered: the most frequent device label of the asset. */
function registeredName(devices: MallGcdrDevice[]): string | null {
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

export function buildMallModel(
  layout: MallLayout,
  assets: MallGcdrAsset[],
  devices: MallGcdrDevice[],
): MallModel {
  const byAsset = new Map<string, MallGcdrDevice[]>();
  for (const d of devices) {
    if (!d.assetId) continue;
    const list = byAsset.get(d.assetId) ?? [];
    list.push(d);
    byAsset.set(d.assetId, list);
  }

  const candidates = assets
    .map((a) => ({ asset: a, luc: parseAssetLuc(a.name) }))
    .filter((c): c is { asset: MallGcdrAsset; luc: ParsedLuc } => c.luc !== null);

  const used = new Set<string>();
  const stores: MallStoreView[] = layout.stores.map((s) => {
    const plan = parsePlanLuc(s.luc, s.floor);
    const hit = plan ? matchAsset(plan, candidates) : null;
    const assetDevices = hit ? byAsset.get(hit.asset.id) ?? [] : [];
    if (hit) used.add(hit.asset.id);
    const views: MallDeviceView[] = assetDevices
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
      key: `${s.floor}:${s.luc}`,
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

  return { layout, stores, offPlan };
}
