"""O lembrete de 24 horas leva o Código da gravação (issue #2597, ADR 0114).

Quem vai gravar no Fireflies abre o lembrete no celular e copia o código para
o título da Gravação. A Reunião antiga, que nasceu antes do código, segue sem
o campo.
"""

from __future__ import annotations

import pytest
from test_reunioes_setor import _reset_estado_global, _Supabase  # noqa: F401  (a fixture autouse vem junto)

from app.services import reuniao_email_service

REUNIAO = {
    "id_reuniao": "RD_LEMBRETE",
    "titulo": "Qualidade da farmácia",
    "data": "2026-12-20",
    "hora_inicio": "09:00:00",
    "tipo": "Gerencial",
    "objetivo": None,
    "local": None,
    "facilitador_id": "FAC",
    "codigo_gravacao": "R-48272",
}
PARTICIPANTE = {"id": "P1", "nome_completo": "Ana", "email": "ana@hsm.test", "ativo": True}
FACILITADOR = {"id": "FAC", "nome_completo": "Bruno", "email": "bruno@hsm.test", "ativo": True}


@pytest.fixture
def enviados(monkeypatch) -> list[dict]:
    caixa: list[dict] = []

    def _enviar(para, assunto, html, texto):
        caixa.append({"para": para, "assunto": assunto, "html": html, "texto": texto})
        return True

    monkeypatch.setattr(reuniao_email_service, "enviar_email", _enviar)
    return caixa


def _banco(reuniao: dict) -> _Supabase:
    sb = _Supabase([PARTICIPANTE, FACILITADOR], reunioes=[reuniao])
    sb.tabelas["reuniao_participantes"].append({"id_reuniao": reuniao["id_reuniao"], "participante_id": "P1"})
    return sb


def test_o_lembrete_de_24_horas_traz_o_codigo_da_gravacao(enviados):
    assert reuniao_email_service.enviar_lembrete_24h(_banco(REUNIAO), "RD_LEMBRETE") is True

    [email] = enviados
    assert "R-48272" in email["html"]
    assert "Código da gravação: R-48272" in email["texto"]


def test_reuniao_antiga_sem_codigo_nao_mostra_o_campo(enviados):
    assert reuniao_email_service.enviar_lembrete_24h(_banco({**REUNIAO, "codigo_gravacao": None}), "RD_LEMBRETE")

    [email] = enviados
    assert "Código da gravação" not in email["html"]
    assert "Código da gravação" not in email["texto"]
