/**
 * RFC-0245 — Customer 3D view (planta 3D do cliente: shopping, loja de departamento, prédio), vanilla three.js.
 *
 * `createCustomer3DView(container, options)` mounts the whole feature inside
 * `container`: toolbar (floors, colour mode, legend with counters), the 3D
 * scene, the side panel of the selected unit and the "off plan" list.
 * `openCustomer3DModal` is only a premium shell around this view.
 *
 * - three.js is loaded on demand (see loadThree.ts), never bundled.
 * - Renders on demand (no permanent rAF loop) and disposes everything on
 *   destroy(): ThingsBoard re-creates widgets many times.
 * - Responsive by container width (ResizeObserver), never by viewport @media.
 */
import { buildCustomer3DModel } from './customer3dModel';
import { fetchCustomer3DAssets, fetchCustomer3DDevices, fetchCustomer3DLayout } from './gcdrFetch';
import { hasWebGL, loadThree } from './loadThree';
import {
  CUSTOMER3D_CATEGORY_COLOR,
  CUSTOMER3D_CATEGORY_ORDER,
  CUSTOMER3D_STATUS_COLOR,
  CUSTOMER3D_STATUS_ORDER,
} from './palette';
import { CUSTOMER3D_CSS, CUSTOMER3D_STYLE_ID } from './styles';
import { CUSTOMER3D_I18N } from './i18n';
import type {
  Customer3DColorBy,
  Customer3DTheme,
  Customer3DViewController,
  Customer3DViewOptions,
  Customer3DGcdrAsset,
  Customer3DGcdrDevice,
  Customer3DLayout,
  Customer3DModel,
  Customer3DUnitView,
} from './types';

const FLOOR_GAP = 9; // m between floors (exaggerated a little for reading)
const UNIT_HEIGHT = 3.2;
const KIOSK_HEIGHT = 1.4;
const NARROW_PX = 760;
const FONT_LINK_ID = 'myio-dialog-font-nunito'; // shared with the premium dialog

function ensureStyles(doc: Document): void {
  if (!doc.getElementById(CUSTOMER3D_STYLE_ID)) {
    const st = doc.createElement('style');
    st.id = CUSTOMER3D_STYLE_ID;
    st.textContent = CUSTOMER3D_CSS;
    doc.head.appendChild(st);
  }
  if (!doc.getElementById(FONT_LINK_ID)) {
    const l = doc.createElement('link');
    l.id = FONT_LINK_ID;
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap';
    doc.head.appendChild(l);
  }
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

function polygonCenter(polygon: [number, number][]): [number, number] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of polygon) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return [(minX + maxX) / 2, (minZ + maxZ) / 2];
}

interface SceneHandle {
  canvas: HTMLCanvasElement;
  setVisibleFloors(): void;
  applyColors(): void;
  applyTheme(): void;
  resize(): void;
  invalidate(): void;
  dispose(): void;
}

export function createCustomer3DView(container: HTMLElement, options: Customer3DViewOptions = {}): Customer3DViewController {
  const opts = options;
  const locale = opts.locale === 'en' ? 'en' : 'pt-BR';
  const t = CUSTOMER3D_I18N[locale];
  let theme: Customer3DTheme = opts.theme === 'dark' ? 'dark' : 'light';
  let colorBy: Customer3DColorBy = opts.initial?.colorBy === 'category' ? 'category' : 'status';

  // Controlled pieces are never fetched.
  let givenLayout: Customer3DLayout | undefined = opts.layout;
  let givenAssets: Customer3DGcdrAsset[] | undefined = opts.assets;
  let givenDevices: Customer3DGcdrDevice[] | undefined = opts.devices;

  let layout: Customer3DLayout | null = null;
  let model: Customer3DModel | null = null;
  let visible = new Set<string>();
  let visibleInitialised = false;
  let selectedKey: string | null = opts.initial?.selectedUnitKey ?? null;
  let hoverKey: string | null = null;
  let scene: SceneHandle | null = null;
  let builtForLayout: Customer3DLayout | null = null;
  let destroyed = false;
  let loadSeq = 0;
  let abort: AbortController | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  ensureStyles(container.ownerDocument || document);

  // ── DOM skeleton ──────────────────────────────────────────────────────────
  const root = el('div', 'myio-customer3d');
  root.setAttribute('data-theme', theme);
  const toolbar = el('div', 'myio-customer3d__toolbar');
  const floorsBox = el('div', 'myio-customer3d__group');
  const colorBox = el('div', 'myio-customer3d__group');
  const legendBox = el('div', 'myio-customer3d__legend');
  toolbar.append(floorsBox, colorBox, legendBox);

  const body = el('div', 'myio-customer3d__body');
  const stage = el('div', 'myio-customer3d__stage');
  const labels = el('div', 'myio-customer3d__labels');
  const tooltip = el('div', 'myio-customer3d__tooltip');
  tooltip.hidden = true;
  const stateBox = el('div', 'myio-customer3d__state');
  stateBox.setAttribute('role', 'status');
  stage.append(labels, tooltip, stateBox);
  const panel = el('aside', 'myio-customer3d__panel');
  body.append(stage, panel);

  const offPlanBox = el('details', 'myio-customer3d__offplan');
  root.append(toolbar, body, offPlanBox);
  container.appendChild(root);

  const unitByKey = (key: string | null): Customer3DUnitView | null =>
    (key && model?.units.find((s) => s.key === key)) || null;
  const unitColor = (s: Customer3DUnitView): string =>
    colorBy === 'status' ? CUSTOMER3D_STATUS_COLOR[s.status] : CUSTOMER3D_CATEGORY_COLOR[s.category];
  const unitTitle = (s: Customer3DUnitView): string => (s.displayName ? `${s.displayName} · ${s.code}` : s.code);

  function fail(error: unknown): void {
    const e = error instanceof Error ? error : new Error(String(error));
    try {
      opts.onError?.(e);
    } catch {
      /* caller's handler must not break the view */
    }
  }

  // ── States ────────────────────────────────────────────────────────────────
  function setState(kind: 'loading' | 'empty' | 'error' | 'nowebgl' | 'ready', detail?: string): void {
    stateBox.textContent = '';
    stateBox.hidden = kind === 'ready';
    root.setAttribute('data-state', kind);
    if (kind === 'ready') return;
    const msg =
      kind === 'loading' ? t.loading : kind === 'empty' ? t.noLayout : kind === 'nowebgl' ? t.noWebgl : t.error;
    if (kind === 'loading') stateBox.appendChild(el('div', 'myio-customer3d__spinner'));
    stateBox.appendChild(el('div', 'myio-customer3d__state-title', msg));
    if (detail) stateBox.appendChild(el('div', 'myio-customer3d__state-detail', detail));
    if (kind === 'error') {
      const b = el('button', 'myio-customer3d__btn', t.retry);
      b.type = 'button';
      b.addEventListener('click', () => void load(true));
      stateBox.appendChild(b);
    }
  }

  // ── Toolbar ───────────────────────────────────────────────────────────────
  function renderToolbar(): void {
    floorsBox.textContent = '';
    colorBox.textContent = '';
    legendBox.textContent = '';
    if (!model) return;

    floorsBox.appendChild(el('span', 'myio-customer3d__label', t.floors));
    // Top floor first, as people read a building.
    [...model.layout.floors].reverse().forEach((f) => {
      const b = el('button', 'myio-customer3d__chip', f.name);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(visible.has(f.id)));
      b.addEventListener('click', () => {
        const next = new Set(visible);
        if (next.has(f.id)) next.delete(f.id);
        else next.add(f.id);
        api.setVisibleFloors([...next]);
      });
      floorsBox.appendChild(b);
    });

    colorBox.appendChild(el('span', 'myio-customer3d__label', t.colorBy));
    const seg = el('div', 'myio-customer3d__seg');
    (['status', 'category'] as Customer3DColorBy[]).forEach((mode) => {
      const b = el('button', 'myio-customer3d__seg-btn', mode === 'status' ? t.status : t.category);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(colorBy === mode));
      b.addEventListener('click', () => api.setColorBy(mode));
      seg.appendChild(b);
    });
    colorBox.appendChild(seg);

    const shown = model.units.filter((s) => visible.has(s.floor));
    const add = (color: string, label: string, n: number): void => {
      const item = el('span', 'myio-customer3d__legend-item');
      const dot = el('i', 'myio-customer3d__dot');
      dot.style.background = color;
      item.append(dot, el('span', undefined, label), el('b', undefined, String(n)));
      legendBox.appendChild(item);
    };
    if (colorBy === 'status') {
      CUSTOMER3D_STATUS_ORDER.forEach((s) =>
        add(CUSTOMER3D_STATUS_COLOR[s], t.statusLabel[s], shown.filter((x) => x.status === s).length),
      );
    } else {
      CUSTOMER3D_CATEGORY_ORDER.forEach((c) => {
        const n = shown.filter((x) => x.category === c).length;
        if (n > 0) add(CUSTOMER3D_CATEGORY_COLOR[c], t.categoryLabel[c], n);
      });
      const unk = shown.filter((x) => x.category === 'UNKNOWN').length;
      if (unk > 0) add(CUSTOMER3D_CATEGORY_COLOR.UNKNOWN, t.categoryLabel.UNKNOWN, unk);
    }
  }

  // ── Side panel ────────────────────────────────────────────────────────────
  function renderPanel(): void {
    panel.textContent = '';
    const s = unitByKey(selectedKey);
    if (!s) {
      panel.appendChild(el('div', 'myio-customer3d__hint', model ? t.selectHint : ''));
      return;
    }
    const head = el('div', 'myio-customer3d__panel-head');
    const dot = el('i', 'myio-customer3d__dot');
    dot.style.background = CUSTOMER3D_STATUS_COLOR[s.status];
    const title = el('div', 'myio-customer3d__panel-title', s.displayName ?? s.code);
    const close = el('button', 'myio-customer3d__x', '×');
    close.type = 'button';
    close.setAttribute('aria-label', t.clear);
    close.addEventListener('click', () => api.selectUnit(null));
    head.append(dot, title, close);
    panel.appendChild(head);
    panel.appendChild(el('div', 'myio-customer3d__panel-sub', t.statusLabel[s.status]));

    const dl = el('dl', 'myio-customer3d__facts');
    const fact = (k: string, v: string | HTMLElement): void => {
      dl.appendChild(el('dt', undefined, k));
      const dd = el('dd');
      if (typeof v === 'string') dd.textContent = v;
      else dd.appendChild(v);
      dl.appendChild(dd);
    };
    fact('Código', s.code);
    fact(t.floor, model?.layout.floors.find((f) => f.id === s.floor)?.name ?? s.floor);
    fact(t.kind, s.kind === 'KIOSK' ? t.kiosk : t.unit);
    fact(t.category, t.categoryLabel[s.category]);
    fact(
      t.area,
      s.areaM2 == null
        ? '—'
        : `${s.areaM2.toLocaleString(locale, { maximumFractionDigits: 2 })} m²${s.approximate ? ` (${t.approx})` : ''}`,
    );
    if (s.assetId && s.assetName) {
      if (opts.onAssetClick) {
        const b = el('button', 'myio-customer3d__link', s.assetName);
        b.type = 'button';
        const assetId = s.assetId;
        const assetName = s.assetName;
        b.addEventListener('click', () => opts.onAssetClick?.({ assetId, assetName }));
        fact(t.asset, b);
      } else fact(t.asset, s.assetName);
    } else fact(t.asset, '—');
    panel.appendChild(dl);

    panel.appendChild(el('div', 'myio-customer3d__section', `${t.devices} (${s.devices.length})`));
    if (s.devices.length === 0) {
      panel.appendChild(el('div', 'myio-customer3d__hint', t.noDevice));
      return;
    }
    const list = el('ul', 'myio-customer3d__devices');
    s.devices.forEach((d) => {
      const li = el('li');
      const row = opts.onDeviceClick ? el('button', 'myio-customer3d__device is-click') : el('div', 'myio-customer3d__device');
      if (row instanceof HTMLButtonElement) {
        row.type = 'button';
        row.addEventListener('click', () => opts.onDeviceClick?.(d, s));
      }
      const dd = el('i', 'myio-customer3d__dot');
      dd.style.background = CUSTOMER3D_STATUS_COLOR[d.connectivityStatus];
      const txt = el('span', 'myio-customer3d__device-txt');
      txt.appendChild(el('span', 'myio-customer3d__device-name', d.name));
      txt.appendChild(
        el('span', 'myio-customer3d__device-sub', [d.deviceType, t.statusLabel[d.connectivityStatus]].filter(Boolean).join(' · ')),
      );
      row.append(dd, txt);
      li.appendChild(row);
      list.appendChild(li);
    });
    panel.appendChild(list);
  }

  function renderOffPlan(): void {
    offPlanBox.textContent = '';
    const items = model?.offPlan ?? [];
    offPlanBox.hidden = items.length === 0;
    if (items.length === 0) return;
    const sum = el('summary', undefined, `${t.offPlan} (${items.length})`);
    offPlanBox.appendChild(sum);
    offPlanBox.appendChild(el('div', 'myio-customer3d__hint', t.offPlanHint));
    const list = el('div', 'myio-customer3d__offplan-list');
    items.forEach((a) => {
      const label = `${a.assetName} · ${a.deviceCount}`;
      if (opts.onAssetClick) {
        const b = el('button', 'myio-customer3d__chip is-plain', label);
        b.type = 'button';
        b.addEventListener('click', () => opts.onAssetClick?.({ assetId: a.assetId, assetName: a.assetName }));
        list.appendChild(b);
      } else list.appendChild(el('span', 'myio-customer3d__chip is-plain is-static', label));
    });
    offPlanBox.appendChild(list);
  }

  // ── 3D scene ──────────────────────────────────────────────────────────────
  function buildScene(T: any, m: Customer3DModel): SceneHandle {
    const { bounds, floors } = m.layout;
    const floorIndex = new Map(floors.map((f, i) => [f.id, i] as [string, number]));
    const baseIndex = floorIndex.get('L1') ?? 0; // L1 sits at y = 0; garages go below.
    const yOf = (floor: string): number => ((floorIndex.get(floor) ?? 0) - baseIndex) * FLOOR_GAP;
    const span = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) || 100;
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minZ + bounds.maxZ) / 2;

    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas: HTMLCanvasElement = renderer.domElement;
    canvas.className = 'myio-customer3d__canvas';
    stage.insertBefore(canvas, labels);

    const scene3 = new T.Scene();
    const camera = new T.PerspectiveCamera(45, 1, 0.5, 4000);
    scene3.add(new T.AmbientLight(0xffffff, 1.15));
    const sun = new T.DirectionalLight(0xffffff, 1.9);
    sun.position.set(80, 160, 60);
    const fill = new T.DirectionalLight(0xffffff, 0.6);
    fill.position.set(-80, 100, -60);
    scene3.add(sun, fill);

    const disposables: Array<{ dispose(): void }> = [];
    const groups = new Map<string, any>();
    const meshes = new Map<string, any>();
    const slabs: any[] = [];
    const edgeMaterial = new T.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.35 });
    disposables.push(edgeMaterial);

    floors.forEach((f) => {
      const g = new T.Group();
      const slabGeo = new T.BoxGeometry(bounds.maxX - bounds.minX, 0.3, bounds.maxZ - bounds.minZ);
      const slabMat = new T.MeshStandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.4 });
      const slab = new T.Mesh(slabGeo, slabMat);
      slab.position.set(cx, yOf(f.id) - 0.15, cz);
      g.add(slab);
      slabs.push(slab);
      disposables.push(slabGeo, slabMat);
      groups.set(f.id, g);
      scene3.add(g);
    });

    m.units.forEach((s) => {
      const g = groups.get(s.floor);
      if (!g || s.polygon.length < 3) return;
      const h = s.kind === 'KIOSK' ? KIOSK_HEIGHT : UNIT_HEIGHT;
      // Shape lives in XY; the mesh is rotated -90° on X, so (x, -z) lands on (x, z).
      const shape = new T.Shape();
      s.polygon.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
      shape.closePath();
      const geo = new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
      const mat = new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
      const mesh = new T.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = yOf(s.floor);
      mesh.userData.key = s.key;
      const edgeGeo = new T.EdgesGeometry(geo, 30);
      mesh.add(new T.LineSegments(edgeGeo, edgeMaterial));
      g.add(mesh);
      meshes.set(s.key, mesh);
      disposables.push(geo, mat, edgeGeo);
    });

    // Orbit state (own minimal controls: drag rotates, right/shift drag pans, wheel zooms).
    const target = new T.Vector3(cx, 0, cz);
    const start = new T.Vector3(span * 0.56, span * 0.7, span * 0.76);
    let radius = start.length();
    let phi = Math.acos(start.y / radius);
    let theta = Math.atan2(start.x, start.z);
    const MIN_R = 15;
    const MAX_R = span * 4;
    const MAX_PHI = Math.PI / 2.05;

    function placeCamera(): void {
      phi = Math.min(MAX_PHI, Math.max(0.05, phi));
      radius = Math.min(MAX_R, Math.max(MIN_R, radius));
      camera.position.set(
        target.x + radius * Math.sin(phi) * Math.sin(theta),
        target.y + radius * Math.cos(phi),
        target.z + radius * Math.sin(phi) * Math.cos(theta),
      );
      camera.lookAt(target);
    }

    let frame = 0;
    function invalidate(): void {
      if (!frame) frame = requestAnimationFrame(render);
    }

    const labelEls = new Map<string, HTMLElement>();
    const selLabel = el('div', 'myio-customer3d__sel-label');
    selLabel.hidden = true;
    labels.appendChild(selLabel);
    floors.forEach((f) => {
      const l = el('div', 'myio-customer3d__floor-label', f.name);
      labels.appendChild(l);
      labelEls.set(f.id, l);
    });
    const v = new T.Vector3();
    function project(x: number, y: number, z: number, node: HTMLElement): void {
      v.set(x, y, z).project(camera);
      const off = v.z > 1 || v.z < -1;
      node.style.visibility = off ? 'hidden' : 'visible';
      node.style.transform = `translate(${((v.x + 1) / 2) * stage.clientWidth}px, ${((1 - v.y) / 2) * stage.clientHeight}px)`;
    }

    function render(): void {
      frame = 0;
      placeCamera();
      renderer.render(scene3, camera);
      floors.forEach((f) => {
        const node = labelEls.get(f.id)!;
        node.hidden = !visible.has(f.id);
        if (!node.hidden) project(bounds.minX, yOf(f.id) + 1, bounds.maxZ, node);
      });
      const s = unitByKey(selectedKey);
      selLabel.hidden = !s || !visible.has(s.floor);
      if (s && !selLabel.hidden) {
        selLabel.textContent = unitTitle(s);
        const [px, pz] = polygonCenter(s.polygon);
        project(px, yOf(s.floor) + (s.kind === 'KIOSK' ? KIOSK_HEIGHT : UNIT_HEIGHT) + 2.5, pz, selLabel);
      }
    }

    function setVisibleFloors(): void {
      const shown = floors.filter((f) => visible.has(f.id));
      groups.forEach((g, id) => (g.visible = visible.has(id)));
      target.y = shown.length ? shown.reduce((a, f) => a + yOf(f.id), 0) / shown.length : 0;
      invalidate();
    }

    function applyColors(): void {
      (model?.units ?? []).forEach((s) => {
        const mesh = meshes.get(s.key);
        if (!mesh) return;
        const selected = s.key === selectedKey;
        const hovered = s.key === hoverKey;
        const c = unitColor(s);
        mesh.material.color.set(c);
        mesh.material.opacity = selected ? 1 : s.approximate ? 0.6 : 0.88;
        mesh.material.emissive.set(selected || hovered ? c : '#000000');
        mesh.material.emissiveIntensity = selected ? 0.45 : hovered ? 0.2 : 0;
      });
      invalidate();
    }

    function applyTheme(): void {
      const dark = theme === 'dark';
      slabs.forEach((s) => s.material.color.set(dark ? '#334155' : '#94a3b8'));
      edgeMaterial.color.set(dark ? '#0b1220' : '#475569');
      invalidate();
    }

    function resize(): void {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (w < 2 || h < 2) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      invalidate();
    }

    // ── Pointer handling ──
    const raycaster = new T.Raycaster();
    const ndc = new T.Vector2();
    function pick(ev: PointerEvent): Customer3DUnitView | null {
      const r = canvas.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const list: any[] = [];
      meshes.forEach((mesh) => {
        if (mesh.parent?.visible) list.push(mesh);
      });
      const hit = raycaster.intersectObjects(list, false)[0];
      return hit ? unitByKey(hit.object.userData.key) : null;
    }

    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch = 0;
    let panning = false;

    function setHover(s: Customer3DUnitView | null, ev?: PointerEvent): void {
      const key = s?.key ?? null;
      if (key !== hoverKey) {
        hoverKey = key;
        canvas.style.cursor = key ? 'pointer' : 'grab';
        applyColors();
      }
      tooltip.hidden = !s;
      if (s && ev) {
        tooltip.textContent = `${unitTitle(s)} — ${t.statusLabel[s.status]}`;
        const r = stage.getBoundingClientRect();
        tooltip.style.transform = `translate(${ev.clientX - r.left + 14}px, ${ev.clientY - r.top + 14}px)`;
      }
    }

    function onDown(ev: PointerEvent): void {
      canvas.setPointerCapture?.(ev.pointerId);
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      moved = 0;
      panning = ev.button === 2 || ev.shiftKey;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
      setHover(null);
    }

    function onMove(ev: PointerEvent): void {
      const p = pointers.get(ev.pointerId);
      if (!p) {
        if (ev.pointerType !== 'touch') setHover(pick(ev), ev);
        return;
      }
      const dx = ev.clientX - p.x;
      const dy = ev.clientY - p.y;
      p.x = ev.clientX;
      p.y = ev.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) radius *= pinch / d;
        pinch = d;
      } else if (panning) {
        const k = radius * 0.0016;
        const rx = Math.cos(theta);
        const rz = -Math.sin(theta);
        target.x -= dx * k * rx;
        target.z -= dx * k * rz;
        target.x -= dy * k * Math.sin(theta);
        target.z -= dy * k * Math.cos(theta);
      } else {
        theta -= dx * 0.006;
        phi -= dy * 0.006;
      }
      invalidate();
    }

    function onUp(ev: PointerEvent): void {
      const had = pointers.delete(ev.pointerId);
      canvas.releasePointerCapture?.(ev.pointerId);
      pinch = 0;
      if (had && pointers.size === 0 && moved < 6 && ev.button !== 2) api.selectUnit(pick(ev)?.key ?? null);
    }

    function onCancel(ev: PointerEvent): void {
      pointers.delete(ev.pointerId);
      pinch = 0;
    }

    function onLeave(): void {
      if (pointers.size === 0) setHover(null);
    }

    function onWheel(ev: WheelEvent): void {
      ev.preventDefault();
      radius *= Math.exp(ev.deltaY * 0.0012);
      invalidate();
    }

    const onMenu = (ev: Event): void => ev.preventDefault();
    const onLost = (ev: Event): void => {
      ev.preventDefault();
      setState('error', t.contextLost);
    };

    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onMenu);
    canvas.addEventListener('webglcontextlost', onLost);

    function dispose(): void {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onMenu);
      canvas.removeEventListener('webglcontextlost', onLost);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.forceContextLoss?.();
      canvas.remove();
      labels.textContent = '';
      tooltip.hidden = true;
    }

    return { canvas, setVisibleFloors, applyColors, applyTheme, resize, invalidate, dispose };
  }

  // ── Data ──────────────────────────────────────────────────────────────────
  function rebuildModel(assets: Customer3DGcdrAsset[], devices: Customer3DGcdrDevice[]): void {
    if (!layout) return;
    model = buildCustomer3DModel(layout, assets, devices);
    if (!visibleInitialised) {
      const ids = new Set(model.layout.floors.map((f) => f.id));
      const wanted = (opts.initial?.visibleFloors ?? []).filter((id) => ids.has(id));
      visible = new Set(wanted.length ? wanted : [...ids]);
      visibleInitialised = true;
    }
    if (selectedKey && !unitByKey(selectedKey)) selectedKey = null;
  }

  async function ensureScene(): Promise<void> {
    if (!model) return;
    if (scene && builtForLayout === model.layout) {
      scene.applyColors();
      return;
    }
    if (!hasWebGL()) {
      setState('nowebgl');
      return;
    }
    const T = await loadThree(opts.THREE, opts.threeUrl);
    if (destroyed || !model) return;
    scene?.dispose();
    scene = buildScene(T, model);
    builtForLayout = model.layout;
    scene.applyTheme();
    scene.setVisibleFloors();
    scene.applyColors();
    scene.resize();
  }

  async function load(full: boolean): Promise<void> {
    const seq = ++loadSeq;
    abort?.abort();
    abort = typeof AbortController === 'function' ? new AbortController() : null;
    const signal = abort?.signal;
    const canFetch = !!(opts.gcdr && opts.customerId);
    if (full || !model) setState('loading');
    try {
      if (full || !layout) {
        layout = givenLayout ?? (canFetch ? await fetchCustomer3DLayout(opts.gcdr!, opts.customerId!, signal) : null);
        if (destroyed || seq !== loadSeq) return;
        if (!layout) {
          model = null;
          scene?.dispose();
          scene = null;
          builtForLayout = null;
          renderToolbar();
          renderPanel();
          renderOffPlan();
          setState('empty');
          return;
        }
      }
      const [assets, devices] = await Promise.all([
        givenAssets ?? (canFetch ? fetchCustomer3DAssets(opts.gcdr!, opts.customerId!, signal) : Promise.resolve([])),
        givenDevices ?? (canFetch ? fetchCustomer3DDevices(opts.gcdr!, opts.customerId!, signal) : Promise.resolve([])),
      ]);
      if (destroyed || seq !== loadSeq) return;
      rebuildModel(assets, devices);
      await ensureScene();
      if (destroyed || seq !== loadSeq) return;
      renderToolbar();
      renderPanel();
      renderOffPlan();
      if (root.getAttribute('data-state') !== 'nowebgl') setState('ready');
    } catch (e) {
      if (destroyed || seq !== loadSeq || (e as Error)?.name === 'AbortError') return;
      // A failed background refresh keeps the last good picture on screen.
      if (full || !model) setState('error', (e as Error)?.message);
      fail(e);
    }
  }

  // ── Controller ────────────────────────────────────────────────────────────
  const api: Customer3DViewController = {
    refresh: () => load(false),
    setColorBy(mode) {
      colorBy = mode === 'category' ? 'category' : 'status';
      renderToolbar();
      scene?.applyColors();
    },
    setVisibleFloors(ids) {
      visible = new Set(ids);
      visibleInitialised = true;
      renderToolbar();
      scene?.setVisibleFloors();
    },
    selectUnit(key) {
      const s = unitByKey(key);
      const next = s?.key ?? null;
      if (next === selectedKey) return;
      selectedKey = next;
      renderPanel();
      scene?.applyColors();
      try {
        opts.onUnitSelect?.(s);
      } catch (e) {
        fail(e);
      }
    },
    setTheme(next) {
      theme = next === 'dark' ? 'dark' : 'light';
      root.setAttribute('data-theme', theme);
      scene?.applyTheme();
    },
    setData(data) {
      if (data.layout) givenLayout = data.layout;
      if (data.assets) givenAssets = data.assets;
      if (data.devices) givenDevices = data.devices;
      void load(!!data.layout);
    },
    getModel: () => model,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      loadSeq++;
      abort?.abort();
      if (timer) clearInterval(timer);
      ro?.disconnect();
      scene?.dispose();
      scene = null;
      model = null;
      root.remove();
    },
  };

  const ro: ResizeObserver | null =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
          root.classList.toggle('is-narrow', root.clientWidth < NARROW_PX);
          scene?.resize();
        })
      : null;
  ro?.observe(root);
  ro?.observe(stage);
  root.classList.toggle('is-narrow', root.clientWidth > 0 && root.clientWidth < NARROW_PX);

  if (opts.refreshIntervalMs && opts.refreshIntervalMs >= 5000 && opts.gcdr && opts.customerId) {
    timer = setInterval(() => void load(false), opts.refreshIntervalMs);
  }

  renderPanel();
  void load(true);
  return api;
}
