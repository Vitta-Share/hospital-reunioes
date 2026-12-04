"""Os números do módulo e os campos de linha das Pendências no visual novo
(issue #2406, PRD #2342).

A faixa diz quantas abertas estão no nome de quem olha e quantas são das
Reuniões que ele conduz; os cartões contam as que vencem em 48 horas (o grupo
do Início, `inicio.regras`), as Contestações para ele responder e a
porcentagem de entregas no prazo em 90 dias (a régua de `inicio.entregas`,
aplicada ao recorte). Cada linha ganha a Reunião de origem, os dias de atraso,
a Contestação aberta e, na concluída, se a entrega foi no prazo.

Tudo aqui é leitura: as regras são as que já existem, só aplicadas ao recorte
da tela.
"""

from __future__ import annotations

from datetime import UTC, date, datetime

from app.services.inicio import entregas
from app.services.inicio.regras import ATE_48_HORAS, FUSO, dias_de_atraso, grupo_do_prazo
from app.services.pendencias_consulta import ABERTOS, as_data, contestacoes_abertas

# O tamanho de cada `in` na leitura do histórico.
_LOTE = 200


def reunioes_que_conduz(supabase, participante_id: str | None) -> set[str]:
    """As Reuniões em que a pessoa é o Facilitador."""
    if not participante_id:
        return set()
    linhas = (
        supabase.table("reunioes")
        .select("id_reuniao")
        .eq("facilitador_id", participante_id)
        .is_("deleted_at", "null")
        .execute()
        .data
    )
    return {r["id_reuniao"] for r in linhas or []}


def _historico_das_entregas(supabase, ids: list[str]) -> list[dict]:
    eventos: list[dict] = []
    for inicio in range(0, len(ids), _LOTE):
        lote = ids[inicio : inicio + _LOTE]
        eventos.extend(
            supabase.table("pendencia_historico")
            .select("id, id_acao, comando, criado_em, conta_atraso, prazo_antes")
            .in_("comando", ["concluir", "repactuar"])
            .in_("id_acao", lote)
            .execute()
            .data
            or []
        )
    return eventos


def porcentagem(parte: int, todo: int) -> int | None:
    """A parte em porcentagem inteira; None quando não há o que contar."""
    if not todo:
        return None
    return round(100 * parte / todo)


def numeros_do_modulo(
    supabase,
    linhas: list[dict],
    *,
    participante_id: str | None,
    hoje: date,
    agora: datetime,
) -> dict:
    """Os números da faixa e dos cartões, nas linhas do recorte."""
    conduz = reunioes_que_conduz(supabase, participante_id)
    abertas = [r for r in linhas if r.get("status") in ABERTOS]
    no_meu_nome = sum(1 for r in abertas if participante_id and r.get("responsavel_id") == participante_id)
    das_minhas = sum(1 for r in abertas if r.get("id_reuniao") in conduz and r.get("responsavel_id") != participante_id)
    em_48_horas = sum(1 for r in abertas if grupo_do_prazo(as_data(r.get("prazo")), agora) == ATE_48_HORAS)

    das_reunioes_dele = [r["id_acao"] for r in abertas if r.get("id_reuniao") in conduz and r.get("id_acao")]
    contestadas = contestacoes_abertas(supabase, das_reunioes_dele) if das_reunioes_dele else {}

    ids = sorted({r["id_acao"] for r in linhas if r.get("id_acao")})
    por_pessoa = entregas.calcular(linhas, _historico_das_entregas(supabase, ids), hoje) if ids else {}
    todas = [e for lista in por_pessoa.values() for e in lista]
    no_prazo = sum(1 for e in todas if e.no_prazo)

    return {
        "no_meu_nome": no_meu_nome,
        "das_minhas_reunioes": das_minhas,
        "vencem_48_horas": em_48_horas,
        "contestacoes_para_voce": len(contestadas),
        "no_prazo_90_dias": porcentagem(no_prazo, len(todas)),
    }


def _dia_em_brasilia(valor) -> date | None:
    if not valor:
        return None
    if isinstance(valor, datetime):
        momento = valor
    else:
        momento = datetime.fromisoformat(str(valor).replace("Z", "+00:00"))
    if momento.tzinfo is None:
        momento = momento.replace(tzinfo=UTC)
    return momento.astimezone(FUSO).date()


def entregue_no_prazo(linha: dict) -> bool | None:
    """Se a concluída foi entregue até o prazo, no dia de Brasília. Sem prazo,
    está no prazo; a aberta e a cancelada não têm entrega."""
    if linha.get("status") != "CONCLUIDO":
        return None
    prazo = as_data(linha.get("prazo"))
    dia = _dia_em_brasilia(linha.get("concluida_em"))
    if prazo is None or dia is None:
        return True
    return dia <= prazo


def com_os_campos_da_linha(supabase, linhas: list[dict], agora: datetime) -> list[dict]:
    """A Reunião de origem (com quem a conduz), os dias de atraso, a
    Contestação aberta e a entrega no prazo de cada linha."""
    if not linhas:
        return linhas
    ids_reunioes = sorted({r["id_reuniao"] for r in linhas if r.get("id_reuniao")})
    reunioes = {}
    if ids_reunioes:
        reunioes = {
            r["id_reuniao"]: r
            for r in supabase.table("reunioes")
            .select("id_reuniao, titulo, data, facilitador_id")
            .in_("id_reuniao", ids_reunioes)
            .execute()
            .data
            or []
        }
    abertas = [r["id_acao"] for r in linhas if r.get("status") in ABERTOS and r.get("id_acao")]
    contestadas = contestacoes_abertas(supabase, abertas) if abertas else {}
    for r in linhas:
        reuniao = reunioes.get(r.get("id_reuniao")) or {}
        r["reuniao_titulo"] = reuniao.get("titulo")
        r["reuniao_data"] = as_data(reuniao.get("data"))
        # Só quem conduz a Reunião responde a Contestação: a tela mostra
        # "Responder" só para ele (issue #2406).
        r["reuniao_facilitador_id"] = reuniao.get("facilitador_id")
        aberta = r.get("status") in ABERTOS
        r["dias_de_atraso"] = dias_de_atraso(as_data(r.get("prazo")), agora) if aberta else None
        r["contestacao_aberta"] = r.get("id_acao") in contestadas
        r["entregue_no_prazo"] = entregue_no_prazo(r)
    return linhas
