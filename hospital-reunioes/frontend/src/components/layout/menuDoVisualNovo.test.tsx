/**
 * @vitest-environment jsdom
 */

/**
 * O menu lateral do design system (issue #2401, PLATAFORMA.md 3.2), atrás da
 * chave do visual novo (ADR 0118, decisão 10).
 *
 * Com a chave ligada, o item ativo sai de uma regra única: o link do menu de
 * endereço mais longo que casa com a tela aberta. Um só elemento fica branco
 * (`data-menu-ativo`): o item da tela, ou o grupo fechado que o guarda. Com a
 * chave desligada, o menu é o de hoje.
 */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import { Sidebar } from "./Sidebar";

const sessao = vi.hoisted(() => ({
  participante: null as CurrentParticipante | null,
}));

const rota = vi.hoisted(() => ({ atual: "/inicio" }));

vi.mock("next/navigation", () => ({
  usePathname: () => rota.atual,
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: sessao.participante,
    loading: false,
    error: null,
  }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const SUPER_ADMIN: CurrentParticipante = {
  id: "p1",
  nome_completo: "Marcos Teixeira",
  email: "marcos@hsm",
  access_profile: "super_admin",
  perfil_ouvidoria: "ouvidor",
  perfil_contas_medicas: "faturista" as CurrentParticipante["perfil_contas_medicas"],
  recursos_nsp: ["ver_modulo", "casos", "configuracao"],
  ve_membros_do_comite: true,
  perfil_conduta: "presidente",
};

const SECRETARIA: CurrentParticipante = {
  id: "p2",
  nome_completo: "Ana Secretária",
  email: "ana@hsm",
  access_profile: "secretaria",
};

/** Simula a largura da tela: `true` na consulta abaixo do computador. */
function telaAbaixoDoComputador(abaixo: boolean) {
  window.matchMedia = vi.fn().mockImplementation((consulta: string) => ({
    matches: abaixo && consulta.includes("max-width: 1039px"),
    media: consulta,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf-8");

function brancos(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-menu-ativo]"));
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  telaAbaixoDoComputador(false);
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  sessao.participante = null;
  rota.atual = "/inicio";
});

describe("Com a chave ligada, um só elemento branco no menu", () => {
  it("a Secretária em Nova reunião vê só Nova reunião marcada", () => {
    sessao.participante = SECRETARIA;
    rota.atual = "/secretaria/nova";

    render(<Sidebar />);

    expect(brancos().map((el) => el.textContent)).toEqual(["Nova reunião"]);
    expect(screen.getByRole("link", { name: "Nova reunião" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Início" }).getAttribute("aria-current")).toBeNull();
  });

  it.each([
    ["/inicio", "Início"],
    ["/pendencias", "Lista"],
    ["/pendencias/kanban", "Kanban"],
    ["/reunioes/calendario", "Calendário"],
    ["/seguranca-do-paciente", "Visão geral"],
    ["/seguranca-do-paciente/membros", "Membros"],
    ["/notificar/modulo", "Notificar incidente"],
    ["/ouvidoria/caso/123", "Ouvidoria"],
    ["/admin/usuarios", "Admin"],
  ])("o super admin em %s vê só %s marcado", (caminho, esperado) => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = caminho;

    render(<Sidebar />);

    expect(brancos().map((el) => el.textContent?.trim())).toEqual([esperado]);
    expect(document.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
  });

  it("Contas médicas, Validação marca o item de Contas médicas, a aba marca a Validação", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/contas-medicas/validacao";

    render(<Sidebar />);

    expect(brancos().map((el) => el.textContent?.trim())).toEqual(["Contas médicas"]);
  });

  it("Comitê, Casos marca o item do Comitê de Conduta, e Recomendações marca a dela", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/comite-de-conduta/casos";
    render(<Sidebar />);
    expect(brancos().map((el) => el.textContent?.trim())).toEqual(["Comitê de Conduta"]);
    cleanup();

    rota.atual = "/comite-de-conduta/recomendacoes/7";
    render(<Sidebar />);
    expect(brancos().map((el) => el.textContent?.trim())).toEqual(["Recomendações do Comitê"]);
  });

  it("grupo fechado com a tela aberta dentro dele fica inteiro branco, e o subitem some", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/seguranca-do-paciente/membros";
    render(<Sidebar />);

    // Quem fecha a lista sem trocar de tela é a seta ao lado do grupo.
    fireEvent.click(screen.getByRole("button", { name: "Lista de Núcleo de Segurança do Paciente" }));

    expect(screen.getByRole("link", { name: "Núcleo de Segurança do Paciente" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
    expect(brancos()).toHaveLength(1);
    expect(brancos()[0].getAttribute("aria-label")).toBe("Núcleo de Segurança do Paciente");
    expect(screen.queryByRole("link", { name: "Membros" })).toBeNull();
  });
});

describe("Clique no grupo e item ativo à vista", () => {
  it("o grupo leva ao primeiro subitem e abre a lista", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/inicio";
    render(<Sidebar />);

    const nsp = screen.getByRole("link", { name: "Núcleo de Segurança do Paciente" });
    expect(nsp.getAttribute("href")).toBe("/notificar/modulo");
    expect(nsp.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("link", { name: /Reuniões e metas/ }).getAttribute("href")).toBe("/dashboard");

    fireEvent.click(nsp);

    expect(nsp.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: "Visão geral" })).toBeTruthy();
  });

  it("um clique no grupo já aberto também leva ao primeiro subitem, sem fechar a lista", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/inicio";
    render(<Sidebar />);

    // O Reuniões e metas começa aberto em toda tela.
    const reunioes = screen.getByRole("link", { name: /Reuniões e metas/ });
    expect(reunioes.getAttribute("aria-expanded")).toBe("true");

    // `fireEvent.click` devolve falso quando o clique foi cancelado: aí o
    // link não levaria ao Dashboard.
    expect(fireEvent.click(reunioes)).toBe(true);
    expect(reunioes.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeTruthy();
  });

  it("o grupo que guarda a tela aberta leva ao primeiro subitem dele", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/seguranca-do-paciente/membros";
    render(<Sidebar />);

    const nsp = screen.getByRole("link", { name: "Núcleo de Segurança do Paciente" });
    expect(nsp.getAttribute("aria-expanded")).toBe("true");

    expect(fireEvent.click(nsp)).toBe(true);
    expect(nsp.getAttribute("aria-expanded")).toBe("true");
  });

  it("o menu rola sozinho até o item da tela aberta, sem rolar a página", () => {
    // O menu mostra 300 px; o item da tela aberta está em 500 a 532 px, abaixo
    // da dobra dele. A página não pode rolar junto: o `scrollIntoView` rola
    // toda caixa acima do item, a janela inclusive.
    const rolarAPagina = vi.fn();
    Element.prototype.scrollIntoView = rolarAPagina;
    const retangulo = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this.tagName === "NAV") return { top: 0, bottom: 300 } as DOMRect;
      if (this.hasAttribute("data-menu-ativo")) return { top: 500, bottom: 532 } as DOMRect;
      return { top: 0, bottom: 0 } as DOMRect;
    });
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/seguranca-do-paciente/agenda";

    render(<Sidebar />);

    // Desce o que falta para o item caber, mais os 16 px do esmaecimento.
    expect(screen.getByRole("navigation").scrollTop).toBe(248);
    expect(rolarAPagina).not.toHaveBeenCalled();
    retangulo.mockRestore();
  });

  it("o menu do computador fica preso à altura da tela, e quem rola é a lista dele", () => {
    const regraDoMenu = /:root\[data-visual="hsm"\] aside\[data-menu-lateral\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(regraDoMenu).toContain("position: sticky");
    expect(regraDoMenu).toContain("top: 0");
    expect(regraDoMenu).toContain("height: 100dvh");
    expect(regraDoMenu).toContain("min-height: 0");
    // Sem o piso zero, o item flex cresce com a lista e o overflow nunca rola.
    expect(css).toMatch(/:root\[data-visual="hsm"\] \[data-menu-rolagem\]\s*\{[^}]*min-height: 0/);
  });
});

describe("Menu recolhido no tablet largo", () => {
  it("entre 768 e 1039 px o menu fica só nos ícones, sem o botão de recolher", () => {
    telaAbaixoDoComputador(true);
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/pendencias/kanban";

    const { container } = render(<Sidebar />);

    expect(container.querySelector("aside")?.className).toContain("w-16");
    expect(screen.queryByRole("img", { name: "Hospital São Matheus" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Recolher menu" })).toBeNull();
    expect(screen.getByRole("link", { name: "Kanban" }).getAttribute("title")).toBe("Kanban");
    expect(brancos().map((el) => el.textContent?.trim())).toEqual(["Kanban"]);
  });

  it("no computador o menu fica aberto, com o logotipo branco", () => {
    sessao.participante = SUPER_ADMIN;

    const { container } = render(<Sidebar />);

    expect(container.querySelector("aside")?.className).toContain("w-64");
    const logo = screen.getByRole("img", { name: "Hospital São Matheus" });
    expect(logo.getAttribute("style")).toContain("invert(1)");
  });
});

describe("O visual do menu fica atrás da chave", () => {
  it("todo item do menu leva a marca do nível, item de 40 px ou subitem de 32 px", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/seguranca-do-paciente/membros";
    render(<Sidebar />);

    const menu = screen.getByRole("navigation");
    const itens = within(menu).getAllByRole("link");
    expect(itens.filter((el) => !el.hasAttribute("data-item-menu")).map((el) => el.textContent)).toEqual([]);
    expect(screen.getByRole("link", { name: "Início" }).getAttribute("data-item-menu")).toBe("item");
    expect(screen.getByRole("link", { name: "Membros" }).getAttribute("data-item-menu")).toBe("subitem");
  });

  it("o branco do item ativo só vale sob o data-visual do hospital", () => {
    const regra = /:root\[data-visual="hsm"\] \[data-menu-lateral\] \[data-menu-ativo\]\s*\{([^}]*)\}/.exec(css);
    expect(regra?.[1]).toContain("background-color: var(--cor-menu-ativo)");
    expect(regra?.[1]).toContain("color: var(--cor-menu-ativo-texto)");
    const brancoForaDaChave = css
      .split("}")
      .filter((bloco) => bloco.includes("--cor-menu-ativo)") && !bloco.includes(':root[data-visual="hsm"]'));
    expect(brancoForaDaChave).toEqual([]);
  });

  it("o fundo do menu é o azul-escuro da marca, com o anel de foco branco", () => {
    expect(css).toMatch(/:root\[data-visual="hsm"\] \[data-menu-lateral\]\s*\{[^}]*background: var\(--cor-superficie-marca\)/);
    expect(css).toMatch(/\[data-menu-lateral\] \[data-item-menu\]:focus-visible\s*\{[^}]*var\(--cor-foco-sobre-marca\)/);
    expect(css).toMatch(/\[data-item-menu="item"\]\s*\{[^}]*min-height: var\(--altura-item-menu\)/);
    expect(css).toMatch(/\[data-item-menu="subitem"\]\s*\{[^}]*min-height: 32px/);
  });
});

describe("Com a chave desligada, o menu é o de hoje", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
  });

  it("sem marca de branco, com o critério de ativo e o grupo-botão de sempre", () => {
    telaAbaixoDoComputador(true);
    sessao.participante = SECRETARIA;
    rota.atual = "/secretaria/nova";
    const { container } = render(<Sidebar />);

    expect(brancos()).toEqual([]);
    expect(container.querySelector("[data-item-menu]")).toBeNull();
    // O critério de hoje: o Início da Secretária casa por prefixo.
    expect(screen.getByRole("link", { name: "Início" }).getAttribute("aria-current")).toBe("page");
    expect(container.querySelector("aside")?.className).toContain("w-64");
    expect(screen.getByRole("img", { name: "Hospital São Matheus" }).getAttribute("style")).toBeNull();
  });

  it("o grupo continua um botão que só abre e fecha", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/inicio";
    render(<Sidebar />);

    expect(screen.getByRole("button", { name: "Núcleo de Segurança do Paciente" })).toBeTruthy();
  });
});
