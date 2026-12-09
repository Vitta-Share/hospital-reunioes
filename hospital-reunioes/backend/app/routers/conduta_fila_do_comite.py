"""Canal de Conduta, a fila Gravações do Comitê sem destino e o BUSCAR NA FILA
do cartão do depoimento (issue #2608, PRD #2286, ADR 0115, decisão 8).

A fila só sai para quem tem depoimento ou reunião do Comitê em aberto num caso
que abre (o portão da lista e, além dele, os destinos). Puxar passa pelo
portão da ação do caso de destino. Toda rota passa pelo portão
(`app.services.conduta.portao`).
"""

from fastapi import APIRouter, Depends, HTTPException, status
from supabase import Client

from app.dependencies import get_supabase_client
from app.services.conduta import fila_do_comite
from app.services.conduta.portao import RECUSA, NoComite, portao_da_lista

router = APIRouter(prefix="/comite-de-conduta", tags=["canal-de-conduta"])


@router.get("/fila-do-comite")
async def ver_a_fila_do_comite(
    comite: NoComite = Depends(portao_da_lista), supabase: Client = Depends(get_supabase_client)
) -> dict:
    """Data, hora e duração de cada gravação, e para onde a pessoa pode puxar."""
    destinos = fila_do_comite.destinos(supabase, comite.casos)
    if not destinos:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=RECUSA)
    return {"itens": fila_do_comite.itens(supabase), "destinos": destinos}
