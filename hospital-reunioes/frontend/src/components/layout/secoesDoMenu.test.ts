/**
 * O menu em seções do visual novo (issue #2462, PLATAFORMA.md 3.2): cada
 * perfil vê as seções e os itens de `SECOES_POR_PERFIL` do site de
 * referência, e o corte de acesso continua o de `itensDoMenu`. Muda o
 * agrupamento e a ordem, não o acesso.
 */

import { describe, expect, it } from "vitest";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import { folhas, itensDoMenu, type NavItem } from "./itensDoMenu";
import { nomeDaTela, secoesDoMenu, telasDaBusca } from "./secoesDoMenu";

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
        ["Usuários e acessos", "Cadastros", "Dados do atendimento", "Central de Comando", "Tecnologia"],
      ],
    ]);
  });

  it("o Facilitador vê as três primeiras seções", () => {
    expect(desenho(FACILITADOR).map(([titulo]) => titulo)).toEqual([
      "",
      "Meu trabalho",
      "Reuniões e metas",
      "Qualidade e segurança",
    ]);
  });

  it("o Colaborador vê Início, Meu trabalho e os POPs", () => {
    const [inicio, trabalho, , qualidade] = desenho(COLABORADOR);
    expect(inicio).toEqual(["", ["Início"]]);
    expect(trabalho).toEqual(["Meu trabalho", ["Pendências", "Rotinas", "Calendário"]]);
    expect(qualidade).toEqual(["Qualidade e segurança", ["POPs"]]);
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
      ["Contas médicas", ["Esteira das contas"]],
      ["Qualidade e segurança", ["POPs"]],
    ]);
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
 * troca na própria tela de Pendências, as telas do Núcleo viram um item só,
 * o "Admin" vira a seção Administração e o "Notificar incidente" vai para o
 * rodapé do menu.
 */
const TROCADOS = new Set([
  "/pendencias/kanban",
  "/seguranca-do-paciente/documentos",
  "/seguranca-do-paciente/capacitacoes",
  "/seguranca-do-paciente/agenda",
  "/admin",
  "/notificar/modulo",
]);

describe("Sem ganhar nem perder acesso em relação a itensDoMenu", () => {
  it.each([
    ["Super admin", SUPER_ADMIN],
    ["Facilitador", FACILITADOR],
    ["Colaborador", COLABORADOR],
    ["Secretária", SECRETARIA],
    ["Faturista", FATURISTA],
  ])("%s: todo endereço de hoje continua no menu, e nenhum módulo novo entra", (_perfil, participante) => {
    const hoje = enderecos(itensDoMenu(participante));
    const novo = enderecos(secoesDoMenu(participante).flatMap((secao) => secao.itens));

    expect(hoje.filter((href) => !TROCADOS.has(href) && !novo.includes(href))).toEqual([]);
    // Cada endereço novo mora dentro de um módulo que a pessoa já abria hoje.
    const modulo = (href: string) => href.split("/")[1];
    const modulosDeHoje = new Set(hoje.map(modulo));
    expect(novo.filter((href) => !modulosDeHoje.has(modulo(href)))).toEqual([]);
  });

  it("a seção Administração não lista o catálogo de componentes, que segue só pelo endereço", () => {
    const administracao = secoesDoMenu(SUPER_ADMIN).find((secao) => secao.chave === "administracao");
    expect(administracao).toBeDefined();
    expect(enderecos(administracao!.itens)).not.toContain("/admin/componentes");
  });

  it("quem não é Super admin não ganha as telas internas de Contas médicas no menu", () => {
    const contas = enderecos(secoesDoMenu(FATURISTA).flatMap((secao) => secao.itens)).filter((href) =>
      href.startsWith("/contas-medicas"),
    );
    expect(contas).toEqual(["/contas-medicas"]);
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
    ["/admin/cargos", "Cadastros"],
    ["/admin/usuarios", "Colaboradores e acessos"],
    ["/admin/usuarios/123", "Colaboradores e acessos"],
    ["/perfil", "Meu perfil"],
    ["/configuracoes", "Configurações"],
    ["/manual", "Manual"],
    ["/reunioes/42", "Reuniões"],
  ])("em %s o topo diz %s", (caminho, nome) => {
    expect(nomeDaTela(secoesDoMenu(SUPER_ADMIN), caminho)).toBe(nome);
  });
});
