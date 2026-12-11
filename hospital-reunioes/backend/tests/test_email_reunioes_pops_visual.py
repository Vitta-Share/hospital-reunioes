"""E-mails de Reuniões e de POPs no design system (issue #2547, ADR 0124).

Os 10 e-mails desta fatia leem cor, peso e raio da variável `visual`, o
conjunto do núcleo (desde a virada, issue #2555, o único): azuis por papel,
botão sólido, avisos nos cinco estados do núcleo, raio do núcleo e nenhum peso
acima de 400.

A moldura (`email_base.html`) é de outra fatia (#2546): aqui ela vira um molde
mínimo, e o teste olha só o que estes modelos escrevem.
"""

from __future__ import annotations

import re
from html.parser import HTMLParser
from types import SimpleNamespace

import pytest
from jinja2 import ChoiceLoader, DictLoader

from app.services import email_service, visual_documentos

MOLDE_DA_MOLDURA = (
    "{% block title %}{% endblock %}|{% block header_subtitle %}{% endblock %}|{% block body %}{% endblock %}"
)

# O estado do núcleo de cada aviso (o selo do topo), pelo que ele significa.
ESTADO_DO_SELO = {
    "email_convite_reuniao.html": "informacao",
    "email_lembrete_reuniao.html": "atencao",
    "email_reuniao_agendada.html": "informacao",
    "email_aceite_interno.html": "atencao",
    "email_resumo_de_segunda.html": None,
    "email_pop_criado.html": "informacao",
    "email_pop_revisao.html": "atencao",
    # O violeta da validação vira Informação (ADR 0124, decisão 5).
    "email_pop_validacao.html": "informacao",
    "email_pop_devolucao.html": "alerta",
    "email_pop_publicado.html": "sucesso",
}
MODELOS = sorted(ESTADO_DO_SELO)


def _item(descricao: str, **extra) -> SimpleNamespace:
    base = {
        "descricao": descricao,
        "reuniao": "Reunião de Qualidade",
        "responsavel": "Ana Souza",
        "prazo_formatado": "10/12/2026",
        "atrasada": True,
        "anotacao": "Aguardando o fornecedor",
        "ciclo_formatado": "semanal",
        "situacao": "Verificada",
    }
    return SimpleNamespace(**{**base, **extra})


CHEIO = {
    "titulo": "Reunião de Qualidade",
    "destinatario_nome": "Ana Souza",
    "data_formatada": "10/12/2026",
    "hora_formatada": "14:00",
    "tipo": "Ordinária",
    "facilitador_nome": "Bruno Lima",
    "objetivo": "Rever os indicadores do mês",
    "frontend_url": "https://app.exemplo",
    "id_reuniao": "R-1",
    "criador_nome": "Carla Dias",
    "data": "10/12/2026",
    "hora_inicio": "14:00",
    "hora_fim": "15:00",
    "aceite_link": "https://app.exemplo/aceite/abc",
    "nome": "Higienização das mãos",
    "email": SimpleNamespace(
        do_facilitador=True,
        do_responsavel=True,
        concluidas=[_item("Comprar luvas")],
        atualizadas=[_item("Treinar a equipe")],
        repactuadas=[_item("Revisar o POP")],
        atrasadas=[_item("Trocar o dispensador")],
        rotinas_verificadas=[_item("Conferir o carrinho")],
        rotinas_nao_realizadas=[_item("Limpar a sala")],
        abertas=[_item("Responder a auditoria")],
        rotinas_a_verificar=[_item("Checar validade")],
    ),
    "link": "https://app.exemplo/pops",
    "pessoal": True,
    "aviso_do_link_pessoal": "Este link é só seu.",
    "elaborador_nome": "Diego Rocha",
    "revisor_nome": "Elisa Moura",
    "validador_nome": "Fábio Reis",
    "remetente_nome": "Gina Alves",
    "autor_nome": "Helena Prado",
    "etapa_label": "Revisão",
    "comentarios": "Faltou o passo de secagem.",
    "codigo": "POP-001",
    "setor_nome": "Enfermagem",
    "prazo_elaboracao_dias": 5,
    "prazo_revisao_dias": 3,
    "numero_versao": "2",
}

VAZIO = {
    **CHEIO,
    "hora_formatada": None,
    "tipo": None,
    "facilitador_nome": None,
    "objetivo": None,
    "hora_inicio": None,
    "hora_fim": None,
    "pessoal": False,
    "email": SimpleNamespace(do_facilitador=False, do_responsavel=False),
}

CONTEXTOS = {"cheio": CHEIO, "vazio": VAZIO}


def _renderizar(modelo: str, contexto: dict) -> str:
    ambiente = email_service.jinja_env.overlay(
        loader=ChoiceLoader([DictLoader({"email_base.html": MOLDE_DA_MOLDURA}), email_service.jinja_env.loader])
    )
    return ambiente.get_template(modelo).render(**contexto)


# --- Só valores do núcleo -----------------------------------------------------


def _cores_do_nucleo() -> set[str]:
    nucleo = visual_documentos.NUCLEO
    cores = {v for k, v in nucleo.items() if k.startswith("cor_")}
    cores |= {cor for estado in nucleo["estados"].values() for cor in estado.values()}
    return {cor.upper() for cor in cores}


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_nao_tem_negrito_nem_azul_antigo_nem_cinza_do_tailwind(modelo, contexto):
    html = _renderizar(modelo, CONTEXTOS[contexto])

    pesos = [int(p) for p in re.findall(r"font-weight:\s*(\d+)", html)]
    assert all(p <= 400 for p in pesos), pesos
    assert "bold" not in html.lower()
    for strong in re.findall(r"<strong[^>]*>", html):
        assert "font-weight:400" in strong, strong
    assert "#2B2E7E" not in html.upper()
    assert "999px" not in html
    assert "gradient" not in html.lower()
    # Toda cor do e-mail é um valor do núcleo: nenhum cinza do Tailwind sobra.
    cores = {c.upper() for c in re.findall(r"#[0-9A-Fa-f]{6}\b", html)}
    assert cores <= _cores_do_nucleo(), cores - _cores_do_nucleo()
    raios = set(re.findall(r"border-radius:\s*([^;\"]+)", html))
    assert raios <= {visual_documentos.NUCLEO["raio"], visual_documentos.NUCLEO["raio_pequeno"]}, raios


class _Avisos(HTMLParser):
    """Junta cada elemento com fundo de estado do núcleo, as cores dentro dele e o texto."""

    def __init__(self, fundos: dict[str, str]) -> None:
        super().__init__()
        self._fundos = fundos
        self._pilha: list[tuple[str, dict | None]] = []
        self.avisos: list[dict] = []

    def handle_starttag(self, tag, attrs):
        if tag in {"br", "img", "meta"}:
            return
        estilo = dict(attrs).get("style") or ""
        fundo = re.search(r"background(?:-color)?:\s*(#[0-9A-Fa-f]{6})", estilo)
        aviso = None
        if fundo and fundo.group(1).upper() in self._fundos:
            aviso = {"estado": self._fundos[fundo.group(1).upper()], "cores": set(), "texto": ""}
            self.avisos.append(aviso)
        cor = re.search(r"(?:^|;)\s*color:\s*(#[0-9A-Fa-f]{6})", estilo)
        for _, aberto in self._pilha + [(tag, aviso)]:
            if aberto is not None and cor:
                aberto["cores"].add(cor.group(1).upper())
        self._pilha.append((tag, aviso))

    def handle_endtag(self, tag):
        for i in range(len(self._pilha) - 1, -1, -1):
            if self._pilha[i][0] == tag:
                del self._pilha[i:]
                return

    def handle_data(self, data):
        for _, aberto in self._pilha:
            if aberto is not None:
                aberto["texto"] += data


def _avisos(html: str) -> list[dict]:
    fundos = {e["fundo"].upper(): nome for nome, e in visual_documentos.NUCLEO["estados"].items()}
    leitor = _Avisos(fundos)
    leitor.feed(html)
    return leitor.avisos


@pytest.mark.parametrize("modelo", MODELOS)
def test_botao_solido_e_avisos_nos_estados_do_nucleo(modelo):
    html = _renderizar(modelo, CHEIO)
    nucleo = visual_documentos.NUCLEO

    botoes = re.findall(r'<a href="[^"]*"\s+style="([^"]*)"', html)
    assert botoes, "o e-mail perdeu o botão"
    for estilo in botoes:
        assert f"background-color:{nucleo['cor_acao']}" in estilo
        assert f"color:{nucleo['cor_texto_sobre_cor']}" in estilo

    avisos = _avisos(html)
    for aviso in avisos:
        texto_do_estado = nucleo["estados"][aviso["estado"]]["texto"].upper()
        assert texto_do_estado in aviso["cores"], aviso
        assert aviso["texto"].strip(), "aviso sem texto junto"

    esperado = ESTADO_DO_SELO[modelo]
    if esperado:
        assert avisos and avisos[0]["estado"] == esperado
