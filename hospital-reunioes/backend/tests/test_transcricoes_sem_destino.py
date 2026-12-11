"""A fila Transcrições sem destino (issue #2599, PRD #2260, ADR 0114).

A gravação do Fireflies que chegou sem um Código da gravação válido espera no
recibo "na fila". Quem conduz vê só data, hora, duração e título, recebe a
sugestão da Reunião agendada dele pelo horário e puxa, escolhe outra, cria uma
Reunião com a Transcrição, junta a segunda gravação ou descarta. O banco é o
em memória da casa; o Pipeline das Reuniões é um dublê que anota cada Ata.
"""

from __future__ import annotations

import os
import sys

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(__file__))

from banco_em_memoria import Banco  # noqa: E402

from app.config import settings  # noqa: E402
from app.dependencies import get_current_user, get_supabase_client  # noqa: E402
from app.pipeline import orchestrator  # noqa: E402
from app.routers import reunioes as reunioes_router  # noqa: E402
from app.routers import transcricoes_sem_destino as fila_router  # noqa: E402
from app.services.seguranca_do_paciente import ata as ata_do_nucleo  # noqa: E402

ANA = {
    "id": "P01",
    "auth_user_id": "auth-ana",
    "email": "ana@hsm.test",
    "nome_completo": "Ana Facilitadora",
    "access_profile": "regular",
    "ativo": True,
}
BRUNO = {**ANA, "id": "P02", "auth_user_id": "auth-bruno", "email": "bruno@hsm.test", "nome_completo": "Bruno"}
SECRETARIA = {
    **ANA,
    "id": "P03",
    "auth_user_id": "auth-sec",
    "email": "sec@hsm.test",
    "nome_completo": "Sara",
    "access_profile": "secretaria",
}

TEXTO = "Ana Facilitadora: Bom dia a todos.\nBruno Silva: Vamos começar.\n"
BALDE = settings.supabase_storage_bucket_transcricoes


def _reuniao(id_reuniao: str, **extra) -> dict:
    return {
        "id_reuniao": id_reuniao,
        "titulo": f"Reunião {id_reuniao}",
        "data": "2026-12-09",
        "hora_inicio": "14:00:00",
        "tipo": "Gerencial",
        "status_ata": "PROGRAMADA",
        "codigo_gravacao": None,
        "colegiado_id": None,
        "facilitador_id": "P01",
        "url_transcricao": None,
        "json_ata": None,
        "deleted_at": None,
        **extra,
    }


def _recibo(id_: int, **extra) -> dict:
    return {
        "id": id_,
        "meeting_id": f"ff-{id_}",
        "estado": "na_fila",
        "id_reuniao": None,
        "titulo": "Comissão de Farmácia",
        "texto": TEXTO,
        "data": "2026-12-09",
        "hora": "14:20:00",
        "duracao_minutos": 42.5,
        "expira_em": "2026-12-24T14:20:00-03:00",
        **extra,
    }


@pytest.fixture
def banco() -> Banco:
    return Banco(
        {
            "participantes": [dict(ANA), dict(BRUNO), dict(SECRETARIA)],
            "reunioes": [
                _reuniao("REU-MANHA", hora_inicio="08:00:00"),
                _reuniao("REU-TARDE", hora_inicio="14:30:00"),
                _reuniao("REU-OUTRO-DIA", data="2026-12-10", hora_inicio="14:20:00"),
                _reuniao("REU-DO-BRUNO", facilitador_id="P02", hora_inicio="14:20:00"),
                _reuniao("REU-JA-COM-ATA", status_ata="APROVADA", url_transcricao="https://x/t.txt"),
            ],
            "reuniao_participantes": [],
            "gravacoes_do_fireflies": [_recibo(1)],
            "audit_log": [],
        }
    )


@pytest.fixture
def atas(monkeypatch) -> list[dict]:
    anotadas: list[dict] = []

    def pipeline_falso(supabase, id_reuniao, file_bytes, texto_extraido, extensao, tipo_reuniao):
        anotadas.append({"id_reuniao": id_reuniao, "texto": texto_extraido, "extensao": extensao})

    monkeypatch.setattr(orchestrator, "run_pipeline", pipeline_falso)
    return anotadas


def _cliente(pessoa: dict, banco: Banco) -> TestClient:
    app = FastAPI()
    app.include_router(fila_router.router, prefix="/api")

    async def _usuario():
        return {"id": pessoa["auth_user_id"], "email": pessoa["email"], "metadata": {}}

    app.dependency_overrides[get_current_user] = _usuario
    app.dependency_overrides[get_supabase_client] = lambda: banco
    return TestClient(app)


def _recibo_no_banco(banco: Banco, id_: int) -> dict:
    (linha,) = [r for r in banco.tabelas["gravacoes_do_fireflies"] if r["id"] == id_]
    return linha


def _reuniao_no_banco(banco: Banco, id_reuniao: str) -> dict:
    (linha,) = [r for r in banco.tabelas["reunioes"] if r["id_reuniao"] == id_reuniao]
    return linha


# --- A lista -----------------------------------------------------------------


def test_a_fila_mostra_so_data_hora_duracao_e_titulo_sem_o_texto(banco):
    resposta = _cliente(ANA, banco).get("/api/transcricoes-sem-destino")

    assert resposta.status_code == 200
    (item,) = resposta.json()["itens"]
    assert {k: item[k] for k in ("id", "data", "hora", "duracao_minutos", "titulo")} == {
        "id": 1,
        "data": "2026-12-09",
        "hora": "14:20:00",
        "duracao_minutos": 42.5,
        "titulo": "Comissão de Farmácia",
    }
    assert "texto" not in item
    assert "Bom dia a todos" not in resposta.text


def test_a_fila_nao_lista_o_recibo_que_ja_saiu(banco):
    banco.tabelas["gravacoes_do_fireflies"].append(_recibo(2, estado="entregue", texto=None))
    banco.tabelas["gravacoes_do_fireflies"].append(_recibo(3, estado="do_comite", titulo=None, texto=None))

    itens = _cliente(ANA, banco).get("/api/transcricoes-sem-destino").json()["itens"]

    assert [i["id"] for i in itens] == [1]


def test_a_sugestao_e_a_reuniao_agendada_do_facilitador_mais_proxima_do_horario(banco):
    (item,) = _cliente(ANA, banco).get("/api/transcricoes-sem-destino").json()["itens"]

    # 14h20 da gravação: a das 14h30 dela, e não a das 8h, a do outro dia nem a do Bruno.
    assert item["sugestao"]["id_reuniao"] == "REU-TARDE"


def test_a_sugestao_e_de_quem_olha_a_fila(banco):
    (item,) = _cliente(BRUNO, banco).get("/api/transcricoes-sem-destino").json()["itens"]

    assert item["sugestao"]["id_reuniao"] == "REU-DO-BRUNO"


def test_sem_reuniao_agendada_no_dia_nao_ha_sugestao(banco):
    _recibo_no_banco(banco, 1)["data"] = "2026-12-20"

    (item,) = _cliente(ANA, banco).get("/api/transcricoes-sem-destino").json()["itens"]

    assert item["sugestao"] is None


def test_escolher_outra_lista_so_as_reunioes_agendadas_dele(banco):
    corpo = _cliente(ANA, banco).get("/api/transcricoes-sem-destino").json()

    assert sorted(r["id_reuniao"] for r in corpo["reunioes_agendadas"]) == [
        "REU-MANHA",
        "REU-OUTRO-DIA",
        "REU-TARDE",
    ]


def test_secretaria_nao_ve_a_fila(banco):
    assert _cliente(SECRETARIA, banco).get("/api/transcricoes-sem-destino").status_code == 403


# --- Puxar e Escolher outra -------------------------------------------------


def test_puxar_leva_a_transcricao_dispara_a_ata_uma_vez_e_tira_da_fila(banco, atas):
    cliente = _cliente(ANA, banco)

    resposta = cliente.post("/api/transcricoes-sem-destino/1/puxar", json={"id_reuniao": "REU-TARDE"})

    assert resposta.status_code == 200
    assert atas == [{"id_reuniao": "REU-TARDE", "texto": TEXTO, "extensao": ".txt"}]
    assert banco.storage.objetos[(BALDE, "REU-TARDE/transcricao.txt")] == TEXTO.encode("utf-8")
    recibo = _recibo_no_banco(banco, 1)
    assert (recibo["estado"], recibo["texto"], recibo["id_reuniao"]) == ("entregue", None, "REU-TARDE")
    assert cliente.get("/api/transcricoes-sem-destino").json()["itens"] == []

    # A segunda vez não acha mais o recibo na fila: a Ata não sai de novo.
    de_novo = cliente.post("/api/transcricoes-sem-destino/1/puxar", json={"id_reuniao": "REU-MANHA"})
    assert de_novo.status_code == 409
    assert len(atas) == 1


def test_escolher_outra_reuniao_agendada_dele(banco, atas):
    resposta = _cliente(ANA, banco).post("/api/transcricoes-sem-destino/1/puxar", json={"id_reuniao": "REU-OUTRO-DIA"})

    assert resposta.status_code == 200
    assert [a["id_reuniao"] for a in atas] == ["REU-OUTRO-DIA"]


@pytest.mark.parametrize("destino", ["REU-DO-BRUNO", "REU-JA-COM-ATA", "NAO-EXISTE"])
def test_nao_puxa_para_reuniao_que_nao_e_agendada_dele(banco, atas, destino):
    resposta = _cliente(ANA, banco).post("/api/transcricoes-sem-destino/1/puxar", json={"id_reuniao": destino})

    assert resposta.status_code in (404, 409)
    assert atas == []
    assert _recibo_no_banco(banco, 1)["estado"] == "na_fila"
    assert _recibo_no_banco(banco, 1)["texto"] == TEXTO


def test_quem_nao_conduz_a_ata_do_nucleo_nao_puxa_para_reuniao_do_nucleo(banco, atas, monkeypatch):
    banco.tabelas["reunioes"].append(_reuniao("REU-NUCLEO", colegiado_id="NSP"))
    monkeypatch.setattr(ata_do_nucleo, "id_do_nucleo", lambda _s: "NSP")
    monkeypatch.setattr(reunioes_router, "recursos_nsp_da_pessoa", lambda _s, _me: frozenset())
    monkeypatch.setattr(ata_do_nucleo, "conduz_a_ata", lambda *_a: False)

    resposta = _cliente(ANA, banco).post("/api/transcricoes-sem-destino/1/puxar", json={"id_reuniao": "REU-NUCLEO"})

    assert resposta.status_code == 403
    assert atas == []
    assert _recibo_no_banco(banco, 1)["estado"] == "na_fila"


def test_quem_conduz_a_ata_do_nucleo_puxa_para_reuniao_do_nucleo(banco, atas, monkeypatch):
    banco.tabelas["reunioes"].append(_reuniao("REU-NUCLEO", colegiado_id="NSP"))
    monkeypatch.setattr(ata_do_nucleo, "id_do_nucleo", lambda _s: "NSP")
    monkeypatch.setattr(reunioes_router, "recursos_nsp_da_pessoa", lambda _s, _me: frozenset())
    monkeypatch.setattr(ata_do_nucleo, "conduz_a_ata", lambda *_a: True)

    resposta = _cliente(ANA, banco).post("/api/transcricoes-sem-destino/1/puxar", json={"id_reuniao": "REU-NUCLEO"})

    assert resposta.status_code == 200
    assert [a["id_reuniao"] for a in atas] == ["REU-NUCLEO"]


# --- Criar Reunião com esta Transcrição --------------------------------------


def test_criar_reuniao_com_a_transcricao_dispara_a_ata_e_tira_da_fila(banco, atas):
    resposta = _cliente(ANA, banco).post(
        "/api/transcricoes-sem-destino/1/criar-reuniao",
        json={"titulo": "Comissão de Farmácia", "tipo": "Gerencial"},
    )

    assert resposta.status_code == 200
    id_reuniao = resposta.json()["id_reuniao"]
    nova = _reuniao_no_banco(banco, id_reuniao)
    assert (nova["data"], nova["hora_inicio"], nova["facilitador_id"], nova["status_ata"]) == (
        "2026-12-09",
        "14:20:00",
        "P01",
        "PROCESSANDO",
    )
    assert atas == [{"id_reuniao": id_reuniao, "texto": TEXTO, "extensao": ".txt"}]
    recibo = _recibo_no_banco(banco, 1)
    assert (recibo["estado"], recibo["texto"], recibo["id_reuniao"]) == ("entregue", None, id_reuniao)


# --- Juntar e refazer a Ata ---------------------------------------------------


def _com_segunda_gravacao(banco: Banco, status_ata: str) -> None:
    banco.tabelas["reunioes"].append(
        _reuniao(
            "REU-SEGUNDA",
            codigo_gravacao="R-48272",
            status_ata=status_ata,
            url_transcricao=f"https://bucket.test/{BALDE}/REU-SEGUNDA/transcricao.txt",
            json_ata={"resumo": "da primeira gravação"},
        )
    )
    banco.storage.objetos[(BALDE, "REU-SEGUNDA/transcricao.txt")] = b"Ana Facilitadora: Primeira parte.\n"
    _recibo_no_banco(banco, 1)["titulo"] = "Farmácia R-48272 parte 2"


def test_a_segunda_gravacao_traz_juntar_antes_de_validar(banco):
    _com_segunda_gravacao(banco, "AGUARDANDO_VALIDACAO")

    (item,) = _cliente(ANA, banco).get("/api/transcricoes-sem-destino").json()["itens"]

    assert item["segunda_gravacao"]["id_reuniao"] == "REU-SEGUNDA"


def test_depois_de_validar_juntar_nao_aparece(banco):
    _com_segunda_gravacao(banco, "APROVADA")

    (item,) = _cliente(ANA, banco).get("/api/transcricoes-sem-destino").json()["itens"]

    assert item["segunda_gravacao"] is None


def test_juntar_refaz_a_ata_com_as_duas_gravacoes(banco, atas):
    _com_segunda_gravacao(banco, "AGUARDANDO_VALIDACAO")

    resposta = _cliente(ANA, banco).post("/api/transcricoes-sem-destino/1/juntar", json={"id_reuniao": "REU-SEGUNDA"})

    assert resposta.status_code == 200
    juntas = "Ana Facilitadora: Primeira parte.\n" + TEXTO
    assert atas == [{"id_reuniao": "REU-SEGUNDA", "texto": juntas, "extensao": ".txt"}]
    reuniao = _reuniao_no_banco(banco, "REU-SEGUNDA")
    assert (reuniao["status_ata"], reuniao["json_ata"]) == ("PROCESSANDO", None)
    recibo = _recibo_no_banco(banco, 1)
    assert (recibo["estado"], recibo["texto"], recibo["id_reuniao"]) == ("entregue", None, "REU-SEGUNDA")


def test_juntar_depois_de_validar_a_rota_recusa(banco, atas):
    _com_segunda_gravacao(banco, "APROVADA")

    resposta = _cliente(ANA, banco).post("/api/transcricoes-sem-destino/1/juntar", json={"id_reuniao": "REU-SEGUNDA"})

    assert resposta.status_code == 409
    assert atas == []
    assert _recibo_no_banco(banco, 1)["estado"] == "na_fila"


def test_juntar_na_reuniao_de_outro_facilitador_a_rota_recusa(banco, atas):
    _com_segunda_gravacao(banco, "AGUARDANDO_VALIDACAO")

    resposta = _cliente(BRUNO, banco).post("/api/transcricoes-sem-destino/1/juntar", json={"id_reuniao": "REU-SEGUNDA"})

    assert resposta.status_code == 404
    assert atas == []


# --- Descartar ----------------------------------------------------------------


def test_descartar_apaga_o_texto_e_marca_o_recibo(banco, atas):
    cliente = _cliente(ANA, banco)

    resposta = cliente.post("/api/transcricoes-sem-destino/1/descartar")

    assert resposta.status_code == 200
    recibo = _recibo_no_banco(banco, 1)
    assert (recibo["estado"], recibo["texto"]) == ("apagada", None)
    assert cliente.get("/api/transcricoes-sem-destino").json()["itens"] == []
    assert atas == []
