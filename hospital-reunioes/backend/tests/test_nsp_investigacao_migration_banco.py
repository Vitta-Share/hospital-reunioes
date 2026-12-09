"""A migration 260, a Investigação guiada, num Postgres de verdade (issue
#2537, PRD #2475).

Sobe um Postgres descartável, aplica a 260 (duas vezes) sobre o mínimo de
antes e prova no banco:

- uma investigação por caso, com o roteiro nulo quando o agente estava fora;
- o retorno é um objeto, e a conclusão leva quem concluiu;
- o complemento do Notivisa entra na notificação externa, desligado;
- a tabela tem RLS ligada, nenhuma policy, e nem o anon nem o authenticated
  leem.

Só dado fictício. Sem `initdb` na máquina o teste pula; no CI ele falha.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

PASTA = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
CASO = "00000000-0000-0000-0000-000000000260"

ESQUEMA_ANTERIOR = """
DO $$ BEGIN
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE migracoes_aplicadas (numero INT PRIMARY KEY);
CREATE TABLE participantes (id VARCHAR(10) PRIMARY KEY);
CREATE TABLE nsp_notificacoes (id UUID PRIMARY KEY DEFAULT gen_random_uuid());
CREATE TABLE nsp_notificacoes_externas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notificacao_id UUID NOT NULL REFERENCES nsp_notificacoes(id),
  sistema TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendente'
);
INSERT INTO participantes VALUES ('P1'), ('D1');
INSERT INTO nsp_notificacoes (id) VALUES ('00000000-0000-0000-0000-000000000260');
INSERT INTO nsp_notificacoes_externas (notificacao_id, sistema, estado)
  VALUES ('00000000-0000-0000-0000-000000000260', 'notivisa', 'enviada');
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
"""


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar a investigação no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54260"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        migration = (PASTA / "260_nsp_investigacao_guiada.sql").read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)  # rodar duas vezes é inofensivo
        yield pg
    finally:
        pg.descer()


def test_uma_investigacao_por_caso_com_o_roteiro_nulo(banco):
    banco.ok(f"INSERT INTO nsp_investigacoes (notificacao_id) VALUES ('{CASO}');")
    assert banco.ok(f"SELECT roteiro IS NULL FROM nsp_investigacoes WHERE notificacao_id = '{CASO}';") == "t"
    assert banco.ok(f"SELECT retorno::text FROM nsp_investigacoes WHERE notificacao_id = '{CASO}';") == "{}"

    repetida = banco.sql(f"INSERT INTO nsp_investigacoes (notificacao_id) VALUES ('{CASO}');")
    assert repetida.returncode != 0
    assert "nsp_investigacoes_pkey" in repetida.stderr


def test_o_retorno_e_um_objeto(banco):
    resultado = banco.sql(f"UPDATE nsp_investigacoes SET retorno = '[]'::jsonb WHERE notificacao_id = '{CASO}';")
    assert resultado.returncode != 0
    assert "check" in resultado.stderr


def test_a_conclusao_leva_quem_concluiu(banco):
    resultado = banco.sql(f"UPDATE nsp_investigacoes SET concluida_em = now() WHERE notificacao_id = '{CASO}';")
    assert resultado.returncode != 0
    assert "check" in resultado.stderr
    banco.ok(
        f"UPDATE nsp_investigacoes SET concluida_em = now(), concluida_por = 'D1' WHERE notificacao_id = '{CASO}';"
    )


def test_o_complemento_do_notivisa_nasce_desligado(banco):
    assert (
        banco.ok(f"SELECT complemento_pendente FROM nsp_notificacoes_externas WHERE notificacao_id = '{CASO}';") == "f"
    )
    banco.ok(f"UPDATE nsp_notificacoes_externas SET complemento_pendente = true WHERE notificacao_id = '{CASO}';")


def test_a_investigacao_so_o_backend_le(banco):
    assert banco.ok("SELECT relrowsecurity FROM pg_class WHERE relname = 'nsp_investigacoes';") == "t"
    assert banco.ok("SELECT count(*) FROM pg_policies WHERE tablename = 'nsp_investigacoes';") == "0"
    for papel in ("anon", "authenticated"):
        resultado = banco.sql("SELECT * FROM nsp_investigacoes;", papel=papel)
        assert resultado.returncode != 0
        assert "permission denied" in resultado.stderr


def test_o_recibo_da_260(banco):
    assert banco.ok("SELECT count(*) FROM migracoes_aplicadas WHERE numero = 260;") == "1"
