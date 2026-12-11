"""O banco em memória da casa (issue #2500, ADR 0120): o que ele ganhou além do
que o Canal de Conduta já usava (`rpc`, `upsert`, `neq`, `lt`, `gt`, `range` e
`or_`), conferido contra o que o PostgREST faz."""

from __future__ import annotations

import pytest
from banco_em_memoria import Banco
from postgrest.exceptions import APIError

from app.services import acesso_a_dados


def _pessoas() -> Banco:
    return Banco(
        {
            "pessoas": [
                {"id": 1, "nome": "Ana", "idade": 9, "setor": "UTI"},
                {"id": 2, "nome": "Bia", "idade": 10, "setor": None},
                {"id": 3, "nome": "Caio", "idade": 30, "setor": "CC"},
                {"id": 4, "nome": "Davi", "idade": 45, "setor": "UTI"},
            ]
        }
    )


def _ids(resposta) -> list:
    return [linha["id"] for linha in resposta.data]


def test_neq_deixa_de_fora_o_nulo_como_o_postgrest():
    banco = _pessoas()
    assert _ids(banco.table("pessoas").select("*").neq("setor", "UTI").execute()) == [3]


def test_lt_e_gt_comparam_numero_como_numero():
    banco = _pessoas()
    assert _ids(banco.table("pessoas").select("*").lt("idade", 10).execute()) == [1]
    assert _ids(banco.table("pessoas").select("*").gt("idade", 10).execute()) == [3, 4]


def test_lt_e_gt_comparam_data_em_texto():
    banco = Banco({"prazos": [{"id": 1, "em": "2026-12-01"}, {"id": 2, "em": "2026-12-09"}]})
    assert _ids(banco.table("prazos").select("*").lt("em", "2026-12-05").execute()) == [1]
    assert _ids(banco.table("prazos").select("*").gt("em", "2026-12-05").execute()) == [2]


def test_range_recorta_a_pagina_com_as_duas_pontas():
    banco = _pessoas()
    pagina = banco.table("pessoas").select("*").order("id", desc=True).range(1, 2).execute()
    assert _ids(pagina) == [3, 2]


def test_or_junta_os_filtros_do_postgrest():
    banco = _pessoas()
    resposta = banco.table("pessoas").select("*").or_("setor.eq.CC,idade.lt.10,setor.is.null").execute()
    assert _ids(resposta) == [1, 2, 3]


def test_or_com_operador_que_o_banco_nao_conhece_falha_alto():
    banco = _pessoas()
    with pytest.raises(AssertionError):
        banco.table("pessoas").select("*").or_("nome.fts.ana").execute()


def test_upsert_atualiza_pela_chave_e_insere_o_que_falta():
    banco = _pessoas()
    banco.table("pessoas").upsert([{"id": 2, "setor": "CC"}, {"id": 5, "nome": "Eva"}], on_conflict="id").execute()
    assert banco.tabelas["pessoas"][1] == {"id": 2, "nome": "Bia", "idade": 10, "setor": "CC"}
    assert banco.tabelas["pessoas"][-1] == {"id": 5, "nome": "Eva"}
    assert len(banco.tabelas["pessoas"]) == 5


def test_upsert_sem_on_conflict_usa_a_chave_unica_da_tabela():
    banco = Banco({"votos": [{"id": "a", "caso": 1, "pessoa": 7, "voto": "sim"}]}, unicas={"votos": ("caso", "pessoa")})
    banco.table("votos").upsert({"caso": 1, "pessoa": 7, "voto": "não"}).execute()
    assert [v["voto"] for v in banco.tabelas["votos"]] == ["não"]


def test_insert_na_chave_unica_e_conflito_no_acesso_a_dados():
    banco = Banco(unicas={"votos": ("caso", "pessoa")})
    banco.table("votos").insert({"caso": 1, "pessoa": 7}).execute()
    with pytest.raises(acesso_a_dados.Conflito):
        acesso_a_dados.executar(banco.table("votos").insert({"caso": 1, "pessoa": 7}))


def test_rpc_chama_a_funcao_registrada_com_os_parametros():
    banco = Banco(funcoes={"somar": lambda _banco, p: p["a"] + p["b"]})
    assert banco.rpc("somar", {"a": 2, "b": 3}).execute().data == 5


def test_recusa_da_rpc_chega_como_recusado():
    def transicionar(_banco, _p):
        raise APIError({"code": "P0001", "message": "Transição não permitida"})

    banco = Banco(funcoes={"transicionar": transicionar})
    with pytest.raises(acesso_a_dados.Recusado) as erro:
        acesso_a_dados.executar(banco.rpc("transicionar", {}))
    assert erro.value.mensagem == "Transição não permitida"


def test_rpc_que_ninguem_registrou_falha_alto():
    with pytest.raises(AssertionError):
        Banco().rpc("nao_existe", {}).execute()


def test_tabela_imutavel_recusa_update():
    banco = Banco({"trilha": [{"id": 1}]}, imutaveis=("trilha",))
    with pytest.raises(AssertionError):
        banco.table("trilha").update({"id": 2})
