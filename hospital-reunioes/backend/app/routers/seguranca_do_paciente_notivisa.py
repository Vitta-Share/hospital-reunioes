"""A fila "A notificar na Anvisa" e a Ficha do Notivisa (issue #2535, PRD #2475).

- `GET /nsp/notivisa`: a fila, pelo prazo legal;
- `GET /nsp/notivisa/{id}`: a ficha do caso, na ordem do formulário do Núcleo;
- `POST /nsp/notivisa/{id}/numero`: o número do Notivisa, que tira o caso da
  fila;
- `POST /nsp/notivisa/{id}/complemento`: as seções 5 a 10 do caso da faixa A
  já completadas no Notivisa, que o tiram da fila de novo (issue #2537).

Como a triagem, é da Presidência e do Acesso pleno (o recurso `triagem`).
"""

from __future__ import annotations

import logging
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from postgrest.exceptions import APIError
from pydantic import BaseModel, Field
from supabase import Client

from app.dependencies import get_supabase_client, require_recurso_nsp
from app.services import limite_sem_ip
from app.services.seguranca_do_paciente import ficha_do_notivisa

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/nsp", tags=["seguranca-do-paciente"])

FALHA_DE_LEITURA = "Não foi possível abrir a fila do Notivisa agora. Tente de novo em instantes."
FALHA_DE_GRAVACAO = "Não foi possível gravar o número do Notivisa agora. Tente de novo em instantes."


def _indisponivel(erro: Exception, mensagem: str) -> HTTPException:
    logger.error("Falha na Ficha do Notivisa: %s", type(erro).__name__)
    return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=mensagem)


@router.get("/notivisa")
@limite_sem_ip.limitar("60/minute")
async def fila_do_notivisa(
    request: Request,
    _: dict = Depends(require_recurso_nsp("triagem")),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """Os casos a notificar na Anvisa, do prazo legal mais perto ao mais longe."""
    try:
        return {"fila": ficha_do_notivisa.fila(supabase)}
    except (APIError, httpx.HTTPError) as erro:
        raise _indisponivel(erro, FALHA_DE_LEITURA) from erro


@router.get("/notivisa/{notificacao_id}")
@limite_sem_ip.limitar("60/minute")
async def ficha_do_caso(
    request: Request,
    notificacao_id: UUID,
    _: dict = Depends(require_recurso_nsp("triagem")),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """A Ficha do Notivisa do caso, sem o paciente."""
    try:
        ficha = ficha_do_notivisa.abrir(supabase, str(notificacao_id))
    except (APIError, httpx.HTTPError) as erro:
        raise _indisponivel(erro, FALHA_DE_LEITURA) from erro
    if ficha is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caso não encontrado na fila do Notivisa.")
    return ficha


class PedidoDoNumero(BaseModel):
    numero: str = Field(max_length=200)


@router.post("/notivisa/{notificacao_id}/numero")
@limite_sem_ip.limitar("30/minute")
async def gravar_o_numero_do_notivisa(
    request: Request,
    notificacao_id: UUID,
    pedido: PedidoDoNumero,
    me: dict = Depends(require_recurso_nsp("triagem")),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """Grava o número que o Notivisa deu; o caso sai da fila."""
    try:
        return ficha_do_notivisa.registrar_numero(supabase, str(notificacao_id), pedido.numero, autor_id=str(me["id"]))
    except ValueError as erro:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(erro)) from erro
    except ficha_do_notivisa.CasoForaDaFilaError as erro:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(erro)) from erro
    except ficha_do_notivisa.JaNotificadoError as erro:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(erro)) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _indisponivel(erro, FALHA_DE_GRAVACAO) from erro


@router.post("/notivisa/{notificacao_id}/complemento")
@limite_sem_ip.limitar("30/minute")
async def gravar_o_complemento_do_notivisa(
    request: Request,
    notificacao_id: UUID,
    me: dict = Depends(require_recurso_nsp("triagem")),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """As seções 5 a 10 foram completadas no Notivisa; o caso sai da fila."""
    try:
        return ficha_do_notivisa.registrar_complemento(supabase, str(notificacao_id), autor_id=str(me["id"]))
    except ficha_do_notivisa.CasoForaDaFilaError as erro:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(erro)) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _indisponivel(erro, FALHA_DE_GRAVACAO) from erro
