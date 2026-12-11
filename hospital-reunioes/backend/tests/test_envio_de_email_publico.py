"""O envio de e-mail público e o transporte falso dos testes (issue #2497).

O `enviar_email` é a porta oficial do envio, com o contrato de sempre (Resend,
depois SMTP, modo de log sem transporte). A fixture `transporte_falso` troca só
o transporte: o chamador e o `enviar_email` seguem reais, e o que sairia fica
anotado em `transporte_falso.enviados`.
"""

from pathlib import Path

import pytest
from email_apoio import EmailEnviado

from app.services import email_service

BACKEND = Path(__file__).resolve().parents[1]
NOME_PRIVADO = "_enviar" + "_email"


class TestEnvioPublico:
    def test_o_email_chega_ao_transporte_com_tudo_o_que_o_chamador_mandou(self, transporte_falso):
        anexos = [("relatorio.pdf", b"%PDF")]

        entregue = email_service.enviar_email(
            "carlos@hsm.br",
            "Ouvidoria: relatório",
            "<p>html</p>",
            "texto",
            anexos,
            endereco_fora_do_log=True,
            assunto_no_log="Ouvidoria",
        )

        assert entregue is True
        assert transporte_falso.enviados == [
            EmailEnviado(
                destinatario="carlos@hsm.br",
                assunto="Ouvidoria: relatório",
                html="<p>html</p>",
                texto="texto",
                anexos=[("relatorio.pdf", b"%PDF")],
                endereco_fora_do_log=True,
                assunto_no_log="Ouvidoria",
            )
        ]

    def test_o_envio_devolve_o_que_o_transporte_responde(self, transporte_falso):
        transporte_falso.responde(False)

        assert email_service.enviar_email("carlos@hsm.br", "Assunto", "<p>html</p>", "texto") is False

    def test_a_resposta_do_teste_recebe_so_os_opcionais_ligados(self, transporte_falso):
        recebidos = []

        def _recusa(destinatario, assunto, html, texto, **opcionais):
            recebidos.append((destinatario, assunto, html, texto, opcionais))
            return False

        transporte_falso.responde(_recusa)

        email_service.enviar_email("a@hsm.br", "Um", "<p>1</p>", "1")
        email_service.enviar_email("b@hsm.br", "Dois", "<p>2</p>", "2", endereco_fora_do_log=True)

        assert recebidos == [
            ("a@hsm.br", "Um", "<p>1</p>", "1", {}),
            ("b@hsm.br", "Dois", "<p>2</p>", "2", {"endereco_fora_do_log": True}),
        ]

    def test_a_falha_da_resposta_sobe_para_o_chamador(self, transporte_falso):
        def _explode(*_a, **_kw):
            raise RuntimeError("provedor fora do ar")

        transporte_falso.responde(_explode)

        with pytest.raises(RuntimeError, match="provedor fora do ar"):
            email_service.enviar_email("carlos@hsm.br", "Assunto", "<p>html</p>", "texto")

    def test_sem_provedor_o_envio_cai_no_modo_de_log_e_devolve_true(self, sem_transporte_de_email, caplog):
        with caplog.at_level("WARNING"):
            entregue = email_service.enviar_email("carlos@hsm.br", "Assunto", "<p>html</p>", "texto")

        assert entregue is True
        assert "[MOCK EMAIL]" in caplog.text


def test_o_nome_privado_do_envio_nao_existe_mais():
    """Ninguém importa nem troca mais o nome privado: o envio tem porta pública
    e os testes trocam o transporte."""
    onde = [
        str(arquivo.relative_to(BACKEND))
        for pasta in ("app", "tests")
        for arquivo in (BACKEND / pasta).rglob("*.py")
        if NOME_PRIVADO in arquivo.read_text(encoding="utf-8")
    ]

    assert onde == []
