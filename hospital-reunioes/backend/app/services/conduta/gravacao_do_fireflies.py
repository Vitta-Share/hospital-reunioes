"""O depoimento gravado no Fireflies entra sozinho e cifrado no cartão (issue
#2603, ADR 0115, decisões 3, 12 e 13).

O app baixa o áudio pela URL temporária do Fireflies, em pedaços, até 300 MB,
e guarda o áudio e a transcrição cifrados no depoimento. Os downloads do
Comitê passam um de cada vez, com trava no processo, porque a cifra trabalha
com o arquivo inteiro na memória. Acima de 300 MB fica só o texto, e a
gravação continua no Fireflies até quem conduz anexar o áudio à mão.
"""

from __future__ import annotations

import threading

from app.services import fireflies_client
from app.services.conduta import depoimentos

_UM_DE_CADA_VEZ = threading.Lock()


def guardar(supabase, meeting_id: str, depoimento_id: str, texto: str) -> tuple[str, bool]:
    """Baixa o áudio, guarda o áudio e o texto no depoimento e devolve o id do
    caso e se o áudio ficou guardado. `FirefliesIndisponivel` sobe."""
    with _UM_DE_CADA_VEZ:
        try:
            url = fireflies_client.audio_url(meeting_id)
            audio = fireflies_client.baixar_audio(url, depoimentos.LIMITE_DO_AUDIO)
        except fireflies_client.AudioGrandeDemais:
            audio = None
        caso_id = depoimentos.anexar_do_fireflies(
            supabase, depoimento_id, transcricao=texto.encode("utf-8") if texto else None, audio=audio
        )
    return caso_id, audio is not None
