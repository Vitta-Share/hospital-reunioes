-- =====================================================
-- Migration 245: o Paciente da notificação, as marcas de "não informado" e
-- o tipo do Notivisa (issue #2527, PRD #2475, ADR 0119 decisões 1, 2 e 5)
-- =====================================================
-- O que entra:
--   1. na notificação, a resposta a "O incidente envolveu um paciente?"
--      (`envolveu_paciente`, nula enquanto ninguém respondeu), as marcas de
--      "não informado" dos Dados mínimos (`nao_informados`) e o tipo e a
--      sublista do Notivisa, ao lado da categoria atual, que só sai na fatia
--      do agente;
--   2. o Paciente da notificação numa tabela própria, fora do relato e da
--      trilha de edição: nome, leito e atendimento, pelo menos um deles.
--      Quem lê é o backend, que só entrega à Presidência, a quem investiga e
--      ao Acesso pleno; o paciente nunca vai ao agente nem ao Notivisa.
--
-- RLS ligado e sem política na tabela nova, e nem o anon nem o authenticated
-- têm privilégio nela: só o backend, com a service_role, lê e grava.
-- Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

-- ---------- 1. A notificação ----------
ALTER TABLE nsp_notificacoes ADD COLUMN IF NOT EXISTS envolveu_paciente BOOLEAN;
ALTER TABLE nsp_notificacoes ADD COLUMN IF NOT EXISTS nao_informados TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE nsp_notificacoes ADD COLUMN IF NOT EXISTS notivisa_tipo TEXT;
ALTER TABLE nsp_notificacoes ADD COLUMN IF NOT EXISTS notivisa_sublista JSONB;

ALTER TABLE nsp_notificacoes DROP CONSTRAINT IF EXISTS nsp_notificacoes_nao_informados_check;
ALTER TABLE nsp_notificacoes
  ADD CONSTRAINT nsp_notificacoes_nao_informados_check
  CHECK (nao_informados <@ ARRAY['o_que_aconteceu', 'setor', 'data', 'plantao', 'paciente', 'ate_onde_chegou', 'gravidade']::TEXT[]);

ALTER TABLE nsp_notificacoes DROP CONSTRAINT IF EXISTS nsp_notificacoes_notivisa_tipo_check;
ALTER TABLE nsp_notificacoes
  ADD CONSTRAINT nsp_notificacoes_notivisa_tipo_check
  CHECK (notivisa_tipo IS NULL OR char_length(btrim(notivisa_tipo)) BETWEEN 1 AND 200);

ALTER TABLE nsp_notificacoes DROP CONSTRAINT IF EXISTS nsp_notificacoes_notivisa_sublista_check;
ALTER TABLE nsp_notificacoes
  ADD CONSTRAINT nsp_notificacoes_notivisa_sublista_check
  CHECK (notivisa_sublista IS NULL OR jsonb_typeof(notivisa_sublista) = 'object');

COMMENT ON COLUMN nsp_notificacoes.envolveu_paciente IS
  'A resposta a "O incidente envolveu um paciente?" (ADR 0119, decisão 2). Nula: ninguém respondeu. Quem é o paciente fica em nsp_pacientes_da_notificacao.';
COMMENT ON COLUMN nsp_notificacoes.nao_informados IS
  'Os campos dos Dados mínimos que quem enviou marcou como "não informado" (ADR 0119, decisão 1). Campo vazio sem marca é ausente.';
COMMENT ON COLUMN nsp_notificacoes.notivisa_tipo IS
  'O tipo de incidente do formulário do Núcleo no Notivisa, com o texto exato da tabela do Notivisa do backend (ADR 0119, decisão 5).';
COMMENT ON COLUMN nsp_notificacoes.notivisa_sublista IS
  'As respostas da sublista do tipo no Notivisa: pergunta e opção, com o texto exato da tabela do Notivisa do backend.';

-- ---------- 2. O Paciente da notificação ----------
CREATE TABLE IF NOT EXISTS nsp_pacientes_da_notificacao (
  notificacao_id  UUID PRIMARY KEY REFERENCES nsp_notificacoes(id) ON DELETE RESTRICT,
  nome            TEXT CHECK (nome IS NULL OR char_length(nome) <= 200),
  leito           TEXT CHECK (leito IS NULL OR char_length(leito) <= 60),
  atendimento     TEXT CHECK (atendimento IS NULL OR char_length(atendimento) <= 60),
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    char_length(btrim(coalesce(nome, ''))) > 0
    OR char_length(btrim(coalesce(leito, ''))) > 0
    OR char_length(btrim(coalesce(atendimento, ''))) > 0
  )
);

COMMENT ON TABLE nsp_pacientes_da_notificacao IS
  'O Paciente da notificação (ADR 0119, decisão 2): fora do relato, pelo menos um entre nome, leito e atendimento. Só a Presidência, quem investiga e o Acesso pleno veem, também na notificação anônima; nunca vai ao agente nem ao Notivisa. Issue #2527.';

ALTER TABLE nsp_pacientes_da_notificacao ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON nsp_pacientes_da_notificacao FROM anon, authenticated;

COMMIT;

-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (245) ON CONFLICT (numero) DO NOTHING;
