/**
 * @vitest-environment jsdom
 */

/**
 * A seção da faixa do topo e dos cartões de número na vitrine (issue #2402,
 * PRD #2342, ADR 0118): um módulo de exemplo com abas. Os cartões são do
 * módulo, não da aba: ao trocar de aba, os mesmos quatro cartões continuam no
 * mesmo lugar, com 104 px, e só o conteúdo abaixo das abas muda. Fica fora do
 * `page.test.tsx`, que as outras fatias de componentes também editam.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import VitrineDosComponentes from "./page";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

function secaoDaFaixa(): HTMLElement {
  return screen.getByRole("region", { name: /faixa do topo/i });
}

describe("a seção da faixa do topo na vitrine", () => {
  it("mostra a faixa sob o visual do hospital, com uma frase do propósito", () => {
    render(<VitrineDosComponentes />);

    const secao = secaoDaFaixa();
    expect(secao.closest('[data-visual="hsm"]')).not.toBeNull();
    const faixa = secao.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(faixa).not.toBeNull();
    const frases = within(faixa).queryAllByText(/^(Cuidar bem\.|Agir certo\.|Crescer juntos\.)$/);
    expect(frases).toHaveLength(1);
  });

  it("mantém os mesmos cartões, com 104 px e no mesmo lugar, ao trocar de aba", () => {
    render(<VitrineDosComponentes />);

    const secao = secaoDaFaixa();
    const antes = Array.from(secao.querySelectorAll<HTMLElement>("[data-cartao-de-numero]"));
    expect(antes).toHaveLength(4);
    const painelAntes = within(secao).getByRole("tabpanel").textContent;

    const abas = within(secao).getAllByRole("tab");
    const outra = abas.find((aba) => aba.getAttribute("aria-selected") !== "true") as HTMLElement;
    fireEvent.click(outra);

    expect(outra.getAttribute("aria-selected")).toBe("true");
    expect(within(secao).getByRole("tabpanel").textContent).not.toBe(painelAntes);
    const depois = Array.from(secao.querySelectorAll<HTMLElement>("[data-cartao-de-numero]"));
    expect(depois).toHaveLength(4);
    depois.forEach((cartao, i) => {
      // O mesmo nó: o React não desmontou nem trocou o cartão de lugar.
      expect(cartao).toBe(antes[i]);
      expect(cartao.style.height).toBe("104px");
    });
  });
});
