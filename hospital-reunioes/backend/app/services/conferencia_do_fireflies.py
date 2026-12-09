"""A conferência periódica do Fireflies e a expiração da fila (issue #2600,
ADR 0114, decisões 9 a 11).

`conferir_gravacoes` roda a cada 15 minutos: lê as gravações das últimas 26 horas na API
e faz entrar pelo mesmo caminho do aviso (`gravacoes_do_fireflies.receber`) a
que não tem recibo, e tenta de novo o apagar pendente. O Fireflies aceita 10
apagamentos por minuto: cada rodada gasta no máximo 10, contando a gravação que
entra (que apaga ao chegar) e o apagar repetido. O que sobra fica para a
rodada seguinte. Sem `FIREFLIES_API_KEY`, não faz nada.

`expirar_fila` roda uma vez por dia: apaga o texto e o título dos recibos "na
fila" com 15 dias e manda no sino dos Facilitadores, sem e-mail, o aviso das
Transcrições que estão no sétimo dia da fila. O aviso só diz quantas são,
nunca o título nem o texto.

O log leva só o `meeting_id` e o estado (decisão 11).
"""

from __future__ import annotations

import datetime as dt
import logging

from app.services import acesso_a_dados, fireflies_client, gravacoes_do_fireflies, relogio

logger = logging.getLogger(__name__)

TABELA = gravacoes_do_fireflies.TABELA
APAGADA = "apagada"

JANELA = dt.timedelta(hours=26)
APAGAMENTOS_POR_RODADA = 10
DIA_DO_AVISO = 7

TITULO_DO_AVISO = "Transcrição na fila do Fireflies"


def _com_recibo(supabase, ids: list[str]) -> set[str]:
    if not ids:
        return set()
    linhas = acesso_a_dados.executar(supabase.table(TABELA).select("meeting_id").in_("meeting_id", ids))
    return {linha["meeting_id"] for linha in linhas or []}


def conferir_gravacoes(supabase) -> dict | None:
    """Uma rodada da conferência. Devolve quantas gravações entraram e quantos
    apagamentos pendentes foram tentados (None quando não fez nada)."""
    if not fireflies_client.configurado():
        return None
    try:
        gravacoes = fireflies_client.transcricoes(relogio.agora() - JANELA)
    except fireflies_client.FirefliesIndisponivel:
        logger.warning("[Fireflies] conferência sem resposta da API")
        return None

    ids = list(dict.fromkeys(str(g["id"]) for g in gravacoes if g.get("id")))
    com_recibo = _com_recibo(supabase, ids)
    cota = APAGAMENTOS_POR_RODADA
    entraram = 0
    for meeting_id in ids:
        if meeting_id in com_recibo:
            continue
        if cota <= 0:
            break
        cota -= 1
        entraram += 1
        try:
            gravacoes_do_fireflies.receber(supabase, meeting_id)
        except Exception as e:
            logger.error("[Fireflies] meeting_id=%s conferência falhou: %s", meeting_id, type(e).__name__)

    tentados = 0
    if cota > 0:
        pendentes = acesso_a_dados.executar(
            supabase.table(TABELA).select("meeting_id").eq("apagar_pendente", True).order("updated_at").limit(cota)
        )
        for linha in pendentes or []:
            tentados += 1
            gravacoes_do_fireflies._apagar_no_fireflies(supabase, linha["meeting_id"])
    return {"entraram": entraram, "apagar_tentado": tentados}


def _facilitadores(supabase) -> list[str]:
    """Quem conduz alguma Reunião viva e ainda entra no app."""
    reunioes = acesso_a_dados.executar(
        supabase.table("reunioes").select("facilitador_id").is_("deleted_at", "null").not_.is_("facilitador_id", "null")
    )
    ids = sorted({r["facilitador_id"] for r in reunioes or [] if r.get("facilitador_id")})
    if not ids:
        return []
    pessoas = acesso_a_dados.executar(supabase.table("participantes").select("id").in_("id", ids).eq("ativo", True))
    return sorted(p["id"] for p in pessoas or [])


def _mensagem_do_aviso(quantas: int) -> str:
    restam = gravacoes_do_fireflies.DIAS_NA_FILA - DIA_DO_AVISO
    if quantas == 1:
        return (
            f"1 Transcrição chegou do Fireflies há {DIA_DO_AVISO} dias sem Reunião. "
            f"Ligue-a a uma Reunião: em {restam} dias o texto é apagado."
        )
    return (
        f"{quantas} Transcrições chegaram do Fireflies há {DIA_DO_AVISO} dias sem Reunião. "
        f"Ligue cada uma a uma Reunião: em {restam} dias o texto é apagado."
    )


def expirar_fila(supabase) -> dict:
    """Apaga o texto da fila com 15 dias e avisa no sino, no sétimo dia, os
    Facilitadores. Roda uma vez por dia: a Transcrição que está entre 7 e 8
    dias na fila entra no aviso de um dia só."""
    agora = relogio.agora()
    apagadas = acesso_a_dados.executar(
        supabase.table(TABELA)
        .update({"estado": APAGADA, "texto": None, "titulo": None, "updated_at": agora.isoformat()})
        .eq("estado", gravacoes_do_fireflies.NA_FILA)
        .lte("expira_em", agora.isoformat())
    )
    for linha in apagadas or []:
        logger.info("[Fireflies] meeting_id=%s estado=%s", linha["meeting_id"], APAGADA)

    faltam = dt.timedelta(days=gravacoes_do_fireflies.DIAS_NA_FILA - DIA_DO_AVISO)
    no_setimo_dia = acesso_a_dados.executar(
        supabase.table(TABELA)
        .select("meeting_id")
        .eq("estado", gravacoes_do_fireflies.NA_FILA)
        .gt("expira_em", (agora + faltam - dt.timedelta(days=1)).isoformat())
        .lte("expira_em", (agora + faltam).isoformat())
    )
    quantas = len(no_setimo_dia or [])
    avisados: list[str] = []
    if quantas:
        avisados = _facilitadores(supabase)
        if avisados:
            mensagem = _mensagem_do_aviso(quantas)
            acesso_a_dados.executar(
                supabase.table("notificacoes").insert(
                    [
                        {
                            "destinatario_id": pessoa,
                            "tipo": "PRAZO_PROXIMO",
                            "titulo": TITULO_DO_AVISO,
                            "mensagem": mensagem,
                        }
                        for pessoa in avisados
                    ]
                )
            )
    return {"apagadas": len(apagadas or []), "no_setimo_dia": quantas, "avisados": len(avisados)}
