"""PDFs da Ouvidoria no núcleo da marca, atrás da chave (issue #2551, ADR 0124).

O relatório (`ouvidoria_relatorio_template.html`) e os dois cartazes
(`ouvidoria_cartaz.html`, A5, e `ouvidoria_cartaz_a4.html`) leem cor, peso,
raio e fonte de `visual`. Com a chave `VISUAL_NOVO_DOCUMENTOS` desligada, cada
um sai igual ao de antes da fatia: a cópia de antes fica em
`tests/fixtures/*_antes_do_nucleo.html` e serve de régua. Com a chave ligada,
os cartazes entram como Aviso (nível 3 da seção 3.10 do núcleo), nos dois
azuis oficiais, e o A5 passa a declarar a HP Simplified.
"""

from __future__ import annotations

import io
import re
from pathlib import Path

import pdfplumber
import pytest
import weasyprint
from jinja2 import ChoiceLoader, DictLoader

from app.config import settings
from app.services import email_service, ouvidoria_pontos, ouvidoria_relatorio

FIXTURES = Path(__file__).parent / "fixtures"

REGISTRO = {
    "id": "rel-2551",
    "tipo": "mensal",
    "competencia": "2026-10",
    "medido_em": "2026-11-01T09:00:00+00:00",
    "dados": {
        "periodo": {"inicio": "2026-10-01", "fim": "2026-10-31"},
        "periodo_anterior": {"inicio": "2026-08-31", "fim": "2026-09-30"},
        "degradado": ["casos"],
        "volume": {"total": 12, "anterior": 8, "variacao_pct": 50.0, "novos": 11, "reincidentes": 1},
        "prazo": {
            "trechos": [
                {
                    "trecho": "area",
                    "responsavel": "area",
                    "medidos": 4,
                    "cumpridos": 3,
                    "estourados": 1,
                    "em_andamento": 0,
                    "sem_prazo": 0,
                    "percentual_cumprido": 75.0,
                }
            ]
        },
        "pendencias_por_area": [
            {
                "setor": "Recepção",
                "responsavel": "Ana Exemplo",
                "pendentes": 2,
                "vencidas": 1,
                "dias_uteis_de_atraso": 1.5,
            }
        ],
        "ranking_areas": [{"setor": "Recepção", "respondidas": 3, "dias_uteis_medios": 2.0}],
        "prorrogacao": {"casos": 0, "com_a_area": 0, "taxa_pct": 0.0, "por_area": []},
        "reincidencia": {"casos": 1, "taxa_pct": 8.3},
        "tempo_pausado": {"casos_com_pausa": 0, "dias_uteis_medios": 0.0},
        "top_temas": {"itens": [], "classificados": 0, "nao_classificados": 0},
        "top_areas": {"itens": [], "classificados": 0, "nao_classificados": 0},
    },
    "sugestoes": {
        "itens": [
            {
                "titulo": "Reforçar a triagem da Recepção",
                "porque": "A Recepção concentra o volume e estoura o prazo da área.",
                "acao": "Escalar mais um atendente no horário de pico.",
            }
        ]
    },
}

PONTO = {
    "codigo": "EX4MP1",
    "setor": "Recepção de exemplo",
    "ponto": "Poltrona 12",
    "nome_publico": "Recepção de exemplo",
    "descricao_local": "Ao lado do balcão de atendimento de exemplo",
}

# modelo: (ambiente Jinja que o serviço usa, o que gera o HTML, o que gera o PDF)
MODELOS = {
    "ouvidoria_relatorio_template.html": (
        lambda: ouvidoria_relatorio._jinja,
        lambda: ouvidoria_relatorio.montar_html(REGISTRO),
        lambda: ouvidoria_relatorio.renderizar_pdf(REGISTRO),
    ),
    "ouvidoria_cartaz.html": (
        lambda: email_service.jinja_env,
        lambda: ouvidoria_pontos.html_do_cartaz(PONTO, "a5"),
        lambda: ouvidoria_pontos.pdf_do_cartaz(PONTO, "a5"),
    ),
    "ouvidoria_cartaz_a4.html": (
        lambda: email_service.jinja_env,
        lambda: ouvidoria_pontos.html_do_cartaz(PONTO, "a4"),
        lambda: ouvidoria_pontos.pdf_do_cartaz(PONTO, "a4"),
    ),
}


def _html(modelo: str, monkeypatch, ligada: bool, de_antes: bool = False) -> str:
    monkeypatch.setattr(settings, "visual_novo_documentos", ligada)
    if de_antes:
        env = MODELOS[modelo][0]()
        antes = (FIXTURES / modelo.replace(".html", "_antes_do_nucleo.html")).read_text(encoding="utf-8")
        monkeypatch.setattr(env, "loader", ChoiceLoader([DictLoader({modelo: antes}), env.loader]))
    return MODELOS[modelo][1]()


@pytest.mark.parametrize("modelo", sorted(MODELOS))
def test_modelo_sai_igual_ao_de_hoje_com_a_chave_desligada(modelo, monkeypatch):
    # O de hoje primeiro: a cópia de antes fica no ambiente até o fim do teste.
    depois = _html(modelo, monkeypatch, ligada=False)
    antes = _html(modelo, monkeypatch, ligada=False, de_antes=True)
    assert depois == antes


# Cinzas do Tailwind (slate e gray) que os modelos de antes usavam.
CINZAS_DO_TAILWIND = {
    "#0F172A", "#1E293B", "#334155", "#475569", "#64748B", "#94A3B8", "#CBD5E1", "#E2E8F0", "#F1F5F9", "#F8FAFC",
    "#111827", "#1F2937", "#374151", "#4B5563", "#6B7280", "#9CA3AF", "#D1D5DB", "#E5E7EB", "#F3F4F6", "#F9FAFB",
}  # fmt: skip


def _estilo(html: str) -> str:
    """O CSS do modelo: o QR e o logo entram como `data:` e não são estilo."""
    return re.search(r"<style>(.*?)</style>", html, re.S).group(1)


@pytest.mark.parametrize("modelo", sorted(MODELOS))
def test_modelo_ligado_sem_negrito_azul_antigo_cinza_do_tailwind_pilula_nem_degrade(modelo, monkeypatch):
    css = _estilo(_html(modelo, monkeypatch, ligada=True))
    pesos = [int(p) for p in re.findall(r"font-weight\s*:\s*(\d+)", css)]
    assert pesos, "o modelo deveria declarar o peso"
    assert max(pesos) <= 400
    assert not re.search(r"font-weight\s*:\s*bold", css)
    # <strong>, <th> e títulos são negrito por padrão no navegador: o modelo
    # precisa baixar o peso deles pelo CSS.
    assert re.search(r"strong[^{]*\{[^}]*font-weight:\s*400", css)
    assert "#2b2e7e" not in css.lower()
    hexes = {h.upper() for h in re.findall(r"#[0-9A-Fa-f]{6}\b", css)}
    assert not hexes & CINZAS_DO_TAILWIND
    assert "999px" not in css
    assert "gradient" not in css


@pytest.mark.parametrize("modelo", sorted(MODELOS))
def test_modelo_ligado_declara_a_fonte_da_marca_so_no_peso_400(modelo, monkeypatch):
    css = _estilo(_html(modelo, monkeypatch, ligada=True))
    faces = re.findall(r"@font-face\s*\{(.*?)\}", css, re.S)
    assert len(faces) == 1
    assert re.search(r"font-family:\s*\"HP Simplified\"", faces[0])
    assert re.search(r"font-weight:\s*400", faces[0])
    assert re.search(r"font-style:\s*normal", faces[0])
    assert re.search(r"body\s*\{[^}]*font-family:\s*'HP Simplified'", css)


@pytest.mark.parametrize("modelo", ["ouvidoria_cartaz.html", "ouvidoria_cartaz_a4.html"])
def test_cartaz_ligado_usa_os_dois_azuis_oficiais(modelo, monkeypatch):
    from app.services.visual_documentos import NUCLEO

    css = _estilo(_html(modelo, monkeypatch, ligada=True)).upper()
    assert NUCLEO["cor_superficie_marca"] in css
    assert NUCLEO["cor_acao"] in css
    assert "#282760" not in css
    assert "#1E4394" not in css


def test_qr_do_cartaz_a4_ligado_sai_no_azul_oficial(monkeypatch):
    from app.services.visual_documentos import NUCLEO

    html = _html("ouvidoria_cartaz_a4.html", monkeypatch, ligada=True)
    qr = re.search(r'class="qr" src="([^"]+)"', html).group(1)
    assert NUCLEO["cor_superficie_marca"][1:].lower() in qr.lower()
    assert "282760" not in qr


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


def _paginas(pdf: bytes) -> tuple[str, list[tuple[int, int]], list[str]]:
    with pdfplumber.open(io.BytesIO(pdf)) as documento:
        texto = "\n".join(pagina.extract_text() or "" for pagina in documento.pages)
        tamanhos = [(round(float(p.width)), round(float(p.height))) for p in documento.pages]
        fontes = sorted({c["fontname"] for p in documento.pages for c in p.chars})
    return texto, tamanhos, fontes


TAMANHO = {
    "ouvidoria_relatorio_template.html": (595, 842),  # A4 em pontos
    "ouvidoria_cartaz.html": (420, 595),  # A5
    "ouvidoria_cartaz_a4.html": (595, 842),
}


def _pagina_e_margens(html: str) -> tuple[str, ...]:
    pagina = re.search(r"@page\s*\{(.*)", html, re.S).group(1)
    rodapes = re.findall(r'content:\s*("[^;]*);', pagina)
    return (
        re.search(r"size:\s*([^;]+);", pagina).group(1),
        re.search(r"margin:\s*([^;]+);", pagina).group(1),
        *rodapes,
    )


@pytest.mark.parametrize("modelo", sorted(MODELOS))
def test_pdf_tem_o_mesmo_texto_pagina_e_rodape_nos_dois_estados(modelo, monkeypatch, htmls):
    gerar = MODELOS[modelo][2]
    monkeypatch.setattr(settings, "visual_novo_documentos", False)
    texto_de_hoje, paginas_de_hoje, _ = _paginas(gerar())
    monkeypatch.setattr(settings, "visual_novo_documentos", True)
    texto_novo, paginas_novas, fontes_novas = _paginas(gerar())

    assert texto_novo == texto_de_hoje
    assert paginas_novas == paginas_de_hoje
    assert set(paginas_novas) == {TAMANHO[modelo]}
    assert _pagina_e_margens(htmls[1]) == _pagina_e_margens(htmls[0])
    # Só a HP Simplified Regular: nem a Arial de reserva, nem um negrito.
    assert {fonte.split("+")[-1] for fonte in fontes_novas} == {"HP-Simplified"}, fontes_novas
    if modelo == "ouvidoria_relatorio_template.html":
        assert "Página 1 de" in texto_novo
        assert "Ouvidoria · Medido em" in texto_novo
