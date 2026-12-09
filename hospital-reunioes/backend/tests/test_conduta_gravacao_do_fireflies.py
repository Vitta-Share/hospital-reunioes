"""O depoimento gravado no Fireflies entra sozinho e cifrado no cartão (issue
#2603, PRD #2286, ADR 0115, decisões 3, 6 e 10 a 15).

A rota do Fireflies (issue #2598) ganha o destino C: com a chave
`FIREFLIES_COMITE_LIGADO` ligada e o código C de um depoimento em aberto, o
áudio e a transcrição entram cifrados no cartão, a gravação sai do Fireflies,
o item da plataforma de gravação fica marcado com a hora, a trilha registra
"Fireflies (sistema)" e quem conduz ganha a tarefa em MINHA VEZ.

O Fireflies e o Pipeline das Reuniões são dublês; o banco e o Storage são os
de `conduta_apoio`, e a cifra é de verdade, com uma chave gerada na hora.
"""

from __future__ import annotations

import datetime as dt
import threading
import time

import pytest
from test_conduta_depoimentos import (  # noqa: F401 (a fixture da chave entra pelo import)
    BASE,
    COORDENACAO,
    DE_FORA,
    MEMBRO,
    Comite,
    _chave,
)

from app.config import settings
from app.pipeline import orchestrator
from app.services import fireflies_client, gravacoes_do_fireflies, relogio
from app.services.conduta import avisos, cifra
from app.services.conhecimento import CONHECIMENTO_DIR

AGORA = dt.datetime(2026, 12, 9, 15, 30, tzinfo=relogio.FUSO)
INICIO_MS = int(dt.datetime(2026, 12, 9, 14, 0, tzinfo=relogio.FUSO).timestamp() * 1000)
# Códigos que passam no Luhn (o último número confere os quatro primeiros).
DO_DEPOIMENTO = "C-48272"
SEM_DONO = "C-12344"
AUDIO = b"ID3\x04\x00" + b"voz de quem depoe" * 512
FALA = "confirmo que levantei a voz na reunião"


class Fireflies:
    """O dublê da API: as gravações, o áudio de cada uma e o que foi pedido."""

    def __init__(self):
        self.gravacoes: dict[str, dict] = {}
        self.audios: dict[str, bytes] = {}
        self.apagadas: list[str] = []
        self.baixados: list[str] = []
        self.grandes: set[str] = set()
        self.espera = 0.0
        self.ao_mesmo_tempo = 0
        self.pico = 0
        self._trava = threading.Lock()

    def transcricao(self, meeting_id, **_kw):
        return self.gravacoes[meeting_id]

    def apagar(self, meeting_id, **_kw):
        self.apagadas.append(meeting_id)

    def audio_url(self, meeting_id, **_kw):
        return f"https://cdn.fireflies.test/{meeting_id}.mp3"

    def baixar_audio(self, url, limite, **_kw):
        meeting_id = url.rsplit("/", 1)[1].removesuffix(".mp3")
        with self._trava:
            self.ao_mesmo_tempo += 1
            self.pico = max(self.pico, self.ao_mesmo_tempo)
        try:
            time.sleep(self.espera)
            self.baixados.append(meeting_id)
            if meeting_id in self.grandes:
                raise fireflies_client.AudioGrandeDemais(f"passa de {limite} bytes")
            return self.audios[meeting_id]
        finally:
            with self._trava:
                self.ao_mesmo_tempo -= 1


@pytest.fixture
def mundo(monkeypatch, relogio_parado, transporte_falso):
    relogio_parado(AGORA)
    monkeypatch.setattr(settings, "fireflies_api_key", "chave-de-teste")
    monkeypatch.setattr(settings, "fireflies_comite_ligado", True)
    monkeypatch.setattr(settings, "frontend_url", "https://app.hsm.test")
    comite = Comite()
    comite.banco.tabelas["gravacoes_do_fireflies"] = []
    comite.banco.unicas = {**comite.banco.unicas, "gravacoes_do_fireflies": ("meeting_id",)}
    fireflies = Fireflies()
    for nome in ("transcricao", "apagar", "audio_url", "baixar_audio"):
        monkeypatch.setattr(fireflies_client, nome, getattr(fireflies, nome))
    atas: list[str] = []
    monkeypatch.setattr(orchestrator, "run_pipeline", lambda _s, id_reuniao, *_a, **_kw: atas.append(id_reuniao))

    def gravar(meeting_id: str, titulo: str = f"{DO_DEPOIMENTO} depoimento", audio: bytes = AUDIO):
        fireflies.gravacoes[meeting_id] = {
            "id": meeting_id,
            "title": titulo,
            "date": INICIO_MS,
            "duration": 38.0,
            "sentences": [
                {"text": "O senhor confirma?", "speaker_name": "Entrevistador"},
                {"text": FALA, "speaker_name": "Fulano"},
            ],
        }
        fireflies.audios[meeting_id] = audio

    class Mundo:
        pass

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


def _depoimento_com_codigo(mundo, codigo: str = DO_DEPOIMENTO) -> tuple[str, str]:
    caso = mundo.comite.caso()
    dep = mundo.comite.depoimento(caso)
    linha = next(d for d in mundo.banco.tabelas["conduta_depoimentos"] if d["id"] == dep)
    linha["codigo_gravacao"] = codigo  # o que o trigger da migration 255 faz
    return caso, dep


def _recibo(mundo, meeting_id: str) -> dict:
    (linha,) = [r for r in mundo.banco.tabelas["gravacoes_do_fireflies"] if r["meeting_id"] == meeting_id]
    return linha


def _item(cartao: dict, item: str) -> dict:
    return next(i for i in cartao["lista"] if i["item"] == item)


def _guardado(mundo, conteudo_decifrado: bytes) -> bytes:
    for (bucket, _caminho), guardado in mundo.banco.storage.objetos.items():
        if bucket == "conduta-arquivos" and cifra.decifrar_arquivo(guardado) == conteudo_decifrado:
            return guardado
    raise AssertionError("arquivo não guardado no bucket do Canal")


# ═══════════════════════════════════════════════════════════════════════════
# Áudio e transcrição entram cifrados no depoimento
# ═══════════════════════════════════════════════════════════════════════════


class TestChegadaAoDepoimento:
    def test_depoimento_com_codigo_c_recebe_audio_e_transcricao_cifrados(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        mundo.gravar("01KDEP")

        estado = gravacoes_do_fireflies.receber(mundo.banco, "01KDEP")

        assert estado == "entregue"
        arquivos = mundo.comite.cartao(MEMBRO, caso, dep)["arquivos"]
        assert [v["versao"] for v in arquivos["audio"]] == [1]
        assert [v["versao"] for v in arquivos["transcricao"]] == [1]
        audio_guardado = _guardado(mundo, AUDIO)
        assert audio_guardado != AUDIO and b"voz de quem depoe" not in audio_guardado
        texto = mundo.comite.baixar(MEMBRO, caso, dep, arquivos["transcricao"][0]["paginas"][0]["id"])
        assert texto.status_code == 200
        assert f"Fulano: {FALA}" in texto.content.decode("utf-8")
        assert FALA.encode() not in _guardado(mundo, texto.content)

    def test_o_titulo_com_c_nunca_chega_ao_pipeline_e_o_recibo_nao_guarda_titulo(self, mundo):
        _depoimento_com_codigo(mundo)
        mundo.gravar("01KDEP")

        gravacoes_do_fireflies.receber(mundo.banco, "01KDEP")

        assert mundo.atas == []
        recibo = _recibo(mundo, "01KDEP")
        assert recibo.get("titulo") is None
        assert recibo.get("texto") is None
