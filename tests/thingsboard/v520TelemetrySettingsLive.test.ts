/**
 * RFC-0243 fatia B (ED-1462) — TELEMETRY v-5.2.0:
 *  - O-7: `myio:settings-modal-closed` → a instância que renderiza o card rola até ele e o
 *    destaca (~2 s); listener único, removível e sem duplicar num remount;
 *  - AC-6: indicador de anotações do card a partir do `log_annotations` publicado pela MAIN;
 *  - AC-13: pendente / "sem leitura" fora da soma e do % do grupo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { extractBlockAfter, extractFunction, readControllerSource } from './helpers/extractControllerFunction';

const SRC = readControllerSource('TELEMETRY').replace(/\r\n/g, '\n');
const CLOSED = 'myio:settings-modal-closed';

function focusBlock(): string {
  const start = SRC.indexOf('// ── RFC-0243 §5 (O-7)');
  const end = SRC.indexOf('// ── fim RFC-0243 §5');
  if (start < 0 || end < 0) throw new Error('bloco RFC-0243 §5 não encontrado no TELEMETRY');
  return SRC.slice(start, end);
}

type FocusApi = {
  register: () => void;
  dispose: () => void;
  focusCard: () => boolean;
  pending: () => unknown;
};

let list: HTMLElement;
let mounted: FocusApi[] = [];

function mount(widgetId = 'w-1'): FocusApi {
  const self = { ctx: { widget: { id: widgetId } } };
  const $list = () => ({ find: (sel: string) => Array.from(list.querySelectorAll(sel)) });
  // eslint-disable-next-line no-new-func
  const api = new Function(
    'window',
    'document',
    'self',
    '$list',
    `${focusBlock()}\nreturn { register: _tlmSettingsClosedRegister, dispose: _tlmSettingsClosedDispose,` +
      ' focusCard: _tlmSettingsFocusCard, pending: () => _tlmSettingsFocus };'
  )(window, document, self, $list) as FocusApi;
  api.register();
  mounted.push(api);
  return api;
}

function addCard(id: string, visible = true) {
  const card = document.createElement('div');
  card.className = 'device-card-centered';
  card.setAttribute('data-entity-id', id);
  (card as any).getClientRects = () => (visible ? [{}] : []);
  (card as any).scrollIntoView = vi.fn();
  list.appendChild(card);
  return card as HTMLElement & { scrollIntoView: ReturnType<typeof vi.fn> };
}

const close = (deviceId: string) => window.dispatchEvent(new CustomEvent(CLOSED, { detail: { deviceId } }));

beforeEach(() => {
  vi.useFakeTimers();
  mounted = [];
  delete (window as any).__myioTelemetrySettingsClosed;
  list = document.createElement('ul');
  document.body.appendChild(list);
});

afterEach(() => {
  for (const api of mounted) api.dispose();
  delete (window as any).__myioTelemetrySettingsClosed;
  document.body.innerHTML = '';
  document.getElementById('myio-settings-highlight-style')?.remove();
  vi.useRealTimers();
});

describe('TELEMETRY — scroll + destaque no fechamento do Settings (O-7)', () => {
  it('card já renderizado: rola até ele e destaca por ~2 s', () => {
    mount();
    const card = addCard('tb-1');
    close('tb-1');
    vi.advanceTimersByTime(300);
    expect(card.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(card.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    expect(card.classList.contains('myio-settings-highlight')).toBe(true);
    expect(document.getElementById('myio-settings-highlight-style')).not.toBeNull();
    vi.advanceTimersByTime(2000);
    expect(card.classList.contains('myio-settings-highlight')).toBe(false);
  });

  it('card só aparece no PRÓXIMO render (MAIN republica depois): foca ao fim do render', () => {
    const api = mount();
    close('tb-1');
    vi.advanceTimersByTime(300);
    expect(api.pending()).not.toBeNull(); // ainda não está aqui
    const card = addCard('tb-1');
    api.focusCard(); // o que o fim do renderList faz
    expect(card.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(api.pending()).toBeNull();
  });

  it('instância que não renderiza o card (outro grupo / filtrado) não rola nem destaca', () => {
    mount();
    const hidden = addCard('tb-1', false);
    close('tb-1');
    vi.advanceTimersByTime(300);
    expect(hidden.scrollIntoView).not.toHaveBeenCalled();
    expect(hidden.classList.contains('myio-settings-highlight')).toBe(false);
  });

  it('pedido expira em 5 s (render tardio não rola mais)', () => {
    const api = mount();
    close('tb-1');
    vi.advanceTimersByTime(5001);
    const card = addCard('tb-1');
    expect(api.focusCard()).toBe(false);
    expect(card.scrollIntoView).not.toHaveBeenCalled();
  });

  it('remount sem onDestroy (mesmo widget): um listener só — o card rola uma vez', () => {
    mount('w-1');
    mount('w-1'); // TB reavalia o script do mesmo widget
    const card = addCard('tb-1');
    close('tb-1');
    vi.advanceTimersByTime(300);
    expect(card.scrollIntoView).toHaveBeenCalledTimes(1);
    expect((window as any).__myioTelemetrySettingsClosed.size).toBe(1);
  });

  it('onDestroy remove o listener (e limpa o registro)', () => {
    const api = mount('w-1');
    api.dispose();
    const card = addCard('tb-1');
    close('tb-1');
    vi.advanceTimersByTime(300);
    expect(card.scrollIntoView).not.toHaveBeenCalled();
    expect((window as any).__myioTelemetrySettingsClosed.size).toBe(0);
  });

  it('fiação no controller: registro antes do 1º await do onInit, foco no fim do renderList, dispose no onDestroy', () => {
    const onInit = extractBlockAfter(SRC, 'self.onInit = async function');
    const lines = onInit.split('\n');
    const reg = lines.findIndex((l) => l.includes('_tlmSettingsClosedRegister()'));
    const firstAwait = lines.findIndex((l) => !l.trim().startsWith('//') && /\bawait\b/.test(l));
    expect(reg).toBeGreaterThan(0);
    expect(reg).toBeLessThan(firstAwait);
    const render = extractFunction(SRC, 'renderList');
    const focusAt = render.indexOf('if (_tlmSettingsFocus) _tlmSettingsFocusCard();');
    expect(focusAt).toBeGreaterThan(render.lastIndexOf('$ul.append(')); // depois dos cards no DOM
    expect(extractBlockAfter(SRC, 'self.onDestroy = function')).toContain('_tlmSettingsClosedDispose()');
  });
});

describe('TELEMETRY — indicador de anotações a partir do log_annotations publicado (AC-6)', () => {
  const tooltip = { show: vi.fn(), startDelayedHide: vi.fn() };
  let addAnnotationIndicator: (card: HTMLElement, entity: any) => HTMLElement | null;

  beforeEach(() => {
    tooltip.show.mockReset();
    const LogHelper = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
    // eslint-disable-next-line no-new-func
    addAnnotationIndicator = new Function(
      'document',
      'LogHelper',
      'injectBadgeStyles',
      'getInfoTooltip',
      `${extractFunction(SRC, 'buildAnnotationTypeTooltipContent')}\n${extractFunction(SRC, 'addAnnotationIndicator')}\n` +
        'return addAnnotationIndicator;'
    )(document, LogHelper, () => {}, () => tooltip);
  });

  const ann = (over: Record<string, unknown> = {}) => ({
    id: 'a1',
    type: 'observation',
    text: 'primeira nota',
    status: 'created',
    createdAt: '2026-12-01T10:00:00Z',
    createdBy: { name: 'Ana' },
    ...over,
  });
  const entity = (annotations: any[] | null) => ({
    labelOrName: 'LOJA 112',
    log_annotations: annotations === null ? null : { schemaVersion: 1, annotations },
  });

  it('primeira anotação → indicador aparece', () => {
    expect(addAnnotationIndicator(document.createElement('div'), entity(null))).toBeNull();
    const card = document.createElement('div');
    const badges = addAnnotationIndicator(card, entity([ann()]));
    expect(badges).not.toBeNull();
    expect(card.querySelectorAll('.annotation-type-badge')).toHaveLength(1);
  });

  it('arquivar a última → indicador some', () => {
    expect(addAnnotationIndicator(document.createElement('div'), entity([ann({ status: 'archived' })]))).toBeNull();
  });

  it('texto editado → o tooltip mostra o novo texto', () => {
    const card = document.createElement('div');
    addAnnotationIndicator(card, entity([ann({ text: 'texto editado' })]));
    card.querySelector('.annotation-type-badge')!.dispatchEvent(new Event('mouseenter'));
    expect(tooltip.show).toHaveBeenCalledTimes(1);
    expect(tooltip.show.mock.calls[0][1].content).toContain('texto editado');
    expect(tooltip.show.mock.calls[0][1].content).not.toContain('primeira nota');
  });

  it('documento string (JSON do TB) também funciona', () => {
    const card = document.createElement('div');
    const out = addAnnotationIndicator(card, {
      labelOrName: 'L',
      log_annotations: JSON.stringify({ annotations: [ann()] }),
    });
    expect(out).not.toBeNull();
  });
});

describe('TELEMETRY — pendente / "sem leitura" fora da soma do grupo (AC-13)', () => {
  it('recomputePercentages: pendente e "sem leitura" ficam com 0% e fora da soma', () => {
    // eslint-disable-next-line no-new-func
    const recompute = new Function(`${extractFunction(SRC, 'recomputePercentages')}\nreturn recomputePercentages;`)();
    const { visible, groupSum } = recompute([
      { id: 'a', value: 60 },
      { id: 'b', value: 40 },
      { id: 'p', value: 500, dataLoading: true },
      { id: 's', value: 0, noReading: true },
    ]);
    expect(groupSum).toBe(100);
    expect(visible.map((x: any) => [x.id, x.perc])).toEqual([
      ['a', 60],
      ['b', 40],
      ['p', 0],
      ['s', 0],
    ]);
  });

  it('projeção do item: noReading vem de _settingsNoReading da MAIN', () => {
    expect(SRC).toMatch(/noReading: !!item\._settingsNoReading/);
    expect(SRC).toMatch(/noReading: !!it\.noReading/);
  });
});
