import asyncio
import logging
import time
from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel
from starlette.requests import Request

from app.config import settings
from app.dependencies import (
    RECUSA_DO_NSP,
    barrar_reuniao_do_nucleo,
    get_allowed_reuniao_ids,
    get_current_user,
    get_participante_for_user,
    get_supabase_client,
    get_visibilidade_das_reunioes,
    is_secretaria,
    is_super_admin,
    recursos_nsp_da_pessoa,
    require_acesso_reunioes,
    require_participante_reunioes,
    require_role,
    require_super_admin,
)
from app.limiter import limiter
from app.models.admin_schemas import (
    ForceEditReuniaoRequest,
    ForceStatusReuniaoRequest,
    TransferirFacilitadorRequest,
)
from app.models.schemas import (
    AdicionarParticipanteAtaRequest,
    AdicionarParticipantesRequest,
    AgendarReuniaoRequest,
    AtaGuiadaChatRequest,
    AtaGuiadaConcluirRequest,
    ChatCorrecaoRequest,
    EditarReuniaoRequest,
    ExcluirParticipanteAtaRequest,
    QuadroAtribuicaoUpdate,
    ResolverParticipantesRequest,
    ReuniaoResponse,
    TipoReuniao,
    TrocarTranscricaoRequest,
)
from app.services import agenda_das_reunioes, audit, participantes_ata_service, relogio, reuniao_email_service
from app.services.id_da_reuniao import gerar as _generate_reuniao_id
from app.services.quadro_classificacao import classificar_quadro, rotinas_incompletas
from app.services.reunioes_consulta import consultar_reunioes, participantes_por_reuniao
from app.services.seguranca_do_paciente import ata as ata_do_nucleo
from app.services.seguranca_do_paciente.permissao import id_do_nucleo
from app.services.setor_ativo import setor_ativo
from app.services.teto_dos_chats import motivo_corpo_grande
from app.utils.query_params import parse_csv_param

router = APIRouter(
    prefix="/reunioes",
    tags=["reunioes"],
    # Gate de contexto (ADR 0007): sem papel nas Reuniões -> 403 em todo o router.
    # Depois, o sigilo do Núcleo (issue #1772): 403 em toda rota `/{id_reuniao}`
    # de reunião do Núcleo que a pessoa não abre, super admin inclusive.
    dependencies=[Depends(require_acesso_reunioes), Depends(barrar_reuniao_do_nucleo)],
)
logger = logging.getLogger(__name__)


# A ata do Núcleo (issue #1775) tem prompt, revisão e validação próprios, no
# módulo. A importação da transcrição continua por aqui, mas só para quem
# conduz a ata; aprovar e corrigir pelas rotas gerais fica recusado.
_ATA_DO_NUCLEO_NO_MODULO = "A ata do Núcleo se revisa e se valida em Segurança do Paciente, Reuniões."


def _so_quem_conduz_a_ata_do_nucleo(supabase, me: dict | None, id_reuniao: str) -> None:
    reuniao = ata_do_nucleo.reuniao_do_nucleo(supabase, id_reuniao)
    if reuniao and not ata_do_nucleo.conduz_a_ata(supabase, me, recursos_nsp_da_pessoa(supabase, me), reuniao):
        raise HTTPException(status_code=403, detail=RECUSA_DO_NSP)


def _recusar_ata_do_nucleo(supabase, id_reuniao: str) -> None:
    if ata_do_nucleo.reuniao_do_nucleo(supabase, id_reuniao):
        raise HTTPException(status_code=409, detail=_ATA_DO_NUCLEO_NO_MODULO)


_DETALHE_SECRETARIA_SEM_FACILITADOR = "Escolha o facilitador da reunião. A Secretária agenda, mas não conduz a ata."
_DETALHE_SECRETARIA_COMO_FACILITADORA = "Secretária não pode ser facilitadora: a montagem da ata é do Facilitador."
_DETALHE_SEM_SETOR = "Escolha o setor da reunião na lista de setores."
_DETALHE_SEM_LOCAL = "Escolha o local da reunião."


class CorrecaoInternaRequest(BaseModel):
    texto: str


# Campos da reunião que carregam conteúdo de ata (ou ponteiros pra ele) e
# NÃO devem ser servidos pra secretária — mesmo que ela tenha acesso a ver a
# linha da reunião. Os endpoints de criação/manipulação de ata já bloqueiam
# secretária com 403; estas chaves cuidam do canal de leitura via GET, que
# antes era barrado implicitamente pelo filtro de visibilidade.
_ATA_FIELDS_TO_REDACT = (
    "json_ata",
    "participantes_nao_reconhecidos",
    "url_pdf_preliminar",
    "url_pdf_assinado",
)


def _redact_ata_fields(row: dict) -> dict:
    for k in _ATA_FIELDS_TO_REDACT:
        if k in row:
            row[k] = None
    return row


# O balde do slowapi é por IP (`get_remote_address`), e o hospital inteiro sai
# por um NAT só, então este teto é COMPARTILHADO pela casa, não por pessoa. Por
# isso 300/minute e não os 10 das vizinhas: a tela de Recorrência manda até 52
# POSTs sequenciais (o slider vai a 52 semanas), e um teto apertado derrubaria
# a recorrência anual de quem estivesse ao lado.
# Trocar a transcrição anexada por engano (issue #2365). Vale enquanto a Ata não
# foi enviada para assinatura nem finalizada: antes disso não há Pendência,
# Rotina nem envelope. Quem pode: os papéis que desmarcam reunião.
_STATUS_QUE_TROCAM_TRANSCRICAO = ("AGUARDANDO_RESOLUCAO", "AGUARDANDO_VALIDACAO", "ERRO")
_PAPEIS_QUE_TROCAM_TRANSCRICAO = ("diretor", "presidente", "gerente")


def _remover_do_storage(supabase, bucket: str, caminhos: list[str]) -> None:
    """Remove os arquivos e só aceita a resposta do Storage sem erro. Caminho
    que não existe não volta na lista, e tudo bem: a troca pode repetir."""
    resposta = supabase.storage.from_(bucket).remove(caminhos)
    if not isinstance(resposta, list):
        raise RuntimeError(f"resposta inesperada do Storage: {resposta!r}")
    for item in resposta:
        if not isinstance(item, dict) or item.get("error"):
            raise RuntimeError(f"Storage recusou remover em {bucket}: {item!r}")


def _desvincular_quem_veio_da_transcricao(supabase, id_reuniao: str, reuniao: dict) -> list[str]:
    """Tira do roster quem a Ata da transcrição trocada listou (issue #2590).

    O pipeline só acrescenta ao roster, então sem isto quem estava na
    transcrição errada seguia vinculado e assinava a Ata da certa. O nome casa
    pelo mesmo matcher do pipeline, restrito ao roster. Fica o facilitador e
    quem foi convidado e não apareceu na transcrição errada; a transcrição
    certa vincula de novo quem estiver nela. Devolve os ids desvinculados."""
    from app.services.participant_matcher import match_participants

    nomes = ((reuniao.get("json_ata") or {}).get("participantes")) or []
    vinculos = supabase.table("reuniao_participantes").select("participante_id").eq("id_reuniao", id_reuniao).execute()
    ids_no_roster = [v["participante_id"] for v in (vinculos.data or [])]
    if not nomes or not ids_no_roster:
        return []
    roster = (
        supabase.table("participantes").select("id, nome_completo, cargo, setor").in_("id", ids_no_roster).execute()
    )
    da_transcricao, _ = match_participants(
        supabase, id_reuniao, nomes, link_on_match=False, ativos_rows=roster.data or []
    )
    # Quem o facilitador resolveu na mão: o nome da IA não casa, o id guardado
    # na resolução diz quem é.
    resolvidos = {p.get("participante_id") for p in nomes if p.get("participante_id") in ids_no_roster}
    sair = sorted({pid for pid in [*da_transcricao, *resolvidos] if pid != reuniao.get("facilitador_id")})
    if sair:
        supabase.table("reuniao_participantes").delete().eq("id_reuniao", id_reuniao).in_(
            "participante_id", sair
        ).execute()
    return sair


def _registrar_vinculos(participantes: list[dict] | None, id_por_nome: dict[str, str]) -> list[dict]:
    """Grava `participante_id` na entrada da Ata cujo nome (normalizado) foi
    resolvido na mão. Não muta a entrada."""
    from app.services.participant_matcher import _normalize

    ids = {_normalize(nome): pid for nome, pid in id_por_nome.items()}
    nova = []
    for p in participantes or []:
        pid = ids.get(_normalize(p.get("nome") or ""))
        nova.append({**p, "participante_id": pid} if pid else p)
    return nova


@router.post("/{id_reuniao}/trocar-transcricao")
@limiter.limit("5/minute")
async def trocar_transcricao(
    request: Request,
    id_reuniao: str,
    body: TrocarTranscricaoRequest,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Apaga transcrição, Ata e PDF preliminar e volta a reunião para PROGRAMADA,
    com data, pauta e participantes intactos, pronta para receber a transcrição
    certa. Registra quem trocou e o motivo no audit_log."""
    me = await get_participante_for_user(current_user, supabase)
    if not me:
        raise HTTPException(status_code=403, detail="Participante não encontrado")
    if not (is_super_admin(me) or (me.get("role") or "") in _PAPEIS_QUE_TROCAM_TRANSCRICAO) or is_secretaria(me):
        raise HTTPException(status_code=403, detail="Permissão insuficiente para trocar a transcrição desta reunião")

    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    result = (
        supabase.table("reunioes")
        .select("status_ata, total_acoes, metodo_geracao, facilitador_id, json_ata")
        .eq("id_reuniao", id_reuniao)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    _so_quem_conduz_a_ata_do_nucleo(supabase, me, id_reuniao)
    if result.data[0].get("metodo_geracao") == "GUIADA":
        raise HTTPException(status_code=400, detail="A Ata Guiada não tem transcrição para trocar.")

    status_before = result.data[0].get("status_ata")
    if status_before not in _STATUS_QUE_TROCAM_TRANSCRICAO:
        raise HTTPException(
            status_code=400,
            detail=(
                "A transcrição só pode ser trocada enquanto a Ata aguarda validação, resolução "
                f"de participantes ou está em erro (status atual: {status_before})."
            ),
        )
    # ADR 0098: com Pendência, nada muda, mesmo que o status diga outra coisa.
    if _reunioes_com_pendencia(supabase, [id_reuniao]):
        raise HTTPException(
            status_code=409,
            detail="A transcrição desta reunião não pode ser trocada porque a Ata já gerou pendências.",
        )

    # Trava a reunião antes de apagar arquivo: o update só pega se o status
    # ainda é o da janela, e PROCESSANDO barra o envio para assinatura e a
    # correção enquanto a troca roda. Quem chegou depois recebe 409.
    travada = (
        supabase.table("reunioes")
        .update({"status_ata": "PROCESSANDO"})
        .eq("id_reuniao", id_reuniao)
        .in_("status_ata", list(_STATUS_QUE_TROCAM_TRANSCRICAO))
        .execute()
    )
    if not travada.data:
        raise HTTPException(
            status_code=409, detail="A reunião mudou de etapa enquanto a troca era pedida. Recarregue a tela."
        )

    from app.services.transcricao_extractor import CONTENT_TYPE_BY_EXT

    transcricoes = sorted({f"{id_reuniao}/transcricao{ext}" for ext in CONTENT_TYPE_BY_EXT})
    try:
        _remover_do_storage(supabase, settings.supabase_storage_bucket_transcricoes, transcricoes)
        _remover_do_storage(supabase, settings.supabase_storage_bucket_pdfs, [f"{id_reuniao}/ata_preliminar.pdf"])
    except Exception as e:
        logger.error(f"Troca de transcrição de {id_reuniao}: falha ao apagar arquivos: {e}")
        supabase.table("reunioes").update({"status_ata": status_before}).eq("id_reuniao", id_reuniao).execute()
        raise HTTPException(
            status_code=502,
            detail="Não foi possível apagar a transcrição anterior. A reunião continua como estava; tente de novo.",
        )

    # Os arquivos já saíram: falha aqui não pode deixar a reunião presa em
    # PROCESSANDO. O roster fica como estava e o facilitador ajusta na Ata.
    try:
        desvinculados = _desvincular_quem_veio_da_transcricao(supabase, id_reuniao, result.data[0])
    except Exception as e:
        logger.error(f"Troca de transcrição de {id_reuniao}: falha ao desvincular participantes: {e}")
        desvinculados = []

    supabase.table("reunioes").update(
        {
            "status_ata": "PROGRAMADA",
            "json_ata": None,
            "total_acoes": 0,
            "hora_inicio": None,
            "hora_fim": None,
            "participantes_nao_reconhecidos": [],
            "url_pdf_preliminar": None,
            "url_transcricao": None,
            "ciclo_correcao": 0,
        }
    ).eq("id_reuniao", id_reuniao).execute()

    audit.log_action(
        supabase,
        actor=me,
        action="TROCAR_TRANSCRICAO",
        target_type="reuniao",
        target_id=id_reuniao,
        metadata={
            "status_before": status_before,
            "total_acoes_descartadas": result.data[0].get("total_acoes") or 0,
            "participantes_desvinculados": desvinculados,
        },
        reason=body.motivo,
        request=request,
    )
    logger.info(f"Transcrição da reunião {id_reuniao} trocada por {current_user['email']} (era {status_before})")
    return {
        "id_reuniao": id_reuniao,
        "status": "PROGRAMADA",
        "message": "Transcrição removida. Anexe a transcrição certa.",
    }


# O teto NÃO é uma segunda camada contra o token órfão: `@limiter.limit` embrulha
# o endpoint, que só roda depois das dependencies, então quem o gate recusa leva
# 403 sem nunca tocar o contador. O que o teto freia é a rajada de quem passou.
@router.post("/agendar")
@limiter.limit("300/minute")
async def agendar_reuniao(
    request: Request,
    req: AgendarReuniaoRequest,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
    me: dict = Depends(require_participante_reunioes),
    supabase=Depends(get_supabase_client),
):
    """Cria uma reunião programada no calendário (sem transcrição).

    Aceita `facilitador_id` no payload (usado por secretárias pra alocar outro
    facilitador). Se vier ausente, faz fallback resolvendo pelo email do
    usuário logado (comportamento histórico). Popula `criada_por` com o id do
    participante que está marcando. Quando criada_por != facilitador_id,
    dispara email de notificação pro facilitador alocado.

    `require_participante_reunioes` fecha o token órfão (issue #464), que a
    dependency de router deixa passar de propósito: sem ele a rota criava
    reunião com `criada_por: null` e disparava `enviar_convites` para ids
    arbitrários do cadastro, virando disparador de email pelo domínio do
    hospital. Não há reunião preexistente para escopar aqui, então o gate é a
    única porta de identidade desta rota, e é ele que recusa antes do `add_task`.
    """
    id_reuniao = _generate_reuniao_id(req.data)

    # Quem está criando. O gate acima já resolveu o participante e já recusou o
    # token órfão, então aqui a linha existe.
    criador_id = me["id"]

    # Toda reunião nova tem setor (issue #1861): é por ele que o gráfico do
    # painel separa as reuniões. As antigas sem setor seguem válidas.
    setor = setor_ativo(supabase, req.setor)
    if setor is None:
        raise HTTPException(status_code=422, detail=_DETALHE_SEM_SETOR)

    # Toda reunião nova diz onde acontece (issue #2458). As antigas seguem sem.
    local = (req.local or "").strip()
    if not local:
        raise HTTPException(status_code=422, detail=_DETALHE_SEM_LOCAL)

    # Secretária não monta ata (Ata Guiada e pendências a recusam), então o
    # fallback abaixo a faria facilitadora de uma reunião que ela não conduz
    # (issue #761). Para ela, dizer quem facilita é obrigatório.
    if not req.facilitador_id and is_secretaria(me):
        raise HTTPException(status_code=422, detail=_DETALHE_SECRETARIA_SEM_FACILITADOR)

    # Resolve facilitador_id: usa o do payload se informado e válido, senão
    # cai no fallback histórico (email do usuário logado).
    facilitador_id: str | None = None
    if req.facilitador_id:
        try:
            fac_result = (
                supabase.table("participantes")
                .select("id, nome_completo, email, ativo, access_profile")
                .eq("id", req.facilitador_id)
                .limit(1)
                .execute()
            )
            if not fac_result.data:
                raise HTTPException(status_code=404, detail="Facilitador informado não encontrado")
            facilitador_row = fac_result.data[0]
            if not facilitador_row.get("ativo"):
                raise HTTPException(status_code=400, detail="Facilitador informado está inativo")
            if is_secretaria(facilitador_row):
                raise HTTPException(status_code=422, detail=_DETALHE_SECRETARIA_COMO_FACILITADORA)
            facilitador_id = facilitador_row["id"]
        except HTTPException:
            raise
        except Exception as e:
            logger.warning(f"Não foi possível validar facilitador_id {req.facilitador_id}: {e}")
            raise HTTPException(status_code=500, detail="Erro ao validar facilitador")
    else:
        try:
            fac_result = (
                supabase.table("participantes").select("id").eq("email", current_user["email"]).limit(1).execute()
            )
            if fac_result.data:
                facilitador_id = fac_result.data[0]["id"]
        except Exception as e:
            logger.warning(f"Não foi possível resolver facilitador_id para {current_user['email']}: {e}")

    reuniao_data = {
        "id_reuniao": id_reuniao,
        "titulo": req.titulo,
        "data": str(req.data),
        "hora_inicio": str(req.hora_inicio) if req.hora_inicio else None,
        "hora_fim": str(req.hora_fim) if req.hora_fim else None,
        "tipo": req.tipo.value if req.tipo else None,
        "objetivo": req.objetivo,
        "setor_id": setor["id"],
        "setor": setor["nome"],
        "local": local,
        "status_ata": "PROGRAMADA",
        "fonte": "MOCK",
        "facilitador_id": facilitador_id,
        "criada_por": criador_id,
        "id_grupo_recorrencia": req.id_grupo_recorrencia,
        "nome_grupo_recorrencia": req.nome_grupo_recorrencia,
    }

    # A Recorrência manda um `agendar` por cópia, em sequência, todas com o
    # mesmo facilitador (issue #890). O aviso ao facilitador vai uma vez por
    # série: se a série já tem uma cópia dele, ele já foi avisado. Olhado antes
    # do insert para a cópia atual não se contar. Na dúvida (falha da consulta),
    # avisa: email a mais é melhor que facilitador sem saber da reunião.
    serie_ja_avisada = False
    if req.id_grupo_recorrencia and facilitador_id:
        try:
            anteriores = (
                supabase.table("reunioes")
                .select("id_reuniao")
                .eq("id_grupo_recorrencia", req.id_grupo_recorrencia)
                .eq("facilitador_id", facilitador_id)
                .limit(1)
                .execute()
            )
            serie_ja_avisada = bool(anteriores.data)
        except Exception as e:
            logger.warning(f"Não foi possível consultar a série {req.id_grupo_recorrencia}: {e}")

    try:
        supabase.table("reunioes").insert(reuniao_data).execute()
    except Exception:
        logger.exception(f"Erro ao inserir reunião {id_reuniao}")
        raise HTTPException(status_code=500, detail="Erro ao salvar reunião no banco de dados.")

    # Vincular participantes
    participante_ids = list(req.participante_ids)
    # Garantir que o facilitador também esteja na lista de participantes
    if facilitador_id and facilitador_id not in participante_ids:
        participante_ids.append(facilitador_id)

    if participante_ids:
        rows = [{"id_reuniao": id_reuniao, "participante_id": pid} for pid in participante_ids]
        try:
            supabase.table("reuniao_participantes").insert(rows).execute()
        except Exception:
            logger.exception(f"Erro ao vincular participantes da reunião {id_reuniao}")
            raise HTTPException(
                status_code=500,
                detail="Reunião criada mas erro ao vincular participantes.",
            )

    logger.info(
        f"Reunião {id_reuniao} PROGRAMADA para {req.data} por {current_user['email']} "
        f"(criador: {criador_id}, facilitador: {facilitador_id})"
    )

    # Dispara convites por email em background (best-effort, nao bloqueia a resposta).
    # Facilitador e excluido dentro do service, mas filtramos aqui tambem para evitar
    # uma chamada redundante quando ele e o unico participante.
    ids_para_notificar = [pid for pid in participante_ids if pid != facilitador_id]
    if ids_para_notificar:
        background_tasks.add_task(reuniao_email_service.enviar_convites, supabase, id_reuniao, ids_para_notificar)

    # Notifica o facilitador quando outra pessoa (ex: secretária) marca a reunião pra ele.
    if facilitador_id and criador_id and facilitador_id != criador_id and not serie_ja_avisada:
        try:
            from app.services.email_service import send_meeting_scheduled_notification

            background_tasks.add_task(
                send_meeting_scheduled_notification,
                supabase,
                id_reuniao,
                facilitador_id,
                criador_id,
            )
        except Exception as e:
            logger.warning(f"Falha ao enfileirar email de notificação pra facilitador {facilitador_id}: {e}")

    return {
        "id_reuniao": id_reuniao,
        "titulo": req.titulo,
        "status": "PROGRAMADA",
        "facilitador_id": facilitador_id,
        "criada_por": criador_id,
        "message": "Reunião agendada com sucesso.",
    }


@router.get("/calendario")
async def list_reunioes_calendario(
    data_inicio: date | None = Query(None),
    data_fim: date | None = Query(None),
    incluir_abertas: bool = Query(False),
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Lista reuniões para exibição no calendário, com participantes vinculados.

    Visibilidade controlada por get_allowed_reuniao_ids: super_admin e secretária
    veem tudo (None = sem filtro); regular vê só as reuniões em que aparece como
    participante. O select abaixo é uma whitelist explícita de colunas — não
    expõe json_ata/url_pdf_*. Nenhuma redação extra necessária pra secretária.

    A lista de Reuniões do visual novo (issue #2413) pede `incluir_abertas`: a
    Ata ainda aberta de antes de `data_inicio` vem junto. Cada linha traz o
    Nível do prazo, se falta a assinatura de quem vê e o nome de quem conduz
    (`agenda_das_reunioes`).
    """
    # O calendário mostra a reunião do Núcleo a quem tem `calendario` no módulo,
    # o membro sem Termo inclusive, que vê a data e não abre a ata (#1772).
    visibilidade = await get_visibilidade_das_reunioes(current_user, supabase, recurso="calendario")
    allowed_ids = visibilidade.permitidas
    if allowed_ids is not None and not allowed_ids:
        return []

    def _consulta():
        query = (
            supabase.table("reunioes")
            .select(
                "id_reuniao, data, hora_inicio, tipo, titulo, objetivo, status_ata, facilitador_id, criada_por, id_grupo_recorrencia, nome_grupo_recorrencia, colegiado_id, updated_at, local"  # noqa: E501
            )
            .neq("status_ata", "CANCELADA")
        )
        if allowed_ids is not None:
            query = query.in_("id_reuniao", allowed_ids)
        if visibilidade.ocultas:
            query = query.not_.in_("id_reuniao", visibilidade.ocultas)
        return query

    query = _consulta()
    if data_inicio:
        query = query.gte("data", str(data_inicio))
    if data_fim:
        query = query.lte("data", str(data_fim))
    reunioes = query.order("data", desc=False).execute().data or []

    if incluir_abertas and data_inicio:
        vistas = {r["id_reuniao"] for r in reunioes}
        antes = (
            _consulta()
            .lte("data", str(data_inicio - timedelta(days=1)))
            .not_.in_("status_ata", list(agenda_das_reunioes.FECHADAS))
            .order("data", desc=False)
            .execute()
            .data
            or []
        )
        reunioes = [r for r in antes if r["id_reuniao"] not in vistas] + reunioes

    # Enriquecer com participantes (a mesma consulta do Conector, issue #1610)
    participantes_map = participantes_por_reuniao(supabase, [r["id_reuniao"] for r in reunioes])

    for r in reunioes:
        r["participantes"] = participantes_map.get(r["id_reuniao"], [])

    me = await get_participante_for_user(current_user, supabase)
    agenda_das_reunioes.enriquecer(supabase, reunioes, me, agenda_das_reunioes.agora())
    return reunioes


@router.get("", response_model=list[ReuniaoResponse])
async def list_reunioes(
    response: Response,
    status: str | None = Query(None, description="Status separados por vírgula"),
    tipo: str | None = Query(None, description="Tipos separados por vírgula"),
    facilitador_id: str | None = Query(None, description="Facilitadores separados por vírgula"),
    data_inicio: date | None = Query(None),
    data_fim: date | None = Query(None),
    limit: int = Query(50, le=200),
    offset: int = Query(0),
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    # A mesma consulta da ferramenta de Reuniões do Conector (issue #1610).
    visibilidade = await get_visibilidade_das_reunioes(current_user, supabase)
    linhas, total = consultar_reunioes(
        supabase,
        allowed_reuniao_ids=visibilidade.permitidas,
        ocultas=visibilidade.ocultas,
        statuses=parse_csv_param(status),
        tipos=parse_csv_param(tipo),
        facilitadores=parse_csv_param(facilitador_id),
        data_inicio=data_inicio,
        data_fim=data_fim,
        limit=limit,
        offset=offset,
    )
    response.headers["X-Total-Count"] = str(total)

    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        return [_redact_ata_fields(r) for r in linhas]
    return linhas


@router.get("/{id_reuniao}")
async def get_reuniao(
    id_reuniao: str,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    result = supabase.table("reunioes").select("*").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    reuniao = result.data[0]

    # Visibilidade binária — 404 para não-autorizados (previne enumeration)
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    # Enricher de participantes vinculados — usado pela tela de PROGRAMADA pra mostrar
    # quem foi convidado e pela tela de AGUARDANDO_VALIDACAO pra alimentar o dropdown
    # de responsável da coluna RESPONSÁVEL do quadro de atribuições.
    part_result = (
        supabase.table("reuniao_participantes")
        .select("participante_id, participantes(id, nome_completo, cargo, email, area)")
        .eq("id_reuniao", id_reuniao)
        .execute()
    )
    participantes = []
    for row in part_result.data:
        part = row.get("participantes")
        if isinstance(part, list) and part:
            part = part[0]
        if part and isinstance(part, dict):
            participantes.append(
                {
                    "id": part.get("id"),
                    "nome": part.get("nome_completo"),
                    "cargo": part.get("cargo", ""),
                    "email": part.get("email", ""),
                    "area": part.get("area"),
                }
            )
    reuniao["participantes_programada"] = participantes
    # A tela esconde a Ata Guiada na reunião do Núcleo, que a recusa (issue #1775).
    reuniao["do_nucleo"] = bool(reuniao.get("colegiado_id")) and reuniao["colegiado_id"] == id_do_nucleo(supabase)
    # Envio que parou no meio: a tela recebe a falha para mostrar o Reenviar
    # (não grava nada; o claim do /aprovar confere o mesmo prazo).
    if not reuniao["do_nucleo"] and _envio_interrompido(reuniao):
        reuniao["falha_envio_assinatura"] = _falha_do_envio_interrompido(reuniao)

    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        reuniao = _redact_ata_fields(reuniao)

    return reuniao


# ─── Status ao vivo dos signatarios ClickSign ───────────────────────────────


def _fetch_signatarios_locais(supabase, id_reuniao: str) -> list[dict]:
    """Lista participantes vinculados à reuniao com status `pending`.

    Fallback usado quando ClickSign nao retorna detalhe (reunioes pre-PR2 sem
    envelope_id_clicksign) ou pra enriquecer nome quando a API devolve so email.
    """
    result = (
        supabase.table("reuniao_participantes")
        .select("participantes(id, nome_completo, email)")
        .eq("id_reuniao", id_reuniao)
        .execute()
    )
    out: list[dict] = []
    for row in result.data or []:
        p = row.get("participantes")
        if isinstance(p, list) and p:
            p = p[0]
        if p and isinstance(p, dict):
            out.append(
                {
                    "signer_id": None,
                    "participante_id": p.get("id"),
                    "nome": p.get("nome_completo", "") or "",
                    "email": p.get("email", "") or "",
                    "status": "pending",
                    "signed_at": None,
                }
            )
    return out


def _signatarios_status_modo_interno(supabase, reuniao: dict, progresso: dict) -> dict:
    """Variante do card de Signatários no modo interno (ADR 0030, issue #276).

    Lista o roster local e cruza com o Registro de Aceites (correlação por
    participante_id, fallback por email normalizado, mesmo padrão do
    aceite_service): quem tem aceite firmou compromisso; os demais aparecem
    como pendentes, aguardando o Aceite interno.
    """
    id_reuniao = reuniao["id_reuniao"]
    locais = _fetch_signatarios_locais(supabase, id_reuniao)
    aceites = (
        supabase.table("reuniao_aceites")
        .select("participante_id, email, aceito_em")
        .eq("id_reuniao", id_reuniao)
        .execute()
        .data
        or []
    )
    por_participante = {a["participante_id"]: a for a in aceites if a.get("participante_id")}
    por_email = {(a.get("email") or "").strip().lower(): a for a in aceites if a.get("email")}

    signatarios_out: list[dict] = []
    for p in locais:
        aceite = por_participante.get(p.get("participante_id")) or por_email.get((p["email"] or "").strip().lower())
        signatarios_out.append(
            {
                "signer_id": None,
                # Identificador do "Registrar aceite manualmente" (issue #278)
                "participante_id": p.get("participante_id"),
                "nome": p["nome"],
                "email": p["email"],
                "status": "signed" if aceite else "pending",
                "signed_at": aceite.get("aceito_em") if aceite else None,
            }
        )
    return {
        "total": len(signatarios_out),
        "assinaram": sum(1 for s in signatarios_out if s["status"] == "signed"),
        "envelope_id": reuniao.get("envelope_id_clicksign"),
        "signatarios": signatarios_out,
        "modo_interno": True,
        "modo_interno_desde": reuniao.get("modo_interno_desde"),
        **progresso,
    }


def _build_reminder_message(reuniao: dict) -> str:
    """Template PT-BR do lembrete de assinatura.

    ClickSign anexa este texto ao corpo padrão do email (que já inclui o link
    clicável de assinatura). Não tentamos compor o link — é responsabilidade do
    ClickSign na notification.
    """
    tipo = reuniao.get("tipo") or "Reunião"
    data_iso = reuniao.get("data") or ""
    try:
        d = date.fromisoformat(data_iso)
        data_fmt = d.strftime("%d/%m/%Y")
    except (ValueError, TypeError):
        data_fmt = data_iso
    return (
        f"Olá! Este é um lembrete amigável: a ata da reunião "
        f'"{tipo} — {data_fmt}" do Hospital São Matheus ainda aguarda a sua assinatura.\n\n'
        f"Por favor, clique no link desta mensagem para revisar e assinar o documento. "
        f"Se você já assinou, pode ignorar este email.\n\n"
        f"Equipe Hospital São Matheus"
    )


# Cooldown em memoria do self-heal: quando a recuperacao falha de forma
# persistente (ex.: Envelope nao localizavel na conta), evita re-varrer a conta
# ClickSign a cada atualizacao automatica do card (polling 30s). Estado efemero,
# sem coluna nova — reinicia junto com o processo.
_SELF_HEAL_COOLDOWN_S = 300.0
_self_heal_failures: dict[str, float] = {}


def _try_recover_envelope_id(supabase, reuniao: dict) -> str | None:
    """Self-heal: recupera o `envelope_id_clicksign` faltante de uma Ata pre-039.

    Localiza o Envelope na conta ClickSign pelo nome deterministico + o
    document_id (`envelope_key_clicksign`), grava no banco (idempotente) e
    devolve o id. Devolve None se nao recuperou — o caller mantem o modo
    degradado vigente. Em falha persistente, respeita um cooldown curto em
    memoria para nao re-varrer a conta a cada polling.
    """
    id_reuniao = reuniao.get("id_reuniao")
    document_id = reuniao.get("envelope_key_clicksign")
    if not id_reuniao or not document_id:
        return None

    last_fail = _self_heal_failures.get(id_reuniao)
    if last_fail is not None and (time.monotonic() - last_fail) < _SELF_HEAL_COOLDOWN_S:
        return None  # falhou ha pouco — nao re-varre a conta agora

    from app.services import clicksign_service

    envelope_id = clicksign_service.find_envelope_id(clicksign_service.envelope_name(id_reuniao), document_id)
    if not envelope_id:
        _self_heal_failures[id_reuniao] = time.monotonic()
        return None

    supabase.table("reunioes").update({"envelope_id_clicksign": envelope_id}).eq("id_reuniao", id_reuniao).execute()
    _self_heal_failures.pop(id_reuniao, None)
    return envelope_id


@router.get("/{id_reuniao}/signatarios/status")
@limiter.limit("60/minute")
async def get_signatarios_status(
    request: Request,
    id_reuniao: str,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Retorna lista live de signatarios do ClickSign pra essa reuniao.

    Usado pelo SignatariosCard (polling 30s + botão "Atualizar") pra mostrar
    quem ja assinou vs quem falta, sem o diretor precisar entrar no ClickSign.

    Modo degradado (HTTP 200 + `legacy_warning`): reunioes enviadas antes da
    migration 039 ficam sem `envelope_id_clicksign`, entao devolvemos a lista
    local (todos `pending`) + flag pra UI exibir banner explicativo.
    """
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    allowed = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed is not None and id_reuniao not in allowed:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    result = (
        supabase.table("reunioes")
        .select(
            "id_reuniao, status_ata, envelope_key_clicksign, envelope_id_clicksign, "
            "url_pdf_assinado, modo_interno_desde"
        )
        .eq("id_reuniao", id_reuniao)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    reuniao = result.data[0]

    if not reuniao.get("envelope_key_clicksign"):
        raise HTTPException(status_code=400, detail="Reunião ainda não foi enviada para assinatura digital")

    from app.services import aceite_service

    # Progresso do nascimento incremental (ADR 0030): "Pendências criadas: X de Y"
    progresso = aceite_service.progresso_pendencias(supabase, id_reuniao)

    if reuniao.get("modo_interno_desde"):
        # Modo interno (ADR 0030): o Envelope morreu (recusa/cancelamento/
        # deadline sem assinaturas), então não há o que consultar na ClickSign.
        # A verdade por signatário vive no Registro de Aceites: quem tem aceite
        # firmou compromisso; os demais seguem pendentes.
        return _signatarios_status_modo_interno(supabase, reuniao, progresso)

    envelope_id = reuniao.get("envelope_id_clicksign")
    if not envelope_id:
        envelope_id = _try_recover_envelope_id(supabase, reuniao)
    if not envelope_id:
        locais = _fetch_signatarios_locais(supabase, id_reuniao)
        return {
            "total": len(locais),
            "assinaram": 0,
            "envelope_id": None,
            "signatarios": locais,
            **progresso,
            "legacy_warning": (
                "Não conseguimos consultar automaticamente o status das assinaturas desta Ata. "
                "Confira diretamente no painel da ClickSign. O webhook continua marcando a Ata "
                "como ASSINADA quando todos concluírem."
            ),
            "clicksign_url": settings.clicksign_base_url,
        }

    from app.services import clicksign_service

    signers = clicksign_service.list_signers(envelope_id)
    if signers is None:
        raise HTTPException(
            status_code=503,
            detail="Não foi possível consultar status dos signatários no ClickSign. Tente novamente.",
        )

    finalizada = _finalizar_com_todos_assinados(supabase, reuniao, signers)
    if finalizada:
        progresso = aceite_service.progresso_pendencias(supabase, id_reuniao)

    locais_by_email = {p["email"]: p for p in _fetch_signatarios_locais(supabase, id_reuniao) if p["email"]}
    signatarios_out: list[dict] = []
    for s in signers:
        local = locais_by_email.get(s.get("email") or "")
        signatarios_out.append(
            {
                "signer_id": s.get("signer_id"),
                "nome": s.get("nome") or (local["nome"] if local else ""),
                "email": s.get("email") or "",
                "status": s.get("status") or "pending",
                "signed_at": s.get("signed_at"),
            }
        )
    return {
        "total": len(signatarios_out),
        "assinaram": sum(1 for s in signatarios_out if s["status"] == "signed"),
        "envelope_id": envelope_id,
        "signatarios": signatarios_out,
        "finalizada": finalizada,
        **progresso,
    }


# Cooldown do fechamento pelo "Atualizar" (issue #2085), separado do
# "Sincronizar": o polling de 30s não consulta o Envelope a cada volta, e olhar
# o card não gasta o cooldown do botão.
_FECHAMENTO_PELO_STATUS_COOLDOWN_S = 60.0
_fechamento_pelo_status_recente: dict[str, float] = {}


def _finalizar_com_todos_assinados(supabase, reuniao: dict, signers: list[dict]) -> bool:
    """Todos assinaram na ClickSign e a Ata segue aguardando: o webhook de
    fechamento se perdeu ou falhou (issue #2085). Roda a reconciliação da
    Reunião, que só finaliza com o Envelope `closed`, cria as Pendências que
    faltam (idempotente por ação do quadro) e marca ASSINADA. Falha não
    derruba o card. True = a Reunião foi finalizada agora."""
    if reuniao.get("status_ata") != "AGUARDANDO_ASSINATURA" or reuniao.get("modo_interno_desde"):
        return False
    if not signers or any(s.get("status") != "signed" for s in signers):
        return False
    id_reuniao = reuniao["id_reuniao"]
    ultimo = _fechamento_pelo_status_recente.get(id_reuniao)
    if ultimo is not None and (time.monotonic() - ultimo) < _FECHAMENTO_PELO_STATUS_COOLDOWN_S:
        return False
    _fechamento_pelo_status_recente[id_reuniao] = time.monotonic()

    from app.services import reconciliacao_service

    try:
        desfecho = reconciliacao_service.reconciliar_reuniao(supabase, reuniao)
    except Exception as e:
        logger.error(f"Falha ao fechar {id_reuniao} com todos assinados: {e}", exc_info=True)
        return False
    return desfecho == reconciliacao_service.DESFECHO_FINALIZADA


# Cooldown curto do "Sincronizar" (issue #279): a reconciliacao consulta a
# ClickSign na hora, entao seguramos re-cliques por Reuniao. Estado efemero em
# memoria, mesmo padrao do self-heal (reinicia junto com o processo).
_SYNC_COOLDOWN_S = 60.0
_sync_recent: dict[str, float] = {}


@router.post("/{id_reuniao}/signatarios/sincronizar")
@limiter.limit("10/minute")
async def sincronizar_signatarios(
    request: Request,
    id_reuniao: str,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Botão "Sincronizar" do card de Signatários (issue #279, ADR 0030).

    Reusa a função da reconciliação diária: consulta o status do Envelope na
    ClickSign e aplica o mesmo fluxo do webhook (fechado finaliza; cancelado
    abre o modo interno), idempotente. Cooldown curto por Reunião.
    """
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    allowed = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed is not None and id_reuniao not in allowed:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    result = (
        supabase.table("reunioes")
        .select(
            "id_reuniao, status_ata, envelope_key_clicksign, envelope_id_clicksign, "
            "url_pdf_assinado, modo_interno_desde"
        )
        .eq("id_reuniao", id_reuniao)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    reuniao = result.data[0]

    if not reuniao.get("envelope_key_clicksign"):
        raise HTTPException(status_code=400, detail="Reunião ainda não foi enviada para assinatura digital")

    last = _sync_recent.get(id_reuniao)
    if last is not None and (time.monotonic() - last) < _SYNC_COOLDOWN_S:
        raise HTTPException(
            status_code=429,
            detail="Sincronização feita há pouco. Aguarde um instante antes de tentar de novo.",
        )

    from app.services import reconciliacao_service

    # O cooldown só vale para a consulta que deu resposta: a que falhou não
    # pode trancar o próximo clique no aviso de espera (issue #1914).
    try:
        desfecho = reconciliacao_service.reconciliar_reuniao(supabase, reuniao)
    except Exception as e:
        logger.error(f"[Sincronizar] Falha ao reconciliar {id_reuniao}: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail="Não foi possível finalizar a ata agora. Tente sincronizar de novo em instantes.",
        )
    if desfecho == reconciliacao_service.DESFECHO_INDISPONIVEL:
        raise HTTPException(
            status_code=503,
            detail="Não foi possível consultar a ClickSign agora. Tente novamente em instantes.",
        )
    _sync_recent[id_reuniao] = time.monotonic()
    return {"desfecho": desfecho}


@router.post("/{id_reuniao}/signatarios/{participante_id}/aceite-manual")
@limiter.limit("10/minute")
async def registrar_aceite_manual(
    request: Request,
    id_reuniao: str,
    participante_id: str,
    actor: dict = Depends(require_super_admin),
    supabase=Depends(get_supabase_client),
):
    """Botão "Registrar aceite manualmente" do card de Signatários (issue #278).

    Super admin only, exclusivo do modo interno (ADR 0030): registra o aceite
    em nome de um signatário pendente com origem `super_admin` (só ciência, ADR
    0098) e deixa rastro em audit_log (quem forçou, quando, em nome de quem).
    Idempotente: repetir não duplica nada.
    """
    from app.services import aceite_service

    try:
        resultado = aceite_service.registrar_aceite_manual(supabase, id_reuniao, participante_id)
    except aceite_service.ReuniaoNaoEncontradaError:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    except aceite_service.ModoInternoInativoError:
        raise HTTPException(status_code=409, detail="Reunião não está na coleta interna de aceites")
    except aceite_service.SignatarioForaDaReuniaoError:
        raise HTTPException(status_code=404, detail="Signatário não encontrado nesta Reunião")

    signatario = resultado["signatario"]
    if not resultado["ja_registrado"]:
        audit.log_action(
            supabase,
            actor=actor,
            action="ACEITE_MANUAL",
            target_type="reuniao",
            target_id=id_reuniao,
            metadata={
                "participante_id": signatario["id"],
                "participante_nome": signatario["nome"],
                "participante_email": signatario["email"],
                "reuniao_assinada": resultado["reuniao_assinada"],
            },
            request=request,
        )
        logger.info(
            f"Aceite manual registrado em {id_reuniao} por super admin {actor.get('email')} "
            f"em nome de {signatario['id']}"
        )

    return {
        "message": (
            "Este signatário já tinha aceite registrado. Nada foi duplicado."
            if resultado["ja_registrado"]
            else f"Aceite registrado em nome de {signatario['nome'] or 'signatário'}."
        ),
        "ja_registrado": resultado["ja_registrado"],
        "reuniao_assinada": resultado["reuniao_assinada"],
    }


@router.post("/{id_reuniao}/signatarios/{signer_id}/lembrar")
@limiter.limit("10/minute")
async def lembrar_signatario(
    request: Request,
    id_reuniao: str,
    signer_id: str,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Reenvia o email de assinatura para um signatário pendente.

    Usado pelo botão "Lembrar" no SignatariosCard ao lado de cada signer com
    status `pending`. Backend chama ClickSign com mensagem PT-BR custom.
    """
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não pode reenviar lembrete")

    allowed = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed is not None and id_reuniao not in allowed:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    result = (
        supabase.table("reunioes")
        .select("id_reuniao, status_ata, envelope_id_clicksign, envelope_key_clicksign, tipo, data, modo_interno_desde")
        .eq("id_reuniao", id_reuniao)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    reuniao = result.data[0]

    if reuniao.get("status_ata") != "AGUARDANDO_ASSINATURA":
        raise HTTPException(status_code=400, detail="Reunião não está aguardando assinatura")

    if reuniao.get("modo_interno_desde"):
        # Modo interno (ADR 0030): o Envelope morreu e nenhuma ação via
        # ClickSign fica disponível (sem lembrete, sem reenvio).
        raise HTTPException(
            status_code=400,
            detail="Reunião no modo interno de aceites: o Envelope foi encerrado e não há ações via ClickSign",
        )

    envelope_id = reuniao.get("envelope_id_clicksign")
    if not envelope_id:
        envelope_id = _try_recover_envelope_id(supabase, reuniao)
    if not envelope_id:
        raise HTTPException(
            status_code=400,
            detail="Reunião enviada antes da atualização (migration 039) — lembrete individual indisponível",
        )

    from app.services import clicksign_service

    message = _build_reminder_message(reuniao)
    ok = clicksign_service.remind_signer(envelope_id, signer_id, message=message)
    if not ok:
        raise HTTPException(status_code=502, detail="Não foi possível enviar o lembrete via ClickSign")

    return {"sent": True, "signer_id": signer_id}


@router.post("/{id_reuniao}/signatarios/cobrar")
@limiter.limit("10/minute")
async def cobrar_quem_falta_assinar(
    request: Request,
    id_reuniao: str,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """O Cobrar da lista de Atas que aguardam assinatura, no painel (issue
    #1868, decisão 36 do diretor no PRD #1757): manda de novo o pedido de
    assinatura da ClickSign só para quem ainda não assinou. Cobra o
    Facilitador da Reunião e o Super admin."""
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não pode cobrar assinatura")

    allowed = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed is not None and id_reuniao not in allowed:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    result = (
        supabase.table("reunioes")
        .select(
            "id_reuniao, status_ata, envelope_id_clicksign, envelope_key_clicksign, tipo, data, "
            "facilitador_id, modo_interno_desde"
        )
        .eq("id_reuniao", id_reuniao)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    reuniao = result.data[0]

    if not is_super_admin(me) and not (me and reuniao.get("facilitador_id") == me.get("id")):
        raise HTTPException(status_code=403, detail="Só o facilitador da reunião cobra a assinatura")
    if reuniao.get("status_ata") != "AGUARDANDO_ASSINATURA":
        raise HTTPException(status_code=400, detail="Reunião não está aguardando assinatura")
    if reuniao.get("modo_interno_desde"):
        raise HTTPException(
            status_code=400,
            detail="Reunião no modo interno de aceites: o Envelope foi encerrado e não há ações via ClickSign",
        )

    envelope_id = reuniao.get("envelope_id_clicksign") or _try_recover_envelope_id(supabase, reuniao)
    if not envelope_id:
        raise HTTPException(status_code=400, detail="Reunião enviada antes da atualização, sem cobrança automática")

    from app.services import clicksign_service

    signers = clicksign_service.list_signers(envelope_id)
    if signers is None:
        raise HTTPException(status_code=503, detail="Não foi possível consultar a ClickSign agora. Tente de novo.")

    message = _build_reminder_message(reuniao)
    cobrados: list[str] = []
    falharam: list[str] = []
    for s in signers:
        if s.get("status") == "signed" or not s.get("signer_id"):
            continue
        nome = s.get("nome") or s.get("email") or ""
        if clicksign_service.remind_signer(envelope_id, s["signer_id"], message=message):
            cobrados.append(nome)
        else:
            falharam.append(nome)
    return {"cobrados": cobrados, "falharam": falharam}


RECUSA_REUNIAO_COM_PENDENCIA = (
    "Esta reunião não pode ser excluída porque já tem pendências, mesmo que canceladas. "
    "As pendências e o histórico delas ficam guardados; para tirar uma pendência da cobrança, "
    "cancele-a com uma anotação."
)


def _reunioes_com_pendencia(supabase, ids_reuniao: list[str]) -> set[str]:
    """Nada apaga Pendência (ADR 0098, decisão 6; issue #1864): a FK recusa a
    exclusão (migration 172), e a rota pergunta antes para responder com o
    motivo em vez do erro cru do banco. Conta toda Pendência, cancelada ou
    não, inclusive as de `deleted_at` preenchido, porque a FK também conta."""
    if not ids_reuniao:
        return set()
    linhas = supabase.table("pendencias").select("id_reuniao").in_("id_reuniao", ids_reuniao).execute().data or []
    return {linha["id_reuniao"] for linha in linhas}


@router.delete("/{id_reuniao}")
async def cancelar_reuniao(
    id_reuniao: str,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Deleta permanentemente uma reunião PROGRAMADA ou em ERRO.

    Quem pode cancelar:
    - super_admin sempre.
    - diretor / presidente / gerente sempre.
    - secretária pode cancelar qualquer reunião PROGRAMADA (gestão de agendamentos).
    """
    result = supabase.table("reunioes").select("status_ata, criada_por").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    reuniao = result.data[0]
    status_ata = reuniao["status_ata"]
    if status_ata not in ["PROGRAMADA", "ERRO"]:
        raise HTTPException(
            status_code=400,
            detail=f"Apenas reuniões PROGRAMADAS ou em ERRO podem ser deletadas (status atual: {status_ata})",
        )

    me = await get_participante_for_user(current_user, supabase)
    if not me:
        raise HTTPException(status_code=403, detail="Participante não encontrado")

    autorizado = False
    if is_super_admin(me):
        autorizado = True
    elif is_secretaria(me):
        autorizado = status_ata == "PROGRAMADA"
    else:
        autorizado = (me.get("role") or "") in ("diretor", "presidente", "gerente")

    if not autorizado:
        raise HTTPException(status_code=403, detail="Permissão insuficiente para cancelar esta reunião")

    if _reunioes_com_pendencia(supabase, [id_reuniao]):
        raise HTTPException(status_code=409, detail=RECUSA_REUNIAO_COM_PENDENCIA)

    supabase.table("reunioes").delete().eq("id_reuniao", id_reuniao).execute()
    logger.info(f"Reunião {id_reuniao} DELETADA permanentemente por {current_user['email']}")
    return {"message": "Reunião deletada com sucesso.", "id_reuniao": id_reuniao}


@router.delete("/grupo/{id_grupo_recorrencia}")
async def cancelar_grupo_recorrencia(
    id_grupo_recorrencia: str,
    current_user: dict = Depends(require_role("diretor", "presidente", "gerente")),
    supabase=Depends(get_supabase_client),
):
    """Deleta permanentemente todas as reuniões PROGRAMADAS ou em ERRO de um mesmo grupo de recorrência.

    O papel de gestão sozinho não bastava: sem escopo, qualquer diretor, presidente
    ou gerente apagava (delete duro) a série recorrente inteira de qualquer outra
    pessoa (issue #540). O escopo é o mesmo do resto do router,
    `get_allowed_reuniao_ids`, e é o mesmo desenho do `PATCH /reunioes/{id}` da
    #464: quem não participa não enxerga, e por isso também não apaga.

    A recusa por escopo sai em 404, igual a "grupo não existe" (precedente #461 e
    #194). O escopo entra ANTES do select e do gate de status porque o par 404/400
    virava oráculo de existência: série alheia com reunião já em andamento
    respondia 400 contando quantas ocorrências estavam bloqueadas.

    Visão irrestrita aqui é privilégio de super admin, e só dele.
    `get_allowed_reuniao_ids` devolve `None` também para a secretária, que tem
    visão de calendário global do hospital; nesta rota isso viraria delete duro
    em lote de série alheia. Quem junta os dois eixos (`access_profile` de
    secretária mais `role` de gestão, estado que o `PATCH /admin/usuarios/{id}`
    produz ao editar só o `role`) passava pelo `require_role` e ainda recebia
    escopo nulo. Então a secretária cai no escopo de participante, como
    `_carregar_ata_para_edicao` já a trata na ata: continua apagando a série de
    que participa, deixa de alcançar a dos outros. O `PATCH /reunioes/{id}` da
    #464 mantém a visão global dela de propósito, e a diferença é o efeito: lá
    o campo é reversível, aqui o delete é duro e em lote.

    O delete carrega o mesmo filtro do select. Numa série de roster desigual, some
    só o que o ator enxerga: o contrário checaria o status das ocorrências visíveis
    e apagaria as invisíveis junto. Por isso a resposta diz quantas ocorrências
    saíram, em vez de afirmar que a série inteira acabou.
    """
    me = await get_participante_for_user(current_user, supabase)
    # A rota não tem `id_reuniao`, então o gate do router não a cobre: as
    # `ocultas` saem do select e do delete, para o super admin sem Acesso pleno
    # (escopo nulo) e para a secretária na lista (issue #1772).
    visibilidade = await get_visibilidade_das_reunioes(current_user, supabase)
    allowed_ids = visibilidade.permitidas
    if allowed_ids is None and not is_super_admin(me):
        # Escopo nulo sem ser super admin é a secretária, e nesse caminho
        # `get_allowed_reuniao_ids` já garantiu que `me` existe (sem participante
        # ela devolveria lista vazia). Mesma consulta que a dependency faz para o
        # perfil regular.
        roster = supabase.table("reuniao_participantes").select("id_reuniao").eq("participante_id", me["id"]).execute()
        allowed_ids = [row["id_reuniao"] for row in (roster.data or [])]

    if allowed_ids is not None and not allowed_ids:
        raise HTTPException(status_code=404, detail="Grupo de recorrência não encontrado")

    query = supabase.table("reunioes").select("id_reuniao, status_ata").eq("id_grupo_recorrencia", id_grupo_recorrencia)
    if allowed_ids is not None:
        query = query.in_("id_reuniao", allowed_ids)
    if visibilidade.ocultas:
        query = query.not_.in_("id_reuniao", visibilidade.ocultas)
    result = query.execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Grupo de recorrência não encontrado")

    bloqueadas = [r for r in result.data if r["status_ata"] not in ["PROGRAMADA", "ERRO"]]
    if bloqueadas:
        raise HTTPException(
            status_code=400,
            detail=f"A exclusão do grupo foi bloqueada: {len(bloqueadas)} reunião(ões) desta série já estão em andamento ou concluídas.",  # noqa: E501
        )

    com_pendencia = _reunioes_com_pendencia(supabase, [r["id_reuniao"] for r in result.data])
    if com_pendencia:
        raise HTTPException(
            status_code=409,
            detail=f"A exclusão do grupo foi bloqueada: {len(com_pendencia)} reunião(ões) desta série já têm pendências, mesmo que canceladas, e as pendências ficam guardadas.",  # noqa: E501
        )

    del_query = supabase.table("reunioes").delete().eq("id_grupo_recorrencia", id_grupo_recorrencia)
    if allowed_ids is not None:
        del_query = del_query.in_("id_reuniao", allowed_ids)
    if visibilidade.ocultas:
        del_query = del_query.not_.in_("id_reuniao", visibilidade.ocultas)
    del_query.execute()
    removidas = len(result.data)
    logger.info(
        f"Grupo de recorrência {id_grupo_recorrencia}: {removidas} reunião(ões) DELETADA(S) por {current_user['email']}"
    )
    return {
        "message": f"Série recorrente: {removidas} reunião(ões) excluída(s).",
        "id_grupo_recorrencia": id_grupo_recorrencia,
        "removidas": removidas,
    }


@router.patch("/{id_reuniao}")
async def editar_reuniao(
    id_reuniao: str,
    req: EditarReuniaoRequest,
    current_user: dict = Depends(get_current_user),
    _gate: dict = Depends(require_participante_reunioes),
    supabase=Depends(get_supabase_client),
):
    """Edita campos de uma reunião PROGRAMADA.

    Quem participa da reunião edita enquanto status == PROGRAMADA (gate de
    status logo abaixo). Secretária e super admin editam reuniões alheias
    livremente como parte da visão de gestores de agendamento.

    Dois gates antes de qualquer efeito (issue #464). `require_participante_reunioes`
    fecha o token órfão, que a dependency de router deixa passar de propósito. E o
    filtro de visibilidade abaixo dá o escopo por reunião: sem ele, qualquer pessoa
    com papel nas Reuniões reescrevia título e data de reunião alheia, tomava o
    `facilitador_id` e zerava `lembrete_24h_enviado_at`, a flag que suprime o
    lembrete de 24h.
    """
    # 404 pra não vazar a existência da reunião, como nas outras rotas do router.
    # Antes do select e do gate de status, por dois motivos: o par 404/400 virava
    # oráculo de existência (reunião alheia fora de PROGRAMADA respondia 400 com o
    # texto do status), e assim a recusa custa o mesmo que a reunião exista ou não.
    # O escopo é o mesmo do resto do router, `reuniao_participantes`, e não olha
    # `criada_por`: quem cria reunião pra outra pessoa sem se incluir no roster já
    # não conseguia LER a reunião (o GET usa o mesmo filtro), então abrir a escrita
    # aqui daria escrita mais larga que leitura. Se a casa quiser "quem criou
    # edita", isso nasce no `get_allowed_reuniao_ids`, com as duas pontas juntas.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    # Sem `criada_por`: vinha junto e ninguém lia, e agora que a decisão de não
    # escopar por criação está escrita acima, a coluna no select sugeriria o
    # contrário. O `facilitador_id` atual serve à trava da Secretária abaixo.
    result = supabase.table("reunioes").select("status_ata, facilitador_id").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    if result.data[0]["status_ata"] != "PROGRAMADA":
        raise HTTPException(status_code=400, detail="Apenas reuniões PROGRAMADAS podem ser editadas")

    # Trocar o facilitador vale para quem participa, não só pra secretária: a
    # validação é que rodava só pra ela, então todo mundo gravava ponteiro solto
    # (ou pessoa desligada) na coluna.
    if req.facilitador_id:
        fac = (
            supabase.table("participantes")
            .select("id, ativo, access_profile")
            .eq("id", req.facilitador_id)
            .limit(1)
            .execute()
        )
        if not fac.data:
            raise HTTPException(status_code=404, detail="Facilitador informado não encontrado")
        if not fac.data[0].get("ativo"):
            raise HTTPException(status_code=400, detail="Facilitador informado está inativo")
        # Mesma trava do `agendar` (issue #761): a reunião travaria na ata. Só
        # quando o facilitador MUDA (issue #890): a tela de edição sempre
        # reenvia o atual, e a reunião que já nasceu com a Secretária (#886)
        # precisa aceitar a correção de um título sem trocar de facilitador.
        facilitador_atual = result.data[0].get("facilitador_id")
        if req.facilitador_id != facilitador_atual and is_secretaria(fac.data[0]):
            raise HTTPException(status_code=422, detail=_DETALHE_SECRETARIA_COMO_FACILITADORA)

    updates: dict = {k: v for k, v in req.model_dump(exclude_none=True).items()}
    if "tipo" in updates and updates["tipo"] is not None:
        updates["tipo"] = updates["tipo"].value if hasattr(updates["tipo"], "value") else updates["tipo"]
    if "hora_inicio" in updates and updates["hora_inicio"] is not None:
        updates["hora_inicio"] = str(updates["hora_inicio"])
    if "hora_fim" in updates and updates["hora_fim"] is not None:
        updates["hora_fim"] = str(updates["hora_fim"])
    if "data" in updates and updates["data"] is not None:
        updates["data"] = str(updates["data"])
    # O local se troca, mas não se apaga (issue #2458).
    if "local" in updates:
        updates["local"] = updates["local"].strip()
        if not updates["local"]:
            raise HTTPException(status_code=422, detail=_DETALHE_SEM_LOCAL)

    if not updates:
        raise HTTPException(status_code=422, detail="Nenhum campo enviado para atualizar")

    # Se a data ou hora foi alterada, reseta a flag de lembrete 24h.
    # O job de cron reavalia e envia de novo se a nova programacao ainda for >= 24h no futuro.
    if "data" in updates or "hora_inicio" in updates:
        updates["lembrete_24h_enviado_at"] = None

    supabase.table("reunioes").update(updates).eq("id_reuniao", id_reuniao).execute()
    logger.info(f"Reunião {id_reuniao} editada: {list(updates.keys())}")
    return {"message": "Reunião atualizada com sucesso.", "campos_atualizados": list(updates.keys())}


# O laço adicionar, remover, adicionar re-dispara convite pro mesmo alvo, porque
# o delta é calculado contra o roster atual (issue #464). Mesmo balde por IP do
# `agendar`, compartilhado pela casa: a tela manda uma chamada por salvamento,
# com a lista inteira, então 120/minute sobra pro uso real de todos juntos. Como
# lá, o teto só alcança quem já passou pelo gate.
@router.post("/{id_reuniao}/participantes")
@limiter.limit("120/minute")
async def adicionar_participantes(
    request: Request,
    id_reuniao: str,
    req: AdicionarParticipantesRequest,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
    _gate: dict = Depends(require_participante_reunioes),
    supabase=Depends(get_supabase_client),
):
    """Adiciona participantes a uma reunião PROGRAMADA.

    Dois gates antes de qualquer efeito (issue #459). `require_participante_reunioes`
    fecha o token órfão, que a dependency de router deixa passar de propósito. E o
    filtro de visibilidade abaixo dá o escopo por reunião: sem ele, qualquer pessoa
    com papel nas Reuniões escrevia no roster alheio, e como o POST dispara
    `enviar_convites`, a rota virava disparador de email pelo domínio do hospital.
    """
    # 404 pra não vazar a existência da reunião, como nas outras rotas do router.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    result = supabase.table("reunioes").select("status_ata").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    if result.data[0]["status_ata"] != "PROGRAMADA":
        raise HTTPException(status_code=400, detail="Só é possível adicionar participantes em reuniões PROGRAMADAS")

    # Quem ja estava na reuniao nao recebe convite de novo. Calcula delta antes do upsert.
    existentes_res = (
        supabase.table("reuniao_participantes").select("participante_id").eq("id_reuniao", id_reuniao).execute()
    )
    existentes = {row["participante_id"] for row in (existentes_res.data or [])}
    novos_ids = [pid for pid in req.participante_ids if pid not in existentes]

    rows = [{"id_reuniao": id_reuniao, "participante_id": pid} for pid in req.participante_ids]
    # upsert to avoid duplicates (UNIQUE constraint)
    supabase.table("reuniao_participantes").upsert(rows, on_conflict="id_reuniao,participante_id").execute()
    logger.info(f"Participantes {req.participante_ids} adicionados à reunião {id_reuniao}")

    if novos_ids:
        background_tasks.add_task(reuniao_email_service.enviar_convites, supabase, id_reuniao, novos_ids)

    return {"message": f"{len(rows)} participante(s) adicionado(s)."}


@router.delete("/{id_reuniao}/participantes/{participante_id}")
async def remover_participante(
    id_reuniao: str,
    participante_id: str,
    current_user: dict = Depends(get_current_user),
    _gate: dict = Depends(require_participante_reunioes),
    supabase=Depends(get_supabase_client),
):
    """Remove um participante de uma reunião PROGRAMADA.

    Mesmos dois gates do POST (issue #459). O vínculo apagado aqui é o que governa
    quem enxerga a Reunião e a Ata, então remover de reunião alheia expulsava o
    terceiro do próprio histórico.
    """
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    result = supabase.table("reunioes").select("status_ata").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    if result.data[0]["status_ata"] != "PROGRAMADA":
        raise HTTPException(status_code=400, detail="Só é possível remover participantes em reuniões PROGRAMADAS")

    supabase.table("reuniao_participantes").delete().eq("id_reuniao", id_reuniao).eq(
        "participante_id", participante_id
    ).execute()
    logger.info(f"Participante {participante_id} removido da reunião {id_reuniao}")
    return {"message": "Participante removido."}


@router.post("/{id_reuniao}/anexar-transcricao")
@limiter.limit("5/minute")
async def anexar_transcricao(
    request: Request,
    id_reuniao: str,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Anexa uma transcrição a uma reunião PROGRAMADA existente e dispara o pipeline de IA."""
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Visibilidade (#194): só age em Reunião que o chamador enxerga (mesmo gate
    # da Ata Guiada) - 404 pra não vazar existência.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    _so_quem_conduz_a_ata_do_nucleo(supabase, me, id_reuniao)

    from app.services.transcricao_extractor import extrair_texto_async

    file_bytes = await file.read()
    try:
        texto_extraido, extensao = await extrair_texto_async(file.filename or "", file_bytes)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    result = supabase.table("reunioes").select("status_ata, tipo").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    if result.data[0]["status_ata"] != "PROGRAMADA":
        raise HTTPException(status_code=400, detail="Só é possível anexar transcrição em reuniões PROGRAMADAS")

    tipo = result.data[0].get("tipo") or "Gerencial"

    # Atualiza status para PROCESSANDO (mantém todos os outros campos)
    supabase.table("reunioes").update({"status_ata": "PROCESSANDO"}).eq("id_reuniao", id_reuniao).execute()

    from app.pipeline.orchestrator import run_pipeline

    background_tasks.add_task(run_pipeline, supabase, id_reuniao, file_bytes, texto_extraido, extensao, tipo)

    logger.info(f"Transcrição anexada à reunião {id_reuniao} por {current_user['email']}, pipeline iniciado")
    return {
        "id_reuniao": id_reuniao,
        "status": "PROCESSANDO",
        "message": "Transcrição recebida. Pipeline de IA iniciado em background.",
    }


# O teto NÃO é uma segunda camada contra o token órfão: `@limiter.limit` embrulha
# o endpoint, que só roda depois das dependencies, então quem o gate recusa leva
# 403 sem nunca tocar o contador. O que o teto freia é a rajada de quem passou.
@router.post("/upload-transcricao")
@limiter.limit("5/minute")
async def upload_transcricao(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    titulo: str = Form(...),
    data: date = Form(...),
    tipo: TipoReuniao = Form(TipoReuniao.GERENCIAL),
    objetivo: str | None = Form(None),
    current_user: dict = Depends(get_current_user),
    me: dict = Depends(require_participante_reunioes),
    supabase=Depends(get_supabase_client),
):
    """Cria a reunião a partir de uma transcrição anexada e dispara o pipeline.

    `require_participante_reunioes` fecha o token órfão (issue #539), que a
    dependency do router deixa passar de propósito. Ele é a única porta possível
    aqui: esta rota é irmã do `agendar`, não do `anexar-transcricao`, porque CRIA
    a reunião em vez de agir sobre uma existente, então não há `id_reuniao` para
    o filtro de visibilidade escopar. Sem o gate, quem tinha token vivo no Auth
    sem papel nas Reuniões criava reunião com `facilitador_id` e `criada_por`
    nulos e queimava IA paga no `run_pipeline`.

    A recusa da secretária vem logo abaixo, decidida sobre o participante que a
    dependency já devolve, e não sobre uma segunda resolução: os dois gates ficam
    antes do insert e do `add_task`, que são os efeitos da rota.
    """
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    from app.services.transcricao_extractor import extrair_texto_async

    file_bytes = await file.read()
    try:
        texto_extraido, extensao = await extrair_texto_async(file.filename or "", file_bytes)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    id_reuniao = _generate_reuniao_id(data)

    # Cria o registro no banco antes de disparar o pipeline
    reuniao_data = {
        "id_reuniao": id_reuniao,
        "data": str(data),
        "tipo": tipo.value,
        "objetivo": objetivo,
        "titulo": titulo,
        "status_ata": "PROGRAMADA",
        "fonte": "MOCK",
    }
    insert_result = supabase.table("reunioes").insert(reuniao_data).execute()
    if not insert_result.data:
        raise HTTPException(status_code=500, detail="Erro ao criar reunião")

    # Atualiza para PROCESSANDO antes de disparar o pipeline
    supabase.table("reunioes").update({"status_ata": "PROCESSANDO"}).eq("id_reuniao", id_reuniao).execute()

    # Dispara o pipeline em background (não bloqueia o response)
    from app.pipeline.orchestrator import run_pipeline

    background_tasks.add_task(run_pipeline, supabase, id_reuniao, file_bytes, texto_extraido, extensao, tipo.value)

    logger.info(f"Reunião {id_reuniao} criada por {current_user['email']}, pipeline iniciado")
    return {
        "id_reuniao": id_reuniao,
        "titulo": titulo,
        "status": "PROCESSANDO",
        "message": "Transcrição recebida. Pipeline de IA iniciado em background.",
    }


@router.post("/{id_reuniao}/resolver-participantes", status_code=200)
async def resolver_participantes(
    id_reuniao: str,
    body: ResolverParticipantesRequest,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """
    Resolve participantes não reconhecidos pela IA e retoma o pipeline.

    Para cada nome identificado pela IA mas não matchado, o facilitador escolhe:
    - `vincular`: apontar um participante existente (interno ativo ou externo já
      cadastrado) — evita duplicatas quando o matcher falhou por similaridade.
    - `cadastrar_externo`: criar novo externo (email opcional).
    - `ignorar`: descartar (erro de transcrição) e remover o nome de
      `json_ata.participantes` (fatia #203), sumindo da Ata e do PDF.
    """
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Visibilidade (#194): só age em Reunião que o chamador enxerga (mesmo gate
    # da Ata Guiada) - 404 pra não vazar existência.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    # 1. Verifica reunião + status
    reuniao = supabase.table("reunioes").select("status_ata, tipo, json_ata").eq("id_reuniao", id_reuniao).execute()
    if not reuniao.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    if reuniao.data[0]["status_ata"] != "AGUARDANDO_RESOLUCAO":
        raise HTTPException(
            status_code=400,
            detail=f"Reunião não está em AGUARDANDO_RESOLUCAO (status atual: {reuniao.data[0]['status_ata']})",
        )

    # Limite defensivo — evita payloads abusivos que bloqueariam o event loop
    if len(body.resolucoes) > 200:
        raise HTTPException(status_code=400, detail="Máximo 200 resoluções por chamada")

    from app.pipeline.orchestrator import resume_pipeline_after_resolution

    if not body.resolucoes:
        supabase.table("reunioes").update({"participantes_nao_reconhecidos": []}).eq("id_reuniao", id_reuniao).execute()
        background_tasks.add_task(resume_pipeline_after_resolution, supabase, id_reuniao)
        return {
            "message": "0 resolução(ões) processada(s). Pipeline retomando...",
            "vinculados": 0,
            "cadastrados": 0,
            "ignorados": 0,
        }

    itens_vincular = [r for r in body.resolucoes if r.acao == "vincular"]
    itens_cadastrar = [r for r in body.resolucoes if r.acao == "cadastrar_externo"]
    itens_ignorar = [r for r in body.resolucoes if r.acao == "ignorar"]

    participante_ids_final: list[str] = []
    # Nome da IA -> id escolhido na resolução. O nome fica na Ata como a IA
    # escreveu; o id vai junto para a troca de transcrição saber quem tirar
    # do roster (PR #2594), já que o matcher não reconhece esse nome.
    id_por_nome: dict[str, str] = {}

    # 2. vincular — valida existência + ativo
    if itens_vincular:
        ids_solicitados = [r.participante_id for r in itens_vincular if r.participante_id]
        sel = supabase.table("participantes").select("id, ativo").in_("id", ids_solicitados).execute()
        existentes: dict[str, dict] = {row["id"]: row for row in (sel.data or [])}
        for item in itens_vincular:
            p = existentes.get(item.participante_id or "")
            if not p:
                raise HTTPException(
                    status_code=404,
                    detail=f"Participante {item.participante_id} não encontrado",
                )
            if not p.get("ativo"):
                raise HTTPException(
                    status_code=400,
                    detail=f"Participante {item.participante_id} está inativo e não pode ser vinculado",
                )
            participante_ids_final.append(item.participante_id)  # type: ignore[arg-type]
            id_por_nome[item.nome_identificado] = item.participante_id  # type: ignore[assignment]

    # 3. cadastrar_externo — dedup por email (quando há), depois provisiona o restante
    if itens_cadastrar:
        from app.services.auth_provisioning import provision_with_compensation
        from app.services.cargo_mapping import get_cargo_info

        def _build_participante_dict(dados) -> dict:
            """Monta dict de INSERT em participantes a partir de NovoExternoDados."""
            cargo_info = get_cargo_info(dados.cargo) if dados.cargo else None
            role = cargo_info.role if cargo_info else "coordenador"
            setor = cargo_info.setor if cargo_info else None
            area = cargo_info.area if cargo_info else None
            return {
                "nome_completo": dados.nome_completo,
                "cargo": dados.cargo,
                "email": dados.email,
                "setor": setor,
                "area": area,
                "role": role,
                "ativo": True,
                "is_externo": True,
            }

        emails_para_checar = [
            item.novo_externo.email  # type: ignore[union-attr]
            for item in itens_cadastrar
            if item.novo_externo and item.novo_externo.email
        ]
        by_email: dict[str, dict] = {}
        if emails_para_checar:
            existentes_res = (
                supabase.table("participantes").select("id, email").in_("email", emails_para_checar).execute()
            )
            by_email = {(row["email"] or "").lower(): row for row in (existentes_res.data or [])}

        novos_to_create: list = []
        for item in itens_cadastrar:
            dados = item.novo_externo
            if not dados:
                continue
            key = (dados.email or "").lower()
            if key and key in by_email:
                participante_ids_final.append(by_email[key]["id"])
                id_por_nome[item.nome_identificado] = by_email[key]["id"]
            else:
                novos_to_create.append(item)

        if novos_to_create:
            dicts = [_build_participante_dict(item.novo_externo) for item in novos_to_create]
            tasks = [asyncio.to_thread(provision_with_compensation, supabase, d, role=d["role"]) for d in dicts]
            results = await asyncio.gather(*tasks, return_exceptions=True)
            for item, res in zip(novos_to_create, results):
                if isinstance(res, Exception):
                    logger.warning(
                        f"[resolver-participantes] provision falhou para {item.novo_externo.nome_completo}: {res}"  # type: ignore[union-attr]
                    )
                    raise HTTPException(
                        status_code=500,
                        detail=(
                            f"Erro ao criar participante {item.novo_externo.nome_completo}: {res}"  # type: ignore[union-attr]
                        ),
                    )
                new_participant, _auth_uid = res
                participante_ids_final.append(new_participant["id"])
                id_por_nome[item.nome_identificado] = new_participant["id"]

    # 4. UPSERT em reuniao_participantes (dedup defensivo caso dois itens apontem pro mesmo id)
    if participante_ids_final:
        unique_ids = list(dict.fromkeys(participante_ids_final))
        links = [{"id_reuniao": id_reuniao, "participante_id": pid} for pid in unique_ids]
        supabase.table("reuniao_participantes").upsert(links, on_conflict="id_reuniao,participante_id").execute()

    # 5. ignorar: remove também de json_ata.participantes, reaproveitando o helper
    # do ADR 0023 (fatia #203), pra sumir da tela e do PDF, casando pelo nome
    # canônico que a IA registrou (não cria vínculo no roster).
    update_reuniao: dict = {"participantes_nao_reconhecidos": []}
    if id_por_nome:
        json_ata = reuniao.data[0].get("json_ata") or {}
        json_ata["participantes"] = _registrar_vinculos(json_ata.get("participantes"), id_por_nome)
        update_reuniao["json_ata"] = json_ata
    if itens_ignorar:
        json_ata = reuniao.data[0].get("json_ata") or {}
        participantes = json_ata.get("participantes")
        for item in itens_ignorar:
            participantes, _ = participantes_ata_service.remover_da_lista(participantes, item.nome_identificado)
        json_ata["participantes"] = participantes
        update_reuniao["json_ata"] = json_ata

    # 6. Limpa o JSONB (todas as entradas foram processadas nesta chamada)
    supabase.table("reunioes").update(update_reuniao).eq("id_reuniao", id_reuniao).execute()

    # 7. Retoma pipeline
    background_tasks.add_task(resume_pipeline_after_resolution, supabase, id_reuniao)

    return {
        "message": (
            f"{len(itens_vincular)} vinculado(s), {len(itens_cadastrar)} cadastrado(s), "
            f"{len(itens_ignorar)} ignorado(s). Pipeline retomando..."
        ),
        "vinculados": len(itens_vincular),
        "cadastrados": len(itens_cadastrar),
        "ignorados": len(itens_ignorar),
    }


@router.post("/{id_reuniao}/pular-resolucao", status_code=200)
async def pular_resolucao_participantes(
    id_reuniao: str,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """
    Ignora participantes não reconhecidos e retoma o pipeline sem cadastrá-los.
    """
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Visibilidade (#194): só age em Reunião que o chamador enxerga (mesmo gate
    # da Ata Guiada) - 404 pra não vazar existência.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    reuniao = supabase.table("reunioes").select("status_ata").eq("id_reuniao", id_reuniao).execute()
    if not reuniao.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    if reuniao.data[0]["status_ata"] != "AGUARDANDO_RESOLUCAO":
        raise HTTPException(
            status_code=400,
            detail=f"Reunião não está em AGUARDANDO_RESOLUCAO (status atual: {reuniao.data[0]['status_ata']})",
        )

    # Clear nao_reconhecidos and resume
    supabase.table("reunioes").update({"participantes_nao_reconhecidos": []}).eq("id_reuniao", id_reuniao).execute()

    from app.pipeline.orchestrator import resume_pipeline_after_resolution

    background_tasks.add_task(resume_pipeline_after_resolution, supabase, id_reuniao)

    return {"message": "Resolução ignorada. Pipeline retomando..."}


@router.post("/{id_reuniao}/reprocessar")
@limiter.limit("3/minute")
async def reprocessar_reuniao(
    request: Request,
    id_reuniao: str,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Visibilidade (#194): só age em Reunião que o chamador enxerga (mesmo gate
    # da Ata Guiada) - 404 pra não vazar existência.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    result = supabase.table("reunioes").select("*").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    reuniao = result.data[0]
    if reuniao.get("status_ata") == "ASSINADA":
        raise HTTPException(status_code=400, detail="Reunião já assinada não pode ser reprocessada")
    if reuniao.get("status_ata") == "AGUARDANDO_ASSINATURA":
        # ADR 0098, decisão 1: as Pendências nasceram no envio, do quadro desta Ata.
        raise HTTPException(status_code=400, detail="A Ata já foi enviada para assinatura e não pode ser refeita.")
    _so_quem_conduz_a_ata_do_nucleo(supabase, me, id_reuniao)
    if reuniao.get("status_ata") not in ("ERRO", "AGUARDANDO_VALIDACAO") and ata_do_nucleo.reuniao_do_nucleo(
        supabase, id_reuniao
    ):
        # A ata do Núcleo validada já criou as pendências: refazer não cabe.
        raise HTTPException(status_code=409, detail="A ata desta reunião do Núcleo não pode mais ser refeita.")

    from app.services.storage import download_file

    transcricao = download_file(
        supabase,
        settings.supabase_storage_bucket_transcricoes,
        f"{id_reuniao}/transcricao.txt",
    )
    if not transcricao:
        raise HTTPException(status_code=404, detail="Arquivo de transcrição não encontrado no Storage")

    supabase.table("reunioes").update({"status_ata": "PROCESSANDO"}).eq("id_reuniao", id_reuniao).execute()

    from app.pipeline.orchestrator import run_pipeline

    texto_extraido = transcricao.decode("utf-8", errors="replace")
    background_tasks.add_task(
        run_pipeline,
        supabase,
        id_reuniao,
        transcricao,
        texto_extraido,
        ".txt",
        reuniao.get("tipo", "Gerencial"),
    )

    return {"id_reuniao": id_reuniao, "status": "PROCESSANDO", "message": "Reprocessamento iniciado"}


# Envio que parou no meio (issue #1867): o claim já levou a Reunião a
# AGUARDANDO_ASSINATURA, mas o processo morreu durante a ClickSign (deploy ou
# restart) ou a falha não foi gravada. Sem Envelope e sem falha, nada mais muda
# a linha. Passado este prazo, bem acima do pior caso das chamadas à ClickSign,
# o envio conta como interrompido: a tela recebe a falha e o Reenviar aceita.
_PRAZO_ENVIO_INTERROMPIDO = timedelta(minutes=30)


def _envio_interrompido(reuniao: dict) -> bool:
    if reuniao.get("status_ata") != "AGUARDANDO_ASSINATURA":
        return False
    if reuniao.get("envelope_key_clicksign") or reuniao.get("falha_envio_assinatura"):
        return False
    try:
        desde = datetime.fromisoformat(str(reuniao.get("updated_at")))
    except ValueError:
        return False
    if desde.tzinfo is None:
        desde = desde.replace(tzinfo=UTC)
    return relogio.agora() - desde > _PRAZO_ENVIO_INTERROMPIDO


def _falha_do_envio_interrompido(reuniao: dict) -> dict:
    """A falha que o processo não chegou a gravar. O passo é `finalizar`
    porque o Envelope pode ter sido ativado antes da queda: a tela avisa para
    confirmar com os signatários antes de reenviar."""
    return {
        "passo": "finalizar",
        "detalhe": "O envio parou no meio, sem gravar o Envelope nem a falha.",
        "em": reuniao.get("updated_at"),
    }


def _recusar_rotina_incompleta(json_ata: dict | None) -> None:
    """Toda Rotina precisa de responsável e frequência antes do envio da Ata
    (decisão 88 da #1757; issue #1872). Recusa com a lista do que falta."""
    from app.services.pendencia_service import extrair_quadro

    faltas = rotinas_incompletas(extrair_quadro(json_ata))
    if faltas:
        raise HTTPException(
            status_code=422,
            detail=(
                "Não dá para enviar a Ata: toda Rotina precisa de responsável e frequência. "
                f"Complete no quadro: {'; '.join(faltas)}."
            ),
        )


@router.post("/{id_reuniao}/aprovar")
@limiter.limit("10/minute")
async def aprovar_reuniao(
    request: Request,
    id_reuniao: str,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Visibilidade (#194): só age em Reunião que o chamador enxerga (mesmo gate
    # da Ata Guiada) - 404 pra não vazar existência.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    _recusar_ata_do_nucleo(supabase, id_reuniao)

    result = (
        supabase.table("reunioes")
        .select(
            "status_ata, url_pdf_preliminar, tipo, objetivo, envelope_key_clicksign, falha_envio_assinatura, "
            "updated_at, json_ata"
        )
        .eq("id_reuniao", id_reuniao)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    reuniao = result.data[0]
    _recusar_rotina_incompleta(reuniao.get("json_ata"))

    # ADR 0098, decisão 1: no clique, a Reunião vai para AGUARDANDO_ASSINATURA
    # e nascem as Pendências; a ClickSign roda depois. O UPDATE condicionado é
    # o claim: o duplo clique acha o estado já mudado (ou a falha já limpa, no
    # Reenviar) e não cria um segundo Envelope.
    status = reuniao["status_ata"]
    if status == "AGUARDANDO_VALIDACAO":
        claim = (
            supabase.table("reunioes")
            .update({"status_ata": "AGUARDANDO_ASSINATURA", "falha_envio_assinatura": None})
            .eq("id_reuniao", id_reuniao)
            .eq("status_ata", "AGUARDANDO_VALIDACAO")
            .execute()
        )
    elif (
        status == "AGUARDANDO_ASSINATURA"
        and reuniao.get("falha_envio_assinatura")
        and not reuniao.get("envelope_key_clicksign")
    ):
        # Reenviar: só depois de uma falha registrada e sem Envelope gravado.
        claim = (
            supabase.table("reunioes")
            .update({"falha_envio_assinatura": None})
            .eq("id_reuniao", id_reuniao)
            .eq("status_ata", "AGUARDANDO_ASSINATURA")
            .is_("envelope_key_clicksign", "null")
            .not_.is_("falha_envio_assinatura", "null")
            .execute()
        )
    elif _envio_interrompido(reuniao):
        # Reenviar do envio que parou no meio. O `updated_at` lido é a versão:
        # o próprio UPDATE do claim faz o trigger gravar now(), e o segundo
        # clique não acha mais a linha.
        claim = (
            supabase.table("reunioes")
            .update({"falha_envio_assinatura": None})
            .eq("id_reuniao", id_reuniao)
            .eq("status_ata", "AGUARDANDO_ASSINATURA")
            .is_("envelope_key_clicksign", "null")
            .is_("falha_envio_assinatura", "null")
            .eq("updated_at", reuniao["updated_at"])
            .execute()
        )
    elif status == "AGUARDANDO_ASSINATURA" and not reuniao.get("envelope_key_clicksign"):
        # Envio recente sem falha: a ClickSign ainda pode estar rodando.
        raise HTTPException(status_code=409, detail="O envio para assinatura já está em andamento.")
    else:
        raise HTTPException(status_code=400, detail="Reunião não está aguardando validação")
    if not claim.data:
        raise HTTPException(status_code=409, detail="O envio para assinatura já está em andamento.")

    from app.services import clicksign_service
    from app.services.pendencia_service import liberar_pendencias

    # Idempotente por ação do quadro: o Reenviar não duplica. Falha aqui não
    # segura o envio; a reconciliação das 5h30 cria o que faltou (decisão 3).
    total = 0
    try:
        total = liberar_pendencias(supabase, id_reuniao, origem="ENVIO_PARA_ASSINATURA")
    except Exception as e:
        logger.error(f"Falha ao criar as Pendências no envio de {id_reuniao}: {e}", exc_info=True)

    background_tasks.add_task(clicksign_service.start_signature_flow, supabase, id_reuniao, reuniao)

    return {
        "status": "AGUARDANDO_ASSINATURA",
        "total_pendencias": total,
        "message": "Ata enviada para assinatura. As pendências já foram criadas.",
    }


@router.post("/{id_reuniao}/aprovar-sem-assinatura")
@limiter.limit("10/minute")
async def aprovar_sem_assinatura(
    request: Request,
    id_reuniao: str,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Finaliza a Ata sem assinatura digital: cria as Pendências na hora e leva a
    Reunião ao estado terminal APROVADA — sem Envelope, sem ClickSign.

    Irmão do /aprovar: mesmas guardas (Secretária 403, status 400, reunião 404),
    mas SÍNCRONO — retorna a contagem de Pendências pra UI. Reusa liberar_pendencias
    (idempotente). Ordem: cria as Pendências primeiro, marca APROVADA depois — se a
    criação falhar, o status permanece AGUARDANDO_VALIDACAO e a ação é re-tentável
    (a idempotência garante que não duplica).
    """
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Visibilidade (#194): só age em Reunião que o chamador enxerga (mesmo gate
    # da Ata Guiada) - 404 pra não vazar existência.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    _recusar_ata_do_nucleo(supabase, id_reuniao)

    result = supabase.table("reunioes").select("status_ata, json_ata").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    if result.data[0]["status_ata"] != "AGUARDANDO_VALIDACAO":
        raise HTTPException(status_code=400, detail="Reunião não está aguardando validação")
    _recusar_rotina_incompleta(result.data[0].get("json_ata"))

    from app.services.pendencia_service import liberar_pendencias

    total = liberar_pendencias(supabase, id_reuniao, origem="APROVACAO_SEM_ASSINATURA")
    supabase.table("reunioes").update({"status_ata": "APROVADA"}).eq("id_reuniao", id_reuniao).execute()

    audit.log_action(
        supabase,
        actor=me,
        action="APROVACAO_SEM_ASSINATURA",
        target_type="reuniao",
        target_id=id_reuniao,
        metadata={"total_pendencias": total},
        request=request,
    )

    logger.info(
        f"Reunião {id_reuniao} APROVADA sem assinatura por {current_user['email']} ({total} pendência(s) criada(s))"
    )
    return {
        "status": "APROVADA",
        "total_pendencias": total,
        "message": (
            f"Ata aprovada sem assinatura. {total} pendência(s) criada(s)."
            if total
            else "Ata aprovada sem assinatura. Nenhuma pendência a criar."
        ),
    }


@router.post("/{id_reuniao}/corrigir")
@limiter.limit("5/minute")
async def corrigir_reuniao(
    request: Request,
    id_reuniao: str,
    req: CorrecaoInternaRequest,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Visibilidade (#194): só age em Reunião que o chamador enxerga (mesmo gate
    # da Ata Guiada) - 404 pra não vazar existência.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    _recusar_ata_do_nucleo(supabase, id_reuniao)

    result = (
        supabase.table("reunioes").select("status_ata, ciclo_correcao, tipo").eq("id_reuniao", id_reuniao).execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    reuniao = result.data[0]
    if reuniao["status_ata"] != "AGUARDANDO_VALIDACAO":
        raise HTTPException(status_code=400, detail="Reunião não pode ser corrigida neste status")

    ciclo = reuniao.get("ciclo_correcao", 0)
    if not is_super_admin(me) and ciclo >= 5:
        raise HTTPException(status_code=400, detail="Atingido o limite de 5 ciclos de correção.")

    supabase.table("reunioes").update({"status_ata": "PROCESSANDO", "ciclo_correcao": ciclo + 1}).eq(
        "id_reuniao", id_reuniao
    ).execute()

    from app.pipeline.orchestrator import run_correction_pipeline

    # Dispara o novo pipeline de correção inteligente
    background_tasks.add_task(run_correction_pipeline, supabase, id_reuniao, req.texto)

    return {"message": "Instrução de correção recebida. A IA está reescrevendo a ata em background."}


@router.post("/{id_reuniao}/chat-correcao")
@limiter.limit("10/minute")
async def chat_correcao_endpoint(
    request: Request,
    id_reuniao: str,
    req: ChatCorrecaoRequest,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Chat conversacional para correção de ATA. Leve, síncrono, sem pipeline."""
    # Teto do corpo antes de qualquer consulta (issue #893, o porquê em `teto_dos_chats`).
    motivo = motivo_corpo_grande(
        req.messages,
        section_context=req.section_context,
        current_plan=[item.model_dump() for item in req.current_plan],
    )
    if motivo:
        raise HTTPException(status_code=422, detail=motivo)
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Visibilidade (#194): só age em Reunião que o chamador enxerga (mesmo gate
    # da Ata Guiada) - 404 pra não vazar existência.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    _recusar_ata_do_nucleo(supabase, id_reuniao)

    result = supabase.table("reunioes").select("status_ata, json_ata").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    reuniao = result.data[0]
    if reuniao["status_ata"] != "AGUARDANDO_VALIDACAO":
        raise HTTPException(status_code=400, detail="Chat de correção disponível apenas em AGUARDANDO_VALIDACAO")

    json_ata = reuniao.get("json_ata")
    if not json_ata:
        raise HTTPException(status_code=400, detail="ATA não disponível")

    if not req.messages:
        raise HTTPException(status_code=422, detail="Lista de mensagens não pode ser vazia")

    from app.services.ai_processor import chamar_ia_fora_do_loop, chat_correcao

    # Fora do loop (issue #773, o porquê em `ai_processor._EXECUTOR_DA_IA`).
    response = await chamar_ia_fora_do_loop(
        chat_correcao,
        json_ata_atual=json_ata,
        messages=[{"role": m.role, "content": m.content} for m in req.messages],
        section_context=req.section_context,
        current_plan=[item.model_dump() for item in req.current_plan],
    )

    return response


# ─── Ata Guiada (ADR 0005): segundo modo de gerar a Ata, sem Transcrição ─────


@router.post("/{id_reuniao}/ata-guiada/chat")
@limiter.limit("10/minute")
async def chat_ata_guiada_endpoint(
    request: Request,
    id_reuniao: str,
    req: AtaGuiadaChatRequest,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Chat da Ata Guiada — stateless, síncrono, sem pipeline. Recebe o rascunho
    enxuto + as mensagens e devolve `{ reply, rascunho }`. Disponível só enquanto a
    Reunião está PROGRAMADA (antes de existir Ata). Espelha o `chat-correcao`.
    """
    motivo = motivo_corpo_grande(
        req.messages,
        section_context=req.section_context,
        documento_apoio=req.documento_apoio,
        rascunho=req.rascunho,
    )
    if motivo:
        raise HTTPException(status_code=422, detail=motivo)
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Visibilidade: só atende reunião que o usuário enxerga (mesmo gate do
    # patch_quadro_atribuicao) — evita probe de existência/status por id alheio.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    _recusar_ata_do_nucleo(supabase, id_reuniao)

    result = supabase.table("reunioes").select("status_ata").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    if result.data[0]["status_ata"] != "PROGRAMADA":
        raise HTTPException(
            status_code=400,
            detail="A Ata Guiada só é montada enquanto a Reunião está PROGRAMADA",
        )

    if not req.messages:
        raise HTTPException(status_code=422, detail="Lista de mensagens não pode ser vazia")

    from app.services.ai_processor import chamar_ia_fora_do_loop, chat_ata_guiada
    from app.services.resolucao_service import montar_candidatos

    # Resolução ao vivo (ADR 0008, #79): o agente enxerga os candidatos no prompt
    # e o quadro devolvido volta vinculado deterministicamente pelo backend.
    # Fora do loop (issue #773), como o chat de correção.
    return await chamar_ia_fora_do_loop(
        chat_ata_guiada,
        rascunho=req.rascunho,
        messages=[{"role": m.role, "content": m.content} for m in req.messages],
        section_context=req.section_context,
        documento_apoio=req.documento_apoio,
        candidatos=montar_candidatos(supabase, id_reuniao),
    )


@router.post("/{id_reuniao}/ata-guiada/extrair-documento")
@limiter.limit("10/minute")
async def extrair_documento_apoio(
    request: Request,
    id_reuniao: str,
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Extrai o texto de um Documento de apoio (ADR 0006) para a Ata Guiada,
    reusando o `transcricao_extractor` (mesma normalização do anexar-transcrição).
    É contexto efêmero: devolve só o texto normalizado — não persiste na Reunião
    nem dispara o pipeline. Mesmos gates do chat da Guiada: Secretária 403, visível
    só ao dono (404) e apenas com a Reunião PROGRAMADA (400).
    """
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Mesma visibilidade do chat: não vaza existência/status por id alheio.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    _recusar_ata_do_nucleo(supabase, id_reuniao)

    result = supabase.table("reunioes").select("status_ata").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    if result.data[0]["status_ata"] != "PROGRAMADA":
        raise HTTPException(
            status_code=400,
            detail="A Ata Guiada só é montada enquanto a Reunião está PROGRAMADA",
        )

    from app.services.transcricao_extractor import extrair_texto_async

    file_bytes = await file.read()
    try:
        texto, extensao = await extrair_texto_async(file.filename or "", file_bytes)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    return {"texto": texto, "filename": file.filename, "extensao": extensao}


@router.post("/{id_reuniao}/ata-guiada/concluir")
@limiter.limit("10/minute")
async def concluir_ata_guiada(
    request: Request,
    id_reuniao: str,
    req: AtaGuiadaConcluirRequest,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Persiste a Ata Guiada: grava o `json_ata` enxuto (resumo + quadro), marca
    `metodo_geracao=GUIADA` e leva a Reunião de PROGRAMADA a AGUARDANDO_VALIDACAO.

    A partir daí o fluxo existente assume sem mudanças — validar, editar o quadro
    (`PATCH quadro-atribuicoes`) e finalizar sem assinatura (`aprovar-sem-assinatura`
    → `liberar_pendencias`). Nunca toca ClickSign nem gera PDF (ADR 0005).
    """
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Visibilidade: só conclui reunião que o usuário enxerga (mesmo gate do
    # patch_quadro_atribuicao) — sem isso, qualquer Facilitador sobrescreveria a Ata
    # de qualquer Reunião PROGRAMADA conhecendo só o id.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    _recusar_ata_do_nucleo(supabase, id_reuniao)

    result = supabase.table("reunioes").select("status_ata").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    if result.data[0]["status_ata"] != "PROGRAMADA":
        raise HTTPException(
            status_code=400,
            detail="A Ata Guiada só pode ser concluída a partir de uma Reunião PROGRAMADA",
        )

    from app.services.resolucao_service import montar_candidatos, resolver_quadro

    rascunho = req.rascunho or {}
    # Só itens dict entram no quadro — protege liberar_pendencias (que faz acao.get(...))
    # de um item malformado (ex.: string) virar 500 na liberação de pendências.
    # Ação, Rotina ou Processo (#1872): o tipo normalizado vale também aqui.
    quadro = classificar_quadro(rascunho.get("quadro_atribuicoes"))
    # Revalidação server-side dos vínculos (ADR 0008): o quadro do cliente não é
    # confiável — anota ids que faltarem e derruba id forjado/inexistente/inativo,
    # que volta à Resolução pelo nome. Id inválido nunca persiste no json_ata.
    quadro = resolver_quadro(quadro, montar_candidatos(supabase, id_reuniao))
    json_ata = {
        "resumo_executivo": (rascunho.get("resumo_executivo") or "").strip(),
        "quadro_atribuicoes": quadro,
    }

    # Responsável casado entra no roster da Reunião (espelha o Pipeline de
    # Transcrição) — mantém o invariante do dropdown da validação (responsável
    # escolhível ⊆ roster). O on_conflict torna o upsert idempotente.
    vinculados = {a["responsavel_id"] for a in quadro if a.get("responsavel_id")}
    if vinculados:
        supabase.table("reuniao_participantes").upsert(
            [{"id_reuniao": id_reuniao, "participante_id": pid} for pid in sorted(vinculados)],
            on_conflict="id_reuniao,participante_id",
        ).execute()

    supabase.table("reunioes").update(
        {
            "json_ata": json_ata,
            "metodo_geracao": "GUIADA",
            "status_ata": "AGUARDANDO_VALIDACAO",
        }
    ).eq("id_reuniao", id_reuniao).execute()

    audit.log_action(
        supabase,
        actor=me,
        action="CONCLUSAO_ATA_GUIADA",
        target_type="reuniao",
        target_id=id_reuniao,
        metadata={"n_acoes": len(json_ata["quadro_atribuicoes"])},
        request=request,
    )

    logger.info(
        f"Reunião {id_reuniao} concluída via Ata Guiada por {current_user['email']} "
        f"({len(json_ata['quadro_atribuicoes'])} ação(ões) no quadro)"
    )
    return {"status": "AGUARDANDO_VALIDACAO", "json_ata": json_ata}


@router.patch("/{id_reuniao}/quadro-atribuicoes/{index}")
async def patch_quadro_atribuicao(
    id_reuniao: str,
    index: int,
    body: QuadroAtribuicaoUpdate,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Edita um item do `json_ata.quadro_atribuicoes` antes da liberação de pendências.

    Permitido só em ATA com status AGUARDANDO_VALIDACAO (ADR 0098: depois do
    envio, toda ação já é Pendência). Substitui a edição implícita
    por chat pra o caso do responsável: quando `responsavel_participante_id` é
    informado, sobrescreve `responsavel`/`cargo` com os dados canônicos do participante
    (corrige o bug em que mudar o nome via chat deixava o cargo desatualizado) e grava
    o vínculo (`responsavel_id`) no item — honrado depois por `liberar_pendencias`
    (ADR 0008). Quando só texto vem, grava como texto livre (fallback "Digitar
    livremente" do dropdown) e limpa o vínculo anterior.
    """
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    # Visibilidade — usuário precisa ter acesso à reunião (mesmo gate dos demais
    # endpoints que lêem/mutam ata). Sem isso, qualquer autenticado podia editar
    # quadro_atribuicoes de qualquer reunião conhecendo só o id.
    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    result = supabase.table("reunioes").select("status_ata, json_ata").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    reuniao = result.data[0]
    # Janela de edição: só AGUARDANDO_VALIDACAO. Desde a ADR 0098 (decisão 1)
    # toda ação vira Pendência no envio, então nem o modo interno edita mais.
    if reuniao["status_ata"] != "AGUARDANDO_VALIDACAO":
        raise HTTPException(
            status_code=400,
            detail="Quadro de atribuições só pode ser editado quando a ATA aguarda validação",
        )

    json_ata = reuniao.get("json_ata") or {}
    quadro = json_ata.get("quadro_atribuicoes") or []
    if index < 0 or index >= len(quadro):
        raise HTTPException(status_code=404, detail="Item do quadro de atribuições não encontrado")

    item = dict(quadro[index])

    if body.responsavel_participante_id:
        p_join = (
            supabase.table("reuniao_participantes")
            .select("participantes(id, nome_completo, cargo)")
            .eq("id_reuniao", id_reuniao)
            .eq("participante_id", body.responsavel_participante_id)
            .limit(1)
            .execute()
        )
        if not p_join.data or not p_join.data[0].get("participantes"):
            raise HTTPException(
                status_code=422,
                detail="Participante não está vinculado a esta reunião",
            )
        participante = p_join.data[0]["participantes"]
        item["responsavel"] = (participante.get("nome_completo") or "").strip()
        item["cargo"] = (participante.get("cargo") or "").strip()
        item["responsavel_id"] = body.responsavel_participante_id
    elif body.mexe_no_responsavel():
        if body.responsavel is not None:
            item["responsavel"] = body.responsavel.strip()
        if body.cargo is not None:
            item["cargo"] = body.cargo.strip()
        # Texto livre desfaz o vínculo: sem isso, a Pendência liberada ainda
        # apontaria para o Colaborador antigo (ADR 0008).
        item["responsavel_id"] = None

    # Ação, Rotina ou Processo (#1872): o Facilitador ajusta o que a IA sugeriu.
    if body.tipo is not None:
        item["tipo"] = body.tipo
    if "frequencia" in body.model_fields_set:
        item["frequencia"] = body.frequencia
    if {"tipo", "frequencia"} & body.model_fields_set:
        item.update(classificar_quadro([item])[0])

    item["editado_manualmente"] = True

    quadro[index] = item
    json_ata["quadro_atribuicoes"] = quadro

    upd = supabase.table("reunioes").update({"json_ata": json_ata}).eq("id_reuniao", id_reuniao).execute()
    if not upd.data:
        raise HTTPException(status_code=500, detail="Erro ao salvar quadro de atribuições")

    logger.info(
        f"[Reunioes] Quadro de atribuições item {index} editado em {id_reuniao}: "
        f"responsavel='{item.get('responsavel')}' cargo='{item.get('cargo')}'"
    )

    return item


async def _carregar_ata_para_edicao(id_reuniao: str, current_user: dict, supabase) -> dict:
    """Gates + carga da Ata para os editores manuais da validação (ADR 0023).

    Réplica parcial dos gates de `patch_quadro_atribuicao`: Secretária sem
    acesso (403), visibilidade da Reunião (404) e janela AGUARDANDO_VALIDACAO
    (400). Diferente do quadro de atribuições, a lista de participantes da Ata
    não abre no modo interno (ADR 0030, issue #276): fica restrita à validação.
    Devolve a linha `{status_ata, json_ata}` já validada.
    """
    me = await get_participante_for_user(current_user, supabase)
    if is_secretaria(me):
        raise HTTPException(status_code=403, detail="Secretária não tem acesso a atas")

    allowed_ids = await get_allowed_reuniao_ids(current_user, supabase)
    if allowed_ids is not None and id_reuniao not in allowed_ids:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    result = supabase.table("reunioes").select("status_ata, json_ata").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    reuniao = result.data[0]
    if reuniao["status_ata"] != "AGUARDANDO_VALIDACAO":
        raise HTTPException(
            status_code=400,
            detail="A lista de participantes só pode ser editada quando a Ata aguarda validação",
        )
    return reuniao


@router.post("/{id_reuniao}/ata-participantes/excluir", status_code=200)
async def excluir_participante_ata(
    id_reuniao: str,
    body: ExcluirParticipanteAtaRequest,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Exclui um participante da lista da Ata na validação (ADR 0023).

    Remove o nome de `json_ata.participantes` E o vínculo espelhado em
    `reuniao_participantes`, mantendo tela, PDF e ClickSign consistentes. Bloqueia
    (400, nada muda) quando a pessoa é responsável de uma ação no Quadro, preservando
    o invariante do ADR 0008 (responsável escolhível ⊆ roster). Determinístico, sem IA.
    """
    reuniao = await _carregar_ata_para_edicao(id_reuniao, current_user, supabase)
    json_ata = reuniao.get("json_ata") or {}
    quadro = json_ata.get("quadro_atribuicoes") or []

    # Resolve o nome ao vínculo do roster (se houver): necessário para espelhar a
    # exclusão e para a guarda do responsável — ambos antes de qualquer escrita.
    participante_id = participantes_ata_service.id_no_roster_por_nome(supabase, id_reuniao, body.nome)
    if participante_id and participantes_ata_service.eh_responsavel_no_quadro(quadro, participante_id):
        raise HTTPException(
            status_code=400,
            detail=(
                f'"{body.nome}" é responsável por uma ação no Quadro de Atribuições. '
                "Reatribua a ação antes de excluir o participante."
            ),
        )

    nova_lista, removeu = participantes_ata_service.remover_da_lista(json_ata.get("participantes"), body.nome)
    if not removeu:
        raise HTTPException(status_code=404, detail="Participante não encontrado na lista da Ata")

    # Espelha no roster: remove o vínculo (idempotente; no-op quando não há vínculo).
    if participante_id:
        supabase.table("reuniao_participantes").delete().eq("id_reuniao", id_reuniao).eq(
            "participante_id", participante_id
        ).execute()

    json_ata["participantes"] = nova_lista
    upd = supabase.table("reunioes").update({"json_ata": json_ata}).eq("id_reuniao", id_reuniao).execute()
    if not upd.data:
        raise HTTPException(status_code=500, detail="Erro ao salvar a lista de participantes")

    logger.info(f"[Reunioes] Participante '{body.nome}' excluído da Ata {id_reuniao} (vínculo={participante_id})")
    return {"participantes": nova_lista, "total": len(nova_lista)}


@router.post("/{id_reuniao}/ata-participantes", status_code=200)
async def adicionar_participante_ata(
    id_reuniao: str,
    body: AdicionarParticipanteAtaRequest,
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
):
    """Adiciona um participante do cadastro à lista da Ata na validação (ADR 0023).

    Grava a entrada canônica em `json_ata.participantes` e faz upsert idempotente do
    vínculo em `reuniao_participantes` (sem duplicar). Mesmo contrato de `vincular`
    da tela de resolução (participante existente e ativo). Determinístico, sem IA.
    """
    reuniao = await _carregar_ata_para_edicao(id_reuniao, current_user, supabase)
    json_ata = reuniao.get("json_ata") or {}

    sel = (
        supabase.table("participantes")
        .select("id, nome_completo, cargo, setor, ativo")
        .eq("id", body.participante_id)
        .limit(1)
        .execute()
    )
    if not sel.data:
        raise HTTPException(status_code=404, detail=f"Participante {body.participante_id} não encontrado")
    participante = sel.data[0]
    if not participante.get("ativo"):
        raise HTTPException(status_code=400, detail="Participante inativo não pode ser adicionado")

    # Espelha no roster: upsert idempotente (não duplica vínculo já existente).
    supabase.table("reuniao_participantes").upsert(
        [{"id_reuniao": id_reuniao, "participante_id": body.participante_id}],
        on_conflict="id_reuniao,participante_id",
    ).execute()

    nova_lista, _ = participantes_ata_service.adicionar_na_lista(
        json_ata.get("participantes"),
        participante.get("nome_completo") or "",
        participante.get("cargo"),
        participante.get("setor"),
    )
    json_ata["participantes"] = nova_lista
    upd = supabase.table("reunioes").update({"json_ata": json_ata}).eq("id_reuniao", id_reuniao).execute()
    if not upd.data:
        raise HTTPException(status_code=500, detail="Erro ao salvar a lista de participantes")

    logger.info(f"[Reunioes] Participante {body.participante_id} adicionado à Ata {id_reuniao}")
    return {"participantes": nova_lista, "total": len(nova_lista)}


# ─── Acoes de super admin (force) ────────────────────────────────────────────
# O force de exclusão saiu (ADR 0098, decisão 6; issue #1864): nada apaga
# Pendência, e a Reunião só se exclui pela rota comum, sem Pendência.


@router.patch("/{id_reuniao}/force-status")
async def force_status_reuniao(
    id_reuniao: str,
    body: ForceStatusReuniaoRequest,
    request: Request,
    actor: dict = Depends(require_super_admin),
    supabase=Depends(get_supabase_client),
):
    """Super admin only: forca qualquer transicao de status (mesmo invalidas). Motivo obrigatorio."""
    result = supabase.table("reunioes").select("status_ata").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    status_before = result.data[0].get("status_ata")
    status_after = body.novo_status.value

    supabase.table("reunioes").update({"status_ata": status_after}).eq("id_reuniao", id_reuniao).execute()

    audit.log_action(
        supabase,
        actor=actor,
        action="FORCE_STATUS",
        target_type="reuniao",
        target_id=id_reuniao,
        metadata={"status_before": status_before, "status_after": status_after},
        reason=body.reason,
        request=request,
    )

    logger.info(
        f"Reunião {id_reuniao} FORCE-STATUS {status_before} → {status_after} por super admin {actor.get('email')}"
    )
    return {
        "message": "Status forçado com sucesso.",
        "id_reuniao": id_reuniao,
        "status_before": status_before,
        "status_after": status_after,
    }


@router.patch("/{id_reuniao}/force")
async def force_editar_reuniao(
    id_reuniao: str,
    body: ForceEditReuniaoRequest,
    request: Request,
    actor: dict = Depends(require_super_admin),
    supabase=Depends(get_supabase_client),
):
    """Super admin only: edita qualquer campo de uma reuniao em qualquer status.

    Inclui participantes e facilitador. Motivo obrigatorio.
    """
    result = supabase.table("reunioes").select("status_ata").eq("id_reuniao", id_reuniao).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Reunião não encontrada")

    status_before = result.data[0].get("status_ata")

    # A trava do `agendar` e do PATCH comum (issue #761) vale aqui também
    # (issue #890): o Super admin edita em qualquer status, mas a reunião com
    # Secretária facilitadora trava na ata do mesmo jeito.
    if body.facilitador_id:
        fac = (
            supabase.table("participantes")
            .select("id, access_profile")
            .eq("id", body.facilitador_id)
            .limit(1)
            .execute()
        )
        if fac.data and is_secretaria(fac.data[0]):
            raise HTTPException(status_code=422, detail=_DETALHE_SECRETARIA_COMO_FACILITADORA)

    # Extrai campos editaveis (exclui reason + participante_ids, tratados separadamente)
    payload = body.model_dump(exclude_none=True)
    payload.pop("reason", None)
    participante_ids = payload.pop("participante_ids", None)

    updates: dict = {}
    for key, value in payload.items():
        if key == "tipo":
            updates[key] = value.value if hasattr(value, "value") else value
        elif key in ("hora_inicio", "hora_fim", "data") and value is not None:
            updates[key] = str(value)
        else:
            updates[key] = value

    campos_mudados: list[str] = list(updates.keys())
    if participante_ids is not None:
        campos_mudados.append("participante_ids")

    if not updates and participante_ids is None:
        raise HTTPException(status_code=422, detail="Nenhum campo enviado para atualizar")

    # Se a data ou hora foi alterada, reseta a flag de lembrete 24h (mesma logica do editar_reuniao).
    if "data" in updates or "hora_inicio" in updates:
        updates["lembrete_24h_enviado_at"] = None

    if updates:
        supabase.table("reunioes").update(updates).eq("id_reuniao", id_reuniao).execute()

    if participante_ids is not None:
        # Substitui a lista de participantes da reunião
        supabase.table("reuniao_participantes").delete().eq("id_reuniao", id_reuniao).execute()
        if participante_ids:
            rows = [{"id_reuniao": id_reuniao, "participante_id": pid} for pid in participante_ids]
            supabase.table("reuniao_participantes").upsert(rows, on_conflict="id_reuniao,participante_id").execute()

    audit.log_action(
        supabase,
        actor=actor,
        action="EDIT_REUNIAO_FORCE",
        target_type="reuniao",
        target_id=id_reuniao,
        metadata={
            "status_before": status_before,
            "campos_mudados": campos_mudados,
        },
        reason=body.reason,
        request=request,
    )

    logger.info(f"Reunião {id_reuniao} FORCE-EDITADA (campos={campos_mudados}) por super admin {actor.get('email')}")
    return {
        "message": "Reunião editada com sucesso (force).",
        "id_reuniao": id_reuniao,
        "campos_atualizados": campos_mudados,
    }


@router.post("/{id_reuniao}/transferir-facilitador")
async def transferir_facilitador(
    id_reuniao: str,
    body: TransferirFacilitadorRequest,
    request: Request,
    actor: dict = Depends(require_super_admin),
    supabase=Depends(get_supabase_client),
):
    """Super admin troca o facilitador de uma reuniao por outro super admin.

    Validacoes:
    - Reuniao existe e nao foi deletada (soft-delete via deleted_at).
    - Novo facilitador existe, e super admin e esta ativo.
    - Novo facilitador e diferente do atual.

    Side effects:
    - Atualiza reunioes.facilitador_id.
    - Adiciona o novo facilitador em reuniao_participantes (idempotente) se
      ainda nao estiver, garantindo que ele apareca na lista da reuniao com
      a coroa.
    - Grava audit_log com action="TRANSFER_FACILITADOR".
    """
    r = (
        supabase.table("reunioes")
        .select("id_reuniao, facilitador_id, deleted_at")
        .eq("id_reuniao", id_reuniao)
        .execute()
    )
    if not r.data or r.data[0].get("deleted_at"):
        raise HTTPException(status_code=404, detail="Reunião não encontrada")
    facilitador_anterior = r.data[0].get("facilitador_id")

    p = (
        supabase.table("participantes")
        .select("id, is_super_admin, ativo, nome_completo")
        .eq("id", body.novo_facilitador_id)
        .execute()
    )
    if not p.data:
        raise HTTPException(status_code=404, detail="Novo facilitador não encontrado")
    novo = p.data[0]
    if not novo.get("is_super_admin"):
        raise HTTPException(status_code=400, detail="Novo facilitador deve ser Super Admin")
    if not novo.get("ativo"):
        raise HTTPException(status_code=400, detail="Novo facilitador está inativo")

    if facilitador_anterior == body.novo_facilitador_id:
        raise HTTPException(status_code=400, detail="Esse já é o facilitador atual")

    supabase.table("reunioes").update({"facilitador_id": body.novo_facilitador_id}).eq(
        "id_reuniao", id_reuniao
    ).execute()

    rp = (
        supabase.table("reuniao_participantes")
        .select("participante_id")
        .eq("id_reuniao", id_reuniao)
        .eq("participante_id", body.novo_facilitador_id)
        .execute()
    )
    adicionado_como_participante = not rp.data
    if adicionado_como_participante:
        supabase.table("reuniao_participantes").upsert(
            {"id_reuniao": id_reuniao, "participante_id": body.novo_facilitador_id},
            on_conflict="id_reuniao,participante_id",
        ).execute()

    audit.log_action(
        supabase,
        actor=actor,
        action="TRANSFER_FACILITADOR",
        target_type="reuniao",
        target_id=id_reuniao,
        metadata={
            "facilitador_anterior": facilitador_anterior,
            "facilitador_novo": body.novo_facilitador_id,
            "facilitador_novo_nome": novo.get("nome_completo"),
            "adicionado_como_participante": adicionado_como_participante,
        },
        request=request,
    )

    logger.info(
        f"Reunião {id_reuniao} TRANSFER_FACILITADOR "
        f"{facilitador_anterior} → {body.novo_facilitador_id} "
        f"por super admin {actor.get('email')}"
    )
    return {
        "message": "Facilitador transferido com sucesso.",
        "id_reuniao": id_reuniao,
        "facilitador_anterior": facilitador_anterior,
        "facilitador_novo": body.novo_facilitador_id,
        "adicionado_como_participante": adicionado_como_participante,
    }
