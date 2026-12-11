"""Local da reunião no agendamento (issue #2458).

Quem agenda escolhe onde a reunião acontece: Auditório, Sala de reuniões da
Diretoria, Online ou Outro, com o local escrito. A lista fixa mora na tela; o
banco guarda o nome do local em texto (`reunioes.local`). O local é obrigatório
só em reunião nova: as antigas ficam sem local e continuam editáveis. Ele
aparece na página da reunião, no calendário e nos três e-mails da reunião.

Reaproveita o banco falso do teste do setor obrigatório (#1861), que aplica os
filtros de verdade.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest
from test_reunioes_setor import (  # noqa: F401  (a fixture autouse vem junto)
    FACILITADORA,
    SECRETARIA,
    SUPER_ADMIN,
    _cliente,
    _reset_estado_global,
    _Supabase,
)

from app.services import reuniao_email_service
from app.services.email_service import send_meeting_scheduled_notification as _agendada  # antes da fixture trocar

MIGRATION = Path(__file__).resolve().parents[2] / "supabase" / "migrations" / "249_local_da_reuniao.sql"
TEMPLATES = Path(__file__).resolve().parents[1] / "app" / "templates"


def _agendar(sb: _Supabase, **extra):
    corpo = {
        "titulo": "Reuniao nova",
        "data": "2026-12-20",
        "facilitador_id": FACILITADORA["id"],
        "setor": "Faturamento",
    }
    corpo.update(extra)
    return _cliente(sb, SECRETARIA).post("/api/reunioes/agendar", json=corpo)


class TestAgendarExigeLocal:
    def test_agendar_sem_local_e_recusado_sem_criar_a_reuniao(self):
        sb = _Supabase([SECRETARIA, FACILITADORA])

        resp = _agendar(sb)

        assert resp.status_code == 422, resp.text
        assert resp.json()["detail"] == "Escolha o local da reunião."
        assert sb.tabelas["reunioes"] == []

    def test_local_em_branco_e_recusado(self):
        sb = _Supabase([SECRETARIA, FACILITADORA])

        resp = _agendar(sb, local="   ")

        assert resp.status_code == 422, resp.text
        assert sb.tabelas["reunioes"] == []

    @pytest.mark.parametrize("local", ["Auditório", "Sala de reuniões da Diretoria", "Online", "Sala 3 do anexo"])
    def test_o_local_escolhido_ou_escrito_fica_na_reuniao(self, local):
        sb = _Supabase([SECRETARIA, FACILITADORA])

        resp = _agendar(sb, local=f" {local} ")

        assert resp.status_code == 200, resp.text
        [nova] = sb.tabelas["reunioes"]
        assert nova["local"] == local


REUNIAO_ANTIGA = {
    "id_reuniao": "RD_ANTIGA",
    "titulo": "Reunião antiga",
    "data": "2026-12-22",
    "status_ata": "PROGRAMADA",
    "facilitador_id": FACILITADORA["id"],
    "local": None,
    "deleted_at": None,
    "colegiado_id": None,
}


class TestEditar:
    def _editar(self, sb: _Supabase, corpo: dict):
        return _cliente(sb, SUPER_ADMIN).patch("/api/reunioes/RD_ANTIGA", json=corpo)

    def test_a_reuniao_antiga_sem_local_segue_editavel(self):
        sb = _Supabase([SUPER_ADMIN, FACILITADORA], reunioes=[REUNIAO_ANTIGA])

        resp = self._editar(sb, {"titulo": "Novo título"})

        assert resp.status_code == 200, resp.text
        assert sb.reuniao("RD_ANTIGA")["titulo"] == "Novo título"
        assert sb.reuniao("RD_ANTIGA")["local"] is None

    def test_na_edicao_a_pessoa_escolhe_o_local(self):
        sb = _Supabase([SUPER_ADMIN, FACILITADORA], reunioes=[REUNIAO_ANTIGA])

        resp = self._editar(sb, {"local": " Auditório "})

        assert resp.status_code == 200, resp.text
        assert sb.reuniao("RD_ANTIGA")["local"] == "Auditório"

    def test_a_edicao_nao_apaga_o_local_com_texto_em_branco(self):
        sb = _Supabase([SUPER_ADMIN, FACILITADORA], reunioes=[{**REUNIAO_ANTIGA, "local": "Online"}])

        resp = self._editar(sb, {"local": "  "})

        assert resp.status_code == 422, resp.text
        assert sb.reuniao("RD_ANTIGA")["local"] == "Online"


class TestMigration:
    def test_a_coluna_e_texto_e_aceita_nulo_para_as_antigas(self):
        sql = MIGRATION.read_text(encoding="utf-8")
        [coluna] = re.findall(r"ALTER TABLE reunioes\s+ADD COLUMN IF NOT EXISTS local TEXT[^;]*;", sql)
        assert "NOT NULL" not in coluna.upper()


class TestCalendario:
    def test_o_calendario_devolve_o_local(self, monkeypatch):
        import test_reunioes_setor as fakes

        # O calendário filtra com `neq`, que o banco falso do setor não tem.
        def neq(self, col, valor):
            self._filtros.append(lambda r: r.get(col) != valor)
            return self

        monkeypatch.setattr(fakes._Query, "neq", neq, raising=False)
        sb = _Supabase([SUPER_ADMIN], reunioes=[{**REUNIAO_ANTIGA, "local": "Auditório"}])

        resp = _cliente(sb, SUPER_ADMIN).get("/api/reunioes/calendario")

        assert resp.status_code == 200, resp.text
        [reuniao] = resp.json()
        assert reuniao["local"] == "Auditório"


REUNIAO_DO_EMAIL = {
    "id_reuniao": "RD_EMAIL",
    "titulo": "Planejamento",
    "data": "2026-12-20",
    "hora_inicio": "09:00:00",
    "tipo": None,
    "objetivo": None,
    "local": "Sala de reuniões da Diretoria",
}


class TestEmails:
    def test_o_convite_e_o_lembrete_mostram_o_local(self):
        contexto = reuniao_email_service._montar_contexto(REUNIAO_DO_EMAIL, "Ana", "Bruno")

        for template in ("email_convite_reuniao.html", "email_lembrete_reuniao.html"):
            html = reuniao_email_service._renderizar(template, contexto)
            assert "Sala de reuniões da Diretoria" in html, template

    def test_o_texto_simples_do_convite_mostra_o_local(self):
        texto = reuniao_email_service._texto_fallback(REUNIAO_DO_EMAIL, "Ana", "Bruno", "Você foi convidado.")

        assert "Local: Sala de reuniões da Diretoria" in texto

    def test_reuniao_antiga_sem_local_nao_mostra_o_campo(self):
        contexto = reuniao_email_service._montar_contexto({**REUNIAO_DO_EMAIL, "local": None}, "Ana", "Bruno")

        html = reuniao_email_service._renderizar("email_convite_reuniao.html", contexto)
        texto = reuniao_email_service._texto_fallback({**REUNIAO_DO_EMAIL, "local": None}, "Ana", "Bruno", "x")

        assert ">Local<" not in html.replace("\n", "").replace(" ", "")
        assert "Local:" not in texto

    def test_os_dados_do_email_buscam_o_local(self):
        sb = _Supabase([], reunioes=[REUNIAO_DO_EMAIL])

        dados = reuniao_email_service._buscar_dados_reuniao(sb, "RD_EMAIL")

        assert dados["local"] == "Sala de reuniões da Diretoria"

    def test_o_email_de_reuniao_agendada_mostra_o_local(self, monkeypatch):
        from app.services import email_service

        enviados: list[dict] = []
        monkeypatch.setattr(email_service, "enviar_email", lambda **kw: enviados.append(kw) or True)
        sb = _Supabase([SECRETARIA, FACILITADORA], reunioes=[REUNIAO_DO_EMAIL])

        assert _agendada(sb, "RD_EMAIL", FACILITADORA["id"], SECRETARIA["id"]) is True

        [email] = enviados
        assert "Sala de reuniões da Diretoria" in email["html_content"]
        assert "Local: Sala de reuniões da Diretoria" in email["texto_fallback"]
