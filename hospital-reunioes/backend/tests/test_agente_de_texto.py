"""O agente de texto: uma chamada de IA, com a falha num erro só (issue #2495)."""

from __future__ import annotations

import ast
from pathlib import Path

import pytest
from anthropic_apoio import ClienteFalso, ClienteQueParou

from app.config import settings
from app.services import agente_de_texto
from app.services.agente_de_texto import AgenteDeTextoError
from app.services.prompt_loader import load_prompt

PROMPT = "conduta_trava_de_robustez"


@pytest.fixture(autouse=True)
def _chave(monkeypatch):
    monkeypatch.setattr(settings, "anthropic_api_key", "chave-de-teste")


def _trocar(monkeypatch, cliente) -> None:
    monkeypatch.setattr(agente_de_texto, "_cliente", lambda tempo_limite: cliente)


def _pedir_texto(**extra):
    return agente_de_texto.pedir_texto(
        PROMPT, "a mensagem", modelo="claude-sonnet-5-5", max_tokens=100, tempo_limite=10.0, **extra
    )


def test_agente_devolve_o_texto_da_resposta(monkeypatch):
    falso = ClienteFalso("  o texto do agente  ")
    _trocar(monkeypatch, falso)

    assert _pedir_texto() == "o texto do agente"
    chamada = falso.chamadas[0]
    assert chamada["model"] == "claude-sonnet-5-5"
    assert chamada["max_tokens"] == 100
    assert chamada["messages"] == [{"role": "user", "content": "a mensagem"}]


def _pedir_json():
    return agente_de_texto.pedir_json(
        PROMPT, "a mensagem", modelo="claude-sonnet-5-5", max_tokens=100, tempo_limite=10.0
    )


@pytest.mark.parametrize("pedir", [_pedir_texto, _pedir_json])
@pytest.mark.parametrize(("parada", "motivo"), [("refusal", "recusa"), ("max_tokens", "corte")])
def test_recusa_e_corte_no_teto_viram_o_erro_do_agente(monkeypatch, pedir, parada, motivo):
    _trocar(monkeypatch, ClienteQueParou(parada))

    with pytest.raises(AgenteDeTextoError) as erro:
        pedir()
    assert erro.value.motivo == motivo


@pytest.mark.parametrize("pedir", [_pedir_texto, _pedir_json])
def test_falta_de_chave_vira_o_erro_do_agente_sem_chamar_a_ia(monkeypatch, pedir):
    monkeypatch.setattr(settings, "anthropic_api_key", "")
    falso = ClienteFalso("{}")
    _trocar(monkeypatch, falso)

    with pytest.raises(AgenteDeTextoError) as erro:
        pedir()
    assert erro.value.motivo == "sem_chave"
    assert falso.chamadas == []


@pytest.mark.parametrize("pedir", [_pedir_texto, _pedir_json])
def test_falha_de_rede_vira_o_erro_do_agente(monkeypatch, pedir):
    _trocar(monkeypatch, ClienteFalso(ConnectionError("a rede caiu")))

    with pytest.raises(AgenteDeTextoError) as erro:
        pedir()
    assert erro.value.motivo == "rede"


@pytest.mark.parametrize("bruto", ["não é JSON", "[1, 2]", '{"a": '])
def test_json_ilegivel_vira_o_erro_do_agente(monkeypatch, bruto):
    _trocar(monkeypatch, ClienteFalso(bruto))

    with pytest.raises(AgenteDeTextoError) as erro:
        _pedir_json()
    assert erro.value.motivo == "json"


def test_json_cercado_de_conversa_volta_recortado_e_lido(monkeypatch):
    _trocar(monkeypatch, ClienteFalso('Aqui está:\n```json\n{"itens": [1, 2]}\n```'))

    assert _pedir_json() == {"itens": [1, 2]}


def test_marcadores_voltam_a_ser_nome(monkeypatch):
    _trocar(monkeypatch, ClienteFalso("[PESSOA_1] falou com [PESSOA_2]."))
    nomes = {"[PESSOA_1]": "Marlene Souza", "[PESSOA_2]": "Joel Lima"}

    def devolver(texto: str) -> str:
        for marcador, nome in nomes.items():
            texto = texto.replace(marcador, nome)
        return texto

    assert _pedir_texto(devolver_nomes=devolver) == "Marlene Souza falou com Joel Lima."


def test_travessao_sai_do_texto(monkeypatch):
    _trocar(monkeypatch, ClienteFalso("O caso — grave — segue. Pág. 3–5."))

    assert _pedir_texto() == "O caso, grave, segue. Pág. 3-5."


def test_o_canal_de_conduta_nao_tem_cliente_nem_chamada_propria_ao_agente():
    """Os agentes do Canal chamam a IA só pelo agente de texto: nenhuma
    função `_cliente_do_agente_*` ou `_pedir_ao_agente_*` sobra lá."""
    pasta = Path(agente_de_texto.__file__).parent / "conduta"
    proprias = [
        f"{arquivo.name}:{no.name}"
        for arquivo in sorted(pasta.glob("*.py"))
        for no in ast.walk(ast.parse(arquivo.read_text(encoding="utf-8")))
        if isinstance(no, ast.FunctionDef) and no.name.startswith(("_cliente_do_agente", "_pedir_ao_agente"))
    ]

    assert proprias == []


def test_conversa_inteira_vai_como_veio(monkeypatch):
    falso = ClienteFalso("ok")
    _trocar(monkeypatch, falso)
    conversa = [
        {"role": "user", "content": "primeira"},
        {"role": "assistant", "content": "longa"},
        {"role": "user", "content": "mais curta"},
    ]

    agente_de_texto.pedir_texto(PROMPT, conversa, modelo="m", max_tokens=1, tempo_limite=1.0)

    assert falso.chamadas[0]["messages"] == conversa


def test_o_prompt_vai_com_a_marca_de_cache_quando_pedida(monkeypatch):
    falso = ClienteFalso("{}")
    _trocar(monkeypatch, falso)

    agente_de_texto.pedir_json(
        (PROMPT, "conduta_aviso_fora_do_canal"),
        "a mensagem",
        modelo="m",
        max_tokens=1,
        tempo_limite=1.0,
        cache=True,
    )

    assert falso.chamadas[0]["system"] == [
        {"type": "text", "text": load_prompt(PROMPT)},
        {"type": "text", "text": load_prompt("conduta_aviso_fora_do_canal"), "cache_control": {"type": "ephemeral"}},
    ]


def test_sem_cache_o_prompt_vai_como_texto(monkeypatch):
    falso = ClienteFalso("{}")
    _trocar(monkeypatch, falso)

    _pedir_json()

    assert falso.chamadas[0]["system"] == load_prompt(PROMPT)


AGENTES_DE_TRIAGEM = (
    "ouvidoria_agente_triagem.py",
    "seguranca_do_paciente/agente_de_triagem.py",
    "conduta/agente_de_triagem.py",
    "conduta/aviso_fora_do_canal.py",
)


@pytest.mark.parametrize("caminho", AGENTES_DE_TRIAGEM)
def test_os_agentes_de_triagem_chamam_a_ia_so_pelo_agente_de_texto(caminho):
    """Issue #2496: nenhum cliente próprio, nenhum teste de `stop_reason` e
    nenhum recorte de JSON sobra nos agentes de triagem."""
    arvore = ast.parse((Path(agente_de_texto.__file__).parent / caminho).read_text(encoding="utf-8"))
    nomes = {n.id for n in ast.walk(arvore) if isinstance(n, ast.Name)}
    nomes |= {n.attr for n in ast.walk(arvore) if isinstance(n, ast.Attribute)}
    nomes |= {a.name for n in ast.walk(arvore) if isinstance(n, ast.ImportFrom) for a in n.names}

    assert {"messages", "ClienteDaAnthropic", "stop_reason", "rfind"} & nomes == set()
    assert "agente_de_texto" in nomes
