-- =====================================================
-- Migration 246: a marca de diretora médica no cadastro
-- (issue #2528, PRD #2475)
-- =====================================================
-- O que entra, no molde da marca de Responsável técnico (migration 241):
--   1. `participantes.diretora_medica`: a diretora médica do hospital, falso
--      por padrão. O índice único parcial sobre as linhas marcadas deixa o
--      banco garantir uma pessoa só;
--   2. a função `trocar_diretora_medica`, que numa só transação desmarca
--      quem estava e marca a nova pessoa (ou só desmarca). Devolve o id de
--      quem perdeu a marca para outra pessoa, para a auditoria do backend.
--
-- A designação da investigação das faixas A e B oferece a diretora médica
-- marcada aqui. Nenhuma pessoa entra por migration: o Super admin marca pelo
-- cadastro de usuários. RLS segue como está (tabela já existente).
-- Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

-- ---------- 1. A marca ----------
ALTER TABLE participantes
  ADD COLUMN IF NOT EXISTS diretora_medica BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN participantes.diretora_medica IS
  'A diretora médica do hospital (issue #2528, PRD #2475): a designação dos casos graves a oferece como investigadora. Uma pessoa só por vez; troca pela função trocar_diretora_medica.';

CREATE UNIQUE INDEX IF NOT EXISTS uq_participantes_diretora_medica
  ON participantes (diretora_medica)
  WHERE diretora_medica;

-- ---------- 2. A troca ----------
-- A trava serializa duas trocas ao mesmo tempo: sem ela, as duas desmarcariam
-- a mesma anterior e a segunda bateria no índice único.
CREATE OR REPLACE FUNCTION trocar_diretora_medica(
  p_participante_id VARCHAR(10),
  p_marcar          BOOLEAN
) RETURNS VARCHAR(10)
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_anterior VARCHAR(10);
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('diretora_medica'));

  IF p_marcar THEN
    UPDATE participantes SET diretora_medica = false
     WHERE diretora_medica AND id <> p_participante_id
    RETURNING id INTO v_anterior;
  END IF;

  UPDATE participantes SET diretora_medica = p_marcar
   WHERE id = p_participante_id;

  RETURN v_anterior;
END;
$$;

-- A troca é do backend, nunca da anon_key do bundle. `PUBLIC` na frente
-- porque o Postgres concede EXECUTE a PUBLIC quando a função nasce.
REVOKE EXECUTE ON FUNCTION trocar_diretora_medica(VARCHAR, BOOLEAN)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION trocar_diretora_medica(VARCHAR, BOOLEAN) TO service_role;

COMMIT;


-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (246) ON CONFLICT (numero) DO NOTHING;
