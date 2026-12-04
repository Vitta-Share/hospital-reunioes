/**
 * @vitest-environment jsdom
 */

/**
 * A aba Concluídas de Pendências (issue #2406, o `T.concluidas` do site do
 * diretor). Com a chave do visual novo, a tabela das fechadas, da conclusão
 * mais recente para a mais antiga, com o selo da Entrega que vem do servidor
 * (`entregue_no_prazo`): "No prazo" ou "Fora do prazo"; a cancelada entra
 * com o selo neutro. Sem a chave, a aba não existe e volta para a Lista.
 */

import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { Pendencia } from "@/types";

import ConcluidasPage from "./page";

const navegacao = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: navegacao.replace }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/pendencias/concluidas",
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: { id: "P_FACIL", nome_completo: "Fábio Facilitador", access_profile: "regular" },
    loading: false,
    error: null,
  }),
}));

vi.mock("@/hooks/useFacilitadores", () => ({
  useFacilitadores: () => ({ facilitadores: [], loading: false, error: null }),
}));

vi.mock("@/lib/participantes", () => ({ fetchParticipantesAtivos: async () => [] }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "tok", user: { user_metadata: {} } } } }) },
  }),
}));

const BASE = { responsavel_id: "P_FACIL", responsavel_nome: "Fábio Facilitador" };

const PENDENCIAS: Pendencia[] = [
  {
    ...BASE,
    id_acao: "AC_1",
    descricao_acao: "Entregar o relatório da comissão",
    prazo: "2026-11-10",
    status: "CONCLUIDO",
    concluida_em: "2026-11-09T12:00:00Z",
    entregue_no_prazo: true,
  },
  {
    ...BASE,
    id_acao: "AC_2",
    descricao_acao: "Trocar o carrinho de emergência",
    prazo: "2026-11-10",
    status: "CONCLUIDO",
    concluida_em: "2026-11-25T12:00:00Z",
    entregue_no_prazo: false,
  },
  {
    ...BASE,
    id_acao: "AC_3",
    descricao_acao: "Comprar o monitor novo",
    prazo: "2026-11-30",
    status: "CANCELADO",
    concluida_em: "2026-11-20T12:00:00Z",
  },
  {
    ...BASE,
    id_acao: "AC_4",
    descricao_acao: "Revisar a escala do plantão",
    prazo: "2026-12-10",
    status: "PENDENTE",
  },
];

beforeEach(() => {
  navegacao.replace.mockReset();
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => ({ matches: false, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ "X-Total-Count": String(PENDENCIAS.length) }),
      json: async () => PENDENCIAS,
    })) as unknown as typeof fetch,
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function montar() {
  return render(
    <ToastProvider>
      <ConcluidasPage />
    </ToastProvider>,
  );
}

describe("Concluídas com a chave ligada", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1"));

  it("mostra só as fechadas, da conclusão mais recente para a mais antiga", async () => {
    montar();
    const tabela = await screen.findByRole("table", { name: "Pendências concluídas" });

    expect(within(tabela).getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Pendência",
      "Responsável",
      "Prazo",
      "Entrega",
    ]);
    const titulos = within(tabela)
      .getAllByRole("row")
      .slice(1)
      .map((tr) => within(tr).getAllByRole("button")[0].textContent);
    expect(titulos).toEqual([
      "Trocar o carrinho de emergência",
      "Comprar o monitor novo",
      "Entregar o relatório da comissão",
    ]);
    expect(screen.queryByText("Revisar a escala do plantão")).toBeNull();
  });

  it("o selo da Entrega vem do servidor: no prazo, fora do prazo e a cancelada neutra", async () => {
    montar();
    const tabela = await screen.findByRole("table", { name: "Pendências concluídas" });

    const selos = within(tabela)
      .getAllByRole("row")
      .slice(1)
      .map((tr) => {
        const selo = tr.querySelector<HTMLElement>("[data-nivel]");
        return `${selo?.textContent}:${selo?.dataset.nivel}`;
      });
    expect(selos).toEqual(["Fora do prazo:5", "Cancelada:0", "No prazo:1"]);
  });
});

describe("Concluídas com a chave desligada", () => {
  it("não existe: volta para a Lista de hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    const { container } = montar();
    await act(async () => {
      await Promise.resolve();
    });

    await waitFor(() => expect(navegacao.replace).toHaveBeenCalledWith("/pendencias"));
    expect(container.querySelector("table")).toBeNull();
  });
});
