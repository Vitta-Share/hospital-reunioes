"""O id legível da Reunião (`RD_<data>_<hora><sufixo>`).

Saiu do router de Reuniões na issue #2501: a confirmação do caso do Núcleo
(`seguranca_do_paciente/ao_confirmar`) cria a Reunião de análise e importava o
gerador do router, e nenhum módulo de `app/services` importa de `app/routers`.
"""

import uuid
from datetime import date

from app.services import relogio


def gerar(data: date) -> str:
    ts = relogio.agora().astimezone().strftime("%H%M%S")
    uid = uuid.uuid4().hex[:2].upper()
    return f"RD_{data.strftime('%Y%m%d')}_{ts}{uid}"
