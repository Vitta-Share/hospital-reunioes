"""O backup cifrado do Canal de Conduta e a restauração num banco de teste
(issue #2330, procedimento em `docs/conduta/backup-e-vazamento.md`).

`backup` exporta o esquema e os dados das tabelas `conduta_*` e os arquivos
do bucket `conduta-arquivos` e grava tudo num arquivo só, cifrado com a senha
do backup (scrypt e AES-256-GCM). Dentro vai um manifesto com as linhas de
cada tabela e o hash de cada arquivo. O destino padrão é `local/conduta-backup/`,
fora do git.

`restaurar` abre o arquivo com a senha, carrega os dados num banco de teste
que já tem as migrations e os arquivos num bucket de teste, e confere contra o
manifesto: linhas por tabela, hash de cada arquivo e um registro cifrado de
cada tabela aberto com a `CONDUTA_CHAVE_CIFRA`. Recusa o banco de produção.

Nenhum segredo entra por argumento: a senha é pedida no terminal, sem eco, e
o resto vem do ambiente. Nenhum desses valores sai em log nem em erro.

    cd hospital-reunioes/backend
    uv run python -m scripts.conduta_backup backup [--saida <pasta>]
    uv run python -m scripts.conduta_backup restaurar <arquivo>

Ambiente do `backup`: `CONDUTA_BACKUP_BANCO_URL`, `SUPABASE_URL` e
`SUPABASE_SERVICE_ROLE_KEY`. Do `restaurar`: `CONDUTA_RESTAURAR_BANCO_URL`,
`CONDUTA_RESTAURAR_SUPABASE_URL`, `CONDUTA_RESTAURAR_SERVICE_ROLE_KEY`,
`CONDUTA_PRODUCAO_BANCO_URL` e `CONDUTA_CHAVE_CIFRA`. O `pg_dump` e o `psql`
vêm do PATH e precisam ser da versão do servidor ou mais novos.
"""

from __future__ import annotations

import argparse
import getpass
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tarfile
from collections.abc import Callable, Mapping
from datetime import datetime
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

from app.services.conduta.cifra import CifraIndisponivelError, chave_configurada, decifrar_texto

BUCKET = "conduta-arquivos"
BUCKET_DE_TESTE = "conduta-arquivos-restauracao"
DESTINO_PADRAO = Path(__file__).resolve().parents[3] / "local" / "conduta-backup"
CONFERIDA = "restauração conferida"

_CABECALHO = b"CONDUTA-BACKUP-v1\n"
SCRYPT_N = 2**17
_MAIOR_LOG_N = 20
_BYTES_DO_SAL = 16
_BYTES_DO_NONCE = 12
_MENOR_SENHA = 12
_TABELA = re.compile(r"conduta_[a-z0-9_]+")
_COPY = re.compile(r"^COPY public\.(conduta_[a-z0-9_]+) \(.*\) FROM stdin;$")

# Os valores destas variáveis nunca aparecem na saída.
_SEGREDOS_DO_AMBIENTE = (
    "CONDUTA_BACKUP_BANCO_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "CONDUTA_RESTAURAR_BANCO_URL",
    "CONDUTA_RESTAURAR_SERVICE_ROLE_KEY",
    "CONDUTA_PRODUCAO_BANCO_URL",
    "CONDUTA_CHAVE_CIFRA",
)


class ErroDoBackup(Exception):
    """Falha com mensagem para quem roda; nunca carrega segredo."""


# A cifra do arquivo ----------------------------------------------------------


def _chave_da_senha(senha: str, sal: bytes, log_n: int) -> bytes:
    return Scrypt(salt=sal, length=32, n=2**log_n, r=8, p=1).derive(senha.encode("utf-8"))


def cifrar_pacote(conteudo: bytes, senha: str) -> bytes:
    log_n = SCRYPT_N.bit_length() - 1
    sal = os.urandom(_BYTES_DO_SAL)
    nonce = os.urandom(_BYTES_DO_NONCE)
    prefixo = _CABECALHO + bytes([log_n]) + sal + nonce
    return prefixo + AESGCM(_chave_da_senha(senha, sal, log_n)).encrypt(nonce, conteudo, prefixo)


def abrir_pacote(dados: bytes, senha: str) -> bytes:
    if not dados.startswith(_CABECALHO):
        raise ErroDoBackup("o arquivo não é um backup do Canal de Conduta")
    inicio = len(_CABECALHO)
    log_n = dados[inicio]
    sal = dados[inicio + 1 : inicio + 1 + _BYTES_DO_SAL]
    fim = inicio + 1 + _BYTES_DO_SAL + _BYTES_DO_NONCE
    nonce = dados[inicio + 1 + _BYTES_DO_SAL : fim]
    if log_n > _MAIOR_LOG_N or len(dados) <= fim:
        raise ErroDoBackup("o arquivo de backup está corrompido")
    try:
        return AESGCM(_chave_da_senha(senha, sal, log_n)).decrypt(nonce, dados[fim:], dados[:fim])
    except InvalidTag:
        raise ErroDoBackup("senha errada ou arquivo alterado; nada foi aberto") from None


# O conteúdo do arquivo -------------------------------------------------------


def _sha256(dados: bytes) -> str:
    return hashlib.sha256(dados).hexdigest()


def _empacotar(partes: dict[str, bytes]) -> bytes:
    saida = io.BytesIO()
    with tarfile.open(fileobj=saida, mode="w:gz") as tar:
        for nome, dados in partes.items():
            info = tarfile.TarInfo(nome)
            info.size = len(dados)
            tar.addfile(info, io.BytesIO(dados))
    return saida.getvalue()


def _desempacotar(pacote: bytes) -> dict[str, bytes]:
    with tarfile.open(fileobj=io.BytesIO(pacote), mode="r:gz") as tar:
        return {m.name: tar.extractfile(m).read() for m in tar.getmembers() if m.isfile()}


def fazer_backup(banco, bucket) -> tuple[bytes, dict]:
    esquema, dados, contagens = banco.exportar()
    arquivos = {caminho: bucket.baixar(caminho) for caminho in bucket.listar()}
    manifesto = {
        "versao": 1,
        "criado_em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "tabelas": contagens,
        "arquivos": {caminho: _sha256(conteudo) for caminho, conteudo in arquivos.items()},
    }
    partes = {
        "manifesto.json": json.dumps(manifesto, ensure_ascii=False, indent=2).encode("utf-8"),
        "esquema.sql": esquema.encode("utf-8"),
        "dados.sql": dados.encode("utf-8"),
        **{f"arquivos/{caminho}": conteudo for caminho, conteudo in arquivos.items()},
    }
    return _empacotar(partes), manifesto


def restaurar_e_conferir(pacote: bytes, banco, bucket) -> tuple[list[str], int]:
    """Carrega no destino e devolve as divergências e quantas tabelas tiveram
    um registro cifrado aberto com a chave."""
    partes = _desempacotar(pacote)
    manifesto = json.loads(partes["manifesto.json"])
    tabelas = manifesto["tabelas"]
    banco.carregar(list(tabelas), partes["dados.sql"].decode("utf-8"))
    for caminho in manifesto["arquivos"]:
        bucket.enviar(caminho, partes[f"arquivos/{caminho}"])

    divergencias = []
    for tabela, linhas in tabelas.items():
        no_teste = banco.contar(tabela)
        if no_teste != linhas:
            divergencias.append(f"{tabela}: {linhas} linhas no backup, {no_teste} no banco de teste")
    for caminho, esperado in manifesto["arquivos"].items():
        if _sha256(bucket.baixar(caminho)) != esperado:
            divergencias.append(f"{caminho}: o hash no bucket de teste não bate com o do backup")
    abertas = 0
    for tabela in tabelas:
        cifrado = banco.um_cifrado(tabela)
        if cifrado is None:
            continue
        try:
            decifrar_texto(cifrado)
            abertas += 1
        except CifraIndisponivelError:
            divergencias.append(f"{tabela}: a CONDUTA_CHAVE_CIFRA não abre o registro cifrado")
    return divergencias, abertas


# O banco de verdade ----------------------------------------------------------


def _alvo(url: str) -> dict[str, str]:
    """As variáveis do libpq para a URL. A senha vai pelo ambiente do
    processo filho, nunca pela linha de comando."""
    partes = urlparse(url)
    if partes.scheme not in ("postgresql", "postgres"):
        raise ErroDoBackup("a URL do banco precisa começar com postgresql://")
    consulta = {chave: valores[-1] for chave, valores in parse_qs(partes.query).items()}
    alvo = {
        "PGHOST": consulta.get("host") or partes.hostname or "",
        "PGPORT": str(consulta.get("port") or partes.port or 5432),
        "PGUSER": unquote(partes.username or ""),
        "PGPASSWORD": unquote(partes.password or ""),
        "PGDATABASE": unquote(partes.path.lstrip("/")) or unquote(partes.username or ""),
    }
    if "sslmode" in consulta:
        alvo["PGSSLMODE"] = consulta["sslmode"]
    return {chave: valor for chave, valor in alvo.items() if valor}


def mesmo_banco(url_a: str, url_b: str) -> bool:
    def chave(url):
        alvo = _alvo(url)
        return alvo.get("PGHOST", "").lower(), alvo.get("PGPORT"), alvo.get("PGDATABASE")

    return chave(url_a) == chave(url_b)


def contar_linhas_do_dump(dados: str) -> dict[str, int]:
    contagens: dict[str, int] = {}
    tabela = None
    for linha in dados.splitlines():
        if tabela is None:
            achado = _COPY.match(linha)
            if achado:
                tabela = achado.group(1)
                contagens[tabela] = 0
        elif linha == "\\.":
            tabela = None
        else:
            contagens[tabela] += 1
    return contagens


def _nome_de_tabela(tabela: str) -> str:
    if not _TABELA.fullmatch(tabela):
        raise ErroDoBackup("o manifesto traz uma tabela fora do Canal de Conduta")
    return tabela


class BancoPostgres:
    def __init__(self, url: str, bindir: Path | None = None):
        self._ambiente = {**os.environ, **_alvo(url)}
        self._bindir = bindir

    def _rodar(self, comando: list[str], entrada: str | None = None) -> str:
        programa = str(self._bindir / comando[0]) if self._bindir else comando[0]
        try:
            feito = subprocess.run(
                [programa, *comando[1:]], input=entrada, capture_output=True, text=True, env=self._ambiente
            )
        except FileNotFoundError:
            raise ErroDoBackup(f"{comando[0]} não está instalado") from None
        if feito.returncode != 0:
            raise ErroDoBackup(f"{comando[0]} falhou: {feito.stderr.strip()[-800:]}")
        return feito.stdout

    def _psql(self, sql: str) -> str:
        return self._rodar(["psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", sql]).strip()

    def exportar(self) -> tuple[str, str, dict[str, int]]:
        filtro = ["--no-owner", "--no-privileges", "--table", "public.conduta_*"]
        esquema = self._rodar(["pg_dump", "--schema-only", *filtro])
        dados = self._rodar(["pg_dump", "--data-only", *filtro])
        return esquema, dados, contar_linhas_do_dump(dados)

    def carregar(self, tabelas: list[str], dados: str) -> None:
        # O banco de teste tem as migrations, mas não as linhas de fora do
        # módulo (participantes, protocolos): o modo réplica desliga as
        # chaves estrangeiras e os gatilhos de imutabilidade só nesta carga.
        apagar = "".join(f"DELETE FROM public.{_nome_de_tabela(t)};\n" for t in tabelas)
        script = (
            "BEGIN;\nSET LOCAL session_replication_role = replica;\n" + apagar + dados + "\nCOMMIT;\n"
        )
        self._rodar(["psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], entrada=script)

    def contar(self, tabela: str) -> int:
        return int(self._psql(f"SELECT count(*) FROM public.{_nome_de_tabela(tabela)}"))

    def um_cifrado(self, tabela: str) -> str | None:
        valor = self._psql(
            "SELECT campo.value FROM public."
            + _nome_de_tabela(tabela)
            + " AS linha, jsonb_each_text(to_jsonb(linha)) AS campo"
            " WHERE campo.value LIKE 'v1:%' LIMIT 1"
        )
        return valor or None


# O bucket de verdade ---------------------------------------------------------


class BucketSupabase:
    def __init__(self, url: str, chave: str, nome: str):
        from supabase import create_client

        self._storage = create_client(url, chave).storage
        self._nome = nome
        if nome == BUCKET_DE_TESTE and not any(b.id == nome for b in self._storage.list_buckets()):
            self._storage.create_bucket(nome, options={"public": False})

    def listar(self, prefixo: str = "") -> list[str]:
        caminhos: list[str] = []
        inicio = 0
        while True:
            itens = self._storage.from_(self._nome).list(prefixo, {"limit": 1000, "offset": inicio})
            for item in itens:
                caminho = f"{prefixo}/{item['name']}" if prefixo else item["name"]
                # A pasta vem sem id; o arquivo, com.
                caminhos.extend([caminho] if item.get("id") else self.listar(caminho))
            if len(itens) < 1000:
                return sorted(caminhos)
            inicio += 1000

    def baixar(self, caminho: str) -> bytes:
        return self._storage.from_(self._nome).download(caminho)

    def enviar(self, caminho: str, dados: bytes) -> None:
        self._storage.from_(self._nome).upload(
            caminho, dados, {"content-type": "application/octet-stream", "upsert": "true"}
        )


# A linha de comando ----------------------------------------------------------


def _argumentos() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="conduta_backup", description="Backup cifrado do Canal de Conduta. A senha é pedida no terminal."
    )
    comandos = parser.add_subparsers(dest="comando", required=True)
    backup = comandos.add_parser("backup", help="exporta e cifra o módulo num arquivo só")
    backup.add_argument("--saida", type=Path, default=DESTINO_PADRAO, help="pasta do arquivo")
    restaurar = comandos.add_parser("restaurar", help="restaura num banco de teste e confere")
    restaurar.add_argument("arquivo", type=Path)
    return parser


def _exigir(ambiente: Mapping[str, str], nome: str) -> str:
    valor = ambiente.get(nome, "")
    if not valor:
        raise ErroDoBackup(f"falta a variável de ambiente {nome}")
    return valor


def _sem_segredos(texto: str, segredos: list[str]) -> str:
    for segredo in sorted(segredos, key=len, reverse=True):
        texto = texto.replace(segredo, "***")
    return texto


def _segredos(ambiente: Mapping[str, str], senha: str) -> list[str]:
    valores = [senha] + [ambiente.get(nome, "") for nome in _SEGREDOS_DO_AMBIENTE]
    for nome in _SEGREDOS_DO_AMBIENTE:
        if nome.endswith("_URL") and ambiente.get(nome):
            senha_da_url = urlparse(ambiente[nome]).password
            valores += [senha_da_url or "", unquote(senha_da_url or "")]
    return [valor for valor in valores if len(valor) >= 4]


def _backup(args, ler_senha, ambiente, abrir_banco, abrir_bucket, guarda: list[str]) -> int:
    banco = abrir_banco(_exigir(ambiente, "CONDUTA_BACKUP_BANCO_URL"))
    bucket = abrir_bucket(
        _exigir(ambiente, "SUPABASE_URL"), _exigir(ambiente, "SUPABASE_SERVICE_ROLE_KEY"), BUCKET
    )
    senha = ler_senha("Senha do backup: ")
    guarda.append(senha)
    if len(senha) < _MENOR_SENHA:
        raise ErroDoBackup(f"a senha precisa de pelo menos {_MENOR_SENHA} caracteres")
    if ler_senha("Repita a senha: ") != senha:
        raise ErroDoBackup("as duas senhas não são iguais")
    pacote, manifesto = fazer_backup(banco, bucket)
    args.saida.mkdir(parents=True, exist_ok=True)
    destino = args.saida / f"conduta-{datetime.now():%Y-%m-%d-%H%M%S}.backup"
    destino.write_bytes(cifrar_pacote(pacote, senha))
    destino.chmod(0o600)
    linhas = sum(manifesto["tabelas"].values())
    print(f"backup gravado em {destino}")
    print(f"{len(manifesto['tabelas'])} tabelas, {linhas} linhas, {len(manifesto['arquivos'])} arquivos do bucket")
    return 0


def _restaurar(args, ler_senha, ambiente, abrir_banco, abrir_bucket, guarda: list[str]) -> int:
    destino = _exigir(ambiente, "CONDUTA_RESTAURAR_BANCO_URL")
    producao = ambiente.get("CONDUTA_PRODUCAO_BANCO_URL", "")
    if not producao:
        raise ErroDoBackup("falta a CONDUTA_PRODUCAO_BANCO_URL; sem ela não dá para provar que o destino é de teste")
    if mesmo_banco(destino, producao):
        raise ErroDoBackup("o banco de destino é o de produção; o restaurar só roda num banco de teste")
    if not chave_configurada():
        raise ErroDoBackup("a CONDUTA_CHAVE_CIFRA está ausente ou malformada")
    senha = ler_senha("Senha do backup: ")
    guarda.append(senha)
    pacote = abrir_pacote(args.arquivo.read_bytes(), senha)
    banco = abrir_banco(destino)
    bucket = abrir_bucket(
        _exigir(ambiente, "CONDUTA_RESTAURAR_SUPABASE_URL"),
        _exigir(ambiente, "CONDUTA_RESTAURAR_SERVICE_ROLE_KEY"),
        BUCKET_DE_TESTE,
    )
    divergencias, abertas = restaurar_e_conferir(pacote, banco, bucket)
    for divergencia in divergencias:
        print(f"divergência: {divergencia}")
    if divergencias:
        print(f"restauração com {len(divergencias)} divergência(s)")
        return 1
    print(f"{abertas} tabelas com um registro cifrado aberto pela CONDUTA_CHAVE_CIFRA")
    print(CONFERIDA)
    return 0


def main(
    argv: list[str] | None = None,
    *,
    ler_senha: Callable[[str], str] = getpass.getpass,
    ambiente: Mapping[str, str] = os.environ,
    abrir_banco: Callable = BancoPostgres,
    abrir_bucket: Callable = BucketSupabase,
) -> int:
    args = _argumentos().parse_args(argv)
    comando = _backup if args.comando == "backup" else _restaurar
    guarda: list[str] = []
    try:
        return comando(args, ler_senha, ambiente, abrir_banco, abrir_bucket, guarda)
    except Exception as erro:
        mensagem = _sem_segredos(f"{erro}", _segredos(ambiente, guarda[0] if guarda else ""))
        tipo = "" if isinstance(erro, ErroDoBackup) else f"{type(erro).__name__}: "
        print(f"erro: {tipo}{mensagem}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
