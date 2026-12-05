"""A rota de acesso (issue #2503, PRD #2491): o que a pessoa logada pode em
cada módulo, pela regra de `app.services.acesso`. Os gates das rotas de cada
módulo continuam decidindo; esta rota só responde à pessoa."""

from fastapi import APIRouter, Depends, Request
from supabase import Client

from app.dependencies import barrar_desligado, get_current_user, get_participante_for_user, get_supabase_client
from app.limiter import limiter
from app.services import acesso
from app.services.conduta.acesso import hoje_em_sao_paulo

router = APIRouter(prefix="/acesso", tags=["acesso"])


@router.get("")
@limiter.limit("60/minute")
async def meu_acesso(
    request: Request,
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    me = await get_participante_for_user(current_user, supabase)
    barrar_desligado(me)
    return acesso.acesso_da_pessoa(supabase, me, hoje_em_sao_paulo())
