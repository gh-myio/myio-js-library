/**
 * RFC-0245 — Customer 3D (planta 3D do cliente: shopping, loja de departamento, prédio).
 * Types shared by the pure model, the view and the modal.
 * The layout (floors + unit outlines) comes from the GCDR (or from the caller);
 * assets, devices and status come from the GCDR at runtime. Nothing is invented.
 */

/** Mix category, from the colour legend printed on the plan sheet. */
export type Customer3DCategory =
  | 'ANCHOR'
  | 'MEGASTORE'
  | 'SATELLITE'
  | 'FOOD'
  | 'LEISURE'
  | 'COMODATO'
  | 'KIOSK'
  | 'UNKNOWN';

export interface Customer3DLayoutFloor {
  /** L1, G2… */
  id: string;
  name: string;
  /** Garages come as plain slabs (no unit outlines in v1). */
  hasUnits: boolean;
}

export interface Customer3DLayoutUnit {
  code: string;
  floor: string;
  kind: 'UNIT' | 'KIOSK';
  category: Customer3DCategory;
  /** Area printed on the plan (m²); null when the sheet does not show one. */
  areaM2: number | null;
  /** True when the outline is a square of the printed area, not the real one. */
  approximate: boolean;
  /** Outline in meters on the floor plane: [x, z][]. */
  polygon: [number, number][];
}

export interface Customer3DLayout {
  name: string;
  source: string;
  pxPerM: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Bottom → top. */
  floors: Customer3DLayoutFloor[];
  units: Customer3DLayoutUnit[];
}

/** Minimal GCDR asset shape the model needs. */
export interface Customer3DGcdrAsset {
  id: string;
  name: string;
  displayName?: string | null;
}

/** Minimal GCDR device shape the model needs. */
export interface Customer3DGcdrDevice {
  id: string;
  name: string;
  displayName?: string | null;
  label?: string | null;
  assetId?: string | null;
  deviceType?: string | null;
  connectivityStatus?: string | null;
}

/** Aggregated connectivity of the devices of one unit. */
export type UnitStatus = 'ONLINE' | 'PARTIAL' | 'OFFLINE' | 'UNKNOWN' | 'NO_DEVICE';

export interface Customer3DDeviceView {
  id: string;
  name: string;
  label?: string;
  deviceType?: string;
  connectivityStatus: 'ONLINE' | 'OFFLINE' | 'UNKNOWN';
}

export interface Customer3DUnitView extends Customer3DLayoutUnit {
  /** Stable key (floor + code). */
  key: string;
  assetId: string | null;
  assetName: string | null;
  /** Unit name as registered in the GCDR (device label), when there is one. */
  displayName: string | null;
  devices: Customer3DDeviceView[];
  status: UnitStatus;
}

export interface Customer3DOffPlanAsset {
  assetId: string;
  assetName: string;
  deviceCount: number;
}

export interface Customer3DModel {
  layout: Customer3DLayout;
  units: Customer3DUnitView[];
  /** GCDR assets of the customer with devices that no unit of the plan matched. */
  offPlan: Customer3DOffPlanAsset[];
}

export type Customer3DColorBy = 'status' | 'category';
export type Customer3DTheme = 'light' | 'dark';
export type Customer3DLocale = 'pt-BR' | 'en';

export interface Customer3DGcdrOptions {
  /** e.g. https://<gcdr-host>/api/v1 (no trailing slash needed). */
  baseUrl: string;
  /**
   * Auth headers, supplied by the caller on every request. The component never
   * stores a secret and never reads storage.
   */
  getAuthHeaders: () => Promise<Record<string, string>> | Record<string, string>;
}

export interface Customer3DViewOptions {
  /** GCDR customer id. Required when the component fetches data. */
  customerId?: string;
  /** Autonomous mode: where and how to fetch. */
  gcdr?: Customer3DGcdrOptions;
  /** Controlled mode: when given, that piece is not fetched. */
  layout?: Customer3DLayout;
  assets?: Customer3DGcdrAsset[];
  devices?: Customer3DGcdrDevice[];

  initial?: {
    visibleFloors?: string[];
    colorBy?: Customer3DColorBy;
    selectedUnitKey?: string;
  };
  theme?: Customer3DTheme;
  locale?: Customer3DLocale;
  /** Re-fetch assets/devices every N ms (autonomous mode only). Default: off. */
  refreshIntervalMs?: number;

  /** three.js namespace to use (e.g. the host app's own). Skips the lazy load. */
  THREE?: unknown;
  /** URL of a three.js classic build exposing `window.THREE`. */
  threeUrl?: string;

  onUnitSelect?: (unit: Customer3DUnitView | null) => void;
  onDeviceClick?: (device: Customer3DDeviceView, unit: Customer3DUnitView) => void;
  onAssetClick?: (asset: { assetId: string; assetName: string }) => void;
  onError?: (error: Error) => void;
}

export interface Customer3DViewController {
  refresh(): Promise<void>;
  setColorBy(colorBy: Customer3DColorBy): void;
  setVisibleFloors(floorIds: string[]): void;
  selectUnit(key: string | null): void;
  setTheme(theme: Customer3DTheme): void;
  /** Feed new data in controlled mode. */
  setData(data: { layout?: Customer3DLayout; assets?: Customer3DGcdrAsset[]; devices?: Customer3DGcdrDevice[] }): void;
  getModel(): Customer3DModel | null;
  destroy(): void;
}

/** Paleta do dashboard: objeto do createMyIOTheme (cssVars()) ou mapa plano de `--myio-*`. */
export type Customer3DThemePalette = { cssVars(): Record<string, string> } | Record<string, string>;

export interface Customer3DModalOptions extends Customer3DViewOptions {
  title?: string;
  /** Cores do cliente para o cabeçalho e os destaques. Default: `window.MyIOUtils.theme`. */
  themePalette?: Customer3DThemePalette;
  /** Where to mount the overlay. Default: document.body. */
  container?: HTMLElement;
  onClose?: () => void;
}

export interface Customer3DModalController extends Omit<Customer3DViewController, 'destroy'> {
  close(): void;
}
