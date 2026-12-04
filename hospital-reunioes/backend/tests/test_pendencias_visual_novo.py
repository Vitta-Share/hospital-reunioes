"""Os números e os campos que a Lista, o Quadro e as Concluídas pedem no
visual novo (issue #2406, PRD #2342).

A faixa de Pendências diz quantas estão no nome de quem olha e quantas são das
Reuniões que ele conduz; os quatro cartões contam as que passaram do prazo, as
que vencem em 48 horas, as Contestações para ele responder e a porcentagem de
entregas no prazo em 90 dias. Cada linha da Lista traz a Reunião de origem, os
dias de atraso e se há Contestação aberta; a linha da Concluída diz se a
entrega foi no prazo. Tudo sai do servidor: a tela só mostra.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.dependencies import get_current_user, get_supabase_client, require_acesso_reunioes
from app.routers import pendencias as pendencias_router
from app.services.pendencias_recorte import recorte_das_pendencias

HOJE = date(2026, 11, 19)  # uma quinta-feira
AGORA = datetime(2026, 11, 19, 10, 0, tzinfo=ZoneInfo("America/Sao_Paulo"))


def _dia(n: int) -> str:
    return (HOJE + timedelta(days=n)).isoformat()


@dataclass
class _Result:
    data: list
    count: int | None = None


class _Consulta:
    """O banco de mentira: filtra de verdade o `eq`, o `in`, o `is null`, o
    `not is null` e o `or` do recorte pelo vínculo."""

    def __init__(self, linhas: list[dict]):
        self._linhas = linhas
        self._filtros: list = []
        self._negar = False

    def select(self, *_a, **_kw):
        return self

    def eq(self, col, val):
        self._filtros.append(lambda r: r.get(col) == val)
        return self

    def in_(self, col, vals):
        vals = set(vals)
        self._filtros.append(lambda r: r.get(col) in vals)
        return self

    @property
    def not_(self):
        self._negar = True
        return self

    def is_(self, col, val):
        negar, self._negar = self._negar, False
        self._filtros.append(lambda r: (r.get(col) is None) != negar)
        return self

    def or_(self, filtro: str):
        condicoes = []
        for col, op, val in re.findall(r"(\w+)\.(eq|in)\.(\([^)]*\)|[^,]+)", filtro):
            if op == "eq":
                condicoes.append(lambda r, c=col, v=val: r.get(c) == v)
            else:
                condicoes.append(lambda r, c=col, v=set(val.strip("()").split(",")): r.get(c) in v)
        self._filtros.append(lambda r: any(c(r) for c in condicoes))
        return self

    def order(self, *_a, **_kw):
        return self

    def range(self, *_a, **_kw):
        return self

    def execute(self):
        linhas = [dict(r) for r in self._linhas if all(f(r) for f in self._filtros)]
        return _Result(linhas, count=len(linhas))


@dataclass
class _Banco:
    pendencias: list = field(default_factory=list)
    reunioes: list = field(default_factory=list)
    participantes: list = field(default_factory=list)
    pendencia_historico: list = field(default_factory=list)
    comentarios_pendencias: list = field(default_factory=list)
    ouvidoria_feriados: list = field(default_factory=list)

    def table(self, nome):
        return _Consulta(getattr(self, nome))


def _pendencia(id_acao, *, reuniao="R1", resp="P_RESP", prazo=1, status="PENDENTE", **resto) -> dict:
    return {
        "id_acao": id_acao,
        "id_reuniao": reuniao,
        "descricao_acao": f"Pendência {id_acao}",
        "responsavel_id": resp,
        "responsavel_nome": "Rita Responsável" if resp == "P_RESP" else "Fábio Facilitador",
        "co_responsavel_id": None,
        "prazo": _dia(prazo) if prazo is not None else None,
        "status": status,
        "deleted_at": None,
        **resto,
    }


def _concluir(id_acao: str, *, prazo_antes: int, quando: str = "2026-11-10T15:00:00+00:00") -> dict:
    return {
        "id": len(id_acao),
        "id_acao": id_acao,
        "comando": "concluir",
        "criado_em": quando,
        "conta_atraso": False,
        "prazo_antes": _dia(prazo_antes),
        "anotacao": "feito",
        "autor_nome": "x",
    }


def _banco() -> _Banco:
    """O Fábio (P_FAC) conduz a R1; a R2 é de outra pessoa."""
    return _Banco(
        pendencias=[
            # No nome do Fábio, vencida ontem.
            _pendencia("A1", resp="P_FAC", prazo=-1),
            # Da Reunião dele, vence amanhã: dentro das 48 horas.
            _pendencia("A2", prazo=1, status="EM_PROGRESSO"),
            # Da Reunião dele, com Contestação aberta.
            _pendencia("A3", prazo=10),
            # No nome dele, numa Reunião de outra pessoa, entregue no prazo.
            _pendencia(
                "A4", reuniao="R2", resp="P_FAC", prazo=-5, status="CONCLUIDO", concluida_em="2026-11-10T15:00:00+00:00"
            ),
            # Da Reunião dele, entregue fora do prazo.
            _pendencia("A5", prazo=-12, status="CONCLUIDO", concluida_em="2026-11-10T15:00:00+00:00"),
            # De outra Reunião e de outra pessoa: fora do recorte dele.
            _pendencia("A9", reuniao="R2", prazo=-3),
        ],
        reunioes=[
            {
                "id_reuniao": "R1",
                "titulo": "Reunião da Diretoria",
                "data": "2026-11-05",
                "facilitador_id": "P_FAC",
                "deleted_at": None,
            },
            {
                "id_reuniao": "R2",
                "titulo": "Reunião da Qualidade",
                "data": "2026-11-02",
                "facilitador_id": "P_OUT",
                "deleted_at": None,
            },
        ],
        participantes=[{"id": "P_RESP", "is_externo": False}, {"id": "P_FAC", "is_externo": False}],
        pendencia_historico=[
            {
                "id": 1,
                "id_acao": "A3",
                "comando": "contestar",
                "anotacao": "Sem prazo",
                "autor_nome": "Rita",
                "criado_em": "2026-11-18T10:00:00+00:00",
            },
            _concluir("A4", prazo_antes=-5),
            {**_concluir("A5", prazo_antes=-12), "id": 9},
        ],
    )


PESSOAS = {
    "facil": {"id": "P_FAC", "nome_completo": "Fábio Facilitador", "access_profile": "regular"},
    "admin": {"id": "P_ADM", "nome_completo": "Ana Admin", "access_profile": "super_admin"},
}


@pytest.fixture
def cliente(monkeypatch):
    estado: dict = {"quem": "facil", "banco": _banco()}

    async def _participante(_user, _sb, fields=None):
        return PESSOAS[estado["quem"]]

    async def _recorte(_user, _sb):
        quem = estado["quem"]
        return recorte_das_pendencias(
            PESSOAS[quem]["id"],
            super_admin=quem == "admin",
            facilitadas=["R1"] if quem == "facil" else [],
            do_nucleo=[],
            ocultas=[],
        )

    monkeypatch.setattr(pendencias_router, "get_participante_for_user", _participante)
    monkeypatch.setattr(pendencias_router, "get_recorte_das_pendencias", _recorte)
    monkeypatch.setattr(pendencias_router, "hoje_em_brasilia", lambda: HOJE)
    monkeypatch.setattr(pendencias_router, "agora_em_brasilia", lambda: AGORA)

    # Só o router das Pendências: o app inteiro puxa o gerador de PDF.
    app = FastAPI()
    app.include_router(pendencias_router.router, prefix="/api")
    app.dependency_overrides[get_current_user] = lambda: {"id": "u1", "email": "x@x"}
    app.dependency_overrides[get_supabase_client] = lambda: estado["banco"]
    app.dependency_overrides[require_acesso_reunioes] = lambda: None
    try:
        yield TestClient(app), estado
    finally:
        app.dependency_overrides.clear()


# ── Os números da faixa e dos quatro cartões ─────────────────────────────────


def test_stats_traz_os_numeros_da_faixa_e_dos_cartoes(cliente):
    client, _ = cliente

    r = client.get("/api/pendencias/stats")

    assert r.status_code == 200, r.text
    s = r.json()
    assert (s["no_meu_nome"], s["das_minhas_reunioes"]) == (1, 2)
    assert s["atrasado"] == 1
    assert s["vencem_48_horas"] == 1
    assert s["contestacoes_para_voce"] == 1
    # Uma entrega no prazo (A4) e uma fora (A5).
    assert s["no_prazo_90_dias"] == 50


def test_contestacao_conta_so_nas_reunioes_que_a_pessoa_conduz(cliente):
    client, estado = cliente
    # O Super admin vê tudo, mas não conduz a R1: a Contestação não é para ele.
    estado["quem"] = "admin"

    s = client.get("/api/pendencias/stats").json()

    assert s["contestacoes_para_voce"] == 0
    assert (s["no_meu_nome"], s["das_minhas_reunioes"]) == (0, 0)


def test_sem_entrega_em_90_dias_a_porcentagem_fica_vazia(cliente):
    client, estado = cliente
    estado["banco"].pendencia_historico = []

    s = client.get("/api/pendencias/stats").json()

    assert s["no_prazo_90_dias"] is None


# ── Os campos novos de cada linha ────────────────────────────────────────────


def _linhas(client) -> dict[str, dict]:
    r = client.get("/api/pendencias")
    assert r.status_code == 200, r.text
    return {p["id_acao"]: p for p in r.json()}


def test_a_linha_traz_a_reuniao_de_origem_e_os_dias_de_atraso(cliente):
    client, _ = cliente

    linhas = _linhas(client)

    assert (linhas["A1"]["reuniao_titulo"], linhas["A1"]["reuniao_data"]) == ("Reunião da Diretoria", "2026-11-05")
    assert linhas["A1"]["dias_de_atraso"] == 1
    # A aberta no prazo e a concluída não têm atraso.
    assert linhas["A2"]["dias_de_atraso"] is None
    assert linhas["A5"]["dias_de_atraso"] is None


def test_a_linha_diz_se_ha_contestacao_aberta(cliente):
    client, _ = cliente

    linhas = _linhas(client)

    assert linhas["A3"]["contestacao_aberta"] is True
    assert linhas["A2"]["contestacao_aberta"] is False


def test_a_linha_diz_quem_conduz_a_reuniao_de_origem(cliente):
    """Só quem conduz a Reunião responde a Contestação: a tela troca o verbo
    para "Responder" só para ele, nunca para o co-responsável ou o Super
    admin que não conduz."""
    client, _ = cliente

    linhas = _linhas(client)

    assert linhas["A3"]["reuniao_facilitador_id"] == "P_FAC"
    assert linhas["A4"]["reuniao_facilitador_id"] == "P_OUT"


def test_a_concluida_diz_se_a_entrega_foi_no_prazo(cliente):
    client, _ = cliente

    linhas = _linhas(client)

    assert linhas["A4"]["entregue_no_prazo"] is True
    assert linhas["A5"]["entregue_no_prazo"] is False
    # A aberta não tem entrega.
    assert linhas["A1"]["entregue_no_prazo"] is None
