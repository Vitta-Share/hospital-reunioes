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

from test_conduta_triagem import (  # noqa: E402
    COORDENACAO,
    DENTRO_RAPIDO,
    FORA_DP,
    HOJE,
    MEMBRO,
    SEGUNDO_LEITOR,
    Comite,
    _chave,  # noqa: F401  (a chave da cifra do relato, autouse)
)
from test_contas_medicas_contratos import CREDENCIAMENTO, _banco_com_contratos, _tela  # noqa: E402
from test_contas_medicas_contratos import HOJE as HOJE_DOS_CONTRATOS  # noqa: E402

from app.routers import contas_medicas_contratos as contratos_router  # noqa: E402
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

        assert {
            s: (linha["contrato"]["vencimento"], linha["dias"], linha["situacao"]) for s, linha in linhas.items()
        } == {
            "SEXTA": ("2027-03-05", 3, "NEGOCIAR"),
            "LONGE": ("2027-06-01", 91, "EM_DIA"),
        }


# ═══════════════════════════════════════════════════════════════════════════
# Comitê de Conduta: Casos e MINHA VEZ, pelo prazo do rito
# ═══════════════════════════════════════════════════════════════════════════


def _dia_util(n: int) -> date:
    """O n-ésimo dia útil depois de hoje (o dublê não tem feriado cadastrado)."""
    dia, contagem = HOJE, 0
    while contagem < n:
        dia += timedelta(days=1)
        if dia.weekday() < 5:
            contagem += 1
    return dia


def _rapido(comite: Comite, prazo: date) -> str:
    """Um caso no rito Rápido, triado e com o prazo do rito em `prazo`."""
    caso = comite.caso()
    comite.ok(COORDENACAO, caso, "triagem", DENTRO_RAPIDO)
    comite._linha(caso)["prazo_em"] = prazo.isoformat()
    return caso


def _encaminhado(comite: Comite) -> str:
    caso = comite.caso()
    comite.ok(COORDENACAO, caso, "triagem", FORA_DP)
    comite.ok(SEGUNDO_LEITOR, caso, "conferencia")
    comite.ok(COORDENACAO, caso, "encaminhamento")
    return caso


def _casos(comite: Comite) -> dict[str, dict]:
    resposta = comite.cliente(MEMBRO).get("/api/comite-de-conduta/casos")
    assert resposta.status_code == 200, resposta.text
    return {caso["id"]: caso for caso in resposta.json()["casos"]}


def _selo(item: dict) -> tuple[int, str]:
    return item["nivel_do_prazo"], item["rotulo_do_selo"]


class TestNivelDoPrazoNosCasosDoComite:
    def test_cada_caso_leva_o_nivel_e_o_rotulo_do_selo(self):
        comite = Comite()
        em_triagem = comite.caso()
        vencido = _rapido(comite, HOJE - timedelta(days=1))
        vence_hoje = _rapido(comite, HOJE)
        encaminhado = _encaminhado(comite)

        casos = _casos(comite)

        assert {caso_id: _selo(caso) for caso_id, caso in casos.items()} == {
            em_triagem: (0, "Sem prazo"),
            vencido: (5, "Vencido há 1 dia"),
            vence_hoje: (4, "Vence hoje"),
            encaminhado: (1, "Concluído"),
        }

    def test_ate_dois_dias_uteis_e_atencao_e_o_terceiro_esta_no_prazo(self):
        comite = Comite()
        segundo = _rapido(comite, _dia_util(2))
        terceiro = _rapido(comite, _dia_util(3))

        casos = _casos(comite)

        assert (casos[segundo]["nivel_do_prazo"], casos[terceiro]["nivel_do_prazo"]) == (3, 2)
        assert casos[terceiro]["rotulo_do_selo"].startswith("Vence ")

    def test_o_feriado_cadastrado_aproxima_o_prazo_em_dias_uteis(self):
        comite = Comite()
        terceiro = _rapido(comite, _dia_util(3))
        comite.banco.tabelas["ouvidoria_feriados"] = [{"data": _dia_util(1).isoformat()}]

        assert _casos(comite)[terceiro]["nivel_do_prazo"] == 3

    def test_o_prazo_do_rito_continua_o_de_hoje(self):
        """O nível não troca o prazo do rito para dias úteis: o `prazo_em`, os
        dias corridos que faltam e o vencido registrado seguem iguais."""
        comite = Comite()
        terceiro = _rapido(comite, _dia_util(3))
        comite.banco.tabelas["ouvidoria_feriados"] = [{"data": _dia_util(1).isoformat()}]

        caso = _casos(comite)[terceiro]

        assert (caso["prazo_em"], caso["faltam_dias"], caso["prazo_vencido"]) == (
            _dia_util(3).isoformat(),
            (_dia_util(3) - HOJE).days,
            False,
        )


class TestNivelDoPrazoNaMinhaVez:
    def test_cada_item_leva_o_nivel_e_o_rotulo_do_selo(self):
        comite = Comite()
        vencido = _rapido(comite, HOJE - timedelta(days=1))
        vence_hoje = _rapido(comite, HOJE)

        itens = {item["id"]: item for item in comite.minha_vez(SEGUNDO_LEITOR)}

        assert {caso_id: _selo(item) for caso_id, item in itens.items()} == {
            vencido: (5, "Vencido há 1 dia"),
            vence_hoje: (4, "Vence hoje"),
        }
        assert itens[vence_hoje]["prazo_em"] == HOJE.isoformat()

    def test_o_caso_ainda_sem_rito_nao_tem_prazo(self):
        comite = Comite()
        comite.caso()

        (item,) = comite.minha_vez(COORDENACAO)

        assert _selo(item) == (0, "Sem prazo")


# ═══════════════════════════════════════════════════════════════════════════
# Contrato das respostas: o selo viaja em todo item das três listas
# ═══════════════════════════════════════════════════════════════════════════

CAMPOS_DO_SELO = {"nivel_do_prazo", "rotulo_do_selo"}


def _conferir_o_selo(itens: list[dict]) -> None:
    """Todo item leva o nível de 0 a 5 e um rótulo de 1 a 20 letras (o selo cabe
    numa linha, PLATAFORMA.md), sem travessão nem meia-risca (ADR 0013)."""
    assert itens, "a lista veio vazia: o contrato não conferiu nada"
    for item in itens:
        assert CAMPOS_DO_SELO <= item.keys(), item
        assert type(item["nivel_do_prazo"]) is int and 0 <= item["nivel_do_prazo"] <= 5, item
        rotulo = item["rotulo_do_selo"]
        assert isinstance(rotulo, str) and 1 <= len(rotulo) <= 20, item
        assert "—" not in rotulo and "–" not in rotulo, item


class TestContratoDasRespostas:
    def test_get_contratos(self, monkeypatch):
        monkeypatch.setattr(contratos_router, "hoje_em_sao_paulo", lambda: HOJE_DOS_CONTRATOS)
        cliente, _ = _tela(CREDENCIAMENTO)

        resposta = cliente.get("/api/contas-medicas/contratos")

        assert resposta.status_code == 200, resposta.text
        contratos = resposta.json()["contratos"]
        _conferir_o_selo(contratos)
        assert [(c["sigla"], c["nivel_do_prazo"], c["rotulo_do_selo"]) for c in contratos] == [
            ("ALFA", 2, "Vence 01/05"),
            ("BETA", 0, "Sem contrato"),
        ]

    def test_get_casos_do_comite(self):
        comite = Comite()
        comite.caso()
        _rapido(comite, HOJE - timedelta(days=400))
        _encaminhado(comite)

        _conferir_o_selo(list(_casos(comite).values()))

    def test_get_minha_vez(self):
        comite = Comite()
        _rapido(comite, HOJE)
        _rapido(comite, HOJE + timedelta(days=90))

        _conferir_o_selo(comite.minha_vez(SEGUNDO_LEITOR))
