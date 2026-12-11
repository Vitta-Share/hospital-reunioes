-- =====================================================
-- Migration 263: Canal de Conduta, o caso encaminhado pela Ouvidoria com os
-- Dados mínimos e, com o aceite, o contato de quem manifestou
-- (issue #2371, PRD #2367, ADR 0125, decisões 3, 4 e 7)
-- =====================================================
-- O que entra no caso que a Ouvidoria encaminha:
--   1. o contato de quem manifestou (e-mail e telefone), cifrado pela
--      aplicação, só quando a pessoa aceitou ser procurada pelo Comitê. O nome
--      vai na coluna que já existe, `relator_nome_cifrado` (migration 230);
--   2. os Dados mínimos do Canal (profissional citado, data, setor, fato e o
--      que ficou como não informado), num texto só, cifrado pela aplicação;
--   3. a eliminação do conteúdo ao fim da guarda (migration 242) passa a
--      apagar as duas colunas novas, e o caso já eliminado fica sem elas.
--      A função é a da 242, com as duas colunas a mais.
--
-- Só colunas novas numa tabela que já tem RLS default-deny (migration 175):
-- quem lê e grava continua sendo só o backend, com a service_role.
-- Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

ALTER TABLE conduta_casos
  ADD COLUMN IF NOT EXISTS relator_contato_cifrado TEXT,
  ADD COLUMN IF NOT EXISTS dados_minimos_cifrados  TEXT;

ALTER TABLE conduta_casos DROP CONSTRAINT IF EXISTS conduta_casos_relator_contato_check;
ALTER TABLE conduta_casos
  ADD CONSTRAINT conduta_casos_relator_contato_check
  CHECK (relator_contato_cifrado IS NULL OR relator_contato_cifrado LIKE 'v1:%');

ALTER TABLE conduta_casos DROP CONSTRAINT IF EXISTS conduta_casos_dados_minimos_check;
ALTER TABLE conduta_casos
  ADD CONSTRAINT conduta_casos_dados_minimos_check
  CHECK (dados_minimos_cifrados IS NULL OR dados_minimos_cifrados LIKE 'v1:%');

COMMENT ON COLUMN conduta_casos.relator_contato_cifrado IS
  'Contato de quem manifestou na Ouvidoria, cifrado pela aplicação. Só com o aceite de ser procurado pelo Comitê. Issue #2371.';
COMMENT ON COLUMN conduta_casos.dados_minimos_cifrados IS
  'Dados mínimos do caso encaminhado pela Ouvidoria (profissional, data, setor, fato e não informados), JSON cifrado pela aplicação. Issue #2371.';

-- A eliminação ao fim da guarda apaga também as duas colunas novas.
CREATE OR REPLACE FUNCTION conduta_eliminar_conteudo_do_caso(p_caso_id UUID)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  caso conduta_casos%ROWTYPE;
  hoje DATE := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  guardar_ate DATE;
  tabela TEXT;
  -- Toda tabela de onde sai conteúdo do caso.
  tabelas TEXT[] := ARRAY[
    'conduta_casos',
    'conduta_assinaturas',
    'conduta_depoimento_arquivos',
    'conduta_depoimento_conferencia',
    'conduta_depoimento_termos',
    'conduta_depoimentos',
    'conduta_contestacao_votos',
    'conduta_contestacoes',
    'conduta_participacao_votos',
    'conduta_contestacoes_de_participacao',
    'conduta_sugestao_respostas',
    'conduta_sugestoes',
    'conduta_afastamentos',
    'conduta_citados',
    'conduta_notas_nsp',
    'conduta_relatorios',
    'conduta_selos',
    'conduta_entregas_do_parecer',
    'conduta_votos',
    'conduta_trava_preenchimentos',
    'conduta_trava_confirmacoes',
    'conduta_ciencias_do_codigo',
    'conduta_atas',
    'conduta_reuniao_transcricoes',
    'conduta_reuniao_conferencia',
    'conduta_retornos',
    'conduta_decisoes_da_medida',
    'conduta_comunicacoes_da_medida',
    'conduta_correcoes_sugeridas',
    'conduta_correcoes',
    'conduta_relato_anexos',
    'conduta_mensagens',
    'conduta_verificacoes_de_retaliacao'
  ];
BEGIN
  SELECT * INTO caso FROM conduta_casos WHERE id = p_caso_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Caso do Canal de Conduta inexistente' USING ERRCODE = 'no_data_found';
  END IF;
  IF caso.eliminado_em IS NOT NULL THEN
    RETURN caso.eliminado_em;
  END IF;
  IF caso.congelado_em IS NOT NULL THEN
    RAISE EXCEPTION 'Caso congelado não é eliminado' USING ERRCODE = 'check_violation';
  END IF;
  IF caso.encerrado_em IS NULL THEN
    RAISE EXCEPTION 'Só o caso encerrado é eliminado' USING ERRCODE = 'check_violation';
  END IF;
  guardar_ate := (
    (caso.encerrado_em AT TIME ZONE 'America/Sao_Paulo')::date
    + CASE WHEN caso.desfecho = 'encaminhado' THEN interval '1 year' ELSE interval '5 years' END
  )::date;
  IF hoje <= guardar_ate THEN
    RAISE EXCEPTION 'A guarda do caso vai até %', guardar_ate USING ERRCODE = 'check_violation';
  END IF;

  FOREACH tabela IN ARRAY tabelas LOOP
    EXECUTE format('ALTER TABLE %I DISABLE TRIGGER USER', tabela);
  END LOOP;

  UPDATE conduta_casos
     SET relato_cifrado = NULL,
         relator_nome_cifrado = NULL,
         relator_contato_cifrado = NULL,
         dados_minimos_cifrados = NULL,
         prorrogacao_cifrada = NULL,
         orientacao_cifrada = NULL,
         medida_cifrada = NULL,
         retorno_aprovado_id = NULL,
         eliminado_em = now()
   WHERE id = p_caso_id;

  DELETE FROM conduta_assinaturas WHERE caso_id = p_caso_id;
  DELETE FROM conduta_depoimento_arquivos
   WHERE depoimento_id IN (SELECT id FROM conduta_depoimentos WHERE caso_id = p_caso_id);
  DELETE FROM conduta_depoimento_conferencia
   WHERE depoimento_id IN (SELECT id FROM conduta_depoimentos WHERE caso_id = p_caso_id);
  DELETE FROM conduta_depoimento_termos
   WHERE depoimento_id IN (SELECT id FROM conduta_depoimentos WHERE caso_id = p_caso_id);
  DELETE FROM conduta_depoimentos WHERE caso_id = p_caso_id;
  DELETE FROM conduta_contestacao_votos
   WHERE contestacao_id IN (SELECT id FROM conduta_contestacoes WHERE caso_id = p_caso_id);
  DELETE FROM conduta_contestacoes WHERE caso_id = p_caso_id;
  DELETE FROM conduta_participacao_votos
   WHERE contestacao_id IN (SELECT id FROM conduta_contestacoes_de_participacao WHERE caso_id = p_caso_id);
  DELETE FROM conduta_contestacoes_de_participacao WHERE caso_id = p_caso_id;
  DELETE FROM conduta_sugestao_respostas WHERE caso_id = p_caso_id;
  DELETE FROM conduta_sugestoes WHERE caso_id = p_caso_id;
  DELETE FROM conduta_afastamentos WHERE caso_id = p_caso_id;
  -- O Citado ligado ao cadastro continua barrado no caso; o nome some.
  DELETE FROM conduta_citados WHERE caso_id = p_caso_id AND participante_id IS NULL;
  UPDATE conduta_citados SET nome_cifrado = NULL WHERE caso_id = p_caso_id;
  DELETE FROM conduta_notas_nsp WHERE caso_id = p_caso_id;
  DELETE FROM conduta_relatorios WHERE caso_id = p_caso_id;
  DELETE FROM conduta_selos WHERE caso_id = p_caso_id;
  DELETE FROM conduta_entregas_do_parecer WHERE caso_id = p_caso_id;
  DELETE FROM conduta_votos WHERE caso_id = p_caso_id;
  DELETE FROM conduta_trava_preenchimentos WHERE caso_id = p_caso_id;
  DELETE FROM conduta_trava_confirmacoes WHERE caso_id = p_caso_id;
  DELETE FROM conduta_ciencias_do_codigo WHERE caso_id = p_caso_id;
  DELETE FROM conduta_atas WHERE caso_id = p_caso_id;
  DELETE FROM conduta_reuniao_transcricoes WHERE caso_id = p_caso_id;
  DELETE FROM conduta_reuniao_conferencia WHERE caso_id = p_caso_id;
  DELETE FROM conduta_comunicacoes_da_medida WHERE caso_id = p_caso_id;
  DELETE FROM conduta_decisoes_da_medida WHERE caso_id = p_caso_id;
  DELETE FROM conduta_retornos WHERE caso_id = p_caso_id;
  DELETE FROM conduta_correcoes WHERE caso_id = p_caso_id;
  DELETE FROM conduta_correcoes_sugeridas WHERE caso_id = p_caso_id;
  DELETE FROM conduta_relato_anexos WHERE caso_id = p_caso_id;
  DELETE FROM conduta_mensagens WHERE caso_id = p_caso_id;
  DELETE FROM conduta_verificacoes_de_retaliacao WHERE caso_id = p_caso_id;

  FOREACH tabela IN ARRAY tabelas LOOP
    EXECUTE format('ALTER TABLE %I ENABLE TRIGGER USER', tabela);
  END LOOP;

  RETURN now();
END;
$$;

COMMENT ON FUNCTION conduta_eliminar_conteudo_do_caso(UUID) IS
  'Elimina o conteúdo do caso do Canal de Conduta ao fim da guarda (issue #1838): confere o prazo, recusa o congelado, apaga o conteúdo e marca eliminado_em. A trilha fica. Desde a migration 263 apaga também o contato e os Dados mínimos vindos da Ouvidoria (issue #2371).';

REVOKE ALL ON FUNCTION conduta_eliminar_conteudo_do_caso(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION conduta_eliminar_conteudo_do_caso(UUID) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION conduta_eliminar_conteudo_do_caso(UUID) TO service_role;

-- O caso que já foi eliminado não guarda contato nem Dados mínimos.
UPDATE conduta_casos
   SET relator_contato_cifrado = NULL,
       dados_minimos_cifrados = NULL
 WHERE eliminado_em IS NOT NULL
   AND (relator_contato_cifrado IS NOT NULL OR dados_minimos_cifrados IS NOT NULL);

COMMIT;

-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (263) ON CONFLICT (numero) DO NOTHING;
