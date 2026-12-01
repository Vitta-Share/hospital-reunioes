/**
 * @vitest-environment jsdom
 */

/**
 * A tabela do design system (issue #2394, PRD #2342, ADR 0118, PLATAFORMA 4.8).
 *
 * Nas duas larguras: a partir de 768 px é tabela, com a coluna de elementos
 * centralizada junto do cabeçalho; abaixo de 768 px cada linha vira um cartão
 * com o nome da coluna à esquerda de cada valor, sem nada que role de lado.
 * O jsdom não tem `matchMedia` nem layout: a largura da tela é a consulta de
 * mídia dublada, e "não rola de lado" é não sobrar tabela larga na árvore.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Tabela, type ColunaDaTabela } from "./Tabela";

interface Conta {
  id: string;
  operadora: string;
  contas: number;
  situacao: string;
}

const LINHAS: Conta[] = [
  { id: "a", operadora: "Operadora A", contas: 184, situacao: "Em dia" },
  { id: "b", operadora: "Operadora B", contas: 152, situacao: "Vencida" },
];

const COLUNAS: ColunaDaTabela<Conta>[] = [
  { chave: "operadora", titulo: "Operadora", celula: (l) => l.operadora },
  { chave: "contas", titulo: "Contas", tipo: "numero", celula: (l) => l.contas },
  {
    chave: "situacao",
    titulo: "Situação",
    tipo: "elementos",
    celula: (l) => <span data-selo>{l.situacao}</span>,
  },
];

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, dublado. */
function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+)px/.exec(consulta);
      const minimo = /min-width:\s*(\d+)px/.exec(consulta);
      const matches =
        (maximo ? largura <= Number(maximo[1]) : true) &&
        (minimo ? largura >= Number(minimo[1]) : true);
      return {
        matches,
        media: consulta,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
    }),
  );
}

function desenhar() {
  return render(
    <Tabela
      legenda="Contas por operadora"
      colunas={COLUNAS}
      linhas={LINHAS}
      chaveDaLinha={(l) => l.id}
    />,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a tabela no celular (390 px)", () => {
  it("vira um cartão por linha, com o nome da coluna à esquerda de cada valor", () => {
    naLargura(390);
    desenhar();

    const cartoes = within(screen.getByRole("list", { name: "Contas por operadora" })).getAllByRole(
      "listitem",
    );
    expect(cartoes).toHaveLength(2);

    const primeiro = cartoes[0];
    const nomes = within(primeiro).getAllByRole("term").map((t) => t.textContent);
    const valores = within(primeiro).getAllByRole("definition").map((d) => d.textContent);
    expect(nomes).toEqual(["Operadora", "Contas", "Situação"]);
    expect(valores).toEqual(["Operadora A", "184", "Em dia"]);

    for (const nome of within(primeiro).getAllByRole("term")) {
      expect(nome.nextElementSibling?.tagName).toBe("DD");
    }
  });

  it("não deixa tabela larga na tela, que rolaria de lado", () => {
    naLargura(390);
    const { container } = desenhar();

    expect(container.querySelector("table")).toBeNull();
    for (const el of Array.from(container.querySelectorAll<HTMLElement>("*"))) {
      expect(el.style.minWidth).toBe("");
      expect(el.style.whiteSpace).not.toBe("nowrap");
    }
  });
});
