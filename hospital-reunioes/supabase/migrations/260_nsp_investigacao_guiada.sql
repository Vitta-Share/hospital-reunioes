-- =====================================================
-- Migration 260: a Investigação guiada, o roteiro do agente e o retorno
-- em camadas (issue #2537, PRD #2475)
-- =====================================================
-- O que entra:
--   1. `nsp_investigacoes`: uma linha por caso, com o roteiro que o agente
--      da investigação escreveu na designação (o que apurar, o que reunir, a
--      primeira cronologia e os fatores a investigar), o retorno de quem
--      investiga (o paciente tirado do prontuário, o tipo e a sublista, o
--      bloco do tipo, os fatores contribuintes, a ação imediata e as seções
--      5 a 10), o pedido da Presidência pelas seções 5 a 10 e a conclusão.
--      O roteiro fica nulo quando o agente estava fora do ar;
--   2. em `nsp_notificacoes_externas`, o complemento do Notivisa: o caso da
--      faixa A já notificado volta à fila "A notificar na Anvisa" quando a
--      investigação termina, para a Presidência completar as seções 5 a 10.
--
-- RLS ligado e sem política na tabela nova, e nem o anon nem o
-- authenticated têm privilégio: só o backend, com a service_role, lê e
-- grava (o retorno traz o paciente). Rodar duas vezes é inofensivo.
-- Aplicar à mão no Studio.
-- =====================================================

BEGIN;

-- ---------- 1. A investigação ----------
CREATE TABLE IF NOT EXISTS nsp_investigacoes (
  notificacao_id                UUID PRIMARY KEY REFERENCES nsp_notificacoes(id) ON DELETE RESTRICT,
  roteiro                       JSONB,
  roteiro_em                    TIMESTAMPTZ,
  roteiro_modelo                TEXT,
  roteiro_prompt_versao         TEXT,
  retorno                       JSONB NOT NULL DEFAULT '{}'::jsonb,
  secoes_completas_pedidas_em   TIMESTAMPTZ,
  secoes_completas_pedidas_por  VARCHAR(10) REFERENCES participantes(id) ON DELETE RESTRICT,
  concluida_em                  TIMESTAMPTZ,
  concluida_por                 VARCHAR(10) REFERENCES participantes(id) ON DELETE RESTRICT,
  criado_em                     TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (jsonb_typeof(retorno) = 'object'),
  CHECK (roteiro IS NULL OR jsonb_typeof(roteiro) = 'object'),
  CHECK ((concluida_em IS NULL) = (concluida_por IS NULL))
);

COMMENT ON TABLE nsp_investigacoes IS
  'A Investigação guiada (issue #2537): o roteiro do agente, o retorno em camadas de quem investiga, o pedido das seções 5 a 10 e a conclusão. Uma linha por caso.';
COMMENT ON COLUMN nsp_investigacoes.roteiro IS
  'O roteiro do agente da investigação: o_que_apurar, o_que_reunir, cronologia e fatores_a_investigar. Nulo com o agente fora do ar.';
COMMENT ON COLUMN nsp_investigacoes.retorno IS
  'O retorno de quem investiga: paciente, tipo, sublista, bloco_do_tipo, fatores_contribuintes, acao_imediata e secoes (5 a 10).';
COMMENT ON COLUMN nsp_investigacoes.secoes_completas_pedidas_em IS
  'Quando a Presidência pediu as seções 5 a 10 num caso fora da faixa A.';

CREATE INDEX IF NOT EXISTS idx_nsp_investigacoes_pedidas_por ON nsp_investigacoes (secoes_completas_pedidas_por);
CREATE INDEX IF NOT EXISTS idx_nsp_investigacoes_concluida_por ON nsp_investigacoes (concluida_por);

ALTER TABLE nsp_investigacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON nsp_investigacoes FROM anon, authenticated;

-- ---------- 2. O complemento do Notivisa ----------
ALTER TABLE nsp_notificacoes_externas
  ADD COLUMN IF NOT EXISTS complemento_pendente BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS complemento_enviado_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS complemento_enviado_por VARCHAR(10) REFERENCES participantes(id) ON DELETE RESTRICT;

COMMENT ON COLUMN nsp_notificacoes_externas.complemento_pendente IS
  'O caso da faixa A voltou à fila com as seções 5 a 10 da investigação concluída (issue #2537).';

CREATE INDEX IF NOT EXISTS idx_nsp_notificacoes_externas_complemento
  ON nsp_notificacoes_externas (sistema)
  WHERE complemento_pendente;
CREATE INDEX IF NOT EXISTS idx_nsp_notificacoes_externas_complemento_por
  ON nsp_notificacoes_externas (complemento_enviado_por);

COMMIT;


-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (260) ON CONFLICT (numero) DO NOTHING;
