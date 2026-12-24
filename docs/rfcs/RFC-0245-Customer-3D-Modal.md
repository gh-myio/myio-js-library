- Feature Name: `mall_3d_modal`
- Start Date: 2026-12-22
- RFC PR: none yet (code is local on `desenv`, uncommitted)
- Tracking Issue: [ED-1565](https://myio.atlassian.net/browse/ED-1565)
- Status: **Draft rev. 1 (2026-12-22)**. Component, tests and showcase are implemented locally. The showcase runs
  with example data. The live mode against the GCDR has **not** been run. The plan endpoint in the GCDR does not
  exist yet.

# RFC-0245: Customer 3D — planta 3D do shopping (view + modal)

## Summary

A library component that draws the 3D floor plan of a shopping mall: one slab per floor and one extruded outline
per unit, coloured by the connection status of the unit's devices or by the commercial-mix category. A click on
a unit shows its asset and its devices.

There are two entry points with the same behaviour:

- `createCustomer3DView(container, options)` mounts the feature inside any element.
- `openCustomer3DModal(options)` is a premium modal shell around that same view.

The component reads the plan, the assets and the devices from the GCDR, or receives them ready from the caller.
It renders in ThingsBoard, and the GCDR web app can mount the same view in the "3D" tab of the customer detail.

## Motivation

The GCDR web app already has a "3D" tab in the customer detail (gcdr-frontend#259, first version for one mall).
It is written with React Three Fiber and lives inside that app. Rodrigo asked for the same feature as an injected
component of this library, so that:

1. a ThingsBoard dashboard can open the 3D plan without the GCDR web app;
2. the GCDR web tab later calls exactly this component, to keep one implementation.

## What already existed (reference, read only)

`gcdr-frontend.git/src/components/customers/three-d/`:

| File | Role | Here |
|------|------|------|
| `types.ts` | `Customer3DLayout`, `Customer3DUnitView`, `UnitStatus`, `Customer3DModel` | ported, plus minimal asset/device shapes |
| `customer3dModel.ts` | pure join of plan and registry by código | ported as is |
| `palette.ts` | status and category colours | ported (names prefixed with `CUSTOMER3D_`) |
| `Customer3DScene3D.tsx` | React Three Fiber scene | rewritten in plain three.js |
| `Customer3DTab.tsx` | toolbar, side panel, off-plan list | rewritten in plain DOM |
| `layouts/montserrat.json` | static plan of the first mall | not in the library; see [Plan source](#plan-source) |

## Guide-level explanation

### In ThingsBoard (autonomous mode)

```js
const modal = MyIOLibrary.openCustomer3DModal({
  customerId: gcdrCustomerId,
  gcdr: {
    baseUrl: 'https://<gcdr-host>/api/v1',
    getAuthHeaders: async () => ({ 'X-API-Key': customerApiKey, 'x-tenant-id': tenantId }),
  },
  theme: 'dark',
  onDeviceClick: (device, unit) => openDeviceModal(device.id),
});
// modal.close(), modal.refresh(), modal.setColorBy('category'),
// modal.setVisibleFloors(['L1', 'L2']), modal.selectUnit('L1:107B')
```

### In the GCDR web app (controlled mode)

```ts
const view = createCustomer3DView(el, {
  layout, assets, devices,            // already in the app's cache: nothing is fetched
  THREE,                              // the app's own three.js
  theme, locale,
  onDeviceClick: (d) => navigate(`/devices/${d.id}`),
});
// on data change: view.setData({ assets, devices });  on unmount: view.destroy();
```

### What the user sees

- Toolbar: floor chips (on/off), colour mode (Status or Categoria), legend with a counter per status or category
  over the visible floors.
- Scene: drag rotates, right-button or Shift drag pans, wheel or pinch zooms. Hover shows a tooltip. Click selects
  a unit; click on empty space clears the selection.
- Side panel of the selected unit: código, floor, type, category, area, asset, and the devices with their status.
- "Fora da planta": assets that have devices and that no unit of the plan matched.
- States: loading, error with retry, empty ("Sem planta 3D para este cliente"), and no WebGL.

## Reference-level explanation

### Files

```
src/components/customer-3d/
├── types.ts            # layout, model, options, controllers
├── customer3dModel.ts        # pure: parseAssetCode, parsePlanCode, matchAsset, aggregateStatus, buildCustomer3DModel
├── palette.ts          # CUSTOMER3D_STATUS_COLOR, CUSTOMER3D_CATEGORY_COLOR and orders
├── loadThree.ts        # lazy three.js loader + WebGL check
├── gcdrFetch.ts        # GET only: layout, assets, devices (cursor pagination)
├── i18n.ts             # pt-BR and en
├── styles.ts           # scoped CSS (myio-customer3d*)
├── Customer3DView.ts       # createCustomer3DView
├── openCustomer3DModal.ts  # modal shell
└── index.ts
tests/components/customer-3d/   # customer3dModel.test.ts, customer3dView.test.ts (17 tests)
showcase/customer-3d/           # index.html + fixture-layout.json
```

### Public API

Exports added to `src/index.ts`: `createCustomer3DView`, `openCustomer3DModal`, `buildCustomer3DModel`,
`aggregateCustomer3DUnitStatus`, `parseCustomer3DAssetCode`, `parseCustomer3DPlanCode`, `CUSTOMER3D_STATUS_COLOR`, `CUSTOMER3D_CATEGORY_COLOR`,
`CUSTOMER3D_DEFAULT_THREE_URL`, and the types.

`Customer3DViewOptions`:

| Option | Meaning |
|--------|---------|
| `customerId` | GCDR customer id. Needed when the component fetches. |
| `gcdr: { baseUrl, getAuthHeaders() }` | Autonomous mode. The caller supplies the headers on every request. |
| `layout`, `assets`, `devices` | Controlled mode. A piece that is given is never fetched. |
| `initial: { visibleFloors, colorBy, selectedUnitKey }` | Starting state. |
| `theme`, `locale` | `light` or `dark`; `pt-BR` or `en`. |
| `refreshIntervalMs` | Re-fetch assets and devices. Off by default; minimum 5000. |
| `THREE`, `threeUrl` | three.js to use, or the URL to load it from. |
| `onUnitSelect`, `onDeviceClick`, `onAssetClick`, `onError` | Callbacks. |

`Customer3DModalOptions` adds `title`, `container` and `onClose`.

Controller: `refresh()`, `setColorBy()`, `setVisibleFloors()`, `selectUnit()`, `setTheme()`, `setData()`,
`getModel()`, and `destroy()` (view) or `close()` (modal).

### Security

- The component never stores a secret and never reads `localStorage`, cookies or the URL.
- It only issues `GET` requests.
- Every text is written with `textContent`; no data reaches `innerHTML`.

### Data

Unit and asset are joined by the código, as in the GCDR tab: asset `SCMS107BCD_L1` covers the plan units 107B,
107C and 107D of floor L1. A unit without an asset is "Sem dispositivo". Nothing is invented and no consumption
number is shown: version 1 shows connection only.

Requests in autonomous mode, all under `baseUrl`:

| Request | Use | Exists in the GCDR today |
|---------|-----|--------------------------|
| `GET /customers/:id/layout-3d` | the plan (`Customer3DLayout`); `404` means no plan | **No** |
| `GET /assets?customerId=&limit=&cursor=` | `id`, `name`, `displayName` | yes (JWT or `X-API-Key`, scope `assets:read`) |
| `GET /devices?customerId=&limit=&cursor=` | `id`, `name`, `displayName`, `label`, `assetId`, `deviceType`, `connectivityStatus` | yes (JWT or `X-API-Key`, scope `devices:read`) |

The GCDR list envelope is `{ success, data: { items, pagination: { hasMore, nextCursor } }, meta }` (read in the
backend code on 2026-12-22, not called live). The parser also accepts `{ data: [...] }` and a bare array. With a
Customer API Key the backend scopes the list to the key's own customer. `GET /customers/:id/devices` is not used
because it accepts JWT only.

### Plan source

The plan is not part of this library. Until the GCDR serves `GET /customers/:id/layout-3d`, the caller passes
`layout` in the options. The `Customer3DLayout` format of the GCDR frontend is accepted unchanged; no change is needed
for this component.

### Rendering

- Plain three.js: `ExtrudeGeometry` per unit (3.2 m; kiosk 1.4 m), `EdgesGeometry` outline, one box slab per
  floor with 9 m between floors, opacity 0.6 for an approximate outline, emissive highlight on selection.
- Own minimal orbit controls (about 60 lines), so no file from `three/examples` is needed.
- Floor labels, the selected-unit label and the tooltip are DOM elements projected from 3D.
- The scene is drawn on demand: there is no permanent animation loop.
- Layout responds to the container width (`ResizeObserver`), not to viewport media queries, as ThingsBoard needs.
- `destroy()` cancels the pending frame, removes listeners, disposes geometries, materials and the renderer,
  forces the context loss, aborts requests and clears the timer.

### Loading three.js

three.js (about 670 KB minified) is **not** bundled. Order of resolution when a view is created:

1. `options.THREE`, when the host passes its own;
2. `window.THREE`, when the page already has it;
3. a classic `<script>` from `options.threeUrl`, default
   `https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.min.js`.

The version is pinned because three.js announced the removal of the classic `build/three.min.js` after r160;
0.160.1 still ships it. A later move to the ES module build needs a different loader.

Bundle impact: only the component code is added to the library; the three.js size is paid by the page only when
a 3D view is opened.

## Showcase

`showcase/customer-3d/index.html`, served over http from the repository root (for example
`npx serve -l 3499 .`, then `http://localhost:3499/showcase/customer-3d/`), after `npm run build`.

- **Exemplo**: a plan with outlines and código codes only, named "Shopping Exemplo", and assets and devices generated
  in the page with invented names. The page is tagged "DADOS DE EXEMPLO".
- **Ao vivo**: fields for base URL, customer id, Customer API Key and tenant id, typed at test time. They stay in
  the memory of the tab and are never written to a file, storage or the URL.
- Buttons for the modal, the inline view, `destroy()`, `refresh()` and the empty state; a list of the callbacks
  fired.

## Verification done

| Check | Result |
|-------|--------|
| `vitest` on `tests/components/customer-3d` | 17 tests pass |
| `npm run build` (ESM, CJS, DTS, UMD) | passes |
| Showcase in headless Chrome (software WebGL), example mode | scene drawn; unit click fills the panel and fires `onUnitSelect`; category mode, dark theme, modal open and close with Esc, empty state |
| Live mode against the GCDR | **not run** |
| A real ThingsBoard dashboard | **not run** |
| Mouse drag, wheel and touch gestures by a person | **not run** (only the click was simulated) |

## Dependencies on the GCDR

1. `GET /customers/:id/layout-3d` returning `Customer3DLayout`, `404` when the customer has no plan.
2. Customer API Key with the scopes `assets:read` and `devices:read` (and the scope chosen for the plan endpoint).
3. CORS: the allowed headers already include `X-API-Key`, `X-Tenant-Id` and `Authorization`; the production value
   of the allowed origin has not been checked.

## Adoption plan

1. Showcase (this RFC) — Rodrigo tests first.
2. ThingsBoard: a button in the shopping dashboard opens `openCustomer3DModal`; `onDeviceClick` opens the device
   modal of the library.
3. GCDR web: the "3D" tab replaces its React scene with `createCustomer3DView`, passing its cached data and its own
   three.js.

## Open questions

- Q-1: Which ThingsBoard widget gets the button (MENU or HEADER of the shopping dashboard), and for which malls.
- Q-2: Whether the default three.js URL may be a public CDN in production, or must be a MYIO-hosted file.
- Q-3: Whether the garage floors start visible. Today every floor starts visible, as in the GCDR tab.
- Q-4: Whether `refreshIntervalMs` should have a default in ThingsBoard.
