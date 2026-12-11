"""Router /admin/organograma: a aba Organograma do Super admin (issue #2607, ADR 0126).

O Super admin mantém aqui a árvore de Setores (criar, renomear, mover e
desativar, sem apagar), os Líderes do Setor, a visão liberada por Setor e a
marca do hospital inteiro. Quem decide se a mudança pode ser gravada é o
módulo `organograma` (círculo, Setor com filho ativo ou pessoa lotada); toda
mudança gravada vai para o `organograma_registro`, com quem, antes e depois.

Renomear atualiza as cópias em texto que casam pelo nome
(`participantes.setor`, `reunioes.setor` e o cadastro de quem responde pelo
Setor na Ouvidoria). O ponto de escuta fica com o texto congelado.

A resposta mostra o cargo da pessoa, nunca o `role`.
"""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pydantic import BaseModel, Field
from supabase import Client

from app.dependencies import (
    _PARTICIPANTE_FULL_FIELDS,
    get_supabase_client,
    is_secretaria,
    is_super_admin,
    recorte_das_pendencias_de,
    require_super_admin,
    reunioes_ocultas,
    tem_acesso_reunioes,
)
from app.routers.admin.taxonomia import _assert_nome_disponivel, _normalize_nome
from app.routers.rotinas import rotinas_visiveis
from app.services import definicao_processo_service, organograma, organograma_planilha
from app.services.organograma import Desativar, Mover
from app.services.pendencias_consulta import consultar_pendencias

router = APIRouter(
    prefix="/admin/organograma",
    tags=["admin", "organograma"],
    dependencies=[Depends(require_super_admin)],
)

_PESSOA = "id, nome_completo, cargo"


class NovoSetor(BaseModel):
    nome: str = Field(..., max_length=255)
    responde_a_id: str | None = None


class NovoNome(BaseModel):
    nome: str = Field(..., max_length=255)


class SetorDeCima(BaseModel):
    responde_a_id: str | None = None


class NovoLider(BaseModel):
    participante_id: str = Field(..., max_length=10)


class Visao(BaseModel):
    liberada: bool
    com_os_de_baixo: bool = False


class Marca(BaseModel):
    ve_hospital_inteiro: bool


def _recusa(motivo: str) -> HTTPException:
    return HTTPException(status_code=422, detail=motivo)


def _setor_ou_404(supabase: Client, setor_id: str) -> dict:
    linhas = supabase.table("setores").select("*").eq("id", setor_id).execute().data or []
    if not linhas:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Setor não encontrado.")
    return linhas[0]


def _setor_de_cima_valido(supabase: Client, responde_a_id: str | None) -> None:
    if responde_a_id is None:
        return
    linhas = supabase.table("setores").select("id, ativo").eq("id", responde_a_id).execute().data or []
    if not linhas or not linhas[0].get("ativo", True):
        raise _recusa("Escolha um Setor de cima que esteja ativo.")


def _registrar_mudanca(
    supabase: Client, ator: dict, tipo: str, alvo: str, antes: dict | None, depois: dict | None
) -> None:
    organograma.registrar(supabase, autor_id=ator.get("id"), tipo=tipo, alvo=alvo, antes=antes, depois=depois)


def _pessoa(linha: dict) -> dict:
    return {"id": linha["id"], "nome_completo": linha.get("nome_completo"), "cargo": linha.get("cargo")}


# ─── Leitura ─────────────────────────────────────────────────────────────────


@router.get("")
async def ver_organograma(supabase: Client = Depends(get_supabase_client)):
    """Os Setores com os Líderes, quantas pessoas cada um tem e se está na
    árvore, e as pessoas com a marca do hospital inteiro."""
    setores = supabase.table("setores").select("id, nome, ativo, responde_a_id, visao_liberada").execute().data or []
    lideres = supabase.table("setor_lideres").select("setor_id, participante_id").execute().data or []
    arvore = organograma.Arvore.montar(setores, lideres)

    ids_lideres = sorted({str(linha["participante_id"]) for linha in lideres})
    pessoas = (
        {
            p["id"]: _pessoa(p)
            for p in supabase.table("participantes").select(_PESSOA).in_("id", ids_lideres).execute().data or []
        }
        if ids_lideres
        else {}
    )
    lotados: dict[str, int] = {}
    for linha in supabase.table("participantes").select("setor_id").eq("ativo", True).execute().data or []:
        if linha.get("setor_id"):
            lotados[str(linha["setor_id"])] = lotados.get(str(linha["setor_id"]), 0) + 1

    resposta = []
    for setor in sorted(setores, key=lambda s: (s.get("nome") or "").lower()):
        setor_id = str(setor["id"])
        resposta.append(
            {
                "id": setor_id,
                "nome": setor.get("nome"),
                "ativo": bool(setor.get("ativo", True)),
                "responde_a_id": setor.get("responde_a_id"),
                "visao_liberada": bool(setor.get("visao_liberada")),
                "no_organograma": arvore.no_organograma(setor_id),
                "pessoas_lotadas": lotados.get(setor_id, 0),
                "lideres": sorted(
                    (pessoas[p] for p in arvore.lideres.get(setor_id, ()) if p in pessoas),
                    key=lambda p: (p.get("nome_completo") or "").lower(),
                ),
            }
        )
    marcados = supabase.table("participantes").select(_PESSOA).eq("ve_hospital_inteiro", True).execute().data or []
    return {"setores": resposta, "marcados": [_pessoa(p) for p in marcados]}


def _ids_da_linha(linha: dict) -> list:
    """Autor, alvo e os ids do antes e do depois de uma linha do registro."""
    ids = [linha.get("autor_id"), linha.get("alvo")]
    for lado in (linha.get("antes"), linha.get("depois")):
        if isinstance(lado, dict):
            ids += [lado.get("responde_a_id"), lado.get("participante_id")]
    return ids


@router.get("/registro")
async def ver_registro(supabase: Client = Depends(get_supabase_client)):
    """O registro de mudanças, do mais novo para o mais antigo, com o nome de
    quem fez e do Setor ou da pessoa que mudou."""
    linhas = (
        supabase.table("organograma_registro")
        .select("id, autor_id, created_at, tipo, alvo, antes, depois")
        .order("created_at", desc=True)
        .limit(200)
        .execute()
        .data
        or []
    )
    ids_pessoas = sorted({str(x) for linha in linhas for x in _ids_da_linha(linha) if x})
    nomes = (
        {
            p["id"]: p.get("nome_completo")
            for p in supabase.table("participantes").select("id, nome_completo").in_("id", ids_pessoas).execute().data
            or []
        }
        if ids_pessoas
        else {}
    )
    setores = {s["id"]: s.get("nome") for s in supabase.table("setores").select("id, nome").execute().data or []}
    return [
        {
            **linha,
            "autor_nome": nomes.get(linha.get("autor_id")),
            "alvo_nome": setores.get(linha.get("alvo")) or nomes.get(linha.get("alvo")),
            # Os nomes dos ids que aparecem no antes e no depois (Setor de cima, Líder).
            "nomes": {
                str(x): setores.get(x) or nomes.get(x)
                for x in _ids_da_linha(linha)[2:]
                if x and (setores.get(x) or nomes.get(x))
            },
        }
        for linha in linhas
    ]


@router.get("/pessoas")
async def buscar_pessoas(
    q: str | None = Query(None, max_length=100),
    supabase: Client = Depends(get_supabase_client),
):
    """Os participantes internos ativos, para escolher Líder e marcar."""
    consulta = (
        supabase.table("participantes")
        .select("id, nome_completo, cargo, setor, ve_hospital_inteiro")
        .eq("ativo", True)
        .eq("is_externo", False)
    )
    if q and q.strip():
        consulta = consulta.ilike("nome_completo", f"%{q.strip()}%")
    linhas = consulta.order("nome_completo").limit(30).execute().data or []
    return [
        {**_pessoa(p), "setor": p.get("setor"), "ve_hospital_inteiro": bool(p.get("ve_hospital_inteiro"))}
        for p in linhas
    ]


# ─── Setores ─────────────────────────────────────────────────────────────────


@router.post("/setores", status_code=status.HTTP_201_CREATED)
async def criar_setor(
    corpo: NovoSetor,
    ator: dict = Depends(require_super_admin),
    supabase: Client = Depends(get_supabase_client),
):
    nome = _normalize_nome(corpo.nome)
    if not nome:
        raise _recusa("Dê um nome ao Setor.")
    _assert_nome_disponivel(supabase, "setores", nome)
    _setor_de_cima_valido(supabase, corpo.responde_a_id)
    linhas = supabase.table("setores").insert({"nome": nome, "responde_a_id": corpo.responde_a_id}).execute().data
    if not linhas:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Não foi possível criar o Setor.")
    setor = linhas[0]
    _registrar_mudanca(
        supabase, ator, "setor_criado", str(setor["id"]), None, {"nome": nome, "responde_a_id": corpo.responde_a_id}
    )
    return setor


@router.patch("/setores/{setor_id}")
async def renomear_setor(
    setor_id: str,
    corpo: NovoNome,
    ator: dict = Depends(require_super_admin),
    supabase: Client = Depends(get_supabase_client),
):
    setor = _setor_ou_404(supabase, setor_id)
    nome = _normalize_nome(corpo.nome)
    if not nome:
        raise _recusa("Dê um nome ao Setor.")
    antigo = setor.get("nome") or ""
    if nome == antigo:
        return setor
    if nome.lower() != antigo.strip().lower():
        _assert_nome_disponivel(supabase, "setores", nome, exclude_id=setor_id)

    atualizado = supabase.table("setores").update({"nome": nome}).eq("id", setor_id).execute().data
    # As cópias em texto: pelo id onde a tabela tem, e pelo nome antigo.
    for tabela in ("participantes", "reunioes"):
        supabase.table(tabela).update({"setor": nome}).eq("setor_id", setor_id).execute()
        supabase.table(tabela).update({"setor": nome}).eq("setor", antigo).execute()
    # Responsáveis e casos andam juntos: a cobrança, o escalonamento e a
    # reabertura casam o responsável pelo setor em texto do caso.
    for tabela in ("ouvidoria_setor_responsaveis", "ouvidoria_protocolos"):
        supabase.table(tabela).update({"setor": nome}).eq("setor", antigo).execute()

    _registrar_mudanca(supabase, ator, "setor_renomeado", setor_id, {"nome": antigo}, {"nome": nome})
    return (atualizado or [setor])[0]


@router.put("/setores/{setor_id}/responde-a")
async def mover_setor(
    setor_id: str,
    corpo: SetorDeCima,
    ator: dict = Depends(require_super_admin),
    supabase: Client = Depends(get_supabase_client),
):
    setor = _setor_ou_404(supabase, setor_id)
    _setor_de_cima_valido(supabase, corpo.responde_a_id)
    motivo = organograma.validar_mudanca(organograma.carregar_arvore(supabase), Mover(setor_id, corpo.responde_a_id))
    if motivo:
        raise _recusa(motivo)
    antes = setor.get("responde_a_id")
    if antes == corpo.responde_a_id:
        return setor
    atualizado = (
        supabase.table("setores").update({"responde_a_id": corpo.responde_a_id}).eq("id", setor_id).execute().data
    )
    _registrar_mudanca(
        supabase, ator, "setor_movido", setor_id, {"responde_a_id": antes}, {"responde_a_id": corpo.responde_a_id}
    )
    return (atualizado or [setor])[0]


@router.post("/setores/{setor_id}/desativar")
async def desativar_setor(
    setor_id: str,
    ator: dict = Depends(require_super_admin),
    supabase: Client = Depends(get_supabase_client),
):
    setor = _setor_ou_404(supabase, setor_id)
    if setor.get("ativo") is False:
        return setor
    lotadas = len(
        supabase.table("participantes").select("id").eq("setor_id", setor_id).eq("ativo", True).execute().data or []
    )
    motivo = organograma.validar_mudanca(organograma.carregar_arvore(supabase), Desativar(setor_id, lotadas))
    if motivo:
        raise _recusa(motivo)
    atualizado = supabase.table("setores").update({"ativo": False}).eq("id", setor_id).execute().data
    _registrar_mudanca(supabase, ator, "setor_desativado", setor_id, {"ativo": True}, {"ativo": False})
    return (atualizado or [setor])[0]


# ─── Líderes ─────────────────────────────────────────────────────────────────


@router.post("/setores/{setor_id}/lideres", status_code=status.HTTP_201_CREATED)
async def incluir_lider(
    setor_id: str,
    corpo: NovoLider,
    ator: dict = Depends(require_super_admin),
    supabase: Client = Depends(get_supabase_client),
):
    _setor_ou_404(supabase, setor_id)
    pessoa = (
        supabase.table("participantes").select("id, ativo, is_externo").eq("id", corpo.participante_id).execute().data
        or []
    )
    if not pessoa or pessoa[0].get("is_externo") or not pessoa[0].get("ativo", True):
        raise _recusa("O Líder do Setor precisa ser um participante interno e ativo.")
    ja = (
        supabase.table("setor_lideres")
        .select("setor_id")
        .eq("setor_id", setor_id)
        .eq("participante_id", corpo.participante_id)
        .execute()
        .data
    )
    if ja:
        return {"setor_id": setor_id, "participante_id": corpo.participante_id}
    supabase.table("setor_lideres").insert(
        {"setor_id": setor_id, "participante_id": corpo.participante_id, "created_by": ator.get("id")}
    ).execute()
    _registrar_mudanca(supabase, ator, "lider_incluido", setor_id, None, {"participante_id": corpo.participante_id})
    return {"setor_id": setor_id, "participante_id": corpo.participante_id}


@router.delete("/setores/{setor_id}/lideres/{participante_id}")
async def tirar_lider(
    setor_id: str,
    participante_id: str,
    ator: dict = Depends(require_super_admin),
    supabase: Client = Depends(get_supabase_client),
):
    apagadas = (
        supabase.table("setor_lideres")
        .delete()
        .eq("setor_id", setor_id)
        .eq("participante_id", participante_id)
        .execute()
        .data
    )
    if apagadas:
        _registrar_mudanca(supabase, ator, "lider_retirado", setor_id, {"participante_id": participante_id}, None)
    return {"setor_id": setor_id, "participante_id": participante_id}


# ─── Visão liberada e marca ──────────────────────────────────────────────────


@router.put("/setores/{setor_id}/visao")
async def mudar_visao(
    setor_id: str,
    corpo: Visao,
    ator: dict = Depends(require_super_admin),
    supabase: Client = Depends(get_supabase_client),
):
    """Liga ou desliga a visão liberada do Setor; com `com_os_de_baixo`, de
    toda a subárvore, um registro por Setor que mudou."""
    _setor_ou_404(supabase, setor_id)
    arvore = organograma.carregar_arvore(supabase)
    alvos = organograma.subarvore(arvore, setor_id) if corpo.com_os_de_baixo else frozenset({setor_id})
    mudados = []
    for alvo in sorted(alvos):
        atual = arvore.setores.get(alvo)
        if atual is None or atual.visao_liberada == corpo.liberada:
            continue
        supabase.table("setores").update({"visao_liberada": corpo.liberada}).eq("id", alvo).execute()
        _registrar_mudanca(
            supabase,
            ator,
            "visao_liberada",
            alvo,
            {"visao_liberada": atual.visao_liberada},
            {"visao_liberada": corpo.liberada},
        )
        mudados.append(alvo)
    return {"mudados": mudados}


# ─── Importar e exportar a planilha (issue #2235, ADR 0126, decisão 11) ──────

_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
_TETO_DA_PLANILHA = 5 * 1024 * 1024
_PESSOAS_DA_PLANILHA = "id, nome_completo, cargo, setor, setor_id, ativo, is_externo"


async def _ler_planilha(arquivo: UploadFile) -> organograma_planilha.Planilha:
    """O arquivo lido em memória; nada fica guardado."""
    conteudo = await arquivo.read(_TETO_DA_PLANILHA + 1)
    if len(conteudo) > _TETO_DA_PLANILHA:
        raise _recusa("A planilha passa de 5 MB.")
    try:
        return organograma_planilha.ler_planilha(conteudo)
    except organograma_planilha.PlanilhaInvalidaError as erro:
        raise _recusa(str(erro)) from erro


def _estado_para_planilha(supabase: Client) -> tuple[list[dict], list[dict], list[dict]]:
    setores = supabase.table("setores").select("id, nome, ativo, responde_a_id, visao_liberada").execute().data or []
    lideres = supabase.table("setor_lideres").select("setor_id, participante_id").execute().data or []
    pessoas = supabase.table("participantes").select(_PESSOAS_DA_PLANILHA).eq("ativo", True).execute().data or []
    return setores, lideres, pessoas


@router.post("/importacao/previa")
async def previa_da_importacao(
    arquivo: UploadFile = File(...),
    supabase: Client = Depends(get_supabase_client),
):
    """O que a planilha mudaria, sem gravar nada."""
    planilha = await _ler_planilha(arquivo)
    return organograma_planilha.montar_previa(planilha, *_estado_para_planilha(supabase))


@router.post("/importacao/gravar")
async def gravar_importacao(
    arquivo: UploadFile = File(...),
    escolhas: str = Form("{}", max_length=200_000),
    ator: dict = Depends(require_super_admin),
    supabase: Client = Depends(get_supabase_client),
):
    """Grava a planilha com as escolhas da prévia (casar ou criar cada unidade
    sem casamento, a visão de cada uma). Valida tudo antes de gravar a
    primeira linha, e cada mudança vai para o registro."""
    planilha = await _ler_planilha(arquivo)
    try:
        lidas = json.loads(escolhas)
    except ValueError as erro:
        raise _recusa("As escolhas da prévia vieram ilegíveis.") from erro
    if not isinstance(lidas, dict):
        raise _recusa("As escolhas da prévia vieram ilegíveis.")
    setores, lideres, pessoas = _estado_para_planilha(supabase)
    try:
        plano = organograma_planilha.planejar(planilha, setores, lideres, pessoas, lidas)
    except organograma_planilha.RecusaError as erro:
        raise _recusa(str(erro)) from erro

    ids: dict[str, str] = {}
    nomes = {str(s["id"]): s.get("nome") for s in setores}

    def _id(ref: str | None) -> str | None:
        return ids.get(ref, ref) if ref else None

    for ref, nome, cima, visao in plano.criar:
        linha = {"nome": nome, "responde_a_id": _id(cima), "visao_liberada": visao}
        criado = supabase.table("setores").insert(linha).execute().data
        if not criado:
            raise HTTPException(status_code=500, detail="Não foi possível criar o Setor.")
        ids[ref] = str(criado[0]["id"])
        nomes[ids[ref]] = nome
        _registrar_mudanca(supabase, ator, "setor_criado", ids[ref], None, linha)
    for setor_id, antes, depois in plano.mover:
        supabase.table("setores").update({"responde_a_id": _id(depois)}).eq("id", setor_id).execute()
        _registrar_mudanca(
            supabase, ator, "setor_movido", setor_id, {"responde_a_id": antes}, {"responde_a_id": _id(depois)}
        )
    for ref, participante_id in plano.lideres:
        supabase.table("setor_lideres").insert(
            {"setor_id": _id(ref), "participante_id": participante_id, "created_by": ator.get("id")}
        ).execute()
        _registrar_mudanca(supabase, ator, "lider_incluido", _id(ref), None, {"participante_id": participante_id})
    for setor_id, antes, depois in plano.visao:
        supabase.table("setores").update({"visao_liberada": depois}).eq("id", setor_id).execute()
        _registrar_mudanca(
            supabase, ator, "visao_liberada", setor_id, {"visao_liberada": antes}, {"visao_liberada": depois}
        )
    for pessoa, ref in plano.trocas:
        novo = {"setor_id": _id(ref), "setor": nomes.get(_id(ref))}
        supabase.table("participantes").update(novo).eq("id", pessoa["id"]).execute()
        # Mesmo formato do `organograma.registrar_troca_de_setor` do PR #2626,
        # que ainda não está na main.
        _registrar_mudanca(
            supabase,
            ator,
            "setor_da_pessoa",
            str(pessoa["id"]),
            {"setor": pessoa.get("setor"), "setor_id": pessoa.get("setor_id")},
            {**novo, "origem": "importacao"},
        )
    return {
        "criados": len(plano.criar),
        "movidos": len(plano.mover),
        "lideres": len(plano.lideres),
        "visao": len(plano.visao),
        "trocas": len(plano.trocas),
    }


@router.get("/exportar")
async def exportar_organograma(supabase: Client = Depends(get_supabase_client)):
    """A árvore atual no formato da planilha de importação."""
    conteudo = organograma_planilha.exportar(*_estado_para_planilha(supabase))
    return Response(
        content=conteudo,
        media_type=_XLSX,
        headers={"Content-Disposition": 'attachment; filename="organograma.xlsx"'},
    )


@router.put("/pessoas/{participante_id}/marca")
async def marcar_hospital_inteiro(
    participante_id: str,
    corpo: Marca,
    ator: dict = Depends(require_super_admin),
    supabase: Client = Depends(get_supabase_client),
):
    linhas = (
        supabase.table("participantes").select("id, ve_hospital_inteiro").eq("id", participante_id).execute().data or []
    )
    if not linhas:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pessoa não encontrada.")
    antes = bool(linhas[0].get("ve_hospital_inteiro"))
    if antes != corpo.ve_hospital_inteiro:
        supabase.table("participantes").update({"ve_hospital_inteiro": corpo.ve_hospital_inteiro}).eq(
            "id", participante_id
        ).execute()
        _registrar_mudanca(
            supabase,
            ator,
            "marca_hospital_inteiro",
            participante_id,
            {"ve_hospital_inteiro": antes},
            {"ve_hospital_inteiro": corpo.ve_hospital_inteiro},
        )
    return {"id": participante_id, "ve_hospital_inteiro": corpo.ve_hospital_inteiro}


# ─── Ver como ────────────────────────────────────────────────────────────────


def _contagens(supabase: Client, pessoa: dict) -> dict | None:
    """Quantas Pendências, Rotinas e Definições de processo a pessoa recebe,
    pelos mesmos carregadores das rotas. Sem papel nas Reuniões (e a
    Secretária) as três rotas respondem 403: o resumo diz None."""
    if is_secretaria(pessoa) or not tem_acesso_reunioes(pessoa):
        return None
    _, pendencias = consultar_pendencias(supabase, recorte=recorte_das_pendencias_de(supabase, pessoa), limit=1)
    definicoes = definicao_processo_service.listar(
        supabase,
        me_id=pessoa.get("id"),
        super_admin=is_super_admin(pessoa),
        ocultas=set(reunioes_ocultas(supabase, pessoa)),
    )
    return {
        "pendencias": pendencias,
        "rotinas": len(rotinas_visiveis(supabase, pessoa)),
        "definicoes_processo": len(definicoes),
    }


@router.get("/pessoas/{participante_id}/ver-como")
async def ver_como(participante_id: str, supabase: Client = Depends(get_supabase_client)):
    """Um resumo do que a pessoa enxerga pela hierarquia (issue #2609, ADR
    0126 decisão 8): os Setores sob ela com os Líderes e as pessoas, a marca e
    as contagens. Só lê: não troca a sessão nem emite token em nome dela."""
    linhas = (
        supabase.table("participantes").select(_PARTICIPANTE_FULL_FIELDS).eq("id", participante_id).execute().data or []
    )
    if not linhas:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pessoa não encontrada.")
    pessoa = linhas[0]
    setores = organograma.carregar_minha_equipe(supabase, str(pessoa["id"])) or []
    return {
        "pessoa": _pessoa(pessoa),
        "ve_hospital_inteiro": organograma.carregar_marca(supabase, str(pessoa["id"])),
        "tem_equipe": bool(setores),
        "setores": setores,
        "contagens": _contagens(supabase, pessoa),
    }
