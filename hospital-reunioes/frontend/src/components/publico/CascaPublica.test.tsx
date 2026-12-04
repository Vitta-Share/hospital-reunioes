/**
 * @vitest-environment jsdom
 */

/**
 * A casca das telas públicas (issue #2404, PRD #2342, PLATAFORMA.md 5.6).
 *
 * Com a chave do visual novo ligada, quem abre uma tela sem login vê a
 * superfície de marca no topo: logotipo todo branco com 64 px de altura,
 * nome da tela, frase do propósito e uma linha de apoio, sem navegação. Com
 * a chave desligada, a casca devolve o `<main>` de hoje com o mesmo conteúdo
 * e nada mais.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CascaPublica, SoNoVisualDeHoje, TituloDaTela } from "./CascaPublica";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

function casca() {
  return render(
    <CascaPublica
      classeDeHoje="min-h-screen bg-bg"
      titulo="Acompanhar manifestação"
      proposito="Cuidar bem."
      apoio="Veja em que pé está a sua manifestação."
    >
      <SoNoVisualDeHoje>
        <h1>Cabeçalho de hoje</h1>
      </SoNoVisualDeHoje>
      <form aria-label="formulário da tela" />
    </CascaPublica>,
  ).container;
}

describe("a casca das telas públicas com a chave ligada", () => {
  it("abre a faixa de marca com o logotipo branco de 64 px, o nome da tela e o propósito", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    const container = casca();

    const faixa = container.querySelector("[data-faixa-de-marca]");
    expect(faixa?.className).toContain("[background:var(--degrade-marca)]");

    const logo = screen.getByAltText("Hospital São Matheus");
    expect(logo.getAttribute("data-logo")).toBe("branco");
    expect(logo.className).toContain("h-[64px]");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Acompanhar manifestação");
    expect(screen.getByText("Cuidar bem.")).toBeTruthy();
    expect(screen.getByText("Veja em que pé está a sua manifestação.")).toBeTruthy();
    expect(screen.getByRole("form", { name: "formulário da tela" })).toBeTruthy();
  });

  it("some com o cabeçalho de hoje e não tem navegação", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    const container = casca();

    expect(screen.queryByText("Cabeçalho de hoje")).toBeNull();
    expect(container.querySelector("nav")).toBeNull();
    expect(container.querySelectorAll("h1")).toHaveLength(1);
  });

  it("o título de cada passo desce a h2, para o nome da tela ser o único h1", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    render(
      <CascaPublica classeDeHoje="" titulo="Canal de Conduta" proposito="Agir certo.">
        <TituloDaTela>Antes de começar</TituloDaTela>
      </CascaPublica>,
    );

    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Canal de Conduta"]);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Antes de começar");
  });

  it("sem a chave, o título do passo continua o h1 de hoje", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    render(<TituloDaTela>Antes de começar</TituloDaTela>);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Antes de começar");
  });

  it("não deixa a tela rolar de lado no celular", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    const container = casca();

    const main = container.querySelector("main");
    expect(main?.getAttribute("data-tela-publica")).not.toBeNull();
    expect(main?.className).toContain("overflow-x-clip");
  });
});

describe("a casca igual à referência (issue #2463)", () => {
  it("a faixa mostra logotipo, título, apoio e propósito nessa ordem", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    const container = casca();

    const faixa = container.querySelector("[data-faixa-de-marca]")!;
    const ordem = [...faixa.querySelectorAll("img, h1, p")].map((el) =>
      el.tagName === "IMG" ? "logo" : el.textContent,
    );
    expect(ordem).toEqual(["logo", "Acompanhar manifestação", "Veja em que pé está a sua manifestação.", "Cuidar bem."]);
  });

  it("o logotipo é o arquivo transparente, sem filtro", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    casca();

    const logo = screen.getByAltText("Hospital São Matheus");
    expect(logo.getAttribute("src")).toBe("/logo-hsm-branco.png");
    expect(logo.className).not.toMatch(/filter|mix-blend/);
  });

  it("o cartão sobe 60 px sobre a faixa, numa coluna de até 760 px", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    const container = casca();

    const miolo = container.querySelector("[data-miolo-publico]");
    expect(miolo?.className).toContain("-mt-[60px]");
    expect(miolo?.className).toContain("max-w-[760px]");
    expect(container.querySelector("[data-faixa-de-marca] > div")?.className).toContain("max-w-[760px]");
    expect(container.querySelector("[data-faixa-de-marca] > div")?.className).toContain("pb-[88px]");
  });

  it("o rodapé diz onde fica o hospital", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    const container = casca();

    expect(container.querySelector("[data-rodape-publico]")?.textContent).toBe(
      "Hospital São Matheus, Bangu, Rio de Janeiro",
    );
  });
});

describe("a casca das telas públicas com a chave desligada", () => {
  it("devolve o main de hoje, com o cabeçalho de hoje e sem a faixa", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    const container = casca();

    expect(container.innerHTML).toBe(
      '<main class="min-h-screen bg-bg"><h1>Cabeçalho de hoje</h1><form aria-label="formulário da tela"></form></main>',
    );
  });
});
