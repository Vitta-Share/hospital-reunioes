"""O Líder vê as Rotinas da Equipe (issue #2605, ADR 0126).

A Rotina é visível ao Líder quando o Setor atual do responsável está nos
Setores sob ele (o organograma da #2232), e a marca do hospital inteiro vê
todas, menos as das Reuniões ocultas do Núcleo. O Líder só vê: marcar,
revisar, encerrar e escolher a frequência continuam com o vínculo.

O organograma do teste: a Diretoria (S1, visão liberada, liderada por P5) tem
a Enfermagem (S2) abaixo, e a UTI (S3) abaixo da Enfermagem. A Farmácia (S4)
responde a outro Setor (S5) e fica fora da Equipe de P5.
"""

from __future__ import annotations

import os
import sys
from datetime import date

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_pendencia_nasce_no_envio import _sb  # noqa: E402

from app.services import rotina_service  # noqa: E402

LIDER = {"id": "P5", "nome_completo": "Lúcia Líder", "access_profile": "regular", "email": "lucia@hsm.com"}
COM_A_MARCA = {"id": "P6", "nome_completo": "Marta Marca", "access_profile": "regular", "email": "marta@hsm.com"}
ANA = {"id": "P2", "nome_completo": "Ana Lima", "access_profile": "regular", "email": "ana@hsm.com"}
PEDRO = {"id": "P1", "nome_completo": "Pedro Rezende", "access_profile": "regular", "email": "pedro@hsm.com"}
ADMIN = {"id": "P9", "nome_completo": "Diretor", "access_profile": "super_admin", "email": "dir@hsm.com"}
SECRETARIA = {"id": "P8", "nome_completo": "Sílvia", "access_profile": "secretaria", "email": "silvia@hsm.com"}

RT_UTI = "00000000-0000-0000-0000-0000000000a1"
RT_FARMACIA = "00000000-0000-0000-0000-0000000000a2"
RT_NUCLEO = "00000000-0000-0000-0000-0000000000a3"


def _rotina(id_rotina: str, id_reuniao: str, responsavel_id: str, descricao: str) -> dict:
    return {
        "id": id_rotina,
        "id_reuniao": id_reuniao,
        "quadro_pos": 1,
        "descricao": descricao,
        "responsavel_id": responsavel_id,
        "responsavel_nome": descricao,
        "frequencia": "SEMANAL",
        "comeca_em": "2026-11-23",
        "status": "ATIVA",
        "encerrada_em": None,
        "anotacao_encerramento": None,
    }


def _sb_da_equipe(setor_da_ana: str = "S3"):
    """R1 facilitada por P1 com a Rotina de Ana (UTI) e a de Bruno (Farmácia);
    R2 é do Núcleo, com a Rotina de Ana também."""
    sb = _sb()
    sb.reunioes.append({**sb.reunioes[0], "id_reuniao": "R2", "facilitador_id": "P1"})
    lotacao = {"P2": setor_da_ana, "P3": "S4"}
    for p in sb.participantes:
        p["setor_id"] = lotacao.get(p["id"])
    sb.participantes += [
        {"id": "P3", "nome_completo": "Bruno Souza", "setor_id": "S4"},
        {"id": "P5", "nome_completo": "Lúcia Líder", "setor_id": "S1", "ve_hospital_inteiro": False},
        {"id": "P6", "nome_completo": "Marta Marca", "setor_id": None, "ve_hospital_inteiro": True},
    ]
    sb.setores = [
        {"id": "S1", "responde_a_id": None, "visao_liberada": True, "ativo": True},
        {"id": "S2", "responde_a_id": "S1", "visao_liberada": False, "ativo": True},
        {"id": "S3", "responde_a_id": "S2", "visao_liberada": False, "ativo": True},
        {"id": "S5", "responde_a_id": None, "visao_liberada": True, "ativo": True},
        {"id": "S4", "responde_a_id": "S5", "visao_liberada": False, "ativo": True},
    ]
    sb.setor_lideres = [{"setor_id": "S1", "participante_id": "P5"}]
    sb.rotinas += [
        _rotina(RT_UTI, "R1", "P2", "Conferir o carrinho da UTI"),
        _rotina(RT_FARMACIA, "R1", "P3", "Contar os controlados"),
        _rotina(RT_NUCLEO, "R2", "P2", "Rotina do Núcleo"),
    ]
    setor_de = {p["id"]: p.get("setor_id") for p in sb.participantes}
    # A view `rotinas_setor_atual` da migration 250.
    sb.rotinas_setor_atual = [
        {
            "id": r["id"],
            "id_reuniao": r["id_reuniao"],
            "responsavel_id": r["responsavel_id"],
            "responsavel_setor_id": setor_de.get(r["responsavel_id"]),
        }
        for r in sb.rotinas
    ]
    sb.rotina_verificacoes.append(
        {
            "rotina_id": RT_UTI,
            "ciclo_inicio": "2026-11-23",
            "ciclo_fim": "2026-11-29",
            "resultado": "REALIZADA",
            "anotacao": None,
            "atrasada": False,
            "marcada_por_id": "P2",
            "marcada_por_nome": "Ana Lima",
        }
    )
    return sb


@pytest.fixture
def hoje(monkeypatch):
    monkeypatch.setattr(rotina_service, "hoje_em_brasilia", lambda: date(2026, 12, 2))


@pytest.fixture
def cliente(monkeypatch, hoje):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from app.dependencies import get_current_user, get_supabase_client, require_acesso_reunioes
    from app.routers import rotinas as rotinas_router

    def _factory(sb, quem: dict) -> TestClient:
        app = FastAPI()
        app.include_router(rotinas_router.router, prefix="/api")
        app.dependency_overrides[get_current_user] = lambda: {"id": "auth", "email": quem["email"]}
        app.dependency_overrides[get_supabase_client] = lambda: sb
        app.dependency_overrides[require_acesso_reunioes] = lambda: None

        async def _me(*_a, **_kw):
            return dict(quem)

        monkeypatch.setattr(rotinas_router, "get_participante_for_user", _me)
        # R2 é do Núcleo e fica oculta para todos aqui.
        monkeypatch.setattr(rotinas_router, "reunioes_ocultas", lambda *_a, **_kw: ["R2"])
        return TestClient(app)

    return _factory


def _ids(resposta) -> set[str]:
    assert resposta.status_code == 200, resposta.text
    return {r["id"] for r in resposta.json()}


# ─── 1. O Líder vê a Rotina da Equipe, com as Verificações ───────────────────


@pytest.mark.parametrize("setor_da_ana", ["S2", "S3"], ids=["um-nivel-abaixo", "dois-niveis-abaixo"])
def test_o_lider_ve_a_rotina_de_quem_esta_lotado_num_setor_sob_ele(cliente, setor_da_ana):
    r = cliente(_sb_da_equipe(setor_da_ana), LIDER).get("/api/rotinas")

    assert _ids(r) == {RT_UTI}
    [rotina] = r.json()
    assert [(v["ciclo_inicio"], v["resultado"]) for v in rotina["verificacoes"]] == [("2026-11-23", "REALIZADA")]
    # Ele só vê: nenhum botão de agir.
    assert (rotina["pode_marcar"], rotina["pode_encerrar"], rotina["pode_escolher_frequencia"]) == (
        False,
        False,
        False,
    )
    assert rotina["e_minha"] is False


# ─── 2. Fora dos Setores sob o Líder, 404 ────────────────────────────────────


def test_a_rotina_de_fora_da_equipe_continua_404_para_o_lider(cliente):
    sb = _sb_da_equipe()

    r = cliente(sb, LIDER).post(f"/api/rotinas/{RT_FARMACIA}/ciclos/2026-11-23/realizada")

    assert r.status_code == 404, r.text
    assert len(sb.rotina_verificacoes) == 1


# ─── 3. A marca do hospital inteiro ──────────────────────────────────────────


def test_quem_tem_a_marca_ve_todas_menos_as_do_nucleo_oculto(cliente):
    assert _ids(cliente(_sb_da_equipe(), COM_A_MARCA).get("/api/rotinas")) == {RT_UTI, RT_FARMACIA}


def test_quem_tem_a_marca_nao_marca(cliente):
    sb = _sb_da_equipe()

    r = cliente(sb, COM_A_MARCA).post(f"/api/rotinas/{RT_FARMACIA}/ciclos/2026-11-30/realizada")

    assert r.status_code == 403, r.text
    assert len(sb.rotina_verificacoes) == 1


# ─── 4. As rotas de agir recusam o Líder sem vínculo ─────────────────────────


@pytest.mark.parametrize(
    ("rota", "corpo"),
    [
        ("ciclos/2026-11-30/realizada", None),
        ("ciclos/2026-11-30/nao-realizada", {"anotacao": "Não deu."}),
        ("manter", None),
        ("encerrar", {"anotacao": "Acabou."}),
        ("frequencia", {"frequencia": "MENSAL"}),
    ],
    ids=["marcar-realizada", "marcar-nao-realizada", "revisar", "encerrar", "frequencia"],
)
def test_o_lider_sem_vinculo_nao_age_na_rotina_da_equipe(cliente, rota, corpo):
    sb = _sb_da_equipe()
    sb.rotinas[0]["frequencia"] = None if rota == "frequencia" else "SEMANAL"
    antes = [dict(r) for r in sb.rotinas]

    r = cliente(sb, LIDER).post(f"/api/rotinas/{RT_UTI}/{rota}", json=corpo)

    assert r.status_code == 403, r.text
    assert len(sb.rotina_verificacoes) == 1
    assert sb.rotinas == antes


# ─── 5. Quem já via continua igual ───────────────────────────────────────────


@pytest.mark.parametrize(
    ("quem", "visiveis", "pode_marcar"),
    [(ANA, {RT_UTI}, True), (PEDRO, {RT_UTI, RT_FARMACIA}, True), (ADMIN, {RT_UTI, RT_FARMACIA}, True)],
    ids=["responsavel", "facilitador", "super-admin"],
)
def test_responsavel_facilitador_e_super_admin_continuam_vendo_e_agindo(cliente, quem, visiveis, pode_marcar):
    sb = _sb_da_equipe()
    client = cliente(sb, quem)

    r = client.get("/api/rotinas")

    assert _ids(r) == visiveis
    assert all(x["pode_marcar"] is pode_marcar for x in r.json())
    assert client.post(f"/api/rotinas/{RT_UTI}/ciclos/2026-11-30/realizada").status_code == 201


def test_a_secretaria_continua_recusada(cliente):
    assert cliente(_sb_da_equipe(), SECRETARIA).get("/api/rotinas").status_code == 403


# ─── 6. O kit de conhecimento diz o comportamento novo ───────────────────────


def test_o_kit_de_conhecimento_diz_que_o_lider_ve_as_rotinas_da_equipe():
    from pathlib import Path

    texto = (Path(__file__).resolve().parents[1] / "app" / "conhecimento" / "reunioes.md").read_text(encoding="utf-8")
    secao = texto.split("## A rotina e a verificação de cada ciclo", 1)[1].split("\n## ", 1)[0]

    assert "vê também as rotinas da equipe dele" in secao
    assert "Quem tem a visão do hospital inteiro vê todas as rotinas" in secao
    assert "Os dois só veem: marcar, revisar, encerrar e escolher a frequência continuam" in secao


# ─── 7. Os números contam só onde a pessoa age ───────────────────────────────


NADA = {"no_meu_nome": 0, "das_minhas_reunioes": 0, "ciclos_vencidos": 0, "vencem_hoje": 0, "realizadas_90_dias": None}


@pytest.mark.parametrize("quem", [LIDER, COM_A_MARCA], ids=["lider", "marca"])
def test_os_numeros_nao_contam_a_rotina_que_a_pessoa_so_ve(cliente, quem):
    sb = _sb_da_equipe()
    # As mesmas Rotinas contam para o Facilitador (a da UTI realizada, a da
    # Farmácia não): o zero de quem só vê vem do filtro.
    assert cliente(sb, PEDRO).get("/api/rotinas/numeros").json()["realizadas_90_dias"] == 50

    r = cliente(sb, quem).get("/api/rotinas/numeros")

    assert r.status_code == 200, r.text
    assert r.json() == NADA
