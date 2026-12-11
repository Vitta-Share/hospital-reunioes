"""A diretora médica do hospital (issue #2528, PRD #2475).

O Super admin marca a pessoa no cadastro de usuários (migration 246, uma
pessoa só por vez). A designação da investigação das faixas A e B a oferece
como investigadora; quem foi desligada não é oferecida.
"""

from __future__ import annotations


def diretora_medica_vigente(supabase) -> dict | None:
    """A pessoa ativa com a marca de diretora médica, ou None sem ninguém."""
    linhas = (
        supabase.table("participantes")
        .select("id, nome_completo, email")
        .eq("diretora_medica", True)
        .eq("ativo", True)
        .limit(1)
        .execute()
        .data
    ) or []
    return linhas[0] if linhas else None
