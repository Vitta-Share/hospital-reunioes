"""O Nível do prazo nas filas de Pendências e do Início (issue #2388, PRD #2342).

Teste de contrato das duas respostas, pela API: `GET /api/pendencias` (e
`/minhas`) e `GET /api/inicio` devolvem `nivel_do_prazo` e `rotulo_do_selo` em
todo item, pela função do servidor (`app.services.nivel_do_prazo`), sem tirar
campo de hoje. A mesma Pendência sai com o mesmo nível nas duas, contando os
feriados cadastrados. Cada fila registra a sua tabela situação para nível.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app.dependencies import get_current_user, get_supabase_client, require_acesso_reunioes
from app.main import app
from app.routers import inicio as inicio_router
from app.routers import pendencias as pendencias_router
from app.services import inicio
from app.services.inicio import Fonte, fonte_pendencias
from app.services.pendencias_recorte import recorte_das_pendencias

SP = ZoneInfo("America/Sao_Paulo")
# Quinta-feira, 03/12/2026, 10h em Brasília. Segunda, 07/12, é feriado.
AGORA = datetime(2026, 12, 3, 10, 0, tzinfo=SP)
HOJE = AGORA.date()
FERIADO = date(2026, 12, 7)

AURORA = {"id": "P_AURORA", "nome_completo": "Aurora Lima", "access_profile": "regular"}

# Os campos que as duas respostas já devolviam antes desta issue.
CAMPOS_DE_HOJE_DA_PENDENCIA = {
    "descricao_acao",
    "responsavel_nome",
    "cargo",
    "prazo",
    "meta_entregavel",
    "id_acao",
    "id_reuniao",
    "responsavel_id",
    "responsavel_is_externo",
    "co_responsavel_id",
    "co_responsavel_nome",
    "status",
    "atrasada",
    "repactuada",
    "situacao",
    "concluida_em",
    "created_at",
    "updated_at",
}
CAMPOS_DE_HOJE_DO_ITEM_DO_INICIO = {
    "tipo",
    "id",
    "titulo",
    "origem",
    "prazo",
    "chegou_em",
    "area",
    "acao",
    "destino",
    "contexto",
    "acao_de_um_clique",
    "acao_secundaria",
    "sem_prazo_no_modulo",
    "grupo",
    "dias_de_atraso",
    "dias_esperando",
}


# ─── O banco de mentira ───────────────────────────────────────────────────


@dataclass
class _Result:
    data: list
    count: int | None = None


class _Consulta:
    def __init__(self, linhas: list[dict]):
        self._linhas = linhas
        self._filtros: list = []
        self._fatia: tuple[int, int] | None = None

    def select(self, *_a, **_kw):
        return self

    def eq(self, coluna, valor):
        self._filtros.append(lambda linha: linha.get(coluna) == valor)
        return self

    def neq(self, coluna, valor):
        self._filtros.append(lambda linha: linha.get(coluna) != valor)
        return self

    def in_(self, coluna, valores):
        valores = set(valores)
        self._filtros.append(lambda linha: linha.get(coluna) in valores)
        return self

    def is_(self, coluna, valor):
        self._filtros.append(lambda linha: linha.get(coluna) is None if valor == "null" else True)
        return self

    @property
    def not_(self):
        consulta = self

        class _Nao:
            def is_(self, coluna, _valor):
                consulta._filtros.append(lambda linha: linha.get(coluna) is not None)
                return consulta

        return _Nao()

    def gte(self, *_a):
        return self

    def lte(self, *_a):
        return self

    def order(self, *_a, **_kw):
        return self

    def range(self, inicio_, fim):
        self._fatia = (inicio_, fim + 1)
        return self

    def execute(self):
        linhas = [dict(linha) for linha in self._linhas if all(f(linha) for f in self._filtros)]
        if self._fatia is not None:
            linhas = linhas[self._fatia[0] : self._fatia[1]]
        return _Result(linhas, count=len(linhas))

    def upsert(self, *_a, **_kw):
        return self


@dataclass
class _Banco:
    pendencias: list = field(default_factory=list)
    reunioes: list = field(default_factory=list)
    ouvidoria_feriados: list = field(default_factory=list)

    def table(self, nome):
        # Tabela que o teste não povoa responde vazia: as outras fontes do
        # Início não têm item e não interessam aqui.
        return _Consulta(getattr(self, nome, []))

    def rpc(self, *_a, **_kw):
        return _Consulta([])


def _pendencia(id_acao: str, prazo: date | None, status: str = "PENDENTE") -> dict:
    return {
        "id_acao": id_acao,
        "descricao_acao": f"Ação {id_acao}",
        "responsavel_id": "P_AURORA",
        "responsavel_nome": "Aurora Lima",
        "co_responsavel_id": None,
        "id_reuniao": "R1",
        "prazo": prazo.isoformat() if prazo else None,
        "status": status,
        "deleted_at": None,
        "created_at": "2026-11-01T12:00:00+00:00",
    }


def _banco() -> _Banco:
    return _Banco(
        pendencias=[
            _pendencia("A_VENCIDA", HOJE - timedelta(days=2)),
            _pendencia("A_HOJE", HOJE),
            # Sexta, (segunda é feriado), terça: 2 dias úteis, amarelo. Sem o
            # feriado seriam 3 dias úteis, no prazo.
            _pendencia("A_DEPOIS_DO_FERIADO", date(2026, 12, 8)),
            _pendencia("A_NO_PRAZO", date(2026, 12, 20)),
            _pendencia("A_SEM_PRAZO", None),
            _pendencia("A_CONCLUIDA", HOJE - timedelta(days=10), status="CONCLUIDO"),
            _pendencia("A_CANCELADA", HOJE - timedelta(days=10), status="CANCELADO"),
        ],
        reunioes=[{"id_reuniao": "R1", "titulo": "Reunião de Atendimento", "data": "2026-11-20"}],
        ouvidoria_feriados=[{"data": FERIADO.isoformat()}],
    )


@pytest.fixture
def cliente(monkeypatch):
    banco = _banco()

    async def _participante(_user, _sb, fields=None):
        return AURORA

    async def _recorte(_user, _sb):
        return recorte_das_pendencias("P_AURORA", super_admin=False, facilitadas=[], do_nucleo=[], ocultas=[])

    def _consultar(_sb, **_kw):
        linhas = [dict(linha) for linha in banco.pendencias]
        return linhas, len(linhas)

    monkeypatch.setattr(pendencias_router, "get_participante_for_user", _participante)
    monkeypatch.setattr(pendencias_router, "get_recorte_das_pendencias", _recorte)
    monkeypatch.setattr(pendencias_router, "consultar_pendencias", _consultar)
    monkeypatch.setattr(pendencias_router, "hoje_em_brasilia", lambda: HOJE)
    monkeypatch.setattr(pendencias_router, "agora_em_brasilia", lambda: AGORA)

    monkeypatch.setattr(inicio_router, "get_participante_for_user", _participante)
    monkeypatch.setattr(inicio_router, "agora_em_brasilia", lambda: AGORA)
    monkeypatch.setattr(fonte_pendencias, "reunioes_ocultas", lambda _sb, _me: [])
    monkeypatch.setattr(fonte_pendencias, "recursos_nsp_da_pessoa", lambda _sb, _me: frozenset())

    app.dependency_overrides[get_current_user] = lambda: {"id": "u1", "email": "x@x"}
    app.dependency_overrides[get_supabase_client] = lambda: banco
    app.dependency_overrides[require_acesso_reunioes] = lambda: None
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def _por_id(itens: list[dict], chave: str) -> dict[str, dict]:
    return {item[chave]: item for item in itens}


# ─── A lista de Pendências ────────────────────────────────────────────────


def test_a_lista_de_pendencias_traz_o_nivel_e_o_rotulo_em_todo_item(cliente):
    resposta = cliente.get("/api/pendencias")

    assert resposta.status_code == 200
    itens = _por_id(resposta.json(), "id_acao")
    assert {i: (p["nivel_do_prazo"], p["rotulo_do_selo"]) for i, p in itens.items()} == {
        "A_VENCIDA": (5, "Vencido há 2 dias"),
        "A_HOJE": (4, "Vence hoje"),
        "A_DEPOIS_DO_FERIADO": (3, "Vence 08/12"),
        "A_NO_PRAZO": (2, "Vence 20/12"),
        "A_SEM_PRAZO": (0, "Sem prazo"),
        "A_CONCLUIDA": (1, "Concluída"),
        "A_CANCELADA": (1, "Cancelada"),
    }


def test_a_lista_de_pendencias_nao_perde_campo_de_hoje(cliente):
    for item in cliente.get("/api/pendencias").json():
        assert CAMPOS_DE_HOJE_DA_PENDENCIA <= set(item)
        assert {"nivel_do_prazo", "rotulo_do_selo"} <= set(item)


def test_minhas_pendencias_tambem_traz_o_nivel(cliente):
    itens = _por_id(cliente.get("/api/pendencias/minhas").json(), "id_acao")

    assert itens["A_DEPOIS_DO_FERIADO"]["nivel_do_prazo"] == 3
    assert all(item["rotulo_do_selo"] for item in itens.values())
    assert all(CAMPOS_DE_HOJE_DA_PENDENCIA <= set(item) for item in itens.values())


# ─── A Minha Fila do Início ───────────────────────────────────────────────


def test_a_minha_fila_traz_o_nivel_e_o_rotulo_em_todo_item(cliente):
    resposta = cliente.get("/api/inicio")

    assert resposta.status_code == 200
    itens = resposta.json()["itens"]
    assert itens, "a Minha Fila precisa ter as Pendências abertas da Aurora"
    for item in itens:
        assert CAMPOS_DE_HOJE_DO_ITEM_DO_INICIO <= set(item)
        assert isinstance(item["nivel_do_prazo"], int)
        assert item["rotulo_do_selo"]


def test_a_mesma_pendencia_tem_o_mesmo_nivel_nas_duas_respostas(cliente):
    da_lista = _por_id(cliente.get("/api/pendencias").json(), "id_acao")
    do_inicio = _por_id(cliente.get("/api/inicio").json()["itens"], "id")

    abertas = {"A_VENCIDA", "A_HOJE", "A_DEPOIS_DO_FERIADO", "A_NO_PRAZO", "A_SEM_PRAZO"}
    assert set(do_inicio) == abertas
    for id_acao in abertas:
        assert (do_inicio[id_acao]["nivel_do_prazo"], do_inicio[id_acao]["rotulo_do_selo"]) == (
            da_lista[id_acao]["nivel_do_prazo"],
            da_lista[id_acao]["rotulo_do_selo"],
        ), id_acao


# ─── A tabela situação para nível do Início ───────────────────────────────


def _item(tipo: str, prazo: date | None, *, sem_prazo_no_modulo: bool = False) -> dict:
    return {
        "tipo": tipo,
        "id": f"{tipo}-1",
        "titulo": "Item",
        "origem": "Origem.",
        "prazo": prazo,
        "chegou_em": HOJE - timedelta(days=1),
        "area": "Reuniões",
        "acao": "Abrir",
        "destino": "/",
        "sem_prazo_no_modulo": sem_prazo_no_modulo,
    }


def _inicio_com(*itens: dict):
    fontes = (Fonte("teste", "o teste", lambda _sb, _me, _agora: list(itens)),)
    return inicio.montar_inicio(_Banco(), AURORA, AGORA, fontes=fontes, filas_do_papel=())


def test_ata_parada_aguarda_alguem_e_fica_amarela_antes_de_vencer():
    resposta = _inicio_com(_item("ata_parada", HOJE + timedelta(days=2), sem_prazo_no_modulo=True))

    item = resposta.itens[0]
    assert (item.nivel_do_prazo, item.rotulo_do_selo) == (3, "Aguarda validação")


def test_ata_parada_vencida_continua_vermelha():
    resposta = _inicio_com(_item("ata_parada", HOJE - timedelta(days=1), sem_prazo_no_modulo=True))

    assert resposta.itens[0].nivel_do_prazo == 5


def test_item_sem_prazo_no_modulo_fica_sem_prazo_ate_vencer():
    resposta = _inicio_com(_item("ata_a_assinar", HOJE + timedelta(days=1), sem_prazo_no_modulo=True))

    item = resposta.itens[0]
    assert (item.nivel_do_prazo, item.rotulo_do_selo) == (0, "Sem prazo")
