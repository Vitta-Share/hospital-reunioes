"""Encaminhar ao Canal de Conduta pelo mesmo botão, com aceite de contato
(issue #2371, PRD #2367, ADR 0125, decisões 1, 3, 7 e 10).

Em "Validar e acionar", o ouvidor decide Encaminhar ou Descartar o Canal de
Conduta, como faz com o Núcleo. O Canal confere os Dados mínimos dele
(profissional citado, data, setor e fato) pela mesma janela, e com os dois
destinos os campos comuns aparecem uma vez. O nome e o contato de quem
manifestou só vão ao caso do Canal, cifrados, com o aceite da pessoa.

O banco é o dublê de `test_nsp_caso_vindo_da_ouvidoria`, com a chave do Canal
gerada na hora: o caso do Canal é cifrado de verdade.
"""

from __future__ import annotations

import base64
import json
import os
import secrets
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_nsp_caso_vindo_da_ouvidoria import (  # noqa: E402, F401
    SETOR_ID,
    _banco,
    _client,
    _paragrafo,
    _reset_rate_limiter,
    emails,
)
from test_ouvidoria_nucleo_seguranca_paciente import _caso, _validar  # noqa: E402

from app.config import settings  # noqa: E402
from app.services.conduta import cifra  # noqa: E402

NOME = "Joana da Silva"
CONTATO = "(31) 99999-0000"
TELEFONE = "31988887777"
MOTIVO = "O manifestante não lembra o dia."


@pytest.fixture(autouse=True)
def _chave_do_canal(monkeypatch):
    monkeypatch.setattr(settings, "conduta_chave_cifra", base64.b64encode(secrets.token_bytes(32)).decode())
    # O Canal fechado ao público, como hoje: a sinalização não depende dele.
    monkeypatch.setattr(settings, "conduta_canal_aberto", False)


def _em_classificacao(**overrides) -> dict:
    """O caso ainda sem área, com o que o Canal pede: o profissional, a data,
    o local e o relato. Quem manifestou se identificou e deixou contato."""
    base = {
        "status": "em_classificacao",
        "setor": "A definir",
        "gravidade": None,
        "setor_id": SETOR_ID,
        "local_informado": "Enfermaria do 4o andar",
        "manifestante_telefone": TELEFONE,
    }
    return _caso(**(base | overrides))


def _casos_do_canal(supabase) -> list[dict]:
    return supabase.tabelas.get("conduta_casos", [])


def _o_caso_do_canal(supabase) -> dict:
    casos = _casos_do_canal(supabase)
    assert len(casos) == 1
    return casos[0]


def _dados_do_caso(caso: dict) -> dict:
    return json.loads(cifra.decifrar_texto(caso["dados_minimos_cifrados"]))


def _movimentos(supabase) -> list[dict]:
    return supabase.tabelas.get("ouvidoria_movimentos", [])


def _conferir(client, *destinos: str) -> dict:
    busca = "&".join(f"destino={d}" for d in destinos)
    r = client.get(f"/api/ouvidoria/manifestacoes/uuid-7/dados-minimos?{busca}&setor=Recepcao")
    assert r.status_code == 200, r.text
    return r.json()


class TestEncaminharOuDescartar:
    def test_encaminhar_ao_canal_na_validacao_abre_o_caso_com_os_dados_minimos(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_em_classificacao()))

        r = _validar(client, conduta_decisao="confirmado")

        assert r.status_code == 200, r.text
        caso = _o_caso_do_canal(supabase)
        assert caso["origem"] == "ouvidoria"
        assert caso["manifestacao_id"] == "uuid-7"
        dados = _dados_do_caso(caso)
        assert dados["preenchidos"]["profissional"] == "Enfermeiro do plantao noturno"
        assert dados["preenchidos"]["data"] == "2026-08-13"
        assert dados["preenchidos"]["setor"] == "Enfermaria do 4o andar"

    def test_descartar_o_canal_sem_motivo_e_recusado_antes_de_qualquer_efeito(self, monkeypatch, emails):  # noqa: F811
        client, supabase = _client(monkeypatch, _banco(_em_classificacao()))

        r = _validar(client, conduta_decisao="descartado", conduta_motivo="  ")

        assert r.status_code == 422, r.text
        assert "Canal de Conduta" in r.json()["detail"]
        assert supabase.tabelas["ouvidoria_protocolos"][0]["status"] == "em_classificacao"
        assert _casos_do_canal(supabase) == []

    def test_descartar_o_canal_com_motivo_fica_na_trilha_e_nao_abre_caso(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_em_classificacao()))

        r = _validar(client, conduta_decisao="descartado", conduta_motivo="Grosseria, fica na Ouvidoria.")

        assert r.status_code == 200, r.text
        assert _casos_do_canal(supabase) == []
        trilha = " ".join(m.get("observacao") or "" for m in _movimentos(supabase))
        assert "Canal de Conduta descartado: Grosseria, fica na Ouvidoria." in trilha

    def test_sem_decisao_sobre_o_canal_nada_vai_ao_canal(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_em_classificacao()))

        r = _validar(client)

        assert r.status_code == 200, r.text
        assert _casos_do_canal(supabase) == []


class TestOProfissionalCitado:
    def test_sem_o_profissional_o_encaminhar_ao_canal_e_recusado(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_em_classificacao(profissionais=None)))

        r = _validar(client, conduta_decisao="confirmado")

        assert r.status_code == 422, r.text
        assert "Profissional citado" in r.json()["detail"]
        assert _casos_do_canal(supabase) == []

    @pytest.mark.parametrize(
        "profissional",
        ["Dr. Paulo Mendes", "Técnica de enfermagem", "Moça alta de cabelo preso", "Recepção, turno da noite"],
        ids=["nome", "funcao", "descricao", "setor-e-turno"],
    )
    def test_o_profissional_aceita_nome_funcao_descricao_ou_setor_e_turno(self, monkeypatch, profissional):
        client, supabase = _client(monkeypatch, _banco(_em_classificacao(profissionais=None)))

        r = _validar(
            client, conduta_decisao="confirmado", dados_minimos={"completados": {"profissional": profissional}}
        )

        assert r.status_code == 200, r.text
        assert _dados_do_caso(_o_caso_do_canal(supabase))["preenchidos"]["profissional"] == profissional


class TestOsDoisDestinos:
    def test_com_os_dois_destinos_a_data_o_setor_e_o_fato_aparecem_uma_vez(self, monkeypatch):
        caso = _em_classificacao(data_ocorrencia=None, local_informado=None, profissionais=None)
        caso["setor"] = None
        client, _ = _client(monkeypatch, _banco(caso))

        r = client.get("/api/ouvidoria/manifestacoes/uuid-7/dados-minimos?destino=nucleo&destino=canal")

        assert r.status_code == 200, r.text
        assert [c["campo"] for c in r.json()["faltando"]] == ["profissional", "data", "setor"]

    def test_nsp_e_canal_acionados_na_mesma_manifestacao(self, monkeypatch):
        caso = _em_classificacao(data_ocorrencia=None, nsp_sugerido=True)
        client, supabase = _client(monkeypatch, _banco(caso))

        r = _validar(
            client,
            nsp_decisao="confirmado",
            conduta_decisao="confirmado",
            dados_minimos={"nao_informados": {"data": MOTIVO}},
        )

        assert r.status_code == 200, r.text
        assert len(supabase.notificacoes_do_nucleo) == 1
        assert _dados_do_caso(_o_caso_do_canal(supabase))["nao_informados"] == {"data": MOTIVO}
        manifestacao = supabase.tabelas["ouvidoria_protocolos"][0]
        assert manifestacao["nsp_decisao"] == "confirmado"
        assert manifestacao["conduta_sinalizada_em"] is not None

    def test_a_manifestacao_segue_aberta_na_ouvidoria(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_em_classificacao()))

        assert _validar(client, conduta_decisao="confirmado").status_code == 200

        manifestacao = supabase.tabelas["ouvidoria_protocolos"][0]
        assert manifestacao["status"] == "aguardando_area"
        trilha = " ".join(m.get("observacao") or "" for m in _movimentos(supabase))
        assert "Encaminhado ao Canal de Conduta" in trilha


class TestAPerguntaDeContato:
    def test_a_pergunta_aparece_com_identificacao_e_contato(self, monkeypatch):
        client, _ = _client(monkeypatch, _banco(_em_classificacao()))

        assert _conferir(client, "canal")["pergunta_contato"] is True

    def test_no_anonimo_a_pergunta_nao_aparece(self, monkeypatch):
        client, _ = _client(monkeypatch, _banco(_em_classificacao(anonimo=True)))

        assert _conferir(client, "canal")["pergunta_contato"] is False

    def test_sem_contato_a_pergunta_nao_aparece(self, monkeypatch):
        caso = _em_classificacao(manifestante_contato=None, manifestante_telefone=None)
        client, _ = _client(monkeypatch, _banco(caso))

        assert _conferir(client, "canal")["pergunta_contato"] is False

    def test_so_o_nucleo_nao_pergunta_o_contato(self, monkeypatch):
        client, _ = _client(monkeypatch, _banco(_em_classificacao()))

        assert _conferir(client, "nucleo")["pergunta_contato"] is False


class TestAIdentidadeNoCasoDoCanal:
    def test_com_o_sim_o_caso_tem_o_nome_e_o_contato_cifrados(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_em_classificacao()))

        r = _validar(client, conduta_decisao="confirmado", conduta_aceite_contato=True)

        assert r.status_code == 200, r.text
        caso = _o_caso_do_canal(supabase)
        assert caso["relator_nome_cifrado"].startswith("v1:")
        assert caso["relator_contato_cifrado"].startswith("v1:")
        assert NOME not in repr(caso)
        assert cifra.decifrar_texto(caso["relator_nome_cifrado"]) == NOME
        contato = cifra.decifrar_texto(caso["relator_contato_cifrado"])
        assert CONTATO in contato
        assert TELEFONE in contato

    def test_com_o_nao_a_identidade_nao_aparece_no_caso(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_em_classificacao()))

        r = _validar(client, conduta_decisao="confirmado", conduta_aceite_contato=False)

        assert r.status_code == 200, r.text
        self._sem_identidade(supabase)

    def test_no_anonimo_a_identidade_nao_aparece_nem_com_o_sim(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_em_classificacao(anonimo=True)))

        r = _validar(client, conduta_decisao="confirmado", conduta_aceite_contato=True)

        assert r.status_code == 200, r.text
        self._sem_identidade(supabase)

    @staticmethod
    def _sem_identidade(supabase) -> None:
        caso = _o_caso_do_canal(supabase)
        assert caso.get("relator_nome_cifrado") is None
        assert caso.get("relator_contato_cifrado") is None
        decifrado = json.dumps(_dados_do_caso(caso), ensure_ascii=False)
        decifrado += cifra.decifrar_texto(caso["relato_cifrado"])
        tudo = repr(supabase.tabelas["conduta_casos"]) + repr(supabase.tabelas.get("conduta_trilha", [])) + decifrado
        for dado in (NOME, "Joana", CONTATO, TELEFONE):
            assert dado not in tudo


class TestOBotaoDoDossie:
    ROTA = "/api/ouvidoria/manifestacoes/uuid-7/canal-de-conduta"

    def test_o_botao_do_dossie_confere_os_dados_minimos_do_canal(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_em_classificacao(profissionais=None)))

        r = client.post(self.ROTA)

        assert r.status_code == 422, r.text
        assert "Profissional citado" in r.json()["detail"]
        assert _casos_do_canal(supabase) == []

    def test_o_botao_do_dossie_leva_o_completado_e_o_aceite(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_em_classificacao(profissionais=None)))

        r = client.post(
            self.ROTA,
            json={"dados_minimos": {"completados": {"profissional": "Técnica de enfermagem"}}, "aceite_contato": True},
        )

        assert r.status_code == 200, r.text
        caso = _o_caso_do_canal(supabase)
        assert _dados_do_caso(caso)["preenchidos"]["profissional"] == "Técnica de enfermagem"
        assert cifra.decifrar_texto(caso["relator_nome_cifrado"]) == NOME


class TestOKitDeConhecimento:
    def test_o_kit_da_ouvidoria_diz_o_comportamento_novo(self):
        trecho = _paragrafo("ouvidoria.md", "Encaminhado ao Canal de Conduta")
        for termo in (
            "Encaminhar ou Descartar",
            "profissional citado",
            "os campos comuns aparecem uma vez",
            "aceita ser procurado pelo Comitê de Conduta",
            "No caso anônimo a pergunta não aparece",
            "A manifestação segue aberta",
        ):
            assert termo in trecho, termo

    def test_o_kit_do_canal_de_conduta_diz_o_comportamento_novo(self):
        trecho = _paragrafo("canal-de-conduta.md", "Encaminhado ao Canal de Conduta")
        for termo in (
            "profissional citado, a data, o setor e o fato",
            "Só com o aceite",
            "nome e o contato de quem manifestou",
            "cifrados",
        ):
            assert termo in trecho, termo
