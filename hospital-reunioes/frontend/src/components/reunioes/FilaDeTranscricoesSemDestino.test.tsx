/**
 * @vitest-environment jsdom
 */

/**
 * A fila Transcrições sem destino (issue #2599, ADR 0114): só data, hora,
 * duração e título; a sugestão pelo horário com Puxar; Escolher outra só entre
 * as agendadas de quem olha; Juntar e refazer a Ata só na segunda gravação
 * ainda não validada; Descartar pede confirmação.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FilaDeTranscricoesSemDestino } from "./FilaDeTranscricoesSemDestino";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

const TARDE = { id_reuniao: "REU-TARDE", titulo: "Comissão de Farmácia", data: "2026-12-09", hora_inicio: "14:30:00" };
const OUTRA = { id_reuniao: "REU-OUTRA", titulo: "Escala da UTI", data: "2026-12-10", hora_inicio: "09:00:00" };

const ITEM = {
  id: 7,
  data: "2026-12-09",
  hora: "14:20:00",
  duracao_minutos: 42.5,
  titulo: "Farmácia sem código",
  expira_em: "2026-12-24T14:20:00-03:00",
  sugestao: TARDE,
  segunda_gravacao: null,
};

let fila: Record<string, unknown>;
let chamadas: { url: string; init?: RequestInit }[] = [];

beforeEach(() => {
  chamadas = [];
  fila = { itens: [ITEM], reunioes_agendadas: [TARDE, OUTRA] };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, init });
      if (init?.method === "POST") {
        fila = { itens: [], reunioes_agendadas: [OUTRA] };
        return { ok: true, status: 200, json: async () => ({ id_reuniao: "REU-TARDE" }) } as unknown as Response;
      }
      return { ok: true, status: 200, json: async () => fila } as unknown as Response;
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function posts() {
  return chamadas
    .filter((c) => c.init?.method === "POST")
    .map((c) => ({ url: c.url, corpo: c.init?.body ? JSON.parse(String(c.init.body)) : null }));
}

describe("Transcrições sem destino", () => {
  it("mostra data, hora, duração e título da gravação", async () => {
    render(<FilaDeTranscricoesSemDestino />);

    const item = await screen.findByRole("listitem", { name: "Farmácia sem código" });
    expect(item.textContent).toContain("09/12/2026 · 14:20 · 43 min");
  });

  it("sugere a Reunião pelo horário e Puxar leva para ela", async () => {
    render(<FilaDeTranscricoesSemDestino />);

    const item = await screen.findByRole("listitem", { name: "Farmácia sem código" });
    expect(item.textContent).toContain("Sugestão pelo horário: Comissão de Farmácia, 09/12/2026 às 14:30");
    fireEvent.click(within(item).getByRole("button", { name: "Puxar" }));

    await waitFor(() =>
      expect(posts()).toEqual([{ url: "/api/transcricoes-sem-destino/7/puxar", corpo: { id_reuniao: "REU-TARDE" } }]),
    );
    expect(await screen.findByRole("link", { name: "Abrir a Reunião" })).toHaveProperty(
      "href",
      expect.stringContaining("/reunioes/REU-TARDE"),
    );
  });

  it("Escolher outra Reunião lista só as agendadas que vieram do servidor", async () => {
    render(<FilaDeTranscricoesSemDestino />);

    const item = await screen.findByRole("listitem", { name: "Farmácia sem código" });
    fireEvent.click(within(item).getByRole("button", { name: "Escolher outra Reunião" }));
    fireEvent.click(within(item).getByLabelText(/Reunião agendada sua/));
    const opcoes = (await screen.findAllByRole("option")).map((o) => o.textContent);
    expect(opcoes).toEqual(["Comissão de Farmácia, 09/12/2026 às 14:30", "Escala da UTI, 10/12/2026 às 09:00"]);

    fireEvent.click(screen.getByRole("option", { name: "Escala da UTI, 10/12/2026 às 09:00" }));
    fireEvent.click(within(item).getByRole("button", { name: "Puxar para esta Reunião" }));

    await waitFor(() =>
      expect(posts()).toEqual([{ url: "/api/transcricoes-sem-destino/7/puxar", corpo: { id_reuniao: "REU-OUTRA" } }]),
    );
  });

  it("Criar Reunião com esta Transcrição manda o título", async () => {
    render(<FilaDeTranscricoesSemDestino />);

    const item = await screen.findByRole("listitem", { name: "Farmácia sem código" });
    fireEvent.click(within(item).getByRole("button", { name: "Criar Reunião com esta Transcrição" }));
    fireEvent.change(within(item).getByRole("textbox"), { target: { value: "Farmácia extra" } });
    fireEvent.click(within(item).getByRole("button", { name: "Criar Reunião" }));

    await waitFor(() =>
      expect(posts()).toEqual([
        { url: "/api/transcricoes-sem-destino/7/criar-reuniao", corpo: { titulo: "Farmácia extra" } },
      ]),
    );
  });

  it("Juntar e refazer a Ata só aparece na segunda gravação", async () => {
    fila = { itens: [{ ...ITEM, segunda_gravacao: OUTRA }], reunioes_agendadas: [] };
    render(<FilaDeTranscricoesSemDestino />);

    const item = await screen.findByRole("listitem", { name: "Farmácia sem código" });
    fireEvent.click(within(item).getByRole("button", { name: "Juntar e refazer a Ata" }));

    await waitFor(() =>
      expect(posts()).toEqual([{ url: "/api/transcricoes-sem-destino/7/juntar", corpo: { id_reuniao: "REU-OUTRA" } }]),
    );
  });

  it("sem segunda gravação o Juntar não aparece", async () => {
    render(<FilaDeTranscricoesSemDestino />);

    const item = await screen.findByRole("listitem", { name: "Farmácia sem código" });
    expect(within(item).queryByRole("button", { name: "Juntar e refazer a Ata" })).toBeNull();
  });

  it("Descartar pede confirmação antes de apagar", async () => {
    render(<FilaDeTranscricoesSemDestino />);

    const item = await screen.findByRole("listitem", { name: "Farmácia sem código" });
    fireEvent.click(within(item).getByRole("button", { name: "Descartar" }));
    expect(posts()).toEqual([]);
    fireEvent.click(within(item).getByRole("button", { name: "Confirmar descarte" }));

    await waitFor(() => expect(posts()).toEqual([{ url: "/api/transcricoes-sem-destino/7/descartar", corpo: null }]));
  });
});
