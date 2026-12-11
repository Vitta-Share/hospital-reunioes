"""O comando único do `/tarefas`: uma coleta, uma classificação, uma tela.

Só leitura. Junta o resumo por pessoa e o painel (`resumo_issues.py`), quem trava quem, a fila de quem pede
(`minhas_issues.py`, só o semáforo e o Em andamento) e uma linha para as Ondas paradas e as pendências do git.

Uso:
  python3 tarefas.py [@login]          a tela do Projeto atual
  python3 tarefas.py --visual          soma o caminho e a árvore dos PRDs em Mermaid
  python3 tarefas.py --json            a visão de quem pede em JSON (a tela visual do PedroOS)
  python3 tarefas.py --todos [...]     todos os Projetos pelo PedroOS (o antigo /todas-issues; --plano, --lancar, --atualizar)
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import minhas_issues as mi  # noqa: E402
import resumo_issues as ri  # noqa: E402

PENDENCIAS = AQUI.parents[1] / "pendencias" / "scripts" / "pendencias.py"


def quem_trava(issues: list[dict], nomes: dict[str, str], na_onda: set[int]) -> list[str]:
    """Uma linha por bloqueio direto entre pessoas diferentes: `<dono> #raiz trava <outro> #card título`."""
    abertas = {i["number"]: i for i in issues}
    dono = lambda i: nomes.get(i["assignees"][0], i["assignees"][0]) if i["assignees"] else ri.SEM_DONO  # noqa: E731
    saida = []
    for i in sorted(issues, key=lambda x: x["number"]):
        if not (ri.situacao(i, na_onda) or "").startswith("travada por"):
            continue
        for b in sorted(i.get("bloqueios") or []):
            raiz = abertas.get(b)
            if raiz and dono(raiz) != dono(i):
                saida.append(f"{dono(raiz)} #{b} trava {dono(i)} #{i['number']} {ri.limpo(i['title'])[:80]}")
    return saida


def linha_de_pendencias() -> str:
    """A primeira linha do `/pendencias --sem-fetch` (rápido, sem rede): quantos repositórios têm algo parado."""
    try:
        r = subprocess.run([sys.executable, str(PENDENCIAS), "--sem-fetch"], capture_output=True, text=True,
                           encoding="utf-8", timeout=30)
        primeira = (r.stdout.strip().splitlines() or [""])[0].lstrip("# ").strip()
    except (OSError, subprocess.SubprocessError):
        primeira = ""
    return primeira or "sem leitura"


def todos(args: list[str]) -> None:
    """Só a lista, só leitura: o `tarefas.py` é a porta liberada como leitura no modo auto. Montar o plano e lançar
    as Ondas de todos os Projetos mudam estado e vão direto pelo `todas_issues.py`, com o "pode" de quem pediu."""
    if any(a != "--atualizar" for a in args):
        sys.exit("tarefas.py --todos só aceita --atualizar. Plano e lançamento: "
                 "python3 .claude/skills/tarefas/scripts/todas_issues.py --plano | --lancar <id> ...")
    os.execv(sys.executable, [sys.executable, str(AQUI / "todas_issues.py"), *args])


def main(args: list[str]) -> None:
    if "--todos" in args:
        todos([a for a in args if a != "--todos"])
    visual = "--visual" in args
    alvo = next((a.lstrip("@") for a in args if not a.startswith("--")), None)
    if "--json" in args:
        print(json.dumps(mi.visao(mi.coletar(alvo, True)), ensure_ascii=False))
        return

    repo = mi.gh("repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner").strip()
    login = alvo or mi.gh("api", "user", "-q", ".login").strip()
    prs = mi._prs()
    issues, projeto, nomes, ondas = ri.coletar(prs)
    na_onda = {n for o in ondas for n in o["issues"]}

    print(ri.montar(issues, projeto, nomes, na_onda))
    print(ri.painel(issues, ondas, nomes))

    print("== Quem trava quem (entre pessoas)")
    print("\n".join(f"  {x}" for x in quem_trava(issues, nomes, na_onda)) or "  ninguém")
    print()

    paradas = [o["id"] for o in ondas if o["estado"] in ("erro", "pronto-para-voce")]
    print("== Fora desta tela")
    print(f"  Ondas paradas: {', '.join(paradas) if paradas else 'nenhuma'} (todas as paradas, de todos os Projetos: /fechar-ondas)")
    print(f"  Git: {linha_de_pendencias()} (/pendencias)")
    print()

    # A fila de quem pede sai da MESMA coleta: o minhas_issues só desenha o semáforo e o Em andamento.
    d = {
        "repo": repo,
        "login": login,
        "agora": datetime.now(timezone.utc).isoformat(),
        "issues": [
            {**i, "blockedBy": i.get("bloqueios") or [], "updatedAt": i.get("updatedAt") or datetime.now(timezone.utc).isoformat()}
            for i in issues if login in (i.get("assignees") or [])
        ],
        "prs": prs,
        "worktrees": mi._worktrees(),
        "actions": mi._actions(repo),
        "medianas": {},
    }
    if visual:
        agora = datetime.now(timezone.utc)
        desde = (agora - mi.timedelta(days=mi.JANELA_TECNOLOGIA_DIAS)).date().isoformat()
        d["fechadas"] = mi._issues(repo, f"is:closed closed:>={desde} involves:{login}")
        d["tecnologia"] = [*mi._issues(repo, "is:open demanda-vitta in:body"),
                           *mi._issues(repo, f"is:closed closed:>={desde} demanda-vitta in:body")]
        print(mi.montar(d, True))
    else:
        print(mi.andamento(d))


if __name__ == "__main__":
    for fluxo in (sys.stdout, sys.stderr):
        fluxo.reconfigure(encoding="utf-8")
    try:
        main(sys.argv[1:])
    except subprocess.CalledProcessError as erro:
        motivo = (erro.stderr or "").strip().splitlines()
        sys.exit(f"falha ao consultar o GitHub ({' '.join(erro.cmd[:3])}): {motivo[0] if motivo else erro}")
