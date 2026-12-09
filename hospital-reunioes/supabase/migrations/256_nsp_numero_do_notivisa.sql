-- =====================================================
-- Migration 256: o número do Notivisa na notificação externa (issue #2535,
-- PRD #2475)
-- =====================================================
-- O que entra em `nsp_notificacoes_externas` (migration 208):
--   1. o número que o Notivisa deu à notificação, colado pela Presidência
--      depois de preencher o formulário do Núcleo pela Ficha do Notivisa;
--   2. quem colou e quando. Com o número, a linha passa a `enviada` e o caso
--      sai da fila "A notificar na Anvisa".
--
-- Nenhuma tabela nova: `nsp_notificacoes_externas` já tem RLS ligado e sem
-- política. Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

ALTER TABLE nsp_notificacoes_externas ADD COLUMN IF NOT EXISTS numero_notivisa TEXT;
ALTER TABLE nsp_notificacoes_externas ADD COLUMN IF NOT EXISTS enviada_em TIMESTAMPTZ;
ALTER TABLE nsp_notificacoes_externas
  ADD COLUMN IF NOT EXISTS enviada_por VARCHAR(10) REFERENCES participantes(id) ON DELETE RESTRICT;

ALTER TABLE nsp_notificacoes_externas DROP CONSTRAINT IF EXISTS nsp_notificacoes_externas_numero_notivisa_check;
ALTER TABLE nsp_notificacoes_externas
  ADD CONSTRAINT nsp_notificacoes_externas_numero_notivisa_check
  CHECK (numero_notivisa IS NULL OR char_length(btrim(numero_notivisa)) BETWEEN 1 AND 40);

-- A linha pendente não tem número; a enviada tem o número e a data.
ALTER TABLE nsp_notificacoes_externas DROP CONSTRAINT IF EXISTS nsp_notificacoes_externas_numero_do_estado_check;
ALTER TABLE nsp_notificacoes_externas
  ADD CONSTRAINT nsp_notificacoes_externas_numero_do_estado_check
  CHECK (estado <> 'pendente' OR numero_notivisa IS NULL);

CREATE INDEX IF NOT EXISTS idx_nsp_notificacoes_externas_enviada_por
  ON nsp_notificacoes_externas (enviada_por);

COMMENT ON COLUMN nsp_notificacoes_externas.numero_notivisa IS
  'O número que o Notivisa deu à notificação, colado pela Presidência pela Ficha do Notivisa. Issue #2535.';
COMMENT ON COLUMN nsp_notificacoes_externas.enviada_em IS
  'Quando a Presidência colou o número do Notivisa. Issue #2535.';
COMMENT ON COLUMN nsp_notificacoes_externas.enviada_por IS
  'Quem colou o número do Notivisa. Issue #2535.';

COMMIT;

-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (256) ON CONFLICT (numero) DO NOTHING;
