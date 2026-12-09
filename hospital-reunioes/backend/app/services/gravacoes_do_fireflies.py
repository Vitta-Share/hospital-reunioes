"""A gravação do Fireflies chega à Reunião pelo Código da gravação (issue #2598,
ADR 0114, decisões 2, 3 e 5 a 11).
"""

from __future__ import annotations

import logging

logger = logging.getLogger(__name__)


def receber(supabase, meeting_id: str) -> str | None:
    return None
