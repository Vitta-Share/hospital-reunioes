"""A tabela do formulário do Núcleo no Notivisa 2.21.6 (issue #2558, PRD #2475).

O teste confere o módulo contra o mapa que o diretor copiou da tela do
Notivisa (comentário de 08/12/2026 na issue #2558), guardado como veio em
`fixtures/nsp/mapa-do-formulario-notivisa-2-21-6.md`. A tabela existe para a
Presidência não traduzir nada: cada texto do app é o texto da tela, com uma
troca só, a meia-risca da opção da ATM, que vira hífen (ADR 0013).

Só dado fictício (não há paciente aqui: só o texto do formulário).
"""

from __future__ import annotations

import re
from pathlib import Path

from app.services.seguranca_do_paciente import formulario_do_notivisa as formulario

MAPA = (Path(__file__).parent / "fixtures" / "nsp" / "mapa-do-formulario-notivisa-2-21-6.md").read_text(
    encoding="utf-8"
)
MEIA_RISCA = "–"
TRAVESSAO = "—"
MARCA_NE = " **[NE]**"


def _parte(inicio: str, fim: str | None = None) -> str:
    texto = MAPA.split(inicio, 1)[1]
    return texto.split(fim, 1)[0] if fim else texto


def _tela(texto: str) -> str:
    """O texto da tela como o app guarda: a meia-risca vira hífen (ADR 0013)."""
    return texto.replace(MEIA_RISCA, "-")


def _tipos_do_mapa() -> list[tuple]:
    """Lê a seção 1 do mapa: (tipo, [(pergunta, obrigatória, [(opção, NE, [sublista])])])."""
    tipos: list[tuple] = []
    for linha in _parte("## Seção 1.", "## Seções 2 a 10").splitlines():
        if m := re.match(r"^### \d+\. (.+)$", linha):
            tipos.append((m.group(1), []))
        elif m := re.match(r"^\*\*(.+?)( \*)?\*\*$", linha):
            tipos[-1][1].append((m.group(1), bool(m.group(2)), []))
        elif m := re.match(r"^(  )?- (↳ )?(.+)$", linha):
            texto = m.group(3)
            opcao = (_tela(texto.removesuffix(MARCA_NE)), texto.endswith(MARCA_NE), [])
            opcoes = tipos[-1][1][-1][2]
            if m.group(2):
                opcoes[-1][2].append(opcao)
            else:
                opcoes.append(opcao)
    return tipos


def _tipos_do_modulo() -> list[tuple]:
    def opcao(o) -> tuple:
        return (o.texto, o.never_event, [opcao(s) for s in o.sublista])

    return [
        (t.nome, [(c.pergunta, c.obrigatorio, [opcao(o) for o in c.opcoes]) for c in t.campos])
        for t in formulario.TIPOS
    ]


def _todos_os_textos() -> list[str]:
    textos: list[str] = []

    def opcao(o) -> None:
        textos.append(o.texto)
        for s in o.sublista:
            opcao(s)

    for t in formulario.TIPOS:
        textos.append(t.nome)
        for c in t.campos:
            textos.append(c.pergunta)
            for o in c.opcoes:
                opcao(o)
    for s in formulario.SECOES:
        textos.append(s.titulo)
        for c in s.campos:
            textos.extend([c.grupo, c.rotulo, c.pergunta, c.orientacao, *c.opcoes])
    textos.extend(formulario.UNIDADES)
    textos.append(formulario.CONFIRMACAO_DE_NEVER_EVENT_SEM_DANO)
    return textos


def test_os_22_tipos_tem_as_sublistas_e_as_marcas_da_tela_do_notivisa():
    assert len(formulario.TIPOS) == 22
    assert _tipos_do_modulo() == _tipos_do_mapa()


def test_as_30_opcoes_never_event_sao_as_marcadas_no_mapa():
    marcadas_no_mapa = [
        _tela(linha.split("- ", 1)[1].removeprefix("↳ ").removesuffix(MARCA_NE))
        for linha in _parte("## Seção 1.").splitlines()
        if linha.endswith(MARCA_NE)
    ]

    assert len(formulario.never_events()) == 30
    assert list(formulario.never_events()) == marcadas_no_mapa


def test_so_o_local_da_queda_aceita_mais_de_uma_marcacao():
    multiplas = [(t.nome, c.pergunta) for t in formulario.TIPOS for c in t.campos if c.multipla]

    assert multiplas == [("Queda do paciente", "Queda envolvendo / local do incidente")]


def test_tromboembolismo_venoso_tem_so_o_relato():
    tev = formulario.tipo("Tromboembolismo venoso (TEV)")

    assert tev.campos == ()


def test_texto_da_tabela_nao_tem_travessao_nem_meia_risca():
    sujos = [t for t in _todos_os_textos() if MEIA_RISCA in t or TRAVESSAO in t]

    assert sujos == []
    assert formulario.tipo("Incidentes relacionados a falhas na assistência odontológica").campos[0].opcoes[
        7
    ].texto == ("Lesão de Articulação Temporomandibular - ATM")


SECOES_DO_MAPA = _parte("## Seções 2 a 10 e unidades")


def test_as_secoes_2_a_10_tem_os_titulos_da_tela_na_ordem():
    do_mapa = [
        (int(m.group(1)), m.group(2), bool(m.group(3)))
        for m in re.finditer(r"^### (\d+)\. (.+?)( \\\*)?$", SECOES_DO_MAPA, re.MULTILINE)
    ]

    assert [(s.numero, s.titulo, s.obrigatoria) for s in formulario.SECOES] == do_mapa
    assert [s.numero for s in formulario.SECOES] == list(range(2, 11))


def test_cada_lista_de_opcoes_das_secoes_esta_inteira_e_na_ordem_da_tela():
    listas = [" · ".join(c.opcoes) for s in formulario.SECOES for c in s.campos if c.opcoes]
    linhas_com_opcoes = [linha for linha in SECOES_DO_MAPA.splitlines() if " · " in linha]
    unidades = " · ".join(formulario.UNIDADES)

    def casa_inteira(linha: str, lista: str) -> bool:
        # A lista ocupa a linha toda depois do rótulo: o que vem antes dela é
        # nada (linha só de opções) ou um rótulo que fecha em ":", com ou sem
        # o fecho de negrito ou itálico (":** ", ":* "). Assim uma lista sem a
        # primeira opção não casa (o resto acabaria em " · ").
        rotulo = linha.removesuffix(lista)
        return rotulo != linha and (rotulo == "" or re.search(r":\**\s$", rotulo) is not None)

    fora_do_mapa = [lista for lista in listas if not any(casa_inteira(linha, lista) for linha in linhas_com_opcoes)]
    linhas_sem_campo = [
        linha for linha in linhas_com_opcoes if not any(casa_inteira(linha, lista) for lista in [*listas, unidades])
    ]

    assert fora_do_mapa == []
    assert linhas_sem_campo == []


def test_as_perguntas_e_os_avisos_das_secoes_sao_os_da_tela():
    textos = [t for s in formulario.SECOES for c in s.campos for t in (c.rotulo, c.pergunta, c.orientacao, c.grupo)]

    assert [t for t in textos if t and t not in SECOES_DO_MAPA] == []
    assert formulario.CONFIRMACAO_DE_NEVER_EVENT_SEM_DANO in SECOES_DO_MAPA


def test_as_unidades_sao_as_do_servico_hospital():
    assert " · ".join(formulario.UNIDADES) in SECOES_DO_MAPA
    assert len(formulario.UNIDADES) == 21
    assert formulario.UNIDADES[0] == "Hospital dia"
    assert formulario.UNIDADES[-1] == "Demais setores"


def test_o_relato_tem_limite_de_2000_caracteres():
    assert formulario.LIMITE_DO_RELATO == 2000
    assert formulario.RELATO in MAPA


def test_medicamento_infeccao_e_transfusao_vao_ao_setor_de_fora_do_notivisa():
    assert formulario.DESTINOS_EXTERNOS == {
        "medicamento": "Farmácia",
        "infeccao": "CCIH",
        "transfusao": "Agência Transfusional",
    }
