"""A migration 254, a notificação externa do Núcleo, num Postgres de verdade
(issue #2533).

Sobe um Postgres descartável com o registro de e-mail como a 218 deixou,
aplica a 254 duas vezes e prova no banco:

- os marcos do e-mail ao setor e ao Núcleo entram somados aos que a
  constraint já aceitava, inclusive o da 218 e o de uma migration irmã;
- o e-mail ao setor sai sem destinatário cadastrado; o resto continua com
  destinatário, e a confirmação de recebimento segue valendo sem ele.

Sem `initdb` na máquina o teste pula; no CI ele falha, para não ficar verde
sobre nada.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres
from test_seguranca_do_paciente_ao_confirmar_migration_banco import CASO, ESQUEMA_ANTERIOR
from test_seguranca_do_paciente_ao_confirmar_migration_banco import MIGRATION as MIGRATION_218

from app.services.seguranca_do_paciente import ao_confirmar, encaminhamento_externo

MIGRATION = Path(__file__).resolve().parents[2] / "supabase" / "migrations" / "254_nsp_encaminhamento_externo.sql"


@pytest.fixture(scope="module")
def banco():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar a migration da notificação externa no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54254"
    pg.subir()
    try:
        pg.ok(ESQUEMA_ANTERIOR)
        pg.ok(MIGRATION_218.read_text(encoding="utf-8"))
        migration = MIGRATION.read_text(encoding="utf-8")
        pg.ok(migration)
        pg.ok(migration)  # rodar duas vezes é inofensivo
        yield pg
    finally:
        pg.descer()


def _aviso(banco, marco: str, destinatario: str | None = "'P1'"):
    return banco.sql(
        "INSERT INTO nsp_avisos (caso_id, marco, referencia, destinatario_id) "
        f"VALUES ('{CASO}', '{marco}', gen_random_uuid()::text, {destinatario or 'NULL'});",
        papel="service_role",
    )


@pytest.mark.parametrize(
    "marco",
    [*encaminhamento_externo.MARCOS, *ao_confirmar.MARCOS, "caso_grave", "marco_de_uma_irma"],
    ids=lambda m: m.replace("_", " "),
)
def test_os_marcos_da_notificacao_externa_entram_somados_aos_que_ja_valiam(banco, marco):
    assert _aviso(banco, marco).returncode == 0, marco


def test_o_marco_inventado_continua_recusado(banco):
    assert "nsp_avisos_marco_check" in _aviso(banco, "marco_inventado").stderr


@pytest.mark.parametrize("marco", [encaminhamento_externo.MARCO_DO_SETOR, "confirmacao_de_recebimento"])
def test_o_email_ao_setor_sai_sem_destinatario_cadastrado(banco, marco):
    assert _aviso(banco, marco, None).returncode == 0, marco


@pytest.mark.parametrize("marco", [encaminhamento_externo.MARCO_DO_NUCLEO, "caso_grave"])
def test_o_resto_continua_com_destinatario(banco, marco):
    assert "nsp_avisos_destinatario_check" in _aviso(banco, marco, None).stderr
