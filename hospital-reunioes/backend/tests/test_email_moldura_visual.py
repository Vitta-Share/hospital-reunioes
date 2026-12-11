"""Moldura dos e-mails no núcleo da marca, atrás da chave (issue #2546, ADR 0124).

A `email_base.html`, que os outros e-mails estendem, lê cor, peso, raio e fonte
de `visual`. Com a chave `VISUAL_NOVO_DOCUMENTOS` desligada, cada e-mail sai
igual ao de antes da fatia: a cópia da moldura de antes fica em
`tests/fixtures/email_base_antes_do_nucleo.html` e serve de régua.
"""

import re
from pathlib import Path

import pytest
from jinja2 import ChainableUndefined, ChoiceLoader, DictLoader, Environment, FileSystemLoader

from app.config import settings
from app.services import visual_documentos
from app.services.email_service import TEMPLATES_DIR

MOLDURA_DE_ANTES = (Path(__file__).parent / "fixtures" / "email_base_antes_do_nucleo.html").read_text(encoding="utf-8")

MODELOS_QUE_ESTENDEM = sorted(
    caminho.name for caminho in TEMPLATES_DIR.glob("*.html") if "{% extends" in caminho.read_text(encoding="utf-8")
)


def _ambiente(moldura_de_antes: bool) -> Environment:
    carregador = FileSystemLoader(str(TEMPLATES_DIR))
    if moldura_de_antes:
        carregador = ChoiceLoader([DictLoader({"email_base.html": MOLDURA_DE_ANTES}), carregador])
    # ChainableUndefined: o teste não monta o contexto de cada e-mail; o que
    # falta sai vazio dos dois lados, e a comparação continua valendo.
    return visual_documentos.registrar(Environment(loader=carregador, autoescape=True, undefined=ChainableUndefined))


def _moldura(monkeypatch, ligada: bool) -> str:
    monkeypatch.setattr(settings, "visual_novo_documentos", ligada)
    return _ambiente(moldura_de_antes=False).get_template("email_base.html").render(logo_base64="data:logo")


def test_ha_e_mails_que_estendem_a_moldura():
    assert len(MODELOS_QUE_ESTENDEM) >= 30


@pytest.mark.parametrize("modelo", MODELOS_QUE_ESTENDEM)
def test_e_mail_sai_igual_ao_de_hoje_com_a_chave_desligada(modelo, monkeypatch):
    monkeypatch.setattr(settings, "visual_novo_documentos", False)
    contexto = {"logo_base64": "data:logo", "nome": "Fulana", "frontend_url": "https://app.exemplo"}
    antes = _ambiente(moldura_de_antes=True).get_template(modelo).render(**contexto)
    depois = _ambiente(moldura_de_antes=False).get_template(modelo).render(**contexto)
    assert depois == antes


def test_moldura_ligada_sem_degrade_sombra_negrito_nem_azul_antigo(monkeypatch):
    html = _moldura(monkeypatch, ligada=True)
    assert "linear-gradient" not in html
    assert "box-shadow" not in html
    assert "#2b2e7e" not in html.lower()
    pesos = [int(peso) for peso in re.findall(r"font-weight\s*:\s*(\d+)", html)]
    assert pesos, "a moldura deveria declarar o peso do rótulo"
    assert max(pesos) <= 400
    assert "font-weight:bold" not in html.replace(" ", "")


def test_moldura_ligada_declara_a_fonte_da_marca_com_endereco_absoluto(monkeypatch):
    monkeypatch.setattr(settings, "frontend_url", "https://app.hsm.exemplo/")
    html = _moldura(monkeypatch, ligada=True)
    font_face = re.search(r"@font-face\s*\{(.*?)\}", html, re.S)
    assert font_face, "a moldura deveria declarar @font-face"
    assert re.search(r"font-family\s*:\s*'HP Simplified'", font_face.group(1))
    assert "url('https://app.hsm.exemplo/fonts/HPSimplified_Rg.ttf')" in font_face.group(1)
    assert "'HP Simplified', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif" in html
    assert "&#39;" not in html


def test_moldura_desligada_nao_declara_a_fonte_da_marca(monkeypatch):
    html = _moldura(monkeypatch, ligada=False)
    assert "@font-face" not in html
    assert "HP Simplified" not in html
