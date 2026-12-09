"""Quem vê qual Pendência (ADR 0098, decisão 7; issue #1863).

O recorte sai do vínculo, e não da lista de participantes da Reunião: a pessoa
vê a Pendência de que é responsável ou co-responsável, todas as Pendências das
Reuniões que ela facilita, e o Super admin vê todas. Quem só participou da
Reunião deixa de ver a Pendência dos outros. Nenhum perfil novo em
`access_profile` (ADR 0007).

A Pendência de Reunião do Núcleo segue a ADR 0095: some para quem o Núcleo não
libera (as `ocultas`, inclusive o Super admin e o responsável), e quem o Núcleo
libera vê as Pendências dessas Reuniões como via a Reunião.

A hierarquia soma ao vínculo (issue #2233, ADR 0126, decisões 4 a 7): o Líder
vê a Pendência cujo responsável ou co-responsável está lotado hoje num Setor
sob ele, e quem tem a marca do hospital inteiro vê todas. Os dois só leem e
comentam: as ações seguem o vínculo, e o sigilo do Núcleo vale para eles.

A função é pura: quem chama carrega os dados (`dependencies`) e pergunta aqui.
A Secretária não chega até aqui: as rotas a recusam com 403 antes.
"""

from __future__ import annotations

from dataclasses import dataclass

# Os apelidos do Setor atual do responsável e do co-responsável na consulta das
# listas: o banco casa a lotação de cada um com os Setores da Equipe, e o filtro
# leva os Setores, nunca as pessoas (ADR 0126, decisão 7).
EQUIPE_DO_RESPONSAVEL = "equipe_responsavel"
EQUIPE_DO_CO_RESPONSAVEL = "equipe_co_responsavel"
_EMBUTIDOS = (
    (EQUIPE_DO_RESPONSAVEL, "responsavel_id"),
    (EQUIPE_DO_CO_RESPONSAVEL, "co_responsavel_id"),
)


@dataclass(frozen=True)
class RecorteDasPendencias:
    """O recorte de uma pessoa.

    `reunioes`: as Reuniões cujas Pendências ela vê todas (None = todas, a visão
    do Super admin). `participante_id`: para casar com o responsável e o
    co-responsável. `ocultas`: as Reuniões do Núcleo fora do alcance dela, que
    toda leitura tira.

    `setores_da_equipe` e `ve_hospital_inteiro` vêm do organograma (issue
    #2232, ADR 0126): os Setores sob a pessoa e a marca do hospital inteiro.
    A marca abre a leitura de todas as Pendências, mas `reunioes` continua a
    do vínculo: ela não vira Super admin.
    """

    reunioes: tuple[str, ...] | None
    participante_id: str | None
    ocultas: tuple[str, ...]
    setores_da_equipe: frozenset[str] = frozenset()
    ve_hospital_inteiro: bool = False

    def ve(self, pendencia: dict) -> bool:
        """Se a Pendência está no recorte."""
        if pendencia.get("id_reuniao") in self.ocultas:
            return False
        if self.reunioes is None or self.ve_hospital_inteiro:
            return True
        pid = self.participante_id
        # Token órfão: id None não casa com responsável None.
        if pid is not None and pid in (pendencia.get("responsavel_id"), pendencia.get("co_responsavel_id")):
            return True
        # O Setor atual de quem responde (a view `pendencias_setor_atual`).
        setores = (pendencia.get("responsavel_setor_id"), pendencia.get("co_responsavel_setor_id"))
        if any(s is not None and s in self.setores_da_equipe for s in setores):
            return True
        return pendencia.get("id_reuniao") in self.reunioes

    def _pela_equipe(self) -> bool:
        return bool(self.setores_da_equipe) and self.filtro() is not None

    def filtro(self) -> str | None:
        """O `or` do PostgREST que a consulta aplica. None é sem filtro; texto
        vazio é que nada aparece. As `ocultas` são tiradas à parte
        (`sem_reunioes_ocultas`)."""
        if self.reunioes is None or self.ve_hospital_inteiro:
            return None
        condicoes = []
        if self.participante_id is not None:
            condicoes.append(f"responsavel_id.eq.{self.participante_id}")
            condicoes.append(f"co_responsavel_id.eq.{self.participante_id}")
        if self.reunioes:
            condicoes.append(f"id_reuniao.in.({','.join(self.reunioes)})")
        if self.setores_da_equipe and self.participante_id is not None:
            condicoes.extend(f"{apelido}.not.is.null" for apelido, _ in _EMBUTIDOS)
        return ",".join(condicoes)

    def colunas(self, colunas: str) -> str:
        """As colunas da consulta, com o Setor atual de quem responde embutido
        quando o recorte passa pela Equipe (o `filtro` precisa dele)."""
        if not self._pela_equipe():
            return colunas
        return ",".join(
            [colunas, *(f"{apelido}:participantes!{coluna}(setor_id)" for apelido, coluna in _EMBUTIDOS)]
        )

    def filtros_da_equipe(self) -> list[tuple[str, list[str]]]:
        """Os `in` dos Setores da Equipe nos embutidos: o embutido fica nulo
        quando o Setor atual não está na Equipe, e o `filtro` pede não nulo."""
        if not self._pela_equipe():
            return []
        setores = sorted(self.setores_da_equipe)
        return [(f"{apelido}.setor_id", setores) for apelido, _ in _EMBUTIDOS]


def recorte_das_pendencias(
    participante_id: str | None,
    *,
    super_admin: bool,
    facilitadas: list[str],
    do_nucleo: list[str],
    ocultas: list[str],
    setores_da_equipe: frozenset[str] = frozenset(),
    ve_hospital_inteiro: bool = False,
) -> RecorteDasPendencias:
    """O recorte de quem pede, a partir do vínculo, dos Setores sob a pessoa e
    da marca do hospital inteiro."""
    if participante_id is None:
        return RecorteDasPendencias(reunioes=(), participante_id=None, ocultas=tuple(ocultas))
    if super_admin:
        return RecorteDasPendencias(reunioes=None, participante_id=participante_id, ocultas=tuple(ocultas))
    nucleo_liberado = [i for i in do_nucleo if i not in ocultas]
    reunioes = tuple(dict.fromkeys([*facilitadas, *nucleo_liberado]))
    return RecorteDasPendencias(
        reunioes=reunioes,
        participante_id=participante_id,
        ocultas=tuple(ocultas),
        setores_da_equipe=frozenset(setores_da_equipe),
        ve_hospital_inteiro=ve_hospital_inteiro,
    )
