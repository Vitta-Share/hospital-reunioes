"""O Arquivo de apoio chega a quem desenvolve (ADR 0113, decisão 11).

`pegar-issue/scripts/arquivo_de_apoio.py <issue>`: com a label `arquivo-de-apoio`
no card, baixa a pasta do card do repositório privado `hospital-arquivos` para
`local/anexos/<issue>/apoio/` e imprime os caminhos.

Os testes rodam o script como o agente roda, num clone de mentira, com um `gh`
falso no PATH: o `issue view` devolve as labels e o `repo clone` clona um
`hospital-arquivos` de mentira, um repositório git local. O GitHub não entra.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parent.parent
SCRIPT = RAIZ / ".claude" / "skills" / "pegar-issue" / "scripts" / "arquivo_de_apoio.py"
ISSUE = "2342"

GH_FALSO = """#!/bin/sh
case "$1 $2" in
  "issue view") cat "$GH_LABELS" ;;
  "repo clone") [ -f "$GH_SEM_ACESSO" ] && { echo "GraphQL: Could not resolve to a Repository" >&2; exit 1; }
                git clone -q --no-checkout "file://$GH_ARQUIVOS" "$4" ;;
  *) echo "gh falso: $*" >&2; exit 1 ;;
esac
"""


def _git(pasta: Path, *args: str) -> None:
    subprocess.run(["git", "-C", str(pasta), *args], check=True, capture_output=True)


@pytest.fixture
def mundo(tmp_path):
    """O clone de quem desenvolve e o hospital-arquivos de mentira, com a pasta
    do card 2342 e a de um card vizinho que não pode vir junto."""
    tmp = tmp_path.resolve()
    clone = tmp / "clone"
    clone.mkdir()
    _git(clone, "init", "-q")

    arquivos = tmp / "hospital-arquivos"
    for caminho, texto in {
        "LEIA-ME.md": "o repositório",
        "2342-design-system/LEIA-ME.md": "Card: https://github.com/Vitta-Share/hospital-reunioes/issues/2342",
        "2342-design-system/2026-11-29/PLATAFORMA.md": "regras da plataforma",
        "234-outro-card/2026-11-01/planilha.csv": "nao pode vir",
        "23420-mais-um/x.md": "nao pode vir",
    }.items():
        (arquivos / caminho).parent.mkdir(parents=True, exist_ok=True)
        (arquivos / caminho).write_text(texto, encoding="utf-8")
    (arquivos / "2342-design-system" / "2026-11-29" / "entrega.zip").write_bytes(
        b"PK\x03\x04zip"
    )
    _git(arquivos, "init", "-q")
    _git(arquivos, "add", ".")
    _git(
        arquivos,
        "-c",
        "user.email=t@t",
        "-c",
        "user.name=t",
        "commit",
        "-qm",
        "arquivos",
    )

    falso = tmp / "bin"
    falso.mkdir()
    (falso / "gh").write_text(GH_FALSO, encoding="utf-8")
    (falso / "gh").chmod(0o755)
    return {"tmp": tmp, "clone": clone, "arquivos": arquivos, "bin": falso}


def rodar(
    mundo, labels: list[str], sem_acesso: bool = False
) -> subprocess.CompletedProcess:
    rotulos = mundo["tmp"] / "labels.json"
    rotulos.write_text(
        json.dumps({"labels": [{"name": n} for n in labels]}), encoding="utf-8"
    )
    ambiente = dict(os.environ)
    ambiente.update(
        PATH=f"{mundo['bin']}:{os.environ['PATH']}",
        GH_LABELS=str(rotulos),
        GH_ARQUIVOS=str(mundo["arquivos"]),
        GH_SEM_ACESSO=str(mundo["tmp"] / "sem-acesso") if sem_acesso else "/nao/existe",
        ARQUIVOS_REPO="pedrorezendefig/hospital-arquivos",
    )
    if sem_acesso:
        (mundo["tmp"] / "sem-acesso").write_text("x", encoding="utf-8")
    return subprocess.run(
        [sys.executable, str(SCRIPT), ISSUE],
        check=False,
        capture_output=True,
        text=True,
        env=ambiente,
        cwd=mundo["clone"],
    )


def test_baixa_so_a_pasta_do_card_para_local_anexos_apoio(mundo):
    feito = rodar(mundo, ["origem:diretor", "arquivo-de-apoio"])

    assert feito.returncode == 0, feito.stderr
    destino = mundo["clone"] / "local" / "anexos" / ISSUE / "apoio"
    assert feito.stdout.splitlines() == [
        str(destino / "2026-11-29" / "PLATAFORMA.md"),
        str(destino / "2026-11-29" / "entrega.zip"),
        str(destino / "LEIA-ME.md"),
    ]
    assert (destino / "2026-11-29" / "PLATAFORMA.md").read_text(
        encoding="utf-8"
    ) == "regras da plataforma"
    assert (destino / "2026-11-29" / "entrega.zip").read_bytes() == b"PK\x03\x04zip"
    # Nem o card 234 nem o 23420 vêm junto: o número casa inteiro.
    assert not list((mundo["clone"] / "local").rglob("planilha.csv"))
    assert not list((mundo["clone"] / "local").rglob("x.md"))


def test_sem_a_label_nao_clona_nada(mundo):
    feito = rodar(mundo, ["origem:diretor"])

    assert feito.returncode == 0, feito.stderr
    assert feito.stdout.strip() == "sem arquivo de apoio"
    assert not (mundo["clone"] / "local").exists()


def test_com_a_label_e_sem_a_pasta_do_card_sai_1_com_o_motivo(mundo):
    _git(mundo["arquivos"], "rm", "-rq", "2342-design-system")
    _git(
        mundo["arquivos"],
        "-c",
        "user.email=t@t",
        "-c",
        "user.name=t",
        "commit",
        "-qm",
        "sem a pasta",
    )

    feito = rodar(mundo, ["arquivo-de-apoio"])

    assert feito.returncode == 1
    assert "não tem a pasta 2342-<nome>" in feito.stderr


def test_sem_acesso_ao_repositorio_aponta_o_convite(mundo):
    feito = rodar(mundo, ["arquivo-de-apoio"], sem_acesso=True)

    assert feito.returncode == 1
    assert (
        "https://github.com/pedrorezendefig/hospital-arquivos/invitations"
        in feito.stderr
    )


def test_baixar_de_novo_troca_a_pasta_inteira(mundo):
    velho = (
        mundo["clone"]
        / "local"
        / "anexos"
        / ISSUE
        / "apoio"
        / "sobra-da-versao-antiga.md"
    )
    velho.parent.mkdir(parents=True)
    velho.write_text("velho", encoding="utf-8")

    feito = rodar(mundo, ["arquivo-de-apoio"])

    assert feito.returncode == 0, feito.stderr
    assert not velho.exists()


def test_link_simbolico_na_pasta_nao_traz_arquivo_de_fora(mundo):
    """Um link na pasta do card apontando para fora (um segredo do Mac de quem
    roda) não vira arquivo em local/anexos."""
    segredo = mundo["tmp"] / "segredo.txt"
    segredo.write_text("chave", encoding="utf-8")
    (mundo["arquivos"] / "2342-design-system" / "atalho.txt").symlink_to(segredo)
    (mundo["arquivos"] / "2342-design-system" / "pasta-atalho").symlink_to(mundo["tmp"])
    _git(mundo["arquivos"], "add", ".")
    _git(mundo["arquivos"], "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "links")

    feito = rodar(mundo, ["arquivo-de-apoio"])

    assert feito.returncode == 0, feito.stderr
    destino = mundo["clone"] / "local" / "anexos" / ISSUE / "apoio"
    assert "atalho" not in feito.stdout
    assert not (destino / "atalho.txt").exists()
    assert not (destino / "pasta-atalho").exists()
    assert (destino / "LEIA-ME.md").exists()
