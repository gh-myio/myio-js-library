# Slaves Map — Mestre Álvaro — L3L4 (Sá Cavalcante)

> Central: **Mestre Álvaro — L3L4 (Sá Cavalcante)** · Gateway `fcb3ccd1-4b85-4cef-a1de-0b8a80bec81e` · Central ID `—` · Frequência `—`
> IPv6: `200:b0b1:81aa:49a4:c554:4fec:f110:9896`
> Total slaves: **126** · channels: **102** · ambients: **103** · `ambients_rfir_slaves_rel`: **380** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-11-30 21:00 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 96 · `outlet` 30

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ❌ ausente |
| `CENTRAL_ID` | ✅ `[27,95,1,3]` |
| `FREQUENCY` | ✅ `110` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 1 | 1 | 248 | three_phase_sensor | 3F SCMAL3L4302 | 3 | 0 | 1 302, 96 todos, 95 L3L4 | — |
| 2 | 2 | 248 | three_phase_sensor | 3F SCMAL3L4311 | 3 | 2 | 2 311, 96 todos, 95 L3L4 | — |
| 3 | 3 | 248 | outlet | HIDR. SCMAL3L4311 | 2 | — | 2 311, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4311 x10 |
| 4 | 4 | 248 | outlet | HIDR. SCMAL3L4401 | 2 | — | 3 401, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>0 · lamp · check<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL3L4401 x10 |
| 5 | 5 | 248 | three_phase_sensor | 3F SCMAL3L4401 | 3 | 0 | 3 401, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 6 | 6 | 248 | three_phase_sensor | 3F SCMAL3L4301A | 3 | 0 | 4 301A, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 7 | 7 | 248 | three_phase_sensor | 3F SCMAL3L4301H | 3 | 0 | 5 301H, 96 todos, 95 L3L4 | — |
| 8 | 8 | 248 | three_phase_sensor | 3F SCMAL3L4302D | 3 | 0 | 6 302D, 96 todos, 95 L3L4, 100 Todos | — |
| 9 | 9 | 248 | outlet | HIDR. SCMAL3L4302D | 2 | — | 6 302D, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL3L4302D x10 |
| 10 | 10 | 248 | three_phase_sensor | 3F SCMAL3L4303A | 3 | 0 | 7 303A, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 11 | 11 | 248 | three_phase_sensor | 3F SCMAL3L4304ABC | 3 | 0 | 8 304ABC, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 12 | 12 | 248 | outlet | HIDR. SCMAL3L4304ABC | 2 | — | 8 304ABC, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4304ABC |
| 13 | 13 | 248 | three_phase_sensor | 3F SCMAL3L4304H | 3 | 0 | 9 304H, 95 L3L4, 96 todos | — |
| 14 | 14 | 248 | three_phase_sensor | 3F SCMAL3L4305F | 3 | 0 | 10 305F, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 15 | 15 | 248 | three_phase_sensor | 3F SCMAL3L4306G | 3 | 0 | 11 306FG, 96 todos, 95 L3L4 | — |
| 16 | 16 | 248 | three_phase_sensor | 3F SCMAL3L4306P | 3 | 0 | 95 L3L4, 12 306P, 96 todos | — |
| 17 | 17 | 248 | outlet | HIDR. SCMAL3L4306P x10 | 2 | — | 95 L3L4, 12 306P, 99 L3 agua | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL3L4306P x10 |
| 18 | 18 | 248 | three_phase_sensor | 3F SCMAL3L4307H | 3 | 0 | 13 307H, 96 todos, 95 L3L4 | — |
| 19 | 19 | 248 | three_phase_sensor | 3F SCMAL3L4308G | 3 | 0 | 14 308G, 95 L3L4, 96 todos | — |
| 20 | 20 | 248 | outlet | HIDR. SCMAL3L4308G | 2 | — | 14 308G, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4308G x10 |
| 21 | 21 | 248 | three_phase_sensor | 3F SCMAL3L4309CD | 3 | 0 | 15 309CD, 96 todos, 95 L3L4 | — |
| 22 | 22 | 248 | three_phase_sensor | 3F SCMAL3L4310D | 3 | 0 | 16 310D, 95 L3L4, 96 todos | — |
| 23 | 23 | 248 | three_phase_sensor | 3F SCMAL3L4Q303 | 3 | 0 | 17 Q303, 95 L3L4, 96 todos | — |
| 24 | 24 | 248 | three_phase_sensor | 3F SCMAL3L4Q306 | 3 | 0 | 18 Q306, 96 todos, 95 L3L4, 100 Todos | — |
| 25 | 25 | 248 | three_phase_sensor | 3F SCMAL3L4Q306_2 | 3 | 0 | 95 L3L4, 18 Q306, 96 todos | — |
| 27 | 27 | 248 | three_phase_sensor | 3F SCMAL3L4Q308 | 3 | 0 | 19 Q308, 96 todos, 95 L3L4 | — |
| 28 | 28 | 248 | three_phase_sensor | 3F SCMAL3L4Q310B | 3 | 0 | 20 Q310B, 95 L3L4, 96 todos, 100 Todos | — |
| 29 | 29 | 248 | three_phase_sensor | 3F SCMAL3L4Q314A | 3 | 0 | 21 Q314A, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 30 | 30 | 248 | outlet | HIDR. 301BCPOPQ | 2 | — | 22 301BCPOPQ, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. 301BCPOPQ |
| 31 | 31 | 248 | outlet | HIDR. SCMAL3L4306ANO x10 | 2 | — | 95 L3L4, 99 L3 agua, 23 306ANO | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4306ANO |
| 32 | 32 | 248 | outlet | HIDR. SCMAL3L4308F x10 | 2 | — | 95 L3L4, 99 L3 agua, 24 308F | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4308F x10 |
| 33 | 33 | 248 | three_phase_sensor | 3F SCMAL3L4308F | 3 | 0 | 96 todos, 95 L3L4, 24 308F | — |
| 34 | 34 | 248 | outlet | HIDR. SCMAL3L4Q314 | 2 | — | 25 Q314, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL3L4Q314 x10 |
| 35 | 35 | 248 | three_phase_sensor | 3F SCMAL3L4Q314 | 3 | 0 | 25 Q314, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 36 | 36 | 248 | three_phase_sensor | 3F SCMAL3L4301D | 3 | 0 | 26 301D, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 37 | 37 | 248 | outlet | HIDR. SCMAL3L4301D | 2 | — | 26 301D, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL3L4301D x10 |
| 38 | 38 | 248 | three_phase_sensor | 3F SCMAL3L4301JK | 3 | 0 | 27 301JK, 95 L3L4, 96 todos, 100 Todos | — |
| 39 | 39 | 248 | three_phase_sensor | 3F SCMAL3L4302E | 3 | 0 | 96 todos, 95 L3L4, 28 302E | — |
| 40 | 40 | 248 | three_phase_sensor | 3F SCMAL3L4303EFGHI | 3 | 1 | 29 303EFGHI, 95 L3L4, 96 todos | — |
| 41 | 41 | 248 | three_phase_sensor | 3F SCMAL3L4304DEFG | 3 | 2 | 95 L3L4, 30 304DEFG, 96 todos | — |
| 42 | 42 | 248 | outlet | HIDR. SCMAL3L4304DEFG | 2 | — | 30 304DEFG, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4304DEFG<br>1 · lamp · Check |
| 43 | 43 | 248 | three_phase_sensor | 3F SCMAL3L4304I | 3 | 0 | 31 304I, 95 L3L4, 96 todos | — |
| 44 | 44 | 248 | three_phase_sensor | 3F SCMAL3L4305G | 3 | 0 | 32 305G, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 45 | 45 | 248 | three_phase_sensor | 3F SCMAL3L4306H | 3 | 0 | 33 306H, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 46 | 46 | 248 | three_phase_sensor | 3F SCMAL3L4307AB | 3 | 0 | 34 307AB, 95 L3L4, 96 todos | — |
| 47 | 47 | 248 | three_phase_sensor | 3F SCMAL3L4307I | 3 | 0 | 35 307I, 95 L3L4, 96 todos | — |
| 48 | 48 | 248 | outlet | HIDR. SCMAL3L4307I | 2 | — | 35 307I, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4307I x10 |
| 49 | 49 | 248 | three_phase_sensor | 3F SCMAL3L4308H | 3 | 0 | 36 308H, 95 L3L4, 96 todos | — |
| 50 | 50 | 248 | three_phase_sensor | 3F SCMAL3L4309E | 3 | 0 | 37 309E, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 51 | 51 | 248 | three_phase_sensor | 3F SCMAL3L4310E | 3 | 0 | 38 310E, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 52 | 52 | 248 | three_phase_sensor | 3F SCMAL3L4313A | 3 | 2 | 39 313A, 95 L3L4, 96 todos, 100 Todos | — |
| 53 | 53 | 248 | outlet | HIDR. SCMAL3L4313A | 2 | — | 39 313A, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4313A |
| 54 | 54 | 248 | three_phase_sensor | 3F SCMAL3L4Q304A | 3 | 0 | 40 Q304A, 96 todos, 95 L3L4 | — |
| 55 | 55 | 248 | three_phase_sensor | 3F SCMAL3L4Q308A | 3 | 0 | 41 Q308A, 95 L3L4, 96 todos, 100 Todos | 0 · lamp · ignorar |
| 56 | 56 | 248 | three_phase_sensor | 3F SCMAL3L4Q311 | 3 | 0 | 42 Q311, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 57 | 57 | 248 | outlet | HIDR. SCMAL3L4302F | 2 | — | 43 302F, 95 L3L4, 99 L3 agua, 28 302E | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL3L4302F |
| 58 | 58 | 248 | three_phase_sensor | 3F SCMAL3L4302F | 3 | 0 | 43 302F, 95 L3L4, 96 todos | — |
| 59 | 59 | 248 | three_phase_sensor | 3F SCMAL3L4301E | 3 | 0 | 44 301E, 95 L3L4, 96 todos | — |
| 60 | 60 | 248 | three_phase_sensor | 3F SCMAL3L4301LMN | 3 | 0 | 45 301LMN, 96 todos, 95 L3L4 | — |
| 61 | 61 | 248 | three_phase_sensor | 3F SCMAL3L4303J | 3 | 0 | 46 303J, 95 L3L4, 96 todos | — |
| 62 | 62 | 248 | outlet | HIDR. SCMAL3L4303J | 2 | — | 46 303J, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4303J x10 |
| 63 | 63 | 248 | three_phase_sensor | 3F SCMAL3L4304E | 3 | 0 | 47 304E, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 64 | 64 | 248 | three_phase_sensor | 3F SCMAL3L4304J | 3 | 0 | 48 304J, 95 L3L4, 96 todos | — |
| 65 | 65 | 248 | three_phase_sensor | 3F SCMAL3L4306B | 3 | 0 | 49 306B, 95 L3L4, 96 todos | — |
| 66 | 66 | 248 | three_phase_sensor | 3F SCMAL3L4306IJ | 3 | 0 | 50 306IJ, 96 todos, 95 L3L4 | — |
| 67 | 67 | 248 | three_phase_sensor | 3F SCMAL3L4307CDE | 3 | 0 | 51 307CDE, 95 L3L4, 96 todos | — |
| 68 | 68 | 248 | three_phase_sensor | 3F SCMAL3L4307J | 3 | 0 | 52 307J, 95 L3L4, 96 todos, 100 Todos | — |
| 69 | 69 | 248 | outlet | HIDR. SCMAL3L4307J | 2 | — | 52 307J, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4307J |
| 70 | 70 | 248 | three_phase_sensor | 3F SCMAL3L4308IJ | 3 | 0 | 53 308IJ, 95 L3L4, 96 todos | — |
| 71 | 71 | 248 | three_phase_sensor | 3F SCMAL3L4309EF | 3 | 0 | 54 309EF, 95 L3L4, 96 todos | — |
| 72 | 72 | 248 | three_phase_sensor | 3F SCMAL3L4310F | 3 | 0 | 55 310F, 96 todos, 95 L3L4 | — |
| 73 | 73 | 248 | three_phase_sensor | 3F SCMAL3L4314A | 3 | 0 | 56 314A, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 74 | 74 | 248 | three_phase_sensor | 3F SCMAL3L4Q304B | 3 | 0 | 57 Q304B, 95 L3L4, 96 todos | — |
| 75 | 75 | 248 | three_phase_sensor | 3F SCMAL3L4Q306A | 3 | 0 | 58 Q306A, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 76 | 76 | 248 | three_phase_sensor | 3F SCMAL3L4Q309 | 3 | 0 | 59 Q309, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 77 | 77 | 248 | three_phase_sensor | 3F SCMAL3L4Q312 | 3 | 0 | 60 Q312, 95 L3L4, 96 todos | — |
| 78 | 78 | 248 | outlet | HIDR. SCMAL3L4Q312 | 2 | — | 60 Q312, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4Q312 x10 |
| 79 | 79 | 248 | outlet | HIDR. SCMAL3L4301F | 2 | — | 61 301F, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL3L4301F |
| 80 | 80 | 248 | three_phase_sensor | 3F SCMAL3L4301F | 3 | 0 | 61 301F, 95 L3L4, 96 todos, 100 Todos | — |
| 81 | 81 | 248 | outlet | HIDR. SCMAL3L4307G | 2 | — | 62 307G, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4307G x10 |
| 82 | 82 | 248 | three_phase_sensor | 3F SCMAL3L4307G | 3 | 0 | 62 307G, 95 L3L4, 96 todos | — |
| 83 | 83 | 248 | outlet | HIDR. SCMAL3L4309A | 2 | — | 63 309A, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4309A x10 |
| 84 | 84 | 248 | three_phase_sensor | 3F SCMAL3L4309A | 3 | 0 | 63 309A, 96 todos, 95 L3L4 | — |
| 85 | 85 | 248 | three_phase_sensor | 3F SCMAL3L4302GH | 3 | 0 | 64 302GH, 95 L3L4, 96 todos, 100 Todos | — |
| 86 | 86 | 248 | three_phase_sensor | 3F SCMAL3L4303KL | 3 | 0 | 65 303KL, 95 L3L4, 96 todos | — |
| 87 | 87 | 248 | three_phase_sensor | 3F SCMAL3L4304F | 3 | 0 | 66 304F, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 88 | 88 | 248 | three_phase_sensor | 3F SCMAL3L4304KLMN | 3 | 0 | 67 304KLMN, 95 L3L4, 96 todos | — |
| 89 | 89 | 248 | three_phase_sensor | 3F SCMAL3L4306CD | 3 | 0 | 68 306CD, 95 L3L4, 96 todos | — |
| 90 | 90 | 248 | three_phase_sensor | 3F SCMAL3L4306KL | 3 | 0 | 69 306KL, 96 todos, 95 L3L4 | — |
| 91 | 91 | 248 | three_phase_sensor | 3F SCMAL3L4307F | 3 | 0 | 70 307F, 95 L3L4, 96 todos | — |
| 92 | 92 | 248 | three_phase_sensor | 3F SCMAL3L4308ABCDE | 3 | 0 | 71 308ABCDE, 95 L3L4, 96 todos | — |
| 93 | 93 | 248 | three_phase_sensor | 3F SCMAL3L4309GH | 3 | 0 | 72 309GH, 96 todos, 95 L3L4 | — |
| 94 | 94 | 248 | three_phase_sensor | 3F SCMAL3L4310G | 3 | 0 | 73 310G, 95 L3L4, 96 todos, 100 Todos | — |
| 95 | 95 | 248 | three_phase_sensor | 3F SCMAL3L4Q304C | 3 | 0 | 74 Q304C, 95 L3L4, 96 todos, 100 Todos | — |
| 96 | 96 | 248 | three_phase_sensor | 3F SCMAL3L4Q307 | 3 | 0 | 75 Q307, 96 todos, 95 L3L4 | — |
| 97 | 97 | 248 | outlet | HIDR. SCMAL3L4Q307 | 2 | — | 75 Q307, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4Q307 x10 |
| 98 | 98 | 248 | three_phase_sensor | 3F SCMAL3L4Q310 | 3 | 0 | 76 Q310, 95 L3L4, 96 todos | — |
| 99 | 99 | 248 | three_phase_sensor | 3F SCMAL3L4Q313 | 3 | 0 | 77 Q313, 96 todos, 95 L3L4, 100 Todos | — |
| 100 | 100 | 248 | outlet | HIDR. SCMAL3L4301G x10 | 2 | — | 95 L3L4, 78 301G, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4301G x10 |
| 101 | 101 | 248 | three_phase_sensor | 3F SCMAL3L4301G | 3 | 0 | 95 L3L4, 78 301G, 96 todos | — |
| 102 | 102 | 248 | three_phase_sensor | 3F SCMAL3L4302C | 3 | 0 | 79 302C, 96 todos, 95 L3L4 | — |
| 103 | 103 | 248 | three_phase_sensor | 3F SCMAL3L4302I | 3 | 0 | 80 302I, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 104 | 104 | 248 | three_phase_sensor | 3F SCMAL3L4303MN | 3 | 0 | 81 303MN, 95 L3L4, 96 todos | — |
| 105 | 105 | 248 | three_phase_sensor | 3F SCMAL3L4304G | 3 | 0 | 82 304G, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 106 | 106 | 248 | three_phase_sensor | 3F SCMAL3L4305E | 3 | 0 | 83 305E, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 107 | 107 | 248 | three_phase_sensor | 3F SCMAL3L4306E | 3 | 0 | 84 306E, 95 L3L4, 96 todos | — |
| 108 | 108 | 248 | three_phase_sensor | 3F SCMAL3L4306M | 3 | 0 | 85 306M, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 109 | 109 | 248 | three_phase_sensor | 3F SCMAL3L4309B | 3 | 0 | 86 309B, 95 L3L4, 96 todos | 0 · lamp · ignorar |
| 110 | 110 | 248 | three_phase_sensor | 3F 310ABCHIJ | 3 | 0 | 87 310ABCHIJ, 95 L3L4, 96 todos, 100 Todos | 0 · lamp · ignorar |
| 111 | 111 | 248 | three_phase_sensor | 3F SCMAL3L4310H | 3 | 0 | 88 310H, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 112 | 112 | 248 | three_phase_sensor | 3F SCMAL3L4Q305 | 3 | 0 | 89 Q305, 95 L3L4, 96 todos | — |
| 113 | 113 | 248 | outlet | HIDR. SCMAL3L4Q305 | 2 | — | 89 Q305, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4Q305 x10 |
| 114 | 114 | 248 | three_phase_sensor | 3F SCMAL3L4Q307A | 3 | 0 | 90 Q307A, 96 todos, 95 L3L4 | 0 · lamp · ignorar |
| 115 | 115 | 248 | three_phase_sensor | 3F SCMAL3L4Q310A | 3 | 0 | 91 Q310A, 95 L3L4, 96 todos | — |
| 116 | 116 | 248 | outlet | HIDR. SCMAL3L4302AB | 2 | — | 92 302AB, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4302AB x10 |
| 117 | 117 | 248 | three_phase_sensor | 3F SCMAL3L4Q315 | 3 | 0 | 93 Q315, 96 todos, 95 L3L4 | — |
| 118 | 118 | 248 | outlet | HIDR. SCMAL3L4EC002 | 2 | — | 94 EC002, 95 L3L4, 99 L3 agua | 0 · presence_sensor · Energia<br>0 · lamp · check<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL3L4EC002 x10 |
| 119 | 119 | 248 | three_phase_sensor | 3F SCMAL3L4EC002 | 3 | 0 | 94 EC002, 95 L3L4, 96 todos | — |
| 120 | 120 | 248 | three_phase_sensor | 3F 305BCDEFG | 3 | 1 | 95 L3L4, 97 305BCDEFG | — |
| 121 | 121 | 248 | outlet | HIDR. 305BCDEFG | 2 | — | 95 L3L4, 97 305BCDEFG, 99 L3 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. 305BCDEFG |
| 122 | 122 | 248 | three_phase_sensor | 3F SCMAL3L4305A | 3 | 0 | 98 305A, 95 L3L4 | — |
| 125 | 225 | 249 | three_phase_sensor | 3F SCMAL3L4306F | 3 | — | 11 306FG | — |
| 126 | 183 | 248 | outlet | `Hidr. SCMAQ306_L3 ` ⚠ espaço | 2 | — | 18 Q306 | 0 · presence_sensor · `Energia ` ⚠ espaço<br>1 · flow_sensor · Hidr. SCMAQ306_L3 x10 |
| 127 | 26 | 249 | outlet | MQTT Sync - fcb3ccd1-4b85-4cef-a1de-0b8a80bec81e | 1 | — | 102 MQTT Sync - fcb3ccd1-4b85-4cef-a1de-0b8a80bec81e | 0 · plug · MQTT Sync - fcb3ccd1-4b85-4cef-a1de-0b8a80bec81e |
| 128 | 93 | 249 | three_phase_sensor | 3F SCMAL3L4315A | 3 | — | 103 315A | — |
| 129 | 173 | 249 | outlet | Hidr. 315A | 2 | — | 103 315A | 0 · lamp · x1<br>0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL3L4315A<br>1 · lamp · x2 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | 302 | 1 |
| 2 | 311 | 2, 3 |
| 3 | 401 | 4, 5 |
| 4 | 301A | 6 |
| 5 | 301H | 7 |
| 6 | 302D | 8, 9 |
| 7 | 303A | 10 |
| 8 | 304ABC | 11, 12 |
| 9 | 304H | 13 |
| 10 | 305F | 14 |
| 11 | 306FG | 15, 125 |
| 12 | 306P | 16, 17 |
| 13 | 307H | 18 |
| 14 | 308G | 19, 20 |
| 15 | 309CD | 21 |
| 16 | 310D | 22 |
| 17 | Q303 | 23 |
| 18 | Q306 | 24, 25, 126 |
| 19 | Q308 | 27 |
| 20 | Q310B | 28 |
| 21 | Q314A | 29 |
| 22 | 301BCPOPQ | 30 |
| 23 | 306ANO | 31 |
| 24 | 308F | 32, 33 |
| 25 | Q314 | 34, 35 |
| 26 | 301D | 36, 37 |
| 27 | 301JK | 38 |
| 28 | 302E | 39, 57 |
| 29 | 303EFGHI | 40 |
| 30 | 304DEFG | 41, 42 |
| 31 | 304I | 43 |
| 32 | 305G | 44 |
| 33 | 306H | 45 |
| 34 | 307AB | 46 |
| 35 | 307I | 47, 48 |
| 36 | 308H | 49 |
| 37 | 309E | 50 |
| 38 | 310E | 51 |
| 39 | 313A | 52, 53 |
| 40 | Q304A | 54 |
| 41 | Q308A | 55 |
| 42 | Q311 | 56 |
| 43 | 302F | 57, 58 |
| 44 | 301E | 59 |
| 45 | 301LMN | 60 |
| 46 | 303J | 61, 62 |
| 47 | 304E | 63 |
| 48 | 304J | 64 |
| 49 | 306B | 65 |
| 50 | 306IJ | 66 |
| 51 | 307CDE | 67 |
| 52 | 307J | 68, 69 |
| 53 | 308IJ | 70 |
| 54 | 309EF | 71 |
| 55 | 310F | 72 |
| 56 | 314A | 73 |
| 57 | Q304B | 74 |
| 58 | Q306A | 75 |
| 59 | Q309 | 76 |
| 60 | Q312 | 77, 78 |
| 61 | 301F | 79, 80 |
| 62 | 307G | 81, 82 |
| 63 | 309A | 83, 84 |
| 64 | 302GH | 85 |
| 65 | 303KL | 86 |
| 66 | 304F | 87 |
| 67 | 304KLMN | 88 |
| 68 | 306CD | 89 |
| 69 | 306KL | 90 |
| 70 | 307F | 91 |
| 71 | 308ABCDE | 92 |
| 72 | 309GH | 93 |
| 73 | 310G | 94 |
| 74 | Q304C | 95 |
| 75 | Q307 | 96, 97 |
| 76 | Q310 | 98 |
| 77 | Q313 | 99 |
| 78 | 301G | 100, 101 |
| 79 | 302C | 102 |
| 80 | 302I | 103 |
| 81 | 303MN | 104 |
| 82 | 304G | 105 |
| 83 | 305E | 106 |
| 84 | 306E | 107 |
| 85 | 306M | 108 |
| 86 | 309B | 109 |
| 87 | 310ABCHIJ | 110 |
| 88 | 310H | 111 |
| 89 | Q305 | 112, 113 |
| 90 | Q307A | 114 |
| 91 | Q310A | 115 |
| 92 | 302AB | 116 |
| 93 | Q315 | 117 |
| 94 | EC002 | 118, 119 |
| 95 | L3L4 | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122 |
| 96 | todos | 1, 2, 5, 6, 7, 8, 10, 11, 13, 14, 15, 16, 18, 19, 21, 22, 23, 24, 25, 27, 28, 29, 33, 35, 36, 38, 39, 40, 41, 43, 44, 45, 46, 47, 49, 50, 51, 52, 54, 55, 56, 58, 59, 60, 61, 63, 64, 65, 66, 67, 68, 70, 71, 72, 73, 74, 75, 76, 77, 80, 82, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 98, 99, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 114, 115, 117, 119 |
| 97 | 305BCDEFG | 120, 121 |
| 98 | 305A | 122 |
| 99 | L3 agua | 3, 4, 9, 12, 17, 20, 30, 31, 32, 34, 37, 42, 48, 53, 57, 62, 69, 78, 79, 81, 83, 97, 100, 113, 116, 118, 121 |
| 100 | Todos | 8, 24, 28, 38, 52, 55, 68, 80, 85, 94, 95, 99, 110 |
| 101 | `Hidrometro Cesan ` ⚠ espaço | ⚠ vazio |
| 102 | MQTT Sync - fcb3ccd1-4b85-4cef-a1de-0b8a80bec81e | 127 |
| 103 | 315A | 128, 129 |

## Channels sem slave_id

| id | channel | type | name |
|---:|---:|---|---|
| 69 | 0 | presence_sensor | Energia |
| 70 | 1 | flow_sensor | HIDR. SCMAL3L4Q306 |
| 156 | 1 | presence_sensor | HIDR. 315A |
