/**
 * @vitest-environment jsdom
 */

/**
 * A seção da linha de lista na vitrine dos componentes (issue #2398, PRD
 * #2342, ADR 0118): os cabeçalhos de grupo por etapa e uma fila em grupos,
 * sob o visual do hospital. Fica fora do `page.test.tsx`, que as outras
 * fatias de componentes também editam.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import VitrineDosComponentes from "./page";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("a seção da linha de lista na vitrine", () => {
  it("mostra um cabeçalho por etapa, o neutro e a fila em grupos com uma ação cheia", () => {
    render(<VitrineDosComponentes />);

    const secao = screen.getByRole("region", { name: /linha de lista/i });
    expect(secao.closest('[data-visual="hsm"]')).not.toBeNull();

    const etapas = Array.from(secao.querySelectorAll<HTMLElement>("[data-etapa]"), (el) => el.dataset.etapa);
    for (const etapa of ["aguarda-comecar", "em-andamento", "pronto-para-concluir", "encerrado", "neutro"]) {
      expect(etapas).toContain(etapa);
    }

    const fila = within(secao).getByRole("group", { name: "Fila de exemplo" });
    expect(fila.querySelectorAll("[data-nivel]").length).toBeGreaterThan(0);
    expect(fila.querySelectorAll('[data-acao="cheia"]')).toHaveLength(1);
  });
});
