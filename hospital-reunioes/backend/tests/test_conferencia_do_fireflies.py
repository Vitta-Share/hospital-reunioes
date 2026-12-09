"""A conferência periódica do Fireflies e a expiração da fila (issue #2600,
ADR 0114, decisões 10 e 11).

A cada 15 minutos o app lê as gravações das últimas 26 horas e faz entrar pelo
mesmo caminho do aviso a que não tem recibo; tenta de novo o apagar pendente,
no máximo 10 apagamentos por rodada. Uma vez por dia, o texto da fila com 15
dias é apagado e os Facilitadores recebem no sino o aviso do sétimo dia.

O Fireflies e o Pipeline das Reuniões são dublês; o banco é o da casa, em
memória.
"""

from __future__ import annotations

import datetime as dt

import pytest
from banco_em_memoria import Banco

from app.config import settings
from app.pipeline import orchestrator
from app.services import conferencia_do_fireflies, fireflies_client, relogio

DIA = dt.date(2026, 12, 9)
AGORA = dt.datetime(2026, 12, 9, 15, 30, tzinfo=relogio.FUSO)
INICIO_MS = int(dt.datetime(2026, 12, 9, 14, 0, tzinfo=relogio.FUSO).timestamp() * 1000)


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
        **extra,
    }


def _pessoa(pid: str, nome: str, **extra) -> dict:
    return {
        "id": pid,
        "nome_completo": nome,
        "email": f"{pid.lower()}@hsm.test",
        "ativo": True,
        "access_profile": "regular",
        **extra,
    }


def _recibo(meeting_id: str, **extra) -> dict:
    return {
        "meeting_id": meeting_id,
        "estado": "entregue",
        "apagar_pendente": False,
        "titulo": None,
        "texto": None,
        "expira_em": None,
        **extra,
    }


class Fireflies:
    """O dublê da API: a lista das últimas horas, cada gravação e o apagar."""

    def __init__(self):
        self.gravacoes: dict[str, dict] = {}
        self.apagadas: list[str] = []
        self.lidas: list[str] = []
        self.desde: list[dt.datetime] = []
        self.falha_ao_apagar = False
        self.fora_do_ar = False

    def gravar(self, meeting_id: str, titulo: str):
        self.gravacoes[meeting_id] = {
            "id": meeting_id,
            "title": titulo,
            "date": INICIO_MS,
            "duration": 42.5,
            "sentences": [{"text": "Bom dia a todos.", "speaker_name": "Ana Facilitadora"}],
        }

    def transcricoes(self, desde, **_kw):
        if self.fora_do_ar:
            raise fireflies_client.FirefliesIndisponivel("ConnectError")
        self.desde.append(desde)
        return [{"id": g["id"], "title": g["title"], "date": g["date"]} for g in self.gravacoes.values()]

    def transcricao(self, meeting_id, **_kw):
        self.lidas.append(meeting_id)
        return self.gravacoes[meeting_id]

    def apagar(self, meeting_id, **_kw):
        if self.falha_ao_apagar:
            raise fireflies_client.FirefliesIndisponivel("HTTPStatusError")
        self.apagadas.append(meeting_id)


@pytest.fixture
def mundo(monkeypatch, relogio_parado, transporte_falso):
    relogio_parado(AGORA)
    monkeypatch.setattr(settings, "fireflies_api_key", "chave-de-teste")
    banco = Banco(
        {
            "reunioes": [_reuniao()],
            "participantes": [_pessoa("P01", "Ana Facilitadora")],
            "gravacoes_do_fireflies": [],
            "notificacoes": [],
        },
        unicas={"gravacoes_do_fireflies": ("meeting_id",)},
    )
    fireflies = Fireflies()
    monkeypatch.setattr(fireflies_client, "transcricoes", fireflies.transcricoes)
    monkeypatch.setattr(fireflies_client, "transcricao", fireflies.transcricao)
    monkeypatch.setattr(fireflies_client, "apagar", fireflies.apagar)

    atas: list[str] = []

    def pipeline_falso(supabase, id_reuniao, *_a, **_kw):
        atas.append(id_reuniao)
        supabase.table("reunioes").update({"status_ata": "AGUARDANDO_VALIDACAO"}).eq("id_reuniao", id_reuniao).execute()

    monkeypatch.setattr(orchestrator, "run_pipeline", pipeline_falso)

    class Mundo:
        pass

    m = Mundo()
    m.banco, m.fireflies, m.atas, m.emails = banco, fireflies, atas, transporte_falso
    return m


def _recibos(banco: Banco) -> dict[str, dict]:
    return {r["meeting_id"]: r for r in banco.tabelas["gravacoes_do_fireflies"]}


# ─── Conferência a cada 15 minutos ───────────────────────────────────────────


def test_gravacao_sem_recibo_entra_pelo_mesmo_caminho_do_aviso_e_gera_a_ata(mundo):
    mundo.fireflies.gravar("01KPERDIDO", "Farmácia R-48272")
    mundo.fireflies.gravar("01KSEMCODIGO", "Reunião de corredor")

    conferencia_do_fireflies.conferir(mundo.banco)

    assert mundo.fireflies.desde == [AGORA - dt.timedelta(hours=26)]
    recibos = _recibos(mundo.banco)
    assert recibos["01KPERDIDO"]["estado"] == "entregue"
    assert recibos["01KSEMCODIGO"]["estado"] == "na_fila"
    assert mundo.atas == ["REU-0001"]
    assert sorted(mundo.fireflies.apagadas) == ["01KPERDIDO", "01KSEMCODIGO"]


def test_gravacao_com_recibo_nao_entra_de_novo(mundo):
    mundo.fireflies.gravar("01KJAVEIO", "Farmácia R-48272")
    mundo.banco.tabelas["gravacoes_do_fireflies"].append(_recibo("01KJAVEIO", estado="falhou"))

    conferencia_do_fireflies.conferir(mundo.banco)

    assert mundo.fireflies.lidas == []
    assert mundo.atas == []
    assert _recibos(mundo.banco)["01KJAVEIO"]["estado"] == "falhou"
    assert len(mundo.banco.tabelas["gravacoes_do_fireflies"]) == 1


def test_apagar_pendente_e_repetido_e_o_recibo_muda_quando_da_certo(mundo):
    mundo.banco.tabelas["gravacoes_do_fireflies"] += [
        _recibo("01KPENDENTE", estado="na_fila", apagar_pendente=True),
        _recibo("01KJAAPAGADA", apagar_pendente=False),
    ]

    conferencia_do_fireflies.conferir(mundo.banco)

    assert mundo.fireflies.apagadas == ["01KPENDENTE"]
    recibo = _recibos(mundo.banco)["01KPENDENTE"]
    assert recibo["apagar_pendente"] is False
    assert recibo["apagada_no_fireflies_em"] == AGORA.isoformat()


def test_apagar_que_falha_de_novo_continua_pendente(mundo):
    mundo.banco.tabelas["gravacoes_do_fireflies"].append(_recibo("01KPENDENTE", apagar_pendente=True))
    mundo.fireflies.falha_ao_apagar = True

    conferencia_do_fireflies.conferir(mundo.banco)

    assert _recibos(mundo.banco)["01KPENDENTE"]["apagar_pendente"] is True


def test_rodada_gasta_no_maximo_dez_apagamentos(mundo):
    for i in range(7):
        mundo.fireflies.gravar(f"01KNOVA{i}", "Reunião de corredor")
    mundo.banco.tabelas["gravacoes_do_fireflies"] += [
        _recibo(f"01KPEND{i}", apagar_pendente=True, updated_at=f"2026-12-0{i + 1}T10:00:00-03:00") for i in range(6)
    ]

    conferencia_do_fireflies.conferir(mundo.banco)

    assert len(mundo.fireflies.apagadas) == 10
    # Os mais antigos primeiro; o resto fica para a próxima rodada.
    assert [m for m in mundo.fireflies.apagadas if m.startswith("01KPEND")] == ["01KPEND0", "01KPEND1", "01KPEND2"]
    assert sum(r["apagar_pendente"] for r in _recibos(mundo.banco).values()) == 3


def test_sem_a_chave_da_api_a_conferencia_nao_faz_nada(mundo, monkeypatch):
    monkeypatch.setattr(settings, "fireflies_api_key", "")
    mundo.fireflies.gravar("01KPERDIDO", "Farmácia R-48272")
    mundo.banco.tabelas["gravacoes_do_fireflies"].append(_recibo("01KPENDENTE", apagar_pendente=True))

    assert conferencia_do_fireflies.conferir(mundo.banco) is None

    assert mundo.fireflies.desde == []
    assert mundo.fireflies.apagadas == []
    assert list(_recibos(mundo.banco)) == ["01KPENDENTE"]


def test_fireflies_fora_do_ar_nao_quebra_a_conferencia(mundo):
    mundo.fireflies.fora_do_ar = True

    assert conferencia_do_fireflies.conferir(mundo.banco) is None
    assert mundo.banco.tabelas["gravacoes_do_fireflies"] == []
