"""Conferência por foto das telas contra a referência (issue #2461, PRD #2342).

A ferramenta fotografa as telas do app no localhost, numa janela do Chrome que
um humano abriu e logou, e monta a página lado a lado com as capturas do site
de referência. Estes testes rodam sem navegador: chamam as partes puras da
ferramenta (a tabela, a troca por dados fictícios, a trava de vazamento, a
saída) e leem o código dela atrás do que ela promete nunca fazer.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))

import conferencia_por_foto as conferencia  # noqa: E402

# O pacote do diretor (3-auditoria/capturas): 40 de computador e 19 de celular.
CAPTURAS_DO_PACOTE = 59


def test_a_tabela_cobre_as_59_capturas_do_pacote():
    capturas = conferencia.capturas_da_tabela(conferencia.carregar_tabela())
    assert len(capturas) == CAPTURAS_DO_PACOTE
    assert len(set(capturas)) == CAPTURAS_DO_PACOTE
    assert len([c for c in capturas if c.startswith("desktop/")]) == 40
    assert len([c for c in capturas if c.startswith("celular/")]) == 19


def _pacote(raiz: Path, capturas: list[str]) -> Path:
    """Um pacote de mentira no mesmo caminho do de verdade, com PNGs vazios."""
    pasta = raiz / "local/anexos/2342/apoio/2026-11-29/entrega-vitta/3-auditoria/capturas"
    for captura in capturas:
        (pasta / captura).parent.mkdir(parents=True, exist_ok=True)
        (pasta / captura).write_bytes(b"")
    return pasta


def test_captura_do_pacote_sem_rota_na_tabela_trava(tmp_path):
    tabela = {
        "inicio": {"rota": "/inicio", "capturas": ["desktop/superadmin_inicio.png"]},
        "rotinas": {"rota": "", "capturas": ["celular/rotinas.png"]},
    }
    pasta = _pacote(
        tmp_path,
        ["desktop/superadmin_inicio.png", "celular/rotinas.png", "desktop/superadmin_nova.png"],
    )

    assert conferencia.pasta_das_capturas(tmp_path) == pasta
    problemas = conferencia.conferir_tabela(tabela, pasta)

    assert problemas == [
        "captura sem rota na tabela: celular/rotinas.png",
        "captura sem rota na tabela: desktop/superadmin_nova.png",
    ]


def test_toda_tela_da_tabela_tem_rota_do_app():
    tabela = conferencia.carregar_tabela()
    sem_rota = [nome for nome, tela in tabela.items() if not tela["rota"].startswith("/")]
    assert sem_rota == []


RAIZ_PRINCIPAL = conferencia.raiz_do_clone_principal()


@pytest.mark.skipif(
    conferencia.pasta_das_capturas(RAIZ_PRINCIPAL) is None,
    reason="o pacote do diretor não foi baixado nesta máquina (arquivo_de_apoio.py 2342)",
)
def test_a_tabela_bate_com_o_pacote_baixado():
    pasta = conferencia.pasta_das_capturas(RAIZ_PRINCIPAL)
    assert conferencia.conferir_tabela(conferencia.carregar_tabela(), pasta) == []
