-- =====================================================
-- Migration 255: o mesmo incidente, o vínculo ao caso principal (issue
-- #2534, PRD #2475)
-- =====================================================
-- O mesmo incidente contado por duas pessoas vira duas notificações. A
-- Presidência vincula a notificação ao caso principal: o principal tem a
-- investigação, a notificação externa e a contagem nos indicadores, com os
-- relatos de todos os vinculados.
--
-- O que entra em `nsp_notificacoes` (migration 174):
--   1. `caso_principal_id`, o caso principal do vinculado (nulo no principal
--      e no caso sem vínculo), com quem vinculou e quando;
--   2. a regra de um nível só: o principal não é vinculado de ninguém, e o
--      caso que já é principal de outros não vira vinculado. A trava fica no
--      banco, para duas telas ao mesmo tempo não montarem uma cadeia.
--
-- Nenhuma tabela nova: `nsp_notificacoes` já tem RLS ligado e sem política.
-- Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

ALTER TABLE nsp_notificacoes
  ADD COLUMN IF NOT EXISTS caso_principal_id UUID REFERENCES nsp_notificacoes(id) ON DELETE RESTRICT;
ALTER TABLE nsp_notificacoes ADD COLUMN IF NOT EXISTS vinculado_em TIMESTAMPTZ;
ALTER TABLE nsp_notificacoes
  ADD COLUMN IF NOT EXISTS vinculado_por VARCHAR(10) REFERENCES participantes(id) ON DELETE SET NULL;

ALTER TABLE nsp_notificacoes DROP CONSTRAINT IF EXISTS nsp_notificacoes_principal_nao_e_o_proprio_check;
ALTER TABLE nsp_notificacoes
  ADD CONSTRAINT nsp_notificacoes_principal_nao_e_o_proprio_check
  CHECK (caso_principal_id IS NULL OR caso_principal_id <> id);

ALTER TABLE nsp_notificacoes DROP CONSTRAINT IF EXISTS nsp_notificacoes_vinculado_em_check;
ALTER TABLE nsp_notificacoes
  ADD CONSTRAINT nsp_notificacoes_vinculado_em_check
  CHECK ((caso_principal_id IS NULL) = (vinculado_em IS NULL));

-- Os relatos do principal e os indicadores leem por esta coluna.
CREATE INDEX IF NOT EXISTS nsp_notificacoes_caso_principal_idx
  ON nsp_notificacoes (caso_principal_id)
  WHERE caso_principal_id IS NOT NULL;
-- A sugestão de parecidas lê pela data do incidente, no dia e nos vizinhos.
CREATE INDEX IF NOT EXISTS nsp_notificacoes_data_ocorrencia_idx
  ON nsp_notificacoes (data_ocorrencia);
CREATE INDEX IF NOT EXISTS nsp_notificacoes_vinculado_por_idx
  ON nsp_notificacoes (vinculado_por)
  WHERE vinculado_por IS NOT NULL;

CREATE OR REPLACE FUNCTION nsp_mesmo_incidente_um_nivel()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.caso_principal_id IS NULL THEN
    RETURN NEW;
  END IF;
  -- Trava a linha do principal: duas telas ao mesmo tempo esperam a vez.
  PERFORM 1 FROM nsp_notificacoes WHERE id = NEW.caso_principal_id FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM nsp_notificacoes WHERE id = NEW.caso_principal_id AND caso_principal_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'nsp_mesmo_incidente: o caso principal já é vinculado de outro caso'
      USING ERRCODE = 'check_violation';
  END IF;
  IF EXISTS (SELECT 1 FROM nsp_notificacoes WHERE caso_principal_id = NEW.id) THEN
    RAISE EXCEPTION 'nsp_mesmo_incidente: o caso já é principal de outros relatos'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS nsp_mesmo_incidente_um_nivel ON nsp_notificacoes;
CREATE TRIGGER nsp_mesmo_incidente_um_nivel
  BEFORE INSERT OR UPDATE OF caso_principal_id ON nsp_notificacoes
  FOR EACH ROW EXECUTE FUNCTION nsp_mesmo_incidente_um_nivel();

COMMENT ON COLUMN nsp_notificacoes.caso_principal_id IS
  'O caso principal do mesmo incidente. Nulo no principal e no caso sem vínculo. Só a Presidência vincula; os indicadores contam só o principal. Issue #2534.';
COMMENT ON COLUMN nsp_notificacoes.vinculado_em IS
  'Quando a Presidência vinculou o caso ao principal. Issue #2534.';
COMMENT ON COLUMN nsp_notificacoes.vinculado_por IS
  'Quem vinculou o caso ao principal. Issue #2534.';

COMMIT;

-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (255) ON CONFLICT (numero) DO NOTHING;
