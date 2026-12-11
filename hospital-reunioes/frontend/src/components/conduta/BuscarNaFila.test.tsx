/**
 * @vitest-environment jsdom
 */

/**
 * BUSCAR NA FILA no cartão do depoimento (issue #2608, ADR 0115, decisão 8):
 * a fila Transcrições sem destino, das Reuniões, com data, hora e duração, e
 * o puxar para este depoimento. O servidor decide o resto (o áudio "Não se
 * aplica" chega pronto na lista de conferência).
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BuscarNaFila } from "./BuscarNaFila";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

let chamadas: { url: string; method: string }[];

beforeEach(() => {
  chamadas = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, method: init?.method ?? "GET" });
      const corpo =
        init?.method === "POST"
          ? { ok: true }
          : { itens: [{ id: 7, data: "2026-12-09", hora: "14:00:00", duracao_minutos: 38 }] };
      return { ok: true, status: 200, json: async () => corpo } as Response;
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("BUSCAR NA FILA", () => {
  it("lista a fila das Reuniões com data, hora e duração e puxa para o depoimento", async () => {
    const aoMudar = vi.fn();
    render(<BuscarNaFila casoId="c1" depoimentoId="d1" aoMudar={aoMudar} />);

    fireEvent.click(screen.getByRole("button", { name: "BUSCAR NA FILA" }));

    const lista = await screen.findByRole("list", { name: "Gravações na fila das Reuniões" });
    expect(chamadas[0]).toEqual({ url: "/api/comite-de-conduta/casos/c1/depoimentos/d1/fila-das-reunioes", method: "GET" });
    expect(within(lista).getByText("09/12/2026, 14:00, 38 min")).toBeTruthy();

    fireEvent.click(within(lista).getByRole("button", { name: "PUXAR PARA ESTE DEPOIMENTO" }));

    await waitFor(() => expect(aoMudar).toHaveBeenCalled());
    expect(chamadas[1]).toEqual({ url: "/api/comite-de-conduta/casos/c1/depoimentos/d1/fila-das-reunioes/7", method: "POST" });
  });
});
