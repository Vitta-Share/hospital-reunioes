"""Schemas Pydantic da camada administrativa (super admin).

Usados pelos routers em `app.routers.admin.*`. Mantidos isolados dos schemas
do fluxo normal (`schemas.py`) para facilitar o versionamento da superficie
administrativa.
"""

from __future__ import annotations

from datetime import date, datetime, time
from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.schemas import StatusAta, TipoReuniao, UserRole

AccessProfile = Literal["regular", "secretaria", "super_admin"]

# Segurança do Paciente (ADR 0095, decisão 4): o perfil do módulo no cadastro.
PerfilNsp = Literal["acesso_pleno"]

# Canal de Conduta (ADR 0097, decisão 3): os perfis da Direção. A diretoria
# executiva também nomeia os membros do Comitê (issue #2318).
PerfilConduta = Literal["presidente", "diretoria_executiva"]


class RegistroProfissional(BaseModel):
    """Conselho, número de registro e UF no cadastro da pessoa (issue #1765).

    A UF chega em qualquer caixa e grava em maiúsculas; texto vazio vale como
    "sem registro". O banco tem o mesmo CHECK de duas letras (migration 146).
    """

    conselho_profissional: str | None = Field(None, min_length=1, max_length=20)
    registro_profissional: str | None = Field(None, min_length=1, max_length=30)
    registro_uf: str | None = Field(None, pattern=r"^[A-Z]{2}$")

    @field_validator("conselho_profissional", "registro_profissional", "registro_uf", mode="before")
    @classmethod
    def _limpar(cls, valor):
        if isinstance(valor, str):
            valor = valor.strip()
            return valor or None
        return valor

    @field_validator("conselho_profissional", "registro_uf", mode="before")
    @classmethod
    def _maiusculas(cls, valor):
        return valor.upper() if isinstance(valor, str) else valor


# ─── Super Admins ────────────────────────────────────────────────────────────


class SuperAdminResponse(BaseModel):
    """Participante listado em GET /admin/super-admins."""

    id: str
    nome_completo: str
    email: str
    cargo: str | None = None
    setor: str | None = None
    role: str | None = None


class ReasonRequest(BaseModel):
    """Body padrao para acoes administrativas criticas — exige motivo."""

    reason: str = Field(..., min_length=1, max_length=1000)


# ─── Logs (audit_log viewer) ─────────────────────────────────────────────────


class AuditLogRow(BaseModel):
    """Linha do audit_log retornada pela API."""

    id: str
    timestamp: datetime
    actor_id: str | None = None
    actor_email: str
    action: str
    target_type: str
    target_id: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    ip_address: str | None = None
    reason: str | None = None


# ─── Usuarios (CRUD admin cross-user) ────────────────────────────────────────


class AdminUsuarioResponse(BaseModel):
    """Participante retornado pelos endpoints de /admin/usuarios.

    Inclui campos administrativos (is_super_admin, ativo) que o schema
    publico nem sempre expoe ao frontend.

    nome_completo e email sao Optional porque participantes externos
    (criados pelo resolver STT) podem ter email=NULL; /admin/usuarios e
    justamente a tela para gerenciar esses casos, entao precisam aparecer.
    """

    id: str
    nome_completo: str | None = None
    email: str | None = None
    cargo: str | None = None
    area: str | None = None
    setor: str | None = None
    role: str | None = None
    ativo: bool = True
    is_externo: bool = False
    is_super_admin: bool = False
    access_profile: AccessProfile | None = "regular"
    perfil_pop: Literal["superadmin", "gestor_qualidade", "gerente", "coordenador"] | None = None
    # Eixo do contexto Ouvidoria (ADR 0034): quem lê o Dossiê.
    perfil_ouvidoria: Literal["ouvidor", "diretoria_executiva"] | None = None
    # Login no GitHub (ADR 0054, decisao 4): um fato sobre a pessoa, nao um
    # lado. E ele que separa, na aba Tecnologia, quem ve o Vinculo com o
    # desenvolvimento de quem ve so a Etapa em palavras.
    github_login: str | None = None
    # Segurança do Paciente (issue #1765): o perfil e o registro profissional.
    perfil_nsp: PerfilNsp | None = None
    conselho_profissional: str | None = None
    registro_profissional: str | None = None
    registro_uf: str | None = None
    # Canal de Conduta (issues #1822 e #2318): o perfil da Direção.
    perfil_conduta: PerfilConduta | None = None
    # O Responsável técnico do hospital (issue #2248, ADR 0112): uma pessoa só.
    responsavel_tecnico: bool = False
    # A diretora médica (issue #2528): a designação dos casos graves a oferece.
    diretora_medica: bool = False
    # O DP/RH preenche só o Setor das pessoas (issue #2612, ADR 0126).
    perfil_cadastro: Literal["dp_rh"] | None = None
    auth_user_id: str | None = None
    data_cadastro: date | None = None


class AdminUsuarioCreate(RegistroProfissional):
    """Payload de POST /admin/usuarios, cria um novo participante.

    `access_profile` opcional (default 'regular'). Para 'secretaria', `role`
    e `cargo` viram opcionais. Para 'super_admin', `is_super_admin` é
    espelhado em true automaticamente (compat fase 1).
    """

    nome_completo: str = Field(..., min_length=1, max_length=255)
    email: EmailStr = Field(..., max_length=320)
    cargo: str | None = Field(None, max_length=255)
    area: str | None = Field(None, max_length=255)
    setor: str | None = Field(None, max_length=255)
    role: UserRole | None = None
    access_profile: AccessProfile = "regular"
    is_externo: bool = False
    ativo: bool = True
    # Texto livre curto: quem valida o formato e normaliza para minusculas e o
    # router, que tambem cobra a unicidade com frase de gente.
    github_login: str | None = Field(None, max_length=39)


class AdminUsuarioUpdate(RegistroProfissional):
    """Payload de PATCH /admin/usuarios/{id}. Todos os campos opcionais.

    `access_profile` quando informado espelha em is_super_admin (compat
    fase 1). Mudar pra 'secretaria' zera role automaticamente. `null`
    explícito tira o papel nas Reuniões e zera is_super_admin junto (issue
    #752): sem isso a flag legada seguia concedendo Super admin.
    """

    nome_completo: str | None = Field(None, min_length=1, max_length=255)
    email: EmailStr | None = Field(None, max_length=320)
    cargo: str | None = Field(None, min_length=1, max_length=255)
    area: str | None = Field(None, max_length=255)
    setor: str | None = Field(None, max_length=255)
    role: UserRole | None = None
    access_profile: AccessProfile | None = None
    is_externo: bool | None = None
    ativo: bool | None = None
    # `github_login: null` explicito APAGA o login, e por isso o router olha
    # `model_fields_set`: quem deixou de trabalhar no GitHub deixa de ver os
    # controles do Vinculo, e isso precisa ser possivel pela mesma tela.
    github_login: str | None = Field(None, max_length=39)
    # `null` explícito tira o Acesso pleno. O router recusa dar a si mesmo.
    perfil_nsp: PerfilNsp | None = None
    # `null` explícito tira o perfil do Canal. Dar ou tirar avisa o Comitê.
    perfil_conduta: PerfilConduta | None = None
    # Marcar desmarca quem estava (função `trocar_responsavel_tecnico`, issue
    # #2248). `null` vale como ausente: a marca só sai com `false`.
    responsavel_tecnico: bool | None = None
    # A diretora médica, igual (função `trocar_diretora_medica`, issue #2528).
    diretora_medica: bool | None = None
    # `null` explícito tira o perfil do DP/RH (issue #2612).
    perfil_cadastro: Literal["dp_rh"] | None = None
    reason: str | None = Field(None, max_length=1000)


class PerfilOuvidoriaUpdate(BaseModel):
    """Body de PATCH /admin/usuarios/{id}/perfil-ouvidoria.

    Eixo de permissão do contexto Ouvidoria (ADR 0034, decisão 8), ortogonal ao
    access_profile das Reuniões e ao perfil_pop. `None` revoga o acesso.
    """

    perfil_ouvidoria: Literal["ouvidor", "diretoria_executiva"] | None = None
    reason: str | None = Field(None, max_length=1000)


class PerfilOuvidoriaResponse(BaseModel):
    """Resposta da concessão. `provisionado` diz se o login nasceu agora, e
    `new_password` só vem nesse caso."""

    participante_id: str
    perfil_ouvidoria: str | None
    provisionado: bool = False
    new_password: str | None = None


class AdminUsuarioDeleteRequest(BaseModel):
    """Body de DELETE /admin/usuarios/{id}. Motivo obrigatorio."""

    reason: str = Field(..., min_length=1, max_length=1000)


class AdminResetPasswordRequest(BaseModel):
    """Body de POST /admin/usuarios/{id}/reset-password. Motivo obrigatorio.

    Se `new_password` for omitido, o backend gera uma senha aleatoria.
    """

    reason: str = Field(..., min_length=1, max_length=1000)
    new_password: str | None = Field(None, min_length=8, max_length=128)


class AdminResetPasswordResponse(BaseModel):
    """Resposta do reset-password — inclui a senha nova (exibir so 1 vez)."""

    participante_id: str
    email: str
    new_password: str


class AdminUsuarioDetalhe(BaseModel):
    """Resposta de GET /admin/usuarios/{id} — dados + ultimos 20 logs."""

    usuario: AdminUsuarioResponse
    audit_logs: list[AuditLogRow] = Field(default_factory=list)


# ─── Force Reuniao ───────────────────────────────────────────────────────────


class ForceStatusReuniaoRequest(BaseModel):
    """Body do PATCH /reunioes/{id}/force-status — forca transicao de status."""

    novo_status: StatusAta
    reason: str = Field(..., min_length=1, max_length=1000)


class ForceEditReuniaoRequest(BaseModel):
    """Body do PATCH /reunioes/{id}/force — edicao irrestrita por super admin.

    Todos os campos sao opcionais; so os enviados sao atualizados.
    Motivo obrigatorio.
    """

    titulo: str | None = Field(None, max_length=255)
    data: date | None = None
    hora_inicio: time | None = None
    hora_fim: time | None = None
    tipo: TipoReuniao | None = None
    objetivo: str | None = Field(None, max_length=500)
    facilitador_id: str | None = None
    participante_ids: list[str] | None = None
    reason: str = Field(..., min_length=1, max_length=1000)


class TransferirFacilitadorRequest(BaseModel):
    """Body do POST /reunioes/{id}/transferir-facilitador.

    Operacao leve: super admin troca o facilitador de uma reuniao por outro
    super admin. Sem reason — audit_log registra apenas a acao.
    """

    novo_facilitador_id: str = Field(..., min_length=1, max_length=10)


# ─── Taxonomia (setores, cargos, tipos_reuniao) ──────────────────────────────


class TaxonomyItem(BaseModel):
    """Item de uma tabela de taxonomia (setores, cargos, tipos_reuniao)."""

    id: str
    nome: str
    ativo: bool = True
    created_at: datetime
    updated_at: datetime


class TaxonomyCreatePayload(BaseModel):
    """Body de POST /admin/{setores|cargos|tipos-reuniao}."""

    nome: str = Field(..., min_length=1, max_length=200)


class TaxonomyUpdatePayload(BaseModel):
    """Body de PATCH /admin/{setores|cargos|tipos-reuniao}/{id}."""

    nome: str | None = Field(None, min_length=1, max_length=200)
    ativo: bool | None = None


class TaxonomyListResponse(BaseModel):
    """Pagina de itens de taxonomia."""

    data: list[TaxonomyItem]
    total: int
    page: int
    limit: int


# ─── Resolver externo (merge / promote) ──────────────────────────────────────


class MergeExternoPayload(BaseModel):
    """Body de POST /admin/usuarios/{externo_id}/merge.

    Transfere todas as FKs do externo para o interno e deleta o externo
    via RPC atomica `merge_participante_externo`. Motivo obrigatorio.
    """

    interno_id: str = Field(..., min_length=1, max_length=10)
    reason: str = Field(..., min_length=1, max_length=1000)


class MergeExternoResult(BaseModel):
    """Resultado do merge — contadores por tabela afetada (para UX)."""

    externo_id: str
    interno_id: str
    reuniao_participantes_moved: int
    reuniao_participantes_dropped: int
    reunioes_facilitador: int
    reunioes_importado_por: int
    pendencias_responsavel: int
    pendencias_co_responsavel: int
    comentarios_autor: int
    comentarios_mencoes: int
    notificacoes: int


class PromoteExternoPayload(BaseModel):
    """Body de PATCH /admin/usuarios/{externo_id}/promote.

    Converte externo em interno (is_externo=false, ativo=true),
    preenchendo dados faltantes. O envio de senha/convite e uma acao
    separada (reset-password) — promote nao cria auth user sozinho.
    """

    email: EmailStr | None = Field(None, max_length=320)
    cargo: str | None = Field(None, min_length=1, max_length=255)
    setor: str | None = Field(None, max_length=255)
    area: str | None = Field(None, max_length=255)
    role: UserRole | None = None
    ativo: bool | None = None
    reason: str | None = Field(None, max_length=1000)
