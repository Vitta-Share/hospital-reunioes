"""A trilha de notificação do QR (issue #2530, PRD #2475).

Os botões do dia a dia, as perguntas de cada botão e a classificação no tipo e
na sublista do Notivisa, lidos da tabela do formulário do Núcleo. O endpoint
público usa esta classificação: o teste de ponta a ponta está em
`test_seguranca_do_paciente_notificacoes.py`.
"""

from __future__ import annotations

import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.services.seguranca_do_paciente import trilha_do_qr  # noqa: E402


def _botao(chave: str) -> dict:
    [botao] = [b for b in trilha_do_qr.como_json()["botoes"] if b["chave"] == chave]
    return botao


def test_o_botao_da_queda_leva_as_perguntas_da_queda_com_o_texto_do_notivisa():
    queda = _botao("queda")

    assert queda["rotulo"] == "Queda"
    assert [p["pergunta"] for p in queda["perguntas"]] == [
        "Tipo de queda",
        "Queda envolvendo / local do incidente",
        "Problema ocorrido",
    ]
    assert [o["texto"] for o in queda["perguntas"][0]["opcoes"]] == [
        "Desmaio",
        "Escorregar",
        "Perda do equilíbrio",
        "Tropeçar",
    ]
    assert queda["perguntas"][2]["obrigatoria"] is False
    assert all(o["never_event"] for o in queda["perguntas"][2]["opcoes"])


def test_nenhum_botao_passa_de_tres_perguntas_e_o_de_medicamento_vai_para_fora():
    botoes = trilha_do_qr.como_json()["botoes"]

    assert all(len(b["perguntas"]) <= 3 for b in botoes)
    medicamento = _botao("medicamento")
    assert medicamento["destino"] == "Farmácia"
    assert medicamento["perguntas"] == []


def test_o_tipo_e_a_sublista_saem_do_botao_e_das_respostas():
    tipo, sublista = trilha_do_qr.classificar(
        "queda",
        {
            "Tipo de queda": ["Escorregar"],
            "Queda envolvendo / local do incidente": ["Não sei"],
        },
    )

    assert tipo == "Queda do paciente"
    assert sublista == {
        "Tipo de queda": ["Escorregar"],
        "Queda envolvendo / local do incidente": ["Não sei"],
    }


def test_a_opcao_de_dentro_da_sublista_entra_pelo_caminho():
    tipo, sublista = trilha_do_qr.classificar(
        "acidente",
        {
            "Qual foi o mecanismo do acidente?": [
                "Mecanismo de lesão por eletricidade",
                "Óbito ou lesão grave de paciente associados a choque elétrico durante a assistência"
                " no serviço de saúde (Never event)",
            ]
        },
    )

    assert tipo == "Acidentes do paciente"
    assert sublista["Qual foi o mecanismo do acidente?"][1].endswith("(Never event)")


@pytest.mark.parametrize(
    "respostas",
    [
        # Opção que não é da tabela.
        {"Tipo de queda": ["Caiu da escada rolante"], "Queda envolvendo / local do incidente": ["Banheiro"]},
        # Pergunta que não é do botão.
        {
            "Tipo de queda": ["Escorregar"],
            "Queda envolvendo / local do incidente": ["Banheiro"],
            "Mecanismo de identificação envolvido": ["Pulseira de identificação"],
        },
        # Pergunta obrigatória sem resposta.
        {"Tipo de queda": ["Escorregar"]},
    ],
)
def test_resposta_fora_da_tabela_e_recusada(respostas):
    with pytest.raises(ValueError):
        trilha_do_qr.classificar("queda", respostas)


def test_botao_desconhecido_e_recusado():
    with pytest.raises(ValueError):
        trilha_do_qr.classificar("botao-inventado", {})


def test_o_destino_externo_nao_tem_tipo_do_notivisa_e_guarda_o_setor_que_responde():
    tipo, sublista = trilha_do_qr.classificar("medicamento", {})

    assert tipo is None
    assert sublista == {"Destino externo": "Farmácia"}


def test_o_outro_escolhe_entre_os_tipos_que_nao_tem_botao():
    outro = _botao("outro")
    [pergunta] = outro["perguntas"]
    textos = [o["texto"] for o in pergunta["opcoes"]]

    assert "Broncoaspiração" in textos
    assert "Queda do paciente" not in textos

    tipo, sublista = trilha_do_qr.classificar("outro", {pergunta["pergunta"]: ["Broncoaspiração"]})
    assert tipo == "Broncoaspiração"
    assert sublista == {}
