"""O mesmo incidente na tela do caso (issue #2534, PRD #2475).

- `GET /nsp/notificacoes/{id}/parecidas`: as notificações parecidas, por
  setor, data, plantão, paciente e tipo;
- `PUT /nsp/notificacoes/{id}/vinculo`: vincula o caso ao caso principal;
- `DELETE /nsp/notificacoes/{id}/vinculo`: desfaz o vínculo.

O vínculo é decisão da Presidência e do Acesso pleno (o recurso `triagem`,
que também cobre o suplente em exercício). O membro e a Diretoria leem o caso
principal com os relatos, mas não vinculam.
"""

from __future__ import annotations

import logging
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from postgrest.exceptions import APIError
from pydantic import BaseModel
from supabase import Client

from app.dependencies import get_supabase_client, require_recurso_nsp
from app.services import limite_sem_ip, relogio
from app.services.seguranca_do_paciente import mesmo_incidente

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/nsp", tags=["seguranca-do-paciente"])

RECURSO_DO_VINCULO = "triagem"
FALHA = "Não foi possível gravar o vínculo agora. Tente de novo em instantes."
FALHA_DAS_PARECIDAS = "Não foi possível buscar as notificações parecidas agora. Tente de novo em instantes."
NAO_ENCONTRADO = "Caso não encontrado."


def _indisponivel(erro: Exception, mensagem: str) -> HTTPException:
    logger.error("Falha no mesmo incidente do Núcleo: %s", type(erro).__name__)
    return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=mensagem)


@router.get("/notificacoes/{caso_id}/parecidas")
@limite_sem_ip.limitar("60/minute")
async def notificacoes_parecidas(
    request: Request,
    caso_id: UUID,
    _: dict = Depends(require_recurso_nsp(RECURSO_DO_VINCULO)),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """As parecidas com o caso, com o que bateu em cada uma."""
    try:
        return {"parecidas": mesmo_incidente.parecidas(supabase, str(caso_id))}
    except mesmo_incidente.CasoNaoEncontradoError as erro:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NAO_ENCONTRADO) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _indisponivel(erro, FALHA_DAS_PARECIDAS) from erro


class PedidoDeVinculo(BaseModel):
    caso_principal_id: UUID


@router.put("/notificacoes/{caso_id}/vinculo")
@limite_sem_ip.limitar("30/minute")
async def vincular_ao_caso_principal(
    request: Request,
    caso_id: UUID,
    pedido: PedidoDeVinculo,
    me: dict = Depends(require_recurso_nsp(RECURSO_DO_VINCULO)),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """Vincula o caso ao principal: o principal passa a ter os relatos dele, e
    os indicadores contam só o principal."""
    try:
        return mesmo_incidente.vincular(
            supabase, str(caso_id), str(pedido.caso_principal_id), autor_id=me["id"], agora=relogio.agora()
        )
    except mesmo_incidente.CasoNaoEncontradoError as erro:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NAO_ENCONTRADO) from erro
    except mesmo_incidente.VinculoRecusadoError as erro:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(erro)) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _indisponivel(erro, FALHA) from erro


@router.delete("/notificacoes/{caso_id}/vinculo")
@limite_sem_ip.limitar("30/minute")
async def desvincular_do_caso_principal(
    request: Request,
    caso_id: UUID,
    _: dict = Depends(require_recurso_nsp(RECURSO_DO_VINCULO)),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """Desfaz o vínculo: o caso volta a contar sozinho."""
    try:
        mesmo_incidente.desvincular(supabase, str(caso_id))
    except mesmo_incidente.CasoNaoEncontradoError as erro:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NAO_ENCONTRADO) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _indisponivel(erro, FALHA) from erro
    return {"caso_principal": None}
