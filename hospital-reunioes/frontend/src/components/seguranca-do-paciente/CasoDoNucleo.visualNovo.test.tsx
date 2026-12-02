/**
 * @vitest-environment jsdom
 */

/**
 * O caso do Núcleo no cabeçalho do caso do design system (issue #2408, PRD
 * #2342): com a chave ligada, a faixa traz a volta, o protocolo e o selo pelo
 * Nível do prazo do servidor, e abaixo dela a linha de etapas. Com a chave
 * desligada, a tela de hoje. O teste confere `data-nivel` e `data-etapa`.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CasoDoNucleo } from "./CasoDoNucleo";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

const CASO = {
  id: "n7",
  protocolo: "NSP-2026-0007",
  estado: "classificada",
  origem: "ouvidoria",
  relato: "Minha mãe caiu da cama na madrugada e ninguém veio ajudar.",
  justificativa_tecnica: null,
  leito_ou_atendimento: null,
  setor: "Clínica Médica",
  data_ocorrencia: "2026-11-18",
  turno: "noite",
  chegou_ao_paciente: null,
  grave_ou_morte: true,
  criado_em: "2026-11-20T10:00:00+00:00",
  ouvidoria: { estado: "Em análise" },
  prazos: [],
  notificacao_externa: null,
  nivel_do_prazo: 4,
  rotulo_do_selo: "Vence hoje",
};

let corpo: Record<string, unknown> = CASO;

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, status: 200, json: async () => corpo }) as Response),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function faixa(): HTMLElement {
  return document.querySelector("[data-faixa-do-caso]") as HTMLElement;
}

describe("o caso do Núcleo no visual novo (issue #2408)", () => {
  it("abre na faixa com a volta, o protocolo e o selo pelo nível do servidor", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    corpo = CASO;
    render(<CasoDoNucleo id="n7" />);

    await screen.findByText(/Minha mãe caiu da cama/);
    expect(within(faixa()).getByRole("heading", { level: 1, name: "NSP-2026-0007" })).not.toBeNull();
    expect(within(faixa()).getByRole("link", { name: /Notificações/ }).getAttribute("href")).toBe(
      "/seguranca-do-paciente/notificacoes",
    );
    const selos = faixa().querySelectorAll("[data-nivel]");
    expect(selos).toHaveLength(1);
    expect(selos[0].getAttribute("data-nivel")).toBe("4");
  });

  it("a linha de etapas marca onde o caso está", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    corpo = CASO;
    render(<CasoDoNucleo id="n7" />);

    await screen.findByText(/Minha mãe caiu da cama/);
    const etapas = Array.from(document.querySelectorAll<HTMLElement>("[data-etapa]"));
    expect(etapas.map((li) => li.dataset.etapa)).toEqual(["feita", "feita", "atual", "pendente"]);
  });

  it("o backend da versão anterior, sem o nível, deixa o selo cinza", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    corpo = { ...CASO, nivel_do_prazo: undefined, rotulo_do_selo: undefined };
    render(<CasoDoNucleo id="n7" />);

    await screen.findByText(/Minha mãe caiu da cama/);
    const selo = faixa().querySelector("[data-nivel]") as HTMLElement;
    expect(selo.getAttribute("data-nivel")).toBe("0");
    expect(selo.textContent).toBe("Classificada");
  });

  it("com a chave desligada, a tela fica como hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    corpo = CASO;
    render(<CasoDoNucleo id="n7" />);

    await screen.findByText(/Minha mãe caiu da cama/);
    expect(faixa()).toBeNull();
    expect(document.querySelector("[data-etapa]")).toBeNull();
    expect(screen.getByTestId("selo-veio-da-ouvidoria")).not.toBeNull();
  });
});
