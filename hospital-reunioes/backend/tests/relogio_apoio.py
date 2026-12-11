"""O relógio do hospital parado nos testes (issue #2492, ADR 0120).

Os testes pedem a fixture `relogio_parado` (no `conftest.py`). Os ajudantes
que já recebem o `monkeypatch` (o `_client(monkeypatch, ...)` de cada arquivo)
chamam `parar(monkeypatch, quando)` direto, que é o que a fixture faz. Os dois
trocam a hora no mesmo lugar, `relogio.agora`, e a troca vale para todo módulo
que chama o relógio pelo nome do módulo.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Callable

from app.services import relogio

Quando = dt.datetime | dt.date | Callable[[], dt.datetime | dt.date]


def _instante(valor: dt.datetime | dt.date) -> dt.datetime:
    # datetime é subclasse de date: o instante vem antes.
    if isinstance(valor, dt.datetime):
        return valor
    # Um dia só vira meio-dia no fuso do hospital: longe das duas viradas.
    return dt.datetime.combine(valor, dt.time(12), tzinfo=relogio.FUSO)


def parar(monkeypatch, quando: Quando) -> None:
    """Para o relógio em `quando`: um instante com fuso, um dia (meio-dia no
    fuso do hospital) ou uma função sem argumento que devolve um dos dois,
    para o teste em que a hora anda."""
    ler = quando if callable(quando) else (lambda: quando)
    monkeypatch.setattr(relogio, "agora", lambda: _instante(ler()))
