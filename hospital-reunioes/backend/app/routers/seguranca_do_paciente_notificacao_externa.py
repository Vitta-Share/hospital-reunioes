"""O ok da notificação externa, com login (issue #2533, PRD #2475).

Quem chega aqui veio pelo e-mail do encaminhamento à Farmácia, à CCIH ou, na
transfusão, à Presidência do Núcleo:

- `GET /nsp/notificacao-externa/{id}`: o protocolo e o encaminhamento, sem o
  relato;
- `POST /nsp/notificacao-externa/{id}/ok`: o ok, com o número da notificação
  no sistema de destino, uma vez só.

As duas pedem login, mas não o recurso do Núcleo: o titular da Farmácia e o
da CCIH não são do Núcleo. A regra de quem dá o ok mora no serviço (a
varredura do módulo as lista como exceção).
"""

from __future__ import annotations

import logging
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from postgrest.exceptions import APIError
from pydantic import BaseModel, Field
from supabase import Client

from app.dependencies import (
    barrar_desligado,
    get_current_user,
    get_participante_for_user,
    get_supabase_client,
    recursos_nsp_da_pessoa,
)
from app.limiter import limiter
from app.services import relogio
from app.services.seguranca_do_paciente import encaminhamento_externo as externo

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/nsp/notificacao-externa", tags=["seguranca-do-paciente"])

NAO_ENCONTRADO = "Encaminhamento não encontrado."
SEM_PERMISSAO = "Só quem responde pelo setor que recebeu o encaminhamento dá o ok."
JA_TEM_OK = "O ok deste encaminhamento já foi dado."
INDISPONIVEL = "Não foi possível concluir agora. Tente de novo em instantes."


class Ok(BaseModel):
    numero: str = Field(max_length=200)


async def _quem_esta_logado(
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    me = await get_participante_for_user(current_user, supabase)
    barrar_desligado(me)
    if not me:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cadastro não encontrado.")
    return {**me, "recursos_nsp": recursos_nsp_da_pessoa(supabase, me)}


def _recusa(erro: Exception) -> HTTPException:
    if isinstance(erro, externo.EncaminhamentoNaoEncontradoError):
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NAO_ENCONTRADO)
    if isinstance(erro, externo.SemPermissaoError):
        return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=SEM_PERMISSAO)
    if isinstance(erro, externo.JaTemOkError):
        return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=JA_TEM_OK)
    if isinstance(erro, externo.NumeroInvalidoError):
        return HTTPException(status_code=422, detail=str(erro))
    logger.error("Falha no ok da notificação externa: %s", type(erro).__name__)
    return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=INDISPONIVEL)


_RECUSAS = (
    externo.EncaminhamentoNaoEncontradoError,
    externo.SemPermissaoError,
    externo.JaTemOkError,
    externo.NumeroInvalidoError,
    APIError,
    httpx.HTTPError,
)


@router.get("/{encaminhamento_id}")
@limiter.limit("30/minute")
async def abrir_o_encaminhamento(
    request: Request,
    encaminhamento_id: UUID,
    me: dict = Depends(_quem_esta_logado),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """O protocolo e o encaminhamento, para quem pode dar o ok."""
    try:
        return externo.abrir(supabase, str(encaminhamento_id), me, me["recursos_nsp"], relogio.agora())
    except _RECUSAS as erro:
        raise _recusa(erro) from erro


@router.post("/{encaminhamento_id}/ok")
@limiter.limit("10/minute")
async def dar_o_ok(
    request: Request,
    encaminhamento_id: UUID,
    corpo: Ok,
    me: dict = Depends(_quem_esta_logado),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """O ok com o número do sistema de destino. O segundo é 409."""
    try:
        return externo.dar_o_ok(supabase, str(encaminhamento_id), me, me["recursos_nsp"], corpo.numero, relogio.agora())
    except _RECUSAS as erro:
        raise _recusa(erro) from erro
