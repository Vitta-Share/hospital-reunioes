-- =====================================================
-- Migration 262: a fila Gravações do Comitê sem destino
-- (issue #2608, PRD #2286, ADR 0115, decisões 8 e 15)
-- =====================================================
-- A gravação do Fireflies com código C que não casa com nenhum depoimento
-- em aberto (ou que chega com a chave FIREFLIES_COMITE_LIGADO desligada)
-- espera nesta fila, que só o Comitê vê. Texto e áudio ficam cifrados no
-- bucket privado do Canal; a linha guarda só o caminho, a data, a hora e a
-- duração, nunca o título. Puxar apaga a linha; o que ninguém puxa sai com
-- 15 dias.
--
-- O que entra:
--   1. a tabela `conduta_gravacoes_sem_destino`, com RLS default-deny (só a
--      service_role lê e grava);
--   2. a coluna `audio_sem_codigo_em` no depoimento: o depoimento que puxou
--      a transcrição da fila Transcrições sem destino, das Reuniões, fica com
--      o item do áudio em "Não se aplica".
--
-- Tudo idempotente. Aplicar à mão no Studio, depois da 261 (renumerada de 261 para 262: a 261 do NSP entrou junto, em outra Onda).
-- =====================================================

BEGIN;

-- ---------- 1. A fila do Comitê ----------
CREATE TABLE IF NOT EXISTS conduta_gravacoes_sem_destino (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id              TEXT NOT NULL,
  data                    DATE,
  hora                    TIME,
  duracao_minutos         NUMERIC,
  transcricao_path        TEXT,
  audio_path              TEXT,
  apagada_no_fireflies_em TIMESTAMPTZ,
  recebida_em             TIMESTAMPTZ NOT NULL DEFAULT now(),
  expira_em               TIMESTAMPTZ NOT NULL,
  CONSTRAINT conduta_gravacoes_sem_destino_meeting_id_unico UNIQUE (meeting_id),
  CONSTRAINT conduta_gravacoes_sem_destino_com_conteudo CHECK (
    transcricao_path IS NOT NULL OR audio_path IS NOT NULL
  )
);

COMMENT ON TABLE conduta_gravacoes_sem_destino IS
  'A fila Gravações do Comitê sem destino (ADR 0115, decisão 8; issue #2608). Texto e áudio cifrados no bucket do Canal, sem título. Some ao puxar ou com 15 dias.';

CREATE INDEX IF NOT EXISTS idx_conduta_gravacoes_sem_destino_expira_em
  ON conduta_gravacoes_sem_destino (expira_em);

ALTER TABLE conduta_gravacoes_sem_destino ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON conduta_gravacoes_sem_destino FROM anon, authenticated;

-- ---------- 2. O depoimento que veio da fila das Reuniões ----------
ALTER TABLE conduta_depoimentos ADD COLUMN IF NOT EXISTS audio_sem_codigo_em TIMESTAMPTZ;

COMMENT ON COLUMN conduta_depoimentos.audio_sem_codigo_em IS
  'Quando o depoimento puxou a transcrição da fila Transcrições sem destino (ADR 0115, decisão 8): o item do áudio fica "Não se aplica", com o motivo "A gravação chegou sem código."';

COMMIT;


-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (262) ON CONFLICT (numero) DO NOTHING;
