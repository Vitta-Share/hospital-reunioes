"""A sinalização da Ouvidoria ao Canal de Conduta (issue #1849, PRD #1786,
ADR 0097 decisão 14, emenda à ADR 0088).

Manifestação de paciente sobre conduta grave de um profissional continua na
Ouvidoria. O ouvidor ganha o botão "Sinalizar ao Canal de Conduta", que abre um
caso no Canal com o relato integral, na fila de triagem do Comitê e com a
origem Ouvidoria. É a segunda exceção ao sigilo do relato, por decisão do
diretor.

Desde a issue #2371 (ADR 0125, decisões 1, 3, 7 e 10) a sinalização é o
Encaminhar ao Canal: o caso leva os Dados mínimos do Canal (o profissional
citado, a data, o setor e o fato), cifrados, e o selo da manifestação vira
"Encaminhado ao Canal de Conduta".

Três regras que só valem aqui:

- O nome e o contato de quem manifestou só vão ao caso com o aceite da
  pessoa, cifrados. Sem o aceite, e sempre no caso anônimo, nem são lidos.
- A manifestação não muda de estado. Ganha o carimbo da sinalização e um
  movimento na trilha, e a resposta e o encerramento seguem o caminho de
  sempre.
- Uma manifestação vira um caso só. O índice único da migration 202 recusa o
  segundo, e a nova tentativa de uma sinalização que parou depois do caso
  termina com o que ficou, sem abrir outro.

O ouvidor não passa a ver o caso: nada do caso volta para ele, e o portão do
Comitê o recusa como recusa qualquer pessoa sem designação.
"""

from __future__ import annotations

import datetime as dt
import json
import logging

from postgrest.exceptions import APIError

from app.services.conduta import casos, cifra

logger = logging.getLogger(__name__)

_VIOLACAO_DE_UNICIDADE = "23505"

SELO = "Encaminhado ao Canal de Conduta"

OBSERVACAO = (
    f"{SELO}. O Comitê de Conduta recebeu o relato, sem o nome "
    "nem o contato de quem manifestou. A manifestação segue aberta na Ouvidoria."
)
OBSERVACAO_COM_ACEITE = (
    f"{SELO}. O Comitê de Conduta recebeu o relato, com o nome e o contato de quem "
    "manifestou, que aceitou ser procurado. A manifestação segue aberta na Ouvidoria."
)
DESCARTE = "Canal de Conduta descartado: {motivo}"

# Os Dados mínimos que o caso do Canal guarda (ADR 0125, decisão 3). O fato
# só entra quando o ouvidor o escreveu: sem isso, o fato é o relato integral,
# que o caso já tem.
_CAMPOS_DO_CANAL = ("profissional", "data", "setor")


def _texto(valor) -> str:
    return " ".join(str(valor or "").split())


def pede_aceite_de_contato(manifestacao: dict) -> bool:
    """A pergunta "aceita ser procurado pelo Comitê?" só existe quando a
    manifestação tem identificação e contato (ADR 0125, decisão 7)."""
    if manifestacao.get("anonimo") or not _texto(manifestacao.get("manifestante_nome")):
        return False
    return bool(_texto(manifestacao.get("manifestante_contato")) or _texto(manifestacao.get("manifestante_telefone")))


def _identidade(manifestacao: dict) -> dict:
    """O nome e o contato de quem manifestou, cifrados para o caso do Canal."""
    contato = [
        _texto(manifestacao.get(coluna))
        for coluna in ("manifestante_contato", "manifestante_telefone")
        if _texto(manifestacao.get(coluna))
    ]
    return {
        "relator_nome_cifrado": cifra.cifrar_texto(_texto(manifestacao.get("manifestante_nome"))),
        "relator_contato_cifrado": cifra.cifrar_texto(", ".join(contato)),
    }


def _dados_minimos(conferencia) -> dict:
    """Os Dados mínimos do Canal, cifrados num texto só (ADR 0125, decisão 4)."""
    preenchidos = {c: v for c, v in conferencia.preenchidos.items() if c in _CAMPOS_DO_CANAL}
    if conferencia.completados.get("fato"):
        preenchidos["fato"] = conferencia.completados["fato"]
    dados = {
        "preenchidos": preenchidos,
        "nao_informados": {c: v for c, v in conferencia.nao_informados.items() if c in (*_CAMPOS_DO_CANAL, "fato")},
    }
    return {"dados_minimos_cifrados": cifra.cifrar_texto(json.dumps(dados, ensure_ascii=False))}


class JaSinalizadaError(Exception):
    """A manifestação já foi sinalizada ao Canal."""


def _caso_da_manifestacao(supabase, manifestacao_id: str) -> dict | None:
    lido = supabase.table("conduta_casos").select("id").eq("manifestacao_id", manifestacao_id).limit(1).execute()
    return lido.data[0] if lido.data else None


def sinalizar(
    supabase,
    *,
    manifestacao: dict,
    autor: dict,
    agora: dt.datetime,
    conferencia=None,
    aceite_contato: bool = False,
) -> None:
    """Abre o caso no Canal e carimba a manifestação. `manifestacao` traz o id,
    o status, o relato integral e o carimbo `conduta_sinalizada_em`, e, para o
    aceite, a identificação e o contato. `conferencia` é a dos Dados mínimos
    (`ouvidoria_dados_minimos.conferir`); `aceite_contato` é o "Sim" da
    pergunta, que só vale quando a pergunta existe.

    Levanta `JaSinalizadaError` quando a manifestação já estava sinalizada, e
    `cifra.CifraIndisponivelError` sem a chave do Canal, antes de gravar."""
    if manifestacao.get("conduta_sinalizada_em"):
        raise JaSinalizadaError()
    manifestacao_id = manifestacao["id"]
    com_identidade = aceite_contato and pede_aceite_de_contato(manifestacao)
    if _caso_da_manifestacao(supabase, manifestacao_id) is None:
        extras = {}
        if conferencia is not None:
            extras |= _dados_minimos(conferencia)
        if com_identidade:
            extras |= _identidade(manifestacao)
        try:
            casos.registrar_caso(
                supabase,
                relato=manifestacao.get("relato_integral") or "",
                categoria=None,
                manifestacao_id=manifestacao_id,
                extras=extras or None,
            )
        except APIError as erro:
            # Outra sinalização gravou o caso no meio do caminho.
            if getattr(erro, "code", None) != _VIOLACAO_DE_UNICIDADE or not _caso_da_manifestacao(
                supabase, manifestacao_id
            ):
                raise
    carimbado = (
        supabase.table("ouvidoria_protocolos")
        .update({"conduta_sinalizada_em": agora.isoformat()})
        .eq("id", manifestacao_id)
        .is_("conduta_sinalizada_em", "null")
        .execute()
    )
    if not carimbado.data:
        raise JaSinalizadaError()
    _registrar_na_trilha(supabase, manifestacao, autor, OBSERVACAO_COM_ACEITE if com_identidade else OBSERVACAO)


def descartar(supabase, *, manifestacao: dict, autor: dict, motivo: str) -> None:
    """O ouvidor descarta o Canal com o motivo de uma linha (ADR 0125,
    decisão 1). Nada vai ao Canal: o descarte é a linha da trilha, e por isso
    a falha ao gravá-la sobe."""
    _gravar_movimento(supabase, manifestacao, autor, DESCARTE.format(motivo=_texto(motivo)))


def _gravar_movimento(supabase, manifestacao: dict, autor: dict, observacao: str) -> None:
    supabase.table("ouvidoria_movimentos").insert(
        {
            "manifestacao_id": manifestacao["id"],
            "estado_anterior": manifestacao.get("status"),
            "estado_novo": manifestacao.get("status"),
            "autor_id": autor.get("id"),
            "autor_nome": autor.get("nome_completo") or autor.get("id") or "Sistema",
            "observacao": observacao,
        }
    ).execute()


def _registrar_na_trilha(supabase, manifestacao: dict, autor: dict, observacao: str) -> None:
    """O fato entra na trilha da manifestação, sem transição de estado.
    Melhor esforço: a trilha não desfaz a sinalização."""
    try:
        _gravar_movimento(supabase, manifestacao, autor, observacao)
    except Exception:  # noqa: BLE001
        logger.warning("Falha ao gravar a sinalização ao Canal na trilha do caso %s", manifestacao.get("id"))
