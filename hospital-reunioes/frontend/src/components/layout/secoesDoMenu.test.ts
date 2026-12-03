/**
 * O menu em seções do visual novo (issue #2462, PLATAFORMA.md 3.2): cada
 * acesso vê as seções e os itens do "Ver como" (`SECOES_POR_PERFIL`) do site
 * de referência, e o corte de acesso continua o de `itensDoMenu`. Muda o
 * agrupamento e a ordem, não o acesso: o que sai do menu do Colaborador sai
 * só do menu, e a rota segue aberta.
 */

import { describe, expect, it } from "vitest";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import { secoesDoMenuAdmin } from "@/components/admin/AdminSidebar";
import { folhas, itensDoMenu, type NavItem } from "./itensDoMenu";
import { ativoDasSecoes, nomeDaTela, secoesDoMenu, telasDaBusca } from "./secoesDoMenu";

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
  conduz_reunioes: true,
};

const COLABORADOR: CurrentParticipante = {
  id: "p3",
  nome_completo: "Paulo Mendes",
  email: "paulo@hsm",
  access_profile: "regular",
  perfil_pop: "coordenador",
  conduz_reunioes: false,
};

/** O Colaborador que tem papel na Ouvidoria e entra no NSP: no menu, só POPs. */
const COLABORADOR_COM_OUVIDORIA_E_NSP: CurrentParticipante = {
  ...COLABORADOR,
  perfil_ouvidoria: "ouvidor",
  recursos_nsp: ["ver_modulo"],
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

/** Os acessos restritos com papéis que dariam Gestão e mais Qualidade e segurança. */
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

/** As seções como o menu as mostra: o título e os rótulos, subitens entre colchetes. */
function desenho(participante: CurrentParticipante) {
  const rotulo = (item: NavItem): string =>
    item.subItems ? `${item.label} [${item.subItems.map(rotulo).join(", ")}]` : item.label;
  return secoesDoMenu(participante).map((secao) => [secao.titulo ?? "", secao.itens.map(rotulo)]);
}

describe("As seções de cada perfil, na ordem da referência", () => {
  it("o Super admin vê um menu só, com Gestão e Administração no fim", () => {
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
      [
        "Gestão",
        [
          "Contas médicas [Painel, Esteira das contas, Contratos, Operadoras, Habilitação]",
          "Comitê de Conduta [Recomendações, Membros]",
        ],
      ],
      [
        "Administração",
        [
          "Usuários e acessos",
          "Cadastros [Setores, Acertos de setor, Cargos, Tipos de reunião]",
          "Dados do atendimento",
          "Central de Comando [Visão geral, Objetivos, Dados do Google, Instagram]",
          "Tecnologia",
        ],
      ],
    ]);
  });

  const DESENHO_DO_FACILITADOR = [
    ["", ["Início"]],
    ["Meu trabalho", ["Pendências", "Rotinas", "Calendário"]],
    ["Reuniões e metas", ["Reuniões", "Dashboard", "Definições de processo"]],
    [
      "Qualidade e segurança",
      [
        "POPs",
        "Ouvidoria",
        "NSP [Visão geral, Reuniões do Núcleo, Núcleo, Auditorias de adesão, Gestão de riscos, Comissões]",
      ],
    ],
  ];

  it("o Facilitador vê Início, Meu trabalho, Reuniões e metas e Qualidade e segurança", () => {
    expect(desenho(FACILITADOR)).toEqual(DESENHO_DO_FACILITADOR);
  });

  it("sem a resposta do servidor sobre conduzir Reuniões, fica o desenho do Facilitador", () => {
    expect(desenho({ ...FACILITADOR, conduz_reunioes: null })).toEqual(DESENHO_DO_FACILITADOR);
    expect(desenho({ ...FACILITADOR, conduz_reunioes: undefined })).toEqual(DESENHO_DO_FACILITADOR);
  });

  // Decisão do Lucas na #2462: o Colaborador segue o "Ver como" da
  // referência, sem Reuniões e metas e só com os POPs em Qualidade.
  it("o Colaborador vê Início, Meu trabalho e, em Qualidade e segurança, só os POPs", () => {
    expect(desenho(COLABORADOR)).toEqual([
      ["", ["Início"]],
      ["Meu trabalho", ["Pendências", "Rotinas", "Calendário"]],
      ["Qualidade e segurança", ["POPs"]],
    ]);
  });

  it("o Colaborador com papel na Ouvidoria e no NSP também vê só os POPs em Qualidade e segurança", () => {
    expect(desenho(COLABORADOR_COM_OUVIDORIA_E_NSP)).toEqual([
      ["", ["Início"]],
      ["Meu trabalho", ["Pendências", "Rotinas", "Calendário"]],
      ["Qualidade e segurança", ["POPs"]],
    ]);
  });

  it("o Super admin vê o menu inteiro mesmo sem conduzir Reunião", () => {
    expect(desenho({ ...SUPER_ADMIN, conduz_reunioes: false })).toEqual(desenho(SUPER_ADMIN));
  });

  it("a Secretária vê a Agenda das Reuniões, a seção Agenda e a Ouvidoria", () => {
    expect(desenho(SECRETARIA)).toEqual([
      ["", ["Agenda das Reuniões"]],
      ["Agenda", ["Nova Reunião", "Calendário"]],
      ["Qualidade e segurança", ["Ouvidoria"]],
    ]);
  });

  it("a Faturista vê Contas médicas como seção, entre o Início e os POPs", () => {
    expect(desenho(FATURISTA)).toEqual([
      ["", ["Início"]],
      ["Contas médicas", ["Painel", "Esteira das contas", "Contratos", "Operadoras", "Habilitação"]],
      ["Qualidade e segurança", ["POPs"]],
    ]);
  });

  // Decisão do Lucas na #2462: só o Super admin vê tudo. Os outros acessos
  // ficam com o "Ver como" da referência mesmo quando têm outro papel.
  it("a Secretária com POPs, NSP, Contas médicas e Comitê segue sem Gestão e, em Qualidade, só com a Ouvidoria", () => {
    expect(desenho(SECRETARIA_COM_OUTROS_PAPEIS)).toEqual(desenho(SECRETARIA));
  });

  it("a Faturista com Ouvidoria, NSP e Comitê segue sem Gestão e, em Qualidade, só com os POPs", () => {
    expect(desenho(FATURISTA_COM_OUTROS_PAPEIS)).toEqual(desenho(FATURISTA));
  });

  it("o Facilitador com Contas médicas e Comitê não ganha a Gestão", () => {
    expect(desenho(FACILITADOR_COM_GESTAO)).toEqual(DESENHO_DO_FACILITADOR);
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
});

/** Os endereços que uma lista de itens abre. */
function enderecos(itens: NavItem[]): string[] {
  return itens.flatMap((item) => folhas(item, 0)).map(({ item }) => item.href);
}

/**
 * Os endereços de hoje que o menu em seções troca de propósito: o Kanban vira
 * troca na própria tela de Pendências, as telas do Núcleo viram um item só
 * (e trocam entre si pelas abas da `TelaDoNucleo`, que o teste dela trava) e
 * o "Notificar incidente" vai para o rodapé do menu.
 */
const TROCADOS = new Set([
  "/pendencias/kanban",
  "/seguranca-do-paciente/documentos",
  "/seguranca-do-paciente/capacitacoes",
  "/seguranca-do-paciente/agenda",
  "/notificar/modulo",
]);

/**
 * Os endereços que a pessoa abre hoje pelo menu. O "Admin" abre o
 * `AdminSidebar`, que é o caminho de hoje para cada tela da Administração: no
 * lugar dele entram as telas desse menu, fora o catálogo de componentes, que
 * segue só pelo endereço.
 */
function enderecosDeHoje(participante: CurrentParticipante): string[] {
  const telasDoAdmin = secoesDoMenuAdmin(participante)
    .flatMap((secao) => secao.items.map((item) => item.href))
    .filter((href) => href !== "/admin/componentes");
  return enderecos(itensDoMenu(participante)).flatMap((href) => (href === "/admin" ? telasDoAdmin : [href]));
}

/**
 * As telas que o menu do Colaborador deixa de mostrar pela decisão do Lucas
 * na #2462 (o "Ver como" da referência): saem só do menu, a rota segue.
 */
const FORA_DO_MENU_DO_COLABORADOR = new Set([
  "/dashboard",
  "/reunioes/processos",
  "/ouvidoria",
  "/seguranca-do-paciente",
  "/seguranca-do-paciente/reunioes",
  "/seguranca-do-paciente/membros",
  "/seguranca-do-paciente/documentos",
  "/seguranca-do-paciente/capacitacoes",
  "/seguranca-do-paciente/agenda",
]);

/** As telas da Gestão, que só o menu do Super admin mostra (decisão do Lucas na #2462). */
const TELAS_DA_GESTAO = ["/contas-medicas", "/comite-de-conduta/membros", "/comite-de-conduta/recomendacoes"];
const TELAS_DO_NSP = [...FORA_DO_MENU_DO_COLABORADOR].filter((href) => href.startsWith("/seguranca-do-paciente"));

const FORA_DO_MENU_DA_SECRETARIA = new Set(["/pops", ...TELAS_DO_NSP, ...TELAS_DA_GESTAO]);
const FORA_DO_MENU_DA_FATURISTA = new Set(["/ouvidoria", ...TELAS_DO_NSP, ...TELAS_DA_GESTAO.slice(1)]);
const FORA_DO_MENU_DO_FACILITADOR = new Set(TELAS_DA_GESTAO);

describe("Sem ganhar nem perder acesso em relação a itensDoMenu", () => {
  it.each([
    ["Super admin", SUPER_ADMIN, new Set<string>()],
    ["Facilitador", FACILITADOR, new Set<string>()],
    ["Colaborador", COLABORADOR, FORA_DO_MENU_DO_COLABORADOR],
    ["Colaborador com Ouvidoria e NSP", COLABORADOR_COM_OUVIDORIA_E_NSP, FORA_DO_MENU_DO_COLABORADOR],
    ["Secretária", SECRETARIA, new Set<string>()],
    ["Faturista", FATURISTA, new Set<string>()],
    ["Facilitador com Contas médicas e Comitê", FACILITADOR_COM_GESTAO, FORA_DO_MENU_DO_FACILITADOR],
    ["Secretária com outros papéis", SECRETARIA_COM_OUTROS_PAPEIS, FORA_DO_MENU_DA_SECRETARIA],
    ["Faturista com outros papéis", FATURISTA_COM_OUTROS_PAPEIS, FORA_DO_MENU_DA_FATURISTA],
  ])("%s: todo endereço de hoje continua no menu, e nenhum módulo novo entra", (_perfil, participante, foraDoMenu) => {
    const hoje = enderecosDeHoje(participante);
    const novo = enderecos(secoesDoMenu(participante).flatMap((secao) => secao.itens));

    expect(
      hoje.filter((href) => !TROCADOS.has(href) && !foraDoMenu.has(href) && !novo.includes(href)),
    ).toEqual([]);
    // Cada endereço novo mora dentro de um módulo que a pessoa já abria hoje.
    const modulo = (href: string) => href.split("/")[1];
    const modulosDeHoje = new Set(hoje.map(modulo));
    expect(novo.filter((href) => !modulosDeHoje.has(modulo(href)))).toEqual([]);
  });

  it("o que sai do menu do Colaborador sai só do menu: o acesso de itensDoMenu não muda", () => {
    expect(enderecosDeHoje(COLABORADOR)).toEqual(enderecosDeHoje({ ...COLABORADOR, conduz_reunioes: true }));
    expect(enderecosDeHoje(COLABORADOR)).toEqual(expect.arrayContaining(["/dashboard", "/reunioes/processos"]));
    const menu = enderecos(secoesDoMenu(COLABORADOR_COM_OUVIDORIA_E_NSP).flatMap((secao) => secao.itens));
    const saem = enderecosDeHoje(COLABORADOR_COM_OUVIDORIA_E_NSP).filter(
      (href) => !TROCADOS.has(href) && !menu.includes(href),
    );
    expect(saem.length).toBeGreaterThan(0);
    expect(saem.every((href) => FORA_DO_MENU_DO_COLABORADOR.has(href))).toBe(true);
  });

  it("a seção Administração não lista o catálogo de componentes, que segue só pelo endereço", () => {
    const administracao = secoesDoMenu(SUPER_ADMIN).find((secao) => secao.chave === "administracao");
    expect(administracao).toBeDefined();
    expect(enderecos(administracao!.itens)).not.toContain("/admin/componentes");
  });

  it("a Faturista tem as cinco telas de Contas médicas da referência, as mesmas da Gestão do Super admin", () => {
    const contas = (participante: CurrentParticipante) =>
      enderecos(secoesDoMenu(participante).flatMap((secao) => secao.itens)).filter((href) =>
        href.startsWith("/contas-medicas"),
      );
    expect(contas(FATURISTA)).toEqual([
      "/contas-medicas/painel",
      "/contas-medicas",
      "/contas-medicas/contratos",
      "/contas-medicas/operadoras",
      "/contas-medicas/habilitacao",
    ]);
    expect(contas(FATURISTA)).toEqual(contas(SUPER_ADMIN));
  });

  it("só o Super admin tem as seções Gestão e Administração", () => {
    const chaves = (participante: CurrentParticipante) => secoesDoMenu(participante).map((secao) => secao.chave);
    expect(chaves(SUPER_ADMIN)).toEqual(expect.arrayContaining(["gestao", "administracao"]));
    for (const participante of [
      FACILITADOR_COM_GESTAO,
      COLABORADOR_COM_OUVIDORIA_E_NSP,
      SECRETARIA_COM_OUTROS_PAPEIS,
      FATURISTA_COM_OUTROS_PAPEIS,
    ]) {
      expect(chaves(participante)).not.toContain("gestao");
      expect(chaves(participante)).not.toContain("administracao");
    }
  });
});

describe("A busca e o nome da tela saem das mesmas seções", () => {
  it("a busca acha as telas do menu da pessoa, mais Notificar incidente e Manual", () => {
    const telas = telasDaBusca(secoesDoMenu(COLABORADOR)).map((tela) => tela.label);
    expect(telas).toContain("Pendências");
    expect(telas).toContain("Notificar incidente");
    expect(telas).toContain("Manual");
    expect(telas).not.toContain("Ouvidoria");
    expect(telas).not.toContain("Auditorias de adesão");
  });

  it.each([
    ["/pendencias/kanban", "Pendências"],
    ["/seguranca-do-paciente/agenda", "Núcleo"],
    ["/admin/cargos", "Cargos"],
    ["/admin/central-de-comando/instagram", "Instagram"],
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
    ["/dashboard", "Dashboard"],
    ["/reunioes/processos", "Definições de processo"],
    ["/reunioes/42", "Reuniões"],
    ["/reunioes/calendario", "Calendário"],
    ["/pendencias", "Pendências"],
  ])("o Colaborador que abre %s pelo endereço vê %s no topo", (caminho, nome) => {
    expect(nomeDaTela(secoesDoMenu(COLABORADOR), caminho)).toBe(nome);
  });

  it.each([
    ["/pops", "POPs"],
    ["/contas-medicas/contratos", "Contas médicas"],
    ["/comite-de-conduta/membros", "Comitê de Conduta"],
    ["/seguranca-do-paciente", "NSP"],
  ])("a Secretária com outros papéis que abre %s pelo endereço vê %s no topo", (caminho, nome) => {
    expect(nomeDaTela(secoesDoMenu(SECRETARIA_COM_OUTROS_PAPEIS), caminho)).toBe(nome);
  });

  it.each(["/comite-de-conduta", "/comite-de-conduta/casos/12"])(
    "em %s, sem item próprio no menu, o Membros do Comitê não fica branco",
    (caminho) => {
      expect(ativoDasSecoes(secoesDoMenu(SUPER_ADMIN), caminho)).not.toBe("/comite-de-conduta/membros");
    },
  );
});
