# Slaves Map — Central Ananindeua Entrada de Energia - 2026-11-16 (Sá Cavalcante)

> Central: **Central Ananindeua Entrada de Energia - 2026-11-16 (Sá Cavalcante)** · Gateway `6df15587-524a-474a-9076-54174840185b` · Central ID `225.52.22.135` · Frequência `60`
> IPv6: `202:87dc:a0a4:6ee2:89b2:b4e8:e2c3:270b`
> Total slaves: **2** · channels: **1** · ambients: **3** · `ambients_rfir_slaves_rel`: **2** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-12-30 19:58 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `three_phase_sensor` 1 · `outlet` 1

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ✅ `6df15587-524a-474a-9076-54174840185b` |
| `CENTRAL_ID` | ✅ `[225,52,22,135]` |
| `FREQUENCY` | ✅ `60` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ✅ preenchida |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 1 | 248 | 249 | three_phase_sensor | 3F ENTRADA SCMPAC-Entrada Geral x1390 x40.5A x36.25V | 3 | — | 2 `AC-Entrada Geral ` ⚠ espaço | — |
| 2 | 200 | 249 | outlet | MQTT Sync - 6df15587-524a-474a-9076-54174840185b | 1 | — | 3 MQTT Sync - 6df15587-524a-474a-9076-54174840185b | 0 · plug · MQTT Sync - 6df15587-524a-474a-9076-54174840185b |

## Ambients

| id | name | slaves |
|---:|---|---|
| 1 | 3f | ⚠ vazio |
| 2 | `AC-Entrada Geral ` ⚠ espaço | 1 |
| 3 | MQTT Sync - 6df15587-524a-474a-9076-54174840185b | 2 |
