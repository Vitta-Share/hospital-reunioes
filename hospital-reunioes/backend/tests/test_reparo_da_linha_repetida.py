"""Issue #2353: a Pendência repetida do RHID na Reunião Mensal de 27/11.

O reparo da #2343 acrescentou ao quadro, como Ação de todos, o que a Ata já
tinha como Rotina semanal de todos. O comando tira a linha repetida (a última
do quadro), cancela as Pendências dela pelo Cancelar de sempre, encerra a
Rotina sem dono da linha de todos que já tem a Rotina de cada pessoa e grava o
card Ações com a conta que sobra.
"""

from __future__ import annotations

import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(__file__))

from test_pendencia_nasce_no_envio import _sb  # noqa: E402
from test_reparo_da_liberacao import CAROLINE, ZERAR, _ComRpc  # noqa: E402

from app import dependencies  # noqa: E402
from app.services import aceite_service  # noqa: E402
from app.services.reparo_da_linha_repetida import ReparoRecusadoError, main, reparar  # noqa: E402

RHID_ROTINA = {
    "acao": "Entrar no aplicativo de ponto (RHID) segunda, quarta e sexta para tratar o ponto dos liderados",
    "responsavel": "Todos os participantes",
    "tipo": "ROTINA",
    "frequencia": "SEMANAL",
}
CONTINGENCIA = {
    "acao": "Como plano de contingência, todo colaborador que faz a gestão de uma equipe passa a entrar no RHID "
    "pelo menos às segundas e sextas-feiras para tratar o ponto dos seus liderados",
    "responsavel": "Todos os participantes",
    "tipo": "ACAO",
    "prazo": "30/11/2026",
}
PESSOAS = (("P1", "Pedro Rezende"), ("P2", "Ana Lima"))


def _pendencia(id_acao: str, posicao: int, linha: dict, dono: tuple[str, str]) -> dict:
    return {
        "id_acao": id_acao,
        "id_reuniao": "R1",
        "quadro_pos": posicao,
        "descricao_acao": linha["acao"],
        "responsavel_id": dono[0],
        "responsavel_nome": dono[1],
        "status": "PENDENTE",
        "prazo": "2026-11-30",
        "deleted_at": None,
    }


def _rotina(id_rotina: str, dono: tuple[str | None, str]) -> dict:
    return {
        "id": id_rotina,
        "id_reuniao": "R1",
        "quadro_pos": 2,
        "descricao": RHID_ROTINA["acao"],
        "responsavel_id": dono[0],
        "responsavel_nome": dono[1],
        "frequencia": "SEMANAL",
        "status": "ATIVA",
    }


def _ata_com_a_linha_repetida() -> _ComRpc:
    """A Reunião como ficou depois do reparo da #2343: 4 linhas, a 3 repete a
    Rotina da 2, e a Rotina sem dono da linha 2 ainda ativa."""
    sb = _ComRpc(_sb(status="APROVADA"))
    sb.reunioes[0]["json_ata"] = {
        "quadro_atribuicoes": [dict(ZERAR), dict(CAROLINE), dict(RHID_ROTINA), dict(CONTINGENCIA)]
    }
    sb.reunioes[0]["total_acoes"] = 6
    numero = 1272
    for posicao, linha in ((0, ZERAR), (1, CAROLINE), (3, CONTINGENCIA)):
        for dono in PESSOAS:
            sb.pendencias.append(_pendencia(f"A{numero}", posicao, linha, dono))
            numero += 1
    sb.rotinas.extend(
        [
            _rotina("ROT-P1", PESSOAS[0]),
            _rotina("ROT-P2", PESSOAS[1]),
            _rotina("ROT-TODOS", (None, "Todos os participantes")),
        ]
    )
    return sb


def _status_por_posicao(sb, posicao: int) -> dict[str, str]:
    return {p["id_acao"]: p["status"] for p in sb.pendencias if p["quadro_pos"] == posicao}


def test_as_pendencias_da_linha_repetida_ficam_canceladas_com_a_anotacao_no_historico():
    sb = _ata_com_a_linha_repetida()

    reparar(sb, "R1", acao=CONTINGENCIA["acao"], aplicar=True)

    assert _status_por_posicao(sb, 3) == {"A1276": "CANCELADO", "A1277": "CANCELADO"}
    assert sorted(h["p_id_acao"] for h in sb.pendencia_historico) == ["A1276", "A1277"]
    assert all("#2353" in h["p_autor_nome"] for h in sb.pendencia_historico)
    assert all("repet" in h["p_anotacao"] for h in sb.pendencia_historico)
    # As das outras linhas não mudam, e nada apaga Pendência (ADR 0098, decisão 6).
    assert set(_status_por_posicao(sb, 0).values()) == {"PENDENTE"}
    assert set(_status_por_posicao(sb, 1).values()) == {"PENDENTE"}
    assert {p["deleted_at"] for p in sb.pendencias} == {None}


def test_a_linha_repetida_sai_do_quadro_da_ata_e_as_outras_ficam_na_mesma_posicao():
    sb = _ata_com_a_linha_repetida()

    reparar(sb, "R1", acao=CONTINGENCIA["acao"], aplicar=True)

    # A tela e o PDF da Ata leem o quadro do `json_ata`.
    quadro = sb.reunioes[0]["json_ata"]["quadro_atribuicoes"]
    assert [linha["acao"] for linha in quadro] == [ZERAR["acao"], CAROLINE["acao"], RHID_ROTINA["acao"]]


def test_a_rotina_sem_dono_da_linha_de_todos_fica_encerrada_e_as_de_cada_pessoa_continuam_ativas():
    sb = _ata_com_a_linha_repetida()

    reparar(sb, "R1", acao=CONTINGENCIA["acao"], aplicar=True)

    assert {r["id"]: r["status"] for r in sb.rotinas} == {
        "ROT-P1": "ATIVA",
        "ROT-P2": "ATIVA",
        "ROT-TODOS": "ENCERRADA",
    }
    sem_dono = next(r for r in sb.rotinas if r["id"] == "ROT-TODOS")
    assert sem_dono["encerrada_por_nome"] == "Reparo da issue #2353"
    assert sem_dono["anotacao_encerramento"]
    assert sem_dono["encerrada_em"]


def test_sem_a_rotina_de_cada_pessoa_a_rotina_sem_dono_continua_ativa():
    sb = _ata_com_a_linha_repetida()
    sb.rotinas[:] = [r for r in sb.rotinas if r["id"] == "ROT-TODOS"]

    reparar(sb, "R1", acao=CONTINGENCIA["acao"], aplicar=True)

    assert [r["status"] for r in sb.rotinas] == ["ATIVA"]


@pytest.mark.parametrize("falta", ["sem a Rotina de P2", "com a Rotina de P2 ENCERRADA"])
def test_com_a_rotina_de_so_parte_das_pessoas_a_rotina_sem_dono_continua_ativa(falta):
    sb = _ata_com_a_linha_repetida()
    if falta == "sem a Rotina de P2":
        sb.rotinas[:] = [r for r in sb.rotinas if r["id"] != "ROT-P2"]
    else:
        next(r for r in sb.rotinas if r["id"] == "ROT-P2")["status"] = "ENCERRADA"

    relatorio = reparar(sb, "R1", acao=CONTINGENCIA["acao"], aplicar=True)

    assert relatorio.rotinas_encerradas == []
    assert next(r for r in sb.rotinas if r["id"] == "ROT-TODOS")["status"] == "ATIVA"


def test_o_card_acoes_e_o_contador_ficam_com_as_acoes_que_sobram():
    sb = _ata_com_a_linha_repetida()

    reparar(sb, "R1", acao=CONTINGENCIA["acao"], aplicar=True)

    # 2 Ações de todos, 2 participantes no roster: uma por pessoa (68 com os 34).
    assert sb.reunioes[0]["total_acoes"] == 4
    assert aceite_service.progresso_pendencias(sb, "R1") == {"pendencias_criadas": 4, "total_acoes": 4}


def test_rodar_o_reparo_de_novo_nao_muda_nada():
    sb = _ata_com_a_linha_repetida()
    reparar(sb, "R1", acao=CONTINGENCIA["acao"], aplicar=True)
    reuniao, pendencias, rotinas = dict(sb.reunioes[0]), [dict(p) for p in sb.pendencias], [dict(r) for r in sb.rotinas]

    segundo = reparar(sb, "R1", acao=CONTINGENCIA["acao"], aplicar=True)

    assert sb.reunioes[0] == reuniao
    assert sb.pendencias == pendencias
    assert sb.rotinas == rotinas
    assert len(sb.pendencia_historico) == 2
    assert (segundo.linha_tirada, segundo.canceladas, segundo.rotinas_encerradas) == (None, [], [])


def test_sem_aplicar_o_reparo_so_mostra_o_que_faria():
    sb = _ata_com_a_linha_repetida()
    reuniao, pendencias, rotinas = dict(sb.reunioes[0]), [dict(p) for p in sb.pendencias], [dict(r) for r in sb.rotinas]

    previa = reparar(sb, "R1", acao=CONTINGENCIA["acao"])

    assert sb.reunioes[0] == reuniao
    assert sb.pendencias == pendencias
    assert sb.rotinas == rotinas
    assert sb.pendencia_historico == []
    assert (previa.linha_tirada, sorted(previa.canceladas), previa.rotinas_encerradas, previa.total_acoes) == (
        3,
        ["A1276", "A1277"],
        ["ROT-TODOS"],
        4,
    )


@pytest.mark.parametrize("status", ["AGUARDANDO_VALIDACAO", "AGUARDANDO_ASSINATURA", "PROCESSANDO"])
def test_ata_que_nao_esta_aprovada_e_recusada_sem_gravar_nada(status):
    sb = _ata_com_a_linha_repetida()
    sb.reunioes[0]["status_ata"] = status

    with pytest.raises(ReparoRecusadoError):
        reparar(sb, "R1", acao=CONTINGENCIA["acao"], aplicar=True)

    assert len(sb.reunioes[0]["json_ata"]["quadro_atribuicoes"]) == 4
    assert {p["status"] for p in sb.pendencias} == {"PENDENTE"}
    assert {r["status"] for r in sb.rotinas} == {"ATIVA"}


def test_a_linha_que_nao_e_a_ultima_do_quadro_e_recusada():
    sb = _ata_com_a_linha_repetida()

    # Tirar uma linha do meio mudaria a posição das seguintes, que é a chave
    # das Pendências e das Rotinas.
    with pytest.raises(ReparoRecusadoError):
        reparar(sb, "R1", acao=CAROLINE["acao"], aplicar=True)

    assert len(sb.reunioes[0]["json_ata"]["quadro_atribuicoes"]) == 4
    assert sb.pendencia_historico == []


def test_a_linha_de_rotina_e_recusada():
    sb = _ata_com_a_linha_repetida()
    sb.reunioes[0]["json_ata"]["quadro_atribuicoes"].pop()

    with pytest.raises(ReparoRecusadoError):
        reparar(sb, "R1", acao=RHID_ROTINA["acao"], aplicar=True)

    assert len(sb.reunioes[0]["json_ata"]["quadro_atribuicoes"]) == 3


def test_o_comando_mostra_a_previa_e_so_grava_com_aplicar(monkeypatch, capsys):
    sb = _ata_com_a_linha_repetida()
    monkeypatch.setattr(dependencies, "get_supabase_client", lambda: sb)

    assert main(["R1", "--acao", CONTINGENCIA["acao"]]) == 0
    previa = capsys.readouterr().out
    assert len(sb.reunioes[0]["json_ata"]["quadro_atribuicoes"]) == 4

    assert main(["R1", "--acao", CONTINGENCIA["acao"], "--aplicar"]) == 0
    aplicado = capsys.readouterr().out

    assert "tiraria do quadro a linha 3" in previa
    assert "cancelaria 2 Pendência(s): A1276, A1277" in previa
    assert "encerraria 1 Rotina(s) sem dono: ROT-TODOS" in previa
    assert "gravaria 4 no card Ações da Reunião" in previa
    assert "cancelou 2 Pendência(s)" in aplicado
    assert len(sb.reunioes[0]["json_ata"]["quadro_atribuicoes"]) == 3


def test_o_comando_recusado_sai_com_erro(monkeypatch, capsys):
    sb = _ata_com_a_linha_repetida()
    sb.reunioes[0]["status_ata"] = "AGUARDANDO_ASSINATURA"
    monkeypatch.setattr(dependencies, "get_supabase_client", lambda: sb)

    assert main(["R1", "--acao", CONTINGENCIA["acao"], "--aplicar"]) == 1
    assert "recusado" in capsys.readouterr().out
