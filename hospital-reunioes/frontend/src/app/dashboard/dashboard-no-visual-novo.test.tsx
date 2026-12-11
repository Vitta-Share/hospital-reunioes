/**
 * @vitest-environment jsdom
 */

/**
 * O Dashboard no visual novo (issue #2413, PRD #2342, ADR 0118). Com a chave
 * ligada, a tela da referência: a faixa com a frase da conformidade, os quatro
 * cartões com a variação da semana (Atas paradas e Aguardam assinatura abrem a
 * lista), o aviso do Início, as pílulas de Período, Setor e Responsável, as
 * barras no prazo e atrasadas por setor que levam às Pendências do setor, a
 * Evolução semanal da conformidade e o Ranking de 90 dias, só quando o
 * servidor manda. A pizza e o gráfico de cinco situações saem. Com a chave
 * desligada, o painel de hoje.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DashboardPage from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/participantes", () => ({
  fetchParticipantesAtivos: async () => [{ id: "P1", nome_completo: "Rodrigo Sales", setor: "Farmácia" }],
}));

vi.mock("@/components/dashboard/StatusPieChart", () => ({ default: () => <p>Status das Pendências</p> }));
vi.mock("@/components/dashboard/SetorBarChart", () => ({ default: () => null }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({
        data: {
          session: {
            access_token: "token-de-teste",
            user: { id: "auth-user-1", email: "marcos@hsm", user_metadata: { nome: "Marcos" } },
          },
        },
      }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  }),
}));

function setor(nome: string, campos: Record<string, number>) {
  return { setor: nome, pendente: 0, em_progresso: 0, concluido: 0, atrasado: 0, repactuada: 0, ...campos };
}

const ATRASOS = {
  atrasadas: 3,
  repactuacoes_vencidas: 1,
  concluidas_com_atraso: 2,
  atrasos: 6,
  reaberturas: 1,
  rotinas_nao_cumpridas: 0,
};

const SEGUNDAS = ["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"];
const SEMANAS = [74, 76, 75, 79, 78, 80, 79, 82].map((conformidade, i) => ({
  semana: SEGUNDAS[i],
  atrasadas: 10 - i,
  conformidade,
}));

const PAINEL = {
  cards: { atas_paradas: 2, aguardam_assinatura: 2, atrasadas: 7, vencem_em_3_dias: 3, conformidade: 82, ativas: 20 },
  semana_anterior: {
    atas_paradas: 1,
    aguardam_assinatura: 1,
    atrasadas: 6,
    vencem_em_3_dias: 3,
    conformidade: 79,
    ativas: 18,
  },
  situacoes: { pendente: 5, em_progresso: 2, concluido: 9, atrasado: 7, repactuada: 0 },
  por_setor: [
    setor("Qualidade", { pendente: 2 }),
    setor("Farmácia", { atrasado: 3 }),
    setor("Diretoria Assistencial", { pendente: 1, em_progresso: 1, atrasado: 1 }),
    setor("Enfermagem", { atrasado: 2, concluido: 4 }),
  ],
  atas_paradas: [
    {
      id_reuniao: "R9",
      data: "2026-11-20",
      tipo: "Comissão",
      objetivo: "Farmácia e Terapêutica",
      status_ata: "AGUARDANDO_VALIDACAO",
      updated_at: "2026-11-21T10:00:00+00:00",
    },
  ],
  aguardam_assinatura: [
    {
      id_reuniao: "R7",
      data: "2026-11-18",
      tipo: "Gerencial",
      objetivo: "Comissão de Prontuário",
      status_ata: "AGUARDANDO_ASSINATURA",
      updated_at: "2026-11-19T10:00:00+00:00",
    },
  ],
  atrasos_por_setor: [{ setor: "Farmácia", ...ATRASOS }],
  ranking: [
    { responsavel_id: "P1", nome: "Rodrigo Sales", setor: "Farmácia", ...ATRASOS, entregas: 18, no_prazo: 78 },
    { responsavel_id: "P2", nome: "Fernanda Lima", setor: "CCIH", ...ATRASOS, entregas: 21, no_prazo: 100 },
  ] as unknown[] | null,
  // A fotografia antiga, de antes da conformidade, não entra na linha.
  evolucao: [{ semana: "2026-09-28", atrasadas: 11, conformidade: null }, ...SEMANAS],
};

let painelAtual = PAINEL;

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, dublado. */
function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+(?:\.\d+)?)px/.exec(consulta);
      const matches = maximo ? largura <= Number(maximo[1]) : true;
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

function urlsDoPainel(): string[] {
  return vi
    .mocked(fetch)
    .mock.calls.map(([url]) => String(url))
    .filter((url) => url.startsWith("/api/pendencias/painel"));
}

beforeEach(() => {
  painelAtual = PAINEL;
  naLargura(1440);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      let corpo: unknown = [];
      if (url.startsWith("/api/pendencias/painel")) corpo = painelAtual;
      else if (url === "/api/participantes/setores") corpo = ["Farmácia", "Qualidade"];
      return { ok: true, status: 200, json: async () => corpo } as unknown as Response;
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function abrir() {
  const tela = render(<DashboardPage />);
  await screen.findByRole("list", { name: "Pendências abertas por setor" });
  return tela;
}

describe("com a chave desligada", () => {
  it("fica o painel de hoje, com a saudação e a pizza", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    const { container } = render(<DashboardPage />);

    expect(await screen.findByText("Status das Pendências")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: /Olá/ })).toBeTruthy();
    expect(container.querySelector("[data-dashboard-visual-novo]")).toBeNull();
  });
});

describe("com a chave ligada", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  it("abre com a faixa da referência, sem a saudação, sem a pizza e com o aviso do Início", async () => {
    const { container } = await abrir();

    const faixa = container.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(within(faixa).getByText("Reuniões e metas")).toBeTruthy();
    expect(within(faixa).getByRole("heading", { level: 1, name: "Dashboard" })).toBeTruthy();
    expect(
      within(faixa).getByText(
        "Conformidade de 82% nas Pendências das suas Reuniões, 3 pontos acima da semana passada. " +
          "Farmácia concentra 3 dos 6 atrasos.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Olá/)).toBeNull();
    expect(screen.queryByText("Status das Pendências")).toBeNull();
    expect(screen.getByRole("link", { name: "Início" }).getAttribute("href")).toBe("/inicio");
  });

  it("os quatro cartões trazem a variação da semana, e Atas paradas abre a lista dessas Atas", async () => {
    const { container } = await abrir();

    const cartoes = Array.from(container.querySelectorAll("[data-cartao-de-numero]")).map((c) => [
      c.textContent,
      c.querySelector("[data-variacao]")?.getAttribute("data-variacao"),
    ]);
    expect(cartoes).toEqual([
      ["Conformidade 82%+3 pontos na semana", "melhora"],
      ["Vencem em 3 dias 03mesmo número da semana passada", "neutro"],
      ["Atas paradas 02esperam validação ou nomes", "piora"],
      ["Aguardam assinatura 021 a mais que na semana passada", "piora"],
    ]);

    fireEvent.click(screen.getByRole("button", { name: /Atas paradas/ }));
    expect(await screen.findByText("Atas Paradas")).toBeTruthy();
    expect(screen.getByText(/Farmácia e Terapêutica/)).toBeTruthy();
    expect(screen.queryByText(/Comissão de Prontuário/)).toBeNull();
  });

  it("Aguardam assinatura abre a lista das Atas em assinatura", async () => {
    await abrir();

    fireEvent.click(screen.getByRole("button", { name: /Aguardam assinatura/ }));
    expect(await screen.findByText("Aguardam Assinatura")).toBeTruthy();
    expect(screen.getByText(/Comissão de Prontuário/)).toBeTruthy();
    expect(screen.queryByText(/Farmácia e Terapêutica/)).toBeNull();
  });

  it("as barras separam no prazo e atrasadas, as mais atrasadas primeiro, e levam às Pendências do setor", async () => {
    await abrir();

    const lista = screen.getByRole("list", { name: "Pendências abertas por setor" });
    const linhas = within(lista).getAllByRole("listitem");
    expect(linhas.map((l) => l.getAttribute("data-setor"))).toEqual([
      "Farmácia",
      "Enfermagem",
      "Diretoria Assistencial",
      "Qualidade",
    ]);
    const partes = (linha: HTMLElement) =>
      Array.from(linha.querySelectorAll("[data-parte]")).map((p) => [
        p.getAttribute("data-parte"),
        p.getAttribute("data-valor"),
      ]);
    expect(partes(linhas[2])).toEqual([
      ["no-prazo", "2"],
      ["atrasadas", "1"],
    ]);
    expect(linhas[2].textContent).toContain("1 atrasada");
    expect(linhas[3].textContent).toContain("2 no prazo");

    const farmacia = within(linhas[0]).getByRole("link");
    expect(farmacia.getAttribute("href")).toBe("/pendencias?setor=Farm%C3%A1cia");
    expect(farmacia.getAttribute("title")).toContain("1 reaberturas");
  });

  it("a Evolução semanal mostra a conformidade das 8 semanas fotografadas", async () => {
    await abrir();

    const semanas = screen.getByRole("list", { name: "Conformidade por semana" });
    expect(within(semanas).getAllByRole("listitem")).toHaveLength(8);
    expect(within(semanas).getAllByRole("listitem")[0].textContent).toBe("Semana de 05/10: 74%");
    expect(screen.getByText("hoje 82%")).toBeTruthy();
  });

  it("o ranking vai pela porcentagem no prazo, com as Entregas, e marca quem fica abaixo de 80%", async () => {
    await abrir();

    const ranking = screen.getByRole("table", { name: "Ranking de 90 dias" });
    const cabecalho = within(ranking)
      .getAllByRole("columnheader")
      .map((c) => c.textContent);
    expect(cabecalho).toEqual(["#", "Pessoa", "Setor", "No prazo", "Entregas"]);
    const linhas = within(ranking).getAllByRole("row").slice(1);
    expect(linhas.map((l) => within(l).getAllByRole("cell")[1].textContent)).toEqual([
      "Fernanda Lima",
      "Rodrigo Sales",
    ]);
    expect(linhas[1].textContent).toContain("78%");
    expect(linhas[1].textContent).toContain("18");
    expect(linhas[1].querySelector("[data-abaixo-do-minimo]")).toBeTruthy();
    expect(linhas[0].querySelector("[data-abaixo-do-minimo]")).toBeNull();
  });

  it("sem o ranking do servidor (quem não ve_ranking), a tabela não aparece", async () => {
    painelAtual = { ...PAINEL, ranking: null };
    await abrir();

    expect(screen.queryByText("Ranking de 90 dias")).toBeNull();
  });

  it("o Período preenche prazo_de e prazo_ate", async () => {
    await abrir();

    fireEvent.click(screen.getByRole("button", { name: /Período/ }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "30 dias" }));

    await waitFor(() => expect(urlsDoPainel().some((u) => u.includes("prazo_de=") && u.includes("prazo_ate="))).toBe(true), {
      timeout: 2000,
    });
  });

  it("no celular os filtros ficam atrás de Filtros e nada passa de 390 px", async () => {
    naLargura(390);
    const { container } = await abrir();

    expect(screen.queryByRole("group", { name: "Filtros do painel" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.getByRole("group", { name: "Filtros do painel" })).toBeTruthy();
    const largos = Array.from(container.querySelectorAll<HTMLElement>("*")).filter((el) => {
      const largura = /^(\d+)px$/.exec(el.style.width || el.style.minWidth || "");
      return largura !== null && Number(largura[1]) > 390;
    });
    expect(largos).toEqual([]);
  });
});
