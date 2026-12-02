/**
 * @vitest-environment jsdom
 */

/**
 * Dados do Atendimento no design system (issue #2415, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, a tela abre com a faixa do topo, as
 * tabelas viram abas do design system e cada linha tem o botão de contorno;
 * no celular os filtros ficam atrás do botão "Filtros". Com a chave
 * desligada, a tela é a de hoje.
 */

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";

import { DadosAtendimentoModule } from "./DadosAtendimentoModule";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ token: "tok", loading: false }),
}));

const sessao = vi.hoisted(() => ({
  atual: {
    participante: { id: "p1", nome_completo: "Marcos Teixeira", access_profile: "super_admin" },
    loading: false,
    error: null,
  },
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => sessao.atual,
}));

function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+)px/.exec(consulta);
      const minimo = /min-width:\s*(\d+)px/.exec(consulta);
      const matches =
        (maximo ? largura <= Number(maximo[1]) : true) && (minimo ? largura >= Number(minimo[1]) : true);
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

async function abrir() {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [{ id: "r1", ativo: true, especialidade: "Cardiologia", valor: 300, ultima_atualizacao: null }],
            ultima_atualizacao: null,
          }),
          { status: 200 },
        ),
    ),
  );
  await act(async () => {
    render(
      <ToastProvider>
        <DadosAtendimentoModule />
      </ToastProvider>,
    );
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("com a chave do visual novo ligada", () => {
  it("abre com a faixa, as tabelas em abas e o botão Editar de contorno na linha", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrir();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Dados do Atendimento");
    expect(document.querySelector("[data-faixa-do-topo]")).not.toBeNull();
    const abas = screen.getAllByRole("tab").map((a) => a.textContent);
    expect(abas).toContain("Consultas particulares");
    expect(abas).toContain("Espelho da Global Health");
    const editar = await screen.findByRole("button", { name: "Editar" });
    expect(editar.getAttribute("data-variante")).toBe("contorno");
  });

  it("cada registro tem um selo cinza com a situação, no lugar da coluna Status de cor própria", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrir();

    await screen.findByRole("button", { name: "Editar" });
    const linhas = [...document.querySelectorAll("tbody tr")] as HTMLElement[];
    expect(linhas.map((l) => [...l.querySelectorAll("[data-nivel]")].map((s) => [s.textContent, s.getAttribute("data-nivel")]))).toEqual([
      [["Ativo", "0"]],
    ]);
    const titulos = [...document.querySelectorAll("thead th")].map((th) => th.textContent);
    expect(titulos).toContain("Situação");
    expect(titulos).not.toContain("Status");
  });

  it("no Espelho, cada especialidade tem um selo cinza com a situação, sem a coluna de cor própria", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrir();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              data: [
                { id: 7, nome: "Cardiologia", bloqueado: false },
                { id: 8, nome: "Ortopedia", bloqueado: true },
              ],
            }),
            { status: 200 },
          ),
      ),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("tab", { name: "Espelho da Global Health" }));
    });

    await screen.findByText("Ortopedia");
    const linhas = [...document.querySelectorAll("tbody tr")] as HTMLElement[];
    expect(linhas.map((l) => [...l.querySelectorAll("[data-nivel]")].map((s) => [s.textContent, s.getAttribute("data-nivel")]))).toEqual([
      [["Publicada", "0"]],
      [["Bloqueada", "0"]],
    ]);
    const titulos = [...document.querySelectorAll("thead th")].map((th) => th.textContent);
    expect(titulos.filter((t) => t === "Situação")).toHaveLength(1);
  });

  it("no celular, os filtros ficam atrás do botão Filtros", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    await abrir();

    expect(screen.queryByPlaceholderText("Buscar em consultas particulares...")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.getByPlaceholderText("Buscar em consultas particulares...")).toBeTruthy();
  });
});

describe("com a chave do visual novo desligada", () => {
  it("a tela é a de hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(390);
    await abrir();

    expect(document.querySelector("[data-faixa-do-topo]")).toBeNull();
    expect(screen.queryAllByRole("tab")).toEqual([]);
    expect(screen.getByPlaceholderText("Buscar em consultas particulares...")).toBeTruthy();
  });
});
