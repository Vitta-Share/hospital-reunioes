"""Transporte falso do envio de e-mail (issue #2497).

Troca só o transporte do `email_service` (Resend, SMTP ou modo de log): o
chamador e o `enviar_email` seguem reais. Cada e-mail que sairia fica em
`enviados`; a resposta padrão é `True` (o transporte aceitou).

`responde(False)` simula o provedor recusando. `responde(funcao)` deixa o teste
decidir por e-mail: a função recebe destinatário, assunto, html e texto, e por
nome só os opcionais que o chamador ligou (`anexos`, `endereco_fora_do_log`,
`assunto_no_log`). O que ela devolve é a resposta do envio; o que ela levanta
sobe para o chamador.
"""

from collections.abc import Callable
from dataclasses import dataclass

from app.services import email_service


@dataclass(frozen=True)
class EmailEnviado:
    destinatario: str
    assunto: str
    html: str
    texto: str
    anexos: list | None = None
    endereco_fora_do_log: bool = False
    assunto_no_log: str | None = None


class TransporteFalso:
    def __init__(self) -> None:
        self.enviados: list[EmailEnviado] = []
        self._resposta: bool | Callable[..., bool] = True

    def responde(self, resposta: bool | Callable[..., bool]) -> "TransporteFalso":
        self._resposta = resposta
        return self

    def __call__(
        self, destinatario, assunto, html_content, texto_fallback, anexos, endereco_fora_do_log, assunto_no_log
    ) -> bool:
        self.enviados.append(
            EmailEnviado(
                destinatario, assunto, html_content, texto_fallback, anexos, endereco_fora_do_log, assunto_no_log
            )
        )
        if not callable(self._resposta):
            return self._resposta
        opcionais = {
            nome: valor
            for nome, valor in (
                ("anexos", anexos),
                ("endereco_fora_do_log", endereco_fora_do_log),
                ("assunto_no_log", assunto_no_log),
            )
            if valor
        }
        return self._resposta(destinatario, assunto, html_content, texto_fallback, **opcionais)


def instalar_transporte_falso(monkeypatch) -> TransporteFalso:
    """Para quem precisa do transporte falso fora de uma fixture ou de um
    teste (um método auxiliar que já recebe o `monkeypatch`)."""
    transporte = TransporteFalso()
    monkeypatch.setattr(email_service, "_transportar", transporte)
    return transporte
