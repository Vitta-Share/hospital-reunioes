"""A Fila de avisos (issue #2498, PRD #2491, ADR 0120).

A Fila opera sobre uma tabela de fila pelo adaptador (nomes das colunas e dos
estados): reivindica a linha, envia pelo envio de e-mail público, agenda a
próxima tentativa e, na terceira falha, marca falha e avisa o admin. Os testes
usam uma tabela com nomes diferentes dos do Núcleo, para provar que é o
adaptador, e não o nome fixo, que diz onde gravar.
"""

from __future__ import annotations

import os
import sys
from datetime import UTC, datetime, timedelta

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.dirname(__file__))

from conduta_apoio import Banco  # noqa: E402

from app.services import fila_de_avisos as fila  # noqa: E402

AGORA = datetime(2026, 11, 16, 13, 0, tzinfo=UTC)

TABELA = fila.Tabela(
    nome="fila_de_teste",
    campos="id, status, tentativas, enviar_a_partir_de",
    pendente="agendada",
    enviando="enviando",
    enviado="enviada",
    falhou="falha",
    situacao="status",
    erro="ultimo_erro",
    enviado_em="enviada_em",
    recusa="O provedor recusou.",
    rotulo="Teste",
)


def _montar(linha: dict) -> fila.Email:
    return fila.Email(para="pessoa@hsm.test", assunto="Assunto", html="<p>Oi</p>", texto="Oi")


def _alerta(linha: dict, erro: str) -> tuple[str, str]:
    return "Falha na fila de teste", f"Linha {linha['id']}: {erro}"


def _banco() -> Banco:
    return Banco(
        {
            "fila_de_teste": [
                {"id": "L1", "status": "agendada", "tentativas": 0, "enviar_a_partir_de": AGORA.isoformat()}
            ],
            "participantes": [
                {"id": "SA", "email": "sa@hsm.test", "access_profile": "super_admin", "ativo": True},
            ],
        }
    )


def _linha(banco: Banco) -> dict:
    return banco.tabelas["fila_de_teste"][0]


def _despachar(banco: Banco, linha: dict, agora: datetime = AGORA) -> str | None:
    return fila.despachar(banco, TABELA, linha, agora, montar=_montar, alerta=_alerta)


class TestReivindicacao:
    def test_duas_rodadas_ao_mesmo_tempo_nao_enviam_a_mesma_linha(self, transporte_falso):
        banco = _banco()
        lida = dict(_linha(banco))
        segunda: list = []

        def _durante_o_envio(*_a, **_kw):
            # Enquanto o provedor responde, a outra rodada leu a mesma linha.
            segunda.append(_despachar(banco, lida))
            return True

        transporte_falso.responde(_durante_o_envio)

        assert _despachar(banco, lida) == "enviada"
        assert segunda == [None]
        assert [e.destinatario for e in transporte_falso.enviados] == ["pessoa@hsm.test"]
        assert _linha(banco)["status"] == "enviada"
        assert _linha(banco)["enviada_em"] == AGORA.isoformat()
        assert _linha(banco)["tentativas"] == 1


class TestEspera:
    @pytest.mark.parametrize(("tentativas", "minutos"), [(1, 5), (2, 15)])
    def test_a_espera_cresce_a_cada_falha(self, tentativas, minutos):
        assert fila.proxima_tentativa(AGORA, tentativas) == AGORA + timedelta(minutes=minutos)

    def test_depois_da_terceira_nao_ha_espera(self):
        assert fila.proxima_tentativa(AGORA, 3) is None

    def test_a_recusa_devolve_a_linha_a_fila_com_a_espera(self, transporte_falso):
        transporte_falso.responde(False)
        banco = _banco()

        assert _despachar(banco, dict(_linha(banco))) == "falha"

        linha = _linha(banco)
        assert linha["status"] == "agendada"
        assert linha["tentativas"] == 1
        assert linha["ultimo_erro"] == "O provedor recusou."
        assert linha["enviar_a_partir_de"] == (AGORA + timedelta(minutes=5)).isoformat()

    def test_o_envio_que_explode_tambem_volta_a_fila(self, transporte_falso):
        def _explode(*_a, **_kw):
            raise RuntimeError("caiu")

        transporte_falso.responde(_explode)
        banco = _banco()

        _despachar(banco, dict(_linha(banco)))

        assert _linha(banco)["status"] == "agendada"
        assert "RuntimeError" in _linha(banco)["ultimo_erro"]


class TestTerceiraFalha:
    def test_a_terceira_falha_marca_falha_e_avisa_o_admin(self, transporte_falso):
        transporte_falso.responde(lambda para, *_a, **_kw: para == "sa@hsm.test")
        banco = _banco()
        _linha(banco)["tentativas"] = 2

        assert _despachar(banco, dict(_linha(banco))) == "falha"

        linha = _linha(banco)
        assert linha["status"] == "falha"
        assert linha["tentativas"] == 3
        alerta = transporte_falso.enviados[-1]
        assert alerta.destinatario == "sa@hsm.test"
        assert alerta.assunto == "Falha na fila de teste"
        assert "Linha L1" in alerta.texto

    def test_a_segunda_falha_nao_avisa_o_admin(self, transporte_falso):
        transporte_falso.responde(False)
        banco = _banco()
        _linha(banco)["tentativas"] = 1

        _despachar(banco, dict(_linha(banco)))

        assert _linha(banco)["status"] == "agendada"
        assert [e.destinatario for e in transporte_falso.enviados] == ["pessoa@hsm.test"]


class TestNaoSaiError:
    def test_o_dominio_que_recusa_a_linha_marca_falha_sem_insistir_nem_avisar(self, transporte_falso):
        def _montar_sem_email(linha):
            raise fila.NaoSaiError("Sem e-mail.")

        banco = _banco()

        desfecho = fila.despachar(banco, TABELA, dict(_linha(banco)), AGORA, montar=_montar_sem_email, alerta=_alerta)

        assert desfecho == "falha"
        assert _linha(banco)["status"] == "falha"
        assert _linha(banco)["ultimo_erro"] == "Sem e-mail."
        assert _linha(banco)["tentativas"] == 1
        assert transporte_falso.enviados == []

    def test_o_que_vem_depois_do_aceite_so_roda_quando_o_provedor_aceita(self, transporte_falso):
        aceitos: list = []

        def _montar_com_depois(linha):
            return fila.Email("pessoa@hsm.test", "A", "<p/>", "t", depois_de_aceito=lambda: aceitos.append(linha["id"]))

        transporte_falso.responde(False)
        banco = _banco()
        fila.despachar(banco, TABELA, dict(_linha(banco)), AGORA, montar=_montar_com_depois, alerta=_alerta)
        assert aceitos == []

        transporte_falso.responde(True)
        fila.despachar(
            banco, TABELA, dict(_linha(banco)), AGORA + timedelta(minutes=5), montar=_montar_com_depois, alerta=_alerta
        )
        assert aceitos == ["L1"]


class _BancoQueCaiNaGravacao(Banco):
    """O UPDATE cai: na reivindicação (`quebra_a_reivindicacao`) ou na
    gravação do desfecho, depois que a linha já está em envio."""

    def __init__(self, *, quebra_a_reivindicacao: bool = False):
        super().__init__(_banco().tabelas)
        self.quebra_a_reivindicacao = quebra_a_reivindicacao

    def table(self, nome):
        consulta = super().table(nome)
        if nome != "fila_de_teste":
            return consulta
        banco = self
        executar = consulta.execute

        def _execute():
            em_envio = banco.tabelas["fila_de_teste"][0]["status"] == "enviando"
            if getattr(consulta, "_atualizar", None) is not None and (banco.quebra_a_reivindicacao or em_envio):
                raise RuntimeError("o banco caiu")
            return executar()

        consulta.execute = _execute
        return consulta


class TestGravacaoQueCai:
    def test_a_reivindicacao_que_cai_nao_envia_nem_sobe_o_erro(self, transporte_falso):
        banco = _BancoQueCaiNaGravacao(quebra_a_reivindicacao=True)

        assert _despachar(banco, dict(_linha(banco))) is None
        assert transporte_falso.enviados == []
        assert _linha(banco)["status"] == "agendada"

    def test_o_aceito_que_nao_grava_fica_em_envio_e_nao_volta_a_fila(self, transporte_falso):
        """O provedor aceitou e o UPDATE caiu: a linha fica em envio, e o job
        não a manda de novo."""
        banco = _BancoQueCaiNaGravacao()

        assert _despachar(banco, dict(_linha(banco))) == "enviada"
        assert _linha(banco)["status"] == "enviando"

        fila.despachar_pendentes(banco, TABELA, AGORA + timedelta(minutes=10), montar=_montar, alerta=_alerta)
        assert [e.destinatario for e in transporte_falso.enviados] == ["pessoa@hsm.test"]

    def test_a_recusa_que_nao_grava_nao_sobe_o_erro(self, transporte_falso):
        transporte_falso.responde(False)
        banco = _BancoQueCaiNaGravacao()

        assert _despachar(banco, dict(_linha(banco))) == "falha"
        assert _linha(banco)["status"] == "enviando"


class TestEnderecoForaDoLog:
    @pytest.mark.parametrize("fora", [True, False])
    def test_o_email_leva_ao_envio_o_endereco_fora_do_log(self, transporte_falso, fora):
        def _montar_de_fora(linha):
            return fila.Email("quem@fora.test", "A", "<p/>", "t", endereco_fora_do_log=fora)

        banco = _banco()
        fila.despachar(banco, TABELA, dict(_linha(banco)), AGORA, montar=_montar_de_fora, alerta=_alerta)

        assert [e.endereco_fora_do_log for e in transporte_falso.enviados] == [fora]
