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

from collections.abc import Iterable
from dataclasses import dataclass, field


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
