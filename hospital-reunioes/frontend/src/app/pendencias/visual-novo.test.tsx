/**
 * @vitest-environment jsdom
 */

/**
 * Pendências iguais ao site de referência (issue #2406, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, as três abas (Lista, Quadro e
 * Concluídas) têm o mesmo topo: a faixa com "Meu trabalho", os quatro cartões
 * de `/pendencias/stats` e as abas encaixadas com contador. A Lista é um
 * cartão com a barra de ferramentas ("De quem", os filtros de hoje em
 * pílula e a busca) e a tabela só com as abertas, pelo prazo, com a única
 * ação cheia na primeira vencida. O Quadro tem as colunas a partir de 768 px
 * e a lista por coluna abaixo disso; arrastar pede a anotação. Com a chave
 * desligada, as telas ficam como hoje (o retrato abaixo). As telas montam de
 * verdade; só a rede, a sessão, a navegação e a largura da tela são dublês.
 */

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TopoDasPendencias } from "@/components/pendencias/modulo/TopoDasPendencias";
import { ToastProvider } from "@/components/ui/Toast";
import type { Pendencia, PendenciaStats } from "@/types";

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
    participante: { id: "P_FACIL", nome_completo: "Fábio Facilitador", access_profile: "regular" },
    loading: false,
    error: null,
  }),
}));

vi.mock("@/hooks/useFacilitadores", () => ({
  useFacilitadores: () => ({ facilitadores: [], loading: false, error: null }),
}));

vi.mock("@/lib/participantes", () => ({
  fetchParticipantesAtivos: async () => [
    { id: "P_1", nome_completo: "Maria da Silva", setor: "UTI" },
    { id: "P_FACIL", nome_completo: "Fábio Facilitador", setor: "Qualidade" },
  ],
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

const PENDENCIAS: Pendencia[] = [
  {
    id_acao: "AC_2",
    id_reuniao: "A1142",
    reuniao_titulo: "Reunião da Diretoria",
    reuniao_data: "2026-11-22",
    descricao_acao: "Trocar o carrinho de emergência",
    responsavel_id: "P_1",
    responsavel_nome: "Maria da Silva",
    prazo: "2026-12-01",
    status: "EM_PROGRESSO",
    situacao: "EM_PROGRESSO",
    nivel_do_prazo: 4,
    rotulo_do_selo: "Vence hoje",
    contestacao_aberta: true,
    // Quem entrou (P_FACIL) conduz a A1142: a Contestação é para ele responder.
    reuniao_facilitador_id: "P_FACIL",
  },
  {
    id_acao: "AC_1",
    id_reuniao: "A1142",
    reuniao_titulo: "Reunião da Diretoria",
    reuniao_data: "2026-11-22",
    descricao_acao: "Revisar a escala do plantão",
    responsavel_id: "P_FACIL",
    responsavel_nome: "Fábio Facilitador",
    prazo: "2026-11-17",
    status: "PENDENTE",
    situacao: "ATRASADO",
    atrasada: true,
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 14 dias",
    dias_de_atraso: 14,
  },
  {
    id_acao: "AC_3",
    descricao_acao: "Combinar o treinamento da equipe",
    responsavel_id: "P_1",
    responsavel_nome: "Maria da Silva",
    status: "PENDENTE",
    situacao: "PENDENTE",
  },
  {
    id_acao: "AC_6",
    id_reuniao: "A1142",
    descricao_acao: "Conferir o estoque de luvas",
    responsavel_id: "P_1",
    responsavel_nome: "Maria da Silva",
    prazo: "2026-11-20",
    status: "PENDENTE",
    situacao: "ATRASADO",
    atrasada: true,
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 11 dias",
    dias_de_atraso: 11,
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
    concluida_em: "2026-11-09T12:00:00Z",
    entregue_no_prazo: true,
  },
];

const STATS: PendenciaStats = {
  pendente: 1,
  em_progresso: 1,
  concluido: 1,
  atrasado: 2,
  cancelado: 1,
  repactuada: 0,
  total: 6,
  no_meu_nome: 1,
  das_minhas_reunioes: 3,
  vencem_48_horas: 1,
  contestacoes_para_voce: 1,
  no_prazo_90_dias: 87,
};

/** Cada `GET /api/pendencias` da tela, já como query lida. */
let consultas: URLSearchParams[] = [];

/** O servidor de mentira: a lista, os números e, quando vier, o que a ação devolve. */
function servir(lista: readonly Pendencia[] = PENDENCIAS, respostaDaAcao?: Pendencia) {
  consultas = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      let corpo: unknown = [];
      if (url.startsWith("/api/pendencias/stats")) corpo = STATS;
      else if (url.startsWith("/api/pendencias?")) {
        consultas.push(new URLSearchParams(url.split("?")[1]));
        corpo = lista;
      } else if (url.endsWith("/historico")) corpo = { eventos: [], acoes_permitidas: ["concluir", "repactuar"] };
      else if (respostaDaAcao && init?.method === "POST") corpo = respostaDaAcao;
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "X-Total-Count": String(lista.length) }),
        json: async () => corpo,
      };
    }) as unknown as typeof fetch,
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

const ABAS = [
  { nome: "Lista", Pagina: ListaPage, caminho: "/pendencias" },
  { nome: "Quadro", Pagina: KanbanPage, caminho: "/pendencias/kanban" },
  { nome: "Concluídas", Pagina: ConcluidasPage, caminho: "/pendencias/concluidas" },
];

/** Monta o topo do layout e a aba, com a chave ligada, e espera a lista chegar. */
async function montarNovo(Pagina: () => React.ReactElement | null, caminho = "/pendencias", largura = 1440) {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  naLargura(largura);
  navegacao.caminho = caminho;
  const resultado = render(
    <ToastProvider>
      <TopoDasPendencias />
      <Pagina />
    </ToastProvider>,
  );
  await waitFor(() => expect(consultas.length).toBeGreaterThan(0));
  await screen.findByText(/no seu nome/);
  await act(async () => {
    await Promise.resolve();
  });
  return resultado.container;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T12:00:00-03:00"));
  navegacao.params = new URLSearchParams();
  navegacao.caminho = "/pendencias";
  navegacao.replace.mockReset();
  servir();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** As linhas da tabela do corpo, sem o cabeçalho. */
function linhasDaTabela(nome = "Pendências abertas"): HTMLElement[] {
  return within(screen.getByRole("table", { name: nome })).getAllByRole("row").slice(1);
}

describe.each(ABAS)("o topo comum, na aba $nome", ({ Pagina, caminho, nome }) => {
  it("tem a faixa, os quatro cartões de /pendencias/stats e as abas com contador", async () => {
    const container = await montarNovo(Pagina, caminho);

    const faixa = container.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(within(faixa).getByRole("heading", { level: 1, name: "Pendências" })).toBeTruthy();
    expect(within(faixa).getByText("Meu trabalho")).toBeTruthy();
    expect(within(faixa).getByText("1 no seu nome e 3 das Reuniões que você conduz. 2 passaram do prazo.")).toBeTruthy();
    expect(within(faixa).getByText("Agir certo.")).toBeTruthy();
    expect(within(faixa).getByRole("link", { name: "Ver as Reuniões de origem" }).getAttribute("href")).toBe(
      "/reunioes",
    );

    const cartoes = [...container.querySelectorAll<HTMLElement>("[data-cartao-de-numero]")];
    expect(cartoes.map((c) => c.textContent)).toEqual([
      "Passaram do prazo 02",
      "Vencem em 48 horas 01",
      "Contestações para você 01",
      "No prazo em 90 dias 87%",
    ]);
    expect(cartoes.map((c) => c.dataset.tom)).toEqual(["critico", "neutro", "neutro", "neutro"]);

    const abas = screen.getByRole("navigation", { name: "Telas de Pendências" });
    const links = within(abas).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Lista4", "Quadro", "Concluídas2"]);
    expect(within(abas).getByRole("link", { current: "page" }).textContent).toContain(nome);
  });

  it("a barra de ferramentas tem o De quem, os filtros e a busca, num cartão", async () => {
    await montarNovo(Pagina, caminho);

    const cartao = screen.getByRole("region", { name: "Pendências" });
    expect(within(cartao).getByRole("button", { name: /De quem:\s*No meu nome/ })).toBeTruthy();
    expect(within(cartao).getByRole("button", { name: /Facilitador:/ })).toBeTruthy();
    expect(within(cartao).getByLabelText("A partir de:")).toBeTruthy();
    expect(within(cartao).getByRole("searchbox", { name: "Buscar por título, pessoa ou setor" })).toBeTruthy();
    // O que saiu: o painel de filtros, o seletor de status e o alternador Lista/Kanban.
    expect(screen.queryByText("Filtros Dinâmicos")).toBeNull();
    expect(screen.queryByText(/Todos os status/)).toBeNull();
  });

  it("a busca fica à direita, na mesma linha do De quem; os filtros quebram dentro do espaço deles", async () => {
    const container = await montarNovo(Pagina, caminho);

    // O jsdom não tem layout: a prova na tela é a foto do PR. Aqui, a regra
    // que a garante: a barra não quebra a busca para baixo, e o bloco dos
    // filtros encolhe (base 0) em vez de pedir a largura de todas as pílulas.
    const barra = container.querySelector("[data-barra-de-ferramentas]") as HTMLElement;
    const filtros = barra.querySelector("[data-filtros-da-barra]") as HTMLElement;
    const busca = screen.getByRole("searchbox").closest("[data-busca-da-barra]") as HTMLElement;
    expect(barra.className.split(" ")).not.toContain("flex-wrap");
    expect(filtros.className.split(" ")).toEqual(expect.arrayContaining(["md:flex-1", "min-w-0", "flex-wrap"]));
    expect(busca.parentElement).toBe(barra);
    expect(barra.lastElementChild).toBe(busca);
    expect(busca.className.split(" ")).toEqual(expect.arrayContaining(["md:w-85", "md:shrink-0"]));
  });
});

describe("a Lista com a chave ligada", () => {
  it("mostra só as abertas, vencidas no topo, com as colunas do site", async () => {
    await montarNovo(ListaPage);

    const tabela = screen.getByRole("table", { name: "Pendências abertas" });
    expect(within(tabela).getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Situação",
      "Pendência",
      "Responsável",
      "Prazo",
      "Ação",
    ]);
    const titulos = linhasDaTabela().map((tr) => within(tr).getAllByRole("button")[0].textContent);
    expect(titulos).toEqual([
      "Revisar a escala do plantão",
      "Conferir o estoque de luvas",
      "Trocar o carrinho de emergência",
      "Combinar o treinamento da equipe",
    ]);
    expect(screen.queryByText("Entregar o relatório da comissão")).toBeNull();
  });

  it("o selo pinta pelo nível do servidor e fica cinza sem ele", async () => {
    await montarNovo(ListaPage);

    expect(linhasDaTabela().map((tr) => tr.querySelector<HTMLElement>("[data-nivel]")?.dataset.nivel)).toEqual([
      "5",
      "5",
      "4",
      "0",
    ]);
    expect(screen.getByTitle("Sem prazo")).toBeTruthy();
  });

  it("uma só ação cheia, na primeira vencida; o verbo diz o que a pessoa faz", async () => {
    await montarNovo(ListaPage);

    const acoes = linhasDaTabela().map((tr) => {
      const botao = tr.querySelector<HTMLElement>("[data-acao]");
      return `${botao?.textContent}:${botao?.dataset.acao}`;
    });
    expect(acoes).toEqual(["Resolver:cheia", "Abrir:contorno", "Responder:contorno", "Abrir:contorno"]);
  });

  it("a Contestação aberta de uma Reunião que outra pessoa conduz fica em Abrir", async () => {
    servir(PENDENCIAS.map((p) => (p.id_acao === "AC_2" ? { ...p, reuniao_facilitador_id: "P_OUTRO" } : p)));
    await montarNovo(ListaPage);

    const linha = linhasDaTabela().find((tr) => tr.textContent?.includes("Trocar o carrinho de emergência"));
    expect(linha?.querySelector<HTMLElement>("[data-acao]")?.textContent).toBe("Abrir");
  });

  it("a linha traz a Reunião de origem, Você e os dias de atraso em vermelho", async () => {
    await montarNovo(ListaPage);

    const [primeira] = linhasDaTabela();
    expect(within(primeira).getByText("Reunião da Diretoria, 22/11")).toBeTruthy();
    expect(within(primeira).getByText("Você")).toBeTruthy();
    expect(within(primeira).getByText("17/11/2026").style.color).toBe("var(--cor-critico-texto)");
    expect(within(primeira).getByText("14 dias de atraso")).toBeTruthy();
  });

  it("o título e a ação abrem o detalhe da Pendência", async () => {
    await montarNovo(ListaPage);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Resolver" }));
    });
    expect(await screen.findByText("AC_1")).toBeTruthy();
  });

  it("De quem começa em No meu nome e pede as do nome de quem olha", async () => {
    await montarNovo(ListaPage);

    expect(consultas[consultas.length - 1].get("responsavel_id")).toBe("P_FACIL");
    expect(consultas[consultas.length - 1].has("facilitador_id")).toBe(false);
  });

  it.each([
    ["Das minhas Reuniões", "facilitador_id", "de=reunioes"],
    ["Todas", null, "de=todas"],
  ])("De quem em %s pede de novo e leva a escolha para a URL", async (texto, parametro, naUrl) => {
    await montarNovo(ListaPage);

    fireEvent.click(screen.getByRole("button", { name: /De quem:/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitemradio", { name: texto }));
    });

    await waitFor(() => expect(consultas[consultas.length - 1].has("responsavel_id")).toBe(false));
    if (parametro) expect(consultas[consultas.length - 1].get(parametro)).toBe("P_FACIL");
    expect(navegacao.replace).toHaveBeenLastCalledWith(`/pendencias?${naUrl}`, { scroll: false });
  });

  it("Das minhas Reuniões mostra só as de outra pessoa", async () => {
    navegacao.params = new URLSearchParams("de=reunioes");
    await montarNovo(ListaPage);

    expect(screen.queryByText("Revisar a escala do plantão")).toBeNull();
    expect(screen.getByText("Conferir o estoque de luvas")).toBeTruthy();
  });

  it.each([
    ["título", "estoque", ["Conferir o estoque de luvas"]],
    ["pessoa", "fábio", ["Revisar a escala do plantão"]],
    ["setor", "uti", ["Conferir o estoque de luvas", "Trocar o carrinho de emergência", "Combinar o treinamento da equipe"]],
  ])("a busca filtra por %s", async (_, termo, esperados) => {
    await montarNovo(ListaPage);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: termo } });

    expect(linhasDaTabela().map((tr) => within(tr).getAllByRole("button")[0].textContent)).toEqual(esperados);
  });

  it("sem nada no filtro, diz que não achou", async () => {
    await montarNovo(ListaPage);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "nada disso" } });

    expect(screen.getByText("Nada encontrado com esse filtro.")).toBeTruthy();
  });

  it.each([
    ["facilitador=F1", "facilitador_id", "F1"],
    ["prazo_de=2026-11-01", "prazo_de", "2026-11-01"],
    ["prazo_ate=2026-12-31", "prazo_ate", "2026-12-31"],
    ["reuniao=A1142", "id_reuniao", "A1142"],
  ])("o filtro de hoje na URL (%s) continua valendo", async (query, parametro, valor) => {
    navegacao.params = new URLSearchParams(query);
    await montarNovo(ListaPage);

    expect(consultas[consultas.length - 1].get(parametro)).toBe(valor);
  });

  it("as Críticas da URL ficam na pílula e só mostram a vencida ou a que vence em 3 dias", async () => {
    navegacao.params = new URLSearchParams("criticas=true");
    await montarNovo(ListaPage);

    expect(screen.getByRole("button", { name: /Críticas:\s*Só as críticas/ })).toBeTruthy();
    expect(screen.queryByText("Combinar o treinamento da equipe")).toBeNull();
  });
});

describe("o Quadro com a chave ligada", () => {
  it.each([768, 1440])("mostra as colunas em %i px, começando pelas Atrasadas", async (largura) => {
    const container = await montarNovo(KanbanPage, "/pendencias/kanban", largura);

    const colunas = [...container.querySelectorAll<HTMLElement>("[data-coluna]")];
    expect(colunas.map((c) => c.dataset.coluna)).toEqual([
      "ATRASADO",
      "PENDENTE",
      "EM_PROGRESSO",
      "REPACTUADA",
      "CONCLUIDO",
      "CANCELADO",
    ]);
    expect(colunas.map((c) => c.querySelector("h3")?.textContent)).toEqual([
      "Atrasadas2",
      "Pendentes1",
      "Em progresso1",
      "Repactuadas0",
      "Concluídas1",
      "Canceladas0",
    ]);
    expect(screen.getByText(/Arraste um cartão para outra coluna/)).toBeTruthy();
    // As colunas rolam de lado dentro do cartão, não a tela.
    expect(container.querySelector("[data-quadro]")?.className).toContain("overflow-x-auto");
  });

  it("o cartão tem o título, a Reunião, o responsável e a data, em vermelho quando vencida", async () => {
    const container = await montarNovo(KanbanPage, "/pendencias/kanban");

    const cartao = container.querySelector<HTMLElement>('[data-cartao-do-quadro="AC_1"]') as HTMLElement;
    expect(within(cartao).getByText("Reunião da Diretoria")).toBeTruthy();
    expect(within(cartao).getByText("Você")).toBeTruthy();
    expect(within(cartao).getByText("17/11").style.color).toBe("var(--cor-critico-texto)");
    const outro = container.querySelector<HTMLElement>('[data-cartao-do-quadro="AC_2"]') as HTMLElement;
    expect(within(outro).getByText("Maria")).toBeTruthy();
  });

  it("arrastar para Concluídas abre o detalhe pedindo a anotação", async () => {
    const container = await montarNovo(KanbanPage, "/pendencias/kanban");

    const concluidas = container.querySelector<HTMLElement>('[data-coluna="CONCLUIDO"]') as HTMLElement;
    await act(async () => {
      fireEvent.drop(concluidas, { dataTransfer: { getData: () => "AC_1", dropEffect: "" } });
    });

    expect(await screen.findByLabelText("Anotação (obrigatória)")).toBeTruthy();
  });

  it.each([390, 767])("vira lista por coluna em %i px, com o selo e a etapa", async (largura) => {
    const container = await montarNovo(KanbanPage, "/pendencias/kanban", largura);

    expect(container.querySelector("[data-coluna]")).toBeNull();
    const etapas = [...container.querySelectorAll<HTMLElement>("[data-etapa]")].map((c) => c.dataset.etapa);
    expect(etapas).toEqual(["neutro", "aguarda-comecar", "em-andamento", "encerrado"]);
    expect(container.querySelectorAll("[data-nivel]").length).toBe(5);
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
  for (const elemento of container.querySelectorAll<HTMLElement>("[style]")) {
    if (elemento.closest("[data-cartoes-do-modulo], [data-abas-de-link]")) continue;
    if (/overflow-x:\s*(auto|scroll)/.test(elemento.getAttribute("style") ?? "")) achados.push("overflow-x em linha");
  }
  return achados;
}

describe.each(ABAS)("$nome com a chave ligada no celular", ({ Pagina, caminho }) => {
  it("os filtros ficam atrás do botão Filtros, e a busca fica à vista", async () => {
    await montarNovo(Pagina, caminho, 390);

    const filtros = screen.getByRole("button", { name: "Filtros" });
    expect(filtros.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: /De quem:/ })).toBeNull();
    expect(screen.getByRole("searchbox")).toBeTruthy();

    await act(async () => {
      fireEvent.click(filtros);
    });
    expect(screen.getByRole("button", { name: /De quem:/ })).toBeTruthy();
  });

  it("nada rola de lado em 390 px, nem com os filtros abertos", async () => {
    const container = await montarNovo(Pagina, caminho, 390);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    });

    expect(rolaDeLado(container)).toEqual([]);
    expect(container.querySelector("table")).toBeNull();
  });
});

describe("a Lista no celular", () => {
  it("cada linha vira cartão, com a ação em largura total", async () => {
    await montarNovo(ListaPage, "/pendencias", 390);

    const cartoes = within(screen.getByRole("list", { name: "Pendências abertas" })).getAllByRole("listitem");
    expect(cartoes).toHaveLength(4);
    const acao = within(cartoes[0]).getByRole("button", { name: "Resolver" });
    expect(acao.style.width).toBe("100%");
    expect(acao.dataset.acao).toBe("cheia");
  });
});

describe("depois de agir na Pendência", () => {
  it("o selo pinta pelo nível que a ação devolveu", async () => {
    servir(PENDENCIAS, {
      ...PENDENCIAS[1],
      prazo: "2026-12-20",
      situacao: "PENDENTE",
      atrasada: false,
      repactuada: true,
      nivel_do_prazo: 2,
      rotulo_do_selo: "Vence 20/12",
      dias_de_atraso: null,
    });
    await montarNovo(ListaPage);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Resolver" }));
    });
    fireEvent.click(await screen.findByRole("button", { name: "Repactuar" }));
    fireEvent.change(screen.getByLabelText("Anotação (obrigatória)"), { target: { value: "Fornecedor atrasou" } });
    fireEvent.change(screen.getByLabelText("Prazo novo"), { target: { value: "2026-12-20" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    });

    await waitFor(() => expect(screen.getAllByTitle("Vence 20/12").length).toBeGreaterThan(0));
  });
});

const TELAS = [
  { nome: "Lista", Pagina: ListaPage },
  { nome: "Kanban", Pagina: KanbanPage },
];

describe.each(TELAS)("$nome com a chave desligada", ({ Pagina }) => {
  it.each([
    ["no computador", 1440],
    ["no celular", 390],
  ])("fica como hoje %s", async (_, largura) => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(largura);
    const { container } = render(
      <ToastProvider>
        <Pagina />
      </ToastProvider>,
    );
    await screen.findAllByText("Revisar a escala do plantão");
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.innerHTML).toMatchSnapshot();
  });
});
