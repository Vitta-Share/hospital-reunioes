"""O Kit de conhecimento do Assistente de Tecnologia (ADR 0056, decisao 2).

Este arquivo cuida do KIT: os nove `.md` de `app/conhecimento/`, o que pode e o
que nao pode estar escrito neles, e a prova de que os nove chegam ao prompt do
Assistente do app. O teste da ROTA (gate, tetos, normalizacao do rascunho, cerca) vive em
`test_assistente_tecnologia.py`.

Os dois ficam separados de proposito: o kit e um documento curado por gente e
muda por outro motivo que o codigo da rota, entao quem edita um texto do kit
sabe onde esta o teste que ele precisa ler.

A sanidade aqui e PURA no que da: o texto de cada arquivo lido do disco. So o
ultimo teste sobe a rota, porque "os nove chegam ao prompt" e uma afirmacao
sobre o prompt, nao sobre os arquivos.
"""

from __future__ import annotations

import os
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


from app.limiter import limiter  # noqa: E402
from app.services.conhecimento import CONHECIMENTO_DIR, carregar_kit  # noqa: E402

MIGRATIONS_DIR = Path(__file__).parent.parent.parent / "supabase" / "migrations"

# O arquivo do kit de cada Produto do seed. O mapa e escrito a mao, e nao
# derivado do nome por uma funcao de slug, porque "Integração Ana x MV" vira
# `integracao-ana-mv.md` (o "x" nao entra) e uma funcao que acertasse esse caso
# estaria escrita para ele.
ARQUIVO_POR_PRODUTO = {
    "Ana": "ana.md",
    "Integração Ana x MV": "integracao-ana-mv.md",
    "Reuniões": "reunioes.md",
    "Ouvidoria": "ouvidoria.md",
    "POPs": "pops.md",
    "Site": "site.md",
    "Infra": "infra.md",
    "Central de Comando": "central-de-comando.md",
    "Contas médicas": "contas-medicas.md",
    "Segurança do Paciente": "seguranca-do-paciente.md",
    "Canal de Conduta": "canal-de-conduta.md",
}

# O arquivo que sobra nao e de Produto nenhum: e o da propria aba.
ARQUIVO_DA_ABA = "tecnologia.md"

ARQUIVOS_DO_KIT = (ARQUIVO_DA_ABA, *sorted(ARQUIVO_POR_PRODUTO.values()))


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    """O slowapi conta por PROCESSO e o TestClient sempre chega do mesmo
    endereco: sem o reset, o teto vazado de outro arquivo cai aqui."""
    limiter._storage.reset()
    yield
    limiter._storage.reset()


def _texto(nome: str) -> str:
    return (CONHECIMENTO_DIR / nome).read_text(encoding="utf-8")


# ═══════════════════════════════════════════════════════════════════════════
# 1. Existe um arquivo por Produto do seed
# ═══════════════════════════════════════════════════════════════════════════


def _produtos_do_seed() -> list[str]:
    """Os Produtos como o banco nasce, lidos da migration, nao decorados aqui.

    E o que faz este arquivo reprovar quando alguem acrescenta um Produto ao
    seed e esquece o texto dele: um `SETE_PRODUTOS` escrito a mao passaria
    verde sem nunca ter olhado para o seed.
    """
    sql = "\n".join(caminho.read_text(encoding="utf-8") for caminho in sorted(MIGRATIONS_DIR.glob("*.sql")))
    blocos = re.findall(
        r"INSERT INTO tecnologia_produtos\s*\([^)]*\)\s*VALUES(.*?);",
        sql,
        flags=re.DOTALL | re.IGNORECASE,
    )
    return [nome for bloco in blocos for nome in re.findall(r"\(\s*'([^']+)'", bloco)]


class TestUmArquivoPorProduto:
    def test_a_migration_de_fato_semeia_produtos(self):
        """Piso de sanidade do proprio detector: se a regex parar de casar, a
        lista volta vazia e TODO teste parametrizado por ela some em silencio,
        verde, sem ter olhado para nada."""
        assert len(_produtos_do_seed()) == 11

    def test_o_mapa_cobre_exatamente_o_seed(self):
        """Mutante: acrescentar um Produto ao seed sem escrever o texto dele."""
        assert sorted(ARQUIVO_POR_PRODUTO) == sorted(_produtos_do_seed())

    @pytest.mark.parametrize("produto", sorted(ARQUIVO_POR_PRODUTO))
    def test_o_produto_tem_arquivo_no_kit(self, produto):
        """Mutante: apagar um dos oito `.md` de Produto."""
        assert (CONHECIMENTO_DIR / ARQUIVO_POR_PRODUTO[produto]).is_file()

    @pytest.mark.parametrize("produto", sorted(ARQUIVO_POR_PRODUTO))
    def test_o_arquivo_abre_com_o_nome_do_produto(self, produto):
        """O titulo e o nome do Produto como o hospital o ve na tela, e nao o
        nome do arquivo: e por ele que o assistente diz de onde tirou."""
        assert _texto(ARQUIVO_POR_PRODUTO[produto]).splitlines()[0] == f"# {produto}"

    def test_a_pasta_nao_tem_arquivo_fora_do_kit(self):
        """A pasta nao e lugar de README nem de nota para quem programa: TODO
        `.md` la dentro vai inteiro para o prompt e seria citado ao diretor."""
        assert sorted(caminho.name for caminho in CONHECIMENTO_DIR.glob("*.md")) == sorted(ARQUIVOS_DO_KIT)


# ═══════════════════════════════════════════════════════════════════════════
# 2. O que nao pode estar escrito num texto do kit
# ═══════════════════════════════════════════════════════════════════════════

# As labels de processo do repositorio. Nenhuma delas tem o que fazer num texto
# escrito para o diretor (ADR 0054, decisao 9).
LABELS_DO_REPO = (
    "needs-triage",
    "needs-info",
    "ready-for-agent",
    "ready-for-human",
    "wontfix",
    "in-progress",
    "blocked",
    "revisor-comentou",
)

NUMERO_DE_ISSUE = re.compile(r"#\d")

# Um caminho de rota: duas pastas que comecam com letra. A exigencia de letra e
# o que separa `/admin/tecnologia` de uma data como 15/09/2026.
ROTA_DA_API = re.compile(r"/[a-z][a-z0-9-]*/[a-z][a-z0-9-]*")

NOME_DE_ARQUIVO_DO_CODIGO = re.compile(r"\b[\w-]+\.(?:py|tsx?|sql|md|ya?ml|json|css|sh)\b")

# Numero minimo de caracteres para um texto contar como escrito. Nao e uma
# medida de qualidade: e o piso que separa um arquivo de verdade de um arquivo
# que alguem criou vazio, ou com o titulo e mais nada, so para o teste do item
# 1 ficar verde.
PISO_DE_TAMANHO = 800


def _tabelas_do_banco() -> list[str]:
    """Os nomes de tabela que este teste sabe procurar num texto de gente.

    So as tabelas com `_` no nome. As de palavra unica (`pendencias`,
    `participantes`, `setores`, `pops`) sao palavras correntes em portugues, e
    procura-las aqui reprovaria a frase certa, nao o vocabulario errado. O
    detector reconhece o que e inconfundivelmente identificador de banco, e o
    que ele nao pega e a revisao humana que pega.
    """
    sql = "\n".join(caminho.read_text(encoding="utf-8") for caminho in sorted(MIGRATIONS_DIR.glob("*.sql")))
    nomes = re.findall(r"CREATE TABLE(?:\s+IF NOT EXISTS)?\s+(?:public\.)?([a-zA-Z_][a-zA-Z0-9_]*)", sql)
    return sorted({nome.lower() for nome in nomes if "_" in nome})


@pytest.mark.parametrize("arquivo", ARQUIVOS_DO_KIT)
class TestSanidadeDoTexto:
    def test_tem_texto_de_verdade(self, arquivo):
        """Mutante: esvaziar um dos arquivos."""
        assert len(_texto(arquivo).strip()) >= PISO_DE_TAMANHO

    def test_abre_com_um_titulo(self, arquivo):
        assert _texto(arquivo).lstrip().startswith("# ")

    def test_e_escrito_em_secoes_com_titulos(self, arquivo):
        """O assistente cita a secao de onde tirou a resposta ("esta no texto
        da Ouvidoria, em Encerramento"): sem titulo de secao ele nao tem o que
        citar."""
        secoes = [linha for linha in _texto(arquivo).splitlines() if linha.startswith("## ")]
        assert len(secoes) >= 3

    def test_sem_numero_de_issue(self, arquivo):
        """Mutante: escrever `#123` no meio de uma frase."""
        assert NUMERO_DE_ISSUE.search(_texto(arquivo)) is None

    @pytest.mark.parametrize("label", LABELS_DO_REPO)
    def test_sem_label_do_repositorio(self, arquivo, label):
        assert label not in _texto(arquivo)

    def test_sem_travessao_nem_meia_risca(self, arquivo):
        """Mutante: trocar uma virgula por travessao."""
        texto = _texto(arquivo)
        assert chr(0x2014) not in texto
        assert chr(0x2013) not in texto

    def test_sem_nome_de_tabela_do_banco(self, arquivo):
        texto = _texto(arquivo).lower()
        assert [tabela for tabela in _tabelas_do_banco() if tabela in texto] == []

    def test_sem_rota_da_api(self, arquivo):
        assert ROTA_DA_API.search(_texto(arquivo)) is None

    def test_sem_nome_de_arquivo_do_codigo(self, arquivo):
        assert NOME_DE_ARQUIVO_DO_CODIGO.search(_texto(arquivo)) is None


class TestOsDetectoresMordem:
    """O detector tambem e codigo, e um teste de ausencia passa verde quando a
    expressao regular para de casar. Aqui cada um deles ve uma frase que ele
    TEM que reprovar."""

    def test_numero_de_issue(self):
        assert NUMERO_DE_ISSUE.search("resolvido na #123 da semana passada") is not None

    def test_rota_da_api(self):
        assert ROTA_DA_API.search("chame /admin/tecnologia para isso") is not None

    def test_data_nao_e_rota(self):
        assert ROTA_DA_API.search("a mudança entrou em 15/09/2026") is None

    def test_nome_de_arquivo_do_codigo(self):
        assert NOME_DE_ARQUIVO_DO_CODIGO.search("o cálculo mora em conhecimento.py") is not None

    def test_tabela_do_banco(self):
        assert "tecnologia_demandas" in _tabelas_do_banco()


# ═══════════════════════════════════════════════════════════════════════════
# 3. Os nove arquivos chegam ao prompt do Assistente do app
# ═══════════════════════════════════════════════════════════════════════════


# O cabecalho com que o Assistente do app abre o kit no material do prompt.
CABECALHO_DO_KIT = "# Kit de conhecimento"


def _prompt_de_um_turno(monkeypatch) -> str:
    """O `system` que a rota do Assistente do app manda para a Anthropic num
    turno, a unica chamada do app que leva o kit desde que o Envio aos
    desenvolvedores saiu da ponte (issue #2281). Ate a issue #2308 este teste
    lia o prompt do Envio.

    A rota roda de verdade, sem pagina do Manual, e o cliente da Anthropic e o
    `ClienteFalso`, que guarda o que sairia. O kit e lido do disco pelo
    backend (`carregar_kit`, dentro da rota), e nao passado pelo teste.
    """
    from anthropic_apoio import ClienteFalso
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from app.dependencies import get_current_user
    from app.routers import assistente_do_app as assistente_router
    from app.services import assistente_do_app

    falso = ClienteFalso("Resposta do assistente.")
    monkeypatch.setattr(assistente_do_app, "_cliente", lambda: falso)
    app = FastAPI()
    app.state.limiter = limiter
    app.include_router(assistente_router.router, prefix="/api")

    async def _usuario() -> dict:
        return {"id": "auth-P23080", "email": "p23080@exemplo.test", "metadata": {}}

    app.dependency_overrides[get_current_user] = _usuario
    resposta = TestClient(app).post(
        "/api/assistente-do-app/conversa",
        json={"mensagens": [{"role": "user", "content": "Como eu abro um card?"}], "paginas_do_manual": []},
    )
    assert resposta.status_code == 200
    [chamada] = falso.chamadas
    return "\n".join(bloco["text"] for bloco in chamada["system"])


def _secoes_do_kit(prompt: str) -> dict[str, str]:
    """O prompt fatiado pelos cabecalhos que o carregador escreve, so do
    cabecalho do kit em diante.

    O corte no cabecalho do kit nao e detalhe: antes dele vem o Manual, e uma
    pagina que tivesse uma linha `# site.md` viraria secao do kit aqui. Prompt
    sem o cabecalho volta sem secao nenhuma, e o teste reprova com o arquivo
    que faltou, em vez de medir o prompt inteiro.
    """
    _, cabecalho_do_kit, kit = prompt.partition(CABECALHO_DO_KIT)
    if not cabecalho_do_kit:
        return {}
    secoes: dict[str, str] = {}
    atual: str | None = None
    for linha in kit.splitlines():
        cabecalho = re.fullmatch(r"# ([a-z0-9-]+\.md)", linha)
        if cabecalho:
            atual = cabecalho.group(1)
            secoes[atual] = ""
        elif atual is not None:
            secoes[atual] += linha + "\n"
    return secoes


class TestNoveArquivosNoPrompt:
    @pytest.fixture
    def secoes(self, monkeypatch) -> dict[str, str]:
        return _secoes_do_kit(_prompt_de_um_turno(monkeypatch))

    def test_o_carregador_ve_os_nove_arquivos(self):
        """Mutante: apagar um `.md` da pasta."""
        assert sorted(_secoes_do_kit(f"{CABECALHO_DO_KIT}\n\n{carregar_kit()}")) == sorted(ARQUIVOS_DO_KIT)

    @pytest.mark.parametrize("arquivo", ARQUIVOS_DO_KIT)
    def test_o_arquivo_chega_ao_prompt_com_o_cabecalho_e_com_o_texto(self, secoes, arquivo):
        """O cabecalho sozinho nao prova nada: um arquivo esvaziado entregaria
        os nove cabecalhos e zero material. A asserção e sobre o que veio
        DEPOIS do cabecalho.

        E nao ha vacuo de fixture aqui: o prompt e montado pelo backend a
        partir do disco dentro do turno, nao passado pelo teste."""
        assert arquivo in secoes
        assert len(secoes[arquivo].strip()) >= PISO_DE_TAMANHO

    def test_o_fatiador_comeca_no_cabecalho_do_kit(self):
        """Mutante no proprio detector: tirar o corte faz uma linha `# site.md`
        de uma pagina do Manual, que vem antes do kit, virar secao do kit, e o
        arquivo que sumiu do kit passa aqui pelo texto do Manual."""
        prompt = "\n".join(
            [
                "## Manual: Tecnologia",
                "# site.md",
                "texto da pagina do Manual",
                CABECALHO_DO_KIT,
                "",
                "# tecnologia.md",
                "material do arquivo",
            ]
        )
        assert sorted(_secoes_do_kit(prompt)) == ["tecnologia.md"]

    def test_o_fatiador_sem_o_cabecalho_do_kit_nao_devolve_secao(self):
        """Mutante no proprio detector: um prompt que perdeu o cabecalho do kit
        nao pode ser fatiado inteiro, senao o teste mede o prompt todo."""
        assert _secoes_do_kit("# site.md\numa linha\n") == {}

    def test_o_fatiador_nao_inventa_secao(self):
        """Mutante no proprio detector: se `_secoes_do_kit` casasse qualquer
        linha, o teste acima passaria com o prompt errado."""
        assert _secoes_do_kit(f"{CABECALHO_DO_KIT}\n# titulo de gente\ntexto\n") == {}


# ═══════════════════════════════════════════════════════════════════════════
# 4. O texto da aba conta a aba como ela esta hoje (PRD #1056)
# ═══════════════════════════════════════════════════════════════════════════
#
# O assistente responde do kit e cita a secao. Se o texto da aba descreve a
# tela de antes (cinco colunas, "Minha vez", sem anexo), ele responde certo
# sobre uma tela que nao existe mais. As palavras procuradas aqui sao as da
# TELA (rotulos do frontend), nao as do glossario: e com elas que o diretor
# pergunta.


def _secao(texto: str, titulo: str) -> str:
    """O corpo da secao `## titulo`, ate a proxima secao de mesmo nivel.

    Devolve vazio quando a secao nao existe: a asserção de conteudo reprova
    com o termo que faltou, em vez de um KeyError sem contexto.
    """
    corpo: list[str] = []
    dentro = False
    for linha in texto.splitlines():
        if linha.startswith("## "):
            dentro = linha[3:].strip() == titulo
            continue
        if dentro:
            corpo.append(linha)
    return "\n".join(corpo)


# O que saiu da aba com a ADR 0077 (issue #1386), com as palavras da TELA de
# antes: e com elas que o diretor pergunta, e um kit que ainda as cita faz o
# Assistente descrever uma tela que nao existe mais.
APOSENTADOS_DA_ABA = (
    # "Quadro" voltou com a ADR 0090 (issue #1642), redefinido: colunas pela
    # Etapa, lida do GitHub, sem arrastar card nem Prioridade.
    "Painel",
    "engrenagem",
    "formulário",
    "Nova Demanda",
    "Criar Demanda",
    "Copiar para IA",
    "Levar para desenvolvimento",
    "Minha vez",
    "Histórico",
    # "Concluir" voltou com a ADR 0110 (issue #2176): o botao do cartao do
    # Passo a passo da Vitta, e nao o da Demanda de antes.
    "Cancelar",
    "Mover",
    "raia",
    # "Responsável" voltou com a ADR 0083 (issue #1533): o diretor escolhe
    # quem cuida do card em "Quem cuida disto?".
    "rioridade",
    # A menção voltou com a ADR 0083 (issue #1537), dentro da Conversa da
    # Demanda, que fica só no app, e o e-mail voltou com ela (issue #1538).
    "arroba",
    "Tipos",
    "Aguardando",
    "dono",
    "card aberto",
    "Planejar com a IA",
)


class TestOTextoDaAbaContaATelaDeHoje:
    @pytest.fixture
    def texto(self) -> str:
        return _texto(ARQUIVO_DA_ABA)

    @pytest.mark.parametrize("aposentado", APOSENTADOS_DA_ABA)
    def test_o_texto_da_aba_nao_cita_o_que_saiu(self, texto, aposentado):
        """Criterio 4 da issue #1386: o Quadro, o Painel, os Produtos, o
        formulario, a Conversa do card, as mencoes e o e-mail da aba sairam do
        codigo, e o texto que o Assistente le tambem nao os cita."""
        assert aposentado not in texto

    def test_o_detector_morde_a_tela_de_antes(self):
        """O detector tambem e codigo: o texto de antes desta fatia, com o
        Painel, tem que reprovar nele."""
        antes = "A aba tem o **Quadro**, o **Painel** e a Conversa do card aberto, por arroba."
        assert [termo for termo in APOSENTADOS_DA_ABA if termo in antes] == [
            "Painel",
            "arroba",
            "card aberto",
        ]

    def test_os_anexos_dizem_a_porta_o_limite_e_o_apagamento(self, texto):
        anexos = _secao(texto, "Os anexos da Demanda")
        # Desde a issue #2279 o print entra pelo botão de anexo do robozinho.
        for termo in ("botão de anexo", "até 10", "apagad"):
            assert termo in anexos, termo

    def test_os_anexos_dizem_o_prazo_depois_de_em_producao(self, texto):
        """Issue #1382: o print sai 30 dias depois de Em produção, e logo
        quando a entrega fica Não será feita. É o que o diretor pergunta."""
        anexos = _secao(texto, "Os anexos da Demanda")
        for termo in ("30 dias depois", "**Em produção**", "**Não será feita**"):
            assert termo in anexos, termo
        decidido = _secao(texto, "O que já foi decidido")
        assert "30 dias depois de Em produção" in decidido

    def test_o_quadro_diz_como_ver_as_que_nao_serao_feitas_e_onde_esta_o_historico(self, texto):
        """Issue #1644 (ADR 0090, decisões 2 e 8): o diretor pergunta ao
        Assistente onde foram parar os pedidos que não serão feitos e as
        entregas antigas, e a resposta tem que estar no kit."""
        abertura = texto.split("\n## ", 1)[0]
        for termo in (
            "**Mostrar as que não serão feitas**",
            "coluna Não será feita",
            "**Ver todos nas Entregas**",
            "abre a aba Entregas, que guarda o histórico inteiro",
        ):
            assert termo in abertura, termo
        decidido = _secao(texto, "O que já foi decidido")
        assert "o histórico completo das entregas fica na aba Entregas" in decidido
        assert "não serão feitos aparecem só com o interruptor" in decidido

    def test_a_etapa_tem_as_sete_e_nunca_se_digita(self, texto):
        etapa = _secao(texto, "A Etapa")
        for termo in (
            "**Registrada**",
            "**Em análise**",
            "**Planejada**",
            "**Em desenvolvimento**",
            "**Entregue**",
            "**Em produção**",
            "**Não será feita**",
            "nunca é digitada",
        ):
            assert termo in etapa, termo

    def test_o_link_do_pedido_volta_a_ele_depois_do_login(self, texto):
        """Issue #1587: o link do pedido aberto num celular sem sessao passa
        pelo login e cai no pedido, e o diretor pergunta isso ao Assistente."""
        assert "depois do login, a tela abre no pedido do link" in _secao(texto, "Quem vê")
        assert "volta para ele depois do login" in _secao(texto, "O que já foi decidido")

    def test_o_copiar_link_diz_o_que_copia_e_o_que_fazer_se_nao_copiar(self, texto):
        """Issue #1588: o diretor pergunta ao Assistente como mandar um pedido
        para a Vitta, e a resposta tem que estar no kit."""
        demanda = _secao(texto, "O que é uma Demanda")
        for termo in (
            "**Copiar link**",
            '"Demanda 42: Levar o selo ao card"',
            "o link que abre aquele pedido",
            '"Link copiado"',
            "para você copiar à mão",
        ):
            assert termo in demanda, termo
        assert "Copiar link" in _secao(texto, "O que já foi decidido")

    def test_os_pedidos_ao_hospital_voltaram_para_o_whatsapp(self, texto):
        """ADR 0077, decisao 3: a aba e so de um sentido, o diretor relata."""
        assert "WhatsApp" in _secao(texto, "O que é uma Demanda")

    def test_o_planejamento_ja_esta_no_aplicativo(self, texto):
        """PRD #1344 entregue: a marca "ainda nao esta no aplicativo" das ondas
        anteriores sai do texto do planejamento e do "O que ja foi decidido"."""
        assert "ainda não está no aplicativo" not in _secao(texto, "O Planejamento da Demanda")
        decidido = _secao(texto, "O que já foi decidido")
        for item in decidido.splitlines():
            if "planejamento" in item:
                assert "ainda não está no aplicativo" not in item, item

    def test_o_texto_nao_manda_para_o_manual_que_saiu_do_ar(self, texto):
        """ADR 0078. O Manual do usuario saiu da plataforma: o assistente nao
        pode mandar o diretor para um endereco que nao existe mais."""
        assert "vercel.app" not in texto
        assert "Manual do usuário" not in texto

    def test_o_texto_diz_que_o_manual_existe_onde_fica_e_o_que_tem(self, texto):
        """Issue #1718, ADR 0094. O manual voltou, dentro do aplicativo: o
        assistente sabe que ele existe, onde se abre e o que tem em cada aba.

        Mutante: apagar a secao, ou trocar o lugar do item."""
        manual = _secao(texto, "O manual")
        assert "**Manual**" in manual
        assert "canto inferior esquerdo" in manual
        assert "**Aplicativo do Hospital**" in manual
        assert "**Ana**" in manual
        assert "só as páginas das partes do aplicativo que ela já usa" in manual
        assert "Super admin" in manual
        decidido = [d for d in _secao(texto, "O que já foi decidido").splitlines() if "manual" in d]
        assert len(decidido) == 1, decidido

    @pytest.mark.parametrize("aposentado", ["Minha vez", "cinco colunas"])
    def test_sem_o_nome_da_tela_de_antes(self, texto, aposentado):
        assert aposentado not in texto


class TestOFatiadorDeSecao:
    """O detector acima: um `_secao` que devolvesse o texto inteiro deixaria
    toda asserção de conteudo verde lendo a secao vizinha."""

    def test_para_na_secao_seguinte(self):
        texto = "# Aba\n\n## O Quadro\nraias\n\n## O Painel\nnumeros\n"
        assert "numeros" not in _secao(texto, "O Quadro")
        assert "raias" in _secao(texto, "O Quadro")

    def test_secao_que_nao_existe_e_vazia(self):
        assert _secao("# Aba\n\n## O Quadro\nraias\n", "O Painel") == ""


# ═══════════════════════════════════════════════════════════════════════════
# 5. "O que já foi decidido" em cada arquivo (ADR 0075, decisao 4)
# ═══════════════════════════════════════════════════════════════════════════
#
# A secao e com o que o Planejamento da Demanda desafia o pedido do diretor:
# quando o pedido esbarra numa regra da casa, o agente recusa ou redireciona e
# cita esta secao. Sem ela em algum arquivo, o agente nao tem o que citar sobre
# aquele modulo e volta a concordar com tudo.

SECAO_DECIDIDO = "O que já foi decidido"

# Piso de decisoes por arquivo. Nao mede qualidade: separa uma secao escrita de
# uma secao criada com uma linha so para o teste ficar verde.
PISO_DE_DECISOES = 3

# Uma decisao por item de lista, em UMA frase: fim de frase no meio do item
# (ponto, interrogacao ou exclamacao seguidos de espaco e maiuscula) e a segunda
# frase que a regra proibe.
SEGUNDA_FRASE = re.compile(r"[.!?]\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]")

# O vocabulario de quem programa, que o diretor nao fala: o registro de decisao
# (com ou sem o numero de quatro digitos), o documento de produto, a issue e o
# que acontece com o codigo. Palavra inteira e sem caixa: "issues" e "Deploy"
# tambem sao.
VOCABULARIO_DO_REPOSITORIO = re.compile(
    r"\b(?:ADRs?|PRDs?|issues?|labels?|pull requests?|commits?|merges?|deploys?)\b|(?<![\d-])\b0\d{3}\b",
    flags=re.IGNORECASE,
)


def _decisoes(arquivo: str) -> list[str]:
    """Os itens de lista da secao. Texto corrido fora da lista nao conta como
    decisao: o agente cita a decisao, e a decisao e o item."""
    corpo = _secao(_texto(arquivo), SECAO_DECIDIDO)
    return [linha[2:].strip() for linha in corpo.splitlines() if linha.startswith("- ")]


@pytest.mark.parametrize("arquivo", ARQUIVOS_DO_KIT)
class TestOQueJaFoiDecidido:
    def test_o_arquivo_tem_a_secao_com_decisoes(self, arquivo):
        """Mutante: apagar a secao de um dos dez arquivos."""
        assert len(_decisoes(arquivo)) >= PISO_DE_DECISOES

    def test_cada_decisao_e_uma_frase_so(self, arquivo):
        """Mutante: emendar duas decisoes no mesmo item."""
        for decisao in _decisoes(arquivo):
            assert decisao.endswith("."), decisao
            assert SEGUNDA_FRASE.search(decisao) is None, decisao

    def test_a_secao_nao_fala_a_lingua_do_repositorio(self, arquivo):
        """A secao nasce das decisoes registradas para quem programa, e por isso
        e onde o numero da decisao, a issue e a tabela mais tentam vazar.

        Mutante: escrever "(ADR 0037)" no fim de uma decisao.
        """
        secao = _secao(_texto(arquivo), SECAO_DECIDIDO)
        assert secao.strip()
        assert VOCABULARIO_DO_REPOSITORIO.search(secao) is None
        assert NUMERO_DE_ISSUE.search(secao) is None
        assert [label for label in LABELS_DO_REPO if label in secao] == []
        assert [tabela for tabela in _tabelas_do_banco() if tabela in secao.lower()] == []
        assert ROTA_DA_API.search(secao) is None
        assert NOME_DE_ARQUIVO_DO_CODIGO.search(secao) is None


# Os títulos dos PDFs saem em caixa alta (issue #1456): o diretor pergunta ao
# assistente por que a ata saiu "gritando", e a resposta tem que estar na seção
# que o agente cita. Um documento por arquivo do kit, cada um com a palavra que
# o diretor usa para ele.
DOCUMENTOS_EM_CAIXA_ALTA = {
    "reunioes.md": ("ata",),
    "pops.md": ("POP", "modelo do hospital"),
    "ouvidoria.md": ("relatório", "cartaz"),
}


@pytest.mark.parametrize("arquivo", sorted(DOCUMENTOS_EM_CAIXA_ALTA))
def test_o_kit_diz_que_os_titulos_dos_documentos_saem_em_caixa_alta(arquivo):
    """Mutante: apagar a decisão da caixa alta de um dos três arquivos."""
    decisoes = [d for d in _decisoes(arquivo) if "caixa alta" in d]
    assert len(decisoes) == 1, decisoes
    for termo in (*DOCUMENTOS_EM_CAIXA_ALTA[arquivo], "títulos", "PDF", "maiúscula e minúscula"):
        assert termo in decisoes[0], termo


class TestODetectorDeFrase:
    """O detector de frase tambem e codigo: cego, ele deixaria passar o item
    com duas decisoes emendadas."""

    def test_pega_a_segunda_frase(self):
        assert SEGUNDA_FRASE.search("O caso nasce sem tipo. Quem classifica é o ouvidor.") is not None

    def test_numero_com_virgula_e_protocolo_nao_sao_fim_de_frase(self):
        assert SEGUNDA_FRASE.search("O protocolo é 2026-0007 e custa R$ 1,50 por conta.") is None

    @pytest.mark.parametrize(
        "frase",
        ["o tipo decide o sigilo (ADR 0037)", "como na decisão 0054", "veio do PRD da Ouvidoria", "virou Issue"],
    )
    def test_o_vocabulario_do_repositorio_e_pego(self, frase):
        assert VOCABULARIO_DO_REPOSITORIO.search(frase) is not None

    def test_o_protocolo_nao_e_numero_de_decisao(self):
        """O protocolo da Ouvidoria tem quatro digitos com zero na frente, mas
        colado ao ano por hifen: e texto de gente, nao vocabulario do repo."""
        assert VOCABULARIO_DO_REPOSITORIO.search("no formato ano mais número, como 2026-0007") is None


# ═══════════════════════════════════════════════════════════════════════════
# 5. A regra da caixa alta no texto geral do aplicativo (issue #1454)
# ═══════════════════════════════════════════════════════════════════════════


class TestACaixaAltaNoTextoGeral:
    """O texto de Infra guarda as decisoes que valem para o aplicativo inteiro
    (o travessao esta la). A caixa alta das telas e uma delas: o diretor
    pergunta ao Assistente por que o nome da reuniao nao saiu em maiuscula, e a
    resposta tem que estar no que ele le."""

    @pytest.fixture
    def decisao(self) -> str:
        decisoes = _decisoes("infra.md")
        achadas = [d for d in decisoes if "caixa alta" in d]
        assert len(achadas) == 1, decisoes
        return achadas[0]

    @pytest.mark.parametrize(
        "termo",
        ["menu", "botão", "aba", "nome de campo", "cabeçalho de coluna", "etiqueta de situação"],
    )
    def test_diz_o_que_vai_para_caixa_alta(self, decisao, termo):
        assert termo in decisao

    @pytest.mark.parametrize("termo", ["frase", "texto longo", "o que a equipe digita", "nada é gravado em maiúscula"])
    def test_diz_o_que_fica_com_maiuscula_e_minuscula(self, decisao, termo):
        assert termo in decisao


# ═══════════════════════════════════════════════════════════════════════════
# 6. A Caixa alta no texto dos modulos (ADR 0080, issue #1455)
# ═══════════════════════════════════════════════════════════════════════════
#
# O diretor pergunta por que o titulo esta em maiuscula e o nome da operadora
# nao: o "O que ja foi decidido" de cada modulo diz a regra, para o Assistente
# responder sem contradizer a tela.


@pytest.mark.parametrize("arquivo", ["contas-medicas.md", "central-de-comando.md", ARQUIVO_DA_ABA])
def test_o_decidido_diz_que_a_caixa_alta_e_so_na_tela(arquivo):
    assert "caixa alta só na tela" in _secao(_texto(arquivo), SECAO_DECIDIDO)


def test_contas_medicas_diz_que_o_nome_e_o_codigo_ficam_como_estao():
    decidido = _secao(_texto("contas-medicas.md"), SECAO_DECIDIDO)
    for termo in ("aparecem como foram escritos", "códigos e siglas ficam como estão"):
        assert termo in decidido, termo


def test_seguranca_do_paciente_diz_o_que_ja_foi_decidido_sobre_o_acesso():
    """O Assistente responde do kit: a pergunta "por que o super admin não
    abre o Núcleo?" tem que achar a decisão escrita (issue #1765)."""
    decidido = _secao(_texto("seguranca-do-paciente.md"), SECAO_DECIDIDO)
    for termo in ("super admin", "Acesso pleno", "Termo de Adesão", "Em breve"):
        assert termo in decidido, termo


class TestDocumentosDoNucleoNoKit:
    """A tela Documentos do Núcleo (issue #1767): o Assistente responde "qual
    Regimento está valendo?" e "dá para apagar um documento?" pelo kit."""

    @pytest.fixture
    def texto(self) -> str:
        return _texto("seguranca-do-paciente.md")

    def test_no_ar_diz_que_os_documentos_tem_versoes_e_uma_vigente(self, texto):
        no_ar = _secao(texto, "O que já está no ar")
        for termo in ("Documentos", "versão vigente", "versões anteriores", "material", "de redação"):
            assert termo in no_ar, termo

    def test_decidido_diz_que_documento_nao_se_apaga(self, texto):
        decidido = _secao(texto, SECAO_DECIDIDO)
        assert "Nenhum documento do Núcleo é apagado" in decidido

    def test_documentos_saiu_do_que_ainda_nao_faz(self, texto):
        """Mutante: deixar a frase antiga, que dizia a tela de Documentos vazia."""
        ainda_nao = _secao(texto, "O que ele ainda não faz")
        assert "Documentos" not in ainda_nao
        assert "documentos com versões" not in ainda_nao


class TestTermoDeAdesaoNoKit:
    """O Termo de Adesão (issue #1768): o Assistente responde "o membro assinou
    e continua pendente, e agora?" e "por que o membro não vê as telas?"."""

    @pytest.fixture
    def texto(self) -> str:
        return _texto("seguranca-do-paciente.md")

    def test_no_ar_diz_que_o_cadastro_gera_e_manda_o_termo_com_o_regimento(self, texto):
        no_ar = _secao(texto, "O que já está no ar")
        for termo in ("ao cadastrar um membro", "Regimento vigente", "um signatário só", "fica Ativo sozinho"):
            assert termo in no_ar, termo

    def test_no_ar_diz_os_tres_botoes_da_presidencia_e_a_faixa(self, texto):
        no_ar = _secao(texto, "O que já está no ar")
        for termo in (
            "Reconsultar status da assinatura",
            "Reenviar o Termo",
            "Liberar sem assinatura",
            "justificativa",
            "Assine o Termo de Adesão para liberar este acesso",
        ):
            assert termo in no_ar, termo

    def test_o_cadastro_sem_termo_saiu_do_que_ainda_nao_faz(self, texto):
        """Mutante: deixar a frase antiga, que dizia que o cadastro não gera o Termo."""
        assert "o cadastro ainda não gera o Termo" not in _secao(texto, "O que ele ainda não faz")


class TestNovoTermoNoKit:
    """Os gatilhos do novo Termo (issue #1769): o Assistente responde "renovei
    o membro, ele precisa assinar de novo?" e "revisei o Regimento, quem
    assina?" pelo kit."""

    @pytest.fixture
    def texto(self) -> str:
        return _texto("seguranca-do-paciente.md")

    def test_no_ar_diz_os_tres_gatilhos_do_novo_termo(self, texto):
        no_ar = _secao(texto, "O que já está no ar")
        for termo in (
            "renovar a vigência ou mudar o papel",
            "revisão material do Regimento",
            "Ativo, A vencer e Em carência",
            "revisão só de redação não gera Termo",
            "continua no estado em que estava",
        ):
            assert termo in no_ar, termo

    def test_os_gatilhos_sairam_do_que_ainda_nao_faz(self, texto):
        """Mutante: deixar a frase antiga, que dizia que renovar não gera Termo novo."""
        ainda_nao = _secao(texto, "O que ele ainda não faz")
        assert "Termo novo" not in ainda_nao
        assert "publicar ainda não manda nada para assinatura nem gera Termo novo" not in texto

    def test_decidido_nao_promete_mais_o_que_ja_chegou(self, texto):
        decidido = _secao(texto, SECAO_DECIDIDO)
        assert "quando as entregas de assinatura chegarem" not in decidido
        assert "revisão material pede" in decidido


class TestAssinaturaDosDocumentosNoKit:
    """A assinatura dos documentos do Núcleo (issue #1771): o Assistente
    responde "quem assina o Regimento?" e "por que o Regimento novo ainda não
    vale?" pelo kit."""

    @pytest.fixture
    def texto(self) -> str:
        return _texto("seguranca-do-paciente.md")

    def test_no_ar_diz_quem_assina_cada_tipo_e_quando_vira_vigente(self, texto):
        no_ar = _secao(texto, "O que já está no ar")
        for termo in (
            "Enviar para assinatura",
            "O ato de designação é assinado pelo Responsável técnico",
            "o Regimento e o Plano, pelo Responsável técnico e pela Presidência",
            "só vira a vigente quando todos assinam",
            "a anterior continua valendo",
            "Baixar o arquivo assinado",
            "Reenviar para assinatura",
        ):
            assert termo in no_ar, termo

    def test_quem_assina_e_o_responsavel_tecnico_e_nao_a_diretoria_executiva(self, texto):
        """Issue #2250 (ADR 0112): o Assistente responde "quem assina o Ato?"
        com o Responsável técnico. Mutante: deixar a frase antiga, da
        Diretoria Executiva."""
        no_ar = _secao(texto, "O que já está no ar")
        for termo in (
            "Sem Responsável técnico marcado",
            "Não há Responsável técnico marcado no cadastro para assinar",
            "O Acesso pleno ao NSP não entra na assinatura",
            "Trocar o Responsável técnico não mexe no envio que já saiu",
        ):
            assert termo in no_ar, termo
        assert "Por enquanto a marca não muda quem assina" not in no_ar
        assert "assinado pela Diretoria Executiva" not in no_ar
        assert "sem Diretoria Executiva cadastrada" not in no_ar

    def test_a_assinatura_saiu_do_que_ainda_nao_faz(self, texto):
        """Mutante: deixar a frase antiga, que dizia que a assinatura chega depois."""
        assert "assinatura de um documento publicado" not in _secao(texto, "O que ele ainda não faz")
        assert "isso chega nas entregas de assinatura" not in _secao(texto, "O que já está no ar")


def test_reunioes_diz_quem_ve_cada_pendencia():
    """Issue #1863: o diretor pergunta ao Assistente por que alguém deixou de
    ver uma pendência da reunião de que participou, e a resposta (o vínculo)
    tem que estar no kit.

    Mutante: apagar a seção, ou deixar o participante vendo tudo."""
    texto = _texto("reunioes.md")
    quem_ve = _secao(texto, "Quem vê cada pendência")
    for termo in (
        "responsável",
        "facilitador",
        "Quem só participou de uma reunião não vê as pendências dos outros",
        "Quem administra o aplicativo vê todas",
        "Núcleo",
        "Claude da diretoria",
        "A Secretária não vê pendência nenhuma",
    ):
        assert termo in quem_ve, termo
    decididas = [d for d in _decisoes("reunioes.md") if "quem só participou" in d]
    assert len(decididas) == 1, decididas


class TestSetorDaReuniaoNoKit:
    """Issue #1861: o Assistente explica que toda reunião nova tem setor e onde
    se acerta o setor que falta nas antigas e nos responsáveis."""

    @pytest.fixture
    def texto(self) -> str:
        return _texto("reunioes.md")

    def test_diz_que_agendar_exige_setor_e_onde_se_acerta_o_que_falta(self, texto):
        setor = _secao(texto, "O setor da reunião")
        for termo in (
            "não deixa marcar a reunião sem ele",
            "a Secretária inclusive",
            "continuam valendo mesmo sem setor",
            "Acertos de setor",
            "responsáveis por pendência que estão sem setor",
            "o item sai da lista",
        ):
            assert termo in setor, termo
        assert "Toda reunião nova tem setor" in _secao(texto, "O que já foi decidido")


class TestItemNspDoMenuNoKit:
    """Issue #1918: o item do menu passou a se chamar NSP. O Assistente leva ao
    Produto certo a Demanda sobre o item NSP e explica onde fica cada tela, então
    o kit cita o item pelo nome novo e não pelo antigo."""

    @pytest.fixture
    def texto(self) -> str:
        return _texto("seguranca-do-paciente.md")

    def test_a_demanda_sobre_o_item_nsp_pertence_ao_produto(self, texto):
        """Mutante: devolver a frase de roteamento para o nome antigo."""
        assert "Toda Demanda sobre o item NSP do menu" in texto
        assert "item Segurança do Paciente do menu" not in texto

    def test_no_ar_diz_o_item_nsp_no_menu_lateral(self, texto):
        no_ar = _secao(texto, "O que já está no ar")
        for termo in (
            "o item **NSP** no menu lateral",
            "o nome por extenso, Núcleo de Segurança do Paciente, ao passar o mouse",
            "**Notificar incidente**, dentro do grupo NSP do menu",
            "**Notas do Comitê de Conduta**, dentro do grupo NSP do menu",
        ):
            assert termo in no_ar, termo
        assert "o item **Segurança do Paciente**" not in texto
        assert "grupo Segurança do Paciente do menu" not in texto
        assert "dentro de Segurança do Paciente" not in texto

    def test_quem_ve_diz_o_item_nsp_do_menu(self, texto):
        quem_ve = _secao(texto, "Quem vê")
        assert "O item NSP do menu aparece para todo usuário logado" in quem_ve
        assert "O item Segurança do Paciente aparece" not in texto

    def test_reunioes_diz_que_as_reunioes_do_nucleo_ficam_no_item_nsp(self):
        nucleo = _secao(_texto("reunioes.md"), "As reuniões do Núcleo de Segurança do Paciente")
        assert "(no menu, o item NSP)" in nucleo


class TestBarraDeBaixoDoCelularNoKit:
    """A barra de baixo do celular no visual novo (issue #2403): o diretor
    pergunta ao Assistente por que a barra mudou, ou por que o Admin saiu
    dela, e a resposta tem que estar no texto de Infra, que guarda as decisoes
    do aplicativo inteiro."""

    @pytest.fixture
    def decisao(self) -> str:
        achadas = [d for d in _decisoes("infra.md") if "barra de baixo" in d]
        assert len(achadas) == 1, achadas
        return achadas[0]

    @pytest.mark.parametrize(
        "termo",
        ["visual novo", "quatro destinos", "cargo", "Menu", "menu completo", "44 px", "a de antes"],
    )
    def test_diz_como_fica_a_barra(self, decisao, termo):
        assert termo in decisao


def test_infra_diz_o_menu_lateral_do_visual_novo():
    """O menu lateral do design system (issue #2401): o diretor pergunta ao
    Assistente por que o menu ficou azul e por que o clique no grupo trocou de
    tela, e a resposta tem que estar no que ele le.

    Mutante: apagar a decisao do menu lateral do texto de Infra.
    """
    decisoes = [d for d in _decisoes("infra.md") if "menu lateral" in d]
    assert len(decisoes) == 1, decisoes
    for termo in (
        "visual novo",
        "azul-escuro",
        "só o item da tela aberta fica branco",
        "o clique num grupo leva à primeira tela dele",
        "rola sozinho até o item da tela aberta",
        "tablet",
        "só com os ícones",
    ):
        assert termo in decisoes[0], termo


def test_reunioes_diz_o_calendario_no_visual_novo():
    """Reuniões e o Calendário no design system (issue #2413): o diretor
    pergunta ao Assistente o que quer dizer a cor de cada reunião no
    calendário, por que uma Reunião está em Precisam de você ou por que o selo
    ficou cinza, e a resposta tem que estar no texto de Reuniões.

    Mutante: apagar o paragrafo do calendario no visual novo.
    """
    calendario = _secao(_texto("reunioes.md"), "O calendário")
    paragrafos = [p for p in calendario.split("\n\n") if "visual novo" in p]
    assert len(paragrafos) == 1, paragrafos
    for termo in (
        "Mês, Semana e Lista",
        "Você conduz",
        "Você participa",
        "Ata parada",
        "Já aconteceu",
        "as horas",
        "No celular o calendário abre na Lista",
        "Filtros",
        "Precisam de você",
        "Próximas",
        "Já aconteceram",
        "Assinar a Ata",
        "Casar os nomes",
        "Validar a Ata",
        "Começar a Ata",
        "No computador abre no Mês",
        "Todas as Reuniões",
        "nível do prazo",
        "cinza",
        "não tem prazo",
        "fica como era antes",
    ):
        assert termo in paragrafos[0], termo


def test_reunioes_diz_o_dashboard_e_as_definicoes_no_visual_novo():
    """O Dashboard e as Definições de processo no design system (issue
    #2413): o diretor pergunta onde foi parar a pizza do painel ou o que é a
    porcentagem do ranking, e a resposta tem que estar no texto de Reuniões.

    Mutante: apagar o paragrafo do painel no visual novo.
    """
    painel = _secao(_texto("reunioes.md"), "O painel de Reuniões")
    paragrafos = [p for p in painel.split("\n\n") if "visual novo" in p]
    assert len(paragrafos) == 1, paragrafos
    for termo in ("Período", "pizza", "no prazo e as atrasadas", "conformidade de cada semana", "80%"):
        assert termo in paragrafos[0], termo
    definicoes = _secao(_texto("reunioes.md"), "As definições de processo do setor")
    assert "Novos em 30 dias" in definicoes


def test_infra_diz_o_admin_a_secretaria_e_o_perfil_do_visual_novo():
    """Admin, Secretaria e Perfil no design system (issue #2415): o diretor
    pergunta ao Assistente por que a tela de Usuarios mudou de nome, por que o
    tema sumiu de Configuracoes ou o que quer dizer a cor do selo, e a resposta
    tem que estar no texto de Infra.

    Mutante: apagar a decisao do Admin, da Secretaria e do Perfil do texto.
    """
    decisoes = [d for d in _decisoes("infra.md") if "Usuários e acessos" in d]
    assert len(decisoes) == 1, decisoes
    for termo in (
        "visual novo",
        "Admin, a Secretaria e o Perfil",
        "o menu e a tela dizem o mesmo nome",
        "seletor de tema",
        "um selo de situação",
        "cinza",
        "Filtros",
        "nada rola de lado",
        "continuam como antes",
    ):
        assert termo in decisoes[0], termo


def test_reunioes_diz_o_inicio_no_visual_novo():
    """O Início igual ao site de referência (issue #2405): o diretor pergunta
    ao Assistente onde foram parar os números de 90 dias, o que é o cartão de
    48 horas, onde está a tabela de quem responde a ele e o que a cor do selo
    quer dizer, e a resposta tem que estar no que ele lê.

    Mutante: apagar a decisão do Início no visual novo do texto de Reuniões.
    """
    decisoes = [d for d in _decisoes("reunioes.md") if "Início" in d and "visual novo" in d]
    assert len(decisoes) == 1, decisoes
    for termo in (
        "saudação",
        "próxima Reunião",
        "quatro cartões",
        "no prazo em 90 dias",
        "até 48 horas",
        "abas",
        "10 por página",
        "Ações rápidas",
        "tela própria",
        "selo",
        "o que venceu",
        "cinza",
        "há quantos dias ele espera",
        "motivo da contestação",
        "cartão",
        "nada rola de lado",
        "como antes",
    ):
        assert termo in decisoes[0], termo
    secao = _secao(_texto("reunioes.md"), "O Início")
    for termo in ("visual novo", "Bom dia", "Minhas pendências", "Reunião de origem", "Fila do papel", "Ver todas"):
        assert termo in secao, termo


@pytest.mark.parametrize(
    ("assunto", "termos"),
    [
        ("menu lateral", ["seções", "Super admin tem um menu só", "sem mudar quem vê cada item"]),
        ("Ctrl K", ["Buscar", "telas do menu da pessoa", "fila", "Enter", "Esc"]),
        ("atrasadas", ["Pendências", "Rotinas", "POPs", "Ouvidoria", "NSP", "Início", "vermelho"]),
        (
            "pé do menu",
            ["cartão da pessoa", "Notificar incidente", "Manual", "Meu perfil", "Configurações", "Sair", "sino"],
        ),
        ("barra de baixo", ["Menu", "busca", "seções", "cartão da pessoa", "nada flutua"]),
    ],
)
def test_infra_diz_a_casca_do_visual_novo(assunto, termos):
    """A casca do visual novo (issue #2462): o diretor pergunta ao Assistente
    onde foi parar a busca do topo, o que é o número ao lado de Pendências ou
    onde fica o Sair, e a resposta tem que estar no texto de Infra.

    Mutante: apagar a decisão da busca do menu do texto de Infra.
    """
    decisoes = [d for d in _decisoes("infra.md") if assunto in d]
    assert len(decisoes) == 1, decisoes
    for termo in termos:
        assert termo in decisoes[0], termo


def test_reunioes_diz_as_pendencias_no_visual_novo():
    """As Pendências e as Rotinas no design system (issue #2406): o diretor
    pergunta ao Assistente onde foram parar as abas, por que a lista começa no
    nome dele, por que o selo mudou de cor e onde está o botão de encerrar a
    Rotina, e a resposta tem que estar no que ele le.

    Mutante: apagar a decisao das Pendencias no visual novo do texto de Reunioes.
    """
    decisoes = [d for d in _decisoes("reunioes.md") if "Pendências" in d and "visual novo" in d]
    assert len(decisoes) == 1, decisoes
    for termo in (
        "Lista",
        "Quadro",
        "Concluídas",
        "No meu nome",
        "título, pessoa ou setor",
        "etapa",
        "selo",
        "vencido",
        "cinza",
        "uma só ação cheia",
        "Kanban",
        "colunas",
        "anotação",
        "No prazo",
        "Fora do prazo",
        "Rotinas",
        "últimos ciclos",
        "Não realizada",
        "⋮",
        "celular",
        "Filtros",
        "rolar de lado",
    ):
        assert termo in decisoes[0], termo


def test_ouvidoria_diz_a_fila_no_visual_novo():
    """A fila da Ouvidoria no design system (issue #2407): o diretor pergunta
    ao Assistente o que quer dizer a cor do selo de cada linha, ou por que a
    gravidade ficou clara, e a resposta tem que estar no texto da Ouvidoria.

    Mutante: apagar o paragrafo da fila no visual novo.
    """
    orientacao = _secao(_texto("ouvidoria.md"), "A orientação nas telas")
    paragrafos = [p for p in orientacao.split("\n\n") if "visual novo" in p]
    assert len(paragrafos) == 1, paragrafos
    for termo in (
        "selo cheio que diz o prazo pela cor",
        "vencido, vence hoje, vence logo",
        "sem prazo, este em cinza",
        "todos os selos da tela têm a mesma largura",
        "etiqueta de tom claro",
        "no mesmo lugar da linha para o ouvidor, para o responsável do setor e para quem só vê o índice",
        "cor da etapa",
        "nada rola de lado",
        "botão Filtros",
        "a fila continua a de antes",
        "as abas do módulo",
        "os filtros Exibir, Prazo, Gravidade, Tipo e Setor",
        "Ouvidoria do setor",
        "O Painel conta o prazo nos últimos 90 dias",
    ):
        assert termo in paragrafos[0], termo
