"""Valores visuais dos documentos num lugar só (issue #2544, ADR 0124).

Os PDFs e os e-mails leem cor, peso, raio, fundo e fonte de um módulo do
backend. A chave `VISUAL_NOVO_DOCUMENTOS` escolhe entre o conjunto de hoje e o
do núcleo da marca; desligada, nada muda no que sai.
"""

import json
from pathlib import Path

import pytest
import yaml

from app.config import settings
from app.services import email_service, ouvidoria_relatorio, pdf_generator, reuniao_email_service, visual_documentos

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


# --- O núcleo bate com o tokens.json (ADR 0124, decisão 3) ---------------------

TOKENS = Path(__file__).resolve().parents[3] / "docs" / "design-system" / "tokens.json"


def _valores_do_tokens_json() -> dict:
    """O que cada chave do conjunto do núcleo deve valer, lido do tokens.json."""
    tokens = json.loads(TOKENS.read_text(encoding="utf-8"))
    familia = tokens["tipografia"]["familia"]
    esperado = {
        "peso_forte": tokens["tipografia"]["peso"],
        "raio": tokens["forma"]["raio"],
        "raio_pequeno": tokens["forma"]["raio-pequeno"].split()[0],
        "fonte": familia,
        "fonte_reserva": familia.split(", ", 1)[1],
        "estados": {
            nome: {papel: estado[papel] for papel in ("fundo", "borda", "texto")}
            for nome, estado in tokens["estados"].items()
        },
    }
    for chave in visual_documentos.NUCLEO:
        if chave.startswith("cor_"):
            esperado[chave] = tokens["semanticos"][chave.replace("_", "-")]["valor"]
    return esperado


def test_conjunto_do_nucleo_bate_com_o_tokens_json():
    esperado = _valores_do_tokens_json()
    assert set(visual_documentos.NUCLEO) == set(esperado)
    for chave, valor in esperado.items():
        assert visual_documentos.NUCLEO[chave] == valor, f"{chave} diverge do tokens.json"


def test_chave_nasce_desligada_sem_a_variavel():
    from app.config import Settings

    assert Settings.model_fields["visual_novo_documentos"].default is False


def test_docker_compose_local_liga_a_chave():
    compose = yaml.safe_load((Path(__file__).resolve().parents[2] / "docker-compose.yml").read_text(encoding="utf-8"))
    ambiente = compose["services"]["backend"]["environment"]
    assert "VISUAL_NOVO_DOCUMENTOS=${VISUAL_NOVO_DOCUMENTOS:-1}" in ambiente


def test_conjunto_de_hoje_tem_as_mesmas_chaves_do_nucleo():
    assert set(visual_documentos.ATUAL) == set(visual_documentos.NUCLEO)
    for nome, estado in visual_documentos.NUCLEO["estados"].items():
        assert set(visual_documentos.ATUAL["estados"][nome]) == set(estado)
