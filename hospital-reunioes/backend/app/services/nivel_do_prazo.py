"""Nível do prazo de um item de fila (issue #2385, ADR 0118 decisão 2).

Módulo **puro**: recebe o prazo, a situação do item, o instante de agora e os
feriados, e devolve o nível (0 a 5) e o rótulo curto do selo. Não lê banco nem
consulta o relógio; quem carrega os feriados (`app.services.feriados`) e
chama aqui é a rota de cada fila. A data do prazo de cada módulo não muda: só o
nível conta os dias úteis até ela.

Os níveis (verbete Nível do prazo do `CONTEXT.md`):

* 5 vencido;
* 4 vence hoje;
* 3 vence em até 2 dias úteis, ou parado aguardando alguém;
* 2 no prazo;
* 1 concluído;
* 0 sem prazo (ou rascunho).

A situação entra por uma tabela situação para nível que cada fila registra
(`{"encerrado": CONCLUIDO, "aguardando_assinatura": Situacao(3, "Aguarda
assinatura")}`). Situação fora da tabela segue o prazo. Concluído e rascunho
FIXAM o nível; "aguardando alguém" é um PISO: o item parado continua vermelho
se o prazo venceu, porque esconder o atraso atrás do amarelo é o que o selo
existe para evitar.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

FUSO = ZoneInfo("America/Sao_Paulo")

SEM_PRAZO = 0
CONCLUIDO_NIVEL = 1
NO_PRAZO = 2
ATENCAO = 3
VENCE_HOJE = 4
VENCIDO = 5

# Até quantos dias úteis o prazo ainda é "vence em breve" (nível 3).
DIAS_UTEIS_DE_ATENCAO = 2

# O selo cabe numa linha só (PLATAFORMA.md, selo de situação).
LIMITE_DO_ROTULO = 20

# Atraso acima disso não cabe no rótulo e não muda a decisão de ninguém.
_ATRASO_MAXIMO_NO_ROTULO = 999

# Os níveis que a situação decide; 2, 4 e 5 só o prazo dá.
_NIVEIS_DA_SITUACAO = (SEM_PRAZO, CONCLUIDO_NIVEL, ATENCAO)

_ROTULO_PADRAO = {
    SEM_PRAZO: "Sem prazo",
    CONCLUIDO_NIVEL: "Concluído",
    ATENCAO: "Aguarda alguém",
}


def _conferir_rotulo(rotulo: str) -> str:
    if not rotulo or len(rotulo) > LIMITE_DO_ROTULO:
        raise ValueError(f"rótulo do selo precisa ter de 1 a {LIMITE_DO_ROTULO} letras: {rotulo!r}")
    return rotulo


@dataclass(frozen=True)
class Situacao:
    """Uma linha da tabela situação para nível de uma fila.

    `nivel` 0 (rascunho, a iniciar) e 1 (concluído) fixam o nível; 3 (parado,
    aguardando alguém) é piso. `rotulo` é o texto do selo; sem ele vale o
    padrão do nível."""

    nivel: int
    rotulo: str | None = None

    def __post_init__(self) -> None:
        if self.nivel not in _NIVEIS_DA_SITUACAO:
            raise ValueError(f"a situação só decide os níveis {_NIVEIS_DA_SITUACAO}; recebeu {self.nivel}")
        if self.rotulo is not None:
            _conferir_rotulo(self.rotulo)

    @property
    def rotulo_do_selo(self) -> str:
        return self.rotulo or _ROTULO_PADRAO[self.nivel]


CONCLUIDO = Situacao(CONCLUIDO_NIVEL)
AGUARDANDO_ALGUEM = Situacao(ATENCAO)
RASCUNHO = Situacao(SEM_PRAZO, "Rascunho")


@dataclass(frozen=True)
class NivelDoPrazo:
    nivel: int
    rotulo: str


def e_dia_util(dia: date, feriados: frozenset[date]) -> bool:
    return dia.weekday() < 5 and dia not in feriados


def dias_uteis_ate(hoje: date, prazo: date, feriados: frozenset[date]) -> int:
    """Os dias úteis depois de `hoje` até `prazo`, inclusive."""
    contagem = 0
    dia = hoje + timedelta(days=1)
    while dia <= prazo:
        if e_dia_util(dia, feriados):
            contagem += 1
            if contagem > DIAS_UTEIS_DE_ATENCAO:
                break
        dia += timedelta(days=1)
    return contagem


def _local(instante: datetime) -> datetime:
    """O instante no fuso do hospital; sem fuso, já é o do hospital."""
    return instante.astimezone(FUSO) if instante.tzinfo else instante.replace(tzinfo=FUSO)


def _data(dia: date, hoje: date) -> str:
    return dia.strftime("%d/%m") if dia.year == hoje.year else dia.strftime("%d/%m/%Y")


def _rotulo_de_vence(prazo: date | datetime, hoje: date) -> str:
    dia = prazo.date() if isinstance(prazo, datetime) else prazo
    hora = f", {prazo:%H:%M}" if isinstance(prazo, datetime) and dia.year == hoje.year else ""
    if dia == hoje:
        return f"Vence hoje{hora}"
    return f"Vence {_data(dia, hoje)}{hora}"


def _rotulo_de_vencido(prazo: date | datetime, hoje: date) -> str:
    dia = prazo.date() if isinstance(prazo, datetime) else prazo
    atraso = (hoje - dia).days
    if atraso <= 0:
        return f"Venceu hoje, {prazo:%H:%M}"
    if atraso == 1:
        return "Vencido há 1 dia"
    if atraso > _ATRASO_MAXIMO_NO_ROTULO:
        return f"Vencido há +{_ATRASO_MAXIMO_NO_ROTULO} dias"
    return f"Vencido há {atraso} dias"


def _pelo_prazo(prazo: date | datetime, agora: datetime, feriados: frozenset[date]) -> NivelDoPrazo:
    hoje = agora.date()
    if isinstance(prazo, datetime):
        prazo = _local(prazo)
        vencido = prazo < agora
        dia = prazo.date()
    else:
        vencido = prazo < hoje
        dia = prazo
    if vencido:
        return NivelDoPrazo(VENCIDO, _rotulo_de_vencido(prazo, hoje))
    if dia == hoje:
        return NivelDoPrazo(VENCE_HOJE, _rotulo_de_vence(prazo, hoje))
    if dias_uteis_ate(hoje, dia, feriados) <= DIAS_UTEIS_DE_ATENCAO:
        return NivelDoPrazo(ATENCAO, _rotulo_de_vence(prazo, hoje))
    return NivelDoPrazo(NO_PRAZO, _rotulo_de_vence(prazo, hoje))


def nivel_do_prazo(
    prazo: date | datetime | None,
    situacao: str | Situacao | None,
    agora: datetime,
    *,
    tabela: Mapping[str, Situacao] | None = None,
    feriados: frozenset[date] = frozenset(),
) -> NivelDoPrazo:
    """O nível (0 a 5) e o rótulo curto do selo de um item de fila.

    `prazo` é a data do prazo do módulo: `date` vale o dia inteiro, `datetime`
    vence no instante. `situacao` é a chave da `tabela` da fila (ou a própria
    `Situacao`); fora da tabela, o nível segue o prazo. `agora` é lido no fuso
    de São Paulo, então o "hoje" é o do hospital, não o do UTC."""
    agora = _local(agora)
    regra = situacao if isinstance(situacao, Situacao) else (tabela or {}).get(situacao or "")

    if regra is not None and regra.nivel != ATENCAO:
        return NivelDoPrazo(regra.nivel, regra.rotulo_do_selo)

    pelo_prazo = _pelo_prazo(prazo, agora, feriados) if prazo is not None else None

    if regra is not None:
        if pelo_prazo is not None and pelo_prazo.nivel >= ATENCAO:
            return pelo_prazo
        return NivelDoPrazo(ATENCAO, regra.rotulo_do_selo)

    return pelo_prazo or NivelDoPrazo(SEM_PRAZO, _ROTULO_PADRAO[SEM_PRAZO])
