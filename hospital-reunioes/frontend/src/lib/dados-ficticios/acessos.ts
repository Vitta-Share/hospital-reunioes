import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";

/*
 * As pessoas inventadas do "Ver como" (issue #2485): uma por acesso. Nenhum
 * nome, e-mail ou documento é de gente real; o domínio `.invalid` não existe.
 */

export const ACESSOS = [
  "colaborador",
  "facilitador",
  "secretaria",
  "faturista",
  "super_admin",
  "membro_comite",
  "presidente_comite",
  "nucleo_nsp",
  "ouvidoria",
] as const;

export type Acesso = (typeof ACESSOS)[number];

export const ACESSO_PADRAO: Acesso = "super_admin";

/** O cookie que guarda o acesso escolhido no "Ver como". */
export const COOKIE_VER_COMO = "hr_ver_como";

/** O prefixo do token fictício: `ficticio.<acesso>`. */
export const PREFIXO_DO_TOKEN = "ficticio.";

const TODOS_OS_RECURSOS_NSP = [
  "ver_modulo",
  "painel",
  "calendario",
  "agenda",
  "membros",
  "documentos",
  "capacitacoes",
  "reunioes",
  "casos",
  "identidade_notificante",
  "paciente_da_notificacao",
  "triagem",
  "notas_do_comite",
  "gerir_nucleo",
  "configuracao",
  "tabela_de_prazos",
  "cortes_de_frequencia",
  "casos_graves",
  "ausencia_da_presidencia",
];

function pessoa(
  id: number,
  nome: string,
  extra: Partial<CurrentParticipante>
): CurrentParticipante {
  const login = nome.split(" ")[0].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return {
    id: `00000000-0000-4000-8000-00000000000${id}`,
    nome_completo: nome,
    email: `${login}@exemplo.invalid`,
    cargo: "Cargo fictício",
    setor: "Setor Modelo",
    ativo: true,
    is_externo: false,
    is_super_admin: false,
    access_profile: "regular",
    perfil_pop: null,
    perfil_ouvidoria: null,
    perfil_contas_medicas: null,
    recursos_nsp: [],
    papel_ouvidoria: "nenhum",
    ve_membros_do_comite: false,
    ve_minha_equipe: false,
    perfil_conduta: null,
    preenche_setores: false,
    ...extra,
  };
}

export const PESSOAS: Record<Acesso, { rotulo: string; participante: CurrentParticipante }> = {
  colaborador: { rotulo: "Colaborador", participante: pessoa(1, "Lia Exemplo", {}) },
  facilitador: {
    rotulo: "Facilitador",
    participante: pessoa(2, "Rui Modelo", {
      role: "facilitador",
      cargo: "Coordenador fictício",
      perfil_pop: "coordenador",
      papel_ouvidoria: "responsavel",
    }),
  },
  secretaria: {
    rotulo: "Secretária",
    participante: pessoa(3, "Bia Amostra", { access_profile: "secretaria", papel_ouvidoria: "indice_geral" }),
  },
  faturista: {
    rotulo: "Faturista",
    participante: pessoa(4, "Caio Ficticio", { perfil_contas_medicas: "faturista" }),
  },
  super_admin: {
    rotulo: "Super admin",
    participante: pessoa(5, "Dora Inventada", {
      access_profile: "super_admin",
      is_super_admin: true,
      perfil_pop: "superadmin",
      papel_ouvidoria: "indice_geral",
    }),
  },
  membro_comite: {
    rotulo: "Membro do Comitê de Conduta",
    participante: pessoa(6, "Edu Teste", { ve_membros_do_comite: true }),
  },
  presidente_comite: {
    rotulo: "Presidente do Comitê",
    participante: pessoa(7, "Fabi Simulada", { ve_membros_do_comite: true, perfil_conduta: "presidente" }),
  },
  nucleo_nsp: {
    rotulo: "Núcleo do NSP (acesso pleno)",
    participante: pessoa(8, "Gil Provisório", { recursos_nsp: TODOS_OS_RECURSOS_NSP }),
  },
  ouvidoria: {
    rotulo: "Ouvidoria",
    participante: pessoa(9, "Ivo Hipotético", { perfil_ouvidoria: "ouvidor", papel_ouvidoria: "perfil_ouvidoria" }),
  },
};

export function ehAcesso(valor: unknown): valor is Acesso {
  return typeof valor === "string" && (ACESSOS as readonly string[]).includes(valor);
}

/** O acesso de um token fictício, ou nulo se o token não é da camada. */
export function acessoDoToken(token: string | null | undefined): Acesso | null {
  if (!token?.startsWith(PREFIXO_DO_TOKEN)) return null;
  const acesso = token.slice(PREFIXO_DO_TOKEN.length);
  return ehAcesso(acesso) ? acesso : null;
}

/** O acesso guardado num cabeçalho `Cookie` ou no `document.cookie`. */
export function acessoDoCookie(cookies: string | null | undefined): Acesso {
  const par = (cookies ?? "")
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_VER_COMO}=`));
  const valor = par ? decodeURIComponent(par.slice(COOKIE_VER_COMO.length + 1)) : null;
  return ehAcesso(valor) ? valor : ACESSO_PADRAO;
}
