"""A Notificação de incidente do Núcleo (issue #1987, PRD #1979, ADR 0107).

Quem notifica conta o que aconteceu e não classifica. O formulário tem três
portas, e a origem vem de qual delas a pessoa usou, nunca de escolha dela: o QR
(`/notificar/qr`), o endereço (`/notificar`) e o botão "Notificar incidente"
do módulo, que já chega identificado pela sessão.

O protocolo NSP-AAAA-NNNN sai do banco no insert (migration 174). A anônima
ganha o código de acompanhamento da Ouvidoria, mostrado uma vez só: aqui só o
hash é guardado. Nada daqui lê ou grava IP ou identificador do aparelho: a
linha é montada só com os campos do envio.
"""

from __future__ import annotations

from typing import Any

from app.services import ouvidoria_acompanhamento
from app.services.seguranca_do_paciente import dados_minimos
from app.services.seguranca_do_paciente import dados_minimos as dados_minimos_da_notificacao

ORIGEM_QR = "qr"
ORIGEM_ENDERECO = "endereco"
ORIGEM_MODULO = "modulo"
# As portas das outras fatias: a ponte da Ouvidoria e o registro rápido.
ORIGENS = (
    ORIGEM_QR,
    ORIGEM_ENDERECO,
    ORIGEM_MODULO,
    "ouvidoria",
    "busca_ativa",
    "ronda",
    "reuniao_rapida",
    "auditoria",
    "outra",
)

RECEBIDA = "Recebida"
EM_ANALISE = "Em análise"
CONCLUIDA = "Concluída"
# Os estados do caso, na língua de quem notificou (PRD #1979).
ESTADO_PUBLICO: dict[str, str] = {
    "recebida": RECEBIDA,
    "em_triagem": EM_ANALISE,
    "classificada": EM_ANALISE,
    "em_analise_agregada": EM_ANALISE,
    "encaminhada": CONCLUIDA,
    "fora_de_escopo": CONCLUIDA,
}

# Os campos do relato que o envio traz, os mesmos nas três portas.
_CAMPOS_DO_RELATO = (
    "relato",
    "leito_ou_atendimento",
    "setor_id",
    "data_ocorrencia",
    "turno",
    "hora_aproximada",
    "chegou_ao_paciente",
    "grave_ou_morte",
    "percebido_ou_reclamacao",
)
# Os campos que só a trilha do QR traz (issue #2530): entram na linha só
# quando o envio os tem, e as outras portas seguem gravando o que gravavam.
_CAMPOS_DA_TRILHA = ("envolveu_paciente", "notivisa_tipo", "notivisa_sublista", "feito_na_hora")


def registrar(
    supabase,
    relato: dict[str, Any],
    *,
    origem: str,
    anonimo: bool,
    nome: str | None = None,
    contato: str | None = None,
    notificante_id: str | None = None,
) -> dict[str, Any]:
    """Grava a notificação e devolve o recibo: o id, o protocolo e, na
    anônima, o código de acompanhamento, que não fica guardado em lugar
    nenhum. O id é para ligar os anexos, registrar os avisos da chegada e
    agendar a triagem do agente; quem notificou não o recebe."""
    if origem not in ORIGENS:
        raise ValueError(f"Origem desconhecida: {origem!r}")
    linha: dict[str, Any] = {campo: relato.get(campo) for campo in _CAMPOS_DO_RELATO}
    linha.update({campo: relato[campo] for campo in _CAMPOS_DA_TRILHA if campo in relato})
    linha["origem"] = origem
    linha["anonimo"] = anonimo
    codigo: str | None = None
    if anonimo:
        codigo = ouvidoria_acompanhamento.gerar_codigo()
        linha["codigo_acompanhamento_hash"] = ouvidoria_acompanhamento.hash_do_codigo(codigo)
    else:
        linha["notificante_id"] = notificante_id
        linha["notificante_nome"] = nome
        linha["notificante_contato"] = contato
    gravada = supabase.table("nsp_notificacoes").insert(linha).execute().data[0]
    recibo: dict[str, Any] = {
        "id": gravada["id"],
        "protocolo": gravada["protocolo"],
        "criado_em": gravada.get("criado_em"),
    }
    if codigo:
        recibo["codigo_acompanhamento"] = codigo
    return recibo


def gravar_paciente(supabase, notificacao_id: str, paciente: dict[str, Any]) -> None:
    """O Paciente da notificação no campo próprio (ADR 0119, decisão 2),
    fora do relato, também na anônima."""
    supabase.table("nsp_pacientes_da_notificacao").insert(
        {
            "notificacao_id": notificacao_id,
            "nome": paciente.get("nome"),
            "leito": paciente.get("leito"),
            "atendimento": paciente.get("atendimento"),
        }
    ).execute()


ORIGEM_OUVIDORIA = "ouvidoria"
_LIMITE_DO_RELATO = 10000
# Os campos do Encaminhar da Ouvidoria (ADR 0125) nos Dados mínimos do Núcleo.
_DA_OUVIDORIA_AO_NUCLEO = {"paciente": "paciente", "data": "data", "setor": "setor", "fato": "o_que_aconteceu"}


def criar_caso_da_ouvidoria(
    supabase,
    *,
    manifestacao_id: str,
    relato: str | None,
    justificativa_tecnica: str | None,
    setor_id: str | None,
    data_ocorrencia: str | None,
    turno: str | None,
    hora_aproximada: str | None,
    dados_minimos=None,
) -> dict[str, Any]:
    """A notificação de origem Ouvidoria (issue #1997, ADR 0107 decisão 7).
    Devolve o id, o protocolo e se ela nasceu agora (`nasceu`).

    Com a conferência dos Dados mínimos do Encaminhar (`dados_minimos`, issue
    #2369, ADR 0125), o paciente vai ao Paciente da notificação, fora do
    relato, e o que o ouvidor completou ou marcou como não informado, com o
    motivo, vai a `dados_da_ouvidoria`.

    Quem manifestou não entra: nem nome, nem contato, nem código. O nome só
    vai quando quem manifesta é o próprio paciente, e vai como paciente
    (ADR 0125, decisão 6). Uma
    manifestação vira uma notificação só: o índice único recusa a segunda
    (23505), e a nova tentativa do envio segue com a que ficou, com `nasceu`
    falso: só a que nasce vai ao agente de triagem (issue #2341)."""
    from postgrest.exceptions import APIError

    linha: dict[str, Any] = {
        "origem": ORIGEM_OUVIDORIA,
        "manifestacao_id": manifestacao_id,
        "relato": ((relato or "").strip() or "A Ouvidoria não registrou o relato original.")[:_LIMITE_DO_RELATO],
        "justificativa_tecnica": ((justificativa_tecnica or "").strip() or None),
        "setor_id": setor_id,
        "data_ocorrencia": data_ocorrencia,
        "turno": turno,
        "hora_aproximada": hora_aproximada,
        "anonimo": False,
    }
    paciente = None
    if dados_minimos is not None:
        paciente = dados_minimos.preenchidos.get("paciente")
        linha["dados_da_ouvidoria"] = {
            "completados": {c: v for c, v in dados_minimos.completados.items() if c in _DA_OUVIDORIA_AO_NUCLEO},
            "nao_informados": dict(dados_minimos.nao_informados),
        }
        linha["nao_informados"] = [
            _DA_OUVIDORIA_AO_NUCLEO[c] for c in dados_minimos.nao_informados if c in _DA_OUVIDORIA_AO_NUCLEO
        ]
        if paciente or "paciente" in dados_minimos.nao_informados:
            linha["envolveu_paciente"] = True
    _marcar_o_que_a_ouvidoria_nao_trouxe(linha, dados_minimos)
    nasceu = True
    try:
        gravada = supabase.table("nsp_notificacoes").insert(linha).execute().data[0]
    except APIError as erro:
        if erro.code != "23505":
            raise
        gravada = caso_da_manifestacao(supabase, manifestacao_id)
        if gravada is None:
            raise
        nasceu = False
    if paciente and paciente_do_caso(supabase, gravada["id"]) is None:
        supabase.table("nsp_pacientes_da_notificacao").insert(
            {
                "notificacao_id": gravada["id"],
                "nome": paciente.get("nome"),
                "nascimento": paciente.get("nascimento"),
                "atendimento": paciente.get("atendimento"),
            }
        ).execute()
    return {"id": gravada["id"], "protocolo": gravada.get("protocolo"), "nasceu": nasceu}


# Os campos que a Ouvidoria pode não trazer e que, sem nada, ficam "não
# informado": nada é preenchido em silêncio (issue #2531).
_SEM_PREENCHER_EM_SILENCIO = ("data", "plantao")


def _marcar_o_que_a_ouvidoria_nao_trouxe(linha: dict[str, Any], conferencia=None) -> None:
    """A regra única dos Dados mínimos (issue #2527) na origem Ouvidoria, que
    aceita "não informado" e nunca trava: a data do ocorrido e o plantão que o
    caso não trouxe entram como não informados. A data que o ouvidor escreveu
    na janela ou que consta no relato veio, só não como dia: não é marcada."""
    estados = dados_minimos_da_notificacao.estados(linha, paciente=None)
    veio_na_ouvidoria = set(conferencia.preenchidos) if conferencia is not None else set()
    marcas = list(linha.get("nao_informados") or [])
    for campo in _SEM_PREENCHER_EM_SILENCIO:
        if campo in veio_na_ouvidoria:
            continue
        if estados[campo] == dados_minimos_da_notificacao.AUSENTE:
            marcas.append(campo)
    if marcas:
        linha["nao_informados"] = marcas


def caso_da_manifestacao(supabase, manifestacao_id: str) -> dict[str, Any] | None:
    """A notificação que a manifestação virou, ou None (caso confirmado antes
    da Fase 2, que não foi importado)."""
    linhas = (
        supabase.table("nsp_notificacoes")
        .select("id, protocolo, estado")
        .eq("manifestacao_id", manifestacao_id)
        .limit(1)
        .execute()
        .data
    )
    return linhas[0] if linhas else None


def manifestacao_do_caso(supabase, caso_id: str) -> str | None:
    """A manifestação da Ouvidoria que o caso foi, ou None."""
    linhas = supabase.table("nsp_notificacoes").select("manifestacao_id").eq("id", caso_id).limit(1).execute().data
    return linhas[0].get("manifestacao_id") if linhas else None


def conferir(supabase, protocolo: str, codigo: str | None, contato: str | None) -> dict[str, Any] | None:
    """A notificação do protocolo, quando o código ou o contato conferem, ou
    `None` para toda recusa.

    Reusa as conferências da Ouvidoria: o código pelo hash, o contato pelo
    e-mail sem caixa ou pelos dígitos do telefone. A recusa é uma só, para não
    ensinar quais protocolos existem (`ouvidoria_acompanhamento`)."""
    linhas = (
        supabase.table("nsp_notificacoes")
        .select(
            "id, protocolo, estado, anonimo, codigo_acompanhamento_hash, notificante_contato, classificar_manualmente"
        )
        .eq("protocolo", (protocolo or "").strip().upper())
        .limit(1)
        .execute()
        .data
    )
    caso = linhas[0] if linhas else None
    if caso is None:
        if codigo:
            # A recusa por protocolo inexistente gasta o tempo de uma conferência.
            ouvidoria_acompanhamento._gastar_o_tempo_de_uma_conferencia(codigo)
        return None
    if caso.get("anonimo"):
        if not codigo or not ouvidoria_acompanhamento.codigo_confere(codigo, caso.get("codigo_acompanhamento_hash")):
            return None
    elif not contato or not ouvidoria_acompanhamento.contato_confere(
        contato, {"manifestante_contato": caso.get("notificante_contato")}
    ):
        return None
    return caso


def consultar(supabase, protocolo: str, codigo: str | None, contato: str | None) -> dict[str, str | None] | None:
    """O que a página de acompanhamento mostra, ou `None` para toda recusa."""
    caso = conferir(supabase, protocolo, codigo, contato)
    if caso is None:
        return None
    situacao = {"protocolo": caso["protocolo"], "estado": ESTADO_PUBLICO.get(caso.get("estado"), RECEBIDA)}
    if caso.get("estado") == "fora_de_escopo":
        # A orientação de uma frase da Presidência (issue #1995). O
        # encaminhamento importa a triagem, que importa este módulo.
        from app.services.seguranca_do_paciente import encaminhamento

        situacao["orientacao"] = encaminhamento.orientacao_ao_notificante(supabase, caso["id"])
    return situacao


_CAMPOS_DA_LISTA = (
    "id, protocolo, estado, origem, relato, leito_ou_atendimento, setor_id, data_ocorrencia, turno, "
    "hora_aproximada, chegou_ao_paciente, grave_ou_morte, percebido_ou_reclamacao, criado_em, "
    "anonimo, notificante_nome, notificante_contato, manifestacao_id"
)
# Abaixo do teto de linhas por resposta do PostgREST (1000 no Supabase).
TAMANHO_DA_PAGINA = 500


def _todas_as_linhas(supabase) -> list[dict[str, Any]]:
    """Toda notificação, página a página: a tela promete todos os casos, e uma
    consulta só pararia no teto do PostgREST sem avisar. Um caso que chegue no
    meio empurra os outros uma posição; o id descarta a repetição."""
    linhas: list[dict[str, Any]] = []
    vistas: set[str] = set()
    inicio = 0
    while True:
        pagina = (
            supabase.table("nsp_notificacoes")
            .select(_CAMPOS_DA_LISTA)
            .order("criado_em", desc=True)
            .order("numero", desc=True)
            .range(inicio, inicio + TAMANHO_DA_PAGINA - 1)
            .execute()
            .data
        ) or []
        for linha in pagina:
            if linha["id"] not in vistas:
                vistas.add(linha["id"])
                linhas.append(linha)
        if len(pagina) < TAMANHO_DA_PAGINA:
            return linhas
        inicio += TAMANHO_DA_PAGINA


def listar(supabase, *, com_identidade: bool, com_paciente: bool = False) -> list[dict[str, Any]]:
    """Todos os casos, do mais novo ao mais velho. A identidade de quem
    notificou só entra quando `com_identidade` (Presidência e Acesso pleno).
    O leito ou o atendimento do formulário do QR é o paciente e só entra
    com `com_paciente`, como no caso aberto (issue #2560)."""
    linhas = _todas_as_linhas(supabase)
    if not com_paciente:
        for linha in linhas:
            linha.pop("leito_ou_atendimento", None)
    return _apresentar(supabase, linhas, com_identidade=com_identidade)


def abrir(supabase, caso_id: str, *, com_identidade: bool, com_paciente: bool = False) -> dict[str, Any] | None:
    """Um caso, com o que a Ouvidoria apurou quando ele veio dela, ou None.

    Todo caso aberto leva os Dados mínimos, com o que falta (issue #2527). O
    Paciente da notificação só entra com `com_paciente` (a Presidência, quem
    investiga e o Acesso pleno), também na notificação anônima."""
    linhas = (
        supabase.table("nsp_notificacoes")
        .select(_CAMPOS_DA_LISTA + ", justificativa_tecnica, envolveu_paciente, nao_informados, dados_da_ouvidoria")
        .eq("id", caso_id)
        .limit(1)
        .execute()
        .data
    )
    if not linhas:
        return None
    linha = linhas[0]
    envolveu = linha.pop("envolveu_paciente", None)
    nao_informados = linha.pop("nao_informados", None) or []
    da_ouvidoria = linha.pop("dados_da_ouvidoria", None) or {}
    # O leito ou o atendimento que o formulário do QR grava na notificação
    # também é o paciente: sai do caso e só volta dentro de `paciente`.
    do_formulario = (linha.pop("leito_ou_atendimento", None) or "").strip() or None
    paciente = paciente_do_caso(supabase, caso_id)
    caso = _apresentar(supabase, linhas, com_identidade=com_identidade)[0]
    caso["dados_minimos"] = _o_que_falta(
        {
            **linha,
            "envolveu_paciente": envolveu,
            "nao_informados": nao_informados,
            "leito_ou_atendimento": do_formulario,
        },
        paciente,
    )
    caso["dados_da_ouvidoria"] = _dados_da_ouvidoria(da_ouvidoria)
    if com_paciente:
        leito = (paciente or {}).get("leito")
        atendimento = (paciente or {}).get("atendimento")
        if do_formulario and not leito and not atendimento:
            leito = do_formulario
        caso["paciente"] = {
            "envolveu": True if envolveu is None and do_formulario else envolveu,
            "nome": (paciente or {}).get("nome"),
            "nascimento": (paciente or {}).get("nascimento"),
            "leito": leito,
            "atendimento": atendimento,
        }
    return caso


def paciente_do_caso(supabase, caso_id: str) -> dict[str, Any] | None:
    """O Paciente da notificação (nome, leito e atendimento), ou None. Nunca
    vai ao agente nem ao Notivisa: só quem chama `abrir` com `com_paciente`."""
    linhas = (
        supabase.table("nsp_pacientes_da_notificacao")
        .select("nome, nascimento, leito, atendimento")
        .eq("notificacao_id", caso_id)
        .limit(1)
        .execute()
        .data
    )
    return linhas[0] if linhas else None


def _dados_da_ouvidoria(gravado: dict[str, Any]) -> dict[str, Any]:
    """O que o ouvidor completou no Encaminhar e o que ficou "Não informado
    pelo manifestante", com o motivo (ADR 0125, decisão 4). Vazio na
    notificação de antes da issue #2369."""
    from app.services import ouvidoria_dados_minimos

    marcas = gravado.get("nao_informados") or {}
    return {
        "completados": dict(gravado.get("completados") or {}),
        "nao_informados": [
            {"campo": campo, "rotulo": ouvidoria_dados_minimos.ROTULOS.get(campo, campo), "motivo": motivo}
            for campo, motivo in marcas.items()
        ],
    }


def _o_que_falta(notificacao: dict[str, Any], paciente: dict[str, Any] | None) -> dict[str, Any]:
    """Os Dados mínimos do caso: o estado de cada campo e os que não vieram."""
    estados = dados_minimos.estados(notificacao, paciente=paciente)
    return {
        "estados": estados,
        "faltam": [
            {"campo": campo, "rotulo": dados_minimos.ROTULOS[campo], "estado": estado}
            for campo, estado in estados.items()
            if estado != dados_minimos.INFORMADO
        ],
    }


# Quantos ids cabem num `in_` por vez: o cliente do PostgREST põe a lista na
# querystring, e algumas centenas de UUIDs estouram o header do proxy (como em
# `contas_medicas.painel.LOTE_DE_IDS`). Cada lote volta inteiro, abaixo do teto
# de linhas por resposta.
LOTE_DE_IDS = 100


def _estados_na_ouvidoria(supabase, manifestacao_ids: list[str]) -> dict[str, str]:
    """O estado de cada manifestação numa palavra, lido em lotes: os casos que
    vieram da Ouvidoria só crescem, e a lista traz todos."""
    estados: dict[str, str] = {}
    for inicio in range(0, len(manifestacao_ids), LOTE_DE_IDS):
        lote = manifestacao_ids[inicio : inicio + LOTE_DE_IDS]
        for m in supabase.table("ouvidoria_protocolos").select("id, status").in_("id", lote).execute().data:
            estados[m["id"]] = ouvidoria_acompanhamento.ESTADO_PUBLICO.get(
                m.get("status"), ouvidoria_acompanhamento.RECEBIDA
            )
    return estados


def _apresentar(supabase, linhas: list[dict[str, Any]], *, com_identidade: bool) -> list[dict[str, Any]]:
    """O nome do setor, quem notificou (só com `com_identidade`) e, no caso
    que veio da Ouvidoria, o estado da manifestação numa palavra (issue
    #1997). O vínculo com a manifestação não sai daqui."""
    setor_ids = sorted({linha["setor_id"] for linha in linhas if linha.get("setor_id")})
    setores = (
        {s["id"]: s["nome"] for s in supabase.table("setores").select("id, nome").in_("id", setor_ids).execute().data}
        if setor_ids
        else {}
    )
    manifestacao_ids = sorted({linha["manifestacao_id"] for linha in linhas if linha.get("manifestacao_id")})
    estados_na_ouvidoria = _estados_na_ouvidoria(supabase, manifestacao_ids)
    casos = []
    for linha in linhas:
        anonimo = linha.pop("anonimo", None)
        nome = linha.pop("notificante_nome", None)
        contato = linha.pop("notificante_contato", None)
        manifestacao_id = linha.pop("manifestacao_id", None)
        caso = {**linha, "setor": setores.get(linha.get("setor_id"))}
        if linha.get("origem") == ORIGEM_OUVIDORIA:
            caso["ouvidoria"] = {"estado": estados_na_ouvidoria.get(manifestacao_id)}
        if com_identidade:
            caso["anonimo"] = bool(anonimo)
            # O caso da Ouvidoria chega sem quem manifestou (issue #1997).
            sem_quem = anonimo or linha.get("origem") == ORIGEM_OUVIDORIA
            caso["notificante"] = None if sem_quem else {"nome": nome, "contato": contato}
        casos.append(caso)
    return casos
