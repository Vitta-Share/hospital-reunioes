#!/usr/bin/env python3
"""Conferência por foto das telas contra a referência (issue #2461, PRD #2342).

Fotografa as telas do app rodando no localhost e monta a página lado a lado
com as capturas do site de referência.
"""

from __future__ import annotations

import hashlib
import json
import random
import re
import subprocess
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


def _sorteio(original: str) -> random.Random:
    return random.Random(hashlib.sha256(original.encode("utf-8")).digest())


class Ficticio:
    """Troca dado real por inventado e guarda o que trocou, para a trava.

    O mesmo valor vira sempre o mesmo inventado (a lista e o detalhe mostram a
    mesma pessoa com o mesmo nome), e a troca não depende da ordem.
    """

    def __init__(self) -> None:
        self.de_para: dict[str, str] = {}
        self._procurar: set[str] = set()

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
            return self._guardar(valor, self._email(limpo), "pessoa")
        documento = _campo_e(campo, CAMPOS_DE_DOCUMENTO)
        if (documento and re.search(r"\d", limpo)) or DOCUMENTO.match(limpo):
            return self._guardar(valor, self._digitos(valor), "inteiro")
        if _campo_e(campo, CAMPOS_DE_PESSOA) or documento:
            if ID_MINUSCULO.match(limpo) or URL.match(limpo):
                return valor
            return self._guardar(valor, self._nome(limpo), "pessoa")
        if _campo_e(campo, CAMPOS_DE_TEXTO):
            if ID_MINUSCULO.match(limpo) or URL.match(limpo) or NUMERO.match(limpo):
                return valor
            return self._guardar(valor, self._texto(limpo), "texto")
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
            return self._guardar(valor, self._nome(limpo), "pessoa")
        return self._guardar(valor, self._texto(limpo), "texto")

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
    def _guardar(self, original: str, inventado: str, tipo: str) -> str:
        limpo = original.strip()
        self.de_para[limpo] = inventado
        self._procurar.add(limpo)
        if tipo == "pessoa":
            # A tela mostra pedaço do nome ("Olá, Maria") e do e-mail (só a
            # parte antes do @: o domínio é o do hospital, que a tela cita).
            pessoa = limpo.split("@")[0]
            self._procurar.update(p for p in re.split(r"[\s.@_+-]+", pessoa) if len(p) >= 4)
        elif tipo == "texto" and len(limpo) > 40:
            # A tela corta texto longo com reticências.
            self._procurar.add(limpo[:40])
        return inventado

    def originais(self) -> set[str]:
        """O que a trava procura na tela: o valor trocado e os pedaços dele."""
        return {o for o in self._procurar if len(o) >= 3} - set(PALAVRAS) - {
            "exemplo", "local"
        }


def _normal(texto: str) -> str:
    return " ".join(texto.split()).casefold()


def vazamentos(texto_da_tela: str, ficticio: Ficticio) -> int:
    """Quantos valores originais (sem repetir) aparecem no texto da tela."""
    tela = _normal(texto_da_tela)
    procurados = {_normal(o) for o in ficticio.originais()}
    return sum(1 for o in procurados if o and o in tela)


def salvar_foto(png: bytes, texto_da_tela: str, ficticio: Ficticio, destino: Path) -> int:
    """Grava a foto só se nenhum valor original aparece na tela.

    Devolve quantos vazaram. O aviso diz quantos, nunca quais: quem lê o
    terminal não vê o dado que a ferramenta existe para esconder.
    """
    vazaram = vazamentos(texto_da_tela, ficticio)
    if vazaram:
        print(
            f"  {destino.name}: {vazaram} valores originais apareceram na tela; "
            "foto descartada"
        )
        return vazaram
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_bytes(png)
    return 0
