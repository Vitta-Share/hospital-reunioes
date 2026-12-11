"""O cliente da API do Fireflies, num módulo só (issue #2598, ADR 0114 e 0120).

Chamadas do GraphQL: `transcript` (uma gravação, com título, data,
duração e frases), `transcripts` (as gravações desde um instante, para a
conferência periódica) e `deleteTranscript` (apagar a gravação, porque o
Fireflies é só passagem, ADR 0114, decisão 3). O áudio só é pedido para o
depoimento do Comitê de Conduta (`audio_url` e `baixar_audio`, issue #2603,
ADR 0115, decisão 12); a gravação das Reuniões nunca traz o áudio.

Toda falha (sem chave, rede, HTTP, erro do GraphQL) vira
`FirefliesIndisponivel`. A mensagem do erro não leva título nem texto.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

import httpx

from app.config import settings

TEMPO_LIMITE_SEGUNDOS = 30.0

_TRANSCRICAO = """
query Transcricao($id: String!) {
  transcript(id: $id) {
    id
    title
    date
    duration
    sentences { text speaker_name }
  }
}
"""

_TRANSCRICOES = """
query Transcricoes($desde: DateTime) {
  transcripts(fromDate: $desde, limit: 50) { id title date }
}
"""

_APAGAR = """
mutation Apagar($id: String!) {
  deleteTranscript(id: $id) { id }
}
"""


_AUDIO = """
query Audio($id: String!) {
  transcript(id: $id) { audio_url }
}
"""

# O áudio chega em pedaços de 1 MB.
_PEDACO = 1024 * 1024


class FirefliesIndisponivel(Exception):  # noqa: N818, o nome do domínio
    """A API do Fireflies não respondeu o que se pediu."""


class AudioGrandeDemais(Exception):  # noqa: N818, o nome do domínio
    """O áudio passa do teto do anexo do depoimento."""


def configurado() -> bool:
    return bool(settings.fireflies_api_key)


def _pedir(consulta: str, variaveis: dict[str, Any], *, cliente: httpx.Client | None = None) -> dict:
    if not configurado():
        raise FirefliesIndisponivel("FIREFLIES_API_KEY ausente")
    cabecalhos = {"Authorization": f"Bearer {settings.fireflies_api_key}"}
    corpo = {"query": consulta, "variables": variaveis}
    try:
        if cliente is None:
            with httpx.Client(timeout=TEMPO_LIMITE_SEGUNDOS) as proprio:
                resposta = proprio.post(settings.fireflies_api_url, json=corpo, headers=cabecalhos)
        else:
            resposta = cliente.post(settings.fireflies_api_url, json=corpo, headers=cabecalhos)
        resposta.raise_for_status()
        dados = resposta.json()
    except (httpx.HTTPError, ValueError) as e:
        raise FirefliesIndisponivel(type(e).__name__) from e
    if not isinstance(dados, dict) or dados.get("errors") or not isinstance(dados.get("data"), dict):
        raise FirefliesIndisponivel("resposta do GraphQL com erro")
    return dados["data"]


def transcricao(meeting_id: str, *, cliente: httpx.Client | None = None) -> dict:
    """A gravação: `id`, `title`, `date` (milissegundos desde 1970), `duration`
    (minutos) e `sentences` (`text`, `speaker_name`)."""
    dados = _pedir(_TRANSCRICAO, {"id": meeting_id}, cliente=cliente).get("transcript")
    if not isinstance(dados, dict):
        raise FirefliesIndisponivel("gravação não encontrada")
    return dados


def transcricoes(desde: dt.datetime, *, cliente: httpx.Client | None = None) -> list[dict]:
    """As gravações desde `desde` (`id`, `title`, `date`)."""
    dados = _pedir(_TRANSCRICOES, {"desde": desde.isoformat()}, cliente=cliente).get("transcripts")
    return [g for g in dados or [] if isinstance(g, dict)]


def apagar(meeting_id: str, *, cliente: httpx.Client | None = None) -> None:
    """Apaga a gravação e a transcrição no Fireflies."""
    _pedir(_APAGAR, {"id": meeting_id}, cliente=cliente)


def audio_url(meeting_id: str, *, cliente: httpx.Client | None = None) -> str:
    """A URL temporária do áudio da gravação. Só o depoimento do Comitê pede
    (ADR 0115, decisão 12)."""
    dados = _pedir(_AUDIO, {"id": meeting_id}, cliente=cliente).get("transcript")
    url = dados.get("audio_url") if isinstance(dados, dict) else None
    if not isinstance(url, str) or not url.startswith("https://"):
        raise FirefliesIndisponivel("gravação sem áudio")
    return url


def baixar_audio(url: str, limite: int, *, cliente: httpx.Client | None = None) -> bytes:
    """O áudio, baixado em pedaços. Passou de `limite` bytes, desiste com
    `AudioGrandeDemais` sem guardar o resto."""
    try:
        if cliente is None:
            with httpx.Client(timeout=TEMPO_LIMITE_SEGUNDOS, follow_redirects=True) as proprio:
                return _baixar(proprio, url, limite)
        return _baixar(cliente, url, limite)
    except httpx.HTTPError as e:
        raise FirefliesIndisponivel(type(e).__name__) from e


def _baixar(cliente: httpx.Client, url: str, limite: int) -> bytes:
    with cliente.stream("GET", url) as resposta:
        resposta.raise_for_status()
        declarado = resposta.headers.get("content-length")
        if declarado and declarado.isdigit() and int(declarado) > limite:
            raise AudioGrandeDemais(f"passa de {limite} bytes")
        conteudo = bytearray()
        for pedaco in resposta.iter_bytes(_PEDACO):
            conteudo += pedaco
            if len(conteudo) > limite:
                raise AudioGrandeDemais(f"passa de {limite} bytes")
    if not conteudo:
        raise FirefliesIndisponivel("áudio vazio")
    return bytes(conteudo)
