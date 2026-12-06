/**
 * @vitest-environment jsdom
 */

/**
 * A faixa dos números do Painel no design system (issue #2411, `PLATAFORMA.md`
 * 4.16): com a chave ligada, cada número vira um cartão de número, quatro por
 * linha no computador e dois no celular, sem a moldura única de hoje.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FaixaDosNumeros, NumeroDaFaixa } from "./FaixaDosNumeros";

function faixa() {
  return render(
    <FaixaDosNumeros>
      <NumeroDaFaixa titulo="Nota média de entrada" dica="A nota da semana.">
        7,5
      </NumeroDaFaixa>
      <NumeroDaFaixa titulo="Contas concluídas" dica="Quantas contas fecharam.">
        12
      </NumeroDaFaixa>
    </FaixaDosNumeros>,
  );
}

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1"));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("a faixa dos números no visual novo (issue #2411)", () => {
  it("cada número é um cartão de número, com o nome e a dica de hoje", () => {
    faixa();

    const regiao = screen.getByRole("region", { name: "Números da semana" });
    const cartoes = [...regiao.querySelectorAll("[data-cartao-de-numero]")];
    expect(cartoes.map((c) => c.getAttribute("aria-labelledby") && c.textContent)).toEqual([
      "Nota média de entrada7,5",
      "Contas concluídas12",
    ]);
    expect(screen.getByRole("group", { name: "Contas concluídas" })).toBeTruthy();
    expect(regiao.className).toContain("lg:grid-cols-4");
    expect(regiao.outerHTML).not.toMatch(/shadow-premium|rounded-2xl/);
  });

  it("com a chave desligada, fica a moldura única de hoje", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    faixa();

    const regiao = screen.getByRole("region", { name: "Números da semana" });
    expect(regiao.querySelector("[data-cartao-de-numero]")).toBeNull();
    expect(regiao.className).toContain("shadow-premium");
  });
});
