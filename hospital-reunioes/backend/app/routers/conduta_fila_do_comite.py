"""Canal de Conduta, a fila Gravações do Comitê sem destino e o BUSCAR NA FILA
do cartão do depoimento (issue #2608, PRD #2286, ADR 0115, decisão 8).

A fila só sai para quem tem depoimento ou reunião do Comitê em aberto num caso
que abre (o portão da lista e, além dele, os destinos). Puxar passa pelo
portão da ação do caso de destino. Toda rota passa pelo portão
(`app.services.conduta.portao`).
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from supabase import Client

from app.dependencies import get_supabase_client
from app.services.conduta import ata, cifra, depoimentos, fila_do_comite
from app.services.conduta.portao import INDISPONIVEL, RECUSA, CasoAberto, NoComite, portao_da_acao, portao_da_lista

router = APIRouter(prefix="/comite-de-conduta", tags=["canal-de-conduta"])


def _agir(funcao, *argumentos):
    try:
        return funcao(*argumentos)
    except (depoimentos.DepoimentoRecusadoError, ata.AtaRecusadaError) as recusa:
        raise HTTPException(status_code=recusa.status, detail=recusa.mensagem) from recusa
    except cifra.CifraIndisponivelError as erro:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=INDISPONIVEL) from erro


@router.get("/fila-do-comite")
async def ver_a_fila_do_comite(
    comite: NoComite = Depends(portao_da_lista), supabase: Client = Depends(get_supabase_client)
) -> dict:
    """Data, hora e duração de cada gravação, e para onde a pessoa pode puxar."""
    destinos = fila_do_comite.destinos(supabase, comite.casos)
    if not destinos:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=RECUSA)
    return {"itens": fila_do_comite.itens(supabase), "destinos": destinos}


@router.post("/casos/{caso_id}/depoimentos/{depoimento_id}/fila-do-comite/{item_id}")
async def puxar_da_fila_do_comite_para_o_depoimento(
    depoimento_id: UUID,
    item_id: UUID,
    aberto: CasoAberto = Depends(portao_da_acao),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    _agir(fila_do_comite.puxar_para_o_depoimento, supabase, aberto, str(depoimento_id), str(item_id))
    return {"ok": True}


@router.post("/casos/{caso_id}/reuniao/fila-do-comite/{item_id}")
async def puxar_da_fila_do_comite_para_a_reuniao(
    item_id: UUID,
    aberto: CasoAberto = Depends(portao_da_acao),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    _agir(fila_do_comite.puxar_para_a_reuniao, supabase, aberto, str(item_id))
    return {"ok": True}


@router.get("/casos/{caso_id}/depoimentos/{depoimento_id}/fila-das-reunioes")
async def buscar_na_fila_das_reunioes(
    depoimento_id: UUID,
    aberto: CasoAberto = Depends(portao_da_acao),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """BUSCAR NA FILA: a fila Transcrições sem destino, com data, hora e
    duração, sem o título nem o texto."""
    return {"itens": _agir(fila_do_comite.fila_das_reunioes, supabase, aberto, str(depoimento_id))}


@router.post("/casos/{caso_id}/depoimentos/{depoimento_id}/fila-das-reunioes/{id_recibo}")
async def puxar_da_fila_das_reunioes_para_o_depoimento(
    depoimento_id: UUID,
    id_recibo: int,
    aberto: CasoAberto = Depends(portao_da_acao),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    _agir(fila_do_comite.buscar_na_fila_das_reunioes, supabase, aberto, str(depoimento_id), id_recibo)
    return {"ok": True}
