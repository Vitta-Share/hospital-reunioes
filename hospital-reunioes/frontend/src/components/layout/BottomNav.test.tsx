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

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

  it("quem tem Reuniões tem Início, Pendências, Calendário e Reuniões, e o Menu", () => {
    ligarVisualNovo();
    sessao.participante = participante();

    render(<BottomNav />);

    expect(rotulos()).toEqual(["Início", "Pendências", "Calendário", "Reuniões"]);
    expect(within(barra()).getByRole("link", { name: "Reuniões" }).getAttribute("href")).toBe("/reunioes");
    expect(within(barra()).getByRole("button", { name: "Menu" })).toBeTruthy();
  });

  // Os quatro mais usados de cada cargo (PLATAFORMA.md 3.3), como nas capturas
  // da referência (issue #2462); o resto fica no Menu. O Perfil deixou de ser
  // destino: a pessoa está no cartão do pé do menu.
  it.each<[string, Partial<CurrentParticipante> | null, string[]]>([
    ["o facilitador", {}, ["Início", "Pendências", "Calendário", "Reuniões"]],
    ["o super admin", { access_profile: "super_admin" }, ["Início", "Pendências", "Calendário", "Reuniões"]],
    ["o Perfil da Ouvidoria", { perfil_ouvidoria: "ouvidor" }, ["Início", "Pendências", "Calendário", "Reuniões"]],
    ["o responsável do setor", { papel_ouvidoria: "responsavel" }, ["Início", "Pendências", "Calendário", "Reuniões"]],
    ["a secretária", { access_profile: "secretaria" }, ["Início", "Nova reunião", "Calendário", "Ouvidoria"]],
    [
      "a secretária da Ouvidoria",
      { access_profile: "secretaria", perfil_ouvidoria: "ouvidor" },
      ["Início", "Nova reunião", "Calendário", "Ouvidoria"],
    ],
    ["quem só tem POPs", { access_profile: null, perfil_pop: "coordenador" }, ["Início", "POPs", "Biblioteca"]],
    [
      "quem só tem POPs e a Ouvidoria",
      { access_profile: null, perfil_pop: "coordenador", perfil_ouvidoria: "ouvidor" },
      ["Início", "POPs", "Ouvidoria", "Biblioteca"],
    ],
    [
      "a faturista",
      { access_profile: null, perfil_pop: "coordenador", perfil_contas_medicas: "faturista" },
      ["Início", "POPs", "Contas", "Biblioteca"],
    ],
    ["a sessão ainda sem participante", null, ["Início", "Pendências", "Calendário", "Reuniões"]],
  ])("%s tem os destinos do cargo, sem o Perfil, e o Menu", (_quem, perfil, esperado) => {
    ligarVisualNovo();
    sessao.participante = perfil === null ? null : participante(perfil);

    render(<BottomNav />);

    expect(rotulos()).toEqual(esperado);
    const botoes = within(barra()).getAllByRole("button");
    expect(botoes.map((b) => b.textContent?.trim())).toEqual(["Menu"]);
  });

  it("a secretária vê o Início dela, que leva à tela da secretária", () => {
    ligarVisualNovo();
    sessao.participante = participante({ access_profile: "secretaria" });
    rota.atual = "/secretaria/nova";

    render(<BottomNav />);

    const inicio = within(barra()).getByRole("link", { name: "Início" });
    expect(inicio.getAttribute("href")).toBe("/secretaria");
    // Só um item acende: Nova reunião, que é a rota exata.
    expect(inicio.getAttribute("aria-current")).toBeNull();
    expect(
      within(barra()).getByRole("link", { name: "Nova reunião" }).getAttribute("aria-current")
    ).toBe("page");
  });

  it("quem só tem POPs, na Biblioteca, vê só a Biblioteca acesa, não os POPs", () => {
    ligarVisualNovo();
    sessao.participante = participante({ access_profile: null, perfil_pop: "coordenador" });
    rota.atual = "/pops/biblioteca";

    render(<BottomNav />);

    const biblioteca = within(barra()).getByRole("link", { name: "Biblioteca" });
    expect(biblioteca.getAttribute("href")).toBe("/pops/biblioteca");
    expect(biblioteca.getAttribute("aria-current")).toBe("page");
    expect(
      within(barra()).getByRole("link", { name: "POPs" }).getAttribute("aria-current")
    ).toBeNull();
  });

  it("o Menu abre o menu completo", () => {
    ligarVisualNovo();
    sessao.participante = participante();
    const abrirMenu = vi.fn();

    render(<BottomNav onAbrirMenu={abrirMenu} />);
    fireEvent.click(within(barra()).getByRole("button", { name: "Menu" }));

    expect(abrirMenu).toHaveBeenCalledTimes(1);
  });

  it("o item ativo segue a regra do menu lateral: a área inteira acende", () => {
    ligarVisualNovo();
    sessao.participante = participante();
    rota.atual = "/pendencias/kanban";

    render(<BottomNav />);

    const ativos = within(barra())
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(ativos.map((link) => link.textContent?.trim())).toEqual(["Pendências"]);
  });

  /**
   * Alvo de toque de 44 px ou mais (PLATAFORMA.md). O jsdom não mede layout,
   * então a prova lê a altura e a largura mínimas que o alvo declara, na
   * escala do Tailwind (cada passo vale 4 px), e confere a conta contra 44.
   */
  it("todo alvo da barra tem 44 px ou mais de altura e de largura", () => {
    ligarVisualNovo();
    sessao.participante = participante({ perfil_ouvidoria: "ouvidor" });

    render(<BottomNav />);

    const alvos = [
      ...within(barra()).getAllByRole("link"),
      ...within(barra()).getAllByRole("button"),
    ];
    expect(alvos).toHaveLength(5);
    for (const alvo of alvos) {
      const nome = alvo.textContent?.trim();
      expect({ nome, altura: pxMinimo(alvo, "h") }).toEqual({
        nome,
        altura: expect.toSatisfy((px: number) => px >= 44),
      });
      expect({ nome, largura: pxMinimo(alvo, "w") }).toEqual({
        nome,
        largura: expect.toSatisfy((px: number) => px >= 44),
      });
    }
  });

  it("com a chave desligada, a barra é a de hoje: sem Menu e com o Admin na vaga", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    sessao.participante = participante({ access_profile: "super_admin" });

    render(<BottomNav onAbrirMenu={() => {}} />);

    expect(rotulos()).toEqual(["Início", "Reuniões", "Pendências", "Perfil", "Admin"]);
    expect(within(barra()).queryByRole("button")).toBeNull();
  });
});

/** A medida mínima em px que o elemento declara (`min-h-11` vale 44 px). */
function pxMinimo(elemento: HTMLElement, eixo: "h" | "w"): number {
  const classe = elemento.className
    .split(/\s+/)
    .find((c) => c.startsWith(`min-${eixo}-`));
  const passos = classe ? Number(classe.slice(`min-${eixo}-`.length)) : NaN;
  return Number.isFinite(passos) ? passos * 4 : 0;
}
