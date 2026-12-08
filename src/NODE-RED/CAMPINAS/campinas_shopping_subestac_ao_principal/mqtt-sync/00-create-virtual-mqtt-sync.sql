-- =============================================================================
-- CAMPINAS SHOPPING (ARGO) · SUBESTAÇÃO PRINCIPAL — Produto VIRTUAL "MQTT Sync" (plug)
-- Central: Campinas Shopping — Subestação Principal · CENTRAL_UUID c248c77f-da23-4247-a06b-cf371a82f4d9
-- IPv6 (Yggdrasil): 202:7cde:b52f:7210:12a5:91d6:1fe5:4d6e
-- Central ID / Frequência: [13,14,15,20] / 97
-- Inspirado fielmente em SOUL-MALLS/GOIABEIRAS/mqtt-sync/00-create-virtual-mqtt-sync.sql.
--
-- ⚠️ ORDEM NESTA CENTRAL: rode SÓ DEPOIS do provision dos 238 devices
--    (data-ingestion-prod.git/logs/campinas/central-subestacao-principal_provision_238-devices.sql).
--    O addr_low dinâmico abaixo usa MIN(addr_low)+1: no banco de hoje (9 slaves) daria
--    addr_low 15 / addr_high 249, que é o endereço reservado para o slave 268 do provision
--    → a trava "enderecos livres" do provision abortaria. Depois do provision o valor
--    calculado passa a ser 27 (livre). A guarda no BEGIN abaixo bloqueia a ordem errada.
-- Especializado a partir do template canônico (CENTRAL_PRE_SETUP/mqtt-sync).
-- Banco: hubot (PostgreSQL, na própria central OrangePi)
--
-- ⚠️ Rode a VERIFICAÇÃO PRÉVIA abaixo antes do create — se o banco veio de
--    imagem/backup e o MQTT Sync já existir, é RENAME, não create.
--
-- Objetivo: criar um device "fake" (sem hardware Modbus) que aparece como card
--           PLUG (toggle on/off) no app, agrupado num ambient "MQTT Sync".
--
-- ⚠️ NOME ESPECIALIZADO POR CENTRAL (banco E ThingsBoard):
--   - NESTA central o slave/channel/ambient são criados já com o nome
--     especializado 'MQTT Sync - c248c77f-da23-4247-a06b-cf371a82f4d9'
--     (uuid = CENTRAL_UUID da env do Node-RED desta central).
--   - As functions PG get/set_mqtt_sync_status() usam LIKE 'MQTT Sync%',
--     então funcionam com o nome especializado E com o legado ('MQTT Sync').
--   - No THINGSBOARD o gateway cria o device com o MESMO nome, montado nas
--     functions JS via env.get('CENTRAL_UUID') — ver attributes-sync.js /
--     status-sync.js em SA-CAVALCANTE/ (raiz da holding).
--
-- MODELO (igual ao "Desligar Automação" da Benfica / ILHA-PLAZA-AL1):
--   - 'plug' é um tipo de CHANNEL, não de slave: 1 slave 'outlet' (container)
--     + 1 channel 'plug' por cima, agrupado num ambient próprio.
--
-- ℹ️ addr_low é DINÂMICO (CTE next_addr): menor addr_low do banco + 1, pulando
--    para o próximo livre se ocupado (candidatos ≤247; 248-255 é faixa Modbus
--    reservada; banco vazio → 200). Preview do valor que será usado:
--      SELECT COALESCE(
--        (SELECT MIN(candidate)
--         FROM generate_series((SELECT MIN(addr_low) + 1 FROM slaves), 247) AS candidate
--         WHERE candidate NOT IN (SELECT addr_low FROM slaves)),
--        200) AS addr_low_que_sera_usado;
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- VERIFICAÇÃO PRÉVIA (rode antes, principalmente em banco RESTAURADO de backup —
-- o MQTT Sync pode já existir de uma configuração anterior):
--   SELECT 'slave'   AS obj, id, name FROM slaves   WHERE name ILIKE '%mqtt%sync%'
--   UNION ALL
--   SELECT 'channel', id, name        FROM channels WHERE name ILIKE '%mqtt%sync%'
--   UNION ALL
--   SELECT 'ambient', id, name        FROM ambients WHERE name ILIKE '%mqtt%sync%';
-- 0 linhas → pode rodar o create. Linhas existentes → NÃO rode; avalie renomear
-- para o padrão especializado em vez de duplicar:
--   UPDATE slaves   SET name = 'MQTT Sync - c248c77f-da23-4247-a06b-cf371a82f4d9', updated_at = now() WHERE name = 'MQTT Sync';
--   UPDATE channels SET name = 'MQTT Sync - c248c77f-da23-4247-a06b-cf371a82f4d9', updated_at = now() WHERE name = 'MQTT Sync';
--   UPDATE ambients SET name = 'MQTT Sync - c248c77f-da23-4247-a06b-cf371a82f4d9', updated_at = now() WHERE name = 'MQTT Sync';
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

-- Guarda de ordem (específica da Subestação Principal): exige os 238 slaves do
-- provision (ids 40..279) já criados, para o addr_low dinâmico não colidir.
DO $$
BEGIN
  IF (SELECT count(*) FROM slaves WHERE id BETWEEN 40 AND 279) < 238 THEN
    RAISE EXCEPTION 'rode antes o provision dos 238 devices (slaves 40..279 ausentes): abortado, nada mudou';
  END IF;
END $$;

-- Guarda de idempotência: se QUALQUER objeto MQTT Sync já existir (slave,
-- channel ou ambient — legado ou especializado), aborta a transação inteira.
DO $$
DECLARE
  v_found TEXT;
BEGIN
  SELECT string_agg(obj || ' #' || id || ' "' || name || '"', ' · ')
    INTO v_found
  FROM (
    SELECT 'slave'   AS obj, id, name FROM slaves   WHERE name ILIKE '%mqtt%sync%'
    UNION ALL
    SELECT 'channel', id, name        FROM channels WHERE name ILIKE '%mqtt%sync%'
    UNION ALL
    SELECT 'ambient', id, name        FROM ambients WHERE name ILIKE '%mqtt%sync%'
  ) hits;
  IF v_found IS NOT NULL THEN
    RAISE EXCEPTION 'MQTT Sync JÁ EXISTE neste banco (%) — não rode o create de novo; se for o nome legado, use os UPDATEs de rename do cabeçalho.', v_found;
  END IF;
END $$;

WITH next_addr AS (
  -- (0) addr_low DINÂMICO: menor addr_low do banco + 1; se esse valor já
  --     estiver em uso, pula para o PRÓXIMO livre (candidatos até 247 —
  --     248-255 é faixa Modbus reservada). Banco vazio → fallback 200.
  SELECT COALESCE(
    (SELECT MIN(candidate)
     FROM generate_series((SELECT MIN(addr_low) + 1 FROM slaves), 247) AS candidate
     WHERE candidate NOT IN (SELECT addr_low FROM slaves)),
    200
  ) AS addr_low
),
new_slave AS (
  -- (1) Slave container 'outlet' (tipo válido; NÃO 3F).
  INSERT INTO slaves (
    type, addr_low, addr_high, channels, name, color, code,
    clamp_type, aggregate, version, temperature_correction, config,
    created_at, updated_at
  )
  SELECT
    'outlet', next_addr.addr_low, 249, 1,
    'MQTT Sync - c248c77f-da23-4247-a06b-cf371a82f4d9', NULL, '002-002-002-012',
    NULL, true, '6.0.0', NULL,
    '{"virtual":true,"source":"mqttSyncStatus"}',
    now(), now()
  FROM next_addr
  RETURNING id
),
new_channel AS (
  -- (2) Channel 'plug' (o toggle visível) sobre o slave container — channel 0.
  INSERT INTO channels (
    type, channel, name, channel_id, slave_id, scene_up_id, scene_down_id,
    config, created_at, updated_at
  )
  SELECT 'plug', 0, 'MQTT Sync - c248c77f-da23-4247-a06b-cf371a82f4d9', NULL, id, NULL, NULL,
         '{"confirm":false}', now(), now()
  FROM new_slave
  RETURNING slave_id
),
new_ambient AS (
  -- (3) Ambient "MQTT Sync - <uuid>".
  INSERT INTO ambients (name, image, "order", config, created_at, updated_at)
  VALUES ('MQTT Sync - c248c77f-da23-4247-a06b-cf371a82f4d9', NULL, NULL, NULL, now(), now())
  RETURNING id
)
-- (4) Vincula o slave ao ambient (junction; created_at/updated_at obrigatórios).
INSERT INTO ambients_rfir_slaves_rel (slave_id, ambient_id, created_at, updated_at)
SELECT (SELECT id FROM new_slave), (SELECT id FROM new_ambient), now(), now();

-- Confira antes do COMMIT:
--   SELECT id, name, type, addr_low, addr_high, config FROM slaves   WHERE name LIKE 'MQTT Sync%';
--   SELECT id, type, channel, name, slave_id           FROM channels WHERE name LIKE 'MQTT Sync%';
--   SELECT id, name, config                            FROM ambients WHERE name LIKE 'MQTT Sync%';

COMMIT;
-- ROLLBACK;  -- use no lugar do COMMIT para testar sem gravar

-- =============================================================================
-- ROLLBACK MANUAL (se precisar desfazer):
--   DELETE FROM ambients_rfir_slaves_rel
--     WHERE slave_id = (SELECT id FROM slaves WHERE name LIKE 'MQTT Sync%');
--   DELETE FROM channels WHERE name LIKE 'MQTT Sync%';
--   DELETE FROM ambients WHERE name LIKE 'MQTT Sync%';
--   DELETE FROM slaves   WHERE name LIKE 'MQTT Sync%';
-- =============================================================================
