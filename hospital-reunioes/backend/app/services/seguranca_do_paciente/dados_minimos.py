"""Os Dados mínimos da notificação (issue #2527, ADR 0119 decisões 1, 2 e 8).

A regra única do app: nenhuma outra função decide se a notificação tem os
dados mínimos. Cada campo sai em um de três estados:

- informado: o dado veio;
- "não informado": o dado não veio e quem enviou marcou que não sabia (a
  marca fica em `nao_informados` da notificação);
- ausente: o dado não veio e ninguém marcou nada.

E cada origem diz o que aceita: o QR exige informado em tudo; a Ouvidoria
aceita "não informado", nunca ausente (o ouvidor marca o que o manifestante não
informou, e nada é preenchido em silêncio); a designação só sai com o setor,
a data e o paciente informados, porque é deles que sai quem investiga.

Pura, sem banco: quem chama lê a notificação e o Paciente da notificação.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

INFORMADO = "informado"
NAO_INFORMADO = "nao_informado"
AUSENTE = "ausente"

# Os campos, na ordem em que a tela os mostra.
CAMPOS = (
    "o_que_aconteceu",
    "setor",
    "data",
    "plantao",
    "paciente",
    "ate_onde_chegou",
    "gravidade",
)

ROTULOS = {
    "o_que_aconteceu": "O que aconteceu",
    "setor": "Setor da ocorrência",
    "data": "Data",
    "plantao": "Plantão",
    "paciente": "Paciente",
    "ate_onde_chegou": "Até onde chegou",
    "gravidade": "Gravidade",
}

ORIGEM_QR = "qr"
ORIGEM_OUVIDORIA = "ouvidoria"
ORIGEM_DESIGNACAO = "designacao"

# Os campos que cada origem confere e os estados que ela aceita neles.
_REGRA_DA_ORIGEM: dict[str, tuple[tuple[str, ...], frozenset[str]]] = {
    ORIGEM_QR: (CAMPOS, frozenset({INFORMADO})),
    ORIGEM_OUVIDORIA: (CAMPOS, frozenset({INFORMADO, NAO_INFORMADO})),
    ORIGEM_DESIGNACAO: (("setor", "data", "paciente"), frozenset({INFORMADO})),
}

# Sem dano, a resposta de até onde chegou já diz a gravidade.
_SEM_DANO = ("nao", "sem_dano")


@dataclass(frozen=True)
class Avaliacao:
    estados: dict[str, str]
    aceita: bool
    # Os campos que impedem a origem de aceitar, na ordem de CAMPOS.
    faltam: list[str]


def _tem_texto(valor: Any) -> bool:
    return isinstance(valor, str) and bool(valor.strip())


def _paciente_veio(notificacao: dict, paciente: dict | None) -> bool:
    envolveu = notificacao.get("envolveu_paciente")
    if envolveu is False:
        return True
    # O formulário do QR grava o leito ou o atendimento na própria notificação.
    if _tem_texto(notificacao.get("leito_ou_atendimento")):
        return True
    if envolveu is not True:
        return False
    return any(_tem_texto((paciente or {}).get(campo)) for campo in ("nome", "leito", "atendimento"))


def _veio(campo: str, notificacao: dict, paciente: dict | None) -> bool:
    if campo == "o_que_aconteceu":
        return _tem_texto(notificacao.get("relato"))
    if campo == "setor":
        return bool(notificacao.get("setor_id"))
    if campo == "data":
        return bool(notificacao.get("data_ocorrencia"))
    if campo == "plantao":
        return bool(notificacao.get("turno"))
    if campo == "paciente":
        return _paciente_veio(notificacao, paciente)
    if campo == "ate_onde_chegou":
        return bool(notificacao.get("chegou_ao_paciente"))
    # gravidade
    return notificacao.get("grave_ou_morte") is not None or notificacao.get("chegou_ao_paciente") in _SEM_DANO


def estados(notificacao: dict, *, paciente: dict | None) -> dict[str, str]:
    """O estado de cada campo dos Dados mínimos."""
    marcas = set(notificacao.get("nao_informados") or ())
    resultado: dict[str, str] = {}
    for campo in CAMPOS:
        if _veio(campo, notificacao, paciente):
            resultado[campo] = INFORMADO
        elif campo in marcas:
            resultado[campo] = NAO_INFORMADO
        else:
            resultado[campo] = AUSENTE
    return resultado


def avaliar(notificacao: dict, origem: str, *, paciente: dict | None) -> Avaliacao:
    """Os estados dos campos e se a origem aceita o conjunto."""
    if origem not in _REGRA_DA_ORIGEM:
        raise ValueError(f"Origem desconhecida: {origem!r}")
    conferidos, aceitos = _REGRA_DA_ORIGEM[origem]
    todos = estados(notificacao, paciente=paciente)
    faltam = [campo for campo in CAMPOS if campo in conferidos and todos[campo] not in aceitos]
    return Avaliacao(estados=todos, aceita=not faltam, faltam=faltam)
