/**
 * @vitest-environment jsdom
 */

/**
 * A gravidade em letra (issue #2392, PRD #2342, ADR 0118, `PLATAFORMA.md`
 * 4.4): a faixa do NSP, de A a E, num quadrado de 24 px com raio de 8 px, na
 * escala de gravidade do núcleo. O teste lê a letra pelo `data-letra` e a cor
 * pelo token, nunca por classe de cor.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Gravidade } from "./Gravidade";

afterEach(() => {
  cleanup();
});

describe("a gravidade em letra", () => {
  it("é um quadrado de 24 px com raio de 8 px e a letra centralizada", () => {
    render(<Gravidade letra="C" />);
    const quadrado = screen.getByRole("img", { name: "Gravidade C" });

    expect(quadrado.textContent).toBe("C");
    expect(quadrado.style.width).toBe("var(--altura-etiqueta)");
    expect(quadrado.style.height).toBe("var(--altura-etiqueta)");
    expect(quadrado.style.borderRadius).toBe("var(--raio-pequeno)");
    expect(quadrado.style.justifyContent).toBe("center");
  });

  it("pinta cada letra pela escala de gravidade, com o C no laranja do alerta", () => {
    const esperado = [
      { letra: "A", fundo: "--cor-gravidade-5-fundo", texto: "--cor-gravidade-5-texto" },
      { letra: "B", fundo: "--cor-gravidade-4-fundo", texto: "--cor-gravidade-4-texto" },
      { letra: "C", fundo: "--cor-alerta-solido", texto: "--cor-alerta-sobre-solido" },
      { letra: "D", fundo: "--cor-gravidade-2-fundo", texto: "--cor-gravidade-2-texto" },
      { letra: "E", fundo: "--cor-gravidade-1-fundo", texto: "--cor-gravidade-1-texto" },
    ] as const;

    for (const { letra, fundo, texto } of esperado) {
      render(<Gravidade letra={letra} />);
      const quadrado = screen.getByRole("img", { name: `Gravidade ${letra}` });
      expect(quadrado.dataset.letra).toBe(letra);
      expect(quadrado.style.background).toBe(`var(${fundo})`);
      expect(quadrado.style.color).toBe(`var(${texto})`);
    }
  });
});
