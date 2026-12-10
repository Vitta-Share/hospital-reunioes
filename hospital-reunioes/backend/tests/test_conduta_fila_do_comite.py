"""A fila Gravações do Comitê sem destino e o BUSCAR NA FILA no cartão do
depoimento (issue #2608, PRD #2286, ADR 0115, decisões 8 e 15).

A gravação com código C que não casa com nenhum depoimento em aberto (ou que
chega com a chave do Comitê desligada) espera numa fila que só o Comitê vê,
com texto e áudio cifrados, sem o título. Puxar leva a gravação a um
depoimento ou à reunião do caso, como a chegada pelo código. O que ninguém
puxa some com 15 dias, com aviso no sétimo em MINHA VEZ.

O cartão do depoimento ganha "BUSCAR NA FILA", que puxa da fila Transcrições
sem destino, das Reuniões: o áudio fica "Não se aplica", com o motivo.

O Fireflies é dublê; o banco e o Storage são os de `conduta_apoio`, e a cifra
é de verdade, com uma chave gerada na hora.
"""

from __future__ import annotations

import datetime as dt

import test_conduta_gravacao_do_fireflies as _fireflies
from test_conduta_depoimentos import (  # noqa: F401 (a fixture da chave entra pelo import)
    BASE,
    COORDENACAO,
    DE_FORA,
    MEMBRO,
    _chave,
)
from test_conduta_gravacao_do_fireflies import (
    AGORA,
    AUDIO,
    DO_DEPOIMENTO,
    FALA,
    SEM_DONO,
    _depoimento_com_codigo,
    _item,
    _itens_da_minha_vez,
    _recibo,
)

from app.config import settings
from app.services import gravacoes_do_fireflies
from app.services.conduta import cifra, fila_do_comite

FILA = "conduta_gravacoes_sem_destino"
# O mundo do Fireflies (o dublê da API, o banco e o Comitê) é o da issue #2603.
mundo = _fireflies.mundo


def _fila(mundo) -> list[dict]:
    return mundo.banco.tabelas.get(FILA, [])


def _decifrado(mundo, caminho: str) -> bytes:
    return cifra.decifrar_arquivo(mundo.banco.storage.objetos[("conduta-arquivos", caminho)])


# ═══════════════════════════════════════════════════════════════════════════
# O recibo C sem destino vira item da fila, cifrado, e sai do Fireflies
# ═══════════════════════════════════════════════════════════════════════════


class TestChegadaAFila:
    def test_codigo_c_sem_destino_entra_na_fila_cifrado_e_sai_do_fireflies(self, mundo):
        mundo.gravar("01KSEM", titulo=f"{SEM_DONO} depoimento")

        assert gravacoes_do_fireflies.receber(mundo.banco, "01KSEM") == "do_comite"

        (item,) = _fila(mundo)
        assert item["meeting_id"] == "01KSEM"
        assert item["data"] == "2026-12-09"
        assert item["hora"] == "14:00:00"
        assert item["duracao_minutos"] == 38.0
        assert "titulo" not in item
        assert f"Fulano: {FALA}" in _decifrado(mundo, item["transcricao_path"]).decode("utf-8")
        assert _decifrado(mundo, item["audio_path"]) == AUDIO
        guardados = [v for (b, _c), v in mundo.banco.storage.objetos.items() if b == "conduta-arquivos"]
        assert all(FALA.encode() not in v and b"voz de quem depoe" not in v for v in guardados)
        assert mundo.fireflies.apagadas == ["01KSEM"]
        assert item["apagada_no_fireflies_em"] == AGORA.isoformat()
        recibo = _recibo(mundo, "01KSEM")
        assert recibo.get("titulo") is None and recibo.get("texto") is None
        assert mundo.atas == []

    def test_com_a_chave_desligada_entra_so_o_texto_e_a_gravacao_fica_no_fireflies(self, mundo, monkeypatch):
        monkeypatch.setattr(settings, "fireflies_comite_ligado", False)
        _depoimento_com_codigo(mundo)
        mundo.gravar("01KDESL", titulo=f"{DO_DEPOIMENTO} depoimento")

        assert gravacoes_do_fireflies.receber(mundo.banco, "01KDESL") == "do_comite"

        (item,) = _fila(mundo)
        assert f"Fulano: {FALA}" in _decifrado(mundo, item["transcricao_path"]).decode("utf-8")
        assert item.get("audio_path") is None
        assert mundo.fireflies.baixados == []
        assert mundo.fireflies.apagadas == []


# ═══════════════════════════════════════════════════════════════════════════
# A fila sem título, só para quem tem depoimento ou reunião em aberto
# ═══════════════════════════════════════════════════════════════════════════


def _cliente(mundo, pid: str):
    """O cliente do Comitê com a rota da fila."""
    from app.routers import conduta_fila_do_comite

    cliente = mundo.comite.cliente(pid)
    cliente.app.include_router(conduta_fila_do_comite.router, prefix="/api")
    return cliente


def _na_fila(mundo, meeting_id: str = "01KSEM") -> str:
    mundo.gravar(meeting_id, titulo=f"{SEM_DONO} depoimento")
    gravacoes_do_fireflies.receber(mundo.banco, meeting_id)
    return next(i["id"] for i in _fila(mundo) if i["meeting_id"] == meeting_id)


def _reuniao_em_aberto(mundo) -> str:
    caso = mundo.comite.caso()
    next(c for c in mundo.banco.tabelas["conduta_casos"] if c["id"] == caso).update(
        {"etapa": "voto", "rito": "completo"}
    )
    return caso


class TestQuemVeAFila:
    def test_a_fila_mostra_data_hora_e_duracao_sem_o_titulo(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        item_id = _na_fila(mundo)

        resposta = _cliente(mundo, MEMBRO).get(f"{BASE}/fila-do-comite")

        assert resposta.status_code == 200, resposta.text
        (item,) = resposta.json()["itens"]
        assert item == {
            "id": item_id,
            "data": "2026-12-09",
            "hora": "14:00:00",
            "duracao_minutos": 38.0,
            "expira_em": (AGORA + dt.timedelta(days=15)).isoformat(),
        }
        assert SEM_DONO not in resposta.text
        assert "Fulano" not in resposta.text
        (destino,) = resposta.json()["destinos"]
        assert destino["tipo"] == "depoimento"
        assert destino["caso_id"] == caso
        assert destino["depoimento_id"] == dep

    def test_sem_depoimento_nem_reuniao_em_aberto_o_portao_nega(self, mundo):
        mundo.comite.caso()
        _na_fila(mundo)

        for pid in (MEMBRO, DE_FORA):
            resposta = _cliente(mundo, pid).get(f"{BASE}/fila-do-comite")
            assert resposta.status_code == 403, (pid, resposta.text)
            assert "itens" not in resposta.text

    def test_depoimento_concluido_nao_abre_a_fila(self, mundo):
        _caso, dep = _depoimento_com_codigo(mundo)
        next(d for d in mundo.banco.tabelas["conduta_depoimentos"] if d["id"] == dep)["concluido_em"] = "2026-12-01"
        _na_fila(mundo)

        assert _cliente(mundo, MEMBRO).get(f"{BASE}/fila-do-comite").status_code == 403

    def test_a_reuniao_do_comite_em_aberto_abre_a_fila(self, mundo):
        caso = _reuniao_em_aberto(mundo)
        _na_fila(mundo)

        resposta = _cliente(mundo, COORDENACAO).get(f"{BASE}/fila-do-comite")

        assert resposta.status_code == 200, resposta.text
        (destino,) = resposta.json()["destinos"]
        assert destino["tipo"] == "reuniao"
        assert destino["caso_id"] == caso
        assert destino["rotulo"] == "Reunião do Comitê"


# ═══════════════════════════════════════════════════════════════════════════
# Puxar leva ao depoimento ou à reunião, como a chegada pelo código
# ═══════════════════════════════════════════════════════════════════════════


class TestPuxar:
    def test_puxar_para_o_depoimento_traz_os_arquivos_a_marca_a_trilha_e_a_tarefa(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        item_id = _na_fila(mundo)

        resposta = _cliente(mundo, MEMBRO).post(f"{BASE}/casos/{caso}/depoimentos/{dep}/fila-do-comite/{item_id}")

        assert resposta.status_code == 200, resposta.text
        assert _fila(mundo) == []
        assert not [c for (b, c) in mundo.banco.storage.objetos if b == "conduta-arquivos" and c.startswith("fila-")]
        cartao = mundo.comite.cartao(MEMBRO, caso, dep)
        assert [v["versao"] for v in cartao["arquivos"]["audio"]] == [1]
        assert [v["versao"] for v in cartao["arquivos"]["transcricao"]] == [1]
        audio_id = cartao["arquivos"]["audio"][0]["paginas"][0]["id"]
        assert mundo.comite.baixar(MEMBRO, caso, dep, audio_id).content == AUDIO
        marca = _item(cartao, "gravacao_apagada")
        assert marca["estado"] == "feito"
        assert marca["marcado_em"] == AGORA.isoformat()
        atos = [i for i in mundo.comite.abrir(MEMBRO, caso)["trilha"]["linha_do_tempo"] if i["tipo"] == "ato"]
        assert [a["titulo"] for a in atos if a["autor"] == "Fireflies (sistema)"] == [
            "anexou a transcrição do depoimento, versão 1",
            "anexou o áudio do depoimento, versão 1",
            "declarou: Apaguei a gravação de áudio da plataforma de gravação",
        ]
        (tarefa,) = [i for i in _itens_da_minha_vez(mundo, MEMBRO) if i["id"] == caso]
        assert tarefa["acao"] == "Abrir os arquivos do depoimento que chegou"

    def test_o_mesmo_item_nao_sai_duas_vezes(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        item_id = _na_fila(mundo)
        cliente = _cliente(mundo, MEMBRO)

        assert cliente.post(f"{BASE}/casos/{caso}/depoimentos/{dep}/fila-do-comite/{item_id}").status_code == 200
        segunda = cliente.post(f"{BASE}/casos/{caso}/depoimentos/{dep}/fila-do-comite/{item_id}")

        assert segunda.status_code == 409
        assert [v["versao"] for v in mundo.comite.cartao(MEMBRO, caso, dep)["arquivos"]["audio"]] == [1]

    def test_quem_nao_abre_o_caso_nao_puxa(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        item_id = _na_fila(mundo)

        resposta = _cliente(mundo, DE_FORA).post(f"{BASE}/casos/{caso}/depoimentos/{dep}/fila-do-comite/{item_id}")

        assert resposta.status_code == 403
        assert len(_fila(mundo)) == 1

    def test_puxar_para_a_reuniao_traz_so_o_texto_com_a_marca(self, mundo):
        caso = _reuniao_em_aberto(mundo)
        item_id = _na_fila(mundo)

        resposta = _cliente(mundo, COORDENACAO).post(f"{BASE}/casos/{caso}/reuniao/fila-do-comite/{item_id}")

        assert resposta.status_code == 200, resposta.text
        assert _fila(mundo) == []
        (transcricao,) = [t for t in mundo.banco.tabelas["conduta_reuniao_transcricoes"] if t["caso_id"] == caso]
        assert f"Fulano: {FALA}" in _decifrado(mundo, transcricao["storage_path"]).decode("utf-8")
        assert not any(
            cifra.decifrar_arquivo(v) == AUDIO
            for (b, _c), v in mundo.banco.storage.objetos.items()
            if b == "conduta-arquivos"
        )
        (marca,) = [
            m
            for m in mundo.banco.tabelas["conduta_reuniao_conferencia"]
            if m["caso_id"] == caso and m["item"] == "gravacao_apagada"
        ]
        assert marca["marcado_em"] == AGORA.isoformat()
        assert "fireflies_apagou" in mundo.comite.trilha(caso)


# ═══════════════════════════════════════════════════════════════════════════
# Com 15 dias o item é apagado; do sétimo dia em diante, aviso em MINHA VEZ
# ═══════════════════════════════════════════════════════════════════════════


def _faltam(mundo, item_id: str, dias: float) -> None:
    """Envelhece o item: faltam `dias` para ele expirar."""
    item = next(i for i in _fila(mundo) if i["id"] == item_id)
    item["expira_em"] = (AGORA + dt.timedelta(days=dias)).isoformat()


def _aviso(mundo, pid: str) -> str | None:
    resposta = _cliente(mundo, pid).get(f"{BASE}/minha-vez")
    assert resposta.status_code == 200, resposta.text
    return resposta.json().get("aviso_da_fila_do_comite")


class TestExpiracao:
    def test_item_com_15_dias_e_apagado_com_os_arquivos(self, mundo):
        velho = _na_fila(mundo, "01KVELHO")
        novo = _na_fila(mundo, "01KNOVO")
        caminhos_do_velho = [
            next(i for i in _fila(mundo) if i["id"] == velho)[c] for c in ("transcricao_path", "audio_path")
        ]
        _faltam(mundo, velho, 0)
        _faltam(mundo, novo, 1)

        assert fila_do_comite.expirar(mundo.banco) == 1

        assert [i["id"] for i in _fila(mundo)] == [novo]
        for caminho in caminhos_do_velho:
            assert ("conduta-arquivos", caminho) not in mundo.banco.storage.objetos

    def test_no_setimo_dia_minha_vez_avisa_quem_ve_a_fila(self, mundo):
        _depoimento_com_codigo(mundo)
        item_id = _na_fila(mundo)
        _faltam(mundo, item_id, 9)
        assert _aviso(mundo, MEMBRO) is None

        _faltam(mundo, item_id, 8)

        aviso = _aviso(mundo, MEMBRO)
        assert aviso is not None
        assert "1 gravação" in aviso
        assert "15 dias" in aviso

    def test_quem_nao_ve_a_fila_nao_recebe_o_aviso(self, mundo):
        mundo.comite.caso()
        item_id = _na_fila(mundo)
        _faltam(mundo, item_id, 3)

        assert _aviso(mundo, MEMBRO) is None


# ═══════════════════════════════════════════════════════════════════════════
# BUSCAR NA FILA traz da fila das Reuniões; o áudio fica "Não se aplica"
# ═══════════════════════════════════════════════════════════════════════════

SEM_CODIGO = "Conversa com o Fulano"


def _na_fila_das_reunioes(mundo, meeting_id: str = "01KREU") -> int:
    mundo.gravar(meeting_id, titulo=SEM_CODIGO)
    assert gravacoes_do_fireflies.receber(mundo.banco, meeting_id) == "na_fila"
    recibo = _recibo(mundo, meeting_id)
    recibo["id"] = 7  # o id do recibo é BIGINT (migration 254)
    return recibo["id"]


class TestBuscarNaFila:
    def test_buscar_na_fila_lista_data_hora_e_duracao_sem_titulo_nem_texto(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        recibo_id = _na_fila_das_reunioes(mundo)

        resposta = _cliente(mundo, MEMBRO).get(f"{BASE}/casos/{caso}/depoimentos/{dep}/fila-das-reunioes")

        assert resposta.status_code == 200, resposta.text
        assert resposta.json()["itens"] == [
            {"id": recibo_id, "data": "2026-12-09", "hora": "14:00:00", "duracao_minutos": 38.0}
        ]
        assert SEM_CODIGO not in resposta.text
        assert FALA not in resposta.text

    def test_quem_nao_abre_o_caso_nao_busca(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        _na_fila_das_reunioes(mundo)

        resposta = _cliente(mundo, DE_FORA).get(f"{BASE}/casos/{caso}/depoimentos/{dep}/fila-das-reunioes")

        assert resposta.status_code == 403

    def test_puxar_da_fila_das_reunioes_traz_o_texto_e_o_audio_fica_nao_se_aplica(self, mundo):
        caso, dep = _depoimento_com_codigo(mundo)
        recibo_id = _na_fila_das_reunioes(mundo)
        cliente = _cliente(mundo, MEMBRO)

        resposta = cliente.post(f"{BASE}/casos/{caso}/depoimentos/{dep}/fila-das-reunioes/{recibo_id}")

        assert resposta.status_code == 200, resposta.text
        cartao = mundo.comite.cartao(MEMBRO, caso, dep)
        (versao,) = cartao["arquivos"]["transcricao"]
        texto = mundo.comite.baixar(MEMBRO, caso, dep, versao["paginas"][0]["id"]).content.decode("utf-8")
        assert f"Fulano: {FALA}" in texto
        audio = _item(cartao, "audio")
        assert audio["estado"] == "nao_se_aplica"
        assert audio["motivo"] == "A gravação chegou sem código."
        recibo = _recibo(mundo, "01KREU")
        assert recibo["estado"] == "entregue"
        assert recibo.get("texto") is None
        (tarefa,) = [i for i in _itens_da_minha_vez(mundo, MEMBRO) if i["id"] == caso]
        assert tarefa["acao"] == "Abrir os arquivos do depoimento que chegou"
        segunda = cliente.post(f"{BASE}/casos/{caso}/depoimentos/{dep}/fila-das-reunioes/{recibo_id}")
        assert segunda.status_code == 409


class TestKitDeConhecimento:
    def test_o_kit_diz_a_fila_do_comite_e_o_buscar_na_fila(self):
        from app.services.conhecimento import CONHECIMENTO_DIR

        texto = (CONHECIMENTO_DIR / "canal-de-conduta.md").read_text(encoding="utf-8")

        assert "### A fila Gravações do Comitê sem destino" in texto
        assert "O que ninguém puxa é apagado com 15 dias. Do sétimo dia em diante, MINHA VEZ avisa" in texto
        assert 'O cartão do depoimento tem "BUSCAR NA FILA"' in texto
        assert '"Não se aplica", com o motivo "A gravação chegou sem código."' in texto
        assert "nada é baixado nem apagado" not in texto
