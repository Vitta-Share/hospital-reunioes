#!/usr/bin/env python3
"""Conferência por foto das telas contra a referência (issue #2461, PRD #2342).

Fotografa as telas do app rodando no localhost e monta a página lado a lado
com as capturas do site de referência.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

PASTA = Path(__file__).resolve().parent
TABELA = PASTA / "conferencia_telas.json"


def carregar_tabela(caminho: Path = TABELA) -> dict:
    """As telas da referência e a rota do app que equivale a cada uma."""
    return json.loads(caminho.read_text(encoding="utf-8"))["telas"]


def capturas_da_tabela(tabela: dict) -> list[str]:
    """Todas as capturas que a tabela aponta, como `desktop/x.png`."""
    return [c for tela in tabela.values() for c in tela["capturas"]]


def raiz_do_clone_principal() -> Path:
    """A raiz do clone principal, achada de qualquer worktree.

    O `local/` (pacote do diretor e fotos) vive só no clone principal: o
    `--git-common-dir` de um worktree aponta para o `.git` dele.
    """
    try:
        saida = subprocess.run(
            ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
            cwd=PASTA,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return PASTA.parent
    return Path(saida).parent


def pasta_das_capturas(raiz: Path) -> Path | None:
    """A pasta `3-auditoria/capturas` do pacote baixado (a entrega mais nova)."""
    achadas = sorted((raiz / "local/anexos/2342/apoio").glob("*/*/3-auditoria/capturas"))
    return achadas[-1] if achadas else None


def conferir_tabela(tabela: dict, pasta: Path) -> list[str]:
    """Cada captura do pacote precisa de uma tela com rota na tabela."""
    com_rota = {c for tela in tabela.values() if tela.get("rota") for c in tela["capturas"]}
    do_pacote = sorted(p.relative_to(pasta).as_posix() for p in pasta.glob("*/*.png"))
    return [f"captura sem rota na tabela: {c}" for c in do_pacote if c not in com_rota]
