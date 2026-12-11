/**
 * @vitest-environment jsdom
 */

/**
 * O selo de situação (issue #2392, PRD #2342, ADR 0118, `PLATAFORMA.md` 4.3).
 *
 * Quem usa o selo passa o Nível do prazo (0 a 5) e o rótulo, nunca a cor. O
 * teste lê o nível pelo `data-nivel` e a cor pelo token de papel no estilo,
 * nunca por uma classe de cor.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { SeloDeSituacao } from "./SeloDeSituacao";

afterEach(() => {
  cleanup();
});

function selo(rotulo: string): HTMLElement {
  return screen.getByText(rotulo).closest("[data-nivel]") as HTMLElement;
}

describe("o selo de situação", () => {
  it("pinta cada nível do prazo com o sólido do estado e expõe o nível", () => {
    const esperado = [
      { nivel: 5, rotulo: "Vencido há 4 dias", fundo: "--cor-critico-solido", texto: "--cor-critico-sobre-solido" },
      { nivel: 4, rotulo: "Vence hoje", fundo: "--cor-alerta-solido", texto: "--cor-alerta-sobre-solido" },
      { nivel: 3, rotulo: "Vence em 2 dias", fundo: "--cor-atencao-solido", texto: "--cor-atencao-sobre-solido" },
      { nivel: 2, rotulo: "No prazo", fundo: "--cor-informacao-solido", texto: "--cor-informacao-sobre-solido" },
      { nivel: 1, rotulo: "Concluído", fundo: "--cor-sucesso-solido", texto: "--cor-sucesso-sobre-solido" },
    ] as const;

    for (const { nivel, rotulo, fundo, texto } of esperado) {
      render(<SeloDeSituacao nivel={nivel} rotulo={rotulo} />);
      const elemento = selo(rotulo);
      expect(elemento.dataset.nivel).toBe(String(nivel));
      expect(elemento.style.background).toBe(`var(${fundo})`);
      expect(elemento.style.color).toBe(`var(${texto})`);
    }
  });

  it("deixa o item sem prazo no cinza da tabela do nível 0", () => {
    render(<SeloDeSituacao nivel={0} rotulo="Sem prazo" />);
    const elemento = selo("Sem prazo");

    expect(elemento.dataset.nivel).toBe("0");
    expect(elemento.style.background).toBe("var(--cinza-200)");
    expect(elemento.style.color).toBe("var(--cinza-800)");
  });

  it("tem 32 px de altura, o canto do botão da linha e largura entre 96 e 152 px", () => {
    render(<SeloDeSituacao nivel={4} rotulo="Vence hoje" />);
    const elemento = selo("Vence hoje");

    expect(elemento.style.height).toBe("var(--altura-selo)");
    expect(elemento.style.borderRadius).toBe("var(--raio)");
    expect(elemento.style.minWidth).toBe("var(--largura-selo-min)");
    expect(elemento.style.maxWidth).toBe("var(--largura-selo)");
    expect(elemento.style.textTransform).toBe("uppercase");
  });

  it("corta o rótulo longo com reticências numa linha e mostra o texto inteiro no title", () => {
    const longo = "Aguardando assinatura do gestor";
    render(<SeloDeSituacao nivel={3} rotulo={longo} />);
    const elemento = selo(longo);
    const texto = screen.getByText(longo);

    expect(elemento.title).toBe(longo);
    expect(texto.style.textOverflow).toBe("ellipsis");
    expect(texto.style.overflow).toBe("hidden");
    expect(texto.style.whiteSpace).toBe("nowrap");
  });

  it("põe o texto inteiro no title também do rótulo de até 20 letras que corta pela largura", () => {
    // Em caixa alta 12 px, "AGUARDANDO O GESTOR" (19 letras) mede cerca de
    // 133 px e "AGUARDA ASSINATURA" (18) cerca de 124 px: passam dos 120 px
    // que o selo de 152 px deixa ao texto. A contagem de letras não sabe disso.
    for (const rotulo of ["Aguardando o gestor", "Aguarda assinatura"]) {
      render(<SeloDeSituacao nivel={3} rotulo={rotulo} />);

      expect(selo(rotulo).title).toBe(rotulo);
    }
  });

  it("deixa 8 px de respiro dentro, como o site de referência, para o rótulo de até 20 letras caber nos 152 px (issue #2413)", () => {
    // Com 16 px de cada lado sobravam 120 px e "AGUARDA ASSINATURA" saía com
    // reticências na conferência por foto; com 8 px sobram 136 px.
    render(<SeloDeSituacao nivel={3} rotulo="Aguarda assinatura" largura={152} />);

    expect(selo("Aguarda assinatura").style.padding).toBe("0 var(--espaco-2)");
  });
});
