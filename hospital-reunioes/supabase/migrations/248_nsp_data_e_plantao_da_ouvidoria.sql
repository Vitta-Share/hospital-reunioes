-- =====================================================
-- Migration 248: a data do ocorrido e o plantão do caso que a Ouvidoria
-- envia ao Núcleo (issue #2531, PRD #2475)
-- =====================================================
-- O que muda em nsp_notificacoes:
--   1. data_ocorrencia aceita ficar vazia: sem a data do ocorrido, a
--      notificação de origem Ouvidoria fica com a data marcada como "não
--      informado" (nao_informados), nunca com a data de abertura. O
--      formulário do QR segue exigindo a data na rota;
--   2. turno aceita 'madrugada', o plantão que a Ouvidoria já registra.
--
-- Sem tabela nova e sem policy: a tabela segue com RLS ligado e só o
-- backend, com a service_role, lê e grava. Nada muda nas linhas que já
-- existem. Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

ALTER TABLE nsp_notificacoes ALTER COLUMN data_ocorrencia DROP NOT NULL;

ALTER TABLE nsp_notificacoes DROP CONSTRAINT IF EXISTS nsp_notificacoes_turno_check;
ALTER TABLE nsp_notificacoes
  ADD CONSTRAINT nsp_notificacoes_turno_check
  CHECK (turno IN ('manha', 'tarde', 'noite', 'madrugada'));

COMMIT;


-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (248) ON CONFLICT (numero) DO NOTHING;
