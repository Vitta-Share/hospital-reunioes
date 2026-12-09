"""O encaminhamento da notificação externa à Farmácia, à CCIH e à Agência
Transfusional (issue #2533, PRD #2475).

Um bloco por critério de aceite:

1. o caso com destino externo cria o encaminhamento e manda o e-mail ao
   titular vigente do setor, na hora;
2. o ok só funciona com login e com o número do sistema de destino;
3. o atraso sobe pela escada da Ouvidoria (véspera, vencimento, Diretoria
   Executiva);
4. a lista de casos leva o status do encaminhamento;
5. a transfusão fica com a Presidência (Decisão do diretor, 08/12/2026);
6. o kit de conhecimento diz o comportamento novo.

O banco é o dublê em memória da triagem. Nenhum dado de pessoa real.
"""

from __future__ import annotations

import os
import re
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from relogio_apoio import parar as parar_relogio  # noqa: E402
from test_seguranca_do_paciente_notificacoes import _pessoa  # noqa: E402
from test_seguranca_do_paciente_recebido_do_setor import (  # noqa: E402
    _Banco,
    _responsavel,
)
from test_seguranca_do_paciente_triagem import (  # noqa: E402
    MEMBRO,
    NA_FARMACIA_NA_LINHA,
    PRESIDENTE,
    _banco,
    _notificacao,
    _secao_do_kit,
    _sugestao,
)

from app.dependencies import get_current_user, get_supabase_client  # noqa: E402
from app.limiter import limiter  # noqa: E402
from app.routers import seguranca_do_paciente_notificacao_externa as externa_router  # noqa: E402
from app.routers import seguranca_do_paciente_notificacoes as notificacoes_router  # noqa: E402
from app.routers import seguranca_do_paciente_triagem as triagem_router  # noqa: E402
from app.services.seguranca_do_paciente import emails  # noqa: E402
from app.services.seguranca_do_paciente import encaminhamento_externo as externo  # noqa: E402

# Uma terça-feira às 10h de Brasília: dentro do expediente.
AGORA = datetime(2026, 11, 10, 13, 0, tzinfo=UTC)
FARMACIA = "Farmácia Hospitalar"
CCIH = "CCIH, Controle de Infecção"
TABELA = "nsp_encaminhamentos_externos"

TITULAR_DA_FARMACIA = _pessoa("P7", email="r3@hsm.test")
DIRETORIA_EXECUTIVA = _pessoa("P8", perfil_ouvidoria="diretoria_executiva")

NA_CCIH = {"notivisa_tipo": None, "notivisa_sublista": {}, "destino": "infeccao"}
NA_AGENCIA = {"notivisa_tipo": None, "notivisa_sublista": {}, "destino": "transfusao"}


@pytest.fixture(autouse=True)
def _relogio(monkeypatch):
    parar_relogio(monkeypatch, AGORA)


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    limiter._storage.reset()
    yield
    limiter._storage.reset()


@pytest.fixture
def enviados(transporte_falso) -> list[dict]:
    caixa: list[dict] = []

    def _enviar(para, assunto, html, texto):
        caixa.append({"para": para, "assunto": assunto, "html": html, "texto": texto})
        return True

    transporte_falso.responde(_enviar)
    return caixa


def _cenario(destino: dict, responsaveis: list[dict] | None = None) -> tuple[_Banco, dict]:
    caso = _notificacao(1)
    base = _banco([caso], [_sugestao(caso, **destino)])
    banco = _Banco(base.tabelas)
    banco.tabelas["participantes"] += [dict(TITULAR_DA_FARMACIA), dict(DIRETORIA_EXECUTIVA)]
    banco.tabelas["ouvidoria_setor_responsaveis"] = (
        responsaveis
        if responsaveis is not None
        else [
            _responsavel("R3", FARMACIA, "titular"),
            _responsavel("R4", FARMACIA, "substituto"),
            _responsavel("R5", FARMACIA, "gestor"),
            _responsavel("R6", CCIH, "titular"),
            _responsavel("R9", "Recepção", "titular"),
        ]
    )
    return banco, caso


def _cliente(banco, pessoa: dict[str, Any] | None = PRESIDENTE) -> TestClient:
    app = FastAPI()
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    for router in (triagem_router.router, externa_router.router, notificacoes_router.router):
        app.include_router(router, prefix="/api")
    if pessoa is not None:

        async def _usuario() -> dict[str, Any]:
            return {"id": pessoa["auth_user_id"], "email": pessoa["email"], "metadata": {}}

        app.dependency_overrides[get_current_user] = _usuario
    app.dependency_overrides[get_supabase_client] = lambda: banco
    return TestClient(app)


def _confirmar(banco, caso):
    resposta = _cliente(banco).post(f"/api/nsp/triagem/{caso['id']}", json={"conferidos": []})
    assert resposta.status_code == 201, resposta.text
    return resposta


def _externos(enviados) -> list[dict]:
    return [e for e in enviados if "/notificacao-externa/" in e["texto"]]


def _encaminhamento(banco) -> dict:
    [linha] = banco.tabelas[TABELA]
    return linha


# ═══════════════════════════════════════════════════════════════════════════
# 1. O destino externo cria o encaminhamento e manda o e-mail ao titular
# ═══════════════════════════════════════════════════════════════════════════


def test_o_caso_de_medicamento_vai_por_email_na_hora_ao_titular_da_farmacia(enviados):
    banco, caso = _cenario(NA_FARMACIA_NA_LINHA)

    _confirmar(banco, caso)

    linha = _encaminhamento(banco)
    assert linha["destino"] == "medicamento"
    assert linha["setor"] == FARMACIA
    assert linha["papel"] == "titular"
    assert linha["destinatario_email"] == "r3@hsm.test"
    assert linha["prazo_em"]
    [email] = _externos(enviados)
    assert email["para"] == "r3@hsm.test"
    assert "NSP-2026-0001" in email["assunto"]
    assert "VigiMed" in email["texto"]
    assert f"/notificacao-externa/{linha['id']}" in email["texto"]


def test_o_caso_de_infeccao_vai_ao_titular_da_ccih(enviados):
    banco, caso = _cenario(NA_CCIH)

    _confirmar(banco, caso)

    assert _encaminhamento(banco)["setor"] == CCIH
    assert [e["para"] for e in _externos(enviados)] == ["r6@hsm.test"]


def test_o_caso_do_notivisa_nao_cria_encaminhamento(enviados):
    banco, caso = _cenario({})

    _confirmar(banco, caso)

    assert banco.tabelas.get(TABELA, []) == []
    assert _externos(enviados) == []


def test_sem_titular_vigente_vai_ao_gestor_da_farmacia(enviados):
    banco, caso = _cenario(
        NA_FARMACIA_NA_LINHA,
        [
            _responsavel("R3", FARMACIA, "titular", vigencia_fim="2026-10-31"),
            _responsavel("R5", FARMACIA, "gestor"),
        ],
    )

    _confirmar(banco, caso)

    assert _encaminhamento(banco)["papel"] == "gestor"
    assert [e["para"] for e in _externos(enviados)] == ["r5@hsm.test"]


def test_sem_ninguem_no_setor_o_encaminhamento_fica_com_a_presidencia(enviados):
    banco, caso = _cenario(NA_FARMACIA_NA_LINHA, [])

    _confirmar(banco, caso)

    linha = _encaminhamento(banco)
    assert linha["papel"] == "presidencia"
    [email] = _externos(enviados)
    assert email["para"] == PRESIDENTE["email"]
    assert "sem titular" in email["texto"]


def test_a_nova_tentativa_da_confirmacao_nao_cria_outro_encaminhamento(enviados):
    banco, caso = _cenario(NA_FARMACIA_NA_LINHA)
    _confirmar(banco, caso)
    notificacao = banco.notificacoes[0]
    [decisao] = [t for t in banco.tabelas["nsp_triagens"] if t["autor_tipo"] == "pessoa"]

    externo.criar(banco, notificacao, decisao, AGORA)

    assert len(banco.tabelas[TABELA]) == 1


# ═══════════════════════════════════════════════════════════════════════════
# 2. O ok só com login e com o número do sistema de destino
# ═══════════════════════════════════════════════════════════════════════════


def _ok(banco, pessoa, numero="VM-2026-123", linha_id=None):
    linha_id = linha_id or _encaminhamento(banco)["id"]
    return _cliente(banco, pessoa).post(f"/api/nsp/notificacao-externa/{linha_id}/ok", json={"numero": numero})


def test_o_titular_logado_da_o_ok_com_o_numero_do_vigimed(enviados):
    banco, caso = _cenario(NA_FARMACIA_NA_LINHA)
    _confirmar(banco, caso)

    resposta = _ok(banco, TITULAR_DA_FARMACIA)

    assert resposta.status_code == 200, resposta.text
    linha = _encaminhamento(banco)
    assert linha["numero_no_destino"] == "VM-2026-123"
    assert linha["ok_por"] == TITULAR_DA_FARMACIA["id"]
    assert linha["ok_em"]


def test_o_titular_abre_o_encaminhamento_logado(enviados):
    banco, caso = _cenario(NA_FARMACIA_NA_LINHA)
    _confirmar(banco, caso)
    linha = _encaminhamento(banco)

    resposta = _cliente(banco, TITULAR_DA_FARMACIA).get(f"/api/nsp/notificacao-externa/{linha['id']}")

    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["protocolo"] == "NSP-2026-0001"
    assert corpo["sistema"] == "VigiMed"
    assert corpo["status"] == "enviado"
    assert "bomba de infusão" not in resposta.text


def test_sem_login_o_ok_e_recusado(enviados):
    banco, caso = _cenario(NA_FARMACIA_NA_LINHA)
    _confirmar(banco, caso)

    resposta = _ok(banco, None)

    assert resposta.status_code in (401, 403)
    assert _encaminhamento(banco).get("ok_em") is None


@pytest.mark.parametrize("numero", ["", "   "])
def test_sem_o_numero_o_ok_e_recusado(numero, enviados):
    banco, caso = _cenario(NA_FARMACIA_NA_LINHA)
    _confirmar(banco, caso)

    resposta = _ok(banco, TITULAR_DA_FARMACIA, numero=numero)

    assert resposta.status_code == 422, resposta.text
    assert _encaminhamento(banco).get("ok_em") is None


def test_quem_nao_responde_pelo_setor_nao_da_o_ok(enviados):
    banco, caso = _cenario(NA_FARMACIA_NA_LINHA)
    _confirmar(banco, caso)

    resposta = _ok(banco, MEMBRO)

    assert resposta.status_code == 403, resposta.text
    assert _encaminhamento(banco).get("ok_em") is None


def test_o_segundo_ok_e_recusado(enviados):
    banco, caso = _cenario(NA_FARMACIA_NA_LINHA)
    _confirmar(banco, caso)
    _ok(banco, TITULAR_DA_FARMACIA)

    resposta = _ok(banco, TITULAR_DA_FARMACIA, numero="OUTRO")

    assert resposta.status_code == 409, resposta.text
    assert _encaminhamento(banco)["numero_no_destino"] == "VM-2026-123"


# ═══════════════════════════════════════════════════════════════════════════
# 5. A transfusão fica com a Presidência
# ═══════════════════════════════════════════════════════════════════════════


def test_a_transfusao_vai_a_presidencia_e_nao_a_titular_de_setor(enviados):
    banco, caso = _cenario(NA_AGENCIA, [_responsavel("R7", "Agência Transfusional", "titular")])

    _confirmar(banco, caso)

    linha = _encaminhamento(banco)
    assert linha["destino"] == "transfusao"
    assert linha["papel"] == "presidencia"
    assert linha["setor"] == "Agência Transfusional"
    para = [e["para"] for e in _externos(enviados)]
    assert para == [PRESIDENTE["email"]]


def test_so_a_presidencia_da_o_ok_da_transfusao_com_o_numero(enviados):
    titular_da_agencia = _pessoa("P9", email="r7@hsm.test")
    banco, caso = _cenario(NA_AGENCIA, [_responsavel("R7", "Agência Transfusional", "titular")])
    banco.tabelas["participantes"].append(dict(titular_da_agencia))
    _confirmar(banco, caso)

    assert _ok(banco, titular_da_agencia).status_code == 403
    assert _ok(banco, MEMBRO).status_code == 403
    assert _ok(banco, PRESIDENTE, numero="").status_code == 422
    resposta = _ok(banco, PRESIDENTE, numero="HEMO-77")

    assert resposta.status_code == 200, resposta.text
    assert _encaminhamento(banco)["numero_no_destino"] == "HEMO-77"


# ═══════════════════════════════════════════════════════════════════════════
# 3. O atraso sobe pela escada da Ouvidoria
# ═══════════════════════════════════════════════════════════════════════════

# Vence numa terça às 10h de Brasília.
VENCE = datetime(2026, 11, 17, 13, 0, tzinfo=UTC)
NA_VESPERA = datetime(2026, 11, 16, 14, 0, tzinfo=UTC)
NO_VENCIMENTO = datetime(2026, 11, 17, 14, 0, tzinfo=UTC)
DOIS_DIAS_UTEIS_DEPOIS = datetime(2026, 11, 19, 14, 0, tzinfo=UTC)


def _encaminhado(papel="titular", **campos) -> tuple[_Banco, dict]:
    banco, caso = _cenario(NA_FARMACIA_NA_LINHA)
    linha = {
        "id": "enc-1",
        "notificacao_id": caso["id"],
        "destino": "medicamento",
        "setor": FARMACIA,
        "destinatario_nome": "Responsável R3",
        "destinatario_email": "r3@hsm.test" if papel != "presidencia" else None,
        "papel": papel,
        "enviado_em": AGORA.isoformat(),
        "prazo_em": VENCE.isoformat(),
        "numero_no_destino": None,
        "ok_em": None,
        "ok_por": None,
        "vespera_avisada_em": None,
        "vencimento_cobrado_em": None,
        "diretoria_avisada_em": None,
        **campos,
    }
    banco.tabelas[TABELA] = [linha]
    return banco, linha


def _cobrar(banco, agora, enviados) -> list[str]:
    enviados.clear()
    externo.cobrar_os_atrasados(banco, agora, frozenset())
    emails.despachar_pendentes(banco, agora)
    return sorted(e["para"] for e in enviados)


def test_a_vespera_lembra_o_titular_e_o_substituto(enviados):
    banco, _ = _encaminhado()

    assert _cobrar(banco, NA_VESPERA, enviados) == ["r3@hsm.test", "r4@hsm.test"]
    assert _cobrar(banco, NA_VESPERA, enviados) == []


def test_o_vencimento_cobra_titular_substituto_e_gestor(enviados):
    banco, _ = _encaminhado(vespera_avisada_em=NA_VESPERA.isoformat())

    assert _cobrar(banco, NO_VENCIMENTO, enviados) == ["r3@hsm.test", "r4@hsm.test", "r5@hsm.test"]
    assert "atrasad" in enviados[0]["assunto"].lower()
    assert _cobrar(banco, NO_VENCIMENTO, enviados) == []


def test_dois_dias_uteis_depois_sobe_a_diretoria_executiva(enviados):
    banco, _ = _encaminhado(vespera_avisada_em=NA_VESPERA.isoformat(), vencimento_cobrado_em=NO_VENCIMENTO.isoformat())

    assert _cobrar(banco, DOIS_DIAS_UTEIS_DEPOIS, enviados) == [DIRETORIA_EXECUTIVA["email"]]
    assert _cobrar(banco, DOIS_DIAS_UTEIS_DEPOIS, enviados) == []


def test_com_o_ok_dado_ninguem_e_cobrado(enviados):
    banco, _ = _encaminhado(ok_em=AGORA.isoformat(), ok_por=TITULAR_DA_FARMACIA["id"], numero_no_destino="VM-1")

    assert _cobrar(banco, DOIS_DIAS_UTEIS_DEPOIS, enviados) == []


def test_a_cobranca_da_transfusao_vai_a_presidencia(enviados):
    banco, _ = _encaminhado(papel="presidencia", destino="transfusao", setor="Agência Transfusional")

    assert _cobrar(banco, NO_VENCIMENTO, enviados) == [PRESIDENTE["email"]]


# ═══════════════════════════════════════════════════════════════════════════
# 4. A lista de casos leva o status do encaminhamento
# ═══════════════════════════════════════════════════════════════════════════


@pytest.mark.parametrize(
    "campos, agora, status",
    [
        ({}, AGORA, "enviado"),
        ({}, NO_VENCIMENTO, "atrasado"),
        ({"ok_em": AGORA.isoformat(), "ok_por": "P7", "numero_no_destino": "VM-1"}, NO_VENCIMENTO, "ok"),
    ],
    ids=["enviado", "atrasado", "ok"],
)
def test_a_lista_de_casos_mostra_o_status_do_encaminhamento(campos, agora, status, monkeypatch):
    parar_relogio(monkeypatch, agora)
    banco, linha = _encaminhado(**campos)

    resposta = _cliente(banco).get("/api/nsp/notificacoes")

    assert resposta.status_code == 200, resposta.text
    [caso] = resposta.json()["notificacoes"]
    assert caso["encaminhamento_externo"]["status"] == status
    assert caso["encaminhamento_externo"]["rotulo"] == "Farmácia"
    assert caso["encaminhamento_externo"]["numero"] == linha["numero_no_destino"]


class _ConsultaComTeto:
    """O PostgREST recusa a URL com ids demais (431): a lista lê em lotes."""

    def __init__(self, linhas: list[dict], lotes: list[int]):
        self.linhas, self.lotes, self.ids = linhas, lotes, []

    def select(self, *_a):
        return self

    def in_(self, _coluna, valores):
        self.ids = list(valores)
        if len(self.ids) > 100:
            raise RuntimeError(f"431 Request Header Fields Too Large ({len(self.ids)} ids)")
        self.lotes.append(len(self.ids))
        return self

    def execute(self):
        return type("R", (), {"data": [r for r in self.linhas if r["notificacao_id"] in self.ids]})()


def test_a_lista_de_centenas_de_casos_le_os_encaminhamentos_em_lotes():
    _, linha = _encaminhado()
    ids = [f"caso-{i}" for i in range(250)] + [linha["notificacao_id"]]
    lotes: list[int] = []
    banco = type("B", (), {"table": lambda _s, _n: _ConsultaComTeto([linha], lotes)})()

    externos = externo.dos_casos(banco, ids, AGORA)

    assert lotes == [100, 100, 51]
    assert externos[linha["notificacao_id"]]["status"] == "enviado"


# ═══════════════════════════════════════════════════════════════════════════
# 6. O kit de conhecimento
# ═══════════════════════════════════════════════════════════════════════════


def test_o_kit_diz_como_a_notificacao_externa_e_encaminhada():
    no_ar = _secao_do_kit("O que já está no ar")
    for termo in (
        "Farmácia (VigiMed)",
        "CCIH",
        "Agência Transfusional",
        "número do sistema de destino",
        "escada de cobrança da Ouvidoria",
        "Transfusão fica com a Presidência",
    ):
        assert termo in no_ar, termo


# ═══════════════════════════════════════════════════════════════════════════
# A migration 254, lida como texto
# ═══════════════════════════════════════════════════════════════════════════

MIGRATION = Path(__file__).resolve().parents[2] / "supabase" / "migrations" / "254_nsp_encaminhamento_externo.sql"


def test_a_migration_cria_a_tabela_com_rls_os_marcos_e_o_recibo():
    sql = re.sub(r"--[^\n]*", "", MIGRATION.read_text(encoding="utf-8"))

    assert "CREATE TABLE IF NOT EXISTS nsp_encaminhamentos_externos" in sql
    assert "ALTER TABLE nsp_encaminhamentos_externos ENABLE ROW LEVEL SECURITY" in sql
    assert "CREATE POLICY" not in sql
    for marco in externo.MARCOS:
        assert f"'{marco}'" in sql
    assert "VALUES (254)" in sql
