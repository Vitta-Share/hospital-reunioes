-- =====================================================
-- Migration 261: a revisão do agente na conclusão da investigação e a
-- devolução pela Presidência (issue #2538, PRD #2475)
-- =====================================================
-- O que entra em `nsp_investigacoes`:
--   1. a revisão do agente da investigação ao concluir: o veredito
--      (suficiente, insuficiente ou sem_revisao, quando o agente falhou,
--      estava sem cota ou passou do tempo), os motivos, quando, o modelo e
--      a versão do prompt;
--   2. a marca de "concluída depois de aviso": quem investiga leu o aviso
--      de insuficiente e concluiu assim mesmo;
--   3. a devolução pela Presidência, uma vez só, com o motivo.
--
-- A tabela já tem RLS ligada, sem política, e nem o anon nem o
-- authenticated têm privilégio (migration 260): as colunas novas herdam.
-- Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

ALTER TABLE nsp_investigacoes
  ADD COLUMN IF NOT EXISTS revisao                JSONB,
  ADD COLUMN IF NOT EXISTS revisao_em             TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revisao_modelo         TEXT,
  ADD COLUMN IF NOT EXISTS revisao_prompt_versao  TEXT,
  ADD COLUMN IF NOT EXISTS concluida_apos_aviso   BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS devolvida_em           TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS devolvida_por          VARCHAR(10) REFERENCES participantes(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS motivo_da_devolucao    TEXT;

DO $$ BEGIN
  ALTER TABLE nsp_investigacoes
    ADD CONSTRAINT nsp_investigacoes_revisao_objeto
    CHECK (revisao IS NULL OR jsonb_typeof(revisao) = 'object');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE nsp_investigacoes
    ADD CONSTRAINT nsp_investigacoes_devolucao_completa
    CHECK (
      (devolvida_em IS NULL) = (devolvida_por IS NULL)
      AND (devolvida_em IS NULL OR length(btrim(coalesce(motivo_da_devolucao, ''))) > 0)
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON COLUMN nsp_investigacoes.revisao IS
  'A revisão do agente na conclusão (issue #2538): veredito (suficiente, insuficiente ou sem_revisao) e motivos.';
COMMENT ON COLUMN nsp_investigacoes.concluida_apos_aviso IS
  'Quem investiga concluiu depois do aviso de insuficiente do agente. A Presidência vê a marca.';
COMMENT ON COLUMN nsp_investigacoes.devolvida_em IS
  'Quando a Presidência devolveu a investigação concluída. Uma devolução só por caso.';

CREATE INDEX IF NOT EXISTS idx_nsp_investigacoes_devolvida_por ON nsp_investigacoes (devolvida_por);

COMMIT;


-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (261) ON CONFLICT (numero) DO NOTHING;
