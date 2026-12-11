"""Amostra dos documentos (issue #2545, ADR 0124).

O script `tools/amostra_documentos.py` renderiza os 51 modelos de Documento
(15 PDFs e 36 e-mails) com dados fictícios e monta a página da conferência do
diretor. O teste mora aqui, e não em `tools/`, porque precisa do Jinja, do
WeasyPrint e dos serviços do backend, que o job das ferramentas não instala.
"""

from __future__ import annotations

import importlib.util
import os
import re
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
    return {f.stem for f in TEMPLATES.glob("*.html") if not f.name.startswith(("email_", "_"))}


def _modelos_de_email() -> set[str]:
    da_plataforma = {f.stem for f in TEMPLATES.glob("email_*.html")}
    de_acesso = {f"acesso_{f.stem}" for f in TEMPLATES_DE_ACESSO.glob("*.html")}
    return da_plataforma | de_acesso


def test_amostra_com_a_chave_desligada_gera_os_15_pdfs_e_os_36_emails(amostra_desligada):
    pdfs = {f.stem for f in (amostra_desligada / "pdf").glob("*.pdf")}
    emails = {f.stem for f in (amostra_desligada / "email").glob("*.html")}

    assert len(_modelos_de_pdf()) == 15
    assert len(_modelos_de_email()) == 36
    assert pdfs == _modelos_de_pdf()
    assert emails == _modelos_de_email()
    for pdf in (amostra_desligada / "pdf").glob("*.pdf"):
        assert pdf.read_bytes().startswith(b"%PDF"), pdf.name


def test_pagina_lista_cada_modelo_pelo_nome_com_o_documento_aberto(amostra_desligada):
    pagina = (amostra_desligada / "index.html").read_text(encoding="utf-8")
    secoes = re.findall(r"<section><h3>(.+?)</h3>.*?<iframe src=\"(.+?)\"", pagina)

    abertos = {caminho for _nome, caminho in secoes}
    arquivos = {f"pdf/{f.name}" for f in (amostra_desligada / "pdf").glob("*.pdf")}
    arquivos |= {f"email/{f.name}" for f in (amostra_desligada / "email").glob("*.html")}
    assert len(secoes) == 51
    assert abertos == arquivos
    nomes = {caminho: nome for nome, caminho in secoes}
    assert nomes["pdf/ata_template.pdf"] == "Ata de reunião"
    assert nomes["email/acesso_recovery.html"] == "Acesso: troca de senha"
    assert len(set(nomes.values())) == 51


def test_sem_a_opcao_de_envio_nenhum_email_sai(tmp_path, envios):
    _script().main(["--saida", str(tmp_path), "--chave", "desligada"])

    assert envios == []


def test_com_a_opcao_e_um_endereco_sai_um_email_de_cada_um_dos_36_modelos(tmp_path, envios):
    _script().main(["--saida", str(tmp_path), "--chave", "desligada", "--enviar-para", "diretor@exemplo.com.br"])

    assert len(envios) == 36
    assert {destinatario for destinatario, _ in envios} == {"diretor@exemplo.com.br"}
    corpos = {corpo for _, corpo in envios}
    for arquivo in (tmp_path / "email").glob("*.html"):
        assert arquivo.read_text(encoding="utf-8") in corpos, arquivo.name


def test_opcao_de_envio_sem_endereco_e_recusada(tmp_path, envios):
    with pytest.raises(SystemExit):
        _script().main(["--saida", str(tmp_path), "--enviar-para"])

    assert envios == []


def test_nenhum_dado_real_entra_nos_exemplos(amostra_desligada):
    """Endereço de e-mail e link só saem fictícios: o que não é do domínio de
    exemplo tem que vir escrito no próprio modelo."""
    modelos = "".join(f.read_text(encoding="utf-8") for f in TEMPLATES.glob("*.html"))
    modelos += "".join(f.read_text(encoding="utf-8") for f in TEMPLATES_DE_ACESSO.glob("*.html"))
    saidas = [f.read_text(encoding="utf-8") for f in (amostra_desligada / "email").glob("*.html")]
    saidas.append((amostra_desligada / "index.html").read_text(encoding="utf-8"))

    for saida in saidas:
        for endereco in re.findall(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", saida):
            assert endereco.endswith("exemplo.com.br") or endereco in modelos, endereco
        for link in re.findall(r"https?://[^\s\"'<>)]+", saida):
            assert "exemplo.com.br" in link or link in modelos, link
