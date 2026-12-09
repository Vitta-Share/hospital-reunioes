"""O mesmo incidente (issue #2534, PRD #2475).

O mesmo incidente contado por duas pessoas chega como duas notificações. O
app aponta as parecidas e a Presidência vincula ao caso principal: o principal
tem a investigação, a notificação externa e a contagem nos indicadores, e
mostra os relatos de todos os vinculados. O vínculo tem um nível só, e o
banco trava a cadeia (migration 255).

A sugestão de parecidas compara cinco coisas: setor, data, plantão, paciente
e tipo. A data é a porta: só entra quem aconteceu no mesmo dia ou no dia
vizinho (o plantão da noite vira a data). Das outras quatro, pelo menos duas
precisam bater. A sugestão só aponta: quem vincula é sempre a Presidência.
"""

from __future__ import annotations

import unicodedata
from datetime import date, timedelta
from typing import Any

from app.services.seguranca_do_paciente import triagem
from app.services.seguranca_do_paciente.notificacoes import LOTE_DE_IDS

CRITERIOS = ("setor", "data", "plantao", "paciente", "tipo")
# A data é a porta; das outras quatro, pelo menos estas precisam bater.
MINIMO_ALEM_DA_DATA = 2
# O dia vizinho entra: o plantão da noite atravessa a meia-noite.
JANELA_DA_DATA_DIAS = 1

_CAMPOS = (
    "id, protocolo, estado, setor_id, data_ocorrencia, turno, leito_ou_atendimento, notivisa_tipo, caso_principal_id"
)


class VinculoRecusadoError(ValueError):
    """O vínculo que a regra de um nível só não aceita, com a mensagem da tela."""


class CasoNaoEncontradoError(LookupError):
    pass


def _normal(valor: Any) -> str:
    texto = unicodedata.normalize("NFKD", str(valor or "")).encode("ascii", "ignore").decode()
    return " ".join(texto.casefold().split())


def _marcas_do_paciente(caso: dict[str, Any], paciente: dict[str, Any] | None) -> set[str]:
    """O que identifica o paciente: o nome, o leito e o atendimento, cada um
    com o rótulo, para o leito 4 não bater com o atendimento 4."""
    marcas = set()
    for campo in ("nome", "leito", "atendimento"):
        valor = _normal((paciente or {}).get(campo))
        if valor:
            marcas.add(f"{campo}:{valor}")
    do_formulario = _normal(caso.get("leito_ou_atendimento"))
    if do_formulario:
        marcas.update({f"leito:{do_formulario}", f"atendimento:{do_formulario}"})
    return marcas


def _dia(valor: Any) -> date | None:
    return date.fromisoformat(str(valor)[:10]) if valor else None


def criterios_em_comum(caso: dict[str, Any], outro: dict[str, Any]) -> list[str]:
    """Quais dos cinco critérios os dois casos têm em comum. Cada caso traz
    `tipo` (o vigente) e `marcas` (do paciente) já montados."""
    comuns = []
    if caso.get("setor_id") and caso.get("setor_id") == outro.get("setor_id"):
        comuns.append("setor")
    dia, dia_do_outro = _dia(caso.get("data_ocorrencia")), _dia(outro.get("data_ocorrencia"))
    if dia and dia_do_outro and abs((dia - dia_do_outro).days) <= JANELA_DA_DATA_DIAS:
        comuns.append("data")
    if caso.get("turno") and caso.get("turno") == outro.get("turno"):
        comuns.append("plantao")
    if caso.get("marcas") and caso["marcas"] & outro.get("marcas", set()):
        comuns.append("paciente")
    if caso.get("tipo") and caso.get("tipo") == outro.get("tipo"):
        comuns.append("tipo")
    return comuns


def e_parecida(comuns: list[str]) -> bool:
    return "data" in comuns and len(comuns) - 1 >= MINIMO_ALEM_DA_DATA


def _caso(supabase, caso_id: str) -> dict[str, Any] | None:
    linhas = supabase.table("nsp_notificacoes").select(_CAMPOS).eq("id", caso_id).limit(1).execute().data
    return linhas[0] if linhas else None


def _pacientes(supabase, ids: list[str]) -> dict[str, dict[str, Any]]:
    por_caso: dict[str, dict[str, Any]] = {}
    for inicio in range(0, len(ids), LOTE_DE_IDS):
        lote = ids[inicio : inicio + LOTE_DE_IDS]
        consulta = supabase.table("nsp_pacientes_da_notificacao").select("notificacao_id, nome, leito, atendimento")
        for linha in consulta.in_("notificacao_id", lote).execute().data or []:
            por_caso[linha["notificacao_id"]] = linha
    return por_caso


def _montar(supabase, casos: list[dict[str, Any]]) -> None:
    """O tipo vigente (o da triagem, ou o da trilha enquanto não há triagem)
    e as marcas do paciente de cada caso."""
    ids = [caso["id"] for caso in casos]
    triagens = triagem._triagens_por_notificacao(supabase, ids)
    pacientes = _pacientes(supabase, ids)
    for caso in casos:
        caso["tipo"] = triagem.tipo_do_caso(triagem._vigente(triagens.get(caso["id"], []))) or caso.get("notivisa_tipo")
        caso["marcas"] = _marcas_do_paciente(caso, pacientes.get(caso["id"]))


def parecidas(supabase, caso_id: str) -> list[dict[str, Any]]:
    """As notificações parecidas com o caso, da mais parecida para a menos.
    Fica de fora o caso vinculado a outro principal (aparece o principal) e o
    que já é vinculado deste caso. Sem relato, sem paciente: o protocolo, o
    setor, a data, o plantão e o que bateu."""
    caso = _caso(supabase, caso_id)
    if caso is None:
        raise CasoNaoEncontradoError(caso_id)
    dia = _dia(caso.get("data_ocorrencia"))
    if dia is None:
        return []
    janela = timedelta(days=JANELA_DA_DATA_DIAS)
    outros = [
        linha
        for linha in triagem._paginas(
            lambda: (
                supabase.table("nsp_notificacoes")
                .select(_CAMPOS)
                .gte("data_ocorrencia", (dia - janela).isoformat())
                .lte("data_ocorrencia", (dia + janela).isoformat())
                .is_("caso_principal_id", "null")
                .order("id")
            )
        )
        if linha["id"] != caso_id
    ]
    _montar(supabase, [caso, *outros])
    setores = triagem._nomes_dos_setores(supabase, {o["setor_id"] for o in outros if o.get("setor_id")})
    achadas = []
    for outro in outros:
        comuns = criterios_em_comum(caso, outro)
        if e_parecida(comuns):
            achadas.append(
                {
                    "id": outro["id"],
                    "protocolo": outro["protocolo"],
                    "setor": setores.get(outro.get("setor_id")),
                    "data_ocorrencia": outro.get("data_ocorrencia"),
                    "turno": outro.get("turno"),
                    "criterios": comuns,
                }
            )
    achadas.sort(key=lambda a: (-len(a["criterios"]), a["protocolo"]))
    return achadas


def vincular(supabase, caso_id: str, principal_id: str, *, autor_id: str, agora) -> dict[str, Any]:
    """Vincula o caso ao principal. Um nível só: o principal não é vinculado
    de ninguém, e o caso que já é principal de outros não vira vinculado."""
    if caso_id == principal_id:
        raise VinculoRecusadoError("Escolha outro caso como principal.")
    caso, principal = _caso(supabase, caso_id), _caso(supabase, principal_id)
    if caso is None or principal is None:
        raise CasoNaoEncontradoError(principal_id if caso else caso_id)
    if caso.get("caso_principal_id"):
        raise VinculoRecusadoError("Este caso já está vinculado a um caso principal. Desvincule antes.")
    if principal.get("caso_principal_id"):
        raise VinculoRecusadoError(
            f"O caso {principal['protocolo']} já está vinculado a outro. Vincule ao caso principal dele."
        )
    if _vinculados(supabase, caso_id):
        raise VinculoRecusadoError("Este caso já é o principal de outros relatos. Desvincule os relatos antes.")
    supabase.table("nsp_notificacoes").update(
        {"caso_principal_id": principal_id, "vinculado_em": agora.isoformat(), "vinculado_por": autor_id}
    ).eq("id", caso_id).execute()
    return {"caso_principal": {"id": principal["id"], "protocolo": principal["protocolo"]}}


def desvincular(supabase, caso_id: str) -> None:
    """Tira o vínculo: o caso volta a contar sozinho. Sem vínculo, nada muda."""
    if _caso(supabase, caso_id) is None:
        raise CasoNaoEncontradoError(caso_id)
    supabase.table("nsp_notificacoes").update(
        {"caso_principal_id": None, "vinculado_em": None, "vinculado_por": None}
    ).eq("id", caso_id).execute()


def _vinculados(supabase, principal_id: str) -> list[dict[str, Any]]:
    return (
        supabase.table("nsp_notificacoes")
        .select("id, protocolo, relato, setor_id, data_ocorrencia, turno, criado_em")
        .eq("caso_principal_id", principal_id)
        .order("criado_em")
        .execute()
        .data
        or []
    )


def do_caso(supabase, caso_id: str) -> dict[str, Any]:
    """O que o caso aberto mostra do mesmo incidente: o principal, no caso
    vinculado, e os relatos dos vinculados, no principal. Sem quem notificou
    e sem o paciente dos vinculados."""
    caso = _caso(supabase, caso_id) or {}
    principal = _caso(supabase, caso["caso_principal_id"]) if caso.get("caso_principal_id") else None
    vinculados = _vinculados(supabase, caso_id)
    setores = triagem._nomes_dos_setores(supabase, {v["setor_id"] for v in vinculados if v.get("setor_id")})
    return {
        "caso_principal": {"id": principal["id"], "protocolo": principal["protocolo"]} if principal else None,
        "relatos_do_incidente": [
            {
                "id": v["id"],
                "protocolo": v["protocolo"],
                "relato": v.get("relato"),
                "setor": setores.get(v.get("setor_id")),
                "data_ocorrencia": v.get("data_ocorrencia"),
                "turno": v.get("turno"),
            }
            for v in vinculados
        ],
    }


def so_os_principais(supabase, ids) -> set[str]:
    """Dos casos dados, os que contam nos indicadores: o principal e o caso
    sem vínculo. O vinculado conta no principal."""
    lista = sorted(set(ids))
    contam: set[str] = set()
    for inicio in range(0, len(lista), LOTE_DE_IDS):
        lote = lista[inicio : inicio + LOTE_DE_IDS]
        consulta = supabase.table("nsp_notificacoes").select("id, caso_principal_id").in_("id", lote)
        contam.update(linha["id"] for linha in consulta.execute().data or [] if not linha.get("caso_principal_id"))
    return contam
