"""A fila "A notificar na Anvisa" e a Ficha do Notivisa (issue #2535, PRD #2475).

A fila são os casos com a notificação externa ao NOTIVISA ainda pendente,
pelo prazo legal. A ficha de cada caso segue o formulário do Núcleo no
Notivisa 2.21.6, seção por seção, com as perguntas e as opções do módulo
`formulario_do_notivisa`, para a Presidência copiar sem traduzir nada.

O paciente não entra: a ficha não lê o Paciente da notificação nem o leito ou
atendimento do formulário do QR. O campo sem resposta diz quem deve trazê-lo:
o que a triagem decide volta à Triagem; o dado da notificação que faltou, à
Ouvidoria quando o caso veio de lá (pela regra dos Dados mínimos, ela marca o
que o manifestante não informou) e a quem investiga nos outros casos; o resto
do formulário, a quem investiga.

Colar o número do Notivisa passa a linha a `enviada`, e o caso sai da fila.

O caso da faixa A volta à fila quando a investigação termina (issue #2537),
com as seções 5 a 10 do retorno de quem investiga. Marcar o complemento como
enviado o tira de novo.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from app.services import relogio
from app.services.seguranca_do_paciente import formulario_do_notivisa as notivisa
from app.services.seguranca_do_paciente import investigacao, notificacoes, triagem
from app.services.seguranca_do_paciente.prazos import NOTIFICACOES_EXTERNAS

SISTEMA = "notivisa"
PENDENTE = "pendente"
ENVIADA = "enviada"
TAMANHO_DO_NUMERO = 40

TRIAGEM = "Triagem"
OUVIDORIA = "Ouvidoria"
QUEM_INVESTIGA = "Quem investiga"

# O grau de dano da triagem nas palavras da seção 2.
_GRAU_DO_NOTIVISA = {
    "nenhum": "Nenhum (incidente sem dano)",
    "leve": "Leve",
    "moderado": "Moderado",
    "grave": "Grave",
    "obito": "Óbito em decorrência do evento adverso",
}

# O plantão da notificação no período da seção 4.
_DIA = "Durante o dia (07:00h às 19:00h)"
_NOITE = "Durante a noite/madrugada (19:00h às 07:00h)"
_PERIODO_DO_TURNO = {"manha": _DIA, "tarde": _DIA, "noite": _NOITE, "madrugada": _NOITE}

# O Núcleo é do hospital: a origem do incidente é sempre esta.
_ORIGEM_DO_HOSPITAL = "Hospital"

_DATA = "Data do incidente / evento adverso"
_PERIODO = "Em que período ocorreu o incidente / evento adverso?"
_ORIGEM = "Origem do incidente / evento adverso"
_GRAU = "Selecione o grau do dano"


class FichaRecusadaError(Exception):
    """O pedido não pode ser gravado; a mensagem vai para a tela."""


class CasoForaDaFilaError(FichaRecusadaError):
    pass


class JaNotificadoError(FichaRecusadaError):
    pass


# ═══════════════════════════════════════════════════════════════════════════
# A fila
# ═══════════════════════════════════════════════════════════════════════════


def _externas_pendentes(supabase) -> list[dict[str, Any]]:
    """As que esperam o número e as que esperam o complemento das seções 5 a 10."""
    por_caso: dict[str, dict[str, Any]] = {}
    for coluna, valor in (("estado", PENDENTE), ("complemento_pendente", True)):
        for linha in (
            supabase.table(NOTIFICACOES_EXTERNAS)
            .select("notificacao_id, prazo_legal, estado, complemento_pendente")
            .eq("sistema", SISTEMA)
            .eq(coluna, valor)
            .order("prazo_legal")
            .execute()
            .data
        ) or []:
            por_caso.setdefault(str(linha["notificacao_id"]), linha)
    return list(por_caso.values())


def _vigentes(supabase, ids: list[str]) -> dict[str, dict[str, Any]]:
    por_caso = triagem._triagens_por_notificacao(supabase, ids)
    return {caso_id: triagem._vigente(linhas) or {} for caso_id, linhas in por_caso.items()}


def fila(supabase) -> list[dict[str, Any]]:
    """Os casos a notificar no Notivisa, do prazo legal mais perto ao mais longe."""
    externas = _externas_pendentes(supabase)
    externas.sort(key=lambda linha: str(linha["prazo_legal"]))
    ids = [str(linha["notificacao_id"]) for linha in externas]
    casos: dict[str, dict[str, Any]] = {}
    for inicio in range(0, len(ids), notificacoes.LOTE_DE_IDS):
        lote = ids[inicio : inicio + notificacoes.LOTE_DE_IDS]
        for linha in supabase.table("nsp_notificacoes").select("id, protocolo").in_("id", lote).execute().data or []:
            casos[str(linha["id"])] = linha
    vigentes = _vigentes(supabase, ids)
    itens = []
    for linha in externas:
        caso_id = str(linha["notificacao_id"])
        if caso_id not in casos:
            continue
        vigente = vigentes.get(caso_id, {})
        itens.append(
            {
                "id": caso_id,
                "protocolo": casos[caso_id]["protocolo"],
                "prazo_legal": linha["prazo_legal"],
                "faixa": vigente.get("faixa"),
                "tipo": vigente.get("notivisa_tipo"),
                "complemento": bool(linha.get("complemento_pendente")),
            }
        )
    return itens


# ═══════════════════════════════════════════════════════════════════════════
# A ficha
# ═══════════════════════════════════════════════════════════════════════════


def _campo(
    pergunta: str,
    resposta: str | None,
    quem_traz: str,
    *,
    obrigatorio: bool,
    opcoes: tuple[str, ...] = (),
    rotulo: str = "",
) -> dict[str, Any]:
    """Uma pergunta da ficha. Só o campo obrigatório sem resposta falta, e
    diz quem deve trazê-lo."""
    return {
        "rotulo": rotulo or pergunta,
        "pergunta": pergunta,
        "resposta": resposta,
        "opcoes": list(opcoes),
        "obrigatorio": obrigatorio,
        "quem_traz": quem_traz if obrigatorio and not resposta else None,
    }


def _data(valor: str | None) -> str | None:
    if not valor:
        return None
    return date.fromisoformat(str(valor)[:10]).strftime("%d/%m/%Y")


def _texto(valor: Any) -> str | None:
    if isinstance(valor, list):
        return "; ".join(str(v) for v in valor if isinstance(v, str) and v.strip()) or None
    return valor.strip() if isinstance(valor, str) and valor.strip() else None


def _secao_1(caso: dict[str, Any], vigente: dict[str, Any]) -> list[dict[str, Any]]:
    nome = vigente.get("notivisa_tipo")
    campos = [
        _campo(
            notivisa.PERGUNTA_DO_TIPO,
            _texto(nome),
            TRIAGEM,
            obrigatorio=True,
            opcoes=tuple(t.nome for t in notivisa.TIPOS),
        )
    ]
    try:
        do_tipo = notivisa.tipo(nome) if nome else None
    except KeyError:
        do_tipo = None
    sublista = vigente.get("notivisa_sublista") or {}
    for campo in do_tipo.campos if do_tipo else ():
        campos.append(
            _campo(
                campo.pergunta,
                _texto(sublista.get(campo.pergunta)),
                TRIAGEM,
                obrigatorio=campo.obrigatorio,
                opcoes=tuple(o.texto for o in campo.opcoes),
            )
        )
    relato = _texto(caso.get("relato"))
    campos.append(_campo(notivisa.RELATO, relato, _quem_traz_da_notificacao(caso), obrigatorio=True))
    return campos


def _quem_traz_da_notificacao(caso: dict[str, Any]) -> str:
    """O dado dos Dados mínimos que faltou: a Ouvidoria responde pelo caso que
    veio de lá; nos outros, quem investiga."""
    return OUVIDORIA if caso.get("origem") == notificacoes.ORIGEM_OUVIDORIA else QUEM_INVESTIGA


def _resposta_da_secao(
    campo: notivisa.CampoDaSecao, caso: dict[str, Any], vigente: dict[str, Any], marcadas: dict[str, list[str]]
) -> tuple[str | None, str]:
    if marcadas.get(campo.rotulo):
        return "; ".join(marcadas[campo.rotulo]), QUEM_INVESTIGA
    if campo.rotulo == _GRAU:
        return _GRAU_DO_NOTIVISA.get(vigente.get("grau_de_dano") or ""), TRIAGEM
    if campo.rotulo == _ORIGEM:
        return _ORIGEM_DO_HOSPITAL, QUEM_INVESTIGA
    if campo.rotulo == _DATA:
        return _data(caso.get("data_ocorrencia")), _quem_traz_da_notificacao(caso)
    if campo.rotulo == _PERIODO:
        return _PERIODO_DO_TURNO.get(caso.get("turno") or ""), _quem_traz_da_notificacao(caso)
    return None, QUEM_INVESTIGA


def _secoes(caso: dict[str, Any], vigente: dict[str, Any], retorno: dict[str, Any]) -> list[dict[str, Any]]:
    # Óbito e never event (faixa A) exigem as seções 5 a 10 (NT 09/2025).
    exigidas = notivisa.SECOES_EXIGIDAS_EM_OBITO_E_NEVER_EVENT if vigente.get("faixa") == "A" else ()
    secoes = [{"numero": 1, "titulo": notivisa.CLASSIFICACAO_DO_TIPO, "campos": _secao_1(caso, vigente)}]
    for secao in notivisa.SECOES:
        campos = []
        for campo in secao.campos:
            marcadas = (retorno.get("secoes") or {}).get(str(secao.numero)) or {}
            resposta, quem = _resposta_da_secao(campo, caso, vigente, marcadas)
            item = _campo(
                campo.pergunta or campo.rotulo,
                resposta,
                quem,
                obrigatorio=campo.obrigatorio or secao.obrigatoria or secao.numero in exigidas,
                opcoes=campo.opcoes,
                rotulo=campo.rotulo,
            )
            if campo.grupo:
                item["grupo"] = campo.grupo
            if campo.orientacao:
                item["orientacao"] = campo.orientacao
            campos.append(item)
        secoes.append({"numero": secao.numero, "titulo": secao.titulo, "campos": campos})
    return secoes


_CAMPOS_DO_CASO = "id, protocolo, origem, relato, data_ocorrencia, turno"


def abrir(supabase, caso_id: str) -> dict[str, Any] | None:
    """A ficha do caso, ou None quando o caso não vai ao Notivisa."""
    externas = (
        supabase.table(NOTIFICACOES_EXTERNAS)
        .select("prazo_legal, estado, numero_notivisa, complemento_pendente")
        .eq("notificacao_id", caso_id)
        .eq("sistema", SISTEMA)
        .limit(1)
        .execute()
        .data
    )
    if not externas:
        return None
    linhas = supabase.table("nsp_notificacoes").select(_CAMPOS_DO_CASO).eq("id", caso_id).limit(1).execute().data
    if not linhas:
        return None
    caso = linhas[0]
    vigente = _vigentes(supabase, [caso_id]).get(caso_id, {})
    externa = externas[0]
    return {
        "caso": {
            "id": caso["id"],
            "protocolo": caso["protocolo"],
            "prazo_legal": externa["prazo_legal"],
            "estado": externa.get("estado") or PENDENTE,
            "numero_notivisa": externa.get("numero_notivisa"),
            "faixa": vigente.get("faixa"),
            "complemento_pendente": bool(externa.get("complemento_pendente")),
        },
        "secoes": _secoes(caso, vigente, investigacao.retorno_concluido(supabase, caso_id)),
    }


# ═══════════════════════════════════════════════════════════════════════════
# O número do Notivisa
# ═══════════════════════════════════════════════════════════════════════════


def registrar_numero(supabase, caso_id: str, numero: str, *, autor_id: str) -> dict[str, Any]:
    """Grava o número do Notivisa; a linha passa a enviada e sai da fila."""
    numero = (numero or "").strip()
    if not numero:
        raise ValueError("Cole o número que o Notivisa deu à notificação.")
    if len(numero) > TAMANHO_DO_NUMERO:
        raise ValueError(f"O número do Notivisa cabe em {TAMANHO_DO_NUMERO} caracteres.")
    linhas = (
        supabase.table(NOTIFICACOES_EXTERNAS)
        .select("estado")
        .eq("notificacao_id", caso_id)
        .eq("sistema", SISTEMA)
        .limit(1)
        .execute()
        .data
    )
    if not linhas:
        raise CasoForaDaFilaError("Este caso não está na fila do Notivisa.")
    if linhas[0].get("estado") != PENDENTE:
        raise JaNotificadoError("Este caso já tem o número do Notivisa.")
    gravadas = (
        supabase.table(NOTIFICACOES_EXTERNAS)
        .update(
            {
                "numero_notivisa": numero,
                "estado": ENVIADA,
                "enviada_em": relogio.agora().isoformat(),
                "enviada_por": autor_id,
            }
        )
        .eq("notificacao_id", caso_id)
        .eq("sistema", SISTEMA)
        .eq("estado", PENDENTE)
        .execute()
        .data
    )
    if not gravadas:
        raise JaNotificadoError("Este caso já tem o número do Notivisa.")
    return {"id": caso_id, "numero_notivisa": numero, "estado": ENVIADA}


def registrar_complemento(supabase, caso_id: str, *, autor_id: str) -> dict[str, Any]:
    """As seções 5 a 10 foram completadas no Notivisa: o caso sai da fila."""
    gravadas = (
        supabase.table(NOTIFICACOES_EXTERNAS)
        .update(
            {
                "complemento_pendente": False,
                "complemento_enviado_em": relogio.agora().isoformat(),
                "complemento_enviado_por": autor_id,
            }
        )
        .eq("notificacao_id", caso_id)
        .eq("sistema", SISTEMA)
        .eq("complemento_pendente", True)
        .execute()
        .data
    )
    if not gravadas:
        raise CasoForaDaFilaError("Este caso não espera o complemento do Notivisa.")
    return {"id": caso_id, "complemento_pendente": False}
