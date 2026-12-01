/**
 * @vitest-environment jsdom
 */

/**
 * As abas (issue #2393, PRD #2342, ADR 0118, `PLATAFORMA.md` 4.6 e o controle
 * encaixado da 4.16): agrupam a lista ("Minhas · Do setor · Vencidas"), rótulo
 * em caixa alta 14/20, 40 px de altura (44 no celular), contador ao lado; a
 * ativa em `cor-acao` com a barra de 2 px embaixo. Por teclado, as setas
 * andam entre as abas, como pede o padrão de abas do WAI-ARIA.
 */
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Abas, type AbaDoGrupo } from "./Abas";

afterEach(() => {
  cleanup();
});

const ABAS: readonly AbaDoGrupo[] = [
  { id: "minhas", rotulo: "Minhas", contador: 4 },
  { id: "setor", rotulo: "Do setor", contador: 11 },
  { id: "vencidas", rotulo: "Vencidas", contador: 1 },
];

/** As abas com o estado de verdade, como uma tela usaria. */
function AbasDaTela({ variante }: { variante?: "linha" | "encaixada" }) {
  const [ativa, setAtiva] = useState("minhas");
  return <Abas rotulo="Agrupamento" abas={ABAS} ativa={ativa} aoTrocar={setAtiva} variante={variante} />;
}

function aba(nome: RegExp): HTMLElement {
  return screen.getByRole("tab", { name: nome });
}

describe("as abas", () => {
  it("formam um grupo de abas com nome, uma aba por item e só a ativa marcada", () => {
    render(<AbasDaTela />);

    expect(screen.getByRole("tablist", { name: "Agrupamento" })).not.toBeNull();
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(aba(/minhas/i).getAttribute("aria-selected")).toBe("true");
    expect(aba(/do setor/i).getAttribute("aria-selected")).toBe("false");
  });

  it("mostra o rótulo em caixa alta 14/20, com o contador ao lado", () => {
    render(<AbasDaTela />);
    const minhas = aba(/minhas/i);

    expect(minhas.style.font).toBe("var(--texto-botao)");
    expect(minhas.style.textTransform).toBe("uppercase");
    expect(minhas.textContent).toBe("Minhas4");
    expect(minhas.querySelector("[data-contador]")?.textContent).toBe("4");
  });

  it("tem 40 px de altura no computador e 44 px no celular", () => {
    render(<AbasDaTela />);
    const classes = aba(/minhas/i).className.split(/\s+/);

    expect(classes).toContain("h-(--altura-aba-celular)");
    expect(classes).toContain("md:h-(--altura-aba)");
  });

  it("pinta a ativa em cor de ação, com a barra de 2 px que desliza para ela", () => {
    render(<AbasDaTela />);

    expect(aba(/minhas/i).style.color).toBe("var(--cor-acao)");
    expect(aba(/do setor/i).style.color).toBe("var(--cor-texto-secundario)");
    const barra = screen.getByRole("tablist").querySelector("[data-indicador]") as HTMLElement;
    expect(barra.style.height).toBe("2px");
    expect(barra.style.background).toBe("var(--cor-acao)");
    expect(barra.style.transition).toContain("transform");
  });

  it("troca a aba ativa no clique", () => {
    render(<AbasDaTela />);

    fireEvent.click(aba(/vencidas/i));

    expect(aba(/vencidas/i).getAttribute("aria-selected")).toBe("true");
    expect(aba(/minhas/i).getAttribute("aria-selected")).toBe("false");
  });

  it("no controle encaixado, a caixa tem 4 px de margem e raio de 16 px, e as abas de 12 px", () => {
    render(<AbasDaTela variante="encaixada" />);
    const caixa = screen.getByRole("tablist");

    expect(caixa.style.padding).toBe("var(--espaco-1)");
    expect(caixa.style.borderRadius).toBe("calc(var(--raio) + var(--espaco-1))");
    expect(aba(/minhas/i).style.borderRadius).toBe("var(--raio)");
    expect(aba(/minhas/i).style.background).toBe("var(--cor-acao)");
    expect(aba(/minhas/i).style.color).toBe("var(--cor-texto-sobre-cor)");
    expect(caixa.querySelector("[data-indicador]")).toBeNull();
  });
});

describe("as abas por teclado", () => {
  it("só a ativa entra na ordem do Tab; as outras se alcançam pelas setas", () => {
    render(<AbasDaTela />);

    expect(aba(/minhas/i).tabIndex).toBe(0);
    expect(aba(/do setor/i).tabIndex).toBe(-1);
    expect(aba(/vencidas/i).tabIndex).toBe(-1);
  });

  it("a seta para a direita vai para a próxima aba, escolhe e leva o foco", () => {
    render(<AbasDaTela />);
    aba(/minhas/i).focus();

    fireEvent.keyDown(aba(/minhas/i), { key: "ArrowRight" });

    expect(aba(/do setor/i).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(aba(/do setor/i));
    expect(aba(/do setor/i).tabIndex).toBe(0);
    expect(aba(/minhas/i).tabIndex).toBe(-1);
  });

  it("as setas dão a volta nas pontas", () => {
    render(<AbasDaTela />);

    fireEvent.keyDown(aba(/minhas/i), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(aba(/vencidas/i));
    expect(aba(/vencidas/i).getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(aba(/vencidas/i), { key: "ArrowRight" });
    expect(document.activeElement).toBe(aba(/minhas/i));
  });

  it("Home vai para a primeira aba e End para a última", () => {
    render(<AbasDaTela />);

    fireEvent.keyDown(aba(/minhas/i), { key: "End" });
    expect(document.activeElement).toBe(aba(/vencidas/i));

    fireEvent.keyDown(aba(/vencidas/i), { key: "Home" });
    expect(document.activeElement).toBe(aba(/minhas/i));
  });

  it("outras teclas não trocam a aba", () => {
    const aoTrocar = vi.fn();
    render(<Abas rotulo="Agrupamento" abas={ABAS} ativa="minhas" aoTrocar={aoTrocar} />);

    fireEvent.keyDown(aba(/minhas/i), { key: "ArrowDown" });
    fireEvent.keyDown(aba(/minhas/i), { key: "a" });

    expect(aoTrocar).not.toHaveBeenCalled();
  });
});
