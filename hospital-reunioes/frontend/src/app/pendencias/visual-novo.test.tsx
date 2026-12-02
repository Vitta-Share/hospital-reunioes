/**
 * @vitest-environment jsdom
 */

/**
 * Pendências em lista e o Kanban no celular (issue #2406, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, a Lista deixa a tabela larga e vira a
 * linha de lista do design system, em grupos pela etapa, com o selo pintado
 * pelo Nível do prazo que o servidor calculou; o Kanban fica em colunas a
 * partir de 768 px e vira lista abaixo disso; no celular os filtros ficam
 * atrás do botão "Filtros". Com a chave desligada, as duas telas ficam como
 * hoje (o retrato abaixo). As telas montam de verdade; só a rede, a sessão, a
 * navegação e a largura da tela são dublês.
 */

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { Pendencia } from "@/types";

import ListaPage from "./page";
import KanbanPage from "./kanban/page";

const navegacao = vi.hoisted(() => ({
  params: new URLSearchParams(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: navegacao.replace }),
  useSearchParams: () => navegacao.params,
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
  fetchParticipantesAtivos: async () => [{ id: "P_1", nome_completo: "Maria da Silva", setor: "UTI" }],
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

type ComNivel = Pendencia & { nivel_do_prazo?: number | null; rotulo_do_selo?: string | null };

const PENDENCIAS: ComNivel[] = [
  {
    id_acao: "AC_1",
    id_reuniao: "A1142",
    descricao_acao: "Revisar a escala do plantão",
    responsavel_id: "P_1",
    responsavel_nome: "Maria da Silva",
    prazo: "2026-11-20",
    status: "PENDENTE",
    situacao: "ATRASADO",
    atrasada: true,
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 11 dias",
  },
  {
    id_acao: "AC_2",
    id_reuniao: "A1142",
    descricao_acao: "Trocar o carrinho de emergência",
    responsavel_id: "P_1",
    responsavel_nome: "Maria da Silva",
    prazo: "2026-12-01",
    status: "EM_PROGRESSO",
    situacao: "EM_PROGRESSO",
    nivel_do_prazo: 4,
    rotulo_do_selo: "Vence hoje",
  },
  {
    id_acao: "AC_3",
    descricao_acao: "Combinar o treinamento da equipe",
    responsavel_id: "P_1",
    responsavel_nome: "Maria da Silva",
    status: "PENDENTE",
    situacao: "PENDENTE",
    nivel_do_prazo: 0,
    rotulo_do_selo: "Sem prazo",
  },
  {
    id_acao: "AC_4",
    descricao_acao: "Entregar o relatório da comissão",
    responsavel_id: "P_1",
    responsavel_nome: "Maria da Silva",
    prazo: "2026-11-10",
    status: "CONCLUIDO",
    situacao: "CONCLUIDO",
    nivel_do_prazo: 1,
    rotulo_do_selo: "Concluída",
  },
  {
    id_acao: "AC_5",
    descricao_acao: "Pendência aberta sozinha, sem o nível",
    responsavel_id: "P_1",
    responsavel_nome: "Maria da Silva",
    status: "PENDENTE",
    situacao: "PENDENTE",
  },
];

function servir() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      headers: new Headers({ "X-Total-Count": String(PENDENCIAS.length) }),
      json: async () => (url.startsWith("/api/pendencias?") ? PENDENCIAS : []),
    })) as unknown as typeof fetch,
  );
}

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, dublado. */
function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+(?:\.\d+)?)px/.exec(consulta);
      const minimo = /min-width:\s*(\d+(?:\.\d+)?)px/.exec(consulta);
      const matches =
        (maximo ? largura <= Number(maximo[1]) : true) && (minimo ? largura >= Number(minimo[1]) : true);
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

async function montar(Pagina: () => React.ReactElement): Promise<HTMLElement> {
  const { container } = render(
    <ToastProvider>
      <Pagina />
    </ToastProvider>,
  );
  await screen.findAllByText("Revisar a escala do plantão");
  await act(async () => {
    await Promise.resolve();
  });
  return container;
}

const TELAS = [
  { nome: "Lista", Pagina: ListaPage },
  { nome: "Kanban", Pagina: KanbanPage },
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T12:00:00-03:00"));
  navegacao.params = new URLSearchParams();
  navegacao.replace.mockReset();
  servir();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** O selo de cada pendência, pelo título da linha: o nível que ele pinta. */
function nivelDoSelo(titulo: string): string | undefined {
  const linha = screen.getByTitle(titulo).closest("li");
  return linha?.querySelector<HTMLElement>("[data-nivel]")?.dataset.nivel;
}

function etapasDosGrupos(container: HTMLElement): (string | undefined)[] {
  return [...container.querySelectorAll<HTMLElement>("[data-etapa]")].map((cabecalho) => cabecalho.dataset.etapa);
}

describe("Lista com a chave ligada", () => {
  it.each([
    ["no computador", 1440],
    ["no celular", 390],
  ])("vira a linha de lista em grupos pela etapa %s, sem a tabela", async (_, largura) => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(largura);
    const container = await montar(ListaPage);

    expect(container.querySelector("table")).toBeNull();
    expect(etapasDosGrupos(container)).toEqual(["aguarda-comecar", "em-andamento", "encerrado"]);
    const aComecar = screen.getByRole("list", { name: "A começar" });
    expect(within(aComecar).getAllByRole("listitem")).toHaveLength(3);
  });

  it("o selo pinta pelo nível do prazo do servidor, e fica cinza sem ele", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await montar(ListaPage);

    expect(nivelDoSelo("Revisar a escala do plantão")).toBe("5");
    expect(nivelDoSelo("Trocar o carrinho de emergência")).toBe("4");
    expect(nivelDoSelo("Combinar o treinamento da equipe")).toBe("0");
    expect(nivelDoSelo("Entregar o relatório da comissão")).toBe("1");
    expect(nivelDoSelo("Pendência aberta sozinha, sem o nível")).toBe("0");
    expect(screen.getByTitle("Vencido há 11 dias")).toBeTruthy();
  });

  it("o vencido vem primeiro no grupo, e o botão da linha abre a pendência", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await montar(ListaPage);

    const aComecar = screen.getByRole("list", { name: "A começar" });
    const [primeira] = within(aComecar).getAllByRole("listitem");
    expect(within(primeira).getByTitle("Revisar a escala do plantão")).toBeTruthy();

    const naoVencida = screen.getByTitle("Combinar o treinamento da equipe").closest("li") as HTMLElement;
    const abrir = within(naoVencida).getByRole("button", { name: "Abrir" });
    expect(abrir.dataset.acao).toBe("contorno");
    await act(async () => {
      fireEvent.click(abrir);
    });
    expect(await screen.findByText("AC_3")).toBeTruthy();
    // No detalhe, a situação é a etiqueta do design system, sem ponta redonda.
    const situacao = screen.getByText("PENDENTE").closest<HTMLElement>("[data-tom]");
    expect(situacao).not.toBeNull();
    expect(situacao?.className ?? "").not.toContain("rounded-full");
  });
});

describe("Kanban com a chave ligada", () => {
  it.each([768, 1440])("mostra as colunas em %i px, com o cabeçalho pela etapa e o selo pelo prazo", async (largura) => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(largura);
    const container = await montar(KanbanPage);

    expect(container.querySelectorAll("[data-coluna]")).toHaveLength(6);
    expect(container.querySelector("ul")).toBeNull();
    expect(etapasDosGrupos(container)).toEqual([
      "aguarda-comecar",
      "em-andamento",
      "neutro",
      "encerrado",
      "encerrado",
      "neutro",
    ]);
    const cartao = screen.getByText("Revisar a escala do plantão").closest("[draggable]") as HTMLElement;
    expect(cartao.querySelector<HTMLElement>("[data-nivel]")?.dataset.nivel).toBe("5");
  });

  it.each([767, 390])("vira lista em %i px, um grupo por coluna com pendência", async (largura) => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(largura);
    const container = await montar(KanbanPage);

    expect(container.querySelector("[data-coluna]")).toBeNull();
    expect(etapasDosGrupos(container)).toEqual(["aguarda-comecar", "em-andamento", "neutro", "encerrado"]);
    expect(nivelDoSelo("Revisar a escala do plantão")).toBe("5");
    expect(nivelDoSelo("Pendência aberta sozinha, sem o nível")).toBe("0");
  });
});

/**
 * O que faz a tela rolar de lado em 390 px: a caixa que rola de lado e a
 * largura fixa maior que a tela.
 */
function rolaDeLado(container: HTMLElement): string[] {
  const achados: string[] = [];
  for (const elemento of container.querySelectorAll<HTMLElement>("[class]")) {
    for (const classe of elemento.getAttribute("class")?.split(/\s+/) ?? []) {
      if (/^overflow-x-(auto|scroll)$/.test(classe)) achados.push(classe);
      const largura = /^(?:min-)?w-\[(\d+)px\]$/.exec(classe);
      if (largura && Number(largura[1]) > 390) achados.push(classe);
    }
  }
  return achados;
}

describe.each(TELAS)("$nome com a chave ligada no celular", ({ Pagina }) => {
  it("os filtros ficam atrás do botão Filtros", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    await montar(Pagina);

    const filtros = screen.getByRole("button", { name: "Filtros" });
    expect(filtros.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: "Limpar Filtros" })).toBeNull();
    expect(screen.queryByText("Facilitador")).toBeNull();

    await act(async () => {
      fireEvent.click(filtros);
    });
    expect(filtros.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "Limpar Filtros" })).toBeTruthy();
  });

  it("nada rola de lado em 390 px, nem com os filtros abertos", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    const container = await montar(Pagina);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    });

    expect(rolaDeLado(container)).toEqual([]);
  });

  it("nenhuma ponta totalmente redonda, fora do avatar", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    navegacao.params = new URLSearchParams("reuniao=A1142&criticas=true");
    const container = await montar(Pagina);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    });

    expect(container.querySelectorAll(".rounded-full")).toHaveLength(0);
  });
});

describe.each(TELAS)("$nome com a chave ligada no computador", ({ Pagina }) => {
  it("mostra os filtros abertos, sem o botão Filtros", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    const container = await montar(Pagina);

    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
    expect(screen.getByRole("button", { name: "Limpar Filtros" })).toBeTruthy();
    expect(container.querySelectorAll(".rounded-full")).toHaveLength(0);
  });
});

describe.each(TELAS)("$nome com a chave desligada", ({ Pagina }) => {
  it.each([
    ["no computador", 1440],
    ["no celular", 390],
  ])("fica como hoje %s", async (_, largura) => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(largura);
    const container = await montar(Pagina);

    expect(container.innerHTML).toMatchSnapshot();
  });
});
