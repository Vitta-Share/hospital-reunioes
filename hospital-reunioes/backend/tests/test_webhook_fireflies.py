"""A rota `POST /api/webhooks/fireflies` (issue #2598, ADR 0114, decisão 5).

A rota só confere o aviso e agenda o processamento: assinatura
`X-Hub-Signature` (HMAC-SHA256 do corpo) com o `FIREFLIES_WEBHOOK_SECRET`,
evento `meeting.transcribed` e o `meeting_id`. O processamento roda depois da
resposta, em segundo plano; aqui ele é trocado por um dublê que só anota.
"""

from __future__ import annotations

import hashlib
import hmac
import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import settings
from app.dependencies import get_supabase_client
from app.limiter import limiter
from app.routers import webhooks as webhooks_router
from app.services import gravacoes_do_fireflies

SEGREDO = "segredo-do-fireflies-de-teste"


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    limiter._storage.reset()
    yield
    limiter._storage.reset()


@pytest.fixture
def cliente(monkeypatch):
    monkeypatch.setattr(settings, "fireflies_webhook_secret", SEGREDO)
    recebidos: list[str] = []
    monkeypatch.setattr(gravacoes_do_fireflies, "receber", lambda _sb, meeting_id: recebidos.append(meeting_id))
    app = FastAPI()
    app.state.limiter = limiter
    app.include_router(webhooks_router.router, prefix="/api")
    app.dependency_overrides[get_supabase_client] = lambda: object()
    return TestClient(app), recebidos


def _assinar(corpo: bytes, segredo: str = SEGREDO) -> str:
    return hmac.new(segredo.encode(), corpo, hashlib.sha256).hexdigest()


def _evento(meeting_id: str = "01KMEET", **extra) -> bytes:
    return json.dumps({"event": "meeting.transcribed", "meeting_id": meeting_id, **extra}).encode()


def _entregar(http: TestClient, corpo: bytes, assinatura: str | None):
    cabecalhos = {"content-type": "application/json"}
    if assinatura is not None:
        cabecalhos["x-hub-signature"] = assinatura
    return http.post("/api/webhooks/fireflies", content=corpo, headers=cabecalhos)


def test_assinatura_certa_responde_200_e_agenda_o_processamento(cliente):
    http, recebidos = cliente
    corpo = _evento("01KMEET")
    r = _entregar(http, corpo, _assinar(corpo))
    assert r.status_code == 200
    assert recebidos == ["01KMEET"]


def test_assinatura_com_prefixo_sha256_tambem_vale(cliente):
    http, recebidos = cliente
    corpo = _evento("01KPREFIXO")
    r = _entregar(http, corpo, "sha256=" + _assinar(corpo))
    assert r.status_code == 200
    assert recebidos == ["01KPREFIXO"]


def test_assinatura_errada_e_recusada_sem_processar(cliente):
    http, recebidos = cliente
    corpo = _evento()
    r = _entregar(http, corpo, _assinar(corpo, "outro-segredo"))
    assert r.status_code == 401
    assert recebidos == []


def test_assinatura_ausente_e_recusada_sem_processar(cliente):
    http, recebidos = cliente
    r = _entregar(http, _evento(), None)
    assert r.status_code == 401
    assert recebidos == []


def test_assinatura_com_byte_fora_do_ascii_e_recusada_sem_500(cliente):
    http, recebidos = cliente
    corpo = _evento()
    r = http.post(
        "/api/webhooks/fireflies",
        content=corpo,
        headers=[("content-type", "application/json"), ("x-hub-signature", "é".encode("latin-1"))],
    )
    assert r.status_code == 401
    assert recebidos == []


def test_segredo_vazio_recusa_mesmo_com_assinatura_do_segredo_vazio(cliente, monkeypatch):
    http, recebidos = cliente
    monkeypatch.setattr(settings, "fireflies_webhook_secret", "")
    corpo = _evento()
    r = _entregar(http, corpo, _assinar(corpo, ""))
    assert r.status_code == 503
    assert recebidos == []


def test_outro_evento_responde_200_sem_processar(cliente):
    http, recebidos = cliente
    corpo = json.dumps({"event": "meeting.summarized", "meeting_id": "01K"}).encode()
    r = _entregar(http, corpo, _assinar(corpo))
    assert r.status_code == 200
    assert recebidos == []


def test_evento_sem_meeting_id_responde_200_sem_processar(cliente):
    http, recebidos = cliente
    corpo = json.dumps({"event": "meeting.transcribed"}).encode()
    r = _entregar(http, corpo, _assinar(corpo))
    assert r.status_code == 200
    assert recebidos == []


async def test_a_resposta_sai_antes_do_processamento(monkeypatch):
    """A rota devolve a resposta com o processamento só agendado: o Fireflies
    não tenta de novo quando a resposta passa de 30 segundos (decisão 5)."""
    from fastapi import BackgroundTasks
    from starlette.requests import Request

    monkeypatch.setattr(settings, "fireflies_webhook_secret", SEGREDO)
    chamados: list[str] = []
    monkeypatch.setattr(gravacoes_do_fireflies, "receber", lambda _sb, mid: chamados.append(mid))
    corpo = _evento("01KANTES")

    async def receive():
        return {"type": "http.request", "body": corpo, "more_body": False}

    request = Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/api/webhooks/fireflies",
            "headers": [(b"x-hub-signature", _assinar(corpo).encode())],
            "query_string": b"",
            "client": ("127.0.0.1", 1),
            "app": None,
        },
        receive,
    )
    tarefas = BackgroundTasks()
    resposta = await webhooks_router.webhook_fireflies.__wrapped__(request, tarefas, supabase=object())
    assert resposta == {"recebido": True}
    assert chamados == []
    await tarefas()
    assert chamados == ["01KANTES"]
