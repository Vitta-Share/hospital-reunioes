-- =====================================================
-- Migration 253: a triagem do Núcleo no tipo do Notivisa (issue #2532,
-- PRD #2475)
-- =====================================================
-- O que entra em `nsp_triagens` (migration 188):
--   1. o tipo do formulário do Núcleo no Notivisa 2.21.6, a sublista
--      (pergunta e opção, com o texto exato da tabela do Notivisa do backend)
--      e o sistema de destino. A categoria antiga fica só para as linhas já
--      gravadas: deixa de ser obrigatória e nenhuma linha nova a preenche;
--   2. as perguntas de esclarecimento para quem investiga, que substituem as
--      perguntas a quem notificou (a coluna antiga fica, vazia nas linhas
--      novas, para o histórico das respostas já dadas).
--
-- Nenhuma tabela nova: `nsp_triagens` já tem RLS ligado e sem política.
-- Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

ALTER TABLE nsp_triagens ALTER COLUMN categoria DROP NOT NULL;

ALTER TABLE nsp_triagens ADD COLUMN IF NOT EXISTS notivisa_tipo TEXT;
ALTER TABLE nsp_triagens ADD COLUMN IF NOT EXISTS notivisa_sublista JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE nsp_triagens ADD COLUMN IF NOT EXISTS destino TEXT;
ALTER TABLE nsp_triagens ADD COLUMN IF NOT EXISTS perguntas_de_esclarecimento TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE nsp_triagens DROP CONSTRAINT IF EXISTS nsp_triagens_notivisa_tipo_check;
ALTER TABLE nsp_triagens
  ADD CONSTRAINT nsp_triagens_notivisa_tipo_check
  CHECK (notivisa_tipo IS NULL OR char_length(btrim(notivisa_tipo)) BETWEEN 1 AND 200);

ALTER TABLE nsp_triagens DROP CONSTRAINT IF EXISTS nsp_triagens_notivisa_sublista_check;
ALTER TABLE nsp_triagens
  ADD CONSTRAINT nsp_triagens_notivisa_sublista_check
  CHECK (jsonb_typeof(notivisa_sublista) = 'object');

ALTER TABLE nsp_triagens DROP CONSTRAINT IF EXISTS nsp_triagens_destino_check;
ALTER TABLE nsp_triagens
  ADD CONSTRAINT nsp_triagens_destino_check
  CHECK (destino IS NULL OR destino IN ('notivisa', 'medicamento', 'infeccao', 'transfusao', 'nenhum'));

-- Só o destino `notivisa` tem tipo.
ALTER TABLE nsp_triagens DROP CONSTRAINT IF EXISTS nsp_triagens_tipo_do_destino_check;
ALTER TABLE nsp_triagens
  ADD CONSTRAINT nsp_triagens_tipo_do_destino_check
  CHECK (notivisa_tipo IS NULL OR destino = 'notivisa');

ALTER TABLE nsp_triagens DROP CONSTRAINT IF EXISTS nsp_triagens_perguntas_de_esclarecimento_check;
ALTER TABLE nsp_triagens
  ADD CONSTRAINT nsp_triagens_perguntas_de_esclarecimento_check
  CHECK (cardinality(perguntas_de_esclarecimento) <= 3);

-- Toda linha nova tem a categoria antiga ou o destino.
ALTER TABLE nsp_triagens DROP CONSTRAINT IF EXISTS nsp_triagens_categoria_ou_destino_check;
ALTER TABLE nsp_triagens
  ADD CONSTRAINT nsp_triagens_categoria_ou_destino_check
  CHECK (categoria IS NOT NULL OR destino IS NOT NULL);

COMMENT ON COLUMN nsp_triagens.notivisa_tipo IS
  'O tipo do formulário do Núcleo no Notivisa 2.21.6, com o nome exato da tabela do Notivisa do backend. Nulo fora do destino notivisa. Issue #2532.';
COMMENT ON COLUMN nsp_triagens.notivisa_sublista IS
  'As respostas da sublista do tipo: pergunta e opção (lista no local da queda), com o texto exato da tabela do Notivisa. Issue #2532.';
COMMENT ON COLUMN nsp_triagens.destino IS
  'O sistema de destino: notivisa (formulário do Núcleo), medicamento (Farmácia, VigiMed), infeccao (CCIH), transfusao (Agência Transfusional) ou nenhum (não é do Núcleo). Issue #2532.';
COMMENT ON COLUMN nsp_triagens.perguntas_de_esclarecimento IS
  'As perguntas que o agente deixa para quem investiga, até três. Não vão a quem notificou. Issue #2532.';

COMMIT;

-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (253) ON CONFLICT (numero) DO NOTHING;
