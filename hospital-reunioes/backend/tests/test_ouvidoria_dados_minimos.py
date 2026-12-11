"""A conferência dos Dados mínimos do Encaminhar (issue #2369, PRD #2367, ADR 0125).

Módulo puro: entra a manifestação, a leitura do agente quando houver, os
destinos e o que o ouvidor completou ou marcou como "Não informado pelo
manifestante"; sai o que está preenchido, o que falta e o que ficou não
informado, com o motivo. É a regra única que decide se o Encaminhar envia
direto, abre a janela COMPLETAR PARA ENCAMINHAR ou fica bloqueado.
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.services import ouvidoria_dados_minimos as dm  # noqa: E402

RELATO = "A enfermagem trocou a medicação do meu pai no quarto 412 e ninguém avisou o médico."


def _manifestacao(**overrides) -> dict:
    """Uma manifestação com tudo o que o Núcleo pede."""
    base = {
        "relato_integral": RELATO,
        "paciente_nome": "Ana Maria Souza",
        "paciente_nascimento": "1948-03-02",
        "manifestante_nome": "Joana da Silva",
        "manifestante_vinculo": "acompanhante",
        "anonimo": False,
        "data_ocorrencia": "2026-11-12",
        "setor": "Internacao",
        "local_informado": None,
        "profissionais": None,
    }
    return base | overrides


def _faltando(conferencia) -> list[str]:
    return [campo.campo for campo in conferencia.faltando]


class TestNucleo:
    def test_dados_minimos_completos_liberam_o_envio_direto(self):
        conferencia = dm.conferir(_manifestacao(), [dm.NUCLEO])

        assert conferencia.faltando == []
        assert conferencia.pode_enviar is True
        assert conferencia.preenchidos["paciente"] == {
            "nome": "Ana Maria Souza",
            "nascimento": "1948-03-02",
            "atendimento": None,
        }
        assert conferencia.preenchidos["data"] == "2026-11-12"
        assert conferencia.preenchidos["setor"] == "Internacao"
        assert conferencia.preenchidos["fato"] == RELATO

    def test_falta_so_o_que_a_manifestacao_nao_traz(self):
        manifestacao = _manifestacao(data_ocorrencia=None, paciente_nascimento=None)

        conferencia = dm.conferir(manifestacao, [dm.NUCLEO])

        assert _faltando(conferencia) == ["paciente", "data"]
        assert conferencia.pode_enviar is False

    def test_cada_campo_que_falta_traz_rotulo_e_dica(self):
        manifestacao = _manifestacao(
            data_ocorrencia=None, paciente_nome=None, paciente_nascimento=None, setor=None, relato_integral=""
        )

        conferencia = dm.conferir(manifestacao, [dm.NUCLEO])

        dicas = {campo.campo: campo.dica for campo in conferencia.faltando}
        assert dicas["fato"] == "Descreva o fato: o que foi feito ou deixado de fazer."
        assert dicas["paciente"] == "Nome e data de nascimento, ou o número do atendimento."
        assert "noite de 12/11" in dicas["data"]
        assert all(campo.rotulo for campo in conferencia.faltando)

    def test_paciente_por_nome_e_nascimento(self):
        manifestacao = _manifestacao(paciente_nome=None, paciente_nascimento=None)

        conferencia = dm.conferir(
            manifestacao, [dm.NUCLEO], completados={"paciente": {"nome": "Ana", "nascimento": "1948-03-02"}}
        )

        assert "paciente" not in _faltando(conferencia)

    def test_paciente_so_com_o_nome_ainda_falta(self):
        manifestacao = _manifestacao(paciente_nascimento=None)

        conferencia = dm.conferir(manifestacao, [dm.NUCLEO])

        assert _faltando(conferencia) == ["paciente"]

    def test_paciente_pelo_numero_do_atendimento(self):
        manifestacao = _manifestacao(paciente_nome=None, paciente_nascimento=None)

        conferencia = dm.conferir(manifestacao, [dm.NUCLEO], completados={"paciente": {"atendimento": "A-123456"}})

        assert conferencia.pode_enviar is True
        assert conferencia.preenchidos["paciente"]["atendimento"] == "A-123456"

    def test_o_completado_soma_ao_que_a_manifestacao_traz(self):
        manifestacao = _manifestacao(paciente_nascimento=None)

        conferencia = dm.conferir(manifestacao, [dm.NUCLEO], completados={"paciente": {"nascimento": "1948-03-02"}})

        assert conferencia.preenchidos["paciente"]["nome"] == "Ana Maria Souza"
        assert conferencia.pode_enviar is True

    def test_quem_manifesta_sobre_si_e_o_paciente(self):
        manifestacao = _manifestacao(
            paciente_nome=None, manifestante_vinculo="paciente", manifestante_nome="Joana da Silva"
        )

        conferencia = dm.conferir(manifestacao, [dm.NUCLEO])

        assert conferencia.preenchidos["paciente"]["nome"] == "Joana da Silva"
        assert conferencia.pode_enviar is True

    def test_data_aceita_periodo_aproximado(self):
        manifestacao = _manifestacao(data_ocorrencia=None)

        conferencia = dm.conferir(manifestacao, [dm.NUCLEO], completados={"data": "noite de 12/11"})

        assert conferencia.preenchidos["data"] == "noite de 12/11"
        assert conferencia.pode_enviar is True

    def test_leitura_do_agente_sem_fato_concreto_pede_o_fato(self):
        conferencia = dm.conferir(
            _manifestacao(relato_integral="Atendimento péssimo."), [dm.NUCLEO], leitura={"fato": False}
        )

        assert _faltando(conferencia) == ["fato"]


class TestNaoInformado:
    def test_nao_informado_com_motivo_libera_o_envio(self):
        manifestacao = _manifestacao(data_ocorrencia=None)

        conferencia = dm.conferir(
            manifestacao, [dm.NUCLEO], nao_informados={"data": "O manifestante não lembra o dia."}
        )

        assert conferencia.pode_enviar is True
        assert conferencia.nao_informados == {"data": "O manifestante não lembra o dia."}
        assert "data" not in conferencia.preenchidos

    def test_nao_informado_sem_motivo_bloqueia(self):
        manifestacao = _manifestacao(data_ocorrencia=None)

        conferencia = dm.conferir(manifestacao, [dm.NUCLEO], nao_informados={"data": "   "})

        assert conferencia.pode_enviar is False
        assert _faltando(conferencia) == ["data"]
        assert conferencia.nao_informados == {}

    def test_marca_em_campo_preenchido_nao_vale(self):
        conferencia = dm.conferir(_manifestacao(), [dm.NUCLEO], nao_informados={"data": "Não lembra."})

        assert conferencia.nao_informados == {}
        assert conferencia.preenchidos["data"] == "2026-11-12"

    def test_motivo_vira_uma_linha(self):
        manifestacao = _manifestacao(data_ocorrencia=None)

        conferencia = dm.conferir(manifestacao, [dm.NUCLEO], nao_informados={"data": "Não lembra\n o dia"})

        assert conferencia.nao_informados == {"data": "Não lembra o dia"}


class TestDestinos:
    def test_canal_pede_o_profissional_e_nao_o_paciente(self):
        manifestacao = _manifestacao(paciente_nome=None, paciente_nascimento=None)

        conferencia = dm.conferir(manifestacao, [dm.CANAL])

        assert _faltando(conferencia) == ["profissional"]

    def test_profissional_pelas_tres_formas(self):
        for valor in ("Dr. Fulano", "a técnica de enfermagem de cabelo curto", "UTI, turno da noite"):
            conferencia = dm.conferir(_manifestacao(), [dm.CANAL], completados={"profissional": valor})
            assert conferencia.preenchidos["profissional"] == valor

    def test_os_dois_destinos_pedem_os_campos_comuns_uma_vez(self):
        manifestacao = _manifestacao(data_ocorrencia=None, setor=None, paciente_nome=None, paciente_nascimento=None)

        conferencia = dm.conferir(manifestacao, [dm.NUCLEO, dm.CANAL])

        assert _faltando(conferencia) == ["paciente", "profissional", "data", "setor"]

    def test_nenhum_campo_de_dano_ou_consequencia_e_pedido(self):
        vazia = {campo: None for campo in _manifestacao()} | {"relato_integral": ""}

        conferencia = dm.conferir(vazia, [dm.NUCLEO, dm.CANAL])

        textos = " ".join(f"{c.campo} {c.rotulo} {c.dica}" for c in conferencia.faltando).lower()
        assert "dano" not in textos
        assert "consequência" not in textos
        assert {c.campo for c in conferencia.faltando} == {"paciente", "profissional", "data", "setor", "fato"}
