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

from app.services import aceite_service  # noqa: E402
from app.services.reparo_da_liberacao import ReparoRecusado, reparar  # noqa: E402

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
    "meta_entregavel": "Ponto dos liderados tratado no RHID toda segunda e sexta-feira",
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
