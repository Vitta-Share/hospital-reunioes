/**
 * @vitest-environment jsdom
 */

/**
 * O caso do Comitê no cabeçalho do caso do design system (issue #2408, PRD
 * #2342): com a chave ligada, a faixa traz a volta, o protocolo e o selo pelo
 * Nível do prazo do servidor, e o trilho do rito vira a linha de etapas. Com a
 * chave desligada, a tela de hoje. O teste confere `data-nivel` e `data-etapa`.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TelaDoCaso } from "./TelaDoCaso";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

vi.mock("next/navigation", () => ({ usePathname: () => "/comite-de-conduta" }));

const CASO = {
  id: "c1",
  protocolo: "CC-AB12-CD34",
  etapa: "encaminhamento",
  rito: "encaminhamento",
  escopo: "fora",
  categoria: "F",
  destino: "dp",
  situacao: "em_andamento",
  prazo_em: "2026-11-27",
  prazo_vencido: false,
  faltam_dias: 4,
  relato: "Meu banco de horas está errado há três meses.",
  papel: "coordenacao",
  trilho: [
    { nome: "Triagem", estado: "concluida" },
    { nome: "Conferência", estado: "atual" },
    { nome: "Encaminhado", estado: "pendente" },
  ],
  o_que_fazer_agora: {
    frase: "Confira e envie a orientação.",
    botao: "ENVIAR ORIENTAÇÃO",
    como_fazer: ["a", "b", "c"],
    acao: "enviar_orientacao",
    bloqueio: null,
  },
  contestacao: null,
  pode_contestar: false,
  prorrogacao: null,
  orientacao: null,
  triagem_em: "2026-11-20T10:00:00+00:00",
  conferida_em: null,
  encerrado_em: null,
  desfecho: null,
  nivel_do_prazo: 3,
  rotulo_do_selo: "Vence em 2 dias",
};

let corpo: Record<string, unknown> = CASO;

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const resposta = url.endsWith("/casos/c1") ? corpo : {};
      return { ok: true, status: 200, json: async () => resposta } as Response;
    }),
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

describe("o caso do Comitê no visual novo (issue #2408)", () => {
  it("abre na faixa com a volta, o protocolo e o selo pelo nível do servidor", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    corpo = CASO;
    render(<TelaDoCaso casoId="c1" />);

    await screen.findByText(CASO.relato);
    expect(within(faixa()).getByRole("heading", { level: 1, name: "CC-AB12-CD34" })).not.toBeNull();
    expect(within(faixa()).getByRole("link", { name: /Casos/ }).getAttribute("href")).toBe("/comite-de-conduta/casos");
    const selos = faixa().querySelectorAll("[data-nivel]");
    expect(selos).toHaveLength(1);
    expect(selos[0].getAttribute("data-nivel")).toBe("3");
    expect(document.querySelectorAll('[data-acao-da-faixa="principal"]')).toHaveLength(0);
  });

  it("o trilho do rito vira a linha de etapas", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    corpo = CASO;
    render(<TelaDoCaso casoId="c1" />);

    await screen.findByText(CASO.relato);
    const etapas = Array.from(document.querySelectorAll<HTMLElement>("[data-etapa]"));
    expect(etapas.map((li) => li.dataset.etapa)).toEqual(["feita", "atual", "pendente"]);
    expect(screen.queryByRole("list", { name: "Trilho do rito" })).toBeNull();
  });

  it("o backend da versão anterior, sem o nível, deixa o selo cinza", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    corpo = { ...CASO, nivel_do_prazo: undefined, rotulo_do_selo: undefined };
    render(<TelaDoCaso casoId="c1" />);

    await screen.findByText(CASO.relato);
    expect(faixa().querySelector("[data-nivel]")?.getAttribute("data-nivel")).toBe("0");
  });

  it("com a chave desligada, a tela fica como hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    corpo = CASO;
    render(<TelaDoCaso casoId="c1" />);

    await screen.findByText(CASO.relato);
    expect(faixa()).toBeNull();
    expect(document.querySelector("[data-etapa]")).toBeNull();
    expect(screen.getByRole("list", { name: "Trilho do rito" })).not.toBeNull();
  });
});
