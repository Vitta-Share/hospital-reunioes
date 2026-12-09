"""O organograma do hospital (issue #2232, ADR 0126, módulo profundo da ADR 0120).

A árvore mora em `setores`: cada Setor diz a que Setor responde
(`responde_a_id`) e se os Líderes dele têm a visão liberada
(`visao_liberada`). Os Líderes do Setor ficam em `setor_lideres`, e a lotação
da pessoa continua em `participantes.setor_id`.

A parte de decidir é pura (`setores_sob`, `equipe`, `validar_mudanca`): quem
chama carrega a árvore com `carregar_arvore` e pergunta aqui. A borda com o
banco é pequena: `carregar_arvore` lê as duas tabelas numa consulta cada e
`registrar` grava no `organograma_registro`.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Any

from postgrest.exceptions import APIError

logger = logging.getLogger(__name__)

# Coluna (42703) ou tabela (42P01, PGRST205) que o banco ainda não tem: entre o
# deploy e a migration 250 colada no Studio, o organograma fica vazio e o resto
# do app segue igual. Qualquer outra falha sobe.
_AINDA_SEM_MIGRATION = ("42703", "42P01", "PGRST205")


@dataclass(frozen=True)
class Setor:
    id: str
    responde_a_id: str | None
    visao_liberada: bool
    ativo: bool


@dataclass(frozen=True)
class Arvore:
    """A árvore inteira: os Setores pelo id, os filhos de cada um e os Líderes."""

    setores: dict[str, Setor]
    filhos: dict[str, tuple[str, ...]] = field(default_factory=dict)
    lideres: dict[str, frozenset[str]] = field(default_factory=dict)

    @classmethod
    def montar(cls, linhas_setores: Iterable[dict], linhas_lideres: Iterable[dict]) -> Arvore:
        setores = {
            str(linha["id"]): Setor(
                id=str(linha["id"]),
                responde_a_id=str(linha["responde_a_id"]) if linha.get("responde_a_id") else None,
                visao_liberada=bool(linha.get("visao_liberada")),
                ativo=bool(linha.get("ativo", True)),
            )
            for linha in linhas_setores
        }
        filhos: dict[str, list[str]] = {}
        for setor in setores.values():
            if setor.responde_a_id is not None:
                filhos.setdefault(setor.responde_a_id, []).append(setor.id)
        lideres: dict[str, set[str]] = {}
        for linha in linhas_lideres:
            lideres.setdefault(str(linha["setor_id"]), set()).add(str(linha["participante_id"]))
        return cls(
            setores=setores,
            filhos={pai: tuple(ids) for pai, ids in filhos.items()},
            lideres={setor: frozenset(pessoas) for setor, pessoas in lideres.items()},
        )

    def no_organograma(self, setor_id: str) -> bool:
        """O Setor está na árvore quando tem Setor de cima ou Setor abaixo. O
        solto (o do Núcleo, os criados para a Ouvidoria) fica fora."""
        setor = self.setores.get(setor_id)
        return setor is not None and (setor.responde_a_id is not None or bool(self.filhos.get(setor_id)))


def _ler(consulta, o_que: str) -> list[dict]:
    try:
        return consulta.execute().data or []
    except APIError as erro:
        if getattr(erro, "code", None) not in _AINDA_SEM_MIGRATION:
            raise
        logger.warning("Organograma ilegível (%s): a migration 250 ainda não rodou (%s).", o_que, erro)
        return []


def carregar_arvore(supabase) -> Arvore:
    """A árvore inteira, numa consulta por tabela (ADR 0126, decisão 7)."""
    setores = _ler(supabase.table("setores").select("id, responde_a_id, visao_liberada, ativo"), "setores")
    lideres = _ler(supabase.table("setor_lideres").select("setor_id, participante_id"), "setor_lideres")
    return Arvore.montar(setores, lideres)


def carregar_marca(supabase, participante_id: str) -> bool:
    """Se a pessoa tem a marca do hospital inteiro. A coluna não entra no
    participante carregado em toda rota, para nenhuma resposta de API a levar."""
    linhas = _ler(
        supabase.table("participantes").select("ve_hospital_inteiro").eq("id", participante_id),
        "ve_hospital_inteiro",
    )
    return bool(linhas and linhas[0].get("ve_hospital_inteiro"))


def registrar(
    supabase,
    *,
    autor_id: str | None,
    tipo: str,
    alvo: str,
    antes: dict[str, Any] | None,
    depois: dict[str, Any] | None,
) -> None:
    """Grava a mudança no `organograma_registro`, só de inclusão (ADR 0126,
    decisão 10)."""
    supabase.table("organograma_registro").insert(
        {"autor_id": autor_id, "tipo": tipo, "alvo": alvo, "antes": antes, "depois": depois}
    ).execute()


def perfil_de_cadastro(supabase, participante_id: str) -> str | None:
    """O perfil de cadastro da pessoa (`dp_rh` ou nada). Como a marca, fica
    fora do participante carregado em toda rota."""
    linhas = _ler(
        supabase.table("participantes").select("perfil_cadastro").eq("id", participante_id),
        "perfil_cadastro",
    )
    return linhas[0].get("perfil_cadastro") if linhas else None


def setor_id_pelo_nome(supabase, nome: str | None) -> str | None:
    """O id do Setor ativo com este nome, sem diferença de maiúscula. Nome que
    não casa fica sem id, como no cadastro do Super admin."""
    if not nome or not nome.strip():
        return None
    alvo = nome.strip().lower()
    linhas = supabase.table("setores").select("id, nome").ilike("nome", nome.strip()).execute().data or []
    return next((str(s["id"]) for s in linhas if (s.get("nome") or "").strip().lower() == alvo), None)


def registrar_troca_de_setor(
    supabase,
    *,
    autor_id: str | None,
    participante_id: str,
    antes: dict[str, Any],
    depois: dict[str, Any],
    origem: str,
) -> None:
    """Toda troca de Setor da pessoa entra no registro (ADR 0126, decisão 10):
    quem fez, o Setor de antes e o de depois, pelo nome e pelo id. `origem`
    diz por onde veio (`dp_rh`, `super_admin`, `importacao`)."""

    def _setor(linha: dict[str, Any]) -> dict[str, Any]:
        return {"setor": linha.get("setor"), "setor_id": linha.get("setor_id")}

    registrar(
        supabase,
        autor_id=autor_id,
        tipo="setor_da_pessoa",
        alvo=participante_id,
        antes=_setor(antes),
        depois={**_setor(depois), "origem": origem},
    )


def setores_sob(arvore: Arvore, participante_id: str) -> frozenset[str]:
    """Os Setores da Equipe de quem pede: a soma das subárvores dos Setores
    que a pessoa lidera com a visão liberada. Setor solto não conta. A guarda
    de visitados faz o círculo (que a aba recusa, mas o banco não trava)
    terminar sem repetir."""
    raizes = [
        setor_id
        for setor_id, pessoas in arvore.lideres.items()
        if participante_id in pessoas
        and setor_id in arvore.setores
        and arvore.setores[setor_id].visao_liberada
        and arvore.no_organograma(setor_id)
    ]
    vistos: set[str] = set()
    pilha = list(raizes)
    while pilha:
        setor_id = pilha.pop()
        if setor_id in vistos:
            continue
        vistos.add(setor_id)
        pilha.extend(arvore.filhos.get(setor_id, ()))
    return frozenset(vistos)


def subarvore(arvore: Arvore, setor_id: str) -> frozenset[str]:
    """O Setor e todos os de baixo dele, para o atalho "liberar esta e as de
    baixo" da aba. A guarda de visitados faz o círculo terminar."""
    vistos: set[str] = set()
    pilha = [setor_id] if setor_id in arvore.setores else []
    while pilha:
        atual = pilha.pop()
        if atual in vistos:
            continue
        vistos.add(atual)
        pilha.extend(arvore.filhos.get(atual, ()))
    return frozenset(vistos)


def equipe(arvore: Arvore, participante_id: str, lotacao: dict[str, str | None]) -> frozenset[str]:
    """As pessoas da Equipe: as lotadas nos Setores sob quem pede (`lotacao`
    é participante -> `setor_id`), nunca a própria pessoa (ADR 0126,
    decisão 2). O outro Líder do mesmo Setor entra se estiver lotado ali."""
    setores = setores_sob(arvore, participante_id)
    return frozenset(
        pessoa for pessoa, setor_id in lotacao.items() if setor_id in setores and pessoa != participante_id
    )


@dataclass(frozen=True)
class Mover:
    """Pôr o Setor sob outro (`responde_a_id` None tira o Setor de cima)."""

    setor_id: str
    responde_a_id: str | None


@dataclass(frozen=True)
class Desativar:
    """Desativar o Setor. Quem chama conta as pessoas lotadas nele."""

    setor_id: str
    pessoas_lotadas: int


def validar_mudanca(arvore: Arvore, mudanca: Mover | Desativar) -> str | None:
    """None quando a mudança pode ser gravada; senão, o motivo da recusa em
    palavras simples, para a aba mostrar (ADR 0126, decisão 8)."""
    if isinstance(mudanca, Mover):
        return _recusa_do_mover(arvore, mudanca)
    return _recusa_do_desativar(arvore, mudanca)


def _recusa_do_mover(arvore: Arvore, mudanca: Mover) -> str | None:
    novo_pai = mudanca.responde_a_id
    if novo_pai is None:
        return None
    if novo_pai == mudanca.setor_id:
        return "Um Setor não pode responder a ele mesmo."
    # Subir a partir do novo pai: se o caminho passa pelo Setor movido, o novo
    # pai está abaixo dele e a mudança fecharia um círculo.
    vistos: set[str] = set()
    atual: str | None = novo_pai
    while atual is not None and atual not in vistos:
        if atual == mudanca.setor_id:
            return "Este Setor não pode responder a um Setor que está abaixo dele."
        vistos.add(atual)
        setor = arvore.setores.get(atual)
        atual = setor.responde_a_id if setor else None
    return None


def _recusa_do_desativar(arvore: Arvore, mudanca: Desativar) -> str | None:
    filhos_ativos = [
        filho
        for filho in arvore.filhos.get(mudanca.setor_id, ())
        if filho in arvore.setores and arvore.setores[filho].ativo
    ]
    if filhos_ativos:
        return "Este Setor tem Setor ativo abaixo dele. Mova ou desative os de baixo antes."
    if mudanca.pessoas_lotadas > 0:
        pessoas = "1 pessoa lotada" if mudanca.pessoas_lotadas == 1 else f"{mudanca.pessoas_lotadas} pessoas lotadas"
        return f"Este Setor tem {pessoas}. Troque o Setor delas antes de desativar."
    return None


# ── Minha equipe (issue #2610, ADR 0126, decisão 12) ─────────────────────────


def _pelo_nome(linha: dict) -> str:
    return (linha.get("nome_completo") or "").lower()


def _ordem_da_subarvore(arvore: Arvore, setores: frozenset[str], nomes: dict[str, str]) -> list[str]:
    """Os Setores da Equipe de cima para baixo: cada topo e, logo abaixo, os
    Setores dele, irmãos pelo nome."""

    def pelo_nome(ids: Iterable[str]) -> list[str]:
        return sorted(ids, key=lambda s: (nomes.get(s, "").lower(), s))

    topos = [s for s in setores if arvore.setores[s].responde_a_id not in setores]
    ordem: list[str] = []
    vistos: set[str] = set()
    pilha = list(reversed(pelo_nome(topos)))
    while pilha:
        setor_id = pilha.pop()
        if setor_id in vistos:
            continue
        vistos.add(setor_id)
        ordem.append(setor_id)
        pilha.extend(reversed(pelo_nome(f for f in arvore.filhos.get(setor_id, ()) if f in setores)))
    return ordem


def _pessoa_da_tela(linha: dict) -> dict[str, Any]:
    """Só nome e cargo: nunca o `role` (ADR 0033) nem a marca."""
    return {"id": str(linha["id"]), "nome_completo": linha.get("nome_completo"), "cargo": linha.get("cargo")}


def montar_minha_equipe(
    arvore: Arvore,
    participante_id: str,
    nomes: dict[str, str],
    pessoas: Iterable[dict],
) -> list[dict[str, Any]]:
    """A tela Minha equipe: os Setores ativos sob quem pede, cada um com os
    Líderes e as pessoas lotadas. Fica de fora o que não está sob a pessoa, a
    própria pessoa da lista de lotados e quem foi desligado. O Setor do topo
    não diz a quem responde, porque o de cima está fora da vista."""
    setores = frozenset(s for s in setores_sob(arvore, participante_id) if arvore.setores[s].ativo)
    ativas = {str(p["id"]): p for p in pessoas if p.get("ativo") is not False}
    resposta = []
    for setor_id in _ordem_da_subarvore(arvore, setores, nomes):
        pai = arvore.setores[setor_id].responde_a_id
        lideres = [ativas[p] for p in arvore.lideres.get(setor_id, ()) if p in ativas]
        lotados = [p for pid, p in ativas.items() if p.get("setor_id") == setor_id and pid != participante_id]
        resposta.append(
            {
                "id": setor_id,
                "nome": nomes.get(setor_id, ""),
                "responde_a_id": pai if pai in setores else None,
                "lideres": [_pessoa_da_tela(p) for p in sorted(lideres, key=_pelo_nome)],
                "pessoas": [_pessoa_da_tela(p) for p in sorted(lotados, key=_pelo_nome)],
            }
        )
    return resposta


def carregar_minha_equipe(supabase, participante_id: str) -> list[dict[str, Any]] | None:
    """A Minha equipe lida do banco; None quando a pessoa não lidera Setor
    com a visão liberada (a rota responde 403). Filtra por Setor, nunca por
    lista de pessoas da Equipe (ADR 0126, decisão 7)."""
    arvore = carregar_arvore(supabase)
    setores = sorted(setores_sob(arvore, participante_id))
    if not setores:
        return None
    nomes = {
        str(linha["id"]): linha.get("nome") or ""
        for linha in _ler(supabase.table("setores").select("id, nome").in_("id", setores), "setores")
    }
    campos = "id, nome_completo, cargo, setor_id, ativo"
    lotados = _ler(supabase.table("participantes").select(campos).in_("setor_id", setores), "lotados")
    ja_lidos = {str(p["id"]) for p in lotados}
    # O Líder lotado fora da Equipe (no Setor de cima, por exemplo) ainda
    # aparece como Líder: uma consulta só pelos Líderes que faltam.
    faltam = sorted({p for s in setores for p in arvore.lideres.get(s, ()) if p not in ja_lidos})
    lideres = _ler(supabase.table("participantes").select(campos).in_("id", faltam), "lideres") if faltam else []
    return montar_minha_equipe(arvore, participante_id, nomes, [*lotados, *lideres])


def ve_minha_equipe(supabase, participante_id: str) -> bool:
    """Se o menu mostra a Minha equipe: a pessoa lidera Setor liberado."""
    return bool(setores_sob(carregar_arvore(supabase), participante_id))
