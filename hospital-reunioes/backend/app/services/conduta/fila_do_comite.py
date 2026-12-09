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
