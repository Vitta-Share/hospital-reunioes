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


def _rodar(argv, *, senha=SENHA, ambiente=None, banco=BancoFalso, bucket=BucketFalso):
    return conduta_backup.main(
        argv,
        ler_senha=lambda _pergunta: senha,
        ambiente=ambiente or _ambiente(),
        abrir_banco=banco,
        abrir_bucket=bucket,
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


class BancoQuePerdeUmaLinha(BancoFalso):
    def carregar(self, tabelas, dados):
        super().carregar(tabelas, dados)
        self.tabelas["conduta_casos"].pop()


class BucketQueMudaUmArquivo(BucketFalso):
    def enviar(self, caminho, dados):
        super().enviar(caminho, dados + b"!" if caminho == "c1/anexo-1.bin" else dados)


def test_restaurar_acusa_a_linha_que_falta_numa_tabela(tmp_path, capsys):
    _producao_com_um_caso()
    arquivo = _backup(tmp_path)

    assert _rodar(["restaurar", str(arquivo)], banco=BancoQuePerdeUmaLinha) == 1

    saida = capsys.readouterr().out
    assert "divergência: conduta_casos: 2 linhas no backup, 1 no banco de teste" in saida
    assert "restauração conferida" not in saida


def test_restaurar_acusa_o_arquivo_que_mudou_no_bucket(tmp_path, capsys):
    _producao_com_um_caso()
    arquivo = _backup(tmp_path)

    assert _rodar(["restaurar", str(arquivo)], bucket=BucketQueMudaUmArquivo) == 1

    saida = capsys.readouterr().out
    assert "divergência: c1/anexo-1.bin: o hash no bucket de teste não bate com o do backup" in saida
    assert "c1/depoimentos/d1.bin" not in saida
    assert "restauração conferida" not in saida


def test_restaurar_acusa_a_tabela_que_a_chave_da_cifra_nao_abre(tmp_path, capsys, monkeypatch):
    _producao_com_um_caso()
    arquivo = _backup(tmp_path)
    monkeypatch.setattr(settings, "conduta_chave_cifra", base64.b64encode(secrets.token_bytes(32)).decode())

    assert _rodar(["restaurar", str(arquivo)]) == 1

    saida = capsys.readouterr().out
    assert "divergência: conduta_casos: a CONDUTA_CHAVE_CIFRA não abre o registro cifrado" in saida


@pytest.mark.parametrize(
    "destino",
    [
        URL_PRODUCAO,
        # A mesma máquina e o mesmo banco com outra senha e outro parâmetro.
        "postgresql://postgres:outra@DB.producao.exemplo:5432/postgres?sslmode=require",
        "postgresql://postgres:outra@db.producao.exemplo/postgres",
    ],
)
def test_restaurar_recusa_o_banco_de_producao(tmp_path, capsys, destino):
    _producao_com_um_caso()
    arquivo = _backup(tmp_path)
    antes = json.dumps(BancoFalso.servidores, sort_keys=True)

    assert _rodar(["restaurar", str(arquivo)], ambiente=_ambiente(CONDUTA_RESTAURAR_BANCO_URL=destino)) == 1

    assert "o banco de destino é o de produção" in capsys.readouterr().err
    assert json.dumps(BancoFalso.servidores, sort_keys=True) == antes


def test_restaurar_recusa_quando_nao_sabe_qual_e_o_banco_de_producao(tmp_path, capsys):
    _producao_com_um_caso()
    arquivo = _backup(tmp_path)

    assert _rodar(["restaurar", str(arquivo)], ambiente=_ambiente(CONDUTA_PRODUCAO_BANCO_URL="")) == 1

    assert "CONDUTA_PRODUCAO_BANCO_URL" in capsys.readouterr().err
    assert URL_TESTE not in BancoFalso.servidores


def test_senha_errada_falha_sem_mostrar_o_conteudo(tmp_path, capsys):
    _producao_com_um_caso()
    arquivo = _backup(tmp_path)
    capsys.readouterr()

    assert _rodar(["restaurar", str(arquivo)], senha="outra-senha-qualquer") == 1

    saida = capsys.readouterr()
    assert "senha errada ou arquivo alterado; nada foi aberto" in saida.err
    tudo = saida.out + saida.err
    for trecho in ("conduta_casos", "c1/anexo-1.bin", "relato_cifrado", "assedio_moral"):
        assert trecho not in tudo
    assert URL_TESTE not in BancoFalso.servidores


def test_o_script_nao_aceita_senha_por_argumento():
    for argv in (["backup", "--senha", SENHA], ["restaurar", "x.backup", "--senha", SENHA], ["backup", "-p", SENHA]):
        with pytest.raises(SystemExit) as saida:
            _rodar(argv)
        assert saida.value.code == 2


def test_nenhum_segredo_aparece_no_log_nem_no_erro(tmp_path, capsys, caplog):
    caplog.set_level(logging.DEBUG)
    _producao_com_um_caso()
    segredos = [
        SENHA,
        SERVICE_KEY,
        SERVICE_KEY_TESTE,
        "senha-do-banco-de-producao",
        "senha-do-banco-de-teste",
        settings.conduta_chave_cifra,
    ]

    class BancoQueFalhaContandoAUrl(BancoFalso):
        def __init__(self, url):
            super().__init__(url)
            self.url = url

        def contar(self, tabela):
            raise RuntimeError(f"conexão recusada em {self.url} com a chave {SERVICE_KEY_TESTE}")

    arquivo = _backup(tmp_path)
    assert _rodar(["restaurar", str(arquivo)]) == 0
    assert _rodar(["restaurar", str(arquivo)], banco=BancoQueFalhaContandoAUrl) == 1
    assert _rodar(["restaurar", str(arquivo)], senha="senha-errada-do-teste") == 1

    saida = capsys.readouterr()
    tudo = saida.out + saida.err + caplog.text
    assert "conexão recusada em" in tudo
    for segredo in segredos:
        assert segredo not in tudo


def test_o_arquivo_de_backup_nao_tem_texto_em_claro_dos_casos(tmp_path):
    _producao_com_um_caso()
    # O pior caso: o relato em claro no banco e no bucket.
    BancoFalso.servidores[URL_PRODUCAO]["conduta_casos"][0]["observacao"] = RELATO
    BucketFalso.buckets[("https://producao.exemplo", "conduta-arquivos")]["c1/claro.txt"] = RELATO.encode()

    conteudo = _backup(tmp_path).read_bytes()

    assert RELATO.encode() not in conteudo
    assert "plantão de sábado".encode() not in conteudo
    assert b"conduta_casos" not in conteudo


def test_o_procedimento_cobre_backup_restauracao_vazamento_rota_especial_e_troca_de_chave():
    procedimento = Path(__file__).resolve().parents[3] / "docs" / "conduta" / "backup-e-vazamento.md"
    texto = procedimento.read_text(encoding="utf-8")

    for secao in ("## Backup", "## Restauração", "## Vazamento", "### Rota Especial", "### Chave ou senha exposta"):
        assert f"\n{secao}" in texto
    for regra in (
        "24 horas",
        "três dias úteis",
        "Resolução CD/ANPD nº 15/2024",
        "cinco anos",
        "manual interno da Vitta",
    ):
        assert regra in texto
    # Travessão e meia-risca (ADR 0013), pelo código para não entrarem aqui.
    for traco in (chr(0x2014), chr(0x2013)):
        assert traco not in texto
