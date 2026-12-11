"""Os três grupos de quem faz do `/tarefas` e as classificações que os alimentam.

Refino pendente, PR parado, card que voltou do diretor e a linha Acesso do card humano. O GitHub não entra no teste.
"""

from __future__ import annotations

import importlib.util
import sys
from datetime import datetime, timezone
from pathlib import Path

PASTA = Path(__file__).resolve().parent.parent / ".claude" / "skills" / "tarefas" / "scripts"
sys.path.insert(0, str(PASTA))


def _carregar(nome):
    spec = importlib.util.spec_from_file_location(nome, PASTA / f"{nome}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


ri = _carregar("resumo_issues")
mi = _carregar("minhas_issues")
ta = _carregar("tarefas")

AGORA = datetime(2026, 12, 10, 12, tzinfo=timezone.utc)
DIRETOR = {"felipe"}


def card(n, labels=(), donos=("pedro",), pai=None, corpo="", bloqueios=(), comentario=None, subs=None, titulo=None):
    return {
        "number": n,
        "title": titulo or f"card {n}",
        "body": corpo,
        "assignees": list(donos),
        "parent": {"number": pai, "title": f"PRD {pai}"} if pai else None,
        "labels": list(labels),
        "bloqueios": list(bloqueios),
        "subs": subs,
        "ultimo_comentario": comentario,
    }


def classificar(issues, prs=()):
    issues = ri.marcar_refino(issues)
    issues = ri.marcar_prs(issues, list(prs), AGORA)
    return ri.marcar_diretor(issues, DIRETOR)


def por_numero(issues):
    return {i["number"]: i for i in issues}


# Refino pendente


def test_prd_do_diretor_sem_refino_segura_as_fatias_pelo_refino_e_nao_pelo_diretor():
    prd = card(10, ["needs-triage", "origem:diretor"], donos=("felipe",), subs={"total": 2, "completed": 0})
    filho = card(11, ["needs-triage", "ready-for-agent"], donos=("felipe",), pai=10)
    neto = card(12, ["ready-for-agent"], pai=10, bloqueios=(11,))
    c = por_numero(classificar([prd, filho, neto]))
    assert c[11]["refino"] == 10
    assert "diretor_falta" not in c[11]
    assert ri.situacao(c[11]) == "espera o Refino do #10"
    assert "pelo_diretor" not in c[12]


def test_prd_com_marca_de_refino_volta_a_ser_do_diretor():
    prd = card(10, ["needs-triage", "origem:diretor"], donos=("felipe",), subs={"total": 1, "completed": 0},
               corpo="<!-- refino -->")
    filho = card(11, ["ready-for-agent"], donos=("felipe",), pai=10)
    c = por_numero(classificar([prd, filho]))
    assert "refino" not in c[11]
    assert c[11]["diretor_falta"] == "decisão"


def test_prd_sem_needs_triage_nao_e_refino():
    prd = card(10, ["ready-for-agent", "origem:diretor"], subs={"total": 1, "completed": 0})
    filho = card(11, ["ready-for-agent"], pai=10)
    assert "refino" not in por_numero(classificar([prd, filho]))[11]


def test_prd_do_time_em_triagem_nao_e_refino():
    prd = card(10, ["needs-triage"], subs={"total": 1, "completed": 0})
    filho = card(11, ["ready-for-agent"], pai=10)
    assert "refino" not in por_numero(classificar([prd, filho]))[11]


# Voltou do diretor


def test_card_do_diretor_com_a_ultima_resposta_dele_voltou():
    c = por_numero(classificar([card(20, ["ready-for-human"], donos=("felipe",), comentario="felipe"),
                                card(21, ["ready-for-agent"], bloqueios=(20,))]))
    assert c[20].get("voltou") is True
    assert "diretor_falta" not in c[20]
    assert ri.situacao(c[20]) == "voltou para você (o diretor respondeu)"
    assert ri.situacao(c[21]) == "travada por #20"


def test_card_do_diretor_com_a_ultima_resposta_do_time_segue_com_ele():
    c = por_numero(classificar([card(20, ["ready-for-human"], donos=("felipe",), comentario="pedro")]))
    assert "voltou" not in c[20]
    assert c[20]["diretor_falta"] == "decisão"


# PR parado


def test_card_com_pr_parado_pela_branch_sai_como_pr_parado():
    pr = {"number": 99, "headRefName": "feat/tela-2414", "updatedAt": "2026-12-02T04:00:00Z", "closes": []}
    c = por_numero(classificar([card(2414, ["ready-for-agent"], donos=("lucas",))], [pr]))
    assert c[2414]["pr"] == {"numero": 99, "dias": 8, "parado": True}
    assert ri.situacao(c[2414]) == "PR #99 parado há 8 dias"


def test_card_com_pr_recente_pelo_closes_sai_como_pr_aberto():
    pr = {"number": 98, "headRefName": "fix/x", "updatedAt": "2026-12-09T12:00:00Z", "closes": [30]}
    c = por_numero(classificar([card(30, ["ready-for-agent"])], [pr]))
    assert c[30]["pr"]["parado"] is False
    assert ri.situacao(c[30]) == "PR #98 aberto"


# A linha Acesso e os grupos


def test_quem_faz_pela_linha_acesso():
    assert ri.quem_faz(card(1, corpo="x\n\n**Acesso:** nenhum. O agente vira a chave")) == "ok"
    assert ri.quem_faz(card(1, corpo="**Acesso:** ClickSign (o id da pasta)")) == "conta"
    assert ri.quem_faz(card(1, corpo="Acesso: Fireflies do hospital")) == "conta"
    assert ri.quem_faz(card(1, corpo="sem a linha")) == "ler"
    assert ri.acesso(card(1, corpo="**Acesso:** ClickSign")) == "ClickSign"


def test_painel_separa_os_tres_grupos():
    prd = card(10, ["needs-triage", "origem:diretor"], donos=("felipe",), subs={"total": 1, "completed": 0})
    issues = classificar([
        card(1, ["ready-for-agent"]),
        card(2, ["ready-for-agent"], bloqueios=(5,)),
        card(3, ["ready-for-human"], corpo="**Acesso:** nenhum. O agente faz"),
        card(4, ["ready-for-human"], corpo="**Acesso:** ClickSign"),
        card(5, ["ready-for-human"]),
        prd,
        card(11, ["needs-triage"], donos=("felipe",), pai=10),
    ])
    texto = ri.painel(issues, [], {"pedro": "Pedro"})
    quem_faz = texto.split("== Quem faz", 1)[1]
    pronto, depois = quem_faz.split("100% agente depois de destravar", 1)
    assert "#1" in pronto.split("PR parado")[0]
    assert "#2 Pedro espera #5" in depois
    ok, conta = depois.split("Precisa de você numa conta", 1)
    assert "#3 Pedro" in ok and "#10 Refino pendente, 1 fatias esperam" in ok
    assert "#4 Pedro; Acesso: ClickSign" in conta.split("Humana sem a linha Acesso")[0]
    assert "#5 Pedro" in conta.split("Humana sem a linha Acesso")[1]


# Quem trava quem e o plano


def test_quem_trava_so_entre_pessoas_diferentes():
    issues = [card(1, ["ready-for-human"], donos=("lucas",)), card(2, ["ready-for-agent"], bloqueios=(1,)),
              card(3, ["ready-for-agent"], donos=("lucas",), bloqueios=(1,))]
    linhas = ta.quem_trava(issues, {"pedro": "Pedro", "lucas": "Lucas"}, set())
    assert linhas == ["Lucas #1 trava Pedro #2 card 2"]


def test_todos_recusa_plano_e_lancar(monkeypatch):
    chamado = []
    monkeypatch.setattr(ta.os, "execv", lambda *a: chamado.append(a))
    for args in (["--lancar", "hospital"], ["--plano"], ["--atualizar", "--lancar", "x"]):
        try:
            ta.todos(args)
        except SystemExit as saida:
            assert "só aceita --atualizar" in str(saida)
        else:
            raise AssertionError(f"aceitou {args}")
    assert chamado == []
    ta.todos(["--atualizar"])
    assert chamado and chamado[0][1][-1] == "--atualizar"


def test_plano_nao_conta_card_travado_como_fila_de_agente():
    base = {"labels": ["ready-for-agent"], "assignees": ["pedro"], "parent": None, "updatedAt": "2026-12-09T00:00:00Z",
            "body": ""}
    d = {"login": "pedro", "agora": AGORA.isoformat(), "prs": [], "worktrees": [], "medianas": {},
         "actions": {"componente": "operational", "cancelados_por_runner": 0},
         "issues": [{**base, "number": 1, "title": "livre", "blockedBy": []},
                    {**base, "number": 2, "title": "presa", "blockedBy": [9]}]}
    plano = mi.montar(d).split("**3. Plano**", 1)[1]
    assert "1 na fila de agente" in plano
    assert "Em andamento" in mi.andamento(d) and "Na fila" not in mi.andamento(d)
