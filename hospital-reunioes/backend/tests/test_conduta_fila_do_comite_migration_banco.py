"""A migration 260, a fila Gravações do Comitê sem destino, num Postgres de
verdade (issue #2608, ADR 0115, decisão 8).

Prova no banco: a RLS ligada sem policy (o navegador não lê nem grava), uma
linha só por `meeting_id`, a linha sem arquivo nenhum recusada e a coluna do
áudio sem código no depoimento. Sem `initdb` na máquina o teste pula; no CI ele
falha, para não ficar verde sobre nada.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

MIGRATION = Path(__file__).resolve().parents[2] / "supabase" / "migrations" / "260_conduta_fila_do_comite.sql"

ESQUEMA_ANTERIOR = """
DO $$ BEGIN
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE migracoes_aplicadas (numero INT PRIMARY KEY);
CREATE TABLE conduta_depoimentos (id UUID PRIMARY KEY DEFAULT gen_random_uuid());
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role, anon, authenticated;
-- Como o Supabase: toda tabela nova nasce com GRANT para o navegador.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
"""

UMA_LINHA = (
    "INSERT INTO conduta_gravacoes_sem_destino (meeting_id, transcricao_path, expira_em) "
    "VALUES ('{mid}', 'fila-do-comite/x', now() + interval '15 days')"
)


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar a migration da fila do Comitê no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54260"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        migration = MIGRATION.read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)  # rodar duas vezes é inofensivo
        pg.ok("GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role")
        yield pg
    finally:
        pg.descer()


def test_o_navegador_nao_le_nem_grava_a_fila_do_comite(banco):
    assert banco.ok("SELECT relrowsecurity FROM pg_class WHERE relname = 'conduta_gravacoes_sem_destino'") == "t"
    assert banco.ok("SELECT count(*) FROM pg_policies WHERE tablename = 'conduta_gravacoes_sem_destino'") == "0"
    for papel in ("anon", "authenticated"):
        lida = banco.sql("SELECT * FROM conduta_gravacoes_sem_destino", papel=papel)
        assert lida.returncode != 0
        assert "permission denied" in lida.stderr
        gravada = banco.sql(UMA_LINHA.format(mid=f"M-{papel}"), papel=papel)
        assert gravada.returncode != 0


def test_o_backend_grava_uma_linha_por_gravacao(banco):
    banco.ok(UMA_LINHA.format(mid="M-UNICO"))
    r = banco.sql(UMA_LINHA.format(mid="M-UNICO"))
    assert r.returncode != 0
    assert "duplicate key" in r.stderr


def test_a_linha_sem_texto_nem_audio_e_recusada(banco):
    r = banco.sql(
        "INSERT INTO conduta_gravacoes_sem_destino (meeting_id, expira_em) VALUES ('M-VAZIA', now())",
    )
    assert r.returncode != 0
    assert "conduta_gravacoes_sem_destino_com_conteudo" in r.stderr


def test_o_depoimento_guarda_quando_o_audio_ficou_sem_codigo(banco):
    banco.ok("INSERT INTO conduta_depoimentos (audio_sem_codigo_em) VALUES (now())")
    assert banco.ok("SELECT count(*) FROM conduta_depoimentos WHERE audio_sem_codigo_em IS NOT NULL") == "1"
