"""A migration 251, o Código da gravação da Reunião, num Postgres de verdade
(issue #2597, ADR 0114, decisão 7).

Sobe um Postgres descartável com o mínimo de `reunioes`, aplica a 251 duas
vezes e prova no banco:

- toda Reunião agendada nova (PROGRAMADA) nasce com o código, R em Reuniões e
  N no Núcleo (com `colegiado_id`), e o último número confere os outros;
- a Reunião que nasce em outra situação fica sem código;
- as Reuniões agendadas que ainda vão acontecer ganham o código na migration;
  as que já passaram, as apagadas e as de outra situação, não;
- o banco recusa dois códigos iguais.

Sem `initdb` na máquina o teste pula; no CI ele falha, para não ficar verde
sobre nada.
"""

from __future__ import annotations

import os
import re
from pathlib import Path

import pytest
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

from app.services.codigo_da_gravacao import confere

MIGRATION = Path(__file__).resolve().parents[2] / "supabase" / "migrations" / "251_reunioes_codigo_da_gravacao.sql"

# O mínimo de antes: a Reunião com o que a migration lê, e quatro Reuniões
# que existiam antes dela.
ESQUEMA_ANTERIOR = """
DO $$ BEGIN
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE migracoes_aplicadas (numero INT PRIMARY KEY);
CREATE TABLE reunioes (
  id_reuniao VARCHAR(20) PRIMARY KEY,
  data DATE NOT NULL,
  status_ata TEXT DEFAULT 'PROCESSANDO',
  colegiado_id UUID,
  deleted_at TIMESTAMPTZ
);
INSERT INTO reunioes (id_reuniao, data, status_ata, colegiado_id, deleted_at) VALUES
  ('FUTURA', (now() AT TIME ZONE 'America/Sao_Paulo')::date + 3, 'PROGRAMADA', NULL, NULL),
  ('HOJE', (now() AT TIME ZONE 'America/Sao_Paulo')::date, 'PROGRAMADA', NULL, NULL),
  ('NUCLEO_FUTURA', (now() AT TIME ZONE 'America/Sao_Paulo')::date + 10, 'PROGRAMADA',
   '00000000-0000-0000-0000-0000000000aa', NULL),
  ('PASSADA', (now() AT TIME ZONE 'America/Sao_Paulo')::date - 1, 'PROGRAMADA', NULL, NULL),
  ('APAGADA', (now() AT TIME ZONE 'America/Sao_Paulo')::date + 3, 'PROGRAMADA', NULL, now()),
  ('ASSINADA', (now() AT TIME ZONE 'America/Sao_Paulo')::date + 3, 'ASSINADA', NULL, NULL);
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role, anon, authenticated;
"""

FORMA = re.compile(r"^[RN]-\d{5}$")


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar a migration do Código da gravação no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54250"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        migration = MIGRATION.read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)  # rodar duas vezes é inofensivo
        yield pg
    finally:
        pg.descer()


def _codigo(banco, id_reuniao: str) -> str:
    return banco.ok(f"SELECT coalesce(codigo_gravacao, '') FROM reunioes WHERE id_reuniao = '{id_reuniao}'")


def test_reuniao_agendada_nova_nasce_com_codigo_de_reunioes_que_confere(banco):
    banco.ok("INSERT INTO reunioes (id_reuniao, data, status_ata) VALUES ('NOVA', '2027-03-01', 'PROGRAMADA')")
    codigo = _codigo(banco, "NOVA")
    assert codigo.startswith("R-")
    assert FORMA.match(codigo)
    assert confere(codigo)


def test_reuniao_agendada_nova_do_nucleo_nasce_com_a_letra_n(banco):
    banco.ok(
        "INSERT INTO reunioes (id_reuniao, data, status_ata, colegiado_id) "
        "VALUES ('NOVA_NUCLEO', '2027-03-01', 'PROGRAMADA', '00000000-0000-0000-0000-0000000000aa')"
    )
    codigo = _codigo(banco, "NOVA_NUCLEO")
    assert codigo.startswith("N-")
    assert confere(codigo)


def test_muitas_reunioes_agendadas_novas_nascem_com_codigos_diferentes_e_validos(banco):
    banco.ok(
        "INSERT INTO reunioes (id_reuniao, data, status_ata) "
        "SELECT 'LOTE_' || i, '2027-04-01', 'PROGRAMADA' FROM generate_series(1, 300) AS i"
    )
    codigos = banco.ok("SELECT codigo_gravacao FROM reunioes WHERE id_reuniao LIKE 'LOTE_%'").split("\n")
    assert len(codigos) == 300
    assert len(set(codigos)) == 300
    assert all(confere(c) for c in codigos)


def test_reuniao_que_nasce_em_outra_situacao_fica_sem_codigo(banco):
    banco.ok(
        "INSERT INTO reunioes (id_reuniao, data, status_ata) VALUES ('PROCESSANDO_NOVA', '2027-03-01', 'PROCESSANDO')"
    )
    assert _codigo(banco, "PROCESSANDO_NOVA") == ""


def test_codigo_informado_no_insert_fica_como_veio(banco):
    banco.ok(
        "INSERT INTO reunioes (id_reuniao, data, status_ata, codigo_gravacao) "
        "VALUES ('COM_CODIGO', '2027-03-01', 'PROGRAMADA', 'R-00000')"
    )
    assert _codigo(banco, "COM_CODIGO") == "R-00000"


@pytest.mark.parametrize(("id_reuniao", "letra"), [("FUTURA", "R"), ("HOJE", "R"), ("NUCLEO_FUTURA", "N")])
def test_migration_preenche_as_reunioes_agendadas_que_ainda_vao_acontecer(banco, id_reuniao, letra):
    codigo = _codigo(banco, id_reuniao)
    assert codigo.startswith(f"{letra}-")
    assert confere(codigo)


@pytest.mark.parametrize("id_reuniao", ["PASSADA", "APAGADA", "ASSINADA"])
def test_migration_nao_preenche_reuniao_passada_apagada_ou_de_outra_situacao(banco, id_reuniao):
    assert _codigo(banco, id_reuniao) == ""


def test_rodar_de_novo_nao_troca_o_codigo_ja_dado(banco):
    antes = _codigo(banco, "FUTURA")
    banco.ok(MIGRATION.read_text(encoding="utf-8"))
    assert _codigo(banco, "FUTURA") == antes


def test_o_banco_recusa_dois_codigos_iguais(banco):
    codigo = _codigo(banco, "FUTURA")
    r = banco.sql(f"UPDATE reunioes SET codigo_gravacao = '{codigo}' WHERE id_reuniao = 'HOJE'")
    assert r.returncode != 0
    assert "unique" in r.stderr.lower() or "duplicate" in r.stderr.lower()


def test_o_banco_recusa_codigo_fora_da_forma(banco):
    r = banco.sql("UPDATE reunioes SET codigo_gravacao = 'R48272' WHERE id_reuniao = 'PASSADA'")
    assert r.returncode != 0


def test_o_backend_cria_reuniao_agendada_com_codigo(banco):
    banco.ok(
        "INSERT INTO reunioes (id_reuniao, data, status_ata) VALUES ('PELO_BACKEND', '2027-03-01', 'PROGRAMADA')",
        papel="service_role",
    )
    assert confere(_codigo(banco, "PELO_BACKEND"))


@pytest.mark.parametrize("papel", ["anon", "authenticated"])
def test_o_sorteio_nao_abre_para_o_navegador(banco, papel):
    r = banco.sql("SELECT codigo_da_gravacao_novo('R')", papel=papel)
    assert r.returncode != 0
    assert "permission denied" in r.stderr
