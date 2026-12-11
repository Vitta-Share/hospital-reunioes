"""A aba Organograma do Super admin (issue #2607, PRD #1910, ADR 0126).

As rotas `/admin/organograma/*` mantêm a árvore de Setores, os Líderes do
Setor, a visão liberada e a marca do hospital inteiro, e gravam cada mudança
no `organograma_registro`. O banco é o em memória da casa; a pessoa logada
passa pelo `require_super_admin` de verdade.
"""

from __future__ import annotations

import os
import sys

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(__file__))

from banco_em_memoria import Banco  # noqa: E402

from app.dependencies import get_current_user, get_supabase_client  # noqa: E402
from app.routers.admin import organograma as organograma_router  # noqa: E402

ADMIN = {
    "id": "ADM",
    "auth_user_id": "auth-adm",
    "email": "adm@hsm.test",
    "nome_completo": "Ana Admin",
    "cargo": "Diretora",
    "access_profile": "super_admin",
    "ativo": True,
    "is_externo": False,
}
FACILITADOR = {
    **ADMIN,
    "id": "FAC",
    "auth_user_id": "auth-fac",
    "email": "fac@hsm.test",
    "nome_completo": "Fabio Facilitador",
    "access_profile": "facilitador",
}
BRUNO = {
    "id": "P1",
    "nome_completo": "Bruno Reis",
    "cargo": "Enfermeiro chefe",
    "role": "colaborador",
    "ativo": True,
    "is_externo": False,
    "setor": "Enfermagem",
    "setor_id": "enf",
}
EXTERNO = {
    "id": "EX1",
    "nome_completo": "Carla de Fora",
    "cargo": "Consultora",
    "ativo": True,
    "is_externo": True,
    "setor": None,
    "setor_id": None,
}

# Diretoria > Enfermagem > Posto 1 ; Farmácia solta
SETORES = [
    {"id": "dir", "nome": "Diretoria", "ativo": True, "responde_a_id": None, "visao_liberada": False},
    {"id": "enf", "nome": "Enfermagem", "ativo": True, "responde_a_id": "dir", "visao_liberada": False},
    {"id": "posto", "nome": "Posto 1", "ativo": True, "responde_a_id": "enf", "visao_liberada": False},
    {"id": "farm", "nome": "Farmácia", "ativo": True, "responde_a_id": None, "visao_liberada": False},
]


def _banco() -> Banco:
    return Banco(
        {
            "participantes": [dict(ADMIN), dict(FACILITADOR), dict(BRUNO), dict(EXTERNO)],
            "setores": [dict(s) for s in SETORES],
            "setor_lideres": [],
            "organograma_registro": [],
            "reunioes": [{"id_reuniao": "R1", "setor": "Enfermagem", "setor_id": "enf"}],
            "ouvidoria_setor_responsaveis": [
                {"id": "o1", "setor": "Enfermagem", "papel": "titular", "nome": "Bruno", "email": "b@x"},
                {"id": "o2", "setor": "Farmácia", "papel": "titular", "nome": "Fulana", "email": "f@x"},
            ],
            "ouvidoria_pontos_de_escuta": [{"id": "pe1", "setor": "Enfermagem"}],
        },
        imutaveis=("organograma_registro",),
    )


def _cliente(pessoa: dict, banco: Banco) -> TestClient:
    app = FastAPI()
    app.include_router(organograma_router.router, prefix="/api")

    async def _usuario():
        return {"id": pessoa["auth_user_id"], "email": pessoa["email"], "metadata": {}}

    app.dependency_overrides[get_current_user] = _usuario
    app.dependency_overrides[get_supabase_client] = lambda: banco
    return TestClient(app)


@pytest.fixture
def banco() -> Banco:
    return _banco()


@pytest.fixture
def admin(banco) -> TestClient:
    return _cliente(ADMIN, banco)


def _registro(banco: Banco) -> list[dict]:
    return banco.tabelas["organograma_registro"]


def _setor(banco: Banco, setor_id: str) -> dict:
    return next(s for s in banco.tabelas["setores"] if s["id"] == setor_id)


ROTAS = [
    ("get", "/api/admin/organograma", None),
    ("get", "/api/admin/organograma/registro", None),
    ("get", "/api/admin/organograma/pessoas", None),
    ("post", "/api/admin/organograma/setores", {"nome": "Novo"}),
    ("patch", "/api/admin/organograma/setores/enf", {"nome": "Enfermagem Geral"}),
    ("put", "/api/admin/organograma/setores/enf/responde-a", {"responde_a_id": None}),
    ("post", "/api/admin/organograma/setores/farm/desativar", None),
    ("post", "/api/admin/organograma/setores/enf/lideres", {"participante_id": "P1"}),
    ("delete", "/api/admin/organograma/setores/enf/lideres/P1", None),
    ("put", "/api/admin/organograma/setores/enf/visao", {"liberada": True, "com_os_de_baixo": False}),
    ("put", "/api/admin/organograma/pessoas/P1/marca", {"ve_hospital_inteiro": True}),
    ("post", "/api/admin/organograma/importacao/previa", None),
    ("post", "/api/admin/organograma/importacao/gravar", None),
    ("get", "/api/admin/organograma/exportar", None),
    ("get", "/api/admin/organograma/pessoas/P1/ver-como", None),
]


class TestSoSuperAdmin:
    @pytest.mark.parametrize(("metodo", "rota", "corpo"), ROTAS)
    def test_quem_nao_e_super_admin_recebe_403_e_nada_muda(self, banco, metodo, rota, corpo):
        antes = {nome: [dict(linha) for linha in linhas] for nome, linhas in banco.tabelas.items()}
        cliente = _cliente(FACILITADOR, banco)

        resposta = cliente.request(metodo.upper(), rota, **({"json": corpo} if corpo is not None else {}))

        assert resposta.status_code == 403, resposta.text
        assert banco.tabelas == antes

    def test_toda_rota_do_router_esta_na_lista(self):
        for rota in organograma_router.router.routes:
            for metodo in rota.methods:
                casadas = [
                    r for m, r, _ in ROTAS if m == metodo.lower() and rota.path_regex.match(r.removeprefix("/api"))
                ]
                assert casadas, f"{metodo} {rota.path} sem teste de 403"


class TestArvore:
    def test_a_arvore_traz_os_setores_os_lideres_e_os_soltos(self, banco, admin):
        banco.tabelas["setor_lideres"].append({"setor_id": "enf", "participante_id": "P1"})

        corpo = admin.get("/api/admin/organograma").json()

        por_id = {s["id"]: s for s in corpo["setores"]}
        assert por_id["enf"]["lideres"] == [{"id": "P1", "nome_completo": "Bruno Reis", "cargo": "Enfermeiro chefe"}]
        assert por_id["enf"]["no_organograma"] is True
        assert por_id["farm"]["no_organograma"] is False
        assert por_id["enf"]["pessoas_lotadas"] == 1
        assert "role" not in admin.get("/api/admin/organograma").text

    def test_a_busca_de_pessoas_traz_so_internos_ativos_com_cargo_e_sem_role(self, admin):
        corpo = admin.get("/api/admin/organograma/pessoas", params={"q": "r"}).json()

        ids = {p["id"] for p in corpo}
        assert "P1" in ids
        assert "EX1" not in ids
        assert all("role" not in p for p in corpo)


class TestMudancasGravamNoRegistro:
    def test_criar_setor_grava_e_registra(self, banco, admin):
        resposta = admin.post("/api/admin/organograma/setores", json={"nome": "Lavanderia", "responde_a_id": "dir"})

        assert resposta.status_code == 201, resposta.text
        novo = resposta.json()
        assert _setor(banco, novo["id"])["responde_a_id"] == "dir"
        [linha] = _registro(banco)
        assert linha["tipo"] == "setor_criado"
        assert linha["autor_id"] == "ADM"
        assert linha["antes"] is None
        assert linha["depois"]["nome"] == "Lavanderia"

    def test_criar_com_nome_repetido_e_recusado(self, admin):
        resposta = admin.post("/api/admin/organograma/setores", json={"nome": "farmácia"})

        assert resposta.status_code == 409

    def test_mover_grava_e_registra_antes_e_depois(self, banco, admin):
        resposta = admin.put("/api/admin/organograma/setores/farm/responde-a", json={"responde_a_id": "dir"})

        assert resposta.status_code == 200, resposta.text
        assert _setor(banco, "farm")["responde_a_id"] == "dir"
        [linha] = _registro(banco)
        assert (linha["tipo"], linha["alvo"]) == ("setor_movido", "farm")
        assert linha["antes"] == {"responde_a_id": None}
        assert linha["depois"] == {"responde_a_id": "dir"}

    def test_desativar_setor_vazio_grava_e_registra(self, banco, admin):
        resposta = admin.post("/api/admin/organograma/setores/farm/desativar")

        assert resposta.status_code == 200, resposta.text
        assert _setor(banco, "farm")["ativo"] is False
        [linha] = _registro(banco)
        assert linha["tipo"] == "setor_desativado"
        assert linha["antes"] == {"ativo": True}
        assert linha["depois"] == {"ativo": False}

    def test_incluir_e_tirar_lider_gravam_e_registram(self, banco, admin):
        incluir = admin.post("/api/admin/organograma/setores/enf/lideres", json={"participante_id": "P1"})
        assert incluir.status_code == 201, incluir.text
        assert banco.tabelas["setor_lideres"][0]["setor_id"] == "enf"
        assert banco.tabelas["setor_lideres"][0]["participante_id"] == "P1"

        tirar = admin.delete("/api/admin/organograma/setores/enf/lideres/P1")
        assert tirar.status_code == 200, tirar.text
        assert banco.tabelas["setor_lideres"] == []

        assert [(r["tipo"], r["alvo"]) for r in _registro(banco)] == [
            ("lider_incluido", "enf"),
            ("lider_retirado", "enf"),
        ]
        assert _registro(banco)[0]["depois"] == {"participante_id": "P1"}
        assert _registro(banco)[1]["antes"] == {"participante_id": "P1"}

    def test_liberar_a_visao_de_um_setor_so(self, banco, admin):
        resposta = admin.put(
            "/api/admin/organograma/setores/enf/visao", json={"liberada": True, "com_os_de_baixo": False}
        )

        assert resposta.status_code == 200, resposta.text
        assert _setor(banco, "enf")["visao_liberada"] is True
        assert _setor(banco, "posto")["visao_liberada"] is False
        [linha] = _registro(banco)
        assert (linha["tipo"], linha["antes"], linha["depois"]) == (
            "visao_liberada",
            {"visao_liberada": False},
            {"visao_liberada": True},
        )

    def test_marcar_o_hospital_inteiro_grava_e_registra(self, banco, admin):
        resposta = admin.put("/api/admin/organograma/pessoas/P1/marca", json={"ve_hospital_inteiro": True})

        assert resposta.status_code == 200, resposta.text
        bruno = next(p for p in banco.tabelas["participantes"] if p["id"] == "P1")
        assert bruno["ve_hospital_inteiro"] is True
        [linha] = _registro(banco)
        assert (linha["tipo"], linha["alvo"]) == ("marca_hospital_inteiro", "P1")
        assert linha["antes"] == {"ve_hospital_inteiro": False}
        assert linha["depois"] == {"ve_hospital_inteiro": True}

    def test_o_registro_vem_do_mais_novo_para_o_mais_antigo_com_o_autor(self, banco, admin):
        banco.tabelas["organograma_registro"] += [
            {
                "id": 1,
                "autor_id": "ADM",
                "created_at": "2026-12-01T10:00:00Z",
                "tipo": "setor_criado",
                "alvo": "farm",
                "antes": None,
                "depois": {"nome": "Farmácia"},
            },
            {
                "id": 2,
                "autor_id": "ADM",
                "created_at": "2026-12-02T10:00:00Z",
                "tipo": "setor_movido",
                "alvo": "farm",
                "antes": {"responde_a_id": None},
                "depois": {"responde_a_id": "dir"},
            },
        ]

        corpo = admin.get("/api/admin/organograma/registro").json()

        assert [r["id"] for r in corpo] == [2, 1]
        assert corpo[0]["autor_nome"] == "Ana Admin"
        assert corpo[0]["alvo_nome"] == "Farmácia"
        assert corpo[0]["created_at"] == "2026-12-02T10:00:00Z"
        assert corpo[0]["nomes"] == {"dir": "Diretoria"}


class TestRecusas:
    def test_mover_que_fecha_circulo_e_recusado_com_motivo(self, banco, admin):
        resposta = admin.put("/api/admin/organograma/setores/dir/responde-a", json={"responde_a_id": "posto"})

        assert resposta.status_code == 422
        assert resposta.json()["detail"] == "Este Setor não pode responder a um Setor que está abaixo dele."
        assert _setor(banco, "dir")["responde_a_id"] is None
        assert _registro(banco) == []

    def test_desativar_com_filho_ativo_e_recusado(self, banco, admin):
        resposta = admin.post("/api/admin/organograma/setores/dir/desativar")

        assert resposta.status_code == 422
        assert "Setor ativo abaixo" in resposta.json()["detail"]
        assert _setor(banco, "dir")["ativo"] is True
        assert _registro(banco) == []

    def test_desativar_com_pessoa_lotada_e_recusado(self, banco, admin):
        resposta = admin.post("/api/admin/organograma/setores/posto/desativar")
        assert resposta.status_code == 200  # o Posto está vazio

        resposta = admin.post("/api/admin/organograma/setores/enf/desativar")

        assert resposta.status_code == 422
        assert resposta.json()["detail"] == "Este Setor tem 1 pessoa lotada. Troque o Setor delas antes de desativar."
        assert _setor(banco, "enf")["ativo"] is True

    def test_lider_externo_e_recusado(self, banco, admin):
        resposta = admin.post("/api/admin/organograma/setores/enf/lideres", json={"participante_id": "EX1"})

        assert resposta.status_code == 422
        assert "interno" in resposta.json()["detail"]
        assert banco.tabelas["setor_lideres"] == []
        assert _registro(banco) == []

    def test_lider_desconhecido_e_recusado(self, banco, admin):
        resposta = admin.post("/api/admin/organograma/setores/enf/lideres", json={"participante_id": "NINGUEM"})

        assert resposta.status_code == 422
        assert banco.tabelas["setor_lideres"] == []


class TestRenomear:
    def test_renomear_mantem_casando_ouvidoria_pessoas_e_reunioes(self, banco, admin):
        resposta = admin.patch("/api/admin/organograma/setores/enf", json={"nome": "Enfermagem Geral"})

        assert resposta.status_code == 200, resposta.text
        assert _setor(banco, "enf")["nome"] == "Enfermagem Geral"
        bruno = next(p for p in banco.tabelas["participantes"] if p["id"] == "P1")
        assert bruno["setor"] == "Enfermagem Geral"
        assert banco.tabelas["reunioes"][0]["setor"] == "Enfermagem Geral"
        ouvidoria = {o["id"]: o["setor"] for o in banco.tabelas["ouvidoria_setor_responsaveis"]}
        assert ouvidoria == {"o1": "Enfermagem Geral", "o2": "Farmácia"}
        # O ponto de escuta fica com o texto congelado.
        assert banco.tabelas["ouvidoria_pontos_de_escuta"][0]["setor"] == "Enfermagem"
        [linha] = _registro(banco)
        assert (linha["tipo"], linha["antes"], linha["depois"]) == (
            "setor_renomeado",
            {"nome": "Enfermagem"},
            {"nome": "Enfermagem Geral"},
        )

    def test_renomear_leva_os_casos_da_ouvidoria_junto_com_os_responsaveis(self, banco, admin):
        banco.tabelas["ouvidoria_protocolos"] = [
            {"id": "c1", "setor": "Enfermagem", "status": "aberto"},
            {"id": "c2", "setor": "Enfermagem", "status": "encerrado"},
            {"id": "c3", "setor": "Farmácia", "status": "aberto"},
        ]

        resposta = admin.patch("/api/admin/organograma/setores/enf", json={"nome": "Enfermagem Geral"})

        assert resposta.status_code == 200, resposta.text
        casos = {c["id"]: c["setor"] for c in banco.tabelas["ouvidoria_protocolos"]}
        assert casos == {"c1": "Enfermagem Geral", "c2": "Enfermagem Geral", "c3": "Farmácia"}
        # O caso aberto continua achando quem responde pelo Setor.
        responsaveis = {o["setor"] for o in banco.tabelas["ouvidoria_setor_responsaveis"]}
        assert casos["c1"] in responsaveis

    def test_renomear_para_nome_de_outro_setor_e_recusado(self, banco, admin):
        resposta = admin.patch("/api/admin/organograma/setores/enf", json={"nome": "Farmácia"})

        assert resposta.status_code == 409
        assert _setor(banco, "enf")["nome"] == "Enfermagem"
        assert _registro(banco) == []


class TestLiberarEstaEAsDeBaixo:
    def test_liga_a_visao_em_toda_a_subarvore_e_registra_cada_setor(self, banco, admin):
        resposta = admin.put(
            "/api/admin/organograma/setores/dir/visao", json={"liberada": True, "com_os_de_baixo": True}
        )

        assert resposta.status_code == 200, resposta.text
        assert {s["id"]: s["visao_liberada"] for s in banco.tabelas["setores"]} == {
            "dir": True,
            "enf": True,
            "posto": True,
            "farm": False,
        }
        assert sorted(r["alvo"] for r in _registro(banco)) == ["dir", "enf", "posto"]
        assert all(r["tipo"] == "visao_liberada" for r in _registro(banco))
