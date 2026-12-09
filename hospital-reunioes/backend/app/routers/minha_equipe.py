"""Minha equipe (issue #2610, ADR 0126, decisão 12): o Líder vê, só de
leitura, os Setores abaixo dele, quem lidera cada um e as pessoas lotadas,
com nome e cargo. Quem não lidera Setor com a visão liberada recebe 403."""

from fastapi import APIRouter, Depends, HTTPException, Request
from supabase import Client

from app.dependencies import barrar_desligado, get_current_user, get_participante_for_user, get_supabase_client
from app.limiter import limiter
from app.services.organograma import carregar_minha_equipe

router = APIRouter(prefix="/minha-equipe", tags=["organograma"])


@router.get("")
@limiter.limit("60/minute")
async def minha_equipe(
    request: Request,
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    me = await get_participante_for_user(current_user, supabase)
    if not me:
        raise HTTPException(status_code=403, detail="Esta tela é de quem lidera Setor.")
    barrar_desligado(me)
    setores = carregar_minha_equipe(supabase, str(me["id"]))
    if setores is None:
        raise HTTPException(status_code=403, detail="Esta tela é de quem lidera Setor.")
    return {"setores": setores}
