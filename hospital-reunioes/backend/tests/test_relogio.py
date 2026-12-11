"""O relógio do hospital (issue #2492, ADR 0120).

Um lugar só diz a hora: `relogio.agora()` (o instante em UTC) e
`relogio.hoje()` (o dia no fuso do hospital). Os testes param a hora pela
fixture `relogio_parado`, e a troca vale para todo módulo que chama o relógio
pelo nome do módulo.
"""

from __future__ import annotations

import datetime as dt
import re
from pathlib import Path

from app.services import relogio


def test_agora_e_um_instante_em_utc():
    agora = relogio.agora()

    assert agora.utcoffset() == dt.timedelta(0)


def test_o_fuso_do_hospital_e_o_de_sao_paulo():
    assert str(relogio.FUSO) == "America/Sao_Paulo"


def test_hoje_vira_o_dia_a_meia_noite_de_sao_paulo_e_nao_a_meia_noite_utc(relogio_parado):
    # 01h30 UTC do dia 6 ainda é 22h30 do dia 5 em São Paulo.
    relogio_parado(dt.datetime(2026, 12, 6, 1, 30, tzinfo=dt.UTC))
    assert relogio.hoje() == dt.date(2026, 12, 5)

    # 02h59 UTC é 23h59 em São Paulo: o dia ainda não virou.
    relogio_parado(dt.datetime(2026, 12, 6, 2, 59, tzinfo=dt.UTC))
    assert relogio.hoje() == dt.date(2026, 12, 5)

    # 03h00 UTC é meia-noite em São Paulo: agora é dia 6.
    relogio_parado(dt.datetime(2026, 12, 6, 3, 0, tzinfo=dt.UTC))
    assert relogio.hoje() == dt.date(2026, 12, 6)


def test_a_fixture_para_o_relogio_no_instante_dado(relogio_parado):
    instante = dt.datetime(2026, 3, 9, 14, 0, tzinfo=dt.UTC)

    relogio_parado(instante)

    assert relogio.agora() == instante
    assert relogio.agora() == instante


def test_a_fixture_parada_num_dia_faz_o_hoje_do_hospital_ser_esse_dia(relogio_parado):
    relogio_parado(dt.date(2026, 1, 1))

    assert relogio.hoje() == dt.date(2026, 1, 1)


def test_a_fixture_aceita_um_relogio_que_anda(relogio_parado):
    estado = {"agora": dt.datetime(2026, 3, 9, 14, 0, tzinfo=dt.UTC)}
    relogio_parado(lambda: estado["agora"])

    estado["agora"] += dt.timedelta(hours=1)

    assert relogio.agora() == dt.datetime(2026, 3, 9, 15, 0, tzinfo=dt.UTC)


def test_a_ouvidoria_e_o_cron_nao_tem_relogio_proprio():
    """O router da Ouvidoria, o do setor, o de responder e o cron leem a hora
    do relógio do hospital: nenhum define a própria cópia (issue #2492)."""
    import importlib
    import inspect

    copias = ("agora_utc", "hoje_no_hospital", "_hoje", "_hoje_em_sao_paulo")
    for nome in (
        "app.routers.ouvidoria",
        "app.routers.ouvidoria_setor",
        "app.routers.ouvidoria_responder",
        "app.cron.scheduler",
    ):
        modulo = importlib.import_module(nome)
        assert [c for c in copias if hasattr(modulo, c)] == [], nome

    for nome in ("app.routers.ouvidoria", "app.routers.ouvidoria_setor", "app.routers.ouvidoria_responder"):
        fonte = inspect.getsource(importlib.import_module(nome))
        assert "datetime.now(" not in fonte, nome


_APP = Path(__file__).resolve().parent.parent / "app"
_MODULO_DO_RELOGIO = _APP / "services" / "relogio.py"
_COPIAS = re.compile(r"^\s*def (agora_utc|_agora|_hoje|hoje_em_sao_paulo|hoje_no_hospital|_hoje_em_sao_paulo)\(", re.M)


def _fontes_do_app() -> list[Path]:
    return [p for p in sorted(_APP.rglob("*.py")) if p != _MODULO_DO_RELOGIO]


def test_nenhum_arquivo_do_app_le_a_hora_fora_do_relogio():
    """Só o relógio do hospital chama `datetime.now(` (issue #2493): quem
    precisa da hora pede `relogio.agora()` ou `relogio.hoje()`."""
    fontes = _fontes_do_app()
    assert len(fontes) > 100

    quem_le = [str(p.relative_to(_APP)) for p in fontes if "datetime.now(" in p.read_text(encoding="utf-8")]

    assert quem_le == []


def test_nenhum_modulo_do_app_tem_copia_do_relogio():
    """Nenhuma definição de `agora_utc`, `_agora`, `_hoje`,
    `hoje_em_sao_paulo` ou `hoje_no_hospital` fora do relógio (issue #2493)."""
    copias = [
        f"{p.relative_to(_APP)}: {m.group(1)}"
        for p in _fontes_do_app()
        for m in _COPIAS.finditer(p.read_text(encoding="utf-8"))
    ]

    assert copias == []
