"""O que cada pessoa pode em cada módulo, num lugar só (issue #2503, PRD #2491).

Junta as regras que já existem, sem regra nova: o `access_profile` das
Reuniões, o perfil de POP, o papel da Ouvidoria (ADR 0099), as permissões de
Contas médicas, os recursos do Núcleo, os portões do Canal de Conduta e o
Super admin. Cada módulo chama a mesma função que o gate dele chama, e
`tests/test_acesso.py` confere a paridade com cada `guard.ts` e `require_*`.

Os `require_*` continuam decidindo nas rotas; aqui só se responde à pessoa.
O `role` é faixa hierárquica e não dá permissão (ADR 0033): só sai para o
Super admin.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from app.dependencies import (
    PERFIS_CONTAS_MEDICAS,
    foi_desligado,
    is_super_admin,
    permissoes_contas_medicas,
    recursos_nsp_da_pessoa,
    tem_acesso_reunioes,
)
from app.services import ouvidoria_papel
from app.services.conduta import cifra, membros
from app.services.conduta.acesso import PERFIS_DA_DIRECAO, casos_da_pessoa, pessoa_no_comite


def _ouvidoria(supabase, me: dict, hoje: date) -> dict:
    papel = ouvidoria_papel.papel_de(supabase, me, hoje)
    perfil = me.get("perfil_ouvidoria")
    return {
        "entra": papel.papel != ouvidoria_papel.NENHUM,
        "papel": papel.papel,
        "perfil": perfil,
        "setores": sorted(papel.setores),
        # O painel e o Dossiê: só os dois perfis da Ouvidoria (ADR 0034).
        "painel": perfil in ouvidoria_papel.PERFIS_OUVIDORIA,
    }


def _contas_medicas(supabase, me: dict) -> dict:
    perfil = me.get("perfil_contas_medicas")
    entra = is_super_admin(me) or perfil in PERFIS_CONTAS_MEDICAS
    return {
        "entra": entra,
        "perfil": perfil,
        "permissoes": permissoes_contas_medicas(supabase, me) if entra else [],
    }


def _canal_de_conduta(supabase, me: dict, hoje: date) -> dict:
    """As telas do Comitê, cada uma pelo portão dela. O super admin não passa
    por cima (ADR 0097)."""
    pessoa = pessoa_no_comite(supabase, me["id"], hoje)
    termo_pendente = pessoa.papel is not None and not pessoa.termo_valido
    # A tela inicial lê casos cifrados: sem a chave, o portão responde 503.
    minha_vez = cifra.chave_configurada() and (casos_da_pessoa(supabase, pessoa) is not None or termo_pendente)
    ve_membros = membros.ve_os_membros(supabase, me, hoje)
    telas = {
        "minha_vez": minha_vez,
        "membros": ve_membros,
        "configuracoes": pessoa.papel == "coordenacao",
        "recomendacoes": me.get("perfil_conduta") in PERFIS_DA_DIRECAO,
        "guia_do_rito": minha_vez or ve_membros,
    }
    return {"entra": any(telas.values()), "telas": telas}


def _fechado() -> dict[str, Any]:
    return {
        "reunioes": {"entra": False, "perfil": None},
        "pops": {"entra": False, "perfil": None},
        "ouvidoria": {"entra": False, "papel": ouvidoria_papel.NENHUM, "perfil": None, "setores": [], "painel": False},
        "contas_medicas": {"entra": False, "perfil": None, "permissoes": []},
        "nucleo": {"entra": False, "recursos": []},
        "canal_de_conduta": {
            "entra": False,
            "telas": dict.fromkeys(("minha_vez", "membros", "configuracoes", "recomendacoes", "guia_do_rito"), False),
        },
        "central_de_comando": {"entra": False},
    }


def acesso_da_pessoa(supabase, me: dict | None, hoje: date) -> dict[str, Any]:
    """Para cada módulo, se a pessoa entra e com qual perfil ou recursos.

    Sem participante ou desligado, nada abre, como em todo gate."""
    if not me or foi_desligado(me):
        return {"super_admin": False, "modulos": _fechado()}
    super_admin = is_super_admin(me)
    recursos_nsp = recursos_nsp_da_pessoa(supabase, me)
    resposta: dict[str, Any] = {
        "super_admin": super_admin,
        "modulos": {
            "reunioes": {"entra": tem_acesso_reunioes(me), "perfil": me.get("access_profile")},
            "pops": {"entra": bool(me.get("perfil_pop")), "perfil": me.get("perfil_pop")},
            "ouvidoria": _ouvidoria(supabase, me, hoje),
            "contas_medicas": _contas_medicas(supabase, me),
            "nucleo": {"entra": "ver_modulo" in recursos_nsp, "recursos": sorted(recursos_nsp)},
            "canal_de_conduta": _canal_de_conduta(supabase, me, hoje),
            "central_de_comando": {"entra": super_admin},
        },
    }
    if super_admin:
        resposta["role"] = me.get("role")
    return resposta
