/**
 * RFC-0245 — Mall 3D (planta 3D do shopping).
 * Types shared by the pure model, the view and the modal.
 * The layout (floors + store outlines) comes from the GCDR (or from the caller);
 * assets, devices and status come from the GCDR at runtime. Nothing is invented.
 */

/** Mix category, from the colour legend printed on the plan sheet. */
export type MallCategory =
  | 'ANCHOR'
  | 'MEGASTORE'
  | 'SATELLITE'
  | 'FOOD'
  | 'LEISURE'
  | 'COMODATO'
  | 'KIOSK'
  | 'UNKNOWN';

export interface MallLayoutFloor {
  /** L1, G2… */
  id: string;
  name: string;
  /** Garages come as plain slabs (no store outlines in v1). */
  hasStores: boolean;
}

export interface MallLayoutStore {
  luc: string;
  floor: string;
  kind: 'STORE' | 'KIOSK';
  category: MallCategory;
  /** Area printed on the plan (m²); null when the sheet does not show one. */
  areaM2: number | null;
  /** True when the outline is a square of the printed area, not the real one. */
  approximate: boolean;
  /** Outline in meters on the floor plane: [x, z][]. */
  polygon: [number, number][];
}

export interface MallLayout {
  name: string;
  source: string;
  pxPerM: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Bottom → top. */
  floors: MallLayoutFloor[];
  stores: MallLayoutStore[];
}

/** Minimal GCDR asset shape the model needs. */
export interface MallGcdrAsset {
  id: string;
  name: string;
  displayName?: string | null;
}

/** Minimal GCDR device shape the model needs. */
export interface MallGcdrDevice {
  id: string;
  name: string;
  displayName?: string | null;
  label?: string | null;
  assetId?: string | null;
  deviceType?: string | null;
  connectivityStatus?: string | null;
}

/** Aggregated connectivity of the devices of one store. */
export type StoreStatus = 'ONLINE' | 'PARTIAL' | 'OFFLINE' | 'UNKNOWN' | 'NO_DEVICE';

export interface MallDeviceView {
  id: string;
  name: string;
  label?: string;
  deviceType?: string;
  connectivityStatus: 'ONLINE' | 'OFFLINE' | 'UNKNOWN';
}

export interface MallStoreView extends MallLayoutStore {
  /** Stable key (floor + LUC). */
  key: string;
  assetId: string | null;
  assetName: string | null;
  /** Store name as registered in the GCDR (device label), when there is one. */
  displayName: string | null;
  devices: MallDeviceView[];
  status: StoreStatus;
}

export interface MallOffPlanAsset {
  assetId: string;
  assetName: string;
  deviceCount: number;
}

export interface MallModel {
  layout: MallLayout;
  stores: MallStoreView[];
  /** GCDR assets of the customer with devices that no store of the plan matched. */
  offPlan: MallOffPlanAsset[];
}

export type Mall3DColorBy = 'status' | 'category';
export type Mall3DTheme = 'light' | 'dark';
export type Mall3DLocale = 'pt-BR' | 'en';

export interface Mall3DGcdrOptions {
  /** e.g. https://<gcdr-host>/api/v1 (no trailing slash needed). */
  baseUrl: string;
  /**
   * Auth headers, supplied by the caller on every request. The component never
   * stores a secret and never reads storage.
   */
  getAuthHeaders: () => Promise<Record<string, string>> | Record<string, string>;
}

export interface Mall3DViewOptions {
  /** GCDR customer id. Required when the component fetches data. */
  customerId?: string;
  /** Autonomous mode: where and how to fetch. */
  gcdr?: Mall3DGcdrOptions;
  /** Controlled mode: when given, that piece is not fetched. */
  layout?: MallLayout;
  assets?: MallGcdrAsset[];
  devices?: MallGcdrDevice[];

  initial?: {
    visibleFloors?: string[];
    colorBy?: Mall3DColorBy;
    selectedStoreKey?: string;
  };
  theme?: Mall3DTheme;
  locale?: Mall3DLocale;
  /** Re-fetch assets/devices every N ms (autonomous mode only). Default: off. */
  refreshIntervalMs?: number;

  /** three.js namespace to use (e.g. the host app's own). Skips the lazy load. */
  THREE?: unknown;
  /** URL of a three.js classic build exposing `window.THREE`. */
  threeUrl?: string;

  onStoreSelect?: (store: MallStoreView | null) => void;
  onDeviceClick?: (device: MallDeviceView, store: MallStoreView) => void;
  onAssetClick?: (asset: { assetId: string; assetName: string }) => void;
  onError?: (error: Error) => void;
}

export interface Mall3DViewController {
  refresh(): Promise<void>;
  setColorBy(colorBy: Mall3DColorBy): void;
  setVisibleFloors(floorIds: string[]): void;
  selectStore(key: string | null): void;
  setTheme(theme: Mall3DTheme): void;
  /** Feed new data in controlled mode. */
  setData(data: { layout?: MallLayout; assets?: MallGcdrAsset[]; devices?: MallGcdrDevice[] }): void;
  getModel(): MallModel | null;
  destroy(): void;
}

export interface Mall3DModalOptions extends Mall3DViewOptions {
  title?: string;
  /** Where to mount the overlay. Default: document.body. */
  container?: HTMLElement;
  onClose?: () => void;
}

export interface Mall3DModalController extends Omit<Mall3DViewController, 'destroy'> {
  close(): void;
}
