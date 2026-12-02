/**
 * @vitest-environment jsdom
 */

/**
 * O cartão de número (issue #2402, PRD #2342, `PLATAFORMA.md` 4.16): todos
 * com a mesma altura, 104 px, com o rótulo reservando duas linhas. O rótulo
 * curto e o comprido dão o mesmo cartão, então o topo do módulo não pula.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CartaoDeNumero } from "./CartaoDeNumero";

afterEach(() => {
  cleanup();
});

function cartao(rotulo: string): HTMLElement {
  return screen.getByText(rotulo).closest("[data-cartao-de-numero]") as HTMLElement;
}

describe("o cartão de número", () => {
  it("tem 104 px de altura com o rótulo curto e com o comprido", () => {
    render(
      <>
        <CartaoDeNumero rotulo="Vencidos" valor="3" />
        <CartaoDeNumero rotulo="No prazo nos últimos noventa dias, contando as reabertas" valor="87%" />
      </>,
    );

    for (const rotulo of ["Vencidos", "No prazo nos últimos noventa dias, contando as reabertas"]) {
      const elemento = cartao(rotulo);
      expect(elemento.style.height).toBe("104px");
      expect(elemento.style.boxSizing).toBe("border-box");
    }
  });

  it("reserva duas linhas para o rótulo e corta o que passar delas", () => {
    render(<CartaoDeNumero rotulo="Vencidos" valor="3" />);

    const rotulo = screen.getByText("Vencidos");
    expect(rotulo.style.height).toBe("32px");
    expect(rotulo.style.overflow).toBe("hidden");
    expect(rotulo.style.webkitLineClamp).toBe("2");
  });

  // Revisão do PR #2443: no celular o cartão tem 144 px; com o recheio do
  // computador (20 + 16 + 40 + 20) sobram 48 px e o "100%" passa por baixo do
  // ícone. Abaixo de 768 px o recheio encolhe (padding 12, gap 8, ícone 32)
  // e sobram 80 px para o rótulo e o número. O jsdom não avalia media query,
  // então o teste confere as classes que a carregam e que o estilo em linha
  // não as sobrepõe.
  it("encolhe o recheio abaixo de 768 px para o número caber ao lado do ícone", () => {
    render(<CartaoDeNumero rotulo="Respondidas no prazo" valor="100%" icone={<svg />} />);

    const elemento = cartao("Respondidas no prazo");
    const classes = elemento.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["max-md:p-(--espaco-3)", "max-md:gap-(--espaco-2)"]));
    expect(elemento.style.padding).toBe("");
    expect(elemento.style.gap).toBe("");

    const icone = elemento.querySelector("[aria-hidden]") as HTMLElement;
    expect(icone.className.split(/\s+/)).toContain("max-md:size-(--espaco-7)");
    expect(icone.style.width).toBe("");
    expect(icone.style.height).toBe("");
  });

  it("mostra o número com algarismos de mesma largura", () => {
    render(<CartaoDeNumero rotulo="Vencem hoje" valor="12" />);

    const valor = screen.getByText("12");
    expect(valor.style.font).toBe("var(--texto-numero)");
    expect(valor.style.fontVariantNumeric).toBe("tabular-nums");
  });
});
