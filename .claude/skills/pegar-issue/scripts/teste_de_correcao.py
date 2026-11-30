#!/usr/bin/env python3
"""Abre o Teste de correção: o card que pede ao diretor para conferir um bug corrigido.

Quem corrige um bug (a sessão do botão Corrigir do PedroOS, ou o `/pegar-issue` de um bug)
roda este script depois que a correção chega à produção. Sai um card novo,
"[Teste de Correção] <título do bug>", no nome do diretor do Projeto (o `papel: diretor`
das pessoas do `.claude/fluxo.json`), em `ready-for-human` e ligado ao bug. O bug precisa
estar fechado: a correção fecha o card dele no merge. Rodar de novo para o mesmo bug não
cria outro card: devolve o que já existe, achado na linha do tempo do próprio bug (o card
novo cita o bug, e o GitHub registra a citação ali). No Projeto sem diretor, avisa e não cria nada.

Uso: python3 .claude/skills/pegar-issue/scripts/teste_de_correcao.py <N do bug> <arquivo com o passo a passo>
"""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "onda-enxuta" / "scripts"))
import fluxo as config_do_fluxo  # noqa: E402

PREFIXO = "[Teste de Correção]"
LABEL = "ready-for-human"


def marcador(numero: int) -> str:
    return f"<!-- teste-de-correcao: {numero} -->"


def diretor_do(pessoas: list[dict]) -> str | None:
    """O login do diretor do Projeto; None quando o Projeto não tem diretor."""
    achados = [p["login"] for p in pessoas if p.get("papel") == "diretor"]
    if len(achados) > 1:
        raise ValueError("o .claude/fluxo.json tem mais de um diretor")
    return achados[0] if achados else None


def conferir_passos(texto: str) -> str:
    passos = texto.strip()
    if not passos:
        raise ValueError("o arquivo do passo a passo está vazio")
    if chr(0x2014) in passos or chr(0x2013) in passos:
        raise ValueError("o passo a passo tem travessão ou meia-risca")
    return passos


def corpo(numero: int, titulo: str, passos: str, de: str, eu: str, hoje: date) -> str:
    return "\n\n".join([
        marcador(numero) + "\n## 🔁 Por que este card está com você",
        f"**De:** {de}, em {hoje.strftime('%d/%m/%Y')}.",
        f"**Por quê:** o bug #{numero} ({titulo}) foi corrigido e a correção já está no ar.",
        "**O que preciso de você:** repita no app o caminho que dava o erro, seguindo o passo a passo abaixo, "
        "e me diga se o problema sumiu.",
        '**Como devolver:** se funcionou, comente "testado, funcionou" e feche este card. Se o erro continua, '
        f"comente o que apareceu (um print ajuda), deixe o card aberto e ponha no nome de @{eu}.",
        "---",
        "## Passo a passo",
        passos,
        "## Como saber que acabou",
        f"Você seguiu os passos e o erro da #{numero} não apareceu mais.",
    ]) + "\n"


# Os cards que citam o bug, um JSON por linha: a linha do tempo do bug, página a página. A busca do GitHub não
# serve aqui: demora a indexar o card novo e devolve só a primeira página.
CITAM = '.[] | select(.event == "cross-referenced") | .source.issue | {number, html_url, title, body}'


def ja_aberto(repo: str, numero: int, gh) -> dict | None:
    """O Teste de correção que este bug já tem, ou None."""
    saida = gh("api", "--paginate", f"repos/{repo}/issues/{numero}/timeline", "--jq", CITAM)
    do_repo = f"https://github.com/{repo}/issues/".lower()
    for linha in saida.splitlines():
        if not linha.strip():
            continue
        i = json.loads(linha)
        if (
            str(i.get("html_url") or "").lower().startswith(do_repo)
            and str(i.get("title") or "").startswith(PREFIXO)
            and marcador(numero) in (i.get("body") or "")
        ):
            return i
    return None


def _gh(*args: str) -> str:
    r = subprocess.run(["gh", *args], capture_output=True, text=True, encoding="utf-8", check=False)
    if r.returncode != 0:
        raise RuntimeError(f"gh {' '.join(args[:3])}: {r.stderr.strip()[:300]}")
    return r.stdout


def abrir(numero: int, passos: str, pessoas: list[dict], gh=_gh, hoje: date | None = None) -> dict:
    """Cria o Teste de correção do bug `numero`, ou devolve o que já existe. Sem diretor: {"sem_diretor": True}."""
    passos = conferir_passos(passos)
    diretor = diretor_do(pessoas)
    if not diretor:
        return {"sem_diretor": True}
    repo = gh("api", "repos/{owner}/{repo}", "--jq", ".full_name").strip()
    bug = json.loads(gh("api", f"repos/{repo}/issues/{numero}"))
    if "pull_request" in bug:
        raise ValueError(f"a #{numero} é um PR, não o card do bug")
    if bug.get("state") != "closed":
        raise ValueError(f"o bug #{numero} ainda está aberto: o Teste de correção só nasce com a correção em produção")
    ja = ja_aberto(repo, numero, gh)
    if ja:
        return {"ok": True, "criou": False, "numero": ja["number"], "url": ja["html_url"], "diretor": diretor}
    eu = gh("api", "user", "--jq", ".login").strip()
    de = next((p.get("nome") for p in pessoas if p.get("login") == eu), None) or eu
    with tempfile.TemporaryDirectory() as tmp:
        arq = Path(tmp) / "corpo.md"
        arq.write_text(corpo(numero, bug["title"], passos, de, eu, hoje or date.today()), encoding="utf-8")
        novo = json.loads(gh(
            "api", f"repos/{repo}/issues", "-f", f"title={PREFIXO} {bug['title']}", "-F", f"body=@{arq}",
            "-f", f"assignees[]={diretor}", "-f", f"labels[]={LABEL}",
        ))
    return {"ok": True, "criou": True, "numero": novo["number"], "url": novo["html_url"], "diretor": diretor}


def main(argv: list[str]) -> int:
    if len(argv) != 2 or not argv[0].isdigit():
        print(__doc__.strip().splitlines()[-1], file=sys.stderr)
        return 2
    try:
        pessoas = config_do_fluxo.carregar().get("pessoas") or []
        r = abrir(int(argv[0]), Path(argv[1]).read_text(encoding="utf-8"), pessoas)
    except (ValueError, RuntimeError, OSError, config_do_fluxo.Erro) as e:
        print(f"teste de correção: {e}", file=sys.stderr)
        return 1
    if r.get("sem_diretor"):
        print("teste de correção: este Projeto não tem diretor no .claude/fluxo.json; nada a criar")
        return 0
    feito = "criado" if r["criou"] else "já existia"
    print(f"Teste de correção {feito}: #{r['numero']} {r['url']} (no nome de {r['diretor']})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
