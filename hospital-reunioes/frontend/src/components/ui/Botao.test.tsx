/**
 * @vitest-environment jsdom
 */

/**
 * O botão do design system (issue #2391, PRD #2342, ADR 0118).
 *
 * A referência é o `componentes.html` do pacote do diretor e a seção 4.1 do
 * `docs/design-system/PLATAFORMA.md`: quatro variantes (cheio, contorno,
 * texto, destrutivo), seis estados em cada uma (padrão, ponteiro em cima,
 * foco, pressionado, desabilitado, carregando) e três alturas (40 px, 32 px na
 * linha, 48 px no celular). O jsdom não aplica o Tailwind: o teste confere a
 * classe que pinta cada estado com o token que o pacote manda usar.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Botao } from "./Botao";

afterEach(() => {
  cleanup();
});

function classes(el: HTMLElement): string[] {
  return el.className.split(/\s+/).filter(Boolean);
}

describe("o botão do design system", () => {
  it("cheio, no padrão, é um botão de verdade com o fundo da ação e o texto sobre cor", () => {
    render(<Botao>Fechar caso</Botao>);
    const botao = screen.getByRole("button", { name: "Fechar caso" });

    expect(botao.tagName).toBe("BUTTON");
    expect(botao.getAttribute("type")).toBe("button");
    expect(classes(botao)).toEqual(
      expect.arrayContaining([
        "bg-[var(--cor-acao)]",
        "border-[color:var(--cor-acao)]",
        "text-[color:var(--cor-texto-sobre-cor)]",
        "h-[var(--altura-botao)]",
        "rounded-[var(--raio)]",
        "[font:var(--texto-botao)]",
      ]),
    );
  });
});
