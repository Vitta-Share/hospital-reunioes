"""Os quatro números do topo do Comitê de Conduta (issue #2410, PRD #2342).

Só contagens: nenhum nome, nenhum protocolo e nenhum trecho de relato. Cada
número é a soma do que a pessoa já vê nas outras rotas do módulo, com o mesmo
portão da lista.

As Recomendações sem decisão só saem para quem é da Direção (Presidente ou
diretoria executiva), que já as lê na lista dela. Para os outros, o número
vem nulo: liberá-lo é decisão de sigilo ainda sem o "sim", e a tela diz
"Sem acesso".
"""

from __future__ import annotations

from datetime import date

from app.services.conduta import direcao, rota_especial, triagem
from app.services.conduta.acesso import PERFIS_DA_DIRECAO
from app.services.conduta.portao import NoComite
from app.services.conduta.ritos import situacao

# O Nível do prazo do selo que diz "vencido" (ADR 0118).
NIVEL_VENCIDO = 5


def _perfil(supabase, participante_id: str) -> str | None:
    linhas = (
        supabase.table("participantes").select("perfil_conduta").eq("id", participante_id).limit(1).execute().data or []
    )
    return linhas[0].get("perfil_conduta") if linhas else None


def _recomendacoes_sem_decisao(supabase, participante_id: str) -> int | None:
    if _perfil(supabase, participante_id) not in PERFIS_DA_DIRECAO:
        return None
    return sum(1 for item in direcao.lista_da_direcao(supabase, participante_id) if item["decisao"] is None)


def resumo_do_comite(supabase, comite: NoComite, hoje: date) -> dict[str, int | None]:
    esperando = triagem.minha_vez(supabase, comite, hoje)
    return {
        "esperando_voce": len(esperando),
        "esperando_vencidos": sum(1 for item in esperando if item.get("nivel_do_prazo") == NIVEL_VENCIDO),
        "casos_abertos": sum(1 for caso in comite.casos if situacao(caso) != "encerrado"),
        "na_rota_especial": rota_especial.contagem(supabase)["em_aberto"],
        "recomendacoes_sem_decisao": _recomendacoes_sem_decisao(supabase, comite.autor_id),
    }
