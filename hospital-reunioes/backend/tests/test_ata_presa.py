"""A Reunião presa em PROCESSANDO vira ERRO (varredura da Ata presa).

A geração da Ata roda no processo do backend; um reinício no meio deixava a
Reunião em PROCESSANDO para sempre, sem botão na tela.
"""

from datetime import UTC, datetime, timedelta

from apscheduler.triggers.interval import IntervalTrigger
from banco_em_memoria import Banco

from app.services import ata_presa

AGORA = datetime(2026, 12, 8, 19, 0, tzinfo=UTC)


def _reuniao(id_reuniao: str, status: str, minutos: int, json_ata=None) -> dict:
    return {
        "id_reuniao": id_reuniao,
        "status_ata": status,
        "updated_at": (AGORA - timedelta(minutes=minutos)).isoformat(),
        "json_ata": json_ata,
    }


def _linha(banco: Banco, id_reuniao: str) -> dict:
    (linha,) = [r for r in banco.tabelas["reunioes"] if r["id_reuniao"] == id_reuniao]
    return linha


class TestDestravarPresas:
    def test_processando_ha_61_minutos_vira_erro_com_o_motivo(self):
        banco = Banco({"reunioes": [_reuniao("R1", "PROCESSANDO", 61)]})

        assert ata_presa.destravar_presas(banco, AGORA) == ["R1"]

        linha = _linha(banco, "R1")
        assert linha["status_ata"] == "ERRO"
        assert linha["json_ata"] == {"error": ata_presa.MOTIVO}

    def test_processando_ha_59_minutos_segue_processando(self):
        original = _reuniao("R1", "PROCESSANDO", 59)
        banco = Banco({"reunioes": [dict(original)]})

        assert ata_presa.destravar_presas(banco, AGORA) == []

        assert _linha(banco, "R1") == original

    def test_a_ata_que_ja_existia_fica_como_estava(self):
        """Reprocessamento ou correção presos: a Ata anterior não se perde."""
        ata = {"titulo": "Direção", "quadro_atribuicoes": []}
        banco = Banco({"reunioes": [_reuniao("R1", "PROCESSANDO", 120, json_ata=ata)]})

        ata_presa.destravar_presas(banco, AGORA)

        linha = _linha(banco, "R1")
        assert (linha["status_ata"], linha["json_ata"]) == ("ERRO", ata)

    def test_outros_status_antigos_nao_mudam(self):
        linhas = [
            _reuniao("R1", "PROGRAMADA", 600),
            _reuniao("R2", "AGUARDANDO_VALIDACAO", 600),
            _reuniao("R3", "ASSINADA", 600),
            _reuniao("R4", "ERRO", 600),
        ]
        banco = Banco({"reunioes": [dict(r) for r in linhas]})

        assert ata_presa.destravar_presas(banco, AGORA) == []

        assert banco.tabelas["reunioes"] == linhas

    def test_so_a_presa_muda_entre_varias(self):
        banco = Banco(
            {
                "reunioes": [
                    _reuniao("VELHA", "PROCESSANDO", 300),
                    _reuniao("NOVA", "PROCESSANDO", 5),
                    _reuniao("OUTRA", "AGUARDANDO_VALIDACAO", 300),
                ]
            }
        )

        assert ata_presa.destravar_presas(banco, AGORA) == ["VELHA"]

        assert [r["status_ata"] for r in banco.tabelas["reunioes"]] == ["ERRO", "PROCESSANDO", "AGUARDANDO_VALIDACAO"]


class TestJob:
    def test_o_job_roda_a_cada_5_minutos(self):
        from app.cron import scheduler as cron

        try:
            cron.start_scheduler()
            job = cron.scheduler.get_job("atas_presas")
            assert job is not None
            assert job.func is cron.destravar_atas_presas
            assert isinstance(job.trigger, IntervalTrigger)
            assert job.trigger.interval == timedelta(minutes=5)
            assert job.max_instances == 1
        finally:
            cron.stop_scheduler()

    def test_o_job_usa_o_banco_e_a_hora_com_fuso(self, monkeypatch):
        from app.cron import scheduler as cron

        banco = Banco({"reunioes": []})
        monkeypatch.setattr(cron, "_supabase", lambda: banco)
        chamadas = []
        monkeypatch.setattr(ata_presa, "destravar_presas", lambda sb, agora: chamadas.append((sb, agora.tzinfo)))

        cron.destravar_atas_presas()

        assert chamadas == [(banco, UTC)]

    def test_falha_do_banco_nao_derruba_o_scheduler(self, monkeypatch):
        from app.cron import scheduler as cron

        def _quebra():
            raise RuntimeError("banco fora")

        monkeypatch.setattr(cron, "_supabase", _quebra)

        cron.destravar_atas_presas()
