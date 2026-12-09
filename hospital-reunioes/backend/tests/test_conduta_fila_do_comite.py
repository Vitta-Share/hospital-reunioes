"""A fila Gravações do Comitê sem destino e o BUSCAR NA FILA no cartão do
depoimento (issue #2608, PRD #2286, ADR 0115, decisões 8 e 15).

A gravação com código C que não casa com nenhum depoimento em aberto (ou que
chega com a chave do Comitê desligada) espera numa fila que só o Comitê vê,
com texto e áudio cifrados, sem o título. Puxar leva a gravação a um
depoimento ou à reunião do caso, como a chegada pelo código. O que ninguém
puxa some com 15 dias, com aviso no sétimo em MINHA VEZ.

O cartão do depoimento ganha "BUSCAR NA FILA", que puxa da fila Transcrições
sem destino, das Reuniões: o áudio fica "Não se aplica", com o motivo.

O Fireflies é dublê; o banco e o Storage são os de `conduta_apoio`, e a cifra
é de verdade, com uma chave gerada na hora.
"""

from __future__ import annotations

import datetime as dt

import pytest
from test_conduta_depoimentos import (  # noqa: F401 (a fixture da chave entra pelo import)
    BASE,
    COORDENACAO,
    DE_FORA,
    MEMBRO,
    _chave,
)
from test_conduta_gravacao_do_fireflies import (  # noqa: F401 (a fixture do mundo entra pelo import)
    AGORA,
    AUDIO,
    DO_DEPOIMENTO,
    FALA,
    SEM_DONO,
    _depoimento_com_codigo,
    _item,
    _itens_da_minha_vez,
    _recibo,
    mundo,
)

from app.config import settings
from app.services import gravacoes_do_fireflies
from app.services.conduta import cifra

FILA = "conduta_gravacoes_sem_destino"


def _fila(mundo) -> list[dict]:
    return mundo.banco.tabelas.get(FILA, [])


def _decifrado(mundo, caminho: str) -> bytes:
    return cifra.decifrar_arquivo(mundo.banco.storage.objetos[("conduta-arquivos", caminho)])


# ═══════════════════════════════════════════════════════════════════════════
# O recibo C sem destino vira item da fila, cifrado, e sai do Fireflies
# ═══════════════════════════════════════════════════════════════════════════


class TestChegadaAFila:
    def test_codigo_c_sem_destino_entra_na_fila_cifrado_e_sai_do_fireflies(self, mundo):
        mundo.gravar("01KSEM", titulo=f"{SEM_DONO} depoimento")

        assert gravacoes_do_fireflies.receber(mundo.banco, "01KSEM") == "do_comite"

        (item,) = _fila(mundo)
        assert item["meeting_id"] == "01KSEM"
        assert item["data"] == "2026-12-09"
        assert item["hora"] == "14:00:00"
        assert item["duracao_minutos"] == 38.0
        assert "titulo" not in item
        assert f"Fulano: {FALA}" in _decifrado(mundo, item["transcricao_path"]).decode("utf-8")
        assert _decifrado(mundo, item["audio_path"]) == AUDIO
        guardados = [v for (b, _c), v in mundo.banco.storage.objetos.items() if b == "conduta-arquivos"]
        assert all(FALA.encode() not in v and b"voz de quem depoe" not in v for v in guardados)
        assert mundo.fireflies.apagadas == ["01KSEM"]
        assert item["apagada_no_fireflies_em"] == AGORA.isoformat()
        recibo = _recibo(mundo, "01KSEM")
        assert recibo.get("titulo") is None and recibo.get("texto") is None
        assert mundo.atas == []

    def test_com_a_chave_desligada_entra_so_o_texto_e_a_gravacao_fica_no_fireflies(self, mundo, monkeypatch):
        monkeypatch.setattr(settings, "fireflies_comite_ligado", False)
        _depoimento_com_codigo(mundo)
        mundo.gravar("01KDESL", titulo=f"{DO_DEPOIMENTO} depoimento")

        assert gravacoes_do_fireflies.receber(mundo.banco, "01KDESL") == "do_comite"

        (item,) = _fila(mundo)
        assert f"Fulano: {FALA}" in _decifrado(mundo, item["transcricao_path"]).decode("utf-8")
        assert item.get("audio_path") is None
        assert mundo.fireflies.baixados == []
        assert mundo.fireflies.apagadas == []
