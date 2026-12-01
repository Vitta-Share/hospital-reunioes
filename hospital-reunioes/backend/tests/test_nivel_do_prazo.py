"""Nível do prazo calculado no servidor (issue #2385, PRD #2342, ADR 0118).

O que a issue promete, um bloco por critério:

1. os seis níveis saem certos (vencido, vence hoje, até 2 dias úteis, no
   prazo, concluído, sem prazo);
2. fim de semana e feriado não contam como dia útil;
3. a situação "aguardando alguém" dá nível 3 mesmo com prazo distante;
4. o rótulo tem até 20 letras em todos os casos;
5. véspera de feriado e virada de mês.

Datas fixas. 01/12/2026 é uma terça; 30/11/2026 é uma segunda; 25/12/2026 é
uma sexta.
"""

from __future__ import annotations

import os
import sys
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.services.nivel_do_prazo import (  # noqa: E402
    AGUARDANDO_ALGUEM,
    CONCLUIDO,
    RASCUNHO,
    Situacao,
    nivel_do_prazo,
)

SP = ZoneInfo("America/Sao_Paulo")
UTC = ZoneInfo("UTC")

# Terça, 01/12/2026, 10h em São Paulo.
TERCA = datetime(2026, 12, 1, 10, 0, tzinfo=SP)

# A tabela situação para nível de uma fila de exemplo.
TABELA = {
    "encerrado": CONCLUIDO,
    "aguardando_assinatura": Situacao(3, "Aguarda assinatura"),
    "aguardando": AGUARDANDO_ALGUEM,
    "rascunho": RASCUNHO,
}


# --- 1. Os seis níveis -------------------------------------------------------


def test_prazo_que_passou_e_vencido_com_os_dias_de_atraso():
    resultado = nivel_do_prazo(date(2026, 11, 27), "em_andamento", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (5, "Vencido há 4 dias")


def test_prazo_de_ontem_e_vencido_ha_um_dia_no_singular():
    resultado = nivel_do_prazo(date(2026, 11, 30), "em_andamento", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (5, "Vencido há 1 dia")


def test_prazo_de_hoje_vence_hoje():
    resultado = nivel_do_prazo(date(2026, 12, 1), "em_andamento", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (4, "Vence hoje")


def test_prazo_em_dois_dias_uteis_e_atencao():
    resultado = nivel_do_prazo(date(2026, 12, 3), "em_andamento", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (3, "Vence 03/12")


def test_prazo_em_tres_dias_uteis_esta_no_prazo():
    resultado = nivel_do_prazo(date(2026, 12, 4), "em_andamento", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (2, "Vence 04/12")


def test_item_concluido_e_verde_mesmo_com_prazo_vencido():
    resultado = nivel_do_prazo(date(2026, 11, 2), "encerrado", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (1, "Concluído")


def test_item_sem_prazo_e_cinza():
    resultado = nivel_do_prazo(None, "em_andamento", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (0, "Sem prazo")


def test_rascunho_e_cinza_mesmo_com_prazo():
    resultado = nivel_do_prazo(date(2026, 11, 2), "rascunho", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (0, "Rascunho")


def test_situacao_fora_da_tabela_segue_o_prazo():
    resultado = nivel_do_prazo(date(2026, 12, 1), "qualquer_outra", TERCA)
    assert resultado.nivel == 4


def test_prazo_com_hora_mostra_a_hora_e_vira_vencido_quando_a_hora_passa():
    # 20h UTC é 17h em São Paulo.
    prazo = datetime(2026, 12, 1, 20, 0, tzinfo=UTC)
    antes = nivel_do_prazo(prazo, "em_andamento", TERCA)
    depois = nivel_do_prazo(prazo, "em_andamento", datetime(2026, 12, 1, 18, 0, tzinfo=SP))
    assert (antes.nivel, antes.rotulo) == (4, "Vence hoje, 17:00")
    assert (depois.nivel, depois.rotulo) == (5, "Venceu hoje, 17:00")


def test_agora_em_utc_conta_o_dia_de_sao_paulo():
    # 01h UTC de 02/12 ainda é 22h de 01/12 em São Paulo: o prazo de 01/12
    # vence hoje, não venceu ontem.
    agora = datetime(2026, 12, 2, 1, 0, tzinfo=UTC)
    assert nivel_do_prazo(date(2026, 12, 1), None, agora).nivel == 4


# --- 2. Fim de semana e feriado ----------------------------------------------


def test_fim_de_semana_nao_conta_como_dia_util():
    # Sexta 04/12 para terça 08/12: segunda e terça, dois dias úteis.
    sexta = datetime(2026, 12, 4, 10, 0, tzinfo=SP)
    assert nivel_do_prazo(date(2026, 12, 8), None, sexta).nivel == 3


def test_feriado_nao_conta_como_dia_util():
    # Terça 01/12 para sexta 04/12 com quarta 02/12 feriado: quinta e sexta.
    feriados = frozenset({date(2026, 12, 2)})
    assert nivel_do_prazo(date(2026, 12, 4), None, TERCA, feriados=feriados).nivel == 3
    assert nivel_do_prazo(date(2026, 12, 4), None, TERCA).nivel == 2


def test_vespera_de_feriado_pula_o_feriado_e_o_fim_de_semana():
    # Quinta 24/12, véspera do Natal (sexta 25/12), para terça 29/12:
    # segunda e terça são os dois únicos dias úteis.
    vespera = datetime(2026, 12, 24, 10, 0, tzinfo=SP)
    natal = frozenset({date(2026, 12, 25)})
    assert nivel_do_prazo(date(2026, 12, 29), None, vespera, feriados=natal).nivel == 3
    assert nivel_do_prazo(date(2026, 12, 29), None, vespera).nivel == 2


def test_virada_de_mes_conta_os_dias_uteis_do_mes_seguinte():
    segunda = datetime(2026, 11, 30, 10, 0, tzinfo=SP)
    dois_de_dezembro = nivel_do_prazo(date(2026, 12, 2), None, segunda)
    tres_de_dezembro = nivel_do_prazo(date(2026, 12, 3), None, segunda)
    assert (dois_de_dezembro.nivel, dois_de_dezembro.rotulo) == (3, "Vence 02/12")
    assert (tres_de_dezembro.nivel, tres_de_dezembro.rotulo) == (2, "Vence 03/12")


def test_vencido_na_virada_de_mes_conta_dias_corridos():
    # Sexta 27/11 para terça 01/12: quatro dias de atraso, com o fim de semana.
    assert nivel_do_prazo(date(2026, 11, 27), None, TERCA).rotulo == "Vencido há 4 dias"


def test_prazo_de_outro_ano_mostra_o_ano():
    resultado = nivel_do_prazo(date(2027, 1, 15), None, TERCA)
    assert (resultado.nivel, resultado.rotulo) == (2, "Vence 15/01/2027")


# --- 3. Aguardando alguém ----------------------------------------------------


def test_aguardando_alguem_e_atencao_mesmo_com_prazo_distante():
    resultado = nivel_do_prazo(date(2027, 3, 1), "aguardando_assinatura", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (3, "Aguarda assinatura")


def test_aguardando_alguem_sem_prazo_e_atencao():
    resultado = nivel_do_prazo(None, "aguardando", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (3, "Aguarda alguém")


def test_aguardando_alguem_com_prazo_vencido_continua_vencido():
    resultado = nivel_do_prazo(date(2026, 11, 27), "aguardando", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (5, "Vencido há 4 dias")


def test_aguardando_alguem_que_vence_em_breve_mostra_a_data():
    resultado = nivel_do_prazo(date(2026, 12, 2), "aguardando", TERCA, tabela=TABELA)
    assert (resultado.nivel, resultado.rotulo) == (3, "Vence 02/12")


def test_situacao_pode_entrar_direto_sem_tabela():
    assert nivel_do_prazo(date(2027, 3, 1), AGUARDANDO_ALGUEM, TERCA).nivel == 3


def test_tabela_so_aceita_os_niveis_que_a_situacao_decide():
    # 2, 4 e 5 vêm do prazo, nunca da situação.
    for nivel in (2, 4, 5, -1, 6):
        with pytest.raises(ValueError):
            Situacao(nivel)


# --- 4. Rótulo com até 20 letras ---------------------------------------------


def test_rotulo_tem_ate_20_letras_em_todos_os_casos():
    situacoes = [None, *TABELA]
    instantes = [TERCA, datetime(2026, 12, 31, 23, 0, tzinfo=SP), datetime(2026, 1, 1, 0, 30, tzinfo=SP)]
    natal = frozenset({date(2026, 12, 25), date(2027, 1, 1)})
    vistos = set()
    for agora in instantes:
        for deslocamento in range(-12000, 800, 7):
            dia = agora.date() + timedelta(days=deslocamento)
            for prazo in (None, dia, datetime(dia.year, dia.month, dia.day, 16, 0, tzinfo=SP)):
                for situacao in situacoes:
                    rotulo = nivel_do_prazo(prazo, situacao, agora, tabela=TABELA, feriados=natal).rotulo
                    vistos.add(rotulo)
                    assert 0 < len(rotulo) <= 20, rotulo
    # A varredura passou pelos rótulos de cada nível, inclusive o atraso longo.
    assert any(r.startswith("Vencido há ") for r in vistos)
    assert any(r.startswith("Vence ") and r.count("/") == 2 for r in vistos)
    assert any(r.startswith("Vence ") and ":" in r for r in vistos)


def test_rotulo_da_fila_com_mais_de_20_letras_e_recusado():
    with pytest.raises(ValueError):
        Situacao(3, "Aguardando assinatura do diretor")
