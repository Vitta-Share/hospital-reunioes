"""A volta do diretor (ADR 0113, decisão 4).

Quando o diretor responde ou fecha um card que alguém passou para ele, a Action
`volta-do-diretor.yml` devolve o card a quem passou, com um comentário que menciona a
pessoa, os links da resposta, o PRD e, no fechamento, o que ficou destravado. Os testes
rodam o script da Action no Node com o GitHub simulado, como o `actions/github-script`.
"""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

RAIZ = Path(__file__).resolve().parent.parent
WORKFLOW = RAIZ / ".github" / "workflows" / "volta-do-diretor.yml"
DIRETOR = "felipemalafaia"
FLUXO = {"pessoas": [{"login": DIRETOR, "nome": "Felipe", "papel": "diretor"}]}

pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="sem Node")


def workflow() -> dict:
    return yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))


def script() -> str:
    (job,) = workflow()["jobs"].values()
    (unico,) = job["steps"]
    return unico["with"]["script"]


def passou(ator: str = "pedroribbe") -> dict:
    return {
        "event": "assigned",
        "actor": {"login": ator},
        "assignee": {"login": DIRETOR},
    }


def rodar(
    *,
    evento: str = "issue_comment",
    quem: str = DIRETOR,
    corpo: str = "Aprovado. Arquivos em https://github.com/Vitta-Share/hospital-arquivos/tree/main/2554",
    donos: tuple[str, ...] = (DIRETOR,),
    labels: tuple[str, ...] = ("ready-for-human",),
    estado: str = "open",
    eventos: list[dict] | None = None,
    comentarios: list[dict] | None = None,
    bloqueia: list[dict] | None = None,
    bloqueios_de: dict[int, list[dict]] | None = None,
    prd: int | None = 2526,
) -> list[dict]:
    """Roda o script e devolve as chamadas de escrita que ele fez à API."""
    eventos = [passou()] if eventos is None else eventos
    payload = {
        "sender": {"login": quem},
        "issue": {
            "number": 2554,
            "state": estado,
            "assignees": [{"login": d} for d in donos],
            "labels": [{"name": n} for n in labels],
        },
    }
    if evento == "issue_comment":
        payload["comment"] = {"body": corpo}
    rotas = {
        "/dependencies/blocking": bloqueia or [],
        "blocked_by": {str(k): v for k, v in (bloqueios_de or {}).items()},
    }
    harness = f"""
const chamadas = [];
const rotas = {json.dumps(rotas)};
const listEvents = async () => ({{ data: {json.dumps(eventos)} }});
const listComments = async () => ({{ data: {json.dumps(comentarios or [])} }});
const github = {{
  rest: {{
    issues: {{
      listEvents, listComments,
      createComment: async (a) => chamadas.push({{ fn: 'createComment', ...a }}),
      addAssignees: async (a) => chamadas.push({{ fn: 'addAssignees', ...a }}),
      removeAssignees: async (a) => chamadas.push({{ fn: 'removeAssignees', ...a }}),
      removeLabel: async (a) => chamadas.push({{ fn: 'removeLabel', ...a }}),
      addLabels: async (a) => chamadas.push({{ fn: 'addLabels', ...a }}),
    }},
    repos: {{
      getContent: async () => ({{ data: {{ content: Buffer.from({json.dumps(json.dumps(FLUXO))}).toString('base64') }} }}),
    }},
  }},
  request: async (rota) => {{
    if (rota.endsWith('/parent')) {{
      const prd = {json.dumps(prd)};
      if (prd === null) throw new Error('404');
      return {{ data: {{ number: prd }} }};
    }}
    throw new Error('rota inesperada ' + rota);
  }},
  paginate: async (alvo, args) => {{
    if (typeof alvo === 'function') return (await alvo(args)).data;
    if (alvo.endsWith('/dependencies/blocking')) return rotas['/dependencies/blocking'];
    if (alvo.endsWith('/dependencies/blocked_by')) return rotas.blocked_by[String(args.issue_number)] || [];
    throw new Error('rota inesperada ' + alvo);
  }},
}};
const context = {{
  eventName: {json.dumps(evento)},
  repo: {{ owner: 'Vitta-Share', repo: 'hospital-reunioes' }},
  payload: {json.dumps(payload)},
}};
const core = {{ info: () => {{}} }};
process.env.DIRETOR_LOGINS = {json.dumps(DIRETOR + ", outrodiretor")};
(async () => {{
{script()}
}})().then(() => console.log(JSON.stringify(chamadas)), (e) => {{ console.error(e); process.exit(1); }});
"""
    saida = subprocess.run(
        ["node", "-e", harness], capture_output=True, text=True, check=True
    )
    return json.loads(saida.stdout)


def comentario(chamadas: list[dict]) -> str:
    (c,) = [c for c in chamadas if c["fn"] == "createComment"]
    return c["body"]


def test_resposta_devolve_o_card_a_quem_passou_com_os_links_e_o_prd():
    chamadas = rodar()
    texto = comentario(chamadas)
    assert texto.startswith("<!-- automacao -->")
    assert "@pedroribbe, o Felipe respondeu este card e ele voltou para você." in texto
    assert (
        "\nhttps://github.com/Vitta-Share/hospital-arquivos/tree/main/2554\n" in texto
    )
    assert texto.endswith("Confira a resposta para seguir com o PRD #2526.")
    assert {
        "fn": "addAssignees",
        "owner": "Vitta-Share",
        "repo": "hospital-reunioes",
        "issue_number": 2554,
        "assignees": ["pedroribbe"],
    } in chamadas
    assert {
        "fn": "removeAssignees",
        "owner": "Vitta-Share",
        "repo": "hospital-reunioes",
        "issue_number": 2554,
        "assignees": [DIRETOR],
    } in chamadas
    # a tarefa fica ready-for-human, para o time conferir e fechar
    assert not [c for c in chamadas if c["fn"] in ("removeLabel", "addLabels")]


def test_pergunta_respondida_volta_para_ready_for_agent():
    chamadas = rodar(labels=("needs-info",))
    assert {
        "fn": "removeLabel",
        "owner": "Vitta-Share",
        "repo": "hospital-reunioes",
        "issue_number": 2554,
        "name": "needs-info",
    } in chamadas
    assert {
        "fn": "addLabels",
        "owner": "Vitta-Share",
        "repo": "hospital-reunioes",
        "issue_number": 2554,
        "labels": ["ready-for-agent"],
    } in chamadas


def test_fechar_diz_o_que_destravou_e_tira_o_blocked():
    chamadas = rodar(
        evento="issues",
        estado="closed",
        comentarios=[
            {
                "user": {"login": "pedroribbe"},
                "body": "Passei para você https://outro.exemplo",
            },
            {
                "user": {"login": DIRETOR},
                "body": "Ok, ficou ótimo: https://amostra-documentos-hsm.vercel.app",
            },
        ],
        bloqueia=[
            {"number": 2555, "state": "open", "labels": [{"name": "blocked"}]},
            {"number": 2600, "state": "open", "labels": []},
            {"number": 2400, "state": "closed", "labels": []},
        ],
        bloqueios_de={
            2555: [{"number": 2554, "state": "closed"}],
            2600: [
                {"number": 2554, "state": "closed"},
                {"number": 2590, "state": "open"},
            ],
        },
    )
    texto = comentario(chamadas)
    assert "@pedroribbe, o Felipe fechou este card." in texto
    assert "Agora está destravado: #2555." in texto
    assert "#2600" not in texto
    assert "\nhttps://amostra-documentos-hsm.vercel.app\n" in texto
    assert "outro.exemplo" not in texto
    remocoes = [c for c in chamadas if c["fn"] == "removeLabel"]
    assert remocoes == [
        {
            "fn": "removeLabel",
            "owner": "Vitta-Share",
            "repo": "hospital-reunioes",
            "issue_number": 2555,
            "name": "blocked",
        }
    ]
    # fechado, o dono não muda
    assert not [c for c in chamadas if c["fn"] in ("addAssignees", "removeAssignees")]


def test_fechar_sem_nada_esperando():
    texto = comentario(rodar(evento="issues", estado="closed"))
    assert "Nenhum card esperava só por este." in texto


def test_sem_prd_pai_fala_do_card():
    texto = comentario(rodar(prd=None))
    assert texto.endswith("Confira a resposta para seguir com o card.")


def test_passagem_feita_por_bot_volta_para_o_pedro():
    chamadas = rodar(eventos=[passou("github-actions[bot]")])
    assert "@pedrorezendefig, o Felipe respondeu" in comentario(chamadas)


def test_vale_a_ultima_passagem():
    chamadas = rodar(eventos=[passou("lucassampaioc1"), passou("pedroribbe")])
    assert "@pedroribbe," in comentario(chamadas)


@pytest.mark.parametrize(
    "caso",
    [
        {"quem": "pedroribbe"},  # outra pessoa comentou
        {"eventos": []},  # card que o diretor abriu, ninguém passou
        {
            "eventos": [
                {
                    "event": "assigned",
                    "actor": {"login": DIRETOR},
                    "assignee": {"login": DIRETOR},
                }
            ]
        },
        {"donos": ("pedroribbe",)},  # já voltou para o time
        {"estado": "closed"},  # comentário em card fechado
    ],
)
def test_fora_do_caso_nao_escreve_nada(caso):
    assert rodar(**caso) == []


def test_gatilho_e_permissoes():
    w = workflow()
    gatilho = w.get("on") or w.get(True)
    assert gatilho == {
        "issue_comment": {"types": ["created"]},
        "issues": {"types": ["closed"]},
    }
    assert w["permissions"] == {"issues": "write", "contents": "read"}
    (job,) = w["jobs"].values()
    assert "vars.DIRETOR_LOGINS" in job["if"] and "pull_request" in job["if"]
    # o texto do comentário nunca entra por expressão do Actions
    assert "github.event.comment.body" not in WORKFLOW.read_text(encoding="utf-8")
