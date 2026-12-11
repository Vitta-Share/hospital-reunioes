"""A leitura da Manifestação (issue #2501, PRD #2491, ADR 0120): a fila, o
Dossiê completo, o caso por protocolo, a linha do tempo e o registro de acesso.

Saiu do router da Ouvidoria como estava. O router e as ferramentas da Central
de Comando (o dossiê e o prazo) leem daqui, e nenhum módulo de `app/services`
importa de `app/routers` (`test_ouvidoria_services_nao_importam_router`).
"""

import datetime as dt
import logging
import re
from typing import Literal

from app.services import (
    ouvidoria_acuse,
    ouvidoria_encerramento,
    ouvidoria_marcos,
    ouvidoria_novidade,
    ouvidoria_nucleo,
    ouvidoria_trilha,
)
from app.services.feriados import carregar_feriados_ou_degradado
from app.services.nivel_do_prazo import ATENCAO, CONCLUIDO_NIVEL, Situacao, nivel_do_prazo
from app.services.ouvidoria_estados import entra_no_indicador_de_resposta_conclusiva
from app.services.ouvidoria_papel import PERFIS_OUVIDORIA
from app.services.ouvidoria_prazos import ler_instante, projetar_prazo
from app.services.paginacao import ler_paginado, ler_tudo

logger = logging.getLogger(__name__)


# Índice, não dossiê (ADR 0031 decisão 3): nenhuma coluna de dado pessoal existe.
# Contrato fechado nas DUAS respostas da API da Ana (registro e consulta):
# coluna futura na tabela não vaza pela API sem decisão revisada. Mora aqui
# porque a fila e o Dossiê partem dela, e o router da Ana a importa daqui.
CAMPOS_PROTOCOLO_TUPLA = (
    "id",
    "numero",
    "protocolo",
    "data_abertura",
    "prazo_resposta",
    "status",
    "categoria",
    "setor",
    "resumo",
    "conversa_id",
)


# Índice do painel: os campos da API da Ana mais o prazo do motor novo. Fica
# separado de CAMPOS_PROTOCOLO_TUPLA de propósito: aquela tupla dimensiona a
# resposta da API da Ana, que tem teto de leitura no cliente (ADR 0032).
# `respondida_em` entra por causa do indicador de cumprimento, que compara o
# marco T2 com o vencimento VIGENTE (prorrogação aprovada já mexeu nele).
# `minutos_pausados` entra pelo relato separado da espera pelo manifestante: o
# desconto já está dentro do vencimento, e sem este número ao lado dele a
# Diretoria veria o prazo esticado sem enxergar a espera que o esticou
# (PRD #318, história 10).
# `desfecho` entra pelo indicador de resolução: é ele que separa resolvido,
# não resolvido e o caso neutro que ninguém apurou (issue #335).
# `tipo_manifestacao` entra porque a fila do ouvidor precisa enxergar o que
# falta classificar, e porque a tela de validação já abre com o tipo escolhido
# (issue #372). Não vaza nada: o caso sigiloso nem chega a esta listagem para
# quem está fora da Ouvidoria.
CAMPOS_INDICE_TUPLA = CAMPOS_PROTOCOLO_TUPLA + (
    "tipo_manifestacao",
    # `sigilo_reforcado` decide QUEM recebe a linha e agora também vai NELA: a
    # tela de validação abre a partir do índice e precisa mostrar a marca de
    # sigilo no estado real. Sem a coluna aqui, ela abria desligada num caso
    # protegido e a validação retirava o sigilo sem ninguém desmarcar nada.
    # Não vaza: a linha sigilosa só chega fora da Ouvidoria ao responsável do
    # setor dela (ADR 0099), e chega sem relato e sem identificação.
    "sigilo_reforcado",
    "gravidade",
    "prazo_area_em",
    "respondida_em",
    "minutos_pausados",
    "desfecho",
    # `pausada_em` entra porque a projeção do prazo congela nele: sem esta
    # coluna a listagem mediria o caso parado contra o relógio de parede.
    "pausada_em",
    # `area_estourou_em` entra porque o indicador de cumprimento lê o estouro
    # consumado antes de tudo: sem esta coluna o índice diria "em_prazo" para
    # um caso que a área já atrasou e teve devolvido (issue #374).
    "area_estourou_em",
    # A marcação de quem não tinha canal para receber o desfecho (RN-81, issue
    # #494). Entra no índice porque é ela que tira o caso do denominador do
    # indicador de resposta conclusiva, e o indicador vive na linha da fila, ao
    # lado do de resolução. É um carimbo de tempo, não dado do manifestante.
    "encerramento_sem_contato_em",
    # A tela de validação abre também pela fila, e o texto de ajuda do Extrato
    # para o setor diz o que vai à área conforme o caso (issue #769): no
    # anônimo, o nome de quem manifestou não vai. Sem a marca aqui, a tela
    # aberta pela fila descreveria o anônimo como caso comum.
    "anonimo",
    # O apontamento do agente ao Núcleo de Segurança do Paciente e a decisão
    # (issue #1621), pelo mesmo motivo: com o apontamento e sem a decisão, a
    # validação é recusada, e a tela aberta pela fila precisa fazer a pergunta.
    # Só as marcas: as justificativas descrevem o caso e ficam no Dossiê.
    "nsp_sugerido",
    "nsp_decisao",
    # O assunto de uma linha que o agente de triagem escreveu (issue #1624,
    # ADR 0087). É ele que a fila mostra no lugar do começo do relato, e nulo
    # quando o agente não o gerou. Sem nome de pessoa, mas descreve o caso:
    # fica com a Ouvidoria, como o resumo.
    "assunto",
    # O canal e o cartaz de onde o caso veio (issue #2407): a linha da fila no
    # visual novo diz "Setor · Responsável · Canal". O cartaz aponta o quarto
    # ou o leito, então fica com a Ouvidoria, como o assunto.
    "canal",
    "canal_ponto",
)
_CAMPOS_INDICE = ", ".join(CAMPOS_INDICE_TUPLA)
# O índice de quem está fora da Ouvidoria: o mesmo, menos o resumo (issue
# #753), a marca de anônimo (issue #769) e o apontamento ao Núcleo (issue
# #1621). O resumo é recorte literal do relato, as marcas só servem a quem
# valida, e protocolo, setor, situação e prazo bastam para quem só acompanha a
# fila.
_SO_DA_OUVIDORIA_NO_INDICE = frozenset(
    {"resumo", "anonimo", "nsp_sugerido", "nsp_decisao", "assunto", "canal", "canal_ponto"}
)
CAMPOS_INDICE_FORA_DA_OUVIDORIA = tuple(
    campo for campo in CAMPOS_INDICE_TUPLA if campo not in _SO_DA_OUVIDORIA_NO_INDICE
)

# O que a fila LÊ, que é maior do que o que ela devolve. O carimbo do visto
# (issue #484) entra no select porque a flag de novidade sai da comparação
# dele com a trilha, e fica FORA da projeção da resposta porque é dado de
# controle da fila, não do caso: a tela precisa do ponto aceso ou apagado, e
# nunca da hora em que a Ouvidoria abriu o caso.
#
# O carimbo do Arquivo (issue #592, migration 099) entra pelo mesmo motivo e
# fica fora da resposta pela mesma razão: a lista devolve UM dos dois mundos de
# cada vez, e quem sabe qual deles pediu é a tela que ligou o filtro. O que ela
# precisa do carimbo é só o que a rota já resolveu ao filtrar.
# `validada_em` é lido para a fila dizer se o caso abre a Tela do responsável
# (issue #2366) e, como o visto, não sai no corpo.
_CAMPOS_INDICE_LEITURA = ", ".join(CAMPOS_INDICE_TUPLA + ("vista_pela_ouvidoria_em", "arquivada_em", "validada_em"))


# A leitura do acuse ao manifestante (issue #493), no mesmo vocabulário. Ela
# entra na lista pelo mesmo motivo do calendário: "não deu para olhar" e "ainda
# está na fila" desenham a mesma linha na página do caso, e sem a marca o
# ouvidor leria "na fila de envio" num caso que pode já ter sido entregue.
LEITURA_DO_ACUSE = "acuse"
# A leitura do aviso de encerramento (issue #494), pela mesma razão: "não deu
# para olhar" e "ainda está na fila" desenham a mesma linha na página do caso.
LEITURA_DO_AVISO = "aviso_encerramento"


# A tabela situação para nível da fila da Ouvidoria (ADR 0118, decisão 2;
# conferida pelo diretor na homologação). Fora dela, o nível segue o prazo.
SITUACAO_PARA_NIVEL = {
    "encerrado": Situacao(CONCLUIDO_NIVEL, "Encerrado"),
    # A área respondeu e o prazo dela parou: o caso espera a Ouvidoria.
    "respondido": Situacao(ATENCAO, "Aguarda Ouvidoria"),
    # A pausa (issue #335): o relógio da área está parado.
    "aguardando_manifestante": Situacao(ATENCAO, "Aguarda manifestante"),
}
# Os estados em que o relógio da área corre, os mesmos do semáforo da tela
# (`EM_ANDAMENTO` em `lib/ouvidoria/prazo.ts`).
_RELOGIO_CORRE = frozenset({"novo", "em_classificacao", "aguardando_area"})


def _nivel_na_fila(row: dict, prazo: dict, agora: dt.datetime, feriados: frozenset[dt.date]) -> dict:
    """O Nível do prazo do caso (issue #2389), convertido do relógio útil que a
    projeção já mediu, sem mudar o relógio: o mesmo vencimento.

    O caso parado só leva o prazo ao selo se o relógio já o marcou estourado
    na pausa: com folga, o vencimento ainda vai ser empurrado na retomada, e o
    selo diz quem o caso espera. Estourado, o atraso do selo conta de hoje, não
    do dia da pausa: medido na pausa, o caso que venceu e parou no mesmo dia
    diria "Venceu hoje" para sempre. O caso sem prazo da área cai no prazo de referência
    da fundação, como a tela faz; o elogio não vence (issue #1618)."""
    status = row.get("status")
    referencia: dt.date | dt.datetime | None = None
    if row.get("tipo_manifestacao") == "elogio":
        referencia = None
    elif status in _RELOGIO_CORRE:
        referencia = ler_instante(row.get("prazo_area_em"))
        if referencia is None and row.get("prazo_resposta"):
            referencia = dt.date.fromisoformat(str(row["prazo_resposta"])[:10])
    elif status == "aguardando_manifestante" and prazo["prazo_estourado"]:
        referencia = ler_instante(row.get("prazo_area_em"))
    nivel = nivel_do_prazo(referencia, status, agora, tabela=SITUACAO_PARA_NIVEL, feriados=feriados)
    return {"nivel_do_prazo": nivel.nivel, "rotulo_do_selo": nivel.rotulo}


# Os estados de quem já saiu da classificação: o caso foi acionado para a área
# e a partir daí é do setor (ADR 0099, decisão 2). `novo` e `em_classificacao`
# ficam com a Ouvidoria, inclusive o caso devolvido ou redirecionado. Só o
# estado não prova o acionamento (`encerrado` sai também da classificação): a
# fila cruza com o carimbo `validada_em`.
ESTADOS_ACIONADOS = frozenset({"aguardando_area", "aguardando_manifestante", "respondido", "encerrado"})


def ler_fila(
    supabase,
    me: dict,
    arquivados: Literal["nao", "sim", "todos"],
    agora: dt.datetime,
    *,
    setores: frozenset[str] | None = None,
) -> tuple[list[tuple[dict, dict]], list[str]]:
    """Os casos da fila que `me` vê, cada um com o prazo projetado, e o que não
    pôde ser lido (casos e calendário). É o código da fila na tela e da
    ferramenta da fila no Conector (issue #1611, ADR 0085, decisão 3): um
    segundo cálculo de prazo faria o Claude discordar da tela. Só lê.

    `setores` é o recorte do Responsável do setor (ADR 0099, decisão 2): só os
    casos acionados para esses setores, já fora da classificação. O sigiloso
    do setor entra, porque a Tela do responsável também o recebe; quem lista
    tira dele o relato e a identificação pela projeção do índice."""

    def consulta():
        # A resposta segue fechada em _CAMPOS_INDICE, campo a campo, e o select
        # pede um pouco mais do que ela devolve: o carimbo do visto (issue #484)
        # é lido para derivar a novidade e não sai no corpo.
        query = supabase.table("ouvidoria_protocolos").select(_CAMPOS_INDICE_LEITURA).order("numero", desc=True)
        # O filtro do Arquivo vive na query, como o do sigilo logo abaixo: a
        # linha que a lista não vai mostrar nem sai do banco. `todos` não
        # filtra nada, de propósito: é quem conta o hospital inteiro.
        if arquivados == "sim":
            query = query.not_.is_("arquivada_em", "null")
        elif arquivados == "nao":
            query = query.is_("arquivada_em", "null")
        # O recorte do responsável, na query: caso de outro setor nem sai do
        # banco. A sigilosa do setor fica, como na Tela do responsável.
        # O estado não basta: o grafo deixa a Ouvidoria encerrar direto da
        # classificação, e o `setor` já nasce no registro. Acionado é o caso
        # que a validação carimbou (`validada_em`, marco T1); sem o carimbo o
        # setor nunca o recebeu, e ele não entra.
        if setores is not None:
            return (
                query.in_("setor", sorted(setores))
                .in_("status", sorted(ESTADOS_ACIONADOS))
                .not_.is_("validada_em", "null")
            )
        # Sigilo reforçado (RN-40): o resumo de uma denúncia já identifica quem
        # relatou, então a sigilosa não entra nem no índice de quem está fora da
        # Ouvidoria, super admin incluído. O filtro vive na query (a linha nem sai
        # do banco) e de novo em Python, caso a coluna volte nula por engano.
        if not tem_perfil_ouvidoria(me):
            query = query.eq("sigilo_reforcado", False)
        return query

    # Em páginas até esgotar (issue #430). Sem `range`, um `PGRST_DB_MAX_ROWS`
    # configurado no PostgREST cortaria a listagem no teto com HTTP 200, e os
    # contadores do painel, que contam em cima DESTA resposta, sairiam todos
    # menores sem nada na tela dizendo que faltou linha. `numero` é UNIQUE, então
    # a ordem que a rota promete também é a que torna a paginação estável.
    #
    # Por `ler_paginado`, porque esta rota TEM onde carimbar (issue #448). É a
    # tabela que mais cresce, e cresce pela porta pública: a fila passar do teto
    # de linhas é um cenário de volume, não de defeito, e não pode virar painel
    # em branco para todo mundo. Estourado, o índice abre com o que coube e a
    # tela diz que a lista não está inteira.
    linhas, casos_completos = ler_paginado(consulta, rotulo=ouvidoria_novidade.LEITURA_DOS_CASOS)
    degradado_dos_casos = [] if casos_completos else [ouvidoria_novidade.LEITURA_DOS_CASOS]
    if setores is None and not tem_perfil_ouvidoria(me):
        linhas = [row for row in linhas if not row.get("sigilo_reforcado")]

    # O rótulo é calculado no servidor, uma vez por carga, com o mesmo motor
    # que o email do setor usa: painel e email nunca dizem prazos diferentes.
    # O calendário só é lido se houver prazo para contar. Calendário não lido
    # vira `degradado` na resposta, e não silêncio: a tela precisa poder dizer
    # "sem confirmação do calendário" em vez de afirmar dias úteis que saíram
    # de uma leitura que falhou (issue #449).
    if any(row.get("prazo_area_em") for row in linhas):
        feriados, degradado = carregar_feriados_ou_degradado(supabase)
    else:
        feriados, degradado = frozenset(), []
    projetados = [(row, projetar_prazo(row, agora, feriados)) for row in linhas]
    return [
        (row, prazo | _nivel_na_fila(row, prazo, agora, feriados)) for row, prazo in projetados
    ], degradado_dos_casos + degradado


# Dossiê completo (ADR 0034, decisão 1): o índice mais o que só ouvidor e
# diretoria executiva podem ler.
CAMPOS_DOSSIE_TUPLA = CAMPOS_PROTOCOLO_TUPLA + (
    # O tipo entra porque toda regra de sigilo o lê (issue #372), e a leitura
    # não é só de tela: a reabertura por reincidência carrega o caso por esta
    # tupla e decide o sigilo pelo tipo. Sem a coluna aqui, ela leria None em
    # todo caso, e `nasce_sigilosa(None)` é fail-closed: uma reclamação
    # reaberta sumiria do painel de quem está fora da Ouvidoria.
    "tipo_manifestacao",
    "relato_integral",
    "manifestante_nome",
    "manifestante_contato",
    "manifestante_vinculo",
    # O Paciente do caso (issue #666, migration 110). Fica ao lado do
    # manifestante porque é a outra pessoa do caso, e no Dossiê, e não no
    # índice: é dado pessoal de terceiro, atrás do mesmo gate do relato.
    "paciente_nome",
    "paciente_referencia",
    # O que a Manifestação guiada perguntou (issue #1620, migration 138):
    # quando, onde, quem atendeu, o nascimento do paciente, o que a pessoa
    # espera e o telefone. Dossiê, e não índice: é dado do caso e de gente,
    # atrás do mesmo gate do relato.
    "data_ocorrencia",
    "periodo",
    "hora_aprox",
    "local_informado",
    "quarto",
    "profissionais",
    "paciente_nascimento",
    "expectativa",
    "manifestante_telefone",
    "anonimo",
    "sigilo_reforcado",
    "dados_incompletos",
    "classificacao_ia",
    # A natureza que o MANIFESTANTE marcou no formulário público (issue #473,
    # migration 090). Entra ao lado da `classificacao_ia` porque é da mesma
    # espécie: sugestão de fora, nunca decisão. Quem classifica é o ouvidor, e
    # o campo dele é `tipo_manifestacao`, logo acima.
    #
    # Fica no Dossiê, e não no índice: é dado do caso, atrás do mesmo gate do
    # relato. Gravada desde a #473 e sem nenhuma tupla de leitura até aqui, ela
    # era dado que o ouvidor nunca via (issue #474).
    "natureza_informada",
    "desfecho",
    "desfecho_descricao",
    "canal",
    # De qual cartaz o caso veio. O canal aberto grava os dois desde a fatia do
    # QR, mas nenhuma tupla de leitura os trazia: o dado existia e o ouvidor
    # nunca via (issue #375, item 11). Ficam no Dossiê, e não no índice: origem
    # é dado do caso, atrás do mesmo gate do relato.
    "canal_setor",
    "canal_ponto",
    "contato_em",
    "gravidade",
    # O extrato que o ouvidor escreveu no acionamento. Entra no Dossiê pelo
    # reacionamento do caso devolvido à Ouvidoria (issue #601): o botão
    # "Encaminhar para outra área" abre a validação preenchida, e o campo só
    # pode nascer preenchido com o que a resposta entrega. É texto ESCRITO PELO
    # OUVIDOR, e não palavra de quem manifestou, então ele não muda quem pode
    # ler o quê: quem chega ao Dossiê já lê o relato integral.
    "extrato_para_o_setor",
    "prazo_area_em",
    "prazo_rompido_em",
    "validada_em",
    "validada_por",
    "respondida_em",
    "resposta_da_area",
    "respondida_por_nome",
    "encerrada_em",
    # Pausa aguardando o manifestante e reincidência (issue #335).
    "pausada_em",
    "minutos_pausados",
    "reincidencia",
    "reaberta_em",
    # Memória do estouro consumado pela área (issue #374).
    "area_estourou_em",
    # O prazo de dar o desfecho ao manifestante, congelado na validação
    # (issue #479). Fica no Dossiê e não no índice: a fila do ouvidor cobra a
    # área, e é o prazo dela que decide a ordem da lista; este é o relógio do
    # caso inteiro, que a página do caso mostra ao lado dos quatro marcos.
    "prazo_conclusivo_em",
    # O acuse de recebimento ao manifestante (issue #493, ADR 0042). Os dois
    # carimbos são exclusivos entre si: ou havia para onde mandar o aviso, ou
    # não havia, e a página do caso precisa dizer qual dos dois foi.
    "acuse_recebimento_em",
    "acuse_sem_contato_em",
    # O aviso de encerramento (issue #494, ADR 0042). Mesmo par exclusivo: ou
    # havia para onde mandar o desfecho, ou não havia.
    "encerramento_avisado_em",
    "encerramento_sem_contato_em",
    # O carimbo do apagamento, gravado pela Retenção no fim da anonimização
    # (migration 079) e até aqui lido por ninguém (issue #593). Ele entra no
    # Dossiê por dois consumidores: a página do caso, que troca o relato pelo
    # aviso de caso apagado, e a reabertura por reincidência, que carrega o
    # caso por esta mesma tupla e recusa quem tem o carimbo.
    "anonimizada_em",
    # O pedido de apagamento (issue #595, migration 100). Andam junto com o
    # carimbo acima e por isso ficam ao lado dele: o carimbo diz QUE o caso foi
    # apagado, estes dizem por qual porta, por quem e por quê. Vazios no caso
    # apagado pelos cinco anos, e é assim que a tela distingue as duas portas
    # sem perguntar nada ao servidor.
    "apagamento_pedido_em",
    "apagamento_pedido_por",
    "apagamento_motivo",
    # O apontamento do agente ao Núcleo de Segurança do Paciente e a decisão
    # do ouvidor (issue #1621, migration 139). A justificativa simples é o
    # texto do alerta "Possível evento de segurança do paciente"; a técnica é
    # a que o Núcleo lê pelo link. A decisão confirmada é o selo "Em análise
    # pelo NSP". Dossiê, e não índice: as duas justificativas descrevem o caso.
    "nsp_sugerido",
    "nsp_justificativa_simples",
    "nsp_justificativa_tecnica",
    "nsp_decisao",
    "nsp_decisao_motivo",
    "nsp_decidido_em",
    # Quando o ouvidor sinalizou o caso ao Canal de Conduta (issue #1849,
    # migration 202). Só o carimbo: nada do caso do Canal volta para cá.
    "conduta_sinalizada_em",
    # O assunto de uma linha (issue #1624), que a fila já mostra: no visual
    # novo ele é o título do cartão do caso (issue #2408). O Dossiê só abre
    # para a Ouvidoria, o mesmo público que o vê na fila.
    "assunto",
)
CAMPOS_DOSSIE = ", ".join(CAMPOS_DOSSIE_TUPLA)


def dossie_completo(supabase, row: dict, agora: dt.datetime) -> dict:
    """O Dossiê inteiro: a tupla mais os quatro marcos, os dois prazos e a
    marca do calendário (issue #480).

    Existe porque a página do caso TROCA o caso que está na tela pelo corpo que
    a rota devolve, e não só na abertura: pausar, retomar, devolver, reabrir por
    reincidência e classificar devolvem o Dossiê e a tela o adota inteiro. Cada
    uma dessas rotas montando a resposta por conta própria é o que fazia o bloco
    dos marcos sumir da tela no primeiro clique, sem erro nenhum e até a pessoa
    recarregar a página. Dossiê pela metade é um só, e ele mora aqui.

    A alternativa era a tela reler o caso depois de cada ação. Ela custa uma ida
    a mais ao servidor, some com o caso da tela enquanto a leitura não volta e,
    pior, apaga o aviso que a própria ação acabou de escrever ("Caso parado. O
    prazo da área não corre..."), porque a limpeza dos avisos é disparada pelo
    caso saindo da tela. Completar a resposta na origem não tem nenhum desses
    efeitos.

    O calendário é lido pela porta NOMEADA (issue #449): a página afirma tempo
    em dias úteis, e leitura que falhou precisa chegar marcada em vez de virar
    silêncio."""
    feriados, degradado = carregar_feriados_ou_degradado(supabase)
    # O acuse vem de fora de `marcos_do_caso` porque depende de uma LEITURA (o
    # status da notificação), e aquele módulo é puro. A tela não pode afirmar
    # que o manifestante foi avisado olhando só o carimbo do caso: o carimbo
    # diz que o acuse foi gerado, e quem sabe se o email chegou é a fila.
    status_do_acuse, acuse_lido = ouvidoria_acuse.status_do_envio(supabase, row["id"])
    acuse = ouvidoria_marcos.acuse_do_caso(row, status_do_acuse)
    # A outra ponta do ADR 0042 (issue #494), pela mesma porta e pelo mesmo
    # motivo: a página não pode afirmar que a pessoa soube do desfecho olhando
    # só o carimbo do caso, que é gravado antes de o provedor responder.
    status_do_aviso, aviso_lido = ouvidoria_encerramento.status_do_envio(supabase, row["id"])
    aviso = ouvidoria_marcos.aviso_do_encerramento(row, status_do_aviso)
    nao_lidos = ([] if acuse_lido else [LEITURA_DO_ACUSE]) + ([] if aviso_lido else [LEITURA_DO_AVISO])
    return (
        {campo: row.get(campo) for campo in CAMPOS_DOSSIE_TUPLA}
        | ouvidoria_marcos.marcos_do_caso(row, agora, feriados)
        | {"acuse": acuse, "aviso_encerramento": aviso, "degradado": degradado + nao_lidos}
        | {"conta_no_indicador_de_resposta_conclusiva": entra_no_indicador_de_resposta_conclusiva(row)}
        # O estado do caso no Núcleo, numa palavra, ao lado do selo Em análise
        # pelo NSP (issue #1997).
        | {"nsp_estado": ouvidoria_nucleo.estado_no_nucleo(supabase, row)}
        # O selo do cabeçalho do caso (issue #2408): o mesmo Nível do prazo
        # da linha da fila, pela mesma conta, para a página e a fila não
        # dizerem coisas diferentes do mesmo caso.
        | _nivel_na_fila(row, projetar_prazo(row, agora, feriados), agora, feriados)
    )


def tem_perfil_ouvidoria(participante: dict | None) -> bool:
    """Quem lê o Dossiê (ADR 0034, decisão 8): só os dois perfis do contexto
    Ouvidoria. Papel nas Reuniões, inclusive super admin, não concede."""
    return bool(participante) and participante.get("perfil_ouvidoria") in PERFIS_OUVIDORIA


def _linha_de_acesso(me: dict, manifestacao_id: str, acao: str) -> dict:
    """A linha do log de acesso do ato de UM caso.

    O lote saiu daqui na issue #627: ele monta a linha dentro da própria
    transação do banco (migration 101), porque é justamente essa fronteira que
    impede o lote de ficar arquivado sem rastro. As colunas são as mesmas nos
    dois caminhos, e o dia em que o log ganhar uma coluna, os dois a ganham."""
    return {
        "manifestacao_id": manifestacao_id,
        "ator_id": me["id"],
        "ator_nome": me.get("nome_completo") or me["id"],
        "acao": acao,
    }


def registrar_acesso(supabase, me: dict, manifestacao_id: str, acao: str) -> None:
    """Grava o log de acesso. Falha aqui não derruba a leitura: a trilha é
    importante, mas deixar o ouvidor sem o Dossiê por causa dela seria pior.
    O timestamp é do banco (`ocorrido_em` tem default now())."""
    try:
        supabase.table("ouvidoria_acessos").insert(_linha_de_acesso(me, manifestacao_id, acao)).execute()
    except Exception:
        logger.warning("Falha ao registrar acesso à manifestação %s", manifestacao_id)


# A forma do protocolo, que é a coluna gerada da migration 063: o ano da
# abertura, um hífen e a sequência com pelo menos quatro dígitos. Serve de
# porteiro do que vira filtro do PostgREST: o que não tem esta forma não é
# protocolo de ninguém e não chega ao banco.
PROTOCOLO_RE = re.compile(r"^\d{4}-\d{4,}$")


def ler_caso_por_protocolo(supabase, protocolo: str) -> dict | None:
    """A linha do Dossiê pelo protocolo, ou `None` quando o protocolo não tem a
    forma de um ou não existe. Falha de leitura sobe (`APIError`, `HTTPError`)
    para o chamador não a confundir com caso inexistente. A página do caso e a
    ferramenta do Conector (issue #1612) leem por aqui."""
    if not PROTOCOLO_RE.match(protocolo):
        return None
    result = supabase.table("ouvidoria_protocolos").select(CAMPOS_DOSSIE).eq("protocolo", protocolo).execute()
    return result.data[0] if result.data else None


def ler_movimentos_do_caso(supabase, manifestacao_id: str) -> list[dict]:
    """A trilha inteira do caso, paginada e em ordem total (ver
    `listar_movimentos` no router da Ouvidoria). Falha de leitura sobe. A página do caso e a
    ferramenta do Conector (issue #1612) leem por aqui."""

    def consulta():
        return (
            supabase.table("ouvidoria_movimentos")
            .select(ouvidoria_trilha.CAMPOS_DA_LEITURA)
            .eq("manifestacao_id", manifestacao_id)
            .order("ocorrido_em")
            .order("id")
        )

    return ler_tudo(consulta, rotulo="movimentos do caso")


def linha_do_tempo_do_caso(supabase, movimentos: list[dict]) -> dict:
    """A linha do tempo como a página do caso a recebe, com o calendário útil
    lido pela porta nomeada."""
    feriados, degradado = carregar_feriados_ou_degradado(supabase)
    return {
        "movimentos": ouvidoria_trilha.linha_do_tempo(movimentos, feriados),
        "degradado": degradado,
    }
