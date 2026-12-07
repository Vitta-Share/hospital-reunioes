/**
 * @vitest-environment jsdom
 */

/**
 * O kit das telas na vitrine (issue #2464, PRD #2342): cada componente que as
 * telas #2405 a #2415 vão usar aparece aqui antes de entrar numa tela, com o
 * nome cravado como título.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ExemploDoKit } from "./ExemploDoKit";

afterEach(() => {
  cleanup();
});

const NOMES = [
  "FiltroEmPilula",
  "Busca",
  "MenuDeMaisOpcoes",
  "Bloco",
  "BarraDeProgresso",
  "LinhaDoTempo",
  "ParesDeDados",
  "FolhaLateral",
  "AtalhoRapido",
  "Abas de link",
  "FaixaDoTopo com sobre e duas ações",
  "CartaoDeNumero com link, destaque e tom",
  "Botao clara e vidro",
  "ListaDeLinhas com data, sem selo e menu",
];

function exemplo(nome: string): HTMLElement {
  return screen.getByRole("group", { name: nome });
}

describe("o kit das telas na vitrine", () => {
  it("tem um exemplo de cada componente do kit, com o nome cravado", () => {
    render(<ExemploDoKit />);

    for (const nome of NOMES) {
      expect(exemplo(nome)).not.toBeNull();
    }
  });

  it("mostra os filtros, a busca e o menu funcionando", () => {
    render(<ExemploDoKit />);

    expect(within(exemplo("FiltroEmPilula")).getAllByRole("button", { expanded: false }).length).toBeGreaterThanOrEqual(2);
    expect(within(exemplo("Busca")).getByRole("searchbox")).not.toBeNull();
    fireEvent.click(within(exemplo("MenuDeMaisOpcoes")).getByRole("button", { name: /mais opções/i }));
    expect(within(exemplo("MenuDeMaisOpcoes")).getByRole("separator")).not.toBeNull();
  });

  it("mostra o bloco com a barra, a linha do tempo e os pares", () => {
    render(<ExemploDoKit />);

    expect(within(exemplo("Bloco")).getByRole("region")).not.toBeNull();
    expect(within(exemplo("BarraDeProgresso")).getAllByRole("progressbar").length).toBeGreaterThanOrEqual(3);
    expect(within(exemplo("LinhaDoTempo")).getByRole("list").querySelector('[aria-current="step"]')).not.toBeNull();
    expect(within(exemplo("ParesDeDados")).getByText("Cargo")).not.toBeNull();
  });

  it("abre e fecha a folha lateral", () => {
    render(<ExemploDoKit />);

    fireEvent.click(within(exemplo("FolhaLateral")).getByRole("button", { name: "Abrir a folha" }));
    expect(screen.getByRole("dialog")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("mostra os atalhos, as abas de link e a faixa com as duas ações e os cartões que agem", () => {
    render(<ExemploDoKit />);

    expect(exemplo("AtalhoRapido").querySelectorAll("[data-atalho-rapido]").length).toBeGreaterThanOrEqual(2);
    expect(within(exemplo("Abas de link")).getByRole("navigation").querySelector('[aria-current="page"]')).not.toBeNull();

    const faixa = exemplo("FaixaDoTopo com sobre e duas ações");
    expect(faixa.querySelector("[data-sobre]")).not.toBeNull();
    expect(faixa.querySelector('[data-variante="clara"]')).not.toBeNull();
    expect(faixa.querySelector('[data-variante="vidro"]')).not.toBeNull();

    const cartoes = exemplo("CartaoDeNumero com link, destaque e tom");
    expect(cartoes.querySelector("[data-destaque]")).not.toBeNull();
    expect(cartoes.querySelector('[data-tom="critico"]')).not.toBeNull();
    expect(within(cartoes).getAllByRole("link").length).toBeGreaterThanOrEqual(1);
    expect(within(cartoes).getAllByRole("button").length).toBeGreaterThanOrEqual(1);

    const botoes = exemplo("Botao clara e vidro");
    expect(botoes.querySelector('[data-variante="clara"]')).not.toBeNull();
    expect(botoes.querySelector('[data-variante="vidro"]')).not.toBeNull();
  });

  it("mostra a lista sem selo e com o menu", () => {
    render(<ExemploDoKit />);

    const lista = exemplo("ListaDeLinhas com data, sem selo e menu");
    expect(lista.querySelector("[data-nivel]")).toBeNull();
    expect(within(lista).getAllByRole("button", { name: /mais opções/i }).length).toBeGreaterThanOrEqual(1);
  });
});
