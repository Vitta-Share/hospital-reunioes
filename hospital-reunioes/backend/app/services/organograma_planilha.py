"""A planilha do Organograma: ler, montar a prévia, planejar a gravação e
exportar (issue #2235, ADR 0126, decisão 11).

O formato é o da entrega de 05/12/2026 (colunas anotadas na #2231): a aba
`Estrutura` tem uma linha por unidade e a aba `Pessoas`, uma por pessoa. O
arquivo é lido em memória e não fica guardado.

Tudo aqui é puro: quem chama lê os Setores, os Líderes e as pessoas do banco e
passa as linhas. A gravação é da rota, que segue o `Plano` devolvido por
`planejar`.
"""

from __future__ import annotations

import difflib
import io
import re
import unicodedata
from dataclasses import dataclass
from typing import Any

import openpyxl

from app.services.organograma import Arvore, Mover, validar_mudanca


class PlanilhaInvalidaError(ValueError):
    """O arquivo não é a planilha do Organograma; a mensagem vai para a tela."""


@dataclass(frozen=True)
class Unidade:
    chave: str
    nome: str
    lideres: tuple[str, ...]
    responde_a: str | None


@dataclass(frozen=True)
class PessoaDaPlanilha:
    nome: str
    unidade: str


@dataclass(frozen=True)
class Planilha:
    unidades: tuple[Unidade, ...]
    pessoas: tuple[PessoaDaPlanilha, ...]


_SEPARA_LIDERES = re.compile(r"\s*,\s*|\s+e\s+")


def separar_lideres(celula: Any) -> list[str]:
    """A coluna Líder traz mais de um nome ligado por " e " e por vírgula."""
    texto = " ".join(str(celula or "").split())
    return [nome for nome in _SEPARA_LIDERES.split(texto) if nome]


def normalizar(nome: Any) -> str:
    """O nome sem acento, sem diferença de maiúscula e sem espaço sobrando."""
    sem_acento = unicodedata.normalize("NFKD", str(nome or ""))
    sem_acento = "".join(c for c in sem_acento if not unicodedata.combining(c))
    return " ".join(sem_acento.lower().split())


def _texto(valor: Any) -> str:
    return " ".join(str(valor).split()) if valor is not None else ""


def _linhas(livro, aba: str, colunas: tuple[str, ...]) -> list[dict[str, str]]:
    if aba not in livro.sheetnames:
        raise PlanilhaInvalidaError(f"A planilha não tem a aba {aba}.")
    linhas = list(livro[aba].iter_rows(values_only=True))
    cabecalho = [_texto(c) for c in (linhas[0] if linhas else ())]
    faltam = [c for c in colunas if c not in cabecalho]
    if faltam:
        raise PlanilhaInvalidaError(f"A aba {aba} não tem a coluna {faltam[0]}.")
    return [
        {c: _texto(linha[cabecalho.index(c)]) if cabecalho.index(c) < len(linha) else "" for c in colunas}
        for linha in linhas[1:]
        if any(v is not None and str(v).strip() for v in linha)
    ]


def ler_planilha(conteudo: bytes) -> Planilha:
    """As unidades e as pessoas da planilha, ou `PlanilhaInvalidaError`."""
    try:
        livro = openpyxl.load_workbook(io.BytesIO(conteudo), read_only=True, data_only=True)
    except Exception as erro:  # o openpyxl sobe vários tipos para arquivo ruim
        raise PlanilhaInvalidaError("O arquivo não é uma planilha xlsx.") from erro

    estrutura = _linhas(livro, "Estrutura", ("ID da unidade", "Unidade", "Líder", "Responde à unidade"))
    unidades: list[Unidade] = []
    vistas: set[str] = set()
    for linha in estrutura:
        chave = linha["ID da unidade"]
        if not chave or not linha["Unidade"]:
            raise PlanilhaInvalidaError("Toda linha da aba Estrutura precisa do ID da unidade e da Unidade.")
        if chave in vistas:
            raise PlanilhaInvalidaError(f"O ID da unidade {chave} aparece duas vezes na aba Estrutura.")
        vistas.add(chave)
        unidades.append(
            Unidade(
                chave=chave,
                nome=linha["Unidade"],
                lideres=tuple(separar_lideres(linha["Líder"])),
                responde_a=linha["Responde à unidade"] or None,
            )
        )
    for unidade in unidades:
        if unidade.responde_a is not None and unidade.responde_a not in vistas:
            raise PlanilhaInvalidaError(
                f"A unidade {unidade.nome} responde à unidade {unidade.responde_a}, que não está na aba Estrutura."
            )

    pessoas = [
        PessoaDaPlanilha(nome=linha["Nome"], unidade=linha["ID da unidade"])
        for linha in _linhas(livro, "Pessoas", ("Nome", "ID da unidade"))
        if linha["Nome"]
    ]
    for pessoa in pessoas:
        if pessoa.unidade not in vistas:
            raise PlanilhaInvalidaError(
                f"Uma pessoa está na unidade {pessoa.unidade or '(vazia)'}, que não está na aba Estrutura."
            )
    return Planilha(unidades=tuple(unidades), pessoas=tuple(pessoas))


# ── A prévia ────────────────────────────────────────────────────────────────

_PREFIXOS_COM_VISAO = ("presidencia", "diretoria", "gerencia")


class RecusaError(ValueError):
    """A gravação não pode seguir; a mensagem vai para a tela."""


def _internos_por_nome(pessoas: list[dict]) -> dict[str, dict]:
    """Os participantes internos e ativos pelo nome normalizado. O nome que
    aparece duas vezes no cadastro não casa com ninguém."""
    achadas: dict[str, list[dict]] = {}
    for pessoa in pessoas:
        if pessoa.get("ativo") is False or pessoa.get("is_externo"):
            continue
        achadas.setdefault(normalizar(pessoa.get("nome_completo")), []).append(pessoa)
    return {nome: lista[0] for nome, lista in achadas.items() if nome and len(lista) == 1}


def _lotacoes(planilha: Planilha, internos: dict[str, dict]) -> tuple[list[tuple[dict, str]], list[str], list[str]]:
    """Cada pessoa casada com a unidade dela, uma vez só; quem não casou; e
    quem aparece em mais de uma unidade (dois vínculos, por exemplo). A pessoa
    repetida fica fora das trocas: escolher uma das linhas faria cada
    importação trocar de novo e gravar registro."""
    unidades_de: dict[str, set[str]] = {}
    ordem: list[dict] = []
    sem_casamento: list[str] = []
    for pessoa in planilha.pessoas:
        achada = internos.get(normalizar(pessoa.nome))
        if achada is None:
            sem_casamento.append(pessoa.nome)
            continue
        pid = str(achada["id"])
        if pid not in unidades_de:
            ordem.append(achada)
        unidades_de.setdefault(pid, set()).add(pessoa.unidade)
    lotadas = [(a, next(iter(unidades_de[str(a["id"])]))) for a in ordem if len(unidades_de[str(a["id"])]) == 1]
    repetidas = [a.get("nome_completo") or "" for a in ordem if len(unidades_de[str(a["id"])]) > 1]
    return lotadas, sem_casamento, repetidas


def _sugestoes(nome: str, ativos: list[dict]) -> list[dict[str, str]]:
    """Até três Setores ativos de nome parecido, para quem importa casar."""
    por_nome = {normalizar(s.get("nome")): s for s in ativos}
    alvo = normalizar(nome)
    parecidos = difflib.get_close_matches(alvo, list(por_nome), n=3, cutoff=0.5)
    contem = [n for n in por_nome if n and (n in alvo or alvo in n) and n not in parecidos]
    return [{"id": str(por_nome[n]["id"]), "nome": por_nome[n].get("nome") or ""} for n in [*parecidos, *contem][:3]]


def _com_visao_pelo_nome(nome: str) -> bool:
    return normalizar(nome).startswith(_PREFIXOS_COM_VISAO)


def montar_previa(planilha: Planilha, setores: list[dict], lideres: list[dict], pessoas: list[dict]) -> dict:
    """O que a importação mudaria, sem gravar nada: as unidades casadas ou com
    sugestões, os Líderes casados e os sem cadastro, quem troca de Setor, quem
    não casou e os Setores do app que ficam fora da planilha."""
    ativos = [s for s in setores if s.get("ativo", True)]
    por_nome = {normalizar(s.get("nome")): s for s in ativos}
    arvore = Arvore.montar(setores, lideres)
    internos = _internos_por_nome(pessoas)

    unidades = []
    destino: dict[str, tuple[str | None, str]] = {}
    for unidade in planilha.unidades:
        setor = por_nome.get(normalizar(unidade.nome))
        setor_id = str(setor["id"]) if setor else None
        # Setor que já está na árvore fica com a visão de hoje; na largada,
        # vale o começo do nome (ADR 0126, decisão 3).
        if setor_id and arvore.no_organograma(setor_id):
            visao = bool(setor.get("visao_liberada"))
        else:
            visao = _com_visao_pelo_nome(unidade.nome)
        destino[unidade.chave] = (setor_id, setor.get("nome") if setor else unidade.nome)
        com_cadastro = [internos.get(normalizar(n)) for n in unidade.lideres]
        unidades.append(
            {
                "chave": unidade.chave,
                "nome": unidade.nome,
                "responde_a": unidade.responde_a,
                "setor_id": setor_id,
                "setor_nome": setor.get("nome") if setor else None,
                "sugestoes": [] if setor else _sugestoes(unidade.nome, ativos),
                "visao_liberada": visao,
                "lideres": [{"id": str(p["id"]), "nome_completo": p.get("nome_completo")} for p in com_cadastro if p],
                "lideres_sem_cadastro": [n for n, p in zip(unidade.lideres, com_cadastro, strict=True) if p is None],
            }
        )

    trocas = []
    lotadas, sem_casamento, repetidas = _lotacoes(planilha, internos)
    for achada, unidade_chave in lotadas:
        setor_id, setor_nome = destino[unidade_chave]
        if setor_id is not None and str(achada.get("setor_id") or "") == setor_id:
            continue
        trocas.append(
            {
                "participante_id": str(achada["id"]),
                "nome_completo": achada.get("nome_completo"),
                "de": achada.get("setor"),
                "para": setor_nome,
            }
        )

    casados = {setor_id for setor_id, _ in destino.values() if setor_id}
    fora = sorted(
        ({"id": str(s["id"]), "nome": s.get("nome") or ""} for s in ativos if str(s["id"]) not in casados),
        key=lambda s: normalizar(s["nome"]),
    )
    return {
        "unidades": unidades,
        "trocas": trocas,
        "pessoas_sem_casamento": sem_casamento,
        "pessoas_repetidas": repetidas,
        "setores_fora": fora,
    }


# ── O plano da gravação ─────────────────────────────────────────────────────

NOVO = "novo:"


@dataclass(frozen=True)
class Plano:
    """O que gravar, na ordem: criar (o de cima antes do de baixo), mover,
    Líderes, visão e trocas de Setor. O Setor novo aparece como `novo:<chave>`
    até a rota saber o id dele."""

    criar: tuple[tuple[str, str, str | None, bool], ...]  # (ref, nome, Setor de cima, visão)
    mover: tuple[tuple[str, str | None, str | None], ...]  # (Setor, antes, depois)
    lideres: tuple[tuple[str, str], ...]  # (Setor, participante)
    visao: tuple[tuple[str, bool, bool], ...]  # (Setor, antes, depois)
    trocas: tuple[tuple[dict, str], ...]  # (participante, Setor)


def _referencias(previa: dict, casar: dict, setores: list[dict]) -> dict[str, str]:
    """A unidade da planilha para o Setor: o casado, o escolhido ou um novo."""
    ativos = {str(s["id"]) for s in setores if s.get("ativo", True)}
    nomes_em_uso = {normalizar(s.get("nome")) for s in setores}
    ref: dict[str, str] = {}
    nomes_novos: set[str] = set()
    for unidade in previa["unidades"]:
        chave = unidade["chave"]
        if unidade["setor_id"]:
            ref[chave] = unidade["setor_id"]
        elif chave not in casar:
            raise RecusaError(f"Escolha casar ou criar a unidade {unidade['nome']}.")
        elif casar[chave] is None:
            if normalizar(unidade["nome"]) in nomes_em_uso:
                raise RecusaError(
                    f"Já existe um Setor desativado com o nome {unidade['nome']}. Escolha casar com outro."
                )
            if normalizar(unidade["nome"]) in nomes_novos:
                raise RecusaError(
                    f"Duas unidades da planilha criariam o Setor {unidade['nome']}. Escolha casar uma delas."
                )
            nomes_novos.add(normalizar(unidade["nome"]))
            ref[chave] = NOVO + chave
        elif str(casar[chave]) in ativos:
            ref[chave] = str(casar[chave])
        else:
            raise RecusaError(f"O Setor escolhido para a unidade {unidade['nome']} não existe ou está desativado.")
    if len(set(ref.values())) != len(ref):
        raise RecusaError("Duas unidades da planilha caem no mesmo Setor. Escolha um Setor para cada uma.")
    return ref


def planejar(
    planilha: Planilha,
    setores: list[dict],
    lideres: list[dict],
    pessoas: list[dict],
    escolhas: dict[str, Any],
) -> Plano:
    """O plano da gravação, ou `RecusaError`. O Setor de cima passa pela mesma
    validação da aba (`organograma.validar_mudanca`)."""
    previa = montar_previa(planilha, setores, lideres, pessoas)
    visao_escolhida = escolhas.get("visao") or {}
    ref = _referencias(previa, escolhas.get("casar") or {}, setores)
    por_chave = {u.chave: u for u in planilha.unidades}

    pais_hoje = {str(s["id"]): (str(s["responde_a_id"]) if s.get("responde_a_id") else None) for s in setores}
    pais = dict(pais_hoje)
    for chave, setor in ref.items():
        cima = por_chave[chave].responde_a
        pais[setor] = ref[cima] if cima else None
    mudados = [s for s in ref.values() if s.startswith(NOVO) or pais[s] != pais_hoje.get(s)]
    for setor in mudados:
        # A árvore como fica com todas as outras mudanças, e esta por validar.
        linhas = [{"id": s, "responde_a_id": pai if s != setor else pais_hoje.get(s)} for s, pai in pais.items()]
        motivo = validar_mudanca(Arvore.montar(linhas, []), Mover(setor, pais[setor]))
        if motivo:
            raise RecusaError(f"A planilha fecha um círculo de Setores. {motivo}")

    def _visao(unidade: dict) -> bool:
        return bool(visao_escolhida.get(unidade["chave"], unidade["visao_liberada"]))

    criar: list[tuple[str, str, str | None, bool]] = []
    unidades = {u["chave"]: u for u in previa["unidades"]}

    def _criar(chave: str) -> None:
        setor = ref[chave]
        if not setor.startswith(NOVO) or any(c[0] == setor for c in criar):
            return
        if por_chave[chave].responde_a:
            _criar(por_chave[chave].responde_a)
        criar.append((setor, unidades[chave]["nome"], pais[setor], _visao(unidades[chave])))

    for chave in ref:
        _criar(chave)

    ja_lideres = {(str(linha["setor_id"]), str(linha["participante_id"])) for linha in lideres}
    novos_lideres = tuple(
        (ref[u["chave"]], lider["id"])
        for u in previa["unidades"]
        for lider in u["lideres"]
        if (ref[u["chave"]], lider["id"]) not in ja_lideres
    )
    visao_hoje = {str(s["id"]): bool(s.get("visao_liberada")) for s in setores}
    visao = tuple(
        (ref[u["chave"]], visao_hoje[ref[u["chave"]]], _visao(u))
        for u in previa["unidades"]
        if not ref[u["chave"]].startswith(NOVO) and _visao(u) != visao_hoje[ref[u["chave"]]]
    )
    lotadas, _, _ = _lotacoes(planilha, _internos_por_nome(pessoas))
    trocas = tuple(
        (achada, ref[unidade]) for achada, unidade in lotadas if str(achada.get("setor_id") or "") != ref[unidade]
    )
    return Plano(
        criar=tuple(criar),
        mover=tuple((s, pais_hoje.get(s), pais[s]) for s in mudados if not s.startswith(NOVO)),
        lideres=novos_lideres,
        visao=visao,
        trocas=trocas,
    )


# ── Exportar ────────────────────────────────────────────────────────────────

_LEIA_ME = (
    "Organograma exportado do app. A aba Estrutura tem uma linha por Setor da árvore e a aba Pessoas, "
    "uma linha por pessoa lotada nele. O ID da unidade é o id do Setor no app. Para importar de volta, "
    "use a aba Organograma: a prévia mostra o que muda antes de gravar."
)
_COLUNAS_ESTRUTURA = ("ID da unidade", "Unidade", "Líder", "Vínculo do líder", "Responde à unidade", "Diretoria")
_COLUNAS_PESSOAS = (
    "Nome",
    "Matrícula RHiD",
    "Vínculo",
    "Cargo",
    "Diretoria",
    "Unidade",
    "ID da unidade",
    "Líder da unidade",
    "Chefe imediato",
    "Evidência do vínculo",
)


def exportar(setores: list[dict], lideres: list[dict], pessoas: list[dict]) -> bytes:
    """A árvore atual no formato da planilha: os Setores ativos que estão no
    organograma e as pessoas internas e ativas lotadas neles."""
    arvore = Arvore.montar(setores, lideres)
    na_arvore = {str(s["id"]): s for s in setores if s.get("ativo", True) and arvore.no_organograma(str(s["id"]))}
    ativas = {str(p["id"]): p for p in pessoas if p.get("ativo") is not False}

    def _lideres_de(setor_id: str) -> str:
        nomes = sorted(ativas[p].get("nome_completo") or "" for p in arvore.lideres.get(setor_id, ()) if p in ativas)
        return " e ".join(n for n in nomes if n)

    livro = openpyxl.Workbook()
    livro.active.title = "Leia-me"
    livro.active.append([_LEIA_ME])
    estrutura = livro.create_sheet("Estrutura")
    estrutura.append(list(_COLUNAS_ESTRUTURA))
    for setor_id, setor in sorted(na_arvore.items(), key=lambda par: normalizar(par[1].get("nome"))):
        pai = arvore.setores[setor_id].responde_a_id
        estrutura.append([setor_id, setor.get("nome"), _lideres_de(setor_id), None, pai if pai in na_arvore else None])
    folha = livro.create_sheet("Pessoas")
    folha.append(list(_COLUNAS_PESSOAS))
    lotadas = [p for p in ativas.values() if not p.get("is_externo") and str(p.get("setor_id") or "") in na_arvore]
    for pessoa in sorted(lotadas, key=lambda p: normalizar(p.get("nome_completo"))):
        setor_id = str(pessoa["setor_id"])
        setor_nome = na_arvore[setor_id].get("nome")
        folha.append(
            [
                pessoa.get("nome_completo"),
                None,
                None,
                pessoa.get("cargo"),
                None,
                setor_nome,
                setor_id,
                _lideres_de(setor_id),
            ]
        )
    saida = io.BytesIO()
    livro.save(saida)
    return saida.getvalue()
