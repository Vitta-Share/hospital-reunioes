"""Os casos da Ouvidoria que chegaram ao Núcleo sem a sugestão do agente
(issue #2341).

Antes da correção, a notificação que nascia pela ponte da Ouvidoria não ia ao
agente de triagem. O comando de uma vez (`scripts/oneshot/
triar_casos_da_ouvidoria_no_nucleo.py`) leva ao agente os casos de origem
Ouvidoria sem sugestão e com a triagem não confirmada, uma vez cada. Quem roda
é uma pessoa, com confirmação no terminal (ADR 0082: IA só com clique humano),
dentro da cota do dia do Núcleo (ADR 0107, decisão 11).

O modelo é sempre um dublê.
"""

from __future__ import annotations

import datetime as dt
import os
import sys
from types import SimpleNamespace

import pytest
from anthropic_apoio import trocar_o_agente

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_ouvidoria_validacao_acionamento import _TabelaFake  # noqa: E402
from test_seguranca_do_paciente_agente_de_triagem import _ModeloDublado, _sugestao  # noqa: E402

from app.config import settings  # noqa: E402
from app.services.seguranca_do_paciente import agente_de_triagem  # noqa: E402
from scripts.oneshot import triar_casos_da_ouvidoria_no_nucleo as comando  # noqa: E402

SETOR_ID = "11111111-1111-1111-1111-111111111111"
# 10h de 29/11/2026 em Bangu.
AGORA = dt.datetime(2026, 11, 29, 13, 0, tzinfo=dt.UTC)
HOJE = "2026-11-29"
SUGESTAO = _sugestao()


def _notificacao(id_: str, **campos) -> dict:
    return {
        "id": id_,
        "protocolo": f"NSP-2026-{id_}",
        "origem": "ouvidoria",
        "manifestacao_id": f"manifestacao-{id_}",
        "relato": "A pulseira era de outro paciente e a técnica percebeu antes da coleta.",
        "setor_id": SETOR_ID,
        "data_ocorrencia": "2026-11-20",
        "turno": None,
        "chegou_ao_paciente": None,
        "grave_ou_morte": None,
        "percebido_ou_reclamacao": None,
        "notificante_nome": None,
        "notificante_contato": None,
        "estado": "recebida",
        "classificar_manualmente": False,
        "motivo_classificar_manualmente": None,
        "criado_em": f"2026-11-{id_[-2:]}T12:00:00+00:00",
        **campos,
    }


class _Banco:
    """O banco do Núcleo: as notificações, as triagens e a cota do dia."""

    def __init__(self, notificacoes: list[dict], triagens: list[dict] | None = None, *, usadas_hoje: int = 0):
        self.tabelas: dict[str, list[dict]] = {
            "nsp_notificacoes": notificacoes,
            "nsp_triagens": triagens or [],
            "setores": [{"id": SETOR_ID, "nome": "Laboratorio"}],
            "nsp_agente_cota": [{"dia": HOJE, "chamadas": usadas_hoje}] if usadas_hoje else [],
        }

    def table(self, nome: str):
        return _TabelaFake(nome, self.tabelas.setdefault(nome, []))

    def rpc(self, nome: str, params: dict):
        assert nome == agente_de_triagem.FUNCAO_DA_COTA
        cota = next((c for c in self.tabelas["nsp_agente_cota"] if c["dia"] == HOJE), None)
        if cota is None:
            cota = {"dia": HOJE, "chamadas": 0}
            self.tabelas["nsp_agente_cota"].append(cota)
        reservada = cota["chamadas"] < params["p_teto"]
        if reservada:
            cota["chamadas"] += 1
        return SimpleNamespace(execute=lambda: SimpleNamespace(data=[{"reservada": reservada}]))

    @property
    def triagens(self) -> list[dict]:
        return self.tabelas["nsp_triagens"]

    def notificacao(self, id_: str) -> dict:
        return next(n for n in self.tabelas["nsp_notificacoes"] if n["id"] == id_)


@pytest.fixture
def agente_ligado(monkeypatch):
    monkeypatch.setattr(settings, "anthropic_api_key", "chave-de-teste")
    monkeypatch.setattr(settings, "nsp_agente_ligado", True)


def _com_modelo(monkeypatch, *respostas) -> _ModeloDublado:
    modelo = _ModeloDublado(*respostas)
    trocar_o_agente(monkeypatch, modelo)
    return modelo


def _rodar(banco: _Banco, *argv: str, resposta: str = comando.CONFIRMACAO) -> tuple[int, list[str]]:
    perguntas: list[str] = []

    def _perguntar(texto: str) -> str:
        perguntas.append(texto)
        return resposta

    codigo = comando.main(list(argv), supabase=banco, perguntar=_perguntar, agora=AGORA)
    return codigo, perguntas


def test_so_os_casos_da_ouvidoria_sem_sugestao_e_com_a_triagem_aberta_entram():
    banco = _Banco(
        [
            _notificacao("p-01"),
            _notificacao("p-02", estado="em_triagem"),
            _notificacao("p-03"),
            _notificacao("p-04", estado="classificada"),
            _notificacao("p-05", origem="modulo"),
            _notificacao("p-06", classificar_manualmente=True, motivo_classificar_manualmente="teto"),
        ],
        triagens=[{"id": "t1", "notificacao_id": "p-03", "autor_tipo": "agente", "versao": 1}],
    )

    assert [caso["id"] for caso in comando.pendentes(banco)] == ["p-01", "p-02"]


def test_com_a_confirmacao_cada_caso_passa_pelo_agente_uma_vez(monkeypatch, agente_ligado, capsys):
    modelo = _com_modelo(monkeypatch, SUGESTAO, SUGESTAO)
    banco = _Banco([_notificacao("p-01"), _notificacao("p-02")])

    codigo, perguntas = _rodar(banco)

    assert codigo == 0
    assert len(perguntas) == 1
    assert sorted(t["notificacao_id"] for t in banco.triagens) == ["p-01", "p-02"]
    assert {t["autor_tipo"] for t in banco.triagens} == {"agente"}
    assert len(modelo.chamadas) == 2
    saida = capsys.readouterr().out
    assert "2 casos" in saida
    assert "US$" in saida

    de_novo, perguntas_de_novo = _rodar(banco)

    assert de_novo == 0
    assert perguntas_de_novo == []
    assert len(modelo.chamadas) == 2
    assert len(banco.triagens) == 2


def test_o_caso_que_o_agente_nao_triou_fica_para_classificar_manualmente_e_nao_volta(monkeypatch, agente_ligado):
    modelo = _com_modelo(monkeypatch, TimeoutError("o modelo não respondeu"))
    banco = _Banco([_notificacao("p-01")])

    assert _rodar(banco)[0] == 0
    assert banco.notificacao("p-01")["motivo_classificar_manualmente"] == "agente_fora"

    assert _rodar(banco)[1] == []
    assert len(modelo.chamadas) == 1


def test_sem_a_confirmacao_nada_e_chamado(monkeypatch, agente_ligado):
    modelo = _com_modelo(monkeypatch, SUGESTAO)
    banco = _Banco([_notificacao("p-01")])

    codigo, perguntas = _rodar(banco, resposta="nao")

    assert codigo == 1
    assert len(perguntas) == 1
    assert modelo.chamadas == []
    assert banco.triagens == []
    assert banco.notificacao("p-01")["classificar_manualmente"] is False


def test_com_o_agente_desligado_nada_e_chamado_e_nada_e_marcado(monkeypatch):
    monkeypatch.setattr(settings, "anthropic_api_key", "chave-de-teste")
    monkeypatch.setattr(settings, "nsp_agente_ligado", False)
    modelo = _com_modelo(monkeypatch, SUGESTAO)
    banco = _Banco([_notificacao("p-01")])

    codigo, perguntas = _rodar(banco)

    assert codigo == 1
    assert perguntas == []
    assert modelo.chamadas == []
    assert banco.notificacao("p-01")["classificar_manualmente"] is False


def test_o_lote_cabe_na_cota_do_dia_com_a_reserva_das_notificacoes_novas(monkeypatch, agente_ligado):
    """70 chamadas já usadas hoje: das 30 vagas, 20 ficam para o que chega
    hoje, e as 10 que sobram levam 5 casos (cada um pode refazer uma vez)."""
    modelo = _com_modelo(monkeypatch, *[SUGESTAO] * 8)
    banco = _Banco([_notificacao(f"p-{n:02d}") for n in range(1, 9)], usadas_hoje=70)

    assert _rodar(banco)[0] == 0

    assert sorted(t["notificacao_id"] for t in banco.triagens) == ["p-01", "p-02", "p-03", "p-04", "p-05"]
    assert len(modelo.chamadas) == 5
    assert banco.notificacao("p-06")["classificar_manualmente"] is False


def test_o_limite_corta_o_lote(monkeypatch, agente_ligado):
    _com_modelo(monkeypatch, *[SUGESTAO] * 3)
    banco = _Banco([_notificacao("p-01"), _notificacao("p-02"), _notificacao("p-03")])

    assert _rodar(banco, "--limite", "2")[0] == 0

    assert sorted(t["notificacao_id"] for t in banco.triagens) == ["p-01", "p-02"]


def test_a_cota_que_acaba_no_meio_para_o_lote_sem_marcar_o_resto(monkeypatch, agente_ligado):
    """Outra notificação gastou vagas enquanto o lote rodava: o comando para
    antes de o agente marcar o caso por teto."""
    modelo = _com_modelo(monkeypatch, SUGESTAO, SUGESTAO)
    banco = _Banco([_notificacao("p-01"), _notificacao("p-02")], usadas_hoje=76)
    reservar_original = banco.rpc

    def _rpc_com_outra_notificacao(nome, params):
        resposta = reservar_original(nome, params)
        banco.tabelas["nsp_agente_cota"][0]["chamadas"] = 99
        return resposta

    banco.rpc = _rpc_com_outra_notificacao

    assert _rodar(banco)[0] == 0

    assert [t["notificacao_id"] for t in banco.triagens] == ["p-01"]
    assert len(modelo.chamadas) == 1
    assert banco.notificacao("p-02")["classificar_manualmente"] is False
