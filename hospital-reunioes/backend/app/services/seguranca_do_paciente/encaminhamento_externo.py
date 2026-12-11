"""O encaminhamento da notificação externa (issue #2533, PRD #2475).

Quando a triagem confirmada aponta um sistema de destino fora do formulário do
Núcleo, o caso sai sozinho para o setor que notifica:

- **medicamento**: a Farmácia, que notifica no VigiMed;
- **infecção**: a CCIH, que notifica no sistema próprio (Notivisa 1.0);
- **transfusão**: a Agência Transfusional. Ela é terceirizada e não tem login
  nem titular no app (Decisão do diretor, 08/12/2026): o encaminhamento fica
  com a Presidência do Núcleo, que pede o retorno por fora e dá o ok.

O e-mail vai na hora ao titular vigente do cadastro de responsáveis da
Ouvidoria (sem titular, ao gestor; sem ninguém, à Presidência). Ele só avisa e
leva o link: o ok exige login e o número da notificação no sistema de destino.

O prazo é o prazo legal da notificação externa do caso, já congelado. Sem o ok,
a cobrança sobe pela escada da Ouvidoria (ADR 0121): véspera ao titular e ao
substituto, vencimento ao titular, ao substituto e ao gestor, e dois dias úteis
depois à Diretoria Executiva. Cada degrau tem carimbo próprio, gravado por
update condicional antes do e-mail: rodar duas vezes não repete degrau.
"""

from __future__ import annotations

import hashlib
import logging
import unicodedata
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any

from app.config import settings
from app.services.feriados import carregar_feriados
from app.services.ouvidoria_notificacoes import ler_diretoria_executiva
from app.services.ouvidoria_prazos import FUSO, gatilhos_de_escalonamento
from app.services.ouvidoria_responsaveis import (
    GESTOR,
    SUBSTITUTO,
    TITULAR,
    destinatarios_nos_papeis,
    escolher_destinatario,
)
from app.services.seguranca_do_paciente import emails
from app.services.seguranca_do_paciente.notificacoes import LOTE_DE_IDS
from app.services.seguranca_do_paciente.permissao import id_do_nucleo, participacoes_vigentes
from app.utils.text_sanitizer import sanitizar_estrutura

logger = logging.getLogger(__name__)

TABELA = "nsp_encaminhamentos_externos"
PRESIDENCIA = "presidencia"

MEDICAMENTO = "medicamento"
INFECCAO = "infeccao"
TRANSFUSAO = "transfusao"
DESTINOS = (MEDICAMENTO, INFECCAO, TRANSFUSAO)

ROTULOS = {MEDICAMENTO: "Farmácia", INFECCAO: "CCIH", TRANSFUSAO: "Agência Transfusional"}
SISTEMAS = {MEDICAMENTO: "VigiMed", INFECCAO: "Notivisa 1.0", TRANSFUSAO: "hemovigilância"}

# Como o setor aparece no cadastro de responsáveis: o nome, sem acento e em
# minúsculas, contém uma destas palavras.
_PALAVRAS_DO_SETOR = {
    MEDICAMENTO: ("farmacia",),
    INFECCAO: ("ccih", "controle de infeccao", "infeccao hospitalar"),
}

MARCO_DO_SETOR = emails.MARCO_EXTERNO_DO_SETOR
MARCO_DO_NUCLEO = emails.MARCO_EXTERNO_DO_NUCLEO
MARCOS = (MARCO_DO_SETOR, MARCO_DO_NUCLEO)
MODELO = "email_nsp_aviso.html"

ENVIADO = "enviado"
OK = "ok"
ATRASADO = "atrasado"

TAMANHO_DO_NUMERO = 60

_CAMPOS = (
    "id, notificacao_id, destino, setor, destinatario_nome, destinatario_email, papel, enviado_em, prazo_em, "
    "numero_no_destino, ok_em, ok_por, vespera_avisada_em, vencimento_cobrado_em, diretoria_avisada_em"
)


class EncaminhamentoNaoEncontradoError(Exception):
    pass


class SemPermissaoError(Exception):
    pass


class NumeroInvalidoError(Exception):
    pass


class JaTemOkError(Exception):
    pass


def _sem_acento(texto: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texto) if unicodedata.category(c) != "Mn").lower()


def _instante(bruto: Any) -> datetime:
    momento = datetime.fromisoformat(str(bruto).replace("Z", "+00:00"))
    return momento if momento.tzinfo else momento.replace(tzinfo=UTC)


def link(encaminhamento_id: str) -> str:
    return f"{settings.frontend_url}/notificacao-externa/{encaminhamento_id}"


# ═══════════════════════════════════════════════════════════════════════════
# Quem recebe
# ═══════════════════════════════════════════════════════════════════════════


def _cadastro(supabase) -> list[dict]:
    """O cadastro de responsáveis, na ordem do acionamento da Ouvidoria:
    vigência mais recente primeiro, `id` como desempate."""
    linhas = (
        supabase.table("ouvidoria_setor_responsaveis")
        .select("id, setor, papel, nome, email, vigencia_inicio, vigencia_fim")
        .execute()
        .data
    ) or []
    linhas = sorted(linhas, key=lambda r: str(r.get("id") or ""))
    return sorted(linhas, key=lambda r: str(r.get("vigencia_inicio") or ""), reverse=True)


def _do_setor(cadastro: list[dict], setor: str) -> list[dict]:
    return [r for r in cadastro if r.get("setor") == setor]


@dataclass(frozen=True)
class Destino:
    setor: str
    nome: str
    email: str | None
    papel: str


def quem_recebe(supabase, destino: str, hoje: date) -> Destino:
    """O titular vigente do setor (ou o gestor). Transfusão, e o setor sem
    ninguém no cadastro, ficam com a Presidência do Núcleo."""
    rotulo = ROTULOS[destino]
    if destino == TRANSFUSAO:
        return Destino(setor=rotulo, nome="Presidência do Núcleo", email=None, papel=PRESIDENCIA)
    cadastro = _cadastro(supabase)
    palavras = _PALAVRAS_DO_SETOR[destino]
    setores = sorted(
        {r["setor"] for r in cadastro if r.get("setor") and any(p in _sem_acento(r["setor"]) for p in palavras)}
    )
    for setor in setores:
        quem = escolher_destinatario(_do_setor(cadastro, setor), hoje)
        if quem is not None:
            return Destino(setor=setor, nome=quem.nome, email=quem.email, papel=quem.papel)
    return Destino(setor=setores[0] if setores else rotulo, nome="Presidência do Núcleo", email=None, papel=PRESIDENCIA)


def _presidencia(supabase, hoje: date) -> list[str]:
    nucleo_id = id_do_nucleo(supabase)
    if not nucleo_id:
        return []
    linhas = participacoes_vigentes(supabase, nucleo_id, hoje).eq("papel", "presidencia").execute().data or []
    return [linha["participante_id"] for linha in linhas]


# ═══════════════════════════════════════════════════════════════════════════
# O e-mail
# ═══════════════════════════════════════════════════════════════════════════


def _referencia(encaminhamento_id: str, degrau: str, email: str | None = None) -> str:
    """Cabe nos 64 caracteres de `nsp_avisos.referencia`. O e-mail ao setor não
    tem `destinatario_id`: o resumo do endereço separa titular e substituto."""
    base = f"{encaminhamento_id}:{degrau}"
    if email is None:
        return base
    return f"{base}:{hashlib.sha256(email.strip().lower().encode('utf-8')).hexdigest()[:12]}"


def _gravar_os_emails_do_degrau(
    supabase,
    linha: dict,
    *,
    degrau: str,
    assunto: str,
    paragrafos: list[str],
    para_o_setor: list[tuple[str, str]],
    para_pessoas: list[str],
    agora: datetime,
    feriados: frozenset[date],
    urgente: bool,
) -> int:
    """Grava os e-mails do degrau: ao setor, pelo endereço do cadastro, e às
    pessoas do app (Presidência, Diretoria Executiva), pelo cadastro delas."""
    endereco = link(linha["id"])
    assunto, paragrafos = sanitizar_estrutura([assunto, paragrafos])
    texto = "\n\n".join(paragrafos) + f"\n\nAbra com o seu login e dê o ok: {endereco}\n"
    contexto_base = {"paragrafos": paragrafos, "link": endereco, "botao": "Abrir e dar o ok"}
    gravados = 0
    for nome, email in para_o_setor:
        (nome,) = sanitizar_estrutura([nome])
        if emails.registrar(
            supabase,
            caso_id=linha["notificacao_id"],
            marco=MARCO_DO_SETOR,
            referencia=_referencia(linha["id"], degrau, email),
            destinatario_id=None,
            assunto=assunto,
            texto=f"Olá, {nome}.\n\n{texto}",
            modelo=MODELO,
            contexto={**contexto_base, "nome": nome, "para": email},
            agora=agora,
            feriados=feriados,
            urgente=urgente,
        ):
            gravados += 1
    for pessoa_id in para_pessoas:
        if emails.registrar(
            supabase,
            caso_id=linha["notificacao_id"],
            marco=MARCO_DO_NUCLEO,
            referencia=_referencia(linha["id"], degrau),
            destinatario_id=pessoa_id,
            assunto=assunto,
            texto=texto,
            modelo=MODELO,
            contexto={**contexto_base, "nome": "Núcleo de Segurança do Paciente"},
            agora=agora,
            feriados=feriados,
            urgente=urgente,
        ):
            gravados += 1
    return gravados


def email_do_setor(registro: dict) -> str:
    """O endereço do e-mail ao setor, gravado no registro."""
    return ((registro.get("contexto") or {}).get("para") or "").strip()


def ja_tem_ok(supabase, registro: dict) -> bool:
    """O e-mail que esperou na fila não sai depois do ok."""
    encaminhamento_id = str(registro.get("referencia") or "").split(":", 1)[0]
    linhas = supabase.table(TABELA).select("id, ok_em").eq("id", encaminhamento_id).limit(1).execute().data
    return bool(linhas and linhas[0].get("ok_em"))


# ═══════════════════════════════════════════════════════════════════════════
# Criar, na confirmação da triagem
# ═══════════════════════════════════════════════════════════════════════════


def _prazo_legal(supabase, caso_id: str) -> str | None:
    linhas = (
        supabase.table("nsp_prazos_do_caso")
        .select("marco, vence_em")
        .eq("notificacao_id", caso_id)
        .eq("marco", "notificacao_externa")
        .limit(1)
        .execute()
        .data
    )
    return linhas[0]["vence_em"] if linhas else None


def criar(supabase, notificacao: dict, decisao: dict, agora: datetime) -> dict | None:
    """Cria o encaminhamento do caso com destino externo e grava o e-mail
    urgente. Um por caso: a nova tentativa da confirmação não cria outro."""
    destino = decisao.get("destino")
    if destino not in DESTINOS:
        return None
    caso_id = notificacao["id"]
    if supabase.table(TABELA).select("id").eq("notificacao_id", caso_id).limit(1).execute().data:
        return None
    hoje = agora.astimezone(FUSO).date()
    quem = quem_recebe(supabase, destino, hoje)
    linha = (
        supabase.table(TABELA)
        .insert(
            {
                "notificacao_id": caso_id,
                "destino": destino,
                "setor": quem.setor,
                "destinatario_nome": quem.nome,
                "destinatario_email": quem.email,
                "papel": quem.papel,
                "enviado_em": agora.astimezone(UTC).isoformat(),
                "prazo_em": _prazo_legal(supabase, caso_id),
            }
        )
        .execute()
        .data[0]
    )
    protocolo = notificacao.get("protocolo") or ""
    rotulo, sistema = ROTULOS[destino], SISTEMAS[destino]
    if quem.papel == PRESIDENCIA and destino == TRANSFUSAO:
        paragrafos = [
            f"A notificação {protocolo} é de transfusão e foi encaminhada à Agência Transfusional.",
            "Peça à responsável da Agência a notificação na hemovigilância e dê o ok no app com o número dela.",
        ]
    elif quem.papel == PRESIDENCIA:
        paragrafos = [
            f"A notificação {protocolo} deve ser notificada no {sistema}, mas o setor {quem.setor} está sem "
            "titular nem gestor vigente no cadastro de responsáveis.",
            "Peça a notificação ao setor e dê o ok no app com o número. Peça também à Ouvidoria o cadastro do titular.",
        ]
    else:
        paragrafos = [
            f"O Núcleo de Segurança do Paciente encaminhou a {quem.setor} a notificação {protocolo}, "
            f"para notificar no {sistema}.",
            f"Depois de notificar, abra o caso com o seu login e informe o número do {sistema}.",
        ]
    feriados = carregar_feriados(supabase)
    _gravar_os_emails_do_degrau(
        supabase,
        linha,
        degrau="envio",
        assunto=f"Notificação externa ({rotulo}): protocolo {protocolo}",
        paragrafos=paragrafos,
        para_o_setor=[(quem.nome, quem.email)] if quem.email else [],
        para_pessoas=[] if quem.email else _presidencia(supabase, hoje),
        agora=agora,
        feriados=feriados,
        urgente=True,
    )
    return linha


# ═══════════════════════════════════════════════════════════════════════════
# O ok
# ═══════════════════════════════════════════════════════════════════════════


def _linha(supabase, encaminhamento_id: str) -> dict:
    linhas = supabase.table(TABELA).select(_CAMPOS).eq("id", encaminhamento_id).limit(1).execute().data
    if not linhas:
        raise EncaminhamentoNaoEncontradoError()
    return linhas[0]


def pode_dar_o_ok(supabase, linha: dict, pessoa: dict, recursos_nsp: frozenset[str], hoje: date) -> bool:
    """A Presidência, quando o encaminhamento ficou com ela (transfusão e setor
    sem ninguém). No setor, quem recebeu o e-mail ou quem responde por ele hoje
    (titular, substituto ou gestor), pelo e-mail do login."""
    if linha["papel"] == PRESIDENCIA:
        return "triagem" in recursos_nsp
    email = (pessoa.get("email") or "").strip().lower()
    if not email:
        return False
    if email == (linha.get("destinatario_email") or "").strip().lower():
        return True
    vigentes = destinatarios_nos_papeis(
        _do_setor(_cadastro(supabase), linha["setor"]), hoje, (TITULAR, SUBSTITUTO, GESTOR)
    )
    return any(d.email.strip().lower() == email for d in vigentes)


def status(linha: dict, agora: datetime) -> str:
    if linha.get("ok_em"):
        return OK
    if linha.get("prazo_em") and _instante(linha["prazo_em"]) <= agora:
        return ATRASADO
    return ENVIADO


def apresentar(linha: dict, agora: datetime) -> dict[str, Any]:
    return {
        "id": linha["id"],
        "destino": linha["destino"],
        "rotulo": ROTULOS.get(linha["destino"], linha["destino"]),
        "sistema": SISTEMAS.get(linha["destino"], linha["destino"]),
        "setor": linha["setor"],
        "destinatario_nome": linha.get("destinatario_nome"),
        "papel": linha["papel"],
        "enviado_em": linha.get("enviado_em"),
        "prazo_em": linha.get("prazo_em"),
        "status": status(linha, agora),
        "numero": linha.get("numero_no_destino"),
        "ok_em": linha.get("ok_em"),
    }


def abrir(supabase, encaminhamento_id: str, pessoa: dict, recursos_nsp: frozenset[str], agora: datetime) -> dict:
    """O que a tela do ok mostra: o protocolo e o encaminhamento, sem o relato."""
    linha = _linha(supabase, encaminhamento_id)
    if not pode_dar_o_ok(supabase, linha, pessoa, recursos_nsp, agora.astimezone(FUSO).date()):
        raise SemPermissaoError()
    caso = (
        supabase.table("nsp_notificacoes")
        .select("id, protocolo")
        .eq("id", linha["notificacao_id"])
        .limit(1)
        .execute()
        .data
    ) or [{}]
    return {**apresentar(linha, agora), "protocolo": caso[0].get("protocolo")}


def dar_o_ok(
    supabase, encaminhamento_id: str, pessoa: dict, recursos_nsp: frozenset[str], numero: str, agora: datetime
) -> dict:
    """Grava o ok com o número do sistema de destino, uma vez só."""
    texto = " ".join((numero or "").split())
    if not texto:
        raise NumeroInvalidoError("Informe o número da notificação no sistema de destino.")
    if len(texto) > TAMANHO_DO_NUMERO:
        raise NumeroInvalidoError(f"O número tem até {TAMANHO_DO_NUMERO} caracteres.")
    linha = _linha(supabase, encaminhamento_id)
    if not pode_dar_o_ok(supabase, linha, pessoa, recursos_nsp, agora.astimezone(FUSO).date()):
        raise SemPermissaoError()
    if linha.get("ok_em"):
        raise JaTemOkError()
    gravada = (
        supabase.table(TABELA)
        .update({"numero_no_destino": texto, "ok_em": agora.astimezone(UTC).isoformat(), "ok_por": pessoa["id"]})
        .eq("id", encaminhamento_id)
        .is_("ok_em", "null")
        .execute()
        .data
    )
    if not gravada:
        raise JaTemOkError()
    return apresentar(gravada[0], agora)


def dos_casos(supabase, caso_ids: list[str], agora: datetime) -> dict[str, dict[str, Any]]:
    """O encaminhamento de cada caso, para a lista da Presidência."""
    if not caso_ids:
        return {}
    linhas: list[dict[str, Any]] = []
    for inicio in range(0, len(caso_ids), LOTE_DE_IDS):
        lote = caso_ids[inicio : inicio + LOTE_DE_IDS]
        linhas += supabase.table(TABELA).select(_CAMPOS).in_("notificacao_id", lote).execute().data or []
    return {linha["notificacao_id"]: apresentar(linha, agora) for linha in linhas}


# ═══════════════════════════════════════════════════════════════════════════
# A cobrança pela escada da Ouvidoria
# ═══════════════════════════════════════════════════════════════════════════

VESPERA = "vespera"
VENCIMENTO = "vencimento"
DIRETORIA = "diretoria"

# (degrau, carimbo, atributo do motor de prazos, papéis do setor)
_DEGRAUS = (
    (VESPERA, "vespera_avisada_em", "vespera", (TITULAR, SUBSTITUTO)),
    (VENCIMENTO, "vencimento_cobrado_em", "vencimento", (TITULAR, SUBSTITUTO, GESTOR)),
    (DIRETORIA, "diretoria_avisada_em", "mais_48h", ()),
)


def _mensagem_da_cobranca(degrau: str, linha: dict, protocolo: str) -> tuple[str, list[str]]:
    rotulo, sistema = ROTULOS[linha["destino"]], SISTEMAS[linha["destino"]]
    if degrau == VESPERA:
        return (
            f"Lembrete: notificação externa ({rotulo}) vence amanhã, protocolo {protocolo}",
            [
                f"A notificação {protocolo}, encaminhada a {linha['setor']}, vence amanhã e ainda não tem o ok.",
                f"Notifique no {sistema} e informe o número no app.",
            ],
        )
    if degrau == VENCIMENTO:
        return (
            f"Notificação externa atrasada ({rotulo}): protocolo {protocolo}",
            [
                f"O prazo da notificação {protocolo}, encaminhada a {linha['setor']}, venceu sem o ok.",
                f"Notifique no {sistema} e informe o número no app hoje.",
            ],
        )
    return (
        f"Notificação externa atrasada há dois dias úteis ({rotulo}): protocolo {protocolo}",
        [
            f"A notificação {protocolo}, encaminhada a {linha['setor']}, passou dois dias úteis do prazo sem o ok.",
            "O caso subiu à Diretoria Executiva pela escada de cobrança.",
        ],
    )


def _quem_cobrar(supabase, linha: dict, degrau: str, papeis: tuple[str, ...], hoje: date):
    """(e-mails do setor, pessoas do app) do degrau."""
    if degrau == DIRETORIA:
        diretoria = ler_diretoria_executiva(supabase)
        if diretoria is None:
            return None
        return [], [d["id"] for d in diretoria]
    if linha["papel"] != PRESIDENCIA:
        do_setor = destinatarios_nos_papeis(_do_setor(_cadastro(supabase), linha["setor"]), hoje, papeis)
        if do_setor:
            return [(d.nome, d.email) for d in do_setor], []
    return [], _presidencia(supabase, hoje)


def cobrar_os_atrasados(supabase, agora: datetime, feriados: frozenset[date] | None = None) -> int:
    """Sobe os degraus vencidos de cada encaminhamento sem ok. Devolve quantos
    degraus subiram."""
    pendentes = (
        supabase.table(TABELA).select(_CAMPOS).is_("ok_em", "null").is_("diretoria_avisada_em", "null").execute().data
    ) or []
    pendentes = [linha for linha in pendentes if linha.get("prazo_em")]
    if not pendentes:
        return 0
    if feriados is None:
        feriados = carregar_feriados(supabase)
    hoje = agora.astimezone(FUSO).date()
    subidos = 0
    for linha in pendentes:
        gatilhos = gatilhos_de_escalonamento(_instante(linha["enviado_em"]), _instante(linha["prazo_em"]), feriados)
        if gatilhos is None:
            continue
        protocolo = None
        for degrau, carimbo, atributo, papeis in _DEGRAUS:
            quando = getattr(gatilhos, atributo)
            if linha.get(carimbo) or quando is None or agora < quando:
                continue
            if degrau == VESPERA and agora >= gatilhos.vencimento:
                # A véspera avisa que o prazo está para vencer: depois dele,
                # quem fala é o vencimento.
                continue
            quem = _quem_cobrar(supabase, linha, degrau, papeis, hoje)
            if quem is None:
                logger.warning("[Notificação externa] Diretoria Executiva ilegível; o degrau espera.")
                continue
            carimbada = (
                supabase.table(TABELA)
                .update({carimbo: agora.astimezone(UTC).isoformat()})
                .eq("id", linha["id"])
                .is_(carimbo, "null")
                .is_("ok_em", "null")
                .execute()
                .data
            )
            if not carimbada:
                continue
            if protocolo is None:
                caso = (
                    supabase.table("nsp_notificacoes")
                    .select("id, protocolo")
                    .eq("id", linha["notificacao_id"])
                    .limit(1)
                    .execute()
                    .data
                ) or [{}]
                protocolo = caso[0].get("protocolo") or ""
            assunto, paragrafos = _mensagem_da_cobranca(degrau, linha, protocolo)
            para_o_setor, para_pessoas = quem
            _gravar_os_emails_do_degrau(
                supabase,
                linha,
                degrau=degrau,
                assunto=assunto,
                paragrafos=paragrafos,
                para_o_setor=para_o_setor,
                para_pessoas=para_pessoas,
                agora=agora,
                feriados=feriados,
                urgente=False,
            )
            subidos += 1
    return subidos
