/**
 * @vitest-environment jsdom
 */

/**
 * A busca do kit das telas (issue #2464, PRD #2342, `PLATAFORMA.md` 4.13 e
 * 4.16): o campo com a lupa, 40 px e raio de 12 px, uma só no topo da lista.
 * O campo tem nome para o leitor de tela; a lupa é desenho.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Busca } from "./Busca";

afterEach(() => {
  cleanup();
});

function BuscaControlada() {
  const [texto, setTexto] = useState("");
  return <Busca rotulo="Buscar por nome, código ou setor" valor={texto} aoMudar={setTexto} />;
}

describe("a busca", () => {
  it("é um campo de busca com o rótulo como nome e como dica", () => {
    render(<Busca rotulo="Buscar por nome, código ou setor" valor="" aoMudar={() => {}} />);

    const campo = screen.getByRole("searchbox", { name: "Buscar por nome, código ou setor" });
    expect(campo.getAttribute("placeholder")).toBe("Buscar por nome, código ou setor");
  });

  it("a lupa fica fora da árvore de acessibilidade", () => {
    render(<Busca rotulo="Buscar" valor="" aoMudar={() => {}} />);

    const caixa = screen.getByRole("searchbox").closest("[data-busca]") as HTMLElement;
    expect(caixa.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("tem 40 px de altura e raio de 12 px", () => {
    render(<Busca rotulo="Buscar" valor="" aoMudar={() => {}} />);

    const caixa = screen.getByRole("searchbox").closest("[data-busca]") as HTMLElement;
    expect(caixa.className.split(/\s+/)).toEqual(expect.arrayContaining(["h-(--altura-campo)", "rounded-(--raio)"]));
  });

  it("avisa a tela a cada letra", () => {
    const aoMudar = vi.fn();
    render(<Busca rotulo="Buscar" valor="" aoMudar={aoMudar} />);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "higien" } });

    expect(aoMudar).toHaveBeenCalledWith("higien");
  });

  it("com texto, mostra o botão de limpar, que esvazia o campo e devolve o foco", () => {
    render(<BuscaControlada />);
    expect(screen.queryByRole("button", { name: "Limpar a busca" })).toBeNull();

    const campo = screen.getByRole("searchbox") as HTMLInputElement;
    fireEvent.change(campo, { target: { value: "farmácia" } });
    fireEvent.click(screen.getByRole("button", { name: "Limpar a busca" }));

    expect(campo.value).toBe("");
    expect(document.activeElement).toBe(campo);
    expect(screen.queryByRole("button", { name: "Limpar a busca" })).toBeNull();
  });
});
