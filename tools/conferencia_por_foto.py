#!/usr/bin/env python3
"""Conferência por foto das telas contra a referência (issue #2461, PRD #2342).

Fotografa as telas do app rodando no localhost e monta a página lado a lado
com as capturas do site de referência (pacote do diretor, `3-auditoria/capturas`).

- **Login:** a ferramenta não digita senha. Ela se liga, pelo protocolo de
  depuração do Chrome, a uma janela que um humano abriu com
  `--remote-debugging-port` (9333, ou `CONFERENCIA_PORTA_CHROME`) e na qual
  entrou no app do localhost com o próprio login.
- **Fotos:** uma aba nova por foto, a página inteira em 1440 px e, quando a
  tela tem captura de celular, em 390 px com emulação de celular. A aba fecha
  no fim. Nunca usa teclado nem mouse, e barra pedido do app que grava
  (`decidir_pedido`).
- **Dados fictícios, sempre:** as respostas da API do app e do Supabase passam
  pela troca (`Ficticio`) antes de a tela aparecer, e a foto só é salva se
  nenhum valor original aparece no texto da tela. Não existe opção para
  desligar a troca.
- **Saída:** `local/conferencia/<issue>/` do clone principal, fora do git:
  `app/<tela>_<largura>.png` e `comparacao.html`.

O passo a passo de subir o app do worktree e abrir a janela logada está em
`docs/design-system/CONFERENCIA.md`.

Uso: python tools/conferencia_por_foto.py --issue <N> --porta <porta do app>
     [--telas inicio,pendencias] [--registro comitecaso=<id> ...]
     [--porta-chrome 9333] [--listar]
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import html
import json
import os
import random
import re
import socket
import struct
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path

PASTA = Path(__file__).resolve().parent
TABELA = PASTA / "conferencia_telas.json"


def carregar_tabela(caminho: Path = TABELA) -> dict:
    """As telas da referência e a rota do app que equivale a cada uma."""
    return json.loads(caminho.read_text(encoding="utf-8"))["telas"]


def capturas_da_tabela(tabela: dict) -> list[str]:
    """Todas as capturas que a tabela aponta, como `desktop/x.png`."""
    return [c for tela in tabela.values() for c in tela["capturas"]]


def raiz_do_clone_principal() -> Path:
    """A raiz do clone principal, achada de qualquer worktree.

    O `local/` (pacote do diretor e fotos) vive só no clone principal: o
    `--git-common-dir` de um worktree aponta para o `.git` dele.
    """
    try:
        saida = subprocess.run(
            ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
            cwd=PASTA,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return PASTA.parent
    return Path(saida).parent


def pasta_das_capturas(raiz: Path) -> Path | None:
    """A pasta `3-auditoria/capturas` do pacote baixado (a entrega mais nova)."""
    achadas = sorted((raiz / "local/anexos/2342/apoio").glob("*/*/3-auditoria/capturas"))
    return achadas[-1] if achadas else None


def conferir_tabela(tabela: dict, pasta: Path) -> list[str]:
    """Cada captura do pacote precisa de uma tela com rota na tabela."""
    com_rota = {c for tela in tabela.values() if tela.get("rota") for c in tela["capturas"]}
    do_pacote = sorted(p.relative_to(pasta).as_posix() for p in pasta.glob("*/*.png"))
    return [f"captura sem rota na tabela: {c}" for c in do_pacote if c not in com_rota]


# ---------------------------------------------------------------- fictícios
#
# Toda resposta da API do app e do Supabase passa por aqui antes de a tela
# aparecer. A regra erra para o lado de trocar: o que não é status, data,
# número, id nem rótulo curto de campo conhecido vira valor inventado.

# Campos cujo valor é gente: viram nome inventado.
CAMPOS_DE_PESSOA = (
    "nome", "name", "responsavel", "autor", "author", "pessoa", "usuario", "user",
    "membro", "participante", "relator", "manifestante", "paciente", "medico",
    "facilitador", "criador", "solicitante", "destinatario", "remetente", "gestor",
    "coordenador", "lider", "dono", "owner", "apelido", "assinante", "colaborador",
)
# Campos de documento e contato: os dígitos mudam, a máscara fica.
CAMPOS_DE_DOCUMENTO = (
    "cpf", "cnpj", "rg", "crm", "coren", "documento", "matricula", "telefone",
    "celular", "phone", "whatsapp", "fone", "ramal", "cns", "prontuario",
)
# Campos de texto livre e título: viram texto inventado do mesmo tamanho.
CAMPOS_DE_TEXTO = (
    "titulo", "title", "descri", "texto", "text", "mensagem", "message", "coment",
    "observ", "relato", "resumo", "assunto", "conteudo", "content", "corpo", "body",
    "justificativa", "motivo", "resposta", "pergunta", "endereco", "address",
    "transcri", "pauta", "detalhe", "historia", "ocorrencia", "anotac", "ata",
    "nota", "parecer", "sugest", "elogio", "reclama", "denuncia", "fato",
)
# Rótulos curtos que o layout precisa iguais.
CAMPOS_DE_ROTULO = (
    "status", "situacao", "estado", "tipo", "etapa", "fase", "categoria", "gravidade",
    "prioridade", "nivel", "perfil", "role", "papel", "cor", "color", "icone", "icon",
    "variante", "modo", "canal", "origem", "area", "modulo", "setor", "unidade",
    "operadora", "sigla", "codigo", "label", "rotulo", "cargo", "especialidade",
    "departamento", "turno", "periodo", "frequencia", "recorrencia", "classificacao",
    "natureza", "severidade", "risco", "resultado", "desfecho", "kind", "type", "state",
    "stage",
)
ROTULO_CURTO = 40

EMAIL = re.compile(r"^[\w.%+-]+@[\w-]+(\.[\w-]+)+$")
DOCUMENTO = re.compile(
    r"^(\d{3}\.\d{3}\.\d{3}-\d{2}|\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}"
    r"|(\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4})$"
)
DATA = re.compile(
    r"^(\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?"
    r"|\d{2}/\d{2}/\d{4}|\d{2}:\d{2}(:\d{2})?)$"
)
NUMERO = re.compile(r"^[R$\s%+\-.,/:x\d]*\d[R$\s%+\-.,/:x\d]*$")
ID_MINUSCULO = re.compile(r"^[a-z0-9_\-.:/#?=&]+$")
ENUM_MAIUSCULO = re.compile(r"^[A-Z0-9_]+$")
URL = re.compile(r"^(https?://|/)\S*$")

PRIMEIROS = (
    "Lirian", "Odair", "Tamires", "Evandro", "Quezia", "Railton", "Severina", "Udson",
    "Gessica", "Waldir", "Jucelia", "Nivaldo", "Edilene", "Osmar", "Rosilda", "Clebio",
)
SOBRENOMES = (
    "Valemar", "Corvelo", "Tamarel", "Quintela", "Brasidas", "Orvalhal", "Mirandel",
    "Paspalho", "Fontanil", "Gravatel", "Lindoval", "Serrazul", "Cardenal", "Ventoril",
)
PALAVRAS = (
    "exemplo", "registro", "conferência", "modelo", "conteúdo", "demonstração", "texto",
    "fictício", "simulado", "rotina", "organizado", "previsto", "ajuste", "etapa",
    "acompanhamento", "combinado", "referência", "material", "revisão", "geral",
)


def _partes_do_campo(campo: str) -> list[str]:
    """`nomeCompleto` e `nome_completo` viram ["nome", "completo"]."""
    separado = re.sub(r"([a-z])([A-Z])", r"\1_\2", campo or "")
    return [p for p in re.split(r"[^a-zA-Z0-9]+", separado.lower()) if p]


def _campo_e(campo: str, lista: tuple[str, ...]) -> bool:
    for parte in _partes_do_campo(campo):
        for prefixo in lista:
            curto = len(prefixo) <= 3
            if parte == prefixo or (not curto and parte.startswith(prefixo)):
                return True
    return False


def campo_da_url(url: str) -> str:
    """O nome da resposta que chega sem chave (a lista solta de
    `/api/participantes/setores`): o último pedaço do caminho que não é número
    nem id. Assim a regra do campo vale igual para o setor que vem como rótulo
    num gráfico e para a mesma lista sem chave (#2472)."""
    caminho = urllib.parse.urlparse(url).path
    for pedaco in reversed([p for p in caminho.split("/") if p]):
        if re.fullmatch(r"[A-Za-z_-]+", pedaco):
            return pedaco
    return ""


def _sorteio(original: str) -> random.Random:
    return random.Random(hashlib.sha256(original.encode("utf-8")).digest())


class Ficticio:
    """Troca dado real por inventado e guarda o que trocou, para a trava.

    O mesmo valor vira sempre o mesmo inventado (a lista e o detalhe mostram a
    mesma pessoa com o mesmo nome), e a troca não depende da ordem.
    """

    def __init__(self) -> None:
        # Valor original inteiro e o inventado: o que a passada na tela troca.
        self.de_para: dict[str, str] = {}
        # O que a trava procura: o valor inteiro, e o pedaço de nome só quando
        # aparece como nome (palavra inteira com maiúscula), nunca a palavra comum.
        self._procurar: set[str] = set()
        # Pedaço de nome original e o pedaço inventado que o substitui na tela
        # (primeiro por primeiro, sobrenome por sobrenome). O do nome vence o
        # da parte do e-mail antes do @, para a tela bater com o nome inteiro.
        self._pedacos_do_nome: dict[str, str] = {}
        self._pedacos_do_email: dict[str, str] = {}
        # De qual campo da resposta veio cada valor e cada pedaço: o aviso de
        # descarte diz o campo e o tamanho, nunca o valor (#2472).
        self.campo_de: dict[str, str] = {}
        self.campo_do_pedaco: dict[str, str] = {}
        # O começo do texto longo, que a trava procura mesmo cortado no meio da palavra.
        self.prefixos: set[str] = set()

    # ---------------------------------------------------------------- troca
    def trocar(self, dados, campo: str = ""):
        if isinstance(dados, dict):
            return {k: self.trocar(v, k) for k, v in dados.items()}
        if isinstance(dados, list):
            return [self.trocar(v, campo) for v in dados]
        if isinstance(dados, str):
            return self._trocar_texto(dados, campo)
        return dados

    def _trocar_texto(self, valor: str, campo: str) -> str:
        limpo = valor.strip()
        if not limpo or DATA.match(limpo):
            return valor
        if EMAIL.match(limpo):
            return self._guardar(valor, self._email(limpo), "pessoa", campo)
        documento = _campo_e(campo, CAMPOS_DE_DOCUMENTO)
        if (documento and re.search(r"\d", limpo)) or DOCUMENTO.match(limpo):
            return self._guardar(valor, self._digitos(valor), "inteiro", campo)
        if _campo_e(campo, CAMPOS_DE_PESSOA) or documento:
            if ID_MINUSCULO.match(limpo) or URL.match(limpo):
                return valor
            return self._guardar(valor, self._nome(limpo), "pessoa", campo)
        if _campo_e(campo, CAMPOS_DE_TEXTO):
            if ID_MINUSCULO.match(limpo) or URL.match(limpo) or NUMERO.match(limpo):
                return valor
            return self._guardar(valor, self._texto(limpo), "texto", campo)
        if _campo_e(campo, CAMPOS_DE_ROTULO) and len(limpo) <= ROTULO_CURTO:
            return valor
        if (
            NUMERO.match(limpo)
            or ID_MINUSCULO.match(limpo)
            or ENUM_MAIUSCULO.match(limpo)
            or URL.match(limpo)
        ):
            return valor
        if self._parece_nome(limpo):
            return self._guardar(valor, self._nome(limpo), "pessoa", campo)
        return self._guardar(valor, self._texto(limpo), "texto", campo)

    @staticmethod
    def _parece_nome(valor: str) -> bool:
        palavras = valor.split()
        ligacoes = {"de", "da", "do", "dos", "das", "e"}
        return 2 <= len(palavras) <= 6 and all(
            p[:1].isupper() or p in ligacoes for p in palavras
        )

    # ------------------------------------------------------------ inventados
    @staticmethod
    def _nome(original: str) -> str:
        sorteio = _sorteio(original)
        quantas = min(max(len(original.split()), 2), 4)
        return " ".join(
            [sorteio.choice(PRIMEIROS)] + [sorteio.choice(SOBRENOMES) for _ in range(quantas - 1)]
        )

    @classmethod
    def _email(cls, original: str) -> str:
        primeiro, sobrenome = cls._nome(original).split()[:2]
        return f"{primeiro}.{sobrenome}@exemplo.local".lower()

    @staticmethod
    def _digitos(original: str) -> str:
        sorteio = _sorteio(original)
        return re.sub(
            r"\d", lambda m: str((int(m.group()) + sorteio.randint(1, 9)) % 10), original
        )

    @staticmethod
    def _texto(original: str) -> str:
        sorteio = _sorteio(original)
        palavras: list[str] = []
        while len(" ".join(palavras)) < max(len(original) - 4, 3) or len(palavras) < min(
            len(original.split()), 3
        ):
            palavras.append(sorteio.choice(PALAVRAS))
        texto = " ".join(palavras)
        texto = texto[:1].upper() + texto[1:]
        return texto + "." if original.endswith(".") else texto

    # ----------------------------------------------------------- para a trava
    def _guardar(self, original: str, inventado: str, tipo: str, campo: str = "") -> str:
        limpo = original.strip()
        self.de_para[limpo] = inventado
        self._procurar.add(limpo)
        self.campo_de.setdefault(limpo, campo)
        if tipo == "pessoa":
            # Sem o nome, o app mostra a parte do e-mail antes do @ inteira (o
            # domínio é o do hospital, que a tela cita).
            pessoa, arroba, _ = limpo.partition("@")
            if arroba and re.search(r"[._+-]", pessoa):
                self.de_para.setdefault(pessoa, inventado.partition("@")[0])
                self._procurar.add(pessoa)
                self.campo_de.setdefault(pessoa, campo)
            # A tela mostra pedaço do nome ("Olá, Maria"): a trava procura e a
            # passada na tela troca pelo pedaço inventado.
            pedacos = self._pedacos_do_email if arroba else self._pedacos_do_nome
            de = re.split(r"[\s.@_+-]+", pessoa)
            para = [f for f in re.split(r"[\s.@_+-]+", inventado.partition("@")[0]) if f]
            for i, pedaco in enumerate(de):
                if len(pedaco) < 4 or not para:
                    continue
                ficticio = para[-1] if i == len(de) - 1 and i else para[min(i, len(para) - 1)]
                pedacos.setdefault(pedaco.casefold(), ficticio)
                self.campo_do_pedaco.setdefault(pedaco.casefold(), campo)
        elif tipo == "texto" and len(limpo) > 40:
            # A tela corta texto longo com reticências: o começo conta mesmo
            # seguido de outra letra.
            self._procurar.add(limpo[:40])
            self.prefixos.add(limpo[:40])
            self.campo_de.setdefault(limpo[:40], campo)
        return inventado

    # ------------------------------------------------------------- na tela
    def na_tela(self, texto: str, redondo: bool = False) -> str:
        """O texto que o app desenhou sozinho (o nome da sessão no topo, por
        exemplo) com cada valor original inteiro trocado pelo inventado.

        Palavra solta nunca é trocada: o sobrenome "Dias" não mexe no "7 dias"
        da tela. `redondo` diz que o texto está na bolinha do avatar, cuja
        inicial sai do nome inventado.
        """
        if redondo:
            letras = texto.strip()
            inicial = self._iniciais().get(letras.casefold())
            if inicial:
                return texto.replace(letras, inicial)
        trocas = {_normal(o): f for o, f in self.de_para.items() if len(o) >= 3}
        pedacos = self._mapa_de_pedacos()
        if not trocas and not pedacos:
            return texto
        # Uma passada só, o valor inteiro antes do pedaço: o que já virou
        # inventado não é trocado de novo.
        inteiros = sorted(trocas, key=len, reverse=True)
        padrao = re.compile(
            r"(?<!\w)(?:"
            + "|".join(
                ([r"(?i:" + "|".join(map(como_valor, inteiros)) + ")"] if inteiros else [])
                + ([como_nome(pedacos).pattern] if pedacos else [])
            )
            + r")(?!\w)"
        )

        def trocar(m: re.Match) -> str:
            achado = m.group()
            if _normal(achado) in trocas:
                return trocas[_normal(achado)]
            novo = pedacos[achado.casefold()]
            return novo.upper() if achado.isupper() else novo[:1].upper() + novo[1:]

        return padrao.sub(trocar, texto)

    def _iniciais(self) -> dict[str, str]:
        """A inicial (e a do primeiro e do último nome) de cada pessoa, original
        para inventada. O nome da sessão vem antes do resto, e vence."""
        iniciais: dict[str, str] = {}
        for original, inventado in self.de_para.items():
            if "@" in original or not self._parece_pessoa(original, inventado):
                continue
            de, para = original.split(), inventado.split()
            iniciais.setdefault(de[0][0].casefold(), para[0][0].upper())
            if len(de) > 1:
                iniciais.setdefault(
                    (de[0][0] + de[-1][0]).casefold(), (para[0][0] + para[-1][0]).upper()
                )
        return iniciais

    @staticmethod
    def _parece_pessoa(original: str, inventado: str) -> bool:
        primeiro = inventado.split()[0] if inventado.split() else ""
        return primeiro in PRIMEIROS and bool(original.split())

    # ----------------------------------------------------------- a trava
    def originais(self) -> set[str]:
        """O que a trava procura na tela: o valor original inteiro. A palavra
        que a própria troca põe no texto inventado ("geral", "Exemplo") não
        conta, em qualquer caixa."""
        inventadas = {p.casefold() for p in (*PALAVRAS, "exemplo", "local")}
        return {o for o in self._procurar if len(o) >= 3 and o.casefold() not in inventadas}

    def pedacos(self) -> set[str]:
        """Pedaços de nome que a trava procura quando aparecem como nome."""
        return set(self._mapa_de_pedacos())

    def _mapa_de_pedacos(self) -> dict[str, str]:
        mapa = {**self._pedacos_do_email, **self._pedacos_do_nome}
        for fora in (*PALAVRAS, "exemplo", "local"):
            mapa.pop(fora, None)
        return mapa


def como_nome(pedacos) -> re.Pattern:
    """A regra do pedaço de nome, a mesma para a troca na tela e para a trava:
    palavra inteira começando por maiúscula ("Maria", "MARIA"). A palavra comum
    em minúscula (o "7 dias" quando o sobrenome é "Dias") não casa."""
    alternativas = (
        re.escape(p[0].upper()) + "(?i:" + re.escape(p[1:]) + ")"
        for p in sorted(pedacos, key=len, reverse=True)
    )
    return re.compile(r"(?<!\w)(?:" + "|".join(alternativas) + r")(?!\w)")


def como_valor(valor: str) -> str:
    """A regra do valor inteiro, a mesma para a troca na tela e para a trava
    (#2472): o valor com qualquer espaço entre as palavras. Quem usa põe em
    volta a borda de palavra inteira: o setor "UTI" na tela conta, o "uti"
    dentro de "Executiva" não."""
    return r"\s+".join(re.escape(parte) for parte in valor.split())


def _normal(texto: str) -> str:
    return " ".join(texto.split()).casefold()


CAMPO_DE_CODIGO = re.compile(r"[a-z][a-zA-Z0-9_]{0,59}")


def _nome_do_campo(campo: str, ficticio: Ficticio) -> str:
    """O nome do campo como o aviso pode mostrar: só nome de código
    (`nome_completo`, `descricaoCurta`). Chave que é o próprio dado (a resposta
    agrupada por pessoa, por exemplo) não aparece."""
    dados = {_normal(o) for o in ficticio.originais()} | ficticio.pedacos()
    if CAMPO_DE_CODIGO.fullmatch(campo or "") and campo.casefold() not in dados:
        return f"campo {campo}"
    return "campo sem nome de código"


def vazados(texto_da_tela: str, ficticio: Ficticio) -> list[str]:
    """De onde veio cada valor original (sem repetir) que aparece no texto da
    tela: o campo da resposta e o tamanho do valor, nunca o valor.

    O valor inteiro conta em qualquer caixa. O pedaço de nome só conta como
    nome: palavra inteira começando por maiúscula ("Maria", "MARIA"), para o
    sobrenome "Dias" não acusar o "7 dias" da tela.
    """
    tela = _normal(texto_da_tela)
    procurados = {_normal(o): o for o in ficticio.originais()}

    def na_tela(normal: str, original: str) -> bool:
        # A borda de palavra inteira, como na troca; o começo do texto longo
        # conta mesmo cortado no meio da palavra.
        fim = "" if original in ficticio.prefixos else r"(?!\w)"
        return normal in tela and bool(re.search(r"(?<!\w)" + como_valor(normal) + fim, tela))

    achados = [
        f"{_nome_do_campo(ficticio.campo_de.get(o, ''), ficticio)}, {len(o)} caracteres"
        for normal, o in sorted(procurados.items())
        if normal and na_tela(normal, o)
    ]
    pedacos = ficticio.pedacos()
    if pedacos:
        nomes = {m.group().casefold() for m in como_nome(pedacos).finditer(texto_da_tela)}
        achados += [
            f"{_nome_do_campo(ficticio.campo_do_pedaco.get(p, ''), ficticio)}, "
            f"pedaço de nome com {len(p)} caracteres"
            for p in sorted(nomes & pedacos)
        ]
    return achados


def vazamentos(texto_da_tela: str, ficticio: Ficticio) -> int:
    """Quantos valores originais (sem repetir) aparecem no texto da tela."""
    return len(vazados(texto_da_tela, ficticio))


def salvar_foto(png: bytes, texto_da_tela: str, ficticio: Ficticio, destino: Path) -> int:
    """Grava a foto só se nenhum valor original aparece na tela.

    Devolve quantos vazaram. O aviso diz quantos e de onde (o campo da resposta
    e o tamanho), nunca quais: quem lê o terminal não vê o dado que a
    ferramenta existe para esconder.
    """
    achados = vazados(texto_da_tela, ficticio)
    vazaram = len(achados)
    if vazaram:
        print(
            f"  {destino.name}: {vazaram} valores originais apareceram na tela; "
            "foto descartada"
        )
        for origem in sorted(set(achados)):
            vezes = achados.count(origem)
            print(f"    {origem}" + (f" ({vezes} valores)" if vezes > 1 else ""))
        # A foto de uma rodada anterior não passa por foto desta.
        destino.unlink(missing_ok=True)
        return vazaram
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_bytes(png)
    return 0


# ------------------------------------------------------- o que passa na aba


def decidir_pedido(metodo: str, url: str) -> str:
    """O pedido que o app faz sozinho ao abrir a tela: leitura segue, escrita não.

    O Supabase lê por POST em `rpc/` e renova a sessão em `auth/v1/token`;
    fora isso, POST, PUT, PATCH e DELETE ficam barrados.
    """
    metodo = metodo.upper()
    if metodo in ("GET", "HEAD", "OPTIONS"):
        return "seguir"
    if metodo == "POST" and ("/auth/v1/token" in url or "/rest/v1/rpc/" in url):
        return "seguir"
    return "bloquear"


def decidir_resposta(url: str, tipo: str, origem_do_app: str) -> str:
    """O que fazer com a resposta: trocar por fictício, só colher o original
    (sessão do Supabase, que o app guarda e não pode mudar), trocar a imagem
    (foto de pessoa vinda de fora do app) ou seguir."""
    if tipo == "Image":
        de_fora = not url.startswith(origem_do_app) and not url.startswith("data:")
        otimizada_de_fora = "/_next/image" in url and "url=http" in url
        return "imagem" if de_fora or otimizada_de_fora else "seguir"
    if "/auth/v1/" in url:
        return "colher"
    if tipo in ("XHR", "Fetch"):
        return "trocar"
    return "seguir"


# ---------------------------------------------------------------- o plano


@dataclass
class Foto:
    tela: str
    largura: int
    url: str
    sem_login: bool = False
    # O acesso do "Ver como" (issue #2485): só com a camada de dados fictícios.
    ver_como: str | None = None

    @property
    def arquivo(self) -> str:
        return f"{self.tela}_{self.largura}.png"


@dataclass
class Resumo:
    pagina: Path
    salvas: list[str] = field(default_factory=list)
    descartadas: list[str] = field(default_factory=list)
    puladas: list[str] = field(default_factory=list)
    falhas: list[str] = field(default_factory=list)


COMPUTADOR = 1440
CELULAR = 390
LARGURAS = ((COMPUTADOR, "desktop", "Computador"), (CELULAR, "celular", "Celular"))


def planejar(
    tabela: dict,
    telas: list[str],
    registros: dict[str, str],
    porta: int,
    dados_ficticios: bool = False,
    ver_como: str | None = None,
) -> tuple[list[Foto], list[str]]:
    """As fotos de cada tela pedida, e as telas que ficam de fora (e por quê).

    Com a camada de dados fictícios do app (issue #2485), cada foto entra pelo
    "Ver como" no acesso que a tela pede (`acesso` na tabela), ou no
    `ver_como` passado na hora. Sem a camada, vale o login da janela.
    """
    fotos, puladas = [], []
    for nome in telas:
        tela = tabela[nome]
        rota = tela["rota"]
        if "{registro}" in rota:
            if not registros.get(nome):
                puladas.append(f"{nome}: precisa de --registro {nome}=<id>")
                continue
            rota = rota.replace("{registro}", urllib.parse.quote(registros[nome], safe=""))
        for largura, pasta, _ in LARGURAS:
            if any(c.startswith(pasta + "/") for c in tela["capturas"]):
                acesso = (ver_como or tela.get("acesso")) if dados_ficticios else None
                fotos.append(
                    Foto(nome, largura, f"http://localhost:{porta}{rota}", bool(tela.get("sem_login")), acesso)
                )
    return fotos, puladas


def pasta_de_saida(raiz: Path, issue: int) -> Path:
    """`local/conferencia/<issue>/` do clone principal: fora do git (`/local/`)."""
    return raiz / "local" / "conferencia" / str(issue)


def conferir(
    tabela: dict,
    telas: list[str],
    registros: dict[str, str],
    porta: int,
    navegador,
    saida: Path,
    capturas: Path,
    dados_ficticios: bool = False,
    ver_como: str | None = None,
) -> Resumo:
    """Fotografa as telas pedidas e monta a página lado a lado."""
    fotos, puladas = planejar(tabela, telas, registros, porta, dados_ficticios, ver_como)
    resumo = Resumo(pagina=saida / "comparacao.html", puladas=puladas)
    for foto in fotos:
        print(f"{foto.arquivo}: {foto.url}")
        ficticio = Ficticio()
        try:
            png, texto = navegador.fotografar(foto, ficticio)
        except Exception as erro:  # noqa: BLE001 - uma tela que falha não para as outras
            resumo.falhas.append(f"{foto.arquivo}: {erro}")
            print(f"  {foto.arquivo}: a foto não saiu ({erro})")
            continue
        if salvar_foto(png, texto, ficticio, saida / "app" / foto.arquivo):
            resumo.descartadas.append(foto.arquivo)
        else:
            resumo.salvas.append(foto.arquivo)
    saida.mkdir(parents=True, exist_ok=True)
    resumo.pagina.write_text(
        montar_comparacao(tabela, telas, registros, capturas, resumo), encoding="utf-8"
    )
    return resumo


def montar_comparacao(
    tabela: dict, telas: list[str], registros: dict[str, str], capturas: Path, resumo: Resumo
) -> str:
    """A página local: referência à esquerda, app à direita, tela por tela."""
    secoes = []
    for nome in telas:
        tela = tabela[nome]
        rota = tela["rota"].replace("{registro}", registros.get(nome, "{registro}"))
        blocos = []
        for largura, pasta, rotulo in LARGURAS:
            refs = [c for c in tela["capturas"] if c.startswith(pasta + "/")]
            if not refs:
                continue
            arquivo = f"{nome}_{largura}.png"
            imagens = "".join(
                f'<figure><img src="{html.escape((capturas / c).as_uri())}" alt="">'
                f"<figcaption>{html.escape(c)}</figcaption></figure>"
                for c in refs
            )
            if arquivo in resumo.salvas:
                app = f'<figure><img src="app/{arquivo}" alt=""><figcaption>app/{arquivo}</figcaption></figure>'
            elif arquivo in resumo.descartadas:
                app = '<p class="falta">Foto descartada: um valor original apareceu na tela.</p>'
            else:
                app = '<p class="falta">Sem foto nesta rodada.</p>'
            blocos.append(
                f"<h3>{rotulo}, {largura} px</h3>"
                f'<div class="par"><div><p class="lado">Referência</p>{imagens}</div>'
                f'<div><p class="lado">App</p>{app}</div></div>'
            )
        secoes.append(
            f"<section><h2>{html.escape(nome)} <code>{html.escape(rota)}</code></h2>"
            + "".join(blocos)
            + "</section>"
        )
    avisos = "".join(f"<li>{html.escape(p)}</li>" for p in resumo.puladas + resumo.falhas)
    return f"""<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<title>Conferência por foto</title>
<style>
body {{ font-family: system-ui, sans-serif; margin: 24px; color: #1d2633; }}
section {{ border-top: 1px solid #d4dae3; padding-top: 16px; margin-top: 24px; }}
.par {{ display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }}
.lado {{ font-weight: 600; margin: 0 0 8px; }}
figure {{ margin: 0 0 12px; }}
img {{ max-width: 100%; border: 1px solid #d4dae3; }}
figcaption {{ font-size: 12px; color: #5b6573; }}
.falta {{ color: #9a3412; }}
</style></head><body>
<h1>Conferência por foto</h1>
<p>Referência à esquerda, app à direita. As fotos do app saem com dados fictícios.</p>
{f"<ul>{avisos}</ul>" if avisos else ""}
{"".join(secoes)}
</body></html>
"""


# ------------------------------------------------- protocolo do Chrome (CDP)
#
# Um cliente de WebSocket só com a biblioteca padrão: a conferência não traz
# dependência nova.


class _WebSocket:
    def __init__(self, url: str):
        partes = urllib.parse.urlparse(url)
        host, porta = partes.hostname, partes.port or 80
        self._sock = socket.create_connection((host, porta), timeout=10)
        chave = base64.b64encode(os.urandom(16)).decode()
        caminho = partes.path + (f"?{partes.query}" if partes.query else "")
        self._sock.sendall(
            (
                f"GET {caminho} HTTP/1.1\r\nHost: {host}:{porta}\r\nUpgrade: websocket\r\n"
                f"Connection: Upgrade\r\nSec-WebSocket-Key: {chave}\r\n"
                "Sec-WebSocket-Version: 13\r\n\r\n"
            ).encode()
        )
        resposta = b""
        while b"\r\n\r\n" not in resposta:
            pedaco = self._sock.recv(4096)
            if not pedaco:
                raise ConnectionError("o Chrome fechou a conexão")
            resposta += pedaco
        cabecalho, self._sobra = resposta.split(b"\r\n\r\n", 1)
        if b" 101 " not in cabecalho.split(b"\r\n", 1)[0]:
            raise ConnectionError("o Chrome recusou a conexão de depuração")
        self._sock.settimeout(60)

    def _exato(self, n: int) -> bytes:
        while len(self._sobra) < n:
            pedaco = self._sock.recv(max(65536, n - len(self._sobra)))
            if not pedaco:
                raise ConnectionError("o Chrome fechou a conexão")
            self._sobra += pedaco
        dados, self._sobra = self._sobra[:n], self._sobra[n:]
        return dados

    def _quadro(self, opcode: int, carga: bytes) -> None:
        n = len(carga)
        if n < 126:
            cabeca = struct.pack("!BB", 0x80 | opcode, 0x80 | n)
        elif n < 65536:
            cabeca = struct.pack("!BBH", 0x80 | opcode, 0x80 | 126, n)
        else:
            cabeca = struct.pack("!BBQ", 0x80 | opcode, 0x80 | 127, n)
        mascara = os.urandom(4)
        if n:
            repetida = (mascara * (n // 4 + 1))[:n]
            carga = (int.from_bytes(carga, "big") ^ int.from_bytes(repetida, "big")).to_bytes(
                n, "big"
            )
        self._sock.sendall(cabeca + mascara + carga)

    def enviar(self, texto: str) -> None:
        self._quadro(0x1, texto.encode("utf-8"))

    def receber(self, espera: float) -> str | None:
        """Uma mensagem inteira, ou None se nada chegou em `espera` segundos."""
        if not self._sobra:
            self._sock.settimeout(max(espera, 0.01))
            try:
                pedaco = self._sock.recv(65536)
            except TimeoutError:
                return None
            finally:
                self._sock.settimeout(60)
            if not pedaco:
                raise ConnectionError("o Chrome fechou a conexão")
            self._sobra += pedaco
        partes = []
        while True:
            b0, b1 = self._exato(2)
            opcode, n = b0 & 0x0F, b1 & 0x7F
            if n == 126:
                (n,) = struct.unpack("!H", self._exato(2))
            elif n == 127:
                (n,) = struct.unpack("!Q", self._exato(8))
            mascara = self._exato(4) if b1 & 0x80 else b""
            carga = self._exato(n)
            if mascara:
                carga = bytes(c ^ mascara[i % 4] for i, c in enumerate(carga))
            if opcode == 0x9:
                self._quadro(0xA, carga)
                continue
            if opcode == 0xA:
                continue
            if opcode == 0x8:
                raise ConnectionError("o Chrome fechou a conexão")
            partes.append(carga)
            if b0 & 0x80:
                return b"".join(partes).decode("utf-8")

    def fechar(self) -> None:
        try:
            self._sock.close()
        except OSError:
            pass


class Cdp:
    """Comandos e eventos do Chrome numa conexão só (sessões achatadas)."""

    def __init__(self, url: str):
        self._ws = _WebSocket(url)
        self._id = 0
        self._respostas: dict[int, dict] = {}
        self._eventos: deque = deque()
        self._despachando = False
        self.ao_evento = None

    def enviar(self, metodo: str, params: dict | None = None, sessao: str | None = None,
               espera: float = 30) -> dict:
        self._id += 1
        meu = self._id
        mensagem = {"id": meu, "method": metodo, "params": params or {}}
        if sessao:
            mensagem["sessionId"] = sessao
        self._ws.enviar(json.dumps(mensagem))
        fim = time.monotonic() + espera
        while meu not in self._respostas:
            restante = fim - time.monotonic()
            if restante <= 0:
                raise TimeoutError(f"{metodo} sem resposta do Chrome")
            self._ler(restante)
        resposta = self._respostas.pop(meu)
        if "error" in resposta:
            raise RuntimeError(f"{metodo}: {resposta['error'].get('message')}")
        return resposta.get("result", {})

    def esperar(self, segundos: float) -> None:
        """Deixa os eventos correrem por um tempo."""
        fim = time.monotonic() + segundos
        while (restante := fim - time.monotonic()) > 0:
            self._ler(min(restante, 0.2))

    def _ler(self, espera: float) -> None:
        texto = self._ws.receber(espera)
        if texto is None:
            return
        mensagem = json.loads(texto)
        if "id" in mensagem:
            self._respostas[mensagem["id"]] = mensagem
        else:
            self._eventos.append(mensagem)
        self._despachar()

    def _despachar(self) -> None:
        # O evento que chega enquanto outro é tratado espera na fila: quem
        # trata manda comando, e o comando lê a conexão de novo.
        if self._despachando or self.ao_evento is None:
            return
        self._despachando = True
        try:
            while self._eventos:
                self.ao_evento(self._eventos.popleft())
        finally:
            self._despachando = False

    def fechar(self) -> None:
        self._ws.fechar()


# Um PNG cinza de 1 por 1, no lugar de foto de pessoa.
IMAGEM_FICTICIA = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPo6OgAAAMEAYFL09IQAAAAAElFTkSuQmCC"
)

ALTURA_DA_PAGINA = """(() => {
  let h = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
  for (const e of document.querySelectorAll('*')) {
    const s = getComputedStyle(e);
    if (/(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1
        && e.clientHeight > innerHeight * 0.5) {
      h = Math.max(h, e.scrollHeight + e.getBoundingClientRect().top);
    }
  }
  return Math.ceil(h);
})()"""

# A foto mais alta que a ferramenta pede. Sem recorte, o Chrome fotografa o
# documento inteiro e recusa o que passa do limite dele ("Page is too large",
# #2472): a foto sai recortada nesta altura, com aviso, e desce pela metade
# enquanto o Chrome recusar.
ALTURA_MAXIMA = 16000
ALTURA_MINIMA = 2000


def capturar(cmd, largura: int, altura_da_pagina: int, nome: str) -> bytes:
    """A foto do alto da página até onde o Chrome aceita, recortada sempre."""
    altura = max(1, min(altura_da_pagina, ALTURA_MAXIMA))
    while True:
        try:
            foto = cmd(
                "Page.captureScreenshot",
                {
                    "format": "png",
                    "captureBeyondViewport": True,
                    "clip": {"x": 0, "y": 0, "width": largura, "height": altura, "scale": 1},
                },
                espera=60,
            )
            break
        except RuntimeError as erro:
            if "too large" not in str(erro).lower() or altura <= ALTURA_MINIMA:
                raise
            altura = max(altura // 2, ALTURA_MINIMA)
    if altura < altura_da_pagina:
        print(
            f"  {nome}: a página tem {altura_da_pagina} px de altura; "
            f"a foto mostra os primeiros {altura} px"
        )
    return base64.b64decode(foto["data"])

# Troca na tela o que o app montou sem passar pela API (o nome da sessão no
# topo, por exemplo). Só mexe no texto já desenhado, nunca em campo nem em dado.
# Em dois passos: a página entrega cada texto (e se ele está numa bolinha, a do
# avatar), o `Ficticio.na_tela` decide a troca, e a página grava só o que mudou.
TEXTOS_DESENHADOS = """(() => {
  const nos = [];
  const andar = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let no = andar.nextNode(); no; no = andar.nextNode()) nos.push(no);
  window.__conferenciaNos = nos;
  const redondo = (e) => {
    if (!e) return false;
    const r = e.getBoundingClientRect();
    const raio = getComputedStyle(e).borderTopLeftRadius;
    const metade = raio.endsWith('%') ? parseFloat(raio) >= 50 : parseFloat(raio) >= r.width / 2 - 1;
    return r.width > 0 && Math.abs(r.width - r.height) <= 2 && metade;
  };
  return nos.map((no) => [no.nodeValue, redondo(no.parentElement)]);
})()"""

GRAVA_NA_TELA = """((novos) => {
  const nos = window.__conferenciaNos || [];
  for (const [i, texto] of novos) if (nos[i]) nos[i].nodeValue = texto;
  return 1;
})(%s)"""


def desvio(pedida: str, aberta: str) -> str:
    """A rota para onde o app mandou a tela pedida, ou "" quando abriu a
    própria. A guarda do servidor manda para /dashboard quem não entra na área:
    a foto seria a do início com o nome da tela pedida (#2472)."""
    def caminho(url: str) -> str:
        return urllib.parse.urlparse(url).path.rstrip("/") or "/"

    return "" if caminho(pedida) == caminho(aberta) else caminho(aberta)


def trocas_na_tela(textos: list, ficticio: Ficticio) -> list[list]:
    """Os textos da página que mudam, como [posição, texto novo]."""
    novos = []
    for i, (texto, redondo) in enumerate(textos):
        trocado = ficticio.na_tela(texto or "", bool(redondo))
        if trocado != (texto or ""):
            novos.append([i, trocado])
    return novos


# O texto que a trava lê: o de cada nó como o app escreveu, o mesmo que a troca
# na tela recebe, e não o `innerText`, que já vem com a caixa alta do CSS (o
# rótulo "Seus últimos 90 dias" viraria "DIAS", que tem forma de nome). Nó fora
# da tela (`display: none`) e código da página ficam de fora, como no innerText.
TEXTO_DA_TELA = """(() => {
  const partes = [];
  const andar = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let no = andar.nextNode(); no; no = andar.nextNode()) {
    const pai = no.parentElement;
    if (!pai || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(pai.tagName)) continue;
    if (pai.checkVisibility && !pai.checkVisibility()) continue;
    partes.push(no.nodeValue);
  }
  for (const e of document.querySelectorAll('input, textarea, select')) partes.push(e.value || '');
  return partes.join('\\n');
})()"""


class _Aba:
    """Uma aba nova na janela logada, do zero até a foto."""

    def __init__(self, cdp: Cdp, sessao: str, ficticio: Ficticio, origem: str):
        self.cdp, self.sessao, self.ficticio, self.origem = cdp, sessao, ficticio, origem
        self.em_voo: set[str] = set()
        self.ultima_atividade = time.monotonic()
        self.barrados = 0

    def _cmd(self, metodo: str, params: dict | None = None, espera: float = 30) -> dict:
        return self.cdp.enviar(metodo, params, self.sessao, espera)

    def _js(self, expressao: str):
        resultado = self._cmd(
            "Runtime.evaluate",
            {"expression": expressao, "returnByValue": True, "awaitPromise": True},
        )
        if "exceptionDetails" in resultado:
            raise RuntimeError("a conta na página falhou")
        return resultado["result"].get("value")

    def ao_evento(self, evento: dict) -> None:
        if evento.get("sessionId") != self.sessao:
            return
        metodo, params = evento["method"], evento.get("params", {})
        if metodo == "Fetch.requestPaused":
            self._pausado(params)
        elif metodo == "Network.requestWillBeSent":
            if params.get("type") not in ("WebSocket", "EventSource"):
                self.em_voo.add(params["requestId"])
            self.ultima_atividade = time.monotonic()
        elif metodo in ("Network.loadingFinished", "Network.loadingFailed"):
            self.em_voo.discard(params["requestId"])
            self.ultima_atividade = time.monotonic()

    def _pausado(self, p: dict) -> None:
        pedido, url = p["requestId"], p["request"]["url"]
        if "responseStatusCode" not in p and "responseErrorReason" not in p:
            if decidir_pedido(p["request"]["method"], url) == "bloquear":
                self.barrados += 1
                self._cmd("Fetch.failRequest", {"requestId": pedido, "errorReason": "BlockedByClient"})
            else:
                self._cmd("Fetch.continueRequest", {"requestId": pedido})
            return
        acao = decidir_resposta(url, p.get("resourceType", ""), self.origem)
        status = p.get("responseStatusCode", 0)
        if acao == "imagem":
            self._cmd("Fetch.fulfillRequest", {
                "requestId": pedido, "responseCode": 200,
                "responseHeaders": [{"name": "Content-Type", "value": "image/png"}],
                "body": base64.b64encode(IMAGEM_FICTICIA).decode(),
            })
            return
        if acao in ("trocar", "colher") and 200 <= status < 300 and status != 204:
            try:
                corpo = self._cmd("Fetch.getResponseBody", {"requestId": pedido})
                bruto = corpo["body"]
                if corpo.get("base64Encoded"):
                    bruto = base64.b64decode(bruto).decode("utf-8")
                dados = json.loads(bruto)
            except (RuntimeError, ValueError, UnicodeDecodeError):
                dados = None
            if dados is not None:
                trocados = self.ficticio.trocar(dados, campo_da_url(url))
                if acao == "trocar":
                    cabecalhos = [
                        h for h in p.get("responseHeaders", [])
                        if h["name"].lower() not in ("content-length", "content-encoding")
                    ]
                    self._cmd("Fetch.fulfillRequest", {
                        "requestId": pedido, "responseCode": status,
                        "responseHeaders": cabecalhos,
                        "body": base64.b64encode(
                            json.dumps(trocados, ensure_ascii=False).encode("utf-8")
                        ).decode(),
                    })
                    return
        self._cmd("Fetch.continueRequest", {"requestId": pedido})

    def _colher_sessao(self) -> None:
        """Lê (sem mudar) o cookie da sessão do Supabase, para a trava saber o
        nome e o e-mail de quem está logado."""
        cookies = self._cmd("Network.getCookies", {"urls": [self.origem]}).get("cookies", [])
        pedacos = sorted(
            (c for c in cookies if c["name"].startswith("sb-") and "auth-token" in c["name"]),
            key=lambda c: c["name"],
        )
        valor = urllib.parse.unquote("".join(c["value"] for c in pedacos))
        if valor.startswith("base64-"):
            valor = base64.b64decode(valor[7:] + "==").decode("utf-8", "ignore")
        try:
            sessao = json.loads(valor) if valor else {}
        except ValueError:
            return
        if isinstance(sessao, dict):
            self.ficticio.trocar(sessao.get("user", {}))

    def _assentar(self, limite: float = 25) -> None:
        fim = time.monotonic() + limite
        while time.monotonic() < fim:
            self.cdp.esperar(0.25)
            quieta = not self.em_voo and time.monotonic() - self.ultima_atividade > 1.0
            if quieta and self._js("document.readyState") == "complete":
                break
        self._js("document.fonts.ready.then(() => 1)")
        self.cdp.esperar(0.5)

    def fotografar(self, foto: Foto) -> tuple[bytes, str]:
        celular = foto.largura < 800
        altura = 844 if celular else 900
        self._cmd("Network.enable")
        # O Realtime do Supabase chega por WebSocket, por onde a troca não passa.
        self._cmd("Network.setBlockedURLs", {"urls": ["*/realtime/v1/*"]})
        if foto.ver_como:
            # O "Ver como" da camada de dados fictícios (issue #2485): o app lê
            # o acesso deste cookie, no navegador e no servidor.
            self._cmd("Network.setCookie", {"name": "hr_ver_como", "value": foto.ver_como, "url": self.origem})
        self._cmd("Page.enable")
        metricas = {"width": foto.largura, "height": altura, "deviceScaleFactor": 1, "mobile": celular}
        self._cmd("Emulation.setDeviceMetricsOverride", metricas)
        if celular:
            self._cmd("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5})
        self._cmd("Fetch.enable", {"patterns": [
            *({"urlPattern": "*", "resourceType": t, "requestStage": "Request"} for t in ("XHR", "Fetch")),
            *({"urlPattern": "*", "resourceType": t, "requestStage": "Response"}
              for t in ("XHR", "Fetch", "Image")),
        ]})
        self._colher_sessao()
        self._cmd("Page.navigate", {"url": foto.url})
        self._assentar()
        destino = desvio(foto.url, self._js("location.href") or foto.url)
        if destino:
            raise RuntimeError(f"a tela foi para {destino}; o login não abre esta tela")
        altura_da_pagina = int(self._js(ALTURA_DA_PAGINA) or altura)
        metricas["height"] = min(altura_da_pagina, ALTURA_MAXIMA)
        self._cmd("Emulation.setDeviceMetricsOverride", metricas)
        self._assentar(limite=8)
        novos = trocas_na_tela(self._js(TEXTOS_DESENHADOS) or [], self.ficticio)
        self._js(GRAVA_NA_TELA % json.dumps(novos, ensure_ascii=False))
        foto_png = capturar(self._cmd, foto.largura, altura_da_pagina, foto.arquivo)
        # O texto é lido depois da foto: o que a tela mostrava ao ser fotografada.
        # A página inteira, mesmo a parte que a foto recortou: a trava não afrouxa.
        texto = self._js(TEXTO_DA_TELA) or ""
        if self.barrados:
            print(f"  {foto.arquivo}: {self.barrados} pedidos de gravação do app barrados")
        return foto_png, texto


class NavegadorChrome:
    """A janela do Chrome que um humano abriu e logou no localhost."""

    def __init__(self, porta_chrome: int, origem_do_app: str):
        endereco = f"http://127.0.0.1:{porta_chrome}/json/version"
        with urllib.request.urlopen(endereco, timeout=5) as resposta:
            self.cdp = Cdp(json.load(resposta)["webSocketDebuggerUrl"])
        self.origem = origem_do_app

    def fotografar(self, foto: Foto, ficticio: Ficticio) -> tuple[bytes, str]:
        contexto = None
        if foto.sem_login:
            # Tela pública numa janela à parte, sem a sessão de quem logou.
            contexto = self.cdp.enviar("Target.createBrowserContext")["browserContextId"]
        params = {"url": "about:blank"}
        if contexto:
            params["browserContextId"] = contexto
        alvo = self.cdp.enviar("Target.createTarget", params)["targetId"]
        try:
            sessao = self.cdp.enviar(
                "Target.attachToTarget", {"targetId": alvo, "flatten": True}
            )["sessionId"]
            aba = _Aba(self.cdp, sessao, ficticio, self.origem)
            self.cdp.ao_evento = aba.ao_evento
            return aba.fotografar(foto)
        finally:
            self.cdp.ao_evento = None
            self.cdp.enviar("Target.closeTarget", {"targetId": alvo})
            if contexto:
                self.cdp.enviar("Target.disposeBrowserContext", {"browserContextId": contexto})

    def fechar(self) -> None:
        self.cdp.fechar()


# ------------------------------------------------------------------ comando


def _registros(pares: list[str]) -> dict[str, str]:
    registros = {}
    for par in pares:
        tela, _, valor = par.partition("=")
        if not valor:
            raise SystemExit(f"--registro {par}: use <tela>=<id>")
        registros[tela.strip()] = valor.strip()
    return registros


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--issue", type=int, help="a issue da conferência (pasta de saída)")
    parser.add_argument("--porta", type=int, help="a porta do app do worktree")
    parser.add_argument("--telas", default="", help="telas separadas por vírgula (padrão: todas)")
    parser.add_argument("--registro", action="append", default=[],
                        help="<tela>=<id> para tela de um registro (repetível)")
    parser.add_argument("--porta-chrome", type=int,
                        default=int(os.environ.get("CONFERENCIA_PORTA_CHROME", "9333")))
    parser.add_argument("--listar", action="store_true", help="lista as telas e as rotas")
    parser.add_argument("--dados-ficticios", action="store_true",
                        help="o app roda com NEXT_PUBLIC_DADOS_FICTICIOS=1: entra pelo Ver como")
    parser.add_argument("--ver-como", help="o acesso do Ver como para todas as telas (padrão: o da tabela)")
    args = parser.parse_args(argv)

    tabela = carregar_tabela()
    if args.listar:
        for nome, tela in tabela.items():
            print(f"{nome:18} {tela['rota']:42} {tela.get('acesso', '')}")
        return 0
    if not args.issue or not args.porta:
        parser.error("--issue e --porta são obrigatórios")

    raiz = raiz_do_clone_principal()
    capturas = pasta_das_capturas(raiz)
    if capturas is None:
        print("O pacote do diretor não está em local/anexos/2342/apoio/ do clone principal.")
        print("Baixe com: python .claude/skills/pegar-issue/scripts/arquivo_de_apoio.py 2342")
        return 1
    problemas = conferir_tabela(tabela, capturas)
    if problemas:
        print("\n".join(problemas))
        print("Ponha a rota de cada captura em tools/conferencia_telas.json.")
        return 1

    telas = [t.strip() for t in args.telas.split(",") if t.strip()] or list(tabela)
    desconhecidas = [t for t in telas if t not in tabela]
    if desconhecidas:
        print(f"Telas fora da tabela: {', '.join(desconhecidas)} (veja --listar)")
        return 1

    try:
        navegador = NavegadorChrome(args.porta_chrome, f"http://localhost:{args.porta}")
    except OSError:
        print(f"Nenhuma janela do Chrome na porta {args.porta_chrome}.")
        print("Abra a janela e entre no app: docs/design-system/CONFERENCIA.md")
        return 1
    try:
        saida = pasta_de_saida(raiz, args.issue)
        resumo = conferir(tabela, telas, _registros(args.registro), args.porta, navegador,
                          saida, capturas, args.dados_ficticios, args.ver_como)
    finally:
        navegador.fechar()

    print(f"\n{len(resumo.salvas)} fotos salvas em {saida / 'app'}")
    for linha in resumo.puladas + resumo.falhas:
        print(f"  {linha}")
    if resumo.descartadas:
        print(f"  {len(resumo.descartadas)} fotos descartadas por valor original na tela")
    print(f"Comparação: {resumo.pagina.as_uri()}")
    return 0 if not (resumo.falhas or resumo.descartadas) else 1


if __name__ == "__main__":
    sys.exit(main())
