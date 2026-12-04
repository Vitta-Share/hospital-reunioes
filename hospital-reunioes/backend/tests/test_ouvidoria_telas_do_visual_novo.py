"""O que as telas da Ouvidoria no visual novo pedem ao servidor (issue #2407).

A linha da fila diz o canal ("Telefone", "QR do quarto 214"), o Painel conta
o total de casos de cada área em 90 dias e as Avaliações desenham a contagem
de cada nota. Cada um é um campo novo numa resposta que já existe.
"""

from __future__ import annotations

import datetime as dt
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


class TestOCanalNaLinhaDaFila:
    """O índice devolve `canal` e `canal_ponto` só para o Perfil da Ouvidoria."""

    def test_a_ouvidoria_le_o_canal_e_o_ponto_na_fila(self, monkeypatch):
        from test_ouvidoria_sigilo import OUVIDOR, _client, _manifestacao, _SupabaseFake

        caso = _manifestacao(7, canal="qr", canal_ponto="quarto-214")
        client, _ = _client(monkeypatch, OUVIDOR, _SupabaseFake([caso]))

        linha = client.get("/api/ouvidoria/protocolos").json()["protocolos"][0]

        assert linha["canal"] == "qr"
        assert linha["canal_ponto"] == "quarto-214"

    def test_quem_esta_fora_da_ouvidoria_nao_recebe_o_canal(self, monkeypatch):
        from test_ouvidoria_sigilo import SECRETARIA, _client, _manifestacao, _SupabaseFake

        caso = _manifestacao(7, tipo_manifestacao="reclamacao", canal="telefone", canal_ponto="quarto-214")
        client, _ = _client(monkeypatch, SECRETARIA, _SupabaseFake([caso]))

        resposta = client.get("/api/ouvidoria/protocolos")

        linha = resposta.json()["protocolos"][0]
        assert "canal" not in linha
        assert "canal_ponto" not in linha
        assert "quarto-214" not in resposta.text


class TestComOsArquivadosNaFila:
    """O filtro "Com os arquivados" pede `arquivados=todos`, que mistura os dois
    mundos: cada linha diz se está no Arquivo, para a tela pô-la no grupo
    Arquivados com o Desarquivar, e não em Encerrados com o Arquivar."""

    def test_cada_linha_de_todos_diz_se_esta_no_arquivo(self, monkeypatch):
        from test_ouvidoria_arquivo import _caso, _client

        client, _ = _client(
            monkeypatch,
            casos=[_caso(7), _caso(8, arquivada_em="2026-08-25T17:00:01+00:00", arquivada_por="P10")],
        )

        linhas = client.get("/api/ouvidoria/protocolos", params={"arquivados": "todos"}).json()["protocolos"]

        assert {linha["protocolo"]: linha["arquivado"] for linha in linhas} == {"2026-0007": False, "2026-0008": True}


class TestAvaliacoesPorNota:
    """`/avaliacoes/numeros` devolve `por_nota`: a contagem de cada nota de 1 a 5."""

    def test_conta_cada_nota_de_5_a_1_com_zero_na_que_nao_veio(self):
        from zoneinfo import ZoneInfo

        from app.services import ouvidoria_avaliacoes

        def avaliacao(nota: int) -> dict:
            return {"nota": nota, "ponto_id": None, "pediu_retorno": False, "criada_em": "2026-11-10T13:00:00+00:00"}

        linhas = [avaliacao(5), avaliacao(5), avaliacao(4), avaliacao(1), avaliacao(5)]
        numeros = ouvidoria_avaliacoes.numeros(
            linhas, [], dt.date(2026, 11, 1), dt.date(2026, 11, 30), ZoneInfo("America/Sao_Paulo")
        )

        assert numeros["por_nota"] == [
            {"nota": 5, "volume": 3},
            {"nota": 4, "volume": 1},
            {"nota": 3, "volume": 0},
            {"nota": 2, "volume": 0},
            {"nota": 1, "volume": 1},
        ]
