"""Valores visuais dos documentos num lugar só (issue #2544, ADR 0124).

Os PDFs e os e-mails leem cor, peso, raio, fundo e fonte de um módulo do
backend. A chave `VISUAL_NOVO_DOCUMENTOS` escolhe entre o conjunto de hoje e o
do núcleo da marca; desligada, nada muda no que sai.
"""

import pytest

from app.config import settings
from app.services import email_service, ouvidoria_relatorio, pdf_generator, reuniao_email_service

AMBIENTES_DOS_MODELOS = {
    "pdf": pdf_generator.env,
    "e-mail": email_service.jinja_env,
    "e-mail de reunião": reuniao_email_service._env,
    "relatório da ouvidoria": ouvidoria_relatorio._jinja,
}


@pytest.mark.parametrize("nome", AMBIENTES_DOS_MODELOS)
def test_modelo_usa_o_visual_de_hoje_com_a_chave_desligada(nome, monkeypatch):
    monkeypatch.setattr(settings, "visual_novo_documentos", False)
    modelo = AMBIENTES_DOS_MODELOS[nome].from_string(
        "{{ visual.cor_acao }} {{ visual.peso_forte }} {{ visual.estados.critico.texto }}"
    )
    assert modelo.render() == "#2558A0 700 #991B1B"


@pytest.mark.parametrize("nome", AMBIENTES_DOS_MODELOS)
def test_modelo_usa_o_nucleo_da_marca_com_a_chave_ligada(nome, monkeypatch):
    monkeypatch.setattr(settings, "visual_novo_documentos", True)
    modelo = AMBIENTES_DOS_MODELOS[nome].from_string(
        "{{ visual.cor_acao }} {{ visual.peso_forte }} {{ visual.estados.critico.texto }}"
    )
    assert modelo.render() == "#1E4694 400 #5D0004"
