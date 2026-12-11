"""O envio da Ouvidoria ao Núcleo leva a data do ocorrido e o plantão (issue
#2531, PRD #2475). Sem a data do ocorrido, a notificação fica com a data
marcada como "não informado", nunca com a data de abertura; o plantão da
madrugada chega ao Núcleo; e o que a manifestação não traz vira "não
informado" pela regra única dos Dados mínimos na origem Ouvidoria, sem travar
o envio.

O banco é o dublê de `test_nsp_caso_vindo_da_ouvidoria`.
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_nsp_caso_vindo_da_ouvidoria import (  # noqa: E402, F401
    SETOR_ID,
    _banco,
    _client,
    _paragrafo,
    _reset_rate_limiter,
    emails,
)
from test_ouvidoria_nucleo_seguranca_paciente import _caso  # noqa: E402

from app.services.seguranca_do_paciente import dados_minimos  # noqa: E402

MOTIVO = "O manifestante não lembra o dia."


def _enviar(client, dados: dict | None = None):
    corpo = None if dados is None else {"dados_minimos": dados}
    return client.post("/api/ouvidoria/manifestacoes/uuid-7/nsp", json=corpo)


def _notificacao(supabase) -> dict:
    assert len(supabase.notificacoes_do_nucleo) == 1
    return supabase.notificacoes_do_nucleo[0]


class TestADataDoOcorrido:
    def test_sem_data_do_ocorrido_a_notificacao_fica_com_a_data_nao_informada_e_nunca_a_de_abertura(self, monkeypatch):
        caso = _caso(setor_id=SETOR_ID, data_ocorrencia=None, data_abertura="2026-08-20")
        client, supabase = _client(monkeypatch, _banco(caso))

        r = _enviar(client, {"nao_informados": {"data": MOTIVO}})

        assert r.status_code == 200, r.text
        notificacao = _notificacao(supabase)
        assert notificacao["data_ocorrencia"] is None
        assert dados_minimos.estados(notificacao, paciente=None)["data"] == dados_minimos.NAO_INFORMADO

    def test_a_data_que_o_ouvidor_escreveu_na_janela_nao_vira_nao_informado(self, monkeypatch):
        caso = _caso(setor_id=SETOR_ID, data_ocorrencia=None, data_abertura="2026-08-20")
        client, supabase = _client(monkeypatch, _banco(caso))

        r = _enviar(client, {"completados": {"data": "noite de 12/11"}})

        assert r.status_code == 200, r.text
        notificacao = _notificacao(supabase)
        assert notificacao["data_ocorrencia"] is None
        assert notificacao["dados_da_ouvidoria"]["completados"] == {"data": "noite de 12/11"}
        assert "data" not in (notificacao.get("nao_informados") or [])

    def test_com_data_do_ocorrido_a_notificacao_leva_essa_data(self, monkeypatch):
        caso = _caso(setor_id=SETOR_ID, data_ocorrencia="2026-08-13", data_abertura="2026-08-20")
        client, supabase = _client(monkeypatch, _banco(caso))

        assert _enviar(client).status_code == 200

        assert _notificacao(supabase)["data_ocorrencia"] == "2026-08-13"


class TestOPlantao:
    def test_o_plantao_da_madrugada_chega_ao_nucleo(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_caso(setor_id=SETOR_ID, periodo="madrugada")))

        assert _enviar(client).status_code == 200

        assert _notificacao(supabase)["turno"] == "madrugada"

    def test_sem_plantao_o_envio_nao_trava_e_o_plantao_fica_nao_informado(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_caso(setor_id=SETOR_ID, periodo=None)))

        r = _enviar(client)

        assert r.status_code == 200, r.text
        notificacao = _notificacao(supabase)
        assert notificacao["turno"] is None
        assert dados_minimos.estados(notificacao, paciente=None)["plantao"] == dados_minimos.NAO_INFORMADO


class TestOKitDeConhecimento:
    def test_o_kit_da_ouvidoria_diz_que_a_data_de_abertura_nao_entra_e_que_a_madrugada_chega(self):
        trecho = _paragrafo("ouvidoria.md", "COMPLETAR PARA ENCAMINHAR")
        for termo in (
            "a data de abertura nunca entra no lugar da data do ocorrido",
            "o plantão, inclusive o da madrugada",
            "a data do ocorrido e o plantão que o caso não trouxer chegam marcados como não informados",
        ):
            assert termo in trecho, termo
