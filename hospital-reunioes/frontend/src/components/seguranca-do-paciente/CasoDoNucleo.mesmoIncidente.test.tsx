/**
 * @vitest-environment jsdom
 */

/**
 * O mesmo incidente no caso aberto (issue #2534): o caso principal mostra os
 * relatos de todos os vinculados, o vinculado mostra o link para o principal,
 * e só quem o servidor deixa vincular vê as parecidas e os botões.
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CasoDoNucleo } from "./CasoDoNucleo";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "token-de-teste" } },
      }),
    },
  }),
}));

const CASO = {
  id: "n1",
  protocolo: "NSP-2026-0001",
  estado: "recebida",
  origem: "qr",
  relato: "A paciente caiu ao levantar do leito.",
  leito_ou_atendimento: null,
  setor_id: "setor-1",
  setor: "UTI Adulto",
  data_ocorrencia: "2026-11-10",
  turno: "noite",
  hora_aproximada: null,
  chegou_ao_paciente: "sem_dano",
  grave_ou_morte: null,
  percebido_ou_reclamacao: null,
  criado_em: "2026-11-10T10:00:00+00:00",
  caso_principal: null,
  relatos_do_incidente: [] as unknown[],
  pode_vincular: false,
};

const RELATOS = [
  {
    id: "n2",
    protocolo: "NSP-2026-0002",
    relato: "Encontrei a paciente no chão do quarto.",
    setor: "UTI Adulto",
    data_ocorrencia: "2026-11-10",
    turno: "noite",
  },
  {
    id: "n3",
    protocolo: "NSP-2026-0003",
    relato: "Ouvi um barulho e a paciente estava caída.",
    setor: "UTI Adulto",
    data_ocorrencia: "2026-11-11",
    turno: "manha",
  },
];

const PARECIDA = {
  id: "n4",
  protocolo: "NSP-2026-0004",
  setor: "UTI Adulto",
  data_ocorrencia: "2026-11-10",
  turno: "noite",
  criterios: ["setor", "data", "plantao", "paciente"],
};

let caso: Record<string, unknown>;
const chamadas: { url: string; method: string; body: unknown }[] = [];
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  const method = init?.method ?? "GET";
  chamadas.push({
    url,
    method,
    body: init?.body ? JSON.parse(init.body as string) : undefined,
  });
  const corpo = url.endsWith("/parecidas")
    ? { parecidas: [PARECIDA] }
    : url.endsWith("/vinculo")
      ? { caso_principal: null }
      : caso;
  return { ok: true, status: 200, json: async () => corpo } as Response;
});

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  chamadas.length = 0;
});

afterEach(() => {
  cleanup();
  fetchMock.mockClear();
  vi.unstubAllGlobals();
});

describe("o mesmo incidente no caso", () => {
  it("o caso principal mostra os relatos de todos os vinculados", async () => {
    caso = { ...CASO, relatos_do_incidente: RELATOS };
    render(<CasoDoNucleo id="n1" />);

    const bloco = await screen.findByTestId("relatos-do-incidente");
    expect(bloco.textContent).toContain("Relatos do mesmo incidente");
    for (const relato of RELATOS) {
      expect(bloco.textContent).toContain(relato.protocolo);
      expect(bloco.textContent).toContain(relato.relato);
    }
    expect(screen.getByText(CASO.relato)).toBeTruthy();
  });

  it("o caso vinculado mostra o link para o caso principal", async () => {
    caso = {
      ...CASO,
      caso_principal: { id: "n9", protocolo: "NSP-2026-0009" },
    };
    render(<CasoDoNucleo id="n1" />);

    const link = await screen.findByRole("link", { name: "NSP-2026-0009" });
    expect(link.getAttribute("href")).toBe(
      "/seguranca-do-paciente/notificacoes/n9",
    );
    expect(screen.queryByRole("button", { name: "Desvincular" })).toBeNull();
  });

  it("sem poder vincular, a tela não busca as parecidas nem mostra botão", async () => {
    caso = { ...CASO };
    render(<CasoDoNucleo id="n1" />);

    await screen.findByRole("heading", { name: "NSP-2026-0001" });
    expect(chamadas.some((c) => c.url.endsWith("/parecidas"))).toBe(false);
    expect(screen.queryByTestId("notificacoes-parecidas")).toBeNull();
  });

  it("a Presidência vê as parecidas com o que bateu e junta ao caso aberto", async () => {
    caso = { ...CASO, pode_vincular: true };
    render(<CasoDoNucleo id="n1" />);

    const lista = await screen.findByTestId("notificacoes-parecidas");
    expect(lista.textContent).toContain("NSP-2026-0004");
    expect(lista.textContent).toContain(
      "Bate em: setor, data, plantão, paciente",
    );

    fireEvent.click(screen.getByRole("button", { name: "Juntar a este caso" }));

    await waitFor(() =>
      expect(chamadas).toContainEqual({
        url: "/api/nsp/notificacoes/n4/vinculo",
        method: "PUT",
        body: { caso_principal_id: "n1" },
      }),
    );
    // A juntada sai da lista: um segundo clique voltaria 409.
    await waitFor(() =>
      expect(screen.queryByTestId("notificacoes-parecidas")).toBeNull(),
    );
    expect(
      screen.queryByRole("button", { name: "Juntar a este caso" }),
    ).toBeNull();
  });

  it("a Presidência usa a parecida como principal e desvincula", async () => {
    caso = { ...CASO, pode_vincular: true };
    render(<CasoDoNucleo id="n1" />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Usar como principal" }),
    );
    await waitFor(() =>
      expect(chamadas).toContainEqual({
        url: "/api/nsp/notificacoes/n1/vinculo",
        method: "PUT",
        body: { caso_principal_id: "n4" },
      }),
    );

    cleanup();
    caso = {
      ...CASO,
      pode_vincular: true,
      caso_principal: { id: "n4", protocolo: "NSP-2026-0004" },
    };
    render(<CasoDoNucleo id="n1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Desvincular" }));
    await waitFor(() =>
      expect(chamadas).toContainEqual({
        url: "/api/nsp/notificacoes/n1/vinculo",
        method: "DELETE",
        body: undefined,
      }),
    );
  });
});
