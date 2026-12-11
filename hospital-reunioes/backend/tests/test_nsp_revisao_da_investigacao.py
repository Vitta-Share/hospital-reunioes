"""A revisão do agente ao concluir a investigação e a devolução pela
Presidência (issue #2538, PRD #2475).

Um bloco por critério de aceite:

1. concluir chama a revisão; insuficiente devolve os motivos sem concluir, e
   quem investiga corrige ou conclui assim mesmo;
2. erro, cota ou tempo esgotado do agente gravam "sem revisão" e concluem;
3. a Presidência vê a marca de "concluída depois de aviso";
4. a Presidência devolve uma vez; a segunda devolução é recusada;
5. o arquivo de casos do teste de aceite do agente está no formato do script.

O banco é o dublê em memória dos testes da designação. Só dado fictício.
"""

from __future__ import annotations

import json
import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_nsp_designacao_da_investigacao import PACIENTE_FICTICIO, PRESIDENTE, TITULAR, _cliente  # noqa: E402
from test_nsp_investigacao_guiada import (  # noqa: E402
    CASO_ID,
    CONCLUSAO,
    INVESTIGACAO,
    LEITO_DO_PACIENTE,
    ROTEIRO,
    _banco,
    _designar,
    _minimo,
    _Modelo,
    agente,  # noqa: F401 (fixture)
)

from app.limiter import limiter  # noqa: E402
from app.services.seguranca_do_paciente import investigacao  # noqa: E402


@pytest.fixture(autouse=True)
def _limite_zerado():
    limiter._storage.reset()
    yield
    limiter._storage.reset()


DESIGNACAO = f"/api/nsp/designacao/{CASO_ID}"
DEVOLUCAO = f"{DESIGNACAO}/devolucao"

MOTIVO_FRACO = "A ação imediata é dirigida a uma pessoa: troque por uma barreira do sistema."
INSUFICIENTE = {"veredito": "insuficiente", "motivos": [MOTIVO_FRACO]}
SUFICIENTE = {"veredito": "suficiente", "motivos": []}


class _ModeloEmSequencia(_Modelo):
    """O roteiro na designação e, depois, a revisão na conclusão."""

    def __init__(self, *respostas):
        super().__init__(respostas[0])
        self.fila = list(respostas)

    def _create(self, **kwargs):
        self.resposta = self.fila.pop(0) if len(self.fila) > 1 else self.fila[0]
        return super()._create(**kwargs)


@pytest.fixture
def ligar(monkeypatch, agente):  # noqa: F811
    from anthropic_apoio import trocar_o_agente

    def _ligar(*respostas) -> _ModeloEmSequencia:
        agente(ROTEIRO)
        modelo = _ModeloEmSequencia(ROTEIRO, *respostas)
        trocar_o_agente(monkeypatch, modelo)
        return modelo

    return _ligar


def _concluir(banco, retorno: dict, *, assim_mesmo: bool = False):
    return _cliente(banco, TITULAR).post(CONCLUSAO, json={"retorno": retorno, "concluir_assim_mesmo": assim_mesmo})


def _linha(banco) -> dict:
    [linha] = banco.tabelas["nsp_investigacoes"]
    return linha


# ═══════════════════════════════════════════════════════════════════════════
# 1. Concluir chama a revisão
# ═══════════════════════════════════════════════════════════════════════════


def test_insuficiente_devolve_os_motivos_e_nao_conclui(ligar):
    modelo = ligar(INSUFICIENTE)
    banco = _banco("C")
    [caso] = banco.tabelas["nsp_notificacoes"]
    caso["relato"] = f"{PACIENTE_FICTICIO}, do {LEITO_DO_PACIENTE}, caiu ao ir ao banheiro."
    _designar(banco, TITULAR)
    retorno = _minimo(
        fatores_contribuintes=f"{PACIENTE_FICTICIO} no {LEITO_DO_PACIENTE} estava sem a grade levantada.",
        acao_imediata="Advertir a técnica do plantão.",
    )

    resposta = _concluir(banco, retorno)

    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["concluida"] is False
    assert corpo["revisao"]["veredito"] == "insuficiente"
    assert corpo["revisao"]["motivos"] == [MOTIVO_FRACO]
    assert not _linha(banco).get("concluida_em")
    assert not banco.tabelas["nsp_designacoes"][0].get("concluida_em")
    # A revisão leu o retorno e o roteiro, sem o paciente.
    revisao = modelo.mensagens[-1]
    assert "Advertir a técnica do plantão." in revisao
    assert ROTEIRO["o_que_apurar"][0] in revisao
    assert PACIENTE_FICTICIO not in revisao
    assert LEITO_DO_PACIENTE not in revisao
    assert "Paciente do Prontuário" not in revisao


def test_concluir_assim_mesmo_marca_a_conclusao_depois_do_aviso(ligar):
    modelo = ligar(INSUFICIENTE)
    banco = _banco("C")
    _designar(banco, TITULAR)
    assert _concluir(banco, _minimo()).json()["concluida"] is False
    chamadas = len(modelo.mensagens)

    resposta = _concluir(banco, _minimo(), assim_mesmo=True)

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["concluida"] is True
    linha = _linha(banco)
    assert linha["concluida_em"]
    assert linha["concluida_apos_aviso"] is True
    assert linha["revisao"]["veredito"] == "insuficiente"
    assert len(modelo.mensagens) == chamadas  # o aviso já lido não paga outra revisão


def test_retorno_corrigido_depois_do_aviso_passa_por_nova_revisao(ligar):
    modelo = ligar(INSUFICIENTE, SUFICIENTE)
    banco = _banco("C")
    _designar(banco, TITULAR)
    assert _concluir(banco, _minimo()).json()["concluida"] is False

    resposta = _concluir(banco, _minimo(acao_imediata="Grade com trava e checagem no passômetro."))

    assert resposta.json()["concluida"] is True
    assert _linha(banco)["concluida_apos_aviso"] is False
    assert "Grade com trava" in modelo.mensagens[-1]


def test_suficiente_conclui_sem_aviso(ligar):
    ligar(SUFICIENTE)
    banco = _banco("C")
    _designar(banco, TITULAR)

    resposta = _concluir(banco, _minimo())

    assert resposta.json()["concluida"] is True
    assert _linha(banco)["revisao"]["veredito"] == "suficiente"
    assert _linha(banco)["concluida_apos_aviso"] is False


# ═══════════════════════════════════════════════════════════════════════════
# 2. Agente fora do ar não trava
# ═══════════════════════════════════════════════════════════════════════════


@pytest.mark.parametrize("falha", ["erro", "tempo", "cota", "fora_do_formato"])
def test_falha_do_agente_grava_sem_revisao_e_conclui(ligar, falha):
    respostas = {
        "erro": RuntimeError("rede"),
        "tempo": TimeoutError("tempo esgotado"),
        "cota": INSUFICIENTE,
        "fora_do_formato": {"veredito": "talvez"},
    }
    ligar(respostas[falha])
    banco = _banco("C")
    _designar(banco, TITULAR)
    if falha == "cota":
        banco.vagas = 0

    resposta = _concluir(banco, _minimo())

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["concluida"] is True
    assert _linha(banco)["revisao"]["veredito"] == investigacao.SEM_REVISAO
    assert _linha(banco)["concluida_apos_aviso"] is False


def test_com_o_agente_desligado_conclui_sem_revisao():
    banco = _banco("C")
    _designar(banco, TITULAR)

    assert _concluir(banco, _minimo()).json()["concluida"] is True
    assert _linha(banco)["revisao"]["veredito"] == investigacao.SEM_REVISAO


# ═══════════════════════════════════════════════════════════════════════════
# 3. A Presidência vê a marca
# ═══════════════════════════════════════════════════════════════════════════


def test_a_presidencia_ve_a_conclusao_depois_do_aviso(ligar):
    ligar(INSUFICIENTE)
    banco = _banco("C")
    _designar(banco, TITULAR)
    _concluir(banco, _minimo())
    _concluir(banco, _minimo(), assim_mesmo=True)

    corpo = _cliente(banco, PRESIDENTE).get(DESIGNACAO).json()

    assert corpo["investigacao"]["concluida_apos_aviso"] is True
    assert corpo["investigacao"]["motivos_do_aviso"] == [MOTIVO_FRACO]
    assert corpo["investigacao"]["pode_devolver"] is True


def test_conclusao_sem_aviso_nao_leva_a_marca(ligar):
    ligar(SUFICIENTE)
    banco = _banco("C")
    _designar(banco, TITULAR)
    _concluir(banco, _minimo())

    corpo = _cliente(banco, PRESIDENTE).get(DESIGNACAO).json()

    assert corpo["investigacao"]["concluida_apos_aviso"] is False
    assert corpo["investigacao"]["motivos_do_aviso"] == []


# ═══════════════════════════════════════════════════════════════════════════
# 4. A devolução, uma vez só
# ═══════════════════════════════════════════════════════════════════════════


def test_a_presidencia_devolve_uma_vez_e_a_segunda_e_recusada(ligar):
    ligar(SUFICIENTE)
    banco = _banco("C")
    _designar(banco, TITULAR)
    _concluir(banco, _minimo())

    devolvida = _cliente(banco, PRESIDENTE).post(DEVOLUCAO, json={"motivo": "Falta a cronologia do plantão."})

    assert devolvida.status_code == 200, devolvida.text
    linha = _linha(banco)
    assert not linha.get("concluida_em")
    assert linha["devolvida_por"] == PRESIDENTE["id"]
    assert not banco.tabelas["nsp_designacoes"][0].get("concluida_em")
    tela = _cliente(banco, TITULAR).get(INVESTIGACAO).json()
    assert tela["pode_concluir"] is True
    assert tela["devolucao"]["motivo"] == "Falta a cronologia do plantão."
    assert _cliente(banco, PRESIDENTE).get(DESIGNACAO).json()["investigacao"]["pode_devolver"] is False

    assert _concluir(banco, _minimo()).json()["concluida"] is True
    segunda = _cliente(banco, PRESIDENTE).post(DEVOLUCAO, json={"motivo": "De novo."})

    assert segunda.status_code == 409
    assert _linha(banco)["concluida_em"]


def test_devolucao_pede_motivo_e_investigacao_concluida():
    banco = _banco("C")
    _designar(banco, TITULAR)
    cliente = _cliente(banco, PRESIDENTE)

    assert cliente.post(DEVOLUCAO, json={"motivo": "Cedo demais."}).status_code == 409
    _concluir(banco, _minimo())
    assert cliente.post(DEVOLUCAO, json={"motivo": "   "}).status_code == 422
    assert _linha(banco)["concluida_em"]


def test_so_a_presidencia_devolve():
    banco = _banco("C")
    _designar(banco, TITULAR)
    _concluir(banco, _minimo())

    assert _cliente(banco, TITULAR).post(DEVOLUCAO, json={"motivo": "Quero refazer."}).status_code == 403
    assert _linha(banco)["concluida_em"]


# ═══════════════════════════════════════════════════════════════════════════
# 5. O teste de aceite do agente, à mão
# ═══════════════════════════════════════════════════════════════════════════


def test_os_casos_do_teste_de_aceite_tem_bons_e_fracos_no_formato():
    from scripts import nsp_revisao_teste_de_aceite as aceite

    casos = aceite.carregar_casos()

    assert {c["esperado"] for c in casos} == {"suficiente", "insuficiente"}
    for caso in casos:
        assert investigacao.limpar_retorno(caso["retorno"]) is not None
        assert caso["relato"].strip()
        assert set(caso) >= {"id", "relato", "grau_de_dano", "roteiro", "retorno", "esperado"}


def test_o_teste_de_aceite_conta_acertos_e_erros():
    from scripts import nsp_revisao_teste_de_aceite as aceite

    casos = aceite.carregar_casos()
    bom = next(c for c in casos if c["esperado"] == "suficiente")
    fraco = next(c for c in casos if c["esperado"] == "insuficiente")
    respostas = [
        {"id": bom["id"], "veredito": "suficiente"},
        {"id": fraco["id"], "veredito": "suficiente"},
    ]

    placar = aceite.placar([bom, fraco], respostas)

    assert placar["acertos"] == 1
    assert placar["fracos_aprovados"] == [fraco["id"]]
    assert json.dumps(placar)
