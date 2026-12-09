from __future__ import annotations

import logging
import secrets
from contextvars import ContextVar
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from postgrest.exceptions import APIError
from supabase import Client, create_client

from app.config import settings
from app.middleware.request_context import set_user_id
from app.services.organograma import carregar_arvore, carregar_marca, setores_sob
from app.services.pendencias_recorte import RecorteDasPendencias, recorte_das_pendencias
from app.services.seguranca_do_paciente.permissao import RECURSOS_NSP, recursos_nsp, situacao_da_pessoa
from app.services.seguranca_do_paciente.reunioes import reunioes_do_nucleo

logger = logging.getLogger(__name__)

bearer_scheme = HTTPBearer(auto_error=False)

# Cache do participante escopado por request (task asyncio). Evita SELECT duplicado
# em participantes quando várias dependências (get_allowed_reuniao_ids +
# get_participante_id_for_user + is_super_admin etc.) rodam no mesmo request.
# Escopo: cada request do FastAPI roda em uma Task própria, e writes em ContextVar
# ficam isoladas por Task, então não há risco de vazar entre requests.
_participante_ctx: ContextVar[dict | None] = ContextVar("participante_ctx", default=None)


@lru_cache
def get_supabase_client() -> Client:
    """Retorna client do Supabase (singleton via cache)."""
    return create_client(settings.supabase_url, settings.supabase_service_role_key)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """Valida o JWT Bearer token do Supabase e retorna o usuário autenticado."""
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido ou ausente",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        response = supabase.auth.get_user(credentials.credentials)
        if not response or not response.user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token inválido ou expirado",
                headers={"WWW-Authenticate": "Bearer"},
            )
        user_id = str(response.user.id)
        set_user_id(user_id)
        return {
            "id": user_id,
            "email": response.user.email,
            "metadata": response.user.user_metadata or {},
        }
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido ou expirado",
            headers={"WWW-Authenticate": "Bearer"},
        )


_PARTICIPANTE_FULL_FIELDS = (
    "id, nome_completo, cargo, email, role, setor, area, ativo, is_externo, "
    "is_super_admin, access_profile, perfil_pop, perfil_ouvidoria, perfil_contas_medicas, perfil_nsp, perfil_conduta, "
    "github_login, auth_user_id, data_cadastro"
)


# Colunas que podem não existir no banco em que este backend subiu. Toda rota
# autenticada seleciona a tupla inteira, então uma coluna nova derrubaria o app
# INTEIRO (500 em tudo) num ambiente onde a migration ainda não rodou: ambiente
# novo, rollback de banco, ordem invertida de deploy (issue #375, item 14).
#
# O corte é por coluna, e nunca vira `select *`: sem a coluna, o gate que ela
# alimenta simplesmente fecha, que é o comportamento seguro. O aviso no log é o
# que impede um ambiente rodar meses com a Ouvidoria invisível sem ninguém
# saber por quê. Coluna sai desta lista quando a migration dela é passado
# garantido em todo ambiente.
_COLUNAS_OPCIONAIS = (
    "perfil_ouvidoria",
    "perfil_contas_medicas",
    "github_login",
    # Segurança do Paciente (migration 146): o perfil e os três campos do
    # registro profissional nascem juntos, e o fallback abaixo tira um por vez.
    "perfil_nsp",
    "conselho_profissional",
    "registro_profissional",
    "registro_uf",
    # Canal de Conduta (migration 175): quem cadastra membros do Comitê.
    "perfil_conduta",
    # Responsável técnico (migration 241, issue #2248): a lista do admin.
    "responsavel_tecnico",
    # Diretora médica (migration 246, issue #2528): a lista do admin.
    "diretora_medica",
    # Organograma (migration 250, issue #2612): o perfil do DP/RH.
    "perfil_cadastro",
)

_COLUNA_INEXISTENTE = "42703"


def selecionar_participantes(supabase, campos: str, montar=None):
    """Um select em `participantes` tolerante a coluna que o banco ainda não tem.

    `montar` recebe a query já com o `select` e devolve a query pronta (filtros,
    ordem, paginação). Fica como callable porque a segunda tentativa precisa
    montar tudo de novo, com a lista de campos reduzida: guardar a query da
    primeira não serviria.

    Toda rota autenticada que lê o participante passa por aqui, e não só o
    tronco: a área admin tem a sua própria lista de campos e cairia igual
    (issue #375, item 14)."""
    montar = montar or (lambda q: q)
    # O PostgREST aponta UMA coluna ausente por erro; uma migration que trouxe
    # várias colunas pede uma tentativa por coluna, até o teto da lista.
    for _ in range(len(_COLUNAS_OPCIONAIS)):
        try:
            return montar(supabase.table("participantes").select(campos)).execute()
        except APIError as exc:
            if getattr(exc, "code", None) != _COLUNA_INEXISTENTE:
                raise
            colunas = [c.strip() for c in campos.split(",")]
            ausente = next((c for c in _COLUNAS_OPCIONAIS if c in str(exc) and c in colunas), None)
            if ausente is None:
                raise
            logger.warning(
                "Coluna %s ausente em participantes: o backend subiu antes da migration dela. "
                "As funcionalidades que dependem dela ficam desligadas até a migration rodar.",
                ausente,
            )
            campos = ", ".join(c for c in colunas if c != ausente)
    return montar(supabase.table("participantes").select(campos)).execute()


def _buscar_participante(supabase, campos: str, coluna: str, valor):
    """O select do participante por uma coluna, com o fallback acima."""
    return selecionar_participantes(supabase, campos, lambda q: q.eq(coluna, valor))


async def get_participante_for_user(
    current_user: dict,
    supabase,
    fields: str = _PARTICIPANTE_FULL_FIELDS,
) -> dict | None:
    """Resolve the participante record for the authenticated user.

    Tries auth_user_id first, falls back to email lookup with lazy sync.

    Usa cache request-scoped (ContextVar): a primeira chamada busca sempre o
    record completo; chamadas seguintes no mesmo request retornam do cache. O
    parâmetro `fields` é mantido por compatibilidade mas é ignorado quando há
    cache — callers leem apenas os campos que usam do dict retornado.
    """
    cached = _participante_ctx.get()
    if cached is not None:
        return cached

    auth_uid = current_user["id"]
    email = current_user.get("email")

    # Sempre busca o record completo para popular o cache. O custo extra por
    # colunas é desprezível vs. economizar um round-trip ao PostgREST.
    fetch_fields = _PARTICIPANTE_FULL_FIELDS

    # Try by auth_user_id first
    result = _buscar_participante(supabase, fetch_fields, "auth_user_id", auth_uid)

    me: dict | None = None
    if result.data:
        me = result.data[0]
    elif email:
        # Fallback: lookup by email
        result = _buscar_participante(supabase, fetch_fields, "email", email)
        if result.data:
            me = result.data[0]
            if not me.get("auth_user_id"):
                supabase.table("participantes").update({"auth_user_id": auth_uid}).eq("id", me["id"]).execute()
                me["auth_user_id"] = auth_uid

    if me is not None:
        _participante_ctx.set(me)
    return me


def is_super_admin(participante: dict[str, Any] | None) -> bool:
    """Super admin identificado por access_profile == 'super_admin'.

    Fallback (fase 1 da migração 035): só quando o dict NÃO traz a chave
    access_profile (caller antigo que não carregou a coluna), lê da flag legada
    is_super_admin. Aceita só dict do participante.

    access_profile NULO explícito é "sem papel nas Reuniões" (ADR 0007), a
    mesma leitura de `tem_acesso_reunioes`, e por isso nega mesmo com a flag
    legada ligada (issue #752). Cair na flag nesse caso fazia a pessoa com o
    perfil zerado seguir passando em todo `require_super_admin`.
    """
    if participante is None:
        return False
    if not isinstance(participante, dict):
        raise TypeError(
            "is_super_admin espera dict do participante. Passe o objeto carregado do banco, não a string de role."
        )
    if "access_profile" in participante:
        return participante["access_profile"] == "super_admin"
    return bool(participante.get("is_super_admin"))


def is_secretaria(participante: dict[str, Any] | None) -> bool:
    """Retorna True se o participante tem access_profile = 'secretaria'."""
    if participante is None or not isinstance(participante, dict):
        return False
    return participante.get("access_profile") == "secretaria"


def is_regular(participante: dict[str, Any] | None) -> bool:
    """Retorna True se o participante é usuário regular (nem super_admin nem secretaria)."""
    if participante is None or not isinstance(participante, dict):
        return False
    ap = participante.get("access_profile")
    if ap is not None:
        return ap == "regular"
    # Fallback compat: sem access_profile, regular = não-super_admin.
    return not bool(participante.get("is_super_admin"))


def foi_desligado(participante: dict[str, Any] | None) -> bool:
    """True quando a pessoa foi desligada, isto é, `ativo` gravado como False.

    `participantes.ativo` é BOOLEAN DEFAULT TRUE **sem** NOT NULL (migration
    001): linha antiga pode ter NULL, e dict de caller antigo pode nem trazer a
    chave. Nos dois casos a pessoa continua passando, como antes desta função.
    Tratar indefinido como desligado derrubaria gente legítima no deploy
    seguinte, sem aviso (mesma armadilha da issue #175 com coluna nullable).
    Só o desligamento explícito fecha a porta, e é justamente o que o soft
    delete grava.
    """
    if not isinstance(participante, dict):
        return False
    return participante.get("ativo") is False


def barrar_desligado(participante: dict[str, Any] | None) -> None:
    """Porta comum a todo gate de papel (issue #309).

    Sessão do Supabase Auth continua válida depois do desligamento, então sem
    esta checagem a pessoa desligada seguia passando em qualquer gate e editando
    dado que chega ao paciente. Chamada logo após resolver o participante, antes
    de qualquer consulta ao banco: a recusa tem que ser antes do efeito.

    **O que fica de fora, e o que isso custa (issue #415).** Esta guarda mora
    nos gates de papel. Reuniões, Pendências, Comentários e Transcrição estão
    cobertos porque o gate está no próprio router. `participantes.py` e
    `aceite.py` não têm dependency de router, mas desde a issue #440 têm gate
    por rota, e toda rota deles que lê terceiro ou grava passa por aqui: o
    buraco em que qualquer pessoa logada trocava o email de um Super Admin e
    assumia a conta pelo "esqueci minha senha" está fechado, e as três rotas
    que continuam abertas a quem tem login (`/participantes/me`, `/cargos` e
    `/setores`) dizem no próprio corpo por quê.

    Sobram `/auth/me`, `/perfil`, `/notificacoes` e `/configuracoes`: o
    desligado com access token vivo as alcança até o token expirar. Aceitar
    isso é decisão barata, porque o que elas mostram é a pessoa a si mesma.

    O que o #415 faz por essa janela é encurtá-la: o desligamento bane a conta
    no Supabase Auth (`definir_login_liberado`), então o refresh token para de
    renovar e sobra só a vida do access token que já estava na mão.
    """
    if foi_desligado(participante):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso encerrado: participante desativado",
        )


async def get_allowed_reuniao_ids(current_user: dict, supabase) -> list[str] | None:
    """Retorna IDs de reuniões visíveis ao usuário. None = acesso irrestrito.

    Regras por perfil:
    - super_admin: None (sem filtro).
    - secretaria: None (sem filtro). Secretária tem visão de calendário global
      do hospital — vê todas as reuniões em qualquer status. O acesso a ata,
      pendências e comentários é bloqueado por gates 403 explícitos nos
      endpoints correspondentes (defense-in-depth, não depende deste filtro).
    - regular: reuniões em que aparece em reuniao_participantes.

    None não alcança as reuniões do Núcleo: quem lista com None aplica também
    as `ocultas` de `visibilidade_das_reunioes` (issue #1772).
    """
    me = await get_participante_for_user(current_user, supabase)
    return reunioes_visiveis(supabase, me)


def reunioes_visiveis(supabase, me: dict[str, Any] | None) -> list[str] | None:
    """A regra do `get_allowed_reuniao_ids` para quem já tem o participante na
    mão (o Conector, que não tem sessão do app, issue #1609)."""
    return visibilidade_das_reunioes(supabase, me).permitidas


@dataclass(frozen=True)
class VisibilidadeDasReunioes:
    """O que uma pessoa vê das reuniões.

    `permitidas`: a lista branca (None = sem filtro, a visão de super admin e
    de Secretária). `ocultas`: as reuniões do Núcleo que a pessoa não alcança,
    que toda leitura tira, inclusive quando `permitidas` é None (ADR 0095,
    decisão 4: o super admin não passa por cima).
    """

    permitidas: list[str] | None
    ocultas: list[str]


def visibilidade_das_reunioes(
    supabase, me: dict[str, Any] | None, recurso: str = "reunioes"
) -> VisibilidadeDasReunioes:
    """As reuniões que a pessoa vê, com o sigilo do Núcleo (issue #1772).

    A reunião do Núcleo segue a permissão do módulo, e não a lista de
    participantes: quem tem o `recurso` vê todas, mesmo fora da lista; quem não
    tem não vê nenhuma, mesmo dentro dela. `recurso` é `reunioes` para abrir a
    reunião e `calendario` para vê-la no calendário (o membro sem Termo vê a
    data e não abre a ata).
    """
    if not me:
        return VisibilidadeDasReunioes(permitidas=[], ocultas=[])
    do_nucleo = reunioes_do_nucleo(supabase)
    ocultas = _ocultas(supabase, me, recurso, do_nucleo)
    liberado = bool(do_nucleo) and not ocultas
    if is_super_admin(me) or is_secretaria(me):
        return VisibilidadeDasReunioes(permitidas=None, ocultas=ocultas)
    result = supabase.table("reuniao_participantes").select("id_reuniao").eq("participante_id", me["id"]).execute()
    da_lista = [row["id_reuniao"] for row in (result.data or [])]
    if liberado:
        permitidas = da_lista + [i for i in do_nucleo if i not in da_lista]
    else:
        permitidas = [i for i in da_lista if i not in ocultas]
    return VisibilidadeDasReunioes(permitidas=permitidas, ocultas=ocultas)


def _ocultas(supabase, me: dict[str, Any], recurso: str, do_nucleo: list[str]) -> list[str]:
    """As reuniões do Núcleo fora do alcance da pessoa. Sem reunião do Núcleo,
    a permissão do módulo nem é lida."""
    if not do_nucleo or recurso in recursos_nsp_da_pessoa(supabase, me):
        return []
    return do_nucleo


def reunioes_ocultas(supabase, me: dict[str, Any] | None, recurso: str = "reunioes") -> list[str]:
    """Só as `ocultas` de `visibilidade_das_reunioes`, sem ler a lista de
    participantes: para quem não lista reunião, só esconde (o sino)."""
    if not me:
        return []
    return _ocultas(supabase, me, recurso, reunioes_do_nucleo(supabase))


async def get_visibilidade_das_reunioes(
    current_user: dict, supabase, recurso: str = "reunioes"
) -> VisibilidadeDasReunioes:
    me = await get_participante_for_user(current_user, supabase)
    return visibilidade_das_reunioes(supabase, me, recurso)


def recorte_das_pendencias_de(supabase, me: dict[str, Any] | None) -> RecorteDasPendencias:
    """O recorte das Pendências de quem pede, pelo vínculo (issue #1863, ADR
    0098, decisão 7): carrega as Reuniões que a pessoa facilita e o sigilo do
    Núcleo, e a regra fica na função pura de `pendencias_recorte`. É a mesma
    para a tela e para o Conector, que não tem sessão do app."""
    if not me:
        return recorte_das_pendencias(None, super_admin=False, facilitadas=[], do_nucleo=[], ocultas=[])
    do_nucleo = reunioes_do_nucleo(supabase)
    super_admin = is_super_admin(me)
    facilitadas: list[str] = []
    if not super_admin:
        linhas = supabase.table("reunioes").select("id_reuniao").eq("facilitador_id", me["id"]).execute().data
        facilitadas = [linha["id_reuniao"] for linha in (linhas or [])]
    # O organograma (issue #2233, ADR 0126): os Setores sob a pessoa e a marca.
    # O Super admin já vê tudo e não paga as consultas.
    pid = me.get("id")
    setores_da_equipe: frozenset[str] = frozenset()
    ve_hospital_inteiro = False
    if not super_admin and pid is not None:
        setores_da_equipe = setores_sob(carregar_arvore(supabase), pid)
        ve_hospital_inteiro = carregar_marca(supabase, pid)
    return recorte_das_pendencias(
        pid,
        super_admin=super_admin,
        facilitadas=facilitadas,
        do_nucleo=do_nucleo,
        ocultas=_ocultas(supabase, me, "reunioes", do_nucleo),
        setores_da_equipe=setores_da_equipe,
        ve_hospital_inteiro=ve_hospital_inteiro,
    )


def _setor_atual_de_quem_responde(supabase, pendencia: dict) -> dict:
    """O Setor atual do responsável e do co-responsável, pela view da
    migration 250 (ADR 0126, decisão 4): quem troca de Setor leva a
    Pendência junto, na hora."""
    linhas = (
        supabase.table("pendencias_setor_atual")
        .select("responsavel_setor_id, co_responsavel_setor_id")
        .eq("id_acao", pendencia.get("id_acao"))
        .execute()
        .data
    )
    return linhas[0] if linhas else {}


def ve_a_pendencia(supabase, recorte: RecorteDasPendencias, pendencia: dict) -> bool:
    """Se a pessoa abre esta Pendência (o detalhe, o chat e o histórico): pelo
    recorte, ou por ter sido marcada com @ num comentário dela (issue #2296,
    ADR 0098, emenda da decisão 7). A menção abre só aquela Pendência: as
    outras da Reunião e a Reunião seguem o recorte, e as listas não mudam.
    O sigilo do Núcleo vem antes da menção (ADR 0095). O Líder abre a
    Pendência da Equipe pelo Setor atual de quem responde (issue #2233).

    O Setor e a menção só são lidos quando o recorte diz não: quem já vê não paga a consulta.
    """
    if recorte.ve(pendencia):
        return True
    pid = recorte.participante_id
    if pid is None or pendencia.get("id_reuniao") in recorte.ocultas:
        return False
    if recorte.setores_da_equipe and recorte.ve({**pendencia, **_setor_atual_de_quem_responde(supabase, pendencia)}):
        return True
    comentarios = (
        supabase.table("comentarios_pendencias").select("mencoes").eq("id_acao", pendencia.get("id_acao")).execute()
    )
    return any(pid in (c.get("mencoes") or []) for c in (comentarios.data or []))


async def get_recorte_das_pendencias(current_user: dict, supabase) -> RecorteDasPendencias:
    me = await get_participante_for_user(current_user, supabase)
    return recorte_das_pendencias_de(supabase, me)


async def barrar_reuniao_do_nucleo(
    request: Request,
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> None:
    """Gate de router: 403 em toda rota `/{id_reuniao}` de reunião do Núcleo
    que a pessoa não abre (issue #1772). Vale para o super admin sem Acesso
    pleno e para o membro sem Termo, que vê a data no calendário e não abre a
    ata. Rota sem `id_reuniao` passa reto, sem consulta nenhuma."""
    id_reuniao = request.path_params.get("id_reuniao")
    if not id_reuniao:
        return
    me = await get_participante_for_user(current_user, supabase)
    if id_reuniao in reunioes_ocultas(supabase, me):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=RECUSA_DO_NSP)


def tem_acesso_reunioes(participante: dict[str, Any] | None) -> bool:
    """True se a pessoa tem papel no contexto Reuniões (ADR 0007).

    access_profile é o eixo de permissão das Reuniões; NULL explícito significa
    "sem papel nesse contexto" (ex.: Coordenador de POPs que ganhou login pelo
    provisionamento do POPs). Dict sem a chave (callers antigos) mantém o
    comportamento legado: considera com acesso.
    """
    if participante is None or not isinstance(participante, dict):
        return False
    if "access_profile" in participante:
        return participante["access_profile"] is not None
    return True


async def require_acesso_reunioes(
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> None:
    """Gate de contexto: 403 para quem não tem papel nas Reuniões.

    Aplicado no nível dos routers de Reuniões/Pendências/Comentários/Transcrição.
    `me=None` (token órfão) passa adiante — cada endpoint já trata esse caso
    hoje (404/lista vazia); o gate só decide sobre o eixo de contexto.
    """
    me = await get_participante_for_user(current_user, supabase)
    barrar_desligado(me)
    if me is not None and not tem_acesso_reunioes(me):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso restrito ao contexto Reuniões",
        )


async def require_participante_reunioes(
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """Dependency que 403 se o usuário autenticado não tem papel nas Reuniões.

    Facilitador, secretária e super admin passam. Retorna o dict do
    participante.
    """
    me = await get_participante_for_user(current_user, supabase)
    barrar_desligado(me)
    if not me or not tem_acesso_reunioes(me):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso restrito ao contexto Reuniões",
        )
    return me


async def require_super_admin(
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """Dependency que 403 se o participante atual nao for super admin.

    Retorna o dict do participante (com campos basicos) para uso no endpoint.
    """
    me = await get_participante_for_user(current_user, supabase)
    barrar_desligado(me)
    if not me or not is_super_admin(me):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acao restrita a super admins",
        )
    return me


async def require_secretaria(
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict:
    """Dependency que 403 se o participante atual não for secretária."""
    me = await get_participante_for_user(current_user, supabase)
    barrar_desligado(me)
    if not me or not is_secretaria(me):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acao restrita a secretarias",
        )
    return me


async def get_participante_id_for_user(current_user: dict, supabase) -> str | None:
    """Returns just the participante ID for the current user, or None."""
    me = await get_participante_for_user(current_user, supabase, fields="id")
    return me["id"] if me else None


def require_perfil_pop(*perfis_permitidos: str):
    """Dependency factory do contexto POPs: 403 se perfil_pop não estiver na lista.

    Eixo de permissão próprio do POPs (ADR 0007), ortogonal ao access_profile
    das Reuniões — Facilitador/Secretária/Super admin sem perfil_pop NÃO passam.
    Retorna o dict do participante para uso no endpoint.
    """

    async def checker(
        current_user: dict = Depends(get_current_user),
        supabase: Client = Depends(get_supabase_client),
    ) -> dict:
        me = await get_participante_for_user(current_user, supabase)
        barrar_desligado(me)
        if not me or me.get("perfil_pop") not in perfis_permitidos:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Ação restrita a perfis do contexto POPs",
            )
        return me

    return checker


def require_super_admin_ou_perfil_pop(*perfis_permitidos: str):
    """Aceita Super Admin de Reuniões OU um dos perfis POPs informados.

    Autoridade de administração unificada (ADR 0014): o Super Admin das Reuniões
    pode administrar a concessão de perfil_pop sem que isso lhe conceda ACESSO
    aos dados do contexto POPs — a ortogonalidade de acesso do ADR 0007 se mantém.
    Retorna o dict do participante (actor) para auditoria e checagens no endpoint.
    """

    async def checker(
        current_user: dict = Depends(get_current_user),
        supabase: Client = Depends(get_supabase_client),
    ) -> dict:
        me = await get_participante_for_user(current_user, supabase)
        barrar_desligado(me)
        if me and (is_super_admin(me) or me.get("perfil_pop") in perfis_permitidos):
            return me
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ação restrita ao Super Admin ou a perfis do contexto POPs",
        )

    return checker


# Contexto Contas médicas (ADR 0070, decisão 10): quarto eixo de permissão,
# ortogonal aos de Reuniões, POPs e Ouvidoria. O perfil é só o conjunto inicial;
# o que vale é a matriz `cm_perfil_permissao`, que a Habilitação liga e desliga.
PERFIS_CONTAS_MEDICAS = (
    "faturista",
    "coordenadora",
    "gestao_contas_medicas",
    "diretoria_medica",
    "diretoria_executiva",
    "credenciamento",
    # Quem só sobe contas, como a secretária (ADR 0073, decisão 4).
    "apoio_faturamento",
)

# A ordem é a da spec do diretor, e é nela que `/contas-medicas/me` responde.
PERMISSOES_CONTAS_MEDICAS = (
    # "Enviar contas": o envio e "Meus envios" (ADR 0073, decisão 4).
    "enviar_contas",
    # "Analisar contas" na tela: a Fila, "Minhas", o Guia e o puxar. A chave
    # guarda o nome antigo de propósito: renomeá-la tiraria o acesso das
    # faturistas entre a migration e a subida (ADR 0073).
    "enviar_corrigir_contas",
    "decidir_validacao",
    "incluir_regra_operacional",
    "regra_contratual_tabelas",
    "contratos_avisos",
    "painel_completo",
    "habilitar_pessoas",
    "conferencia_coordenacao",
)


def permissoes_contas_medicas(supabase, participante: dict[str, Any] | None) -> list[str]:
    """As permissões ligadas para a pessoa, na ordem da spec.

    Super admin do app passa em tudo, como nos outros módulos, e por isso
    recebe todas. Sem perfil do eixo, nenhuma.
    """
    if is_super_admin(participante):
        return list(PERMISSOES_CONTAS_MEDICAS)
    perfil = (participante or {}).get("perfil_contas_medicas")
    if perfil not in PERFIS_CONTAS_MEDICAS:
        return []
    linhas = (
        supabase.table("cm_perfil_permissao").select("permissao").eq("perfil", perfil).eq("ligada", True).execute().data
        or []
    )
    ligadas = {linha["permissao"] for linha in linhas}
    return [p for p in PERMISSOES_CONTAS_MEDICAS if p in ligadas]


async def require_acesso_ditado(
    current_user: dict = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> None:
    """Gate da transcrição de voz: papel nas Reuniões OU o eixo de Contas médicas.

    O ditado nasceu nas Reuniões e a Ata guiada segue ditando por aqui; a issue
    #1145 abriu a mesma rota para quem só tem perfil de Contas médicas, porque
    os campos de texto longo do módulo ganharam o botão "Ditar". Quem não tem
    nenhum dos dois continua recusado. `me=None` passa adiante como no gate das
    Reuniões: a rota já devolve 403 para token órfão.
    """
    me = await get_participante_for_user(current_user, supabase)
    barrar_desligado(me)
    if me is None:
        return
    tem_eixo_cm = me.get("perfil_contas_medicas") in PERFIS_CONTAS_MEDICAS
    if not tem_acesso_reunioes(me) and not tem_eixo_cm:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ditado restrito a quem tem papel nas Reuniões ou em Contas médicas",
        )


def require_permissao_cm(permissao: str | None = None):
    """Gate das rotas de Contas médicas: 403 sem a permissão na matriz.

    Sem argumento, basta ter o eixo (qualquer perfil de Contas médicas): é o
    gate de quem só pergunta o que pode fazer. Super admin passa sempre.
    Devolve o participante com `permissoes_cm` já resolvidas, para a rota não
    ler a matriz de novo.
    """
    if permissao is not None and permissao not in PERMISSOES_CONTAS_MEDICAS:
        raise ValueError(f"Permissão de Contas médicas desconhecida: {permissao!r}")

    async def checker(
        current_user: dict = Depends(get_current_user),
        supabase: Client = Depends(get_supabase_client),
    ) -> dict:
        me = await get_participante_for_user(current_user, supabase)
        barrar_desligado(me)
        tem_eixo = is_super_admin(me) or (me or {}).get("perfil_contas_medicas") in PERFIS_CONTAS_MEDICAS
        if not me or not tem_eixo:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Acesso restrito a Contas médicas",
            )
        permissoes = permissoes_contas_medicas(supabase, me)
        if permissao is not None and permissao not in permissoes:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Sem permissão para esta ação em Contas médicas",
            )
        return {**me, "permissoes_cm": permissoes}

    return checker


def recursos_nsp_da_pessoa(supabase, participante: dict[str, Any] | None) -> frozenset[str]:
    """O que a pessoa alcança em Segurança do Paciente (ADR 0095, decisão 4).

    A regra é a função pura de `permissao`; aqui só se junta o cadastro e a
    flag de super admin. Sem participante, nada.
    """
    if not participante:
        return frozenset()
    return recursos_nsp(situacao_da_pessoa(supabase, participante, super_admin=is_super_admin(participante)))


RECUSA_DO_NSP = "Conteúdo restrito ao Núcleo de Segurança do Paciente"


def require_recurso_nsp(recurso: str, *outros: str):
    """Gate das rotas de Segurança do Paciente: 403 sem o recurso (ou sem
    nenhum dos recursos, quando a rota aceita mais de um).

    Ao contrário de POPs, Ouvidoria e Contas médicas, o super admin NÃO passa
    por cima: só chega à `configuracao` (ADR 0095, decisão 4). A recusa não diz
    nada do Núcleo além do nome. Devolve o participante com `recursos_nsp`.

    O gate leva a marca `recursos_do_gate`, que a varredura das rotas do
    módulo procura (issue #1999).
    """
    aceitos = (recurso, *outros)
    for um in aceitos:
        if um not in RECURSOS_NSP:
            raise ValueError(f"Recurso de Segurança do Paciente desconhecido: {um!r}")

    async def checker(
        current_user: dict = Depends(get_current_user),
        supabase: Client = Depends(get_supabase_client),
    ) -> dict:
        me = await get_participante_for_user(current_user, supabase)
        barrar_desligado(me)
        recursos = recursos_nsp_da_pessoa(supabase, me)
        if not me or not recursos.intersection(aceitos):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=RECUSA_DO_NSP)
        return {**me, "recursos_nsp": sorted(recursos)}

    checker.recursos_do_gate = aceitos
    return checker


async def require_ana_api_key(x_api_key: str | None = Header(default=None)) -> None:
    """Auth de serviço da API da Ana (ADR 0031): valida X-API-Key contra ANA_API_KEY.

    Única porta máquina-a-máquina do app, fora do fluxo JWT. Chave não
    configurada = API desabilitada (recusa tudo). O detail nunca ecoa a chave.
    """
    chave_configurada = settings.ana_api_key
    # compare_digest sobre bytes: header com caractere não-ASCII vira 401, não 500.
    if (
        not chave_configurada
        or not x_api_key
        or not secrets.compare_digest(x_api_key.encode("utf-8"), chave_configurada.encode("utf-8"))
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="API key inválida ou ausente",
        )


async def require_tecnologia_automacao_api_key(x_api_key: str | None = Header(default=None)) -> None:
    """A chave da ponte com o desenvolvimento (issue #1063, ADR 0069, decisão 2).

    Molde do `require_ana_api_key`, com a mesma comparação constante: chave
    ausente, vazia ou errada recusa igual. A diferença é a chave não configurada,
    que responde 503 e não 401: quem chama (o `anexos.py` na máquina do sócio)
    precisa saber que falta o cadastro no Coolify, e não trocar de chave.
    O detail nunca ecoa a chave.
    """
    chave_configurada = settings.tecnologia_automacao_api_key
    if not chave_configurada:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Ponte de automação desligada: TECNOLOGIA_AUTOMACAO_API_KEY não está configurada no servidor",
        )
    # compare_digest sobre bytes: header com caractere não-ASCII vira 401, não 500.
    if not x_api_key or not secrets.compare_digest(x_api_key.encode("utf-8"), chave_configurada.encode("utf-8")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="API key inválida ou ausente",
        )


def require_role(*allowed_roles: str):
    """Dependency factory que verifica se o usuário tem um dos roles permitidos.

    Super admins (flag is_super_admin = True) bypassam a checagem de role.
    """

    async def checker(
        current_user: dict = Depends(get_current_user),
        supabase: Client = Depends(get_supabase_client),
    ) -> dict:
        user_id = current_user["id"]
        result = (
            supabase.table("participantes")
            .select("role, is_super_admin, access_profile, ativo")
            .eq("auth_user_id", user_id)
            .execute()
        )
        if not result.data:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permissão insuficiente")
        participante = result.data[0]
        barrar_desligado(participante)
        if is_super_admin(participante):
            return current_user  # super-admin bypassa role check
        user_role = participante.get("role") or ""
        if user_role not in allowed_roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permissão insuficiente")
        return current_user

    return checker
