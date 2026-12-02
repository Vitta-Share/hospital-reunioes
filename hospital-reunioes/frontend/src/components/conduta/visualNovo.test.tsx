/**
 * @vitest-environment jsdom
 */

/**
 * O Comitê de Conduta no design system (issue #2410, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, MINHA VEZ e Casos viram a linha de lista
 * do design system: o selo à esquerda pinta pelo Nível do prazo que o
 * servidor calculou (cinza quando não há prazo), o botão da linha é um verbo
 * curto e os Casos se agrupam pela etapa. Com a chave desligada, as telas
 * ficam como hoje (o retrato de hoje segue em `telas.test.tsx`).
 *
 * O teste afirma `data-nivel` e `data-etapa`, nunca a classe de cor.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MinhaVez } from "./MinhaVez";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/comite-de-conduta",
  useRouter: () => ({ push }),
}));

let respostas: Record<string, unknown>;

beforeEach(() => {
  push.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const chave = Object.keys(respostas).find((k) => url.endsWith(k)) ?? "";
      return { ok: true, status: 200, json: async () => respostas[chave] ?? {} } as Response;
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const ITEM = {
  id: "c1",
  protocolo: "CC-AB12-CD34",
  etapa: "triagem",
  rito: null,
  acao: "Confirmar a triagem",
  prazo_em: null,
  prazo_vencido: false,
  faltam_dias: null,
  nivel_do_prazo: 0,
  rotulo_do_selo: "Sem prazo",
};

describe("MINHA VEZ com o visual novo", () => {
  it("cada linha tem o selo pelo nível do servidor, cinza sem prazo, e um verbo curto no botão", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    respostas = {
      "/minha-vez": {
        itens: [
          {
            ...ITEM,
            id: "c2",
            protocolo: "CC-ZZZZ-0001",
            etapa: "acompanhamento",
            acao: "Verificar se houve retaliação (60 dias)",
            prazo_em: "2026-11-20",
            faltam_dias: -3,
            nivel_do_prazo: 5,
            rotulo_do_selo: "Vencido há 3 dias",
          },
          ITEM,
        ],
      },
    };
    render(<MinhaVez />);

    const lista = await screen.findByRole("list", { name: "O que depende de você" });
    const [vencida, semPrazo] = within(lista).getAllByRole("listitem");

    const selo = vencida.querySelector("[data-nivel]");
    expect(selo?.getAttribute("data-nivel")).toBe("5");
    expect(selo?.textContent).toBe("Vencido há 3 dias");
    expect(within(vencida).getByText("CC-ZZZZ-0001")).toBeTruthy();
    expect(within(vencida).getByText("Acompanhamento · Verificar se houve retaliação (60 dias)")).toBeTruthy();
    expect(within(vencida).getByRole("button", { name: "Verificar" })).toBeTruthy();

    expect(semPrazo.querySelector("[data-nivel]")?.getAttribute("data-nivel")).toBe("0");
    expect(within(semPrazo).getByRole("button", { name: "Confirmar" })).toBeTruthy();
  });

  it("o botão da linha abre o caso", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    respostas = { "/minha-vez": { itens: [ITEM] } };
    render(<MinhaVez />);

    fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/comite-de-conduta/casos/c1"));
  });

  it("com a chave desligada, a linha fica como hoje, sem selo", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    respostas = { "/minha-vez": { itens: [ITEM] } };
    render(<MinhaVez />);

    const lista = await screen.findByRole("list", { name: "O que depende de você" });
    expect(lista.querySelector("[data-nivel]")).toBeNull();
    expect(within(lista).getByRole("link", { name: /CC-AB12-CD34/ })).toBeTruthy();
  });
});
