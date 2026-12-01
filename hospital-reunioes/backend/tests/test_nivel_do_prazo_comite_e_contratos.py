"""O Nível do prazo nas listas do Comitê de Conduta e de Contratos (issue #2390, PRD #2342, ADR 0118).

Os Casos do Comitê, a MINHA VEZ e os Contratos passam a levar `nivel_do_prazo`
(0 a 5) e `rotulo_do_selo`, que o servidor calcula contando os dias úteis até o
prazo do rito ou o vencimento do contrato. A data do prazo de cada item não
muda: só o nível olha os dias úteis.
"""

from __future__ import annotations

import os
import sys
from datetime import date, timedelta

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_contas_medicas_contratos import HOJE as HOJE_DOS_CONTRATOS  # noqa: E402
from test_contas_medicas_contratos import _banco_com_contratos  # noqa: E402

from app.services.contas_medicas.contratos import listar_contratos  # noqa: E402

# ═══════════════════════════════════════════════════════════════════════════
# Contratos: o nível conta os dias úteis até o vencimento
# ═══════════════════════════════════════════════════════════════════════════

# HOJE_DOS_CONTRATOS é terça, 02/03/2027.


def _selos_dos_contratos(banco) -> dict[str, tuple[int, str]]:
    return {
        linha["sigla"]: (linha["nivel_do_prazo"], linha["rotulo_do_selo"])
        for linha in listar_contratos(banco, HOJE_DOS_CONTRATOS)
    }


class TestNivelDoPrazoDosContratos:
    def test_cada_contrato_leva_o_nivel_e_o_rotulo_do_selo_pelo_vencimento(self):
        banco = _banco_com_contratos(
            ("VENCIDO", "2027-03-01", {}),
            ("HOJE", "2027-03-02", {}),
            ("QUINTA", "2027-03-04", {}),
            ("SEXTA", "2027-03-05", {}),
            ("LONGE", "2028-01-10", {}),
            ("SEM", None, {}),
        )

        assert _selos_dos_contratos(banco) == {
            "VENCIDO": (5, "Vencido há 1 dia"),
            "HOJE": (4, "Vence hoje"),
            "QUINTA": (3, "Vence 04/03"),
            "SEXTA": (2, "Vence 05/03"),
            "LONGE": (2, "Vence 10/01/2028"),
            "SEM": (0, "Sem contrato"),
        }

    def test_o_feriado_cadastrado_aproxima_o_vencimento_em_dias_uteis(self):
        """Sexta é o 3º dia útil depois de terça; com a quarta feriado, vira o 2º."""
        banco = _banco_com_contratos(("SEXTA", "2027-03-05", {}))
        banco.tabelas["ouvidoria_feriados"] = [{"data": "2027-03-03"}]

        assert _selos_dos_contratos(banco) == {"SEXTA": (3, "Vence 05/03")}

    def test_o_vencimento_os_dias_e_a_situacao_continuam_os_de_hoje(self):
        """O nível não troca o prazo do contrato para dias úteis: os dias que
        faltam seguem corridos e a situação segue a da spec."""
        banco = _banco_com_contratos(("SEXTA", "2027-03-05", {}), ("LONGE", "2027-06-01", {}))
        banco.tabelas["ouvidoria_feriados"] = [{"data": "2027-03-03"}]

        linhas = {linha["sigla"]: linha for linha in listar_contratos(banco, HOJE_DOS_CONTRATOS)}

        assert {s: (linha["contrato"]["vencimento"], linha["dias"], linha["situacao"]) for s, linha in linhas.items()} == {
            "SEXTA": ("2027-03-05", 3, "NEGOCIAR"),
            "LONGE": ("2027-06-01", 91, "EM_DIA"),
        }
