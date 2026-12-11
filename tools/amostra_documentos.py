#!/usr/bin/env python3
"""Amostra dos documentos (issue #2545, PRD #2526, ADR 0124).

Renderiza os 51 modelos de Documento da plataforma (15 PDFs e 36 e-mails,
inclusive os 4 de acesso de `supabase/templates/`) com dados fictícios fixos,
grava os PDFs e o HTML dos e-mails e monta uma página estática com todos, pronta
para publicar na Vercel. Não abre o banco: todo dado sai das constantes deste
arquivo, e o repositório é público, então nenhum dado real entra aqui.

A chave `VISUAL_NOVO_DOCUMENTOS` escolhe o visual (`--chave ligada`, o padrão,
ou `--chave desligada`). Com `--enviar-para <endereço>`, manda também um e-mail
de cada um dos 36 modelos para esse endereço pela Resend (36 da cota diária de
100, ADR 0117). Sem a opção, nada é enviado.

Uso, da pasta do backend (o WeasyPrint no macOS pede o Homebrew no caminho):

    cd hospital-reunioes/backend
    DYLD_FALLBACK_LIBRARY_PATH=/opt/homebrew/lib uv run python ../../tools/amostra_documentos.py \\
        [--saida ../../local/amostra-documentos] [--chave ligada|desligada] [--enviar-para <endereço>]

Saída: `<saida>/index.html`, `<saida>/pdf/<modelo>.pdf` e `<saida>/email/<modelo>.html`.
Para publicar, rode `vercel deploy` dentro de `<saida>`.
"""

from __future__ import annotations

import argparse
import html
import os
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
BACKEND = RAIZ / "hospital-reunioes" / "backend"
TEMPLATES_DE_ACESSO = RAIZ / "hospital-reunioes" / "supabase" / "templates"

# As settings exigem o endereço do Supabase para carregar. A amostra nunca abre
# o banco; os valores abaixo só deixam o módulo de configuração subir quando não
# há `.env` (o CI e uma máquina limpa).
os.environ.setdefault("SUPABASE_URL", "http://amostra.invalid")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "amostra")
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

LINK = "https://app.exemplo.com.br"
LINK_PESSOAL = f"{LINK}/acompanhar/exemplo"

# ─────────────────────────── os PDFs ───────────────────────────


def _pdf_ata() -> bytes:
    from app.services import pdf_generator

    reuniao = {
        "id_reuniao": "reu-0001",
        "tipo": "Ordinária",
        "data": "2026-11-06",
        "hora_inicio": "09:00",
        "hora_fim": "10:30",
        "objetivo": "Revisar a escala de plantão do mês.",
    }
    ata = {
        "objetivo": "Revisar a escala de plantão do mês.",
        "participantes": [
            {"nome": "Ana Exemplo", "cargo": "Enfermeira", "setor": "CTI", "presente": True},
            {"nome": "Bruno Fictício", "cargo": "Coordenador", "setor": "Pronto Atendimento", "presente": True},
            {"nome": "Carla Modelo", "cargo": "Farmacêutica", "setor": "Farmácia", "presente": False},
        ],
        "discussao": [
            {
                "titulo": "Escala de plantão da enfermagem",
                "descricao": "A coordenação apresentou a nova escala de plantão.",
                "contribuicoes": [
                    {"nome": "Ana Exemplo", "funcao": "Enfermeira", "conteudo": "Pediu reforço no fim de semana."}
                ],
                "divergencias": ["O horário da troca de turno ficou para a próxima reunião."],
                "decisao": "A escala nova vale a partir do dia 15.",
                "responsavel": "Bruno Fictício",
            }
        ],
        "quadro_atribuicoes": [
            {
                "acao": "Publicar a escala no mural do setor",
                "responsavel": "Bruno Fictício",
                "cargo": "Coordenador",
                "prazo": "2026-11-15",
                "objetivo_meta": "Escala visível para toda a equipe",
                "status": "ABERTO",
            },
            {
                "acao": "Conferir o estoque de materiais do CTI",
                "responsavel": "Carla Modelo",
                "cargo": "Farmacêutica",
                "prazo": "2026-11-10",
                "entregavel": "Planilha de estoque",
                "status": "CONCLUIDO",
            },
        ],
    }
    return pdf_generator.gerar_pdf_ata(reuniao, ata)


def _pdf_pop() -> bytes:
    from app.services.pops_pdf_service import gerar_pdf_pop

    versao = {
        "id": "v-1",
        "pop_id": "pop-1",
        "numero_versao": "1.0",
        "estado": "EM_REVISAO",
        "rascunho": {
            "secoes": [
                {
                    "id": "sec-obj",
                    "titulo": "Objetivo e campo de aplicação",
                    "tipo": "texto",
                    "conteudo": "Padronizar a higienização das mãos nas unidades assistenciais.\n\n"
                    "## Quando lavar as mãos\n\nAntes de tocar o paciente e depois de qualquer procedimento.",
                },
                {
                    "id": "sec-resp",
                    "titulo": "Responsabilidades",
                    "tipo": "texto",
                    "conteudo": "Toda a equipe assistencial do setor segue este procedimento.",
                },
            ]
        },
    }
    pop = {
        "codigo": "HSM_CTI-001",
        "nome": "Higienização das Mãos",
        "criticidade": "CRITICA",
        "periodicidade_revisao": "1_ano",
        "elaborador_id": "P1",
        "revisor_id": "P2",
        "validador_id": "P3",
        "base_normativa": "Norma fictícia de exemplo",
        "created_at": "2026-06-10T12:00:00+00:00",
    }
    setor = {"id": "s-cti", "nome": "Coordenação do CTI", "sigla": "CTI"}
    nomes = {"P1": "Ana Exemplo", "P2": "Bruno Fictício", "P3": "Carla Modelo"}
    return gerar_pdf_pop(pop=pop, setor=setor, versao=versao, nomes_designados=nomes)


def _pdf_relatorio_da_ouvidoria() -> bytes:
    from app.services import ouvidoria_relatorio

    contagem = {"itens": [], "classificados": 0, "nao_classificados": 0}
    registro = {
        "id": "rel-0001",
        "tipo": "mensal",
        "competencia": "2026-10",
        "medido_em": "2026-11-01T09:00:00+00:00",
        "dados": {
            "periodo": {"inicio": "2026-10-01", "fim": "2026-10-31"},
            "periodo_anterior": {"inicio": "2026-08-31", "fim": "2026-09-30"},
            "degradado": [],
            "volume": {"total": 12, "anterior": 8, "variacao_pct": 50.0, "novos": 11, "reincidentes": 1},
            "prazo": {"trechos": []},
            "pendencias_por_area": [],
            "ranking_areas": [],
            "prorrogacao": {"casos": 0, "com_a_area": 0, "taxa_pct": 0.0, "por_area": []},
            "reincidencia": {"casos": 1, "taxa_pct": 8.3},
            "tempo_pausado": {"casos_com_pausa": 0, "dias_uteis_medios": 0.0},
            "top_temas": contagem,
            "top_areas": contagem,
        },
        "sugestoes": {
            "itens": [
                {
                    "titulo": "Reforçar a triagem da Recepção",
                    "porque": "A Recepção concentra o volume e estoura o prazo da área.",
                    "acao": "Escalar mais um atendente no horário de pico.",
                }
            ]
        },
    }
    return ouvidoria_relatorio.renderizar_pdf(registro)


_PONTO_DE_ESCUTA = {
    "codigo": "EX4MP1",
    "setor": "Recepção de exemplo",
    "ponto": "Poltrona 12",
    "nome_publico": "Recepção de exemplo",
    "descricao_local": "Ao lado do balcão de atendimento de exemplo",
}


def _pdf_cartaz(formato: str):
    def gerar() -> bytes:
        from app.services.ouvidoria_pontos import pdf_do_cartaz

        return pdf_do_cartaz(_PONTO_DE_ESCUTA, formato)

    return gerar


def _pdf_termo(modelo: str, dados: dict):
    def gerar() -> bytes:
        from app.services.seguranca_do_paciente.termo import gerar_pdf_do_termo

        return gerar_pdf_do_termo({**dados, "modelo": modelo})

    return gerar


_DOCUMENTO = {"identificador": "doc-0001-exemplo"}
_REGIMENTO = {
    "titulo": "Regimento Interno",
    "versao": "1.0",
    "data_aprovacao": "01/10/2026",
    "texto": "Art. 1º Este é um regimento fictício, escrito só para a amostra.\n\nArt. 2º Vale para o exemplo.",
}

PDFS: dict[str, tuple[str, object]] = {
    "ata_template": ("Ata de reunião", _pdf_ata),
    "pop_template": ("POP", _pdf_pop),
    "ouvidoria_relatorio_template": ("Relatório da Ouvidoria", _pdf_relatorio_da_ouvidoria),
    "ouvidoria_cartaz": ("Cartaz da Ouvidoria (A5)", _pdf_cartaz("a5")),
    "ouvidoria_cartaz_a4": ("Cartaz da Ouvidoria (A4)", _pdf_cartaz("a4")),
    "conduta_termo_de_posse": (
        "Canal de Conduta: termo de posse",
        _pdf_termo(
            "conduta_termo_de_posse.html",
            {
                "documento": _DOCUMENTO,
                "regimento": _REGIMENTO,
                "membro": {
                    "nome": "Ana Exemplo",
                    "cargo": "Enfermeira",
                    "setor": "CTI",
                    "cadeira": "Titular",
                    "vigencia_inicio": "01/10/2026",
                    "vigencia_fim": "30/09/2028",
                },
            },
        ),
    ),
    "conduta_termo_do_convidado": (
        "Canal de Conduta: termo do convidado",
        _pdf_termo(
            "conduta_termo_do_convidado.html",
            {"documento": _DOCUMENTO, "convidado": {"nome": "Diego Teste", "papel": "Especialista convidado"}},
        ),
    ),
    "conduta_relatorio_de_apuracao": (
        "Canal de Conduta: relatório de apuração",
        _pdf_termo(
            "conduta_relatorio_de_apuracao.html",
            {
                "documento": _DOCUMENTO,
                "relatorio": {"versao": 1, "texto": "Relato fictício da apuração, escrito só para a amostra."},
                "apuradores": ["Ana Exemplo", "Bruno Fictício"],
            },
        ),
    ),
    "conduta_ata_de_deliberacao": (
        "Canal de Conduta: ata de deliberação",
        _pdf_termo(
            "conduta_ata_de_deliberacao.html",
            {
                "documento": _DOCUMENTO,
                "votantes": ["Ana Exemplo", "Bruno Fictício", "Carla Modelo"],
                "ata": {
                    "versao": 1,
                    "identificacao": {
                        "data": "06/11/2026",
                        "rito": "Ordinário",
                        "presentes": ["Ana Exemplo", "Bruno Fictício", "Carla Modelo"],
                        "impedimentos": [],
                        "suplentes": [],
                    },
                    "resumo": "Resumo fictício do caso.",
                    "provas": ["Relato escrito do caso de exemplo"],
                    "defesa": "Defesa fictícia apresentada por escrito.",
                    "fundamentos": "Fundamentos fictícios da deliberação.",
                    "votos": [
                        {"membro": "Ana Exemplo", "resultado": "Procedente", "justificativa": "Exemplo."},
                        {"membro": "Bruno Fictício", "resultado": "Procedente", "justificativa": "Exemplo."},
                    ],
                    "deliberacao": "Procedente, por unanimidade.",
                    "medida": "Advertência por escrito.",
                    "correcao": [],
                    "encaminhamentos": ["Comunicar a área de exemplo."],
                },
            },
        ),
    ),
    "conduta_certidao_de_recusa": (
        "Canal de Conduta: certidão de recusa",
        _pdf_termo(
            "conduta_certidao_de_recusa.html",
            {
                "documento": _DOCUMENTO,
                "versao": 1,
                "data": "06/11/2026",
                "declarante": "Diego Teste",
                "membros": ["Ana Exemplo", "Bruno Fictício"],
            },
        ),
    ),
    "conduta_termo_de_declaracao": (
        "Canal de Conduta: termo de declaração",
        _pdf_termo(
            "conduta_termo_de_declaracao.html",
            {
                "protocolo": "CON-2026-0001",
                "versao": 1,
                "identificacao": {
                    "nome": "Diego Teste",
                    "cargo": "Técnico de exemplo",
                    "cpf": "",
                    "data": "06/11/2026",
                    "hora": "14:00",
                    "local": "Sala de reuniões de exemplo",
                    "conduziram": "Ana Exemplo e Bruno Fictício",
                },
                "declaracoes": ["Primeiro parágrafo fictício da declaração.", "Segundo parágrafo fictício."],
                "documentos": ["Documento de exemplo entregue na oitiva"],
                "houve_gravacao": True,
                "gravacao": "Áudio de exemplo, 12 minutos",
                "lido_em_voz_alta": True,
                "assinam_por_quem_conduziu": ["Ana Exemplo", "Bruno Fictício"],
            },
        ),
    ),
    "conduta_etiqueta_do_envelope": (
        "Canal de Conduta: etiqueta do envelope",
        _pdf_termo(
            "conduta_etiqueta_do_envelope.html",
            {
                "protocolo": "CON-2026-0001",
                "rito": "Ordinário",
                "aberto_em": "01/10/2026",
                "encerrado_em": "06/11/2026",
                "guardar_ate": "06/11/2031",
                "conteudo": [{"tipo": "Termo de declaração", "quantidade": 2}, {"tipo": "Ata", "quantidade": 1}],
            },
        ),
    ),
    "nsp_termo_adesao": (
        "NSP: termo de adesão",
        _pdf_termo(
            "nsp_termo_adesao.html",
            {
                "documento": _DOCUMENTO,
                "regimento": _REGIMENTO,
                "designacao": "Portaria fictícia nº 1/2026",
                "membro": {
                    "nome": "Carla Modelo",
                    "cargo": "Farmacêutica",
                    "setor": "Farmácia",
                    "papel": "Membro",
                    "registro": "CRF 00000",
                    "vigencia_inicio": "01/10/2026",
                    "vigencia_fim": "30/09/2028",
                },
            },
        ),
    ),
    "nsp_ata_do_nucleo": (
        "NSP: ata do Núcleo",
        _pdf_termo(
            "nsp_ata_do_nucleo.html",
            {
                "reuniao": {"id_reuniao": "reu-0002", "titulo": "Reunião ordinária do Núcleo"},
                "ata": {
                    "resumida": False,
                    "blocos": [
                        {"titulo": "Pauta", "itens": ["Indicadores do mês", "Eventos notificados"]},
                        {"titulo": "Encaminhamentos", "itens": ["Revisar o protocolo de quedas de exemplo"]},
                    ],
                },
            },
        ),
    ),
    "nsp_documento_para_assinatura": (
        "NSP: documento para assinatura",
        _pdf_termo(
            "nsp_documento_para_assinatura.html",
            {
                "documento": {
                    **_DOCUMENTO,
                    "tipo": "Plano",
                    "titulo": "Plano de Segurança do Paciente de exemplo",
                    "versao": 1,
                    "texto": "Texto fictício do plano, escrito só para a amostra.",
                },
                "signatarios": [
                    {"nome": "Ana Exemplo", "qualidade": "Coordenadora do Núcleo"},
                    {"nome": "Bruno Fictício", "qualidade": "Diretor de exemplo"},
                ],
            },
        ),
    ),
}

# ─────────────────────────── os e-mails ───────────────────────────

_CASO = {
    "protocolo": "2026-0042",
    "setor": "Recepção de exemplo",
    "vencimento": "10/11/2026 às 17:00",
    "rotulo_prazo": "faltam 2 dias úteis",
    "destinatario_nome": "Ana Exemplo",
    "link": f"{LINK}/ouvidoria/caso/exemplo",
}
_REUNIAO = {
    "titulo": "Reunião de exemplo da escala",
    "objetivo": "Revisar a escala de plantão do mês.",
    "tipo": "Ordinária",
    "data_formatada": "06/11/2026",
    "hora_formatada": "09:00",
    "destinatario_nome": "Ana Exemplo",
    "facilitador_nome": "Bruno Fictício",
    "frontend_url": LINK,
    "id_reuniao": "reu-0001",
}
_POP = {
    "codigo": "HSM_CTI-001",
    "nome": "Higienização das Mãos",
    "setor_nome": "Coordenação do CTI",
    "link": f"{LINK}/pops/exemplo",
}
_ITEM_DA_SEGUNDA = {
    "descricao": "Publicar a escala no mural do setor",
    "responsavel": "Bruno Fictício",
    "prazo_formatado": "15/11/2026",
    "reuniao": "Reunião de exemplo da escala",
    "situacao": "Em andamento",
    "anotacao": "Falta a assinatura da coordenação.",
    "atrasada": False,
    "ciclo_formatado": "Semanal",
}


def _faixa(gravidade: str) -> dict:
    from app.services.ouvidoria_notificacoes import faixa_da_gravidade

    return faixa_da_gravidade(gravidade)


def _aviso_atencao() -> dict:
    from app.services.ouvidoria_notificacoes import AVISO_ATENCAO

    return AVISO_ATENCAO


EMAILS: dict[str, tuple[str, object]] = {
    "email_base": ("Moldura dos e-mails", lambda: {}),
    "email_ouvidoria_caso_base": ("Ouvidoria: moldura do caso", lambda: {**_CASO, "faixa": _faixa("medio")}),
    "email_aceite_interno": (
        "Reunião: aceite interno",
        lambda: {**_REUNIAO, "aceite_link": f"{LINK}/aceite/exemplo"},
    ),
    "email_ata_pronta_para_revisao": (
        "Reunião: Ata pronta para revisão",
        lambda: {**_REUNIAO, "link_da_reuniao": f"{LINK}/reunioes/exemplo"},
    ),
    "email_convite_reuniao": ("Reunião: convite", lambda: dict(_REUNIAO)),
    "email_lembrete_reuniao": ("Reunião: lembrete", lambda: dict(_REUNIAO)),
    "email_reuniao_agendada": (
        "Reunião agendada",
        lambda: {
            **_REUNIAO,
            "criador_nome": "Carla Modelo",
            "data": "06/11/2026",
            "hora_inicio": "09:00",
            "hora_fim": "10:30",
        },
    ),
    "email_resumo_de_segunda": (
        "Resumo de segunda",
        lambda: {
            "nome": "Ana Exemplo",
            "link": f"{LINK}/acoes",
            "pessoal": LINK_PESSOAL,
            "aviso_do_link_pessoal": "Este link é só seu. Não encaminhe este e-mail.",
            "email": {
                "do_facilitador": True,
                "do_responsavel": True,
                "atualizadas": [_ITEM_DA_SEGUNDA],
                "concluidas": [{**_ITEM_DA_SEGUNDA, "situacao": "Concluída"}],
                "repactuadas": [],
                "atrasadas": [{**_ITEM_DA_SEGUNDA, "atrasada": True, "situacao": "Atrasada"}],
                "abertas": [_ITEM_DA_SEGUNDA],
                "rotinas_a_verificar": [_ITEM_DA_SEGUNDA],
                "rotinas_nao_realizadas": [],
                "rotinas_verificadas": [],
            },
        },
    ),
    "email_pop_criado": (
        "POP: criado",
        lambda: {**_POP, "criador_nome": "Carla Modelo", "elaborador_nome": "Ana Exemplo", "prazo_elaboracao_dias": 15},
    ),
    "email_pop_revisao": (
        "POP: enviado para revisão",
        lambda: {**_POP, "elaborador_nome": "Ana Exemplo", "revisor_nome": "Bruno Fictício", "prazo_revisao_dias": 7},
    ),
    "email_pop_validacao": (
        "POP: enviado para validação",
        lambda: {**_POP, "remetente_nome": "Bruno Fictício", "validador_nome": "Carla Modelo"},
    ),
    "email_pop_devolucao": (
        "POP: devolvido",
        lambda: {
            **_POP,
            "autor_nome": "Bruno Fictício",
            "elaborador_nome": "Ana Exemplo",
            "etapa_label": "Revisão",
            "comentarios": "Ajustar a seção de responsabilidades.",
        },
    ),
    "email_pop_publicado": (
        "POP: publicado",
        lambda: {**_POP, "criador_nome": "Carla Modelo", "numero_versao": "1.0"},
    ),
    "email_conduta_aviso": (
        "Canal de Conduta: aviso",
        lambda: {"frase": "Há um documento do Canal de Conduta esperando a sua assinatura.", "link": f"{LINK}/conduta"},
    ),
    "email_nsp_aviso": (
        "NSP: aviso",
        lambda: {
            "nome": "Carla Modelo",
            "paragrafos": ["Você foi indicada como membro do Núcleo de Segurança do Paciente.", "Leia e assine."],
            "link": f"{LINK}/nsp/membros",
            "botao": "Abrir Membros do Núcleo",
        },
    ),
    "email_nsp_convocacao": (
        "NSP: convocação",
        lambda: {
            "nome": "Carla Modelo",
            "titulo": "Reunião ordinária do Núcleo",
            "tipo": "Ordinária",
            "quando": "06/11/2026 às 14:00",
            "link": f"{LINK}/nsp/reunioes",
        },
    ),
    "email_ouvidoria_acuse": ("Ouvidoria: acuse de recebimento", lambda: {"protocolo": _CASO["protocolo"]}),
    "email_ouvidoria_aviso_admin": (
        "Ouvidoria: aviso ao administrador",
        lambda: {"assunto": "Setor sem titular", "texto": "O setor de exemplo está sem titular cadastrado."},
    ),
    "email_ouvidoria_ciencia_elogio": (
        "Ouvidoria: ciência do elogio",
        lambda: {**_CASO, "nota": "A equipe foi muito atenciosa no atendimento."},
    ),
    "email_ouvidoria_ciencia_nsp": (
        "Ouvidoria: ciência do NSP",
        lambda: {**_CASO, "prazo": "10/11/2026", "no_modulo": True},
    ),
    "email_ouvidoria_cobranca_nsp": (
        "Ouvidoria: cobrança do NSP",
        lambda: {**_CASO, "responsavel": "Carla Modelo"},
    ),
    "email_ouvidoria_degrau": (
        "Ouvidoria: lembrete de prazo",
        lambda: {
            **_CASO,
            "faixa": _faixa("alto"),
            "assunto": "Prazo perto de vencer",
            "abertura": "O caso abaixo vence em breve e ainda não foi respondido.",
            "aviso": _aviso_atencao(),
            "detalhe": "Faltam 2 dias úteis para o prazo da área.",
            "extrato": "Relato fictício: a espera na recepção passou de uma hora.",
            "sigiloso": False,
            "rotulo_botao": "Responder o caso",
        },
    ),
    "email_ouvidoria_devolvido": (
        "Ouvidoria: resposta devolvida",
        lambda: {**_CASO, "faixa": _faixa("medio"), "motivo": "A resposta não trata do ponto principal do relato."},
    ),
    "email_ouvidoria_elogio_entregue": (
        "Ouvidoria: elogio entregue",
        lambda: {"protocolo": _CASO["protocolo"], "mensagem": "Seu elogio chegou à equipe da recepção."},
    ),
    "email_ouvidoria_encerramento": (
        "Ouvidoria: encerramento",
        lambda: {
            "protocolo": _CASO["protocolo"],
            "desfecho": "A recepção reforçou a equipe no horário de pico.",
            "canal_para_voltar": LINK_PESSOAL,
        },
    ),
    "email_ouvidoria_nova_demanda": (
        "Ouvidoria: nova demanda",
        lambda: {
            **_CASO,
            "faixa": _faixa("critico"),
            "categoria": "Reclamação",
            "identificacao": "Manifestante identificado",
            "paciente": "Paciente de exemplo (leito 00)",
            "aviso": "",
            "blocos": [
                {"chave": "resumo", "rotulo": "Resumo", "texto": "Espera longa na recepção."},
                {
                    "chave": "relato_integral",
                    "rotulo": "Relato integral",
                    "texto": "Relato fictício: a espera na recepção passou de uma hora.",
                },
                {"chave": "nota", "rotulo": "Nota da Ouvidoria", "texto": "Caso de exemplo."},
            ],
        },
    ),
    "email_ouvidoria_prazo_rompido": (
        "Ouvidoria: prazo rompido",
        lambda: {
            **_CASO,
            "faixa": _faixa("critico"),
            "extrato": "Relato fictício: a espera passou de uma hora.",
            "sigiloso": False,
        },
    ),
    "email_ouvidoria_prorrogacao_solicitada": (
        "Ouvidoria: prorrogação solicitada",
        lambda: {
            **_CASO,
            "faixa": _faixa("medio"),
            "solicitante_nome": "Bruno Fictício",
            "dias_pedidos": 5,
            "prazo_proposto": "17/11/2026",
            "justificativa": "A área precisa ouvir a equipe do plantão noturno.",
        },
    ),
    "email_ouvidoria_prorrogacao_decidida": (
        "Ouvidoria: prorrogação decidida",
        lambda: {**_CASO, "faixa": _faixa("medio"), "aprovada": True, "motivo": "Justificativa aceita."},
    ),
    "email_ouvidoria_redirecionamento_area": (
        "Ouvidoria: caso redirecionado",
        lambda: {**_CASO},
    ),
    "email_ouvidoria_relatorio": (
        "Ouvidoria: relatório pronto",
        lambda: {"periodo": "01/10/2026 a 31/10/2026", "total": 12, "avisos": []},
    ),
    "email_ouvidoria_sem_titular": (
        "Ouvidoria: setor sem titular",
        lambda: {**_CASO, "faixa": _faixa("baixo"), "gestor_nome": "Bruno Fictício"},
    ),
}

# Os 4 e-mails de acesso não são Jinja: são HTML do GoTrue com variáveis de Go.
ACESSO = {
    "confirmation": "Acesso: confirmação de e-mail",
    "invite": "Acesso: convite",
    "magic_link": "Acesso: link de entrada",
    "recovery": "Acesso: troca de senha",
}
_VARIAVEIS_DE_ACESSO = {
    "{{ .ConfirmationURL }}": f"{LINK}/auth/confirmar/exemplo",
    "{{ .SiteURL }}": LINK,
    "{{ .TokenHash }}": "exemplo",
}


def _email_de_acesso(modelo: str) -> str:
    conteudo = (TEMPLATES_DE_ACESSO / f"{modelo}.html").read_text(encoding="utf-8")
    for variavel, valor in _VARIAVEIS_DE_ACESSO.items():
        conteudo = conteudo.replace(variavel, valor)
    return conteudo


def _email_da_plataforma(modelo: str, contexto: dict) -> str:
    from app.services.email_constants import get_logo_data_uri
    from app.services.email_service import jinja_env

    return jinja_env.get_template(f"{modelo}.html").render(logo_base64=get_logo_data_uri(), **contexto)


# ─────────────────────────── a página ───────────────────────────


def _pagina(pdfs: list[tuple[str, str]], emails: list[tuple[str, str]], chave: str) -> str:
    def secao(titulo: str, itens: list[tuple[str, str]], altura: int) -> str:
        blocos = "\n".join(
            f'<section><h3>{html.escape(nome)}</h3><p><a href="{caminho}">Abrir em outra aba</a></p>'
            f'<iframe src="{caminho}" title="{html.escape(nome)}" loading="lazy" height="{altura}"></iframe></section>'
            for nome, caminho in itens
        )
        return f"<h2>{titulo} ({len(itens)})</h2>\n{blocos}"

    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>Amostra dos documentos</title>
<style>
  body {{ font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; margin: 0 auto; max-width: 960px;
         padding: 24px; color: #151A29; background: #F9FAFD; }}
  section {{ margin: 0 0 32px; }}
  iframe {{ width: 100%; border: 1px solid #D0D4DE; border-radius: 12px; background: #FFFFFF; }}
</style>
</head>
<body>
<h1>Amostra dos documentos</h1>
<p>Um exemplo de cada modelo de PDF e de e-mail da plataforma, com dados fictícios.
Visual novo: {chave}.</p>
{secao("PDFs", pdfs, 900)}
{secao("E-mails", emails, 700)}
</body>
</html>
"""


# ─────────────────────────── o comando ───────────────────────────


def gerar(saida: Path, chave_ligada: bool) -> list[tuple[str, str, str]]:
    """Grava os 51 arquivos e a página. Devolve (nome, caminho relativo, HTML)
    de cada e-mail, na ordem da página, para o envio."""
    from app.config import settings

    (saida / "pdf").mkdir(parents=True, exist_ok=True)
    (saida / "email").mkdir(parents=True, exist_ok=True)

    antes = settings.visual_novo_documentos
    settings.visual_novo_documentos = chave_ligada
    try:
        pdfs = []
        for modelo, (nome, gerar_pdf) in PDFS.items():
            caminho = f"pdf/{modelo}.pdf"
            (saida / caminho).write_bytes(gerar_pdf())
            pdfs.append((nome, caminho))

        emails = []
        for modelo, (nome, contexto) in EMAILS.items():
            emails.append((nome, f"email/{modelo}.html", _email_da_plataforma(modelo, contexto())))
        for modelo, nome in ACESSO.items():
            emails.append((nome, f"email/acesso_{modelo}.html", _email_de_acesso(modelo)))
    finally:
        settings.visual_novo_documentos = antes

    for _nome, caminho, conteudo in emails:
        (saida / caminho).write_text(conteudo, encoding="utf-8")

    chave = "ligado" if chave_ligada else "desligado"
    pagina = _pagina(pdfs, [(nome, caminho) for nome, caminho, _ in emails], chave)
    (saida / "index.html").write_text(pagina, encoding="utf-8")
    return emails


def enviar(emails: list[tuple[str, str, str]], endereco: str) -> int:
    """Manda um e-mail de cada modelo para `endereco` pela porta oficial."""
    from app.services import email_service

    enviados = 0
    for nome, _caminho, conteudo in emails:
        assunto = f"Amostra dos documentos: {nome}"
        texto = f"Amostra do modelo {nome}, com dados fictícios."
        if email_service.enviar_email(endereco, assunto, conteudo, texto):
            enviados += 1
    return enviados


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Amostra dos documentos (issue #2545).")
    parser.add_argument("--saida", type=Path, default=RAIZ / "local" / "amostra-documentos")
    parser.add_argument("--chave", choices=("ligada", "desligada"), default="ligada")
    parser.add_argument(
        "--enviar-para",
        metavar="ENDERECO",
        help="envia um e-mail de cada um dos 36 modelos para este endereço (gasta 36 da cota da Resend)",
    )
    args = parser.parse_args(argv)

    emails = gerar(args.saida, args.chave == "ligada")
    print(f"amostra: {len(PDFS)} PDFs e {len(emails)} e-mails em {args.saida}")
    if args.enviar_para:
        enviados = enviar(emails, args.enviar_para)
        print(f"enviados: {enviados} de {len(emails)} para {args.enviar_para}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
