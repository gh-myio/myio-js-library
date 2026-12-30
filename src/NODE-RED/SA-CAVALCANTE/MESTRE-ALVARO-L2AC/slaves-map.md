# Slaves Map — Mestre Álvaro — L2AC (Sá Cavalcante)

> Central: **Mestre Álvaro — L2AC (Sá Cavalcante)** · Gateway `d3202744-05dd-46d1-af33-495e9a2ecd52` · Central ID `—` · Frequência `—`
> IPv6: `200:8b:483c:9008:1184:caec:41b1:fa28`
> Total slaves: **199** · channels: **101** · ambients: **92** · `ambients_rfir_slaves_rel`: **429** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-12-30 19:56 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 144 · `outlet` 55

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ✅ `d3202744-05dd-46d1-af33-495e9a2ecd52` |
| `CENTRAL_ID` | ✅ `[27,95,1,2]` |
| `FREQUENCY` | ✅ `100` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 1 | 1 | 248 | outlet | HIDR. SCMAL2AC203 x10 | 2 | — | 85 agua, 1 203, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2AC203 x10 |
| 2 | 2 | 248 | three_phase_sensor | 3F SCMAL2AC201B | 3 | 0 | 2 201B, 80 L26AC | — |
| 3 | 3 | 248 | three_phase_sensor | 3F SCMAL2AC201IJ | 3 | 0 | 3 201IJ, 80 L26AC | — |
| 4 | 4 | 248 | three_phase_sensor | 3F SCMAL2AC201QR | 3 | 0 | 4 201QR, 80 L26AC | 0 · lamp · ignorar |
| 5 | 5 | 248 | three_phase_sensor | 3F SCMAL2AC202C | 3 | 0 | 5 202C, 80 L26AC | — |
| 6 | 6 | 248 | three_phase_sensor | 3F SCMAL2AC205KL | 3 | 0 | 6 205KL, 80 L26AC | — |
| 7 | 7 | 248 | outlet | HIDR. SCMAL2AC205KL | 2 | — | 6 205KL, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2AC205KL |
| 8 | 8 | 248 | three_phase_sensor | 3F SCMAL2AC207A | 3 | 0 | 7 207A, 80 L26AC | 0 · lamp · ignorar |
| 9 | 9 | 248 | three_phase_sensor | 3F SCMAL2AC207J | 3 | 0 | 8 207J, 80 L26AC | — |
| 10 | 10 | 248 | three_phase_sensor | 3F SCMAL2AC208FGHI | 3 | 0 | 9 208FGHI, 80 L26AC | — |
| 11 | 11 | 248 | three_phase_sensor | 3F SCMAL2AC209F | 3 | 0 | 10 209F, 80 L26AC | — |
| 12 | 12 | 248 | three_phase_sensor | 3F SCMAL2AC210J | 3 | 0 | 11 210J, 80 L26AC | — |
| 13 | 13 | 248 | three_phase_sensor | 3F SCMAL2ACQ200A | 3 | 0 | 12 Q200A, 80 L26AC | 0 · lamp · ignorar |
| 14 | 14 | 248 | three_phase_sensor | 3F SCMAL2ACQ203 | 3 | 0 | 13 Q203, 80 L26AC | — |
| 15 | 15 | 248 | three_phase_sensor | 3F SCMAL2ACQ210 | 3 | 0 | 80 L26AC, 14 Q210 | — |
| 16 | 16 | 248 | outlet | HIDR. SCMAL2ACQ210 | 2 | — | 14 Q210, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACQ210 x10 |
| 17 | 17 | 248 | three_phase_sensor | 3F SCMAL2ACQ213 | 3 | 0 | 15 Q213, 80 L26AC | — |
| 18 | 18 | 248 | three_phase_sensor | 3F SCMAL2ACCM210HI | 3 | 0 | 16 CM210HI, 80 L26AC | — |
| 19 | 19 | 248 | outlet | HIDR. SCMAL2AC201A | 2 | — | 17 201A, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2AC201A x10 |
| 20 | 20 | 248 | outlet | HIDR. SCMAL2AC205BC | 2 | — | 18 205BC, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2AC205BC x10 |
| 21 | 21 | 248 | three_phase_sensor | 3F SCMAL2AC205BC | 3 | 1 | 80 L26AC, 18 205BC | — |
| 22 | 22 | 248 | three_phase_sensor | 3F SCMAL2AC201C | 3 | 2 | 19 201C, 80 L26AC | — |
| 23 | 23 | 248 | outlet | HIDR. SCMAL2AC201C | 2 | — | 19 201C, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2AC201C x10 |
| 24 | 24 | 248 | three_phase_sensor | 3F SCMAL2AC201KLM | 3 | 0 | 20 201KLM, 80 L26AC | — |
| 25 | 25 | 248 | three_phase_sensor | 3F SCMAL2AC201S | 3 | 0 | 21 201S, 80 L26AC | 0 · lamp · ignorar |
| 26 | 26 | 248 | three_phase_sensor | 3F 203DEFGHIN | 3 | 1 | 22 203DEFGHIN, 80 L26AC | — |
| 27 | 27 | 248 | three_phase_sensor | 3F SCMAL2AC205MN x40 x40A | 3 | 0 | 80 L26AC, 23 205MN | — |
| 28 | 28 | 248 | outlet | HIDR. SCMAL2AC205MN | 2 | — | 23 205MN, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2AC205MN x10 |
| 29 | 29 | 248 | three_phase_sensor | 3F SCMAL2AC207B | 3 | 0 | 24 207B, 80 L26AC | — |
| 30 | 30 | 248 | three_phase_sensor | 3F SCMAL2AC208A | 3 | 0 | 25 208A, 80 L26AC | — |
| 31 | 31 | 248 | three_phase_sensor | 3F SCMAL2AC208J | 3 | 0 | 26 208J, 80 L26AC | 0 · lamp · ignorar |
| 32 | 32 | 248 | three_phase_sensor | 3F SCMAL2AC209GH | 3 | 0 | 27 209GH, 80 L26AC | — |
| 33 | 33 | 248 | three_phase_sensor | 3F SCMAL2AC212A | 3 | 0 | 28 212A, 80 L26AC | 0 · lamp · ignorar |
| 34 | 34 | 248 | three_phase_sensor | 3F SCMAL2ACQ201 | 3 | 0 | 29 Q201, 80 L26AC | — |
| 35 | 35 | 248 | three_phase_sensor | 3F SCMAL2ACQ203B | 3 | 0 | 30 Q203B, 80 L26AC | — |
| 36 | 36 | 248 | three_phase_sensor | 3F SCMAL2ACQ210A | 3 | 0 | 31 Q210A, 80 L26AC | 0 · lamp · ignorar |
| 37 | 37 | 248 | three_phase_sensor | 3F SCMAL2ACQ213A | 3 | 0 | 32 Q213A, 80 L26AC | 0 · lamp · ignorar |
| 38 | 38 | 248 | three_phase_sensor | 3F SCMAL2ACD210D | 3 | 0 | 33 D210D, 80 L26AC | — |
| 39 | 39 | 248 | three_phase_sensor | 3F SCMAL2ACEC213A | 3 | 0 | 34 EC213A, 80 L26AC | 0 · lamp · ignorar |
| 40 | 40 | 248 | outlet | HIDR. SCMAL2AC205HIJ | 2 | — | 35 205HIJ, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2AC205HIJ x10 |
| 41 | 41 | 248 | three_phase_sensor | 3F SCMAL2AC205HIJ | 3 | 1 | 80 L26AC, 35 205HIJ | — |
| 42 | 42 | 248 | three_phase_sensor | 3F SCMAL2AC201D | 3 | 0 | 36 201D, 80 L26AC | 0 · lamp · ignorar |
| 43 | 43 | 248 | three_phase_sensor | 3F SCMAL2AC201N | 3 | 0 | 37 201N, 80 L26AC | — |
| 44 | 44 | 248 | three_phase_sensor | 3F SCMAL2AC201STUV | 3 | 0 | 80 L26AC, 38 201STUV | — |
| 45 | 45 | 248 | outlet | HIDR. SCMAL2AC201STUV | 2 | — | 38 201STUV, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2AC201STUV x10 |
| 46 | 46 | 248 | three_phase_sensor | 3F SCMAL2AC206A | 3 | 0 | 39 206A, 80 L26AC | — |
| 47 | 47 | 248 | three_phase_sensor | 3F SCMAL2AC207CDE | 3 | 0 | 40 207CDE, 80 L26AC | — |
| 48 | 48 | 248 | three_phase_sensor | 3F SCMAL2AC208BC | 3 | 0 | 41 208BC, 80 L26AC | 0 · lamp · ignorar |
| 49 | 49 | 248 | three_phase_sensor | 3F SCMAL2AC209A | 3 | 0 | 42 209A, 80 L26AC | 0 · lamp · ignorar |
| 50 | 50 | 248 | three_phase_sensor | 3F SCMAL2AC210BC | 3 | 0 | 43 210BC, 80 L26AC | 0 · lamp · ignorar |
| 51 | 51 | 248 | three_phase_sensor | 3F SCMAL2AC213BCD | 3 | 0 | 44 213BCD, 80 L26AC | — |
| 52 | 52 | 248 | three_phase_sensor | 3F SCMAL2ACQ201B | 3 | 0 | 45 Q201B, 80 L26AC | 0 · lamp · ignorar |
| 53 | 53 | 248 | three_phase_sensor | 3F SCMAL2ACQ203C | 3 | 0 | 46 Q203C, 80 L26AC | 0 · lamp · ignorar |
| 54 | 54 | 248 | three_phase_sensor | 3F SCMAL2ACQ211 | 3 | 0 | 47 Q211, 80 L26AC | — |
| 55 | 55 | 248 | three_phase_sensor | 3F SCMAL2ACD210F | 3 | 0 | 48 D210F, 80 L26AC | 0 · lamp · ignorar |
| 56 | 56 | 248 | outlet | HIDR. SCMAL2AC201GH | 2 | — | 49 201GH, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2AC201GH x10 |
| 57 | 57 | 248 | three_phase_sensor | 3F SCMAL2AC201GH | 3 | 0 | 49 201GH, 80 L26AC | — |
| 58 | 58 | 248 | three_phase_sensor | 3F SCMAL2AC201EF | 3 | 0 | 50 201EF, 80 L26AC | 0 · lamp · ignorar |
| 59 | 59 | 248 | three_phase_sensor | 3F SCMAL2AC201O | 3 | 0 | 51 201O, 80 L26AC | 0 · lamp · ignorar |
| 60 | 60 | 248 | three_phase_sensor | 3F SCMAL2AC202A | 3 | 0 | 52 202A, 80 L26AC | — |
| 61 | 61 | 248 | three_phase_sensor | 3F SCMAL2AC205DEFG | 3 | 0 | 80 L26AC, 53 205DEFG | — |
| 62 | 62 | 248 | three_phase_sensor | 3F SCMAL2AC206G | 3 | 0 | 54 206G, 80 L26AC | — |
| 63 | 63 | 248 | three_phase_sensor | 3F SCMAL2AC207FGH | 3 | 0 | 55 207FGH, 80 L26AC | — |
| 64 | 64 | 248 | three_phase_sensor | 3F SCMAL2AC208CDE | 3 | 0 | 56 208CDE, 80 L26AC | — |
| 65 | 65 | 248 | three_phase_sensor | 3F SCMAL2AC209BCD | 3 | 0 | 57 209BCD, 80 L26AC | — |
| 66 | 66 | 248 | three_phase_sensor | 3F SCMAL2AC210E | 3 | 0 | 58 210E, 80 L26AC | — |
| 67 | 67 | 248 | three_phase_sensor | 3F SCMAL2AC213A INATIVADO | 3 | 0 | 59 213A, 80 L26AC | 0 · lamp · ignorar |
| 68 | 68 | 248 | three_phase_sensor | 3F SCMAL2ACQ201W | 3 | 0 | 60 Q201W, 80 L26AC | — |
| 69 | 69 | 248 | three_phase_sensor | 3F SCMAL2ACQ205 | 3 | 0 | 61 Q205, 80 L26AC | — |
| 70 | 70 | 248 | three_phase_sensor | 3F SCMAL2ACQ211A | 3 | 0 | 62 Q211A, 80 L26AC | — |
| 71 | 71 | 248 | three_phase_sensor | 3F SCMAL2AC201P | 3 | 0 | 63 201P, 80 L26AC | 0 · lamp · ignorar |
| 72 | 72 | 248 | three_phase_sensor | 3F SCMAL2AC202B | 3 | 0 | 64 202B, 80 L26AC | 0 · lamp · ignorar |
| 73 | 73 | 248 | three_phase_sensor | 3F SCMAL2AC212BCD | 3 | 0 | 65 212BCD, 80 L26AC | — |
| 74 | 74 | 248 | outlet | HIDR. SCMAL2AC212BCD x10 | 2 | — | 65 212BCD, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2AC212BCD x10 |
| 75 | 75 | 248 | three_phase_sensor | 3F SCMAL2AC207I | 3 | 0 | 66 207I, 80 L26AC | — |
| 76 | 76 | 248 | three_phase_sensor | 3F SCMAL2AC208D | 3 | 0 | 67 208D, 80 L26AC | 0 · lamp · ignorar |
| 77 | 77 | 248 | three_phase_sensor | 3F SCMAL2AC209E | 3 | 0 | 68 209E, 80 L26AC | — |
| 78 | 78 | 248 | outlet | HIDR. SCMAL2AC209E | 2 | — | 68 209E, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2AC209E x10 |
| 79 | 79 | 248 | three_phase_sensor | 3F SCMAL2AC210G | 3 | 0 | 69 210G, 80 L26AC | — |
| 80 | 80 | 248 | three_phase_sensor | 3F SCMAL2ACQ202 | 3 | 0 | 80 L26AC, 70 Q202 | — |
| 81 | 81 | 248 | three_phase_sensor | 3F SCMAL2ACQ207A | 3 | 0 | 80 L26AC, 71 Q207A | — |
| 82 | 82 | 248 | three_phase_sensor | 3F SCMAL2ACQ212 | 3 | 0 | 80 L26AC, 72 Q212 | 0 · lamp · ignorar |
| 83 | 83 | 248 | three_phase_sensor | 3F SCMAL2ACEL1 | 3 | 0 | 73 ELEVADORES, 80 L26AC | — |
| 84 | 84 | 248 | three_phase_sensor | 3F SCMAL2ACEL6 | 3 | 0 | 73 ELEVADORES, 80 L26AC | — |
| 85 | 85 | 248 | three_phase_sensor | 3F ELEV. SCMAL2ACEL2 | 3 | 1 | 73 ELEVADORES, 80 L26AC | — |
| 86 | 86 | 248 | three_phase_sensor | 3F SCMAL2ACEL7 | 3 | 0 | 73 ELEVADORES, 80 L26AC | — |
| 87 | 87 | 248 | three_phase_sensor | 3F SCMAL2ACEL3 | 3 | 1 | 73 ELEVADORES, 80 L26AC | — |
| 88 | 88 | 248 | three_phase_sensor | 3F SCMAL2ACEL4 | 3 | 0 | 73 ELEVADORES, 80 L26AC | — |
| 89 | 89 | 248 | three_phase_sensor | 3F SCMAL2ACEL5 | 3 | 1 | 73 ELEVADORES, 80 L26AC | — |
| 90 | 193 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 01 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 91 | 91 | 248 | three_phase_sensor | 3F ESRL. Sem definição | 3 | 0 | 80 L26AC | 0 · lamp · ignorar |
| 92 | 92 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 03 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 93 | 93 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 04 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 94 | 94 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 05 | 3 | 0 | 80 L26AC, 74 ESCADASROLANTES | — |
| 95 | 95 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 06 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 96 | 96 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 07 | 3 | 0 | 80 L26AC, 74 ESCADASROLANTES | — |
| 97 | 97 | 248 | three_phase_sensor | 3F SCMAL2ACBOMBI1 | 3 | 2 | 75 BOMBASINCENDIO, 80 L26AC | 0 · lamp · ignorar |
| 98 | 98 | 248 | three_phase_sensor | 3F SCMAL2ACBOMBI2 | 3 | 0 | 75 BOMBASINCENDIO, 80 L26AC | — |
| 99 | 99 | 248 | three_phase_sensor | 3F SCMAL2ACBOMBH2 | 3 | 0 | 76 BOMBASHIDRAULICAS, 80 L26AC | — |
| 100 | 100 | 248 | three_phase_sensor | 3F SCMAL2ACBOMBH3 | 3 | 0 | 76 BOMBASHIDRAULICAS, 80 L26AC | — |
| 101 | 101 | 248 | three_phase_sensor | 3F SCMAL2ACBOMBH4 | 3 | 0 | 76 BOMBASHIDRAULICAS, 80 L26AC | 0 · lamp · ignorar |
| 102 | 102 | 248 | three_phase_sensor | 3F SCMAL2ACBOMBH5 | 3 | 0 | 76 BOMBASHIDRAULICAS, 80 L26AC | 0 · lamp · ignorar |
| 103 | 103 | 248 | three_phase_sensor | 3F SCMAL2ACBOMBH1 | 3 | 0 | 76 BOMBASHIDRAULICAS, 80 L26AC | 0 · lamp · ignorar |
| 104 | 104 | 248 | three_phase_sensor | 3F SCMAL2ACBOMBH6 | 3 | 0 | 76 BOMBASHIDRAULICAS, 80 L26AC | — |
| 105 | 105 | 248 | outlet | HIDR. SCMAL2ACACHINABAL1 | 2 | — | 77 HIDROMETROS, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHINABAL1 x10 |
| 106 | 106 | 248 | outlet | HIDR. SCMAL2ACACHICEBAL3 | 2 | — | 77 HIDROMETROS, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHICEBAL3 |
| 107 | 107 | 248 | outlet | HIDR. SCMAL2ACACHITA | 2 | — | 77 HIDROMETROS, 85 agua, 90 Achinatore, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHITA x10 |
| 108 | 108 | 248 | outlet | HIDR. SCMAL2ACACHICI | 2 | — | 77 HIDROMETROS, 85 agua, 90 Achinatore, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHICI |
| 109 | 109 | 248 | outlet | HIDR. SCMAL2ACACHICEBAL1 | 2 | — | 77 HIDROMETROS, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>0 · lamp · check<br>0 · lamp · check<br>1 · flow_sensor · HIDR. SCMAL2ACACHICEBAL1 |
| 110 | 110 | 248 | outlet | HIDR. SCMAL2ACACHINABAL3 | 2 | — | 77 HIDROMETROS, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHINABAL3 x10 |
| 111 | 111 | 248 | outlet | HIDR. SCMAL2ACACHITACETORE | 2 | — | 77 HIDROMETROS, 85 agua, 90 Achinatore, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHITACETORE |
| 112 | 112 | 248 | outlet | HIDR. SCMAL2ACACHICEBAL2 | 2 | — | 77 HIDROMETROS, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHICEBAL2 |
| 113 | 113 | 248 | outlet | HIDR. SCMAL2ACACHIPRNA | 2 | — | 77 HIDROMETROS, 85 agua, 90 Achinatore, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHIPRNA x10 |
| 114 | 114 | 248 | outlet | HIDR. SCMAL2ACACHIPUÁGCOUR | 2 | — | 77 HIDROMETROS, 85 agua, 87 Agua Chiller, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHIPUÁGCOUR x10 |
| 115 | 115 | 248 | outlet | HIDR. SCMAL2ACACHINABAL2 | 2 | — | 77 HIDROMETROS, 85 agua, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHINABAL2 |
| 116 | 116 | 248 | outlet | HIDR. SCMAL2ACACHIPUÁGCOUR_2 | 2 | — | 77 HIDROMETROS, 85 agua, 87 Agua Chiller, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHIPUÁGCOUR_2 x10 |
| 117 | 117 | 248 | outlet | HIDR. SCMAL2ACACHINATORE | 2 | — | 77 HIDROMETROS, 85 agua, 90 Achinatore, 80 L26AC | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMAL2ACACHINATORE |
| 118 | 118 | 248 | three_phase_sensor | 3F Desativado_13-09-2026_SCMAL2AC Trafo Entrada Shopping x4344 x48A x90.5V | 3 | 0 | 78 TRAFO, 80 L26AC | — |
| 119 | 119 | 248 | three_phase_sensor | 3F SCMAL2ACCAGC2 x200 x200A | 3 | 0 | 79 CHILLERS, 81 CAG, 80 L26AC | — |
| 120 | 120 | 248 | three_phase_sensor | 3F SCMAL2ACCAGC x200 x200A | 3 | 0 | 79 CHILLERS, 81 CAG, 80 L26AC | — |
| 121 | 121 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACCAGBAG-P 01 | 3 | 0 | 81 CAG, 80 L26AC | — |
| 122 | 122 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACCAGBAG-P 02 | 3 | 0 | 81 CAG, 80 L26AC | — |
| 123 | 123 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACCAGBAG-P R | 3 | 0 | 81 CAG, 80 L26AC | — |
| 124 | 124 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACCAGBAG-S 01 | 3 | 0 | 81 CAG, 80 L26AC | — |
| 125 | 125 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACCAGBAG-S 02 | 3 | 0 | 80 L26AC, 81 CAG | — |
| 126 | 126 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACCAGBAG-S R | 3 | 0 | 81 CAG, 80 L26AC | — |
| 127 | 127 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACCAGBAG-C 01 | 3 | 2 | 81 CAG, 80 L26AC | — |
| 128 | 128 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACCAGBAG-C 02 | 3 | 2 | 81 CAG, 80 L26AC | — |
| 129 | 129 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACCAGBAG-C R | 3 | 1 | 81 CAG, 80 L26AC | — |
| 130 | 130 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 08 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 131 | 131 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 09 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 132 | 132 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 10 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 133 | 133 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 11 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 134 | 134 | 248 | outlet | TEMP. SCMAL2ACAC-Temp1 | 2 | — | 82 Temperatura, 80 L26AC | 0 · lamp · check |
| 135 | 135 | 248 | outlet | TEMP. SCMAL2ACAC-Temp2 | 2 | — | 82 Temperatura, 85 agua, 80 L26AC | 0 · lamp · check |
| 136 | 136 | 248 | outlet | TEMP. SCMAL2ACAC-Temp3 | 2 | — | 82 Temperatura, 85 agua, 80 L26AC | 0 · lamp · check |
| 137 | 137 | 248 | outlet | TEMP. SCMAL2ACAC-Temp4 | 2 | — | 82 Temperatura, 85 agua, 80 L26AC | 0 · lamp · check |
| 138 | 138 | 248 | outlet | TEMP. SCMAL2ACAC-Temp5 | 2 | — | 85 agua, 82 Temperatura, 80 L26AC | 0 · lamp · check |
| 139 | 139 | 248 | outlet | TEMP. SCMAL2ACAC-Temp6 | 2 | — | 82 Temperatura, 80 L26AC | 0 · presence_sensor · `Energia ` ⚠ espaço |
| 140 | 140 | 248 | outlet | TEMP. SCMAL2ACAC-Temp7 | 2 | — | 82 Temperatura, 80 L26AC | 0 · lamp · check |
| 141 | 141 | 248 | outlet | TEMP. SCMAL2ACAC-Temp8 | 2 | — | 82 Temperatura, 85 agua, 80 L26AC | 0 · lamp · check |
| 142 | 142 | 248 | outlet | TEMP. SCMAL2ACAC-Temp9 | 2 | — | 82 Temperatura, 80 L26AC | 0 · lamp · check |
| 143 | 143 | 248 | outlet | TEMP. SCMAL2ACAC-Temp10 | 2 | — | 82 Temperatura, 80 L26AC | 0 · lamp · Check |
| 144 | 144 | 248 | outlet | TEMP. SCMAL2ACAC-Temp11 | 2 | — | 82 Temperatura, 80 L26AC | 0 · lamp · check |
| 145 | 145 | 248 | outlet | TEMP. SCMAL2ACAC-Temp12 | 2 | — | 80 L26AC, 82 Temperatura | 0 · lamp · check |
| 146 | 146 | 248 | outlet | TEMP. SCMAL2ACAC-Temp13 | 2 | — | 82 Temperatura, 80 L26AC | 0 · lamp · check |
| 147 | 147 | 248 | outlet | TEMP. SCMAL2ACAC-Temp14 | 2 | — | 82 Temperatura, 80 L26AC | — |
| 148 | 148 | 248 | outlet | TEMP. SCMAL2ACAC-Temp15 | 2 | — | 82 Temperatura, 80 L26AC | — |
| 149 | 149 | 248 | outlet | TEMP. SCMAL2ACAC-Temp16 | 2 | — | 85 agua, 82 Temperatura, 80 L26AC | — |
| 150 | 150 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil1 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 151 | 151 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil26 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 152 | 152 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil3 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 153 | 153 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil4 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 154 | 154 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil5 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 155 | 155 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil6 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 156 | 156 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil7 | 3 | 0 | 80 L26AC, 83 Fancoil | — |
| 157 | 157 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil8 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 158 | 158 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil 9 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 159 | 159 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil10 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 160 | 160 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil11 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 161 | 161 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil12 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 162 | 162 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil13 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 163 | 163 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil14 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 164 | 164 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil15 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 165 | 165 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil16 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 166 | 166 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil17 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 167 | 167 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil18 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 168 | 168 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil19 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 169 | 169 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil20 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 170 | 170 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil21 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 171 | 171 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil22 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 172 | 172 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil23 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 173 | 173 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil24 | 3 | 0 | 83 Fancoil, 80 L26AC | — |
| 174 | 174 | 248 | three_phase_sensor | 3F MOTR. SCMAL2ACAC-Fancoil25 | 3 | 0 | 80 L26AC, 83 Fancoil | — |
| 175 | 175 | 248 | outlet | DEV. Repetidor 1 | 2 | — | 84 Repetidores, 80 L26AC | — |
| 176 | 176 | 248 | outlet | DEV. Repetidor 2 | 2 | — | 84 Repetidores, 80 L26AC | — |
| 177 | 177 | 248 | outlet | DEV. Repetidor 3 | 2 | — | 80 L26AC, 84 Repetidores | — |
| 178 | 178 | 248 | outlet | DEV. Repetidor 4 | 2 | — | 80 L26AC, 84 Repetidores | — |
| 179 | 179 | 248 | outlet | DEV. Repetidor 5 | 2 | — | 84 Repetidores, 80 L26AC | — |
| 180 | 180 | 248 | outlet | DEV. Repetidor 6 | 2 | — | 85 agua, 84 Repetidores, 80 L26AC | — |
| 181 | 181 | 248 | outlet | DEV. Repetidor 7 | 2 | — | 84 Repetidores, 80 L26AC | — |
| 182 | 182 | 248 | outlet | DEV. Repetidor 8 | 2 | — | 84 Repetidores, 80 L26AC | — |
| 183 | 183 | 248 | outlet | DEV. Repetidor 9 | 2 | — | 84 Repetidores, 80 L26AC | — |
| 184 | 184 | 248 | outlet | DEV. Repetidor 10 | 2 | — | 84 Repetidores, 80 L26AC | — |
| 185 | 185 | 248 | three_phase_sensor | 3F Trafo CAG 1 x400 x400A | 3 | 0 | 81 CAG, 80 L26AC | — |
| 186 | 186 | 248 | three_phase_sensor | 3F Trafo CAG 2 x400 x400A | 3 | 0 | 81 CAG, 80 L26AC | — |
| 187 | 187 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 02 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 188 | 188 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 12 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 189 | 189 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 13 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 190 | 190 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 14 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 191 | 191 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 15 | 3 | 0 | 74 ESCADASROLANTES, 80 L26AC | — |
| 192 | 192 | 248 | three_phase_sensor | 3F ESRL. PF-Escada 16 | 3 | 0 | 80 L26AC, 74 ESCADASROLANTES | — |
| 193 | 165 | 249 | three_phase_sensor | 3F SCMAL2AC213A | 3 | — | 59 213A | — |
| 194 | 182 | 249 | three_phase_sensor | 3F SCMALoscompadres_L1 | 3 | — | ⚠ sem ambient | 0 · lamp · ignorar |
| 195 | 43 | 249 | three_phase_sensor | 3F SCMAL2ACdoutormassagem | 3 | — | 88 Doutor Massagem | 0 · lamp · ignorar |
| 196 | 45 | 249 | outlet | Reptt | 2 | — | ⚠ sem ambient | 0 · lamp · Check<br>0 · lamp · Check |
| 197 | 179 | 249 | outlet | Reborn 12 34 | 2 | — | 91 reborn | 0 · lamp · check |
| 198 | 107 | 249 | outlet | HIDR. SCMAL0CESAN X100 | 2 | — | 92 `Hidrometro Entrada Cesan ` ⚠ espaço | 0 · presence_sensor · `Energia ` ⚠ espaço<br>1 · flow_sensor · HIDR. SCMAL0CESAN x100 |
| 199 | 90 | 249 | outlet | MQTT Sync - d3202744-05dd-46d1-af33-495e9a2ecd52 | 1 | — | 93 MQTT Sync - d3202744-05dd-46d1-af33-495e9a2ecd52 | 0 · plug · MQTT Sync - d3202744-05dd-46d1-af33-495e9a2ecd52 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | 203 | 1 |
| 2 | 201B | 2 |
| 3 | 201IJ | 3 |
| 4 | 201QR | 4 |
| 5 | 202C | 5 |
| 6 | 205KL | 6, 7 |
| 7 | 207A | 8 |
| 8 | 207J | 9 |
| 9 | 208FGHI | 10 |
| 10 | 209F | 11 |
| 11 | 210J | 12 |
| 12 | Q200A | 13 |
| 13 | Q203 | 14 |
| 14 | Q210 | 15, 16 |
| 15 | Q213 | 17 |
| 16 | CM210HI | 18 |
| 17 | 201A | 19 |
| 18 | 205BC | 20, 21 |
| 19 | 201C | 22, 23 |
| 20 | 201KLM | 24 |
| 21 | 201S | 25 |
| 22 | 203DEFGHIN | 26 |
| 23 | 205MN | 27, 28 |
| 24 | 207B | 29 |
| 25 | 208A | 30 |
| 26 | 208J | 31 |
| 27 | 209GH | 32 |
| 28 | 212A | 33 |
| 29 | Q201 | 34 |
| 30 | Q203B | 35 |
| 31 | Q210A | 36 |
| 32 | Q213A | 37 |
| 33 | D210D | 38 |
| 34 | EC213A | 39 |
| 35 | 205HIJ | 40, 41 |
| 36 | 201D | 42 |
| 37 | 201N | 43 |
| 38 | 201STUV | 44, 45 |
| 39 | 206A | 46 |
| 40 | 207CDE | 47 |
| 41 | 208BC | 48 |
| 42 | 209A | 49 |
| 43 | 210BC | 50 |
| 44 | 213BCD | 51 |
| 45 | Q201B | 52 |
| 46 | Q203C | 53 |
| 47 | Q211 | 54 |
| 48 | D210F | 55 |
| 49 | 201GH | 56, 57 |
| 50 | 201EF | 58 |
| 51 | 201O | 59 |
| 52 | 202A | 60 |
| 53 | 205DEFG | 61 |
| 54 | 206G | 62 |
| 55 | 207FGH | 63 |
| 56 | 208CDE | 64 |
| 57 | 209BCD | 65 |
| 58 | 210E | 66 |
| 59 | 213A | 67, 193 |
| 60 | Q201W | 68 |
| 61 | Q205 | 69 |
| 62 | Q211A | 70 |
| 63 | 201P | 71 |
| 64 | 202B | 72 |
| 65 | 212BCD | 73, 74 |
| 66 | 207I | 75 |
| 67 | 208D | 76 |
| 68 | 209E | 77, 78 |
| 69 | 210G | 79 |
| 70 | Q202 | 80 |
| 71 | Q207A | 81 |
| 72 | Q212 | 82 |
| 73 | ELEVADORES | 83, 84, 85, 86, 87, 88, 89 |
| 74 | ESCADASROLANTES | 90, 92, 93, 94, 95, 96, 130, 131, 132, 133, 187, 188, 189, 190, 191, 192 |
| 75 | BOMBASINCENDIO | 97, 98 |
| 76 | BOMBASHIDRAULICAS | 99, 100, 101, 102, 103, 104 |
| 77 | HIDROMETROS | 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117 |
| 78 | TRAFO | 118 |
| 79 | CHILLERS | 119, 120 |
| 80 | L26AC | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191, 192 |
| 81 | CAG | 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 185, 186 |
| 82 | Temperatura | 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149 |
| 83 | Fancoil | 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174 |
| 84 | Repetidores | 175, 176, 177, 178, 179, 180, 181, 182, 183, 184 |
| 85 | agua | 1, 7, 16, 19, 20, 23, 28, 40, 45, 56, 74, 78, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 135, 136, 137, 138, 141, 149, 180 |
| 87 | Agua Chiller | 114, 116 |
| 88 | Doutor Massagem | 195 |
| 89 | Achinatore | ⚠ vazio |
| 90 | Achinatore | 107, 108, 111, 113, 117 |
| 91 | reborn | 197 |
| 92 | `Hidrometro Entrada Cesan ` ⚠ espaço | 198 |
| 93 | MQTT Sync - d3202744-05dd-46d1-af33-495e9a2ecd52 | 199 |
