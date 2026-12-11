-- =====================================================
-- Migration 263: Canal de Conduta, o caso encaminhado pela Ouvidoria com os
-- Dados mínimos e, com o aceite, o contato de quem manifestou
-- (issue #2371, PRD #2367, ADR 0125, decisões 3, 4 e 7)
-- =====================================================
-- O que entra no caso que a Ouvidoria encaminha:
--   1. o contato de quem manifestou (e-mail e telefone), cifrado pela
--      aplicação, só quando a pessoa aceitou ser procurada pelo Comitê. O nome
--      vai na coluna que já existe, `relator_nome_cifrado` (migration 230);
--   2. os Dados mínimos do Canal (profissional citado, data, setor, fato e o
--      que ficou como não informado), num texto só, cifrado pela aplicação.
--
-- Só colunas novas numa tabela que já tem RLS default-deny (migration 175):
-- quem lê e grava continua sendo só o backend, com a service_role.
-- Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

ALTER TABLE conduta_casos
  ADD COLUMN IF NOT EXISTS relator_contato_cifrado TEXT,
  ADD COLUMN IF NOT EXISTS dados_minimos_cifrados  TEXT;

ALTER TABLE conduta_casos DROP CONSTRAINT IF EXISTS conduta_casos_relator_contato_check;
ALTER TABLE conduta_casos
  ADD CONSTRAINT conduta_casos_relator_contato_check
  CHECK (relator_contato_cifrado IS NULL OR relator_contato_cifrado LIKE 'v1:%');

ALTER TABLE conduta_casos DROP CONSTRAINT IF EXISTS conduta_casos_dados_minimos_check;
ALTER TABLE conduta_casos
  ADD CONSTRAINT conduta_casos_dados_minimos_check
  CHECK (dados_minimos_cifrados IS NULL OR dados_minimos_cifrados LIKE 'v1:%');

COMMENT ON COLUMN conduta_casos.relator_contato_cifrado IS
  'Contato de quem manifestou na Ouvidoria, cifrado pela aplicação. Só com o aceite de ser procurado pelo Comitê. Issue #2371.';
COMMENT ON COLUMN conduta_casos.dados_minimos_cifrados IS
  'Dados mínimos do caso encaminhado pela Ouvidoria (profissional, data, setor, fato e não informados), JSON cifrado pela aplicação. Issue #2371.';

COMMIT;

-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (263) ON CONFLICT (numero) DO NOTHING;
