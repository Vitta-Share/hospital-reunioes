"""A migration 259, a Designação da investigação, num Postgres de verdade
(issue #2536, PRD #2475).

Sobe um Postgres descartável, aplica a 259 (duas vezes) sobre o mínimo de
antes e prova no banco:

- uma designação vigente por caso: a troca carimba `substituida_em` na
  anterior antes da nova entrar;
- o banco recusa o citado como investigador e o colaborador igual a quem
  investiga;
- os marcos dos e-mails da designação e da cobrança entram somados aos que a
  constraint já aceitava;
- a tabela tem RLS ligada, nenhuma policy, e nem o anon nem o authenticated
  leem.

Só dado fictício. Sem `initdb` na máquina o teste pula; no CI ele falha.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

from app.services.seguranca_do_paciente import designacao

PASTA = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
CASO = "00000000-0000-0000-0000-000000000259"

ESQUEMA_ANTERIOR = """
DO $$ BEGIN
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE migracoes_aplicadas (numero INT PRIMARY KEY);
CREATE TABLE participantes (id VARCHAR(10) PRIMARY KEY);
CREATE TABLE nsp_notificacoes (id UUID PRIMARY KEY DEFAULT gen_random_uuid());
CREATE TABLE nsp_avisos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  marco TEXT NOT NULL,
  destinatario_id VARCHAR(10),
  caso_id UUID
);
ALTER TABLE nsp_avisos ADD CONSTRAINT nsp_avisos_marco_check
  CHECK (marco IN ('caso_grave', 'confirmacao_de_recebimento', 'marco_de_uma_irma'));
INSERT INTO participantes VALUES ('P1'), ('D1'), ('T1'), ('X1');
INSERT INTO nsp_notificacoes (id) VALUES ('00000000-0000-0000-0000-000000000259');
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
"""


def _designar(investigador: str, colaborador: str = "NULL", citados: str = "'{}'") -> str:
    return (
        "INSERT INTO nsp_designacoes (notificacao_id, investigador_id, colaborador_id, faixa, citados, autor_id) "
        f"VALUES ('{CASO}', '{investigador}', {colaborador}, 'B', {citados}, 'P1');"
    )


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar a designação no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54259"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        migration = (PASTA / "259_nsp_designacao_da_investigacao.sql").read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)  # rodar duas vezes é inofensivo
        yield pg
    finally:
        pg.descer()


def test_so_uma_designacao_vigente_por_caso(banco):
    banco.ok(_designar("D1", "'T1'"))

    repetida = banco.sql(_designar("P1"))
    assert repetida.returncode != 0
    assert "uq_nsp_designacoes_vigente" in repetida.stderr

    banco.ok(f"UPDATE nsp_designacoes SET substituida_em = now() WHERE notificacao_id = '{CASO}';")
    banco.ok(_designar("P1"))
    assert banco.ok(f"SELECT count(*) FROM nsp_designacoes WHERE notificacao_id = '{CASO}';") == "2"


def test_o_banco_recusa_o_citado_como_investigador(banco):
    resultado = banco.sql(_designar("X1", citados="ARRAY['X1']::VARCHAR(10)[]"))
    assert resultado.returncode != 0
    assert "check" in resultado.stderr


def test_o_colaborador_nao_e_quem_investiga(banco):
    resultado = banco.sql(_designar("T1", "'T1'"))
    assert resultado.returncode != 0
    assert "check" in resultado.stderr


@pytest.mark.parametrize("marco", [designacao.MARCO_DA_DESIGNACAO, designacao.MARCO_DA_COBRANCA, "marco_de_uma_irma"])
def test_os_marcos_dos_emails_entram_somados(banco, marco):
    banco.ok(f"INSERT INTO nsp_avisos (marco, destinatario_id, caso_id) VALUES ('{marco}', 'D1', '{CASO}');")


def test_a_designacao_so_o_backend_le(banco):
    assert banco.ok("SELECT relrowsecurity FROM pg_class WHERE relname = 'nsp_designacoes';") == "t"
    assert banco.ok("SELECT count(*) FROM pg_policies WHERE tablename = 'nsp_designacoes';") == "0"
    for papel in ("anon", "authenticated"):
        resultado = banco.sql("SELECT * FROM nsp_designacoes;", papel=papel)
        assert resultado.returncode != 0
        assert "permission denied" in resultado.stderr


def test_o_recibo_da_259(banco):
    assert banco.ok("SELECT count(*) FROM migracoes_aplicadas WHERE numero = 259;") == "1"
