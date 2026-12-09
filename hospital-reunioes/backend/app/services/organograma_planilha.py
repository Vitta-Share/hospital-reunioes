"""A planilha do Organograma: ler, montar a prévia, planejar a gravação e
exportar (issue #2235, ADR 0126, decisão 11).

O formato é o da entrega de 05/12/2026 (colunas anotadas na #2231): a aba
`Estrutura` tem uma linha por unidade e a aba `Pessoas`, uma por pessoa. O
arquivo é lido em memória e não fica guardado.

Tudo aqui é puro: quem chama lê os Setores, os Líderes e as pessoas do banco e
passa as linhas. A gravação é da rota, que segue o `Plano` devolvido por
`planejar`.
"""

from __future__ import annotations

import io
import re
import unicodedata
from dataclasses import dataclass
from typing import Any


class PlanilhaInvalida(ValueError):
    """O arquivo não é a planilha do Organograma; a mensagem vai para a tela."""


@dataclass(frozen=True)
class Unidade:
    chave: str
    nome: str
    lideres: tuple[str, ...]
    responde_a: str | None


@dataclass(frozen=True)
class PessoaDaPlanilha:
    nome: str
    unidade: str


@dataclass(frozen=True)
class Planilha:
    unidades: tuple[Unidade, ...]
    pessoas: tuple[PessoaDaPlanilha, ...]


_SEPARA_LIDERES = re.compile(r"\s*,\s*|\s+e\s+")


def separar_lideres(celula: Any) -> list[str]:
    """A coluna Líder traz mais de um nome ligado por " e " e por vírgula."""
    texto = " ".join(str(celula or "").split())
    return [nome for nome in _SEPARA_LIDERES.split(texto) if nome]


def normalizar(nome: Any) -> str:
    """O nome sem acento, sem diferença de maiúscula e sem espaço sobrando."""
    sem_acento = unicodedata.normalize("NFKD", str(nome or ""))
    sem_acento = "".join(c for c in sem_acento if not unicodedata.combining(c))
    return " ".join(sem_acento.lower().split())


def _texto(valor: Any) -> str:
    return " ".join(str(valor).split()) if valor is not None else ""


def _linhas(livro, aba: str, colunas: tuple[str, ...]) -> list[dict[str, str]]:
    if aba not in livro.sheetnames:
        raise PlanilhaInvalida(f"A planilha não tem a aba {aba}.")
    linhas = list(livro[aba].iter_rows(values_only=True))
    cabecalho = [_texto(c) for c in (linhas[0] if linhas else ())]
    faltam = [c for c in colunas if c not in cabecalho]
    if faltam:
        raise PlanilhaInvalida(f"A aba {aba} não tem a coluna {faltam[0]}.")
    return [
        {c: _texto(linha[cabecalho.index(c)]) if cabecalho.index(c) < len(linha) else "" for c in colunas}
        for linha in linhas[1:]
        if any(v is not None and str(v).strip() for v in linha)
    ]


def ler_planilha(conteudo: bytes) -> Planilha:
    """As unidades e as pessoas da planilha, ou `PlanilhaInvalida`."""
    import openpyxl

    try:
        livro = openpyxl.load_workbook(io.BytesIO(conteudo), read_only=True, data_only=True)
    except Exception as erro:  # o openpyxl sobe vários tipos para arquivo ruim
        raise PlanilhaInvalida("O arquivo não é uma planilha xlsx.") from erro

    estrutura = _linhas(livro, "Estrutura", ("ID da unidade", "Unidade", "Líder", "Responde à unidade"))
    unidades: list[Unidade] = []
    vistas: set[str] = set()
    for linha in estrutura:
        chave = linha["ID da unidade"]
        if not chave or not linha["Unidade"]:
            raise PlanilhaInvalida("Toda linha da aba Estrutura precisa do ID da unidade e da Unidade.")
        if chave in vistas:
            raise PlanilhaInvalida(f"O ID da unidade {chave} aparece duas vezes na aba Estrutura.")
        vistas.add(chave)
        unidades.append(
            Unidade(
                chave=chave,
                nome=linha["Unidade"],
                lideres=tuple(separar_lideres(linha["Líder"])),
                responde_a=linha["Responde à unidade"] or None,
            )
        )
    for unidade in unidades:
        if unidade.responde_a is not None and unidade.responde_a not in vistas:
            raise PlanilhaInvalida(
                f"A unidade {unidade.nome} responde à unidade {unidade.responde_a}, que não está na aba Estrutura."
            )

    pessoas = [
        PessoaDaPlanilha(nome=linha["Nome"], unidade=linha["ID da unidade"])
        for linha in _linhas(livro, "Pessoas", ("Nome", "ID da unidade"))
        if linha["Nome"]
    ]
    for pessoa in pessoas:
        if pessoa.unidade not in vistas:
            raise PlanilhaInvalida(
                f"Uma pessoa está na unidade {pessoa.unidade or '(vazia)'}, que não está na aba Estrutura."
            )
    return Planilha(unidades=tuple(unidades), pessoas=tuple(pessoas))
