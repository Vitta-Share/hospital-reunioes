/**
 * @vitest-environment jsdom
 */

/**
 * A lista de contas no design system (issue #2411, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, cada conta vira uma linha da fila: o selo
 * de situação à esquerda, cinza porque a conta não tem prazo, todos da mesma
 * largura; o número e o paciente; o contexto numa linha; e o verbo de
 * contorno. O grupo abre com o cabeçalho da etapa, que dá a cor. Com a chave
 * desligada, a lista fica como hoje (as telas do módulo já testam isso).
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ItemDaFila } from "@/lib/contas-medicas/envio";

import { ContasPorCompetencia } from "./ContasPorCompetencia";
import { ListaDeContas } from "./ListaDeContas";

function conta(campos: Partial<ItemDaFila>): ItemDaFila {
  return {
    id: "c-1",
    numero_atendimento: "31302",
    numero_conta: "48001",
    situacao: "A_FAZER",
    falta: null,
    periodo_inicio: "2026-10-01",
    periodo_fim: "2026-10-05",
    nota_entrada: null,
    valor_apontado: null,
    itens_feitos: 0,
    itens_total: 0,
    pendencias: 0,
    erro_motivo: null,
    ...campos,
  };
}

const CONTAS = [
  conta({ id: "a", numero_atendimento: "31245", paciente_rotulo: "Fulana T.", operadora: "ASSIM" }),
  conta({ id: "b", numero_atendimento: "31250", situacao: "EM_CORRECAO", minha: true, com: "Ana" }),
  conta({ id: "c", numero_atendimento: "31200", situacao: "CONCLUIDA_COM_PENDENCIA", minha: true }),
];

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, dublado. */
function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+)px/.exec(consulta);
      return { matches: maximo ? largura <= Number(maximo[1]) : true, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1"));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("a lista de contas no visual novo (issue #2411)", () => {
  it("cada conta tem um selo só, cinza porque a conta não tem prazo, com a situação e todos da mesma largura", () => {
    render(<ListaDeContas contas={CONTAS} abreAlheias={false} />);

    const linhas = screen.getAllByRole("listitem");
    expect(linhas).toHaveLength(3);
    const selos = linhas.map((linha) => {
      const doItem = linha.querySelectorAll("[data-nivel]");
      expect(doItem).toHaveLength(1);
      return doItem[0] as HTMLElement;
    });
    expect(selos.map((selo) => selo.dataset.nivel)).toEqual(["0", "0", "0"]);
    expect(selos.map((selo) => selo.textContent)).toEqual(["A fazer", "Em correção", "Concluída com pendência"]);
    expect(new Set(selos.map((selo) => selo.style.width)).size).toBe(1);
    // O selo é a âncora: o primeiro elemento da linha.
    expect(linhas[0].firstElementChild?.contains(selos[0])).toBe(true);
  });

  it("o selo pinta pelo nível do prazo quando o servidor manda um", () => {
    render(<ListaDeContas contas={[conta({ nivel_do_prazo: 5 })]} abreAlheias={false} />);

    expect(screen.getByRole("listitem").querySelector("[data-nivel]")?.getAttribute("data-nivel")).toBe("5");
  });

  it("o grupo abre com o cabeçalho da etapa, com o contador das contas", () => {
    render(
      <ListaDeContas contas={CONTAS} abreAlheias={false} grupo={{ titulo: "Fila", etapa: "aguarda-comecar" }} />,
    );

    const cabecalho = document.querySelector("[data-etapa]") as HTMLElement;
    expect(cabecalho.dataset.etapa).toBe("aguarda-comecar");
    expect(cabecalho.textContent).toBe("3Fila");
  });

  it("o verbo da linha é de contorno, sem cor cheia, e nada tem ponta redonda", () => {
    const { container } = render(<ListaDeContas contas={CONTAS} abreAlheias={false} />);

    const pegar = within(screen.getAllByRole("listitem")[0]).getByRole("link", { name: "Pegar" });
    expect(pegar.className).toContain("border-(--cor-acao)");
    expect(pegar.className).not.toMatch(/bg-primary/);
    expect(container.innerHTML).not.toMatch(/rounded-full/);
  });

  it("em 390 px a linha vira cartão, sem coluna de largura fixa que force rolagem lateral", () => {
    naLargura(390);
    render(<ListaDeContas contas={CONTAS} abreAlheias={false} />);

    for (const linha of screen.getAllByRole("listitem")) {
      expect(linha.dataset.forma).toBe("cartao");
      expect(linha.className.split(" ")).toContain("flex-wrap");
      expect(linha.className.split(" ").filter((c) => /^(grid-cols|w-\[|min-w-\[)/.test(c))).toEqual([]);
    }
  });
});

describe("Concluídas e Arquivadas por mês no visual novo (issue #2411)", () => {
  const DO_MES = [
    conta({ id: "x", competencia: "2026-10", situacao: "CONCLUIDA", minha: true }),
    conta({ id: "y", competencia: "2026-10", situacao: "CONCLUIDA_COM_PENDENCIA", minha: true }),
    conta({ id: "z", competencia: "2026-09", situacao: "CONCLUIDA", minha: true }),
  ];
  const acoes = { onArquivar: vi.fn(), onDesarquivar: vi.fn(), onArquivarOMes: vi.fn(), todasDoMes: () => DO_MES };

  it.each([
    ["concluidas", "pronto-para-concluir"],
    ["arquivadas", "encerrado"],
  ] as const)("em %s, cada mês abre com o cabeçalho da etapa %s e o contador do mês", (etapa, cor) => {
    const { container } = render(<ContasPorCompetencia etapa={etapa} contas={DO_MES} todas={false} {...acoes} />);

    const cabecalhos = Array.from(container.querySelectorAll<HTMLElement>("[data-etapa]"));
    expect(cabecalhos.map((c) => c.dataset.etapa)).toEqual([cor, cor]);
    expect(cabecalhos.map((c) => c.querySelector("[data-contador]")?.textContent)).toEqual(["2", "1"]);
    expect(container.innerHTML).not.toMatch(/rounded-full/);
  });

  it("Arquivar o mês fica ao lado do cabeçalho, como botão de contorno", () => {
    render(<ContasPorCompetencia etapa="concluidas" contas={DO_MES} todas={false} {...acoes} />);

    const botoes = screen.getAllByRole("button", { name: "Arquivar o mês" });
    expect(botoes).toHaveLength(2);
    expect(botoes[0].className).toContain("border-[color:var(--cor-acao)]");
  });
});
