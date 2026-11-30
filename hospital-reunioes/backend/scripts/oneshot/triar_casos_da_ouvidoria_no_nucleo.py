"""Leva ao agente de triagem os casos da Ouvidoria que chegaram ao Núcleo sem
a sugestão (issue #2341).

Até a correção, a notificação que nascia pela ponte da Ouvidoria (#1997) não
ia ao agente de triagem do Núcleo: chegava sem faixa e sem assunto, e sem a
marca "classificar manualmente". Este comando pega os casos de origem
Ouvidoria que ainda estão assim (sem linha de triagem, sem a marca e com a
triagem não confirmada) e roda o agente uma vez em cada um, pela mesma função
da chegada (`triar_notificacao_do_nucleo`). Depois dele, o caso tem a
sugestão ou fica marcado "classificar manualmente", e não entra de novo.

Manual e de uma vez, nunca job (ADR 0082, IA só com clique humano). Antes de
chamar a IA ele mostra quantos casos são, quantos cabem hoje e a estimativa
de custo, e só segue se a pessoa digitar `rodar`. Cada chamada gasta uma vaga
da cota do dia do Núcleo (100, ADR 0107 decisão 11), e o comando deixa
`RESERVA_DO_DIA` vagas para as notificações que chegam no mesmo dia. O que
não couber hoje roda amanhã, com o mesmo comando.

Roda com o ambiente de produção (o Supabase, a chave da Anthropic e
`NSP_AGENTE_LIGADO=true` do backend):

    cd hospital-reunioes/backend
    uv run python -m scripts.oneshot.triar_casos_da_ouvidoria_no_nucleo [--limite N]
"""

from __future__ import annotations

import argparse
import datetime as dt
import sys
from collections.abc import Callable
from urllib.parse import urlparse

from app.config import settings
from app.services.ouvidoria_prazos import FUSO
from app.services.seguranca_do_paciente import agente_de_triagem, esclarecimentos, triagem_do_agente
from app.services.seguranca_do_paciente.notificacoes import ORIGEM_OUVIDORIA
from scripts.nsp_teste_de_aceite import CARACTERES_POR_TOKEN, PRECOS, TOKENS_DE_SAIDA

CONFIRMACAO = "rodar"
# As vagas do dia que ficam para as notificações que chegam pelo formulário.
RESERVA_DO_DIA = 20
PAGINA = 500
_CAMPOS = (
    "id, protocolo, relato, setor_id, data_ocorrencia, turno, chegou_ao_paciente, grave_ou_morte, "
    "percebido_ou_reclamacao, estado, criado_em"
)


def _ler_paginado(consulta) -> list[dict]:
    linhas: list[dict] = []
    inicio = 0
    while True:
        pagina = consulta().range(inicio, inicio + PAGINA - 1).execute().data or []
        linhas.extend(pagina)
        if len(pagina) < PAGINA:
            return linhas
        inicio += PAGINA


def _tem_triagem(supabase, notificacao_id: str) -> bool:
    linhas = supabase.table("nsp_triagens").select("id").eq("notificacao_id", notificacao_id).limit(1).execute().data
    return bool(linhas)


def pendentes(supabase) -> list[dict]:
    """Os casos de origem Ouvidoria sem sugestão, sem a marca "classificar
    manualmente" e com a triagem não confirmada, do mais antigo ao mais novo."""
    candidatos = _ler_paginado(
        lambda: (
            supabase.table("nsp_notificacoes")
            .select(_CAMPOS)
            .eq("origem", ORIGEM_OUVIDORIA)
            .eq("classificar_manualmente", False)
            .order("criado_em")
        )
    )
    return [
        caso
        for caso in candidatos
        if not esclarecimentos.triagem_confirmada(caso) and not _tem_triagem(supabase, caso["id"])
    ]


def vagas_de_hoje(supabase, agora: dt.datetime) -> int:
    """Quantas chamadas a cota do Núcleo ainda deixa hoje (fuso do hospital)."""
    hoje = agora.astimezone(FUSO).date().isoformat()
    linhas = supabase.table("nsp_agente_cota").select("chamadas").eq("dia", hoje).limit(1).execute().data
    usadas = linhas[0]["chamadas"] if linhas else 0
    return max(0, agente_de_triagem.TETO_DIARIO - usadas)


def casos_que_cabem(vagas: int) -> int:
    """Cada caso pode gastar até `TENTATIVAS` vagas (a refeita da validação)."""
    return max(0, vagas - RESERVA_DO_DIA) // agente_de_triagem.TENTATIVAS


def estimativa_usd(casos: list[dict], modelo: str) -> float | None:
    """Uma chamada por caso, com a instrução de sistema em cache: uma escrita
    e as outras leituras. Sem preço cadastrado, None."""
    preco = PRECOS.get(modelo)
    if not preco:
        return None
    if not casos:
        return 0.0
    p_entrada, p_saida, p_leitura, p_escrita = preco
    sistema = sum(len(bloco["text"]) for bloco in agente_de_triagem.instrucao_de_sistema()) / CARACTERES_POR_TOKEN
    mensagens = sum(
        len(triagem_do_agente.montar_notificacao(triagem_do_agente.entrada_da_notificacao(caso, setor=None)))
        for caso in casos
    )
    entrada = mensagens / CARACTERES_POR_TOKEN
    saida = len(casos) * TOKENS_DE_SAIDA
    return (
        entrada * p_entrada + saida * p_saida + sistema * p_escrita + sistema * (len(casos) - 1) * p_leitura
    ) / 1_000_000


def _supabase_de_producao():
    from supabase import create_client

    return create_client(settings.supabase_url, settings.supabase_service_role_key)


def main(
    argv: list[str] | None = None,
    *,
    supabase=None,
    perguntar: Callable[[str], str] = input,
    agora: dt.datetime | None = None,
) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("--limite", type=int, default=agente_de_triagem.TETO_DIARIO, help="no máximo N casos hoje")
    args = parser.parse_args(argv)
    supabase = supabase if supabase is not None else _supabase_de_producao()
    agora = agora or dt.datetime.now(dt.UTC)

    print(f"Banco: {urlparse(settings.supabase_url).hostname or settings.supabase_url}")
    casos = pendentes(supabase)
    if not casos:
        print("Nenhum caso da Ouvidoria sem sugestão do agente. Nada a fazer.")
        return 0
    if not agente_de_triagem.agente_ligado():
        print(
            "O agente do Núcleo está desligado ou sem chave (NSP_AGENTE_LIGADO, ANTHROPIC_API_KEY). Nada foi chamado."
        )
        return 1

    vagas = vagas_de_hoje(supabase, agora)
    lote = casos[: max(0, min(args.limite, casos_que_cabem(vagas)))]
    modelo = settings.nsp_agente_modelo
    custo = estimativa_usd(lote, modelo)
    print(
        f"{len(casos)} casos da Ouvidoria sem sugestão do agente. A cota do Núcleo tem {vagas} de "
        f"{agente_de_triagem.TETO_DIARIO} vagas hoje, {RESERVA_DO_DIA} ficam para as notificações do dia: "
        f"este lote leva {len(lote)} casos ({len(lote)} chamadas ao modelo {modelo}, mais até {len(lote)} refeitas). "
        f"Estimativa: {f'US$ {custo:.2f}' if custo is not None else 'sem preço cadastrado'}."
    )
    if not lote:
        print("Não cabe nenhum caso na cota de hoje. Rode de novo amanhã.")
        return 0
    if perguntar(f'Digite "{CONFIRMACAO}" para chamar a IA e gastar esse valor: ').strip() != CONFIRMACAO:
        print("Nada foi chamado.")
        return 1

    triados = 0
    for caso in lote:
        # Outra notificação pode ter gastado vagas enquanto o lote rodava: o
        # caso que não cabe espera, em vez de ficar marcado por teto.
        if casos_que_cabem(vagas_de_hoje(supabase, agora)) < 1:
            print("A cota de hoje acabou no meio do lote. Rode de novo amanhã.")
            break
        agente_de_triagem.triar_notificacao_do_nucleo(supabase, caso["id"])
        triados += 1
        print(f"{caso.get('protocolo') or caso['id']}: passou pelo agente ({triados} de {len(lote)}).")
    restantes = len(casos) - triados
    print(f"Pronto: {triados} casos passaram pelo agente. Faltam {restantes}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
