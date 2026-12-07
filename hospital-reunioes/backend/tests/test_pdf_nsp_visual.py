"""PDFs do NSP no núcleo da marca, atrás da chave (issue #2553, ADR 0124).

A ata do Núcleo, o documento para assinatura e o termo de adesão leem cor,
peso, raio e fonte de `visual`. Com a chave `VISUAL_NOVO_DOCUMENTOS`
desligada, cada um sai igual ao de antes da fatia: a cópia de antes fica em
`tests/fixtures/*_antes_do_nucleo.html` e serve de régua. O `<strong>` fica no
HTML; com a chave ligada só o peso dele muda, e o texto do PDF não muda.
"""

from __future__ import annotations

import io
import re
from pathlib import Path

import pdfplumber
import pytest
import weasyprint
from jinja2 import ChoiceLoader, DictLoader, Environment, FileSystemLoader

from app.config import settings
from app.services import pdf_generator, visual_documentos

FIXTURES = Path(__file__).parent / "fixtures"

REUNIAO = {"id_reuniao": "reu-2553", "titulo": "Reunião ordinária do Núcleo", "tipo": "Ordinária"}
ATA = {
    "resumida": True,
    "blocos": [
        {"titulo": "Pauta", "itens": ["Indicadores do mês", "Eventos notificados"]},
        {"titulo": "Encaminhamentos", "itens": []},
    ],
}
DOCUMENTO = {
    "tipo": "Plano",
    "titulo": "Plano de Segurança do Paciente",
    "versao": 2,
    "texto": "Art. 1º Primeira regra.\n\nArt. 2º Segunda regra.",
    "identificador": "env-2553",
}
SIGNATARIOS = [
    {"qualidade": "Coordenadora do Núcleo", "nome": "Ana Souza"},
    {"qualidade": "Diretor técnico", "nome": "Bruno Lima"},
]
MEMBRO = {
    "nome": "Carla Dias",
    "cargo": "Farmacêutica",
    "setor": "Farmácia",
    "papel": "Membro",
    "registro": "CRF 12345",
    "vigencia_inicio": "01/10/2026",
    "vigencia_fim": "30/09/2028",
}
REGIMENTO = {
    "titulo": "Regimento Interno",
    "versao": "1.0",
    "data_aprovacao": "01/10/2026",
    "texto": "Art. 1º Este regimento vale para o Núcleo.\n\nArt. 2º Vale também para os suplentes.",
}


def _contexto_ata() -> dict:
    return {"reuniao": REUNIAO, "ata": ATA}


def _contexto_documento() -> dict:
    return {"documento": DOCUMENTO, "signatarios": SIGNATARIOS}


def _contexto_termo() -> dict:
    return {
        "documento": {"identificador": "env-2553"},
        "membro": MEMBRO,
        "regimento": REGIMENTO,
        "designacao": "Portaria nº 1/2026",
    }


MODELOS = {
    "nsp_ata_do_nucleo.html": _contexto_ata,
    "nsp_documento_para_assinatura.html": _contexto_documento,
    "nsp_termo_adesao.html": _contexto_termo,
}
CAMINHOS = {"logo_path": "file:///logo.png", "font_path": "file:///HPSimplified_Rg.ttf"}


def _ambiente(modelo: str, de_antes: bool) -> Environment:
    carregador = FileSystemLoader(pdf_generator.TEMPLATE_DIR)
    if de_antes:
        antes = (FIXTURES / modelo.replace(".html", "_antes_do_nucleo.html")).read_text(encoding="utf-8")
        carregador = ChoiceLoader([DictLoader({modelo: antes}), carregador])
    env = visual_documentos.registrar(Environment(loader=carregador, autoescape=True))
    env.filters.update(pdf_generator.env.filters)
    return env


def _html(modelo: str, monkeypatch, ligada: bool, de_antes: bool = False) -> str:
    monkeypatch.setattr(settings, "visual_novo_documentos", ligada)
    return _ambiente(modelo, de_antes).get_template(modelo).render(**MODELOS[modelo](), **CAMINHOS)


@pytest.mark.parametrize("modelo", sorted(MODELOS))
def test_modelo_sai_igual_ao_de_hoje_com_a_chave_desligada(modelo, monkeypatch):
    antes = _html(modelo, monkeypatch, ligada=False, de_antes=True)
    depois = _html(modelo, monkeypatch, ligada=False)
    assert depois == antes


# Cinzas do Tailwind (slate e gray) que os modelos de antes usavam.
CINZAS_DO_TAILWIND = {
    "#0F172A", "#1E293B", "#334155", "#475569", "#64748B", "#94A3B8", "#CBD5E1", "#E2E8F0", "#F1F5F9", "#F8FAFC",
    "#111827", "#1F2937", "#374151", "#4B5563", "#6B7280", "#9CA3AF", "#D1D5DB", "#E5E7EB", "#F3F4F6", "#F9FAFB",
}  # fmt: skip


@pytest.mark.parametrize("modelo", sorted(MODELOS))
def test_modelo_ligado_sem_negrito_azul_antigo_cinza_do_tailwind_pilula_nem_degrade(modelo, monkeypatch):
    html = _html(modelo, monkeypatch, ligada=True)
    pesos = [int(p) for p in re.findall(r"font-weight\s*:\s*(\d+)", html)]
    assert pesos, "o modelo deveria declarar o peso"
    assert max(pesos) <= 400
    assert not re.search(r"font-weight\s*:\s*bold", html)
    # <strong>, <th> e títulos são negrito por padrão no navegador: o modelo
    # precisa baixar o peso deles pelo CSS.
    for elemento in ("strong", "th", "h1", "h2"):
        assert re.search(rf"\b{elemento}\b[^{{}}]*\{{[^}}]*font-weight:\s*400", html), elemento
    assert "#2b2e7e" not in html.lower()
    hexes = {h.upper() for h in re.findall(r"#[0-9A-Fa-f]{6}\b", html)}
    assert not hexes & CINZAS_DO_TAILWIND
    assert "999px" not in html
    assert "gradient" not in html


@pytest.mark.parametrize("modelo", sorted(MODELOS))
def test_modelo_ligado_declara_a_fonte_da_marca_so_no_peso_400(modelo, monkeypatch):
    html = _html(modelo, monkeypatch, ligada=True)
    faces = re.findall(r"@font-face\s*\{(.*?)\}", html, re.S)
    assert len(faces) == 1
    assert re.search(r"font-family:\s*\"HP Simplified\"", faces[0])
    assert re.search(r"font-weight:\s*400", faces[0])


@pytest.mark.parametrize("modelo", sorted(MODELOS))
def test_modelo_ligado_mantem_o_strong_no_html(modelo, monkeypatch):
    desligado = _html(modelo, monkeypatch, ligada=False)
    ligado = _html(modelo, monkeypatch, ligada=True)
    corpo = lambda html: html[html.index("<body>") :]  # noqa: E731
    assert corpo(ligado) == corpo(desligado)


# ─────────────────────────── PDF de verdade ───────────────────────────


@pytest.fixture
def htmls(monkeypatch) -> list[str]:
    """O HTML que cada geração entrega ao WeasyPrint; o render segue real."""
    capturados: list[str] = []
    original = weasyprint.HTML

    class _Espiao(original):
        def __init__(self, *args, string: str | None = None, **kwargs):
            capturados.append(string)
            super().__init__(*args, string=string, **kwargs)

    monkeypatch.setattr(weasyprint, "HTML", _Espiao)
    return capturados


def _pdf_ata() -> bytes:
    from app.services.seguranca_do_paciente.assinatura_da_ata import gerar_pdf_da_ata

    return gerar_pdf_da_ata(REUNIAO, ATA)


def _pdf_documento() -> bytes:
    from app.services.seguranca_do_paciente import assinatura_dos_documentos

    documento = {
        "tipo": "plano_seguranca_paciente",
        "titulo": DOCUMENTO["titulo"],
        "versao": 2,
        "texto": DOCUMENTO["texto"],
    }
    signatarios = [{"qualidade": "responsavel_tecnico", "nome": "Bruno Lima"}]
    return assinatura_dos_documentos._pdf(documento, signatarios, "env-2553")


def _pdf_termo() -> bytes:
    from app.services.seguranca_do_paciente.termo import gerar_pdf_do_termo

    return gerar_pdf_do_termo({**_contexto_termo(), "modelo": "nsp_termo_adesao.html"})


GERADORES = {"ata": _pdf_ata, "documento": _pdf_documento, "termo": _pdf_termo}
RODAPES = {
    "ata": "Registro reu-2553",
    "documento": "Documento env-2553",
    "termo": "Documento env-2553",
}


def _paginas(pdf: bytes) -> tuple[str, list[tuple[float, float]]]:
    with pdfplumber.open(io.BytesIO(pdf)) as documento:
        texto = "\n".join(pagina.extract_text() or "" for pagina in documento.pages)
        tamanhos = [(round(float(p.width)), round(float(p.height))) for p in documento.pages]
    return texto, tamanhos


@pytest.mark.parametrize("documento", sorted(GERADORES))
def test_pdf_tem_o_mesmo_texto_pagina_e_rodape_nos_dois_estados(documento, monkeypatch, htmls):
    monkeypatch.setattr(settings, "visual_novo_documentos", False)
    texto_de_hoje, paginas_de_hoje = _paginas(GERADORES[documento]())
    monkeypatch.setattr(settings, "visual_novo_documentos", True)
    texto_novo, paginas_novas = _paginas(GERADORES[documento]())

    assert texto_novo == texto_de_hoje
    assert paginas_novas == paginas_de_hoje
    assert set(paginas_novas) == {(595, 842)}  # A4 em pontos
    assert RODAPES[documento] in texto_novo
    assert "Página 1 de" in texto_novo

    def pagina_e_margens(html: str) -> tuple[str, ...]:
        pagina = re.search(r"@page\s*\{(.*)", html, re.S).group(1)
        rodapes = re.findall(r'content:\s*("[^;]*);', pagina)
        return (
            re.search(r"size:\s*([^;]+);", pagina).group(1),
            re.search(r"margin:\s*([^;]+);", pagina).group(1),
            *rodapes,
        )

    assert pagina_e_margens(htmls[1]) == pagina_e_margens(htmls[0])
    assert pagina_e_margens(htmls[1])[:2] == ("A4", "2cm 1.8cm 1.8cm 1.8cm")
