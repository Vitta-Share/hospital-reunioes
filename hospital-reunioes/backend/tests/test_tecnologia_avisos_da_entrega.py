"""Os avisos de Em produção e de demonstração pronta (issue #1560, PRD #1548).

Na passagem para Em produção (o webhook de deploy e a reconciliação de hora em
hora) e na chegada de um link novo de Demonstração, sai um aviso TECNOLOGIA no
sino e um e-mail, com o link para o Documento do card. No card do diretor
avisa o autor; no card da Vitta, os Super admins que não são Desenvolvedores.
A carga do histórico não passa por esse caminho.

Os dublês são os do webhook do GitHub e do webhook de deploy: o mesmo Supabase
em memória, o mesmo GitHub falso e as mesmas travas autouse contra rede.
"""

from __future__ import annotations

import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_tecnologia_webhook_deploy import (  # noqa: E402
    HISTORICO,
    _avisar,
    _corpo_do_deploy,
    _entregue_por_pr,
    _fechada_em,
    _segredo_do_deploy_configurado,  # noqa: F401  (autouse)
)
from test_tecnologia_webhook_github import (  # noqa: E402
    _corpo,
    _entregar,
    _GithubFalso,
    _issue,
    _ja_sincronizada,
    _montar,
    _pessoa,
    _pr_do_app,  # noqa: F401  (autouse)
    _reset_rate_limiter,  # noqa: F401  (autouse)
    _segredo_configurado,  # noqa: F401  (autouse)
    _sem_github_de_verdade,  # noqa: F401  (autouse)
    _sem_pr_aberto,  # noqa: F401  (autouse)
)

from app.config import settings  # noqa: E402
from app.services import email_service, github_client, tecnologia_sincronizacao  # noqa: E402
from app.services.conhecimento import CONHECIMENTO_DIR  # noqa: E402

DIRETOR = _pessoa("P1", "Diretor Geral", email="diretor@hsm.test")
DIRETORA = _pessoa("P3", "Diretora Clínica", email="clinica@hsm.test")
DESENVOLVEDOR = _pessoa("P2", "Pedro Rezende", email="pedro@vitta.test", github_login="pedrorezendefig")
DESLIGADO = _pessoa("P4", "Diretor Antigo", email="antigo@hsm.test", ativo=False)
CADASTRO = [DIRETOR, DIRETORA, DESENVOLVEDOR, DESLIGADO]

VIDEO = "https://youtu.be/demo-do-selo"


@pytest.fixture(autouse=True)
def emails(monkeypatch) -> list[str]:
    """Todo e-mail que sairia pela Resend, de qualquer modulo. Desde a ADR 0117
    o aviso da Tecnologia e so no sino: a lista fica vazia."""
    enviados: list[str] = []
    monkeypatch.setattr(email_service, "_resend_configurado", lambda: True)
    monkeypatch.setattr(
        email_service, "_enviar_via_resend", lambda _para, assunto, *a, **kw: enviados.append(assunto) or True
    )
    monkeypatch.setattr(settings, "frontend_url", "https://app.hsm.test")
    return enviados


def _avisos(sb) -> list[dict]:
    return [n for n in sb.tabelas.get("notificacoes", []) if n.get("tipo") == "TECNOLOGIA"]


def _subir(monkeypatch, demanda_campos: dict | None = None):
    """O card Entregue da issue #673 e o webhook da subida que a leva a Em produção."""
    gh = _GithubFalso({673: _fechada_em(673, "2026-10-08T12:30:00Z")})
    cliente, sb, _ = _montar(
        demandas=[_entregue_por_pr(gh, 673, "D1", **{"autor_id": DIRETOR["id"], **(demanda_campos or {})})],
        participantes=CADASTRO,
        github=gh,
        monkeypatch=monkeypatch,
    )
    return cliente, sb


class TestEmProducaoAvisa:
    def test_em_producao_avisa_o_autor_do_card_do_diretor_uma_vez(self, monkeypatch, emails):
        cliente, sb = _subir(monkeypatch)

        _avisar(cliente, _corpo_do_deploy())

        avisos = _avisos(sb)
        assert [(a["destinatario_id"], a["referencia_id"]) for a in avisos] == [(DIRETOR["id"], "D1")]
        assert emails == []

    def test_webhook_repetido_e_reconciliacao_depois_nao_avisam_de_novo(self, monkeypatch, emails):
        cliente, sb = _subir(monkeypatch)

        _avisar(cliente, _corpo_do_deploy())
        _avisar(cliente, _corpo_do_deploy())
        monkeypatch.setattr(github_client, "ler_historico_de_deploys", lambda: HISTORICO)
        tecnologia_sincronizacao.reconciliar_em_producao(sb)

        assert len(_avisos(sb)) == 1
        assert emails == []

    def test_a_reconciliacao_avisa_quando_o_webhook_nao_chegou(self, monkeypatch, emails):
        _, sb = _subir(monkeypatch)
        monkeypatch.setattr(github_client, "ler_historico_de_deploys", lambda: HISTORICO)

        tecnologia_sincronizacao.reconciliar_em_producao(sb)
        tecnologia_sincronizacao.reconciliar_em_producao(sb)

        assert [a["destinatario_id"] for a in _avisos(sb)] == [DIRETOR["id"]]
        assert emails == []


class TestQuemEAvisado:
    def test_card_vitta_avisa_os_super_admins_sem_login_do_github(self, monkeypatch, emails):
        cliente, sb = _subir(monkeypatch, {"origem": "vitta", "autor_id": DESENVOLVEDOR["id"]})

        _avisar(cliente, _corpo_do_deploy())

        assert sorted(a["destinatario_id"] for a in _avisos(sb)) == [DIRETOR["id"], DIRETORA["id"]]
        assert emails == []

    def test_card_do_diretor_avisa_so_o_autor(self, monkeypatch, emails):
        cliente, sb = _subir(monkeypatch, {"autor_id": DIRETORA["id"]})

        _avisar(cliente, _corpo_do_deploy())

        assert [a["destinatario_id"] for a in _avisos(sb)] == [DIRETORA["id"]]


def _com_demonstracao(url: str) -> dict:
    return {**_issue(673), "body": f"## Para o diretor\n\nO selo se atualiza sozinho.\n\n<!-- demonstracao: {url} -->"}


class TestDemonstracaoAvisa:
    def _editar(self, monkeypatch, issue: dict, **campos):
        """Entrega o `issues.edited` da raiz e devolve o banco."""
        gh = _GithubFalso({673: issue})
        guardada = _ja_sincronizada(_GithubFalso({673: _issue(673)}), 673, autor_id=DIRETOR["id"], **campos)
        cliente, sb, _ = _montar(demandas=[guardada], participantes=CADASTRO, github=gh, monkeypatch=monkeypatch)
        _entregar(cliente, _corpo(acao="edited"))
        return sb

    def test_demonstracao_nova_gera_um_aviso(self, monkeypatch, emails):
        sb = self._editar(monkeypatch, _com_demonstracao(VIDEO))

        avisos = _avisos(sb)
        assert [(a["destinatario_id"], a["titulo"]) for a in avisos] == [(DIRETOR["id"], "Demonstração pronta")]
        assert emails == []

    def test_o_mesmo_link_de_novo_nao_avisa(self, monkeypatch, emails):
        sb = self._editar(
            monkeypatch,
            _com_demonstracao(VIDEO),
            demonstracao_url=VIDEO,
            demonstracao_em="2026-11-08T10:00:00+00:00",
            o_que_muda="Antes.",
        )

        assert _avisos(sb) == []
        assert emails == []


class TestOKit:
    def test_o_kit_da_tecnologia_diz_os_avisos_da_entrega(self):
        texto = (CONHECIMENTO_DIR / "tecnologia.md").read_text(encoding="utf-8")

        for trecho in ("entra em produção", "vídeo de demonstração fica pronto", "pelo sino"):
            assert trecho in texto, trecho
