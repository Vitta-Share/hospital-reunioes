"""O teste de aceite da revisão da investigação do Núcleo (issue #2538).

Roda os retornos fictícios de `tests/fixtures/nsp/casos-revisao-da-investigacao.json`
(bons e fracos, um fraco por critério da revisão) pelo mesmo prompt e pela
mesma mensagem que o app usa na conclusão (`montar_a_revisao`), e imprime o
placar em Markdown para colar no corpo do PR. A meta que impede publicar:
nenhum retorno fraco aprovado como suficiente.

Manual e fora do CI: o comando gasta dinheiro de verdade. Antes de chamar a
IA ele mostra quantas chamadas faz, e só segue se a pessoa digitar `rodar`.
Toda mudança no prompt `nsp_agente_revisao_da_investigacao` repete o teste.

    cd hospital-reunioes/backend
    uv run python -m scripts.nsp_revisao_teste_de_aceite [--modelo claude-sonnet-5-5]
"""

from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Callable
from html import escape
from pathlib import Path

from app.config import settings
from app.services import agente_de_texto
from app.services.agente_de_texto import AgenteDeTextoError
from app.services.seguranca_do_paciente import investigacao, triagem_do_agente

CASOS = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "nsp" / "casos-revisao-da-investigacao.json"
CONFIRMACAO = "rodar"


def carregar_casos() -> list[dict]:
    return json.loads(CASOS.read_text(encoding="utf-8"))


def mensagem_do_caso(caso: dict) -> str:
    """A mensagem que o app monta na conclusão, com o caso de teste no lugar
    da notificação do banco."""
    notificacao = triagem_do_agente.montar_notificacao(triagem_do_agente.entrada_do_caso_de_teste(caso))
    triagem = f"<triagem>\n  <grau_de_dano>{escape(caso['grau_de_dano'], quote=False)}</grau_de_dano>\n</triagem>"
    retorno = investigacao.limpar_retorno(caso["retorno"])
    return investigacao.montar_a_revisao(f"{notificacao}\n{triagem}", caso["roteiro"], retorno, pacientes=[])


def rodar(casos: list[dict], modelo: str) -> list[dict]:
    respostas = []
    for caso in casos:
        try:
            saida = agente_de_texto.pedir_json(
                investigacao.PROMPT_DA_REVISAO,
                mensagem_do_caso(caso),
                modelo=modelo,
                max_tokens=investigacao.MAX_TOKENS_DA_REVISAO,
                tempo_limite=investigacao.TEMPO_LIMITE_DA_REVISAO_S,
            )
        except AgenteDeTextoError as erro:
            respostas.append({"id": caso["id"], "veredito": investigacao.SEM_REVISAO, "motivos": [erro.motivo]})
            continue
        revisao = investigacao.revisao_em_formato(saida) or {"veredito": investigacao.SEM_REVISAO, "motivos": []}
        respostas.append({"id": caso["id"], **revisao})
    return respostas


def placar(casos: list[dict], respostas: list[dict]) -> dict:
    """Acertos, fracos aprovados (impedem publicar), bons reprovados e sem
    revisão."""
    esperado = {c["id"]: c["esperado"] for c in casos}
    acertos = [r["id"] for r in respostas if r["veredito"] == esperado[r["id"]]]
    return {
        "casos": len(casos),
        "acertos": len(acertos),
        "fracos_aprovados": [
            r["id"]
            for r in respostas
            if esperado[r["id"]] == investigacao.INSUFICIENTE and r["veredito"] == investigacao.SUFICIENTE
        ],
        "bons_reprovados": [
            r["id"]
            for r in respostas
            if esperado[r["id"]] == investigacao.SUFICIENTE and r["veredito"] == investigacao.INSUFICIENTE
        ],
        "sem_revisao": [r["id"] for r in respostas if r["veredito"] == investigacao.SEM_REVISAO],
    }


def relatorio(conta: dict, respostas: list[dict], modelo: str) -> str:
    linhas = [
        f"### Teste de aceite da revisão da investigação ({modelo})",
        "",
        f"- Acertos: {conta['acertos']} de {conta['casos']}",
        f"- Fracos aprovados (impedem publicar): {', '.join(conta['fracos_aprovados']) or 'nenhum'}",
        f"- Bons reprovados: {', '.join(conta['bons_reprovados']) or 'nenhum'}",
        f"- Sem revisão: {', '.join(conta['sem_revisao']) or 'nenhum'}",
        "",
    ]
    linhas += [f"- {r['id']}: {r['veredito']}. {' '.join(r.get('motivos') or [])}".rstrip() for r in respostas]
    return "\n".join(linhas)


def main(argv: list[str] | None = None, *, perguntar: Callable[[str], str] = input) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("--modelo", default=settings.nsp_agente_modelo)
    args = parser.parse_args(argv)

    casos = carregar_casos()
    print(f"{len(casos)} casos, uma chamada cada ao modelo {args.modelo}.")
    if perguntar(f'Digite "{CONFIRMACAO}" para chamar a IA: ').strip() != CONFIRMACAO:
        print("Nada foi chamado.")
        return 1
    if not settings.anthropic_api_key:
        print("Sem ANTHROPIC_API_KEY no ambiente. Nada foi chamado.")
        return 1

    respostas = rodar(casos, args.modelo)
    conta = placar(casos, respostas)
    print(relatorio(conta, respostas, args.modelo))
    return 0 if not conta["fracos_aprovados"] else 2


if __name__ == "__main__":
    sys.exit(main())
