"""O que o calendário de Reuniões diz a quem vê (issue #2413, PRD #2342).

A lista de Reuniões do visual novo põe cada Reunião num grupo e escolhe o
verbo da linha pelo dado do servidor, sem deduzir cor nem regra:

* `falta_minha_assinatura`: a regra da Ata a assinar do Início
  (`services/inicio/fonte_reunioes.py`): a pessoa é Signatária (Participante
  vinculada) de uma Ata em assinatura e ainda não está no Registro de Aceites
  (`reuniao_aceites`), pelo id ou pelo email. A Ata do Núcleo fica de fora:
  ela vai num envelope próprio e não grava o Registro de Aceites.
* `nivel_do_prazo` e `rotulo_do_selo`: o Nível do prazo (`nivel_do_prazo`)
  pelo estado da Ata. Assinada e aprovada fecham (1); programada está no
  prazo (2); a Ata que espera alguém tem piso 3 e, na validação ou na
  resolução de nomes, passa a vencida quando para mais de 3 dias (o marco da
  Ata parada do painel); o erro é 5.
* `facilitador_nome`: o nome de quem conduz, quando ele não está entre os
  Participantes (que já trazem o nome).
"""

from __future__ import annotations

from datetime import date, datetime, timedelta

from app.services import relogio
from app.services.nivel_do_prazo import (
    ATENCAO,
    CONCLUIDO_NIVEL,
    FUSO,
    NO_PRAZO,
    SEM_PRAZO,
    VENCIDO,
    NivelDoPrazo,
    Situacao,
    nivel_do_prazo,
)

# A Ata fechada: não espera mais ninguém e não entra como aberta.
FECHADAS = ("ASSINADA", "APROVADA", "CANCELADA", "NAO_INSTALADA", "MIGRADA")

# A Ata que espera alguém: piso 3 (Aguarda alguém), com o rótulo do estado.
_ESPERANDO = {
    "PROCESSANDO": Situacao(3, "Processando"),
    "AGUARDANDO_ARQUIVO": Situacao(3, "Aguarda o arquivo"),
    "AGUARDANDO_RESOLUCAO": Situacao(3, "Resolução de nomes"),
    "AGUARDANDO_VALIDACAO": Situacao(3, "Ata para validar"),
    "AGUARDANDO_ASSINATURA": Situacao(3, "Aguarda assinatura"),
}

# Na validação e na resolução de nomes quem conduz tem 3 dias, o marco da Ata
# parada do painel (`DIAS_DA_ATA_PARADA`); depois disso a Ata está vencida.
_COM_PRAZO_DE_QUEM_CONDUZ = ("AGUARDANDO_RESOLUCAO", "AGUARDANDO_VALIDACAO")
DIAS_ATE_A_ATA_PARAR = 3

_FECHADA = {
    "ASSINADA": NivelDoPrazo(CONCLUIDO_NIVEL, "Assinada"),
    "APROVADA": NivelDoPrazo(CONCLUIDO_NIVEL, "Aprovada"),
    "NAO_INSTALADA": NivelDoPrazo(CONCLUIDO_NIVEL, "Não instalada"),
    "MIGRADA": NivelDoPrazo(CONCLUIDO_NIVEL, "Migrada"),
    "CANCELADA": NivelDoPrazo(SEM_PRAZO, "Desmarcada"),
}


def agora() -> datetime:
    return relogio.agora()


def _dia(valor) -> date | None:
    if not valor:
        return None
    texto = str(valor)
    if len(texto) <= 10:
        return date.fromisoformat(texto)
    momento = datetime.fromisoformat(texto.replace("Z", "+00:00"))
    return momento.date() if momento.tzinfo is None else momento.astimezone(FUSO).date()


def selo_da_reuniao(reuniao: dict, instante: datetime) -> NivelDoPrazo:
    """O Nível do prazo e o rótulo do selo da Reunião, pelo estado da Ata."""
    status = reuniao.get("status_ata") or ""
    if status in _FECHADA:
        return _FECHADA[status]
    if status.startswith("ERRO"):
        return NivelDoPrazo(VENCIDO, "Erro na Ata")
    if status == "PROGRAMADA":
        return NivelDoPrazo(NO_PRAZO, "Programada")
    regra = _ESPERANDO.get(status)
    if regra is None:
        return NivelDoPrazo(SEM_PRAZO, "Sem prazo")
    prazo = None
    if status in _COM_PRAZO_DE_QUEM_CONDUZ:
        entrou = _dia(reuniao.get("updated_at"))
        prazo = entrou + timedelta(days=DIAS_ATE_A_ATA_PARAR) if entrou else None
    selo = nivel_do_prazo(prazo, regra, instante)
    # Enquanto não venceu, o selo diz o que a Ata espera, não a data.
    return NivelDoPrazo(selo.nivel, regra.rotulo_do_selo) if selo.nivel == ATENCAO else selo


def _ja_deu_ciencia(supabase, ids: list[str], me: dict) -> set[str]:
    """As Reuniões em que a pessoa já está no Registro de Aceites, pelo id ou
    pelo email normalizado (o fallback do `aceite_service`)."""
    if not ids:
        return set()
    email = (me.get("email") or "").strip().lower()
    aceites = (
        supabase.table("reuniao_aceites").select("id_reuniao, participante_id, email").in_("id_reuniao", ids).execute()
    )
    return {
        linha["id_reuniao"]
        for linha in aceites.data or []
        if linha.get("participante_id") == me["id"] or (email and (linha.get("email") or "").strip().lower() == email)
    }


def _nomes(supabase, ids: set[str]) -> dict[str, str | None]:
    if not ids:
        return {}
    linhas = supabase.table("participantes").select("id, nome_completo").in_("id", sorted(ids)).execute().data or []
    return {linha["id"]: linha.get("nome_completo") for linha in linhas}


def enriquecer(supabase, reunioes: list[dict], me: dict | None, instante: datetime) -> None:
    """Grava em cada Reunião (que já tem `participantes`) o que a lista pede."""
    me_id = (me or {}).get("id")
    em_assinatura = [
        r["id_reuniao"]
        for r in reunioes
        if me_id
        and r.get("status_ata") == "AGUARDANDO_ASSINATURA"
        and not r.get("colegiado_id")
        and any(p.get("id") == me_id for p in r.get("participantes") or [])
    ]
    assinadas = _ja_deu_ciencia(supabase, em_assinatura, me) if me else set()
    a_assinar = set(em_assinatura) - assinadas

    fora_da_lista = {
        r["id_reuniao"]
        for r in reunioes
        if r.get("facilitador_id") and all(p.get("id") != r["facilitador_id"] for p in r.get("participantes") or [])
    }
    nome_de = _nomes(supabase, {r["facilitador_id"] for r in reunioes if r["id_reuniao"] in fora_da_lista})

    for r in reunioes:
        selo = selo_da_reuniao(r, instante)
        r["nivel_do_prazo"] = selo.nivel
        r["rotulo_do_selo"] = selo.rotulo
        r["falta_minha_assinatura"] = r["id_reuniao"] in a_assinar
        r["facilitador_nome"] = nome_de.get(r["facilitador_id"]) if r["id_reuniao"] in fora_da_lista else None
        # Lidas só para a conta: a resposta continua com as colunas de antes.
        r.pop("colegiado_id", None)
        r.pop("updated_at", None)
