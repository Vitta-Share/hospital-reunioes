"""A gravação do Fireflies chega à Reunião pelo Código da gravação (issue #2598,
ADR 0114, decisões 2, 3 e 5 a 11).

`receber` é o segundo plano da rota `POST /api/webhooks/fireflies`:

1. grava o recibo do `meeting_id` (um só: o aviso repetido e o
   `reprocessed_at` param aqui, e a Ata não sai duas vezes);
2. lê título, data, duração e frases na API do Fireflies;
3. código C no título: a gravação é do Comitê de Conduta e nunca passa pelo
   Pipeline das Reuniões; o recibo fica sem título nem texto. Com a chave
   `FIREFLIES_COMITE_LIGADO` e o código de um depoimento em aberto, o áudio e
   a transcrição vão cifrados ao cartão (issue #2603, ADR 0115), e com o
   código de uma reunião do Comitê em aberto só o texto vai cifrado à etapa
   Voto (issue #2604); senão, o recibo fica "do Comitê, sem destino";
4. casa com a Reunião quando o código existe, a letra é a do módulo (R nas
   Reuniões, N no Núcleo), a Reunião está agendada, a data é a mesma no fuso
   de São Paulo e a Reunião ainda não tem Transcrição;
5. casou: grava a Transcrição na Reunião, apaga no Fireflies e só então gera a
   Ata pelo Pipeline das Reuniões (o mesmo do anexo manual; a Reunião do
   Núcleo segue o caminho da Ata do Núcleo lá dentro). Com a Ata pronta,
   quem conduz recebe o e-mail; o aviso no Início é a Ata em validação;
6. não casou: o texto, a data, a hora, a duração e o título ficam no recibo,
   "na fila", por 15 dias, e a gravação sai do Fireflies.

Apagar que falha deixa o recibo com o apagar pendente (decisão 9). O log leva
só o `meeting_id` e o estado, nunca o título nem o texto (decisão 11).
"""

from __future__ import annotations

import datetime as dt
import logging
import re

from app.config import settings
from app.services import acesso_a_dados, codigo_da_gravacao, fireflies_client, relogio, storage

logger = logging.getLogger(__name__)

TABELA = "gravacoes_do_fireflies"

RECEBIDA = "recebida"
ENTREGUE = "entregue"
NA_FILA = "na_fila"
DO_COMITE = "do_comite"
FALHOU = "falhou"

DIAS_NA_FILA = 15

# O status da Ata que espera quem conduz: a validação ou a resolução dos
# participantes que a IA não reconheceu.
_ATA_PRONTA_PARA_REVISAO = ("AGUARDANDO_VALIDACAO", "AGUARDANDO_RESOLUCAO")

# Qualquer coisa com cara de código C, mesmo com o último número errado: na
# dúvida, a gravação é tratada como do Comitê e nada do conteúdo fica guardado.
_PARECE_DO_COMITE = re.compile(r"(?<![0-9A-Za-zÀ-ÿ])[Cc][\s-]?\d{5}(?!\d)")


def _registrar(meeting_id: str, estado: str) -> None:
    logger.info("[Fireflies] meeting_id=%s estado=%s", meeting_id, estado)


def _atualizar_recibo(supabase, meeting_id: str, campos: dict) -> None:
    campos = {**campos, "updated_at": relogio.agora().isoformat()}
    acesso_a_dados.executar(supabase.table(TABELA).update(campos).eq("meeting_id", meeting_id))


def montar_transcricao(frases: list[dict] | None) -> str:
    """Uma frase por linha, com o nome de quem fala, como o anexo manual."""
    linhas = []
    for frase in frases or []:
        texto = " ".join(str(frase.get("text") or "").split())
        if not texto:
            continue
        nome = " ".join(str(frase.get("speaker_name") or "").split())
        linhas.append(f"{nome}: {texto}" if nome else texto)
    return "".join(f"{linha}\n" for linha in linhas)


def _inicio(data_ms) -> dt.datetime | None:
    """O começo da gravação no fuso de São Paulo (o Fireflies manda em ms)."""
    try:
        return dt.datetime.fromtimestamp(float(data_ms) / 1000, tz=relogio.FUSO)
    except (TypeError, ValueError, OverflowError, OSError):
        return None


def _reuniao_que_casa(supabase, codigo: str | None, inicio: dt.datetime | None) -> dict | None:
    if not codigo or inicio is None:
        return None
    linhas = acesso_a_dados.executar(
        supabase.table("reunioes")
        .select("id_reuniao, data, tipo, status_ata, colegiado_id, url_transcricao")
        .eq("codigo_gravacao", codigo)
        .is_("deleted_at", "null")
    )
    if not linhas:
        return None
    reuniao = linhas[0]
    letra_do_modulo = "N" if reuniao.get("colegiado_id") else "R"
    if codigo[0] != letra_do_modulo:
        return None
    if reuniao.get("status_ata") != "PROGRAMADA" or reuniao.get("url_transcricao"):
        return None
    if str(reuniao.get("data") or "")[:10] != inicio.date().isoformat():
        return None
    return reuniao


def _apagar_no_fireflies(supabase, meeting_id: str) -> str | None:
    """Apaga no Fireflies e devolve a hora do recibo, ou None se falhou."""
    try:
        fireflies_client.apagar(meeting_id)
    except fireflies_client.FirefliesIndisponivel:
        _atualizar_recibo(supabase, meeting_id, {"apagar_pendente": True})
        _registrar(meeting_id, "apagar_pendente")
        return None
    apagada_em = relogio.agora().isoformat()
    _atualizar_recibo(supabase, meeting_id, {"apagar_pendente": False, "apagada_no_fireflies_em": apagada_em})
    return apagada_em


def _sem_destino_no_comite(supabase, meeting_id: str, gravacao: dict) -> str:
    """A gravação vai para a fila Gravações do Comitê sem destino (issue
    #2608, ADR 0115, decisão 8): texto e áudio cifrados no Canal, nunca no
    recibo."""
    from app.services.conduta import fila_do_comite

    _atualizar_recibo(supabase, meeting_id, {"estado": DO_COMITE})
    try:
        fila_do_comite.guardar_sem_destino(supabase, meeting_id, gravacao)
    except Exception:
        _atualizar_recibo(supabase, meeting_id, {"estado": FALHOU})
        _registrar(meeting_id, FALHOU)
        return FALHOU
    _registrar(meeting_id, DO_COMITE)
    return DO_COMITE


def _do_comite(supabase, meeting_id: str, gravacao: dict) -> str:
    """A gravação com código C (ADR 0115, decisões 11 a 15). Nunca passa pelo
    Pipeline das Reuniões e o recibo nunca guarda título nem texto. Com a
    chave ligada e o código de um depoimento em aberto, o áudio e a
    transcrição vão cifrados ao cartão; senão, o recibo fica "do Comitê, sem
    destino", sem baixar nada."""
    if not settings.fireflies_comite_ligado:
        return _sem_destino_no_comite(supabase, meeting_id, gravacao)
    from app.services.conduta import avisos, depoimentos, gravacao_do_fireflies

    codigo = codigo_da_gravacao.ler_do_titulo(gravacao.get("title"))
    destino = depoimentos.destino_do_codigo(supabase, codigo) if codigo else None
    if not destino:
        return _sem_destino_no_comite(supabase, meeting_id, gravacao)
    if destino["tipo"] == "reuniao":
        return _na_reuniao_do_comite(supabase, meeting_id, destino["caso_id"], gravacao)

    antes = avisos.tarefas_antes(supabase, destino["caso_id"])
    try:
        _caso_id, com_audio = gravacao_do_fireflies.guardar(
            supabase, meeting_id, destino["depoimento_id"], montar_transcricao(gravacao.get("sentences"))
        )
    except Exception:
        _atualizar_recibo(supabase, meeting_id, {"estado": FALHOU})
        _registrar(meeting_id, FALHOU)
        return FALHOU
    _atualizar_recibo(supabase, meeting_id, {"estado": ENTREGUE})
    _registrar(meeting_id, ENTREGUE)
    # Sem o áudio (acima de 300 MB), a gravação fica no Fireflies até quem
    # conduz anexar à mão (decisão 12).
    if com_audio:
        apagada_em = _apagar_no_fireflies(supabase, meeting_id)
        if apagada_em:
            depoimentos.marcar_gravacao_apagada(supabase, destino["depoimento_id"], apagada_em)
    avisos.avisar_tarefas_novas(supabase, destino["caso_id"], antes)
    return ENTREGUE


def _na_reuniao_do_comite(supabase, meeting_id: str, caso_id: str, gravacao: dict) -> str:
    """Da reunião do Comitê entra só o texto, cifrado, na etapa Voto (issue
    #2604, ADR 0115, decisões 4 a 6): o áudio nunca é pedido, a gravação sai
    do Fireflies e nada nasce sozinho (a ata continua no GERAR ATA)."""
    from app.services.conduta import ata, avisos

    antes = avisos.tarefas_antes(supabase, caso_id)
    try:
        ata.anexar_do_fireflies(supabase, caso_id, montar_transcricao(gravacao.get("sentences")))
    except Exception:
        _atualizar_recibo(supabase, meeting_id, {"estado": FALHOU})
        _registrar(meeting_id, FALHOU)
        return FALHOU
    _atualizar_recibo(supabase, meeting_id, {"estado": ENTREGUE})
    _registrar(meeting_id, ENTREGUE)
    apagada_em = _apagar_no_fireflies(supabase, meeting_id)
    if apagada_em:
        ata.marcar_gravacao_apagada(supabase, caso_id, apagada_em)
    avisos.avisar_tarefas_novas(supabase, caso_id, antes)
    return ENTREGUE


def _gravar_na_reuniao(supabase, reuniao: dict, texto: str) -> bool:
    """Toma a Reunião (agendada e sem Transcrição, na mesma gravação do banco)
    e guarda o texto. False quando outra gravação chegou antes."""
    id_reuniao = reuniao["id_reuniao"]
    tomada = acesso_a_dados.executar(
        supabase.table("reunioes")
        .update({"status_ata": "PROCESSANDO"})
        .eq("id_reuniao", id_reuniao)
        .eq("status_ata", "PROGRAMADA")
        .is_("url_transcricao", "null")
    )
    if not tomada:
        return False
    url = storage.upload_file(
        supabase,
        bucket=settings.supabase_storage_bucket_transcricoes,
        path=f"{id_reuniao}/transcricao.txt",
        content=texto.encode("utf-8"),
        content_type="text/plain",
    )
    if not url:
        acesso_a_dados.executar(
            supabase.table("reunioes").update({"status_ata": "PROGRAMADA"}).eq("id_reuniao", id_reuniao)
        )
        raise RuntimeError("upload da Transcrição falhou")
    acesso_a_dados.executar(supabase.table("reunioes").update({"url_transcricao": url}).eq("id_reuniao", id_reuniao))
    return True


def _para_a_fila(supabase, meeting_id: str, gravacao: dict, texto: str, inicio: dt.datetime | None) -> str:
    _atualizar_recibo(
        supabase,
        meeting_id,
        {
            "estado": NA_FILA,
            "titulo": gravacao.get("title") or "",
            "texto": texto,
            "data": inicio.date().isoformat() if inicio else None,
            "hora": inicio.strftime("%H:%M:%S") if inicio else None,
            "duracao_minutos": gravacao.get("duration"),
            "expira_em": (relogio.agora() + dt.timedelta(days=DIAS_NA_FILA)).isoformat(),
        },
    )
    _registrar(meeting_id, NA_FILA)
    _apagar_no_fireflies(supabase, meeting_id)
    return NA_FILA


def _avisar_quem_conduz(supabase, id_reuniao: str) -> None:
    from app.services import reuniao_email_service

    linhas = acesso_a_dados.executar(supabase.table("reunioes").select("status_ata").eq("id_reuniao", id_reuniao))
    if not linhas or linhas[0].get("status_ata") not in _ATA_PRONTA_PARA_REVISAO:
        return
    reuniao_email_service.enviar_ata_pronta_para_revisao(supabase, id_reuniao)


def receber(supabase, meeting_id: str) -> str | None:
    """Processa o aviso `meeting.transcribed` de uma gravação e devolve o
    estado em que o recibo ficou (None quando não fez nada)."""
    if not fireflies_client.configurado():
        _registrar(meeting_id, "sem_chave_da_api")
        return None
    try:
        acesso_a_dados.executar(
            supabase.table(TABELA).insert({"meeting_id": meeting_id, "estado": RECEBIDA, "apagar_pendente": False})
        )
    except acesso_a_dados.Conflito:
        _registrar(meeting_id, "repetida")
        return None

    try:
        gravacao = fireflies_client.transcricao(meeting_id)
    except fireflies_client.FirefliesIndisponivel:
        _atualizar_recibo(supabase, meeting_id, {"estado": FALHOU})
        _registrar(meeting_id, FALHOU)
        return FALHOU

    titulo = gravacao.get("title") or ""
    if _PARECE_DO_COMITE.search(titulo):
        return _do_comite(supabase, meeting_id, gravacao)

    texto = montar_transcricao(gravacao.get("sentences"))
    inicio = _inicio(gravacao.get("date"))
    reuniao = _reuniao_que_casa(supabase, codigo_da_gravacao.ler_do_titulo(titulo), inicio)
    if reuniao is None or not texto:
        return _para_a_fila(supabase, meeting_id, gravacao, texto, inicio)

    try:
        tomada = _gravar_na_reuniao(supabase, reuniao, texto)
    except Exception:
        _atualizar_recibo(supabase, meeting_id, {"estado": FALHOU})
        _registrar(meeting_id, FALHOU)
        return FALHOU
    if not tomada:
        # Outra gravação chegou antes à mesma Reunião: esta é a segunda.
        return _para_a_fila(supabase, meeting_id, gravacao, texto, inicio)

    id_reuniao = reuniao["id_reuniao"]
    _atualizar_recibo(supabase, meeting_id, {"estado": ENTREGUE, "id_reuniao": id_reuniao})
    _registrar(meeting_id, ENTREGUE)
    _apagar_no_fireflies(supabase, meeting_id)

    from app.pipeline import orchestrator

    orchestrator.run_pipeline(
        supabase, id_reuniao, texto.encode("utf-8"), texto, ".txt", reuniao.get("tipo") or "Gerencial"
    )
    _avisar_quem_conduz(supabase, id_reuniao)
    return ENTREGUE
