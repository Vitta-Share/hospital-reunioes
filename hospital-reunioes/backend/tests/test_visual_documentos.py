"""Valores visuais dos documentos num lugar só (issue #2544, ADR 0124).

Os PDFs e os e-mails leem cor, peso, raio, fundo e fonte de um módulo do
backend. Desde a virada (issue #2555) o conjunto do núcleo da marca é o único:
sem a chave `VISUAL_NOVO_DOCUMENTOS` e sem o conjunto de valores de antes.
"""

import json
import re
from pathlib import Path

import pytest

from app.services import email_service, ouvidoria_relatorio, pdf_generator, reuniao_email_service, visual_documentos

AMBIENTES_DOS_MODELOS = {
    "pdf": pdf_generator.env,
    "e-mail": email_service.jinja_env,
    "e-mail de reunião": reuniao_email_service._env,
    "relatório da ouvidoria": ouvidoria_relatorio._jinja,
}


@pytest.mark.parametrize("nome", AMBIENTES_DOS_MODELOS)
def test_modelo_usa_o_nucleo_da_marca(nome):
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


# --- A virada (issue #2555): o conjunto do núcleo é o único ----------------------

RAIZ = Path(__file__).resolve().parents[3]
MODELOS = Path(__file__).resolve().parents[1] / "app" / "templates"
# As macros que recebiam o valor de antes e escolhiam pela chave.
_MACRO_DE_ESCOLHA = re.compile(r"\.(cor|estado|peso|raio|fundo_do_botao|forte|estilo_forte)\(")


def test_nao_existe_mais_a_chave_do_visual_novo_dos_documentos():
    from app.config import Settings

    assert "visual_novo_documentos" not in Settings.model_fields
    compose = (RAIZ / "hospital-reunioes" / "docker-compose.yml").read_text(encoding="utf-8")
    assert "VISUAL_NOVO_DOCUMENTOS" not in compose
    contrato = (RAIZ / "docs" / "spec" / "deploy" / "project.json").read_text(encoding="utf-8")
    assert "VISUAL_NOVO_DOCUMENTOS" not in contrato


def test_nao_existe_mais_o_conjunto_de_valores_de_antes():
    assert not hasattr(visual_documentos, "ATUAL")
    assert not hasattr(visual_documentos.VISUAL, "novo")


@pytest.mark.parametrize("modelo", sorted(p.name for p in MODELOS.glob("*.html")))
def test_modelo_nao_escolhe_mais_entre_o_visual_de_antes_e_o_novo(modelo):
    texto = (MODELOS / modelo).read_text(encoding="utf-8")
    assert "visual.novo" not in texto
    assert not _MACRO_DE_ESCOLHA.search(texto)
