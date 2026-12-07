"""Encaminhar ao Núcleo com Dados mínimos (issue #2369, PRD #2367, ADR 0125).

O envio ao Núcleo, pela validação (com a sugestão do agente) ou pelo botão
Enviar ao NSP (sem ela), passa pela conferência dos Dados mínimos: com tudo
preenchido envia direto; faltando algo, a rota recusa antes de qualquer efeito
e a tela abre a janela COMPLETAR PARA ENCAMINHAR só com o que falta. A
notificação de origem Ouvidoria nasce com o paciente e com a lista do que
ficou "Não informado pelo manifestante", com o motivo, e a tela do caso no
Núcleo mostra os dois.

O banco é o dublê de `test_nsp_caso_vindo_da_ouvidoria`.
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_nsp_caso_vindo_da_ouvidoria import (  # noqa: E402, F401
    SETOR_ID,
    _banco,
    _client,
    _paragrafo,
    _reset_rate_limiter,
    emails,
)
from test_ouvidoria_nucleo_seguranca_paciente import _caso, _caso_apontado, _validar  # noqa: E402

MOTIVO = "O manifestante não lembra o dia."
VELHA = "22222222-2222-2222-2222-222222222222"


def _enviar(client, dados_minimos: dict | None = None):
    corpo = None if dados_minimos is None else {"dados_minimos": dados_minimos}
    return client.post("/api/ouvidoria/manifestacoes/uuid-7/nsp", json=corpo)


def _sem_data(**overrides) -> dict:
    return _caso(setor_id=SETOR_ID, data_ocorrencia=None, **overrides)


def _ciencias(supabase) -> list[dict]:
    return [a for a in supabase.tabelas.get("ouvidoria_acionamentos", []) if a.get("motivo_ciencia") == "nsp"]


def _paciente_gravado(supabase) -> dict:
    pacientes = supabase.tabelas.get("nsp_pacientes_da_notificacao", [])
    assert len(pacientes) == 1
    return pacientes[0]


class TestEnviaDiretoComTudoPreenchido:
    def test_com_os_dados_minimos_completos_o_envio_sai_sem_janela(self, monkeypatch):
        client, supabase = _client(monkeypatch)

        r = _enviar(client)

        assert r.status_code == 200, r.text
        assert len(supabase.notificacoes_do_nucleo) == 1
        assert len(_ciencias(supabase)) == 1

    def test_a_conferencia_nao_pede_nada_quando_esta_tudo_la(self, monkeypatch):
        client, _ = _client(monkeypatch)

        r = client.get("/api/ouvidoria/manifestacoes/uuid-7/dados-minimos?destino=nucleo")

        assert r.status_code == 200, r.text
        assert r.json()["faltando"] == []


class TestFaltandoAlgo:
    def test_a_conferencia_lista_so_o_que_falta_com_a_dica(self, monkeypatch):
        client, _ = _client(monkeypatch, _banco(_sem_data()))

        r = client.get("/api/ouvidoria/manifestacoes/uuid-7/dados-minimos?destino=nucleo")

        assert r.status_code == 200, r.text
        faltando = r.json()["faltando"]
        assert [c["campo"] for c in faltando] == ["data"]
        assert faltando[0]["rotulo"] == "Data ou período"
        assert "noite de 12/11" in faltando[0]["dica"]

    def test_a_conferencia_da_validacao_considera_o_setor_escolhido_na_tela(self, monkeypatch):
        caso = _caso_apontado(setor_id=None, local_informado=None)
        caso["setor"] = None
        client, _ = _client(monkeypatch, _banco(caso))

        sem_setor = client.get("/api/ouvidoria/manifestacoes/uuid-7/dados-minimos?destino=nucleo")
        com_setor = client.get("/api/ouvidoria/manifestacoes/uuid-7/dados-minimos?destino=nucleo&setor=Recepcao")

        assert [c["campo"] for c in sem_setor.json()["faltando"]] == ["setor"]
        assert com_setor.json()["faltando"] == []

    def test_enviar_sem_completar_e_recusado_antes_de_qualquer_efeito(self, monkeypatch, emails):  # noqa: F811
        client, supabase = _client(monkeypatch, _banco(_sem_data()))

        r = _enviar(client)

        assert r.status_code == 422, r.text
        assert "Data ou período" in r.json()["detail"]
        assert supabase.notificacoes_do_nucleo == []
        assert _ciencias(supabase) == []
        assert supabase.tabelas["ouvidoria_protocolos"][0]["nsp_decisao"] is None
        assert emails == []

    def test_nao_informado_sem_motivo_continua_bloqueando(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_sem_data()))

        r = _enviar(client, {"nao_informados": {"data": "  "}})

        assert r.status_code == 422, r.text
        assert supabase.notificacoes_do_nucleo == []

    def test_nao_informado_com_motivo_libera_e_chega_ao_nucleo_com_o_motivo(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_sem_data()))

        r = _enviar(client, {"nao_informados": {"data": MOTIVO}})

        assert r.status_code == 200, r.text
        notificacao = supabase.notificacoes_do_nucleo[0]
        assert notificacao["dados_da_ouvidoria"]["nao_informados"] == {"data": MOTIVO}
        assert "data" in notificacao["nao_informados"]

    def test_a_data_completada_aceita_periodo_aproximado(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_sem_data()))

        r = _enviar(client, {"completados": {"data": "noite de 12/11"}})

        assert r.status_code == 200, r.text
        assert supabase.notificacoes_do_nucleo[0]["dados_da_ouvidoria"]["completados"]["data"] == "noite de 12/11"


class TestPaciente:
    def test_o_paciente_chega_ao_nucleo_com_nome_e_nascimento(self, monkeypatch):
        client, supabase = _client(monkeypatch)

        assert _enviar(client).status_code == 200

        paciente = _paciente_gravado(supabase)
        assert paciente["notificacao_id"] == supabase.notificacoes_do_nucleo[0]["id"]
        assert paciente["nome"] == "Ana Maria Souza"
        assert paciente["nascimento"] == "1948-03-02"
        assert supabase.notificacoes_do_nucleo[0]["envolveu_paciente"] is True

    def test_o_paciente_pelo_numero_do_atendimento(self, monkeypatch):
        caso = _caso(setor_id=SETOR_ID, paciente_nome=None, paciente_nascimento=None)
        client, supabase = _client(monkeypatch, _banco(caso))

        r = _enviar(client, {"completados": {"paciente": {"atendimento": "A-123456"}}})

        assert r.status_code == 200, r.text
        assert _paciente_gravado(supabase)["atendimento"] == "A-123456"

    def test_paciente_nao_informado_nao_grava_paciente_e_leva_o_motivo(self, monkeypatch):
        caso = _caso(setor_id=SETOR_ID, paciente_nome=None, paciente_nascimento=None)
        client, supabase = _client(monkeypatch, _banco(caso))

        r = _enviar(client, {"nao_informados": {"paciente": "Ligação anônima de um visitante."}})

        assert r.status_code == 200, r.text
        assert supabase.tabelas.get("nsp_pacientes_da_notificacao", []) == []
        notificacao = supabase.notificacoes_do_nucleo[0]
        assert notificacao["dados_da_ouvidoria"]["nao_informados"] == {"paciente": "Ligação anônima de um visitante."}


class TestNaValidacao:
    def test_confirmar_na_validacao_sem_os_dados_minimos_e_recusado_antes_de_qualquer_efeito(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_caso_apontado(setor_id=SETOR_ID, data_ocorrencia=None)))

        r = _validar(client, nsp_decisao="confirmado")

        assert r.status_code == 422, r.text
        assert supabase.notificacoes_do_nucleo == []
        assert supabase.tabelas["ouvidoria_protocolos"][0]["status"] == "em_classificacao"

    def test_confirmar_na_validacao_com_o_que_faltava_completado_envia(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_caso_apontado(setor_id=SETOR_ID, data_ocorrencia=None)))

        r = _validar(client, nsp_decisao="confirmado", dados_minimos={"nao_informados": {"data": MOTIVO}})

        assert r.status_code == 200, r.text
        assert supabase.notificacoes_do_nucleo[0]["dados_da_ouvidoria"]["nao_informados"] == {"data": MOTIVO}

    def test_descartar_nao_confere_os_dados_minimos(self, monkeypatch):
        client, supabase = _client(monkeypatch, _banco(_caso_apontado(setor_id=SETOR_ID, data_ocorrencia=None)))

        r = _validar(client, nsp_decisao="descartado", nsp_motivo="Não é incidente.")

        assert r.status_code == 200, r.text
        assert supabase.notificacoes_do_nucleo == []


class TestNaTelaDoNucleo:
    def test_o_caso_no_nucleo_mostra_o_paciente_e_o_que_ficou_nao_informado(self, monkeypatch):
        recursos = ("casos", "paciente_da_notificacao")
        client, supabase = _client(monkeypatch, _banco(_sem_data()), recursos=recursos)
        assert _enviar(client, {"nao_informados": {"data": MOTIVO}}).status_code == 200

        r = client.get(f"/api/nsp/notificacoes/{supabase.notificacoes_do_nucleo[0]['id']}")

        assert r.status_code == 200, r.text
        caso = r.json()
        assert caso["paciente"]["nome"] == "Ana Maria Souza"
        assert caso["paciente"]["nascimento"] == "1948-03-02"
        assert caso["dados_da_ouvidoria"]["nao_informados"] == [
            {"campo": "data", "rotulo": "Data ou período", "motivo": MOTIVO}
        ]

    def test_a_notificacao_de_antes_da_entrega_abre_como_antes(self, monkeypatch):
        recursos = ("casos", "paciente_da_notificacao")
        client, supabase = _client(monkeypatch, recursos=recursos)
        supabase.tabelas["nsp_notificacoes"] = [
            {
                "id": VELHA,
                "protocolo": "NSP-2026-0001",
                "estado": "recebida",
                "origem": "ouvidoria",
                "manifestacao_id": "uuid-7",
                "relato": "Relato antigo.",
                "setor_id": SETOR_ID,
                "data_ocorrencia": "2026-08-10",
                "anonimo": False,
                "criado_em": "2026-08-17T13:00:00+00:00",
            }
        ]

        r = client.get(f"/api/nsp/notificacoes/{VELHA}")

        assert r.status_code == 200, r.text
        assert r.json()["dados_da_ouvidoria"] == {"completados": {}, "nao_informados": []}

    def test_o_caso_ja_enviado_antes_da_entrega_nao_pede_os_dados_de_novo(self, monkeypatch):
        caso = _caso_apontado(setor_id=SETOR_ID, data_ocorrencia=None, nsp_decisao="confirmado")
        client, supabase = _client(monkeypatch, _banco(caso))

        r = _validar(client)

        assert r.status_code == 200, r.text
        assert supabase.notificacoes_do_nucleo == []


class TestOKitDeConhecimento:
    def test_o_kit_da_ouvidoria_diz_que_o_encaminhar_confere_os_dados_minimos(self):
        trecho = _paragrafo("ouvidoria.md", "Recebido pelo NSP")
        for termo in (
            "Com ou sem a sugestão do agente, todo envio ao Núcleo confere antes os Dados mínimos",
            "nome e data de nascimento, ou o número do atendimento",
            "com tudo preenchido o envio sai direto",
            "COMPLETAR PARA ENCAMINHAR só com os campos que faltam",
            "período aproximado",
            "Não informado pelo manifestante",
            "o botão só fica bloqueado com campo sem valor e sem essa marca",
            "Nunca se pede dano ou consequência ao ouvidor",
            "Os casos enviados antes disso não mudam",
        ):
            assert termo in trecho, termo

    def test_o_kit_de_seguranca_do_paciente_diz_que_o_caso_chega_com_o_paciente_e_os_nao_informados(self):
        trecho = _paragrafo("seguranca-do-paciente.md", "Veio da Ouvidoria")
        for termo in (
            "também traz o paciente (nome e data de nascimento, ou o número do atendimento)",
            "mesmo quando é ele quem manifesta",
            "a lista do que ficou como não informado pelo manifestante, cada item com o motivo",
            "Os casos mandados antes disso continuam como estavam",
        ):
            assert termo in trecho, termo
