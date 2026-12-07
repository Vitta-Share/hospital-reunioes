# As fixtures importadas de test_rotina_verificacao entram como parâmetro.
# ruff: noqa: F811
"""A lista de Rotinas e os números da faixa no visual novo (issue #2406).

Cada Rotina traz o selo pelo ciclo em aberto mais antigo (o Nível do prazo do
servidor), os últimos ciclos (realizada, não realizada, atrasada) e se está no
nome de quem pede. `GET /rotinas/numeros` dá a frase da faixa e os três
cartões: ciclos vencidos, vencem hoje e realizadas em 90 dias.
"""

from __future__ import annotations

import os
import sys
from datetime import timedelta

import pytest

sys.path.insert(0, os.path.dirname(__file__))

from test_rotina_verificacao import (  # noqa: E402, F401
    ADMIN,
    ANA,
    PEDRO,
    RT1,
    D,
    _sb_com_rotina,
    cliente_das_rotinas,
    hoje,
)

RT2 = "00000000-0000-0000-0000-0000000000a2"


def _marcar(sb, inicio: str, resultado: str) -> None:
    sb.rotina_verificacoes.append(
        {
            "rotina_id": RT1,
            "ciclo_inicio": inicio,
            "ciclo_fim": _fim(inicio),
            "resultado": resultado,
            "anotacao": None if resultado == "REALIZADA" else "Faltou gente.",
            "atrasada": False,
            "marcada_por_id": "P2",
            "marcada_por_nome": "Ana Lima",
        }
    )


def _fim(inicio: str) -> str:
    return (D(inicio) + timedelta(days=6)).isoformat()


def _rotina(client) -> dict:
    r = client.get("/api/rotinas")
    assert r.status_code == 200, r.text
    [rotina] = r.json()
    return rotina


@pytest.fixture
def com_historico():
    """A semanal da Ana começou em 23/11: realizada, não realizada e um ciclo
    que fechou sem marcação."""
    sb = _sb_com_rotina()
    _marcar(sb, "2026-11-23", "REALIZADA")
    _marcar(sb, "2026-11-30", "NAO_REALIZADA")
    return sb


def test_os_ultimos_ciclos_em_ordem_com_o_atrasado(cliente_das_rotinas, hoje, com_historico):
    hoje["valor"] = D("2026-12-16")

    rotina = _rotina(cliente_das_rotinas(com_historico, ANA))

    # O ciclo de agora, ainda em aberto, não entra: não é histórico.
    assert rotina["ultimos_ciclos"] == ["realizada", "nao_realizada", "atrasada"]


def test_os_ultimos_ciclos_param_em_seis(cliente_das_rotinas, hoje):
    hoje["valor"] = D("2027-02-17")
    sb = _sb_com_rotina()

    rotina = _rotina(cliente_das_rotinas(sb, ANA))

    assert rotina["ultimos_ciclos"] == ["atrasada"] * 6


@pytest.mark.parametrize(
    ("dia", "nivel", "rotulo"),
    [
        # O ciclo de 07/12 a 13/12 fechou sem marcação.
        ("2026-12-16", 5, "Ciclo vencido"),
        # O primeiro ciclo termina no domingo, 29/11.
        ("2026-11-29", 4, "Vence hoje"),
        # Quarta, 25/11: dois dias úteis até o domingo.
        ("2026-11-25", 3, "Verificar até 29/11"),
    ],
)
def test_o_selo_vem_do_ciclo_em_aberto_mais_antigo(cliente_das_rotinas, hoje, dia, nivel, rotulo):
    hoje["valor"] = D(dia)
    sb = _sb_com_rotina()

    rotina = _rotina(cliente_das_rotinas(sb, ANA))

    assert (rotina["nivel_do_prazo"], rotina["rotulo_do_selo"]) == (nivel, rotulo)


def test_rotina_mensal_longe_do_fim_fica_no_prazo(cliente_das_rotinas, hoje):
    hoje["valor"] = D("2026-12-02")
    sb = _sb_com_rotina(frequencia="MENSAL", comeca_em="2026-12-01")

    rotina = _rotina(cliente_das_rotinas(sb, ANA))

    assert (rotina["nivel_do_prazo"], rotina["rotulo_do_selo"]) == (2, "Verificar até 31/12")


@pytest.mark.parametrize(
    ("campos", "rotulo"),
    [
        ({"frequencia": None, "comeca_em": None}, "Sem prazo"),
        ({"status": "ENCERRADA", "encerrada_em": "2026-11-24"}, "Encerrada"),
    ],
)
def test_sem_frequencia_ou_encerrada_o_selo_fica_cinza(cliente_das_rotinas, hoje, campos, rotulo):
    hoje["valor"] = D("2026-12-16")
    sb = _sb_com_rotina(**campos)

    rotina = _rotina(cliente_das_rotinas(sb, PEDRO))

    assert (rotina["nivel_do_prazo"], rotina["rotulo_do_selo"]) == (0, rotulo)


def test_e_minha_so_para_o_responsavel(cliente_das_rotinas, hoje):
    hoje["valor"] = D("2026-11-25")
    sb = _sb_com_rotina()

    assert _rotina(cliente_das_rotinas(sb, ANA))["e_minha"] is True
    assert _rotina(cliente_das_rotinas(sb, PEDRO))["e_minha"] is False


# ── Os números da faixa ──────────────────────────────────────────────────────


def _com_a_do_pedro(sb, **campos) -> None:
    sb.rotinas.append(
        {
            **sb.rotinas[0],
            "id": RT2,
            "descricao": "Conferir o carrinho",
            "responsavel_id": "P1",
            "responsavel_nome": "Pedro Rezende",
            **campos,
        }
    )


def test_numeros_do_facilitador(cliente_das_rotinas, hoje, com_historico):
    hoje["valor"] = D("2026-12-13")
    # A do Pedro começa nesta semana: o ciclo de 07/12 vence hoje.
    _com_a_do_pedro(com_historico, comeca_em="2026-12-07")

    r = cliente_das_rotinas(com_historico, PEDRO).get("/api/rotinas/numeros")

    assert r.status_code == 200, r.text
    n = r.json()
    assert (n["no_meu_nome"], n["das_minhas_reunioes"]) == (1, 1)
    # A da Ana tem o ciclo de 07/12 a 13/12 vencendo hoje e nenhum vencido.
    assert (n["ciclos_vencidos"], n["vencem_hoje"]) == (0, 2)
    # Fecharam ou foram marcados: 23/11 realizada e 30/11 não realizada.
    assert n["realizadas_90_dias"] == 50


def test_numeros_contam_o_ciclo_vencido(cliente_das_rotinas, hoje, com_historico):
    hoje["valor"] = D("2026-12-16")

    n = cliente_das_rotinas(com_historico, ANA).get("/api/rotinas/numeros").json()

    assert (n["no_meu_nome"], n["das_minhas_reunioes"]) == (1, 0)
    assert (n["ciclos_vencidos"], n["vencem_hoje"]) == (1, 0)
    # Realizada, não realizada e o de 07/12 que fechou sem marcação.
    assert n["realizadas_90_dias"] == 33


def test_numeros_sem_ciclo_nenhum_deixam_a_porcentagem_vazia(cliente_das_rotinas, hoje):
    hoje["valor"] = D("2026-11-20")
    sb = _sb_com_rotina()

    n = cliente_das_rotinas(sb, ADMIN).get("/api/rotinas/numeros").json()

    assert n["realizadas_90_dias"] is None
    assert (n["no_meu_nome"], n["das_minhas_reunioes"]) == (0, 0)
