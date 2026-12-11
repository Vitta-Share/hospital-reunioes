"""E-mails da Ouvidoria no design system (issue #2548, ADR 0124).

Os 17 `email_ouvidoria_*` leem cor, peso e raio da variável `visual`. Com a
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

import pytest
from jinja2 import ChoiceLoader, DictLoader

from app.config import settings
from app.services import email_service, visual_documentos
from app.services.ouvidoria_notificacoes import AVISO_ATENCAO, AVISO_URGENTE, faixa_da_gravidade

MOLDE_DA_MOLDURA = (
    "{% block title %}{% endblock %}|{% block header_subtitle %}{% endblock %}|{% block body %}{% endblock %}"
)

# Os estados do núcleo que cada e-mail mostra no contexto cheio (faixa de
# gravidade crítica, aviso urgente, sigilo, prorrogação aprovada), pelo que
# cada aviso significa.
ESTADOS_NO_CHEIO = {
    "email_ouvidoria_acuse.html": set(),
    "email_ouvidoria_aviso_admin.html": set(),
    "email_ouvidoria_caso_base.html": {"critico"},
    "email_ouvidoria_ciencia_elogio.html": {"sucesso"},
    "email_ouvidoria_ciencia_nsp.html": set(),
    "email_ouvidoria_cobranca_nsp.html": set(),
    "email_ouvidoria_degrau.html": {"critico"},
    "email_ouvidoria_devolvido.html": {"critico", "atencao"},
    "email_ouvidoria_elogio_entregue.html": set(),
    "email_ouvidoria_encerramento.html": set(),
    # A interpretação da Ouvidoria (o bloco violeta) vira Informação.
    "email_ouvidoria_nova_demanda.html": {"critico", "informacao"},
    "email_ouvidoria_prazo_rompido.html": {"critico"},
    "email_ouvidoria_prorrogacao_decidida.html": {"critico", "sucesso"},
    "email_ouvidoria_prorrogacao_solicitada.html": {"critico", "informacao"},
    "email_ouvidoria_redirecionamento_area.html": set(),
    "email_ouvidoria_relatorio.html": {"atencao"},
    "email_ouvidoria_sem_titular.html": {"critico"},
}
MODELOS = sorted(ESTADOS_NO_CHEIO)

BLOCOS = [
    {"chave": "resumo", "rotulo": "Resumo", "texto": "Paciente esperou três horas."},
    {"chave": "relato_integral", "rotulo": "Relato", "texto": "Cheguei às 8h e só fui atendido às 11h."},
    {"chave": "interpretacao", "rotulo": "Leitura da Ouvidoria", "texto": "Demora na triagem."},
]

CHEIO = {
    "protocolo": "2026-0042",
    "setor": "CTI",
    "vencimento": "20/12/2026 17:00",
    "rotulo_prazo": "vence em 2 dias úteis",
    "faixa": faixa_da_gravidade("critico"),
    "destinatario_nome": "Ana Souza",
    "categoria": "Atendimento",
    "aviso": "Caso anônimo: não tente identificar quem manifestou.",
    "blocos": BLOCOS,
    "identificacao": "Joana da Silva",
    "paciente": "José da Silva",
    "link": "https://app.exemplo/ouvidoria-setor?token=abc",
    "assunto": "Ouvidoria 2026-0042: prazo vence amanhã",
    "abertura": "O prazo desta manifestação vence amanhã.",
    "detalhe": "O gestor já foi avisado.",
    "extrato": "Paciente relata demora no atendimento.",
    "sigiloso": True,
    "rotulo_botao": "Responder a demanda",
    "motivo": "O caso é da Farmácia.",
    "aprovada": True,
    "solicitante_nome": "Bruno Lima",
    "dias_pedidos": "5 dias úteis",
    "prazo_proposto": "27/12/2026 17:00",
    "justificativa": "Aguardando o prontuário.",
    "gestor_nome": "Carla Dias",
    "no_modulo": True,
    "prazo": "21/12/2026",
    "responsavel": "Diego Rocha",
    "nota": "A equipe foi muito atenciosa.",
    "mensagem": "Seu elogio foi entregue à equipe.",
    "desfecho": "A área revisou o fluxo da triagem.",
    "canal_para_voltar": "https://hospital.exemplo/ouvidoria",
    "periodo": "novembro de 2026",
    "total": 42,
    "avisos": ["O canal telefone não tem dados de novembro."],
    "texto": "Falha no envio de 2 e-mails.\nCaso 2026-0042",
}

OUTRO = {
    **CHEIO,
    "faixa": faixa_da_gravidade("medio"),
    "aprovada": False,
    "no_modulo": False,
}

VAZIO = {
    **CHEIO,
    "faixa": None,
    "rotulo_prazo": None,
    "aviso": None,
    "blocos": [],
    "identificacao": None,
    "paciente": None,
    "link": None,
    "detalhe": None,
    "extrato": None,
    "sigiloso": False,
    "motivo": None,
    "aprovada": False,
    "no_modulo": False,
    "desfecho": None,
    "avisos": [],
}

CONTEXTOS = {"cheio": CHEIO, "outro": OUTRO, "vazio": VAZIO}

# O degrau recebe o aviso como as cores do tom (dict), não como frase.
AVISO_DO_DEGRAU = {"cheio": AVISO_URGENTE, "outro": AVISO_ATENCAO, "vazio": AVISO_ATENCAO}


def _contexto(modelo: str, nome: str) -> dict:
    contexto = dict(CONTEXTOS[nome])
    if modelo == "email_ouvidoria_degrau.html":
        contexto["aviso"] = AVISO_DO_DEGRAU[nome]
    return contexto


# sha256 do HTML que cada modelo escrevia antes desta fatia (main em 251ea8b2),
# no molde mínimo da moldura. Com a chave desligada, nada pode mudar.
ANTES = {
    "acuse:cheio": "cb47bd5bf4e05ff203bed29573bc9c3d38a9c141c18d21d69ecf5f68c0c8b056",
    "acuse:outro": "cb47bd5bf4e05ff203bed29573bc9c3d38a9c141c18d21d69ecf5f68c0c8b056",
    "acuse:vazio": "cb47bd5bf4e05ff203bed29573bc9c3d38a9c141c18d21d69ecf5f68c0c8b056",
    "aviso_admin:cheio": "e51935a946d72dc60530355a9b4ba0a63ab12d6e04db93ffc6a0a6209a90d6de",
    "aviso_admin:outro": "e51935a946d72dc60530355a9b4ba0a63ab12d6e04db93ffc6a0a6209a90d6de",
    "aviso_admin:vazio": "e51935a946d72dc60530355a9b4ba0a63ab12d6e04db93ffc6a0a6209a90d6de",
    "caso_base:cheio": "79aae515e557ec0beb8550ac9f0a8995fee9fdea0632cb639b18d23fba510b04",
    "caso_base:outro": "d7cd2373f97a0f34adfd7c3997ea88880ce4d9608927e05e976a1c7113350e5b",
    "caso_base:vazio": "0fc9a530f9cb900134102a15d54515fff67dd5e7544e1a0e84ce237b46862d2b",
    "ciencia_elogio:cheio": "8e9bc32068a9a86a0e1a18ed267608418cc33c9f8ced2d4d81a8eee6f9985e5f",
    "ciencia_elogio:outro": "8e9bc32068a9a86a0e1a18ed267608418cc33c9f8ced2d4d81a8eee6f9985e5f",
    "ciencia_elogio:vazio": "639b17ac02b78463033304743fddda5bdc0cbf062cde2ef87286c3fce008c102",
    "ciencia_nsp:cheio": "76c4bd5b83dea8745e0114f3dc274480430507d22fd4e04b8b9d0429053a5fcf",
    "ciencia_nsp:outro": "3d65b8fb48b73f880493476714f2e83d9bdb302aa1d06328dc11a76729ea33af",
    "ciencia_nsp:vazio": "04b2b1bc56e3ee5aa7e32f12cb67015d219d3ccd9dfbc35e9f8d285a836c2a9c",
    "cobranca_nsp:cheio": "f40e647795b7e31e7a64fad66abb1a27e6a0dc08d34181490af3cd217b6c406e",
    "cobranca_nsp:outro": "f40e647795b7e31e7a64fad66abb1a27e6a0dc08d34181490af3cd217b6c406e",
    "cobranca_nsp:vazio": "f5492111c9f9ce0112ec2ab0d67a056d6f47fe520c3dcacb1d966a2bcc1f2623",
    "degrau:cheio": "d48a052791e82ced6d051e8dab8f0aa895733eba0d09d88703003fb436b3c473",
    "degrau:outro": "39ec7b7f0b15011176f25c188ddd7e832669e3917bea1e179906dc6cea942627",
    "degrau:vazio": "f629f8864fa19da69abbfbf6a19e03def3449338af26d6c00134b43ec53f1784",
    "devolvido:cheio": "f9e184ca3ab58f98aa6964f638a670d7eaf4b29b03dab830e4a8c1587fa00e33",
    "devolvido:outro": "ce4c004b8adc026b294839fe3aac65e875dc35952eb613716603ae2ac62bfac2",
    "devolvido:vazio": "28444f128a51902d349faac88fd11543223c438286ccc5a6a63716cd9fafd942",
    "elogio_entregue:cheio": "f11be858c1ae16637743d75c67227c3b112b059fb43053c57ad1549416527668",
    "elogio_entregue:outro": "f11be858c1ae16637743d75c67227c3b112b059fb43053c57ad1549416527668",
    "elogio_entregue:vazio": "f11be858c1ae16637743d75c67227c3b112b059fb43053c57ad1549416527668",
    "encerramento:cheio": "3c97e7257ee59e58adaca7cf815da106e2dcaaa919eed6441f870796fb4e0361",
    "encerramento:outro": "3c97e7257ee59e58adaca7cf815da106e2dcaaa919eed6441f870796fb4e0361",
    "encerramento:vazio": "cf587609d4de7d24a4a16de9b31b6fc66cc926306de965ec8953b00aabd415ba",
    "nova_demanda:cheio": "2492a700227a3af9e40b33bdddb015a4fb22a616ab08780f1cb09f5442d87c57",
    "nova_demanda:outro": "82dee5ba8e4127cd3ed19a51236c2a0dd7e0a5f6db988751a02e2616b9b9f454",
    "nova_demanda:vazio": "64de2f5e5556b8f5a80c2ef4e123e0d312907bddab117bd20e31bd0330f1c7ba",
    "prazo_rompido:cheio": "c8cf77a757d06566775a430fcba5b828b6150726701509e1697f218c66e77635",
    "prazo_rompido:outro": "8985cf7c5ebbfd5f0dd6a4d290c43c9cc780a94f4ccc18656957d762053231d9",
    "prazo_rompido:vazio": "61994fc0c307c37c7c4567e0da302dd67f5261bce122f3e3f9204354080f5e49",
    "prorrogacao_decidida:cheio": "aaab74ac971112837bc3d0aa99af9af3ec1a9024e3cd23a9826913bb8cbc5e95",
    "prorrogacao_decidida:outro": "7effbb19a734b38064fc2717af3f491bf03e5bda620a5dd4671656560a0e45d9",
    "prorrogacao_decidida:vazio": "f0529833c516967a75f73278994db8bc239aa0ea2883c250932f8a4dc6856081",
    "prorrogacao_solicitada:cheio": "5ee66b1f5a0eb16c637d1645faade7415d14fe36f1433b4b023ba80ba28a83ce",
    "prorrogacao_solicitada:outro": "ca4ca0096c567f0ef0670ba083e33ce4e06ede3a50470e4d92a756503120f88b",
    "prorrogacao_solicitada:vazio": "30a07b09991eaed8bbd39ecba02812e3ce28dcc626d4812506d3f46416370d39",
    "redirecionamento_area:cheio": "9ab9cb91811690d59f5421ecf94ccc371a0abbf81c3291756a89ff1a2cfca982",
    "redirecionamento_area:outro": "9ab9cb91811690d59f5421ecf94ccc371a0abbf81c3291756a89ff1a2cfca982",
    "redirecionamento_area:vazio": "9ab9cb91811690d59f5421ecf94ccc371a0abbf81c3291756a89ff1a2cfca982",
    "relatorio:cheio": "c9fc2468f194988415cb77169ff36d4ec8b92b23f4900ac38b376777b55f8f8c",
    "relatorio:outro": "c9fc2468f194988415cb77169ff36d4ec8b92b23f4900ac38b376777b55f8f8c",
    "relatorio:vazio": "2fbc253000d889bca378b780b19540f2367d07904b364862c8cc03c8a99508fe",
    "sem_titular:cheio": "148473634adef88216240dd380cbf89ce9669a360beb47af5799b8a7380d67f8",
    "sem_titular:outro": "3683734ef6d18145a1623d6e19e0c8d48f6ca36b2fe210eaacc92e0990561728",
    "sem_titular:vazio": "a0a987e82f5f5d60f816beb49cd40fcd1556e22cbd680dc8281e25a9be532ba2",
}


def _curto(modelo: str) -> str:
    return modelo.removeprefix("email_ouvidoria_").removesuffix(".html")


def _renderizar(modelo: str, contexto: dict, *, novo: bool, monkeypatch) -> str:
    monkeypatch.setattr(settings, "visual_novo_documentos", novo)
    ambiente = email_service.jinja_env.overlay(
        loader=ChoiceLoader([DictLoader({"email_base.html": MOLDE_DA_MOLDURA}), email_service.jinja_env.loader])
    )
    return ambiente.get_template(modelo).render(**contexto)


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_chave_desligada_escreve_o_html_de_antes(modelo, contexto, monkeypatch):
    html = _renderizar(modelo, _contexto(modelo, contexto), novo=False, monkeypatch=monkeypatch)
    assert hashlib.sha256(html.encode()).hexdigest() == ANTES[f"{_curto(modelo)}:{contexto}"]


# --- Chave ligada: só valores do núcleo -------------------------------------


def _cores_do_nucleo() -> set[str]:
    nucleo = visual_documentos.NUCLEO
    cores = {v for k, v in nucleo.items() if k.startswith("cor_")}
    cores |= {cor for estado in nucleo["estados"].values() for cor in estado.values()}
    return {cor.upper() for cor in cores}


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_chave_ligada_nao_tem_negrito_nem_azul_antigo_nem_cinza_do_tailwind(modelo, contexto, monkeypatch):
    html = _renderizar(modelo, _contexto(modelo, contexto), novo=True, monkeypatch=monkeypatch)

    pesos = [int(p) for p in re.findall(r"font-weight:\s*(\d+)", html)]
    assert all(p <= 400 for p in pesos), pesos
    assert "bold" not in html.lower()
    # O <strong> fica no HTML, com o peso do núcleo escrito nele.
    for strong in re.findall(r"<strong[^>]*>", html):
        assert "font-weight:400" in strong, strong
    assert "#2B2E7E" not in html.upper()
    assert "999px" not in html
    assert "gradient" not in html.lower()
    # Toda cor do e-mail é um valor do núcleo: nenhum cinza do Tailwind sobra.
    cores = {c.upper() for c in re.findall(r"#[0-9A-Fa-f]{6}\b", html)}
    assert cores <= _cores_do_nucleo(), cores - _cores_do_nucleo()
    raios = {r for valor in re.findall(r"border-radius:\s*([^;\"]+)", html) for r in valor.split()}
    assert raios <= {visual_documentos.NUCLEO["raio"], visual_documentos.NUCLEO["raio_pequeno"], "0"}, raios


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


@pytest.mark.parametrize("contexto", CONTEXTOS)
@pytest.mark.parametrize("modelo", MODELOS)
def test_chave_ligada_cada_aviso_usa_um_estado_do_nucleo_com_texto_junto(modelo, contexto, monkeypatch):
    html = _renderizar(modelo, _contexto(modelo, contexto), novo=True, monkeypatch=monkeypatch)
    nucleo = visual_documentos.NUCLEO

    avisos = _avisos(html)
    for aviso in avisos:
        assert nucleo["estados"][aviso["estado"]]["texto"].upper() in aviso["cores"], aviso
        assert aviso["texto"].strip(), "aviso sem texto junto"

    if contexto == "cheio":
        assert {aviso["estado"] for aviso in avisos} == ESTADOS_NO_CHEIO[modelo]


def test_chave_ligada_faixa_da_gravidade_e_degrau_seguem_o_estado_pelo_significado(monkeypatch):
    """Crítico, alto, médio e baixo descem a escala dos estados; o aviso do
    degrau é Atenção antes de vencer e Crítico depois."""
    esperado = {"critico": "critico", "alto": "alerta", "medio": "atencao", "baixo": "informacao"}
    for gravidade, estado in esperado.items():
        contexto = {**VAZIO, "faixa": faixa_da_gravidade(gravidade)}
        html = _renderizar("email_ouvidoria_caso_base.html", contexto, novo=True, monkeypatch=monkeypatch)
        assert [a["estado"] for a in _avisos(html)] == [estado], gravidade

    for aviso, estado in ((AVISO_ATENCAO, "atencao"), (AVISO_URGENTE, "critico")):
        contexto = {**VAZIO, "aviso": aviso}
        html = _renderizar("email_ouvidoria_degrau.html", contexto, novo=True, monkeypatch=monkeypatch)
        assert [a["estado"] for a in _avisos(html)] == [estado]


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
    desligada = _renderizar(modelo, _contexto(modelo, contexto), novo=False, monkeypatch=monkeypatch)
    ligada = _renderizar(modelo, _contexto(modelo, contexto), novo=True, monkeypatch=monkeypatch)
    # Só a caixa muda: o botão de chamada sai em maiúsculas com a chave (#2646).
    assert _texto_visivel(ligada).casefold() == _texto_visivel(desligada).casefold()
    assert _texto_visivel(ligada)
