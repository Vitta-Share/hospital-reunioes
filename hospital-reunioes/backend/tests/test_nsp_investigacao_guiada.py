"""A Investigação guiada: o roteiro do agente e o retorno em camadas (issue
#2537, PRD #2475).

Um bloco por critério de aceite:

1. a designação dispara o roteiro do agente e a tela o mostra; com o agente
   fora do ar, a tela abre sem roteiro;
2. o retorno mínimo é exigido em todo caso, e as seções 5 a 10 na faixa A ou
   a pedido da Presidência;
3. o bloco do tipo segue a tabela do Notivisa;
4. corrigir o tipo e a sublista na investigação atualiza a notificação;
5. o caso da faixa A concluído volta à fila "A notificar na Anvisa" com as
   seções 5 a 10;
6. só investigador e colaborador abrem a tela.

O banco é o dublê em memória dos testes da designação. Só dado fictício.
"""

from __future__ import annotations

import json
import os
import sys
from types import SimpleNamespace
from typing import Any

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from anthropic_apoio import trocar_o_agente  # noqa: E402
from test_nsp_designacao_da_investigacao import (  # noqa: E402
    CASO_ID,
    DE_FORA,
    DIRETORA,
    PACIENTE_FICTICIO,
    PRESIDENTE,
    SUBSTITUTO,
    TITULAR,
    _cliente,
)
from test_nsp_designacao_da_investigacao import _banco as _banco_da_designacao  # noqa: E402

from app.config import settings  # noqa: E402
from app.routers import seguranca_do_paciente_notivisa as notivisa_router  # noqa: E402
from app.services.seguranca_do_paciente import ficha_do_notivisa  # noqa: E402
from app.services.seguranca_do_paciente import formulario_do_notivisa as notivisa  # noqa: E402

DESIGNAR = f"/api/nsp/designacao/{CASO_ID}"
PEDIR_SECOES = f"/api/nsp/designacao/{CASO_ID}/secoes-completas"
INVESTIGACAO = f"/api/nsp/investigacoes/{CASO_ID}"
RETORNO = f"{INVESTIGACAO}/retorno"
CONCLUSAO = f"{INVESTIGACAO}/conclusao"

QUEDA = "Queda do paciente"
SUBLISTA_DA_QUEDA = {"Tipo de queda": "Escorregar", "Queda envolvendo / local do incidente": ["Banheiro"]}
LESAO = "Lesão por pressão"
SUBLISTA_DA_LESAO = {
    "Classificação da lesão por pressão:": "Estágio 2 (perda parcial da espessura da pele com exposição da derme)",
    "Envolveu dispositivo para a saúde (cateteres, sondas ou equipamentos):": "Não",
}
CATETER = "Incidentes relacionados à assistência à saúde envolvendo cateter / sonda / outros dispositivos"
PERGUNTA_DE_ESCLARECIMENTO = "A grade do leito estava levantada?"
# O leito que o dublê da designação grava no Paciente da notificação.
LEITO_DO_PACIENTE = "Leito 99"

ROTEIRO = {
    "o_que_apurar": ["Se a grade do leito estava levantada."],
    "o_que_reunir": ["A escala do plantão da noite."],
    "cronologia": ["22h: o paciente pede ajuda para ir ao banheiro (a confirmar)."],
    "fatores_a_investigar": ["Tarefa: a avaliação do risco de queda na admissão."],
}

# Uma opção válida de cada seção 5 a 10, pela tabela.
SECOES_COMPLETAS = {
    str(secao.numero): {campo.rotulo: [campo.opcoes[0]]}
    for secao in notivisa.SECOES
    if secao.numero in notivisa.SECOES_EXIGIDAS_EM_OBITO_E_NEVER_EVENT
    for campo in [next(c for c in secao.campos if c.opcoes)]
}


class _Modelo:
    """O cliente da Anthropic de mentira, que guarda as mensagens."""

    def __init__(self, resposta):
        self.resposta = resposta
        self.mensagens: list[str] = []
        self.messages = SimpleNamespace(create=self._create)

    def _create(self, **kwargs):
        self.mensagens.append(json.dumps(kwargs["messages"], ensure_ascii=False))
        if isinstance(self.resposta, Exception):
            raise self.resposta
        return SimpleNamespace(
            stop_reason="end_turn", content=[SimpleNamespace(type="text", text=json.dumps(self.resposta))]
        )


def _banco(faixa: str = "C", tipo: str = QUEDA, sublista: dict | None = None, **externa):
    banco = _banco_da_designacao(faixa)
    banco.tabelas["nsp_triagens"] = [
        {
            "id": "tri-agente",
            "notificacao_id": CASO_ID,
            "autor_tipo": "agente",
            "versao": 1,
            "faixa": faixa,
            "notivisa_tipo": tipo,
            "notivisa_sublista": dict(SUBLISTA_DA_QUEDA if sublista is None else sublista),
            "destino": "notivisa",
            "perguntas_de_esclarecimento": [PERGUNTA_DE_ESCLARECIMENTO],
        },
        {
            "id": "tri-pessoa",
            "notificacao_id": CASO_ID,
            "autor_tipo": "pessoa",
            "versao": 2,
            "faixa": faixa,
            "notivisa_tipo": tipo,
            "notivisa_sublista": dict(SUBLISTA_DA_QUEDA if sublista is None else sublista),
            "destino": "notivisa",
            "grau_de_dano": "grave",
        },
    ]
    banco.tabelas["nsp_notificacoes_externas"] = [
        {
            "id": "ext-1",
            "notificacao_id": CASO_ID,
            "sistema": "notivisa",
            "prazo_legal": "2026-12-20T12:00:00+00:00",
            "estado": "pendente",
            "numero_notivisa": None,
            "complemento_pendente": False,
            **externa,
        }
    ]
    banco.vagas = 10

    def _rpc(nome: str, params: dict):
        reservada = nome == "nsp_agente_reservar_chamada" and banco.vagas > 0
        banco.vagas -= int(reservada)
        return SimpleNamespace(execute=lambda: SimpleNamespace(data=[{"reservada": reservada}]))

    banco.rpc = _rpc
    return banco


def _designar(banco, investigador: dict) -> None:
    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": investigador["id"], "citados": []})
    assert resposta.status_code == 201, resposta.text


def _minimo(**campos) -> dict[str, Any]:
    retorno = {
        "paciente": {"nome": "Paciente do Prontuário", "atendimento": "ATD-0001", "leito": "Leito 99"},
        "tipo": QUEDA,
        "sublista": dict(SUBLISTA_DA_QUEDA),
        "bloco_do_tipo": {
            "Escala de risco de queda usada": "Morse",
            "Pontuação na escala de risco de queda antes do incidente": "55",
        },
        "fatores_contribuintes": "Grade baixada no banho; piso molhado.",
        "acao_imediata": "Avaliação médica e reforço da grade.",
    }
    return {**retorno, **campos}


def _concluir(banco, retorno: dict, pessoa: dict = TITULAR):
    return _cliente(banco, pessoa).post(CONCLUSAO, json={"retorno": retorno})


@pytest.fixture
def agente(monkeypatch):
    def _ligar(resposta) -> _Modelo:
        modelo = _Modelo(resposta)
        trocar_o_agente(monkeypatch, modelo)
        monkeypatch.setattr(settings, "nsp_agente_ligado", True)
        return modelo

    return _ligar


# ═══════════════════════════════════════════════════════════════════════════
# 1. O roteiro do agente
# ═══════════════════════════════════════════════════════════════════════════


def test_a_designacao_dispara_o_roteiro_e_a_tela_o_mostra(agente):
    modelo = agente(ROTEIRO)
    banco = _banco("C")
    # O relato cita o Paciente da notificação pelo nome e pelo leito, para
    # provar que o roteiro raspa os dois antes de ir ao modelo externo.
    [caso] = banco.tabelas["nsp_notificacoes"]
    caso["relato"] = f"{PACIENTE_FICTICIO}, do {LEITO_DO_PACIENTE}, caiu ao ir ao banheiro."

    _designar(banco, TITULAR)
    resposta = _cliente(banco, TITULAR).get(INVESTIGACAO)

    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["roteiro"] == ROTEIRO
    assert corpo["perguntas_de_esclarecimento"] == [PERGUNTA_DE_ESCLARECIMENTO]
    [mensagem] = modelo.mensagens
    assert PERGUNTA_DE_ESCLARECIMENTO in mensagem
    assert "caiu ao ir ao banheiro" in mensagem
    assert PACIENTE_FICTICIO not in mensagem
    assert LEITO_DO_PACIENTE not in mensagem


@pytest.mark.parametrize("falha", ["fora_do_ar", "fora_do_formato"])
def test_com_o_agente_fora_do_ar_a_tela_abre_sem_roteiro(agente, falha):
    agente(RuntimeError("rede") if falha == "fora_do_ar" else {"o_que_apurar": "não é lista"})
    banco = _banco("C")

    _designar(banco, TITULAR)
    resposta = _cliente(banco, TITULAR).get(INVESTIGACAO)

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["roteiro"] is None


def test_sem_cota_do_dia_o_roteiro_nao_chama_o_agente(agente):
    modelo = agente(ROTEIRO)
    banco = _banco("C")
    banco.vagas = 0

    _designar(banco, TITULAR)

    assert modelo.mensagens == []
    assert _cliente(banco, TITULAR).get(INVESTIGACAO).json()["roteiro"] is None


# ═══════════════════════════════════════════════════════════════════════════
# 2. O retorno em camadas
# ═══════════════════════════════════════════════════════════════════════════


def test_o_retorno_minimo_e_exigido_em_todo_caso():
    banco = _banco("C")
    _designar(banco, TITULAR)

    vazio = _concluir(banco, {})

    assert vazio.status_code == 422
    for falta in ("paciente", "fatores contribuintes", "ação imediata"):
        assert falta in vazio.json()["detail"]
    assert not banco.tabelas.get("nsp_investigacoes")

    resposta = _concluir(banco, _minimo())

    assert resposta.status_code == 200, resposta.text
    [linha] = banco.tabelas["nsp_investigacoes"]
    assert linha["concluida_por"] == TITULAR["id"]
    assert banco.tabelas["nsp_designacoes"][0]["concluida_em"]


def test_o_rascunho_do_retorno_fica_gravado_para_a_tela():
    banco = _banco("C")
    _designar(banco, TITULAR)

    gravado = _cliente(banco, TITULAR).put(RETORNO, json={"retorno": {"acao_imediata": "Grade levantada."}})

    assert gravado.status_code == 200, gravado.text
    corpo = _cliente(banco, TITULAR).get(INVESTIGACAO).json()
    assert corpo["retorno"]["acao_imediata"] == "Grade levantada."
    assert corpo["concluida_em"] is None


def test_na_faixa_a_as_secoes_5_a_10_sao_exigidas():
    banco = _banco("A")
    _designar(banco, DIRETORA)

    sem_secoes = _concluir(banco, _minimo(), DIRETORA)

    assert sem_secoes.status_code == 422
    assert "seção 5" in sem_secoes.json()["detail"]
    assert "seção 10" in sem_secoes.json()["detail"]
    assert _concluir(banco, _minimo(secoes=SECOES_COMPLETAS), DIRETORA).status_code == 200


def test_fora_da_faixa_a_as_secoes_so_sao_exigidas_a_pedido_da_presidencia():
    banco = _banco("B")
    _designar(banco, DIRETORA)
    assert _cliente(banco, DIRETORA).get(INVESTIGACAO).json()["exige_secoes_completas"] is False

    pedido = _cliente(banco, PRESIDENTE).post(PEDIR_SECOES)

    assert pedido.status_code == 200, pedido.text
    assert _cliente(banco, DIRETORA).get(INVESTIGACAO).json()["exige_secoes_completas"] is True
    sem_secoes = _concluir(banco, _minimo(), DIRETORA)
    assert sem_secoes.status_code == 422
    assert "seção 5" in sem_secoes.json()["detail"]


def test_so_a_presidencia_pede_as_secoes_completas():
    banco = _banco("C")
    _designar(banco, TITULAR)

    assert _cliente(banco, TITULAR).post(PEDIR_SECOES).status_code == 403


def test_secao_marcada_fora_das_opcoes_do_notivisa_e_recusada():
    banco = _banco("A")
    _designar(banco, DIRETORA)

    resposta = _concluir(banco, _minimo(secoes={"5": {"Fatores Externos": ["Inventada"]}}), DIRETORA)

    assert resposta.status_code == 422
    assert "seção 5" in resposta.json()["detail"]


# ═══════════════════════════════════════════════════════════════════════════
# 3. O bloco do tipo segue a tabela do Notivisa
# ═══════════════════════════════════════════════════════════════════════════


def test_na_queda_o_bloco_pede_a_escala_de_risco_de_queda():
    banco = _banco("C")
    _designar(banco, TITULAR)

    sem_escala = _concluir(banco, _minimo(bloco_do_tipo={}))

    assert sem_escala.status_code == 422
    assert "escala de risco de queda usada" in sem_escala.json()["detail"]


def test_escala_fora_da_lista_e_recusada():
    banco = _banco("C")
    _designar(banco, TITULAR)

    resposta = _cliente(banco, TITULAR).put(
        RETORNO, json={"retorno": _minimo(bloco_do_tipo={"Escala de risco de queda usada": "Inventada"})}
    )

    assert resposta.status_code == 422


def test_na_lesao_por_pressao_o_bloco_pede_o_braden_e_o_estagio():
    banco = _banco("C", tipo=LESAO, sublista=SUBLISTA_DA_LESAO)
    _designar(banco, TITULAR)
    sem_estagio = {k: v for k, v in SUBLISTA_DA_LESAO.items() if not k.startswith("Classificação")}

    resposta = _concluir(banco, _minimo(tipo=LESAO, sublista=sem_estagio, bloco_do_tipo={}))

    assert resposta.status_code == 422
    assert "braden" in resposta.json()["detail"].lower()
    assert "classificação da lesão por pressão" in resposta.json()["detail"]


def test_o_grau_da_flebite_so_e_pedido_quando_o_problema_e_flebite():
    banco = _banco("C")
    _designar(banco, TITULAR)
    obstrucao = {"Tipo de cateter / sonda / dispositivo": "Cateter venoso / arterial", "Problema ocorrido": "Obstrução"}
    flebite = {**obstrucao, "Problema ocorrido": "Flebite"}

    sem_grau = _concluir(banco, _minimo(tipo=CATETER, sublista=flebite, bloco_do_tipo={}))
    assert sem_grau.status_code == 422
    assert "grau da flebite" in sem_grau.json()["detail"]

    assert _concluir(banco, _minimo(tipo=CATETER, sublista=obstrucao, bloco_do_tipo={})).status_code == 200


# ═══════════════════════════════════════════════════════════════════════════
# 4. Corrigir o tipo e a sublista atualiza a notificação
# ═══════════════════════════════════════════════════════════════════════════


def test_corrigir_o_tipo_e_a_sublista_atualiza_a_notificacao():
    banco = _banco("C")
    _designar(banco, TITULAR)

    resposta = _concluir(
        banco, _minimo(tipo=LESAO, sublista=SUBLISTA_DA_LESAO, bloco_do_tipo={"Escore de Braden antes da lesão": "12"})
    )

    assert resposta.status_code == 200, resposta.text
    decisao = next(t for t in banco.tabelas["nsp_triagens"] if t["autor_tipo"] == "pessoa")
    assert (decisao["notivisa_tipo"], decisao["notivisa_sublista"]) == (LESAO, SUBLISTA_DA_LESAO)
    ficha = ficha_do_notivisa.abrir(banco, CASO_ID)
    assert ficha["secoes"][0]["campos"][0]["resposta"] == LESAO


def test_tipo_fora_da_tabela_do_notivisa_e_recusado():
    banco = _banco("C")
    _designar(banco, TITULAR)

    resposta = _concluir(banco, _minimo(tipo="Tipo inventado", sublista={}))

    assert resposta.status_code == 422
    assert next(t for t in banco.tabelas["nsp_triagens"] if t["autor_tipo"] == "pessoa")["notivisa_tipo"] == QUEDA


# ═══════════════════════════════════════════════════════════════════════════
# 5. O caso da faixa A volta à fila com as seções 5 a 10
# ═══════════════════════════════════════════════════════════════════════════


def test_caso_da_faixa_a_concluido_volta_a_fila_com_as_secoes_5_a_10():
    banco = _banco("A", estado="enviada", numero_notivisa="2026.12.000123")
    _designar(banco, DIRETORA)
    assert ficha_do_notivisa.fila(banco) == []

    resposta = _concluir(banco, _minimo(secoes=SECOES_COMPLETAS), DIRETORA)

    assert resposta.status_code == 200, resposta.text
    [item] = ficha_do_notivisa.fila(banco)
    assert item["id"] == CASO_ID
    assert item["complemento"] is True
    ficha = ficha_do_notivisa.abrir(banco, CASO_ID)
    assert ficha["caso"]["complemento_pendente"] is True
    secao_5 = next(s for s in ficha["secoes"] if s["numero"] == 5)
    [rotulo] = SECOES_COMPLETAS["5"]
    campo = next(c for c in secao_5["campos"] if c["rotulo"] == rotulo)
    assert campo["resposta"] == SECOES_COMPLETAS["5"][rotulo][0]

    cliente = _cliente(banco, PRESIDENTE)
    cliente.app.include_router(notivisa_router.router, prefix="/api")
    enviado = cliente.post(f"/api/nsp/notivisa/{CASO_ID}/complemento")

    assert enviado.status_code == 200, enviado.text
    assert ficha_do_notivisa.fila(banco) == []
    assert cliente.post(f"/api/nsp/notivisa/{CASO_ID}/complemento").status_code == 404


def test_caso_fora_da_faixa_a_concluido_nao_volta_a_fila():
    banco = _banco("B", estado="enviada", numero_notivisa="2026.12.000124")
    _designar(banco, DIRETORA)

    assert _concluir(banco, _minimo(), DIRETORA).status_code == 200

    assert ficha_do_notivisa.fila(banco) == []


# ═══════════════════════════════════════════════════════════════════════════
# 6. Só investigador e colaborador abrem a tela
# ═══════════════════════════════════════════════════════════════════════════


@pytest.mark.parametrize("pessoa", [DE_FORA, SUBSTITUTO, PRESIDENTE])
def test_quem_nao_investiga_nem_colabora_nao_abre_nem_grava(pessoa):
    banco = _banco("B")
    _designar(banco, DIRETORA)

    assert _cliente(banco, pessoa).get(INVESTIGACAO).status_code == 403
    assert _cliente(banco, pessoa).put(RETORNO, json={"retorno": _minimo()}).status_code == 403
    assert _concluir(banco, _minimo(), pessoa).status_code == 403


def test_o_colaborador_grava_o_rascunho_e_nao_conclui():
    banco = _banco("B")
    _designar(banco, DIRETORA)

    assert _cliente(banco, TITULAR).get(INVESTIGACAO).json()["pode_concluir"] is False
    assert _cliente(banco, TITULAR).put(RETORNO, json={"retorno": _minimo()}).status_code == 200
    assert _concluir(banco, _minimo(), TITULAR).status_code == 403
    assert not banco.tabelas["nsp_investigacoes"][0].get("concluida_em")


def test_investigacao_concluida_nao_muda_mais():
    banco = _banco("C")
    _designar(banco, TITULAR)
    assert _concluir(banco, _minimo()).status_code == 200

    assert _concluir(banco, _minimo()).status_code == 409
    assert _cliente(banco, TITULAR).put(RETORNO, json={"retorno": _minimo()}).status_code == 409
    assert _cliente(banco, TITULAR).get(INVESTIGACAO).json()["pode_concluir"] is False
