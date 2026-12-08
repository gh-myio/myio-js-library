# Slaves Map — Souza Aguiar — CO2 (Souza Aguiar)

> Central: **Souza Aguiar — CO2 (Souza Aguiar)** · Gateway `—` · Central ID `—` · Frequência `—`
> IPv6: `201:3941:4753:9232:901b:19fa:4978:51aa`
> Total slaves: **77** · channels: **72** · ambients: **36** · `ambients_rfir_slaves_rel`: **73** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **22** · `rfir_remotes`: **23** · `rfir_commands`: **1** · `rfir_buttons`: **1**
> Capturado em **2026-11-30 20:57 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `outlet` 40 · `infrared` 37

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ❌ ausente |
| `CENTRAL_ID` | ✅ `[253,160,245,214]` |
| `FREQUENCY` | ✅ `2` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 44 | 254 | 249 | infrared | OLD-T.e.m.p. Co2_Cirurgia4 -7 | 1 | — | 110 CC04 | — |
| 45 | 246 | 248 | outlet | Temp. Co2_Cirurgia4 | 2 | — | 110 CC04 | 0 · lamp · Check |
| 50 | 169 | 249 | outlet | Temp. Co2_Cirurgia8 +1.31 | 2 | — | 113 CC08 | 0 · lamp · Check Sala 08 |
| 52 | 34 | 249 | outlet | Temp. Co2_CC_03 | 2 | — | 106 CC03 | 0 · lamp · Check<br>1 · lamp · check2 |
| 53 | 237 | 249 | infrared | OLD-T.e.m.p. Co2_CC_03 -8 | 1 | — | 106 CC03 | — |
| 54 | 98 | 249 | outlet | Temp. Co2_Cirurgia9 +0.77 | 2 | — | 117 CC09 | 0 · lamp · Check Sala 09 |
| 63 | 96 | 248 | infrared | OLD-T.e.m.p. Co2_Cirurgia7 -2 | 1 | — | 107 CC07 | — |
| 64 | 89 | 249 | outlet | Temp. Co2_Cirurgia7 +1.15 | 2 | — | 107 CC07 | 0 · lamp · Check Sala 07 |
| 74 | 18 | 249 | infrared | OLD-T.e.m.p. Co2_Sala_Vermelha_Adulto -8 | 1 | — | 127 `Sala Vermelha Adulto ` ⚠ espaço | — |
| 75 | 130 | 248 | infrared | OLD-T.e.m.p. Co2_Cirurgia1 -3 | 1 | — | ⚠ sem ambient | — |
| 76 | 217 | 249 | outlet | Temp. Co2_Cirurgia1 | 2 | — | 108 CC01 | 0 · lamp · Check Sala 01 |
| 79 | 31 | 248 | outlet | Temp. Co2_Laboratorio | 2 | — | 128 `Laboratório ` ⚠ espaço | 0 · lamp · Check |
| 80 | 251 | 249 | infrared | OLD-T.e.m.p. Co2_Laboratorio -6 | 1 | — | 128 `Laboratório ` ⚠ espaço | — |
| 84 | 33 | 249 | infrared | OLD-T.e.m.p. Co2_CTI_04 -5 | 1 | — | 123 CTI 04( cx 24) | — |
| 87 | 242 | 249 | outlet | Temp. Co2_CTI_01 +1 | 2 | — | 105 CTI 01 | 0 · lamp · Check<br>0 · presence_sensor · `Energia ` ⚠ espaço<br>1 · lamp · check2 |
| 88 | 9 | 248 | infrared | OLD-T.e.m.p. Co2_CTI_01 -2 | 1 | — | 105 CTI 01 | — |
| 91 | 141 | 248 | outlet | Temp. Co2_CTI_04 | 2 | — | 123 CTI 04( cx 24) | 0 · lamp · Check |
| 98 | 102 | 249 | outlet | GAS Co2_Raio-X2 132 5000 x9.47 | 2 | — | 101 Co2_Raio-X2 | 0 · lamp · Check |
| 99 | 172 | 249 | infrared | OLD-T.e.m.p. Co2_Raiox4 -5 | 1 | — | 102 Co2_Raiox4 | — |
| 100 | 79 | 248 | outlet | Temp. Co2_Raiox4 | 2 | — | 102 Co2_Raiox4 | 0 · lamp · `Check ` ⚠ espaço<br>1 · lamp · `Check2 ` ⚠ espaço |
| 101 | 39 | 248 | infrared | Temp. Co2_Raiox2 -3 | 1 | — | 101 Co2_Raio-X2 | — |
| 102 | 31 | 249 | outlet | Temp. Co2_Raiox1 | 2 | — | 103 Co2_Raio-X1 | 0 · lamp · Check<br>1 · lamp · checl2 |
| 103 | 118 | 248 | infrared | OLD-T.e.m.p. Co2_Raiox1 -5 | 1 | — | 103 Co2_Raio-X1 | — |
| 104 | 40 | 249 | outlet | Temp. Co2_Raiox3 +1.7 | 2 | — | 104 Co2_ Raiox3 | 0 · lamp · Check<br>1 · lamp · check2 |
| 105 | 16 | 248 | infrared | OLD-T.e.m.p. Co2_Raiox3 -4 | 1 | — | 104 Co2_ Raiox3 | — |
| 106 | 106 | 249 | infrared | OLD-T.e.m.p. Co2_Cirurgia06 -4 | 1 | — | 111 CC06 | — |
| 107 | 85 | 249 | outlet | Temp. Co2_Cirurgia06 +1.4 | 2 | — | 111 CC06 | 0 · lamp · Check |
| 108 | 91 | 248 | outlet | Temp. CO2_RPA | 2 | — | 112 RPA | 0 · lamp · `Check ` ⚠ espaço |
| 109 | 111 | 248 | infrared | OLD-T.e.m.p. CO2_RPA -8 | 1 | — | 112 RPA | — |
| 110 | 182 | 249 | outlet | Temp. CO2_CC02 +1.1 | 2 | — | 114 CC02 | 0 · lamp · Check |
| 111 | 144 | 248 | infrared | OLD-T.e.m.p. CO2_CC02 -5 | 1 | — | 114 CC02 | — |
| 112 | 190 | 248 | outlet | Temp. CO2_CC10 | 2 | — | 115 CC10 | 0 · lamp · Check CC10 |
| 113 | 92 | 249 | infrared | OLD-T.e.m.p. CO2_CC10 -5 | 1 | — | 115 CC10 | — |
| 114 | 26 | 248 | outlet | Temp. Co2_CC05 +2 | 2 | — | 116 CC05 | 0 · lamp · Check |
| 115 | 164 | 249 | infrared | OLD-T.e.m.p. Co2_CC05 -6 | 1 | — | 116 CC05 | — |
| 121 | 84 | 249 | infrared | OLD-T.e.m.p. Co2_CME_SL01 -6 | 1 | — | 118 CME Sala Limpa 1 | — |
| 122 | 176 | 248 | outlet | Temp. Co2_CME_SL01 | 2 | — | 118 CME Sala Limpa 1 | 0 · lamp · `Check ` ⚠ espaço<br>1 · lamp · Check2 |
| 123 | 108 | 249 | outlet | Temp. Co2_CME_SL02 -0.76 | 2 | — | 119 CME Sala Limpa 2 | 0 · presence_sensor · `Energia ` ⚠ espaço<br>0 · lamp · `Check ` ⚠ espaço<br>1 · lamp · Check 2 |
| 124 | 71 | 248 | infrared | OLD-T.e.m.p. Co2_CME_SL02 -7 | 1 | — | 119 CME Sala Limpa 2 | — |
| 125 | 32 | 249 | outlet | GAS Co2_CTI_Pediatrico 132 5000 x9.47 | 2 | — | 120 CTI_Pediatrico | — |
| 126 | 21 | 249 | infrared | OLD-T.e.m.p. Co2_CTI_Pediatrico -6 | 1 | — | 120 CTI_Pediatrico | — |
| 127 | 67 | 248 | outlet | Temp. Co2_CTI_03 | 2 | — | 124 CTI 03 | 0 · lamp · Check |
| 128 | 123 | 249 | infrared | OLD-T.e.m.p. Co2_CTI_03 -9 | 1 | — | 124 CTI 03 | — |
| 130 | 211 | 248 | infrared | OLD-T.e.m.p. Co2_Hemodialise -6 | 1 | — | 125 `Hemodiálise ` ⚠ espaço | — |
| 131 | 126 | 249 | outlet | Temp. Co2_Hemodialise | 2 | — | 125 `Hemodiálise ` ⚠ espaço | 0 · lamp · Check<br>1 · lamp · Check 2 |
| 132 | 223 | 248 | infrared | OLD-T.e.m.p. Co2_Tomografia -6 | 1 | — | 126 Tomografia 1 | — |
| 133 | 135 | 248 | outlet | Temp. Co2_Tomografia +2.3 | 2 | — | 126 Tomografia 1 | 0 · lamp · Check |
| 134 | 17 | 249 | outlet | Temp. Co2_Sala_Vermelha_Infantil | 2 | — | 129 `Sala Vermelha Infantil ` ⚠ espaço | 0 · lamp · Teste<br>1 · lamp · c2 |
| 135 | 104 | 249 | infrared | OLD-T.e.m.p. Co2_Sala_Vermelha_Infantil -8 | 1 | — | 129 `Sala Vermelha Infantil ` ⚠ espaço | — |
| 137 | 24 | 249 | infrared | OLD-T.e.m.p. Co2_Agencia_Transfusional -5 | 1 | — | 130 `Agência Transfusional ` ⚠ espaço | — |
| 138 | 132 | 249 | outlet | Temp. Co2_Agencia_Transfusional | 2 | — | 130 `Agência Transfusional ` ⚠ espaço | 0 · lamp · Check<br>1 · lamp · Check2 |
| 140 | 22 | 249 | infrared | OLD-T.e.m.p. Co2_Farmácia_Satelite -7 | 1 | — | 132 `Farmácia Satélite ` ⚠ espaço | — |
| 141 | 234 | 248 | outlet | Temp. Co2_Farmácia_Satelite | 2 | — | 132 `Farmácia Satélite ` ⚠ espaço | 0 · plug · c1.0<br>1 · lamp · c2.9 |
| 143 | 33 | 248 | infrared | OLD-T.e.m.p. Co2_Cirurgia8 -3 | 1 | — | 113 CC08 | — |
| 144 | 56 | 248 | infrared | OLD-T.e.m.p. Co2_CTI_02 -4 | 1 | — | 122 CTI 02 | — |
| 145 | 117 | 249 | outlet | GAS Co2_Sala_Vermelha_Adulto 132 5000 x9.47 | 2 | — | 127 `Sala Vermelha Adulto ` ⚠ espaço | — |
| 146 | 251 | 248 | infrared | Mesh Remote Cti 2°And. | 1 | — | 131 Mesh | — |
| 147 | 21 | 248 | infrared | `Mesh Farmácia ` ⚠ espaço | 1 | — | 131 Mesh | — |
| 148 | 36 | 248 | outlet | GAS Co2_CAF 132 5000 x9.47 | 2 | — | 133 CAF | — |
| 149 | 5 | 248 | infrared | OLD-T.e.m.p. Co2_CAF -7 | 1 | — | 133 CAF | — |
| 150 | 158 | 249 | infrared | OLD-T.e.m.p. Co2_Queimados -4 | 1 | — | 134 Queimados | — |
| 151 | 87 | 248 | outlet | Temp. Co2_Queimados | 2 | — | 134 Queimados | 0 · lamp · Check<br>1 · lamp · Check 2 |
| 152 | 179 | 249 | outlet | Temp. Co2_CTI_02 | 2 | — | 122 CTI 02 | 0 · lamp · `Check ` ⚠ espaço<br>1 · lamp · Check 2 |
| 153 | 175 | 248 | infrared | `RM Repetidor Centro Cirúrgico ` ⚠ espaço | 1 | — | 131 Mesh | — |
| 155 | 241 | 248 | infrared | OLD-T.e.m.p. Co2_Cirurgia9 -3 | 1 | — | 117 CC09 | — |
| 156 | 239 | 248 | outlet | `Lactário ` ⚠ espaço | 2 | — | 135 Lactário | — |
| 157 | 113 | 248 | infrared | `Lactário ` ⚠ espaço | 1 | — | 135 Lactário | — |
| 158 | 143 | 249 | infrared | OLD-T.e.m.p. Co2_Cirurgia7_Apos_04_Fev_2026 -4 | 1 | — | 107 CC07 | — |
| 159 | 65 | 248 | infrared | `Repetidor Queimados ` ⚠ espaço | 1 | — | 134 Queimados | — |
| 160 | 90 | 248 | outlet | Temp Sala_vermelha_infantil | 2 | — | ⚠ sem ambient | 0 · lamp · Teste |
| 161 | 124 | 249 | outlet |  | 2 | — | ⚠ sem ambient | — |
| 162 | 6 | 249 | outlet | Temp. Co2_CTI_Pediatrico | 2 | — | 137 `CTI pediátrico 7° andar ` ⚠ espaço | 0 · lamp · Teste |
| 164 | 106 | 248 | outlet | Temp. Co2_CAF | 2 | — | 138 Farmácia CAF | 0 · lamp · `Teste ` ⚠ espaço |
| 165 | 128 | 249 | outlet | Temp. Co2_Sala_Vermelha_Adulto | 2 | — | 127 `Sala Vermelha Adulto ` ⚠ espaço | 0 · lamp · Teste |
| 166 | 160 | 249 | outlet | Temp Sala_vermelha_infantil | 2 | — | ⚠ sem ambient | 0 · lamp · Teste |
| 167 | 161 | 248 | outlet | Temp. Sala_Vermelha_Infantil | 2 | — | 129 `Sala Vermelha Infantil ` ⚠ espaço | 0 · lamp · check<br>1 · lamp · check2 |
| 168 | 248 | 248 | outlet | `Temp. Farmacia_satelite ` ⚠ espaço | 2 | — | 132 `Farmácia Satélite ` ⚠ espaço | 0 · lamp · c1<br>1 · lamp · c2 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 101 | Co2_Raio-X2 | 98, 101 |
| 102 | Co2_Raiox4 | 99, 100 |
| 103 | Co2_Raio-X1 | 102, 103 |
| 104 | Co2_ Raiox3 | 104, 105 |
| 105 | CTI 01 | 87, 88 |
| 106 | CC03 | 52, 53 |
| 107 | CC07 | 63, 64, 158 |
| 108 | CC01 | 76 |
| 110 | CC04 | 44, 45 |
| 111 | CC06 | 106, 107 |
| 112 | RPA | 108, 109 |
| 113 | CC08 | 50, 143 |
| 114 | CC02 | 110, 111 |
| 115 | CC10 | 112, 113 |
| 116 | CC05 | 114, 115 |
| 117 | CC09 | 54, 155 |
| 118 | CME Sala Limpa 1 | 121, 122 |
| 119 | CME Sala Limpa 2 | 123, 124 |
| 120 | CTI_Pediatrico | 125, 126 |
| 122 | CTI 02 | 144, 152 |
| 123 | CTI 04( cx 24) | 84, 91 |
| 124 | CTI 03 | 127, 128 |
| 125 | `Hemodiálise ` ⚠ espaço | 130, 131 |
| 126 | Tomografia 1 | 132, 133 |
| 127 | `Sala Vermelha Adulto ` ⚠ espaço | 74, 145, 165 |
| 128 | `Laboratório ` ⚠ espaço | 79, 80 |
| 129 | `Sala Vermelha Infantil ` ⚠ espaço | 134, 135, 167 |
| 130 | `Agência Transfusional ` ⚠ espaço | 137, 138 |
| 131 | Mesh | 146, 147, 153 |
| 132 | `Farmácia Satélite ` ⚠ espaço | 140, 141, 168 |
| 133 | CAF | 148, 149 |
| 134 | Queimados | 150, 151, 159 |
| 135 | Lactário | 156, 157 |
| 136 | UTI NEO 1 | ⚠ vazio |
| 137 | `CTI pediátrico 7° andar ` ⚠ espaço | 162 |
| 138 | Farmácia CAF | 164 |

## Channels sem slave_id

| id | channel | type | name |
|---:|---:|---|---|
| 1 | 0 | lamp | Tomada 02 |
| 2 | 1 | lamp | `Tomada 01 ` ⚠ espaço |
| 3 | 0 | presence_sensor | Rede Elétrica |
| 4 | 1 | door_sensor | Porta Caixa SLS |
| 5 | 0 | lamp | Rele 01 |
| 6 | 1 | lamp | Rele 02 |
| 7 | 0 | presence_sensor | Relé 1 |
| 8 | 1 | presence_sensor | Relé 2 |
| 9 | 0 | lamp | Rele 01 |
| 10 | 1 | lamp | Rele 02 |
| 11 | 0 | lamp | Luminaria Teste |
| 12 | 1 | lamp | Teste 02 |
| 13 | 0 | lamp | Luz 01 |
| 14 | 1 | lamp | Nada |
| 15 | 0 | lamp | Luz |
| 16 | 1 | lamp | Nada |
| 17 | 0 | lamp | Luz |
| 18 | 1 | lamp | Luz 02 |
| 23 | 0 | lamp | `Check ` ⚠ espaço |
| 28 | 0 | lamp | `Check ` ⚠ espaço |

## RFIR devices

| id | type | category | name | output | slave | cmd ON | cmd OFF |
|---:|---|---|---|---|---|---|---|
| 2 | ir | other | Cirurgia 01 | both | 75 OLD-T.e.m.p. Co2_Cirurgia1 -3 | — | — |
| 3 | ir | other | Sala Cururgia 07 | both | 63 OLD-T.e.m.p. Co2_Cirurgia7 -2 | — | — |
| 4 | ir | other | Temp. Co2_Cirurgia6 | both | 106 OLD-T.e.m.p. Co2_Cirurgia06 -4 | — | — |
| 5 | ir | other | Check 02 | both | None | — | — |
| 6 | ir | other | Check 24 | both | None | — | — |
| 7 | ir | other | Check | both | None | — | — |
| 8 | ir | other | Test | both | 74 OLD-T.e.m.p. Co2_Sala_Vermelha_Adulto -8 | — | — |
| 9 | ir | other | Tete | both | 80 OLD-T.e.m.p. Co2_Laboratorio -6 | — | — |
| 10 | ir | other | `Check ` ⚠ espaço | both | 140 OLD-T.e.m.p. Co2_Farmácia_Satelite -7 | — | — |
| 11 | ir | other | Check | both | 144 OLD-T.e.m.p. Co2_CTI_02 -4 | — | — |
| 12 | ir | other | Check | both | None | — | — |
| 13 | ir | other | `Check ` ⚠ espaço | both | 84 OLD-T.e.m.p. Co2_CTI_04 -5 | — | — |
| 14 | ir | other | `Cheguei ` ⚠ espaço | both | 143 OLD-T.e.m.p. Co2_Cirurgia8 -3 | — | — |
| 15 | ir | other | Check | both | 106 OLD-T.e.m.p. Co2_Cirurgia06 -4 | — | — |
| 16 | ir | other | Check | both | 146 Mesh Remote Cti 2°And. | — | — |
| 17 | ir | other | `Check ` ⚠ espaço | both | 115 OLD-T.e.m.p. Co2_CC05 -6 | — | — |
| 18 | ir | other | Teste | both | 155 OLD-T.e.m.p. Co2_Cirurgia9 -3 | — | — |
| 19 | ir | other | AC Canto | both | 105 OLD-T.e.m.p. Co2_Raiox3 -4 | — | — |
| 20 | ir | other | `Check ` ⚠ espaço | both | 44 OLD-T.e.m.p. Co2_Cirurgia4 -7 | — | — |
| 21 | ir | other | `Check ` ⚠ espaço | both | 158 OLD-T.e.m.p. Co2_Cirurgia7_Apos_04_Fev_2026 -4 | — | — |
| 22 | ir | other | Che | both | 128 OLD-T.e.m.p. Co2_CTI_03 -9 | — | — |
| 23 | ir | other | Teste | both | 126 OLD-T.e.m.p. Co2_CTI_Pediatrico -6 | — | — |

## RFIR remotes → buttons

| id | name | rfir_device | buttons (nome · command_id) |
|---:|---|---:|---|
| 1 | Controle  - ac | — | ⚠ sem botões |
| 2 | Controle  - Cirurgia 01 | 2 | ⚠ sem botões |
| 3 | Controle  - Sala Cururgia 07 | 3 | ⚠ sem botões |
| 4 | Controle  - Temp. Co2_Cirurgia6 | 4 | ⚠ sem botões |
| 5 | Controle  - Check 02 | 5 | ⚠ sem botões |
| 6 | Controle  - Check 24 | 6 | ⚠ sem botões |
| 7 | Controle  - Check | 7 | ⚠ sem botões |
| 8 | Controle  - Test | 8 | ⚠ sem botões |
| 9 | Controle  - Tete | 9 | ⚠ sem botões |
| 10 | `Controle  - Check ` ⚠ espaço | 10 | ⚠ sem botões |
| 11 | Controle  - Check | 11 | ⚠ sem botões |
| 12 | Controle  - Check | 12 | ⚠ sem botões |
| 13 | `Controle  - Check ` ⚠ espaço | 13 | ⚠ sem botões |
| 14 | `Controle  - Cheguei ` ⚠ espaço | 14 | ⚠ sem botões |
| 15 | Controle  - Check | 15 | ⚠ sem botões |
| 16 | Controle  - Check | 16 | ⚠ sem botões |
| 17 | `Controle  - Check ` ⚠ espaço | 17 | ⚠ sem botões |
| 18 | Controle  - Teste | 18 | ⚠ sem botões |
| 19 | Controle  - AC Canto | 19 | ⚠ sem botões |
| 20 | `Controle  - Check ` ⚠ espaço | 20 | ⚠ sem botões |
| 21 | `Controle  - Check ` ⚠ espaço | 21 | check · 1 |
| 22 | Controle  - Che | 22 | ⚠ sem botões |
| 23 | Controle  - Teste | 23 | ⚠ sem botões |
