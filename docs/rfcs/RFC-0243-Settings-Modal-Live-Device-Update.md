# RFC-0243 — Settings Modal → live device update, orchestrated by MAIN_VIEW

- **Feature name:** `settings-live-device-update`
- **Start date:** 2026-12-02
- **Status:** **rev. 5 (2026-12-03) — implemented in `desenv`; pending library publish, widget sync and real-dashboard
  validation.**

  | Part | PR | State |
  |---|---|---|
  | Slice A (ED-1453) | #182 + adjustments #183 | merged |
  | Slice A2 — identifier & space siblings | #184 | merged |
  | Slice B (ED-1462) — owner, card status, domain move, annotations | #185 | merged |
  | Slice C — `deviceProfile` combobox (AC-14) | #186 | merged |
  | O-11 — commercial sync = union of TB twin + panel siblings (§3.6) | #187 | merged |
  | ED-1453 adjustments — exclusion revert on TB failure (§4) + single domain rule `resolveProfileDomain` (§3.5) | #188 | merged |

  - **Remaining:** see [Validation and rollout](#validation-and-rollout-rev-5).
  - **Rev. 5** records the merged PRs, the single domain rule (§3.5) and the exclusion revert (§4), and closes the
    "legacy exclusion event" open question.
  - **Rev. 4** folds in the code review of rev. 3 (feedback v1) and Rodrigo's decisions on these topics:
    - partial-save semantics;
    - empty-domain publication;
    - reconciliation at publish time;
    - per-device coalescing;
    - space siblings for the identifier (LUC);
    - GCDR `system` annotations;
    - water exclusion kept for the future.
  - **Rev. 3** recorded MOVE-DOMAIN as never blocked and Slice C (combobox) staying in this RFC.
  - **Rev. 2** recorded the BMAD roundtable.
  - Open items: [Open questions](#open-questions-rev-5).
- **Scope:** Shopping dashboard `v-5.2.0` (`MAIN_VIEW`, `TELEMETRY`, `TELEMETRY_INFO`, `ALARM`) + the Settings modal in
  the library. **Out of scope:** `v-5.4.0`, which follows RFC-0201.
- **Jira:**
  - **ED-1453:** Slice A; Sprint 20; assignee Rodrigo.
  - **ED-1457:** GCDR side of the identifier annotation; Sprint 20. Dependency of Slice A2.
  - **ED-1462:** Slice B; Sprint 20.
  - Slice C will get its own ticket.
- **Depends on:**
  - ED-1413 / PR #178 (merged in `desenv`, `73115f02`): label-change confirmation, `deviceChangesQueue`, and GCDR
    `system` annotations read in the Annotations tab.
  - ED-1457: GCDR annotates `identifier` and accepts `batchId`.
- **Related RFCs:**
  - Instantaneous-power limits: RFC-0080 / RFC-0086 / RFC-0091.
  - RFC-0094: GCDR `POST /devices/:id/changes`.
  - RFC-0130: request-data retry.
  - RFC-0142: `ocultos` group.
  - RFC-0183: AlarmServiceOrchestrator.
  - RFC-0203: `myio:annotation-changed`.
  - RFC-0205: `openConfirmDialog` / `openMessageDialog`.
  - RFC-0207: `resolveGroup` / `resolveCategory`; `deviceProfile` is the only classification authority.
  - RFC-0219: annotations migration to GCDR.
  - RFC-0241: `reemitLoadedDomains` / `_recalc_` periodKey.
  - RFC-0201: v-5.4.0 sync.
- **Key files:**
  - Library:
    - `src/components/premium-modals/settings/{SettingsController,SettingsModalView,SettingsPersister,commercialTwin,types}.ts`
    - `settings/device-profile/DeviceProfileTab.ts`
    - `settings/annotations/AnnotationsTab.ts`
    - `settings/exclusion-groups/ExclusionGroupsTab.ts`
    - `settings/device-changes/deviceChangesQueue.ts`
    - `src/utils/devices/deviceClassificationProfile.ts`
  - Widgets: `src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/{MAIN_VIEW,TELEMETRY,TELEMETRY_INFO,ALARM}/controller.js`

## Summary

When a MyIO admin changes a device in the Settings modal, the dashboard must show the change right away, without a
page reload. The modal is opened from a device card in a `TELEMETRY` widget. The changes covered are:

- label and identifier (LUC), including the other sensors of the same space;
- `deviceProfile`, TB type and owner;
- annotations;
- exclusion groups;
- instantaneous-power limits.

After every save that wrote at least one value, the modal emits **one** typed event, `myio:device-settings-changed`. The
event carries the values that were actually written, per entity. **MAIN_VIEW is the only consumer that mutates
state.** For each changed device and field it does four things:

1. applies the effect to its cached item;
2. records the change in an override overlay, so later hydrations do not revert it;
3. recomputes derived fields if needed (status, label indexes);
4. re-publishes each affected domain once, including a domain that became empty.

Publishing already reclassifies the domain (`emitProvide → populateState → categorizeItemsByGroup*`). So a card that
changes group moves to the correct `TELEMETRY` widget, and the `TELEMETRY_INFO` totals follow. `TELEMETRY` never
patches its own list. Its `STATE.itemsBase` is rebuilt from `window.STATE`.

## Motivation

**Who and why.** These edits are made almost only by MyIO admins while onboarding or cleaning up a mall's registry:
the "Perfil Disp." tab is admin-only, and the identifier can be edited only by a superadmin or holding admin. The job
to be done is: *"I fixed this device's classification/name and I want to see, now, that the card is in the right
column — without a 10–60 s reload that also drops my filters."*

Today, almost every edit in the modal is invisible until the page is reloaded:

| Edit (tab → field) | Persisted to | What the dashboard does today |
|---|---|---|
| Geral → Etiqueta (label) | TB entity `label` (`POST /api/device`, `SettingsPersister.ts:62-83`) | nothing — `TELEMETRY` `onSaved` is a no-op (~L4047). Since ED-1413 the change is also recorded in GCDR (`system` annotation) |
| Geral → Identificador (superadmin / holding admin) | SERVER_SCOPE `identifier` | nothing, and the other sensors of the same space keep the old LUC |
| Geral → Limites de Telemetrias Instantâneas (energy, non-`3F_MEDIDOR`) | SERVER_SCOPE `deviceMapInstaneousPower` (built from flat fields, `SettingsPersister.ts:100-150`) | nothing — the card status/icon keeps the old thresholds |
| Geral → Anotações (add / edit / archive) | SERVER_SCOPE `log_annotations` | `myio:annotation-changed` (detail has only `deviceId`) → only the HEADER badge updates; the card indicator does not |
| Geral → Grupos de exclusão (energy only) | SERVER_SCOPE `exclude_groups_totals` | `myio:device-exclusion-updated` → MAIN patches the **energy** cache only, and re-emits by mutating the cache's `periodKey` |
| Perfil Disp. → Type (TB) | TB entity `deviceProfileId` | nothing |
| Perfil Disp. → Label | TB entity `label` | nothing |
| Perfil Disp. → Owner | TB device owner (customer) | nothing — the device stays on a dashboard it no longer belongs to |
| Perfil Disp. → Classificação → `deviceProfile` / `identifier` / `gcdr*` / ingestion id | SERVER_SCOPE attribute | nothing — the card stays in the wrong column |

The building blocks already exist in MAIN_VIEW:

- **Cached items:** `MyIOOrchestratorData[domain].allItems` holds the full list per domain.
- **Reclassification on every emit:** `emitProvide` → `populateState` (`MAIN:10817`) runs `categorizeItemsByGroup*`
  and `buildSummary*` (`:7477-7530`). `TELEMETRY` builds its column from `window.STATE`.
- **Forced re-emit:** `reemitLoadedDomains` (`:10880`) bypasses the 100 ms dedup and the periodKey guards (RFC-0241).

What is missing is a single, complete signal from the modal and a single handler in MAIN that also covers the edge
cases found in review: partial saves, empty domains, in-flight hydrations and stale indexes.

## Guide-level explanation

1. The admin clicks ⚙️ on card "Loja 112", opens **Perfil Disp.**, picks `ELEVADOR` for `deviceProfile` and clicks
   ✔️.
2. The tab saves to ThingsBoard. The ✔️ shows a spinner while the save is in flight. When the write is confirmed, the
   tab dispatches:
   ```js
   window.dispatchEvent(new CustomEvent('myio:device-settings-changed', { detail: {
     source: 'device-profile', domain: 'energy', ts: 1764680000000,
     entities: [{ deviceId: '<tb-uuid>', changes: { deviceProfile: { from: '3F_MEDIDOR', to: 'ELEVADOR' } } }],
   }}));
   ```
3. The row shows an inline notice: **"Card movido para Área Comum → Elevadores"**. The modal stays open.
4. MAIN_VIEW records the override, patches the item, and re-publishes `energy` once. `populateState` reclassifies, so
   the card leaves **Lojas** and appears in **Área Comum → Elevadores**, and the `TELEMETRY_INFO` totals are recomputed.
5. When the modal closes, the `TELEMETRY` instance that renders the card scrolls it into view and highlights it for
   about 2 s.

**Identifier (LUC) of a space with several sensors.** A space may have, for example, three `3F_MEDIDOR` meters and two
`HIDROMETRO` meters, all with the same identifier. When the admin changes the LUC of one of them, the modal lists the
other sensors of that space that are **on this dashboard**, as `label – device.name`. It then asks: **"Ok, ciente —
atualizar apenas este"**, **"Ok, ciente — atualizar todos"** or **"Cancelar"**. Each device that is actually changed
gets a GCDR `system` annotation, "Identificador alterado de X para Y…". The annotation is visible in the Settings
**Annotations** tab only, never on the v5 cards. See §3.6.

## Reference-level explanation

### 1. Event contract — `myio:device-settings-changed`

```ts
type DeviceSettingsSource =
  | 'general'          // SettingsController.handleSave (Geral tab)
  | 'device-profile'   // DeviceProfileTab.commitEdit (type, label, owner, SERVER_SCOPE attrs, ingestion id sync)
  | 'annotations'      // AnnotationsTab save
  | 'exclusion';       // ExclusionGroupsTab save

interface FieldChange<T = unknown> { from?: T; to: T }

/** Canonical keys MAIN knows how to apply. Anything else goes in `attributes` and is informational. */
interface DeviceFieldChanges {
  label: FieldChange<string>;
  identifier: FieldChange<string>;
  deviceProfile: FieldChange<string>;           // SERVER_SCOPE — the ONLY classification authority (RFC-0207)
  deviceType: FieldChange<string>;              // SERVER_SCOPE `devicetype` (fallback only; see §3.1)
  gcdrDeviceId: FieldChange<string>;
  ingestionId: FieldChange<string>;
  tbDeviceProfileId: FieldChange<string>;       // TB entity "Type (TB)" — informational, no classification impact
  tbDeviceProfileName: FieldChange<string>;
  ownerCustomerId: FieldChange<string>;
  deviceMapInstaneousPower: FieldChange<object | null>; // the JSON document actually written (object, never string)
  log_annotations: FieldChange<AnnotationsDocument>;   // the confirmed document, in the shape the card reads (O-5)
  exclude_groups_totals: FieldChange<object | null>;
  attributes: Record<string, FieldChange>;      // other SERVER_SCOPE keys from "Todos os atributos"
}

interface DeviceSettingsEntityResult {
  deviceId: string;                             // TB device UUID
  changes: Partial<DeviceFieldChanges>;         // only fields whose write SUCCEEDED and whose value changed
  failed?: string[];                            // canonical keys whose write failed (for the modal's message only)
}

interface DeviceSettingsChangedDetail {
  source: DeviceSettingsSource;
  domain?: 'energy' | 'water' | 'temperature';  // hint from the opener; MAIN searches all domains if absent/wrong
  dashboardCustomerId?: string;                 // TB customer of the dashboard that opened the modal
  batchId?: string;                             // set when one save wrote several devices (identifier "atualizar todos")
  entities: DeviceSettingsEntityResult[];       // ≥ 1; one per device actually written
  ts: number;
}
```

Rules:

- **Built from the writes, not from the form.** Each persister returns, **per entity**, the values it actually sent in
  successful requests. The event is built from that result **before** the modal decides its success or error message.
  - A save where the label succeeded and a later attribute failed still emits the label: `result.ok = false` must not
    suppress the emit (`SettingsController.ts:304-409`).
  - `deviceMapInstaneousPower` carries the JSON document the persister built from the flat limit fields
    (`SettingsPersister.ts:100-150`), not the list of key names.
- **Only real changes.** A field is included only if its value differs from the loaded state. The loaded state is
  refreshed after each successful write, as ED-1413's `setLoadedLabel` already does for the label. Values are
  normalized before comparing (JSON object vs string, trimmed strings).
- **Nothing written → no event.** A save in which every write failed emits nothing.
- **One event per save action.**
  - The Geral "Salvar" emits one event with all of its entities: the device, plus the space siblings when "atualizar
    todos" was chosen.
  - `DeviceProfileTab` emits one event per inline ✔️.
  - The ingestion-id sync (`DeviceProfileTab.ts:475`, `saveAttribute` outside `commitEdit`) also emits, with
    `ingestionId`.
  - The tariff flow of `DeviceProfileTab.ts:761-796` keeps its own path and does not emit.
- **Name and emitter.** The event name is exported as `DEVICE_SETTINGS_CHANGED_EVENT`. Every emitter uses one helper,
  `emitDeviceSettingsChanged(detail)`, in `settings/deviceSettingsEvents.ts`. The helper is guarded against `window`
  being undefined (tests/SSR).
- **Back-compat.** `myio:annotation-changed` (HEADER, AnnotationServiceOrchestrator) and `myio:device-exclusion-updated`
  keep firing unchanged. The legacy exclusion listener becomes an adapter (§3.3). When the new modal emits both events
  for the same save, MAIN applies the exclusion **once**: it de-duplicates by `deviceId` + field + value inside the
  coalescing window.
- **Opener callbacks.** `onSaved` in `TELEMETRY` stays log-only. Openers other than the card (MENU ~L1209 / ~L2296 /
  ~L2562, the HEADER annotations panel) get the update because the modal emits and MAIN consumes. For those openers the
  modal still needs `dashboardCustomerId`: it comes from `MyIOUtils.customerTB_ID`. When `domain` is missing, MAIN
  searches all domains.

### 2. Effects (MAIN_VIEW) — per device and field, not one class per window

Rev. 3 coalesced by "the most severe class wins". That **loses work**: if device A is removed and the limits of device
B are saved in the same window, the result must be "remove A **and** re-status B". Rev. 4 separates two things:

- **Effects** are applied **per device and field**, immediately, in arrival order.
- **Publication** is coalesced **per domain**, with at most one `requestSummary()` per window.

| Effect | Triggered by | MAIN action on the item(s) |
|---|---|---|
| **REMOVE** | `ownerCustomerId` ≠ `dashboardCustomerId` | drop the item from every domain cache and label index; tombstone it in the overlay (§3.2); mark the domain dirty + summary; toast |
| **MOVE-DOMAIN** | a `deviceProfile` whose domain differs from the item's current domain | §3.5 (Slice B). Source and target domains are recorded **before** the profile is patched. |
| **RESTATUS** | `deviceMapInstaneousPower`, or a `deviceProfile` change that changes which limit range applies | recompute `deviceStatus` from the base connectivity status (§3.4) |
| **RELABEL** | `label` | patch the label-derived fields and indexes (§3.1); trigger the ALARM re-render |
| **PATCH** | everything else (`identifier`, `deviceProfile` within the domain, `log_annotations`, `exclude_groups_totals`, `gcdrDeviceId`, `ingestionId`) | patch the item. `exclude_groups_totals` also marks summary. |

`tbDeviceProfile*` and unknown `attributes` are informational: they update `item.attributes` for display only. They do
not change classification, because classifiers read canonical properties, not the `attributes` bag. A `deviceProfile`
that classifies as `ocultos` is a normal PATCH: `populateState` hides the card, and the modal says so inline (§5).

### 3. MAIN_VIEW handler

```js
// Removable listener, registered at module scope before any await (CLAUDE.md pattern 1).
const _onSettingsEvt = (ev) => _onDeviceSettingsChanged(ev.detail);
window.addEventListener(DEVICE_SETTINGS_CHANGED_EVENT, _onSettingsEvt);
// onDestroy: removeEventListener + clear the per-domain timers + bump _settingsContextRev (drops late responses).

function _onDeviceSettingsChanged(detail) {
  if (!detail?.entities?.length) return;
  if (detail.dashboardCustomerId && detail.dashboardCustomerId !== _currentCustomerTbId()) return; // stale shopping
  for (const { deviceId, changes } of detail.entities) {
    _recordOverrides(deviceId, changes, detail);              // §3.2 — keyed by dashboard customer + deviceId
    const hit = _findCachedItem(deviceId, detail.domain);     // all domains, match item.tbId || item.id
    if (!hit) { _markRehydrateFallback(detail.domain); continue; } // at most 1 per window
    for (const effect of _effectsOf(hit, changes)) effect.apply(hit); // per field (§2)
    _markDirty(hit.domain, _needsSummary(changes));
  }
  _schedulePublish();                                          // 150 ms, one publication per dirty domain
}
```

#### 3.1 Field mapping and label indexes

- **Field mapping.**
  - `identifier` → `item.identifier`.
  - `deviceProfile` → `item.deviceProfile`.
  - `deviceType` → `item.deviceType` (fallback field only; RFC-0207).
  - `gcdrDeviceId` / `ingestionId` → the same item fields.
  - `deviceMapInstaneousPower` → `item.deviceMapInstaneousPower`, then RESTATUS.
  - `log_annotations` → `item.log_annotations`.
  - `exclude_groups_totals` → `item.excludeGroupsTotals`.
- **Label-derived fields.** The authoritative item is born with `label`, `entityLabel` and `name` (`MAIN:9014-9030`),
  and TELEMETRY keeps `entityLabel` in its projection.
  - RELABEL updates `label`, `labelOrName` and `entityLabel`.
  - It **keeps `name`**, the technical key, unchanged.
- **Label indexes.**
  - `entityNameToLabelMap` (`MAIN:4847-4885`): set the entry explicitly.
  - `gcdrDeviceNameMap`: it is guarded by `!has` (`MAIN:4877`). Call `set` explicitly on both the full `gcdrDeviceId` key
    and the `gcdr:<first8>` key.
  - When `gcdrDeviceId` itself changes, delete the old keys first.
- **ALARM re-render.** Two `Map.set` calls do not refresh a list that is already open. ALARM enriches its list at
  render time and already listens to `myio:orchestrated-devices-updated` (`ALARM:181-205`, `:447-471`). After a RELABEL
  MAIN dispatches that event, so ALARM re-renders with the alarms it already has, without a fetch. The HEADER alarm
  tooltip reads the same index the next time it opens.
- **`tbDeviceProfileId` / `Name` do not touch `item.deviceType`** (F0-5).

#### 3.2 Override overlay — reconciled at publication time

`buildMetadataMapFromCtxData` (`MAIN:9102`) reads the label from `row.datasource.entityLabel` (`:9199`). ThingsBoard
does not refresh the `datasource` after the dashboard loads, so a real hydration rebuilds `allItems` from stale
metadata. An overlay applied only when metadata is built is not enough either: a fetch that started **before** the save
can finish **after** it and publish the old items. MAIN publishes both a skeleton and a final result (`MAIN:10674-10705`).
Its existing guard tells periods apart but accepts a result of the same period.

The overlay is `_settingsOverrides: Map<customerTbId, Map<deviceId, { [field]: { value, rev, ts } }>>`:

- **Written** by `_recordOverrides` for every entity of every event. `rev` is a per-device revision that increases on
  every event.
- **Applied at the publication boundary.** Every list that reaches `emitProvide` passes through
  `_applySettingsOverrides(domain, items)` first. That includes the skeleton, the cache, the final fetch response and
  the removals. Tombstones are filtered out and MOVE-DOMAIN targets are injected (§3.5).
- **Async guard.** Every async operation (hydration, single-device fetch) captures the shopping context and the
  device revisions when it starts. A response is dropped when the shopping changed. When a device's revision is newer
  than the captured one, the overlay wins for that device.
- **Cleared per field** only when an authoritative echo carries the same value. TB is authoritative for label and
  attributes. Values are normalized before comparing (JSON object vs string).
- **O-4 (resolved in rev. 4).** There is no TTL. A value is held until TB confirms it or until the context ends:
  customer switch, widget destroy or page reload. A TTL would bring back the reversion AC-11 forbids.
- **Tombstones are per dashboard customer.** An owner change from A to B hides the device on A's dashboard. It does not
  hide it on B's dashboard, where it can appear normally.

#### 3.3 Publication and coalescing

- **Publish over `allItems`.** Always publish with `reemitLoadedDomains([domain], customerTB_ID)` (RFC-0241) over
  `allItems`, never over the "Status Disp."-filtered subset.
- **Coalescing.** One 150 ms timer per domain coalesces the **publication** of all effects applied in that window.
  Effects are never merged or downgraded.
  - A `summary` flag anywhere in the window adds a single `requestSummary()`.
  - Duplicate entries from the legacy exclusion adapter are ignored.
- **Empty domain is a real state.** Today `emitProvide` returns early on an empty list (`MAIN:10789`), and
  `reemitLoadedDomains` skips an empty source (`:10880`). A loaded domain whose last device was moved or removed would
  keep the old card and totals on screen. MAIN must distinguish two cases:
  - **"loaded and now empty":** publish the empty list as authoritative. Groups, totals and "Status Disp." counters go
    to zero, and the empty state stays available to widgets mounted later.
  - **"no data yet during load":** the current skip is kept.
- **Rehydrate fallback.** When an item is not cached (domain not loaded), call `hydrateDomain(…, { force: true })` at
  most once per window. The overlay places the device correctly when that hydration publishes.
- **Exclusion adapter.** The existing `myio:device-exclusion-updated` listener (`MAIN:11317`) becomes a thin adapter
  that calls the new handler. That removes its direct mutation of `cachedEnergy.periodKey` (`:11343`) and its
  energy-only `i.id` lookup (`:11326`).
- **`STATE.itemsBase` belongs to each TELEMETRY.** It is rebuilt from `window.STATE` (`TELEMETRY:2019`,
  `:7221-7252`), so MAIN never mutates it. After a publication, the following must still be right:
  - the projections;
  - a column that became empty;
  - the active selection and filter.

  "Status Disp." counters iterate `allItems` per domain (`MAIN:1950`). A move between two columns of the same domain
  can legitimately leave them unchanged.

#### 3.4 RESTATUS — recomputed from the base connectivity status

The card status/icon (`deviceStatus`) is computed in MAIN (`MAIN:8956-8984`) and only read by `renderList`
(`TELEMETRY:3205`). The computation refines **only a base `power_on` status**. Its inputs are the instantaneous
consumption, the timestamp, the profile and the effective limits. The card may already be in alert because of the
**old** limits, so running the test on the already-refined status would never let it return to normal.

The full sequence will be extracted into `_computeEnergyStatus(baseStatus, inputs)`, with its inputs kept on the item
(`_baseConnectivityStatus`). It is reused on first load and by RESTATUS. RESTATUS also runs when a `deviceProfile`
change alters which limit range applies. Cases to validate:

- alert → normal with the same reading;
- offline stays offline;
- a removed device override falls back to the customer limit.

#### 3.5 MOVE-DOMAIN — cross-domain move (Slice B; never blocked)

The modal does not block a `deviceProfile` that moves a device to another domain. It asks for confirmation with
`openConfirmDialog`, for example "Este device vai sair de Energia e passar para Água".

**Admission is by alias, not by profile.** This answers the first half of O-8b.
`buildMetadataMapFromCtxData` picks `ALLOWED_ALIASES_BY_DOMAIN[domain]` and discards rows from other aliases before
building the per-entity entry (`MAIN:9090`, `:9128`, `:9184`). `resolveGroup(item, profile, domain)` takes the domain as
input. So changing the profile of an energy row can change its column, but the first water hydration may still receive
zero rows for that TB id. MAIN therefore:

1. **Resolves the intended domain** from the new `deviceProfile`, and records source and target before patching.
2. **Leaves the source.**
   - Removes the item from `MyIOOrchestratorData[source].allItems`.
   - Tombstones it for the source domain in the overlay.
   - Publishes the source domain, including the empty case. This happens in the same window.
3. **Keeps the identity outside the old alias index.** The overlay stores the identity fields: `id` / `tbId`,
   `label`, `identifier`, `deviceProfile`, `gcdrDeviceId`, `ingestionId`, `customerId`.
4. **Enters the target.**
   - **Target loaded:** MAIN injects a pending item into the target `allItems` at the publication boundary, then
     fetches its values. The pending state reuses the existing skeleton path: `_loading` (`MAIN:10424`) is projected by
     TELEMETRY to `dataLoading` (`:7192`, `:7382`).
   - **Target not loaded:** the overlay injects the item on the target's first hydration. That hydration is the
     checkpoint for AC-13.
5. **Pending values never count as zero.** TELEMETRY's normal projection turns `null` energy/water into zero
   (`:7252-7265`), and the water summary counts `items.length`. While a value is pending, the card stays visible and is
   **left out of** the following, until the value arrives:
   - sums and averages;
   - percentages;
   - the "devices with reading" counts.
6. **Single-device fetch.** The per-domain fetch is called for the current period with the device's `ingestionId`, in
   the target unit (m³ / °C). If no single-device call exists, the fallback is `hydrateDomain(target, period,
   { force: true })`. Which call to use must be verified in Phase 0 (O-8b, second half).
   - **No series in the new domain:** the load finishes as **"sem leitura"**.
   - **Late response** (after a period or owner change): dropped by the async guard (§3.2).
7. **De-duplication.** When the device later arrives under the new alias (after a TB/dashboard config change), the
   alias row wins and the injected item is dropped. The same applies to the opposite direction, and to a second move
   that starts before the first one finished.
8. **Feedback.**
   - The modal shows "Card movido para Água → <grupo>" inline.
   - After it closes, the destination TELEMETRY scrolls to the card if it is rendered.
   - Otherwise MAIN shows a toast "Device movido para Água".

**Interim behaviour (Slice A only — removed in Slice B).** Between Slices A and B a cross-domain `deviceProfile`
change was saved but MAIN applied only the overlay, and the modal said "A mudança de domínio aparece após recarregar a
página". Slice B replaces that notice with the real move and the confirmation above.

**Domain rule (Slice B; unified in PR #188).** There is one rule, `resolveProfileDomain(profile, { solenoidDomain })`
in `src/utils/devices/deviceItem.js` (exported from `index.ts`):

| `deviceProfile` | Domain |
|---|---|
| `HIDROMETRO*`, `TANK`, `CAIXA_DAGUA`, `*WATER*`, `CISTERNA*` / `CAIXA*` (except `BOMBA_*`) | water |
| `TERMOSTATO*`, `SENSOR_TEMP`, `*TEMP*` | temperature |
| `SOLENOIDE` | water by default (the BAS needs it); **energy on the shopping dashboard, for now** |
| anything else | energy |
| empty | `null` (the caller decides) |

- `getDomainFromProfile(p)` = `resolveProfileDomain(p) || 'energy'` (BAS and other consumers).
- `settingsProfileDomain(p)` = `resolveProfileDomain(p, { solenoidDomain: 'energy' })`: used by the modal, the combobox
  preview (Slice C) and MAIN v-5.2.0 through `LIB_SYMBOLS`.
- MAIN's `_settingsProfileDomain` keeps **no copy of the rule**. With an older library it falls back to
  `getDomainFromProfile` with `SOLENOIDE` forced to energy; with no library it returns `null` and
  `createOrchestratorItem` defaults to energy.
- `deviceInfo.detectContext`: `CISTERNA` in the water domain → context `caixadagua`. **BAS impact:** cistern devices
  now show as water instead of being dropped.

**Single-device value (O-8b, resolved in Slice B).** MAIN v-5.2.0 has no single-device value fetch for energy/water:
values come from the per-customer `/summary` (cached per period) or `/devices/totals`. `hydrateDomain(target, period,
{ force: true })` does **not** help, because admission is by alias (F0-12): the target hydration never brings the moved
device. MAIN therefore reads the device's row (by `ingestionId`) from the target's per-customer `/summary` — usually
already cached by the prefetch — with `/devices/totals` as fallback; temperature uses `latestHourlyTemperature` on the
summary row. No row or no value → "sem leitura".

#### 3.6 Identifier (LUC) and space siblings (Slice A2)

A space (store) may have several sensors that share one identifier, for example three `3F_MEDIDOR` and two
`HIDROMETRO`. That shared identifier is the only link between them. `commercialTwin.ts:91-156` already finds the
energy↔water "twin" by `identifier` + same customer to keep ABL / contract / segment / activity in sync, and
`pickCommercial` writes only those four fields. Changing the identifier of one sensor therefore **silently breaks the
link**. This happens today, and in rev. 3 it would also have been masked by a memory-only twin patch.

**`findSpaceSiblings` helper** (library, Strategy-style resolver; MAIN provides the dashboard index):

- **Match:** same identifier (case-insensitive, trimmed), same dashboard customer, any `deviceProfile` or domain.
- **Only sensors on this dashboard.** The source is **every datasource row of MAIN**, across all aliases (energy,
  water, temperature), whether or not that domain has been hydrated yet. It is exposed as
  `MyIOOrchestrator.findDevicesByIdentifier(identifier)`. A sensor that exists in TB but not on this panel is not
  listed.
- **Resolved before the write, with the old identifier.** After the save the siblings can no longer be found.

**Modal** (`openConfirmDialog`, RFC-0205), shown only when there are siblings:

> ⚠️ Você está alterando o LUC **LOJA-101** de um espaço que tem outros sensores cadastrados:
> • Loja 101 – Energia 2 (`3F-0042`)
> • Loja 101 – Água (`HID-0017`)
>
> [Ok, ciente — atualizar apenas este] [Ok, ciente — atualizar todos] [Cancelar]

- **Cancelar:** nothing is written, and the Settings modal stays open and editable.
- **Apenas este:** only the open device is written. The siblings keep the old LUC.
- **Atualizar todos:** the open device and every listed sibling are written, one request per TB id. The result is
  collected per id and published in **one** event (`entities[]`, `batchId`). On partial failure the modal lists the
  sensors that kept the old LUC. Successful writes are not rolled back.
- **More than one candidate per profile** is allowed: the list shows all of them. **Zero siblings:** no dialog. The
  existing ED-1413 label-change confirmation is the UI precedent.
- **The inline ✏️ of "Perfil Disp." → `identifier`** (`DeviceProfileTab.commitEdit`) goes through the same helper and
  dialog.
- **Commercial data follow the siblings** (decided in rev. 4). `findCommercialTwins` (today: a TB query for the
  opposite profile only) is replaced by `findSpaceSiblings`. ABL / contract / segment / activity are read from and
  written to the store sensors (`3F_MEDIDOR` / `HIDROMETRO`) among the siblings on this dashboard.
  **Superseded by O-11 (union), below.**

**Commercial data: union (O-11, implemented).** On save, ABL / contrato / segmento / atividade are written to the
union of:

- **(a)** the TB twin(s) of `findCommercialTwins` (opposite store profile, same identifier + customer), as before;
- **(b)** the space siblings on this dashboard (`findSpaceSiblings`), store profiles only (`3F_MEDIDOR` /
  `HIDROMETRO`). A sibling whose `deviceProfile` is unknown is left out; the TB twin still covers it through (a).

Rules (`commercialTwin.ts` `unionCommercialTargets` / `resolveCommercialTargets`, `SettingsController.saveSettings`
step 3):

- **De-duplication:** by TB id, without the open device. A device found by both sets is written once (`source:
  'both'`). Only the open device's store profile enables the sync, as before.
- **Lookup identifier = as saved.** A2 writes the identifier (device, then "atualizar todos" siblings) **before** the
  commercial sync, so the sync uses the identifier the device holds after this save:
  - unchanged → (a) reuses the twins resolved at open (no extra TB request) and (b) uses the same identifier;
  - changed → (a) re-queries TB with the new identifier and (b) resolves siblings with the new identifier, plus the
    siblings that "atualizar todos" just moved (MAIN's index only sees their new LUC after the event);
  - "apenas este" → the old space no longer receives the commercial data (it keeps its own).
- **Fallbacks:** no MAIN resolver or an older MAIN → (b) = `[]` (exactly the previous behaviour). A failing TB twin
  query still syncs (b); a failing resolver still syncs (a). A twin query that failed at open is retried on save.
- **Partial failures:** one result per TB id in `PersistResult.commercialTwins` (now with `source`); the modal reuses
  the message "Dados de cadastro não replicados em …". No rollback, no confirmation dialog (automatic, as before).
- **Event:** every written target is in the single `myio:device-settings-changed` `entities[]`, with the commercial
  fields under `changes.attributes` (`from` = the TB twin's values when known; siblings carry only `to`). MAIN treats
  `attributes` as informational: the fields are not shown on the cards, nothing is patched and no rehydrate is
  scheduled (`_onDeviceSettingsChanged` skips entities without canonical fields).
- **GCDR queue:** unchanged. `deviceChangesQueue` only annotates `label` and `identifier`; commercial fields are never
  recorded.

**GCDR `system` annotation.** Every identifier write is recorded through the ED-1413 queue (`deviceChangesQueue`) with
`POST /api/v1/devices/:id/changes` (RFC-0094 G-2, `source: 'tb-settings-modal'`):

- A new `buildIdentifierChangeEntry` sits next to `buildLabelChangeEntry`. Its body is
  `changes: [{ field: 'identifier', from, to }]`.
- **Apenas este:** one entry for the open device. The siblings are **not** annotated (decided in rev. 4).
- **Atualizar todos:** one entry per written device, each with its own `changeId` and a shared `batchId`.
- GCDR creates the annotation "Identificador alterado de **X** para **Y** em … por …". This needs **ED-1457**:
  - `identifier` in `ANNOTATED_DEVICE_CHANGE_FIELDS`;
  - one annotation per annotated field in a change set;
  - optional `batchId`.
- The generic `POST /annotations/system` (ED-1444) is **not** used. It is meant for server-to-server integrations with
  a `annotations:system:write` key, and its `kind` list is closed.

**Where `system` annotations are shown.**

- **Shown:** in the Settings **Annotations** tab only, read-only, merged from GCDR by
  `AnnotationsTab.mergeGcdrSystemAnnotations()` (ED-1413).
- **Never shown:** in the v5 card annotation badge/tooltip (`AnnotationIndicator`, which reads TB `log_annotations`) or
  in the HEADER annotations panel (RFC-0203).
- **`onAnnotationChange` callback.** `AnnotationsTab.onAnnotationChange` must pass the TB-only list (filtered by
  `gcdrReadOnlyIds`), as `saveAnnotations` already does.
- **RFC-0219 must keep this rule.** When it moves the card indicator to GCDR, the card must filter out `type ===
  'system'`.

### 4. Emitters (library)

| Emitter | Change |
|---|---|
| `SettingsPersister` | Returns, per entity, the values actually sent in successful requests: label, attribute map, the built `deviceMapInstaneousPower` JSON. Also returns the failed keys. |
| `SettingsController.handleSave` | Builds the event from the persister result **before** choosing the success/error message, and emits whenever at least one entity has a change. It refreshes the loaded state after each successful write. When the identifier changed, it runs §3.6 first. The 500 ms auto-close is kept on full success. |
| `DeviceProfileTab.commitEdit` | After each successful branch, emits the canonical key: `label`, `tbDeviceProfileId`+`Name`, `ownerCustomerId`, `deviceProfile`, `identifier` (via §3.6), `gcdrDeviceId`, or an `attributes` entry. The ingestion-id sync (`:475`) emits `ingestionId`. The tariff flow (`:761-796`) is unchanged. |
| `AnnotationsTab` save | Keeps `myio:annotation-changed`. Also emits `log_annotations` with the **confirmed** document, in the format the card reads (O-5), after the TB response. |
| `ExclusionGroupsTab` save | Keeps `myio:device-exclusion-updated`. Also emits `exclude_groups_totals` with `source: 'exclusion'` when the state changed. **PR #188:** both events and the localStorage write happen only after the TB save succeeds. On failure the form reverts to the previous value and shows "Erro ao salvar no ThingsBoard. Valor anterior restaurado." with the error detail in a tooltip (`role="alert"`). |

`domain` and `dashboardCustomerId` are passed from `OpenDashboardPopupSettingsParams` into the tabs' config.

### 5. UX feedback

- **Inline notice in the modal.**
  - When a save causes a group change, `ocultos`, a REMOVE or a cross-domain move, the row shows where the card went or
    why it disappeared.
  - The destination is computed with the same active classification profile the dashboard uses (Slice C detail).
- **Spinner on ✔️** while the TB write is in flight; the ✔️ is disabled.
- **After the modal closes (O-7, resolved in rev. 4):**
  - The modal dispatches `myio:settings-modal-closed` with `{ deviceId }`, the TB id to locate.
  - The visible `TELEMETRY` instance that renders that card scrolls to it **after** its next render and highlights it
    for about 2 s.
  - MAIN owns the toasts: REMOVE, and a move into a domain that is not on screen.
  - If the column is filtered or unmounted, the toast says where the device went, for example "Loja 112 movida para
    Elevadores (oculta pelo filtro atual)".
- **Owner change.**
  - The confirmation ("Este device sairá deste dashboard") is shown only when the device really leaves this dashboard's
    scope.
  - If the user cancels or the write fails, the modal stays open and editable.
  - "Desfazer" is out of AC-5 (O-6).
- **`deviceProfile` "não definido".** The row is always rendered (`DeviceProfileTab.ts:579-582`). When the attribute is
  absent it shows "— (não definido)" in amber, with the tooltip "Sem perfil: este device é contabilizado como Área
  Comum". ✏️ creates the attribute.
- **No `alert()`.** The `alert()` calls in `DeviceProfileTab` (L689, L692, L797) are replaced by an inline row error,
  or by `openMessageDialog` when there is no row.

### 6. TELEMETRY / TELEMETRY_INFO

- **No new data listeners.** Both widgets already react to `myio:telemetry:provide-data`. The only new TELEMETRY
  listener is `myio:settings-modal-closed`, for scroll + highlight. This replaces the rev. 3 "no new listeners" rule.
- **Annotation indicator.** `renderList` rebuilds every card (`TELEMETRY:3141`), and `addAnnotationIndicator` returns
  `null` for an empty active list (`:1204`, `:1218`). A publication with the patched `log_annotations` adds or removes
  the indicator. Editing the text of the only annotation keeps the count but must update the tooltip, which reads text,
  author and due date (`:1141-1218`). That is why the event carries the confirmed document.
- **Card status icon.** Handled in MAIN (RESTATUS, §3.4).
- **Pending values.** Handled through the existing `_loading` → `dataLoading` path (§3.5).

### 7. Exclusion groups — energy now, water later

Today the exclusion tab exists only for energy (`SettingsModalView.ts:469-475`). The water summary (`buildSummaryWater`,
`MAIN:7246`) does not read `excludeGroupsTotals`, and `requestSummary` reads only the energy cache (`MAIN:11626`).
Rev. 4 therefore:

- limits **AC-7 to energy**;
- keeps the event contract and the handler **domain-agnostic**. The event carries `domain`, and MAIN routes the
  exclusion to that domain's summary builder. For water, MAIN does nothing until the summary rule exists.

**Water exclusion (future).** When the product enables it, the following are needed, with no change to the event or
the handler:

- show the tab for water;
- define which water groups can be excluded;
- apply the rule in `buildSummaryWater` and `requestSummary`;
- fix the expected results for entrance, consumers and unmapped points with known values.

O-10 (resolved in Slice B): water exclusion is out of RFC-0243 and will be specified in a future RFC.

## Phase 0 findings (verified in code)

| # | Question | Finding |
|---|---|---|
| F0-1 | Is the card icon recomputed per render? | **No.** `deviceStatus` is computed in MAIN (`MAIN:8956-8984`) from a base `power_on` status; `renderList` only reads it (`TELEMETRY:3205`). Hence RESTATUS from the base status. |
| F0-2 | Does reclassification need an extra step? | **No.** `emitProvide → populateState` (`:10817`, `:7477-7530`) already runs `categorizeItemsByGroup*` + `buildSummary*` on every emit. |
| F0-3 | Does the annotation indicator need a remove path? | **No.** `renderList` rebuilds cards; `addAnnotationIndicator` returns `null` for an empty active list (`TELEMETRY:1141/1204/1218`). |
| F0-4 | Does `gcdrDeviceNameMap` refresh labels? | **No.** It is guarded by `!gcdrMap.has(key)` (`MAIN:4877`), so the handler must `set` explicitly. |
| F0-5 | Where does `item.deviceType` come from? | The `devicetype` dataKey, an attribute (`MAIN:9206`). The TB type does not feed classification. |
| F0-6 | Is `deviceProfile` rendered when absent? | **Yes** (`DeviceProfileTab.ts:579-582`). Only the "não definido" styling is missing. |
| F0-7 | Lookup key in the exclusion handler? | Energy-only `i.id === deviceId` (`MAIN:11326`). The new handler matches `item.tbId \|\| item.id` in all domains. |
| F0-8 | TB echo idempotent? | **No.** The label comes from `row.datasource.entityLabel` (`MAIN:9199`), which TB does not refresh. Hence the overlay (§3.2). |
| F0-9 | Can a partial save lose the label? | **Yes.** Label, attributes and twins have independent results, and any later failure sets `result.ok = false` (`SettingsController.ts:304-409`). Hence the per-entity result (§1). |
| F0-10 | Does `emitProvide` publish an empty list? | **No** (`MAIN:10789`); `reemitLoadedDomains` also skips empty sources (`:10880`). Hence "loaded and now empty" (§3.3). |
| F0-11 | Is the overlay enough at metadata build time? | **No.** A fetch started before the save can publish old items (`MAIN:10674-10705`). Hence reconciliation at the publication boundary (§3.2). |
| F0-12 | How is a device admitted to a domain? | By **alias**: `ALLOWED_ALIASES_BY_DOMAIN[domain]` filters rows before the entry is built (`MAIN:9090/9128/9184`). Hence the target injection (§3.5). |
| F0-13 | What links the "twins"? | Only the shared `identifier` + same customer (`commercialTwin.ts:91-156`). Hence §3.6. |
| F0-14 | Do water totals honour exclusions? | **No.** The tab is energy-only (`SettingsModalView.ts:469-475`); `buildSummaryWater` ignores `excludeGroupsTotals` (`MAIN:7246`). Hence §7. |

## Acceptance criteria

"Immediately" is measured **from the event dispatch to the first render that contains the new value, ≤ 1 s**, on a
large mall (Mestre Álvaro, ~700 devices). The product metric is **zero manual reloads after a save**. Latency on a real
dashboard is a measured target, not a merge gate (see Validation).

| AC | Slice | Criterion |
|---|---|---|
| AC-1 | A | Changing the label (Geral or Perfil Disp.) updates the card title within 1 s. The ALARM list **already open** and the HEADER alarm tooltip (opened again) show the new label, for alarms keyed by full `gcdrDeviceId` and by short code. |
| AC-2 | A2 | Changing the identifier shows the space-siblings dialog when the dashboard has other sensors with the same LUC. "Apenas este" updates only that card. "Atualizar todos" updates every listed card within 1 s. Each written device gets one GCDR `system` annotation, visible only in the Settings Annotations tab. A partial failure lists the sensors that kept the old LUC. The inline ✏️ follows the same flow. |
| AC-3 | A | A `deviceProfile` change that crosses groups **within the domain** moves the card to the correct `TELEMETRY` widget within 1 s, including when it was the last card of its column. The `TELEMETRY_INFO` totals reflect the move. The modal shows the destination inline. |
| AC-4 | A | A `deviceProfile` that classifies as `ocultos` removes the card from every widget, and the modal says so inline. |
| AC-5 | B | An owner change asks for confirmation only when the device leaves this dashboard. After saving, the card and its totals disappear (also when it was the last card) and MAIN shows a toast. The device does not re-appear on the next hydration of this dashboard. |
| AC-6 | B | Adding the first annotation shows the card indicator; archiving the last one hides it. Editing the text of the only annotation updates the tooltip. GCDR `system` annotations never appear on the card. The HEADER badge keeps working. |
| AC-7 | A | Saving **energy** exclusion groups updates the energy `TELEMETRY_INFO` totals, applied once even when both the new and the legacy events fire. The legacy emitter alone also works. |
| AC-8 | B | Saving instantaneous-power limits updates the card status icon within 1 s, from the base status: alert → normal with the same reading works, offline is preserved, and removing the override falls back to the customer limit. |
| AC-9 | A | A save where every write failed emits nothing. A partial save emits exactly the values written. This is tested for four cases: label only, attributes only, one twin failed, total failure. |
| AC-10 | A | The `deviceProfile` row is always visible in Perfil Disp. When absent it shows "não definido" in amber, and ✏️ creates it. |
| AC-11 | A | **Oracle:** after the event, no render shows the old value. This holds for the TB `onDataUpdated` echo, for a hydration that **started before the save** and finished after it, and for the next forced hydration (period change / "Carregar"). |
| AC-12 | A | No `alert()` remains in `DeviceProfileTab`. Errors are shown inline or in `openMessageDialog`. |
| AC-13 | B | A cross-domain `deviceProfile` change (energy ↔ water) is never blocked; it asks for confirmation. The card leaves the source widget and totals within 1 s (also as the last card). **Target loaded:** the card appears within 1 s as loading, gets its value (or "sem leitura"), and only then enters the target totals. **Target not loaded:** the card appears on the target's first hydration. It never re-appears in the source before a reload. Both directions and a second move before the first finishes are covered. Until Slice B ships, the modal says the move appears after reload. |
| AC-14 | C | The `deviceProfile` combobox suggests values from the active rules of the customer and domain plus observed profiles, de-duplicated. For each suggestion it shows the destination group (`resolveGroup`) and category (`resolveCategory`), computed on the edited item with the dashboard's active profile. Unknown free text is flagged before saving. |
| AC-15 | A | Closing and reopening the dashboard state (customer switch, widget remount) leaves no duplicate listener and no late update from the previous shopping. |

## Implementation plan

One feature branch from `desenv` and one PR to `desenv`. Slices are delivered as separate commits; A2 / B / C may get
their own PRs if the review is easier.

| Slice / Phase | Content |
|---|---|
| **Phase 0 (remaining)** | O-8b, second half: is there a single-device value fetch per domain, or must the target fall back to `hydrateDomain(force)`? |
| **Slice A — MVP** (ED-1453) | <ul><li>**Library:** per-entity persister result; `deviceSettingsEvents.ts`; emitters; inline notice + spinner; "não definido" styling; `alert()` removal.</li><li>**MAIN:** removable handler; per-field effects; overlay with revisions applied at the publication boundary; empty-domain publication; per-domain coalesced publication; label indexes + ALARM re-render; exclusion adapter (energy); interim notice for cross-domain profile changes.</li><li>**ACs:** 1, 3, 4, 7, 9–12, 15.</li></ul> |
| **Slice A2 — identifier & space siblings** (ticket to create; needs ED-1457) | `findSpaceSiblings` + `MyIOOrchestrator.findDevicesByIdentifier`; 3-option dialog; multi-entity write + event; `buildIdentifierChangeEntry` + `batchId`; commercial data via siblings; `onAnnotationChange` TB-only. AC-2. |
| **Slice B** | Owner (confirm + REMOVE + tombstone + toast); RESTATUS from the base status; MOVE-DOMAIN (§3.5); annotations document (AC-6); `myio:settings-modal-closed` scroll + highlight. ACs 5, 6, 8, 13. |
| **Slice C** — implemented (PR #186) | `deviceProfile` combobox with destination preview (O-3 resolved). AC-14. See [Slice C — implementation](#slice-c--implementation). |
| **Validation** | See below; then publish the library and sync the widgets. |

### Slice C — implementation

AC-14 is covered. What was built:

- **Library, pure** (`settings/device-profile/deviceProfileSuggestions.ts`, exported from `index.ts`):
  - `getDeviceProfileSuggestions({ domain, customerProfile, observedProfiles, query?, limit? })` takes the profiles
    referenced by the active rules of the domain (`groups.rules[].deviceProfiles`, `categories.storeDeviceProfile`,
    `categories.rules[].deviceProfiles`, `conditional.deviceProfiles`; never the `ocultos` substring patterns) and the
    observed profiles. It de-duplicates case-insensitively and ranks observed + rule-backed first, then observed only,
    then rule only (most used first, then alphabetical).
  - `previewDeviceProfileDestination` runs `resolveGroup` and `resolveCategory` on a copy of the item with the edited
    `deviceProfile` (so `ELV-` / `ESC-` / `CAG` identifiers count), with the rules of the **target** domain (single
    domain rule `settingsProfileDomain`, Slice B). Labels: `Área Comum › Elevadores`, `ocultos ⚠`,
    `Área Comum (não reconhecido)` (free text with no rule and not observed, flagged in amber),
    `Área Comum (sem regra explícita)` (observed but no rule), `Água › Lojas` (cross-domain).
- **Modal** (`DeviceProfileTab`): the ✏️ of `deviceProfile` is an accessible combobox (`role="combobox"` /
  `listbox`, ↑↓ / Enter / Esc, `aria-activedescendant`, focus stays on the input). Free text is allowed. Each
  suggestion shows its destination and tags (`atual`, `N no painel`, `regra`); a live line under the row shows the
  destination of the typed value **before saving**. Enter with the list closed saves through the existing Slice A/B
  flow (cross-domain confirmation, inline notice, event). Esc with the list open only closes the list.
- **Active profile**: config → `MyIOUtils.deviceClassificationProfile` (MAIN) → library `getActiveProfile()`.
- **MAIN v-5.2.0**: `MyIOOrchestrator.getObservedDeviceProfiles(domain)` returns `{ profile, count }[]` from the raw
  `ctx.data` rows (all aliases) plus hydrated items, with the settings overlay applied.
- **Degradation**: without a classification profile the combobox lists only the observed values and the preview says
  "destino indisponível"; without MAIN (or with an older MAIN) the observed list is `[]`.

### Test plan

- **Persistence through the modal (Vitest).** Exercise both label/identifier editors (Geral and Perfil Disp.) with a
  simulated transport. Capture, for each save:
  - the request bodies;
  - the status of each operation;
  - the ids;
  - the emitted event.

  Assert that what was written equals what MAIN received. Cases:
  - full success;
  - label only;
  - attributes only;
  - one sibling failed;
  - total failure;
  - "apenas este", "todos" and "cancelar".

  CDP injection of a synthetic event covers only the consumer, not this path.
- **MAIN handler with controlled concurrency (Vitest, fake timers + controlled promises).** Use the `readFileSync` +
  `new Function` pattern of `tests/components/goals-tariffs-hub/v520MoneyMode.test.ts`. Scenarios:
  - start a hydration, save, publish the skeleton, then resolve the old response;
  - two saves in one window (remove A + limits of B);
  - a legacy exclusion event together with the new one;
  - a customer switch mid-flight;
  - a remount (no duplicate listeners).

  Assert the sequence of rendered values, the domains published and the number of publications.
- **Edge cases.** Last item of a domain (1 → 0) for move and remove; a pending value never counted as zero; RESTATUS
  alert → normal.
- **Acceptance in the showcase.** In `main-view-shopping`, use cards with known values. Check cards, tooltips, groups
  and summaries before and after each save, including the last card.
- **Real dashboard (measured, not a gate).** Measure, per affected widget:
  - the time from dispatch to the first render with the new value;
  - the next render after "Carregar".

  Record the 1 s target for the pending card separately from the latency of the final reading. For AC-13 with a
  closed target, the checkpoint is the target's first hydration.

## Drawbacks

- MAIN_VIEW (~11k lines) gets another listener, the overlay and a publication hook. This is mitigated by keeping the
  logic in one small block, tested in isolation.
- The overlay is client-side state that can diverge from TB, for example when another admin edits the same device at
  the same time. It is cleared when TB echoes the same value and does not outlive the context.
- Re-publishing a domain is O(n). n is at most ~700 per dashboard, and publications are coalesced.
- "Atualizar todos" writes several devices without a transaction. Partial failure is reported but not rolled back.

## Rationale and alternatives

- **Full page reload after save.** This was the previous behaviour. It is slow (10–60 s) and loses filters and the
  selection.
- **TELEMETRY patches its own list.** This cannot move a card to another widget, does not update the totals, and splits
  the source of truth.
- **Wait for the TB subscription.** Entity fields never arrive, and the `datasource` metadata stays stale (F0-8).
- **"Most severe class wins" coalescing (rev. 3).** Rejected in rev. 4 because it loses work across devices.
- **Overlay applied only at metadata build (rev. 3).** Rejected because in-flight fetches revert it (F0-11).
- **Overlay TTL.** Rejected because it re-introduces the reversion AC-11 forbids.
- **Identifier propagated only in memory (rev. 3).** Rejected because the next reload breaks the sibling link
  (F0-13).
- **`POST /annotations/system` for identifier annotations.** Rejected because it needs a server-to-server key in the
  browser, has a closed `kind` list, and would duplicate the audit already made by `/changes`.

## Prior art

- `myio:device-exclusion-updated`: patch the cache, then re-emit with `_recalc_`.
- RFC-0241 `reemitLoadedDomains`.
- ED-1413 (PR #178): confirmation dialog before saving, idempotent GCDR change queue, `system` annotations merged into
  the Annotations tab.

This RFC generalizes them.

## Resolved questions

| Question | Resolution |
|---|---|
| Q1 — Does "Type (TB)" affect classification? | **No.** `deviceProfile` is the only authority (RFC-0207, F0-5). |
| Q3 — Owner change: disappear or grey out? | **Disappear**, after confirmation, followed by a toast. No ghost state. |
| Q5 — v-5.4.0 now? | **No.** It follows RFC-0201. |
| Q6 — MENU / HEADER openers? | They get the update through the event; `dashboardCustomerId` comes from `MyIOUtils.customerTB_ID`. |
| O-1 — MOVE-DOMAIN | **Rev. 3: never blocked.** Rev. 4 adds alias admission, injection, de-duplication and pending semantics (§3.5). |
| O-2 — Combobox in this RFC? | **Rev. 3: yes**, Slice C. |
| O-3 — Source of combobox suggestions | **Rev. 4:** active rules of the customer and domain + observed profiles, de-duplicated. The preview uses `resolveGroup` and `resolveCategory` (`deviceClassificationProfile.ts:490`, `:546`) on the edited item. |
| O-4 — How long does the overlay hold a value? | **Rev. 4:** until TB confirms the same value or the context ends (customer switch, destroy, reload). No TTL (§3.2). |
| O-5 — Shape of `log_annotations` in the event | **Rev. 4:** the confirmed document, in the shape the card reads, because the tooltip needs text, author and due date (§6). |
| O-7 — Who owns scroll / toast? | **Rev. 4:** MAIN owns toasts; the visible TELEMETRY scrolls after render, on `myio:settings-modal-closed` (§5). |
| O-8 — What links energy ↔ water twins? | **Rev. 4:** only the shared `identifier` + customer (F0-13). Replaced by space siblings (§3.6). |
| O-8b (first half) — How is a device admitted to a domain? | **Rev. 4:** by alias (F0-12); see §3.5. |
| O-9 — Jira ticket | **ED-1453** (Slice A) and **ED-1457** (GCDR identifier annotation), Sprint 20. |
| Identifier: one device or all? | **Rev. 4 (Rodrigo):** dialog with "apenas este" / "todos" / "cancelar", listing siblings on this dashboard (§3.6). |
| Annotate siblings on "apenas este"? | **Rev. 4:** no. Only written devices are annotated. |
| Commercial data and siblings | **Rev. 4:** commercial sync uses `findSpaceSiblings` (§3.6). **Superseded by O-11 (union):** TB twin + siblings. |
| Water exclusion | **Rev. 4:** AC-7 is energy only. The contract is domain-agnostic, and water is tracked as future work (§7, O-10). |
| `system` annotations on cards | **Rev. 4 (Rodrigo):** Settings Annotations tab only; never on v5 cards or in the HEADER panel (§3.6). |
| O-6 — Owner change "Desfazer" | **Slice B (decided):** no "Desfazer". The owner change asks for confirmation only when the device leaves this dashboard; reverting is a new owner change. |
| O-8b (second half) — Single-device value fetch | **Slice B (verified):** none exists in MAIN v-5.2.0 for energy/water, and `hydrateDomain(force)` cannot bring a moved device (alias admission, F0-12). MAIN reads the device row by `ingestionId` from the target's per-customer `/summary` (cached), falling back to `/devices/totals`; no row → "sem leitura" (§3.5). |
| O-10 — Water exclusion | **Slice B (decided):** out of RFC-0243. It will be specified in a future RFC (groups that can be excluded, rule in `buildSummaryWater` / `requestSummary`, expected results); the event contract and handler already accept it (§7). |
| O-11 — Commercial sync and siblings | **Decided (2026-12-02): union.** ABL / contrato / segmento / atividade sync with the twin found in ThingsBoard (as today) **plus** the space siblings on this dashboard, de-duplicated by TB id. **Implemented** in PR #187 (§3.6, "Commercial data: union"). |
| Legacy exclusion event on TB failure | **Rev. 5 (Rodrigo; PR #188):** on failure nothing is emitted (legacy or new), localStorage is untouched, and the form reverts to the previous value with an error tooltip (§4). |
| Profile → domain rule duplicated | **Rev. 5 (Rodrigo; PR #188):** one rule, `resolveProfileDomain`. `CISTERNA` = water, `SENSOR_TEMP` = temperature, `SOLENOIDE` = energy on the shopping (water in the BAS). MAIN keeps no copy (§3.5). |

## Open questions (rev. 5)

| # | Question | Notes |
|---|---|---|
| **O-12** | GCDR keys used by dashboards must have `devices:write` (for `/changes`) and annotation read. Without them, ED-1413's queue drops the change after 5 × 403. | Validate on a real shopping (also noted on PR #178 and ED-1457, a dependency of Slice A2). |

## Validation and rollout (rev. 5)

All slices are merged in `desenv`. What remains:

1. **Publish the library** and **sync the v-5.2.0 widgets** in ThingsBoard (`MAIN_VIEW`, `TELEMETRY`,
   `TELEMETRY_INFO`, `ALARM`).
2. **Real-dashboard validation** (Mestre Álvaro, ~700 devices): ≤ 1 s from dispatch to render, zero manual reloads
   after a save (see Test plan).
3. **O-12:** confirm the dashboards' GCDR keys have `devices:write` and annotation read.
4. **ED-1457** (GCDR repository): `identifier` annotation and `batchId` — confirm it is delivered (Slice A2
   dependency).
5. **BAS check:** on a BAS with cisterns, confirm `CISTERNA*` devices show as water/`caixadagua` (§3.5).
6. **Jira:** Slice C ticket — confirm it was created and link it.

Out of scope, already decided: water exclusion (future RFC, O-10) and v-5.4.0 (RFC-0201).
