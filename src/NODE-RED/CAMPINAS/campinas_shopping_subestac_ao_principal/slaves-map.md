# Slaves Map — Campinas Shopping — Subestação Principal (Argo Plan)

> Central: **Campinas Shopping — Subestação Principal (Argo Plan)** · Gateway `c248c77f-da23-4247-a06b-cf371a82f4d9` · Central ID `13.14.15.20` · Frequência `97`
> IPv6: `202:7cde:b52f:7210:12a5:91d6:1fe5:4d6e`
> Total slaves: **239** · channels: **224** · ambients: **189** · `ambients_rfir_slaves_rel`: **255** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-12-12 15:56 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 114 · `outlet` 114 · `infrared` 11

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ✅ `c248c77f-da23-4247-a06b-cf371a82f4d9` |
| `CENTRAL_ID` | ✅ `[13,14,15,20]` |
| `FREQUENCY` | ✅ `97` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ✅ preenchida |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 22 | 25 | 248 | three_phase_sensor | 3F SCP_BOMBAS_SECUNDARIAS x80 x80A | 3 | 0 | 12 Todos, 15 Todos, 8 Chiller | — |
| 23 | 14 | 249 | three_phase_sensor | 3F SCP00480 | 3 | 2 | 12 Todos, 15 Todos, 7 `Outback ` ⚠ espaço | — |
| 24 | 142 | 249 | three_phase_sensor | 3F CHILLER SCP_CHILLER_01 x700 x700A | 3 | 0 | 12 Todos, 15 Todos, 8 Chiller | — |
| 25 | 113 | 249 | three_phase_sensor | 3F SCP_ADM_1 x120 x120A | 3 | 0 | 12 Todos, 15 Todos, 9 `ADM ` ⚠ espaço | — |
| 26 | 53 | 249 | three_phase_sensor | 3F SCP_ADM_2 x120 x120A | 3 | 0 | 12 Todos, 15 Todos, 9 `ADM ` ⚠ espaço | — |
| 27 | 175 | 249 | three_phase_sensor | 3F TRAFO SCP_TRAFO_OUTBACK | 3 | — | 12 Todos, 15 Todos, 7 `Outback ` ⚠ espaço | — |
| 28 | 250 | 248 | three_phase_sensor | 3F ENTRADA SCP_SUBESTACAO_01 x2072.8 x40A x51.82V | 3 | 0 | 12 Todos, 15 Todos, 10 `Trafo ` ⚠ espaço | — |
| 36 | 194 | 249 | outlet | HIDR. SCP_TORRE_RESFRIAMENTO | 2 | — | 13 `Torre Resfriamento ` ⚠ espaço, 15 Todos | 0 · presence_sensor · `Energia ` ⚠ espaço<br>1 · flow_sensor · HIDR. SCP_TORRE_RESFRIAMENTO x100 |
| 37 | 67 | 249 | three_phase_sensor | 3F SCP00013 | 3 | 2 | 14 Coco Bambu, 15 Todos | — |
| 38 | 27 | 249 | outlet | MQTT Sync - c248c77f-da23-4247-a06b-cf371a82f4d9 | 1 | — | 199 MQTT Sync - c248c77f-da23-4247-a06b-cf371a82f4d9 | 0 · plug · MQTT Sync - c248c77f-da23-4247-a06b-cf371a82f4d9 |
| 49 | 49 | 248 | three_phase_sensor | 3F SCP00434 | 0 | 2 | 24 SCP00434 | — |
| 50 | 50 | 248 | three_phase_sensor | 3F SCP00307 | 0 | 2 | 25 SCP00307 | — |
| 51 | 51 | 248 | three_phase_sensor | 3F SCP00300 | 0 | 2 | 26 SCP00300 | — |
| 52 | 52 | 248 | three_phase_sensor | 3F SCP00601 | 0 | 2 | 27 SCP00601 | — |
| 53 | 53 | 248 | three_phase_sensor | 3F SCP00431 | 0 | 2 | 28 SCP00431 | — |
| 54 | 54 | 248 | three_phase_sensor | 3F SCP00253 | 0 | 2 | 29 SCP00253 | — |
| 55 | 55 | 248 | three_phase_sensor | 3F SCP00432 | 0 | 2 | 30 SCP00432 | — |
| 56 | 56 | 248 | three_phase_sensor | 3F SCP00428 | 0 | 0 | 31 SCP00428 | — |
| 57 | 57 | 248 | three_phase_sensor | 3F SCP00001_E2 | 0 | 1 | 32 SCP00001_E2 | — |
| 58 | 58 | 248 | three_phase_sensor | 3F SCP00001_E1 | 0 | 1 | 33 SCP00001_E1 | — |
| 59 | 59 | 248 | three_phase_sensor | 3F SCP0L00055 | 0 | 1 | 34 SCP0L00055 | — |
| 60 | 60 | 248 | three_phase_sensor | 3F SCP0L405_1 | 0 | 1 | 35 SCP0L405 | — |
| 61 | 61 | 248 | three_phase_sensor | 3F SCP0L405_2 | 0 | 0 | 35 SCP0L405 | — |
| 62 | 62 | 248 | three_phase_sensor | 3F SCP0L00252 | 0 | 2 | 36 SCP0L00252 | — |
| 63 | 63 | 248 | three_phase_sensor | 3F SCP00110 | 0 | 0 | 37 SCP00110 | — |
| 64 | 64 | 248 | three_phase_sensor | 3F SCP00409 | 0 | 0 | 38 SCP00409 | — |
| 65 | 65 | 248 | three_phase_sensor | 3F SCP0L00303 | 0 | 2 | 39 SCP0L00303 | — |
| 66 | 66 | 248 | three_phase_sensor | 3F SCP0L00306 | 0 | 1 | 40 SCP0L00306 | — |
| 67 | 67 | 248 | three_phase_sensor | 3F SCP0Q020 | 0 | 0 | 41 SCP0Q020 | — |
| 68 | 68 | 248 | three_phase_sensor | 3F SCP0Q002 | 0 | 0 | 42 SCP0Q002 | — |
| 69 | 69 | 248 | three_phase_sensor | 3F SCP0Q0261 | 0 | 0 | 43 SCP0Q0261 | — |
| 70 | 70 | 248 | three_phase_sensor | 3F SCP0Q013 | 0 | 0 | 44 SCP0Q013 | — |
| 71 | 71 | 248 | three_phase_sensor | 3F SCP0Q027_1 | 0 | 0 | 45 SCP0Q027 | — |
| 72 | 72 | 248 | three_phase_sensor | 3F SCP0Q111 | 0 | 0 | 46 SCP0Q111 | — |
| 73 | 73 | 248 | three_phase_sensor | 3F SCP0Q004 | 0 | 0 | 47 SCP0Q004 | — |
| 74 | 74 | 248 | three_phase_sensor | 3F SCP0Q040 | 0 | 0 | 48 SCP0Q040 | — |
| 75 | 75 | 248 | three_phase_sensor | 3F SCP0QM006 | 0 | 0 | 49 SCP0QM006 | — |
| 76 | 76 | 248 | three_phase_sensor | 3F SCP0Q023 | 0 | 0 | 50 SCP0Q023 | — |
| 77 | 77 | 248 | three_phase_sensor | 3F SCP0Q012 | 0 | 0 | 51 SCP0Q012 | — |
| 78 | 78 | 248 | three_phase_sensor | 3F SCP0Q212_1 | 0 | 1 | 52 SCP0Q212 | — |
| 79 | 79 | 248 | three_phase_sensor | 3F SCP0Q007 | 0 | 1 | 53 SCP0Q007 | — |
| 80 | 80 | 248 | three_phase_sensor | 3F SCP0Q017 | 0 | 0 | 54 SCP0Q017 | — |
| 81 | 81 | 248 | three_phase_sensor | 3F SCP0Q011 | 0 | 0 | 55 SCP0Q011 | — |
| 82 | 82 | 248 | three_phase_sensor | 3F SCP0Q147 | 0 | — | 56 SCP0Q147 | — |
| 83 | 83 | 248 | three_phase_sensor | 3F SCP0Q043 | 0 | 0 | 57 SCP0Q043 | — |
| 84 | 84 | 248 | three_phase_sensor | 3F SCP0Q014 | 0 | 1 | 58 SCP_DOCE_MIMO_SEM_LISTA | — |
| 85 | 85 | 248 | three_phase_sensor | 3F SCP0Q024_1 | 0 | 0 | 59 SCP0Q024 | — |
| 86 | 86 | 248 | three_phase_sensor | 3F SCP0Q039 | 0 | 1 | 60 SCP0Q039 | — |
| 87 | 87 | 248 | three_phase_sensor | 3F SCP0Q022 | 0 | 1 | 61 SCP0Q022 | — |
| 88 | 88 | 248 | three_phase_sensor | 3F SCP0Q035 | 0 | 0 | 62 SCP0Q035 | — |
| 89 | 89 | 248 | three_phase_sensor | 3F SCP0Q266 | 0 | 0 | 63 SCP0Q266 | — |
| 90 | 90 | 248 | three_phase_sensor | 3F SCP0Q265 | 0 | 0 | 64 SCP0Q265 | — |
| 91 | 91 | 248 | three_phase_sensor | 3F SCP0Q006 | 0 | 0 | 65 SCP0Q006 | — |
| 92 | 92 | 248 | three_phase_sensor | 3F SCP0Q243 | 0 | 1 | 66 SCP0Q243 | — |
| 93 | 93 | 248 | three_phase_sensor | 3F SCP0Q113 | 0 | 0 | 67 SCP0Q113 | — |
| 94 | 94 | 248 | three_phase_sensor | 3F SCP0Q252 | 0 | 0 | 68 SCP0Q252 | — |
| 95 | 95 | 248 | three_phase_sensor | 3F RELOGIO SCP_40094488_LAJE_EXPANSAO | 0 | 2 | 69 ASSET_SCP_RELOGIO | — |
| 96 | 96 | 248 | three_phase_sensor | 3F RELOGIO SCP_303587911_POSTINHO_EXPANSAO | 0 | 1 | 69 ASSET_SCP_RELOGIO | — |
| 97 | 97 | 248 | three_phase_sensor | 3F ENTRADA SCP_SUBESTACAO_02 x1600 x10A x160V | 0 | 0 | 21 ASSET_SCP_ENTRADA_ENERGIA | — |
| 98 | 98 | 248 | three_phase_sensor | 3F SCP00061 | 0 | 1 | 70 SCP00061 | — |
| 99 | 99 | 248 | outlet | HIDR. SCP00480 | 2 | — | 17 SCP00480 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00480 |
| 100 | 100 | 248 | outlet | SCD SCP_INFERIOR_B 132 235 x1.9 | 2 | — | 71 ASSET_SCP_CAIXA_DAGUA | 0 · presence_sensor · Nivel |
| 101 | 101 | 248 | outlet | SCD SCP_INFERIOR_A 132 216 x1.9 | 2 | — | 71 ASSET_SCP_CAIXA_DAGUA | 0 · presence_sensor · Nivel<br>0 · lamp · Test |
| 102 | 102 | 248 | outlet | SCD SCP_INFERIOR_D 132 414 x3.9 | 2 | — | 71 ASSET_SCP_CAIXA_DAGUA | 0 · presence_sensor · Nivel |
| 103 | 103 | 248 | outlet | SCD SCP_SUPERIOR_E 132 720 x3.9 | 2 | — | 71 ASSET_SCP_CAIXA_DAGUA | 0 · presence_sensor · Nivel |
| 104 | 104 | 248 | outlet | SCD SCP_SUPERIOR_C 132 750 x3.9 | 2 | — | 71 ASSET_SCP_CAIXA_DAGUA | 0 · presence_sensor · Nivel |
| 105 | 105 | 248 | outlet | SCD SCP_SUPERIOR_C_COM_ASPAS 132 900 x3.9 | 2 | — | 71 ASSET_SCP_CAIXA_DAGUA | 0 · presence_sensor · Nivel |
| 106 | 106 | 248 | infrared | RM SCP_REPETIDOR_NIVEIS | 1 | — | 72 ASSET_SCP_REPETIDORES | 1 · infrared · RM SCP_REPETIDOR_NIVEIS |
| 107 | 107 | 248 | outlet | SCD SCP_NIVEL_TERRACO 132 168 x1.95 | 2 | — | 71 ASSET_SCP_CAIXA_DAGUA | 0 · presence_sensor · Nivel |
| 108 | 108 | 248 | three_phase_sensor | 3F SCP0Q189 | 0 | 0 | 73 SCP0Q189 | — |
| 109 | 109 | 248 | three_phase_sensor | 3F SCP0Q009 | 0 | 0 | 74 SCP_QUIOSQUE_BOBS_G0 | — |
| 110 | 110 | 248 | three_phase_sensor | 3F SCP0Q027_2 | 0 | 0 | 45 SCP0Q027 | — |
| 111 | 111 | 248 | three_phase_sensor | 3F SCP0Q024_2 | 0 | 0 | 59 SCP0Q024 | — |
| 112 | 112 | 248 | three_phase_sensor | 3F SCP0Q032 | 0 | — | 75 SCP0Q032 | — |
| 113 | 113 | 248 | three_phase_sensor | 3F SCP00426 | 0 | 0 | 76 SCP_HOPE | — |
| 114 | 114 | 248 | outlet | SW SCP_REPETIDOR_1 | 2 | — | 72 ASSET_SCP_REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW SCP_REPETIDOR_1 |
| 115 | 115 | 248 | three_phase_sensor | 3F SCP_QUIOSQUE_K_HOT | 0 | 1 | 77 SCP_QUIOSQUE_K_HOT | — |
| 116 | 116 | 248 | outlet | HIDR. SCPAGU_SANASA x100 | 2 | — | 22 ASSET_SCP_AGUA_AREA_COMUM | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCPAGU_SANASA x100 |
| 117 | 117 | 248 | three_phase_sensor | 3F SCP0Q029 | 0 | 0 | 78 SCP0Q029 | — |
| 118 | 118 | 248 | three_phase_sensor | 3F SCP0QBM_1 | 0 | 1 | 79 SCP0QBM | — |
| 119 | 119 | 248 | three_phase_sensor | 3F SCP_COCO_BAMBU_50 | 0 | 0 | 80 SCP_COCO_BAMBU_50 | — |
| 120 | 120 | 248 | outlet | HIDR. SCP00023 x100 | 2 | — | 81 SCP00023 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00023 x100 |
| 121 | 121 | 248 | outlet | HIDR. SCP00038 x100 | 2 | — | 82 SCP00038 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00038 x100 |
| 122 | 122 | 248 | three_phase_sensor | 3F SCP0Q026 | 0 | 0 | 83 SCP0Q026 | — |
| 123 | 123 | 248 | three_phase_sensor | 3F SCP0Q041 | 0 | 0 | 84 SCP0Q041 | — |
| 124 | 124 | 248 | three_phase_sensor | 3F SCP0Q044 | 0 | 0 | 85 SCP0Q044 | — |
| 125 | 125 | 248 | three_phase_sensor | 3F SCP0Q047 | 0 | 0 | 86 SCP_KEYMASTER | — |
| 126 | 126 | 248 | three_phase_sensor | 3F SCP0Q250 | 0 | 0 | 87 SCP0Q250 | — |
| 127 | 127 | 248 | three_phase_sensor | 3F SCP0Q241 | 0 | 0 | 88 SCP0Q241 | — |
| 128 | 128 | 248 | three_phase_sensor | 3F SCP0Q259 | 0 | 0 | 89 SCP0Q259 | — |
| 129 | 129 | 248 | three_phase_sensor | 3F SCP0Q249 | 0 | 0 | 90 SCP0Q249 | — |
| 130 | 130 | 248 | three_phase_sensor | 3F SCP0D006 | 0 | 0 | 91 SCP0D006 | — |
| 131 | 131 | 248 | three_phase_sensor | 3F SCP0D011 | 0 | 0 | 92 SCP0D011 | — |
| 132 | 132 | 248 | three_phase_sensor | 3F SCP0D005 | 0 | 0 | 93 SCP0D005 | — |
| 133 | 133 | 248 | three_phase_sensor | 3F SCP0D004 | 0 | 0 | 94 SCP0D004 | — |
| 134 | 134 | 248 | three_phase_sensor | 3F SCP0D008 | 0 | 0 | 95 SCP0D008 | — |
| 135 | 135 | 248 | three_phase_sensor | 3F SCP0D009 | 0 | 0 | 96 SCP0D009 | — |
| 136 | 136 | 248 | three_phase_sensor | 3F SCP0D002 | 0 | 0 | 97 SCP0D002 | — |
| 137 | 137 | 248 | three_phase_sensor | 3F SCP0Q243_2 | 0 | 0 | 98 SCP_KOPENHAGEN | — |
| 138 | 138 | 248 | three_phase_sensor | 3F SCP0D003_1 | 0 | 0 | 99 SCP0D003 | — |
| 139 | 139 | 248 | three_phase_sensor | 3F SCP0D010 | 0 | 0 | 100 SCP0D010 | — |
| 140 | 140 | 248 | three_phase_sensor | 3F SCP_GLOBAL8_GLOBAL_ENTRETENIMENTO | 0 | 0 | 101 SCP_GLOBAL8_GLOBAL_ENTRETENIMENTO | — |
| 141 | 141 | 248 | three_phase_sensor | 3F SCP0Q268_1 | 0 | 0 | 102 SCP0Q268 | — |
| 142 | 142 | 248 | three_phase_sensor | 3F SCP0Q256 | 0 | 0 | 103 SCP_KEYMASTER_G2 | — |
| 143 | 143 | 248 | three_phase_sensor | 3F SCP0506B | 0 | 0 | 104 SCP0506B | — |
| 144 | 144 | 248 | three_phase_sensor | 3F SCP0L0261A | 0 | 1 | 105 SCP0L0261A | — |
| 145 | 145 | 248 | three_phase_sensor | 3F SCP0L0508B | 0 | 0 | 106 SCP0L0508B | — |
| 146 | 146 | 248 | three_phase_sensor | 3F SCP0L00243 | 0 | 0 | 107 SCP0L00243 | — |
| 147 | 147 | 248 | three_phase_sensor | 3F SCP0Q259_2 | 0 | 0 | 108 SCP_M840_ENTRADA | — |
| 148 | 148 | 248 | three_phase_sensor | 3F SCP0L00262A | 0 | 1 | 109 SCP0L00262A | — |
| 149 | 149 | 248 | three_phase_sensor | 3F SCP0Q005 | 0 | 1 | 110 SCP0Q005 | — |
| 150 | 150 | 248 | three_phase_sensor | 3F SCP0Q212_2 | 0 | 1 | 52 SCP0Q212 | — |
| 151 | 151 | 248 | three_phase_sensor | 3F SCP0Q257 | 0 | 0 | 111 SCP_GLOBAL_5 | — |
| 152 | 152 | 248 | three_phase_sensor | 3F SCP0Q117 | 0 | 1 | 112 SCP0Q117 | — |
| 153 | 153 | 248 | three_phase_sensor | 3F SCP0Q008 | 0 | 0 | 113 SCP0Q008 | — |
| 154 | 154 | 248 | three_phase_sensor | 3F SCP0Q034 | 0 | 0 | 114 SCP0Q034 | — |
| 155 | 155 | 248 | three_phase_sensor | 3F SCP00240 | 0 | 1 | 115 SCP00240 | — |
| 156 | 156 | 248 | three_phase_sensor | 3F RELOGIO SCP_303055170_QUADRO_DE_MADEIRA_G2 | 0 | 1 | 69 ASSET_SCP_RELOGIO | — |
| 157 | 157 | 248 | outlet | HIDR. SCP00502 x100 | 2 | — | 116 SCP00502 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00502 x100 |
| 158 | 158 | 248 | outlet | HIDR. SCP00259 | 2 | — | 117 SCP00259 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00259 |
| 159 | 159 | 248 | outlet | HIDR. SCP0262A | 2 | — | 118 SCP0262A | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0262A |
| 160 | 160 | 248 | outlet | HIDR. SCP0215A | 2 | — | 119 SCP0215A | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0215A |
| 161 | 161 | 248 | outlet | HIDR. SCP00245 x10 | 2 | — | 120 SCP00245 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00245 x10 |
| 162 | 162 | 248 | outlet | HIDR. SCP0Q034 | 2 | — | 114 SCP0Q034 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0Q034 |
| 163 | 163 | 248 | outlet | HIDR. SCP00240 | 2 | — | 115 SCP00240 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00240 |
| 164 | 164 | 248 | outlet | HIDR. SCP00501 x10 | 2 | — | 121 SCP00501 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00501 x10 |
| 165 | 165 | 248 | outlet | HIDR. SCP_PADOCA | 2 | — | 122 SCP_PADOCA | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_PADOCA |
| 166 | 166 | 248 | three_phase_sensor | 3F SCP0Q001 | 0 | 0 | 123 SCP0Q001 | — |
| 167 | 167 | 248 | three_phase_sensor | 3F SCP0Q0254 | 0 | 0 | 124 SCP0Q0254 | — |
| 168 | 168 | 248 | outlet | HIDR. SCP00204 | 2 | — | 125 SCP00204 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00204 |
| 169 | 169 | 248 | outlet | SW SCP_REPETIDOR_2 | 2 | — | 72 ASSET_SCP_REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW SCP_REPETIDOR_2 |
| 170 | 170 | 248 | outlet | HIDR. SCP_DEPOSITO_DOCE_MIMO | 2 | — | 126 SCP_DEPOSITO_DOCE_MIMO | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_DEPOSITO_DOCE_MIMO |
| 171 | 171 | 248 | three_phase_sensor | 3F RELOGIO SCP_DETRAN_EMPLACAMENTO | 0 | 1 | 69 ASSET_SCP_RELOGIO | — |
| 172 | 172 | 248 | three_phase_sensor | 3F SCP00175 | 0 | 0 | 127 SCP_DEPOSITO_REAL_VISTORIA | — |
| 173 | 173 | 248 | three_phase_sensor | 3F SCP0Q268_2 | 0 | 0 | 102 SCP0Q268 | — |
| 174 | 174 | 248 | three_phase_sensor | 3F SCP0D003_2 | 0 | 0 | 99 SCP0D003 | — |
| 175 | 175 | 248 | outlet | HIDR. SCP0Q031_1 | 2 | — | 128 SCP0Q031 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0Q031_1 |
| 176 | 176 | 248 | three_phase_sensor | 3F SCP0Q024_3 | 0 | 0 | 59 SCP0Q024 | — |
| 177 | 177 | 248 | three_phase_sensor | 3F SCP0Q271 | 0 | 0 | 129 SCP0Q271 | — |
| 178 | 178 | 248 | outlet | HIDR. SCP_MC_DONALDS_G1_HID | 2 | — | 130 SCP_MC_DONALDS_G1_HID | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_MC_DONALDS_G1_HID |
| 179 | 179 | 248 | outlet | HIDR. SCP0T255C | 2 | — | 131 SCP0T255C | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0T255C |
| 180 | 180 | 248 | three_phase_sensor | 3F SCP0Q205 | 0 | 1 | 132 SCP0Q205 | — |
| 181 | 181 | 248 | three_phase_sensor | 3F SCP0QBM_2 | 0 | — | 79 SCP0QBM | — |
| 182 | 182 | 248 | outlet | HIDR. SCP0Q010 | 2 | — | 133 SCP0Q010 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0Q010 |
| 183 | 183 | 248 | outlet | HIDR. SCP00221 | 2 | — | 134 SCP00221 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00221 |
| 184 | 184 | 248 | outlet | HIDR. SCP00227 | 2 | — | 135 SCP00227 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00227 |
| 185 | 185 | 248 | outlet | HIDR. SCP0255A | 2 | — | 136 SCP0255A | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0255A |
| 186 | 186 | 248 | outlet | HIDR. SCP0Q243_1 | 2 | — | 66 SCP0Q243 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0Q243_1 |
| 187 | 187 | 248 | outlet | HIDR. SCP0256A | 2 | — | 137 SCP0256A | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0256A |
| 188 | 188 | 248 | outlet | HIDR. SCP00255 | 2 | — | 138 SCP00255 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00255 |
| 189 | 189 | 248 | outlet | HIDR. SCP00256 | 2 | — | 139 SCP00256 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00256 |
| 190 | 190 | 248 | outlet | HIDR. SCP0261B x10 | 2 | — | 140 SCP0261B | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0261B x10 |
| 191 | 191 | 248 | outlet | HIDR. SCP00228 | 2 | — | 141 SCP00228 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00228 |
| 192 | 192 | 248 | outlet | HIDR. SCP0261A x10 | 2 | — | 142 SCP0261A | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0261A x10 |
| 193 | 193 | 248 | outlet | HIDR. SCP00230 x10 | 2 | — | 143 SCP00230 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00230 x10 |
| 194 | 194 | 248 | outlet | HIDR. SCP00258 | 2 | — | 144 SCP00258 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00258 |
| 195 | 195 | 248 | outlet | HIDR. SCP00225 | 2 | — | 145 SCP00225 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00225 |
| 196 | 196 | 248 | outlet | HIDR. SCP00217 | 2 | — | 146 SCP00217 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00217 |
| 197 | 197 | 248 | outlet | HIDR. SCP00215 | 2 | — | 147 SCP00215 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00215 |
| 198 | 198 | 248 | outlet | HIDR. SCP0Q117 | 2 | — | 112 SCP0Q117 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0Q117 |
| 199 | 199 | 248 | outlet | HIDR. SCP0Q005 | 2 | — | 110 SCP0Q005 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0Q005 |
| 200 | 200 | 248 | outlet | HIDR. SCP00229 | 2 | — | 148 SCP00229 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00229 |
| 201 | 201 | 248 | outlet | SW SCP_REPETIDOR_3 | 2 | — | 72 ASSET_SCP_REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW SCP_REPETIDOR_3 |
| 202 | 202 | 248 | outlet | HIDR. SCP00432 x10 | 2 | — | 30 SCP00432 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00432 x10 |
| 203 | 203 | 248 | outlet | HIDR. SCP00307 x100 | 2 | — | 25 SCP00307 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00307 x100 |
| 204 | 204 | 248 | outlet | HIDR. SCP00250 x100 | 2 | — | 149 SCP00250 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00250 x100 |
| 205 | 205 | 248 | outlet | HIDR. SCPAGU_ADM x10 | 2 | — | 22 ASSET_SCP_AGUA_AREA_COMUM | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCPAGU_ADM x10 |
| 206 | 206 | 248 | outlet | HIDR. SCP00605 | 2 | — | 150 SCP00605 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00605 |
| 207 | 207 | 248 | outlet | HIDR. SCP00604 x10 | 2 | — | 151 SCP00604 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00604 x10 |
| 208 | 208 | 248 | outlet | HIDR. SCP00602 | 2 | — | 152 SCP00602 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00602 |
| 209 | 209 | 248 | outlet | HIDR. SCP_CHUTE_AO_GOL | 2 | — | 153 SCP_CHUTE_AO_GOL | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_CHUTE_AO_GOL |
| 210 | 210 | 248 | outlet | HIDR. SCP_DIFERENTES | 2 | — | 154 SCP_DIFERENTES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_DIFERENTES |
| 211 | 211 | 248 | outlet | HIDR. SCP00601 x10 | 2 | — | 27 SCP00601 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00601 x10 |
| 212 | 212 | 248 | outlet | HIDR. SCP_FACE_DOCTOR x10 | 2 | — | 155 SCP_FACE_DOCTOR | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_FACE_DOCTOR x10 |
| 213 | 213 | 248 | outlet | HIDR. SCP0124A x10 | 2 | — | 156 SCP0124A | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0124A x10 |
| 214 | 214 | 248 | outlet | HIDR. SCP00603 | 2 | — | 157 SCP00603 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00603 |
| 215 | 215 | 248 | outlet | HIDR. SCP00303 | 2 | — | 158 SCP00303 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00303 |
| 216 | 216 | 248 | outlet | HIDR. SCP00317 x10 | 2 | — | 159 SCP00317 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00317 x10 |
| 217 | 217 | 248 | outlet | HIDR. SCP00316 | 2 | — | 160 SCP00316 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00316 |
| 218 | 218 | 248 | outlet | HIDR. SCP00315 | 2 | — | 161 SCP00315 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00315 |
| 219 | 219 | 248 | outlet | HIDR. SCP00405 | 2 | — | 162 SCP00405 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00405 |
| 220 | 220 | 248 | outlet | HIDR. SCP00402 | 2 | — | 163 SCP00402 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00402 |
| 221 | 221 | 248 | outlet | HIDR. SCP00409 | 2 | — | 38 SCP00409 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00409 |
| 222 | 222 | 248 | outlet | HIDR. SCP00407 | 2 | — | 164 SCP00407 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00407 |
| 223 | 223 | 248 | outlet | HIDR. SCP00401 | 2 | — | 165 SCP00401 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00401 |
| 224 | 224 | 248 | outlet | HIDR. SCP00411 | 2 | — | 166 SCP00411 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00411 |
| 225 | 225 | 248 | outlet | HIDR. SCP00410 | 2 | — | 167 SCP00410 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00410 |
| 226 | 226 | 248 | outlet | HIDR. SCP0401B | 2 | — | 168 SCP0401B | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0401B |
| 227 | 227 | 248 | outlet | HIDR. SCP0412A | 2 | — | 169 SCP0412A | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0412A |
| 228 | 228 | 248 | outlet | HIDR. SCP00426 | 2 | — | 170 SCP00426 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00426 |
| 229 | 229 | 248 | outlet | HIDR. SCP00112 | 2 | — | 171 SCP00112 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00112 |
| 230 | 230 | 248 | outlet | HIDR. SCP00055 | 2 | — | 172 SCP00055 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00055 |
| 231 | 231 | 248 | outlet | HIDR. SCP00430 | 2 | — | 173 SCP00430 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00430 |
| 232 | 232 | 248 | outlet | HIDR. SCP0412B | 2 | — | 174 SCP0412B | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0412B |
| 233 | 233 | 248 | outlet | HIDR. SCP00252 | 2 | — | 175 SCP00252 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00252 |
| 234 | 234 | 248 | outlet | HIDR. SCP00253 x10 | 2 | — | 29 SCP00253 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00253 x10 |
| 235 | 235 | 248 | outlet | HIDR. SCP0124B | 2 | — | 176 SCP0124B | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0124B |
| 236 | 236 | 248 | outlet | HIDR. SCP00068 | 2 | — | 177 SCP00068 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00068 |
| 237 | 237 | 248 | outlet | HIDR. SCP00431 | 2 | — | 28 SCP00431 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00431 |
| 238 | 238 | 248 | outlet | HIDR. SCP00309 | 2 | — | 178 SCP00309 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00309 |
| 239 | 239 | 248 | outlet | HIDR. SCP_PATRONI | 2 | — | 179 SCP_PATRONI | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_PATRONI |
| 240 | 240 | 248 | outlet | HIDR. SCP00306 | 2 | — | 180 SCP00306 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00306 |
| 241 | 241 | 248 | outlet | HIDR. SCP0D010 | 2 | — | 100 SCP0D010 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0D010 |
| 242 | 242 | 248 | outlet | HIDR. SCP_GRILETO | 2 | — | 181 SCP_GRILETO | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_GRILETO |
| 243 | 243 | 248 | outlet | HIDR. SCP00305 | 2 | — | 182 SCP00305 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00305 |
| 244 | 244 | 248 | outlet | HIDR. SCP00302 | 2 | — | 183 SCP00302 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00302 |
| 245 | 245 | 248 | outlet | HIDR. SCP_MARAVILHA_DO_LAR | 2 | — | 184 SCP_MARAVILHA_DO_LAR | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_MARAVILHA_DO_LAR |
| 246 | 246 | 248 | outlet | HIDR. SCP0412C | 2 | — | 185 SCP0412C | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0412C |
| 247 | 247 | 248 | outlet | HIDR. SCP0401A | 2 | — | 186 SCP0401A | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0401A |
| 248 | 248 | 248 | outlet | HIDR. SCP00313 | 2 | — | 187 SCP00313 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00313 |
| 249 | 249 | 248 | outlet | HIDR. SCP00311 | 2 | — | 188 SCP00311 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00311 |
| 251 | 251 | 248 | outlet | HIDR. SCP00312 | 2 | — | 189 SCP00312 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00312 |
| 252 | 252 | 248 | outlet | HIDR. SCP0Q0261 | 2 | — | 43 SCP0Q0261 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0Q0261 |
| 253 | 253 | 248 | outlet | HIDR. SCP0Q243_2 | 2 | — | 66 SCP0Q243 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0Q243_2 |
| 254 | 1 | 249 | outlet | HIDR. SCP0Q007 x10 | 2 | — | 53 SCP0Q007 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0Q007 x10 |
| 255 | 2 | 249 | outlet | HIDR. SCP_BAKED_POTATO | 2 | — | 190 SCP_BAKED_POTATO | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_BAKED_POTATO |
| 256 | 3 | 249 | outlet | HIDR. SCP00314 | 2 | — | 191 SCP00314 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00314 |
| 257 | 4 | 249 | infrared | TEMP. SCP_PONTO_02 | 1 | — | 192 ASSET_SCP_TEMPERATURA | — |
| 258 | 5 | 249 | infrared | TEMP. SCP_PONTO_01 | 1 | — | 192 ASSET_SCP_TEMPERATURA | — |
| 259 | 6 | 249 | infrared | TEMP. SCP_PONTO_03 | 1 | — | 192 ASSET_SCP_TEMPERATURA | — |
| 260 | 7 | 249 | infrared | TEMP. SCP_PONTO_10 | 1 | — | 192 ASSET_SCP_TEMPERATURA | — |
| 261 | 8 | 249 | infrared | TEMP. SCP_PONTO_04 | 1 | — | 192 ASSET_SCP_TEMPERATURA | — |
| 262 | 9 | 249 | infrared | TEMP. SCP_PONTO_06 | 1 | — | 192 ASSET_SCP_TEMPERATURA | — |
| 263 | 10 | 249 | infrared | TEMP. SCP_PONTO_05 | 1 | — | 192 ASSET_SCP_TEMPERATURA | — |
| 264 | 11 | 249 | infrared | TEMP. SCP_PONTO_07 | 1 | — | 192 ASSET_SCP_TEMPERATURA | — |
| 265 | 12 | 249 | infrared | TEMP. SCP_PONTO_09 | 1 | — | 192 ASSET_SCP_TEMPERATURA | — |
| 266 | 13 | 249 | infrared | TEMP. SCP_PONTO_08 | 1 | — | 192 ASSET_SCP_TEMPERATURA | — |
| 268 | 15 | 249 | outlet | HIDR. SCP00300 x0.2 | 2 | — | 26 SCP00300 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00300 x0.2 |
| 269 | 16 | 249 | outlet | HIDR. SCP_CREPFY_G1 | 2 | — | 193 SCP_CREPFY_G1 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_CREPFY_G1 |
| 270 | 17 | 249 | outlet | HIDR. SCP_YOUBELLA | 2 | — | 194 SCP_YOUBELLA | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_YOUBELLA |
| 271 | 18 | 249 | outlet | HIDR. SCP0Q031_2 | 2 | — | 128 SCP0Q031 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0Q031_2 |
| 272 | 19 | 249 | outlet | HIDR. SCP0Q212 | 2 | — | 52 SCP0Q212 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP0Q212 |
| 273 | 20 | 249 | outlet | HIDR. SCP00123 | 2 | — | 195 SCP00123 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00123 |
| 274 | 21 | 249 | outlet | HIDR. SCP00027 | 2 | — | 196 SCP00027 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00027 |
| 275 | 22 | 249 | three_phase_sensor | 3F SCP_REPETIDOR_RIHAPPY | 0 | — | 72 ASSET_SCP_REPETIDORES | — |
| 276 | 23 | 249 | outlet | HIDR. SCP_CACAU_SHOW | 2 | — | 197 SCP_CACAU_SHOW | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_CACAU_SHOW |
| 277 | 24 | 249 | outlet | SW SCP_REPETIDOR_4 | 2 | — | 72 ASSET_SCP_REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW SCP_REPETIDOR_4 |
| 278 | 25 | 249 | outlet | HIDR. SCP_K_HOT | 2 | — | 198 SCP_K_HOT | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP_K_HOT |
| 279 | 26 | 249 | outlet | HIDR. SCP00013 | 2 | — | 23 SCP00013 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. SCP00013 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 7 | `Outback ` ⚠ espaço | 23, 27 |
| 8 | Chiller | 22, 24 |
| 9 | `ADM ` ⚠ espaço | 25, 26 |
| 10 | `Trafo ` ⚠ espaço | 28 |
| 11 | Bk | ⚠ vazio |
| 12 | Todos | 22, 23, 24, 25, 26, 27, 28 |
| 13 | `Torre Resfriamento ` ⚠ espaço | 36 |
| 14 | Coco Bambu | 37 |
| 15 | Todos | 22, 23, 24, 25, 26, 27, 28, 36, 37 |
| 17 | SCP00480 | 99 |
| 21 | ASSET_SCP_ENTRADA_ENERGIA | 97 |
| 22 | ASSET_SCP_AGUA_AREA_COMUM | 116, 205 |
| 23 | SCP00013 | 279 |
| 24 | SCP00434 | 49 |
| 25 | SCP00307 | 50, 203 |
| 26 | SCP00300 | 51, 268 |
| 27 | SCP00601 | 52, 211 |
| 28 | SCP00431 | 53, 237 |
| 29 | SCP00253 | 54, 234 |
| 30 | SCP00432 | 55, 202 |
| 31 | SCP00428 | 56 |
| 32 | SCP00001_E2 | 57 |
| 33 | SCP00001_E1 | 58 |
| 34 | SCP0L00055 | 59 |
| 35 | SCP0L405 | 60, 61 |
| 36 | SCP0L00252 | 62 |
| 37 | SCP00110 | 63 |
| 38 | SCP00409 | 64, 221 |
| 39 | SCP0L00303 | 65 |
| 40 | SCP0L00306 | 66 |
| 41 | SCP0Q020 | 67 |
| 42 | SCP0Q002 | 68 |
| 43 | SCP0Q0261 | 69, 252 |
| 44 | SCP0Q013 | 70 |
| 45 | SCP0Q027 | 71, 110 |
| 46 | SCP0Q111 | 72 |
| 47 | SCP0Q004 | 73 |
| 48 | SCP0Q040 | 74 |
| 49 | SCP0QM006 | 75 |
| 50 | SCP0Q023 | 76 |
| 51 | SCP0Q012 | 77 |
| 52 | SCP0Q212 | 78, 150, 272 |
| 53 | SCP0Q007 | 79, 254 |
| 54 | SCP0Q017 | 80 |
| 55 | SCP0Q011 | 81 |
| 56 | SCP0Q147 | 82 |
| 57 | SCP0Q043 | 83 |
| 58 | SCP_DOCE_MIMO_SEM_LISTA | 84 |
| 59 | SCP0Q024 | 85, 111, 176 |
| 60 | SCP0Q039 | 86 |
| 61 | SCP0Q022 | 87 |
| 62 | SCP0Q035 | 88 |
| 63 | SCP0Q266 | 89 |
| 64 | SCP0Q265 | 90 |
| 65 | SCP0Q006 | 91 |
| 66 | SCP0Q243 | 92, 186, 253 |
| 67 | SCP0Q113 | 93 |
| 68 | SCP0Q252 | 94 |
| 69 | ASSET_SCP_RELOGIO | 95, 96, 156, 171 |
| 70 | SCP00061 | 98 |
| 71 | ASSET_SCP_CAIXA_DAGUA | 100, 101, 102, 103, 104, 105, 107 |
| 72 | ASSET_SCP_REPETIDORES | 106, 114, 169, 201, 275, 277 |
| 73 | SCP0Q189 | 108 |
| 74 | SCP_QUIOSQUE_BOBS_G0 | 109 |
| 75 | SCP0Q032 | 112 |
| 76 | SCP_HOPE | 113 |
| 77 | SCP_QUIOSQUE_K_HOT | 115 |
| 78 | SCP0Q029 | 117 |
| 79 | SCP0QBM | 118, 181 |
| 80 | SCP_COCO_BAMBU_50 | 119 |
| 81 | SCP00023 | 120 |
| 82 | SCP00038 | 121 |
| 83 | SCP0Q026 | 122 |
| 84 | SCP0Q041 | 123 |
| 85 | SCP0Q044 | 124 |
| 86 | SCP_KEYMASTER | 125 |
| 87 | SCP0Q250 | 126 |
| 88 | SCP0Q241 | 127 |
| 89 | SCP0Q259 | 128 |
| 90 | SCP0Q249 | 129 |
| 91 | SCP0D006 | 130 |
| 92 | SCP0D011 | 131 |
| 93 | SCP0D005 | 132 |
| 94 | SCP0D004 | 133 |
| 95 | SCP0D008 | 134 |
| 96 | SCP0D009 | 135 |
| 97 | SCP0D002 | 136 |
| 98 | SCP_KOPENHAGEN | 137 |
| 99 | SCP0D003 | 138, 174 |
| 100 | SCP0D010 | 139, 241 |
| 101 | SCP_GLOBAL8_GLOBAL_ENTRETENIMENTO | 140 |
| 102 | SCP0Q268 | 141, 173 |
| 103 | SCP_KEYMASTER_G2 | 142 |
| 104 | SCP0506B | 143 |
| 105 | SCP0L0261A | 144 |
| 106 | SCP0L0508B | 145 |
| 107 | SCP0L00243 | 146 |
| 108 | SCP_M840_ENTRADA | 147 |
| 109 | SCP0L00262A | 148 |
| 110 | SCP0Q005 | 149, 199 |
| 111 | SCP_GLOBAL_5 | 151 |
| 112 | SCP0Q117 | 152, 198 |
| 113 | SCP0Q008 | 153 |
| 114 | SCP0Q034 | 154, 162 |
| 115 | SCP00240 | 155, 163 |
| 116 | SCP00502 | 157 |
| 117 | SCP00259 | 158 |
| 118 | SCP0262A | 159 |
| 119 | SCP0215A | 160 |
| 120 | SCP00245 | 161 |
| 121 | SCP00501 | 164 |
| 122 | SCP_PADOCA | 165 |
| 123 | SCP0Q001 | 166 |
| 124 | SCP0Q0254 | 167 |
| 125 | SCP00204 | 168 |
| 126 | SCP_DEPOSITO_DOCE_MIMO | 170 |
| 127 | SCP_DEPOSITO_REAL_VISTORIA | 172 |
| 128 | SCP0Q031 | 175, 271 |
| 129 | SCP0Q271 | 177 |
| 130 | SCP_MC_DONALDS_G1_HID | 178 |
| 131 | SCP0T255C | 179 |
| 132 | SCP0Q205 | 180 |
| 133 | SCP0Q010 | 182 |
| 134 | SCP00221 | 183 |
| 135 | SCP00227 | 184 |
| 136 | SCP0255A | 185 |
| 137 | SCP0256A | 187 |
| 138 | SCP00255 | 188 |
| 139 | SCP00256 | 189 |
| 140 | SCP0261B | 190 |
| 141 | SCP00228 | 191 |
| 142 | SCP0261A | 192 |
| 143 | SCP00230 | 193 |
| 144 | SCP00258 | 194 |
| 145 | SCP00225 | 195 |
| 146 | SCP00217 | 196 |
| 147 | SCP00215 | 197 |
| 148 | SCP00229 | 200 |
| 149 | SCP00250 | 204 |
| 150 | SCP00605 | 206 |
| 151 | SCP00604 | 207 |
| 152 | SCP00602 | 208 |
| 153 | SCP_CHUTE_AO_GOL | 209 |
| 154 | SCP_DIFERENTES | 210 |
| 155 | SCP_FACE_DOCTOR | 212 |
| 156 | SCP0124A | 213 |
| 157 | SCP00603 | 214 |
| 158 | SCP00303 | 215 |
| 159 | SCP00317 | 216 |
| 160 | SCP00316 | 217 |
| 161 | SCP00315 | 218 |
| 162 | SCP00405 | 219 |
| 163 | SCP00402 | 220 |
| 164 | SCP00407 | 222 |
| 165 | SCP00401 | 223 |
| 166 | SCP00411 | 224 |
| 167 | SCP00410 | 225 |
| 168 | SCP0401B | 226 |
| 169 | SCP0412A | 227 |
| 170 | SCP00426 | 228 |
| 171 | SCP00112 | 229 |
| 172 | SCP00055 | 230 |
| 173 | SCP00430 | 231 |
| 174 | SCP0412B | 232 |
| 175 | SCP00252 | 233 |
| 176 | SCP0124B | 235 |
| 177 | SCP00068 | 236 |
| 178 | SCP00309 | 238 |
| 179 | SCP_PATRONI | 239 |
| 180 | SCP00306 | 240 |
| 181 | SCP_GRILETO | 242 |
| 182 | SCP00305 | 243 |
| 183 | SCP00302 | 244 |
| 184 | SCP_MARAVILHA_DO_LAR | 245 |
| 185 | SCP0412C | 246 |
| 186 | SCP0401A | 247 |
| 187 | SCP00313 | 248 |
| 188 | SCP00311 | 249 |
| 189 | SCP00312 | 251 |
| 190 | SCP_BAKED_POTATO | 255 |
| 191 | SCP00314 | 256 |
| 192 | ASSET_SCP_TEMPERATURA | 257, 258, 259, 260, 261, 262, 263, 264, 265, 266 |
| 193 | SCP_CREPFY_G1 | 269 |
| 194 | SCP_YOUBELLA | 270 |
| 195 | SCP00123 | 273 |
| 196 | SCP00027 | 274 |
| 197 | SCP_CACAU_SHOW | 276 |
| 198 | SCP_K_HOT | 278 |
| 199 | MQTT Sync - c248c77f-da23-4247-a06b-cf371a82f4d9 | 38 |

## Channels sem slave_id

| id | channel | type | name |
|---:|---:|---|---|
| 1 | 0 | presence_sensor | `Energia ` ⚠ espaço |
| 2 | 1 | presence_sensor | `Hidr Bk Quiosque ` ⚠ espaço |
