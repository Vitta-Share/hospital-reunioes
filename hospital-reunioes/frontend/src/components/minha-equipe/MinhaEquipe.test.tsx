/**
 * @vitest-environment jsdom
 */

/**
 * A tela Minha equipe (issue #2610, ADR 0126, decisão 12): os Setores abaixo
 * do Líder, quem lidera cada um e as pessoas, com nome e cargo. O backend é um
 * dublê; o que se confere é o que a tela mostra. Pessoas de teste.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MinhaEquipe } from "./MinhaEquipe";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

const EQUIPE = {
  setores: [
    {
      id: "enfermagem",
      nome: "Gerência de Enfermagem",
      responde_a_id: null,
      lideres: [{ id: "P1", nome_completo: "Pessoa Gerente", cargo: "Gerente" }],
      pessoas: [],
    },
    {
      id: "posto1",
      nome: "Posto 1",
      responde_a_id: "enfermagem",
      lideres: [{ id: "P2", nome_completo: "Pessoa Supervisora", cargo: "Supervisora" }],
      pessoas: [{ id: "P3", nome_completo: "Pessoa Técnica", cargo: "Técnica de enfermagem" }],
    },
  ],
};

function responder(status: number, corpo: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } })),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Minha equipe", () => {
  it("mostra cada Setor com os Líderes e as pessoas, com nome e cargo", async () => {
    responder(200, EQUIPE);
    render(<MinhaEquipe />);

    const posto = await screen.findByRole("region", { name: "Posto 1" });
    expect(within(posto).getByText("Pessoa Supervisora")).toBeTruthy();
    expect(within(posto).getByText("Supervisora")).toBeTruthy();
    expect(within(posto).getByText("Pessoa Técnica")).toBeTruthy();
    expect(within(posto).getByText("Técnica de enfermagem")).toBeTruthy();
    const gerencia = screen.getByRole("region", { name: "Gerência de Enfermagem" });
    expect(within(gerencia).getByText("Ninguém lotado neste Setor.")).toBeTruthy();
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe("/api/minha-equipe");
  });

  it("o Setor de baixo fica recuado sob o de cima", async () => {
    responder(200, EQUIPE);
    render(<MinhaEquipe />);

    const posto = await screen.findByRole("region", { name: "Posto 1" });
    const gerencia = screen.getByRole("region", { name: "Gerência de Enfermagem" });
    expect(posto.getAttribute("data-nivel")).toBe("1");
    expect(gerencia.getAttribute("data-nivel")).toBe("0");
  });

  it("quem não lidera Setor liberado vê o aviso do servidor", async () => {
    responder(403, { detail: "Esta tela é de quem lidera Setor." });
    render(<MinhaEquipe />);

    expect(await screen.findByText("Esta tela é de quem lidera Setor.")).toBeTruthy();
  });

  it("os textos da tela não têm travessão nem meia-risca", async () => {
    responder(200, EQUIPE);
    const { container } = render(<MinhaEquipe />);

    await screen.findByRole("region", { name: "Posto 1" });
    expect(container.textContent).not.toMatch(/[–—]/);
  });
});
