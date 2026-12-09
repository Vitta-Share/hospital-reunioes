"""As Rotinas e as Verificações (ADR 0098, decisão 9; issue #1874).

Quem vê e quem age sai do vínculo, como na Pendência (decisão 7): o
responsável marca os ciclos dele; o Facilitador da Reunião vê, marca pelo
responsável (quem não entra no app) e encerra; o Super admin vê e faz tudo,
fora das Reuniões do Núcleo que ele não alcança. Fora do vínculo, 404.

O Líder (issue #2605, ADR 0126) vê a Rotina e as Verificações quando o Setor
atual do responsável está nos Setores sob ele, e quem tem a marca do hospital
inteiro vê todas, menos as das Reuniões ocultas do Núcleo. Os dois só veem:
as rotas de agir pedem o vínculo e os recusam com 403.

Realizada é um clique (a mesma rota do botão da Minha Fila); Não realizada e
o encerramento pedem anotação.
"""

from __future__ import annotations

import logging
from datetime import date, datetime, time, timedelta
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.dependencies import (
    get_current_user,
    get_participante_for_user,
    get_supabase_client,
    is_secretaria,
    is_super_admin,
    require_acesso_reunioes,
    reunioes_ocultas,
)
from app.services import rotina_service
from app.services.feriados import carregar_feriados
from app.services.nivel_do_prazo import (
    CONCLUIDO_NIVEL,
    FUSO,
    NO_PRAZO,
    SEM_PRAZO,
    VENCE_HOJE,
    VENCIDO,
    nivel_do_prazo,
)
from app.services.organograma import carregar_arvore, carregar_marca, setores_sob
from app.services.pendencias_consulta import as_data
from app.services.rotina_ciclo import NAO_REALIZADA, REALIZADA, VerificacaoRecusada

router = APIRouter(
    prefix="/rotinas",
    tags=["rotinas"],
    # Gate de contexto (ADR 0007): sem papel nas Reuniões -> 403 em todo o router.
    dependencies=[Depends(require_acesso_reunioes)],
)
logger = logging.getLogger(__name__)

RESPONSAVEL = "responsavel"
FACILITADOR = "facilitador"
SUPER_ADMIN = "super_admin"
# Vê pela hierarquia ou pela marca, sem agir (issue #2605).
LIDER = "lider"
AGEM = frozenset({RESPONSAVEL, FACILITADOR, SUPER_ADMIN})


class AnotacaoRequest(BaseModel):
    # O mesmo teto da anotação da Pendência (AcaoPendenciaRequest).
    anotacao: str | None = Field(default=None, max_length=5000)


class FrequenciaRequest(BaseModel):
    frequencia: str = Field(max_length=20)


class CicloEmAberto(BaseModel):
    inicio: date
    fim: date
    atrasado: bool


class VerificacaoResponse(BaseModel):
    ciclo_inicio: date
    ciclo_fim: date
    resultado: str
    anotacao: str | None = None
    atrasada: bool
    marcada_por_nome: str


class RotinaResponse(BaseModel):
    id: str
    id_reuniao: str
    reuniao_titulo: str | None = None
    descricao: str
    responsavel_id: str | None = None
    responsavel_nome: str
    frequencia: str | None = None
    comeca_em: date | None = None
    status: str
    encerrada_em: date | None = None
    anotacao_encerramento: str | None = None
    ciclos_em_aberto: list[CicloEmAberto]
    verificacoes: list[VerificacaoResponse]
    pode_marcar: bool
    pode_encerrar: bool
    # A Rotina que veio do fluxo contínuo espera o Facilitador (issue #1877).
    pode_escolher_frequencia: bool = False
    # A lista do visual novo (issue #2406): o selo pelo ciclo em aberto mais
    # antigo, os últimos ciclos (até 6, do mais antigo ao mais novo) e se a
    # Rotina está no nome de quem pede.
    nivel_do_prazo: int = 0
    rotulo_do_selo: str = "Sem prazo"
    ultimos_ciclos: list[Literal["realizada", "nao_realizada", "atrasada"]] = []
    e_minha: bool = False


class NumerosDasRotinas(BaseModel):
    """A faixa e os três cartões de Rotinas no visual novo (issue #2406)."""

    no_meu_nome: int = 0
    das_minhas_reunioes: int = 0
    ciclos_vencidos: int = 0
    vencem_hoje: int = 0
    # Ciclos realizados entre os que fecharam ou foram marcados em 90 dias, em
    # porcentagem; None sem ciclo nenhum.
    realizadas_90_dias: int | None = None


async def _quem_pede(current_user: dict, supabase) -> dict | None:
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a Rotinas")
    return me


def _reunioes(supabase, ids: list[str]) -> dict[str, dict]:
    if not ids:
        return {}
    linhas = (
        supabase.table("reunioes").select("id_reuniao, titulo, facilitador_id").in_("id_reuniao", ids).execute().data
    )
    return {r["id_reuniao"]: r for r in linhas or []}


def _papeis(rotina: dict, reuniao: dict | None, me: dict | None) -> set[str]:
    papeis: set[str] = set()
    if is_super_admin(me):
        papeis.add(SUPER_ADMIN)
    meu_id = (me or {}).get("id")
    if meu_id is not None:
        if rotina.get("responsavel_id") == meu_id:
            papeis.add(RESPONSAVEL)
        if reuniao and reuniao.get("facilitador_id") == meu_id:
            papeis.add(FACILITADOR)
    return papeis


def _equipe(supabase, me: dict | None) -> tuple[frozenset[str], bool]:
    """Os Setores sob quem pede e a marca do hospital inteiro (o organograma
    da #2232). O Super admin já vê tudo e não paga a consulta."""
    meu_id = (me or {}).get("id")
    if meu_id is None or is_super_admin(me):
        return frozenset(), False
    return setores_sob(carregar_arvore(supabase), meu_id), carregar_marca(supabase, meu_id)


def _da_equipe(supabase, setores: frozenset[str]) -> list[str]:
    """As Rotinas cujo responsável está hoje lotado num dos Setores, pela view
    `rotinas_setor_atual` da migration 250."""
    if not setores:
        return []
    linhas = (
        supabase.table("rotinas_setor_atual").select("id").in_("responsavel_setor_id", sorted(setores)).execute().data
    )
    return [linha["id"] for linha in linhas or []]


def _autor(me: dict | None, current_user: dict) -> dict:
    return {
        "autor_id": (me or {}).get("id"),
        "autor_nome": (me or {}).get("nome_completo") or current_user.get("email") or "Sem nome",
    }


async def _rotina_e_papeis(id_rotina: UUID, current_user: dict, supabase) -> tuple[dict, dict | None, set[str]]:
    """A Rotina que quem pede alcança e os papéis dele nela. O Núcleo oculto e
    quem está fora do vínculo recebem 404, sem dizer que ela existe."""
    me = await _quem_pede(current_user, supabase)
    linhas = supabase.table("rotinas").select("*").eq("id", str(id_rotina)).execute().data
    if not linhas or linhas[0]["id_reuniao"] in set(reunioes_ocultas(supabase, me)):
        raise HTTPException(status_code=404, detail="Rotina não encontrada")
    rotina = linhas[0]
    papeis = _papeis(rotina, _reunioes(supabase, [rotina["id_reuniao"]]).get(rotina["id_reuniao"]), me)
    if not papeis:
        setores, marca = _equipe(supabase, me)
        if marca or rotina["id"] in _da_equipe(supabase, setores):
            papeis = {LIDER}
    if not papeis:
        raise HTTPException(status_code=404, detail="Rotina não encontrada")
    return rotina, me, papeis


async def _rotina_de_quem_age(id_rotina: UUID, current_user: dict, supabase) -> tuple[dict, dict | None, set[str]]:
    """A Rotina para marcar: o Líder e a marca veem, mas não marcam."""
    rotina, me, papeis = await _rotina_e_papeis(id_rotina, current_user, supabase)
    if not papeis & AGEM:
        raise HTTPException(status_code=403, detail="Só o responsável ou o Facilitador da Reunião marca a Rotina")
    return rotina, me, papeis


def _visiveis(supabase, me: dict | None) -> list[dict]:
    if not me:
        return []
    setores, marca = _equipe(supabase, me)
    if is_super_admin(me) or marca:
        return supabase.table("rotinas").select("*").execute().data or []
    linhas = {
        r["id"]: r for r in supabase.table("rotinas").select("*").eq("responsavel_id", me["id"]).execute().data or []
    }
    facilitadas = [
        r["id_reuniao"]
        for r in supabase.table("reunioes").select("id_reuniao").eq("facilitador_id", me["id"]).execute().data or []
    ]
    if facilitadas:
        for r in supabase.table("rotinas").select("*").in_("id_reuniao", facilitadas).execute().data or []:
            linhas.setdefault(r["id"], r)
    da_equipe = [i for i in _da_equipe(supabase, setores) if i not in linhas]
    if da_equipe:
        for r in supabase.table("rotinas").select("*").in_("id", da_equipe).execute().data or []:
            linhas.setdefault(r["id"], r)
    return list(linhas.values())


def rotinas_visiveis(supabase, me: dict | None) -> list[dict]:
    """As Rotinas que a lista mostra a `me`, sem as das Reuniões ocultas do
    Núcleo. O "Ver como" da aba Organograma conta por aqui (issue #2609)."""
    ocultas = set(reunioes_ocultas(supabase, me))
    return [r for r in _visiveis(supabase, me) if r["id_reuniao"] not in ocultas]


# Os últimos ciclos da linha (issue #2406): seis traços, como no site do diretor.
ULTIMOS_CICLOS = 6
# A janela da porcentagem de realizadas, a mesma das entregas no prazo do Início.
DIAS_DOS_NUMEROS = 90


def _feriados(supabase) -> frozenset[date]:
    """Os feriados do Nível do prazo. O calendário que não abre não derruba a
    lista: o nível conta sem feriado, como no Início."""
    try:
        return carregar_feriados(supabase)
    except Exception:
        logger.exception("[Rotinas] Os feriados não carregaram: o nível do prazo conta sem eles")
        return frozenset()


def _selo(rotina: dict, em_aberto: list, hoje: date, feriados: frozenset[date]) -> tuple[int, str]:
    """O Nível do prazo e o rótulo pelo ciclo em aberto mais antigo. A Rotina
    encerrada e a sem frequência ficam cinza; a que tem todos os ciclos
    marcados, concluída; a que ainda não começou, no prazo."""
    if rotina.get("status") != rotina_service.ATIVA:
        return SEM_PRAZO, "Encerrada"
    if not rotina.get("frequencia"):
        return SEM_PRAZO, "Sem prazo"
    if not em_aberto:
        comeca_em = as_data(rotina.get("comeca_em"))
        if comeca_em is not None and comeca_em > hoje:
            return NO_PRAZO, f"Começa em {comeca_em:%d/%m}"
        return CONCLUIDO_NIVEL, "Realizada no ciclo"
    fim = min(em_aberto, key=lambda c: c.inicio).fim
    agora = datetime.combine(hoje, time(12, 0), tzinfo=FUSO)
    nivel = nivel_do_prazo(fim, None, agora, feriados=feriados).nivel
    if nivel == VENCIDO:
        return nivel, "Ciclo vencido"
    if nivel == VENCE_HOJE:
        return nivel, "Vence hoje"
    return nivel, f"Verificar até {fim:%d/%m}"


def _por_ciclo(rotina: dict, feitas: list[dict], hoje: date) -> list[tuple[date, str]]:
    """Cada ciclo devido até hoje, do mais antigo ao mais novo, com o fim e o
    que houve: realizada, não realizada, ou atrasada quando fechou sem
    marcação. O ciclo de agora ainda sem marcação fica de fora."""
    marcadas = {str(v.get("ciclo_inicio"))[:10]: v for v in feitas}
    saida: list[tuple[date, str]] = []
    for ciclo in rotina_service.devidos(rotina, hoje):
        v = marcadas.get(ciclo.inicio.isoformat())
        if v is not None:
            saida.append((ciclo.fim, "realizada" if v.get("resultado") == REALIZADA else "nao_realizada"))
        elif ciclo.fim < hoje:
            saida.append((ciclo.fim, "atrasada"))
    return saida


def _montar(supabase, me: dict | None, so_onde_age: bool = False) -> tuple[list[dict], set[str], tuple[int, int]]:
    """As Rotinas de quem pede, montadas para a lista, as Reuniões que ele
    conduz e, nos ciclos de 90 dias, quantos foram realizados e quantos contam.
    Com `so_onde_age`, ficam de fora as que ele só vê, como Líder ou pela marca
    (os números da issue #2605)."""
    rotinas = rotinas_visiveis(supabase, me)
    reunioes = _reunioes(supabase, sorted({r["id_reuniao"] for r in rotinas}))
    if so_onde_age:
        rotinas = [r for r in rotinas if _papeis(r, reunioes.get(r["id_reuniao"]), me) & AGEM]
    marcadas = rotina_service.verificacoes_de(supabase, [r["id"] for r in rotinas])
    hoje = rotina_service.hoje_em_brasilia()
    desde = hoje - timedelta(days=DIAS_DOS_NUMEROS - 1)
    feriados = _feriados(supabase) if rotinas else frozenset()
    meu_id = (me or {}).get("id")
    conduz = {i for i, r in reunioes.items() if meu_id is not None and r.get("facilitador_id") == meu_id}
    realizadas = contam = 0
    saida = []
    for rotina in rotinas:
        reuniao = reunioes.get(rotina["id_reuniao"])
        papeis = _papeis(rotina, reuniao, me)
        feitas = sorted(marcadas.get(rotina["id"], []), key=lambda v: str(v["ciclo_inicio"]), reverse=True)
        em_aberto = rotina_service.ciclos_em_aberto(rotina, feitas, hoje)
        nivel, rotulo = _selo(rotina, em_aberto, hoje, feriados)
        ciclos = _por_ciclo(rotina, feitas, hoje)
        da_janela = [o for fim, o in ciclos if fim >= desde]
        realizadas += da_janela.count("realizada")
        contam += len(da_janela)
        saida.append(
            {
                **rotina,
                "reuniao_titulo": (reuniao or {}).get("titulo"),
                "ciclos_em_aberto": [{"inicio": c.inicio, "fim": c.fim, "atrasado": c.fim < hoje} for c in em_aberto],
                "verificacoes": feitas,
                "nivel_do_prazo": nivel,
                "rotulo_do_selo": rotulo,
                "ultimos_ciclos": [o for _, o in ciclos][-ULTIMOS_CICLOS:],
                "e_minha": meu_id is not None and rotina.get("responsavel_id") == meu_id,
                "pode_marcar": bool(papeis & AGEM),
                "pode_encerrar": rotina.get("status") == rotina_service.ATIVA
                and bool(papeis & {FACILITADOR, SUPER_ADMIN}),
                "pode_escolher_frequencia": rotina.get("status") == rotina_service.ATIVA
                and not rotina.get("frequencia")
                and bool(papeis & {FACILITADOR, SUPER_ADMIN}),
            }
        )
    saida.sort(key=lambda r: (r["status"] != rotina_service.ATIVA, r["descricao"].lower()))
    return saida, conduz, (realizadas, contam)


@router.get("", response_model=list[RotinaResponse])
async def listar_rotinas(
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """As Rotinas de quem pede, com os ciclos em aberto e as Verificações."""
    me = await _quem_pede(current_user, supabase)
    return _montar(supabase, me)[0]


@router.get("/numeros", response_model=NumerosDasRotinas)
async def numeros_das_rotinas(
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """A faixa e os cartões de Rotinas (issue #2406): as ativas no nome de
    quem pede e as das Reuniões que ele conduz, os ciclos vencidos, os que
    vencem hoje e a porcentagem de realizadas em 90 dias. As da Equipe que o
    Líder só acompanha não contam (issue #2605)."""
    me = await _quem_pede(current_user, supabase)
    rotinas, conduz, (realizadas, contam) = _montar(supabase, me, so_onde_age=True)
    ativas = [r for r in rotinas if r["status"] == rotina_service.ATIVA]
    return NumerosDasRotinas(
        no_meu_nome=sum(1 for r in ativas if r["e_minha"]),
        das_minhas_reunioes=sum(1 for r in ativas if not r["e_minha"] and r["id_reuniao"] in conduz),
        ciclos_vencidos=sum(1 for r in ativas if r["nivel_do_prazo"] == VENCIDO),
        vencem_hoje=sum(1 for r in ativas if r["nivel_do_prazo"] == VENCE_HOJE),
        realizadas_90_dias=round(100 * realizadas / contam) if contam else None,
    )


def _marcar(rotina: dict, inicio: date, resultado: str, anotacao: str | None, autor: dict, supabase) -> dict:
    try:
        return rotina_service.marcar(supabase, rotina, inicio, resultado, anotacao, **autor)
    except (VerificacaoRecusada, rotina_service.CicloInexistente) as recusa:
        raise HTTPException(status_code=422, detail=str(recusa)) from recusa
    except rotina_service.JaMarcada as recusa:
        raise HTTPException(status_code=409, detail=str(recusa)) from recusa


@router.post("/{id_rotina}/ciclos/{inicio}/realizada", status_code=201, response_model=VerificacaoResponse)
async def marcar_realizada(
    id_rotina: UUID,
    inicio: date,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Realizada é um clique, sem anotação."""
    rotina, me, _ = await _rotina_de_quem_age(id_rotina, current_user, supabase)
    return _marcar(rotina, inicio, REALIZADA, None, _autor(me, current_user), supabase)


@router.post("/{id_rotina}/ciclos/{inicio}/nao-realizada", status_code=201, response_model=VerificacaoResponse)
async def marcar_nao_realizada(
    id_rotina: UUID,
    inicio: date,
    body: AnotacaoRequest,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Não realizada pede anotação."""
    rotina, me, _ = await _rotina_de_quem_age(id_rotina, current_user, supabase)
    return _marcar(rotina, inicio, NAO_REALIZADA, body.anotacao, _autor(me, current_user), supabase)


@router.post("/{id_rotina}/manter")
async def manter_rotina(
    id_rotina: UUID,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """A revisão de 90 dias (issue #1944): o Facilitador (ou o Super admin)
    mantém a Rotina com um clique. Encerrar continua pedindo anotação."""
    rotina, me, papeis = await _rotina_e_papeis(id_rotina, current_user, supabase)
    if not papeis & {FACILITADOR, SUPER_ADMIN}:
        raise HTTPException(status_code=403, detail="Só o Facilitador da Reunião revisa a Rotina")
    try:
        mantida = rotina_service.manter(supabase, rotina, **_autor(me, current_user))
    except rotina_service.JaEncerrada as recusa:
        raise HTTPException(status_code=409, detail=str(recusa)) from recusa
    return {"id": mantida.get("id", str(id_rotina)), "revisada_em": mantida.get("revisada_em")}


@router.post("/{id_rotina}/encerrar")
async def encerrar_rotina(
    id_rotina: UUID,
    body: AnotacaoRequest,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """O Facilitador (ou o Super admin) encerra a qualquer momento, com anotação."""
    rotina, me, papeis = await _rotina_e_papeis(id_rotina, current_user, supabase)
    if not papeis & {FACILITADOR, SUPER_ADMIN}:
        raise HTTPException(status_code=403, detail="Só o Facilitador da Reunião encerra a Rotina")
    try:
        encerrada = rotina_service.encerrar(supabase, rotina, body.anotacao, **_autor(me, current_user))
    except VerificacaoRecusada as recusa:
        raise HTTPException(status_code=422, detail=str(recusa)) from recusa
    except rotina_service.JaEncerrada as recusa:
        raise HTTPException(status_code=409, detail=str(recusa)) from recusa
    logger.info("[Rotina] %s encerrada por %s", id_rotina, (me or {}).get("id"))
    return {"id": encerrada.get("id", str(id_rotina)), "status": encerrada.get("status")}


@router.post("/{id_rotina}/frequencia")
async def escolher_frequencia(
    id_rotina: UUID,
    body: FrequenciaRequest,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """O Facilitador (ou o Super admin) escolhe a frequência da Rotina que veio
    do fluxo contínuo (issue #1877). Até lá, ela não tem ciclo."""
    rotina, me, papeis = await _rotina_e_papeis(id_rotina, current_user, supabase)
    if not papeis & {FACILITADOR, SUPER_ADMIN}:
        raise HTTPException(status_code=403, detail="Só o Facilitador da Reunião escolhe a frequência da Rotina")
    try:
        gravada = rotina_service.escolher_frequencia(supabase, rotina, body.frequencia)
    except VerificacaoRecusada as recusa:
        raise HTTPException(status_code=422, detail=str(recusa)) from recusa
    except rotina_service.JaTemFrequencia as recusa:
        raise HTTPException(status_code=409, detail=str(recusa)) from recusa
    logger.info("[Rotina] %s ganhou frequência %s por %s", id_rotina, body.frequencia, (me or {}).get("id"))
    return {
        "id": gravada.get("id", str(id_rotina)),
        "frequencia": gravada.get("frequencia"),
        "comeca_em": gravada.get("comeca_em"),
    }
