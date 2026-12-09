-- =====================================================
-- Migration 251: o Código da gravação da Reunião
-- (issue #2597, PRD #2260, ADR 0114, decisão 7)
-- =====================================================
-- Quem grava no Fireflies digita o código no título da Gravação, e a
-- Transcrição chega sozinha à Reunião (as próximas fatias). O código é a letra
-- do módulo (R em Reuniões, N no Núcleo, que é a Reunião com `colegiado_id`),
-- hífen e cinco números: quatro sorteados e o último conferindo os outros pelo
-- Luhn (o mesmo de `app/services/codigo_da_gravacao.py`).
--
-- O que entra:
--   1. a coluna `codigo_gravacao`, única e na forma letra, hífen, cinco números;
--   2. o sorteio no banco: toda Reunião que nasce agendada (PROGRAMADA) ganha
--      o código no insert, sorteado de novo enquanto ele já existir. Fica no
--      banco porque cinco caminhos do backend criam Reunião agendada;
--   3. as Reuniões agendadas que ainda vão acontecer (hoje ou depois, no fuso
--      de São Paulo, sem as apagadas) ganham o código agora.
--
-- Nenhuma tabela nova: a RLS de `reunioes` continua valendo.
-- Tudo idempotente: rodar duas vezes é inofensivo e não troca código já dado.
-- Aplicar à mão no Studio: o deploy não aplica SQL.
-- =====================================================

BEGIN;

-- ---------- 1. A coluna ----------
ALTER TABLE reunioes ADD COLUMN IF NOT EXISTS codigo_gravacao TEXT;

COMMENT ON COLUMN reunioes.codigo_gravacao IS
  'Código da gravação (ADR 0114, decisão 7): letra do módulo (R Reuniões, N Núcleo), hífen e cinco números, o último conferindo os outros pelo Luhn. Sorteado quando a Reunião nasce agendada. Nulo nas Reuniões antigas.';

ALTER TABLE reunioes DROP CONSTRAINT IF EXISTS reunioes_codigo_gravacao_forma_check;
ALTER TABLE reunioes
  ADD CONSTRAINT reunioes_codigo_gravacao_forma_check
  CHECK (codigo_gravacao IS NULL OR codigo_gravacao ~ '^[RN]-[0-9]{5}$');

CREATE UNIQUE INDEX IF NOT EXISTS uq_reunioes_codigo_gravacao ON reunioes (codigo_gravacao);

-- ---------- 2. O sorteio ----------
-- Um código novo da letra pedida, ainda sem dono. Desiste depois de 100
-- sorteios (só acontece com quase todos os 10 mil códigos da letra usados).
CREATE OR REPLACE FUNCTION codigo_da_gravacao_novo(letra TEXT)
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
SET search_path = public
AS $$
DECLARE
  quatro TEXT;
  soma INT;
  d INT;
  candidato TEXT;
BEGIN
  FOR tentativa IN 1..100 LOOP
    quatro := lpad(floor(random() * 10000)::INT::TEXT, 4, '0');
    soma := 0;
    -- Luhn: da direita para a esquerda, o primeiro dígito é dobrado.
    FOR i IN 0..3 LOOP
      d := substr(quatro, 4 - i, 1)::INT;
      IF i % 2 = 0 THEN
        d := d * 2;
        IF d > 9 THEN
          d := d - 9;
        END IF;
      END IF;
      soma := soma + d;
    END LOOP;
    candidato := letra || '-' || quatro || ((10 - soma % 10) % 10)::TEXT;
    IF NOT EXISTS (SELECT 1 FROM reunioes WHERE codigo_gravacao = candidato) THEN
      RETURN candidato;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'Sem Código da gravação livre para a letra %', letra;
END;
$$;

CREATE OR REPLACE FUNCTION reunioes_sorteia_codigo_da_gravacao()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status_ata = 'PROGRAMADA' AND NEW.codigo_gravacao IS NULL THEN
    NEW.codigo_gravacao := codigo_da_gravacao_novo(
      CASE WHEN NEW.colegiado_id IS NOT NULL THEN 'N' ELSE 'R' END
    );
  END IF;
  RETURN NEW;
END;
$$;

-- Só o backend (service_role) cria Reunião; o sorteio não abre para o
-- navegador pela API do Supabase.
REVOKE EXECUTE ON FUNCTION codigo_da_gravacao_novo(TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION reunioes_sorteia_codigo_da_gravacao() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE EXECUTE ON FUNCTION codigo_da_gravacao_novo(TEXT) FROM anon;
    REVOKE EXECUTE ON FUNCTION reunioes_sorteia_codigo_da_gravacao() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE EXECUTE ON FUNCTION codigo_da_gravacao_novo(TEXT) FROM authenticated;
    REVOKE EXECUTE ON FUNCTION reunioes_sorteia_codigo_da_gravacao() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION codigo_da_gravacao_novo(TEXT) TO service_role;
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_reunioes_codigo_da_gravacao ON reunioes;
CREATE TRIGGER trg_reunioes_codigo_da_gravacao
  BEFORE INSERT ON reunioes
  FOR EACH ROW
  EXECUTE FUNCTION reunioes_sorteia_codigo_da_gravacao();

-- ---------- 3. As Reuniões agendadas que ainda vão acontecer ----------
-- Uma por vez, para o sorteio de cada uma já ver o código da anterior.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT id_reuniao, colegiado_id FROM reunioes
    WHERE status_ata = 'PROGRAMADA'
      AND deleted_at IS NULL
      AND codigo_gravacao IS NULL
      AND data >= (now() AT TIME ZONE 'America/Sao_Paulo')::date
  LOOP
    UPDATE reunioes
      SET codigo_gravacao = codigo_da_gravacao_novo(CASE WHEN r.colegiado_id IS NOT NULL THEN 'N' ELSE 'R' END)
      WHERE id_reuniao = r.id_reuniao;
  END LOOP;
END $$;

COMMIT;


-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (251) ON CONFLICT (numero) DO NOTHING;
