/* Showcase main-view-shopping-5.4.0 — dados FICTÍCIOS.
 *
 * Tudo aqui é inventado e determinístico (gerador com seed fixa): nomes genéricos, UUIDs
 * sintéticos, e-mails @example.com, chaves `mock-…`. Nenhum dado de cliente real.
 * Consumido pelo mock-server.js (window.ShowcaseMockData).
 */
(function (global) {
  'use strict';

  // ── ids sintéticos ────────────────────────────────────────────────────────
  const hexId = (prefix, n) => `${prefix}-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const IDS = {
    gcdrTenant: 'aaaaaaaa-0000-4000-8000-000000000001',
    gcdrCustomer: 'cccccccc-0000-4000-8000-000000000001',
    tbCustomer: 'c0000000-0000-4000-8000-000000000001',
    tbTenant: 'a0000000-0000-4000-8000-000000000001',
    ingestionCustomer: '1c000000-0000-4000-8000-000000000001',
    centrals: ['9e000000-0000-4000-8000-000000000001', '9e000000-0000-4000-8000-000000000002'],
  };
  const CUSTOMER_NAME = 'Shopping Demonstração';

  // ── PRNG determinístico (mulberry32) ──────────────────────────────────────
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // ── devices ───────────────────────────────────────────────────────────────
  // [domínio, deviceProfile, rótulo, prefixo do identifier, quantidade, valor-base, variação]
  // valor-base: total mensal (medidas acumuladas) ou leitura típica (instantâneas).
  const DEVICE_SPECS = [
    ['energy', 'ENTRADA', 'Entrada Geral', 'ENT', 1, 182000, 0.02],
    ['energy', 'RELOGIO', 'Relógio', 'REL', 1, 96000, 0.02],
    ['energy', 'SUBESTACAO', 'Subestação', 'SUB', 1, 54000, 0.02],
    ['energy', 'CHILLER', 'Chiller', 'CHL', 3, 38000, 0.15],
    ['energy', 'FANCOIL', 'Fancoil', 'FCL', 2, 9000, 0.2],
    ['energy', 'BOMBA', 'Bomba', 'BMB', 1, 6000, 0.1],
    ['energy', 'ELEVADOR', 'Elevador', 'ELV', 2, 4200, 0.1],
    ['energy', 'ESCADA_ROLANTE', 'Escada Rolante', 'ESC', 1, 3100, 0.1],
    ['energy', '3F_MEDIDOR', 'Loja', 'LOJA', 12, 8200, 0.45],
    ['water', 'HIDROMETRO_ENTRADA', 'Hidrômetro Entrada', 'HID-ENT', 2, 3400, 0.2],
    ['water', 'BANHEIROS', 'Hidrômetro Banheiro', 'HID-BAN', 3, 420, 0.25],
    ['water', 'HIDROMETRO_ADMINISTRACAO', 'Hidrômetro Administração', 'HID-ADM', 2, 180, 0.2],
    ['water', 'HIDROMETRO', 'Hidrômetro Loja', 'HID-LOJA', 8, 210, 0.6],
    ['temperature', 'TERMOSTATO', 'Termostato Corredor', 'TMP-INT', 6, 22.5, 0.08],
    ['temperature', 'TERMOSTATO_EXTERNAL', 'Termostato Externo', 'TMP-EXT', 2, 30.5, 0.06],
    ['temperature', 'TERMOSTATO_AREA_TECNICA', 'Termostato Casa de Máquinas', 'TMP-TEC', 2, 27, 0.08],
    // Fora da taxonomia (exercitam o indicador do header) — profiles que a árvore não conhece.
    ['', 'MEDIDOR_LEGADO', 'Medidor Legado', 'LEG', 2, 0, 0],
    ['', 'SENSOR_NAO_CADASTRADO', 'Sensor sem Cadastro', 'SNC', 1, 0, 0],
  ];

  function buildDevices(options) {
    const includeUnknown = !options || options.includeUnknown !== false;
    const rand = rng(540);
    const devices = [];
    let n = 0;
    for (const [domain, profile, label, idPrefix, count, base, spread] of DEVICE_SPECS) {
      if (!domain && !includeUnknown) continue;
      for (let i = 1; i <= count; i++) {
        n++;
        const seq = String(i).padStart(2, '0');
        const name = count > 1 || profile === '3F_MEDIDOR' ? `${label} ${seq}` : `${label} 01`;
        // Estados variados e estáveis: ~1 em 7 offline, alguns sem informação de conectividade.
        const roll = rand();
        const connectivityStatus = roll < 0.14 ? 'offline' : roll < 0.2 ? '' : 'online';
        const statusRoll = rand();
        const status = statusRoll < 0.06 ? 'INACTIVE' : statusRoll < 0.1 ? undefined : 'ACTIVE';
        const factor = 1 + (rand() * 2 - 1) * spread;
        devices.push({
          id: hexId('d0000000', n), // GCDR device id (chave dos alarmes)
          name,
          label: name,
          displayName: name,
          deviceProfile: profile,
          identifier: `${idPrefix}-${seq}`,
          slaveId: n,
          centralId: IDS.centrals[n % 2],
          customerId: IDS.gcdrCustomer,
          ingestionId: hexId('1d000000', n),
          connectivityStatus,
          status,
          metadata: { tbId: hexId('b0000000', n) },
          // Só para o mock (o dashboard ignora): domínio de origem e valor-base da medição.
          _mock: { domain, base: Math.round(base * factor * 100) / 100 },
        });
      }
    }
    return devices;
  }

  // ── valores (Data API) ────────────────────────────────────────────────────
  const DAY = 86400000;
  /** Total do período para um medidor acumulado: proporcional aos dias, com variação estável. */
  function periodTotal(device, startISO, endISO) {
    const start = Date.parse(startISO) || Date.now() - 30 * DAY;
    const end = Date.parse(endISO) || Date.now();
    const days = Math.max((end - start) / DAY, 1 / 24);
    const wobble = 0.9 + (hash(device.id + String(Math.floor(start / DAY))) % 200) / 1000; // 0.9–1.1
    return Math.round(device._mock.base * (days / 30) * wobble * 100) / 100;
  }
  /** Série por device: acumulado por intervalo, ou leitura instantânea (senoide diária + ruído). */
  function deviceSeries(device, startISO, endISO, granularity, instant) {
    const stepMs = granularity === '1h' ? 3600000 : granularity === '15m' ? 900000 : DAY;
    const end = Date.parse(endISO) || Date.now();
    let start = Date.parse(startISO) || end - 7 * DAY;
    if ((end - start) / stepMs > 800) start = end - 800 * stepMs; // teto de pontos
    const rand = rng(hash(device.id + granularity));
    const points = [];
    for (let t = start; t <= end; t += stepMs) {
      const hour = new Date(t).getHours();
      let value;
      if (instant) {
        value = device._mock.base + 1.8 * Math.sin(((hour - 9) / 24) * 2 * Math.PI) + (rand() - 0.5) * 0.6;
        value = Math.round(value * 10) / 10;
      } else {
        const perStep = (device._mock.base / 30) * (stepMs / DAY);
        const daily = stepMs < DAY ? 0.6 + 0.8 * Math.max(0, Math.sin(((hour - 6) / 24) * 2 * Math.PI)) : 1;
        value = Math.round(perStep * daily * (0.85 + rand() * 0.3) * 100) / 100;
      }
      points.push({ timestamp: new Date(t).toISOString(), value });
    }
    return points;
  }

  // ── alarmes (Alarms API) ──────────────────────────────────────────────────
  function buildAlarms(devices) {
    const now = Date.now();
    const byIdent = (ident) => devices.find((d) => d.identifier === ident);
    const spec = [
      ['CHL-02', 'Consumo acima do limite', 'consumption_high', 'CRITICAL', 'OPEN', 3, 812.4],
      ['CHL-03', 'Fator de potência baixo', 'power_factor_low', 'HIGH', 'OPEN', 9, 0.81],
      ['LOJA-04', 'Consumo fora do horário', 'consumption_off_hours', 'MEDIUM', 'ACK', 26, 14.2],
      ['LOJA-09', 'Consumo acima do limite', 'consumption_high', 'HIGH', 'ESCALATED', 50, 96.7],
      ['ELV-01', 'Sobrecorrente', 'overcurrent', 'MEDIUM', 'OPEN', 5, 41.3],
      ['HID-BAN-02', 'Vazamento suspeito', 'leak_suspected', 'HIGH', 'OPEN', 12, 3.4],
      ['HID-LOJA-05', 'Consumo contínuo noturno', 'night_flow', 'LOW', 'SNOOZED', 70, 0.6],
      ['TMP-INT-03', 'Temperatura acima do ideal', 'temperature_high', 'MEDIUM', 'OPEN', 2, 27.9],
      ['TMP-TEC-01', 'Temperatura acima do ideal', 'temperature_high', 'CRITICAL', 'OPEN', 1, 33.2],
      // Conectividade: só conta quando "mostrar alarmes offline" está ligado.
      ['LOJA-07', 'Dispositivo offline', 'connectivity', 'LOW', 'OPEN', 30, null],
    ];
    const alarms = [];
    spec.forEach(([ident, title, alarmType, severity, state, hoursAgo, value], i) => {
      const dev = byIdent(ident);
      if (!dev) return;
      alarms.push({
        id: hexId('a1000000', i + 1),
        title,
        alarmType,
        severity,
        state,
        tenantId: IDS.gcdrTenant,
        customerId: IDS.gcdrCustomer,
        centralId: dev.centralId,
        deviceId: dev.id,
        deviceName: dev.name,
        deviceType: dev.deviceProfile,
        description: `${title} em ${dev.name} (dado fictício da showcase).`,
        fingerprint: `mock-fp-${i + 1}`,
        metadata: { value, ruleId: hexId('a2000000', (i % 4) + 1), isInternalSupportRule: false },
        raisedAt: new Date(now - hoursAgo * 3600000).toISOString(),
        lastUpdatedAt: new Date(now - Math.max(hoursAgo - 1, 0) * 3600000).toISOString(),
        acknowledgedAt: state === 'ACK' ? new Date(now - 20 * 3600000).toISOString() : undefined,
        acknowledgedBy: state === 'ACK' ? 'admin@example.com' : undefined,
        dispatchCount: (i % 5) + 1,
      });
    });
    // Alarme de um device que NÃO está neste dashboard (deve ser filtrado pelas telas).
    alarms.push({
      id: hexId('a1000000', 90),
      title: 'Consumo acima do limite',
      alarmType: 'consumption_high',
      severity: 'LOW',
      state: 'OPEN',
      tenantId: IDS.gcdrTenant,
      customerId: IDS.gcdrCustomer,
      deviceId: hexId('d9000000', 1),
      deviceName: 'Device de outro dashboard',
      deviceType: '3F_MEDIDOR',
      description: 'Device fora deste dashboard (dado fictício).',
      fingerprint: 'mock-fp-90',
      metadata: { value: 1, isInternalSupportRule: false },
      raisedAt: new Date(now - 8 * 3600000).toISOString(),
      lastUpdatedAt: new Date(now - 7 * 3600000).toISOString(),
      dispatchCount: 1,
    });
    // Regra interna de suporte: só volta quando a consulta pede isInternalSupportRule=true.
    const support = byIdent('SUB-01');
    if (support) {
      alarms.push({
        id: hexId('a1000000', 91),
        title: 'Verificação interna de telemetria',
        alarmType: 'internal_support',
        severity: 'INFO',
        state: 'OPEN',
        tenantId: IDS.gcdrTenant,
        customerId: IDS.gcdrCustomer,
        centralId: support.centralId,
        deviceId: support.id,
        deviceName: support.name,
        deviceType: support.deviceProfile,
        description: 'Regra interna de suporte (dado fictício).',
        fingerprint: 'mock-fp-91',
        metadata: { value: null, isInternalSupportRule: true },
        raisedAt: new Date(now - 4 * 3600000).toISOString(),
        lastUpdatedAt: new Date(now - 4 * 3600000).toISOString(),
        dispatchCount: 1,
      });
    }
    return alarms;
  }

  // ── chamados (formato da API de tickets que o TicketServiceOrchestrator consome) ──
  function buildTickets() {
    const now = Date.now();
    const t = (id, ident, subject, status, priority, daysAgo) => ({
      id,
      subject,
      description_text: `${subject} — chamado fictício da showcase.`,
      description: `<div>${subject} — chamado fictício da showcase.</div>`,
      status, // 2 aberto · 3 pendente · 6 aguardando
      priority,
      source: 2,
      type: 'Incidente',
      created_at: new Date(now - daysAgo * DAY).toISOString(),
      updated_at: new Date(now - Math.max(daysAgo - 1, 0) * DAY).toISOString(),
      requester_id: 1000 + id,
      requester: { id: 1000 + id, name: 'Operação Demonstração', email: 'operacao@example.com' },
      custom_fields: { cf_device_identifier: ident, cf_ticket_type: 'manutencao', cf_motivo: 'Outros' },
      tags: ['showcase'],
    });
    return [
      t(5401, 'CHL-02', 'Chiller 02 com consumo acima do esperado', 2, 3, 2),
      t(5402, 'LOJA-04', 'Loja 04 — revisar medição fora do horário', 3, 2, 6),
      t(5403, 'HID-BAN-02', 'Hidrômetro Banheiro 02 — possível vazamento', 2, 3, 1),
      t(5404, 'TMP-TEC-01', 'Casa de Máquinas 01 acima da temperatura ideal', 6, 2, 4),
    ];
  }

  // ── anotações (atributo SERVER_SCOPE `log_annotations` de cada device) ──────
  function buildAnnotations(devices) {
    const now = Date.now();
    const author = { id: 'u0000000-0000-4000-8000-000000000002', email: 'admin@example.com', name: 'Admin Demonstração' };
    const byIdent = (ident) => devices.find((d) => d.identifier === ident);
    const make = (n, text, type, importance, status, daysAgo, dueInDays) => {
      const createdAt = new Date(now - daysAgo * DAY).toISOString();
      return {
        id: hexId('a7000000', n),
        version: 1,
        text,
        type,
        importance,
        status,
        createdAt,
        dueDate: dueInDays == null ? undefined : new Date(now + dueInDays * DAY).toISOString(),
        createdBy: author,
        acknowledged: false,
        responses: [],
        history: [
          { timestamp: createdAt, userId: author.id, userName: author.name, userEmail: author.email, action: 'created' },
        ],
      };
    };
    const spec = [
      ['CHL-02', [make(1, 'Compressor em observação após manutenção.', 'maintenance', 4, 'created', 3)]],
      ['LOJA-04', [make(2, 'Confirmar horário de funcionamento com o lojista.', 'pending', 3, 'created', 9, -2)]], // vencida
      ['LOJA-09', [make(3, 'Loja em reforma — consumo atípico esperado.', 'observation', 2, 'created', 14)]],
      [
        'HID-BAN-02',
        [
          make(4, 'Verificar boia da caixa acoplada.', 'pending', 4, 'created', 1, 5),
          make(5, 'Troca de registro concluída.', 'activity', 1, 'archived', 40),
        ],
      ],
      ['TMP-INT-03', [make(6, 'Sensor reposicionado longe da saída de ar.', 'activity', 2, 'created', 6)]],
    ];
    const map = {};
    for (const [ident, annotations] of spec) {
      const dev = byIdent(ident);
      if (dev) map[dev.metadata.tbId] = { annotations };
    }
    return map;
  }

  // ── usuários (perfis do cockpit) ──────────────────────────────────────────
  // O controller liga o modo SuperAdmin pelo domínio do e-mail; o perfil abaixo usa um endereço
  // de showcase nesse domínio (mesmo da showcase antiga) — não é o e-mail de ninguém.
  const USERS = {
    superadmin: {
      label: 'SuperAdmin',
      id: 'u0000000-0000-4000-8000-000000000001',
      email: 'showcase@myio.com.br',
      firstName: 'Showcase',
      lastName: 'SuperAdmin',
      authority: 'TENANT_ADMIN',
      restrictView: null,
    },
    admin: {
      label: 'Admin do customer',
      id: 'u0000000-0000-4000-8000-000000000002',
      email: 'admin@example.com',
      firstName: 'Admin',
      lastName: 'Demonstração',
      authority: 'CUSTOMER_USER',
      restrictView: null,
    },
    restricted: {
      label: 'Usuário comum (restrict_view)',
      id: 'u0000000-0000-4000-8000-000000000003',
      email: 'operador@example.com',
      firstName: 'Operador',
      lastName: 'Demonstração',
      authority: 'CUSTOMER_USER',
      // RFC-0233: só `false` restringe. Esconde as abas Água e Alarmes, Relatórios e o botão de chamados.
      restrictView: {
        menu: { water: false, alarms: false, reports: false },
        header: { tickets: false },
      },
    },
  };

  function tbUser(profileKey) {
    const u = USERS[profileKey] || USERS.superadmin;
    return {
      id: { entityType: 'USER', id: u.id },
      tenantId: { entityType: 'TENANT', id: IDS.tbTenant },
      customerId: { entityType: 'CUSTOMER', id: IDS.tbCustomer },
      email: u.email,
      name: u.email,
      authority: u.authority,
      firstName: u.firstName,
      lastName: u.lastName,
      customerTitle: CUSTOMER_NAME,
    };
  }

  /** Atributos SERVER_SCOPE do customer no ThingsBoard (o controller lê as credenciais daqui). */
  function customerServerScope() {
    return {
      clientId: 'mock-client-id',
      clientSecret: 'mock-client-secret',
      customerId: IDS.ingestionCustomer, // id do customer na ingestão
      gcdrCustomerId: IDS.gcdrCustomer,
      gcdrTenantId: IDS.gcdrTenant,
      gcdrApiKey: 'mock-gcdr-api-key',
      showOfflineAlarms: false,
      alarmNotificationsEnabled: true,
      isInternalSupportRule: false,
      tickets_enabled: true,
      tickets_only_to_myio: false,
      minTemperature: 20,
      maxTemperature: 25,
    };
  }

  /** JWT de mentira (formato header.payload.assinatura) — nunca aceito por servidor nenhum. */
  function mockJwt(profileKey) {
    const u = USERS[profileKey] || USERS.superadmin;
    const b64 = (obj) =>
      btoa(JSON.stringify(obj)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    const payload = {
      sub: u.email,
      userId: u.id,
      scopes: [u.authority],
      tenantId: IDS.tbTenant,
      customerId: IDS.tbCustomer,
      mock: true,
      exp: 4102444800, // 2100-01-01
    };
    return `${b64({ alg: 'none', typ: 'JWT' })}.${b64(payload)}.mock-signature`;
  }

  global.ShowcaseMockData = {
    IDS,
    CUSTOMER_NAME,
    USERS,
    DEVICE_SPECS,
    rng,
    hash,
    hexId,
    buildDevices,
    buildAlarms,
    buildTickets,
    buildAnnotations,
    periodTotal,
    deviceSeries,
    tbUser,
    customerServerScope,
    mockJwt,
  };
})(window);
