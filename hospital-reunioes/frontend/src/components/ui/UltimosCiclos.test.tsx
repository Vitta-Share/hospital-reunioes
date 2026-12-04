/**
 * @vitest-environment jsdom
 */

/**
 * Os últimos ciclos de uma Rotina (issue #2406): um traço por ciclo, verde
 * para a realizada, laranja para a não realizada e vermelho para o ciclo que
 * fechou sem marcação. A cor não fala sozinha: cada traço tem o texto para o
 * leitor de tela.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { UltimosCiclos } from "./UltimosCiclos";

afterEach(cleanup);

describe("os últimos ciclos", () => {
  it("dá um traço por ciclo, na ordem, com a cor e o texto de cada um", () => {
    const { container } = render(<UltimosCiclos ciclos={["realizada", "nao_realizada", "atrasada"]} />);

    const tracos = [...container.querySelectorAll<HTMLElement>("[data-ciclo]")];
    expect(tracos.map((t) => t.dataset.ciclo)).toEqual(["realizada", "nao_realizada", "atrasada"]);
    expect(tracos.map((t) => t.style.background)).toEqual([
      "var(--cor-sucesso-solido)",
      "var(--cor-alerta-solido)",
      "var(--cor-critico-solido)",
    ]);
    expect(screen.getByRole("img", { name: "Últimos ciclos: realizada, não realizada, atrasada" })).toBeTruthy();
    expect(screen.getByText("últimos ciclos")).toBeTruthy();
  });

  it("sem ciclo nenhum, não desenha nada", () => {
    const { container } = render(<UltimosCiclos ciclos={[]} />);

    expect(container.innerHTML).toBe("");
  });
});
