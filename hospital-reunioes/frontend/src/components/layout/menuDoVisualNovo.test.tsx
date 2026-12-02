/**
 * @vitest-environment jsdom
 */

/**
 * O menu em seções do design system (issues #2401 e #2462, PLATAFORMA.md 3.2,
 * `menuNovo` e `rodapeNovo` do site de referência), atrás da chave do visual
 * novo (ADR 0118, decisão 10).
 *
 * Com a chave ligada: logotipo branco, Buscar com Ctrl K, as seções com
 * título, os contadores, o rodapé fixo com Notificar incidente, Manual,
 * recolher e o cartão da pessoa. Um só elemento branco (`data-menu-ativo`):
 * o item da tela, ou o grupo fechado que o guarda. Com a chave desligada, o
 * menu é o de hoje.
 */

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import type { ContadoresDoMenu } from "@/hooks/useContadoresDoMenu";
import { esquecerFilaDaBusca } from "./BuscaDoMenu";
import { Sidebar } from "./Sidebar";

const sessao = vi.hoisted(() => ({
  participante: null as CurrentParticipante | null,
}));

const rota = vi.hoisted(() => ({ atual: "/inicio", push: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => rota.atual,
  useRouter: () => ({ push: rota.push, refresh: vi.fn() }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: sessao.participante,
    loading: false,
    error: null,
  }),
  invalidateCurrentParticipante: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "tok" } } }),
      signOut: vi.fn(),
    },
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
  cargo: "Tecnologia",
  access_profile: "super_admin",
  perfil_pop: "superadmin",
  perfil_ouvidoria: "ouvidor",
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

const CONTADORES: ContadoresDoMenu = { pendencias_atrasadas: 3, rotinas: 2, pops: 0, ouvidoria: 1, nsp: 1 };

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

function menu(): HTMLElement {
  return screen.getByRole("navigation", { name: "Menu principal" });
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  telaAbaixoDoComputador(false);
  window.localStorage.clear();
  global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ itens: [] }) }) as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  sessao.participante = null;
  rota.atual = "/inicio";
  rota.push.mockReset();
  esquecerFilaDaBusca();
});

describe("As seções do menu, na ordem da referência", () => {
  it("o Super admin vê um menu só: Início, as cinco seções e, nas telas /admin, a Administração", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/admin/usuarios";

    render(<Sidebar />);

    const titulos = Array.from(document.querySelectorAll("[data-titulo-da-secao]")).map((el) => el.textContent);
    expect(titulos).toEqual(["Meu trabalho", "Reuniões e metas", "Qualidade e segurança", "Gestão", "Administração"]);
    expect(within(menu()).getByRole("link", { name: "Início" })).toBeTruthy();
    expect(brancos().map((el) => el.textContent?.trim())).toEqual(["Usuários e acessos"]);
  });

  it("o título recolhe a seção e a escolha fica guardada", () => {
    sessao.participante = SUPER_ADMIN;
    render(<Sidebar />);

    fireEvent.click(screen.getByRole("button", { name: "Meu trabalho" }));

    expect(screen.getByRole("button", { name: "Meu trabalho" }).getAttribute("aria-expanded")).toBe("false");
    expect(within(menu()).queryByRole("link", { name: /Pendências/ })).toBeNull();
    cleanup();

    render(<Sidebar />);
    expect(screen.getByRole("button", { name: "Meu trabalho" }).getAttribute("aria-expanded")).toBe("false");
  });
});

describe("Um só elemento branco no menu", () => {
  it.each([
    ["/inicio", "Início"],
    ["/pendencias/kanban", "Pendências3"],
    ["/reunioes/calendario", "Calendário"],
    ["/reunioes/7", "Reuniões"],
    ["/seguranca-do-paciente/agenda", "Núcleo"],
    ["/notificar/modulo", "Notificar incidente"],
    ["/ouvidoria/m/0481", "Ouvidoria1"],
    ["/admin/cargos", "Cadastros"],
  ])("o super admin em %s vê só %s marcado", (caminho, esperado) => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = caminho;

    render(<Sidebar contadores={CONTADORES} />);

    expect(brancos().map((el) => el.textContent?.trim())).toEqual([esperado]);
    expect(document.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
  });

  it("a Secretária em Nova Reunião vê só Nova Reunião marcada", () => {
    sessao.participante = SECRETARIA;
    rota.atual = "/secretaria/nova";

    render(<Sidebar />);

    expect(brancos().map((el) => el.textContent)).toEqual(["Nova Reunião"]);
  });

  it("o grupo fechado com a tela aberta dentro dele fica inteiro branco", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/seguranca-do-paciente/membros";
    render(<Sidebar />);

    const nsp = screen.getByRole("link", { name: "Núcleo de Segurança do Paciente" });
    expect(nsp.getAttribute("aria-expanded")).toBe("true");
    // Quem fecha a lista sem trocar de tela é a seta ao lado do grupo.
    fireEvent.click(screen.getByRole("button", { name: "Lista de Núcleo de Segurança do Paciente" }));

    expect(nsp.getAttribute("aria-expanded")).toBe("false");
    expect(brancos()).toEqual([nsp]);
    expect(screen.queryByRole("link", { name: "Núcleo" })).toBeNull();
  });

  it("o clique no grupo abre a lista e leva ao primeiro subitem (PLATAFORMA.md 3.2)", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/inicio";
    render(<Sidebar />);

    const nsp = screen.getByRole("link", { name: "Núcleo de Segurança do Paciente" });
    expect(nsp.getAttribute("href")).toBe("/seguranca-do-paciente");
    expect(nsp.getAttribute("aria-expanded")).toBe("false");

    expect(fireEvent.click(nsp)).toBe(true);
    expect(nsp.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: "Visão geral" })).toBeTruthy();
  });

  it("o menu rola sozinho até o item da tela aberta, sem rolar a página", () => {
    const rolarAPagina = vi.fn();
    Element.prototype.scrollIntoView = rolarAPagina;
    const retangulo = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this.tagName === "NAV") return { top: 0, bottom: 300 } as DOMRect;
      if (this.hasAttribute("data-menu-ativo")) return { top: 500, bottom: 532 } as DOMRect;
      return { top: 0, bottom: 0 } as DOMRect;
    });
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/admin/tecnologia";

    render(<Sidebar />);

    expect(menu().scrollTop).toBe(248);
    expect(rolarAPagina).not.toHaveBeenCalled();
    retangulo.mockRestore();
  });
});

describe("Os contadores ao lado dos itens", () => {
  it("Pendências em vermelho, os outros com o que espera a pessoa, e a frase no aria-label", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/dashboard";

    render(<Sidebar contadores={CONTADORES} />);

    const contadores = Array.from(document.querySelectorAll<HTMLElement>("[data-contador-do-menu]"));
    expect(contadores.map((c) => [c.textContent, c.getAttribute("aria-label"), c.dataset.contadorDoMenu])).toEqual([
      ["3", "3 atrasadas", "vermelho"],
      ["2", "2 esperando você", ""],
      ["1", "1 esperando você", ""],
      ["1", "1 esperando você", ""],
    ]);
    // O do NSP fica no item do grupo; zero não aparece (POPs).
    expect(
      within(screen.getByRole("link", { name: "Núcleo de Segurança do Paciente" })).getByLabelText("1 esperando você"),
    ).toBeTruthy();
  });

  it("sem resposta do servidor, nenhum contador aparece", () => {
    sessao.participante = SUPER_ADMIN;
    render(<Sidebar contadores={null} />);
    expect(document.querySelector("[data-contador-do-menu]")).toBeNull();
  });
});

describe("A busca no menu, pelo teclado", () => {
  it("Ctrl K abre a busca, o texto filtra as telas da pessoa e Enter abre a primeira", () => {
    sessao.participante = SUPER_ADMIN;
    render(<Sidebar />);

    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    const campo = screen.getByRole("searchbox", { name: "Buscar telas e pendências" });
    expect(document.activeElement).toBe(campo);

    fireEvent.change(campo, { target: { value: "pendencias" } });
    const telas = within(menu()).getAllByRole("link").map((link) => link.textContent);
    expect(telas).toEqual(["Pendências"]);

    fireEvent.keyDown(campo, { key: "Enter" });
    expect(rota.push).toHaveBeenCalledWith("/pendencias");
  });

  it("Cmd K também abre; Esc volta ao menu", () => {
    sessao.participante = SUPER_ADMIN;
    render(<Sidebar />);

    fireEvent.keyDown(document, { key: "K", metaKey: true });
    const campo = screen.getByRole("searchbox", { name: "Buscar telas e pendências" });
    fireEvent.keyDown(campo, { key: "Escape" });

    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getByRole("button", { name: /Buscar/ })).toBeTruthy();
  });

  it("os resultados só trazem telas que a pessoa abre, e sem resultado diz que não achou", () => {
    sessao.participante = SECRETARIA;
    render(<Sidebar />);

    fireEvent.click(screen.getByRole("button", { name: /Buscar/ }));
    const campo = screen.getByRole("searchbox", { name: "Buscar telas e pendências" });
    fireEvent.change(campo, { target: { value: "admin" } });

    expect(screen.getByText("Nada encontrado com esse texto.")).toBeTruthy();
    fireEvent.change(campo, { target: { value: "" } });
    const telas = within(menu()).getAllByRole("link").map((link) => link.textContent);
    expect(telas).not.toContain("Usuários e acessos");
    expect(telas).toContain("Agenda das Reuniões");
  });

  it("a busca acha os itens da fila pelo título, no grupo Na sua fila", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        itens: [{ id: "i1", titulo: "Revisar a escala de enfermagem", origem: "Reunião da Diretoria", destino: "/pendencias#i1" }],
      }),
    }) as unknown as typeof fetch;
    sessao.participante = SUPER_ADMIN;
    render(<Sidebar />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Buscar/ }));
    });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "escala" } });

    expect(screen.getByText("Na sua fila")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Revisar a escala de enfermagem/ }).getAttribute("href")).toBe("/pendencias#i1");
  });
});

describe("O rodapé fixo e o cartão da pessoa", () => {
  it("Notificar incidente, Manual, recolher, desenvolvido por VITTA, a versão e o cartão", () => {
    sessao.participante = SUPER_ADMIN;
    render(<Sidebar />);

    const rodape = document.querySelector<HTMLElement>("[data-rodape-do-menu]")!;
    expect(within(rodape).getByRole("link", { name: "Notificar incidente" }).getAttribute("href")).toBe("/notificar/modulo");
    expect(within(rodape).getByRole("link", { name: "Manual" })).toBeTruthy();
    expect(within(rodape).getByRole("button", { name: "Recolher menu" }).textContent).toBe("");
    expect(within(rodape).getByRole("img", { name: "VITTA" })).toBeTruthy();
    expect(within(rodape).getByText(/^v/)).toBeTruthy();
    expect(within(rodape).getByText("Marcos Teixeira")).toBeTruthy();
    expect(within(rodape).getByText("Tecnologia")).toBeTruthy();
    // O Notificar saiu da lista: ele mora só no rodapé.
    expect(within(menu()).queryByRole("link", { name: "Notificar incidente" })).toBeNull();
  });

  it("o cartão abre Meu perfil, Configurações e Sair", () => {
    sessao.participante = SUPER_ADMIN;
    render(<Sidebar />);

    fireEvent.click(screen.getByRole("button", { name: /Marcos Teixeira/ }));

    const conta = screen.getByRole("menu", { name: "Sua conta" });
    expect(within(conta).getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Meu perfil",
      "Configurações",
      "Sair",
    ]);
    fireEvent.click(within(conta).getByRole("menuitem", { name: "Meu perfil" }));
    expect(rota.push).toHaveBeenCalledWith("/perfil");
  });
});

describe("O logotipo branco e o menu recolhido", () => {
  it("o logotipo do menu é o arquivo branco de fundo transparente, sem filtro", () => {
    sessao.participante = SUPER_ADMIN;
    render(<Sidebar />);

    const logo = within(document.querySelector<HTMLElement>("[data-menu-topo]")!).getByRole("img", {
      name: "Hospital São Matheus",
    });
    expect(logo.getAttribute("src")).toBe("/logo-hsm-branco.png");
    expect(logo.getAttribute("style")).toBeNull();
  });

  it("recolher deixa só os ícones, com o nome na dica e o símbolo no lugar do logotipo", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/rotinas";
    const { container } = render(<Sidebar contadores={CONTADORES} />);

    fireEvent.click(screen.getByRole("button", { name: "Recolher menu" }));

    const aside = container.querySelector("aside")!;
    expect(aside.hasAttribute("data-recolhido")).toBe(true);
    expect(document.querySelector("[data-simbolo-da-marca]")).toBeTruthy();
    expect(document.querySelector('[data-menu-topo] img[src="/logo-hsm-branco.png"]')).toBeNull();
    expect(screen.getByRole("link", { name: /Rotinas/ }).getAttribute("title")).toBe("Rotinas");
    expect(document.querySelector("kbd")).toBeNull();
    expect(document.querySelector("[data-desenvolvido-por]")).toBeNull();
    expect(brancos().map((el) => el.getAttribute("title"))).toEqual(["Rotinas"]);
    expect(css).toMatch(/aside\[data-menu-lateral\]\[data-recolhido\]\s*\{[^}]*width: 76px/);
  });

  it("recolhido, a busca abre o menu antes de mostrar o campo", () => {
    window.localStorage.setItem("menu-recolhido", "1");
    sessao.participante = SUPER_ADMIN;
    const { container } = render(<Sidebar />);
    expect(container.querySelector("aside")!.hasAttribute("data-recolhido")).toBe(true);

    fireEvent.keyDown(document, { key: "k", ctrlKey: true });

    expect(container.querySelector("aside")!.hasAttribute("data-recolhido")).toBe(false);
    expect(screen.getByRole("searchbox")).toBeTruthy();
  });

  it("entre 768 e 1039 px o menu recolhe sozinho, sem o botão de recolher", () => {
    telaAbaixoDoComputador(true);
    sessao.participante = SUPER_ADMIN;
    const { container } = render(<Sidebar />);

    expect(container.querySelector("aside")!.hasAttribute("data-recolhido")).toBe(true);
    expect(screen.queryByRole("button", { name: "Recolher menu" })).toBeNull();
  });
});

describe("A gaveta do celular é o menu completo", () => {
  it("Buscar, as seções, Notificar incidente, Manual, Assistente e o cartão; sem recolher", () => {
    sessao.participante = SUPER_ADMIN;
    const abrirAssistente = vi.fn();
    render(<Sidebar variant="drawer" onAbrirAssistente={abrirAssistente} />);

    expect(screen.getByRole("button", { name: /Buscar/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Qualidade e segurança" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Notificar incidente" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Manual" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Marcos Teixeira/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Recolher menu" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Assistente" }));
    expect(abrirAssistente).toHaveBeenCalledTimes(1);
  });
});

describe("O visual do menu fica atrás da chave", () => {
  it("o branco do item ativo só vale sob o data-visual do hospital", () => {
    const regra = /:root\[data-visual="hsm"\] \[data-menu-lateral\] \[data-menu-ativo\]\s*\{([^}]*)\}/.exec(css);
    expect(regra?.[1]).toContain("background-color: var(--cor-menu-ativo)");
    const brancoForaDaChave = css
      .split("}")
      .filter((bloco) => bloco.includes("--cor-menu-ativo)") && !bloco.includes(':root[data-visual="hsm"]'));
    expect(brancoForaDaChave).toEqual([]);
  });

  it("o menu do computador fica preso à altura da tela, e quem rola é a lista dele", () => {
    const regraDoMenu = /:root\[data-visual="hsm"\] aside\[data-menu-lateral\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(regraDoMenu).toContain("position: sticky");
    expect(regraDoMenu).toContain("height: 100dvh");
    expect(css).toMatch(/:root\[data-visual="hsm"\] \[data-menu-rolagem\]\s*\{[^}]*min-height: 0/);
  });

  it("o contador de Pendências é vermelho e o título da seção é azul claro", () => {
    expect(css).toMatch(/\[data-contador-do-menu="vermelho"\]\s*\{[^}]*background: var\(--cor-critico-solido\)/);
    expect(css).toMatch(/\[data-titulo-da-secao\]\s*\{[^}]*color: var\(--azul-300\)/);
  });
});

describe("Com a chave desligada, o menu é o de hoje", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
  });

  it("sem seções nem marca de branco, com o grupo-botão e o logotipo de sempre", () => {
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/inicio";
    const { container } = render(<Sidebar contadores={CONTADORES} />);

    expect(brancos()).toEqual([]);
    expect(container.querySelector("[data-titulo-da-secao], [data-contador-do-menu], [data-item-menu]")).toBeNull();
    expect(screen.getByRole("button", { name: "Núcleo de Segurança do Paciente" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Admin" })).toBeTruthy();
    expect(container.querySelector("aside")?.className).toContain("w-64");
    expect(screen.getByRole("img", { name: "Hospital São Matheus" }).getAttribute("src")).toBe("/logo-hsm.png");
  });
});
