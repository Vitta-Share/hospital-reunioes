"""Texto do botão de chamada dos e-mails em maiúsculas (issue #2646, PRD #2526).

Pedido do diretor na aprovação da amostra (#2554): com a chave
`VISUAL_NOVO_DOCUMENTOS` ligada, o texto de todo botão de chamada sai em
maiúsculas. A decisão mora num lugar só, a macro `rotulo_do_botao` do
`_email_visual.html`, que usa o filtro `upper` do Jinja: converte o acento e
não depende de o cliente de e-mail respeitar `text-transform`. Com a chave
desligada, o texto fica como hoje. Os 4 e-mails de acesso do Supabase saem do
`supabase/templates/generate_templates.py`, que não tem chave: já saem com o
botão em maiúsculas.
"""

from __future__ import annotations

import datetime as dt
import re
import subprocess
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from jinja2 import ChainableUndefined, Environment, FileSystemLoader

from app.config import settings
from app.services import visual_documentos
from app.services.email_service import TEMPLATES_DIR
from app.services.ouvidoria_notificacoes import montar_nova_demanda
from app.services.reuniao_email_service import _montar_contexto, _renderizar

FUSO = ZoneInfo("America/Sao_Paulo")
AGORA = dt.datetime(2026, 8, 25, 14, 0, tzinfo=FUSO)
RAIZ = Path(__file__).resolve().parents[2]

MODELOS_COM_BOTAO = sorted(
    caminho.name
    for caminho in Path(TEMPLATES_DIR).glob("email_*.html")
    if "fundo_do_botao" in caminho.read_text(encoding="utf-8")
)

# O link do botão de chamada: o único com o fundo de ação no estilo.
_BOTAO = re.compile(r'<a href="[^"]*"\s+style="display:inline-block;[^"]*padding:13px 36px;[^"]*">(.*?)</a>', re.S)


def _texto_do_botao(html: str) -> str:
    achado = _BOTAO.search(html)
    assert achado, "o e-mail perdeu o botão de chamada"
    return " ".join(achado.group(1).split())


def _renderizar_modelo(modelo: str) -> str:
    ambiente = visual_documentos.registrar(
        Environment(loader=FileSystemLoader(str(TEMPLATES_DIR)), autoescape=True, undefined=ChainableUndefined)
    )
    # rotulo_botao: o e-mail do degrau recebe o texto do botão pelo contexto.
    return ambiente.get_template(modelo).render(link="https://app.exemplo/x", rotulo_botao="Responder a demanda")


def test_ha_e_mails_com_botao_de_chamada():
    assert len(MODELOS_COM_BOTAO) >= 20


@pytest.mark.parametrize("modelo", MODELOS_COM_BOTAO)
def test_botao_de_todo_e_mail_sai_em_maiusculas_com_a_chave_ligada(modelo, monkeypatch):
    monkeypatch.setattr(settings, "visual_novo_documentos", True)
    texto = _texto_do_botao(_renderizar_modelo(modelo))

    assert texto
    assert texto == texto.upper()


@pytest.mark.parametrize("modelo", MODELOS_COM_BOTAO)
def test_botao_fica_como_hoje_com_a_chave_desligada(modelo, monkeypatch):
    monkeypatch.setattr(settings, "visual_novo_documentos", False)
    texto = _texto_do_botao(_renderizar_modelo(modelo))

    assert texto != texto.upper()


def test_botao_do_convite_de_reuniao_sai_em_maiusculas_com_acento(monkeypatch):
    monkeypatch.setattr(settings, "visual_novo_documentos", True)
    reuniao = {"id_reuniao": "R-1", "titulo": "Reunião de Qualidade", "data": "2026-08-27"}
    html = _renderizar("email_convite_reuniao.html", _montar_contexto(reuniao, "Ana Souza", "Bruno Lima"))

    assert _texto_do_botao(html) == "VER REUNIÃO NA PLATAFORMA"


def _nova_demanda() -> str:
    caso = {
        "id": "uuid-7",
        "protocolo": "2026-0007",
        "setor": "Recepcao",
        "categoria": "Atendimento",
        "extrato_para_o_setor": "Paciente relata demora no atendimento da recepção.",
        "gravidade": "medio",
        "prazo_area_em": dt.datetime(2026, 8, 31, 17, 0, tzinfo=FUSO).isoformat(),
        "sigilo_reforcado": False,
        "anonimo": False,
        "manifestante_nome": "Joana da Silva",
    }
    _, html, _ = montar_nova_demanda(caso, "Maria", AGORA, frozenset())
    return html


def test_botao_da_ouvidoria_sai_em_maiusculas_e_o_corpo_nao_muda(monkeypatch):
    monkeypatch.setattr(settings, "visual_novo_documentos", True)
    html = _nova_demanda()

    assert _texto_do_botao(html) == "ABRIR A DEMANDA DA OUVIDORIA"
    assert "Paciente relata demora no atendimento da recepção." in html


def test_botao_da_ouvidoria_como_hoje_com_a_chave_desligada(monkeypatch):
    monkeypatch.setattr(settings, "visual_novo_documentos", False)

    assert _texto_do_botao(_nova_demanda()) == "Abrir a demanda da Ouvidoria"


# Os 4 e-mails de acesso: o gerador grava a mesma saída nas duas pastas.
_PASTAS_DE_ACESSO = [RAIZ / "supabase" / "templates", RAIZ / "frontend" / "public" / "email-templates"]
_BOTAO_DE_ACESSO = re.compile(
    r'<a href="[^"]*"\s+style="display:inline-block;[^"]*padding:16px 40px;[^"]*">(.*?)</a>', re.S
)


@pytest.mark.parametrize("pasta", _PASTAS_DE_ACESSO, ids=["supabase", "frontend"])
@pytest.mark.parametrize("arquivo", ["recovery.html", "confirmation.html", "magic_link.html", "invite.html"])
def test_botao_dos_e_mails_de_acesso_sai_em_maiusculas(pasta, arquivo):
    achado = _BOTAO_DE_ACESSO.search((pasta / arquivo).read_text(encoding="utf-8"))
    assert achado, f"{arquivo} perdeu o botão"
    texto = " ".join(achado.group(1).split())

    assert texto
    assert texto == texto.upper()


def test_gerador_dos_e_mails_de_acesso_poe_o_botao_em_maiusculas(tmp_path):
    # Roda uma cópia do gerador numa pasta de teste: ele grava ao lado de si e
    # em frontend/public/email-templates, dois níveis acima.
    copia = tmp_path / "supabase" / "templates" / "generate_templates.py"
    copia.parent.mkdir(parents=True)
    copia.write_text(
        (RAIZ / "supabase" / "templates" / "generate_templates.py").read_text(encoding="utf-8"), encoding="utf-8"
    )
    subprocess.run([sys.executable, str(copia)], check=True, capture_output=True)

    recuperacao = (copia.parent / "recovery.html").read_text(encoding="utf-8")
    achado = _BOTAO_DE_ACESSO.search(recuperacao)
    assert achado, "o gerador perdeu o botão"
    assert " ".join(achado.group(1).split()) == "REDEFINIR MINHA SENHA"
