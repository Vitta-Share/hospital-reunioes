"""A Designação da investigação pela faixa (issue #2536, PRD #2475).

Na tela da notificação, a Presidência designa quem investiga:

- **faixas C, D e E:** o app sugere o titular vigente do setor da ocorrência
  (o substituto, quando o titular está impedido), e a Presidência confirma
  ou troca por outra pessoa com login;
- **faixas A e B:** uma pessoa só, entre a Presidência, a diretora médica (a
  marca do cadastro) e o diretor técnico (o Responsável técnico). O titular do
  setor entra como colaborador, que vê a investigação e não conclui.

A **trava de impedimento** tira quem foi citado e a chefia direta dos citados:
os Líderes do Setor de lotação do citado e, quando o citado lidera o próprio
Setor, os Líderes do Setor de cima no Organograma. A designação também trava
sem setor, data e paciente (os Dados mínimos, origem designação) e sem login
de quem investiga: quem não tem login recebe o acesso antes.

O e-mail ao investigador e ao colaborador só avisa: nada do caso, só o link
para a tela, que abre com login. Vencido o prazo interno de conclusão, a
cobrança sobe pela escada, um degrau por dia útil: titular (com quem
investiga), substituto, gestor, Presidência e Diretoria Executiva.

O titular, o substituto e o gestor vêm do cadastro de Responsável do setor
da Ouvidoria; a pessoa do app é a que tem o mesmo e-mail (ADR 0099).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

from app.config import settings
from app.dependencies import foi_desligado
from app.services.feriados import carregar_feriados
from app.services.ouvidoria_prazos import FUSO
from app.services.ouvidoria_responsaveis import GESTOR, SUBSTITUTO, TITULAR, esta_vigente
from app.services.seguranca_do_paciente import dados_minimos, emails, notificacoes, triagem
from app.services.seguranca_do_paciente.diretora_medica import diretora_medica_vigente
from app.services.seguranca_do_paciente.permissao import (
    PERFIL_ACESSO_PLENO,
    id_do_nucleo,
    participacoes_vigentes,
)

logger = logging.getLogger(__name__)

TABELA = "nsp_designacoes"
FAIXAS_GRAVES = frozenset({"A", "B"})
INVESTIGADOR = "investigador"
COLABORADOR = "colaborador"

MARCO_DA_DESIGNACAO = "designacao_da_investigacao"
MARCO_DA_COBRANCA = "cobranca_da_investigacao"
MODELO = "email_nsp_aviso.html"
MARCO_DO_PRAZO = "conclusao_da_investigacao"

# A escada, um degrau por dia útil depois do vencimento.
ESCADA = (TITULAR, SUBSTITUTO, GESTOR, "presidencia", "diretoria_executiva")

_CAMPOS_DA_PESSOA = "id, nome_completo, email, ativo, setor_id, diretora_medica, responsavel_tecnico, perfil_nsp"


class DesignacaoRecusadaError(Exception):
    """A designação não pode sair: a mensagem vai à tela."""


class CasoSemDesignacaoError(Exception):
    """O caso não existe."""


@dataclass(frozen=True)
class Opcoes:
    faixa: str
    sugestao: str | None
    candidatos: tuple[str, ...]
    colaborador: str | None
    impedidos: frozenset[str]
    pessoas: dict[str, dict] = field(default_factory=dict)


# ═══════════════════════════════════════════════════════════════════════════
# As regras, sem banco
# ═══════════════════════════════════════════════════════════════════════════


def chefias_diretas(citado: str, lotacao: dict[str, str | None], lideres: dict[str, set[str]], acima: dict) -> set[str]:
    """Os Líderes do Setor de lotação do citado; se ele lidera o próprio
    Setor, os do Setor de cima."""
    setor = lotacao.get(citado)
    if not setor:
        return set()
    chefes = set(lideres.get(setor, set())) - {citado}
    if citado in lideres.get(setor, set()) and acima.get(setor):
        chefes |= set(lideres.get(acima[setor], set())) - {citado}
    return chefes


def impedidos_pelos_citados(
    citados: list[str], lotacao: dict[str, str | None], lideres: dict[str, set[str]], acima: dict
) -> frozenset[str]:
    """Quem não pode investigar: os citados e as chefias diretas deles."""
    impedidos = set(citados)
    for citado in citados:
        impedidos |= chefias_diretas(citado, lotacao, lideres, acima)
    return frozenset(impedidos)


def montar_opcoes(
    faixa: str,
    *,
    responsaveis_do_setor: dict[str, str | None],
    graves: list[str],
    impedidos: frozenset[str],
) -> Opcoes:
    """A sugestão, os candidatos e o colaborador da faixa. `responsaveis_do_setor`
    leva o id da pessoa do app de cada papel (None sem login)."""
    livres = [
        pid
        for pid in (responsaveis_do_setor.get(TITULAR), responsaveis_do_setor.get(SUBSTITUTO))
        if pid and pid not in impedidos
    ]
    if faixa in FAIXAS_GRAVES:
        candidatos = tuple(dict.fromkeys(pid for pid in graves if pid not in impedidos))
        colaborador = next((pid for pid in livres if pid not in candidatos), None)
        return Opcoes(faixa, None, candidatos, colaborador, impedidos)
    sugestao = livres[0] if livres else None
    return Opcoes(faixa, sugestao, (sugestao,) if sugestao else (), None, impedidos)


def degrau_da_escada(vencimento: datetime, agora: datetime, feriados: frozenset[date]) -> int:
    """Quantos degraus a cobrança já alcançou: 0 antes do vencimento, 1 no
    vencimento e mais um a cada dia útil, até o último."""
    if agora < vencimento:
        return 0
    dia = vencimento.astimezone(FUSO).date()
    hoje = agora.astimezone(FUSO).date()
    degrau = 1
    while dia < hoje and degrau < len(ESCADA):
        dia += timedelta(days=1)
        if dia.weekday() < 5 and dia not in feriados:
            degrau += 1
    return degrau


# ═══════════════════════════════════════════════════════════════════════════
# A leitura do banco
# ═══════════════════════════════════════════════════════════════════════════


def _normal(email: str | None) -> str:
    return (email or "").strip().lower()


def _pessoas_do_app(supabase) -> dict[str, dict]:
    linhas = supabase.table("participantes").select(_CAMPOS_DA_PESSOA).execute().data or []
    return {linha["id"]: linha for linha in linhas}


def _tem_login(pessoa: dict | None) -> bool:
    return bool(pessoa) and not foi_desligado(pessoa) and bool(_normal(pessoa.get("email")))


def _por_email(pessoas: dict[str, dict]) -> dict[str, str]:
    return {_normal(p.get("email")): pid for pid, p in pessoas.items() if _tem_login(p)}


def _cadastro_do_setor(supabase, setor_id: str | None, dia: date) -> dict[str, list[dict]]:
    """As linhas vigentes do cadastro de Responsável do setor, por papel."""
    if not setor_id:
        return {}
    setores = supabase.table("setores").select("id, nome").eq("id", setor_id).limit(1).execute().data or []
    if not setores:
        return {}
    linhas = (
        supabase.table("ouvidoria_setor_responsaveis")
        .select("id, setor, papel, nome, email, vigencia_inicio, vigencia_fim")
        .eq("setor", setores[0]["nome"])
        .execute()
        .data
    ) or []
    por_papel: dict[str, list[dict]] = {}
    for linha in sorted(linhas, key=lambda r: str(r.get("vigencia_inicio") or ""), reverse=True):
        if esta_vigente(linha, dia):
            por_papel.setdefault(linha.get("papel"), []).append(linha)
    return por_papel


def _ids_do_papel(cadastro: dict[str, list[dict]], papel: str, por_email: dict[str, str]) -> list[str]:
    return [por_email[_normal(r.get("email"))] for r in cadastro.get(papel, []) if _normal(r.get("email")) in por_email]


def _presidencia(supabase, dia: date) -> list[str]:
    nucleo = id_do_nucleo(supabase)
    if not nucleo:
        return []
    linhas = participacoes_vigentes(supabase, nucleo, dia).eq("papel", "presidencia").execute().data or []
    return [linha["participante_id"] for linha in linhas]


def _organograma_da_trava(supabase) -> tuple[dict[str, set[str]], dict[str, str | None]]:
    lideres: dict[str, set[str]] = {}
    for linha in supabase.table("setor_lideres").select("setor_id, participante_id").execute().data or []:
        lideres.setdefault(linha["setor_id"], set()).add(linha["participante_id"])
    acima = {
        linha["id"]: linha.get("responde_a_id")
        for linha in supabase.table("setores").select("id, responde_a_id").execute().data or []
    }
    return lideres, acima


def _notificacao_da_designacao(supabase, caso_id: str) -> dict[str, Any] | None:
    linhas = (
        supabase.table("nsp_notificacoes")
        .select("id, protocolo, setor_id, data_ocorrencia, turno, relato, envolveu_paciente, nao_informados")
        .eq("id", caso_id)
        .limit(1)
        .execute()
        .data
    ) or []
    return linhas[0] if linhas else None


@dataclass(frozen=True)
class _Quadro:
    notificacao: dict
    opcoes: Opcoes
    pessoas: dict[str, dict]


def _quadro_da_designacao(supabase, caso_id: str, citados: list[str], dia: date) -> _Quadro:
    notificacao = _notificacao_da_designacao(supabase, caso_id)
    if notificacao is None:
        raise CasoSemDesignacaoError(caso_id)
    faixa = triagem.faixas_vigentes(supabase, [caso_id]).get(caso_id)
    if not faixa:
        raise DesignacaoRecusadaError("Faça a triagem do caso antes de designar quem investiga.")
    pessoas = _pessoas_do_app(supabase)
    por_email = _por_email(pessoas)
    cadastro = _cadastro_do_setor(supabase, notificacao.get("setor_id"), dia)
    do_setor = {papel: next(iter(_ids_do_papel(cadastro, papel, por_email)), None) for papel in (TITULAR, SUBSTITUTO)}
    diretora = diretora_medica_vigente(supabase)
    graves = [
        *_presidencia(supabase, dia),
        *([diretora["id"]] if diretora else []),
        *[pid for pid, p in pessoas.items() if p.get("responsavel_tecnico") and _tem_login(p)],
    ]
    lideres, acima = _organograma_da_trava(supabase)
    lotacao = {pid: p.get("setor_id") for pid, p in pessoas.items()}
    impedidos = impedidos_pelos_citados(citados, lotacao, lideres, acima)
    opcoes = montar_opcoes(faixa, responsaveis_do_setor=do_setor, graves=graves, impedidos=impedidos)
    return _Quadro(notificacao, opcoes, pessoas)


def _apresentar_pessoa(pessoas: dict[str, dict], pid: str | None) -> dict | None:
    if not pid or pid not in pessoas:
        return None
    return {"id": pid, "nome": pessoas[pid].get("nome_completo") or ""}


def opcoes_do_caso(supabase, caso_id: str, citados: list[str], dia: date) -> dict[str, Any]:
    """O que a tela da designação mostra: a faixa, a sugestão, os candidatos,
    o colaborador, os impedidos e o que falta dos Dados mínimos. Os citados
    da designação vigente seguem citados, como no POST da troca."""
    atual = vigente(supabase, caso_id)
    citados = list(dict.fromkeys([*((atual or {}).get("citados") or []), *citados]))
    quadro = _quadro_da_designacao(supabase, caso_id, citados, dia)
    paciente = notificacoes.paciente_do_caso(supabase, caso_id)
    avaliacao = dados_minimos.avaliar(quadro.notificacao, dados_minimos.ORIGEM_DESIGNACAO, paciente=paciente)
    opcoes = quadro.opcoes
    return {
        "faixa": opcoes.faixa,
        "sugestao": _apresentar_pessoa(quadro.pessoas, opcoes.sugestao),
        "candidatos": [_apresentar_pessoa(quadro.pessoas, pid) for pid in opcoes.candidatos],
        "so_os_candidatos": opcoes.faixa in FAIXAS_GRAVES,
        "colaborador": _apresentar_pessoa(quadro.pessoas, opcoes.colaborador),
        "impedidos": sorted(opcoes.impedidos),
        "faltam": [dados_minimos.ROTULOS[campo] for campo in avaliacao.faltam],
        "pessoas": sorted(
            (
                {"id": pid, "nome": p.get("nome_completo") or ""}
                for pid, p in quadro.pessoas.items()
                if _tem_login(p) and pid not in opcoes.impedidos
            ),
            key=lambda p: p["nome"].casefold(),
        ),
        "designacao": vigente(supabase, caso_id),
    }


# ═══════════════════════════════════════════════════════════════════════════
# Designar
# ═══════════════════════════════════════════════════════════════════════════


def vigente(supabase, caso_id: str) -> dict[str, Any] | None:
    linhas = (
        supabase.table(TABELA)
        .select("id, notificacao_id, investigador_id, colaborador_id, faixa, citados, concluida_em, degrau_cobrado")
        .eq("notificacao_id", caso_id)
        .is_("substituida_em", "null")
        .limit(1)
        .execute()
        .data
    ) or []
    return linhas[0] if linhas else None


def link_da_investigacao(caso_id: str) -> str:
    return f"{settings.frontend_url}/investigacoes/{caso_id}"


def mensagem_da_designacao(nome: str, papel: str, caso_id: str) -> tuple[str, str, dict]:
    """(assunto, texto, contexto) do aviso: sem protocolo, relato, paciente
    nem dado clínico. Só o link, que abre com login."""
    link = link_da_investigacao(caso_id)
    assunto = "Você tem uma investigação do Núcleo de Segurança do Paciente"
    acao = "investigar" if papel == INVESTIGADOR else "colaborar na investigação de"
    paragrafos = [
        f"A Presidência do Núcleo designou você para {acao} um caso.",
        "Entre no app com o seu login para abrir a investigação. O caso não vem por e-mail.",
    ]
    texto = f"Olá, {nome}.\n\n" + "\n\n".join(paragrafos) + f"\n\nInvestigação: {link}\n"
    return assunto, texto, {"nome": nome, "paragrafos": paragrafos, "link": link, "botao": "Abrir a investigação"}


def designar(
    supabase, caso_id: str, *, investigador_id: str, citados: list[str], autor_id: str, agora: datetime
) -> dict[str, Any]:
    """Grava a designação e o aviso. Recusa, sem gravar nada, o caso sem os
    Dados mínimos, o impedido, quem não tem login e, nas faixas A e B, quem
    não é um dos três."""
    dia = agora.astimezone(FUSO).date()
    # Na troca, quem a designação vigente marcou como citado segue citado: a
    # tela não relê os citados, e a trava não pode cair por isso.
    anterior = vigente(supabase, caso_id)
    citados = list(dict.fromkeys([*((anterior or {}).get("citados") or []), *citados]))
    quadro = _quadro_da_designacao(supabase, caso_id, citados, dia)
    paciente = notificacoes.paciente_do_caso(supabase, caso_id)
    avaliacao = dados_minimos.avaliar(quadro.notificacao, dados_minimos.ORIGEM_DESIGNACAO, paciente=paciente)
    if not avaliacao.aceita:
        faltam = ", ".join(dados_minimos.ROTULOS[campo] for campo in avaliacao.faltam)
        raise DesignacaoRecusadaError(f"Complete antes de designar: {faltam}.")
    opcoes = quadro.opcoes
    if investigador_id in citados:
        raise DesignacaoRecusadaError("Quem foi citado na notificação não investiga o caso.")
    if investigador_id in opcoes.impedidos:
        raise DesignacaoRecusadaError("A chefia direta de quem foi citado não investiga o caso.")
    if not _tem_login(quadro.pessoas.get(investigador_id)):
        raise DesignacaoRecusadaError("A pessoa não tem login no app: dê o acesso antes de designar.")
    if opcoes.faixa in FAIXAS_GRAVES and investigador_id not in opcoes.candidatos:
        raise DesignacaoRecusadaError(
            "Nas faixas A e B quem investiga é a Presidência, a diretora médica ou o diretor técnico."
        )
    colaborador = opcoes.colaborador if opcoes.colaborador != investigador_id else None

    # O índice de uma vigente por caso obriga a carimbar a anterior antes do
    # insert; se o insert falhar, a anterior volta a valer, para o caso não
    # ficar sem quem investiga.
    if anterior:
        supabase.table(TABELA).update({"substituida_em": agora.isoformat()}).eq("id", anterior["id"]).execute()
    try:
        linha = (
            supabase.table(TABELA)
            .insert(
                {
                    "notificacao_id": caso_id,
                    "investigador_id": investigador_id,
                    "colaborador_id": colaborador,
                    "faixa": opcoes.faixa,
                    "citados": citados,
                    "autor_id": autor_id,
                }
            )
            .execute()
            .data[0]
        )
    except Exception:
        if anterior:
            supabase.table(TABELA).update({"substituida_em": None}).eq("id", anterior["id"]).execute()
        raise
    feriados = carregar_feriados(supabase)
    for pid, papel in ((investigador_id, INVESTIGADOR), (colaborador, COLABORADOR)):
        if not pid:
            continue
        assunto, texto, contexto = mensagem_da_designacao(
            quadro.pessoas[pid].get("nome_completo") or "", papel, caso_id
        )
        emails.registrar(
            supabase,
            caso_id=caso_id,
            marco=MARCO_DA_DESIGNACAO,
            referencia=linha["id"],
            destinatario_id=pid,
            assunto=assunto,
            texto=texto,
            modelo=MODELO,
            contexto=contexto,
            agora=agora,
            feriados=feriados,
            urgente=opcoes.faixa in FAIXAS_GRAVES,
        )
    return linha


def papel_na_investigacao(designacao: dict | None, participante_id: str | None) -> str | None:
    """Investigador, colaborador ou None: só esses dois abrem a investigação."""
    if not designacao or not participante_id:
        return None
    if designacao.get("investigador_id") == participante_id:
        return INVESTIGADOR
    if designacao.get("colaborador_id") == participante_id:
        return COLABORADOR
    return None


# ═══════════════════════════════════════════════════════════════════════════
# A escada de cobrança
# ═══════════════════════════════════════════════════════════════════════════


def _quem_cobrar_no_degrau(supabase, degrau: int, designacao: dict, notificacao: dict, dia: date) -> list[str]:
    papel = ESCADA[degrau - 1]
    pessoas = _pessoas_do_app(supabase)
    if papel == "presidencia":
        return _presidencia(supabase, dia)
    if papel == "diretoria_executiva":
        return [pid for pid, p in pessoas.items() if p.get("perfil_nsp") == PERFIL_ACESSO_PLENO and _tem_login(p)]
    cadastro = _cadastro_do_setor(supabase, notificacao.get("setor_id"), dia)
    ids = _ids_do_papel(cadastro, papel, _por_email(pessoas))
    if papel == TITULAR:
        ids = [designacao["investigador_id"], *ids]
    return list(dict.fromkeys(ids))


def mensagem_da_cobranca(nome: str, caso_id: str) -> tuple[str, str, dict]:
    link = link_da_investigacao(caso_id)
    assunto = "Investigação do Núcleo de Segurança do Paciente com prazo vencido"
    paragrafos = [
        "Uma investigação do Núcleo passou do prazo interno de conclusão.",
        "Entre no app com o seu login para ver o caso e cobrar quem investiga.",
    ]
    texto = f"Olá, {nome}.\n\n" + "\n\n".join(paragrafos) + f"\n\nInvestigação: {link}\n"
    return assunto, texto, {"nome": nome, "paragrafos": paragrafos, "link": link, "botao": "Abrir a investigação"}


def cobrar_investigacoes_vencidas(supabase, agora: datetime) -> int:
    """Registra os degraus da escada que o relógio já alcançou e ainda não
    saíram. Devolve quantos avisos entraram na fila."""
    abertas = [
        linha
        for linha in (
            supabase.table(TABELA)
            .select("id, notificacao_id, investigador_id, colaborador_id, degrau_cobrado, concluida_em")
            .is_("substituida_em", "null")
            .execute()
            .data
            or []
        )
        if not linha.get("concluida_em") and (linha.get("degrau_cobrado") or 0) < len(ESCADA)
    ]
    if not abertas:
        return 0
    prazos = {
        linha["notificacao_id"]: linha["vence_em"]
        for linha in (
            supabase.table("nsp_prazos_do_caso")
            .select("notificacao_id, marco, vence_em")
            .eq("marco", MARCO_DO_PRAZO)
            .in_("notificacao_id", [linha["notificacao_id"] for linha in abertas])
            .execute()
            .data
            or []
        )
    }
    feriados = carregar_feriados(supabase)
    dia = agora.astimezone(FUSO).date()
    registrados = 0
    for linha in abertas:
        bruto = prazos.get(linha["notificacao_id"])
        if not bruto:
            continue
        alcancado = degrau_da_escada(datetime.fromisoformat(str(bruto)), agora, feriados)
        ja = linha.get("degrau_cobrado") or 0
        if alcancado <= ja:
            continue
        notificacao = _notificacao_da_designacao(supabase, linha["notificacao_id"]) or {}
        pessoas = _pessoas_do_app(supabase)
        for degrau in range(ja + 1, alcancado + 1):
            for pid in _quem_cobrar_no_degrau(supabase, degrau, linha, notificacao, dia):
                assunto, texto, contexto = mensagem_da_cobranca(
                    (pessoas.get(pid) or {}).get("nome_completo") or "", linha["notificacao_id"]
                )
                if emails.registrar(
                    supabase,
                    caso_id=linha["notificacao_id"],
                    marco=MARCO_DA_COBRANCA,
                    referencia=f"{linha['id']}:{degrau}",
                    destinatario_id=pid,
                    assunto=assunto,
                    texto=texto,
                    modelo=MODELO,
                    contexto=contexto,
                    agora=agora,
                    feriados=feriados,
                ):
                    registrados += 1
        supabase.table(TABELA).update({"degrau_cobrado": alcancado}).eq("id", linha["id"]).execute()
    return registrados
