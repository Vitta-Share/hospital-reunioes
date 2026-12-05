"""As Pendências leem o conflito do acesso a dados (issue #2500): a numeração
`A###` que outra sessão tomou no meio vira `Conflito`, e a inserção relê e
tenta de novo; a queda do banco sobe como banco indisponível, sem nova volta.
O banco é o banco em memória da casa."""

from __future__ import annotations

import httpx
import pytest
from banco_em_memoria import Banco

from app.services import pendencia_service
from app.services.acesso_a_dados import BancoIndisponivel

LEMBRETE = {"descricao_acao": "Agenda regulatória: alvará", "responsavel_id": "p1", "prazo": "2026-12-20"}


def _banco() -> Banco:
    return Banco(
        {"pendencias": [{"id_acao": "A001", "id_reuniao": "r1", "quadro_pos": 0}]},
        unicas={"pendencias": ("id_acao",)},
    )


def test_numero_tomado_por_outra_sessao_vira_conflito_e_a_pendencia_nasce_no_seguinte(monkeypatch):
    banco = _banco()
    ler_numero = pendencia_service._get_last_id_num
    voltas = []

    def outra_sessao_grava_no_meio(supabase):
        numero = ler_numero(supabase)
        if not voltas:
            # Outra sessão grava o A002 depois da leitura e antes do insert desta.
            supabase.table("pendencias").insert({"id_acao": f"A{numero + 1:03d}", "id_reuniao": "r2"}).execute()
        voltas.append(numero)
        return numero

    monkeypatch.setattr(pendencia_service, "_get_last_id_num", outra_sessao_grava_no_meio)

    criada = pendencia_service.criar_pendencia_sem_reuniao(banco, dict(LEMBRETE))

    assert criada["id_acao"] == "A003"
    assert voltas == [1, 2]
    assert sorted(p["id_acao"] for p in banco.tabelas["pendencias"]) == ["A001", "A002", "A003"]


def test_queda_do_banco_no_insert_sobe_como_banco_indisponivel_sem_nova_volta(monkeypatch):
    banco = _banco()
    voltas = []
    monkeypatch.setattr(pendencia_service, "_get_last_id_num", lambda _s: voltas.append(1) or 1)

    def cai(_nome, _linha):
        raise httpx.ReadTimeout("timed out")

    banco.gravar = cai

    with pytest.raises(BancoIndisponivel):
        pendencia_service.criar_pendencia_sem_reuniao(banco, dict(LEMBRETE))
    assert voltas == [1]
