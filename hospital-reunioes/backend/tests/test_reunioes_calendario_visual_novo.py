"""O que o calendário de Reuniões manda para a lista do visual novo (issue
#2413, PRD #2342).

A tela Reuniões monta três grupos e o verbo de cada linha pelo dado do
servidor, sem deduzir nada: se falta a assinatura de quem vê, o Nível do prazo
e o rótulo do selo, o nome de quem conduz quando ele não está entre os
Participantes e, com `incluir_abertas`, a Ata ainda aberta de antes da janela.

O banco é o dublê em memória do sigilo do Núcleo. As pessoas são de teste.
"""

from __future__ import annotations

import os
import sys
from datetime import datetime, timedelta
from typing import Any

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_seguranca_do_paciente_reunioes import NUCLEO, _Banco, _cliente, _pessoa  # noqa: E402

from app.dependencies import VisibilidadeDasReunioes  # noqa: E402
from app.limiter import limiter  # noqa: E402
from app.routers import reunioes as reunioes_router  # noqa: E402
from app.services import agenda_das_reunioes  # noqa: E402
from app.services.nivel_do_prazo import FUSO  # noqa: E402

# Quarta-feira, 18/11/2026, 10h em Brasília.
AGORA = datetime(2026, 11, 18, 10, 0, tzinfo=FUSO)
HOJE = AGORA.date()

QUEM_VE = _pessoa("VE1", email="Quem.Ve@hsm.test")
QUEM_CONDUZ = _pessoa("CONDUZ1", nome_completo="Pessoa que Conduz")
SUPER_ADMIN = _pessoa("SA1", access_profile="super_admin", is_super_admin=True)


@pytest.fixture(autouse=True)
def _relogio_e_limite(monkeypatch):
    limiter._storage.reset()
    monkeypatch.setattr(agenda_das_reunioes, "agora", lambda: AGORA)
    yield
    limiter._storage.reset()


def _dia(delta: int) -> str:
    return (HOJE + timedelta(days=delta)).isoformat()


def _reuniao(rid: str, status: str, *, data: str | None = None, colegiado: str | None = None, **campos) -> dict:
    return {
        "id_reuniao": rid,
        "data": data or HOJE.isoformat(),
        "hora_inicio": "15:00:00",
        "titulo": f"Reunião {rid}",
        "tipo": "Gerencial",
        "objetivo": "Combinar a semana",
        "status_ata": status,
        "facilitador_id": "CONDUZ1",
        "criada_por": "CONDUZ1",
        "colegiado_id": colegiado,
        "deleted_at": None,
        "updated_at": f"{HOJE.isoformat()}T09:00:00-03:00",
        "id_grupo_recorrencia": None,
        "nome_grupo_recorrencia": None,
        **campos,
    }


def _vinculo(rid: str, pessoa: dict) -> dict:
    return {
        "id_reuniao": rid,
        "participante_id": pessoa["id"],
        "participantes": {"nome_completo": pessoa["nome_completo"], "cargo": "Enfermagem"},
    }


def _banco(reunioes: list[dict], vinculos: list[dict], aceites: list[dict] | None = None) -> _Banco:
    return _Banco(
        {
            "participantes": [dict(QUEM_VE), dict(QUEM_CONDUZ), dict(SUPER_ADMIN)],
            "colegiados": [dict(NUCLEO)],
            "participacoes": [],
            "reunioes": reunioes,
            "reuniao_participantes": vinculos,
            "reuniao_aceites": aceites or [],
        }
    )


def _por_id(resposta) -> dict[str, dict[str, Any]]:
    assert resposta.status_code == 200, resposta.text
    return {linha["id_reuniao"]: linha for linha in resposta.json()}


def _pedir(pessoa: dict, banco: _Banco, **params) -> dict[str, dict[str, Any]]:
    return _por_id(_cliente(pessoa, banco).get("/api/reunioes/calendario", params=params))


# ─── falta_minha_assinatura ──────────────────────────────────────────────────


def test_falta_minha_assinatura_so_para_a_signataria_sem_registro_de_aceite():
    """Mutante: ignorar o Registro de Aceites e marcar toda Ata em assinatura."""
    reunioes = [
        _reuniao("A_ASSINAR", "AGUARDANDO_ASSINATURA"),
        _reuniao("JA_ASSINOU", "AGUARDANDO_ASSINATURA"),
        _reuniao("ASSINOU_PELO_EMAIL", "AGUARDANDO_ASSINATURA"),
        _reuniao("PROGRAMADA", "PROGRAMADA"),
    ]
    vinculos = [_vinculo(r["id_reuniao"], QUEM_VE) for r in reunioes]
    aceites = [
        {"id_reuniao": "JA_ASSINOU", "participante_id": "VE1", "email": None},
        # A ClickSign não resolveu o Participante: casa pelo email.
        {"id_reuniao": "ASSINOU_PELO_EMAIL", "participante_id": None, "email": "quem.ve@hsm.test"},
    ]

    linhas = _pedir(QUEM_VE, _banco(reunioes, vinculos, aceites))

    assert {rid: linha["falta_minha_assinatura"] for rid, linha in linhas.items()} == {
        "A_ASSINAR": True,
        "JA_ASSINOU": False,
        "ASSINOU_PELO_EMAIL": False,
        "PROGRAMADA": False,
    }


def test_quem_nao_e_signatario_e_a_ata_do_nucleo_nao_pedem_assinatura(monkeypatch):
    """O Super admin vê a Ata sem estar na lista, e a Ata do Núcleo vai num
    envelope próprio: nenhuma das duas pede a assinatura pela lista.

    Mutante: tirar a regra do Núcleo.
    """

    async def _ve_tudo(*_a, **_kw):
        return VisibilidadeDasReunioes(permitidas=None, ocultas=[])

    monkeypatch.setattr(reunioes_router, "get_visibilidade_das_reunioes", _ve_tudo)
    reunioes = [
        _reuniao("COMUM", "AGUARDANDO_ASSINATURA"),
        _reuniao("DO_NUCLEO", "AGUARDANDO_ASSINATURA", colegiado=NUCLEO["id"]),
    ]
    vinculos = [_vinculo("COMUM", QUEM_VE), _vinculo("DO_NUCLEO", QUEM_VE)]
    banco = _banco(reunioes, vinculos)

    assert _pedir(SUPER_ADMIN, banco)["COMUM"]["falta_minha_assinatura"] is False
    da_signataria = _pedir(QUEM_VE, banco)
    assert da_signataria["COMUM"]["falta_minha_assinatura"] is True
    assert da_signataria["DO_NUCLEO"]["falta_minha_assinatura"] is False


# ─── nivel_do_prazo e rotulo_do_selo ─────────────────────────────────────────


def test_o_selo_vem_do_nivel_do_prazo_pelo_estado_da_ata():
    """Assinada e aprovada fecham (1), programada está no prazo (2), a Ata que
    espera alguém tem piso 3 e passa a vencida quando a validação para mais de
    3 dias, e o erro é 5.

    Mutante: devolver o nível 2 para a Ata em assinatura.
    """
    ha_cinco_dias = f"{_dia(-5)}T09:00:00-03:00"
    reunioes = [
        _reuniao("ASSINADA", "ASSINADA", data=_dia(-10)),
        _reuniao("APROVADA", "APROVADA", data=_dia(-10)),
        _reuniao("PROGRAMADA", "PROGRAMADA", data=_dia(3)),
        _reuniao("EM_ASSINATURA", "AGUARDANDO_ASSINATURA", data=_dia(-1)),
        _reuniao("NOMES", "AGUARDANDO_RESOLUCAO", data=_dia(-1)),
        _reuniao("VALIDAR_HOJE", "AGUARDANDO_VALIDACAO", data=_dia(-1)),
        _reuniao("VALIDAR_PARADA", "AGUARDANDO_VALIDACAO", data=_dia(-6), updated_at=ha_cinco_dias),
        _reuniao("ERRO", "ERRO", data=_dia(-2)),
    ]
    vinculos = [_vinculo(r["id_reuniao"], QUEM_VE) for r in reunioes]

    linhas = _pedir(QUEM_VE, _banco(reunioes, vinculos))

    assert {rid: (linha["nivel_do_prazo"], linha["rotulo_do_selo"]) for rid, linha in linhas.items()} == {
        "ASSINADA": (1, "Assinada"),
        "APROVADA": (1, "Aprovada"),
        "PROGRAMADA": (2, "Programada"),
        "EM_ASSINATURA": (3, "Aguarda assinatura"),
        "NOMES": (3, "Resolução de nomes"),
        "VALIDAR_HOJE": (3, "Ata para validar"),
        "VALIDAR_PARADA": (5, "Vencido há 2 dias"),
        "ERRO": (5, "Erro na Ata"),
    }


# ─── facilitador_nome ────────────────────────────────────────────────────────


def test_o_nome_de_quem_conduz_vem_quando_ele_nao_esta_entre_os_participantes():
    """Mutante: não mandar o nome de quem conduz."""
    reunioes = [_reuniao("FORA_DA_LISTA", "PROGRAMADA"), _reuniao("NA_LISTA", "PROGRAMADA")]
    vinculos = [
        _vinculo("FORA_DA_LISTA", QUEM_VE),
        _vinculo("NA_LISTA", QUEM_VE),
        _vinculo("NA_LISTA", QUEM_CONDUZ),
    ]

    linhas = _pedir(QUEM_VE, _banco(reunioes, vinculos))

    assert linhas["FORA_DA_LISTA"]["facilitador_nome"] == "Pessoa que Conduz"
    # Na lista, o nome já vem entre os participantes.
    assert linhas["NA_LISTA"]["facilitador_nome"] is None


# ─── incluir_abertas ─────────────────────────────────────────────────────────


def test_incluir_abertas_traz_a_ata_aberta_de_antes_da_janela():
    """Mutante: ignorar o `incluir_abertas`."""
    reunioes = [
        _reuniao("ABERTA_ANTIGA", "AGUARDANDO_VALIDACAO", data=_dia(-120)),
        _reuniao("FECHADA_ANTIGA", "ASSINADA", data=_dia(-120)),
        _reuniao("NA_JANELA", "PROGRAMADA", data=_dia(5)),
    ]
    vinculos = [_vinculo(r["id_reuniao"], QUEM_VE) for r in reunioes]
    banco = _banco(reunioes, vinculos)
    janela = {"data_inicio": _dia(-90), "data_fim": _dia(60)}

    assert set(_pedir(QUEM_VE, banco, **janela)) == {"NA_JANELA"}
    assert set(_pedir(QUEM_VE, banco, **janela, incluir_abertas="true")) == {"NA_JANELA", "ABERTA_ANTIGA"}
