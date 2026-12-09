"""A migration 255, o vínculo do mesmo incidente, num Postgres de verdade
(issue #2534, PRD #2475).

Sobe um Postgres descartável, aplica a 255 (duas vezes) sobre o mínimo de
antes e prova no banco que o vínculo tem um nível só: o principal não é
vinculado de ninguém, o caso que já é principal não vira vinculado, e o caso
não é o principal de si mesmo.

Só dado fictício. Sem `initdb` na máquina o teste pula; no CI ele falha.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

PASTA = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
A = "00000000-0000-0000-0000-000000002551"
B = "00000000-0000-0000-0000-000000002552"
C = "00000000-0000-0000-0000-000000002553"
D = "00000000-0000-0000-0000-000000002554"

ESQUEMA_ANTERIOR = f"""
CREATE TABLE migracoes_aplicadas (numero INT PRIMARY KEY);
CREATE TABLE participantes (id VARCHAR(10) PRIMARY KEY);
INSERT INTO participantes (id) VALUES ('P1');
CREATE TABLE nsp_notificacoes (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), data_ocorrencia DATE);
INSERT INTO nsp_notificacoes (id) VALUES ('{A}'), ('{B}'), ('{C}'), ('{D}');
"""


def _vincular(caso: str, principal: str) -> str:
    return (
        f"UPDATE nsp_notificacoes SET caso_principal_id = '{principal}', vinculado_em = now(), "
        f"vinculado_por = 'P1' WHERE id = '{caso}';"
    )


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar o vínculo do mesmo incidente no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54255"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        migration = (PASTA / "255_nsp_mesmo_incidente.sql").read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)  # rodar duas vezes é inofensivo
        pg.ok(_vincular(B, A))
        yield pg
    finally:
        pg.descer()


def test_o_caso_vinculado_guarda_o_principal(banco):
    resultado = banco.sql(f"SELECT caso_principal_id FROM nsp_notificacoes WHERE id = '{B}';")
    assert resultado.returncode == 0, resultado.stderr
    assert A in resultado.stdout


def test_nao_vincula_a_um_caso_que_ja_e_vinculado(banco):
    resultado = banco.sql(_vincular(C, B))
    assert resultado.returncode != 0
    assert "nsp_mesmo_incidente" in resultado.stderr


def test_o_caso_que_ja_e_principal_nao_vira_vinculado(banco):
    resultado = banco.sql(_vincular(A, D))
    assert resultado.returncode != 0
    assert "nsp_mesmo_incidente" in resultado.stderr


def test_o_caso_nao_e_o_principal_de_si_mesmo(banco):
    resultado = banco.sql(_vincular(D, D))
    assert resultado.returncode != 0
    assert "principal_nao_e_o_proprio" in resultado.stderr


def test_vinculo_sem_a_data_e_recusado(banco):
    resultado = banco.sql(f"UPDATE nsp_notificacoes SET caso_principal_id = '{A}' WHERE id = '{C}';")
    assert resultado.returncode != 0
    assert "vinculado_em" in resultado.stderr
