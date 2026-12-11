"""A migration 248 num Postgres de verdade (issue #2531): a notificação aceita
ficar sem a data do ocorrido, porque a Ouvidoria marca "não informado" em vez
de pôr a data de abertura, e aceita o plantão da madrugada. Rodar duas vezes é
inofensivo. Sem `initdb` na máquina o teste pula; no CI ele falha.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

PASTA = Path(__file__).resolve().parents[2] / "supabase" / "migrations"

# O mínimo de antes: as duas colunas como a 174 criou.
ESQUEMA_ANTERIOR = """
CREATE TABLE migracoes_aplicadas (numero INT PRIMARY KEY);
CREATE TABLE nsp_notificacoes (
  id SERIAL PRIMARY KEY,
  data_ocorrencia DATE NOT NULL,
  turno TEXT CHECK (turno IN ('manha', 'tarde', 'noite'))
);
"""


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar a migration 248 no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54248"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        migration = (PASTA / "248_nsp_data_e_plantao_da_ouvidoria.sql").read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)
        yield pg
    finally:
        pg.descer()


def test_a_notificacao_aceita_ficar_sem_a_data_do_ocorrido(banco):
    resultado = banco.sql("INSERT INTO nsp_notificacoes (data_ocorrencia, turno) VALUES (NULL, 'noite');")
    assert resultado.returncode == 0, resultado.stderr


def test_a_notificacao_aceita_o_plantao_da_madrugada(banco):
    resultado = banco.sql("INSERT INTO nsp_notificacoes (data_ocorrencia, turno) VALUES ('2026-08-13', 'madrugada');")
    assert resultado.returncode == 0, resultado.stderr


def test_o_plantao_segue_recusando_valor_fora_da_lista(banco):
    resultado = banco.sql("INSERT INTO nsp_notificacoes (data_ocorrencia, turno) VALUES ('2026-08-13', 'plantao');")
    assert resultado.returncode != 0
