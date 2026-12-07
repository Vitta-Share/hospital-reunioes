/**
 * @vitest-environment jsdom
 */

/**
 * O "⋮ Mais opções" do kit das telas (issue #2464, PRD #2342,
 * `PLATAFORMA.md` 4.7): o botão de três pontos com as outras ações da linha,
 * para a `ListaDeLinhas` e a `Tabela`. A ação destrutiva fica separada, no
 * fim, em vermelho.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MenuDeMaisOpcoes } from "./MenuDeMaisOpcoes";

afterEach(() => {
  cleanup();
});

describe("o menu de mais opções", () => {
  it("é um botão com nome, que anuncia o menu e começa fechado", () => {
    render(<MenuDeMaisOpcoes rotulo="Mais opções: Troca de curativo" itens={[{ rotulo: "Abrir", href: "/x" }]} />);

    const botao = screen.getByRole("button", { name: "Mais opções: Troca de curativo" });
    expect(botao.getAttribute("aria-haspopup")).toBe("menu");
    expect(botao.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("abre com os itens, o link como link e a ação como botão", () => {
    render(
      <MenuDeMaisOpcoes
        rotulo="Mais opções: Troca de curativo"
        itens={[
          { rotulo: "Abrir", href: "/pendencias/12" },
          { rotulo: "Reatribuir", aoEscolher: () => {} },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /mais opções/i }));

    expect(screen.getByRole("button", { name: /mais opções/i }).getAttribute("aria-expanded")).toBe("true");
    const itens = within(screen.getByRole("menu")).getAllByRole("menuitem");
    expect(itens.map((item) => item.textContent)).toEqual(["Abrir", "Reatribuir"]);
    expect(itens[0].tagName).toBe("A");
    expect(itens[0].getAttribute("href")).toBe("/pendencias/12");
    expect(itens[1].tagName).toBe("BUTTON");
  });

  it("põe a ação destrutiva no fim, depois de um separador, mesmo vindo antes", () => {
    render(
      <MenuDeMaisOpcoes
        rotulo="Mais opções"
        itens={[
          { rotulo: "Excluir", aoEscolher: () => {}, destrutivo: true },
          { rotulo: "Abrir", href: "/x" },
          { rotulo: "Duplicar", aoEscolher: () => {} },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));

    const menu = screen.getByRole("menu");
    const filhos = Array.from(menu.children).map((filho) => filho.getAttribute("role"));
    expect(filhos).toEqual(["menuitem", "menuitem", "separator", "menuitem"]);
    const excluir = within(menu).getByRole("menuitem", { name: "Excluir" });
    expect(excluir.getAttribute("data-destrutivo")).toBe("");
    expect(excluir.style.color).toBe("var(--cor-critico-texto)");
  });

  it("sem ação destrutiva, não desenha o separador", () => {
    render(<MenuDeMaisOpcoes rotulo="Mais opções" itens={[{ rotulo: "Abrir", href: "/x" }]} />);

    fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));

    expect(screen.queryByRole("separator")).toBeNull();
  });

  it("escolher roda a ação e fecha o menu", () => {
    const reatribuir = vi.fn();
    render(<MenuDeMaisOpcoes rotulo="Mais opções" itens={[{ rotulo: "Reatribuir", aoEscolher: reatribuir }]} />);

    fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Reatribuir" }));

    expect(reatribuir).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("fecha com Esc e devolve o foco ao botão", () => {
    render(<MenuDeMaisOpcoes rotulo="Mais opções" itens={[{ rotulo: "Reatribuir", aoEscolher: () => {} }]} />);
    const botao = screen.getByRole("button", { name: "Mais opções" });

    fireEvent.click(botao);
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Reatribuir" }));
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(botao);
  });

  it("as setas andam entre os itens e dão a volta", () => {
    render(
      <MenuDeMaisOpcoes
        rotulo="Mais opções"
        itens={[
          { rotulo: "Abrir", href: "/x" },
          { rotulo: "Reatribuir", aoEscolher: () => {} },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    const menu = screen.getByRole("menu");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement?.textContent).toBe("Reatribuir");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement?.textContent).toBe("Abrir");
  });

  it("tem 32 px na linha e o alvo de toque de 44 px no cartão do celular", () => {
    render(
      <>
        <MenuDeMaisOpcoes rotulo="Na linha" itens={[{ rotulo: "Abrir", href: "/x" }]} />
        <MenuDeMaisOpcoes rotulo="No cartão" tamanho="celular" itens={[{ rotulo: "Abrir", href: "/x" }]} />
      </>,
    );

    expect(screen.getByRole("button", { name: "Na linha" }).style.width).toBe("var(--altura-botao-linha)");
    expect(screen.getByRole("button", { name: "No cartão" }).style.width).toBe("var(--altura-toque-min)");
  });
});
