-- =====================================================
-- Migration 247: os Dados mínimos do caso que a Ouvidoria encaminha ao
-- Núcleo (issue #2369, PRD #2367, ADR 0125 decisões 4 e 6)
-- =====================================================
-- O que entra:
--   1. no Paciente da notificação, a data de nascimento: a Ouvidoria manda o
--      paciente por nome e nascimento, ou pelo número do atendimento;
--   2. na notificação, o que o ouvidor completou na janela COMPLETAR PARA
--      ENCAMINHAR (data ou período, setor ou local, fato) e o que ficou como
--      "Não informado pelo manifestante", com o motivo. O paciente nunca vai
--      a esta coluna: fica em nsp_pacientes_da_notificacao.
--
-- Sem tabela nova e sem policy: as duas tabelas seguem com RLS ligado e só o
-- backend, com a service_role, lê e grava. Notificação de antes desta entrega
-- fica com o objeto vazio e sem nascimento, e nada muda nela (decisão 11).
-- Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

ALTER TABLE nsp_pacientes_da_notificacao ADD COLUMN IF NOT EXISTS nascimento DATE;

COMMENT ON COLUMN nsp_pacientes_da_notificacao.nascimento IS
  'A data de nascimento do paciente, quando o caso veio da Ouvidoria com nome e nascimento (ADR 0125, decisão 6). Issue #2369.';

ALTER TABLE nsp_notificacoes
  ADD COLUMN IF NOT EXISTS dados_da_ouvidoria JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE nsp_notificacoes DROP CONSTRAINT IF EXISTS nsp_notificacoes_dados_da_ouvidoria_check;
ALTER TABLE nsp_notificacoes
  ADD CONSTRAINT nsp_notificacoes_dados_da_ouvidoria_check
  CHECK (jsonb_typeof(dados_da_ouvidoria) = 'object' AND pg_column_size(dados_da_ouvidoria) <= 16384);

COMMENT ON COLUMN nsp_notificacoes.dados_da_ouvidoria IS
  'Os Dados mínimos do Encaminhar da Ouvidoria (ADR 0125, decisão 4): {"completados": {"data", "setor", "fato"}, "nao_informados": {campo: motivo}}. Sem o paciente, que fica em nsp_pacientes_da_notificacao. Vazio nas notificações de antes da issue #2369.';

COMMIT;

-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (247) ON CONFLICT (numero) DO NOTHING;
