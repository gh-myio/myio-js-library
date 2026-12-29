# Slaves Map — Central Shopping Taboão - 2026-10-19 (Shopping Taboão)

> Central: **Central Shopping Taboão - 2026-10-19 (Shopping Taboão)** · Gateway `8324c829-1bc9-4ab8-9bcb-2793ee0f436a` · Central ID `207.160.244.105` · Frequência `102`
> IPv6: `200:223e:1e9f:71b9:f655:ed55:a5e8:295c`
> Total slaves: **386** · channels: **221** · ambients: **216** · `ambients_rfir_slaves_rel`: **388** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **15** · `rfir_remotes`: **15** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-12-28 21:17 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 259 · `outlet` 102 · `infrared` 25

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ✅ `8324c829-1bc9-4ab8-9bcb-2793ee0f436a` |
| `CENTRAL_ID` | ✅ `[207,160,244,105]` |
| `FREQUENCY` | ✅ `102` |
| `CENTRAL_API_KEY` | ✅ preenchida |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 2 | 122 | 249 | outlet | MQTT Sync - 8324c829-1bc9-4ab8-9bcb-2793ee0f436a | 1 | — | 1 MQTT Sync - 8324c829-1bc9-4ab8-9bcb-2793ee0f436a | 0 · plug · MQTT Sync - 8324c829-1bc9-4ab8-9bcb-2793ee0f436a |
| 3 | 3 | 248 | three_phase_sensor | 3F QI 40 | 0 | — | 2 QI 40 | — |
| 4 | 4 | 248 | three_phase_sensor | 3F QIE-20 | 0 | — | 3 QIE-20 | — |
| 5 | 5 | 248 | three_phase_sensor | 3F STB01001 | 0 | 2 | 4 STB01001 | — |
| 6 | 6 | 248 | outlet | HIDR. STB01001 | 2 | — | 4 STB01001 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 7 | 7 | 248 | three_phase_sensor | 3F STB01010 x50 x50A | 0 | — | 5 STB01010 | — |
| 8 | 8 | 248 | outlet | HIDR. STB01010 | 2 | — | 5 STB01010 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 9 | 9 | 248 | three_phase_sensor | 3F STB01012 | 0 | — | 6 STB01012 | — |
| 10 | 10 | 248 | three_phase_sensor | 3F STB01013 | 0 | — | 7 STB01013 | — |
| 11 | 11 | 248 | three_phase_sensor | 3F STB01015 | 0 | — | 8 STB01015 | — |
| 12 | 12 | 248 | three_phase_sensor | 3F STB01016 | 0 | — | 9 STB01016 | — |
| 13 | 13 | 248 | outlet | HIDR. STB01016 | 2 | — | 9 STB01016 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 14 | 14 | 248 | three_phase_sensor | 3F STB01018 | 0 | — | 10 STB01018 | — |
| 15 | 15 | 248 | three_phase_sensor | 3F STB01019 | 0 | — | 11 STB01019 | — |
| 16 | 16 | 248 | three_phase_sensor | 3F STB01020 | 0 | — | 12 STB01020 | — |
| 17 | 17 | 248 | outlet | HIDR. STB01020 | 2 | — | 12 STB01020 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 18 | 18 | 248 | three_phase_sensor | 3F STB01021 | 0 | — | 13 STB01021 | — |
| 19 | 19 | 248 | three_phase_sensor | 3F STB01022 | 0 | — | 14 STB01022 | — |
| 20 | 20 | 248 | three_phase_sensor | 3F STB01024 | 0 | — | 15 STB01024 | — |
| 21 | 21 | 248 | three_phase_sensor | 3F STB01025 | 0 | — | 16 STB01025 | — |
| 22 | 22 | 248 | three_phase_sensor | 3F STB01026 | 0 | — | 17 STB01026 | — |
| 23 | 23 | 248 | three_phase_sensor | 3F STB01027 | 0 | — | 18 STB01027 | — |
| 24 | 24 | 248 | three_phase_sensor | 3F STB01028 | 0 | — | 19 STB01028 | — |
| 25 | 25 | 248 | three_phase_sensor | 3F STB01029 x120 x120A | 0 | — | 20 STB01029 | — |
| 26 | 26 | 248 | three_phase_sensor | 3F STB01031 | 0 | — | 21 STB01031 | — |
| 27 | 27 | 248 | three_phase_sensor | 3F STB01032 x60 x60A | 0 | — | 22 STB01032 | — |
| 28 | 28 | 248 | three_phase_sensor | 3F STB01038 | 0 | — | 23 STB01038 | — |
| 29 | 29 | 248 | three_phase_sensor | 3F STB01040 | 0 | — | 24 STB01040 | — |
| 30 | 30 | 248 | three_phase_sensor | 3F STB01041 | 0 | 1 | 25 STB01041 | — |
| 31 | 31 | 248 | three_phase_sensor | 3F STB01043 x627.2 x10A x62.72V | 0 | — | 26 STB01043 | — |
| 32 | 32 | 248 | outlet | HIDR. STB01043 | 2 | — | 26 STB01043 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 33 | 33 | 248 | three_phase_sensor | 3F STB01047 | 0 | — | 27 STB01047 | — |
| 34 | 34 | 248 | three_phase_sensor | 3F STB01048 | 0 | — | 28 STB01048 | — |
| 35 | 35 | 248 | three_phase_sensor | 3F STB01049 | 0 | — | 29 STB01049 | — |
| 36 | 36 | 248 | three_phase_sensor | 3F STB01050 x60 x60A | 0 | — | 30 STB01050 | — |
| 37 | 37 | 248 | outlet | HIDR. STB01050 | 2 | — | 30 STB01050 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 38 | 38 | 248 | three_phase_sensor | 3F STB01051 | 0 | — | 31 STB01051 | — |
| 39 | 39 | 248 | three_phase_sensor | 3F STB01053 | 0 | 1 | 32 STB01053 | — |
| 40 | 40 | 248 | three_phase_sensor | 3F STB01054 | 0 | — | 33 STB01054 | — |
| 41 | 41 | 248 | three_phase_sensor | 3F STB01055 | 0 | 1 | 34 STB01055 | — |
| 42 | 42 | 248 | outlet | HIDR. STB01055 | 2 | — | 34 STB01055 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 43 | 43 | 248 | three_phase_sensor | 3F STB01056 x627.2 x10A x62.72V | 0 | — | 35 STB01056 | — |
| 44 | 44 | 248 | outlet | HIDR. STB01056 | 2 | — | 35 STB01056 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 45 | 45 | 248 | three_phase_sensor | 3F STB1056A | 0 | 1 | 169 STB1056A | — |
| 46 | 46 | 248 | outlet | HIDR. STB1056A | 2 | — | 169 STB1056A | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 47 | 47 | 248 | three_phase_sensor | 3F STB01057 x50 x50A | 0 | — | 36 STB01057 | — |
| 48 | 48 | 248 | outlet | HIDR. STB01057 | 2 | — | 36 STB01057 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 49 | 49 | 248 | three_phase_sensor | 3F STB01059 | 0 | — | 37 STB01059 | — |
| 50 | 50 | 248 | three_phase_sensor | 3F STB01060 | 0 | — | 38 STB01060 | — |
| 51 | 51 | 248 | three_phase_sensor | 3F STB01062 | 0 | — | 39 STB01062 | — |
| 52 | 52 | 248 | three_phase_sensor | 3F STB01063 | 0 | — | 40 STB01063 | — |
| 53 | 53 | 248 | three_phase_sensor | 3F STB01064 | 0 | — | 41 STB01064 | — |
| 54 | 54 | 248 | three_phase_sensor | 3F STB01065 | 0 | — | 42 STB01065 | — |
| 55 | 55 | 248 | three_phase_sensor | 3F STB01066 | 0 | — | 43 STB01066 | — |
| 56 | 56 | 248 | three_phase_sensor | 3F STB01067 | 0 | — | 44 STB01067 | — |
| 57 | 57 | 248 | three_phase_sensor | 3F STB01068 | 0 | — | 45 STB01068 | — |
| 58 | 58 | 248 | outlet | HIDR. STB01068 | 2 | — | 45 STB01068 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 59 | 59 | 248 | three_phase_sensor | 3F STB1068A | 0 | — | 170 STB1068A | — |
| 60 | 60 | 248 | outlet | HIDR. STB1068A | 2 | — | 170 STB1068A | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 61 | 61 | 248 | three_phase_sensor | 3F STB01069 | 0 | 1 | 46 STB01069 | — |
| 62 | 62 | 248 | three_phase_sensor | 3F STB01070 | 0 | 1 | 47 STB01070 | — |
| 63 | 63 | 248 | outlet | HIDR. STB01070 | 2 | — | 47 STB01070 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 64 | 64 | 248 | three_phase_sensor | 3F STB01071 | 0 | 1 | 48 STB01071 | — |
| 65 | 65 | 248 | outlet | HIDR. STB01071 | 2 | — | 48 STB01071 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 66 | 66 | 248 | three_phase_sensor | 3F STB01074 | 0 | — | 49 STB01074 | — |
| 67 | 67 | 248 | outlet | HIDR. STB01074 | 2 | — | 49 STB01074 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 68 | 68 | 248 | three_phase_sensor | 3F STB01075 | 0 | — | 50 STB01075 | — |
| 69 | 69 | 248 | outlet | HIDR. STB01075 | 2 | — | 50 STB01075 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 70 | 70 | 248 | three_phase_sensor | 3F STB1076A | 0 | — | 171 STB1076A | — |
| 71 | 71 | 248 | outlet | HIDR. STB1076A | 2 | — | 171 STB1076A | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 72 | 72 | 248 | three_phase_sensor | 3F STB1076B | 0 | — | 172 STB1076B | — |
| 73 | 73 | 248 | outlet | HIDR. STB1076B | 2 | — | 172 STB1076B | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 74 | 74 | 248 | three_phase_sensor | 3F STB1076C | 0 | — | 173 STB1076C | — |
| 75 | 75 | 248 | three_phase_sensor | 3F STB01077 | 0 | — | 51 STB01077 | — |
| 76 | 76 | 248 | outlet | HIDR. STB01077 | 2 | — | 51 STB01077 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 77 | 77 | 248 | three_phase_sensor | 3F STB01078 | 0 | — | 52 STB01078 | — |
| 78 | 78 | 248 | three_phase_sensor | 3F STB01079 | 0 | — | 53 STB01079 | — |
| 79 | 79 | 248 | outlet | HIDR. STB01079 | 2 | — | 53 STB01079 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 80 | 80 | 248 | three_phase_sensor | 3F STB01081 x40 x40A | 0 | — | 54 STB01081 | — |
| 81 | 81 | 248 | outlet | HIDR. STB01081 | 2 | — | 54 STB01081 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 82 | 82 | 248 | three_phase_sensor | 3F STB01082 | 0 | — | 55 STB01082 | — |
| 83 | 83 | 248 | outlet | HIDR. STB01082 | 2 | — | 55 STB01082 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 84 | 84 | 248 | three_phase_sensor | 3F STB1082A | 0 | 1 | 174 STB1082A | — |
| 85 | 85 | 248 | outlet | HIDR. STB1082A | 2 | — | 174 STB1082A | 0 · presence_sensor · Fonte<br>0 · lamp · Test<br>1 · flow_sensor · Vazão x10 |
| 86 | 86 | 248 | three_phase_sensor | 3F STB01083 | 0 | 1 | 56 STB01083 | — |
| 87 | 87 | 248 | outlet | HIDR. STB01083 | 2 | — | 56 STB01083 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 88 | 88 | 248 | three_phase_sensor | 3F STB01084 | 0 | — | 57 STB01084 | — |
| 89 | 89 | 248 | outlet | HIDR. STB01084 | 2 | — | 57 STB01084 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 90 | 90 | 248 | three_phase_sensor | 3F STB01085 | 0 | — | 58 STB01085 | — |
| 91 | 91 | 248 | outlet | HIDR. STB01085 | 2 | — | 58 STB01085 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 92 | 92 | 248 | three_phase_sensor | 3F STB01086 | 0 | 1 | 59 STB01086 | — |
| 93 | 93 | 248 | outlet | HIDR. STB01086 | 2 | — | 59 STB01086 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 94 | 94 | 248 | three_phase_sensor | 3F STB01088 | 0 | 1 | 60 STB01088 | — |
| 95 | 95 | 248 | outlet | HIDR. STB01088 | 2 | — | 60 STB01088 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 96 | 96 | 248 | three_phase_sensor | 3F STB01089 | 0 | — | 61 STB01089 | — |
| 97 | 97 | 248 | outlet | HIDR. STB01089 | 2 | — | 61 STB01089 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 98 | 98 | 248 | three_phase_sensor | 3F STB01091 x120 x120A | 0 | — | 62 STB01091 | — |
| 99 | 99 | 248 | outlet | HIDR. STB01091 | 2 | — | 62 STB01091 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 100 | 100 | 248 | three_phase_sensor | 3F STB01093 | 0 | — | 63 STB01093 | — |
| 101 | 101 | 248 | outlet | HIDR. STB01093 | 2 | — | 63 STB01093 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 102 | 102 | 248 | three_phase_sensor | 3F STB01095 x160 x160A | 0 | — | 64 STB01095 | — |
| 103 | 103 | 248 | outlet | HIDR. STB01095 | 2 | — | 64 STB01095 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 104 | 104 | 248 | three_phase_sensor | 3F STB01096 x160 x160A | 0 | — | 65 STB01096 | — |
| 105 | 105 | 248 | outlet | HIDR. STB01096 | 2 | — | 65 STB01096 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 106 | 106 | 248 | three_phase_sensor | 3F STB01097 | 0 | — | 66 STB01097 | — |
| 107 | 107 | 248 | three_phase_sensor | 3F STB01098 | 0 | — | 67 STB01098 | — |
| 108 | 108 | 248 | three_phase_sensor | 3F STB01101 | 0 | — | 68 STB01101 | — |
| 109 | 109 | 248 | three_phase_sensor | 3F STB01102 | 0 | — | 69 STB01102 | — |
| 110 | 110 | 248 | three_phase_sensor | 3F STB01103 | 0 | 1 | 70 STB01103 | — |
| 111 | 111 | 248 | three_phase_sensor | 3F STB01106 | 0 | — | 71 STB01106 | — |
| 112 | 112 | 248 | three_phase_sensor | 3F STB01108 | 0 | — | 72 STB01108 | — |
| 113 | 113 | 248 | three_phase_sensor | 3F STB01109 | 0 | — | 73 STB01109 | — |
| 114 | 114 | 248 | three_phase_sensor | 3F STB01110 | 0 | — | 74 STB01110 | — |
| 115 | 115 | 248 | three_phase_sensor | 3F STB01111 | 0 | 1 | 75 STB01111 | — |
| 116 | 116 | 248 | three_phase_sensor | 3F STB01112 | 0 | — | 76 STB01112 | — |
| 117 | 117 | 248 | three_phase_sensor | 3F STB01114 x50 x50A | 0 | — | 77 STB01114 | — |
| 118 | 118 | 248 | outlet | HIDR. STB01114 | 2 | — | 77 STB01114 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 119 | 119 | 248 | three_phase_sensor | 3F STB01115 | 0 | — | 78 STB01115 | — |
| 120 | 120 | 248 | three_phase_sensor | 3F STB01116 | 0 | — | 79 STB01116 | — |
| 121 | 121 | 248 | three_phase_sensor | 3F STB01117 | 0 | — | 80 STB01117 | — |
| 122 | 122 | 248 | outlet | HIDR. STB01117 | 2 | — | 80 STB01117 | 0 · presence_sensor · Fonte<br>0 · lamp · Teste<br>1 · flow_sensor · Vazão x10 |
| 123 | 123 | 248 | three_phase_sensor | 3F STB01118 | 0 | — | 81 STB01118 | — |
| 124 | 124 | 248 | three_phase_sensor | 3F STB01119 | 0 | — | 82 STB01119 | — |
| 125 | 125 | 248 | three_phase_sensor | 3F STB01120 | 0 | — | 83 STB01120 | — |
| 126 | 126 | 248 | three_phase_sensor | 3F STB01121 x30 x30A | 0 | — | 84 STB01121 | — |
| 127 | 127 | 248 | outlet | HIDR. STB01121 | 2 | — | 84 STB01121 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 128 | 128 | 248 | three_phase_sensor | 3F STB01124 | 0 | — | 85 STB01124 | — |
| 129 | 129 | 248 | three_phase_sensor | 3F STB01127 | 0 | — | 86 STB01127 | — |
| 130 | 130 | 248 | three_phase_sensor | 3F STB01128 | 0 | — | 87 STB01128 | — |
| 131 | 131 | 248 | three_phase_sensor | 3F STB01129 | 0 | — | 88 STB01129 | — |
| 132 | 132 | 248 | three_phase_sensor | 3F STB01130 | 0 | — | 89 STB01130 | — |
| 133 | 133 | 248 | three_phase_sensor | 3F STB01132 | 0 | — | 90 STB01132 | — |
| 134 | 134 | 248 | three_phase_sensor | 3F STB01133 x627.2 x10A x62.72V | 0 | — | 91 STB01133 | — |
| 135 | 135 | 248 | outlet | HIDR. STB01133 | 2 | — | 91 STB01133 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 136 | 136 | 248 | three_phase_sensor | 3F STB01134 | 0 | — | 92 STB01134 | — |
| 137 | 137 | 248 | three_phase_sensor | 3F STB01135 | 0 | — | 93 STB01135 | — |
| 138 | 138 | 248 | three_phase_sensor | 3F STB01136 | 0 | — | 94 STB01136 | — |
| 139 | 139 | 248 | three_phase_sensor | 3F STB1136A | 0 | — | 175 STB1136A | — |
| 140 | 140 | 248 | three_phase_sensor | 3F STB01137 | 0 | — | 95 STB01137 | — |
| 141 | 141 | 248 | three_phase_sensor | 3F STB01138 | 0 | — | 96 STB01138 | — |
| 142 | 142 | 248 | three_phase_sensor | 3F STB01139 | 0 | — | 97 STB01139 | — |
| 143 | 143 | 248 | three_phase_sensor | 3F STB01140 | 0 | — | 98 STB01140 | — |
| 144 | 144 | 248 | three_phase_sensor | 3F STB01141 | 0 | — | 99 STB01141 | — |
| 145 | 145 | 248 | three_phase_sensor | 3F STB01142 | 0 | — | 100 STB01142 | — |
| 146 | 146 | 248 | three_phase_sensor | 3F STB01143 | 0 | — | 101 STB01143 | — |
| 147 | 147 | 248 | three_phase_sensor | 3F STB01144 | 0 | — | 102 STB01144 | — |
| 148 | 148 | 248 | three_phase_sensor | 3F STB01145 | 0 | 1 | 103 STB01145 | — |
| 149 | 149 | 248 | outlet | HIDR. STB01145 | 2 | — | 103 STB01145 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 150 | 150 | 248 | three_phase_sensor | 3F STB01148 | 0 | — | 104 STB01148 | — |
| 151 | 151 | 248 | three_phase_sensor | 3F STB01150 | 0 | — | 105 STB01150 | — |
| 152 | 152 | 248 | three_phase_sensor | 3F STB01151 | 0 | — | 106 STB01151 | — |
| 153 | 153 | 248 | three_phase_sensor | 3F STB01152 | 0 | — | 107 STB01152 | — |
| 154 | 154 | 248 | three_phase_sensor | 3F STB01153 | 0 | — | 108 STB01153 | — |
| 155 | 155 | 248 | three_phase_sensor | 3F STB01154 | 0 | — | 109 STB01154 | — |
| 156 | 156 | 248 | three_phase_sensor | 3F STB01156 | 0 | — | 110 STB01156 | — |
| 157 | 157 | 248 | three_phase_sensor | 3F STB01157 | 0 | — | 111 STB01157 | — |
| 158 | 158 | 248 | three_phase_sensor | 3F STB01158 | 0 | — | 112 STB01158 | — |
| 159 | 159 | 248 | three_phase_sensor | 3F STB01159 | 0 | — | 113 STB01159 | — |
| 160 | 160 | 248 | three_phase_sensor | 3F STB01160 | 0 | — | 114 STB01160 | — |
| 161 | 161 | 248 | three_phase_sensor | 3F STB01161 | 0 | — | 115 STB01161 | — |
| 162 | 162 | 248 | three_phase_sensor | 3F STB01163 x40 x40A | 0 | — | 116 STB01163 | — |
| 163 | 163 | 248 | three_phase_sensor | 3F STB01169 | 0 | — | 117 STB01169 | — |
| 164 | 164 | 248 | three_phase_sensor | 3F STB01170 | 0 | — | 118 STB01170 | — |
| 165 | 165 | 248 | three_phase_sensor | 3F STB01171 | 0 | — | 119 STB01171 | — |
| 166 | 166 | 248 | three_phase_sensor | 3F STB01172 | 0 | — | 120 STB01172 | — |
| 167 | 167 | 248 | three_phase_sensor | 3F STB01173 | 0 | — | 121 STB01173 | — |
| 168 | 168 | 248 | three_phase_sensor | 3F STB01175 | 0 | — | 122 STB01175 | — |
| 169 | 169 | 248 | three_phase_sensor | 3F STB01177 | 0 | — | 123 STB01177 | — |
| 170 | 170 | 248 | three_phase_sensor | 3F STB01178 | 0 | — | 124 STB01178 | — |
| 171 | 171 | 248 | three_phase_sensor | 3F STB01180 | 0 | — | 125 STB01180 | — |
| 172 | 172 | 248 | three_phase_sensor | 3F STB01182 | 0 | — | 126 STB01182 | — |
| 173 | 173 | 248 | three_phase_sensor | 3F STB01183 | 0 | — | 127 STB01183 | — |
| 174 | 174 | 248 | three_phase_sensor | 3F STB01184 | 0 | — | 128 STB01184 | — |
| 175 | 175 | 248 | three_phase_sensor | 3F STB01185 | 0 | — | 129 STB01185 | — |
| 176 | 176 | 248 | outlet | HIDR. STB01185 | 2 | — | 129 STB01185 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 177 | 177 | 248 | three_phase_sensor | 3F STB01186 | 0 | — | 130 STB01186 | — |
| 178 | 178 | 248 | three_phase_sensor | 3F STB01187 | 0 | — | 131 STB01187 | — |
| 179 | 179 | 248 | three_phase_sensor | 3F STB01188 | 0 | — | 132 STB01188 | — |
| 180 | 180 | 248 | three_phase_sensor | 3F STB01189 | 0 | 1 | 133 STB01189 | — |
| 181 | 181 | 248 | outlet | HIDR. STB01189 | 2 | — | 133 STB01189 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 182 | 182 | 248 | three_phase_sensor | 3F STB01191 | 0 | — | 134 STB01191 | — |
| 183 | 183 | 248 | three_phase_sensor | 3F STB01193 | 0 | — | 135 STB01193 | — |
| 184 | 184 | 248 | three_phase_sensor | 3F STB01194 | 0 | — | 136 STB01194 | — |
| 185 | 185 | 248 | three_phase_sensor | 3F STB01195 | 0 | — | 137 STB01195 | — |
| 186 | 186 | 248 | three_phase_sensor | 3F STB01196 | 0 | — | 138 STB01196 | — |
| 187 | 187 | 248 | three_phase_sensor | 3F STB01197 | 0 | — | 139 STB01197 | — |
| 188 | 188 | 248 | three_phase_sensor | 3F STB01198 | 0 | — | 140 STB01198 | — |
| 189 | 189 | 248 | three_phase_sensor | 3F STB01200 | 0 | — | 141 STB01200 | — |
| 190 | 190 | 248 | three_phase_sensor | 3F STB01202 | 0 | — | 142 STB01202 | — |
| 191 | 191 | 248 | three_phase_sensor | 3F STB01203 | 0 | — | 143 STB01203 | — |
| 192 | 192 | 248 | three_phase_sensor | 3F STB01205 | 0 | — | 144 STB01205 | — |
| 193 | 193 | 248 | three_phase_sensor | 3F STB01206 x160 x160A | 0 | — | 145 STB01206 | — |
| 194 | 194 | 248 | outlet | HIDR. STB01206 | 2 | — | 145 STB01206 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 195 | 195 | 248 | three_phase_sensor | 3F STB01207 | 0 | — | 146 STB01207 | — |
| 196 | 196 | 248 | three_phase_sensor | 3F STB01209 | 0 | — | 147 STB01209 | — |
| 197 | 197 | 248 | three_phase_sensor | 3F STB01210 | 0 | — | 148 STB01210 | — |
| 198 | 198 | 248 | outlet | HIDR. STB01210 | 2 | — | 148 STB01210 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 199 | 199 | 248 | three_phase_sensor | 3F STB01211 | 0 | — | 149 STB01211 | — |
| 200 | 200 | 248 | three_phase_sensor | 3F STB01212 | 0 | — | 150 STB01212 | — |
| 201 | 201 | 248 | three_phase_sensor | 3F STB01214 | 0 | — | 151 STB01214 | — |
| 202 | 202 | 248 | three_phase_sensor | 3F STB01215 | 0 | — | 152 STB01215 | — |
| 203 | 203 | 248 | three_phase_sensor | 3F STB01218 | 0 | — | 153 STB01218 | — |
| 204 | 204 | 248 | three_phase_sensor | 3F STB01219 | 0 | — | 154 STB01219 | — |
| 205 | 205 | 248 | three_phase_sensor | 3F STB01220 | 0 | — | 155 STB01220 | — |
| 206 | 206 | 248 | three_phase_sensor | 3F STB01222 | 0 | — | 156 STB01222 | — |
| 207 | 207 | 248 | three_phase_sensor | 3F STB01223 | 0 | — | 157 STB01223 | — |
| 208 | 208 | 248 | outlet | HIDR. STB01223 | 2 | — | 157 STB01223 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 209 | 209 | 248 | three_phase_sensor | 3F STB01224 | 0 | — | 158 STB01224 | — |
| 210 | 210 | 248 | three_phase_sensor | 3F STB01225 | 0 | — | 159 STB01225 | — |
| 211 | 211 | 248 | three_phase_sensor | 3F STB01226 | 0 | — | 160 STB01226 | — |
| 212 | 212 | 248 | three_phase_sensor | 3F STB01230 x729.3 x22A x33.15V | 0 | — | 161 STB01230 | — |
| 213 | 213 | 248 | outlet | HIDR. STB01230 | 2 | — | 161 STB01230 | 0 · presence_sensor · Fonte<br>0 · lamp · Test<br>1 · flow_sensor · Vazão x10 |
| 214 | 214 | 248 | three_phase_sensor | 3F STB01231 | 0 | — | 162 STB01231 | — |
| 215 | 215 | 248 | three_phase_sensor | 3F STB01232 | 0 | — | 163 STB01232 | — |
| 216 | 216 | 248 | three_phase_sensor | 3F STB01234 x30 x30A | 0 | — | 164 STB01234 | — |
| 217 | 217 | 248 | three_phase_sensor | 3F STB01239 | 0 | — | 165 STB01239 | — |
| 218 | 218 | 248 | three_phase_sensor | 3F STB02001 | 0 | 1 | 166 STB02001 | — |
| 219 | 219 | 248 | outlet | HIDR. STB02001 | 2 | — | 166 STB02001 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 220 | 220 | 248 | three_phase_sensor | 3F STB02004 | 0 | — | 167 STB02004 | — |
| 221 | 221 | 248 | three_phase_sensor | 3F STB02007 x20 x20A | 0 | — | 168 STB02007 | — |
| 222 | 222 | 248 | outlet | HIDR. STB02007 | 2 | — | 168 STB02007 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 223 | 223 | 248 | three_phase_sensor | 3F STBLE102 | 0 | 0 | 176 STBLE102 | — |
| 224 | 224 | 248 | outlet | HIDR. STBLE102 | 2 | — | 176 STBLE102 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 225 | 225 | 248 | three_phase_sensor | 3F STBQF002 | 0 | 1 | 177 STBQF002 | — |
| 226 | 226 | 248 | outlet | HIDR. STBQF002 | 2 | — | 177 STBQF002 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 227 | 227 | 248 | three_phase_sensor | 3F STBQF15A | 0 | — | 181 STBQF15A | — |
| 228 | 228 | 248 | three_phase_sensor | 3F STBQF108 | 0 | — | 178 STBQF108 | — |
| 229 | 229 | 248 | three_phase_sensor | 3F STBQF109 | 0 | — | 179 STBQF109 | — |
| 230 | 230 | 248 | three_phase_sensor | 3F STBQF119 | 0 | — | 180 STBQF119 | — |
| 231 | 231 | 248 | three_phase_sensor | 3F STBQFLE1 x30 x30A | 0 | — | 182 STBQFLE1 | — |
| 232 | 232 | 248 | outlet | HIDR. STBQFLE1 | 2 | — | 182 STBQFLE1 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 233 | 233 | 248 | three_phase_sensor | 3F STBQP002 | 0 | — | 183 STBQP002 | — |
| 234 | 234 | 248 | three_phase_sensor | 3F STBQP111 | 0 | 1 | 184 STBQP111 | — |
| 235 | 235 | 248 | outlet | HIDR. STBQP111 | 2 | — | 184 STBQP111 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão x10 |
| 236 | 236 | 248 | three_phase_sensor | 3F RESERVA-01 | 0 | — | 194 RESERVA | — |
| 237 | 237 | 248 | outlet | HIDR. RESERVA-01 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-01 |
| 238 | 238 | 248 | three_phase_sensor | 3F RESERVA-02 | 0 | — | 194 RESERVA | — |
| 239 | 239 | 248 | outlet | HIDR. RESERVA-02 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-02 |
| 240 | 240 | 248 | three_phase_sensor | 3F RESERVA-03 | 0 | — | 194 RESERVA | — |
| 241 | 241 | 248 | outlet | HIDR. RESERVA-03 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-03 |
| 242 | 242 | 248 | three_phase_sensor | 3F RESERVA-04 | 0 | — | 194 RESERVA | — |
| 243 | 243 | 248 | outlet | HIDR. RESERVA-04 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-04 |
| 244 | 244 | 248 | three_phase_sensor | 3F RESERVA-05 | 0 | — | 194 RESERVA | — |
| 245 | 245 | 248 | outlet | HIDR. RESERVA-05 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-05 |
| 246 | 246 | 248 | three_phase_sensor | 3F RESERVA-06 | 0 | — | 194 RESERVA | — |
| 247 | 247 | 248 | outlet | HIDR. RESERVA-06 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-06 |
| 248 | 248 | 248 | three_phase_sensor | 3F RESERVA-07 | 0 | — | 194 RESERVA | — |
| 249 | 249 | 248 | outlet | HIDR. RESERVA-07 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-07 |
| 250 | 250 | 248 | three_phase_sensor | 3F RESERVA-08 | 0 | — | 194 RESERVA | — |
| 251 | 251 | 248 | outlet | HIDR. RESERVA-08 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-08 |
| 252 | 252 | 248 | three_phase_sensor | 3F RESERVA-09 | 0 | — | 194 RESERVA | — |
| 253 | 253 | 248 | outlet | HIDR. RESERVA-09 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-09 |
| 254 | 1 | 249 | three_phase_sensor | 3F RESERVA-10 | 0 | — | 194 RESERVA | — |
| 255 | 2 | 249 | outlet | HIDR. RESERVA-10 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-10 |
| 256 | 3 | 249 | three_phase_sensor | 3F RESERVA-11 | 0 | — | 194 RESERVA | — |
| 257 | 4 | 249 | outlet | HIDR. RESERVA-11 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-11 |
| 258 | 5 | 249 | three_phase_sensor | 3F RESERVA-12 | 0 | — | 194 RESERVA | — |
| 259 | 6 | 249 | outlet | HIDR. RESERVA-12 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-12 |
| 260 | 7 | 249 | three_phase_sensor | 3F RESERVA-13 | 0 | — | 194 RESERVA | — |
| 261 | 8 | 249 | outlet | HIDR. RESERVA-13 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-13 |
| 262 | 9 | 249 | three_phase_sensor | 3F RESERVA-14 | 0 | — | 194 RESERVA | — |
| 263 | 10 | 249 | outlet | HIDR. RESERVA-14 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-14 |
| 264 | 11 | 249 | three_phase_sensor | 3F RESERVA-15 | 0 | — | 194 RESERVA | — |
| 265 | 12 | 249 | outlet | HIDR. RESERVA-15 | 2 | — | 194 RESERVA | 0 · presence_sensor · Energia<br>1 · flow_sensor · HIDR. RESERVA-15 |
| 266 | 13 | 249 | three_phase_sensor | 3F MOTR. STBCM01_AR_01 | 0 | — | 186 ASSET_STB_AR_CONDICIONADO | — |
| 267 | 14 | 249 | three_phase_sensor | 3F MOTR. STBCM02_AR_02 | 0 | 2 | 186 ASSET_STB_AR_CONDICIONADO, 204 Automação Francoiu 2 | — |
| 268 | 15 | 249 | three_phase_sensor | 3F MOTR. STBCM03_AR_03 | 0 | 1 | 186 ASSET_STB_AR_CONDICIONADO, 203 Automacao Francoiu 3 | — |
| 269 | 16 | 249 | three_phase_sensor | 3F MOTR. STBCM04_AR_04 | 0 | 2 | 186 ASSET_STB_AR_CONDICIONADO | — |
| 270 | 17 | 249 | three_phase_sensor | 3F MOTR. STBCM05_AR_05 | 0 | 1 | 186 ASSET_STB_AR_CONDICIONADO | — |
| 271 | 18 | 249 | three_phase_sensor | 3F MOTR. STBCM06_AR_06 | 0 | 1 | 186 ASSET_STB_AR_CONDICIONADO | — |
| 272 | 19 | 249 | three_phase_sensor | 3F MOTR. STBCM07_AR_07 | 0 | 1 | 186 ASSET_STB_AR_CONDICIONADO | — |
| 273 | 20 | 249 | three_phase_sensor | 3F MOTR. STBCM08_AR_08 | 0 | 1 | 186 ASSET_STB_AR_CONDICIONADO | — |
| 274 | 21 | 249 | three_phase_sensor | 3F MOTR. STBCM09_AR_09 | 0 | 1 | 186 ASSET_STB_AR_CONDICIONADO | — |
| 275 | 22 | 249 | three_phase_sensor | 3F MOTR. STBCM10_AR_10 | 0 | 1 | 186 ASSET_STB_AR_CONDICIONADO | — |
| 276 | 23 | 249 | three_phase_sensor | 3F MOTR. STBCM11_AR_11 | 0 | 1 | 186 ASSET_STB_AR_CONDICIONADO | — |
| 277 | 24 | 249 | three_phase_sensor | 3F MOTR. STBCM12_AR_12 | 0 | 1 | 186 ASSET_STB_AR_CONDICIONADO | — |
| 278 | 25 | 249 | three_phase_sensor | 3F MOTR. STBCM13_AR_13 | 0 | — | 186 ASSET_STB_AR_CONDICIONADO | — |
| 279 | 26 | 249 | three_phase_sensor | 3F MOTR. STBCM14_AR_14 | 0 | 1 | 186 ASSET_STB_AR_CONDICIONADO | — |
| 280 | 27 | 249 | three_phase_sensor | 3F MOTR. STBCM15_AR_15 | 0 | 1 | 186 ASSET_STB_AR_CONDICIONADO | — |
| 281 | 28 | 249 | outlet | SCD STBRES01_RESERVATORIO_01 132 400 x0.95 | 1 | — | 192 ASSET_STB_RESERVATORIO | 0 · presence_sensor · Nivel |
| 282 | 29 | 249 | outlet | SCD STBRES02_RESERVATORIO_02 132 400 x0.95 | 1 | — | 192 ASSET_STB_RESERVATORIO | 0 · presence_sensor · Nivel |
| 283 | 30 | 249 | three_phase_sensor | 3F TRAFO STBS1T01_TRAFO_01 | 0 | — | 193 ASSET_STB_TRANSFORMADOR | — |
| 284 | 31 | 249 | three_phase_sensor | 3F TRAFO STBS1T02_TRAFO_02 x320 x320A | 0 | — | 193 ASSET_STB_TRANSFORMADOR | — |
| 285 | 32 | 249 | three_phase_sensor | 3F TRAFO STBS2T01_TRAFO_03 x320 x320A | 0 | — | 193 ASSET_STB_TRANSFORMADOR | — |
| 286 | 33 | 249 | three_phase_sensor | 3F TRAFO STBS2T02_TRAFO_04 x320 x320A | 0 | — | 193 ASSET_STB_TRANSFORMADOR | — |
| 287 | 34 | 249 | three_phase_sensor | 3F TRAFO STBS3T01_TRAFO_05 x240 x240A | 0 | — | 193 ASSET_STB_TRANSFORMADOR | — |
| 288 | 35 | 249 | three_phase_sensor | 3F TRAFO STBS4T01_TRAFO_06 x400 x400A | 0 | — | 193 ASSET_STB_TRANSFORMADOR | — |
| 289 | 36 | 249 | three_phase_sensor | 3F TRAFO STBS5T01_TRAFO_07 | 0 | 2 | 193 ASSET_STB_TRANSFORMADOR | — |
| 290 | 37 | 249 | three_phase_sensor | 3F STBG01_GERADOR_01 | 0 | 2 | 191 ASSET_STB_GERADOR | — |
| 291 | 38 | 249 | three_phase_sensor | 3F STBG02_GERADOR_02 | 0 | 2 | 191 ASSET_STB_GERADOR | — |
| 292 | 39 | 249 | three_phase_sensor | 3F STBG03_GERADOR_03 | 0 | 2 | 191 ASSET_STB_GERADOR | — |
| 293 | 40 | 249 | three_phase_sensor | 3F MOTR. STBSPKJ1_BOMBA_SPK_JOCKEY_01 | 0 | — | 187 ASSET_STB_BOMBA | — |
| 294 | 41 | 249 | three_phase_sensor | 3F MOTR. STBSPKP1_BOMBA_SPK_PRINCIPAL_01 | 0 | 1 | 187 ASSET_STB_BOMBA | — |
| 295 | 42 | 249 | three_phase_sensor | 3F MOTR. STBSPKP2_BOMBA_SPK_PRINCIPAL_02 | 0 | 1 | 187 ASSET_STB_BOMBA | — |
| 296 | 43 | 249 | three_phase_sensor | 3F MOTR. STBHIDJ1_BOMBA_HID_JOCKEY_01 | 0 | — | 187 ASSET_STB_BOMBA | — |
| 297 | 44 | 249 | three_phase_sensor | 3F MOTR. STBHIDP1_BOMBA_HID_PRINCIPAL_01 | 0 | — | 187 ASSET_STB_BOMBA | — |
| 298 | 45 | 249 | three_phase_sensor | 3F MOTR. STBHIDP2_BOMBA_HID_PRINCIPAL_02 | 0 | — | 187 ASSET_STB_BOMBA | — |
| 299 | 46 | 249 | three_phase_sensor | 3F MOTR. STBAF01_BOMBA_AGUA_POTAVEL_01 | 0 | 1 | 187 ASSET_STB_BOMBA | — |
| 300 | 47 | 249 | three_phase_sensor | 3F MOTR. STBP03_BOMBA_POCO_03 | 0 | — | 187 ASSET_STB_BOMBA | — |
| 301 | 48 | 249 | three_phase_sensor | 3F MOTR. STBP04_BOMBA_POCO_04 | 0 | — | 187 ASSET_STB_BOMBA | — |
| 302 | 49 | 249 | three_phase_sensor | 3F MOTR. STBBP01_BOMBA_PLUVIAL_01 | 0 | — | 187 ASSET_STB_BOMBA | — |
| 303 | 50 | 249 | three_phase_sensor | 3F MOTR. STBBP02_BOMBA_PLUVIAL_02 | 0 | — | 187 ASSET_STB_BOMBA | — |
| 304 | 51 | 249 | three_phase_sensor | 3F MOTR. STBBETA_BOMBA_ETA_01 | 0 | — | 187 ASSET_STB_BOMBA | — |
| 305 | 52 | 249 | three_phase_sensor | 3F MOTR. STBBEPA_BOMBA_PRACA_01 | 0 | — | 187 ASSET_STB_BOMBA | — |
| 306 | 53 | 249 | three_phase_sensor | 3F ELEV. STBELE01_ELEVADOR_01 | 0 | — | 188 ASSET_STB_ELEVADOR | — |
| 307 | 54 | 249 | three_phase_sensor | 3F ELEV. STBELV02_ELEVADOR_02 | 0 | — | 188 ASSET_STB_ELEVADOR | — |
| 308 | 55 | 249 | three_phase_sensor | 3F ELEV. STBELV03_ELEVADOR_03 | 0 | — | 188 ASSET_STB_ELEVADOR | — |
| 309 | 56 | 249 | three_phase_sensor | 3F ELEV. STBELVM_ELEVADOR_MEZANINO_01 | 0 | 1 | 188 ASSET_STB_ELEVADOR | — |
| 310 | 57 | 249 | outlet | SCD SBTBOLSAO_BOLSAO_01 132 250 x0.95 | 1 | — | 199 STB_POCO_03 | 0 · presence_sensor · Nivel<br>0 · lamp · Teste |
| 311 | 58 | 249 | outlet | HIDR. STBHSABESP_SABESP_01 | 2 | — | 190 ASSET_STB_ENTRADA_HIDR | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 312 | 59 | 249 | outlet | HIDR. STBHP4_POCO_04 | 2 | — | 198 STB_POCO_02 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. STBHP4_POCO_04 |
| 313 | 60 | 249 | outlet | HIDR. STBHP3_POCO_03 | 2 | — | 197 STB_POCO_01 | 0 · presence_sensor · Fonte<br>1 · flow_sensor · HIDR. STBHP3_POCO_03 |
| 314 | 61 | 249 | outlet | HIDR. STBHSHOP_ENTRADA_SHOPPING_01 | 2 | — | 190 ASSET_STB_ENTRADA_HIDR | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 315 | 62 | 249 | outlet | HIDR. STBHAT_AGUA_TRATADA_01 | 2 | — | 196 STB_BANHEIROS | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 316 | 63 | 249 | outlet | HIDR. SBTHBHO5_BANHEIRO_SETOR_05 | 2 | — | 196 STB_BANHEIROS | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 317 | 64 | 249 | outlet | HIDR. STBHO2_BANHEIRO_SETOR_02 | 2 | — | 196 STB_BANHEIROS | 0 · presence_sensor · Fonte<br>1 · flow_sensor · Vazão |
| 318 | 65 | 249 | three_phase_sensor | 3F CHILLER STBCAG x1881.6 x30A x62.72V | 0 | — | 186 ASSET_STB_AR_CONDICIONADO | — |
| 319 | 66 | 249 | three_phase_sensor | 3F ENTRADA STBCOND_ENTRADA_CONDOMINIO_01 x1881.6 x30A x62.72V | 0 | — | 189 ASSET_STB_ENTRADA_ENERGIA | — |
| 320 | 67 | 249 | three_phase_sensor | 3F ENTRADA STBCONCE_ENTRADA_ENERGIA_01 x3763.2 x60A x62.72V | 0 | — | 189 ASSET_STB_ENTRADA_ENERGIA | — |
| 321 | 68 | 249 | three_phase_sensor | 3F SEM_LUC_T_GAMES | 0 | — | 195 SEM_LUC_T_GAMES | — |
| 322 | 69 | 249 | three_phase_sensor | 3F STB_QI03 | 0 | — | 200 STB_QI03 | — |
| 323 | 70 | 249 | three_phase_sensor | 3F STB_LOJA_001_MANUAL | 0 | — | 201 ASSET_STB_DEVICES_MANUAIS | — |
| 324 | 71 | 249 | three_phase_sensor | 3F STB_LOJA_002_MANUAL | 0 | — | 201 ASSET_STB_DEVICES_MANUAIS | — |
| 325 | 72 | 249 | three_phase_sensor | 3F STB_LOJA_003_MANUAL | 0 | — | 201 ASSET_STB_DEVICES_MANUAIS | — |
| 326 | 73 | 249 | infrared | RM STB_RESERVA_01 | 1 | — | 194 RESERVA | — |
| 327 | 74 | 249 | infrared | RM STB_RESERVA_02 | 1 | — | 194 RESERVA | — |
| 328 | 75 | 249 | infrared | RM STB_RESERVA_03 | 1 | — | 194 RESERVA | — |
| 329 | 76 | 249 | infrared | RM STB_RESERVA_04 | 1 | — | 194 RESERVA | — |
| 330 | 77 | 249 | infrared | RM STB_RESERVA_05 | 1 | — | 194 RESERVA | — |
| 331 | 78 | 249 | infrared | RM STB_RESERVA_06 | 1 | — | 194 RESERVA | — |
| 332 | 79 | 249 | infrared | RM STB_RESERVA_07 | 1 | — | 194 RESERVA | — |
| 333 | 80 | 249 | infrared | RM STB_RESERVA_08 | 1 | — | 194 RESERVA | — |
| 334 | 81 | 249 | infrared | RM STB_RESERVA_09 | 1 | — | 194 RESERVA | — |
| 335 | 82 | 249 | infrared | RM STB_RESERVA_10 | 1 | — | 194 RESERVA | — |
| 336 | 83 | 249 | infrared | RM STB_RESERVA_11 | 1 | — | 194 RESERVA | — |
| 337 | 84 | 249 | infrared | RM STB_RESERVA_12 | 1 | — | 194 RESERVA | — |
| 338 | 85 | 249 | infrared | RM STB_RESERVA_13 | 1 | — | 194 RESERVA | — |
| 339 | 86 | 249 | infrared | RM STB_RESERVA_14 | 1 | — | 194 RESERVA | — |
| 340 | 87 | 249 | infrared | RM STB_RESERVA_15 | 1 | — | 194 RESERVA | — |
| 341 | 88 | 249 | three_phase_sensor | 3F STB_LOJA_004_MANUAL | 0 | — | 201 ASSET_STB_DEVICES_MANUAIS | — |
| 342 | 254 | 249 | outlet | SW STB_FANCOIL_03 | 2 | — | 203 Automacao Francoiu 3 | 0 · lamp · SW STB_FANCOIL_03<br>0 · presence_sensor · SW STB_FANCOIL_03_AUTOMATICO |
| 343 | 199 | 249 | outlet | SW STB_FANCOIL_02 | 2 | — | 204 Automação Francoiu 2 | 0 · lamp · SW STB_FANCOIL_02<br>0 · presence_sensor · SW STB_FANCOIL_02_AUTOMATICO |
| 344 | 96 | 249 | outlet | SW STB_ILUMINACAO_01 | 2 | — | 205 Iluminação 1 (fraudario) | 0 · lamp · SW STB_ILUMINACAO_01_CONTATOR_1<br>0 · presence_sensor · SW STB_ILUMINACAO_01_CONTATOR_1_AUTOMATICO<br>1 · lamp · SW STB_ILUMINACAO_01_CONTATOR_2<br>1 · presence_sensor · SW STB_ILUMINACAO_01_CONTATOR_2_AUTOMATICO |
| 345 | 232 | 249 | outlet | SW STB_ILUMINACAO_02 | 2 | — | 206 Iluminação 2 (Estacinamento Renner / kfc) | 0 · lamp · SW STB_ILUMINACAO_02<br>0 · presence_sensor · SW STB_ILUMINACAO_02_AUTOMATICO |
| 346 | 178 | 249 | outlet | SW STB_FANCOIL_11 | 2 | — | 207 Automação Fancoil 11 | 0 · lamp · SW STB_FANCOIL_11<br>0 · presence_sensor · SW STB_FANCOIL_11_AUTOMATICO |
| 347 | 196 | 249 | outlet | SW STB_FANCOIL_09 | 2 | — | 208 Fancoil 9 e 10 | 0 · lamp · SW STB_FANCOIL_09<br>0 · presence_sensor · SW STB_FANCOIL_09_AUTOMATICO |
| 348 | 124 | 249 | outlet | SW STB_FANCOIL_10 | 2 | — | 208 Fancoil 9 e 10 | 0 · lamp · SW STB_FANCOIL_10<br>0 · presence_sensor · SW STB_FANCOIL_10_AUTOMATICO |
| 349 | 132 | 249 | outlet | Repetidor 4 | 2 | — | 194 RESERVA | 0 · lamp · Test |
| 350 | 240 | 249 | outlet | SW STB_FANCOIL_12 | 2 | — | 209 Fancoil 12 | 0 · lamp · SW STB_FANCOIL_12<br>0 · presence_sensor · SW STB_FANCOIL_12_AUTOMATICO |
| 351 | 149 | 249 | outlet | SW STB_FANCOIL_07 | 2 | — | 210 Fancoil 7 | 0 · lamp · SW STB_FANCOIL_07<br>0 · presence_sensor · SW STB_FANCOIL_07_AUTOMATICO |
| 401 | 201 | 249 | three_phase_sensor | 3F STB_REPETIDOR_01 | 0 | — | 211 ASSET_STB_REPETIDORES | — |
| 402 | 202 | 249 | three_phase_sensor | 3F STB_REPETIDOR_02 | 0 | — | 211 ASSET_STB_REPETIDORES | — |
| 403 | 203 | 249 | three_phase_sensor | 3F STB_REPETIDOR_03 | 0 | — | 211 ASSET_STB_REPETIDORES | — |
| 404 | 204 | 249 | three_phase_sensor | 3F STB_REPETIDOR_04 | 0 | — | 211 ASSET_STB_REPETIDORES | — |
| 405 | 205 | 249 | three_phase_sensor | 3F STB_REPETIDOR_05 | 0 | — | 211 ASSET_STB_REPETIDORES | — |
| 406 | 206 | 249 | three_phase_sensor | 3F STB_REPETIDOR_06 | 0 | — | 211 ASSET_STB_REPETIDORES | — |
| 407 | 207 | 249 | three_phase_sensor | 3F STB_REPETIDOR_07 | 0 | — | 211 ASSET_STB_REPETIDORES | — |
| 408 | 208 | 249 | three_phase_sensor | 3F STB_REPETIDOR_08 | 0 | — | 211 ASSET_STB_REPETIDORES | — |
| 409 | 209 | 249 | three_phase_sensor | 3F STB_REPETIDOR_09 | 0 | — | 211 ASSET_STB_REPETIDORES | — |
| 410 | 210 | 249 | three_phase_sensor | 3F STB_REPETIDOR_10 | 0 | — | 211 ASSET_STB_REPETIDORES | — |
| 411 | 211 | 249 | outlet | SW STB_REPETIDOR_11 | 2 | — | 211 ASSET_STB_REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW STB_REPETIDOR_11 |
| 412 | 212 | 249 | outlet | SW STB_REPETIDOR_12 | 2 | — | 211 ASSET_STB_REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW STB_REPETIDOR_12 |
| 413 | 213 | 249 | outlet | SW STB_REPETIDOR_13 | 2 | — | 211 ASSET_STB_REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW STB_REPETIDOR_13 |
| 414 | 214 | 249 | outlet | SW STB_REPETIDOR_14 | 2 | — | 211 ASSET_STB_REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW STB_REPETIDOR_14 |
| 415 | 215 | 249 | outlet | SW STB_REPETIDOR_15 | 2 | — | 211 ASSET_STB_REPETIDORES | 0 · presence_sensor · Fonte<br>0 · lamp · Teste Mesh<br>1 · flow_sensor · SW STB_REPETIDOR_15 |
| 416 | 216 | 249 | outlet | SW STB_REPETIDOR_16 | 2 | — | 211 ASSET_STB_REPETIDORES | 0 · presence_sensor · Fonte<br>0 · lamp · `Teste Lavoisier ` ⚠ espaço<br>1 · flow_sensor · SW STB_REPETIDOR_16 |
| 417 | 217 | 249 | outlet | SW STB_REPETIDOR_17 | 2 | — | 211 ASSET_STB_REPETIDORES | 0 · presence_sensor · Fonte<br>0 · lamp · Test<br>1 · flow_sensor · SW STB_REPETIDOR_17 |
| 418 | 218 | 249 | outlet | SW STB_REPETIDOR_18 | 2 | — | 211 ASSET_STB_REPETIDORES | 0 · presence_sensor · Fonte<br>0 · lamp · Test<br>1 · flow_sensor · SW STB_REPETIDOR_18 |
| 419 | 219 | 249 | outlet | SW STB_REPETIDOR_19 | 2 | — | 211 ASSET_STB_REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW STB_REPETIDOR_19 |
| 420 | 220 | 249 | outlet | SW STB_REPETIDOR_20 | 2 | — | 211 ASSET_STB_REPETIDORES | 0 · presence_sensor · Fonte<br>1 · flow_sensor · SW STB_REPETIDOR_20 |
| 421 | 221 | 249 | infrared | RM STB_REPETIDOR_21 | 1 | — | 211 ASSET_STB_REPETIDORES | 1 · infrared · RM STB_REPETIDOR_21 |
| 422 | 222 | 249 | infrared | RM STB_REPETIDOR_22 | 1 | — | 211 ASSET_STB_REPETIDORES | 1 · infrared · RM STB_REPETIDOR_22 |
| 423 | 223 | 249 | infrared | RM STB_REPETIDOR_23 | 1 | — | 211 ASSET_STB_REPETIDORES | 1 · infrared · RM STB_REPETIDOR_23 |
| 424 | 224 | 249 | infrared | RM STB_REPETIDOR_24 | 1 | — | 211 ASSET_STB_REPETIDORES | 1 · infrared · RM STB_REPETIDOR_24 |
| 425 | 225 | 249 | infrared | RM STB_REPETIDOR_25 | 1 | — | 211 ASSET_STB_REPETIDORES | 1 · infrared · RM STB_REPETIDOR_25 |
| 426 | 226 | 249 | infrared | RM STB_REPETIDOR_26 | 1 | — | 211 ASSET_STB_REPETIDORES | 1 · infrared · RM STB_REPETIDOR_26 |
| 427 | 227 | 249 | infrared | RM STB_REPETIDOR_27 | 1 | — | 211 ASSET_STB_REPETIDORES | 1 · infrared · RM STB_REPETIDOR_27 |
| 428 | 228 | 249 | infrared | RM STB_REPETIDOR_28 | 1 | — | 211 ASSET_STB_REPETIDORES | 1 · infrared · RM STB_REPETIDOR_28 |
| 429 | 229 | 249 | infrared | RM STB_REPETIDOR_29 | 1 | — | 211 ASSET_STB_REPETIDORES | 1 · infrared · RM STB_REPETIDOR_29 |
| 430 | 230 | 249 | infrared | RM STB_REPETIDOR_30 | 1 | — | 211 ASSET_STB_REPETIDORES | 1 · infrared · RM STB_REPETIDOR_30 |
| 431 | 177 | 249 | outlet | SW STB_FANCOIL_05 | 2 | — | 212 Fancoil 5 | 0 · lamp · SW STB_FANCOIL_05<br>0 · presence_sensor · SW STB_FANCOIL_05_AUTOMATICO |
| 432 | 119 | 249 | outlet | SW STB_FANCOIL_06 | 2 | — | 213 Fancoil 6 | 0 · lamp · SW STB_FANCOIL_06<br>0 · presence_sensor · SW STB_FANCOIL_06_AUTOMATICO |
| 433 | 234 | 249 | outlet | SW STB_FANCOIL_08 | 2 | — | 214 Fancoil 8 | 0 · lamp · SW STB_FANCOIL_08<br>0 · presence_sensor · SW STB_FANCOIL_08_AUTOMATICO |
| 434 | 151 | 249 | outlet | SW STB_ILUMINACAO_03 | 2 | — | 216 Iluminação 3 (deck park) | 0 · lamp · SW STB_ILUMINACAO_03<br>0 · presence_sensor · SW STB_ILUMINACAO_03_AUTOMATICO |
| 435 | 148 | 249 | outlet | SW STB_FANCOIL_14 | 2 | — | 217 Fancoil 14 e 15 | 0 · lamp · SW STB_FANCOIL_14<br>0 · presence_sensor · SW STB_FANCOIL_14_AUTOMATICO<br>1 · lamp · SW STB_FANCOIL_14_S2 |
| 436 | 1 | 248 | outlet | SW STB_FANCOIL_15 | 2 | — | 217 Fancoil 14 e 15 | 0 · lamp · SW STB_FANCOIL_15<br>0 · presence_sensor · SW STB_FANCOIL_15_AUTOMATICO<br>1 · lamp · SW STB_FANCOIL_15_S2 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | MQTT Sync - 8324c829-1bc9-4ab8-9bcb-2793ee0f436a | 2 |
| 2 | QI 40 | 3 |
| 3 | QIE-20 | 4 |
| 4 | STB01001 | 5, 6 |
| 5 | STB01010 | 7, 8 |
| 6 | STB01012 | 9 |
| 7 | STB01013 | 10 |
| 8 | STB01015 | 11 |
| 9 | STB01016 | 12, 13 |
| 10 | STB01018 | 14 |
| 11 | STB01019 | 15 |
| 12 | STB01020 | 16, 17 |
| 13 | STB01021 | 18 |
| 14 | STB01022 | 19 |
| 15 | STB01024 | 20 |
| 16 | STB01025 | 21 |
| 17 | STB01026 | 22 |
| 18 | STB01027 | 23 |
| 19 | STB01028 | 24 |
| 20 | STB01029 | 25 |
| 21 | STB01031 | 26 |
| 22 | STB01032 | 27 |
| 23 | STB01038 | 28 |
| 24 | STB01040 | 29 |
| 25 | STB01041 | 30 |
| 26 | STB01043 | 31, 32 |
| 27 | STB01047 | 33 |
| 28 | STB01048 | 34 |
| 29 | STB01049 | 35 |
| 30 | STB01050 | 36, 37 |
| 31 | STB01051 | 38 |
| 32 | STB01053 | 39 |
| 33 | STB01054 | 40 |
| 34 | STB01055 | 41, 42 |
| 35 | STB01056 | 43, 44 |
| 36 | STB01057 | 47, 48 |
| 37 | STB01059 | 49 |
| 38 | STB01060 | 50 |
| 39 | STB01062 | 51 |
| 40 | STB01063 | 52 |
| 41 | STB01064 | 53 |
| 42 | STB01065 | 54 |
| 43 | STB01066 | 55 |
| 44 | STB01067 | 56 |
| 45 | STB01068 | 57, 58 |
| 46 | STB01069 | 61 |
| 47 | STB01070 | 62, 63 |
| 48 | STB01071 | 64, 65 |
| 49 | STB01074 | 66, 67 |
| 50 | STB01075 | 68, 69 |
| 51 | STB01077 | 75, 76 |
| 52 | STB01078 | 77 |
| 53 | STB01079 | 78, 79 |
| 54 | STB01081 | 80, 81 |
| 55 | STB01082 | 82, 83 |
| 56 | STB01083 | 86, 87 |
| 57 | STB01084 | 88, 89 |
| 58 | STB01085 | 90, 91 |
| 59 | STB01086 | 92, 93 |
| 60 | STB01088 | 94, 95 |
| 61 | STB01089 | 96, 97 |
| 62 | STB01091 | 98, 99 |
| 63 | STB01093 | 100, 101 |
| 64 | STB01095 | 102, 103 |
| 65 | STB01096 | 104, 105 |
| 66 | STB01097 | 106 |
| 67 | STB01098 | 107 |
| 68 | STB01101 | 108 |
| 69 | STB01102 | 109 |
| 70 | STB01103 | 110 |
| 71 | STB01106 | 111 |
| 72 | STB01108 | 112 |
| 73 | STB01109 | 113 |
| 74 | STB01110 | 114 |
| 75 | STB01111 | 115 |
| 76 | STB01112 | 116 |
| 77 | STB01114 | 117, 118 |
| 78 | STB01115 | 119 |
| 79 | STB01116 | 120 |
| 80 | STB01117 | 121, 122 |
| 81 | STB01118 | 123 |
| 82 | STB01119 | 124 |
| 83 | STB01120 | 125 |
| 84 | STB01121 | 126, 127 |
| 85 | STB01124 | 128 |
| 86 | STB01127 | 129 |
| 87 | STB01128 | 130 |
| 88 | STB01129 | 131 |
| 89 | STB01130 | 132 |
| 90 | STB01132 | 133 |
| 91 | STB01133 | 134, 135 |
| 92 | STB01134 | 136 |
| 93 | STB01135 | 137 |
| 94 | STB01136 | 138 |
| 95 | STB01137 | 140 |
| 96 | STB01138 | 141 |
| 97 | STB01139 | 142 |
| 98 | STB01140 | 143 |
| 99 | STB01141 | 144 |
| 100 | STB01142 | 145 |
| 101 | STB01143 | 146 |
| 102 | STB01144 | 147 |
| 103 | STB01145 | 148, 149 |
| 104 | STB01148 | 150 |
| 105 | STB01150 | 151 |
| 106 | STB01151 | 152 |
| 107 | STB01152 | 153 |
| 108 | STB01153 | 154 |
| 109 | STB01154 | 155 |
| 110 | STB01156 | 156 |
| 111 | STB01157 | 157 |
| 112 | STB01158 | 158 |
| 113 | STB01159 | 159 |
| 114 | STB01160 | 160 |
| 115 | STB01161 | 161 |
| 116 | STB01163 | 162 |
| 117 | STB01169 | 163 |
| 118 | STB01170 | 164 |
| 119 | STB01171 | 165 |
| 120 | STB01172 | 166 |
| 121 | STB01173 | 167 |
| 122 | STB01175 | 168 |
| 123 | STB01177 | 169 |
| 124 | STB01178 | 170 |
| 125 | STB01180 | 171 |
| 126 | STB01182 | 172 |
| 127 | STB01183 | 173 |
| 128 | STB01184 | 174 |
| 129 | STB01185 | 175, 176 |
| 130 | STB01186 | 177 |
| 131 | STB01187 | 178 |
| 132 | STB01188 | 179 |
| 133 | STB01189 | 180, 181 |
| 134 | STB01191 | 182 |
| 135 | STB01193 | 183 |
| 136 | STB01194 | 184 |
| 137 | STB01195 | 185 |
| 138 | STB01196 | 186 |
| 139 | STB01197 | 187 |
| 140 | STB01198 | 188 |
| 141 | STB01200 | 189 |
| 142 | STB01202 | 190 |
| 143 | STB01203 | 191 |
| 144 | STB01205 | 192 |
| 145 | STB01206 | 193, 194 |
| 146 | STB01207 | 195 |
| 147 | STB01209 | 196 |
| 148 | STB01210 | 197, 198 |
| 149 | STB01211 | 199 |
| 150 | STB01212 | 200 |
| 151 | STB01214 | 201 |
| 152 | STB01215 | 202 |
| 153 | STB01218 | 203 |
| 154 | STB01219 | 204 |
| 155 | STB01220 | 205 |
| 156 | STB01222 | 206 |
| 157 | STB01223 | 207, 208 |
| 158 | STB01224 | 209 |
| 159 | STB01225 | 210 |
| 160 | STB01226 | 211 |
| 161 | STB01230 | 212, 213 |
| 162 | STB01231 | 214 |
| 163 | STB01232 | 215 |
| 164 | STB01234 | 216 |
| 165 | STB01239 | 217 |
| 166 | STB02001 | 218, 219 |
| 167 | STB02004 | 220 |
| 168 | STB02007 | 221, 222 |
| 169 | STB1056A | 45, 46 |
| 170 | STB1068A | 59, 60 |
| 171 | STB1076A | 70, 71 |
| 172 | STB1076B | 72, 73 |
| 173 | STB1076C | 74 |
| 174 | STB1082A | 84, 85 |
| 175 | STB1136A | 139 |
| 176 | STBLE102 | 223, 224 |
| 177 | STBQF002 | 225, 226 |
| 178 | STBQF108 | 228 |
| 179 | STBQF109 | 229 |
| 180 | STBQF119 | 230 |
| 181 | STBQF15A | 227 |
| 182 | STBQFLE1 | 231, 232 |
| 183 | STBQP002 | 233 |
| 184 | STBQP111 | 234, 235 |
| 185 | Qi 03 | ⚠ vazio |
| 186 | ASSET_STB_AR_CONDICIONADO | 266, 267, 268, 269, 270, 271, 272, 273, 274, 275, 276, 277, 278, 279, 280, 318 |
| 187 | ASSET_STB_BOMBA | 293, 294, 295, 296, 297, 298, 299, 300, 301, 302, 303, 304, 305 |
| 188 | ASSET_STB_ELEVADOR | 306, 307, 308, 309 |
| 189 | ASSET_STB_ENTRADA_ENERGIA | 319, 320 |
| 190 | ASSET_STB_ENTRADA_HIDR | 311, 314 |
| 191 | ASSET_STB_GERADOR | 290, 291, 292 |
| 192 | ASSET_STB_RESERVATORIO | 281, 282 |
| 193 | ASSET_STB_TRANSFORMADOR | 283, 284, 285, 286, 287, 288, 289 |
| 194 | RESERVA | 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255, 256, 257, 258, 259, 260, 261, 262, 263, 264, 265, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336, 337, 338, 339, 340, 349 |
| 195 | SEM_LUC_T_GAMES | 321 |
| 196 | STB_BANHEIROS | 315, 316, 317 |
| 197 | STB_POCO_01 | 313 |
| 198 | STB_POCO_02 | 312 |
| 199 | STB_POCO_03 | 310 |
| 200 | STB_QI03 | 322 |
| 201 | ASSET_STB_DEVICES_MANUAIS | 323, 324, 325, 341 |
| 202 | Repetidores | ⚠ vazio |
| 203 | Automacao Francoiu 3 | 268, 342 |
| 204 | Automação Francoiu 2 | 267, 343 |
| 205 | Iluminação 1 (fraudario) | 344 |
| 206 | Iluminação 2 (Estacinamento Renner / kfc) | 345 |
| 207 | Automação Fancoil 11 | 346 |
| 208 | Fancoil 9 e 10 | 347, 348 |
| 209 | Fancoil 12 | 350 |
| 210 | Fancoil 7 | 351 |
| 211 | ASSET_STB_REPETIDORES | 401, 402, 403, 404, 405, 406, 407, 408, 409, 410, 411, 412, 413, 414, 415, 416, 417, 418, 419, 420, 421, 422, 423, 424, 425, 426, 427, 428, 429, 430 |
| 212 | Fancoil 5 | 431 |
| 213 | Fancoil 6 | 432 |
| 214 | Fancoil 8 | 433 |
| 216 | Iluminação 3 (deck park) | 434 |
| 217 | Fancoil 14 e 15 | 435, 436 |

## RFIR devices

| id | type | category | name | output | slave | cmd ON | cmd OFF |
|---:|---|---|---|---|---|---|---|
| 1 | ir | ac | AC STB_RESERVA_01 | both | 326 RM STB_RESERVA_01 | — | — |
| 2 | ir | ac | AC STB_RESERVA_02 | both | 327 RM STB_RESERVA_02 | — | — |
| 3 | ir | ac | AC STB_RESERVA_03 | both | 328 RM STB_RESERVA_03 | — | — |
| 4 | ir | ac | AC STB_RESERVA_04 | both | 329 RM STB_RESERVA_04 | — | — |
| 5 | ir | ac | AC STB_RESERVA_05 | both | 330 RM STB_RESERVA_05 | — | — |
| 6 | ir | ac | AC STB_RESERVA_06 | both | 331 RM STB_RESERVA_06 | — | — |
| 7 | ir | ac | AC STB_RESERVA_07 | both | 332 RM STB_RESERVA_07 | — | — |
| 8 | ir | ac | AC STB_RESERVA_08 | both | 333 RM STB_RESERVA_08 | — | — |
| 9 | ir | ac | AC STB_RESERVA_09 | both | 334 RM STB_RESERVA_09 | — | — |
| 10 | ir | ac | AC STB_RESERVA_10 | both | 335 RM STB_RESERVA_10 | — | — |
| 11 | ir | ac | AC STB_RESERVA_11 | both | 336 RM STB_RESERVA_11 | — | — |
| 12 | ir | ac | AC STB_RESERVA_12 | both | 337 RM STB_RESERVA_12 | — | — |
| 13 | ir | ac | AC STB_RESERVA_13 | both | 338 RM STB_RESERVA_13 | — | — |
| 14 | ir | ac | AC STB_RESERVA_14 | both | 339 RM STB_RESERVA_14 | — | — |
| 15 | ir | ac | AC STB_RESERVA_15 | both | 340 RM STB_RESERVA_15 | — | — |

## RFIR remotes → buttons

| id | name | rfir_device | buttons (nome · command_id) |
|---:|---|---:|---|
| 1 | Controle  - AC STB_RESERVA_01 | 1 | ⚠ sem botões |
| 2 | Controle  - AC STB_RESERVA_02 | 2 | ⚠ sem botões |
| 3 | Controle  - AC STB_RESERVA_03 | 3 | ⚠ sem botões |
| 4 | Controle  - AC STB_RESERVA_04 | 4 | ⚠ sem botões |
| 5 | Controle  - AC STB_RESERVA_05 | 5 | ⚠ sem botões |
| 6 | Controle  - AC STB_RESERVA_06 | 6 | ⚠ sem botões |
| 7 | Controle  - AC STB_RESERVA_07 | 7 | ⚠ sem botões |
| 8 | Controle  - AC STB_RESERVA_08 | 8 | ⚠ sem botões |
| 9 | Controle  - AC STB_RESERVA_09 | 9 | ⚠ sem botões |
| 10 | Controle  - AC STB_RESERVA_10 | 10 | ⚠ sem botões |
| 11 | Controle  - AC STB_RESERVA_11 | 11 | ⚠ sem botões |
| 12 | Controle  - AC STB_RESERVA_12 | 12 | ⚠ sem botões |
| 13 | Controle  - AC STB_RESERVA_13 | 13 | ⚠ sem botões |
| 14 | Controle  - AC STB_RESERVA_14 | 14 | ⚠ sem botões |
| 15 | Controle  - AC STB_RESERVA_15 | 15 | ⚠ sem botões |
