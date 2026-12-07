"""Os contadores do menu (issue #2462, PRD #2342, PLATAFORMA.md 3.2).

O menu do visual novo mostra, ao lado de Pendências, Rotinas, POPs, Ouvidoria
e NSP, quanto espera a pessoa em cada área. O número sai das mesmas fontes do
Início, com o mesmo grupo de cada item, sem montar o Início inteiro (sem
trilho, sem frase, sem nível do prazo). Pendências conta o que passou do
prazo, de qualquer área, e é o mesmo "Prazos vencidos" do Início.
"""

from __future__ import annotations

import asyncio
import os
import sys
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.routers import inicio as inicio_router  # noqa: E402
from app.services import inicio  # noqa: E402

BRT = ZoneInfo("America/Sao_Paulo")
AGORA = datetime(2026, 11, 18, 10, 0, tzinfo=BRT)
HOJE = AGORA.date()

ANA = {"id": "P_ANA", "nome_completo": "Ana Lima", "access_profile": "regular"}
SECRETARIA = {"id": "P_SEC", "nome_completo": "Selma Souza", "access_profile": "secretaria"}


def _item(id_: str, area: str, dias: int | None, sem_prazo: bool = False) -> dict:
    """Um item no formato comum das fontes, com o prazo a `dias` de hoje."""
    return {
        "tipo": "pendencia",
        "id": id_,
        "titulo": f"Item {id_}",
        "origem": "Reunião de Atendimento",
        "prazo": None if dias is None else HOJE + timedelta(days=dias),
        "chegou_em": HOJE - timedelta(days=2),
        "area": area,
        "acao": "Resolver",
        "destino": "/pendencias",
        "sem_prazo_no_modulo": sem_prazo,
    }


def _fonte(nome: str, itens: list[dict]) -> inicio.Fonte:
    return inicio.Fonte(nome, f"a fonte {nome}", lambda _sb, _me, _agora: list(itens))


FONTES = (
    # Duas vencidas, uma para amanhã e uma para daqui a 30 dias (fora da fila).
    _fonte(
        "pendencias",
        [
            _item("p1", "Reuniões", -3),
            _item("p2", "Reuniões", -1),
            _item("p3", "Reuniões", 1),
            _item("p4", "Reuniões", 30),
        ],
    ),
    # Uma Rotina vencida conta em Rotinas e em atrasadas; a de daqui a 30 dias
    # não está na fila e não conta.
    _fonte("rotinas", [_item("r1", "Reuniões", -2), _item("r2", "Reuniões", 4), _item("r3", "Reuniões", 30)]),
    _fonte("pops", [_item("o1", "POPs", 2), _item("o2", "POPs", None, sem_prazo=True)]),
    _fonte("ouvidoria", [_item("v1", "Ouvidoria", 1)]),
    # O Núcleo conta pela área, a Pendência do Núcleo inclusive.
    _fonte("nucleo", [_item("n1", "Segurança do Paciente", 3)]),
    _fonte("pendencias_do_nucleo", [_item("n2", "Segurança do Paciente", 5)]),
)


def test_cada_contador_conta_o_que_espera_a_pessoa_na_area():
    contadores = inicio.contadores_do_menu(object(), ANA, AGORA, fontes=FONTES)

    assert contadores.model_dump() == {
        "pendencias_atrasadas": 3,
        "rotinas": 2,
        "pops": 2,
        "ouvidoria": 1,
        "nsp": 2,
    }


def test_as_atrasadas_do_menu_batem_com_os_prazos_vencidos_do_inicio():
    contadores = inicio.contadores_do_menu(object(), ANA, AGORA, fontes=FONTES)
    resposta = inicio.montar_inicio(object(), ANA, AGORA, fontes=FONTES, filas_do_papel=())

    assert contadores.pendencias_atrasadas == resposta.contadores.passou_do_prazo


def test_fonte_que_falha_nao_derruba_os_contadores():
    def _quebrada(_sb, _me, _agora):
        raise RuntimeError("banco fora")

    fontes = (_fonte("pops", [_item("o1", "POPs", 2)]), inicio.Fonte("ouvidoria", "a Ouvidoria", _quebrada))

    contadores = inicio.contadores_do_menu(object(), ANA, AGORA, fontes=fontes)

    assert (contadores.pops, contadores.ouvidoria) == (1, 0)


def _rota(monkeypatch, me: dict | None):
    async def _participante(_user, _sb, fields=None):
        return me

    monkeypatch.setattr(inicio_router, "get_participante_for_user", _participante)
    monkeypatch.setattr(inicio_router, "agora_em_brasilia", lambda: AGORA)
    monkeypatch.setattr(inicio, "FONTES", FONTES)
    return asyncio.run(inicio_router.get_contadores_do_menu(current_user={"id": "u1"}, supabase=object()))


def test_a_rota_devolve_os_contadores_de_quem_pede(monkeypatch):
    resposta = _rota(monkeypatch, ANA)

    assert resposta.pendencias_atrasadas == 3
    assert resposta.nsp == 2


def test_a_secretaria_nao_tem_inicio_e_o_menu_dela_fica_sem_contador(monkeypatch):
    resposta = _rota(monkeypatch, SECRETARIA)

    assert resposta.model_dump() == {
        "pendencias_atrasadas": 0,
        "rotinas": 0,
        "pops": 0,
        "ouvidoria": 0,
        "nsp": 0,
    }
