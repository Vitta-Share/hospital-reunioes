"""O reparo da Ata APROVADA cuja linha de "Todos os participantes" nasceu sem
vínculo (issue #2343).

Desde o PR #2329 a linha de todos nasce uma Pendência para cada Participante
da Reunião, mas a Ata que já estava APROVADA não passa de novo pela liberação:
nem o Reenviar nem a reconciliação das 5h30 olham para ela. Este comando, para
uma Reunião só:

1. acrescenta ao quadro, se ela ainda não está lá, a ação de todos que a Ata
   perdeu (`--acao`), para o contador "Pendências criadas: X de Y" e o card
   Ações baterem;
2. roda a liberação de Pendências pelo serviço de sempre
   (`liberar_pendencias`), que cria a de cada Participante ativo na linha de
   todos, como numa Ata normal;
3. cancela a Pendência órfã da linha de todos (a que nasceu sem vínculo), pelo
   comando Cancelar da Pendência, com a anotação no Histórico, e a arquiva
   (`deleted_at`, migration 030), para ela sair das listas e do contador. A
   órfã só sai quando a linha dela já tem a Pendência de alguém;
4. grava `reunioes.total_acoes`, que o card Ações da Reunião lê e que a
   conclusão da Ata Guiada não grava: uma por pessoa na Ação de todos, a mesma
   conta do "de Y" do contador.

Idempotente: rodar de novo não acrescenta a ação outra vez, não cria
Pendência repetida (a liberação pula o que já nasceu) e não mexe na órfã já
arquivada.

Rodar no container do backend (sem `--aplicar` só mostra o que faria):

    python -m app.services.reparo_da_liberacao RD_20261127_22513540 \\
        --acao "..." --prazo 30/11/2026 --entregavel "..."
    python -m app.services.reparo_da_liberacao RD_20261127_22513540 \\
        --acao "..." --prazo 30/11/2026 --entregavel "..." --aplicar
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
from datetime import UTC, datetime

from app.services import pendencia_service
from app.services.pendencia_acao import agir
from app.services.pendencia_ciclo import ABERTOS, Comando, Papel
from app.services.pendencias_consulta import hoje_em_brasilia
from app.services.quadro_classificacao import ACAO, tipo_da_linha
from app.services.resolucao_service import e_responsavel_coletivo

ORIGEM = "REPARO_LINHA_DE_TODOS"
TODOS = "Todos os participantes"
ANOTACAO = (
    "Cancelada no reparo da issue #2343: a linha de Todos os participantes "
    "passou a ter uma Pendência para cada Participante."
)
AUTOR = "Reparo da issue #2343"


class ReparoRecusadoError(Exception):
    """A Reunião não é caso deste reparo; nada foi gravado."""


@dataclass
class Relatorio:
    criadas: int = 0
    canceladas: list[str] = field(default_factory=list)
    acao_acrescentada: bool = False
    total_acoes: int = 0


def _texto(valor) -> str:
    return " ".join(str(valor or "").split()).casefold()


def _posicoes_de_todos(quadro: list) -> set[int]:
    return {
        posicao
        for posicao, linha in enumerate(quadro)
        if isinstance(linha, dict)
        and not linha.get("responsavel_id")
        and e_responsavel_coletivo(linha.get("responsavel"))
    }


def _pendencias(supabase, id_reuniao: str) -> list[dict]:
    return (
        supabase.table("pendencias")
        .select("id_acao, quadro_pos, responsavel_id, status, prazo, deleted_at")
        .eq("id_reuniao", id_reuniao)
        .execute()
        .data
        or []
    )


def reparar(supabase, id_reuniao: str, *, acao_nova: dict | None = None, aplicar: bool = False) -> Relatorio:
    linhas = supabase.table("reunioes").select("json_ata, status_ata").eq("id_reuniao", id_reuniao).execute().data
    if not linhas:
        raise ReparoRecusadoError(f"Reunião {id_reuniao} não encontrada.")
    if linhas[0].get("status_ata") != "APROVADA":
        raise ReparoRecusadoError(
            f"A Ata de {id_reuniao} está {linhas[0].get('status_ata')}: o reparo é só da Ata APROVADA. "
            "Nos outros estados, o Reenviar e a reconciliação das 5h30 já criam o que falta."
        )
    json_ata = dict(linhas[0].get("json_ata") or {})
    quadro = list(pendencia_service.extrair_quadro(json_ata))
    existentes = _pendencias(supabase, id_reuniao)
    if any(p.get("quadro_pos") is None for p in existentes):
        raise ReparoRecusadoError(
            f"{id_reuniao} tem Pendência sem posição no quadro (legado): a liberação não a reprocessa."
        )

    relatorio = Relatorio()
    if acao_nova and not any(_texto(linha.get("acao")) == _texto(acao_nova.get("acao")) for linha in quadro):
        quadro.append({"responsavel": TODOS, "tipo": ACAO, **acao_nova})
        relatorio.acao_acrescentada = True

    acoes_por_pessoa = [
        (posicao, linha)
        for posicao, linha in pendencia_service.linhas_por_pessoa(supabase, id_reuniao, quadro)
        if tipo_da_linha(linha) == ACAO
    ]
    relatorio.total_acoes = len(acoes_por_pessoa)
    a_nascer = [
        (posicao, linha)
        for posicao, linha in acoes_por_pessoa
        if not pendencia_service.ja_nasceu(linha, posicao, existentes)
    ]
    com_dono = {p.get("quadro_pos") for p in existentes if p.get("responsavel_id")}
    com_dono |= {posicao for posicao, linha in a_nascer if linha.get("responsavel_id")}
    de_todos = _posicoes_de_todos(quadro)
    orfas = [
        p
        for p in existentes
        if not p.get("responsavel_id")
        and not p.get("deleted_at")
        and p.get("quadro_pos") in de_todos
        and p.get("quadro_pos") in com_dono
    ]
    relatorio.canceladas = [p["id_acao"] for p in orfas]

    if not aplicar:
        relatorio.criadas = len(a_nascer)
        return relatorio

    atualizacao: dict = {"total_acoes": relatorio.total_acoes}
    if relatorio.acao_acrescentada:
        json_ata["quadro_atribuicoes"] = quadro
        atualizacao["json_ata"] = json_ata
    supabase.table("reunioes").update(atualizacao).eq("id_reuniao", id_reuniao).execute()
    relatorio.criadas = pendencia_service.liberar_pendencias(supabase, id_reuniao, origem=ORIGEM)

    for p in orfas:
        if p.get("status") in ABERTOS:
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
        supabase.table("pendencias").update({"deleted_at": datetime.now(UTC).isoformat()}).eq(
            "id_acao", p["id_acao"]
        ).execute()
    return relatorio


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Reparo da linha de Todos os participantes da Ata APROVADA (#2343).")
    parser.add_argument("id_reuniao")
    parser.add_argument("--acao", help="ação de todos que falta no quadro")
    parser.add_argument("--prazo", help="prazo da ação nova, DD/MM/AAAA")
    parser.add_argument("--entregavel", help="entregável da ação nova")
    parser.add_argument("--aplicar", action="store_true", help="grava; sem ele, só mostra o que faria")
    args = parser.parse_args(argv)

    acao_nova = None
    if args.acao:
        acao_nova = {"acao": args.acao, "prazo": args.prazo, "entregavel": args.entregavel}

    from app.dependencies import get_supabase_client

    try:
        relatorio = reparar(get_supabase_client(), args.id_reuniao, acao_nova=acao_nova, aplicar=args.aplicar)
    except ReparoRecusadoError as recusa:
        print(f"recusado: {recusa}")
        return 1
    if args.aplicar:
        verbo = ("acrescentou", "criou", "cancelou e arquivou", "gravou")
    else:
        verbo = ("acrescentaria", "criaria", "cancelaria e arquivaria", "gravaria")
    if relatorio.acao_acrescentada:
        print(f"{verbo[0]} ao quadro a ação: {args.acao}")
    print(f"{verbo[1]} {relatorio.criadas} Pendência(s)")
    print(f"{verbo[2]} {len(relatorio.canceladas)} órfã(s): {', '.join(relatorio.canceladas) or 'nenhuma'}")
    print(f"{verbo[3]} {relatorio.total_acoes} no card Ações da Reunião")
    if not args.aplicar:
        print("(sem --aplicar: nada gravado)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
