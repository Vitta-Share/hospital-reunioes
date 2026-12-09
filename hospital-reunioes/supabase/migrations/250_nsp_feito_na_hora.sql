-- =====================================================
-- Migration 250: o que foi feito na hora, na notificação da trilha do QR
-- (issue #2530, PRD #2475)
-- =====================================================
-- O que muda em nsp_notificacoes:
--   1. a coluna feito_na_hora guarda o texto curto de quem notificou sobre o
--      que a equipe fez logo depois do incidente. Opcional, com o limite do
--      relato do Notivisa (2.000 caracteres).
--
-- Sem tabela nova e sem policy: a tabela segue com RLS ligado e só o
-- backend, com a service_role, lê e grava. Nada muda nas linhas que já
-- existem. Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

ALTER TABLE nsp_notificacoes ADD COLUMN IF NOT EXISTS feito_na_hora TEXT;

ALTER TABLE nsp_notificacoes DROP CONSTRAINT IF EXISTS nsp_notificacoes_feito_na_hora_check;
ALTER TABLE nsp_notificacoes
  ADD CONSTRAINT nsp_notificacoes_feito_na_hora_check
  CHECK (feito_na_hora IS NULL OR char_length(feito_na_hora) <= 2000);

COMMENT ON COLUMN nsp_notificacoes.feito_na_hora IS
  'O que foi feito na hora, nas palavras de quem notificou pela trilha do QR (issue #2530). Opcional.';

COMMIT;


-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (250) ON CONFLICT (numero) DO NOTHING;
