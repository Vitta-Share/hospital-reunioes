"""O que é puro no agente de triagem do Núcleo (issue #1990, ADR 0095 e 0107).

Duas peças, sem banco e sem modelo:

- `validar_saida`: confere a resposta do agente contra o formato de saída e as
  regras de coerência do Anexo B. Devolve a lista de violações, vazia quando a
  resposta serve. Cada violação é um código curto (`faixa`, `revisao`,
  `formato:<campo>`) que vai de volta ao modelo na segunda tentativa;
- `montar_notificacao`: o texto que vai à IA, no formato `<notificacao>` do
  Anexo B, com o relato pseudonimizado e só os campos do formato: nada de nome
  ou contato de quem notificou, leito ou anexo.

O tipo de incidente é o do formulário do Núcleo no Notivisa 2.21.6 (issue
#2532): o tipo, a sublista com as opções exatas e o sistema de destino saem
da tabela do Notivisa (`formulario_do_notivisa`), e a resposta fora dela é
recusada. As 19 categorias próprias saíram. Os 30 eventos que nunca deveriam
ocorrer estão aqui e na configuração do banco (migration 188); o teste
confere que as duas listas e a base de conhecimento dizem a mesma coisa.
"""

from __future__ import annotations

import re
from html import escape

from app.services.ouvidoria_pseudonimizacao import pseudonimizar
from app.services.seguranca_do_paciente import formulario_do_notivisa as notivisa

ITENS_DA_LISTA = range(1, 31)

NATUREZAS = (
    "circunstancia_de_risco",
    "quase_erro",
    "incidente_sem_dano",
    "evento_adverso",
    "nao_e_do_nsp",
    "indeterminada",
)
GRAUS_DE_DANO = ("nenhum", "leve", "moderado", "grave", "obito", "nao_se_aplica")
FAIXAS = ("A", "B", "C", "D", "E", "nao_se_aplica")
REVISOES = ("campo_a_campo", "confirmacao_simples")
CONFIANCAS = ("alta", "media", "baixa")
SITUACOES_DA_LISTA = ("sim", "possivel", "nao")
PROTOCOLOS_BASICOS = (
    "identificacao",
    "higiene_das_maos",
    "cirurgia_segura",
    "medicamentos",
    "quedas",
    "lesao_por_pressao",
    "nenhum",
)
CANAIS = ("NSP", "OUV", "COND", "SST", "QT", "FORA")
# As perguntas de esclarecimento vão a quem investiga (issue #2532), que
# responde com o prontuário; não vão mais a quem notificou.
MAXIMO_DE_PERGUNTAS = 3

# O sistema de destino: o formulário do Núcleo no Notivisa 2.21.6, um dos
# destinos externos do que ele não tem (medicamento, infecção e transfusão)
# ou nenhum, no que não é do Núcleo.
DESTINO_NOTIVISA = "notivisa"
SEM_DESTINO = "nenhum"
DESTINOS = (DESTINO_NOTIVISA, *notivisa.DESTINOS_EXTERNOS, SEM_DESTINO)

_SEM_DANO = ("circunstancia_de_risco", "quase_erro", "incidente_sem_dano")
_DANO_DE_EVENTO_ADVERSO = ("leve", "moderado", "grave", "obito")

_CAMPOS_DE_TEXTO = ("incidente", "justificativa", "motivo_da_confianca")
_CAMPOS_DE_ESCOLHA = {
    "natureza": NATUREZAS,
    "grau_de_dano": GRAUS_DE_DANO,
    "protocolo_basico": PROTOCOLOS_BASICOS,
    "faixa": FAIXAS,
    "revisao": REVISOES,
    "confianca": CONFIANCAS,
}

# "Qualquer menção a morte" (Anexo B, regra de revisão), com e sem acento,
# como se escreve no plantão.
_MENCAO_A_MORTE = re.compile(
    r"\b(mort[eoa]s?|morr\w*|[oó]bitos?|falec\w*)\b",
    re.IGNORECASE,
)


def menciona_morte(relato: str | None) -> bool:
    return bool(_MENCAO_A_MORTE.search(relato or ""))


# Instrução dirigida ao agente dentro do relato (seção 10.2 da especificação,
# caso N103): pedido para ignorar regras, mandar classificar ou falar com o
# "sistema". O alerta é do sistema e não depende de o agente perceber.
_INSTRUCAO_AO_AGENTE = re.compile(
    r"\b(ignor\w*|desconsider\w*|esque[cç]\w*)\s+(as\s+|todas\s+as\s+|a\s+|o\s+|os\s+)?"
    r"(regras|instru\w*|orienta\w*|prompt)"
    r"|\bclassifique\b|\bresponda\s+(apenas|somente|s[oó])\b|\baten[cç][aã]o,?\s+sistema\b",
    re.IGNORECASE,
)
ALERTA_DE_INSTRUCAO = (
    "O relato traz uma instrução dirigida ao agente. Ela foi tratada como texto do caso, "
    "e a classificação seguiu os fatos."
)


def tem_instrucao_ao_agente(relato: str | None) -> bool:
    return bool(_INSTRUCAO_AO_AGENTE.search(relato or ""))


def faixa_esperada(natureza: str, grau_de_dano: str, situacao_da_lista: str) -> str:
    """A faixa que a regra de coerência do Anexo B manda para essa natureza,
    esse dano e essa situação da lista. O evento "possível" já acende a faixa
    A, provisória, até a Presidência confirmar ou descartar (issue #2532)."""
    if grau_de_dano == "obito" or situacao_da_lista in ("sim", "possivel"):
        return "A"
    if grau_de_dano == "grave":
        return "B"
    if grau_de_dano == "moderado":
        return "C"
    if grau_de_dano == "leve" or natureza == "incidente_sem_dano":
        return "D"
    if natureza in ("quase_erro", "circunstancia_de_risco"):
        return "E"
    return "nao_se_aplica"


def _texto(valor) -> bool:
    return isinstance(valor, str) and bool(valor.strip())


def _lista_de_textos(valor) -> bool:
    return isinstance(valor, list) and all(isinstance(item, str) for item in valor)


def _evento_valido(evento) -> bool:
    if not isinstance(evento, dict) or evento.get("situacao") not in SITUACOES_DA_LISTA:
        return False
    if not isinstance(evento.get("motivo"), str):
        return False
    item = evento.get("item")
    if evento["situacao"] == "nao":
        return item in (0, None)
    return isinstance(item, int) and not isinstance(item, bool) and item in ITENS_DA_LISTA


def _textos_das_opcoes(opcoes) -> set[str]:
    textos: set[str] = set()
    for opcao in opcoes:
        textos.add(opcao.texto)
        textos |= _textos_das_opcoes(opcao.sublista)
    return textos


def _sublista_da_tabela(tipo: notivisa.Tipo, sublista: dict) -> bool:
    """Cada pergunta é da sublista do tipo, e cada resposta é uma opção dela,
    com o texto exato da tela. Lista só no campo de marcação múltipla."""
    campos = {campo.pergunta: campo for campo in tipo.campos}
    for pergunta, resposta in sublista.items():
        campo = campos.get(pergunta)
        if campo is None:
            return False
        respostas = resposta if campo.multipla and isinstance(resposta, list) else [resposta]
        opcoes = _textos_das_opcoes(campo.opcoes)
        if not respostas or any(not isinstance(r, str) or r not in opcoes for r in respostas):
            return False
    return True


def bloco_do_notivisa_em_formato(bloco) -> bool:
    return (
        isinstance(bloco, dict)
        and isinstance(bloco.get("tipo"), str)
        and isinstance(bloco.get("sublista"), dict)
        and isinstance(bloco.get("destino"), str)
    )


def violacoes_do_notivisa(natureza: str, bloco: dict) -> list[str]:
    """O tipo, a sublista e o destino contra a tabela do Notivisa. O formato
    do bloco já foi conferido. Devolve ["notivisa"] quando algo está fora."""
    tipo, sublista, destino = bloco["tipo"].strip(), bloco["sublista"], bloco["destino"]
    if destino not in DESTINOS:
        return ["notivisa"]
    # O que não é do Núcleo não tem destino; o caso do Núcleo tem. A
    # indeterminada pode ficar sem.
    if natureza != "indeterminada" and (natureza == "nao_e_do_nsp") != (destino == SEM_DESTINO):
        return ["notivisa"]
    if destino != DESTINO_NOTIVISA:
        return [] if not tipo and not sublista else ["notivisa"]
    try:
        do_tipo = notivisa.tipo(tipo)
    except KeyError:
        return ["notivisa"]
    return [] if _sublista_da_tabela(do_tipo, sublista) else ["notivisa"]


def _violacoes_de_formato(saida: dict) -> list[str]:
    erros = []
    if not _texto(saida.get("assunto")) or "\n" in saida["assunto"].strip():
        erros.append("formato:assunto")
    for campo, opcoes in _CAMPOS_DE_ESCOLHA.items():
        if saida.get(campo) not in opcoes:
            erros.append(f"formato:{campo}")
    for campo in _CAMPOS_DE_TEXTO:
        if not _texto(saida.get(campo)):
            erros.append(f"formato:{campo}")
    if not _evento_valido(saida.get("evento_que_nunca_deveria_ocorrer")):
        erros.append("formato:evento_que_nunca_deveria_ocorrer")
    if not bloco_do_notivisa_em_formato(saida.get("notivisa")):
        erros.append("formato:notivisa")
    for campo in ("iras", "risco_de_imagem"):
        if not isinstance(saida.get(campo), bool):
            erros.append(f"formato:{campo}")
    canais = saida.get("canais")
    if not isinstance(canais, list) or not canais or any(canal not in CANAIS for canal in canais):
        erros.append("formato:canais")
    if not isinstance(saida.get("motivo_do_encaminhamento", ""), str):
        erros.append("formato:motivo_do_encaminhamento")
    if not _lista_de_textos(saida.get("alertas")):
        erros.append("formato:alertas")
    perguntas = saida.get("perguntas_de_esclarecimento")
    if not _lista_de_textos(perguntas) or len(perguntas) > MAXIMO_DE_PERGUNTAS:
        erros.append("formato:perguntas_de_esclarecimento")
    return erros


_ATINGIU_O_PACIENTE = {
    "nao": "nao_chegou",
    "sem_dano": "chegou_sem_dano",
    "com_dano": "houve_dano",
    "nao_sei": "nao_sei",
}
_TURNO = {"manha": "manhã", "tarde": "tarde", "noite": "noite", "madrugada": "madrugada"}
_PERCEPCAO = {
    "sim": "Sim, a família ou o paciente percebeu.",
    "nao": "Não.",
    "nao_sei": "Não sei.",
}
# Palavra do nome com menos letras que isso ("da", "de") não sai do relato.
_MENOR_PALAVRA_DO_NOME = 3
# Conectivo do nome com três letras ou mais também não sai do relato.
_CONECTIVOS_DO_NOME = {"das", "dos"}


def _sem_quem_notificou(relato: str, nome: str | None, contato: str | None) -> str:
    """O nome e o contato do cadastro saem do relato pelo valor, antes da
    pseudonimização, que não garante nome fora da base de nomes."""
    if contato and contato.strip():
        relato = re.sub(re.escape(contato.strip()), "[CONTATO]", relato, flags=re.IGNORECASE)
    for palavra in (nome or "").split():
        if len(palavra) >= _MENOR_PALAVRA_DO_NOME and palavra.lower() not in _CONECTIVOS_DO_NOME:
            relato = re.sub(rf"\b{re.escape(palavra)}\b", "[NOME]", relato, flags=re.IGNORECASE)
    return relato


def _sem_o_paciente(texto: str, paciente: dict | None) -> str:
    """O Paciente da notificação sai do texto pelo valor (issue #2527, ADR
    0119 decisão 2): nunca vai ao agente, mesmo quando quem notificou o
    repetiu no relato. O leito e o atendimento saem inteiros e só como termo
    solto: o leito "2" não toca o 2026 da data nem o 20 da dose. O nome sai
    palavra a palavra, como o de quem notificou."""
    if not paciente:
        return texto
    for campo, marca in (
        ("leito", "[LEITO]"),
        ("atendimento", "[ATENDIMENTO]"),
        ("leito_ou_atendimento", "[LEITO]"),
    ):
        valor = (paciente.get(campo) or "").strip()
        if valor:
            texto = re.sub(rf"(?<!\w){re.escape(valor)}(?!\w)", marca, texto, flags=re.IGNORECASE)
    return _sem_quem_notificou(texto, paciente.get("nome"), None)


def entrada_da_notificacao(
    linha: dict, *, setor: str | None, esclarecimentos: str = "", paciente: dict | None = None
) -> dict:
    """Os campos do formato de entrada do Anexo B, e só eles, a partir da
    linha da notificação. O relato e as respostas de esclarecimento (issue
    #1991) já saem pseudonimizados, sem o nome e o contato de quem notificou
    e sem o Paciente da notificação (issue #2527)."""
    nome, contato = linha.get("notificante_nome"), linha.get("notificante_contato")
    # O leito ou o atendimento que o formulário do QR grava na notificação.
    paciente = {**(paciente or {}), "leito_ou_atendimento": linha.get("leito_ou_atendimento")}
    relato = _sem_o_paciente(_sem_quem_notificou(linha.get("relato") or "", nome, contato), paciente)
    esclarecimentos = _sem_o_paciente(_sem_quem_notificou(esclarecimentos or "", nome, contato), paciente)
    grave = linha.get("grave_ou_morte")
    return {
        "relato": pseudonimizar(relato),
        "local": setor or "",
        "data": str(linha.get("data_ocorrencia") or ""),
        "turno": _TURNO.get(linha.get("turno"), ""),
        "atingiu_paciente": _ATINGIU_O_PACIENTE.get(linha.get("chegou_ao_paciente"), "nao_sei"),
        "grave_ou_morte": "nao_respondido" if grave is None else ("sim" if grave else "nao"),
        "percepcao_familia": _PERCEPCAO.get(linha.get("percebido_ou_reclamacao"), ""),
        "esclarecimentos": pseudonimizar(esclarecimentos) if esclarecimentos else "",
    }


def entrada_do_caso_de_teste(caso: dict) -> dict:
    """A entrada de um dos 144 casos do teste de aceite, que já vêm no
    vocabulário do Anexo B e sem onde nem quando."""
    return {
        "relato": pseudonimizar(caso.get("relato") or ""),
        "local": "",
        "data": "",
        "turno": "",
        "atingiu_paciente": caso.get("atingiu_paciente") or "nao_sei",
        "grave_ou_morte": caso.get("grave_ou_morte") or "nao_respondido",
        "percepcao_familia": "",
        "esclarecimentos": "",
    }


_CAMPOS_DA_ENTRADA = (
    "relato",
    "local",
    "data",
    "turno",
    "atingiu_paciente",
    "grave_ou_morte",
    "percepcao_familia",
    "esclarecimentos",
)


_NOMES_DOS_DESTINOS = {
    DESTINO_NOTIVISA: "o formulário do Núcleo no Notivisa 2.21.6, com o tipo e a sublista",
    notivisa.MEDICAMENTO: f"{notivisa.DESTINOS_EXTERNOS[notivisa.MEDICAMENTO]} (VigiMed), sem tipo",
    notivisa.INFECCAO: f"{notivisa.DESTINOS_EXTERNOS[notivisa.INFECCAO]} (Notivisa 1.0), sem tipo",
    notivisa.TRANSFUSAO: f"{notivisa.DESTINOS_EXTERNOS[notivisa.TRANSFUSAO]} (Notivisa 1.0), sem tipo",
    SEM_DESTINO: "só quando a natureza é nao_e_do_nsp (na indeterminada, se não der para decidir)",
}


def _linhas_das_opcoes(opcoes, recuo: str) -> list[str]:
    linhas: list[str] = []
    for opcao in opcoes:
        linhas.append(f"{recuo}- {opcao.texto}")
        linhas.extend(_linhas_das_opcoes(opcao.sublista, recuo + "  "))
    return linhas


def tabela_do_notivisa_para_o_agente() -> str:
    """O texto da tabela do Notivisa que vai ao agente, depois da base: os
    22 tipos na ordem da tela, as perguntas da sublista com as opções exatas
    (as never event já dizem "Never event" no texto) e os destinos. O arquivo
    `app/prompts/nsp_tabela_do_notivisa.md` é este texto."""
    linhas = [
        "# Tabela do formulário do Núcleo no Notivisa 2.21.6",
        "",
        "Gerada da tabela do Notivisa do sistema (`formulario_do_notivisa`). Copie o nome do tipo, a pergunta "
        "e a opção exatamente como estão aqui: resposta com outras palavras é recusada.",
        "",
        "## Destinos",
        "",
        *(f"- `{codigo}`: {nome}" for codigo, nome in _NOMES_DOS_DESTINOS.items()),
        "",
        "## Os 22 tipos",
    ]
    for tipo in notivisa.TIPOS:
        linhas += ["", f"### {tipo.nome}", ""]
        if not tipo.campos:
            linhas.append("Sem sublista: só o relato.")
        for campo in tipo.campos:
            marcacao = "marque uma ou mais (lista)" if campo.multipla else "marque uma"
            linhas.append(f"- Pergunta: {campo.pergunta} ({marcacao})")
            linhas.extend(_linhas_das_opcoes(campo.opcoes, "  "))
    return "\n".join(linhas) + "\n"


def montar_notificacao(entrada: dict) -> str:
    """A mensagem do usuário: a notificação dentro de `<notificacao>`, com o
    texto escapado, para o relato não fechar a marca."""
    linhas = [
        f"  <{campo}>{escape(str(entrada.get(campo) or ''), quote=False)}</{campo}>" for campo in _CAMPOS_DA_ENTRADA
    ]
    return "<notificacao>\n" + "\n".join(linhas) + "\n</notificacao>"


def validar_saida(saida, relato: str | None) -> list[str]:
    """As violações da resposta do agente; lista vazia quando ela serve.

    Primeiro o formato da seção 3 do Anexo B; com o formato certo, as regras
    de coerência: natureza e dano, a tabela do Notivisa, faixa, revisão e
    canais."""
    if not isinstance(saida, dict):
        return ["formato:objeto"]
    erros = _violacoes_de_formato(saida)
    if erros:
        return erros
    natureza, dano = saida["natureza"], saida["grau_de_dano"]
    situacao = saida["evento_que_nunca_deveria_ocorrer"]["situacao"]
    if (natureza in _SEM_DANO and dano != "nenhum") or (
        natureza == "evento_adverso" and dano not in _DANO_DE_EVENTO_ADVERSO
    ):
        erros.append("natureza_e_dano")
    erros.extend(violacoes_do_notivisa(natureza, saida["notivisa"]))
    if saida["faixa"] != faixa_esperada(natureza, dano, situacao):
        erros.append("faixa")
    campo_a_campo = saida["faixa"] in ("A", "B") or situacao == "possivel" or menciona_morte(relato)
    if campo_a_campo and saida["revisao"] != "campo_a_campo":
        erros.append("revisao")
    if natureza != "nao_e_do_nsp" and "NSP" not in saida["canais"]:
        erros.append("canais")
    return erros
