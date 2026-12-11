"""A migration 245, o Paciente da notificação e as marcas de "não informado",
num Postgres de verdade (issue #2527, ADR 0119 decisões 1 e 2).

Sobe um Postgres descartável, aplica a 245 (duas vezes) sobre o mínimo de
antes e prova no banco:

- as marcas aceitam os campos dos Dados mínimos do backend, e só eles;
- o tipo e a sublista do Notivisa ficam na notificação;
- o paciente pede pelo menos um entre nome, leito e atendimento;
- a tabela do paciente tem RLS ligada, nenhuma policy, e nem o anon nem o
  authenticated leem; só a service_role.

Só dado fictício. Sem `initdb` na máquina o teste pula; no CI ele falha.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

from app.services.seguranca_do_paciente import dados_minimos

PASTA = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
NOTIFICACAO = "00000000-0000-0000-0000-000000000245"
OUTRA = "00000000-0000-0000-0000-000000000246"

ESQUEMA_ANTERIOR = """
DO $$ BEGIN
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE migracoes_aplicadas (numero INT PRIMARY KEY);
CREATE TABLE nsp_notificacoes (id UUID PRIMARY KEY DEFAULT gen_random_uuid());
INSERT INTO nsp_notificacoes (id) VALUES
  ('00000000-0000-0000-0000-000000000245'), ('00000000-0000-0000-0000-000000000246');
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
"""


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar o Paciente da notificação no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54245"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        migration = (PASTA / "245_nsp_paciente_e_dados_minimos.sql").read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)  # rodar duas vezes é inofensivo
        pg.ok(
            "INSERT INTO nsp_pacientes_da_notificacao (notificacao_id, nome, leito) "
            f"VALUES ('{NOTIFICACAO}', 'Paciente Fictício', 'Leito 99');"
        )
        yield pg
    finally:
        pg.descer()


@pytest.mark.parametrize("campo", dados_minimos.CAMPOS)
def test_a_marca_de_nao_informado_aceita_cada_campo_dos_dados_minimos(banco, campo):
    resultado = banco.sql(f"UPDATE nsp_notificacoes SET nao_informados = ARRAY['{campo}'] WHERE id = '{OUTRA}';")
    assert resultado.returncode == 0, resultado.stderr


def test_a_marca_recusa_campo_que_nao_e_dos_dados_minimos(banco):
    resultado = banco.sql(f"UPDATE nsp_notificacoes SET nao_informados = ARRAY['telefone'] WHERE id = '{OUTRA}';")
    assert resultado.returncode != 0
    assert "nao_informados" in resultado.stderr


def test_a_notificacao_guarda_o_tipo_e_a_sublista_do_notivisa(banco):
    banco.ok(
        "UPDATE nsp_notificacoes SET envolveu_paciente = true, notivisa_tipo = 'Tipo fictício', "
        f"""notivisa_sublista = '{{"Pergunta fictícia": "Opção fictícia"}}' WHERE id = '{OUTRA}';"""
    )
    saida = banco.sql(
        f"SELECT envolveu_paciente, notivisa_tipo, notivisa_sublista ->> 'Pergunta fictícia' "
        f"FROM nsp_notificacoes WHERE id = '{OUTRA}';"
    )
    assert saida.stdout.strip() == "t|Tipo fictício|Opção fictícia"


def test_a_sublista_e_um_objeto(banco):
    resultado = banco.sql(f"UPDATE nsp_notificacoes SET notivisa_sublista = '[1]' WHERE id = '{OUTRA}';")
    assert resultado.returncode != 0


def test_o_paciente_pede_nome_leito_ou_atendimento(banco):
    resultado = banco.sql(
        f"INSERT INTO nsp_pacientes_da_notificacao (notificacao_id, nome, leito, atendimento) "
        f"VALUES ('{OUTRA}', ' ', NULL, '');"
    )
    assert resultado.returncode != 0


def test_a_tabela_do_paciente_tem_rls_e_nenhuma_policy(banco):
    rls = banco.sql("SELECT relrowsecurity FROM pg_class WHERE relname = 'nsp_pacientes_da_notificacao';")
    assert rls.stdout.strip() == "t"
    policies = banco.sql("SELECT count(*) FROM pg_policies WHERE tablename = 'nsp_pacientes_da_notificacao';")
    assert policies.stdout.strip() == "0"


@pytest.mark.parametrize("papel", ["anon", "authenticated"])
def test_anon_e_authenticated_nao_leem_o_paciente(banco, papel):
    resultado = banco.sql("SELECT nome FROM nsp_pacientes_da_notificacao;", papel=papel)
    assert "Paciente Fictício" not in resultado.stdout
    assert resultado.returncode != 0 or resultado.stdout.strip() == ""


def test_a_service_role_le_o_paciente(banco):
    resultado = banco.sql("SELECT nome FROM nsp_pacientes_da_notificacao;", papel="service_role")
    assert resultado.stdout.strip() == "Paciente Fictício"
