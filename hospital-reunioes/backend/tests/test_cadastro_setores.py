"""O DP/RH preenche o Setor das pessoas (issue #2612, ADR 0126, decisão 9).

Quem tem `participantes.perfil_cadastro = 'dp_rh'` vê a lista de pessoas
(nome, cargo e Setor) e troca só o Setor, sem ver a árvore. A própria pessoa
deixa de trocar o próprio Setor pelo `PATCH /participantes/{id}`. Toda troca
de Setor grava `setor` e `setor_id` juntos e entra no `organograma_registro`.

O banco é um dicionário em memória: os testes leem a linha gravada e o
registro, e não só o status da resposta.
"""

from __future__ import annotations

import os
import sys
from typing import Any
from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.dependencies import _participante_ctx, get_current_user, get_supabase_client  # noqa: E402
from app.limiter import limiter  # noqa: E402
from app.routers import cadastro_setores as cadastro_router  # noqa: E402
from app.routers import participantes as participantes_router  # noqa: E402
from app.routers.admin import usuarios as admin_usuarios_router  # noqa: E402


@pytest.fixture(autouse=True)
def _reset_estado_global():
    limiter._storage.reset()
    _participante_ctx.set(None)
    yield
    limiter._storage.reset()
    _participante_ctx.set(None)


UTI = {"id": "s-uti", "nome": "UTI", "ativo": True}
FARMACIA = {"id": "s-farmacia", "nome": "Farmácia", "ativo": True}
ANTIGO = {"id": "s-antigo", "nome": "Setor desativado", "ativo": False}

BASE: dict[str, Any] = {
    "cargo": "Enfermeira",
    "area": "Assistencial",
    "telefone": None,
    "role": "coordenador",
    "ativo": True,
    "is_externo": False,
    "is_super_admin": False,
    "access_profile": "regular",
    "perfil_cadastro": None,
    "ve_hospital_inteiro": False,
    "setor": "UTI",
    "setor_id": "s-uti",
    "data_cadastro": "2026-01-10",
}

DP_RH = {**BASE, "id": "P_DPRH", "auth_user_id": "auth-dprh", "email": "dp@hsm.com", "nome_completo": "Dona do DP"}
DP_RH["perfil_cadastro"] = "dp_rh"
DP_RH["cargo"] = "Analista de DP"
PESSOA = {**BASE, "id": "P_PESSOA", "auth_user_id": "auth-pessoa", "email": "ana@hsm.com", "nome_completo": "Ana Lima"}
SUPER = {
    **BASE,
    "id": "P_SUPER",
    "auth_user_id": "auth-super",
    "email": "super@hsm.com",
    "nome_completo": "Super Admin",
    "is_super_admin": True,
    "access_profile": "super_admin",
}
EXTERNO = {
    **BASE,
    "id": "P_EXT",
    "auth_user_id": None,
    "email": None,
    "nome_completo": "Convidado de Fora",
    "is_externo": True,
}
DESLIGADA = {**BASE, "id": "P_OFF", "auth_user_id": None, "email": "off@hsm.com", "nome_completo": "Desligada"}
DESLIGADA["ativo"] = False


class _Query:
    def __init__(self, banco: _Banco, nome: str):
        self._banco = banco
        self._nome = nome
        self._op = "select"
        self._payload: Any = None
        self._eq: list[tuple[str, Any]] = []
        self._neq: list[tuple[str, Any]] = []

    def select(self, *_a, **_kw):
        self._op = "select"
        return self

    def update(self, payload):
        self._op = "update"
        self._payload = payload
        return self

    def insert(self, payload):
        self._op = "insert"
        self._payload = payload
        return self

    def eq(self, col, valor):
        self._eq.append((col, valor))
        return self

    def neq(self, col, valor):
        self._neq.append((col, valor))
        return self

    def ilike(self, col, valor):
        self._eq.append((col, valor))
        return self

    def order(self, *_a, **_kw):
        return self

    def range(self, *_a, **_kw):
        return self

    def limit(self, *_a, **_kw):
        return self

    def execute(self):
        linhas = self._banco.tabelas.setdefault(self._nome, [])
        if self._op == "insert":
            novas = self._payload if isinstance(self._payload, list) else [self._payload]
            linhas.extend(dict(n) for n in novas)
            return type("_R", (), {"data": [dict(n) for n in novas]})()
        casadas = [
            r
            for r in linhas
            if all(r.get(c) == v for c, v in self._eq) and all(r.get(c) != v for c, v in self._neq)
        ]
        if self._op == "update":
            for r in casadas:
                r.update(self._payload or {})
        return type("_R", (), {"data": [dict(r) for r in casadas]})()


class _Banco:
    def __init__(self, *pessoas: dict):
        self.tabelas: dict[str, list] = {
            "participantes": [dict(p) for p in pessoas],
            "setores": [dict(UTI), dict(FARMACIA), dict(ANTIGO)],
            "organograma_registro": [],
            "audit_log": [],
        }
        self.auth = MagicMock()

    def table(self, nome: str):
        return _Query(self, nome)

    def pessoa(self, participante_id: str) -> dict:
        return next(r for r in self.tabelas["participantes"] if r["id"] == participante_id)

    @property
    def registro(self) -> list[dict]:
        return self.tabelas["organograma_registro"]


def _cliente(banco: _Banco, logado_como: dict) -> TestClient:
    app = FastAPI()
    app.state.limiter = limiter
    app.include_router(cadastro_router.router, prefix="/api")
    app.include_router(participantes_router.router, prefix="/api")
    app.include_router(admin_usuarios_router.router, prefix="/api")
    app.dependency_overrides[get_supabase_client] = lambda: banco

    async def _usuario() -> dict:
        return {"id": logado_como["auth_user_id"], "email": logado_como["email"], "metadata": {}}

    app.dependency_overrides[get_current_user] = _usuario
    return TestClient(app)


def _todos() -> _Banco:
    return _Banco(DP_RH, PESSOA, SUPER, EXTERNO, DESLIGADA)


# ─── Critério 1: o DP/RH lista e troca; quem não tem o perfil recebe 403 ──────


def test_dp_rh_lista_as_pessoas_com_nome_cargo_e_setor():
    resposta = _cliente(_todos(), DP_RH).get("/api/cadastro/setores")

    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    ana = next(p for p in corpo["pessoas"] if p["id"] == "P_PESSOA")
    assert ana["nome_completo"] == "Ana Lima"
    assert ana["cargo"] == "Enfermeira"
    assert ana["setor"] == "UTI"
    ids = {p["id"] for p in corpo["pessoas"]}
    assert "P_EXT" not in ids
    assert "P_OFF" not in ids
    assert {s["nome"] for s in corpo["setores"]} == {"UTI", "Farmácia"}


def test_dp_rh_troca_o_setor_da_pessoa():
    banco = _todos()
    resposta = _cliente(banco, DP_RH).patch("/api/cadastro/setores/P_PESSOA", json={"setor_id": "s-farmacia"})

    assert resposta.status_code == 200, resposta.text
    assert banco.pessoa("P_PESSOA")["setor"] == "Farmácia"


@pytest.mark.parametrize("ator", [PESSOA, SUPER], ids=["pessoa_comum", "super_admin"])
def test_quem_nao_tem_o_perfil_dp_rh_recebe_403(ator):
    banco = _todos()
    cliente = _cliente(banco, ator)

    assert cliente.get("/api/cadastro/setores").status_code == 403
    resposta = cliente.patch("/api/cadastro/setores/P_PESSOA", json={"setor_id": "s-farmacia"})
    assert resposta.status_code == 403
    assert banco.pessoa("P_PESSOA")["setor"] == "UTI"
    assert banco.registro == []
