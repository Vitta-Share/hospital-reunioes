"""A migration 255, o Código da gravação no Comitê de Conduta, num Postgres de
verdade (issue #2602, ADR 0115, decisão 2).

Sobe um Postgres descartável com o mínimo de `reunioes`, `conduta_casos` e
`conduta_depoimentos`, aplica a 251 e a 255 (a 255 duas vezes) e prova:

- o depoimento novo nasce com um código C cujo último número confere os
  outros; o caso que fica no rito Completo ganha o da reunião do Comitê;
- muitos códigos C, de depoimentos e de reuniões, nunca se repetem e nunca
  repetem um código R ou N das Reuniões;
- os depoimentos em aberto e as reuniões em aberto ganham o código na
  migration; o concluído e o encerrado, não;
- o banco recusa dois códigos iguais e o código fora da forma C;
- o sorteio não abre para o navegador.

Sem `initdb` na máquina o teste pula; no CI ele falha, para não ficar verde
sobre nada.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

from app.services.codigo_da_gravacao import confere

MIGRATIONS = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
MIGRATION_251 = MIGRATIONS / "251_reunioes_codigo_da_gravacao.sql"
MIGRATION = MIGRATIONS / "255_conduta_codigo_da_gravacao.sql"

# O mínimo de antes: o que as duas migrations leem, e o que já existia.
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
CREATE TABLE conduta_casos (
  id TEXT PRIMARY KEY,
  rito TEXT,
  reuniao_concluida_em TIMESTAMPTZ,
  encerrado_em TIMESTAMPTZ
);
ALTER TABLE conduta_casos ENABLE ROW LEVEL SECURITY;
CREATE TABLE conduta_depoimentos (
  id TEXT PRIMARY KEY,
  caso_id TEXT NOT NULL REFERENCES conduta_casos(id),
  concluido_em TIMESTAMPTZ
);
ALTER TABLE conduta_depoimentos ENABLE ROW LEVEL SECURITY;
INSERT INTO conduta_casos (id, rito, reuniao_concluida_em, encerrado_em) VALUES
  ('COMPLETO_ABERTO', 'completo', NULL, NULL),
  ('COMPLETO_CONCLUIDO', 'completo', now(), NULL),
  ('COMPLETO_ENCERRADO', 'completo', now(), now()),
  ('RAPIDO', 'rapido', NULL, NULL);
INSERT INTO conduta_depoimentos (id, caso_id, concluido_em) VALUES
  ('DEP_ABERTO', 'RAPIDO', NULL),
  ('DEP_CONCLUIDO', 'RAPIDO', now());
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role, anon, authenticated;
"""


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar o Código da gravação do Comitê no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54255"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        pg.ok(MIGRATION_251.read_text(encoding="utf-8"))
        migration = MIGRATION.read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)  # rodar duas vezes é inofensivo
        yield pg
    finally:
        pg.descer()


def _do_depoimento(banco, id_: str) -> str:
    return banco.ok(f"SELECT coalesce(codigo_gravacao, '') FROM conduta_depoimentos WHERE id = '{id_}'")


def _da_reuniao(banco, id_: str) -> str:
    return banco.ok(f"SELECT coalesce(reuniao_codigo_gravacao, '') FROM conduta_casos WHERE id = '{id_}'")


def test_depoimento_novo_nasce_com_codigo_c_que_confere(banco):
    banco.ok(
        "INSERT INTO conduta_depoimentos (id, caso_id) VALUES ('DEP_NOVO', 'RAPIDO')",
        papel="service_role",
    )
    codigo = _do_depoimento(banco, "DEP_NOVO")
    assert codigo.startswith("C-")
    assert confere(codigo)


def test_caso_que_nasce_no_rito_completo_ganha_o_codigo_da_reuniao(banco):
    banco.ok("INSERT INTO conduta_casos (id, rito) VALUES ('NOVO_COMPLETO', 'completo')", papel="service_role")
    codigo = _da_reuniao(banco, "NOVO_COMPLETO")
    assert codigo.startswith("C-")
    assert confere(codigo)


def test_caso_que_passa_para_o_rito_completo_ganha_o_codigo_da_reuniao(banco):
    banco.ok("INSERT INTO conduta_casos (id) VALUES ('EM_TRIAGEM')", papel="service_role")
    assert _da_reuniao(banco, "EM_TRIAGEM") == ""

    banco.ok("UPDATE conduta_casos SET rito = 'completo' WHERE id = 'EM_TRIAGEM'", papel="service_role")

    assert confere(_da_reuniao(banco, "EM_TRIAGEM"))


def test_caso_de_outro_rito_nao_tem_reuniao_nem_codigo(banco):
    banco.ok("INSERT INTO conduta_casos (id, rito) VALUES ('NOVO_RAPIDO', 'rapido')")
    assert _da_reuniao(banco, "NOVO_RAPIDO") == ""


def test_muitos_codigos_do_comite_nunca_se_repetem_nem_repetem_os_das_reunioes(banco):
    banco.ok(
        "INSERT INTO reunioes (id_reuniao, data, status_ata) "
        "SELECT 'R_' || i, '2027-04-01', 'PROGRAMADA' FROM generate_series(1, 200) AS i"
    )
    banco.ok(
        "INSERT INTO conduta_casos (id, rito) SELECT 'LOTE_' || i, 'completo' FROM generate_series(1, 200) AS i;"
        "INSERT INTO conduta_depoimentos (id, caso_id) "
        "SELECT 'LOTE_DEP_' || i, 'RAPIDO' FROM generate_series(1, 200) AS i;"
    )
    do_comite = banco.ok(
        "SELECT reuniao_codigo_gravacao FROM conduta_casos WHERE id LIKE 'LOTE_%' "
        "UNION ALL SELECT codigo_gravacao FROM conduta_depoimentos WHERE id LIKE 'LOTE_DEP_%'"
    ).split("\n")
    das_reunioes = set(banco.ok("SELECT codigo_gravacao FROM reunioes WHERE id_reuniao LIKE 'R_%'").split("\n"))

    assert len(do_comite) == 400
    assert len(set(do_comite)) == 400
    assert all(c.startswith("C-") and confere(c) for c in do_comite)
    assert not set(do_comite) & das_reunioes


def test_migration_da_codigo_ao_depoimento_e_a_reuniao_em_aberto(banco):
    assert confere(_do_depoimento(banco, "DEP_ABERTO"))
    assert confere(_da_reuniao(banco, "COMPLETO_ABERTO"))


@pytest.mark.parametrize("id_", ["COMPLETO_CONCLUIDO", "COMPLETO_ENCERRADO", "RAPIDO"])
def test_migration_nao_da_codigo_a_reuniao_concluida_encerrada_ou_de_outro_rito(banco, id_):
    assert _da_reuniao(banco, id_) == ""


def test_migration_nao_da_codigo_ao_depoimento_concluido(banco):
    assert _do_depoimento(banco, "DEP_CONCLUIDO") == ""


def test_rodar_de_novo_nao_troca_o_codigo_ja_dado(banco):
    antes = (_do_depoimento(banco, "DEP_ABERTO"), _da_reuniao(banco, "COMPLETO_ABERTO"))
    banco.ok(MIGRATION.read_text(encoding="utf-8"))
    assert (_do_depoimento(banco, "DEP_ABERTO"), _da_reuniao(banco, "COMPLETO_ABERTO")) == antes


def test_o_banco_recusa_dois_codigos_iguais(banco):
    codigo = _do_depoimento(banco, "DEP_ABERTO")
    r = banco.sql(f"INSERT INTO conduta_depoimentos (id, caso_id, codigo_gravacao) VALUES ('X', 'RAPIDO', '{codigo}')")
    assert r.returncode != 0
    assert "unique" in r.stderr.lower() or "duplicate" in r.stderr.lower()


@pytest.mark.parametrize("codigo", ["R-48272", "C48272"])
def test_o_banco_recusa_codigo_fora_da_forma_c(banco, codigo):
    r = banco.sql(f"UPDATE conduta_casos SET reuniao_codigo_gravacao = '{codigo}' WHERE id = 'RAPIDO'")
    assert r.returncode != 0


@pytest.mark.parametrize("papel", ["anon", "authenticated"])
def test_o_sorteio_nao_abre_para_o_navegador(banco, papel):
    r = banco.sql("SELECT conduta_codigo_da_gravacao_novo()", papel=papel)
    assert r.returncode != 0
    assert "permission denied" in r.stderr
