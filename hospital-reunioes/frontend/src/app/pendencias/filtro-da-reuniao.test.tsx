/**
 * @vitest-environment jsdom
 */

/**
 * Pendências da Reunião (issue #2331).
 *
 * O botão "Ver Pendências" da Reunião abre `/pendencias?reuniao=<id>`. A Lista
 * e o Kanban leem `reuniao` da URL, pedem ao `GET /pendencias` só as daquela
 * Reunião (`id_reuniao`, que a API já aceita e aplica dentro do recorte da ADR
 * 0098) e mostram a etiqueta removível com o código da Reunião. O alternador
 * Lista/Kanban leva todos os filtros da URL. As duas telas montam de verdade;
 * só a rede, a sessão e a navegação são dublês.
 */

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TopoDasPendencias } from "@/components/pendencias/modulo/TopoDasPendencias";
import { ToastProvider } from "@/components/ui/Toast";

import ListaPage from "./page";
import KanbanPage from "./kanban/page";
import ConcluidasPage from "./concluidas/page";

const navegacao = vi.hoisted(() => ({
  params: new URLSearchParams(),
  caminho: "/pendencias",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: navegacao.replace }),
  useSearchParams: () => navegacao.params,
  usePathname: () => navegacao.caminho,
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: { id: "P_FACIL", nome_completo: "Facilitador", access_profile: "regular" },
    loading: false,
    error: null,
  }),
}));

vi.mock("@/hooks/useFacilitadores", () => ({
  useFacilitadores: () => ({ facilitadores: [], loading: false, error: null }),
}));

vi.mock("@/lib/participantes", () => ({
  fetchParticipantesAtivos: async () => [],
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "tok", user: { user_metadata: { role: "coordenador" } } } },
      }),
    },
  }),
}));

/** Guarda cada `GET /api/pendencias` que a tela fez, já como query lida. */
function servir() {
  const consultas: URLSearchParams[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.startsWith("/api/pendencias") && !url.startsWith("/api/pendencias/")) {
        consultas.push(new URLSearchParams(url.split("?")[1] ?? ""));
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "X-Total-Count": "0" }),
        json: async () => [],
      } as unknown as Response;
    }),
  );
  return consultas;
}

const TELAS = [
  { nome: "Lista", Pagina: ListaPage, caminho: "/pendencias", outra: "Kanban", caminhoDaOutra: "/pendencias/kanban" },
  { nome: "Kanban", Pagina: KanbanPage, caminho: "/pendencias/kanban", outra: "Lista", caminhoDaOutra: "/pendencias" },
];

beforeEach(() => {
  navegacao.params = new URLSearchParams();
  navegacao.replace.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe.each(TELAS)("$nome com o filtro da Reunião", ({ Pagina, caminho, outra, caminhoDaOutra }) => {
  function montar(query: string) {
    navegacao.params = new URLSearchParams(query);
    return render(
      <ToastProvider>
        <Pagina />
      </ToastProvider>,
    );
  }

  it("pede só as Pendências da Reunião e mostra a etiqueta com o código dela", async () => {
    const consultas = servir();
    montar("reuniao=A1142");

    await waitFor(() => expect(consultas.length).toBeGreaterThan(0));
    expect(consultas.every((q) => q.get("id_reuniao") === "A1142")).toBe(true);
    expect(await screen.findByText("Reunião A1142")).toBeTruthy();
  });

  it("sem a Reunião na URL não filtra nem mostra etiqueta", async () => {
    const consultas = servir();
    montar("");

    await waitFor(() => expect(consultas.length).toBeGreaterThan(0));
    expect(consultas.some((q) => q.has("id_reuniao"))).toBe(false);
    // A etiqueta sem código ainda tem o botão de tirar: o nome acessível dele
    // existe com o código vazio, o texto "Reunião " não (o testing-library corta o espaço).
    expect(screen.queryByRole("button", { name: /^Tirar o filtro da Reunião/ })).toBeNull();
  });

  it("tirar a etiqueta volta a pedir todas e tira a Reunião da URL, mantendo o resto", async () => {
    const consultas = servir();
    montar("reuniao=A1142&prazo_de=2026-11-01");
    await screen.findByText("Reunião A1142");

    const antes = consultas.length;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Tirar o filtro da Reunião A1142" }));
    });

    await waitFor(() => expect(consultas.length).toBeGreaterThan(antes));
    expect(consultas[consultas.length - 1].has("id_reuniao")).toBe(false);
    expect(screen.queryByText("Reunião A1142")).toBeNull();
    expect(navegacao.replace).toHaveBeenCalledWith(`${caminho}?prazo_de=2026-11-01`, { scroll: false });
  });

  it("Limpar Filtros tira a Reunião junto", async () => {
    const consultas = servir();
    montar("reuniao=A1142");
    await screen.findByText("Reunião A1142");

    const antes = consultas.length;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Limpar Filtros" }));
    });

    await waitFor(() => expect(consultas.length).toBeGreaterThan(antes));
    expect(consultas[consultas.length - 1].has("id_reuniao")).toBe(false);
    expect(screen.queryByText("Reunião A1142")).toBeNull();
    expect(navegacao.replace).toHaveBeenCalledWith(caminho);
  });

  it(`o botão ${outra} leva todos os filtros da URL`, async () => {
    servir();
    const filtros =
      "reuniao=A1142&status=PENDENTE&responsavel=P1&setor=UTI&facilitador=F1" +
      "&prazo_de=2026-11-01&prazo_ate=2026-12-01&criticas=true";
    montar(filtros);
    await screen.findByText("Reunião A1142");

    const href = screen.getByRole("link", { name: outra }).getAttribute("href") ?? "";
    const [destino, query] = href.split("?");
    expect(destino).toBe(caminhoDaOutra);
    const levados = new URLSearchParams(query);
    expect(Object.fromEntries(levados)).toEqual({
      reuniao: "A1142",
      status: "PENDENTE",
      responsavel: "P1",
      setor: "UTI",
      facilitador: "F1",
      prazo_de: "2026-11-01",
      prazo_ate: "2026-12-01",
      criticas: "true",
    });
  });
});

/**
 * Com a chave do visual novo (issue #2406), as três abas leem a mesma
 * Reunião da URL, mostram a mesma etiqueta na barra e as abas do topo levam
 * todos os filtros. Quem chega pela Reunião vê todas dela, não só as do seu
 * nome.
 */
const ABAS_DO_VISUAL_NOVO = [
  { nome: "Lista", Pagina: ListaPage, caminho: "/pendencias" },
  { nome: "Quadro", Pagina: KanbanPage, caminho: "/pendencias/kanban" },
  { nome: "Concluídas", Pagina: ConcluidasPage, caminho: "/pendencias/concluidas" },
];

describe.each(ABAS_DO_VISUAL_NOVO)("$nome no visual novo com o filtro da Reunião", ({ Pagina, caminho }) => {
  function montarNovo(query: string) {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    vi.stubGlobal(
      "matchMedia",
      vi.fn((consulta: string) => ({ matches: false, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    navegacao.params = new URLSearchParams(query);
    navegacao.caminho = caminho;
    return render(
      <ToastProvider>
        <TopoDasPendencias />
        <Pagina />
      </ToastProvider>,
    );
  }

  it("pede todas as Pendências da Reunião e mostra a etiqueta com o código dela", async () => {
    const consultas = servir();
    montarNovo("reuniao=A1142");

    await waitFor(() => expect(consultas.length).toBeGreaterThan(0));
    expect(consultas.every((q) => q.get("id_reuniao") === "A1142")).toBe(true);
    expect(consultas.some((q) => q.has("responsavel_id"))).toBe(false);
    expect(await screen.findByText("Reunião A1142")).toBeTruthy();
  });

  it("tirar a etiqueta volta a pedir sem a Reunião e tira ela da URL, mantendo o resto", async () => {
    const consultas = servir();
    montarNovo("reuniao=A1142&prazo_de=2026-11-01");
    await screen.findByText("Reunião A1142");

    const antes = consultas.length;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Tirar o filtro da Reunião A1142" }));
    });

    await waitFor(() => expect(consultas.length).toBeGreaterThan(antes));
    expect(consultas[consultas.length - 1].has("id_reuniao")).toBe(false);
    expect(navegacao.replace).toHaveBeenLastCalledWith(`${caminho}?prazo_de=2026-11-01&de=todas`, { scroll: false });
  });

  it("as abas do topo levam todos os filtros da URL", async () => {
    servir();
    const filtros = "reuniao=A1142&facilitador=F1&prazo_de=2026-11-01&prazo_ate=2026-12-01&criticas=true";
    montarNovo(filtros);
    await screen.findByText("Reunião A1142");

    for (const [aba, destino] of [
      ["Lista", "/pendencias"],
      ["Quadro", "/pendencias/kanban"],
      ["Concluídas", "/pendencias/concluidas"],
    ]) {
      const href = screen.getByRole("link", { name: new RegExp(`^${aba}`) }).getAttribute("href") ?? "";
      const [caminhoDaAba, query] = href.split("?");
      expect(caminhoDaAba).toBe(destino);
      expect(Object.fromEntries(new URLSearchParams(query))).toEqual({
        reuniao: "A1142",
        facilitador: "F1",
        prazo_de: "2026-11-01",
        prazo_ate: "2026-12-01",
        criticas: "true",
      });
    }
  });
});
