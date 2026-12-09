"""O DP/RH preenche o Setor das pessoas (issue #2612, ADR 0126, decisão 9).

Quem tem `participantes.perfil_cadastro = 'dp_rh'` lista as pessoas ativas do
hospital (nome, cargo e Setor) e troca só o Setor. A rota não devolve `role`,
Líderes nem a árvore, e o corpo da troca recusa qualquer campo além do
`setor_id`. Nem o Super admin passa por aqui: ele troca o Setor pela tela de
usuários, e o perfil é uma porta própria, não um degrau abaixo do dele.

A troca grava `setor` e `setor_id` juntos e entra no `organograma_registro`.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict

from app.dependencies import barrar_desligado, get_current_user, get_participante_for_user, get_supabase_client
from app.services import organograma

router = APIRouter(prefix="/cadastro/setores", tags=["cadastro"])


class PessoaDoCadastro(BaseModel):
    id: str
    nome_completo: str | None = None
    cargo: str | None = None
    setor: str | None = None
    setor_id: str | None = None


class SetorDoCadastro(BaseModel):
    id: str
    nome: str


class CadastroDeSetores(BaseModel):
    pessoas: list[PessoaDoCadastro]
    setores: list[SetorDoCadastro]


class TrocaDeSetor(BaseModel):
    """Só o Setor. `null` deixa a pessoa sem Setor."""

    model_config = ConfigDict(extra="forbid")

    setor_id: str | None


async def require_dp_rh(
    current_user: dict = Depends(get_current_user),
    supabase=Depends(get_supabase_client),
) -> dict:
    me = await get_participante_for_user(current_user, supabase)
    barrar_desligado(me)
    if not me or organograma.perfil_de_cadastro(supabase, me["id"]) != "dp_rh":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Só o DP/RH preenche o Setor das pessoas",
        )
    return me


_CAMPOS_DA_PESSOA = "id, nome_completo, cargo, setor, setor_id"


@router.get("", response_model=CadastroDeSetores)
async def listar(_: dict = Depends(require_dp_rh), supabase=Depends(get_supabase_client)):
    pessoas = (
        supabase.table("participantes")
        .select(_CAMPOS_DA_PESSOA)
        .eq("ativo", True)
        .eq("is_externo", False)
        .order("nome_completo")
        .execute()
        .data
        or []
    )
    setores = supabase.table("setores").select("id, nome").eq("ativo", True).order("nome").execute().data or []
    return {"pessoas": pessoas, "setores": setores}


@router.patch("/{participante_id}", response_model=PessoaDoCadastro)
async def trocar(
    participante_id: str,
    body: TrocaDeSetor,
    me: dict = Depends(require_dp_rh),
    supabase=Depends(get_supabase_client),
):
    atuais = (
        supabase.table("participantes")
        .select(_CAMPOS_DA_PESSOA)
        .eq("id", participante_id)
        .eq("ativo", True)
        .eq("is_externo", False)
        .execute()
        .data
    )
    if not atuais:
        raise HTTPException(status_code=404, detail="Pessoa não encontrada")
    atual = atuais[0]

    nome = None
    if body.setor_id is not None:
        setores = (
            supabase.table("setores").select("id, nome").eq("id", body.setor_id).eq("ativo", True).execute().data
        )
        if not setores:
            raise HTTPException(status_code=422, detail="Setor não encontrado")
        nome = setores[0]["nome"]

    novo = {"setor": nome, "setor_id": body.setor_id}
    if atual.get("setor") == novo["setor"] and atual.get("setor_id") == novo["setor_id"]:
        return atual

    gravado = supabase.table("participantes").update(novo).eq("id", participante_id).execute().data
    if not gravado:
        raise HTTPException(status_code=404, detail="Pessoa não encontrada")
    organograma.registrar_troca_de_setor(
        supabase, autor_id=me["id"], participante_id=participante_id, antes=atual, depois=novo, origem="dp_rh"
    )
    return {**atual, **novo}
