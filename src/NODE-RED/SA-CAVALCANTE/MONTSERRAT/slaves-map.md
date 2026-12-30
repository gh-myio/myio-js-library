# Slaves Map — Montserrat (Sá Cavalcante)

> Central: **Montserrat (Sá Cavalcante)** · Gateway `186bbdcb-95bc-4290-bf33-1ce89e48ffb4` · Central ID `—` · Frequência `—`
> IPv6: `200:abb2:e99:ec3d:eaf8:2d90:7bd9:42cc`
> Total slaves: **197** · channels: **135** · ambients: **129** · `ambients_rfir_slaves_rel`: **205** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-12-30 19:57 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 129 · `outlet` 68

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ✅ `186bbdcb-95bc-4290-bf33-1ce89e48ffb4` |
| `CENTRAL_ID` | ✅ `[27,72,1,1]` |
| `FREQUENCY` | ✅ `115` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

Outras chaves: `NODERED_ENABLED` = true

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 1 | 1 | 248 | three_phase_sensor | 3F SCMS002 | 3 | 0 | 2 002 | — |
| 2 | 2 | 248 | outlet | HIDR. SCMS101AL1 | 2 | — | 3 101A_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS101AL1 x10 |
| 3 | 3 | 248 | three_phase_sensor | 3F SCMS101AL1 | 3 | 0 | 3 101A_L1 | — |
| 4 | 4 | 248 | outlet | HIDR. SCMS101BL1 | 2 | — | 4 101B_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS101BL1 x10 |
| 5 | 5 | 248 | three_phase_sensor | 3F SCMS101BL1 | 3 | 0 | 4 101B_L1 | — |
| 6 | 6 | 248 | outlet | HIDR. SCMS101CL1 | 2 | — | 5 101C_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS101CL1 x10 |
| 7 | 7 | 248 | three_phase_sensor | 3F SCMS101CL1 | 3 | 0 | 5 101C_L1 | — |
| 8 | 8 | 248 | three_phase_sensor | 3F SCMS102BL1 | 3 | 0 | 6 102B_L1 | — |
| 9 | 9 | 248 | three_phase_sensor | 3F SCMS102CDEL1 | 3 | 0 | 7 102CDE_L1 | — |
| 10 | 10 | 248 | outlet | HIDR. SCMS103CL1 | 2 | — | 8 103C_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS103CL1 |
| 11 | 11 | 248 | three_phase_sensor | 3F SCMS103CL1 | 3 | 0 | 8 103C_L1 | — |
| 12 | 12 | 248 | outlet | HIDR. SCMS103DL1 | 2 | — | 9 103D_L1 | 0 · presence_sensor · Energia<br>0 · lamp · ignorar<br>1 · flow_sensor · HIDR. SCMS103DL1 x10 |
| 13 | 13 | 248 | three_phase_sensor | 3F SCMS103DL1 | 3 | 0 | 9 103D_L1 | 0 · lamp · ignorar |
| 14 | 14 | 248 | outlet | HIDR. SCMS103EFL1 | 2 | — | 10 103EF_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS103EFL1 x10 |
| 15 | 15 | 248 | three_phase_sensor | 3F SCMS103EFL1 | 3 | 0 | 10 103EF_L1 | — |
| 16 | 16 | 248 | three_phase_sensor | 3F SCMS103HL1 | 3 | 0 | 11 103H_L1 | — |
| 17 | 17 | 248 | outlet | HIDR. SCMS103IL1 | 2 | — | 12 103I_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS103IL1 x10 |
| 18 | 18 | 248 | three_phase_sensor | 3F SCMS103JKLL1 | 3 | 0 | 13 103JKL_L1 | — |
| 19 | 19 | 248 | outlet | HIDR. SCMS103MNOPL1 | 2 | — | 14 103MNOP_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS103MNOPL1 |
| 20 | 20 | 248 | three_phase_sensor | 3F SCMS104CDL1 | 3 | 1 | 15 104CD_L1 | — |
| 21 | 21 | 248 | outlet | HIDR. SCMS105AL1 | 2 | — | 16 105A_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS105AL1 x10 |
| 22 | 22 | 248 | three_phase_sensor | 3F SCMS105AL1 | 3 | 0 | 16 105A_L1 | — |
| 23 | 23 | 248 | outlet | HIDR. SCMS105 | 2 | — | 17 105BCDEFG_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS105 x10 |
| 24 | 24 | 248 | three_phase_sensor | 3F SCMS105 x80 x80A | 3 | 0 | 17 105BCDEFG_L1 | — |
| 25 | 25 | 248 | three_phase_sensor | 3F SCMS106ABL1 | 3 | 0 | 18 106AB_L1 | — |
| 26 | 26 | 248 | three_phase_sensor | 3F SCMS106CL1 | 3 | 0 | 19 106C_L1 | — |
| 27 | 27 | 248 | outlet | HIDR. SCMS106EL1 | 2 | — | 20 106E_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS106EL1 x10 |
| 28 | 28 | 248 | three_phase_sensor | 3F SCMS106EL1 | 3 | 0 | 20 106E_L1 | — |
| 29 | 29 | 248 | outlet | HIDR. SCMS106FL1 | 2 | — | 21 106F_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS106FL1 x10 |
| 30 | 30 | 248 | three_phase_sensor | 3F SCMS106FL1 | 3 | 0 | 21 106F_L1 | — |
| 31 | 31 | 248 | outlet | HIDR. SCMS106GL1 | 2 | — | 22 106G_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS106GL1 x10 |
| 32 | 32 | 248 | three_phase_sensor | 3F SCMS106GL1 | 3 | 0 | 22 106G_L1 | — |
| 33 | 33 | 248 | outlet | HIDR. SCMS106HIL1 | 2 | — | 23 106HI_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS106HIL1 x10 |
| 34 | 34 | 248 | three_phase_sensor | 3F SCMS106HIL1 | 3 | 0 | 23 106HI_L1 | — |
| 35 | 35 | 248 | outlet | HIDR. SCMS106JL1 | 2 | — | 24 106J_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS106JL1 x10 |
| 36 | 36 | 248 | three_phase_sensor | 3F SCMS106JL1 | 3 | 0 | 24 106J_L1 | — |
| 37 | 37 | 248 | three_phase_sensor | 3F SCMS106KL1 | 3 | 0 | 25 106K_L1 | 0 · lamp · ignorar |
| 38 | 38 | 248 | three_phase_sensor | 3F SCMS106ML1 | 3 | 0 | 26 106M_L1 | 0 · lamp · ignorar |
| 39 | 39 | 248 | three_phase_sensor | 3F SCMS106NL1 | 3 | 0 | 27 106N_L1 | — |
| 40 | 40 | 248 | three_phase_sensor | 3F SCMS106OPL1 | 3 | 0 | 28 106OP_L1 | — |
| 41 | 41 | 248 | outlet | HIDR. SCMS107AL1 | 2 | — | 29 107A_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS107AL1 x10 |
| 42 | 42 | 248 | three_phase_sensor | 3F SCMS107AL1 | 3 | 0 | 29 107A_L1 | — |
| 43 | 43 | 248 | outlet | HIDR. SCMS107BCDL1 | 2 | — | 30 107BCD_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS107BCDL1 x10 |
| 44 | 44 | 248 | three_phase_sensor | 3F SCMS107BCDL1 | 3 | 0 | 30 107BCD_L1 | — |
| 45 | 45 | 248 | three_phase_sensor | 3F SCMS107EL1 | 3 | 0 | 31 107E_L1 | — |
| 46 | 46 | 248 | outlet | HIDR. SCMS202AL2 | 2 | — | 32 202A_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS202AL2 x10 |
| 47 | 47 | 248 | three_phase_sensor | 3F SCMS202AL2 | 3 | 2 | 32 202A_L2 | — |
| 48 | 48 | 248 | three_phase_sensor | 3F SCMS203AL2 | 3 | 0 | 33 203A_L2 | — |
| 49 | 49 | 248 | three_phase_sensor | 3F SCMS203BL2 | 3 | 0 | 34 203B_L2 | — |
| 50 | 50 | 248 | outlet | HIDR. SCMS203CL2 | 2 | — | 35 203C_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS203CL2 x10 |
| 51 | 51 | 248 | three_phase_sensor | 3F SCMS203CL2 | 3 | 0 | 35 203C_L2 | — |
| 52 | 52 | 248 | three_phase_sensor | 3F SCMS203DL2 | 3 | 0 | 36 203D_L2 | — |
| 53 | 53 | 248 | outlet | HIDR. SCMS203EL2 | 2 | — | 37 203E_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS203EL2 x10 |
| 54 | 54 | 248 | three_phase_sensor | 3F SCMS203EL2 | 3 | 0 | 37 203E_L2 | — |
| 55 | 55 | 248 | outlet | HIDR. SCMS203FL2 | 2 | — | 38 203F_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS203FL2 x10 |
| 56 | 56 | 248 | outlet | HIDR. SCMS203GL2 | 2 | — | 39 203G_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS203GL2 |
| 57 | 57 | 248 | three_phase_sensor | 3F SCMS203GL2 | 3 | 0 | 39 203G_L2 | — |
| 58 | 58 | 248 | outlet | HIDR. SCMS203JL2 | 2 | — | 40 203J_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS203JL2 x10 |
| 59 | 59 | 248 | three_phase_sensor | 3F SCMS203JL2 | 3 | 0 | 40 203J_L2 | 0 · lamp · ignorar |
| 60 | 60 | 248 | outlet | HIDR. SCMS204ABCDEL2 | 2 | — | 41 204ABCDE_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS204ABCDEL2 |
| 61 | 61 | 248 | three_phase_sensor | 3F SCMS204ABCDEL2 | 3 | 1 | 41 204ABCDE_L2 | — |
| 62 | 62 | 248 | outlet | HIDR. SCMS205ABL2 | 2 | — | 42 205AB_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS205ABL2 x10 |
| 63 | 63 | 248 | three_phase_sensor | 3F SCMS205ABL2 | 3 | 0 | 42 205AB_L2 | — |
| 64 | 64 | 248 | three_phase_sensor | 3F SCMS205CL2 | 3 | 0 | 43 205C_L2 | — |
| 65 | 65 | 248 | outlet | HIDR. SCMS205DL2 | 2 | — | 44 205D_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS205DL2 x10 |
| 66 | 66 | 248 | three_phase_sensor | 3F SCMS205DL2 | 3 | 0 | 44 205D_L2 | — |
| 67 | 67 | 248 | three_phase_sensor | 3F SCMS205FL2 | 3 | 0 | 45 205F_L2 | — |
| 68 | 68 | 248 | outlet | HIDR. SCMS206ABCL2 | 2 | — | 46 206ABC_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS206ABCL2 |
| 69 | 69 | 248 | three_phase_sensor | 3F SCMS206ABCL2 | 3 | 0 | 46 206ABC_L2 | — |
| 70 | 70 | 248 | three_phase_sensor | 3F SCMS206 | 3 | 0 | 47 206DEFGHIJ_L2 | — |
| 71 | 71 | 248 | outlet | HIDR. SCMS207CL2 | 2 | — | 48 207C_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS207CL2 x10 |
| 72 | 72 | 248 | three_phase_sensor | 3F SCMS207CL2 | 3 | 0 | 48 207C_L2 | — |
| 73 | 73 | 248 | three_phase_sensor | 3F SCMS207EL2 | 3 | 0 | 49 207E_L2 | — |
| 74 | 74 | 248 | outlet | HIDR. SCMS207FGL2 | 2 | — | 50 207FG_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS207FGL2 x10 |
| 75 | 75 | 248 | three_phase_sensor | 3F SCMS207FGL2 | 3 | 0 | 50 207FG_L2 | — |
| 76 | 76 | 248 | outlet | HIDR. SCMS301CL3 | 2 | — | 51 301C_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS301CL3 x10 |
| 77 | 77 | 248 | three_phase_sensor | 3F SCMS301CL3 | 3 | 1 | 51 301C_L3 | — |
| 78 | 78 | 248 | three_phase_sensor | 3F SCMS301DL3 | 3 | 0 | 52 301D_L3 | 0 · lamp · ignorar |
| 79 | 79 | 248 | outlet | HIDR. SCMS301EL3 | 2 | — | 53 301E_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS301EL3 x10 |
| 80 | 80 | 248 | three_phase_sensor | 3F SCMS301EL3 | 3 | 0 | 53 301E_L3 | — |
| 81 | 81 | 248 | outlet | HIDR. SCMS301FL3 | 2 | — | 54 301F_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS301FL3 x10 |
| 82 | 82 | 248 | three_phase_sensor | 3F SCMS301FL3 | 3 | 0 | 54 301F_L3 | — |
| 83 | 83 | 248 | outlet | HIDR. SCMS301GL3 | 2 | — | 55 301G_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS301GL3 x10 |
| 84 | 84 | 248 | three_phase_sensor | 3F SCMS301GL3 | 3 | 0 | 55 301G_L3 | — |
| 85 | 85 | 248 | outlet | HIDR. SCMS302ABL3 | 2 | — | 56 302AB_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS302ABL3 x10 |
| 86 | 86 | 248 | three_phase_sensor | 3F SCMS302ABL3 | 3 | 1 | 56 302AB_L3 | — |
| 87 | 87 | 248 | outlet | HIDR. SCMS302DL3 | 2 | — | 57 302D_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS302DL3 x10 |
| 88 | 88 | 248 | three_phase_sensor | 3F SCMS302DL3 | 3 | 0 | 57 302D_L3 | — |
| 89 | 89 | 248 | outlet | HIDR. SCMS303AL3 | 2 | — | 58 303A_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS303AL3 x10 |
| 90 | 90 | 248 | three_phase_sensor | 3F SCMS303AL3 x50 x50A | 3 | 0 | 58 303A_L3 | — |
| 91 | 91 | 248 | outlet | HIDR. SCMS303BL3 | 2 | — | 59 303B_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS303BL3 x10 |
| 92 | 92 | 248 | three_phase_sensor | 3F SCMS303BL3 | 3 | 0 | 59 303B_L3 | — |
| 93 | 93 | 248 | outlet | HIDR. SCMS303CL3 | 2 | — | 60 303C_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS303CL3 x10 |
| 94 | 94 | 248 | outlet | HIDR. SCMS304AL3 | 2 | — | 61 304A_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS304AL3 x10 |
| 95 | 95 | 248 | three_phase_sensor | 3F SCMS304AL3 | 3 | 1 | 61 304A_L3 | — |
| 96 | 96 | 248 | outlet | HIDR. SCMS304CL3 | 2 | — | 62 304C_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS304CL3 x10 |
| 97 | 97 | 248 | three_phase_sensor | 3F SCMS304CL3 | 3 | 0 | 62 304C_L3 | — |
| 98 | 98 | 248 | outlet | HIDR. SCMS304DL3 | 2 | — | 63 304D_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS304DL3 x10 |
| 99 | 99 | 248 | three_phase_sensor | 3F SCMS304DL3 | 3 | 1 | 63 304D_L3 | — |
| 100 | 100 | 248 | outlet | HIDR. SCMS305AL3 | 2 | — | 64 305A_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS305AL3 x10 |
| 101 | 101 | 248 | three_phase_sensor | 3F SCMS305AL3 x50 x50A | 3 | 0 | 64 305A_L3 | — |
| 102 | 102 | 248 | outlet | HIDR. SCMS305CDL3 | 2 | — | 65 305CD_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMS305CDL3 x10 |
| 103 | 103 | 248 | three_phase_sensor | 3F SCMS305CDL3 x50 x50A | 3 | 0 | 65 305CD_L3 | — |
| 104 | 104 | 248 | three_phase_sensor | 3F SCMS305CDL3_2 | 3 | 0 | 65 305CD_L3 | 0 · lamp · ignorar |
| 105 | 105 | 248 | three_phase_sensor | 3F SCMSD106DL1 | 3 | 0 | 66 D106D_L1 | — |
| 106 | 106 | 248 | three_phase_sensor | 3F SCMSQ103L1 | 3 | 0 | 67 Q103_L1 | — |
| 107 | 107 | 248 | three_phase_sensor | 3F SCMSQ105L1 | 3 | 0 | 68 Q105_L1 | — |
| 108 | 108 | 248 | outlet | HIDR. SCMSQ106L1 | 2 | — | 69 Q106_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMSQ106L1 x10 |
| 109 | 109 | 248 | three_phase_sensor | 3F SCMSQ106L1 | 3 | 0 | 69 Q106_L1 | — |
| 110 | 110 | 248 | three_phase_sensor | 3F SCMSQ106CL1 | 3 | 0 | 70 Q106C_L1 | — |
| 111 | 111 | 248 | outlet | HIDR. SCMSQ107L1 | 2 | — | 71 Q107_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMSQ107L1 x10 |
| 112 | 112 | 248 | three_phase_sensor | 3F SCMSQ107L1 | 3 | 0 | 71 Q107_L1 | — |
| 113 | 113 | 248 | outlet | HIDR. SCMSQ108 | 2 | — | 72 `Q108 depósito ` ⚠ espaço | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMSQ108 x10 |
| 114 | 114 | 248 | three_phase_sensor | 3F SCMSQ108 | 3 | 0 | 73 Q108_L1 | — |
| 115 | 115 | 248 | outlet | HIDR. SCMSQ108L1 | 2 | — | 73 Q108_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMSQ108L1 x10 |
| 116 | 116 | 248 | three_phase_sensor | 3F SCMSQ108L1 | 3 | 0 | 72 `Q108 depósito ` ⚠ espaço | — |
| 117 | 117 | 248 | three_phase_sensor | 3F SCMSQ109L1 | 3 | 0 | 74 Q109_L1 | — |
| 118 | 118 | 248 | three_phase_sensor | 3F SCMSQ111L1 | 3 | 0 | 75 Q111_L1 | — |
| 119 | 119 | 248 | three_phase_sensor | 3F SCMSQ119L1 | 3 | 0 | 76 Q119_L1 | — |
| 120 | 120 | 248 | three_phase_sensor | 3F SCMSQ208L2 | 3 | 0 | 77 Q208_L2 | — |
| 121 | 121 | 248 | three_phase_sensor | 3F SCMSQ218L2 | 3 | 0 | 78 Q218_L2 | — |
| 122 | 122 | 248 | outlet | HIDR. SCMSQ301L3 | 2 | — | 79 Q301_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMSQ301L3 x10 |
| 123 | 123 | 248 | three_phase_sensor | 3F SCMSQ301L3 | 3 | 0 | 79 Q301_L3 | 0 · lamp · ignorar |
| 124 | 124 | 248 | outlet | HIDR. SCMSQ302L3 | 2 | — | 80 Q302_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMSQ302L3 x10 |
| 125 | 125 | 248 | three_phase_sensor | 3F SCMSQ302L3 | 3 | 0 | 80 Q302_L3 | — |
| 126 | 126 | 248 | outlet | HIDR. SCMSQG1G1 | 2 | — | 81 QG1_G1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMSQG1G1 x10 |
| 127 | 127 | 248 | three_phase_sensor | 3F SCMSQG1G1 | 3 | 0 | 81 QG1_G1 | — |
| 128 | 128 | 248 | three_phase_sensor | 3F ESRL. SCMSAC-ER1_L1 | 3 | 0 | 82 AC-ER1_L1 | — |
| 129 | 129 | 248 | three_phase_sensor | 3F ESRL. SCMSAC-ER2_L1 | 3 | 0 | 83 AC-ER2_L1 | — |
| 130 | 130 | 248 | three_phase_sensor | 3F ESRL. SCMSAC-ER3_L2 | 3 | 0 | 84 AC-ER3_L2 | — |
| 131 | 131 | 248 | three_phase_sensor | 3F ESRL. SCMSAC-ER4_L2 | 3 | 0 | 85 AC-ER4_L2 | — |
| 132 | 132 | 248 | three_phase_sensor | 3F ELEV. SCMSAC-ES1_L3 | 3 | 1 | 86 AC-ES1_L3 | — |
| 133 | 133 | 248 | three_phase_sensor | 3F ELEV. SCMSAC-ES2_L3 | 3 | 1 | 87 AC-ES2_L3 | — |
| 134 | 134 | 248 | three_phase_sensor | 3F ELEV. SCMSAC-ED1_L3 | 3 | 1 | 88 AC-ED1_L3 | — |
| 135 | 135 | 248 | three_phase_sensor | 3F ELEV. SCMSAC-ED2_L3 | 3 | 1 | 89 AC-ED2_L3 | — |
| 136 | 136 | 248 | three_phase_sensor | 3F MOTR. SCMSAC-AR1_L1 | 3 | 2 | 90 AC-AR1_L1, 122 Roof Top TODOs | — |
| 137 | 137 | 248 | three_phase_sensor | 3F MOTR. SCMSAC-AR2_L1 | 3 | 2 | 91 AC-AR2_L1, 122 Roof Top TODOs | — |
| 138 | 138 | 248 | three_phase_sensor | 3F MOTR. SCMSAC-AR3_L1 | 3 | 1 | 92 AC-AR3_L1, 122 Roof Top TODOs | — |
| 139 | 139 | 248 | three_phase_sensor | 3F MOTR. SCMSAC-AR4_L1 | 3 | 1 | 93 AC-AR4_L1, 122 Roof Top TODOs | — |
| 140 | 140 | 248 | three_phase_sensor | 3F MOTR. SCMSAC-AR5_L2 | 3 | 1 | 94 AC-AR5_L2, 122 Roof Top TODOs | — |
| 141 | 141 | 248 | three_phase_sensor | 3F MOTR. SCMSAC-AR6_L2 | 3 | 1 | 95 AC-AR6_L2, 122 Roof Top TODOs | — |
| 142 | 142 | 248 | three_phase_sensor | 3F MOTR. SCMSAC-AR7_L2 | 3 | 1 | 96 AC-AR7_L2, 122 Roof Top TODOs | — |
| 143 | 143 | 248 | three_phase_sensor | 3F MOTR. SCMSAC-AR8_L2 | 3 | 1 | 97 AC-AR8_L2, 122 Roof Top TODOs | — |
| 144 | 144 | 248 | outlet | TEMP. SCMS_L1_FRENTE_106D | 2 | — | 98 TEMP_L1_FRENTE_106D | — |
| 145 | 145 | 248 | outlet | TEMP. SCMS_L1_FRENTE_Q106L1 | 2 | — | 99 TEMP_L1_FRENTE_Q106L1 | — |
| 146 | 146 | 248 | outlet | TEMP. SCMS_L2_FRENTE_205DL2 | 2 | — | 100 TEMP_L2_FRENTE_205DL2 | — |
| 147 | 147 | 248 | outlet | TEMP. SCMS_L2_FRENTE_203EL2 | 2 | — | 101 TEMP_L2_FRENTE_203EL2 | — |
| 148 | 148 | 248 | outlet | TEMP. SCMS_L3_FRENTE_304CL3 | 2 | — | 102 TEMP_L3_FRENTE_304CL3 | — |
| 149 | 149 | 248 | outlet | TEMP. SCMS_L3_FRENTE_301EL3 | 2 | — | 103 TEMP_L3_FRENTE_301EL3 | — |
| 150 | 150 | 248 | outlet | HIDR. SCMSBANMASCL1 | 2 | — | 104 BAN_MASC_L1 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMSBANMASCL1 x10 |
| 151 | 151 | 248 | outlet | HIDR. SCMSBANFEML1 | 2 | — | 105 BAN_FEM_L1 | 0 · presence_sensor · Energia<br>0 · lamp · tEste<br>1 · flow_sensor · HIDR. SCMSBANFEML1 x10<br>1 · lamp · C2 |
| 152 | 152 | 248 | outlet | HIDR. SCMSBANMASCL2 | 2 | — | 106 BAN_MASC_L2 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMSBANMASCL2 x10 |
| 153 | 153 | 248 | outlet | HIDR. SCMSBANFEML2 | 2 | — | 107 BAN_FEM_L2 | 0 · presence_sensor · Energia<br>0 · lamp · check<br>1 · flow_sensor · HIDR. SCMSBANFEML2 x10 |
| 154 | 154 | 248 | outlet | HIDR. SCMSBANMASCL3 | 2 | — | 108 BAN_MASC_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMSBANMASCL3 x10 |
| 155 | 155 | 248 | outlet | HIDR. SCMSBANFEML3 | 2 | — | 109 BAN_FEM_L3 | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. SCMSBANFEML3 x10 |
| 156 | 238 | 249 | three_phase_sensor | Cobertura 1 | 3 | — | ⚠ sem ambient | — |
| 157 | 159 | 248 | three_phase_sensor |  | 3 | — | ⚠ sem ambient | — |
| 158 | 55 | 249 | three_phase_sensor | 3F MOTR. SCMSROOFTOP 01 | 3 | — | 111 AC-L4, 122 Roof Top TODOs | — |
| 159 | 146 | 249 | three_phase_sensor | 3F SCMSROOFTOP 02 | 3 | — | 111 AC-L4, 122 Roof Top TODOs | — |
| 160 | 192 | 249 | three_phase_sensor | 3F SCMSROOFTOP 03 | 3 | — | 111 AC-L4 | — |
| 161 | 234 | 248 | three_phase_sensor | 3F SCMSROOFTOP 04 | 3 | — | 111 AC-L4, 122 Roof Top TODOs | — |
| 162 | 117 | 249 | three_phase_sensor |  | 3 | — | ⚠ sem ambient | — |
| 163 | 193 | 248 | three_phase_sensor | 3F SCMSROOFTOP 05 | 3 | — | 111 AC-L4 | — |
| 164 | 104 | 249 | three_phase_sensor | 3F SCMSROOFTOP 06 | 3 | — | 111 AC-L4 | — |
| 165 | 25 | 249 | three_phase_sensor |  | 3 | — | ⚠ sem ambient | — |
| 166 | 33 | 249 | three_phase_sensor | 3F SCMSROOFTOP 07 | 3 | — | 111 AC-L4, 122 Roof Top TODOs | — |
| 167 | 202 | 249 | three_phase_sensor | 3F SCMSROOFTOP 08 | 3 | — | 111 AC-L4 | — |
| 168 | 174 | 248 | three_phase_sensor | 3F SCMSROOFTOP 09 | 3 | — | 111 AC-L4 | — |
| 169 | 243 | 249 | three_phase_sensor | `3F SCMS AC-Geral_Trafo1 x390 x415A  ` ⚠ espaço | 3 | — | 112 SCMS-TRAFO | — |
| 170 | 130 | 249 | three_phase_sensor | AC-Geral_Trafo2 x400 x400A | 3 | — | 112 SCMS-TRAFO | — |
| 171 | 229 | 249 | three_phase_sensor | 3F SCMS AC-Geral_Trafo3 x400 x400A | 3 | — | 112 SCMS-TRAFO | — |
| 172 | 122 | 249 | outlet | Reboot | 2 | — | 113 Reboot | — |
| 173 | 83 | 249 | outlet | HIDR. SCMS305BL3 | 2 | — | 114 305B | 0 · presence_sensor · `Energia ` ⚠ espaço<br>1 · flow_sensor · HIDR. SCMS305BL3 x10 |
| 174 | 203 | 248 | three_phase_sensor | 3F SCMS AC-ARGERAL x375 x420A | 3 | 0 | 1 teste, 112 SCMS-TRAFO | — |
| 175 | 201 | 248 | three_phase_sensor | 3F SCMSAC-BI_Grande | 3 | 1 | 119 `Bomba Incêndio ` ⚠ espaço | — |
| 176 | 202 | 248 | three_phase_sensor | 3F SCMSAC_BI_Jockey | 3 | 0 | 119 `Bomba Incêndio ` ⚠ espaço | — |
| 177 | 162 | 249 | outlet | Hidr. SCMS304B_L3 | 2 | — | 115 304B | 0 · presence_sensor · `Energia ` ⚠ espaço<br>1 · flow_sensor · Hidr. SCMS304B_L3 x10 |
| 178 | 248 | 249 | three_phase_sensor | 3F SCMS301ABL3 | 3 | — | 117 SCMS301AB_L3 | — |
| 179 | 209 | 249 | three_phase_sensor | 3F SCMS103GL1 | 3 | — | 118 103g | — |
| 180 | 162 | 248 | three_phase_sensor | 3F SCMS207D_L2 | 3 | — | 120 207D | — |
| 181 | 42 | 249 | three_phase_sensor | 3F SCMSQ301OFIL3 | 3 | — | 79 Q301_L3 | — |
| 182 | 208 | 249 | three_phase_sensor | 3F OLD_SCMSL1_Geral_Entrada x2580 x30A x90.5v | 3 | — | 121 Geral, 112 SCMS-TRAFO | — |
| 183 | 84 | 249 | three_phase_sensor | Bomba 01 | 3 | — | 123 `Bombas Agua Potavel ` ⚠ espaço | — |
| 184 | 157 | 248 | three_phase_sensor | Bomba 02 | 3 | — | 123 `Bombas Agua Potavel ` ⚠ espaço | — |
| 185 | 156 | 249 | outlet | MQTT Sync. - 186bbdcb-95bc-4290-bf33-1ce89e48ffb4 | 1 | — | 124 MQTT Sync - 186bbdcb-95bc-4290-bf33-1ce89e48ffb4 | 0 · plug · MQTT Sync - 186bbdcb-95bc-4290-bf33-1ce89e48ffb4 |
| 186 | 241 | 248 | three_phase_sensor | ` 3F SCMS203HIL2` ⚠ espaço | 3 | — | 125 203HI_L2 | — |
| 187 | 238 | 248 | three_phase_sensor | 3F SCMS106LL1 | 3 | — | 126 106L_L1 | 1 · flow_sensor · HIDR. SCMS106L1 |
| 188 | 196 | 248 | three_phase_sensor | 3F SCMS305BL1 X40 X40A | 3 | — | 114 305B | — |
| 189 | 167 | 249 | three_phase_sensor | 3F SCMS304BL1 | 3 | — | 115 304B | — |
| 190 | 185 | 248 | three_phase_sensor |  | 3 | — | ⚠ sem ambient | — |
| 191 | 142 | 249 | three_phase_sensor | 3F SCMSDEPOSITOCHIQUINHOSORVETEsL3 | 3 | — | 127 Depósito Chiqueiro Sorvetes | — |
| 192 | 164 | 249 | three_phase_sensor | 3F SCMSDEPOSITOKOPENHAGENG2 | 3 | — | 128 Depósito Kopenhagen | — |
| 193 | 213 | 249 | three_phase_sensor |  | 3 | — | ⚠ sem ambient | — |
| 194 | 244 | 249 | three_phase_sensor | 3F SCMS207HIL2_medidor1_direita | 3 | — | 129 207HI | — |
| 195 | 216 | 249 | three_phase_sensor | 3F SCMS207HIL1_MEDIDOR2_esquerda | 3 | — | 129 207HI | — |
| 196 | 19 | 249 | outlet | HIDR. SCMS207HIL2 | 2 | — | 129 207HI | 0 · presence_sensor · `Energia ` ⚠ espaço<br>0 · lamp · Teste<br>1 · presence_sensor · HIDR. SCMS207HI X10 |
| 197 | 233 | 249 | outlet | HIDR. SCMS106 | 2 | — | 126 106L_L1 | 0 · presence_sensor · `Energia ` ⚠ espaço<br>0 · lamp · Teste<br>1 · flow_sensor · HIDR. SCMS106l1 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | teste | 174 |
| 2 | 002 | 1 |
| 3 | 101A_L1 | 2, 3 |
| 4 | 101B_L1 | 4, 5 |
| 5 | 101C_L1 | 6, 7 |
| 6 | 102B_L1 | 8 |
| 7 | 102CDE_L1 | 9 |
| 8 | 103C_L1 | 10, 11 |
| 9 | 103D_L1 | 12, 13 |
| 10 | 103EF_L1 | 14, 15 |
| 11 | 103H_L1 | 16 |
| 12 | 103I_L1 | 17 |
| 13 | 103JKL_L1 | 18 |
| 14 | 103MNOP_L1 | 19 |
| 15 | 104CD_L1 | 20 |
| 16 | 105A_L1 | 21, 22 |
| 17 | 105BCDEFG_L1 | 23, 24 |
| 18 | 106AB_L1 | 25 |
| 19 | 106C_L1 | 26 |
| 20 | 106E_L1 | 27, 28 |
| 21 | 106F_L1 | 29, 30 |
| 22 | 106G_L1 | 31, 32 |
| 23 | 106HI_L1 | 33, 34 |
| 24 | 106J_L1 | 35, 36 |
| 25 | 106K_L1 | 37 |
| 26 | 106M_L1 | 38 |
| 27 | 106N_L1 | 39 |
| 28 | 106OP_L1 | 40 |
| 29 | 107A_L1 | 41, 42 |
| 30 | 107BCD_L1 | 43, 44 |
| 31 | 107E_L1 | 45 |
| 32 | 202A_L2 | 46, 47 |
| 33 | 203A_L2 | 48 |
| 34 | 203B_L2 | 49 |
| 35 | 203C_L2 | 50, 51 |
| 36 | 203D_L2 | 52 |
| 37 | 203E_L2 | 53, 54 |
| 38 | 203F_L2 | 55 |
| 39 | 203G_L2 | 56, 57 |
| 40 | 203J_L2 | 58, 59 |
| 41 | 204ABCDE_L2 | 60, 61 |
| 42 | 205AB_L2 | 62, 63 |
| 43 | 205C_L2 | 64 |
| 44 | 205D_L2 | 65, 66 |
| 45 | 205F_L2 | 67 |
| 46 | 206ABC_L2 | 68, 69 |
| 47 | 206DEFGHIJ_L2 | 70 |
| 48 | 207C_L2 | 71, 72 |
| 49 | 207E_L2 | 73 |
| 50 | 207FG_L2 | 74, 75 |
| 51 | 301C_L3 | 76, 77 |
| 52 | 301D_L3 | 78 |
| 53 | 301E_L3 | 79, 80 |
| 54 | 301F_L3 | 81, 82 |
| 55 | 301G_L3 | 83, 84 |
| 56 | 302AB_L3 | 85, 86 |
| 57 | 302D_L3 | 87, 88 |
| 58 | 303A_L3 | 89, 90 |
| 59 | 303B_L3 | 91, 92 |
| 60 | 303C_L3 | 93 |
| 61 | 304A_L3 | 94, 95 |
| 62 | 304C_L3 | 96, 97 |
| 63 | 304D_L3 | 98, 99 |
| 64 | 305A_L3 | 100, 101 |
| 65 | 305CD_L3 | 102, 103, 104 |
| 66 | D106D_L1 | 105 |
| 67 | Q103_L1 | 106 |
| 68 | Q105_L1 | 107 |
| 69 | Q106_L1 | 108, 109 |
| 70 | Q106C_L1 | 110 |
| 71 | Q107_L1 | 111, 112 |
| 72 | `Q108 depósito ` ⚠ espaço | 113, 116 |
| 73 | Q108_L1 | 114, 115 |
| 74 | Q109_L1 | 117 |
| 75 | Q111_L1 | 118 |
| 76 | Q119_L1 | 119 |
| 77 | Q208_L2 | 120 |
| 78 | Q218_L2 | 121 |
| 79 | Q301_L3 | 122, 123, 181 |
| 80 | Q302_L3 | 124, 125 |
| 81 | QG1_G1 | 126, 127 |
| 82 | AC-ER1_L1 | 128 |
| 83 | AC-ER2_L1 | 129 |
| 84 | AC-ER3_L2 | 130 |
| 85 | AC-ER4_L2 | 131 |
| 86 | AC-ES1_L3 | 132 |
| 87 | AC-ES2_L3 | 133 |
| 88 | AC-ED1_L3 | 134 |
| 89 | AC-ED2_L3 | 135 |
| 90 | AC-AR1_L1 | 136 |
| 91 | AC-AR2_L1 | 137 |
| 92 | AC-AR3_L1 | 138 |
| 93 | AC-AR4_L1 | 139 |
| 94 | AC-AR5_L2 | 140 |
| 95 | AC-AR6_L2 | 141 |
| 96 | AC-AR7_L2 | 142 |
| 97 | AC-AR8_L2 | 143 |
| 98 | TEMP_L1_FRENTE_106D | 144 |
| 99 | TEMP_L1_FRENTE_Q106L1 | 145 |
| 100 | TEMP_L2_FRENTE_205DL2 | 146 |
| 101 | TEMP_L2_FRENTE_203EL2 | 147 |
| 102 | TEMP_L3_FRENTE_304CL3 | 148 |
| 103 | TEMP_L3_FRENTE_301EL3 | 149 |
| 104 | BAN_MASC_L1 | 150 |
| 105 | BAN_FEM_L1 | 151 |
| 106 | BAN_MASC_L2 | 152 |
| 107 | BAN_FEM_L2 | 153 |
| 108 | BAN_MASC_L3 | 154 |
| 109 | BAN_FEM_L3 | 155 |
| 110 | AC _ L4 | ⚠ vazio |
| 111 | AC-L4 | 158, 159, 160, 161, 163, 164, 166, 167, 168 |
| 112 | SCMS-TRAFO | 169, 170, 171, 174, 182 |
| 113 | Reboot | 172 |
| 114 | 305B | 173, 188 |
| 115 | 304B | 177, 189 |
| 117 | SCMS301AB_L3 | 178 |
| 118 | 103g | 179 |
| 119 | `Bomba Incêndio ` ⚠ espaço | 175, 176 |
| 120 | 207D | 180 |
| 121 | Geral | 182 |
| 122 | Roof Top TODOs | 136, 137, 138, 139, 140, 141, 142, 143, 158, 159, 161, 166 |
| 123 | `Bombas Agua Potavel ` ⚠ espaço | 183, 184 |
| 124 | MQTT Sync - 186bbdcb-95bc-4290-bf33-1ce89e48ffb4 | 185 |
| 125 | 203HI_L2 | 186 |
| 126 | 106L_L1 | 187, 197 |
| 127 | Depósito Chiqueiro Sorvetes | 191 |
| 128 | Depósito Kopenhagen | 192 |
| 129 | 207HI | 194, 195, 196 |
| 130 | 106l | ⚠ vazio |
