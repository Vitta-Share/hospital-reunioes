"""A Designação da investigação e a tela de quem investiga (issue #2536, PRD #2475).

- `GET /nsp/designacao/{id}`: a faixa, a sugestão, os candidatos, o
  colaborador e os impedidos pelos citados (`?citados=`), para a Presidência;
- `POST /nsp/designacao/{id}`: designar, com a trava de impedimento, dos
  Dados mínimos e do login;
- `GET /nsp/investigacoes/{id}`: a investigação, só com o login de quem foi
  designado ou colabora, mesmo sem ser do Núcleo. É exceção da varredura do
  gate de recurso: quem decide é a designação;
- `PUT /nsp/investigacoes/{id}/retorno`: o rascunho do retorno em camadas,
  de quem investiga ou colabora (issue #2537);
- `POST /nsp/investigacoes/{id}/conclusao`: a conclusão, só de quem investiga,
  depois da revisão do agente (issue #2538): insuficiente volta os motivos
  sem concluir, e `concluir_assim_mesmo` conclui com a marca do aviso;
- `POST /nsp/designacao/{id}/secoes-completas`: a Presidência pede as seções
  5 a 10 fora da faixa A;
- `POST /nsp/designacao/{id}/devolucao`: a Presidência devolve a investigação
  concluída, uma vez só, com motivo.

A designação dispara o roteiro do agente da investigação, em segundo plano.
"""

from __future__ import annotations

import logging
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, status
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
from app.services import ai_processor, limite_sem_ip, relogio
from app.services.seguranca_do_paciente import designacao, investigacao, notificacoes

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
        opcoes = designacao.opcoes_do_caso(supabase, str(caso_id), citados, relogio.hoje())
        situacao = investigacao.situacao_para_a_presidencia(supabase, str(caso_id)) if opcoes["designacao"] else None
        return {**opcoes, "investigacao": situacao}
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
    tarefas: BackgroundTasks,
    me: dict = Depends(require_recurso_nsp("triagem")),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    agora = relogio.agora()
    try:
        linha = designacao.designar(
            supabase,
            str(caso_id),
            investigador_id=pedido.investigador_id,
            citados=pedido.citados,
            autor_id=me["id"],
            agora=agora,
        )
    except designacao.CasoSemDesignacaoError as erro:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caso não encontrado.") from erro
    except designacao.DesignacaoRecusadaError as erro:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(erro)) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _fora_do_ar(erro) from erro
    investigacao.agendar_roteiro_da_investigacao(tarefas, supabase, str(caso_id), agora)
    return {
        "id": linha["id"],
        "investigador_id": linha["investigador_id"],
        "colaborador_id": linha.get("colaborador_id"),
        "faixa": linha["faixa"],
    }


RECUSA_DA_CONCLUSAO = "Só quem foi designado para investigar conclui o caso."
JA_CONCLUIDA = "Esta investigação já foi concluída."


async def _quem_abre_a_investigacao(current_user: dict, supabase: Client, caso_id: str) -> tuple[dict, str, dict]:
    """A designação vigente, o papel de quem pede e a pessoa. Só quem a
    designação aponta passa."""
    me = await get_participante_for_user(current_user, supabase)
    barrar_desligado(me)
    atual = designacao.vigente(supabase, caso_id)
    papel = designacao.papel_na_investigacao(atual, (me or {}).get("id"))
    if papel is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=RECUSA_DA_INVESTIGACAO)
    return atual, papel, me


@router.get("/investigacoes/{caso_id}")
@limite_sem_ip.limitar("60/minute")
async def investigacao_do_caso(
    request: Request,
    caso_id: UUID,
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """A investigação abre só com login, para quem a designação aponta. O
    paciente vem junto: quem investiga precisa achar o prontuário. Com ela, o
    roteiro do agente (ou nada) e o retorno em camadas (issue #2537)."""
    try:
        atual, papel, _ = await _quem_abre_a_investigacao(current_user, supabase, str(caso_id))
        caso = notificacoes.abrir(supabase, str(caso_id), com_identidade=False, com_paciente=True)
        guiada = investigacao.investigacao_para_a_tela(supabase, str(caso_id), atual) if caso else {}
    except (APIError, httpx.HTTPError) as erro:
        raise _fora_do_ar(erro) from erro
    if caso is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caso não encontrado.")
    return {
        **caso,
        **guiada,
        "papel": papel,
        "pode_concluir": papel == designacao.INVESTIGADOR and not guiada.get("concluida_em"),
        "faixa_da_designacao": atual["faixa"],
    }


class PedidoDoRetorno(BaseModel):
    retorno: dict


class PedidoDaConclusao(PedidoDoRetorno):
    # Depois do aviso de insuficiente, quem investiga conclui assim mesmo.
    concluir_assim_mesmo: bool = False


class PedidoDeDevolucao(BaseModel):
    motivo: str = Field(max_length=4000)


@router.put("/investigacoes/{caso_id}/retorno")
@limite_sem_ip.limitar("60/minute")
async def gravar_o_retorno_da_investigacao(
    request: Request,
    caso_id: UUID,
    pedido: PedidoDoRetorno,
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """O rascunho do retorno, de quem investiga ou colabora."""
    try:
        await _quem_abre_a_investigacao(current_user, supabase, str(caso_id))
        retorno = investigacao.salvar_o_retorno(supabase, str(caso_id), pedido.retorno, relogio.agora())
    except investigacao.InvestigacaoJaConcluidaError as erro:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=JA_CONCLUIDA) from erro
    except investigacao.RetornoInvalidoError as erro:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(erro)) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _fora_do_ar(erro) from erro
    return {"retorno": retorno}


@router.post("/investigacoes/{caso_id}/conclusao")
@limite_sem_ip.limitar("30/minute")
async def concluir_a_investigacao_do_caso(
    request: Request,
    caso_id: UUID,
    pedido: PedidoDaConclusao,
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """A conclusão, só de quem investiga: o retorno mínimo em todo caso, e as
    seções 5 a 10 na faixa A ou a pedido da Presidência."""
    caso = str(caso_id)
    agora = relogio.agora()
    try:
        atual, papel, me = await _quem_abre_a_investigacao(current_user, supabase, caso)
        if papel != designacao.INVESTIGADOR:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=RECUSA_DA_CONCLUSAO)
        preparada = investigacao.preparar_a_conclusao(supabase, caso, pedido.retorno, designacao=atual)
        lido = investigacao.aviso_ja_lido(preparada) if pedido.concluir_assim_mesmo else None
        revisao = lido or await ai_processor.chamar_ia_fora_do_loop(
            investigacao.revisar_a_investigacao, supabase, caso, preparada.retorno, agora
        )
        if revisao["veredito"] == investigacao.INSUFICIENTE and lido is None:
            investigacao.guardar_o_aviso(supabase, caso, preparada.retorno, revisao, agora)
            return {"concluida": False, "revisao": {"veredito": revisao["veredito"], "motivos": revisao["motivos"]}}
        return investigacao.gravar_a_conclusao(
            supabase,
            caso,
            preparada,
            revisao=revisao,
            apos_aviso=lido is not None,
            designacao=atual,
            autor_id=me["id"],
            agora=agora,
        )
    except investigacao.InvestigacaoJaConcluidaError as erro:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=JA_CONCLUIDA) from erro
    except investigacao.RetornoInvalidoError as erro:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(erro)) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _fora_do_ar(erro) from erro


@router.post("/designacao/{caso_id}/secoes-completas")
@limite_sem_ip.limitar("30/minute")
async def pedir_as_secoes_completas_do_caso(
    request: Request,
    caso_id: UUID,
    me: dict = Depends(require_recurso_nsp("triagem")),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """A Presidência pede as seções 5 a 10 a quem investiga."""
    try:
        atual = designacao.vigente(supabase, str(caso_id))
        if atual is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Designe quem investiga antes.")
        return investigacao.pedir_as_secoes_completas(
            supabase, str(caso_id), designacao=atual, autor_id=me["id"], agora=relogio.agora()
        )
    except investigacao.InvestigacaoJaConcluidaError as erro:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=JA_CONCLUIDA) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _fora_do_ar(erro) from erro


@router.post("/designacao/{caso_id}/devolucao")
@limite_sem_ip.limitar("30/minute")
async def devolver_a_investigacao_do_caso(
    request: Request,
    caso_id: UUID,
    pedido: PedidoDeDevolucao,
    me: dict = Depends(require_recurso_nsp("triagem")),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """A Presidência devolve a investigação concluída, uma vez só, com motivo
    (issue #2538)."""
    try:
        atual = designacao.vigente(supabase, str(caso_id))
        if atual is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Designe quem investiga antes.")
        return investigacao.devolver_a_investigacao(
            supabase, str(caso_id), pedido.motivo, designacao=atual, autor_id=me["id"], agora=relogio.agora()
        )
    except investigacao.DevolucaoRecusadaError as erro:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(erro)) from erro
    except investigacao.RetornoInvalidoError as erro:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(erro)) from erro
    except (APIError, httpx.HTTPError) as erro:
        raise _fora_do_ar(erro) from erro
