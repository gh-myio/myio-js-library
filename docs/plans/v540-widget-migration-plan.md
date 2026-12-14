# v-5.4.0 Widget Migration Plan — Shopping dashboard v-5.2.0 → v-5.4.0

- **Created**: 2026-12-10
- **Branch**: `feat/v540-widget-migration` (one commit per slice; PR to `desenv`; Jira ED-1524).
  S0–S4 were first written uncommitted on `desenv` and moved to this branch unchanged.
- **Source**: `src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/` — 7 widgets
  (`MAIN_VIEW`, `TELEMETRY`, `TELEMETRY_INFO`, `MENU`, `HEADER`, `FOOTER`, `ALARM`)
- **Target**: `src/thingsboard/main-dashboard-shopping/v-5.4.0/` (single `controller.js` + `template.html`)
- **Builds on**: RFC-0201 (umbrella sync), RFC-0209 (slim agnostic controller), RFC-0210 (settings
  parity), RFC-0211 (menu/footer/grid/info parity), RFC-0214 (header buttons + orchestrators),
  RFC-0215 (settings hub), RFC-0207 (classification single source), RFC-0243 (settings live update).
  Nothing here contradicts a decision recorded in those RFCs; where this plan picks between open
  alternatives it says so in § Open questions.

> **Status column legend** — `done` (built + tested in this working tree), `partial` (some of the
> slice landed; the remainder is listed), `not started`. This file is the truthful record of
> progress: it is updated at the end of every slice.

---

## 1. Where v-5.4.0 actually is today (verified by reading the code, 2026-12-10)

RFC-0201 and the project notes describe v-5.4.0 as a 1.1k-line controller missing the orchestrators.
That is stale. The controller is now **3 512 lines** and already has:

| Area | State in `v-5.4.0/controller.js` (before this plan) |
|---|---|
| Device source | GCDR `/devices` (paginated), **not** the TB datasource. Classified by `deviceProfile` through the RFC-0047 tree (`parseClassificationEntities` → `profileIndex`). |
| Sections / grids | Generated from the tree: one section per domain, one `createTelemetryGridShoppingComponent` per column, one lazy `createTelemetryInfoShoppingComponent` per domain. |
| Values | Data Apps API: `/telemetry/customers/{id}/{domain}/devices/totals` joined by `slaveId+centralId`; per-device `/temperature` for one hard-coded domain code (`TEMPERATURE_DOMAIN_CODES = ['temperature']`). |
| Menu | `createMenuShoppingComponent`, tabs from the tree, shopping name, settings hub (RFC-0215, 8 options; 3 SuperAdmin modals are ~1 150 lines **inline** in the controller). |
| Header | `createHeaderShoppingComponent` with 🔔/🎫/✏️ buttons + badges (RFC-0214). Hover tooltips are ~130 lines **inline** in the controller. |
| Orchestrators | `AlarmServiceOrchestrator` built **inline** (reduced shape), `AnnotationServiceOrchestrator` and `TicketServiceOrchestrator` via the lib. |
| Footer | `createFooterComponent` + ingestion token for the comparison modal (RFC-0211). |
| Alarm view | `template.html` declares `alarm_content` / `#alarmContentContainer`; **nothing mounts in it**. |
| Missing globals | `MyIOAuthContext`, `STATE.itemsBase`, `MyIOOrchestrator.gcdrDeviceNameMap`, `MyIOOrchestrator.filterAlarmsToOrchestratedDevices`. |

So the remaining work is (a) closing real functional gaps, (b) moving the logic that still lives in
the controller into library components, and (c) removing the last domain literal from the controller.

## 2. Inventory — v-5.2.0 widgets

Sizes are `controller.js` line counts. "Lib bridge" = symbols read through `window.MyIOUtils`
(only MAIN_VIEW touches `window.MyIOLibrary` in v-5.2.0).

### 2.1 MAIN_VIEW (13 619 lines)

- **Responsibilities**: `window.MyIOUtils` bridge (`LIB_SYMBOLS`, ~95 symbols) and helpers (theme,
  measurement formatting, deep links, feature visibility, token keep-alive); `MyIOOrchestrator`
  (busy overlay, period, `fetchAndEnrich`, `hydrateDomain`, `emitProvide`, token manager);
  `window.STATE` per domain with fixed groups (`populateState*`, `buildSummary*`,
  `categorizeItemsByGroup*`); item construction (`buildMetadataMapFromCtxData`,
  `createOrchestratorItem`); service orchestrators (alarm, annotation, ticket, work-order,
  incident); `MyIOAuthContext`; alarm new/closed toasts + alarm day map; contract validation;
  goals / "Metas e Tarifas" / R$ money mode (RFC-0241); RFC-0243 settings-live hub; RFC-0234 GCDR
  classification store; ED-1354 wells; **RFC-0240 manual-device provisioner (out of scope)**.
- **Globals written**: `MyIOUtils`, `MyIOOrchestrator`, `MyIOOrchestratorData[domain]`,
  `MyIOOrchestratorState`, `STATE`, `CONTRACT_STATE`, `AlarmServiceOrchestrator`,
  `AnnotationServiceOrchestrator`, `TicketServiceOrchestrator`, `WorkOrderServiceOrchestrator`,
  `IncidentServiceOrchestrator`, `MyIOAuthContext`, plus internal `__myio*` flags.
- **Events dispatched (main ones)**: `myio:dashboard-state`, `myio:theme-changed`,
  `myio:update-date`, `myio:telemetry:provide-data`, `myio:telemetry:clear`, `myio:state:ready`,
  `myio:domain:fetch-complete`, `myio:energy-summary-ready`, `myio:alarms-updated`,
  `myio:annotations-ready`, `myio:tickets-gate-changed`, `myio:orchestrated-devices-updated`,
  `myio:user-info-ready`, `myio:feature-visibility-ready`, `myio:measurement-settings-updated`,
  `myio:value-display-mode-updated`, `myio:money-valuation-ready`, `myio:goals-updated`,
  `myio:tariffs-updated`, `myio:orchestrator:ready`, `myio:contract:loaded`,
  `myio:alarm-content-activated`.
- **Events consumed**: `myio:dashboard-state`, `myio:update-date`, `myio:telemetry:request-data`,
  `myio:widget:register` / `ready`, `myio:device-status-filter`, `myio:annotation-clicked`,
  `myio:internal-support-rule-changed`, `myio:tariffs-updated`, settings-changed / settings-closed.
- **Settings**: `customerTB_ID`, `tbBaseUrl`, `dataApiHost`, `homologMode`, `alarmsApiBaseUrl`,
  `gcdrApiBaseUrl`, `debugMode`, `domainsEnabled`, `excludeDevicesAtCountSubtotalCAG`,
  `shortDelayMinsToBypassOfflineStatus`, `chartsBaseUrl`, `maxSelection`,
  `enableTemperatureApiDataFetch`, `enableContractValidation`, `enableDeviceDataExport`,
  `enableAnnotationsOnboarding`, `enableReportButton`, `enabledReportItems`,
  `defaultThemeMode` / `darkMode` / `lightMode`, `goals*`, `delayTimeConnectionInMinsTo*`,
  `freshdeskApiKey` / `Domain` / `WidgetId`.
- **Customer SERVER_SCOPE**: `integration_setup` (ingestion + GCDR ids/keys, with legacy flat
  fallbacks), `alarmNotificationsEnabled`, `showOfflineAlarms`, `isInternalSupportRule`,
  `tickets_enabled`, `tickets_only_to_myio`, `customerDefaultDashboard`, `canShowDemandButtons`,
  `includeManualStoresInLojas`, `moneyCategoryRule`, `exclude_groups_totals`,
  `measurementDisplaySettings`, contract counts. **USER scope**: `isUserAdmin`, `isHolding`,
  `restrict_view`.
- **Domain hard-coding**: fixed `['energy','water','temperature']` lists in ~10 places, one
  datasource alias per domain, per-domain builders with fixed group names, water profile branches,
  `3F_MEDIDOR` store rule, temperature defaults.

### 2.2 TELEMETRY (8 183 lines)

- **Responsibilities**: device cards (`renderCardComponentV5`) with selection + drag; badges (alarm
  with offline filtering, ticket, incident, work-order, annotation indicator); search, 4 sorts,
  filter modal (quick filters, min/max range, stats); card actions routed by device profile
  (energy / water-tank / temperature modals, report, settings with deep link); header export
  (PDF/XLS/CSV); manual-device "+", telemetry import, presetup gateway; GCDR sync job (RFC-0195);
  totals sent to TELEMETRY_INFO; money mode; busy modal; RFC-0243 card highlight.
- **Dispatches**: `myio:widget:register` / `ready`, `myio:telemetry:update`,
  `myio:telemetry:provide-water`, `myio:telemetry:request-data`,
  `myio:telemetry-alarm-filter-changed`, `myio:telemetry-annotation-filter-changed`.
- **Consumes**: `myio:telemetry:provide-data`, `myio:update-date`, `myio:dashboard-state`,
  `myio:telemetry:clear`, `myio:alarms-updated`, `myio:tickets-ready`, `myio:incidents-updated`,
  `myio:work-orders-ready`, `myio:offline-alarms-toggle`, `myio:global-alarm-filter`,
  `myio:global-annotation-filter`, `myio:group-filter-changed`, measurement / money events,
  `myio:open-device-settings`.
- **Settings**: `labelWidget`, `DOMAIN`, `waterContext`, `manualDevicesWidget`, presetup keys.
- **Domain hard-coding**: `labelWidget` → STATE group map, tank / thermostat profile branches,
  quick-filter categories by profile, bathroom keywords, 15–40 °C clamp.

### 2.3 TELEMETRY_INFO (5 678 lines)

- **Responsibilities**: category cards + total, residual "Área Comum" / PNM, ±2 % validation, pie
  chart + expanded modal, per-card (i) tooltips with device lists and export footer, group filter
  (RFC-0196), drag-to-footer, alarm-filter banner, money mode, taxonomy-driven category visibility.
- **Dispatches**: `myio:group-filter-changed`, `myio:telemetry:update` (`request_refresh`).
- **Consumes**: `myio:telemetry:update`, `myio:telemetry:provide-data`,
  `myio:telemetry:provide-water`, `myio:telemetry:clear`, `myio:update-date`, alarm-filter,
  measurement and money events.
- **Settings**: `DOMAIN`, `labelWidget`, `modalTitle`, `showDevicesList`, `waterIncludeBathrooms`,
  `chartColors.*`, `waterChartColors.*`.

### 2.4 MENU (3 631 lines)

- **Responsibilities**: tabs from `settings.links`, navigation (TB states or `[data-content-state]`
  fallback), hash deep links (ED-1400), `restrict_view` (RFC-0233), collapse + tooltips, user info
  and logout, settings hub (RFC-0108/0215) incl. three inline SuperAdmin modals, Reports Hub
  (RFC-0181/0239), goals modal, theme toggle, library version checker.
- **Dispatches**: `myio:dashboard-state {tab: domain}`, `myio:menu-toggle`,
  `myio:*-settings-updated`, `myio:contract-devices-updated`, `myio:integration-setup-updated`.
- **Consumes**: `myio:feature-visibility-ready`, `myio:user-info-ready`, `myio:open-goals-modal`,
  `myio:theme-changed`.
- **Settings**: `links[] {content, stateId, enableLink}`.

### 2.5 HEADER (3 276 lines)

- **Responsibilities**: date-range picker, Carregar / Limpar, general report, kWh/m³ ↔ R$ switch,
  device-status slider, 🔔 bell (rich hover panel, persisted toggles, global alarm filter),
  🎫 tickets (tooltip, FreshWorks widget, new-ticket wizard, detail modal, gate), ✏️ annotations
  (badge, panel, filter), `restrict_view`, RFC-0152b bootstrap fallback. No KPI cards.
- **Dispatches**: `myio:update-date`, `myio:alarm-filter-change`, `myio:global-alarm-filter`,
  `myio:global-annotation-filter`, `myio:offline-alarms-toggle`,
  `myio:internal-support-rule-changed`, `myio:device-status-filter`, `myio:telemetry:clear`.
- **Consumes**: `myio:dashboard-state`, summary / data-ready events, `myio:alarms-updated`,
  `myio:tickets-ready`, `myio:annotations-*`, `myio:closed-alarms-toggle`.
- **Settings**: `labelWidget` only.

### 2.6 FOOTER (1 950 lines)

- **Responsibilities**: selection dock on `MyIOSelectionStore` (chips, totals / average, mixed-unit
  and limit alerts, scroll arrows, hover zoom), group drop and single drop, measurement-aware
  formatting, money mode, comparison modals (energy/water via `openDashboardPopupEnergy`,
  temperature via `openTemperatureComparisonModal` with an ingestion fetcher + sensor offsets).
- **Dispatches**: none. **Consumes**: `myio:dashboard-state`, measurement / money events, store
  events.
- **Note**: the widget does **not** use `createFooterComponent`; it is a hand-written dock. It also
  carries a hard-coded credential fallback — never copied.

### 2.7 ALARM (741 lines)

- **Responsibilities**: thin wrapper around `createAlarmsNotificationsPanelComponent`. What the
  widget adds is the data layer: `AlarmService` configuration, fetch (active states without date
  filter; CLOSED within the period), enrichment of opaque `source` ids into device names, filter to
  orchestrated devices, stats from the API summary, 7-day trend, auto-refresh, batch
  ack / escalate / snooze / close → `AlarmServiceOrchestrator.refresh()`, alarm-rules map button.
- **Consumes**: `myio:theme-changed`, `myio:alarm-filter-change`, `myio:alarm-content-activated`,
  `myio:closed-alarms-toggle`, `myio:alarms-updated`, `myio:orchestrated-devices-updated`,
  `myio:offline-alarms-toggle`.
- **Settings**: `labelWidget`, `defaultTab`, `showCustomerName`, `refreshIntervalSeconds`,
  `cacheIntervalSeconds`, `maxAlarmsVisible`, `enableDebugMode`.

## 3. Gap table — v-5.2.0 capability vs v-5.4.0 (before this plan)

| # | Capability (v-5.2.0 owner) | v-5.4.0 before | Slice |
|---|---|---|---|
| G1 | `AlarmServiceOrchestrator` full shape: `deviceAlarmTypes`, `getAlarmTypesForDevice`, `source` normalisation, `myio:alarms-updated` dispatch, new/closed diff (MAIN_VIEW) | Reduced inline build; **never dispatches `myio:alarms-updated`**, so nothing refreshes after `refresh()` | S1 |
| G2 | Card alarm badges appear when alarms arrive after the cards rendered (TELEMETRY) | Badge only computed at card render time | S1 |
| G3 | `STATE.itemsBase`, `gcdrDeviceNameMap`, `filterAlarmsToOrchestratedDevices` (MAIN_VIEW) | Absent | S2 |
| G4 | Controller free of domain literals | `TEMPERATURE_DOMAIN_CODES = ['temperature']`; classification/summary helpers inline | S2 |
| G5 | `MyIOAuthContext` (RFC-0199) (MAIN_VIEW) | Absent | S3 |
| G6 | Header hover panels for bell / tickets / annotations (HEADER) | Present but inline in the controller | S4 |
| G7 | Alarm view: panel, fetch, enrichment, batch actions, auto-refresh (ALARM) | Container exists, nothing mounted, no menu entry | S5 |
| G8 | Footer follows the dashboard theme (FOOTER) | Controller passes `themeMode`; the component param is `theme` → ignored | S0 |
| G9 | Footer clears selection on tab change for any domain (FOOTER) | Component has a fixed domain list | S0 |
| G10 | Menu: Reports Hub, goals, logout, version checker, theme toggle, `restrict_view`, deep links (MENU) | Tabs, name, settings hub only | S6 |
| G11 | Header: load enabled per domain from data, alarm-tab date filter, value-mode switch, device-status filter, ticket wizard (HEADER) | Component only loads for two fixed domain codes | S7 |
| G12 | Grid: card entity fields per profile, quick filters / range / stats, action routing per profile, incident / work-order / annotation badges, group filter, export period (TELEMETRY) | Search, sort, checklist, export, alarm + ticket badges, generic actions | S8 |
| G13 | Info: group filter, tooltips with device lists, drag to footer, alarm-filter banner, residual % base (TELEMETRY_INFO) | Cards + pie + modal, plain `title` tooltips | S9 |
| G14 | Footer: measurement-aware formatting, group drop, bare-id drop, scroll arrows, temperature comparison fetcher (FOOTER) | Chips, totals, alerts, comparison via `openDashboardPopupEnergy` | S10 |
| G15 | Three SuperAdmin modals (integration, default dashboard, client config) as reusable code (MENU) | ~1 150 lines inline in the v-5.4.0 controller | S11 |
| G16 | Money mode R$ (RFC-0241), settings-live hub (RFC-0243), contract validation, wells (ED-1354), work orders, incidents, GCDR sync job (RFC-0195) | Absent | follow-ups (§ 7) |
| G17 | Manual-device provisioner (RFC-0240 / RFC-0244) | Absent | **out of scope** (§ 7) |

## 4. Component breakdown

### 4.1 Existing components — what each absorbs

| Component | Absorbs | Change |
|---|---|---|
| `src/components/telemetry-grid-shopping/` | TELEMETRY cards, filters, badges | S1: refresh alarm badges on `myio:alarms-updated`. S8: entity builder, quick filters, more badges. |
| `src/components/telemetry-info-shopping/` | TELEMETRY_INFO | S9. |
| `src/components/header-shopping/` | HEADER | S4: `attachHeaderShoppingNotifTooltips`. S7: `loadableDomains`, alarm-tab date filter, status slider, global filters, `restrict_view`, taxonomy chip. |
| `src/components/menu-shopping/` | MENU chrome | S0: `myio:dashboard-state` carries the domain in `tab`. S6: reports / logout / version checker. |
| `src/components/settings-hub/` | MENU settings hub | S11: the three custom modals move next to `openSettingsHubModal`. |
| `src/components/footer/` | FOOTER | S0: agnostic domain handling. S10. |
| `src/components/AlarmsNotificationsPanel/` | ALARM UI | Unchanged; wrapped by the new alarms view (S5). |
| `src/components/gcdr-auth/` | `MyIOAuthContext` | S3: `bootstrapMyIOAuthContext`. |
| `src/services/alarm/` | `AlarmService` (already there) | S1: gains the device-keyed orchestrator. |

### 4.2 New components and their public API

**`src/services/alarm/AlarmServiceOrchestrator.ts`** (S1) — port of MAIN_VIEW
`_buildAlarmServiceOrchestrator` / `_filterAlarmsToOrchestratedDevices`, without the unrelated side
effects that v-5.2.0 nests inside it (annotation orchestrator init, annotation-click handler).

```ts
createAlarmServiceOrchestrator(alarms: RawCustomerAlarm[], opts?: { refresh?: () => Promise<void> }): AlarmServiceOrchestratorInstance
// instance: alarms, deviceAlarmMap, deviceAlarmTypes, getAlarmCountForDevice(id),
//           getAlarmsForDevice(id), getAlarmTypesForDevice(id), refresh()
isOfflineAlarm(alarm): boolean
countVisibleAlarms(alarms, { showOffline }): number
filterAlarmsToDevices(alarms, knownDeviceIds: { has(id): boolean; size: number }): RawCustomerAlarm[]
diffAlarms(previous: Map<string, RawCustomerAlarm> | null, current: RawCustomerAlarm[]): { added, closed, currentMap }
```

**`src/components/shopping-dashboard/`** (S2) — the tree-driven data engine the controller has
inline today. Pure functions; no domain literals; fetch is injected.

```ts
gcdrDeviceToMeta(device): ShoppingDeviceMeta
classifyGcdrDevices(devices, tree): { byDomainColumn, unknown, unknownProfiles }
toTelemetryDevice(meta): TelemetryDevice
summarizeDomainDevices(devices): { totalDevices, totalConsumption, globalAvg }
summarizeColumns(domainNode, classified): Record<columnKey, { total }>
buildItemsBase(tree, classified): ShoppingDeviceMeta[]            // → window.STATE.itemsBase
buildGcdrDeviceNameMap(items): Map<gcdrDeviceId, label>          // → MyIOOrchestrator.gcdrDeviceNameMap
createTotalsValueResolver(rows): ValueResolver                    // slaveId+centralId, ingestionId fallback
createLatestReadingResolver(entries): ValueResolver
fetchDomainTotalsResolver({ dataApiHost, ingestionCustomerId, domainCode, period, token, fetchImpl })
fetchLatestReadingResolver({ dataApiHost, devices, period, token, valuePath, fetchImpl })
applyResolvedValues(devices, resolver): number                    // returns how many got a value
```

`DomainDescriptor` (`src/types/domain/DomainDescriptor.ts`) gains the optional engine-binding field
`valueSource?: 'customer-totals' | 'device-latest'` (its own doc-comment already reserves that
section for "lets a generic controller stay domain-agnostic"). The controller asks the descriptor
instead of comparing against a domain code.

**`bootstrapMyIOAuthContext`** in `src/components/gcdr-auth/` (S3) — port of MAIN_VIEW
`_initAuthContext`: resolves the TB user (`/api/auth/user`), grants `allowAll` to `TENANT_ADMIN` /
super admin, otherwise initialises from GCDR assignments. Never throws; on failure the context stays
unset (callers already treat a missing context as "no permission").

```ts
bootstrapMyIOAuthContext(cfg: { gcdrApiBaseUrl, gcdrApiKey, gcdrTenantId?, gcdrCustomerId?, tbBaseUrl,
  jwtToken, currentUserEmail?, isSuperAdmin?, fetchImpl?, init?, logger? }): Promise<MyIOAuthContext | null>
```

**`attachHeaderShoppingNotifTooltips`** in `src/components/header-shopping/` (S4).

```ts
attachHeaderShoppingNotifTooltips({ root, getAlarms, getShowOfflineAlarms, getTickets, onTicketOpen,
  alarmTooltip?, getAnnotationsPanel? }): { destroy(): void }
```

**`src/components/shopping-alarms/`** (S5) — the ALARM widget as a component.

```ts
createShoppingAlarmsView({ container, themeMode, alarmService?, createPanel?, getCustomerId,
  getPeriod?, getUserEmail?, getDeviceNameMaps?, getKnownAlarms?, filterAlarms?,
  refreshOrchestrator?, openAlarmDetails?, onOpenRulesMap?, alarmsApiBaseUrl?, alarmsApiKey?,
  gcdrApiBaseUrl?, cacheIntervalSeconds?, refreshIntervalSeconds?, maxAlarms?, showCustomerName?,
  defaultTab?, autoLoad?, bindWindowEvents?, eventTarget?, logger? }):
  { ready: Promise<void>; refresh(): Promise<void>; setThemeMode(m); getThemeMode();
    setClosedMode(b); isClosedMode(); setDateFilter(from, to); applyAlarms(raw, summary?);
    runBatchAction(action, ids, opts?); getPanel(); destroy() }
enrichAlarmSources(alarms, maps): Alarm[]
buildAlarmStats(alarms, apiSummary?, now?): AlarmStats
```

As built (differences from the first draft of this API, all still injectable):
`alarmService` / `createPanel` default to the library's own `AlarmService` and
`createAlarmsNotificationsPanelComponent`; `getKnownAlarms` supplies the last name lookup
(`deviceId → deviceName` of the orchestrator's alarms); `alarmsApiBaseUrl` / `alarmsApiKey` /
`gcdrApiBaseUrl` / `cacheIntervalSeconds` make the view call `alarmService.configure(...)` on mount;
the view subscribes to the seven dashboard events itself (`bindWindowEvents`, default on, plus
`myio:theme-change`, the event name v-5.4.0 uses) so the controller needs no extra listeners;
`ready` resolves after the first load. Behaviour that deliberately differs from the v-5.2.0 widget:
a batch action re-fetches the list (and through it the orchestrator) instead of only refreshing the
orchestrator, and the `myio:alarms-updated` echo of the view's own orchestrator refresh is ignored,
so the panel keeps the mapped list (resolved rule titles, API summary) instead of being overwritten
by the raw list-endpoint payload; theme changes reach the panel through its real `setThemeMode`.

**`src/utils/featureVisibility.ts`** (S5) — RFC-0233 `restrict_view` resolver, fail-open:
`isFeatureVisible(tree, path)`, `parseRestrictView(value)`,
`fetchUserFeatureVisibility({ tbBaseUrl, jwtToken, userId?, fetchImpl?, logger? })`.

**Reports from the tree** (S6) — `src/components/premium-modals/reports-hub/treeCatalog.ts`.

```ts
buildTreeReportCatalog(tree, classified, domainMap?, { enabledItems?, itemsDefault?, supportedDomains? }):
  { catalog, catalogDomains, enabledItems, itemKeys, getGroups(code), getItemsList(code, itemId), getItemTitle(code, itemId) }
openTreeReportsHub({ tree, classified, domainMap?, enabledItems?, itemsDefault?, getAllReportBase,
  ensureReady?, getReportExtras?, initialDomain?, theme?, themeMode?, customerName?, document?,
  toggle?, openAllReport?, onOpenReport?, onError? }): ReportsHubHandle
```

**Menu helpers** (S6) — `src/components/menu-shopping/`: `parseMenuDeepLinkHash` /
`buildMenuDeepLinkHash` / `setMenuDeepLinkHash` / `clearMenuDeepLinkHash` (valid codes supplied by
the caller), `performMenuShoppingLogout(options)`, `readStoredMenuThemeMode` /
`storeMenuThemeMode` / `MENU_THEME_STORAGE_KEY`.

All new symbols are exported from `src/index.ts`.

## 5. Slices

Each slice ends with: `npm run build:tsup`, ESLint on the touched `.js` files (the repo's ESLint
config only covers `.js`/`.mjs`/`.cjs`; TypeScript is checked by the tsup DTS build), the listed
Vitest files, and a status update in § 6.

### S0 — Baseline and wiring defects
- Record baseline build / size-check / test results.
- Controller: pass `theme` (not `themeMode`) to `createFooterComponent`.
- `footer/FooterController`: clear the selection on any `myio:dashboard-state` whose domain differs
  from the previous one (no fixed domain list).
- `menu-shopping`: `myio:dashboard-state` detail carries the domain in `tab` (v-5.2.0 contract) and
  the tab id in `tabId`.
- **Acceptance**: footer test proves a tab change to an arbitrary domain code clears the selection;
  menu test proves `detail.tab === domain`; controller source test proves `theme:` is passed.

### S1 — Alarm service orchestrator in the library
- New `AlarmServiceOrchestrator.ts` (API in § 4.2), exported.
- Controller: replace the inline builder; dispatch `myio:alarms-updated {alarms, count}` after each
  build (re-entrancy safe); badge count via `countVisibleAlarms`; new/closed diff → `MyIOToast`.
- Grid view: re-inject alarm badges on `myio:alarms-updated`; listeners removable on `destroy()`.
- **Acceptance**: unit tests for maps / counts / types / offline rule / device filter / diff;
  grid test: badge appears after the event without a re-render; controller harness test: prefetch →
  global exists with full shape and the event fires exactly once per build.

### S2 — Tree-driven data engine in the library
- New `src/components/shopping-dashboard/` (API in § 4.2) + `DomainDescriptor.valueSource`.
- Controller: delete the inline `gcdrDeviceToMeta` / `classifyGcdrDevices` / `toTelemetryDevice` /
  fetchers; publish `STATE.itemsBase`, `MyIOOrchestrator.gcdrDeviceNameMap`,
  `MyIOOrchestrator.filterAlarmsToOrchestratedDevices`; dispatch
  `myio:orchestrated-devices-updated`; remove `TEMPERATURE_DOMAIN_CODES`.
- **Acceptance**: unit tests against `v-5.4.0/responseEntity.json`; resolver tests (composite key,
  id fallback, envelopes); a source-level test asserting the controller contains no
  `'energy' | 'water' | 'temperature'` string literal.

### S3 — MyIOAuthContext
- `bootstrapMyIOAuthContext` + export; controller calls it after the GCDR ids/key are known
  (non-blocking) and sets `window.MyIOAuthContext`.
- **Acceptance**: tests for admin bypass, non-admin path, user-lookup failure, init failure (returns
  `null`, never throws); controller harness: global is set.

### S4 — Header notification tooltips in the library
- Move the hover-panel code from the controller into `header-shopping`; controller keeps one call.
- **Acceptance**: jsdom tests (alarm summary honours the offline rule, ticket row click calls
  `onTicketOpen`, loading buttons do not open, `destroy()` removes the panel); controller shrinks.

### S5 — Alarm view
- New `src/components/shopping-alarms/`; controller mounts it lazily in `#alarmContentContainer`
  the first time the alarm tab is shown and adds the tab to the menu when alarms are configured.
- **Acceptance**: tests with a fake `alarmService` + fake panel: active vs closed fetch params,
  enrichment only for opaque ids, summary ignored when the device filter removed alarms, batch
  actions call the service then refresh, timer cleared on `destroy()`.

### S6 — Menu parity
- Reports Hub entry (RFC-0181/0239, tree-driven catalog per RFC-0210 phase D), logout, library
  version checker, theme toggle, `restrict_view` on tabs, hash deep links.
- **Acceptance**: component tests per affordance; reports open with the active group's devices only.

### S7 — Header parity
- `loadableDomains` from the tree instead of two fixed codes; alarm tab → `myio:alarm-filter-change`;
  device-status filter; new-ticket wizard; value-mode switch (depends on RFC-0241 follow-up).

### S8 — Grid parity
- Card entity builder (profile-driven fields), quick filters / range / stats, action routing by
  profile, incident / work-order / annotation badges via `card-badges`, export period, group filter.

### S9 — Info parity
- Group filter (`myio:group-filter-changed`), InfoTooltip with device lists, drag to footer,
  alarm-filter banner, residual percentage base.

### S10 — Footer parity
- Measurement-aware formatting, group drop, bare-id drop (`addEntityById`), scroll arrows,
  temperature comparison fetcher. Money mode follows RFC-0241.

### S11 — SuperAdmin modals out of the controller
- Move `openDefaultDashboardSettings`, `openIntegrationSetupModal`, `openClientConfigModal`
  (~1 150 lines) into `src/components/settings-hub/` with injected TB context; controller keeps the
  hub handlers only.

## 6. Status

| Slice | Status | Notes |
|---|---|---|
| S0 | done | Footer `theme` + `selectionDomains`; menu `myio:dashboard-state` carries `tab: domain`; unused footer params removed. Tests: `s0Wiring.test.ts` (7). |
| S1 | done | `src/services/alarm/AlarmServiceOrchestrator.ts` (orchestrator factory, offline rule, device filter, diff); controller builds the global from the lib, single `myio:alarms-updated` dispatch, toasts on new / closed alarms, reads `showOfflineAlarms` / `alarmNotificationsEnabled` / `isInternalSupportRule`; grid refreshes alarm badges and removes its window listeners on destroy. Tests: `s1AlarmOrchestrator.test.ts` (22). |
| S2 | done | `src/components/shopping-dashboard/` (engine + values); `DomainDescriptor.valueSource`; controller publishes `STATE.itemsBase`, `MyIOOrchestrator.gcdrDeviceNameMap`, `filterAlarmsToOrchestratedDevices`, dispatches `myio:orchestrated-devices-updated`; `TEMPERATURE_DOMAIN_CODES` and the `'kWh'` fallback removed (no domain / unit literal left in the controller). Tests: `s2DataEngine.test.ts` (25). |
| S3 | done | `bootstrapMyIOAuthContext` in `src/components/gcdr-auth/`; controller sets `window.MyIOAuthContext` after the user info resolves (non-blocking). Tests: `s3AuthContext.test.ts` (11). |
| S4 | done | `attachHeaderShoppingNotifTooltips` in `src/components/header-shopping/notifTooltips.ts`; inline hover-tip code removed from the controller; panel destroyed in `onDestroy`. Tests: `s4HeaderNotifTooltips.test.ts` (10). |
| S5 | done | `src/components/shopping-alarms/` (`createShoppingAlarmsView`, `enrichAlarmSources`, `buildAlarmStats`) + `src/utils/featureVisibility.ts`. Controller: view mounted lazily in `#alarmContentContainer` on the first activation of the alarm content state, destroyed in `onDestroy`; "Alarmes" menu tab when alarms are configured (base URL + resolved key + GCDR customer id) and `restrict_view` `menu.alarms` allows it; the user's `restrict_view` is read once in `onInit` (`MyIOUtils.featureVisibility` / `isFeatureVisible`, `myio:feature-visibility-ready`) — only the alarm tab, the panel's per-action gates and the rules-map `readOnly` use it so far (other tabs: S6); alarms key resolved once (`alarmsApiKey` setting → customer `gcdrApiKey`) for prefetch, bell, tab and view. Not ported: the widget's maintenance overlay (dead flag), its `labelWidget` / `defaultTab` / `maxAlarmsVisible` / interval settings (component options exist, the controller uses the defaults — no new widget settings), the standalone refresh button (the widget template has none). Not done here: header date filter for the alarm tab (`myio:alarm-filter-change` is consumed, its emitter is S7); deep links (S6). Tests: `s5AlarmsView.test.ts` (33). |
| S6 | partial | **Reports:** `buildTreeReportCatalog` / `openTreeReportsHub` in `premium-modals/reports-hub/treeCatalog.ts` — catalog derived from the tree (one item per column of each domain + `todos` with every column when the domain has more than one), same destination as v-5.2.0 (`openDashboardPopupAllReport`, `itemsList` = devices of that column, `id` = ingestionId); enablement per RFC-0210 D (`enabledReportItems` free-form JSON keyed `<domainCode>_<columnKey>` + `reportItemsDefault`, both added to `settingsSchema.json`; default = locked). Additive lib changes: `OpenReportsHubParams.catalogDomains`, `validateCatalog(…, allowedDomains)`, `toReportStoreItem`, `ALL_REPORT_DOMAINS`, `OpenAllReportParams.groupTitle`. **Menu (`menu-shopping`, all opt-in):** `showReportsButton` / `showGoalsButton` / `showThemeToggle`, `onReportsClick` / `onGoalsClick` / `onThemeToggle`, built-in `logout` (`performMenuShoppingLogout`: premium confirm → POST `/api/auth/logout` → clear session → `/login`), `isFeatureVisible` (RFC-0233: `['menu', <tab domain code \| featureKey>]`, `reports`, `goals`, `settings`; re-applied on `myio:feature-visibility-ready`; a hidden active tab hands over to the first visible one), `deepLink` (ED-1400: `#<domain code>` read at load and written on tab change, `<code>_content` alias, unknown hash removed, restricted tab → hash cleared + "Acesso não permitido" dialog), `themeStorageKey` (`myio:theme`), instance `setTabVisible` / `setEntryVisible` / `applyFeatureVisibility` / `getVisibleDomains` / `getThemeMode` / `getDeepLink`. The version checker was already inside the component (now covered by a test). **Controller:** passes those params, `openReportsHub()` hands tree + `STATE.classified` + report credentials to the lib, first content state = the menu's current domain, stored theme wins over `defaultThemeMode`, parked `toggleTheme` removed, `MyIOUtils.getDeepLink`. **Not done:** goals modal (v-5.2.0 `GoalsModal.open` depends on MAIN_VIEW's goals fetchers / goals data and a fixed domain list — only the `showGoalsButton` / `onGoalsClick` extension point exists, unused); deep-link `&settings&<tbId>` is parsed and kept but nothing opens the device settings modal from it (grid side, S8); `demand-panel` and alarm report items; temperature valid / ideal ranges for the report (`getReportExtras` hook exists, unused); the report modal's `exclude_groups_totals` rule only knows the legacy group names, so it does not apply to tree column keys; user info was already complete (no change); the admin-only gate of the ⚙️ button (v-5.2.0 `isUserAdmin`) is unchanged — only `restrict_view` `menu.settings` was added. Tests: `s6Menu.test.ts` (37). |
| S7 | partial | **Header (`header-shopping`, all opt-in / additive):** `loadableDomains` (default = the two legacy codes) + `setLoadableDomains`; `alarmTab` → "Carregar" on that tab emits `myio:alarm-filter-change {from, to}` (also when the closed-alarms history is entered there); `emitPeriodOnDomainChange` (default true; the controller passes false so a tab change does not reload every domain); "Status Disp." slider (`showDeviceStatusFilter`, `myio:device-status-options` in / `myio:device-status-filter` out, `setDeviceStatusOptions`); `globalFilters` → 🔔 / ✏️ click = `myio:global-alarm-filter` / `myio:global-annotation-filter` with the v-5.2.0 rules and the reverse-sync events; `isFeatureVisible` (`['header', alarms \| tickets \| annotations]`, re-applied on `myio:feature-visibility-ready`) + `setNotifButtonVisible` gate; bell panel toggles go through an injected `onPersistAlarmSetting` (the component writes nothing; the rich tooltip's default TB write is always overridden); `resolveTicketsGate`. **Taxonomy indicator:** `setTaxonomyIssues` chip + `openHeaderTaxonomyIssuesModal` (profile × count, device list) replace the controller toast; shown only while `MyIOUtils.SuperAdmin` is true, re-pushed after the user info resolves. **Engine (`shopping-dashboard`):** `gcdrStatus` on the device meta, `resolveGcdrDeviceStatus`, `filterDashboardDevices`, `buildDeviceStatusOptions`. **Controller:** passes those params; grids are fed through one filter (registry status + devices with a visible alarm + devices with an annotation); status filter also scopes the info panel and KPI summaries; `persistAlarmSetting` (same TB endpoint as v-5.2.0, only from a user toggle); offline / internal-rule toggles handled (badge, re-prefetch); tickets gate (`tickets_enabled` / `tickets_only_to_myio`, re-evaluated when the user e-mail arrives) and ticket click → lib `createNewTicketWizard`; the duplicate `myio:update-date` on "Carregar" removed. **Not done:** value-mode switch (unit ↔ R$) — RFC-0241, out of scope; RFC-0152b bootstrap fallback — not applicable to a single controller; header report button still limited to the two legacy titled domains (reports hub covers the tree); FreshWorks widget fallback and the 60 s ticket-spinner watchdog; the wizard's domain chips are fixed inside the lib; grid-side sync of the filters (filter modal state, per-card offline rule, `STATE.itemsBase` / reports unaffected by the status filter) → S8. **Assumed:** `from` / `to` are ISO strings with offset (v-5.2.0 sent `YYYY-MM-DD HH:mm:ss`); a device without registry status is UNKNOWN; ✏️ click is the global filter (the annotations panel opens on hover only). Tests: `s7Header.test.ts` (48), `s7ValueEnrichment.test.ts` (5 — parallel per-domain value fetch). |
| S8 | partial | **Descriptor (`src/types/domain/`):** card / grid binding added — `measureKind`, `measureLabel`, `deviceNoun`, `validRange`, `idealRangeKeys`, `deviceKinds {default, rules[]}` (tank rule with `reportDomain` / `levelKey` / `telemetryKeys`; thermostat rule by profile prefix). **Card entity (`telemetry-grid-shopping/cardEntity.ts`):** `resolveDeviceKind` (by `deviceProfile` only), `buildGridCardEntity` (common fields + tank level fields + thermostat reading / ideal range / grid average / "no recent reading"), `formatDomainValue`, `formatGridTotal`, `summarizeReadings`, `resolveDomainIdealRange`. **Filters (`gridFilters.ts`, modal opt-in via `enhancedFilters`):** quick-filter tabs (Conectividade / Status / Consumo-or-Leitura / Tipo = the deviceProfiles present), min / max range, 3-mode alarm select, summary card (average, top 3, bottom 3, near average, devices without reading on an instant domain), sort; per-card offline-alarm rule (`respectOfflineAlarmRule`, `countVisibleDeviceAlarms`); the grid follows `myio:global-alarm-filter` and `myio:offline-alarms-toggle` and announces a modal change with `myio:telemetry-alarm-filter-changed` (`syncGlobalAlarmFilter`); `myio:group-filter-changed {domain, groupFilter}` hides the grid whose `groupKey` (= tree column key) is off. **Actions (`shopping-dashboard/cardActions.ts`):** `resolveCardAction` / `openShoppingDeviceAction` — consumption, level and reading dashboards, the three report variants (tank: TB timeseries of the descriptor `levelKey`, fraction → %; thermostat: Data Apps hourly series, offset added, readings outside `validRange` dropped, São Paulo civil date for `1d`), settings (ThingsBoard-id check, deep link `#<tab>&settings&<tbId>` set while open and restored on close / save, `master_admin_password` read at run time from the customer SERVER_SCOPE — nothing hard-coded). **Badges (`card-badges`):** `setAnnotationBadges` (one mini badge per type with non-archived annotations, tooltip), fed by `AnnotationServiceOrchestrator` and refreshed in place on the annotation events; incident / work-order badges = extension point only (`decorateCard(wrapper, device)`), their orchestrators are out of scope. **Export:** PDF / XLS / CSV carry the period (`getExportPeriod`) and the customer name; an inactive group exports nothing. **Controller:** `handleGridCardAction` is one call to `openShoppingDeviceAction` with the context (no modal opened by the controller any more); every grid gets the descriptor + the options above; module-scope listeners for `myio:telemetry-alarm-filter-changed` (a grid leaving "apenas com alarmes" releases the bell feed filter — it never turns it on) and `myio:open-device-settings {tbId}`; `#<tab>&settings&<tbId>` at load opens that device once; `openReportsHub` receives `statusScoped(classified)`. **Item checked — status filter on reports:** in v-5.2.0 MAIN_VIEW applies "Status Disp." before publishing, so cards, summaries and the Reports Hub lists all get the subset; v-5.4.0 now scopes the Reports Hub the same way, while `window.STATE.itemsBase` stays the full list (it is the dashboard-level registry that the alarm name map and the settings-by-id lookup read). **Not ported:** quick-filter "(+) ver dispositivos" tooltip, column summary tooltip (i), loading toasts, large-unit / measurement-settings formatting of card values, customer override of the reading clamp (descriptor `validRange` only), device-map download, identifier inference from the name, friendly labels on the "Tipo" tabs (the raw profile code is shown — `profileLabels` exists in the grid but the tree has no label per profile), annotation filter inside the grid (stays in the controller feed, S7). **Out of scope, untouched:** manual-device "+" / provisioner (RFC-0240 / 0244), telemetry import, presetup gateway, GCDR sync job (RFC-0195), money mode (RFC-0241), card highlight (RFC-0243), incident / work-order orchestrators. |
| S9 | partial | **Descriptor (`src/types/domain/`):** `breakdown { referenceProfiles, residualLabel, residualIcon, tolerance }` — which column measures the whole. **The classification tree carries no role per column** (every entity `metadata` is `{}`), so the rule lives in the library descriptor and is bound to the tree by `deviceProfile`: the reference column is the tree column that holds one of `referenceProfiles` (`resolveInfoBreakdown`); declared for the two accumulated domains, absent for the instant one. Limitation: a customer taxonomy that puts the entry meters under a profile outside that list, or a domain the library has no descriptor for, gets plain shares (no residual, no validation) until GCDR carries the role. **Arithmetic (`telemetry-info-shopping/breakdown.ts`, pure):** `computeInfoBreakdown` — residual = max(0, reference − Σ parts), percentage base = Σ active parts + residual (v-5.2.0 "Total Consumidores"), reference = 100 %, validation `over` when the parts exceed the reference by more than the tolerance (2 %), group filter (an inactive group leaves the base; the residual only counts while every group is active). **Panel (agnostic mode, all opt-in):** residual card with the label from the descriptor ("Não Mapeado" — the tree already has a column called "Área Comum") and the formula written with the tree labels; error mark on the reference card; `enableGroupFilter` → card click = `myio:group-filter-changed { domain, groupFilter }` keyed by column key (the S8 grids obey), dimmed cards, `getGroupFilter` / `setGroupFilter`; `deviceTooltips` → (i) opens the library `InfoTooltip` with summary, expandable device list (sorted, trailing parenthetical dropped, 23-char cut) and a CSV / XLS / PDF footer that calls the grid exporters with label, unit, period and customer; `enableGroupDrag` → a column card is draggable, registers its devices in `MyIOSelectionStore` and carries `application/x-myio-group` (`{ type, group, label, domain, deviceIds }`) + `text/plain` — the drop side is S10; `alarmFilterBanner` → banner on `myio:global-alarm-filter` / `myio:telemetry-alarm-filter-changed` (+ `setAlarmFilterMode`); `measureKind: 'instant'` → mean per column and device count instead of a sum / share, pie by device count; `setColumnsData(summary, devicesByColumn)`; `clearData` and the pie legend use the panel's own unit (they printed a fixed unit in columns mode); window / document listeners of the new options are removed on `destroy()`. **Controller:** `ensureInfoInstance` passes the descriptor rule bound to the tree columns + the options above, feeds the devices per column, and shows the banner on a panel created after the filter was turned on. **Not ported:** per-group rich tooltips of v-5.2.0 (climatização sub-categories / parents, "excluded from CAG / Entrada" notices, transformers section) and the summary tooltip button — they describe fixed groups; the tree's deeper sub-groups are flattened by `parseClassificationEntities`; pinned-tooltip clone id handling (not needed: the toggle is scoped to its own section); `waterIncludeBathrooms`, `chartColors.*` settings and taxonomy-driven category visibility (the columns are the taxonomy); loading state / fallback timeout / cache (single controller, no cross-widget events); measurement-settings formatting of the panel values. **Out of scope:** money mode (RFC-0241). **Assumed:** an entry-less customer simply has no residual; the reference card can be toggled like any other group (v-5.2.0 does the same); HIDROMETRO_SHOPPING is not listed as a reference profile (only the entry-meter profile is). Tests: `s9Info.test.ts` (33). |
| S10 | partial | **Descriptor (`src/types/domain/`), additive:** `displayUnits` / `displayDefault` (how a unit choice of `measurementDisplaySettings[code]` renders the base value: symbol, factor, offset, scale point) and `comparison { modal: 'consumption' \| 'readings', readingType }`; set on the three shipped descriptors. **Lib `src/components/footer/` (every param optional; without `domainMap` the footer renders and compares as before):** `valueFormat.ts` (`formatDomainMeasure`, `resolveMeasureSetting`) — chips and total with unit through the customer's settings, re-rendered on `myio:measurement-settings-updated`; total is a mean when the descriptor is `measureKind: 'instant'`; `addEntityById` implemented (was a stub: id already registered in the id-keyed store, else `resolveDevice`); **fix:** with the id-keyed `MyIOSelectionStore` a drop called `store.add(entityObject)` — now `registerEntity` + `add(id)`; group drop (`application/x-myio-group`, `text/plain` `myio-group:` fallback) → `addGroup`: stops at the limit (one alert), refuses a group of another unit type with the mixed-units alert and keeps the current selection (assumed decision: the conservative reading of "mixed-unit alert"); a drop on the dock no longer fires twice (dock + footer handlers); opt-in ◀ ▶ scroll arrows (hidden without overflow, disabled at the edges, step = 2 chips). Hover zoom already existed. **Comparison:** `ComparisonHandler` picks the modal from `domainMap[unitType].comparison` — `readings` → `openTemperatureComparisonModal` with a Data Apps fetcher (`{dataApiHost}/telemetry/devices/{ingestionId}/{readingType}`, 1 h, raw values), ThingsBoard timeseries for a device without ingestion id, per-device sensor offset and ideal range; `consumption` → `openDashboardPopupEnergy` with the descriptor `readingType`. Ingestion token may come from an async getter. No credential fallback anywhere: tokens come from the caller. **Controller:** the charts URL literal is gone (`settings.chartsBaseUrl \|\| ''` → `undefined`; the default lives in `ComparisonHandler`, which now also treats `''` as missing); passes `domainMap: DOMAIN`, `getMeasurementSettings`, `resolveDevice` (STATE.itemsBase), `scrollArrows`, `tbBaseUrl`, `getIngestionTokenAsync`, `getIdealRange`, `getCustomerName`, `getDateRange` (header period — before, the comparison never received it). S9 follow-up: the info panel's group drag no longer re-registers a device a card already registered. **Limitations / not done:** money mode (RFC-0241) out of scope; the sensor offset is read from `temperatureOffset` / `offSetTemperature` of the device record, which `ShoppingDeviceMeta` does not carry today → offset is 0 until the engine extracts it; the unit type of a card-selected entity is the card template's `icon` (`template-card-v5` maps the profile to a fixed set, `generic` for an unknown domain) — a domain the card does not know gets no descriptor formatting / comparison from a card selection (group and bare-id drops use the tree's domain code); the comparison `palette` argument of v-5.2.0 was not ported (modal default colours); the Fahrenheit conversion applies to chips / total only (the readings modal has its own axis). Tests: `s10Footer.test.ts` (32). |
| S11 | done | **Lib `src/components/settings-hub/` (new files, one per modal):** `openIntegrationSetupModal` (`integration_setup`, schema 1.0.0: ingestion / GCDR / gateways tb · ingestion · gcdr), `openDefaultDashboardModal` (`customerDefaultDashboard` + audit changelog; dashboard search), `openClientConfigModal` (`canShowDemandButtons`, `tickets_enabled`, `tickets_only_to_myio`, optional `master_admin_password`), shared plumbing in `settingsModalShared.ts` (`SettingsModalContext` = `tbBaseUrl`, `customerTbId`, `getJwt`, `fetchImpl`, `customerName`, `currentUser`, `isSuperAdmin`, `theme`, `targetDocument`, `eventTarget`, `toast`, `logger`, `libVersion`; guards, single-instance overlay, Esc, dashboard palette on the root). Same markup, CSS classes, endpoints, payloads and messages as the inline v-5.4.0 code; each returns `{ element, ready, close }` (or `null` after an error toast when JWT / customer id is missing). Lookups are scoped to the modal root (`root.querySelector`); Nunito. **Deliberate differences:** every interpolated value is HTML-escaped (the inline code wrote dashboard titles, changelog names, the customer name and error messages unescaped); the `integration_setup loaded` log printed the whole attribute (client secret, API key, MQTT passwords) → now gateway counts only; the "Configurações Cliente salvas" log printed the payload including a new master password → now the flags + `masterPasswordChanged`; the client-config modal no longer requests `master_admin_password` on open (the value was fetched and never used); `updated_by` / `changedBy` come from the injected `currentUser`. Writes happen only from the "Salvar" click. **Events:** `myio:integration-setup-updated` is dispatched by the lib modal (detail = saved payload, as before — it still carries the credentials to in-page listeners; nothing in v-5.4.0 listens); default-dashboard and client-config dispatched no event before and dispatch none now — they expose `onSaved` (client-config: flags only, never the password). **Domain-keyed hub option:** `createSettingsHubDomainHandlers(ctx)` returns the handler for the hub option whose id is a domain word (limits modal + in-memory clamp range + `myio:…-settings-updated`, the wrapper the controller had inline), so the controller no longer names it. **Controller:** the three inline modals, `_customModalCtx`, `_escapeHtmlHdr` and the domain-named wrapper are gone; `openSettingsHub` builds one context (`settingsModalContext`) and maps each hub id to one lib call (`applyDefaultDashboard` keeps `MyIOOrchestrator.defaultDashboardId / Cfg` in step); a lib without the modal → error toast. The four remaining wrappers (`contract`, `measurement`, `user-management`, `device-profile`) stay in the controller — neutral names, each one call into the lib. **Source test added:** controller (comments stripped) and `template.html` contain no domain / unit word at all — identifiers included (the S2 test only covers quoted literals). **Not done / not changed:** the hub's own labels and option ids (in the lib, shared with v-5.2.0); v-5.2.0 MENU keeps its inline copies (untouched — it could adopt the lib modals through the bridge later); no new validation was added to the forms (parity: `maxlength`, "Salvar" disabled until a selection / change). Tests: `s11SettingsModals.test.ts` (32). |

All slices S0–S11 have landed (S6–S10 `partial`, see their rows). Controller: 3 857 → 2 672 lines
(S11 removed the three inline SuperAdmin modals and their helpers, −1 185 lines). S10 had taken it
3 837 → 3 857 (footer params only); S9 3 821 → 3 837.

S11 checks (2026-12-11, nothing committed by the slice): `npm run build:tsup` exit 0;
`npx vitest run tests/components/shopping-v540 tests/components/settings-hub tests/components/telemetry-grid-shopping`
15 files / 362 tests passed (`s11SettingsModals.test.ts`: 32; the pre-existing
`settings-hub/openSettingsHubModal.test.ts` still passes); `npx eslint …/v-5.4.0/controller.js`
0 errors, 1 warning (`_e` unused, pre-existing). Not verified: nothing ran in a browser or against
a live ThingsBoard — the modals were exercised in jsdom with a fake fetch only, so their look
(CSS, `ModalHeader` chrome, maximise, theme variables), the real attribute round-trip (both write
endpoints are the ones the inline code used) and the limits modal behind the domain-keyed option
(the test injects a fake opener) were never exercised for real.

S10 checks (2026-12-11, nothing committed by the slice): `npm run build:tsup` exit 0;
`npx vitest run tests/components/shopping-v540 tests/components/telemetry-grid-shopping`
13 files / 311 tests passed (`s10Footer.test.ts`: 32; no `tests/components/footer*` suite
exists); `npx eslint …/v-5.4.0/controller.js` 0 errors, 1 warning (`_e` unused, pre-existing).
Not verified: nothing ran in a browser or against a live ThingsBoard / Data Apps API. The footer
tests use a fake id-keyed store with the `MyIOSelectionStore` contract (not the real singleton),
fake modal openers and a fake fetch — the real comparison modals, the shape of the real readings
endpoint response, a real HTML5 drag from the info panel, the scroll arrows with real layout and
the new CSS were never exercised.

S9 checks (2026-12-11, nothing committed by the slice): `npm run build:tsup` exit 0;
`npx vitest run tests/components/shopping-v540 tests/components/telemetry-grid-shopping`
12 files / 279 tests passed (`s9Info.test.ts`: 33; no `telemetry-info-shopping` suite exists
outside the slice file); `npx eslint …/v-5.4.0/controller.js` 0 errors, 1 warning (`_e` unused,
pre-existing). Not verified: nothing ran in a browser or against a live ThingsBoard. The panel
tests inject a fake InfoTooltip, fake exporters and a fake selection store, so the real tooltip
(position, pin, the "+" / export clicks inside the real popup), the real PDF / XLS files and a
real HTML5 drag onto the dock were never exercised; the pie chart never starts in jsdom; the new
card styles (dimmed, error, banner) were not looked at; the real grid reacting to the panel's
`myio:group-filter-changed` is covered by the S8 grid test of that event, not by an end-to-end
test with both components.

Before S9 — controller: 3 810 → 3 821 lines (S8 replaced the three
generic card modals by one call into the lib and added the grid options, the settings-by-id
opener / deep link and two module-scope listeners).

S8 checks (2026-12-11, nothing committed by the slice): `npm run build:tsup` exit 0;
`npx vitest run tests/components/shopping-v540 tests/components/telemetry-grid-shopping`
11 files / 246 tests passed (`s8Grid.test.ts`: 45; no `card-badges` suite exists outside the slice
file); `npx eslint …/v-5.4.0/controller.js` 0 errors, 1 warning (`_e` unused, pre-existing).
Not verified: nothing ran in a browser or against a live ThingsBoard / Data Apps API. The grid
tests use a fake card renderer, so the built entity was never drawn by the real
`renderCardComponentV5`; the device modals were injected fakes (tests stop at the call into each
`open…` function with its params); the enhanced filter modal and the annotation mini badges were
not looked at; the Data Apps path used for the reading series (`/telemetry/devices/{id}/{domain}`)
and the TB timeseries read for the tank report were only hit through a fetch mock.

Before S8 — controller: 3 559 → 3 810 lines (S7 added the header params,
the single grid-feed filter, the bell-toggle persistence callback, the tickets gate / wizard
hand-over and the module-scope listeners for the header events; the value enrichment now fetches
the domains in parallel).

S7 checks (2026-12-11, nothing committed by the slice): `npm run build:tsup` exit 0;
`npx vitest run tests/components/shopping-v540` 9 files / 198 tests passed;
`npx vitest run tests/components/telemetry-grid-shopping` 1 file / 3 tests passed (no
`header-shopping` suite exists outside the slice files); `npx eslint …/v-5.4.0/controller.js`
0 errors, 1 warning (`_e` unused, pre-existing). Not verified: nothing ran in a browser or against
a live ThingsBoard — the header's look with the slider and the chip, the real new-ticket wizard
(tests stop at the call into `createNewTicketWizard`), the real TB attribute write of the bell
toggles (tests hit a fetch mock) and the alarm view's handling of the ISO `from` / `to` were not
exercised.

S6 checks (2026-12-11, nothing committed by the slice): `npm run build:tsup` exit 0;
`npx vitest run tests/components/shopping-v540` 7 files / 145 tests passed;
`tests/components/reports-hub.test.ts` and the four `premium-modals/allReport*.test.ts` files pass
(236 tests together with the slice files); `npx eslint …/v-5.4.0/controller.js` 0 errors,
1 warning (`_e` unused, pre-existing). Not verified: nothing ran in a browser or against a live
ThingsBoard — the logout request, the real report modal opened from a tree item (the tests stop at
the call into `openDashboardPopupAllReport`), the menu's look with the new toggle / entry, and the
TB settings form rendering of the two new schema fields were not exercised.

S5 checks (2026-12-11, nothing committed by the slice): `npm run build:tsup` exit 0;
`npx vitest run tests/components/shopping-v540` 6 files / 108 tests passed;
`npx eslint …/v-5.4.0/controller.js` 0 errors, 1 warning (`_e` unused, pre-existing). The alarm
view was exercised with a fake `AlarmService` and a fake panel only — never against the real
Alarms API, and the real panel inside `#alarmContentContainer` was not looked at in a browser.

### Verification log

Run on 2026-12-10 / 11, branch `desenv`, nothing committed.

| Check | Command | Result |
|---|---|---|
| Baseline build (before any change) | `npm run build` | exit 0 |
| Baseline size check | `node scripts/size-check.js` | exit 1 — already red on `desenv` (index.cjs 6.54 MB, umd 7.91 MB, umd.min 6.36 MB, index.d.ts 1.37 MB against 50 / 60 / 25 / 10 KB limits) |
| Build after S0–S4 | `npm run build` | exit 0, `verify-dts` OK |
| Size check after S0–S4 | `node scripts/size-check.js` | exit 1, same files red; index.cjs 6.56 MB (+~20 KB), umd 7.93 MB, umd.min 6.37 MB (+~10 KB), index.d.ts 1.39 MB. Limits not touched. |
| Lint | `npx eslint src/thingsboard/main-dashboard-shopping/v-5.4.0/controller.js` | 0 errors, 1 warning (`_e` unused, line 216). ESLint here only covers `.js`; the TypeScript is checked by the tsup DTS build. |
| Slice tests | `npx vitest run tests/components/shopping-v540` | 5 files, 75 tests, all passed |
| Regression | `npx vitest run --dir tests` | 171 files: 166 passed, 5 failed; 2 791 tests: 2 766 passed, 25 failed. The 5 failing files (`deviceStatus.test.js` 14, `format.test.js` 8, `deviceStatusMyTest.test.js` 1, `myio-bot/widget.access.test.ts` 1, `utils/deviceClassification.test.ts` 1) fail with the same counts in the baseline run taken before the slices; none touches code changed here. |

Not verified: nothing was run against a live ThingsBoard / GCDR / Data Apps API; the controller is
exercised through the jsdom harness (`tests/components/shopping-v540/harness.ts`) with real library
logic and fake UI factories. The `device-latest` fetch path is unit-tested in the library but the
harness fixture has no device in that domain, so the controller's branch into it is covered by
reading, not by a controller-level test.

### Showcase — `showcase/main-view-shopping-5.4.0/`

Runs the real v-5.4.0 controller / template against the locally built UMD with every network call
mocked (GCDR tree and devices, Data Apps values per domain, alarms, annotations, tickets, TB
attributes). No login, no keys, hosts `*.mock.invalid`; any unmocked host is blocked and logged.
See its `README.md` (port 3340). Opening it in an isolated headless Chrome found four defects
outside the showcase, fixed at the source in the same commit:

1. Header alarm badge counted alarms of devices that are not on the dashboard (bell 10, alarm view
   9). The badge now counts the dashboard-filtered list and recomputes on
   `myio:orchestrated-devices-updated`.
2. Info panel title was built from the domain code in English; the controller now passes the tree
   label.
3. A profile the tree classifies but the card's own table does not list rendered with no unit and
   the wrong icon. Additive `cardType` on the domain descriptor + optional `cardType` read by
   `template-card-v5.js` (shared with v-5.2.0; absent → unchanged behaviour).
4. A wide header pushed the columns out of the viewport (`1fr` → `minmax(0, 1fr)` in `styles.css`).

Known and not fixed: a failed values fetch leaves that domain's cards at zero with only a console
error; below ~1500 px the header clips its right-hand items; `styles.css` fixes the grid at three
columns + info; cards stay white in the dark theme.

### Final verification (2026-12-11, branch `feat/v540-widget-migration`, after S11 + showcase)

| Check | Command | Result |
|---|---|---|
| Build | `npm run build` | exit 0, `verify-dts` OK |
| Size check | `node scripts/size-check.js` | exit 1 (already red before this work; limits untouched). index.js 6.63 MB, index.cjs 6.78 MB (baseline 6.54), umd 8.15 MB (7.91), umd.min 6.55 MB (6.36), index.d.ts 1.46 MB (1.37). |
| Lint | `npx eslint src/thingsboard/main-dashboard-shopping/v-5.4.0/controller.js` | 0 errors, 1 warning (`_e` unused, pre-existing) |
| Slice tests | `npx vitest run tests/components/shopping-v540` | 13 files, 342 tests, all passed |
| Regression | `npx vitest run --dir tests` | 179 files: 174 passed, 5 failed; 3 058 tests: 3 033 passed, 25 failed — the same 5 files and counts as the baseline (`deviceStatus.test.js` 14, `format.test.js` 8, `deviceStatusMyTest.test.js` 1, `myio-bot/widget.access.test.ts` 1, `utils/deviceClassification.test.ts` 1). |
| Showcase | isolated headless Chrome, 1920×1000 | loads without page errors, `onInit` completes, no request left for a real host. Device / comparison / report modals and the settings sub-modals were not exercised. |

Still not verified anywhere: a live ThingsBoard / GCDR / Data Apps / Alarms / FreshDesk backend.
Controller: 3 512 lines before the plan → 2 676 now.

## 7. Out of scope and follow-ups

- **Manual-device provisioner (RFC-0240 / RFC-0244)** — deliberately excluded. The v-5.2.0
  implementation carries hard-coded credentials in its `MANUAL_PROV_*` constants; porting needs a
  credential design first. No value from those constants appears in any file written by this plan.
- **Hard-coded secrets elsewhere** — `premium-modals/upsell/openUpsellModal.ts`,
  `settings/.../DeviceProfileTab.ts` and the v-5.2.0 FOOTER credential fallback are not copied and
  not modified here. They deserve their own clean-up ticket.
- **Money mode R$ (RFC-0241)**, **settings-live hub (RFC-0243)**, **contract validation
  (RFC-0107)**, **wells / pumps (ED-1354)**, **work-order and incident orchestrators**, **GCDR sync
  job (RFC-0195)** — each is a self-contained feature with its own RFC; port after S6–S10.
- **v-5.2.0 defects noticed while reading** (not fixed — v-5.2.0 is production and untouched):
  TELEMETRY `onDestroy` references handlers declared inside `onInit`; TELEMETRY_INFO `onDestroy`
  leaves several listeners attached; ALARM calls `setTheme` / `showListTab` which the panel instance
  does not expose (live theme changes never reach the panel); MAIN_VIEW rebuilds the annotation
  orchestrator on every alarm refresh.

## 8. Risks

| Risk | Mitigation |
|---|---|
| `onDataUpdated` fires during `onInit` awaits | Module-level listeners stay registered before any `await`; orchestrator-ready events are re-seeded after `createComponents()`. |
| `MyIOAuthContext` deny-all while loading or on failure | Bootstrap is non-blocking; a missing context is treated as "unknown", never as an error; admin bypass does not depend on GCDR. |
| Legacy `gcdrDeviceId` (TB devices never synced) | v-5.4.0 reads devices from GCDR, so `gcdrDeviceId` is the GCDR id by construction; alarms for devices outside the tree are filtered, not mis-attributed. |
| `myio:alarms-updated` loops (listener rebuilds → dispatch → listener) | The controller listener only refreshes badges; building happens in one place and dispatches once. |
| Bundle size | `scripts/size-check.js` already fails on `desenv` before this work (multi-MB bundles vs KB limits). Deltas are reported per slice; limits are not raised. |
| Shared components used by other dashboards | Every component change is additive or behind an option; existing callers keep their behaviour (covered by the existing test suites). |

## 9. Open questions (owner decision)

1. **Alarms API key** — v-5.2.0 authenticates the alarms API with the customer's `gcdrApiKey`;
   v-5.4.0 uses a widget setting `alarmsApiKey`. **Decided (S5):** the setting is kept and falls
   back to the customer's `gcdrApiKey` when empty; resolved once in `onInit` into
   `MyIOOrchestrator.alarmsApiKey`. Note: `settingsSchema.json` still ships a non-empty default
   for `alarmsApiKey`, so the fallback only applies when the field is cleared — the default
   deserves a review (left untouched here).
2. **`isInternalSupportRule`** — S1 now reads the customer attribute and sends it on the alarm
   prefetch (as v-5.2.0 does). The header toggle that flips it is still S7. Confirm that reading
   it early is wanted.
3. **Alarm tab in the menu** — shown whenever alarms are configured, or gated by `restrict_view`
   as in v-5.2.0 (lands with S6)? **Decided (S5):** both — configured AND not hidden by
   `restrict_view` `menu.alarms` (v-5.2.0 parity). The tab list is built once, after
   `restrict_view` resolved; the remaining `restrict_view` keys are S6.
4. **`size-check` limits** — the limits in `scripts/size-check.js` (50/60/25 KB) are two orders of
   magnitude below the real bundle. Keep the script as a known-red check, or re-baseline it?
5. **Reports catalog** — RFC-0210 phase D says the v-5.4.0 report catalog must be tree-driven and
   must not copy the 13 fixed `enabledReportItems` keys. `createDashboardReportsHubContext` is
   built around those keys; S6 needs a decision on the agnostic catalog shape. **Decided (S6):**
   tree-driven — `buildTreeReportCatalog(tree, classified, domainMap, opts)`; item key
   `<domainCode>_<columnKey>` (+ `<domainCode>_todos`), enablement from the free-form
   `enabledReportItems` + `reportItemsDefault` (RFC-0210 D). Open: `reportItemsDefault` ships
   `false` (every item locked until configured, the v-5.2.0 posture) — confirm, or flip the default.
   Only domains the report modal can serve (`ALL_REPORT_DOMAINS`) get items.
6. **`device-latest` endpoint path** — the per-device reading call now uses the domain code as the
   path segment (`/telemetry/devices/{ingestionId}/{domainCode}`) instead of a fixed word. This is
   identical for today's tree; confirm the Data Apps API keeps path segment = domain code.
7. **Totals for domains without a totals endpoint** — any tree domain whose descriptor does not
   declare `valueSource` is fetched as `customer-totals`. A new domain the Data Apps API does not
   serve will log a warning and show no values; decide whether the tree (GCDR) should carry the
   value source instead of the library descriptor.
