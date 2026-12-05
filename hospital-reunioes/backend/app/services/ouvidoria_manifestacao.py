"""O módulo da Manifestação: uma operação por transição (issue #2487, PRD #2491,
ADR 0120).

Nesta fatia: acionar a área (a validação, que despacha a ciência quando o caso é
um elogio) e mandar ao Núcleo de Segurança do Paciente. Cada operação recebe o
banco, quem age, a Manifestação, o pedido e o instante, e devolve o Dossiê.

A recusa sai como `ErroDaManifestacao`, com a frase que a tela já mostra; o
router só a traduz para HTTP. A falha do banco vem do `acesso_a_dados`. A guarda
do caso apagado, a máquina de estados e o Motor de prazos são chamados daqui, e
o Movimento continua gravado pela RPC `ouvidoria_transicionar`.
"""

from __future__ import annotations

import datetime as dt
import logging
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import BackgroundTasks, HTTPException

from app.services import (
    acesso_a_dados,
    ouvidoria_acionamentos,
    ouvidoria_escalonamento,
    ouvidoria_notificacoes,
    ouvidoria_nucleo,
    ouvidoria_prorrogacao,
    ouvidoria_setor_tokens,
    relogio,
)
from app.services.feriados import carregar_feriados
from app.services.ouvidoria_estados import TransicaoInvalidaError, e_devolucao, validar_transicao
from app.services.ouvidoria_leitura import CAMPOS_DOSSIE as _CAMPOS_DOSSIE
from app.services.ouvidoria_leitura import CAMPOS_DOSSIE_TUPLA as _CAMPOS_DOSSIE_TUPLA
from app.services.ouvidoria_leitura import registrar_acesso
from app.services.ouvidoria_prazos import FUSO as FUSO_HOSPITAL
from app.services.ouvidoria_prazos import Prazo, calcular_vencimento, projetar_prazo
from app.services.ouvidoria_responsaveis import Destinatario, escolher_destinatario
from app.services.ouvidoria_retencao import barrar_caso_apagado
from app.services.ouvidoria_taxonomia import (
    SetorDoCadastro,
    SigiloTravadoError,
    casar_setor_do_cadastro,
    resolver_sigilo,
)

logger = logging.getLogger(__name__)


class ErroDaManifestacao(Exception):  # noqa: N818, o nome do domínio
    """A recusa de uma operação da Manifestação. `frase` é o que a tela mostra."""

    def __init__(self, frase: str):
        super().__init__(frase)
        self.frase = frase


class ManifestacaoNaoEncontrada(ErroDaManifestacao):
    """O caso pedido não existe."""


class PedidoIncompleto(ErroDaManifestacao):
    """Falta no pedido algo que a operação exige (o extrato, a decisão do Núcleo)."""


class AtoRecusado(ErroDaManifestacao):
    """A regra recusa o ato no estado em que o caso está."""


class FalhaNoAto(ErroDaManifestacao):
    """O ato falhou no meio; a frase diz o que ficou gravado."""


class ForaDoAr(ErroDaManifestacao):
    """Uma leitura ou gravação não respondeu agora; vale tentar de novo."""


def _e_do_banco(exc: BaseException) -> bool:
    """A falha veio do banco (PostgREST ou transporte)? O resto sobe como veio."""
    return acesso_a_dados.traduzir(exc) is not None


def _origem(exc: BaseException) -> BaseException:
    if isinstance(exc, acesso_a_dados.ErroDoBanco) and exc.__cause__ is not None:
        return exc.__cause__
    return exc


def _sem_resposta(exc: BaseException) -> bool:
    """Timeout, conexão recusada, pool esgotado: o servidor não respondeu, e o
    efeito pode ter valido sem o código saber."""
    return isinstance(_origem(exc), httpx.HTTPError)


def _codigo(exc: BaseException):
    return getattr(_origem(exc), "code", None)


def _no_banco(montar: Callable[[], Any]) -> Any:
    """Monta a consulta e a executa pelo acesso a dados. A falha que nasce já
    na montagem (o cliente que recusa o `rpc` antes do `execute`) também vira
    erro do domínio."""
    try:
        consulta = montar()
    except Exception as exc:
        erro = acesso_a_dados.traduzir(exc)
        if erro is None or erro is exc:
            raise
        raise erro from exc
    return acesso_a_dados.executar(consulta)


def _barrar_caso_apagado(caso: dict, acao: str) -> None:
    """A guarda da Retenção, com a recusa dela em erro do domínio."""
    try:
        barrar_caso_apagado(caso, acao)
    except HTTPException as exc:
        raise AtoRecusado(str(exc.detail)) from exc


def _manifestacao_pedida(supabase, manifestacao_id: str, campos: str) -> dict:
    try:
        linhas = _no_banco(lambda: supabase.table("ouvidoria_protocolos").select(campos).eq("id", manifestacao_id))
    except acesso_a_dados.ErroDoBanco as exc:
        # O banco que não respondeu não diz que o caso não existe: só a recusa
        # do PostgREST vira 404, como no router antigo.
        if _sem_resposta(exc):
            raise ForaDoAr("Não foi possível ler a manifestação agora. Tente de novo em instantes.") from exc
        raise ManifestacaoNaoEncontrada("Manifestação não encontrada") from exc
    if not linhas:
        raise ManifestacaoNaoEncontrada("Manifestação não encontrada")
    return linhas[0]


def carimbar_visto_da_ouvidoria(supabase, manifestacao_id: str, agora: dt.datetime) -> None:
    """Marca que a Ouvidoria viu o caso (issue #484, RN-66).

    Carimbo GLOBAL, um por caso: quem abre o Dossiê abre pela Ouvidoria, e o
    ponto na fila significa "a Ouvidoria ainda não viu". Só chega aqui quem
    passou pelo gate do Dossiê, então não há segundo teste de perfil.

    Falha aqui não derruba a leitura, pela mesma razão do log de acesso: perder
    o carimbo custa um ponto que continua aceso na fila; perder o Dossiê é o
    ouvidor sem o caso na tela.

    As três falhas são as do fail-open do calendário (`FALHAS_DE_LEITURA_DO_CALENDARIO`, em `services/feriados.py`):
    `HTTPError` é o transporte, e é o que `APIError` NÃO pega; `APIError` é o
    PostgREST recusando; `OSError` é o socket embaixo dos dois. `ValueError`
    fica de fora porque aqui nada é convertido dentro do `try`: seria só
    engolir erro de programação.

    A promessa vale mais desde a issue #521: o carimbo deixou de rodar só em
    GET e agora roda DEPOIS de uma transição já commitada. Exceção que escapasse
    daqui viraria 500 num ato que já valeu, e o ouvidor tentaria encerrar de
    novo um caso já encerrado."""
    try:
        _no_banco(
            lambda: (
                supabase.table("ouvidoria_protocolos")
                .update({"vista_pela_ouvidoria_em": agora.isoformat()})
                .eq("id", manifestacao_id)
            )
        )
    except (acesso_a_dados.ErroDoBanco, OSError):
        logger.warning("Falha ao carimbar o visto da Ouvidoria na manifestação %s", manifestacao_id)


# As ações do próprio ouvidor que também carimbam o visto (issue #521). São
# duas, e são as que o humano cravou na triagem: ENCERRAR e VALIDAR. O sinal
# existe para dizer "tem coisa nova aqui que você não viu", e ele não pode
# acender pelo que o ouvidor acabou de fazer na própria lista, sem abrir o
# Dossiê.
#
# A régua do visto passa a ter dois lugares que carimbam, e é de propósito:
# abrir o Dossiê (a leitura) e agir sobre o caso (estas duas ações). Nada mais.
# Responder, pausar, devolver e reabrir seguem acendendo o ponto, porque
# nenhuma delas é o ouvidor dizendo "vi este caso e resolvi".
def carimbar_visto_da_acao(supabase, manifestacao_id: str) -> None:
    """Carimba o visto pela AÇÃO do ouvidor, e não pela leitura do Dossiê.

    O relógio é lido AQUI, e nunca recebido de fora, porque o instante certo é
    o de DEPOIS do movimento que a transição acabou de gravar. A régua da
    novidade compara `ultimo_movimento_em > vista_pela_ouvidoria_em`, então um
    carimbo lido antes da RPC (que é onde a validação lê o relógio dela, para
    o prazo do setor) ficaria mais VELHO que o próprio movimento e deixaria o
    ponto aceso justamente no caso que o ouvidor acabou de encerrar.

    Falha aqui não derruba a ação, pela mesma razão do carimbo da leitura: o
    ato já está na trilha imutável, e perder o visto custa um ponto aceso a
    mais na fila."""
    carimbar_visto_da_ouvidoria(supabase, manifestacao_id, relogio.agora())


CAMPOS_RESPONSAVEL_TUPLA = ("id", "setor", "papel", "nome", "email", "vigencia_inicio", "vigencia_fim")
CAMPOS_RESPONSAVEL = ", ".join(CAMPOS_RESPONSAVEL_TUPLA)


def extrato_do_acionamento(escrito_pelo_ouvidor: str | None) -> str:
    """O texto que o responsável do setor vai ler no email.

    Obrigatório em todo acionamento, sem exceção (decisão de 25/08). Nem o
    `resumo` nem o relato servem de padrão: os dois carregam a palavra de quem
    manifestou (no canal aberto, o que o cidadão digitou; no canal da Ana, texto
    gerado a partir da conversa com ele), e o responsável do setor é gente de
    fora da Ouvidoria, sem login no app. Uma regra só, sem caso especial para
    alguém lembrar: todo email que sai da Ouvidoria leva texto escrito pela
    Ouvidoria (ADR 0034, decisão 8).

    A recusa diz por que o extrato é exigido, e não o que viaja junto dele: a
    frase é a mesma para o caso comum, o anônimo e o sigiloso, e só no
    sigiloso o relato fica na Ouvidoria (issue #769). Quem descreve o que vai
    à área em cada caso é o texto de ajuda do campo, na tela de validação."""
    if escrito_pelo_ouvidor:
        return escrito_pelo_ouvidor
    raise PedidoIncompleto(
        "O acionamento exige o extrato para o setor. Escreva com as suas palavras o que a área "
        "precisa resolver: o setor precisa do que a Ouvidoria pede, escrito pela Ouvidoria."
    )


def carregar_prazo(supabase, gravidade: str, marco: str) -> Prazo:
    """A célula da tabela de prazos daquela gravidade naquele marco.

    Célula ausente vira prazo indefinido em vez de erro: a Diretoria pode ter
    esvaziado a linha, e travar a validação por isso deixaria o caso parado na
    fila da ouvidoria, que é pior do que acionar sem contagem regressiva."""
    try:
        result = (
            supabase.table("ouvidoria_prazos")
            .select("valor, unidade")
            .eq("gravidade", gravidade)
            .eq("marco", marco)
            .execute()
        )
    except Exception:
        logger.warning("Falha ao ler o prazo %s de %s: o acionamento segue sem vencimento", marco, gravidade)
        return Prazo(valor=None)
    if not result.data:
        return Prazo(valor=None)
    linha = result.data[0]
    return Prazo(valor=linha.get("valor"), unidade=linha.get("unidade") or "dias_uteis")


def carregar_prazo_da_area(supabase, gravidade: str) -> Prazo:
    """A célula que vale para a resposta do setor (T1 até T2)."""
    return carregar_prazo(supabase, gravidade, "area_resposta")


def carregar_prazo_conclusivo(supabase, gravidade: str) -> Prazo:
    """A célula que vale para o desfecho ao manifestante (T0 até T3).

    É outro prazo, não uma variação do da área: o da área mede o setor a partir
    do acionamento, este mede o caso INTEIRO a partir da entrada. Por isso os
    dois são calculados de origens diferentes na validação, e por isso um pode
    existir sem o outro (crítico não tem conclusiva; baixo não passa pela
    área)."""
    return carregar_prazo(supabase, gravidade, "conclusiva")


def carregar_responsaveis(supabase, setor: str) -> list[dict]:
    """O cadastro de quem responde pelo setor. A vigência é filtrada em
    Python, pela função pura, e não na query: a regra de quem responde hoje é
    domínio, não detalhe de SQL.

    A ordem também é domínio, e por isso é feita aqui: sem ela, dois titulares
    vigentes no mesmo setor faziam o destinatário depender da ordem que o banco
    devolvesse naquele dia (issue #375, item 4). Vigência mais recente primeiro,
    `id` como desempate, para o resultado ser sempre o mesmo.

    Leitura que falha não pode virar lista vazia: o caso seria lido como "setor
    sem ninguém", a Diretoria receberia alerta de cadastro incompleto e a
    demanda subiria um degrau por causa de um timeout (item 3)."""
    try:
        linhas = _no_banco(
            lambda: supabase.table("ouvidoria_setor_responsaveis").select(CAMPOS_RESPONSAVEL).eq("setor", setor)
        )
    except acesso_a_dados.ErroDoBanco as exc:
        logger.error("Falha ao carregar os responsáveis do setor %s (código %s)", setor, _codigo(exc))
        raise ForaDoAr("Não foi possível ler o cadastro de responsáveis agora. Tente de novo em instantes.") from exc
    # Duas passadas, porque o sort do Python é estável: a de dentro é o
    # desempate (`id`) e a de fora é o critério principal (vigência mais
    # recente primeiro). Vigência ausente cai para o fim, que é onde cadastro
    # incompleto pertence.
    linhas = sorted(linhas or [], key=lambda r: str(r.get("id") or ""))
    return sorted(linhas, key=lambda r: str(r.get("vigencia_inicio") or ""), reverse=True)


def alertar_diretoria_sem_titular(
    supabase,
    manifestacao_id: str,
    gestor_nome: str,
    gravidade: str,
    agora: dt.datetime,
    feriados: frozenset[dt.date],
) -> None:
    """Setor acionado sem titular vigente sobe ao gestor E avisa a Diretoria
    (ADR 0034, decisão 5): o alerta é o que impede o buraco no cadastro de
    virar rotina silenciosa.

    Sem Diretoria, quem recebe é o admin técnico (issue #415). Este ramo era só
    um `logger.warning`, e virou alcançável quando a leitura da Diretoria passou
    a filtrar `ativo` (issue #403): num hospital cuja única diretora foi
    desligada, o alerta sumia inteiro, que é exatamente o silêncio que a
    decisão 5 e a issue #373 vieram tirar. O admin é o destinatário certo
    porque as duas coisas que faltam aqui, o titular do setor e a Diretoria,
    são cadastro, e cadastro é ele quem conserta."""
    diretores = ouvidoria_notificacoes.carregar_diretoria_executiva(supabase)
    if not diretores:
        ouvidoria_notificacoes.avisar_admins_tecnicos(
            supabase,
            "Ouvidoria: setor sem titular e sem Diretoria para avisar",
            f"A manifestação {manifestacao_id} foi acionada num setor sem titular vigente e subiu ao gestor "
            f"{gestor_nome}. O alerta deveria ir à Diretoria Executiva, mas não há ninguém ativo com esse "
            "perfil e email cadastrado. Cadastre o titular do setor, ou dê o perfil de Diretoria Executiva a "
            "alguém ativo, para que o próximo caso não fique sem dono.",
        )
        return

    for diretor in diretores:
        alerta = ouvidoria_notificacoes.registrar(
            supabase,
            manifestacao_id=manifestacao_id,
            gatilho=ouvidoria_notificacoes.GATILHO_ALERTA_SEM_TITULAR,
            destinatario_nome=diretor.get("nome_completo") or diretor["email"],
            destinatario_email=diretor["email"],
            papel_destinatario="diretoria_executiva",
            # A janela comercial vale para toda notificação da leva, não só
            # para o acionamento: setor sem titular não é urgência que
            # justifique acordar a Diretoria de madrugada. Caso crítico é a
            # exceção, e é a mesma regra do email ao setor.
            enviar_a_partir_de=ouvidoria_notificacoes.quando_enviar(agora, gravidade, feriados),
            detalhe=gestor_nome,
        )
        ouvidoria_notificacoes.despachar_agora_se_puder(supabase, alerta, agora, feriados)


def exigir_setor_do_cadastro(supabase, setor: str) -> SetorDoCadastro:
    """A área existe na taxonomia da casa (tabela `setores`, migration 027), e
    devolve a grafia como a taxonomia a escreve, com o id da linha.

    Vale nas três portas que gravam setor: o cadastro de responsáveis, o
    registro manual da manifestação e a validação/acionamento. Sem isso o
    cadastro viraria uma lista de nomes livres que nunca casaria com o setor da
    manifestação, e o acionamento cairia sempre no gestor.

    O casamento é por chave normalizada, e quem grava é o nome canônico: um
    "recepcao" digitado no balcão não pode virar uma segunda Recepção no
    relatório da Diretoria (issue #419)."""
    try:
        result = supabase.table("setores").select("id, nome").eq("ativo", True).order("nome").execute()
    except Exception:
        logger.warning("Falha ao conferir o setor na taxonomia")
        raise ForaDoAr("Não foi possível conferir o setor agora. Tente de novo em instantes.") from None
    canonico = casar_setor_do_cadastro(setor, result.data or [])
    if canonico is None:
        raise PedidoIncompleto(f"O setor {setor} não existe na lista de setores ativos do hospital")
    return canonico


# A recusa da chegada pela porta da validação. Ela nomeia as DUAS saídas, e a
# do redirecionamento entrou na issue #708: sem ela, o ouvidor que percebeu o
# despacho errado lia uma frase que só falava da devolução por insuficiência
# (mesmo setor, meio prazo), que é o ato errado para o problema dele.
RECUSA_DO_CASO_JA_NA_AREA = (
    "Este caso já está com a área. Para recusar a resposta recebida, use a devolução por "
    "insuficiência, que exige o motivo e recalcula o prazo. Para mandá-lo a outra área, use o "
    "redirecionamento, que exige o motivo e dá prazo cheio à área nova."
)


@dataclass(frozen=True)
class AreaAcionavel:
    """O que as conferências do acionamento apuraram, pronto para ser usado.

    Existe para o acionamento poder ser chamado depois de outros efeitos sem
    que uma recusa dele chegue tarde: quem confere primeiro sabe que o resto
    não recusa mais por área, por responsável, por sigilo nem por extrato."""

    setor: str
    # O id da mesma área no cadastro, gravado junto com o nome (issue #1983).
    setor_id: str | None
    destinatario: Destinatario
    sigiloso: bool
    extrato: str
    # O calendário e as células da tabela de prazos entram aqui porque eram as
    # únicas leituras de banco que sobravam DEPOIS do ponto sem volta do
    # redirecionamento: um soluço do PostgREST nelas estacionava o caso em
    # `em_classificacao` por algo que dava para conferir junto com o resto
    # (achado da review do PR #714). A conclusiva é `None` quando o caso já tem
    # a data congelada, e é a MESMA condicional de antes: quem já tem, mantém
    # (issue #601).
    #
    # Das três, duas são exercitadas pelo redirecionamento e têm teste de ordem.
    # A conclusiva é PREVENTIVA: no redirecionamento o caso sempre chega com
    # `prazo_conclusivo_em` congelado desde o primeiro despacho, então ela não
    # acontece em nenhum dos dois desenhos e nenhum teste honesto a distingue
    # (rodada 2 de review, NIT 1). Ela sobe junto porque a regra é do LUGAR e não
    # do caminho: leitura de banco depois do ponto sem volta é o que não pode
    # existir, e deixar uma para trás convidaria a próxima a nascer ali.
    feriados: frozenset[dt.date]
    prazo_da_area: Prazo
    prazo_conclusivo: Prazo | None


def conferir_o_acionamento(supabase, caso: dict, pedido, hoje: dt.date) -> AreaAcionavel:
    """Tudo o que pode RECUSAR um acionamento, conferido sem escrever nada.

    Levanta o erro do domínio com as frases que a rota de validação sempre
    mostrou: recusa de sigilo travado, extrato faltando, taxonomia fora do ar
    ou setor fora dela, setor sem titular nem gestor vigente.

    A ordem é a de antes, e ela importa: o sigilo é resolvido antes de o
    extrato ser exigido, e o setor é conferido contra a taxonomia antes de
    qualquer busca de responsável, porque o que segue daqui é a grafia canônica
    (é ela que casa com o cadastro e que o relatório da Diretoria agrupa,
    issue #419)."""
    # A validação é onde o tipo é DECIDIDO, então é aqui que a regra do sigilo
    # vale de novo, pela mesma função da rota de classificação: caso que chegou
    # pela Ana nasce sem tipo (logo, sigiloso) e vira denúncia ou elogio na mão
    # do ouvidor. Sem reavaliar, o email da denúncia iria ao setor denunciado
    # com o nome de quem manifestou e sem o selo, porque `identificacao_do_caso`
    # só olha estas colunas.
    #
    # Sobe e desce, como na rota de classificação: o caso do canal aberto que
    # se revela um elogio volta ao índice de todos aqui mesmo, sem o ouvidor
    # precisar de uma segunda tela. Descer continua sendo ato explícito.
    try:
        sigiloso = resolver_sigilo(
            pedido.tipo_manifestacao,
            sigilo_atual=bool(caso.get("sigilo_reforcado")),
            sigilo_pedido=pedido.sigilo_reforcado,
        )
    except SigiloTravadoError as exc:
        raise AtoRecusado(str(exc)) from exc

    extrato = extrato_do_acionamento(pedido.extrato_para_o_setor)

    # A área é conferida contra a taxonomia antes de qualquer efeito, e o que
    # segue daqui é a grafia canônica: é ela que casa com o cadastro de
    # responsáveis e que o relatório da Diretoria agrupa (issue #419).
    do_cadastro = exigir_setor_do_cadastro(supabase, pedido.setor)
    setor = do_cadastro.nome

    destinatario = escolher_destinatario(carregar_responsaveis(supabase, setor), hoje)
    if destinatario is None:
        # Sem titular e sem gestor não há para quem despachar. Recusar é a
        # única saída honesta: acionar assim mandaria a demanda para o vazio e
        # o prazo correria contra ninguém.
        raise AtoRecusado(recusa_de_setor_sem_responsavel(setor))

    return AreaAcionavel(
        setor=setor,
        setor_id=do_cadastro.id,
        destinatario=destinatario,
        sigiloso=sigiloso,
        extrato=extrato,
        feriados=carregar_feriados(supabase),
        prazo_da_area=carregar_prazo_da_area(supabase, pedido.gravidade),
        # A conclusiva só é lida quando vai ser usada, que é a condicional de
        # sempre: caso que já tem prazo conclusivo não recalcula, e ler a célula
        # dele seria uma ida ao banco para jogar fora.
        prazo_conclusivo=(
            carregar_prazo_conclusivo(supabase, pedido.gravidade) if not caso.get("prazo_conclusivo_em") else None
        ),
    )


def recusa_de_setor_sem_responsavel(setor: str) -> str:
    """A frase que o ouvidor lê quando a área escolhida não tem para quem
    despachar. Uma só, porque a validação e o redirecionamento recusam pelo
    mesmo motivo e o critério de aceite da #708 pede a MESMA frase nos dois."""
    return f"O setor {setor} não tem titular nem gestor vigente. Cadastre o responsável antes de acionar a área."


@dataclass
class AndamentoDoAcionamento:
    """Até onde o acionamento chegou quando ele falha no meio.

    Mutável e passado de fora de propósito: quem chama precisa saber, no
    `except`, se o caso ainda está em `em_classificacao`, e a exceção não carrega
    essa informação. Reler o caso do banco para descobrir seria uma ida a mais
    justamente no caminho em que o banco acabou de falhar.

    Um campo só, e é o único fato que muda a resposta ao ouvidor: depois da
    transição de entrada, nenhuma frase pode afirmar que o caso está em
    classificação (rodada 2 de review do PR #714).

    O campo é uma AFIRMAÇÃO, e o nome carrega isso: ele só fica `True` enquanto
    o código SABE que o caso continua em classificação. Ele cai para `False` nos
    dois casos em que a frase que afirma esse estado seria arriscada: quando a
    transição de entrada commitou (o caso saiu, e o código viu) e quando ela pode
    ter commitado sem o código saber (falha de rede, sem resposta do servidor).
    Um campo chamado "saiu" teria que mentir no segundo caso para acertar a
    frase, e foi a rodada 3 de review que encontrou esse segundo caso."""

    o_caso_continua_em_classificacao: bool = True


def acionar_a_area(
    supabase,
    me: dict,
    caso: dict,
    pedido,
    area: AreaAcionavel,
    agora: dt.datetime,
    acao_no_log: str,
    andamento: AndamentoDoAcionamento,
) -> dict:
    """O despacho em si: transição para `aguardando_area`, marco T1, prazo da
    área, revogação dos links da área anterior e o email ao responsável.

    Extraído da rota de validação na issue #708 sem mudar uma linha da ordem,
    porque é ele que o Redirecionamento reusa: a área nova tem que receber o
    caso exatamente como qualquer outro acionamento receberia (T1 novo, prazo
    da área cheio, prazo conclusivo congelado, `nova_demanda` com link novo).
    Uma segunda implementação do despacho seria uma segunda chance de esquecer
    um dos carimbos que este bloco zera.

    `caso` é o caso como foi LIDO, e não relido: o `setor` que ele carrega é o
    da área ANTERIOR, e é a comparação com ele que decide o destino do carimbo
    do estouro consumado.

    `acao_no_log` é o nome do ato no registro de acesso, e é parâmetro porque
    o registro precisa distinguir quem chamou: redirecionamento e validação
    chegam ao mesmo despacho por decisões diferentes do ouvidor, e a auditoria
    (LGPD, ADR 0034) não pode contar as duas como a mesma coisa.

    `andamento` é carimbado assim que a transição de entrada commita, para quem
    chamou poder responder sem afirmar um estado que ninguém conferiu. A rota de
    validação passa um e ignora: ela parte de `em_classificacao` e não tem outra
    frase a escolher."""
    manifestacao_id = caso["id"]
    setor = area.setor
    destinatario = area.destinatario
    # Nada aqui lê a tabela de prazos nem o calendário: os dois vieram do
    # `conferir_o_acionamento`, para nenhuma leitura de banco sobrar depois do
    # ponto sem volta do redirecionamento (review do PR #714).
    feriados = area.feriados
    vencimento = calcular_vencimento(agora, area.prazo_da_area, feriados)

    # O prazo conclusivo do caso (D-10, RN-55), congelado aqui pelo mesmo
    # motivo do prazo da área: mudar a tabela de prazos amanhã não pode mover o
    # compromisso de um caso já despachado.
    #
    # A origem da contagem é o T0 (a entrada da manifestação), não `agora`: a
    # célula `conclusiva` da tabela mede o caso INTEIRO, de T0 até T3. Contar
    # da validação daria à Ouvidoria um prazo novo a cada dia que o caso passa
    # esperando triagem, e o atraso da própria triagem sumiria da conta.
    #
    # A guarda do None é o contrato de `entrada_da_manifestacao`, não medo da
    # coluna: `contato_em` é NOT NULL desde a migration 066, então na prática o
    # T0 sempre existe. Se um dia não existir, a coluna fica vazia em vez de
    # receber um prazo chutado do relógio de parede.
    #
    # O caso que JÁ tem prazo conclusivo não recalcula (issue #601). Esta é uma
    # regra NOVA, e ela merece ser lida como tal: a migration 091 diz que o
    # prazo conclusivo é "calculado e CONGELADO na validação", o que até aqui
    # queria dizer "recalculado a cada passagem por esta rota", como o
    # `prazo_area_em` continua sendo.
    #
    # O reacionamento do caso devolvido à Ouvidoria chega por esta mesma porta,
    # e com a gravidade eventualmente corrigida. Recalcular ali moveria o
    # compromisso feito ao MANIFESTANTE (T0 até T3) por causa de um ajuste
    # interno de área, que ele não pediu e nem fica sabendo. Então o
    # congelamento passa a valer a partir do PRIMEIRO despacho: quem já tem
    # data, mantém.
    #
    # O prazo da área é o avesso e continua sendo: ele descreve o compromisso da
    # área que está com o caso agora, e a área mudou.
    #
    # Pendência conhecida, registrada na issue #601: o caso despachado como
    # `medio` e reacionado como `critico` mantém a data do médio, e `critico`
    # não tem célula conclusiva na tabela. É caso de borda maior que esta fatia.
    entrada = ouvidoria_prorrogacao.entrada_da_manifestacao(caso)
    conclusivo_congelado = caso.get("prazo_conclusivo_em")
    vencimento_conclusivo = (
        calcular_vencimento(entrada, area.prazo_conclusivo, feriados)
        if entrada is not None and not conclusivo_congelado and area.prazo_conclusivo is not None
        else None
    )

    # A classificação que o ouvidor digitou é gravada antes da transição: se a
    # corrida com outra transição recusar o passo, o que sobra no caso é o
    # trabalho de classificação, que não faz mal a ninguém. O extrato entra
    # junto pelo mesmo motivo, e porque o email é montado a partir do caso: o
    # que o setor lê tem que estar gravado antes de o email sair.
    #
    # O `setor` NÃO entra aqui, e a exceção é a regra da issue #601. Ele deixou
    # de ser só classificação: é ele que responde "a área mudou?", e essa
    # resposta decide se o carimbo do estouro consumado pela área anterior sai
    # ou fica. Gravado numa tentativa que FALHOU, ele responderia a pergunta na
    # tentativa seguinte: o ouvidor repete o despacho com a mesma área nova, a
    # comparação diz que nada mudou, e a área CERTA nasce carregando o atraso da
    # área ERRADA. `cumprimento_da_area` lê o estouro consumado antes de tudo, e
    # nada limpa esse carimbo depois. É o dano da ADR 0048, decisão 2, entrando
    # pelo caminho de erro. Ele vai com o marco T1, logo depois da transição, e
    # continua chegando antes do email: quem despacha o email é o
    # `despachar_agora_se_puder`, mais abaixo.
    #
    # O marco T1 e o prazo da área também NÃO entram aqui: eles descrevem um
    # acionamento que aconteceu, e carimbá-los antes da RPC deixaria um caso
    # recusado com hora de validação e vencimento de um despacho que nunca
    # existiu. Vão logo depois da transição valer.
    classificacao = {
        "tipo_manifestacao": pedido.tipo_manifestacao,
        "sigilo_reforcado": area.sigiloso,
        "gravidade": pedido.gravidade,
        "extrato_para_o_setor": area.extrato,
    }
    if pedido.categoria:
        classificacao["categoria"] = pedido.categoria
    supabase.table("ouvidoria_protocolos").update(classificacao).eq("id", manifestacao_id).execute()

    observacao = f"Validada e acionada: setor {setor}, gravidade {pedido.gravidade}"
    if pedido.observacao:
        observacao = f"{observacao}. {pedido.observacao}"
    try:
        resultado = _no_banco(
            lambda: supabase.rpc(
                "ouvidoria_transicionar",
                {
                    "p_manifestacao_id": manifestacao_id,
                    "p_estado_novo": "aguardando_area",
                    "p_autor_id": me["id"],
                    "p_autor_nome": me.get("nome_completo") or me["id"],
                    "p_observacao": observacao,
                    "p_desfecho": None,
                    "p_desfecho_descricao": None,
                },
            )
        )
    except acesso_a_dados.Recusado as exc:
        # O servidor RESPONDEU um erro, então o statement foi cancelado e o caso
        # continua onde estava. É por isso que este ramo não mexe no
        # `andamento`: aqui dá para saber.
        raise AtoRecusado("Transição recusada") from exc
    except acesso_a_dados.ErroDoBanco as exc:
        if not _sem_resposta(exc):
            logger.error("Erro na RPC ouvidoria_transicionar durante a validação (código %s)", _codigo(exc))
            raise FalhaNoAto("Erro ao acionar a área") from exc
        # Aqui NÃO dá para saber, e é a diferença inteira (rodada 3 de review do
        # PR #714). `HTTPError` é timeout, conexão recusada e pool esgotado:
        # nenhum deles nasce de uma resposta do servidor, então o `ReadTimeout`
        # não prova que o Postgres deixou de executar. A transição pode ter
        # COMMITADO e a resposta não ter voltado no tempo.
        #
        # O carimbo cai para "não sei", e é o que impede a mentira: sem isto, o
        # redirecionamento respondia "o caso está em classificação, use Validar e
        # acionar" para um caso que já estava em `aguardando_area`, e o botão que
        # a frase manda usar devolve 409 nesse estado.
        #
        # A doutrina é a mesma do ramo da RPC de SAÍDA, que também se recusa a
        # inferir "exceção levantada logo não commitou". A diferença de forma é
        # deliberada: lá é preciso DECIDIR se o prazo volta, e cada estado pede
        # uma ação diferente, então o código sonda com o `restaurar`, cujo filtro
        # carrega a resposta. Aqui só se escolhe uma FRASE, e a frase de estado
        # indeterminado é verdadeira nos dois estados possíveis. Sondar seria uma
        # ida a mais ao banco, justamente quando ele acabou de não responder,
        # para escolher entre uma frase verdadeira em um caso e outra verdadeira
        # nos dois.
        andamento.o_caso_continua_em_classificacao = False
        logger.error(
            "Falha de rede na RPC ouvidoria_transicionar durante o acionamento da manifestação %s (%s)",
            manifestacao_id,
            type(_origem(exc)).__name__,
        )
        raise FalhaNoAto("Erro ao acionar a área") from exc

    # A transição de ENTRADA commitou: o caso já não está em `em_classificacao`.
    #
    # Este carimbo existe para quem chamou poder responder honestamente numa
    # falha adiante. Quem redireciona precisa saber disto e não tem outro jeito
    # de saber: daqui para baixo toda falha deixa o caso FORA da classificação, e
    # uma frase dizendo "o caso está em classificação, use Validar e acionar"
    # afirmaria um estado que ninguém conferiu e apontaria um ato que a própria
    # API recusa nesse estado (achado da rodada 2 de review do PR #714).
    #
    # A marca é AQUI, e não depois do update do marco T1: entre esta linha e ele
    # o caso está em `aguardando_area` com a área ANTIGA e sem vencimento, que
    # também não é "em classificação".
    andamento.o_caso_continua_em_classificacao = False

    # Agora a transição existe: o marco e o vencimento podem ser carimbados.
    # Falha aqui é falha de infraestrutura e não pode passar em silêncio, senão
    # o setor recebe um email com prazo que o painel não mostra.
    #
    # `dados_incompletos` fica de fora: ele marca identificação pela metade
    # (nome sem contato, migration 064), e a validação classifica tipo, área e
    # gravidade sem pedir nem completar dado de quem manifestou. Zerar aqui
    # apagaria a sinalização do caso pela metade sem ninguém ter completado nada.
    #
    # O reacionamento do caso devolvido à Ouvidoria (issue #601) passa por
    # aqui: ele vem de `em_classificacao` como qualquer acionamento, e é este
    # bloco que apaga o que sobrou do despacho anterior.
    #
    # Sempre saem:
    #
    # - os carimbos dos jobs de prazo, senão o prazo INTEIRO que a área acabou
    #   de receber não vira véspera, nem cobrança, nem escada: cada job pula o
    #   degrau que já tem carimbo, e alguns tiram o caso da varredura inteira
    #   (issue #373);
    # - `minutos_pausados`, o crédito de tempo que a retomada já somou ao
    #   vencimento ANTIGO. O vencimento acabou de ser jogado fora e o novo
    #   nasce inteiro: mantido, o Dossiê diria à área que "esse tempo saiu do
    #   seu prazo" sobre um prazo que nasceu agora, e `_minutos_de_resposta`
    #   descontaria do tempo dela no ranking da Diretoria. É a mesma limpeza da
    #   reabertura por reincidência, pelo motivo escrito lá.
    #
    # No primeiro acionamento os dois já são nulos ou zero (pausa só existe
    # depois de o caso ter ido à área), então zerá-los sempre não cria caso
    # especial nenhum.
    #
    # `area_estourou_em` sai SÓ QUANDO A ÁREA MUDA, e a diferença é a regra
    # inteira. Ele é a memória do estouro que uma área consumou, e o indicador
    # de cumprimento o lê antes do vencimento vigente (issue #374):
    #
    # - área trocada: mantê-lo faria a área CERTA nascer estourada por culpa de
    #   quem despachou errado, que é o que a ADR 0048, decisão 2, quis evitar;
    # - mesma área reconfirmada (a tela permite, e é caso previsto): zerá-lo
    #   transformaria a devolução num jeito de a área limpar a própria ficha,
    #   que é justamente o que a migration 076 existe para impedir. O atraso
    #   aconteceu, e o número tem que refletir comportamento (PRD #318,
    #   história 5).
    #
    # A comparação é contra o `setor` LIDO no começo desta requisição, e é por
    # isso que a coluna só passa a valer o setor novo aqui embaixo: uma
    # tentativa que falhou antes da transição não pode responder por "a área
    # mudou?" na tentativa seguinte.
    fechamento_do_despacho_anterior = {"minutos_pausados": 0} | ouvidoria_prorrogacao.carimbos_a_zerar()
    if setor != caso.get("setor"):
        fechamento_do_despacho_anterior["area_estourou_em"] = None
    marcos_do_despacho = {
        "setor": setor,
        "setor_id": area.setor_id,
        "prazo_area_em": vencimento.isoformat() if vencimento else None,
        "validada_em": agora.isoformat(),
        "validada_por": me["id"],
    } | fechamento_do_despacho_anterior
    # A coluna fica FORA do update quando já tem data, em vez de ser reescrita
    # com o mesmo valor: reescrever obrigaria a ler e devolver o instante
    # exato, e um arredondamento de leitura moveria o compromisso em silêncio.
    if not conclusivo_congelado:
        marcos_do_despacho["prazo_conclusivo_em"] = vencimento_conclusivo.isoformat() if vencimento_conclusivo else None
    try:
        _no_banco(lambda: supabase.table("ouvidoria_protocolos").update(marcos_do_despacho).eq("id", manifestacao_id))
    except acesso_a_dados.ErroDoBanco as exc:
        if not _sem_resposta(exc):
            logger.error("Falha ao gravar o marco T1 da manifestação %s (código %s)", manifestacao_id, _codigo(exc))
            raise FalhaNoAto(
                # A área entrou nesta escrita junto com o marco (issue #601),
                # então ela também não ficou gravada: o caso continua mostrando
                # a área anterior, e a frase precisa dizer isso.
                #
                # O servidor RESPONDEU o erro, então o update foi cancelado e
                # esta frase pode afirmar. O irmão logo abaixo não pode.
                "O caso mudou de estado, mas a área, o prazo e o marco da validação não foram gravados, "
                "e o setor não foi notificado. Confira a manifestação no painel."
            ) from exc
        # O mesmo par do `except APIError` da RPC de entrada, pelo mesmo motivo
        # (varredura da rodada 3 de review do PR #714): sem resposta do servidor,
        # o update pode ter commitado. A frase do ramo de cima afirma que a área,
        # o prazo e o marco NÃO foram gravados, e aqui isso não se sabe.
        #
        # Antes desta rodada o `httpx` escapava cru daqui: no redirecionamento
        # ele caía no `except Exception` do orquestrador (que responde a frase
        # neutra, correta), mas na rota de validação virava um 500 do FastAPI sem
        # corpo nenhum, e o ouvidor não lia nada.
        logger.error(
            "Falha de rede ao gravar o marco T1 da manifestação %s (%s)", manifestacao_id, type(_origem(exc)).__name__
        )
        raise FalhaNoAto(
            "O caso mudou de estado, mas a gravação da área, do prazo e do marco da validação não foi "
            "confirmada, e o setor não foi notificado. Confira a manifestação no painel."
        ) from exc

    # Os links vivos do caso caem AQUI, antes de o email do acionamento novo
    # emitir o dele (issue #707, ADR 0055). A ordem é a regra inteira: emitir
    # primeiro derrubaria junto o link que acabou de sair para a área nova.
    #
    # Esta rota é a única porta que sai de `em_classificacao`, então ela cobre
    # também o reacionamento depois de uma Devolução à Ouvidoria, que é por
    # onde o buraco já existe hoje: o link do acionamento anterior e o de cada
    # cobrança da área antiga voltavam a valer quando o caso retornava a
    # `aguardando_area`, e a área errada respondia pelo caso da área certa.
    #
    # Falhar aqui é parar o despacho, e não seguir em silêncio: o email que
    # sairia logo abaixo abre uma porta de escrita sem login para a área nova
    # enquanto a antiga continua com a dela.
    # `HTTPError` entra na tupla junto com `APIError` pelo motivo de sempre
    # neste arquivo: timeout, conexão recusada e pool esgotado nascem ANTES de
    # existir resposta HTTP, então não são `APIError` e escapariam crus. O 500
    # genérico que o FastAPI devolveria não carrega a frase abaixo, que é a
    # única coisa que este bloco entrega ao ouvidor, e a segunda tentativa dele
    # bate na recusa "Este caso já está com a área", porque o caso transicionou.
    #
    # A ciência de elogio que ainda esperava o clique cai junto (issue #1618):
    # o elogio redirecionado como reclamação deixaria o link e o reenvio da
    # área antiga vivos, e o reenvio levaria a ela o extrato da área nova.
    try:
        ouvidoria_setor_tokens.revogar_os_vivos(supabase, manifestacao_id, agora)
        ouvidoria_acionamentos.devolver_as_pendentes(supabase, manifestacao_id)
    except Exception as exc:
        if not _e_do_banco(exc):
            raise
        # `code` só existe no `APIError`: lido direto, o log da falha de rede
        # quebraria dentro do próprio tratamento de erro.
        logger.error(
            "Falha ao revogar os links do portal da manifestação %s (código %s)",
            manifestacao_id,
            _codigo(exc),
        )
        raise FalhaNoAto(
            "O caso mudou de estado, mas os links da área anterior não foram derrubados e o setor não foi "
            "notificado. Confira a manifestação no painel."
        ) from exc

    notificacao = ouvidoria_notificacoes.registrar(
        supabase,
        manifestacao_id=manifestacao_id,
        gatilho=ouvidoria_notificacoes.GATILHO_NOVA_DEMANDA,
        destinatario_nome=destinatario.nome,
        destinatario_email=destinatario.email,
        papel_destinatario=destinatario.papel,
        enviar_a_partir_de=ouvidoria_notificacoes.quando_enviar(agora, pedido.gravidade, feriados),
    )
    if notificacao is None:
        # Sem linha na fila não há email, não há registro no caso e não há botão
        # de reenvio: o prazo correria contra um setor que ninguém avisou. Mesma
        # régua da gravação do marco T1 acima, o caso não pode mentir ao ouvidor.
        logger.error("Falha ao registrar o acionamento da manifestação %s", manifestacao_id)
        raise FalhaNoAto(
            "O caso mudou de estado, mas o setor não foi notificado e o acionamento não ficou registrado. "
            "Confira a manifestação no painel."
        )
    ouvidoria_notificacoes.despachar_agora_se_puder(supabase, notificacao, agora, feriados)

    if destinatario.alerta_diretoria:
        alertar_diretoria_sem_titular(supabase, manifestacao_id, destinatario.nome, pedido.gravidade, agora, feriados)

    if pedido.gravidade == "critico":
        # Caso crítico não espera degrau nenhum da escada: a Diretoria
        # Executiva sabe no momento da validação (PRD #318, história 18).
        ouvidoria_escalonamento.alertar_diretoria_caso_critico(supabase, manifestacao_id, agora, feriados)

    # A outra ação que carimba o visto (issue #521). Validar pela lista despacha
    # o caso sem abrir o Dossiê, e o movimento da transição acendia o ponto do
    # caso que o ouvidor acabou de triar.
    #
    # A POSIÇÃO é regra, não arrumação: fica no fim do corpo porque o alerta de
    # caso crítico, logo acima, também grava movimento na trilha (fora da RPC).
    # Carimbar antes dele faria TODO caso crítico validado voltar com o ponto
    # aceso, sem erro nenhum. Escrita nova na trilha desta rota entra ANTES
    # desta linha.
    carimbar_visto_da_acao(supabase, manifestacao_id)
    registrar_acesso(supabase, me, manifestacao_id, acao_no_log)
    row = resultado[0] if isinstance(resultado, list) else resultado
    completo = supabase.table("ouvidoria_protocolos").select(_CAMPOS_DOSSIE).eq("id", manifestacao_id).execute()
    if completo.data:
        row = completo.data[0]
    return {campo: row.get(campo) for campo in _CAMPOS_DOSSIE_TUPLA} | projetar_prazo(row, agora, feriados)


def acionador_do_tipo(pedido):
    """Qual despacho o tipo pede (issue #1618, ADR 0088, decisão 1).

    O tipo decide, nunca o ouvidor: o elogio vira acionamento de ciência e o
    resto segue no acionamento de resposta. A validação e o redirecionamento
    perguntam aqui, para o elogio mandado a outro setor continuar sendo ciência
    em vez de chegar à área nova com prazo e cobrança."""
    if pedido.tipo_manifestacao == ouvidoria_acionamentos.MOTIVO_ELOGIO:
        return acionar_a_ciencia_do_elogio
    return acionar_a_area


def acionar_a_ciencia_do_elogio(
    supabase,
    me: dict,
    caso: dict,
    pedido,
    area: AreaAcionavel,
    agora: dt.datetime,
    acao_no_log: str,
    andamento: AndamentoDoAcionamento,
) -> dict:
    """O elogio mandado ao setor só para ele confirmar que recebeu (ADR 0088,
    decisão 2).

    Mesma assinatura e mesma ordem do `acionar_a_area`, menos o que o elogio
    não tem: prazo da área (a coluna fica vazia, então nem a escada de cobrança
    nem os vencidos o enxergam), link do portal de resposta, alerta à Diretoria
    e aviso de caso crítico. Em troca nasce a ciência no registro de
    acionamento, e o email leva o botão "Elogio recebido"."""
    manifestacao_id = caso["id"]
    setor = area.setor
    destinatario = area.destinatario

    classificacao = {
        "tipo_manifestacao": pedido.tipo_manifestacao,
        "sigilo_reforcado": area.sigiloso,
        "gravidade": pedido.gravidade,
        "extrato_para_o_setor": area.extrato,
    }
    if pedido.categoria:
        classificacao["categoria"] = pedido.categoria
    supabase.table("ouvidoria_protocolos").update(classificacao).eq("id", manifestacao_id).execute()

    observacao = f"Validado e enviado ao setor {setor} para ciência do elogio, sem prazo de resposta"
    if pedido.observacao:
        observacao = f"{observacao}. {pedido.observacao}"
    try:
        resultado = _no_banco(
            lambda: supabase.rpc(
                "ouvidoria_transicionar",
                {
                    "p_manifestacao_id": manifestacao_id,
                    "p_estado_novo": "aguardando_area",
                    "p_autor_id": me["id"],
                    "p_autor_nome": me.get("nome_completo") or me["id"],
                    "p_observacao": observacao,
                    "p_desfecho": None,
                    "p_desfecho_descricao": None,
                },
            )
        )
    except acesso_a_dados.Recusado as exc:
        raise AtoRecusado("Transição recusada") from exc
    except acesso_a_dados.ErroDoBanco as exc:
        if _sem_resposta(exc):
            # Sem resposta do servidor a transição pode ter commitado: a mesma
            # regra do `acionar_a_area`.
            andamento.o_caso_continua_em_classificacao = False
            logger.error("Falha de rede na RPC ouvidoria_transicionar no envio do elogio %s", manifestacao_id)
        else:
            logger.error("Erro na RPC ouvidoria_transicionar no envio do elogio (código %s)", _codigo(exc))
        raise FalhaNoAto("Erro ao enviar o elogio") from exc
    andamento.o_caso_continua_em_classificacao = False

    # `prazo_area_em` vai VAZIO de propósito, inclusive no caso que já teve um
    # (o reacionamento de um caso devolvido): é a ausência dele que deixa o
    # elogio fora da cobrança e dos vencidos.
    marcos = {
        "setor": setor,
        "setor_id": area.setor_id,
        "prazo_area_em": None,
        "validada_em": agora.isoformat(),
        "validada_por": me["id"],
        "minutos_pausados": 0,
    } | ouvidoria_prorrogacao.carimbos_a_zerar()
    if setor != caso.get("setor"):
        marcos["area_estourou_em"] = None
    falha_depois_da_transicao = (
        "O caso mudou de estado, mas o elogio não foi enviado ao setor. Confira a manifestação no painel."
    )
    try:
        supabase.table("ouvidoria_protocolos").update(marcos).eq("id", manifestacao_id).execute()
        ouvidoria_setor_tokens.revogar_os_vivos(supabase, manifestacao_id, agora)
        ciencia = ouvidoria_acionamentos.criar_ciencia_do_elogio(
            supabase,
            manifestacao_id=manifestacao_id,
            setor=setor,
            responsavel_nome=destinatario.nome,
            responsavel_email=destinatario.email,
            agora=agora,
        )
    except Exception as exc:
        if not _e_do_banco(exc):
            raise
        logger.error("Falha ao gravar a ciência do elogio %s (código %s)", manifestacao_id, _codigo(exc))
        raise FalhaNoAto(falha_depois_da_transicao) from exc
    if ciencia is None:
        raise FalhaNoAto(falha_depois_da_transicao)

    notificacao = ouvidoria_notificacoes.registrar(
        supabase,
        manifestacao_id=manifestacao_id,
        gatilho=ouvidoria_notificacoes.GATILHO_CIENCIA_ELOGIO,
        destinatario_nome=destinatario.nome,
        destinatario_email=destinatario.email,
        papel_destinatario=destinatario.papel,
        # Elogio não é urgente em gravidade nenhuma: espera o expediente.
        enviar_a_partir_de=ouvidoria_notificacoes.quando_enviar(agora, None, area.feriados),
    )
    if notificacao is None:
        logger.error("Falha ao registrar o email do elogio da manifestação %s", manifestacao_id)
        raise FalhaNoAto(falha_depois_da_transicao)
    ouvidoria_notificacoes.despachar_agora_se_puder(supabase, notificacao, agora, area.feriados)

    carimbar_visto_da_acao(supabase, manifestacao_id)
    registrar_acesso(supabase, me, manifestacao_id, acao_no_log)
    row = resultado[0] if isinstance(resultado, list) else resultado
    completo = supabase.table("ouvidoria_protocolos").select(_CAMPOS_DOSSIE).eq("id", manifestacao_id).execute()
    if completo.data:
        row = completo.data[0]
    return {campo: row.get(campo) for campo in _CAMPOS_DOSSIE_TUPLA} | projetar_prazo(row, agora, area.feriados)


# =====================================================================
# O envio ao Núcleo de Segurança do Paciente (issue #1621, ADR 0088)
# =====================================================================

NUCLEO_SEM_SETOR = (
    "O setor do Núcleo de Segurança do Paciente não está configurado. Escolha o setor em Responsáveis "
    "por setor antes de enviar."
)
NUCLEO_JA_ENVIADO = "Este caso já foi enviado ao Núcleo de Segurança do Paciente."


@dataclass(frozen=True)
class NucleoAcionavel:
    """O Núcleo pronto para receber o caso, conferido sem escrever nada."""

    setor: str
    destinatario: Destinatario
    feriados: frozenset[dt.date]


def conferir_o_nucleo(supabase, hoje: dt.date) -> NucleoAcionavel:
    """Tudo o que pode recusar o envio ao Núcleo, sem escrever nada: o setor
    configurado e alguém vigente para receber. Mesmas recusas do acionamento
    da área, porque o Núcleo é um setor como os outros (ADR 0088, decisão 3)."""
    try:
        setor = ouvidoria_nucleo.setor_configurado(supabase)
    except Exception as exc:
        if not _e_do_banco(exc):
            raise
        logger.error("Falha ao ler o setor do Núcleo na configuração da Ouvidoria")
        raise ForaDoAr("Não foi possível ler a configuração da Ouvidoria agora. Tente de novo em instantes.") from exc
    if not setor:
        raise AtoRecusado(NUCLEO_SEM_SETOR)
    destinatario = escolher_destinatario(carregar_responsaveis(supabase, setor), hoje)
    if destinatario is None:
        raise AtoRecusado(recusa_de_setor_sem_responsavel(setor))
    return NucleoAcionavel(setor=setor, destinatario=destinatario, feriados=carregar_feriados(supabase))


NUCLEO_SEM_DECISAO = (
    "O agente apontou este caso ao Núcleo de Segurança do Paciente. Antes de validar, confirme o envio ao "
    "Núcleo ou descarte com o motivo."
)
NUCLEO_DESCARTE_SEM_MOTIVO = "Para descartar o envio ao Núcleo de Segurança do Paciente, escreva o motivo em uma linha."


def conferir_a_decisao_do_nucleo(caso: dict, pedido) -> str | None:
    """A decisão sobre o Núcleo que a validação vai aplicar, ou None quando não
    há nada a aplicar (ADR 0088, decisão 4). Não escreve nada.

    Caso já enviado ao Núcleo não recebe outra decisão: a ciência existe e a
    investigação corre por fora. Caso já decidido (o devolvido à Ouvidoria que
    volta à validação) não pede a decisão de novo."""
    if caso.get("nsp_decisao") == ouvidoria_nucleo.CONFIRMADO:
        return None
    if pedido.nsp_decisao == ouvidoria_nucleo.DESCARTADO and not pedido.nsp_motivo:
        raise PedidoIncompleto(NUCLEO_DESCARTE_SEM_MOTIVO)
    if pedido.nsp_decisao is None and caso.get("nsp_sugerido") and caso.get("nsp_decisao") is None:
        raise PedidoIncompleto(NUCLEO_SEM_DECISAO)
    return pedido.nsp_decisao


def mandar_ao_nucleo(
    supabase, me: dict, caso: dict, nucleo: NucleoAcionavel, gravidade, agora, tarefas: BackgroundTasks
) -> dict:
    """O envio em si, com a recusa que o banco dá quando o caso já tem a
    ciência do Núcleo (índice único da migration 139). A notificação que nasce
    no envio vai ao agente de triagem do Núcleo depois da resposta (#2341)."""
    falha = "Não foi possível enviar o caso ao Núcleo agora. Tente de novo em instantes."
    try:
        ciencia = ouvidoria_nucleo.enviar(
            supabase,
            caso=caso,
            setor=nucleo.setor,
            destinatario=nucleo.destinatario,
            gravidade=gravidade,
            autor=me,
            agora=agora,
            feriados=nucleo.feriados,
            tarefas=tarefas,
        )
    except Exception as exc:
        erro = acesso_a_dados.traduzir(exc)
        if erro is None:
            raise
        if isinstance(erro, acesso_a_dados.Conflito):
            raise AtoRecusado(NUCLEO_JA_ENVIADO) from exc
        if _sem_resposta(exc):
            logger.error("Falha de rede ao enviar o caso %s ao Núcleo", caso["id"])
            raise ForaDoAr(falha) from exc
        logger.error("Falha ao enviar o caso %s ao Núcleo (código %s)", caso["id"], _codigo(exc))
        raise FalhaNoAto(falha) from exc
    if ciencia is None:
        raise FalhaNoAto(falha)
    return ciencia


# =====================================================================
# As operações (issue #2487): o router chama estas e só traduz a recusa
# =====================================================================

# O que a validação precisa saber do caso.
#
# `contato_em` e `data_abertura` entram pelo prazo conclusivo: ele é contado do
# T0, e sem essas duas colunas aqui o cálculo não teria de onde partir (issue
# #479). `prazo_conclusivo_em` e `setor` entram pelo reacionamento do caso
# devolvido (issue #601): o primeiro para o compromisso com o manifestante não
# ser movido, o segundo para saber se a área MUDOU, que é o que decide o
# destino do carimbo do estouro consumado.
#
# Os dois carimbos do apagamento entram na MESMA tupla (issue #669). Este
# `select` é recortado à mão, e sem eles aqui a guarda logo abaixo leria `None`
# para sempre: nasceria morta, com a chamada no lugar certo e a suíte verde.
#
# O apontamento do agente e a decisão sobre o Núcleo entram pela trava da issue
# #1621: com apontamento e sem decisão, validar é recusado antes de qualquer
# efeito.
_CAMPOS_DA_VALIDACAO = (
    "id, status, sigilo_reforcado, tipo_manifestacao, contato_em, data_abertura, "
    "prazo_conclusivo_em, setor, anonimizada_em, apagamento_pedido_em, nsp_sugerido, nsp_decisao"
)

_CAMPOS_DO_ENVIO_AO_NUCLEO = "id, protocolo, status, gravidade, nsp_decisao, anonimizada_em, apagamento_pedido_em"


def validar_e_acionar(
    supabase, me: dict, manifestacao_id: str, pedido, agora: dt.datetime, tarefas: BackgroundTasks
) -> dict:
    """Valida a manifestação e aciona a área na mesma ação; o elogio vira
    ciência (o tipo decide, `acionador_do_tipo`). Devolve o Dossiê.

    É a única porta do despacho: nenhum processo automático acorda um setor
    (ADR 0034, decisão 3). O vencimento é calculado aqui e PERSISTIDO: mudar a
    tabela de prazos depois não move o prazo que o setor recebeu por email."""
    caso = _manifestacao_pedida(supabase, manifestacao_id, _CAMPOS_DA_VALIDACAO)
    # O caso apagado não é despachado (issue #669). Vem antes das conferências
    # de estado porque é a guarda que esta porta tinha por consequência, e
    # porque o que ela impede é o pior efeito da lista: validar é a ÚNICA porta
    # do despacho (ADR 0034, decisão 3) e manda para fora do painel o relato
    # integral por email, mais um token do portal, de um caso que a Diretoria
    # mandou apagar.
    _barrar_caso_apagado(caso, "validado e acionado")
    # Acionar é ir de `em_classificacao` para `aguardando_area`. Chegar aqui
    # vindo de `respondido` ou de `aguardando_area` seria DEVOLUÇÃO, que tem
    # porta própria e regra própria (motivo obrigatório, meio prazo). O grafo
    # sozinho não separa mais os dois desde a issue #334, então quem separa é
    # esta guarda: sem ela, revalidar acordaria o setor de novo pelo mesmo
    # motivo e ainda daria prazo cheio a quem respondeu mal.
    if e_devolucao(caso["status"], "aguardando_area"):
        raise AtoRecusado(RECUSA_DO_CASO_JA_NA_AREA)
    try:
        validar_transicao(caso["status"], "aguardando_area")
    except TransicaoInvalidaError as exc:
        raise AtoRecusado(str(exc)) from exc

    # As conferências que não escrevem nada acontecem juntas, ANTES de qualquer
    # efeito, e o resultado delas é o que o acionamento consome (issue #708). A
    # separação existe para o Redirecionamento: lá o acionamento vem DEPOIS de
    # o caso já ter saído da área antiga, e uma recusa naquele ponto deixaria o
    # caso parado em `em_classificacao`. Redirecionar confere primeiro, e por
    # isso "nada acontece" quando a área nova não tem responsável (ADR 0055).
    hoje = agora.astimezone(FUSO_HOSPITAL).date()
    # A decisão sobre o Núcleo é conferida junto, ANTES de qualquer efeito
    # (issue #1621): com o apontamento do agente, validar sem decidir é
    # recusado, e descartar pede o motivo.
    decisao = conferir_a_decisao_do_nucleo(caso, pedido)
    nucleo = conferir_o_nucleo(supabase, hoje) if decisao == ouvidoria_nucleo.CONFIRMADO else None
    area = conferir_o_acionamento(supabase, caso, pedido, hoje)
    # A decisão é aplicada antes do acionamento da área: se o acionamento
    # falhar depois, a nova tentativa já não pede a decisão de novo, e o Núcleo
    # não recebe o caso duas vezes.
    if nucleo is not None:
        mandar_ao_nucleo(supabase, me, caso, nucleo, pedido.gravidade, agora, tarefas)
    elif decisao == ouvidoria_nucleo.DESCARTADO:
        try:
            ouvidoria_nucleo.descartar(supabase, caso=caso, motivo=pedido.nsp_motivo or "", autor=me, agora=agora)
        except Exception as exc:
            if not _e_do_banco(exc):
                raise
            logger.error("Falha ao gravar o descarte do Núcleo no caso %s", manifestacao_id)
            raise ForaDoAr(
                "Não foi possível gravar a decisão sobre o Núcleo agora. Tente de novo em instantes."
            ) from exc
    return acionador_do_tipo(pedido)(
        supabase,
        me,
        caso,
        pedido,
        area,
        agora,
        acao_no_log="validar_e_acionar",
        # Esta operação não lê o andamento: ela parte de `em_classificacao` e as
        # frases de falha do acionamento já dizem exatamente onde o caso ficou.
        # Quem precisa dele é o redirecionamento.
        andamento=AndamentoDoAcionamento(),
    )


def enviar_ao_nucleo(supabase, me: dict, manifestacao_id: str, agora: dt.datetime, tarefas: BackgroundTasks) -> dict:
    """O botão Enviar ao NSP do Dossiê, sempre disponível (ADR 0088, decisão 4).

    Com ou sem o apontamento do agente, e em qualquer estado do caso: a ciência
    do Núcleo corre em paralelo e não mexe no estado. O prazo do Recebido sai
    da gravidade gravada no caso (crítico na hora, os demais em 1 dia útil)."""
    caso = _manifestacao_pedida(supabase, manifestacao_id, _CAMPOS_DO_ENVIO_AO_NUCLEO)
    _barrar_caso_apagado(caso, "enviado ao Núcleo de Segurança do Paciente")
    if caso.get("nsp_decisao") == ouvidoria_nucleo.CONFIRMADO:
        raise AtoRecusado(NUCLEO_JA_ENVIADO)

    nucleo = conferir_o_nucleo(supabase, agora.astimezone(FUSO_HOSPITAL).date())
    ciencia = mandar_ao_nucleo(supabase, me, caso, nucleo, caso.get("gravidade"), agora, tarefas)
    registrar_acesso(supabase, me, manifestacao_id, "enviar_ao_nucleo")
    return {
        "nsp_decisao": ouvidoria_nucleo.CONFIRMADO,
        "selo": ouvidoria_nucleo.SELO,
        "setor": nucleo.setor,
        "prazo": ciencia.get("prazo"),
    }
