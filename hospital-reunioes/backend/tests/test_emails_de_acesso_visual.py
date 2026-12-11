"""Os 4 e-mails de acesso no núcleo da marca (issue #2555, PRD #2526, ADR 0124).

Confirmação, convite, link de entrada e troca de senha saem do
`supabase/templates/generate_templates.py`, fora do Jinja do backend, e são
servidos ao GoTrue pela cópia em `frontend/public/email-templates/`. Na virada
eles ganham os valores do núcleo (fonte, azuis, botão sólido), o texto do botão
em maiúsculas, como os e-mails do backend (#2646), e perdem os travessões.
"""

from __future__ import annotations

import importlib.util
import re
from pathlib import Path

import pytest

from app.services.visual_documentos import NUCLEO

RAIZ = Path(__file__).resolve().parents[2]
GERADOR = RAIZ / "supabase" / "templates" / "generate_templates.py"
PASTAS = (RAIZ / "supabase" / "templates", RAIZ / "frontend" / "public" / "email-templates")
E_MAILS = ("confirmation.html", "invite.html", "magic_link.html", "recovery.html")
# Os valores de antes da virada: o azul do degradê, o azul do botão, o cinza do
# Tailwind e a fonte sem a HP Simplified.
VALORES_DE_ANTES = ("#2B2E7E", "#2558A0", "#3b82f6", "#edf2f7", "#1e293b", "linear-gradient", "box-shadow")
_BOTAO = re.compile(r'<a href="[^"]*"\s+style="display:inline-block;[^"]*">(.*?)</a>', re.S)


def _gerador():
    spec = importlib.util.spec_from_file_location("generate_templates", GERADOR)
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


@pytest.mark.parametrize("pasta", PASTAS, ids=lambda p: p.parent.name)
@pytest.mark.parametrize("nome", E_MAILS)
def test_arquivo_servido_e_o_que_o_gerador_escreve(nome, pasta):
    assert (pasta / nome).read_text(encoding="utf-8") == _gerador().gerar()[nome]


@pytest.mark.parametrize("nome", E_MAILS)
def test_e_mail_de_acesso_usa_os_valores_do_nucleo(nome):
    html = _gerador().gerar()[nome]
    for papel in ("cor_acao", "cor_fundo_tela", "cor_texto", "cor_texto_secundario", "cor_superficie_marca"):
        assert NUCLEO[papel] in html, papel
    assert f"font-family:{NUCLEO['fonte']}" in html
    assert "@font-face{font-family:'HP Simplified'" in html
    assert f"background-color:{NUCLEO['cor_acao']}" in html
    for antigo in VALORES_DE_ANTES:
        assert antigo.lower() not in html.lower(), antigo


@pytest.mark.parametrize("nome", E_MAILS)
def test_e_mail_de_acesso_sem_travessao_nem_meia_risca(nome):
    html = _gerador().gerar()[nome]
    assert "—" not in html
    assert "–" not in html


@pytest.mark.parametrize("nome", E_MAILS)
def test_botao_do_e_mail_de_acesso_sai_em_maiusculas(nome):
    achado = _BOTAO.search(_gerador().gerar()[nome])
    assert achado, "o e-mail perdeu o botão de chamada"
    texto = " ".join(achado.group(1).split())
    assert texto
    assert texto == texto.upper()


def test_botao_do_convite_converte_o_acento():
    achado = _BOTAO.search(_gerador().gerar()["invite.html"])
    assert " ".join(achado.group(1).split()) == "ACEITAR CONVITE E CRIAR CONTA"
