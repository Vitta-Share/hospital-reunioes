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


def test_audio_url_pede_so_a_url_do_audio_da_gravacao():
    pedidos: list[httpx.Request] = []
    url = "https://cdn.fireflies.test/01K.mp3?assinatura=x"
    cliente = _cliente(lambda _p: httpx.Response(200, json={"data": {"transcript": {"audio_url": url}}}), pedidos)

    assert fireflies_client.audio_url("01K", cliente=cliente) == url
    corpo = json.loads(pedidos[0].content)
    assert "audio_url" in corpo["query"]
    assert "sentences" not in corpo["query"] and "title" not in corpo["query"]


def test_gravacao_sem_audio_vira_fireflies_indisponivel():
    cliente = _cliente(lambda _p: httpx.Response(200, json={"data": {"transcript": {"audio_url": None}}}), [])

    with pytest.raises(fireflies_client.FirefliesIndisponivel):
        fireflies_client.audio_url("01K", cliente=cliente)


def _servidor_do_audio(conteudo: bytes, *, declara_tamanho: bool = True) -> httpx.Client:
    def tratar(_p: httpx.Request) -> httpx.Response:
        if declara_tamanho:
            return httpx.Response(200, content=conteudo)
        return httpx.Response(200, content=iter([conteudo[i : i + 1000] for i in range(0, len(conteudo), 1000)]))

    return httpx.Client(transport=httpx.MockTransport(tratar))


def test_baixar_audio_devolve_o_audio_inteiro():
    audio = b"ID3" + b"voz" * 5000

    assert fireflies_client.baixar_audio("https://cdn.test/a.mp3", 20000, cliente=_servidor_do_audio(audio)) == audio


@pytest.mark.parametrize("declara_tamanho", [True, False])
def test_audio_acima_do_limite_vira_audio_grande_demais(declara_tamanho):
    audio = b"x" * 5001
    cliente = _servidor_do_audio(audio, declara_tamanho=declara_tamanho)

    with pytest.raises(fireflies_client.AudioGrandeDemais):
        fireflies_client.baixar_audio("https://cdn.test/a.mp3", 5000, cliente=cliente)


def test_download_que_falha_vira_fireflies_indisponivel():
    cliente = httpx.Client(transport=httpx.MockTransport(lambda _p: httpx.Response(403)))

    with pytest.raises(fireflies_client.FirefliesIndisponivel):
        fireflies_client.baixar_audio("https://cdn.test/a.mp3", 5000, cliente=cliente)


def test_sem_chave_nao_chama_a_api(monkeypatch):
    monkeypatch.setattr(settings, "fireflies_api_key", "")
    pedidos: list[httpx.Request] = []

    with pytest.raises(fireflies_client.FirefliesIndisponivel):
        fireflies_client.transcricao("01K", cliente=_cliente(lambda _p: httpx.Response(200), pedidos))
    assert pedidos == []
