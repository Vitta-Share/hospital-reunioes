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


class TestGravacaoApagada:
    def test_a_gravacao_sai_do_fireflies_e_o_item_fica_marcado_com_a_hora(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        mundo.gravar("01KDEP")

        gravacoes_do_fireflies.receber(mundo.banco, "01KDEP")

        assert mundo.fireflies.apagadas == ["01KDEP"]
        assert _recibo(mundo, "01KDEP")["apagada_no_fireflies_em"] == AGORA.isoformat()
        item = _item(mundo.comite.cartao(MEMBRO, caso, dep), "gravacao_apagada")
        assert item["estado"] == "feito"
        assert item["marcado_em"] == AGORA.isoformat()
        # A outra declaração continua de quem conduziu (decisão 6).
        assert _item(mundo.comite.cartao(MEMBRO, caso, dep), "arquivos_apagados")["estado"] == "pendente"


class TestTrilhaEPortao:
    def test_a_trilha_registra_o_fireflies_como_autor(self, mundo):
        caso, _dep = _depoimento_com_codigo(mundo)
        mundo.gravar("01KDEP")

        gravacoes_do_fireflies.receber(mundo.banco, "01KDEP")

        linha_do_tempo = mundo.comite.abrir(MEMBRO, caso)["trilha"]["linha_do_tempo"]
        documentos = [i for i in linha_do_tempo if i["tipo"] == "documento"]
        assert {d["origem"] for d in documentos} == {"Fireflies (sistema)"}
        atos = [i for i in linha_do_tempo if i["tipo"] == "ato"]
        do_fireflies = [a for a in atos if a["autor"] == "Fireflies (sistema)"]
        assert [a["titulo"] for a in do_fireflies] == [
            "anexou a transcrição do depoimento, versão 1",
            "anexou o áudio do depoimento, versão 1",
            "declarou: Apaguei a gravação de áudio da plataforma de gravação",
        ]

    def test_o_audio_que_chegou_so_sai_pelo_portao(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        mundo.gravar("01KDEP")
        gravacoes_do_fireflies.receber(mundo.banco, "01KDEP")
        (versao,) = mundo.comite.cartao(MEMBRO, caso, dep)["arquivos"]["audio"]
        arquivo_id = versao["paginas"][0]["id"]

        de_fora = mundo.comite.baixar(DE_FORA, caso, dep, arquivo_id)
        do_caso = mundo.comite.baixar(COORDENACAO, caso, dep, arquivo_id)

        assert de_fora.status_code == 403
        assert AUDIO not in de_fora.content
        assert do_caso.status_code == 200
        assert do_caso.content == AUDIO
        assert do_caso.headers["content-type"] == "audio/mpeg"


def _itens_da_minha_vez(mundo, pid: str) -> list[dict]:
    resposta = mundo.comite.cliente(pid).get(f"{BASE}/minha-vez")
    assert resposta.status_code == 200, resposta.text
    return resposta.json()["itens"]


class TestTarefaDeQuemConduz:
    def test_quem_conduz_ganha_a_linha_em_minha_vez_e_o_email_de_sempre(self, mundo):
        caso, _dep = _depoimento_com_codigo(mundo)
        mundo.gravar("01KDEP")
        assert [i for i in _itens_da_minha_vez(mundo, MEMBRO) if i["id"] == caso] == []

        gravacoes_do_fireflies.receber(mundo.banco, "01KDEP")

        (item,) = [i for i in _itens_da_minha_vez(mundo, MEMBRO) if i["id"] == caso]
        assert item["acao"] == "Abrir os arquivos do depoimento que chegou"
        enviados: list[dict] = []
        mundo.emails.responde(lambda para, assunto, html, texto, **_kw: enviados.append(locals()) or True)
        avisos.despachar(mundo.banco, relogio.hoje())
        (email,) = enviados
        assert email["para"] == "memb@hsm.test"
        assert email["assunto"] == "Há uma tarefa no Canal de Conduta."
        for segredo in (DO_DEPOIMENTO, "Fulano", FALA, "depoimento", "Fireflies"):
            assert segredo not in email["html"] and segredo not in email["texto"]

    def test_marcar_os_arquivos_corretos_tira_a_linha(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        mundo.gravar("01KDEP")
        gravacoes_do_fireflies.receber(mundo.banco, "01KDEP")

        resposta = mundo.comite.cliente(MEMBRO).post(
            f"{BASE}/casos/{caso}/depoimentos/{dep}/conferencia", json={"item": "arquivos_corretos"}
        )

        assert resposta.status_code == 200, resposta.text
        assert [i for i in _itens_da_minha_vez(mundo, MEMBRO) if i["id"] == caso] == []


class TestSegundaGravacao:
    def test_segunda_gravacao_com_o_mesmo_codigo_entra_como_mais_um_arquivo(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        mundo.gravar("01KPRIMEIRA")
        mundo.gravar("01KSEGUNDA", audio=AUDIO + b"segunda parte")

        gravacoes_do_fireflies.receber(mundo.banco, "01KPRIMEIRA")
        assert gravacoes_do_fireflies.receber(mundo.banco, "01KSEGUNDA") == "entregue"

        arquivos = mundo.comite.cartao(MEMBRO, caso, dep)["arquivos"]
        assert [v["versao"] for v in arquivos["audio"]] == [2, 1]
        assert [v["versao"] for v in arquivos["transcricao"]] == [2, 1]
        assert mundo.fireflies.apagadas == ["01KPRIMEIRA", "01KSEGUNDA"]


class TestAudioGrande:
    def test_acima_de_300_mb_guarda_o_texto_mantem_a_gravacao_e_pede_o_anexo(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        mundo.gravar("01KGRANDE")
        mundo.fireflies.grandes.add("01KGRANDE")

        assert gravacoes_do_fireflies.receber(mundo.banco, "01KGRANDE") == "entregue"

        cartao = mundo.comite.cartao(MEMBRO, caso, dep)
        assert [v["versao"] for v in cartao["arquivos"]["transcricao"]] == [1]
        assert cartao["arquivos"]["audio"] == []
        assert mundo.fireflies.apagadas == []
        assert _item(cartao, "gravacao_apagada")["estado"] == "pendente"
        (item,) = [i for i in _itens_da_minha_vez(mundo, MEMBRO) if i["id"] == caso]
        assert item["acao"] == "Anexar o áudio do depoimento"


class TestUmDeCadaVez:
    def test_dois_downloads_ao_mesmo_tempo_passam_um_depois_do_outro(self, mundo):
        _depoimento_com_codigo(mundo)
        mundo.gravar("01KUM")
        mundo.gravar("01KDOIS")
        mundo.fireflies.espera = 0.2

        linhas = [
            threading.Thread(target=gravacoes_do_fireflies.receber, args=(mundo.banco, mid))
            for mid in ("01KUM", "01KDOIS")
        ]
        for linha in linhas:
            linha.start()
        for linha in linhas:
            linha.join()

        assert sorted(mundo.fireflies.baixados) == ["01KDOIS", "01KUM"]
        assert mundo.fireflies.pico == 1


class TestSemDestino:
    def test_chave_desligada_nao_baixa_nem_apaga(self, mundo, monkeypatch):
        monkeypatch.setattr(settings, "fireflies_comite_ligado", False)
        caso, dep = _depoimento_com_codigo(mundo)
        mundo.gravar("01KSEM", titulo=f"{DO_DEPOIMENTO} depoimento")

        assert gravacoes_do_fireflies.receber(mundo.banco, "01KSEM") == "do_comite"

        assert mundo.fireflies.baixados == []
        assert mundo.fireflies.apagadas == []
        assert mundo.atas == []
        recibo = _recibo(mundo, "01KSEM")
        assert recibo.get("titulo") is None
        assert recibo.get("texto") is None
        assert mundo.comite.cartao(MEMBRO, caso, dep)["arquivos"]["audio"] == []

    @pytest.mark.parametrize("titulo", [f"{SEM_DONO} depoimento", "C-48273 depoimento"])
    def test_codigo_que_nao_casa_vai_para_a_fila_do_comite_e_nao_para_o_depoimento(self, mundo, titulo):
        # A fila Gravações do Comitê sem destino (issue #2608, ADR 0115, decisão 8).
        caso, dep = _depoimento_com_codigo(mundo)
        mundo.gravar("01KSEM", titulo=titulo)

        assert gravacoes_do_fireflies.receber(mundo.banco, "01KSEM") == "do_comite"

        assert mundo.atas == []
        recibo = _recibo(mundo, "01KSEM")
        assert recibo.get("titulo") is None
        assert recibo.get("texto") is None
        assert [i["meeting_id"] for i in mundo.banco.tabelas["conduta_gravacoes_sem_destino"]] == ["01KSEM"]
        assert mundo.comite.cartao(MEMBRO, caso, dep)["arquivos"]["audio"] == []

    @pytest.mark.parametrize(
        "mudanca",
        [
            # A Rota Especial encerra o caso sem exigir depoimento concluído.
            {"encerrado_em": AGORA.isoformat(), "etapa": "encerrado"},
            {"etapa": "decisao"},
        ],
    )
    def test_depoimento_aberto_em_caso_fora_da_apuracao_nao_recebe_a_gravacao(self, mundo, mudanca):
        caso, dep = _depoimento_com_codigo(mundo)
        next(c for c in mundo.banco.tabelas["conduta_casos"] if c["id"] == caso).update(mudanca)
        mundo.gravar("01KFECHADO")

        assert gravacoes_do_fireflies.receber(mundo.banco, "01KFECHADO") == "do_comite"

        # Vai para a fila do Comitê (issue #2608), nunca para o depoimento.
        assert [i["meeting_id"] for i in mundo.banco.tabelas["conduta_gravacoes_sem_destino"]] == ["01KFECHADO"]
        assert [
            a for a in mundo.banco.tabelas.get("conduta_depoimento_arquivos", []) if a["depoimento_id"] == dep
        ] == []


class TestKitDeConhecimento:
    def test_o_kit_diz_que_o_depoimento_gravado_no_fireflies_entra_sozinho(self):
        texto = (CONHECIMENTO_DIR / "canal-de-conduta.md").read_text(encoding="utf-8")

        assert "O áudio e a transcrição do depoimento gravado no Fireflies entram sozinhos no cartão" in texto
        assert "acima de 300 MB" in texto
        assert "ainda não está ligada" not in texto
