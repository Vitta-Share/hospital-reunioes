"""Conferência por foto das telas contra a referência (issue #2461, PRD #2342).

A ferramenta fotografa as telas do app no localhost, numa janela do Chrome que
um humano abriu e logou, e monta a página lado a lado com as capturas do site
de referência. Estes testes rodam sem navegador: chamam as partes puras da
ferramenta (a tabela, a troca por dados fictícios, a trava de vazamento, a
saída) e leem o código dela atrás do que ela promete nunca fazer.
"""

from __future__ import annotations

import ast
import base64
import json
import re
import subprocess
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


class NavegadorDeMentira:
    """Faz o papel da janela do Chrome: devolve a foto e o texto de cada tela.

    Passa a resposta da API pela troca, como a janela de verdade faz.
    """

    def __init__(self, vazar_em: str = ""):
        self.pedidas = []
        self.vazar_em = vazar_em

    def fotografar(self, foto, ficticio):
        self.pedidas.append((foto.url, foto.largura, foto.sem_login))
        trocada = ficticio.trocar(RESPOSTA)
        texto = f"{trocada['nome']} {trocada['situacao']}"
        if foto.tela == self.vazar_em:
            texto += " Maria Aparecida Souza"
        return b"\x89PNG" + foto.url.encode(), texto


def test_um_comando_gera_as_fotos_nas_duas_larguras_e_a_pagina_lado_a_lado(tmp_path):
    capturas = _pacote(
        tmp_path / "principal",
        [
            "desktop/facilitadora_inicio.png",
            "desktop/superadmin_inicio.png",
            "celular/inicio.png",
            "desktop/superadmin_dashboard.png",
            "desktop/superadmin_login.png",
        ],
    )
    tabela = {
        "inicio": {"rota": "/inicio", "capturas": [
            "desktop/facilitadora_inicio.png", "desktop/superadmin_inicio.png", "celular/inicio.png"]},
        "dashboard": {"rota": "/dashboard", "capturas": ["desktop/superadmin_dashboard.png"]},
        "login": {"rota": "/login", "sem_login": True, "capturas": ["desktop/superadmin_login.png"]},
    }
    saida = tmp_path / "local/conferencia/2461"
    navegador = NavegadorDeMentira()

    resumo = conferencia.conferir(
        tabela, ["inicio", "dashboard", "login"], {}, 3101, navegador, saida, capturas
    )

    # 1440 em toda tela; 390 só onde há captura de celular.
    assert sorted(navegador.pedidas) == [
        ("http://localhost:3101/dashboard", 1440, False),
        ("http://localhost:3101/inicio", 390, False),
        ("http://localhost:3101/inicio", 1440, False),
        ("http://localhost:3101/login", 1440, True),
    ]
    assert sorted(p.name for p in (saida / "app").iterdir()) == [
        "dashboard_1440.png", "inicio_1440.png", "inicio_390.png", "login_1440.png"]
    pagina = (saida / "comparacao.html").read_text(encoding="utf-8")
    assert resumo.pagina == saida / "comparacao.html"
    for captura in ("desktop/facilitadora_inicio.png", "celular/inicio.png",
                    "desktop/superadmin_dashboard.png"):
        assert (capturas / captura).as_uri() in pagina
    for foto in ("app/inicio_1440.png", "app/inicio_390.png", "app/dashboard_1440.png"):
        assert f'src="{foto}"' in pagina
    assert "—" not in pagina and "–" not in pagina


def test_tela_de_um_registro_usa_o_id_passado_na_hora_e_sem_ele_fica_de_fora(tmp_path):
    capturas = _pacote(tmp_path, ["desktop/superadmin_comitecaso-12.png"])
    tabela = {"comitecaso": {"rota": "/comite-de-conduta/casos/{registro}",
                             "capturas": ["desktop/superadmin_comitecaso-12.png"]}}
    navegador = NavegadorDeMentira()

    sem = conferencia.conferir(tabela, ["comitecaso"], {}, 3101, navegador, tmp_path / "a", capturas)
    assert navegador.pedidas == []
    assert sem.puladas == ["comitecaso: precisa de --registro comitecaso=<id>"]

    conferencia.conferir(
        tabela, ["comitecaso"], {"comitecaso": "77"}, 3101, navegador, tmp_path / "b", capturas
    )
    assert navegador.pedidas == [("http://localhost:3101/comite-de-conduta/casos/77", 1440, False)]


def test_foto_que_vazou_fica_fora_da_pasta_e_da_pagina(tmp_path):
    capturas = _pacote(tmp_path, ["desktop/superadmin_dashboard.png", "desktop/superadmin_perfil.png"])
    tabela = {
        "dashboard": {"rota": "/dashboard", "capturas": ["desktop/superadmin_dashboard.png"]},
        "perfil": {"rota": "/perfil", "capturas": ["desktop/superadmin_perfil.png"]},
    }
    saida = tmp_path / "saida"

    resumo = conferencia.conferir(
        tabela, ["dashboard", "perfil"], {}, 3101, NavegadorDeMentira(vazar_em="perfil"),
        saida, capturas,
    )

    assert sorted(p.name for p in (saida / "app").iterdir()) == ["dashboard_1440.png"]
    assert resumo.descartadas == ["perfil_1440.png"]
    assert 'src="app/perfil_1440.png"' not in (saida / "comparacao.html").read_text(encoding="utf-8")


def test_a_ferramenta_nao_digita_nao_clica_e_nao_grava_no_app():
    codigo = (Path(conferencia.__file__)).read_text(encoding="utf-8")
    # Nenhum comando de teclado ou mouse do Chrome, nenhum clique ou envio de
    # formulário pelo JavaScript da página, nenhuma escrita em cookie ou armazenamento.
    proibidos = [
        "Input.", "click(", "submit(", "dispatchEvent", "deleteCookies",
        "clearBrowserCookies", "setItem", "removeItem", "Storage.", "IndexedDB",
        "insertText", "focus(", "requestSubmit",
    ]
    assert [p for p in proibidos if p in codigo] == []
    # O único cookie que ela grava é o do "Ver como" da camada de dados
    # fictícios (issue #2485), que não é a sessão de ninguém.
    gravacoes = [linha for linha in codigo.splitlines() if "setCookie" in linha]
    assert len(gravacoes) == 1 and '"hr_ver_como"' in gravacoes[0]


def test_pedido_do_app_que_grava_e_barrado_e_leitura_segue():
    decidir = conferencia.decidir_pedido
    assert decidir("GET", "http://localhost:8000/api/pendencias") == "seguir"
    assert decidir("POST", "https://x.supabase.co/rest/v1/rpc/minhas_pendencias") == "seguir"
    assert decidir("POST", "https://x.supabase.co/auth/v1/token?grant_type=refresh_token") == "seguir"
    assert decidir("POST", "http://localhost:8000/api/pendencias/9/concluir") == "bloquear"
    assert decidir("PATCH", "https://x.supabase.co/rest/v1/pendencias?id=eq.9") == "bloquear"
    assert decidir("PUT", "http://localhost:8000/api/perfil") == "bloquear"
    assert decidir("DELETE", "http://localhost:8000/api/reunioes/3") == "bloquear"


def test_as_fotos_ficam_em_local_conferencia_fora_do_git(tmp_path):
    raiz = Path(conferencia.__file__).resolve().parent.parent
    assert conferencia.pasta_de_saida(raiz, 2461) == raiz / "local/conferencia/2461"
    ignorado = subprocess.run(
        ["git", "check-ignore", "-q", "local/conferencia/2461/app/inicio_1440.png"],
        cwd=raiz,
        check=False,
    )
    assert ignorado.returncode == 0


def test_a_ferramenta_so_usa_a_biblioteca_padrao_do_python():
    # Sem dependência nova: nem no app, nem para rodar a conferência.
    arvore = ast.parse(Path(conferencia.__file__).read_text(encoding="utf-8"))
    modulos = {
        (n.module if isinstance(n, ast.ImportFrom) else a.name).split(".")[0]
        for n in ast.walk(arvore)
        if isinstance(n, (ast.Import, ast.ImportFrom))
        for a in (n.names if isinstance(n, ast.Import) else [n])
    }
    assert modulos - set(sys.stdlib_module_names) - {"__future__"} == set()


def test_o_passo_a_passo_da_conferencia_esta_no_design_system():
    raiz = Path(conferencia.__file__).resolve().parent.parent
    guia = (raiz / "docs/design-system/CONFERENCIA.md").read_text(encoding="utf-8")
    for passo in (
        ".env.local", "NEXT_PUBLIC_VISUAL_NOVO=1", "--remote-debugging-port=9333",
        "tools/conferencia_por_foto.py", "local/conferencia/",
    ):
        assert passo in guia, passo


def test_o_mesmo_valor_vira_sempre_o_mesmo_ficticio():
    # A lista e o detalhe mostram a mesma pessoa com o mesmo nome inventado.
    uma = conferencia.Ficticio().trocar({"nome": "Maria Aparecida Souza"})
    outra = conferencia.Ficticio().trocar([{"responsavel": "Maria Aparecida Souza"}])
    assert uma["nome"] == outra[0]["responsavel"]


def _logado(sobrenome: str) -> conferencia.Ficticio:
    """Quem está logado, do jeito que a sessão do Supabase guarda (#2467)."""
    ficticio = conferencia.Ficticio()
    ficticio.trocar({
        "email": f"joao.{sobrenome.lower()}@hospital.com.br",
        "user_metadata": {"nome": f"João Batista {sobrenome}"},
    })
    return ficticio


@pytest.mark.parametrize("sobrenome", ["Dias", "Santos", "Rocha"])
def test_sobrenome_que_e_palavra_comum_nao_mexe_no_resto_da_tela(sobrenome):
    comum = sobrenome.lower()
    ficticio = _logado(sobrenome)
    tela = [f"Próximos 7 {comum}", f"Seus últimos 90 {comum}", f"Nada entregue nos últimos 7 {comum}"]

    # O nome completo e o e-mail, que o app montou fora da API, viram fictícios.
    nome = ficticio.na_tela(f"João Batista {sobrenome}")
    assert nome.split()[0] in conferencia.PRIMEIROS and sobrenome not in nome
    assert ficticio.na_tela(f"joao.{comum}@hospital.com.br").endswith("@exemplo.local")
    # A palavra comum no resto da tela fica como está, e a foto não é descartada.
    assert [ficticio.na_tela(t) for t in tela] == tela
    assert conferencia.vazamentos("\n".join([nome, *tela]), ficticio) == 0


def test_a_inicial_do_avatar_sai_do_nome_ficticio():
    ficticio = _logado("Dias")
    nome = ficticio.na_tela("João Batista Dias")
    # A página como o Chrome entrega: cada texto e se ele está numa bolinha.
    textos = [["João Batista Dias", False], ["J", True], ["JD", True], ["J", False]]

    novos = dict(conferencia.trocas_na_tela(textos, ficticio))

    assert novos[0] == nome
    assert novos[1] == nome[0]
    assert novos[2] == nome.split()[0][0] + nome.split()[-1][0]
    # Fora da bolinha, uma letra solta é só uma letra.
    assert 3 not in novos


def test_a_trava_descarta_a_foto_com_o_valor_original_inteiro(tmp_path):
    ficticio = _logado("Dias")
    destino = tmp_path / "inicio_1440.png"
    # A passada na tela não alcançou o nome (veio numa caixa de texto, por exemplo).
    tela = "Início\nPróximos 7 dias\njoão batista dias"

    assert conferencia.salvar_foto(b"png", tela, ficticio, destino) >= 1
    assert not destino.exists()


@pytest.mark.parametrize("saudacao", ["Olá, João", "OLÁ, JOÃO", "Bom dia, João!"])
def test_a_saudacao_com_o_primeiro_nome_mostra_o_ficticio_e_a_foto_e_salva(tmp_path, saudacao):
    ficticio = _logado("Dias")
    nome = ficticio.na_tela("João Batista Dias")
    destino = tmp_path / "inicio_1440.png"

    tela = ficticio.na_tela(saudacao)

    primeiro = nome.split()[0]
    assert "joão" not in tela.casefold()
    assert (primeiro.upper() if saudacao.isupper() else primeiro) in tela
    assert conferencia.salvar_foto(b"png", f"Início\n{tela}\nPróximos 7 dias", ficticio, destino) == 0
    assert destino.exists()


def test_o_sobrenome_em_forma_de_nome_vira_o_sobrenome_ficticio():
    ficticio = _logado("Dias")
    nome = ficticio.na_tela("João Batista Dias")

    assert ficticio.na_tela("Responsável: Dias") == f"Responsável: {nome.split()[-1]}"
    assert ficticio.na_tela("Próximos 7 dias") == "Próximos 7 dias"


@pytest.mark.parametrize(
    "texto",
    ["Olá, João", "JOÃO", "Dias", "DIAS", "Batista", "Sr. Joao", "Joao-Dias", "joão dias", "7 dias"],
)
def test_o_que_a_trava_acusa_a_troca_na_tela_tira(texto):
    """A troca e a trava usam a mesma regra de pedaço de nome (#2469)."""
    ficticio = _logado("Dias")

    assert conferencia.vazamentos(ficticio.na_tela(texto), ficticio) == 0


def test_a_trava_le_o_texto_como_o_app_escreveu_e_nao_a_caixa_alta_do_css():
    """O rótulo "Seus últimos 90 dias" aparece em caixa alta pelo CSS. Lido como
    a tela mostra ("DIAS"), o sobrenome "Dias" seria acusado como nome sem a
    troca ter como tirá-lo, e o Início era descartado (#2469). A trava lê o
    mesmo texto que a troca na tela recebe: o que o app escreveu nos nós."""
    leitura = conferencia.TEXTO_DA_TELA

    assert "innerText" not in leitura and "textContent" not in leitura
    assert "createTreeWalker" in leitura and "nodeValue" in leitura
    assert "checkVisibility" in leitura


# ------------------------------------------- #2472: de onde veio o que vazou


def test_o_aviso_de_descarte_diz_o_campo_e_o_tamanho_nunca_o_valor(tmp_path, capsys):
    ficticio = conferencia.Ficticio()
    ficticio.trocar({
        "elaborador": {"nome_completo": "Rosa Amélia Prado"},
        "itens": [{"descricao_curta": "Higienização das mãos no setor"}],
    })
    destino = tmp_path / "pops_390.png"
    # O app mostrou os dois valores sem passar pela troca.
    tela = "POPs\nRosa Amélia Prado\nHigienização das mãos no setor"

    assert conferencia.salvar_foto(b"png", tela, ficticio, destino) >= 2
    aviso = capsys.readouterr().out

    assert "campo nome_completo, 17 caracteres" in aviso
    assert "campo descricao_curta, 30 caracteres" in aviso
    for parte in ("Rosa", "Amélia", "Prado", "Higieniza", "mãos"):
        assert parte not in aviso, parte


def test_campo_que_e_dado_nao_aparece_no_aviso(tmp_path, capsys):
    # A resposta agrupada por pessoa: a chave é o próprio dado.
    ficticio = conferencia.Ficticio()
    ficticio.trocar({"por_responsavel": {"Maria Souza": "Maria Souza"}})

    conferencia.salvar_foto(b"png", "Maria Souza", ficticio, tmp_path / "x_1440.png")
    aviso = capsys.readouterr().out

    assert "Maria" not in aviso and "Souza" not in aviso
    assert "11 caracteres" in aviso


# ------------------------------------------- #2472: a página alta demais


class ChromeComLimite:
    """O `Page.captureScreenshot` do Chrome: recusa foto mais alta que o limite
    dele ("Page is too large"). Sem recorte, a foto pega o documento inteiro."""

    def __init__(self, limite: int, altura_do_documento: int):
        self.limite, self.documento = limite, altura_do_documento
        self.pedidos = []

    def __call__(self, metodo, params, espera=30):
        assert metodo == "Page.captureScreenshot"
        self.pedidos.append(params)
        altura = params["clip"]["height"] if "clip" in params else self.documento
        if altura > self.limite:
            raise RuntimeError("Page.captureScreenshot: Page is too large.")
        return {"data": "iVBORw=="}


def test_pagina_alta_demais_sai_cortada_com_aviso(capsys):
    chrome = ChromeComLimite(limite=12000, altura_do_documento=90000)

    png = conferencia.capturar(chrome, 390, 90000, "contasvalidacao_390.png")

    assert png
    assert all("clip" in p for p in chrome.pedidos)
    altura = chrome.pedidos[-1]["clip"]["height"]
    assert altura <= 12000 and chrome.pedidos[-1]["clip"]["width"] == 390
    aviso = capsys.readouterr().out
    assert "contasvalidacao_390.png" in aviso and f"primeiros {altura} px" in aviso


def test_pagina_que_cabe_sai_inteira_sem_aviso(capsys):
    chrome = ChromeComLimite(limite=16000, altura_do_documento=5200)

    conferencia.capturar(chrome, 1440, 5200, "pops_1440.png")

    assert [p["clip"]["height"] for p in chrome.pedidos] == [5200]
    assert capsys.readouterr().out == ""


def test_outro_erro_do_chrome_nao_vira_foto_cortada():
    def quebrado(metodo, params, espera=30):
        raise RuntimeError("Page.captureScreenshot: Target closed")

    with pytest.raises(RuntimeError, match="Target closed"):
        conferencia.capturar(quebrado, 390, 30000, "x_390.png")


# ------------------------------- #2472: a trava e a troca, a mesma régua


def _setores() -> conferencia.Ficticio:
    """A lista de setores do registro rápido do NSP: o nome passa pela troca."""
    ficticio = conferencia.Ficticio()
    ficticio.trocar({"setores": [{"id": "1", "nome": "NSP"}, {"id": "2", "nome": "UTI"}]})
    return ficticio


@pytest.mark.parametrize(
    "texto",
    ["Transparência e inspeção", "Diretoria Executiva", "Discutir na reunião", "Transporte"],
)
def test_valor_curto_dentro_de_outra_palavra_nao_descarta_a_foto(texto):
    # "nsp" está dentro de "Transparência" e "uti" dentro de "Executiva": não é
    # o setor na tela, e a troca na tela, que só troca palavra inteira, deixa como está.
    ficticio = _setores()

    assert ficticio.na_tela(texto) == texto
    assert conferencia.vazamentos(texto, ficticio) == 0


@pytest.mark.parametrize("texto", ["Setor: UTI", "NSP", "Encaminhado ao NSP.", "(UTI)"])
def test_valor_curto_como_palavra_inteira_continua_descartando(texto):
    ficticio = _setores()

    assert conferencia.vazamentos(texto, ficticio) == 1
    assert conferencia.vazamentos(ficticio.na_tela(texto), ficticio) == 0


def test_texto_com_espaco_diferente_a_troca_tira_e_a_trava_acusa():
    ficticio = conferencia.Ficticio()
    ficticio.trocar({"descricao": "Paciente  caiu\nao levantar"})
    tela = "Paciente caiu ao levantar"

    assert conferencia.vazamentos(tela, ficticio) == 1
    assert conferencia.vazamentos(ficticio.na_tela(tela), ficticio) == 0


def test_texto_longo_cortado_na_tela_continua_descartando():
    ficticio = conferencia.Ficticio()
    relato = "A acompanhante avisou a enfermagem tarde demais naquela noite de plantão"
    ficticio.trocar({"relato": relato})

    assert conferencia.vazamentos(f"{relato[:46]}…", ficticio) == 1


def test_palavra_do_texto_inventado_nao_e_valor_original():
    # O valor real "Geral" e a palavra "geral" que a troca põe no texto inventado.
    ficticio = conferencia.Ficticio()
    trocada = ficticio.trocar({"grupo": "Geral", "titulo": "Reunião de equipe"})

    assert trocada["grupo"] != "Geral"
    assert "geral" not in {o.casefold() for o in ficticio.originais()}
    assert conferencia.vazamentos(f"Exemplo geral\n{trocada['titulo']}", ficticio) == 0


@pytest.mark.parametrize(
    ("url", "campo"),
    [
        ("http://localhost:3101/api/participantes/setores", "setores"),
        ("http://localhost:3101/api/participantes/setores?ativos=1", "setores"),
        ("http://localhost:3101/api/casos/123/nomes/", "nomes"),
        ("http://localhost:3101/api/casos/0b9f6a52-1c2d-4e5f-8a9b-0c1d2e3f4a5b", "casos"),
        ("http://localhost:3101/", ""),
    ],
)
def test_resposta_sem_chave_leva_o_nome_do_ultimo_pedaco_do_caminho(url, campo):
    assert conferencia.campo_da_url(url) == campo


def test_setor_guardado_no_grafico_e_na_lista_sem_chave_nao_descarta_a_foto():
    # O gráfico do início mostra o setor como rótulo (campo `setor`), e a mesma
    # lista chega solta, sem chave, de /api/participantes/setores (#2472).
    setor = "Central de Material e Esterilização"
    ficticio = conferencia.Ficticio()
    ficticio.trocar([{"setor": setor, "total": 3}])
    url = "http://localhost:3101/api/participantes/setores"
    lista = ficticio.trocar([setor, "Comissão de Ética"], conferencia.campo_da_url(url))

    assert lista[0] == setor
    assert conferencia.vazamentos(f"Reuniões por setor\n{setor}\n3", ficticio) == 0


class CdpComResposta:
    """O Chrome devolvendo uma resposta da API do app, para a aba trocar."""

    def __init__(self, corpo):
        self.corpo = corpo
        self.entregue = None

    def enviar(self, metodo, params=None, sessao=None, espera=30):
        if metodo == "Fetch.getResponseBody":
            return {"body": json.dumps(self.corpo), "base64Encoded": False}
        if metodo == "Fetch.fulfillRequest":
            self.entregue = json.loads(base64.b64decode(params["body"]).decode("utf-8"))
        return {}


def test_a_aba_da_a_lista_sem_chave_o_nome_do_caminho():
    setor = "Central de Material e Esterilização"
    cdp = CdpComResposta([setor])
    aba = conferencia._Aba(cdp, "s", conferencia.Ficticio(), "http://localhost:3101")
    aba._pausado({
        "requestId": "1", "resourceType": "Fetch", "responseStatusCode": 200,
        "request": {"url": "http://localhost:3101/api/participantes/setores", "method": "GET"},
        "responseHeaders": [{"name": "Content-Type", "value": "application/json"}],
    })

    assert cdp.entregue == [setor]


@pytest.mark.parametrize(
    ("pedida", "aberta", "desvio"),
    [
        ("http://localhost:3101/pops", "http://localhost:3101/dashboard", "/dashboard"),
        ("http://localhost:3101/pops", "http://localhost:3101/login?next=%2Fpops", "/login"),
        ("http://localhost:3101/pops", "http://localhost:3101/pops", ""),
        ("http://localhost:3101/pops", "http://localhost:3101/pops/?aba=1#topo", ""),
    ],
)
def test_tela_que_o_app_desvia_para_outra_rota_e_reconhecida(pedida, aberta, desvio):
    assert conferencia.desvio(pedida, aberta) == desvio


class CdpQueDesvia:
    """O Chrome com a guarda do app mandando a tela pedida para /dashboard."""

    def __init__(self):
        self.fotografou = False

    def esperar(self, segundos):
        pass

    def enviar(self, metodo, params=None, sessao=None, espera=30):
        if metodo == "Page.captureScreenshot":
            self.fotografou = True
            return {"data": ""}
        if metodo == "Runtime.evaluate":
            valores = {"location.href": "http://localhost:3101/dashboard",
                       "document.readyState": "complete"}
            return {"result": {"value": valores.get(params["expression"], 900)}}
        return {}


def test_tela_desviada_pela_guarda_do_app_nao_vira_foto_com_o_nome_dela():
    cdp = CdpQueDesvia()
    aba = conferencia._Aba(cdp, "s", conferencia.Ficticio(), "http://localhost:3101")
    aba.ultima_atividade -= 5

    with pytest.raises(RuntimeError, match="a tela foi para /dashboard"):
        aba.fotografar(conferencia.Foto("pops", 1440, "http://localhost:3101/pops"))
    assert not cdp.fotografou


def test_lista_sem_chave_de_caminho_sem_regra_continua_trocada_e_vigiada():
    ficticio = conferencia.Ficticio()
    url = "http://localhost:3101/api/conferencia/opcoes"
    lista = ficticio.trocar(["Maria Aparecida Souza"], conferencia.campo_da_url(url))

    assert lista[0] != "Maria Aparecida Souza"
    assert conferencia.vazamentos("Maria Aparecida Souza", ficticio) > 0


# ------------------------------------------- com a camada de dados fictícios
#
# Issue #2485: com NEXT_PUBLIC_DADOS_FICTICIOS=1 o app não fala com a API nem
# com o Supabase, e a ferramenta entra em cada tela pelo "Ver como", no acesso
# que a tela pede (o campo `acesso` da tabela).

ACESSOS_DO_APP = Path(__file__).resolve().parent.parent / (
    "hospital-reunioes/frontend/src/lib/dados-ficticios/acessos.ts"
)


def _acessos_do_ver_como() -> set[str]:
    codigo = ACESSOS_DO_APP.read_text(encoding="utf-8")
    lista = re.search(r"export const ACESSOS = \[(.*?)\] as const", codigo, re.S).group(1)
    return set(re.findall(r'"([a-z_]+)"', lista))


def test_as_telas_da_issue_dizem_o_acesso_do_ver_como():
    tabela = conferencia.carregar_tabela()
    acessos = _acessos_do_ver_como()
    assert "super_admin" in acessos and "nucleo_nsp" in acessos
    for tela in ("pops", "popsbiblioteca", "nspnotificacoes", "comite", "contasvalidacao"):
        assert tabela[tela].get("acesso") in acessos, tela
    # Todo acesso da tabela existe no "Ver como" do app.
    assert {t["acesso"] for t in tabela.values() if "acesso" in t} <= acessos


def test_com_dados_ficticios_cada_foto_entra_no_acesso_da_tela():
    tabela = {
        "pops": {"rota": "/pops", "acesso": "super_admin", "capturas": ["desktop/a.png", "celular/a.png"]},
        "comite": {"rota": "/comite-de-conduta", "acesso": "membro_comite", "capturas": ["desktop/b.png"]},
        "inicio": {"rota": "/inicio", "capturas": ["desktop/c.png"]},
    }
    fotos, _ = conferencia.planejar(tabela, ["pops", "comite", "inicio"], {}, 3101, dados_ficticios=True)
    assert [(f.tela, f.largura, f.ver_como) for f in fotos] == [
        ("pops", 1440, "super_admin"),
        ("pops", 390, "super_admin"),
        ("comite", 1440, "membro_comite"),
        # Sem acesso na tabela, vale o padrão do app (o Super admin).
        ("inicio", 1440, None),
    ]

    fotos, _ = conferencia.planejar(
        tabela, ["comite"], {}, 3101, dados_ficticios=True, ver_como="presidente_comite"
    )
    assert [f.ver_como for f in fotos] == ["presidente_comite"]

    # Sem a camada, nada de "Ver como": vale o login de quem abriu a janela.
    fotos, _ = conferencia.planejar(tabela, ["pops"], {}, 3101)
    assert {f.ver_como for f in fotos} == {None}


class CdpQueAnota:
    """O Chrome anotando, em ordem, o que a aba mandou."""

    def __init__(self):
        self.ordem = []

    def esperar(self, segundos):
        pass

    def enviar(self, metodo, params=None, sessao=None, espera=30):
        self.ordem.append((metodo, params))
        if metodo == "Page.captureScreenshot":
            return {"data": ""}
        if metodo == "Runtime.evaluate":
            valores = {
                "location.href": "http://localhost:3101/pops",
                "document.readyState": "complete",
                conferencia.ALTURA_DA_PAGINA: 900,
                conferencia.TEXTOS_DESENHADOS: [],
            }
            return {"result": {"value": valores.get(params["expression"], "")}}
        return {}


def test_a_aba_grava_o_ver_como_antes_de_abrir_a_tela():
    cdp = CdpQueAnota()
    aba = conferencia._Aba(cdp, "s", conferencia.Ficticio(), "http://localhost:3101")
    aba.ultima_atividade -= 5

    aba.fotografar(conferencia.Foto("pops", 1440, "http://localhost:3101/pops", ver_como="nucleo_nsp"))

    metodos = [m for m, _ in cdp.ordem]
    cookie = metodos.index("Network.setCookie")
    assert cookie < metodos.index("Page.navigate")
    assert cdp.ordem[cookie][1] == {
        "name": "hr_ver_como", "value": "nucleo_nsp", "url": "http://localhost:3101"}


def test_sem_ver_como_a_aba_nao_mexe_no_cookie():
    cdp = CdpQueAnota()
    aba = conferencia._Aba(cdp, "s", conferencia.Ficticio(), "http://localhost:3101")
    aba.ultima_atividade -= 5

    aba.fotografar(conferencia.Foto("pops", 1440, "http://localhost:3101/pops"))

    assert "Network.setCookie" not in [m for m, _ in cdp.ordem]
