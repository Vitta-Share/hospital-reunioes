"""O cliente da API do Fireflies (issue #2598, ADR 0114 e 0120): as três
chamadas do GraphQL e toda falha como `FirefliesIndisponivel`. A rede é um
`httpx.MockTransport`; nada sai da máquina."""

from __future__ import annotations

import datetime as dt
import json

import httpx
import pytest

from app.config import settings
from app.services import fireflies_client


@pytest.fixture(autouse=True)
def _chave(monkeypatch):
    monkeypatch.setattr(settings, "fireflies_api_key", "chave-de-teste")
    monkeypatch.setattr(settings, "fireflies_api_url", "https://fireflies.test/graphql")


def _cliente(responder, pedidos: list) -> httpx.Client:
    def tratar(pedido: httpx.Request) -> httpx.Response:
        pedidos.append(pedido)
        return responder(pedido)

    return httpx.Client(transport=httpx.MockTransport(tratar))


def test_transcricao_pede_a_gravacao_com_a_chave_e_devolve_frases():
    pedidos: list[httpx.Request] = []
    gravacao = {"id": "01K", "title": "R-48272", "date": 1, "duration": 3.0, "sentences": []}
    cliente = _cliente(lambda _p: httpx.Response(200, json={"data": {"transcript": gravacao}}), pedidos)

    assert fireflies_client.transcricao("01K", cliente=cliente) == gravacao
    (pedido,) = pedidos
    assert pedido.headers["authorization"] == "Bearer chave-de-teste"
    corpo = json.loads(pedido.content)
    assert "transcript(id: $id)" in corpo["query"]
    assert "audio" not in corpo["query"]
    assert corpo["variables"] == {"id": "01K"}


def test_apagar_chama_delete_transcript():
    pedidos: list[httpx.Request] = []
    cliente = _cliente(lambda _p: httpx.Response(200, json={"data": {"deleteTranscript": {"id": "01K"}}}), pedidos)

    fireflies_client.apagar("01K", cliente=cliente)

    corpo = json.loads(pedidos[0].content)
    assert "deleteTranscript(id: $id)" in corpo["query"]
    assert corpo["variables"] == {"id": "01K"}


def test_transcricoes_lista_as_gravacoes_desde_um_instante():
    pedidos: list[httpx.Request] = []
    lista = [{"id": "A", "title": "x", "date": 1}]
    cliente = _cliente(lambda _p: httpx.Response(200, json={"data": {"transcripts": lista}}), pedidos)

    desde = dt.datetime(2026, 12, 8, 12, tzinfo=dt.UTC)
    assert fireflies_client.transcricoes(desde, cliente=cliente) == lista
    assert json.loads(pedidos[0].content)["variables"] == {"desde": desde.isoformat()}


@pytest.mark.parametrize(
    "resposta",
    [
        lambda _p: httpx.Response(500),
        lambda _p: httpx.Response(200, json={"errors": [{"message": "object_not_found"}], "data": None}),
        lambda _p: httpx.Response(200, content=b"nao e json"),
        lambda _p: httpx.Response(200, json={"data": {"transcript": None}}),
    ],
)
def test_falha_da_api_vira_fireflies_indisponivel(resposta):
    with pytest.raises(fireflies_client.FirefliesIndisponivel):
        fireflies_client.transcricao("01K", cliente=_cliente(resposta, []))


def test_queda_de_rede_vira_fireflies_indisponivel():
    def cai(_p):
        raise httpx.ConnectTimeout("sem rede")

    with pytest.raises(fireflies_client.FirefliesIndisponivel):
        fireflies_client.apagar("01K", cliente=_cliente(cai, []))


def test_sem_chave_nao_chama_a_api(monkeypatch):
    monkeypatch.setattr(settings, "fireflies_api_key", "")
    pedidos: list[httpx.Request] = []

    with pytest.raises(fireflies_client.FirefliesIndisponivel):
        fireflies_client.transcricao("01K", cliente=_cliente(lambda _p: httpx.Response(200), pedidos))
    assert pedidos == []
