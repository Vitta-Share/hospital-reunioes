"""
Router de comentários em pendências.

Endpoints para CRUD de comentários com extração automática de menções @usuario.
"""

import logging

from fastapi import APIRouter, Depends, HTTPException, Query

from app.dependencies import (
    RECUSA_DO_NSP,
    foi_desligado,
    get_current_user,
    get_participante_for_user,
    get_recorte_das_pendencias,
    get_supabase_client,
    is_secretaria,
    require_acesso_reunioes,
    tem_acesso_reunioes,
    ve_a_pendencia,
)
from app.models.schemas import ComentarioCreate, ComentarioResponse
from app.services.mencoes import extrair_mencoes
from app.services.notificacao_service import (
    criar_notificacao_comentario,
    criar_notificacao_mencao,
)
from app.services.pendencia_service import e_lembrete_do_nucleo
from app.services.seguranca_do_paciente.reunioes import reunioes_do_nucleo

router = APIRouter(
    prefix="/pendencias",
    tags=["comentarios"],
    # Gate de contexto (ADR 0007): sem papel nas Reuniões -> 403 em todo o router.
    dependencies=[Depends(require_acesso_reunioes)],
)
logger = logging.getLogger(__name__)


def _participantes_mencionaveis(supabase, pendencia: dict) -> list[dict]:
    """Quem pode ser marcado com @ no chat da Pendência (issue #2296, ADR 0098,
    emenda da decisão 7): todo usuário ativo com papel nas Reuniões, porque a
    menção abre aquela Pendência para quem foi marcado (`ve_a_pendencia`).

    Ficam de fora o desligado, quem não tem papel nas Reuniões e a Secretária:
    os gates os barram das pendências e dos comentários, e a menção geraria
    notificação morta.

    A Pendência de Reunião do Núcleo segue quem já a enxerga pelo vínculo
    (responsável, co-responsável, Facilitador e super admins): o sigilo do
    Núcleo vem antes da menção (ADR 0095), e quem está fora dele não a abriria.
    """
    result = (
        supabase.table("participantes")
        .select("id, nome_completo, setor, is_super_admin, access_profile, ativo")
        .execute()
    )
    participantes = [
        p
        for p in (result.data or [])
        if tem_acesso_reunioes(p) and not foi_desligado(p) and p.get("access_profile") != "secretaria"
    ]
    if pendencia.get("id_reuniao") not in reunioes_do_nucleo(supabase):
        return participantes

    visiveis = {pendencia.get("responsavel_id"), pendencia.get("co_responsavel_id")}
    reuniao = supabase.table("reunioes").select("facilitador_id").eq("id_reuniao", pendencia["id_reuniao"]).execute()
    visiveis.update(row.get("facilitador_id") for row in (reuniao.data or []))
    visiveis.discard(None)

    return [p for p in participantes if p.get("is_super_admin") or p["id"] in visiveis]


async def _carregar_pendencia_visivel(
    id_acao: str,
    current_user: dict,
    supabase,
    fields: str = "id_acao, id_reuniao, responsavel_id, co_responsavel_id",
) -> dict:
    """Carrega a Pendência e aplica o recorte das Pendências (404 se fora dele):
    os comentários seguem quem vê a Pendência (issue #1863), e quem foi marcado
    com @ nela também a vê (issue #2296)."""
    pend = supabase.table("pendencias").select(fields).eq("id_acao", id_acao).execute()
    if not pend.data or e_lembrete_do_nucleo(pend.data[0]):
        raise HTTPException(status_code=404, detail="Pendência não encontrada")

    pendencia = pend.data[0]
    # O sigilo do Núcleo (issue #1772), antes do recorte e para todo perfil: o
    # super admin sem Acesso pleno só é barrado pelas `ocultas`, como no
    # `GET /pendencias/{id_acao}`.
    recorte = await get_recorte_das_pendencias(current_user, supabase)
    if pendencia.get("id_reuniao") in recorte.ocultas:
        raise HTTPException(status_code=403, detail=RECUSA_DO_NSP)
    if not ve_a_pendencia(supabase, recorte, pendencia):
        raise HTTPException(status_code=404, detail="Pendência não encontrada")
    return pendencia


@router.get("/{id_acao}/comentarios", response_model=list[ComentarioResponse])
async def list_comentarios(
    id_acao: str,
    limit: int = Query(50, le=200),
    offset: int = Query(0),
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Lista comentários de uma pendência, ordenados do mais antigo ao mais recente."""
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a comentários de pendências")

    await _carregar_pendencia_visivel(id_acao, current_user, supabase)

    result = (
        supabase.table("comentarios_pendencias")
        .select("*")
        .eq("id_acao", id_acao)
        .order("created_at", desc=False)
        .range(offset, offset + limit - 1)
        .execute()
    )

    return result.data or []


@router.get("/{id_acao}/mencionaveis")
async def listar_mencionaveis(
    id_acao: str,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
) -> list[dict]:
    """Lista participantes mencionáveis no chat da Pendência (quem enxerga a Pendência)."""
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a comentários de pendências")

    pendencia = await _carregar_pendencia_visivel(id_acao, current_user, supabase)

    return [
        {"id": p["id"], "nome_completo": p.get("nome_completo", ""), "setor": p.get("setor")}
        for p in _participantes_mencionaveis(supabase, pendencia)
    ]


@router.post("/{id_acao}/comentarios", response_model=ComentarioResponse, status_code=201)
async def create_comentario(
    id_acao: str,
    req: ComentarioCreate,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Cria um comentário na pendência e gera notificações de menção."""
    me_user = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me_user):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a comentários de pendências")

    # Verifica se a pendência existe e checa visibilidade
    pendencia = await _carregar_pendencia_visivel(
        id_acao,
        current_user,
        supabase,
        fields="id_acao, descricao_acao, responsavel_id, id_reuniao, co_responsavel_id",
    )

    # Resolve o autor
    autor = await get_participante_for_user(current_user, supabase, fields="id, nome_completo, auth_user_id")
    if not autor:
        raise HTTPException(status_code=403, detail="Participante não encontrado para o usuário autenticado")

    # Extrai menções (restritas a quem enxerga a Pendência)
    mencoes = extrair_mencoes(req.conteudo, _participantes_mencionaveis(supabase, pendencia))

    # Insere comentário
    comentario_data = {
        "id_acao": id_acao,
        "autor_id": autor["id"],
        "autor_nome": autor["nome_completo"],
        "conteudo": req.conteudo,
        "mencoes": mencoes,
    }
    result = supabase.table("comentarios_pendencias").insert(comentario_data).execute()

    if not result.data:
        raise HTTPException(status_code=500, detail="Erro ao criar comentário")

    comentario = result.data[0]
    logger.info(f"[Comentarios] Criado em {id_acao} por {autor['nome_completo']} ({len(mencoes)} menções)")

    # Notificar mencionados (inclusive automenção: quem se menciona quer o lembrete)
    for mencionado_id in mencoes:
        criar_notificacao_mencao(
            supabase,
            id_acao=id_acao,
            autor_nome=autor["nome_completo"],
            mencionado_id=mencionado_id,
            descricao_acao=pendencia.get("descricao_acao", ""),
        )

    # Notificar responsável da pendência (se não for o autor)
    responsavel_id = pendencia.get("responsavel_id")
    if responsavel_id and responsavel_id != autor["id"] and responsavel_id not in mencoes:
        criar_notificacao_comentario(
            supabase,
            id_acao=id_acao,
            autor_nome=autor["nome_completo"],
            responsavel_id=responsavel_id,
            autor_id=autor["id"],
        )

    return comentario


@router.delete("/{id_acao}/comentarios/{comentario_id}", status_code=204)
async def delete_comentario(
    id_acao: str,
    comentario_id: str,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Exclui um comentário. Apenas o autor pode excluir."""
    me_user = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me_user):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a comentários de pendências")

    # Verifica visibilidade da pendência
    await _carregar_pendencia_visivel(id_acao, current_user, supabase)

    result = (
        supabase.table("comentarios_pendencias")
        .select("id, autor_id")
        .eq("id", comentario_id)
        .eq("id_acao", id_acao)
        .execute()
    )

    if not result.data:
        raise HTTPException(status_code=404, detail="Comentário não encontrado")

    autor = await get_participante_for_user(current_user, supabase, fields="id, nome_completo, auth_user_id")
    if not autor or result.data[0]["autor_id"] != autor["id"]:
        raise HTTPException(status_code=403, detail="Apenas o autor pode excluir o comentário")

    supabase.table("comentarios_pendencias").delete().eq("id", comentario_id).execute()
    logger.info(f"[Comentarios] Excluído {comentario_id} de {id_acao}")
