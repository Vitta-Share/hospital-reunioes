-- =====================================================
-- Migration 244: Canal de Conduta, a diretoria executiva nomeia os membros do
-- Comitê (issue #2318, emenda da ADR 0097, decisão 3)
-- =====================================================
-- O que muda:
--   1. o perfil `cadastro_de_membros` sai: quem o tinha fica sem perfil do
--      Canal. Quem nomeia e retira os membros do Comitê passa a ser a
--      diretoria executiva, e só ela;
--   2. o CHECK de `participantes.perfil_conduta` aceita só `presidente` e
--      `diretoria_executiva`, e o COMMENT da coluna diz o que cada um faz.
--
-- Nenhuma tabela nova e nenhuma policy nova: RLS segue default-deny.
-- Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

UPDATE participantes SET perfil_conduta = NULL WHERE perfil_conduta = 'cadastro_de_membros';

ALTER TABLE participantes DROP CONSTRAINT IF EXISTS participantes_perfil_conduta_check;
ALTER TABLE participantes
  ADD CONSTRAINT participantes_perfil_conduta_check
  CHECK (perfil_conduta IS NULL OR perfil_conduta IN ('presidente', 'diretoria_executiva'));

COMMENT ON COLUMN participantes.perfil_conduta IS
  'Canal de Conduta (ADR 0097, decisão 3; issues #1835 e #2318): presidente = só lê a Recomendação do Comitê; diretoria_executiva = nomeia os membros do Comitê, lê a Recomendação e registra a decisão da medida. Nenhum abre caso. Super admin não herda.';

COMMIT;

-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (244) ON CONFLICT (numero) DO NOTHING;
