-- SOUL MALLS · GOIABEIRAS SHOPPING — grava CENTRAL_UUID na tabela environment
-- Motivo: node-red-contrib-myio-api-flows 0.2.2 faz o bootstrap GCDR (RFC-0056)
-- lendo o uuid da central do node config OU de environment (CENTRAL_UUID|uuid).
-- Sem ele: "bootstrap GCDR falhou (uuid da central indisponível ...)" a cada 1h
-- e a CENTRAL_INITIAL_API_KEY nunca é gravada → /api/state só aceita CENTRAL_API_KEY.
-- A tabela environment NÃO tem PK/unique em key → insert condicional (idempotente).
-- Executado em 2026-11-25.

INSERT INTO environment (key, value)
SELECT 'CENTRAL_UUID', '9a99a1e2-b6de-47b7-962e-8675c8e81721'
WHERE NOT EXISTS (SELECT 1 FROM environment WHERE key = 'CENTRAL_UUID');

SELECT key, value FROM environment WHERE key IN ('CENTRAL_UUID', 'CENTRAL_ID', 'FREQUENCY') ORDER BY key;
