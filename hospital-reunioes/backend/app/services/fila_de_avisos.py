"""A Fila de avisos: o envio de e-mail com retentativa, sobre uma tabela de fila
(issue #2498, PRD #2491, ADR 0120).

Cada domínio guarda o aviso na própria tabela e só monta o e-mail; a Fila cuida
do resto, igual para todos:

- **Reivindicação:** antes de chamar o provedor, a linha passa de pendente para
  enviando por UPDATE condicional. A rodada que cruza com outra não acha linha
  para atualizar e desiste: o mesmo e-mail não sai duas vezes.
- **Envio:** pelo envio de e-mail público (`email_service.enviar_email`).
- **Retentativa:** a falha devolve a linha à fila com espera crescente (5 e 15
  minutos). Na terceira falha a linha vira falha e o admin técnico é avisado,
  por fora da fila.

O adaptador (`Tabela`) diz o nome da tabela, das colunas e dos estados: as
tabelas ficam como estão. O domínio que decide que a linha não deve sair
(`NaoSaiError`) a marca como falha sem nova tentativa e sem alerta.

A trava de cota da Resend (ADR 0117) não está aqui; se um dia entrar, é aqui.
"""

from __future__ import annotations

import logging
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from app.services.email_service import enviar_email
from app.services.paginacao import ler_tudo

logger = logging.getLogger(__name__)

# Três tentativas: depois disso o problema não é o pico de instabilidade que a
# espera resolve, e insistir só atrasa o alerta a quem pode consertar.
MAX_TENTATIVAS = 3
# Espera crescente entre tentativas, em minutos. O índice é a tentativa que
# acabou de falhar.
ESPERA_EM_MINUTOS = (5, 15, 45)


@dataclass(frozen=True)
class Tabela:
    """O adaptador: onde a Fila lê e grava numa tabela de fila."""

    nome: str
    campos: str
    pendente: str
    enviando: str
    enviado: str
    falhou: str
    rotulo: str
    recusa: str
    situacao: str = "situacao"
    erro: str = "erro"
    enviado_em: str = "enviado_em"
    tentativas: str = "tentativas"
    enviar_a_partir_de: str = "enviar_a_partir_de"
    ordem: str = "id"


@dataclass(frozen=True)
class Email:
    """O que o domínio monta para uma linha. `depois_de_aceito` roda só quando
    o provedor aceita (o link de uso único que passa a valer, por exemplo)."""

    para: str
    assunto: str
    html: str
    texto: str
    depois_de_aceito: Callable[[], None] | None = None
    # Endereço de gente de fora do hospital (o manifestante): não entra no log.
    endereco_fora_do_log: bool = False


class NaoSaiError(Exception):
    """O domínio decidiu que a linha não sai: vira falha com o motivo, sem
    nova tentativa e sem alerta."""

    def __init__(self, motivo: str):
        super().__init__(motivo)
        self.motivo = motivo


Montar = Callable[[dict], Email]
Alerta = Callable[[dict, str], tuple[str, str]]


def _utc(momento: datetime) -> str:
    return momento.astimezone(UTC).isoformat()


def proxima_tentativa(agora: datetime, tentativas: int) -> datetime | None:
    """Quando tentar de novo depois de `tentativas` falhas. None quando o
    limite acabou e a linha vira alerta ao admin técnico."""
    if tentativas >= MAX_TENTATIVAS:
        return None
    return agora + timedelta(minutes=ESPERA_EM_MINUTOS[min(tentativas - 1, len(ESPERA_EM_MINUTOS) - 1)])


def reivindicar(supabase, tabela: Tabela, linha_id: str) -> bool:
    """Toma a linha para si: só uma rodada passa de pendente para enviando.
    O banco que cai aqui deixa a linha pendente, e o job a leva depois."""
    try:
        resposta = (
            supabase.table(tabela.nome)
            .update({tabela.situacao: tabela.enviando})
            .eq("id", linha_id)
            .eq(tabela.situacao, tabela.pendente)
            .execute()
        )
    except Exception as falha:  # noqa: BLE001
        logger.error("[%s] Falha ao reivindicar o registro %s: %s", tabela.rotulo, linha_id, type(falha).__name__)
        return False
    return bool(resposta.data)


def _gravar(supabase, tabela: Tabela, linha_id: str, mudanca: dict[str, Any]) -> bool:
    """Grava o desfecho. A gravação que cai deixa a linha em enviando, de
    propósito: devolvê-la à fila mandaria de novo um e-mail que pode ter saído.
    Fica para o reenvio manual."""
    try:
        supabase.table(tabela.nome).update(mudanca).eq("id", linha_id).execute()
        return True
    except Exception as falha:  # noqa: BLE001
        logger.error(
            "[%s] O registro %s ficou em %s: o desfecho não foi gravado (%s)",
            tabela.rotulo,
            linha_id,
            tabela.enviando,
            type(falha).__name__,
        )
        return False


def _avisar_o_admin(supabase, assunto: str, texto: str) -> None:
    # Lido na hora: o aviso aos super admins mora na Ouvidoria, que também
    # vai despachar pela Fila.
    from app.services import ouvidoria_notificacoes

    ouvidoria_notificacoes.avisar_admins_tecnicos(supabase, assunto, texto)


def despachar(supabase, tabela: Tabela, linha: dict, agora: datetime, *, montar: Montar, alerta: Alerta) -> str | None:
    """Tenta entregar uma linha da fila: o estado de enviado, o de falhou (a
    tentativa não deu certo) ou None (outra rodada já a levou)."""
    if not reivindicar(supabase, tabela, linha["id"]):
        return None
    tentativas = (linha.get(tabela.tentativas) or 0) + 1
    try:
        email = montar(linha)
        if email.endereco_fora_do_log:
            aceito = enviar_email(email.para, email.assunto, email.html, email.texto, endereco_fora_do_log=True)
        else:
            aceito = enviar_email(email.para, email.assunto, email.html, email.texto)
        erro = None if aceito else tabela.recusa
        if erro is None and email.depois_de_aceito:
            email.depois_de_aceito()
    except NaoSaiError as recusa:
        _gravar(
            supabase,
            tabela,
            linha["id"],
            {tabela.situacao: tabela.falhou, tabela.erro: recusa.motivo, tabela.tentativas: tentativas},
        )
        return tabela.falhou
    except Exception as falha:  # noqa: BLE001 (a falha devolve a linha à fila)
        erro = f"Falha no envio: {type(falha).__name__}"

    if erro is None:
        _gravar(
            supabase,
            tabela,
            linha["id"],
            {tabela.situacao: tabela.enviado, tabela.enviado_em: _utc(agora), tabela.tentativas: tentativas},
        )
        return tabela.enviado

    proxima = proxima_tentativa(agora, tentativas)
    mudanca: dict[str, Any] = {
        tabela.tentativas: tentativas,
        tabela.erro: erro,
        tabela.situacao: tabela.falhou if proxima is None else tabela.pendente,
    }
    if proxima is not None:
        mudanca[tabela.enviar_a_partir_de] = _utc(proxima)
    _gravar(supabase, tabela, linha["id"], mudanca)
    logger.warning("[%s] Registro %s não saiu: %s", tabela.rotulo, linha["id"], erro)
    if proxima is None:
        assunto, texto = alerta(linha, erro)
        _avisar_o_admin(supabase, assunto, texto)
    return tabela.falhou


def despachar_se_puder(
    supabase, tabela: Tabela, linha: dict | None, agora: datetime, *, montar: Montar, alerta: Alerta
) -> str | None:
    """Entrega já, quando a hora da linha chegou. Fora dela, None, e o job leva."""
    if not linha:
        return None
    quando = linha.get(tabela.enviar_a_partir_de)
    if quando and datetime.fromisoformat(str(quando)) > agora:
        return None
    return despachar(supabase, tabela, linha, agora, montar=montar, alerta=alerta)


def despachar_pendentes(
    supabase,
    tabela: Tabela,
    agora: datetime,
    *,
    montar: Montar,
    alerta: Alerta,
    so_o_que_vale: Callable[[list[dict]], Iterable[dict]] | None = None,
) -> dict[str, int]:
    """O job: entrega o que já pode sair. `so_o_que_vale` deixa o domínio
    tirar da rodada a linha que deixou de valer antes do envio."""
    linhas = ler_tudo(
        lambda: (
            supabase.table(tabela.nome)
            .select(tabela.campos)
            .eq(tabela.situacao, tabela.pendente)
            .lte(tabela.enviar_a_partir_de, _utc(agora))
            .order(tabela.ordem)
        ),
        rotulo=f"fila {tabela.rotulo}",
    )
    if so_o_que_vale is not None:
        linhas = list(so_o_que_vale(linhas))
    resultado = {"enviados": 0, "falhas": 0}
    for linha in linhas:
        try:
            desfecho = despachar(supabase, tabela, linha, agora, montar=montar, alerta=alerta)
        except Exception as falha:  # noqa: BLE001 (uma linha que falha não para as outras)
            logger.error(
                "[%s] Registro %s falhou no despacho: %s", tabela.rotulo, linha.get("id"), type(falha).__name__
            )
            desfecho = tabela.falhou
        if desfecho == tabela.enviado:
            resultado["enviados"] += 1
        elif desfecho == tabela.falhou:
            resultado["falhas"] += 1
    return resultado
