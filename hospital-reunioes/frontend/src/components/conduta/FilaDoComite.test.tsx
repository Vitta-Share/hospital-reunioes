/**
 * @vitest-environment jsdom
 */

/**
 * A fila Gravações do Comitê sem destino (issue #2608, ADR 0115, decisão 8):
 * só data, hora e duração; puxar vai ao depoimento ou à reunião escolhida. Em
 * MINHA VEZ, o caminho para a fila e o aviso do sétimo dia, só para quem vê a
 * fila. O servidor decide quem vê.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FilaDoComite } from "./FilaDoComite";
import { MinhaVez } from "./MinhaVez";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

let chamadas: { url: string; method: string }[];
let respostas: Record<string, { status: number; corpo: unknown }>;

beforeEach(() => {
  chamadas = [];
  respostas = {};
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, method: init?.method ?? "GET" });
      const r = respostas[url] ?? { status: 200, corpo: { ok: true } };
      return { ok: r.status < 400, status: r.status, json: async () => r.corpo } as Response;
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const FILA = "/api/comite-de-conduta/fila-do-comite";

describe("a fila do Comitê", () => {
  it("mostra data, hora e duração e puxa para o destino escolhido", async () => {
    respostas[FILA] = {
      status: 200,
      corpo: {
        itens: [{ id: "i1", data: "2026-12-09", hora: "14:00:00", duracao_minutos: 38, expira_em: "2026-12-24" }],
        destinos: [
          { tipo: "depoimento", caso_id: "c1", protocolo: "CC-1", depoimento_id: "d1", rotulo: "Depoimento 1, Acusado" },
          { tipo: "reuniao", caso_id: "c2", protocolo: "CC-2", rotulo: "Reunião do Comitê" },
        ],
      },
    };
    render(<FilaDoComite />);

    const lista = await screen.findByRole("list", { name: "Gravações do Comitê sem destino" });
    expect(within(lista).getByText("09/12/2026, 14:00, 38 min")).toBeTruthy();
    fireEvent.click(within(lista).getByLabelText(/Puxar para/));
    fireEvent.click(await screen.findByRole("option", { name: "CC-2 Reunião do Comitê" }));
    fireEvent.click(within(lista).getByRole("button", { name: "PUXAR" }));

    await waitFor(() =>
      expect(chamadas).toContainEqual({
        url: "/api/comite-de-conduta/casos/c2/reuniao/fila-do-comite/i1",
        method: "POST",
      })
    );
  });

  it("quem o servidor nega vê a recusa, sem lista", async () => {
    respostas[FILA] = { status: 403, corpo: { detail: "Sem acesso a este conteúdo do Canal de Conduta" } };
    render(<FilaDoComite />);

    expect((await screen.findByRole("alert")).textContent).toContain("Sem acesso");
    expect(screen.queryByRole("list")).toBeNull();
  });
});

describe("MINHA VEZ e a fila do Comitê", () => {
  it("quem vê a fila tem o caminho e o aviso do sétimo dia", async () => {
    respostas["/api/comite-de-conduta/minha-vez"] = {
      status: 200,
      corpo: { itens: [], ve_a_fila_do_comite: true, aviso_da_fila_do_comite: "1 gravação espera na fila do Comitê." },
    };
    render(<MinhaVez />);

    const link = await screen.findByRole("link", { name: /FILA DO COMITÊ/ });
    expect(link.getAttribute("href")).toBe("/comite-de-conduta/fila-do-comite");
    expect(link.textContent).toContain("1 gravação espera na fila do Comitê.");
  });

  it("quem não vê a fila não tem o caminho", async () => {
    respostas["/api/comite-de-conduta/minha-vez"] = {
      status: 200,
      corpo: { itens: [], ve_a_fila_do_comite: false, aviso_da_fila_do_comite: null },
    };
    render(<MinhaVez />);

    await screen.findByText("Nada depende de você agora.");
    expect(screen.queryByRole("link", { name: /FILA DO COMITÊ/ })).toBeNull();
  });
});
