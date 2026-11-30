"""Quem é marcado com @ abre aquela Pendência (issue #2296; ADR 0098, emenda da
decisão 7).

O Zé não tem vínculo com a Reunião RD_001: não é responsável, co-responsável
nem Facilitador. Marcado num comentário da A001, ele abre o detalhe e o chat da
A001 (o aviso leva até lá), e continua sem ver a A002, da mesma Reunião.
"""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass, field

import pytest
from fastapi import HTTPException

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.routers import comentarios as comentarios_router  # noqa: E402
from app.routers import pendencias as pendencias_router  # noqa: E402
from app.services.pendencias_recorte import recorte_das_pendencias  # noqa: E402


@dataclass
class _Result:
    data: list


class _FakeTable:
    def __init__(self, rows: list[dict]):
        self._rows = rows
        self._eq: dict = {}
        self._is: dict = {}

    def select(self, *_a, **_kw):
        return self

    def eq(self, col, val):
        self._eq[col] = val
        return self

    def is_(self, col, val):
        self._is[col] = val
        return self

    def in_(self, *_a):
        return self

    def order(self, *_a, **_kw):
        return self

    def range(self, *_a):
        return self

    def execute(self):
        rows = []
        for r in self._rows:
            if any(r.get(k) != v for k, v in self._eq.items()):
                continue
            if any(r.get(k) is not None for k, v in self._is.items() if v == "null"):
                continue
            rows.append(r)
        return _Result(rows)


@dataclass
class _Sb:
    pendencias: list = field(default_factory=list)
    comentarios: list = field(default_factory=list)

    def table(self, name):
        if name == "pendencias":
            return _FakeTable(self.pendencias)
        if name == "comentarios_pendencias":
            return _FakeTable(self.comentarios)
        if name in ("participantes", "pendencia_historico"):
            return _FakeTable([])
        raise AssertionError(f"Tabela inesperada: {name}")


ZE = {"id": "Z01", "nome_completo": "Zé Fora"}
USER_DO_ZE = {"id": "auth-z01", "email": "ze@ex.com"}


def _sb() -> _Sb:
    pendencia = {"id_reuniao": "RD_001", "responsavel_id": "P99", "co_responsavel_id": None, "deleted_at": None}
    return _Sb(
        pendencias=[
            {**pendencia, "id_acao": "A001", "descricao_acao": "Revisar escala"},
            {**pendencia, "id_acao": "A002", "descricao_acao": "Trocar a bomba"},
        ],
        comentarios=[
            {"id": "c1", "id_acao": "A001", "conteudo": "@Zé Fora dá uma olhada", "mencoes": ["Z01"]},
            # Na A002 a menção é de outra pessoa: o Zé não ganha nada com ela.
            {"id": "c2", "id_acao": "A002", "conteudo": "@Caroline Souza veja", "mencoes": ["C01"]},
        ],
    )


@pytest.fixture
def como_o_ze(monkeypatch):
    async def _participante(_user, _sb, fields=None):
        return dict(ZE)

    async def _recorte(_user, _sb):
        return recorte_das_pendencias("Z01", super_admin=False, facilitadas=[], do_nucleo=[], ocultas=[])

    for router in (comentarios_router, pendencias_router):
        monkeypatch.setattr(router, "get_participante_for_user", _participante)
        monkeypatch.setattr(router, "get_recorte_das_pendencias", _recorte)


class TestMencionadoAbreAPendencia:
    @pytest.mark.asyncio
    async def test_mencionado_abre_o_detalhe_da_pendencia(self, como_o_ze):
        resultado = await pendencias_router.get_pendencia(id_acao="A001", current_user=USER_DO_ZE, supabase=_sb())

        assert resultado["id_acao"] == "A001"

    @pytest.mark.asyncio
    async def test_mencionado_abre_o_chat_da_pendencia(self, como_o_ze):
        resultado = await comentarios_router.list_comentarios(
            id_acao="A001", limit=50, offset=0, current_user=USER_DO_ZE, supabase=_sb()
        )

        assert [c["id"] for c in resultado] == ["c1"]


class TestMencionadoNaoVeAsOutrasPendencias:
    @pytest.mark.asyncio
    async def test_outra_pendencia_da_mesma_reuniao_continua_fora_do_detalhe(self, como_o_ze):
        with pytest.raises(HTTPException) as exc:
            await pendencias_router.get_pendencia(id_acao="A002", current_user=USER_DO_ZE, supabase=_sb())

        assert exc.value.status_code == 404

    @pytest.mark.asyncio
    async def test_outra_pendencia_da_mesma_reuniao_continua_fora_do_chat(self, como_o_ze):
        with pytest.raises(HTTPException) as exc:
            await comentarios_router.list_comentarios(
                id_acao="A002", limit=50, offset=0, current_user=USER_DO_ZE, supabase=_sb()
            )

        assert exc.value.status_code == 404
