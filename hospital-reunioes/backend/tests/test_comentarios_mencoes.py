"""Testes de menções em comentários de Pendências (issue #270).

Cobre:
- Automenção gera notificação MENCAO para o próprio autor.
- Menção restrita a quem enxerga a Pendência: desde a issue #1863, o recorte
  das Pendências (responsável, co-responsável, Facilitador e super admin).
"""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass, field

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.models.schemas import ComentarioCreate  # noqa: E402
from app.routers import comentarios as comentarios_router  # noqa: E402
from app.services.pendencias_recorte import recorte_das_pendencias  # noqa: E402
from app.services.seguranca_do_paciente.permissao import SLUG_DO_NUCLEO  # noqa: E402

# ─── Mocks ────────────────────────────────────────────────────────────────────


@dataclass
class _Result:
    data: list


class _FakeTable:
    """Tabela em memória com o subconjunto de query builder usado nos routers."""

    def __init__(self, rows: list[dict], inserts_sink: list | None = None):
        self._rows = rows
        self._inserts_sink = inserts_sink if inserts_sink is not None else rows
        self._filters_eq: dict = {}
        self._filters_contains: tuple | None = None
        self._pending_insert: dict | None = None

    def select(self, *_a, **_kw):
        return self

    def eq(self, col, val):
        self._filters_eq[col] = val
        return self

    def contains(self, col, val):
        self._filters_contains = (col, list(val))
        return self

    def order(self, *_a, **_kw):
        return self

    def range(self, *_a):
        return self

    def limit(self, *_a):
        return self

    def insert(self, row):
        self._pending_insert = row
        return self

    def execute(self):
        if self._pending_insert is not None:
            self._inserts_sink.append(self._pending_insert)
            return _Result([self._pending_insert])
        rows = [r for r in self._rows if all(r.get(k) == v for k, v in self._filters_eq.items())]
        if self._filters_contains:
            col, val = self._filters_contains
            rows = [r for r in rows if set(val) <= set(r.get(col) or [])]
        return _Result(rows)


@dataclass
class _Sb:
    pendencias: list = field(default_factory=list)
    participantes: list = field(default_factory=list)
    reuniao_participantes: list = field(default_factory=list)
    reunioes: list = field(default_factory=list)
    comentarios: list = field(default_factory=list)
    notificacoes: list = field(default_factory=list)
    colegiados: list = field(default_factory=list)

    def table(self, name):
        if name == "pendencias":
            return _FakeTable(self.pendencias)
        if name == "participantes":
            return _FakeTable(self.participantes)
        if name == "reuniao_participantes":
            return _FakeTable(self.reuniao_participantes)
        if name == "reunioes":
            return _FakeTable(self.reunioes)
        if name == "comentarios_pendencias":
            return _FakeTable(self.comentarios)
        if name == "notificacoes":
            return _FakeTable([], inserts_sink=self.notificacoes)
        if name == "colegiados":
            return _FakeTable(self.colegiados)
        raise AssertionError(f"Tabela inesperada: {name}")


PEDRO = {"id": "P01", "nome_completo": "Pedro Rezende", "auth_user_id": "auth-p01"}
CURRENT_USER = {"id": "auth-p01", "email": "pedro@ex.com"}


def _sb_com_pendencia() -> _Sb:
    return _Sb(
        pendencias=[
            {
                "id_acao": "A001",
                "descricao_acao": "Revisar escala",
                "responsavel_id": "P99",
                "id_reuniao": "RD_001",
                "co_responsavel_id": None,
            }
        ],
        participantes=[dict(PEDRO)],
        reuniao_participantes=[{"id_reuniao": "RD_001", "participante_id": "P01"}],
        reunioes=[{"id_reuniao": "RD_001", "facilitador_id": "P01"}],
    )


def _patch_deps(monkeypatch, autor: dict, facilitadas: list[str]):
    async def _fake_participante(_user, _sb, fields=None):
        return dict(autor)

    # Desde a issue #1863 a pendência lê o recorte das Pendências (o vínculo e
    # as reuniões do Núcleo ocultas); aqui, nenhuma reunião do Núcleo.
    async def _fake_recorte(_user, _sb):
        return recorte_das_pendencias(autor["id"], super_admin=False, facilitadas=facilitadas, do_nucleo=[], ocultas=[])

    monkeypatch.setattr(comentarios_router, "get_participante_for_user", _fake_participante)
    monkeypatch.setattr(comentarios_router, "get_recorte_das_pendencias", _fake_recorte)


# ─── Testes ───────────────────────────────────────────────────────────────────


class TestAutomencao:
    @pytest.mark.asyncio
    async def test_automencao_notifica_o_proprio_autor(self, monkeypatch):
        sb = _sb_com_pendencia()
        _patch_deps(monkeypatch, autor=PEDRO, facilitadas=["RD_001"])

        await comentarios_router.create_comentario(
            id_acao="A001",
            req=ComentarioCreate(conteudo="Lembrete: @Pedro Rezende conferir amanhã"),
            current_user=CURRENT_USER,
            supabase=sb,
        )

        mencoes = [n for n in sb.notificacoes if n["tipo"] == "MENCAO"]
        assert len(mencoes) == 1
        assert mencoes[0]["destinatario_id"] == "P01"
        assert mencoes[0]["referencia_id"] == "A001"


CAROLINE = {"id": "C01", "nome_completo": "Caroline Souza", "auth_user_id": "auth-c01"}


class TestTodosOsUsuariosSaoMencionaveis:
    """Desde a issue #2296 (ADR 0098, emenda da decisão 7) a lista do @ tem
    todos os usuários ativos com papel nas Reuniões, e não só quem já enxerga a
    Pendência: a menção é que abre a Pendência para quem foi marcado."""

    def _sb_com_roster(self) -> _Sb:
        sb = _sb_com_pendencia()
        sb.participantes = [
            {"id": "C01", "nome_completo": "Caroline Souza", "is_super_admin": False, "access_profile": "regular"},
            {"id": "Z01", "nome_completo": "Zé Fora", "is_super_admin": False, "access_profile": "regular"},
            {"id": "D01", "nome_completo": "Diretor Geral", "is_super_admin": True, "access_profile": "regular"},
            # Desligado, sem papel nas Reuniões (só POPs) e Secretária: nenhum
            # deles abre a Pendência, e a menção seria um aviso morto.
            {"id": "X01", "nome_completo": "Xavier Desligado", "access_profile": "regular", "ativo": False},
            {"id": "S01", "nome_completo": "Sueli Pops", "access_profile": None},
            {"id": "T01", "nome_completo": "Tânia Secretária", "access_profile": "secretaria"},
        ]
        # Caroline facilita a reunião; o Zé não tem vínculo nenhum com ela.
        sb.reunioes = [{"id_reuniao": "RD_001", "facilitador_id": "C01"}]
        return sb

    @pytest.mark.asyncio
    async def test_lista_do_arroba_tem_todos_os_usuarios_ativos_das_reunioes(self, monkeypatch):
        sb = self._sb_com_roster()
        _patch_deps(monkeypatch, autor=CAROLINE, facilitadas=["RD_001"])

        resultado = await comentarios_router.listar_mencionaveis(
            id_acao="A001",
            current_user={"id": "auth-c01", "email": "caroline@ex.com"},
            supabase=sb,
        )

        assert {p["id"] for p in resultado} == {"C01", "Z01", "D01"}

    @pytest.mark.asyncio
    async def test_mencao_a_quem_nao_tinha_vinculo_notifica_e_grava_a_mencao(self, monkeypatch):
        sb = self._sb_com_roster()
        _patch_deps(monkeypatch, autor=CAROLINE, facilitadas=["RD_001"])

        await comentarios_router.create_comentario(
            id_acao="A001",
            req=ComentarioCreate(conteudo="@Zé Fora dá uma olhada"),
            current_user={"id": "auth-c01", "email": "caroline@ex.com"},
            supabase=sb,
        )

        mencoes = [n for n in sb.notificacoes if n["tipo"] == "MENCAO"]
        assert [n["destinatario_id"] for n in mencoes] == ["Z01"]
        assert sb.comentarios[0]["mencoes"] == ["Z01"]

    @pytest.mark.asyncio
    async def test_desligado_nao_e_mencionavel(self, monkeypatch):
        sb = self._sb_com_roster()
        _patch_deps(monkeypatch, autor=CAROLINE, facilitadas=["RD_001"])

        await comentarios_router.create_comentario(
            id_acao="A001",
            req=ComentarioCreate(conteudo="@Xavier Desligado veja"),
            current_user={"id": "auth-c01", "email": "caroline@ex.com"},
            supabase=sb,
        )

        assert [n for n in sb.notificacoes if n["tipo"] == "MENCAO"] == []

    @pytest.mark.asyncio
    async def test_na_pendencia_do_nucleo_a_lista_segue_quem_ja_a_enxerga(self, monkeypatch):
        """O sigilo do Núcleo vem antes da menção (ADR 0095): quem está fora
        do vínculo não abriria a Pendência, então não entra na lista."""
        sb = self._sb_com_roster()
        sb.colegiados = [{"id": "COL_NSP", "slug": SLUG_DO_NUCLEO}]
        sb.reunioes = [{"id_reuniao": "RD_001", "facilitador_id": "C01", "colegiado_id": "COL_NSP"}]
        _patch_deps(monkeypatch, autor=CAROLINE, facilitadas=["RD_001"])

        resultado = await comentarios_router.listar_mencionaveis(
            id_acao="A001",
            current_user={"id": "auth-c01", "email": "caroline@ex.com"},
            supabase=sb,
        )

        assert {p["id"] for p in resultado} == {"C01", "D01"}


class TestTokenOrfao:
    @pytest.mark.asyncio
    async def test_token_orfao_recebe_404_em_pendencia_sem_corresponsavel(self, monkeypatch):
        """Órfão (sem participante vinculado): o id None não pode casar com nada e desarmar o gate."""
        sb = _sb_com_pendencia()

        async def _sem_participante(_user, _sb, fields=None):
            return None

        async def _recorte_do_orfao(_user, _sb):
            return recorte_das_pendencias(None, super_admin=False, facilitadas=[], do_nucleo=[], ocultas=[])

        monkeypatch.setattr(comentarios_router, "get_participante_for_user", _sem_participante)
        monkeypatch.setattr(comentarios_router, "get_recorte_das_pendencias", _recorte_do_orfao)

        from fastapi import HTTPException

        with pytest.raises(HTTPException) as exc:
            await comentarios_router.listar_mencionaveis(
                id_acao="A001",
                current_user={"id": "auth-orfao", "email": "orfao@ex.com"},
                supabase=sb,
            )
        assert exc.value.status_code == 404
