"""O organograma não sai em resposta de API (issue #2232, ADR 0126).

A migration 250 põe em `participantes` a marca do hospital inteiro e o perfil
de cadastro do DP/RH, e as rotas de participantes leem a linha inteira
(`select("*")`). Aqui a linha do banco já vem com as colunas novas ligadas, e
o teste lê o corpo de cada resposta: nem a marca, nem o perfil, nem os Líderes
do Setor aparecem.
"""

from __future__ import annotations

import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(__file__))

from test_participantes_gate_dono import ALVO, ATACANTE, _app, _cenario  # noqa: E402

CAMPOS_DO_ORGANOGRAMA = ("ve_hospital_inteiro", "perfil_cadastro", "setor_lideres")


def _com_o_organograma(ator: dict) -> dict:
    return {**ator, "ve_hospital_inteiro": True, "perfil_cadastro": "dp_rh", "setor_lideres": [{"setor_id": "S1"}]}


def _chaves(corpo) -> set[str]:
    linhas = corpo if isinstance(corpo, list) else [corpo]
    return {chave for linha in linhas for chave in linha}


@pytest.fixture
def cliente():
    sb = _cenario(_com_o_organograma(ALVO), _com_o_organograma(ATACANTE))
    return _app(sb, logado_como=ALVO)


@pytest.mark.parametrize(
    ("metodo", "rota", "corpo"),
    [
        ("get", "/api/participantes", None),
        ("get", f"/api/participantes/{ATACANTE['id']}", None),
        ("get", "/api/participantes/me", None),
        ("patch", f"/api/participantes/{ATACANTE['id']}", {"cargo": "Coordenadora"}),
    ],
)
def test_nenhuma_resposta_de_participantes_traz_o_organograma(cliente, metodo, rota, corpo):
    resposta = getattr(cliente, metodo)(rota, **({"json": corpo} if corpo else {}))

    assert resposta.status_code == 200, resposta.text
    chaves = _chaves(resposta.json())
    assert "id" in chaves, "a resposta veio vazia e o teste não provaria nada"
    for campo in CAMPOS_DO_ORGANOGRAMA:
        assert campo not in chaves
        assert campo not in resposta.text
