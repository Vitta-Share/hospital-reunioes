/**
 * @vitest-environment jsdom
 */

/**
 * Setores, Cargos e Tipos de Reunião no design system (issue #2415).
 *
 * As três telas são a mesma `TaxonomyPage`. Com a chave do visual novo
 * ligada, abrem com a faixa do topo e a tabela do design system: um selo
 * cinza por linha (a taxonomia não tem prazo) e o botão de contorno. Com a
 * chave desligada, ficam como hoje.
 */

import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Building2 } from "lucide-react";

import { ToastProvider } from "@/components/ui/Toast";

import { TaxonomyPage } from "./TaxonomyPage";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ token: "token-de-teste", loading: false }),
}));

const SETORES = [
  { id: "s1", nome: "Imagem", ativo: true, updated_at: "2026-11-30T10:00:00Z" },
  { id: "s2", nome: "Faturamento", ativo: false, updated_at: "2026-11-29T10:00:00Z" },
];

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
    vi.fn(async () => new Response(JSON.stringify({ data: SETORES, total: 2, page: 1, limit: 50 }), { status: 200 })),
  );
  await act(async () => {
    render(
      <ToastProvider>
        <TaxonomyPage
          title="Setores"
          subtitle="Taxonomia de setores organizacionais"
          endpoint="/api/admin/setores"
          itemNoun="setor"
          itemNounArticle="o"
          icon={Building2}
        />
      </ToastProvider>,
    );
  });
  await screen.findByText("Imagem");
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("com a chave do visual novo ligada", () => {
  it("cada linha tem um selo cinza com a situação e o botão Editar de contorno", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrir();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Setores");
    const linhas = [...document.querySelectorAll("tbody tr")] as HTMLElement[];
    expect(linhas.map((l) => [l.querySelector("[data-nivel]")?.textContent, l.querySelector("[data-nivel]")?.getAttribute("data-nivel")])).toEqual([
      ["Ativo", "0"],
      ["Arquivado", "0"],
    ]);
    expect(within(linhas[0]).getByRole("button", { name: "Editar" }).getAttribute("data-variante")).toBe("contorno");
    expect(within(linhas[0]).getByTitle("Arquivar")).toBeTruthy();
    expect(within(linhas[1]).getByTitle("Reativar")).toBeTruthy();
  });
});

describe("com a chave do visual novo desligada", () => {
  it("a tela é a de hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(1440);
    await abrir();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Setores");
    expect(screen.getByText("Taxonomia de setores organizacionais")).toBeTruthy();
    expect(document.querySelector("[data-nivel]")).toBeNull();
    expect(document.querySelector("[data-faixa-do-topo]")).toBeNull();
  });
});
