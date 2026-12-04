/**
 * @vitest-environment jsdom
 */

/**
 * Avaliações do QR igual à referência (issue #2407, PRD #2342). Com a chave
 * ligada: topo do módulo com a aba Avaliações marcada, Período em pílula,
 * quatro números, Por nota (de 5 a 1, com o `por_nota` do servidor), Por
 * ponto clicável que filtra a lista, e o cartão da lista com Mostrar, Ponto e
 * Nota. Turno, dia da semana, semana e "% que pediu retorno" saem.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import AvaliacoesPage from "./page";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({ participante: { id: "p1", perfil_ouvidoria: "ouvidor" }, loading: false }),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/ouvidoria/avaliacoes",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const NUMEROS = {
  periodo: "30d",
  intervalo: { inicio: "2026-10-15", fim: "2026-11-13" },
  indicadores: { volume: 5, nota_media: 3.0, pct_4_e_5: 0.4, pct_pediu_retorno: 0.2 },
  por_ponto: [
    { ponto_id: "pt-c", nome: "Centro médico", nota_media: 1.5, volume: 2 },
    { ponto_id: "pt-e", nome: "Emergência adulta", nota_media: 4.0, volume: 3 },
  ],
  por_turno: [{ turno: "manha", rotulo: "Manhã", nota_media: 5.0, volume: 1 }],
  por_dia_da_semana: [{ dia: "seg", rotulo: "Segunda", nota_media: 2.0, volume: 1 }],
  por_semana: [{ semana: "2026-11-02", nota_media: 2.0, volume: 1 }],
  por_nota: [
    { nota: 5, volume: 1 },
    { nota: 4, volume: 1 },
    { nota: 3, volume: 0 },
    { nota: 2, volume: 1 },
    { nota: 1, volume: 2 },
  ],
};

const LISTA = {
  itens: [
    {
      id: "a1",
      ponto_id: "pt-c",
      ponto_nome: "Centro médico",
      nota: 1,
      motivos: [],
      comentario: "Esperei três horas.",
      criada_em: "2026-11-10T12:00:00Z",
      pediu_retorno: false,
      revisar: true,
      revisar_motivo: null,
      revisao_desfecho: null,
      revisao_motivo: null,
      revisada_em: null,
      para_revisar: true,
      caso: null,
    },
  ],
  total: 1,
  pagina: 1,
  por_pagina: 20,
  para_revisar_total: 1,
};

let urls: string[] = [];

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  urls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const u = String(url);
      urls.push(u);
      const ok = (corpo: unknown) => ({ ok: true, status: 200, json: async () => corpo }) as Response;
      if (u.includes("/avaliacoes/numeros")) return ok(NUMEROS);
      if (u.includes("/avaliacoes/para-revisar")) return ok({ total: 1 });
      if (u.includes("/avaliacoes")) return ok(LISTA);
      if (u.includes("/protocolos")) return ok({ protocolos: [] });
      return ok({});
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("com a chave ligada, Avaliações do QR", () => {
  it("abre com a faixa, a situação da nota média e a aba Avaliações marcada", async () => {
    render(<AvaliacoesPage />);
    const titulo = await screen.findByRole("heading", { level: 1, name: "Avaliações do QR" });
    const faixa = titulo.closest("[data-faixa-do-topo]") as HTMLElement;
    await waitFor(() =>
      expect(faixa.textContent).toContain(
        "Nota média 3,0 nos últimos 30 dias. Notas 1 e 2 com comentário entram em Para revisar."
      )
    );
    const abas = screen.getByRole("navigation", { name: "Telas da Ouvidoria" });
    expect(within(abas).getByRole("link", { current: "page" }).getAttribute("href")).toBe("/ouvidoria/avaliacoes");
  });

  it("os quatro números, com Para revisar em vermelho", async () => {
    render(<AvaliacoesPage />);
    await screen.findByText("Esperei três horas.");
    const numeros = document.querySelector("[data-numeros-das-avaliacoes]") as HTMLElement;
    const cartoes = Array.from(numeros.querySelectorAll<HTMLElement>("[data-cartao-de-numero]"));
    expect(cartoes.map((c) => c.textContent)).toEqual(["Avaliações 05", "Nota média 3,0", "Notas 4 e 5 40%", "Para revisar 01"]);
    expect(cartoes[3].dataset.tom).toBe("critico");
  });

  it("Por nota vai de 5 a 1, com as notas 1 e 2 em vermelho e 4 e 5 em verde", async () => {
    render(<AvaliacoesPage />);
    await screen.findByText("Esperei três horas.");
    const linhas = Array.from(document.querySelectorAll<HTMLElement>("[data-nota]"));
    expect(linhas.map((l) => l.dataset.nota)).toEqual(["5", "4", "3", "2", "1"]);
    const cor = (n: number) => (linhas[5 - n].querySelector("[data-barra-da-nota]") as HTMLElement).style.background;
    expect(cor(1)).toBe("var(--cor-critico-solido)");
    expect(cor(5)).toBe("var(--cor-sucesso-solido)");
  });

  it("o clique no ponto filtra a lista por ele", async () => {
    render(<AvaliacoesPage />);
    await screen.findByText("Esperei três horas.");
    fireEvent.click(screen.getByRole("button", { name: /Centro médico/ }));
    await waitFor(() => expect(urls.some((u) => u.includes("ponto_id=pt-c"))).toBe(true));
  });

  it("a lista filtra por Mostrar, e turno, dia da semana, semana e pediu retorno saem", async () => {
    render(<AvaliacoesPage />);
    await screen.findByText("Esperei três horas.");
    fireEvent.click(screen.getByRole("button", { name: /^Mostrar:/ }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Para revisar (1)" }));
    await waitFor(() => expect(urls.some((u) => u.includes("revisar=1") || u.includes("para_revisar"))).toBe(true));
    expect(screen.queryByText("Manhã")).toBeNull();
    expect(screen.queryByText("Segunda")).toBeNull();
    expect(screen.queryByText(/pediu retorno/i)).toBeNull();
  });
});
