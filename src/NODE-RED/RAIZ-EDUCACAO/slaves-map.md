# Slaves Map — Central Raiz Educação (Raiz Educação)

> Central: **Central Raiz Educação (Raiz Educação)** · Gateway `1deb2d86-2b76-4f88-b86f-18b3a3f33b98` · Central ID `197.20.86.102` · Frequência `102`
> IPv6: `201:3bed:541b:8c61:3e69:9:d453:1bef`
> Total slaves: **55** · channels: **9** · ambients: **55** · `ambients_rfir_slaves_rel`: **188** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **38** · `rfir_remotes`: **39** · `rfir_commands`: **540** · `rfir_buttons`: **245**
> Capturado em **2026-11-30 20:56 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `infrared` 35 · `three_phase_sensor` 13 · `outlet` 7

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ❌ ausente |
| `CENTRAL_ID` | ✅ `[63,118,149,114]` |
| `FREQUENCY` | ✅ `70` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 1 | 83 | 248 | three_phase_sensor | 3F 3 / 1 / 11 | 3 | 0 | 22 Quadro 1, 13 Todos, 9 `Recepção ` ⚠ espaço, 2 `Sala Pro Raiz ` ⚠ espaço, 38 `Recepção ` ⚠ espaço, 45 Todos os produtos, 1 Sala Raiz | — |
| 2 | 226 | 248 | three_phase_sensor | 3F 9 / 10 / 6 | 3 | 0 | 10 Sala CPD, 22 Quadro 1, 24 Hall Pro Raiz, 13 Todos, 6 Hall Raiz / ProRaiz, 44 10, 45 Todos os produtos, 48 Cpd | — |
| 3 | 250 | 249 | three_phase_sensor | 3F 5 / 7 / 8 | 3 | 0 | 22 Quadro 1, 3 Sala Juju, 13 Todos, 6 Hall Raiz / ProRaiz, 45 Todos os produtos | — |
| 4 | 93 | 249 | three_phase_sensor | 3F 4 / 12 / 2 | 3 | — | 11 Todos Os Ares, 22 Quadro 1, 13 Todos, 40 RH, 2 `Sala Pro Raiz ` ⚠ espaço, 45 Todos os produtos, 1 Sala Raiz | — |
| 5 | 138 | 249 | three_phase_sensor | 3F 36 / 37 / 38 | 3 | 0 | 12 `Sala Comercial ` ⚠ espaço, 13 Todos, 14 Quadro 2, 45 Todos os produtos, 41 Ar Copa | — |
| 6 | 160 | 248 | three_phase_sensor | 3F 33 / 34 / 35 | 3 | 0 | 13 Todos, 14 Quadro 2, 45 Todos os produtos, 41 Ar Copa | — |
| 7 | 215 | 248 | three_phase_sensor | 3F 30 / 31 / 32 | 3 | 0 | 13 Todos, 14 Quadro 2, 19 `Ar Marketing ` ⚠ espaço, 25 Tecnologia Da Informacão Myio13, 29 Cassetes, 45 Todos os produtos | — |
| 8 | 178 | 249 | three_phase_sensor | 3F 27 / 28 / 29 | 3 | 0 | 13 Todos, 14 Quadro 2, 45 Todos os produtos | — |
| 9 | 254 | 248 | three_phase_sensor | 3F 24 / 25 / 26 | 3 | 0 | 13 Todos, 14 Quadro 2, 45 Todos os produtos | — |
| 10 | 157 | 249 | three_phase_sensor | 3F 14 / 13 / 18 | 3 | 0 | 15 Quadro 3, 13 Todos, 25 Tecnologia Da Informacão Myio13, 43 14, 45 Todos os produtos | — |
| 11 | 63 | 248 | three_phase_sensor | 3F 16 / 15 / 17 | 3 | 0 | 24 Hall Pro Raiz, 15 Quadro 3, 13 Todos, 6 Hall Raiz / ProRaiz, 17 Myio 15, 42 17, 45 Todos os produtos | — |
| 13 | 112 | 249 | three_phase_sensor | 3F 22 / X / 23 | 3 | — | 13 Todos, 14 Quadro 2, 45 Todos os produtos | — |
| 14 | 76 | 248 | infrared | RM 5 | 1 | — | 3 Sala Juju, 45 Todos os produtos, 55 Sala Reunião Juju, 23 Remotes | — |
| 15 | 200 | 248 | infrared | RM 6 | 1 | — | 45 Todos os produtos, 54 Sala Reunião Dani, 5 Sala Reunião Dani, 23 Remotes | — |
| 16 | 118 | 248 | infrared | RM 7 | 1 | — | 4 `Sala Ciça ` ⚠ espaço, 45 Todos os produtos, 56 Sala Reunião Ciça, 23 Remotes | — |
| 18 | 53 | 249 | three_phase_sensor | 3F 19 / 20 / 21 | 3 | — | 13 Todos, 14 Quadro 2, 28 `Sala YURI ` ⚠ espaço, 7 Sala Diretor Yuri, 8 `Sala Diretor André ` ⚠ espaço, 45 Todos os produtos, 16 Sala Tuco | — |
| 19 | 51 | 249 | infrared | RM 21 | 1 | — | 45 Todos os produtos, 16 Sala Tuco, 23 Remotes | — |
| 20 | 230 | 248 | infrared | RM 15 | 1 | — | 31 Piso Teto, 17 Myio 15, 45 Todos os produtos, 23 Remotes | — |
| 21 | 19 | 249 | infrared | RM 14 | 1 | — | 18 Myio14, 31 Piso Teto, 45 Todos os produtos, 23 Remotes | — |
| 22 | 28 | 248 | infrared | RM 30 | 1 | — | 31 Piso Teto, 19 `Ar Marketing ` ⚠ espaço, 45 Todos os produtos, 23 Remotes | — |
| 23 | 61 | 248 | infrared | RM 23 | 1 | — | 21 `AC Operações ` ⚠ espaço, 31 Piso Teto, 45 Todos os produtos, 23 Remotes | — |
| 24 | 40 | 249 | infrared | RM 8 | 1 | — | 24 Hall Pro Raiz, 6 Hall Raiz / ProRaiz, 45 Todos os produtos, 23 Remotes | — |
| 25 | 194 | 248 | infrared | RM 1 | 1 | — | 45 Todos os produtos, 1 Sala Raiz, 51 Sala  Reunião Raiz Educação, 23 Remotes | — |
| 26 | 25 | 249 | infrared | `RM 13 ` ⚠ espaço | 1 | — | 31 Piso Teto, 25 Tecnologia Da Informacão Myio13, 45 Todos os produtos, 23 Remotes | — |
| 27 | 245 | 248 | infrared | RM 38 | 1 | — | 26 `Comercial Performance ` ⚠ espaço, 31 Piso Teto, 45 Todos os produtos, 23 Remotes | — |
| 28 | 199 | 248 | infrared | RM 26 | 1 | — | 26 `Comercial Performance ` ⚠ espaço, 29 Cassetes, 45 Todos os produtos, 23 Remotes | — |
| 29 | 238 | 249 | infrared | RM 31 | 1 | — | 25 Tecnologia Da Informacão Myio13, 29 Cassetes, 45 Todos os produtos, 23 Remotes | — |
| 30 | 66 | 249 | infrared | RM 3 | 1 | — | 2 `Sala Pro Raiz ` ⚠ espaço, 45 Todos os produtos, 52 `Sala Reunião Pró-Raiz ` ⚠ espaço, 23 Remotes | — |
| 33 | 18 | 249 | infrared | RM 18 | 1 | — | 29 Cassetes, 45 Todos os produtos, 23 Remotes | — |
| 34 | 175 | 249 | infrared | RM 17 | 1 | — | 42 17, 29 Cassetes, 45 Todos os produtos, 23 Remotes | — |
| 35 | 87 | 248 | infrared | RM 20 | 1 | — | 27 `Sala Andre ` ⚠ espaço, 8 `Sala Diretor André ` ⚠ espaço, 45 Todos os produtos, 23 Remotes | — |
| 36 | 145 | 248 | infrared | RM 19 | 1 | — | 28 `Sala YURI ` ⚠ espaço, 7 Sala Diretor Yuri, 45 Todos os produtos, 23 Remotes | — |
| 37 | 78 | 248 | infrared | RM 25 | 1 | — | 45 Todos os produtos, 30 Auditório | — |
| 38 | 140 | 248 | infrared | RM 10 | 1 | — | 32 `sala Programa Raízes ` ⚠ espaço, 44 10, 45 Todos os produtos | — |
| 39 | 137 | 248 | infrared | RM 32 | 1 | — | 33 `Pessoa E Culturas ` ⚠ espaço, 45 Todos os produtos | — |
| 40 | 243 | 249 | infrared | RM 27 | 1 | — | 35 Estúdio 3, 45 Todos os produtos | — |
| 41 | 48 | 248 | infrared | RM 22 | 1 | — | 34 SalaPessoaCultura, 45 Todos os produtos | — |
| 42 | 24 | 249 | infrared | RM 34 | 1 | — | 36 `Telemarketing ` ⚠ espaço, 45 Todos os produtos | — |
| 43 | 133 | 249 | infrared | RM 24 | 1 | — | 37 `Sala Descanso ` ⚠ espaço, 39 Sala RH, 45 Todos os produtos | — |
| 44 | 74 | 248 | infrared | RM 11 | 1 | — | 9 `Recepção ` ⚠ espaço, 38 `Recepção ` ⚠ espaço, 45 Todos os produtos | — |
| 45 | 164 | 249 | infrared | RM 12 | 1 | — | 40 RH, 45 Todos os produtos, 23 Remotes | — |
| 46 | 99 | 249 | infrared | RM 33 | 1 | — | 45 Todos os produtos, 41 Ar Copa | — |
| 47 | 208 | 248 | infrared | RM 29 | 1 | — | 46 Estúdio 1 | — |
| 48 | 119 | 248 | infrared | RM 28 | 1 | — | 47 Estúdio 2 | — |
| 49 | 3 | 249 | infrared | RM 9 | 1 | — | 48 Cpd | — |
| 50 | 93 | 248 | infrared | RM 4 | 1 | — | 2 `Sala Pro Raiz ` ⚠ espaço, 52 `Sala Reunião Pró-Raiz ` ⚠ espaço | — |
| 51 | 31 | 248 | infrared | RM 2 | 1 | — | 1 Sala Raiz, 51 Sala  Reunião Raiz Educação | — |
| 52 | 44 | 249 | infrared | AC 34 | 1 | — | 41 Ar Copa | — |
| 53 | 94 | 249 | outlet | SW 21 | 2 | — | 16 Sala Tuco | 0 · presence_sensor · Presença TUCO<br>1 · lamp · calc |
| 54 | 85 | 249 | outlet | SW 25 | 2 | — | 30 Auditório | 0 · presence_sensor · `Presença Auditório ` ⚠ espaço |
| 56 | 153 | 249 | outlet | SW 6 | 2 | — | 5 Sala Reunião Dani, 54 Sala Reunião Dani | 1 · lamp · Presença Dani 6 |
| 57 | 95 | 248 | outlet | SW 5 | 2 | — | 3 Sala Juju, 55 Sala Reunião Juju | 0 · presence_sensor · Presença Juju 5<br>0 · lamp · check |
| 58 | 224 | 248 | outlet | SW 19 | 2 | — | 7 Sala Diretor Yuri, 28 `Sala YURI ` ⚠ espaço | 0 · presence_sensor · `Presença Yuri ` ⚠ espaço |
| 59 | 190 | 249 | outlet | SW 20 | 2 | — | 8 `Sala Diretor André ` ⚠ espaço, 27 `Sala Andre ` ⚠ espaço | — |
| 60 | 20 | 249 | outlet | SW 7 | 2 | — | 4 `Sala Ciça ` ⚠ espaço, 56 Sala Reunião Ciça | 0 · lamp · check 1<br>1 · lamp · check 2 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | Sala Raiz | 1, 4, 25, 51 |
| 2 | `Sala Pro Raiz ` ⚠ espaço | 1, 4, 30, 50 |
| 3 | Sala Juju | 3, 14, 57 |
| 4 | `Sala Ciça ` ⚠ espaço | 16, 60 |
| 5 | Sala Reunião Dani | 15, 56 |
| 6 | Hall Raiz / ProRaiz | 2, 3, 11, 24 |
| 7 | Sala Diretor Yuri | 18, 36, 58 |
| 8 | `Sala Diretor André ` ⚠ espaço | 18, 35, 59 |
| 9 | `Recepção ` ⚠ espaço | 1, 44 |
| 10 | Sala CPD | 2 |
| 11 | Todos Os Ares | 4 |
| 12 | `Sala Comercial ` ⚠ espaço | 5 |
| 13 | Todos | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 18 |
| 14 | Quadro 2 | 5, 6, 7, 8, 9, 13, 18 |
| 15 | Quadro 3 | 10, 11 |
| 16 | Sala Tuco | 18, 19, 53 |
| 17 | Myio 15 | 11, 20 |
| 18 | Myio14 | 21 |
| 19 | `Ar Marketing ` ⚠ espaço | 7, 22 |
| 21 | `AC Operações ` ⚠ espaço | 23 |
| 22 | Quadro 1 | 1, 2, 3, 4 |
| 23 | Remotes | 14, 15, 16, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 33, 34, 35, 36, 45 |
| 24 | Hall Pro Raiz | 2, 11, 24 |
| 25 | Tecnologia Da Informacão Myio13 | 7, 10, 26, 29 |
| 26 | `Comercial Performance ` ⚠ espaço | 27, 28 |
| 27 | `Sala Andre ` ⚠ espaço | 35, 59 |
| 28 | `Sala YURI ` ⚠ espaço | 18, 36, 58 |
| 29 | Cassetes | 7, 28, 29, 33, 34 |
| 30 | Auditório | 37, 54 |
| 31 | Piso Teto | 20, 21, 22, 23, 26, 27 |
| 32 | `sala Programa Raízes ` ⚠ espaço | 38 |
| 33 | `Pessoa E Culturas ` ⚠ espaço | 39 |
| 34 | SalaPessoaCultura | 41 |
| 35 | Estúdio 3 | 40 |
| 36 | `Telemarketing ` ⚠ espaço | 42 |
| 37 | `Sala Descanso ` ⚠ espaço | 43 |
| 38 | `Recepção ` ⚠ espaço | 1, 44 |
| 39 | Sala RH | 43 |
| 40 | RH | 4, 45 |
| 41 | Ar Copa | 5, 6, 46, 52 |
| 42 | 17 | 11, 34 |
| 43 | 14 | 10 |
| 44 | 10 | 2, 38 |
| 45 | Todos os produtos | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46 |
| 46 | Estúdio 1 | 47 |
| 47 | Estúdio 2 | 48 |
| 48 | Cpd | 2, 49 |
| 49 | Sala Raiz | ⚠ vazio |
| 50 | Salas de Reunião | ⚠ vazio |
| 51 | Sala  Reunião Raiz Educação | 25, 51 |
| 52 | `Sala Reunião Pró-Raiz ` ⚠ espaço | 30, 50 |
| 53 | Sala Reunião Tuco | ⚠ vazio |
| 54 | Sala Reunião Dani | 15, 56 |
| 55 | Sala Reunião Juju | 14, 57 |
| 56 | Sala Reunião Ciça | 16, 60 |

## RFIR devices

| id | type | category | name | output | slave | cmd ON | cmd OFF |
|---:|---|---|---|---|---|---|---|
| 1 | ir | other | AC 5 | both | 14 RM 5 | 27 Command | 16 Command |
| 2 | ir | other | AC 6 | both | 15 RM 6 | 38 Command | 40 Command |
| 3 | ir | other | AC 7 | both | 16 RM 7 | 50 Command | 55 Command |
| 4 | ir | other | AC 21 | both | 19 RM 21 | 76 Command | 73 Command |
| 5 | ir | other | AC 15 | both | 20 RM 15 | — | — |
| 6 | ir | other | AC 14 | both | 21 RM 14 | — | — |
| 7 | ir | other | AC 30 | both | 22 RM 30 | — | — |
| 8 | ir | other | AC 23 | both | 23 RM 23 | — | — |
| 9 | ir | other | AC 8 | intern | 24 RM 8 | — | — |
| 10 | ir | other | AC 16 | extern | 24 RM 8 | — | — |
| 11 | ir | ac | AC 1 | intern | 25 RM 1 | 123 Command | 117 Command |
| 12 | ir | ac | AC 13 | intern | 26 `RM 13 ` ⚠ espaço | — | — |
| 13 | ir | ac | AC 38 | intern | 27 RM 38 | — | — |
| 14 | ir | other | AC 26 | both | 28 RM 26 | — | — |
| 15 | ir | ac | AC 31 | intern | 29 RM 31 | — | — |
| 16 | ir | ac | AC 3 | intern | 30 RM 3 | 217 Command | 130 Command |
| 17 | ir | ac | AC 18 | intern | 33 RM 18 | — | — |
| 18 | ir | ac | AC 17 | both | 34 RM 17 | — | — |
| 19 | ir | other | AC 20 | intern | 35 RM 20 | — | — |
| 20 | ir | ac | AC 19 | intern | 36 RM 19 | — | — |
| 21 | ir | other | AC 37 | both | 37 RM 25 | 225 Command | 227 Command |
| 22 | ir | other | AC 25 | both | 37 RM 25 | 234 Command | 237 Command |
| 23 | ir | other | AC 10 | both | 38 RM 10 | 256 Command | 253 Command |
| 24 | ir | other | AC 32 | both | 39 RM 32 | — | — |
| 25 | ir | other | AC 27 | both | 40 RM 27 | — | — |
| 26 | ir | other | AC 22 | both | 41 RM 22 | — | — |
| 27 | ir | other | AC 34 | both | 42 RM 34 | — | — |
| 28 | ir | other | AC 24 | both | 43 RM 24 | 460 Command | 284 Command |
| 29 | ir | other | AC 11 | both | 44 RM 11 | — | — |
| 30 | ir | other | AC 12 | both | 45 RM 12 | 296 Command | 297 Command |
| 32 | ir | other | AC 36 | extern | 46 RM 33 | — | — |
| 33 | ir | other | AC 29 | both | 47 RM 29 | — | — |
| 34 | ir | other | AC 28 | both | 48 RM 28 | — | — |
| 35 | ir | other | AC 9 | both | 49 RM 9 | — | — |
| 36 | ir | other | AC 33 | intern | 46 RM 33 | — | — |
| 37 | ir | ac | AC 4 | intern | 50 RM 4 | 397 Command | 400 Command |
| 38 | ir | ac | AC 2 | intern | 51 RM 2 | 403 Command | 405 Command |
| 39 | ir | other | AC 35 | both | 52 AC 34 | — | — |

## RFIR remotes → buttons

| id | name | rfir_device | buttons (nome · command_id) |
|---:|---|---:|---|
| 1 | Controle  - AC_Juju | 1 | 21C · 6<br>19C · 12<br>`Desligar ` ⚠ espaço · 16<br>23C · 27<br>24C · 425 |
| 2 | Controle  - AC_Dani | 2 | 19C · 34<br>21C · 35<br>23C · 38<br>`Desligar ` ⚠ espaço · 40<br>Fan · 44<br>24C · 426 |
| 3 | Controle  - AC_CICA | 3 | 19C · 48<br>21C · 49<br>23C · 50<br>`Ciça ` ⚠ espaço · 54<br>`Desligar ` ⚠ espaço · 55<br>T1 · 66<br>t2 · 68<br>t3 · 69<br>24C · 427 |
| 4 | Controle  - AC_Tuco | 4 | `Desligar ` ⚠ espaço · 73<br>19C · 74<br>21C · 75<br>23C · 76 |
| 5 | Controle  - AC_Myio15 | 5 | 19C · 510<br>20C · 512<br>21C · 517<br>22C · 530<br>23C · 533<br>24C · 534<br>Desligar · 540 |
| 6 | Controle  - AC_Myio14 | 6 | 19C · 84<br>21C · 85<br>23C · 86<br>`Desligar ` ⚠ espaço · 89<br>24C · 444 |
| 7 | Controle  - AC_Marketing | 7 | 19C · 93<br>21C · 94<br>23C · 96<br>`Desligar ` ⚠ espaço · 97<br>24C · 446 |
| 8 | Controle  - AC_3F_Operacoes | 8 | 19C · 103<br>21C · 104<br>23C · 106<br>`Desligar ` ⚠ espaço · 108<br>24C · 448 |
| 9 | Controle  - Hall Pro-Raiz | 9 | 19C · 114<br>Desligar · 115<br>21C · 154<br>23C · 155<br>24C · 421 |
| 10 | Controle  - Piso Teto Hall Pro Raiz | 10 | 19C · 156<br>21C · 157<br>23C · 158<br>`Desligar ` ⚠ espaço · 161<br>19C SP1 · 325<br>19C SP2 · 326<br>19C SP3 · 327<br>19C SP4 · 328<br>19C SPAuto · 329<br>20C SP1 · 330<br>20C SP2 · 331<br>20C SP3 · 332<br>20C SP4 · 333<br>20C SPAuto · 334<br>21C SP1 · 335<br>21C SP2 · 339<br>21C SP3 · 340<br>21C SP4 · 341<br>21C SPAuto · 342<br>22C SP1 · 343<br>22C SP2 · 344<br>22C SP3 · 345<br>22C SP4 · 346<br>22C SPAuto · 347<br>23C SP1 · 348<br>23C SP2 · 349<br>23C SP3 · 350<br>23C SP4 · 351<br>23C SPAuto · 352<br>24C · 429 |
| 11 | Controle  - Sala Raiz | 11 | `desligar ` ⚠ espaço · 117<br>23 · 123<br>21 · 124<br>19C · 221<br>24C · 423 |
| 12 | Controle  - AC Tec.Informação | 12 | 19C · 206<br>23C · 207<br>Desligar · 127<br>21 · 128<br>25 · 412<br>24 · 413 |
| 13 | `Controle  - Ckmercial Performance ` ⚠ espaço | 13 | 19C · 194<br>21C · 195<br>23C · 196<br>`Desligar ` ⚠ espaço · 197<br>24C · 457 |
| 14 | Controle  - AC Této | 14 | 21C · 140<br>Desligar · 141<br>19C · 176<br>23C SP4 · 393<br>23C SP1 · 394<br>23C · 185<br>24C · 437 |
| 15 | Controle  - AC Této | 15 | 19C · 473<br>20C · 474<br>21C · 475<br>23C · 486<br>24C · 495<br>Desligar · 497<br>22C · 509 |
| 16 | Controle  - AC Pró Raiz | 16 | 21 · 129<br>Desligar · 130<br>23C · 217<br>19C · 218<br>24C · 418 |
| 17 | Controle  - Myio18 | 17 | 19C · 162<br>21C · 163<br>23C · 164<br>`Desligar ` ⚠ espaço · 165<br>19C SP1 · 353<br>19C SP2 · 354<br>19C SP3 · 355<br>19C SPAuto · 357<br>20C SP1 · 358<br>20C SP2 · 361<br>20C SP3 · 362<br>20C SPAuto · 363<br>21C SP1 · 364<br>21C SP2 · 366<br>21C SP3 · 368<br>21C SPAuto · 370<br>22C SP1 · 371<br>22C SP2 · 374<br>22C SP3 · 375<br>22C SPAuto · 377<br>23C SP1 · 378<br>23C SP2 · 381<br>23C SP3 · 382<br>23C SPAuto · 385<br>24C · 430 |
| 18 | Controle  - Myio 17 | 18 | 19C · 146<br>21C · 149<br>23C · 150<br>Desligar · 392 |
| 19 | Controle  - AC André | 19 | 19C · 208<br>21C · 209<br>23C · 210<br>Deletar · 211 |
| 20 | Controle  - AC Yuri | 20 | `Desligar ` ⚠ espaço · 136<br>19C · 212<br>21C · 213<br>23C · 216 |
| 21 | Controle  - RM_PisoTeto | 21 | 19C · 224<br>21C · 225<br>23C · 226<br>`Desligar ` ⚠ espaço · 227<br>24C · 462 |
| 22 | Controle  - RM_SplitAuditório | 22 | 19C · 230<br>21C · 231<br>23C · 234<br>`Desligar ` ⚠ espaço · 237<br>24C · 461 |
| 23 | Controle  - RM_SalaProgramaRaízes | 23 | 19C · 238<br>21C · 239<br>`Desligar ` ⚠ espaço · 253<br>23C · 256<br>24C · 439 |
| 24 | Controle  - RM_PessoaCultura | 24 | 19C · 257<br>21C · 259<br>23C · 260<br>`Desligar ` ⚠ espaço · 261<br>24C · 449 |
| 25 | Controle  - RM_Estudio3 | 25 | 19C · 271<br>21C · 272<br>23C · 273<br>`Desligar ` ⚠ espaço · 274<br>24C · 438 |
| 26 | Controle  - RM_salinhaPessoaCultura | 26 | 19C · 266<br>21C · 267<br>Desligar · 269<br>23C · 270<br>23N · 386<br>24C · 454 |
| 27 | Controle  - RM_Telemarketing | 27 | 19C · 275<br>21C · 276<br>23C · 277<br>Desligar · 278<br>24C · 456 |
| 28 | Controle  - RM_Descanso | 28 | 19C · 279<br>21C · 280<br>23C · 281<br>`Desligar ` ⚠ espaço · 284<br>24C · 460 |
| 29 | Controle  - RM_Recepcao | 29 | 19C · 285<br>21C · 287<br>23C · 290<br>`Desligar ` ⚠ espaço · 291<br>24C · 416 |
| 30 | Controle  - RM_Sala RH | 30 | 19C · 295<br>21C · 296<br>`Desligar ` ⚠ espaço · 297<br>23C · 298 |
| 31 | Controle  - RM_Copa | — | ⚠ sem botões |
| 32 | Controle  - RM_Copa2 | 32 | 19C · 299<br>21C · 300<br>23C · 301<br>`Desligar ` ⚠ espaço · 302<br>24C · 459 |
| 33 | Controle  - AC Estúdio 1 | 33 | 19C · 305<br>21C · 306<br>23C · 307<br>Desligar · 308 |
| 34 | Controle  - AC Estúdio 2 | 34 | 19C · 313<br>21C · 314<br>23C · 315<br>Desligar · 316 |
| 35 | Controle  - AC 9 | 35 | 19C · 317<br>21C · 318<br>23C · 319<br>18C · 320<br>`Desligar ` ⚠ espaço · 321<br>20C · 322<br>22C · 323<br>19C Max · 324 |
| 36 | Controle  - AC 35 | 36 | `19C ` ⚠ espaço · 388<br>21C · 389<br>23C · 390<br>Desligar · 391<br>24C · 458 |
| 37 | Controle  - Ac 02 | 37 | 19 · 395<br>21 · 396<br>23 · 397<br>25 · 399<br>Desligar · 400<br>24C · 420 |
| 38 | Controle  - AC02 | 38 | 19 · 401<br>21 · 402<br>23 · 403<br>Desligar · 405<br>24 · 406 |
| 39 | Controle  - AC 35 | 39 | 19 · 463<br>21 · 464<br>23 · 465<br>24 · 468<br>Desligar · 469 |
