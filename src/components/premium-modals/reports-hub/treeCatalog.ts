/**
 * RFC-0239 / RFC-0210 phase D — Reports Hub catalog driven by the classification tree.
 *
 * The legacy catalog (catalog.ts) is a fixed list of `{domain}_{group}` items. A dashboard built
 * on the GCDR tree (domains → columns → deviceProfiles) has no fixed groups, so here the catalog
 * is derived from the tree: one item per column of each domain, plus a `todos` item (every column
 * of the domain) when the domain has more than one column. The destination is the same report
 * modal the legacy items open (openDashboardPopupAllReport, RFC-0182): `itemsList` carries only
 * the devices of the chosen column, `id` = ingestionId.
 *
 * Nothing here names a domain: codes, labels and columns come from the tree; which codes the
 * report modal can serve comes from the modal itself (ALL_REPORT_DOMAINS).
 */
import { ALL_REPORT_DOMAINS } from '../report-all/AllReportModal';
import { openDashboardPopupAllReport } from '../report-all/openDashboardPopupAllReport';
import type { OpenAllReportParams } from '../types';
import type { ParsedClassificationTree } from '../../../utils/devices/classificationTree';
import type { MyIOThemePalette } from '../../theme/types';
import { toReportStoreItem } from './items';
import { openReportsHub } from './openReportsHub';
import type {
  AllReportBase,
  GroupReportDomain,
  ReportDomain,
  ReportsCatalog,
  ReportsCatalogItem,
  ReportsHubContext,
  ReportsHubDevice,
  ReportsHubErrorEvent,
  ReportsHubHandle,
  ReportsHubHandlerDef,
  StoreItem,
} from './types';

/** Handler kind of every tree-driven item. */
export const TREE_REPORT_KIND = 'tree-group-report';
/** Reserved item id: every column of the domain (RFC-0210 D — "todos" aggregation suffix). */
export const TREE_REPORT_ALL_ID = 'todos';

/** What the catalog reads from a domain descriptor (`DOMAIN[code]`). All optional. */
export interface TreeReportDomainInfo {
  icon?: string;
  name?: string;
}

/** domain code → column key → devices (the `byDomainColumn` of classifyGcdrDevices). */
export type TreeReportClassified = Record<string, Record<string, ReadonlyArray<object>> | undefined>;

export interface TreeReportCatalogOptions {
  /**
   * Free-form enablement map `{ '<domainCode>_<columnKey>': boolean, '<domainCode>_todos': boolean }`
   * (widget setting `enabledReportItems`). Only booleans count.
   */
  enabledItems?: Record<string, unknown> | string | null;
  /** State of an item whose key is absent from `enabledItems` (setting `reportItemsDefault`). Default false. */
  itemsDefault?: boolean;
  /** Domain codes the report destination can serve. Default: the report modal's own list. */
  supportedDomains?: readonly string[];
}

export interface TreeReportCatalog {
  catalog: ReportsCatalog;
  /** Domain codes present in the catalog (tree order). */
  catalogDomains: string[];
  /** Resolved enablement of every item key (explicit flag, else `itemsDefault`). */
  enabledItems: Record<string, boolean>;
  /** Every `${domainCode}_${itemId}` key, in catalog order — handy to log for configuration. */
  itemKeys: string[];
  /** column key → devices of one domain. */
  getGroups(domainCode: string): Record<string, ReportsHubDevice[]>;
  /** `itemsList` of one item: the devices of that column only (`todos`: every column, labelled). */
  getItemsList(domainCode: string, itemId: string): StoreItem[];
  /** Report heading of one item (column label, or "Todos — <domain label>"). */
  getItemTitle(domainCode: string, itemId: string): string;
}

// Neutral card tints, cycled by column position (same family as the legacy catalog).
const TINTS: ReadonlyArray<{ bg: string; fg: string }> = [
  { bg: '#fff8e1', fg: '#f57f17' },
  { bg: '#e8f5e9', fg: '#2e7d32' },
  { bg: '#f3e5f5', fg: '#6a1b9a' },
  { bg: '#e1f5fe', fg: '#0277bd' },
  { bg: '#fff3e0', fg: '#e65100' },
  { bg: '#ede7f6', fg: '#4527a0' },
];
const ALL_TINT = { bg: '#e3f2fd', fg: '#1565c0' };

/** The setting is a free-form object; a TB textarea may deliver it as JSON text. Invalid → {}. */
function parseEnabledItems(raw: unknown): Record<string, unknown> {
  let v = raw;
  if (typeof v === 'string') {
    try {
      v = v.trim() ? JSON.parse(v) : null;
    } catch {
      return {};
    }
  }
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

const countLabel = (n: number): string => `${n} ${n === 1 ? 'dispositivo' : 'dispositivos'}`;

export function buildTreeReportCatalog(
  tree: ParsedClassificationTree | null | undefined,
  classified: TreeReportClassified | null | undefined,
  domainMap?: Record<string, TreeReportDomainInfo | undefined> | null,
  options: TreeReportCatalogOptions = {},
): TreeReportCatalog {
  const supported = options.supportedDomains ?? ALL_REPORT_DOMAINS;
  const flags = parseEnabledItems(options.enabledItems);
  const fallback = options.itemsDefault === true;
  const domains = (tree?.domains || []).filter((d) => d && supported.includes(d.code));

  const devicesOf = (code: string, columnKey: string): ReportsHubDevice[] =>
    ((classified?.[code]?.[columnKey] as ReportsHubDevice[] | undefined) || []).slice();

  const catalog: ReportsCatalog = [];
  const enabledItems: Record<string, boolean> = {};
  const itemKeys: string[] = [];

  const push = (code: string, items: ReportsCatalogItem[], item: ReportsCatalogItem): void => {
    const key = `${code}_${item.id}`;
    const v = flags[key];
    enabledItems[key] = typeof v === 'boolean' ? v : fallback;
    itemKeys.push(key);
    items.push(item);
  };

  for (const d of domains) {
    const info = domainMap?.[d.code];
    const domainLabel = d.label || info?.name || d.code;
    const items: ReportsCatalogItem[] = [];
    let total = 0;
    (d.columns || []).forEach((c, i) => {
      // `todos` is reserved for the aggregate; a column with that key keeps its own data there.
      if (c.key === TREE_REPORT_ALL_ID) return;
      const n = devicesOf(d.code, c.key).length;
      total += n;
      push(d.code, items, {
        id: c.key,
        label: c.label || c.key,
        description: countLabel(n),
        icon: info?.icon || '📄',
        tint: TINTS[i % TINTS.length],
        kind: TREE_REPORT_KIND,
      });
    });
    if (items.length > 1) {
      push(d.code, items, {
        id: TREE_REPORT_ALL_ID,
        label: 'Todos Dispositivos',
        description: `${domainLabel} · ${countLabel(total)}`,
        icon: '📋',
        tint: ALL_TINT,
        kind: TREE_REPORT_KIND,
      });
    }
    if (!items.length) continue;
    catalog.push({
      id: d.code as ReportDomain,
      label: info?.icon ? `${info.icon} ${domainLabel}` : domainLabel,
      items,
    });
  }

  const domainNode = (code: string) => domains.find((d) => d.code === code);

  const getGroups = (code: string): Record<string, ReportsHubDevice[]> => {
    const out: Record<string, ReportsHubDevice[]> = {};
    (domainNode(code)?.columns || []).forEach((c) => {
      out[c.key] = devicesOf(code, c.key);
    });
    return out;
  };

  const getItemsList = (code: string, itemId: string): StoreItem[] => {
    const node = domainNode(code);
    if (!node) return [];
    const d = code as GroupReportDomain;
    if (itemId === TREE_REPORT_ALL_ID) {
      return node.columns.flatMap((c) =>
        devicesOf(code, c.key).map((dev) => toReportStoreItem(dev, d, c.label || c.key)),
      );
    }
    if (!node.columns.some((c) => c.key === itemId)) return [];
    return devicesOf(code, itemId).map((dev) => toReportStoreItem(dev, d, null));
  };

  const getItemTitle = (code: string, itemId: string): string => {
    const node = domainNode(code);
    if (!node) return itemId;
    if (itemId === TREE_REPORT_ALL_ID) return `Todos Dispositivos — ${node.label || code}`;
    return node.columns.find((c) => c.key === itemId)?.label || itemId;
  };

  return {
    catalog,
    catalogDomains: catalog.map((d) => d.id),
    enabledItems,
    itemKeys,
    getGroups,
    getItemsList,
    getItemTitle,
  };
}

export interface OpenTreeReportsHubParams extends TreeReportCatalogOptions {
  tree: ParsedClassificationTree | null | undefined;
  classified: TreeReportClassified | null | undefined;
  /** Domain descriptors by code (`DOMAIN`), for icon / fallback name. */
  domainMap?: Record<string, TreeReportDomainInfo | undefined> | null;
  /** Report base (customerId, api.*, ui). Read at selection, so rotated tokens are picked up. */
  getAllReportBase(): AllReportBase;
  /** Awaited at selection, before `getAllReportBase` (e.g. refresh a token). A rejection shows the card error. */
  ensureReady?(domainCode: string, signal: AbortSignal): Promise<unknown> | unknown;
  /** Extra report params of one domain (e.g. value ranges). Optional extension point. */
  getReportExtras?(domainCode: string): Partial<OpenAllReportParams> | null | undefined;
  /** Tab shown first (e.g. the dashboard's active domain) when it has a visible item. */
  initialDomain?: string | null;
  theme?: MyIOThemePalette;
  themeMode?: 'light' | 'dark';
  customerName?: string;
  document?: Document;
  toggle?: boolean;
  /** Report destination. Default: openDashboardPopupAllReport. */
  openAllReport?(params: OpenAllReportParams): unknown;
  onOpenReport?(e: { domain: string; item: string; itemsCount: number }): void;
  onError?(e: ReportsHubErrorEvent): void;
}

/** Opens the Reports Hub with the catalog of `buildTreeReportCatalog`. */
export function openTreeReportsHub(params: OpenTreeReportsHubParams): ReportsHubHandle {
  const built = buildTreeReportCatalog(params.tree, params.classified, params.domainMap, params);
  const open = params.openAllReport ?? openDashboardPopupAllReport;
  const counts = new Map<string, number>();

  const handler: ReportsHubHandlerDef = {
    isAvailable: (_ctx, domain) => built.catalogDomains.includes(domain),
    async prepare({ domain, item, visual, signal }) {
      await params.ensureReady?.(domain, signal);
      const base = params.getAllReportBase();
      const itemsList = built.getItemsList(domain, item.id);
      counts.set(`${domain}_${item.id}`, itemsList.length);
      const extras = params.getReportExtras?.(domain) || {};
      const theme = visual.palette ?? base.theme;
      const customerName = visual.customerName || base.customerName;
      return () => {
        open({
          ...base,
          ...extras,
          domain: domain as GroupReportDomain,
          group: item.id,
          groupTitle: built.getItemTitle(domain, item.id),
          itemsList,
          ...(theme ? { theme } : {}),
          ...(customerName ? { customerName } : {}),
        });
      };
    },
  };

  const context: ReportsHubContext = {
    domains: built.catalogDomains as GroupReportDomain[],
    getGroups: (d) => built.getGroups(d),
    getAllReportBase: () => params.getAllReportBase(),
  };

  const initial = params.initialDomain && built.catalogDomains.includes(params.initialDomain)
    ? (params.initialDomain as ReportDomain)
    : undefined;

  return openReportsHub({
    context,
    catalog: built.catalog,
    catalogDomains: built.catalogDomains,
    enabledItems: built.enabledItems,
    handlers: { [TREE_REPORT_KIND]: handler },
    ...(initial ? { initialDomain: initial } : {}),
    theme: params.theme,
    themeMode: params.themeMode,
    customerName: params.customerName,
    document: params.document,
    toggle: params.toggle,
    onOpenReport: (e) =>
      params.onOpenReport?.({ ...e, itemsCount: counts.get(`${e.domain}_${e.item}`) ?? 0 }),
    onError: params.onError,
  });
}
