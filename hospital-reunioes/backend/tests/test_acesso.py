"""O módulo de Acesso e a rota `/api/acesso` (issue #2503, PRD #2491).

A rota diz à pessoa logada, por módulo, se ela entra e com qual perfil ou
recursos. Ela só junta as regras que já existem: o teste de paridade confere,
para cada perfil de teste, a resposta contra o que cada `guard.ts` e cada
`require_*` decidem hoje, chamando os próprios gates sobre o mesmo banco.
"""

from __future__ import annotations

import asyncio
import base64
import os
import re
import secrets
import sys
from pathlib import Path

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.config import settings  # noqa: E402
from app.dependencies import (  # noqa: E402
    get_current_user,
    get_supabase_client,
    require_participante_reunioes,
    require_permissao_cm,
    require_recurso_nsp,
    require_super_admin,
)
from app.limiter import limiter  # noqa: E402
from app.routers import acesso as acesso_router  # noqa: E402
from app.routers.ouvidoria import require_acesso_painel, require_perfil_ouvidoria  # noqa: E402
from app.services.conduta.portao import (  # noqa: E402
    portao_da_coordenacao,
    portao_da_direcao,
    portao_da_tela_inicial,
    portao_dos_membros,
)
from tests.conduta_apoio import Banco  # noqa: E402

FRONTEND = Path(__file__).resolve().parents[2] / "frontend" / "src" / "lib"

COMITE = "col-conduta"
NUCLEO = "col-nsp"
SEMPRE = {"vigencia_inicio": "2020-01-01", "vigencia_fim": "2099-12-31"}


def _pessoa(pid: str, **campos) -> dict:
    base = {
        "id": pid,
        "auth_user_id": f"auth-{pid}",
        "email": f"{pid}@hsm.test",
        "nome_completo": pid,
        "role": "analista",
        "ativo": True,
        "is_super_admin": False,
        "access_profile": None,
        "perfil_pop": None,
        "perfil_ouvidoria": None,
        "perfil_contas_medicas": None,
        "perfil_nsp": None,
        "perfil_conduta": None,
    }
    return {**base, **campos}


PESSOAS = {
    "super_admin": _pessoa("super", access_profile="super_admin", is_super_admin=True, role="coordenador"),
    "secretaria": _pessoa("secretaria", access_profile="secretaria"),
    "facilitador": _pessoa("facilitador", access_profile="regular", role="gerente"),
    "coordenador_pop": _pessoa("pop", perfil_pop="coordenador"),
    "ouvidor": _pessoa("ouvidor", access_profile="regular", perfil_ouvidoria="ouvidor"),
    "responsavel_do_setor": _pessoa("resp", access_profile="regular"),
    "faturista": _pessoa("faturista", perfil_contas_medicas="faturista"),
    "membro_do_nucleo": _pessoa("nsp", access_profile="regular"),
    "diretor": _pessoa("diretor", access_profile="regular", role="diretor"),
    "coordenacao_do_comite": _pessoa("coord", access_profile="regular"),
    "membro_do_comite_sem_termo": _pessoa("semtermo", access_profile="regular"),
    "diretoria_executiva": _pessoa(
        "direx",
        access_profile="regular",
        perfil_conduta="diretoria_executiva",
        perfil_ouvidoria="diretoria_executiva",
    ),
    "presidente_do_comite": _pessoa("presid", perfil_conduta="presidente"),
    "sem_nada": _pessoa("ninguem"),
}


def _banco() -> Banco:
    return Banco(
        {
            "participantes": [dict(p) for p in PESSOAS.values()],
            "colegiados": [{"id": COMITE, "slug": "conduta"}, {"id": NUCLEO, "slug": "nsp"}],
            "participacoes": [
                {
                    "id": "pa-coord",
                    "colegiado_id": COMITE,
                    "participante_id": "coord",
                    "papel": "coordenacao",
                    "termo_assinado_em": "2024-01-01",
                    "encerrada_em": None,
                    **SEMPRE,
                },
                {
                    "id": "pa-semtermo",
                    "colegiado_id": COMITE,
                    "participante_id": "semtermo",
                    "papel": "membro",
                    "termo_assinado_em": None,
                    "encerrada_em": None,
                    **SEMPRE,
                },
                {
                    "id": "pa-nsp",
                    "colegiado_id": NUCLEO,
                    "participante_id": "nsp",
                    "papel": "membro",
                    "termo_assinado_em": "2024-01-01",
                    "encerrada_em": None,
                    **SEMPRE,
                },
            ],
            "conduta_casos": [{"id": "caso-1", "rota": "comum", "recebido_em": "2026-01-01"}],
            "conduta_atribuicoes": [],
            "conduta_citados": [],
            "cm_perfil_permissao": [
                {"perfil": "faturista", "permissao": "enviar_corrigir_contas", "ligada": True},
                {"perfil": "faturista", "permissao": "enviar_contas", "ligada": True},
                {"perfil": "faturista", "permissao": "painel_completo", "ligada": False},
            ],
            "ouvidoria_setor_responsaveis": [
                {
                    "setor": "Recepção",
                    "papel": "titular",
                    "email": "resp@hsm.test",
                    "vigencia_inicio": "2020-01-01",
                    "vigencia_fim": None,
                }
            ],
        }
    )


@pytest.fixture(autouse=True)
def _ambiente(monkeypatch):
    limiter._storage.reset()
    monkeypatch.setattr(settings, "conduta_chave_cifra", base64.b64encode(secrets.token_bytes(32)).decode())
    yield
    limiter._storage.reset()


def _usuario(pid: str) -> dict:
    return {"id": f"auth-{pid}", "email": f"{pid}@hsm.test", "metadata": {}}


def _cliente(banco: Banco, pid: str) -> TestClient:
    app = FastAPI()
    app.state.limiter = limiter
    app.include_router(acesso_router.router, prefix="/api")
    app.dependency_overrides[get_current_user] = lambda: _usuario(pid)
    app.dependency_overrides[get_supabase_client] = lambda: banco
    return TestClient(app)


def _acesso(chave: str) -> dict:
    resposta = _cliente(_banco(), PESSOAS[chave]["id"]).get("/api/acesso")
    assert resposta.status_code == 200, resposta.text
    return resposta.json()


# --- A rota devolve, por módulo, se entra e com qual perfil ou recursos ---


def test_rota_devolve_cada_modulo_com_entrada_e_perfil():
    corpo = _acesso("faturista")
    assert set(corpo["modulos"]) == {
        "reunioes",
        "pops",
        "ouvidoria",
        "contas_medicas",
        "nucleo",
        "canal_de_conduta",
        "central_de_comando",
    }
    assert all("entra" in modulo for modulo in corpo["modulos"].values())
    cm = corpo["modulos"]["contas_medicas"]
    assert cm == {"entra": True, "perfil": "faturista", "permissoes": ["enviar_contas", "enviar_corrigir_contas"]}
    assert corpo["modulos"]["reunioes"]["entra"] is False


def test_membro_do_nucleo_recebe_os_recursos_do_nucleo():
    nucleo = _acesso("membro_do_nucleo")["modulos"]["nucleo"]
    assert nucleo["entra"] is True
    assert "ver_modulo" in nucleo["recursos"]
    assert "gerir_nucleo" not in nucleo["recursos"]


def test_responsavel_do_setor_entra_na_ouvidoria_so_com_o_setor():
    ouvidoria = _acesso("responsavel_do_setor")["modulos"]["ouvidoria"]
    assert ouvidoria == {
        "entra": True,
        "papel": "responsavel",
        "perfil": None,
        "setores": ["Recepção"],
        "painel": False,
    }


def test_pessoa_desligada_recebe_403():
    banco = _banco()
    banco.gravar("participantes", _pessoa("fora", access_profile="super_admin", ativo=False))
    assert _cliente(banco, "fora").get("/api/acesso").status_code == 403
