"""O módulo da Manifestação, testado pela própria interface (issue #2487, PRD
#2491, ADR 0120).

Acionar a área, dar ciência do elogio, mandar ao Núcleo de Segurança do
Paciente e, desde a issue #2502, pausar, retomar e redirecionar, chamados
direto no módulo com o banco em memória da casa e o relógio
parado: sem `TestClient` e sem trocar `get_participante_for_user`. A recusa sai
como erro do domínio, com a frase da tela; o status HTTP é do router, e os
testes de rota (`test_ouvidoria_validacao_acionamento` e os vizinhos) seguem
conferindo a tradução.
"""

from __future__ import annotations

import datetime as dt
from types import SimpleNamespace

import httpx
import pytest
from banco_em_memoria import Banco
from fastapi import BackgroundTasks
from postgrest.exceptions import APIError

from app.services import ouvidoria_manifestacao, relogio
from app.services.ouvidoria_manifestacao import (
    AtoRecusado,
    FalhaNoAto,
    ForaDoAr,
    ManifestacaoNaoEncontrada,
    PedidoIncompleto,
)

# Terça, 14h em Brasília: dentro do expediente, longe de feriado.
AGORA = dt.datetime(2026, 8, 25, 17, 0, tzinfo=dt.UTC)
OUVIDOR = {"id": "P10", "nome_completo": "Marta Ouvidora", "perfil_ouvidoria": "ouvidor"}
CASO = "uuid-7"
EXTRATO = "Paciente aguardou mais de duas horas na recepcao. Pedimos o retorno da area sobre o atendimento."
NUCLEO = "Nucleo de Seguranca do Paciente"


def _caso(**mudancas) -> dict:
    caso = {
        "id": CASO,
        "protocolo": "2026-0007",
        "status": "em_classificacao",
        "setor": "A definir",
        "tipo_manifestacao": None,
        "sigilo_reforcado": False,
        "gravidade": None,
        "contato_em": "2026-08-14T19:50:00+00:00",
        "data_abertura": "2026-08-14",
        "prazo_conclusivo_em": None,
        "anonimizada_em": None,
        "apagamento_pedido_em": None,
        "nsp_sugerido": False,
        "nsp_decisao": None,
        # Os Dados mínimos do Encaminhar ao Núcleo (#2369).
        "relato_integral": "A paciente caiu do leito na madrugada.",
        "paciente_nome": "Ana Maria Souza",
        "paciente_nascimento": "1948-03-02",
        "data_ocorrencia": "2026-08-13",
        "local_informado": "Quarto 412",
    }
    caso.update(mudancas)
    return caso


def _titular(setor: str, email: str) -> dict:
    return {
        "id": f"resp-{email}",
        "setor": setor,
        "papel": "titular",
        "nome": "Carlos Titular",
        "email": email,
        "vigencia_inicio": "2026-01-01",
        "vigencia_fim": None,
    }


def _transicionar(banco: Banco, p: dict):
    """A RPC `ouvidoria_transicionar` em memória: move o estado e grava o
    Movimento, como a função do banco."""
    [caso] = [c for c in banco.tabelas["ouvidoria_protocolos"] if c["id"] == p["p_manifestacao_id"]]
    banco.tabelas.setdefault("ouvidoria_movimentos", []).append(
        {
            "manifestacao_id": caso["id"],
            "estado_anterior": caso["status"],
            "estado_novo": p["p_estado_novo"],
            "autor_id": p["p_autor_id"],
            "observacao": p["p_observacao"],
        }
    )
    caso["status"] = p["p_estado_novo"]
    return [dict(caso)]


def _banco(caso: dict | None = None, *, responsaveis: list[dict] | None = None) -> Banco:
    return Banco(
        {
            "ouvidoria_protocolos": [caso or _caso()],
            "setores": [
                {"id": "s1", "nome": "Recepcao", "ativo": True},
                {"id": "s2", "nome": NUCLEO, "ativo": True},
            ],
            "ouvidoria_setor_responsaveis": (
                responsaveis
                if responsaveis is not None
                else [_titular("Recepcao", "carlos@hsm.br"), _titular(NUCLEO, "nsp@hsm.br")]
            ),
            "ouvidoria_prazos": [
                {"gravidade": "medio", "marco": "area_resposta", "valor": 5, "unidade": "dias_uteis"},
                {"gravidade": "medio", "marco": "conclusiva", "valor": 20, "unidade": "dias_uteis"},
            ],
            "ouvidoria_config": [{"id": True, "nsp_setor": NUCLEO}],
            "participantes": [],
        },
        funcoes={"ouvidoria_transicionar": _transicionar},
    )


def _pedido(**mudancas) -> SimpleNamespace:
    pedido = {
        "tipo_manifestacao": "reclamacao",
        "categoria": None,
        "sigilo_reforcado": None,
        "setor": "Recepcao",
        "gravidade": "medio",
        "observacao": None,
        "extrato_para_o_setor": EXTRATO,
        "nsp_decisao": None,
        "nsp_motivo": None,
    }
    pedido.update(mudancas)
    return SimpleNamespace(**pedido)


def _o_caso(banco: Banco) -> dict:
    [caso] = banco.tabelas["ouvidoria_protocolos"]
    return caso


def _gatilhos(banco: Banco) -> list[str]:
    return [n["gatilho"] for n in banco.tabelas.get("ouvidoria_notificacoes", [])]


@pytest.fixture(autouse=True)
def _parado(relogio_parado, transporte_falso):
    """O relógio parado em AGORA, e nenhum email sai de verdade."""
    relogio_parado(AGORA)
    transporte_falso.responde(lambda *_a, **_kw: True)


def _validar(banco: Banco, pedido: SimpleNamespace | None = None) -> dict:
    return ouvidoria_manifestacao.validar_e_acionar(
        banco, OUVIDOR, CASO, pedido or _pedido(), relogio.agora(), BackgroundTasks()
    )


# =====================================================================
# Acionar a área
# =====================================================================


class TestAcionarAArea:
    def test_acionar_leva_o_caso_a_area_com_prazo_e_avisa_o_responsavel(self):
        banco = _banco()

        dossie = _validar(banco)

        caso = _o_caso(banco)
        assert caso["status"] == "aguardando_area"
        assert caso["setor"] == "Recepcao"
        # Cinco dias úteis a partir da terça 25/08, 14h em Brasília.
        assert caso["prazo_area_em"].startswith("2026-09-01")
        assert caso["validada_por"] == "P10"
        assert _gatilhos(banco) == ["nova_demanda"]
        assert dossie["status"] == "aguardando_area"
        assert dossie["setor"] == "Recepcao"

    def test_o_caso_que_ja_esta_com_a_area_e_recusado_com_a_frase_da_tela(self):
        banco = _banco(_caso(status="aguardando_area", setor="Recepcao"))

        with pytest.raises(AtoRecusado) as recusa:
            _validar(banco)

        assert recusa.value.frase.startswith("Este caso já está com a área.")
        assert _gatilhos(banco) == []

    def test_o_caso_apagado_nao_e_acionado(self):
        banco = _banco(_caso(anonimizada_em="2026-08-20T10:00:00+00:00"))

        with pytest.raises(AtoRecusado):
            _validar(banco)

        assert _o_caso(banco)["status"] == "em_classificacao"

    def test_o_setor_sem_titular_nem_gestor_recusa_antes_de_qualquer_efeito(self):
        banco = _banco(responsaveis=[])

        with pytest.raises(AtoRecusado) as recusa:
            _validar(banco)

        assert recusa.value.frase == (
            "O setor Recepcao não tem titular nem gestor vigente. Cadastre o responsável antes de acionar a área."
        )
        assert _o_caso(banco)["status"] == "em_classificacao"

    def test_o_acionamento_sem_extrato_e_pedido_incompleto(self):
        with pytest.raises(PedidoIncompleto) as recusa:
            _validar(_banco(), _pedido(extrato_para_o_setor=None))

        assert recusa.value.frase.startswith("O acionamento exige o extrato para o setor.")

    def test_a_manifestacao_que_nao_existe(self):
        with pytest.raises(ManifestacaoNaoEncontrada) as recusa:
            ouvidoria_manifestacao.validar_e_acionar(
                _banco(), OUVIDOR, "outra", _pedido(), relogio.agora(), BackgroundTasks()
            )

        assert recusa.value.frase == "Manifestação não encontrada"

    @pytest.mark.parametrize("operacao", ["validar", "enviar"])
    def test_a_leitura_da_manifestacao_sem_resposta_e_fora_do_ar_e_nao_caso_inexistente(self, operacao):
        banco = _banco()
        original = banco.table

        def _tabela(nome):
            if nome == "ouvidoria_protocolos":
                raise httpx.ReadTimeout("a resposta não voltou no tempo")
            return original(nome)

        banco.table = _tabela

        with pytest.raises(ForaDoAr) as falha:
            _validar(banco) if operacao == "validar" else _enviar(banco)

        assert falha.value.frase == "Não foi possível ler a manifestação agora. Tente de novo em instantes."

    def test_a_leitura_que_o_banco_recusa_segue_como_caso_inexistente(self):
        banco = _banco()
        original = banco.table

        def _tabela(nome):
            if nome == "ouvidoria_protocolos":
                raise APIError({"code": "22P02", "message": "invalid input syntax for type uuid"})
            return original(nome)

        banco.table = _tabela

        with pytest.raises(ManifestacaoNaoEncontrada):
            _validar(banco)

    def test_a_transicao_que_o_banco_recusa_volta_como_recusa_do_dominio(self):
        banco = _banco()

        def _recusa(_banco, _p):
            raise APIError({"code": "23514", "message": "Transicao invalida"})

        banco.funcoes["ouvidoria_transicionar"] = _recusa

        with pytest.raises(AtoRecusado) as recusa:
            _validar(banco)

        assert recusa.value.frase == "Transição recusada"
        assert "prazo_area_em" not in _o_caso(banco)

    def test_o_timeout_da_transicao_vira_falha_do_ato(self):
        banco = _banco()

        def _sem_resposta(_banco, _p):
            raise httpx.ReadTimeout("a resposta não voltou no tempo")

        banco.funcoes["ouvidoria_transicionar"] = _sem_resposta

        with pytest.raises(FalhaNoAto) as falha:
            _validar(banco)

        assert falha.value.frase == "Erro ao acionar a área"


# =====================================================================
# Ciência do elogio
# =====================================================================


class TestCienciaDoElogio:
    def test_o_elogio_vai_ao_setor_so_para_ciencia_sem_prazo(self):
        banco = _banco()

        dossie = _validar(banco, _pedido(tipo_manifestacao="elogio", gravidade="baixo"))

        caso = _o_caso(banco)
        assert caso["status"] == "aguardando_area"
        assert caso["prazo_area_em"] is None
        [ciencia] = banco.tabelas["ouvidoria_acionamentos"]
        assert ciencia["motivo_ciencia"] == "elogio"
        assert ciencia["setor"] == "Recepcao"
        assert _gatilhos(banco) == ["ciencia_elogio"]
        assert dossie["prazo_area_em"] is None

    def test_a_falha_ao_gravar_a_ciencia_diz_que_o_elogio_nao_foi_enviado(self):
        banco = _banco()
        banco.unicas["ouvidoria_acionamentos"] = ("manifestacao_id",)
        banco.tabelas["ouvidoria_acionamentos"] = [{"manifestacao_id": CASO, "motivo_ciencia": "elogio"}]

        with pytest.raises(FalhaNoAto) as falha:
            _validar(banco, _pedido(tipo_manifestacao="elogio", gravidade="baixo"))

        assert falha.value.frase == (
            "O caso mudou de estado, mas o elogio não foi enviado ao setor. Confira a manifestação no painel."
        )


# =====================================================================
# Mandar ao Núcleo
# =====================================================================


def _enviar(banco: Banco) -> dict:
    return ouvidoria_manifestacao.enviar_ao_nucleo(banco, OUVIDOR, CASO, relogio.agora(), BackgroundTasks())


class TestMandarAoNucleo:
    def test_o_caso_vai_ao_nucleo_sem_mudar_de_estado(self):
        banco = _banco(_caso(status="aguardando_area", gravidade="alto"))

        resposta = _enviar(banco)

        assert resposta["nsp_decisao"] == "confirmado"
        assert resposta["setor"] == NUCLEO
        assert _o_caso(banco)["status"] == "aguardando_area"
        assert _o_caso(banco)["nsp_decisao"] == "confirmado"

    def test_o_caso_ja_enviado_e_recusado(self):
        banco = _banco(_caso(nsp_decisao="confirmado"))

        with pytest.raises(AtoRecusado) as recusa:
            _enviar(banco)

        assert recusa.value.frase == "Este caso já foi enviado ao Núcleo de Segurança do Paciente."

    def test_sem_o_setor_do_nucleo_configurado_nada_e_enviado(self):
        banco = _banco()
        banco.tabelas["ouvidoria_config"] = [{"id": True, "nsp_setor": None}]

        with pytest.raises(AtoRecusado) as recusa:
            _enviar(banco)

        assert recusa.value.frase.startswith("O setor do Núcleo de Segurança do Paciente não está configurado.")
        assert _o_caso(banco)["nsp_decisao"] is None

    def test_a_configuracao_fora_do_ar_e_fora_do_ar(self):
        banco = _banco()
        original = banco.table

        def _tabela(nome):
            if nome == "ouvidoria_config":
                raise httpx.ConnectError("sem conexão")
            return original(nome)

        banco.table = _tabela

        with pytest.raises(ForaDoAr):
            _enviar(banco)

    def test_validar_com_o_envio_confirmado_manda_ao_nucleo_e_aciona_a_area(self):
        banco = _banco(_caso(nsp_sugerido=True))

        _validar(banco, _pedido(nsp_decisao="confirmado"))

        caso = _o_caso(banco)
        assert caso["nsp_decisao"] == "confirmado"
        assert caso["status"] == "aguardando_area"

    def test_validar_o_caso_apontado_sem_decidir_sobre_o_nucleo_e_recusado(self):
        banco = _banco(_caso(nsp_sugerido=True))

        with pytest.raises(PedidoIncompleto) as recusa:
            _validar(banco)

        assert recusa.value.frase.startswith("O agente apontou este caso ao Núcleo de Segurança do Paciente.")
        assert _o_caso(banco)["status"] == "em_classificacao"


# =====================================================================
# Pausar e retomar (issue #2502)
# =====================================================================

# Sexta 28/08, 15h em Brasília: duas horas antes do fechamento do expediente.
PRAZO_DA_AREA = "2026-08-28T18:00:00+00:00"
# Terça 25/08, 10h em Brasília: quatro horas úteis antes de AGORA.
PAUSOU_AS_DEZ = "2026-08-25T13:00:00+00:00"


def _na_area(**mudancas) -> dict:
    na_area = {
        "status": "aguardando_area",
        "setor": "Recepcao",
        "prazo_area_em": PRAZO_DA_AREA,
        "pausada_em": None,
        "minutos_pausados": 0,
        "reaberta_em": None,
    }
    return _caso(**(na_area | mudancas))


def _transicao(estado: str, **mudancas) -> SimpleNamespace:
    pedido = {"estado": estado, "observacao": None, "desfecho": None, "desfecho_descricao": None}
    pedido.update(mudancas)
    return SimpleNamespace(**pedido)


def _mover(banco: Banco, pedido: SimpleNamespace) -> dict:
    return ouvidoria_manifestacao.mover_de_estado(banco, OUVIDOR, CASO, pedido, relogio.agora(), BackgroundTasks())


class TestPausarERetomar:
    def test_pausar_carimba_a_hora_da_pausa_e_deixa_o_prazo_onde_esta(self):
        banco = _banco(_na_area())

        dossie = _mover(banco, _transicao("aguardando_manifestante", observacao="Pedimos o numero do prontuario"))

        caso = _o_caso(banco)
        assert caso["status"] == "aguardando_manifestante"
        assert caso["pausada_em"] == "2026-08-25T17:00:00+00:00"
        assert caso["prazo_area_em"] == PRAZO_DA_AREA
        assert dossie["status"] == "aguardando_manifestante"

    def test_pausar_sem_dizer_o_que_falta_e_pedido_incompleto(self):
        banco = _banco(_na_area())

        with pytest.raises(PedidoIncompleto):
            _mover(banco, _transicao("aguardando_manifestante"))

        assert _o_caso(banco)["status"] == "aguardando_area"
        assert _o_caso(banco)["pausada_em"] is None

    def test_retomar_devolve_a_area_o_expediente_que_ficou_parado(self):
        banco = _banco(_na_area(status="aguardando_manifestante", pausada_em=PAUSOU_AS_DEZ, minutos_pausados=30))

        _mover(banco, _transicao("aguardando_area"))

        caso = _o_caso(banco)
        assert caso["status"] == "aguardando_area"
        assert caso["pausada_em"] is None
        # Das 10h às 14h de terça: 240 minutos úteis, somados aos 30 de antes.
        assert caso["minutos_pausados"] == 270
        # Sobravam 2h na sexta; as outras 2h caem na segunda 31/08, das 8h às 10h.
        assert caso["prazo_area_em"] == "2026-08-31T13:00:00+00:00"

    def test_o_prazo_que_estourou_antes_da_pausa_nao_anda_na_retomada(self):
        banco = _banco(
            _na_area(
                status="aguardando_manifestante",
                prazo_area_em="2026-08-24T18:00:00+00:00",
                pausada_em=PAUSOU_AS_DEZ,
            )
        )

        _mover(banco, _transicao("aguardando_area"))

        caso = _o_caso(banco)
        assert caso["prazo_area_em"] == "2026-08-24T18:00:00+00:00"
        assert caso["minutos_pausados"] == 240

    def test_encerrar_sem_retorno_sem_as_tentativas_de_contato_e_recusado(self):
        banco = _banco(_na_area(status="aguardando_manifestante", pausada_em=PAUSOU_AS_DEZ))

        with pytest.raises(PedidoIncompleto) as recusa:
            _mover(
                banco,
                _transicao(
                    "encerrado",
                    desfecho="sem_retorno_do_manifestante",
                    desfecho_descricao="Sem retorno apos as tentativas",
                ),
            )

        assert recusa.value.frase.startswith("Encerrar por sem retorno exige duas tentativas de contato")
        assert _o_caso(banco)["status"] == "aguardando_manifestante"

    def test_tirar_o_caso_da_area_pela_transicao_e_recusado(self):
        banco = _banco(_na_area())

        with pytest.raises(AtoRecusado) as recusa:
            _mover(banco, _transicao("em_classificacao", observacao="area errada"))

        assert recusa.value.frase.startswith("Tirar o caso da área não é transição de estado")
        assert _o_caso(banco)["status"] == "aguardando_area"

    def test_o_caso_apagado_nao_muda_de_estado(self):
        banco = _banco(_na_area(anonimizada_em="2026-08-20T10:00:00+00:00"))

        with pytest.raises(AtoRecusado):
            _mover(banco, _transicao("aguardando_manifestante", observacao="Pedimos o numero do prontuario"))

        assert _o_caso(banco)["status"] == "aguardando_area"


# =====================================================================
# Redirecionar (issue #2502)
# =====================================================================


def _banco_com_farmacia(caso: dict) -> Banco:
    banco = _banco(caso)
    banco.tabelas["setores"].append({"id": "s3", "nome": "Farmacia", "ativo": True})
    banco.tabelas["ouvidoria_setor_responsaveis"].append(_titular("Farmacia", "ana@hsm.br"))
    return banco


def _redirecionar(banco: Banco, **mudancas) -> dict:
    pedido = _pedido(setor="Farmacia", motivo="O atendimento foi na farmacia, nao na recepcao")
    for chave, valor in mudancas.items():
        setattr(pedido, chave, valor)
    return ouvidoria_manifestacao.redirecionar(banco, OUVIDOR, CASO, pedido, relogio.agora())


class TestRedirecionar:
    def test_o_caso_sai_da_area_antiga_e_entra_na_nova_com_o_motivo_na_trilha(self):
        banco = _banco_com_farmacia(_na_area(respondida_em=None, respondida_por_nome=None, area_estourou_em=None))

        dossie = _redirecionar(banco)

        caso = _o_caso(banco)
        assert caso["status"] == "aguardando_area"
        assert caso["setor"] == "Farmacia"
        saida, entrada = banco.tabelas["ouvidoria_movimentos"]
        assert (saida["estado_anterior"], saida["estado_novo"]) == ("aguardando_area", "em_classificacao")
        assert saida["observacao"] == (
            "Redirecionado pelo ouvidor (de Recepcao): O atendimento foi na farmacia, nao na recepcao"
        )
        assert entrada["estado_novo"] == "aguardando_area"
        assert dossie["setor"] == "Farmacia"

    def test_redirecionar_para_a_area_que_ja_esta_com_o_caso_e_recusado(self):
        banco = _banco_com_farmacia(_na_area())

        with pytest.raises(AtoRecusado) as recusa:
            _redirecionar(banco, setor="Recepcao")

        assert recusa.value.frase == ouvidoria_manifestacao.RECUSA_DA_MESMA_AREA
        assert _o_caso(banco)["prazo_area_em"] == PRAZO_DA_AREA

    def test_redirecionar_sem_motivo_e_pedido_incompleto(self):
        banco = _banco_com_farmacia(_na_area())

        with pytest.raises(PedidoIncompleto):
            _redirecionar(banco, motivo="   ")

        assert _o_caso(banco)["setor"] == "Recepcao"

    def test_o_caso_em_classificacao_nao_e_redirecionado(self):
        banco = _banco_com_farmacia(_caso())

        with pytest.raises(AtoRecusado):
            _redirecionar(banco)

        assert _o_caso(banco)["status"] == "em_classificacao"

    def test_a_area_nova_sem_responsavel_recusa_antes_de_parar_o_relogio(self):
        banco = _banco(_na_area())
        banco.tabelas["setores"].append({"id": "s3", "nome": "Farmacia", "ativo": True})

        with pytest.raises(AtoRecusado) as recusa:
            _redirecionar(banco)

        assert recusa.value.frase.startswith("O setor Farmacia não tem titular nem gestor vigente.")
        assert _o_caso(banco)["prazo_area_em"] == PRAZO_DA_AREA
        assert banco.tabelas.get("ouvidoria_movimentos", []) == []
