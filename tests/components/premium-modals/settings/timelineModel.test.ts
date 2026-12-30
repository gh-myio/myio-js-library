// ED-1516: modelo puro da aba Timeline (mesma montagem da Timeline do device no gcdr-web).
import { describe, expect, it } from 'vitest';
import {
  applyFilters,
  buildTimelineEvents,
  dayLabel,
  facetCounts,
  formatTime,
  groupByDay,
  relativeTime,
  sortEvents,
  type TimelineEvent,
} from '../../../../src/components/premium-modals/settings/timeline/timelineModel';
import type { Annotation } from '../../../../src/components/premium-modals/settings/annotations/types';
import type { DeviceWorkOrder } from '../../../../src/components/premium-modals/settings/myio-ops/DeviceOpsTabs';

// Datas sempre no fuso local (o agrupamento é por dia local).
const at = (d: number, h = 10, m = 0, s = 0) => new Date(2026, 11, d, h, m, s).getTime();
const iso = (ms: number) => new Date(ms).toISOString();
const NOW = at(11, 15, 0, 0); // sexta-feira, 11/12/2026 15:00

const user = (id: string, name = '', email = '') => ({ id, name, email });

const ann = (over: Partial<Annotation> & { id: string; createdAt: string }): Annotation => ({
  version: 1,
  text: 'texto',
  type: 'observation',
  importance: 3,
  status: 'created',
  createdBy: user('u1', 'Ana', 'ana@x.com'),
  acknowledged: false,
  responses: [],
  history: [],
  ...over,
});

const wo = (over: Partial<DeviceWorkOrder> & { id: string }): DeviceWorkOrder => ({
  code: `OS-${over.id}`,
  type: 'MANUTENCAO',
  status: 'PLANEJADA',
  createdAt: iso(at(10)),
  updatedAt: iso(at(10)),
  ...over,
});

const kinds = (events: TimelineEvent[]) => events.map((e) => `${e.kind}:${e.id}`);

describe('buildTimelineEvents', () => {
  it('OS: marcador "criada" e, quando mudou mais de 60 s depois, "atualizada"', () => {
    const events = buildTimelineEvents({
      workOrders: [
        wo({ id: 'a', createdAt: iso(at(9, 8)), updatedAt: iso(at(9, 8, 0, 59)) }), // 59 s → só criada
        wo({ id: 'b', createdAt: iso(at(9, 8)), updatedAt: iso(at(9, 8, 1, 1)) }), // 61 s → criada + atualizada
        wo({ id: 'c', createdAt: iso(at(9, 8)), updatedAt: undefined }),
      ],
    });
    expect(kinds(events)).toEqual([
      'wo-created:wo-a-created',
      'wo-created:wo-b-created',
      'wo-updated:wo-b-updated',
      'wo-created:wo-c-created',
    ]);
    const updated = events.find((e) => e.kind === 'wo-updated')!;
    expect(updated.at).toBe(at(9, 8, 1, 1));
    expect(updated.itemLabel).toBe('OS atualizada');
    expect(updated.icon).toBe('refresh');
  });

  it('OS: título = código (ou #id), texto = título da OS, badges tipo + status', () => {
    const [e] = buildTimelineEvents({
      workOrders: [
        wo({
          id: '1234567890ab',
          code: null as any,
          title: 'Trocar medidor',
          type: 'INSTALACAO',
          status: 'FINALIZADA',
        }),
      ],
    });
    expect(e.title).toBe('#12345678');
    expect(e.text).toBe('Trocar medidor');
    expect(e.badges).toEqual([
      { label: 'Instalação', tone: 'blue' },
      { label: 'Finalizada', tone: 'green' },
    ]);
    expect(e.tone).toBe('green');
    expect(e.icon).toBe('sparkles');
  });

  it('anotações arquivadas ou excluídas ficam de fora', () => {
    const events = buildTimelineEvents({
      annotations: [
        ann({ id: 'ok', createdAt: iso(at(10)) }),
        ann({ id: 'arq', createdAt: iso(at(10)), status: 'archived' }),
        { ...ann({ id: 'del', createdAt: iso(at(10)) }), deletedAt: iso(at(10, 11)) } as any,
      ],
    });
    expect(kinds(events)).toEqual(['annotation:ann-ok']);
  });

  it('criação do device vira o marcador "Dispositivo criado"', () => {
    const events = buildTimelineEvents({ device: { label: 'OUTBACK TESTE', createdTime: at(1, 9) } });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: 'device-created',
      at: at(1, 9),
      itemLabel: 'Dispositivo criado',
      title: 'OUTBACK TESTE',
      tone: 'emerald',
      icon: 'device',
    });
  });

  it('sem createdTime não há marcador de criação', () => {
    expect(buildTimelineEvents({ device: { label: 'X', createdTime: null } })).toEqual([]);
  });
});

describe('tipo → ícone / cor / badge', () => {
  const one = (a: Partial<Annotation>) =>
    buildTimelineEvents({ annotations: [ann({ id: 'x', createdAt: iso(at(10)), ...a })] })[0];

  it('anotação system: ardósia, ícone CPU, badge "Sistema" e texto sem **', () => {
    const e = one({
      type: 'system',
      text: 'Etiqueta alterada de **A** para **B**',
      createdBy: user('svc', '', 'svc@x'),
    });
    expect(e.tone).toBe('slate');
    expect(e.icon).toBe('cpu');
    expect(e.badges).toEqual([{ label: 'Sistema', tone: 'slate' }]);
    expect(e.text).toBe('Etiqueta alterada de A para B');
    expect(e.title).toBe('svc@x');
    expect(e.itemLabel).toBe('Anotação');
  });

  it('anotação do orchestrator-devices: violeta', () => {
    const e = one({ type: 'system', createdBy: user('orchestrator-devices') });
    expect(e.tone).toBe('violet');
    expect(e.title).toBe('orchestrator-devices');
  });

  it('anotação de usuário: azul-céu, ícone de balão, badge do tipo, texto sem alterar **', () => {
    const e = one({ type: 'pending', text: 'ver **isso**' });
    expect(e.tone).toBe('sky');
    expect(e.icon).toBe('message');
    expect(e.badges).toEqual([{ label: 'Pendência', tone: 'gray' }]);
    expect(e.text).toBe('ver **isso**');
    expect(e.title).toBe('Ana');
  });

  it.each([
    ['PLANEJADA', 'gray'],
    ['EM_ANDAMENTO', 'blue'],
    ['INTERROMPIDA', 'red'],
    ['AGUARDANDO', 'amber'],
    ['REAGENDADA', 'amber'],
    ['FINALIZADA', 'green'],
    ['CANCELADA', 'red'],
    ['DESCONHECIDO', 'gray'],
  ])('OS %s → marcador %s', (status, tone) => {
    const [e] = buildTimelineEvents({ workOrders: [wo({ id: 'z', status })] });
    expect(e.tone).toBe(tone);
  });
});

describe('sortEvents', () => {
  const evs = buildTimelineEvents({
    device: { createdTime: at(1, 9) },
    workOrders: [wo({ id: 'w', createdAt: iso(at(10, 8)), updatedAt: iso(at(11, 9)) })],
    annotations: [
      ann({ id: 'n1', createdAt: iso(at(10, 12)) }),
      ann({ id: 'n2', createdAt: iso(at(11, 14)) }),
    ],
  });

  it('mais recentes primeiro (desc) e mais antigas primeiro (asc)', () => {
    expect(sortEvents(evs, 'desc').map((e) => e.id)).toEqual([
      'ann-n2',
      'wo-w-updated',
      'ann-n1',
      'wo-w-created',
      'device-created',
    ]);
    expect(sortEvents(evs, 'asc').map((e) => e.id)).toEqual([
      'device-created',
      'wo-w-created',
      'ann-n1',
      'wo-w-updated',
      'ann-n2',
    ]);
  });

  it('não muta a lista de entrada', () => {
    const before = evs.map((e) => e.id);
    sortEvents(evs, 'asc');
    expect(evs.map((e) => e.id)).toEqual(before);
  });
});

describe('groupByDay / dayLabel', () => {
  it('Hoje, Ontem e dia da semana por extenso com a primeira letra maiúscula', () => {
    expect(dayLabel(at(11, 0, 0, 1), NOW)).toBe('Hoje');
    expect(dayLabel(at(10, 23, 59, 59), NOW)).toBe('Ontem');
    expect(dayLabel(at(9, 12), NOW)).toBe('Quarta-feira, 09 de dezembro');
  });

  it('ano diferente do atual entra no rótulo', () => {
    expect(dayLabel(new Date(2025, 11, 9, 12).getTime(), NOW)).toMatch(
      /^Terça-feira, 09 de dezembro de 2025$/
    );
  });

  it('agrupa pelo dia local mantendo a ordem e contando eventos', () => {
    const evs = sortEvents(
      buildTimelineEvents({
        annotations: [
          ann({ id: 'a', createdAt: iso(at(11, 0, 0, 0)) }),
          ann({ id: 'b', createdAt: iso(at(10, 23, 59, 59)) }),
          ann({ id: 'c', createdAt: iso(at(9, 8)) }),
          ann({ id: 'd', createdAt: iso(at(9, 18)) }),
        ],
      }),
      'desc'
    );
    const groups = groupByDay(evs, NOW);
    expect(groups.map((g) => [g.label, g.countLabel, g.events.map((e) => e.id)])).toEqual([
      ['Hoje', '1 evento', ['ann-a']],
      ['Ontem', '1 evento', ['ann-b']],
      ['Quarta-feira, 09 de dezembro', '2 eventos', ['ann-d', 'ann-c']],
    ]);
  });
});

describe('applyFilters / facetCounts', () => {
  const orders = [
    wo({ id: '1', type: 'MANUTENCAO', status: 'PLANEJADA' }),
    wo({ id: '2', type: 'INSTALACAO', status: 'FINALIZADA' }),
    wo({ id: '3', type: 'MANUTENCAO', status: 'FINALIZADA' }),
  ];
  const evs = buildTimelineEvents({
    device: { createdTime: at(1) },
    workOrders: orders,
    annotations: [ann({ id: 'n', createdAt: iso(at(10)) })],
  });
  const ids = (f: Parameters<typeof applyFilters>[1]) =>
    applyFilters(evs, f)
      .map((e) => e.id)
      .sort();

  it('sem filtro: tudo', () => {
    expect(ids({ statuses: [], types: [], showAnnotations: true })).toHaveLength(5);
  });

  it('Status e Tipo filtram só as OSs (anotações e criação continuam)', () => {
    expect(ids({ statuses: ['FINALIZADA'], types: [], showAnnotations: true })).toEqual(
      ['ann-n', 'device-created', 'wo-2-created', 'wo-3-created'].sort()
    );
    expect(ids({ statuses: ['FINALIZADA'], types: ['MANUTENCAO'], showAnnotations: true })).toEqual(
      ['ann-n', 'device-created', 'wo-3-created'].sort()
    );
  });

  it('checkbox Anotações desligado esconde só as anotações', () => {
    expect(ids({ statuses: [], types: [], showAnnotations: false })).toEqual(
      ['device-created', 'wo-1-created', 'wo-2-created', 'wo-3-created'].sort()
    );
  });

  it('contagens por status e tipo na ordem canônica', () => {
    expect(facetCounts(orders)).toEqual({
      statuses: [
        { value: 'PLANEJADA', label: 'Planejada', count: 1 },
        { value: 'FINALIZADA', label: 'Finalizada', count: 2 },
      ],
      types: [
        { value: 'INSTALACAO', label: 'Instalação', count: 1 },
        { value: 'MANUTENCAO', label: 'Manutenção', count: 2 },
      ],
    });
  });
});

describe('formatação de hora', () => {
  it('HH:mm:ss', () => {
    expect(formatTime(at(9, 8, 5, 3))).toBe('08:05:03');
  });

  it.each([
    [NOW - 30_000, 'há menos de 1 minuto'],
    [NOW - 14 * 60_000, 'há 14 minutos'],
    [NOW - 3 * 3_600_000, 'há 3 horas'],
    [NOW - 2 * 86_400_000, 'há 2 dias'],
    [NOW + 5 * 86_400_000, 'em 5 dias'],
  ])('relativeTime(%s) = %s', (ms, expected) => {
    expect(relativeTime(ms, NOW)).toBe(expected);
  });
});
