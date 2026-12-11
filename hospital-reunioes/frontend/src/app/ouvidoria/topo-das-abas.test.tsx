/**
 * @vitest-environment jsdom
 */

/**
 * Triagem de e-mail, Pontos de escuta e Prazos abrem com o mesmo topo do
 * módulo (issue #2407): a faixa, os números e as abas com a aba da rota
 * marcada. Com a chave desligada, o topo de hoje continua.
 */

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import PontosDeEscutaPage from "./pontos/page";
import PrazosDaOuvidoriaPage from "./prazos/page";
import TriagemDeEmailPage from "./triagem-email/page";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: { id: "p1", perfil_ouvidoria: "diretoria_executiva" },
    loading: false,
  }),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/ouvidoria",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const u = String(url);
      const corpo = u.includes("/setores")
        ? []
        : u.includes("/protocolos")
        ? { protocolos: [] }
        : u.includes("/triagem-email")
          ? { emails: [] }
          : u.includes("/pontos")
            ? { pontos: [] }
            : u.includes("/prazos")
              ? { prazos: [] }
              : u.includes("/feriados")
                ? { feriados: [] }
                : {};
      return { ok: true, status: 200, json: async () => corpo } as Response;
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe.each([
  ["Triagem de e-mail", TriagemDeEmailPage, "/ouvidoria/triagem-email"],
  ["Pontos de escuta", PontosDeEscutaPage, "/ouvidoria/pontos"],
  ["Tabela de prazos", PrazosDaOuvidoriaPage, "/ouvidoria/prazos"],
])("%s", (titulo, Pagina, rota) => {
  it("com a chave ligada, abre com a faixa do módulo e a aba da rota marcada", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    render(<Pagina />);
    const titulo1 = await screen.findByRole("heading", { level: 1, name: titulo });
    const faixa = titulo1.closest("[data-faixa-do-topo]") as HTMLElement;
    expect(within(faixa).getByText("Ouvidoria").hasAttribute("data-sobre")).toBe(true);
    const abas = await screen.findByRole("navigation", { name: "Telas da Ouvidoria" });
    expect(within(abas).getByRole("link", { current: "page" }).getAttribute("href")).toBe(rota);
    expect(await screen.findAllByText("Respondidos no prazo em 90 dias")).toHaveLength(1);
    expect(document.querySelectorAll("[data-cartao-de-numero]")).toHaveLength(4);
  });

  it("com a chave desligada, sem a faixa do módulo", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    render(<Pagina />);
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(titulo);
    expect(document.querySelector("[data-faixa-do-topo]")).toBeNull();
  });
});
