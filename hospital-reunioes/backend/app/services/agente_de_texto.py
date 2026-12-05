"""O agente de texto: uma chamada de IA, com a falha num erro só (issue #2495,
PRD #2491).

Duas operações em cima do `ClienteDaAnthropic`: `pedir_texto` e
`pedir_json`. Cada uma recebe o nome do prompt (ou os nomes, em ordem), a
mensagem (ou a conversa), o modelo, o teto de tokens, o tempo limite e, com
`cache`, a marca de cache no fim da instrução de sistema (issue #2496). O texto volta sem travessão e,
com `devolver_nomes`, com os nomes no lugar dos marcadores; o JSON volta
recortado do primeiro `{` ao último `}` e lido.

Falta de chave, recusa, corte no teto, falha de rede e JSON ilegível viram
`AgenteDeTextoError`, com o motivo. Cada módulo traduz esse erro para a sua
tela. O cliente nasce em `_cliente`, sem retentativa: é o ponto que os testes
trocam. Chamada com stream ou com ferramenta fica fora.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Callable
from typing import Any

from app.config import settings
from app.services.ia_chaves import ClienteDaAnthropic
from app.services.prompt_loader import load_prompt
from app.utils.text_sanitizer import sanitizar_travessao

logger = logging.getLogger(__name__)

SEM_CHAVE = "sem_chave"
RECUSA = "recusa"
CORTE = "corte"
REDE = "rede"
JSON_ILEGIVEL = "json"

_PARADAS = {"refusal": RECUSA, "max_tokens": CORTE}

# Os motivos em que o agente nem respondeu. Os outros (recusa, corte, JSON
# ilegível) são uma resposta que veio, mas fora do formato.
FORA_DO_AR = frozenset({SEM_CHAVE, REDE})

# O nome de um prompt, ou os nomes de vários, que vão juntos na instrução de
# sistema, nessa ordem.
Prompt = str | tuple[str, ...]


class AgenteDeTextoError(Exception):
    """O agente não devolveu o que se pediu. `motivo` diz por quê."""

    def __init__(self, motivo: str, detalhe: str = ""):
        super().__init__(f"{motivo}: {detalhe}" if detalhe else motivo)
        self.motivo = motivo


def _cliente(tempo_limite: float) -> ClienteDaAnthropic:
    return ClienteDaAnthropic(max_retries=0, timeout=tempo_limite)


def instrucao(prompt: Prompt, *, cache: bool = False) -> str | list[dict]:
    """A instrução de sistema. Um prompt sem cache vai como texto; com
    `cache` (ou mais de um prompt), vai em blocos, na ordem dada, com a marca
    de cache no último: o que vem antes dela não muda entre uma chamada e
    outra."""
    nomes = (prompt,) if isinstance(prompt, str) else tuple(prompt)
    if len(nomes) == 1 and not cache:
        return load_prompt(nomes[0])
    blocos: list[dict] = [{"type": "text", "text": load_prompt(nome)} for nome in nomes]
    if cache:
        blocos[-1]["cache_control"] = {"type": "ephemeral"}
    return blocos


def _bruto(
    prompt: Prompt, mensagem: str | list[dict], *, modelo: str, max_tokens: int, tempo_limite: float, cache: bool
) -> str:
    if not settings.anthropic_api_key:
        raise AgenteDeTextoError(SEM_CHAVE)
    mensagens = [{"role": "user", "content": mensagem}] if isinstance(mensagem, str) else list(mensagem)
    try:
        resposta = _cliente(tempo_limite).messages.create(
            model=modelo, max_tokens=max_tokens, system=instrucao(prompt, cache=cache), messages=mensagens
        )
    except Exception as erro:  # noqa: BLE001 (qualquer falha da API é o agente fora do ar)
        logger.warning("[IA] Agente de texto (%s) não respondeu (%s)", prompt, type(erro).__name__)
        raise AgenteDeTextoError(REDE, type(erro).__name__) from erro
    if resposta.stop_reason in _PARADAS:
        raise AgenteDeTextoError(_PARADAS[resposta.stop_reason])
    return "".join(bloco.text for bloco in resposta.content if bloco.type == "text").strip()


def pedir_texto(
    prompt: Prompt,
    mensagem: str | list[dict],
    *,
    modelo: str,
    max_tokens: int,
    tempo_limite: float,
    devolver_nomes: Callable[[str], str] | None = None,
    cache: bool = False,
) -> str:
    """O texto da resposta, sem travessão e, com `devolver_nomes`, com os
    nomes de volta. `mensagem` é o texto do usuário ou a conversa inteira."""
    texto = _bruto(
        prompt,
        mensagem,
        modelo=modelo,
        max_tokens=max_tokens,
        tempo_limite=tempo_limite,
        cache=cache,
    )
    if devolver_nomes is not None:
        texto = devolver_nomes(texto)
    return sanitizar_travessao(texto).strip()


def pedir_json(
    prompt: Prompt,
    mensagem: str | list[dict],
    *,
    modelo: str,
    max_tokens: int,
    tempo_limite: float,
    cache: bool = False,
) -> dict[str, Any]:
    """O objeto JSON da resposta, recortado do primeiro `{` ao último `}`
    (o modelo às vezes cerca com ```json ou fala antes)."""
    texto = _bruto(
        prompt,
        mensagem,
        modelo=modelo,
        max_tokens=max_tokens,
        tempo_limite=tempo_limite,
        cache=cache,
    )
    inicio, fim = texto.find("{"), texto.rfind("}")
    try:
        objeto = json.loads(texto[inicio : fim + 1] if 0 <= inicio < fim else texto)
    except ValueError as erro:
        raise AgenteDeTextoError(JSON_ILEGIVEL, str(erro)) from erro
    if not isinstance(objeto, dict):
        raise AgenteDeTextoError(JSON_ILEGIVEL, "a resposta não é um objeto")
    return objeto
