/**
 * @vitest-environment jsdom
 */

/**
 * A linha de lista do design system (issue #2398, PRD #2342, ADR 0118,
 * `PLATAFORMA.md` 4.7). Quem usa passa os itens com o Nível do prazo, e a
 * lista cuida da largura enxuta do selo e do botão, da ação cheia e da forma
 * em cada largura de tela.
 *
 * O teste acha cada linha pelo `data-nivel` do selo. O jsdom não tem layout
 * nem `matchMedia`: a largura medida é zero (a lista fica com a estimativa) e
 * a largura da tela é a consulta de mídia dublada.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ListaDeLinhas, larguraEnxuta, type ItemDaLista } from "./ListaDeLinhas";
import type { NivelDoPrazo } from "./SeloDeSituacao";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function item(chave: string, nivel: NivelDoPrazo, situacao: string, acao = "Resolver"): ItemDaLista {
  return {
    chave,
    nivel,
    situacao,
    titulo: `Manifestação ${chave}`,
    contexto: "Ouvidoria · Emergência",
    acao: { rotulo: acao, aoClicar: () => {} },
  };
}

function selos(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-nivel]"));
}

function linhaDoSelo(selo: HTMLElement): HTMLElement {
  return selo.closest("li") as HTMLElement;
}

function botaoDaLinha(linha: HTMLElement): HTMLElement {
  return linha.querySelector("[data-acao]") as HTMLElement;
}

function px(valor: string): number {
  return Number(valor.replace("px", ""));
}

describe("a largura enxuta do selo e do botão", () => {
  it("soma 16 px de cada lado, arredonda para o múltiplo de 8 e fica entre 96 e 152", () => {
    expect(larguraEnxuta(70)).toBe(104);
    expect(larguraEnxuta(88)).toBe(120);
    expect(larguraEnxuta(10)).toBe(96);
    expect(larguraEnxuta(300)).toBe(152);
  });

  it("dá a todos os selos e a todos os botões da lista a largura do rótulo mais longo", () => {
    render(
      <ListaDeLinhas
        rotulo="Fila da Ouvidoria"
        itens={[
          item("a", 5, "Vencido há 12 dias", "Ver"),
          item("b", 4, "Hoje", "Resolver"),
          item("c", 2, "No prazo", "Encaminhar"),
        ]}
      />,
    );

    const larguraDosSelos = selos().map((selo) => selo.style.width);
    expect(new Set(larguraDosSelos).size).toBe(1);
    expect(px(larguraDosSelos[0])).toBeGreaterThan(96);
    expect(px(larguraDosSelos[0])).toBeLessThanOrEqual(152);

    const larguraDosBotoes = selos().map((selo) => botaoDaLinha(linhaDoSelo(selo)).style.width);
    expect(new Set(larguraDosBotoes).size).toBe(1);
    expect(px(larguraDosBotoes[0])).toBeGreaterThan(96);
    expect(px(larguraDosBotoes[0])).toBeLessThanOrEqual(152);
  });

  it("fica no mínimo de 96 px quando todos os rótulos são curtos", () => {
    render(
      <ListaDeLinhas
        rotulo="Fila curta"
        itens={[item("a", 4, "Hoje", "Ver"), item("b", 2, "Amanhã", "Abrir")]}
      />,
    );

    for (const selo of selos()) {
      expect(selo.style.width).toBe("96px");
      expect(botaoDaLinha(linhaDoSelo(selo)).style.width).toBe("96px");
    }
  });

  it("não passa de 152 px com um rótulo longo demais", () => {
    render(
      <ListaDeLinhas
        rotulo="Fila longa"
        itens={[item("a", 3, "Aguardando assinatura do gestor", "Confirmar o encaminhamento")]}
      />,
    );

    const [selo] = selos();
    expect(selo.style.width).toBe("152px");
    expect(botaoDaLinha(linhaDoSelo(selo)).style.width).toBe("152px");
  });
});

describe("a fila em grupos", () => {
  it("abre cada grupo com o cabeçalho da sua etapa e o nome da lista do grupo", () => {
    render(
      <ListaDeLinhas
        rotulo="Fila"
        grupos={[
          {
            chave: "g1",
            titulo: "Aguardando validação",
            etapa: "aguarda-comecar",
            itens: [item("a", 5, "Vencido há 1 dia"), item("b", 2, "No prazo")],
          },
          { chave: "g2", titulo: "Emergência", itens: [item("c", 4, "Vence hoje")] },
        ]}
      />,
    );

    const cabecalhos = Array.from(document.querySelectorAll<HTMLElement>("[data-etapa]"));
    expect(cabecalhos.map((cabecalho) => cabecalho.dataset.etapa)).toEqual(["aguarda-comecar", "neutro"]);
    expect(cabecalhos[0].querySelector("[data-contador]")?.textContent).toBe("2");

    const lista = screen.getByRole("list", { name: "Aguardando validação" });
    expect(within(lista).getAllByRole("listitem")).toHaveLength(2);
  });
});

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, dublado. */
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

describe("a linha nas três larguras", () => {
  const itens = [
    { ...item("a", 5, "Vencido há 12 dias"), aoAbrirMaisOpcoes: () => {} },
    item("b", 2, "No prazo", "Encaminhar"),
  ];

  it.each([
    ["no tablet", 800],
    ["no computador", 1280],
  ])("é uma linha %s: selo à esquerda, verbo de 32 px e o ⋯", (_, largura) => {
    naLargura(largura);
    render(<ListaDeLinhas rotulo="Fila" itens={itens} />);

    const [vencido, noPrazo] = selos();
    const linha = linhaDoSelo(vencido);
    expect(linha.dataset.forma).toBe("linha");
    expect(linha.firstElementChild?.contains(vencido)).toBe(true);
    expect(linha.style.border).toBe("");

    const botao = botaoDaLinha(linha);
    expect(botao.className).toContain("h-[var(--altura-botao-linha)]");
    expect(botao.style.width).toBe(botaoDaLinha(linhaDoSelo(noPrazo)).style.width);
    expect(within(linha).getByRole("button", { name: /mais ações/i })).toBeTruthy();
    expect(within(linha).getByTitle("Manifestação a")).toBeTruthy();
    expect(within(linha).getByText("Ouvidoria · Emergência")).toBeTruthy();
  });

  it("vira cartão no celular, com o verbo na largura toda e 48 px", () => {
    naLargura(375);
    render(<ListaDeLinhas rotulo="Fila" itens={itens} />);

    for (const selo of selos()) {
      const cartao = linhaDoSelo(selo);
      expect(cartao.dataset.forma).toBe("cartao");
      expect(cartao.style.padding).toBe("var(--espaco-4)");
      expect(cartao.style.border).not.toBe("");

      const botao = botaoDaLinha(cartao);
      expect(botao.style.width).toBe("100%");
      expect(botao.className).toContain("h-[var(--altura-botao-celular)]");
    }
    expect(screen.getByRole("list", { name: "Fila" })).toBeTruthy();
  });

  // Em 390 px sobram 324 px dentro do cartão: o selo de 152 px e uma
  // etiqueta de 160 px, lado a lado com as lacunas, passam disso e o cartão
  // rolaria de lado. A etiqueta desce para uma faixa própria, que quebra.
  it("no cartão, a etiqueta desce para uma faixa própria na largura toda e o selo fica sozinho com o ⋯", () => {
    naLargura(390);
    const comEtiqueta: ItemDaLista = {
      ...item("a", 5, "Vencido há 12 dias"),
      etiqueta: <span data-teste="etiqueta">Grave ou houve morte</span>,
      aoAbrirMaisOpcoes: () => {},
    };
    render(<ListaDeLinhas rotulo="Fila" itens={[comEtiqueta]} />);

    const cartao = linhaDoSelo(selos()[0]);
    const faixaDaEtiqueta = (cartao.querySelector("[data-teste='etiqueta']") as HTMLElement).parentElement as HTMLElement;
    expect(faixaDaEtiqueta.parentElement).toBe(cartao);
    expect(faixaDaEtiqueta.style.gridColumn).toBe("1 / -1");
    expect(faixaDaEtiqueta.style.gridRow).not.toBe("1");
    expect(faixaDaEtiqueta.style.flexWrap).toBe("wrap");

    const naPrimeiraLinha = Array.from(cartao.children).filter((filho) => (filho as HTMLElement).style.gridRow === "1");
    expect(naPrimeiraLinha).toHaveLength(2);
    expect(naPrimeiraLinha[0].contains(selos()[0])).toBe(true);
    expect(naPrimeiraLinha[1].getAttribute("aria-label")).toMatch(/mais ações/i);
  });
});

describe("a ação cheia", () => {
  function acaoDoNivel(nivel: number): string[] {
    return selos()
      .filter((selo) => selo.dataset.nivel === String(nivel))
      .map((selo) => botaoDaLinha(linhaDoSelo(selo)).dataset.acao ?? "");
  }

  it("vai só na primeira linha vencida; as outras ficam de contorno", () => {
    render(
      <ListaDeLinhas
        rotulo="Fila"
        itens={[
          item("a", 4, "Vence hoje"),
          item("b", 5, "Vencido há 12 dias"),
          item("c", 5, "Vencido há 2 dias"),
          item("d", 2, "No prazo"),
        ]}
      />,
    );

    expect(acaoDoNivel(5)).toEqual(["cheia", "contorno"]);
    expect(acaoDoNivel(4)).toEqual(["contorno"]);
    expect(acaoDoNivel(2)).toEqual(["contorno"]);
  });

  it("não aparece quando nada venceu", () => {
    render(<ListaDeLinhas rotulo="Fila" itens={[item("a", 4, "Vence hoje"), item("b", 3, "Vence em 2 dias")]} />);

    expect(document.querySelector('[data-acao="cheia"]')).toBeNull();
  });

  it("é uma só na tela, mesmo com a fila em grupos", () => {
    render(
      <ListaDeLinhas
        rotulo="Fila"
        grupos={[
          { chave: "g1", titulo: "Com a área", etapa: "em-andamento", itens: [item("a", 4, "Vence hoje")] },
          {
            chave: "g2",
            titulo: "Aguardando validação",
            etapa: "aguarda-comecar",
            itens: [item("b", 5, "Vencido há 1 dia")],
          },
          { chave: "g3", titulo: "Encerrados", etapa: "encerrado", itens: [item("c", 5, "Vencido há 3 dias")] },
        ]}
      />,
    );

    expect(acaoDoNivel(5)).toEqual(["cheia", "contorno"]);
    expect(document.querySelectorAll('[data-acao="cheia"]')).toHaveLength(1);
  });

  it("vai só no item vencido quando dois grupos repetem a mesma chave", () => {
    // A chave só é única dentro do grupo: ids de módulos diferentes se repetem.
    render(
      <ListaDeLinhas
        rotulo="Fila"
        grupos={[
          { chave: "g1", titulo: "Precisam de você", etapa: "em-andamento", itens: [item("7", 4, "Vence hoje")] },
          { chave: "g2", titulo: "Próximas", etapa: "aguarda-comecar", itens: [item("7", 5, "Vencido há 1 dia")] },
        ]}
      />,
    );

    expect(acaoDoNivel(4)).toEqual(["contorno"]);
    expect(acaoDoNivel(5)).toEqual(["cheia"]);
    expect(document.querySelectorAll('[data-acao="cheia"]')).toHaveLength(1);
  });

  it("some das linhas quando a tela tem o painel O que fazer agora", () => {
    render(<ListaDeLinhas rotulo="Fila" semAcaoCheia itens={[item("a", 5, "Vencido há 1 dia")]} />);

    expect(acaoDoNivel(5)).toEqual(["contorno"]);
  });
});

describe("a linha que se marca para agir em lote (issue #2409)", () => {
  it("tem a caixa de marcar antes do selo, com o nome da linha, e a linha marcada fica selecionada", () => {
    const alternar = vi.fn();
    const marcavel: ItemDaLista = {
      ...item("a", 0, "Há 3 dias", "Triar"),
      marcacao: { rotulo: "Marcar NSP-2026-0001 para confirmar em lote", marcada: true, aoAlternar: alternar },
    };
    render(<ListaDeLinhas rotulo="Fila" itens={[marcavel, item("b", 0, "Há 1 dia", "Triar")]} />);

    const caixa = screen.getByRole("checkbox", { name: "Marcar NSP-2026-0001 para confirmar em lote" });
    expect((caixa as HTMLInputElement).checked).toBe(true);
    const [linhaMarcada, linhaSolta] = selos().map(linhaDoSelo);
    expect(within(linhaMarcada).getByRole("checkbox")).toBe(caixa);
    expect(linhaMarcada.style.background).toBe("var(--cor-superficie-selecionada)");
    expect(within(linhaSolta).queryByRole("checkbox")).toBeNull();

    caixa.click();
    expect(alternar).toHaveBeenCalledTimes(1);
  });
});
