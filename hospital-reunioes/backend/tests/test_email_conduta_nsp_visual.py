"""E-mails do Canal de Conduta e do NSP no design system (issue #2549, ADR 0124).

Os 3 e-mails desta fatia leem cor, peso e raio da variável `visual`, o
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

MOLDE_DA_MOLDURA = (
    "{% block title %}{% endblock %}|{% block header_subtitle %}{% endblock %}|{% block body %}{% endblock %}"
)

MODELOS = sorted(["email_conduta_aviso.html", "email_nsp_aviso.html", "email_nsp_convocacao.html"])

CHEIO = {
    "frase": "Há uma Manifestação nova no Canal de Conduta.",
    "link": "https://app.exemplo/conduta",
    "nome": "Ana Souza",
    "paragrafos": ["Você entrou no Núcleo.", "Confira os membros."],
    "botao": "Abrir a notificação",
    "tipo": "Ordinária",
    "titulo": "Reunião do Núcleo de dezembro",
    "quando": "10/12/2026 às 14:00",
}

# Sem parágrafos e sem `botao`: o aviso do NSP cai no texto padrão do botão.
VAZIO = {k: v for k, v in CHEIO.items() if k != "botao"} | {"paragrafos": []}

CONTEXTOS = {"cheio": CHEIO, "vazio": VAZIO}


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
    html = _renderizar(modelo, CONTEXTOS[contexto])

    pesos = [int(p) for p in re.findall(r"font-weight:\s*(\d+)", html)]
    assert all(p <= 400 for p in pesos), pesos
    assert "bold" not in html.lower()
    for strong in re.findall(r"<strong[^>]*>", html):
        assert "font-weight:400" in strong, strong
    assert "#2B2E7E" not in html.upper()
    assert "999px" not in html
    assert "gradient" not in html.lower()
    # Toda cor do e-mail é um valor do núcleo: nenhum cinza do Tailwind sobra.
    cores = {c.upper() for c in re.findall(r"#[0-9A-Fa-f]{6}\b", html)}
    assert cores <= _cores_do_nucleo(), cores - _cores_do_nucleo()
    raios = set(re.findall(r"border-radius:\s*([^;\"]+)", html))
    assert raios <= {visual_documentos.NUCLEO["raio"], visual_documentos.NUCLEO["raio_pequeno"]}, raios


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


@pytest.mark.parametrize("modelo", MODELOS)
def test_botao_solido_e_avisos_nos_estados_do_nucleo(modelo):
    html = _renderizar(modelo, CHEIO)
    nucleo = visual_documentos.NUCLEO

    botoes = re.findall(r'<a href="[^"]*"\s+style="([^"]*)"', html)
    assert botoes, "o e-mail perdeu o botão"
    for estilo in botoes:
        assert f"background-color:{nucleo['cor_acao']}" in estilo
        assert f"color:{nucleo['cor_texto_sobre_cor']}" in estilo

    # Estes 3 e-mails não têm selo nem caixa de estado hoje; se um aparecer,
    # ele é de um dos cinco estados e tem texto junto.
    for aviso in _avisos(html):
        texto_do_estado = nucleo["estados"][aviso["estado"]]["texto"].upper()
        assert texto_do_estado in aviso["cores"], aviso
        assert aviso["texto"].strip(), "aviso sem texto junto"
