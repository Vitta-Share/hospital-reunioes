/**
 * @vitest-environment jsdom
 */

/**
 * A faixa do topo (issue #2402, PRD #2342, `PLATAFORMA.md` 3.4 e 5.7): azul,
 * sem foto, com o título, a frase de situação e a frase do propósito em
 * dourado. A frase é a do módulo (`NUCLEO.md` 7.1), uma por tela; quem usa a
 * faixa passa o módulo, não a frase.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { FaixaDoTopo } from "./FaixaDoTopo";

afterEach(() => {
  cleanup();
});

const FRASES = ["Cuidar bem.", "Agir certo.", "Crescer juntos."];

function faixa(): HTMLElement {
  return document.querySelector("[data-faixa-do-topo]") as HTMLElement;
}

/** Os elementos da faixa cujo texto é uma das três frases do propósito. */
function frasesNaFaixa(): HTMLElement[] {
  return Array.from(faixa().querySelectorAll<HTMLElement>("*")).filter((el) =>
    FRASES.includes(el.textContent ?? ""),
  ).filter((el) => !FRASES.includes(el.parentElement?.textContent ?? ""));
}

describe("a faixa do topo", () => {
  it("abre em azul-escuro, sem foto, com o título e a frase de situação", () => {
    render(
      <FaixaDoTopo
        modulo="ouvidoria"
        titulo="Ouvidoria"
        situacao="4 pendências; a mais antiga venceu há 2 dias."
      />,
    );

    expect(faixa().style.background).toBe("var(--degrade-marca)");
    expect(faixa().querySelector("img")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Ouvidoria" })).not.toBeNull();
    expect(screen.getByText("4 pendências; a mais antiga venceu há 2 dias.")).not.toBeNull();
  });

  it.each([
    ["ouvidoria", "Cuidar bem."],
    ["seguranca-do-paciente", "Cuidar bem."],
    ["comite-de-conduta", "Agir certo."],
    ["contas-medicas", "Agir certo."],
    ["reunioes", "Crescer juntos."],
    ["inicio", "Crescer juntos."],
  ] as const)("no módulo %s mostra só a frase %s, em dourado", (modulo, frase) => {
    render(<FaixaDoTopo modulo={modulo} titulo="Título" situacao="Tudo em dia." />);

    const frases = frasesNaFaixa();
    expect(frases).toHaveLength(1);
    expect(frases[0].textContent).toBe(frase);
    expect(frases[0].style.color).toBe("var(--cor-dourado-vivo)");
  });
});
