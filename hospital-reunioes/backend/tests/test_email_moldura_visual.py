"""Moldura dos e-mails no núcleo da marca (issues #2546 e #2555, ADR 0124).

A `email_base.html`, que os outros e-mails estendem, lê cor, peso, raio e fonte
de `visual`, o conjunto do núcleo.
"""

import re

from jinja2 import ChainableUndefined, Environment, FileSystemLoader

from app.config import settings
from app.services import visual_documentos
from app.services.email_service import TEMPLATES_DIR

MODELOS_QUE_ESTENDEM = sorted(
    caminho.name for caminho in TEMPLATES_DIR.glob("*.html") if "{% extends" in caminho.read_text(encoding="utf-8")
)


def _moldura() -> str:
    ambiente = visual_documentos.registrar(
        Environment(loader=FileSystemLoader(str(TEMPLATES_DIR)), autoescape=True, undefined=ChainableUndefined)
    )
    return ambiente.get_template("email_base.html").render(logo_base64="data:logo")


def test_ha_e_mails_que_estendem_a_moldura():
    assert len(MODELOS_QUE_ESTENDEM) >= 30


def test_moldura_sem_degrade_sombra_negrito_nem_azul_antigo():
    html = _moldura()
    assert "linear-gradient" not in html
    assert "box-shadow" not in html
    assert "#2b2e7e" not in html.lower()
    pesos = [int(peso) for peso in re.findall(r"font-weight\s*:\s*(\d+)", html)]
    assert pesos, "a moldura deveria declarar o peso do rótulo"
    assert max(pesos) <= 400
    assert "font-weight:bold" not in html.replace(" ", "")


def test_moldura_declara_a_fonte_da_marca_com_endereco_absoluto(monkeypatch):
    monkeypatch.setattr(settings, "frontend_url", "https://app.hsm.exemplo/")
    html = _moldura()
    font_face = re.search(r"@font-face\s*\{(.*?)\}", html, re.S)
    assert font_face, "a moldura deveria declarar @font-face"
    assert re.search(r"font-family\s*:\s*'HP Simplified'", font_face.group(1))
    assert "url('https://app.hsm.exemplo/fonts/HPSimplified_Rg.ttf')" in font_face.group(1)
    assert "'HP Simplified', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif" in html
    assert "&#39;" not in html
