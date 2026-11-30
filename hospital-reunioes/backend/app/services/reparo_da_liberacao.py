"""O reparo da Ata APROVADA cuja linha de "Todos os participantes" nasceu sem
vínculo (issue #2343).

Desde o PR #2329 a linha de todos nasce uma Pendência para cada Participante
da Reunião, mas a Ata que já estava APROVADA não passa de novo pela liberação:
nem o Reenviar nem a reconciliação das 5h30 olham para ela. Este comando roda,
para uma Reunião só:

1. a liberação de Pendências pelo serviço de sempre (`liberar_pendencias`),
   que cria a de cada Participante ativo na linha de todos.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.services import pendencia_service

ORIGEM = "REPARO_LINHA_DE_TODOS"


class ReparoRecusado(Exception):
    """A Reunião não é caso deste reparo; nada foi gravado."""


@dataclass
class Relatorio:
    criadas: int = 0


def reparar(supabase, id_reuniao: str, *, aplicar: bool = False) -> Relatorio:
    relatorio = Relatorio()
    relatorio.criadas = pendencia_service.liberar_pendencias(supabase, id_reuniao, origem=ORIGEM)
    return relatorio
