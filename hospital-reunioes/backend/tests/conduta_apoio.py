"""Dublê do banco para os testes do Canal de Conduta (issue #1820).

Desde a issue #2500 é uma especialização do banco em memória da casa
(`banco_em_memoria`), com o que é só do Canal: as tabelas imutáveis e as chaves
únicas do módulo, e a trilha, que confere a cadeia como o trigger da migration
175 (a linha nova aponta para a última do caso), para o serviço ser exercitado
contra a mesma recusa que o banco faz.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from banco_em_memoria import Armazem, _Bucket, _Consulta
from banco_em_memoria import Banco as BancoDaCasa
from postgrest.exceptions import APIError

__all__ = ["IMUTAVEIS", "UNICAS", "Armazem", "Banco", "_Bucket", "_Consulta"]

# As tabelas que o banco não deixa alterar (migrations 175, 185, 193 e 214).
IMUTAVEIS = (
    "conduta_trilha",
    "conduta_prazos_vencidos",
    "conduta_depoimento_arquivos",
    "conduta_depoimento_conferencia",
    "conduta_relatorios",
    "conduta_selos",
    "conduta_entregas_do_parecer",
    "conduta_votos",
    "conduta_trava_preenchimentos",
    "conduta_trava_confirmacoes",
    "conduta_ciencias_do_codigo",
    "conduta_atas",
    "conduta_reuniao_conferencia",
    "conduta_relato_anexos",
)

# As chaves únicas que o módulo usa para não gravar duas vezes (migrations 185, 193 e 214).
UNICAS = {
    "conduta_prazos_vencidos": ("caso_id", "prazo_em"),
    "conduta_contestacoes": ("caso_id",),
    "conduta_contestacao_votos": ("contestacao_id", "participante_id"),
    "conduta_participacao_votos": ("contestacao_id", "participante_id"),
    "conduta_depoimento_arquivos": ("depoimento_id", "tipo", "versao", "pagina"),
    "conduta_depoimento_conferencia": ("depoimento_id", "item"),
    "conduta_relatorios": ("caso_id", "tipo", "versao"),
    "conduta_selos": ("caso_id",),
    "conduta_entregas_do_parecer": ("caso_id",),
    "conduta_votos": ("caso_id", "rodada", "participante_id"),
    "conduta_trava_preenchimentos": ("caso_id", "versao"),
    "conduta_trava_confirmacoes": ("caso_id", "item", "participante_id"),
    "conduta_ciencias_do_codigo": ("caso_id", "versao"),
    "conduta_atas": ("caso_id", "versao"),
    "conduta_reuniao_transcricoes": ("caso_id", "versao"),
    "conduta_reuniao_conferencia": ("caso_id", "item"),
}


class Banco(BancoDaCasa):
    def __init__(self, tabelas: dict[str, list[dict]] | None = None):
        super().__init__(tabelas, unicas=UNICAS, imutaveis=IMUTAVEIS)
        self.falhas_da_trilha = 0

    def gravar(self, nome: str, linha: dict[str, Any]) -> dict[str, Any]:
        if nome == "conduta_trilha":
            if self.falhas_da_trilha:
                self.falhas_da_trilha -= 1
                raise APIError({"code": "23514", "message": "A trilha do caso é uma cadeia"})
            do_caso = [x for x in self.tabelas.get(nome, []) if x["caso_id"] == linha["caso_id"]]
            ultimo = max(do_caso, key=lambda x: x["seq"])["codigo"] if do_caso else None
            if linha.get("codigo_anterior") != ultimo:
                raise APIError({"code": "23514", "message": "A trilha do caso é uma cadeia"})
            linha = {**linha, "seq": next(self._seq)}
        elif nome == "conduta_registro":
            # O DEFAULT now() da migration 184.
            linha = {"id": str(uuid.uuid4()), "registrado_em": datetime.now(UTC).isoformat(), **linha}
        else:
            return super().gravar(nome, linha)
        self.tabelas.setdefault(nome, []).append(linha)
        return dict(linha)
