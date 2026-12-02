"""Regras do design system no repositório (issue #2383, PRD #2342, ADR 0118).

As regras da plataforma e da marca (pacote 1.1 do diretor) moram em
`docs/design-system/`. Cada teste é um critério de aceite da issue.
"""

from __future__ import annotations

import hashlib
import re
from pathlib import Path

PASTA = Path(__file__).resolve().parent.parent / "docs/design-system"

ARQUIVOS = [
    "PLATAFORMA.md", "NUCLEO.md", "tokens.css", "tokens.json", "README.md",
    # O passo a passo da conferência por foto (issue #2461).
    "CONFERENCIA.md",
]


def test_pasta_do_design_system_tem_as_regras_os_tokens_e_o_readme():
    faltando = [nome for nome in ARQUIVOS if not (PASTA / nome).is_file()]
    assert faltando == []


def test_regras_e_tokens_nao_tem_travessao_nem_meia_risca():
    achados = [
        f"{nome}:{numero}"
        for nome in ARQUIVOS
        for numero, linha in enumerate(
            (PASTA / nome).read_text(encoding="utf-8").splitlines(), start=1
        )
        if "—" in linha or "–" in linha
    ]
    assert achados == []


# Os nomes de pessoa que o pacote traz nestes documentos, guardados como o
# começo do sha256 da palavra em minúsculas: o repositório é público, e a
# lista em texto puro poria aqui o que o teste existe para manter fora.
NOMES_DO_PACOTE = {
    "2bd2d3a31934d761",
    "e7aab09de877289c",
    "3c1adf97d2248bd1",
    "3e0aebb4e3040fde",
    "8813d406421e0063",
    "8c26ceccea701655",
}

EMAIL = re.compile(r"[\w.%+-]+@[\w-]+(\.[\w-]+)+")


def _resumo(palavra: str) -> str:
    return hashlib.sha256(palavra.lower().encode("utf-8")).hexdigest()[:16]


def test_regras_e_tokens_nao_tem_nome_de_pessoa_nem_email_do_pacote():
    achados = []
    for nome in ARQUIVOS:
        for numero, linha in enumerate(
            (PASTA / nome).read_text(encoding="utf-8").splitlines(), start=1
        ):
            if EMAIL.search(linha):
                achados.append(f"{nome}:{numero}: e-mail")
            if any(_resumo(p) in NOMES_DO_PACOTE for p in re.findall(r"\w+", linha)):
                achados.append(f"{nome}:{numero}: nome de pessoa")
    assert achados == []
