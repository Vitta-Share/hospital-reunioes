"""A migration 254, o recibo das gravações do Fireflies, num Postgres de
verdade (issue #2598, ADR 0114, decisão 6).

Prova no banco: um recibo só por `meeting_id`, a RLS ligada sem policy (o
navegador não lê nem grava), o estado fora da lista recusado e a gravação do
Comitê sem título nem texto. Sem `initdb` na máquina o teste pula; no CI ele
falha, para não ficar verde sobre nada.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

MIGRATION = Path(__file__).resolve().parents[2] / "supabase" / "migrations" / "254_gravacoes_do_fireflies.sql"

ESQUEMA_ANTERIOR = """
DO $$ BEGIN
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE migracoes_aplicadas (numero INT PRIMARY KEY);
CREATE TABLE reunioes (id_reuniao VARCHAR(20) PRIMARY KEY);
INSERT INTO reunioes (id_reuniao) VALUES ('REU-1');
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role, anon, authenticated;
"""


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar a migration do recibo do Fireflies no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54254"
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


def test_o_mesmo_meeting_id_tem_um_recibo_so(banco):
    banco.ok("INSERT INTO gravacoes_do_fireflies (meeting_id) VALUES ('M-UNICO')")
    r = banco.sql("INSERT INTO gravacoes_do_fireflies (meeting_id) VALUES ('M-UNICO')")
    assert r.returncode != 0
    assert "duplicate key" in r.stderr


def test_o_navegador_nao_le_nem_grava_o_recibo(banco):
    assert banco.ok("SELECT relrowsecurity FROM pg_class WHERE relname = 'gravacoes_do_fireflies'") == "t"
    assert banco.ok("SELECT count(*) FROM pg_policies WHERE tablename = 'gravacoes_do_fireflies'") == "0"
    for papel in ("anon", "authenticated"):
        lida = banco.sql("SELECT * FROM gravacoes_do_fireflies", papel=papel)
        assert lida.returncode != 0
        assert "permission denied" in lida.stderr
        gravada = banco.sql("INSERT INTO gravacoes_do_fireflies (meeting_id) VALUES ('M-NAV')", papel=papel)
        assert gravada.returncode != 0


def test_o_backend_grava_o_recibo(banco):
    banco.ok(
        "INSERT INTO gravacoes_do_fireflies (meeting_id, estado, id_reuniao) VALUES ('M-SR', 'entregue', 'REU-1')",
    )
    assert banco.ok("SELECT estado FROM gravacoes_do_fireflies WHERE meeting_id = 'M-SR'") == "entregue"


def test_estado_fora_da_lista_e_recusado(banco):
    r = banco.sql("INSERT INTO gravacoes_do_fireflies (meeting_id, estado) VALUES ('M-X', 'qualquer')")
    assert r.returncode != 0
    assert "gravacoes_do_fireflies_estado_check" in r.stderr


def test_gravacao_do_comite_nao_guarda_titulo_nem_texto(banco):
    r = banco.sql(
        "INSERT INTO gravacoes_do_fireflies (meeting_id, estado, titulo) VALUES ('M-C', 'do_comite', 'C-61909 caso')"
    )
    assert r.returncode != 0
    assert "gravacoes_do_fireflies_comite_sem_conteudo" in r.stderr
    banco.ok("INSERT INTO gravacoes_do_fireflies (meeting_id, estado) VALUES ('M-C2', 'do_comite')")
