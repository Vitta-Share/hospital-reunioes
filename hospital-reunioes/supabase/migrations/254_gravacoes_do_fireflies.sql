-- =====================================================
-- Migration 254: o recibo de cada gravação do Fireflies
-- (issue #2598, PRD #2260, ADR 0114, decisões 6, 7 e 9)
-- =====================================================
-- O aviso `meeting.transcribed` do Fireflies chega em
-- `POST /api/webhooks/fireflies`, e cada gravação deixa um recibo aqui, um só
-- por `meeting_id`: é o recibo que impede a segunda Ata quando o Fireflies
-- avisa duas vezes ou reprocessa a gravação (decisão 6).
--
-- Estados:
--   recebida   o aviso chegou e o processamento começou;
--   entregue   a Transcrição entrou na Reunião do código (`id_reuniao`);
--   na_fila    não casou com nenhuma Reunião: o texto, a data, a hora, a
--              duração e o título ficam aqui até `expira_em` (15 dias);
--   do_comite  o título traz um código C: nada do conteúdo fica guardado até
--              o Comitê de Conduta ligar (ADR 0114, decisão 4);
--   apagada    o texto da fila foi apagado;
--   falhou     a leitura no Fireflies falhou.
-- `apagar_pendente` marca a gravação que o app não conseguiu apagar no
-- Fireflies depois de guardar o texto (decisão 9).
--
-- RLS default-deny (ADR 0002): só o backend, com a service_role, lê e grava.
-- Nenhuma policy de propósito. Rodar duas vezes é inofensivo.
-- Aplicar à mão no Studio: o deploy não aplica SQL.
-- =====================================================

BEGIN;

CREATE TABLE IF NOT EXISTS gravacoes_do_fireflies (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  meeting_id       TEXT NOT NULL,
  estado           TEXT NOT NULL DEFAULT 'recebida',
  id_reuniao       VARCHAR(20) REFERENCES reunioes(id_reuniao) ON DELETE SET NULL,
  apagar_pendente  BOOLEAN NOT NULL DEFAULT FALSE,
  apagada_no_fireflies_em TIMESTAMPTZ,
  titulo           TEXT,
  texto            TEXT,
  data             DATE,
  hora             TIME,
  duracao_minutos  NUMERIC,
  expira_em        TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT gravacoes_do_fireflies_meeting_id_unico UNIQUE (meeting_id),
  CONSTRAINT gravacoes_do_fireflies_estado_check CHECK (
    estado IN ('recebida', 'entregue', 'na_fila', 'do_comite', 'apagada', 'falhou')
  ),
  -- A gravação do Comitê não guarda título nem texto (ADR 0114, decisão 4).
  CONSTRAINT gravacoes_do_fireflies_comite_sem_conteudo CHECK (
    estado <> 'do_comite' OR (titulo IS NULL AND texto IS NULL)
  )
);

COMMENT ON TABLE gravacoes_do_fireflies IS
  'Recibo de cada gravação do Fireflies, um por meeting_id (ADR 0114, decisão 6). Issue #2598.';

CREATE INDEX IF NOT EXISTS idx_gravacoes_do_fireflies_id_reuniao ON gravacoes_do_fireflies (id_reuniao);
CREATE INDEX IF NOT EXISTS idx_gravacoes_do_fireflies_na_fila
  ON gravacoes_do_fireflies (expira_em) WHERE estado = 'na_fila';
CREATE INDEX IF NOT EXISTS idx_gravacoes_do_fireflies_apagar_pendente
  ON gravacoes_do_fireflies (meeting_id) WHERE apagar_pendente;

ALTER TABLE gravacoes_do_fireflies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gravacoes_do_fireflies FROM anon, authenticated;

COMMIT;

-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (254) ON CONFLICT (numero) DO NOTHING;
