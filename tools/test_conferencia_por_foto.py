"""Conferência por foto das telas contra a referência (issue #2461, PRD #2342).

A ferramenta fotografa as telas do app no localhost, numa janela do Chrome que
um humano abriu e logou, e monta a página lado a lado com as capturas do site
de referência. Estes testes rodam sem navegador: chamam as partes puras da
ferramenta (a tabela, a troca por dados fictícios, a trava de vazamento, a
saída) e leem o código dela atrás do que ela promete nunca fazer.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))

import conferencia_por_foto as conferencia  # noqa: E402

# O pacote do diretor (3-auditoria/capturas): 40 de computador e 19 de celular.
CAPTURAS_DO_PACOTE = 59


def test_a_tabela_cobre_as_59_capturas_do_pacote():
    capturas = conferencia.capturas_da_tabela(conferencia.carregar_tabela())
    assert len(capturas) == CAPTURAS_DO_PACOTE
    assert len(set(capturas)) == CAPTURAS_DO_PACOTE
    assert len([c for c in capturas if c.startswith("desktop/")]) == 40
    assert len([c for c in capturas if c.startswith("celular/")]) == 19


def _pacote(raiz: Path, capturas: list[str]) -> Path:
    """Um pacote de mentira no mesmo caminho do de verdade, com PNGs vazios."""
    pasta = raiz / "local/anexos/2342/apoio/2026-11-29/entrega-vitta/3-auditoria/capturas"
    for captura in capturas:
        (pasta / captura).parent.mkdir(parents=True, exist_ok=True)
        (pasta / captura).write_bytes(b"")
    return pasta


def test_captura_do_pacote_sem_rota_na_tabela_trava(tmp_path):
    tabela = {
        "inicio": {"rota": "/inicio", "capturas": ["desktop/superadmin_inicio.png"]},
        "rotinas": {"rota": "", "capturas": ["celular/rotinas.png"]},
    }
    pasta = _pacote(
        tmp_path,
        ["desktop/superadmin_inicio.png", "celular/rotinas.png", "desktop/superadmin_nova.png"],
    )

    assert conferencia.pasta_das_capturas(tmp_path) == pasta
    problemas = conferencia.conferir_tabela(tabela, pasta)

    assert problemas == [
        "captura sem rota na tabela: celular/rotinas.png",
        "captura sem rota na tabela: desktop/superadmin_nova.png",
    ]


def test_toda_tela_da_tabela_tem_rota_do_app():
    tabela = conferencia.carregar_tabela()
    sem_rota = [nome for nome, tela in tabela.items() if not tela["rota"].startswith("/")]
    assert sem_rota == []


RAIZ_PRINCIPAL = conferencia.raiz_do_clone_principal()


@pytest.mark.skipif(
    conferencia.pasta_das_capturas(RAIZ_PRINCIPAL) is None,
    reason="o pacote do diretor não foi baixado nesta máquina (arquivo_de_apoio.py 2342)",
)
def test_a_tabela_bate_com_o_pacote_baixado():
    pasta = conferencia.pasta_das_capturas(RAIZ_PRINCIPAL)
    assert conferencia.conferir_tabela(conferencia.carregar_tabela(), pasta) == []


# Uma resposta da API do jeito que o app recebe, com dado pessoal, texto livre
# e o que o layout precisa igual (status, datas, números).
RESPOSTA = {
    "id": "8f1c2b7e-4a3d-4c1e-9f0a-1b2c3d4e5f60",
    "nome": "Maria Aparecida Souza",
    "email": "maria.souza@hospital.com.br",
    "telefone": "(31) 98765-4321",
    "cpf": "123.456.789-09",
    "titulo": "Reunião da UTI sobre a escala de dezembro",
    "descricao": "Paciente do leito 4 caiu ao levantar sem ajuda.",
    "o_que_aconteceu": "A acompanhante avisou a enfermagem tarde demais",
    "contato_alternativo": "31 3333-4444",
    "status": "em_andamento",
    "situacao": "Em análise",
    "criado_em": "2026-11-29T10:00:00-03:00",
    "prazo": "2026-12-05",
    "total": 42,
    "valor": "R$ 1.234,56",
    "participantes": [{"nome_completo": "João Pedro Lima", "setor": "UTI Adulto"}],
}


def test_nome_email_telefone_documento_e_texto_livre_viram_ficticios():
    ficticio = conferencia.Ficticio()
    trocada = ficticio.trocar(RESPOSTA)

    for campo in ("nome", "email", "telefone", "cpf", "titulo", "descricao", "o_que_aconteceu"):
        assert trocada[campo] != RESPOSTA[campo], campo
    assert trocada["contato_alternativo"] != "31 3333-4444"
    assert trocada["participantes"][0]["nome_completo"] != "João Pedro Lima"

    # A forma fica, para o layout sair igual: e-mail continua e-mail, e o
    # telefone e o documento continuam com a mesma máscara de dígitos.
    assert trocada["email"].count("@") == 1
    assert re.sub(r"\d", "0", trocada["telefone"]) == "(00) 00000-0000"
    assert re.sub(r"\d", "0", trocada["cpf"]) == "000.000.000-00"
    assert len(trocada["titulo"].split()) >= 3


def test_status_datas_e_numeros_ficam_como_vieram():
    trocada = conferencia.Ficticio().trocar(RESPOSTA)

    assert trocada["id"] == "8f1c2b7e-4a3d-4c1e-9f0a-1b2c3d4e5f60"
    assert trocada["status"] == "em_andamento"
    assert trocada["situacao"] == "Em análise"
    assert trocada["criado_em"] == "2026-11-29T10:00:00-03:00"
    assert trocada["prazo"] == "2026-12-05"
    assert trocada["total"] == 42
    assert trocada["valor"] == "R$ 1.234,56"
    assert trocada["participantes"][0]["setor"] == "UTI Adulto"


def test_foto_com_valor_original_na_tela_e_descartada_sem_dizer_qual(tmp_path, capsys):
    ficticio = conferencia.Ficticio()
    ficticio.trocar(RESPOSTA)
    destino = tmp_path / "inicio_1440.png"
    # O app montou "Olá, Maria" a partir de algo que não passou pela troca.
    tela = "Início\nOlá, MARIA\nLirian Valemar\nEm análise 42 itens\n31 3333-4444"

    vazaram = conferencia.salvar_foto(b"png", tela, ficticio, destino)

    assert vazaram == 2
    assert not destino.exists()
    aviso = capsys.readouterr().out
    assert "2 valores originais" in aviso
    assert "Maria" not in aviso and "MARIA" not in aviso and "3333" not in aviso


def test_foto_so_com_valor_ficticio_na_tela_e_salva(tmp_path):
    ficticio = conferencia.Ficticio()
    trocada = ficticio.trocar(RESPOSTA)
    destino = tmp_path / "inicio_1440.png"
    tela = f"Início\n{trocada['nome']}\n{trocada['titulo']}\nEm análise\n42\n2026-12-05"

    assert conferencia.salvar_foto(b"png", tela, ficticio, destino) == 0
    assert destino.read_bytes() == b"png"


def test_o_mesmo_valor_vira_sempre_o_mesmo_ficticio():
    # A lista e o detalhe mostram a mesma pessoa com o mesmo nome inventado.
    uma = conferencia.Ficticio().trocar({"nome": "Maria Aparecida Souza"})
    outra = conferencia.Ficticio().trocar([{"responsavel": "Maria Aparecida Souza"}])
    assert uma["nome"] == outra[0]["responsavel"]
