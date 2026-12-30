# Slaves Map — Central Moxuara 2.0 - ENTRADA - TRAFO - 2026-07-13

> Central: **Central Moxuara 2.0 - ENTRADA - TRAFO - 2026-07-13** · Gateway `6d7cd66a-c6dd-40df-b40b-e1bad295e424` · Central ID `—` · Frequência `—`
> IPv6: `200:b2d6:a485:7a30:364b:424c:cafa:141c`
> Total slaves: **3** · channels: **1** · ambients: **2** · `ambients_rfir_slaves_rel`: **3** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-12-30 19:57 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 2 · `outlet` 1

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ❌ ausente |
| `CENTRAL_ID` | ✅ `[197,148,52,121]` |
| `FREQUENCY` | ✅ `104` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 1 | 121 | 248 | three_phase_sensor | 3F SCMoxuara_CAGEntrada x1650 x20A x90.5V | 3 | — | 1 Trafos | — |
| 2 | 82 | 248 | three_phase_sensor | 3F SCMOXUARAAC_Trafo_Entrada_L2 x1701 x20A x85.0V | 3 | — | 1 Trafos | — |
| 3 | 83 | 249 | outlet | MQTT Sync - 6d7cd66a-c6dd-40df-b40b-e1bad295e424 | 1 | — | 2 MQTT Sync - 6d7cd66a-c6dd-40df-b40b-e1bad295e424 | 0 · plug · MQTT Sync - 6d7cd66a-c6dd-40df-b40b-e1bad295e424 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | Trafos | 1, 2 |
| 2 | MQTT Sync - 6d7cd66a-c6dd-40df-b40b-e1bad295e424 | 3 |
