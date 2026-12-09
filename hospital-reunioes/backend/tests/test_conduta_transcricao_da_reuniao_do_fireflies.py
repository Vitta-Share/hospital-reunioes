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
from test_conduta_ata import (  # noqa: F401 (a fixture da chave entra pelo import)
    BASE,
    COORDENACAO,
    MEMBRO,
    ComiteDaAta,
    ModeloQueLe,
    _chave,
)

from app.config import settings
from app.pipeline import orchestrator
from app.services import agente_de_texto, fireflies_client, gravacoes_do_fireflies, relogio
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
def agente(monkeypatch) -> ModeloQueLe:
    falso = ModeloQueLe()
    monkeypatch.setattr(agente_de_texto, "_cliente", lambda tempo_limite: falso)
    return falso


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


class TestGravacaoApagada:
    def test_a_gravacao_sai_do_fireflies_e_o_item_fica_marcado_com_a_hora(self, mundo):
        caso = _reuniao_com_codigo(mundo)
        mundo.gravar("01KREU")

        gravacoes_do_fireflies.receber(mundo.banco, "01KREU")

        assert mundo.fireflies.apagadas == ["01KREU"]
        apagada_em = _recibo(mundo, "01KREU")["apagada_no_fireflies_em"]
        item = _item(mundo, caso, "gravacao_apagada")
        assert item["estado"] == "feito"
        assert item["marcado_em"] == apagada_em
        # A outra declaração continua da coordenação (decisão 6).
        assert _item(mundo, caso, "arquivos_apagados")["estado"] == "pendente"

    def test_a_trilha_registra_o_fireflies_como_autor(self, mundo):
        caso = _reuniao_com_codigo(mundo)
        mundo.gravar("01KREU")

        gravacoes_do_fireflies.receber(mundo.banco, "01KREU")

        atos = [i for i in mundo.comite.abrir(COORDENACAO, caso)["trilha"]["linha_do_tempo"] if i["tipo"] == "ato"]
        assert [a["titulo"] for a in atos if a["autor"] == "Fireflies (sistema)"] == [
            "anexou a transcrição da reunião do Comitê, versão 1",
            "declarou: Apaguei a gravação de áudio da plataforma de gravação",
        ]


class TestNadaNasceSozinho:
    def test_nenhuma_ata_nem_termo_na_chegada(self, mundo, agente):
        caso = _reuniao_com_codigo(mundo)
        mundo.gravar("01KREU")

        gravacoes_do_fireflies.receber(mundo.banco, "01KREU")

        assert agente.pedidos == []
        assert mundo.banco.tabelas.get("conduta_atas", []) == []
        assert mundo.banco.tabelas.get("conduta_depoimento_termos", []) == []
        assert mundo.atas == []
        # A ata continua no clique, e sai da transcrição que chegou.
        mundo.comite.tres_votos(caso)
        assert mundo.comite.gerar(caso).status_code == 200
        (pedido,) = agente.pedidos
        assert "a testemunha confirmou" in pedido["messages"][0]["content"]


class TestTarefaDaCoordenacao:
    def test_a_coordenacao_ganha_a_linha_em_minha_vez_e_o_email_de_sempre(self, mundo):
        caso = _reuniao_com_codigo(mundo)
        mundo.gravar("01KREU")
        assert [i for i in _itens_da_minha_vez(mundo, COORDENACAO) if i["id"] == caso] == []

        gravacoes_do_fireflies.receber(mundo.banco, "01KREU")

        (item,) = [i for i in _itens_da_minha_vez(mundo, COORDENACAO) if i["id"] == caso]
        assert item["acao"] == "Gerar a ata com a transcrição da reunião que chegou"
        assert [i for i in _itens_da_minha_vez(mundo, MEMBRO) if i["id"] == caso] == []
        enviados: list[dict] = []
        mundo.emails.responde(lambda para, assunto, html, texto, **_kw: enviados.append(locals()) or True)
        avisos.despachar(mundo.banco, relogio.hoje())
        (email,) = enviados
        assert email["para"] == "coord@hsm.test"
        assert email["assunto"] == "Há uma tarefa no Canal de Conduta."
        for segredo in (DA_REUNIAO, "Bruno", FALA, "reunião", "transcrição", "Fireflies"):
            assert segredo not in email["html"] and segredo not in email["texto"]

    def test_gerar_a_ata_tira_a_linha(self, mundo, agente):
        caso = _reuniao_com_codigo(mundo)
        mundo.gravar("01KREU")
        gravacoes_do_fireflies.receber(mundo.banco, "01KREU")
        mundo.comite.tres_votos(caso)

        assert mundo.comite.gerar(caso).status_code == 200

        assert [i for i in _itens_da_minha_vez(mundo, COORDENACAO) if i["id"] == caso] == []


class TestSemDestino:
    @pytest.mark.parametrize(
        "mudanca",
        [
            {"etapa": "apuracao"},
            {"rito": "rapido"},
            {"reuniao_concluida_em": "2026-12-09T10:00:00-03:00"},
        ],
    )
    def test_reuniao_fora_da_etapa_voto_vai_para_a_fila_do_comite(self, mundo, mudanca):
        caso = _reuniao_com_codigo(mundo)
        mundo.comite.linha_do_caso(caso).update(mudanca)
        mundo.gravar("01KFORA")

        assert gravacoes_do_fireflies.receber(mundo.banco, "01KFORA") == "do_comite"

        # Vai para a fila do Comitê (issue #2608), nunca para a reunião.
        assert [i["meeting_id"] for i in mundo.banco.tabelas["conduta_gravacoes_sem_destino"]] == ["01KFORA"]
        assert mundo.banco.tabelas.get("conduta_reuniao_transcricoes", []) == []


class TestKitDeConhecimento:
    def test_o_kit_diz_que_a_transcricao_da_reuniao_entra_sozinha(self):
        texto = (CONHECIMENTO_DIR / "canal-de-conduta.md").read_text(encoding="utf-8")

        assert "A transcrição da reunião do Comitê gravada no Fireflies entra sozinha na etapa Voto" in texto
