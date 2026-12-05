"""A leitura da Manifestação pelo módulo, sem rota (issue #2501).

A fila, o Dossiê completo, o caso por protocolo, a linha do tempo e o registro
de acesso saíram do router da Ouvidoria para `services/ouvidoria_leitura`. O
router e a Central de Comando leem dele; aqui ele é exercitado direto, contra
um banco em memória, sem `TestClient`.
"""

from __future__ import annotations

import datetime as dt
from types import SimpleNamespace
from typing import Any

import httpx
import pytest

from app.services import ouvidoria_leitura as leitura
from app.services.nivel_do_prazo import VENCIDO

AGORA = dt.datetime(2026, 11, 20, 15, 0, tzinfo=dt.UTC)


# ─── O banco em memória ──────────────────────────────────────────────────────


class _Consulta:
    """O pedaço do PostgREST que a leitura usa. O `not_` nega o filtro
    seguinte, como o cliente real; a escrita fica anotada no banco."""

    def __init__(self, banco: BancoEmMemoria, nome: str):
        self._banco = banco
        self._nome = nome
        self._filtros: list = []
        self._ordem: list[tuple[str, bool]] = []
        self._faixa: tuple[int, int] | None = None
        self._limite: int | None = None
        self._inserir: Any = None
        self._negar = False

    def _filtra(self, filtro) -> _Consulta:
        if self._negar:
            self._negar = False
            self._filtros.append(lambda r, f=filtro: not f(r))
        else:
            self._filtros.append(filtro)
        return self

    @property
    def not_(self) -> _Consulta:
        self._negar = True
        return self

    def select(self, *_a, **_kw) -> _Consulta:
        if self._nome in self._banco.falha_na_leitura:
            raise httpx.ConnectError(f"leitura de {self._nome} falhou")
        return self

    def eq(self, coluna: str, valor: Any) -> _Consulta:
        return self._filtra(lambda r: r.get(coluna) == valor)

    def in_(self, coluna: str, valores) -> _Consulta:
        valores = list(valores)
        return self._filtra(lambda r: r.get(coluna) in valores)

    def is_(self, coluna: str, valor: str) -> _Consulta:
        assert valor == "null"
        return self._filtra(lambda r: r.get(coluna) is None)

    def order(self, coluna: str, desc: bool = False, **_kw) -> _Consulta:
        self._ordem.append((coluna, desc))
        return self

    def range(self, inicio: int, fim: int) -> _Consulta:
        self._faixa = (inicio, fim)
        return self

    def limit(self, n: int) -> _Consulta:
        self._limite = n
        return self

    def insert(self, dados: Any) -> _Consulta:
        self._inserir = dados
        return self

    def execute(self) -> SimpleNamespace:
        if self._inserir is not None:
            if self._nome in self._banco.falha_no_insert:
                raise RuntimeError(f"insert em {self._nome} falhou")
            self._banco.inseridas.append((self._nome, self._inserir))
            return SimpleNamespace(data=[self._inserir])
        self._banco.leituras.append(self._nome)
        linhas = [dict(r) for r in self._banco.tabelas.get(self._nome, []) if all(f(r) for f in self._filtros)]
        for coluna, desc in reversed(self._ordem):
            linhas.sort(key=lambda r, c=coluna: (r.get(c) is None, r.get(c)), reverse=desc)
        if self._faixa:
            linhas = linhas[self._faixa[0] : self._faixa[1] + 1]
        if self._limite is not None:
            linhas = linhas[: self._limite]
        return SimpleNamespace(data=linhas, count=None)


class BancoEmMemoria:
    def __init__(self, **tabelas: list[dict]):
        self.tabelas = tabelas
        self.inseridas: list[tuple[str, Any]] = []
        self.leituras: list[str] = []
        self.falha_no_insert: set[str] = set()
        self.falha_na_leitura: set[str] = set()

    def table(self, nome: str) -> _Consulta:
        return _Consulta(self, nome)


def caso(id_: str, numero: int, **campos) -> dict:
    return {
        "id": id_,
        "numero": numero,
        "protocolo": f"2026-{numero:04d}",
        "status": "aguardando_area",
        "setor": "Emergência",
        "tipo_manifestacao": "reclamacao",
        "sigilo_reforcado": False,
        "resumo": f"Resumo do {numero}",
        "relato_integral": f"Relato do {numero}",
        "gravidade": "media",
        "validada_em": "2026-11-03T13:00:00+00:00",
        "prazo_area_em": None,
        "arquivada_em": None,
        "vista_pela_ouvidoria_em": None,
        **campos,
    }


OUVIDOR = {"id": "ouv", "nome_completo": "Ouvidora", "perfil_ouvidoria": "ouvidor"}
SECRETARIA = {"id": "sec", "nome_completo": "Secretária", "perfil_ouvidoria": None}


# ─── A fila ──────────────────────────────────────────────────────────────────


def _protocolos(casos) -> list[str]:
    return [row["protocolo"] for row, _prazo in casos]


def test_fila_da_ouvidoria_traz_o_sigiloso_e_tira_o_arquivado():
    banco = BancoEmMemoria(
        ouvidoria_protocolos=[
            caso("a", 1),
            caso("b", 2, sigilo_reforcado=True),
            caso("c", 3, arquivada_em="2026-11-10T12:00:00+00:00"),
        ]
    )
    casos, degradado = leitura.ler_fila(banco, OUVIDOR, "nao", AGORA)
    assert _protocolos(casos) == ["2026-0002", "2026-0001"]
    assert degradado == []


def test_fila_de_quem_esta_fora_da_ouvidoria_nao_traz_o_sigiloso():
    banco = BancoEmMemoria(ouvidoria_protocolos=[caso("a", 1), caso("b", 2, sigilo_reforcado=True)])
    casos, _ = leitura.ler_fila(banco, SECRETARIA, "nao", AGORA)
    assert _protocolos(casos) == ["2026-0001"]


def test_fila_do_responsavel_so_traz_o_acionado_do_setor():
    banco = BancoEmMemoria(
        ouvidoria_protocolos=[
            caso("a", 1),
            caso("b", 2, setor="Recepção"),
            caso("c", 3, status="em_classificacao"),
            caso("d", 4, validada_em=None, status="encerrado"),
            caso("e", 5, sigilo_reforcado=True),
        ]
    )
    casos, _ = leitura.ler_fila(banco, SECRETARIA, "nao", AGORA, setores=frozenset({"Emergência"}))
    assert _protocolos(casos) == ["2026-0005", "2026-0001"]


def test_fila_projeta_o_prazo_e_o_nivel_de_cada_caso():
    banco = BancoEmMemoria(ouvidoria_protocolos=[caso("a", 1, prazo_area_em="2026-11-10T20:00:00+00:00")])
    [(_row, prazo)], _ = leitura.ler_fila(banco, OUVIDOR, "nao", AGORA)
    assert prazo["prazo_estourado"] is True
    assert prazo["nivel_do_prazo"] == VENCIDO


# ─── O caso por protocolo ────────────────────────────────────────────────────


def test_caso_por_protocolo_le_a_linha_do_dossie():
    banco = BancoEmMemoria(ouvidoria_protocolos=[caso("a", 1), caso("b", 2)])
    row = leitura.ler_caso_por_protocolo(banco, "2026-0002")
    assert row["id"] == "b"
    assert row["relato_integral"] == "Relato do 2"


def test_caso_por_protocolo_inexistente_e_none():
    banco = BancoEmMemoria(ouvidoria_protocolos=[caso("a", 1)])
    assert leitura.ler_caso_por_protocolo(banco, "2026-0099") is None


def test_protocolo_sem_a_forma_nem_chega_ao_banco():
    banco = BancoEmMemoria(ouvidoria_protocolos=[caso("a", 1)])
    assert leitura.ler_caso_por_protocolo(banco, "2026-01; drop") is None
    assert banco.leituras == []


# ─── A linha do tempo ────────────────────────────────────────────────────────


def _movimento(id_: str, manifestacao_id: str, ocorrido_em: str) -> dict:
    return {
        "id": id_,
        "manifestacao_id": manifestacao_id,
        "ocorrido_em": ocorrido_em,
        "estado_anterior": None,
        "estado_novo": "em_classificacao",
        "autor_id": None,
        "autor_nome": "Formulário público",
        "observacao": None,
    }


def test_movimentos_do_caso_em_ordem_total_e_so_do_caso():
    banco = BancoEmMemoria(
        ouvidoria_movimentos=[
            _movimento("m3", "a", "2026-11-05T13:00:00+00:00"),
            _movimento("m2", "a", "2026-11-02T13:00:00+00:00"),
            _movimento("m1", "a", "2026-11-02T13:00:00+00:00"),
            _movimento("x1", "b", "2026-11-01T13:00:00+00:00"),
        ]
    )
    movimentos = leitura.ler_movimentos_do_caso(banco, "a")
    assert [m["id"] for m in movimentos] == ["m1", "m2", "m3"]


def test_linha_do_tempo_marca_o_calendario_que_nao_foi_lido():
    banco = BancoEmMemoria(ouvidoria_feriados=[])
    banco.falha_na_leitura.add("ouvidoria_feriados")
    movimentos = [_movimento("m1", "a", "2026-11-02T13:00:00+00:00")]
    resultado = leitura.linha_do_tempo_do_caso(banco, movimentos)
    assert len(resultado["movimentos"]) == 1
    assert resultado["degradado"] != []


# ─── O registro de acesso ────────────────────────────────────────────────────


def test_registrar_acesso_grava_quem_abriu_o_que_e_o_ato():
    banco = BancoEmMemoria()
    leitura.registrar_acesso(banco, OUVIDOR, "a", "abrir_dossie")
    assert banco.inseridas == [
        (
            "ouvidoria_acessos",
            {"manifestacao_id": "a", "ator_id": "ouv", "ator_nome": "Ouvidora", "acao": "abrir_dossie"},
        )
    ]


def test_registrar_acesso_sem_nome_grava_o_id():
    banco = BancoEmMemoria()
    leitura.registrar_acesso(banco, {"id": "p9"}, "a", "listar_movimentos")
    assert banco.inseridas[0][1]["ator_nome"] == "p9"


def test_falha_no_registro_de_acesso_nao_derruba_a_leitura():
    banco = BancoEmMemoria()
    banco.falha_no_insert.add("ouvidoria_acessos")
    leitura.registrar_acesso(banco, OUVIDOR, "a", "abrir_dossie")
    assert banco.inseridas == []


# ─── O Dossiê completo ───────────────────────────────────────────────────────


def test_dossie_completo_traz_a_tupla_os_marcos_e_o_calendario():
    row = caso("a", 1)
    dossie = leitura.dossie_completo(BancoEmMemoria(), row, AGORA)
    assert dossie["relato_integral"] == "Relato do 1"
    assert set(leitura.CAMPOS_DOSSIE_TUPLA) <= dossie.keys()
    assert "vista_pela_ouvidoria_em" not in dossie
    assert {"acuse", "aviso_encerramento", "degradado", "nsp_estado"} <= dossie.keys()


@pytest.mark.parametrize(
    ("participante", "esperado"),
    [(OUVIDOR, True), ({"perfil_ouvidoria": "diretoria_executiva"}, True), (SECRETARIA, False), (None, False)],
)
def test_tem_perfil_ouvidoria(participante, esperado):
    assert leitura.tem_perfil_ouvidoria(participante) is esperado
