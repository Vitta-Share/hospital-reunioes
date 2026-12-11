"""O registro de e-mail do Núcleo, com retentativa (issue #1985, ADR 0107 decisão 8).

Todo e-mail do Núcleo nasce como linha de `nsp_avisos` antes de sair: o
registro dos avisos da Fase 1 virou o registro único do módulo. A linha guarda
o assunto, o texto, o modelo do HTML e o que o modelo precisa; o HTML é
montado na hora do envio.

- **Janela comercial:** o registro urgente sai na hora; os demais esperam a
  próxima abertura do expediente (`inicio_da_contagem`, a mesma da Ouvidoria).
- **Envio e retentativa:** pela Fila de avisos (issue #2498), com o adaptador
  `AVISOS`: a falha do provedor devolve a linha à fila com espera crescente e,
  na terceira, a linha vira falhou e o admin técnico é avisado. O Núcleo só
  monta o e-mail (`_montar`).

- **Reconferência:** o aviso do Termo e da vigência que esperou na fila só
  sai se ainda é o marco do dia da Participação (`avisos.ainda_devidos`).
"""

from __future__ import annotations

import logging
import re
from datetime import UTC, date, datetime
from typing import Any

from postgrest.exceptions import APIError

from app.dependencies import selecionar_participantes
from app.services import fila_de_avisos
from app.services.email_constants import get_logo_data_uri
from app.services.email_service import jinja_env
from app.services.ouvidoria_contato import email_utilizavel
from app.services.ouvidoria_prazos import inicio_da_contagem

logger = logging.getLogger(__name__)

TABELA = "nsp_avisos"

PENDENTE = "pendente"
ENVIANDO = "enviando"
ENVIADO = "enviado"
FALHOU = "falhou"

SEM_EMAIL = "A pessoa não tem e-mail no cadastro."
FALHA_DO_ENVIO = "O provedor de e-mail não aceitou o envio."
MARCO_MUDOU = "A Participação mudou antes do envio; aviso não enviado."
JA_RECEBIDO = "O setor já confirmou o recebimento; e-mail não enviado."
# O marco do e-mail com Recebido ao setor (issue #1996), lido aqui sem
# importar `recebimento`, que importa este módulo.
MARCO_DO_SETOR = "encaminhamento_setor"
# Os marcos da notificação externa (issue #2533), pelo mesmo motivo.
MARCO_EXTERNO_DO_SETOR = "notificacao_externa_setor"
MARCO_EXTERNO_DO_NUCLEO = "notificacao_externa_nucleo"
JA_TEM_OK = "O setor já deu o ok da notificação externa; e-mail não enviado."

# Só os modelos do Núcleo: o nome vem do banco e vira um template carregado.
_MODELO = re.compile(r"^email_nsp_[a-z_]+\.html$")

_CAMPOS = (
    "id, participacao_id, caso_id, marco, referencia, destinatario_id, situacao, tentativas, "
    "enviar_a_partir_de, urgente, assunto, texto, modelo, contexto"
)

# O adaptador da Fila de avisos para `nsp_avisos` (issue #2498).
AVISOS = fila_de_avisos.Tabela(
    nome=TABELA,
    campos=_CAMPOS,
    pendente=PENDENTE,
    enviando=ENVIANDO,
    enviado=ENVIADO,
    falhou=FALHOU,
    rotulo="E-mails NSP",
    recusa=FALHA_DO_ENVIO,
)


def _utc(momento: datetime) -> str:
    return momento.astimezone(UTC).isoformat()


def quando_enviar(agora: datetime, urgente: bool, feriados: frozenset[date]) -> datetime:
    """O urgente sai agora; o resto espera o expediente abrir."""
    return agora if urgente else inicio_da_contagem(agora, feriados)


def registrar(
    supabase,
    *,
    marco: str,
    referencia: str,
    destinatario_id: str | None,
    assunto: str,
    texto: str,
    modelo: str,
    contexto: dict[str, Any],
    agora: datetime,
    feriados: frozenset[date] = frozenset(),
    urgente: bool = False,
    participacao_id: str | None = None,
    caso_id: str | None = None,
) -> dict | None:
    """Grava o e-mail na fila, antes de qualquer envio. None quando a mesma
    linha (Participação, marco, referência, destinatário) já existe."""
    if not _MODELO.match(modelo):
        raise ValueError(f"Modelo de e-mail fora do Núcleo: {modelo}")
    try:
        return (
            supabase.table(TABELA)
            .insert(
                {
                    "participacao_id": participacao_id,
                    "caso_id": caso_id,
                    "marco": marco,
                    "referencia": referencia,
                    "destinatario_id": destinatario_id,
                    "situacao": PENDENTE,
                    "tentativas": 0,
                    "urgente": urgente,
                    "enviar_a_partir_de": _utc(quando_enviar(agora, urgente, feriados)),
                    "assunto": assunto,
                    "texto": texto,
                    "modelo": modelo,
                    "contexto": contexto,
                }
            )
            .execute()
            .data[0]
        )
    except APIError as erro:
        if getattr(erro, "code", None) != "23505":
            raise
        return None


def _email_de(supabase, pessoa_id: str) -> str:
    resposta = selecionar_participantes(supabase, "id, email", lambda q: q.eq("id", pessoa_id))
    pessoas = resposta.data or []
    return ((pessoas[0].get("email") if pessoas else None) or "").strip()


def _email_de_quem_notificou(supabase, caso_id: str | None) -> str:
    """A confirmação de recebimento vai a quem notificou, que não precisa ter
    cadastro: o endereço sai da notificação, e não fica no registro."""
    if not caso_id:
        return ""
    linhas = (
        supabase.table("nsp_notificacoes")
        .select("id, anonimo, notificante_contato")
        .eq("id", caso_id)
        .limit(1)
        .execute()
        .data
    ) or []
    if not linhas or linhas[0].get("anonimo"):
        return ""
    return email_utilizavel(linhas[0].get("notificante_contato")) or ""


def _alerta(registro: dict, erro: str) -> tuple[str, str]:
    """Sem nada do conteúdo do e-mail: só o que o admin precisa para achar a linha."""
    return (
        f"Núcleo de Segurança do Paciente: falha no envio do e-mail {registro.get('marco')}",
        (
            "O e-mail abaixo falhou nas tres tentativas e nao foi entregue:\n\n"
            f"- Registro: {registro.get('id')}\n"
            f"- Marco: {registro.get('marco')}\n"
            f"- Destinatario (cadastro): {registro.get('destinatario_id')}\n"
            f"- Ultimo erro: {erro}\n\n"
            "Confira o provedor de e-mail.\n"
        ),
    )


def _montar(supabase, registro: dict, agora: datetime) -> fila_de_avisos.Email:
    """O e-mail de um registro, na hora do envio. `NaoSaiError` quando não há a quem
    mandar: o setor já confirmou ou a pessoa não tem e-mail."""
    depois_de_aceito = None
    if registro.get("marco") == MARCO_DO_SETOR:
        # O e-mail com Recebido (issue #1996): o endereço é o do
        # responsável do setor, e o link de uso único nasce agora.
        from app.services.seguranca_do_paciente import recebimento

        email, registro, token = recebimento.com_o_link(supabase, registro, agora)
        if email is None:
            raise fila_de_avisos.NaoSaiError(JA_RECEBIDO)
        if token:
            pronto = registro

            # Só o envio aceito troca o link: o que falha deixa valer o anterior.
            def depois_de_aceito() -> None:
                recebimento.gravar_o_link(supabase, pronto, token, agora)

    elif registro.get("marco") in (MARCO_EXTERNO_DO_SETOR, MARCO_EXTERNO_DO_NUCLEO):
        # A notificação externa (issue #2533): depois do ok, a cobrança que
        # esperou na fila não sai. O setor recebe no endereço do cadastro.
        from app.services.seguranca_do_paciente import encaminhamento_externo

        if encaminhamento_externo.ja_tem_ok(supabase, registro):
            raise fila_de_avisos.NaoSaiError(JA_TEM_OK)
        if registro.get("destinatario_id"):
            email = _email_de(supabase, registro["destinatario_id"])
        else:
            email = encaminhamento_externo.email_do_setor(registro)
    elif registro.get("destinatario_id"):
        email = _email_de(supabase, registro["destinatario_id"])
    else:
        email = _email_de_quem_notificou(supabase, registro.get("caso_id"))
    if not email:
        logger.warning("[E-mails NSP] Registro %s sem e-mail no cadastro.", registro["id"])
        raise fila_de_avisos.NaoSaiError(SEM_EMAIL)
    html = jinja_env.get_template(registro["modelo"]).render(
        **(registro.get("contexto") or {}), logo_base64=get_logo_data_uri()
    )
    return fila_de_avisos.Email(email, registro["assunto"], html, registro["texto"], depois_de_aceito)


def despachar_se_puder(supabase, registro: dict | None, agora: datetime) -> str | None:
    """Entrega já, pela Fila de avisos, quando a hora do registro chegou: ENVIADO,
    FALHOU ou None (fora da hora, ou outra rodada já o levou)."""
    return fila_de_avisos.despachar_se_puder(
        supabase,
        AVISOS,
        registro,
        agora,
        montar=lambda linha: _montar(supabase, linha, agora),
        alerta=_alerta,
    )


def _so_o_que_ainda_vale(supabase, linhas: list[dict], agora: datetime) -> list[dict]:
    """O aviso do Termo e da vigência que esperou na fila reconfere a
    Participação antes de sair, como a cobrança da Ouvidoria retida pela
    janela: o que deixou de ser o marco do dia vira falhou, sem alerta."""
    from app.services.seguranca_do_paciente import avisos  # avisos importa este módulo

    dos_avisos = [
        linha for linha in linhas if linha.get("participacao_id") and linha.get("marco") in avisos.DESTINATARIOS
    ]
    if not dos_avisos:
        return linhas
    valem = avisos.ainda_devidos(supabase, (linha["participacao_id"] for linha in dos_avisos), agora)
    velhos = {
        linha["id"]
        for linha in dos_avisos
        if (linha["participacao_id"], linha["marco"], linha["referencia"]) not in valem
    }
    for registro_id in velhos:
        supabase.table(TABELA).update({"situacao": FALHOU, "erro": MARCO_MUDOU}).eq("id", registro_id).eq(
            "situacao", PENDENTE
        ).execute()
        logger.info("[E-mails NSP] Registro %s não saiu: a Participação mudou antes do envio.", registro_id)
    return [linha for linha in linhas if linha["id"] not in velhos]


def despachar_pendentes(supabase, agora: datetime) -> dict[str, int]:
    """O job de 10 em 10 minutos: entrega pela Fila de avisos o que já pode sair."""
    return fila_de_avisos.despachar_pendentes(
        supabase,
        AVISOS,
        agora,
        montar=lambda linha: _montar(supabase, linha, agora),
        alerta=_alerta,
        so_o_que_vale=lambda linhas: _so_o_que_ainda_vale(supabase, linhas, agora),
    )
