"""A migration 244, a diretoria executiva nomeia o Comitê, num Postgres de
verdade (issue #2318).

Sobe um Postgres descartável, aplica a 175 e as do Canal até a 223 sobre o
mínimo de antes, dá a cada pessoa um perfil do Canal e aplica a 244 duas
vezes. Prova no banco:

- quem tinha o perfil `cadastro_de_membros` fica sem perfil;
- o Presidente e a diretoria executiva continuam com o perfil;
- o perfil `cadastro_de_membros` não entra mais;
- o recibo é o 244.

Sem `initdb` na máquina o teste pula; no CI ele falha, para não ficar verde
sobre nada.
"""

from __future__ import annotations

import os
import re

import pytest
from test_conduta_migration_banco import ESQUEMA_ANTERIOR
from test_conduta_migration_banco import MIGRATION as MIGRATION_175
from test_conduta_retorno_migration_banco import ANTERIORES as ANTERIORES_DA_223
from test_conduta_retorno_migration_banco import MIGRATION as MIGRATION_223
from test_conduta_retorno_migration_banco import PASTA
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

MIGRATION = PASTA / "244_conduta_diretoria_nomeia_o_comite.sql"


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar a 244 no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54244"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        pg.ok(MIGRATION_175.read_text(encoding="utf-8"))
        for nome in ANTERIORES_DA_223:
            pg.ok((PASTA / nome).read_text(encoding="utf-8"))
        pg.ok(MIGRATION_223.read_text(encoding="utf-8"))
        pg.ok(
            "INSERT INTO participantes (id, nome_completo, perfil_conduta) VALUES "
            "('CAD', 'Quem cadastrava', 'cadastro_de_membros'), "
            "('PRES', 'Paulo Presidente', 'presidente'), "
            "('DIREX', 'Diana Diretora', 'diretoria_executiva');"
        )
        migration = MIGRATION.read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)  # rodar duas vezes é inofensivo
        yield pg
    finally:
        pg.descer()


def _perfil(banco, pid: str) -> str:
    return banco.ok(f"SELECT coalesce(perfil_conduta, '(nenhum)') FROM participantes WHERE id = '{pid}';")


def test_quem_tinha_o_perfil_de_cadastro_fica_sem_perfil(banco):
    assert _perfil(banco, "CAD") == "(nenhum)"


@pytest.mark.parametrize(("pid", "perfil"), [("PRES", "presidente"), ("DIREX", "diretoria_executiva")])
def test_os_perfis_da_direcao_ficam(banco, pid, perfil):
    assert _perfil(banco, pid) == perfil


def test_o_perfil_de_cadastro_de_membros_nao_entra_mais(banco):
    recusa = banco.sql("UPDATE participantes SET perfil_conduta = 'cadastro_de_membros' WHERE id = 'P1';")
    assert "perfil_conduta" in recusa.stderr


@pytest.mark.parametrize("perfil", ["presidente", "diretoria_executiva"])
def test_os_perfis_da_direcao_continuam_entrando(banco, perfil):
    assert banco.sql(f"UPDATE participantes SET perfil_conduta = '{perfil}' WHERE id = 'P1';").returncode == 0
    assert banco.sql("UPDATE participantes SET perfil_conduta = NULL WHERE id = 'P1';").returncode == 0


def test_o_comentario_da_coluna_diz_que_a_diretoria_nomeia_o_comite(banco):
    comentario = banco.ok(
        "SELECT col_description('participantes'::regclass, attnum) FROM pg_attribute "
        "WHERE attrelid = 'participantes'::regclass AND attname = 'perfil_conduta';"
    )
    assert "nomeia os membros do Comitê" in comentario
    assert "cadastro_de_membros" not in comentario


def test_a_migration_nao_esvazia_tabela():
    assert not re.search(r"\b(DROP\s+TABLE|DELETE\s+FROM)\b", MIGRATION.read_text(encoding="utf-8"), re.IGNORECASE)


def test_o_recibo_e_o_244(banco):
    assert banco.ok("SELECT max(numero) FROM migracoes_aplicadas;") == "244"
