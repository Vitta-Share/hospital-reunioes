"""Acesso a dados: executa a consulta do PostgREST e traduz a falha num erro do
domínio (issue #2500, ADR 0120).

- a linha que não existe vira `NaoEncontrado`;
- chave repetida (23505) vira `Conflito`;
- check do banco (23514) e a recusa da RPC (`raise exception`, P0001) viram
  `Recusado`, com a frase do banco em `mensagem`;
- `APIError` de outro tipo e `httpx.HTTPError` (o timeout do PostgREST sobe cru,
  fora do `except APIError`) viram `BancoIndisponivel`.

O erro do domínio guarda a falha original em `__cause__`. Erro de programação
(TypeError, KeyError) não é falha do banco e sobe como veio. Código novo não
escreve 23505, 23514 nem PGRST116: pergunta a este módulo.
"""

from __future__ import annotations

from typing import Any

import httpx
from postgrest.exceptions import APIError

_NAO_ENCONTRADO = "PGRST116"
_CONFLITO = "23505"
_RECUSAS = ("23514", "P0001")


class ErroDoBanco(Exception):  # noqa: N818, o nome do domínio
    """A falha do banco, já traduzida. `mensagem` é a frase que o banco deu."""

    def __init__(self, mensagem: str = ""):
        super().__init__(mensagem)
        self.mensagem = mensagem


class NaoEncontrado(ErroDoBanco):  # noqa: N818, o nome do domínio
    """A linha pedida não existe."""


class Conflito(ErroDoBanco):  # noqa: N818, o nome do domínio
    """A linha esbarrou numa chave única: outra gravação chegou antes."""


class Recusado(ErroDoBanco):  # noqa: N818, o nome do domínio
    """O banco recusou a gravação (check, trigger ou a regra da RPC)."""


class BancoIndisponivel(ErroDoBanco):  # noqa: N818, o nome do domínio
    """O banco caiu, demorou ou respondeu um erro que não é regra do domínio."""


def _codigo(exc: BaseException) -> str | None:
    codigo = getattr(exc, "code", None)
    return str(codigo) if codigo is not None else None


def _mensagem(exc: BaseException) -> str:
    return str(getattr(exc, "message", None) or exc)


def traduzir(exc: BaseException) -> ErroDoBanco | None:
    """O erro do domínio para a falha, ou None quando ela não veio do banco."""
    if isinstance(exc, ErroDoBanco):
        return exc
    codigo = _codigo(exc)
    texto = str(exc)
    if codigo == _CONFLITO or _CONFLITO in texto or "duplicate key" in texto.lower():
        return Conflito(_mensagem(exc))
    if codigo == _NAO_ENCONTRADO:
        return NaoEncontrado(_mensagem(exc))
    if codigo in _RECUSAS:
        return Recusado(_mensagem(exc))
    if isinstance(exc, APIError | httpx.HTTPError) or codigo is not None:
        return BancoIndisponivel(_mensagem(exc))
    return None


def e_conflito(exc: BaseException) -> bool:
    """A falha foi chave repetida? Para quem ainda executa a consulta sozinho."""
    return isinstance(traduzir(exc), Conflito)


def executar(consulta: Any) -> Any:
    """Executa a consulta e devolve o `data`; a falha do banco vira erro do domínio."""
    try:
        return consulta.execute().data
    except Exception as exc:
        erro = traduzir(exc)
        if erro is None or erro is exc:
            raise
        raise erro from exc


def uma(consulta: Any) -> dict:
    """A primeira linha da consulta; sem linha, `NaoEncontrado`."""
    linhas = executar(consulta)
    if isinstance(linhas, dict):
        return linhas
    if not linhas:
        raise NaoEncontrado("A linha pedida não existe.")
    return linhas[0]
