/**
 * @vitest-environment jsdom
 */

/**
 * A Esteira e os filtros da tela de contas no design system (issue #2411,
 * `PLATAFORMA.md` 4.6 e 5.1). Com a chave ligada, a Esteira vira as abas do
 * design system, com o contador de cada etapa; no celular, a busca e o filtro
 * ficam atrás do botão "Filtros", para a primeira conta aparecer logo.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Etapa } from "@/lib/contas-medicas/textos";

import { Esteira } from "./Esteira";
import { FiltrosAtrasDoBotao } from "./FiltrosAtrasDoBotao";

const CONTAGEM: Record<Etapa, number | null> = { envios: 4, fila: 2, em_analise: null, concluidas: 130, arquivadas: 7 };

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, dublado. */
function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+)px/.exec(consulta);
      return {
        matches: maximo ? largura <= Number(maximo[1]) : true,
        media: consulta,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
    }),
  );
}

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1"));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("a Esteira no visual novo (issue #2411)", () => {
  it("é a fileira de abas do design system, com o contador de cada etapa e a aberta marcada", () => {
    const aoAbrir = vi.fn();
    render(
      <Esteira
        etapas={["envios", "fila", "em_analise", "concluidas", "arquivadas"]}
        aberta="fila"
        contagem={(etapa) => CONTAGEM[etapa]}
        onAbrir={aoAbrir}
      />,
    );

    const abas = screen.getAllByRole("tab");
    expect(abas.map((aba) => aba.querySelector("[data-contador]")?.textContent ?? null)).toEqual([
      "4",
      "2",
      null,
      "130",
      "7",
    ]);
    expect(abas.filter((aba) => aba.getAttribute("aria-selected") === "true").map((aba) => aba.id)).toEqual([
      "aba-fila",
    ]);

    fireEvent.click(abas[3]);
    expect(aoAbrir).toHaveBeenCalledWith("concluidas");
  });
});

describe("os filtros no celular (issue #2411)", () => {
  it("em 390 px ficam atrás do botão Filtros, que abre e fecha", () => {
    naLargura(390);
    render(
      <FiltrosAtrasDoBotao>
        <input aria-label="Buscar contas" />
      </FiltrosAtrasDoBotao>,
    );

    const botao = screen.getByRole("button", { name: "Filtros" });
    expect(botao.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("textbox", { name: "Buscar contas" })).toBeNull();

    fireEvent.click(botao);

    expect(botao.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("textbox", { name: "Buscar contas" })).toBeTruthy();
  });

  it("no computador ficam à vista, sem o botão", () => {
    naLargura(1440);
    render(
      <FiltrosAtrasDoBotao>
        <input aria-label="Buscar contas" />
      </FiltrosAtrasDoBotao>,
    );

    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Buscar contas" })).toBeTruthy();
  });

  it("com a chave desligada ficam à vista no celular, como hoje", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(390);
    render(
      <FiltrosAtrasDoBotao>
        <input aria-label="Buscar contas" />
      </FiltrosAtrasDoBotao>,
    );

    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Buscar contas" })).toBeTruthy();
  });
});
