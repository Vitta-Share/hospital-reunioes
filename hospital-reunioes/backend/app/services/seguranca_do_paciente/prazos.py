"""Os prazos do caso e a tabela de prazos do Núcleo (issue #1993, PRD #1979,
ADR 0107 decisões 1 e 2).

Confirmar a triagem congela os prazos do art. 26 do Regimento no caso, numa
linha por marco, com o vencimento já calculado em data e hora:

- os **legais** ficam aqui no código, e nenhuma tela os altera: 72 horas
  corridas para a notificação externa no óbito e no evento que nunca deveria
  ocorrer (faixa A), o 15º dia útil do mês seguinte nas outras faixas, e 60
  dias corridos para a complementação na faixa A. Contam do incidente (data e
  hora aproximada; sem hora, do começo do dia, que é o lado seguro). A
  circunstância de risco não é notificada e não tem prazo legal;
- os **internos** vêm da tabela do Núcleo (faixa e marco), carregada com os
  valores do art. 26 e editável pela Presidência e pelo Acesso pleno. Contam
  da chegada da notificação, menos a reunião de análise, que conta da
  confirmação da triagem (art. 24). A lesão por pressão dos itens 8 a 10 sem
  óbito não tem reunião extraordinária (art. 24, parágrafo único).

Mudar a tabela não alcança o caso já classificado (art. 26, § 2º): o caso lê
os vencimentos congelados, e não a tabela.

Confirmar também cria a linha mínima de notificação externa, com o sistema de
destino (medicamento vai ao VigiMed; o resto, ao NOTIVISA) e o prazo legal. O
texto para a vigilância e a fila são da Fase 4.

Antes da confirmação, o evento da lista que o agente marcou "possível" já
conta as 72 horas, provisoriamente (issue #2532): a fila e a tela de triagem
mostram esse vencimento até a Presidência confirmar ou descartar. Descartado,
o caso congela os prazos da faixa real.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any

from postgrest.exceptions import APIError

from app.services import feriados as feriados_service
from app.services import relogio
from app.services.nivel_do_prazo import ATENCAO, CONCLUIDO_NIVEL, Situacao, nivel_do_prazo
from app.services.ouvidoria_prazos import (
    DIA_UTIL_DO_MES_SEGUINTE,
    DIAS_CORRIDOS,
    DIAS_UTEIS,
    FUSO,
    HORAS_CORRIDAS,
    HORAS_UTEIS,
    UTC,
    Prazo,
    calcular_vencimento,
)
from app.services.seguranca_do_paciente.notificacoes import LOTE_DE_IDS

logger = logging.getLogger(__name__)

TABELA_DE_PRAZOS = "nsp_tabela_de_prazos"
HISTORICO_DA_TABELA = "nsp_tabela_de_prazos_historico"
PRAZOS_DO_CASO = "nsp_prazos_do_caso"
NOTIFICACOES_EXTERNAS = "nsp_notificacoes_externas"

FAIXAS = ("A", "B", "C", "D", "E")

LEGAL = "legal"
INTERNO = "interno"

# Os marcos internos do art. 26, na ordem da tabela do Regimento.
MARCOS_INTERNOS = (
    "confirmacao_ao_notificante",
    "comunicacao_a_direcao",
    "triagem",
    "inicio_da_investigacao",
    "conclusao_da_investigacao",
    "reuniao_de_analise",
)
MARCOS_LEGAIS = ("notificacao_externa", "complementacao_da_notificacao_externa")

ROTULOS = {
    "confirmacao_ao_notificante": "Confirmação a quem notificou",
    "comunicacao_a_direcao": "Comunicação à Direção",
    "triagem": "Triagem e classificação",
    "inicio_da_investigacao": "Início da investigação",
    "conclusao_da_investigacao": "Conclusão da investigação e do plano de ação",
    "reuniao_de_analise": "Reunião de análise",
    "notificacao_externa": "Notificação externa à vigilância sanitária",
    "complementacao_da_notificacao_externa": "Complementação da notificação externa",
}

# As unidades que um prazo interno pode ter. O 15º dia útil do mês seguinte é
# regra legal, e não entra na tabela.
UNIDADES_INTERNAS = (HORAS_CORRIDAS, HORAS_UTEIS, DIAS_CORRIDOS, DIAS_UTEIS)
TETO_DO_VALOR = 365

# A carga inicial da tabela: o art. 26 do Regimento (Anexo D), coluna por
# faixa. A ausência da célula é "sem prazo próprio" (pauta ordinária, análise
# agregada mensal ou marco que a faixa não tem).
ART_26: dict[tuple[str, str], Prazo] = {
    **{(faixa, "confirmacao_ao_notificante"): Prazo(24, HORAS_CORRIDAS) for faixa in FAIXAS},
    ("A", "comunicacao_a_direcao"): Prazo(2, HORAS_CORRIDAS),
    ("B", "comunicacao_a_direcao"): Prazo(24, HORAS_CORRIDAS),
    ("A", "triagem"): Prazo(4, HORAS_UTEIS),
    ("B", "triagem"): Prazo(1, DIAS_UTEIS),
    ("C", "triagem"): Prazo(2, DIAS_UTEIS),
    ("D", "triagem"): Prazo(3, DIAS_UTEIS),
    ("E", "triagem"): Prazo(5, DIAS_UTEIS),
    ("A", "inicio_da_investigacao"): Prazo(24, HORAS_UTEIS),
    ("B", "inicio_da_investigacao"): Prazo(3, DIAS_UTEIS),
    ("C", "inicio_da_investigacao"): Prazo(5, DIAS_UTEIS),
    ("A", "conclusao_da_investigacao"): Prazo(45, DIAS_CORRIDOS),
    ("B", "conclusao_da_investigacao"): Prazo(30, DIAS_CORRIDOS),
    ("C", "conclusao_da_investigacao"): Prazo(20, DIAS_UTEIS),
    ("D", "conclusao_da_investigacao"): Prazo(10, DIAS_UTEIS),
    ("A", "reuniao_de_analise"): Prazo(7, DIAS_UTEIS),
    ("B", "reuniao_de_analise"): Prazo(15, DIAS_UTEIS),
}

SETENTA_E_DUAS_HORAS = Prazo(72, HORAS_CORRIDAS)
DECIMO_QUINTO_DIA_UTIL = Prazo(15, DIA_UTIL_DO_MES_SEGUINTE)
SESSENTA_DIAS = Prazo(60, DIAS_CORRIDOS)

# A circunstância de risco é categoria interna do hospital: nenhum incidente
# ocorreu, e ela não vai à vigilância (Anexo A, seção 7.3).
NAO_NOTIFICADA = "circunstancia_de_risco"

VIGIMED = "vigimed"
NOTIVISA = "notivisa"
DESTINO_DE_MEDICAMENTO = "medicamento"
# A triagem confirmada antes do tipo do Notivisa (issue #2532) guarda só a
# categoria antiga.
CATEGORIA_DE_MEDICACAO = "MED"
EVENTO_POSSIVEL = "possivel"

# A reunião extraordinária de análise conta da classificação (art. 24), e a
# lesão por pressão estágio 3, estágio 4 ou não classificável (itens 8 a 10 da
# lista) sem óbito não a tem: vai para a ordinária seguinte (parágrafo único).
REUNIAO_DE_ANALISE = "reuniao_de_analise"
ITENS_DA_LESAO_POR_PRESSAO = frozenset({8, 9, 10})
OBITO = "obito"

# Os feriados que a conta lê: da base mais antiga até bem depois do mais longo
# prazo em dias úteis (o 15º dia útil do mês seguinte e os 20 dias úteis),
# contado da base mais nova.
_JANELA_DOS_FERIADOS = timedelta(days=120)


class PrazoRecusadoError(Exception):
    """A alteração não pode ser gravada; a mensagem vai para a tela."""


class PrazoLegalError(PrazoRecusadoError):
    pass


@dataclass(frozen=True)
class Vencimento:
    marco: str
    tipo: str
    prazo: Prazo
    contado_de: datetime
    vence_em: datetime


# ═══════════════════════════════════════════════════════════════════════════
# As regras
# ═══════════════════════════════════════════════════════════════════════════


def prazos_legais(faixa: str | None, natureza: str | None) -> dict[str, Prazo]:
    """Os prazos legais da faixa, fixos no código (RDC 36/2013 e NT 09/2025)."""
    if faixa not in FAIXAS or natureza == NAO_NOTIFICADA:
        return {}
    if faixa == "A":
        return {"notificacao_externa": SETENTA_E_DUAS_HORAS, "complementacao_da_notificacao_externa": SESSENTA_DIAS}
    return {"notificacao_externa": DECIMO_QUINTO_DIA_UTIL}


def sistema_de_destino(decisao: dict[str, Any]) -> str:
    """Medicamento vai ao VigiMed; o resto, ao NOTIVISA."""
    if decisao.get("destino") == DESTINO_DE_MEDICAMENTO or (
        decisao.get("destino") is None and decisao.get("categoria") == CATEGORIA_DE_MEDICACAO
    ):
        return VIGIMED
    return NOTIVISA


def prazo_legal_provisorio(notificacao: dict[str, Any], sugestao: dict[str, Any] | None) -> str | None:
    """O vencimento das 72 horas do evento da lista que o agente marcou
    "possível", enquanto a Presidência não confirma nem descarta. Conta do
    incidente, ou de quando o Núcleo soube, sem a data do ocorrido. None
    quando a sugestão não é "possível"."""
    if not sugestao or sugestao.get("evento_situacao") != EVENTO_POSSIVEL:
        return None
    incidente_em = (
        momento_do_incidente(notificacao["data_ocorrencia"], notificacao.get("hora_aproximada"))
        if notificacao.get("data_ocorrencia")
        else _instante(notificacao["criado_em"])
    )
    return calcular_vencimento(incidente_em, SETENTA_E_DUAS_HORAS, frozenset()).astimezone(UTC).isoformat()


def momento_do_incidente(data_ocorrencia: str, hora_aproximada: str | None) -> datetime:
    """O incidente em São Paulo. Sem a hora, o começo do dia: o prazo de 72
    horas nunca sai mais folgado que o da lei."""
    dia = date.fromisoformat(str(data_ocorrencia)[:10])
    hora = time.fromisoformat(str(hora_aproximada)[:8]) if hora_aproximada else time(0, 0)
    return datetime.combine(dia, hora, tzinfo=FUSO)


def _instante(bruto: str) -> datetime:
    momento = datetime.fromisoformat(str(bruto).replace("Z", "+00:00"))
    return momento if momento.tzinfo else momento.replace(tzinfo=UTC)


def sem_reuniao_extraordinaria(evento_item: int | None, grau_de_dano: str | None) -> bool:
    """A lesão por pressão dos itens 8 a 10 sem óbito (art. 24, parágrafo único)."""
    return evento_item in ITENS_DA_LESAO_POR_PRESSAO and grau_de_dano != OBITO


def calcular(
    *,
    faixa: str | None,
    natureza: str | None,
    recebida_em: datetime,
    classificada_em: datetime,
    incidente_em: datetime,
    tabela: dict[tuple[str, str], Prazo],
    feriados: frozenset[date],
    sem_reuniao: bool = False,
) -> list[Vencimento]:
    """Os vencimentos do caso, marco a marco: os internos da tabela, contados
    da chegada (a reunião de análise, da classificação), e os legais do
    código, contados do incidente."""
    if faixa not in FAIXAS:
        return []
    vencimentos = []
    for marco in MARCOS_INTERNOS:
        if marco == REUNIAO_DE_ANALISE and sem_reuniao:
            continue
        prazo = tabela.get((faixa, marco))
        if prazo is None or prazo.valor is None:
            continue
        base = classificada_em if marco == REUNIAO_DE_ANALISE else recebida_em
        vence = calcular_vencimento(base, prazo, feriados)
        vencimentos.append(Vencimento(marco, INTERNO, prazo, base, vence))
    for marco, prazo in prazos_legais(faixa, natureza).items():
        vence = calcular_vencimento(incidente_em, prazo, feriados)
        vencimentos.append(Vencimento(marco, LEGAL, prazo, incidente_em, vence))
    return vencimentos


# ═══════════════════════════════════════════════════════════════════════════
# A tabela de prazos internos
# ═══════════════════════════════════════════════════════════════════════════


def tabela_vigente(supabase) -> dict[tuple[str, str], Prazo]:
    """A tabela do banco, ou o art. 26 se ela estiver vazia. A falha de
    leitura sobe: o caso não recalcula (art. 26, § 2º), e congelar os valores
    de fábrica no lugar da tabela editada deixaria o prazo errado para sempre.
    A rota devolve 503 e a nova tentativa conclui."""
    linhas = supabase.table(TABELA_DE_PRAZOS).select("faixa, marco, valor, unidade").execute().data
    if not linhas:
        return dict(ART_26)
    return {
        (linha["faixa"], linha["marco"]): Prazo(linha["valor"], linha["unidade"])
        for linha in linhas
        if linha.get("valor") is not None
    }


_UNIDADES_POR_EXTENSO = {
    HORAS_CORRIDAS: "horas corridas",
    HORAS_UTEIS: "horas úteis",
    DIAS_CORRIDOS: "dias corridos",
    DIAS_UTEIS: "dias úteis",
}

# O que a Configuração mostra dos prazos legais, faixa a faixa. Só leitura.
_LEGAIS_POR_EXTENSO = {
    "notificacao_externa": {
        "A": "72 horas corridas do incidente",
        **{faixa: "Até o 15º dia útil do mês seguinte" for faixa in ("B", "C", "D")},
        "E": "Quase erro: até o 15º dia útil do mês seguinte. Circunstância de risco: não se notifica",
    },
    "complementacao_da_notificacao_externa": {"A": "60 dias corridos do incidente"},
}

_TETO_DO_HISTORICO = 200


def _nomes(supabase, ids: set[str]) -> dict[str, str]:
    """O nome de quem alterou, lido em lotes de ids."""
    nomes: dict[str, str] = {}
    lista = sorted(ids)
    for inicio in range(0, len(lista), LOTE_DE_IDS):
        lote = lista[inicio : inicio + LOTE_DE_IDS]
        for linha in supabase.table("participantes").select("id, nome_completo").in_("id", lote).execute().data or []:
            nomes[linha["id"]] = linha.get("nome_completo") or linha["id"]
    return nomes


def tabela_para_a_configuracao(supabase, *, pode_editar: bool) -> dict[str, Any]:
    """A tabela da Configuração: os internos (editáveis por quem pode), os
    legais (nunca editáveis) e o histórico, do mais novo ao mais velho."""
    linhas = (
        supabase.table(TABELA_DE_PRAZOS).select("faixa, marco, valor, unidade, atualizado_em").execute().data
    ) or []
    por_celula = {(linha["faixa"], linha["marco"]): linha for linha in linhas}
    internos = []
    for marco in MARCOS_INTERNOS:
        for faixa in FAIXAS:
            linha = por_celula.get((faixa, marco), {})
            internos.append(
                {
                    "faixa": faixa,
                    "marco": marco,
                    "rotulo": ROTULOS[marco],
                    "valor": linha.get("valor"),
                    "unidade": linha.get("unidade"),
                    "editavel": pode_editar,
                }
            )
    legais = [
        {"marco": marco, "rotulo": ROTULOS[marco], "celulas": dict(celulas), "editavel": False}
        for marco, celulas in _LEGAIS_POR_EXTENSO.items()
    ]
    registros = (
        supabase.table(HISTORICO_DA_TABELA)
        .select("id, faixa, marco, de_valor, de_unidade, para_valor, para_unidade, alterado_por, alterado_em")
        .order("alterado_em", desc=True)
        .limit(_TETO_DO_HISTORICO)
        .execute()
        .data
    ) or []
    registros.sort(key=lambda r: str(r["alterado_em"]), reverse=True)
    nomes = _nomes(supabase, {r["alterado_por"] for r in registros if r.get("alterado_por")})
    historico = [
        {
            "faixa": r["faixa"],
            "marco": r["marco"],
            "rotulo": ROTULOS.get(r["marco"], r["marco"]),
            "de": {"valor": r["de_valor"], "unidade": r["de_unidade"]},
            "para": {"valor": r["para_valor"], "unidade": r["para_unidade"]},
            "quem": nomes.get(r.get("alterado_por")) if r.get("alterado_por") else None,
            "quando": r["alterado_em"],
        }
        for r in registros
    ]
    return {
        "faixas": list(FAIXAS),
        "unidades": [{"valor": u, "rotulo": _UNIDADES_POR_EXTENSO[u]} for u in UNIDADES_INTERNAS],
        "internos": internos,
        "legais": legais,
        "historico": historico,
        "pode_editar": pode_editar,
    }


def alterar_prazo_interno(
    supabase, faixa: str, marco: str, valor: int | None, unidade: str | None, *, autor_id: str
) -> dict[str, Any]:
    """Muda uma célula interna da tabela. O banco grava o histórico (quem,
    quando, de e para) no mesmo update; o caso já classificado não muda."""
    if marco in MARCOS_LEGAIS:
        raise PrazoLegalError("Prazo legal não se altera pela tela: ele vem da norma.")
    if faixa not in FAIXAS or marco not in MARCOS_INTERNOS:
        raise PrazoRecusadoError("Escolha uma faixa e um marco da tabela.")
    if valor is None:
        unidade = None
    else:
        if isinstance(valor, bool) or not isinstance(valor, int) or not 1 <= valor <= TETO_DO_VALOR:
            raise PrazoRecusadoError(f"O prazo vai de 1 a {TETO_DO_VALOR}.")
        if unidade not in UNIDADES_INTERNAS:
            raise PrazoRecusadoError("Escolha a unidade: horas corridas, horas úteis, dias corridos ou dias úteis.")
    gravadas = (
        supabase.table(TABELA_DE_PRAZOS)
        .update(
            {
                "valor": valor,
                "unidade": unidade,
                "atualizado_por": autor_id,
                "atualizado_em": relogio.agora().isoformat(),
            }
        )
        .eq("faixa", faixa)
        .eq("marco", marco)
        .execute()
        .data
    )
    if not gravadas:
        raise PrazoRecusadoError("Escolha uma faixa e um marco da tabela.")
    return {"faixa": faixa, "marco": marco, "valor": valor, "unidade": unidade}


# ═══════════════════════════════════════════════════════════════════════════
# Congelar no caso, ao confirmar
# ═══════════════════════════════════════════════════════════════════════════


def _feriados_da_conta(supabase, *bases: datetime) -> frozenset[date]:
    """Os feriados do período: da base mais antiga até a janela depois da mais
    nova (a notificação tardia chega meses depois do incidente). Sem o
    calendário, a conta segue sem feriado: o vencimento sai mais cedo, nunca
    mais tarde que o certo."""
    dias = [base.astimezone(FUSO).date() for base in bases]
    try:
        return feriados_service.feriados_entre(supabase, min(dias), max(dias) + _JANELA_DOS_FERIADOS)
    except feriados_service.FALHAS_DE_LEITURA_DO_CALENDARIO as erro:
        logger.warning("Feriados ilegíveis; os prazos do caso contam sem feriado: %s", type(erro).__name__)
        return frozenset()


def congelar_no_caso(supabase, notificacao: dict[str, Any], decisao: dict[str, Any]) -> None:
    """Grava os prazos do caso e a linha de notificação externa, uma vez só.
    A nova tentativa de uma confirmação que caiu no meio não grava de novo."""
    caso_id = notificacao["id"]
    ja_gravados = supabase.table(PRAZOS_DO_CASO).select("marco, vence_em").eq("notificacao_id", caso_id).execute().data
    if not ja_gravados:
        ja_gravados = _gravar_os_prazos(supabase, notificacao, decisao)
    prazo_externo = next((linha["vence_em"] for linha in ja_gravados if linha["marco"] == "notificacao_externa"), None)
    if prazo_externo is not None:
        _criar_a_notificacao_externa(supabase, caso_id, sistema_de_destino(decisao), prazo_externo)


def _gravar_os_prazos(supabase, notificacao: dict[str, Any], decisao: dict[str, Any]) -> list[dict[str, Any]]:
    """Grava os vencimentos do caso e devolve as linhas gravadas."""
    recebida_em = _instante(notificacao["criado_em"])
    # Sem a data do ocorrido (a Ouvidoria marca "não informado", issue #2531),
    # o prazo legal conta de quando o Núcleo soube.
    incidente_em = (
        momento_do_incidente(notificacao["data_ocorrencia"], notificacao.get("hora_aproximada"))
        if notificacao.get("data_ocorrencia")
        else recebida_em
    )
    # A classificação é a linha da decisão gravada (DEFAULT now() da 188).
    classificada_em = _instante(decisao["criado_em"]) if decisao.get("criado_em") else relogio.agora()
    vencimentos = calcular(
        faixa=decisao.get("faixa"),
        natureza=decisao.get("natureza"),
        recebida_em=recebida_em,
        classificada_em=classificada_em,
        incidente_em=incidente_em,
        tabela=tabela_vigente(supabase),
        feriados=_feriados_da_conta(supabase, incidente_em, recebida_em, classificada_em),
        sem_reuniao=sem_reuniao_extraordinaria(decisao.get("evento_item"), decisao.get("grau_de_dano")),
    )
    if not vencimentos:
        return []
    linhas = [
        {
            "notificacao_id": notificacao["id"],
            "marco": v.marco,
            "tipo": v.tipo,
            "valor": v.prazo.valor,
            "unidade": v.prazo.unidade,
            "contado_de": v.contado_de.astimezone(UTC).isoformat(),
            "vence_em": v.vence_em.astimezone(UTC).isoformat(),
        }
        for v in vencimentos
    ]
    try:
        supabase.table(PRAZOS_DO_CASO).insert(linhas).execute()
    except APIError as erro:
        # Outra tentativa gravou primeiro (um prazo por marco, migration 208):
        # valem os dela.
        if erro.code != "23505":
            raise
        return (
            supabase.table(PRAZOS_DO_CASO)
            .select("marco, vence_em")
            .eq("notificacao_id", notificacao["id"])
            .execute()
            .data
        ) or []
    return linhas


def _criar_a_notificacao_externa(supabase, caso_id: str, sistema: str, prazo_legal: str) -> None:
    """A linha mínima da notificação à vigilância, uma por caso."""
    if supabase.table(NOTIFICACOES_EXTERNAS).select("id").eq("notificacao_id", caso_id).limit(1).execute().data:
        return
    try:
        supabase.table(NOTIFICACOES_EXTERNAS).insert(
            {"notificacao_id": caso_id, "sistema": sistema, "prazo_legal": prazo_legal}
        ).execute()
    except APIError as erro:
        if erro.code != "23505":
            raise


# ═══════════════════════════════════════════════════════════════════════════
# O que o caso mostra
# ═══════════════════════════════════════════════════════════════════════════

_ORDEM = {marco: posicao for posicao, marco in enumerate(MARCOS_INTERNOS + MARCOS_LEGAIS)}


def do_caso(supabase, caso_id: str) -> list[dict[str, Any]]:
    """Os prazos congelados do caso, com data e hora absolutas. Vazio enquanto
    a triagem não foi confirmada."""
    linhas = (
        supabase.table(PRAZOS_DO_CASO)
        .select("marco, tipo, valor, unidade, vence_em")
        .eq("notificacao_id", caso_id)
        .execute()
        .data
    ) or []
    linhas.sort(key=lambda linha: _ORDEM.get(linha["marco"], len(_ORDEM)))
    return [
        {
            "marco": linha["marco"],
            "rotulo": ROTULOS.get(linha["marco"], linha["marco"]),
            "tipo": linha["tipo"],
            "valor": linha["valor"],
            "unidade": linha["unidade"],
            "vence_em": linha["vence_em"],
        }
        for linha in linhas
    ]


SISTEMAS = {VIGIMED: "VigiMed", NOTIVISA: "NOTIVISA"}


def notificacao_externa_do_caso(supabase, caso_id: str) -> dict[str, Any] | None:
    """A linha de notificação externa do caso, ou None (antes da confirmação,
    e sempre na circunstância de risco)."""
    linhas = (
        supabase.table(NOTIFICACOES_EXTERNAS)
        .select("sistema, prazo_legal, estado")
        .eq("notificacao_id", caso_id)
        .limit(1)
        .execute()
        .data
    )
    if not linhas:
        return None
    linha = linhas[0]
    return {
        "sistema": linha["sistema"],
        "rotulo": SISTEMAS.get(linha["sistema"], linha["sistema"]),
        "prazo_legal": linha["prazo_legal"],
        "estado": linha.get("estado") or "pendente",
    }


# ═══════════════════════════════════════════════════════════════════════════
# O Nível do prazo na lista de notificações (issue #2389, ADR 0118)
# ═══════════════════════════════════════════════════════════════════════════

# A tabela situação para nível da lista do Núcleo (ADR 0118, decisão 2;
# conferida pelo diretor na homologação). Fora dela, o nível segue o prazo.
SITUACAO_PARA_NIVEL = {
    "encaminhada": Situacao(CONCLUIDO_NIVEL, "Encaminhada"),
    "fora_de_escopo": Situacao(CONCLUIDO_NIVEL, "Fora de escopo"),
    # O caso espera a análise agregada do mês: parado, aguardando alguém.
    "em_analise_agregada": Situacao(ATENCAO, "Análise agregada"),
}

# A triagem não entra na conta: os prazos do caso nascem da triagem
# confirmada, então o marco dela já foi cumprido quando eles existem.
_MARCO_JA_CUMPRIDO = "triagem"


def _mais_proximo(linhas: list[dict[str, Any]], agora: datetime) -> dict[str, Any] | None:
    """O próximo vencimento ainda por vir; se todos ficaram para trás, o último.

    O caso ainda não registra o cumprimento de cada marco (Fase 3): o marco
    vencido não se distingue do feito, e o que ainda pede ação é o próximo. O
    caso que segue aberto depois do último vencimento está atrasado, e é esse
    o atraso que o selo mostra."""
    if not linhas:
        return None
    por_vir = [linha for linha in linhas if _instante(linha["vence_em"]) >= agora]
    if por_vir:
        return min(por_vir, key=lambda linha: _instante(linha["vence_em"]))
    return max(linhas, key=lambda linha: _instante(linha["vence_em"]))


def com_o_nivel_do_prazo(supabase, casos: list[dict[str, Any]], agora: datetime) -> None:
    """Acrescenta a cada caso da lista o prazo mais próximo (`marco`, `rotulo`
    e `vence_em`, ou nulo antes da triagem), o `nivel_do_prazo` e o
    `rotulo_do_selo`. Lê os prazos em lotes, sem tirar campo nenhum do caso."""
    ids = [str(caso["id"]) for caso in casos]
    por_caso: dict[str, list[dict[str, Any]]] = {}
    for inicio in range(0, len(ids), LOTE_DE_IDS):
        lote = ids[inicio : inicio + LOTE_DE_IDS]
        for linha in (
            supabase.table(PRAZOS_DO_CASO)
            .select("notificacao_id, marco, vence_em")
            .in_("notificacao_id", lote)
            .execute()
            .data
        ) or []:
            if linha["marco"] != _MARCO_JA_CUMPRIDO:
                por_caso.setdefault(str(linha["notificacao_id"]), []).append(linha)
    feriados = _feriados_da_conta(supabase, agora) if por_caso else frozenset()
    for caso in casos:
        proximo = _mais_proximo(por_caso.get(str(caso["id"]), []), agora)
        nivel = nivel_do_prazo(
            _instante(proximo["vence_em"]) if proximo else None,
            caso.get("estado"),
            agora,
            tabela=SITUACAO_PARA_NIVEL,
            feriados=feriados,
        )
        caso["prazo_mais_proximo"] = (
            {
                "marco": proximo["marco"],
                "rotulo": ROTULOS.get(proximo["marco"], proximo["marco"]),
                "vence_em": proximo["vence_em"],
            }
            if proximo
            else None
        )
        caso["nivel_do_prazo"] = nivel.nivel
        caso["rotulo_do_selo"] = nivel.rotulo
