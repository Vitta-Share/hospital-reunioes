/**
 * @vitest-environment jsdom
 */

/**
 * O cabeçalho de grupo de uma fila (issue #2398, PRD #2342, ADR 0118,
 * `PLATAFORMA.md` 5.1). A cor é a da etapa do grupo, nunca a do prazo: quem
 * usa passa a etapa, e o teste lê a etapa pelo `data-etapa` e a cor pelo
 * token de papel no estilo.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CabecalhoDeGrupo } from "./CabecalhoDeGrupo";

afterEach(() => {
  cleanup();
});

function cabecalho(titulo: string): HTMLElement {
  return screen.getByText(titulo).closest("[data-etapa]") as HTMLElement;
}

describe("o cabeçalho de grupo", () => {
  it("pinta cada etapa com o tom claro da sua cor e o contador na cor viva", () => {
    const esperado = [
      {
        etapa: "aguarda-comecar",
        titulo: "Aguardando validação",
        fundo: "--cor-atencao-fundo",
        texto: "--cor-atencao-texto",
        contador: "--cor-atencao-solido",
      },
      {
        etapa: "em-andamento",
        titulo: "Com a área",
        fundo: "--cor-informacao-fundo",
        texto: "--cor-informacao-texto",
        contador: "--cor-informacao-solido",
      },
      {
        etapa: "pronto-para-concluir",
        titulo: "Aguardando o seu encerramento",
        fundo: "--cor-sucesso-fundo",
        texto: "--cor-sucesso-texto",
        contador: "--cor-sucesso-solido",
      },
      {
        etapa: "encerrado",
        titulo: "Encerrados",
        fundo: "--cinza-100",
        texto: "--cinza-800",
        contador: "--cinza-200",
      },
    ] as const;

    for (const { etapa, titulo, fundo, texto, contador } of esperado) {
      render(<CabecalhoDeGrupo etapa={etapa} titulo={titulo} contador={3} />);
      const elemento = cabecalho(titulo);
      expect(elemento.dataset.etapa).toBe(etapa);
      expect(elemento.style.background).toBe(`var(${fundo})`);
      expect(elemento.style.color).toBe(`var(${texto})`);
      const numero = elemento.querySelector("[data-contador]") as HTMLElement;
      expect(numero.textContent).toBe("3");
      expect(numero.style.background).toBe(`var(${contador})`);
    }
  });

  it("dá a cada etapa uma cor própria", () => {
    const etapas = ["aguarda-comecar", "em-andamento", "pronto-para-concluir", "encerrado"] as const;
    const fundos = etapas.map((etapa) => {
      render(<CabecalhoDeGrupo etapa={etapa} titulo={`Grupo ${etapa}`} contador={1} />);
      return cabecalho(`Grupo ${etapa}`).style.background;
    });

    expect(new Set(fundos).size).toBe(etapas.length);
  });

  it("deixa neutro o grupo que não é etapa, como um setor", () => {
    render(<CabecalhoDeGrupo titulo="Emergência" contador={2} />);
    const elemento = cabecalho("Emergência");

    expect(elemento.dataset.etapa).toBe("neutro");
    expect(elemento.style.background).toBe("var(--cor-superficie-rebaixada)");
    expect(elemento.style.color).toBe("var(--cor-texto)");
  });

  it("é uma barra de 40 px na largura toda, com o contador antes do título", () => {
    render(<CabecalhoDeGrupo etapa="em-andamento" titulo="Com a área" contador={4} />);
    const elemento = cabecalho("Com a área");

    expect(elemento.style.minHeight).toBe("var(--espaco-8)");
    expect(elemento.style.borderRadius).toBe("var(--raio)");
    const [primeiro] = Array.from(elemento.children) as HTMLElement[];
    expect(primeiro.dataset.contador).toBeDefined();
  });
});
