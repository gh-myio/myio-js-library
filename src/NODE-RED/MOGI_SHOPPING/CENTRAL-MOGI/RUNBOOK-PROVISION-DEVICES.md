# Runbook — Mogi Shopping: criar slaves, ambients e channels na central

> **Central:** Central Mogi Shopping - 2026-11-22 (ex-Central Deodoro - 2026-10-22, realocada)
> IPv6 `201:92b:2197:6dcc:9167:4be7:b2aa:896f` · uuid / gateway `da4f38b5-06e6-4f86-8705-c1e23f2639f9`
> Central ID `141.5.106.155` · Frequência `99` · banco `hubot`
> **Customer TB:** Mogi Shopping `efe8a5e0-e6d5-11f1-89ae-0bcdb67935cc` (165 devices: 163 medidores + "Central Mogi Shopping" + "MQTT Sync - da4f38b5-…")

Mesmo caminho das outras centrais novas (Campinas G0 Novo, Taboão). O cadastro da central é feito com a
função `provision_central()` v5.7, que já está instalada nesta central desde 2026-11-22 (manual §2.2, Mogi).

## 0. Estado atual — ✅ JÁ PROVISIONADA (dump de 2026-11-30 18:21 UTC)

> O dump `dump-cadastro.py` de 2026-11-30 ([`slaves-map.md`](slaves-map.md), `slaves.json` e o resto) mostra que
> **os 163 medidores já foram criados em 2026-11-23 02:33 UTC**. Eles batem 163/163 com o TB em id, endereço,
> nome, tipo (`three_phase_sensor`, 0 channels) e ambient. O `05-provision-devices-mogi.sql` foi regerado
> igual ao banco: rodar de novo é no-op (`slaves_reused 163`). **Não precisa rodar.** Este runbook fica como
> referência para reprovisionar ou para centrais irmãs.

| Tabela | Linhas | Observação |
|---|---:|---|
| slaves | 166 | 1 MQTT Sync (`outlet`, addr 200/249) + 163 do TB (ids 3..165) + **2 fora do TB** |
| channels | 1 | só o `plug` do MQTT Sync; os trifásicos ficam com 0, como esperado |
| ambients | 150 | 147 do TB + MQTT Sync + 2 dos slaves fora do TB |
| ambients_rfir_slaves_rel | 166 | 1 ambient por slave, nenhum órfão |
| rfir_* | 0 | |

**Regra de nome do ambient gravada na central:** asset pai do TB **sem a sigla `HBSMG_`** para as lojas
(`HBSMG_L113` vira `L113`, `HBSMG_SEM_LUC_MR_JONES` vira `SEM_LUC_MR_JONES`). Os `ASSET_HBSMG_*` ficam
inteiros (`ASSET_HBSMG_AR_CONDICIONADO`). O payload segue a mesma regra. Se usar o nome do asset com a sigla,
o `provision_central` cria ambients novos e pendura cada slave em dois ambients. **Não faça isso.**

**⚠️ 2 slaves sem device no TB do Mogi** (criados em 2026-11-29 15:32 UTC):

| id | addr | name | ambient |
|---:|---|---|---|
| 174 | 174/248 | `3F GSC_ENTRADA_GERAL` | `GSC_ENTRADA_GERAL` |
| 175 | 175/248 | `3F GSC_CAG_ENTRADA` | `GSC_CAG_ENTRADA` |

A sigla `GSC` não é a do Mogi (`HBSMG`), e o endereço segue outra regra (`addr_low = id`, não `id − 2`).
Confirme com quem cadastrou se eles são do Mogi, e então crie os devices no TB/GCDR/Ingestion, ou se
foram cadastrados na central errada. Nesse segundo caso, remova-os com `remove[]` depois de um backup.

Histórico:
- **2026-11-22:** a central foi limpa com `clear_all_data_central()` (cadastro da Deodoro salvo em `SUPERVIA/DEODORO/BKP-CADASTRO-2026-11-22/`), o MQTT Sync foi recriado (slave #1, `addr 200/249`), o `provision_central` 5.7 foi instalado e o `environment` ficou com `CENTRAL_ID = 141.5.106.155` e `FREQUENCY = 99`.
- **2026-11-23 02:33 UTC:** os 163 medidores foram provisionados.
- **2026-11-29 15:32 UTC:** entraram os slaves 174 e 175 (`GSC_*`).
- **2026-11-30:** gravado o `CENTRAL_UUID` no `environment` (`mqtt-sync/06-set-central-uuid-environment.sql`).
- **2026-11-30 19:28 UTC:** foram criados 4 repetidores no ambient `REPETIDORES` com `data-ingestion-prod.git/logs/mogi/central-add-repetidores-176-179.sql`: 176 e 177 `3F HBSMG_REPETIDOR_01/02` (three_phase_sensor) e 178 e 179 `SW HBSMG_REPETIDOR_03/04` (outlet, ch0 Fonte + ch1 flow). A central passou a ter 170 slaves. O backup ficou em `/tmp/backup-cadastro-20261130-192824-pre-repetidores.sql`, na central. Os JSONs desta pasta são do dump das 18:21 UTC, anterior aos repetidores.

## 1. Fonte dos dados — ThingsBoard (somente leitura)

Os 163 devices do customer Mogi Shopping no TB já têm tudo o que a central precisa.

**Atributos SERVER_SCOPE:**
- `slaveId`, `addrLow`, `addrHigh` e `centralId`;
- `ingestionId`/`ingestionGatewayId` e `gcdr*` (vieram do Upsell/GCDR Sync).

**Conferência feita em 2026-11-30:**

| Checagem | Resultado |
|---|---|
| `centralId` | 163/163 = `da4f38b5-…` (uma central só) |
| `slaveId` | 3..165, contíguo, sem duplicado |
| endereço | `addrLow = slaveId − 2`, `addrHigh = 248` em 163/163, sem duplicado, sem colisão com o MQTT Sync (200/249) |
| asset pai | 1 por device (relação `Contains`) → vira o **ambient** |
| tipos TB | `3F_MEDIDOR` 147 · `MOTOR` 11 · `ENTRADA` 2 · `TRANSFORMADOR` 1 · `ESCADA_ROLANTE` 1 · `ELEVADOR` 1, todos trifásicos (`3F …`) |

**Arquivos gerados a partir dessa leitura:**

| Arquivo | Conteúdo |
|---|---|
| [`provision/devices-tb-2026-11-30.json`](provision/devices-tb-2026-11-30.json) | snapshot do TB: slave_id, endereço, tipo TB, nome, ambient |
| [`provision/payload-provision-central.json`](provision/payload-provision-central.json) | payload do `provision_central` (legível) |
| [`provision/slaves-map.planned.md`](provision/slaves-map.planned.md) | tabela do que vai ser criado |
| [`mqtt-sync/05-provision-devices-mogi.sql`](mqtt-sync/05-provision-devices-mogi.sql) | o script para rodar na central (payload embutido, transação e conferências) |

**Mapeamento TB → central:**

| Central | Origem |
|---|---|
| `slaves.id` | `slaveId` (explícito no payload: `slave_id`) |
| `slaves.name` | nome do device no TB (ex.: `3F HBSMG_L113`, `3F MOTR. HBSMGAC01_AR_01`) |
| `slaves.type` | `three_phase_sensor` (todos) |
| `addr_low` / `addr_high` | `addrLow` / `addrHigh` |
| `slaves.version` | `6.0.0` (`payload.version`) |
| channels | **nenhuma row** e `slaves.channels = 0` (regra v5.4: trifásico não tem canal de I/O; mesmo resultado do fix 05 do Taboão) |
| ambient | asset pai no TB **sem a sigla `HBSMG_`** (`hierarchyPath`; ver §0). São 147 ambients; os que agrupam mais de um slave são `ASSET_HBSMG_AR_CONDICIONADO` (7), `ASSET_HBSMG_ILUMINACAO` (5), `ASSET_HBSMG_BOMBA` (3), `ASSET_HBSMG_ENTRADA_ENERGIA` (2), `L8/9` (2), `Q106` (2) e `Q119` (2) |
| clamp (TC) | **não vai** (TC desconhecido); ver §6 |

### 1.1 Regerar (se o cadastro no TB mudar)

Leia de novo no TB os mesmos campos: `deviceInfos` do customer, os atributos SERVER_SCOPE `slaveId`/`addrLow`/`addrHigh`/`centralId` e o asset pai via `/api/relations/info?toId=<device>`. Atualize `provision/devices-tb-<data>.json` e gere o payload e o `05-…sql` a partir dele, revalidando as regras da tabela acima (ids contíguos, endereços únicos, um asset pai por device). Nunca edite só o payload dentro do `05-…sql`, porque aí o snapshot e o script divergem.

## 2. Pré-checagem na central

Pela healthchecks box, entrar via SSH na central (`root@[201:92b:2197:6dcc:9167:4be7:b2aa:896f]`).

```bash
# versão da função (esperado: 5.7)
psql -U hubot -h /var/run/postgresql -At -c "SELECT provision_central('{}'::jsonb)->>'version';"

# estado atual (central vazia: só o MQTT Sync — id 1, addr 200/249; hoje: 166, ver §0)
psql -U hubot -h /var/run/postgresql -c "SELECT id, type, addr_low, addr_high, channels, name FROM slaves ORDER BY id;"

# environment (esperado: CENTRAL_ID 141.5.106.155, FREQUENCY 99, CENTRAL_UUID da4f38b5-…)
psql -U hubot -h /var/run/postgresql -c "SELECT key, value FROM environment WHERE key IN ('CENTRAL_ID','FREQUENCY','CENTRAL_UUID') ORDER BY key;"
```

**Pare aqui se:**
- a versão do `provision_central` for menor que 5.7. Nesse caso reinstale com `mqtt-sync/run-new-provision.txt`.
- já existir algum slave com id entre 3 e 165 **com nome ou endereço diferente** do payload. O provision usaria o slave existente e só renomearia, sem corrigir o endereço. Se nome, endereço e ambient forem iguais (caso de hoje, §0), rodar é no-op.

## 3. Backup (manual §9.4)

```bash
pg_dump -U hubot --clean --if-exists \
  -t slaves -t channels -t ambients -t ambients_rfir_slaves_rel \
  > /tmp/backup-cadastro-$(date +%Y%m%d-%H%M%S).sql
ls -lh /tmp/backup-cadastro-*.sql
```

## 4. Provisionar

Copie `mqtt-sync/05-provision-devices-mogi.sql` para a central pelo mesmo acesso usado no SSH (jump da healthchecks). O comando abaixo é um exemplo, ajuste ao seu acesso:

```bash
scp -J ubuntu@healthchecks.myio-bas.com \
  src/NODE-RED/MOGI_SHOPPING/CENTRAL-MOGI/mqtt-sync/05-provision-devices-mogi.sql \
  root@\[201:92b:2197:6dcc:9167:4be7:b2aa:896f\]:/tmp/
```

Na central:

```bash
psql -U hubot -h /var/run/postgresql -v ON_ERROR_STOP=1 -f /tmp/05-provision-devices-mogi.sql
```

O script roda tudo numa transação: `BEGIN`, depois `provision_central(...)`, depois 3 conferências e por fim `COMMIT`. Para um ensaio sem gravar nada, troque o `COMMIT;` final por `ROLLBACK;` antes de rodar.

**Resultado esperado do `provision_central`:**

| Campo | Esperado |
|---|---|
| `version` | `5.7` |
| `slaves_created` | **163** |
| `ambients_created` | **147** |
| `channels_created` | **0** |
| `errors` | `[]` |

**Conferências esperadas:**

1. `three_phase_sensor | 0 | 163 | 0`, mais a linha do MQTT Sync (`outlet` ou o tipo que ele já tinha, com `1` slave).
2. `min/max id = 3/165`, `addr_low 1..163`, `addr_high 248/248`, `count = 163`.
3. Nenhuma linha, ou seja, nenhum slave sem ambient.

O script é idempotente. Rodar de novo dá `slaves_reused = 163` e `ambients_reused = 147`, sem criar nada.

## 5. Pós-provisionamento

1. **Recarregar a central:** `systemctl restart myio-api.service` (manual §6.1). Isso faz o Node-RED, a API e o erlradio enxergarem os slaves novos.
2. **Conferir a API:** `GET /api/state` deve listar os 163 slaves com `"channels": []`. Lembre que a `CENTRAL_API_KEY` vai no header `X-API-Key`, e o valor dela **nunca** é colado em ticket nem em log.
3. **Leituras chegando:** em 15 a 30 min os devices do TB devem receber telemetria (`ingestionGatewayId` = uuid da central). Os slaves sem leitura são candidatos a endereço errado em campo.
4. **Snapshot do cadastro real** (`GLOBAL_INFO/runbook-dump-cadastro-central.md`):

   ```powershell
   python -I src\NODE-RED\GLOBAL_INFO\dump-cadastro.py `
     --host 201:92b:2197:6dcc:9167:4be7:b2aa:896f `
     --name "Central Mogi Shopping - 2026-11-22 (Mogi Shopping)" `
     --gateway da4f38b5-06e6-4f86-8705-c1e23f2639f9 `
     --central-id 141.5.106.155 `
     --freq 99 `
     --out src\NODE-RED\MOGI_SHOPPING\CENTRAL-MOGI
   ```

   O `slaves-map.md` gerado tem que bater com `provision/slaves-map.planned.md`.
5. **Manual:** em `manual-centrais-linix-orangepi.md`, seção Mogi, troque o "Pendente: provisionar os devices do Mogi" pela data e pelo resultado.
6. **Copiar o backup de `/tmp`** para fora da central (§9.4), porque `/tmp` some no reboot.

## 6. Depois / pendências

- **Clamp (TC):** sem `clamp_type`, a agregação horária usa 50 A como teto anti-outlier e pode cortar picos de cargas grandes (ENTRADA, TRAFO, MOTOR). Quando o TC de cada medidor for levantado, ajuste só o clamp, sem recriar nada:
  ```json
  {"rename":[{"slave_id":25,"clamp_type":4},{"slave_id":9,"clamp_type":4}]}
  ```
  (`0=50A 1=100A 2=400A 3=1000A 4=2000A 5=1600A 6=1000A`)
- **Slaves 174/175 `GSC_*`:** confirmar a origem (ver §0).
- **Nomes com sufixo `_2`** (`HBSMG_L8/9_2`, `HBSMG_Q106_2`, `HBSMG_Q119_2`) são o segundo medidor da mesma loja e dividem o ambient com o primeiro (`L8/9`, `Q106`, `Q119`), o que é esperado.
- **`HBSMG_L8/9`:** a `/` vai no nome do slave e no do ambient (`L8/9`). A central aceita (é texto livre), mas vale confirmar se algum relatório usa o nome como arquivo.
- **Água / temperatura:** o customer não tem hidrômetros nem termostatos no TB hoje. Se entrarem, eles são `outlet` com `channels[]` explícitos no payload (ver o padrão `HIDR.` do Taboão: ch0 `presence_sensor` "Fonte" e ch1 `flow_sensor` `HIDR. … x10`).

## 7. Rollback

```bash
psql -U hubot -f /tmp/backup-cadastro-<timestamp>.sql
systemctl restart myio-api.service
```

Alternativa: remover só os slaves provisionados (3 a 165) com o `remove[]` do `provision_central`, e os ambients que ficarem vazios com `cleanup_ambients[]`. Confira o formato exato desses arrays no cabeçalho de `mqtt-sync/01-provision-central-v5.sql` antes de usar.
