/**
 * @vitest-environment jsdom
 */

/**
 * O aviso (issue #2393, PRD #2342, ADR 0118, `PLATAFORMA.md` 4.5): faixa com
 * fundo, contorno e texto do estado, ícone à esquerda e raio de 12 px; título
 * e texto a 4 px um do outro. A cor nunca informa sozinha: todo aviso traz
 * título e ícone. O teste lê o estado pelo `data-estado` e a cor pelo token
 * de papel, nunca por classe de cor.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Aviso, type EstadoDoAviso } from "./Aviso";

afterEach(() => {
  cleanup();
});

function aviso(titulo: string): HTMLElement {
  return screen.getByText(titulo).closest("[data-estado]") as HTMLElement;
}

describe("o aviso", () => {
  it("é uma faixa com fundo, contorno e texto do estado e raio de 12 px", () => {
    render(
      <Aviso estado="critico" titulo="Prazo vencido">
        A resposta ao paciente venceu em 16/11.
      </Aviso>,
    );
    const faixa = aviso("Prazo vencido");

    expect(faixa.dataset.estado).toBe("critico");
    expect(faixa.style.background).toBe("var(--cor-critico-fundo)");
    expect(faixa.style.borderColor).toBe("var(--cor-critico-borda)");
    expect(faixa.style.color).toBe("var(--cor-critico-texto)");
    expect(faixa.style.borderRadius).toBe("var(--raio)");
  });

  it.each<[EstadoDoAviso, string]>([
    ["critico", "var(--cor-critico-fundo)"],
    ["alerta", "var(--cor-alerta-fundo)"],
    ["atencao", "var(--cor-atencao-fundo)"],
    ["sucesso", "var(--cor-sucesso-fundo)"],
    ["informacao", "var(--cor-informacao-fundo)"],
  ])("no estado %s usa o fundo claro do estado", (estado, fundo) => {
    render(<Aviso estado={estado} titulo="Título">Texto</Aviso>);

    expect(aviso("Título").style.background).toBe(fundo);
  });

  it("traz ícone à esquerda do título, para a cor nunca informar sozinha", () => {
    render(
      <Aviso estado="sucesso" titulo="Ata assinada">
        Todos os participantes assinaram.
      </Aviso>,
    );
    const faixa = aviso("Ata assinada");

    const icone = faixa.firstElementChild as Element;
    expect(icone.tagName.toLowerCase()).toBe("svg");
    expect(icone.getAttribute("aria-hidden")).toBe("true");
  });

  it("põe o título em caixa alta e o texto a 4 px dele", () => {
    render(
      <Aviso estado="atencao" titulo="Substituição ativa">
        Você responde por este cargo até 05/12.
      </Aviso>,
    );
    const titulo = screen.getByText("Substituição ativa");

    expect(titulo.style.textTransform).toBe("uppercase");
    expect(titulo.style.marginBottom).toBe("var(--espaco-1)");
    expect(screen.getByText("Você responde por este cargo até 05/12.")).not.toBeNull();
  });

  it("o erro é anunciado na hora a leitores de tela; os demais, com calma", () => {
    render(
      <>
        <Aviso estado="critico" titulo="Prazo vencido">Texto</Aviso>
        <Aviso estado="informacao" titulo="Nova versão">Texto</Aviso>
      </>,
    );

    expect(screen.getByRole("alert").textContent).toContain("Prazo vencido");
    expect(screen.getByRole("status").textContent).toContain("Nova versão");
  });

  it("sem título, mostra só a frase, com o ícone (issue #2405)", () => {
    render(<Aviso estado="informacao">Nenhuma pendência atrasada. Continue assim.</Aviso>);

    const aviso = screen.getByRole("status");
    expect(aviso.textContent).toBe("Nenhuma pendência atrasada. Continue assim.");
    expect(aviso.querySelector("svg")).not.toBeNull();
  });
});
