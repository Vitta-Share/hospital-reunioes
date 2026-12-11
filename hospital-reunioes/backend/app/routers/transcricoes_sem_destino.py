"""A fila Transcrições sem destino (issue #2599, PRD #2260, ADR 0114).

A gravação do Fireflies que não casou com nenhuma Reunião espera no recibo
`gravacoes_do_fireflies`, no estado "na fila". Aqui quem conduz:

- vê a fila só com data, hora, duração e título (o texto nunca sai na lista),
  com a Reunião agendada dele sugerida pelo horário (o app sugere, a pessoa
  confirma; ADR 0114, decisão 1);
- puxa para a sugerida ou para outra Reunião agendada dele, cria uma Reunião
  com a Transcrição (o caminho do `upload-transcricao`), junta a segunda
  gravação e refaz a Ata (só antes de validar) ou descarta.

Puxar grava a Transcrição, dispara a Ata uma vez e tira o texto da fila. O
teto de uma Ata por gravação mora no recibo: ele sai de "na fila" numa
gravação condicional do banco, e quem chega depois leva 409. A Reunião do
Núcleo só recebe de quem conduz a Ata do Núcleo.
"""

from __future__ import annotations

import datetime as dt
import logging

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field
from starlette.requests import Request

from app.config import settings
from app.dependencies import (
    get_supabase_client,
    is_secretaria,
    require_acesso_reunioes,
    require_participante_reunioes,
)
from app.limiter import limiter
from app.models.schemas import FonteTranscricao, TipoReuniao
from app.routers.reunioes import _so_quem_conduz_a_ata_do_nucleo
from app.services import acesso_a_dados, audit, codigo_da_gravacao, gravacoes_do_fireflies, relogio, storage
from app.services.id_da_reuniao import gerar as gerar_id_da_reuniao

router = APIRouter(
    prefix="/transcricoes-sem-destino",
    tags=["reunioes"],
    dependencies=[Depends(require_acesso_reunioes)],
)
logger = logging.getLogger(__name__)

TABELA = gravacoes_do_fireflies.TABELA
_NA_FILA = gravacoes_do_fireflies.NA_FILA
# Estado de passagem enquanto a Transcrição sai da fila: tira o recibo de "na
# fila" antes de mexer na Reunião, para duas pessoas não puxarem a mesma.
_SAINDO = gravacoes_do_fireflies.RECEBIDA
_APAGADA = "apagada"

# A Ata ainda não validada: é a janela de Juntar e refazer a Ata.
_ANTES_DE_VALIDAR = ("AGUARDANDO_VALIDACAO", "AGUARDANDO_RESOLUCAO")

_CAMPOS_DA_REUNIAO = (
    "id_reuniao, titulo, data, hora_inicio, tipo, status_ata, facilitador_id, url_transcricao, codigo_gravacao"
)
_JA_SAIU = "Esta Transcrição já saiu da fila. Recarregue a tela."
_SO_AGENDADA_DELE = "Escolha uma Reunião agendada sua, ainda sem Transcrição."


class DestinoRequest(BaseModel):
    id_reuniao: str = Field(min_length=1, max_length=40)


class CriarReuniaoRequest(BaseModel):
    titulo: str = Field(min_length=1, max_length=200)
    tipo: TipoReuniao = TipoReuniao.GERENCIAL
    objetivo: str | None = Field(default=None, max_length=2000)


def _quem_conduz(me: dict) -> dict:
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")
    return me


def _minutos(hora) -> int | None:
    try:
        horas, minutos = str(hora).split(":")[:2]
        return int(horas) * 60 + int(minutos)
    except (TypeError, ValueError):
        return None


def _resumo(reuniao: dict) -> dict:
    return {
        "id_reuniao": reuniao["id_reuniao"],
        "titulo": reuniao.get("titulo"),
        "data": str(reuniao.get("data") or "")[:10],
        "hora_inicio": reuniao.get("hora_inicio"),
    }


def _reunioes_dele(supabase, me: dict) -> list[dict]:
    return (
        acesso_a_dados.executar(
            supabase.table("reunioes")
            .select(_CAMPOS_DA_REUNIAO)
            .eq("facilitador_id", me["id"])
            .is_("deleted_at", "null")
        )
        or []
    )


def _agendada_sem_transcricao(reuniao: dict) -> bool:
    return reuniao.get("status_ata") == "PROGRAMADA" and not reuniao.get("url_transcricao")


def _sugestao(recibo: dict, agendadas: list[dict]) -> dict | None:
    """A Reunião agendada do mesmo dia mais perto do horário da gravação."""
    do_dia = [r for r in agendadas if str(r.get("data") or "")[:10] == str(recibo.get("data") or "")[:10]]
    if not do_dia:
        return None
    hora = _minutos(recibo.get("hora"))

    def distancia(reuniao: dict) -> int:
        inicio = _minutos(reuniao.get("hora_inicio"))
        return abs(inicio - hora) if inicio is not None and hora is not None else 24 * 60

    return min(do_dia, key=distancia)


def _segunda_gravacao(recibo: dict, dele: list[dict]) -> dict | None:
    """A Reunião do código do título que já tem Transcrição e cuja Ata ainda
    espera validação: a gravação é a segunda daquela Reunião."""
    codigo = codigo_da_gravacao.ler_do_titulo(recibo.get("titulo"))
    if not codigo:
        return None
    return next(
        (
            r
            for r in dele
            if r.get("codigo_gravacao") == codigo
            and r.get("url_transcricao")
            and r.get("status_ata") in _ANTES_DE_VALIDAR
        ),
        None,
    )


@router.get("")
async def listar(
    me: dict = Depends(require_participante_reunioes),
    supabase=Depends(get_supabase_client),
):
    """A fila, sem o texto, com a sugestão de quem olha."""
    _quem_conduz(me)
    recibos = acesso_a_dados.executar(
        supabase.table(TABELA)
        .select("id, titulo, data, hora, duracao_minutos, expira_em")
        .eq("estado", _NA_FILA)
        .order("data", desc=True)
    )
    dele = _reunioes_dele(supabase, me)
    agendadas = [r for r in dele if _agendada_sem_transcricao(r)]
    itens = []
    for recibo in recibos or []:
        sugerida = _sugestao(recibo, agendadas)
        segunda = _segunda_gravacao(recibo, dele)
        itens.append(
            {
                "id": recibo["id"],
                "data": recibo.get("data"),
                "hora": recibo.get("hora"),
                "duracao_minutos": recibo.get("duracao_minutos"),
                "titulo": recibo.get("titulo"),
                "expira_em": recibo.get("expira_em"),
                "sugestao": _resumo(sugerida) if sugerida else None,
                "segunda_gravacao": _resumo(segunda) if segunda else None,
            }
        )
    agendadas.sort(key=lambda r: (str(r.get("data") or ""), str(r.get("hora_inicio") or "")))
    return {"itens": itens, "reunioes_agendadas": [_resumo(r) for r in agendadas]}


def _reuniao_dele(supabase, me: dict, id_reuniao: str) -> dict:
    linhas = acesso_a_dados.executar(
        supabase.table("reunioes")
        .select(_CAMPOS_DA_REUNIAO)
        .eq("id_reuniao", id_reuniao)
        .eq("facilitador_id", me["id"])
        .is_("deleted_at", "null")
    )
    if not linhas:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    _so_quem_conduz_a_ata_do_nucleo(supabase, me, id_reuniao)
    return linhas[0]


def _tirar_da_fila(supabase, id_recibo: int) -> str:
    """Toma o recibo (na fila -> saindo) e devolve o texto. 409 se outra
    pessoa chegou antes ou o recibo já não está na fila."""
    tomados = acesso_a_dados.executar(
        supabase.table(TABELA).update({"estado": _SAINDO}).eq("id", id_recibo).eq("estado", _NA_FILA)
    )
    if not tomados:
        raise HTTPException(status_code=409, detail=_JA_SAIU)
    return tomados[0].get("texto") or ""


def _devolver_a_fila(supabase, id_recibo: int) -> None:
    acesso_a_dados.executar(supabase.table(TABELA).update({"estado": _NA_FILA}).eq("id", id_recibo))


def _entregue(supabase, id_recibo: int, id_reuniao: str) -> None:
    acesso_a_dados.executar(
        supabase.table(TABELA)
        .update(
            {
                "estado": gravacoes_do_fireflies.ENTREGUE,
                "texto": None,
                "id_reuniao": id_reuniao,
                "updated_at": relogio.agora().isoformat(),
            }
        )
        .eq("id", id_recibo)
    )
    logger.info("[Fireflies] recibo=%s estado=entregue pela fila", id_recibo)


def _gerar_ata(background_tasks: BackgroundTasks, supabase, id_reuniao: str, texto: str, tipo: str | None) -> None:
    from app.pipeline import orchestrator

    background_tasks.add_task(
        orchestrator.run_pipeline, supabase, id_reuniao, texto.encode("utf-8"), texto, ".txt", tipo or "Gerencial"
    )


@router.post("/{id_recibo}/puxar")
@limiter.limit("10/minute")
async def puxar(
    request: Request,
    id_recibo: int,
    body: DestinoRequest,
    background_tasks: BackgroundTasks,
    me: dict = Depends(require_participante_reunioes),
    supabase=Depends(get_supabase_client),
):
    """Puxar para a sugerida ou Escolher outra: a Reunião agendada dele, sem
    Transcrição. A Ata sai uma vez e o texto sai da fila."""
    _quem_conduz(me)
    reuniao = _reuniao_dele(supabase, me, body.id_reuniao)
    if not _agendada_sem_transcricao(reuniao):
        raise HTTPException(status_code=409, detail=_SO_AGENDADA_DELE)

    texto = _tirar_da_fila(supabase, id_recibo)
    try:
        tomada = gravacoes_do_fireflies._gravar_na_reuniao(supabase, reuniao, texto)
    except Exception:
        _devolver_a_fila(supabase, id_recibo)
        raise HTTPException(status_code=502, detail="Não foi possível guardar a Transcrição. Tente de novo.")
    if not tomada:
        _devolver_a_fila(supabase, id_recibo)
        raise HTTPException(status_code=409, detail=_SO_AGENDADA_DELE)

    _entregue(supabase, id_recibo, reuniao["id_reuniao"])
    _gerar_ata(background_tasks, supabase, reuniao["id_reuniao"], texto, reuniao.get("tipo"))
    return {"id_reuniao": reuniao["id_reuniao"], "status": "PROCESSANDO"}


@router.post("/{id_recibo}/criar-reuniao")
@limiter.limit("10/minute")
async def criar_reuniao(
    request: Request,
    id_recibo: int,
    body: CriarReuniaoRequest,
    background_tasks: BackgroundTasks,
    me: dict = Depends(require_participante_reunioes),
    supabase=Depends(get_supabase_client),
):
    """Cria a Reunião com esta Transcrição, como o `upload-transcricao`, com a
    data e a hora da gravação e quem criou como facilitador."""
    _quem_conduz(me)
    linhas = acesso_a_dados.executar(
        supabase.table(TABELA).select("data, hora").eq("id", id_recibo).eq("estado", _NA_FILA)
    )
    if not linhas:
        raise HTTPException(status_code=409, detail=_JA_SAIU)
    try:
        data = dt.date.fromisoformat(str(linhas[0].get("data"))[:10])
    except ValueError:
        data = relogio.hoje()

    texto = _tirar_da_fila(supabase, id_recibo)
    id_reuniao = gerar_id_da_reuniao(data)
    try:
        acesso_a_dados.executar(
            supabase.table("reunioes").insert(
                {
                    "id_reuniao": id_reuniao,
                    "data": data.isoformat(),
                    "hora_inicio": linhas[0].get("hora"),
                    "tipo": body.tipo.value,
                    "objetivo": body.objetivo,
                    "titulo": body.titulo,
                    "status_ata": "PROCESSANDO",
                    "fonte": FonteTranscricao.FIREFLIES.value,
                    "facilitador_id": me["id"],
                    "criada_por": me["id"],
                }
            )
        )
        acesso_a_dados.executar(
            supabase.table("reuniao_participantes").insert({"id_reuniao": id_reuniao, "participante_id": me["id"]})
        )
    except Exception:
        _devolver_a_fila(supabase, id_recibo)
        logger.exception("Erro ao criar a Reunião da fila (recibo %s)", id_recibo)
        raise HTTPException(status_code=500, detail="Erro ao criar a Reunião.")

    _entregue(supabase, id_recibo, id_reuniao)
    _gerar_ata(background_tasks, supabase, id_reuniao, texto, body.tipo.value)
    return {"id_reuniao": id_reuniao, "titulo": body.titulo, "status": "PROCESSANDO"}


@router.post("/{id_recibo}/juntar")
@limiter.limit("10/minute")
async def juntar(
    request: Request,
    id_recibo: int,
    body: DestinoRequest,
    background_tasks: BackgroundTasks,
    me: dict = Depends(require_participante_reunioes),
    supabase=Depends(get_supabase_client),
):
    """Juntar e refazer a Ata: a segunda gravação entra depois da primeira e a
    Ata se refaz com as duas. Só antes de validar."""
    _quem_conduz(me)
    reuniao = _reuniao_dele(supabase, me, body.id_reuniao)
    id_reuniao = reuniao["id_reuniao"]
    if reuniao.get("status_ata") not in _ANTES_DE_VALIDAR or not reuniao.get("url_transcricao"):
        raise HTTPException(status_code=409, detail="Juntar e refazer a Ata só vale antes de validar a Ata.")

    texto = _tirar_da_fila(supabase, id_recibo)
    travada = acesso_a_dados.executar(
        supabase.table("reunioes")
        .update({"status_ata": "PROCESSANDO"})
        .eq("id_reuniao", id_reuniao)
        .in_("status_ata", list(_ANTES_DE_VALIDAR))
    )
    if not travada:
        _devolver_a_fila(supabase, id_recibo)
        raise HTTPException(status_code=409, detail="A Ata mudou de etapa. Recarregue a tela.")

    bucket = settings.supabase_storage_bucket_transcricoes
    primeira = storage.download_file(supabase, bucket, f"{id_reuniao}/transcricao.txt")
    if primeira is None:
        acesso_a_dados.executar(
            supabase.table("reunioes").update({"status_ata": reuniao["status_ata"]}).eq("id_reuniao", id_reuniao)
        )
        _devolver_a_fila(supabase, id_recibo)
        raise HTTPException(status_code=502, detail="Não foi possível ler a primeira Transcrição. Tente de novo.")

    anterior = primeira.decode("utf-8", errors="replace")
    juntas = anterior if anterior.endswith("\n") or not anterior else anterior + "\n"
    juntas += texto
    acesso_a_dados.executar(
        supabase.table("reunioes")
        .update(
            {
                "json_ata": None,
                "total_acoes": 0,
                "participantes_nao_reconhecidos": [],
                "url_pdf_preliminar": None,
                "ciclo_correcao": 0,
            }
        )
        .eq("id_reuniao", id_reuniao)
    )
    _entregue(supabase, id_recibo, id_reuniao)
    audit.log_action(
        supabase,
        actor=me,
        action="JUNTAR_TRANSCRICAO",
        target_type="reuniao",
        target_id=id_reuniao,
        metadata={"recibo": id_recibo, "status_before": reuniao["status_ata"]},
        request=request,
    )
    _gerar_ata(background_tasks, supabase, id_reuniao, juntas, reuniao.get("tipo"))
    return {"id_reuniao": id_reuniao, "status": "PROCESSANDO"}


@router.post("/{id_recibo}/descartar")
@limiter.limit("10/minute")
async def descartar(
    request: Request,
    id_recibo: int,
    me: dict = Depends(require_participante_reunioes),
    supabase=Depends(get_supabase_client),
):
    """Descartar apaga o texto e marca o recibo como apagado."""
    _quem_conduz(me)
    apagados = acesso_a_dados.executar(
        supabase.table(TABELA)
        .update({"estado": _APAGADA, "texto": None, "updated_at": relogio.agora().isoformat()})
        .eq("id", id_recibo)
        .eq("estado", _NA_FILA)
    )
    if not apagados:
        raise HTTPException(status_code=409, detail=_JA_SAIU)
    audit.log_action(
        supabase,
        actor=me,
        action="DESCARTAR_TRANSCRICAO_SEM_DESTINO",
        target_type="gravacao_do_fireflies",
        target_id=str(id_recibo),
        request=request,
    )
    logger.info("[Fireflies] recibo=%s estado=apagada pela fila", id_recibo)
    return {"id": id_recibo, "estado": _APAGADA}
