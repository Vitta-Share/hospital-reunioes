"""A trilha de notificação do QR (issue #2530, PRD #2475).

Quem notifica não conhece a classificação do Notivisa: toca num botão do dia a
dia (queda, lesão de pele, identificação, medicamento e os outros) e responde
as perguntas daquele botão, com "Não sei". Cada botão é um tipo da tabela do
formulário do Núcleo (`formulario_do_notivisa`) ou um destino externo, e as
perguntas são as da sublista do tipo, no máximo três, com o texto da tela do
Notivisa. O botão "Outro" pergunta qual dos tipos sem botão chega mais perto.

`classificar` confere as respostas contra a tabela e devolve o tipo e a
sublista que a notificação grava. Pura, sem banco.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from app.services.seguranca_do_paciente import formulario_do_notivisa as notivisa

NAO_SEI = "Não sei"
MAXIMO_DE_PERGUNTAS = 3
PERGUNTA_DO_OUTRO = "Qual destes chega mais perto do que aconteceu?"
DESTINO_EXTERNO = "Destino externo"
OUTRO = "outro"


@dataclass(frozen=True)
class Botao:
    chave: str
    rotulo: str
    tipo: str | None = None
    destino: str | None = None


BOTOES: tuple[Botao, ...] = (
    Botao("queda", "Queda", tipo="Queda do paciente"),
    Botao("lesao_de_pele", "Lesão de pele", tipo="Lesão por pressão"),
    Botao(
        "identificacao",
        "Identificação do paciente",
        tipo="Incidentes relacionados a falhas na identificação do paciente",
    ),
    Botao("medicamento", "Medicamento", destino=notivisa.MEDICAMENTO),
    Botao("infeccao", "Infecção", destino=notivisa.INFECCAO),
    Botao("transfusao", "Sangue e transfusão", destino=notivisa.TRANSFUSAO),
    Botao(
        "sonda_ou_cateter",
        "Sonda, cateter ou dreno",
        tipo="Incidentes relacionados à assistência à saúde envolvendo cateter / sonda / outros dispositivos",
    ),
    Botao("cirurgia", "Cirurgia", tipo="Incidentes relacionados a falhas em procedimentos cirúrgicos"),
    Botao("dieta", "Dieta", tipo="Incidentes relacionados a falhas na administração de dietas"),
    Botao(
        "exame",
        "Exame de laboratório",
        tipo="Incidentes relacionados a falhas ocorridas em laboratórios clínicos ou de patologia",
    ),
    Botao("acidente", "Choque, queimadura ou corte", tipo="Acidentes do paciente"),
    Botao(OUTRO, "Outro"),
)


def _tipos_sem_botao() -> tuple[str, ...]:
    com_botao = {b.tipo for b in BOTOES if b.tipo}
    return tuple(t.nome for t in notivisa.TIPOS if t.nome not in com_botao)


def _campos(botao: Botao) -> tuple[notivisa.Campo, ...]:
    if botao.chave == OUTRO:
        return (notivisa.Campo(PERGUNTA_DO_OUTRO, tuple(notivisa.Opcao(nome) for nome in _tipos_sem_botao())),)
    if botao.tipo is None:
        return ()
    return notivisa.tipo(botao.tipo).campos[:MAXIMO_DE_PERGUNTAS]


def _opcao_json(opcao: notivisa.Opcao) -> dict[str, Any]:
    return {
        "texto": opcao.texto,
        "never_event": opcao.never_event,
        "sublista": [_opcao_json(filha) for filha in opcao.sublista],
    }


def como_json() -> dict[str, Any]:
    """Os botões e as perguntas de cada um, para a tela montar a trilha."""
    return {
        "nao_sei": NAO_SEI,
        "limite_do_relato": notivisa.LIMITE_DO_RELATO,
        "botoes": [
            {
                "chave": b.chave,
                "rotulo": b.rotulo,
                "destino": notivisa.DESTINOS_EXTERNOS.get(b.destino) if b.destino else None,
                "perguntas": [
                    {
                        "pergunta": c.pergunta,
                        "obrigatoria": c.obrigatorio,
                        "opcoes": [_opcao_json(o) for o in c.opcoes],
                    }
                    for c in _campos(b)
                ],
            }
            for b in BOTOES
        ],
    }


def _caminho_valido(opcoes: tuple[notivisa.Opcao, ...], caminho: list[str]) -> bool:
    """O caminho desce da opção da pergunta às opções da sublista dela."""
    if caminho == [NAO_SEI]:
        return True
    nivel = opcoes
    for texto in caminho:
        achada = next((o for o in nivel if o.texto == texto), None)
        if achada is None:
            return False
        nivel = achada.sublista
    return bool(caminho)


def classificar(chave: str, respostas: dict[str, list[str]]) -> tuple[str | None, dict[str, Any]]:
    """O tipo do Notivisa e a sublista da notificação, do botão e das respostas.

    Levanta ValueError para botão desconhecido, pergunta que não é do botão,
    opção que não é da tabela e pergunta obrigatória sem resposta."""
    botao = next((b for b in BOTOES if b.chave == chave), None)
    if botao is None:
        raise ValueError("Escolha o que aconteceu num dos botões.")
    if botao.destino:
        return None, {DESTINO_EXTERNO: notivisa.DESTINOS_EXTERNOS[botao.destino]}
    campos = {c.pergunta: c for c in _campos(botao)}
    if set(respostas) - set(campos):
        raise ValueError("Responda só as perguntas do botão escolhido.")
    for pergunta, campo in campos.items():
        caminho = respostas.get(pergunta)
        if caminho is None:
            if campo.obrigatorio:
                raise ValueError(f"Responda: {pergunta}")
            continue
        if not _caminho_valido(campo.opcoes, caminho):
            raise ValueError(f"Escolha uma das opções de: {pergunta}")
    if botao.chave == OUTRO:
        escolhido = respostas[PERGUNTA_DO_OUTRO][0]
        return (None if escolhido == NAO_SEI else escolhido), {}
    return botao.tipo, {p: list(respostas[p]) for p in campos if p in respostas}
