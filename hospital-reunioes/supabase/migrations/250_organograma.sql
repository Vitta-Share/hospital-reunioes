-- =====================================================
-- Migration 250: Organograma (ADR 0126; issue #2232, PRD #1910)
-- =====================================================
-- A árvore mora em `setores`: cada Setor diz a que Setor responde e se os
-- Líderes dele têm a visão liberada. Os Líderes do Setor ficam em
-- `setor_lideres` (um Setor pode ter mais de um, e uma pessoa pode liderar
-- mais de um). A lotação continua em `participantes.setor_id`.
--
-- 1. `setores.responde_a_id` e `setores.visao_liberada`.
-- 2. `setor_lideres`.
-- 3. `participantes.ve_hospital_inteiro` e `participantes.perfil_cadastro`.
-- 4. `organograma_registro`, só de inclusão.
-- 5. As views com o Setor atual do responsável e do co-responsável da
--    Pendência e da Rotina, para as listas filtrarem por Setor.
--
-- RLS default-deny (ADR 0002): só o backend, com a service_role, lê e grava.
-- Nenhuma policy de propósito. Rodar duas vezes é inofensivo.
-- =====================================================

-- 1. A árvore em `setores` ------------------------------------------------------

ALTER TABLE setores ADD COLUMN IF NOT EXISTS responde_a_id UUID REFERENCES setores(id) ON DELETE SET NULL;
ALTER TABLE setores ADD COLUMN IF NOT EXISTS visao_liberada BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE setores DROP CONSTRAINT IF EXISTS setores_nao_responde_a_si_mesmo;
ALTER TABLE setores ADD CONSTRAINT setores_nao_responde_a_si_mesmo CHECK (responde_a_id IS DISTINCT FROM id);

CREATE INDEX IF NOT EXISTS idx_setores_responde_a_id ON setores (responde_a_id);

COMMENT ON COLUMN setores.responde_a_id IS
  'O Setor de cima no Organograma (ADR 0126). Nulo no topo e no Setor solto.';
COMMENT ON COLUMN setores.visao_liberada IS
  'Os Líderes deste Setor veem a Equipe dele e dos de baixo (ADR 0126, decisão 3).';

-- 2. Os Líderes do Setor -------------------------------------------------------

CREATE TABLE IF NOT EXISTS setor_lideres (
  setor_id         UUID NOT NULL REFERENCES setores(id) ON DELETE CASCADE,
  participante_id  VARCHAR(10) NOT NULL REFERENCES participantes(id) ON DELETE CASCADE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by       VARCHAR(10) REFERENCES participantes(id) ON DELETE SET NULL,
  PRIMARY KEY (setor_id, participante_id)
);

COMMENT ON TABLE setor_lideres IS
  'Os Líderes de cada Setor (ADR 0126, decisão 1). Issue #2232.';

-- A chave composta já indexa `setor_id`; as outras FKs ganham o seu.
CREATE INDEX IF NOT EXISTS idx_setor_lideres_participante ON setor_lideres (participante_id);
CREATE INDEX IF NOT EXISTS idx_setor_lideres_created_by ON setor_lideres (created_by);

ALTER TABLE setor_lideres ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON setor_lideres FROM anon, authenticated;

-- 3. A marca e o perfil de cadastro na pessoa ---------------------------------

ALTER TABLE participantes ADD COLUMN IF NOT EXISTS ve_hospital_inteiro BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE participantes ADD COLUMN IF NOT EXISTS perfil_cadastro TEXT;

ALTER TABLE participantes DROP CONSTRAINT IF EXISTS participantes_perfil_cadastro_check;
ALTER TABLE participantes ADD CONSTRAINT participantes_perfil_cadastro_check
  CHECK (perfil_cadastro IS NULL OR perfil_cadastro = 'dp_rh');

COMMENT ON COLUMN participantes.ve_hospital_inteiro IS
  'Exceção que vê o hospital inteiro, mexida só na aba Organograma (ADR 0126, decisão 6).';
COMMENT ON COLUMN participantes.perfil_cadastro IS
  'dp_rh: preenche só o Setor das pessoas, sem ver a árvore (ADR 0126, decisão 9).';

-- 4. O registro de mudanças ----------------------------------------------------

CREATE TABLE IF NOT EXISTS organograma_registro (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  autor_id    VARCHAR(10) REFERENCES participantes(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  tipo        TEXT NOT NULL,
  alvo        TEXT NOT NULL,
  antes       JSONB,
  depois      JSONB
);

COMMENT ON TABLE organograma_registro IS
  'Quem mudou o quê no Organograma, quando, antes e depois. Só de inclusão (ADR 0126, decisão 10).';

CREATE INDEX IF NOT EXISTS idx_organograma_registro_autor ON organograma_registro (autor_id);
CREATE INDEX IF NOT EXISTS idx_organograma_registro_created_at ON organograma_registro (created_at DESC);

ALTER TABLE organograma_registro ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON organograma_registro FROM anon, authenticated;

CREATE OR REPLACE FUNCTION recusar_mudanca_no_registro_do_organograma()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'O registro do Organograma só aceita inclusão: % recusado (ADR 0126).', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

REVOKE EXECUTE ON FUNCTION recusar_mudanca_no_registro_do_organograma()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS organograma_registro_sem_update ON organograma_registro;
CREATE TRIGGER organograma_registro_sem_update
  BEFORE UPDATE ON organograma_registro
  FOR EACH ROW EXECUTE FUNCTION recusar_mudanca_no_registro_do_organograma();

DROP TRIGGER IF EXISTS organograma_registro_sem_delete ON organograma_registro;
CREATE TRIGGER organograma_registro_sem_delete
  BEFORE DELETE ON organograma_registro
  FOR EACH ROW EXECUTE FUNCTION recusar_mudanca_no_registro_do_organograma();

DROP TRIGGER IF EXISTS organograma_registro_sem_truncate ON organograma_registro;
CREATE TRIGGER organograma_registro_sem_truncate
  BEFORE TRUNCATE ON organograma_registro
  FOR EACH STATEMENT EXECUTE FUNCTION recusar_mudanca_no_registro_do_organograma();

-- 5. O Setor atual de quem responde --------------------------------------------
-- Pelo `participantes.setor_id` de hoje: a pessoa que troca de Setor leva os
-- itens dela junto (ADR 0126, decisão 4). A Rotina não tem co-responsável.
-- `security_invoker` faz a view respeitar a RLS de quem consulta: anon e
-- authenticated não leem nada, e a service_role passa.

CREATE OR REPLACE VIEW pendencias_setor_atual
WITH (security_invoker = true) AS
SELECT
  p.id_acao,
  p.id_reuniao,
  p.responsavel_id,
  r.setor_id AS responsavel_setor_id,
  p.co_responsavel_id,
  c.setor_id AS co_responsavel_setor_id
FROM pendencias p
LEFT JOIN participantes r ON r.id = p.responsavel_id
LEFT JOIN participantes c ON c.id = p.co_responsavel_id;

CREATE OR REPLACE VIEW rotinas_setor_atual
WITH (security_invoker = true) AS
SELECT
  t.id,
  t.id_reuniao,
  t.responsavel_id,
  r.setor_id AS responsavel_setor_id
FROM rotinas t
LEFT JOIN participantes r ON r.id = t.responsavel_id;

REVOKE ALL ON pendencias_setor_atual FROM PUBLIC, anon, authenticated;
REVOKE ALL ON rotinas_setor_atual FROM PUBLIC, anon, authenticated;
GRANT SELECT ON pendencias_setor_atual TO service_role;
GRANT SELECT ON rotinas_setor_atual TO service_role;


-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (250) ON CONFLICT (numero) DO NOTHING;
