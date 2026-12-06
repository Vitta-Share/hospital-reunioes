"""Cobrança de prazo rompido da Ouvidoria (issue #327, ADR 0034 decisão 7).

O degrau do vencimento: um job periódico varre os casos aguardando área, acha
os prazos vencidos pelo motor de prazos e cobra titular e substituto do setor.
A escada completa de escalonamento (véspera, gestor, Diretoria) é do PRD #318.

A ordem dos passos protege o caso de ficar sem cobrança para sempre: os
destinatários são carregados ANTES do carimbo (setor sem ninguém vigente não é
carimbado e a rodada seguinte tenta de novo), e um carimbo cuja notificação não
gravou é desfeito. O carimbo `prazo_rompido_em` continua sendo a garantia de
cobrança única entre rodadas concorrentes.

Quem chama é o scheduler (app/cron/scheduler.py), que carrega o relógio e os
feriados; aqui vive a lógica, testável com um Supabase falso.
"""

from __future__ import annotations

import datetime as dt
import logging

from app.services.ouvidoria_notificacoes import (
    GATILHO_ALERTA_CADASTRO_SETOR,
    GATILHO_PRAZO_ROMPIDO,
    despachar_agora_se_puder,
    ler_diretoria_executiva,
    quando_enviar,
    registrar,
)
from app.services.ouvidoria_prazos import FUSO, esta_vencido
from app.services.ouvidoria_responsaveis import (
    CADEIA_DE_COBRANCA,
    CADEIA_DO_GESTOR,
    Destinatario,
    destinatarios_nos_papeis,
)

logger = logging.getLogger(__name__)

AGUARDANDO_AREA = "aguardando_area"

# Teto de casos cobrados por rodada. Espalha o estouro acumulado (o primeiro
# tick depois do deploy acharia todo o histórico vencido de uma vez) em lotes
# que o provedor de email aguenta; o job roda de novo em 10 minutos.
LOTE_POR_RODADA = 25

# Quantos casos a varredura lê. Maior que o lote de cobrança de propósito: caso
# de setor sem responsável vigente não é carimbado, volta na consulta a cada
# rodada e, por ser o mais antigo, vem sempre primeiro. Sem essa folga ele
# consumiria a cota e o caso cobrável ficaria preso atrás dele para sempre.
LEITURA_POR_RODADA = 200

# O que o job precisa do caso para decidir e cobrar. O conteúdo do email sai
# depois, pela projeção fechada do módulo de notificações.
# `escalonado_gestor_em` entra pela transição da ADR 0121: caso que o degrau
# antigo de +24h já levou ao gestor não recebe o gestor de novo aqui.
_CAMPOS_DA_COBRANCA = "id, protocolo, setor, gravidade, prazo_area_em, prazo_rompido_em, escalonado_gestor_em"
PAPEL_DIRETORIA = "diretoria_executiva"


def cobrar_prazos_rompidos(supabase, agora: dt.datetime, feriados: frozenset[dt.date]) -> int:
    """Varre os casos aguardando área e cobra os que têm prazo vencido.

    Devolve quantos casos foram cobrados nesta rodada."""
    try:
        result = (
            supabase.table("ouvidoria_protocolos")
            .select(_CAMPOS_DA_COBRANCA)
            .eq("status", AGUARDANDO_AREA)
            .is_("prazo_rompido_em", "null")
            # O vencimento é um instante persistido: comparar direto no banco
            # usa o índice parcial da 069 e o limit não deixa vencido de fora.
            .lte("prazo_area_em", agora.isoformat())
            .order("prazo_area_em")
            .limit(LEITURA_POR_RODADA)
            .execute()
        )
    except Exception:
        logger.error("[Ouvidoria] Falha ao ler os casos aguardando área para a cobrança")
        return 0

    cobrados = 0
    for caso in result.data or []:
        if cobrados >= LOTE_POR_RODADA:
            break
        bruto = caso.get("prazo_area_em")
        if not bruto:
            continue
        try:
            vencimento = dt.datetime.fromisoformat(str(bruto))
        except ValueError:
            # Um vencimento malformado não pode calar a cobrança dos demais.
            logger.error("[Ouvidoria] Caso %s com prazo_area_em ilegível: %r", caso.get("protocolo"), bruto)
            continue
        if not esta_vencido(vencimento, agora):
            continue
        if _cobrar_caso(supabase, caso, agora, feriados):
            cobrados += 1
    return cobrados


def _cobrar_caso(supabase, caso: dict, agora: dt.datetime, feriados: frozenset[dt.date]) -> bool:
    """Cobra um caso vencido: carimbo, notificações ao titular, ao substituto e
    ao gestor vigentes (ADR 0121), o alerta à Diretoria quando o setor não tem
    gestor, movimento na trilha e entrega do que a janela comercial permitir."""
    destinatarios = _carregar_destinatarios(supabase, caso, agora)
    if destinatarios is None:
        # Falha de leitura não é setor vazio: sem carimbo, a rodada seguinte
        # tenta de novo.
        return False
    if not destinatarios:
        # Setor sem ninguém vigente e sem Diretoria a alertar não é cobrável
        # hoje. Sem carimbo: quando alguém for cadastrado, a cobrança sai.
        logger.warning(
            "[Ouvidoria] Caso %s com prazo rompido e setor %s sem responsável vigente nem Diretoria",
            caso.get("protocolo"),
            caso.get("setor"),
        )
        return False

    if not _reivindicar_caso(supabase, caso["id"], agora):
        return False

    quando = quando_enviar(agora, caso.get("gravidade"), feriados)
    criadas = []
    for destinatario, gatilho in destinatarios:
        notificacao = registrar(
            supabase,
            manifestacao_id=caso["id"],
            gatilho=gatilho,
            destinatario_nome=destinatario.nome,
            destinatario_email=destinatario.email,
            papel_destinatario=destinatario.papel,
            enviar_a_partir_de=quando,
        )
        if notificacao:
            criadas.append(notificacao)

    if not criadas:
        # Nenhuma notificação gravou (ex.: schema de produção atrás do código).
        # Sem linha na fila não há cobrança nem botão de reenvio: devolve o
        # caso para a próxima rodada em vez de queimá-lo em silêncio.
        logger.error("[Ouvidoria] Caso %s: nenhuma notificação de prazo rompido gravou", caso.get("protocolo"))
        _devolver_caso(supabase, caso["id"], agora.isoformat())
        return False

    _registrar_movimento_de_prazo_rompido(
        supabase,
        caso,
        "Prazo de resposta da área rompido; cobrança registrada para os responsáveis vigentes do setor.",
    )
    for notificacao in criadas:
        despachar_agora_se_puder(supabase, notificacao, agora, feriados)
    return True


def _reivindicar_caso(supabase, manifestacao_id: str, agora: dt.datetime) -> bool:
    """Carimba `prazo_rompido_em` antes de cobrar. O update é condicional
    (`prazo_rompido_em IS NULL`): a segunda rodada do job, ou uma rodada
    concorrente, não acha caso para carimbar e não cobra de novo."""
    try:
        result = (
            supabase.table("ouvidoria_protocolos")
            .update({"prazo_rompido_em": agora.isoformat()})
            .eq("id", manifestacao_id)
            .eq("status", AGUARDANDO_AREA)
            .is_("prazo_rompido_em", "null")
            .execute()
        )
    except Exception:
        logger.error("[Ouvidoria] Falha ao carimbar o prazo rompido do caso %s", manifestacao_id)
        return False
    return bool(result.data)


def _devolver_caso(supabase, manifestacao_id: str, carimbo: str) -> None:
    """Desfaz o carimbo de um caso cuja cobrança não chegou a existir, para a
    próxima rodada tentar de novo.

    Só apaga o carimbo desta execução (`prazo_rompido_em = carimbo`), nunca o
    de outra rodada. Melhor esforço: se o update falhar, o rastro fica no log
    de erro que trouxe a execução até aqui."""
    try:
        (
            supabase.table("ouvidoria_protocolos")
            .update({"prazo_rompido_em": None})
            .eq("id", manifestacao_id)
            .eq("prazo_rompido_em", carimbo)
            .execute()
        )
    except Exception:
        logger.error("[Ouvidoria] Falha ao devolver o caso %s para a fila de cobrança", manifestacao_id)


def _registrar_movimento_de_prazo_rompido(supabase, caso: dict, observacao: str) -> None:
    """O fato entra na trilha do caso: o prazo da área rompeu. Não é transição
    de estado (o caso segue aguardando área), então o insert é direto, no molde
    do movimento de abertura. O carimbo `prazo_rompido_em` garante a vez única."""
    try:
        supabase.table("ouvidoria_movimentos").insert(
            {
                "manifestacao_id": caso["id"],
                "estado_anterior": AGUARDANDO_AREA,
                "estado_novo": AGUARDANDO_AREA,
                "autor_id": None,
                "autor_nome": "Sistema (cobrança de prazos)",
                "observacao": observacao,
            }
        ).execute()
    except Exception:
        logger.warning("Falha ao gravar o movimento de prazo rompido do caso %s", caso.get("id"))


def _carregar_destinatarios(
    supabase, caso: dict, agora: dt.datetime
) -> list[tuple[Destinatario, str]] | None:
    """Quem a cobrança do vencimento alcança, cada um com o gatilho do email.
    None significa que uma leitura falhou, que não é a mesma coisa que setor
    sem ninguém.

    Titular, substituto e gestor vigentes recebem a cobrança, um envio por
    email mesmo com papéis acumulados. Setor sem gestor vigente leva o alerta
    de cadastro à Diretoria Executiva aqui, no vencimento (ADR 0121).

    O caso que o degrau antigo de +24h úteis já carimbou (`escalonado_gestor_em`)
    não chama o gestor nem a Diretoria de novo: aquele degrau já falou com um
    dos dois, e a transição não pode mandar o mesmo aviso duas vezes."""
    setor = caso.get("setor") or ""
    try:
        result = (
            supabase.table("ouvidoria_setor_responsaveis")
            .select("setor, papel, nome, email, vigencia_inicio, vigencia_fim")
            .eq("setor", setor)
            .execute()
        )
    except Exception:
        logger.error("[Ouvidoria] Falha ao carregar os responsáveis do setor %s", setor)
        return None
    responsaveis = result.data or []
    hoje = agora.astimezone(FUSO).date()
    if caso.get("escalonado_gestor_em"):
        return [(d, GATILHO_PRAZO_ROMPIDO) for d in destinatarios_nos_papeis(responsaveis, hoje, CADEIA_DE_COBRANCA)]

    cobrados = destinatarios_nos_papeis(responsaveis, hoje, CADEIA_DE_COBRANCA + CADEIA_DO_GESTOR)
    destinatarios = [(d, GATILHO_PRAZO_ROMPIDO) for d in cobrados]
    # A pergunta é se o setor TEM gestor vigente, e não se ele sobrou na lista:
    # o gestor que também é o titular some da lista pela deduplicação e
    # continua sendo o gestor do setor.
    if destinatarios_nos_papeis(responsaveis, hoje, CADEIA_DO_GESTOR):
        return destinatarios

    diretoria = ler_diretoria_executiva(supabase)
    if diretoria is None:
        return None
    vistos = {d.email.lower() for d in cobrados}
    for diretor in diretoria:
        email = diretor["email"].strip()
        if email.lower() in vistos:
            continue
        vistos.add(email.lower())
        destinatarios.append(
            (
                Destinatario(
                    nome=diretor.get("nome_completo") or email,
                    email=email,
                    papel=PAPEL_DIRETORIA,
                    alerta_diretoria=False,
                ),
                GATILHO_ALERTA_CADASTRO_SETOR,
            )
        )
    return destinatarios
