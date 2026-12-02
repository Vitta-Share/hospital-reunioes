/**
 * @vitest-environment jsdom
 */

/**
 * A tela Contas de Contas médicas (issues #1114, #1123, #1308 e #1951, PRD
 * #1113 e PRD #1933).
 *
 * A tela não decide nada: o servidor pareia, recusa, ordena e conta. O que se
 * trava aqui é o que a faturista vê (a Esteira, a lista, as situações, o
 * "Último envio"), o que soltar os arquivos dispara (a rota e os arquivos no
 * corpo) e que cada etapa aparece pela permissão que `/contas-medicas/me`
 * devolve. Os nomes de paciente e de faturista dos dados são inventados.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { comLegendas } from "@/lib/testes/legendas";

import type { DetalheDoProcessamento, Fila, ItemDaFila, RespostaDoEnvio } from "@/lib/contas-medicas/envio";

import ContasMedicasPage from "./page";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

function conta(campos: Partial<ItemDaFila>): ItemDaFila {
  return {
    id: "c-1",
    numero_atendimento: "31302",
    numero_conta: "48001",
    situacao: "NA_FILA",
    falta: null,
    periodo_inicio: "2026-10-01",
    periodo_fim: "2026-10-05",
    nota_entrada: null,
    valor_apontado: null,
    itens_feitos: 0,
    itens_total: 0,
    pendencias: 0,
    erro_motivo: null,
    ...campos,
  };
}

const FILA: Fila = {
  todas: false,
  fila: [
    conta({
      id: "a-fazer",
      numero_atendimento: "31245",
      paciente_rotulo: "Fulana T.",
      numero_conta: "48811",
      situacao: "A_FAZER",
      operadora: "ASSIM",
      nota_entrada: 74,
      valor_apontado: 584.6,
      itens_total: 9,
    }),
    conta({ id: "a-fazer-2", numero_atendimento: "31246", situacao: "A_FAZER" }),
  ],
  minhas: [
    conta({
      id: "em-correcao",
      numero_atendimento: "31250",
      paciente_rotulo: "Beltrano Q.",
      situacao: "EM_CORRECAO",
      itens_feitos: 3,
      itens_total: 5,
      minha: true,
    }),
    conta({ id: "retorno", numero_atendimento: "31251", situacao: "RETORNO", minha: true }),
  ],
  meus_envios: [
    conta({ id: "na-fila", numero_atendimento: "31302", situacao: "NA_FILA" }),
    conta({ id: "falta", numero_atendimento: "31318", numero_conta: "48018", situacao: "AGUARDANDO_ARQUIVO", falta: "prontuario" }),
    conta({ id: "rodando", numero_atendimento: "31310", situacao: "PROCESSANDO" }),
    conta({ id: "erro", numero_atendimento: "31260", situacao: "ERRO", erro_motivo: "Não consegui ler a conta inteira" }),
  ],
  concluidas: [
    conta({
      id: "feita",
      numero_atendimento: "31200",
      situacao: "CONCLUIDA_COM_PENDENCIA",
      nota_entrada: 80,
      pendencias: 2,
      minha: true,
    }),
  ],
  // O número da Esteira vem do servidor: as Concluídas passam do teto da lista.
  contagem: { envios: 4, fila: 2, em_analise: 2, concluidas: 130, arquivadas: 7 },
};

const RESPOSTA_DO_ENVIO: RespostaDoEnvio = {
  envio_id: "envio-1",
  ultimo_envio: [
    { numero_atendimento: "31302", frase: "conta e prontuário", texto: "31302, conta e prontuário", aviso: null },
    {
      numero_atendimento: "31310",
      frase: "2 parciais e prontuário",
      texto: "31310, 2 parciais e prontuário",
      aviso: "O período da conta vai até 20/10/2026 e o prontuário no sistema, até 10/10/2026. Envie o prontuário atualizado.",
    },
    { numero_atendimento: "31318", frase: "falta o prontuário", texto: "31318, falta o prontuário", aviso: null },
  ],
  recusas: [{ arquivo: "conta-unimed.pdf", numero_atendimento: "31399", motivo: "Plano UNIMED RIO ENF ainda não configurado" }],
};

const ENVIAR = "enviar_contas";
const ANALISAR = "enviar_corrigir_contas";

let filaDoServidor: Fila;
let permissoes: string[];
let respostaDoDescarte: () => Response;
/** O que a rota Analisar de novo responde (issue #1339); por padrão, a conta vai para a fila. */
let aoAnalisarDeNovo: (url: string) => Response;
const chamadas: { url: string; init?: RequestInit }[] = [];
/** O que a rota do painel lateral responde (issue #1418). */
let detalheDoServidor: DetalheDoProcessamento;
/** A rota da fila responde 500 (o erro ao carregar). */
let aFilaFalha: boolean;

beforeEach(() => {
  filaDoServidor = FILA;
  permissoes = [ENVIAR, ANALISAR];
  respostaDoDescarte = () => new Response(JSON.stringify({ descartada: "erro" }));
  aoAnalisarDeNovo = () => new Response(JSON.stringify({ situacao: "NA_FILA" }));
  chamadas.length = 0;
  aFilaFalha = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, init });
      // Cada rota devolve só as listas dela, como o backend (issue #1308).
      const { todas, fila, minhas, meus_envios, concluidas, barra, contagem, contagem_minhas } = filaDoServidor;
      const { envios, ...daAnalise } = contagem ?? {};
      if (url === "/api/contas-medicas/fila" && aFilaFalha) return new Response("{}", { status: 500 });
      if (url === "/api/contas-medicas/fila")
        return new Response(JSON.stringify({ todas, fila, minhas, concluidas, contagem: daAnalise, contagem_minhas }));
      if (url === "/api/contas-medicas/meus-envios")
        return new Response(JSON.stringify({ todas, meus_envios, barra, contagem: { envios } }));
      if (url === "/api/contas-medicas/envios") return new Response(JSON.stringify(RESPOSTA_DO_ENVIO));
      if (url === "/api/contas-medicas/me") return new Response(JSON.stringify({ perfil: "faturista", permissoes }));
      if (url.endsWith("/descartar")) return respostaDoDescarte();
      if (url.endsWith("/analisar-de-novo")) return aoAnalisarDeNovo(url);
      if (url.endsWith("/analisar-assim-mesmo")) return aoAnalisarDeNovo(url);
      if (url.endsWith("/processamento")) return new Response(JSON.stringify(detalheDoServidor));
      if (url === "/api/contas-medicas/arquivadas") return new Response(JSON.stringify({ todas, arquivadas: [] }));
      return new Response("{}", { status: 404 });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function pdf(nome: string): File {
  return new File(["%PDF-1.4"], nome, { type: "application/pdf" });
}

async function linhas(): Promise<HTMLElement[]> {
  const lista = await screen.findByRole("region", { name: "Lista de contas" });
  await waitFor(() => expect(within(lista).getAllByRole("listitem").length).toBeGreaterThan(0));
  return within(lista).getAllByRole("listitem");
}

function etapa(nome: RegExp) {
  fireEvent.click(within(screen.getByRole("region", { name: "Esteira" })).getByRole("tab", { name: nome }));
}

function esteira(): HTMLElement {
  return screen.getByRole("region", { name: "Esteira" });
}

describe("a Esteira (issue #1951)", () => {
  it("mostra Envios, Fila, Em análise, Concluídas e Arquivadas numa faixa só, cada uma com o número do servidor", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    const etapas = within(esteira()).getAllByRole("tab");
    expect(etapas.map((t) => t.textContent)).toEqual([
      "Envios 4",
      "Fila 2",
      "Em análise 2",
      "Concluídas 130",
      "Arquivadas 7",
    ]);
    expect(within(esteira()).getAllByRole("tablist")).toHaveLength(1);
  });

  it("a faturista entra na Fila, marcada, com a Legenda dela; o clique troca a etapa, a lista e a Legenda", async () => {
    render(<ContasMedicasPage />);
    await linhas();
    const marcada = () => within(esteira()).getAllByRole("tab").filter((t) => t.getAttribute("aria-selected") === "true");

    expect(marcada().map((t) => t.textContent)).toEqual(["Fila 2"]);
    expect(within(esteira()).getByText("As contas prontas que ninguém pegou, na ordem de envio.")).toBeTruthy();

    etapa(/^Concluídas/);

    expect(marcada().map((t) => t.textContent)).toEqual(["Concluídas 130"]);
    expect(
      within(esteira()).getByText("As contas que a faturista já concluiu e ainda não arquivou, por mês da conta."),
    ).toBeTruthy();
    expect(within(esteira()).queryByText("As contas prontas que ninguém pegou, na ordem de envio.")).toBeNull();
    const [feita] = await linhas();
    expect(feita.textContent).toContain("31200");
  });

  it("a Legenda da etapa some com as Legendas desligadas", async () => {
    render(comLegendas(false, <ContasMedicasPage />));
    await linhas();

    expect(within(esteira()).queryByText("As contas prontas que ninguém pegou, na ordem de envio.")).toBeNull();
  });

  it("o erro ao carregar aparece na lista, com a Esteira no lugar", async () => {
    aFilaFalha = true;
    render(<ContasMedicasPage />);

    const lista = await screen.findByRole("region", { name: "Lista de contas" });
    expect((await within(lista).findByRole("alert")).textContent).toContain("Não consegui carregar a fila.");
    expect(within(esteira()).getAllByRole("tab").length).toBeGreaterThan(0);
  });

  it("cada etapa vazia diz isso com todas as letras", async () => {
    filaDoServidor = { todas: false, fila: [], minhas: [], meus_envios: [], concluidas: [] };
    render(<ContasMedicasPage />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Contas médicas");
    const lista = await screen.findByRole("region", { name: "Lista de contas" });
    await waitFor(() => expect(lista.textContent).toContain("Nenhuma conta livre na fila"));
    expect(within(esteira()).getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Envios 0",
      "Fila 0",
      "Em análise 0",
      "Concluídas 0",
      "Arquivadas 0",
    ]);
    for (const [nome, frase] of [
      [/^Envios/, "Nenhum envio esperando o guia"],
      [/^Em análise/, "Nenhuma conta em análise"],
      [/^Concluídas/, "Nenhuma conta concluída fora do arquivo"],
      [/^Arquivadas/, "Nenhuma conta arquivada"],
    ] as const) {
      etapa(nome);
      await waitFor(() => expect(lista.textContent).toContain(frase));
    }
  });
});

describe("a lista de contas (issue #1951)", () => {
  it("cada linha mostra o número em destaque com o rótulo do paciente ao lado, e Atendimento só no cabeçalho", async () => {
    render(<ContasMedicasPage />);

    const itens = await linhas();
    const lista = screen.getByRole("region", { name: "Lista de contas" });
    expect(itens.map((li) => within(li).getByText(/^\d+$/).textContent)).toEqual(["31245", "31246"]);
    expect(within(itens[0]).getByText("Fulana T.")).toBeTruthy();
    expect(within(itens[0]).getByText("31245").className.split(" ")).toContain("tabular-nums");
    expect(lista.textContent?.match(/Atendimento/g)).toHaveLength(1);
    for (const item of itens) expect(item.textContent).not.toMatch(/atendimento/i);
  });

  it("a linha traz operadora, período e andamento, na ordem do servidor e sem o valor da conta", async () => {
    render(<ContasMedicasPage />);

    const [primeira] = await linhas();
    expect(primeira.textContent).toContain("ASSIM");
    expect(primeira.textContent).toContain("01/10 a 05/10");
    expect(primeira.textContent).toContain("A fazer");
    expect(primeira.textContent).toContain("Nota 74, 0 de 9");
    expect(primeira.textContent).not.toContain("R$");
    expect(primeira.textContent).not.toContain("584,60");
  });

  it("a conta livre tem Pegar, que leva ao Guia e diz na dica que a conta passa a ser de quem pega", async () => {
    render(<ContasMedicasPage />);

    const [livre] = await linhas();
    const pegar = within(livre).getByRole("link", { name: "Pegar" });
    expect(pegar.getAttribute("href")).toBe("/contas-medicas/guia/a-fazer");
    expect(within(livre).queryByRole("link", { name: "Abrir" })).toBeNull();

    fireEvent.mouseEnter(pegar);

    expect((await within(livre).findByRole("tooltip")).textContent).toBe("A conta passa a ser sua quando você pega.");
  });

  it("Em análise mostra as da pessoa com Continuar sempre visível", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    etapa(/^Em análise/);

    const itens = await linhas();
    expect(itens.map((li) => within(li).getByText(/^\d+$/).textContent)).toEqual(["31250", "31251"]);
    const continuar = within(itens[0]).getByRole("link", { name: "Continuar" });
    expect(continuar.getAttribute("href")).toBe("/contas-medicas/guia/em-correcao");
    expect(continuar.closest("[data-acao]")?.getAttribute("data-acao")).toBe("principal");
    expect(itens[1].textContent).toContain("Retorno");
    expect(within(itens[1]).getByRole("link", { name: "Continuar" }).getAttribute("href")).toBe(
      "/contas-medicas/guia/retorno",
    );
  });

  it("a conta de outra faturista, que o painel completo vê, mostra Abrir só no hover e no foco", async () => {
    filaDoServidor = {
      ...FILA,
      todas: true,
      minhas: [
        conta({ id: "da-colega", numero_atendimento: "31250", situacao: "EM_CORRECAO", com: "Faturista Inventada" }),
        conta({ id: "minha", numero_atendimento: "31251", situacao: "EM_CORRECAO", com: "Coordenação Inventada", minha: true }),
      ],
    };
    render(<ContasMedicasPage />);
    await linhas();

    etapa(/^Em análise/);

    const [daColega, minha] = await linhas();
    expect(daColega.textContent).toContain("com Faturista Inventada");
    const abrir = within(daColega).getByRole("link", { name: "Abrir" });
    const lugar = abrir.closest("[data-acao]") as HTMLElement;
    expect(lugar.getAttribute("data-acao")).toBe("secundaria");
    expect(lugar.className.split(" ")).toEqual(
      expect.arrayContaining(["md:opacity-0", "md:group-hover:opacity-100", "md:group-focus-within:opacity-100"]),
    );
    // O hover e o foco que revelam a ação são os da linha: sem o `group` nela, o Abrir some para sempre.
    expect(lugar.closest("li")?.className.split(" ")).toContain("group");
    expect(within(minha).getByRole("link", { name: "Continuar" }).closest("[data-acao]")?.className ?? "").not.toContain(
      "opacity-0",
    );
  });

  it("a etiqueta de situação: livre neutra, em análise azul, concluída verde, com pendência âmbar, sem vermelho fora do Erro", async () => {
    filaDoServidor = {
      ...FILA,
      fila: [conta({ id: "livre", numero_atendimento: "1", situacao: "A_FAZER" })],
      minhas: [
        conta({ id: "corrigindo", numero_atendimento: "2", situacao: "EM_CORRECAO", minha: true }),
        conta({ id: "voltou", numero_atendimento: "3", situacao: "RETORNO", minha: true }),
      ],
      concluidas: [
        conta({ id: "limpa", numero_atendimento: "4", situacao: "CONCLUIDA", minha: true }),
        conta({ id: "pendente", numero_atendimento: "5", situacao: "CONCLUIDA_COM_PENDENCIA", minha: true }),
      ],
    };
    render(<ContasMedicasPage />);
    await linhas();
    const tons: Record<string, string | null> = {};
    const cores: Record<string, string[]> = {};
    for (const nome of [/^Fila/, /^Em análise/, /^Concluídas/]) {
      etapa(nome);
      for (const item of await linhas()) {
        const numero = within(item).getByText(/^\d+$/).textContent ?? "";
        const etiqueta = item.querySelector("[data-tom]");
        tons[numero] = etiqueta?.getAttribute("data-tom") ?? null;
        // A cor que a tela pinta, não só o nome do tom.
        // As cores do lote 2 (#2396) vêm dos tokens do `globals.css`, com o mesmo hex de antes.
        cores[numero] = (etiqueta?.className ?? "")
          .split(" ")
          .filter((c) => /^(bg|text)-(slate-|[a-z]+-(fundo|texto)$)/.test(c));
        expect(item.innerHTML).not.toMatch(/\bred-|erro-fundo/);
      }
    }

    expect(tons).toEqual({ "1": "neutro", "2": "azul", "3": "azul", "4": "verde", "5": "ambar" });
    const azul = ["bg-andamento-fundo", "text-andamento-texto"];
    expect(cores).toEqual({
      "1": ["bg-slate-100", "text-slate-600"],
      "2": azul,
      "3": azul,
      "4": ["bg-sucesso-fundo", "text-sucesso-texto"],
      "5": ["bg-aviso-fundo", "text-aviso-texto"],
    });
  });

  it("na tela estreita a Esteira e as linhas quebram, sem largura fixa que force rolagem lateral", async () => {
    render(<ContasMedicasPage />);
    const itens = await linhas();

    expect(within(esteira()).getByRole("tablist").className.split(" ")).toContain("flex-wrap");
    for (const item of itens) {
      const classes = item.className.split(" ");
      expect(classes).toContain("flex-wrap");
      expect(classes.filter((c) => /^(grid-cols|w-\[|min-w-\[)/.test(c))).toEqual([]);
    }
  });

  it("quem tem o painel completo vê com quem está cada conta", async () => {
    filaDoServidor = {
      ...FILA,
      todas: true,
      minhas: [conta({ id: "da-ana", numero_atendimento: "31250", situacao: "EM_CORRECAO", com: "Faturista Inventada" })],
    };
    render(<ContasMedicasPage />);
    await linhas();

    etapa(/^Em análise/);

    const [item] = await linhas();
    expect(item.textContent).toContain("com Faturista Inventada");
  });

  it("Envios mostra o que ainda não ficou pronto, e o erro traz o motivo com Enviar de novo", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    etapa(/^Envios/);

    const itens = await linhas();
    expect(itens.map((li) => li.querySelector(".tabular-nums")?.textContent)).toEqual(["31302", "31318", "31310", "31260"]);
    expect(itens[0].textContent).toContain("Na fila");
    expect(itens[1].textContent).toContain("Falta o prontuário");
    expect(itens[2].textContent).toContain("Processando");
    expect(itens[3].textContent).toContain("Não consegui ler a conta inteira");
    expect(within(itens[3]).getByRole("button", { name: "Enviar de novo" })).toBeTruthy();
    expect(within(itens[0]).queryByRole("button", { name: "Enviar de novo" })).toBeNull();
    expect(within(itens[0]).queryByRole("link")).toBeNull();
  });

  it("Enviar de novo abre o seletor de arquivos", async () => {
    const abrir = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);
    const itens = await linhas();

    fireEvent.click(within(itens[3]).getByRole("button", { name: "Enviar de novo" }));

    expect(abrir).toHaveBeenCalled();
    abrir.mockRestore();
  });

  it("Concluídas mostra as concluídas, com as pendências e Abrir", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    etapa(/^Concluídas/);

    const itens = await linhas();
    expect(itens).toHaveLength(1);
    expect(itens[0].textContent).toContain("31200");
    expect(itens[0].textContent).toContain("Concluída com pendência");
    expect(itens[0].textContent).toContain("Nota 80, 2 pendências");
    expect(within(itens[0]).getByRole("link", { name: "Abrir" }).getAttribute("href")).toBe("/contas-medicas/guia/feita");
  });
});

describe("Continue de onde parou (issue #1951)", () => {
  it("na Fila, as contas em análise da pessoa vêm antes da lista, com os itens feitos e Continuar", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    const bloco = screen.getByRole("region", { name: "Continue de onde parou" });
    const itens = within(bloco).getAllByRole("listitem");
    expect(itens).toHaveLength(2);
    expect(itens[0].textContent).toContain("31250");
    expect(itens[0].textContent).toContain("Beltrano Q.");
    expect(itens[0].textContent).toContain("3 de 5 itens feitos");
    expect(within(itens[0]).getByRole("link", { name: "Continuar" }).getAttribute("href")).toBe(
      "/contas-medicas/guia/em-correcao",
    );
    const lista = screen.getByRole("region", { name: "Lista de contas" });
    expect(bloco.compareDocumentPosition(lista) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("traz só as da própria pessoa, e fica fora das outras etapas", async () => {
    filaDoServidor = {
      ...FILA,
      todas: true,
      minhas: [
        conta({ id: "da-colega", numero_atendimento: "31250", situacao: "EM_CORRECAO", com: "Faturista Inventada" }),
        conta({ id: "minha", numero_atendimento: "31251", situacao: "RETORNO", minha: true }),
      ],
    };
    render(<ContasMedicasPage />);
    await linhas();

    const bloco = screen.getByRole("region", { name: "Continue de onde parou" });
    expect(within(bloco).getAllByRole("listitem").map((li) => li.querySelector(".tabular-nums")?.textContent)).toEqual([
      "31251",
    ]);

    etapa(/^Em análise/);
    expect(screen.queryByRole("region", { name: "Continue de onde parou" })).toBeNull();
  });

  it("sem conta em análise da pessoa, o bloco não aparece", async () => {
    filaDoServidor = { ...FILA, minhas: [] };
    render(<ContasMedicasPage />);
    await linhas();

    expect(screen.queryByRole("region", { name: "Continue de onde parou" })).toBeNull();
  });
});

/**
 * A Esteira inteira (issue #1955, ADR 0105): a faturista vê as contas em
 * análise e as concluídas de todas, cada uma com quem está com ela, e o filtro
 * "Todas" e "Minhas" da barra recorta Em análise e Concluídas.
 */
const FILA_DE_TODAS: Fila = {
  ...FILA,
  minhas: [
    conta({ id: "em-correcao", numero_atendimento: "31250", situacao: "EM_CORRECAO", com: "Faturista Inventada Um", minha: true }),
    conta({ id: "da-colega", numero_atendimento: "31252", situacao: "EM_CORRECAO", com: "Faturista Inventada Dois" }),
  ],
  concluidas: [
    conta({ id: "feita", numero_atendimento: "31200", situacao: "CONCLUIDA", com: "Faturista Inventada Um", minha: true }),
    conta({ id: "feita-da-colega", numero_atendimento: "31201", situacao: "CONCLUIDA", com: "Faturista Inventada Dois" }),
  ],
  contagem: { envios: 4, fila: 2, em_analise: 2, concluidas: 130 },
  contagem_minhas: { em_analise: 1, concluidas: 40 },
};

const CHAVE_DO_RECORTE = "contas-medicas:recorte";

function recorte(): HTMLElement {
  return screen.getByRole("group", { name: "Todas ou Minhas" });
}

function marcado(): string[] {
  return within(recorte())
    .getAllByRole("button")
    .filter((b) => b.getAttribute("aria-pressed") === "true")
    .map((b) => b.textContent ?? "");
}

function numeros(itens: HTMLElement[]): string[] {
  return itens.map((li) => within(li).getByText(/^\d+$/).textContent ?? "");
}

describe("Todas e Minhas (issue #1955)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    filaDoServidor = FILA_DE_TODAS;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("o filtro fica na barra do topo, com Todas marcado quando não há escolha guardada", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    const barra = screen.getByRole("heading", { level: 1 }).closest("[data-barra]") as HTMLElement;
    expect(barra.contains(recorte())).toBe(true);
    expect(within(recorte()).getAllByRole("button").map((b) => b.textContent)).toEqual(["Todas", "Minhas"]);
    expect(marcado()).toEqual(["Todas"]);
  });

  it("o filtro tem Legenda de uma frase, que some com as Legendas desligadas", async () => {
    const frase = "Em Minhas, Em análise e Concluídas mostram só as contas que você pegou.";
    render(<ContasMedicasPage />);
    await linhas();
    expect(screen.getByText(frase)).toBeTruthy();
    cleanup();

    render(comLegendas(false, <ContasMedicasPage />));
    await linhas();
    expect(screen.queryByText(frase)).toBeNull();
  });

  it("em Todas, Em análise e Concluídas trazem as contas de todas, com quem está cada uma", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    etapa(/^Em análise/);
    const emAnalise = await linhas();
    expect(numeros(emAnalise)).toEqual(["31250", "31252"]);
    expect(emAnalise[1].textContent).toContain("com Faturista Inventada Dois");
    etapa(/^Concluídas/);
    expect(numeros(await linhas())).toEqual(["31200", "31201"]);
  });

  it("em Minhas, Em análise e Concluídas mostram só as da pessoa e a contagem acompanha; Fila e Envios não mudam", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    fireEvent.click(within(recorte()).getByRole("button", { name: "Minhas" }));

    expect(marcado()).toEqual(["Minhas"]);
    expect(within(esteira()).getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Envios 4",
      "Fila 2",
      "Em análise 1",
      "Concluídas 40",
      // Arquivadas não muda com o filtro (issue #1958).
      "Arquivadas 0",
    ]);
    expect(numeros(await linhas())).toEqual(["31245", "31246"]);
    etapa(/^Em análise/);
    expect(numeros(await linhas())).toEqual(["31250"]);
    etapa(/^Concluídas/);
    expect(numeros(await linhas())).toEqual(["31200"]);
    etapa(/^Envios/);
    expect(await linhas()).toHaveLength(4);
  });

  it("a escolha fica guardada no navegador e volta na próxima vez que a tela abre", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    fireEvent.click(within(recorte()).getByRole("button", { name: "Minhas" }));
    expect(window.localStorage.getItem(CHAVE_DO_RECORTE)).toBe("minhas");
    cleanup();

    render(<ContasMedicasPage />);
    await linhas();
    await waitFor(() => expect(marcado()).toEqual(["Minhas"]));
    etapa(/^Em análise/);
    expect(numeros(await linhas())).toEqual(["31250"]);
  });

  it("a escolha guardada que não é Todas nem Minhas vale como Todas", async () => {
    window.localStorage.setItem(CHAVE_DO_RECORTE, "outra-coisa");
    render(<ContasMedicasPage />);
    await linhas();

    expect(marcado()).toEqual(["Todas"]);
  });

  it("com a leitura e a escrita do navegador falhando, a tela abre em Todas e o filtro segue funcionando", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("armazenamento bloqueado");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("cota cheia");
    });
    render(<ContasMedicasPage />);
    await linhas();

    expect(marcado()).toEqual(["Todas"]);
    fireEvent.click(within(recorte()).getByRole("button", { name: "Minhas" }));
    expect(marcado()).toEqual(["Minhas"]);
  });

  it("a conta de outra faturista mostra o nome dela, sem ação de abrir, com a dica de com quem está", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    etapa(/^Em análise/);
    const [, daColega] = await linhas();
    expect(daColega.textContent).toContain("com Faturista Inventada Dois");
    expect(within(daColega).queryByRole("link")).toBeNull();
    fireEvent.focus(within(daColega).getByLabelText("Conta de outra faturista"));
    expect((await within(daColega).findByRole("tooltip")).textContent).toBe(
      "Esta conta está com Faturista Inventada Dois.",
    );

    etapa(/^Concluídas/);
    const [, concluidaDaColega] = await linhas();
    expect(within(concluidaDaColega).queryByRole("link")).toBeNull();
  });
});

describe("o cartão do envio (issue #1336)", () => {
  const ENVIOS: ItemDaFila[] = [
    conta({ id: "na-fila", numero_atendimento: "31302", numero_conta: "48001", prontuario_paginas: 212 }),
    conta({
      id: "falta-pront",
      numero_atendimento: "31318",
      numero_conta: "48018",
      situacao: "AGUARDANDO_ARQUIVO",
      falta: "prontuario",
    }),
    conta({
      id: "falta-conta",
      numero_atendimento: "31320",
      numero_conta: null,
      periodo_inicio: null,
      periodo_fim: null,
      situacao: "AGUARDANDO_ARQUIVO",
      falta: "conta",
      prontuario_paginas: 1,
    }),
    conta({ id: "rodando", numero_atendimento: "31310", situacao: "PROCESSANDO", prontuario_paginas: 40 }),
    conta({ id: "erro", numero_atendimento: "31260", situacao: "ERRO", erro_motivo: "Não consegui ler a conta inteira" }),
  ];

  async function cartoes(): Promise<HTMLElement[]> {
    filaDoServidor = { ...FILA, meus_envios: ENVIOS };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);
    return linhas();
  }

  function quadrado(cartao: HTMLElement, nome: "Conta" | "Prontuário"): HTMLElement {
    return within(cartao).getByRole("region", { name: nome });
  }

  it("cada conta vira um cartão com o quadrado Conta e o quadrado Prontuário", async () => {
    const itens = await cartoes();

    for (const cartao of itens) {
      expect(quadrado(cartao, "Conta")).toBeTruthy();
      expect(quadrado(cartao, "Prontuário")).toBeTruthy();
    }
  });

  it("o topo do cartão mostra o número e o rótulo do paciente, sem a palavra Atendimento (issue #1951)", async () => {
    filaDoServidor = {
      ...FILA,
      meus_envios: [conta({ id: "com-nome", numero_atendimento: "31302", paciente_rotulo: "Sicrana Z." })],
    };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);

    const [cartao] = await linhas();
    const topo = within(cartao).getByRole("button", { name: /^31302/ });
    expect(topo.textContent).toBe("31302Sicrana Z.");
    expect(cartao.textContent).not.toMatch(/atendimento/i);
  });

  it("o arquivo que chegou fica verde, com o número e o período da conta e as páginas do prontuário", async () => {
    const [chegou] = await cartoes();

    const daConta = quadrado(chegou, "Conta");
    const doProntuario = quadrado(chegou, "Prontuário");
    expect(daConta.getAttribute("data-estado")).toBe("chegou");
    expect(daConta.textContent).toContain("48001");
    expect(daConta.textContent).toContain("01/10 a 05/10");
    expect(doProntuario.getAttribute("data-estado")).toBe("chegou");
    expect(doProntuario.textContent).toContain("212 páginas");
    expect(chegou.textContent).not.toContain("Falta enviar");
    expect(within(chegou).queryByRole("button", { name: /^Enviar (a conta|o prontuário)$/ })).toBeNull();
  });

  it("uma página só sai no singular", async () => {
    const itens = await cartoes();

    expect(quadrado(itens[2], "Prontuário").textContent).toContain("1 página");
    expect(quadrado(itens[2], "Prontuário").textContent).not.toContain("1 páginas");
  });

  it("o arquivo que falta fica tracejado, diz Falta enviar e tem o botão só dele", async () => {
    const itens = await cartoes();

    const semProntuario = quadrado(itens[1], "Prontuário");
    expect(semProntuario.getAttribute("data-estado")).toBe("falta");
    expect(semProntuario.className).toContain("border-dashed");
    expect(semProntuario.textContent).toContain("Falta enviar");
    expect(within(semProntuario).getByRole("button", { name: "Enviar o prontuário" })).toBeTruthy();
    expect(quadrado(itens[1], "Conta").getAttribute("data-estado")).toBe("chegou");
    expect(quadrado(itens[1], "Conta").textContent).toContain("48018");

    const semConta = quadrado(itens[2], "Conta");
    expect(semConta.getAttribute("data-estado")).toBe("falta");
    expect(semConta.textContent).toContain("Falta enviar");
    expect(within(semConta).getByRole("button", { name: "Enviar a conta" })).toBeTruthy();
    expect(within(itens[2]).queryByRole("button", { name: "Enviar o prontuário" })).toBeNull();
  });

  it("o botão do quadrado que falta abre o seletor de arquivos", async () => {
    const abrir = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    const itens = await cartoes();

    fireEvent.click(within(quadrado(itens[1], "Prontuário")).getByRole("button", { name: "Enviar o prontuário" }));
    expect(abrir).toHaveBeenCalledTimes(1);
    fireEvent.click(within(quadrado(itens[2], "Conta")).getByRole("button", { name: "Enviar a conta" }));
    expect(abrir).toHaveBeenCalledTimes(2);
    abrir.mockRestore();
  });

  it("no visual novo cada cartão abre com o selo cinza da situação, sem borda colorida (issue #2411)", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    try {
      const itens = await cartoes();

      for (const cartao of itens) {
        const selo = cartao.querySelector("[data-nivel]");
        expect(selo?.getAttribute("data-nivel")).toBe("0");
        expect(cartao.querySelector("article")?.className ?? "").not.toMatch(/border-l-/);
      }
      expect(itens[4].querySelector("[data-nivel]")?.textContent).toBe("Erro");
      const larguras = itens.map((cartao) => (cartao.querySelector("[data-nivel]") as HTMLElement).style.width);
      expect(new Set(larguras).size).toBe(1);
      expect(larguras[0]).toMatch(/px$/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("no celular os quadrados ficam um embaixo do outro, lado a lado só da tela pequena para cima", async () => {
    const [cartao] = await cartoes();

    const grade = quadrado(cartao, "Conta").parentElement as HTMLElement;
    expect(grade.className.split(" ")).toEqual(expect.arrayContaining(["grid", "grid-cols-1", "sm:grid-cols-2"]));
    expect(grade.className).not.toMatch(/(^| )grid-cols-2/);
  });

  it("Fila, Minhas e Concluídas continuam na linha, sem os quadrados", async () => {
    filaDoServidor = { ...FILA, meus_envios: ENVIOS };
    render(<ContasMedicasPage />);
    await linhas();

    for (const nome of [/^Fila/, /^Em análise/, /^Concluídas/]) {
      etapa(nome);
      const itens = await linhas();
      for (const item of itens) {
        expect(within(item).queryByRole("region", { name: "Conta" })).toBeNull();
        expect(item.querySelector("article")).toBeNull();
      }
    }
  });
});

describe("os dados da conta e do prontuário no cartão (issue #1419)", () => {
  const ENVIOS: ItemDaFila[] = [
    conta({
      id: "na-fila",
      numero_atendimento: "31302",
      operadora: "ASSIM",
      dias_internacao: 4,
      prontuario_paginas: 1946,
      prontuario_paginas_ocr: 37,
    }),
    conta({
      id: "de-antes",
      numero_atendimento: "31303",
      operadora: "ASSIM",
      dias_internacao: 1,
      prontuario_paginas: 212,
      prontuario_paginas_ocr: null,
    }),
    // A conta que voltou para a fila guarda a nota e o valor da análise de
    // antes; as contagens o backend só manda na conta pronta, que não fica aqui.
    conta({
      id: "de-volta",
      numero_atendimento: "31304",
      operadora: "ASSIM",
      dias_internacao: 4,
      prontuario_paginas: 300,
      prontuario_paginas_ocr: 1,
      nota_entrada: 74,
      valor_apontado: 584.6,
      itens_total: 9,
    }),
    conta({ id: "sem-escaneada", numero_atendimento: "31305", prontuario_paginas: 80, prontuario_paginas_ocr: 0 }),
  ];

  async function cartoes(): Promise<HTMLElement[]> {
    filaDoServidor = { ...FILA, meus_envios: ENVIOS };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);
    return linhas();
  }

  function quadrado(cartao: HTMLElement, nome: "Conta" | "Prontuário"): HTMLElement {
    return within(cartao).getByRole("region", { name: nome });
  }

  it("o quadrado da Conta mostra a operadora e os dias de internação", async () => {
    const [naFila, deAntes] = await cartoes();

    expect(quadrado(naFila, "Conta").textContent).toContain("ASSIM");
    expect(quadrado(naFila, "Conta").textContent).toContain("4 dias de internação");
    expect(quadrado(deAntes, "Conta").textContent).toContain("1 dia de internação");
  });

  it("o quadrado do Prontuário mostra as páginas escaneadas, e o de antes desta fatia não desenha a linha", async () => {
    const [naFila, deAntes, deVolta] = await cartoes();

    expect(quadrado(naFila, "Prontuário").textContent).toContain("37 escaneadas, lidas por OCR");
    expect(quadrado(deVolta, "Prontuário").textContent).toContain("1 escaneada, lida por OCR");
    expect(quadrado(deAntes, "Prontuário").textContent).toContain("212 páginas");
    expect(quadrado(deAntes, "Prontuário").textContent).not.toMatch(/escanead|OCR/);
  });

  it("a conta pronta vai para a Fila com as contagens na linha, sem desenhar nada na que veio antes desta fatia", async () => {
    filaDoServidor = {
      ...FILA,
      fila: [
        conta({ id: "pronta", numero_atendimento: "31304", situacao: "A_FAZER", itens_lidos: 42, eventos_lidos: 15 }),
        conta({ id: "de-antes", numero_atendimento: "31303", situacao: "A_FAZER" }),
      ],
    };
    render(<ContasMedicasPage />);

    const [pronta, deAntes] = await linhas();
    expect(pronta.textContent).toContain("42 itens, 15 eventos");
    expect(deAntes.textContent).not.toMatch(/itens|eventos/);
  });

  it("o prontuário sem folha escaneada diz que nenhuma vai por OCR", async () => {
    const itens = await cartoes();

    expect(quadrado(itens[3], "Prontuário").textContent).toContain("nenhuma escaneada");
    expect(quadrado(itens[3], "Prontuário").textContent).not.toContain("0 escaneadas");
  });

  it("nenhum valor em reais aparece no cartão", async () => {
    const itens = await cartoes();

    for (const cartao of itens) {
      expect(cartao.textContent).not.toContain("R$");
      expect(cartao.textContent).not.toContain("584,60");
    }
  });
});

describe("o Código do erro no cartão (issue #1337)", () => {
  const DETALHE = "OverloadedError, HTTP 529, etapa passo_a (leitura do prontuário pela IA), ia.py:497";
  const ENVIOS: ItemDaFila[] = [
    conta({
      id: "erro-ia",
      numero_atendimento: "31260",
      numero_conta: "48001",
      situacao: "ERRO",
      prontuario_paginas: 212,
      erro_motivo: "A IA está fora do ar ou sobrecarregada agora.",
      erro_codigo: "CM-IA-FORA-DO-AR",
      erro_detalhe: DETALHE,
      erro_em: "2026-11-01T17:32:00+00:00",
      erro_arquivo: "prontuario",
      erro_acao: "analisar_de_novo",
    }),
    conta({
      id: "erro-conta",
      numero_atendimento: "31261",
      numero_conta: "48002",
      situacao: "ERRO",
      prontuario_paginas: 40,
      erro_motivo: "Não consegui ler a conta inteira: os itens lidos somam R$ 3.091,70 e o total da conta é R$ 3.101,70.",
      erro_codigo: "CM-ARQ-SOMA",
      erro_detalhe: "FalhaDeLeitura, etapa leitura_da_conta (leitura da conta), processamento.py:396",
      erro_em: "2026-11-01T12:05:00+00:00",
      erro_arquivo: "conta",
      erro_acao: "enviar_de_novo",
    }),
    conta({ id: "na-fila", numero_atendimento: "31302", prontuario_paginas: 10 }),
  ];

  async function cartoes(): Promise<HTMLElement[]> {
    filaDoServidor = { ...FILA, meus_envios: ENVIOS };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);
    return linhas();
  }

  function quadrado(cartao: HTMLElement, nome: "Conta" | "Prontuário"): HTMLElement {
    return within(cartao).getByRole("region", { name: nome });
  }

  function areaDeTransferencia(writeText: (texto: string) => Promise<void>) {
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  }

  it("o quadrado do arquivo em que a análise parou fica vermelho, e o outro continua verde", async () => {
    const [daIA, daConta] = await cartoes();

    expect(quadrado(daIA, "Prontuário").getAttribute("data-estado")).toBe("erro");
    expect(quadrado(daIA, "Prontuário").textContent).toContain("212 páginas");
    expect(quadrado(daIA, "Conta").getAttribute("data-estado")).toBe("chegou");
    expect(quadrado(daConta, "Conta").getAttribute("data-estado")).toBe("erro");
    expect(quadrado(daConta, "Conta").textContent).toContain("48002");
    expect(quadrado(daConta, "Prontuário").getAttribute("data-estado")).toBe("chegou");
  });

  it("a frase e o código aparecem embaixo dos quadrados", async () => {
    const [daIA, daConta] = await cartoes();

    expect(daIA.textContent).toContain("A IA está fora do ar ou sobrecarregada agora.");
    expect(within(daIA).getByText("CM-IA-FORA-DO-AR")).toBeTruthy();
    expect(daConta.textContent).toContain("os itens lidos somam R$ 3.091,70 e o total da conta é R$ 3.101,70.");
    expect(within(daConta).getByText("CM-ARQ-SOMA")).toBeTruthy();
  });

  it("Ver detalhes abre o detalhe técnico para a TI", async () => {
    const [daIA] = await cartoes();
    const ver = within(daIA).getByRole("button", { name: "Ver detalhes" });
    expect(ver.getAttribute("aria-expanded")).toBe("false");
    expect(daIA.textContent).not.toContain(DETALHE);

    fireEvent.click(ver);

    expect(ver.getAttribute("aria-expanded")).toBe("true");
    expect(daIA.textContent).toContain(DETALHE);
  });

  it("Copiar para a TI leva o código, o atendimento, a conta, a data e a hora e o detalhe", async () => {
    const writeText = vi.fn<(texto: string) => Promise<void>>(async () => {});
    areaDeTransferencia(writeText);
    const [daIA] = await cartoes();

    fireEvent.click(within(daIA).getByRole("button", { name: "Copiar para a TI" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0][0]).toBe(
      [
        "Código do erro: CM-IA-FORA-DO-AR",
        "Atendimento: 31260",
        "Conta: 48001",
        "Data e hora: 01/11/2026 14:32",
        `Detalhe: ${DETALHE}`,
      ].join("\n"),
    );
    expect(await within(daIA).findByText("Copiado. Cole na conversa com a TI.")).toBeTruthy();
  });

  it("quando o navegador não copia, o texto fica numa caixa para copiar à mão", async () => {
    areaDeTransferencia(async () => {
      throw new Error("negado");
    });
    const [, daConta] = await cartoes();

    fireEvent.click(within(daConta).getByRole("button", { name: "Copiar para a TI" }));

    const caixa = (await within(daConta).findByRole("textbox")) as HTMLTextAreaElement;
    expect(caixa.value).toContain("Código do erro: CM-ARQ-SOMA");
    expect(caixa.value).toContain("Data e hora: 01/11/2026 09:05");
    expect(daConta.textContent).toContain("copie com Ctrl+C");
  });

  it("a folha digitalizada que não deu para ler deixa o prontuário vermelho, com a frase, o código e Enviar de novo (issue #1400)", async () => {
    const frase =
      "Não dá para analisar esta conta: a ficha de anestesia (página 214) é uma folha digitalizada que não consegui ler. Digitalize de novo, com a folha em pé, e envie o prontuário de novo.";
    filaDoServidor = {
      ...FILA,
      meus_envios: [
        conta({
          id: "erro-digitalizada",
          numero_atendimento: "31262",
          numero_conta: "48003",
          situacao: "ERRO",
          prontuario_paginas: 300,
          erro_motivo: frase,
          erro_codigo: "CM-ARQ-DIGITALIZADO",
          erro_detalhe: "FalhaDeLeitura, etapa leitura_do_prontuario (leitura do prontuário), processamento.py:441",
          erro_em: "2026-11-03T12:05:00+00:00",
          erro_arquivo: "prontuario",
          erro_acao: "enviar_de_novo",
        }),
      ],
    };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);
    const [cartao] = await linhas();

    expect(quadrado(cartao, "Prontuário").getAttribute("data-estado")).toBe("erro");
    expect(quadrado(cartao, "Conta").getAttribute("data-estado")).toBe("chegou");
    expect(cartao.textContent).toContain(frase);
    expect(within(cartao).getByText("CM-ARQ-DIGITALIZADO")).toBeTruthy();
    expect(within(cartao).getByRole("button", { name: "Enviar de novo" })).toBeTruthy();
    expect(within(cartao).queryByRole("button", { name: "Analisar de novo" })).toBeNull();
  });

  it("a conta que não está em Erro não tem código nem os botões da TI", async () => {
    const itens = await cartoes();

    expect(within(itens[2]).queryByRole("button", { name: "Ver detalhes" })).toBeNull();
    expect(within(itens[2]).queryByRole("button", { name: "Copiar para a TI" })).toBeNull();
    expect(quadrado(itens[2], "Conta").getAttribute("data-estado")).toBe("chegou");
  });
});

describe("Descartar um envio (issue #1338)", () => {
  const ENVIOS: ItemDaFila[] = [
    conta({ id: "erro", numero_atendimento: "31260", situacao: "ERRO", pode_descartar: true }),
    conta({ id: "falta-pront", numero_atendimento: "31318", situacao: "AGUARDANDO_ARQUIVO", falta: "prontuario", pode_descartar: true }),
    conta({ id: "falta-conta", numero_atendimento: "31320", situacao: "AGUARDANDO_ARQUIVO", falta: "conta", pode_descartar: true }),
    conta({ id: "na-fila", numero_atendimento: "31302", situacao: "NA_FILA", pode_descartar: false }),
    conta({ id: "rodando", numero_atendimento: "31310", situacao: "PROCESSANDO", pode_descartar: false }),
    // O envio de outra pessoa que a lista trouxesse sem permissão de descartar.
    conta({ id: "da-outra", numero_atendimento: "31330", situacao: "ERRO", pode_descartar: false }),
  ];

  async function cartoes(): Promise<HTMLElement[]> {
    filaDoServidor = { ...FILA, meus_envios: ENVIOS };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);
    return linhas();
  }

  const descartes = () => chamadas.filter((c) => c.url.endsWith("/descartar"));

  afterEach(() => vi.restoreAllMocks());

  it("o botão aparece no Erro e no arquivo faltando que a pessoa pode descartar, e em nenhum outro", async () => {
    const itens = await cartoes();
    const tem = (cartao: HTMLElement) => within(cartao).queryByRole("button", { name: "Descartar" }) !== null;

    expect(itens.map(tem)).toEqual([true, true, true, false, false, false]);
  });

  it("pergunta antes de apagar, e cancelar não apaga nada", async () => {
    const perguntar = vi.spyOn(window, "confirm").mockReturnValue(false);
    const itens = await cartoes();

    fireEvent.click(within(itens[0]).getByRole("button", { name: "Descartar" }));

    expect(perguntar).toHaveBeenCalledWith("Descartar o atendimento 31260? Os arquivos serão apagados.");
    await new Promise((r) => setTimeout(r, 0));
    expect(descartes()).toEqual([]);
  });

  it("confirmado, chama a rota da conta e relê a lista", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const itens = await cartoes();
    const leiturasAntes = chamadas.filter((c) => c.url === "/api/contas-medicas/meus-envios").length;

    fireEvent.click(within(itens[1]).getByRole("button", { name: "Descartar" }));

    await waitFor(() => expect(descartes()).toHaveLength(1));
    const [descarte] = descartes();
    expect(descarte.url).toBe("/api/contas-medicas/contas/falta-pront/descartar");
    expect(descarte.init?.method).toBe("POST");
    expect(new Headers(descarte.init?.headers).get("Authorization")).toBe("Bearer token-de-teste");
    await waitFor(() =>
      expect(chamadas.filter((c) => c.url === "/api/contas-medicas/meus-envios").length).toBeGreaterThan(leiturasAntes),
    );
  });

  it("a recusa do servidor aparece com a frase dele", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    respostaDoDescarte = () =>
      new Response(JSON.stringify({ detail: "A conta já tem Guia e não pode ser descartada." }), { status: 409 });
    const itens = await cartoes();

    fireEvent.click(within(itens[0]).getByRole("button", { name: "Descartar" }));

    expect((await screen.findByRole("alert")).textContent).toContain("A conta já tem Guia e não pode ser descartada.");
  });
});

describe("Analisar de novo sem anexar o PDF (issue #1339)", () => {
  const DA_IA = conta({
    id: "erro-ia",
    numero_atendimento: "31260",
    situacao: "ERRO",
    erro_motivo: "A IA está fora do ar ou sobrecarregada agora.",
    erro_codigo: "CM-IA-FORA-DO-AR",
    erro_arquivo: "prontuario",
    erro_acao: "analisar_de_novo",
  });
  const DO_ARQUIVO = conta({
    id: "erro-conta",
    numero_atendimento: "31261",
    situacao: "ERRO",
    erro_motivo: "Não consegui ler a conta inteira",
    erro_codigo: "CM-ARQ-SOMA",
    erro_arquivo: "conta",
    erro_acao: "enviar_de_novo",
  });

  async function cartoes(): Promise<HTMLElement[]> {
    filaDoServidor = { ...FILA, meus_envios: [DA_IA, DO_ARQUIVO] };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);
    return linhas();
  }

  it("o erro da IA mostra Analisar de novo no lugar de Enviar de novo, e o erro do arquivo continua com Enviar de novo", async () => {
    const [daIA, doArquivo] = await cartoes();

    expect(within(daIA).getByRole("button", { name: "Analisar de novo" })).toBeTruthy();
    expect(within(daIA).queryByRole("button", { name: "Enviar de novo" })).toBeNull();
    expect(within(doArquivo).getByRole("button", { name: "Enviar de novo" })).toBeTruthy();
    expect(within(doArquivo).queryByRole("button", { name: "Analisar de novo" })).toBeNull();
  });

  it("o clique chama a rota da conta, sem arquivo, e o cartão passa para Na fila", async () => {
    aoAnalisarDeNovo = () => {
      filaDoServidor = {
        ...FILA,
        meus_envios: [conta({ id: "erro-ia", numero_atendimento: "31260", situacao: "NA_FILA" }), DO_ARQUIVO],
      };
      return new Response(JSON.stringify({ situacao: "NA_FILA" }));
    };
    const [daIA] = await cartoes();

    fireEvent.click(within(daIA).getByRole("button", { name: "Analisar de novo" }));

    await waitFor(async () => expect((await linhas())[0].textContent).toContain("Na fila"));
    const chamada = chamadas.find((c) => c.url.endsWith("/analisar-de-novo"));
    expect(chamada?.url).toBe("/api/contas-medicas/contas/erro-ia/analisar-de-novo");
    expect(chamada?.init?.method).toBe("POST");
    expect(chamada?.init?.body).toBeUndefined();
    expect((chamada?.init?.headers as Record<string, string>).Authorization).toBe("Bearer token-de-teste");
    expect(within((await linhas())[0]).queryByRole("button", { name: "Analisar de novo" })).toBeNull();
  });

  it("a recusa do servidor aparece no cartão com a frase dele", async () => {
    aoAnalisarDeNovo = () =>
      new Response(JSON.stringify({ detail: "O PDF já passou dos 7 dias e saiu do sistema. Envie de novo." }), {
        status: 409,
      });
    const [daIA] = await cartoes();

    fireEvent.click(within(daIA).getByRole("button", { name: "Analisar de novo" }));

    expect((await within(daIA).findByRole("alert")).textContent).toBe(
      "O PDF já passou dos 7 dias e saiu do sistema. Envie de novo.",
    );
  });

  it("Descartar convive com Analisar de novo e com Enviar de novo no cartão em Erro (issues #1338 e #1339)", async () => {
    filaDoServidor = {
      ...FILA,
      meus_envios: [{ ...DA_IA, pode_descartar: true }, { ...DO_ARQUIVO, pode_descartar: true }],
    };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);
    const [daIA, doArquivo] = await linhas();
    const botoes = (cartao: HTMLElement) =>
      within(cartao)
        .getAllByRole("button")
        .map((b) => b.textContent)
        .filter((t) => t === "Analisar de novo" || t === "Enviar de novo" || t === "Descartar");

    expect(botoes(daIA)).toEqual(["Analisar de novo", "Descartar"]);
    expect(botoes(doArquivo)).toEqual(["Enviar de novo", "Descartar"]);
  });
});

describe("Analisar assim mesmo a conta parada por folha escaneada ilegível (issue #1401)", () => {
  const DIGITALIZADO = conta({
    id: "erro-digitalizado",
    numero_atendimento: "31262",
    situacao: "ERRO",
    erro_motivo: "Não dá para analisar esta conta: 3 das 10 páginas do prontuário deste período são folhas digitalizadas que não consegui ler.",
    erro_codigo: "CM-ARQ-DIGITALIZADO",
    erro_arquivo: "prontuario",
    erro_acao: "enviar_de_novo",
    pode_analisar_assim_mesmo: true,
  });
  const SEM_PODER = { ...DIGITALIZADO, id: "erro-vencido", numero_atendimento: "31263", pode_analisar_assim_mesmo: false };
  const DO_ARQUIVO = conta({
    id: "erro-conta",
    numero_atendimento: "31261",
    situacao: "ERRO",
    erro_motivo: "Não consegui ler a conta inteira",
    erro_codigo: "CM-ARQ-SOMA",
    erro_arquivo: "conta",
    erro_acao: "enviar_de_novo",
  });

  async function cartoes(): Promise<HTMLElement[]> {
    filaDoServidor = { ...FILA, meus_envios: [DIGITALIZADO, SEM_PODER, DO_ARQUIVO] };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);
    return linhas();
  }

  const botoes = (cartao: HTMLElement) =>
    within(cartao)
      .getAllByRole("button")
      .map((b) => b.textContent)
      .filter((t) => t === "Analisar assim mesmo" || t === "Analisar de novo" || t === "Enviar de novo");

  it("aparece ao lado de Enviar de novo só quando o servidor deixa", async () => {
    const [digitalizado, semPoder, doArquivo] = await cartoes();

    expect(botoes(digitalizado)).toEqual(["Enviar de novo", "Analisar assim mesmo"]);
    expect(botoes(semPoder)).toEqual(["Enviar de novo"]);
    expect(botoes(doArquivo)).toEqual(["Enviar de novo"]);
  });

  it("o clique chama a rota da conta, sem arquivo, e o cartão passa para Na fila", async () => {
    aoAnalisarDeNovo = () => {
      filaDoServidor = {
        ...FILA,
        meus_envios: [conta({ id: "erro-digitalizado", numero_atendimento: "31262", situacao: "NA_FILA" })],
      };
      return new Response(JSON.stringify({ situacao: "NA_FILA" }));
    };
    const [digitalizado] = await cartoes();

    fireEvent.click(within(digitalizado).getByRole("button", { name: "Analisar assim mesmo" }));

    await waitFor(async () => expect((await linhas())[0].textContent).toContain("Na fila"));
    const chamada = chamadas.find((c) => c.init?.method === "POST");
    expect(chamada?.url).toBe("/api/contas-medicas/contas/erro-digitalizado/analisar-assim-mesmo");
    expect(chamada?.init?.body).toBeUndefined();
    expect((chamada?.init?.headers as Record<string, string>).Authorization).toBe("Bearer token-de-teste");
  });

  it("a recusa do servidor aparece no cartão com a frase dele", async () => {
    aoAnalisarDeNovo = () =>
      new Response(JSON.stringify({ detail: "O PDF já passou dos 7 dias e saiu do sistema. Envie de novo." }), {
        status: 409,
      });
    const [digitalizado] = await cartoes();

    fireEvent.click(within(digitalizado).getByRole("button", { name: "Analisar assim mesmo" }));

    expect((await within(digitalizado).findByRole("alert")).textContent).toBe(
      "O PDF já passou dos 7 dias e saiu do sistema. Envie de novo.",
    );
  });
});

describe("cada bloco pela permissão de /contas-medicas/me", () => {
  it("quem só envia vê o envio e Envios, e a tela nem pede a Fila", async () => {
    permissoes = [ENVIAR];
    render(<ContasMedicasPage />);

    const itens = await linhas();

    expect(screen.getByRole("region", { name: "Envio de contas" })).toBeTruthy();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Envios 4"]);
    expect(itens[0].querySelector(".tabular-nums")?.textContent).toBe("31302");
    expect(chamadas.some((c) => c.url === "/api/contas-medicas/fila")).toBe(false);
  });

  it("quem só analisa vê Fila, Em análise, Concluídas e Arquivadas, sem o envio e sem Envios", async () => {
    permissoes = [ANALISAR];
    render(<ContasMedicasPage />);

    await linhas();

    expect(screen.queryByRole("region", { name: "Envio de contas" })).toBeNull();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Fila 2",
      "Em análise 2",
      "Concluídas 130",
      "Arquivadas 7",
    ]);
    expect(chamadas.some((c) => c.url === "/api/contas-medicas/meus-envios")).toBe(false);
  });

  it("quem não tem nenhuma das duas (o credenciamento) não vê envio nem lista", async () => {
    permissoes = ["contratos_avisos"];
    render(<ContasMedicasPage />);

    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/contas-medicas/me")).toBe(true));

    await waitFor(() => expect(screen.queryByText("Carregando a fila")).toBeNull());
    expect(screen.queryByRole("region", { name: "Envio de contas" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Lista de contas" })).toBeNull();
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
  });

  it("quem tem as duas tem o botão do envio e as cinco abas (issues #1954 e #1958)", async () => {
    render(<ContasMedicasPage />);

    await linhas();

    expect(screen.getByRole("button", { name: "Enviar contas" })).toBeTruthy();
    expect(screen.getAllByRole("tab")).toHaveLength(5);
  });
});

describe("o Processamento visível (issue #1416)", () => {
  // Quatro minutos e uns segundos antes: a pílula diz "há 4 min".
  const DESDE = new Date(Date.now() - 4 * 60_000 - 5_000).toISOString();
  const RODANDO = conta({
    id: "rodando",
    numero_atendimento: "31310",
    situacao: "PROCESSANDO",
    etapa: "IA_LENDO_PRONTUARIO",
    parte: 3,
    partes: 7,
    processando_desde: DESDE,
    tentativa: 2,
  });
  const ESPERANDO = conta({ id: "na-fila", numero_atendimento: "31302", situacao: "NA_FILA" });

  function leiturasDosEnvios(): number {
    return chamadas.filter((c) => c.url === "/api/contas-medicas/meus-envios").length;
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it("a pílula diz Processando, a etapa, a parte e o tempo, e o cartão diz a tentativa", async () => {
    filaDoServidor = { ...FILA, meus_envios: [RODANDO] };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);

    const [cartao] = await linhas();

    expect(cartao.textContent).toContain("Processando, IA lendo o prontuário, parte 3 de 7, há 4 min");
    expect(cartao.textContent).toContain("tentativa 2 de 3");
    expect(cartao.textContent).not.toContain("Pronta em instantes");
  });

  it("com conta Processando, a tela relê a cada 5 s", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    filaDoServidor = { ...FILA, meus_envios: [RODANDO, ESPERANDO] };
    render(<ContasMedicasPage />);
    await linhas();
    const antes = leiturasDosEnvios();

    await vi.advanceTimersByTimeAsync(5_000);

    expect(leiturasDosEnvios()).toBe(antes + 1);
  });

  it("sem nenhuma conta Processando, a tela relê a cada 20 s", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    filaDoServidor = { ...FILA, meus_envios: [ESPERANDO] };
    render(<ContasMedicasPage />);
    await linhas();
    const antes = leiturasDosEnvios();

    await vi.advanceTimersByTimeAsync(5_000);
    expect(leiturasDosEnvios()).toBe(antes);

    await vi.advanceTimersByTimeAsync(15_000);
    expect(leiturasDosEnvios()).toBe(antes + 1);
  });

  it("a conta que some da lista por ter ficado pronta avisa que foi para a Fila, pelo número e o rótulo", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    filaDoServidor = { ...FILA, meus_envios: [{ ...RODANDO, paciente_rotulo: "Fulana T." }, ESPERANDO] };
    render(<ContasMedicasPage />);
    await linhas();
    expect(screen.queryByText(/foi para a Fila/)).toBeNull();

    filaDoServidor = { ...FILA, meus_envios: [ESPERANDO] };
    await vi.advanceTimersByTimeAsync(5_000);

    expect((await screen.findByText(/foi para a Fila/)).textContent).toBe("31310 Fulana T. ficou pronta e foi para a Fila");
  });
});

describe("a Previsão e a barra de tempos (issue #1417)", () => {
  const minutos = (n: number) => new Date(Date.now() + n * 60_000 + 30_000).toISOString();
  const RODANDO = conta({
    id: "rodando",
    numero_atendimento: "31310",
    situacao: "PROCESSANDO",
    etapa: "CONFERINDO",
    processando_desde: new Date(Date.now() - 4 * 60_000).toISOString(),
    previsao_pronta_em: minutos(7),
    demorando: false,
  });
  const DEMORANDO = conta({
    ...RODANDO,
    id: "demorando",
    numero_atendimento: "31311",
    processando_desde: new Date(Date.now() - 30 * 60_000).toISOString(),
    previsao_pronta_em: new Date().toISOString(),
    demorando: true,
  });
  const ESPERANDO = conta({
    id: "na-fila",
    numero_atendimento: "31302",
    situacao: "NA_FILA",
    posicao_na_fila: 3,
    previsao_inicio_em: "2026-11-07T14:16:00Z",
    previsao_pronta_em: "2026-11-07T14:21:40Z",
  });
  const BARRA = {
    processando: 2,
    na_fila: 3,
    tempo_envio_a_fila_s: 1500,
    tempo_processamento_s: 600,
    fila_esvazia_em: "2026-11-07T15:42:00Z",
  };

  async function cartoes(): Promise<HTMLElement[]> {
    filaDoServidor = { ...FILA, meus_envios: [RODANDO, DEMORANDO, ESPERANDO], barra: BARRA };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);
    return linhas();
  }

  function pilula(cartao: HTMLElement): HTMLElement {
    return within(cartao).getByText(/^(Processando|Na fila)/);
  }

  it("a pílula Processando diz quanto falta, e a que passou de 2 vezes a Previsão fica âmbar", async () => {
    const [rodando, demorando] = await cartoes();

    expect(pilula(rodando).textContent).toBe("Processando, Conferindo, faltam ~8 min");
    expect(pilula(rodando).getAttribute("data-tom")).not.toBe("ambar");
    expect(pilula(demorando).textContent).toBe("Processando, Conferindo, há 30 min, demorando mais que o normal");
    expect(pilula(demorando).getAttribute("data-tom")).toBe("ambar");
  });

  it("a conta Na fila mostra a posição e as duas horas previstas", async () => {
    const [, , esperando] = await cartoes();

    expect(pilula(esperando).textContent).toBe("Na fila, 3ª");
    expect(esperando.textContent).toContain("começa por volta de 11:16, pronta por volta de 11:21");
  });

  it("a barra no topo da aba Envios mostra as contagens, os dois tempos e a hora em que a fila esvazia", async () => {
    await cartoes();

    const barra = screen.getByRole("status", { name: "Tempos da fila" });
    expect(within(barra).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "2 sendo lidas",
      "3 na fila",
      "do envio à Fila: ~25 min",
      "processamento: ~10 min",
      "a fila esvazia por volta de 12:42",
    ]);
  });

  it("a barra fica só na aba Envios", async () => {
    filaDoServidor = { ...FILA, barra: BARRA };
    render(<ContasMedicasPage />);
    await linhas();

    expect(screen.queryByRole("status", { name: "Tempos da fila" })).toBeNull();
  });
});

describe("o painel lateral do Processamento (issue #1418)", () => {
  const RODANDO = conta({
    id: "rodando",
    numero_atendimento: "31310",
    situacao: "PROCESSANDO",
    etapa: "IA_LENDO_PRONTUARIO",
    tentativa: 2,
    pode_descartar: false,
  });
  /** A resposta de quem não tem "painel completo": sem as chaves do custo. */
  const SEM_CUSTO: DetalheDoProcessamento = {
    id: "rodando",
    situacao: "PROCESSANDO",
    etapas: [
      { etapa: "LENDO_CONTA", estado: "feita", tempo_s: 3 },
      { etapa: "LENDO_PRONTUARIO", estado: "feita", tempo_s: 65 },
      { etapa: "IA_LENDO_PRONTUARIO", estado: "atual", tempo_s: 245 },
      { etapa: "CONFERINDO", estado: "falta", tempo_s: null },
      { etapa: "IA_MONTANDO_GUIA", estado: "falta", tempo_s: null },
    ],
    parte: 3,
    partes: 7,
    tentativa: 2,
    posicao_na_fila: null,
  };
  const COM_CUSTO: DetalheDoProcessamento = {
    ...SEM_CUSTO,
    modelo: "claude-sonnet-5-5",
    chamadas: 4,
    tokens_entrada: 3300,
    tokens_saida: 640,
    tokens_cache: 150,
    custo_usd: 0.0371,
  };

  async function abrirOPainel(): Promise<HTMLElement> {
    filaDoServidor = { ...FILA, meus_envios: [RODANDO] };
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);
    const [cartao] = await linhas();
    fireEvent.click(within(cartao).getByRole("article"));
    return screen.findByRole("dialog", { name: "Processamento do atendimento 31310" });
  }

  it("o clique no cartão abre o painel com as cinco etapas, o tempo de cada uma e a tentativa", async () => {
    detalheDoServidor = SEM_CUSTO;

    const painel = await abrirOPainel();

    expect(chamadas.some((c) => c.url === "/api/contas-medicas/contas/rodando/processamento")).toBe(true);
    await waitFor(() => expect(within(painel).getAllByRole("listitem")).toHaveLength(5));
    const etapas = within(painel).getAllByRole("listitem").map((li) => li.textContent);
    expect(etapas).toEqual([
      "Lendo a conta3 s",
      "Lendo o prontuário1 min 5 s",
      "IA lendo o prontuário, parte 3 de 7em curso, 4 min 5 s",
      "Conferindopor fazer",
      "IA montando o Guiapor fazer",
    ]);
    expect(painel.textContent).toContain("tentativa 2 de 3");
  });

  it("sem os campos de custo na resposta, a seção de custo não aparece", async () => {
    detalheDoServidor = SEM_CUSTO;

    const painel = await abrirOPainel();

    await waitFor(() => expect(within(painel).getAllByRole("listitem")).toHaveLength(5));
    expect(within(painel).queryByRole("region", { name: "Custo da IA" })).toBeNull();
    expect(painel.textContent).not.toContain("US$");
  });

  it("com os campos de custo, a seção mostra o modelo, as chamadas, os tokens e o custo", async () => {
    detalheDoServidor = COM_CUSTO;

    const painel = await abrirOPainel();

    const custo = await within(painel).findByRole("region", { name: "Custo da IA" });
    for (const trecho of ["claude-sonnet-5-5", "4", "3.300", "640", "150", "US$ 0,0371"]) {
      expect(custo.textContent).toContain(trecho);
    }
  });

  it("Fechar fecha o painel", async () => {
    detalheDoServidor = SEM_CUSTO;
    const painel = await abrirOPainel();

    fireEvent.click(within(painel).getByRole("button", { name: "Fechar" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("o envio", () => {
  it("soltar os PDFs envia todos e mostra o Último envio com as recusas", async () => {
    render(<ContasMedicasPage />);
    await linhas();
    fireEvent.click(screen.getByRole("button", { name: "Enviar contas" }));
    const area = screen.getByRole("region", { name: "Envio de contas" });

    fireEvent.drop(area, { dataTransfer: { files: [pdf("conta.pdf"), pdf("prontuario.pdf")] } });

    const ultimo = await screen.findByRole("region", { name: "Último envio" });
    await waitFor(() => expect(ultimo.textContent).toContain("31302, conta e prontuário"));
    expect(ultimo.textContent).toContain("31310, 2 parciais e prontuário");
    expect(ultimo.textContent).toContain("31318, falta o prontuário");
    expect(ultimo.textContent).toContain("Envie o prontuário atualizado.");
    expect(ultimo.textContent).toContain("Plano UNIMED RIO ENF ainda não configurado");
    expect(ultimo.textContent).toContain("conta-unimed.pdf, 31399");
    expect(ultimo.textContent).not.toMatch(/atendimento/i);

    const envio = chamadas.find((c) => c.url === "/api/contas-medicas/envios");
    expect(envio?.init?.method).toBe("POST");
    expect(((envio?.init?.body as FormData).getAll("arquivos") as File[]).map((f) => f.name)).toEqual([
      "conta.pdf",
      "prontuario.pdf",
    ]);
    await waitFor(() => expect(chamadas.filter((c) => c.url === "/api/contas-medicas/meus-envios")).toHaveLength(2));
  });

  it("Selecionar arquivos envia o que foi escolhido", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    fireEvent.change(screen.getByLabelText("Arquivos da conta e do prontuário"), {
      target: { files: [pdf("conta.pdf")] },
    });

    const ultimo = await screen.findByRole("region", { name: "Último envio" });
    await waitFor(() => expect(ultimo.textContent).toContain("31302, conta e prontuário"));
    expect(screen.getByRole("button", { name: "Selecionar arquivos" })).toBeTruthy();
  });
});

describe("o subtítulo da tela (issue #1950)", () => {
  it("é uma Legenda: some com as Legendas desligadas e volta com elas ligadas", async () => {
    render(comLegendas(false, <ContasMedicasPage />));

    await screen.findByRole("heading", { level: 1, name: "Contas médicas" });
    expect(screen.queryByText(/^Envie a conta e o prontuário do MV/)).toBeNull();
    cleanup();

    render(comLegendas(true, <ContasMedicasPage />));

    expect(await screen.findByText(/^Envie a conta e o prontuário do MV/)).toBeTruthy();
  });
});

describe("os botões das outras telas (issue #1950)", () => {
  it("saem da tela de contas, porque as abas da casca do módulo levam a elas", async () => {
    permissoes = [
      ENVIAR,
      ANALISAR,
      "painel_completo",
      "decidir_validacao",
      "conferencia_coordenacao",
      "contratos_avisos",
      "regra_contratual_tabelas",
      "habilitar_pessoas",
    ];
    render(<ContasMedicasPage />);

    await linhas();

    const destinos = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(destinos.length).toBeGreaterThan(0);
    for (const tela of ["painel", "validacao", "coordenacao", "contratos", "operadoras", "habilitacao"]) {
      expect(destinos).not.toContain(`/contas-medicas/${tela}`);
    }
  });
});

describe("a área de envio pelo botão Enviar contas (issue #1954)", () => {
  function botaoDeEnviar(): HTMLElement {
    return screen.getByRole("button", { name: "Enviar contas" });
  }

  it("quem analisa e envia começa com a área fechada, e o botão abre e fecha", async () => {
    render(<ContasMedicasPage />);
    await linhas();

    expect(screen.queryByRole("region", { name: "Envio de contas" })).toBeNull();
    expect(botaoDeEnviar().getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(botaoDeEnviar());
    expect(screen.getByRole("region", { name: "Envio de contas" })).toBeTruthy();
    expect(botaoDeEnviar().getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(botaoDeEnviar());
    expect(screen.queryByRole("region", { name: "Envio de contas" })).toBeNull();
  });

  it("quem só envia começa com a área aberta", async () => {
    permissoes = [ENVIAR];
    render(<ContasMedicasPage />);
    await linhas();

    expect(screen.getByRole("region", { name: "Envio de contas" })).toBeTruthy();
    expect(botaoDeEnviar().getAttribute("aria-expanded")).toBe("true");
  });

  it("arrastar PDFs sobre a lista, com a área fechada, mostra o realce, e soltar envia com os mesmos limites", async () => {
    render(<ContasMedicasPage />);
    await linhas();
    const lista = screen.getByRole("region", { name: "Lista de contas" });
    const arquivos = Array.from({ length: 31 }, (_, i) => pdf(`arquivo-${i + 1}.pdf`));
    const dataTransfer = { types: ["Files"], files: arquivos };

    expect(screen.queryByText("Solte os PDFs para enviar")).toBeNull();
    fireEvent.dragEnter(lista, { dataTransfer });
    fireEvent.dragOver(lista, { dataTransfer });
    expect(screen.getByText("Solte os PDFs para enviar")).toBeTruthy();

    fireEvent.drop(lista, { dataTransfer });

    expect(screen.queryByText("Solte os PDFs para enviar")).toBeNull();
    const ultimo = await screen.findByRole("region", { name: "Último envio" });
    await waitFor(() => expect(ultimo.textContent).toContain("31302, conta e prontuário"));
    expect(ultimo.textContent).toContain("O envio já tem 30 arquivos, o limite. Mande este num próximo envio.");
    expect(ultimo.textContent).toContain("arquivo-31.pdf");
    const envio = chamadas.find((c) => c.url === "/api/contas-medicas/envios");
    expect((envio?.init?.body as FormData).getAll("arquivos")).toHaveLength(30);
  });

  it("o realce some quando o arrasto sai da tela, e arrastar texto não acende nada", async () => {
    render(<ContasMedicasPage />);
    await linhas();
    const esteiraDaTela = esteira();

    fireEvent.dragEnter(esteiraDaTela, { dataTransfer: { types: ["Files"], files: [] } });
    expect(screen.getByText("Solte os PDFs para enviar")).toBeTruthy();
    fireEvent.dragLeave(esteiraDaTela, { dataTransfer: { types: ["Files"], files: [] } });
    expect(screen.queryByText("Solte os PDFs para enviar")).toBeNull();

    fireEvent.dragEnter(esteiraDaTela, { dataTransfer: { types: ["text/plain"], files: [] } });
    expect(screen.queryByText("Solte os PDFs para enviar")).toBeNull();
  });

  it("o botão tem a dica do que enviar e dos limites, e a área tem a Legenda, que some com as Legendas desligadas", async () => {
    render(comLegendas(true, <ContasMedicasPage />));
    await linhas();

    fireEvent.mouseEnter(botaoDeEnviar());
    const dica = screen.getByRole("tooltip");
    expect(dica.textContent).toContain("a conta e o prontuário do MV, em PDF");
    expect(dica.textContent).toContain("Até 10 atendimentos e 30 arquivos por envio, 100 MB por arquivo.");
    expect(botaoDeEnviar().getAttribute("aria-describedby")).toBe(dica.id);

    fireEvent.click(botaoDeEnviar());
    const area = screen.getByRole("region", { name: "Envio de contas" });
    expect(area.textContent).toContain(
      "Vários de uma vez, sem renomear: o app lê o tipo e o atendimento dentro de cada PDF. Até 10 atendimentos e 30 arquivos por envio, 100 MB por arquivo.",
    );
    cleanup();

    render(comLegendas(false, <ContasMedicasPage />));
    await linhas();
    fireEvent.click(botaoDeEnviar());
    expect(screen.getByRole("region", { name: "Envio de contas" }).textContent).not.toContain("Vários de uma vez");
  });

  it("o botão tem Legenda ao lado com o que enviar e os limites, com a área fechada, e ela some com as Legendas desligadas", async () => {
    const frase = "Os PDFs da conta e do prontuário do MV. Até 10 atendimentos e 30 arquivos por envio, 100 MB por arquivo.";
    render(comLegendas(true, <ContasMedicasPage />));
    await linhas();

    expect(screen.queryByRole("region", { name: "Envio de contas" })).toBeNull();
    const legenda = screen.getByText(frase);
    expect(legenda.parentElement?.contains(botaoDeEnviar())).toBe(true);
    cleanup();

    render(comLegendas(false, <ContasMedicasPage />));
    await linhas();
    expect(botaoDeEnviar()).toBeTruthy();
    expect(screen.queryByText(frase)).toBeNull();
  });

  it("a pílula do cartão do envio é a etiqueta de situação da lista, no tom da situação", async () => {
    render(<ContasMedicasPage />);
    await linhas();
    etapa(/^Envios/);

    const cartoes = await linhas();
    const pilulas = cartoes.map((cartao) => cartao.querySelector(".etiqueta[data-tom]"));
    expect(pilulas.map((pilula) => pilula?.getAttribute("data-tom"))).toEqual(["neutro", "neutro", "azul", "vermelho"]);
    expect(pilulas[3]?.textContent).toBe("Erro");
  });

  it("quem só analisa não tem o botão", async () => {
    permissoes = [ANALISAR];
    render(<ContasMedicasPage />);
    await linhas();

    expect(screen.queryByRole("button", { name: "Enviar contas" })).toBeNull();
  });
});
