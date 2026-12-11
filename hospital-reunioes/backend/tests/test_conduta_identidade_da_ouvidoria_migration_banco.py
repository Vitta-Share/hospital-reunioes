"""A migration 263, o contato e os Dados mínimos do caso que a Ouvidoria
encaminha ao Canal de Conduta, num Postgres de verdade (issue #2371).

Sobe um Postgres descartável, aplica as migrations do Canal até a 242 e a 263
duas vezes, e prova no banco:

- as duas colunas novas só aceitam texto cifrado pela aplicação;
- o caso eliminado ao fim da guarda não guarda contato nem Dados mínimos;
- o caso que já estava eliminado perde os dois quando a migration roda.

Sem `initdb` na máquina o teste pula; no CI ele falha, para não ficar verde
sobre nada.
"""

from __future__ import annotations

import os

import pytest
from test_conduta_guarda_migration_banco import ANTERIORES, PASTA
from test_conduta_guarda_migration_banco import MIGRATION as MIGRATION_242
from test_conduta_migration_banco import ESQUEMA_ANTERIOR
from test_conduta_migration_banco import MIGRATION as MIGRATION_175
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

MIGRATION = PASTA / "263_conduta_identidade_e_dados_minimos_da_ouvidoria.sql"


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar a migration 263 no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54263"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        pg.ok(MIGRATION_175.read_text(encoding="utf-8"))
        for nome in ANTERIORES:
            pg.ok((PASTA / nome).read_text(encoding="utf-8"))
        pg.ok(MIGRATION_242.read_text(encoding="utf-8"))
        migration = MIGRATION.read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)  # rodar duas vezes é inofensivo
        yield pg
    finally:
        pg.descer()


def _caso(banco, *, encerrado_ha: str = "5 years 2 days") -> str:
    """Um caso vindo da Ouvidoria, encerrado, com o aceite: nome, contato e
    Dados mínimos cifrados."""
    protocolo = f"CC-{os.urandom(2).hex().upper()}-{os.urandom(2).hex().upper()}"
    return banco.ok(
        "INSERT INTO conduta_casos (protocolo, codigo_hash, relato_cifrado, etapa, rito, encerrado_em, desfecho, "
        "relator_nome_cifrado, relator_contato_cifrado, dados_minimos_cifrados) "
        f"VALUES ('{protocolo}', 'hash', 'v1:RELATO', 'encerrado', 'rapido', now() - interval '{encerrado_ha}', "
        "'concluido', 'v1:NOME', 'v1:CONTATO', 'v1:DADOS') RETURNING id;"
    ).splitlines()[-1]


def _sem_conteudo(banco, caso: str) -> str:
    return banco.ok(
        "SELECT relator_contato_cifrado IS NULL, dados_minimos_cifrados IS NULL "
        f"FROM conduta_casos WHERE id = '{caso}';"
    )


class TestAsColunas:
    def test_o_contato_so_entra_cifrado(self, banco):
        caso = _caso(banco)

        r = banco.sql(f"UPDATE conduta_casos SET relator_contato_cifrado = 'em claro' WHERE id = '{caso}';")

        assert r.returncode != 0
        assert "conduta_casos_relator_contato_check" in r.stderr

    def test_os_dados_minimos_so_entram_cifrados(self, banco):
        caso = _caso(banco)

        r = banco.sql(f"UPDATE conduta_casos SET dados_minimos_cifrados = '{{}}' WHERE id = '{caso}';")

        assert r.returncode != 0
        assert "conduta_casos_dados_minimos_check" in r.stderr


class TestAEliminacao:
    def test_o_caso_eliminado_nao_guarda_contato_nem_dados_minimos(self, banco):
        caso = _caso(banco)
        assert _sem_conteudo(banco, caso) == "f|f"

        r = banco.sql(f"SELECT conduta_eliminar_conteudo_do_caso('{caso}');", papel="service_role")

        assert r.returncode == 0, r.stderr
        assert _sem_conteudo(banco, caso) == "t|t"

    def test_o_caso_ja_eliminado_perde_os_dois_quando_a_migration_roda(self, banco):
        caso = _caso(banco)
        banco.ok(
            "SET session_replication_role = replica; "
            f"UPDATE conduta_casos SET eliminado_em = now() WHERE id = '{caso}'; "
            "SET session_replication_role = origin;"
        )
        assert _sem_conteudo(banco, caso) == "f|f"

        banco.ok(MIGRATION.read_text(encoding="utf-8"))

        assert _sem_conteudo(banco, caso) == "t|t"
