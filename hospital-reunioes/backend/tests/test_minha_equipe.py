"""Minha equipe: o Líder vê a própria Equipe (issue #2610, ADR 0126, decisão 12).

A rota `/api/minha-equipe` devolve só a subárvore dos Setores que a pessoa
lidera com a visão liberada: cada Setor com o nome, os Líderes e as pessoas
lotadas, com nome e cargo. Os testes leem o corpo devolvido: o que está acima
ou ao lado não aparece, e nem o `role` nem a marca do organograma saem.
"""

from __future__ import annotations

import os
import sys

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(__file__))

from test_participantes_gate_dono import ATACANTE, _Supabase  # noqa: E402

from app.dependencies import _participante_ctx, get_current_user, get_supabase_client  # noqa: E402
from app.limiter import limiter  # noqa: E402
from app.routers import minha_equipe as minha_equipe_router  # noqa: E402
from app.routers import participantes as participantes_router  # noqa: E402


@pytest.fixture(autouse=True)
def _reset_estado_global():
    limiter._storage.reset()
    _participante_ctx.set(None)
    yield
    limiter._storage.reset()
    _participante_ctx.set(None)


# Diretoria > Gerência de Enfermagem (liberada) > Posto 1 > Leito A
#           > Farmácia
SETORES = [
    {"id": "diretoria", "nome": "Diretoria", "responde_a_id": None, "visao_liberada": True, "ativo": True},
    {
        "id": "enfermagem",
        "nome": "Gerência de Enfermagem",
        "responde_a_id": "diretoria",
        "visao_liberada": True,
        "ativo": True,
    },
    {"id": "posto1", "nome": "Posto 1", "responde_a_id": "enfermagem", "visao_liberada": False, "ativo": True},
    {"id": "leitoA", "nome": "Leito A", "responde_a_id": "posto1", "visao_liberada": False, "ativo": True},
    {"id": "farmacia", "nome": "Farmácia", "responde_a_id": "diretoria", "visao_liberada": False, "ativo": True},
]


def _pessoa(pid: str, nome: str, cargo: str, setor_id: str, **extra) -> dict:
    return {
        **ATACANTE,
        "id": pid,
        "auth_user_id": f"auth-{pid}",
        "email": f"{pid}@hsm.com",
        "nome_completo": nome,
        "cargo": cargo,
        "setor_id": setor_id,
        "role": "gerente",
        "is_super_admin": False,
        "access_profile": "regular",
        "ve_hospital_inteiro": True,
        "perfil_cadastro": "dp_rh",
        **extra,
    }


GERENTE = _pessoa("P_GER", "Gerente da Enfermagem", "Gerente", "enfermagem")
CHEFE_POSTO = _pessoa("P_POSTO", "Chefe do Posto", "Supervisora", "posto1")
TECNICA = _pessoa("P_TEC", "Técnica do Leito", "Técnica de enfermagem", "leitoA")
DIRETOR = _pessoa("P_DIR", "Diretor Geral", "Diretor", "diretoria")
FARMACEUTICA = _pessoa("P_FARM", "Farmacêutica", "Farmacêutica", "farmacia")
SEM_SETOR = _pessoa("P_SOLTA", "Pessoa Sem Liderança", "Auxiliar", "farmacia")

LIDERES = [
    {"setor_id": "diretoria", "participante_id": "P_DIR"},
    {"setor_id": "enfermagem", "participante_id": "P_GER"},
    {"setor_id": "posto1", "participante_id": "P_POSTO"},
    {"setor_id": "farmacia", "participante_id": "P_FARM"},
]


def _cenario() -> _Supabase:
    sb = _Supabase([dict(p) for p in (GERENTE, CHEFE_POSTO, TECNICA, DIRETOR, FARMACEUTICA, SEM_SETOR)])
    sb.tabelas["setores"] = [dict(s) for s in SETORES]
    sb.tabelas["setor_lideres"] = [dict(linha) for linha in LIDERES]
    return sb


def _app(sb: _Supabase, logado_como: dict) -> TestClient:
    app = FastAPI()
    app.state.limiter = limiter
    app.include_router(minha_equipe_router.router, prefix="/api")
    app.include_router(participantes_router.router, prefix="/api")
    app.dependency_overrides[get_supabase_client] = lambda: sb

    async def _fake_user() -> dict:
        return {"id": logado_como["auth_user_id"], "email": logado_como["email"], "metadata": {}}

    app.dependency_overrides[get_current_user] = _fake_user
    return TestClient(app)


def _minha_equipe(logado_como: dict, sb: _Supabase | None = None):
    return _app(sb or _cenario(), logado_como).get("/api/minha-equipe")


def _setor(corpo: dict, setor_id: str) -> dict:
    return next(s for s in corpo["setores"] if s["id"] == setor_id)


def test_lider_ve_os_setores_sob_ele_dois_niveis_abaixo():
    resposta = _minha_equipe(GERENTE)

    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert [s["nome"] for s in corpo["setores"]] == ["Gerência de Enfermagem", "Posto 1", "Leito A"]
    assert [p["nome_completo"] for p in _setor(corpo, "leitoA")["pessoas"]] == ["Técnica do Leito"]
    assert _setor(corpo, "leitoA")["pessoas"][0]["cargo"] == "Técnica de enfermagem"
    assert [(lider["nome_completo"], lider["cargo"]) for lider in _setor(corpo, "posto1")["lideres"]] == [
        ("Chefe do Posto", "Supervisora")
    ]


def test_nenhum_setor_acima_ou_ao_lado_aparece():
    corpo = _minha_equipe(GERENTE).json()

    ids = {s["id"] for s in corpo["setores"]}
    assert ids == {"enfermagem", "posto1", "leitoA"}
    texto = str(corpo)
    for de_fora in ("diretoria", "Diretoria", "farmacia", "Farmácia", "Diretor Geral", "Farmacêutica"):
        assert de_fora not in texto
    # O Setor do topo da Equipe não diz a quem responde: isso é o Setor de cima.
    assert _setor(corpo, "enfermagem")["responde_a_id"] is None
    assert _setor(corpo, "leitoA")["responde_a_id"] == "posto1"


def test_a_resposta_nao_traz_role_nem_a_marca_nem_o_perfil_de_cadastro():
    resposta = _minha_equipe(GERENTE)

    assert resposta.status_code == 200, resposta.text
    assert "Técnica do Leito" in resposta.text, "a resposta veio vazia e o teste não provaria nada"
    for campo in ("role", "gerente", "ve_hospital_inteiro", "perfil_cadastro", "dp_rh"):
        assert campo not in resposta.text


def test_quem_nao_lidera_setor_liberado_recebe_403():
    # Lidera o Posto 1, que não tem a visão liberada.
    assert _minha_equipe(CHEFE_POSTO).status_code == 403
    # Não lidera Setor nenhum.
    assert _minha_equipe(SEM_SETOR).status_code == 403


def test_desligado_recebe_403_mesmo_liderando():
    desligado = {**GERENTE, "ativo": False}
    sb = _cenario()
    sb.tabelas["participantes"] = [desligado if p["id"] == GERENTE["id"] else p for p in sb.tabelas["participantes"]]

    assert _minha_equipe(desligado, sb).status_code == 403


def test_pessoa_desligada_nao_aparece_na_equipe():
    sb = _cenario()
    for p in sb.tabelas["participantes"]:
        if p["id"] == TECNICA["id"]:
            p["ativo"] = False

    corpo = _app(sb, GERENTE).get("/api/minha-equipe").json()

    assert _setor(corpo, "leitoA")["pessoas"] == []


def test_o_menu_mostra_a_entrada_so_para_quem_lidera_setor_liberado():
    assert _app(_cenario(), GERENTE).get("/api/participantes/me").json()["ve_minha_equipe"] is True
    assert _app(_cenario(), CHEFE_POSTO).get("/api/participantes/me").json()["ve_minha_equipe"] is False
    assert _app(_cenario(), SEM_SETOR).get("/api/participantes/me").json()["ve_minha_equipe"] is False
