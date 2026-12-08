# Runbook: Campinas Subestação Principal, recarregar os slaves e criar os devices faltantes no ThingsBoard

> **Central:** Campinas Shopping — Subestação Principal (Argo Plan)
> IPv6 `202:7cde:b52f:7210:12a5:91d6:1fe5:4d6e` · uuid / gateway `c248c77f-da23-4247-a06b-cf371a82f4d9`
> Central ID `13.14.15.20` · Frequência `97` · banco `hubot`
> **Customer TB:** Campinas Shopping (`dd0ca0b0-…` é o painel v5.2.0)
> Lista dos slaves sem device no TB: [`devices-sem-tb-2026-12-02.md`](devices-sem-tb-2026-12-02.md)

## 0. Situação em 2026-12-02 (somente leitura)

| Onde | Estado |
|---|---|
| Central (`slaves.json`, dump de 2026-12-01 12:35 UTC) | 239 slaves. Os 229 novos (49..279) foram criados em 2026-11-30 23:27 UTC |
| GCDR / Ingestion | 229 devices criados pela API (`data-ingestion-prod.git/logs/campinas/*RESULTADO-API_2026-12-01.json`) |
| ThingsBoard | **132** dos 229 têm device com `centralId = c248c77f…` e o `slaveId` certo. **97 faltam** (95 não existem com nenhum nome) |

**Quais faltam:** 95 são `outlet` (hidrômetros `HIDR.`, SCDs de nível, `SW`), mais 1 `infrared` e 1 `three_phase_sensor`. Por origem: 59 da Hidrômetros G0 (Data API), 16 da Hidrômetros G1/G2, 13 da G1/G2 e 9 da G0 Nova.

**Como o device nasce no TB.** O flow do Node-RED (embarcado no `myio-api.service`) monta a lista `devices` a partir do banco. Depois, o `attributesSync` publica em `v1/gateway/attributes` (`centralId`, `slaveId`, `deviceType`) com o nome do device **sem o multiplicador** (por exemplo, `HIDR. SCP00480 x1` vira `HIDR. SCP00480`). O TB cria o device na primeira mensagem do gateway. Se o slave não entrar na lista `devices`, porque o flow não foi recarregado depois do provisionamento ou o MQTT Sync está `disable`, o device nunca nasce.

**O que se sabe.** Os 132 que existem no TB foram criados pela própria central logo depois do provisionamento: 129 deles entre 23h e 0h UTC de 30/11, com perfil `default` e com `lastActivityTime`. Dos que existem, 105 são trifásicos. Dos que faltam, 95 são `outlet` com canais de sensor (hidrômetro: presença + vazão; nível SCD).

**Hipótese principal:** o device só nasce no TB quando a central recebe a primeira leitura daquele slave. Os hidrômetros e os SCDs ainda não falaram com a central nova: continuam pareados às centrais antigas, o endereço novo não foi aplicado em campo, ou eles só enviam quando há pulso.

**Hipótese alternativa:** o flow não recarregou a lista depois do provisionamento, e um restart do `myio-api.service` resolve. É menos provável, porque os 132 nasceram depois do provisionamento.

O §2 diferencia as duas: veja se os slaves 99..279 têm leitura no `/api/state` e no `journalctl`.

## 1. Acesso

Mesmo caminho de toda a frota (`GLOBAL_INFO/runbook-dump-cadastro-central.md` §1):

```
sua máquina ──(~/.ssh/id_ed25519 via ssh-agent)──▶ ubuntu@healthchecks.myio-bas.com
            ──(cd restarter; ssh -i id_rsa)──────▶ root@202:7cde:b52f:7210:12a5:91d6:1fe5:4d6e
```

```bash
ssh ubuntu@healthchecks.myio-bas.com
cd restarter
ping6 -c 3 202:7cde:b52f:7210:12a5:91d6:1fe5:4d6e      # tem que responder
ssh -i id_rsa root@202:7cde:b52f:7210:12a5:91d6:1fe5:4d6e
```

A `id_rsa` da frota fica **só no box** e não deve ser copiada para fora. Se a porta 22 der timeout, a central está fora do Yggdrasil (ver o troubleshooting do runbook de dump).

## 2. Pré-checagem na central (somente leitura)

```bash
PSQL="psql -U hubot -h /var/run/postgresql"

# 2.1 Serviços e desde quando estão de pé (se o start for anterior a 2026-11-30 23:27 UTC, a hipótese do §0 se confirma)
systemctl status myio.service myio-api.service --no-pager | grep -E 'Active|Loaded'

# 2.2 Cadastro: 239 slaves, 229 entre 49 e 279
$PSQL -At -c "SELECT count(*), count(*) FILTER (WHERE id BETWEEN 49 AND 279), min(created_at), max(created_at) FROM slaves;"

# 2.3 Identidade (esperado: CENTRAL_UUID c248c77f…, CENTRAL_ID 13.14.15.20, FREQUENCY 97). NÃO selecionar as chaves *_API_KEY
$PSQL -c "SELECT key, value FROM environment WHERE key IN ('CENTRAL_UUID','CENTRAL_ID','FREQUENCY') ORDER BY key;"

# 2.4 MQTT Sync tem que estar 'enable'
$PSQL -At -c "SELECT get_mqtt_sync_status();"

# 2.5 Amostra de 3 faltantes (hidrômetro, SCD e o three_phase), para conferir canais
$PSQL -c "SELECT s.id, s.type, s.addr_low, s.addr_high, s.name, c.channel, c.type AS ch_type, c.name AS ch_name
          FROM slaves s LEFT JOIN channels c ON c.slave_id = s.id WHERE s.id IN (99,101,106) ORDER BY s.id, c.channel;"
```

**Pare aqui se:**
- o `get_mqtt_sync_status()` devolver `disable`. Não reinicie: primeiro descubra quem desligou e por quê. A função para religar é `set_mqtt_sync_status('enable')` (ver `mqtt-sync/04-set_mqtt_sync_status.sql`), mas só com o OK do Rodrigo;
- a contagem do 2.2 não bater (239 / 229). Nesse caso, refaça o dump (§5.3) e reconcilie antes.

## 3. Backup (antes de qualquer restart)

Nada é gravado no banco neste runbook, mas guarde o estado:

```bash
pg_dump -U hubot -h /var/run/postgresql --clean --if-exists \
  -t slaves -t channels -t ambients -t ambients_rfir_slaves_rel -t environment \
  > /tmp/backup-cadastro-$(date +%Y%m%d-%H%M%S)-pre-reload.sql
ls -lh /tmp/backup-cadastro-*-pre-reload.sql
```

O arquivo tem o `environment` com as chaves da API. **Não copie esse arquivo para ticket ou chat.** Se precisar tirá-lo da central, use `scp` para uma pasta privada.

## 4. Recarregar (exige OK do Rodrigo: é uma central de produção)

```bash
# 4.1 Recarregar Node-RED + REST API (o flow relê os slaves do banco)
systemctl restart myio-api.service
sleep 20
systemctl is-active myio-api.service          # active

# 4.2 Só se as leituras de rádio dos slaves novos não chegarem em ~30 min (o erlradio lê o cadastro no start)
# systemctl restart myio.service

# 4.3 Acompanhar o log do flow
journalctl -u myio-api.service -f --since "5 min ago"     # Ctrl+C para sair
```

**O que esperar:** em até 10 a 15 min (o inject que monta a lista roda no start e a cada 600 s), o TB deve receber `v1/gateway/attributes` para os 229 nomes, e os 97 devices faltantes devem nascer no customer Campinas Shopping.

**Se depois de 15 min nada nascer:** chame `GET /api/state` **dentro da central** (`curl -s http://localhost:8080/api/state`). Se a `CENTRAL_API_KEY` estiver preenchida, a chamada precisa do header `X-API-Key`. Leia a chave no banco sem imprimir o valor e nunca a cole em log nem em ticket. Confira se os slaves 99..279 aparecem e veja no log se o `attributesSync` publicou.

## 5. Conferência pós-recarga

### 5.1 No TB (somente leitura)
Repita a leitura da simulação (scratchpad `campinas/newdevs.js` → `dryrun.py`) e confira:
- 229 devices com `centralId = c248c77f…`, com `slaveId` de 49 a 279 sem buracos;
- 0 linhas com "novo no TB: 0 device(s)".

### 5.2 Novos devices: ligação TB ↔ GCDR/Ingestion
Um device recém-criado pelo gateway **não tem** `ingestionId` nem `gcdrDeviceId` no SERVER_SCOPE. Esses ids estão em `gcdr-prod_campinas-principal_RESULTADO-API_2026-12-01.json` e devem ser gravados no TB (fluxo do GCDR-Upsell-Setup v2, `src/thingsboard/GCDR-Upsell-Setup/v.2.0.0/controller.js`), **depois** de reconferir a simulação e **com o OK do Rodrigo**.

### 5.3 Novo dump do cadastro (PowerShell, da raiz do repo)
```powershell
python -I src\NODE-RED\GLOBAL_INFO\dump-cadastro.py `
  --host 202:7cde:b52f:7210:12a5:91d6:1fe5:4d6e `
  --name "Campinas Shopping — Subestação Principal (Argo Plan)" `
  --gateway c248c77f-da23-4247-a06b-cf371a82f4d9 `
  --central-id 13.14.15.20 `
  --freq 97 `
  --out src\NODE-RED\CAMPINAS\campinas_shopping_subestac_ao_principal
```
⚠ Ele sobrescreve os JSONs desta pasta (este runbook e o `devices-sem-tb-*.md` não são afetados).

### 5.4 Telemetria
Em 15 a 30 min, os hidrômetros e SCDs devem mostrar leitura no TB. Slave sem leitura é candidato a endereço errado em campo. O RESUMO do presetup já cita 7 SCDs de nível (100–105 e 107) e 3 devices que nunca mandaram telemetria.

## 6. Depois: enrich dos SERVER_SCOPE (de/para)
Com os 229 no TB, rode de novo a simulação do de/para (antigo → novo, cópia de `identifier`, `deviceType`, `deviceProfile`, `floor`, `log_annotations`, limites…). A gravação só acontece com o OK do Rodrigo.

## 7. Rollback
O restart não muda o banco. Se o flow ficar instável:
```bash
systemctl restart myio-api.service
journalctl -u myio-api.service -n 200 --no-pager
```
Se algo tiver sido gravado por engano no cadastro:
```bash
psql -U hubot -h /var/run/postgresql -f /tmp/backup-cadastro-<timestamp>-pre-reload.sql
systemctl restart myio-api.service
```
Os devices criados no TB por engano não são apagados automaticamente. Remova-os à mão, só depois de conferir que não têm telemetria.

## Histórico
| Data | O quê |
|---|---|
| 2026-11-30 23:27 UTC | 229 slaves novos (49..279) provisionados na central |
| 2026-12-01 | GCDR/Ingestion: 180 assets e 229 devices criados pela API |
| 2026-12-02 | Simulação do de/para: 132/229 no TB, 97 faltando (este runbook) |
