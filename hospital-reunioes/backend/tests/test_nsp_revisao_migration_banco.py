"""A migration 261, a revisão da investigação e a devolução, num Postgres de
verdade (issue #2538, PRD #2475).

Sobe um Postgres descartável, aplica a 260 e a 261 (a 261 duas vezes) sobre
o mínimo de antes e prova no banco:

- a revisão é um objeto, e a marca do aviso nasce desligada;
- a devolução leva quem devolveu e o motivo;
- a tabela segue com RLS ligada, sem policy, fechada ao anon e ao
  authenticated.

Só dado fictício. Sem `initdb` na máquina o teste pula; no CI ele falha.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_nsp_investigacao_migration_banco import ESQUEMA_ANTERIOR
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

PASTA = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
CASO = "00000000-0000-0000-0000-000000000260"


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar a revisão no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54261"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        pg.ok((PASTA / "260_nsp_investigacao_guiada.sql").read_text(encoding="utf-8"))
        migration = (PASTA / "261_nsp_revisao_da_investigacao.sql").read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)  # rodar duas vezes é inofensivo
        pg.ok(f"INSERT INTO nsp_investigacoes (notificacao_id) VALUES ('{CASO}');")
        yield pg
    finally:
        pg.descer()


def test_a_revisao_e_um_objeto_e_a_marca_nasce_desligada(banco):
    onde = f"WHERE notificacao_id = '{CASO}'"
    assert banco.ok(f"SELECT concluida_apos_aviso FROM nsp_investigacoes {onde};") == "f"
    resultado = banco.sql(f"UPDATE nsp_investigacoes SET revisao = '[]'::jsonb {onde};")
    assert resultado.returncode != 0
    assert "nsp_investigacoes_revisao_objeto" in resultado.stderr
    banco.ok(f"""UPDATE nsp_investigacoes SET revisao = '{{"veredito": "sem_revisao", "motivos": []}}' {onde};""")


def test_a_devolucao_leva_quem_devolveu_e_o_motivo(banco):
    onde = f"WHERE notificacao_id = '{CASO}'"
    sem_quem = banco.sql(f"UPDATE nsp_investigacoes SET devolvida_em = now(), motivo_da_devolucao = 'x' {onde};")
    assert sem_quem.returncode != 0
    assert "nsp_investigacoes_devolucao_completa" in sem_quem.stderr
    sem_motivo = banco.sql(f"UPDATE nsp_investigacoes SET devolvida_em = now(), devolvida_por = 'P1' {onde};")
    assert sem_motivo.returncode != 0
    assert "nsp_investigacoes_devolucao_completa" in sem_motivo.stderr
    banco.ok(
        f"UPDATE nsp_investigacoes SET devolvida_em = now(), devolvida_por = 'P1', "
        f"motivo_da_devolucao = 'Falta a cronologia.' {onde};"
    )


def test_a_tabela_segue_fechada(banco):
    assert banco.ok("SELECT relrowsecurity FROM pg_class WHERE relname = 'nsp_investigacoes';") == "t"
    assert banco.ok("SELECT count(*) FROM pg_policies WHERE tablename = 'nsp_investigacoes';") == "0"
    for papel in ("anon", "authenticated"):
        resultado = banco.sql("SELECT revisao FROM nsp_investigacoes;", papel=papel)
        assert resultado.returncode != 0
        assert "permission denied" in resultado.stderr


def test_o_recibo_da_261(banco):
    assert banco.ok("SELECT count(*) FROM migracoes_aplicadas WHERE numero = 261;") == "1"
