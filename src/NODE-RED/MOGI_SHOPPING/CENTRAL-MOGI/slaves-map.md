# Slaves Map — Central Mogi Shopping - 2026-11-22 (Mogi Shopping)

> Central: **Central Mogi Shopping - 2026-11-22 (Mogi Shopping)** · Gateway `da4f38b5-06e6-4f86-8705-c1e23f2639f9` · Central ID `141.5.106.155` · Frequência `99`
> IPv6: `201:92b:2197:6dcc:9167:4be7:b2aa:896f`
> Total slaves: **170** · channels: **5** · ambients: **151** · `ambients_rfir_slaves_rel`: **170** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-11-30 20:53 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 167 · `outlet` 3

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ✅ `da4f38b5-06e6-4f86-8705-c1e23f2639f9` |
| `CENTRAL_ID` | ✅ `[141,5,106,155]` |
| `FREQUENCY` | ✅ `99` |
| `CENTRAL_API_KEY` | ✅ preenchida |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 1 | 200 | 249 | outlet | MQTT Sync - da4f38b5-06e6-4f86-8705-c1e23f2639f9 | 1 | — | 1 MQTT Sync - da4f38b5-06e6-4f86-8705-c1e23f2639f9 | 0 · plug · MQTT Sync - da4f38b5-06e6-4f86-8705-c1e23f2639f9 |
| 3 | 1 | 248 | three_phase_sensor | 3F MOTR. HBSMGAC03_AR_03 | 0 | — | 2 ASSET_HBSMG_AR_CONDICIONADO | — |
| 4 | 2 | 248 | three_phase_sensor | 3F MOTR. HBSMGBINC_BOMBAS_INCENDIO | 0 | — | 3 ASSET_HBSMG_BOMBA | — |
| 5 | 3 | 248 | three_phase_sensor | 3F HBSMG_SEM_LUC_CROCS_BOX_8 | 0 | — | 145 SEM_LUC_CROCS_BOX_8 | — |
| 6 | 4 | 248 | three_phase_sensor | 3F HBSMGIL05_ILUMINACAO_05 | 0 | — | 8 ASSET_HBSMG_ILUMINACAO | — |
| 7 | 5 | 248 | three_phase_sensor | 3F TRAFO HBSMGTRAC_TRAFOS_AC | 0 | — | 9 ASSET_HBSMG_TRANSFORMADOR | — |
| 8 | 6 | 248 | three_phase_sensor | 3F HBSMG_SEM_LUC_STUDIO_SOBRANCELHAS | 0 | — | 148 SEM_LUC_STUDIO_SOBRANCELHAS | — |
| 9 | 7 | 248 | three_phase_sensor | 3F ENTRADA HBSMGENT02_ENTRADA_MEGALOJAS | 0 | — | 5 ASSET_HBSMG_ENTRADA_ENERGIA | — |
| 10 | 8 | 248 | three_phase_sensor | 3F HBSMGIL04_ILUMINACAO_04 | 0 | — | 8 ASSET_HBSMG_ILUMINACAO | — |
| 11 | 9 | 248 | three_phase_sensor | 3F MOTR. HBSMGAC01_AR_01 | 0 | — | 2 ASSET_HBSMG_AR_CONDICIONADO | — |
| 12 | 10 | 248 | three_phase_sensor | 3F HBSMG_SEM_LUC_NATHALIA_MELLO | 0 | — | 147 SEM_LUC_NATHALIA_MELLO | — |
| 13 | 11 | 248 | three_phase_sensor | 3F MOTR. HBSMGCMLG_CASA_MAQUINA_LAGO | 0 | — | 3 ASSET_HBSMG_BOMBA | — |
| 14 | 12 | 248 | three_phase_sensor | 3F MOTR. HBSMGG01_GERADOR_01 | 0 | — | 7 ASSET_HBSMG_GERADOR | — |
| 15 | 13 | 248 | three_phase_sensor | 3F MOTR. HBSMGBHID_BOMBAS_HIDRAULICAS | 0 | — | 3 ASSET_HBSMG_BOMBA | — |
| 16 | 14 | 248 | three_phase_sensor | 3F MOTR. HBSMGAC04_AR_04 | 0 | — | 2 ASSET_HBSMG_AR_CONDICIONADO | — |
| 17 | 15 | 248 | three_phase_sensor | 3F MOTR. HBSMGAC05_AR_05 | 0 | — | 2 ASSET_HBSMG_AR_CONDICIONADO | — |
| 18 | 16 | 248 | three_phase_sensor | 3F MOTR. HBSMGAC06_AR_06 | 0 | — | 2 ASSET_HBSMG_AR_CONDICIONADO | — |
| 19 | 17 | 248 | three_phase_sensor | 3F ESRL. HBSMGESR01_ESCADAS_ROLANTES | 0 | — | 6 ASSET_HBSMG_ESCADA_ROLANTE | — |
| 20 | 18 | 248 | three_phase_sensor | 3F HBSMGIL01_ILUMINACAO_01 | 0 | — | 8 ASSET_HBSMG_ILUMINACAO | — |
| 21 | 19 | 248 | three_phase_sensor | 3F MOTR. HBSMGCMAC_CASAS_MAQUINA_AC | 0 | — | 2 ASSET_HBSMG_AR_CONDICIONADO | — |
| 22 | 20 | 248 | three_phase_sensor | 3F HBSMGIL02_ILUMINACAO_02 | 0 | — | 8 ASSET_HBSMG_ILUMINACAO | — |
| 23 | 21 | 248 | three_phase_sensor | 3F ELEV. HBSMGELE01_ELEVADOR_01 | 0 | — | 4 ASSET_HBSMG_ELEVADOR | — |
| 24 | 22 | 248 | three_phase_sensor | 3F HBSMG_SEM_LUC_MR_JONES | 0 | — | 146 SEM_LUC_MR_JONES | — |
| 25 | 23 | 248 | three_phase_sensor | 3F ENTRADA HBSMGENT01_ENTRADA_SHOPPING | 0 | — | 5 ASSET_HBSMG_ENTRADA_ENERGIA | — |
| 26 | 24 | 248 | three_phase_sensor | 3F HBSMGIL03_ILUMINACAO_03 | 0 | — | 8 ASSET_HBSMG_ILUMINACAO | — |
| 27 | 25 | 248 | three_phase_sensor | 3F MOTR. HBSMGAC02_AR_02 | 0 | — | 2 ASSET_HBSMG_AR_CONDICIONADO | — |
| 28 | 26 | 248 | three_phase_sensor | 3F HBSMG_0003 | 0 | — | 10 0003 | — |
| 29 | 27 | 248 | three_phase_sensor | 3F HBSMG_006A | 0 | — | 11 006A | — |
| 30 | 28 | 248 | three_phase_sensor | 3F HBSMG_006B | 0 | — | 12 006B | — |
| 31 | 29 | 248 | three_phase_sensor | 3F HBSMG_008A | 0 | — | 13 008A | — |
| 32 | 30 | 248 | three_phase_sensor | 3F HBSMG_008D | 0 | — | 14 008D | — |
| 33 | 31 | 248 | three_phase_sensor | 3F HBSMG_008E | 0 | — | 15 008E | — |
| 34 | 32 | 248 | three_phase_sensor | 3F HBSMG_008F | 0 | — | 16 008F | — |
| 35 | 33 | 248 | three_phase_sensor | 3F HBSMG_008G | 0 | — | 17 008G | — |
| 36 | 34 | 248 | three_phase_sensor | 3F HBSMG_008H | 0 | — | 18 008H | — |
| 37 | 35 | 248 | three_phase_sensor | 3F HBSMG_26-A | 0 | — | 24 26-A | — |
| 38 | 36 | 248 | three_phase_sensor | 3F HBSMG_29AB | 0 | — | 25 29AB | — |
| 39 | 37 | 248 | three_phase_sensor | 3F HBSMG_126A | 0 | — | 19 126A | — |
| 40 | 38 | 248 | three_phase_sensor | 3F HBSMG_145A | 0 | — | 20 145A | — |
| 41 | 39 | 248 | three_phase_sensor | 3F HBSMG_160A | 0 | — | 21 160A | — |
| 42 | 40 | 248 | three_phase_sensor | 3F HBSMG_195A | 0 | — | 22 195A | — |
| 43 | 41 | 248 | three_phase_sensor | 3F HBSMG_195B | 0 | — | 23 195B | — |
| 44 | 42 | 248 | three_phase_sensor | 3F HBSMG_BOUT | 0 | — | 26 BOUT | — |
| 45 | 43 | 248 | three_phase_sensor | 3F HBSMG_L004 | 0 | — | 27 L004 | — |
| 46 | 44 | 248 | three_phase_sensor | 3F HBSMG_L007 | 0 | — | 28 L007 | — |
| 47 | 45 | 248 | three_phase_sensor | 3F HBSMG_L8/9 | 0 | — | 88 L8/9 | — |
| 48 | 46 | 248 | three_phase_sensor | 3F HBSMG_L8/9_2 | 0 | — | 88 L8/9 | — |
| 49 | 47 | 248 | three_phase_sensor | 3F HBSMG_L012 | 0 | — | 29 L012 | — |
| 50 | 48 | 248 | three_phase_sensor | 3F HBSMG_L113 | 0 | — | 30 L113 | — |
| 51 | 49 | 248 | three_phase_sensor | 3F HBSMG_L115 | 0 | — | 31 L115 | — |
| 52 | 50 | 248 | three_phase_sensor | 3F HBSMG_L116 | 0 | — | 32 L116 | — |
| 53 | 51 | 248 | three_phase_sensor | 3F HBSMG_L117 | 0 | — | 33 L117 | — |
| 54 | 52 | 248 | three_phase_sensor | 3F HBSMG_L119 | 0 | — | 34 L119 | — |
| 55 | 53 | 248 | three_phase_sensor | 3F HBSMG_L120 | 0 | — | 35 L120 | — |
| 56 | 54 | 248 | three_phase_sensor | 3F HBSMG_L121 | 0 | — | 36 L121 | — |
| 57 | 55 | 248 | three_phase_sensor | 3F HBSMG_L122 | 0 | — | 37 L122 | — |
| 58 | 56 | 248 | three_phase_sensor | 3F HBSMG_L123 | 0 | — | 38 L123 | — |
| 59 | 57 | 248 | three_phase_sensor | 3F HBSMG_L124 | 0 | — | 39 L124 | — |
| 60 | 58 | 248 | three_phase_sensor | 3F HBSMG_L125 | 0 | — | 40 L125 | — |
| 61 | 59 | 248 | three_phase_sensor | 3F HBSMG_L126 | 0 | — | 41 L126 | — |
| 62 | 60 | 248 | three_phase_sensor | 3F HBSMG_L127 | 0 | — | 42 L127 | — |
| 63 | 61 | 248 | three_phase_sensor | 3F HBSMG_L128 | 0 | — | 43 L128 | — |
| 64 | 62 | 248 | three_phase_sensor | 3F HBSMG_L130 | 0 | — | 44 L130 | — |
| 65 | 63 | 248 | three_phase_sensor | 3F HBSMG_L131 | 0 | — | 45 L131 | — |
| 66 | 64 | 248 | three_phase_sensor | 3F HBSMG_L132 | 0 | — | 46 L132 | — |
| 67 | 65 | 248 | three_phase_sensor | 3F HBSMG_L133 | 0 | — | 47 L133 | — |
| 68 | 66 | 248 | three_phase_sensor | 3F HBSMG_L134 | 0 | — | 48 L134 | — |
| 69 | 67 | 248 | three_phase_sensor | 3F HBSMG_L135 | 0 | — | 49 L135 | — |
| 70 | 68 | 248 | three_phase_sensor | 3F HBSMG_L136 | 0 | — | 50 L136 | — |
| 71 | 69 | 248 | three_phase_sensor | 3F HBSMG_L137 | 0 | — | 51 L137 | — |
| 72 | 70 | 248 | three_phase_sensor | 3F HBSMG_L138 | 0 | — | 52 L138 | — |
| 73 | 71 | 248 | three_phase_sensor | 3F HBSMG_L140 | 0 | — | 53 L140 | — |
| 74 | 72 | 248 | three_phase_sensor | 3F HBSMG_L143 | 0 | — | 54 L143 | — |
| 75 | 73 | 248 | three_phase_sensor | 3F HBSMG_L146 | 0 | — | 55 L146 | — |
| 76 | 74 | 248 | three_phase_sensor | 3F HBSMG_L147 | 0 | — | 56 L147 | — |
| 77 | 75 | 248 | three_phase_sensor | 3F HBSMG_L148 | 0 | — | 57 L148 | — |
| 78 | 76 | 248 | three_phase_sensor | 3F HBSMG_L149 | 0 | — | 58 L149 | — |
| 79 | 77 | 248 | three_phase_sensor | 3F HBSMG_L151 | 0 | — | 59 L151 | — |
| 80 | 78 | 248 | three_phase_sensor | 3F HBSMG_L152 | 0 | — | 60 L152 | — |
| 81 | 79 | 248 | three_phase_sensor | 3F HBSMG_L153 | 0 | — | 61 L153 | — |
| 82 | 80 | 248 | three_phase_sensor | 3F HBSMG_L154 | 0 | — | 62 L154 | — |
| 83 | 81 | 248 | three_phase_sensor | 3F HBSMG_L159 | 0 | — | 63 L159 | — |
| 84 | 82 | 248 | three_phase_sensor | 3F HBSMG_L161 | 0 | — | 64 L161 | — |
| 85 | 83 | 248 | three_phase_sensor | 3F HBSMG_L162 | 0 | — | 65 L162 | — |
| 86 | 84 | 248 | three_phase_sensor | 3F HBSMG_L163 | 0 | — | 66 L163 | — |
| 87 | 85 | 248 | three_phase_sensor | 3F HBSMG_L168 | 0 | — | 67 L168 | — |
| 88 | 86 | 248 | three_phase_sensor | 3F HBSMG_L169 | 0 | — | 68 L169 | — |
| 89 | 87 | 248 | three_phase_sensor | 3F HBSMG_L171 | 0 | — | 69 L171 | — |
| 90 | 88 | 248 | three_phase_sensor | 3F HBSMG_L172 | 0 | — | 70 L172 | — |
| 91 | 89 | 248 | three_phase_sensor | 3F HBSMG_L175 | 0 | — | 71 L175 | — |
| 92 | 90 | 248 | three_phase_sensor | 3F HBSMG_L176 | 0 | — | 72 L176 | — |
| 93 | 91 | 248 | three_phase_sensor | 3F HBSMG_L177 | 0 | — | 73 L177 | — |
| 94 | 92 | 248 | three_phase_sensor | 3F HBSMG_L178 | 0 | — | 74 L178 | — |
| 95 | 93 | 248 | three_phase_sensor | 3F HBSMG_L179 | 0 | — | 75 L179 | — |
| 96 | 94 | 248 | three_phase_sensor | 3F HBSMG_L180 | 0 | — | 76 L180 | — |
| 97 | 95 | 248 | three_phase_sensor | 3F HBSMG_L181 | 0 | — | 77 L181 | — |
| 98 | 96 | 248 | three_phase_sensor | 3F HBSMG_L185 | 0 | — | 78 L185 | — |
| 99 | 97 | 248 | three_phase_sensor | 3F HBSMG_L186 | 0 | — | 79 L186 | — |
| 100 | 98 | 248 | three_phase_sensor | 3F HBSMG_L188 | 0 | — | 80 L188 | — |
| 101 | 99 | 248 | three_phase_sensor | 3F HBSMG_L190 | 0 | — | 81 L190 | — |
| 102 | 100 | 248 | three_phase_sensor | 3F HBSMG_L191 | 0 | — | 82 L191 | — |
| 103 | 101 | 248 | three_phase_sensor | 3F HBSMG_L192 | 0 | — | 83 L192 | — |
| 104 | 102 | 248 | three_phase_sensor | 3F HBSMG_L193 | 0 | — | 84 L193 | — |
| 105 | 103 | 248 | three_phase_sensor | 3F HBSMG_L194 | 0 | — | 85 L194 | — |
| 106 | 104 | 248 | three_phase_sensor | 3F HBSMG_L202 | 0 | — | 86 L202 | — |
| 107 | 105 | 248 | three_phase_sensor | 3F HBSMG_L203 | 0 | — | 87 L203 | — |
| 108 | 106 | 248 | three_phase_sensor | 3F HBSMG_LA22 | 0 | — | 89 LA22 | — |
| 109 | 107 | 248 | three_phase_sensor | 3F HBSMG_LA24 | 0 | — | 90 LA24 | — |
| 110 | 108 | 248 | three_phase_sensor | 3F HBSMG_M001 | 0 | — | 91 M001 | — |
| 111 | 109 | 248 | three_phase_sensor | 3F HBSMG_M002 | 0 | — | 92 M002 | — |
| 112 | 110 | 248 | three_phase_sensor | 3F HBSMG_M003 | 0 | — | 93 M003 | — |
| 113 | 111 | 248 | three_phase_sensor | 3F HBSMG_M004 | 0 | — | 94 M004 | — |
| 114 | 112 | 248 | three_phase_sensor | 3F HBSMG_M005 | 0 | — | 95 M005 | — |
| 115 | 113 | 248 | three_phase_sensor | 3F HBSMG_M007 | 0 | — | 96 M007 | — |
| 116 | 114 | 248 | three_phase_sensor | 3F HBSMG_M009 | 0 | — | 97 M009 | — |
| 117 | 115 | 248 | three_phase_sensor | 3F HBSMG_SEM_LUC_CF_MOTO | 0 | — | 144 SEM_LUC_CF_MOTO | — |
| 118 | 116 | 248 | three_phase_sensor | 3F HBSMG_Q001 | 0 | — | 98 Q001 | — |
| 119 | 117 | 248 | three_phase_sensor | 3F HBSMG_Q002 | 0 | — | 99 Q002 | — |
| 120 | 118 | 248 | three_phase_sensor | 3F HBSMG_Q008 | 0 | — | 100 Q008 | — |
| 121 | 119 | 248 | three_phase_sensor | 3F HBSMG_Q101 | 0 | — | 101 Q101 | — |
| 122 | 120 | 248 | three_phase_sensor | 3F HBSMG_Q103 | 0 | — | 102 Q103 | — |
| 123 | 121 | 248 | three_phase_sensor | 3F HBSMG_Q104 | 0 | — | 103 Q104 | — |
| 124 | 122 | 248 | three_phase_sensor | 3F HBSMG_Q105 | 0 | — | 104 Q105 | — |
| 125 | 123 | 248 | three_phase_sensor | 3F HBSMG_Q106 | 0 | — | 105 Q106 | — |
| 126 | 124 | 248 | three_phase_sensor | 3F HBSMG_Q106_2 | 0 | — | 105 Q106 | — |
| 127 | 125 | 248 | three_phase_sensor | 3F HBSMG_Q108 | 0 | — | 106 Q108 | — |
| 128 | 126 | 248 | three_phase_sensor | 3F HBSMG_Q110 | 0 | — | 107 Q110 | — |
| 129 | 127 | 248 | three_phase_sensor | 3F HBSMG_Q113 | 0 | — | 108 Q113 | — |
| 130 | 128 | 248 | three_phase_sensor | 3F HBSMG_Q114 | 0 | — | 109 Q114 | — |
| 131 | 129 | 248 | three_phase_sensor | 3F HBSMG_Q115 | 0 | — | 110 Q115 | — |
| 132 | 130 | 248 | three_phase_sensor | 3F HBSMG_Q116 | 0 | — | 111 Q116 | — |
| 133 | 131 | 248 | three_phase_sensor | 3F HBSMG_Q117 | 0 | — | 112 Q117 | — |
| 134 | 132 | 248 | three_phase_sensor | 3F HBSMG_Q118 | 0 | — | 113 Q118 | — |
| 135 | 133 | 248 | three_phase_sensor | 3F HBSMG_Q119 | 0 | — | 114 Q119 | — |
| 136 | 134 | 248 | three_phase_sensor | 3F HBSMG_Q119_2 | 0 | — | 114 Q119 | — |
| 137 | 135 | 248 | three_phase_sensor | 3F HBSMG_Q120 | 0 | — | 115 Q120 | — |
| 138 | 136 | 248 | three_phase_sensor | 3F HBSMG_Q123 | 0 | — | 116 Q123 | — |
| 139 | 137 | 248 | three_phase_sensor | 3F HBSMG_Q124 | 0 | — | 117 Q124 | — |
| 140 | 138 | 248 | three_phase_sensor | 3F HBSMG_Q125 | 0 | — | 118 Q125 | — |
| 141 | 139 | 248 | three_phase_sensor | 3F HBSMG_Q126 | 0 | — | 119 Q126 | — |
| 142 | 140 | 248 | three_phase_sensor | 3F HBSMG_Q127 | 0 | — | 120 Q127 | — |
| 143 | 141 | 248 | three_phase_sensor | 3F HBSMG_Q129 | 0 | — | 121 Q129 | — |
| 144 | 142 | 248 | three_phase_sensor | 3F HBSMG_Q130 | 0 | — | 122 Q130 | — |
| 145 | 143 | 248 | three_phase_sensor | 3F HBSMG_Q131 | 0 | — | 123 Q131 | — |
| 146 | 144 | 248 | three_phase_sensor | 3F HBSMG_Q132 | 0 | — | 124 Q132 | — |
| 147 | 145 | 248 | three_phase_sensor | 3F HBSMG_Q134 | 0 | — | 125 Q134 | — |
| 148 | 146 | 248 | three_phase_sensor | 3F HBSMG_Q135 | 0 | — | 126 Q135 | — |
| 149 | 147 | 248 | three_phase_sensor | 3F HBSMG_Q162 | 0 | — | 127 Q162 | — |
| 150 | 148 | 248 | three_phase_sensor | 3F HBSMG_R001 | 0 | — | 128 R001 | — |
| 151 | 149 | 248 | three_phase_sensor | 3F HBSMG_R002 | 0 | — | 129 R002 | — |
| 152 | 150 | 248 | three_phase_sensor | 3F HBSMG_R003 | 0 | — | 130 R003 | — |
| 153 | 151 | 248 | three_phase_sensor | 3F HBSMG_R005 | 0 | — | 131 R005 | — |
| 154 | 152 | 248 | three_phase_sensor | 3F HBSMG_R006 | 0 | — | 132 R006 | — |
| 155 | 153 | 248 | three_phase_sensor | 3F HBSMG_R007 | 0 | — | 133 R007 | — |
| 156 | 154 | 248 | three_phase_sensor | 3F HBSMG_R009 | 0 | — | 134 R009 | — |
| 157 | 155 | 248 | three_phase_sensor | 3F HBSMG_S001 | 0 | — | 135 S001 | — |
| 158 | 156 | 248 | three_phase_sensor | 3F HBSMG_S002 | 0 | — | 136 S002 | — |
| 159 | 157 | 248 | three_phase_sensor | 3F HBSMG_S003 | 0 | — | 137 S003 | — |
| 160 | 158 | 248 | three_phase_sensor | 3F HBSMG_S004 | 0 | — | 138 S004 | — |
| 161 | 159 | 248 | three_phase_sensor | 3F HBSMG_S005 | 0 | — | 139 S005 | — |
| 162 | 160 | 248 | three_phase_sensor | 3F HBSMG_S006 | 0 | — | 140 S006 | — |
| 163 | 161 | 248 | three_phase_sensor | 3F HBSMG_S007 | 0 | — | 141 S007 | — |
| 164 | 162 | 248 | three_phase_sensor | 3F HBSMG_S008 | 0 | — | 142 S008 | — |
| 165 | 163 | 248 | three_phase_sensor | 3F HBSMG_S010 | 0 | — | 143 S010 | — |
| 174 | 174 | 248 | three_phase_sensor | 3F GSC_ENTRADA_GERAL | 0 | — | 149 GSC_ENTRADA_GERAL | — |
| 175 | 175 | 248 | three_phase_sensor | 3F GSC_CAG_ENTRADA | 0 | — | 150 GSC_CAG_ENTRADA | — |
| 176 | 176 | 248 | three_phase_sensor | 3F HBSMG_REPETIDOR_01 | 0 | — | 151 REPETIDORES | — |
| 177 | 177 | 248 | three_phase_sensor | 3F HBSMG_REPETIDOR_02 | 0 | — | 151 REPETIDORES | — |
| 178 | 178 | 248 | outlet | SW HBSMG_REPETIDOR_03 | 2 | — | 151 REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW HBSMG_REPETIDOR_03 |
| 179 | 179 | 248 | outlet | SW HBSMG_REPETIDOR_04 | 2 | — | 151 REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW HBSMG_REPETIDOR_04 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | MQTT Sync - da4f38b5-06e6-4f86-8705-c1e23f2639f9 | 1 |
| 2 | ASSET_HBSMG_AR_CONDICIONADO | 3, 11, 16, 17, 18, 21, 27 |
| 3 | ASSET_HBSMG_BOMBA | 4, 13, 15 |
| 4 | ASSET_HBSMG_ELEVADOR | 23 |
| 5 | ASSET_HBSMG_ENTRADA_ENERGIA | 9, 25 |
| 6 | ASSET_HBSMG_ESCADA_ROLANTE | 19 |
| 7 | ASSET_HBSMG_GERADOR | 14 |
| 8 | ASSET_HBSMG_ILUMINACAO | 6, 10, 20, 22, 26 |
| 9 | ASSET_HBSMG_TRANSFORMADOR | 7 |
| 10 | 0003 | 28 |
| 11 | 006A | 29 |
| 12 | 006B | 30 |
| 13 | 008A | 31 |
| 14 | 008D | 32 |
| 15 | 008E | 33 |
| 16 | 008F | 34 |
| 17 | 008G | 35 |
| 18 | 008H | 36 |
| 19 | 126A | 39 |
| 20 | 145A | 40 |
| 21 | 160A | 41 |
| 22 | 195A | 42 |
| 23 | 195B | 43 |
| 24 | 26-A | 37 |
| 25 | 29AB | 38 |
| 26 | BOUT | 44 |
| 27 | L004 | 45 |
| 28 | L007 | 46 |
| 29 | L012 | 49 |
| 30 | L113 | 50 |
| 31 | L115 | 51 |
| 32 | L116 | 52 |
| 33 | L117 | 53 |
| 34 | L119 | 54 |
| 35 | L120 | 55 |
| 36 | L121 | 56 |
| 37 | L122 | 57 |
| 38 | L123 | 58 |
| 39 | L124 | 59 |
| 40 | L125 | 60 |
| 41 | L126 | 61 |
| 42 | L127 | 62 |
| 43 | L128 | 63 |
| 44 | L130 | 64 |
| 45 | L131 | 65 |
| 46 | L132 | 66 |
| 47 | L133 | 67 |
| 48 | L134 | 68 |
| 49 | L135 | 69 |
| 50 | L136 | 70 |
| 51 | L137 | 71 |
| 52 | L138 | 72 |
| 53 | L140 | 73 |
| 54 | L143 | 74 |
| 55 | L146 | 75 |
| 56 | L147 | 76 |
| 57 | L148 | 77 |
| 58 | L149 | 78 |
| 59 | L151 | 79 |
| 60 | L152 | 80 |
| 61 | L153 | 81 |
| 62 | L154 | 82 |
| 63 | L159 | 83 |
| 64 | L161 | 84 |
| 65 | L162 | 85 |
| 66 | L163 | 86 |
| 67 | L168 | 87 |
| 68 | L169 | 88 |
| 69 | L171 | 89 |
| 70 | L172 | 90 |
| 71 | L175 | 91 |
| 72 | L176 | 92 |
| 73 | L177 | 93 |
| 74 | L178 | 94 |
| 75 | L179 | 95 |
| 76 | L180 | 96 |
| 77 | L181 | 97 |
| 78 | L185 | 98 |
| 79 | L186 | 99 |
| 80 | L188 | 100 |
| 81 | L190 | 101 |
| 82 | L191 | 102 |
| 83 | L192 | 103 |
| 84 | L193 | 104 |
| 85 | L194 | 105 |
| 86 | L202 | 106 |
| 87 | L203 | 107 |
| 88 | L8/9 | 47, 48 |
| 89 | LA22 | 108 |
| 90 | LA24 | 109 |
| 91 | M001 | 110 |
| 92 | M002 | 111 |
| 93 | M003 | 112 |
| 94 | M004 | 113 |
| 95 | M005 | 114 |
| 96 | M007 | 115 |
| 97 | M009 | 116 |
| 98 | Q001 | 118 |
| 99 | Q002 | 119 |
| 100 | Q008 | 120 |
| 101 | Q101 | 121 |
| 102 | Q103 | 122 |
| 103 | Q104 | 123 |
| 104 | Q105 | 124 |
| 105 | Q106 | 125, 126 |
| 106 | Q108 | 127 |
| 107 | Q110 | 128 |
| 108 | Q113 | 129 |
| 109 | Q114 | 130 |
| 110 | Q115 | 131 |
| 111 | Q116 | 132 |
| 112 | Q117 | 133 |
| 113 | Q118 | 134 |
| 114 | Q119 | 135, 136 |
| 115 | Q120 | 137 |
| 116 | Q123 | 138 |
| 117 | Q124 | 139 |
| 118 | Q125 | 140 |
| 119 | Q126 | 141 |
| 120 | Q127 | 142 |
| 121 | Q129 | 143 |
| 122 | Q130 | 144 |
| 123 | Q131 | 145 |
| 124 | Q132 | 146 |
| 125 | Q134 | 147 |
| 126 | Q135 | 148 |
| 127 | Q162 | 149 |
| 128 | R001 | 150 |
| 129 | R002 | 151 |
| 130 | R003 | 152 |
| 131 | R005 | 153 |
| 132 | R006 | 154 |
| 133 | R007 | 155 |
| 134 | R009 | 156 |
| 135 | S001 | 157 |
| 136 | S002 | 158 |
| 137 | S003 | 159 |
| 138 | S004 | 160 |
| 139 | S005 | 161 |
| 140 | S006 | 162 |
| 141 | S007 | 163 |
| 142 | S008 | 164 |
| 143 | S010 | 165 |
| 144 | SEM_LUC_CF_MOTO | 117 |
| 145 | SEM_LUC_CROCS_BOX_8 | 5 |
| 146 | SEM_LUC_MR_JONES | 24 |
| 147 | SEM_LUC_NATHALIA_MELLO | 12 |
| 148 | SEM_LUC_STUDIO_SOBRANCELHAS | 8 |
| 149 | GSC_ENTRADA_GERAL | 174 |
| 150 | GSC_CAG_ENTRADA | 175 |
| 151 | REPETIDORES | 176, 177, 178, 179 |
