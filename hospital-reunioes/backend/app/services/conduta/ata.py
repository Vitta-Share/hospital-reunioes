"""A ata de deliberação e a reunião do Comitê de Conduta (issue #1834;
especificação, seções 6.3, 6.4, 6.7, 7.3, 8 e Anexo D; ADR 0097, decisão 7).

Na etapa Voto, fechada a rodada com maioria, a coordenação toca em GERAR ATA,
e o agente do Anexo D redige a ata: no rito Rápido, do relatório de apuração e
dos votos; no Completo, também da transcrição da reunião do Comitê, que a
coordenação anexa na etapa Voto pelo botão próprio (sem seletor de tipo). O
áudio da reunião não é anexado em nenhum momento.

A parte que decide é do aplicativo, nunca do agente: a deliberação (resultado,
por maioria ou unanimidade), a medida da maioria e os votos de cada membro
saem dos votos registrados. O agente escreve o resto (resumo, provas, defesa,
fundamentos, correção de processo e encaminhamentos) e os "Pontos a
confirmar", que são Sugestão e ficam fora da ata: ali entra a divergência
entre a transcrição e os votos registrados. Nenhum nome vai ao agente: os
nomes viram marcadores na ida e voltam aqui (`marcadores`).

A ata vai à ClickSign para os três votantes, e a cópia assinada volta para a
trilha (`assinaturas`). No Completo, "CONCLUIR REUNIÃO" só libera com os quatro
itens da lista, e ao concluir a transcrição sai do banco e do bucket, com a
eliminação na trilha. O banco tem as mesmas travas (migration 221).
"""

from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime
from typing import Any

from postgrest.exceptions import APIError

from app.config import settings
from app.services import agente_de_texto, relogio, storage
from app.services.agente_de_texto import AgenteDeTextoError
from app.services.conduta import assinaturas, cifra, depoimentos, membros, relatorio, trilha
from app.services.conduta.marcadores import Marcacao
from app.services.conduta.portao import CasoAberto
from app.utils.text_sanitizer import sanitizar_estrutura

logger = logging.getLogger(__name__)

ATAS = "conduta_atas"
TRANSCRICOES = "conduta_reuniao_transcricoes"
CONFERENCIA = "conduta_reuniao_conferencia"
BUCKET = depoimentos.BUCKET
PROMPT_DA_ATA = "conduta_ata_de_deliberacao"

_MB = 1024 * 1024
# A transcrição, como a do depoimento. Nenhum tipo de áudio entra (7.3).
CONTENT_TYPES_DA_TRANSCRICAO = dict(depoimentos.TIPOS["transcricao"].content_types)
LIMITE_DA_TRANSCRICAO = 20 * _MB
RECUSA_DA_TRANSCRICAO = "Envie a transcrição em TXT, VTT, DOCX ou PDF. O áudio da reunião não é anexado."

# A lista de conferência da reunião (especificação, 7.3), na ordem da tela.
ITENS_DA_REUNIAO = (
    ("transcricao", "Transcrição anexada"),
    ("ata_assinada", "Ata assinada pelos três"),
    ("gravacao_apagada", "Apaguei a gravação de áudio da plataforma de gravação"),
    ("arquivos_apagados", "Apaguei os arquivos do computador e do celular"),
)
AUTOMATICOS = ("transcricao", "ata_assinada")
DECLARACOES = {item: rotulo for item, rotulo in ITENS_DA_REUNIAO if item not in AUTOMATICOS}

RITOS = {"rapido": "Rápido", "completo": "Completo"}
_TAMANHO_DO_MATERIAL = 60000
_TAMANHO_DO_TEXTO = 3000
_ITENS = 30
MAX_TOKENS = 4096
TEMPO_LIMITE_S = 120.0
NAO_DEVOLVEU_A_ATA = "O agente não devolveu a ata. Gere de novo."


class AtaRecusadaError(Exception):
    """A ação não pode acontecer agora. `status` vai para a resposta, e a
    mensagem diz o motivo numa linha."""

    def __init__(self, status: int, mensagem: str):
        super().__init__(mensagem)
        self.status = status
        self.mensagem = mensagem


# ── Leituras ────────────────────────────────────────────────────────────────


def _versoes(supabase, caso_id: str) -> list[dict]:
    linhas = supabase.table(ATAS).select("*").eq("caso_id", caso_id).execute().data or []
    return sorted(linhas, key=lambda v: v["versao"])


def _assinaturas_da_ata(supabase, caso_id: str) -> list[dict]:
    linhas = (
        supabase.table(assinaturas.TABELA)
        .select("*")
        .eq("tipo", assinaturas.ATA_DE_DELIBERACAO)
        .eq("caso_id", caso_id)
        .execute()
        .data
    ) or []
    return sorted(linhas, key=lambda a: str(a.get("created_at") or ""))


def _assinatura_da_versao(supabase, caso_id: str, ata_id: str) -> dict | None:
    vivas = [
        a
        for a in _assinaturas_da_ata(supabase, caso_id)
        if a.get("ata_id") == ata_id and a.get("situacao") != "cancelado"
    ]
    return vivas[-1] if vivas else None


def _vale(versao: dict, situacao_do_voto) -> bool:
    """A versão saiu dos votos que contam hoje: a mesma rodada, fechada, e os
    mesmos três votantes. Impedimento ou Citado depois dos votos, ou a
    rodada que muda, tiram a ata de valer (migration 221)."""
    return (
        situacao_do_voto.fechada
        and versao.get("rodada") == situacao_do_voto.rodada
        and set(versao.get("votantes") or ()) == set(situacao_do_voto.votantes)
    )


def ata_em_dia(supabase, caso: dict, situacao_do_voto=None) -> dict | None:
    """A última versão da ata, se os votos dela ainda valem; senão None."""
    from app.services.conduta import voto

    versoes = _versoes(supabase, caso["id"])
    if not versoes:
        return None
    situacao_do_voto = situacao_do_voto or voto.situacao(supabase, caso)
    return versoes[-1] if _vale(versoes[-1], situacao_do_voto) else None


def ata_assinada(supabase, caso: dict, situacao_do_voto=None) -> bool:
    """A última versão da ata do caso, com os votos dela valendo, assinada
    pelos três votantes."""
    versao = ata_em_dia(supabase, caso, situacao_do_voto)
    if not versao:
        return False
    assinatura = _assinatura_da_versao(supabase, caso["id"], versao["id"])
    return bool(assinatura) and assinatura["situacao"] == "assinado"


def _na_clicksign(supabase, caso_id: str, versao: dict | None) -> bool:
    assinatura = _assinatura_da_versao(supabase, caso_id, versao["id"]) if versao else None
    return bool(assinatura) and assinatura["situacao"] == "enviado"


def _transcricoes(supabase, caso_id: str) -> list[dict]:
    linhas = supabase.table(TRANSCRICOES).select("*").eq("caso_id", caso_id).execute().data or []
    return sorted(linhas, key=lambda t: t["versao"])


def _marcas(supabase, caso_id: str) -> list[dict]:
    return supabase.table(CONFERENCIA).select("*").eq("caso_id", caso_id).execute().data or []


def _completo(caso: dict) -> bool:
    return caso.get("rito") == "completo"


def lista_da_reuniao(
    supabase, caso: dict, situacao_do_voto, nomes: dict[str, str] | None = None
) -> list[dict[str, Any]]:
    """Os quatro itens, cada um `feito` ou `pendente`. O feito diz quem e
    quando. Depois de eliminada, a transcrição segue contando como anexada."""
    nomes = nomes or {}
    transcricoes = _transcricoes(supabase, caso["id"])
    por_item = {m["item"]: m for m in _marcas(supabase, caso["id"])}
    lista = []
    for item, rotulo in ITENS_DA_REUNIAO:
        linha: dict[str, Any] = {
            "item": item,
            "rotulo": rotulo,
            "automatico": item in AUTOMATICOS,
            "estado": "pendente",
        }
        if item == "transcricao":
            if transcricoes:
                ultima = transcricoes[-1]
                linha.update(
                    estado="feito", marcado_por=nomes.get(ultima["enviado_por"], ""), marcado_em=ultima["enviado_em"]
                )
            elif caso.get("transcricao_eliminada_em"):
                linha.update(estado="feito")
        elif item == "ata_assinada":
            if ata_assinada(supabase, caso, situacao_do_voto):
                linha.update(estado="feito")
        elif item in por_item:
            marca = por_item[item]
            linha.update(
                estado="feito", marcado_por=nomes.get(marca["marcado_por"], ""), marcado_em=marca["marcado_em"]
            )
        lista.append(linha)
    return lista


def _bloqueio_da_lista(lista: list[dict]) -> str | None:
    faltam = [i["rotulo"] for i in lista if i["estado"] == "pendente"]
    return f"Falta marcar: {', '.join(faltam)}." if faltam else None


def bloqueio_da_geracao(supabase, aberto: CasoAberto, situacao_do_voto) -> str | None:
    """O motivo de a ata ainda não poder ser gerada, numa linha, ou None."""
    from app.services.conduta import voto

    caso = aberto.caso
    if aberto.pessoa.papel != "coordenacao":
        return "Só a coordenação gera a ata."
    if not situacao_do_voto.fechada:
        return "A ata sai dos votos registrados: faltam votos."
    apuracao = voto.apurar([voto._conteudo(v) for v in situacao_do_voto.da_rodada(situacao_do_voto.rodada)])
    if not apuracao.tem_maioria:
        return "Não houve maioria. A ata espera a nova rodada de voto."
    if _completo(caso) and not caso.get("reuniao_concluida_em") and not _transcricoes(supabase, caso["id"]):
        return "Anexe a transcrição da reunião do Comitê antes de gerar a ata."
    em_dia = ata_em_dia(supabase, caso, situacao_do_voto)
    if ata_assinada(supabase, caso, situacao_do_voto):
        return "A ata já foi assinada pelos três."
    if _na_clicksign(supabase, caso["id"], em_dia):
        return "A ata está na ClickSign, à espera da assinatura dos três: ela não é gerada de novo."
    return None


def _ata_da_versao(versao: dict) -> dict[str, Any]:
    ata = json.loads(cifra.decifrar_texto(versao["ata_cifrada"]))
    pontos = json.loads(cifra.decifrar_texto(versao["pontos_cifrados"])) if versao.get("pontos_cifrados") else []
    return {**ata, "versao": versao["versao"], "pontos": {"rotulo": "Sugestão", "itens": pontos}}


def _eliminar_se_falta(supabase, caso: dict) -> None:
    if caso.get("reuniao_concluida_em") and _transcricoes(supabase, caso["id"]):
        eliminar_transcricao_da_reuniao(supabase, caso)


def para_a_tela(supabase, aberto: CasoAberto, situacao_do_voto) -> dict:
    """A ata e, no rito Completo, a reunião do Comitê, para quem abre o caso."""
    caso = aberto.caso
    em_voto = caso.get("etapa") == "voto" and not caso.get("resultado") and not caso.get("encerrado_em")
    coordena = aberto.pessoa.papel == "coordenacao"
    versoes = _versoes(supabase, caso["id"])
    # A ata só aparece enquanto os votos dela valem (ou depois de concluída a
    # votação): a rodada reaberta por impedimento ou Citado esconde os votos
    # dos outros, e a ata, que os traz, também.
    ultima = versoes[-1] if caso.get("resultado") and versoes else ata_em_dia(supabase, caso, situacao_do_voto)
    ata = None
    if ultima:
        ata = _ata_da_versao(ultima)
        assinatura = _assinatura_da_versao(supabase, caso["id"], ultima["id"])
        ata["assinatura"] = (
            {
                "situacao": assinatura["situacao"],
                "erro": assinatura.get("erro"),
                "assinado_em": assinatura.get("assinado_em"),
                "tem_copia": bool(assinatura.get("arquivo_assinado_path")),
            }
            if assinatura
            else None
        )
    bloqueio = bloqueio_da_geracao(supabase, aberto, situacao_do_voto) if em_voto else None
    assinada = ata_assinada(supabase, caso, situacao_do_voto)
    saida: dict[str, Any] = {
        "ata": {
            "documento": ata,
            "pode_gerar": em_voto and bloqueio is None,
            "bloqueio_da_geracao": bloqueio,
            "pode_enviar": em_voto and coordena and ata is not None and not assinada,
        },
        "reuniao": None,
    }
    if _completo(caso):
        _eliminar_se_falta(supabase, caso)
        transcricoes = _transcricoes(supabase, caso["id"])
        marcas = _marcas(supabase, caso["id"])
        nomes = membros.nomes(
            supabase,
            sorted(
                {t["enviado_por"] for t in transcricoes}
                | {m["marcado_por"] for m in marcas}
                | ({caso["reuniao_concluida_por"]} if caso.get("reuniao_concluida_por") else set())
            ),
        )
        lista = lista_da_reuniao(supabase, caso, situacao_do_voto, nomes)
        aberta = em_voto and not caso.get("reuniao_concluida_em")
        falta = _bloqueio_da_lista(lista)
        saida["reuniao"] = {
            "transcricoes": [
                {"versao": t["versao"], "enviado_em": t["enviado_em"], "enviado_por": nomes.get(t["enviado_por"], "")}
                for t in reversed(transcricoes)
            ],
            "lista": lista,
            "pode_anexar": aberta and coordena,
            "pode_marcar": aberta and coordena,
            "pode_concluir": aberta and coordena and falta is None,
            "bloqueio_da_conclusao": (falta if coordena else "Só a coordenação conclui a reunião.") if aberta else None,
            "concluida_em": caso.get("reuniao_concluida_em"),
            # O Código da gravação vale até "CONCLUIR REUNIÃO" (ADR 0115, decisão 2).
            "codigo_gravacao": None if caso.get("reuniao_concluida_em") else caso.get("reuniao_codigo_gravacao"),
            "concluida_por": nomes.get(caso.get("reuniao_concluida_por") or "", "") or None,
            "transcricao_eliminada_em": caso.get("transcricao_eliminada_em"),
        }
    return saida


# ── A reunião do Comitê (rito Completo) ─────────────────────────────────────


def _exigir_voto(caso: dict) -> None:
    if caso.get("etapa") != "voto" or caso.get("encerrado_em") or caso.get("resultado"):
        raise AtaRecusadaError(409, "A ata e a reunião do Comitê são da etapa Voto.")


def _exigir_coordenacao(aberto: CasoAberto, mensagem: str) -> None:
    if aberto.pessoa.papel != "coordenacao":
        raise AtaRecusadaError(403, mensagem)


def _exigir_reuniao_aberta(aberto: CasoAberto) -> None:
    caso = aberto.caso
    _exigir_voto(caso)
    if not _completo(caso):
        raise AtaRecusadaError(409, "No rito Rápido não há reunião do Comitê.")
    if caso.get("reuniao_concluida_em"):
        raise AtaRecusadaError(409, "A reunião do Comitê já foi concluída.")
    _exigir_coordenacao(aberto, "Só a coordenação cuida da reunião do Comitê.")


def conferir_transcricao(nome: str, tamanho: int) -> str:
    """O content-type pela extensão (nunca pelo que o navegador declarou)."""
    nome = (nome or "").strip()
    extensao = nome[nome.rfind(".") :].lower() if "." in nome else ""
    if extensao not in CONTENT_TYPES_DA_TRANSCRICAO:
        raise AtaRecusadaError(422, RECUSA_DA_TRANSCRICAO)
    if tamanho <= 0:
        raise AtaRecusadaError(422, "O arquivo está vazio.")
    if tamanho > LIMITE_DA_TRANSCRICAO:
        raise AtaRecusadaError(413, f"O arquivo passa de {LIMITE_DA_TRANSCRICAO // _MB} MB.")
    return CONTENT_TYPES_DA_TRANSCRICAO[extensao]


def anexar_transcricao_da_reuniao(supabase, aberto: CasoAberto, nome: str, conteudo: bytes) -> dict:
    """ANEXAR TRANSCRIÇÃO DA REUNIÃO DO COMITÊ: cifrada no bucket do Canal.
    Uma versão nova não apaga a anterior até a reunião ser concluída."""
    _exigir_reuniao_aberta(aberto)
    caso = aberto.caso
    content_type = conferir_transcricao(nome, len(conteudo))
    cifrado = cifra.cifrar_arquivo(conteudo)
    versao = max((t["versao"] for t in _transcricoes(supabase, caso["id"])), default=0) + 1
    trilha.registrar(
        supabase,
        caso["id"],
        aberto.autor_id,
        "anexou_arquivo",
        f"anexou a transcrição da reunião do Comitê, versão {versao}",
    )
    caminho = f"reunioes/{uuid.uuid4().hex}"
    if not storage.upload_private(supabase, BUCKET, caminho, cifrado):
        raise AtaRecusadaError(503, "O arquivo não foi guardado. Tente de novo.")
    try:
        supabase.table(TRANSCRICOES).insert(
            {
                "caso_id": caso["id"],
                "versao": versao,
                "storage_path": caminho,
                "content_type": content_type,
                "tamanho_bytes": len(conteudo),
                "enviado_por": aberto.autor_id,
                "enviado_em": relogio.agora().isoformat(),
            }
        ).execute()
    except APIError:
        if not storage.delete_file(supabase, BUCKET, caminho):
            logger.error("Transcrição da reunião órfã no bucket do Canal: %s", caminho)
        raise
    return {"versao": versao}


def marcar_item_da_reuniao(supabase, aberto: CasoAberto, item: str) -> None:
    """A declaração da coordenação, com quem marcou e quando. Não se desfaz."""
    if item not in DECLARACOES:
        raise AtaRecusadaError(422, "Este item é marcado sozinho pelo aplicativo.")
    _exigir_reuniao_aberta(aberto)
    caso = aberto.caso
    if any(m["item"] == item for m in _marcas(supabase, caso["id"])):
        raise AtaRecusadaError(409, "Este item já foi marcado.")
    trilha.registrar(
        supabase, caso["id"], aberto.autor_id, "declarou_item_da_reuniao", f"declarou: {DECLARACOES[item]}"
    )
    try:
        supabase.table(CONFERENCIA).insert(
            {
                "caso_id": caso["id"],
                "item": item,
                "marcado_por": aberto.autor_id,
                "marcado_em": relogio.agora().isoformat(),
            }
        ).execute()
    except APIError as erro:
        if getattr(erro, "code", None) == "23505":
            raise AtaRecusadaError(409, "Este item já foi marcado.") from erro
        raise


def eliminar_transcricao_da_reuniao(supabase, caso: dict) -> None:
    """Concluída a reunião, a transcrição sai do bucket e do banco, e a
    eliminação fica na trilha. Pode rodar de novo: o que o bucket não apagou
    fica na tabela para a próxima vez, e a trilha não repete."""
    transcricoes = _transcricoes(supabase, caso["id"])
    if not transcricoes:
        return
    ja = (
        supabase.table("conduta_trilha")
        .select("seq")
        .eq("caso_id", caso["id"])
        .eq("acao", "eliminou_transcricao")
        .limit(1)
        .execute()
        .data
    )
    if not ja:
        trilha.registrar(
            supabase,
            caso["id"],
            None,
            "eliminou_transcricao",
            f"transcrição da reunião do Comitê eliminada do banco e do bucket ({len(transcricoes)} versão(ões))",
        )
    sobrou = False
    for transcricao in transcricoes:
        if not storage.delete_file(supabase, BUCKET, transcricao["storage_path"]):
            logger.error("Transcrição da reunião não saiu do bucket do Canal: %s", transcricao["storage_path"])
            sobrou = True
            continue
        supabase.table(TRANSCRICOES).delete().eq("id", transcricao["id"]).execute()
    if not sobrou:
        agora = relogio.agora().isoformat()
        supabase.table("conduta_casos").update({"transcricao_eliminada_em": agora}).eq("id", caso["id"]).execute()
        caso["transcricao_eliminada_em"] = agora


def concluir_reuniao(supabase, aberto: CasoAberto) -> dict:
    """CONCLUIR REUNIÃO: só com os quatro itens. Concluída, a transcrição é
    eliminada."""
    from app.services.conduta import voto

    _exigir_reuniao_aberta(aberto)
    caso = aberto.caso
    falta = _bloqueio_da_lista(lista_da_reuniao(supabase, caso, voto.situacao_em_dia(supabase, caso)))
    if falta:
        raise AtaRecusadaError(409, falta)
    trilha.registrar(supabase, caso["id"], aberto.autor_id, "concluiu_reuniao", "concluiu a reunião do Comitê")
    agora = relogio.agora().isoformat()
    linhas = (
        supabase.table("conduta_casos")
        .update({"reuniao_concluida_em": agora, "reuniao_concluida_por": aberto.autor_id})
        .eq("id", caso["id"])
        .is_("reuniao_concluida_em", "null")
        .execute()
        .data
    ) or []
    if not linhas:
        raise AtaRecusadaError(409, "O caso mudou enquanto você agia. Abra de novo.")
    caso.update({"reuniao_concluida_em": agora, "reuniao_concluida_por": aberto.autor_id})
    eliminar_transcricao_da_reuniao(supabase, caso)
    return linhas[0]


# ── A transcrição que chega do Fireflies (issue #2604, ADR 0115) ────────────

# A transcrição que veio do Fireflies mora nesta pasta do bucket: é por ela que
# a tarefa da coordenação sabe que a transcrição chegou sozinha.
PASTA_DO_FIREFLIES = "reunioes/fireflies/"
# A tarefa da coordenação em MINHA VEZ (ADR 0115, decisões 4, 5 e 10).
GERAR_ATA_DA_TRANSCRICAO = "gerar_ata_da_transcricao"


def _reuniao_em_aberto(caso: dict) -> bool:
    """A mesma trava do banco (migration 221): etapa Voto do rito Completo,
    sem resultado e antes de concluída a reunião."""
    return (
        caso.get("etapa") == "voto"
        and not caso.get("resultado")
        and not caso.get("encerrado_em")
        and _completo(caso)
        and not caso.get("reuniao_concluida_em")
    )


def _caso_inteiro(supabase, caso_id: str) -> dict | None:
    linhas = supabase.table("conduta_casos").select("*").eq("id", caso_id).limit(1).execute().data or []
    return linhas[0] if linhas else None


def _quem_coordena(supabase) -> str:
    """A coordenação vigente fica como quem enviou: o aviso do Fireflies não
    tem usuário, e a trilha registra o Fireflies (ADR 0115, decisão 13)."""
    hoje = relogio.hoje()
    comite_id = membros.id_do_comite(supabase)
    ids = sorted(
        p["participante_id"]
        for p in (membros.participacoes(supabase, comite_id) if comite_id else [])
        if p["papel"] == "coordenacao" and membros.situacao(p, hoje) == "vigente"
    )
    if not ids:
        raise RuntimeError("o Comitê está sem coordenação vigente")
    return ids[0]


def anexar_do_fireflies(supabase, caso_id: str, texto: str) -> None:
    """Só o texto da reunião do Comitê, cifrado, como mais uma versão da
    transcrição da reunião. O áudio da reunião nunca entra (decisão 4)."""
    caso = _caso_inteiro(supabase, caso_id)
    if not caso or not _reuniao_em_aberto(caso):
        raise AtaRecusadaError(409, "A reunião do Comitê não recebe mais transcrição.")
    if not texto:
        raise AtaRecusadaError(422, "A gravação chegou sem texto.")
    conteudo = texto.encode("utf-8")
    versao = max((t["versao"] for t in _transcricoes(supabase, caso_id)), default=0) + 1
    coordena = _quem_coordena(supabase)
    trilha.registrar(
        supabase,
        caso_id,
        None,
        depoimentos.FIREFLIES_ANEXOU,
        f"anexou a transcrição da reunião do Comitê, versão {versao}",
    )
    caminho = f"{PASTA_DO_FIREFLIES}{uuid.uuid4().hex}"
    if not storage.upload_private(supabase, BUCKET, caminho, cifra.cifrar_arquivo(conteudo)):
        raise RuntimeError("a transcrição do Fireflies não foi guardada")
    try:
        supabase.table(TRANSCRICOES).insert(
            {
                "caso_id": caso_id,
                "versao": versao,
                "storage_path": caminho,
                "content_type": CONTENT_TYPES_DA_TRANSCRICAO[".txt"],
                "tamanho_bytes": len(conteudo),
                "enviado_por": coordena,
                "enviado_em": relogio.agora().isoformat(),
            }
        ).execute()
    except APIError:
        if not storage.delete_file(supabase, BUCKET, caminho):
            logger.error("Transcrição da reunião órfã no bucket do Canal: %s", caminho)
        raise


def tarefa_da_transcricao(supabase, caso_id: str) -> str | None:
    """A tarefa da coordenação quando a transcrição da reunião chegou do
    Fireflies: gerar a ata. Sai quando uma versão da ata nasce depois da
    última transcrição que chegou, ou quando a reunião deixa a etapa Voto."""
    caso = _caso_inteiro(supabase, caso_id)
    if not caso or not _reuniao_em_aberto(caso):
        return None
    chegadas = [
        datetime.fromisoformat(t["enviado_em"])
        for t in _transcricoes(supabase, caso_id)
        if t["storage_path"].startswith(PASTA_DO_FIREFLIES)
    ]
    if not chegadas:
        return None
    ultima = max(chegadas)
    if any(
        v.get("criado_em") and datetime.fromisoformat(v["criado_em"]) >= ultima for v in _versoes(supabase, caso_id)
    ):
        return None
    return GERAR_ATA_DA_TRANSCRICAO


def marcar_gravacao_apagada(supabase, caso_id: str, quando: str) -> None:
    """O app marca "Apaguei a gravação de áudio da plataforma de gravação" da
    reunião com a hora em que apagou no Fireflies (ADR 0115, decisões 6 e 14).
    Já marcado (a segunda gravação ou a coordenação antes), fica como está."""
    if any(m["item"] == "gravacao_apagada" for m in _marcas(supabase, caso_id)):
        return
    trilha.registrar(
        supabase, caso_id, None, depoimentos.FIREFLIES_APAGOU, f"declarou: {DECLARACOES['gravacao_apagada']}"
    )
    try:
        supabase.table(CONFERENCIA).insert(
            {
                "caso_id": caso_id,
                "item": "gravacao_apagada",
                "marcado_por": _quem_coordena(supabase),
                "marcado_em": quando,
            }
        ).execute()
    except APIError as erro:
        if getattr(erro, "code", None) != "23505":
            raise


# ── O agente (Anexo D) ──────────────────────────────────────────────────────


def _texto_da_transcricao(supabase, transcricao: dict) -> str:
    from app.services.transcricao_extractor import extrair_texto

    cifrado = storage.download_file(supabase, BUCKET, transcricao["storage_path"])
    if cifrado is None:
        raise AtaRecusadaError(503, "A transcrição não pôde ser aberta agora. Tente de novo.")
    conteudo = cifra.decifrar_arquivo(cifrado)
    if transcricao["content_type"].startswith("text/"):
        return conteudo.decode("utf-8", errors="replace").strip()
    extensao = ".pdf" if transcricao["content_type"] == "application/pdf" else ".docx"
    try:
        return extrair_texto(f"transcricao{extensao}", conteudo)[0]
    except ValueError as erro:
        raise AtaRecusadaError(422, f"A transcrição não pôde ser lida: {erro}") from erro


def _rotulo_do_voto(conteudo: dict) -> tuple[str, str | None]:
    from app.services.conduta import voto

    return voto.RESULTADOS[conteudo["resultado"]], voto._rotulo_da_medida(
        conteudo.get("medida"), conteudo.get("dias_de_suspensao")
    )


def _parte_do_aplicativo(supabase, caso: dict, situacao_do_voto) -> dict[str, Any]:
    """O que a ata diz e o agente não escreve: quem estava, a deliberação, a
    medida e cada voto, como foram registrados no aplicativo."""
    from app.services.conduta import voto

    votos = situacao_do_voto.da_rodada(situacao_do_voto.rodada)
    conteudos = [voto._conteudo(v) for v in votos]
    apuracao = voto.apurar(conteudos)
    atribuicoes = supabase.table("conduta_atribuicoes").select("*").eq("caso_id", caso["id"]).execute().data or []
    impedidos = [a["participante_id"] for a in atribuicoes if a.get("impedido_em")]
    suplentes = [
        a["participante_id"]
        for a in atribuicoes
        if a.get("motivo") == "suplente_convocado"
        and not a.get("revogada_em")
        and a["participante_id"] in situacao_do_voto.votantes
    ]
    nomes = membros.nomes(supabase, sorted(set(situacao_do_voto.votantes) | set(impedidos) | set(suplentes)))
    unanime = len({c["resultado"] for c in conteudos}) == 1
    registrados = []
    for linha, conteudo in zip(votos, conteudos, strict=True):
        resultado, medida = _rotulo_do_voto(conteudo)
        registrados.append(
            {
                "membro": nomes.get(linha["participante_id"], ""),
                "resultado": resultado,
                "medida": medida,
                "justificativa": conteudo["justificativa"],
            }
        )
    return {
        "identificacao": {
            "rito": RITOS.get(caso.get("rito") or "", caso.get("rito") or ""),
            "data": relogio.hoje().strftime("%d/%m/%Y"),
            "presentes": [
                nomes.get(pid, "") for pid in sorted(situacao_do_voto.votantes, key=lambda p: nomes.get(p, ""))
            ],
            "impedimentos": [nomes.get(pid, "") for pid in impedidos],
            "suplentes": [nomes.get(pid, "") for pid in suplentes],
        },
        "deliberacao": f"{voto.RESULTADOS[apuracao.resultado]}, {'por unanimidade' if unanime else 'por maioria'}",
        "medida": voto._rotulo_da_medida(apuracao.medida, apuracao.dias_de_suspensao),
        "votos": registrados,
    }


def _mensagem_da_ata(
    supabase, caso: dict, situacao_do_voto, parte: dict, transcricao: str | None, marcacao: Marcacao
) -> str:
    from app.services.conduta import termo_de_declaracao, trava

    nomes = termo_de_declaracao._nomes_do_caso(supabase, caso)
    nomes += [n for n in parte["identificacao"]["presentes"] + parte["identificacao"]["suplentes"] if n]

    def marcar(texto: str) -> str:
        return marcacao.marcar(texto, nomes)

    ident = parte["identificacao"]
    partes = [
        f"Rito: {ident['rito']}.",
        f"Membros votantes presentes: {', '.join(marcar(n) for n in ident['presentes'])}.",
    ]
    versoes = relatorio._versoes(supabase, caso["id"], "relatorio")
    if versoes:
        texto = cifra.decifrar_texto(versoes[-1]["texto_cifrado"])[:_TAMANHO_DO_MATERIAL]
        partes.append(f"<relatorio_de_apuracao>\n{marcar(texto)}\n</relatorio_de_apuracao>")
    votos = [
        f'<voto membro="{marcar(v["membro"])}" resultado="{v["resultado"]}" medida="{v["medida"] or "sem medida"}">\n'
        f"{marcar(v['justificativa'])}\n</voto>"
        for v in parte["votos"]
    ]
    partes.append(
        "<votos_registrados_no_aplicativo>\n"
        + "\n".join(votos)
        + f"\nDeliberação pelos votos registrados: {parte['deliberacao']}."
        + (f"\nMedida da maioria: {parte['medida']}." if parte["medida"] else "")
        + "\n</votos_registrados_no_aplicativo>"
    )
    por_item, acusado_ouvido = trava._situacao_dos_itens(supabase, caso, situacao_do_voto)
    situacao_da_trava = []
    for item, rotulo in trava.ITENS:
        confirmado = len(por_item[item]) >= trava._confirmacoes_precisas(item, acusado_ouvido)
        situacao_da_trava.append(f"- {rotulo}: {'confirmado' if confirmado else 'em aberto'}")
    partes.append("<trava_de_robustez>\n" + "\n".join(situacao_da_trava) + "\n</trava_de_robustez>")
    if transcricao is None and caso.get("rito") == "completo":
        partes.append(
            "A reunião do Comitê já foi concluída e a transcrição, eliminada. "
            "A ata sai do relatório de apuração e dos votos."
        )
    elif transcricao is None:
        partes.append("Não houve reunião: o rito é Rápido. A ata sai do relatório de apuração e dos votos.")
    else:
        partes.append(
            f"<transcricao_da_reuniao>\n{marcar(transcricao[:_TAMANHO_DO_MATERIAL])}\n</transcricao_da_reuniao>"
        )
    return "\n\n".join(partes)


def _texto(valor: Any, marcacao: Marcacao) -> str:
    return marcacao.devolver(" ".join(str(valor or "").split()))[:_TAMANHO_DO_TEXTO]


def _lista(valor: Any, marcacao: Marcacao) -> list[str]:
    if not isinstance(valor, list):
        return []
    return [_texto(item, marcacao) for item in valor if isinstance(item, str) and item.strip()][:_ITENS]


def _parte_do_agente_da_ata(objeto: dict, marcacao: Marcacao) -> tuple[dict[str, Any], list[str]]:
    """O que o agente escreve, com os nomes de volta. Qualquer outra chave que
    ele devolva (um resultado, um voto) é ignorada: a decisão é do aplicativo."""
    escrito = {
        "resumo": _texto(objeto.get("resumo"), marcacao),
        "provas": _lista(objeto.get("provas"), marcacao),
        "defesa": _texto(objeto.get("defesa"), marcacao),
        "fundamentos": _texto(objeto.get("fundamentos"), marcacao),
        "correcao": _lista(objeto.get("correcao"), marcacao),
        "encaminhamentos": _lista(objeto.get("encaminhamentos"), marcacao),
    }
    if not escrito["resumo"] or not escrito["fundamentos"]:
        raise ValueError("a resposta veio sem resumo ou sem fundamentos")
    return escrito, _lista(objeto.get("pontos_a_confirmar"), marcacao)


def gerar_ata_de_deliberacao(supabase, aberto: CasoAberto) -> dict:
    """GERAR ATA: o agente do Anexo D redige, e a ata entra como versão nova.
    Roda no executor da IA."""
    from app.services.conduta import voto

    caso = aberto.caso
    _exigir_voto(caso)
    atual = voto.situacao_em_dia(supabase, caso)
    bloqueio = bloqueio_da_geracao(supabase, aberto, atual)
    if bloqueio:
        raise AtaRecusadaError(403 if aberto.pessoa.papel != "coordenacao" else 409, bloqueio)
    parte = _parte_do_aplicativo(supabase, caso, atual)
    transcricoes = _transcricoes(supabase, caso["id"]) if _completo(caso) else []
    transcricao = _texto_da_transcricao(supabase, transcricoes[-1]) if transcricoes else None
    marcacao = Marcacao()
    mensagem = _mensagem_da_ata(supabase, caso, atual, parte, transcricao, marcacao)
    try:
        objeto = agente_de_texto.pedir_json(
            PROMPT_DA_ATA,
            mensagem,
            modelo=settings.conduta_agente_modelo,
            max_tokens=MAX_TOKENS,
            tempo_limite=TEMPO_LIMITE_S,
        )
    except AgenteDeTextoError as erro:
        raise AtaRecusadaError(*relatorio.recusa_do_agente(erro, NAO_DEVOLVEU_A_ATA)) from erro
    try:
        escrito, pontos = _parte_do_agente_da_ata(objeto, marcacao)
    except (ValueError, KeyError, TypeError) as exc:
        raise AtaRecusadaError(502, NAO_DEVOLVEU_A_ATA) from exc
    ata = sanitizar_estrutura({**parte, **escrito})
    pontos = sanitizar_estrutura(pontos)
    versao = max((v["versao"] for v in _versoes(supabase, caso["id"])), default=0) + 1
    ata_cifrada = cifra.cifrar_texto(json.dumps(ata, ensure_ascii=False))
    pontos_cifrados = cifra.cifrar_texto(json.dumps(pontos, ensure_ascii=False)) if pontos else None
    # A versão de votos que não valem mais sai da ClickSign antes da nova.
    assinaturas.cancelar_atas_abertas(supabase, caso["id"])
    trilha.registrar(
        supabase, caso["id"], aberto.autor_id, "gerou_ata", f"ata de deliberação, versão {versao}, pelo agente"
    )
    try:
        return (
            supabase.table(ATAS)
            .insert(
                {
                    "caso_id": caso["id"],
                    "versao": versao,
                    "rodada": atual.rodada,
                    "votantes": sorted(atual.votantes),
                    "ata_cifrada": ata_cifrada,
                    "pontos_cifrados": pontos_cifrados,
                    "autor_id": aberto.autor_id,
                    "criado_em": relogio.agora().isoformat(),
                }
            )
            .execute()
            .data[0]
        )
    except APIError as erro:
        if getattr(erro, "code", None) == "23505":
            raise AtaRecusadaError(409, "A ata mudou enquanto você agia. Abra de novo.") from erro
        raise


# ── A assinatura dos três votantes ──────────────────────────────────────────


def enviar_para_assinatura(supabase, aberto: CasoAberto) -> dict:
    """A última versão da ata vai à ClickSign para os três votantes."""
    from app.services.conduta import voto

    caso = aberto.caso
    _exigir_voto(caso)
    _exigir_coordenacao(aberto, "Só a coordenação envia a ata para assinatura.")
    if not _versoes(supabase, caso["id"]):
        raise AtaRecusadaError(409, "Gere a ata antes de enviar para assinatura.")
    atual = voto.situacao_em_dia(supabase, caso)
    votantes = atual.votantes
    if len(votantes) < voto.VOTANTES:
        raise AtaRecusadaError(409, "Falta membro votante no caso: o impedido ainda não tem suplente.")
    if not atual.fechada:
        raise AtaRecusadaError(409, "A rodada de voto está aberta: a ata espera os três votos.")
    ultima = ata_em_dia(supabase, caso, atual)
    if not ultima:
        raise AtaRecusadaError(409, "Os votos mudaram depois da ata. Gere a ata de novo.")
    if ata_assinada(supabase, caso, atual):
        raise AtaRecusadaError(409, "A ata já foi assinada pelos três.")
    pessoas = (
        supabase.table("participantes").select("id, nome_completo, email").in_("id", sorted(votantes)).execute().data
    ) or []
    if len(pessoas) != len(votantes) or not all(p.get("email") for p in pessoas):
        raise AtaRecusadaError(
            409, "Um votante não tem e-mail profissional no cadastro, e a ata vai por e-mail para assinatura."
        )
    trilha.registrar(
        supabase,
        caso["id"],
        aberto.autor_id,
        "enviou_ata_para_assinatura",
        f"ata de deliberação, versão {ultima['versao']}, aos três votantes",
    )
    return assinaturas.enviar_ata_de_deliberacao(
        supabase, caso["id"], ultima, json.loads(cifra.decifrar_texto(ultima["ata_cifrada"])), pessoas
    )


def assinatura_aberta(supabase, aberto: CasoAberto) -> dict:
    """O envio à ClickSign que espera assinatura, para o "Reconsultar status"."""
    abertas = [a for a in _assinaturas_da_ata(supabase, aberto.caso["id"]) if a["situacao"] == "enviado"]
    if not abertas:
        raise AtaRecusadaError(404, "Não há ata esperando assinatura.")
    return abertas[-1]


def abrir_assinada(supabase, aberto: CasoAberto) -> bytes:
    """A cópia do PDF assinado da última versão, decifrada, depois de gravada
    a abertura."""
    caso = aberto.caso
    caso_id = caso["id"]
    versoes = _versoes(supabase, caso_id)
    # Como na tela: a ata de votos que não valem mais não abre.
    versao = versoes[-1] if caso.get("resultado") and versoes else ata_em_dia(supabase, caso)
    assinatura = _assinatura_da_versao(supabase, caso_id, versao["id"]) if versao else None
    if not assinatura or assinatura["situacao"] != "assinado" or not assinatura.get("arquivo_assinado_path"):
        raise AtaRecusadaError(404, "A ata assinada ainda não voltou.")
    trilha.registrar(supabase, caso_id, aberto.autor_id, "abriu_arquivo", "abriu a ata assinada")
    cifrado = storage.download_file(supabase, assinaturas.BUCKET, assinatura["arquivo_assinado_path"])
    if cifrado is None:
        raise AtaRecusadaError(503, "O arquivo não pôde ser aberto agora. Tente de novo.")
    return cifra.decifrar_arquivo(cifrado)
