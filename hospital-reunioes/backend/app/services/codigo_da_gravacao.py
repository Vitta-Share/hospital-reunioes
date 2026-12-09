"""O Código da gravação (issue #2597, ADR 0114, decisão 7; ADR 0115, decisão 2).

A letra do módulo (R em Reuniões, N no Núcleo, C no Comitê de Conduta), hífen
e cinco números; o último confere os quatro primeiros pelo Luhn. O sorteio da
Reunião mora no banco (migration 251), que garante a unicidade; aqui ficam a
conferência e a leitura do título da Gravação, que a entrada do Fireflies e o
Comitê usam.
"""

from __future__ import annotations

import re

_FORMA = re.compile(r"^([RNC])-(\d{4})(\d)$")
# A letra não pode estar colada em outra letra ou número ("AR-48272"), e os
# cinco números não podem continuar ("R-482721").
_NO_TITULO = re.compile(r"(?<![0-9A-Za-zÀ-ÿ])([RNCrnc])[\s-]?(\d{4})(\d)(?!\d)")


def digito_de_conferencia(quatro: str) -> int:
    """O dígito que fecha o Luhn dos quatro números sorteados."""
    soma = 0
    for i, c in enumerate(reversed(quatro)):
        d = int(c)
        if i % 2 == 0:
            d *= 2
            if d > 9:
                d -= 9
        soma += d
    return (10 - soma % 10) % 10


def confere(codigo: str) -> bool:
    """O código está na forma `R-48272` e o último número confere os outros."""
    m = _FORMA.match(codigo or "")
    return bool(m) and digito_de_conferencia(m.group(2)) == int(m.group(3))


def ler_do_titulo(titulo: str | None) -> str | None:
    """O primeiro código válido no título da Gravação, na forma `R-48272`.

    Aceita minúscula, espaço ou hífen entre a letra e os números, ou nada.
    Código com o dígito de conferência errado não vale e a leitura segue.
    """
    for m in _NO_TITULO.finditer(titulo or ""):
        codigo = f"{m.group(1).upper()}-{m.group(2)}{m.group(3)}"
        if confere(codigo):
            return codigo
    return None
