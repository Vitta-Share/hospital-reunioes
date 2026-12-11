"""O acesso a dados traduz a falha do PostgREST num erro do domínio (issue #2500,
ADR 0120). Cada teste monta uma consulta cujo `execute` falha como o banco
falha, inclusive o `httpx.HTTPError` levantado dentro do `execute`, que o
`except APIError` antigo deixava passar cru."""

from __future__ import annotations

import httpx
import pytest
from postgrest.exceptions import APIError

from app.services import acesso_a_dados
from app.services.acesso_a_dados import BancoIndisponivel, Conflito, NaoEncontrado, Recusado


class _Consulta:
    """Uma consulta do PostgREST cujo `execute` devolve `data` ou levanta `erro`."""

    def __init__(self, *, data=None, erro: Exception | None = None):
        self._data = data
        self._erro = erro

    def execute(self):
        if self._erro is not None:
            raise self._erro
        return type("Resposta", (), {"data": self._data})()


def _api(codigo: str, mensagem: str = "falhou") -> APIError:
    return APIError({"code": codigo, "message": mensagem, "details": "", "hint": ""})


def test_consulta_que_da_certo_devolve_as_linhas():
    assert acesso_a_dados.executar(_Consulta(data=[{"id": 1}])) == [{"id": 1}]


def test_linha_que_nao_existe_vira_nao_encontrado():
    with pytest.raises(NaoEncontrado):
        acesso_a_dados.uma(_Consulta(data=[]))


def test_uma_devolve_a_primeira_linha():
    assert acesso_a_dados.uma(_Consulta(data=[{"id": 7}])) == {"id": 7}


def test_single_sem_linha_do_postgrest_vira_nao_encontrado():
    with pytest.raises(NaoEncontrado):
        acesso_a_dados.executar(_Consulta(erro=_api("PGRST116", "JSON object requested, multiple (or no) rows")))


def test_chave_repetida_vira_conflito():
    with pytest.raises(Conflito):
        acesso_a_dados.executar(_Consulta(erro=_api("23505", "duplicate key value violates unique constraint")))


def test_check_do_banco_vira_recusado_com_a_frase_do_banco():
    with pytest.raises(Recusado) as erro:
        acesso_a_dados.executar(_Consulta(erro=_api("23514", "A trilha do caso é uma cadeia")))
    assert erro.value.mensagem == "A trilha do caso é uma cadeia"


def test_recusa_da_rpc_vira_recusado_com_a_frase_da_rpc():
    with pytest.raises(Recusado) as erro:
        acesso_a_dados.executar(_Consulta(erro=_api("P0001", "Transição não permitida")))
    assert erro.value.mensagem == "Transição não permitida"


def test_api_error_de_outro_tipo_vira_banco_indisponivel():
    with pytest.raises(BancoIndisponivel):
        acesso_a_dados.executar(_Consulta(erro=_api("57014", "canceling statement due to statement timeout")))


def test_httpx_dentro_do_execute_vira_banco_indisponivel():
    with pytest.raises(BancoIndisponivel):
        acesso_a_dados.executar(_Consulta(erro=httpx.ReadTimeout("timed out")))


def test_o_erro_do_dominio_guarda_a_falha_original():
    original = _api("23505")
    with pytest.raises(Conflito) as erro:
        acesso_a_dados.executar(_Consulta(erro=original))
    assert erro.value.__cause__ is original


def test_erro_de_programacao_nao_vira_erro_do_banco():
    with pytest.raises(TypeError):
        acesso_a_dados.executar(_Consulta(erro=TypeError("bug no chamador")))


def test_e_conflito_reconhece_a_chave_repetida_de_qualquer_forma():
    """Os chamadores antigos (Rotina, aceite, Processo) perguntam ao módulo se a
    falha foi chave repetida, com o código ou só com a frase do Postgres."""
    com_codigo = Exception("x")
    com_codigo.code = "23505"
    assert acesso_a_dados.e_conflito(com_codigo)
    assert acesso_a_dados.e_conflito(RuntimeError("duplicate key value violates unique constraint"))
    assert not acesso_a_dados.e_conflito(_api("23514"))
    assert not acesso_a_dados.e_conflito(httpx.ConnectError("caiu"))
