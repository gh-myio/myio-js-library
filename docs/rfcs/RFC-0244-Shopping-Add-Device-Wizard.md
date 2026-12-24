- Feature Name: `shopping_add_device_wizard`
- Start Date: 2026-12-04
- RFC PR: gh-myio/myio-js-library #195 (Slice B) and #196 (Slice C), both merged in `desenv`
- Tracking Issue: none yet (one Jira ticket per slice, to be created; see [Delivery slices](#delivery-slices))
- Status: **Draft rev. 7 (2026-12-12)**. **Slices B and C are merged** in `desenv` (PRs #195 and #196); the real
  write path has **never run against a real system**. Slice A data is partly written in production GCDR (see
  [Slice A — status](#slice-a--status-rev-3)); **Slice D: the library side of undo is implemented** (not yet run
  against a real system); the backend items of Slice D are not started.
  - **Rev. 7** records the `hardwareId` rule for the physical central and the library side of "Desfazer lote"
    (Slice D). See [Rev. 7 update](#rev-7-update-2026-12-12).
  - **Rev. 6** records that the Modbus address is **always computed, never typed** (Rodrigo, 2026-12-12), the rule
    confirmed in the presetup code, the read of the Moxuara central, and closes Q-11 and Q-14. See
    [Rev. 6 update](#rev-6-update-2026-12-12).
  - **Rev. 5** records Rodrigo's later decisions of 2026-12-12 and the GCDR read of the same day: the pilot mall is
    **Moxuara** (it replaces Campinas); Q-17 is closed (typed prefix: batch only); a central is either `entrada` or
    everything that is not entrada; the 15 prefixes are confirmed by read. See [Rev. 5 update](#rev-5-update-2026-12-12).
  - **Rev. 4** records Rodrigo's decisions of 2026-12-12: the pilot mall is **Campinas Shopping**; a missing
    `namePrefix` is no longer a blocker (the operator types it); `namePrefix` is reported written for 15 customers.
    It opens Q-17 and Q-18. See [Rev. 4 update](#rev-4-update-2026-12-12).
  - **Rev. 3** records the GCDR answers for Slice A, the `namePrefix` written for 11 customers, the `centralRole`
    proposal, and closes Q-15.
  - **Rev. 2** applies the review v1 (2026-12-04) together with Rodrigo's decisions. See
    [Review v1 resolution](#review-v1-resolution).
  - **Rev. 1** (2026-12-04) was the first draft.
- Author: Rodrigo Lago (requirements); drafting assisted by Claude
- Scope:
  - **Pilot:** Shopping dashboard **v-5.2.0**, **energy / Lojas** column only, `TELEMETRY` + `MAIN_VIEW`.
    - **MYIO users only.**
    - Real writes run first on the pilot mall, **Moxuara** (rev. 5; Campinas Shopping in rev. 4, "an internal
      shopping" until rev. 3 — see Q-18 for what that changes).
  - **Not in the pilot:** the other columns keep the legacy flow (see the [rollout matrix](#rollout-matrix)).
  - **Out of scope:**
    - v-5.4.0, which follows RFC-0201;
    - Head Office;
    - BAS;
    - temperature.
- Depends on / partially supersedes:
  - **RFC-0240** (device created in the 4 systems: GCDR → Ingestion → TB → Central).
    - The wizard reuses the `MAIN_VIEW` provisioner helpers.
    - It **replaces** the one-screen "+" form **in the energy Lojas column only**.
    - The "+" of the "Disp. Manuais" widget (`kind: 'manual'`) **does not change**.
  - **RFC-0243** (Settings → live update). The wizard uses the same field keys:
    - label;
    - identifier/LUC/SUC;
    - commercial data `abl` / `contract` / `segment` / `activity`.
  - **RFC-0207**: `deviceProfile` is the only classification authority.
  - **RFC-0205**: `openConfirmDialog`.
  - **RFC-0198**: `NewTicketWizard`, the visual reference for the progress dots.
- Key files (current state):
  - `src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/TELEMETRY/controller.js`:
    - `_openManualDeviceModal` L4373;
    - `_openPresetupModal` L4439;
    - `_applyPresetupVisibility` L7632.
  - `src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js`:
    - RFC-0240 block L2240–2850;
    - `_manualIngestionToken` L2313;
    - `detectSuperAdmin` L3732;
    - `LIB_SYMBOLS` L207.
  - Library:
    - `src/components/premium-modals/manual-device/{openManualDeviceModal,createManualDevice}.ts`
    - `src/components/premium-modals/tickets/NewTicketWizard.ts`
    - `src/components/premium-modals/settings/{SettingsModalView,commercialTwin,commercialCatalog,spaceSiblings}.ts`
    - `src/components/premium-modals/upsell/openUpsellModal.ts` ("Forçar relação")
  - GCDR (`gcdr.git`):
    - `src/services/CustomerService.ts:414`: customer tree;
    - `src/dto/request/CentralDTO.ts`.
  - Pre-Setup 2.0 (Next.js): `data-ingestion-prod.git/packages/presetup-nextjs`. See [Prior art](#prior-art).

> **Security.** This document cites **function names only** from these files:
> - `openUpsellModal.ts`;
> - the Pre-Setup;
> - the RFC-0240 block of `MAIN_VIEW`.
>
> Those files contain hardcoded credentials. No value is reproduced here.

# Summary
[summary]: #summary

In the pilot, the "+" of the **energy Lojas** column of the `TELEMETRY` widget opens a **multi-step wizard**. It has
progress dots in the style of "Novo chamado". The wizard registers **1 or N meters** at once:

1. **Single or batch** (N).
2. For each meter:
   - **central** (skipped only when it is unambiguous);
   - **asset/LUC** (existing or new);
   - **data**: label, identifier, the **Modbus address configured on the installed meter**, and optional commercial
     data.

   Type and device name are derived and shown locked.
3. **Review** with preliminary values → **dry run** (no business mutations, every central online) → a **definitive,
   frozen plan** that the operator accepts → the plan is **persisted as an operation** → the **real write** to the
   central, GCDR, Ingestion and ThingsBoard.

The two key properties of the pilot:

- **Resume replays the frozen plan.** Names, slave pairs and IDs are never recomputed. Every remote resource is
  classified as one of:
  - created by this item;
  - found and owned by this item;
  - conflicting;
  - inconclusive.

  An inconclusive item goes to **pending reconciliation**, with guided manual recovery. There is no automatic undo in
  the pilot.
- **Before any write, the wizard refuses to start** in each of these cases:
  - a central is offline;
  - a central's MQTT Sync is already paused by someone else;
  - an address is invalid;
  - capacity is exhausted;
  - the plan cannot be persisted.

  In every case nothing is written. Editable input is kept as a **draft** in `localStorage`.

# Review v1 resolution
[review-v1-resolution]: #review-v1-resolution

Review v1 (2026-12-04) recommended building the UI against a simulated provisioner first. Before real writes it
required three things:

- a durable per-item identity;
- recovery after interruption;
- a decision on the physical address.

Rev. 2 applies the review with Rodrigo's decisions, which take precedence where they differ.

| Review point | Rev. 2 change | Where |
|---|---|---|
| **Blocker 1** — a retry may create a second meter for the same item (siblings `_2`/`_3`/`_4`, recomputed names, a pair taken by the item itself) | **Frozen per-item plan.** At plan acceptance, each item gets a stable `itemKey`. The final name (with `_n`), asset identity, central, slaveId, Modbus address, `ingestionId` and `batchId` are persisted **before the first mutation**. Retry and resume replay it and never recompute. `itemKey` + `batchId` travel to every system that accepts them. Only items **without** external effects can be re-planned. The decisive test: three siblings with the same LUC, resumed after a lost create response. | [Frozen plan](#frozen-plan-and-markers), AC-23, AC-35 |
| **Blocker 2** — TB window between the device POST and the marker; `createManualDevice` swallows a DELETE failure | The TB device POST carries the marker in `additionalInfo` (atomic with creation). The wizard calls the helper with `compensateOnError: false` and records the device ID as soon as the POST returns. Recovery: lookup by **frozen name + customer + marker**. The compensation result is exposed. Confirmed failure is distinguished from lost response for **every** POST. | [Resource classification](#resource-classification), [TB device window](#thingsboard-device-window), AC-34, AC-36 |
| **Blocker 3** — race between read and write; two batches overlapping on the MQTT pause | **Simplified.** No distributed coordination in the pilot. Operational restriction: **one batch per central at a time, no parallel Pre-Setup run on that central.** The central's MQTT Sync pause acts as a semaphore: already paused by someone else ⇒ refuse to start (recoverable conflict state). A frozen slave taken at apply time ⇒ conflict, never silent reallocation of items with effects. Full coordination is deferred to Slice D (backend). | [Concurrency](#concurrency-pilot-restriction), AC-38, R-7, Q-13 |
| **Blocker 4** — physical address decided before the first batch; GCDR `slaveId ≤ 999`; capacity | **Q-1 resolved, changed in rev. 6.** The Modbus address is **always computed from the slaveId**; the operator never types it (rev. 2–5 said the opposite). Before any write the plan validates: uniqueness of the computed pair against the central, capacity (`slaveId ≤ 506`). An address already shown that changes on re-validation requires reconfirmation. TC/multiplier and first-reading scale check are **field acceptance criteria** in the pilot validation, not wizard rules. | [Modbus address and slaveId](#modbus-address-and-slaveid), AC-18–AC-20, [Pilot validation](#pilot-validation) |
| **Blocker 5** — the journal is essential to resume (storage failure, 10-draft cap, expiry, lock, MQTT `finally` dies with the tab) | **Draft vs operation split.** Operations are never expired, evicted or discarded. Rows with effects are resume-only. Storage is **required**: if the plan cannot be persisted, there are zero writes (reverses rev. 1 R-8). A storage failure during apply stops before the next mutation. The MQTT state per central and the obligation to restore it are recorded, and reconciled on resume even if all devices exist. The lock has a heartbeat. Each record has its own key, so there is no shared list. | [Drafts and operations](#drafts-and-operations), AC-26, AC-27, AC-29, AC-37 |
| **Blocker 6** — "Desfazer lote" needs per-resource ownership and central verification | **Undo removed from Slice C, moved to Slice D.** The pilot uses **guided manual recovery by ID**. Reason: a safe undo needs per-resource ownership and a verified central-first removal, so a device never keeps publishing without a destination, and a late compensation never hits a re-assigned slave. | [Partial failure](#partial-failure-and-recovery), D-5, Slice D |
| Contract — Q-5 / GCDR context (`tree.customer`, role dropped by `_manualCentralsOf`, 1000 cap) | Read `tree.customer.metadata.namePrefix` (`CustomerService.ts:414`). The wizard's projection **keeps** central `metadata` (role). Before declaring a name or asset free, use **pagination or a specific lookup**, never the capped tree alone. Q-5 is closed; the deployed version is checked in Slice A. | [Wizard context](#wizard-context), AC-24 |
| Contract — AC-5..AC-7 routing precedence; central name in Review | An **unknown role is never auto-selected** when there is more than one central. Only an explicit role match (or a single central in the customer) skips the step. Review **always** shows the central name. | [Central routing](#central-routing), AC-5–AC-7 |
| Contract — AC-8..AC-14 existing assets (legacy asset without prefix/LUC; a single `identifier?`) | The context exposes **identifier candidates with their origin**. The name source is defined for a customer without `namePrefix`. A legacy asset with no candidate requires a typed identifier with reconfirmation. A shared LUC (allowed) is distinguished from conflicting creations. | [Asset rules](#asset-rules), [Naming](#naming), AC-8, AC-11, AC-17 |
| Contract — AC-22/AC-23 assets in three systems (`gcdrAssetId` written before the GCDR asset exists) | Order: create the missing assets (TB → **GCDR** → Ingestion) → relations → write the TB `gcdrAssetId` link. Identity by **confirmed ID + customer**; a name search is discovery only; a name match in another shopping is never accepted. An asset that exists in only one system is covered. A link failure becomes `link-pending`. Q-11 (asset type) gates Slice C. | [Assets](#step-0--assets), AC-31 |
| Contract — AC-16..AC-18 dry run (slave shown before the plan; POST in `_manualIngestionToken`) | Dry run = **no business mutations**, with an explicit allowlist of read and auth operations. Review labels preliminary values; the **definitive plan** is presented and must be accepted. Each central's connection, response and format are validated. Unknown MQTT status or any unavailable central blocks before the first write. | [Dry run](#dry-run), AC-21–AC-23 |
| Contract — AC-1, AC-2, AC-30 rollout | **Simplified.** Pilot = energy/Lojas, v-5.2.0, MYIO only. Everything else keeps the legacy flow or goes to [Future possibilities](#future-possibilities). Rollout matrix added. The legacy fallback **accepts an offline central**, and its message says so. | [Rollout matrix](#rollout-matrix), AC-1, AC-42 |
| Contract — G11 / R-1 authorization | The pilot runs only on an internal dashboard with effectively restricted access. `plan` / `apply` / resume **revalidate** the active customer and the ownership of every central and asset. Server-side authorization for client release is in Slice D. | [Customer revalidation](#customer-revalidation), AC-41, R-1 |
| Contract — AC-24/AC-25/AC-29 result (callback without item correlation; re-announced IDs) | The step event carries `itemKey`, central, attempt, resource state, compensation and MQTT result. Partial completion is defined. `myio:devices-provisioned` announces only items **newly** completed in that attempt. The result screen separates "Concluídos" from "Precisam de ação". | [Events and result](#events-and-result), AC-40 |
| Recommended pilot validation (4 steps) | Added to the test plan, with TC/multiplier and first-reading scale as field criteria. | [Pilot validation](#pilot-validation) |

# Motivation
[motivation]: #motivation

Today the "+" of normal widgets opens the RFC-0240 one-screen form (`kind: 'standard'`). Its limits:

| Current limitation | Where | Effect |
|---|---|---|
| 1 device at a time | `openManualDeviceModal` (`openManualDeviceModal.ts:384`) | A mall with 30 new stores means 30 cycles of form → review → create → **reload** (`TELEMETRY:4395`). |
| The device always goes to the asset `DevicesSemAsset<Customer>` | `_manualFindSemAsset` (`MAIN:2385`) | The device is born **without a LUC/store**. Someone must "Forçar relação" later, in another tool. |
| Name `3F <SIGLA>_LOJA_<NNN>` | `standardDeviceName` (`createManualDevice.ts:83`) | Differs from the Pre-Setup convention. The name does not say which store it is. |
| Type chosen in a select with 14 profiles | `STANDARD_DEVICE_PROFILES` (`createManualDevice.ts:58`); default is the most common profile in the column (`_defaultStandardProfile`, `TELEMETRY:4357`) | In Lojas the type is always `3F_MEDIDOR`, but the user can still get it wrong. |
| Central is "most used" or a select | `_manualCentralsOf` / `_manualPlan` (`MAIN:2367`, `:2461-2468`) | With 2 centrals (entrada × lojas), the user must know which is which. |
| Modbus address derived from the slave id | `_manualModbusAddr` (`MAIN:2266`) | The address of a real installed meter is whatever the installer configured; a derived address may not match it. |
| An unreachable central is only a warning, and its step is `skipped` | `_manualPlan` (`MAIN:2477-2483`) | The device exists in 3 systems and not on the central. Rodrigo asked for the opposite: central offline = write nothing. |
| Retry/rollback assume every response arrives | `_manualApply` (`MAIN:2651`), `createManualDevice` catch (`createManualDevice.ts:351-354`) | A lost response or a failed compensation leaves orphans with no record of who owns them. |
| No commercial data, no draft | — | ABL/contrato/segmento/atividade only later, through Settings; a failure loses all input. |

**Goals**

- **G1.** Multi-step wizard with progress dots, premium visual pattern (Nunito, `createPremiumModalChrome`).
- **G2.** **Single or batch** registration (N ≤ 20 per batch).
- **G3.** **Central** resolved automatically only when unambiguous. The central's role (`centralRole`) is stored
  explicitly in GCDR.
- **G4.** **Asset/LUC** can be:
  - existing: identifier from explicit candidates with their origin;
  - new, under the customer: `<PREFIX>_<IDENTIFIER>`, e.g. `SMG_L501`.
- **G5.** **Device name** generated by the Pre-Setup convention, read-only, with `_n` on collision, **frozen** in the
  accepted plan.
- **G6.** **Type** fixed in Lojas (`3F_MEDIDOR`), locked.
- **G7.** Same fields as Settings, with the same SERVER_SCOPE keys.
- **G8.** **Modbus address typed from the installed meter**, validated before any write.
- **G9.** **Dry run** without business mutations. Any central offline ⇒ nothing written.
- **G10.** **Frozen plan persisted before the first mutation.** Resume replays it.
- **G11.** **Drafts** (editable) separated from **operations** (with external effects, durable).
- **G12.** **Resource classification** and **pending reconciliation** instead of guessing.
- **G13.** Gate: **MYIO users only**. The pilot runs on internal dashboards.

**Non-goals (pilot)**

- **NG1.** Tree picker for assets.
- **NG2.** Editing or deleting devices (that is Settings, RFC-0243).
- **NG3.** Columns other than energy Lojas; water; temperature; BAS; Head Office; v-5.4.0.
- **NG4.** Calibration in code (multipliers / CT / clamp): checked in the field during pilot validation.
- **NG5.** Live card insertion without a reload (Q-8).
- **NG6.** Backend-held credentials, **automatic undo**, and distributed operator coordination (Slice D).

# Guide-level explanation
[guide-level-explanation]: #guide-level-explanation

A MYIO operator (e-mail `@myio.com.br`) is on site, next to the installed meters. They open the mall dashboard and
click **"+"** in the **Lojas** column of energy. The UI strings below are the real pt-BR labels.

**Step 0 — Drafts and operations (only if any exist).** The first screen, **"Rascunhos de pré-setup não
concluídos"**, has two groups:

- **Operações em andamento.** Batches that already wrote something.
  - Badge "Gravação parcial — retomar" or "Aguardando reconciliação".
  - The only action is **Retomar**. There is no edit, no delete and no expiry.
- **Rascunhos.** Editable batches with no effects.
  - Each shows age ("há 2 h"), item count and the reason of the last attempt ("Central SMG-LOJAS offline").
  - Actions: **Retomar**, **Descartar**, **Novo cadastro**.

**Step 1 — Mode.**

- The operator picks **Único** or **Lote**. In Lote they type the **Quantidade** (2–20).
- **"Mesmo asset para todos"** asks the asset once for the whole batch.

**Step 2 — Central.**

- **Skipped** only when it is unambiguous:
  - the customer has a single central; or
  - exactly one central has the role `lojas`.
- Its dot shows as done, with "Central definida automaticamente: <nome>".
- In every other case (including a central with no role) the operator chooses explicitly.

**Step 3 — Asset (LUC).** There are two tabs:

- **📂 Asset existente.**
  - The operator picks from a filterable list.
  - The identifier comes from the **candidates** shown with their origin, for example "L501 — de 1 medidor existente".
  - One candidate ⇒ locked.
- **➕ Novo asset.**
  - The operator types the identifier.
  - The chip `<PREFIX>_<IDENTIFIER>` appears, read-only.

**Step 4 — Data.**

- **Etiqueta** is forced to uppercase.
- **Identificador / LUC / SUC** is typed for a new asset.
- **Endereço Modbus**: not a field (rev. 6). It is computed with the slaveId and shown in Review; the installer
  configures the meter with it.
- The type `3F_MEDIDOR` is shown locked.
- Optional "Dados de cadastro".
- The device name is read-only.

**Step 5 — Review → plan → write.**

1. The table shows **preliminary** values, labelled "preliminar": name, slaveId.
2. **"Validar"** runs the dry run.
3. The wizard then shows the **definitive plan**: final names, slaveIds, addresses, central, assets to create.
4. The operator clicks **"Aceitar plano e cadastrar"**.
5. The plan is saved first, then written.
6. The result screen separates **Concluídos** from **Precisam de ação**.
7. If something is inconclusive, **"Recuperação guiada"** shows the frozen values and the known IDs per system.

```mermaid
stateDiagram-v2
    [*] --> Entry
    Entry --> Mode: no drafts/operations, or "Novo cadastro"
    Entry --> Review: "Retomar" draft
    Entry --> Applying: "Retomar" operation (replays frozen plan)
    Mode --> Item: single (N=1) or batch (N)
    state Item {
        [*] --> Central
        Central --> Asset: explicit choice, or skipped (unambiguous)
        Asset --> Data
        Data --> [*]: next item or end
    }
    Item --> Review: i = N
    Review --> Item: "Editar" (draft items only)
    Review --> DryRun: "Validar"
    DryRun --> Review: fixable blocker (name, identifier, address)
    DryRun --> DraftSaved: central offline / MQTT unknown / read failure / capacity
    DryRun --> DefinitivePlan: no blockers
    DefinitivePlan --> Review: "Voltar" (plan discarded, nothing written)
    DefinitivePlan --> Persisting: "Aceitar plano e cadastrar"
    Persisting --> Aborted: storage failure (zero writes)
    Persisting --> Applying: operation saved and verified
    Applying --> Conflict: MQTT already paused by others / frozen slave taken
    Applying --> Done: all items complete
    Applying --> Partial: central pending or item failed (confirmed)
    Applying --> Reconcile: inconclusive resource
    Applying --> StorageStop: journal write failed mid-apply
    Conflict --> Applying: "Tentar de novo" later
    Partial --> Applying: "Tentar de novo" (frozen plan)
    Reconcile --> Applying: "Verificar de novo"
    Reconcile --> Done: "Resolvido manualmente" (confirmed by name)
    StorageStop --> [*]: journal export shown; MQTT restored
    Done --> [*]: "Recarregar dashboard"
    DraftSaved --> [*]
    Aborted --> [*]
```

**Example 1 — Outback, three more 3F meters on an existing asset.**

1. The operator picks Lote, N = 3, with "Mesmo asset para todos". The customer has one central, so that step is
   skipped.
2. In "Asset existente" they pick `SMG_L501`. It already contains `3F SMG_L501`, so the candidate `L501` (origin: 1
   existing meter) is locked.
3. They type 3 labels and the 3 Modbus addresses read from the meters.
4. The definitive plan freezes `3F SMG_L501_2` / `_3` / `_4`, with slaveIds `323`, `324`, `325`.
5. The operator accepts. Item `_3` loses its GCDR create response, and the tab is closed.
6. On **Retomar**, the wizard looks up `_3` by name + customer + marker, finds it **owned**, and continues. Names and
   pairs stay `_2` / `_3` / `_4` and `323` / `324` / `325`. There is no duplicate and no swap.

**Example 2 — new store `SMG_L501`.**

1. The customer's GCDR `metadata.namePrefix` is `SMG`. In "Novo asset" the operator types `L501`; the chip `SMG_L501`
   appears.
2. The dry run finds the central offline. The message is "Nada foi gravado. Rascunho salvo — tente de novo quando a
   central estiver online."
3. The next day the draft is resumed. The plan is regenerated and accepted, then the asset is created in TB → GCDR →
   Ingestion, then the device is created.

# Reference-level explanation
[reference-level-explanation]: #reference-level-explanation

## Rollout matrix

| Version | Domain | Column / widget | User | Click | Result |
|---|---|---|---|---|---|
| v-5.2.0 | energy | **Lojas** | MYIO (`SuperAdmin`) | plain | **Wizard (pilot)** |
| v-5.2.0 | energy | Lojas | MYIO | Shift+click | gateway Pre-Setup (`createPresetupGateway`), unchanged |
| v-5.2.0 | energy | Entrada, Área Comum, Transformadores, Cisternas, Caixa d'água | MYIO | plain | **legacy** RFC-0240 standard modal, with the legacy notice |
| v-5.2.0 | water | any normal column | MYIO | plain | legacy RFC-0240 standard modal, with the legacy notice |
| v-5.2.0 | energy / water | any normal column | non-MYIO | — | "+" hidden (`_applyPresetupVisibility`, unchanged) |
| v-5.2.0 | any | "…MANUAL" widget | any | plain | manual modal `kind:'manual'`, unchanged |
| v-5.2.0 | temperature | — | — | — | unchanged (out of scope) |
| v-5.2.0 with an old MAIN or old library | energy | Lojas | MYIO | plain | legacy standard modal + toast "Atualize o MAIN_VIEW/biblioteca para o novo cadastro" + legacy notice |
| v-5.4.0 | any | any | any | — | unchanged (RFC-0201) |

**Legacy notice.** The legacy flow **accepts an offline central**: it creates the device in GCDR, Ingestion and TB,
and leaves the central step pending (`MAIN:2477-2483`). Whenever the legacy standard modal opens from a normal widget,
it shows this hint (or a toast in the fallback):

> "Cadastro simples (fluxo anterior): se a central estiver inacessível, o dispositivo é criado no GCDR, Ingestion e
> ThingsBoard e a central fica pendente."

## Current state: what exists and what is reused

### "+" in TELEMETRY and the current modal

| Piece | Location | Today | In the wizard |
|---|---|---|---|
| Button `#btnPresetup` | `TELEMETRY/template.html:16-19`, bound at `TELEMETRY:4762` | `click → _openPresetupModal` | Kept. |
| `_openPresetupModal(ev)` | `TELEMETRY:4439` | manual → `kind:'manual'`; normal → `kind:'standard'`; Shift → gateway Pre-Setup | Energy Lojas without Shift → **wizard**; the rest follows the rollout matrix. |
| `_openManualDeviceModal(kind)` | `TELEMETRY:4373` | opens `openManualDeviceModal` via the bridge; requires `MyIOOrchestrator.manualDeviceProvisioner`; `onCreated: reload` | Unchanged for manual and legacy. A new `_openAddDeviceWizard()` sits next to it. |
| `_isManualWidget()` | `TELEMETRY:4349` | `mapLabelWidgetToStateGroup(labelWidget) === 'manual'` | Reused. |
| `mapLabelWidgetToStateGroup` | `TELEMETRY:1868` | `lojas`, `entrada`, `transformadores`, `cisternas`, `caixadagua`, `ocultos`, `manual`, else `areacomum` | Pilot gate: `=== 'lojas'` and `WIDGET_DOMAIN === 'energy'`. |
| `_defaultStandardProfile()` | `TELEMETRY:4357` | most common profile in the column | Not used in the pilot (type fixed). |
| `openManualDeviceModal` | `openManualDeviceModal.ts:384` (+ `openProvisionedModal` `:477`) | form → Revisar → Criar | **Reuse** `stepsHtml` / `progressHtml` (`:290`, `:332`) and `ManualProvisionStatus` (`:25`). |
| `createManualDevice` | `createManualDevice.ts:269` | POST device (`:307-325`) → owner (`:331-337`) → relation (`:339-344`) → SERVER_SCOPE (`:346-350`); the catch DELETEs the device and **swallows a DELETE failure** (`:351-354`); a duplicate fixed name is an error (`:318`) | **Reuse with new options** (see [ThingsBoard device window](#thingsboard-device-window)). |

### MAIN_VIEW provisioner (RFC-0240)

The block is `MAIN:2240-2850`, published as `MyIOOrchestrator.manualDeviceProvisioner = { options, plan, apply }`
(`MAIN:2850`, `:4208`, `:13036`). Reused:

| Function | Line | Use in the wizard |
|---|---|---|
| `_manualHttp`, `_manualGcdr`, `_manualIngestion`, `_manualCentral`, `_manualTb` | `MAIN:2271-2349` | per-system transport. `_manualHttp` is wrapped to tell a **rejected** response from a **lost** one ([classification](#resource-classification)). |
| `_manualIngestionToken` | `MAIN:2313` | Ingestion auth. It **POSTs** with a cold cache; this is allowed in the dry run (auth allowlist). |
| `_manualMqttEnabled` | `MAIN:2352` | MQTT status parsing |
| `_manualLoadTree()` | `MAIN:2359` | `GET /customers/:id/tree?deep=1`. Capped at 1000 assets and devices: **discovery only**. |
| `_manualCentralsOf(tree)` | `MAIN:2367` | Projects only id/name/count and **drops metadata**. The wizard uses its own projection that keeps `metadata.centralRole`, or extends this one in a backward-compatible way. |
| `_manualPlan` | `MAIN:2421` | **template** for `_wizardPlan` (blockers/warnings, slaveId = max+1, `/devices/lookup`) |
| `_manualEnsureSemAsset` | `MAIN:2608` | **template** for `_wizardEnsureAsset`, with the order fixed so `gcdrAssetId` is written last |
| `_manualApply` | `MAIN:2651` | **template** for `_wizardApply` (order, MQTT handling). Its `undo[]` rollback is **not** reused in the pilot. |
| `_manualModbusAddr` | `MAIN:2266` | **not** used: addresses are typed (Q-1 resolved) |

> The `MANUAL_PROV_*` constants (`MAIN:2246-2256`) are temporary admin credentials in the widget code (RFC-0240 §7).
> The wizard **inherits** that exposure (R-1).

### Settings fields and keys

| Field | Key | Rule | Source |
|---|---|---|---|
| Etiqueta | TB entity `label` | UPPERCASE (typing, pasting, saving), max 255 | `SettingsModalView.ts:936-947`, `:1247-1250` |
| Identificador / LUC / SUC | SERVER_SCOPE `identifier` | one field, `maxlength=20` | `SettingsModalView.ts:1257-1260` |
| ABL | `abl` | text, max 50 | `:1323-1324`, `COMMERCIAL_KEYS` (`commercialTwin.ts:21`) |
| Contrato | `contract` | text, max 100 | `:1327-1328` |
| Segmento → Atividade | `segment`, `activity` | cascading selects; `DEFAULT_STORE_SEGMENTS` or the host's `segmentCatalog` | `commercialCatalog.ts:24`, `loadStoreSegmentCatalog` `:174` |
| Commercial section visible | — | `3F_MEDIDOR` / `HIDROMETRO` only (`isCommercialProfile`, `commercialTwin.ts:32`) | |

There is no separate "SUC" field: SUC is one of the names of `identifier`.

### MYIO-user gate

- **Detection.** `detectSuperAdmin()` (`MAIN:3732-3778`):
  1. calls `GET /api/auth/user`;
  2. sets `MyIOUtils.SuperAdmin` to true when `email.endsWith('@myio.com.br')` and the e-mail is not `alarme@` /
     `alarmes@`;
  3. dispatches `myio:user-info-ready` (`MAIN:3844`).
- **Button visibility.** `_applyPresetupVisibility` (`TELEMETRY:7632-7662`) already hides `#btnPresetup` for
  non-SuperAdmin in normal widgets.
- **Wizard gate.** `_openAddDeviceWizard()` checks `MyIOUtils.SuperAdmin === true` again, and otherwise refuses with a
  toast.
- **Limits.** These are presentation controls. The pilot is approved only on internal dashboards with effectively
  restricted access. Server-side authorization is in Slice D (R-1).

## Wizard context

`context()` loads the data below. It is reloaded on every `plan`, `apply` and resume (see
[customer revalidation](#customer-revalidation)).

```ts
interface AddDeviceWizardContext {
  customerTB_ID: string; gcdrCustomerId: string; customerName: string;
  namePrefix: string | null;                // tree.customer.metadata.namePrefix (CustomerService.ts:414)
  centrals: Array<{ id: string; name: string; deviceCount: number;
                    role: 'entrada' | 'lojas' | null }>;   // metadata kept (not dropped as in _manualCentralsOf)
  assets: Array<{ tbId: string; name: string; gcdrId?: string;
                  identifierCandidates: Array<{ value: string;
                    origin: 'devices' | 'assetName' | 'luc'; count?: number }>;
                  deviceCount: number }>;
}
```

- The GCDR tree (`CustomerService.ts:414`) returns `tree.customer`, `tree.centrals`, `tree.assets`, `tree.devices`
  and children. Assets and devices are **capped at 1000 per customer**.
  - So the tree is used for **discovery**.
  - Any "free" verdict (asset name, device name) comes from **pagination or a specific lookup** (TB
    `GET /api/tenant/devices?deviceName=`, `GET /api/tenant/assets?assetName=`, a GCDR lookup by name within the
    customer; endpoint to confirm, Q-15).
- Slice A validates that the deployed GCDR version returns `tree.customer.metadata`.

## State machine and progress dots

The states are in the mermaid diagram above. The dots follow `NewTicketWizard` (`.ntw-step-dot` active/done,
`_goTo` `:489`, `_updateStepIndicator` `:506`, dots `:466-471`).

- There are **5 fixed dots**: **Modo · Central · Asset · Dados · Revisão**.
- In a batch, the header shows "Dispositivo **i** de **N**", and dots 2–4 repeat per item.
- A skipped central step is shown as `done`, with a tooltip.
- Dry run, definitive plan, apply and result are sub-states of Revisão.

**Mode.**

- **Único** / **Lote** (Quantidade 2–20).
- "Mesmo asset para todos" asks the asset once; each item stays editable while it is a draft.

## Central routing

Pure function `pickCentral({ group, centrals })` in the library. In the pilot, `group = 'lojas'`. **Precedence (fixed
in rev. 2):**

| # | Situation | Result |
|---|---|---|
| 1 | 0 centrals | **Blocker** "Nenhuma central do customer no GCDR." |
| 2 | exactly 1 central in the customer (any role, including none) | preselected, step **skipped** |
| 3 | ≥2 and **exactly one** with `role === 'lojas'` | that one, step **skipped** |
| 4 | ≥2, any other case: none with `lojas`, several with `lojas`, roles unknown, e.g. one `entrada` + one unknown | **explicit choice**. A central with an unknown role is **never** auto-selected by elimination. |

- The choice list shows name, short uuid, device count and a role chip ("sem papel" in amber).
- **Review always shows the central name**, also with a single destination.
- **Role source (Slice A):** GCDR `centrals.metadata.centralRole: 'entrada' | 'lojas'`.
  - `CentralDTO` accepts `metadata: z.record(...)` and `tags[]` (`gcdr.git src/dto/request/CentralDTO.ts:76-79`,
    `:113-116`). No schema change.
  - Not inferred from the central's name.
- The rule for other groups (Entrada, Área Comum) is in [Future possibilities](#future-possibilities) (Q-4).

## Asset rules

### 📂 Existing asset

- **Discovery.** TB `GET /api/customer/:id/assets?pageSize=1000` (pattern `fetchCustomerAssets`,
  `openUpsellModal.ts:6456`), cross-checked with the GCDR tree. Technical assets are excluded: `DevicesSemAsset*`,
  `*_DEVICES_MANUAIS`, gateway assets.
- **Identity.** Selecting an asset pins its **TB id + customer**. In GCDR and Ingestion the asset is matched by
  confirmed id (GCDR `metadata.tbId`, or the TB SERVER_SCOPE `gcdrAssetId` link). A name match is discovery only.
  - A **name match that belongs to another customer is never accepted**: it is shown as a conflict.
  - An asset present in only some systems is created where it is missing
    ([Step 0 — Assets](#step-0--assets)).
- **Identifier candidates** (`identifierCandidates`), each shown with its origin:
  1. `devices`: the `identifier` (SERVER_SCOPE) of the meters already in the asset, with a count (Outback: "L501 — 1
     medidor");
  2. `assetName`: the asset name without `<namePrefix>_` (e.g. `SMG_L501` → `L501`);
  3. `luc`: the asset's `luc` field, when GCDR has it.

  What the wizard does with them:

  | Candidates | Behaviour |
  |---|---|
  | **one** distinct value | locked |
  | **several** distinct values | the operator picks one; free text is not allowed |
  | **zero** (legacy asset with no meters, no prefix match, no `luc`) | the operator **types** it (origin `typed`), with the reconfirmation "Confirmo que o LUC desta loja é X". An unresolved identifier **blocks** apply. |
- **Shared LUC vs conflict.**
  - **Allowed:** several meters in the same asset with the same identifier (Outback).
  - **Conflicting creations:**
    - two items of the batch that would create the same **new** asset;
    - a new asset whose name already exists in another customer;
    - an existing asset whose chosen identifier is already the LUC of a **different** asset of the same customer
      (warning + reconfirmation).
- **Commercial data** are pre-filled from the twin/siblings (`findCommercialTwins` / `findSpaceSiblings`, RFC-0243
  O-11) and stay editable.

### ➕ New asset under the customer

- The operator types the identifier. The asset name is `<PREFIX>_<IDENTIFIER>` (e.g. `SMG_L501`), shown as a
  read-only chip next to "⚡ Medidor de energia".
- **No `namePrefix`:** the tab is disabled, with "Cliente sem prefixo cadastrado no GCDR (metadata.namePrefix) — peça
  a um admin".
- **`<PREFIX>_<IDENTIFIER>` already exists in this customer:** the wizard offers "Usar o asset existente SMG_L501".
- **It exists in another customer:** conflict; no creation.

## Naming

### Customer prefix

- **Source:** GCDR `customer.metadata.namePrefix`, read from `tree.customer.metadata.namePrefix`. It is the same key
  the Pre-Setup reads (`gcdr-tree-builder.ts:295-300`) and edits (`EditItemModal`).
  - Example: `{ "namePrefix": "SMG" }`.
  - No database change.
  - Not `customer.code`.
- **Validation:** `^[A-Z0-9]{2,10}$`, uppercase.
- **Slice A subtask:** register `namePrefix` for the pilot malls.
- **Missing prefix (rev. 4):** not a blocker. When the customer has no valid `namePrefix`, the wizard says so and
  asks the operator to type one (same validation). Whether the typed value is saved to GCDR is Q-17; until that is
  decided the wizard does not write it.
  - Written with `PUT /api/v1/customers/{id}` and body `{ "metadata": { "namePrefix": "…" } }`. Customers and
    centrals have **no `PATCH`**; `metadata` is shallow-merged, so other first-level keys are kept.
  - Done for 11 customers on 2026-12-10 and reported for 4 more on 2026-12-12; see
    [Slice A — status](#slice-a--status-rev-3).
  - The examples in this document use `SMG`; the real Mogi prefix is `HBSMG`.

### Device name

The name is built by the pure function `deviceNameFor()`. It is read-only, **preliminary** in Review and **frozen**
in the accepted plan.

- **Type prefix:** `typePrefixFor('3F_MEDIDOR') = "3F"` (`naming-rules.ts:286`).
- **Body**, in this order:
  1. the customer has `namePrefix` ⇒ `<namePrefix>_<IDENTIFIER>` (Pre-Setup Rule 2, `applyCustomerPrefix`,
     `naming-rules.ts:98`), e.g. `3F SMG_L501`;
  2. **no `namePrefix`** (existing asset only) ⇒ the asset's normalized name token: accents removed, spaces → `_`,
     uppercase. This is the `assetLocalToken` logic (`naming-rules.ts:133`) — e.g. asset "Loja 112 Outback" →
     `3F LOJA_112_OUTBACK`. Review shows the origin "nome do asset (cliente sem prefixo)".
- **`_n` suffix:**
  - Applied when the base exists in the **TB tenant** (names are unique per tenant) or was already reserved by an
    earlier item of the batch.
  - The result is `base_2`, `base_3`… The first device has no suffix (`utils.ts:441-452`).
  - "Exists" is decided by the specific TB lookup, **not** by the capped GCDR tree.
- **Frozen.**
  - After acceptance the name never changes: a retry never recomputes the suffix.
  - If, at apply time, the frozen name belongs to a foreign resource, the item is **conflicting**: there is no
    automatic rename.
- **Asset name:** `assetNameFor()` returns `<namePrefix>_<IDENTIFIER>`.

Rev. 1 noted that the request said "3F <identifier>", while the real Pre-Setup uses
`"<typePrefix> <hierarchyCode><identifier>"`. D-2 keeps Rule 2 (Q-3 open).

## Field rules (Data step)

```
[⚡ Medidor de energia] [🔒 3F_MEDIDOR] [🏬 SMG_L501]          ← chips, read-only
Etiqueta *                 [ LOJA OUTBACK ]   (uppercase)
Identificador / LUC / SUC *  [ L501 ]  (🔒 or candidate picker; typed only for new asset / no candidate)
Nome do dispositivo        3F SMG_L501_2   (preliminar)   ← read-only
▸ Dados de cadastro (opcional) — ABL · Contrato · Segmento → Atividade
```

- **Etiqueta:** required, uppercase while typing, max 255, trimmed.
- **Identifier:**
  - required for a new asset, or for an existing asset with no candidate;
  - `maxlength=20`, uppercase, `^[A-Z0-9][A-Z0-9._\-/]*$`;
  - two new items with the same identifier are the same asset, and the wizard asks "Usar o mesmo asset para os dois?".
- **Type:** fixed `3F_MEDIDOR`. Not asked, not suggested; shown locked.
- **Modbus address:** see the next section.
- **Commercial data** (optional): keys `abl`, `contract`, `segment`, `activity`, with the same catalog cascade as
  Settings (`loadStoreSegmentCatalog`). Written on the new device; no propagation to twins in the pilot (Q-7).

## Modbus address and slaveId

**Rev. 6: the address is always computed; the operator never types it** (Rodrigo, 2026-12-12). This replaces the
rev. 2–5 text, in which the operator typed `addr_low` and chose `addr_high`.

| Value | Source | Rule |
|---|---|---|
| `slaveId` | allocated by the plan: `max(slaveIds used in GCDR for the central, central row ids) + 1 … + N` | sequential, never resets |
| `addr_low` | computed | `((slaveId − 1) % 253) + 1` |
| `addr_high` | computed | `248 + floor((slaveId − 1) / 253)` — `248` for slaveId 1–253, `249` for 254–506 |
| pair `(addr_low, addr_high)` | — | **unique on the central**, checked against the central's real rows (`GET /api/state`) and the batch. On a collision the plan **skips to the next slaveId whose computed pair is free** and says so. |
| capacity | — | **slaveId ≤ 506** (2 × 253; owner's rule: `249` is the last `addr_high`). No free slaveId up to 506 ⇒ **capacity blocker** before any write. |

- Reference cases: 253 → 253/248; 254 → 1/249; 506 → 253/249. Implemented in one function,
  `modbusAddressFor(slaveId)` (`add-device-wizard/modbus.ts`), with the ceiling, the two `addr_high` values and the
  limit as named constants.
- The formula is the presetup's (`data-ingestion`, `packages/presetup-nextjs/src/lib/utils.ts`, reported by the
  Ingestion session). The presetup itself does not stop at 249; the 506 limit is the owner's rule. Whether a central
  accepts `addr_high` above 249 is not confirmed anywhere.
- Existing centrals hold rows that do **not** follow the formula (see [Rev. 6 update](#rev-6-update-2026-12-12)),
  which is why the collision check against the real rows is mandatory.
- **Reconfirmation.** The address is part of the plan that the installer relies on. If an address already shown in
  the definitive plan changes, the plan must be **accepted again**, with the changed addresses highlighted. This
  covers an operator edit, and a re-plan after a conflict that changes a slaveId of an item without effects.
- **Calibration (CT / multiplier) and scale.** Not wizard rules in the pilot. They are **field acceptance criteria**
  in the [pilot validation](#pilot-validation):
  - eligibility: meters with CT are recorded;
  - the first reading is checked for the correct unit and scale.

## Review, dry run and the definitive plan

### Review

- One row per item: number, label, identifier (with origin), name (**preliminar**), type, asset (chip
  novo/existente), **central name (always)**, address, slaveId (**preliminar**), commercial icon.
- ✏️ / 🗑️ exist only on draft items, i.e. items without external effects.
- Technical details are collapsed under "Ver mais detalhes".
- Buttons: **Salvar rascunho** · **Validar**.

### Dry run

**No business mutations.** The dry run may issue only the operations in this allowlist. Anything else is a test
failure (AC-21).

| Allowed | Why |
|---|---|
| any `GET` to TB, GCDR, Ingestion, central | reads |
| `POST` Ingestion auth (`_manualIngestionToken`, `MAIN:2313`) | auth with a cold cache |
| TB token refresh through `MyIOUtils.getFreshTbToken` | auth |
| `POST` Ingestion `/devices/lookup` | read-only lookup by pairs |

**Checks:**

| # | System | Check | On failure |
|---|---|---|---|
| 1 | Customer | [revalidation](#customer-revalidation) | infrastructure blocker |
| 2 | GCDR | tree readable; `gcdrCustomerId`; central belongs to the customer; `namePrefix` if a new asset is needed | infrastructure / fixable blocker |
| 3 | **Central (each one in the batch)** | `GET /api/state` answers, returns valid JSON with the expected shape (`slaves[]`); `GET /api/mqttSyncStatus` returns `enable` or `disable` | **any central unreachable, malformed, or with unknown MQTT status ⇒ blocker; nothing is written** → draft |
| 4 | Central | MQTT Sync already `disable` ⇒ **warning** that apply will refuse unless the operator confirms the override (Q-16) | — |
| 5 | Central + GCDR | slaveId allocation, computed address, address uniqueness (skip on collision), capacity ≤ 506 | fixable / capacity blocker |
| 6 | Ingestion | credential; customer `ingestionId`; gateway = central uuid; asset by confirmed id; `/devices/lookup` with the N pairs free | infrastructure blocker |
| 7 | TB | existing asset by id + customer; new asset name free (specific lookup); **device names free in the tenant** (specific lookup) | name taken ⇒ next `_n` in the **preliminary** name + warning |
| 8 | Batch | identifier conflicts, duplicate new assets, duplicate addresses | fixable blocker |

- A **fixable blocker** returns to Review, with the item marked.
- An **infrastructure blocker** saves a draft and shows "Nada foi gravado. Rascunho salvo — tente de novo quando a
  central estiver online."

### Definitive plan

When the dry run passes, the wizard shows the **definitive plan**: final names, slaveIds, addresses, central names,
the assets to create per system, and the MQTT status per central.

- **"Aceitar plano e cadastrar"** freezes it.
- **"Voltar"** discards it; nothing has been written.

## Frozen plan and markers

```ts
interface FrozenItemPlan {
  itemKey: string;                 // uuid, stable from the draft on
  batchId: string;                 // uuid of the operation
  name: string;                    // final, with _n
  label: string; identifier: string; identifierOrigin: 'devices' | 'assetName' | 'luc' | 'typed' | 'new';
  deviceProfile: '3F_MEDIDOR';
  asset: { mode: 'existing' | 'new'; name: string; tbId?: string; gcdrId?: string; ingestionId?: string };
  centralId: string; slaveId: number; addrLow: number; addrHigh: number;
  ingestionId: string;             // client-generated uuid
  commercial?: Partial<Record<'abl' | 'contract' | 'segment' | 'activity', string>>;
}
```

**Markers carried to each system.** The `itemKey` and `batchId` travel wherever the system accepts them:

| System | Where the marker goes |
|---|---|
| GCDR device | `metadata.provisioningBatchId`, `metadata.provisioningItemKey`, `metadata.source: 'tb-add-device-wizard'` (Q-15: confirm that the POST keeps free metadata) |
| GCDR asset (new) | `metadata.provisioningBatchId`, `metadata.tbId` |
| Ingestion device | the frozen `id = ingestionId` (the identity itself) |
| TB device | `additionalInfo.provisioningBatchId` / `provisioningItemKey` **in the creation POST** (atomic), and again as SERVER_SCOPE attributes |
| TB asset (new) | `additionalInfo.provisioningBatchId` in the creation POST |
| Central | no free field: the identity is `(slave_id, frozen name, frozen address)` |

**Persistence before the first mutation.** On "Aceitar plano e cadastrar":

1. Write the operation record (see [Drafts and operations](#drafts-and-operations)).
2. **Read it back and compare.**
3. If the write or the read-back fails: **abort with zero writes** and show "Não foi possível salvar o plano neste
   navegador — nada foi gravado." This reverses rev. 1 R-8.

**Replay.** Retry and resume always use the frozen plan. They **never** recompute names, slaveIds, addresses, pairs
or `ingestionId`.

- **Re-planning** is allowed only for items with **no external effect**: the operation's journal shows no resource in
  `created` / `owned` / `inconclusive`.
- A re-plan produces a new definitive plan that must be accepted again (AC-20).

## Drafts and operations

| | **Draft** | **Operation** |
|---|---|---|
| Created | on "Salvar rascunho", on an infrastructure blocker, when closing with unsent input | on "Aceitar plano e cadastrar", **before** the first mutation |
| Content | inputs (`AddDeviceItemInput[]` with `itemKey`) + last dry-run reasons | frozen plan + journal + MQTT state per central + attempts + announced items |
| Editable | yes (edit, remove, discard) | **no.** Rows with effects are resume-only. Rows without effects can be re-planned (re-acceptance required). |
| Cap / expiry | 10 per user, 30 days | **never** evicted, expired or auto-discarded |
| Removed when | discarded, or turned into an operation | every item is `done` or `resolved-manually`, and every MQTT obligation is fulfilled. Then "Arquivar" is offered. |

**Storage layout.** Each record has **its own key**, so two drafts never rewrite the same list:

- drafts: `myio:add-device:v2:<tbUserId>:draft:<itemsetId>`;
- operations: `myio:add-device:v2:<tbUserId>:op:<batchId>`.

The panel enumerates the keys by prefix. Drafts of other customers stay stored and appear on their own dashboard.
Neither kind of record ever holds a token, a credential or a raw API response.

**Operation record:**

```ts
interface OperationRecord {
  version: 2; batchId: string; customerTB_ID: string; gcdrCustomerId: string;
  acceptedAt: string; attempts: number;
  plan: FrozenItemPlan[];
  assets: Record<string /* asset name */, AssetJournal>;
  items: Record<string /* itemKey */, ItemJournal>;
  centrals: Record<string /* centralId */, {
    mqtt: { initial: 'enable' | 'disable' | 'unknown'; pausedByUs: boolean;
            restoreRequired: boolean; restoredAt?: string; overrideConfirmedBy?: string };
    provision: { attempts: number; state: ResourceState };
  }>;
  announced: string[];             // itemKeys already announced in myio:devices-provisioned
}
interface ItemJournal {
  gcdr: SystemJournal; ingestion: SystemJournal; tb: SystemJournal & { completion?: 'owner'|'relation'|'attrs'|'done' };
  central: SystemJournal;
  status: 'planned' | 'in-progress' | 'done' | 'conflict' | 'pending-reconciliation' | 'resolved-manually';
}
interface SystemJournal {
  state: ResourceState; id?: string; attempt?: number; lastError?: string;
  compensation?: { attempted: boolean; ok: boolean; error?: string };
}
type ResourceState = 'absent' | 'created' | 'owned' | 'conflicting' | 'inconclusive';
```

**Writing the journal.**

- The journal is written **before** each mutation (intent) and **after** it (outcome).
- **A storage failure during apply** (for example `setItem` throws on quota):
  - stop **before the next mutation**;
  - keep the in-memory journal;
  - still run the MQTT restore for every central with `restoreRequired`;
  - show a blocking screen "Armazenamento do navegador indisponível — exporte o registro" with **Copiar JSON** /
    **Baixar**. The export holds the frozen plan and the journal, with no secrets.

**Lock.**

- Key: `…:lock:<batchId>`.
- It carries the tab id and a heartbeat every 30 s; TTL 2 min.
- A stale lock (heartbeat older than the TTL) can be taken over after the confirmation "Outra aba parou de responder
  — assumir esta operação?".
- A live lock ⇒ "Esta operação está sendo processada em outra aba".

## Write orchestration

### Customer revalidation

On `plan`, on `apply` start and on every resume:

- `operation.customerTB_ID` (or the draft's) must equal `MyIOUtils.customerTB_ID`, and `gcdrCustomerId` must match.
- Every central id and every asset id in the plan must still belong to that customer (TB customer id / GCDR
  `customerId`).
- A mismatch blocks with "Este cadastro pertence a outro shopping (<nome>) — abra o dashboard correto". This also
  covers a shopping switched while the modal is open.

### Order

```
Pre-flight (per central): revalidate customer → re-read /api/state + mqttSyncStatus + /devices/lookup
                          → frozen slaveIds/addresses still free? else CONFLICT (no write)
                          → MQTT guard: 'enable' → persist intent → DISABLE → persist pausedByUs
                                        'disable' and not pausedByUs → refuse (CONFLICT), unless override (Q-16)
Step 0 — Assets (per NEW or partially-missing asset, dedup in the batch)
Steps 1–3 — per item, sequential: GCDR → Ingestion → TB (fail-fast, below)
Step 4 — Central (per central, one POST /api/provision with the items whose 1–3 are created|owned)
Finally — per central with restoreRequired: ENABLE → persist restoredAt
```

The central goes **last** (D-3), for four reasons:

1. GCDR is the source of truth for `(central, slaveId)`, and Run All aborts if GCDR fails (`run-all-sync.ts:398-405`).
2. A slave publishes immediately, and with no device downstream the data goes nowhere.
3. A central removal is the riskiest operation to undo.
4. The dry run already proved the central is online.

### Step 0 — Assets

Each asset is handled in this order. Each operation is journaled.

1. **Discovery by confirmed identity:**
   - TB: by id (existing) or a specific name lookup **within this customer** (new);
   - GCDR: by `metadata.tbId` or by the TB `gcdrAssetId` link;
   - Ingestion: by id/label within the Ingestion customer.

   A name match in another customer is **conflicting**: stop that asset's items.
2. **Create what is missing**, in order:
   - TB asset (`POST /api/asset`, `customerId`, `additionalInfo` marker);
   - **GCDR asset** (`POST /assets`, `customerId`, `parentAssetId: null`, `metadata: { tbId, provisioningBatchId }`,
     type per Q-11);
   - Ingestion asset (`POST /assets`).

   An asset that already exists in one or two systems is created only in the others.
3. **Relations:** TB `CUSTOMER → ASSET` `Contains` (if missing).
4. **Link last:** TB asset SERVER_SCOPE `gcdrAssetId` + `gcdrCustomerId`. This runs **only after** the GCDR id is
   confirmed, which fixes the rev. 1 order.
   - If this write fails, the asset is `link-pending`.
   - Devices may still proceed, because they use the confirmed GCDR id.
   - The link is retried on resume and shown in the result.

Created assets are never removed by the pilot.

### Steps 1–3 — devices

| Step | Call | Notes |
|---|---|---|
| 1 GCDR | `POST /devices { assetId, name, type:'METER', deviceType/deviceProfile, label, displayName, identifier, slaveId, centralId, metadata:{ myioType, channels:[], addr_low, addr_high, provisioningBatchId, provisioningItemKey, source } }` | — |
| 2 Ingestion | `POST /devices { id: ingestionId, name, deviceType:'energy', customerId, assetId, gatewayId, slaveId, multipliers:{} }` | — |
| 3 TB | `createManualDevice({ name, label, identifier, deviceProfile, asset, additionalInfo: marker, compensateOnError: false, onDeviceCreated, extraAttributes:{ centralId, slaveId, addrLow, addrHigh, ingestionId, gcdrDeviceId, provisioningBatchId, provisioningItemKey, ...commercial } })` | see [ThingsBoard device window](#thingsboard-device-window) |

**Fail-fast (D-4).** A **confirmed** failure, a **conflicting** result or an **inconclusive** result on item i stops
steps 1–3 for items > i. Those items stay `planned` (no effects, re-plannable). Items < i that are complete in 1–3
still go to step 4, so no device is left without a central.

### Step 4 — Central

- One `POST /api/provision` per central:

  ```
  { devices:[{ name, type:'three_phase_sensor', addr_low, addr_high,
               hierarchyPath:[customerName, assetName], slave_id, channels:[] }],
    remove:[], rename:[] }
  ```

  The ambient is the asset name, so an existing asset shares the ambient of its siblings.
- **Outcome.** It is always verified with `GET /api/state` after the POST, per slave:
  - slave id + frozen name + frozen address present ⇒ `created` (or `owned` on a retry);
  - id present with a different name/address ⇒ `conflicting`;
  - absent after a confirmed success ⇒ `inconclusive`.
- **Retries.** Two retries with backoff (5 s, 15 s) are allowed only for slaves that are **absent**. Never re-send a
  slave that is present.

### Resource classification

Every POST outcome is first classified at the transport level:

| Outcome | Rule |
|---|---|
| **confirmed success** | 2xx with a parseable body (or the expected empty body) |
| **confirmed failure (rejected)** | 4xx with a response body, except 409 and 408. The request was refused before commit. |
| **lost response** | network error, timeout, abort, 408, 502/503/504, or any 5xx without a parseable body. The request **may** have committed. |
| **409 conflict** | treated as "may exist" ⇒ lookup |

Then each resource of each item is set to one `ResourceState`:

| State | Meaning | Set when |
|---|---|---|
| `created` | created by this item in this attempt | confirmed success |
| `owned` | found and owned by this item | lookup finds it with this item's marker / frozen id **and** matching customer and asset (and, for the central, frozen name + address) |
| `absent` | not there | confirmed failure, or a lookup that reliably finds nothing ⇒ the same frozen request may be re-sent |
| `conflicting` | the identity exists but belongs to something else | lookup finds the frozen name/pair/id with a different marker, customer or asset |
| `inconclusive` | cannot tell | lost response and the lookup itself fails or is ambiguous |

Lookups per system:

- **GCDR:** specific lookup by name within the customer, then compare `metadata.provisioningItemKey`.
- **Ingestion:** `GET /devices/:ingestionId`, then compare customer / asset / gateway / slave.
- **TB:** `GET /api/tenant/devices?deviceName=<frozen name>`, then compare `customerId` and
  `additionalInfo.provisioningItemKey`.
- **Central:** `GET /api/state`.

**Before reusing any id**, the wizard checks its customer and asset. An `inconclusive` resource sets the item to
**`pending-reconciliation`**. There is no automatic rename, recreate or delete.

### ThingsBoard device window

`createManualDevice` (`createManualDevice.ts:269`) runs these steps:

1. POST the device (`:307-325`);
2. fix the owner (`:331-337`);
3. create the relation (`:339-344`);
4. write the SERVER_SCOPE attributes (`:346-350`).

Its catch DELETEs the device but swallows a DELETE failure (`:351-354`). A crash between step 1 and step 4 leaves a
taken name without attributes. The library changes for the wizard are:

- **Marker in the creation POST:** a new option `additionalInfo` goes into the `POST /api/device` body. The marker
  exists atomically with the device.
- **`onDeviceCreated(deviceId)`:** a callback fired right after the POST returns, so the wizard journals the id
  before steps 2–4.
- **`compensateOnError: false`:** the wizard disables the internal DELETE. Compensation is an explicit,
  journaled decision. In the pilot that means **no automatic delete**: the item goes to recovery.
- **`completeManualDevice({ deviceId, customerId, asset, attributes })`:** a new idempotent helper that finishes
  owner, relation and attributes on an existing device, for resume.
- **`compensation` in the result.** When `compensateOnError: true` (the legacy callers keep that default), the result
  reports `{ attempted, ok, error }` instead of swallowing it.

**Recovery of the TB id:**

1. Use the journaled id if there is one.
2. Otherwise, look up by **frozen name + customer**, and check the `additionalInfo` marker.
3. Match ⇒ `owned`; run `completeManualDevice` from the journaled `completion` step.
4. Found without the marker, or in another customer ⇒ `conflicting`.
5. Lookup failed ⇒ `inconclusive`.

### Partial failure and recovery

| Failure | Policy |
|---|---|
| Assets (step 0) | stop that asset's items before any device write. Created assets stay. `link-pending` is retried on resume. |
| Step 1–3 **confirmed failure** | item `in-progress` with the resources already created (`created` / `owned`) recorded; stop the batch (fail-fast). **No automatic rollback in the pilot.** "Tentar de novo" resumes the item from where the journal stands, with the same frozen values. |
| Step 1–3 **lost response** | lookup ⇒ `owned` (continue), `absent` (re-send the same frozen request), `conflicting` (item `conflict`), `inconclusive` (item `pending-reconciliation`) |
| Central (step 4) | slaves verified per item; absent slaves retried twice; still failing ⇒ "Parcial — central pendente" with "Tentar de novo (só central)", which replays the same frozen slaves |
| MQTT restore fails | highlighted "MQTT Sync NÃO foi retomado — reativar na central" (pattern `MAIN:2810-2818`); `restoreRequired` stays true and is reconciled on the next resume |
| Storage failure mid-apply | stop before the next mutation, restore MQTT, show the journal export |

**Guided manual recovery (pilot).** For each item in `conflict` or `pending-reconciliation`, the screen shows:

- the frozen values (name, slaveId, address, `ingestionId`, central, asset);
- per system, the known id and its `ResourceState`, with a direct link (TB device page) or the id to search in the
  GCDR / Ingestion consoles and in the central state;
- **"Verificar de novo"**: re-runs the lookups;
- **"Marcar como resolvido manualmente"**: the operator must type the device name to confirm. It is recorded as
  `resolved-manually`, with the operator's e-mail and time.

There is no delete button.

**Why undo is not in the pilot (moved to Slice D).** A safe "Desfazer lote" needs two things:

- **(a) per-resource ownership.** Only `created` / `owned` resources may be removed, never `conflicting` or
  `inconclusive` ones, and a slave re-assigned in the meantime must not be touched.
- **(b) central-first, verified removal.** Remove the slave on the central and confirm it with `/api/state` **before**
  deleting TB / Ingestion / GCDR. Otherwise the equipment keeps publishing with no destination. The central can also
  apply part of a POST before losing the response, and the Pre-Setup represents removals by `slave_id`.

The pilot does not have that verification, so recovery is manual and by id.

### Concurrency (pilot restriction)

- **There is no distributed coordination in the pilot.** Operational restriction, stated in the UI and in the
  runbook:
  - **one batch per central at a time**;
  - **no Pre-Setup run (Run All / central diffs) on that central in parallel**.
- **Guard: the MQTT Sync pause as a semaphore.**
  - At apply start, `mqttSyncStatus = 'disable'` while this operation did not pause it means someone else is writing.
    **Refuse to start** with the recoverable state **Conflito — central em uso** and the message "MQTT Sync desta
    central já está pausado por outro processo. Aguarde e tente de novo." Nothing has been written; the operation stays
    with every item `planned`.
  - **Override (Q-16):** a central whose MQTT Sync is normally off can proceed only after the explicit confirmation
    "Confirmo que nenhum outro cadastro ou Pre-Setup está rodando nesta central". This is recorded as
    `overrideConfirmedBy`; there is no pause and no restore.
- **A frozen slaveId or address taken at the pre-flight re-read:**
  - items with **effects** go to `conflict`;
  - items **without effects** can be re-planned (new definitive plan + reconfirmation, AC-20).
- **Residual race.** A small window remains between the pre-flight read and the POSTs (TOCTOU). Which system enforces
  `(gateway, slaveId)` uniqueness at write time, and which response tells a conflict from the item's own repeat, is
  Q-13. Full coordination is deferred to Slice D (backend).

### Events and result

**Step event.** It replaces the uncorrelated `ManualProvisionStep` callback:

```ts
interface WizardStepEvent {
  batchId: string; attempt: number; itemKey?: string; centralId?: string;
  system: 'preflight' | 'asset' | 'gcdr' | 'ingestion' | 'tb' | 'central' | 'mqtt';
  status: 'running' | 'ok' | 'error' | 'skipped' | 'conflict' | 'pending-reconciliation';
  resourceState?: ResourceState; id?: string;
  compensation?: { attempted: boolean; ok: boolean; error?: string };
  mqtt?: { initial: string; pausedByUs: boolean; restored?: boolean };
  message?: string;
}
```

**Item completion.**

- An item is **done** when:
  - GCDR, Ingestion and TB are `created` / `owned`;
  - the TB completion is `done`;
  - the central slave is `created` / `owned`.
- **Partial completion** of the batch: at least one item is done and at least one is not.

**`myio:devices-provisioned`:**

```
{ customerTB_ID, batchId, attempt, partial,
  devices: [{ itemKey, centralId, tbId, name, label, identifier, deviceProfile, gcdrDeviceId, ingestionId }],
  pending: [{ itemKey, status, reason }] }
```

- It is dispatched after each attempt.
- `devices` holds **only** items that became done **in this attempt**. They are added to `announced`, so a retry
  never re-announces them.

**Result screen.**

- Two lists: **Concluídos** (✅ per system) and **Precisam de ação** (state + recovery link).
- Buttons: **Recarregar dashboard** and **Fechar**. The reload is kept because the TB alias sees new devices only after
  a reload (`TELEMETRY:4394-4395`).

## Code placement and reused functions

| Piece | Location | Notes |
|---|---|---|
| Wizard view + reducer | **new** `src/components/premium-modals/add-device-wizard/` (`AddDeviceWizard.ts`, `wizardState.ts`, `types.ts`) | the reducer is pure |
| Pure rules | same folder: `centralRouting.ts` (`pickCentral`), `naming.ts` (`deviceNameFor`, `assetNameFor`, `nextNameSuffix`), `modbus.ts` (ranges, uniqueness, capacity), `storage.ts` (draft/operation records, read-back verify, lock heartbeat), `classify.ts` (transport outcome → `ResourceState`) | Vitest |
| Shareable naming | `src/utils/naming/deviceNaming.ts` (`typePrefixFor`, `applyCustomerPrefix`, suffix rule, asset token) | ported from the Pre-Setup; later imported by it |
| TB helper changes | `manual-device/createManualDevice.ts`: options `additionalInfo`, `onDeviceCreated`, `compensateOnError`; new `completeManualDevice`; `compensation` in the result | legacy defaults unchanged |
| Export | `src/index.ts`: `openAddDeviceWizard`, `AddDeviceProvisioner*` types | — |
| Bridge | `MAIN_VIEW` `LIB_SYMBOLS` (`MAIN:207`): `'openAddDeviceWizard'` | — |
| Provisioner | `MAIN_VIEW`: `_wizardContext`, `_wizardPlan`, `_wizardEnsureAsset`, `_wizardApply`, `_wizardLookup*`, published as `MyIOOrchestrator.addDeviceProvisioner` | reuses the `_manual*` transport; the library only renders |
| Opening | `TELEMETRY`: `_openAddDeviceWizard()`; `_openPresetupModal` routes by the rollout matrix | — |
| Showcase | `showcase/add-device-wizard/` | **simulated provisioner** with failure injection (Slice B) |

```ts
interface AddDeviceProvisioner {
  context(): Promise<AddDeviceWizardContext>;
  plan(items: AddDeviceItemInput[], draftId: string): Promise<AddDeviceBatchPlan>; // dry run; preliminary → definitive
  apply(op: OperationRecord, onEvent: (e: WizardStepEvent) => void,
        persist: (op: OperationRecord) => void /* throws on storage failure */): Promise<AddDeviceBatchResult>;
  lookup(op: OperationRecord, itemKey: string): Promise<ItemJournal>;                // "Verificar de novo"
}
```

**Degradation:** an old MAIN without `addDeviceProvisioner`, or an old library without `openAddDeviceWizard`, falls
back to the legacy standard modal, with the toast and the legacy notice.

**Reused functions, by origin:**

- **This repository:**
  - `MAIN_VIEW`: `_manualHttp` / `_manualGcdr` / `_manualIngestion` / `_manualCentral` / `_manualTb` (2271–2349),
    `_manualIngestionToken` (2313), `_manualMqttEnabled` (2352), `_manualLoadTree` (2359), `_manualCentralsOf` (2367),
    `_manualPlan` (2421), `_manualEnsureSemAsset` (2608), `_manualApply` (2651);
  - `createManualDevice.ts:269`;
  - `openManualDeviceModal.ts:290/332/384`;
  - `NewTicketWizard.ts:466-516`;
  - `commercialTwin.ts:21/32`, `commercialCatalog.ts:24/174`, `SettingsModalView.ts:936-947/1247-1260/1323-1338`.
- **`openUpsellModal.ts`:** `fetchCustomerAssets` :6456, `createRelation` :6382, `handleBatchForceRelation` :6566.
- **`Pre-Setup-Constructor/v.2.0.0/controller.js`:** `createAssetWithRelation` :1104,
  `createDeviceWithCustomerAndAsset` :1149, `createAssetWithParentAsset` :1234, `createAssetInIngestion` :4728.
- **Pre-Setup 2.0 Next.js:** `generateDeviceNameWithPrefix` (`lib/utils.ts:385`), `typePrefixFor`
  (`lib/naming-rules.ts:286`), `applyCustomerPrefix` (`:98`), `assetLocalToken` (`:133`), `runAllSync`
  (`services/sync/run-all-sync.ts:263`), `enrichPlanWithCentralDiff` (`services/sync/central-sync-planner.ts:1089`),
  `fetchCentralState` / `fetchMqttSyncStatus` / `setMqttSyncStatus` (`services/sync/central-state.ts:109/175/212`),
  `recent-imports.ts`.
- **GCDR:** `CustomerService.ts:414` (tree), `CentralDTO.ts:76-79` / `:113-116` (metadata, tags).

## Acceptance criteria

The column "rev. 1" gives traceability. Rev. 1 AC-30 (other groups) moved to
[Future possibilities](#future-possibilities).

| AC | rev. 1 | Slice | Criterion |
|---|---|---|---|
| AC-1 | AC-1 | B | In v-5.2.0 **energy Lojas**, a MYIO user's plain click opens the wizard. Shift+click opens the gateway Pre-Setup. The other normal columns and water open the legacy standard modal with the legacy notice. The manual widget opens `kind:'manual'`. (Rollout matrix.) |
| AC-2 | AC-2 | B | A non-MYIO user (including `alarme@` / `alarmes@myio.com.br`) does not see "+" in normal widgets. Forcing `_openAddDeviceWizard()` shows a toast and does not open. |
| AC-3 | AC-3 | B | 5 dots (Modo, Central, Asset, Dados, Revisão) with active/done states; "Dispositivo i de N" in a batch. |
| AC-4 | AC-4 | B | A batch accepts N from 2 to 20. "Mesmo asset para todos" asks the asset once. |
| AC-5 | AC-5 | A+B | A customer with exactly 1 central (any role): the step is skipped, the dot is `done` with the name in the tooltip, and **Review shows the central name**. |
| AC-6 | AC-6 | A+B | ≥2 centrals and exactly one with role `lojas`: the Lojas "+" uses it without asking; Review shows its name. |
| AC-7 | AC-7 | A+B | ≥2 centrals in any other case (including one `entrada` + one with **no role**): an explicit choice is required; an unknown-role central is never auto-selected. 0 centrals ⇒ blocker. |
| AC-8 | AC-8 | B | Existing asset: flat list without technical assets; selection pins TB id + customer; identifier candidates are shown with their origin. One candidate ⇒ locked; several ⇒ pick one, no free text. |
| AC-9 | AC-9 | B | Outback: an asset with `3F SMG_L501` + 3 new meters ⇒ the definitive plan freezes `3F SMG_L501_2`, `_3`, `_4`, all with `identifier = L501`. |
| AC-10 | AC-10 | B | New asset `L501` with `namePrefix = SMG` ⇒ read-only chip `SMG_L501` next to "Medidor de energia"; preliminary name `3F SMG_L501`. |
| AC-11 | AC-11 | B | Without `namePrefix` (rev. 4): the wizard states that the customer has no prefix and asks the operator to type one (`^[A-Z0-9]{2,10}$`); with a valid typed prefix "Novo asset" works as usual and Review shows the prefix origin as "digitado". Until a prefix is typed "Novo asset" stays disabled with the reason; an existing asset still works, and its name uses the asset token (e.g. `3F LOJA_112_OUTBACK`), with the origin shown. |
| AC-12 | AC-12 | B | `SMG_L501` existing in this customer ⇒ "Usar o asset existente". A name match in **another customer** ⇒ conflict, never accepted, never created. |
| AC-13 | AC-13 | B | The type is not asked; `3F_MEDIDOR` is shown locked. |
| AC-14 | AC-14 | B | The label is required and uppercase. The identifier is required for a new asset or when there is no candidate; max 20, uppercase. Errors are inline. |
| AC-15 | AC-15 | B | Commercial fields are optional, use the Settings catalog, and are written as `abl` / `contract` / `segment` / `activity`. |
| AC-16 | AC-16 | B | Review labels name and slaveId "preliminar". Edit/remove exist only on items without external effects. |
| AC-17 | new | B | A legacy existing asset with no candidate requires a typed identifier with reconfirmation. An unresolved identifier blocks apply. Choosing an identifier that is already the LUC of another asset of the customer asks for reconfirmation. |
| AC-18 | new, rewritten rev. 6 | B+C | The Modbus address is **computed** per item from the slaveId (`modbusAddressFor`) and never typed. A computed pair already used on the central (`/api/state`) or in the batch makes the plan skip to the next free slaveId and say so. |
| AC-19 | new, rewritten rev. 6 | B+C | Capacity: if no slaveId up to **506** is free for an item, the dry run blocks, naming the first item that does not fit; zero writes. Tested with the last item of the batch exceeding. |
| AC-20 | new | B | Changing an address already shown in the definitive plan, or a re-plan that changes a slaveId, requires accepting the plan again, with the changes highlighted. |
| AC-21 | AC-17 | C | Dry run: **no business mutations**. With a simulated transport, every non-GET request is in the allowlist (Ingestion auth, TB token refresh, Ingestion `/devices/lookup`). |
| AC-22 | AC-18 | C | Any central of the batch unreachable, with a malformed `/api/state`, or with unknown MQTT status ⇒ zero writes; a draft with the reason; "Nada foi gravado". |
| AC-23 | new | B+C | "Aceitar plano e cadastrar" persists the operation and verifies it by read-back **before** the first mutation. A simulated storage failure here ⇒ zero requests beyond the allowlist and the message "nada foi gravado". |
| AC-24 | new | C | Name and asset "free" verdicts use pagination or a specific lookup. With a fixture of > 1000 assets/devices where the colliding name sits past the tree cap, the collision is still detected. |
| AC-25 | AC-19 | B | Reopening "+" shows **Operações em andamento** (resume only) and **Rascunhos** (Retomar / Descartar / Novo cadastro). Resuming a draft restores the same inputs and `itemKey`s. |
| AC-26 | AC-20 | B | Drafts are per user, at most 10, expire after 30 days and hold no secrets. **Operations** are never evicted by the cap, never expire and are never discarded automatically. Each record has its own key: two drafts saved in sequence do not overwrite each other. |
| AC-27 | new | B | In an operation, rows with external effects cannot be edited or deleted; only "Retomar" is offered. |
| AC-28 | AC-21 | B | "L0": typing or pasting `L01` into any text field keeps focus and stores all 3 characters. |
| AC-29 | new | B+C | Storage failure during apply (quota) ⇒ no further mutation; MQTT is restored for centrals with `restoreRequired`; the journal export (Copiar JSON / Baixar) is offered, without secrets. |
| AC-30 | AC-22 | C | Success: each device exists in GCDR, Ingestion, TB and the central with the same frozen name, `(central, slaveId)` and address. Markers: GCDR `metadata.provisioningItemKey` / `BatchId`, TB `additionalInfo` + SERVER_SCOPE, Ingestion `id = ingestionId`. TB has the `ASSET(LUC) → DEVICE` relation and the SERVER_SCOPE keys `centralId`, `slaveId`, `addrLow`, `addrHigh`, `ingestionId`, `gcdrDeviceId`, `identifier`, `deviceProfile`, plus the commercial keys. |
| AC-31 | AC-23 | C | A new asset is created once per batch in TB → GCDR → Ingestion. The relation is created, then `gcdrAssetId` is written only after the GCDR id is confirmed. An asset present in only one system is completed in the others. A link failure ⇒ `link-pending`, retried on resume. |
| AC-32 | AC-24 | C | A confirmed TB failure on item 3 of 5: items 1–2 are done (the central receives both); item 3 is `in-progress` with its GCDR/Ingestion resources recorded; items 4–5 are `planned`; the operation is kept; nothing is deleted automatically. |
| AC-33 | AC-25 | C | Central failure after 2 retries ⇒ "Parcial — central pendente". "Tentar de novo (só central)" re-sends only the absent frozen slaves and recreates nothing in GCDR, Ingestion or TB. |
| AC-34 | AC-26 | C | **Lost response after commit**, for each of GCDR, Ingestion, TB and the central: the lookup classifies the resource as `owned` and the flow continues without duplication. Lost response + failed lookup ⇒ `pending-reconciliation`, with no rename, recreate or delete. |
| AC-35 | new | B+C | **Three siblings with the same LUC**, lost create response on `_3`, tab closed, resume ⇒ names `_2` / `_3` / `_4` and slaveIds/addresses stay exactly as frozen; no duplicate; no swap between siblings. |
| AC-36 | new | C | TB window: interrupted after the device POST and before the attributes ⇒ resume finds the device by frozen name + customer + `additionalInfo` marker and completes owner/relation/attributes. A refused DELETE (legacy path) is reported in `compensation`, not swallowed. |
| AC-37 | AC-27 | B+C | MQTT: the initial state, the intent, `pausedByUs` and `restoreRequired` are persisted per central. Tab closed right after the pause ⇒ the next resume restores MQTT **even if all devices already exist**. A restore failure is highlighted. |
| AC-38 | AC-28 | C | MQTT already `disable` and not paused by this operation ⇒ apply refuses to start (state "Conflito — central em uso"), zero writes, and stays resumable. A frozen slaveId/address taken at the pre-flight re-read ⇒ `conflict` for items with effects; a re-plan + reconfirmation only for items without effects. |
| AC-39 | new | C | Inconclusive ⇒ `pending-reconciliation`. "Recuperação guiada" shows the frozen values and the ids per system. "Verificar de novo" re-runs the lookups. "Marcar como resolvido manualmente" requires typing the name and records the operator. There is no delete action. |
| AC-40 | AC-29 | C | Every step event carries `batchId`, `attempt`, `itemKey`, `centralId`, `resourceState`. `myio:devices-provisioned` lists only items newly done in that attempt (no re-announce on retry), plus `pending`. The result screen separates "Concluídos" and "Precisam de ação". "Recarregar dashboard" reloads, and the cards appear in Lojas. |
| AC-41 | new | C | `plan`, `apply` and resume revalidate the active customer and the ownership of every central and asset. Resuming an operation from another shopping, or switching shopping with the modal open, blocks with a message. |
| AC-42 | new | B | The legacy fallback (other columns, old MAIN/library) shows the notice that an offline central is accepted and left pending. |

## Delivery slices

**Status on 2026-12-12 (rev. 6):** A — partly done (15 `namePrefix` written and confirmed; no `centralRole`); B —
**merged** (PR #195); C — **merged** (PR #196), never run against a real system; D — not started. No Jira tickets
were created. The "+" for the v-5.4.0 dashboard is being developed and is not merged.

| Slice | Content | ACs |
|---|---|---|
| **A — GCDR `namePrefix` and `centralRole`** | register `customer.metadata.namePrefix` for the pilot malls; `centrals.metadata.centralRole` where a customer has 2+ centrals; check that the deployed GCDR returns `tree.customer.metadata` and central metadata; confirm the specific lookups (Q-15); close Q-11 and Q-14 | 5–7 (data), 10–11 (data) |
| **B — wizard UI, drafts, Review with the frozen plan, simulated provisioner** | `add-device-wizard/` (view, reducer, routing, naming, Modbus validation, storage, classification); the `createManualDevice` options + `completeManualDevice`; export + `LIB_SYMBOLS`; rollout routing + legacy notice; drafts/operations panel; a **simulated provisioner with failure injection**; showcase. **Required failure-injection tests:** lost response after commit; tab closed after the MQTT pause; storage full (at acceptance and mid-apply); three siblings with the same LUC resumed after a lost create response. | 1–20, 23, 25–29, 35, 37, 42 (simulated) |
| **C — real write, pilot** | `_wizardContext`, `_wizardPlan`, `_wizardEnsureAsset`, `_wizardApply`, `_wizardLookup*` in MAIN; transport classification; the MQTT guard; customer revalidation; events; guided recovery. Run on the pilot mall (Moxuara, rev. 5) with the [pilot validation](#pilot-validation). | 19, 21–24, 29–41 |
| **D — undo, operator coordination, client release** | "Desfazer lote" with per-resource ownership and central-first verified removal; coordination per central between writers (backend); credentials and authorization moved to a backend endpoint (RFC-0240 §7); release to client users | — |

### Slice A — status (rev. 3)
[slice-a-status]: #slice-a--status-rev-3

Checked against production GCDR on 2026-12-10 (GCDR session, read-only) and written by Rodrigo's session where noted.

**Contract (confirmed).**

- `GET /api/v1/customers/{id}/tree?deep=1` returns `tree.customer` with its full `metadata`, and `tree.centrals[]`
  with each central's `metadata`. Both keys are readable as soon as they are written.
- Neither key existed before: 0 of 49 active customers had `namePrefix`; 0 of 380 centrals had `centralRole`, and no
  equivalent key exists in `centrals.metadata`. The GCDR backend does not reference either key (free metadata).
- Write path: `PUT /customers/{id}` and `PUT /centrals/{id}` with only `metadata`. Shallow merge; a nested object
  (e.g. customer `metadata.integrations`) is replaced whole; a key cannot be removed this way. `version` is not
  required in the body (the repository increments it).
- `devices.meter_role` is almost never filled (4 devices), so it is not a source for the central role.

**`namePrefix` — written (2026-12-10).** Derived from the dominant prefix of the current device names and approved by
Rodrigo. Each `PUT` returned 200, `version` + 1, and the name and the other `metadata` keys were compared equal
before and after.

| Customer | `namePrefix` |
|---|---|
| Mestre Álvaro | `SCMAL` |
| Shopping da Ilha | `SCSDI` |
| Rio Poty | `SCRP` |
| Metrópole Ananindeua | `SCMP` |
| Moxuara | `SCMOXUARA` |
| Shopping Capim Dourado | `SMCD` |
| Campinas Shopping | `SCP` |
| West Plaza | `SMWP` |
| Shopping Contagem | `SCO` |
| Montserrat | `SCMS` |
| Goiabeiras Shopping | `GSC` |

**`namePrefix` — pending Rodrigo's decision.**

| Customer | Proposed | Why it is pending |
|---|---|---|
| Shopping Taboão | `STB` | 30 devices named `3F RESERVA-nn` have no prefix |
| Mogi Shopping | `HBSMG` | confirm `HBSMG`, not `SMG` (names are `3F HBSMG_0003 …`) |
| Shopping Plaza Macaé | `SPM` | general meters, cisterns and water meters use `SMMACAE` |
| Praia da Costa | `SPC` | weak: 18 of 303 devices; most names are free text |

Not inferable (no devices or free names): Ilha Plaza, Park Lagos, Obramax Aricanduva, and the non-mall customers.

**`centralRole` — proposed, nothing written.** Only customers with 2+ centrals need it (routing rows 3–4).

| Customer | Central | Devices | Proposed role |
|---|---|---|---|
| Mestre Álvaro | Central Mestre Alvaro Entrada (`e6e9484d`) | 2 | `entrada` |
| Mestre Álvaro | Central Mestre Álvaro L1 (`45250d44`) | 133 | `lojas` |
| Mestre Álvaro | Central Mestre Álvaro L2 (`d3202744`) | 185 | **to decide** — stores plus common area (motors, escalators, repeaters) |
| Mestre Álvaro | Central Mestre Álvaro L3-L4 (`fcb3ccd1`) | 109 | `lojas` |
| Shopping da Ilha | Central Shopping da Ilha (`cb318f02`) | 419 | `lojas` |
| Shopping da Ilha | Central Shopping da Ilha - ENTRADA (`e89e15f2`) | 2 | `entrada` |
| Metrópole Ananindeua | Central Metrópole Ananindeua (`7ac0ac44`) | 352 | `lojas` |
| Metrópole Ananindeua | Central Ananindeua Entrada de Energia (`6df15587`) | 0 | `entrada` |
| Moxuara | Central Shopping Moxuara (`e982edf9`) | 342 | `lojas` |
| Moxuara | Central Moxuara 2.0 - ENTRADA - TRAFO (`6d7cd66a`) | 2 | `entrada` |
| Praia da Costa | Central Praia da Costa L1 (`ab589fee`) | 99 | **to decide** — stores plus substation and tower |
| Praia da Costa | Central Praia da Costa L2-L3 (`f476d770`) | 196 | `lojas` |

- Mestre Álvaro and (if L1 is `lojas`) Praia da Costa have **several** `lojas` centrals, so routing row 4 applies and
  the operator always chooses the central there. That is the intended behaviour, not a gap.
- Ilha Plaza (3 centrals) and Park Lagos (2) have no devices yet; no role proposed.

**Pilot candidate.** "Citta Laboratório Homolog" (1 central online, 79 devices, names `3F CITTA_LAB_SALA_nn`) is the
best internal candidate found in GCDR. **Not verified:** that it has a Shopping v-5.2.0 dashboard with an energy
Lojas column, and its Ingestion / ThingsBoard pair. The QA customers have their central offline.

**Related, not part of this RFC.** A `gcdr-frontend` worktree (`feat/customer-name-prefix`) has an uncommitted
`namePrefix` field in the customer form and detail; no PR.

**Still open in Slice A (rev. 3):** the 4 pending prefixes, the `centralRole` writes, the pilot mall, Q-11 and Q-14.
Superseded in part by the rev. 4 update below.

### Rev. 4 update (2026-12-12)
[rev-4-update]: #rev-4-update-2026-12-12

Decisions and reports from Rodrigo on 2026-12-12. Nothing in this block was re-checked against GCDR when it was
written.

- **`namePrefix` — 15 customers.** The four prefixes that were pending are reported as written in production GCDR:
  Shopping Taboão `STB`, Mogi Shopping `HBSMG`, Shopping Plaza Macaé `SPM`, Praia da Costa `SPC`. The first 11 were
  compared before and after the write; these four were confirmed **by read only**.
- **Missing prefix is not a blocker.** The wizard falls back to a prefix typed by the operator (see
  [Customer prefix](#customer-prefix), AC-11, R-10). Open point: Q-17.
- **Pilot mall: Campinas Shopping** (`namePrefix` `SCP`). It replaces "Citta Laboratório Homolog" as the candidate.
  - **Not verified:** how many centrals Campinas has in GCDR today. It is not in the `centralRole` table above
    (customers with 2+ centrals as of 2026-12-10), but a Subestação Principal central was documented for it on
    2026-12-07. With 2+ centrals, Campinas' `centralRole` is the first write Slice A needs.
  - **Not verified:** the Shopping v-5.2.0 dashboard with an energy Lojas column and the Ingestion / ThingsBoard pair.
  - Campinas is a client mall, not an internal one: see Q-18.
- **`centralRole` — still nothing written.** It only saves the operator a choice: with exactly one `lojas` central the
  step is skipped; otherwise the operator picks the central. Suggested for the two mixed centrals (Mestre Álvaro L2,
  Praia da Costa L1): `lojas`, awaiting Rodrigo's confirmation.

**Still open in Slice A (rev. 4):** the `centralRole` writes (Campinas first, if it has 2+ centrals), the two
checks on the Campinas dashboard, Q-11, Q-14, Q-17 and Q-18.

### Rev. 5 update (2026-12-12)
[rev-5-update]: #rev-5-update-2026-12-12

Rodrigo's decisions after rev. 4, plus a read of production GCDR by the GCDR session on 2026-12-12 (read-only SQL;
nothing written).

- **Slice B merged** (PR #195): the wizard, drafts/operations, the simulated provisioner and the showcase. Nothing in
  it writes to production.
- **`namePrefix` — 15 customers, confirmed by read**, exactly the expected set: Campinas Shopping `SCP`, Goiabeiras
  Shopping `GSC`, Mestre Álvaro `SCMAL`, Metrópole Ananindeua `SCMP`, Mogi Shopping `HBSMG`, Montserrat `SCMS`,
  Moxuara `SCMOXUARA`, Praia da Costa `SPC`, Rio Poty `SCRP`, Shopping Capim Dourado `SMCD`, Shopping Contagem `SCO`,
  Shopping da Ilha `SCSDI`, Shopping Plaza Macaé `SPM`, Shopping Taboão `STB`, West Plaza `SMWP`.
- **Q-17 closed:** a typed prefix is used for that batch only and is never saved to GCDR. This is what Slice B
  implements.
- **Pilot mall: Moxuara** (`SCMOXUARA`), replacing Campinas. Campinas has a single central today (Subestação
  Principal), as does Montserrat; single-central customers need no `centralRole`.
  - Moxuara centrals in GCDR (both `GATEWAY`, both with empty `metadata`):
    `6d7cd66a-…` "Central Moxuara 2.0 - ENTRADA - TRAFO - 2026-07-13" (2 devices) and `e982edf9-…` "Central Shopping
    Moxuara" (339 devices).
  - **Not reconciled:** an earlier note of this project (2026-07-13) has `e982edf9` as the old, inactivated central
    and a second 2.0 central `6e88d9be` as the main one; GCDR shows `e982edf9` active with 339 devices and no
    `6e88d9be`. To be settled before the `centralRole` write.
  - **Not verified:** the Moxuara dashboard in use is v-5.4.0, which has no "+" button; the wizard entry point exists
    only in v-5.2.0 `TELEMETRY`. Either the pilot runs on a v-5.2.0 Moxuara dashboard or the "+" is ported.
- **`centralRole` semantics (Rodrigo):** a central is either the entrada central or the one holding everything that
  is not entrada. The two values stay `entrada` | `lojas`; `lojas` now reads "everything but entrada". Still **0 of
  380** centrals carry the key.
  - Customers with 2+ centrals (GCDR, 2026-12-12): Mestre Álvaro (1 entrada + L1, L2, L3-L4), Metrópole Ananindeua
    (entrada + main), Moxuara (entrada + main), Shopping da Ilha (main + entrada), Praia da Costa (L1, L2-L3, no
    entrada), plus non-mall customers (Supervia Eng. de Dentro, Tecon Imbituba, Park Lagos, Ilha Plaza).
  - **Limit of the binary role:** where a customer has 2+ non-entrada centrals (Mestre Álvaro, Praia da Costa) the
    role does not pick one; the operator chooses (routing rows 3–4 already cover this).
- **Read contract:** `GET /api/v1/customers/:id/tree?deep=1` returns `tree.customer` and each `tree.centrals[]` item
  with `metadata` — confirmed **by reading the deployed code** (API at `b7c87f7`), not by an HTTP call. MAIN_VIEW
  v-5.2.0 already calls it with `deep=1`.
- **Q-11, GCDR half:** all 237 Moxuara assets are `type = OTHER`; no `STORE`. Other malls and the ThingsBoard asset
  type were not checked.

**Still open in Slice A (rev. 5):** the `centralRole` writes for Moxuara (after the central ids are reconciled), the
ThingsBoard half of Q-11, Q-14, Q-18, and the dashboard version for the pilot.

### Rev. 6 update (2026-12-12)
[rev-6-update]: #rev-6-update-2026-12-12

- **Slice C merged** (PR #196): the real provisioner published as `MyIOOrchestrator.addDeviceProvisioner` from
  v-5.2.0 `MAIN_VIEW`. Tested only against in-memory fake systems. After the widgets are published, the energy/Lojas
  "+" writes to production for SuperAdmin users.
- **Address always computed** — see [Modbus address and slaveId](#modbus-address-and-slaveid). AC-18 and AC-20 are
  superseded accordingly (no typed address; a planned address changes only on re-validation). **Q-14 closed.**
- **Q-11 closed:** GCDR asset type `OTHER` (what Moxuara's 237 assets use); ThingsBoard asset type `default` — the
  field is not used for anything today (Rodrigo).
- **Moxuara main central, read on 2026-12-12** (read-only SQL on central `201:bc00:…`, the 2.0 central
  `6e88d9be-…`): 350 slaves, ids 1–353 (247, 306 and 328 unused), 350 distinct address pairs.
  - ids 1–253: `addr_low = id`, `addr_high = 248` (252 rows).
  - ids 254–307: follow the formula (1/249 … 54/249), except id 269 (90/249).
  - ids 308–353: `addr_high = 249` with an `addr_low` that does **not** follow the formula (45 rows in total,
    counting 269), scattered between 55 and 252.
  - Consequence: the next slaveId is 354 → 101/249, which is free; some later ones collide with the scattered rows
    (e.g. 356 → 103/249 is taken) and are skipped by the plan. Roughly 120 of the 153 remaining slaveIds are usable
    under the skip rule.
- **GCDR is stale for Moxuara:** its 339 devices point to central `e982edf9-…`, which the centrals manual records as
  inactivated on 2026-07-13 and replaced by `6e88d9be-…`; that central does not exist in GCDR. The wizard routes by
  the GCDR central, so this must be fixed in GCDR before the pilot.
- **Outside this repo (Ingestion session, 2026-12-12):** the Ingestion dashboard's "Verificar na Central" only
  recognises a slave at `(slaveId, 248)`, so slaves on `addr_high` 249 show as "ausente" there (diagnostic only; 769
  active devices with slaveId > 253 across 11 centrals).

- **Fleet check, 2026-12-12** (read-only SQL on 11 centrals; cadastro dumps committed in `desenv` at `b06e8dae`,
  under `src/NODE-RED/`). Slaves with id > 253, and how many follow the formula:

  | Central | Slaves | id > 253 | Formula | Other |
  |---|---|---|---|---|
  | Moxuara 2.0 | 350 | 98 | 53 | 45 |
  | Shopping da Ilha | 429 | 176 | 0 | 176 (shifted by one: 254/248, then 255 → 1/249 …) |
  | Rio Poty | 406 | 153 | 89 | 64 |
  | Ananindeua | 361 | 118 | 98 | 20 |
  | Taboão | 340 | 88 | 88 | 0 |
  | Contagem | 274 | 77 | 0 | 77 |
  | Campinas Subestação Principal | 239 | 25 | 25 | 0 |
  | Praia da Costa L3 | 223 | 21 | 0 | 21 |
  | Praia da Costa L1 | 122 | 0 | — | — |
  | West Plaza (new) | 244 | 16 | 0 | 16 |
  | Capim Dourado 2.0 | 249 | 7 | 0 | 7 |

  - The formula does not describe the fleet: only Taboão and Campinas follow it fully above 253. `addr_high` 249
    holds real devices on every central read, also for ids ≤ 253 (Contagem, Praia da Costa).
  - Real duplicated pairs on a central: Praia da Costa L1 `116/249` (slaves 24 and 71); West Plaza `229/248`
    (slaves 1 and 229).
  - Dimension was not read (SSH timeout).
  - For the wizard this changes nothing in the code: it computes by the formula and checks against the central's
    real rows; on a central with scattered addresses it skips more slaveIds.

**Still open (rev. 6):** the GCDR central fix for Moxuara, then its `centralRole` writes; Q-18 (where the pilot
runs); the "+" on the v-5.4.0 dashboard (in development, not merged); the real format of the central's MQTT sync
status (the code accepts only `enable` / `disable`); the first real batch (pilot validation). Known gaps in the
merged code: the preliminary slaveId/address in Review ignores the skip on collision (the definitive plan is
authoritative); the simulated and the real provisioner duplicate logic.

### Rev. 7 update (2026-12-12)
[rev-7-update]: #rev-7-update-2026-12-12

**Two ids of a central.** The GCDR central entity has `hardwareId` (nullable). The physical central answers at
`https://<hardwareId || id>.y.myio.com.br`; every **reference** keeps the entity `id` (GCDR `centralId`, the frozen
plan, the operation record, the ThingsBoard `centralId` attribute and the Ingestion `gatewayId`, which is
`gateways.id` = the central entity `id`, confirmed by the Ingestion team). Code: `centralIdentity.ts`
(`centralHostIdOf`, `ingestionGatewayIdOf`) and, for the RFC-0240 flow in MAIN_VIEW, `_manualCentralHostId` /
`_manualIngestionGatewayId`. The operation records the hardware seen at acceptance; if it changes in GCDR later,
apply and undo stop. An Ingestion gateway with `isRegistered === false` blocks the plan (a stray gateway can exist
under the hardware uuid); an empty gateway name is a warning.

**Undo ("Desfazer lote") — library side.** One orchestration (`undo.ts`) behind ports implemented by the real
provisioner (injected transports) and the simulated one. Rules:

- **Dry run first.** `planUndo(op)` only reads and says, per resource, what would be removed, what is already gone
  and what will not be touched. Nothing is removed before the operator accepts that plan by typing `DESFAZER`.
- **Per-resource ownership.** A resource is removable only if the journal says the batch created it
  (`created` / `owned`) **and** a fresh read **by id** still shows the batch markers (`provisioningBatchId`,
  `provisioningItemKey`, GCDR `source`) and the frozen identity (name, customer, central / slave; for Ingestion the
  frozen uuid and the `(gatewayId, slaveId)` pair). Never by name.
- **Refusal.** Marker mismatch, a ThingsBoard device that already has telemetry keys, a slave whose name or address
  changed, an item marked resolved manually, a journal state `conflicting` / `inconclusive`: the **whole item** is
  left as it is and reported. A read that fails, or an answer in an unexpected shape, never counts as "not there".
- **Central first, verified.** The slave is removed with `POST /api/provision` (`remove: [{ slave_id }]`) under the
  same MQTT Sync guard as apply, and its absence is confirmed in `/api/state` **before** any delete in ThingsBoard,
  Ingestion or GCDR (in that order).
- **Resumable and idempotent.** The intent is journaled before each removal (`op.undo`); a resource already gone
  counts as done; a lost response is settled by a re-read; a resume never widens what was accepted. Once an undo is
  accepted, apply is blocked for that operation.
- **Assets.** An asset created by the batch is removed (GCDR, then ThingsBoard) only when every batch item in it was
  undone, it still carries the batch marker and it is empty. The Ingestion asset is never removed.

**Known limits.** The delete and read-by-id endpoints were taken from the local source of GCDR, Ingestion and the
central provisioning SQL, never called. Ingestion deletes are **soft**: after an undo the `(gateway, slaveId)` pair
stays reserved there, so a later batch that gets the same slaveId is rejected by Ingestion. A central whose
provisioning ignores `remove` leaves the item pending (nothing else is deleted). Telemetry is checked only in
ThingsBoard. **Still Slice D, backend:** credentials held by a backend, server-side authorization, and per-central
coordination between writers.

## Test plan

- **Vitest, pure rules:**
  - `pickCentral` (the precedence table, including `entrada` + unknown);
  - `deviceNameFor` / `nextNameSuffix` (tenant collision, in-batch collision, Outback, no-prefix asset token);
  - Modbus address computation (formula, wrap at 253, skip on collision, capacity 506 with the last item exceeding);
  - storage (per-record keys, read-back verify, cap/expiry for drafts only, lock heartbeat/takeover, quota failure);
  - transport classification (2xx / 4xx / 409 / 408 / 5xx / network → outcome);
  - `ResourceState` decisions.
- **Vitest, view (jsdom):**
  - dots;
  - focus kept (AC-28);
  - locked chips and candidates;
  - "preliminar" labels;
  - resume-only rows.
- **Simulated provisioner (Slice B), failure injection.** The transport keeps per-system in-memory stores and can
  inject either:
  - **failure before commit**; or
  - **lost response after commit**,

  at any call. Assertions check **state**, not request counts:
  - exact device count per system;
  - links, ids and markers;
  - per-central slave table and MQTT state.

  Required scenarios:
  1. lost response after commit, in each system (AC-34);
  2. tab closed (process restarted with the persisted storage) right after the MQTT pause (AC-37);
  3. storage full at acceptance (AC-23) and mid-apply (AC-29);
  4. three siblings with the same LUC resumed after a lost create response (AC-35);
  5. TB interrupted between the POST and the attributes (AC-36);
  6. a central accepting a subset of the POST and returning an error (AC-33);
  7. MQTT already paused by others (AC-38).
- **MAIN provisioner (Vitest):** `readFileSync` + `new Function` (as
  `tests/components/goals-tariffs-hub/v520MoneyMode.test.ts`), reusing the same injection transport.

### Pilot validation
[pilot-validation]: #pilot-validation

These are the four steps from review v1, plus the field criteria:

1. **Contract and UI.**
   - Run energy Lojas through the real button and through every fallback path in the rollout matrix.
   - Reopen a draft in the same shopping and in another one (blocked by revalidation).
   - Exercise edit, remove, paste with focus kept, and three meters on the same asset.
   - Check that the preview, the definitive plan and the written names agree.
2. **Failures between operations.**
   - In the simulated transport, separate failure before commit from lost response after commit.
   - Restart with the persisted storage:
     - between the TB POST and the attributes;
     - after the first item is accepted by the central;
     - before MQTT is restored.
   - Check the exact number of devices, their links, ids and the state of each central. A test that only counts
     requests does not catch the wrong item taking ownership.
3. **Concurrency and isolation (within the pilot restriction).**
   - Start a second batch on the same central while the first one is running: it must be **refused** by the MQTT
     guard.
   - Run one batch over two centrals.
   - Provoke name and slave contention at the pre-flight re-read, and a partial central response.
   - Expected evidence: no duplication, no overwrite, no removal of a foreign resource, and an explicit recovery
     state for every pending item.
4. **Acceptance on the pilot mall (Moxuara)**, per item:
   - check customer, asset, ingestion UUID, TB relation, name, gateway/slave pair and the **address actually installed
     on the meter**;
   - after the reload, check the column and the **first reading**;
   - **field criteria:** for meters with CT/multiplier, record the eligibility and confirm that the first reading has
     the right **unit and scale** (otherwise note the device for calibration);
   - re-import the current GCDR tree into the Pre-Setup and compare its dry run. Keep evidence of any difference in
     name, path, channels or calibration.

# Drawbacks
[drawbacks]: #drawbacks

| # | Risk / drawback | Mitigation |
|---|---|---|
| R-1 | **Hardcoded admin credentials in the widget code**, inherited from RFC-0240 §7 (`MANUAL_PROV_*`, `MAIN:2246-2256`). Any dashboard user can read them; the SuperAdmin gate is presentation only. | Pilot only on internal dashboards with effectively restricted access. Customer and asset revalidation in `plan` / `apply`. Backend credentials and server-side authorization in Slice D. |
| R-2 | Central offline | Blocker in the dry run (AC-22). If it drops after acceptance ⇒ "central pendente" with frozen-plan replay (AC-33). |
| R-3 | Partial failure leaves the systems out of step | Journal + `ResourceState` + fail-fast + guided manual recovery. **No automatic undo in the pilot** (R-11). |
| R-4 | Duplicate name | Prefix in the body (D-2), specific tenant lookup (AC-24), frozen name, `conflicting` instead of renaming. |
| R-5 | The operator types a wrong Modbus address | Ranges and uniqueness validation (AC-18), reconfirmation on change (AC-20), the first-reading field check in pilot validation. |
| R-6 | A Pre-Setup Run All from an old JSON deletes devices not in its tree (RFC-0240 §8 Q-4) | Devices are born in GCDR. Runbook: re-import from GCDR before any Run All, and do not run the Pre-Setup on a central during a batch. |
| R-7 | Concurrency: **no distributed coordination** in the pilot; a residual race between the pre-flight read and the POSTs | Operational restriction (one batch per central, no parallel Pre-Setup) + MQTT-pause semaphore guard (AC-38) + post-write verification on the central. Full coordination in Slice D; Q-13. |
| R-8 | **Storage is now required** (reverses rev. 1): a browser without usable `localStorage` cannot write | That is the intended trade-off: zero writes without a persisted plan (AC-23). A failure mid-apply stops safely, with an export (AC-29). |
| R-9 | Wrong or stale central role | Unknown role never auto-selected (AC-7); central name always in Review (AC-5/6). |
| R-10 | `namePrefix` missing on a customer | Not a blocker (rev. 4): the operator types the prefix (AC-11). Existing assets use the asset-token fallback. Operators typing different prefixes for the same customer is the residual risk (Q-17). |
| R-11 | **No undo in the pilot.** Recovery of conflicts/inconclusive items is manual, by id, and costs operator time. | Guided recovery screen (AC-39). Safe undo in Slice D. |
| R-12 | Changes to `createManualDevice` touch a helper used by the manual/legacy flows | New options default to the legacy behaviour; `compensation` is reported, not swallowed (AC-36); tests for both paths. |
| R-13 | Centrals whose MQTT Sync is normally off are blocked by the guard | Explicit override with confirmation, recorded (Q-16). |

MAIN_VIEW (~13k lines) also grows by the `_wizard*` functions. This is mitigated by reusing the `_manual*` transport
and keeping the pure rules in the library.

# Rationale and alternatives
[rationale-and-alternatives]: #rationale-and-alternatives

| # | Decision | Alternatives considered | Why |
|---|---|---|---|
| D-1 | Prefix in `customer.metadata.namePrefix` | a new key `metadata.prefix` (original request) | One meaning, one key. The Pre-Setup already reads and edits `namePrefix`. |
| D-2 | Device name = `<typePrefix> <namePrefix>_<IDENTIFIER>[_n]`; without a prefix, the asset token | `<typePrefix> <IDENTIFIER>[_n]` (original request, collides in the tenant); the Pre-Setup hierarchy code (no hierarchy path on the dashboard) | Unique across malls; matches the LUC asset name. |
| D-3 | Order GCDR → Ingestion → TB → Central, with the central in one batch | central first | Source of truth first; no orphan telemetry; the riskiest undo goes last; the dry run already proved the central online. |
| D-4 | Fail-fast in steps 1–3 | continue the other items and accumulate errors | Simpler journal and recovery; later items stay effect-free and re-plannable. |
| D-5 (**changed in rev. 2**) | **No undo in the pilot**: guided manual recovery by id; undo in Slice D | rev. 1 "Desfazer lote" (TB → Ingestion → GCDR, then the central); automatic per-item rollback | Undo needs per-resource ownership and a central-first verified removal. Without them a late compensation can delete a foreign or re-assigned resource, or leave a meter publishing with no destination. |
| D-6 | `centralRole` in `centrals.metadata`; an unknown role is never auto-selected | tag `role:<x>`; inferring from the name; elimination ("not entrada") | Explicit and schema-free. Elimination picked unknown centrals silently (review). |
| D-7 (new) | **Frozen per-item plan**, persisted before the first mutation; replay never recomputes | recomputing names/pairs on retry (rev. 1); a journal of remote ids only | Recomputing can attach a resource to the wrong sibling and fail on the item's own pair (review blocker 1). |
| D-8 (new) | **Draft vs operation** records, one key per record, storage required | a single draft list with a cap/expiry (rev. 1); writing without storage | The only record of a partial write must not be evicted or expire (review blocker 5). |
| D-9 (new) | **Modbus address typed from the installed meter** | derived from the slaveId (RFC-0240); configuring the meter after assignment | The installer already configured the meter. A derived address that changes on a conflict would invalidate field work (review blocker 4). |
| D-10 (new) | **Pilot concurrency = operational restriction + MQTT-pause semaphore** | distributed lock / per-central coordination (review ask); no guard at all | A real lock needs a server; the MQTT pause is already a shared signal on the central. Full coordination is deferred with the backend (Slice D). |
| D-11 (new) | **Resource classification** (`created` / `owned` / `absent` / `conflicting` / `inconclusive`) + `pending-reconciliation` | "exists ⇒ reuse" (rev. 1) | Reusing by name alone can adopt a foreign resource. An inconclusive result must not trigger a rename, recreate or delete. |

Other alternatives considered:

- **Keep the RFC-0240 one-screen form with a batch count.** Rejected: no LUC asset, no drafts, no durable identity.
- **Accept an offline central (RFC-0240).** Rejected for the wizard; kept only in the legacy fallback, with a notice.
- **Re-render the whole modal on input (`openUpsellModal`).** Rejected: the "L0" bug (AC-28).

# Prior art
[prior-art]: #prior-art

**Pre-Setup 2.0 (Next.js)** — `data-ingestion-prod.git/packages/presetup-nextjs/src/`

> The path given in the original request, `src/thingsboard/Pre-Setup-Constructor/v.2.0.0/controller.js`, is the
> **old TB widget** of the Pre-Setup.
>
> - It only has low-level TB helpers:
>   - `createAssetWithRelation` (`:1104`);
>   - `createDeviceWithCustomerAndAsset` (`:1149`);
>   - `createAssetWithParentAsset` (`:1234`);
>   - `createAssetInIngestion` (`:4728`);
>   - `maybePersistAttributes(..., { dryRun })` (`:2453`).
> - It does **not** have:
>   - "Forçar relação → asset existente / novo asset abaixo do customer / carregar assets";
>   - "últimos clientes importados";
>   - the central-online dry run;
>   - the `_2` suffix.
>
> Those live in the Next.js Pre-Setup (below) and in `openUpsellModal.ts`.

| Function | File:line | What it does | Reuse |
|---|---|---|---|
| `generateDeviceNameWithPrefix` | `lib/utils.ts:385` | `"<type prefix> <identifier>"`; `_2` / `_3`… only on collision (`:441-452`); keeps a non-placeholder name (`:395-399`) | suffix rule |
| `generateDeviceIdentifier` / `generateHierarchyCode` | `lib/utils.ts:343` / `:294` | hierarchy code prefix | not used (Q-3) |
| `TYPE_PREFIX_MAP` / `typePrefixFor` | `lib/naming-rules.ts:256` / `:286` | `3F_MEDIDOR → "3F"`… default `"DEV."` | name prefix |
| `applyCustomerPrefix` | `lib/naming-rules.ts:98` | Rule 2 `<namePrefix>_<token>` | asset name and device body |
| `assetLocalToken` | `lib/naming-rules.ts:133` | removes accents, spaces → `_` | name body without a prefix |
| reading `customer.metadata.namePrefix` | `services/gcdr-tree-builder.ts:295-300` | the prefix already exists in GCDR | prefix source |
| `services/recent-imports.ts` | whole file | `localStorage['presetup:recent-imports']`, max 10, dedupe | draft model (operations deliberately differ: no cap) |
| `ImportCustomerModal` "recent" section | `components/modals/ImportCustomerModal.tsx:51-58`, `:242`, `:260-300` | one-click list, remove, clear | panel model |
| `runAllSync({ dryRun })` | `services/sync/run-all-sync.ts:263` | GCDR → Ingestion → TB → Central; abort on GCDR failure (`:398-405`); MQTT pause only on a real run (`:337-356`), resumed in `finally` only if it paused (`:636-648`) | order, MQTT rule |
| `enrichPlanWithCentralDiff` | `services/sync/central-sync-planner.ts:1089` | `GET /api/state` + MQTT status; `stateLookup.ok=false` ⇒ unreachable (`:1130`) | central-online check |
| `fetchCentralState` / `fetchMqttSyncStatus` / `setMqttSyncStatus` | `services/sync/central-state.ts:109` / `:175` / `:212` | central state, MQTT semaphore | already ported to MAIN |
| `AddItemModal` asset tabs, filterable combobox | `components/modals/AddItemModal.tsx:1222-1344` | asset step UX (focus kept) | interaction model |

The Pre-Setup already consumes the library (`@/lib/myio-naming`). The pure naming functions are therefore ported
**into** the library (`src/utils/naming/deviceNaming.ts`) and later imported by the Pre-Setup. Until then the copy is
marked "keep in sync", as the Pre-Setup's own `TYPE_PREFIX_MAP` already is (`naming-rules.ts:250-255`).

**`openUpsellModal.ts`** (library) — "🔗 Forçar Relação em Lote":

| Function / block | Line | What it does | Reuse |
|---|---|---|---|
| Target UI: Customer · Asset existente ("Carregar Assets") · Novo asset abaixo do customer | `:1776-1862` | 3 radios | asset step model |
| `fetchCustomerAssets` | `:6456` | `GET /api/customer/:id/assets?pageSize=1000` | discovery |
| `createRelation` | `:6382` | checks the origin exists, then creates `Contains` | relation pattern |
| `handleBatchForceRelation` | `:6566` | the `ASSET_NEW` branch creates `POST /api/asset` with `customerId` (`:6594-6611`) | new-asset pattern |
| input handlers | `:5552-5556`, `:5601-5605`, **`:5627-5631`** | full `renderModal()` + `setupEventListeners()` on every key | **do not replicate** |

**The "L0" bug.**

- **Cause:** a full re-render on every keystroke recreates the `<input>`, so focus is lost after the first character.
- **Wizard rule:** input handlers update the state and the derived nodes only; the focused field is never
  re-rendered (AC-28).

**RFC-0240 manual devices.** The `{ options, plan, apply }` provisioner (`MAIN:2240-2850`). It is the template for
plan → apply, per-system steps (✅/❌/↩️/⏭️) and MQTT handling. Its `undo[]` rollback is **not** carried into the
pilot (D-5).

**`NewTicketWizard` (RFC-0198).** Progress dots: `.ntw-step-dot`, `_goTo` (`:489`), `_updateStepIndicator` (`:506`),
dots `:466-471`.

**RFC-0243.**

- Field keys and the uppercase-label rule;
- `findCommercialTwins` / `findSpaceSiblings` (O-11) for pre-filling;
- `previewDeviceProfileDestination` (Slice C), for the future groups.

# Unresolved questions
[unresolved-questions]: #unresolved-questions

| # | Question | Status / notes |
|---|---|---|
| ~~Q-1~~ | Modbus address of the physical meter | **Resolved (rev. 2):** typed from the installed meter, never auto-assigned; validated before writes (D-9). |
| ~~Q-2~~ | Confirm the central **last** (D-3), not first as in the original list. | **Resolved (2026-12-04, Rodrigo):** central written **last**, but the central's online/health check runs **before the first write step** (before GCDR); offline ⇒ zero writes, batch saved as draft. |
| ~~Q-3~~ | Device name: Rule 2 with the prefix (`3F SMG_L501`) or the identifier only (`3F L501`)? A re-import into the Pre-Setup keeps the name (`utils.ts:395-399`). | **Resolved (2026-12-04, Rodrigo):** **always with the prefix** (`3F SMG_L501[_n]`). A customer without `metadata.namePrefix` blocks the wizard (no fallback to the bare identifier). |
| **Q-4** | Área Comum / Entrada / other groups with 2 centrals: which central? | Deferred with the other groups ([Future possibilities](#future-possibilities)). |
| ~~Q-5~~ | Does the tree return customer/central metadata? | **Resolved (rev. 2):** `CustomerService.ts:414` returns `tree.customer` + `tree.centrals`; capped at 1000 ⇒ lookups. Check the deployed version in Slice A. |
| **Q-6** | Legacy assets: should a **typed** identifier (origin `typed`) also be written back to the asset (GCDR `luc` / TB attribute) so the next item finds it as a candidate? | Open (narrowed: candidates and origin are now specified). |
| **Q-7** | Should the new device's commercial data propagate to the twin/siblings (RFC-0243 O-11)? | Open; pilot: pre-fill only. |
| **Q-8** | Live card insertion through `myio:devices-provisioned` + the RFC-0243 overlay. | Open (NG5). |
| ~~Q-9~~ | Multipliers / CT / clamp | **Converted:** field acceptance criteria in the pilot validation (eligibility + first-reading unit/scale); not wizard code. |
| **Q-10** | Audit: a GCDR `system` annotation "Dispositivo criado pelo wizard por <email>" (ED-1413 queue)? | Open; not in the pilot. |
| **Q-11** | LUC asset type in GCDR (`STORE`? `OTHER`?) and TB (`default`? `LOJA`?). | **Closed (rev. 6):** GCDR `OTHER`, ThingsBoard `default`. |
| **Q-12** | Is N ≤ 20 right? | Open. |
| **Q-13** (new) | Which system enforces `(gateway, slaveId)` uniqueness **at write time** (Ingestion `POST /devices`? the central `/api/provision`?), and which response tells a conflict from the item's own repeat? | **Answered (2026-12-04, Pre-Setup/Ingestion session, data-ingestion-prod.git `dev` efe38c0):** only the **Ingestion** enforces it — `UNIQUE(gateway_id, slave_id)` (`packages/backend/migrations/1747494184002-AddDeviceTable.ts:20`, constraint `devices_gateway_id_slave_id_key`, confirmed in prod), raised by Postgres on `repository.save` (`DeviceService.ts:357-358`) and returned as **HTTP 400** `{ error: "<pg message>", code: "VALIDATION_ERROR" }` (`device.management.routes.ts:80-98`) — not 409; detect by matching `devices_gateway_id_slave_id_key`. The constraint also covers **soft-deleted** devices while `/devices/lookup` ignores them (`DeviceService.ts:657`); the Pre-Setup reactivates them (`ingestion-api.ts:384-389`). No id/idempotency key in the POST schema (`management.schemas.ts:48-59`). The **central `/api/provision` overwrites**: an explicit `slave_id` that exists with another name is UPDATEd (renamed + channels replaced), reported as `slaves_renamed` (vs `slaves_created` / `slaves_reused`), so detection is only after the fact (`central-sync-planner.ts:737-743`). The **Pre-Setup has no per-central lock**; MQTT pause failure does not abort (`run-all-sync.ts:347`). **Decision pending (gate for Slice C):** (a) reserve the slave in Ingestion **before** GCDR, treating the duplicate-key 400 as "taken" (lookup + name compare to tell own repeat vs conflict), and/or (b) re-read the central `/api/state` immediately before `/api/provision` and abort if the `slave_id` has another name. |
| **Q-14** (new) | Address ranges per equipment/protocol (pilot proposal `addr_low` 1–247, `addr_high` limited to the central's existing values), and does the central accept an address **not derived** from `slave_id`? | **Closed (rev. 6):** the address is always computed; see [Modbus address and slaveId](#modbus-address-and-slaveid). |
| ~~Q-15~~ | GCDR: a specific device/asset lookup by name within the customer (beyond the 1000-capped tree), and does `POST /devices` / `POST /assets` keep the free `metadata` markers? | **Resolved (2026-12-10, GCDR session, production API `4106c8b`):** devices — `GET /devices?customerId=&search=` (ILIKE over name, displayName, label, code, serialNumber, externalId, identifier; paginated, no 1000 cap) and `GET /devices/exists?name=&customerId=[&caseSensitive=]` → `{ exists, count }` (uniqueness is tenant + customer + name). Assets — `GET /assets?customerId=&search=` (paginated); `GET /assets/exists` is by `code`, **not by name**, so an asset name check uses the search. `POST /devices` and `POST /assets` keep free `metadata` keys (`z.record(z.unknown())`, stored as sent). **Not verified:** the API-key scope (`deepCustomers`) on these endpoints for the key the wizard will use, and the maximum `limit`. |
| ~~Q-16~~ | Centrals whose MQTT Sync is normally off. | **Dropped (2026-12-04, Rodrigo):** out of scope; no special handling. |
| **Q-17** (new, rev. 4) | A prefix typed by the operator for a customer without `namePrefix`: used for that batch only, or saved to GCDR (`PUT /customers/{id}` with `{ "metadata": { "namePrefix": … } }`)? | **Closed (rev. 5): batch only**, never saved to GCDR (Rodrigo, 2026-12-12). |
| **Q-18** (new, rev. 4) | The pilot is now a client mall (Moxuara in rev. 5; Campinas in rev. 4). G13, the review v1 authorization row and R-1 allow the pilot **only on internal dashboards with restricted access**, because the provisioner's admin credentials are readable in the widget code by any dashboard user. Keep that rule (pilot on a restricted copy of the pilot mall's dashboard) or change it? | Open — **gate for Slice C**. |

# Future possibilities
[future-possibilities]: #future-possibilities

- **Slice D:**
  - **undo** ("Desfazer lote") with per-resource ownership and central-first verified removal — **library side
    implemented in rev. 7**, see [Rev. 7 update](#rev-7-update-2026-12-12);
  - **operator coordination** per central (a server-side lock or queue);
  - **backend-held credentials** and server-side authorization, which opens the wizard to client users and removes
    R-1.
- **Other groups and water** (rev. 1 AC-30): Entrada, Área Comum, Transformadores, Cisternas, Caixa d'água, and water
  Lojas (`HIDROMETRO`).
  - The type is derived or chosen among `STANDARD_DEVICE_PROFILES` through `previewDeviceProfileDestination`
    (RFC-0243 Slice C), with each option's destination shown.
  - The central rule for these groups (Q-4) comes with them.
- **v-5.4.0**, through RFC-0201, once it has the equivalent orchestrators.
- **Asset tree picker** (NG1).
- **Live card insertion** (Q-8), **audit annotations** (Q-10), **calibration fields** in the wizard (from the Q-9 field
  findings).
- **Shared naming module** consumed by the library and the Pre-Setup, ending the "keep in sync" copies.
