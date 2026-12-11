/**
 * @vitest-environment jsdom
 */

/**
 * A fila "A notificar na Anvisa" e a Ficha do Notivisa (issue #2535).
 *
 * A fila mostra os casos na ordem do servidor (a do prazo legal) e leva à
 * ficha. A ficha mostra as seções na ordem do servidor, com as palavras do
 * Notivisa, o Copiar em cada resposta e, no campo que falta, quem traz.
 * Gravar o número do Notivisa avisa que o caso saiu da fila.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FichaDoNotivisa } from "./FichaDoNotivisa";
import { FilaDoNotivisa } from "./FilaDoNotivisa";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "token-de-teste" } },
      }),
    },
  }),
}));

let corpo: unknown;
const chamadas: { url: string; init?: RequestInit }[] = [];
const copiados: string[] = [];

beforeEach(() => {
  chamadas.length = 0;
  copiados.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, init });
      return { ok: true, status: 200, json: async () => corpo } as Response;
    }),
  );
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (texto: string) => void copiados.push(texto) },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const TIPO = "Por favor, indique qual incidente / evento adverso ocorreu:";
const RELATO = "Descreva um breve relato do incidente ocorrido:";
const PERIODO = "Em que período ocorreu o incidente / evento adverso?";

function campo(pergunta: string, resposta: string | null, extra: Record<string, unknown> = {}) {
  return {
    rotulo: pergunta,
    pergunta,
    resposta,
    opcoes: [],
    obrigatorio: true,
    quem_traz: null,
    ...extra,
  };
}

const FICHA = {
  caso: {
    id: "caso-1",
    protocolo: "NSP-2026-0007",
    prazo_legal: "2026-11-20T15:00:00+00:00",
    estado: "pendente",
    numero_notivisa: null,
    faixa: "D",
  },
  secoes: [
    {
      numero: 1,
      titulo: "Classificação do tipo de incidente / evento adverso",
      campos: [
        campo(TIPO, "Queda do paciente"),
        campo("Tipo de queda", "Escorregar"),
        campo(RELATO, "O paciente escorregou no banheiro."),
      ],
    },
    {
      numero: 2,
      titulo: "Consequências para o Paciente",
      campos: [campo("Selecione o grau do dano", "Leve")],
    },
    {
      numero: 4,
      titulo: "Características do Incidente / Evento Adverso",
      campos: [campo(PERIODO, null, { quem_traz: "Ouvidoria" })],
    },
  ],
};

describe("a fila A notificar na Anvisa", () => {
  it("mostra os casos na ordem do servidor, com o prazo legal, e leva à ficha", async () => {
    corpo = {
      fila: [
        {
          id: "a",
          protocolo: "NSP-2026-0002",
          prazo_legal: "2026-11-20T15:00:00+00:00",
          faixa: "A",
          tipo: null,
        },
        {
          id: "b",
          protocolo: "NSP-2026-0009",
          prazo_legal: "2026-12-15T15:00:00+00:00",
          faixa: "D",
          tipo: "Queda",
        },
      ],
    };
    render(<FilaDoNotivisa />);

    const itens = await screen.findAllByRole("listitem");
    expect(itens.map((i) => within(i).getByRole("link").textContent)).toEqual([
      expect.stringContaining("NSP-2026-0002"),
      expect.stringContaining("NSP-2026-0009"),
    ]);
    expect(itens[0].textContent).toContain("20/11/2026, 12:00");
    expect(within(itens[1]).getByRole("link").getAttribute("href")).toBe("/seguranca-do-paciente/notivisa/b");
    expect(chamadas[0].url).toContain("/api/nsp/notivisa");
  });
});

describe("a Ficha do Notivisa", () => {
  it("segue a ordem e as palavras do Notivisa e tem Copiar em cada texto", async () => {
    corpo = FICHA;
    render(<FichaDoNotivisa id="caso-1" />);

    const secoes = await screen.findAllByRole("region");
    expect(secoes.map((s) => s.getAttribute("aria-label"))).toEqual([
      "1. Classificação do tipo de incidente / evento adverso",
      "2. Consequências para o Paciente",
      "4. Características do Incidente / Evento Adverso",
    ]);
    const perguntas = within(secoes[0])
      .getAllByRole("listitem")
      .map((li) => li.textContent ?? "");
    expect(perguntas[0]).toContain(TIPO);
    expect(perguntas[1]).toContain("Tipo de queda");
    expect(perguntas[2]).toContain(RELATO);

    const botoes = screen.getAllByRole("button", { name: /^Copiar / });
    expect(botoes.map((b) => b.getAttribute("aria-label"))).toEqual([
      `Copiar ${TIPO}`,
      "Copiar Tipo de queda",
      `Copiar ${RELATO}`,
      "Copiar Selecione o grau do dano",
    ]);
    fireEvent.click(screen.getByRole("button", { name: `Copiar ${RELATO}` }));
    await waitFor(() => expect(copiados).toEqual(["O paciente escorregou no banheiro."]));
  });

  it("o campo que falta mostra quem deve trazê-lo, sem Copiar", async () => {
    corpo = FICHA;
    render(<FichaDoNotivisa id="caso-1" />);

    const secao = await screen.findByRole("region", {
      name: "4. Características do Incidente / Evento Adverso",
    });
    expect(secao.textContent).toContain("Falta. Quem traz: Ouvidoria");
    expect(within(secao).queryByRole("button", { name: /^Copiar / })).toBeNull();
  });

  it("gravar o número do Notivisa avisa que o caso saiu da fila", async () => {
    corpo = FICHA;
    render(<FichaDoNotivisa id="caso-1" />);
    await screen.findAllByRole("region");

    corpo = {
      id: "caso-1",
      numero_notivisa: "2026.11.000123",
      estado: "enviada",
    };
    fireEvent.change(screen.getByLabelText("Cole o número que o Notivisa deu à notificação."), {
      target: { value: "2026.11.000123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Gravar o número" }));

    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent",
      "Notificação registrada com o número 2026.11.000123. O caso saiu da fila.",
    );
    const envio = chamadas.find((c) => c.init?.method === "POST");
    expect(envio?.url).toContain("/api/nsp/notivisa/caso-1/numero");
    expect(JSON.parse(String(envio?.init?.body))).toEqual({
      numero: "2026.11.000123",
    });
  });

  it("o caso da faixa A que voltou com as seções 5 a 10 sai da fila pelo botão do complemento", async () => {
    corpo = {
      ...FICHA,
      caso: { ...FICHA.caso, faixa: "A", estado: "enviada", numero_notivisa: "2026.11.000123", complemento_pendente: true },
    };
    render(<FichaDoNotivisa id="caso-1" />);

    fireEvent.click(await screen.findByRole("button", { name: "Seções 5 a 10 enviadas" }));

    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent",
      "Seções 5 a 10 enviadas. O caso saiu da fila.",
    );
    const envio = chamadas.find((c) => c.init?.method === "POST");
    expect(envio?.url).toContain("/api/nsp/notivisa/caso-1/complemento");
  });
});
