"""Os ritos do Canal de Conduta, a triagem e a caixa "O QUE FAZER AGORA"
(issue #1824; especificação, seções 5, 6, 6.1, 6.2 e 18).

Regras puras: nada aqui lê ou grava o banco. Quem age é `triagem.py`.

O prazo conta do envio do relato (`recebido_em`, no fuso de São Paulo), nunca
da triagem. A triagem é manual e oferece só Encaminhamento, Rápido e Completo:
a Rota Especial não se escolhe na triagem, o caso chega a ela pelo passo 3 ou
pelo desvio (issue #1829, `rota_especial.py`).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

FUSO = ZoneInfo("America/Sao_Paulo")

RITOS_DA_TRIAGEM = ("encaminhamento", "rapido", "completo")
ESCOPOS = ("dentro", "fora", "misto")
CATEGORIAS = {
    "A": "Conduta e relações",
    "B": "Patrimônio",
    "C": "Integridade nos negócios",
    "D": "Registros e informação",
    "E": "Segurança e conformidade",
    "F": "Não sei classificar",
}
# Para onde vai o que não é do canal (seção 4.1). O contato do DP chega com a
# tela de Configurações; até lá a orientação diz só o destino.
DESTINOS = {
    "dp": "o Departamento Pessoal",
    "ouvidoria": "a Ouvidoria",
    "nsp": "o Núcleo de Segurança do Paciente",
    "gestor": "a sua liderança ou o Departamento Pessoal",
}

DIAS_CORRIDOS = {"rapido": 20, "completo": 30, "especial": 60}
DIAS_UTEIS_DO_ENCAMINHAMENTO = 5
DIAS_DA_PRORROGACAO = 30

# Quem decide a contestação da triagem: os três votantes do Comitê.
PAPEIS_VOTANTES = ("coordenacao", "membro", "segundo_leitor")
VOTOS_PARA_DECIDIR = 2

ETAPA_DO_RITO = {"encaminhamento": "encaminhamento", "rapido": "apuracao", "completo": "apuracao"}

TRILHO = ("Triagem", "Apuração", "Voto", "Ata", "Medida", "Acompanhamento")
TRILHO_DO_ENCAMINHAMENTO = ("Triagem", "Encaminhado")
TRILHO_DA_ROTA_ESPECIAL = ("Apuração", "Parecer entregue")
_POSICAO_NO_TRILHO = {
    "triagem": 0,
    "contestada": 0,
    "encaminhamento": 0,
    "apuracao": 1,
    "voto": 2,
    "ata": 3,
    # A Medida vai do envio à Direção ao retorno aprovado (issue #1835).
    "medida": 4,
    "retorno": 4,
    "encerrado": 4,
}


def orientacao_do_encaminhamento(destino: str) -> str:
    """A resposta padrão da seção 4.1, com o destino certo."""
    return (
        "Seu relato foi lido pelo Comitê. O assunto não é tratado neste canal. "
        f"Procure {DESTINOS[destino]}. Se houver assédio, ameaça ou retaliação envolvidos, "
        "registre um novo relato contando essa parte."
    )


# ── Prazo ───────────────────────────────────────────────────────────────────


def data_do_envio(recebido_em: str | datetime) -> date:
    momento = datetime.fromisoformat(recebido_em) if isinstance(recebido_em, str) else recebido_em
    return momento.astimezone(FUSO).date()


def _somar_dias_uteis(inicio: date, dias: int, feriados: frozenset[date]) -> date:
    dia = inicio
    while dias:
        dia += timedelta(days=1)
        if dia.weekday() < 5 and dia not in feriados:
            dias -= 1
    return dia


def prazo_do_rito(
    rito: str, recebido_em: str | datetime, *, prorrogado: bool = False, feriados: frozenset[date] = frozenset()
) -> date:
    """O último dia do prazo do rito, contado do envio do relato."""
    envio = data_do_envio(recebido_em)
    if rito == "encaminhamento":
        return _somar_dias_uteis(envio, DIAS_UTEIS_DO_ENCAMINHAMENTO, feriados)
    dias = DIAS_CORRIDOS[rito] + (DIAS_DA_PRORROGACAO if prorrogado and rito == "completo" else 0)
    return envio + timedelta(days=dias)


def prazo_venceu(caso: dict[str, Any], hoje: date) -> bool:
    prazo = caso.get("prazo_em")
    return bool(prazo) and not caso.get("encerrado_em") and date.fromisoformat(str(prazo)[:10]) < hoje


# ── Triagem ─────────────────────────────────────────────────────────────────


def erro_da_triagem(escopo: str, categoria: str, rito: str, destino: str | None) -> str | None:
    """O que está errado na triagem, numa linha, ou None."""
    if escopo not in ESCOPOS:
        return "Diga se o caso é do canal: dentro, fora ou misto."
    if categoria not in CATEGORIAS:
        return "Escolha a categoria do caso."
    if rito not in RITOS_DA_TRIAGEM:
        return "Escolha o rito do caso."
    if (escopo == "fora") != (rito == "encaminhamento"):
        return "Caso fora do canal vai ao Encaminhamento, e só ele."
    if escopo == "dentro" and destino:
        return "Caso dentro do canal não tem outro destino."
    if escopo != "dentro" and destino not in DESTINOS:
        return "Diga para onde vai a parte que não é do canal."
    return None


# ── A situação do caso para quem olha ───────────────────────────────────────


@dataclass(frozen=True)
class Olhar:
    """O caso visto por uma pessoa: o papel dela e o que já fez."""

    papel: str | None
    votante: bool
    contestacao: dict[str, Any] | None = None
    ja_votou_na_contestacao: bool = False
    # A Apuração chegou ao relatório (issue #1832): quem pode enviar para voto
    # e o que ainda falta, numa linha (`relatorio.olhar_do_envio`).
    fase_do_relatorio: bool = False
    envia_para_voto: bool = False
    bloqueio_do_voto: str | None = None
    # A etapa Voto (issue #1833): se a pessoa vota no caso e se já votou na
    # rodada (`voto.olhar_do_voto`).
    vota: bool = False
    ja_votou: bool = False
    # O acompanhamento contra retaliação (issue #1839): o marco (30, 90 ou
    # 180 dias) da verificação que chegou e não foi registrada
    # (`retaliacao.pendente`).
    verificacao_pendente: int | None = None
    # A gravação do Fireflies que chegou ao depoimento que a pessoa conduz
    # (issue #2603): a tarefa de conferir os arquivos ou de anexar o áudio
    # (`depoimentos.tarefa_da_gravacao`). Na etapa Voto, a transcrição da
    # reunião do Comitê que chegou à coordenação (issue #2604,
    # `ata.tarefa_da_transcricao`).
    gravacao_chegou: str | None = None


def trilho(caso: dict[str, Any]) -> list[dict[str, str]]:
    if caso.get("rito") == "encaminhamento":
        nomes, atual = TRILHO_DO_ENCAMINHAMENTO, (1 if caso.get("encerrado_em") else 0)
    elif caso.get("rota") == "especial":
        nomes, atual = TRILHO_DA_ROTA_ESPECIAL, (1 if caso.get("encerrado_em") else 0)
    else:
        nomes, atual = TRILHO, _POSICAO_NO_TRILHO.get(caso.get("etapa") or "triagem", 0)
    encerrado = bool(caso.get("encerrado_em"))
    return [
        {
            "nome": nome,
            "estado": "concluida" if i < atual or (encerrado and i == atual) else "atual" if i == atual else "pendente",
        }
        for i, nome in enumerate(nomes)
    ]


def _caixa(frase: str, botao: str | None, como: tuple[str, str, str], acao: str | None, bloqueio: str | None = None):
    return {"frase": frase, "botao": botao, "como_fazer": list(como), "acao": acao, "bloqueio": bloqueio}


_COMO_TRIAGEM = (
    "Leia o relato original",
    "Confira cada sugestão",
    "Se faltar informação, pergunte ao denunciante",
)
_COMO_FORA = (
    "Leia o relato inteiro",
    "Se houver qualquer sinal de assédio, fraude ou retaliação, mantenha no canal",
    "Confirme a resposta sugerida",
)
_COMO_APURACAO = (
    "Use o roteiro sugerido",
    "Grave e diga o consentimento no início",
    "Siga os passos do cartão até concluir o depoimento",
)
_COMO_GRAVACAO = (
    "Abra a transcrição e o áudio no cartão do depoimento",
    'Marque "Abri os arquivos na aplicação e estão corretos"',
    "Apague os arquivos do computador e do celular",
)
_COMO_GRAVACAO_SEM_AUDIO = (
    "Baixe o áudio da gravação na plataforma de gravação",
    "Anexe o áudio no botão do cartão do depoimento",
    "Depois, apague a gravação da plataforma",
)
_COMO_RELATORIO = (
    "Confira fatos e datas",
    "Confira a versão do acusado",
    "Confira a regra do Código indicada",
)
_COMO_VOTO = (
    "Escolha o resultado",
    "Escolha a medida da Matriz",
    "Escreva sua justificativa em até três linhas",
)
_COMO_TRANSCRICAO_DA_REUNIAO = (
    "A transcrição da reunião já está na etapa Voto",
    'Com os três votos registrados, toque em "GERAR ATA"',
    "Confira a ata e envie para assinatura",
)
_COMO_ENVIO = (
    "Confira a ata assinada",
    "O Presidente só lê a conclusão e a ata",
    "A diretoria executiva registra a decisão",
)
_COMO_RETORNO = (
    "A resposta a quem relatou não cita medida nem nome",
    "A comunicação ao acusado não cita quem relatou",
    "Nada sai antes de você aprovar",
)
_COMO_ACOMPANHAMENTO = (
    "Consulte desligamento, escala, transferência e avaliação",
    "Registre a resposta com um clique, e a observação se quiser",
    "Se houver, abra novo caso de retaliação",
)
_COMO_ESPECIAL = (
    "Convide o membro eleito da CIPA indicado pelos eleitos",
    "Ouça as pessoas e delibere sem nenhum diretor",
    "Entregue o parecer fora do aplicativo e registre a entrega",
)
_COMO_CONFERIR = (
    "Leia o relato original",
    "Confira a triagem da coordenação",
    "Se discordar, conteste com o motivo em uma linha",
)
_COMO_CONTESTADA = (
    "Leia a triagem da coordenação",
    "Leia a contestação do segundo leitor",
    "Vale o que dois dos três escolherem",
)


def _precisa_conferir(caso: dict[str, Any], olhar: Olhar) -> bool:
    return (
        olhar.papel == "segundo_leitor"
        and bool(caso.get("triagem_em"))
        and not caso.get("conferida_em")
        and not caso.get("encerrado_em")
        and olhar.contestacao is None
    )


def o_que_fazer_agora(caso: dict[str, Any], olhar: Olhar) -> dict[str, Any]:
    """A caixa da tela do caso: uma frase, um botão e o "Como fazer" em três
    linhas. Botão que a pessoa não pode usar vem com o motivo em `bloqueio`."""
    etapa = caso.get("etapa") or "triagem"
    coordena = olhar.papel == "coordenacao"

    if caso.get("rota") == "especial":
        # O grupo da Rota Especial (issue #1829): só ele abre o caso.
        if caso.get("encerrado_em"):
            return _caixa(
                "Este caso da Rota Especial foi encerrado. A entrega do parecer está registrada.",
                None,
                ("Consulte a trilha do caso", "O relato selado fica guardado", "Novo assunto vira novo relato"),
                None,
            )
        return _caixa(
            "Caso da Rota Especial. Apure sem nenhum diretor e registre a quem o parecer foi entregue.",
            None,
            _COMO_ESPECIAL,
            "apurar_rota_especial",
        )
    if caso.get("encerrado_em") and caso.get("desfecho") == "concluido" and olhar.verificacao_pendente:
        return _caixa(
            "Verifique se houve mudança desfavorável para quem relatou.",
            "REGISTRAR VERIFICAÇÃO",
            _COMO_ACOMPANHAMENTO,
            "registrar_verificacao",
            None if coordena else "Só a coordenação registra a verificação.",
        )
    if caso.get("encerrado_em") and caso.get("desfecho") == "concluido":
        return _caixa(
            "Este caso foi concluído. O retorno aprovado já saiu.",
            None,
            ("Consulte a trilha do caso", "O retorno aprovado fica guardado", "Novo assunto vira novo relato"),
            None,
        )
    if caso.get("encerrado_em") and caso.get("desfecho") == "arquivado":
        # Pedido de complemento sem resposta em 15 dias (issue #1845).
        return _caixa(
            "Este caso foi arquivado por falta de elementos. Se quem relatou mandar a informação, reabra o caso.",
            None,
            (
                "Consulte as Mensagens do caso",
                "O complemento novo aparece ali",
                "Reabrir volta o caso à etapa em que estava",
            ),
            None,
        )
    if caso.get("encerrado_em"):
        return _caixa(
            "Este caso foi encerrado como Encaminhado. A orientação já foi enviada.",
            None,
            ("Consulte a trilha do caso", "A orientação enviada fica guardada", "Novo assunto vira novo relato"),
            None,
        )
    if _precisa_conferir(caso, olhar):
        return _caixa(
            "Confira a triagem da coordenação. Se discordar, conteste.",
            "CONFERIR TRIAGEM",
            _COMO_CONFERIR,
            "conferir_triagem",
        )
    if etapa == "triagem":
        return _caixa(
            "Leia o resumo. Confirme se o caso é do canal e qual o rito.",
            "CONFIRMAR TRIAGEM",
            _COMO_TRIAGEM,
            "confirmar_triagem",
            None if coordena else "Só a coordenação confirma a triagem.",
        )
    if etapa == "contestada":
        bloqueio = None
        if not olhar.votante:
            bloqueio = "Só os três membros votantes decidem a contestação."
        elif olhar.ja_votou_na_contestacao:
            bloqueio = "Você já decidiu. Falta a decisão dos outros membros."
        return _caixa(
            "A triagem foi contestada. Decida com os outros dois membros qual triagem vale.",
            "DECIDIR TRIAGEM",
            _COMO_CONTESTADA,
            "decidir_contestacao",
            bloqueio,
        )
    if etapa == "encaminhamento":
        bloqueio = None
        if not coordena:
            bloqueio = "Só a coordenação envia a orientação."
        elif not caso.get("conferida_em"):
            bloqueio = "Falta o segundo leitor conferir a triagem."
        return _caixa(
            "Este relato parece não ser do canal. Confira e envie a orientação.",
            "ENVIAR ORIENTAÇÃO",
            _COMO_FORA,
            "enviar_orientacao",
            bloqueio,
        )
    if etapa == "voto":
        bloqueio = None
        if not olhar.vota:
            bloqueio = "Só os três membros votantes votam."
        elif olhar.ja_votou:
            bloqueio = "Você já votou. Seu voto fica oculto até todos votarem."
        if bloqueio and coordena and olhar.gravacao_chegou == "gerar_ata_da_transcricao":
            # A transcrição da reunião do Comitê chegou do Fireflies (issue
            # #2604); a ata continua no clique, nunca nasce sozinha.
            return _caixa(
                "A transcrição da reunião do Comitê chegou. Gere a ata quando os votos estiverem registrados.",
                None,
                _COMO_TRANSCRICAO_DA_REUNIAO,
                "gerar_ata_da_transcricao",
            )
        return _caixa(
            "Leia o dossiê e vote. Seu voto fica oculto até todos votarem.",
            "VOTAR",
            _COMO_VOTO,
            "votar",
            bloqueio,
        )
    if etapa == "ata" and caso.get("resultado") in ("procedente", "parcialmente_procedente"):
        return _caixa(
            "A votação foi concluída, com a ata assinada pelos três votantes. Envie a Recomendação à Direção.",
            "ENVIAR À DIREÇÃO",
            _COMO_ENVIO,
            "enviar_a_direcao",
            None if coordena else "Só a coordenação envia à Direção.",
        )
    if etapa == "ata":
        # Improcedente e inconclusivo não saem do Comitê (issue #1835).
        return _caixa(
            "A votação foi concluída sem medida. O caso não vai à Direção: prepare o retorno.",
            "GERAR RETORNO",
            _COMO_RETORNO,
            "preparar_retorno",
            None if coordena else "Só a coordenação prepara o retorno.",
        )
    if etapa == "medida":
        return _caixa(
            "A Recomendação do Comitê está com a Direção. Espere a decisão sobre a medida.",
            None,
            ("A diretoria executiva registra a decisão", "O Presidente só lê", "A decisão aparece aqui"),
            None,
        )
    if etapa == "retorno":
        return _caixa(
            "A Direção registrou a decisão. Escolha a correção de processo e prepare o retorno.",
            "GERAR RETORNO",
            _COMO_RETORNO,
            "preparar_retorno",
            None if coordena else "Só a coordenação prepara o retorno.",
        )
    if olhar.fase_do_relatorio:
        return _caixa(
            "Revise o relatório de uma página antes de enviar para voto.",
            "ENVIAR PARA VOTO",
            _COMO_RELATORIO,
            "enviar_para_voto",
            olhar.bloqueio_do_voto if olhar.envia_para_voto else "Só quem apurou ou a coordenação envia para voto.",
        )
    if olhar.gravacao_chegou == "anexar_audio_da_gravacao":
        return _caixa(
            "A gravação do depoimento chegou sem o áudio, que passa de 300 MB. Anexe o áudio no cartão.",
            None,
            _COMO_GRAVACAO_SEM_AUDIO,
            "anexar_audio_da_gravacao",
        )
    if olhar.gravacao_chegou == "conferir_gravacao":
        return _caixa(
            "A gravação do depoimento chegou. Abra os arquivos no cartão e confira.",
            None,
            _COMO_GRAVACAO,
            "conferir_gravacao",
        )
    return _caixa(
        "Ouça o acusado e até duas pessoas. Sempre em dupla.",
        "ADICIONAR PESSOA A OUVIR",
        _COMO_APURACAO,
        "adicionar_pessoa",
    )


ACOES_DA_MINHA_VEZ = {
    "confirmar_triagem": "Confirmar a triagem",
    "conferir_triagem": "Conferir a triagem",
    "decidir_contestacao": "Decidir a contestação da triagem",
    "enviar_orientacao": "Enviar a orientação",
    "apurar_rota_especial": "Apurar o caso da Rota Especial",
    "enviar_a_direcao": "Enviar à Direção",
    "preparar_retorno": "Preparar o retorno",
    "registrar_verificacao": "Verificar se houve retaliação",
    "conferir_gravacao": "Abrir os arquivos do depoimento que chegou",
    "anexar_audio_da_gravacao": "Anexar o áudio do depoimento",
    "gerar_ata_da_transcricao": "Gerar a ata com a transcrição da reunião que chegou",
}


def acao_pendente(caso: dict[str, Any], olhar: Olhar) -> str | None:
    """O que depende da pessoa neste caso agora: o botão da caixa que ela pode
    usar. Botão bloqueado não é dela."""
    caixa = o_que_fazer_agora(caso, olhar)
    if caixa["acao"] in ACOES_DA_MINHA_VEZ and caixa["bloqueio"] is None:
        return ACOES_DA_MINHA_VEZ[caixa["acao"]]
    return None


def chave_de_urgencia(caso: dict[str, Any]) -> tuple[str, str]:
    """Do mais urgente ao menos urgente: o prazo que vence antes. O caso ainda
    sem rito entra pelo menor prazo possível, o do Encaminhamento, porque o
    relógio já corre desde o envio."""
    prazo = caso.get("prazo_em") or prazo_do_rito("encaminhamento", caso["recebido_em"]).isoformat()
    return (str(prazo)[:10], str(caso.get("recebido_em") or ""))


def pode_prorrogar(caso: dict[str, Any], olhar: Olhar) -> str | None:
    """None quando a pessoa pode prorrogar; senão o motivo, numa linha."""
    if caso.get("rito") != "completo":
        return "Só o rito Completo prorroga."
    if caso.get("prorrogado_em"):
        return "O prazo já foi prorrogado uma vez."
    if caso.get("encerrado_em"):
        return "O caso já foi encerrado."
    if olhar.papel != "coordenacao":
        return "Só a coordenação prorroga o prazo."
    if not caso.get("conferida_em"):
        # Antes da conferência o rito ainda pode mudar pela contestação, e o
        # banco recusa prorrogação em rito que não é o Completo.
        return "Falta o segundo leitor conferir a triagem."
    return None


def situacao(caso: dict[str, Any]) -> str:
    if caso.get("encerrado_em"):
        return "encerrado"
    if (caso.get("etapa") or "triagem") in ("triagem", "contestada"):
        return "em_triagem"
    return "em_andamento"


def votante(papel: str | None, atribuicoes: list[dict[str, Any]]) -> bool:
    return papel in PAPEIS_VOTANTES or any(
        a.get("motivo") == "suplente_convocado" and not a.get("revogada_em") for a in atribuicoes
    )


def resultado_da_contestacao(votos: list[dict[str, Any]]) -> str | None:
    """`mantida`, `acatada` ou None enquanto dois não escolheram o mesmo."""
    for escolha, resultado in (("manter", "mantida"), ("acatar", "acatada")):
        if sum(1 for v in votos if v.get("escolha") == escolha) >= VOTOS_PARA_DECIDIR:
            return resultado
    return None
