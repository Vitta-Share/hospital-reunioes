/**
 * O menu em seções do visual novo (issues #2462 e #2473, PLATAFORMA.md 3.2).
 * Decisão do Lucas em 03/12 (#2473): os itens de cada pessoa são os mesmos
 * do menu de hoje (`itensDoMenu`), e do menu novo fica só a organização: as
 * seções da referência, a ordem, os ícones, a busca, os contadores e o
 * rodapé. Ninguém perde nem ganha item por causa da troca de visual.
 */

import { describe, expect, it } from "vitest";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import { secoesDoMenuAdmin } from "@/components/admin/AdminSidebar";
import { folhas, itensDoMenu, type NavItem } from "./itensDoMenu";
import { ITEM_DE_NOTIFICAR, ativoDasSecoes, nomeDaTela, secoesDoMenu, telasDaBusca } from "./secoesDoMenu";

const SUPER_ADMIN: CurrentParticipante = {
  id: "p1",
  nome_completo: "Marcos Teixeira",
  email: "marcos@hsm",
  access_profile: "super_admin",
  is_super_admin: true,
  perfil_pop: "superadmin",
  perfil_ouvidoria: "ouvidor",
  recursos_nsp: ["ver_modulo", "casos", "configuracao"],
  ve_membros_do_comite: true,
  perfil_conduta: "presidente",
};

const FACILITADOR: CurrentParticipante = {
  id: "p2",
  nome_completo: "Renata Alves",
  email: "renata@hsm",
  access_profile: "regular",
  perfil_pop: "gerente",
  perfil_ouvidoria: "ouvidor",
  recursos_nsp: ["ver_modulo"],
};

const COLABORADOR: CurrentParticipante = {
  id: "p3",
  nome_completo: "Paulo Mendes",
  email: "paulo@hsm",
  access_profile: "regular",
  perfil_pop: "coordenador",
};

const SECRETARIA: CurrentParticipante = {
  id: "p4",
  nome_completo: "Luana Freitas",
  email: "luana@hsm",
  access_profile: "secretaria",
  perfil_ouvidoria: "ouvidor",
};

const FATURISTA: CurrentParticipante = {
  id: "p5",
  nome_completo: "Bruno Araújo",
  email: "bruno@hsm",
  access_profile: null,
  perfil_pop: "coordenador",
  perfil_contas_medicas: "faturista",
};

const SECRETARIA_COM_OUTROS_PAPEIS: CurrentParticipante = {
  ...SECRETARIA,
  perfil_pop: "coordenador",
  recursos_nsp: ["ver_modulo"],
  perfil_contas_medicas: "faturista",
  ve_membros_do_comite: true,
  perfil_conduta: "diretoria_executiva",
};

const FATURISTA_COM_OUTROS_PAPEIS: CurrentParticipante = {
  ...FATURISTA,
  perfil_ouvidoria: "ouvidor",
  recursos_nsp: ["ver_modulo"],
  ve_membros_do_comite: true,
  perfil_conduta: "presidente",
};

const FACILITADOR_COM_GESTAO: CurrentParticipante = {
  ...FACILITADOR,
  perfil_contas_medicas: "faturista",
  ve_membros_do_comite: true,
  perfil_conduta: "presidente",
};

const pessoa = (papeis: Partial<CurrentParticipante>): CurrentParticipante => ({
  id: "p9",
  nome_completo: "Pessoa de Teste",
  email: "pessoa@hsm",
  ...papeis,
});

const NSP_SEM_TERMO = ["agenda", "calendario", "painel", "ver_modulo"];

/**
 * As combinações de permissão que os testes do menu de hoje cobrem
 * (`Sidebar.test.tsx`), mais as pessoas deste arquivo.
 */
const COMBINACOES: [string, CurrentParticipante][] = [
  ["Super admin", SUPER_ADMIN],
  ["Facilitador", FACILITADOR],
  ["Colaborador", COLABORADOR],
  ["Secretária", SECRETARIA],
  ["Faturista", FATURISTA],
  ["Secretária com POPs, NSP, Contas médicas e Comitê", SECRETARIA_COM_OUTROS_PAPEIS],
  ["Faturista com Ouvidoria, NSP e Comitê", FATURISTA_COM_OUTROS_PAPEIS],
  ["Facilitador com Contas médicas e Comitê", FACILITADOR_COM_GESTAO],
  ["super admin com Ouvidoria", pessoa({ access_profile: "super_admin", perfil_ouvidoria: "ouvidor" })],
  ["regular com Ouvidoria", pessoa({ access_profile: "regular", perfil_ouvidoria: "ouvidor" })],
  ["Secretária sem outro papel", pessoa({ access_profile: "secretaria" })],
  ["só POPs", pessoa({ access_profile: null, perfil_pop: "coordenador" })],
  ["faturista sem POPs", pessoa({ access_profile: null, perfil_contas_medicas: "faturista" })],
  ["coordenadora de contas com Reuniões", pessoa({ access_profile: "regular", perfil_contas_medicas: "coordenadora" })],
  [
    "credenciamento com POPs",
    pessoa({ access_profile: null, perfil_pop: "coordenador", perfil_contas_medicas: "credenciamento" }),
  ],
  ["super admin sem perfil em módulo", pessoa({ access_profile: "super_admin" })],
  ["regular sem outro papel", pessoa({ access_profile: "regular" })],
  ["membro do Núcleo sem Reuniões", pessoa({ access_profile: null, recursos_nsp: NSP_SEM_TERMO })],
  ["diretor do Núcleo com Reuniões", pessoa({ access_profile: "regular", recursos_nsp: NSP_SEM_TERMO })],
  ["regular só com o Notificar", pessoa({ access_profile: "regular", recursos_nsp: [] })],
  ["super admin sem Acesso pleno", pessoa({ access_profile: "super_admin", recursos_nsp: ["configuracao"] })],
  ["sem papel em módulo nenhum", pessoa({ access_profile: null, recursos_nsp: [] })],
  [
    "Núcleo com casos, notas e Configuração",
    pessoa({ access_profile: null, recursos_nsp: [...NSP_SEM_TERMO, "casos", "notas_do_comite", "configuracao"] }),
  ],
  ["Diretoria com casos graves", pessoa({ access_profile: null, recursos_nsp: [...NSP_SEM_TERMO, "casos_graves"] })],
  ["sem papel na Ouvidoria", pessoa({ access_profile: "regular", papel_ouvidoria: "nenhum" })],
  ["responsável do setor", pessoa({ access_profile: "regular", papel_ouvidoria: "responsavel" })],
  [
    "responsável do setor só com POPs",
    pessoa({ access_profile: null, perfil_pop: "coordenador", papel_ouvidoria: "responsavel" }),
  ],
  ["membro do Comitê sem Reuniões", pessoa({ access_profile: null, ve_membros_do_comite: true })],
  [
    "diretoria executiva do Comitê",
    pessoa({ access_profile: "regular", perfil_conduta: "diretoria_executiva", ve_membros_do_comite: true }),
  ],
  ["Presidente do Comitê sem Reuniões", pessoa({ access_profile: null, perfil_conduta: "presidente" })],
  ["membro do Comitê com Reuniões", pessoa({ access_profile: "regular", ve_membros_do_comite: true })],
  ["Líder de Setor liberado", pessoa({ access_profile: "regular", ve_minha_equipe: true })],
  ["Líder de Setor liberado sem Reuniões", pessoa({ access_profile: null, ve_minha_equipe: true })],
  ["Secretária Líder de Setor liberado", pessoa({ access_profile: "secretaria", ve_minha_equipe: true })],
];

/** Os links folha de uma lista de itens, sem os "Em breve". */
function enderecos(itens: NavItem[]): string[] {
  return itens.flatMap((item) => folhas(item, 0)).map(({ item }) => item.href);
}

/**
 * A tela que cada link abre. O Kanban é a troca de vista da própria tela de
 * Pendências; Documentos, Capacitações e Agenda regulatória são abas da tela
 * do Núcleo (a `TelaDoNucleo`), que o menu novo abre por Membros; e
 * `/reunioes` redireciona para o Calendário (`app/reunioes/page.tsx`).
 * Objetivos, Dados do Google e Instagram são abas da Central de Comando
 * (issue #2414), que o menu novo abre pela Visão geral.
 */
const MESMA_TELA: Record<string, string> = {
  "/admin/central-de-comando/objetivos": "/admin/central-de-comando/visao-geral",
  "/admin/central-de-comando/dados-do-google": "/admin/central-de-comando/visao-geral",
  "/admin/central-de-comando/instagram": "/admin/central-de-comando/visao-geral",
  "/pendencias/kanban": "/pendencias",
  "/seguranca-do-paciente/documentos": "/seguranca-do-paciente/membros",
  "/seguranca-do-paciente/capacitacoes": "/seguranca-do-paciente/membros",
  "/seguranca-do-paciente/agenda": "/seguranca-do-paciente/membros",
  "/reunioes": "/reunioes/calendario",
};

const destinos = (hrefs: string[]) => new Set(hrefs.map((href) => MESMA_TELA[href] ?? href));

/**
 * Os destinos do menu de hoje. O "Admin" abre o `AdminSidebar`, que dá um
 * item a cada tela da Administração: são elas que o menu novo lista, fora o
 * catálogo de componentes, que segue só pelo endereço.
 */
function destinosDeHoje(participante: CurrentParticipante): Set<string> {
  const telasDoAdmin = secoesDoMenuAdmin(participante)
    .flatMap((secao) => secao.items.map((item) => item.href))
    .filter((href) => href !== "/admin/componentes");
  return destinos(
    enderecos(itensDoMenu(participante)).flatMap((href) => (href === "/admin" ? telasDoAdmin : [href])),
  );
}

/** Os destinos do menu novo, com o Notificar incidente do rodapé. */
function destinosDoMenuNovo(participante: CurrentParticipante): Set<string> {
  const itens = secoesDoMenu(participante).flatMap((secao) => secao.itens);
  return destinos(enderecos([...itens, ITEM_DE_NOTIFICAR]));
}

describe("Os mesmos destinos do menu de hoje, para cada combinação de permissão", () => {
  it.each(COMBINACOES)("%s: o menu novo leva às mesmas telas que o de hoje", (_quem, participante) => {
    expect([...destinosDoMenuNovo(participante)].sort()).toEqual([...destinosDeHoje(participante)].sort());
  });
});

/** As seções como o menu as mostra: o título e os rótulos, subitens entre colchetes. */
function desenho(participante: CurrentParticipante) {
  const rotulo = (item: NavItem): string =>
    item.subItems ? `${item.label} [${item.subItems.map(rotulo).join(", ")}]` : item.label;
  return secoesDoMenu(participante).map((secao) => [secao.titulo ?? "", secao.itens.map(rotulo)]);
}

const DESENHO_DO_FACILITADOR = [
  ["", ["Início"]],
  ["Meu trabalho", ["Pendências", "Rotinas", "Calendário"]],
  ["Reuniões e metas", ["Reuniões", "Dashboard", "Definições de processo"]],
  [
    "Qualidade e segurança",
    ["POPs", "Ouvidoria", "NSP [Visão geral, Reuniões do Núcleo, Núcleo, Auditorias de adesão, Gestão de riscos, Comissões]"],
  ],
];

describe("Os itens nas seções da referência, na ordem da referência", () => {
  it("o Super admin: Início, Meu trabalho, Reuniões e metas, Qualidade e segurança, Gestão e Administração", () => {
    expect(desenho(SUPER_ADMIN)).toEqual([
      ["", ["Início"]],
      ["Meu trabalho", ["Pendências", "Rotinas", "Calendário"]],
      ["Reuniões e metas", ["Reuniões", "Dashboard", "Definições de processo"]],
      [
        "Qualidade e segurança",
        [
          "POPs",
          "Ouvidoria",
          "NSP [Visão geral, Notificações, Reuniões do Núcleo, Núcleo, Configuração, Auditorias de adesão, Gestão de riscos, Comissões]",
        ],
      ],
      ["Gestão", ["Contas médicas", "Comitê de Conduta [Recomendações, Membros]"]],
      [
        "Administração",
        [
          "Usuários e acessos",
          "Cadastros [Setores, Acertos de setor, Organograma, Cargos, Tipos de reunião]",
          "Dados do atendimento",
          "Central de Comando",
          "Tecnologia",
        ],
      ],
    ]);
  });

  it("o Facilitador: Início, Meu trabalho, Reuniões e metas e Qualidade e segurança", () => {
    expect(desenho(FACILITADOR)).toEqual(DESENHO_DO_FACILITADOR);
  });

  it("o Colaborador continua com Reuniões, Dashboard e Definições de processo, em Reuniões e metas", () => {
    expect(desenho(COLABORADOR)).toEqual([
      ["", ["Início"]],
      ["Meu trabalho", ["Pendências", "Rotinas", "Calendário"]],
      ["Reuniões e metas", ["Reuniões", "Dashboard", "Definições de processo"]],
      ["Qualidade e segurança", ["POPs"]],
    ]);
  });

  it("o Facilitador do Comitê e com Contas médicas continua com esses itens, na Gestão", () => {
    expect(desenho(FACILITADOR_COM_GESTAO)).toEqual([
      ...DESENHO_DO_FACILITADOR,
      ["Gestão", ["Contas médicas", "Comitê de Conduta [Recomendações, Membros]"]],
    ]);
  });

  it("o Líder de Setor liberado vê a Minha equipe na Gestão; quem não lidera não vê", () => {
    expect(desenho({ ...FACILITADOR, ve_minha_equipe: true })).toEqual([
      ...DESENHO_DO_FACILITADOR,
      ["Gestão", ["Minha equipe"]],
    ]);
    expect(desenho({ ...FACILITADOR, ve_minha_equipe: false })).toEqual(DESENHO_DO_FACILITADOR);
  });

  it("a Secretária: a Agenda das Reuniões, a seção Agenda e a Ouvidoria", () => {
    expect(desenho(SECRETARIA)).toEqual([
      ["", ["Agenda das Reuniões"]],
      ["Agenda", ["Nova Reunião", "Calendário"]],
      ["Qualidade e segurança", ["Ouvidoria"]],
    ]);
  });

  it("a Secretária do Comitê e com Contas médicas continua com esses itens, na Gestão", () => {
    expect(desenho(SECRETARIA_COM_OUTROS_PAPEIS)).toEqual([
      ["", ["Agenda das Reuniões"]],
      ["Agenda", ["Nova Reunião", "Calendário"]],
      [
        "Qualidade e segurança",
        ["POPs", "Ouvidoria", "NSP [Visão geral, Reuniões do Núcleo, Núcleo, Auditorias de adesão, Gestão de riscos, Comissões]"],
      ],
      ["Gestão", ["Contas médicas", "Comitê de Conduta [Recomendações, Membros]"]],
    ]);
  });

  it("a Faturista: o Início, os POPs e a entrada de Contas médicas que a permissão dela abre hoje", () => {
    expect(desenho(FATURISTA)).toEqual([
      ["", ["Início"]],
      ["Qualidade e segurança", ["POPs"]],
      ["Gestão", ["Contas médicas"]],
    ]);
    const contas = enderecos(secoesDoMenu(FATURISTA).flatMap((secao) => secao.itens)).filter((href) =>
      href.startsWith("/contas-medicas"),
    );
    expect(contas).toEqual(["/contas-medicas"]);
  });

  it("os contadores ficam em Pendências, Rotinas, POPs, Ouvidoria e no grupo do NSP", () => {
    const comContador = secoesDoMenu(SUPER_ADMIN)
      .flatMap((secao) => secao.itens)
      .filter((item) => item.contador)
      .map((item) => [item.label, item.contador]);
    expect(comContador).toEqual([
      ["Pendências", "pendencias"],
      ["Rotinas", "rotinas"],
      ["POPs", "pops"],
      ["Ouvidoria", "ouvidoria"],
      ["NSP", "nsp"],
    ]);
  });

  it("a Administração não lista o catálogo de componentes, que segue só pelo endereço", () => {
    const administracao = secoesDoMenu(SUPER_ADMIN).find((secao) => secao.chave === "administracao");
    expect(administracao).toBeDefined();
    expect(enderecos(administracao!.itens)).not.toContain("/admin/componentes");
  });
});

describe("Seção sem nenhum item não aparece", () => {
  it.each(COMBINACOES)("%s: toda seção do menu tem item", (_quem, participante) => {
    for (const secao of secoesDoMenu(participante)) {
      expect(secao.itens.length, secao.chave).toBeGreaterThan(0);
    }
  });

  it("quem só tem POPs vê o Início e Qualidade e segurança, sem as seções que ficariam vazias", () => {
    expect(desenho(pessoa({ access_profile: null, perfil_pop: "coordenador" }))).toEqual([
      ["", ["Início"]],
      ["Qualidade e segurança", ["POPs"]],
    ]);
  });
});

describe("A busca e o nome da tela saem das mesmas seções", () => {
  it("a busca acha as telas do menu da pessoa, mais Notificar incidente e Manual", () => {
    const telas = telasDaBusca(secoesDoMenu(COLABORADOR)).map((tela) => tela.label);
    expect(telas).toContain("Pendências");
    expect(telas).toContain("Dashboard");
    expect(telas).toContain("Notificar incidente");
    expect(telas).toContain("Manual");
    expect(telas).not.toContain("Ouvidoria");
    expect(telas).not.toContain("Auditorias de adesão");
  });

  it.each([
    ["/pendencias/kanban", "Pendências"],
    ["/seguranca-do-paciente/agenda", "Núcleo"],
    ["/contas-medicas/contratos", "Contas médicas"],
    ["/admin/cargos", "Cargos"],
    ["/admin/central-de-comando/instagram", "Central de Comando"],
    ["/admin/usuarios", "Colaboradores e acessos"],
    ["/admin/usuarios/123", "Colaboradores e acessos"],
    ["/perfil", "Meu perfil"],
    ["/configuracoes", "Configurações"],
    ["/manual", "Manual"],
    ["/reunioes/42", "Reuniões"],
    ["/comite-de-conduta", "Minha vez"],
    ["/comite-de-conduta/casos/12", "Casos"],
    ["/comite-de-conduta/guia", "Guia do Comitê"],
    ["/comite-de-conduta/membros", "Membros"],
    ["/comite-de-conduta/recomendacoes/7", "Recomendações"],
  ])("em %s o topo diz %s", (caminho, nome) => {
    expect(nomeDaTela(secoesDoMenu(SUPER_ADMIN), caminho)).toBe(nome);
  });

  it.each([
    ["/reunioes/42", "Reuniões"],
    ["/dashboard", "Dashboard"],
    ["/pops", "POPs"],
  ])("a Secretária que abre %s pelo endereço, sem o item no menu, vê %s no topo", (caminho, nome) => {
    expect(nomeDaTela(secoesDoMenu(SECRETARIA), caminho)).toBe(nome);
  });

  it.each(["/comite-de-conduta", "/comite-de-conduta/casos/12"])(
    "em %s, sem item próprio no menu, o Membros do Comitê não fica branco",
    (caminho) => {
      expect(ativoDasSecoes(secoesDoMenu(SUPER_ADMIN), caminho)).not.toBe("/comite-de-conduta/membros");
    },
  );
});
