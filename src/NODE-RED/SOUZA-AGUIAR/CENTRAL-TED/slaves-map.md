# Slaves Map — Souza Aguiar — T&D (Souza Aguiar)

> Central: **Souza Aguiar — T&D (Souza Aguiar)** · Gateway `—` · Central ID `—` · Frequência `—`
> IPv6: `202:1d97:2112:f9b9:cfcb:e237:5dc:a3f7`
> Total slaves: **28** · channels: **36** · ambients: **12** · `ambients_rfir_slaves_rel`: **33** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **4** · `rfir_remotes`: **4** · `rfir_commands`: **1** · `rfir_buttons`: **1**
> Capturado em **2026-11-30 20:57 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `outlet` 22 · `infrared` 5 · `three_phase_sensor` 1

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ❌ ausente |
| `CENTRAL_ID` | ✅ `[57,10,40,82]` |
| `FREQUENCY` | ✅ `117` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 35 | 40 | 248 | outlet | SCD 8.1Caixad´agua 496 150 X0.2705 | 2 | — | 2 `8° Andar Souza Aguiar ` ⚠ espaço | 0 · lamp · Chexk |
| 37 | 35 | 249 | outlet | SCD 5.1-SH 518 145 X0.2705 | 2 | — | 4 `5° Andar Souza Aguiar ` ⚠ espaço | 0 · lamp · Check |
| 38 | 96 | 249 | infrared | Repetidor Terraço(8°) | 1 | — | 3 `Repetidor ` ⚠ espaço | — |
| 39 | 67 | 249 | infrared | Repetidor Maternidade(Terraço) | 1 | — | 3 `Repetidor ` ⚠ espaço | — |
| 40 | 1 | 249 | infrared | Repetidor Predio Regulador(Terraço) | 1 | — | 3 `Repetidor ` ⚠ espaço | — |
| 41 | 236 | 249 | outlet | SCD PrédioRegulador 1526 150 X0.275 | 2 | — | 5 Prédio Regulação | 0 · lamp · Regulacão Check |
| 42 | 38 | 248 | outlet | SCD MaternidadeCisterna 915 244 X0.2705 | 2 | — | 6 `Maternidade ` ⚠ espaço | 0 · lamp · `Cisterna Check ` ⚠ espaço |
| 43 | 47 | 249 | outlet | `SCD MaternidadeCaixadagua 1264 210 X0.2705 ` ⚠ espaço | 2 | — | 6 `Maternidade ` ⚠ espaço | 0 · lamp · Caixa Check |
| 44 | 250 | 248 | outlet | SCD CentrroMédico_Caixad´agua 1474 200 X0.2705 | 2 | — | 7 `Alojamento Souza Aguiar ` ⚠ espaço | 0 · lamp · Check |
| 45 | 4 | 248 | infrared | Repetidor Maternidade(Térreo) | 1 | — | 3 `Repetidor ` ⚠ espaço | — |
| 47 | 9 | 248 | outlet | SCD Cisterna2_SouzaAguiar 1872 410 x0.2705 | 2 | — | 8 `Cisterna Souza Aguiar ` ⚠ espaço | 0 · lamp · Check |
| 48 | 102 | 248 | outlet | SCD 8.2Caixad´agua 496 150 X0.2705 | 2 | — | 2 `8° Andar Souza Aguiar ` ⚠ espaço | 0 · lamp · `check ` ⚠ espaço |
| 49 | 187 | 248 | outlet | SCD Cisterna1_SouzaAguiar 1390 410 x0.2705 | 2 | — | 8 `Cisterna Souza Aguiar ` ⚠ espaço | 0 · lamp · Check Cisterna1 |
| 50 | 68 | 249 | outlet | Sw Hidrômetro Cisterna 1 | 2 | — | 8 `Cisterna Souza Aguiar ` ⚠ espaço, 12 Hidrometro Total | 0 · presence_sensor · `Energia ` ⚠ espaço<br>1 · flow_sensor · Hidr.Cisterna 1 x100 |
| 51 | 94 | 248 | outlet | Sw Hidrômetro Cisterna 2 | 2 | — | 8 `Cisterna Souza Aguiar ` ⚠ espaço, 12 Hidrometro Total | 0 · presence_sensor · `Energia ` ⚠ espaço<br>1 · flow_sensor · Hidr. Cisterna2 x100 |
| 52 | 26 | 249 | outlet | `Sw Repetidor Regulação ` ⚠ espaço | 2 | — | 3 `Repetidor ` ⚠ espaço | 0 · lamp · `Check Regulação ` ⚠ espaço |
| 53 | 198 | 248 | outlet | SCD Regulação 1162 210 x0.2705 | 2 | — | 5 Prédio Regulação | 0 · lamp · `Check Regulação ` ⚠ espaço |
| 54 | 45 | 248 | outlet | `Sw Hidrômetro Regulação ` ⚠ espaço | 2 | — | 5 Prédio Regulação, 12 Hidrometro Total | 0 · presence_sensor · `Energia ` ⚠ espaço<br>1 · flow_sensor · Hidr. Regulação x100 |
| 56 | 17 | 248 | outlet | Hidrometro (Cisternas 1/2) | 2 | — | 12 Hidrometro Total, 6 `Maternidade ` ⚠ espaço | 0 · lamp · Chek Hidrometro<br>0 · presence_sensor · Energia<br>1 · flow_sensor · Hdr. Cisterna2 x1 |
| 57 | 81 | 249 | outlet | SCD Cisterna2_Maternidade 785 150 x0.2705 | 2 | — | 6 `Maternidade ` ⚠ espaço | 0 · lamp · Check Cisterna02(Nivel) |
| 58 | 61 | 248 | three_phase_sensor | Repetido 03 | 3 | — | 6 `Maternidade ` ⚠ espaço | 0 · lamp · Check 03 |
| 60 | 15 | 248 | outlet | Hidrometro Upa | 2 | — | 10 HidrometroUPA, 12 Hidrometro Total | 0 · lamp · Check<br>0 · presence_sensor · Energia Hidr. UPA<br>1 · flow_sensor · Hidr. CER x10 |
| 61 | 140 | 249 | outlet | SCD 5.2-SH 1730 133 X0.2705 | 2 | — | 4 `5° Andar Souza Aguiar ` ⚠ espaço | 0 · lamp · Check 03 |
| 62 | 208 | 248 | outlet | SW Chiller | 2 | — | 11 `Hidrômetro Chiller ` ⚠ espaço | 0 · lamp · Check<br>0 · presence_sensor · `Energia ` ⚠ espaço<br>1 · flow_sensor · Hidr. Chiller x100 |
| 63 | 122 | 249 | outlet | Temp. Co2_Lactareo | 2 | — | 13 `Co2 Lactário ` ⚠ espaço | 0 · lamp · c1<br>1 · lamp · c2 |
| 64 | 82 | 249 | infrared | OLD-T.e.m.p. Co2_Lactareo -6 | 1 | — | 13 `Co2 Lactário ` ⚠ espaço | — |
| 65 | 101 | 248 | outlet | `Vigarista ` ⚠ espaço | 2 | — | 3 `Repetidor ` ⚠ espaço | 0 · lamp · `Checar ` ⚠ espaço |
| 66 | 253 | 249 | outlet | Temp. Co2_Cti_pediatrico | 2 | — | 14 Temp Cti Pediatrico | 0 · lamp · C1<br>1 · lamp · C2 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 2 | `8° Andar Souza Aguiar ` ⚠ espaço | 35, 48 |
| 3 | `Repetidor ` ⚠ espaço | 38, 39, 40, 45, 52, 65 |
| 4 | `5° Andar Souza Aguiar ` ⚠ espaço | 37, 61 |
| 5 | Prédio Regulação | 41, 53, 54 |
| 6 | `Maternidade ` ⚠ espaço | 42, 43, 56, 57, 58 |
| 7 | `Alojamento Souza Aguiar ` ⚠ espaço | 44 |
| 8 | `Cisterna Souza Aguiar ` ⚠ espaço | 47, 49, 50, 51 |
| 10 | HidrometroUPA | 60 |
| 11 | `Hidrômetro Chiller ` ⚠ espaço | 62 |
| 12 | Hidrometro Total | 50, 51, 54, 56, 60 |
| 13 | `Co2 Lactário ` ⚠ espaço | 63, 64 |
| 14 | Temp Cti Pediatrico | 66 |

## Channels sem slave_id

| id | channel | type | name |
|---:|---:|---|---|
| 7 | 0 | lamp | `Check ` ⚠ espaço |
| 21 | 0 | lamp | `Check Provisorio ` ⚠ espaço |

## RFIR devices

| id | type | category | name | output | slave | cmd ON | cmd OFF |
|---:|---|---|---|---|---|---|---|
| 1 | ir | other | `Predio Regulador ` ⚠ espaço | both | 40 Repetidor Predio Regulador(Terraço) | — | — |
| 2 | ir | other | Maternidade Térreo | both | 45 Repetidor Maternidade(Térreo) | — | — |
| 3 | ir | other | remote | both | 38 Repetidor Terraço(8°) | — | — |
| 4 | ir | other | Check | both | 64 OLD-T.e.m.p. Co2_Lactareo -6 | — | — |

## RFIR remotes → buttons

| id | name | rfir_device | buttons (nome · command_id) |
|---:|---|---:|---|
| 1 | `Controle  - Predio Regulador ` ⚠ espaço | 1 | teste · 1 |
| 2 | Controle  - Maternidade Térreo | 2 | ⚠ sem botões |
| 3 | Controle  - remote | 3 | ⚠ sem botões |
| 4 | Controle  - Check | 4 | ⚠ sem botões |
