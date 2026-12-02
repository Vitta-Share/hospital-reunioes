"""Notificações do NSP no design system (issue #2409, PRD #2342, ADR 0118).

Com o visual novo, a lista de Notificações vira uma linha por caso, e os
anexos saem da linha: quem abre os casos passa a vê-los na tela do caso. O
backend entrega os anexos no caso aberto, sem o caminho no bucket, como já
entrega na lista. O texto do Produto no Kit de conhecimento diz a tela nova.
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.dirname(__file__))

from test_seguranca_do_paciente_anexos import FOTO, PDF, _caso_com_anexos  # noqa: E402
from test_seguranca_do_paciente_notificacoes import (  # noqa: E402, F401
    MEMBRO,
    PELO_MODULO,
    PRESIDENTE,
    _cliente,
    _reset_rate_limiter,
    _secao_do_kit,
)


def test_o_caso_aberto_traz_os_anexos_sem_o_caminho_no_bucket():
    banco, notificacao_id, (foto, pdf) = _caso_com_anexos()

    for pessoa in (PRESIDENTE, MEMBRO):
        resposta = _cliente(banco, pessoa).get(f"{PELO_MODULO}/{notificacao_id}")

        assert resposta.status_code == 200, resposta.text
        assert resposta.json()["anexos"] == [
            {"id": foto["id"], "content_type": "image/jpeg", "tamanho_bytes": len(FOTO)},
            {"id": pdf["id"], "content_type": "application/pdf", "tamanho_bytes": len(PDF)},
        ]
        assert foto["storage_path"] not in resposta.text


def test_o_kit_diz_as_notificacoes_no_visual_novo():
    secao = _secao_do_kit("O que já está no ar")
    for termo in (
        "No visual novo do hospital",
        "agrupadas pela etapa",
        "o selo à esquerda",
        "pela cor do prazo",
        "cinza quando o caso ainda não tem prazo",
        "os anexos ficam na tela do caso",
        "Triar",
    ):
        assert termo in secao, termo
