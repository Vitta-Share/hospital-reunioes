"""Os Dados mínimos da notificação (issue #2527, ADR 0119 decisões 1, 2 e 8).

Regra única do app: cada campo sai informado, "não informado" (marcado por
quem enviou) ou ausente, e cada origem diz se aceita o conjunto. O QR exige
informado em tudo; a Ouvidoria aceita "não informado"; a designação só olha
setor, data e paciente. Só dado fictício.
"""

from __future__ import annotations

import pytest

from app.services.seguranca_do_paciente import dados_minimos
from app.services.seguranca_do_paciente.dados_minimos import AUSENTE, INFORMADO, NAO_INFORMADO

PACIENTE_FICTICIO = {"nome": "Paciente Fictício", "leito": "", "atendimento": ""}


def _completa(**mudancas) -> dict:
    notificacao = {
        "relato": "Paciente fictício escorregou ao sair do leito.",
        "setor_id": "00000000-0000-0000-0000-0000000000aa",
        "data_ocorrencia": "2026-12-01",
        "turno": "noite",
        "envolveu_paciente": True,
        "chegou_ao_paciente": "com_dano",
        "grave_ou_morte": False,
        "nao_informados": [],
    }
    notificacao.update(mudancas)
    return notificacao


def _avaliar(notificacao: dict, origem: str, paciente: dict | None = PACIENTE_FICTICIO):
    return dados_minimos.avaliar(notificacao, origem, paciente=paciente)


def test_notificacao_completa_tem_todos_os_campos_informados():
    avaliacao = _avaliar(_completa(), "qr")
    assert avaliacao.estados == {
        "o_que_aconteceu": INFORMADO,
        "setor": INFORMADO,
        "data": INFORMADO,
        "plantao": INFORMADO,
        "paciente": INFORMADO,
        "ate_onde_chegou": INFORMADO,
        "gravidade": INFORMADO,
    }
    assert avaliacao.faltam == []


# (campo, o que muda na notificação, o paciente) para deixar só aquele campo ausente.
SEM_O_CAMPO = [
    ("o_que_aconteceu", {"relato": "   "}, PACIENTE_FICTICIO),
    ("setor", {"setor_id": None}, PACIENTE_FICTICIO),
    ("data", {"data_ocorrencia": None}, PACIENTE_FICTICIO),
    ("plantao", {"turno": None}, PACIENTE_FICTICIO),
    ("paciente", {"envolveu_paciente": None}, None),
    ("ate_onde_chegou", {"chegou_ao_paciente": None, "grave_ou_morte": True}, PACIENTE_FICTICIO),
    ("gravidade", {"grave_ou_morte": None}, PACIENTE_FICTICIO),
]


@pytest.mark.parametrize(("campo", "mudancas", "paciente"), SEM_O_CAMPO)
def test_campo_vazio_sem_marca_fica_ausente(campo, mudancas, paciente):
    avaliacao = _avaliar(_completa(**mudancas), "qr", paciente)
    assert avaliacao.estados[campo] == AUSENTE
    assert [c for c, e in avaliacao.estados.items() if e != INFORMADO] == [campo]
    assert avaliacao.faltam == [campo]


@pytest.mark.parametrize(("campo", "mudancas", "paciente"), SEM_O_CAMPO)
def test_campo_vazio_com_a_marca_fica_nao_informado(campo, mudancas, paciente):
    avaliacao = _avaliar(_completa(nao_informados=[campo], **mudancas), "qr", paciente)
    assert avaliacao.estados[campo] == NAO_INFORMADO


def test_a_marca_nao_apaga_o_campo_que_veio_preenchido():
    avaliacao = _avaliar(_completa(nao_informados=["setor"]), "qr")
    assert avaliacao.estados["setor"] == INFORMADO


def test_nao_envolveu_paciente_conta_como_informado_sem_identificacao():
    avaliacao = _avaliar(_completa(envolveu_paciente=False), "qr", paciente=None)
    assert avaliacao.estados["paciente"] == INFORMADO


@pytest.mark.parametrize(
    "paciente",
    [None, {"nome": " ", "leito": "", "atendimento": None}],
)
def test_envolveu_paciente_sem_nome_leito_ou_atendimento_fica_ausente(paciente):
    avaliacao = _avaliar(_completa(), "qr", paciente=paciente)
    assert avaliacao.estados["paciente"] == AUSENTE


@pytest.mark.parametrize("envolveu", [True, None])
def test_o_leito_ou_atendimento_do_formulario_do_qr_conta_como_paciente(envolveu):
    """O formulário do QR já grava o leito ou o atendimento na notificação."""
    notificacao = _completa(envolveu_paciente=envolveu, leito_ou_atendimento="Leito 99")
    avaliacao = _avaliar(notificacao, "qr", paciente=None)
    assert avaliacao.estados["paciente"] == INFORMADO
    assert avaliacao.aceita is True


@pytest.mark.parametrize("identificacao", [{"leito": "Leito 99"}, {"atendimento": "000000-FICT"}])
def test_basta_um_entre_nome_leito_e_atendimento(identificacao):
    avaliacao = _avaliar(_completa(), "qr", paciente=identificacao)
    assert avaliacao.estados["paciente"] == INFORMADO


@pytest.mark.parametrize("chegou", ["nao", "sem_dano"])
def test_sem_dano_a_gravidade_vem_da_resposta_de_ate_onde_chegou(chegou):
    avaliacao = _avaliar(_completa(chegou_ao_paciente=chegou, grave_ou_morte=None), "qr")
    assert avaliacao.estados["gravidade"] == INFORMADO


# A tabela das origens: (estado de um campo, origem, aceita).
ORIGENS = [
    (INFORMADO, "qr", True),
    (NAO_INFORMADO, "qr", False),
    (AUSENTE, "qr", False),
    (INFORMADO, "ouvidoria", True),
    (NAO_INFORMADO, "ouvidoria", True),
    (AUSENTE, "ouvidoria", False),
    (INFORMADO, "designacao", True),
    (NAO_INFORMADO, "designacao", False),
    (AUSENTE, "designacao", False),
]


def _com_o_setor(estado: str) -> dict:
    if estado == INFORMADO:
        return _completa()
    marcas = ["setor"] if estado == NAO_INFORMADO else []
    return _completa(setor_id=None, nao_informados=marcas)


@pytest.mark.parametrize(("estado", "origem", "aceita"), ORIGENS)
def test_cada_origem_aceita_ou_recusa_cada_estado(estado, origem, aceita):
    avaliacao = _avaliar(_com_o_setor(estado), origem)
    assert avaliacao.estados["setor"] == estado
    assert avaliacao.aceita is aceita


@pytest.mark.parametrize("campo", ["setor", "data", "paciente"])
def test_designacao_trava_sem_setor_data_ou_paciente(campo):
    mudancas = {"setor": {"setor_id": None}, "data": {"data_ocorrencia": None}, "paciente": {}}[campo]
    paciente = None if campo == "paciente" else PACIENTE_FICTICIO
    avaliacao = _avaliar(_completa(**mudancas), "designacao", paciente)
    assert avaliacao.aceita is False
    assert avaliacao.faltam == [campo]


@pytest.mark.parametrize("campo", ["o_que_aconteceu", "plantao", "ate_onde_chegou", "gravidade"])
def test_designacao_nao_olha_os_outros_campos(campo):
    mudancas = {
        "o_que_aconteceu": {"relato": ""},
        "plantao": {"turno": None},
        "ate_onde_chegou": {"chegou_ao_paciente": None},
        "gravidade": {"grave_ou_morte": None},
    }[campo]
    assert _avaliar(_completa(**mudancas), "designacao").aceita is True


def test_origem_desconhecida_e_recusada():
    with pytest.raises(ValueError):
        _avaliar(_completa(), "telefone")
