"""O backup cifrado do Canal de Conduta e a restauração num banco de teste
(issue #2330, `scripts/conduta_backup.py`).

O banco e o bucket entram por fábricas: aqui são falsos em memória, que
guardam as tabelas e os arquivos por URL e por nome de bucket. O caminho real
do banco (`pg_dump` e `psql`) tem o próprio teste, num Postgres descartável,
em `test_conduta_backup_banco.py`.
"""

from __future__ import annotations

import base64
import json
import logging
import secrets
from pathlib import Path

import pytest

from app.config import settings
from app.services.conduta.cifra import cifrar_arquivo, cifrar_texto
from scripts import conduta_backup

RELATO = "O supervisor gritou comigo na frente da equipe no plantão de sábado"
SENHA = "cavalo-bateria-grampo-correto"
URL_PRODUCAO = "postgresql://postgres:senha-do-banco-de-producao@db.producao.exemplo:5432/postgres"
URL_TESTE = "postgresql://postgres:senha-do-banco-de-teste@127.0.0.1:54352/postgres"
SERVICE_KEY = "service-key-de-producao-nao-pode-vazar"
SERVICE_KEY_TESTE = "service-key-de-teste-nao-pode-vazar"


class BancoFalso:
    """Um servidor por URL; `dados` é JSON das tabelas, como o real é SQL."""

    servidores: dict[str, dict[str, list[dict]]] = {}

    def __init__(self, url: str):
        self.tabelas = self.servidores.setdefault(url, {})

    def exportar(self):
        contagens = {nome: len(linhas) for nome, linhas in self.tabelas.items()}
        esquema = "".join(f"CREATE TABLE public.{nome} ();\n" for nome in self.tabelas)
        return esquema, json.dumps(self.tabelas), contagens

    def carregar(self, tabelas, dados):
        carregadas = json.loads(dados)
        for nome in tabelas:
            self.tabelas[nome] = carregadas[nome]

    def contar(self, tabela):
        return len(self.tabelas.get(tabela, []))

    def um_cifrado(self, tabela):
        for linha in self.tabelas.get(tabela, []):
            for valor in linha.values():
                if isinstance(valor, str) and valor.startswith("v1:"):
                    return valor
        return None


class BucketFalso:
    buckets: dict[tuple[str, str], dict[str, bytes]] = {}

    def __init__(self, url: str, chave: str, nome: str):
        self.arquivos = self.buckets.setdefault((url, nome), {})

    def listar(self):
        return sorted(self.arquivos)

    def baixar(self, caminho):
        return self.arquivos[caminho]

    def enviar(self, caminho, dados):
        self.arquivos[caminho] = dados


@pytest.fixture(autouse=True)
def _ambiente_limpo(monkeypatch):
    monkeypatch.setattr(settings, "conduta_chave_cifra", base64.b64encode(secrets.token_bytes(32)).decode())
    BancoFalso.servidores = {}
    BucketFalso.buckets = {}
    # O scrypt de verdade leva meio segundo; o teste não mede a força dele.
    monkeypatch.setattr(conduta_backup, "SCRYPT_N", 2**10)


def _producao_com_um_caso():
    BancoFalso.servidores[URL_PRODUCAO] = {
        "conduta_casos": [
            {"id": "c1", "relato_cifrado": cifrar_texto(RELATO), "categoria": "assedio_moral"},
            {"id": "c2", "relato_cifrado": cifrar_texto("outro relato"), "categoria": "outro"},
        ],
        "conduta_trilha": [{"id": 1, "caso_id": "c1", "evento": "caso_aberto"}],
    }
    BucketFalso.buckets[("https://producao.exemplo", "conduta-arquivos")] = {
        "c1/anexo-1.bin": cifrar_arquivo(b"o audio do relato"),
        "c1/depoimentos/d1.bin": cifrar_arquivo(b"o depoimento"),
    }


def _ambiente(**extra):
    return {
        "CONDUTA_BACKUP_BANCO_URL": URL_PRODUCAO,
        "SUPABASE_URL": "https://producao.exemplo",
        "SUPABASE_SERVICE_ROLE_KEY": SERVICE_KEY,
        "CONDUTA_RESTAURAR_BANCO_URL": URL_TESTE,
        "CONDUTA_RESTAURAR_SUPABASE_URL": "http://127.0.0.1:54351",
        "CONDUTA_RESTAURAR_SERVICE_ROLE_KEY": SERVICE_KEY_TESTE,
        "CONDUTA_PRODUCAO_BANCO_URL": URL_PRODUCAO,
        **extra,
    }


def _rodar(argv, *, senha=SENHA, ambiente=None, banco=BancoFalso):
    return conduta_backup.main(
        argv,
        ler_senha=lambda _pergunta: senha,
        ambiente=ambiente or _ambiente(),
        abrir_banco=banco,
        abrir_bucket=BucketFalso,
    )


def _backup(tmp_path) -> Path:
    assert _rodar(["backup", "--saida", str(tmp_path)]) == 0
    (arquivo,) = tmp_path.glob("*.backup")
    return arquivo


def test_backup_seguido_de_restaurar_termina_em_restauracao_conferida(tmp_path, capsys):
    _producao_com_um_caso()
    arquivo = _backup(tmp_path)

    assert _rodar(["restaurar", str(arquivo)]) == 0

    assert "restauração conferida" in capsys.readouterr().out
    assert BancoFalso.servidores[URL_TESTE] == BancoFalso.servidores[URL_PRODUCAO]
    restaurados = BucketFalso.buckets[("http://127.0.0.1:54351", conduta_backup.BUCKET_DE_TESTE)]
    assert restaurados == BucketFalso.buckets[("https://producao.exemplo", "conduta-arquivos")]
