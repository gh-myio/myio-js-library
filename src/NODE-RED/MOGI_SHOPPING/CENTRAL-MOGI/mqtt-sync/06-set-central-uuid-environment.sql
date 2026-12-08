-- MOGI SHOPPING — grava CENTRAL_UUID na tabela environment
-- Motivo: node-red-contrib-myio-api-flows 0.2.2 faz o bootstrap GCDR (RFC-0056)
-- lendo o uuid da central do node config OU de environment (CENTRAL_UUID|uuid).
-- Sem ele o bootstrap falha ("uuid da central indisponível ...") e a
-- CENTRAL_INITIAL_API_KEY nunca é gravada → /api/state só aceita CENTRAL_API_KEY.
-- A tabela environment NÃO tem PK/unique em key → insert condicional (idempotente).
-- Executado em 2026-11-30 (INSERT 0 1). Mesmo padrão de SOUL-MALLS/GOIABEIRAS/mqtt-sync/05.

INSERT INTO environment (key, value)
SELECT 'CENTRAL_UUID', 'da4f38b5-06e6-4f86-8705-c1e23f2639f9'
WHERE NOT EXISTS (SELECT 1 FROM environment WHERE key = 'CENTRAL_UUID');

SELECT key, value FROM environment WHERE key IN ('CENTRAL_UUID', 'CENTRAL_ID', 'FREQUENCY') ORDER BY key;
