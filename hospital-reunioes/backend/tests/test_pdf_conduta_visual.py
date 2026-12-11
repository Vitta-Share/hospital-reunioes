"""PDFs do Canal de Conduta no design system (issue #2552, ADR 0124).

Os 7 modelos `conduta_*` leem cor, peso e raio da variável `visual`. Com a
chave `VISUAL_NOVO_DOCUMENTOS` desligada, o HTML sai igual ao de antes, byte a
byte; ligada, sai nos azuis e cinzas do núcleo, sem peso acima de 400 e com a
HP Simplified declarada só no 400. O `<strong>` fica no HTML e o texto impresso
é o mesmo nos dois estados, com a mesma página, margem, numeração e rodapé.

Os dados de cada modelo são os da Amostra dos documentos
(`tools/amostra_documentos.py`), lidos pela porta que ela usa para gerar o PDF.
O peso é conferido no PDF montado pelo WeasyPrint, caixa a caixa, e não no CSS:
o `<h1>`, o `<th>` e o `<strong>` já nascem em negrito pela folha do próprio
WeasyPrint, sem nenhum `font-weight` no modelo.
"""

from __future__ import annotations

import hashlib
import importlib.util
import io
import os
import re
import sys
from pathlib import Path

import pdfplumber
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.config import settings  # noqa: E402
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

# sha256 do HTML que cada modelo escrevia antes desta fatia (main em 1166494d),
# com os dados da Amostra, a `LOGO` e a `FONTE` acima. Com a chave desligada,
# nada pode mudar.
ANTES = {
    "conduta_ata_de_deliberacao": "4d466e15494f749a4b5f8e3ead671a0c389ce02c5b2b1d05a76a00bc100e2daa",
    "conduta_certidao_de_recusa": "ea519418728bffe5f25a1942c794b35a8076170096862cebb1c58bd8703c6b04",
    "conduta_etiqueta_do_envelope": "3dbd8b1b05e15e5881cb061c2b47fb3bb7bd54e2e031dbc90d4d52ef7b67f490",
    "conduta_relatorio_de_apuracao": "a9509c04dd0cf35b336e7777ba79354debac7c29b84cd6e7078a0302ef1248cc",
    "conduta_termo_de_declaracao": "f30c496b31055036bf2c2d0a2db8781150eb3b489aaf0e2181f48ad66a80d2fb",
    "conduta_termo_de_posse": "22a284e627846743a94ca7a03726fc2469a407b554b9bb354e7ca56dcbfa024e",
    "conduta_termo_do_convidado": "86710849085e48e0bc9ad3ea51c97a04709d2d59a27a1287eb0fec66a73b017a",
}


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


def _html(modelo: str, *, novo: bool, monkeypatch) -> str:
    monkeypatch.setattr(settings, "visual_novo_documentos", novo)
    dados = {k: v for k, v in DADOS[modelo].items() if k != "modelo"}
    return pdf_generator.env.get_template(f"{modelo}.html").render(**dados, logo_path=LOGO, font_path=FONTE)


def _pdf(modelo: str, *, novo: bool, monkeypatch) -> bytes:
    monkeypatch.setattr(settings, "visual_novo_documentos", novo)
    return termo.gerar_pdf_do_termo(DADOS[modelo])


# --- Chave desligada: o HTML de antes -----------------------------------------


@pytest.mark.parametrize("modelo", MODELOS)
def test_chave_desligada_escreve_o_html_de_antes(modelo, monkeypatch):
    html = _html(modelo, novo=False, monkeypatch=monkeypatch)
    assert hashlib.sha256(html.encode()).hexdigest() == ANTES[modelo]


# --- Chave ligada: só valores do núcleo ---------------------------------------


def _cores_do_nucleo() -> set[str]:
    nucleo = visual_documentos.NUCLEO
    cores = {v for k, v in nucleo.items() if k.startswith("cor_")}
    cores |= {cor for estado in nucleo["estados"].values() for cor in estado.values()}
    return {cor.upper() for cor in cores}


@pytest.mark.parametrize("modelo", MODELOS)
def test_chave_ligada_so_tem_valores_do_nucleo(modelo, monkeypatch):
    html = _html(modelo, novo=True, monkeypatch=monkeypatch)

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
    assert html.count("<strong") == _html(modelo, novo=False, monkeypatch=monkeypatch).count("<strong")


@pytest.mark.parametrize("modelo", MODELOS)
def test_chave_ligada_declara_a_hp_simplified_so_no_peso_400(modelo, monkeypatch):
    html = _html(modelo, novo=True, monkeypatch=monkeypatch)

    faces = re.findall(r"@font-face\s*\{([^}]*)\}", html)
    assert faces, "o modelo perdeu a HP Simplified"
    for face in faces:
        assert "HP Simplified" in face
        assert re.search(r"font-weight:\s*400\s*;", face), face


def _pesos_impressos(modelo: str, monkeypatch) -> dict[int, list[str]]:
    """O peso de cada trecho de texto do PDF montado, com o texto dele."""
    from weasyprint import HTML

    from app.services.pdf_url_fetcher import criar_pdf_url_fetcher

    monkeypatch.setattr(settings, "visual_novo_documentos", True)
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
def test_chave_ligada_nenhum_texto_impresso_acima_de_400(modelo, monkeypatch):
    pesos = _pesos_impressos(modelo, monkeypatch)
    assert pesos, "o PDF saiu sem texto"
    acima = {peso: textos for peso, textos in pesos.items() if peso > 400}
    assert not acima, acima


# --- O texto e a página não mudam ---------------------------------------------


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
def test_texto_pagina_numeracao_e_rodape_iguais_nos_dois_estados(modelo, monkeypatch):
    """O texto de cada página inclui as caixas da margem: a numeração
    ("Página 1 de 2") e o rodapé com o ID do documento, onde o modelo tem."""
    antes = _leitura(_pdf(modelo, novo=False, monkeypatch=monkeypatch))
    depois = _leitura(_pdf(modelo, novo=True, monkeypatch=monkeypatch))

    assert [p["texto"] for p in depois] == [p["texto"] for p in antes]
    assert len(depois) == len(antes)
    for pagina_antes, pagina_depois in zip(antes, depois, strict=True):
        assert pagina_depois["tamanho"] == pagina_antes["tamanho"] == (595, 842)  # A4
        for borda in ("esquerda", "direita", "topo", "base"):
            assert abs(pagina_depois[borda] - pagina_antes[borda]) <= 1, (borda, pagina_antes, pagina_depois)
