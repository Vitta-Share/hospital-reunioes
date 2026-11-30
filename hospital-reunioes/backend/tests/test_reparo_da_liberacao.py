"""Issue #2343: o reparo da Ata APROVADA cuja linha de "Todos os participantes"
nasceu sem vínculo.

O PR #2329 fez a linha de todos nascer uma Pendência por Participante, mas a
Ata que já estava APROVADA não passa de novo pela liberação: nem o Reenviar nem
a reconciliação das 5h30 olham para ela. O comando de reparo roda a liberação
pelo serviço de sempre, acrescenta ao quadro a ação que faltou e cancela a
Pendência órfã, sem duplicar nada quando roda de novo.
"""

from __future__ import annotations

import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(__file__))

from test_pendencia_nasce_no_envio import _Result, _sb, _SupabaseMock  # noqa: E402

from app import dependencies  # noqa: E402
from app.services import aceite_service  # noqa: E402
from app.services.reparo_da_liberacao import ReparoRecusadoError, main, reparar  # noqa: E402

ZERAR = {
    "acao": "Zerar as pendências na plataforma",
    "responsavel": "Todos os participantes",
    "prazo": "11/12/2026",
    "tipo": "ACAO",
}
CAROLINE = {
    "acao": "Enviar à Dra. Caroline a lista com nome e cargo da equipe direta que coordena",
    "responsavel": "Todos os participantes",
    "prazo": "02/12/2026",
    "tipo": "ACAO",
}
RHID = {
    "acao": "Tratar o ponto dos liderados no RHID às segundas e sextas-feiras",
    "prazo": "30/11/2026",
    "entregavel": "Ponto dos liderados tratado no RHID toda segunda e sexta-feira",
}


class _ComRpc(_SupabaseMock):
    """O mock do envio com a função `registrar_acao_da_pendencia` do Postgres
    (migration 169): troca o status se ele ainda é o esperado e grava o
    evento no histórico."""

    def __init__(self, base: _SupabaseMock):
        super().__init__(**vars(base))
        self.pendencia_historico: list = []

    def rpc(self, nome: str, params: dict):
        assert nome == "registrar_acao_da_pendencia", nome
        sb = self

        class _Chamada:
            def execute(self):
                for p in sb.pendencias:
                    if p["id_acao"] == params["p_id_acao"] and p.get("status") == params["p_status_esperado"]:
                        p["status"] = params["p_status_novo"]
                        sb.pendencia_historico.append(dict(params))
                return _Result(data=None)

        return _Chamada()


def _orfa(id_acao: str, posicao: int, linha: dict) -> dict:
    """A Pendência que a liberação de antes do #2329 deixou sem vínculo."""
    return {
        "id_acao": id_acao,
        "id_reuniao": "R1",
        "quadro_pos": posicao,
        "descricao_acao": linha["acao"],
        "responsavel_nome": "Todos os participantes",
        "responsavel_id": None,
        "status": "PENDENTE",
        "deleted_at": None,
    }


def _ata_aprovada_com_orfas() -> _ComRpc:
    sb = _ComRpc(_sb(status="APROVADA"))
    sb.reunioes[0]["json_ata"] = {"quadro_atribuicoes": [dict(CAROLINE), dict(ZERAR)]}
    sb.pendencias.extend([_orfa("A1271", 0, CAROLINE), _orfa("A1270", 1, ZERAR)])
    return sb


def _por_pessoa(sb) -> list[tuple]:
    return sorted(
        (p["quadro_pos"], p["responsavel_id"], p["responsavel_nome"]) for p in sb.pendencias if p["responsavel_id"]
    )


def test_reparo_cria_a_pendencia_de_cada_participante_na_linha_de_todos(monkeypatch):
    sb = _ata_aprovada_com_orfas()

    reparar(sb, "R1", aplicar=True)

    assert _por_pessoa(sb) == [
        (0, "P1", "Pedro Rezende"),
        (0, "P2", "Ana Lima"),
        (1, "P1", "Pedro Rezende"),
        (1, "P2", "Ana Lima"),
    ]


def test_reparo_cancela_as_orfas_da_linha_de_todos_com_a_anotacao_no_historico():
    sb = _ata_aprovada_com_orfas()

    reparar(sb, "R1", aplicar=True)

    orfas = {p["id_acao"]: p["status"] for p in sb.pendencias if p["responsavel_id"] is None}
    assert orfas == {"A1271": "CANCELADO", "A1270": "CANCELADO"}
    assert sorted(h["p_id_acao"] for h in sb.pendencia_historico) == ["A1270", "A1271"]
    assert all("#2343" in h["p_anotacao"] for h in sb.pendencia_historico)
    # Nada apaga Pendência (ADR 0098, decisão 6): a órfã fica, cancelada.
    assert [p["deleted_at"] for p in sb.pendencias if p["responsavel_id"] is None] == [None, None]


def test_a_acao_que_faltou_entra_no_quadro_e_nasce_para_cada_participante():
    sb = _ata_aprovada_com_orfas()

    reparar(sb, "R1", acao_nova=dict(RHID), aplicar=True)

    quadro = sb.reunioes[0]["json_ata"]["quadro_atribuicoes"]
    assert len(quadro) == 3
    assert quadro[2]["acao"] == RHID["acao"]
    assert quadro[2]["responsavel"] == "Todos os participantes"
    nascidas = [p for p in sb.pendencias if p["quadro_pos"] == 2]
    assert sorted(p["responsavel_id"] for p in nascidas) == ["P1", "P2"]
    assert {p["prazo"] for p in nascidas} == {"2026-11-30"}
    assert {p["meta_entregavel"] for p in nascidas} == {RHID["entregavel"]}


def test_o_contador_de_pendencias_criadas_bate_depois_do_reparo():
    sb = _ata_aprovada_com_orfas()

    reparar(sb, "R1", acao_nova=dict(RHID), aplicar=True)

    assert aceite_service.progresso_pendencias(sb, "R1") == {"pendencias_criadas": 6, "total_acoes": 6}


def test_o_comando_poe_o_entregavel_na_linha_da_ata_e_na_pendencia(monkeypatch):
    sb = _ata_aprovada_com_orfas()
    monkeypatch.setattr(dependencies, "get_supabase_client", lambda: sb)

    saida = main(
        ["R1", "--acao", RHID["acao"], "--prazo", RHID["prazo"], "--entregavel", RHID["entregavel"], "--aplicar"]
    )

    assert saida == 0
    linha = sb.reunioes[0]["json_ata"]["quadro_atribuicoes"][2]
    # A linha da Ata (tela e PDF) lê `objetivo_meta or entregavel`.
    assert linha["entregavel"] == "Ponto dos liderados tratado no RHID toda segunda e sexta-feira"
    nascidas = [p for p in sb.pendencias if p["quadro_pos"] == 2]
    assert {p["meta_entregavel"] for p in nascidas} == {
        "Ponto dos liderados tratado no RHID toda segunda e sexta-feira"
    }


def test_o_card_acoes_da_reuniao_deixa_de_mostrar_zero():
    sb = _ata_aprovada_com_orfas()
    sb.reunioes[0]["total_acoes"] = 0

    reparar(sb, "R1", acao_nova=dict(RHID), aplicar=True)

    # 3 ações de todos, 2 participantes no roster: uma por pessoa.
    assert sb.reunioes[0]["total_acoes"] == 6


def test_sem_aplicar_o_card_acoes_fica_como_estava():
    sb = _ata_aprovada_com_orfas()
    sb.reunioes[0]["total_acoes"] = 0

    previa = reparar(sb, "R1", acao_nova=dict(RHID))

    assert sb.reunioes[0]["total_acoes"] == 0
    assert previa.total_acoes == 6


def test_rodar_o_reparo_de_novo_nao_duplica_nada():
    sb = _ata_aprovada_com_orfas()
    reparar(sb, "R1", acao_nova=dict(RHID), aplicar=True)
    pendencias = [dict(p) for p in sb.pendencias]

    segundo = reparar(sb, "R1", acao_nova=dict(RHID), aplicar=True)

    assert len(sb.reunioes[0]["json_ata"]["quadro_atribuicoes"]) == 3
    assert sb.pendencias == pendencias
    assert len(sb.pendencia_historico) == 2
    assert (segundo.criadas, segundo.canceladas, segundo.acao_acrescentada) == (0, [], False)


def test_sem_aplicar_o_reparo_so_conta_o_que_faria():
    sb = _ata_aprovada_com_orfas()
    quadro_antes = [dict(linha) for linha in sb.reunioes[0]["json_ata"]["quadro_atribuicoes"]]

    previa = reparar(sb, "R1", acao_nova=dict(RHID))

    assert sb.reunioes[0]["json_ata"]["quadro_atribuicoes"] == quadro_antes
    assert [p["id_acao"] for p in sb.pendencias] == ["A1271", "A1270"]
    assert {p["status"] for p in sb.pendencias} == {"PENDENTE"}
    assert (previa.criadas, sorted(previa.canceladas), previa.acao_acrescentada) == (6, ["A1270", "A1271"], True)


@pytest.mark.parametrize("status", ["AGUARDANDO_VALIDACAO", "AGUARDANDO_ASSINATURA", "PROCESSANDO"])
def test_ata_que_nao_esta_aprovada_fica_com_o_fluxo_de_sempre(status):
    sb = _ata_aprovada_com_orfas()
    sb.reunioes[0]["status_ata"] = status

    with pytest.raises(ReparoRecusadoError):
        reparar(sb, "R1", acao_nova=dict(RHID), aplicar=True)

    assert len(sb.pendencias) == 2
    assert len(sb.reunioes[0]["json_ata"]["quadro_atribuicoes"]) == 2


def test_sem_ninguem_no_roster_a_orfa_nao_e_cancelada():
    sb = _ata_aprovada_com_orfas()
    sb.reuniao_participantes.clear()

    relatorio = reparar(sb, "R1", aplicar=True)

    assert {p["status"] for p in sb.pendencias} == {"PENDENTE"}
    assert relatorio.canceladas == []
