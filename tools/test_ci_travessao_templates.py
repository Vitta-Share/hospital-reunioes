"""A trava de travessão do CI cobre os e-mails de acesso (issue #2555, ADR 0013).

Os 4 e-mails de acesso saem do `supabase/templates/` e são servidos pela cópia
em `frontend/public/email-templates/`. O passo "Lint travessão" do job do
backend roda aqui de verdade, numa árvore de mentira com o travessão em cada
pasta, e precisa falhar em todas.
"""

from __future__ import annotations

import subprocess
from pathlib import Path

import pytest
import yaml

RAIZ = Path(__file__).resolve().parent.parent
CI = RAIZ / ".github" / "workflows" / "ci.yml"
PASTAS = ("backend/app/templates", "supabase/templates", "frontend/public/email-templates")


def _script_do_lint() -> str:
    for job in yaml.safe_load(CI.read_text(encoding="utf-8"))["jobs"].values():
        for passo in job.get("steps", []):
            if passo.get("name", "").startswith("Lint travessão"):
                return passo["run"]
    raise AssertionError("o CI perdeu o passo Lint travessão")


def _arvore(tmp_path: Path, suja: str | None) -> Path:
    app = tmp_path / "hospital-reunioes"
    for pasta in PASTAS:
        (app / pasta).mkdir(parents=True)
        texto = "Hospital São Matheus—Reuniões" if pasta == suja else "Hospital, Reuniões"
        (app / pasta / "modelo.html").write_text(texto, encoding="utf-8")
    return app / "backend"


@pytest.mark.parametrize("suja", PASTAS)
def test_lint_do_ci_pega_o_travessao_em_cada_pasta_de_modelo(suja, tmp_path):
    backend = _arvore(tmp_path, suja)
    feito = subprocess.run(["bash", "-c", _script_do_lint()], cwd=backend, capture_output=True, text=True)
    assert feito.returncode != 0, feito.stdout


def test_lint_do_ci_passa_sem_travessao(tmp_path):
    backend = _arvore(tmp_path, None)
    feito = subprocess.run(["bash", "-c", _script_do_lint()], cwd=backend, capture_output=True, text=True)
    assert feito.returncode == 0, feito.stdout + feito.stderr
