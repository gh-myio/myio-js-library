// src/components/premium-modals/types.ts
import type { MoneyOverlay } from '../financial-goals/moneyTypes';

export type ISODate = `${number}-${number}-${number}`; // YYYY-MM-DD

/**
 * RFC-0228 A6 — optional R$ money overlay for AllReportModal (additive + gated).
 * When **absent**, the modal renders exactly as before (byte-identical). When
 * present, an R$ column is shown beside kWh/m³ and an honest footer total is
 * produced on the DEC-8 rounding contract (GCDR RFC-0054). Amounts are decimal
 * **strings**; the modal never re-derives or `Number()`-round-trips them.
 */
export interface AllReportMoneyConfig {
  /** Aggregate coverage overlay (F0) — gates whether a numeric total is shown. */
  overlay: MoneyOverlay;
  /** Per-device R$ (backend `monetaryValue`, DEC-8 2dp), keyed by device id (ingestionId). */
  perDevice: Record<string, string | null | undefined>;
  /** Backend-authoritative aggregate R$ (DEC-8 top-down parent). Preferred for the total. */
  total?: string | null;
  /** Optional R$ deviation vs the meta for the report total (A7 owns the per-consumer chip). */
  variance?: string | null;
  /** Column header label override (defaults to "Custo projetado (R$)"). */
  headerLabel?: string;
  /**
   * RFC-0228 A7 — per-consumer **goal/budget R$** keyed by device id (ingestionId),
   * the `currencyBudget` half of the naming bridge (never the quantity `budget`). When
   * present, an additive "Variação vs meta (R$)" column shows each consumer's
   * realized-vs-goal variance chip: realized R$ comes from {@link perDevice}
   * (`monetaryProjection`), the goal from here. Absent → no variance column (the
   * A6 cost column, if any, is unaffected). Withheld per DEC-6 when coverage is
   * incomplete / a verdict is indeterminate — never a fabricated number.
   */
  perDeviceGoal?: Record<string, string | null | undefined>;
  /** A7 variance column header override (defaults to "Variação vs meta (R$)"). */
  varianceHeaderLabel?: string;
  /**
   * RFC-0241 rev. 2 — period the per-device R$ were computed for (dashboard period).
   * When the report loads a different period, the per-device/total R$ are withheld
   * (overlay `unavailable`) — never shown for the wrong period.
   */
  period?: { startISO?: string | null; endISO?: string | null };
  /**
   * RFC-0241 rev. 2 — `round(Σ raw)` of exactly these device ids (the rows the report
   * shows), or `null` when any of them is not complete. Preferred over `total` (which
   * covers every valued device of the domain) and over the 2dp row sum.
   */
  totalFor?: (deviceIds: string[]) => string | null;
  /**
   * RFC-0241 rev. 2 — values one bucket row of the daily/hourly series (rows carry
   * their own timestamp, so hourly-band tariffs are exact here). Returns `null` for
   * a device that is not convertible. Only `state: 'complete'` carries an amount.
   */
  valuateBucket?: (
    deviceId: string,
    startTs: number,
    endTs: number,
    qty: number
  ) => { state: string; amount?: string } | null;
  /**
   * ED-1391 — the device's `item.money` (state + reason), or `null` when the device is
   * **outside the valuation scope** (Entrada / Transformadores — RFC-0241 Q8). Lets the
   * report tell "não valorado" (out of the R$ total) apart from "sem tarifa" (incomplete
   * coverage). Absent → the report treats `id in perDevice` as in scope.
   */
  itemMoney?: (deviceId: string) => { state: string; amount?: string; reason?: string } | null;
  /**
   * ED-1390 — years whose tariff trees were loaded for the valuation (the years spanned by
   * the dashboard period). A report that prices its own buckets (Report Device) stays in R$
   * for any period inside these years; outside them there is no tariff to price with.
   */
  tariffYears?: number[];
}

export interface DateRange { 
  start: ISODate; 
  end: ISODate; 
}

export interface BaseApiCfg {
  clientId?: string;
  clientSecret?: string;
  dataApiBaseUrl?: string;
  graphsBaseUrl?: string;
  timezone?: string;        // default: "America/Sao_Paulo"
  tbJwtToken?: string;      // required only for Settings writes
  ingestionToken?: string;  // NEW: token for data ingestion access
  /** Chamado quando o modal renova o token do Ingestion após um 401 (para o host guardar o novo). */
  onIngestionTokenRefreshed?: (token: string) => void;
}

export interface BaseUiCfg {
  theme?: 'light' | 'dark';
  width?: number | 'auto';  // default: 0.8 * viewport width
}

export interface OpenEnergyParams {
  deviceId: string;
  label?: string;
  gatewayId?: string;
  slaveId?: number;
  ingestionId?: string;
  date?: Partial<DateRange>;
  ui?: BaseUiCfg;
  api: BaseApiCfg;
}

// Energy fetcher type for dependency injection
export type EnergyFetcher = (args: {
  baseUrl: string;
  ingestionId: string;
  startISO: string;
  endISO: string;
  /**
   * Granularidade pedida (fetchers customizados podem honrar 1h/1d). No modo R$ do Report
   * Device é sempre '1h' e a série precisa voltar horária — senão o relatório sai físico.
   */
  granularity?: '1d' | '1h';
}) => Promise<any>;

export interface OpenDeviceReportParams {
  ingestionId: string;
  deviceId?: string;
  identifier?: string;    // NEW: replaces deviceLabel (device identifier/code)
  label?: string;         // NEW: replaces storeLabel (human-readable name)
  // 'water_level' = nível de tanque/caixa/cisterna (%) — dados do TB, exige `fetcher`
  domain?: 'energy' | 'water' | 'temperature' | 'water_level'; // NEW: data domain (default: 'energy')
  granularity?: '1d' | '1h'; // API data granularity (default: '1d')
  ui?: BaseUiCfg;
  api: BaseApiCfg;
  /**
   * Optional dependency injection (tests / non-Ingestion sources). With `money`, the R$ mode
   * calls it with `granularity: '1h'` in chunks of up to 10 days and REQUIRES an hourly (or
   * finer) series back: if the smallest gap between consecutive points is > 1 h (e.g. the
   * fetcher ignores `granularity` and returns one point per day), the report falls back to
   * physical + notice — never an R$ value marked complete from mis-bucketed data.
   */
  fetcher?: EnergyFetcher;
  /**
   * ED-1390 (RFC-0241 Part B) — R$ mode. Present (energy/water) → the whole report is in R$:
   * each hour is priced with `valuateBucket` (exact under hourly bands), days are the sum of
   * their hours. Falls back to the physical report + notice when: `itemMoney(ingestionId) ===
   * null` (e.g. Entrada/Transformadores); the period is outside `tariffYears`; or the fetcher
   * did not return an hourly series (see `fetcher`). Absent → physical (unchanged).
   */
  money?: AllReportMoneyConfig;
}

// Customer Totals fetcher type for dependency injection
export type CustomerTotalsFetcher = (args: {
  baseUrl: string;
  token: string;
  customerId: string;
  startISO: string;
  endISO: string;
}) => Promise<any[]>;

export interface StoreItem {
  id: string;           // ingestionId to match with API response (device.ingestionId)
  identifier: string;   // Display identifier (e.g., "SCMAL1230B")
  label: string;        // Display name (e.g., "McDonalds")
  groupLabel?: string;  // RFC-0182: Optional group for "todos" mode — triggers section headers
  // Per-device `exclude_groups_totals` SERVER_SCOPE attribute (raw JSON string or parsed object).
  // When a device is flagged for the report's group, it is excluded from the report so the
  // total reconciles with the dashboard KPIs (which honor it via getValorEfetivo in MAIN_VIEW).
  excludeGroupsTotals?: string | Record<string, unknown> | null;
  /** Temperatura: `offSetTemperature` do sensor (°C, somado a cada leitura bruta). */
  temperatureOffset?: number;
}

export interface OpenAllReportParams {
  customerId: string;
  domain?: 'energy' | 'water' | 'temperature'; // Data domain (default: 'energy')
  group?: string; // RFC-0182: e.g. 'lojas' | 'entrada' | 'area_comum' | 'todos' | 'climatizavel' | 'nao_climatizavel'
  /** Title of the group in the report heading. Default: the built-in title of `group`, else `group`. */
  groupTitle?: string;
  granularity?: '1d' | '1h'; // Granularidade inicial do seletor (default: '1h' p/ temperature, '1d' p/ os demais)
  ui?: BaseUiCfg;
  api: BaseApiCfg;
  itemsList?: StoreItem[]; // RFC-0182: Optional — if absent, maps directly from API response
  fetcher?: CustomerTotalsFetcher; // Optional dependency injection for testing
  debug?: 1 | 0; // Optional debug logging flag (1 = enabled, 0 = disabled)
  /**
   * Dashboard theme palette (createMyIOTheme) OU um mapa plano de CSS vars
   * (--myio-*). Aplicado no root da modal para herdar as cores do dashboard.
   */
  theme?: { cssVars(): Record<string, string> } | Record<string, string>;
  /** Nome do customer/shopping exibido no footer premium da modal. */
  customerName?: string;
  /**
   * RFC-0228 A6 — optional R$ money overlay. Absent → byte-identical to the
   * pre-A6 report. Present → an additive R$ column + honest DEC-8 footer total.
   */
  money?: AllReportMoneyConfig;
  /**
   * Temperatura: leituras (já com offset) fora desta faixa são DESCARTADAS antes das
   * médias — sensor com defeito manda negativos/absurdos. Default 15–40 °C
   * (DEFAULT_CLAMP_RANGE, o mesmo do modal de histórico).
   */
  temperatureValidRange?: { min: number; max: number } | null;
  /** Temperatura: faixa ideal do cliente (KPI "Fora da faixa ideal" + faixa no gráfico). */
  temperatureIdealRange?: { min: number; max: number } | null;
}

export interface OpenSettingsParams {
  deviceId: string;
  api: BaseApiCfg;
  ui?: BaseUiCfg;
  seed?: {
    label?: string; floor?: string; storeNumber?: string;
    meterId?: string; deviceRef?: string; guid?: string;
    maxDailyKwh?: number; maxNightKwh?: number; maxBusinessKwh?: number;
  };
}

export interface ModalHandle {
  close(): void;
  on(event: 'close'|'loaded'|'error', handler: (p?: any) => void): void;
}
