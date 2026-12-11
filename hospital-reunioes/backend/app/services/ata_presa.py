"""A Reunião presa em PROCESSANDO vira ERRO.

A geração da Ata roda como BackgroundTask no próprio processo do backend
(`anexar-transcricao`, `upload-transcricao`, `reprocessar`, correção). Se o app
reinicia no meio, num deploy por exemplo, nenhum `except` roda: a Reunião fica
em PROCESSANDO para sempre, e nesse estado a tela não tem botão nenhum.

A varredura passa para ERRO a Reunião em PROCESSANDO sem mudança há mais de
`PRAZO_DA_GERACAO`. No ERRO a tela mostra "Gerar a ata de novo", que relê a
transcrição do Storage, e "Trocar transcrição". É o mesmo remédio que Contas
médicas já tem para a conta presa (`contas_medicas.processamento.devolver_presas`).
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)

# Uma chamada à IA espera até 10 minutos e o cliente tenta de novo duas vezes;
# com o PDF e o e-mail, 60 minutos não cortam geração viva. A conta de Contas
# médicas usa o mesmo prazo.
PRAZO_DA_GERACAO = timedelta(minutes=60)

MOTIVO = "A geração da Ata não terminou: o app reiniciou ou travou no meio. Gere a ata de novo."


def destravar_presas(supabase, agora: datetime) -> list[str]:
    """Passa para ERRO as Reuniões em PROCESSANDO com `updated_at` mais velho
    que o prazo. Devolve os ids mexidos.

    O `updated_at` vem do trigger da tabela: toda escrita do pipeline o renova.
    O update repete os dois filtros, para não pegar a Reunião que voltou a andar
    entre a leitura e a escrita. A Ata que já existia (reprocessamento ou
    correção) fica como estava; só a Reunião sem Ata ganha o motivo, que a tela
    do ERRO mostra.
    """
    corte = (agora - PRAZO_DA_GERACAO).isoformat()
    presas = (
        supabase.table("reunioes")
        .select("id_reuniao, json_ata")
        .eq("status_ata", "PROCESSANDO")
        .lt("updated_at", corte)
        .execute()
        .data
        or []
    )
    mexidas: list[str] = []
    for reuniao in presas:
        campos: dict = {"status_ata": "ERRO"}
        if not reuniao.get("json_ata"):
            campos["json_ata"] = {"error": MOTIVO}
        feito = (
            supabase.table("reunioes")
            .update(campos)
            .eq("id_reuniao", reuniao["id_reuniao"])
            .eq("status_ata", "PROCESSANDO")
            .lt("updated_at", corte)
            .execute()
        )
        if feito.data:
            mexidas.append(reuniao["id_reuniao"])
            logger.warning(f"[Ata presa] {reuniao['id_reuniao']} estava em PROCESSANDO desde antes de {corte}: ERRO")
    return mexidas
