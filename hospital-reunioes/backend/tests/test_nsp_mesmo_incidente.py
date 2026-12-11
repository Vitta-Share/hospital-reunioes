"""O mesmo incidente (issue #2534, PRD #2475).

Um bloco por critério de aceite do backend:

1. a sugestão de parecidas usa setor, data, plantão, paciente e tipo;
2. só a Presidência vincula e desvincula;
3. o caso principal traz os relatos de todos os vinculados (a tela tem o
   teste de componente);
4. os indicadores contam só o caso principal;
5. o texto do Produto Segurança do Paciente no kit de conhecimento diz o
   comportamento novo.

O banco é o dublê em memória dos testes da triagem. Nenhum dado de pessoa real.
"""

from __future__ import annotations

import itertools
import os
import sys
from datetime import timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import test_nsp_acao_de_hoje as acao  # noqa: E402
from relogio_apoio import parar as parar_relogio  # noqa: E402
from test_seguranca_do_paciente_notificacoes import (  # noqa: E402
    DIRETOR,
    DIRETOR_EXECUTIVO,
    MEMBRO,
    PRESIDENTE,
    SETOR,
)
from test_seguranca_do_paciente_triagem import (  # noqa: E402
    DIA,
    OUTRO_SETOR,
    QUEDA,
    _banco,
    _notificacao,
    _sugestao,
)

from app.dependencies import get_current_user, get_supabase_client  # noqa: E402
from app.limiter import limiter  # noqa: E402
from app.routers import seguranca_do_paciente_mesmo_incidente as mesmo_incidente_router  # noqa: E402
from app.routers import seguranca_do_paciente_notificacoes as notificacoes_router  # noqa: E402
from app.services.seguranca_do_paciente import triagem  # noqa: E402

RECUSA = {"detail": "Conteúdo restrito ao Núcleo de Segurança do Paciente"}
CLINICO = "Incidentes relacionados a falhas em processo ou procedimento clínico"
BASE = 1


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    limiter._storage.reset()
    yield
    limiter._storage.reset()


def _cliente(banco, pessoa: dict[str, Any] = PRESIDENTE) -> TestClient:
    app = FastAPI()
    app.state.limiter = limiter
    app.include_router(mesmo_incidente_router.router, prefix="/api")
    app.include_router(notificacoes_router.router, prefix="/api")

    async def _usuario() -> dict[str, Any]:
        return {"id": pessoa["auth_user_id"], "email": pessoa["email"], "metadata": {}}

    app.dependency_overrides[get_current_user] = _usuario
    app.dependency_overrides[get_supabase_client] = lambda: banco
    return TestClient(app)


def _id(numero: int) -> str:
    return _notificacao(numero)["id"]


def _paciente(numero: int, nome: str) -> dict[str, Any]:
    return {"id": f"pac-{numero}", "notificacao_id": _id(numero), "nome": nome, "leito": None, "atendimento": None}


# ═══════════════════════════════════════════════════════════════════════════
# 1. A sugestão de parecidas: setor, data, plantão, paciente e tipo
# ═══════════════════════════════════════════════════════════════════════════

# O caso aberto: UTI, dia 10, noite, a paciente Ana Fictícia, queda (o tipo
# vem da sugestão do agente).
OS_QUATRO = ("setor", "plantao", "paciente", "tipo")


def _candidata(numero: int, iguais: set[str], *, dias: int = 0) -> tuple[dict, dict]:
    """Uma notificação que bate com o caso aberto só no que está em `iguais`
    (a data entra sempre, a `dias` de distância). O tipo vem da trilha."""
    caso = _notificacao(
        numero,
        leito_ou_atendimento=None,
        setor_id=SETOR["id"] if "setor" in iguais else OUTRO_SETOR["id"],
        data_ocorrencia=(DIA + timedelta(days=dias)).isoformat(),
        turno="noite" if "plantao" in iguais else "manha",
        notivisa_tipo=QUEDA if "tipo" in iguais else CLINICO,
    )
    paciente = _paciente(numero, "ana  FICTÍCIA" if "paciente" in iguais else "Outro Paciente")
    return caso, paciente


def _cenario(*candidatas: tuple[dict, dict]):
    aberto = _notificacao(BASE, leito_ou_atendimento=None, turno="noite")
    banco = _banco([aberto, *(c for c, _ in candidatas)], [_sugestao(aberto, notivisa_tipo=QUEDA)])
    banco.tabelas["nsp_pacientes_da_notificacao"] = [_paciente(BASE, "Ana Fictícia"), *(p for _, p in candidatas)]
    return banco


def _parecidas(banco, pessoa=PRESIDENTE):
    resposta = _cliente(banco, pessoa).get(f"/api/nsp/notificacoes/{_id(BASE)}/parecidas")
    assert resposta.status_code == 200, resposta.text
    return resposta.json()["parecidas"]


@pytest.mark.parametrize("par", list(itertools.combinations(OS_QUATRO, 2)), ids="+".join)
def test_a_data_e_dois_dos_outros_criterios_fazem_a_parecida(par):
    banco = _cenario(_candidata(2, set(par)))

    [achada] = _parecidas(banco)

    assert achada["protocolo"] == "NSP-2026-0002"
    assert achada["criterios"] == [c for c in ("setor", "data", "plantao", "paciente", "tipo") if c in {"data", *par}]


@pytest.mark.parametrize("criterio", OS_QUATRO)
def test_a_data_e_um_criterio_so_nao_fazem_a_parecida(criterio):
    banco = _cenario(_candidata(2, {criterio}))

    assert _parecidas(banco) == []


def test_tudo_igual_em_outra_data_nao_e_parecida_e_o_dia_vizinho_e():
    banco = _cenario(_candidata(2, set(OS_QUATRO), dias=-5), _candidata(3, set(OS_QUATRO), dias=1))

    assert [(a["protocolo"], len(a["criterios"])) for a in _parecidas(banco)] == [("NSP-2026-0003", 5)]


def test_a_mais_parecida_vem_primeiro_e_sem_o_relato_nem_o_paciente():
    banco = _cenario(_candidata(2, {"setor", "plantao"}), _candidata(3, set(OS_QUATRO)))

    resposta = _cliente(banco).get(f"/api/nsp/notificacoes/{_id(BASE)}/parecidas")

    assert [a["protocolo"] for a in resposta.json()["parecidas"]] == ["NSP-2026-0003", "NSP-2026-0002"]
    for dado in ("Relato de teste", "Ana Fictícia", "ana  FICTÍCIA"):
        assert dado not in resposta.text, dado


def test_o_caso_ja_vinculado_a_outro_principal_nao_volta_como_parecida():
    candidata, paciente = _candidata(2, set(OS_QUATRO))
    banco = _cenario(({**candidata, "caso_principal_id": _id(9)}, paciente))

    assert _parecidas(banco) == []


# ═══════════════════════════════════════════════════════════════════════════
# 2. Só a Presidência vincula e desvincula
# ═══════════════════════════════════════════════════════════════════════════


def _vinculo(numero: int) -> str:
    return f"/api/nsp/notificacoes/{_id(numero)}/vinculo"


def _linha(banco, numero: int) -> dict[str, Any]:
    return next(n for n in banco.notificacoes if n["id"] == _id(numero))


@pytest.mark.parametrize("pessoa", [MEMBRO, DIRETOR], ids=["membro do Núcleo", "Diretoria"])
def test_so_a_presidencia_vincula_desvincula_e_ve_as_parecidas(pessoa):
    banco = _banco([_notificacao(1), _notificacao(2, caso_principal_id=_id(3)), _notificacao(3)])
    cliente = _cliente(banco, pessoa)

    assert cliente.put(_vinculo(1), json={"caso_principal_id": _id(3)}).json() == RECUSA
    assert cliente.delete(_vinculo(2)).json() == RECUSA
    assert cliente.get(f"/api/nsp/notificacoes/{_id(1)}/parecidas").json() == RECUSA
    assert _linha(banco, 1).get("caso_principal_id") is None
    assert _linha(banco, 2)["caso_principal_id"] == _id(3)


@pytest.mark.parametrize("pessoa", [PRESIDENTE, DIRETOR_EXECUTIVO], ids=["Presidência", "Acesso pleno"])
def test_a_presidencia_vincula_ao_caso_principal_e_desvincula(pessoa):
    banco = _banco([_notificacao(1), _notificacao(2)])
    cliente = _cliente(banco, pessoa)

    resposta = cliente.put(_vinculo(2), json={"caso_principal_id": _id(1)})

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["caso_principal"]["protocolo"] == "NSP-2026-0001"
    assert _linha(banco, 2)["caso_principal_id"] == _id(1)
    assert _linha(banco, 2)["vinculado_por"] == pessoa["id"]
    assert _linha(banco, 2)["vinculado_em"]

    assert cliente.delete(_vinculo(2)).status_code == 200
    assert _linha(banco, 2)["caso_principal_id"] is None
    assert _linha(banco, 2)["vinculado_em"] is None


def test_o_vinculo_tem_um_nivel_so():
    banco = _banco([_notificacao(1), _notificacao(2, caso_principal_id=_id(1)), _notificacao(3)])
    cliente = _cliente(banco)

    ao_vinculado = cliente.put(_vinculo(3), json={"caso_principal_id": _id(2)})
    o_principal = cliente.put(_vinculo(1), json={"caso_principal_id": _id(3)})
    a_si_mesmo = cliente.put(_vinculo(3), json={"caso_principal_id": _id(3)})

    assert ao_vinculado.status_code == 409
    assert "NSP-2026-0002" in ao_vinculado.json()["detail"]
    assert o_principal.status_code == 409
    assert a_si_mesmo.status_code == 409
    assert _linha(banco, 3).get("caso_principal_id") is None
    assert _linha(banco, 1).get("caso_principal_id") is None


# ═══════════════════════════════════════════════════════════════════════════
# 3. O caso principal traz os relatos dos vinculados
# ═══════════════════════════════════════════════════════════════════════════


def test_o_principal_traz_os_relatos_e_o_vinculado_traz_o_link_para_o_principal():
    banco = _banco(
        [
            _notificacao(1, relato="A paciente caiu ao levantar."),
            _notificacao(2, relato="Vi a paciente no chão do quarto.", caso_principal_id=_id(1)),
        ]
    )
    cliente = _cliente(banco)

    principal = cliente.get(f"/api/nsp/notificacoes/{_id(1)}").json()
    vinculado = cliente.get(f"/api/nsp/notificacoes/{_id(2)}").json()

    assert [(r["protocolo"], r["relato"]) for r in principal["relatos_do_incidente"]] == [
        ("NSP-2026-0002", "Vi a paciente no chão do quarto.")
    ]
    assert principal["caso_principal"] is None
    assert principal["pode_vincular"] is True
    assert vinculado["caso_principal"] == {"id": _id(1), "protocolo": "NSP-2026-0001"}
    assert vinculado["relatos_do_incidente"] == []


def test_o_membro_le_os_relatos_mas_nao_vincula():
    banco = _banco([_notificacao(1), _notificacao(2, caso_principal_id=_id(1))])

    principal = _cliente(banco, MEMBRO).get(f"/api/nsp/notificacoes/{_id(1)}").json()

    assert len(principal["relatos_do_incidente"]) == 1
    assert principal["pode_vincular"] is False


# ═══════════════════════════════════════════════════════════════════════════
# 4. Os indicadores contam só o caso principal
# ═══════════════════════════════════════════════════════════════════════════


@pytest.fixture
def _quinta_22h(monkeypatch):
    parar_relogio(monkeypatch, acao.AGORA)


def test_a_faixa_de_hoje_conta_so_o_caso_principal(_quinta_22h):
    banco = acao._banco()
    # O caso 8 (A, 72 horas) e o 6 (na fila) são o mesmo incidente do caso 1.
    for numero in (6, 8):
        linha = next(n for n in banco.notificacoes if n["id"] == f"caso-{numero}")
        linha["caso_principal_id"] = "caso-1"

    grupos = acao._grupos(acao._faixa(banco, PRESIDENTE))

    assert grupos["casos_abertos"]["total"] == 3
    assert "/seguranca-do-paciente/notificacoes/caso-8" not in {i["link"] for i in grupos["casos_abertos"]["itens"]}
    assert grupos["triagens_pendentes"]["total"] == 2
    assert grupos["prazos_legais"]["total"] == 2
    assert [i["link"] for i in grupos["prazos_legais"]["itens"]] == [
        "/seguranca-do-paciente/notificacoes/caso-1",
        "/seguranca-do-paciente/notificacoes/caso-2",
    ]


def test_a_frequencia_do_setor_conta_o_mesmo_incidente_uma_vez():
    aberto = _notificacao(1, data_ocorrencia=DIA.isoformat())
    anterior = _notificacao(2, data_ocorrencia=(DIA - timedelta(days=3)).isoformat())
    do_mesmo = _notificacao(3, data_ocorrencia=(DIA - timedelta(days=3)).isoformat(), caso_principal_id=_id(2))
    banco = _banco(
        [aberto, anterior, do_mesmo],
        [_sugestao(anterior, notivisa_tipo=QUEDA), _sugestao(do_mesmo, notivisa_tipo=QUEDA)],
    )

    calculo = triagem.contexto(banco, aberto, QUEDA, "D")

    assert calculo["anteriores"] == 1
    assert [p["protocolo"] for p in calculo["parecidos"]] == ["NSP-2026-0002"]


# ═══════════════════════════════════════════════════════════════════════════
# 5. O kit de conhecimento
# ═══════════════════════════════════════════════════════════════════════════

KIT = Path(__file__).resolve().parents[1] / "app" / "conhecimento" / "seguranca-do-paciente.md"


def test_o_kit_de_conhecimento_conta_o_mesmo_incidente():
    texto = KIT.read_text(encoding="utf-8")

    assert "**Mesmo incidente**" in texto
    trecho = texto[texto.index("**Mesmo incidente**") :].split("\n", 1)[0]
    for ideia in ("setor, a data, o plantão, o paciente e o tipo", "caso principal", "Presidência", "indicadores"):
        assert ideia in trecho, ideia
