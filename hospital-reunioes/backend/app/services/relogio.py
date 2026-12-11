"""O relógio do hospital (issue #2492, ADR 0120).

Um lugar só diz a hora: `agora()` é o instante em UTC, `hoje()` é o dia no
fuso do hospital. Quem chama usa sempre pelo nome do módulo
(`relogio.agora()`), nunca importando a função solta: assim o teste para a
hora num lugar só (a fixture `relogio_parado`) e a troca vale para todos.

O Calendário útil e o Motor de prazos continuam no `ouvidoria_prazos`; o
relógio só diz a hora.
"""

from __future__ import annotations

import datetime as dt
from zoneinfo import ZoneInfo

FUSO = ZoneInfo("America/Sao_Paulo")


def agora() -> dt.datetime:
    return dt.datetime.now(dt.UTC)


def hoje() -> dt.date:
    """O dia no hospital: vira à meia-noite de São Paulo, não à de UTC."""
    return agora().astimezone(FUSO).date()
