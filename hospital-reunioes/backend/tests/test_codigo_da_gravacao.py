"""O Código da gravação (issue #2597, ADR 0114, decisão 7).

A letra do módulo, hífen e cinco números; o último confere os outros pelo
Luhn. Quem grava digita o código no título do Fireflies, do jeito que sair: a
leitura aceita minúscula, espaço e hífen opcional, e recusa o código com o
dígito de conferência errado, para um número trocado na digitação não mandar
a Transcrição para a Reunião errada.

Os códigos válidos daqui foram conferidos à mão pelo Luhn: em `4827` os
dígitos dobrados da direita para a esquerda dão 5 + 2 + 7 + 4 = 18, e o
dígito que fecha a dezena é 2, então `R-48272` vale e `R-48273` não.
"""

from __future__ import annotations

from pathlib import Path

import pytest

from app.services.codigo_da_gravacao import confere, ler_do_titulo


@pytest.mark.parametrize("codigo", ["R-48272", "N-30510", "C-61903", "R-47753", "R-00000"])
def test_codigo_com_digito_certo_confere(codigo):
    assert confere(codigo) is True


@pytest.mark.parametrize("codigo", ["R-48273", "N-30517", "R-47754", "R-84272", "X-48272", "R-4827", "R-482720", ""])
def test_codigo_com_digito_errado_ou_forma_errada_nao_confere(codigo):
    assert confere(codigo) is False


@pytest.mark.parametrize(
    "titulo",
    [
        "R-48272",
        "r 48272",
        "R48272",
        "r-48272",
        "  R-48272  ",
        "Reunião de qualidade R-48272",
        "R 48272 farmácia",
        "Gerencial (R-48272)",
    ],
)
def test_leitura_do_titulo_acha_o_codigo_nas_formas_que_quem_grava_digita(titulo):
    assert ler_do_titulo(titulo) == "R-48272"


def test_leitura_do_titulo_devolve_a_letra_do_nucleo():
    assert ler_do_titulo("n 30510") == "N-30510"


@pytest.mark.parametrize(
    "titulo",
    [
        "R-48273",  # dígito de conferência errado
        "r 48273",
        "R48273",
        "R-84272",  # dois números trocados de lugar
        "Reunião sem código",
        "",
        "R-482721",  # seis números não é código
        "AR-48272",  # a letra colada em outra palavra não é a do módulo
        "X-48272",  # letra que não é de módulo
        "R--48272",
    ],
)
def test_leitura_do_titulo_recusa_o_que_nao_e_codigo_valido(titulo):
    assert ler_do_titulo(titulo) is None


def test_leitura_do_titulo_pula_o_numero_errado_e_acha_o_certo_depois():
    assert ler_do_titulo("R-48273 corrigido R-48272") == "R-48272"


def test_leitura_do_titulo_aceita_titulo_nulo():
    assert ler_do_titulo(None) is None


def test_o_kit_de_conhecimento_de_reunioes_diz_o_codigo_da_gravacao():
    caminho = Path(__file__).resolve().parents[1] / "app" / "conhecimento" / "reunioes.md"
    texto = " ".join(caminho.read_text(encoding="utf-8").split())

    assert "## O Código da gravação" in texto
    assert "R-48272 nas Reuniões e N-30510 nas reuniões do Núcleo" in texto
    assert "o último número confere os outros" in texto
    assert "o cartão Gravar no Fireflies, com o código grande, o botão Copiar código e os três passos" in texto
    assert "O lembrete de 24 horas também traz o código" in texto
    assert "(R-48272, r 48272 ou R48272) e recusa o código cujo último número não confere" in texto
