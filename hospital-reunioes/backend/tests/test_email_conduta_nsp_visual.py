"""E-mails do Canal de Conduta e do NSP no design system (issue #2549, ADR 0124).

Os 3 e-mails desta fatia leem cor, peso e raio da variável `visual`. Com a
chave `VISUAL_NOVO_DOCUMENTOS` desligada, o HTML sai igual ao de antes, byte a
byte; ligada, sai nos azuis por papel, botão sólido, avisos nos cinco estados
do núcleo, raio do núcleo e nenhum peso acima de 400. O texto não muda.

A moldura (`email_base.html`) é de outra fatia (#2546): aqui ela vira um molde
mínimo, e o teste olha só o que estes modelos escrevem.
"""

from __future__ import annotations

import hashlib
import re
from html.parser import HTMLParser

import pytest
from jinja2 import ChoiceLoader, DictLoader

from app.config import settings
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

# sha256 do HTML que cada modelo escrevia antes desta fatia (main em 4e47fca4),
# no molde mínimo da moldura. Com a chave desligada, nada pode mudar.
ANTES = {
    "email_conduta_aviso.html:cheio": "577f452c410967f2b93cd44c2df71eae218ba074274f5446085d0a3d24f08a0a",
    "email_conduta_aviso.html:vazio": "577f452c410967f2b93cd44c2df71eae218ba074274f5446085d0a3d24f08a0a",
    "email_nsp_aviso.html:cheio": "704cadd3ad89bfc163e51ba2ee113e8c94034be0c9519f1ae72c6a8607cae7a0",
    "email_nsp_aviso.html:vazio": "5555a5c5d13c326a5fba7e69d216e4021c876f4c13017abb055574eb3f8ae773",
    "email_nsp_convocacao.html:cheio": "9e870d98e6c18725f218ecc44dec768c8ef6efc4f8f5a31e9b5fd3957a720eb6",
    "email_nsp_convocacao.html:vazio": "9e870d98e6c18725f218ecc44dec768c8ef6efc4f8f5a31e9b5fd3957a720eb6",
}


def _renderizar(modelo: str, contexto: dict, *, novo: bool, monkeypatch) -> str:
    monkeypatch.setattr(settings, "visual_novo_documentos", novo)
    ambiente = email_service.jinja_env.overlay(
        loader=ChoiceLoader([DictLoader({"email_base.html": MOLDE_DA_MOLDURA}), email_service.jinja_env.loader])
    )
    return ambiente.get_template(modelo).render(**contexto)


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_chave_desligada_escreve_o_html_de_antes(modelo, contexto, monkeypatch):
    html = _renderizar(modelo, CONTEXTOS[contexto], novo=False, monkeypatch=monkeypatch)
    assert hashlib.sha256(html.encode()).hexdigest() == ANTES[f"{modelo}:{contexto}"]


# --- Chave ligada: só valores do núcleo -------------------------------------


def _cores_do_nucleo() -> set[str]:
    nucleo = visual_documentos.NUCLEO
    cores = {v for k, v in nucleo.items() if k.startswith("cor_")}
    cores |= {cor for estado in nucleo["estados"].values() for cor in estado.values()}
    return {cor.upper() for cor in cores}


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_chave_ligada_nao_tem_negrito_nem_azul_antigo_nem_cinza_do_tailwind(modelo, contexto, monkeypatch):
    html = _renderizar(modelo, CONTEXTOS[contexto], novo=True, monkeypatch=monkeypatch)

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
def test_chave_ligada_botao_solido_e_avisos_nos_estados_do_nucleo(modelo, monkeypatch):
    html = _renderizar(modelo, CHEIO, novo=True, monkeypatch=monkeypatch)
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


# --- O texto não muda --------------------------------------------------------


class _Texto(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.partes: list[str] = []

    def handle_data(self, data):
        self.partes.append(data)


def _texto_visivel(html: str) -> str:
    leitor = _Texto()
    leitor.feed(html)
    return " ".join(" ".join(leitor.partes).split())


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_texto_visivel_e_o_mesmo_com_a_chave_ligada_e_desligada(modelo, contexto, monkeypatch):
    desligada = _renderizar(modelo, CONTEXTOS[contexto], novo=False, monkeypatch=monkeypatch)
    ligada = _renderizar(modelo, CONTEXTOS[contexto], novo=True, monkeypatch=monkeypatch)
    # Só a caixa muda: o botão de chamada sai em maiúsculas com a chave (#2646).
    assert _texto_visivel(ligada).casefold() == _texto_visivel(desligada).casefold()
    assert _texto_visivel(ligada)
