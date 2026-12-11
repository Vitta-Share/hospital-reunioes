-- =====================================================
-- Migration 259: a Designação da investigação pela faixa
-- (issue #2536, PRD #2475)
-- =====================================================
-- O que entra:
--   1. `nsp_designacoes`: quem investiga o caso (investigador), quem colabora
--      sem concluir (o titular do setor nas faixas A e B), a faixa no momento
--      da designação, os citados que a Presidência marcou e quem designou.
--      Trocar quem investiga grava uma linha nova e carimba `substituida_em`
--      na anterior: só uma designação vigente por caso. `degrau_cobrado` é o
--      último degrau da escada de cobrança já registrado, para o mesmo aviso
--      não sair duas vezes; `concluida_em` para a escada (a fatia da
--      investigação o carimba);
--   2. os marcos dos e-mails da designação (o aviso, só com o link) e da
--      cobrança pela escada no registro de e-mail do Núcleo.
--
-- RLS ligado e sem política, e nem o anon nem o authenticated têm privilégio:
-- só o backend, com a service_role, lê e grava. Rodar duas vezes é inofensivo.
-- Aplicar à mão no Studio.
-- =====================================================

BEGIN;

-- ---------- 1. A designação ----------
CREATE TABLE IF NOT EXISTS nsp_designacoes (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notificacao_id   UUID NOT NULL REFERENCES nsp_notificacoes(id) ON DELETE RESTRICT,
  investigador_id  VARCHAR(10) NOT NULL REFERENCES participantes(id) ON DELETE RESTRICT,
  colaborador_id   VARCHAR(10) REFERENCES participantes(id) ON DELETE RESTRICT,
  faixa            TEXT NOT NULL CHECK (faixa IN ('A', 'B', 'C', 'D', 'E')),
  citados          VARCHAR(10)[] NOT NULL DEFAULT '{}',
  autor_id         VARCHAR(10) NOT NULL REFERENCES participantes(id) ON DELETE RESTRICT,
  degrau_cobrado   SMALLINT NOT NULL DEFAULT 0 CHECK (degrau_cobrado BETWEEN 0 AND 5),
  concluida_em     TIMESTAMPTZ,
  substituida_em   TIMESTAMPTZ,
  criado_em        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (colaborador_id IS NULL OR colaborador_id <> investigador_id),
  CHECK (NOT (investigador_id = ANY (citados))),
  CHECK (colaborador_id IS NULL OR NOT (colaborador_id = ANY (citados)))
);

COMMENT ON TABLE nsp_designacoes IS
  'A Designação da investigação (issue #2536): investigador, colaborador sem concluir, a faixa no momento e os citados. Uma vigente por caso; a troca carimba substituida_em.';
COMMENT ON COLUMN nsp_designacoes.faixa IS
  'A faixa do caso no momento da designação: A e B pedem uma pessoa só entre a Presidência, a diretora médica e o diretor técnico.';
COMMENT ON COLUMN nsp_designacoes.citados IS
  'Quem a Presidência marcou como citado na notificação. O backend recusa designar o citado e a chefia direta dele.';
COMMENT ON COLUMN nsp_designacoes.degrau_cobrado IS
  'O último degrau da escada de cobrança já registrado: 1 titular, 2 substituto, 3 gestor, 4 Presidência, 5 Diretoria Executiva.';

CREATE UNIQUE INDEX IF NOT EXISTS uq_nsp_designacoes_vigente
  ON nsp_designacoes (notificacao_id)
  WHERE substituida_em IS NULL;
CREATE INDEX IF NOT EXISTS idx_nsp_designacoes_notificacao ON nsp_designacoes (notificacao_id);
-- As abertas, lidas pela escada de cobrança a cada 10 minutos.
CREATE INDEX IF NOT EXISTS idx_nsp_designacoes_abertas
  ON nsp_designacoes (notificacao_id)
  WHERE substituida_em IS NULL AND concluida_em IS NULL;
CREATE INDEX IF NOT EXISTS idx_nsp_designacoes_investigador ON nsp_designacoes (investigador_id);
CREATE INDEX IF NOT EXISTS idx_nsp_designacoes_colaborador ON nsp_designacoes (colaborador_id);
CREATE INDEX IF NOT EXISTS idx_nsp_designacoes_autor ON nsp_designacoes (autor_id);

ALTER TABLE nsp_designacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON nsp_designacoes FROM anon, authenticated;

-- ---------- 2. Os marcos dos e-mails ----------
DO $$
DECLARE
  definicao TEXT;
  marco TEXT;
BEGIN
  FOREACH marco IN ARRAY ARRAY['designacao_da_investigacao', 'cobranca_da_investigacao'] LOOP
    SELECT pg_get_constraintdef(oid) INTO definicao
      FROM pg_constraint
     WHERE conrelid = 'nsp_avisos'::regclass AND conname = 'nsp_avisos_marco_check';
    IF definicao IS NULL THEN
      RAISE EXCEPTION 'nsp_avisos_marco_check não existe: rode antes a migration 182.';
    END IF;
    IF position(quote_literal(marco) IN definicao) = 0 THEN
      EXECUTE 'ALTER TABLE nsp_avisos DROP CONSTRAINT nsp_avisos_marco_check';
      EXECUTE 'ALTER TABLE nsp_avisos ADD CONSTRAINT nsp_avisos_marco_check '
        || replace(definicao, 'ARRAY[', 'ARRAY[' || quote_literal(marco) || '::text, ');
    END IF;
  END LOOP;
END
$$;

COMMIT;


-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (259) ON CONFLICT (numero) DO NOTHING;
