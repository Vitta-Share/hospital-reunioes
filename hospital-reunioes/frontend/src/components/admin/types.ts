import { AccessProfile, PerfilOuvidoria, PerfilPop, UserRole } from "@/types";

/** O perfil nominal do Canal de Conduta: lê a Recomendação do Comitê (issue #1835); a diretoria executiva também nomeia o Comitê (issue #2318). */
export type PerfilConduta = "presidente" | "diretoria_executiva";

/** Linha vinda de GET /api/admin/usuarios */
export interface AdminUsuario {
  id: string;
  nome_completo: string;
  email: string;
  cargo?: string | null;
  area?: string | null;
  setor?: string | null;
  role?: UserRole | null;
  ativo: boolean;
  is_externo: boolean;
  is_super_admin: boolean;
  access_profile: AccessProfile;
  perfil_pop?: PerfilPop | null;
  perfil_ouvidoria?: PerfilOuvidoria | null;
  /**
   * Login no GitHub (ADR 0054): um fato sobre a pessoa, não um lado.
   *
   * É ele que separa, na aba Tecnologia, quem vê o Vínculo com o
   * desenvolvimento de quem vê só a Etapa em palavras.
   */
  github_login?: string | null;
  /** Acesso pleno à Segurança do Paciente (ADR 0095, decisão 4). */
  perfil_nsp?: "acesso_pleno" | null;
  /** O perfil do Canal de Conduta (ADR 0097, decisão 3; issue #1835). */
  perfil_conduta?: PerfilConduta | null;
  /** O Responsável técnico do hospital, uma pessoa só (ADR 0112; issue #2248). */
  responsavel_tecnico?: boolean;
  /** A diretora médica, uma pessoa só; a designação dos casos graves a oferece (issue #2528). */
  diretora_medica?: boolean;
  /** O DP/RH preenche o Setor das pessoas (ADR 0126, decisão 9; issue #2612). */
  perfil_cadastro?: "dp_rh" | null;
  /** O registro profissional (issue #1765). */
  conselho_profissional?: string | null;
  registro_profissional?: string | null;
  registro_uf?: string | null;
  auth_user_id?: string | null;
  data_cadastro?: string | null;
}

/** Linha do audit_log retornada por GET /api/admin/usuarios/{id} */
export interface AuditLogRow {
  id: string;
  timestamp: string;
  actor_id?: string | null;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string;
  metadata: Record<string, unknown>;
  ip_address?: string | null;
  reason?: string | null;
}

/** Detalhe combinado de um usuario + ultimos 20 logs. */
export interface AdminUsuarioDetalhe {
  usuario: AdminUsuario;
  audit_logs: AuditLogRow[];
}

/** Payload usado tanto para create quanto update (subset). */
export interface AdminUsuarioPayload {
  nome_completo?: string;
  email?: string;
  cargo?: string | null;
  area?: string | null;
  setor?: string | null;
  role?: UserRole | null;
  access_profile?: AccessProfile;
  is_externo?: boolean;
  ativo?: boolean;
  /** `null` explícito APAGA o login; campo ausente não mexe nele. */
  github_login?: string | null;
  conselho_profissional?: string | null;
  registro_profissional?: string | null;
  registro_uf?: string | null;
  /** `null` explícito tira o Acesso pleno; campo ausente não mexe nele. */
  perfil_nsp?: "acesso_pleno" | null;
  /** `null` explícito tira o perfil do Canal de Conduta. */
  perfil_conduta?: PerfilConduta | null;
  /** Marcar desmarca quem estava; `false` desmarca. */
  responsavel_tecnico?: boolean;
  /** Marcar desmarca quem estava; `false` desmarca. */
  diretora_medica?: boolean;
  /** `null` explícito tira o perfil do DP/RH. */
  perfil_cadastro?: "dp_rh" | null;
  reason?: string;
}

/**
 * Mudança do eixo POPs reportada pelo modal de edição (#148). A presença do
 * objeto sinaliza que o perfil_pop mudou; `value: null` revoga o acesso.
 */
export interface PerfilPopChange {
  value: PerfilPop | null;
}

/**
 * Mudança do eixo Ouvidoria reportada pelo modal de edição (#320, ADR 0034).
 * Mesma forma do POPs: presença do objeto = mudou; `value: null` revoga.
 */
export interface PerfilOuvidoriaChange {
  value: PerfilOuvidoria | null;
}

export const ROLE_OPTIONS: UserRole[] = [
  "diretor",
  "presidente",
  "gerente",
  "coordenador",
];

export const ACCESS_PROFILE_OPTIONS: AccessProfile[] = [
  "regular",
  "secretaria",
  "super_admin",
];
