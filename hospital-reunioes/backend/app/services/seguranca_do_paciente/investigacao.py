"""A Investigação guiada: o roteiro do agente e o retorno em camadas (issue
#2537, PRD #2475).

**O roteiro.** Na designação, o agente da investigação (o prompt
`nsp_agente_investigacao`) escreve o roteiro: o que apurar, o que reunir, a
primeira cronologia e os fatores a investigar, pelo Protocolo de Londres. Roda
em segundo plano, no executor da IA, e gasta a cota do dia do Núcleo. O caso
vai pseudonimizado, como na triagem. Agente fora do ar, sem chave, sem cota
ou com resposta fora do formato: a investigação abre sem roteiro.

**O retorno em camadas.** Em todo caso: o paciente tirado do prontuário à mão
(quando a notificação envolveu paciente), a confirmação ou a correção do tipo
e da sublista do Notivisa, o bloco do tipo (as perguntas obrigatórias da
sublista e as escalas que o tipo pede), os fatores contribuintes e a ação
imediata. As seções 5 a 10 completas na faixa A ou quando a Presidência pede.

**A conclusão.** Só quem investiga conclui. O tipo e a sublista corrigidos
passam à triagem confirmada do caso, e o caso da faixa A já notificado volta à
fila "A notificar na Anvisa", com as seções 5 a 10 na Ficha.

**A revisão** (issue #2538). Ao concluir, o agente da investigação (o prompt
`nsp_agente_revisao_da_investigacao`) diz se o retorno é suficiente ou
insuficiente, com os motivos. Insuficiente não conclui: quem investiga corrige
ou conclui assim mesmo, e a conclusão leva a marca "depois de aviso". Agente
desligado, com erro, sem cota ou com tempo esgotado: "sem revisão", e conclui.
A Presidência devolve a investigação concluída uma vez, com motivo.

Nada daqui integra com o prontuário.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from datetime import datetime
from html import escape
from typing import Any

from app.config import settings
from app.services import agente_de_texto, ai_processor
from app.services.agente_de_texto import AgenteDeTextoError
from app.services.seguranca_do_paciente import agente_de_triagem, notificacoes, triagem, triagem_do_agente
from app.services.seguranca_do_paciente import formulario_do_notivisa as notivisa
from app.services.seguranca_do_paciente.prazos import NOTIFICACOES_EXTERNAS
from app.utils.text_sanitizer import sanitizar_travessao

logger = logging.getLogger(__name__)

TABELA = "nsp_investigacoes"
PROMPT_DO_ROTEIRO = "nsp_agente_investigacao"
LISTAS_DO_ROTEIRO = ("o_que_apurar", "o_que_reunir", "cronologia", "fatores_a_investigar")
MAXIMO_DE_ITENS = 6
TAMANHO_DO_ITEM = 400
MAX_TOKENS_DO_ROTEIRO = 2048
TEMPO_LIMITE_DO_ROTEIRO_S = 90.0

SECOES_COMPLETAS = notivisa.SECOES_EXIGIDAS_EM_OBITO_E_NEVER_EVENT
TAMANHO_DO_TEXTO = 4000
TAMANHO_DO_CAMPO = 200


class RetornoInvalidoError(Exception):
    """O retorno não pode ser gravado; a mensagem vai à tela."""


class ConclusaoRecusadaError(RetornoInvalidoError):
    """A investigação não pode ser concluída assim."""


class InvestigacaoJaConcluidaError(Exception):
    """A investigação já foi concluída."""


class DevolucaoRecusadaError(Exception):
    """A Presidência não pode devolver agora: a mensagem vai à tela."""


PROMPT_DA_REVISAO = "nsp_agente_revisao_da_investigacao"
SUFICIENTE = "suficiente"
INSUFICIENTE = "insuficiente"
SEM_REVISAO = "sem_revisao"
MAXIMO_DE_MOTIVOS = 6
MAX_TOKENS_DA_REVISAO = 1024
TEMPO_LIMITE_DA_REVISAO_S = 45.0


# ═══════════════════════════════════════════════════════════════════════════
# O bloco do tipo
# ═══════════════════════════════════════════════════════════════════════════


@dataclass(frozen=True)
class CampoDoBloco:
    """Uma pergunta que o tipo pede além da sublista do Notivisa. Com
    `quando`, ela só é exigida se a sublista tiver aquela resposta."""

    pergunta: str
    opcoes: tuple[str, ...] = ()
    quando: tuple[str, str] | None = None


TIPO_QUEDA = "Queda do paciente"
TIPO_LESAO_POR_PRESSAO = "Lesão por pressão"
TIPO_CATETER = "Incidentes relacionados à assistência à saúde envolvendo cateter / sonda / outros dispositivos"

ESCALA_DE_QUEDA = "Escala de risco de queda usada"
PONTUACAO_DE_QUEDA = "Pontuação na escala de risco de queda antes do incidente"
BRADEN = "Escore de Braden antes da lesão"
GRAU_DA_FLEBITE = "Grau da flebite"

BLOCOS_DO_TIPO: dict[str, tuple[CampoDoBloco, ...]] = {
    TIPO_QUEDA: (
        CampoDoBloco(ESCALA_DE_QUEDA, ("Morse", "Humpty Dumpty", "Outra escala", "Não foi avaliado")),
        CampoDoBloco(PONTUACAO_DE_QUEDA),
    ),
    TIPO_LESAO_POR_PRESSAO: (CampoDoBloco(BRADEN),),
    TIPO_CATETER: (
        CampoDoBloco(
            GRAU_DA_FLEBITE,
            ("Grau 1", "Grau 2", "Grau 3", "Grau 4"),
            quando=("Problema ocorrido", "Flebite"),
        ),
    ),
}


def _bloco(tipo_nome: str | None) -> tuple[CampoDoBloco, ...]:
    return BLOCOS_DO_TIPO.get(tipo_nome or "", ())


def bloco_do_tipo(tipo_nome: str | None, sublista: dict | None) -> list[dict[str, Any]]:
    """As perguntas do bloco do tipo, pela tabela do Notivisa: as
    obrigatórias da sublista do tipo e as escalas que ele pede."""
    try:
        do_tipo = notivisa.tipo(tipo_nome) if tipo_nome else None
    except KeyError:
        return []
    if do_tipo is None:
        return []
    sublista = sublista or {}
    perguntas = [
        {"pergunta": c.pergunta, "da_sublista": True, "opcoes": [o.texto for o in c.opcoes]}
        for c in do_tipo.campos
        if c.obrigatorio
    ]
    for campo in _bloco(tipo_nome):
        if campo.quando and sublista.get(campo.quando[0]) != campo.quando[1]:
            continue
        perguntas.append({"pergunta": campo.pergunta, "da_sublista": False, "opcoes": list(campo.opcoes)})
    return perguntas


# ═══════════════════════════════════════════════════════════════════════════
# O retorno: o formato (rascunho) e o que falta (conclusão)
# ═══════════════════════════════════════════════════════════════════════════


def _texto(valor: Any, tamanho: int, rotulo: str) -> str:
    if valor is None:
        return ""
    if not isinstance(valor, str):
        raise RetornoInvalidoError(f"Preencha {rotulo} com texto.")
    valor = sanitizar_travessao(valor).strip()
    if len(valor) > tamanho:
        raise RetornoInvalidoError(f"{rotulo[0].upper()}{rotulo[1:]} cabe em {tamanho} caracteres.")
    return valor


def _secoes_da_tabela() -> dict[int, notivisa.Secao]:
    return {s.numero: s for s in notivisa.SECOES if s.numero in SECOES_COMPLETAS}


def _limpar_secoes(bruto: Any) -> dict[str, dict[str, list[str]]]:
    if bruto in (None, {}):
        return {}
    if not isinstance(bruto, dict):
        raise RetornoInvalidoError("Marque as seções 5 a 10 nas opções do Notivisa.")
    tabela = _secoes_da_tabela()
    limpas: dict[str, dict[str, list[str]]] = {}
    for chave, campos in bruto.items():
        secao = tabela.get(int(chave)) if str(chave).isdigit() else None
        if secao is None or not isinstance(campos, dict):
            raise RetornoInvalidoError("Marque as seções 5 a 10 nas opções do Notivisa.")
        por_rotulo = {c.rotulo: c for c in secao.campos if c.opcoes}
        marcadas: dict[str, list[str]] = {}
        for rotulo, opcoes in campos.items():
            campo = por_rotulo.get(rotulo)
            if campo is None or not isinstance(opcoes, list) or any(o not in campo.opcoes for o in opcoes):
                raise RetornoInvalidoError(f"Marque a seção {secao.numero} nas opções do Notivisa.")
            if opcoes:
                marcadas[rotulo] = list(dict.fromkeys(opcoes))
        if marcadas:
            limpas[str(secao.numero)] = marcadas
    return limpas


def limpar_retorno(bruto: Any) -> dict[str, Any]:
    """O retorno no formato que se grava: textos aparados e sem travessão,
    tipo e sublista pela tabela do Notivisa, o bloco do tipo e as seções 5 a
    10 com as opções exatas. Não exige nada preenchido: é o rascunho."""
    if not isinstance(bruto, dict):
        raise RetornoInvalidoError("Envie o retorno da investigação.")
    paciente = bruto.get("paciente") or {}
    if not isinstance(paciente, dict):
        raise RetornoInvalidoError("Preencha o paciente com nome, atendimento e leito.")
    retorno: dict[str, Any] = {
        "paciente": {
            campo: _texto(paciente.get(campo), TAMANHO_DO_CAMPO, f"o {campo} do paciente")
            for campo in ("nome", "atendimento", "leito")
        },
        "fatores_contribuintes": _texto(
            bruto.get("fatores_contribuintes"), TAMANHO_DO_TEXTO, "os fatores contribuintes"
        ),
        "acao_imediata": _texto(bruto.get("acao_imediata"), TAMANHO_DO_TEXTO, "a ação imediata"),
        "secoes": _limpar_secoes(bruto.get("secoes")),
    }
    if "tipo" in bruto:
        tipo_nome = _texto(bruto.get("tipo"), TAMANHO_DO_TEXTO, "o tipo")
        sublista = bruto.get("sublista") or {}
        bloco = {"tipo": tipo_nome, "sublista": sublista, "destino": triagem_do_agente.DESTINO_NOTIVISA}
        if (
            not tipo_nome
            or not triagem_do_agente.bloco_do_notivisa_em_formato(bloco)
            or triagem_do_agente.violacoes_do_notivisa("indeterminada", bloco)
        ):
            raise RetornoInvalidoError("Escolha o tipo e as opções da sublista na tabela do Notivisa.")
        retorno["tipo"], retorno["sublista"] = tipo_nome, sublista
    else:
        tipo_nome = None
    respostas = bruto.get("bloco_do_tipo") or {}
    if not isinstance(respostas, dict):
        raise RetornoInvalidoError("Preencha o bloco do tipo.")
    do_bloco = {c.pergunta: c for c in _bloco(tipo_nome)}
    bloco_limpo: dict[str, str] = {}
    for pergunta, resposta in respostas.items():
        campo = do_bloco.get(pergunta)
        if campo is None:
            raise RetornoInvalidoError("O bloco do tipo segue a tabela do Notivisa: escolha o tipo antes.")
        resposta = _texto(resposta, TAMANHO_DO_CAMPO, pergunta.lower())
        if resposta and campo.opcoes and resposta not in campo.opcoes:
            raise RetornoInvalidoError(f"Escolha {pergunta.lower()} na lista.")
        if resposta:
            bloco_limpo[pergunta] = resposta
    retorno["bloco_do_tipo"] = bloco_limpo
    return retorno


def faltas_do_retorno(
    retorno: dict[str, Any], *, envolveu_paciente: bool | None, vai_ao_notivisa: bool, exige_secoes: bool
) -> list[str]:
    """O que falta para concluir, na ordem da tela. Lista vazia: pode concluir."""
    faltas = []
    paciente = retorno.get("paciente") or {}
    if envolveu_paciente is not False and not (paciente.get("nome") and paciente.get("atendimento")):
        faltas.append("o paciente tirado do prontuário (nome e atendimento)")
    if vai_ao_notivisa:
        tipo_nome, sublista = retorno.get("tipo"), retorno.get("sublista") or {}
        if not tipo_nome:
            faltas.append("o tipo do Notivisa")
        respostas = {**sublista, **(retorno.get("bloco_do_tipo") or {})}
        for pergunta in bloco_do_tipo(tipo_nome, sublista):
            if not respostas.get(pergunta["pergunta"]):
                faltas.append(pergunta["pergunta"].rstrip(":").lower())
    if not retorno.get("fatores_contribuintes"):
        faltas.append("os fatores contribuintes")
    if not retorno.get("acao_imediata"):
        faltas.append("a ação imediata")
    if exige_secoes:
        marcadas = retorno.get("secoes") or {}
        for numero, secao in _secoes_da_tabela().items():
            if not marcadas.get(str(numero)):
                faltas.append(f"a seção {numero} ({secao.titulo})")
    return faltas


# ═══════════════════════════════════════════════════════════════════════════
# A leitura e a gravação
# ═══════════════════════════════════════════════════════════════════════════


def linha_da_investigacao(supabase, caso_id: str) -> dict[str, Any]:
    linhas = supabase.table(TABELA).select("*").eq("notificacao_id", caso_id).limit(1).execute().data or []
    return linhas[0] if linhas else {}


def _gravar_investigacao(supabase, caso_id: str, campos: dict[str, Any], agora: datetime) -> None:
    campos = {**campos, "atualizado_em": agora.isoformat()}
    if linha_da_investigacao(supabase, caso_id):
        supabase.table(TABELA).update(campos).eq("notificacao_id", caso_id).execute()
    else:
        supabase.table(TABELA).insert({"notificacao_id": caso_id, **campos}).execute()


def _triagens_do_caso(supabase, caso_id: str) -> list[dict[str, Any]]:
    return triagem._triagens_por_notificacao(supabase, [caso_id]).get(caso_id, [])


def _envolveu_paciente(supabase, caso_id: str) -> bool | None:
    linhas = (
        supabase.table("nsp_notificacoes").select("envolveu_paciente").eq("id", caso_id).limit(1).execute().data
    ) or []
    return linhas[0].get("envolveu_paciente") if linhas else None


def exige_secoes_completas(designacao: dict[str, Any], investigacao: dict[str, Any]) -> bool:
    """As seções 5 a 10 na faixa A ou quando a Presidência pediu."""
    return designacao.get("faixa") == "A" or bool(investigacao.get("secoes_completas_pedidas_em"))


def _opcoes_das_secoes() -> list[dict[str, Any]]:
    return [
        {
            "numero": secao.numero,
            "titulo": secao.titulo,
            "campos": [
                {"rotulo": c.rotulo, "grupo": c.grupo or None, "opcoes": list(c.opcoes)}
                for c in secao.campos
                if c.opcoes
            ],
        }
        for secao in _secoes_da_tabela().values()
    ]


def investigacao_para_a_tela(supabase, caso_id: str, designacao: dict[str, Any]) -> dict[str, Any]:
    """O que a tela de quem investiga mostra além do caso: o roteiro (ou
    nada), as perguntas de esclarecimento da triagem, o retorno gravado, o
    tipo vigente e as opções da tabela do Notivisa."""
    investigacao = linha_da_investigacao(supabase, caso_id)
    linhas = _triagens_do_caso(supabase, caso_id)
    vigente = triagem._vigente(linhas) or {}
    sugestao = triagem._sugestao(linhas) or {}
    perguntas = vigente.get("perguntas_de_esclarecimento") or sugestao.get("perguntas_de_esclarecimento") or []
    return {
        "roteiro": investigacao.get("roteiro"),
        "perguntas_de_esclarecimento": perguntas,
        "retorno": investigacao.get("retorno") or {},
        "notivisa": {
            "tipo": vigente.get("notivisa_tipo"),
            "sublista": vigente.get("notivisa_sublista") or {},
            "destino": vigente.get("destino"),
        },
        "exige_secoes_completas": exige_secoes_completas(designacao, investigacao),
        "concluida_em": investigacao.get("concluida_em"),
        "devolucao": (
            {"em": investigacao["devolvida_em"], "motivo": investigacao.get("motivo_da_devolucao")}
            if investigacao.get("devolvida_em")
            else None
        ),
        "opcoes": {
            "tipos": triagem.tipos_do_notivisa(),
            "blocos": {
                nome: [{"pergunta": c.pergunta, "opcoes": list(c.opcoes), "quando": c.quando} for c in campos]
                for nome, campos in BLOCOS_DO_TIPO.items()
            },
            "secoes": _opcoes_das_secoes(),
        },
    }


def salvar_o_retorno(supabase, caso_id: str, bruto: Any, agora: datetime) -> dict[str, Any]:
    """Grava o rascunho do retorno. Depois da conclusão, nada muda."""
    if linha_da_investigacao(supabase, caso_id).get("concluida_em"):
        raise InvestigacaoJaConcluidaError(caso_id)
    retorno = limpar_retorno(bruto)
    _gravar_investigacao(supabase, caso_id, {"retorno": retorno}, agora)
    return retorno


def _corrigir_o_tipo(supabase, linhas: list[dict[str, Any]], tipo_nome: str, sublista: dict) -> None:
    """O tipo e a sublista corrigidos passam à triagem confirmada."""
    decisao = triagem._decisao(linhas)
    if decisao is None:
        raise ConclusaoRecusadaError(
            "A triagem do caso ainda não foi confirmada: a Presidência confirma antes de o tipo mudar."
        )
    if decisao.get("notivisa_tipo") == tipo_nome and (decisao.get("notivisa_sublista") or {}) == sublista:
        return
    supabase.table("nsp_triagens").update({"notivisa_tipo": tipo_nome, "notivisa_sublista": sublista}).eq(
        "id", decisao["id"]
    ).execute()


@dataclass
class ConclusaoPreparada:
    """O retorno que passou no mínimo, pronto para a revisão e a gravação."""

    retorno: dict[str, Any]
    linhas: list[dict[str, Any]]
    vai_ao_notivisa: bool
    investigacao: dict[str, Any]


def preparar_a_conclusao(supabase, caso_id: str, bruto: Any, *, designacao: dict[str, Any]) -> ConclusaoPreparada:
    """Confere o retorno enviado para concluir. Recusa, sem gravar nada, o
    retorno que não traz o mínimo, ou as seções 5 a 10 quando exigidas."""
    investigacao = linha_da_investigacao(supabase, caso_id)
    if investigacao.get("concluida_em"):
        raise InvestigacaoJaConcluidaError(caso_id)
    retorno = limpar_retorno(bruto)
    linhas = _triagens_do_caso(supabase, caso_id)
    vigente = triagem._vigente(linhas) or {}
    vai_ao_notivisa = vigente.get("destino") in (triagem_do_agente.DESTINO_NOTIVISA, None)
    if vai_ao_notivisa and "tipo" not in retorno and vigente.get("notivisa_tipo"):
        # Sem tipo no retorno, quem investiga confirmou o da triagem.
        retorno["tipo"], retorno["sublista"] = vigente["notivisa_tipo"], vigente.get("notivisa_sublista") or {}
    exige = exige_secoes_completas(designacao, investigacao)
    faltas = faltas_do_retorno(
        retorno,
        envolveu_paciente=_envolveu_paciente(supabase, caso_id),
        vai_ao_notivisa=vai_ao_notivisa,
        exige_secoes=exige,
    )
    if faltas:
        raise ConclusaoRecusadaError(f"Complete antes de concluir: {', '.join(faltas)}.")
    return ConclusaoPreparada(retorno, linhas, vai_ao_notivisa, investigacao)


def aviso_ja_lido(preparada: ConclusaoPreparada) -> dict[str, Any] | None:
    """O aviso de insuficiente que quem investiga acabou de ler, quando o
    retorno é o mesmo que o agente revisou; None para revisar de novo."""
    revisao = preparada.investigacao.get("revisao") or {}
    if revisao.get("veredito") == INSUFICIENTE and preparada.investigacao.get("retorno") == preparada.retorno:
        return revisao
    return None


def _colunas_da_revisao(revisao: dict[str, Any]) -> dict[str, Any]:
    return {
        "revisao": {"veredito": revisao["veredito"], "motivos": list(revisao.get("motivos") or [])},
        "revisao_em": revisao.get("em"),
        "revisao_modelo": revisao.get("modelo"),
        "revisao_prompt_versao": revisao.get("prompt_versao"),
    }


def guardar_o_aviso(supabase, caso_id: str, retorno: dict[str, Any], revisao: dict[str, Any], agora: datetime) -> None:
    """O aviso de insuficiente fica gravado com o retorno que o agente leu,
    sem concluir."""
    _gravar_investigacao(supabase, caso_id, {"retorno": retorno, **_colunas_da_revisao(revisao)}, agora)


def gravar_a_conclusao(
    supabase,
    caso_id: str,
    preparada: ConclusaoPreparada,
    *,
    revisao: dict[str, Any],
    apos_aviso: bool,
    designacao: dict[str, Any],
    autor_id: str,
    agora: datetime,
) -> dict[str, Any]:
    """Conclui a investigação com o retorno conferido e a revisão do agente."""
    retorno = preparada.retorno
    if preparada.vai_ao_notivisa and retorno.get("tipo"):
        _corrigir_o_tipo(supabase, preparada.linhas, retorno["tipo"], retorno.get("sublista") or {})
    _gravar_investigacao(
        supabase,
        caso_id,
        {
            "retorno": retorno,
            "concluida_em": agora.isoformat(),
            "concluida_por": autor_id,
            "concluida_apos_aviso": apos_aviso,
            **_colunas_da_revisao(revisao),
        },
        agora,
    )
    supabase.table("nsp_designacoes").update({"concluida_em": agora.isoformat()}).eq("id", designacao["id"]).execute()
    volta_a_ficha = designacao.get("faixa") == "A"
    if volta_a_ficha:
        # O caso já notificado volta à fila para o complemento; o que ainda
        # não foi notificado já está nela, e a Ficha lê as seções daqui.
        supabase.table(NOTIFICACOES_EXTERNAS).update({"complemento_pendente": True}).eq("notificacao_id", caso_id).eq(
            "sistema", "notivisa"
        ).eq("estado", "enviada").execute()
    return {
        "concluida": True,
        "concluida_em": agora.isoformat(),
        "volta_a_ficha": volta_a_ficha,
        "revisao": {"veredito": revisao["veredito"], "motivos": list(revisao.get("motivos") or [])},
    }


def devolver_a_investigacao(
    supabase, caso_id: str, motivo: Any, *, designacao: dict[str, Any], autor_id: str, agora: datetime
) -> dict[str, Any]:
    """A Presidência devolve a investigação concluída, uma vez só e com
    motivo: quem investiga volta a editar e conclui de novo."""
    motivo = _texto(motivo, TAMANHO_DO_TEXTO, "o motivo da devolução")
    if not motivo:
        raise RetornoInvalidoError("Diga o motivo da devolução.")
    investigacao = linha_da_investigacao(supabase, caso_id)
    if not investigacao.get("concluida_em"):
        raise DevolucaoRecusadaError("A investigação ainda não foi concluída.")
    # Uma vez só: a trava é o próprio update, que não acha linha já devolvida.
    devolvidas = (
        supabase.table(TABELA)
        .update(
            {
                "concluida_em": None,
                "concluida_por": None,
                "concluida_apos_aviso": False,
                "devolvida_em": agora.isoformat(),
                "devolvida_por": autor_id,
                "motivo_da_devolucao": motivo,
                "atualizado_em": agora.isoformat(),
            }
        )
        .eq("notificacao_id", caso_id)
        .is_("devolvida_em", "null")
        .execute()
        .data
    ) or []
    if not devolvidas:
        raise DevolucaoRecusadaError("Esta investigação já foi devolvida uma vez.")
    supabase.table("nsp_designacoes").update({"concluida_em": None}).eq("id", designacao["id"]).execute()
    return {"devolvida_em": agora.isoformat(), "motivo": motivo}


def situacao_para_a_presidencia(supabase, caso_id: str) -> dict[str, Any]:
    """O que a Presidência vê da investigação no quadro Quem investiga: a
    conclusão, a marca de "concluída depois de aviso" com os motivos e se
    ainda dá para devolver."""
    investigacao = linha_da_investigacao(supabase, caso_id)
    concluida = bool(investigacao.get("concluida_em"))
    apos_aviso = concluida and bool(investigacao.get("concluida_apos_aviso"))
    revisao = investigacao.get("revisao") or {}
    return {
        "concluida_em": investigacao.get("concluida_em"),
        "veredito_da_revisao": revisao.get("veredito") if concluida else None,
        "concluida_apos_aviso": apos_aviso,
        "motivos_do_aviso": list(revisao.get("motivos") or []) if apos_aviso else [],
        "devolvida_em": investigacao.get("devolvida_em"),
        "motivo_da_devolucao": investigacao.get("motivo_da_devolucao"),
        "pode_devolver": concluida and not investigacao.get("devolvida_em"),
    }


def pedir_as_secoes_completas(
    supabase, caso_id: str, *, designacao: dict[str, Any], autor_id: str, agora: datetime
) -> dict[str, Any]:
    """A Presidência pede as seções 5 a 10 num caso fora da faixa A."""
    investigacao = linha_da_investigacao(supabase, caso_id)
    if investigacao.get("concluida_em"):
        raise InvestigacaoJaConcluidaError(caso_id)
    if not investigacao.get("secoes_completas_pedidas_em"):
        _gravar_investigacao(
            supabase,
            caso_id,
            {"secoes_completas_pedidas_em": agora.isoformat(), "secoes_completas_pedidas_por": autor_id},
            agora,
        )
    return {"exige_secoes_completas": True, "faixa": designacao.get("faixa")}


def retorno_concluido(supabase, caso_id: str) -> dict[str, Any]:
    """O retorno da investigação concluída, para a Ficha; vazio antes."""
    investigacao = linha_da_investigacao(supabase, caso_id)
    return (investigacao.get("retorno") or {}) if investigacao.get("concluida_em") else {}


# ═══════════════════════════════════════════════════════════════════════════
# O roteiro do agente
# ═══════════════════════════════════════════════════════════════════════════


def roteiro_em_formato(saida: Any) -> dict[str, list[str]] | None:
    """As quatro listas, de 1 a 6 frases, aparadas e sem travessão; None
    quando a resposta foge do formato."""
    if not isinstance(saida, dict):
        return None
    roteiro: dict[str, list[str]] = {}
    for lista in LISTAS_DO_ROTEIRO:
        itens = saida.get(lista)
        if not isinstance(itens, list) or not itens:
            return None
        if any(not isinstance(item, str) or not item.strip() for item in itens):
            return None
        roteiro[lista] = [sanitizar_travessao(item).strip()[:TAMANHO_DO_ITEM] for item in itens[:MAXIMO_DE_ITENS]]
    return roteiro


def _caso_para_o_roteiro(supabase, caso_id: str) -> str | None:
    linhas = (
        supabase.table("nsp_notificacoes")
        .select(
            "id, relato, leito_ou_atendimento, setor_id, data_ocorrencia, turno, chegou_ao_paciente, "
            "grave_ou_morte, percebido_ou_reclamacao, notificante_nome, notificante_contato"
        )
        .eq("id", caso_id)
        .limit(1)
        .execute()
        .data
    ) or []
    if not linhas:
        return None
    linha = linhas[0]
    setores = (
        supabase.table("setores").select("nome").eq("id", linha.get("setor_id")).limit(1).execute().data
        if linha.get("setor_id")
        else []
    ) or []
    entrada = triagem_do_agente.entrada_da_notificacao(
        linha,
        setor=setores[0]["nome"] if setores else None,
        paciente=notificacoes.paciente_do_caso(supabase, caso_id),
    )
    linhas_da_triagem = _triagens_do_caso(supabase, caso_id)
    vigente = triagem._vigente(linhas_da_triagem) or {}
    sugestao = triagem._sugestao(linhas_da_triagem) or {}
    perguntas = vigente.get("perguntas_de_esclarecimento") or sugestao.get("perguntas_de_esclarecimento") or []
    campos = {
        "faixa": vigente.get("faixa"),
        "natureza": vigente.get("natureza"),
        "grau_de_dano": vigente.get("grau_de_dano"),
        "tipo_do_notivisa": vigente.get("notivisa_tipo"),
        "incidente": vigente.get("incidente"),
        "perguntas_de_esclarecimento": "; ".join(p for p in perguntas if isinstance(p, str)),
    }
    triagem_em_texto = "\n".join(
        f"  <{campo}>{escape(str(valor or ''), quote=False)}</{campo}>" for campo, valor in campos.items()
    )
    return triagem_do_agente.montar_notificacao(entrada) + f"\n<triagem>\n{triagem_em_texto}\n</triagem>"


def _vaga_do_roteiro(supabase) -> bool:
    """Uma vaga da cota do dia do Núcleo, a mesma da triagem."""
    dados = supabase.rpc(agente_de_triagem.FUNCAO_DA_COTA, {"p_teto": agente_de_triagem.TETO_DIARIO}).execute().data
    return isinstance(dados, list) and len(dados) == 1 and dados[0].get("reservada") is True


def gerar_roteiro_da_investigacao(supabase, caso_id: str, agora: datetime) -> None:
    """Pede o roteiro ao agente e grava. Nunca levanta: sem roteiro, a
    investigação abre do mesmo jeito."""
    try:
        if not agente_de_triagem.agente_ligado():
            return
        mensagem = _caso_para_o_roteiro(supabase, caso_id)
        if mensagem is None or not _vaga_do_roteiro(supabase):
            return
        modelo = settings.nsp_agente_modelo
        try:
            saida = agente_de_texto.pedir_json(
                PROMPT_DO_ROTEIRO,
                mensagem,
                modelo=modelo,
                max_tokens=MAX_TOKENS_DO_ROTEIRO,
                tempo_limite=TEMPO_LIMITE_DO_ROTEIRO_S,
            )
        except AgenteDeTextoError as erro:
            logger.warning("[NSP] Roteiro da investigação sem resposta do agente (%s)", erro.motivo)
            return
        roteiro = roteiro_em_formato(saida)
        if roteiro is None:
            logger.warning("[NSP] Roteiro da investigação %s fora do formato", caso_id)
            return
        _gravar_investigacao(
            supabase,
            caso_id,
            {
                "roteiro": roteiro,
                "roteiro_em": agora.isoformat(),
                "roteiro_modelo": modelo,
                "roteiro_prompt_versao": agente_de_triagem.versao(PROMPT_DO_ROTEIRO),
            },
            agora,
        )
    except Exception as exc:  # noqa: BLE001 (o roteiro nunca trava a designação)
        logger.warning("[NSP] Roteiro da investigação %s falhou (%s)", caso_id, type(exc).__name__)


def agendar_roteiro_da_investigacao(tarefas, supabase, caso_id: str, agora: datetime) -> None:
    """Põe o roteiro para depois da resposta da designação."""
    tarefas.add_task(_roteiro_da_investigacao_fora_do_loop, supabase, caso_id, agora)


async def _roteiro_da_investigacao_fora_do_loop(supabase, caso_id: str, agora: datetime) -> None:
    await ai_processor.chamar_ia_fora_do_loop(gerar_roteiro_da_investigacao, supabase, caso_id, agora)


# ═══════════════════════════════════════════════════════════════════════════
# A revisão do agente na conclusão (issue #2538)
# ═══════════════════════════════════════════════════════════════════════════


def revisao_em_formato(saida: Any) -> dict[str, Any] | None:
    """O veredito e os motivos, aparados e sem travessão; None quando a
    resposta foge do formato. Insuficiente sem motivo também foge."""
    if not isinstance(saida, dict) or saida.get("veredito") not in (SUFICIENTE, INSUFICIENTE):
        return None
    motivos = saida.get("motivos") or []
    if not isinstance(motivos, list) or any(not isinstance(m, str) or not m.strip() for m in motivos):
        return None
    if saida["veredito"] == INSUFICIENTE and not motivos:
        return None
    return {
        "veredito": saida["veredito"],
        "motivos": [sanitizar_travessao(m).strip()[:TAMANHO_DO_ITEM] for m in motivos[:MAXIMO_DE_MOTIVOS]],
    }


def _sem_revisao(agora: datetime, falha: str) -> dict[str, Any]:
    return {"veredito": SEM_REVISAO, "motivos": [], "em": agora.isoformat(), "falha": falha}


def montar_a_revisao(caso: str, roteiro: dict | None, retorno: dict[str, Any], *, pacientes: list[dict]) -> str:
    """A mensagem da revisão: o caso já pseudonimizado, o roteiro e o retorno
    sem o paciente. O texto livre do retorno sai sem o nome, o leito e o
    atendimento de cada paciente dado, e pseudonimizado."""

    def _limpo(texto: str) -> str:
        for paciente in pacientes:
            texto = triagem_do_agente._sem_o_paciente(texto, paciente)
        return triagem_do_agente.pseudonimizar(texto)

    do_retorno = {
        "tipo_do_notivisa": retorno.get("tipo") or "",
        "sublista": retorno.get("sublista") or {},
        "bloco_do_tipo": retorno.get("bloco_do_tipo") or {},
        "fatores_contribuintes": _limpo(retorno.get("fatores_contribuintes") or ""),
        "acao_imediata": _limpo(retorno.get("acao_imediata") or ""),
        "secoes_5_a_10": retorno.get("secoes") or {},
    }
    em_texto = "\n".join(
        f"  <{campo}>{escape(valor if isinstance(valor, str) else json.dumps(valor, ensure_ascii=False), quote=False)}"
        f"</{campo}>"
        for campo, valor in do_retorno.items()
    )
    roteiro_em_texto = escape(json.dumps(roteiro or {}, ensure_ascii=False), quote=False)
    return f"{caso}\n<roteiro>{roteiro_em_texto}</roteiro>\n<retorno>\n{em_texto}\n</retorno>"


def revisar_a_investigacao(supabase, caso_id: str, retorno: dict[str, Any], agora: datetime) -> dict[str, Any]:
    """Pede a revisão do retorno ao agente da investigação. Nunca levanta:
    agente desligado, sem cota, com erro, tempo esgotado ou resposta fora do
    formato voltam "sem revisão", e a conclusão segue."""
    try:
        if not agente_de_triagem.agente_ligado():
            return _sem_revisao(agora, "desligado")
        caso = _caso_para_o_roteiro(supabase, caso_id)
        if caso is None:
            return _sem_revisao(agora, "erro")
        if not _vaga_do_roteiro(supabase):
            return _sem_revisao(agora, "cota")
        mensagem = montar_a_revisao(
            caso,
            linha_da_investigacao(supabase, caso_id).get("roteiro"),
            retorno,
            pacientes=[p for p in (notificacoes.paciente_do_caso(supabase, caso_id), retorno.get("paciente")) if p],
        )
        modelo = settings.nsp_agente_modelo
        try:
            saida = agente_de_texto.pedir_json(
                PROMPT_DA_REVISAO,
                mensagem,
                modelo=modelo,
                max_tokens=MAX_TOKENS_DA_REVISAO,
                tempo_limite=TEMPO_LIMITE_DA_REVISAO_S,
            )
        except AgenteDeTextoError as erro:
            logger.warning("[NSP] Revisão da investigação sem resposta do agente (%s)", erro.motivo)
            return _sem_revisao(agora, erro.motivo)
        revisao = revisao_em_formato(saida)
        if revisao is None:
            logger.warning("[NSP] Revisão da investigação %s fora do formato", caso_id)
            return _sem_revisao(agora, "formato")
        return {
            **revisao,
            "em": agora.isoformat(),
            "modelo": modelo,
            "prompt_versao": agente_de_triagem.versao(PROMPT_DA_REVISAO),
        }
    except Exception as exc:  # noqa: BLE001 (a revisão nunca trava a conclusão)
        logger.warning("[NSP] Revisão da investigação %s falhou (%s)", caso_id, type(exc).__name__)
        return _sem_revisao(agora, "erro")
