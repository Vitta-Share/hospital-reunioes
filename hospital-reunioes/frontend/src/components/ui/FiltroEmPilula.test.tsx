/**
 * @vitest-environment jsdom
 */

/**
 * O filtro em pílula do kit das telas (issue #2464, PRD #2342,
 * `PLATAFORMA.md` 4.13 e 4.16): "Rótulo: valor ▾", 40 px e raio de 12 px,
 * com escolha única ou várias. A referência é o `N.filtro` do site do
 * diretor: na escolha única, o menu fecha ao escolher; na múltipla, fica
 * aberto, "todos" tem texto próprio e limpa a escolha.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FiltroEmPilula, type OpcaoDoFiltro } from "./FiltroEmPilula";

afterEach(() => {
  cleanup();
});

const ESTADOS: readonly OpcaoDoFiltro[] = [
  { valor: "programadas", texto: "Programadas" },
  { valor: "ata", texto: "Ata em andamento" },
  { valor: "assinadas", texto: "Assinadas e aprovadas" },
  { valor: "desmarcadas", texto: "Desmarcadas ou com erro" },
];

const PAPEIS: readonly OpcaoDoFiltro[] = [
  { valor: "todos", texto: "Todos os papéis" },
  { valor: "conduzo", texto: "Conduzo" },
  { valor: "participo", texto: "Participo" },
];

function FiltroDeVarios({ inicial = [] as string[] }) {
  const [valores, setValores] = useState<string[]>(inicial);
  return (
    <FiltroEmPilula
      rotulo="Estado"
      opcoes={ESTADOS}
      multiplo
      valores={valores}
      aoMudar={setValores}
      todos="Todos os estados"
    />
  );
}

function classes(el: HTMLElement): string[] {
  return el.className.split(/\s+/).filter(Boolean);
}

describe("o filtro em pílula, de escolha única", () => {
  it("mostra 'Rótulo: valor' fechado, com o menu anunciado e recolhido", () => {
    render(<FiltroEmPilula rotulo="Papel" opcoes={PAPEIS} valor="conduzo" aoEscolher={() => {}} />);

    const pilula = screen.getByRole("button", { name: "Papel: Conduzo" });
    expect(pilula.getAttribute("aria-haspopup")).toBe("menu");
    expect(pilula.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("tem 40 px de altura e raio de 12 px, como os controles da barra de ferramentas", () => {
    render(<FiltroEmPilula rotulo="Papel" opcoes={PAPEIS} valor="todos" aoEscolher={() => {}} />);

    expect(classes(screen.getByRole("button", { name: /papel/i }))).toEqual(
      expect.arrayContaining(["h-(--altura-campo)", "rounded-(--raio)"]),
    );
  });

  it("abre o menu com a escolha atual marcada", () => {
    render(<FiltroEmPilula rotulo="Papel" opcoes={PAPEIS} valor="conduzo" aoEscolher={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Papel: Conduzo" }));

    expect(screen.getByRole("button", { name: "Papel: Conduzo" }).getAttribute("aria-expanded")).toBe("true");
    const menu = screen.getByRole("menu", { name: "Papel" });
    const itens = screen.getAllByRole("menuitemradio");
    expect(menu).not.toBeNull();
    expect(itens.map((item) => item.textContent)).toEqual(["Todos os papéis", "Conduzo", "Participo"]);
    expect(itens.map((item) => item.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
  });

  it("escolher avisa a tela e fecha o menu", () => {
    const aoEscolher = vi.fn();
    render(<FiltroEmPilula rotulo="Papel" opcoes={PAPEIS} valor="todos" aoEscolher={aoEscolher} />);

    fireEvent.click(screen.getByRole("button", { name: /papel/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Participo" }));

    expect(aoEscolher).toHaveBeenCalledWith("participo");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("fecha com Esc e devolve o foco à pílula", () => {
    render(<FiltroEmPilula rotulo="Papel" opcoes={PAPEIS} valor="todos" aoEscolher={() => {}} />);
    const pilula = screen.getByRole("button", { name: /papel/i });

    fireEvent.click(pilula);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(pilula);
  });

  it("fecha ao clicar fora", () => {
    render(
      <div>
        <FiltroEmPilula rotulo="Papel" opcoes={PAPEIS} valor="todos" aoEscolher={() => {}} />
        <p>fora</p>
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: /papel/i }));
    fireEvent.pointerDown(screen.getByText("fora"));

    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("o filtro em pílula, de várias escolhas", () => {
  it("sem escolha nenhuma, diz o texto próprio do 'todos'", () => {
    render(<FiltroDeVarios />);

    expect(screen.getByRole("button", { name: "Estado: Todos os estados" })).not.toBeNull();
  });

  it("com uma ou duas escolhas, diz os nomes; com mais, quantas são", () => {
    const { unmount } = render(<FiltroDeVarios inicial={["programadas", "ata"]} />);
    expect(screen.getByRole("button", { name: "Estado: Programadas, Ata em andamento" })).not.toBeNull();
    unmount();

    render(<FiltroDeVarios inicial={["programadas", "ata", "assinadas"]} />);
    expect(screen.getByRole("button", { name: "Estado: 3 selecionados" })).not.toBeNull();
  });

  it("marca e desmarca sem fechar o menu, e o 'todos' limpa a escolha", () => {
    render(<FiltroDeVarios />);

    fireEvent.click(screen.getByRole("button", { name: /estado/i }));
    const todos = screen.getByRole("menuitemcheckbox", { name: "Todos os estados" });
    expect(todos.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Ata em andamento" }));
    expect(screen.getByRole("menu")).not.toBeNull();
    expect(screen.getByRole("menuitemcheckbox", { name: "Ata em andamento" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("menuitemcheckbox", { name: "Todos os estados" }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("button", { name: "Estado: Ata em andamento" })).not.toBeNull();

    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Todos os estados" }));
    expect(screen.getByRole("button", { name: "Estado: Todos os estados" })).not.toBeNull();
  });
});
