"""PDFs da ata e do POP no núcleo da marca, atrás da chave (issue #2550, ADR 0124).

O `ata_template.html` e o `pop_template.html` leem cor, peso, raio e fonte de
`visual`. Com a chave `VISUAL_NOVO_DOCUMENTOS` desligada, cada um sai igual ao
de antes da fatia: a cópia de antes fica em `tests/fixtures/*_antes_do_nucleo.html`
e serve de régua. Com a chave ligada, o fluxograma embutido no POP também troca
as cores do desenho pelas do núcleo.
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

REUNIAO = {
    "id_reuniao": "reu-2550",
    "tipo": "Ordinária",
    "data": "2026-12-06",
    "hora_inicio": "09:00",
    "hora_fim": "10:00",
}
ATA = {
    "objetivo": "Revisar a escala do mês.",
    "participantes": [
        {"nome": "Ana Souza", "cargo": "Enfermeira", "setor": "UTI", "presente": True},
        {"nome": "Bruno Lima", "cargo": "Médico", "presente": True},
        {"nome": "Carla Dias", "cargo": "Técnica", "presente": False},
    ],
    "discussao": [
        {
            "titulo": "Escala de plantão",
            "descricao": "A coordenação apresentou a nova escala.",
            "contribuicoes": [{"nome": "Ana Souza", "funcao": "Enfermeira", "conteudo": "Pediu mais um técnico."}],
            "divergencias": ["O médico discordou do horário."],
            "decisao": "Manter a escala por um mês.",
            "responsavel": "Ana Souza",
        }
    ],
    "quadro_atribuicoes": [
        {
            "acao": "Publicar a escala",
            "responsavel": "Ana",
            "cargo": "Enfermeira",
            "prazo": "2026-12-10",
            "status": "ABERTO",
        },
        {"acao": "Contratar técnico", "responsavel": "Bruno", "cargo": "Médico", "status": "EM_ANDAMENTO"},
        {"acao": "Avisar o setor", "responsavel": "Carla", "cargo": "Técnica", "status": "CONCLUIDO"},
    ],
}

# O desenho do fluxograma como o `svg.ts` do front grava na Versão (ADR 0024):
# início, card, decisão, chips sim/não/neutro, fim, seta e sombra, com as cores
# literais do gabarito do PRD #210.
SVG_DO_FLUXOGRAMA = (
    '<svg viewBox="0 0 400 300" width="400" height="300" xmlns="http://www.w3.org/2000/svg" role="img" '
    'aria-label="Fluxograma do procedimento"><defs>'
    '<marker id="ponta" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" '
    'orient="auto-start-reverse">'
    '<path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#94A3B8"/></marker>'
    '<filter id="sombra" x="-20%" y="-20%" width="140%" height="160%">'
    '<feDropShadow dx="0" dy="1" stdDeviation="1.6" flood-color="#0F172A" flood-opacity="0.10"/></filter></defs>'
    '<path d="M 10 10 L 10 50" fill="none" stroke="#94A3B8" stroke-width="1.8" marker-end="url(#ponta)"/>'
    '<rect x="0" y="0" width="120" height="34" rx="17" fill="#2B2E7E" filter="url(#sombra)"/>'
    '<path d="M 22 11 l 10 6 l -10 6 z" fill="#FFFFFF" opacity="0.9"/>'
    '<text x="60" y="22" font-size="14.5" font-weight="700" fill="#FFFFFF">Início</text>'
    '<rect x="0" y="60" width="200" height="50" rx="8" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5" '
    'filter="url(#sombra)"/>'
    '<circle cx="10" cy="70" r="11" fill="#EEF0FB" stroke="#C7CBE8" stroke-width="1.2"/>'
    '<text x="10" y="74" font-size="12" font-weight="700" fill="#2B2E7E">1</text>'
    '<text x="100" y="90" font-size="15" font-weight="400" fill="#1E293B">Lavar as mãos</text>'
    '<rect x="0" y="120" width="200" height="50" rx="8" fill="#FFF9EF" stroke="#F2C078" stroke-width="1.5"/>'
    '<rect x="2" y="122" width="16" height="16" rx="3" fill="#FFFFFF" stroke="#F2C078" stroke-width="1.5"/>'
    '<text x="10" y="134" font-size="12" font-weight="700" fill="#7A4E12">?</text>'
    '<text x="100" y="150" font-size="15" font-weight="600" fill="#7A4E12">Paciente consciente?</text>'
    '<rect x="0" y="180" width="40" height="22" rx="11" fill="#E8F6EE" stroke="#A9DEC2" stroke-width="1.2"/>'
    '<text x="20" y="195" font-size="12" font-weight="700" fill="#1F7A4D">Sim</text>'
    '<rect x="50" y="180" width="40" height="22" rx="11" fill="#FDEEEE" stroke="#F3BFBF" stroke-width="1.2"/>'
    '<text x="70" y="195" font-size="12" font-weight="700" fill="#B4443E">Não</text>'
    '<rect x="100" y="180" width="40" height="22" rx="11" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="1.2"/>'
    '<text x="120" y="195" font-size="12" font-weight="700" fill="#475569">Talvez</text>'
    '<rect x="0" y="220" width="120" height="34" rx="17" fill="#88D7A4" stroke="#5FBE8A" stroke-width="1.5"/>'
    '<path d="M 20 237 l 4.5 4.5 l 8 -8.5" stroke="#14532D" stroke-width="2.4" fill="none"/>'
    '<text x="60" y="242" font-size="14.5" font-weight="700" fill="#14532D">Fim</text>'
    "</svg>"
)


def _contexto_pop() -> dict:
    return {
        "pop": {"codigo": "UTI-001", "nome": "Higienização das mãos", "base_normativa": "RDC 42"},
        "setor": {"nome": "UTI", "sigla": "UTI"},
        "versao": {"numero_versao": "1.0", "estado": "EM_REVISAO"},
        "secoes": [
            {
                "numero": 2,
                "titulo": "Objetivo",
                "tipo": "texto",
                "conteudo": "x",
                "conteudo_html": "<p>Padronizar.</p><h2>Quando</h2><ul><li><strong>Antes</strong> de tocar.</li></ul>"
                "<blockquote>Atenção</blockquote><p><code>alcool</code></p>",
            },
            {"numero": 3, "titulo": "Fluxograma", "tipo": "fluxograma", "conteudo": "x", "svg": SVG_DO_FLUXOGRAMA},
        ],
        "nomes": {},
        "criticidade_label": "Alta",
        "periodicidade_label": "1 ano",
        "estado_label": "Em Revisão",
        "data_criacao": "06/12/2026",
        "data_geracao": "06/12/2026 às 10:00",
        "logo_path": "file:///logo.png",
        "font_path": "file:///HPSimplified_Rg.ttf",
    }


def _contexto_ata() -> dict:
    return {
        "reuniao": REUNIAO,
        "ata": ATA,
        "data_geracao": "06/12/2026 às 10:00",
        "logo_path": "file:///logo.png",
        "font_path": "file:///HPSimplified_Rg.ttf",
    }


MODELOS = {
    "ata_template.html": ("ata_template_antes_do_nucleo.html", _contexto_ata),
    "pop_template.html": ("pop_template_antes_do_nucleo.html", _contexto_pop),
}


def _ambiente(modelo: str, de_antes: bool) -> Environment:
    carregador = FileSystemLoader(pdf_generator.TEMPLATE_DIR)
    if de_antes:
        antes = (FIXTURES / MODELOS[modelo][0]).read_text(encoding="utf-8")
        carregador = ChoiceLoader([DictLoader({modelo: antes}), carregador])
    env = visual_documentos.registrar(Environment(loader=carregador, autoescape=True))
    env.filters.update(pdf_generator.env.filters)
    return env


def _html(modelo: str, monkeypatch, ligada: bool, de_antes: bool = False) -> str:
    monkeypatch.setattr(settings, "visual_novo_documentos", ligada)
    return _ambiente(modelo, de_antes).get_template(modelo).render(**MODELOS[modelo][1]())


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
    pesos = [int(p) for p in re.findall(r"font-weight\s*[:=]\s*\"?(\d+)", html)]
    assert pesos, "o modelo deveria declarar o peso"
    assert max(pesos) <= 400
    assert not re.search(r"font-weight\s*:\s*bold", html)
    # <strong>, <th> e títulos são negrito por padrão no navegador: o modelo
    # precisa baixar o peso deles pelo CSS.
    assert re.search(r"strong[^{]*\{[^}]*font-weight:\s*400", html)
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
    assert re.search(r"font-style:\s*normal", faces[0])


@pytest.mark.parametrize("modelo", sorted(MODELOS))
def test_modelo_ligado_usa_selo_com_raio_de_8px_e_o_raio_do_nucleo(modelo, monkeypatch):
    html = _html(modelo, monkeypatch, ligada=True)
    raios = set(re.findall(r"border-radius:\s*([^;]+);", html))
    assert raios <= {"8px", "12px"}
    assert "12px" in raios


def _cores_do_nucleo() -> set[str]:
    nucleo = visual_documentos.NUCLEO
    cores = {v.upper() for v in nucleo.values() if isinstance(v, str) and v.startswith("#")}
    for estado in nucleo["estados"].values():
        cores |= {v.upper() for v in estado.values()}
    return cores


def _svg_do_html(html: str) -> str:
    return re.search(r"<svg.*?</svg>", html, re.S).group(0)


def test_fluxograma_do_pop_ligado_usa_so_cores_do_nucleo(monkeypatch):
    svg = _svg_do_html(_html("pop_template.html", monkeypatch, ligada=True))
    cores = {h.upper() for h in re.findall(r"#[0-9A-Fa-f]{6}\b", svg)}
    assert cores, "o desenho deveria ter cor"
    assert cores <= _cores_do_nucleo()
    assert max(int(p) for p in re.findall(r'font-weight="(\d+)"', svg)) <= 400


def test_fluxograma_do_pop_desligado_sai_como_foi_gravado(monkeypatch):
    svg = _svg_do_html(_html("pop_template.html", monkeypatch, ligada=False))
    assert svg == SVG_DO_FLUXOGRAMA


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
    return pdf_generator.gerar_pdf_ata(REUNIAO, ATA)


def _pdf_pop() -> bytes:
    from app.services.pops_pdf_service import gerar_pdf_pop

    versao = {
        "id": "v-1",
        "numero_versao": "1.0",
        "estado": "EM_REVISAO",
        "rascunho": {
            "secoes": [
                {
                    "id": "s1",
                    "titulo": "Objetivo",
                    "tipo": "texto",
                    "conteudo": "Padronizar a higienização.\n\n- **Antes** de tocar",
                },
                {"id": "s2", "titulo": "Fluxograma", "tipo": "fluxograma", "conteudo": "x", "svg": SVG_DO_FLUXOGRAMA},
            ]
        },
    }
    pop = {"id": "pop-1", "codigo": "UTI-001", "nome": "Higienização das mãos", "criticidade": "ALTA"}
    return gerar_pdf_pop(pop=pop, setor={"nome": "UTI"}, versao=versao, nomes_designados={})


def _paginas(pdf: bytes) -> tuple[str, list[tuple[float, float]]]:
    with pdfplumber.open(io.BytesIO(pdf)) as documento:
        texto = "\n".join(pagina.extract_text() or "" for pagina in documento.pages)
        tamanhos = [(round(float(p.width)), round(float(p.height))) for p in documento.pages]
    return texto, tamanhos


GERADORES = {"ata": _pdf_ata, "pop": _pdf_pop}


@pytest.mark.parametrize("documento", sorted(GERADORES))
def test_pdf_tem_o_mesmo_texto_pagina_e_rodape_nos_dois_estados(documento, monkeypatch, htmls):
    monkeypatch.setattr(settings, "visual_novo_documentos", False)
    texto_de_hoje, paginas_de_hoje = _paginas(GERADORES[documento]())
    monkeypatch.setattr(settings, "visual_novo_documentos", True)
    texto_novo, paginas_novas = _paginas(GERADORES[documento]())

    assert texto_novo == texto_de_hoje
    assert paginas_novas == paginas_de_hoje
    assert set(paginas_novas) == {(595, 842)}  # A4 em pontos
    rodape = "ID: REU-2550" if documento == "ata" else "UTI-001 · v1.0"
    assert rodape in texto_novo
    assert "Página 1 de" in texto_novo

    def pagina_e_margens(html: str) -> tuple[str, str, str, str]:
        pagina = re.search(r"@page\s*\{(.*)", html, re.S).group(1)
        rodapes = re.findall(r'content:\s*("[^;]*);', pagina)
        return (
            re.search(r"size:\s*([^;]+);", pagina).group(1),
            re.search(r"margin:\s*([^;]+);", pagina).group(1),
            *rodapes,
        )

    assert pagina_e_margens(htmls[1]) == pagina_e_margens(htmls[0])
    assert pagina_e_margens(htmls[1])[:2] == ("A4", "2cm 1.8cm 1.8cm 1.8cm")
