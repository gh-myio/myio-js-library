# Slaves Map — Central Shopping Entrada Rio Poty - 2026-12-28 (Sá Cavalcante)

> Central: **Central Shopping Entrada Rio Poty - 2026-12-28 (Sá Cavalcante)** · Gateway `14d74bd7-b35e-4b87-9dc1-6e4a74763790` · Central ID `146.102.220.232` · Frequência `123`
> IPv6: `200:ea61:bd93:6532:7609:5f5c:3c73:972c`
> Total slaves: **2** · channels: **1** · ambients: **3** · `ambients_rfir_slaves_rel`: **2** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-12-30 19:57 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 1 · `outlet` 1

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ✅ `14d74bd7-b35e-4b87-9dc1-6e4a74763790` |
| `CENTRAL_ID` | ✅ `[146,102,220,232]` |
| `FREQUENCY` | ✅ `123` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 2 | 93 | 248 | three_phase_sensor | 3F SCRP Entrada Geral x1490 x40A x37.25V | 3 | — | 1 Teste | — |
| 3 | 94 | 249 | outlet | MQTT Sync - 14d74bd7-b35e-4b87-9dc1-6e4a74763790 | 1 | — | 3 MQTT Sync - 14d74bd7-b35e-4b87-9dc1-6e4a74763790 | 0 · plug · MQTT Sync - 14d74bd7-b35e-4b87-9dc1-6e4a74763790 |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | Teste | 2 |
| 2 | 3F SCRP Entrada Geral x1435 x40A x36.31V | ⚠ vazio |
| 3 | MQTT Sync - 14d74bd7-b35e-4b87-9dc1-6e4a74763790 | 3 |
