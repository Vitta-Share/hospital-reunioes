/**
 * @vitest-environment jsdom
 */

/**
 * Responsáveis por setor igual à referência (issue #2407, PRD #2342). Com a
 * chave ligada: o topo do módulo com a aba Responsáveis marcada, o cadastro
 * numa folha aberta por "Cadastrar responsável", a tabela com o setor só na
 * primeira linha dele e a etiqueta crítica no setor sem titular vigente, e as
 * ações da linha no "⋮", com confirmação.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ResponsaveisDaOuvidoriaPage from "./page";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({ participante: { id: "p1", perfil_ouvidoria: "ouvidor" }, loading: false }),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/ouvidoria/responsaveis",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const AGORA = new Date("2026-08-25T13:00:00Z");

function pessoa(id: string, extra: Record<string, unknown>) {
  return {
    id,
    setor: "Enfermagem",
    papel: "titular",
    nome: "Carla Nogueira",
    email: `${id}@hsm.br`,
    vigencia_inicio: "2026-01-01",
    vigencia_fim: null,
    tem_login: true,
    ...extra,
  };
}

const CADASTRO = [
  pessoa("r1", {}),
  pessoa("r2", { papel: "substituto", nome: "Beatriz Souza", vigencia_fim: "2026-10-24", tem_login: false }),
  pessoa("r3", { setor: "Faturamento", papel: "substituto", nome: "Bruno Araújo" }),
];

let pedidos: { url: string; metodo: string; corpo?: string }[] = [];

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(AGORA);
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  pedidos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      pedidos.push({ url: u, metodo: init?.method ?? "GET", corpo: init?.body as string | undefined });
      const ok = (corpo: unknown) => ({ ok: true, status: 200, json: async () => corpo }) as Response;
      if (u.endsWith("/ouvidoria/responsaveis")) return ok({ responsaveis: CADASTRO });
      if (u.includes("/participantes/setores")) return ok(["Enfermagem", "Faturamento", "Recepção"]);
      if (u.includes("/nucleo")) return ok({ setor: "" });
      if (u.includes("/protocolos")) return ok({ protocolos: [] });
      return ok({});
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("com a chave ligada, Responsáveis por setor", () => {
  it("abre com a faixa, a situação dos titulares e a aba Responsáveis marcada", async () => {
    render(<ResponsaveisDaOuvidoriaPage />);
    await screen.findByText("Beatriz Souza");
    const faixa = document.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(within(faixa).getByRole("heading", { level: 1 }).textContent).toBe("Responsáveis por setor");
    // Faturamento só tem substituto, e Recepção não tem ninguém: os dois contam.
    expect(faixa.textContent).toContain("Quem responde a Ouvidoria em cada setor. 2 setores estão sem titular vigente.");
    const abas = screen.getByRole("navigation", { name: "Telas da Ouvidoria" });
    expect(within(abas).getByRole("link", { current: "page" }).getAttribute("href")).toBe("/ouvidoria/responsaveis");
  });

  /** O fetch de sempre, com a resposta do cadastro trocada. */
  function cadastroResponde(resposta: Response) {
    const deSempre = globalThis.fetch as unknown as (url: string, init?: RequestInit) => Promise<Response>;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) =>
        String(url).endsWith("/ouvidoria/responsaveis") ? resposta : deSempre(url, init)
      )
    );
  }

  it("com o cadastro vazio, a faixa conta os setores do hospital sem titular", async () => {
    cadastroResponde({ ok: true, status: 200, json: async () => ({ responsaveis: [] }) } as Response);
    render(<ResponsaveisDaOuvidoriaPage />);
    await screen.findByText(/Nenhum responsável cadastrado/);
    const faixa = document.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(faixa.textContent).toContain("3 setores estão sem titular vigente.");
    expect(faixa.textContent).not.toContain("Todos os setores têm titular.");
  });

  it("se o cadastro não carrega, a tela não afirma nada sobre titulares", async () => {
    cadastroResponde({ ok: false, status: 500, json: async () => ({}) } as Response);
    render(<ResponsaveisDaOuvidoriaPage />);
    await screen.findByText("O cadastro não pôde ser lido. Recarregue a página para tentar de novo.");
    const faixa = document.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(faixa.textContent).not.toContain("Todos os setores têm titular.");
    expect(screen.queryByText(/Nenhum responsável cadastrado/)).toBeNull();
  });

  it("a tabela tem as colunas da referência, o setor só na primeira linha e a etiqueta no setor sem titular", async () => {
    render(<ResponsaveisDaOuvidoriaPage />);
    await screen.findByText("Beatriz Souza");
    const tabela = screen.getByRole("table", { name: "Responsáveis por setor" });
    expect(within(tabela).getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Setor",
      "Responsável",
      "Papel",
      "Vigência",
      "Acesso",
      "",
    ]);
    const linhas = within(tabela).getAllByRole("row").slice(1);
    const celulas = linhas.map((tr) => Array.from(tr.querySelectorAll("td")).slice(0, 5).map((td) => td.textContent));
    expect(celulas).toEqual([
      ["Enfermagem", "Carla Nogueira", "Titular", "Sem data de fim", "Tem login"],
      ["", "Beatriz Souza", "Substituto", "até 24/10/2026", "Sem login, responde pelo link"],
      ["FaturamentoSem titular vigente", "Bruno Araújo", "Substituto", "Sem data de fim", "Tem login"],
    ]);
    const etiqueta = within(linhas[2]).getByText("Sem titular vigente");
    expect(etiqueta.closest("[data-tom]")?.getAttribute("data-tom")).toBe("critico");
  });

  it("Cadastrar responsável abre o formulário numa folha, e o cadastro feito fecha a folha", async () => {
    render(<ResponsaveisDaOuvidoriaPage />);
    await screen.findByText("Beatriz Souza");
    expect(screen.queryByLabelText("Nome")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar responsável" }));
    const folha = screen.getByRole("dialog", { name: "Cadastrar responsável" });
    fireEvent.change(within(folha).getByLabelText("Nome"), { target: { value: "Paulo Mendes" } });
    fireEvent.change(within(folha).getByLabelText("E-mail"), { target: { value: "paulo@hsm.br" } });
    fireEvent.click(within(folha).getByRole("combobox", { name: "Setor" }));
    fireEvent.click(screen.getByRole("option", { name: "Recepção" }));
    fireEvent.click(within(folha).getByRole("button", { name: "Cadastrar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const post = pedidos.find((p) => p.metodo === "POST");
    expect(JSON.parse(post?.corpo ?? "{}")).toMatchObject({ setor: "Recepção", nome: "Paulo Mendes", email: "paulo@hsm.br" });
  });

  it("e-mail sem login avisa na folha antes de salvar, e Cadastrar mesmo assim salva", async () => {
    const deSempre = globalThis.fetch as unknown as (url: string, init?: RequestInit) => Promise<Response>;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) =>
        String(url).includes("/responsaveis/pessoas")
          ? ({ ok: true, status: 200, json: async () => ({ pessoas: [{ nome: "Carla", email: "r1@hsm.br" }] }) } as Response)
          : deSempre(url, init)
      )
    );
    render(<ResponsaveisDaOuvidoriaPage />);
    await screen.findByText("Beatriz Souza");
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar responsável" }));
    const folha = screen.getByRole("dialog", { name: "Cadastrar responsável" });
    fireEvent.change(within(folha).getByLabelText("Nome"), { target: { value: "Paulo Mendes" } });
    fireEvent.change(within(folha).getByLabelText("E-mail"), { target: { value: "paulo@hsm.br" } });
    fireEvent.click(within(folha).getByRole("combobox", { name: "Setor" }));
    fireEvent.click(screen.getByRole("option", { name: "Recepção" }));
    fireEvent.click(within(folha).getByRole("button", { name: "Cadastrar" }));
    await within(folha).findByText(/Nenhum usuário do app tem este e-mail/);
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
    fireEvent.click(within(folha).getByRole("button", { name: "Cadastrar mesmo assim" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(pedidos.filter((p) => p.metodo === "POST")).toHaveLength(1);
  });

  it("o ⋮ encerra a vigência hoje depois de confirmar, e remove em vermelho", async () => {
    render(<ResponsaveisDaOuvidoriaPage />);
    await screen.findByText("Beatriz Souza");
    fireEvent.click(screen.getByRole("button", { name: "Mais opções: Carla Nogueira, Enfermagem" }));
    const itens = screen.getAllByRole("menuitem");
    expect(itens.map((i) => i.textContent)).toEqual(["Encerrar a vigência hoje", "Remover do cadastro"]);
    expect(itens[1].hasAttribute("data-destrutivo")).toBe(true);
    fireEvent.click(itens[0]);
    const confirmacao = screen.getByRole("dialog", { name: "Encerrar a vigência hoje?" });
    fireEvent.click(within(confirmacao).getByRole("button", { name: "Encerrar hoje" }));
    await waitFor(() => expect(pedidos.some((p) => p.metodo === "PUT" && p.url.endsWith("/responsaveis/r1"))).toBe(true));
  });

  it("o Núcleo de segurança fica num cartão abaixo da tabela", async () => {
    render(<ResponsaveisDaOuvidoriaPage />);
    await screen.findByText("Beatriz Souza");
    const tabela = screen.getByRole("table");
    const nucleo = document.querySelector("[data-nucleo-de-seguranca]") as HTMLElement;
    expect(tabela.compareDocumentPosition(nucleo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
