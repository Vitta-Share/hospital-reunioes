"""Resumo das issues abertas por pessoa, agrupadas pelo PRD, a tela de início do `/tarefas`.

Só leitura. A coleta (uma consulta GraphQL e os estados de Onda do PedroOS) fica em
`coletar`; o miolo puro é `montar(issues)` e `painel(issues, ondas)`, que os testes
alimentam com dados de mentira.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

SEM_DONO = "Sem responsável"
RE_O_QUE_MUDA = re.compile(r"\*\*O que muda:\*\*\s*(.+)")
LARGURA = 110
RE_CONTROLE = re.compile(r"[\x00-\x1f\x7f]")
TRIAGEM = ("needs-triage", "needs-info")
ONDA_VIVA = ("rodando", "pronto-para-voce", "erro")
ONDA_VELHA = timedelta(days=3)


def limpo(t: str) -> str:
    """Texto de issue é de terceiros: sem caracteres de controle nem quebra de linha."""
    return RE_CONTROLE.sub(" ", t).strip()


def ler_fluxo(raiz) -> dict:
    """O `.claude/fluxo.json` que o instalador gera na raiz do Projeto; sem ele, vazio."""
    try:
        with open(f"{raiz}/.claude/fluxo.json", encoding="utf-8") as f:
            dado = json.load(f)
    except (OSError, ValueError):
        return {}
    return dado if isinstance(dado, dict) else {}


def nomes_do_fluxo(fluxo: dict) -> dict[str, str]:
    """Login para nome, da lista `pessoas` do fluxo.json; sem a lista, vazio (o login aparece como está)."""
    return {p["login"]: p["nome"] for p in fluxo.get("pessoas") or [] if p.get("login") and p.get("nome")}


def diretores_do_fluxo(fluxo: dict) -> set[str]:
    """Os logins com `papel: diretor` na lista `pessoas` do fluxo.json (ADR 0113 do Hospital); sem ninguém, vazio."""
    return {p["login"] for p in fluxo.get("pessoas") or [] if p.get("login") and p.get("papel") == "diretor"}


# O que o card do diretor espera dele. Um rótulo `falta:<tipo>` manda; sem ele, a pergunta (`needs-info`) é resposta,
# o card com Arquivo de apoio é documento e o resto é decisão.
FALTAS = ("documento", "resposta", "decisao")
NOME_DA_FALTA = {"documento": "documento", "resposta": "resposta", "decisao": "decisão"}


def falta_do_diretor(i: dict) -> str:
    labels = set(i.get("labels") or [])
    for f in FALTAS:
        if f"falta:{f}" in labels:
            return NOME_DA_FALTA[f]
    if "needs-info" in labels:
        return "resposta"
    if "arquivo-de-apoio" in labels:
        return "documento"
    return "decisão"


def marcar_diretor(issues: list[dict], diretores: set[str]) -> list[dict]:
    """Marca o card do diretor (`diretor_falta`) e o card cuja cadeia de bloqueio tem por raiz um card do diretor
    (`pelo_diretor`: [(número, falta)]). Raiz é o bloqueio aberto que não espera ninguém: o que só ele destrava.
    O diretor não faz merge; quem fecha o card dele é o Pedro ou o agente, e o bloqueio nativo solta o resto."""
    abertas = {i["number"]: i for i in issues}
    do_diretor = {i["number"]: falta_do_diretor(i) for i in issues
                  if set(i.get("assignees") or []) & diretores and not eh_prd(i)}

    def raizes(n: int) -> set[int]:
        vistos: set[int] = set()
        achadas: set[int] = set()
        pilha = list((abertas.get(n) or {}).get("bloqueios") or [])
        while pilha:
            b = pilha.pop()
            if b in vistos:
                continue
            vistos.add(b)
            acima = [x for x in (abertas.get(b) or {}).get("bloqueios") or [] if x in abertas]
            if acima:
                pilha.extend(acima)
            else:
                achadas.add(b)
        return achadas

    saida = []
    for i in issues:
        novo = dict(i)
        if i["number"] in do_diretor:
            novo["diretor_falta"] = do_diretor[i["number"]]
        pelo = sorted(r for r in raizes(i["number"]) if r in do_diretor)
        if pelo:
            novo["pelo_diretor"] = [(r, do_diretor[r]) for r in pelo]
        saida.append(novo)
    return saida


def linha_do_diretor(pelo: list[tuple[int, str]]) -> str:
    """'travado pelo diretor: #2554, falta decisão' (com dois cards, os dois)."""
    return "travado pelo diretor: " + "; ".join(f"#{n}, falta {f}" for n, f in pelo)


def eh_prd(i: dict) -> bool:
    return i["title"].startswith("PRD")


def o_que_muda(i: dict) -> str | None:
    """A linha "O que muda" do bloco Para o diretor, cortada em LARGURA."""
    m = RE_O_QUE_MUDA.search(i.get("body") or "")
    if not m:
        return None
    texto = limpo(m.group(1))
    return texto if len(texto) <= LARGURA else texto[: LARGURA - 3].rstrip() + "..."


def situacao(i: dict, na_onda: set[int] = frozenset()) -> str | None:
    """Onde o card está, pelos labels e pelos bloqueios abertos; None quando não há sinal."""
    labels = set(i.get("labels") or [])
    bloqueios = i.get("bloqueios") or []
    if "in-progress" in labels:
        return "andando"
    if i.get("pelo_diretor"):
        return linha_do_diretor(i["pelo_diretor"])
    if i.get("diretor_falta") and not bloqueios:
        return f"espera o diretor (falta {i['diretor_falta']})"
    if bloqueios:  # na Onda mas travada continua travada: a Onda espera o bloqueio
        return "travada por " + ", ".join(f"#{n}" for n in sorted(bloqueios))
    if i["number"] in na_onda:
        return "andando"
    if labels & set(TRIAGEM):
        return "triagem"
    if "ready-for-human" in labels:
        return "humana livre"
    if "ready-for-agent" in labels:
        return "agente livre"
    return None


def _titulo_prd(t: str) -> str:
    t = re.sub(r"^PRD:\s*", "", limpo(t))
    return t if len(t) <= 80 else t[:77].rstrip() + "..."


def montar(issues: list[dict], projeto: str = "Projeto", nomes: dict[str, str] | None = None,
           na_onda: set[int] = frozenset()) -> str:
    nomes = nomes or {}
    pais = {i["parent"]["number"] for i in issues if i.get("parent")}
    pessoas: dict[str, list[dict]] = {}
    for i in issues:
        for dono in i["assignees"] or [None]:
            pessoas.setdefault(nomes.get(dono, dono) if dono else SEM_DONO, []).append(i)

    # Pessoas com mais cards primeiro; quem não tem dono vai por último.
    ordem = sorted(pessoas, key=lambda p: (p == SEM_DONO, -len(pessoas[p]), p))
    linhas = [f"{projeto}: {len(issues)} abertas", ""]
    for p in ordem:
        cards = pessoas[p]
        linhas.append(f"{p} ({len(cards)})")
        grupos: dict[int | None, list[dict]] = {}
        titulos: dict[int, str] = {}
        for i in cards:
            if i.get("parent"):
                chave = i["parent"]["number"]
                titulos[chave] = i["parent"]["title"]
            elif eh_prd(i) or i["number"] in pais:
                chave = i["number"]
                titulos[chave] = i["title"]
            else:
                chave = None
            grupos.setdefault(chave, []).append(i)
        for chave in sorted(grupos, key=lambda k: (k is None, -(k or 0))):
            if chave is None:
                linhas.append("  Avulsas")
            else:
                linhas.append(f"  PRD #{chave} {_titulo_prd(titulos[chave])}")
            for i in sorted(grupos[chave], key=lambda x: x["number"]):
                titulo = "(o PRD)" if i["number"] == chave else limpo(i["title"])
                linhas.append(f"    #{i['number']} {titulo}")
                muda = o_que_muda(i)
                if muda and muda != limpo(i["title"]):
                    linhas.append(f"      muda: {muda}")
                if i["number"] != chave and (onde := situacao(i, na_onda)):
                    linhas.append(f"      está: {onde}")
        linhas.append("")
    return "\n".join(linhas).rstrip() + "\n"


def _grupo(i: dict) -> int | None:
    return i["parent"]["number"] if i.get("parent") else None


def _donos(i: dict, nomes: dict[str, str]) -> str:
    return ", ".join(nomes.get(d, d) for d in i["assignees"]) or SEM_DONO


def painel(issues: list[dict], ondas: list[dict] | None = None, nomes: dict[str, str] | None = None) -> str:
    """A matéria-prima da tela de início: Ondas vivas, PRDs, o que está livre e os gargalos."""
    nomes = nomes or {}
    ondas = ondas or []
    na_onda = {n for o in ondas for n in o["issues"]}
    abertas = {i["number"]: i for i in issues}
    linhas = ["== Painel", ""]

    linhas.append("Ondas vivas")
    for o in ondas:
        cards = []
        for n in o["issues"]:
            card = abertas.get(n) or {}
            travas = card.get("bloqueios") or []
            if card.get("pelo_diretor"):
                cards.append(f"#{n} ({linha_do_diretor(card['pelo_diretor'])})")
            else:
                cards.append(f"#{n}" + (f" (travada por {', '.join(f'#{b}' for b in sorted(travas))})" if travas else ""))
        linhas.append(f"  {o['id']} ({o['estado']}) PRD #{o['prd']}: " + ", ".join(cards))
    if not ondas:
        linhas.append("  nenhuma")
    linhas.append("")

    prds = sorted({i["number"] for i in issues if i.get("subs")} | {g for i in issues if (g := _grupo(i))}, reverse=True)
    linhas.append("PRDs")
    for n in prds:
        filhos = [i for i in issues if _grupo(i) == n]
        cont: dict[str, int] = {}
        for i in filhos:
            onde = (situacao(i, na_onda) or "sem label").split(" por ")[0].split(":")[0]
            cont[onde] = cont.get(onde, 0) + 1
        prd = abertas.get(n)
        titulo = _titulo_prd(prd["title"] if prd else next(i["parent"]["title"] for i in filhos))
        subs = (prd or {}).get("subs")
        feito = f" {subs['completed']}/{subs['total']} feitas" if subs and subs["total"] else ""
        estado_prd = ""
        if prd and set(prd.get("labels") or []) & set(TRIAGEM):
            estado_prd = " (PRD em triagem)"
        resumo = ", ".join(f"{v} {k}" for k, v in sorted(cont.items(), key=lambda kv: -kv[1])) or "sem fatias abertas"
        linhas.append(f"  PRD #{n} {titulo}{feito}{estado_prd}: {resumo}")
    linhas.append("")

    def livres(tipo: str) -> list[dict]:
        return [i for i in issues if situacao(i, na_onda) == tipo and i["number"] not in prds]

    linhas.append("Agente livre (pronto para Onda)")
    por_prd: dict[int | None, list[int]] = {}
    for i in livres("agente livre"):
        por_prd.setdefault(_grupo(i), []).append(i["number"])
    for g in sorted(por_prd, key=lambda k: (k is None, -(k or 0))):
        rotulo = f"PRD #{g}" if g else "Avulsas"
        linhas.append(f"  {rotulo}: " + ", ".join(f"#{n}" for n in sorted(por_prd[g])))
    if not por_prd:
        linhas.append("  nenhum")
    linhas.append("")

    for tipo, titulo in (("humana livre", "Humana livre"), ("triagem", "Triagem (grill ou resposta)")):
        linhas.append(titulo)
        achou = livres(tipo)
        for i in sorted(achou, key=lambda x: x["number"]):
            g = _grupo(i)
            linhas.append(f"  #{i['number']} {_donos(i, nomes)}{f' (PRD #{g})' if g else ''}: {limpo(i['title'])[:80]}")
        if not achou:
            linhas.append("  nenhuma")
        linhas.append("")

    trava: dict[int, list[int]] = {}
    for i in issues:
        for b in i.get("bloqueios") or []:
            trava.setdefault(b, []).append(i["number"])
    def cadeia(b: int) -> set[int]:
        """Todos os cards que esperam por `b`, direta ou indiretamente."""
        vistos: set[int] = set()
        pilha = list(trava.get(b, []))
        while pilha:
            n = pilha.pop()
            if n not in vistos:
                vistos.add(n)
                pilha.extend(trava.get(n, []))
        return vistos

    # Só a raiz de cada cadeia: o bloqueio que não espera ninguém é o que dá para destravar já. A raiz que é card do
    # diretor sai dos gargalos comuns e ganha a seção dela: o que está preso nele não é o Pedro quem solta.
    raizes = [b for b in trava if not (abertas.get(b) or {}).get("bloqueios")]
    do_diretor = [b for b in raizes if (abertas.get(b) or {}).get("diretor_falta")]
    if any(i.get("diretor_falta") for i in issues):
        linhas.append("Travas do diretor (o card dele e o que espera por ele)")
        for i in sorted((i for i in issues if i.get("diretor_falta")), key=lambda x: x["number"]):
            presos = sorted(cadeia(i["number"])) if i["number"] in do_diretor else []
            segura = f"; segura {', '.join(f'#{n}' for n in presos)}" if presos else ""
            linhas.append(f"  #{i['number']} {_donos(i, nomes)}, falta {i['diretor_falta']}{segura}: {limpo(i['title'])[:80]}")
        linhas.append("")
    raizes = [b for b in raizes if b not in do_diretor]
    linhas.append("Gargalos (a raiz que segura mais cards, direta ou indiretamente)")
    top = sorted(((b, cadeia(b)) for b in raizes), key=lambda kv: (-len(kv[1]), kv[0]))[:8]
    for b, travados in top:
        quem = abertas.get(b)
        dono = _donos(quem, nomes) if quem else "?"
        onde = (situacao(quem, na_onda) if quem else None) or "?"
        diretos = ", ".join(f"#{n}" for n in sorted(trava[b]))
        linhas.append(f"  #{b} ({dono}, {onde}) segura {len(travados)}; direto: {diretos}")
    if not top:
        linhas.append("  nenhum")
    return "\n".join(linhas).rstrip() + "\n"


def ler_ondas(slug: str | None, agora: datetime | None = None, base: Path | None = None) -> list[dict]:
    """Os estados de Onda do PedroOS ainda vivos (não terminada, mexida nos últimos 3 dias)."""
    if not slug:
        return []
    base = base or Path(os.environ.get("PEDROOS_ONDAS") or Path.home() / ".pedroos" / "ondas")
    agora = agora or datetime.now(timezone.utc)
    vivas = []
    for arq in sorted((base / slug).glob("*.json")):
        try:
            d = json.loads(arq.read_text(encoding="utf-8"))
            mexida = datetime.fromisoformat(d["atualizado"].replace("Z", "+00:00"))
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            continue
        if d.get("estado") in ONDA_VIVA and agora - mexida <= ONDA_VELHA:
            vivas.append({
                "id": limpo(str(d.get("id") or arq.stem)),
                "estado": d["estado"],
                "prd": d.get("prd"),
                "issues": [x["numero"] for x in d.get("issues") or [] if isinstance(x, dict) and "numero" in x],
            })
    return vivas


CONSULTA = """
query($q: String!) {
  search(query: $q, type: ISSUE, first: 100) {
    issueCount
    nodes { ... on Issue {
      number title body
      assignees(first: 10) { nodes { login } }
      parent { number title }
      labels(first: 20) { nodes { name } }
      blockedBy(first: 20) { nodes { number state } }
      subIssuesSummary { total completed }
    } }
  }
}
"""


def fluxo_do_repo() -> dict:
    try:
        raiz = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return {}
    return ler_fluxo(raiz)


def coletar() -> tuple[list[dict], str, dict[str, str], list[dict]]:
    repo = subprocess.run(
        ["gh", "repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"],
        capture_output=True, text=True, encoding="utf-8", check=True,
    ).stdout.strip()
    saida = subprocess.run(
        ["gh", "api", "graphql", "-f", f"query={CONSULTA}", "-f", f"q=repo:{repo} is:issue is:open"],
        capture_output=True, text=True, encoding="utf-8", check=True,
    ).stdout
    busca = json.loads(saida)["data"]["search"]
    if busca["issueCount"] > 100:
        print(f"Aviso: {busca['issueCount']} abertas, o resumo mostra só as 100 mais recentes.", file=sys.stderr)
    issues = [
        {
            "number": n["number"],
            "title": n["title"],
            "body": n["body"],
            "assignees": [a["login"] for a in n["assignees"]["nodes"]],
            "parent": n["parent"],
            "labels": [x["name"] for x in n["labels"]["nodes"]],
            "bloqueios": [x["number"] for x in n["blockedBy"]["nodes"] if x["state"] == "OPEN"],
            "subs": n["subIssuesSummary"] if n["subIssuesSummary"]["total"] else None,
        }
        for n in busca["nodes"]
    ]
    fluxo = fluxo_do_repo()
    issues = marcar_diretor(issues, diretores_do_fluxo(fluxo))
    return issues, fluxo.get("nome") or repo.split("/")[-1], nomes_do_fluxo(fluxo), ler_ondas(fluxo.get("slug"))


if __name__ == "__main__":
    issues, projeto, nomes, ondas = coletar()
    na_onda = {n for o in ondas for n in o["issues"]}
    print(montar(issues, projeto, nomes, na_onda))
    print(painel(issues, ondas, nomes), end="")
