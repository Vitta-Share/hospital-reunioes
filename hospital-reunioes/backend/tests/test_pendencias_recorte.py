"""Quem vê qual Pendência, papel por papel (ADR 0098, decisão 7; issue #1863).

A função de recorte é pura: recebe quem é a pessoa (id, se é Super admin, as
Reuniões que ela facilita e o que o Núcleo libera) e responde se uma Pendência
está no recorte dela, e qual filtro a consulta do banco aplica. As rotas e o
Conector só carregam esses dados e perguntam a ela.
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.services.pendencias_recorte import recorte_das_pendencias  # noqa: E402


def pendencia(
    responsavel_id: str | None,
    *,
    co_responsavel_id: str | None = None,
    id_reuniao: str = "R1",
    responsavel_setor_id: str | None = None,
    co_responsavel_setor_id: str | None = None,
) -> dict:
    return {
        "id_acao": "A1",
        "responsavel_id": responsavel_id,
        "co_responsavel_id": co_responsavel_id,
        "id_reuniao": id_reuniao,
        "responsavel_setor_id": responsavel_setor_id,
        "co_responsavel_setor_id": co_responsavel_setor_id,
    }


def recorte(
    participante_id: str | None,
    *,
    super_admin: bool = False,
    facilitadas: list[str] = (),
    do_nucleo: list[str] = (),
    ocultas: list[str] = (),
    setores_da_equipe: frozenset[str] = frozenset(),
    ve_hospital_inteiro: bool = False,
):
    return recorte_das_pendencias(
        participante_id,
        super_admin=super_admin,
        facilitadas=list(facilitadas),
        do_nucleo=list(do_nucleo),
        ocultas=list(ocultas),
        setores_da_equipe=setores_da_equipe,
        ve_hospital_inteiro=ve_hospital_inteiro,
    )


class TestQuemVe:
    def test_responsavel_ve_a_propria_pendencia(self):
        assert recorte("ana").ve(pendencia("ana")) is True

    def test_co_responsavel_ve_a_pendencia_que_divide(self):
        assert recorte("carla").ve(pendencia("externo", co_responsavel_id="carla")) is True

    def test_participante_sem_vinculo_nao_ve_a_pendencia_de_outra_pessoa(self):
        assert recorte("bruno").ve(pendencia("ana")) is False

    def test_facilitador_ve_todas_as_pendencias_da_reuniao_que_facilitou(self):
        facilitador = recorte("fabio", facilitadas=["R1"])

        assert facilitador.ve(pendencia("ana", id_reuniao="R1")) is True
        assert facilitador.ve(pendencia("bruno", id_reuniao="R1")) is True
        assert facilitador.ve(pendencia("ana", id_reuniao="R2")) is False

    def test_super_admin_ve_todas(self):
        assert recorte("admin", super_admin=True).ve(pendencia("ana", id_reuniao="R9")) is True

    def test_super_admin_nao_ve_a_pendencia_do_nucleo_que_o_nucleo_esconde(self):
        admin = recorte("admin", super_admin=True, do_nucleo=["N1"], ocultas=["N1"])

        assert admin.ve(pendencia("ana", id_reuniao="N1")) is False
        assert admin.ve(pendencia("ana", id_reuniao="R1")) is True

    def test_responsavel_de_fora_do_nucleo_nao_ve_a_pendencia_do_nucleo(self):
        assert recorte("ana", do_nucleo=["N1"], ocultas=["N1"]).ve(pendencia("ana", id_reuniao="N1")) is False

    def test_quem_o_nucleo_libera_ve_as_pendencias_das_reunioes_do_nucleo(self):
        membro = recorte("nina", do_nucleo=["N1"], ocultas=[])

        assert membro.ve(pendencia("ana", id_reuniao="N1")) is True
        assert membro.ve(pendencia("ana", id_reuniao="R1")) is False

    def test_sem_participante_nao_ve_nem_a_pendencia_sem_responsavel(self):
        """Token órfão: id None não pode casar com responsável None."""
        assert recorte(None).ve(pendencia(None)) is False


class TestFiltroDaConsulta:
    def test_super_admin_nao_tem_filtro(self):
        assert recorte("admin", super_admin=True).filtro() is None

    def test_regular_filtra_por_responsavel_co_responsavel_e_reunioes_facilitadas(self):
        assert recorte("fabio", facilitadas=["R1", "R2"]).filtro() == (
            "responsavel_id.eq.fabio,co_responsavel_id.eq.fabio,id_reuniao.in.(R1,R2)"
        )

    def test_sem_reuniao_facilitada_fica_so_o_vinculo_da_pessoa(self):
        assert recorte("ana").filtro() == "responsavel_id.eq.ana,co_responsavel_id.eq.ana"

    def test_sem_participante_o_filtro_e_vazio_e_nada_aparece(self):
        assert recorte(None).filtro() == ""


class TestLiderVeAEquipe:
    """ADR 0126, decisões 4 a 7: a hierarquia soma ao vínculo."""

    def test_lider_ve_a_pendencia_do_responsavel_lotado_num_setor_sob_ele(self):
        lider = recorte("lara", setores_da_equipe=frozenset({"S-ENF", "S-UTI"}))

        assert lider.ve(pendencia("ana", responsavel_setor_id="S-UTI")) is True

    def test_lider_ve_a_pendencia_do_co_responsavel_lotado_num_setor_sob_ele(self):
        lider = recorte("lara", setores_da_equipe=frozenset({"S-UTI"}))

        assert lider.ve(pendencia("externo", co_responsavel_id="ana", co_responsavel_setor_id="S-UTI")) is True

    def test_lider_nao_ve_quem_esta_lotado_fora_da_equipe_nem_quem_nao_tem_setor(self):
        lider = recorte("lara", setores_da_equipe=frozenset({"S-UTI"}))

        assert lider.ve(pendencia("bruno", responsavel_setor_id="S-FARMACIA")) is False
        assert lider.ve(pendencia("carla")) is False

    def test_lider_nao_ve_a_pendencia_da_equipe_na_reuniao_oculta_do_nucleo(self):
        lider = recorte("lara", ocultas=["N1"], setores_da_equipe=frozenset({"S-UTI"}))

        assert lider.ve(pendencia("ana", id_reuniao="N1", responsavel_setor_id="S-UTI")) is False

    def test_a_marca_ve_todas_menos_as_ocultas_do_nucleo(self):
        marcado = recorte("mario", do_nucleo=["N1"], ocultas=["N1"], ve_hospital_inteiro=True)

        assert marcado.ve(pendencia("ana", id_reuniao="R9")) is True
        assert marcado.ve(pendencia("ana", id_reuniao="N1")) is False
        assert marcado.filtro() is None

    def test_a_marca_nao_vira_super_admin(self):
        """A marca abre a leitura; as Reuniões e as ações seguem o vínculo."""
        assert recorte("mario", ve_hospital_inteiro=True).reunioes == ()


class TestFiltroDaEquipe:
    def test_o_filtro_do_lider_soma_a_equipe_ao_vinculo(self):
        lider = recorte("lara", facilitadas=["R1"], setores_da_equipe=frozenset({"S-UTI"}))

        assert lider.filtro() == (
            "responsavel_id.eq.lara,co_responsavel_id.eq.lara,id_reuniao.in.(R1),"
            "equipe_responsavel.not.is.null,equipe_co_responsavel.not.is.null"
        )
        assert lider.colunas("id_acao") == (
            "id_acao,equipe_responsavel:participantes!responsavel_id(setor_id),"
            "equipe_co_responsavel:participantes!co_responsavel_id(setor_id)"
        )
        assert lider.filtros_da_equipe() == [
            ("equipe_responsavel.setor_id", ["S-UTI"]),
            ("equipe_co_responsavel.setor_id", ["S-UTI"]),
        ]

    def test_sem_equipe_a_consulta_nao_muda(self):
        assert recorte("ana").colunas("id_acao") == "id_acao"
        assert recorte("ana").filtros_da_equipe() == []

    def test_a_equipe_de_500_pessoas_vai_ao_banco_como_setores(self):
        """ADR 0126, decisão 7: a Equipe do topo tem perto de 500 pessoas e a
        lista delas estouraria a URL. O filtro leva só os Setores."""
        setores = frozenset(f"S{n:03d}" for n in range(40))
        lider = recorte("lara", setores_da_equipe=setores)
        enviado = lider.filtro() + lider.colunas("*") + repr(lider.filtros_da_equipe())

        assert "S039" in enviado
        assert len(enviado) < 2000
