"""A Designação da investigação e a tela de quem investiga (issue #2536, PRD #2475).

- `GET /nsp/designacao/{id}`: a faixa, a sugestão, os candidatos, o
  colaborador e os impedidos pelos citados (`?citados=`), para a Presidência;
- `POST /nsp/designacao/{id}`: designar, com a trava de impedimento, dos
  Dados mínimos e do login;
- `GET /nsp/investigacoes/{id}`: a investigação, só com o login de quem foi
  designado ou colabora, mesmo sem ser do Núcleo. É exceção da varredura do
  gate de recurso: quem decide é a designação.
"""

from __future__ import annotations

import logging
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from postgrest.exceptions import APIError
from pydantic import BaseModel, Field
from supabase import Client

from app.dependencies import (
    barrar_desligado,
    get_current_user,
    get_participante_for_user,
    get_supabase_client,
    require_recurso_nsp,
)
from app.services import limite_sem_ip, relogio
from app.services.seguranca_do_paciente import designacao, notificacoes

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/nsp", tags=["seguranca-do-paciente"])

FALHA = "Não foi possível abrir a designação agora. Tente de novo em instantes."
RECUSA_DA_INVESTIGACAO = "Só quem foi designado ou colabora abre esta investigação."
TETO_DE_CITADOS = 20
# O id do participante: a coluna `citados` é VARCHAR(10)[].
IdDoCitado = Annotated[str, Field(min_length=1, max_length=10)]


def _fora_do_ar(erro: Exception) -> HTTPException:
    logger.error("Falha na designação do Núcleo: %s", type(erro).__name__)
    return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=FALHA)


@router.get("/designacao/{caso_id}")
@limite_sem_ip.limitar("60/minute")
async def opcoes_da_designacao(
    request: Request,
    caso_id: UUID,
    citados: list[IdDoCitado] = Query(default_factory=list, max_length=TETO_DE_CITADOS),
    _: dict = Depends(require_recurso_nsp("triagem")),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    try:
        return designacao.opcoes_do_caso(supabase, str(caso_id), citados, relogio.hoje())
    except designacao.CasoSemDesignacaoError as erro:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caso não encontrado.") from erro
    except designacao.DesignacaoRecusadaError as erro:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(erro)) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _fora_do_ar(erro) from erro


class PedidoDeDesignacao(BaseModel):
    investigador_id: str = Field(min_length=1, max_length=10)
    citados: list[IdDoCitado] = Field(default_factory=list, max_length=TETO_DE_CITADOS)


@router.post("/designacao/{caso_id}", status_code=status.HTTP_201_CREATED)
@limite_sem_ip.limitar("30/minute")
async def designar_quem_investiga(
    request: Request,
    caso_id: UUID,
    pedido: PedidoDeDesignacao,
    me: dict = Depends(require_recurso_nsp("triagem")),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    try:
        linha = designacao.designar(
            supabase,
            str(caso_id),
            investigador_id=pedido.investigador_id,
            citados=pedido.citados,
            autor_id=me["id"],
            agora=relogio.agora(),
        )
    except designacao.CasoSemDesignacaoError as erro:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caso não encontrado.") from erro
    except designacao.DesignacaoRecusadaError as erro:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(erro)) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _fora_do_ar(erro) from erro
    return {
        "id": linha["id"],
        "investigador_id": linha["investigador_id"],
        "colaborador_id": linha.get("colaborador_id"),
        "faixa": linha["faixa"],
    }


@router.get("/investigacoes/{caso_id}")
@limite_sem_ip.limitar("60/minute")
async def investigacao_do_caso(
    request: Request,
    caso_id: UUID,
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """A investigação abre só com login, para quem a designação aponta. O
    paciente vem junto: quem investiga precisa achar o prontuário."""
    try:
        me = await get_participante_for_user(current_user, supabase)
        barrar_desligado(me)
        atual = designacao.vigente(supabase, str(caso_id))
        papel = designacao.papel_na_investigacao(atual, (me or {}).get("id"))
        if papel is None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=RECUSA_DA_INVESTIGACAO)
        caso = notificacoes.abrir(supabase, str(caso_id), com_identidade=False, com_paciente=True)
    except (APIError, httpx.HTTPError) as erro:
        raise _fora_do_ar(erro) from erro
    if caso is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caso não encontrado.")
    return {
        **caso,
        "papel": papel,
        "pode_concluir": papel == designacao.INVESTIGADOR,
        "faixa_da_designacao": atual["faixa"],
    }
