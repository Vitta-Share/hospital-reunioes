"""Ver como, na aba Organograma (issue #2609, PRD #1910, ADR 0126 decisão 8).

O Super admin escolhe uma pessoa e vê um resumo do que ela enxerga pela
hierarquia, calculado pelos mesmos carregadores das telas. Ninguém entra no
app como a pessoa: a rota não cria token nem sessão.

O organograma do cenário:

    Diretoria (Lara lidera, visão liberada)
      Gerência de Enfermagem
        UTI (Ana)
    Outra Diretoria
      Farmácia (Bruno, Mario, Fabio)

Reuniões: R1 na UTI (Fabio facilita), R2 na Farmácia, N1 na UTI, oculta do
Núcleo. Cada Reunião tem uma Pendência, uma Rotina e uma Definição de
processo; a A003 da R2 é do Bruno com a Ana de co-responsável.
"""

from __future__ import annotations

import os
import sys
from datetime import date
from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(__file__))

from banco_em_memoria import Banco  # noqa: E402

from app import dependencies  # noqa: E402
from app.dependencies import get_current_user, get_supabase_client, require_acesso_reunioes  # noqa: E402
from app.routers import definicoes_processo as definicoes_router  # noqa: E402
from app.routers import pendencias as pendencias_router  # noqa: E402
from app.routers import rotinas as rotinas_router  # noqa: E402
from app.routers.admin import organograma as organograma_router  # noqa: E402
from app.services import rotina_service  # noqa: E402

DIRETORIA, GERENCIA, UTI, OUTRA, FARMACIA = "S-DIR", "S-GER", "S-UTI", "S-OUT", "S-FAR"


def _pessoa(pid: str, nome: str, setor_id: str | None, perfil: str = "regular", marca: bool = False) -> dict:
    return {
        "id": pid,
        "nome_completo": nome,
        "cargo": f"Cargo de {nome}",
        "setor_id": setor_id,
        "access_profile": perfil,
        "ve_hospital_inteiro": marca,
        "ativo": True,
        "is_externo": False,
    }


LARA = _pessoa("L01", "Lara Líder", DIRETORIA)
ANA = _pessoa("A01", "Ana UTI", UTI)
BRUNO = _pessoa("B01", "Bruno Farmácia", FARMACIA)
MARIO = _pessoa("M01", "Mario Marca", FARMACIA, marca=True)
FABIO = _pessoa("F01", "Fabio Facilitador", FARMACIA)
ADMIN = _pessoa("S01", "Sara Admin", None, perfil="super_admin")
SECRETARIA = _pessoa("X01", "Sonia Secretária", None, perfil="secretaria")
PESSOAS = {p["id"]: p for p in (LARA, ANA, BRUNO, MARIO, FABIO, ADMIN, SECRETARIA)}


def _lotacao(banco: Banco) -> dict:
    return {p["id"]: p.get("setor_id") for p in banco.tabelas["participantes"]}


def _pendencias_setor_atual(banco: Banco) -> list[dict]:
    lotacao = _lotacao(banco)
    return [
        {
            "id_acao": p["id_acao"],
            "id_reuniao": p["id_reuniao"],
            "responsavel_setor_id": lotacao.get(p.get("responsavel_id")),
            "co_responsavel_setor_id": lotacao.get(p.get("co_responsavel_id")),
        }
        for p in banco.tabelas["pendencias"]
    ]


def _rotinas_setor_atual(banco: Banco) -> list[dict]:
    lotacao = _lotacao(banco)
    return [
        {"id": r["id"], "id_reuniao": r["id_reuniao"], "responsavel_setor_id": lotacao.get(r["responsavel_id"])}
        for r in banco.tabelas["rotinas"]
    ]


def _pendencia(id_acao: str, id_reuniao: str, responsavel_id: str, co_responsavel_id: str | None = None) -> dict:
    return {
        "id_acao": id_acao,
        "id_reuniao": id_reuniao,
        "descricao_acao": f"Ação {id_acao}",
        "responsavel_id": responsavel_id,
        "co_responsavel_id": co_responsavel_id,
        "status": "PENDENTE",
        "prazo": None,
        "deleted_at": None,
    }


def _rotina(id_rotina: str, id_reuniao: str, responsavel_id: str) -> dict:
    return {
        "id": id_rotina,
        "id_reuniao": id_reuniao,
        "quadro_pos": 1,
        "descricao": f"Rotina {id_rotina}",
        "responsavel_id": responsavel_id,
        "responsavel_nome": "Alguém",
        "frequencia": "SEMANAL",
        "comeca_em": "2026-11-23",
        "status": "ATIVA",
        "encerrada_em": None,
        "anotacao_encerramento": None,
    }


def _definicao(id_def: str, id_reuniao: str) -> dict:
    return {
        "id": id_def,
        "id_reuniao": id_reuniao,
        "trecho": f"Trecho {id_def}",
        "objetivo": None,
        "status": "ATIVA",
        "created_at": "2026-12-01T10:00:00+00:00",
    }


def _banco() -> Banco:
    return Banco(
        {
            "setores": [
                {"id": DIRETORIA, "nome": "Diretoria", "responde_a_id": None, "visao_liberada": True, "ativo": True},
                {
                    "id": GERENCIA,
                    "nome": "Gerência",
                    "responde_a_id": DIRETORIA,
                    "visao_liberada": False,
                    "ativo": True,
                },
                {"id": UTI, "nome": "UTI", "responde_a_id": GERENCIA, "visao_liberada": False, "ativo": True},
                {"id": OUTRA, "nome": "Outra", "responde_a_id": None, "visao_liberada": False, "ativo": True},
                {"id": FARMACIA, "nome": "Farmácia", "responde_a_id": OUTRA, "visao_liberada": False, "ativo": True},
            ],
            "setor_lideres": [{"setor_id": DIRETORIA, "participante_id": LARA["id"]}],
            "participantes": [dict(p) for p in PESSOAS.values()],
            "reunioes": [
                {"id_reuniao": "R1", "titulo": "R1", "facilitador_id": FABIO["id"], "setor_id": UTI},
                {"id_reuniao": "R2", "titulo": "R2", "facilitador_id": None, "setor_id": FARMACIA},
                {"id_reuniao": "N1", "titulo": "N1", "facilitador_id": None, "setor_id": UTI},
            ],
            "pendencias": [
                _pendencia("A001", "R1", ANA["id"]),
                _pendencia("A002", "R1", BRUNO["id"]),
                _pendencia("A003", "R2", BRUNO["id"], co_responsavel_id=ANA["id"]),
                _pendencia("A004", "N1", ANA["id"]),
            ],
            "rotinas": [
                _rotina("T1", "R1", ANA["id"]),
                _rotina("T2", "R2", BRUNO["id"]),
                _rotina("T3", "N1", ANA["id"]),
            ],
            "definicoes_processo": [_definicao("D1", "R1"), _definicao("D2", "R2"), _definicao("D3", "N1")],
            "organograma_registro": [],
        },
        vistas={"pendencias_setor_atual": _pendencias_setor_atual, "rotinas_setor_atual": _rotinas_setor_atual},
    )


@pytest.fixture
def banco(monkeypatch) -> Banco:
    async def _participante(user, _sb, fields=None):
        return dict(PESSOAS[user["id"]]) if user["id"] in PESSOAS else None

    for modulo in (dependencies, pendencias_router, rotinas_router, definicoes_router):
        monkeypatch.setattr(modulo, "get_participante_for_user", _participante)
    # A N1 é do Núcleo, e ninguém do cenário tem o recurso.
    monkeypatch.setattr(dependencies, "reunioes_do_nucleo", lambda _sb: ["N1"])
    monkeypatch.setattr(dependencies, "recursos_nsp_da_pessoa", lambda _sb, _me: frozenset())
    monkeypatch.setattr(rotina_service, "hoje_em_brasilia", lambda: date(2026, 12, 2))
    return _banco()


def _cliente(pessoa: dict, banco: Banco) -> TestClient:
    app = FastAPI()
    for router in (
        organograma_router.router,
        pendencias_router.router,
        rotinas_router.router,
        definicoes_router.router,
    ):
        app.include_router(router, prefix="/api")
    app.dependency_overrides[get_current_user] = lambda: {"id": pessoa["id"], "email": f"{pessoa['id']}@hsm.test"}
    app.dependency_overrides[get_supabase_client] = lambda: banco
    app.dependency_overrides[require_acesso_reunioes] = lambda: None
    return TestClient(app)


def _ver_como(banco: Banco, pessoa: dict) -> dict:
    resposta = _cliente(ADMIN, banco).get(f"/api/admin/organograma/pessoas/{pessoa['id']}/ver-como")
    assert resposta.status_code == 200, resposta.text
    return resposta.json()


def _o_que_a_pessoa_recebe(banco: Banco, pessoa: dict) -> dict:
    cliente = _cliente(pessoa, banco)
    pendencias = cliente.get("/api/pendencias")
    rotinas = cliente.get("/api/rotinas")
    definicoes = cliente.get("/api/definicoes-processo")
    for resposta in (pendencias, rotinas, definicoes):
        assert resposta.status_code == 200, resposta.text
    return {
        "pendencias": int(pendencias.headers["X-Total-Count"]),
        "rotinas": len(rotinas.json()),
        "definicoes_processo": len(definicoes.json()),
    }


class TestOResumoBateComAsRotas:
    @pytest.mark.parametrize("pessoa", [LARA, ANA, MARIO, FABIO, BRUNO], ids=lambda p: p["nome_completo"])
    def test_os_numeros_sao_os_que_a_pessoa_recebe(self, banco, pessoa):
        resumo = _ver_como(banco, pessoa)

        assert resumo["contagens"] == _o_que_a_pessoa_recebe(banco, pessoa)

    def test_o_lider_ve_a_equipe_dois_niveis_abaixo(self, banco):
        resumo = _ver_como(banco, LARA)

        assert resumo["contagens"] == {"pendencias": 2, "rotinas": 1, "definicoes_processo": 1}
        assert resumo["tem_equipe"] is True
        assert [s["nome"] for s in resumo["setores"]] == ["Diretoria", "Gerência", "UTI"]
        uti = next(s for s in resumo["setores"] if s["id"] == UTI)
        assert [(p["nome_completo"], p["cargo"]) for p in uti["pessoas"]] == [("Ana UTI", "Cargo de Ana UTI")]

    def test_a_marca_aparece_no_resumo(self, banco):
        assert _ver_como(banco, MARIO)["ve_hospital_inteiro"] is True
        assert _ver_como(banco, LARA)["ve_hospital_inteiro"] is False


class TestSemEquipe:
    def test_quem_nao_lidera_setor_liberado_nao_tem_equipe(self, banco):
        resumo = _ver_como(banco, ANA)

        assert resumo["tem_equipe"] is False
        assert resumo["setores"] == []

    def test_o_lider_de_setor_sem_visao_liberada_nao_tem_equipe(self, banco):
        banco.tabelas["setor_lideres"].append({"setor_id": FARMACIA, "participante_id": BRUNO["id"]})

        assert _ver_como(banco, BRUNO)["tem_equipe"] is False


class TestNucleoFora:
    @pytest.mark.parametrize("pessoa", [ANA, MARIO], ids=lambda p: p["nome_completo"])
    def test_as_reunioes_ocultas_do_nucleo_nao_contam(self, banco, pessoa):
        # Ana responde pela A004 e pela T3 na N1; Mario tem a marca.
        resumo = _ver_como(banco, pessoa)

        assert resumo["contagens"]["pendencias"] == (2 if pessoa is ANA else 3)
        assert resumo["contagens"]["rotinas"] == (1 if pessoa is ANA else 2)
        assert resumo["contagens"]["definicoes_processo"] == (0 if pessoa is ANA else 2)


class TestSemAcessoAsReunioes:
    def test_a_secretaria_nao_tem_contagens(self, banco):
        resumo = _ver_como(banco, SECRETARIA)

        assert resumo["contagens"] is None


class TestSoSuperAdmin:
    @pytest.mark.parametrize("pessoa", [LARA, MARIO, SECRETARIA], ids=lambda p: p["nome_completo"])
    def test_quem_nao_e_super_admin_recebe_403(self, banco, pessoa):
        resposta = _cliente(pessoa, banco).get(f"/api/admin/organograma/pessoas/{ANA['id']}/ver-como")

        assert resposta.status_code == 403

    def test_pessoa_desconhecida_e_404(self, banco):
        resposta = _cliente(ADMIN, banco).get("/api/admin/organograma/pessoas/NINGUEM/ver-como")

        assert resposta.status_code == 404


class TestSemTokenNemSessao:
    def test_ver_como_nao_mexe_no_auth_nem_grava_nada(self, banco):
        banco.auth = MagicMock()
        antes = {nome: [dict(linha) for linha in linhas] for nome, linhas in banco.tabelas.items()}

        _ver_como(banco, LARA)

        assert banco.auth.mock_calls == []
        depois = {nome: linhas for nome, linhas in banco.tabelas.items() if nome in antes}
        assert depois == antes
