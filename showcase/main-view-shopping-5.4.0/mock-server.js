/* Showcase main-view-shopping-5.4.0 — camada de mock de rede.
 *
 * Instalada ANTES da lib e do controller. Intercepta window.fetch, XMLHttpRequest (jQuery),
 * sendBeacon, WebSocket e EventSource:
 *   - mesma origem (arquivos da showcase/lib)  → passa direto;
 *   - host mock (`*.mock.invalid`)             → respondido aqui, em memória, com latência simulada;
 *   - qualquer outro host                      → BLOQUEADO e registrado (zero chamada real).
 * Imagens de hosts externos embutidas na lib são trocadas por um placeholder local; o que escapar
 * é barrado pela Content-Security-Policy do index.html e também registrado.
 *
 * Depende de window.ShowcaseMockData (mocks/mock-data.js). Expõe window.ShowcaseMockServer.
 */
(function (global) {
  'use strict';

  const D = global.ShowcaseMockData;
  const HERE = (document.currentScript && document.currentScript.src) || location.href;
  const TREE_URL = new URL('./mocks/classification-tree.json', HERE).toString();

  const HOSTS = {
    tb: 'tb.mock.invalid',
    gcdr: 'gcdr.mock.invalid',
    alarms: 'alarms.mock.invalid',
    data: 'data.mock.invalid',
    charts: 'charts.mock.invalid',
    freshdesk: 'freshdesk.mock.invalid',
    // Único host "de verdade" na lista: a lib consulta a versão publicada num endereço fixo
    // (LibraryVersionChecker, rodapé do menu). É respondido aqui em memória — a requisição não sai.
    npm: 'registry.npmjs.org',
  };
  // CDNs que a página pode carregar (as mesmas da showcase antiga + as que a lib carrega sob demanda).
  const ALLOWED_ASSET_HOSTS = [
    'fonts.googleapis.com',
    'fonts.gstatic.com',
    'code.jquery.com',
    'cdn.jsdelivr.net',
    'cdnjs.cloudflare.com',
  ];

  // ── cenário (cockpit) ─────────────────────────────────────────────────────
  const config = {
    latencyMs: 250,
    profile: 'superadmin',
    includeUnknown: true,
    /** Códigos de domínio cujas chamadas de valores (Data API) falham com 503. */
    failDomains: [],
    /** Códigos de domínio cujas chamadas de valores demoram `slowExtraMs` a mais. */
    slowDomains: [],
    slowExtraMs: 4000,
  };

  const stats = { mocked: 0, passthrough: 0, unhandled: [], blocked: [], assetsRewritten: 0, byHost: {}, requests: [] };
  let logger = null;
  const pendingLogs = [];
  function log(kind, msg) {
    if (logger) logger(kind, msg);
    else pendingLogs.push([kind, msg]);
  }

  // ── estado em memória ─────────────────────────────────────────────────────
  const state = {};
  let treePromise = null;
  const realFetch = global.fetch.bind(global);

  function reset() {
    state.devices = D.buildDevices({ includeUnknown: config.includeUnknown });
    state.alarms = D.buildAlarms(state.devices);
    state.tickets = D.buildTickets();
    state.ticketNotes = {};
    state.customerAttrs = D.customerServerScope();
    state.userAttrs = {};
    for (const u of Object.values(D.USERS)) {
      state.userAttrs[u.id] = u.restrictView ? { restrict_view: u.restrictView } : {};
    }
    state.deviceAttrs = {};
    const annotations = D.buildAnnotations(state.devices);
    for (const dev of state.devices) {
      const tbId = dev.metadata.tbId;
      state.deviceAttrs[tbId] = { identifier: dev.identifier, gcdrDeviceId: dev.id, ingestionId: dev.ingestionId };
      if (annotations[tbId]) state.deviceAttrs[tbId].log_annotations = annotations[tbId];
    }
    state.writes = []; // toda gravação que os modais fizeram (só em memória)
  }
  function loadTree() {
    if (!treePromise) {
      treePromise = realFetch(TREE_URL + '?v=' + Date.now()).then((r) => {
        if (!r.ok) throw new Error('classification-tree.json HTTP ' + r.status);
        return r.json();
      });
    }
    return treePromise;
  }

  // ── helpers de resposta ───────────────────────────────────────────────────
  const json = (body, status) => ({ status: status || 200, body });
  const empty = (status) => ({ status: status || 200, body: null });
  const kvList = (obj, keys) =>
    Object.entries(obj || {})
      .filter(([k]) => !keys || keys.includes(k))
      .map(([key, value]) => ({ key, value, lastUpdateTs: Date.now() }));
  const pageOf = (items) => ({ data: items, totalPages: 1, totalElements: items.length, hasNext: false });
  const deviceByTbId = (id) => state.devices.find((d) => d.metadata.tbId === id);
  const deviceByIngestion = (id) => state.devices.find((d) => d.ingestionId === id);

  function tbDeviceInfo(dev) {
    return {
      id: { entityType: 'DEVICE', id: dev.metadata.tbId },
      name: dev.name,
      label: dev.label,
      type: dev.deviceProfile,
      deviceProfileName: dev.deviceProfile,
      customerId: { entityType: 'CUSTOMER', id: D.IDS.tbCustomer },
      customerTitle: D.CUSTOMER_NAME,
      active: dev.connectivityStatus === 'online',
    };
  }

  function summarizeAlarms(list) {
    const count = (key) =>
      list.reduce((acc, a) => {
        acc[a[key]] = (acc[a[key]] || 0) + 1;
        return acc;
      }, {});
    return { total: list.length, byState: count('state'), bySeverity: count('severity'), byAlarmType: count('alarmType') };
  }
  function batchResult(ids, mutate) {
    const succeeded = [];
    const failed = [];
    for (const id of ids || []) {
      const alarm = state.alarms.find((a) => a.id === id);
      if (alarm) {
        mutate(alarm);
        alarm.lastUpdatedAt = new Date().toISOString();
        succeeded.push(id);
      } else failed.push({ alarmId: id, error: 'alarme não encontrado (mock)' });
    }
    return json({ data: { succeeded, failed, successCount: succeeded.length, failureCount: failed.length } });
  }
  const ALARM_ACTIONS = {
    ack: (a, b) => {
      a.state = 'ACK';
      a.acknowledgedAt = new Date().toISOString();
      a.acknowledgedBy = b.acknowledgedBy || '';
    },
    silence: (a) => {
      a.state = 'SNOOZED';
      a.silencedUntil = new Date(Date.now() + 3600000).toISOString();
    },
    escalate: (a, b) => {
      a.state = 'ESCALATED';
      a.escalatedAt = new Date().toISOString();
      a.escalatedBy = b.escalatedBy || '';
    },
    close: (a, b) => {
      a.state = 'CLOSED';
      a.closedAt = new Date().toISOString();
      a.closedBy = b.closedBy || '';
      a.resolution = b.resolution || '';
    },
  };

  // ── rotas ─────────────────────────────────────────────────────────────────
  // [método, host, regex do pathname, handler(ctx)] — ctx: { m, q, body, url, method }
  const routes = [];
  const route = (method, host, re, handler) => routes.push({ method, host, re, handler });

  // ThingsBoard ---------------------------------------------------------------
  route('GET', 'tb', /^\/api\/auth\/user$/, () => json(D.tbUser(config.profile)));
  route('POST', 'tb', /^\/api\/auth\/(logout|token)$/, (c) =>
    c.m[1] === 'token' ? json({ token: D.mockJwt(config.profile), refreshToken: 'mock-refresh-token' }) : empty()
  );
  route('GET', 'tb', /^\/api\/user\/([^/]+)$/, () => json(D.tbUser(config.profile)));
  route('GET', 'tb', /^\/api\/customer\/([^/]+)$/, (c) =>
    json({ id: { entityType: 'CUSTOMER', id: c.m[1] }, title: D.CUSTOMER_NAME, name: D.CUSTOMER_NAME })
  );
  route('GET', 'tb', /^\/api\/customer\/([^/]+)\/deviceInfos$/, () => json(pageOf(state.devices.map(tbDeviceInfo))));
  route('GET', 'tb', /^\/api\/customer\/([^/]+)\/devices$/, () => json(pageOf(state.devices.map(tbDeviceInfo))));
  route('GET', 'tb', /^\/api\/customer\/([^/]+)\/users$/, () =>
    json(pageOf(Object.keys(D.USERS).map((k) => D.tbUser(k))))
  );
  route('GET', 'tb', /^\/api\/device(?:\/info)?\/([^/]+)$/, (c) => {
    const dev = deviceByTbId(c.m[1]);
    return dev ? json(tbDeviceInfo(dev)) : json({ message: 'device não encontrado (mock)' }, 404);
  });
  // atributos: leitura (CUSTOMER / USER / DEVICE)
  route('GET', 'tb', /^\/api\/plugins\/telemetry\/(CUSTOMER|USER|DEVICE)\/([^/]+)\/values\/attributes(?:\/([A-Z_]+))?$/, (c) => {
    const keys = c.q.get('keys') ? c.q.get('keys').split(',').filter(Boolean) : null;
    const store =
      c.m[1] === 'CUSTOMER' ? state.customerAttrs : c.m[1] === 'USER' ? state.userAttrs[c.m[2]] : state.deviceAttrs[c.m[2]];
    return json(kvList(store, keys));
  });
  route('GET', 'tb', /^\/api\/plugins\/telemetry\/(CUSTOMER|USER|DEVICE)\/([^/]+)\/keys\/(attributes|timeseries)/, (c) => {
    if (c.m[3] === 'timeseries') return json(['consumption', 'power', 'temperature', 'water_level', 'water_percentage']);
    const store =
      c.m[1] === 'CUSTOMER' ? state.customerAttrs : c.m[1] === 'USER' ? state.userAttrs[c.m[2]] : state.deviceAttrs[c.m[2]];
    return json(Object.keys(store || {}));
  });
  // atributos: gravação (só em memória) — POST .../attributes/SCOPE, .../SCOPE, e DELETE ?keys=
  route('POST', 'tb', /^\/api\/plugins\/telemetry\/(CUSTOMER|USER|DEVICE)\/([^/]+)\/(?:attributes\/)?([A-Z_]+)$/, (c) => {
    const [, type, id] = c.m;
    const patch = c.body && typeof c.body === 'object' ? c.body : {};
    if (type === 'CUSTOMER') Object.assign(state.customerAttrs, patch);
    else if (type === 'USER') state.userAttrs[id] = Object.assign(state.userAttrs[id] || {}, patch);
    else state.deviceAttrs[id] = Object.assign(state.deviceAttrs[id] || {}, patch);
    state.writes.push({ at: Date.now(), target: `${type}/${id}`, keys: Object.keys(patch) });
    log('info', `[mock] gravação em memória ${type} ${id.slice(0, 8)}… · ${Object.keys(patch).join(', ') || '(vazio)'}`);
    return empty();
  });
  route('DELETE', 'tb', /^\/api\/plugins\/telemetry\/(CUSTOMER|USER|DEVICE)\/([^/]+)\/([A-Z_]+)$/, (c) => {
    const [, type, id] = c.m;
    const keys = (c.q.get('keys') || '').split(',').filter(Boolean);
    const store = type === 'CUSTOMER' ? state.customerAttrs : type === 'USER' ? state.userAttrs[id] : state.deviceAttrs[id];
    for (const k of keys) if (store) delete store[k];
    state.writes.push({ at: Date.now(), target: `${type}/${id}`, deleted: keys });
    return empty();
  });
  // telemetria (séries dos modais de device)
  route('GET', 'tb', /^\/api\/plugins\/telemetry\/DEVICE\/([^/]+)\/values\/timeseries$/, (c) => {
    const dev = deviceByTbId(c.m[1]);
    const keys = (c.q.get('keys') || 'consumption').split(',').filter(Boolean);
    const out = {};
    if (!dev) return json(out);
    const endTs = Number(c.q.get('endTs')) || Date.now();
    const startTs = Number(c.q.get('startTs')) || 0;
    const instant = dev._mock.domain === 'temperature';
    for (const key of keys) {
      if (!startTs) {
        // "último valor": um ponto só
        const last = D.deviceSeries(dev, new Date(endTs - 3600000).toISOString(), new Date(endTs).toISOString(), '1h', instant).pop();
        out[key] = last ? [{ ts: Date.parse(last.timestamp), value: String(last.value) }] : [];
      } else {
        const interval = Number(c.q.get('interval')) || 3600000;
        const gran = interval >= 86400000 ? '1d' : interval >= 3600000 ? '1h' : '15m';
        out[key] = D.deviceSeries(dev, new Date(startTs).toISOString(), new Date(endTs).toISOString(), gran, instant)
          .map((p) => ({ ts: Date.parse(p.timestamp), value: String(p.value) }))
          .reverse();
      }
    }
    return json(out);
  });

  // GCDR ----------------------------------------------------------------------
  route('GET', 'gcdr', /\/entities\/resolve$/, async () => json(stripComment(await loadTree())));
  route('GET', 'gcdr', /\/entities$/, async () => json({ success: true, data: { items: (await loadTree()).data.roots } }));
  route('GET', 'gcdr', /\/devices$/, (c) => {
    const limit = Math.max(1, Number(c.q.get('limit')) || 100);
    const offset = Math.max(0, Number(c.q.get('offset')) || 0);
    const all = state.devices.map(publicDevice);
    const items = all.slice(offset, offset + limit);
    return json({
      success: true,
      data: { items, pagination: { total: all.length, limit, offset, hasMore: offset + limit < all.length } },
    });
  });
  route('GET', 'gcdr', /\/devices\/([^/]+)$/, (c) => {
    const dev = state.devices.find((d) => d.id === c.m[1]);
    return dev ? json({ success: true, data: publicDevice(dev) }) : json({ success: false, error: 'not found (mock)' }, 404);
  });
  route('GET', 'gcdr', /\/customers\/([^/]+)$/, (c) =>
    json({
      success: true,
      data: {
        id: c.m[1],
        name: D.CUSTOMER_NAME,
        metadata: { ingestionId: D.IDS.ingestionCustomer, client_id: 'mock-client-id', client_secret: 'mock-client-secret' },
      },
    })
  );
  // RBAC (RFC-0199): usuário sem cadastro/assignments no GCDR — o MyIOAuthContext fica pronto
  // sem papéis (SuperAdmin/tenant admin nem chegam a consultar).
  route('GET', 'gcdr', /\/users$/, () => json({ success: true, data: { items: [] } }));
  route('GET', 'gcdr', /\/authorization\/users\/([^/]+)\/assignments$/, () => json({ assignments: [] }));
  route('GET', 'gcdr', /\/roles(\/[^/]+)?$/, () => json({ success: true, data: { items: [] } }));
  route('GET', 'gcdr', /\/policies(\/[^/]+)?$/, () => json({ success: true, data: { items: [] } }));
  route('GET', 'gcdr', /\/rules\/([^/]+)$/, (c) => json({ success: true, data: { id: c.m[1], name: 'Regra de demonstração' } }));

  // Alarms API ------------------------------------------------------------------
  route('GET', 'alarms', /\/alarms$/, (c) => {
    const states = (c.q.get('state') || '').split(',').filter(Boolean);
    const severities = (c.q.get('severity') || '').split(',').filter(Boolean);
    const internal = c.q.get('isInternalSupportRule') === 'true';
    let list = state.alarms.filter((a) => internal || a.metadata?.isInternalSupportRule !== true);
    if (states.length) list = list.filter((a) => states.includes(a.state));
    if (severities.length) list = list.filter((a) => severities.includes(a.severity));
    if (c.q.get('alarmType')) list = list.filter((a) => a.alarmType === c.q.get('alarmType'));
    return json({
      data: list,
      pagination: { total: list.length, totalPages: 1, hasMore: false },
      summary: summarizeAlarms(list),
    });
  });
  route('GET', 'alarms', /\/alarms\/stats$/, () => {
    const s = summarizeAlarms(state.alarms);
    const open = state.alarms.filter((a) => a.state === 'OPEN');
    return json({
      data: {
        total: s.total,
        bySeverity: s.bySeverity,
        byState: s.byState,
        openCritical: open.filter((a) => a.severity === 'CRITICAL').length,
        openHigh: open.filter((a) => a.severity === 'HIGH').length,
        last24Hours: state.alarms.filter((a) => Date.now() - Date.parse(a.raisedAt) < 86400000).length,
        avgResolutionTimeMinutes: 95,
      },
    });
  });
  route('GET', 'alarms', /\/alarms\/stats\/trend$/, (c) => {
    const period = c.q.get('period') || 'week';
    const days = period === 'day' ? 1 : period === 'month' ? 30 : 7;
    const rand = D.rng(D.hash('trend' + period));
    const points = [];
    for (let i = days - 1; i >= 0; i--) {
      const t = new Date(Date.now() - i * 86400000);
      const bySeverity = {
        CRITICAL: Math.floor(rand() * 2),
        HIGH: Math.floor(rand() * 3),
        MEDIUM: Math.floor(rand() * 4),
        LOW: Math.floor(rand() * 3),
        INFO: 0,
      };
      const total = Object.values(bySeverity).reduce((a, b) => a + b, 0);
      points.push({
        period: t.toISOString().slice(0, 10),
        label: `${String(t.getDate()).padStart(2, '0')}/${String(t.getMonth() + 1).padStart(2, '0')}`,
        timestamp: t.getTime(),
        total,
        count: total,
        bySeverity,
      });
    }
    return json({ data: points });
  });
  route('GET', 'alarms', /\/alarms\/stats\/(top-offenders|by-device)$/, () => {
    const byDevice = {};
    for (const a of state.alarms) {
      (byDevice[a.deviceId] ||= { deviceId: a.deviceId, deviceName: a.deviceName, customerName: D.CUSTOMER_NAME, alarmCount: 0, totalDowntimeMinutes: 0 }).alarmCount++;
    }
    return json({ data: Object.values(byDevice).sort((a, b) => b.alarmCount - a.alarmCount) });
  });
  route('GET', 'alarms', /\/alarms\/stats\/availability$/, () =>
    json({ data: { availability: 99.1, mtbfHours: 410, mttrHours: 3.2, totalDowntimeHours: 6.4, byDevice: [] } })
  );
  route('GET', 'alarms', /\/alarms\/([^/]+)\/history$/, (c) => {
    const alarm = state.alarms.find((a) => a.id === c.m[1]);
    return json({
      data: alarm ? [{ id: 'mock-h-1', alarmId: alarm.id, eventType: 'RAISED', action: 'RAISED', timestamp: alarm.raisedAt, createdAt: alarm.raisedAt, actor: 'system' }] : [],
    });
  });
  route('GET', 'alarms', /\/alarms\/([^/]+)$/, (c) => {
    const alarm = state.alarms.find((a) => a.id === c.m[1]);
    return alarm ? json({ data: alarm }) : json({ error: 'not found (mock)' }, 404);
  });
  route('POST', 'alarms', /\/alarms\/batch\/(ack|silence|escalate|close)$/, (c) =>
    batchResult(c.body?.alarmIds, (a) => ALARM_ACTIONS[c.m[1]](a, c.body || {}))
  );
  route('POST', 'alarms', /\/alarms\/([^/]+)\/(ack|silence|escalate|close)$/, (c) => {
    const alarm = state.alarms.find((a) => a.id === c.m[1]);
    if (!alarm) return json({ error: 'not found (mock)' }, 404);
    ALARM_ACTIONS[c.m[2]](alarm, c.body || {});
    return json({ data: alarm });
  });

  // Data API (ingestão) ---------------------------------------------------------
  route('POST', 'data', /\/auth$/, () =>
    json({ access_token: 'mock-ingestion-token', token_type: 'Bearer', expires_in: 3600 })
  );
  // Rota /summary (a mesma da v-5.2.0): uma página com todos os devices do domínio.
  route('GET', 'data', /\/telemetry\/customers\/([^/]+)\/summary$/, async (c) => {
    const code = c.q.get('readingType') || '';
    const gate = await domainGate(code);
    if (gate) return gate;
    const rows = state.devices
      .filter((d) => d._mock.domain === code)
      // Um medidor offline não reporta no período: fica sem linha (o card mostra "sem valor").
      .filter((d, i) => !(d.connectivityStatus === 'offline' && i % 2 === 0))
      .map((d) => ({
        id: d.ingestionId,
        name: d.name,
        slaveId: d.slaveId,
        gatewayId: d.centralId,
        total: D.periodTotal(d, c.q.get('startTime'), c.q.get('endTime')),
      }));
    return json({
      devices: rows,
      pagination: { total: rows.length },
      period: { start: c.q.get('startTime'), end: c.q.get('endTime') },
      summary: null,
    });
  });
  route('GET', 'data', /\/telemetry\/devices\/([^/]+)\/([^/]+)$/, async (c) => {
    const code = decodeURIComponent(c.m[2]);
    const gate = await domainGate(code);
    if (gate) return gate;
    const dev = deviceByIngestion(decodeURIComponent(c.m[1]));
    if (!dev) return json({ data: [] });
    const instant = dev._mock.domain === 'temperature';
    const series = D.deviceSeries(dev, c.q.get('startTime'), c.q.get('endTime'), c.q.get('granularity') || '1d', instant);
    return json({
      data: [{ id: dev.ingestionId, name: dev.name, deviceType: dev.deviceProfile, consumption: series }],
    });
  });

  // Chamados (mesma forma da API que a lib consome) --------------------------------
  route('GET', 'freshdesk', /\/api\/v2\/search\/tickets$/, (c) => {
    const page = Number(c.q.get('page')) || 1;
    const open = state.tickets.filter((t) => [2, 3, 6].includes(t.status));
    return json({ results: page === 1 ? open : [], total: open.length });
  });
  route('GET', 'freshdesk', /\/api\/v2\/tickets$/, (c) => {
    const ident = c.q.get('cf_device_identifier');
    return json(state.tickets.filter((t) => !ident || t.custom_fields?.cf_device_identifier === ident));
  });
  route('POST', 'freshdesk', /\/api\/v2\/tickets$/, (c) => {
    const b = c.body && typeof c.body === 'object' ? c.body : {};
    const now = new Date().toISOString();
    const ticket = {
      id: 5400 + state.tickets.length + 1,
      subject: b.subject || '(sem assunto)',
      description_text: b.description || '',
      description: b.description || '',
      status: Number(b.status) || 2,
      priority: Number(b.priority) || 2,
      source: 2,
      created_at: now,
      updated_at: now,
      requester: { id: 1999, name: b.name || 'Showcase', email: b.email || 'operacao@example.com' },
      custom_fields: b.custom_fields || {},
      tags: ['showcase'],
    };
    state.tickets.push(ticket);
    log('info', `[mock] chamado criado em memória #${ticket.id}`);
    return json(ticket, 201);
  });
  route('GET', 'freshdesk', /\/api\/v2\/tickets\/(\d+)$/, (c) => {
    const t = state.tickets.find((x) => String(x.id) === c.m[1]);
    return t ? json({ ...t, conversations: state.ticketNotes[t.id] || [] }) : json({ message: 'not found (mock)' }, 404);
  });
  route('POST', 'freshdesk', /\/api\/v2\/tickets\/(\d+)\/notes$/, (c) => {
    const note = {
      id: Date.now(),
      body: c.body?.body || '',
      body_text: c.body?.body || '',
      private: c.body?.private === true,
      created_at: new Date().toISOString(),
      user_id: 1999,
    };
    (state.ticketNotes[c.m[1]] ||= []).push(note);
    return json(note, 201);
  });
  route('PUT', 'freshdesk', /\/api\/v2\/tickets\/(\d+)$/, (c) => {
    const t = state.tickets.find((x) => String(x.id) === c.m[1]);
    if (!t) return json({ message: 'not found (mock)' }, 404);
    Object.assign(t, c.body || {}, { updated_at: new Date().toISOString() });
    return json(t);
  });
  route('DELETE', 'freshdesk', /\/api\/v2\/tickets\/(\d+)$/, (c) => {
    state.tickets = state.tickets.filter((x) => String(x.id) !== c.m[1]);
    return empty(204);
  });

  // Versão publicada da lib (rodapé do menu): responde a própria versão carregada → "atualizada".
  route('GET', 'npm', /^\/([^/]+)(?:\/latest)?$/, (c) => {
    const version = global.MyIOLibrary?.version || '0.0.0';
    return json({ name: decodeURIComponent(c.m[1]), version, 'dist-tags': { latest: version }, versions: { [version]: { version } } });
  });

  function publicDevice(dev) {
    const { _mock, ...rest } = dev; // eslint-disable-line no-unused-vars
    return rest;
  }
  function stripComment(tree) {
    const { _comment, ...rest } = tree; // eslint-disable-line no-unused-vars
    return rest;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Cenários por domínio: atraso extra e/ou falha 503 nas chamadas de valores. */
  async function domainGate(code) {
    if (config.slowDomains.includes(code)) await sleep(config.slowExtraMs);
    if (config.failDomains.includes(code)) {
      return json({ error: `falha simulada pelo cockpit para o domínio "${code}"` }, 503);
    }
    return null;
  }

  // Resposta para rota de host mock sem handler dedicado: vazia e bem formada, com aviso.
  function fallback(hostKey, method, u) {
    const sig = `${method} ${hostKey}:${u.pathname}`;
    if (!stats.unhandled.includes(sig)) {
      stats.unhandled.push(sig);
      log('warn', `[mock] rota sem mock dedicado → resposta vazia: ${method} ${u.host}${u.pathname}`);
    }
    if (hostKey === 'npm') return json({ error: 'not found (mock)' }, 404);
    if (hostKey === 'charts') return json({ error: 'SDK de gráficos não existe na showcase mock' }, 404);
    if (method !== 'GET') return hostKey === 'tb' ? empty() : json({ success: true, data: {} });
    if (hostKey === 'tb') return u.pathname.includes('/values/') ? json([]) : json(pageOf([]));
    if (hostKey === 'freshdesk') return json([]);
    return json({ success: true, data: { items: [], pagination: { total: 0, hasMore: false } }, items: [] });
  }

  function hostKeyOf(hostname) {
    return Object.keys(HOSTS).find((k) => HOSTS[k] === hostname) || null;
  }

  /** Resolve uma requisição: { status, body } | { blocked: true }. */
  async function dispatch(method, urlString, rawBody) {
    const u = new URL(urlString, location.href);
    const hostKey = hostKeyOf(u.hostname);
    stats.byHost[u.host] = (stats.byHost[u.host] || 0) + 1;
    if (!hostKey) {
      const entry = `${method} ${u.origin}${u.pathname}`;
      stats.blocked.push(entry);
      log('err', `[mock] BLOQUEADO (host não mockado): ${entry}`);
      return { blocked: true, host: u.host };
    }
    stats.mocked++;
    stats.requests.push(`${method} ${u.host}${u.pathname}`);
    let body = rawBody;
    if (typeof rawBody === 'string' && rawBody) {
      try {
        body = JSON.parse(rawBody);
      } catch {
        body = rawBody;
      }
    } else if (global.FormData && rawBody instanceof FormData) {
      body = {};
      rawBody.forEach((v, k) => {
        if (typeof v === 'string') body[k] = v;
      });
    }
    const jitter = 0.6 + Math.random() * 0.8;
    if (config.latencyMs > 0) await sleep(config.latencyMs * jitter);
    const ctx = { method, url: u, q: u.searchParams, body, m: null };
    for (const r of routes) {
      if (r.method !== method || r.host !== hostKey) continue;
      const m = u.pathname.match(r.re);
      if (!m) continue;
      ctx.m = m;
      try {
        return await r.handler(ctx);
      } catch (err) {
        log('err', `[mock] erro no handler ${method} ${u.pathname}: ${err?.message || err}`);
        return json({ error: String(err?.message || err) }, 500);
      }
    }
    return fallback(hostKey, method, u);
  }

  // ── fetch ─────────────────────────────────────────────────────────────────
  global.fetch = async function mockFetch(input, init) {
    const isRequest = typeof Request !== 'undefined' && input instanceof Request;
    const urlString = isRequest ? input.url : String(input);
    const u = new URL(urlString, location.href);
    if (u.origin === location.origin || u.protocol === 'data:' || u.protocol === 'blob:') {
      stats.passthrough++;
      return realFetch(input, init);
    }
    const method = String(init?.method || (isRequest ? input.method : 'GET')).toUpperCase();
    let rawBody = init?.body;
    if (rawBody == null && isRequest && method !== 'GET' && method !== 'HEAD') {
      try {
        rawBody = await input.clone().text();
      } catch {
        rawBody = undefined;
      }
    }
    const res = await dispatch(method, u.toString(), rawBody);
    if (res.blocked) {
      throw new TypeError(`[showcase mock] requisição bloqueada — host não mockado: ${res.host}`);
    }
    const noBody = res.body == null || res.status === 204;
    return new Response(noBody ? null : JSON.stringify(res.body), {
      status: res.status,
      statusText: res.status >= 200 && res.status < 300 ? 'OK' : 'Mock Error',
      headers: noBody ? {} : { 'Content-Type': 'application/json; charset=utf-8' },
    });
  };

  // ── XMLHttpRequest (jQuery.ajax) ──────────────────────────────────────────
  const XHR = global.XMLHttpRequest;
  if (XHR) {
    const realOpen = XHR.prototype.open;
    const realSend = XHR.prototype.send;
    const realSetHeader = XHR.prototype.setRequestHeader;
    XHR.prototype.open = function (method, url) {
      const u = new URL(String(url), location.href);
      if (u.origin === location.origin || u.protocol === 'data:' || u.protocol === 'blob:') {
        this.__mock = null;
        stats.passthrough++;
        return realOpen.apply(this, arguments);
      }
      this.__mock = { method: String(method || 'GET').toUpperCase(), url: u.toString() };
    };
    XHR.prototype.setRequestHeader = function () {
      if (this.__mock) return;
      return realSetHeader.apply(this, arguments);
    };
    XHR.prototype.send = function (body) {
      if (!this.__mock) return realSend.apply(this, arguments);
      const xhr = this;
      const define = (props) => {
        for (const [k, v] of Object.entries(props)) {
          Object.defineProperty(xhr, k, { configurable: true, get: () => v });
        }
      };
      dispatch(xhr.__mock.method, xhr.__mock.url, body).then((res) => {
        if (res.blocked) {
          define({ readyState: 4, status: 0, statusText: '', responseText: '', response: '' });
          xhr.dispatchEvent(new Event('readystatechange'));
          xhr.dispatchEvent(new ProgressEvent('error'));
          xhr.dispatchEvent(new ProgressEvent('loadend'));
          return;
        }
        const text = res.body == null ? '' : JSON.stringify(res.body);
        const headers = 'content-type: application/json; charset=utf-8\r\n';
        xhr.getAllResponseHeaders = () => headers;
        xhr.getResponseHeader = (name) => (String(name).toLowerCase() === 'content-type' ? 'application/json; charset=utf-8' : null);
        define({
          readyState: 4,
          status: res.status,
          statusText: res.status >= 200 && res.status < 300 ? 'OK' : 'Mock Error',
          responseText: text,
          response: xhr.responseType === 'json' ? res.body : text,
          responseURL: xhr.__mock.url,
        });
        xhr.dispatchEvent(new Event('readystatechange'));
        xhr.dispatchEvent(new ProgressEvent('load'));
        xhr.dispatchEvent(new ProgressEvent('loadend'));
      });
    };
  }

  // ── outros vetores de rede ────────────────────────────────────────────────
  const external = (url) => {
    try {
      return new URL(String(url), location.href).origin !== location.origin;
    } catch {
      return true;
    }
  };
  const blockVector = (kind, url) => {
    const entry = `${kind} ${String(url).split('?')[0]}`;
    stats.blocked.push(entry);
    log('err', `[mock] BLOQUEADO (${kind}): ${String(url).split('?')[0]}`);
  };
  if (navigator.sendBeacon) {
    const realBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => {
      if (!external(url)) return realBeacon(url, data);
      blockVector('sendBeacon', url);
      return false;
    };
  }
  for (const name of ['WebSocket', 'EventSource']) {
    const Real = global[name];
    if (!Real) continue;
    global[name] = function (url, arg) {
      if (external(url) || name === 'WebSocket') {
        blockVector(name, url);
        throw new DOMException(`[showcase mock] ${name} bloqueado`, 'SecurityError');
      }
      return new Real(url, arg);
    };
    global[name].prototype = Real.prototype;
  }

  // ── imagens externas embutidas na lib → placeholder local ─────────────────
  const PLACEHOLDER =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">' +
        '<rect x="6" y="6" width="84" height="84" rx="18" fill="#ede9fe"/>' +
        '<rect x="26" y="22" width="44" height="52" rx="6" fill="#fff" stroke="#7c3aed" stroke-width="3"/>' +
        '<rect x="33" y="30" width="30" height="14" rx="3" fill="#c4b5fd"/>' +
        '<circle cx="38" cy="58" r="4" fill="#7c3aed"/><circle cx="58" cy="58" r="4" fill="#a78bfa"/>' +
        '</svg>'
    );
  function isExternalAsset(url) {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false;
    try {
      const u = new URL(url);
      return u.origin !== location.origin && !ALLOWED_ASSET_HOSTS.includes(u.hostname);
    } catch {
      return false;
    }
  }
  function rewriteHtml(html) {
    if (typeof html !== 'string' || html.indexOf('http') === -1) return html;
    let out = html.replace(/<img\b[^>]*>/gi, (tag) =>
      tag.replace(/(\bsrc\s*=\s*)(["'])(https?:\/\/[^"']+)\2/i, (all, pre, quote, url) => {
        if (!isExternalAsset(url)) return all;
        stats.assetsRewritten++;
        return `${pre}${quote}${PLACEHOLDER}${quote}`;
      })
    );
    out = out.replace(/url\(\s*(["']?)(https?:\/\/[^)"']+)\1\s*\)/gi, (all, quote, url) => {
      if (!isExternalAsset(url)) return all;
      stats.assetsRewritten++;
      return `url("${PLACEHOLDER}")`;
    });
    return out;
  }
  function patchHtmlSetter(proto, prop) {
    const desc = proto && Object.getOwnPropertyDescriptor(proto, prop);
    if (!desc || !desc.set) return;
    Object.defineProperty(proto, prop, {
      configurable: true,
      enumerable: desc.enumerable,
      get: desc.get,
      set(value) {
        desc.set.call(this, rewriteHtml(value));
      },
    });
  }
  patchHtmlSetter(Element.prototype, 'innerHTML');
  patchHtmlSetter(Element.prototype, 'outerHTML');
  if (global.ShadowRoot) patchHtmlSetter(ShadowRoot.prototype, 'innerHTML');
  const realInsertAdjacentHTML = Element.prototype.insertAdjacentHTML;
  Element.prototype.insertAdjacentHTML = function (position, html) {
    return realInsertAdjacentHTML.call(this, position, rewriteHtml(html));
  };
  const imgSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  if (imgSrc?.set) {
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true,
      enumerable: imgSrc.enumerable,
      get: imgSrc.get,
      set(value) {
        if (isExternalAsset(String(value))) {
          stats.assetsRewritten++;
          imgSrc.set.call(this, PLACEHOLDER);
        } else imgSrc.set.call(this, value);
      },
    });
  }
  const realSetAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (this instanceof HTMLImageElement && String(name).toLowerCase() === 'src' && isExternalAsset(String(value))) {
      stats.assetsRewritten++;
      return realSetAttribute.call(this, name, PLACEHOLDER);
    }
    return realSetAttribute.call(this, name, value);
  };

  // O que escapar dos interceptadores é barrado pela CSP do index.html — registra aqui.
  document.addEventListener('securitypolicyviolation', (e) => {
    const entry = `CSP ${e.effectiveDirective} ${String(e.blockedURI).split('?')[0]}`;
    if (!stats.blocked.includes(entry)) {
      stats.blocked.push(entry);
      log('err', `[mock] BLOQUEADO pela CSP (${e.effectiveDirective}): ${String(e.blockedURI).split('?')[0]}`);
    }
  });

  reset();

  global.ShowcaseMockServer = {
    HOSTS,
    ALLOWED_ASSET_HOSTS,
    config,
    state,
    stats,
    reset,
    loadTree,
    /** Recebe (kind, msg) — o cockpit liga isto ao console de eventos. Descarrega o que ficou pendente. */
    setLogger(fn) {
      logger = fn;
      pendingLogs.splice(0).forEach(([k, m]) => fn(k, m));
    },
  };
})(window);
