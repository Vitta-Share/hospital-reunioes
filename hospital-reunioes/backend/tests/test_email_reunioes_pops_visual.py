"""E-mails de Reuniões e de POPs no design system (issue #2547, ADR 0124).

Os 10 e-mails desta fatia leem cor, peso e raio da variável `visual`. Com a
chave `VISUAL_NOVO_DOCUMENTOS` desligada, o HTML sai igual ao de antes, byte a
byte; ligada, sai nos azuis por papel, botão sólido, avisos nos cinco estados
do núcleo, raio do núcleo e nenhum peso acima de 400. O texto não muda.

A moldura (`email_base.html`) é de outra fatia (#2546): aqui ela vira um molde
mínimo, e o teste olha só o que estes modelos escrevem.
"""

from __future__ import annotations

import hashlib
import re
from html.parser import HTMLParser
from types import SimpleNamespace

import pytest
from jinja2 import ChoiceLoader, DictLoader

from app.config import settings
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

# sha256 do HTML que cada modelo escrevia antes desta fatia (main em 4cf41654),
# no molde mínimo da moldura. Com a chave desligada, nada pode mudar.
ANTES = {
    "email_aceite_interno.html:cheio": "1eb2da713b75e9e3b17543fb09edc57f565c54d06daffad0b6fb635416dc4bce",
    "email_aceite_interno.html:vazio": "5a5d9c3309038f9eef4f8fed433dc3167f67813525ba44d25950435c85485fe4",
    "email_convite_reuniao.html:cheio": "9b5ab47779f55b32411742535a8e8fc76bf25f9295f245fbab894eec0ec05efe",
    "email_convite_reuniao.html:vazio": "3541886e7df2dc2eba8489cf2b8c56186c8b883677c7e95721bc23c69c83c72e",
    "email_lembrete_reuniao.html:cheio": "730ae426785a5e430cf129721eaead808544d822ffe3699ce332d7ea6a04e8a4",
    "email_lembrete_reuniao.html:vazio": "37bceafe8b8e3b9f78e55a5374f62c5599f8d8af35c20468e3a8cae7fb04b8cb",
    "email_pop_criado.html:cheio": "d507f0f8eb104139f4b3dedf789d8e47d41c2a51910c9d2226920ebeab3a2bf4",
    "email_pop_criado.html:vazio": "d507f0f8eb104139f4b3dedf789d8e47d41c2a51910c9d2226920ebeab3a2bf4",
    "email_pop_devolucao.html:cheio": "8f04ed5aa18aa97647c415769986170cc54d9199accac24afbbd4463ff7cd996",
    "email_pop_devolucao.html:vazio": "8f04ed5aa18aa97647c415769986170cc54d9199accac24afbbd4463ff7cd996",
    "email_pop_publicado.html:cheio": "7c89b7afc928fbb25fc0610315789b0cc4fbfc18f28d69a149549d63eff23cb3",
    "email_pop_publicado.html:vazio": "7c89b7afc928fbb25fc0610315789b0cc4fbfc18f28d69a149549d63eff23cb3",
    "email_pop_revisao.html:cheio": "c32e41602625e796cb3dcc037df1e929b0edd6ccfe6f06ac7ec6ca8e1e6251dc",
    "email_pop_revisao.html:vazio": "c32e41602625e796cb3dcc037df1e929b0edd6ccfe6f06ac7ec6ca8e1e6251dc",
    "email_pop_validacao.html:cheio": "4ecc914c1379e5d46eb174d065afbf735fbf895da681cb0225531bcccc0055bc",
    "email_pop_validacao.html:vazio": "4ecc914c1379e5d46eb174d065afbf735fbf895da681cb0225531bcccc0055bc",
    "email_resumo_de_segunda.html:cheio": "4848040bbefc3c236a7b8e3d5ff72dc51d027ec9baef58432f303f7e93400d05",
    "email_resumo_de_segunda.html:vazio": "a3bc407784f57cef88f2a74d094cac9bb9649c5feea2cbcebc1092ffd9e37585",
    "email_reuniao_agendada.html:cheio": "ac68526e5109ec6b2c437007de3743d170181f95f167c05b14397725f37a5c70",
    "email_reuniao_agendada.html:vazio": "fb72efe4aca2a90817afe6f2f951a1e15bb2bcb2c7afab7503d4eee8cc8444da",
}


def _renderizar(modelo: str, contexto: dict, *, novo: bool, monkeypatch) -> str:
    monkeypatch.setattr(settings, "visual_novo_documentos", novo)
    ambiente = email_service.jinja_env.overlay(
        loader=ChoiceLoader([DictLoader({"email_base.html": MOLDE_DA_MOLDURA}), email_service.jinja_env.loader])
    )
    return ambiente.get_template(modelo).render(**contexto)


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_chave_desligada_escreve_o_html_de_antes(modelo, contexto, monkeypatch):
    html = _renderizar(modelo, CONTEXTOS[contexto], novo=False, monkeypatch=monkeypatch)
    assert hashlib.sha256(html.encode()).hexdigest() == ANTES[f"{modelo}:{contexto}"]


# --- Chave ligada: só valores do núcleo -------------------------------------


def _cores_do_nucleo() -> set[str]:
    nucleo = visual_documentos.NUCLEO
    cores = {v for k, v in nucleo.items() if k.startswith("cor_")}
    cores |= {cor for estado in nucleo["estados"].values() for cor in estado.values()}
    return {cor.upper() for cor in cores}


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_chave_ligada_nao_tem_negrito_nem_azul_antigo_nem_cinza_do_tailwind(modelo, contexto, monkeypatch):
    html = _renderizar(modelo, CONTEXTOS[contexto], novo=True, monkeypatch=monkeypatch)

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
def test_chave_ligada_botao_solido_e_avisos_nos_estados_do_nucleo(modelo, monkeypatch):
    html = _renderizar(modelo, CHEIO, novo=True, monkeypatch=monkeypatch)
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


# --- O texto não muda --------------------------------------------------------


class _Texto(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.partes: list[str] = []

    def handle_data(self, data):
        self.partes.append(data)


def _texto_visivel(html: str) -> str:
    leitor = _Texto()
    leitor.feed(html)
    return " ".join(" ".join(leitor.partes).split())


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_texto_visivel_e_o_mesmo_com_a_chave_ligada_e_desligada(modelo, contexto, monkeypatch):
    desligada = _renderizar(modelo, CONTEXTOS[contexto], novo=False, monkeypatch=monkeypatch)
    ligada = _renderizar(modelo, CONTEXTOS[contexto], novo=True, monkeypatch=monkeypatch)
    # Só a caixa muda: o botão de chamada sai em maiúsculas com a chave (#2646).
    assert _texto_visivel(ligada).casefold() == _texto_visivel(desligada).casefold()
    assert _texto_visivel(ligada)
