"""Mudar só a cópia dos e-mails de acesso liga o job do backend (issue #2555).

`frontend/public/email-templates/` é o que o GoTrue manda ao usuário. O lint de
travessão e o teste que confere a cópia contra o gerador moram no job do
backend; se o detector `mudancas` não ligar o backend para essa pasta, um PR
que mexe só nela passa sem nenhum dos dois. O teste roda o script do passo
de verdade, com um `git` de mentira que devolve a lista de arquivos do PR.
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path

import yaml

RAIZ = Path(__file__).resolve().parent.parent
CI = RAIZ / ".github" / "workflows" / "ci.yml"


def _saidas(tmp_path: Path, arquivos: list[str]) -> dict[str, str]:
    passos = yaml.safe_load(CI.read_text(encoding="utf-8"))["jobs"]["mudancas"]["steps"]
    passo = next(p for p in passos if p.get("id") == "diff")
    pasta_bin = tmp_path / "bin"
    pasta_bin.mkdir()
    lista = tmp_path / "arquivos.txt"
    lista.write_text("\n".join(arquivos) + "\n", encoding="utf-8")
    git = pasta_bin / "git"
    git.write_text(f'#!/bin/sh\ncat "{lista}"\n', encoding="utf-8")
    git.chmod(0o755)
    saida = tmp_path / "saida.txt"
    env = {
        **os.environ,
        "PATH": f"{pasta_bin}{os.pathsep}{os.environ['PATH']}",
        "EVENTO": "pull_request",
        "BASE_SHA": "a",
        "HEAD_SHA": "b",
        "GITHUB_OUTPUT": str(saida),
    }
    subprocess.run(["bash", "-e", "-c", passo["run"]], env=env, check=True)
    return dict(
        linha.split("=", 1) for linha in saida.read_text(encoding="utf-8").split()
    )


def test_mudar_so_a_copia_dos_emails_de_acesso_liga_o_backend(tmp_path):
    saidas = _saidas(
        tmp_path, ["hospital-reunioes/frontend/public/email-templates/invite.html"]
    )
    assert saidas["backend"] == "true"


def test_mudar_outro_arquivo_do_front_nao_liga_o_backend(tmp_path):
    saidas = _saidas(tmp_path, ["hospital-reunioes/frontend/src/app/page.tsx"])
    assert saidas == {"backend": "false", "frontend": "true", "ferramenta": "false"}
