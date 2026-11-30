"""O reparo da Ata APROVADA cuja linha de "Todos os participantes" nasceu sem
vínculo (issue #2343).

Desde o PR #2329 a linha de todos nasce uma Pendência para cada Participante
da Reunião, mas a Ata que já estava APROVADA não passa de novo pela liberação:
nem o Reenviar nem a reconciliação das 5h30 olham para ela. Este comando roda,
para uma Reunião só:

1. a liberação de Pendências pelo serviço de sempre (`liberar_pendencias`),
   que cria a de cada Participante ativo na linha de todos;
2. o cancelamento da Pendência órfã da linha de todos (a que nasceu sem
   vínculo), pelo comando Cancelar da Pendência, com a anotação no Histórico.
   A órfã só sai quando a linha dela já tem a Pendência de alguém.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from app.services import pendencia_service
from app.services.pendencia_acao import agir
from app.services.pendencia_ciclo import ABERTOS, Comando, Papel
from app.services.pendencias_consulta import hoje_em_brasilia
from app.services.resolucao_service import e_responsavel_coletivo

ORIGEM = "REPARO_LINHA_DE_TODOS"
ANOTACAO = (
    "Cancelada no reparo da issue #2343: a linha de Todos os participantes "
    "passou a ter uma Pendência para cada Participante."
)
AUTOR = "Reparo da issue #2343"


class ReparoRecusado(Exception):
    """A Reunião não é caso deste reparo; nada foi gravado."""


@dataclass
class Relatorio:
    criadas: int = 0
    canceladas: list[str] = field(default_factory=list)


def _posicoes_de_todos(quadro: list) -> set[int]:
    return {
        posicao
        for posicao, linha in enumerate(quadro)
        if isinstance(linha, dict) and not linha.get("responsavel_id") and e_responsavel_coletivo(linha.get("responsavel"))
    }


def reparar(supabase, id_reuniao: str, *, aplicar: bool = False) -> Relatorio:
    relatorio = Relatorio()
    reuniao = supabase.table("reunioes").select("json_ata, status_ata").eq("id_reuniao", id_reuniao).execute().data
    quadro = pendencia_service.extrair_quadro(reuniao[0].get("json_ata"))
    relatorio.criadas = pendencia_service.liberar_pendencias(supabase, id_reuniao, origem=ORIGEM)

    pendencias = (
        supabase.table("pendencias")
        .select("id_acao, quadro_pos, responsavel_id, status, prazo")
        .eq("id_reuniao", id_reuniao)
        .execute()
        .data
        or []
    )
    com_dono = {p.get("quadro_pos") for p in pendencias if p.get("responsavel_id")}
    for p in pendencias:
        posicao = p.get("quadro_pos")
        if p.get("responsavel_id") or posicao not in _posicoes_de_todos(quadro) or posicao not in com_dono:
            continue
        if p.get("status") not in ABERTOS:
            continue
        agir(
            supabase,
            p,
            Comando.CANCELAR,
            {Papel.SUPER_ADMIN},
            anotacao=ANOTACAO,
            autor_id=None,
            autor_nome=AUTOR,
            hoje=hoje_em_brasilia(),
        )
        relatorio.canceladas.append(p["id_acao"])
    return relatorio
