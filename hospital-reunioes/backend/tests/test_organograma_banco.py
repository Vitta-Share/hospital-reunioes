"""A migration 250 do organograma num Postgres de verdade (issue #2232, ADR 0126).

O Postgres descartável de `test_pendencia_historico_banco.py` recebe o mínimo
das tabelas de antes (setores, a lotação em participantes, Pendências e
Rotinas), aplica a migration duas vezes e prova que as views devolvem o Setor
atual do responsável e do co-responsável, que só a service_role as lê, que as
tabelas novas nascem com RLS e que o registro só aceita inclusão.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, os.path.dirname(__file__))

from test_pendencia_historico_banco import ESQUEMA_ANTERIOR, _bin_do_postgres, _Postgres  # noqa: E402

MIGRATIONS = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
MIGRATION_177 = MIGRATIONS / "177_rotina_e_verificacao.sql"
MIGRATION_250 = MIGRATIONS / "250_organograma.sql"

# A 027 (setores) e a 028 (participantes.setor_id), no mínimo.
SETORES = """
CREATE TABLE setores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT TRUE
);
ALTER TABLE participantes ADD COLUMN setor_id UUID REFERENCES setores(id) ON DELETE SET NULL;
"""

CARGA = """
INSERT INTO setores (id, nome) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'Gerência de Enfermagem'),
  ('00000000-0000-0000-0000-00000000000b', 'Farmácia');
INSERT INTO participantes (id, nome_completo, setor_id) VALUES
  ('P1', 'Ana Lima', '00000000-0000-0000-0000-00000000000a'),
  ('P2', 'Bruno Reis', '00000000-0000-0000-0000-00000000000b'),
  ('P3', 'Carla Souza', NULL);
INSERT INTO reunioes (id_reuniao, json_ata) VALUES ('R1', '{}');
INSERT INTO pendencias (id_acao, id_reuniao, descricao_acao, responsavel_id, co_responsavel_id) VALUES
  ('A1', 'R1', 'Comprar luvas', 'P1', 'P2'),
  ('A2', 'R1', 'Sem ninguém', NULL, NULL);
INSERT INTO rotinas (id_reuniao, quadro_pos, descricao, responsavel_id, frequencia) VALUES
  ('R1', 0, 'Conferir o estoque', 'P2', 'SEMANAL');
"""

ENFERMAGEM = "00000000-0000-0000-0000-00000000000a"
FARMACIA = "00000000-0000-0000-0000-00000000000b"


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar o organograma no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54250"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        pg.ok(SETORES)
        pg.ok(MIGRATION_177.read_text(encoding="utf-8"))
        pg.ok(CARGA)
        # Como no Supabase: tabela e view novas nascem abertas a anon e
        # authenticated, e só o REVOKE da migration as fecha.
        pg.ok("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;")
        sql = MIGRATION_250.read_text(encoding="utf-8")
        pg.ok(sql)
        pg.ok(sql)  # rodar duas vezes é inofensivo
        yield pg
    finally:
        pg.descer()


def test_a_view_da_pendencia_devolve_o_setor_atual_do_responsavel_e_do_co_responsavel(banco):
    linha = banco.ok(
        "SELECT responsavel_setor_id, co_responsavel_setor_id FROM pendencias_setor_atual WHERE id_acao = 'A1';",
        papel="service_role",
    )

    assert linha == f"{ENFERMAGEM}|{FARMACIA}"


def test_a_view_acompanha_a_troca_de_setor_da_pessoa(banco):
    banco.ok(f"UPDATE participantes SET setor_id = '{FARMACIA}' WHERE id = 'P1';")
    try:
        linha = banco.ok(
            "SELECT responsavel_setor_id FROM pendencias_setor_atual WHERE id_acao = 'A1';", papel="service_role"
        )
    finally:
        banco.ok(f"UPDATE participantes SET setor_id = '{ENFERMAGEM}' WHERE id = 'P1';")

    assert linha == FARMACIA


def test_pendencia_sem_responsavel_continua_na_view(banco):
    linha = banco.ok(
        "SELECT responsavel_setor_id IS NULL, co_responsavel_setor_id IS NULL "
        "FROM pendencias_setor_atual WHERE id_acao = 'A2';",
        papel="service_role",
    )

    assert linha == "t|t"


def test_a_view_da_rotina_devolve_o_setor_atual_do_responsavel(banco):
    linha = banco.ok("SELECT responsavel_setor_id FROM rotinas_setor_atual;", papel="service_role")

    assert linha == FARMACIA


@pytest.mark.parametrize("papel", ["anon", "authenticated"])
@pytest.mark.parametrize("view", ["pendencias_setor_atual", "rotinas_setor_atual"])
def test_so_a_service_role_le_as_views(banco, papel, view):
    r = banco.sql(f"SELECT count(*) FROM {view};", papel=papel)

    assert r.returncode != 0
    assert "permission denied" in r.stderr
    # As duas travas, cada uma sozinha: sem o privilégio na view e, se ele
    # voltasse, a view ainda consultaria as tabelas como quem pede.
    assert banco.ok(f"SELECT has_table_privilege('{papel}', '{view}', 'SELECT');") == "f"
    assert banco.ok(f"SELECT reloptions::text FROM pg_class WHERE relname = '{view}';") == "{security_invoker=true}"


@pytest.mark.parametrize("tabela", ["setor_lideres", "organograma_registro"])
def test_as_tabelas_novas_nascem_com_rls_e_sem_policy(banco, tabela):
    rls = banco.ok(f"SELECT relrowsecurity FROM pg_class WHERE relname = '{tabela}';")
    policies = banco.ok(f"SELECT count(*) FROM pg_policies WHERE tablename = '{tabela}';")

    assert rls == "t"
    assert policies == "0"


def test_setor_nao_responde_a_ele_mesmo(banco):
    r = banco.sql(f"UPDATE setores SET responde_a_id = id WHERE id = '{ENFERMAGEM}';", papel="service_role")

    assert r.returncode != 0
    assert "setores_nao_responde_a_si_mesmo" in r.stderr


def test_a_arvore_e_os_lideres_gravam(banco):
    banco.ok(
        f"UPDATE setores SET responde_a_id = '{ENFERMAGEM}', visao_liberada = TRUE WHERE id = '{FARMACIA}';"
        f"INSERT INTO setor_lideres (setor_id, participante_id) VALUES ('{ENFERMAGEM}', 'P1'), ('{ENFERMAGEM}', 'P3');",
        papel="service_role",
    )

    assert banco.ok(f"SELECT count(*) FROM setor_lideres WHERE setor_id = '{ENFERMAGEM}';") == "2"


def test_perfil_de_cadastro_so_aceita_dp_rh(banco):
    assert banco.sql("UPDATE participantes SET perfil_cadastro = 'dp_rh' WHERE id = 'P3';").returncode == 0

    r = banco.sql("UPDATE participantes SET perfil_cadastro = 'admin' WHERE id = 'P3';")
    assert r.returncode != 0
    assert "participantes_perfil_cadastro_check" in r.stderr


def test_as_colunas_novas_nascem_vazias(banco):
    linha = banco.ok(
        "SELECT bool_or(ve_hospital_inteiro), count(perfil_cadastro) FILTER (WHERE id <> 'P3') FROM participantes;"
        "SELECT bool_or(visao_liberada) FILTER (WHERE id <> '" + FARMACIA + "'), "
        "count(responde_a_id) FILTER (WHERE id <> '" + FARMACIA + "') FROM setores;"
    )

    assert linha.splitlines() == ["f|0", "f|0"]


@pytest.mark.parametrize("papel", ["service_role", None])
@pytest.mark.parametrize("operacao", ["UPDATE organograma_registro SET tipo = 'x'", "DELETE FROM organograma_registro"])
def test_o_registro_so_aceita_inclusao(banco, papel, operacao):
    banco.ok(
        "INSERT INTO organograma_registro (autor_id, tipo, alvo, antes, depois) "
        "VALUES ('P1', 'mover', 'farmacia', '{\"responde_a_id\": null}', '{}');",
        papel="service_role",
    )

    r = banco.sql(f"{operacao};", papel=papel)

    assert r.returncode != 0
    assert "só aceita inclusão" in r.stderr
