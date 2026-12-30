# Slaves Map — Mestre Álvaro — Entrada (Sá Cavalcante)

> Central: **Mestre Álvaro — Entrada (Sá Cavalcante)** · Gateway `e6e9484d-af12-4209-b0aa-510378e01c1e` · Central ID `28.248.84.203` · Frequência `65`
> IPv6: `204:5b68:177a:540d:91c4:143b:d3b7:2ae2`
> Total slaves: **2** · channels: **1** · ambients: **2** · `ambients_rfir_slaves_rel`: **2** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-12-30 19:56 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 1 · `outlet` 1

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ✅ `e6e9484d-af12-4209-b0aa-510378e01c1e` |
| `CENTRAL_ID` | ✅ `[28,248,84,203]` |
| `FREQUENCY` | ✅ `65` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 1 | 33 | 248 | three_phase_sensor | 3F SCMAL2AC Trafo Entrada Shopping x3435 x40A x85.87V | 3 | — | 1 `Medidor Geral De Energia ` ⚠ espaço | — |
| 2 | 34 | 249 | outlet | MQTT Sync - e6e9484d-af12-4209-b0aa-510378e01c1e | 1 | — | 2 MQTT Sync - e6e9484d-af12-4209-b0aa-510378e01c1e | 0 · plug · MQTT Sync - e6e9484d-af12-4209-b0aa-510378e01c1e |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | `Medidor Geral De Energia ` ⚠ espaço | 1 |
| 2 | MQTT Sync - e6e9484d-af12-4209-b0aa-510378e01c1e | 2 |
