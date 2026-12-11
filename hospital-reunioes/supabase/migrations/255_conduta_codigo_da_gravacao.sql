-- =====================================================
-- Migration 255: o Código da gravação no Comitê de Conduta
-- (issue #2602, PRD #2286, ADR 0115, decisão 2)
-- =====================================================
-- Cada depoimento e cada reunião do Comitê ganham o próprio Código da
-- gravação: a letra C, hífen e cinco números, quatro sorteados e o último
-- conferindo os outros pelo Luhn, como nas Reuniões (migration 251). O código
-- não tem relação com o protocolo do caso e vale até "CONCLUIR DEPOIMENTO" ou
-- "CONCLUIR REUNIÃO"; depois disso o backend não casa mais gravação com ele.
--
-- O que entra:
--   1. a coluna `codigo_gravacao` no depoimento e a `reuniao_codigo_gravacao`
--      no caso (a reunião do Comitê mora no caso do rito Completo), únicas e
--      na forma C, hífen, cinco números;
--   2. o sorteio no banco: um código C que não existe em nenhum depoimento
--      nem em nenhuma reunião do Comitê. Os códigos R e N das Reuniões têm
--      outra letra, então nunca repetem um C;
--   3. o depoimento nasce com o código; o caso ganha o da reunião quando
--      fica no rito Completo, enquanto a reunião não foi concluída;
--   4. os depoimentos em aberto e as reuniões em aberto dos casos em
--      andamento ganham o código agora.
--
-- Nenhuma tabela nova: a RLS default-deny de `conduta_depoimentos` e de
-- `conduta_casos` continua valendo (só a service_role lê e grava).
-- Tudo idempotente: rodar duas vezes é inofensivo e não troca código já dado.
-- Aplicar à mão no Studio, depois da 251: o deploy não aplica SQL.
-- =====================================================

BEGIN;

-- ---------- 1. As colunas ----------
ALTER TABLE conduta_depoimentos ADD COLUMN IF NOT EXISTS codigo_gravacao TEXT;
ALTER TABLE conduta_casos ADD COLUMN IF NOT EXISTS reuniao_codigo_gravacao TEXT;

COMMENT ON COLUMN conduta_depoimentos.codigo_gravacao IS
  'Código da gravação do depoimento (ADR 0115, decisão 2): C, hífen e cinco números, o último conferindo os outros pelo Luhn. Sorteado quando o depoimento nasce; vale até CONCLUIR DEPOIMENTO. Só para quem abre o caso, nunca em e-mail.';
COMMENT ON COLUMN conduta_casos.reuniao_codigo_gravacao IS
  'Código da gravação da reunião do Comitê (ADR 0115, decisão 2): C, hífen e cinco números, o último conferindo os outros pelo Luhn. Sorteado quando o caso fica no rito Completo; vale até CONCLUIR REUNIÃO. Só para quem abre o caso, nunca em e-mail.';

ALTER TABLE conduta_depoimentos DROP CONSTRAINT IF EXISTS conduta_depoimentos_codigo_gravacao_forma_check;
ALTER TABLE conduta_depoimentos
  ADD CONSTRAINT conduta_depoimentos_codigo_gravacao_forma_check
  CHECK (codigo_gravacao IS NULL OR codigo_gravacao ~ '^C-[0-9]{5}$');

ALTER TABLE conduta_casos DROP CONSTRAINT IF EXISTS conduta_casos_reuniao_codigo_gravacao_forma_check;
ALTER TABLE conduta_casos
  ADD CONSTRAINT conduta_casos_reuniao_codigo_gravacao_forma_check
  CHECK (reuniao_codigo_gravacao IS NULL OR reuniao_codigo_gravacao ~ '^C-[0-9]{5}$');

CREATE UNIQUE INDEX IF NOT EXISTS uq_conduta_depoimentos_codigo_gravacao
  ON conduta_depoimentos (codigo_gravacao);
CREATE UNIQUE INDEX IF NOT EXISTS uq_conduta_casos_reuniao_codigo_gravacao
  ON conduta_casos (reuniao_codigo_gravacao);

-- ---------- 2. O sorteio ----------
-- Um código C sem dono no Comitê. O `codigo_da_gravacao_novo` da 251 faz a
-- conta do Luhn; aqui se confere que nenhum depoimento nem reunião do Comitê
-- já tem o código. Desiste depois de 100 sorteios.
CREATE OR REPLACE FUNCTION conduta_codigo_da_gravacao_novo()
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
SET search_path = public
AS $$
DECLARE
  candidato TEXT;
BEGIN
  FOR tentativa IN 1..100 LOOP
    candidato := codigo_da_gravacao_novo('C');
    IF NOT EXISTS (SELECT 1 FROM conduta_depoimentos WHERE codigo_gravacao = candidato)
       AND NOT EXISTS (SELECT 1 FROM conduta_casos WHERE reuniao_codigo_gravacao = candidato) THEN
      RETURN candidato;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'Sem Código da gravação livre no Comitê de Conduta';
END;
$$;

-- ---------- 3. Quem nasce com o código ----------
CREATE OR REPLACE FUNCTION conduta_depoimento_sorteia_codigo_da_gravacao()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.codigo_gravacao IS NULL AND NEW.concluido_em IS NULL THEN
    NEW.codigo_gravacao := conduta_codigo_da_gravacao_novo();
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION conduta_reuniao_sorteia_codigo_da_gravacao()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.rito = 'completo'
     AND NEW.reuniao_codigo_gravacao IS NULL
     AND NEW.reuniao_concluida_em IS NULL
     AND NEW.encerrado_em IS NULL THEN
    NEW.reuniao_codigo_gravacao := conduta_codigo_da_gravacao_novo();
  END IF;
  RETURN NEW;
END;
$$;

-- Só o backend (service_role) cria depoimento e caso; o sorteio não abre
-- para o navegador pela API do Supabase.
REVOKE EXECUTE ON FUNCTION conduta_codigo_da_gravacao_novo() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION conduta_depoimento_sorteia_codigo_da_gravacao() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION conduta_reuniao_sorteia_codigo_da_gravacao() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE EXECUTE ON FUNCTION conduta_codigo_da_gravacao_novo() FROM anon;
    REVOKE EXECUTE ON FUNCTION conduta_depoimento_sorteia_codigo_da_gravacao() FROM anon;
    REVOKE EXECUTE ON FUNCTION conduta_reuniao_sorteia_codigo_da_gravacao() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE EXECUTE ON FUNCTION conduta_codigo_da_gravacao_novo() FROM authenticated;
    REVOKE EXECUTE ON FUNCTION conduta_depoimento_sorteia_codigo_da_gravacao() FROM authenticated;
    REVOKE EXECUTE ON FUNCTION conduta_reuniao_sorteia_codigo_da_gravacao() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION conduta_codigo_da_gravacao_novo() TO service_role;
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_conduta_depoimento_codigo_da_gravacao ON conduta_depoimentos;
CREATE TRIGGER trg_conduta_depoimento_codigo_da_gravacao
  BEFORE INSERT ON conduta_depoimentos
  FOR EACH ROW
  EXECUTE FUNCTION conduta_depoimento_sorteia_codigo_da_gravacao();

DROP TRIGGER IF EXISTS trg_conduta_reuniao_codigo_da_gravacao ON conduta_casos;
CREATE TRIGGER trg_conduta_reuniao_codigo_da_gravacao
  BEFORE INSERT OR UPDATE OF rito ON conduta_casos
  FOR EACH ROW
  EXECUTE FUNCTION conduta_reuniao_sorteia_codigo_da_gravacao();

-- ---------- 4. O que está em aberto ganha o código agora ----------
-- Um por vez, para o sorteio de cada um já ver o código do anterior.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT id FROM conduta_depoimentos
    WHERE concluido_em IS NULL AND codigo_gravacao IS NULL
  LOOP
    UPDATE conduta_depoimentos
      SET codigo_gravacao = conduta_codigo_da_gravacao_novo()
      WHERE id = r.id;
  END LOOP;
  FOR r IN
    SELECT id FROM conduta_casos
    WHERE rito = 'completo'
      AND reuniao_concluida_em IS NULL
      AND encerrado_em IS NULL
      AND reuniao_codigo_gravacao IS NULL
  LOOP
    UPDATE conduta_casos
      SET reuniao_codigo_gravacao = conduta_codigo_da_gravacao_novo()
      WHERE id = r.id;
  END LOOP;
END $$;

COMMIT;


-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (255) ON CONFLICT (numero) DO NOTHING;
