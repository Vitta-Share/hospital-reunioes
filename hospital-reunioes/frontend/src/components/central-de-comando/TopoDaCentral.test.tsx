/**
 * @vitest-environment jsdom
 */

/**
 * A Central de Comando igual à referência (issue #2414, PRD #2342, ADR 0118).
 *
 * Com a chave ligada, o layout da Central põe o topo do módulo acima de
 * toda tela: a faixa ("Administração · Central de Comando", o título da aba,
 * a frase com os números do período, o propósito), os quatro cartões e as
 * abas Visão geral, Objetivos, Google e Instagram. Os números saem de uma
 * leitura só da Visão Geral, que o layout guarda entre as abas. Cada tela
 * perde o próprio cabeçalho e ganha a pílula do período na barra de frescor.
 *
 * O teste afirma estrutura e texto, nunca a classe de cor.
 */

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const endereco = vi.hoisted(() => ({ caminho: "/admin/central-de-comando/visao-geral", busca: "" }));

vi.mock("next/navigation", () => ({
  usePathname: () => endereco.caminho,
  useSearchParams: () => new URLSearchParams(endereco.busca),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  notFound: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({
  getAuthToken: async () => "token-de-teste",
  useAuth: () => ({ token: "token-de-teste", userId: "auth-1", userEmail: "p1@hsm", loading: false }),
}));

import { Objetivos } from "./Objetivos";
import { TopoDaCentral } from "./TopoDaCentral";
import { VisaoGeral, type VisaoGeralPayload } from "./VisaoGeral";

const FRESCOR = { atualizado_em: new Date().toISOString(), atualizacao_falhou: false, motivo: null };

const VISAO_GERAL: VisaoGeralPayload = {
  periodo: {
    chave: "28d",
    dias: 28,
    atual: { inicio: "2026-11-13", fim: "2026-12-10" },
    anterior: { inicio: "2026-10-16", fim: "2026-11-12" },
  },
  visitantes: { estado: "ok", atual: 12345, anterior: 10000, variacao: 0.2345, contexto: { area: null, origem: null, dispositivo: null } },
  instagram: {
    estado: "ok",
    seguidores: { total: 18420, crescimento: 312 },
    alcance: { atual: 40000, variacao: 0.1 },
    visualizacoes: { atual: 90000, variacao: 0.05 },
    interacoes: { atual: 7820, variacao: -0.02 },
  },
  objetivos: { em_foco: [] },
  contatos: 6786,
  nota_no_google: { medida: true, nota: 4.6, escala: 5, lida_em: "2026-12-08T09:00:00+00:00" },
  frescor: FRESCOR,
};

let pedidos: string[] = [];

function servidor() {
  pedidos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      pedidos.push(url);
      const corpo = url.includes("/objetivos")
        ? { objetivos: [{ id: "site-visitantes", nome: "Atrair mais visitantes pro site", descricao: "x", em_construcao: false, numero: null }], frescor: FRESCOR }
        : VISAO_GERAL;
      return { ok: true, status: 200, json: async () => corpo } as unknown as Response;
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  servidor();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  endereco.caminho = "/admin/central-de-comando/visao-geral";
  endereco.busca = "";
});

function faixa(): HTMLElement {
  const achada = document.querySelector("[data-faixa-do-topo]");
  expect(achada).not.toBeNull();
  return achada as HTMLElement;
}

describe("o topo da Central de Comando", () => {
  it("abre com a faixa, a frase com os números, os quatro cartões e as quatro abas", async () => {
    render(<TopoDaCentral />);

    await waitFor(() =>
      expect(
        within(faixa()).getByText(
          "Nos últimos 28 dias o Site teve 12.345 visitantes e gerou 6.786 contatos. O Instagram ganhou 312 seguidores.",
        ),
      ).toBeTruthy(),
    );
    expect(faixa().querySelector("[data-sobre]")?.textContent).toBe("Administração · Central de Comando");
    expect(within(faixa()).getByRole("heading", { level: 1 }).textContent).toBe("Central de Comando");
    expect(within(faixa()).getByText("Crescer juntos.")).toBeTruthy();

    const cartoes = [...document.querySelectorAll("[data-cartao-de-numero]")];
    expect(cartoes.map((c) => c.textContent)).toEqual([
      "Visitantes 12.345",
      "Contatos gerados 6.786",
      "Seguidores 18.420",
      "Nota no Google 4,6",
    ]);

    const abas = screen.getByRole("navigation", { name: "Telas da Central de Comando" });
    const links = within(abas).getAllByRole("link");
    expect(links.map((l) => [l.textContent, l.getAttribute("aria-current")])).toEqual([
      ["Visão geral", "page"],
      ["Objetivos5", null],
      ["Google", null],
      ["Instagram", null],
    ]);
  });

  it.each([
    ["/admin/central-de-comando/objetivos", "Objetivos", "Objetivos5"],
    ["/admin/central-de-comando/dados-do-google", "Site, pelo Google", "Google"],
    ["/admin/central-de-comando/instagram", "Instagram", "Instagram"],
    ["/admin/central-de-comando/objetivos/google-reputacao", "Melhorar a nota no Google", "Objetivos5"],
  ])("em %s o título é %s e a aba marcada é %s, com os mesmos cartões", async (caminho, titulo, aba) => {
    endereco.caminho = caminho;
    render(<TopoDaCentral />);

    expect(within(faixa()).getByRole("heading", { level: 1 }).textContent).toBe(titulo);
    const atual = screen
      .getByRole("navigation", { name: "Telas da Central de Comando" })
      .querySelector('[aria-current="page"]');
    expect(atual?.textContent).toBe(aba);
    await waitFor(() => expect(document.querySelectorAll("[data-cartao-de-numero]")).toHaveLength(4));
  });

  it("os cartões saem de uma leitura só da Visão Geral, no período do endereço", async () => {
    endereco.caminho = "/admin/central-de-comando/instagram";
    endereco.busca = "periodo=7d";
    render(<TopoDaCentral />);

    await waitFor(() => expect(pedidos).toEqual(["/api/admin/central-de-comando/visao-geral?periodo=7d"]));
    const google = screen.getByRole("link", { name: "Google" });
    expect(google.getAttribute("href")).toBe("/admin/central-de-comando/dados-do-google?periodo=7d");
  });
});

describe("as telas da Central sob o topo", () => {
  it("a Visão Geral perde o próprio título e põe a pílula do período na barra de frescor", async () => {
    render(<VisaoGeral periodo="28d" />);

    expect(await screen.findByRole("button", { name: /Atualizar agora/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getByRole("button", { name: /Período:/ }).textContent).toContain("28 dias");
    expect(screen.queryByRole("navigation", { name: "Período" })).toBeNull();
  });

  it("os Objetivos ganham a barra de frescor", async () => {
    render(<Objetivos />);

    expect(await screen.findByRole("button", { name: /Atualizar agora/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("com a chave desligada, a Visão Geral fica como hoje: o título e o seletor de período", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    render(<VisaoGeral periodo="28d" />);

    expect(await screen.findByRole("heading", { level: 1, name: "Visão Geral" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Período" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Período:/ })).toBeNull();
  });

  it("com a chave desligada, os Objetivos ficam sem a barra", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    render(<Objetivos />);

    expect(await screen.findByRole("heading", { level: 1, name: "Objetivos" })).toBeTruthy();
    await screen.findByText("Atrair mais visitantes pro site");
    expect(screen.queryByRole("button", { name: /Atualizar agora/ })).toBeNull();
  });
});
