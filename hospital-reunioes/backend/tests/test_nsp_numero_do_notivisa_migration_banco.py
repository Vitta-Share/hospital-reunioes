"""A migration 256 num Postgres de verdade (issue #2535): a notificação externa
guarda o número do Notivisa, quem colou e quando; a linha pendente não tem
número e o número vazio é recusado. Rodar duas vezes é inofensivo. Sem
`initdb` na máquina o teste pula; no CI ele falha.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

PASTA = Path(__file__).resolve().parents[2] / "supabase" / "migrations"

# O mínimo de antes: a tabela como a 208 criou.
ESQUEMA_ANTERIOR = """
CREATE TABLE migracoes_aplicadas (numero INT PRIMARY KEY);
CREATE TABLE participantes (id VARCHAR(10) PRIMARY KEY);
INSERT INTO participantes (id) VALUES ('P1');
CREATE TABLE nsp_notificacoes_externas (
  id SERIAL PRIMARY KEY,
  sistema TEXT NOT NULL CHECK (sistema IN ('notivisa', 'vigimed')),
  prazo_legal TIMESTAMPTZ NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendente'
    CHECK (estado IN ('pendente', 'enviada', 'complementacao_pendente', 'concluida'))
);
"""


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar a migration 256 no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54256"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        migration = (PASTA / "256_nsp_numero_do_notivisa.sql").read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)
        yield pg
    finally:
        pg.descer()


def test_a_linha_enviada_guarda_o_numero_quem_e_quando(banco):
    resultado = banco.sql(
        "INSERT INTO nsp_notificacoes_externas (sistema, prazo_legal, estado, numero_notivisa, enviada_em, enviada_por)"
        " VALUES ('notivisa', now(), 'enviada', '2026.11.000123', now(), 'P1');"
    )
    assert resultado.returncode == 0, resultado.stderr


def test_a_linha_pendente_nao_tem_numero(banco):
    resultado = banco.sql(
        "INSERT INTO nsp_notificacoes_externas (sistema, prazo_legal, numero_notivisa)"
        " VALUES ('notivisa', now(), '2026.11.000124');"
    )
    assert resultado.returncode != 0


def test_o_numero_vazio_e_recusado(banco):
    resultado = banco.sql(
        "INSERT INTO nsp_notificacoes_externas (sistema, prazo_legal, estado, numero_notivisa)"
        " VALUES ('notivisa', now(), 'enviada', '   ');"
    )
    assert resultado.returncode != 0


def test_a_migration_grava_o_recibo(banco):
    assert banco.ok("SELECT numero FROM migracoes_aplicadas WHERE numero = 256;") == "256"
