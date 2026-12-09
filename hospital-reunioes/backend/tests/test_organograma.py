"""O organograma do hospital (issue #2232, ADR 0126).

A árvore mora em `setores` (`responde_a_id`, `visao_liberada`) e os Líderes do
Setor em `setor_lideres`. Os testes daqui provam a parte pura do módulo: quais
Setores ficam sob a pessoa, quem entra na Equipe dela e quais mudanças a aba
recusa.
"""

from __future__ import annotations

from app.services.organograma import Arvore, setores_sob


def _arvore(setores: list[tuple[str, str | None, bool]], lideres: dict[str, list[str]]) -> Arvore:
    """`setores`: (id, setor de cima, visão liberada)."""
    return Arvore.montar(
        [{"id": s, "responde_a_id": pai, "visao_liberada": liberada, "ativo": True} for s, pai, liberada in setores],
        [{"setor_id": setor, "participante_id": p} for setor, pessoas in lideres.items() for p in pessoas],
    )


# Diretoria Médica > Gerência de Enfermagem > Posto 1 > Leito A
#                  > Farmácia
HOSPITAL = [
    ("diretoria", None, True),
    ("enfermagem", "diretoria", True),
    ("posto1", "enfermagem", False),
    ("leitoA", "posto1", False),
    ("farmacia", "diretoria", False),
]


def test_lider_de_setor_liberado_ve_dois_niveis_abaixo():
    arvore = _arvore(HOSPITAL, {"enfermagem": ["P1"]})

    assert setores_sob(arvore, "P1") == {"enfermagem", "posto1", "leitoA"}
