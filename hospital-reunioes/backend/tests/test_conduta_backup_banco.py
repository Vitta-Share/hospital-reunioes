"""O backup do Canal de Conduta num Postgres de verdade (issue #2330).

Sobe um Postgres descartável com dois bancos: a origem, com participantes e
casos, e o de teste, só com o esquema e uma linha velha. Prova que o `pg_dump`
leva só as tabelas `conduta_*`, que a carga entra no banco de teste mesmo sem
os participantes e com o gatilho de imutabilidade, e que o `restaurar` inteiro
termina em "restauração conferida". O bucket é o falso do outro arquivo.

Sem `initdb` na máquina o teste pula; no CI ele falha, para não ficar verde
sobre nada.
"""

from __future__ import annotations

import base64
import os
import secrets

import pytest
from test_conduta_backup import SENHA, BucketFalso
from test_pendencia_historico_banco import _bin_do_postgres, _Postgres

from app.config import settings
from app.services.conduta.cifra import cifrar_texto
from scripts import conduta_backup

RELATO = "A chefia trocou a minha escala depois que eu reclamei"

ESQUEMA = """
CREATE TABLE participantes (id VARCHAR(10) PRIMARY KEY, nome_completo TEXT);
CREATE TABLE conduta_casos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  protocolo TEXT NOT NULL UNIQUE,
  relato_cifrado TEXT NOT NULL,
  aberto_por VARCHAR(10) REFERENCES participantes(id)
);
CREATE TABLE conduta_trilha (
  id BIGSERIAL PRIMARY KEY,
  caso_id UUID NOT NULL REFERENCES conduta_casos(id),
  acao TEXT NOT NULL
);
CREATE FUNCTION conduta_imutavel() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'conduta_trilha é imutável'; END $$;
CREATE TRIGGER conduta_trilha_imutavel BEFORE UPDATE OR DELETE ON conduta_trilha
  FOR EACH ROW EXECUTE FUNCTION conduta_imutavel();
"""


@pytest.fixture(scope="module")
def postgres():
    bindir = _bin_do_postgres()
    if bindir is None:
        if os.environ.get("CI"):
            pytest.fail("O CI precisa do initdb para provar o backup no banco.")
        pytest.skip("Sem initdb nesta máquina.")
    pg = _Postgres(bindir)
    pg.porta = "54330"
    pg.subir()
    try:
        pg.ok("CREATE DATABASE origem; CREATE DATABASE teste;")
        yield pg
    finally:
        pg.descer()


def _url(pg, banco: str) -> str:
    return f"postgresql://postgres@/{banco}?host={pg.socket}&port={pg.porta}"


def _sql(pg, banco: str, comando: str) -> str:
    return conduta_backup.BancoPostgres(_url(pg, banco), pg.bindir)._psql(comando)


@pytest.fixture
def bancos(postgres, monkeypatch):
    monkeypatch.setattr(settings, "conduta_chave_cifra", base64.b64encode(secrets.token_bytes(32)).decode())
    monkeypatch.setattr(conduta_backup, "SCRYPT_N", 2**10)
    BucketFalso.buckets = {}
    for banco in ("origem", "teste"):
        _sql(postgres, banco, "DROP TABLE IF EXISTS conduta_trilha, conduta_casos, participantes CASCADE")
        _sql(postgres, banco, "DROP FUNCTION IF EXISTS conduta_imutavel()")
        conduta_backup.BancoPostgres(_url(postgres, banco), postgres.bindir)._rodar(
            ["psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], entrada=ESQUEMA
        )
    _sql(
        postgres,
        "origem",
        "INSERT INTO participantes VALUES ('P1', 'Pessoa da origem');"
        "INSERT INTO conduta_casos (protocolo, relato_cifrado, aberto_por)"
        f" VALUES ('CC-1', '{cifrar_texto(RELATO)}', 'P1');"
        f"INSERT INTO conduta_casos (protocolo, relato_cifrado) VALUES ('CC-2', '{cifrar_texto('outro')}');"
        "INSERT INTO conduta_trilha (caso_id, acao)"
        " SELECT id, 'caso_aberto' FROM conduta_casos WHERE protocolo = 'CC-1'",
    )
    _sql(
        postgres,
        "teste",
        "INSERT INTO participantes VALUES ('X', 'Só do teste');"
        "INSERT INTO conduta_casos (protocolo, relato_cifrado, aberto_por)"
        f" VALUES ('VELHO', '{cifrar_texto('velho')}', 'X');"
        "INSERT INTO conduta_trilha (caso_id, acao) SELECT id, 'velha' FROM conduta_casos",
    )
    return postgres


def test_o_dump_leva_so_as_tabelas_do_canal_e_conta_as_linhas(bancos):
    esquema, dados, contagens = conduta_backup.BancoPostgres(_url(bancos, "origem"), bancos.bindir).exportar()

    assert contagens == {"conduta_casos": 2, "conduta_trilha": 1}
    assert "CREATE TABLE public.conduta_casos" in esquema
    assert "participantes" not in dados
    assert "Pessoa da origem" not in dados


def test_o_manifesto_conta_um_registro_com_separador_de_linha_unicode_como_um_so(bancos):
    # O COPY em texto não escapa U+2028, U+2029, U+0085 nem 0x1C a 0x1E;
    # só o "\n" fecha um registro do dump.
    _sql(
        bancos,
        "origem",
        "INSERT INTO conduta_trilha (caso_id, acao) SELECT id,"
        " 'a' || chr(8232) || 'b' || chr(8233) || 'c' || chr(133) || 'd' || chr(28) || chr(29) || chr(30) || 'e'"
        " FROM conduta_casos WHERE protocolo = 'CC-2'",
    )

    _, _, contagens = conduta_backup.BancoPostgres(_url(bancos, "origem"), bancos.bindir).exportar()

    assert contagens == {"conduta_casos": 2, "conduta_trilha": 2}


def test_a_carga_entra_no_banco_de_teste_sem_os_participantes_e_apaga_o_que_havia(bancos):
    _, dados, contagens = conduta_backup.BancoPostgres(_url(bancos, "origem"), bancos.bindir).exportar()
    teste = conduta_backup.BancoPostgres(_url(bancos, "teste"), bancos.bindir)

    teste.carregar(list(contagens), dados)

    assert teste.contar("conduta_casos") == 2
    assert teste.contar("conduta_trilha") == 1
    protocolos = _sql(bancos, "teste", "SELECT string_agg(protocolo, ',' ORDER BY protocolo) FROM conduta_casos")
    assert protocolos == "CC-1,CC-2"
    assert teste.um_cifrado("conduta_casos").startswith("v1:")
    assert teste.um_cifrado("conduta_trilha") is None
    # O gatilho volta a valer depois da carga.
    with pytest.raises(conduta_backup.BackupError, match="imutável"):
        teste._psql("DELETE FROM conduta_trilha")


def test_backup_e_restaurar_no_postgres_terminam_em_restauracao_conferida(bancos, tmp_path, capsys):
    ambiente = {
        "CONDUTA_BACKUP_BANCO_URL": _url(bancos, "origem"),
        "SUPABASE_URL": "https://producao.exemplo",
        "SUPABASE_SERVICE_ROLE_KEY": "chave-de-producao",
        "CONDUTA_RESTAURAR_BANCO_URL": _url(bancos, "teste"),
        "CONDUTA_RESTAURAR_SUPABASE_URL": "http://127.0.0.1:54351",
        "CONDUTA_RESTAURAR_SERVICE_ROLE_KEY": "chave-de-teste",
        "CONDUTA_PRODUCAO_BANCO_URL": _url(bancos, "origem"),
    }
    BucketFalso.buckets[("https://producao.exemplo", "conduta-arquivos")] = {"a/b.bin": b"\x00cifrado"}

    def rodar(argv):
        return conduta_backup.main(
            argv,
            ler_senha=lambda _pergunta: SENHA,
            ambiente=ambiente,
            abrir_banco=lambda url: conduta_backup.BancoPostgres(url, bancos.bindir),
            abrir_bucket=BucketFalso,
        )

    assert rodar(["backup", "--saida", str(tmp_path)]) == 0
    (arquivo,) = tmp_path.glob("*.backup")
    assert RELATO.encode() not in arquivo.read_bytes()

    assert rodar(["restaurar", str(arquivo)]) == 0

    saida = capsys.readouterr().out
    assert "1 tabelas com um registro cifrado aberto pela CONDUTA_CHAVE_CIFRA" in saida
    assert saida.rstrip().endswith("restauração conferida")
