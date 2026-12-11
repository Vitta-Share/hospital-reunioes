"""A Designação da investigação pela faixa (issue #2536, PRD #2475).

Um bloco por critério de aceite:

1. nas faixas C, D e E a sugestão é o titular vigente do setor da ocorrência,
   ou o substituto quando o titular foi citado;
2. nas faixas A e B só aparecem a Presidência, a diretora médica e o diretor
   técnico, e o titular do setor entra como colaborador;
3. designar quem foi citado ou é chefia direta dos citados é recusado;
4. a designação trava com setor, data ou paciente ausentes;
5. o e-mail ao investigador não leva paciente nem dado clínico, só o link;
6. a investigação só abre com login de quem foi designado ou colabora;
7. vencido o prazo interno, a cobrança sobe pela escada: titular,
   substituto, gestor, Presidência e Diretoria Executiva.

O banco é o dublê em memória dos testes de notificação. Só dado fictício.
"""

from __future__ import annotations

import os
import sys
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_seguranca_do_paciente_notificacoes import (  # noqa: E402
    HOJE,
    NUCLEO,
    SETOR,
    _Banco,
    _Consulta,
    _participacao,
    _pessoa,
)

from app.dependencies import get_current_user, get_supabase_client  # noqa: E402
from app.limiter import limiter  # noqa: E402
from app.routers import seguranca_do_paciente_designacao as designacao_router  # noqa: E402
from app.services.seguranca_do_paciente import designacao  # noqa: E402

PRESIDENTE = _pessoa("P1")
DIRETOR_EXECUTIVO = _pessoa("P5", perfil_nsp="acesso_pleno")
TITULAR = _pessoa("T1", setor_id=SETOR["id"])
SUBSTITUTO = _pessoa("T2", setor_id=SETOR["id"])
GESTOR = _pessoa("G1")
DIRETORA = _pessoa("D1", diretora_medica=True)
DIRETOR_TECNICO = _pessoa("D2", responsavel_tecnico=True)
SETOR_DO_CITADO = {"id": "33333333-3333-3333-3333-333333333333", "nome": "Enfermaria", "ativo": True}
CITADO = _pessoa("X1", setor_id=SETOR_DO_CITADO["id"])
CHEFE_DO_CITADO = _pessoa("C1", setor_id=SETOR_DO_CITADO["id"])
DE_FORA = _pessoa("O1")
PESSOAS = (PRESIDENTE, DIRETOR_EXECUTIVO, TITULAR, SUBSTITUTO, GESTOR, DIRETORA, DIRETOR_TECNICO, CITADO)
PESSOAS += (CHEFE_DO_CITADO, DE_FORA)

CASO_ID = "44444444-4444-4444-4444-444444444444"
PACIENTE_FICTICIO = "Paciente Fictício da Silva"
RELATO_CLINICO = "Dose dobrada de heparina no plantão da noite."


def _caso(**campos) -> dict[str, Any]:
    base = {
        "id": CASO_ID,
        "protocolo": f"NSP-{HOJE.year}-0042",
        "estado": "classificada",
        "relato": RELATO_CLINICO,
        "setor_id": SETOR["id"],
        "data_ocorrencia": HOJE.isoformat(),
        "turno": "noite",
        "envolveu_paciente": True,
        "nao_informados": [],
        "criado_em": f"{HOJE.isoformat()}T10:00:00+00:00",
    }
    return {**base, **campos}


def _responsavel(papel: str, pessoa: dict) -> dict[str, Any]:
    return {
        "id": f"resp-{papel}",
        "setor": SETOR["nome"],
        "papel": papel,
        "nome": pessoa["nome_completo"],
        "email": pessoa["email"].upper(),
        "vigencia_inicio": "2025-01-01",
        "vigencia_fim": None,
    }


def _banco(faixa: str = "C", caso: dict | None = None) -> _Banco:
    return _Banco(
        {
            "participantes": [dict(p) for p in PESSOAS],
            "colegiados": [dict(NUCLEO)],
            "participacoes": [_participacao("P1", "presidencia")],
            "setores": [dict(SETOR), dict(SETOR_DO_CITADO)],
            "setor_lideres": [{"setor_id": SETOR_DO_CITADO["id"], "participante_id": CHEFE_DO_CITADO["id"]}],
            "ouvidoria_setor_responsaveis": [
                _responsavel("titular", TITULAR),
                _responsavel("substituto", SUBSTITUTO),
                _responsavel("gestor", GESTOR),
            ],
            "nsp_notificacoes": [caso or _caso()],
            "nsp_pacientes_da_notificacao": [
                {"notificacao_id": CASO_ID, "nome": PACIENTE_FICTICIO, "leito": "Leito 99", "atendimento": None}
            ],
            "nsp_triagens": [{"id": "tri-1", "notificacao_id": CASO_ID, "autor_tipo": "pessoa", "faixa": faixa}],
        }
    )


def _cliente(banco: _Banco, pessoa: dict[str, Any] | None) -> TestClient:
    app = FastAPI()
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    app.include_router(designacao_router.router, prefix="/api")
    if pessoa is not None:

        async def _usuario() -> dict[str, Any]:
            return {"id": pessoa["auth_user_id"], "email": pessoa["email"], "metadata": {}}

        app.dependency_overrides[get_current_user] = _usuario
    app.dependency_overrides[get_supabase_client] = lambda: banco
    return TestClient(app)


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    limiter._storage.reset()
    yield


OPCOES = f"/api/nsp/designacao/{CASO_ID}"
DESIGNAR = f"/api/nsp/designacao/{CASO_ID}"
INVESTIGACAO = f"/api/nsp/investigacoes/{CASO_ID}"


# ═══════════════════════════════════════════════════════════════════════════
# 1. Faixas C, D e E: o titular, ou o substituto quando o titular foi citado
# ═══════════════════════════════════════════════════════════════════════════


@pytest.mark.parametrize("faixa", ["C", "D", "E"])
def test_nas_faixas_leves_a_sugestao_e_o_titular_do_setor(faixa):
    resposta = _cliente(_banco(faixa), PRESIDENTE).get(OPCOES)

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["sugestao"]["id"] == TITULAR["id"]


def test_titular_citado_a_sugestao_vira_o_substituto():
    resposta = _cliente(_banco("D"), PRESIDENTE).get(OPCOES, params={"citados": [TITULAR["id"]]})

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["sugestao"]["id"] == SUBSTITUTO["id"]


def test_so_a_presidencia_e_o_acesso_pleno_veem_as_opcoes():
    assert _cliente(_banco(), TITULAR).get(OPCOES).status_code == 403


# ═══════════════════════════════════════════════════════════════════════════
# 2. Faixas A e B: Presidência, diretora médica e diretor técnico
# ═══════════════════════════════════════════════════════════════════════════


@pytest.mark.parametrize("faixa", ["A", "B"])
def test_nas_faixas_graves_so_aparecem_a_presidencia_a_diretora_e_o_diretor_tecnico(faixa):
    resposta = _cliente(_banco(faixa), PRESIDENTE).get(OPCOES)

    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert sorted(p["id"] for p in corpo["candidatos"]) == ["D1", "D2", "P1"]
    assert corpo["colaborador"]["id"] == TITULAR["id"]


def test_na_faixa_grave_designar_quem_nao_e_dos_tres_e_recusado():
    banco = _banco("A")

    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": TITULAR["id"], "citados": []})

    assert resposta.status_code == 422
    assert not banco.tabelas.get("nsp_designacoes")


def test_na_faixa_grave_o_titular_colabora_sem_concluir():
    banco = _banco("B")

    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": DIRETORA["id"], "citados": []})

    assert resposta.status_code == 201, resposta.text
    [linha] = banco.tabelas["nsp_designacoes"]
    assert (linha["investigador_id"], linha["colaborador_id"], linha["faixa"]) == ("D1", "T1", "B")


# ═══════════════════════════════════════════════════════════════════════════
# 3. A trava de impedimento
# ═══════════════════════════════════════════════════════════════════════════


def test_designar_quem_foi_citado_e_recusado():
    banco = _banco("C")

    resposta = _cliente(banco, PRESIDENTE).post(
        DESIGNAR, json={"investigador_id": TITULAR["id"], "citados": [TITULAR["id"]]}
    )

    assert resposta.status_code == 422
    assert "citad" in resposta.json()["detail"]
    assert not banco.tabelas.get("nsp_designacoes")


def test_designar_a_chefia_direta_do_citado_e_recusado():
    banco = _banco("C")

    resposta = _cliente(banco, PRESIDENTE).post(
        DESIGNAR, json={"investigador_id": CHEFE_DO_CITADO["id"], "citados": [CITADO["id"]]}
    )

    assert resposta.status_code == 422
    assert "chefia" in resposta.json()["detail"]
    assert not banco.tabelas.get("nsp_designacoes")


def _designado_com_citado() -> _Banco:
    banco = _banco("C")
    resposta = _cliente(banco, PRESIDENTE).post(
        DESIGNAR, json={"investigador_id": DE_FORA["id"], "citados": [CITADO["id"]]}
    )
    assert resposta.status_code == 201, resposta.text
    return banco


def _vigentes(banco: _Banco) -> list[dict]:
    return [d for d in banco.tabelas["nsp_designacoes"] if d.get("substituida_em") is None]


@pytest.mark.parametrize(
    ("pessoa", "motivo"), [(CITADO, "citad"), (CHEFE_DO_CITADO, "chefia")], ids=["citado", "chefia do citado"]
)
def test_na_troca_os_citados_da_designacao_vigente_continuam_impedindo(pessoa, motivo):
    banco = _designado_com_citado()

    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": pessoa["id"], "citados": []})

    assert resposta.status_code == 422
    assert motivo in resposta.json()["detail"]
    assert [d["investigador_id"] for d in _vigentes(banco)] == [DE_FORA["id"]]


def test_a_troca_guarda_os_citados_da_designacao_vigente():
    banco = _designado_com_citado()

    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": GESTOR["id"], "citados": []})

    assert resposta.status_code == 201, resposta.text
    assert _vigentes(banco)[0]["citados"] == [CITADO["id"]]


def test_citado_maior_que_o_id_e_recusado_sem_tirar_a_designacao_vigente():
    banco = _designado_com_citado()

    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": GESTOR["id"], "citados": ["X" * 11]})

    assert resposta.status_code == 422
    assert [d["investigador_id"] for d in _vigentes(banco)] == [DE_FORA["id"]]


def test_citado_maior_que_o_id_nas_opcoes_e_recusado():
    resposta = _cliente(_banco("C"), PRESIDENTE).get(OPCOES, params={"citados": ["X" * 11]})

    assert resposta.status_code == 422


def test_na_troca_as_opcoes_ja_tiram_a_chefia_dos_citados_da_vigente():
    """O GET alinha com o POST (issue #2537): sem reler os citados na
    query, a chefia de quem a designação vigente citou segue impedida."""
    banco = _designado_com_citado()

    corpo = _cliente(banco, PRESIDENTE).get(OPCOES).json()

    assert {CITADO["id"], CHEFE_DO_CITADO["id"]} <= set(corpo["impedidos"])
    assert CHEFE_DO_CITADO["id"] not in {p["id"] for p in corpo["pessoas"]}


def test_falha_ao_gravar_a_troca_mantem_a_designacao_vigente(monkeypatch):
    banco = _designado_com_citado()

    def _falhar(self):
        raise APIError({"code": "57014", "message": "canceling statement due to statement timeout"})

    monkeypatch.setattr(_Consulta, "_inserir", _falhar)

    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": GESTOR["id"], "citados": []})

    assert resposta.status_code == 503
    assert [d["investigador_id"] for d in _vigentes(banco)] == [DE_FORA["id"]]


def test_a_chefia_do_citado_nao_aparece_nas_opcoes():
    banco = _banco("C")
    banco.tabelas["setor_lideres"].append({"setor_id": SETOR["id"], "participante_id": "C1"})

    corpo = _cliente(banco, PRESIDENTE).get(OPCOES, params={"citados": [TITULAR["id"]]}).json()

    assert "C1" in corpo["impedidos"]
    assert corpo["sugestao"]["id"] == SUBSTITUTO["id"]


def test_a_presidencia_troca_a_sugestao_por_outra_pessoa_sem_impedimento():
    banco = _banco("D")

    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": DE_FORA["id"], "citados": []})

    assert resposta.status_code == 201, resposta.text
    [linha] = banco.tabelas["nsp_designacoes"]
    assert (linha["investigador_id"], linha["colaborador_id"], linha["autor_id"]) == ("O1", None, "P1")


# ═══════════════════════════════════════════════════════════════════════════
# 4. A trava dos dados mínimos
# ═══════════════════════════════════════════════════════════════════════════


@pytest.mark.parametrize(
    ("campos", "falta"),
    [
        ({"setor_id": None}, "Setor da ocorrência"),
        ({"data_ocorrencia": None}, "Data"),
        ({"envolveu_paciente": None}, "Paciente"),
    ],
    ids=["setor", "data", "paciente"],
)
def test_a_designacao_trava_sem_setor_data_ou_paciente(campos, falta):
    banco = _banco("C", _caso(**campos))
    if "envolveu_paciente" in campos:
        banco.tabelas["nsp_pacientes_da_notificacao"] = []

    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": TITULAR["id"], "citados": []})

    assert resposta.status_code == 422
    assert falta in resposta.json()["detail"]
    assert not banco.tabelas.get("nsp_designacoes")


def test_nao_envolveu_paciente_nao_trava():
    banco = _banco("C", _caso(envolveu_paciente=False))
    banco.tabelas["nsp_pacientes_da_notificacao"] = []

    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": TITULAR["id"], "citados": []})

    assert resposta.status_code == 201, resposta.text


def test_quem_nao_tem_login_nao_e_designado():
    banco = _banco("C")
    for linha in banco.tabelas["participantes"]:
        if linha["id"] == TITULAR["id"]:
            linha["ativo"] = False

    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": TITULAR["id"], "citados": []})

    assert resposta.status_code == 422
    assert "acesso" in resposta.json()["detail"]


# ═══════════════════════════════════════════════════════════════════════════
# 5. O e-mail só avisa
# ═══════════════════════════════════════════════════════════════════════════


def test_o_email_ao_investigador_so_leva_o_link():
    banco = _banco("B")

    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": DIRETORA["id"], "citados": []})

    assert resposta.status_code == 201, resposta.text
    avisos = {a["destinatario_id"]: a for a in banco.tabelas["nsp_avisos"]}
    assert set(avisos) == {"D1", "T1"}
    aviso = avisos["D1"]
    assert aviso["marco"] == designacao.MARCO_DA_DESIGNACAO
    assert aviso["contexto"]["link"].endswith(f"/investigacoes/{CASO_ID}")
    tudo = repr(aviso)
    for proibido in (PACIENTE_FICTICIO, "Leito 99", RELATO_CLINICO, "heparina"):
        assert proibido not in tudo


# ═══════════════════════════════════════════════════════════════════════════
# 6. A investigação só abre com login de quem foi designado ou colabora
# ═══════════════════════════════════════════════════════════════════════════


def _designado(faixa: str = "B") -> _Banco:
    banco = _banco(faixa)
    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": DIRETORA["id"], "citados": []})
    assert resposta.status_code == 201, resposta.text
    return banco


@pytest.mark.parametrize(
    ("pessoa", "papel"), [(DIRETORA, "investigador"), (TITULAR, "colaborador")], ids=["designada", "colaborador"]
)
def test_quem_foi_designado_ou_colabora_abre_a_investigacao_com_o_paciente(pessoa, papel):
    resposta = _cliente(_designado(), pessoa).get(INVESTIGACAO)

    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["papel"] == papel
    assert corpo["paciente"]["nome"] == PACIENTE_FICTICIO
    assert corpo["pode_concluir"] is (papel == "investigador")


@pytest.mark.parametrize("pessoa", [DE_FORA, SUBSTITUTO, PRESIDENTE], ids=["de fora", "substituto", "presidencia"])
def test_quem_nao_foi_designado_nao_abre_a_investigacao(pessoa):
    resposta = _cliente(_designado(), pessoa).get(INVESTIGACAO)

    assert resposta.status_code == 403
    assert PACIENTE_FICTICIO not in resposta.text


def test_sem_login_a_investigacao_nao_abre():
    resposta = _cliente(_designado(), None).get(INVESTIGACAO)

    assert resposta.status_code in (401, 403)
    assert PACIENTE_FICTICIO not in resposta.text


def test_a_troca_tira_o_acesso_de_quem_saiu():
    banco = _designado()
    resposta = _cliente(banco, PRESIDENTE).post(
        DESIGNAR, json={"investigador_id": DIRETOR_TECNICO["id"], "citados": []}
    )
    assert resposta.status_code == 201, resposta.text

    assert _cliente(banco, DIRETORA).get(INVESTIGACAO).status_code == 403
    assert _cliente(banco, DIRETOR_TECNICO).get(INVESTIGACAO).status_code == 200


# ═══════════════════════════════════════════════════════════════════════════
# 7. A escada de cobrança no vencimento
# ═══════════════════════════════════════════════════════════════════════════

# Segunda-feira, longe de feriado nacional.
VENCIMENTO = datetime(2027, 3, 1, 15, 0, tzinfo=UTC)


def _com_prazo_vencendo(faixa: str = "C") -> _Banco:
    banco = _banco(faixa)
    resposta = _cliente(banco, PRESIDENTE).post(DESIGNAR, json={"investigador_id": DE_FORA["id"], "citados": []})
    assert resposta.status_code == 201, resposta.text
    banco.tabelas["nsp_avisos"] = []
    banco.tabelas["feriados"] = []
    banco.tabelas["nsp_prazos_do_caso"] = [
        {"notificacao_id": CASO_ID, "marco": "conclusao_da_investigacao", "vence_em": VENCIMENTO.isoformat()}
    ]
    return banco


def _cobrados(banco: _Banco) -> list[str]:
    return sorted(a["destinatario_id"] for a in banco.tabelas["nsp_avisos"])


def test_antes_do_vencimento_ninguem_e_cobrado():
    banco = _com_prazo_vencendo()

    designacao.cobrar_investigacoes_vencidas(banco, VENCIMENTO - timedelta(minutes=1))

    assert banco.tabelas["nsp_avisos"] == []


def test_a_cobranca_sobe_um_degrau_por_dia_util_ate_a_diretoria_executiva():
    banco = _com_prazo_vencendo()
    degraus = []
    for dias in range(5):
        antes = len(banco.tabelas["nsp_avisos"])
        designacao.cobrar_investigacoes_vencidas(banco, VENCIMENTO + timedelta(days=dias, minutes=1))
        degraus.append(sorted(a["destinatario_id"] for a in banco.tabelas["nsp_avisos"][antes:]))

    assert degraus == [["O1", "T1"], ["T2"], ["G1"], ["P1"], ["P5"]]
    assert {a["marco"] for a in banco.tabelas["nsp_avisos"]} == {designacao.MARCO_DA_COBRANCA}


def test_a_mesma_cobranca_nao_sai_duas_vezes():
    banco = _com_prazo_vencendo()
    depois = VENCIMENTO + timedelta(days=10)

    designacao.cobrar_investigacoes_vencidas(banco, depois)
    primeira = _cobrados(banco)
    designacao.cobrar_investigacoes_vencidas(banco, depois)

    assert _cobrados(banco) == primeira == ["G1", "O1", "P1", "P5", "T1", "T2"]


def test_investigacao_concluida_nao_e_cobrada():
    banco = _com_prazo_vencendo()
    banco.tabelas["nsp_designacoes"][0]["concluida_em"] = VENCIMENTO.isoformat()

    designacao.cobrar_investigacoes_vencidas(banco, VENCIMENTO + timedelta(days=10))

    assert banco.tabelas["nsp_avisos"] == []


# ═══════════════════════════════════════════════════════════════════════════
# 8. O kit de conhecimento
# ═══════════════════════════════════════════════════════════════════════════


def test_o_kit_diz_a_designacao_pela_faixa():
    from app.services.conhecimento import CONHECIMENTO_DIR

    texto = (CONHECIMENTO_DIR / "seguranca-do-paciente.md").read_text(encoding="utf-8")
    secao = texto.split("## O que já está no ar\n", 1)[1].split("\n## ", 1)[0]
    for termo in ("designa", "titular", "substituto", "diretora médica", "diretor técnico", "citado", "escada"):
        assert termo in secao, termo
