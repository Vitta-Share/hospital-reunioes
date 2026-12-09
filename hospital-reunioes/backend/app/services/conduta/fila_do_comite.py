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
from app.services.conduta import cifra, trilha
from app.services.conduta import depoimentos as depoimentos_do_caso
from app.services.conduta.gravacao_do_fireflies import _UM_DE_CADA_VEZ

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
