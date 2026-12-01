/**
 * @vitest-environment jsdom
 */

/**
 * A etiqueta (issue #2392, PRD #2342, ADR 0118, `PLATAFORMA.md` 4.4): tipo,
 * papel, frequência ou classificação, em 24 px, raio de 8 px, caixa alta e no
 * tom claro da família (fundo 100, texto 800). O teste lê o tom pelo
 * `data-tom` e a cor pelo token de papel, nunca por classe de cor.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Etiqueta } from "./Etiqueta";

afterEach(() => {
  cleanup();
});

function etiqueta(texto: string): HTMLElement {
  return screen.getByText(texto).closest("[data-tom]") as HTMLElement;
}

describe("a etiqueta", () => {
  it("tem 24 px de altura, raio de 8 px e o texto em caixa alta, na largura do texto", () => {
    render(<Etiqueta>Reclamação</Etiqueta>);
    const elemento = etiqueta("Reclamação");

    expect(elemento.style.height).toBe("var(--altura-etiqueta)");
    expect(elemento.style.borderRadius).toBe("var(--raio-pequeno)");
    expect(elemento.style.font).toBe("var(--texto-rotulo)");
    expect(elemento.style.textTransform).toBe("uppercase");
    expect(elemento.style.width).toBe("");
  });

  it("nasce neutra, no cinza claro com texto escuro", () => {
    render(<Etiqueta>Semanal</Etiqueta>);
    const elemento = etiqueta("Semanal");

    expect(elemento.dataset.tom).toBe("neutro");
    expect(elemento.style.background).toBe("var(--cinza-100)");
    expect(elemento.style.color).toBe("var(--cinza-800)");
  });

  it("usa o tom claro do estado na classificação, nunca o sólido", () => {
    render(<Etiqueta tom="critico">Alta</Etiqueta>);
    const elemento = etiqueta("Alta");

    expect(elemento.dataset.tom).toBe("critico");
    expect(elemento.style.background).toBe("var(--cor-critico-fundo)");
    expect(elemento.style.color).toBe("var(--cor-critico-texto)");
  });

  it("usa o tom suave da família de expressão no módulo", () => {
    render(<Etiqueta tom="turquesa">Reunião</Etiqueta>);
    const elemento = etiqueta("Reunião");

    expect(elemento.dataset.tom).toBe("turquesa");
    expect(elemento.style.background).toBe("var(--cor-turquesa-suave)");
    expect(elemento.style.color).toBe("var(--cor-turquesa-texto)");
  });
});
