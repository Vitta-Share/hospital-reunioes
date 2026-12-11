"""O Nível do prazo na página do caso (issue #2408, PRD #2342, ADR 0118).

A página do caso da Ouvidoria, do Núcleo e do Comitê abre com o mesmo
cabeçalho, e o selo dele pinta pelo `nivel_do_prazo` que o servidor calcula,
o mesmo da linha da fila. As três rotas que abrem um caso passam a trazer
`nivel_do_prazo` e `rotulo_do_selo`, calculados pela mesma conta da fila:

1. o Dossiê da Ouvidoria, aberto pelo protocolo;
2. o caso do Núcleo;
3. o caso do Comitê de Conduta.

Os bancos são os dublês em memória dos testes de cada rota. Nenhum dado de
pessoa real.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import sys
from datetime import timedelta

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from test_conduta_triagem import (  # noqa: E402
    COORDENACAO,
    DENTRO_RAPIDO,
    HOJE,
    MEMBRO,
    Comite,
    _chave,  # noqa: F401  (a chave da cifra do relato, autouse)
)
from test_ouvidoria_pagina_do_caso import OUVIDOR, _abrir, _client, _manifestacao, _SupabaseFake  # noqa: E402
from test_seguranca_do_paciente_notificacoes import PRESIDENTE  # noqa: E402
from test_seguranca_do_paciente_suplente_em_exercicio import DIRETOR, _banco, _cliente  # noqa: E402
from test_seguranca_do_paciente_triagem import CLINICO, OBITO, _notificacao, _sugestao  # noqa: E402

from app.routers import seguranca_do_paciente_notificacoes as nsp_router  # noqa: E402

# ═══════════════════════════════════════════════════════════════════════════
# 1. O Dossiê da Ouvidoria
# ═══════════════════════════════════════════════════════════════════════════

# O `AGORA` da suíte da página do caso: terça, 01/09/2026, 14h de Brasília.
CASOS_DO_DOSSIE = {
    "vencido": (
        {"status": "aguardando_area", "prazo_area_em": "2026-08-31T20:00:00+00:00"},
        (5, "Vencido há 1 dia"),
    ),
    "no prazo": (
        {"status": "aguardando_area", "prazo_area_em": "2026-09-11T20:00:00+00:00"},
        (2, "Vence 11/09, 17:00"),
    ),
    "encerrado": (
        {"status": "encerrado", "prazo_area_em": "2026-08-31T20:00:00+00:00"},
        (1, "Encerrado"),
    ),
    # O elogio não vence (issue #1618): o selo fica cinza.
    "elogio": (
        {"status": "aguardando_area", "tipo_manifestacao": "elogio", "prazo_area_em": None},
        (0, "Sem prazo"),
    ),
}


@pytest.mark.parametrize("campos, esperado", CASOS_DO_DOSSIE.values(), ids=CASOS_DO_DOSSIE.keys())
def test_o_dossie_traz_o_nivel_do_prazo_da_fila(monkeypatch, campos, esperado):
    client, _ = _client(monkeypatch, OUVIDOR, _SupabaseFake([_manifestacao(**campos)]))

    resposta = _abrir(client, "2026-0007")

    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert (corpo["nivel_do_prazo"], corpo["rotulo_do_selo"]) == esperado


# ═══════════════════════════════════════════════════════════════════════════
# 2. O caso do Núcleo
# ═══════════════════════════════════════════════════════════════════════════

# Quarta-feira, 26/08/2026, 14h de Brasília, como na suíte da fila do Núcleo.
AGORA_DO_NUCLEO = dt.datetime(2026, 8, 26, 17, 0, tzinfo=dt.UTC)


def _abrir_no_nucleo(monkeypatch, caso: dict, prazos: list[tuple[str, str]]) -> dict:
    banco = _banco([caso])
    banco.tabelas["nsp_prazos_do_caso"] = [
        {
            "id": f"prazo-{marco}",
            "notificacao_id": caso["id"],
            "marco": marco,
            "tipo": "interno",
            "valor": 1,
            "unidade": "dias_uteis",
            "contado_de": "2026-08-20T12:00:00+00:00",
            "vence_em": vence_em,
        }
        for marco, vence_em in prazos
    ]
    monkeypatch.setattr(nsp_router.relogio, "agora", lambda: AGORA_DO_NUCLEO)
    resposta = _cliente(banco, PRESIDENTE).get(f"/api/nsp/notificacoes/{caso['id']}")
    assert resposta.status_code == 200, resposta.text
    return resposta.json()


def test_o_caso_do_nucleo_traz_o_nivel_do_prazo_mais_proximo(monkeypatch):
    caso = _notificacao(1, estado="classificada")

    corpo = _abrir_no_nucleo(monkeypatch, caso, [("inicio_da_investigacao", "2026-08-26T20:00:00+00:00")])

    assert (corpo["nivel_do_prazo"], corpo["rotulo_do_selo"]) == (4, "Vence hoje, 17:00")


def test_o_caso_do_nucleo_antes_da_triagem_fica_sem_prazo(monkeypatch):
    corpo = _abrir_no_nucleo(monkeypatch, _notificacao(1, estado="recebida"), [])

    assert (corpo["nivel_do_prazo"], corpo["rotulo_do_selo"]) == (0, "Sem prazo")


# ═══════════════════════════════════════════════════════════════════════════
# 3. O caso do Comitê de Conduta
# ═══════════════════════════════════════════════════════════════════════════


def _rapido(comite: Comite, prazo) -> str:
    caso = comite.caso()
    comite.ok(COORDENACAO, caso, "triagem", DENTRO_RAPIDO)
    comite._linha(caso)["prazo_em"] = prazo.isoformat()
    return caso


def test_o_caso_do_comite_traz_o_nivel_do_prazo_do_rito():
    comite = Comite()
    vencido = _rapido(comite, HOJE - timedelta(days=1))

    corpo = comite.abrir(MEMBRO, vencido)

    assert (corpo["nivel_do_prazo"], corpo["rotulo_do_selo"]) == (5, "Vencido há 1 dia")


def test_o_caso_do_comite_ainda_sem_rito_fica_sem_prazo():
    comite = Comite()
    caso = comite.caso()

    corpo = comite.abrir(MEMBRO, caso)

    assert (corpo["nivel_do_prazo"], corpo["rotulo_do_selo"]) == (0, "Sem prazo")


def test_o_selo_do_caso_do_comite_e_o_mesmo_da_lista():
    """A página e a fila dizem a mesma coisa do mesmo caso."""
    comite = Comite()
    caso = _rapido(comite, HOJE)
    da_lista = {c["id"]: c for c in comite.cliente(MEMBRO).get("/api/comite-de-conduta/casos").json()["casos"]}[caso]

    corpo = comite.abrir(MEMBRO, caso)

    assert (corpo["nivel_do_prazo"], corpo["rotulo_do_selo"]) == (
        da_lista["nivel_do_prazo"],
        da_lista["rotulo_do_selo"],
    )


# ═══════════════════════════════════════════════════════════════════════════
# 4. O título do caso da Ouvidoria: o assunto
# ═══════════════════════════════════════════════════════════════════════════


def test_o_dossie_traz_o_assunto_que_vira_o_titulo_do_caso(monkeypatch):
    """O cartão do caso tem o assunto de uma linha como título (issue #2408)."""
    linha = _manifestacao(assunto="Espera acima de duas horas na recepcao")
    client, _ = _client(monkeypatch, OUVIDOR, _SupabaseFake([linha]))

    corpo = _abrir(client, "2026-0007").json()

    assert corpo["assunto"] == "Espera acima de duas horas na recepcao"


def test_o_dossie_sem_assunto_devolve_nulo(monkeypatch):
    client, _ = _client(monkeypatch, OUVIDOR, _SupabaseFake([_manifestacao(assunto=None)]))

    corpo = _abrir(client, "2026-0007").json()

    assert "assunto" in corpo and corpo["assunto"] is None


# ═══════════════════════════════════════════════════════════════════════════
# 5. O cartão do caso do Núcleo: a faixa, o tipo do incidente e a linha do tempo
# ═══════════════════════════════════════════════════════════════════════════


def _abrir_o_caso(pessoa, caso: dict, triagens: list[dict]) -> dict:
    resposta = _cliente(_banco([caso], triagens), pessoa).get(f"/api/nsp/notificacoes/{caso['id']}")
    assert resposta.status_code == 200, resposta.text
    return resposta.json()


def test_o_caso_em_triagem_traz_a_faixa_sugerida_e_o_tipo_do_incidente():
    caso = _notificacao(3, estado="em_triagem")
    sugestao = _sugestao(caso, **OBITO, criado_em="2026-11-03T10:05:00+00:00")

    corpo = _abrir_o_caso(PRESIDENTE, caso, [sugestao])

    assert corpo["faixa_sugerida"] == "A"
    assert corpo["faixa"] is None
    assert corpo["categoria"] == CLINICO
    assert corpo["linha_do_tempo"] == [
        {"marco": "registrada", "em": caso["criado_em"], "origem": "qr"},
        {"marco": "sugestao", "em": "2026-11-03T10:05:00+00:00", "faixa": "A"},
    ]


def test_o_caso_triado_traz_a_faixa_confirmada_e_quem_decidiu():
    caso = _notificacao(4, estado="classificada")
    sugestao = _sugestao(caso, **OBITO)
    decisao = _sugestao(
        caso, versao=2, autor_tipo="pessoa", autor_id="P1", faixa="B", criado_em="2026-11-04T15:00:00+00:00"
    )

    corpo = _abrir_o_caso(PRESIDENTE, caso, [sugestao, decisao])

    assert (corpo["faixa"], corpo["faixa_sugerida"]) == ("B", "A")
    assert corpo["linha_do_tempo"][-1] == {
        "marco": "triagem",
        "em": "2026-11-04T15:00:00+00:00",
        "faixa": "B",
        "quem": "Pessoa de Teste P1",
    }


def test_sem_triagem_o_caso_vem_sem_faixa_e_so_com_o_registro():
    caso = _notificacao(5, estado="recebida")

    corpo = _abrir_o_caso(PRESIDENTE, caso, [])

    assert (corpo["faixa"], corpo["faixa_sugerida"], corpo["categoria"]) == (None, None, None)
    assert [m["marco"] for m in corpo["linha_do_tempo"]] == ["registrada"]


def test_a_diretoria_recebe_os_mesmos_campos_sem_quem_notificou_nem_quem_decidiu():
    caso = _notificacao(6, estado="classificada")
    decisao = _sugestao(caso, versao=2, autor_tipo="pessoa", autor_id="P1", **OBITO)

    corpo = _abrir_o_caso(DIRETOR, caso, [_sugestao(caso, **OBITO), decisao])

    assert corpo["faixa"] == "A"
    assert corpo["categoria"] == CLINICO
    assert [m["marco"] for m in corpo["linha_do_tempo"]] == ["registrada", "sugestao", "triagem"]
    assert "quem" not in corpo["linha_do_tempo"][-1]
    assert "notificante" not in corpo
    assert "Pessoa de Teste P1" not in json.dumps(corpo)


# ═══════════════════════════════════════════════════════════════════════════
# 6. Os Anexos no caso do Núcleo: o cartão mostra os arquivos com o Abrir
# ═══════════════════════════════════════════════════════════════════════════


def _abrir_com_anexo(pessoa, caso: dict, triagens: list[dict]) -> dict:
    banco = _banco([caso], triagens)
    banco.tabelas["nsp_notificacao_anexos"] = [
        {
            "id": "anexo-1",
            "notificacao_id": caso["id"],
            "storage_path": "nsp/caminho-secreto.jpg",
            "content_type": "image/jpeg",
            "tamanho_bytes": 1234,
            "criado_em": "2026-11-03T10:00:00+00:00",
        }
    ]
    resposta = _cliente(banco, pessoa).get(f"/api/nsp/notificacoes/{caso['id']}")
    assert resposta.status_code == 200, resposta.text
    return resposta.json()


def test_o_caso_do_nucleo_traz_os_anexos_sem_o_caminho_no_bucket():
    caso = _notificacao(7, estado="classificada")

    corpo = _abrir_com_anexo(PRESIDENTE, caso, [])

    assert corpo["anexos"] == [{"id": "anexo-1", "content_type": "image/jpeg", "tamanho_bytes": 1234}]
    assert "caminho-secreto" not in json.dumps(corpo)


def test_a_diretoria_abre_o_caso_sem_os_anexos():
    caso = _notificacao(8, estado="classificada")
    decisao = _sugestao(caso, versao=2, autor_tipo="pessoa", autor_id="P1", **OBITO)

    corpo = _abrir_com_anexo(DIRETOR, caso, [_sugestao(caso, **OBITO), decisao])

    assert corpo["anexos"] == []
