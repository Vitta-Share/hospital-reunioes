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
    "super_admin": _pessoa(
        "super",
        access_profile="super_admin",
        is_super_admin=True,
        role="coordenador",
    ),
    "secretaria": _pessoa("secretaria", access_profile="secretaria"),
    "facilitador": _pessoa(
        "facilitador",
        access_profile="regular",
        role="gerente",
    ),
    "coordenador_pop": _pessoa("pop", perfil_pop="coordenador"),
    "ouvidor": _pessoa(
        "ouvidor",
        access_profile="regular",
        perfil_ouvidoria="ouvidor",
    ),
    "responsavel_do_setor": _pessoa("resp", access_profile="regular"),
    "faturista": _pessoa("faturista", perfil_contas_medicas="faturista"),
    "membro_do_nucleo": _pessoa("nsp", access_profile="regular"),
    "diretor": _pessoa(
        "diretor",
        access_profile="regular",
        role="diretor",
    ),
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


@pytest.mark.parametrize("chave", sorted(set(PESSOAS) - {"super_admin"}))
def test_role_nao_aparece_para_quem_nao_e_super_admin(chave):
    corpo = _acesso(chave)
    assert "role" not in corpo
    assert PESSOAS[chave]["role"] not in str(corpo)
    assert corpo["super_admin"] is False


def test_super_admin_recebe_a_role():
    corpo = _acesso("super_admin")
    assert corpo["super_admin"] is True
    assert corpo["role"] == "coordenador"


def test_pessoa_desligada_recebe_403():
    banco = _banco()
    desligado = _pessoa(
        "fora",
        access_profile="super_admin",
        ativo=False,
    )
    banco.gravar("participantes", desligado)
    assert _cliente(banco, "fora").get("/api/acesso").status_code == 403


# --- Paridade com cada guard.ts e cada require_* ---


def _passa(gate, pid: str, banco: Banco):
    """Roda o gate como o FastAPI roda; devolve o que ele devolveu, ou None
    quando recusa. Cada chamada tem o seu contexto, sem o cache de outra."""

    async def rodar():
        try:
            return await gate(current_user=_usuario(pid), supabase=banco)
        except HTTPException:
            return None

    return asyncio.run(rodar())


def _perfis_do_painel_no_front() -> list[str]:
    """A lista que o `guard.ts` do painel da Ouvidoria usa, lida do arquivo."""
    texto = (FRONTEND / "ouvidoria" / "painel.ts").read_text(encoding="utf-8")
    achado = re.search(r"PERFIS_DO_PAINEL[^=]*=\s*\[([^\]]*)\]", texto)
    assert achado, "PERFIS_DO_PAINEL sumiu de lib/ouvidoria/painel.ts"
    return re.findall(r'"(\w+)"', achado.group(1))


def _super_admin_no_front(me: dict) -> bool:
    """O `isSuperAdmin` de `lib/auth.ts`, que o guard da Central usa."""
    if me.get("access_profile"):
        return me["access_profile"] == "super_admin"
    return me.get("is_super_admin") is True


@pytest.mark.parametrize("chave", sorted(PESSOAS))
def test_acesso_bate_com_os_guards_e_os_require_de_hoje(chave):
    me = PESSOAS[chave]
    pid = me["id"]
    banco = _banco()
    modulos = _acesso(chave)["modulos"]

    assert modulos["reunioes"]["entra"] == (_passa(require_participante_reunioes, pid, banco) is not None)

    # lib/pops/guard.ts: entra quem tem perfil_pop.
    assert modulos["pops"]["entra"] == bool(me["perfil_pop"])

    fila = _passa(require_acesso_painel, pid, banco)
    assert modulos["ouvidoria"]["entra"] == (fila is not None)
    if fila is not None:
        assert modulos["ouvidoria"]["papel"] == fila["papel_na_ouvidoria"].papel
        assert modulos["ouvidoria"]["setores"] == sorted(fila["papel_na_ouvidoria"].setores)
    # lib/ouvidoria/guard.ts (o painel) e o require_perfil_ouvidoria (o Dossiê).
    assert modulos["ouvidoria"]["painel"] == (me["perfil_ouvidoria"] in _perfis_do_painel_no_front())
    assert modulos["ouvidoria"]["painel"] == (_passa(require_perfil_ouvidoria, pid, banco) is not None)

    cm = _passa(require_permissao_cm(), pid, banco)
    assert modulos["contas_medicas"]["entra"] == (cm is not None)
    assert modulos["contas_medicas"]["permissoes"] == (cm["permissoes_cm"] if cm else [])

    nsp = _passa(require_recurso_nsp("ver_modulo"), pid, banco)
    assert modulos["nucleo"]["entra"] == (nsp is not None)
    if nsp is not None:
        assert modulos["nucleo"]["recursos"] == nsp["recursos_nsp"]

    telas = modulos["canal_de_conduta"]["telas"]
    assert telas["minha_vez"] == (_passa(portao_da_tela_inicial, pid, banco) is not None)
    assert telas["membros"] == (_passa(portao_dos_membros, pid, banco) is not None)
    assert telas["configuracoes"] == (_passa(portao_da_coordenacao, pid, banco) is not None)
    assert telas["recomendacoes"] == (_passa(portao_da_direcao, pid, banco) is not None)
    # requireGuiaDoRitoAccess: a tela inicial ou a tela Membros.
    assert telas["guia_do_rito"] == (telas["minha_vez"] or telas["membros"])

    central = _passa(require_super_admin, pid, banco) is not None
    assert modulos["central_de_comando"]["entra"] == central == _super_admin_no_front(me)


def test_cada_modulo_abre_e_fecha_para_algum_perfil_de_teste():
    """Sem isto a paridade poderia passar com todo mundo do mesmo lado."""
    respostas = [_acesso(chave)["modulos"] for chave in PESSOAS]
    for modulo in respostas[0]:
        assert {r[modulo]["entra"] for r in respostas} == {True, False}, modulo
    for tela in respostas[0]["canal_de_conduta"]["telas"]:
        assert {r["canal_de_conduta"]["telas"][tela] for r in respostas} == {True, False}, tela


@pytest.mark.parametrize(
    ("guard", "trechos"),
    [
        ("pops/guard.ts", ["/participantes/me", "!me.perfil_pop"]),
        ("ouvidoria/guard.ts", ["/participantes/me", "PERFIS_DO_PAINEL.includes"]),
        ("central-de-comando/guard.ts", ["/participantes/me", "isSuperAdmin(me)"]),
        ("contas-medicas/guard.ts", ["/contas-medicas/me"]),
        ("seguranca-do-paciente/guard.ts", ["/nsp/inicio"]),
        (
            "conduta/guard.ts",
            [
                '"/comite-de-conduta/minha-vez"',
                '"/comite-de-conduta/membros"',
                '"/comite-de-conduta/configuracoes"',
                '"/comite-de-conduta/direcao/recomendacoes"',
                'perguntarAoPortao("/comite-de-conduta/minha-vez", "/comite-de-conduta/membros")',
            ],
        ),
    ],
)
def test_os_guards_seguem_perguntando_o_que_a_paridade_confere(guard, trechos):
    """Se um guard.ts trocar de pergunta, a paridade acima deixa de valer."""
    texto = (FRONTEND / guard).read_text(encoding="utf-8")
    for trecho in trechos:
        assert trecho in texto, f"{guard} não tem mais {trecho}"


def test_as_rotas_que_os_guards_perguntam_dependem_dos_gates_da_paridade():
    from app.routers import conduta_comite, conduta_direcao, conduta_membros, seguranca_do_paciente

    esperado = {
        "/comite-de-conduta/minha-vez": portao_da_tela_inicial,
        "/comite-de-conduta/membros": portao_dos_membros,
        "/comite-de-conduta/configuracoes": portao_da_coordenacao,
        "/comite-de-conduta/direcao/recomendacoes": portao_da_direcao,
    }
    gates = {}
    for modulo in (conduta_comite, conduta_direcao, conduta_membros, seguranca_do_paciente):
        for rota in modulo.router.routes:
            if "GET" in rota.methods and rota.path in (*esperado, "/nsp/inicio"):
                gates[rota.path] = [d.call for d in rota.dependant.dependencies]
    for caminho, gate in esperado.items():
        assert gate in gates[caminho], caminho
    assert any(getattr(c, "recursos_do_gate", None) == ("ver_modulo",) for c in gates["/nsp/inicio"])
