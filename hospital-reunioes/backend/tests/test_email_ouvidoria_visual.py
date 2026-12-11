"""E-mails da Ouvidoria no design system (issue #2548, ADR 0124).

Os 17 `email_ouvidoria_*` leem cor, peso e raio da variável `visual`, o
conjunto do núcleo (desde a virada, issue #2555, o único): azuis por papel,
botão sólido, avisos nos cinco estados do núcleo, raio do núcleo e nenhum peso
acima de 400.

A moldura (`email_base.html`) é de outra fatia (#2546): aqui ela vira um molde
mínimo, e o teste olha só o que estes modelos escrevem.
"""

from __future__ import annotations

import re
from html.parser import HTMLParser

import pytest
from jinja2 import ChoiceLoader, DictLoader

from app.services import email_service, visual_documentos
from app.services.ouvidoria_notificacoes import AVISO_ATENCAO, AVISO_URGENTE, faixa_da_gravidade

MOLDE_DA_MOLDURA = (
    "{% block title %}{% endblock %}|{% block header_subtitle %}{% endblock %}|{% block body %}{% endblock %}"
)

# Os estados do núcleo que cada e-mail mostra no contexto cheio (faixa de
# gravidade crítica, aviso urgente, sigilo, prorrogação aprovada), pelo que
# cada aviso significa.
ESTADOS_NO_CHEIO = {
    "email_ouvidoria_acuse.html": set(),
    "email_ouvidoria_aviso_admin.html": set(),
    "email_ouvidoria_caso_base.html": {"critico"},
    "email_ouvidoria_ciencia_elogio.html": {"sucesso"},
    "email_ouvidoria_ciencia_nsp.html": set(),
    "email_ouvidoria_cobranca_nsp.html": set(),
    "email_ouvidoria_degrau.html": {"critico"},
    "email_ouvidoria_devolvido.html": {"critico", "atencao"},
    "email_ouvidoria_elogio_entregue.html": set(),
    "email_ouvidoria_encerramento.html": set(),
    # A interpretação da Ouvidoria (o bloco violeta) vira Informação.
    "email_ouvidoria_nova_demanda.html": {"critico", "informacao"},
    "email_ouvidoria_prazo_rompido.html": {"critico"},
    "email_ouvidoria_prorrogacao_decidida.html": {"critico", "sucesso"},
    "email_ouvidoria_prorrogacao_solicitada.html": {"critico", "informacao"},
    "email_ouvidoria_redirecionamento_area.html": set(),
    "email_ouvidoria_relatorio.html": {"atencao"},
    "email_ouvidoria_sem_titular.html": {"critico"},
}
MODELOS = sorted(ESTADOS_NO_CHEIO)

BLOCOS = [
    {"chave": "resumo", "rotulo": "Resumo", "texto": "Paciente esperou três horas."},
    {"chave": "relato_integral", "rotulo": "Relato", "texto": "Cheguei às 8h e só fui atendido às 11h."},
    {"chave": "interpretacao", "rotulo": "Leitura da Ouvidoria", "texto": "Demora na triagem."},
]

CHEIO = {
    "protocolo": "2026-0042",
    "setor": "CTI",
    "vencimento": "20/12/2026 17:00",
    "rotulo_prazo": "vence em 2 dias úteis",
    "faixa": faixa_da_gravidade("critico"),
    "destinatario_nome": "Ana Souza",
    "categoria": "Atendimento",
    "aviso": "Caso anônimo: não tente identificar quem manifestou.",
    "blocos": BLOCOS,
    "identificacao": "Joana da Silva",
    "paciente": "José da Silva",
    "link": "https://app.exemplo/ouvidoria-setor?token=abc",
    "assunto": "Ouvidoria 2026-0042: prazo vence amanhã",
    "abertura": "O prazo desta manifestação vence amanhã.",
    "detalhe": "O gestor já foi avisado.",
    "extrato": "Paciente relata demora no atendimento.",
    "sigiloso": True,
    "rotulo_botao": "Responder a demanda",
    "motivo": "O caso é da Farmácia.",
    "aprovada": True,
    "solicitante_nome": "Bruno Lima",
    "dias_pedidos": "5 dias úteis",
    "prazo_proposto": "27/12/2026 17:00",
    "justificativa": "Aguardando o prontuário.",
    "gestor_nome": "Carla Dias",
    "no_modulo": True,
    "prazo": "21/12/2026",
    "responsavel": "Diego Rocha",
    "nota": "A equipe foi muito atenciosa.",
    "mensagem": "Seu elogio foi entregue à equipe.",
    "desfecho": "A área revisou o fluxo da triagem.",
    "canal_para_voltar": "https://hospital.exemplo/ouvidoria",
    "periodo": "novembro de 2026",
    "total": 42,
    "avisos": ["O canal telefone não tem dados de novembro."],
    "texto": "Falha no envio de 2 e-mails.\nCaso 2026-0042",
}

OUTRO = {
    **CHEIO,
    "faixa": faixa_da_gravidade("medio"),
    "aprovada": False,
    "no_modulo": False,
}

VAZIO = {
    **CHEIO,
    "faixa": None,
    "rotulo_prazo": None,
    "aviso": None,
    "blocos": [],
    "identificacao": None,
    "paciente": None,
    "link": None,
    "detalhe": None,
    "extrato": None,
    "sigiloso": False,
    "motivo": None,
    "aprovada": False,
    "no_modulo": False,
    "desfecho": None,
    "avisos": [],
}

CONTEXTOS = {"cheio": CHEIO, "outro": OUTRO, "vazio": VAZIO}

# O degrau recebe o aviso como as cores do tom (dict), não como frase.
AVISO_DO_DEGRAU = {"cheio": AVISO_URGENTE, "outro": AVISO_ATENCAO, "vazio": AVISO_ATENCAO}


def _contexto(modelo: str, nome: str) -> dict:
    contexto = dict(CONTEXTOS[nome])
    if modelo == "email_ouvidoria_degrau.html":
        contexto["aviso"] = AVISO_DO_DEGRAU[nome]
    return contexto


def _curto(modelo: str) -> str:
    return modelo.removeprefix("email_ouvidoria_").removesuffix(".html")


def _renderizar(modelo: str, contexto: dict) -> str:
    ambiente = email_service.jinja_env.overlay(
        loader=ChoiceLoader([DictLoader({"email_base.html": MOLDE_DA_MOLDURA}), email_service.jinja_env.loader])
    )
    return ambiente.get_template(modelo).render(**contexto)


# --- Só valores do núcleo -----------------------------------------------------


def _cores_do_nucleo() -> set[str]:
    nucleo = visual_documentos.NUCLEO
    cores = {v for k, v in nucleo.items() if k.startswith("cor_")}
    cores |= {cor for estado in nucleo["estados"].values() for cor in estado.values()}
    return {cor.upper() for cor in cores}


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_nao_tem_negrito_nem_azul_antigo_nem_cinza_do_tailwind(modelo, contexto):
    html = _renderizar(modelo, _contexto(modelo, contexto))

    pesos = [int(p) for p in re.findall(r"font-weight:\s*(\d+)", html)]
    assert all(p <= 400 for p in pesos), pesos
    assert "bold" not in html.lower()
    # O <strong> fica no HTML, com o peso do núcleo escrito nele.
    for strong in re.findall(r"<strong[^>]*>", html):
        assert "font-weight:400" in strong, strong
    assert "#2B2E7E" not in html.upper()
    assert "999px" not in html
    assert "gradient" not in html.lower()
    # Toda cor do e-mail é um valor do núcleo: nenhum cinza do Tailwind sobra.
    cores = {c.upper() for c in re.findall(r"#[0-9A-Fa-f]{6}\b", html)}
    assert cores <= _cores_do_nucleo(), cores - _cores_do_nucleo()
    raios = {r for valor in re.findall(r"border-radius:\s*([^;\"]+)", html) for r in valor.split()}
    assert raios <= {visual_documentos.NUCLEO["raio"], visual_documentos.NUCLEO["raio_pequeno"], "0"}, raios


class _Avisos(HTMLParser):
    """Junta cada elemento com fundo de estado do núcleo, as cores dentro dele e o texto."""

    def __init__(self, fundos: dict[str, str]) -> None:
        super().__init__()
        self._fundos = fundos
        self._pilha: list[tuple[str, dict | None]] = []
        self.avisos: list[dict] = []

    def handle_starttag(self, tag, attrs):
        if tag in {"br", "img", "meta"}:
            return
        estilo = dict(attrs).get("style") or ""
        fundo = re.search(r"background(?:-color)?:\s*(#[0-9A-Fa-f]{6})", estilo)
        aviso = None
        if fundo and fundo.group(1).upper() in self._fundos:
            aviso = {"estado": self._fundos[fundo.group(1).upper()], "cores": set(), "texto": ""}
            self.avisos.append(aviso)
        cor = re.search(r"(?:^|;)\s*color:\s*(#[0-9A-Fa-f]{6})", estilo)
        for _, aberto in self._pilha + [(tag, aviso)]:
            if aberto is not None and cor:
                aberto["cores"].add(cor.group(1).upper())
        self._pilha.append((tag, aviso))

    def handle_endtag(self, tag):
        for i in range(len(self._pilha) - 1, -1, -1):
            if self._pilha[i][0] == tag:
                del self._pilha[i:]
                return

    def handle_data(self, data):
        for _, aberto in self._pilha:
            if aberto is not None:
                aberto["texto"] += data


def _avisos(html: str) -> list[dict]:
    fundos = {e["fundo"].upper(): nome for nome, e in visual_documentos.NUCLEO["estados"].items()}
    leitor = _Avisos(fundos)
    leitor.feed(html)
    return leitor.avisos


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_cada_aviso_usa_um_estado_do_nucleo_com_texto_junto(modelo, contexto):
    html = _renderizar(modelo, _contexto(modelo, contexto))
    nucleo = visual_documentos.NUCLEO

    avisos = _avisos(html)
    for aviso in avisos:
        assert nucleo["estados"][aviso["estado"]]["texto"].upper() in aviso["cores"], aviso
        assert aviso["texto"].strip(), "aviso sem texto junto"

    if contexto == "cheio":
        assert {aviso["estado"] for aviso in avisos} == ESTADOS_NO_CHEIO[modelo]


def test_faixa_da_gravidade_e_degrau_seguem_o_estado_pelo_significado():
    """Crítico, alto, médio e baixo descem a escala dos estados; o aviso do
    degrau é Atenção antes de vencer e Crítico depois."""
    esperado = {"critico": "critico", "alto": "alerta", "medio": "atencao", "baixo": "informacao"}
    for gravidade, estado in esperado.items():
        contexto = {**VAZIO, "faixa": faixa_da_gravidade(gravidade)}
        html = _renderizar("email_ouvidoria_caso_base.html", contexto)
        assert [a["estado"] for a in _avisos(html)] == [estado], gravidade

    for aviso, estado in ((AVISO_ATENCAO, "atencao"), (AVISO_URGENTE, "critico")):
        contexto = {**VAZIO, "aviso": aviso}
        html = _renderizar("email_ouvidoria_degrau.html", contexto)
        assert [a["estado"] for a in _avisos(html)] == [estado]
