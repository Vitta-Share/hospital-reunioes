"""A conferência dos Dados mínimos do Encaminhar (issue #2369, ADR 0125).

A regra única que decide se o Encaminhar da Ouvidoria envia direto, abre a
janela COMPLETAR PARA ENCAMINHAR ou fica bloqueado. Nenhuma outra parte do app
repete esta regra: a rota de Validar, o botão Enviar ao NSP e a tela leem o
resultado daqui.

Entra a manifestação (os campos que o app já tem), a leitura do agente quando
houver, os destinos e o que o ouvidor completou ou marcou como "Não informado
pelo manifestante". Sai, por campo, um de três estados: preenchido (com o
valor), não informado (com o motivo) ou faltando. Os campos comuns aos dois
destinos aparecem uma vez só. Dano e consequência nunca são campos: quem
conclui isso é a apuração.

Pura, sem banco: quem chama lê a manifestação.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Any

from app.utils.text_sanitizer import sanitizar_travessao

NUCLEO = "nucleo"
CANAL = "canal"

# A ordem em que a janela mostra os campos.
CAMPOS = ("paciente", "profissional", "data", "setor", "fato")

CAMPOS_DO_DESTINO: dict[str, tuple[str, ...]] = {
    NUCLEO: ("paciente", "data", "setor", "fato"),
    CANAL: ("profissional", "data", "setor", "fato"),
}

ROTULOS = {
    "paciente": "Paciente",
    "profissional": "Profissional citado",
    "data": "Data ou período",
    "setor": "Setor ou local",
    "fato": "Fato",
}

DICAS = {
    "paciente": "Nome e data de nascimento, ou o número do atendimento.",
    "profissional": "Nome, função, descrição ou setor e turno.",
    "data": 'Pode ser aproximado, como "noite de 12/11" ou "semana passada".',
    "setor": "Onde aconteceu: setor, andar, quarto ou leito.",
    "fato": "Descreva o fato: o que foi feito ou deixado de fazer.",
}

# O que o agente diz que o relato traz, quando a manifestação não tem o campo.
CONSTA_NO_RELATO = "Consta no relato"

LIMITE_DO_MOTIVO = 200
LIMITE_DO_TEXTO = 2000


@dataclass(frozen=True)
class CampoQueFalta:
    campo: str
    rotulo: str
    dica: str


@dataclass(frozen=True)
class Conferencia:
    preenchidos: dict[str, Any] = field(default_factory=dict)
    faltando: list[CampoQueFalta] = field(default_factory=list)
    nao_informados: dict[str, str] = field(default_factory=dict)
    # Os textos que o ouvidor escreveu na janela (data, setor, fato,
    # profissional), para o destino saber o que não veio da manifestação.
    completados: dict[str, str] = field(default_factory=dict)

    @property
    def pode_enviar(self) -> bool:
        return not self.faltando


def _texto(valor: Any) -> str | None:
    if valor is None:
        return None
    limpo = " ".join(sanitizar_travessao(str(valor)).split())
    return limpo or None


def _paciente(manifestacao: dict, completado: Any) -> dict[str, str | None] | None:
    """O paciente que a manifestação traz, somado ao que o ouvidor completou.
    Quem manifesta sobre si é o paciente (ADR 0125, decisão 6); o contato dele
    nunca entra aqui."""
    nome = _texto(manifestacao.get("paciente_nome"))
    if nome is None and manifestacao.get("manifestante_vinculo") == "paciente" and not manifestacao.get("anonimo"):
        nome = _texto(manifestacao.get("manifestante_nome"))
    paciente = {
        "nome": nome,
        "nascimento": _texto(manifestacao.get("paciente_nascimento")),
        "atendimento": None,
    }
    if isinstance(completado, dict):
        for chave in paciente:
            valor = _texto(completado.get(chave))
            if valor:
                paciente[chave] = valor
    if (paciente["nome"] and paciente["nascimento"]) or paciente["atendimento"]:
        return paciente
    return None


def _da_manifestacao(campo: str, manifestacao: dict, leitura: dict) -> str | None:
    if campo == "data":
        return _texto(manifestacao.get("data_ocorrencia")) or (CONSTA_NO_RELATO if leitura.get("data") else None)
    if campo == "setor":
        return _texto(manifestacao.get("local_informado")) or _texto(manifestacao.get("setor"))
    if campo == "fato":
        if leitura.get("fato") is False:
            return None
        return _texto(manifestacao.get("relato_integral"))
    # profissional
    return _texto(manifestacao.get("profissionais")) or (CONSTA_NO_RELATO if leitura.get("profissional") else None)


def campos_dos_destinos(destinos: Iterable[str]) -> list[str]:
    """Os campos que os destinos pedem, na ordem da janela, os comuns uma vez."""
    pedidos: set[str] = set()
    for destino in destinos:
        if destino not in CAMPOS_DO_DESTINO:
            raise ValueError(f"Destino desconhecido: {destino!r}")
        pedidos.update(CAMPOS_DO_DESTINO[destino])
    return [campo for campo in CAMPOS if campo in pedidos]


def conferir(
    manifestacao: dict,
    destinos: Iterable[str],
    *,
    leitura: dict | None = None,
    completados: dict | None = None,
    nao_informados: dict | None = None,
) -> Conferencia:
    """Confere os Dados mínimos dos destinos. Não escreve nada."""
    leitura = leitura or {}
    completados = completados or {}
    marcas = nao_informados or {}
    preenchidos: dict[str, Any] = {}
    faltando: list[CampoQueFalta] = []
    nao_informado: dict[str, str] = {}
    escritos: dict[str, str] = {}
    for campo in campos_dos_destinos(destinos):
        if campo == "paciente":
            valor = _paciente(manifestacao, completados.get("paciente"))
        else:
            valor = _texto(completados.get(campo))
            if valor:
                valor = escritos[campo] = valor[:LIMITE_DO_TEXTO]
            else:
                valor = _da_manifestacao(campo, manifestacao, leitura)
        if valor:
            preenchidos[campo] = valor
            continue
        motivo = _texto(marcas.get(campo))
        if motivo:
            nao_informado[campo] = motivo[:LIMITE_DO_MOTIVO]
            continue
        faltando.append(CampoQueFalta(campo=campo, rotulo=ROTULOS[campo], dica=DICAS[campo]))
    return Conferencia(preenchidos=preenchidos, faltando=faltando, nao_informados=nao_informado, completados=escritos)
