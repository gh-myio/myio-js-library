# Slaves Map — Mestre Álvaro — L0L1 (Sá Cavalcante)

> Central: **Mestre Álvaro — L0L1 (Sá Cavalcante)** · Gateway `45250d44-bad0-4071-aaa0-8091cfb12691` · Central ID `—` · Frequência `—`
> IPv6: `200:ba5f:dacb:b278:8f85:acf4:f33c:f485`
> Total slaves: **143** · channels: **128** · ambients: **102** · `ambients_rfir_slaves_rel`: **297** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-12-30 19:56 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 102 · `outlet` 41

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ✅ `45250d44-bad0-4071-aaa0-8091cfb12691` |
| `CENTRAL_ID` | ✅ `[161,158,107,69]` |
| `FREQUENCY` | ✅ `121` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 1 | 1 | 248 | outlet | HIDR. SCMAL0L1101 | 2 | — | 2 101, 97 L0L1, 98 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1101 x10 |
| 2 | 2 | 248 | three_phase_sensor | 3F SCMAL0L1111 | 3 | 2 | 97 L0L1 | — |
| 3 | 3 | 248 | outlet | HIDR. SCMAL0L1111 | 2 | — | 4 111, 97 L0L1, 98 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1111 x10 |
| 5 | 5 | 248 | outlet | HIDR. SCMAL0L1115 | 2 | — | 5 115, 97 L0L1, 98 agua | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL0L1115 |
| 6 | 6 | 248 | three_phase_sensor | 3F SCMAL0L101A | 3 | 0 | 6 01A, 97 L0L1 | 0 · lamp · ignorar |
| 7 | 91 | 248 | three_phase_sensor | 3F SCMAL0L1112J | 3 | 0 | 29 112J, 97 L0L1 | 0 · lamp · ignorar |
| 8 | 217 | 248 | three_phase_sensor | 3F SCMAL0L102A | 3 | 2 | 97 L0L1, 8 02A | — |
| 9 | 34 | 248 | three_phase_sensor | 3F SCMAL0L1104H | 3 | 1 | 53 104H, 97 L0L1 | — |
| 10 | 4 | 248 | three_phase_sensor | 3F SCMAL0L1104 | 3 | 0 | 3 104, 97 L0L1 | — |
| 11 | 129 | 248 | three_phase_sensor | 3F SCMAL0L1104G | 3 | 0 | 37 104G, 97 L0L1 | — |
| 12 | 29 | 248 | three_phase_sensor | 3F SCMAL0L1112H | 3 | 0 | 97 L0L1 | 0 · lamp · ignorar |
| 13 | 94 | 249 | three_phase_sensor | 3F SCMAL0L1104D | 3 | 0 | 44 104D, 97 L0L1 | — |
| 14 | 103 | 249 | three_phase_sensor | 3F SCMAL0L1102L | 3 | 1 | 51 102L, 97 L0L1 | — |
| 15 | 15 | 248 | three_phase_sensor | 3F SCMAL0L1DP03 | 3 | 0 | 7 DP03, 97 L0L1 | 0 · lamp · ignorar |
| 16 | 105 | 248 | three_phase_sensor | 3F SCMAL0L1102HI | 3 | 0 | 21 102HI, 97 L0L1 | — |
| 17 | 135 | 249 | three_phase_sensor | 3F SCMAL0L1113CD | 3 | 0 | 97 L0L1 | — |
| 18 | 139 | 248 | three_phase_sensor | 3F SCMAL0L1102N | 3 | 0 | 43 102N, 97 L0L1 | 0 · lamp · ignorar |
| 19 | 10 | 248 | three_phase_sensor | 3F SCMAL0L1113B | 3 | 1 | 46 113B, 97 L0L1 | — |
| 20 | 251 | 248 | three_phase_sensor | 3F SCMAL0L1113A | 3 | 0 | 97 L0L1 | — |
| 21 | 113 | 249 | three_phase_sensor | 3F SCMAL0L1102B | 3 | 0 | 97 L0L1 | — |
| 22 | 207 | 249 | three_phase_sensor | 3F SCMAL0L1102A | 3 | 0 | 97 L0L1 | — |
| 23 | 224 | 248 | three_phase_sensor | 3F SCMAL0L1105C | 3 | 0 | 97 L0L1 | — |
| 24 | 109 | 249 | three_phase_sensor | 3F SCMAL0L1115A_2 | 3 | 0 | 97 L0L1 | — |
| 25 | 197 | 248 | three_phase_sensor | 3F SCMAL0L1115A | 3 | 0 | 97 L0L1 | — |
| 26 | 137 | 249 | three_phase_sensor | 3F SCMAL0L1116G | 3 | 0 | 35 116G, 97 L0L1 | — |
| 27 | 252 | 248 | three_phase_sensor | 3F SCMAL0L1109C | 3 | 0 | 36 109C, 97 L0L1 | — |
| 28 | 28 | 248 | three_phase_sensor | 3F SCMAL0L1EC005 | 3 | 0 | 9 EC005, 97 L0L1 | 0 · lamp · ignorar |
| 29 | 193 | 249 | three_phase_sensor | 3F SCMAL0L1115K | 3 | 0 | 31 115K, 97 L0L1 | — |
| 30 | 108 | 249 | three_phase_sensor | 3F SCMAL0L1109D | 3 | 0 | 48 109D, 97 L0L1 | — |
| 31 | 152 | 249 | three_phase_sensor | 3F SCMAL0L1110D | 3 | 0 | 39 110D, 97 L0L1 | — |
| 32 | 199 | 249 | three_phase_sensor | 3F SCMAL0L1117A | 3 | 0 | 47 117A, 97 L0L1 | — |
| 33 | 211 | 249 | three_phase_sensor | 3F SCMAL0L1110E | 3 | 0 | 38 110E, 97 L0L1 | — |
| 34 | 179 | 248 | three_phase_sensor | 3F SCMAL0L1115J | 3 | 1 | 40 115J, 97 L0L1 | — |
| 35 | 149 | 248 | three_phase_sensor | 3F SCMAL0L1115H | 3 | 0 | 52 115H, 97 L0L1 | — |
| 36 | 36 | 248 | three_phase_sensor | 3F SCMAL0L1DP06 | 3 | 0 | 10 DP06, 97 L0L1 | — |
| 37 | 37 | 248 | three_phase_sensor | 3F SCMAL0L103C | 3 | 0 | 11 03C, 97 L0L1 | — |
| 38 | 38 | 248 | three_phase_sensor | 3F SCMAL0L1DP07 | 3 | 0 | 12 DP07, 97 L0L1 | — |
| 39 | 39 | 248 | three_phase_sensor | 3F SCMAL0L1EP004 | 3 | 0 | 13 EP004, 97 L0L1 | 0 · lamp · ignorar |
| 40 | 40 | 248 | three_phase_sensor | 3F SCMAL0L1DP01 | 3 | 0 | 97 L0L1, 14 DP01 | 0 · lamp · ignorar |
| 41 | 41 | 248 | three_phase_sensor | 3F SCMAL0L1DP09 | 3 | 0 | 15 DP09, 97 L0L1 | 0 · lamp · ignorar |
| 42 | 42 | 248 | three_phase_sensor | 3F SCMAL0L1DP02 | 3 | 0 | 16 DP02, 97 L0L1 | 0 · lamp · ignorar |
| 43 | 43 | 248 | three_phase_sensor | 3F SCMAL0L1106C | 3 | 0 | 17 106C, 97 L0L1 | — |
| 44 | 44 | 248 | outlet | HIDR. SCMAL0L1106C | 2 | — | 17 106C, 97 L0L1, 98 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1106C |
| 45 | 45 | 248 | three_phase_sensor | 3F 115BCDD1E | 3 | 0 | 18 115BCDD1E, 97 L0L1 | — |
| 46 | 46 | 248 | three_phase_sensor | 3F SCMAL0L1107E | 3 | 1 | 19 107E, 97 L0L1 | — |
| 47 | 47 | 248 | outlet | HIDR. SCMAL0L1107E | 2 | — | 19 107E, 97 L0L1, 98 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1107E x10 |
| 48 | 48 | 248 | three_phase_sensor | 3F SCMAL0L1112DE | 3 | 0 | 20 112DE, 97 L0L1 | 0 · lamp · ignorar |
| 49 | 49 | 248 | three_phase_sensor | 3F SCMAL0L1103H | 3 | 0 | 22 103H, 97 L0L1 | — |
| 50 | 50 | 248 | three_phase_sensor | 3F SCMAL0L1Q104 | 3 | 0 | 23 Q104, 97 L0L1 | 0 · lamp · ignorar |
| 51 | 51 | 248 | three_phase_sensor | 3F SCMAL0L1Q101 | 3 | 0 | 24 Q101, 97 L0L1 | 0 · lamp · ignorar |
| 52 | 52 | 248 | three_phase_sensor | 3F SCMAL0L1Q108 | 3 | 0 | 25 Q108, 97 L0L1 | — |
| 53 | 53 | 248 | three_phase_sensor | 3F SCMAL0L1Q115 | 3 | 0 | 26 Q115, 97 L0L1 | 0 · lamp · ignorar |
| 54 | 54 | 248 | three_phase_sensor | 3F SCMAL0L1DP1 | 3 | 0 | 27 DP1, 97 L0L1 | 0 · lamp · ignorar |
| 55 | 55 | 248 | outlet | HIDR. SCMAL0L1103B | 2 | — | 28 103B, 97 L0L1, 98 agua | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL0L1103B x10 |
| 56 | 56 | 248 | outlet | HIDR. SCMAL0L1112J | 2 | — | 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL0L1112J x10 |
| 57 | 57 | 248 | outlet | HIDR. SCMAL0L1114A | 2 | — | 30 114A, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>0 · lamp · Teste<br>1 · presence_sensor · HIDR. SCMAL0L1114A x10 |
| 58 | 58 | 248 | three_phase_sensor | 3F SCMAL0L1114A | 3 | 0 | 30 114A, 97 L0L1 | 0 · lamp · ignorar |
| 59 | 59 | 248 | outlet | HIDR. SCMAL0L1115HI | 2 | — | 32 115HI, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1115HI x10 |
| 60 | 60 | 248 | outlet | HIDR. SCMAL0L1113A | 2 | — | 33 113A, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1113A x10 |
| 61 | 61 | 248 | outlet | HIDR. SCMAL0L1115A | 2 | — | 34 115A, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1115A x10 |
| 62 | 62 | 248 | outlet | HIDR. SCMAL0L1116G | 2 | — | 35 116G, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1116G x10 |
| 63 | 63 | 248 | outlet | HIDR. SCMAL0L1110D | 2 | — | 39 110D, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1110D x10 |
| 64 | 64 | 248 | outlet | HIDR. SCMAL0L1115J | 2 | — | 40 115J, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1115J x10 |
| 65 | 65 | 248 | outlet | HIDR. SCMAL0L1112H | 2 | — | 41 112H, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL0L1112H x10 |
| 66 | 254 | 249 | three_phase_sensor | 3F SCMAL0L1102C | 3 | 2 | 42 102C, 97 L0L1 | — |
| 67 | 67 | 248 | outlet | HIDR. SCMAL0L1102B | 2 | — | 45 102B, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1102B x10 |
| 68 | 68 | 248 | outlet | HIDR. SCMAL0L1113B | 2 | — | 46 113B, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1113B x10 |
| 69 | 69 | 248 | outlet | HIDR. SCMAL0L1102A x10 | 2 | — | 49 102A, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>0 · lamp · teste<br>1 · flow_sensor · HIDR. SCMAL0L1102A x10 |
| 70 | 70 | 248 | outlet | HIDR. SCMAL0L1105C | 2 | — | 50 105C, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1105C x10 |
| 71 | 71 | 248 | three_phase_sensor | 3F 106AB108AH | 3 | 1 | 97 L0L1, 54 106AB108AH | — |
| 72 | 72 | 248 | outlet | HIDR. 106AB108AH | 2 | — | 98 agua, 54 106AB108AH, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. 106AB108AH |
| 73 | 73 | 248 | outlet | HIDR. SCMAL0L1113CD | 2 | — | 55 113CD, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1113CD x10 |
| 74 | 74 | 248 | three_phase_sensor | 3F SCMAL0L1116BC | 3 | 1 | 97 L0L1, 56 116BC | — |
| 75 | 75 | 248 | outlet | HIDR. SCMAL0L1116BC | 2 | — | 98 agua, 56 116BC, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1116BC x10 |
| 76 | 76 | 248 | three_phase_sensor | 3F SCMAL0L1107D | 3 | 0 | 97 L0L1 | — |
| 77 | 77 | 248 | outlet | HIDR. SCMAL0L1107D | 2 | — | 57 107D, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1107D x10 |
| 78 | 78 | 248 | three_phase_sensor | 3F SCMAL0L1112A | 3 | 0 | 58 112A, 97 L0L1 | 0 · lamp · ignorar |
| 79 | 79 | 248 | three_phase_sensor | 3F SCMAL0L1103DEF | 3 | 0 | 59 103DEF, 97 L0L1 | — |
| 80 | 80 | 248 | three_phase_sensor | 3F SCMAL0L1110BC Golden Tulip | 3 | 0 | 60 110BC, 97 L0L1 | — |
| 81 | 81 | 248 | three_phase_sensor | 3F SCMAL0L1Q104A | 3 | 0 | 61 Q104A, 97 L0L1 | — |
| 82 | 82 | 248 | three_phase_sensor | 3F SCMAL0L1Q102 | 3 | 0 | 62 Q102, 97 L0L1 | 0 · lamp · ignorar |
| 83 | 83 | 248 | three_phase_sensor | 3F SCMAL0L1Q103G | 3 | 0 | 63 Q103G, 97 L0L1 | 0 · lamp · ignorar |
| 84 | 84 | 248 | three_phase_sensor | 3F SCMAL0L1Q116A | 3 | 0 | 64 Q116A, 97 L0L1 | 0 · lamp · ignorar |
| 85 | 85 | 248 | outlet | HIDR. 104ABCJKL | 2 | — | 65 104ABCJKL, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. 104ABCJKL x10 |
| 86 | 86 | 248 | three_phase_sensor | 3F 104ABCJKL | 3 | 1 | 65 104ABCJKL, 97 L0L1 | 0 · lamp · ignorar |
| 87 | 87 | 248 | outlet | HIDR. SCMAL0L1107A | 2 | — | 98 agua, 66 107A, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1107A x10 |
| 88 | 88 | 248 | three_phase_sensor | 3F SCMAL0L1107A | 3 | 1 | 97 L0L1, 66 107A | — |
| 89 | 89 | 248 | outlet | HIDR. SCMAL0L1110A | 2 | — | 67 110A, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1110A x10 |
| 90 | 90 | 248 | outlet | HIDR. SCMAL0L1114B | 2 | — | 68 114B, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1114B |
| 92 | 92 | 248 | three_phase_sensor | 3F SCMAL0L1114B | 3 | 1 | 68 114B, 97 L0L1 | — |
| 93 | 93 | 248 | three_phase_sensor | 3F SCMAL0L1105D | 3 | 0 | 69 105D, 97 L0L1 | — |
| 95 | 95 | 248 | three_phase_sensor | 3F SCMAL0L1116F | 3 | 1 | 70 116F, 97 L0L1 | — |
| 96 | 96 | 248 | three_phase_sensor | 3F SCMAL0L1107C.old | 3 | 0 | 97 L0L1 | 0 · lamp · ignorar |
| 97 | 97 | 248 | outlet | HIDR. SCMAL0L1107C | 2 | — | 71 107C, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1107C x10 |
| 98 | 98 | 248 | three_phase_sensor | 3F SCMAL0L1102JK | 3 | 0 | 72 102JK, 97 L0L1 | 0 · lamp · ignorar |
| 99 | 99 | 248 | three_phase_sensor | 3F SCMAL0L1103BC | 3 | 1 | 73 103BC, 97 L0L1 | 0 · lamp · ignorar |
| 100 | 100 | 248 | three_phase_sensor | 3F SCMAL0L1Q107 | 3 | 0 | 97 L0L1 | 0 · lamp · ignorar |
| 101 | 101 | 248 | outlet | HIDR. SCMAL0L1Q107 | 2 | — | 74 Q107, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL0L1Q107 x10 |
| 102 | 102 | 248 | three_phase_sensor | 3F SCMAL0L1Q104B | 3 | 0 | 75 Q104B, 97 L0L1 | — |
| 104 | 104 | 248 | three_phase_sensor | 3F SCMAL0L1Q104B_2 | 3 | 0 | 75 Q104B, 97 L0L1 | 0 · lamp · ignorar |
| 106 | 106 | 248 | three_phase_sensor | 3F SCMAL0L1Q113 | 3 | 0 | 97 L0L1 | 0 · lamp · ignorar |
| 110 | 110 | 248 | outlet | HIDR. SCMAL0L1105AB | 2 | — | 77 105AB, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1105AB x10 |
| 111 | 111 | 248 | outlet | HIDR. SCMAL0L1107B | 2 | — | 78 107B, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1107B x10 |
| 112 | 112 | 248 | three_phase_sensor | 3F SCMAL0L1107B | 3 | 0 | 78 107B, 97 L0L1 | — |
| 114 | 114 | 248 | outlet | HIDR. SCMAL0L1114C x10 | 2 | — | 79 114C, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1114C x10 |
| 115 | 115 | 248 | three_phase_sensor | 3F SCMAL0L1114C | 3 | 0 | 79 114C, 97 L0L1 | — |
| 116 | 116 | 248 | three_phase_sensor | 3F SCMAL0L1109A | 3 | 0 | 80 109A, 97 L0L1 | — |
| 117 | 117 | 248 | three_phase_sensor | 3F SCMAL0L1103A | 3 | 0 | 81 103A, 97 L0L1 | — |
| 118 | 118 | 248 | three_phase_sensor | 3F SCMAL0L1Q109 | 3 | 0 | 82 Q109, 97 L0L1 | — |
| 119 | 119 | 248 | three_phase_sensor | 3F SCMAL0L1Q105 | 3 | 0 | 83 Q105, 97 L0L1 | — |
| 120 | 120 | 248 | three_phase_sensor | 3F SCMAL0L1Q110C | 3 | 0 | 84 Q110C, 97 L0L1 | 0 · lamp · ignorar |
| 121 | 121 | 248 | three_phase_sensor | 3F SCMAL0L1DP103G | 3 | 0 | 85 DP103G, 97 L0L1 | 0 · lamp · ignorar |
| 122 | 122 | 248 | outlet | HIDR. SCMAL0L1102CDE | 2 | — | 86 102CDE, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1102CDE |
| 123 | 123 | 248 | outlet | HIDR. SCMAL0L1114D | 2 | — | 87 114D, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1114D x10 |
| 124 | 124 | 248 | three_phase_sensor | 3F SCMAL0L1114D | 3 | 0 | 87 114D, 97 L0L1 | — |
| 125 | 125 | 248 | three_phase_sensor | 3F SCMAL0L1112FG | 3 | 0 | 88 112FG, 97 L0L1 | 0 · lamp · ignorar |
| 126 | 126 | 248 | three_phase_sensor | 3F SCMAL0L1109B | 3 | 0 | 89 109B, 97 L0L1 | 0 · lamp · ignorar |
| 127 | 127 | 248 | three_phase_sensor | 3F SCMAL0L1Q114 | 3 | 0 | 90 Q114, 97 L0L1 | — |
| 128 | 128 | 248 | three_phase_sensor | 3F SCMAL0L1103G | 3 | 0 | 91 103G, 97 L0L1 | 0 · lamp · ignorar |
| 130 | 130 | 248 | three_phase_sensor | 3F SCMAL0L1Q102A | 3 | 0 | 92 Q102A, 97 L0L1 | — |
| 131 | 131 | 248 | three_phase_sensor | 3F SCMAL0L1Q103 | 3 | 0 | 97 L0L1 | 0 · lamp · ignorar |
| 132 | 132 | 248 | outlet | HIDR. SCMAL0L1Q103 | 2 | — | 93 Q103, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL0L1Q103 |
| 133 | 133 | 248 | three_phase_sensor | 3F SCMAL0L1Q110F | 3 | 0 | 94 Q110F, 97 L0L1 | 0 · lamp · ignorar |
| 134 | 134 | 248 | outlet | HIDR. SCMAL0L1102LM | 2 | — | 95 102LM, 98 agua, 97 L0L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1102LM x10 |
| 136 | 136 | 248 | three_phase_sensor | 3F SCMAL0L1116ADE | 3 | 0 | 96 116ADE, 97 L0L1 | 0 · lamp · ignorar |
| 138 | 138 | 248 | three_phase_sensor | 3F SCMAL0L1Q110 | 3 | 0 | 1 Q110, 97 L0L1 | 0 · lamp · ignorar |
| 139 | 56 | 249 | outlet | HIDR. SCMAL0L1105D | 2 | — | 69 105D, 97 L0L1, 98 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L1105D x10 |
| 140 | 218 | 248 | outlet | HIDR. SCMAL0L102A | 2 | — | 97 L0L1, 8 02A, 98 agua | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL0L102A x10 |
| 141 | 84 | 249 | outlet | HIDR. SCMAL0L1104H | 2 | — | 53 104H, 97 L0L1, 98 agua | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL0L1104H x10 |
| 142 | 218 | 249 | three_phase_sensor | 3F SCMAL0L1Q113 | 3 | 0 | 97 L0L1, 76 Q113 | 0 · lamp · ignorar |
| 143 | 219 | 248 | outlet | HIDR. SCMAL0L1103DEF | 2 | — | 59 103DEF, 97 L0L1 | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMAL0L1103DEF x10 |
| 144 | 137 | 248 | three_phase_sensor | 3F SCMALinplayVR | 3 | — | 99 InplayVRl1, 97 L0L1 | — |
| 145 | 139 | 249 | three_phase_sensor | 3F SCMAL001ABodytech x80 x80A | 3 | — | 97 L0L1, 100 `Bodytech ` ⚠ espaço | — |
| 146 | 65 | 249 | three_phase_sensor | 3F SCMADPChiquinho_L1 | 3 | — | 97 L0L1, 14 DP01 | — |
| 147 | 25 | 248 | three_phase_sensor | `Q102 Oficial ` ⚠ espaço | 3 | — | 62 Q102, 97 L0L1 | — |
| 148 | 63 | 249 | three_phase_sensor | 3F SCMAL0L1107C | 3 | — | 71 107C | — |
| 149 | 235 | 248 | three_phase_sensor | 3FSMAL1L0105A | 3 | — | 101 105A | — |
| 150 | 7 | 249 | outlet | MQTT Sync - 45250d44-bad0-4071-aaa0-8091cfb12691 | 1 | — | 102 MQTT Sync - 45250d44-bad0-4071-aaa0-8091cfb12691 | 0 · plug · MQTT Sync - 45250d44-bad0-4071-aaa0-8091cfb12691 |
| 151 | 238 | 249 | three_phase_sensor | Golden Tulip | 3 | — | ⚠ sem ambient | — |
| 153 | 180 | 248 | three_phase_sensor | `Golden Tulip ` ⚠ espaço | 3 | — | ⚠ sem ambient | — |
| 154 | 21 | 249 | three_phase_sensor | `110bc Golden Tulip ` ⚠ espaço | 3 | — | ⚠ sem ambient | — |
| 155 | 60 | 249 | three_phase_sensor | `110bc Golden Tulip ` ⚠ espaço | 3 | — | ⚠ sem ambient | — |
| 156 | 211 | 248 | three_phase_sensor | `110bc Golden Tulip ` ⚠ espaço | 3 | — | ⚠ sem ambient | — |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | Q110 | 138 |
| 2 | 101 | 1 |
| 3 | 104 | 10 |
| 4 | 111 | 3 |
| 5 | 115 | 5 |
| 6 | 01A | 6 |
| 7 | DP03 | 15 |
| 8 | 02A | 8, 140 |
| 9 | EC005 | 28 |
| 10 | DP06 | 36 |
| 11 | 03C | 37 |
| 12 | DP07 | 38 |
| 13 | EP004 | 39 |
| 14 | DP01 | 40, 146 |
| 15 | DP09 | 41 |
| 16 | DP02 | 42 |
| 17 | 106C | 43, 44 |
| 18 | 115BCDD1E | 45 |
| 19 | 107E | 46, 47 |
| 20 | 112DE | 48 |
| 21 | 102HI | 16 |
| 22 | 103H | 49 |
| 23 | Q104 | 50 |
| 24 | Q101 | 51 |
| 25 | Q108 | 52 |
| 26 | Q115 | 53 |
| 27 | DP1 | 54 |
| 28 | 103B | 55 |
| 29 | 112J | 7 |
| 30 | 114A | 57, 58 |
| 31 | 115K | 29 |
| 32 | 115HI | 59 |
| 33 | 113A | 60 |
| 34 | 115A | 61 |
| 35 | 116G | 26, 62 |
| 36 | 109C | 27 |
| 37 | 104G | 11 |
| 38 | 110E | 33 |
| 39 | 110D | 31, 63 |
| 40 | 115J | 34, 64 |
| 41 | 112H | 65 |
| 42 | 102C | 66 |
| 43 | 102N | 18 |
| 44 | 104D | 13 |
| 45 | 102B | 67 |
| 46 | 113B | 19, 68 |
| 47 | 117A | 32 |
| 48 | 109D | 30 |
| 49 | 102A | 69 |
| 50 | 105C | 70 |
| 51 | 102L | 14 |
| 52 | 115H | 35 |
| 53 | 104H | 9, 141 |
| 54 | 106AB108AH | 71, 72 |
| 55 | 113CD | 73 |
| 56 | 116BC | 74, 75 |
| 57 | 107D | 77 |
| 58 | 112A | 78 |
| 59 | 103DEF | 79, 143 |
| 60 | 110BC | 80 |
| 61 | Q104A | 81 |
| 62 | Q102 | 82, 147 |
| 63 | Q103G | 83 |
| 64 | Q116A | 84 |
| 65 | 104ABCJKL | 85, 86 |
| 66 | 107A | 87, 88 |
| 67 | 110A | 89 |
| 68 | 114B | 90, 92 |
| 69 | 105D | 93, 139 |
| 70 | 116F | 95 |
| 71 | 107C | 97, 148 |
| 72 | 102JK | 98 |
| 73 | 103BC | 99 |
| 74 | Q107 | 101 |
| 75 | Q104B | 102, 104 |
| 76 | Q113 | 142 |
| 77 | 105AB | 110 |
| 78 | 107B | 111, 112 |
| 79 | 114C | 114, 115 |
| 80 | 109A | 116 |
| 81 | 103A | 117 |
| 82 | Q109 | 118 |
| 83 | Q105 | 119 |
| 84 | Q110C | 120 |
| 85 | DP103G | 121 |
| 86 | 102CDE | 122 |
| 87 | 114D | 123, 124 |
| 88 | 112FG | 125 |
| 89 | 109B | 126 |
| 90 | Q114 | 127 |
| 91 | 103G | 128 |
| 92 | Q102A | 130 |
| 93 | Q103 | 132 |
| 94 | Q110F | 133 |
| 95 | 102LM | 134 |
| 96 | 116ADE | 136 |
| 97 | L0L1 | 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 92, 93, 95, 96, 97, 98, 99, 100, 101, 102, 104, 106, 110, 111, 112, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 130, 131, 132, 133, 134, 136, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147 |
| 98 | agua | 1, 3, 5, 44, 47, 55, 56, 57, 59, 60, 61, 62, 63, 64, 65, 67, 68, 69, 70, 72, 73, 75, 77, 85, 87, 89, 90, 97, 101, 110, 111, 114, 122, 123, 132, 134, 139, 140, 141 |
| 99 | InplayVRl1 | 144 |
| 100 | `Bodytech ` ⚠ espaço | 145 |
| 101 | 105A | 149 |
| 102 | MQTT Sync - 45250d44-bad0-4071-aaa0-8091cfb12691 | 150 |
