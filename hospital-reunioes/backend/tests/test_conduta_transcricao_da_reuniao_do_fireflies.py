"""A transcrição da reunião do Comitê entra sozinha na etapa Voto (issue
#2604, PRD #2286, ADR 0115, decisões 4 a 6).

Com a chave `FIREFLIES_COMITE_LIGADO` ligada e o código C de uma reunião do
Comitê em aberto, o app busca só o texto, guarda cifrado como a transcrição
da reunião, apaga no Fireflies, marca o item da plataforma de gravação com a
hora, registra "Fireflies (sistema)" na trilha e abre a tarefa em MINHA VEZ.
Nada nasce sozinho: a ata e o termo continuam no clique.

O Fireflies e o Pipeline das Reuniões são dublês; o banco e o Storage são os
de `conduta_apoio`, e a cifra é de verdade.
"""

from __future__ import annotations

import pytest
from test_conduta_ata import (  # noqa: F401 (as fixtures entram pelo import)
    BASE,
    COORDENACAO,
    MEMBRO,
    ComiteDaAta,
    _chave,
    modelo,
)

from app.config import settings
from app.pipeline import orchestrator
from app.services import fireflies_client, gravacoes_do_fireflies
from app.services.conduta import avisos, cifra
from app.services.conhecimento import CONHECIMENTO_DIR

# Códigos que passam no Luhn (o último número confere os quatro primeiros).
DA_REUNIAO = "C-48272"
FALA = "eu voto procedente, a testemunha confirmou a ameaça"


class Fireflies:
    """O dublê da API: as gravações e o que foi pedido."""

    def __init__(self):
        self.gravacoes: dict[str, dict] = {}
        self.apagadas: list[str] = []
        self.pedidos_de_audio: list[str] = []

    def transcricao(self, meeting_id, **_kw):
        return self.gravacoes[meeting_id]

    def apagar(self, meeting_id, **_kw):
        self.apagadas.append(meeting_id)

    def audio_url(self, meeting_id, **_kw):
        self.pedidos_de_audio.append(meeting_id)
        return f"https://cdn.fireflies.test/{meeting_id}.mp3"

    def baixar_audio(self, url, limite, **_kw):
        self.pedidos_de_audio.append(url)
        return b"ID3 audio da reuniao"


class Mundo:
    pass


@pytest.fixture
def mundo(monkeypatch, transporte_falso):
    monkeypatch.setattr(settings, "fireflies_api_key", "chave-de-teste")
    monkeypatch.setattr(settings, "fireflies_comite_ligado", True)
    monkeypatch.setattr(settings, "frontend_url", "https://app.hsm.test")
    comite = ComiteDaAta()
    comite.banco.tabelas["gravacoes_do_fireflies"] = []
    comite.banco.unicas = {**comite.banco.unicas, "gravacoes_do_fireflies": ("meeting_id",)}
    fireflies = Fireflies()
    for nome in ("transcricao", "apagar", "audio_url", "baixar_audio"):
        monkeypatch.setattr(fireflies_client, nome, getattr(fireflies, nome))
    atas: list[str] = []
    monkeypatch.setattr(orchestrator, "run_pipeline", lambda _s, id_reuniao, *_a, **_kw: atas.append(id_reuniao))

    def gravar(meeting_id: str, titulo: str = f"{DA_REUNIAO} reuniao"):
        fireflies.gravacoes[meeting_id] = {
            "id": meeting_id,
            "title": titulo,
            "date": 1796832000000,
            "duration": 52.0,
            "sentences": [
                {"text": "Abrimos a reunião do Comitê.", "speaker_name": "Ana"},
                {"text": FALA, "speaker_name": "Bruno"},
            ],
        }

    m = Mundo()
    m.comite, m.banco, m.fireflies, m.atas, m.gravar, m.emails = (
        comite,
        comite.banco,
        fireflies,
        atas,
        gravar,
        transporte_falso,
    )
    return m


def _reuniao_com_codigo(mundo, codigo: str = DA_REUNIAO) -> str:
    caso = mundo.comite.caso_no_rito("completo")
    mundo.comite.linha_do_caso(caso)["reuniao_codigo_gravacao"] = codigo  # o trigger da migration 255
    return caso


def _recibo(mundo, meeting_id: str) -> dict:
    (linha,) = [r for r in mundo.banco.tabelas["gravacoes_do_fireflies"] if r["meeting_id"] == meeting_id]
    return linha


def _reuniao(mundo, caso: str) -> dict:
    return mundo.comite.abrir(COORDENACAO, caso)["reuniao"]


def _item(mundo, caso: str, item: str) -> dict:
    return next(i for i in _reuniao(mundo, caso)["lista"] if i["item"] == item)


def _itens_da_minha_vez(mundo, pid: str) -> list[dict]:
    resposta = mundo.comite.cliente(pid).get(f"{BASE}/minha-vez")
    assert resposta.status_code == 200, resposta.text
    return resposta.json()["itens"]


class TestSoOTextoCifrado:
    def test_reuniao_com_codigo_c_recebe_so_o_texto_cifrado(self, mundo):
        caso = _reuniao_com_codigo(mundo)
        mundo.gravar("01KREU")

        assert gravacoes_do_fireflies.receber(mundo.banco, "01KREU") == "entregue"

        assert [t["versao"] for t in _reuniao(mundo, caso)["transcricoes"]] == [1]
        assert _item(mundo, caso, "transcricao")["estado"] == "feito"
        (guardado,) = [g for (b, _c), g in mundo.banco.storage.objetos.items() if b == "conduta-arquivos"]
        assert FALA.encode() not in guardado
        assert f"Bruno: {FALA}" in cifra.decifrar_arquivo(guardado).decode("utf-8")
        assert mundo.fireflies.pedidos_de_audio == []
        assert mundo.atas == []
        assert _recibo(mundo, "01KREU").get("titulo") is None
