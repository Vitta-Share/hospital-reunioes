"""A passagem ao diretor do /tarefas do Hospital (ADR 0113 do Hospital, decisão 4)."""

from __future__ import annotations

import importlib.util
import json
from datetime import date
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / ".claude/skills/tarefas/scripts/passagem.py"
_spec = importlib.util.spec_from_file_location("passagem", SCRIPT)
passagem = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(passagem)

EU, DIR = "pedro", "felipe"


RASCUNHO = {"tipo": "needs-info", "por_que": "Parou na regra.", "preciso": "Escolher a 1 ou a 2.",
            "opcoes": ["Uma", "Outra"], "recomendacao": "A 1.", "devolver": "Responda e devolva ao Pedro."}


def test_rascunho_da_passagem_confere_o_que_falta():
    assert passagem.conferir(RASCUNHO)["opcoes"] == ["Uma", "Outra"]
    for ruim in [{**RASCUNHO, "tipo": "ready-for-agent"}, {**RASCUNHO, "preciso": " "},
                 {**RASCUNHO, "recomendacao": ""}, {**RASCUNHO, "por_que": "Parou " + chr(0x2014) + " na regra."}]:
        try:
            passagem.conferir(ruim)
        except ValueError:
            continue
        raise AssertionError(ruim)
    # Coisa a fazer não pede recomendação.
    assert passagem.conferir({**RASCUNHO, "tipo": "ready-for-human", "recomendacao": ""})


def test_secao_vai_para_o_comeco_e_troca_a_anterior():
    nova = passagem.secao(passagem.conferir(RASCUNHO), "Pedro", date(2026, 11, 27))
    assert nova.startswith("## 🔁 Por que este card passou para você")
    assert "**De:** Pedro, em 27/11/2026." in nova and "1. Uma\n2. Outra" in nova
    assert "**Minha recomendação:** A 1." in nova
    antigo = "## 🔁 Por que este card passou para você\n\n**Por quê:** velho.\n\n---\n\n## 👔 Para o diretor\n\nTexto."
    corpo = passagem.corpo_novo(antigo, nova)
    assert corpo.count("🔁") == 1 and "velho" not in corpo and corpo.endswith("## 👔 Para o diretor\n\nTexto.")
    assert passagem.corpo_novo("Só o corpo.", nova) == nova + "\n---\n\nSó o corpo."


def test_passar_escreve_o_corpo_comenta_e_troca_dono_e_label():
    chamadas = []

    def gh(*args):
        chamadas.append(args)
        if args[:2] == ("api", "user"):
            return json.dumps({"login": EU})
        if args[0] == "api":
            return json.dumps({"state": "open", "body": "Corpo.", "html_url": "u",
                               "labels": [{"name": "ready-for-agent"}, {"name": "fatia:P"}]})
        return ""

    gente = [{"login": EU, "nome": "Pedro", "papel": "socio"}, {"login": DIR, "nome": "Felipe", "papel": "diretor"}]
    r = passagem.passar("o/r", 5, RASCUNHO, gh=gh, pessoas=gente)
    assert r["diretor"] == DIR
    edicoes = [c for c in chamadas if c[:2] == ("issue", "edit")]
    assert "--body-file" in edicoes[0]
    assert any(c[:2] == ("issue", "comment") for c in chamadas)
    # A ordem importa: a seção já está no corpo quando o diretor recebe o aviso.
    assert chamadas.index(edicoes[1]) > max(i for i, c in enumerate(chamadas) if c[:2] == ("issue", "comment"))
    troca = edicoes[1]
    assert troca[troca.index("--add-assignee") + 1] == DIR and troca[troca.index("--remove-assignee") + 1] == EU
    assert troca[troca.index("--add-label") + 1] == "needs-info"
    assert "ready-for-agent" in troca and "fatia:P" not in troca
    assert f"@{DIR}" in passagem.comentario(DIR, 5) and passagem.comentario(DIR, 5).startswith("<!-- automacao -->")


