"""O lembrete de 24h não sai para a reunião criada a menos de 36h do início
(ADR 0117): o convite acabou de chegar, e o lembrete logo depois só gastava a
cota diária da Resend. A reunião criada antes disso segue com o lembrete.
"""

from __future__ import annotations

import os
import sys
from datetime import datetime, timedelta

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.cron import scheduler  # noqa: E402

AGORA = datetime(2026, 11, 26, 20, 0, tzinfo=scheduler._TZ)
INICIO = AGORA + timedelta(hours=20)


class _Consulta:
    def __init__(self, banco: _Banco):
        self.banco = banco
        self.mudanca: dict | None = None
        self.id_reuniao: str | None = None
        self.colunas: list[str] = []

    def select(self, colunas: str, *_a, **_kw):
        # Como o PostgREST: só volta a coluna que a consulta pediu.
        self.colunas = [c.strip() for c in colunas.split(",")]
        return self

    def is_(self, *_a, **_kw):
        return self

    def gte(self, *_a, **_kw):
        return self

    def lte(self, *_a, **_kw):
        return self

    def update(self, mudanca: dict):
        self.mudanca = mudanca
        return self

    def eq(self, coluna: str, valor):
        if coluna == "id_reuniao":
            self.id_reuniao = valor
        return self

    def execute(self):
        if self.mudanca is not None:
            for linha in self.banco.reunioes:
                if linha["id_reuniao"] == self.id_reuniao:
                    linha.update(self.mudanca)
            return type("R", (), {"data": []})()
        linhas = [{c: r[c] for c in self.colunas if c in r} for r in self.banco.reunioes]
        return type("R", (), {"data": linhas})()


class _Banco:
    def __init__(self, *reunioes: dict):
        self.reunioes = list(reunioes)

    def table(self, nome: str):
        assert nome == "reunioes"
        return _Consulta(self)


def _reuniao(rid: str, *, criada_antes_do_inicio: timedelta) -> dict:
    return {
        "id_reuniao": rid,
        "data": INICIO.date().isoformat(),
        "hora_inicio": INICIO.strftime("%H:%M:%S"),
        "created_at": (INICIO - criada_antes_do_inicio).astimezone(scheduler._TZ).isoformat(),
        "lembrete_24h_enviado_at": None,
    }


def _rodar(monkeypatch, banco: _Banco) -> list[str]:
    lembradas: list[str] = []

    class _Relogio(datetime):
        @classmethod
        def now(cls, tz=None):
            return AGORA.astimezone(tz) if tz else AGORA

    monkeypatch.setattr(scheduler, "datetime", _Relogio)
    monkeypatch.setattr(scheduler, "_supabase", lambda: banco)
    monkeypatch.setattr(
        scheduler.reuniao_email_service, "enviar_lembrete_24h", lambda _sb, rid: lembradas.append(rid) or True
    )
    scheduler.enviar_lembretes_24h()
    return lembradas


def test_reuniao_criada_a_menos_de_36h_do_inicio_nao_ganha_lembrete(monkeypatch):
    banco = _Banco(_reuniao("R-NOVA", criada_antes_do_inicio=timedelta(hours=23)))

    assert _rodar(monkeypatch, banco) == []
    assert banco.reunioes[0]["lembrete_24h_enviado_at"] is None


def test_reuniao_criada_com_36h_ou_mais_de_antecedencia_ganha_lembrete(monkeypatch):
    banco = _Banco(_reuniao("R-ANTIGA", criada_antes_do_inicio=timedelta(hours=36)))

    assert _rodar(monkeypatch, banco) == ["R-ANTIGA"]
    assert banco.reunioes[0]["lembrete_24h_enviado_at"] is not None


def test_reuniao_sem_data_de_criacao_segue_com_lembrete(monkeypatch):
    reuniao = _reuniao("R-SEM", criada_antes_do_inicio=timedelta(days=3))
    reuniao["created_at"] = None

    assert _rodar(monkeypatch, _Banco(reuniao)) == ["R-SEM"]
