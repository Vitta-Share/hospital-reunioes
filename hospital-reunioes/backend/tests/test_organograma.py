"""O organograma do hospital (issue #2232, ADR 0126).

A árvore mora em `setores` (`responde_a_id`, `visao_liberada`) e os Líderes do
Setor em `setor_lideres`. Os testes daqui provam a parte pura do módulo: quais
Setores ficam sob a pessoa, quem entra na Equipe dela e quais mudanças a aba
recusa.
"""

from __future__ import annotations

from types import SimpleNamespace

from postgrest.exceptions import APIError

from app.dependencies import recorte_das_pendencias_de
from app.services.organograma import (
    Arvore,
    Desativar,
    Mover,
    carregar_arvore,
    equipe,
    registrar,
    setores_sob,
    validar_mudanca,
)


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


def test_lider_de_setor_nao_liberado_nao_ve_e_o_lider_de_cima_ve():
    arvore = _arvore(HOSPITAL, {"posto1": ["P2"], "enfermagem": ["P1"]})

    assert setores_sob(arvore, "P2") == frozenset()
    assert "posto1" in setores_sob(arvore, "P1")


def test_quem_lidera_dois_setores_ve_a_soma():
    arvore = _arvore(
        [*HOSPITAL, ("compras", "diretoria", True), ("almoxarifado", "compras", False)],
        {"enfermagem": ["P1"], "compras": ["P1"]},
    )

    assert setores_sob(arvore, "P1") == {"enfermagem", "posto1", "leitoA", "compras", "almoxarifado"}


def test_setor_com_dois_lideres_da_a_mesma_visao_aos_dois():
    arvore = _arvore(HOSPITAL, {"enfermagem": ["P1", "P3"]})

    assert setores_sob(arvore, "P1") == setores_sob(arvore, "P3") == {"enfermagem", "posto1", "leitoA"}


def test_setor_solto_nao_da_visao_a_ninguem():
    arvore = _arvore([*HOSPITAL, ("nucleo", None, True)], {"nucleo": ["P4"]})

    assert setores_sob(arvore, "P4") == frozenset()


def test_circulo_forcado_termina_sem_repetir():
    arvore = _arvore([("a", "c", True), ("b", "a", False), ("c", "b", False)], {"a": ["P1"]})

    assert setores_sob(arvore, "P1") == {"a", "b", "c"}


# ── A Equipe ────────────────────────────────────────────────────────────────


def test_a_pessoa_nunca_entra_na_propria_equipe():
    arvore = _arvore(HOSPITAL, {"enfermagem": ["P1", "P3"]})
    lotacao = {"P1": "enfermagem", "P3": "enfermagem", "P5": "posto1", "P6": "farmacia"}

    assert equipe(arvore, "P1", lotacao) == {"P3", "P5"}
    assert equipe(arvore, "P3", lotacao) == {"P1", "P5"}


# ── As mudanças que a aba recusa ────────────────────────────────────────────


def test_mover_setor_para_baixo_dele_mesmo_e_recusado_por_fechar_circulo():
    motivo = validar_mudanca(_arvore(HOSPITAL, {}), Mover(setor_id="enfermagem", responde_a_id="leitoA"))

    assert motivo is not None
    assert "abaixo" in motivo


def test_setor_como_pai_dele_mesmo_e_recusado():
    motivo = validar_mudanca(_arvore(HOSPITAL, {}), Mover(setor_id="posto1", responde_a_id="posto1"))

    assert motivo is not None
    assert "ele mesmo" in motivo


def test_mover_para_um_setor_de_outro_ramo_passa():
    assert validar_mudanca(_arvore(HOSPITAL, {}), Mover(setor_id="posto1", responde_a_id="farmacia")) is None


def test_desativar_setor_com_setor_ativo_abaixo_e_recusado():
    motivo = validar_mudanca(_arvore(HOSPITAL, {}), Desativar(setor_id="posto1", pessoas_lotadas=0))

    assert motivo is not None
    assert "Setor ativo abaixo" in motivo


def test_desativar_setor_com_pessoa_lotada_e_recusado():
    motivo = validar_mudanca(_arvore(HOSPITAL, {}), Desativar(setor_id="leitoA", pessoas_lotadas=2))

    assert motivo is not None
    assert "2 pessoas" in motivo


def test_desativar_setor_vazio_e_sem_filho_ativo_passa():
    arvore = _arvore([*HOSPITAL[:3], ("leitoA", "posto1", False)], {})
    inativo = Arvore.montar(
        [
            *({"id": s, "responde_a_id": p, "visao_liberada": v, "ativo": True} for s, p, v in HOSPITAL[:3]),
            {"id": "leitoA", "responde_a_id": "posto1", "visao_liberada": False, "ativo": False},
        ],
        [],
    )

    assert validar_mudanca(arvore, Desativar(setor_id="leitoA", pessoas_lotadas=0)) is None
    assert validar_mudanca(inativo, Desativar(setor_id="posto1", pessoas_lotadas=0)) is None


# ── A borda com o banco ─────────────────────────────────────────────────────


class _Consulta:
    def __init__(self, banco: _Banco, tabela: str):
        self.banco, self.tabela, self.filtros = banco, tabela, {}

    def select(self, _campos: str):
        return self

    def eq(self, coluna: str, valor):
        self.filtros[coluna] = valor
        return self

    def insert(self, linha: dict):
        self.banco.inseridas.append((self.tabela, linha))
        return self

    def execute(self):
        self.banco.consultas.append(self.tabela)
        if self.tabela in self.banco.falha:
            raise APIError({"message": "column does not exist", "code": "42703"})
        linhas = self.banco.linhas.get(self.tabela, [])
        linhas = [linha for linha in linhas if all(linha.get(c) == v for c, v in self.filtros.items())]
        return SimpleNamespace(data=linhas)


class _Banco:
    def __init__(self, linhas: dict[str, list[dict]], falha: tuple[str, ...] = ()):
        self.linhas, self.falha = linhas, falha
        self.consultas: list[str] = []
        self.inseridas: list[tuple[str, dict]] = []

    def table(self, nome: str):
        return _Consulta(self, nome)


BANCO_DO_HOSPITAL = {
    "setores": [{"id": s, "responde_a_id": p, "visao_liberada": v, "ativo": True} for s, p, v in HOSPITAL],
    "setor_lideres": [{"setor_id": "enfermagem", "participante_id": "P1"}],
    "participantes": [{"id": "P1", "ve_hospital_inteiro": False}, {"id": "P9", "ve_hospital_inteiro": True}],
}


def test_carregar_arvore_le_cada_tabela_numa_consulta():
    banco = _Banco(BANCO_DO_HOSPITAL)

    arvore = carregar_arvore(banco)

    assert sorted(banco.consultas) == ["setor_lideres", "setores"]
    assert setores_sob(arvore, "P1") == {"enfermagem", "posto1", "leitoA"}


def test_registrar_grava_quem_o_que_e_o_antes_e_depois():
    banco = _Banco({})

    registrar(banco, autor_id="P9", tipo="mover", alvo="posto1", antes={"responde_a_id": "enfermagem"}, depois={})

    assert banco.inseridas == [
        (
            "organograma_registro",
            {
                "autor_id": "P9",
                "tipo": "mover",
                "alvo": "posto1",
                "antes": {"responde_a_id": "enfermagem"},
                "depois": {},
            },
        )
    ]


# ── O recorte das Pendências carrega a Equipe ───────────────────────────────


def test_o_recorte_carrega_os_setores_sob_a_pessoa_e_a_marca():
    banco = _Banco({**BANCO_DO_HOSPITAL, "reunioes": []})

    lider = recorte_das_pendencias_de(banco, {"id": "P1", "access_profile": "regular"})
    marcado = recorte_das_pendencias_de(banco, {"id": "P9", "access_profile": "regular"})

    assert lider.setores_da_equipe == {"enfermagem", "posto1", "leitoA"}
    assert lider.ve_hospital_inteiro is False
    assert marcado.ve_hospital_inteiro is True
    assert marcado.setores_da_equipe == frozenset()


def test_com_o_organograma_vazio_o_recorte_filtra_igual_a_antes():
    vazio = _Banco({"setores": [], "setor_lideres": [], "participantes": [{"id": "P1"}], "reunioes": []})

    recorte = recorte_das_pendencias_de(vazio, {"id": "P1", "access_profile": "regular"})

    assert recorte.setores_da_equipe == frozenset()
    assert recorte.ve_hospital_inteiro is False
    assert recorte.filtro() == "responsavel_id.eq.P1,co_responsavel_id.eq.P1"


def test_banco_sem_a_migration_nao_derruba_o_recorte():
    sem_migration = _Banco(
        {"participantes": [{"id": "P1"}], "reunioes": []}, falha=("setores", "setor_lideres", "participantes")
    )

    recorte = recorte_das_pendencias_de(sem_migration, {"id": "P1", "access_profile": "regular"})

    assert recorte.setores_da_equipe == frozenset()
    assert recorte.ve_hospital_inteiro is False
    assert recorte.filtro() == "responsavel_id.eq.P1,co_responsavel_id.eq.P1"
