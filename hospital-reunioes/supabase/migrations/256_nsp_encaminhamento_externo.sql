-- =====================================================
-- Migration 256: o encaminhamento da notificação externa à Farmácia, à CCIH
-- e à Agência Transfusional (issue #2533, PRD #2475)
-- =====================================================
-- O que entra:
--   1. `nsp_encaminhamentos_externos`: um por caso cujo sistema de destino é
--      externo (medicamento, infeccao, transfusao). Guarda o setor, a quem o
--      e-mail foi (titular vigente, gestor ou a Presidência do Núcleo), o
--      prazo (o prazo legal da notificação externa do caso), o ok com o número
--      do sistema de destino e quem deu o ok, e os carimbos da escada de
--      cobrança (véspera, vencimento e Diretoria Executiva);
--   2. o registro de e-mail do Núcleo (`nsp_avisos`) ganha os marcos
--      `notificacao_externa_setor` (o e-mail ao responsável do setor, que não
--      é cadastro de pessoa: o endereço vai no registro) e
--      `notificacao_externa_nucleo` (o e-mail à Presidência e à Diretoria
--      Executiva, nominal). Somados aos que a constraint já aceita, lidos
--      dela, para não desfazer o marco que outra migration da leva tenha
--      somado;
--   3. o e-mail ao setor sai sem `destinatario_id`: a regra do destinatário
--      ganha esse caso, somada à que já vale.
--
-- RLS ligado e sem política na tabela nova: só o backend, com a service_role,
-- lê e grava. Rodar duas vezes é inofensivo. Aplicar à mão no Studio.
-- =====================================================

BEGIN;

-- ---------- 1. O encaminhamento da notificação externa ----------
CREATE TABLE IF NOT EXISTS nsp_encaminhamentos_externos (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notificacao_id         UUID NOT NULL UNIQUE REFERENCES nsp_notificacoes(id) ON DELETE RESTRICT,
  destino                TEXT NOT NULL CHECK (destino IN ('medicamento', 'infeccao', 'transfusao')),
  setor                  TEXT NOT NULL CHECK (char_length(btrim(setor)) BETWEEN 1 AND 200),
  destinatario_nome      TEXT NOT NULL CHECK (char_length(destinatario_nome) <= 200),
  destinatario_email     TEXT CHECK (destinatario_email IS NULL OR char_length(btrim(destinatario_email)) BETWEEN 3 AND 320),
  papel                  TEXT NOT NULL CHECK (papel IN ('titular', 'gestor', 'presidencia')),
  enviado_em             TIMESTAMPTZ NOT NULL DEFAULT now(),
  prazo_em               TIMESTAMPTZ,
  numero_no_destino      TEXT CHECK (numero_no_destino IS NULL OR char_length(btrim(numero_no_destino)) BETWEEN 1 AND 60),
  ok_em                  TIMESTAMPTZ,
  ok_por                 VARCHAR(10) REFERENCES participantes(id) ON DELETE RESTRICT,
  vespera_avisada_em     TIMESTAMPTZ,
  vencimento_cobrado_em  TIMESTAMPTZ,
  diretoria_avisada_em   TIMESTAMPTZ,
  criado_em              TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- O ok vem inteiro: número, quem e quando.
  CHECK ((ok_em IS NULL) = (numero_no_destino IS NULL) AND (ok_em IS NULL) = (ok_por IS NULL)),
  -- Transfusão fica com a Presidência (a Agência é terceirizada).
  CHECK (destino <> 'transfusao' OR papel = 'presidencia'),
  -- O setor recebe pelo e-mail do cadastro; a Presidência, pelo dela.
  CHECK ((papel = 'presidencia') = (destinatario_email IS NULL))
);

COMMENT ON TABLE nsp_encaminhamentos_externos IS
  'O encaminhamento da notificação externa: medicamento à Farmácia (VigiMed), infecção à CCIH e transfusão à Agência Transfusional, que fica com a Presidência. O ok exige login e o número do sistema de destino. Issue #2533.';
COMMENT ON COLUMN nsp_encaminhamentos_externos.prazo_em IS
  'O prazo legal da notificação externa do caso (nsp_prazos_do_caso). Nulo quando o caso não tem esse prazo: sem prazo, sem cobrança.';
COMMENT ON COLUMN nsp_encaminhamentos_externos.numero_no_destino IS
  'O número da notificação no sistema de destino (VigiMed, sistema da CCIH ou hemovigilância), informado no ok.';

-- Os que ainda esperam o ok, lidos pela cobrança a cada 10 minutos.
CREATE INDEX IF NOT EXISTS idx_nsp_encaminhamentos_externos_sem_ok
  ON nsp_encaminhamentos_externos (prazo_em)
  WHERE ok_em IS NULL AND diretoria_avisada_em IS NULL;

ALTER TABLE nsp_encaminhamentos_externos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON nsp_encaminhamentos_externos FROM anon, authenticated;

-- ---------- 2. Os marcos do e-mail ao setor e ao Núcleo ----------
DO $$
DECLARE
  definicao TEXT;
  marco TEXT;
BEGIN
  FOREACH marco IN ARRAY ARRAY['notificacao_externa_setor', 'notificacao_externa_nucleo'] LOOP
    SELECT pg_get_constraintdef(oid) INTO definicao
      FROM pg_constraint
     WHERE conrelid = 'nsp_avisos'::regclass AND conname = 'nsp_avisos_marco_check';
    IF definicao IS NULL THEN
      RAISE EXCEPTION 'nsp_avisos_marco_check não existe: rode antes a migration 182.';
    END IF;
    IF position(quote_literal(marco) IN definicao) = 0 THEN
      EXECUTE 'ALTER TABLE nsp_avisos DROP CONSTRAINT nsp_avisos_marco_check';
      EXECUTE 'ALTER TABLE nsp_avisos ADD CONSTRAINT nsp_avisos_marco_check '
        || replace(definicao, 'ARRAY[', 'ARRAY[' || quote_literal(marco) || '::text, ');
    END IF;
  END LOOP;
END
$$;

-- ---------- 3. O e-mail ao setor sai sem destinatario_id ----------
DO $$
DECLARE
  definicao TEXT;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO definicao
    FROM pg_constraint
   WHERE conrelid = 'nsp_avisos'::regclass AND conname = 'nsp_avisos_destinatario_check';
  IF definicao IS NULL THEN
    RAISE EXCEPTION 'nsp_avisos_destinatario_check não existe: rode antes a migration 182.';
  END IF;
  IF position('''notificacao_externa_setor''' IN definicao) = 0 THEN
    EXECUTE 'ALTER TABLE nsp_avisos DROP CONSTRAINT nsp_avisos_destinatario_check';
    -- `definicao` é "CHECK (<regra>)": a regra nova entra somada à antiga.
    EXECUTE 'ALTER TABLE nsp_avisos ADD CONSTRAINT nsp_avisos_destinatario_check CHECK ('
      || substr(definicao, 7)
      || ' OR (marco = ''notificacao_externa_setor'' AND caso_id IS NOT NULL))';
  END IF;
END
$$;

COMMIT;

-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (256) ON CONFLICT (numero) DO NOTHING;
