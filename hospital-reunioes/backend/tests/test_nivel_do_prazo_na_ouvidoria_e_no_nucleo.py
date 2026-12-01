"""O Nível do prazo nas filas da Ouvidoria e do Núcleo (issue #2389, PRD #2342,
ADR 0118 decisão 2).

O contrato das duas respostas de lista, pelo seam HTTP:

1. a lista da Ouvidoria traz `nivel_do_prazo` e `rotulo_do_selo` convertidos do
   relógio útil que ela já devolve, sem mudar o relógio;
2. a lista do Núcleo traz o prazo mais próximo de cada caso, o nível e o rótulo;
3. nenhum campo de hoje some das duas.

Os bancos são os dublês em memória dos testes de cada rota. Nenhum dado de
pessoa real.
"""

from __future__ import annotations

import datetime as dt
import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_ouvidoria_calendario_honesto import _caso, _client, _SupabaseFake  # noqa: E402
from test_seguranca_do_paciente_notificacoes import DIRETOR, PRESIDENTE  # noqa: E402
from test_seguranca_do_paciente_suplente_em_exercicio import _banco, _cliente  # noqa: E402
from test_seguranca_do_paciente_triagem import MODERADO, OBITO, _notificacao, _sugestao  # noqa: E402

from app.routers import ouvidoria as ouvidoria_router  # noqa: E402
from app.routers import seguranca_do_paciente_notificacoes as nsp_router  # noqa: E402

# Quarta-feira, 26/08/2026, 14h de Brasília: dentro do expediente.
AGORA = dt.datetime(2026, 8, 26, 17, 0, tzinfo=dt.UTC)


# ═══════════════════════════════════════════════════════════════════════════
# 1. A fila da Ouvidoria
# ═══════════════════════════════════════════════════════════════════════════


def _lista_da_ouvidoria(monkeypatch, *casos: dict) -> dict[str, dict]:
    supabase = _SupabaseFake()
    supabase.tabelas["ouvidoria_protocolos"] = [
        {**_caso(), "id": f"uuid-{n}", "numero": n, "protocolo": f"2026-{n:04d}", **campos}
        for n, campos in enumerate(casos, start=1)
    ]
    monkeypatch.setattr(ouvidoria_router, "agora_utc", lambda: AGORA)
    resposta = _client(monkeypatch, supabase).get("/api/ouvidoria/protocolos")
    assert resposta.status_code == 200, resposta.text
    return {p["protocolo"]: p for p in resposta.json()["protocolos"]}


# O relógio útil de hoje e o nível que ele vira, caso a caso.
CASOS_DA_OUVIDORIA = {
    # Sexta 28/08, 9h: dois dias úteis de folga, quinta e sexta.
    "vence em até 2 dias úteis": (
        {"status": "aguardando_area", "prazo_area_em": "2026-08-28T12:00:00+00:00"},
        (3, "Vence 28/08, 09:00"),
    ),
    "vence hoje": (
        {"status": "aguardando_area", "prazo_area_em": "2026-08-26T20:00:00+00:00"},
        (4, "Vence hoje, 17:00"),
    ),
    "vencido": (
        {"status": "aguardando_area", "prazo_area_em": "2026-08-25T20:00:00+00:00"},
        (5, "Vencido há 1 dia"),
    ),
    "no prazo": (
        {"status": "aguardando_area", "prazo_area_em": "2026-09-04T20:00:00+00:00"},
        (2, "Vence 04/09, 17:00"),
    ),
    # Ainda sem prazo da área: o de referência da fundação, em data civil.
    "novo pelo prazo da fundação": (
        {"status": "novo", "prazo_area_em": None, "gravidade": None, "prazo_resposta": "2026-08-26"},
        (4, "Vence hoje"),
    ),
    # O elogio não vence (issue #1618).
    "elogio": (
        {"status": "aguardando_area", "tipo_manifestacao": "elogio", "prazo_area_em": None},
        (0, "Sem prazo"),
    ),
    "encerrado": (
        {"status": "encerrado", "prazo_area_em": "2026-08-25T20:00:00+00:00"},
        (1, "Encerrado"),
    ),
    # A área respondeu: o caso espera a Ouvidoria, e o prazo da área parou.
    "respondido": (
        {
            "status": "respondido",
            "prazo_area_em": "2026-08-25T20:00:00+00:00",
            "respondida_em": "2026-08-25T15:00:00+00:00",
        },
        (3, "Aguarda Ouvidoria"),
    ),
    # Parado na segunda, um dia útil antes do vencimento: o relógio congelou
    # com folga, e o caso espera o manifestante.
    "aguardando manifestante com folga": (
        {
            "status": "aguardando_manifestante",
            "prazo_area_em": "2026-08-25T20:00:00+00:00",
            "pausada_em": "2026-08-24T17:00:00+00:00",
        },
        (3, "Aguarda manifestante"),
    ),
    # Parado depois de vencer: o atraso não se esconde atrás do amarelo, e
    # conta de hoje (venceu segunda, hoje é quarta), não do dia da pausa.
    "aguardando manifestante já vencido": (
        {
            "status": "aguardando_manifestante",
            "prazo_area_em": "2026-08-24T20:00:00+00:00",
            "pausada_em": "2026-08-25T17:00:00+00:00",
        },
        (5, "Vencido há 2 dias"),
    ),
    # Venceu terça às 9h e parou na mesma terça, às 14h. Na quarta, o atraso
    # conta de hoje, e não do dia da pausa: o selo não diz "Venceu hoje".
    "aguardando manifestante, parado no dia em que venceu": (
        {
            "status": "aguardando_manifestante",
            "prazo_area_em": "2026-08-25T12:00:00+00:00",
            "pausada_em": "2026-08-25T17:00:00+00:00",
        },
        (5, "Vencido há 1 dia"),
    ),
    # Venceu e parou na sexta, 21/08: na quarta seguinte são 5 dias de atraso.
    "aguardando manifestante, parado há dias": (
        {
            "status": "aguardando_manifestante",
            "prazo_area_em": "2026-08-21T12:00:00+00:00",
            "pausada_em": "2026-08-21T17:00:00+00:00",
        },
        (5, "Vencido há 5 dias"),
    ),
}


@pytest.mark.parametrize("campos, esperado", CASOS_DA_OUVIDORIA.values(), ids=CASOS_DA_OUVIDORIA.keys())
def test_a_fila_da_ouvidoria_traz_o_nivel_do_prazo_de_cada_caso(monkeypatch, campos, esperado):
    [caso] = _lista_da_ouvidoria(monkeypatch, campos).values()

    assert (caso["nivel_do_prazo"], caso["rotulo_do_selo"]) == esperado


def test_o_nivel_da_ouvidoria_e_coerente_com_o_relogio_util_de_hoje(monkeypatch):
    """Vermelho cheio (5) é o mesmo caso que o relógio já marca estourado; o
    resto do relógio não muda."""
    casos = _lista_da_ouvidoria(monkeypatch, *(campos for campos, _ in CASOS_DA_OUVIDORIA.values()))
    pelo_relogio = {
        protocolo: caso["prazo_estourado"]
        for protocolo, caso in casos.items()
        if caso["status"] in {"novo", "em_classificacao", "aguardando_area", "aguardando_manifestante"}
        and caso["prazo_area_em"]
    }

    assert pelo_relogio == {p: casos[p]["nivel_do_prazo"] == 5 for p in pelo_relogio}
    assert casos["2026-0001"]["minutos_uteis_restantes"] == 13 * 60
    assert casos["2026-0003"]["minutos_uteis_restantes"] == 0


CAMPOS_DE_HOJE_DA_OUVIDORIA = {
    "id",
    "numero",
    "protocolo",
    "data_abertura",
    "prazo_resposta",
    "status",
    "setor",
    "tipo_manifestacao",
    "gravidade",
    "prazo_area_em",
    "rotulo_prazo",
    "vencimento_formatado",
    "prazo_estourado",
    "minutos_uteis_restantes",
    "cumprimento",
    "conta_no_indicador_de_resolucao",
    "conta_no_indicador_de_resposta_conclusiva",
    "pode_responder",
    "tem_novidade",
}


def test_a_fila_da_ouvidoria_nao_perde_campo_de_hoje(monkeypatch):
    [caso] = _lista_da_ouvidoria(monkeypatch, {}).values()

    assert CAMPOS_DE_HOJE_DA_OUVIDORIA <= set(caso)


# ═══════════════════════════════════════════════════════════════════════════
# 2. A lista de notificações do Núcleo
# ═══════════════════════════════════════════════════════════════════════════


def _prazo(caso: dict, marco: str, vence_em: str) -> dict:
    return {
        "id": f"prazo-{caso['numero']}-{marco}",
        "notificacao_id": caso["id"],
        "marco": marco,
        "tipo": "legal" if marco.startswith(("notificacao_externa", "complementacao")) else "interno",
        "valor": 1,
        "unidade": "dias_uteis",
        "contado_de": "2026-08-20T12:00:00+00:00",
        "vence_em": vence_em,
    }


def _lista_do_nucleo(
    monkeypatch, casos: list[dict], prazos: list[dict], *, pessoa: dict = PRESIDENTE, triagens: list[dict] = ()
) -> dict[str, dict]:
    banco = _banco(casos, triagens)
    banco.tabelas["nsp_prazos_do_caso"] = prazos
    monkeypatch.setattr(nsp_router, "agora_utc", lambda: AGORA)
    resposta = _cliente(banco, pessoa).get("/api/nsp/notificacoes")
    assert resposta.status_code == 200, resposta.text
    return {c["protocolo"]: c for c in resposta.json()["notificacoes"]}


def test_a_lista_do_nucleo_traz_o_prazo_mais_proximo_o_nivel_e_o_rotulo(monkeypatch):
    """O prazo mais próximo é o próximo vencimento ainda por vir. A triagem não
    conta: os prazos nascem da triagem confirmada, então ela já foi feita."""
    caso = _notificacao(1, estado="classificada")
    prazos = [
        _prazo(caso, "triagem", "2026-08-27T20:00:00+00:00"),
        _prazo(caso, "confirmacao_ao_notificante", "2026-08-21T12:00:00+00:00"),
        _prazo(caso, "inicio_da_investigacao", "2026-08-28T20:00:00+00:00"),
        _prazo(caso, "conclusao_da_investigacao", "2026-09-18T20:00:00+00:00"),
    ]

    [linha] = _lista_do_nucleo(monkeypatch, [caso], prazos).values()

    assert linha["prazo_mais_proximo"] == {
        "marco": "inicio_da_investigacao",
        "rotulo": "Início da investigação",
        "vence_em": "2026-08-28T20:00:00+00:00",
    }
    assert (linha["nivel_do_prazo"], linha["rotulo_do_selo"]) == (3, "Vence 28/08, 17:00")


def test_o_recorte_da_diretoria_traz_o_prazo_mais_proximo_o_nivel_e_o_rotulo(monkeypatch):
    """A Diretoria lê só os casos das faixas A e B (issue #1999), e cada um
    deles chega com os mesmos três campos que a Presidência lê."""
    grave = _notificacao(1, estado="classificada")
    moderado = _notificacao(2, estado="classificada")
    prazos = [
        _prazo(grave, "inicio_da_investigacao", "2026-08-26T20:00:00+00:00"),
        _prazo(grave, "conclusao_da_investigacao", "2026-09-18T20:00:00+00:00"),
        _prazo(moderado, "inicio_da_investigacao", "2026-08-24T20:00:00+00:00"),
    ]

    linhas = _lista_do_nucleo(
        monkeypatch,
        [grave, moderado],
        prazos,
        pessoa=DIRETOR,
        triagens=[_sugestao(grave, **OBITO), _sugestao(moderado, **MODERADO)],
    )

    [linha] = linhas.values()
    assert linha["protocolo"] == grave["protocolo"]
    assert linha["prazo_mais_proximo"] == {
        "marco": "inicio_da_investigacao",
        "rotulo": "Início da investigação",
        "vence_em": "2026-08-26T20:00:00+00:00",
    }
    assert (linha["nivel_do_prazo"], linha["rotulo_do_selo"]) == (4, "Vence hoje, 17:00")


CASOS_DO_NUCLEO = {
    "sem prazo antes da triagem": ("recebida", [], None, (0, "Sem prazo")),
    "vence hoje": (
        "classificada",
        [("inicio_da_investigacao", "2026-08-26T20:00:00+00:00")],
        "inicio_da_investigacao",
        (4, "Vence hoje, 17:00"),
    ),
    "no prazo": (
        "classificada",
        [("conclusao_da_investigacao", "2026-09-18T20:00:00+00:00")],
        "conclusao_da_investigacao",
        (2, "Vence 18/09, 17:00"),
    ),
    # Todo prazo ficou para trás e o caso segue aberto: o último é o atraso.
    "todos vencidos": (
        "classificada",
        [
            ("confirmacao_ao_notificante", "2026-08-21T12:00:00+00:00"),
            ("inicio_da_investigacao", "2026-08-24T20:00:00+00:00"),
        ],
        "inicio_da_investigacao",
        (5, "Vencido há 2 dias"),
    ),
    "encaminhada": (
        "encaminhada",
        [("inicio_da_investigacao", "2026-08-24T20:00:00+00:00")],
        "inicio_da_investigacao",
        (1, "Encaminhada"),
    ),
    "fora de escopo": ("fora_de_escopo", [], None, (1, "Fora de escopo")),
    # Parada à espera da análise agregada do mês: piso amarelo.
    "em análise agregada": ("em_analise_agregada", [], None, (3, "Análise agregada")),
}


@pytest.mark.parametrize("estado, prazos, marco, esperado", CASOS_DO_NUCLEO.values(), ids=CASOS_DO_NUCLEO.keys())
def test_o_nivel_de_cada_caso_do_nucleo(monkeypatch, estado, prazos, marco, esperado):
    caso = _notificacao(1, estado=estado)

    [linha] = _lista_do_nucleo(monkeypatch, [caso], [_prazo(caso, m, v) for m, v in prazos]).values()

    assert (linha["prazo_mais_proximo"] or {}).get("marco") == marco
    assert (linha["nivel_do_prazo"], linha["rotulo_do_selo"]) == esperado


CAMPOS_DE_HOJE_DO_NUCLEO = {
    "id",
    "protocolo",
    "estado",
    "origem",
    "relato",
    "leito_ou_atendimento",
    "setor_id",
    "data_ocorrencia",
    "turno",
    "hora_aproximada",
    "chegou_ao_paciente",
    "grave_ou_morte",
    "percebido_ou_reclamacao",
    "criado_em",
    "setor",
    "notificante",
    "anexos",
}


def test_a_lista_do_nucleo_nao_perde_campo_de_hoje(monkeypatch):
    caso = _notificacao(1, estado="classificada")

    [linha] = _lista_do_nucleo(monkeypatch, [caso], []).values()

    assert CAMPOS_DE_HOJE_DO_NUCLEO <= set(linha)
