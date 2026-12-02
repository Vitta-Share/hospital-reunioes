/**
 * @vitest-environment jsdom
 */

/**
 * As tabelas do Painel no design system (issue #2411, `PLATAFORMA.md` 4.8):
 * com a chave ligada, Produção por faturista, Faltou isto por semana e os
 * itens que mais faltam usam a `Tabela` de `components/ui/`, que no celular
 * vira cartão. Em 390 px não sobra tabela larga na árvore, então nada rola de
 * lado. O jsdom não tem `matchMedia`: a largura é a consulta de mídia dublada.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BlocoFaltouIsto } from "./BlocoFaltouIsto";
import { BlocoItensQueFaltam } from "./BlocoItensQueFaltam";
import { BlocoProducao } from "./BlocoProducao";

function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+)px/.exec(consulta);
      const minimo = /min-width:\s*(\d+)px/.exec(consulta);
      const matches =
        (maximo ? largura <= Number(maximo[1]) : true) && (minimo ? largura >= Number(minimo[1]) : true);
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

function blocos() {
  return render(
    <>
      <BlocoProducao
        linhas={[
          {
            faturista_id: "f1",
            nome: "Ana",
            contas: 12,
            com_pendencia: 3,
            valor_incluido: 1500,
            valor_retirado: 200,
            taxa_nao_procede: 0.1,
          },
        ]}
      />
      <BlocoFaltouIsto
        semanas={[
          {
            semana: "2026-11-23",
            total: 7,
            classificacao: { REGRA: 2, LEITURA: 3, DEFEITO: 1, SEM_CLASSIFICACAO: 1 },
            origem: { PESSOA: 5, AGENTE: 2 },
          },
        ]}
      />
      <BlocoItensQueFaltam itens={[{ codigo: "91000002", descricao: "DIPIRONA 1 G AMP", contas: 4, valor: 80 }]} />
    </>,
  );
}

function bloco(nome: string): HTMLElement {
  return screen.getByRole("region", { name: nome });
}

const NOMES = ["Produção por faturista", "Faltou isto por semana", "Os dez itens que mais faltam"];

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1"));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("as tabelas do Painel no visual novo (issue #2411)", () => {
  it("em 390 px cada linha vira cartão, com o nome da coluna ao lado do valor, sem tabela larga", () => {
    naLargura(390);
    blocos();

    for (const nome of NOMES) {
      expect(bloco(nome).querySelector("table")).toBeNull();
      expect(bloco(nome).querySelector("dl")).toBeTruthy();
    }
    const producao = within(bloco("Produção por faturista")).getByRole("list", { name: "Produção por faturista" });
    expect(within(producao).getByText("Faturista").nextElementSibling?.textContent).toBe("Ana");
    expect(within(producao).getByText("Contas").nextElementSibling?.textContent).toBe("12");
  });

  it("no computador é a tabela do design system, com o nome da tabela para o leitor de tela", () => {
    naLargura(1440);
    blocos();

    for (const nome of NOMES) {
      const tabela = within(bloco(nome)).getByRole("table", { name: nome });
      expect(tabela.parentElement?.className ?? "").not.toContain("overflow-x-auto");
    }
    const cabecalhos = within(bloco("Produção por faturista"))
      .getAllByRole("columnheader")
      .map((th) => th.textContent);
    expect(cabecalhos).toEqual(["Faturista", "Contas", "Com pendência", "R$ incluído", "Não procede", "R$ retirado"]);
  });

  it("com a chave desligada, a tabela de hoje continua", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(390);
    blocos();

    for (const nome of NOMES) {
      expect(bloco(nome).querySelector("table")).toBeTruthy();
    }
  });
});
