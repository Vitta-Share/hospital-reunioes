"""O Código da gravação no depoimento e na reunião do Comitê de Conduta
(issue #2602, ADR 0115, decisão 2).

O sorteio mora no banco (migration 255, provada em
`test_conduta_codigo_da_gravacao_migration_banco.py`); aqui o dublê do banco
recebe o código como o trigger daria, e se prova:

- o cartão do depoimento e a tela da reunião mostram o código só a quem abre
  o caso, e o portão nega os outros;
- depois de "CONCLUIR DEPOIMENTO" ou "CONCLUIR REUNIÃO" o código some da tela
  e não casa mais gravação;
- o kit de conhecimento diz o comportamento novo.

O e-mail sem o código fica em `test_conduta_avisos.py`.
"""

from __future__ import annotations

import pytest
from test_conduta_ata import (  # noqa: F401 (as fixtures entram pelo import)
    ComiteDaAta,
    _chave,
    clicksign,
    modelo,
)
from test_conduta_depoimentos import (
    COORDENACAO,
    DE_FORA,
    DECLARACOES,
    MEMBRO,
    Comite,
    _concluir,
    _marcar,
    _tres_arquivos,
)

from app.services.conduta import depoimentos
from app.services.conhecimento import CONHECIMENTO_DIR

# Códigos que passam no Luhn (o último número confere os quatro primeiros).
DO_DEPOIMENTO = "C-48272"
DA_REUNIAO = "C-12344"


def _com_codigo(comite: Comite, dep: str, codigo: str = DO_DEPOIMENTO) -> None:
    """O que o trigger da migration 255 faz quando o depoimento nasce."""
    next(d for d in comite.banco.tabelas["conduta_depoimentos"] if d["id"] == dep)["codigo_gravacao"] = codigo


@pytest.fixture
def comite() -> Comite:
    return Comite()


class TestNoCartaoDoDepoimento:
    def test_o_cartao_do_depoimento_em_aberto_mostra_o_codigo(self, comite):
        caso = comite.caso()
        dep = comite.depoimento(caso)
        _com_codigo(comite, dep)

        assert comite.cartao(MEMBRO, caso, dep)["codigo_gravacao"] == DO_DEPOIMENTO

    def test_quem_nao_abre_o_caso_nao_ve_o_codigo(self, comite):
        caso = comite.caso()
        dep = comite.depoimento(caso)
        _com_codigo(comite, dep)

        resposta = comite.cliente(DE_FORA).get(f"/api/comite-de-conduta/casos/{caso}")

        assert resposta.status_code == 403
        assert DO_DEPOIMENTO not in resposta.text

    def test_o_depoimento_concluido_nao_mostra_mais_o_codigo(self, comite):
        caso = comite.caso()
        dep = comite.depoimento(caso)
        _com_codigo(comite, dep)
        _tres_arquivos(comite, caso, dep)
        for item in DECLARACOES:
            _marcar(comite, MEMBRO, caso, dep, item)
        assert _concluir(comite, MEMBRO, caso, dep).status_code == 200

        assert comite.cartao(COORDENACAO, caso, dep)["codigo_gravacao"] is None


class TestCasarPeloCodigo:
    def test_o_codigo_do_depoimento_em_aberto_casa_com_ele(self, comite):
        caso = comite.caso()
        dep = comite.depoimento(caso)
        _com_codigo(comite, dep)

        assert depoimentos.destino_do_codigo(comite.banco, DO_DEPOIMENTO) == {
            "tipo": "depoimento",
            "caso_id": caso,
            "depoimento_id": dep,
        }

    def test_depois_de_concluir_o_depoimento_o_codigo_nao_casa(self, comite):
        caso = comite.caso()
        dep = comite.depoimento(caso)
        _com_codigo(comite, dep)
        _tres_arquivos(comite, caso, dep)
        for item in DECLARACOES:
            _marcar(comite, MEMBRO, caso, dep, item)
        assert _concluir(comite, MEMBRO, caso, dep).status_code == 200

        assert depoimentos.destino_do_codigo(comite.banco, DO_DEPOIMENTO) is None

    @pytest.mark.parametrize("codigo", ["C-48273", "R-48272", "N-48272", ""])
    def test_codigo_que_nao_confere_ou_de_outro_modulo_nao_casa(self, comite, codigo):
        caso = comite.caso()
        dep = comite.depoimento(caso)
        _com_codigo(comite, dep, codigo or DO_DEPOIMENTO)

        assert depoimentos.destino_do_codigo(comite.banco, codigo) is None


@pytest.fixture
def comite_da_ata() -> ComiteDaAta:
    return ComiteDaAta()


def _reuniao_com_codigo(comite: ComiteDaAta) -> str:
    caso = comite.caso_no_rito("completo")
    comite.linha_do_caso(caso)["reuniao_codigo_gravacao"] = DA_REUNIAO
    return caso


def _concluir_reuniao(comite: ComiteDaAta, caso: str) -> None:
    comite.anexar_transcricao(caso)
    comite.tres_votos(caso)
    comite.gerar(caso)
    comite.assinar(caso)
    for item in ("gravacao_apagada", "arquivos_apagados"):
        comite.post(COORDENACAO, f"/casos/{caso}/reuniao/conferencia", {"item": item})
    assert comite.post(COORDENACAO, f"/casos/{caso}/reuniao/conclusao").status_code == 200


class TestNaTelaDaReuniao:
    def test_a_reuniao_em_aberto_mostra_o_codigo(self, comite_da_ata):
        caso = _reuniao_com_codigo(comite_da_ata)

        assert comite_da_ata.abrir(COORDENACAO, caso)["reuniao"]["codigo_gravacao"] == DA_REUNIAO

    def test_o_codigo_da_reuniao_em_aberto_casa_com_ela(self, comite_da_ata):
        caso = _reuniao_com_codigo(comite_da_ata)

        assert depoimentos.destino_do_codigo(comite_da_ata.banco, DA_REUNIAO) == {"tipo": "reuniao", "caso_id": caso}

    def test_caso_desviado_para_a_rota_especial_nao_casa_mais_o_codigo_da_reuniao(self, comite_da_ata):
        # O trigger da 255 sorteou o código no rito Completo e nunca o limpa;
        # o desvio só troca o rito (rota_especial.campos_da_entrada).
        caso = _reuniao_com_codigo(comite_da_ata)
        comite_da_ata.linha_do_caso(caso)["rito"] = "especial"

        assert depoimentos.destino_do_codigo(comite_da_ata.banco, DA_REUNIAO) is None

    @pytest.mark.usefixtures("modelo", "clicksign")
    def test_depois_de_concluir_a_reuniao_o_codigo_some_e_nao_casa(self, comite_da_ata):
        caso = _reuniao_com_codigo(comite_da_ata)
        _concluir_reuniao(comite_da_ata, caso)

        assert comite_da_ata.abrir(COORDENACAO, caso)["reuniao"]["codigo_gravacao"] is None
        assert depoimentos.destino_do_codigo(comite_da_ata.banco, DA_REUNIAO) is None


class TestKitDeConhecimento:
    @pytest.mark.parametrize(
        "frase",
        [
            "Código da gravação",
            "letra C",
            "não tem relação com o protocolo",
            '"CONCLUIR DEPOIMENTO"',
            "nunca vai por e-mail",
        ],
    )
    def test_o_kit_diz_o_codigo_da_gravacao_do_comite(self, frase):
        texto = (CONHECIMENTO_DIR / "canal-de-conduta.md").read_text(encoding="utf-8")
        secao = texto.split("## O Código da gravação", 1)
        assert len(secao) == 2, "falta a seção do Código da gravação"
        assert frase in secao[1]
