"""A fila Gravações do Comitê sem destino (issue #2608, ADR 0115, decisões 8
e 15).

A gravação com código C que não casa com nenhum depoimento em aberto, ou que
chega com a chave `FIREFLIES_COMITE_LIGADO` desligada, nunca vai para a fila
das Reuniões. Ela espera aqui, com o texto e o áudio cifrados no bucket do
Canal (com a chave desligada, só o texto, e a gravação fica no Fireflies), sem
o título. A fila mostra só data, hora e duração, e só a vê quem tem depoimento
ou reunião do Comitê em aberto num caso que abre.

Puxar leva a gravação a um depoimento ou à reunião do caso, com a mesma marca,
trilha e tarefa da chegada pelo código, e apaga o item. O que ninguém puxa sai
com 15 dias; do sétimo dia em diante, MINHA VEZ avisa.
"""

from __future__ import annotations

import datetime as dt
import logging
import uuid

from postgrest.exceptions import APIError

from app.config import settings
from app.services import fireflies_client, gravacoes_do_fireflies, relogio, storage
from app.services.conduta import ata, avisos, cifra, trilha
from app.services.conduta import depoimentos as depoimentos_do_caso
from app.services.conduta.depoimentos import DepoimentoRecusadoError
from app.services.conduta.gravacao_do_fireflies import _UM_DE_CADA_VEZ
from app.services.conduta.portao import CasoAberto

logger = logging.getLogger(__name__)

TABELA = "conduta_gravacoes_sem_destino"
BUCKET = depoimentos_do_caso.BUCKET
PASTA = "fila-do-comite/"
DIAS_NA_FILA = 15
DIA_DO_AVISO = 7


def _baixar_o_audio(meeting_id: str) -> bytes | None:
    """O áudio pela URL temporária, um download do Comitê de cada vez. Acima de
    300 MB, None. `FirefliesIndisponivel` sobe."""
    with _UM_DE_CADA_VEZ:
        try:
            url = fireflies_client.audio_url(meeting_id)
            return fireflies_client.baixar_audio(url, depoimentos_do_caso.LIMITE_DO_AUDIO)
        except fireflies_client.AudioGrandeDemais:
            return None


def _tirar_do_bucket(supabase, caminhos: list[str]) -> None:
    for caminho in caminhos:
        if caminho and not storage.delete_file(supabase, BUCKET, caminho):
            logger.error("Arquivo da fila do Comitê órfão no bucket do Canal: %s", caminho)


def guardar_sem_destino(supabase, meeting_id: str, gravacao: dict) -> bool:
    """Põe a gravação do Comitê sem destino na fila. Com o áudio guardado, a
    gravação sai do Fireflies. Devolve se entrou na fila (nada a guardar,
    nada entra). Sem a chave de cifra do Canal, nada fica guardado."""
    if not cifra.chave_configurada():
        return False
    texto = gravacoes_do_fireflies.montar_transcricao(gravacao.get("sentences"))
    audio = _baixar_o_audio(meeting_id) if settings.fireflies_comite_ligado else None
    if not texto and not audio:
        return False

    caminhos: dict[str, str] = {}
    for campo, conteudo in (("transcricao_path", texto.encode("utf-8")), ("audio_path", audio)):
        if not conteudo:
            continue
        caminho = f"{PASTA}{uuid.uuid4().hex}"
        if not storage.upload_private(supabase, BUCKET, caminho, cifra.cifrar_arquivo(conteudo)):
            _tirar_do_bucket(supabase, list(caminhos.values()))
            raise RuntimeError("o arquivo da fila do Comitê não foi guardado")
        caminhos[campo] = caminho

    inicio = gravacoes_do_fireflies._inicio(gravacao.get("date"))
    agora = relogio.agora()
    try:
        supabase.table(TABELA).insert(
            {
                "meeting_id": meeting_id,
                "data": inicio.date().isoformat() if inicio else None,
                "hora": inicio.strftime("%H:%M:%S") if inicio else None,
                "duracao_minutos": gravacao.get("duration"),
                "recebida_em": agora.isoformat(),
                "expira_em": (agora + dt.timedelta(days=DIAS_NA_FILA)).isoformat(),
                **caminhos,
            }
        ).execute()
    except APIError:
        _tirar_do_bucket(supabase, list(caminhos.values()))
        raise

    if audio:
        apagada_em = gravacoes_do_fireflies._apagar_no_fireflies(supabase, meeting_id)
        if apagada_em:
            supabase.table(TABELA).update({"apagada_no_fireflies_em": apagada_em}).eq(
                "meeting_id", meeting_id
            ).execute()
    return True


# ── Quem vê a fila ──────────────────────────────────────────────────────────


def destinos(supabase, casos: list[dict]) -> list[dict]:
    """Os depoimentos e as reuniões do Comitê em aberto nos casos que a pessoa
    abre: para onde ela pode puxar. Lista vazia, a pessoa não vê a fila. Só
    metadados: nenhum nome de pessoa ouvida."""
    vivos = [c for c in casos if not c.get("encerrado_em")]
    na_apuracao = {c["id"]: c for c in vivos if c.get("etapa") == "apuracao"}
    em_voto = {c["id"]: c for c in vivos if c.get("etapa") == "voto" and c.get("rito") == "completo"}
    saida: list[dict] = []
    if na_apuracao:
        linhas = (
            supabase.table(depoimentos_do_caso.TABELA)
            .select("id, caso_id, papel, criado_em, concluido_em, sem_gravacao_em")
            .in_("caso_id", list(na_apuracao))
            .execute()
            .data
            or []
        )
        for caso_id, caso in na_apuracao.items():
            do_caso = sorted((d for d in linhas if d["caso_id"] == caso_id), key=lambda d: str(d.get("criado_em")))
            for numero, dep in enumerate(do_caso, 1):
                if dep.get("concluido_em") or dep.get("sem_gravacao_em"):
                    continue
                papel = depoimentos_do_caso.PAPEIS.get(dep.get("papel"), "")
                saida.append(
                    {
                        "tipo": "depoimento",
                        "caso_id": caso_id,
                        "protocolo": caso.get("protocolo"),
                        "depoimento_id": dep["id"],
                        "rotulo": f"Depoimento {numero}, {papel}" if papel else f"Depoimento {numero}",
                    }
                )
    if em_voto:
        linhas = (
            supabase.table("conduta_casos")
            .select("id, reuniao_concluida_em, resultado")
            .in_("id", list(em_voto))
            .execute()
            .data
            or []
        )
        for linha in linhas:
            if linha.get("reuniao_concluida_em") or linha.get("resultado"):
                continue
            saida.append(
                {
                    "tipo": "reuniao",
                    "caso_id": linha["id"],
                    "protocolo": em_voto[linha["id"]].get("protocolo"),
                    "rotulo": "Reunião do Comitê",
                }
            )
    return saida


def itens(supabase) -> list[dict]:
    """A fila, do mais novo ao mais velho: data, hora, duração e quando expira.
    Nunca o título, que nem fica guardado."""
    linhas = (
        supabase.table(TABELA)
        .select("id, data, hora, duracao_minutos, expira_em")
        .order("expira_em", desc=True)
        .execute()
        .data
        or []
    )
    return [
        {campo: linha.get(campo) for campo in ("id", "data", "hora", "duracao_minutos", "expira_em")}
        for linha in linhas
    ]


# ── Puxar ───────────────────────────────────────────────────────────────────

JA_SAIU = "Esta gravação já saiu da fila. Recarregue a tela."
PUXOU = "puxou_da_fila_do_comite"


def _tomar(supabase, item_id: str) -> dict:
    """Tira o item da fila numa gravação só do banco: quem chega depois leva 409."""
    linhas = supabase.table(TABELA).delete().eq("id", item_id).execute().data or []
    if not linhas:
        raise DepoimentoRecusadoError(409, JA_SAIU)
    return linhas[0]


def _devolver(supabase, item: dict) -> None:
    supabase.table(TABELA).insert(item).execute()


def _abrir(supabase, caminho: str | None) -> bytes | None:
    if not caminho:
        return None
    cifrado = storage.download_file(supabase, BUCKET, caminho)
    if cifrado is None:
        raise DepoimentoRecusadoError(503, "A gravação não pôde ser aberta agora. Tente de novo.")
    return cifra.decifrar_arquivo(cifrado)


def _caminhos(item: dict) -> list[str]:
    return [c for c in (item.get("transcricao_path"), item.get("audio_path")) if c]


def puxar_para_o_depoimento(supabase, aberto: CasoAberto, depoimento_id: str, item_id: str) -> None:
    """Leva a gravação ao depoimento em aberto deste caso, como a chegada pelo
    código: os arquivos como "Fireflies (sistema)", a marca da plataforma de
    gravação com a hora em que o app apagou e a tarefa de quem conduz."""
    caso = aberto.caso
    depoimento = depoimentos_do_caso._depoimento(supabase, caso["id"], depoimento_id)
    depoimentos_do_caso._exigir_aberto(caso, depoimento)
    if depoimento.get("sem_gravacao_em"):
        raise DepoimentoRecusadoError(409, "Este depoimento foi registrado sem gravação.")
    item = _tomar(supabase, item_id)
    try:
        transcricao, audio = _abrir(supabase, item.get("transcricao_path")), _abrir(supabase, item.get("audio_path"))
        antes = avisos.tarefas_antes(supabase, caso["id"])
        trilha.registrar(supabase, caso["id"], aberto.autor_id, PUXOU, "puxou uma gravação da fila do Comitê")
        depoimentos_do_caso.anexar_do_fireflies(supabase, depoimento["id"], transcricao=transcricao, audio=audio)
    except Exception:
        _devolver(supabase, item)
        raise
    if audio and item.get("apagada_no_fireflies_em"):
        depoimentos_do_caso.marcar_gravacao_apagada(supabase, depoimento["id"], item["apagada_no_fireflies_em"])
    avisos.avisar_tarefas_novas(supabase, caso["id"], antes)
    _tirar_do_bucket(supabase, _caminhos(item))


def _marcar_reuniao_apagada(supabase, aberto: CasoAberto, quando: str) -> None:
    """O app marca "Apaguei a gravação de áudio da plataforma de gravação" na
    reunião, com a hora em que apagou no Fireflies (ADR 0115, decisão 6)."""
    caso_id = aberto.caso["id"]
    if any(m["item"] == "gravacao_apagada" for m in ata._marcas(supabase, caso_id)):
        return
    trilha.registrar(
        supabase,
        caso_id,
        None,
        depoimentos_do_caso.FIREFLIES_APAGOU,
        f"declarou: {ata.DECLARACOES['gravacao_apagada']}",
    )
    try:
        supabase.table(ata.CONFERENCIA).insert(
            {"caso_id": caso_id, "item": "gravacao_apagada", "marcado_por": aberto.autor_id, "marcado_em": quando}
        ).execute()
    except APIError as erro:
        if getattr(erro, "code", None) != "23505":
            raise


def puxar_para_a_reuniao(supabase, aberto: CasoAberto, item_id: str) -> None:
    """Leva o texto da gravação à reunião do Comitê em aberto deste caso. O
    áudio da reunião não entra no app (ADR 0115, decisão 4): sai com o item."""
    ata._exigir_reuniao_aberta(aberto)
    linhas = supabase.table(TABELA).select("id, transcricao_path").eq("id", item_id).limit(1).execute().data or []
    if not linhas:
        raise DepoimentoRecusadoError(409, JA_SAIU)
    if not linhas[0].get("transcricao_path"):
        raise DepoimentoRecusadoError(409, "Esta gravação chegou sem texto: a reunião recebe só a transcrição.")
    item = _tomar(supabase, item_id)
    try:
        texto = _abrir(supabase, item["transcricao_path"]) or b""
        trilha.registrar(supabase, aberto.caso["id"], aberto.autor_id, PUXOU, "puxou uma gravação da fila do Comitê")
        ata.anexar_transcricao_da_reuniao(supabase, aberto, "transcricao.txt", texto)
    except Exception:
        _devolver(supabase, item)
        raise
    if item.get("apagada_no_fireflies_em"):
        _marcar_reuniao_apagada(supabase, aberto, item["apagada_no_fireflies_em"])
    _tirar_do_bucket(supabase, _caminhos(item))


# ── Expiração e aviso ───────────────────────────────────────────────────────


def expirar(supabase) -> int:
    """Apaga a gravação que ninguém puxou em 15 dias, texto e áudio. Devolve
    quantas saíram."""
    vencidos = supabase.table(TABELA).delete().lte("expira_em", relogio.agora().isoformat()).execute().data or []
    for item in vencidos:
        _tirar_do_bucket(supabase, _caminhos(item))
        logger.info("[Fireflies] meeting_id=%s estado=apagada da fila do Comitê", item.get("meeting_id"))
    return len(vencidos)


def aviso_da_minha_vez(supabase, casos: list[dict]) -> str | None:
    """Do sétimo dia na fila em diante, MINHA VEZ avisa quem vê a fila. O aviso
    diz só quantas são, nunca de quem."""
    limite = relogio.agora() + dt.timedelta(days=DIAS_NA_FILA - DIA_DO_AVISO)
    velhos = supabase.table(TABELA).select("id").lte("expira_em", limite.isoformat()).execute().data or []
    if not velhos or not destinos(supabase, casos):
        return None
    quantas = len(velhos)
    if quantas == 1:
        return (
            f"1 gravação espera na fila do Comitê há {DIA_DO_AVISO} dias ou mais. "
            f"Puxe para um depoimento ou uma reunião: com {DIAS_NA_FILA} dias ela é apagada."
        )
    return (
        f"{quantas} gravações esperam na fila do Comitê há {DIA_DO_AVISO} dias ou mais. "
        f"Puxe cada uma para um depoimento ou uma reunião: com {DIAS_NA_FILA} dias elas são apagadas."
    )


# ── BUSCAR NA FILA: a fila Transcrições sem destino, das Reuniões ───────────


def _depoimento_que_recebe(supabase, aberto: CasoAberto, depoimento_id: str) -> dict:
    caso = aberto.caso
    depoimento = depoimentos_do_caso._depoimento(supabase, caso["id"], depoimento_id)
    depoimentos_do_caso._exigir_aberto(caso, depoimento)
    if depoimento.get("sem_gravacao_em"):
        raise DepoimentoRecusadoError(409, "Este depoimento foi registrado sem gravação.")
    return depoimento


def fila_das_reunioes(supabase, aberto: CasoAberto, depoimento_id: str) -> list[dict]:
    """A fila Transcrições sem destino para o cartão do depoimento: data, hora
    e duração. Nunca o título nem o texto."""
    _depoimento_que_recebe(supabase, aberto, depoimento_id)
    linhas = (
        supabase.table(gravacoes_do_fireflies.TABELA)
        .select("id, data, hora, duracao_minutos")
        .eq("estado", gravacoes_do_fireflies.NA_FILA)
        .order("data", desc=True)
        .execute()
        .data
        or []
    )
    return [{campo: linha.get(campo) for campo in ("id", "data", "hora", "duracao_minutos")} for linha in linhas]


def buscar_na_fila_das_reunioes(supabase, aberto: CasoAberto, depoimento_id: str, id_recibo: int) -> None:
    """Puxa a Transcrição da fila das Reuniões para o depoimento. Aquela fila não
    guarda áudio: o item do áudio fica "Não se aplica", com o motivo "A gravação
    chegou sem código." O recibo sai de "na fila" numa gravação condicional do
    banco, e quem chega depois leva 409."""
    caso = aberto.caso
    depoimento = _depoimento_que_recebe(supabase, aberto, depoimento_id)
    tabela = gravacoes_do_fireflies.TABELA
    tomados = (
        supabase.table(tabela)
        .update({"estado": gravacoes_do_fireflies.RECEBIDA})
        .eq("id", id_recibo)
        .eq("estado", gravacoes_do_fireflies.NA_FILA)
        .execute()
        .data
        or []
    )
    if not tomados:
        raise DepoimentoRecusadoError(409, JA_SAIU)
    recibo = tomados[0]
    texto = (recibo.get("texto") or "").encode("utf-8")
    try:
        antes = avisos.tarefas_antes(supabase, caso["id"])
        trilha.registrar(supabase, caso["id"], aberto.autor_id, PUXOU, "puxou uma transcrição da fila das Reuniões")
        depoimentos_do_caso.anexar_do_fireflies(supabase, depoimento["id"], transcricao=texto or None, audio=None)
        depoimentos_do_caso._mudar(supabase, depoimento, {"audio_sem_codigo_em": relogio.agora().isoformat()})
    except Exception:
        supabase.table(tabela).update({"estado": gravacoes_do_fireflies.NA_FILA}).eq("id", id_recibo).execute()
        raise
    supabase.table(tabela).update(
        {
            "estado": gravacoes_do_fireflies.ENTREGUE,
            "texto": None,
            "titulo": None,
            "updated_at": relogio.agora().isoformat(),
        }
    ).eq("id", id_recibo).execute()
    logger.info("[Fireflies] recibo=%s estado=entregue ao depoimento", id_recibo)
    if recibo.get("apagada_no_fireflies_em"):
        depoimentos_do_caso.marcar_gravacao_apagada(supabase, depoimento["id"], recibo["apagada_no_fireflies_em"])
    avisos.avisar_tarefas_novas(supabase, caso["id"], antes)
