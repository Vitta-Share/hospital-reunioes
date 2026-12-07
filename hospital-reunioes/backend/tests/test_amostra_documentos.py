"""Amostra dos documentos (issue #2545, ADR 0124).

O script `tools/amostra_documentos.py` renderiza os 50 modelos de Documento
(15 PDFs e 35 e-mails) com dados fictícios e monta a página da conferência do
diretor. O teste mora aqui, e não em `tools/`, porque precisa do Jinja, do
WeasyPrint e dos serviços do backend, que o job das ferramentas não instala.
"""

from __future__ import annotations

import importlib.util
import os
import sys
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[3]
TEMPLATES = RAIZ / "hospital-reunioes" / "backend" / "app" / "templates"
TEMPLATES_DE_ACESSO = RAIZ / "hospital-reunioes" / "supabase" / "templates"

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


def _script():
    caminho = RAIZ / "tools" / "amostra_documentos.py"
    spec = importlib.util.spec_from_file_location("amostra_documentos", caminho)
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


@pytest.fixture
def envios(monkeypatch) -> list[tuple[str, str]]:
    """Cada e-mail que o script mandaria pela porta oficial de envio."""
    from app.services import email_service

    feitos: list[tuple[str, str]] = []

    def _espiao(destinatario, assunto, html_content, texto_fallback, *args, **kwargs):
        feitos.append((destinatario, html_content))
        return True

    monkeypatch.setattr(email_service, "enviar_email", _espiao)
    return feitos


@pytest.fixture(scope="module")
def amostra_desligada(tmp_path_factory) -> Path:
    """Uma rodada do script com a chave desligada, compartilhada pelos testes
    que só leem o que saiu (o WeasyPrint é lento para 15 PDFs por teste)."""
    import app.dependencies

    original = app.dependencies.create_client

    def _proibido(*_args, **_kwargs):
        raise AssertionError("a amostra tentou abrir o banco")

    app.dependencies.create_client = _proibido
    try:
        saida = tmp_path_factory.mktemp("amostra")
        _script().main(["--saida", str(saida), "--chave", "desligada"])
    finally:
        app.dependencies.create_client = original
    return saida


def _modelos_de_pdf() -> set[str]:
    return {f.stem for f in TEMPLATES.glob("*.html") if not f.name.startswith("email_")}


def _modelos_de_email() -> set[str]:
    da_plataforma = {f.stem for f in TEMPLATES.glob("email_*.html")}
    de_acesso = {f"acesso_{f.stem}" for f in TEMPLATES_DE_ACESSO.glob("*.html")}
    return da_plataforma | de_acesso


def test_amostra_com_a_chave_desligada_gera_os_15_pdfs_e_os_35_emails(amostra_desligada):
    pdfs = {f.stem for f in (amostra_desligada / "pdf").glob("*.pdf")}
    emails = {f.stem for f in (amostra_desligada / "email").glob("*.html")}

    assert len(_modelos_de_pdf()) == 15
    assert len(_modelos_de_email()) == 35
    assert pdfs == _modelos_de_pdf()
    assert emails == _modelos_de_email()
    for pdf in (amostra_desligada / "pdf").glob("*.pdf"):
        assert pdf.read_bytes().startswith(b"%PDF"), pdf.name
