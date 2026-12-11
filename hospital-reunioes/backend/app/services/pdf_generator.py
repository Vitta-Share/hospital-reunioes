"""Serviço de Geração de PDF usando WeasyPrint."""

import copy
import logging
import os

from jinja2 import Environment, FileSystemLoader

from app.services import relogio, visual_documentos
from app.services.pdf import gerar_pdf

logger = logging.getLogger(__name__)

# Configuração do Jinja2
TEMPLATE_DIR = os.path.join(os.path.dirname(__file__), "..", "templates")
env = visual_documentos.registrar(Environment(loader=FileSystemLoader(TEMPLATE_DIR), autoescape=True))


def formatar_data(data_str: str) -> str:
    """Formata data YYYY-MM-DD para DD/MM/YYYY"""
    if not data_str:
        return ""
    try:
        parts = data_str.split("-")
        if len(parts) == 3:
            return f"{parts[2]}/{parts[1]}/{parts[0]}"
    except Exception:
        pass
    return data_str


# Adiciona filtros úteis ao Jinja
env.filters["formatar_data"] = formatar_data


def gerar_pdf_ata(reuniao_record: dict, json_ata: dict) -> bytes:
    """
    Recebe o registro da reunião e o dicionário json_ata,
    renderiza o template HTML e gera o PDF em memória.
    Retorna os bytes do PDF gerado.
    """
    try:
        json_ata = copy.deepcopy(json_ata)  # Protege o dict original de modificações in-place
        template = env.get_template("ata_template.html")

        # Formatar a data local e de geração para o PDF
        data_geracao = relogio.agora().astimezone().strftime("%d/%m/%Y às %H:%M")

        # Formata a data da reunião se estiver no formato YYYY-MM-DD
        reuniao_dict = dict(reuniao_record)
        if reuniao_dict.get("data"):
            reuniao_dict["data"] = formatar_data(str(reuniao_dict["data"]))

        # Formata o prazo no quadro de atribuições
        if "quadro_atribuicoes" in json_ata and isinstance(json_ata["quadro_atribuicoes"], list):
            for acao in json_ata["quadro_atribuicoes"]:
                if acao.get("prazo"):
                    acao["prazo"] = formatar_data(acao["prazo"])

        # Define o caminho para a logo. O allowlist do url_fetcher é casamento
        # EXATO de string, e o WeasyPrint entrega a URL ao fetcher só com
        # percent-encoding aplicado, sem normalizar o `..`. Então o que vale é a
        # URI ir para o template e para o allowlist vinda da MESMA expressão;
        # `abspath` está aqui por ser o que garante essa igualdade nos dois lados.
        logo_path = os.path.abspath(
            os.path.join(os.path.dirname(__file__), "..", "static", "images", "logo_hospital.png")
        )

        # Resolve caminho da fonte oficial; fallback elegante se não existir
        font_path = os.path.abspath(
            os.path.join(os.path.dirname(__file__), "..", "static", "fonts", "HPSimplified_Rg.ttf")
        )
        if not os.path.exists(font_path):
            logger.warning(f"Fonte HPSimplified_Rg.ttf não encontrada em {font_path}; PDF usará fallback do sistema")
            font_path = None

        logo_uri = f"file://{logo_path}"
        font_uri = f"file://{font_path}" if font_path else None

        # Renderiza HTML
        html_content = template.render(
            reuniao=reuniao_dict,
            ata=json_ata,
            data_geracao=data_geracao,
            logo_path=logo_uri,
            font_path=font_uri,
        )

        # A operação única do PDF (issue #2494) recusa file:// fora dos assets
        # do template e host privado/loopback/multicast.
        pdf_bytes = gerar_pdf(html_content, (logo_uri, font_uri))
        logger.info(f"PDF gerado com sucesso para reunião {reuniao_dict.get('id_reuniao')} ({len(pdf_bytes)} bytes)")

        return pdf_bytes

    except Exception as e:
        logger.error(f"Erro ao gerar PDF da ata: {str(e)}")
        raise e
