// Lê a telemetria bruta de devices do ThingsBoard e grava um relatório de cadência
// (amostra a amostra + hora a hora) para análise de buracos de telemetria.
//
// Somente leitura — este script nunca grava nada no ThingsBoard.
//
// Autenticação: igual ao tools/tb-widget-sync-prod/verify.js. Não usa senha nem variável de
// ambiente; conecta num Chrome de debug já aberto (porta 9222) e roda os fetch() dentro de uma
// aba já logada no ThingsBoard, com o token da própria sessão (nunca impresso nem gravado).
//
// Uso (a partir desta pasta):
//   node read.cjs --devices="3F SCSDIAC-ELEV1,3F SCSDIAC-ELEV5,3F SCSDIAC-ELEV6"
//   node read.cjs --devices="..." --key=consumption --hours=4 --compare-day=2026-12-11 --out=saida.txt
//
// Parâmetros:
//   --devices      nomes EXATOS dos devices no ThingsBoard, separados por vírgula (obrigatório)
//   --key          chave de telemetria (padrão: consumption)
//   --hours        tamanho da janela detalhada (padrão: 4)
//   --end          fim da janela detalhada, "AAAA-MM-DD HH:MM:SS" em Brasília (padrão: agora).
//                  Use para repetir uma janela FIXA e comparar com uma leitura anterior.
//   --compare-day  dia de comparação, AAAA-MM-DD em horário de Brasília (padrão: ontem)
//   --out          arquivo de saída (padrão: telemetry-gaps-AAAA-MM-DD-HHMM.txt nesta pasta)
//   --tb           origem do ThingsBoard (padrão: https://dashboard.myio-bas.com)
//
// Formato do arquivo (contrato com o gerador de imagem do GCDR, docs/ops/RUNBOOK-TELEMETRY-GAPS.md):
//   - cabeçalho livre nas primeiras linhas;
//   - "=== <NOME> - ULTIMAS N HORAS (DD/MM, HH:MM:SS a HH:MM:SS) - ..." seguido de linhas
//     "HH:MM:SS W segundos_desde_a_anterior" ("-" na primeira amostra do período lido);
//   - "=== <NOME> - HOJE DD/MM hora a hora, ..." e "=== <NOME> - ONTEM DD/MM hora a hora, ..."
//     (ou "COMPARACAO DD/MM" quando o dia de comparação não é ontem), com linhas
//     "HHh nN medX maxY vMIN-MAX" (intervalos em segundos, valores na unidade da chave).
//   Horários sempre em Brasília (UTC−3 fixo, sem horário de verão).

const fs = require('fs');
const path = require('path');

const CDP_ENDPOINT = 'http://localhost:9222';
const BRT_OFFSET_MS = -3 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const PAGE_LIMIT = 50000; // limite por chamada; acima disso o script pagina

const p2 = (n) => String(n).padStart(2, '0');
const brt = (ms) => new Date(ms + BRT_OFFSET_MS); // ler SEMPRE com getUTC*()
const hms = (ms) => {
  const b = brt(ms);
  return `${p2(b.getUTCHours())}:${p2(b.getUTCMinutes())}:${p2(b.getUTCSeconds())}`;
};
const ddmm = (ms) => {
  const b = brt(ms);
  return `${p2(b.getUTCDate())}/${p2(b.getUTCMonth() + 1)}`;
};
const ymd = (ms) => {
  const b = brt(ms);
  return `${b.getUTCFullYear()}-${p2(b.getUTCMonth() + 1)}-${p2(b.getUTCDate())}`;
};
// 00:00 de Brasília do dia que contém `ms`, em ms UTC
const dayStart = (ms) => {
  const b = brt(ms);
  return Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) - BRT_OFFSET_MS;
};
// "AAAA-MM-DD HH:MM[:SS]" de Brasília, em ms UTC
const parseDateTime = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(s || '').trim());
  if (!m) throw new Error(`--end inválido: "${s}" (use "AAAA-MM-DD HH:MM:SS")`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) - BRT_OFFSET_MS;
};
// 00:00 de Brasília de um "AAAA-MM-DD", em ms UTC
const parseDay = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) throw new Error(`--compare-day inválido: "${s}" (use AAAA-MM-DD)`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - BRT_OFFSET_MS;
};

function parseArgs(argv) {
  const out = {};
  for (const a of argv) {
    const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a);
    if (m) out[m[1]] = m[2] === undefined ? true : m[2];
  }
  return out;
}

// Linhas "HH:MM:SS valor segundos" das amostras com ts >= from. `ts` em ordem crescente.
function detailLines(ts, vs, from) {
  const lines = [];
  for (let i = 0; i < ts.length; i++) {
    if (ts[i] < from) continue;
    lines.push(`${hms(ts[i])} ${vs[i]} ${i ? Math.round((ts[i] - ts[i - 1]) / 1000) : '-'}`);
  }
  return lines;
}

// Linhas "HHh nN medX maxY vMIN-MAX" de [day0, endLimit). O intervalo de cada amostra é contado
// na hora em que a amostra CHEGA: o "max" de uma hora inclui o buraco que vem da hora anterior.
function hourlyLines(ts, vs, day0, endLimit) {
  const lines = [];
  for (let hh = 0; hh < 24; hh++) {
    const a = day0 + hh * HOUR_MS;
    if (a >= endLimit) break;
    const b = Math.min(a + HOUR_MS, endLimit);
    const gaps = [];
    const vals = [];
    for (let i = 0; i < ts.length; i++) {
      if (ts[i] < a || ts[i] >= b) continue;
      vals.push(vs[i]);
      if (i > 0) gaps.push(ts[i] - ts[i - 1]);
    }
    const sorted = gaps.slice().sort((x, y) => x - y);
    const med = sorted.length ? Math.round(sorted[Math.floor(sorted.length / 2)] / 1000) : '-';
    const max = sorted.length ? Math.round(sorted[sorted.length - 1] / 1000) : '-';
    const range = vals.length ? `${Math.min(...vals)}-${Math.max(...vals)}` : '-';
    const partial = b < a + HOUR_MS ? ` (parcial ate ${hms(b)})` : '';
    lines.push(`${p2(hh)}h n${vals.length} med${med} max${max} v${range}${partial}`);
  }
  return lines;
}

function buildReport({ series, key, now, hours, compareDay0, tbOrigin, readAt }) {
  const cut = now - hours * HOUR_MS;
  const today0 = dayStart(now);
  const todayEnd = Math.max(today0, Math.min(cut, now)); // hora a hora de hoje vai até o início da janela
  const isYesterday = compareDay0 === today0 - 24 * HOUR_MS;
  const cmpLabel = isYesterday ? 'ONTEM' : 'COMPARACAO';
  const cols = 'n=amostras, med/max=intervalo mediano/maior (s), v=min-max';
  const out = [
    `Telemetria ThingsBoard (${tbOrigin}), chave ${key}, agg=NONE. Leitura em ${ymd(readAt || now)} ${hms(readAt || now)} (Brasilia).`,
    `Devices: ${series.map((s) => s.name).join(', ')}.`,
    `Cobertura: ${ymd(Math.min(compareDay0, cut, today0))} 00:00 ate ${ymd(now)} ${hms(now)}.`,
    'O "maior intervalo" de uma hora inclui o intervalo que vem da hora anterior ate a primeira amostra da hora.',
    '',
  ];
  for (const s of series) {
    if (s.error) {
      out.push(`=== ${s.name} - ERRO: ${s.error}`, '');
      continue;
    }
    out.push(
      `=== ${s.name} - ULTIMAS ${hours} HORAS (${ddmm(cut)}, ${hms(cut)} a ${hms(now)}) - colunas: HH:MM:SS  valor  segundos_desde_a_anterior`,
      ...detailLines(s.ts, s.vs, cut),
      ''
    );
    if (todayEnd > today0) {
      out.push(
        `=== ${s.name} - HOJE ${ddmm(today0)} hora a hora, 00:00 ate ${hms(todayEnd)} - ${cols}`,
        ...hourlyLines(s.ts, s.vs, today0, todayEnd),
        ''
      );
    }
    out.push(
      `=== ${s.name} - ${cmpLabel} ${ddmm(compareDay0)} hora a hora, 00:00 a 23:59 - ${cols}`,
      ...hourlyLines(s.ts, s.vs, compareDay0, Math.min(compareDay0 + 24 * HOUR_MS, now)),
      ''
    );
  }
  return out.join('\n');
}

// Roda DENTRO da aba logada: acha o device pelo nome exato e lê a série bruta, paginando.
async function readSeriesInPage({ name, key, startTs, endTs, limit }) {
  const headers = { 'X-Authorization': 'Bearer ' + localStorage.getItem('jwt_token') };
  const found = await fetch('/api/tenant/devices?deviceName=' + encodeURIComponent(name), { headers });
  if (!found.ok) return { name, error: `device não encontrado pelo nome exato (HTTP ${found.status})` };
  const device = await found.json();
  const id = device.id.id;
  const ts = [];
  const vs = [];
  let from = startTs;
  for (let page = 0; page < 200; page++) {
    const url =
      `/api/plugins/telemetry/DEVICE/${id}/values/timeseries?keys=${encodeURIComponent(key)}` +
      `&startTs=${from}&endTs=${endTs}&agg=NONE&limit=${limit}&orderBy=ASC`;
    const res = await fetch(url, { headers });
    if (!res.ok) return { name, error: `leitura da telemetria falhou (HTTP ${res.status})` };
    const rows = (await res.json())[key] || [];
    for (const r of rows) {
      ts.push(r.ts);
      const n = Number(r.value);
      vs.push(Number.isFinite(n) ? Math.round(n) : 0);
    }
    if (rows.length < limit) break;
    from = rows[rows.length - 1].ts + 1; // próxima página começa logo depois da última amostra lida
  }
  return { name, label: device.label || '', id, ts, vs };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const devices = String(args.devices || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!devices.length) {
    console.error('Informe --devices="NOME EXATO 1,NOME EXATO 2" (nomes dos devices no ThingsBoard).');
    process.exit(2);
  }
  const key = String(args.key || 'consumption');
  const hours = Number(args.hours || 4);
  if (!(hours > 0 && hours <= 24)) throw new Error('--hours deve estar entre 0 e 24');
  const tbOrigin = String(args.tb || 'https://dashboard.myio-bas.com').replace(/\/+$/, '');
  const readAt = Date.now();
  // `now` = fim da janela detalhada (agora, ou o instante fixo de --end)
  const now = args.end ? parseDateTime(args.end) : readAt;
  if (now > readAt) throw new Error('--end está no futuro');
  const today0 = dayStart(now);
  const compareDay0 = args['compare-day'] ? parseDay(args['compare-day']) : today0 - 24 * HOUR_MS;
  const startTs = Math.min(compareDay0, today0, now - hours * HOUR_MS);

  // playwright-core vem do tools/tb-widget-sync-prod (mesma dependência, sem instalar de novo)
  const { chromium } = require(path.join(__dirname, '..', 'tb-widget-sync-prod', 'node_modules', 'playwright-core'));
  const browser = await chromium.connectOverCDP(CDP_ENDPOINT, { timeout: 90000 });
  const pages = browser.contexts().flatMap((c) => c.pages());
  const page = pages.find((p) => p.url().startsWith(tbOrigin));
  if (!page) {
    throw new Error(`Nenhuma aba aberta em ${tbOrigin} no Chrome de debug (${CDP_ENDPOINT}). Abra e faça login.`);
  }

  const series = [];
  for (const name of devices) {
    const s = await page.evaluate(readSeriesInPage, { name, key, startTs, endTs: now, limit: PAGE_LIMIT });
    console.log(s.error ? `${name}: ERRO — ${s.error}` : `${name}: ${s.ts.length} amostras`);
    series.push(s);
  }

  const report = buildReport({ series, key, now, hours, compareDay0, tbOrigin, readAt });
  const b = brt(now);
  const outFile = path.resolve(
    String(args.out || path.join(__dirname, `telemetry-gaps-${ymd(now)}-${p2(b.getUTCHours())}${p2(b.getUTCMinutes())}.txt`))
  );
  fs.writeFileSync(outFile, report, 'utf8');
  console.log(`\nRelatório gravado em ${outFile}`);
  // Não fecha o Chrome: só desconecta.
  await browser.close().catch(() => {});
}

module.exports = { parseArgs, detailLines, hourlyLines, buildReport, dayStart, parseDay, parseDateTime, hms };

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
