"""Trocar a transcrição anexada por engano (issue #2365).

A reunião de Coordenação de 30/11/2026 recebeu a transcrição de outra
diretoria e ficou sem saída: o Desmarcar recusa, a correção reescreve sobre a
mesma transcrição e o anexar só aceita PROGRAMADA. A troca apaga transcrição,
Ata e PDF, volta a reunião para PROGRAMADA com data, pauta e participantes, e
registra quem trocou, quando e o motivo. Vale até o envio para assinatura ou a
finalização; reunião com Pendência nunca (ADR 0098).
"""

from __future__ import annotations

import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_seguranca_do_paciente_reunioes import _Banco, _cliente, _pessoa  # noqa: E402

REUNIAO = "RD_20261130_TESTE01"
SUPER_ADMIN = _pessoa("SA1", access_profile="super_admin", is_super_admin=True)
DIRETOR = _pessoa("DIR1", role="diretor")
REGULAR = _pessoa("REG1")
SECRETARIA = _pessoa("SEC1", access_profile="secretaria")


class _Bucket:
    def __init__(self, storage: _Storage, nome: str):
        self._storage = storage
        self._nome = nome

    def remove(self, caminhos: list[str]):
        if self._storage.falhar:
            raise RuntimeError("storage fora do ar")
        arquivos = self._storage.arquivos.setdefault(self._nome, set())
        saiu = [c for c in caminhos if c in arquivos]
        arquivos.difference_update(saiu)
        return [{"name": c} for c in saiu]


class _Storage:
    def __init__(self, arquivos: dict[str, set[str]]):
        self.arquivos = arquivos
        self.falhar = False

    def from_(self, nome: str) -> _Bucket:
        return _Bucket(self, nome)


def _reuniao(status: str) -> dict:
    return {
        "id_reuniao": REUNIAO,
        "data": "2026-11-30",
        "titulo": "Coordenação",
        "tipo": "Coordenação",
        "objetivo": "Pauta da coordenação",
        "status_ata": status,
        "facilitador_id": "SA1",
        "criada_por": "SA1",
        "colegiado_id": None,
        "deleted_at": None,
        "json_ata": {"resumo": "assunto da infraestrutura", "quadro_atribuicoes": [{"acao": "x"}]},
        "total_acoes": 22,
        "hora_inicio": "09:00",
        "hora_fim": "10:00",
        "participantes_nao_reconhecidos": [{"nome": "Fulano"}],
        "url_pdf_preliminar": "https://storage/pdfs/ata_preliminar.pdf",
        "url_transcricao": "https://storage/transcricoes/transcricao.docx",
        "ciclo_correcao": 2,
    }


def _banco(status: str = "AGUARDANDO_VALIDACAO", pendencias: list[dict] | None = None) -> _Banco:
    banco = _Banco(
        {
            "participantes": [dict(SUPER_ADMIN), dict(DIRETOR), dict(REGULAR), dict(SECRETARIA)],
            "reunioes": [_reuniao(status)],
            "reuniao_participantes": [
                {"id_reuniao": REUNIAO, "participante_id": "DIR1"},
                {"id_reuniao": REUNIAO, "participante_id": "REG1"},
            ],
            "pendencias": pendencias or [],
            "audit_log": [],
        }
    )
    banco.storage = _Storage(
        {
            "transcricoes": {f"{REUNIAO}/transcricao.docx", f"{REUNIAO}/transcricao.txt", "OUTRA/transcricao.txt"},
            "pdfs": {f"{REUNIAO}/ata_preliminar.pdf", "OUTRA/ata_preliminar.pdf"},
        }
    )
    return banco


@pytest.fixture(autouse=True)
def _buckets(monkeypatch):
    from app.config import settings
    from app.limiter import limiter

    limiter._storage.reset()
    monkeypatch.setattr(settings, "supabase_storage_bucket_transcricoes", "transcricoes")
    monkeypatch.setattr(settings, "supabase_storage_bucket_pdfs", "pdfs")


def _trocar(pessoa: dict, banco: _Banco, motivo: str | None = "Anexei a transcrição da Infraestrutura"):
    corpo = {} if motivo is None else {"motivo": motivo}
    return _cliente(pessoa, banco).post(f"/api/reunioes/{REUNIAO}/trocar-transcricao", json=corpo)


def _reuniao_no_banco(banco: _Banco) -> dict:
    return banco.tabelas["reunioes"][0]


class TestTrocaFeita:
    @pytest.mark.parametrize("status", ["AGUARDANDO_VALIDACAO", "AGUARDANDO_RESOLUCAO", "ERRO"])
    def test_volta_para_programada_sem_ata_e_mantem_a_reuniao(self, status):
        banco = _banco(status)

        resposta = _trocar(SUPER_ADMIN, banco)

        assert resposta.status_code == 200, resposta.text
        reuniao = _reuniao_no_banco(banco)
        assert reuniao["status_ata"] == "PROGRAMADA"
        assert reuniao["json_ata"] is None
        assert reuniao["total_acoes"] == 0
        assert reuniao["hora_inicio"] is None
        assert reuniao["hora_fim"] is None
        assert reuniao["participantes_nao_reconhecidos"] == []
        assert reuniao["url_pdf_preliminar"] is None
        assert reuniao["url_transcricao"] is None
        assert reuniao["ciclo_correcao"] == 0
        # A reunião continua a mesma: data, pauta e participantes.
        assert reuniao["data"] == "2026-11-30"
        assert reuniao["objetivo"] == "Pauta da coordenação"
        assert reuniao["tipo"] == "Coordenação"
        assert len(banco.tabelas["reuniao_participantes"]) == 2

    def test_a_transcricao_e_o_pdf_saem_do_storage_e_os_de_outra_reuniao_ficam(self):
        banco = _banco()

        assert _trocar(SUPER_ADMIN, banco).status_code == 200

        assert banco.storage.arquivos["transcricoes"] == {"OUTRA/transcricao.txt"}
        assert banco.storage.arquivos["pdfs"] == {"OUTRA/ata_preliminar.pdf"}

    def test_registra_quem_trocou_quando_e_o_motivo(self):
        banco = _banco()

        assert _trocar(DIRETOR, banco).status_code == 200

        [linha] = banco.tabelas["audit_log"]
        assert linha["action"] == "TROCAR_TRANSCRICAO"
        assert linha["target_type"] == "reuniao"
        assert linha["target_id"] == REUNIAO
        assert linha["actor_id"] == "DIR1"
        assert linha["reason"] == "Anexei a transcrição da Infraestrutura"
        assert linha["metadata"]["status_before"] == "AGUARDANDO_VALIDACAO"
        assert linha["metadata"]["total_acoes_descartadas"] == 22


class TestTrocaRecusada:
    @pytest.mark.parametrize("status", ["AGUARDANDO_ASSINATURA", "ASSINADA", "APROVADA", "PROCESSANDO", "PROGRAMADA"])
    def test_fora_da_janela_recusa_e_nada_muda(self, status):
        banco = _banco(status)

        resposta = _trocar(SUPER_ADMIN, banco)

        assert resposta.status_code == 400, resposta.text
        assert _reuniao_no_banco(banco)["json_ata"] is not None
        assert f"{REUNIAO}/transcricao.docx" in banco.storage.arquivos["transcricoes"]
        assert banco.tabelas["audit_log"] == []

    def test_reuniao_com_pendencia_recusa_mesmo_com_status_antigo(self):
        banco = _banco(pendencias=[{"id_acao": "P1", "id_reuniao": REUNIAO, "status": "CANCELADO", "deleted_at": None}])

        resposta = _trocar(SUPER_ADMIN, banco)

        assert resposta.status_code == 409, resposta.text
        assert _reuniao_no_banco(banco)["status_ata"] == "AGUARDANDO_VALIDACAO"
        assert f"{REUNIAO}/transcricao.docx" in banco.storage.arquivos["transcricoes"]

    @pytest.mark.parametrize("motivo", [None, "", "   "])
    def test_sem_motivo_recusa(self, motivo):
        banco = _banco()

        resposta = _trocar(SUPER_ADMIN, banco, motivo)

        assert resposta.status_code == 422, resposta.text
        assert _reuniao_no_banco(banco)["status_ata"] == "AGUARDANDO_VALIDACAO"

    @pytest.mark.parametrize("pessoa", [REGULAR, SECRETARIA])
    def test_papel_sem_permissao_recusa(self, pessoa):
        banco = _banco()

        resposta = _trocar(pessoa, banco)

        assert resposta.status_code == 403, resposta.text
        assert _reuniao_no_banco(banco)["status_ata"] == "AGUARDANDO_VALIDACAO"
        assert f"{REUNIAO}/transcricao.docx" in banco.storage.arquivos["transcricoes"]

    def test_storage_fora_do_ar_nao_mexe_na_reuniao(self):
        banco = _banco()
        banco.storage.falhar = True

        resposta = _trocar(SUPER_ADMIN, banco)

        assert resposta.status_code == 502, resposta.text
        reuniao = _reuniao_no_banco(banco)
        assert reuniao["status_ata"] == "AGUARDANDO_VALIDACAO"
        assert reuniao["json_ata"] is not None
        assert banco.tabelas["audit_log"] == []

    def test_ata_guiada_recusa(self):
        banco = _banco()
        _reuniao_no_banco(banco)["metodo_geracao"] = "GUIADA"

        resposta = _trocar(SUPER_ADMIN, banco)

        assert resposta.status_code == 400, resposta.text
        assert _reuniao_no_banco(banco)["json_ata"] is not None

    def test_quem_chega_depois_de_outra_mudanca_de_etapa_recebe_409_e_nada_sai(self, monkeypatch):
        # Simula o envio para assinatura entre a leitura e a trava.
        banco = _banco()
        original = banco.table

        def table(nome):
            consulta = original(nome)
            if nome == "reunioes":
                update_original = consulta.update

                def update(campos):
                    if campos.get("status_ata") == "PROCESSANDO":
                        _reuniao_no_banco(banco)["status_ata"] = "AGUARDANDO_ASSINATURA"
                    return update_original(campos)

                consulta.update = update
            return consulta

        monkeypatch.setattr(banco, "table", table)

        resposta = _trocar(SUPER_ADMIN, banco)

        assert resposta.status_code == 409, resposta.text
        assert _reuniao_no_banco(banco)["status_ata"] == "AGUARDANDO_ASSINATURA"
        assert f"{REUNIAO}/transcricao.docx" in banco.storage.arquivos["transcricoes"]
        assert banco.tabelas["audit_log"] == []

    def test_reuniao_inexistente_responde_404(self):
        banco = _banco()
        banco.tabelas["reunioes"] = []

        resposta = _trocar(SUPER_ADMIN, banco)

        assert resposta.status_code == 404, resposta.text


def test_fake_do_storage_responde_como_o_supabase():
    # O Storage devolve a lista do que saiu; o fake não pode inventar sucesso.
    storage = _Storage({"b": {"a"}})
    assert storage.from_("b").remove(["a", "z"]) == [{"name": "a"}]
    assert storage.arquivos["b"] == set()
