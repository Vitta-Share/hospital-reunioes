"""PDFs do Canal de Conduta no design system (issue #2552, ADR 0124).

Os 7 modelos `conduta_*` leem cor, peso e raio da variável `visual`, o
conjunto do núcleo (desde a virada, issue #2555, o único): saem nos azuis e
cinzas do núcleo, sem peso acima de 400 e com a HP Simplified declarada só no
400, em A4, com a numeração das páginas.

Os dados de cada modelo são os da Amostra dos documentos
(`tools/amostra_documentos.py`), lidos pela porta que ela usa para gerar o PDF.
O peso é conferido no PDF montado pelo WeasyPrint, caixa a caixa, e não no CSS:
o `<h1>`, o `<th>` e o `<strong>` já nascem em negrito pela folha do próprio
WeasyPrint, sem nenhum `font-weight` no modelo.
"""

from __future__ import annotations

import importlib.util
import io
import os
import re
import sys
from pathlib import Path

import pdfplumber
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.services import pdf_generator, visual_documentos  # noqa: E402
from app.services.seguranca_do_paciente import termo  # noqa: E402

RAIZ = Path(__file__).resolve().parents[3]

MODELOS = [
    "conduta_ata_de_deliberacao",
    "conduta_certidao_de_recusa",
    "conduta_etiqueta_do_envelope",
    "conduta_relatorio_de_apuracao",
    "conduta_termo_de_declaracao",
    "conduta_termo_de_posse",
    "conduta_termo_do_convidado",
]

LOGO = "file:///amostra/logo_hospital.png"
FONTE = "file:///amostra/HPSimplified_Rg.ttf"


def _dados_da_amostra() -> dict[str, dict]:
    """Os dados fictícios que a Amostra passa a cada modelo de PDF da Conduta."""
    caminho = RAIZ / "tools" / "amostra_documentos.py"
    spec = importlib.util.spec_from_file_location("amostra_documentos_conduta", caminho)
    amostra = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(amostra)

    capturados: dict[str, dict] = {}
    original = termo.gerar_pdf_do_termo
    termo.gerar_pdf_do_termo = lambda dados: capturados.setdefault(dados["modelo"].removesuffix(".html"), dados)
    try:
        for nome in MODELOS:
            amostra.PDFS[nome][1]()
    finally:
        termo.gerar_pdf_do_termo = original
    return capturados


DADOS = _dados_da_amostra()


def _html(modelo: str) -> str:
    dados = {k: v for k, v in DADOS[modelo].items() if k != "modelo"}
    return pdf_generator.env.get_template(f"{modelo}.html").render(**dados, logo_path=LOGO, font_path=FONTE)


def _pdf(modelo: str) -> bytes:
    return termo.gerar_pdf_do_termo(DADOS[modelo])


# --- Só valores do núcleo ----------------------------------------------------


def _cores_do_nucleo() -> set[str]:
    nucleo = visual_documentos.NUCLEO
    cores = {v for k, v in nucleo.items() if k.startswith("cor_")}
    cores |= {cor for estado in nucleo["estados"].values() for cor in estado.values()}
    return {cor.upper() for cor in cores}


@pytest.mark.parametrize("modelo", MODELOS)
def test_modelo_so_tem_valores_do_nucleo(modelo):
    html = _html(modelo)

    pesos = [int(p) for p in re.findall(r"font-weight:\s*(\d+)", html)]
    assert all(p <= 400 for p in pesos), pesos
    assert "bold" not in html.lower()
    assert "#2B2E7E" not in html.upper()
    assert "999px" not in html
    assert "gradient" not in html.lower()
    cores = {c.upper() for c in re.findall(r"#[0-9A-Fa-f]{6}\b", html)}
    assert cores <= _cores_do_nucleo(), cores - _cores_do_nucleo()
    raios = set(re.findall(r"border-radius:\s*([^;\"]+)", html))
    assert raios <= {visual_documentos.NUCLEO["raio"], visual_documentos.NUCLEO["raio_pequeno"]}, raios
    # O `<strong>` continua no HTML: só o peso muda.
    fonte_do_modelo = (Path(pdf_generator.TEMPLATE_DIR) / f"{modelo}.html").read_text(encoding="utf-8")
    assert ("<strong" in html) == ("<strong" in fonte_do_modelo)


@pytest.mark.parametrize("modelo", MODELOS)
def test_modelo_declara_a_hp_simplified_so_no_peso_400(modelo):
    html = _html(modelo)

    faces = re.findall(r"@font-face\s*\{([^}]*)\}", html)
    assert faces, "o modelo perdeu a HP Simplified"
    for face in faces:
        assert "HP Simplified" in face
        assert re.search(r"font-weight:\s*400\s*;", face), face


def _pesos_impressos(modelo: str, monkeypatch) -> dict[int, list[str]]:
    """O peso de cada trecho de texto do PDF montado, com o texto dele."""
    from weasyprint import HTML

    from app.services.pdf_url_fetcher import criar_pdf_url_fetcher

    base = Path(termo.__file__).resolve().parents[2] / "static"
    logo = f"file://{base / 'images' / 'logo_hospital.png'}"
    fonte = f"file://{base / 'fonts' / 'HPSimplified_Rg.ttf'}"
    dados = {k: v for k, v in DADOS[modelo].items() if k != "modelo"}
    html = pdf_generator.env.get_template(f"{modelo}.html").render(**dados, logo_path=logo, font_path=fonte)
    documento = HTML(string=html, url_fetcher=criar_pdf_url_fetcher(frozenset({logo, fonte}))).render()

    pesos: dict[int, list[str]] = {}

    def andar(caixa) -> None:
        texto = getattr(caixa, "text", None)
        if texto and texto.strip():
            pesos.setdefault(int(caixa.style["font_weight"]), []).append(texto)
        for filha in getattr(caixa, "children", []) or []:
            andar(filha)

    for pagina in documento.pages:
        andar(pagina._page_box)
    return pesos


@pytest.mark.parametrize("modelo", MODELOS)
def test_nenhum_texto_impresso_acima_de_400(modelo, monkeypatch):
    pesos = _pesos_impressos(modelo, monkeypatch)
    assert pesos, "o PDF saiu sem texto"
    acima = {peso: textos for peso, textos in pesos.items() if peso > 400}
    assert not acima, acima


# --- A página e a numeração -----------------------------------------------------


def _leitura(pdf: bytes) -> list[dict]:
    """Por página: o tamanho, o texto impresso e onde ficam as margens do texto."""
    paginas = []
    with pdfplumber.open(io.BytesIO(pdf)) as documento:
        for pagina in documento.pages:
            palavras = pagina.extract_words()
            paginas.append(
                {
                    "tamanho": (round(pagina.width), round(pagina.height)),
                    "texto": pagina.extract_text(),
                    "esquerda": round(min(p["x0"] for p in palavras)),
                    "direita": round(max(p["x1"] for p in palavras)),
                    "topo": round(min(p["top"] for p in palavras)),
                    "base": round(max(p["bottom"] for p in palavras)),
                }
            )
    return paginas


@pytest.mark.parametrize("modelo", MODELOS)
def test_pdf_sai_em_a4_com_texto_dentro_da_margem(modelo):
    paginas = _leitura(_pdf(modelo))

    assert paginas
    for pagina in paginas:
        assert pagina["tamanho"] == (595, 842)  # A4
        assert pagina["texto"].strip()
        assert 0 < pagina["esquerda"] < pagina["direita"] < 595
        assert 0 < pagina["topo"] < pagina["base"] < 842
