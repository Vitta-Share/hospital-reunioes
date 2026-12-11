"""O Paciente da notificação e os Dados mínimos no caso aberto (issue #2527,
ADR 0119 decisões 1 e 2).

O paciente fica fora do relato e só a Presidência, quem investiga e o Acesso
pleno o veem, também na notificação anônima. O membro comum, a Diretoria e
quem não está logado não. Todo caso aberto diz o que falta dos Dados mínimos.
Só dado fictício.
"""

from __future__ import annotations

import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_seguranca_do_paciente_agente_de_triagem import (  # noqa: E402
    NOTIFICACAO_IDENTIFICADA,
    SUGESTAO_DA_BOMBA,
    _banco_com,
    _com_modelo,
)
from test_seguranca_do_paciente_notificacoes import (  # noqa: E402
    DIRETOR,
    DIRETOR_EXECUTIVO,
    MEMBRO,
    PRESIDENTE,
)
from test_seguranca_do_paciente_suplente_em_exercicio import (  # noqa: E402
    CASO_A,
    _cliente,
    _com_as_faixas,
)
from test_seguranca_do_paciente_triagem import _notificacao  # noqa: E402

from app.config import settings  # noqa: E402
from app.services.seguranca_do_paciente import agente_de_triagem, triagem_do_agente  # noqa: E402
from app.services.seguranca_do_paciente.permissao import SituacaoNsp, recursos_nsp, ve_o_paciente  # noqa: E402

NOME_FICTICIO = "Paciente Fictício da Silva"
LEITO_FICTICIO = "Leito 99"
ATENDIMENTO_FICTICIO = "000000-FICT"
# O que o formulário do QR grava em `leito_ou_atendimento` nas notificações da fixture.
LEITO_DO_FORMULARIO = "Leito 4"

COM_PACIENTE = _notificacao(
    20,
    envolveu_paciente=True,
    anonimo=True,
    notificante_nome=None,
    notificante_contato=None,
    turno=None,
    nao_informados=["plantao"],
    setor_id=None,
)


def _banco_com_o_paciente():
    banco = _com_as_faixas()
    banco.tabelas["nsp_notificacoes"].append(dict(COM_PACIENTE))
    banco.tabelas["nsp_pacientes_da_notificacao"] = [
        {
            "notificacao_id": COM_PACIENTE["id"],
            "nome": NOME_FICTICIO,
            "leito": LEITO_FICTICIO,
            "atendimento": ATENDIMENTO_FICTICIO,
        }
    ]
    return banco


def _abrir(pessoa, caso=COM_PACIENTE):
    return _cliente(_banco_com_o_paciente(), pessoa).get(f"/api/nsp/notificacoes/{caso['id']}")


@pytest.mark.parametrize("pessoa", [PRESIDENTE, DIRETOR_EXECUTIVO], ids=["Presidência", "Acesso pleno"])
def test_presidencia_e_acesso_pleno_veem_o_paciente_mesmo_na_anonima(pessoa):
    resposta = _abrir(pessoa)

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["paciente"] == {
        "envolveu": True,
        "nome": NOME_FICTICIO,
        "nascimento": None,
        "leito": LEITO_FICTICIO,
        "atendimento": ATENDIMENTO_FICTICIO,
    }


def test_membro_comum_abre_o_caso_sem_o_paciente():
    resposta = _abrir(MEMBRO)

    assert resposta.status_code == 200, resposta.text
    assert "paciente" not in resposta.json()
    assert "leito_ou_atendimento" not in resposta.json()
    for dado in (NOME_FICTICIO, LEITO_FICTICIO, ATENDIMENTO_FICTICIO, LEITO_DO_FORMULARIO):
        assert dado not in resposta.text


def test_diretoria_abre_o_caso_grave_sem_o_paciente():
    banco = _banco_com_o_paciente()
    banco.tabelas["nsp_pacientes_da_notificacao"].append(
        {"notificacao_id": CASO_A["id"], "nome": NOME_FICTICIO, "leito": None, "atendimento": None}
    )

    resposta = _cliente(banco, DIRETOR).get(f"/api/nsp/notificacoes/{CASO_A['id']}")

    assert resposta.status_code == 200, resposta.text
    assert "paciente" not in resposta.json()
    assert "leito_ou_atendimento" not in resposta.json()
    for dado in (NOME_FICTICIO, LEITO_DO_FORMULARIO):
        assert dado not in resposta.text


def test_quem_nao_esta_logado_nao_ve_o_paciente():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from app.dependencies import get_supabase_client
    from app.limiter import limiter
    from app.routers import seguranca_do_paciente_notificacoes as notificacoes_router

    app = FastAPI()
    app.state.limiter = limiter
    app.include_router(notificacoes_router.router, prefix="/api")
    app.dependency_overrides[get_supabase_client] = _banco_com_o_paciente

    resposta = TestClient(app).get(f"/api/nsp/notificacoes/{COM_PACIENTE['id']}")

    assert resposta.status_code in (401, 403)
    assert NOME_FICTICIO not in resposta.text


def test_quem_investiga_ve_o_paciente_sem_ser_do_nucleo():
    """A designação nasce na fatia da investigação; a regra já a recebe."""
    de_fora = recursos_nsp(SituacaoNsp(False, None, False, False, False))

    assert ve_o_paciente(de_fora, investiga_o_caso=True) is True
    assert ve_o_paciente(de_fora, investiga_o_caso=False) is False


def test_o_caso_aberto_marca_o_dado_minimo_que_falta():
    resposta = _abrir(MEMBRO)

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["dados_minimos"]["faltam"] == [
        {"campo": "setor", "rotulo": "Setor da ocorrência", "estado": "ausente"},
        {"campo": "plantao", "rotulo": "Plantão", "estado": "nao_informado"},
    ]


def test_caso_sem_o_paciente_respondido_falta_o_paciente():
    sem_leito = _notificacao(21, leito_ou_atendimento=None)
    banco = _banco_com_o_paciente()
    banco.tabelas["nsp_notificacoes"].append(dict(sem_leito))

    resposta = _cliente(banco, PRESIDENTE).get(f"/api/nsp/notificacoes/{sem_leito['id']}")

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["paciente"] == {
        "envolveu": None,
        "nome": None,
        "nascimento": None,
        "leito": None,
        "atendimento": None,
    }
    assert [f["campo"] for f in resposta.json()["dados_minimos"]["faltam"]] == ["paciente"]


def test_o_leito_do_formulario_do_qr_e_o_paciente_do_caso():
    """O formulário do QR grava o leito ou o atendimento na notificação: ele
    conta como paciente e só chega a quem vê o paciente."""
    resposta = _abrir(PRESIDENTE, CASO_A)

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["paciente"] == {
        "envolveu": True,
        "nome": None,
        "nascimento": None,
        "leito": LEITO_DO_FORMULARIO,
        "atendimento": None,
    }
    assert "leito_ou_atendimento" not in resposta.json()
    assert resposta.json()["dados_minimos"]["faltam"] == []


@pytest.mark.parametrize("pessoa", [MEMBRO, DIRETOR], ids=["membro comum", "Diretoria"])
def test_a_lista_de_casos_nao_traz_o_leito_a_quem_nao_ve_o_paciente(pessoa):
    """A lista segue a regra do caso aberto (issue #2560): o leito ou o
    atendimento do formulário do QR é o paciente."""
    resposta = _cliente(_banco_com_o_paciente(), pessoa).get("/api/nsp/notificacoes")

    assert resposta.status_code == 200, resposta.text
    casos = resposta.json()["notificacoes"]
    assert CASO_A["id"] in [caso["id"] for caso in casos]
    assert LEITO_DO_FORMULARIO not in resposta.text
    assert all("leito_ou_atendimento" not in caso for caso in casos)


def test_a_presidencia_ve_o_leito_na_lista_de_casos():
    resposta = _cliente(_banco_com_o_paciente(), PRESIDENTE).get("/api/nsp/notificacoes")

    assert resposta.status_code == 200, resposta.text
    caso = next(c for c in resposta.json()["notificacoes"] if c["id"] == CASO_A["id"])
    assert caso["leito_ou_atendimento"] == LEITO_DO_FORMULARIO


# ═══════════════════════════════════════════════════════════════════════════
# O paciente nunca vai ao agente (o montador do pedido)
# ═══════════════════════════════════════════════════════════════════════════

# Nome fora da base de nomes, em minúscula, que a pseudonimização deixa passar.
PACIENTE_FORA_DA_BASE = {"nome": "qxwurt ykzzab", "leito": "Leito 7B", "atendimento": "445566"}
RELATO_COM_O_PACIENTE = "o paciente qxwurt ykzzab, do leito 7b, atendimento 445566, caiu da cama."


def test_o_paciente_nao_vai_no_texto_do_agente():
    linha = {**NOTIFICACAO_IDENTIFICADA, "relato": RELATO_COM_O_PACIENTE}
    entrada = triagem_do_agente.entrada_da_notificacao(linha, setor="UTI Adulto", paciente=PACIENTE_FORA_DA_BASE)
    texto = triagem_do_agente.montar_notificacao(entrada)

    for dado in ("qxwurt", "ykzzab", "7b", "445566"):
        assert dado not in texto.lower(), dado
    assert "caiu da cama" in texto


def test_a_triagem_do_agente_tira_o_paciente_do_pedido(monkeypatch):
    monkeypatch.setattr(settings, "anthropic_api_key", "chave-de-teste")
    monkeypatch.setattr(settings, "nsp_agente_ligado", True)
    modelo = _com_modelo(monkeypatch, SUGESTAO_DA_BOMBA)
    linha = {**NOTIFICACAO_IDENTIFICADA, "relato": RELATO_COM_O_PACIENTE}
    banco = _banco_com(linha)
    banco.tabelas["nsp_pacientes_da_notificacao"] = [{"notificacao_id": linha["id"], **PACIENTE_FORA_DA_BASE}]

    agente_de_triagem.triar_notificacao_do_nucleo(banco, linha["id"])

    [chamada] = modelo.chamadas
    pedido = str(chamada["messages"]).lower()
    assert "caiu da cama" in pedido
    for dado in ("qxwurt", "ykzzab", "445566"):
        assert dado not in pedido, dado


def test_o_leito_do_formulario_do_qr_nao_vai_no_texto_do_agente():
    linha = {
        **NOTIFICACAO_IDENTIFICADA,
        "leito_ou_atendimento": "Box 7C",
        "relato": "No box 7c a bomba alarmou e ninguém ouviu.",
    }
    texto = triagem_do_agente.montar_notificacao(triagem_do_agente.entrada_da_notificacao(linha, setor="UTI Adulto"))

    assert "7c" not in texto.lower()
    assert "a bomba alarmou" in texto


@pytest.mark.parametrize("campo", ["leito", "atendimento"])
def test_leito_curto_sai_inteiro_sem_estragar_data_e_dose(campo):
    relato = "Em 12/03/2026 o paciente do leito 2 recebeu 20 ml, e não 2 ml."
    entrada = triagem_do_agente.entrada_da_notificacao(
        {**NOTIFICACAO_IDENTIFICADA, "relato": relato}, setor="UTI Adulto", paciente={campo: "2"}
    )

    assert "12/03/2026" in entrada["relato"]
    assert "20 ml" in entrada["relato"]
    assert " 2 " not in entrada["relato"]
