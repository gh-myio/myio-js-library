# Slaves Map — Central Shopping Montserrat Entrada (Sá Cavalcante)

> Central: **Central Shopping Montserrat Entrada (Sá Cavalcante)** · Gateway `—` · Central ID `—` · Frequência `—`
> IPv6: `201:bd2c:9720:91d7:9529:4522:6b48:bcf5`
> Total slaves: **2** · channels: **1** · ambients: **2** · `ambients_rfir_slaves_rel`: **2** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-12-30 19:58 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 1 · `outlet` 1

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ✅ `aa87b863-f4fe-491f-8ab3-036871d796d7` |
| `CENTRAL_ID` | ✅ `[188,142,90,232]` |
| `FREQUENCY` | ✅ `30` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ✅ preenchida |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 1 | 121 | 248 | three_phase_sensor | 3F SCMSL1_Geral_Entrada x2580 x30A x90.5v | 3 | — | 1 teste | — |
| 2 | 122 | 249 | outlet | MQTT Sync - aa87b863-f4fe-491f-8ab3-036871d796d7 | 1 | — | 2 MQTT Sync - aa87b863-f4fe-491f-8ab3-036871d796d7 | 0 · plug · MQTT Sync - aa87b863-f4fe-491f-8ab3-036871d796d7 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | teste | 1 |
| 2 | MQTT Sync - aa87b863-f4fe-491f-8ab3-036871d796d7 | 2 |
