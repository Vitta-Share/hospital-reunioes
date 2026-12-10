"""O depoimento do Canal de Conduta (issue #1830; especificação, seções 7.1 e
7.2; ADR 0097, decisão 2).

Na etapa Apuração, cada pessoa ouvida ganha um cartão (nome, cargo e papel),
que recebe a transcrição, o áudio e o termo assinado, cada um pelo seu botão.
Nome e cargo entram cifrados. Os arquivos entram cifrados no bucket privado do
Canal, sem nome original e sem URL: o arquivo só sai pela rota que confere o
acesso e decifra. Uma versão nova não apaga a anterior.

"CONCLUIR DEPOIMENTO" só vale com os sete itens da lista de conferência: três
automáticos (os arquivos) e quatro declarações de quem conduziu, com quem
marcou e quando. Sem gravação, os pontos digitados fazem as vezes da
transcrição e os itens de transcrição e áudio ficam "Não se aplica", com o
motivo.

Toda ação grava a sua linha na trilha antes de mudar qualquer coisa. A trilha
não leva nome de pessoa ouvida.
"""

from __future__ import annotations

import json
import logging
import uuid
from dataclasses import dataclass, replace
from typing import Any

from postgrest.exceptions import APIError

from app.services import codigo_da_gravacao, relogio, storage
from app.services.conduta import cifra, trilha
from app.services.conduta.portao import CasoAberto
from app.services.conduta.ritos import Olhar

logger = logging.getLogger(__name__)

TABELA = "conduta_depoimentos"
ARQUIVOS = "conduta_depoimento_arquivos"
CONFERENCIA = "conduta_depoimento_conferencia"
# As versões do termo de declaração (migration 215, issue #1831).
TERMOS = "conduta_depoimento_termos"
# O bucket privado do Canal (migration 175), sem policy e sem URL.
BUCKET = "conduta-arquivos"

PAPEIS = {"acusado": "Acusado", "testemunha": "Testemunha", "denunciante": "Denunciante identificado"}

_TAMANHO_DO_NOME = 200
_MB = 1024 * 1024


@dataclass(frozen=True)
class TipoDeArquivo:
    rotulo: str
    content_types: dict[str, str]
    limite_bytes: int
    recusa: str
    paginas: int = 1


TIPOS = {
    "transcricao": TipoDeArquivo(
        "a transcrição do depoimento",
        {
            ".txt": "text/plain; charset=utf-8",
            ".vtt": "text/vtt; charset=utf-8",
            ".pdf": "application/pdf",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
        20 * _MB,
        "Envie a transcrição em TXT, VTT, DOCX ou PDF.",
    ),
    # Um depoimento de duas horas cabe com folga (ADR 0097, decisão 2).
    "audio": TipoDeArquivo(
        "o áudio do depoimento",
        {".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".ogg": "audio/ogg"},
        300 * _MB,
        "Envie o áudio em MP3, M4A ou OGG.",
    ),
    # Arquivo ou câmera do celular: uma foto por página.
    "termo_assinado": TipoDeArquivo(
        "o termo assinado",
        {
            ".pdf": "application/pdf",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
            ".heic": "image/heic",
            ".heif": "image/heif",
        },
        30 * _MB,
        "Envie o termo assinado em PDF ou foto (JPG, PNG, WEBP ou HEIC).",
        paginas=5,
    ),
}
LIMITE_DO_AUDIO = TIPOS["audio"].limite_bytes

# A lista de conferência (especificação, 7.2), na ordem da tela.
ITENS = (
    ("transcricao", "Transcrição anexada"),
    ("audio", "Áudio anexado"),
    ("termo_assinado", "Termo assinado anexado"),
    ("arquivos_corretos", "Abri os arquivos na aplicação e estão corretos"),
    ("gravacao_apagada", "Apaguei a gravação de áudio da plataforma de gravação"),
    ("arquivos_apagados", "Apaguei os arquivos do computador e do celular"),
    ("original_no_envelope", "Guardei o original assinado no envelope do caso"),
)
AUTOMATICOS = ("transcricao", "audio", "termo_assinado")
DECLARACOES = {item: rotulo for item, rotulo in ITENS if item not in AUTOMATICOS}
_TAMANHO_DO_MOTIVO = 500
_TAMANHO_DOS_PONTOS = 20000


class DepoimentoRecusadoError(Exception):
    """A ação não pode acontecer agora. `status` vai para a resposta, e a
    mensagem diz o motivo numa linha."""

    def __init__(self, status: int, mensagem: str):
        super().__init__(mensagem)
        self.status = status
        self.mensagem = mensagem


@dataclass(frozen=True)
class ArquivoRecebido:
    nome: str
    conteudo: bytes


# ── Regras ──────────────────────────────────────────────────────────────────


def conferir_arquivo(tipo: str, nome: str, tamanho: int) -> str:
    """O content-type do arquivo aceito, pela extensão (nunca pelo que o
    navegador declarou), ou a recusa com a mensagem da tela."""
    regra = TIPOS[tipo]
    nome = (nome or "").strip()
    extensao = nome[nome.rfind(".") :].lower() if "." in nome else ""
    if extensao not in regra.content_types:
        raise DepoimentoRecusadoError(422, regra.recusa)
    if tamanho <= 0:
        raise DepoimentoRecusadoError(422, "O arquivo está vazio.")
    if tamanho > regra.limite_bytes:
        raise DepoimentoRecusadoError(413, f"O arquivo passa de {regra.limite_bytes // _MB} MB.")
    return regra.content_types[extensao]


def situacao(depoimento: dict, arquivos: list[dict], recusa_assinada: bool = False) -> str:
    """O cartão mostra "Aguardando assinatura" até o termo assinado chegar,
    ou a certidão de recusa ser assinada."""
    if depoimento.get("concluido_em"):
        return "Concluído"
    if not recusa_assinada and not any(a["tipo"] == "termo_assinado" for a in arquivos):
        return "Aguardando assinatura"
    return "Falta a lista de conferência"


RECUSA_ASSINADA = "A pessoa se recusou a assinar: certidão de recusa assinada por dois membros."
# O depoimento que puxou a transcrição da fila Transcrições sem destino, das
# Reuniões, que não guarda áudio (issue #2608, ADR 0115, decisão 8).
AUDIO_SEM_CODIGO = "A gravação chegou sem código."


def lista_de_conferencia(
    depoimento: dict,
    arquivos: list[dict],
    marcas: list[dict],
    nomes: dict[str, str],
    motivo: str | None,
    recusa_assinada: bool = False,
) -> list[dict[str, Any]]:
    """Os sete itens, cada um `feito`, `pendente` ou `nao_se_aplica`. O feito
    diz quem e quando: o último envio, nos automáticos; a declaração, nos
    outros. `motivo` é o de sem gravação, já decifrado. Com a certidão de
    recusa assinada (issue #1831), o termo assinado não se aplica."""
    por_item = {m["item"]: m for m in marcas}
    lista = []
    for item, rotulo in ITENS:
        linha: dict[str, Any] = {"item": item, "rotulo": rotulo, "automatico": item in AUTOMATICOS}
        if item in AUTOMATICOS:
            enviados = sorted((a for a in arquivos if a["tipo"] == item), key=lambda a: a["versao"])
            if item != "termo_assinado" and depoimento.get("sem_gravacao_em"):
                linha.update(estado="nao_se_aplica", motivo=motivo)
            elif item == "termo_assinado" and recusa_assinada and not enviados:
                linha.update(estado="nao_se_aplica", motivo=RECUSA_ASSINADA)
            elif item == "audio" and depoimento.get("audio_sem_codigo_em") and not enviados:
                linha.update(estado="nao_se_aplica", motivo=AUDIO_SEM_CODIGO)
            elif enviados:
                ultimo = enviados[-1]
                linha.update(
                    estado="feito", marcado_por=nomes.get(ultimo["enviado_por"], ""), marcado_em=ultimo["enviado_em"]
                )
            else:
                linha.update(estado="pendente")
        elif item in por_item:
            marca = por_item[item]
            linha.update(
                estado="feito", marcado_por=nomes.get(marca["marcado_por"], ""), marcado_em=marca["marcado_em"]
            )
        else:
            linha.update(estado="pendente")
        lista.append(linha)
    return lista


def bloqueio_da_conclusao(lista: list[dict]) -> str | None:
    faltam = [i["rotulo"] for i in lista if i["estado"] == "pendente"]
    return f"Falta marcar: {', '.join(faltam)}." if faltam else None


def bloqueio_do_avanco(depoimentos: list[dict]) -> str | None:
    """A Apuração só avança para o relatório com todos os depoimentos
    concluídos (especificação, 7.2). O banco tem a mesma trava."""
    faltam = sum(1 for d in depoimentos if not d.get("concluido_em"))
    if not faltam:
        return None
    quantos = "Falta 1" if faltam == 1 else f"Faltam {faltam}"
    return f"A Apuração só avança com todos os depoimentos concluídos. {quantos}."


# ── Leituras ────────────────────────────────────────────────────────────────


def _do_caso(supabase, caso_id: str) -> list[dict]:
    linhas = supabase.table(TABELA).select("*").eq("caso_id", caso_id).execute().data or []
    return sorted(linhas, key=lambda d: str(d.get("criado_em") or ""))


def _depoimento(supabase, caso_id: str, depoimento_id: str) -> dict:
    """O depoimento DESTE caso. Sem o casamento com o caso, o id de um
    depoimento viraria caminho lateral para outro caso."""
    linhas = (
        supabase.table(TABELA).select("*").eq("id", depoimento_id).eq("caso_id", caso_id).limit(1).execute().data or []
    )
    if not linhas:
        raise DepoimentoRecusadoError(404, "Depoimento não encontrado neste caso.")
    return linhas[0]


def _arquivos(supabase, depoimento_ids: list[str]) -> list[dict]:
    if not depoimento_ids:
        return []
    return supabase.table(ARQUIVOS).select("*").in_("depoimento_id", depoimento_ids).execute().data or []


def _nomes(supabase, ids: set[str]) -> dict[str, str]:
    ids = {i for i in ids if i}
    if not ids:
        return {}
    linhas = supabase.table("participantes").select("id, nome_completo").in_("id", sorted(ids)).execute().data or []
    return {linha["id"]: linha.get("nome_completo") or "" for linha in linhas}


def _versoes(arquivos: list[dict], nomes: dict[str, str]) -> dict[str, list[dict]]:
    """Por botão, as versões da mais nova para a mais antiga, cada uma com as
    suas páginas. Sem caminho no bucket: o arquivo só sai pela rota."""
    saida: dict[str, list[dict]] = {tipo: [] for tipo in TIPOS}
    por_versao: dict[tuple[str, int], list[dict]] = {}
    for arquivo in arquivos:
        por_versao.setdefault((arquivo["tipo"], arquivo["versao"]), []).append(arquivo)
    for (tipo, versao), paginas in sorted(por_versao.items(), key=lambda x: -x[0][1]):
        paginas.sort(key=lambda a: a.get("pagina") or 1)
        saida[tipo].append(
            {
                "versao": versao,
                "enviado_em": paginas[0]["enviado_em"],
                "enviado_por": nomes.get(paginas[0]["enviado_por"], ""),
                "paginas": [
                    {"id": a["id"], "content_type": a["content_type"], "tamanho_bytes": a["tamanho_bytes"]}
                    for a in paginas
                ],
            }
        )
    return saida


def _marcas(supabase, depoimento_ids: list[str]) -> list[dict]:
    if not depoimento_ids:
        return []
    return supabase.table(CONFERENCIA).select("*").in_("depoimento_id", depoimento_ids).execute().data or []


def _termos(supabase, depoimento_ids: list[str]) -> list[dict]:
    if not depoimento_ids:
        return []
    return supabase.table(TERMOS).select("*").in_("depoimento_id", depoimento_ids).execute().data or []


def _termo(versoes: list[dict], nomes: dict[str, str]) -> dict[str, Any] | None:
    """A última versão do termo, decifrada, e as Notas para quem apura, que
    são Sugestão e nunca vão ao PDF."""
    if not versoes:
        return None
    ultima = max(versoes, key=lambda v: v["versao"])
    notas = json.loads(cifra.decifrar_texto(ultima["notas_cifradas"])) if ultima.get("notas_cifradas") else []
    return {
        **json.loads(cifra.decifrar_texto(ultima["termo_cifrado"])),
        "versao": ultima["versao"],
        "origem": ultima["origem"],
        "criado_em": ultima["criado_em"],
        "criado_por": nomes.get(ultima["criado_por"], ""),
        "notas": {"rotulo": "Sugestão", "itens": notas},
    }


def _certidoes(supabase, depoimento_ids: list[str]) -> list[dict]:
    """As certidões de recusa (migration 215), sem as canceladas."""
    if not depoimento_ids:
        return []
    linhas = (
        supabase.table("conduta_assinaturas")
        .select("*")
        .eq("tipo", "certidao_de_recusa")
        .in_("depoimento_id", depoimento_ids)
        .execute()
        .data
    ) or []
    return [linha for linha in linhas if linha["situacao"] != "cancelado"]


def _recusa(certidoes: list[dict]) -> dict[str, Any] | None:
    if not certidoes:
        return None
    ultima = max(certidoes, key=lambda c: str(c.get("created_at") or ""))
    return {
        "situacao": ultima["situacao"],
        "enviado_em": ultima.get("enviado_em"),
        "assinado_em": ultima.get("assinado_em"),
        "erro": ultima.get("erro"),
    }


def _sem_gravacao(depoimento: dict, nomes: dict[str, str]) -> dict[str, str] | None:
    if not depoimento.get("sem_gravacao_em"):
        return None
    return {
        "motivo": cifra.decifrar_texto(depoimento["sem_gravacao_motivo_cifrado"]),
        "pontos": cifra.decifrar_texto(depoimento["pontos_cifrados"]),
        "registrado_por": nomes.get(depoimento.get("sem_gravacao_por") or "", ""),
    }


def _cartao(
    depoimento: dict,
    arquivos: list[dict],
    marcas: list[dict],
    nomes: dict[str, str],
    termos: list[dict],
    certidoes: list[dict],
) -> dict[str, Any]:
    sem_gravacao = _sem_gravacao(depoimento, nomes)
    recusa = _recusa(certidoes)
    assinada = bool(recusa) and recusa["situacao"] == "assinado"
    lista = lista_de_conferencia(
        depoimento, arquivos, marcas, nomes, sem_gravacao and sem_gravacao["motivo"], recusa_assinada=assinada
    )
    return {
        "id": depoimento["id"],
        "nome": cifra.decifrar_texto(depoimento["nome_cifrado"]),
        "cargo": cifra.decifrar_texto(depoimento["cargo_cifrado"]),
        "papel": depoimento["papel"],
        "situacao": situacao(depoimento, arquivos, recusa_assinada=assinada),
        "arquivos": _versoes(arquivos, nomes),
        "sem_gravacao": sem_gravacao,
        "lista": lista,
        "bloqueio_da_conclusao": None if depoimento.get("concluido_em") else bloqueio_da_conclusao(lista),
        "concluido_em": depoimento.get("concluido_em"),
        # O Código da gravação vale até "CONCLUIR DEPOIMENTO" (ADR 0115, decisão 2).
        "codigo_gravacao": None if depoimento.get("concluido_em") else depoimento.get("codigo_gravacao"),
        "concluido_por": nomes.get(depoimento.get("concluido_por") or "", "") or None,
        "termo": _termo(termos, nomes),
        "recusa": recusa,
        "roteiro": {
            "rotulo": "Sugestão",
            "perguntas": json.loads(cifra.decifrar_texto(depoimento["roteiro_cifrado"])),
        }
        if depoimento.get("roteiro_cifrado")
        else None,
    }


def para_a_tela(supabase, caso: dict) -> dict[str, Any]:
    """Os cartões do caso, decifrados, e a trava do avanço da Apuração.
    Levanta `CifraIndisponivelError` se a chave não abre."""
    lista = _do_caso(supabase, caso["id"])
    ids = [d["id"] for d in lista]
    arquivos, marcas, termos = _arquivos(supabase, ids), _marcas(supabase, ids), _termos(supabase, ids)
    certidoes = _certidoes(supabase, ids)
    nomes = _nomes(
        supabase,
        {a["enviado_por"] for a in arquivos}
        | {m["marcado_por"] for m in marcas}
        | {t["criado_por"] for t in termos}
        | {d.get("sem_gravacao_por") for d in lista}
        | {d.get("concluido_por") for d in lista},
    )
    cartoes = [
        _cartao(
            d,
            [a for a in arquivos if a["depoimento_id"] == d["id"]],
            [m for m in marcas if m["depoimento_id"] == d["id"]],
            nomes,
            [t for t in termos if t["depoimento_id"] == d["id"]],
            [c for c in certidoes if c["depoimento_id"] == d["id"]],
        )
        for d in lista
    ]
    return {"depoimentos": cartoes, "avanco_da_apuracao": bloqueio_do_avanco(lista)}


def destino_do_codigo(supabase, codigo: str) -> dict[str, str] | None:
    """O depoimento ou a reunião do Comitê em aberto que tem este Código da
    gravação (ADR 0115, decisão 2). O código só vale com a letra C e o último
    número conferindo os outros, e deixa de valer em "CONCLUIR DEPOIMENTO" ou
    "CONCLUIR REUNIÃO"."""
    if not codigo.startswith("C-") or not codigo_da_gravacao.confere(codigo):
        return None
    depoimento = (
        supabase.table(TABELA)
        .select("*")
        .eq("codigo_gravacao", codigo)
        .is_("concluido_em", "null")
        .limit(1)
        .execute()
        .data
    )
    if depoimento:
        # Só o depoimento em aberto recebe a gravação: o caso encerrado (a Rota
        # Especial encerra sem exigir depoimento concluído) ou fora da Apuração
        # fica "do Comitê, sem destino", sem baixar nada.
        if not _caso_na_apuracao(supabase, depoimento[0]["caso_id"]):
            return None
        return {"tipo": "depoimento", "caso_id": depoimento[0]["caso_id"], "depoimento_id": depoimento[0]["id"]}
    caso = (
        supabase.table("conduta_casos")
        .select("*")
        .eq("reuniao_codigo_gravacao", codigo)
        # O desvio para a Rota Especial troca o rito e deixa o código que a
        # fila comum viu; só o rito Completo tem reunião do Comitê.
        .eq("rito", "completo")
        # A reunião é da etapa Voto, antes do resultado (a trava da migration
        # 221): fora dela a gravação fica "do Comitê, sem destino".
        .eq("etapa", "voto")
        .is_("resultado", "null")
        .is_("reuniao_concluida_em", "null")
        .is_("encerrado_em", "null")
        .limit(1)
        .execute()
        .data
    )
    if caso:
        return {"tipo": "reuniao", "caso_id": caso[0]["id"]}
    return None


def do_caso(supabase, caso_id: str) -> list[dict]:
    """Os depoimentos do caso, ainda cifrados, na ordem em que entraram."""
    return _do_caso(supabase, caso_id)


_EXTENSAO_DO_CONTENT_TYPE = {
    content_type: extensao for extensao, content_type in TIPOS["transcricao"].content_types.items()
}


def _texto_da_transcricao(supabase, arquivos: list[dict]) -> str | None:
    """O texto da última versão da transcrição, ou None sem transcrição. O PDF
    e o DOCX passam pelo extrator isolado (issue #758)."""
    from app.services.transcricao_extractor import extrair_texto

    versoes = sorted((a for a in arquivos if a["tipo"] == "transcricao"), key=lambda a: a["versao"])
    if not versoes:
        return None
    ultima = versoes[-1]
    cifrado = storage.download_file(supabase, BUCKET, ultima["storage_path"])
    if cifrado is None:
        return "(a transcrição não pôde ser lida agora)"
    conteudo = cifra.decifrar_arquivo(cifrado)
    if ultima["content_type"].startswith("text/"):
        return conteudo.decode("utf-8", errors="replace").strip()
    try:
        return extrair_texto(f"transcricao{_EXTENSAO_DO_CONTENT_TYPE[ultima['content_type']]}", conteudo)[0]
    except (KeyError, ValueError):
        return "(a transcrição não pôde ser lida)"


def material_da_apuracao(supabase, caso_id: str) -> list[dict[str, str]]:
    """O que cada pessoa ouvida disse, para o relatório de apuração (issue
    #1832): papel, nome, cargo e o texto (a transcrição ou, sem gravação, os
    pontos da conversa), já decifrados. Os nomes saem daqui só para virar
    marcador antes do agente."""
    lista = _do_caso(supabase, caso_id)
    arquivos = _arquivos(supabase, [d["id"] for d in lista])
    material = []
    for depoimento in lista:
        if depoimento.get("sem_gravacao_em"):
            texto = cifra.decifrar_texto(depoimento["pontos_cifrados"])
        else:
            texto = _texto_da_transcricao(supabase, [a for a in arquivos if a["depoimento_id"] == depoimento["id"]])
        material.append(
            {
                "papel": PAPEIS[depoimento["papel"]],
                "nome": cifra.decifrar_texto(depoimento["nome_cifrado"]),
                "cargo": cifra.decifrar_texto(depoimento["cargo_cifrado"]),
                "texto": texto or "(depoimento ainda sem transcrição)",
            }
        )
    return material


# ── Ações ───────────────────────────────────────────────────────────────────


def _exigir_apuracao(caso: dict) -> None:
    if caso.get("etapa") != "apuracao" or caso.get("encerrado_em"):
        raise DepoimentoRecusadoError(409, "Os depoimentos são da etapa Apuração.")


def _exigir_aberto(caso: dict, depoimento: dict) -> None:
    _exigir_apuracao(caso)
    if depoimento.get("concluido_em"):
        raise DepoimentoRecusadoError(409, "Este depoimento já foi concluído.")


def adicionar_pessoa(supabase, aberto: CasoAberto, *, nome: str, cargo: str, papel: str) -> dict:
    _exigir_apuracao(aberto.caso)
    nome, cargo = (nome or "").strip(), (cargo or "").strip()
    if not nome or not cargo:
        raise DepoimentoRecusadoError(422, "Diga o nome e o cargo da pessoa a ouvir.")
    if len(nome) > _TAMANHO_DO_NOME or len(cargo) > _TAMANHO_DO_NOME:
        raise DepoimentoRecusadoError(422, "O nome e o cargo cabem em uma linha.")
    if papel not in PAPEIS:
        raise DepoimentoRecusadoError(422, "Escolha o papel: acusado, testemunha ou denunciante identificado.")
    nome_cifrado, cargo_cifrado = cifra.cifrar_texto(nome), cifra.cifrar_texto(cargo)
    trilha.registrar(
        supabase, aberto.caso["id"], aberto.autor_id, "adicionou_pessoa_a_ouvir", f"pessoa a ouvir: {PAPEIS[papel]}"
    )
    return (
        supabase.table(TABELA)
        .insert(
            {
                "caso_id": aberto.caso["id"],
                "nome_cifrado": nome_cifrado,
                "cargo_cifrado": cargo_cifrado,
                "papel": papel,
                "criado_por": aberto.autor_id,
                "criado_em": relogio.agora().isoformat(),
            }
        )
        .execute()
        .data[0]
    )


def _tirar_do_bucket(supabase, caminhos: list[str]) -> None:
    for caminho in caminhos:
        if not storage.delete_file(supabase, BUCKET, caminho):
            logger.error("Arquivo de depoimento órfão no bucket do Canal: %s", caminho)


def anexar(supabase, aberto: CasoAberto, depoimento_id: str, tipo: str, recebidos: list[ArquivoRecebido]) -> dict:
    """Uma versão nova do arquivo do botão `tipo`. A anterior fica."""
    caso = aberto.caso
    depoimento = _depoimento(supabase, caso["id"], depoimento_id)
    _exigir_aberto(caso, depoimento)
    regra = TIPOS[tipo]
    if tipo != "termo_assinado" and depoimento.get("sem_gravacao_em"):
        raise DepoimentoRecusadoError(409, "Este depoimento foi registrado sem gravação.")
    if not recebidos or len(recebidos) > regra.paginas:
        raise DepoimentoRecusadoError(
            422, "Envie um arquivo." if regra.paginas == 1 else f"Envie de 1 a {regra.paginas} páginas."
        )
    content_types = [conferir_arquivo(tipo, r.nome, len(r.conteudo)) for r in recebidos]
    cifrados = [cifra.cifrar_arquivo(r.conteudo) for r in recebidos]
    anteriores = [a for a in _arquivos(supabase, [depoimento["id"]]) if a["tipo"] == tipo]
    versao = max((a["versao"] for a in anteriores), default=0) + 1
    trilha.registrar(supabase, caso["id"], aberto.autor_id, "anexou_arquivo", f"anexou {regra.rotulo}, versão {versao}")
    caminhos: list[str] = []
    for conteudo in cifrados:
        caminho = f"depoimentos/{uuid.uuid4().hex}"
        if not storage.upload_private(supabase, BUCKET, caminho, conteudo):
            _tirar_do_bucket(supabase, caminhos)
            raise DepoimentoRecusadoError(503, "O arquivo não foi guardado. Tente de novo.")
        caminhos.append(caminho)
    agora = relogio.agora().isoformat()
    linhas = [
        {
            "depoimento_id": depoimento["id"],
            "tipo": tipo,
            "versao": versao,
            "pagina": pagina,
            "storage_path": caminho,
            "content_type": content_type,
            "tamanho_bytes": len(recebido.conteudo),
            "codigo_integridade": trilha.codigo_de_integridade(recebido.conteudo),
            "enviado_por": aberto.autor_id,
            "enviado_em": agora,
        }
        for pagina, (caminho, content_type, recebido) in enumerate(
            zip(caminhos, content_types, recebidos, strict=True), 1
        )
    ]
    try:
        supabase.table(ARQUIVOS).insert(linhas).execute()
    except APIError:
        _tirar_do_bucket(supabase, caminhos)
        raise
    return {"tipo": tipo, "versao": versao}


def abrir_arquivo(supabase, aberto: CasoAberto, depoimento_id: str, arquivo_id: str) -> tuple[bytes, str]:
    """O arquivo decifrado e o content-type, depois de gravada a abertura na
    trilha. Só o arquivo DESTE depoimento, deste caso; nunca uma URL."""
    caso = aberto.caso
    depoimento = _depoimento(supabase, caso["id"], depoimento_id)
    linhas = (
        supabase.table(ARQUIVOS)
        .select("*")
        .eq("id", arquivo_id)
        .eq("depoimento_id", depoimento["id"])
        .limit(1)
        .execute()
        .data
        or []
    )
    if not linhas:
        raise DepoimentoRecusadoError(404, "Arquivo não encontrado neste depoimento.")
    arquivo = linhas[0]
    trilha.registrar(
        supabase,
        caso["id"],
        aberto.autor_id,
        "abriu_arquivo",
        f"abriu {TIPOS[arquivo['tipo']].rotulo}, versão {arquivo['versao']}",
    )
    cifrado = storage.download_file(supabase, BUCKET, arquivo["storage_path"])
    if cifrado is None:
        raise DepoimentoRecusadoError(503, "O arquivo não pôde ser aberto agora. Tente de novo.")
    return cifra.decifrar_arquivo(cifrado), arquivo["content_type"]


def marcar_item(supabase, aberto: CasoAberto, depoimento_id: str, item: str) -> None:
    """A declaração de quem conduziu, com quem marcou e quando. Uma vez
    marcada, não se desmarca nem se refaz."""
    if item not in DECLARACOES:
        raise DepoimentoRecusadoError(422, "Este item é marcado sozinho pelo aplicativo.")
    caso = aberto.caso
    depoimento = _depoimento(supabase, caso["id"], depoimento_id)
    _exigir_aberto(caso, depoimento)
    if any(m["item"] == item for m in _marcas(supabase, [depoimento["id"]])):
        raise DepoimentoRecusadoError(409, "Este item já foi marcado.")
    trilha.registrar(supabase, caso["id"], aberto.autor_id, "declarou_item_da_lista", f"declarou: {DECLARACOES[item]}")
    try:
        supabase.table(CONFERENCIA).insert(
            {
                "depoimento_id": depoimento["id"],
                "item": item,
                "marcado_por": aberto.autor_id,
                "marcado_em": relogio.agora().isoformat(),
            }
        ).execute()
    except APIError as erro:
        if getattr(erro, "code", None) == "23505":
            raise DepoimentoRecusadoError(409, "Este item já foi marcado.") from erro
        raise


def _mudar(supabase, depoimento: dict, campos: dict[str, Any]) -> dict:
    """Muda o depoimento que ainda não foi concluído; senão, recusa."""
    linhas = (
        supabase.table(TABELA).update(campos).eq("id", depoimento["id"]).is_("concluido_em", "null").execute().data
        or []
    )
    if not linhas:
        raise DepoimentoRecusadoError(409, "O depoimento mudou enquanto você agia. Abra de novo.")
    return linhas[0]


def registrar_sem_gravacao(supabase, aberto: CasoAberto, depoimento_id: str, *, motivo: str, pontos: str) -> dict:
    """A pessoa não aceitou gravação: quem conduz digita os pontos da conversa,
    que fazem as vezes da transcrição. Transcrição e áudio ficam "Não se
    aplica", com o motivo."""
    motivo, pontos = (motivo or "").strip(), (pontos or "").strip()
    if not motivo or not pontos:
        raise DepoimentoRecusadoError(422, "Escreva o motivo e os pontos da conversa.")
    if len(motivo) > _TAMANHO_DO_MOTIVO or len(pontos) > _TAMANHO_DOS_PONTOS:
        raise DepoimentoRecusadoError(422, "O texto passou do tamanho que cabe.")
    caso = aberto.caso
    depoimento = _depoimento(supabase, caso["id"], depoimento_id)
    _exigir_aberto(caso, depoimento)
    if depoimento.get("sem_gravacao_em"):
        raise DepoimentoRecusadoError(409, "Este depoimento já está registrado sem gravação.")
    if any(a["tipo"] in ("transcricao", "audio") for a in _arquivos(supabase, [depoimento["id"]])):
        raise DepoimentoRecusadoError(409, "Este depoimento já tem gravação anexada.")
    motivo_cifrado, pontos_cifrados = cifra.cifrar_texto(motivo), cifra.cifrar_texto(pontos)
    trilha.registrar(supabase, caso["id"], aberto.autor_id, "registrou_sem_gravacao", "depoimento sem gravação")
    return _mudar(
        supabase,
        depoimento,
        {
            "sem_gravacao_em": relogio.agora().isoformat(),
            "sem_gravacao_por": aberto.autor_id,
            "sem_gravacao_motivo_cifrado": motivo_cifrado,
            "pontos_cifrados": pontos_cifrados,
        },
    )


def concluir(supabase, aberto: CasoAberto, depoimento_id: str) -> dict:
    """O botão CONCLUIR DEPOIMENTO: só com os sete itens da lista."""
    caso = aberto.caso
    depoimento = _depoimento(supabase, caso["id"], depoimento_id)
    _exigir_aberto(caso, depoimento)
    motivo = (
        cifra.decifrar_texto(depoimento["sem_gravacao_motivo_cifrado"]) if depoimento.get("sem_gravacao_em") else None
    )
    recusa = _recusa(_certidoes(supabase, [depoimento["id"]]))
    lista = lista_de_conferencia(
        depoimento,
        _arquivos(supabase, [depoimento["id"]]),
        _marcas(supabase, [depoimento["id"]]),
        {},
        motivo,
        recusa_assinada=bool(recusa) and recusa["situacao"] == "assinado",
    )
    bloqueio = bloqueio_da_conclusao(lista)
    if bloqueio:
        raise DepoimentoRecusadoError(409, bloqueio)
    trilha.registrar(supabase, caso["id"], aberto.autor_id, "concluiu_depoimento", "concluiu o depoimento")
    return _mudar(supabase, depoimento, {"concluido_em": relogio.agora().isoformat(), "concluido_por": aberto.autor_id})


# ── A gravação que chega do Fireflies (issue #2603, ADR 0115) ───────────────

# O aviso do Fireflies não tem usuário: a trilha registra a escrita sem autor
# e a tela mostra "Fireflies (sistema)" (ADR 0115, decisão 13).
FIREFLIES_ANEXOU = "fireflies_anexou"
FIREFLIES_APAGOU = "fireflies_apagou"
ACOES_DO_FIREFLIES = (FIREFLIES_ANEXOU, FIREFLIES_APAGOU)
AUTOR_DO_FIREFLIES = "Fireflies (sistema)"
# O arquivo que veio do Fireflies mora nesta pasta do bucket: é por ela que a
# tarefa de quem conduz e a trilha sabem de onde ele veio.
PASTA_DO_FIREFLIES = "depoimentos/fireflies/"
_CONTENT_TYPE_DO_FIREFLIES = {"transcricao": "text/plain; charset=utf-8", "audio": "audio/mpeg"}

# As tarefas da gravação que chegou, em MINHA VEZ (ADR 0115, decisões 10 e 12).
CONFERIR_GRAVACAO = "conferir_gravacao"
ANEXAR_AUDIO_DA_GRAVACAO = "anexar_audio_da_gravacao"


def _caso_na_apuracao(supabase, caso_id: str) -> bool:
    linhas = supabase.table("conduta_casos").select("*").eq("id", caso_id).limit(1).execute().data or []
    return bool(linhas) and linhas[0].get("etapa") == "apuracao" and not linhas[0].get("encerrado_em")


def _em_aberto(supabase, depoimento_id: str) -> dict:
    linhas = supabase.table(TABELA).select("*").eq("id", depoimento_id).limit(1).execute().data or []
    if (
        not linhas
        or linhas[0].get("concluido_em")
        or linhas[0].get("sem_gravacao_em")
        or not _caso_na_apuracao(supabase, linhas[0]["caso_id"])
    ):
        raise DepoimentoRecusadoError(409, "O depoimento não recebe mais gravação.")
    return linhas[0]


def anexar_do_fireflies(supabase, depoimento_id: str, *, transcricao: bytes | None, audio: bytes | None) -> str:
    """A transcrição e o áudio que chegaram do Fireflies, cifrados, como mais
    uma versão de cada botão. Quem conduz (quem pôs a pessoa a ouvir) fica como
    quem enviou; a trilha registra o Fireflies. Devolve o id do caso."""
    depoimento = _em_aberto(supabase, depoimento_id)
    caso_id, conduz = depoimento["caso_id"], depoimento["criado_por"]
    anteriores = _arquivos(supabase, [depoimento_id])
    for tipo, conteudo in (("transcricao", transcricao), ("audio", audio)):
        if not conteudo:
            continue
        versao = max((a["versao"] for a in anteriores if a["tipo"] == tipo), default=0) + 1
        trilha.registrar(supabase, caso_id, None, FIREFLIES_ANEXOU, f"anexou {TIPOS[tipo].rotulo}, versão {versao}")
        caminho = f"{PASTA_DO_FIREFLIES}{uuid.uuid4().hex}"
        if not storage.upload_private(supabase, BUCKET, caminho, cifra.cifrar_arquivo(conteudo)):
            raise RuntimeError("o arquivo do Fireflies não foi guardado")
        try:
            supabase.table(ARQUIVOS).insert(
                {
                    "depoimento_id": depoimento_id,
                    "tipo": tipo,
                    "versao": versao,
                    "pagina": 1,
                    "storage_path": caminho,
                    "content_type": _CONTENT_TYPE_DO_FIREFLIES[tipo],
                    "tamanho_bytes": len(conteudo),
                    "codigo_integridade": trilha.codigo_de_integridade(conteudo),
                    "enviado_por": conduz,
                    "enviado_em": relogio.agora().isoformat(),
                }
            ).execute()
        except APIError:
            _tirar_do_bucket(supabase, [caminho])
            raise
    return caso_id


def marcar_gravacao_apagada(supabase, depoimento_id: str, quando: str) -> None:
    """O app marca "Apaguei a gravação de áudio da plataforma de gravação" com
    a hora em que apagou no Fireflies (ADR 0115, decisões 6 e 14). Já marcado
    (a segunda gravação do mesmo código), fica como está."""
    depoimento = _em_aberto(supabase, depoimento_id)
    if any(m["item"] == "gravacao_apagada" for m in _marcas(supabase, [depoimento_id])):
        return
    trilha.registrar(
        supabase, depoimento["caso_id"], None, FIREFLIES_APAGOU, f"declarou: {DECLARACOES['gravacao_apagada']}"
    )
    try:
        supabase.table(CONFERENCIA).insert(
            {
                "depoimento_id": depoimento_id,
                "item": "gravacao_apagada",
                "marcado_por": depoimento["criado_por"],
                "marcado_em": quando,
            }
        ).execute()
    except APIError as erro:
        if getattr(erro, "code", None) != "23505":
            raise


def tarefa_da_gravacao(supabase, caso_id: str, pessoa_id: str) -> str | None:
    """A tarefa de quem conduz um depoimento que recebeu gravação do Fireflies:
    anexar o áudio à mão quando ele não veio (passou de 300 MB), ou abrir os
    arquivos e marcar "Abri os arquivos na aplicação e estão corretos"."""
    conduzidos = {
        d["id"]: d
        for d in _do_caso(supabase, caso_id)
        if d.get("criado_por") == pessoa_id and not d.get("concluido_em") and not d.get("sem_gravacao_em")
    }
    ids = list(conduzidos)
    arquivos, marcas = _arquivos(supabase, ids), _marcas(supabase, ids)
    tarefa = None
    for dep in ids:
        do_dep = [a for a in arquivos if a["depoimento_id"] == dep]
        if not any(a["storage_path"].startswith(PASTA_DO_FIREFLIES) for a in do_dep):
            continue
        # O que veio da fila das Reuniões não tem áudio a anexar (issue #2608).
        sem_codigo = conduzidos[dep].get("audio_sem_codigo_em")
        if not sem_codigo and not any(a["tipo"] == "audio" for a in do_dep):
            return ANEXAR_AUDIO_DA_GRAVACAO
        if not any(m["depoimento_id"] == dep and m["item"] == "arquivos_corretos" for m in marcas):
            tarefa = CONFERIR_GRAVACAO
    return tarefa


def com_a_gravacao(supabase, olhar: Olhar, caso: dict, pessoa_id: str) -> Olhar:
    """O olhar da MINHA VEZ e do aviso ganha, na Apuração, a tarefa da gravação
    que chegou ao depoimento que a pessoa conduz, e, na etapa Voto, a da
    transcrição da reunião do Comitê que chegou à coordenação (issue #2604)."""
    if caso.get("etapa") == "voto" and olhar.papel == "coordenacao":
        from app.services.conduta import ata

        return replace(olhar, gravacao_chegou=ata.tarefa_da_transcricao(supabase, caso["id"]))
    if caso.get("etapa") != "apuracao" or caso.get("encerrado_em"):
        return olhar
    return replace(olhar, gravacao_chegou=tarefa_da_gravacao(supabase, caso["id"], pessoa_id))
