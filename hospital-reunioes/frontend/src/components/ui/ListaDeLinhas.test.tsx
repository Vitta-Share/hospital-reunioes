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
