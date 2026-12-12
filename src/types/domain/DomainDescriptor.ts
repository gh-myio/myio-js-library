/**
 * Base domain descriptor — the shared contract for every core MYIO domain.
 *
 * Presentation/metadata ONLY. Widget data-binding (valueField, timestampField,
 * eventReady, cacheKey, format functions, …) deliberately lives in the consuming
 * component's own config, NOT here — keeps this descriptor lean and reusable.
 *
 * Each domain (energy/water/temperature) provides a narrowed type + a value
 * (with its defaults) by extending this — see ./energy, ./water, ./temperature.
 */

/** Stable domain codes (the "enum" values). */
export const DOMAIN_CODES = ['energy', 'water', 'temperature'] as const;

/** A core domain code. */
export type DomainCode = (typeof DOMAIN_CODES)[number];

export interface DomainDescriptor {
  /** Stable key — the enum value (e.g. 'energy'). */
  code: DomainCode;
  /** Display name, PT-BR (e.g. 'Energia'). */
  name: string;
  /** Display name, EN (e.g. 'Energy'). */
  nameEn?: string;
  /** Short uppercase abbreviation (e.g. 'EN' | 'AG' | 'TMP'). */
  sigla: string;
  /** Display emoji icon (e.g. '⚡'). */
  icon: string;
  /** Token for the deviceIcons / SVG icon system (e.g. 'energy'). */
  iconToken?: string;
  /** Measurement unit symbol (e.g. 'kWh' | 'm³' | '°C'). */
  unit: string;
  /** Instantaneous unit symbol (e.g. 'kW' | 'L'). */
  unitInstant?: string;
  /** Large-scale unit symbol (e.g. 'MWh' | 'dam³'). */
  unitLarge?: string;
  /** Value at/above which `unitLarge` should be used. */
  largeUnitThreshold?: number;
  /** Default decimal places for display. */
  decimalPlaces?: number;
  /** Default chart type for the domain. */
  chartType?: 'bar' | 'line';
  /** Theme accent color (CSS color), optional. */
  color?: string;
  /** Display order (energy < water < temperature). */
  order?: number;

  // --- Engine binding (lets a generic controller stay domain-agnostic) ---
  /** Raw telemetry data-key holding this domain's primary value (e.g. 'consumption'). */
  valueField?: string;
  /** CustomEvent name carrying this domain's summary (e.g. 'myio:energy-summary-ready'). */
  summaryEvent?: string;
  /**
   * How a dashboard obtains this domain's values from the Data Apps API:
   *  - 'customer-totals' (default when omitted): one per-customer totals call for the domain;
   *  - 'device-latest': one call per device, latest point of the series.
   * Lets the controller pick the fetch strategy without comparing domain codes.
   */
  valueSource?: 'customer-totals' | 'device-latest';
  /**
   * Classification-tree column keys a dashboard shows stacked in ONE layout column, top to
   * bottom (each inner list = one stack). Columns not listed keep a column of their own; a key
   * absent from the customer's tree is ignored. The stack sits where its first tree column was.
   */
  columnStacks?: string[][];

  // --- Card / grid binding (what a device card of this domain shows and opens) ---
  /**
   * Nature of the primary value:
   *  - 'accumulated' (default when omitted): a quantity over the period — sums, shares (%);
   *  - 'instant': a reading — never summed, no share, a missing reading is not zero.
   */
  measureKind?: 'accumulated' | 'instant';
  /** Noun of the measure for filter / summary texts (e.g. 'Consumo' | 'Temperatura'). */
  measureLabel?: string;
  /** Singular / plural noun of a device, used where a total makes no sense (e.g. ['sensor', 'sensores']). */
  deviceNoun?: [string, string];
  /** Readings outside this range are discarded as invalid (sensor fault) in reports. */
  validRange?: { min: number; max: number };
  /** Customer attribute names (case-insensitive) holding the ideal range of an instant domain. */
  idealRangeKeys?: { min: string; max: string };
  /**
   * Device type the card renders a profile as when the card's own table does not list that
   * profile (icon, unit and value formatting). The classification tree may file any profile under
   * a domain; without this the card would treat it as a generic, unit-less device.
   */
  cardType?: string;
  /** Which kind of device a `deviceProfile` of this domain is (drives card fields and modals). */
  deviceKinds?: {
    /** Kind of every profile no rule matches. */
    default: DomainDeviceKind;
    rules?: DomainDeviceKindRule[];
  };

  // --- Breakdown binding (how the info panel adds this domain's columns up) ---
  /**
   * Present when one column measures the whole and the others are its parts. Absent → the
   * columns are peers: plain shares of their sum, no residual, no validation.
   */
  breakdown?: DomainBreakdownRule;

  // --- Selection dock binding (how the footer shows and compares devices of this domain) ---
  /**
   * How a unit choice of the customer's measurement settings
   * (`measurementDisplaySettings[code].unit`) renders the base value (which is in `unit`).
   */
  displayUnits?: Record<string, DomainDisplayUnit>;
  /** Unit choice and decimals when the customer has no measurement settings for the domain. */
  displayDefault?: { unit: string; decimalPlaces: number };
  /** Which comparison modal the selection dock opens for devices of this domain. */
  comparison?: DomainComparisonRule;
}

/** One selectable display unit of a domain: shown value = base × `factor` + `offset`. */
export interface DomainDisplayUnit {
  symbol: string;
  factor?: number;
  offset?: number;
  /** At / above this base value the unit `scaleTo` is used instead (unless the setting forces the unit). */
  scaleAt?: number;
  scaleTo?: string;
}

/**
 * Comparison of several devices of a domain:
 *  - 'consumption': the period series of each device through the charts SDK;
 *  - 'readings': the hourly reading series of each device (sensor offset applied by the modal).
 */
export interface DomainComparisonRule {
  modal: 'consumption' | 'readings';
  /** Series name: `readingType` of the consumption modal / path segment of the readings endpoint (default: the domain code). */
  readingType?: string;
}

/**
 * Reference / parts rule of a domain's breakdown. The classification tree carries no role per
 * column, so the reference column is found by `deviceProfile`: it is the tree column that holds
 * any of `referenceProfiles`.
 */
export interface DomainBreakdownRule {
  /** deviceProfiles (upper-case) of the meters that measure the whole (the 100 % reference). */
  referenceProfiles: string[];
  /** Label of the residual entry (reference − Σ parts). Absent → no residual entry. */
  residualLabel?: string;
  /** Emoji of the residual entry. */
  residualIcon?: string;
  /** Fraction of the reference the parts may exceed it by before it is flagged (default 0.02). */
  tolerance?: number;
}

/**
 * Kind of device behind a card:
 *  - 'meter': accumulates a quantity (consumption chart / report from the Data Apps API);
 *  - 'tank': level of a reservoir (ThingsBoard timeseries);
 *  - 'thermostat': instantaneous reading with an ideal range.
 */
export type DomainDeviceKind = 'meter' | 'tank' | 'thermostat';

/** `deviceProfile` → kind. A profile matches by exact code or by prefix (upper-cased). */
export interface DomainDeviceKindRule {
  kind: DomainDeviceKind;
  profiles?: string[];
  prefixes?: string[];
  /** Report `domain` for this kind when it is not the domain code (e.g. a level report). */
  reportDomain?: string;
  /** ThingsBoard timeseries key holding the level as a 0–1 fraction. */
  levelKey?: string;
  /** ThingsBoard timeseries keys the level modal reads. */
  telemetryKeys?: string[];
}

/** Map of every core domain to its descriptor. */
export type DomainMap = Record<DomainCode, DomainDescriptor>;
