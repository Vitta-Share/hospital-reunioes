"""A fila "A notificar na Anvisa" e a Ficha do Notivisa (issue #2535, PRD #2475).

O que a issue promete, um bloco por critério de aceite:

1. a fila lista os casos a notificar no Notivisa, ordenados pelo prazo legal;
2. a ficha segue a ordem e as palavras da tabela do Notivisa (o Copiar é do
   teste da tela);
3. o paciente não aparece na ficha;
4. o campo que falta mostra quem deve trazê-lo;
5. gravar o número do Notivisa tira o caso da fila.

O banco é o dublê em memória dos testes da triagem. As pessoas são de teste.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_seguranca_do_paciente_triagem import (  # noqa: E402
    CLINICO,
    MEMBRO,
    PRESIDENTE,
    QUEDA,
    _notificacao,
    _sugestao,
)
from test_seguranca_do_paciente_triagem import _banco as _banco_da_triagem  # noqa: E402

from app.dependencies import get_current_user, get_supabase_client  # noqa: E402
from app.limiter import limiter  # noqa: E402
from app.routers import seguranca_do_paciente_notivisa as notivisa_router  # noqa: E402
from app.services.seguranca_do_paciente import formulario_do_notivisa as notivisa  # noqa: E402

FILA = "/api/nsp/notivisa"
NOME_DO_PACIENTE = "Maria Paciente da Silva"
LEITO_DO_PACIENTE = "Leito 917"
ATENDIMENTO_DO_PACIENTE = "ATD-554433"


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    limiter._storage.reset()
    yield
    limiter._storage.reset()


def _cliente(banco, pessoa: dict[str, Any] = PRESIDENTE) -> TestClient:
    app = FastAPI()
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    app.include_router(notivisa_router.router, prefix="/api")

    async def _usuario() -> dict[str, Any]:
        return {"id": pessoa["auth_user_id"], "email": pessoa["email"], "metadata": {}}

    app.dependency_overrides[get_current_user] = _usuario
    app.dependency_overrides[get_supabase_client] = lambda: banco
    return TestClient(app)


def _decisao(caso: dict, **campos) -> dict[str, Any]:
    """A triagem confirmada pela Presidência."""
    return _sugestao(caso, versao=2, autor_tipo="pessoa", autor_id="P1", **campos)


def _externa(caso: dict, prazo_legal: str, sistema: str = "notivisa", estado: str = "pendente") -> dict[str, Any]:
    return {
        "id": f"ext-{caso['numero']}",
        "notificacao_id": caso["id"],
        "sistema": sistema,
        "prazo_legal": prazo_legal,
        "estado": estado,
        "numero_notivisa": None,
        "enviada_em": None,
        "enviada_por": None,
    }


def _banco(casos: list[dict], triagens: list[dict], externas: list[dict], pacientes: list[dict] | None = None):
    banco = _banco_da_triagem(casos, triagens)
    banco.tabelas["nsp_notificacoes_externas"] = [dict(e) for e in externas]
    banco.tabelas["nsp_pacientes_da_notificacao"] = [dict(p) for p in (pacientes or [])]
    return banco


def _ficha(banco, caso: dict, pessoa: dict[str, Any] = PRESIDENTE) -> dict[str, Any]:
    resposta = _cliente(banco, pessoa).get(f"{FILA}/{caso['id']}")
    assert resposta.status_code == 200, resposta.text
    return resposta.json()


def _campo(ficha: dict, secao: int, pergunta: str) -> dict[str, Any]:
    da_secao = next(s for s in ficha["secoes"] if s["numero"] == secao)
    return next(c for c in da_secao["campos"] if c["pergunta"] == pergunta)


# ═══════════════════════════════════════════════════════════════════════════
# 1. A fila, pelo prazo legal
# ═══════════════════════════════════════════════════════════════════════════


def test_a_fila_lista_os_casos_a_notificar_pelo_prazo_legal():
    tarde, cedo, do_meio = _notificacao(1), _notificacao(2), _notificacao(3)
    no_vigimed, ja_enviado = _notificacao(4), _notificacao(5)
    casos = [tarde, cedo, do_meio, no_vigimed, ja_enviado]
    banco = _banco(
        casos,
        [_decisao(c) for c in casos],
        [
            _externa(tarde, "2026-12-15T12:00:00+00:00"),
            _externa(cedo, "2026-11-20T12:00:00+00:00"),
            _externa(do_meio, "2026-12-01T12:00:00+00:00"),
            _externa(no_vigimed, "2026-11-01T12:00:00+00:00", sistema="vigimed"),
            _externa(ja_enviado, "2026-11-02T12:00:00+00:00", estado="enviada"),
        ],
    )

    resposta = _cliente(banco).get(FILA)

    assert resposta.status_code == 200, resposta.text
    fila = resposta.json()["fila"]
    assert [item["protocolo"] for item in fila] == ["NSP-2026-0002", "NSP-2026-0003", "NSP-2026-0001"]
    assert fila[0]["prazo_legal"] == "2026-11-20T12:00:00+00:00"
    assert fila[0]["tipo"] == CLINICO
    assert fila[0]["faixa"] == "D"


def test_so_a_presidencia_abre_a_fila_e_a_ficha():
    caso = _notificacao(1)
    banco = _banco([caso], [_decisao(caso)], [_externa(caso, "2026-11-20T12:00:00+00:00")])

    assert _cliente(banco, MEMBRO).get(FILA).status_code == 403
    assert _cliente(banco, MEMBRO).get(f"{FILA}/{caso['id']}").status_code == 403


# ═══════════════════════════════════════════════════════════════════════════
# 2. A ordem e as palavras do Notivisa
# ═══════════════════════════════════════════════════════════════════════════


def test_a_ficha_segue_a_ordem_e_as_palavras_da_tabela_do_notivisa():
    caso = _notificacao(1, relato="O paciente escorregou no banheiro ao levantar sozinho.")
    sublista = {"Tipo de queda": "Escorregar", "Queda envolvendo / local do incidente": ["Banheiro"]}
    banco = _banco(
        [caso],
        [_decisao(caso, notivisa_tipo=QUEDA, notivisa_sublista=sublista, grau_de_dano="leve")],
        [_externa(caso, "2026-11-20T12:00:00+00:00")],
    )

    ficha = _ficha(banco, caso)

    assert [s["numero"] for s in ficha["secoes"]] == list(range(1, 11))
    assert ficha["secoes"][0]["titulo"] == "Classificação do tipo de incidente / evento adverso"
    assert ficha["secoes"][1]["titulo"] == "Consequências para o Paciente"
    assert [c["pergunta"] for c in ficha["secoes"][0]["campos"]] == [
        "Por favor, indique qual incidente / evento adverso ocorreu:",
        "Tipo de queda",
        "Queda envolvendo / local do incidente",
        "Problema ocorrido",
        "Descreva um breve relato do incidente ocorrido:",
    ]
    assert _campo(ficha, 1, notivisa.PERGUNTA_DO_TIPO)["resposta"] == "Queda do paciente"
    assert _campo(ficha, 1, "Tipo de queda")["resposta"] == "Escorregar"
    assert _campo(ficha, 1, "Queda envolvendo / local do incidente")["resposta"] == "Banheiro"
    assert _campo(ficha, 1, notivisa.RELATO)["resposta"] == "O paciente escorregou no banheiro ao levantar sozinho."
    assert _campo(ficha, 2, "Selecione o grau do dano")["resposta"] == "Leve"
    assert _campo(ficha, 4, "Em que data ocorreu o incidente / evento adverso?")["resposta"] == "10/11/2026"
    assert (
        _campo(ficha, 4, "Em que período ocorreu o incidente / evento adverso?")["resposta"]
        == "Durante a noite/madrugada (19:00h às 07:00h)"
    )
    assert _campo(ficha, 4, "Em que serviço de saúde ocorreu o incidente / evento adverso?")["resposta"] == "Hospital"


def test_o_grau_obito_sai_com_as_palavras_do_notivisa():
    caso = _notificacao(1)
    banco = _banco(
        [caso],
        [_decisao(caso, natureza="evento_adverso", grau_de_dano="obito", faixa="A")],
        [_externa(caso, "2026-11-20T12:00:00+00:00")],
    )

    ficha = _ficha(banco, caso)

    assert _campo(ficha, 2, "Selecione o grau do dano")["resposta"] == "Óbito em decorrência do evento adverso"


# ═══════════════════════════════════════════════════════════════════════════
# 3. O paciente fora da ficha
# ═══════════════════════════════════════════════════════════════════════════


def test_o_paciente_nao_aparece_na_ficha():
    caso = _notificacao(1, leito_ou_atendimento=LEITO_DO_PACIENTE, envolveu_paciente=True)
    banco = _banco(
        [caso],
        [_decisao(caso)],
        [_externa(caso, "2026-11-20T12:00:00+00:00")],
        pacientes=[
            {
                "notificacao_id": caso["id"],
                "nome": NOME_DO_PACIENTE,
                "leito": LEITO_DO_PACIENTE,
                "atendimento": ATENDIMENTO_DO_PACIENTE,
            }
        ],
    )

    texto = json.dumps(_ficha(banco, caso), ensure_ascii=False)

    assert "Relato de teste 1" in texto
    for dado in (NOME_DO_PACIENTE, LEITO_DO_PACIENTE, ATENDIMENTO_DO_PACIENTE):
        assert dado not in texto


# ═══════════════════════════════════════════════════════════════════════════
# 4. O campo que falta e quem traz
# ═══════════════════════════════════════════════════════════════════════════


def test_o_campo_que_falta_mostra_quem_deve_traze_lo():
    da_ouvidoria = _notificacao(1, origem="ouvidoria", turno=None, nao_informados=["plantao"])
    do_qr = _notificacao(2, turno=None)
    banco = _banco(
        [da_ouvidoria, do_qr],
        [_decisao(da_ouvidoria), _decisao(do_qr)],
        [_externa(da_ouvidoria, "2026-11-20T12:00:00+00:00"), _externa(do_qr, "2026-11-21T12:00:00+00:00")],
    )
    periodo = "Em que período ocorreu o incidente / evento adverso?"

    da_ouvidoria_ficha = _ficha(banco, da_ouvidoria)
    do_qr_ficha = _ficha(banco, do_qr)

    assert _campo(da_ouvidoria_ficha, 4, periodo)["resposta"] is None
    assert _campo(da_ouvidoria_ficha, 4, periodo)["quem_traz"] == "Ouvidoria"
    assert _campo(do_qr_ficha, 4, periodo)["quem_traz"] == "Quem investiga"
    assert _campo(do_qr_ficha, 3, "Sexo")["quem_traz"] == "Quem investiga"
    fase = "Em que fase da assistência ocorreu o incidente / evento adverso?"
    assert _campo(do_qr_ficha, 4, fase)["quem_traz"] == "Quem investiga"
    # O que veio não tem quem traga.
    assert _campo(do_qr_ficha, 4, "Em que data ocorreu o incidente / evento adverso?")["quem_traz"] is None


def test_a_sublista_sem_resposta_volta_para_a_triagem():
    caso = _notificacao(1)
    banco = _banco(
        [caso],
        [_decisao(caso, notivisa_tipo=QUEDA, notivisa_sublista={})],
        [_externa(caso, "2026-11-20T12:00:00+00:00")],
    )

    ficha = _ficha(banco, caso)

    assert _campo(ficha, 1, "Tipo de queda")["quem_traz"] == "Triagem"
    # A pergunta que o Notivisa não exige não falta.
    assert _campo(ficha, 1, "Problema ocorrido")["quem_traz"] is None


# ═══════════════════════════════════════════════════════════════════════════
# 5. O número do Notivisa tira o caso da fila
# ═══════════════════════════════════════════════════════════════════════════


def test_gravar_o_numero_do_notivisa_tira_o_caso_da_fila():
    feito, outro = _notificacao(1), _notificacao(2)
    banco = _banco(
        [feito, outro],
        [_decisao(feito), _decisao(outro)],
        [_externa(feito, "2026-11-20T12:00:00+00:00"), _externa(outro, "2026-11-21T12:00:00+00:00")],
    )
    cliente = _cliente(banco)

    resposta = cliente.post(f"{FILA}/{feito['id']}/numero", json={"numero": "  2026.11.000123  "})

    assert resposta.status_code == 200, resposta.text
    assert [item["protocolo"] for item in cliente.get(FILA).json()["fila"]] == ["NSP-2026-0002"]
    linha = next(e for e in banco.tabelas["nsp_notificacoes_externas"] if e["notificacao_id"] == feito["id"])
    assert linha["numero_notivisa"] == "2026.11.000123"
    assert linha["estado"] == "enviada"
    assert linha["enviada_por"] == "P1"
    assert linha["enviada_em"]


def test_o_numero_vazio_ou_repetido_e_recusado():
    caso = _notificacao(1)
    banco = _banco([caso], [_decisao(caso)], [_externa(caso, "2026-11-20T12:00:00+00:00")])
    cliente = _cliente(banco)

    assert cliente.post(f"{FILA}/{caso['id']}/numero", json={"numero": "   "}).status_code == 422
    assert cliente.post(f"{FILA}/{caso['id']}/numero", json={"numero": "123"}).status_code == 200
    assert cliente.post(f"{FILA}/{caso['id']}/numero", json={"numero": "456"}).status_code == 409
    assert _cliente(banco, MEMBRO).post(f"{FILA}/{caso['id']}/numero", json={"numero": "9"}).status_code == 403


# ═══════════════════════════════════════════════════════════════════════════
# 7. O kit de conhecimento
# ═══════════════════════════════════════════════════════════════════════════


def test_o_kit_de_conhecimento_diz_a_ficha_do_notivisa():
    kit = Path(__file__).resolve().parents[1] / "app" / "conhecimento" / "seguranca-do-paciente.md"
    texto = kit.read_text(encoding="utf-8")

    assert "A notificar na Anvisa" in texto
    assert "número do Notivisa" in texto
