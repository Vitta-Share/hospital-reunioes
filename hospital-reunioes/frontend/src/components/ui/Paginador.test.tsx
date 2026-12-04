/**
 * @vitest-environment jsdom
 */

/**
 * O paginador do design system (issue #2405, `PLATAFORMA.md` 4.16): à
 * esquerda "Mostrar [10] por página · N itens", à direita "Página X de Y" com
 * os botões de voltar e de avançar, que travam nas pontas.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Paginador } from "./Paginador";

afterEach(() => {
  cleanup();
});

function paginador(): HTMLElement {
  return screen.getByRole("navigation", { name: "Páginas" });
}

describe("o paginador", () => {
  it("diz quantos itens por página, o total e a página de quantas", () => {
    render(
      <Paginador
        total={13}
        pagina={1}
        porPagina={10}
        aoMudarPagina={() => {}}
        aoMudarPorPagina={() => {}}
        nomeDoItem={["pendência", "pendências"]}
      />,
    );

    fireEvent.click(within(paginador()).getByRole("button", { name: "Mostrar por página: 10" }));
    const opcoes = within(paginador()).getAllByRole("menuitemradio");
    expect(opcoes.map((opcao) => opcao.textContent)).toEqual(["5", "10", "20", "50"]);
    expect(opcoes.map((opcao) => opcao.getAttribute("aria-checked"))).toEqual(["false", "true", "false", "false"]);
    expect(paginador().querySelector("select")).toBeNull();
    expect(paginador().textContent).toContain("· 13 pendências");
    expect(paginador().textContent).toContain("Página 1 de 2");
  });

  it("um item só fica no singular", () => {
    render(
      <Paginador
        total={1}
        pagina={1}
        porPagina={10}
        aoMudarPagina={() => {}}
        aoMudarPorPagina={() => {}}
        nomeDoItem={["pendência", "pendências"]}
      />,
    );

    expect(paginador().textContent).toContain("· 1 pendência");
    expect(paginador().textContent).toContain("Página 1 de 1");
  });

  it("avança e volta pela página, e trava nas pontas", () => {
    const aoMudarPagina = vi.fn();
    const { rerender } = render(
      <Paginador total={25} pagina={1} porPagina={10} aoMudarPagina={aoMudarPagina} aoMudarPorPagina={() => {}} />,
    );

    const anterior = within(paginador()).getByRole("button", { name: "Página anterior" }) as HTMLButtonElement;
    const proxima = within(paginador()).getByRole("button", { name: "Próxima página" }) as HTMLButtonElement;
    expect(anterior.disabled).toBe(true);
    fireEvent.click(proxima);
    expect(aoMudarPagina).toHaveBeenLastCalledWith(2);

    rerender(<Paginador total={25} pagina={3} porPagina={10} aoMudarPagina={aoMudarPagina} aoMudarPorPagina={() => {}} />);
    expect((within(paginador()).getByRole("button", { name: "Próxima página" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(paginador()).getByRole("button", { name: "Página anterior" }));
    expect(aoMudarPagina).toHaveBeenLastCalledWith(2);
  });

  it("trocar quantos por página avisa o número escolhido", () => {
    const aoMudarPorPagina = vi.fn();
    render(<Paginador total={25} pagina={1} porPagina={10} aoMudarPagina={() => {}} aoMudarPorPagina={aoMudarPorPagina} />);

    fireEvent.click(within(paginador()).getByRole("button", { name: /Mostrar por página/ }));
    fireEvent.click(within(paginador()).getByRole("menuitemradio", { name: "50" }));

    expect(aoMudarPorPagina).toHaveBeenCalledWith(50);
  });
});
