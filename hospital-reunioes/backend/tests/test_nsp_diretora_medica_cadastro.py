"""A marca de diretora médica no cadastro de usuários (issue #2528, PRD #2475).

Pela área administrativa (`/admin/usuarios`), como a do Responsável técnico:
a lista e o detalhe devolvem a marca, gravar passa pela função de troca do
banco (migration 246), que desmarca quem estava, e só o Super admin marca. A
designação dos casos graves lê a diretora médica vigente por
`diretora_medica_vigente`.

O banco fingido aqui imita a função `trocar_diretora_medica`; o SQL dela é
conferido no teste da migration 246. Pessoas de teste, sem nome ou e-mail real.
"""

from __future__ import annotations

import os
import sys
from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_admin_usuarios import _build_supabase, _FakeRequest, _Result, _super_admin  # noqa: E402
from test_nsp_responsavel_tecnico_cadastro import _ParticipantesComColunas  # noqa: E402

from app.dependencies import get_current_user, get_supabase_client  # noqa: E402
from app.limiter import limiter  # noqa: E402
from app.models.admin_schemas import AdminUsuarioResponse, AdminUsuarioUpdate  # noqa: E402
from app.routers.admin import usuarios as usuarios_router  # noqa: E402
from app.services.seguranca_do_paciente.diretora_medica import diretora_medica_vigente  # noqa: E402


def _pessoa(pid: str, *, marcada: bool = False, **campos) -> dict:
    return {
        "id": pid,
        "auth_user_id": f"auth-{pid}",
        "nome_completo": f"Pessoa {pid}",
        "email": f"{pid.lower()}@hsm.test",
        "cargo": "Médico",
        "role": "coordenador",
        "ativo": True,
        "is_externo": False,
        "is_super_admin": False,
        "diretora_medica": marcada,
        **campos,
    }


def _banco(*pessoas: dict):
    sb = _build_supabase(participantes=list(pessoas))
    sb.trocas = []
    sb.updates = []

    def _table(nome):
        if nome == "participantes":
            consulta = _ParticipantesComColunas(sb.participantes)
            update_original = consulta.update

            def _update(payload):
                sb.updates.append(dict(payload))
                return update_original(payload)

            consulta.update = _update
            return consulta
        return type(sb).table(sb, nome)

    def _rpc(funcao, params):
        assert funcao == "trocar_diretora_medica", funcao
        sb.trocas.append(params)
        anterior = None
        if params["p_marcar"]:
            for p in sb.participantes:
                if p.get("diretora_medica") and p["id"] != params["p_participante_id"]:
                    p["diretora_medica"] = False
                    anterior = p["id"]
        for p in sb.participantes:
            if p["id"] == params["p_participante_id"]:
                p["diretora_medica"] = params["p_marcar"]

        chamada = MagicMock()
        chamada.execute.return_value = _Result(data=anterior)
        return chamada

    sb.table = _table
    sb.rpc = _rpc
    return sb


async def _editar(sb, pid: str, body: AdminUsuarioUpdate) -> dict:
    return await usuarios_router.update_usuario(
        participante_id=pid, body=body, request=_FakeRequest(), actor=_super_admin(), supabase=sb
    )


def _marcadas(sb) -> list[str]:
    return [p["id"] for p in sb.participantes if p.get("diretora_medica")]


class TestLeitura:
    @pytest.mark.asyncio
    async def test_a_lista_devolve_quem_e_a_diretora_medica(self):
        sb = _banco(_pessoa("P010", marcada=True), _pessoa("P011"))

        lista = await usuarios_router.list_usuarios(
            q=None,
            setor=None,
            ativo=None,
            is_super_admin_filter=None,
            is_externo_filter=None,
            access_profile_filter=None,
            limit=50,
            offset=0,
            _actor=_super_admin(),
            supabase=sb,
        )

        marcas = {u["id"]: AdminUsuarioResponse(**u).diretora_medica for u in lista}
        assert marcas == {"P010": True, "P011": False}

    @pytest.mark.asyncio
    async def test_o_detalhe_devolve_a_marca(self):
        sb = _banco(_pessoa("P010", marcada=True))

        detalhe = await usuarios_router.get_usuario(participante_id="P010", _actor=_super_admin(), supabase=sb)

        assert detalhe.usuario.diretora_medica is True


class TestTroca:
    @pytest.mark.asyncio
    async def test_marcar_uma_pessoa_desmarca_a_anterior(self):
        sb = _banco(_pessoa("P010", marcada=True), _pessoa("P011"))

        resultado = await _editar(sb, "P011", AdminUsuarioUpdate(diretora_medica=True, reason="nova diretora"))

        assert resultado["diretora_medica"] is True
        assert _marcadas(sb) == ["P011"]
        assert sb.updates == []
        trilha = {(r["target_id"], r["action"]): r for r in sb.audit_rows}
        assert trilha[("P011", "EDIT_USUARIO")]["metadata"]["changes"]["diretora_medica"] == {
            "antes": False,
            "depois": True,
        }
        assert trilha[("P010", "EDIT_USUARIO")]["metadata"]["changes"]["diretora_medica"] == {
            "antes": True,
            "depois": False,
        }
        assert trilha[("P010", "EDIT_USUARIO")]["metadata"]["substituido_por"] == "P011"

    @pytest.mark.asyncio
    async def test_desmarcar_deixa_ninguem_marcado(self):
        sb = _banco(_pessoa("P010", marcada=True), _pessoa("P011"))

        resultado = await _editar(sb, "P010", AdminUsuarioUpdate(diretora_medica=False))

        assert resultado["diretora_medica"] is False
        assert _marcadas(sb) == []
        assert [(r["target_id"], r["metadata"]["changes"]) for r in sb.audit_rows] == [
            ("P010", {"diretora_medica": {"antes": True, "depois": False}})
        ]

    @pytest.mark.asyncio
    async def test_marca_igual_a_atual_nao_chama_a_troca(self):
        sb = _banco(_pessoa("P010", marcada=True))

        await _editar(sb, "P010", AdminUsuarioUpdate(diretora_medica=True))

        assert sb.trocas == []
        assert sb.audit_rows == []


class TestSoOSuperAdminMarca:
    def _cliente(self, sb, quem: dict) -> TestClient:
        app = FastAPI()
        app.state.limiter = limiter
        app.include_router(usuarios_router.router, prefix="/api")

        async def _usuario() -> dict:
            return {"id": quem["auth_user_id"], "email": quem["email"], "metadata": {}}

        app.dependency_overrides[get_current_user] = _usuario
        app.dependency_overrides[get_supabase_client] = lambda: sb
        return TestClient(app)

    def test_outro_papel_recebe_403_e_ninguem_e_marcado(self):
        diretor = _pessoa("P020", role="diretor")
        sb = _banco(diretor, _pessoa("P011"))

        resposta = self._cliente(sb, diretor).patch("/api/admin/usuarios/P011", json={"diretora_medica": True})

        assert resposta.status_code == 403, resposta.text
        assert sb.trocas == []
        assert _marcadas(sb) == []

    def test_o_super_admin_marca_pela_rota(self):
        admin = _pessoa("P001", is_super_admin=True, access_profile="super_admin")
        sb = _banco(admin, _pessoa("P011"))

        resposta = self._cliente(sb, admin).patch("/api/admin/usuarios/P011", json={"diretora_medica": True})

        assert resposta.status_code == 200, resposta.text
        assert _marcadas(sb) == ["P011"]


class TestDiretoraMedicaVigente:
    def test_devolve_a_pessoa_marcada(self):
        sb = _banco(_pessoa("P010"), _pessoa("P011", marcada=True))

        vigente = diretora_medica_vigente(sb)

        assert vigente is not None
        assert (vigente["id"], vigente["nome_completo"], vigente["email"]) == ("P011", "Pessoa P011", "p011@hsm.test")

    def test_ninguem_marcado_devolve_none(self):
        sb = _banco(_pessoa("P010"), _pessoa("P011"))

        assert diretora_medica_vigente(sb) is None

    def test_marcada_desligada_nao_vale(self):
        """Quem saiu do hospital não é oferecida para investigar."""
        sb = _banco(_pessoa("P010", marcada=True, ativo=False))

        assert diretora_medica_vigente(sb) is None
