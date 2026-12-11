"""Importar e exportar o Organograma pela aba (issue #2235, PRD #1910, ADR 0126).

A prévia não grava nada; o Gravar passa pela validação do módulo
`organograma` e registra cada mudança no `organograma_registro`. A planilha é
fictícia, montada no teste, e o banco é o em memória da casa.
"""

from __future__ import annotations

import json
import os
import sys

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(__file__))

from banco_em_memoria import Banco  # noqa: E402
from test_organograma_planilha import montar_xlsx  # noqa: E402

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
    "setor": None,
    "setor_id": None,
}


def _pessoa(pid: str, nome: str, setor_id: str | None, setor: str | None, **extra) -> dict:
    return {
        "id": pid,
        "nome_completo": nome,
        "cargo": "Cargo",
        "ativo": True,
        "is_externo": False,
        "setor_id": setor_id,
        "setor": setor,
        **extra,
    }


SETORES = [
    {"id": "dir", "nome": "Diretoria Geral", "ativo": True, "responde_a_id": None, "visao_liberada": False},
    {"id": "enf", "nome": "Enfermagem", "ativo": True, "responde_a_id": None, "visao_liberada": False},
    {"id": "posto", "nome": "Posto 1", "ativo": True, "responde_a_id": None, "visao_liberada": False},
    {"id": "farm", "nome": "Farmácia", "ativo": True, "responde_a_id": None, "visao_liberada": False},
    {"id": "lav", "nome": "Lavanderia", "ativo": True, "responde_a_id": None, "visao_liberada": False},
]

# Diretoria Geral > Enfermagem > Posto de Enfermagem 1 ; Diretoria Geral > Farmácia
UNIDADES = [
    ("RAIZ", "DIRETORIA GERAL", "Ana Admin e Pessoa Fantasma", None),
    ("ENF", "Enfermagem", "Bruno Reis, Caio Melo", "RAIZ"),
    ("POSTO", "Posto de Enfermagem 1", "Caio Melo", "ENF"),
    ("FARM", "FARMACIA", "", "RAIZ"),
]
PESSOAS = [
    ("Bruno Reis", "ENF"),
    ("Caio Melo", "POSTO"),
    ("Dora Dias", "FARM"),
    ("Zé Ninguém", "FARM"),
]


def _banco() -> Banco:
    return Banco(
        {
            "participantes": [
                dict(ADMIN),
                _pessoa("P1", "Bruno Reis", "enf", "Enfermagem"),
                _pessoa("P2", "Caio Melo", "enf", "Enfermagem"),
                _pessoa("P3", "Dora Días", None, None),
                _pessoa("EX1", "Carla de Fora", None, None, is_externo=True),
            ],
            "setores": [dict(s) for s in SETORES],
            "setor_lideres": [],
            "organograma_registro": [],
            "reunioes": [],
            "ouvidoria_setor_responsaveis": [],
            "ouvidoria_protocolos": [],
        },
        imutaveis=("organograma_registro",),
    )


def _cliente(banco: Banco) -> TestClient:
    app = FastAPI()
    app.include_router(organograma_router.router, prefix="/api")

    async def _usuario():
        return {"id": ADMIN["auth_user_id"], "email": ADMIN["email"], "metadata": {}}

    app.dependency_overrides[get_current_user] = _usuario
    app.dependency_overrides[get_supabase_client] = lambda: banco
    return TestClient(app)


@pytest.fixture
def banco() -> Banco:
    return _banco()


@pytest.fixture
def admin(banco) -> TestClient:
    return _cliente(banco)


def _foto(banco: Banco) -> dict:
    return {nome: [dict(linha) for linha in linhas] for nome, linhas in banco.tabelas.items()}


def _arquivo(conteudo: bytes) -> dict:
    tipo = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    return {"arquivo": ("organograma.xlsx", conteudo, tipo)}


def _previa(admin: TestClient, conteudo: bytes):
    return admin.post("/api/admin/organograma/importacao/previa", files=_arquivo(conteudo))


def _gravar(admin: TestClient, conteudo: bytes, escolhas: dict):
    return admin.post(
        "/api/admin/organograma/importacao/gravar",
        files=_arquivo(conteudo),
        data={"escolhas": json.dumps(escolhas)},
    )


PLANILHA = montar_xlsx(UNIDADES, PESSOAS)
# O Posto de Enfermagem 1 não casa sozinho: quem importa escolhe criar.
ESCOLHAS = {"casar": {"POSTO": None}, "visao": {}}


def _setor_por_nome(banco: Banco, nome: str) -> dict:
    return next(s for s in banco.tabelas["setores"] if s["nome"] == nome)


class TestPrevia:
    def test_a_previa_nao_muda_nada_no_banco(self, banco, admin):
        antes = _foto(banco)

        resposta = _previa(admin, PLANILHA)

        assert resposta.status_code == 200, resposta.text
        assert banco.tabelas == antes

    def test_a_previa_mostra_casadas_sugestoes_lideres_trocas_e_sem_casamento(self, admin):
        corpo = _previa(admin, PLANILHA).json()

        unidades = {u["chave"]: u for u in corpo["unidades"]}
        # Casa sem acento e sem maiúscula, com o id e o nome do app.
        assert (unidades["RAIZ"]["setor_id"], unidades["RAIZ"]["setor_nome"]) == ("dir", "Diretoria Geral")
        assert (unidades["FARM"]["setor_id"], unidades["FARM"]["setor_nome"]) == ("farm", "Farmácia")
        assert unidades["POSTO"]["setor_id"] is None
        assert {"id": "posto", "nome": "Posto 1"} in unidades["POSTO"]["sugestoes"]
        assert unidades["RAIZ"]["lideres_sem_cadastro"] == ["Pessoa Fantasma"]
        assert [lider["id"] for lider in unidades["RAIZ"]["lideres"]] == ["ADM"]
        assert sorted(lider["id"] for lider in unidades["ENF"]["lideres"]) == ["P1", "P2"]
        # Visão marcada pelo começo do nome (Presidência, Diretoria, Gerência).
        assert unidades["RAIZ"]["visao_liberada"] is True
        assert unidades["ENF"]["visao_liberada"] is False

        trocas = {t["participante_id"]: t for t in corpo["trocas"]}
        assert set(trocas) == {"P2", "P3"}
        assert (trocas["P2"]["de"], trocas["P2"]["para"]) == ("Enfermagem", "Posto de Enfermagem 1")
        assert (trocas["P3"]["de"], trocas["P3"]["para"]) == (None, "Farmácia")
        assert corpo["pessoas_sem_casamento"] == ["Zé Ninguém"]
        # O Posto 1 só sai daqui se quem importa casar com ele.
        assert corpo["setores_fora"] == [{"id": "lav", "nome": "Lavanderia"}, {"id": "posto", "nome": "Posto 1"}]

    def test_arquivo_ruim_volta_com_o_motivo(self, banco, admin):
        resposta = _previa(admin, b"nada")

        assert resposta.status_code == 422
        assert "xlsx" in resposta.json()["detail"]


class TestGravar:
    def test_gravar_aplica_a_planilha_e_registra_cada_mudanca(self, banco, admin):
        resposta = _gravar(admin, PLANILHA, ESCOLHAS)

        assert resposta.status_code == 200, resposta.text
        posto_novo = _setor_por_nome(banco, "Posto de Enfermagem 1")
        assert _setor_por_nome(banco, "Enfermagem")["responde_a_id"] == "dir"
        assert _setor_por_nome(banco, "Farmácia")["responde_a_id"] == "dir"
        assert posto_novo["responde_a_id"] == "enf"
        assert _setor_por_nome(banco, "Diretoria Geral")["visao_liberada"] is True
        lideres = {(linha["setor_id"], linha["participante_id"]) for linha in banco.tabelas["setor_lideres"]}
        assert lideres == {("dir", "ADM"), ("enf", "P1"), ("enf", "P2"), (posto_novo["id"], "P2")}
        pessoas = {p["id"]: p for p in banco.tabelas["participantes"]}
        assert (pessoas["P2"]["setor_id"], pessoas["P2"]["setor"]) == (posto_novo["id"], "Posto de Enfermagem 1")
        assert (pessoas["P3"]["setor_id"], pessoas["P3"]["setor"]) == ("farm", "Farmácia")

        tipos = sorted(linha["tipo"] for linha in banco.tabelas["organograma_registro"])
        assert tipos == sorted(
            ["setor_criado"]
            + ["setor_movido"] * 2
            + ["lider_incluido"] * 4
            + ["visao_liberada"]
            + ["setor_da_pessoa"] * 2
        )
        assert all(linha["autor_id"] == "ADM" for linha in banco.tabelas["organograma_registro"])
        troca = next(
            linha
            for linha in banco.tabelas["organograma_registro"]
            if linha["tipo"] == "setor_da_pessoa" and linha["alvo"] == "P2"
        )
        assert troca["antes"] == {"setor": "Enfermagem", "setor_id": "enf"}
        assert troca["depois"] == {
            "setor": "Posto de Enfermagem 1",
            "setor_id": posto_novo["id"],
            "origem": "importacao",
        }

    def test_nenhum_setor_existente_e_renomeado_nem_desativado(self, banco, admin):
        _gravar(admin, PLANILHA, ESCOLHAS)

        for original in SETORES:
            setor = next(s for s in banco.tabelas["setores"] if s["id"] == original["id"])
            assert (setor["nome"], setor["ativo"]) == (original["nome"], True)

    def test_casar_com_um_setor_sugerido_usa_o_setor_do_app(self, banco, admin):
        resposta = _gravar(admin, PLANILHA, {"casar": {"POSTO": "posto"}, "visao": {}})

        assert resposta.status_code == 200, resposta.text
        assert len(banco.tabelas["setores"]) == len(SETORES)
        assert _setor_por_nome(banco, "Posto 1")["responde_a_id"] == "enf"

    def test_unidade_sem_escolha_de_casar_ou_criar_e_recusada_sem_gravar(self, banco, admin):
        antes = _foto(banco)

        resposta = _gravar(admin, PLANILHA, {"casar": {}, "visao": {}})

        assert resposta.status_code == 422
        assert "Posto de Enfermagem 1" in resposta.json()["detail"]
        assert banco.tabelas == antes

    def test_planilha_com_circulo_e_recusada_sem_gravar(self, banco, admin):
        circulo = montar_xlsx([("A", "Enfermagem", "", "B"), ("B", "Farmácia", "", "A")], [])
        antes = _foto(banco)

        resposta = _gravar(admin, circulo, {"casar": {}, "visao": {}})

        assert resposta.status_code == 422
        assert banco.tabelas == antes

    def test_a_visao_desmarcada_na_previa_vale(self, banco, admin):
        _gravar(admin, PLANILHA, {"casar": {"POSTO": None}, "visao": {"RAIZ": False, "ENF": True}})

        assert _setor_por_nome(banco, "Diretoria Geral")["visao_liberada"] is False
        assert _setor_por_nome(banco, "Enfermagem")["visao_liberada"] is True

    def test_importar_duas_vezes_nao_muda_nada_na_segunda(self, banco, admin):
        _gravar(admin, PLANILHA, ESCOLHAS)
        antes = _foto(banco)

        # Na segunda, o Posto já casa pelo nome e a prévia não pede escolha.
        segunda = _previa(admin, PLANILHA).json()
        assert all(u["setor_id"] for u in segunda["unidades"])
        assert segunda["trocas"] == []
        visao = {u["chave"]: u["visao_liberada"] for u in segunda["unidades"]}
        resposta = _gravar(admin, PLANILHA, {"casar": {}, "visao": visao})

        assert resposta.status_code == 200, resposta.text
        assert banco.tabelas == antes

    def test_pessoa_em_duas_unidades_fica_sem_troca_e_a_segunda_importacao_nao_muda_nada(self, banco, admin):
        # Dora Dias tem dois vínculos: uma linha na Farmácia e outra no Posto.
        repetida = montar_xlsx(UNIDADES, [*PESSOAS, ("Dora Dias", "POSTO")])

        previa = _previa(admin, repetida).json()
        assert previa["pessoas_repetidas"] == ["Dora Días"]
        assert "P3" not in {t["participante_id"] for t in previa["trocas"]}
        assert _gravar(admin, repetida, ESCOLHAS).status_code == 200
        assert next(p for p in banco.tabelas["participantes"] if p["id"] == "P3")["setor_id"] is None
        antes = _foto(banco)

        segunda = _previa(admin, repetida).json()
        assert segunda["trocas"] == []
        visao = {u["chave"]: u["visao_liberada"] for u in segunda["unidades"]}
        resposta = _gravar(admin, repetida, {"casar": {}, "visao": visao})

        assert resposta.status_code == 200, resposta.text
        assert banco.tabelas == antes

    def test_duas_unidades_novas_com_o_mesmo_nome_sao_recusadas_sem_gravar(self, banco, admin):
        mesmo_nome = montar_xlsx(
            [("RAIZ", "Diretoria Geral", "", None), ("A", "Posto Novo", "", "RAIZ"), ("B", "POSTO NOVO", "", "RAIZ")],
            [],
        )
        antes = _foto(banco)

        resposta = _gravar(admin, mesmo_nome, {"casar": {"A": None, "B": None}, "visao": {}})

        assert resposta.status_code == 422
        assert "Posto Novo" in resposta.json()["detail"] or "POSTO NOVO" in resposta.json()["detail"]
        assert banco.tabelas == antes


class TestExportar:
    def test_exportar_e_importar_o_exportado_nao_muda_nada(self, banco, admin):
        _gravar(admin, PLANILHA, {"casar": {"POSTO": None}, "visao": {"RAIZ": False, "ENF": True}})
        antes = _foto(banco)

        exportado = admin.get("/api/admin/organograma/exportar")

        assert exportado.status_code == 200, exportado.text
        assert "spreadsheetml" in exportado.headers["content-type"]
        previa = _previa(admin, exportado.content).json()
        assert previa["trocas"] == []
        visao = {u["chave"]: u["visao_liberada"] for u in previa["unidades"]}
        resposta = _gravar(admin, exportado.content, {"casar": {}, "visao": visao})
        assert resposta.status_code == 200, resposta.text
        assert banco.tabelas == antes
