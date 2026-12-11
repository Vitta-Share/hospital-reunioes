"""Quem responde a você (issue #1943, ADR 0104 decisão 9).

O bloco do Início de quem acompanha outras pessoas, em pedido separado do
resto do Início: a falha dele não derruba a Minha Fila. Quem aparece (issue
#2234, ADR 0126), sem `role`: o Super admin e quem tem a marca do hospital
inteiro veem todas as pessoas com Pendência aberta; os outros veem a união da
Equipe (as pessoas lotadas nos Setores sob quem lidera Setor liberado, mesmo
sem item, com todas as Pendências delas) com os responsáveis e
co-responsáveis das Pendências das Reuniões que conduziram, cada pessoa uma
vez. Quem não é nenhum desses não recebe o bloco.

O sigilo do Núcleo vale para todos, o Super admin incluído (ADR 0095): a
Pendência de Reunião do Núcleo que quem pede não alcança fica fora, e o
lembrete da Agenda regulatória só entra para quem alcança a agenda. O último
acesso (Registro de acesso, decisão 10) só é lido para as pessoas da lista,
que são justamente as que têm algum item visível a quem pede.

As entregas de 90 dias de cada pessoa (issue #1946) são a mesma conta que
ela vê no Início dela (`entregas`), com o sigilo do Núcleo de quem pede. As
Rotinas do ciclo entram em outra fatia.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel

from app.dependencies import (
    foi_desligado,
    is_super_admin,
    recursos_nsp_da_pessoa,
    reunioes_ocultas,
    tem_acesso_reunioes,
)
from app.services.inicio import entregas
from app.services.inicio.fonte_pendencias import STATUS_ABERTOS
from app.services.inicio.registro_de_acesso import TABELA as TABELA_DO_REGISTRO
from app.services.inicio.regras import FUSO, dias_de_atraso
from app.services.organograma import carregar_arvore, carregar_marca, equipe, setores_sob
from app.services.paginacao import ler_tudo
from app.services.pendencia_service import e_lembrete_do_nucleo
from app.services.seguranca_do_paciente.recalibracao import e_recalibracao

_COLUNAS = "id_acao, descricao_acao, prazo, id_reuniao, responsavel_id, co_responsavel_id"


class ItemVencido(BaseModel):
    id: str
    titulo: str
    origem: str
    prazo: date
    dias_de_atraso: int


class PessoaQueResponde(BaseModel):
    id: str
    nome: str
    cargo: str | None = None
    vencidos: int
    em_aberto: int
    ultimo_acesso: str
    entregas_90_dias: entregas.Numeros
    itens_vencidos: list[ItemVencido]


class QuemRespondeAVoce(BaseModel):
    pessoas: list[PessoaQueResponde]


def _data(valor: Any) -> date | None:
    return date.fromisoformat(str(valor)[:10]) if valor else None


def texto_do_ultimo_acesso(dia: date | None, hoje: date) -> str:
    """O texto do último acesso: "hoje", "há N dias" ou "nunca entrou". O
    Registro guarda 90 dias, então quem não abre o Início há mais tempo que
    isso também lê "nunca entrou"."""
    if dia is None:
        return "nunca entrou"
    dias = max((hoje - dia).days, 0)
    if dias == 0:
        return "hoje"
    return "há 1 dia" if dias == 1 else f"há {dias} dias"


def _reunioes_que_conduziu(supabase, me: dict) -> dict[str, dict]:
    resultado = (
        supabase.table("reunioes")
        .select("id_reuniao, titulo, data")
        .eq("facilitador_id", me["id"])
        .is_("deleted_at", "null")
        .execute()
    )
    return {linha["id_reuniao"]: linha for linha in resultado.data or []}


def _reunioes(supabase, ids: list[str]) -> dict[str, dict]:
    if not ids:
        return {}
    resultado = supabase.table("reunioes").select("id_reuniao, titulo, data").in_("id_reuniao", ids).execute()
    return {linha["id_reuniao"]: linha for linha in resultado.data or []}


def _abertas(supabase, reunioes: list[str] | None) -> list[dict]:
    """As Pendências abertas, de todas as Reuniões (None) ou só destas."""

    def consulta():
        q = supabase.table("pendencias").select(_COLUNAS).in_("status", list(STATUS_ABERTOS)).is_("deleted_at", "null")
        if reunioes is not None:
            q = q.in_("id_reuniao", reunioes)
        return q.order("id_acao")

    return ler_tudo(consulta, rotulo="pendências de Quem responde a você")


def _origem(linha: dict, reunioes: dict[str, dict]) -> str:
    if e_lembrete_do_nucleo(linha):
        if e_recalibracao(linha):
            return "Recalibração do agente de triagem do Núcleo."
        return "Lembrete da Agenda regulatória do Núcleo."
    reuniao = reunioes.get(linha["id_reuniao"])
    if not reuniao:
        return "Pendência de Reunião."
    titulo = (reuniao.get("titulo") or "Reunião").strip()
    quando = _data(reuniao.get("data"))
    return f"{titulo}, de {quando.strftime('%d/%m/%Y')}." if quando else f"{titulo}."


@dataclass(frozen=True)
class _Alcance:
    """O que quem pede acompanha. `todos`: o Super admin e quem tem a marca do
    hospital inteiro, que veem todas as pessoas com item. `conduzidas`: as
    Reuniões que a pessoa conduziu, cujos responsáveis entram todos. `equipe`:
    as pessoas lotadas nos Setores sob ela, que entram mesmo sem item."""

    linhas: list[dict]
    reunioes: dict[str, dict]
    ocultas: set[str]
    todos: bool
    conduzidas: frozenset[str]
    equipe: frozenset[str]


def _equipe(supabase, participante_id: str) -> tuple[bool, frozenset[str]]:
    """Se a pessoa lidera Setor liberado no organograma e quem é a Equipe dela
    (ADR 0126), sem as pessoas desligadas."""
    arvore = carregar_arvore(supabase)
    setores = setores_sob(arvore, participante_id)
    if not setores:
        return False, frozenset()
    resultado = supabase.table("participantes").select("id, setor_id, ativo").in_("setor_id", sorted(setores)).execute()
    lotacao = {linha["id"]: linha.get("setor_id") for linha in resultado.data or [] if not foi_desligado(linha)}
    return True, equipe(arvore, participante_id, lotacao)


def _alcance(supabase, me: dict) -> _Alcance | None:
    """As Pendências abertas que quem pede acompanha, com as Reuniões delas e
    as Reuniões do Núcleo que quem pede não alcança. None quando a pessoa não
    acompanha ninguém e não recebe o bloco."""
    if not tem_acesso_reunioes(me):
        return None
    ocultas = set(reunioes_ocultas(supabase, me))
    super_admin = is_super_admin(me)
    lidera, da_equipe = (False, frozenset()) if super_admin else _equipe(supabase, me["id"])
    todos = super_admin or carregar_marca(supabase, me["id"])
    conduzidas = (
        {} if todos else {rid: r for rid, r in _reunioes_que_conduziu(supabase, me).items() if rid not in ocultas}
    )
    if not (todos or lidera or conduzidas):
        return None
    if not (todos or lidera):
        return _Alcance(
            _abertas(supabase, sorted(conduzidas)), conduzidas, ocultas, False, frozenset(conduzidas), da_equipe
        )
    com_agenda = "agenda" in recursos_nsp_da_pessoa(supabase, me)
    linhas = [
        linha
        for linha in _abertas(supabase, None)
        if (com_agenda if e_lembrete_do_nucleo(linha) else linha["id_reuniao"] not in ocultas)
        and (
            todos
            or linha["id_reuniao"] in conduzidas
            or bool({linha.get("responsavel_id"), linha.get("co_responsavel_id")} & da_equipe)
        )
    ]
    reunioes = _reunioes(supabase, sorted({linha["id_reuniao"] for linha in linhas if linha.get("id_reuniao")}))
    return _Alcance(linhas, reunioes, ocultas, todos, frozenset(conduzidas), da_equipe)


def _ultimos_acessos(supabase, ids: list[str]) -> dict[str, date]:
    """Até 90 marcas por pessoa: a lista do Super admin passa fácil do teto
    de linhas do PostgREST, que corta em silêncio. Por isso lê em páginas,
    ordenado pela chave da tabela."""
    if not ids:
        return {}

    def consulta():
        return (
            supabase.table(TABELA_DO_REGISTRO)
            .select("participante_id, dia")
            .in_("participante_id", ids)
            .order("participante_id")
            .order("dia")
        )

    ultimos: dict[str, date] = {}
    for linha in ler_tudo(consulta, rotulo="último acesso de Quem responde a você"):
        dia = _data(linha.get("dia"))
        if dia and (linha["participante_id"] not in ultimos or dia > ultimos[linha["participante_id"]]):
            ultimos[linha["participante_id"]] = dia
    return ultimos


def montar(supabase, me: dict | None, agora: datetime) -> QuemRespondeAVoce | None:
    if not me:
        return None
    alcance = _alcance(supabase, me)
    if alcance is None:
        return None
    reunioes, ocultas = alcance.reunioes, alcance.ocultas
    hoje = agora.astimezone(FUSO).date()

    # A Equipe entra inteira, mesmo sem item. Da Pendência que só chega pela
    # Equipe, entra só quem é da Equipe; o co-responsável de fora fica fora.
    por_pessoa: dict[str, list[dict]] = {pessoa_id: [] for pessoa_id in alcance.equipe}
    for linha in alcance.linhas:
        pessoas = {linha.get("responsavel_id"), linha.get("co_responsavel_id")} - {None, me["id"]}
        if not (alcance.todos or linha["id_reuniao"] in alcance.conduzidas):
            pessoas &= alcance.equipe
        for pessoa_id in pessoas:
            por_pessoa.setdefault(pessoa_id, []).append(linha)

    ids = sorted(por_pessoa)
    cadastro = {}
    if ids:
        resultado = supabase.table("participantes").select("id, nome_completo, cargo").in_("id", ids).execute()
        cadastro = {linha["id"]: linha for linha in resultado.data or []}
    acessos = _ultimos_acessos(supabase, ids)
    entregues = entregas.ler(supabase, ids, ocultas, hoje)

    pessoas: list[PessoaQueResponde] = []
    for pessoa_id in ids:
        itens = por_pessoa[pessoa_id]
        vencidos = []
        for linha in itens:
            atraso = dias_de_atraso(_data(linha.get("prazo")), agora)
            if atraso:
                vencidos.append(
                    ItemVencido(
                        id=linha["id_acao"],
                        titulo=linha.get("descricao_acao") or "Pendência sem descrição",
                        origem=_origem(linha, reunioes),
                        prazo=_data(linha["prazo"]),
                        dias_de_atraso=atraso,
                    )
                )
        vencidos.sort(key=lambda item: (-item.dias_de_atraso, item.id))
        pessoa = cadastro.get(pessoa_id) or {}
        pessoas.append(
            PessoaQueResponde(
                id=pessoa_id,
                nome=(pessoa.get("nome_completo") or "Pessoa sem cadastro").strip(),
                cargo=pessoa.get("cargo"),
                vencidos=len(vencidos),
                em_aberto=len(itens),
                ultimo_acesso=texto_do_ultimo_acesso(acessos.get(pessoa_id), hoje),
                entregas_90_dias=entregas.numeros(entregues.get(pessoa_id, [])),
                itens_vencidos=vencidos,
            )
        )
    pessoas.sort(key=lambda p: (-p.vencidos, -p.em_aberto, p.nome))
    return QuemRespondeAVoce(pessoas=pessoas)
