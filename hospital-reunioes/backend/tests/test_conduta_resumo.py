"""Os números do topo do Comitê de Conduta e os metadados novos das listas
(issue #2410, PRD #2342).

`GET /api/comite-de-conduta/resumo` devolve os quatro números da faixa, atrás
do portão da lista: só contagens, nenhum nome e nenhum trecho de relato. O
número das Recomendações sem decisão só sai para quem é da Direção; para os
outros, vem nulo e a tela diz "Sem acesso" (decisão de sigilo pendente).

MINHA VEZ passa a levar a categoria do caso, e a lista das Recomendações, a
categoria e se a medida já foi comunicada.
"""

from __future__ import annotations

import base64
import secrets

import pytest
from test_conduta_medida_e_retorno import (
    DIRETORIA,
    PRESIDENTE,
    ComiteEDirecao,
)
from test_conduta_voto import BASE, COORDENACAO, DE_FORA, MEMBRO

from app.config import settings
from app.services import relogio


@pytest.fixture(autouse=True)
def _chave(monkeypatch):
    monkeypatch.setattr(settings, "conduta_chave_cifra", base64.b64encode(secrets.token_bytes(32)).decode())


@pytest.fixture
def comite() -> ComiteEDirecao:
    return ComiteEDirecao()


def _na_triagem(comite: ComiteEDirecao) -> str:
    """Um caso recém-chegado, que espera a coordenação confirmar a triagem."""
    caso = comite.caso()
    comite.linha_do_caso(caso).update({"etapa": "triagem", "rito": None, "escopo": None})
    return caso


def _resumo(comite: ComiteEDirecao, pid: str):
    return comite.cliente(pid).get(f"{BASE}/resumo")


class TestResumo:
    def test_a_coordenacao_ve_os_quatro_numeros_do_topo(self, comite):
        aberto = _na_triagem(comite)
        outro = comite.caso()
        encerrado = comite.caso()
        comite.linha_do_caso(encerrado)["encerrado_em"] = "2026-11-20T12:00:00+00:00"
        especial = comite.caso()
        comite.linha_do_caso(especial).update({"rota": "especial"})

        resposta = _resumo(comite, COORDENACAO)

        assert resposta.status_code == 200, resposta.text
        corpo = resposta.json()
        minha_vez = comite.cliente(COORDENACAO).get(f"{BASE}/minha-vez").json()["itens"]
        assert corpo["esperando_voce"] == len(minha_vez) > 0
        assert corpo["casos_abertos"] == 2
        assert {aberto, outro} <= {c["id"] for c in comite.cliente(COORDENACAO).get(f"{BASE}/casos").json()["casos"]}
        assert corpo["na_rota_especial"] == 1
        assert corpo["recomendacoes_sem_decisao"] is None

    def test_esperando_vencidos_conta_so_o_que_passou_do_prazo(self, comite):
        vencido = _na_triagem(comite)
        comite.linha_do_caso(vencido)["prazo_em"] = "2020-01-10"
        _na_triagem(comite)

        corpo = _resumo(comite, COORDENACAO).json()

        assert corpo["esperando_vencidos"] == 1

    def test_o_resumo_so_leva_numeros(self, comite):
        comite.caso()

        corpo = _resumo(comite, COORDENACAO).json()

        assert set(corpo) == {
            "esperando_voce",
            "esperando_vencidos",
            "casos_abertos",
            "na_rota_especial",
            "recomendacoes_sem_decisao",
        }
        assert all(valor is None or isinstance(valor, int) for valor in corpo.values())

    @pytest.mark.parametrize("pid", [DE_FORA, PRESIDENTE, DIRETORIA])
    def test_quem_o_portao_da_lista_recusa_nao_ve_o_resumo(self, comite, pid):
        comite.caso()

        assert _resumo(comite, pid).status_code == 403

    def test_membro_sem_o_termo_assinado_nao_ve_numero_nenhum(self, comite):
        """Sem o Termo, o Comitê não mostra caso nenhum; nem a contagem da Rota Especial."""
        especial = comite.caso()
        comite.linha_do_caso(especial).update({"rota": "especial"})
        participacao = next(p for p in comite.banco.tabelas["participacoes"] if p["participante_id"] == MEMBRO)
        participacao["termo_assinado_em"] = None

        assert _resumo(comite, MEMBRO).status_code == 403

    def test_quem_e_da_comite_e_da_direcao_ve_as_recomendacoes_sem_decisao(self, comite):
        membro = next(p for p in comite.banco.tabelas["participantes"] if p["id"] == MEMBRO)
        membro["perfil_conduta"] = "diretoria_executiva"
        decidida = comite.enviado()
        comite.enviado()
        assert comite.decidir(decidida, pid=DIRETORIA).status_code == 200

        corpo = _resumo(comite, MEMBRO).json()

        assert corpo["recomendacoes_sem_decisao"] == 1


class TestCategoriaNaMinhaVez:
    def test_cada_item_da_minha_vez_leva_a_categoria_do_caso(self, comite):
        caso = _na_triagem(comite)
        comite.linha_do_caso(caso)["categoria"] = "A"

        itens = comite.cliente(COORDENACAO).get(f"{BASE}/minha-vez").json()["itens"]

        (item,) = [i for i in itens if i["id"] == caso]
        assert item["categoria"] == "A"

    def test_o_item_da_verificacao_de_retaliacao_tambem_leva_a_categoria(self):
        from app.services.conduta import triagem

        hoje = relogio.hoje()
        caso = {
            "id": "c1",
            "protocolo": "CND-1",
            "rito": "rapido",
            "categoria": "B",
            "encerrado_em": f"{hoje.isoformat()}T12:00:00+00:00",
        }

        item = triagem._item_da_verificacao(caso, "Verificar se houve retaliação", 60, hoje, lambda _dia: {})

        assert item["categoria"] == "B"


class TestListaDasRecomendacoes:
    def test_a_lista_leva_a_categoria_e_se_a_medida_foi_comunicada(self, comite):
        comunicada = comite.enviado()
        comite.linha_do_caso(comunicada)["categoria"] = "C"
        pendente = comite.enviado()
        comite.banco.tabelas.setdefault("conduta_comunicacoes_da_medida", []).append(
            {"id": "com-1", "caso_id": comunicada, "versao": 1}
        )

        itens = comite.direcao_get(PRESIDENTE, "/recomendacoes").json()["recomendacoes"]

        por_id = {i["id"]: i for i in itens}
        assert por_id[comunicada]["categoria"] == "C"
        assert por_id[comunicada]["comunicada"] is True
        assert por_id[pendente]["comunicada"] is False

    def test_a_lista_nao_leva_a_medida_recomendada(self, comite):
        comite.enviado()

        (item,) = comite.direcao_get(PRESIDENTE, "/recomendacoes").json()["recomendacoes"]

        assert "medida_recomendada" not in item
        assert set(item) == {"id", "protocolo", "categoria", "enviado_a_direcao_em", "decisao", "comunicada"}
