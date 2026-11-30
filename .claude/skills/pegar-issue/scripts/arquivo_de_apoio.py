#!/usr/bin/env python3
"""Baixa o Arquivo de apoio de um card (ADR 0113, decisão 11).

O arquivo que o diretor manda (zip de design, especificação, planilha, PDF) mora
no repositório privado `hospital-arquivos`, numa pasta por card
(`<N>-<nome curto>/<AAAA-MM-DD>/`). O card, público, leva a label
`arquivo-de-apoio` e o link da pasta. Quem desenvolve busca por aqui: o
`/pegar-issue`, o `onda-implementador` e o `onda-corretor` chamam este script
quando o card tem a label.

Uso:
  python3 .claude/skills/pegar-issue/scripts/arquivo_de_apoio.py <issue>

Lê as labels da issue pelo `gh`. Sem a label, imprime "sem arquivo de apoio" e
sai 0. Com ela, clona o `hospital-arquivos` só com a pasta do card (clone raso e
parcial, pelo `gh`, que usa o login de quem roda) e copia a pasta para
`local/anexos/<issue>/apoio/` na raiz do clone em que roda (fora do git; o
`/subir` apaga `local/anexos/<issue>` ao abrir o PR). Imprime um caminho por
linha; o agente lê cada um como arquivo. Um `.zip` que veio junto fica como
está: o conteúdo aberto já mora ao lado dele.

Saída 1 com o motivo no stderr quando não deu (sem acesso ao repositório, pasta
do card ausente): quem chama segue sem o arquivo e cita o motivo no relatório.

`ARQUIVOS_REPO` troca o repositório (testes).
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

LABEL = "arquivo-de-apoio"
REPO_PADRAO = "pedrorezendefig/hospital-arquivos"


class Falha(Exception):
    """O motivo, numa frase, de não ter baixado."""


def rodar(*args: str, cwd: Path | None = None) -> str:
    feito = subprocess.run(list(args), check=False, capture_output=True, text=True, cwd=cwd)
    if feito.returncode != 0:
        raise Falha(
            f"`{' '.join(args[:3])}` falhou: {feito.stderr.strip().splitlines()[-1:] or ['sem mensagem']}"
        )
    return feito.stdout


def tem_a_label(numero: str) -> bool:
    labels = (
        json.loads(rodar("gh", "issue", "view", numero, "--json", "labels")).get(
            "labels"
        )
        or []
    )
    return LABEL in {(item or {}).get("name") for item in labels}


def pasta_do_card(pastas: list[str], numero: str) -> str:
    """A pasta `<N>` ou `<N>-<nome>`; `23` não casa com `2342-...`."""
    casou = [p for p in pastas if re.fullmatch(rf"{numero}(-.+)?", p)]
    if not casou:
        raise Falha(
            f"o card tem a label {LABEL}, mas o hospital-arquivos não tem a pasta {numero}-<nome>"
        )
    return min(casou)


def baixar(numero: str, repo: str, destino: Path) -> list[Path]:
    with tempfile.TemporaryDirectory() as tmp:
        clone = Path(tmp) / "arquivos"
        try:
            rodar(
                "gh",
                "repo",
                "clone",
                repo,
                str(clone),
                "--",
                "-q",
                "--depth",
                "1",
                "--filter=blob:none",
                "--no-checkout",
            )
        except Falha as exc:
            raise Falha(
                f"sem acesso ao {repo}: aceite o convite em https://github.com/{repo}/invitations ({exc})"
            ) from exc
        pastas = rodar("git", "ls-tree", "-d", "--name-only", "HEAD", cwd=clone).split()
        pasta = pasta_do_card(pastas, numero)
        rodar("git", "sparse-checkout", "set", pasta, cwd=clone)
        rodar("git", "checkout", "-q", cwd=clone)
        if destino.exists():
            shutil.rmtree(destino)
        # Link simbólico copiado como link e apagado: um link na pasta não traz
        # arquivo de fora dela (do Mac de quem roda) para o local/anexos.
        shutil.copytree(clone / pasta, destino, symlinks=True)
    return _so_arquivos(destino)


def _so_arquivos(destino: Path) -> list[Path]:
    arquivos = []
    for pasta, dirs, nomes in os.walk(destino, followlinks=False):
        for nome in dirs + nomes:
            caminho = Path(pasta) / nome
            if caminho.is_symlink():
                caminho.unlink()
            elif nome in nomes:
                arquivos.append(caminho)
    return sorted(arquivos)


def main(argv: list[str], env=os.environ) -> int:
    if len(argv) != 2 or not argv[1].isdigit():
        print("uso: arquivo_de_apoio.py <issue>", file=sys.stderr)
        return 2
    numero = argv[1]
    try:
        if not tem_a_label(numero):
            print("sem arquivo de apoio")
            return 0
        raiz = Path(rodar("git", "rev-parse", "--show-toplevel").strip())
        arquivos = baixar(
            numero,
            env.get("ARQUIVOS_REPO") or REPO_PADRAO,
            raiz / "local" / "anexos" / numero / "apoio",
        )
    except Falha as exc:
        print(f"arquivo de apoio não baixado: {exc}", file=sys.stderr)
        return 1
    for arquivo in arquivos:
        print(arquivo)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
