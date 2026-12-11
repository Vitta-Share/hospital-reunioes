"""A gravação do Fireflies chega à Reunião pelo Código da gravação (issue
#2598, ADR 0114, decisões 2, 3 e 6 a 11).

O processamento em segundo plano da rota: recibo por `meeting_id`, leitura na
API, casamento pelo código, a Transcrição na Reunião, o apagar no Fireflies e
só então a Ata. O Fireflies e o Pipeline das Reuniões são dublês; o banco é o
da casa, em memória.
"""

from __future__ import annotations

import datetime as dt
import logging

import pytest
from banco_em_memoria import Banco

from app.config import settings
from app.pipeline import orchestrator
from app.services import fireflies_client, gravacoes_do_fireflies, relogio, storage
from app.services.inicio import fonte_reunioes

DIA = dt.date(2026, 12, 9)
AGORA = dt.datetime(2026, 12, 9, 15, 30, tzinfo=relogio.FUSO)
# 14h de São Paulo no dia da Reunião, em milissegundos, como o Fireflies manda.
INICIO_MS = int(dt.datetime(2026, 12, 9, 14, 0, tzinfo=relogio.FUSO).timestamp() * 1000)

FACILITADOR = {
    "id": "P01",
    "nome_completo": "Ana Facilitadora",
    "email": "ana@hsm.test",
    "ativo": True,
    "access_profile": "regular",
}


def _reuniao(**extra) -> dict:
    return {
        "id_reuniao": "REU-0001",
        "titulo": "Comissão de Farmácia",
        "data": DIA.isoformat(),
        "tipo": "Gerencial",
        "status_ata": "PROGRAMADA",
        "codigo_gravacao": "R-48272",
        "colegiado_id": None,
        "facilitador_id": "P01",
        "url_transcricao": None,
        "deleted_at": None,
        "updated_at": AGORA.isoformat(),
        **extra,
    }


class Fireflies:
    """O dublê da API: as gravações por `meeting_id` e o que foi pedido."""

    def __init__(self, ordem: list[str]):
        self.gravacoes: dict[str, dict] = {}
        self.apagadas: list[str] = []
        self.falha_ao_apagar = False
        self.ordem = ordem

    def transcricao(self, meeting_id, **_kw):
        return self.gravacoes[meeting_id]

    def apagar(self, meeting_id, **_kw):
        self.ordem.append("apagar")
        if self.falha_ao_apagar:
            raise fireflies_client.FirefliesIndisponivel("HTTPStatusError")
        self.apagadas.append(meeting_id)


@pytest.fixture
def mundo(monkeypatch, relogio_parado, transporte_falso):
    relogio_parado(AGORA)
    monkeypatch.setattr(settings, "fireflies_api_key", "chave-de-teste")
    ordem: list[str] = []
    banco = Banco(
        {
            "reunioes": [_reuniao()],
            "participantes": [dict(FACILITADOR)],
            "gravacoes_do_fireflies": [],
        },
        unicas={"gravacoes_do_fireflies": ("meeting_id",)},
    )
    fireflies = Fireflies(ordem)
    monkeypatch.setattr(fireflies_client, "transcricao", fireflies.transcricao)
    monkeypatch.setattr(fireflies_client, "apagar", fireflies.apagar)

    # "guardar" entra na ordem quando a gravação fica de fato no app: a
    # Transcrição no storage (entregue) ou o texto no recibo (na fila).
    upload_de_verdade = storage.upload_file

    def upload_anotado(*a, **kw):
        url = upload_de_verdade(*a, **kw)
        if url:
            ordem.append("guardar")
        return url

    monkeypatch.setattr(storage, "upload_file", upload_anotado)
    atualizar_de_verdade = gravacoes_do_fireflies._atualizar_recibo

    def atualizar_anotado(supabase, meeting_id, campos):
        atualizar_de_verdade(supabase, meeting_id, campos)
        if campos.get("texto"):
            ordem.append("guardar")

    monkeypatch.setattr(gravacoes_do_fireflies, "_atualizar_recibo", atualizar_anotado)

    atas: list[dict] = []

    def pipeline_falso(supabase, id_reuniao, file_bytes, texto_extraido, extensao, tipo_reuniao):
        ordem.append("ata")
        atas.append({"id_reuniao": id_reuniao, "texto": texto_extraido, "extensao": extensao, "tipo": tipo_reuniao})
        supabase.table("reunioes").update({"status_ata": "AGUARDANDO_VALIDACAO"}).eq("id_reuniao", id_reuniao).execute()

    monkeypatch.setattr(orchestrator, "run_pipeline", pipeline_falso)

    def gravar(meeting_id: str, titulo: str, inicio_ms: int = INICIO_MS):
        fireflies.gravacoes[meeting_id] = {
            "id": meeting_id,
            "title": titulo,
            "date": inicio_ms,
            "duration": 42.5,
            "sentences": [
                {"text": "Bom dia a todos.", "speaker_name": "Ana Facilitadora"},
                {"text": "Vamos começar pela pauta.", "speaker_name": "Bruno Silva"},
            ],
        }

    class Mundo:
        pass

    m = Mundo()
    m.banco, m.fireflies, m.atas, m.ordem, m.gravar, m.emails = banco, fireflies, atas, ordem, gravar, transporte_falso
    return m


def _recibo(banco: Banco, meeting_id: str) -> dict:
    (linha,) = [r for r in banco.tabelas["gravacoes_do_fireflies"] if r["meeting_id"] == meeting_id]
    return linha


def _reuniao_no_banco(banco: Banco) -> dict:
    return banco.tabelas["reunioes"][0]


# ─── Chega à Reunião ─────────────────────────────────────────────────────────


def test_gravacao_com_codigo_valido_da_mesma_data_chega_a_reuniao_e_gera_a_ata_uma_vez(mundo):
    mundo.gravar("01KOK", "Farmácia r 48272 dezembro")

    gravacoes_do_fireflies.receber(mundo.banco, "01KOK")

    texto = "Ana Facilitadora: Bom dia a todos.\nBruno Silva: Vamos começar pela pauta.\n"
    guardado = mundo.banco.storage.objetos[(settings.supabase_storage_bucket_transcricoes, "REU-0001/transcricao.txt")]
    assert guardado == texto.encode("utf-8")
    assert _reuniao_no_banco(mundo.banco)["url_transcricao"]
    assert mundo.atas == [{"id_reuniao": "REU-0001", "texto": texto, "extensao": ".txt", "tipo": "Gerencial"}]
    assert mundo.fireflies.apagadas == ["01KOK"]
    assert mundo.ordem == ["guardar", "apagar", "ata"]
    recibo = _recibo(mundo.banco, "01KOK")
    assert recibo["estado"] == "entregue"
    assert recibo["id_reuniao"] == "REU-0001"
    assert recibo["apagar_pendente"] is False
    assert recibo.get("texto") is None
    assert recibo.get("titulo") is None


def test_o_mesmo_meeting_id_duas_vezes_gera_uma_ata_so(mundo):
    mundo.gravar("01KDUAS", "R-48272")

    gravacoes_do_fireflies.receber(mundo.banco, "01KDUAS")
    # O reenvio e o `reprocessed_at` chegam com o mesmo meeting_id.
    gravacoes_do_fireflies.receber(mundo.banco, "01KDUAS")

    assert len(mundo.atas) == 1
    assert len(mundo.emails.enviados) == 1
    assert len(mundo.banco.tabelas["gravacoes_do_fireflies"]) == 1
    # O segundo aviso para no recibo: nem vira segunda gravação na fila.
    assert _recibo(mundo.banco, "01KDUAS")["estado"] == "entregue"
    assert mundo.ordem == ["guardar", "apagar", "ata"]


def test_reuniao_do_nucleo_com_codigo_n_chega_pelo_mesmo_caminho(mundo):
    mundo.banco.tabelas["reunioes"][0].update(
        codigo_gravacao="N-30510", colegiado_id="00000000-0000-0000-0000-0000000000aa"
    )
    mundo.gravar("01KNUCLEO", "N-30510 reunião do núcleo")

    gravacoes_do_fireflies.receber(mundo.banco, "01KNUCLEO")

    assert [a["id_reuniao"] for a in mundo.atas] == ["REU-0001"]
    assert _recibo(mundo.banco, "01KNUCLEO")["estado"] == "entregue"


# ─── Fica na fila ────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("caso", "titulo", "inicio_ms", "na_reuniao"),
    [
        ("dígito errado", "Farmácia R-48273", INICIO_MS, {}),
        (
            "letra de outro módulo",
            "Farmácia R-48272",
            INICIO_MS,
            {"colegiado_id": "00000000-0000-0000-0000-0000000000aa"},
        ),
        ("data diferente", "Farmácia R-48272", INICIO_MS + 24 * 3600 * 1000, {}),
        ("Reunião com Transcrição", "Farmácia R-48272", INICIO_MS, {"url_transcricao": "https://x/t.txt"}),
        ("Reunião que não está agendada", "Farmácia R-48272", INICIO_MS, {"status_ata": "AGUARDANDO_VALIDACAO"}),
        ("sem código", "Reunião de dezembro", INICIO_MS, {}),
    ],
)
def test_o_que_nao_casa_fica_na_fila_sem_ata(mundo, caso, titulo, inicio_ms, na_reuniao):
    mundo.banco.tabelas["reunioes"][0].update(na_reuniao)
    antes = dict(_reuniao_no_banco(mundo.banco))
    mundo.gravar("01KFILA", titulo, inicio_ms)

    gravacoes_do_fireflies.receber(mundo.banco, "01KFILA")

    assert mundo.atas == [], caso
    assert _reuniao_no_banco(mundo.banco) == antes, caso
    recibo = _recibo(mundo.banco, "01KFILA")
    assert recibo["estado"] == "na_fila"
    assert recibo["titulo"] == titulo
    assert recibo["texto"].startswith("Ana Facilitadora: Bom dia a todos.\n")
    inicio = dt.datetime.fromtimestamp(inicio_ms / 1000, tz=relogio.FUSO)
    assert recibo["data"] == inicio.date().isoformat()
    assert recibo["hora"] == "14:00:00"
    assert recibo["duracao_minutos"] == 42.5
    assert recibo["expira_em"] == (AGORA + dt.timedelta(days=15)).isoformat()
    assert mundo.emails.enviados == []


def test_a_data_e_a_do_fuso_de_sao_paulo(mundo):
    """22h30 de São Paulo já é o dia seguinte em UTC: ainda é o dia da Reunião."""
    noite = int(dt.datetime(2026, 12, 9, 22, 30, tzinfo=relogio.FUSO).timestamp() * 1000)
    mundo.gravar("01KNOITE", "R-48272", noite)

    gravacoes_do_fireflies.receber(mundo.banco, "01KNOITE")

    assert _recibo(mundo.banco, "01KNOITE")["estado"] == "entregue"


# ─── Comitê ──────────────────────────────────────────────────────────────────


@pytest.mark.parametrize("titulo", ["C-61903 depoimento", "Comissão de Farmácia c 61904 R-48272"])
def test_titulo_com_c_nao_chega_ao_pipeline_e_nao_guarda_titulo_nem_texto(mundo, titulo):
    mundo.gravar("01KCOMITE", titulo)

    gravacoes_do_fireflies.receber(mundo.banco, "01KCOMITE")

    assert mundo.atas == []
    assert _reuniao_no_banco(mundo.banco)["status_ata"] == "PROGRAMADA"
    recibo = _recibo(mundo.banco, "01KCOMITE")
    assert recibo["estado"] == "do_comite"
    assert recibo.get("titulo") is None
    assert recibo.get("texto") is None
    assert mundo.fireflies.apagadas == []


# ─── Apagar no Fireflies ─────────────────────────────────────────────────────


def test_apagar_que_falha_deixa_o_recibo_com_o_apagar_pendente(mundo):
    mundo.fireflies.falha_ao_apagar = True
    mundo.gravar("01KAPAGAR", "R-48272")

    gravacoes_do_fireflies.receber(mundo.banco, "01KAPAGAR")

    recibo = _recibo(mundo.banco, "01KAPAGAR")
    assert recibo["apagar_pendente"] is True
    assert recibo["estado"] == "entregue"
    assert len(mundo.atas) == 1


def test_a_gravacao_da_fila_tambem_sai_do_fireflies_depois_de_guardada(mundo):
    mundo.gravar("01KFILA2", "sem código")

    gravacoes_do_fireflies.receber(mundo.banco, "01KFILA2")

    assert mundo.fireflies.apagadas == ["01KFILA2"]
    assert _recibo(mundo.banco, "01KFILA2")["apagar_pendente"] is False
    assert mundo.ordem == ["guardar", "apagar"]


def test_upload_da_transcricao_que_falha_nao_apaga_no_fireflies(mundo, monkeypatch):
    monkeypatch.setattr(storage, "upload_file", lambda *_a, **_kw: None)
    mundo.gravar("01KSEMUPLOAD", "R-48272")

    gravacoes_do_fireflies.receber(mundo.banco, "01KSEMUPLOAD")

    assert mundo.fireflies.apagadas == []
    assert mundo.ordem == []
    assert mundo.atas == []
    assert _recibo(mundo.banco, "01KSEMUPLOAD")["estado"] == "falhou"
    assert _reuniao_no_banco(mundo.banco)["status_ata"] == "PROGRAMADA"


# ─── Avisos ──────────────────────────────────────────────────────────────────


def test_quem_conduz_recebe_o_email_e_o_aviso_no_inicio(mundo):
    mundo.gravar("01KAVISO", "R-48272")

    gravacoes_do_fireflies.receber(mundo.banco, "01KAVISO")

    (email,) = mundo.emails.enviados
    assert email.destinatario == "ana@hsm.test"
    assert email.assunto == "A Ata da reunião Comissão de Farmácia está pronta para revisão"
    assert "/reunioes/REU-0001" in email.texto
    assert "/reunioes/REU-0001" in email.html

    itens = fonte_reunioes.itens(mundo.banco, FACILITADOR)
    assert [(i["tipo"], i["id_reuniao"]) for i in itens] == [("ata_parada", "REU-0001")]


def test_ata_que_falhou_no_pipeline_nao_manda_email(mundo, monkeypatch):
    def pipeline_com_erro(supabase, id_reuniao, *_a):
        supabase.table("reunioes").update({"status_ata": "ERRO"}).eq("id_reuniao", id_reuniao).execute()

    monkeypatch.setattr(orchestrator, "run_pipeline", pipeline_com_erro)
    mundo.gravar("01KERRO", "R-48272")

    gravacoes_do_fireflies.receber(mundo.banco, "01KERRO")

    assert mundo.emails.enviados == []


# ─── Log e configuração ──────────────────────────────────────────────────────


@pytest.mark.parametrize("titulo", ["Farmácia R-48272 MARCADOR-DO-TITULO", "MARCADOR-DO-TITULO sem código"])
def test_o_log_leva_so_meeting_id_e_estado(mundo, caplog, titulo):
    mundo.gravar("01KLOG", titulo)
    mundo.fireflies.gravacoes["01KLOG"]["sentences"] = [{"text": "MARCADOR-DO-TEXTO", "speaker_name": "Ana"}]

    with caplog.at_level(logging.DEBUG):
        gravacoes_do_fireflies.receber(mundo.banco, "01KLOG")

    log = "\n".join(r.getMessage() for r in caplog.records)
    assert "01KLOG" in log
    assert "MARCADOR-DO-TITULO".lower() not in log.lower()
    assert "MARCADOR-DO-TEXTO".lower() not in log.lower()
    assert "marcador" not in log.lower()


def test_sem_chave_da_api_o_aviso_nao_faz_nada(mundo, monkeypatch):
    monkeypatch.setattr(settings, "fireflies_api_key", "")
    mundo.gravar("01KSEMCHAVE", "R-48272")

    gravacoes_do_fireflies.receber(mundo.banco, "01KSEMCHAVE")

    assert mundo.banco.tabelas["gravacoes_do_fireflies"] == []
    assert mundo.atas == []


def test_leitura_que_falha_marca_o_recibo_como_falhou(mundo, monkeypatch):
    def cai(_mid, **_kw):
        raise fireflies_client.FirefliesIndisponivel("ConnectTimeout")

    monkeypatch.setattr(fireflies_client, "transcricao", cai)

    gravacoes_do_fireflies.receber(mundo.banco, "01KCAIU")

    assert _recibo(mundo.banco, "01KCAIU")["estado"] == "falhou"
    assert mundo.atas == []


# ─── Kit de conhecimento ─────────────────────────────────────────────────────


def test_o_kit_de_conhecimento_de_reunioes_diz_a_chegada_sozinha():
    from pathlib import Path

    caminho = Path(__file__).resolve().parents[1] / "app" / "conhecimento" / "reunioes.md"
    texto = " ".join(caminho.read_text(encoding="utf-8").split())

    assert "## A transcrição que chega sozinha do Fireflies" in texto
    assert "a Ata nasce na chegada" in texto
    assert "a gravação é apagada do Fireflies" in texto
    assert "A Ata da reunião X está pronta para revisão" in texto
    assert "Cada gravação gera uma Ata só" in texto
    assert "fica guardada por 15 dias" in texto
    assert "O aplicativo nunca pede o áudio da reunião" in texto
    assert "vem nas próximas etapas; enquanto isso" not in texto
