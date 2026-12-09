"""O banco em memória da casa (issue #2500, ADR 0120).

Um PostgREST em memória para os testes: select, eq, neq, in_, is_, lt, lte, gt,
gte, ilike, or_, order, limit, range, insert, upsert, update, delete e rpc. Nasceu
como o dublê do Canal de Conduta (issue #1820, `conduta_apoio`), que continua
sendo uma especialização dele.

- `unicas`: a chave única de cada tabela; o `insert` repetido levanta o 23505
  do banco, e o `upsert` sem `on_conflict` atualiza por ela.
- `imutaveis`: as tabelas em que o banco recusa UPDATE e DELETE.
- `funcoes`: as RPCs, `nome -> f(banco, parametros)`; a recusa da RPC é um
  `APIError` levantado pela função, como o `raise exception` do Postgres.
- `vistas`: as views, `nome -> f(banco)` que devolve as linhas na hora.
- O embutido muitos-para-um `apelido:tabela!coluna(campos)` no `select`: o
  `in_("apelido.campo", ...)` deixa o embutido nulo quando não casa, e o
  `or_` aceita `apelido.not.is.null`, como o PostgREST.

Operador que o banco não conhece falha alto (AssertionError): o teste não passa
em cima de um filtro ignorado.
"""

from __future__ import annotations

import itertools
import uuid
from types import SimpleNamespace
from typing import Any

from postgrest.exceptions import APIError


def _ordenavel(a, b) -> tuple | None:
    """O par comparável como o Postgres compara: número com número, o resto em
    texto. Com NULL não há comparação (a linha fica de fora)."""
    if a is None or b is None:
        return None
    numeros = (int, float)
    if isinstance(a, numeros) and isinstance(b, numeros) and not isinstance(a, bool) and not isinstance(b, bool):
        return a, b
    return str(a), str(b)


_COMPARACOES = {
    "lt": lambda a, b: a < b,
    "lte": lambda a, b: a <= b,
    "gt": lambda a, b: a > b,
    "gte": lambda a, b: a >= b,
}


def _compara(operador: str, a, b) -> bool:
    par = _ordenavel(a, b)
    return par is not None and _COMPARACOES[operador](*par)


def _como_texto(valor) -> str:
    """O valor da linha como ele aparece num filtro em texto do PostgREST."""
    if valor is None:
        return "null"
    if isinstance(valor, bool):
        return "true" if valor else "false"
    return str(valor)


def _numero_ou_texto(texto: str):
    try:
        return int(texto)
    except ValueError:
        try:
            return float(texto)
        except ValueError:
            return texto


def _partes_do_or(filtros: str) -> list[str]:
    """Os trechos do `or_`, separados pela vírgula de fora dos parênteses."""
    partes, atual, fundo = [], "", 0
    for letra in filtros:
        if letra == "," and fundo == 0:
            partes.append(atual)
            atual = ""
            continue
        fundo += {"(": 1, ")": -1}.get(letra, 0)
        atual += letra
    return [*partes, atual]


def _filtro_em_texto(trecho: str):
    """Um filtro do `or_` (`coluna.operador.valor`) como função da linha."""
    coluna, operador, valor = trecho.strip().split(".", 2)
    if operador == "not":
        # Como o SQL: a linha nula fica de fora do `not` (salvo o `not.is.null`).
        dentro = _filtro_em_texto(f"{coluna}.{valor}")
        return lambda linha: linha.get(coluna) is not None and not dentro(linha)
    if operador == "in":
        valores = set(valor.strip("()").split(","))
        return lambda linha: linha.get(coluna) is not None and _como_texto(linha.get(coluna)) in valores
    if operador == "eq":
        return lambda linha: linha.get(coluna) is not None and _como_texto(linha.get(coluna)) == valor
    if operador == "neq":
        return lambda linha: linha.get(coluna) is not None and _como_texto(linha.get(coluna)) != valor
    if operador == "is":
        return lambda linha: _como_texto(linha.get(coluna)) == valor
    if operador in _COMPARACOES:
        alvo = _numero_ou_texto(valor)
        return lambda linha: _compara(operador, linha.get(coluna), alvo)
    if operador == "ilike":
        miolo = valor.replace("*", "%").strip("%").lower()
        return lambda linha: miolo in str(linha.get(coluna) or "").lower()
    raise AssertionError(f"o banco em memória não conhece o operador {operador!r} do or_")


class _Consulta:
    def __init__(self, banco: Banco, nome: str):
        self._banco = banco
        self._nome = nome
        self._filtros: list = []
        self._ordem: tuple[str, bool] | None = None
        self._teto: int | None = None
        self._recorte: tuple[int, int] | None = None
        self._inserir: list[dict] | None = None
        self._upsert: tuple[list[dict], tuple[str, ...] | None] | None = None
        self._atualizar: dict | None = None
        self._apagar = False
        self._embutidos: dict[str, tuple[str, str, list[str]]] = {}
        self._filtros_embutidos: dict[str, list] = {}

    def select(self, colunas: str = "*", **_kw):
        for parte in _partes_do_or(colunas):
            parte = parte.strip()
            if ":" not in parte or "!" not in parte:
                continue
            apelido, resto = parte.split(":", 1)
            tabela, resto = resto.split("!", 1)
            coluna, campos = resto.rstrip(")").split("(", 1)
            self._embutidos[apelido] = (tabela, coluna, [c.strip() for c in campos.split(",")])
        return self

    @property
    def not_(self):
        return _Negacao(self)

    def eq(self, coluna, valor):
        self._filtros.append(lambda linha: linha.get(coluna) == valor)
        return self

    def neq(self, coluna, valor):
        # Como o PostgREST: NULL não é diferente de nada, a linha nula fica de fora.
        self._filtros.append(lambda linha: linha.get(coluna) is not None and linha.get(coluna) != valor)
        return self

    def in_(self, coluna, valores):
        valores = list(valores)
        apelido, _, campo = coluna.partition(".")
        if campo and apelido in self._embutidos:
            self._filtros_embutidos.setdefault(apelido, []).append(lambda embutido: embutido.get(campo) in valores)
            return self
        self._filtros.append(lambda linha: linha.get(coluna) in valores)
        return self

    def lt(self, coluna, valor):
        self._filtros.append(lambda linha: _compara("lt", linha.get(coluna), valor))
        return self

    def gt(self, coluna, valor):
        self._filtros.append(lambda linha: _compara("gt", linha.get(coluna), valor))
        return self

    def lte(self, coluna, valor):
        self._filtros.append(lambda linha: str(linha.get(coluna)) <= str(valor))
        return self

    def gte(self, coluna, valor):
        self._filtros.append(lambda linha: str(linha.get(coluna)) >= str(valor))
        return self

    def is_(self, coluna, valor):
        esperado = None if valor == "null" else valor
        self._filtros.append(lambda linha: linha.get(coluna) is esperado)
        return self

    def ilike(self, coluna, padrao):
        trecho = padrao.strip("%").lower()
        self._filtros.append(lambda linha: trecho in str(linha.get(coluna) or "").lower())
        return self

    def or_(self, filtros: str):
        alternativas = [_filtro_em_texto(trecho) for trecho in _partes_do_or(filtros)]
        self._filtros.append(lambda linha: any(f(linha) for f in alternativas))
        return self

    def order(self, coluna, desc=False, **_kw):
        self._ordem = (coluna, desc)
        return self

    def limit(self, n):
        self._teto = n
        return self

    def range(self, inicio, fim):
        self._recorte = (inicio, fim)
        return self

    def insert(self, linhas):
        self._inserir = [dict(linhas)] if isinstance(linhas, dict) else [dict(linha) for linha in linhas]
        return self

    def upsert(self, linhas, on_conflict: str = "", **_kw):
        linhas = [dict(linhas)] if isinstance(linhas, dict) else [dict(linha) for linha in linhas]
        chave = tuple(c.strip() for c in on_conflict.split(",") if c.strip()) or None
        self._upsert = (linhas, chave)
        return self

    def update(self, campos):
        if self._nome in self._banco.imutaveis:
            raise AssertionError(f"o banco recusa UPDATE em {self._nome}")
        self._atualizar = dict(campos)
        return self

    def delete(self):
        if self._nome in self._banco.imutaveis:
            raise AssertionError(f"o banco recusa DELETE em {self._nome}")
        self._apagar = True
        return self

    def _com_embutidos(self, linha: dict) -> dict:
        for apelido, (tabela, coluna, campos) in self._embutidos.items():
            alvo = next((r for r in self._banco.tabelas.get(tabela, []) if r.get("id") == linha.get(coluna)), None)
            embutido = {c: alvo.get(c) for c in campos} if alvo is not None else None
            if embutido is not None and not all(f(embutido) for f in self._filtros_embutidos.get(apelido, [])):
                embutido = None
            linha[apelido] = embutido
        return linha

    def execute(self):
        if self._nome in self._banco.vistas:
            self._banco.tabelas[self._nome] = self._banco.vistas[self._nome](self._banco)
        tabela = self._banco.tabelas.setdefault(self._nome, [])
        if self._apagar:
            alvos = [linha for linha in tabela if all(f(linha) for f in self._filtros)]
            tabela[:] = [linha for linha in tabela if linha not in alvos]
            return SimpleNamespace(data=[dict(linha) for linha in alvos])
        if self._inserir is not None:
            return SimpleNamespace(data=[self._banco.gravar(self._nome, linha) for linha in self._inserir])
        if self._upsert is not None:
            linhas, chave = self._upsert
            return SimpleNamespace(data=[self._banco.sobrepor(self._nome, linha, chave) for linha in linhas])
        if self._atualizar is not None:
            alvos = [linha for linha in tabela if all(f(linha) for f in self._filtros)]
            for linha in alvos:
                linha.update(self._atualizar)
            return SimpleNamespace(data=[dict(linha) for linha in alvos])
        linhas = [self._com_embutidos(dict(linha)) for linha in tabela]
        linhas = [linha for linha in linhas if all(f(linha) for f in self._filtros)]
        total = len(linhas)
        if self._ordem:
            coluna, desc = self._ordem
            # Nulo no fim, como o `nullsfirst=False` da lista de Pendências.
            linhas.sort(
                key=lambda linha: (
                    linha.get(coluna) is None,
                    linha.get(coluna) if linha.get(coluna) is not None else 0,
                ),
                reverse=desc,
            )
        if self._recorte is not None:
            inicio, fim = self._recorte
            linhas = linhas[inicio : fim + 1]
        return SimpleNamespace(data=linhas[: self._teto] if self._teto is not None else linhas, count=total)


class _Negacao:
    """O `.not_` do PostgREST: o filtro seguinte vale ao contrário."""

    def __init__(self, consulta: _Consulta):
        self._consulta = consulta

    def is_(self, coluna, valor):
        esperado = None if valor == "null" else valor
        self._consulta._filtros.append(lambda linha: linha.get(coluna) is not esperado)
        return self._consulta

    def in_(self, coluna, valores):
        valores = list(valores)
        self._consulta._filtros.append(lambda linha: linha.get(coluna) is not None and linha.get(coluna) not in valores)
        return self._consulta


class _Chamada:
    """A RPC: o `execute` roda a função registrada no banco."""

    def __init__(self, banco: Banco, nome: str, parametros: dict):
        self._banco = banco
        self._nome = nome
        self._parametros = parametros

    def execute(self):
        funcao = self._banco.funcoes.get(self._nome)
        if funcao is None:
            raise AssertionError(f"o banco em memória não tem a RPC {self._nome!r}")
        return SimpleNamespace(data=funcao(self._banco, self._parametros))


class _Bucket:
    def __init__(self, armazem: Armazem, nome: str):
        self._armazem = armazem
        self._nome = nome

    def upload(self, caminho, conteudo, opcoes=None):
        self._armazem.objetos[(self._nome, caminho)] = bytes(conteudo)
        return {"Key": caminho}

    def download(self, caminho):
        return self._armazem.objetos[(self._nome, caminho)]

    def exists(self, caminho):
        return (self._nome, caminho) in self._armazem.objetos

    def remove(self, caminhos):
        for caminho in caminhos:
            self._armazem.objetos.pop((self._nome, caminho), None)
        return [{"name": c} for c in caminhos]

    def create_signed_url(self, caminho, *_a, **_kw):
        self._armazem.urls_assinadas.append((self._nome, caminho))
        return {"signedURL": f"https://bucket.test/{self._nome}/{caminho}?token=assinado"}

    def get_public_url(self, caminho):
        self._armazem.urls_assinadas.append((self._nome, caminho))
        return f"https://bucket.test/{self._nome}/{caminho}"


class Armazem:
    """O Storage em memória: guarda os bytes como chegaram e anota todo pedido
    de URL (assinada ou pública)."""

    def __init__(self):
        self.objetos: dict[tuple[str, str], bytes] = {}
        self.urls_assinadas: list[tuple[str, str]] = []

    def from_(self, nome: str) -> _Bucket:
        return _Bucket(self, nome)


class Banco:
    def __init__(
        self,
        tabelas: dict[str, list[dict]] | None = None,
        *,
        unicas: dict[str, tuple[str, ...]] | None = None,
        imutaveis: tuple[str, ...] = (),
        funcoes: dict[str, Any] | None = None,
        vistas: dict[str, Any] | None = None,
    ):
        self.tabelas: dict[str, list[dict]] = tabelas or {}
        self.unicas: dict[str, tuple[str, ...]] = unicas if unicas is not None else {}
        self.imutaveis = imutaveis
        self.funcoes: dict[str, Any] = dict(funcoes or {})
        self.vistas: dict[str, Any] = dict(vistas or {})
        self._seq = itertools.count(1)
        self.storage = Armazem()

    def table(self, nome: str) -> _Consulta:
        return _Consulta(self, nome)

    def rpc(self, nome: str, parametros: dict | None = None) -> _Chamada:
        return _Chamada(self, nome, parametros or {})

    def gravar(self, nome: str, linha: dict[str, Any]) -> dict[str, Any]:
        chave = self.unicas.get(nome)
        if chave and any(all(x.get(c) == linha.get(c) for c in chave) for x in self.tabelas.get(nome, [])):
            raise APIError({"code": "23505", "message": f"duplicate key value violates unique constraint ({nome})"})
        linha = {"id": str(uuid.uuid4()), **linha}
        self.tabelas.setdefault(nome, []).append(linha)
        return dict(linha)

    def sobrepor(self, nome: str, linha: dict[str, Any], chave: tuple[str, ...] | None) -> dict[str, Any]:
        """O upsert: atualiza a linha que tem a mesma chave, ou grava uma nova."""
        if nome in self.imutaveis:
            raise AssertionError(f"o banco recusa UPSERT em {nome}")
        chave = chave or self.unicas.get(nome) or ("id",)
        for existente in self.tabelas.get(nome, []):
            if all(existente.get(c) == linha.get(c) for c in chave):
                existente.update(linha)
                return dict(existente)
        return self.gravar(nome, linha)
