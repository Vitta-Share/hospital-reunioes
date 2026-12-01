/**
 * @vitest-environment jsdom
 */

/**
 * A barra inferior do celular, por perfil (issue #478, PRD #468, D-01).
 *
 * A barra de baixo tem cinco vagas e quatro delas já são fixas (Início,
 * Reuniões, Pendências, Perfil). Sobra uma, e é por isso que o Admin e a
 * Ouvidoria não cabem juntos: quando as duas concorrem, a Ouvidoria leva,
 * porque o Admin continua alcançável pelo menu lateral e a fila da Ouvidoria,
 * no celular, não tinha caminho nenhum.
 *
 * O que só existe aqui dentro é essa disputa de vaga. O `usePathname` e o
 * `useCurrentParticipante` entram dublados: o que se prova é qual item a barra
 * monta para cada perfil, não como o Next resolve a rota nem como o hook busca
 * o participante.
 */

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import { BottomNav } from "./BottomNav";

const rota = vi.hoisted(() => ({ atual: "/dashboard" }));
const sessao = vi.hoisted(() => ({
  participante: null as CurrentParticipante | null,
}));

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
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function participante(
  overrides: Partial<CurrentParticipante> = {}
): CurrentParticipante {
  return {
    id: "p1",
    nome_completo: "Fulana de Tal",
    email: "fulana@hsm",
    access_profile: "regular",
    perfil_ouvidoria: null,
    ...overrides,
  };
}

/** Os rótulos dos itens, na ordem em que a barra os monta. */
function rotulos(): string[] {
  const barra = screen.getByRole("navigation", { name: "Navegação principal" });
  return within(barra)
    .getAllByRole("link")
    .map((link) => link.textContent?.trim() ?? "");
}

afterEach(() => {
  cleanup();
  rota.atual = "/dashboard";
  sessao.participante = null;
});

describe("BottomNav por perfil", () => {
  it("quem tem Perfil da Ouvidoria vê o item Ouvidoria", () => {
    sessao.participante = participante({ perfil_ouvidoria: "ouvidor" });

    render(<BottomNav />);

    expect(rotulos()).toContain("Ouvidoria");
  });

  it("Diretoria Executiva também tem o item", () => {
    sessao.participante = participante({
      perfil_ouvidoria: "diretoria_executiva",
    });

    render(<BottomNav />);

    expect(rotulos()).toContain("Ouvidoria");
  });

  it("com acesso a Admin, a Ouvidoria toma a vaga do Admin", () => {
    sessao.participante = participante({
      access_profile: "super_admin",
      perfil_ouvidoria: "ouvidor",
    });

    render(<BottomNav />);

    const itens = rotulos();
    expect(itens).toEqual([
      "Início",
      "Reuniões",
      "Pendências",
      "Perfil",
      "Ouvidoria",
    ]);
    expect(itens).not.toContain("Admin");
  });

  it("quem não tem o perfil vê a barra como hoje: Admin na vaga", () => {
    sessao.participante = participante({ access_profile: "super_admin" });

    render(<BottomNav />);

    const itens = rotulos();
    expect(itens).toEqual([
      "Início",
      "Reuniões",
      "Pendências",
      "Perfil",
      "Admin",
    ]);
    expect(itens).not.toContain("Ouvidoria");
  });

  it("quem não tem o perfil nem Admin vê só os quatro itens de sempre", () => {
    sessao.participante = participante({ access_profile: null });

    render(<BottomNav />);

    expect(rotulos()).toEqual(["Início", "Reuniões", "Pendências", "Perfil"]);
  });

  // O Admin é só do Super admin (issue #1907, ADR 0101): o item levava o
  // facilitador e a secretária a Dados do Atendimento.
  it.each([
    ["o facilitador", "regular" as const],
    ["a secretária", "secretaria" as const],
  ])("%s não vê o item Admin", (_quem, access_profile) => {
    sessao.participante = participante({ access_profile });

    render(<BottomNav />);

    expect(rotulos()).toEqual(["Início", "Reuniões", "Pendências", "Perfil"]);
  });

  it("Início é o primeiro item, leva ao Início e fica ativo nele (issue #1935, ADR 0104)", () => {
    sessao.participante = participante();
    rota.atual = "/inicio";

    render(<BottomNav />);

    const barra = screen.getByRole("navigation", { name: "Navegação principal" });
    const primeiro = within(barra).getAllByRole("link")[0];
    expect(primeiro.textContent?.trim()).toBe("Início");
    expect(primeiro.getAttribute("href")).toBe("/inicio");
    expect(primeiro.getAttribute("aria-current")).toBe("page");
  });

  it("o responsável do setor vê o item Ouvidoria (issue #1884, ADR 0099)", () => {
    sessao.participante = participante({ papel_ouvidoria: "responsavel" });

    render(<BottomNav />);

    expect(rotulos()).toContain("Ouvidoria");
  });

  it("quem não tem papel na Ouvidoria não vê o item (issue #1884)", () => {
    sessao.participante = participante({ papel_ouvidoria: "nenhum" });

    render(<BottomNav />);

    expect(rotulos()).not.toContain("Ouvidoria");
  });

  it("o item leva à fila da Ouvidoria", () => {
    sessao.participante = participante({ perfil_ouvidoria: "ouvidor" });

    render(<BottomNav />);

    expect(
      screen.getByRole("link", { name: "Ouvidoria" }).getAttribute("href")
    ).toBe("/ouvidoria");
  });

  it("estando na Ouvidoria, o item marca o estado ativo", () => {
    sessao.participante = participante({ perfil_ouvidoria: "ouvidor" });
    rota.atual = "/ouvidoria/painel";

    render(<BottomNav />);

    expect(
      screen.getByRole("link", { name: "Ouvidoria" }).getAttribute("aria-current")
    ).toBe("page");
    expect(
      screen.getByRole("link", { name: "Início" }).getAttribute("aria-current")
    ).toBeNull();
  });
});

/**
 * O distintivo de novidades na vaga da Ouvidoria (issue #487, PRD #470, RN-69).
 *
 * O contador é uma armadilha de teste vácuo: o número "3" existe em qualquer
 * lugar de uma tela cheia, e uma consulta no `screen` inteiro passaria pela
 * porta errada. Por isso toda pergunta aqui começa no LINK da Ouvidoria e
 * desce dele para dentro.
 */
describe("BottomNav com o contador de novidades", () => {
  function itemDaOuvidoria(): HTMLElement {
    const barra = screen.getByRole("navigation", { name: "Navegação principal" });
    return within(barra)
      .getAllByRole("link")
      .find((link) => link.textContent?.includes("Ouvidoria"))!;
  }

  it("o item Ouvidoria exibe o total de casos com novidade", () => {
    sessao.participante = participante({ perfil_ouvidoria: "ouvidor" });

    render(<BottomNav novidadesOuvidoria={{ estado: "ok", total: 3 }} />);

    const distintivo = within(itemDaOuvidoria()).getByRole("status");
    expect(distintivo.textContent).toBe("3");
    expect(distintivo.getAttribute("aria-label")).toBe("3 novidades na Ouvidoria");
  });

  it("sem novidade nenhuma, o item fica sem distintivo", () => {
    sessao.participante = participante({ perfil_ouvidoria: "ouvidor" });

    render(<BottomNav novidadesOuvidoria={{ estado: "ok", total: 0 }} />);

    expect(within(itemDaOuvidoria()).queryByRole("status")).toBeNull();
  });

  it("contagem que não carregou não vira zero: o distintivo fica, sem número", () => {
    sessao.participante = participante({ perfil_ouvidoria: "ouvidor" });

    render(<BottomNav novidadesOuvidoria={{ estado: "indisponivel" }} />);

    const distintivo = within(itemDaOuvidoria()).getByRole("status");
    expect(distintivo.textContent).not.toBe("0");
    expect(distintivo.getAttribute("aria-label")).toContain(
      "Não foi possível contar"
    );
  });

  it("o distintivo não some do item ativo", () => {
    sessao.participante = participante({ perfil_ouvidoria: "ouvidor" });
    rota.atual = "/ouvidoria";

    render(<BottomNav novidadesOuvidoria={{ estado: "ok", total: 2 }} />);

    expect(within(itemDaOuvidoria()).getByRole("status").textContent).toBe("2");
  });

  it("nenhum outro item da barra ganha distintivo", () => {
    sessao.participante = participante({ perfil_ouvidoria: "ouvidor" });

    render(<BottomNav novidadesOuvidoria={{ estado: "ok", total: 3 }} />);

    const barra = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(within(barra).getAllByRole("status")).toHaveLength(1);
  });
});

/**
 * A barra inferior do design system (issue #2403, PRD #2342, PLATAFORMA.md
 * 3.3), atrás da chave do visual novo.
 *
 * Com a chave ligada, a barra tem sempre quatro destinos do cargo e o "Menu",
 * que abre o menu completo (a gaveta). Sem a chave, a barra é a de hoje: os
 * testes de cima rodam sem a variável e são o retrato dela.
 */
describe("BottomNav com o visual novo", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function ligarVisualNovo() {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  }

  function barra(): HTMLElement {
    return screen.getByRole("navigation", { name: "Navegação principal" });
  }

  it("o facilitador tem Início, Reuniões, Pendências e Perfil, e o Menu", () => {
    ligarVisualNovo();
    sessao.participante = participante();

    render(<BottomNav />);

    expect(rotulos()).toEqual(["Início", "Reuniões", "Pendências", "Perfil"]);
    expect(within(barra()).getByRole("button", { name: "Menu" })).toBeTruthy();
  });
});
