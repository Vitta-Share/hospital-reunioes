"""Importar e exportar o Organograma na aba (issue #2235, PRD #1910, ADR 0126).

A planilha é a do formato da entrega de 05/12/2026 (abas Estrutura e Pessoas,
colunas anotadas na #2231). Todas as planilhas daqui são fictícias, montadas
no próprio teste: nenhum dado real entra no repositório.
"""

from __future__ import annotations

import io

import openpyxl
import pytest

from app.services import organograma_planilha as planilha

ESTRUTURA = ["ID da unidade", "Unidade", "Líder", "Vínculo do líder", "Responde à unidade", "Diretoria"]
PESSOAS = [
    "Nome",
    "Matrícula RHiD",
    "Vínculo",
    "Cargo",
    "Diretoria",
    "Unidade",
    "ID da unidade",
    "Líder da unidade",
    "Chefe imediato",
    "Evidência do vínculo",
]


def montar_xlsx(unidades: list[tuple], pessoas: list[tuple]) -> bytes:
    """`unidades`: (id, nome, líder, responde à). `pessoas`: (nome, id da unidade)."""
    livro = openpyxl.Workbook()
    livro.active.title = "Leia-me"
    estrutura = livro.create_sheet("Estrutura")
    estrutura.append(ESTRUTURA)
    for chave, nome, lider, responde in unidades:
        estrutura.append([chave, nome, lider, "CLT", responde, None])
    folha = livro.create_sheet("Pessoas")
    folha.append(PESSOAS)
    nomes = {u[0]: u[1] for u in unidades}
    for nome, chave in pessoas:
        folha.append([nome, None, "CLT", "Cargo", None, nomes.get(chave), chave, None, None, None])
    saida = io.BytesIO()
    livro.save(saida)
    return saida.getvalue()


class TestSepararLideres:
    @pytest.mark.parametrize(
        ("celula", "esperado"),
        [
            ("Ana Lima", ["Ana Lima"]),
            ("Ana Lima e Bruno Reis", ["Ana Lima", "Bruno Reis"]),
            ("Ana Lima, Bruno Reis e Caio Melo", ["Ana Lima", "Bruno Reis", "Caio Melo"]),
            ("Ana Lima ,Bruno Reis", ["Ana Lima", "Bruno Reis"]),
            ("Emanuele Souza", ["Emanuele Souza"]),
            ("", []),
            (None, []),
        ],
    )
    def test_a_coluna_lider_separa_por_e_e_por_virgula(self, celula, esperado):
        assert planilha.separar_lideres(celula) == esperado


class TestLerPlanilha:
    def test_le_as_unidades_e_as_pessoas(self):
        conteudo = montar_xlsx(
            [("RAIZ", "Diretoria Geral", "Ana Lima", None), ("ENF", "Enfermagem", "Bruno Reis e Caio Melo", "RAIZ")],
            [("Dora Dias", "ENF")],
        )
        lida = planilha.ler_planilha(conteudo)
        assert [(u.chave, u.nome, u.lideres, u.responde_a) for u in lida.unidades] == [
            ("RAIZ", "Diretoria Geral", ("Ana Lima",), None),
            ("ENF", "Enfermagem", ("Bruno Reis", "Caio Melo"), "RAIZ"),
        ]
        assert [(p.nome, p.unidade) for p in lida.pessoas] == [("Dora Dias", "ENF")]

    def test_arquivo_que_nao_e_planilha_e_recusado(self):
        with pytest.raises(planilha.PlanilhaInvalidaError):
            planilha.ler_planilha(b"isto nao e um xlsx")

    def test_unidade_que_responde_a_unidade_inexistente_e_recusada(self):
        conteudo = montar_xlsx([("ENF", "Enfermagem", "", "NAOTEM")], [])
        with pytest.raises(planilha.PlanilhaInvalidaError, match="NAOTEM"):
            planilha.ler_planilha(conteudo)
