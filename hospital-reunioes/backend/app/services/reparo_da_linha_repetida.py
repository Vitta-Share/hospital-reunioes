"""O reparo da Ata APROVADA com uma Ação que repete o que o quadro já tem
(issue #2353).

O reparo da #2343 acrescentou à Reunião Mensal de 27/11, como Ação de todos, o
que a Ata já tinha como Rotina semanal de todos (entrar no RHID), e a ação
virou Pendência para cada pessoa. Este comando, para uma Reunião só:

1. cancela as Pendências da linha repetida (`--acao`, o texto da linha) pelo
   comando Cancelar da Pendência, com a anotação no Histórico. Nada apaga
   Pendência (ADR 0098, decisão 6);
2. tira a linha do quadro do `json_ata`. Só a última linha sai: as posições das
   outras não mudam, e elas são a chave das Pendências e das Rotinas;
3. encerra a Rotina sem dono da linha de todos que já tem a Rotina de alguém,
   pelo encerramento de sempre (anotação e dia). O `reparo_da_liberacao`
   cancela a Pendência órfã, mas deixava a Rotina órfã ativa;
4. grava `reunioes.total_acoes` com a conta das Ações que sobram, a mesma do
   "de Y" do contador.

Idempotente: rodar de novo não acha a linha (já saiu), não acha Pendência
aberta nela nem Rotina órfã ativa.

Rodar no container do backend (sem `--aplicar` só mostra o que faria):

    python -m app.services.reparo_da_linha_repetida RD_20261127_22513540 --acao "..."
    python -m app.services.reparo_da_linha_repetida RD_20261127_22513540 --acao "..." --aplicar
"""

from __future__ import annotations

from dataclasses import dataclass, field

from app.services import pendencia_service
from app.services.pendencia_acao import agir
from app.services.pendencia_ciclo import ABERTOS, Comando, Papel
from app.services.pendencias_consulta import hoje_em_brasilia
from app.services.quadro_classificacao import ACAO, tipo_da_linha
from app.services.reparo_da_liberacao import ReparoRecusadoError, _posicoes_de_todos, _texto
from app.services.rotina_service import ATIVA, encerrar

AUTOR = "Reparo da issue #2353"
ANOTACAO = "Cancelada no reparo da issue #2353: a ação repetia a Rotina que já está no quadro da Ata."
ANOTACAO_ROTINA = (
    "Encerrada no reparo da issue #2353: a linha de Todos os participantes "
    "já tem a Rotina de cada Participante."
)


@dataclass
class Relatorio:
    linha_tirada: int | None = None
    canceladas: list[str] = field(default_factory=list)
    rotinas_encerradas: list[str] = field(default_factory=list)
    total_acoes: int = 0


def reparar(supabase, id_reuniao: str, *, acao: str, aplicar: bool = False) -> Relatorio:
    linhas = supabase.table("reunioes").select("json_ata, status_ata").eq("id_reuniao", id_reuniao).execute().data
    json_ata = dict(linhas[0].get("json_ata") or {})
    quadro = list(json_ata.get("quadro_atribuicoes") or [])
    relatorio = Relatorio()
    posicoes = [p for p, linha in enumerate(quadro) if isinstance(linha, dict) and _texto(linha.get("acao")) == _texto(acao)]
    if posicoes:
        relatorio.linha_tirada = posicoes[0]
    quadro_novo = quadro if relatorio.linha_tirada is None else quadro[: relatorio.linha_tirada]
    relatorio.total_acoes = sum(
        1
        for _posicao, linha in pendencia_service.linhas_por_pessoa(supabase, id_reuniao, quadro_novo)
        if tipo_da_linha(linha) == ACAO
    )
    pendencias = (
        supabase.table("pendencias")
        .select("id_acao, quadro_pos, responsavel_id, status, prazo, deleted_at")
        .eq("id_reuniao", id_reuniao)
        .execute()
        .data
        or []
    )
    a_cancelar = [
        p
        for p in pendencias
        if relatorio.linha_tirada is not None
        and p.get("quadro_pos") == relatorio.linha_tirada
        and not p.get("deleted_at")
        and p.get("status") in ABERTOS
    ]
    relatorio.canceladas = [p["id_acao"] for p in a_cancelar]

    rotinas = (
        supabase.table("rotinas")
        .select("id, quadro_pos, responsavel_id, status")
        .eq("id_reuniao", id_reuniao)
        .execute()
        .data
        or []
    )
    com_dono = {r.get("quadro_pos") for r in rotinas if r.get("responsavel_id")}
    de_todos = _posicoes_de_todos(quadro)
    orfas = [
        r
        for r in rotinas
        if not r.get("responsavel_id")
        and r.get("status") == ATIVA
        and r.get("quadro_pos") in de_todos
        and r.get("quadro_pos") in com_dono
    ]
    relatorio.rotinas_encerradas = [r["id"] for r in orfas]
    if not aplicar:
        return relatorio
    for p in a_cancelar:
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
    # A linha sai depois das Pendências: se o comando cair no meio, rodar de
    # novo ainda acha a linha e cancela o que ficou aberto.
    atualizacao: dict = {"total_acoes": relatorio.total_acoes}
    if relatorio.linha_tirada is not None:
        json_ata["quadro_atribuicoes"] = quadro_novo
        atualizacao["json_ata"] = json_ata
    supabase.table("reunioes").update(atualizacao).eq("id_reuniao", id_reuniao).execute()
    for r in orfas:
        encerrar(supabase, r, ANOTACAO_ROTINA, autor_id=None, autor_nome=AUTOR)
    return relatorio


__all__ = ["ReparoRecusadoError", "reparar"]
