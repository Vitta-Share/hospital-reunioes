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

describe("a tabela no computador (1280 px)", () => {
  it("é uma tabela com o nome da legenda e um cabeçalho por coluna", () => {
    naLargura(1280);
    desenhar();

    const tabela = screen.getByRole("table", { name: "Contas por operadora" });
    const cabecalhos = within(tabela).getAllByRole("columnheader").map((th) => th.textContent);
    expect(cabecalhos).toEqual(["Operadora", "Contas", "Situação"]);
    expect(within(tabela).getAllByRole("row")).toHaveLength(3);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("centraliza a coluna de elementos junto com o cabeçalho dela", () => {
    naLargura(1280);
    desenhar();

    const tabela = screen.getByRole("table");
    const cabecalho = within(tabela).getByRole("columnheader", { name: "Situação" });
    expect(cabecalho.style.textAlign).toBe("center");
    for (const selo of within(tabela).getAllByText(/^(Em dia|Vencida)$/)) {
      expect(selo.closest("td")?.style.textAlign).toBe("center");
    }
  });

  it("deixa o texto à esquerda e o número à direita, cabeçalho junto", () => {
    naLargura(1280);
    desenhar();

    const tabela = screen.getByRole("table");
    expect(within(tabela).getByRole("columnheader", { name: "Operadora" }).style.textAlign).toBe("left");
    expect(within(tabela).getByText("Operadora A").closest("td")?.style.textAlign).toBe("left");
    expect(within(tabela).getByRole("columnheader", { name: "Contas" }).style.textAlign).toBe("right");
    expect(within(tabela).getByText("184").closest("td")?.style.textAlign).toBe("right");
  });

  it("dá algarismos de largura fixa à coluna de número, sem o atalho `font` zerá-los", () => {
    naLargura(1280);
    desenhar();

    // O atalho `font` declarado depois zera o `font-variant-numeric` no
    // navegador, e o jsdom não aplica esse reset: a prova é a ordem no estilo.
    const celula = within(screen.getByRole("table")).getByText("184").closest("td");
    const estilo = celula?.getAttribute("style") ?? "";
    expect(celula?.style.fontVariantNumeric).toBe("tabular-nums");
    expect(estilo.indexOf("font-variant-numeric")).toBeGreaterThan(estilo.indexOf("font:"));
  });
});

describe("a tabela no tablet (768 px)", () => {
  it("já é tabela, não cartão", () => {
    naLargura(768);
    desenhar();

    expect(screen.getByRole("table")).not.toBeNull();
  });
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

  it("dá algarismos de largura fixa ao número do cartão, depois do atalho `font`", () => {
    naLargura(390);
    desenhar();

    const valor = within(screen.getAllByRole("listitem")[0]).getByText("184");
    const estilo = valor.getAttribute("style") ?? "";
    expect(valor.style.fontVariantNumeric).toBe("tabular-nums");
    expect(estilo.indexOf("font-variant-numeric")).toBeGreaterThan(estilo.indexOf("font:"));
  });

  it("vira cartão já em 767 px, o último antes do tablet", () => {
    naLargura(767);
    desenhar();

    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("list", { name: "Contas por operadora" })).not.toBeNull();
  });

  it("põe a ação em largura total, sem o nome da coluna ao lado", () => {
    naLargura(390);
    render(
      <Tabela
        legenda="Contas por operadora"
        colunas={[
          ...COLUNAS,
          { chave: "abrir", titulo: "Ação", tipo: "acao", celula: (l) => <button>Abrir {l.operadora}</button> },
        ]}
        linhas={LINHAS}
        chaveDaLinha={(l) => l.id}
      />,
    );

    const cartao = screen.getAllByRole("listitem")[0];
    expect(within(cartao).queryByRole("term", { name: "Ação" })).toBeNull();
    expect(within(cartao).getAllByRole("term").map((t) => t.textContent)).not.toContain("Ação");
    const botao = within(cartao).getByRole("button", { name: "Abrir Operadora A" });
    expect(botao.closest("dl")).toBeNull();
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

describe("a ação cheia da tabela (issue #2406)", () => {
  const COM_ACAO: ColunaDaTabela<Conta>[] = [
    ...COLUNAS,
    {
      chave: "acao",
      titulo: "Ação",
      tipo: "acao",
      celula: (l, { acaoCheia }) => <button data-acao={acaoCheia ? "cheia" : "contorno"}>Abrir {l.operadora}</button>,
    },
  ];
  const TRES: Conta[] = [...LINHAS, { id: "c", operadora: "Operadora C", contas: 9, situacao: "Vencida" }];

  it.each([
    ["no computador", 1280],
    ["no celular", 390],
  ])("vai só na primeira linha vencida %s", (_, largura) => {
    naLargura(largura);
    render(
      <Tabela
        legenda="Contas"
        colunas={COM_ACAO}
        linhas={TRES}
        chaveDaLinha={(l) => l.id}
        acaoCheiaEm={(l) => l.situacao === "Vencida"}
      />,
    );

    const acoes = screen.getAllByRole("button").map((b) => b.dataset.acao);
    expect(acoes).toEqual(["contorno", "cheia", "contorno"]);
  });

  it("sem linha vencida, nenhuma ação é cheia", () => {
    naLargura(1280);
    render(<Tabela legenda="Contas" colunas={COM_ACAO} linhas={[LINHAS[0]]} chaveDaLinha={(l) => l.id} />);

    expect(screen.getByRole("button").dataset.acao).toBe("contorno");
  });
});
