/**
 * @vitest-environment jsdom
 */

/**
 * A tela das Rotinas (issue #1874, ADR 0098, decisão 9): cada ciclo em aberto
 * com Realizada em um clique e Não realizada com anotação; o Facilitador
 * encerra a Rotina com anotação.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ListaDeRotinas } from "./ListaDeRotinas";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

const ROTINA = {
  id: "RT1",
  id_reuniao: "R1",
  reuniao_titulo: "Reunião da Enfermagem",
  descricao: "Reunir a equipe",
  responsavel_id: "P2",
  responsavel_nome: "Ana Lima",
  frequencia: "SEMANAL",
  comeca_em: "2026-11-23",
  status: "ATIVA",
  encerrada_em: null,
  anotacao_encerramento: null,
  ciclos_em_aberto: [
    { inicio: "2026-11-30", fim: "2026-12-06", atrasado: true },
    { inicio: "2026-12-07", fim: "2026-12-13", atrasado: false },
  ],
  verificacoes: [
    {
      ciclo_inicio: "2026-11-23",
      ciclo_fim: "2026-11-29",
      resultado: "NAO_REALIZADA",
      anotacao: "Equipe de plantão",
      atrasada: true,
      marcada_por_nome: "Ana Lima",
    },
  ],
  pode_marcar: true,
  pode_encerrar: true,
};

let chamadas: { url: string; init?: RequestInit }[] = [];

beforeEach(() => {
  chamadas = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, init });
      if (init?.method === "POST") return new Response("{}", { status: 201 });
      return new Response(JSON.stringify([ROTINA]), { status: 200 });
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const posts = () => chamadas.filter((c) => c.init?.method === "POST");

describe("a tela das Rotinas", () => {
  it("mostra cada ciclo em aberto com o período e o atraso", async () => {
    render(<ListaDeRotinas />);

    const ciclos = await screen.findByRole("list", { name: "Ciclos em aberto de Reunir a equipe" });
    const itens = within(ciclos).getAllByRole("listitem");
    expect(itens).toHaveLength(2);
    expect(itens[0].textContent).toContain("30/11 a 06/12");
    expect(itens[0].textContent).toContain("Atrasado");
    expect(itens[1].textContent).not.toContain("Atrasado");
    expect(screen.getByText(/Rotina semanal/).textContent).toContain("Ana Lima");
  });

  it("Realizada é um clique, sem anotação", async () => {
    render(<ListaDeRotinas />);
    const ciclos = await screen.findByRole("list", { name: "Ciclos em aberto de Reunir a equipe" });

    fireEvent.click(within(ciclos).getAllByRole("button", { name: "Realizada" })[0]);

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].url).toBe("/api/rotinas/RT1/ciclos/2026-11-30/realizada");
    expect(posts()[0].init?.body).toBeUndefined();
  });

  it("Não realizada só confirma com anotação", async () => {
    render(<ListaDeRotinas />);
    const ciclos = await screen.findByRole("list", { name: "Ciclos em aberto de Reunir a equipe" });

    fireEvent.click(within(ciclos).getAllByRole("button", { name: "Não realizada" })[1]);
    const confirmar = screen.getByRole("button", { name: "Confirmar" });
    expect((confirmar as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Anotação (obrigatória)"), { target: { value: "  Faltou sala  " } });
    fireEvent.click(confirmar);

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].url).toBe("/api/rotinas/RT1/ciclos/2026-12-07/nao-realizada");
    expect(JSON.parse(String(posts()[0].init?.body))).toEqual({ anotacao: "Faltou sala" });
  });

  it("encerrar pede anotação", async () => {
    render(<ListaDeRotinas />);

    fireEvent.click(await screen.findByRole("button", { name: "Encerrar a Rotina" }));
    const confirmar = screen.getByRole("button", { name: "Confirmar" });
    expect((confirmar as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Anotação (obrigatória)"), { target: { value: "Virou processo" } });
    fireEvent.click(confirmar);

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].url).toBe("/api/rotinas/RT1/encerrar");
    expect(JSON.parse(String(posts()[0].init?.body))).toEqual({ anotacao: "Virou processo" });
  });

  it("quem não pode encerrar não vê o botão, e a marcação passada mostra o atraso", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify([{ ...ROTINA, pode_encerrar: false }]), { status: 200 }))
    );
    render(<ListaDeRotinas />);

    const marcadas = await screen.findByRole("list", { name: "Verificações de Reunir a equipe" });
    expect(marcadas.textContent).toContain("Não realizada");
    expect(marcadas.textContent).toContain("marcada com atraso");
    expect(marcadas.textContent).toContain("Equipe de plantão");
    expect(screen.queryByRole("button", { name: "Encerrar a Rotina" })).toBeNull();
  });

  it("o link do Início (#rotina-<id>) leva até a Rotina, depois que a lista chega", async () => {
    const rolou: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      rolou.push(this);
    };
    window.location.hash = "#rotina-RT1";
    try {
      render(<ListaDeRotinas />);
      const ciclos = await screen.findByRole("list", { name: "Ciclos em aberto de Reunir a equipe" });

      const rotina = ciclos.closest("section") as HTMLElement;
      expect(rotina.id).toBe("rotina-RT1");
      await waitFor(() => expect(rolou).toEqual([rotina]));
    } finally {
      window.location.hash = "";
    }
  });
});

// O fluxo contínuo antigo virou Rotina sem frequência (issue #1877).
const SEM_FREQUENCIA = {
  ...ROTINA,
  frequencia: null,
  comeca_em: null,
  ciclos_em_aberto: [],
  verificacoes: [],
  pode_escolher_frequencia: true,
};

describe("a Rotina sem frequência", () => {
  beforeEach(() => {
    // O jsdom não implementa `scrollIntoView`, que o `Select` da casa chama ao abrir.
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        chamadas.push({ url, init });
        if (init?.method === "POST") return new Response("{}", { status: 200 });
        return new Response(JSON.stringify([SEM_FREQUENCIA]), { status: 200 });
      })
    );
  });

  it("o Facilitador escolhe a frequência e salva", async () => {
    render(<ListaDeRotinas />);

    const escolha = await screen.findByRole("group", { name: "Frequência de Reunir a equipe" });
    const salvar = within(escolha).getByRole("button", { name: "Salvar a frequência" });
    expect((salvar as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(escolha).getByRole("combobox"));
    fireEvent.click(await screen.findByRole("option", { name: "Quinzenal" }));
    fireEvent.click(salvar);

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].url).toBe("/api/rotinas/RT1/frequencia");
    expect(JSON.parse(String(posts()[0].init?.body))).toEqual({ frequencia: "QUINZENAL" });
  });

  it("quem não escolhe vê que a Rotina espera a frequência, sem o campo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify([{ ...SEM_FREQUENCIA, pode_escolher_frequencia: false }]), { status: 200 })
      )
    );
    render(<ListaDeRotinas />);

    expect((await screen.findByText(/Rotina sem frequência/)).textContent).toContain("Ana Lima");
    expect(screen.getByText(/o facilitador da reunião escolhe a frequência/)).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Frequência de Reunir a equipe" })).toBeNull();
  });
});

/**
 * Com a chave do visual novo (issue #2406, o `T.rotinas` do site do diretor
 * com a camada `hsm.js`): a faixa com os números de `/rotinas/numeros` e uma
 * linha por Rotina, com o selo do servidor, a frequência, os últimos ciclos,
 * Realizada e Não realizada no ciclo em aberto mais antigo, e encerrar e
 * escolher a frequência no "⋮", conforme o `pode_*`.
 */
const NUMEROS = {
  no_meu_nome: 1,
  das_minhas_reunioes: 2,
  ciclos_vencidos: 1,
  vencem_hoje: 1,
  realizadas_90_dias: 75,
};

const DO_SERVIDOR = {
  ...ROTINA,
  nivel_do_prazo: 5,
  rotulo_do_selo: "Ciclo vencido",
  ultimos_ciclos: ["realizada", "nao_realizada", "atrasada"],
  e_minha: false,
};

const OUTRAS = [
  {
    ...ROTINA,
    id: "RT2",
    descricao: "Conferir o carrinho de parada",
    responsavel_id: "P_EU",
    e_minha: true,
    frequencia: "MENSAL",
    ciclos_em_aberto: [{ inicio: "2026-12-01", fim: "2026-12-31", atrasado: false }],
    nivel_do_prazo: 2,
    rotulo_do_selo: "Verificar até 31/12",
    ultimos_ciclos: [],
    pode_encerrar: false,
  },
  {
    ...ROTINA,
    id: "RT3",
    descricao: "Auditar os prontuários",
    status: "ENCERRADA",
    ciclos_em_aberto: [],
    nivel_do_prazo: 0,
    rotulo_do_selo: "Encerrada",
    ultimos_ciclos: ["realizada"],
    pode_marcar: false,
    pode_encerrar: false,
  },
];

describe("as Rotinas no visual novo", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal(
      "matchMedia",
      vi.fn((consulta: string) => ({ matches: false, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        chamadas.push({ url, init });
        if (init?.method === "POST") return new Response("{}", { status: 201 });
        if (url === "/api/rotinas/numeros") return new Response(JSON.stringify(NUMEROS), { status: 200 });
        return new Response(JSON.stringify([OUTRAS[1], OUTRAS[0], DO_SERVIDOR]), { status: 200 });
      }),
    );
  });

  async function linhas() {
    const lista = await screen.findByRole("list", { name: "Rotinas" });
    return within(lista).getAllByRole("listitem");
  }

  it("a faixa tem Meu trabalho, a frase e os três cartões de /rotinas/numeros", async () => {
    const { container } = render(<ListaDeRotinas />);

    const faixa = container.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(within(faixa).getByRole("heading", { level: 1, name: "Rotinas" })).toBeTruthy();
    expect(within(faixa).getByText("Meu trabalho")).toBeTruthy();
    expect(
      await within(faixa).findByText("1 Rotina no seu nome e 2 das Reuniões que você conduz. 2 pedem a Verificação hoje."),
    ).toBeTruthy();
    const cartoes = [...container.querySelectorAll<HTMLElement>("[data-cartao-de-numero]")];
    expect(cartoes.map((c) => c.textContent)).toEqual([
      "Ciclos vencidos 01",
      "Vencem hoje 01",
      "Realizadas em 90 dias 75%",
    ]);
    expect(cartoes[0].dataset.tom).toBe("critico");
  });

  it("uma linha por Rotina, o ciclo vencido no topo e a encerrada no fim, com o selo do servidor", async () => {
    render(<ListaDeRotinas />);

    const itens = await linhas();
    expect(itens.map((li) => li.id)).toEqual(["rotina-RT1", "rotina-RT2", "rotina-RT3"]);
    expect(itens.map((li) => li.querySelector<HTMLElement>("[data-nivel]")?.dataset.nivel)).toEqual(["5", "2", "0"]);
    expect(within(itens[0]).getByText("Ciclo vencido")).toBeTruthy();
    expect(within(itens[0]).getByText("Semanal")).toBeTruthy();
    expect(within(itens[1]).getByText("Mensal")).toBeTruthy();
    expect(itens[0].textContent).toContain("Responsável: Ana Lima · Reunião da Enfermagem · 2 ciclos em aberto");
    expect(itens[1].textContent).toContain("Você é a responsável");
    // Nunca o card da tela de hoje, com a lista dos ciclos.
    expect(screen.queryByRole("list", { name: "Ciclos em aberto de Reunir a equipe" })).toBeNull();
  });

  it("a lista é o único cartão: nada em volta dela desenha outra borda", async () => {
    const { container } = render(<ListaDeRotinas />);

    const lista = await screen.findByRole("list", { name: "Rotinas" });
    // Na referência a lista solta é o cartão (no celular, cada Rotina é um);
    // um invólucro com borda faria cartão dentro de cartão.
    for (let el = lista.parentElement; el && el !== container; el = el.parentElement) {
      expect(el.style.border, el.outerHTML.slice(0, 80)).toBe("");
    }
  });

  it("os últimos ciclos são traços com a cor de cada resultado", async () => {
    render(<ListaDeRotinas />);

    const [primeira] = await linhas();
    const tracos = [...primeira.querySelectorAll<HTMLElement>("[data-ciclo]")].map((t) => t.dataset.ciclo);
    expect(tracos).toEqual(["realizada", "nao_realizada", "atrasada"]);
    expect(within(primeira).getByText("últimos ciclos")).toBeTruthy();
  });

  it("Realizada é um clique no ciclo em aberto mais antigo", async () => {
    render(<ListaDeRotinas />);
    const [primeira] = await linhas();

    fireEvent.click(within(primeira).getByRole("button", { name: "Realizada" }));

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].url).toBe("/api/rotinas/RT1/ciclos/2026-11-30/realizada");
    expect(posts()[0].init?.body).toBeUndefined();
  });

  it("Não realizada pede a anotação num modal", async () => {
    render(<ListaDeRotinas />);
    const [primeira] = await linhas();

    fireEvent.click(within(primeira).getByRole("button", { name: "Não realizada" }));
    const modal = screen.getByRole("dialog", { name: "Não realizada" });
    fireEvent.click(within(modal).getByRole("button", { name: "Registrar" }));
    expect(posts()).toHaveLength(0);

    fireEvent.change(within(modal).getByLabelText("Por que não foi realizada?"), { target: { value: " Faltou sala " } });
    fireEvent.click(within(modal).getByRole("button", { name: "Registrar" }));

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].url).toBe("/api/rotinas/RT1/ciclos/2026-11-30/nao-realizada");
    expect(JSON.parse(String(posts()[0].init?.body))).toEqual({ anotacao: "Faltou sala" });
  });

  it("encerrar fica no ⋮ de quem pode, e pede a anotação", async () => {
    render(<ListaDeRotinas />);
    const [primeira, segunda] = await linhas();

    expect(within(segunda).queryByRole("button", { name: /Mais opções/ })).toBeNull();
    fireEvent.click(within(primeira).getByRole("button", { name: "Mais opções: Reunir a equipe" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Encerrar a Rotina" }));
    const modal = screen.getByRole("dialog", { name: "Encerrar a Rotina" });
    fireEvent.change(within(modal).getByLabelText("Por que a Rotina acaba?"), { target: { value: "Virou processo" } });
    fireEvent.click(within(modal).getByRole("button", { name: "Encerrar" }));

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].url).toBe("/api/rotinas/RT1/encerrar");
    expect(JSON.parse(String(posts()[0].init?.body))).toEqual({ anotacao: "Virou processo" });
  });

  it("escolher a frequência fica no ⋮ de quem pode", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        chamadas.push({ url, init });
        if (init?.method === "POST") return new Response("{}", { status: 200 });
        if (url === "/api/rotinas/numeros") return new Response(JSON.stringify(NUMEROS), { status: 200 });
        return new Response(JSON.stringify([{ ...SEM_FREQUENCIA, pode_encerrar: false }]), { status: 200 });
      }),
    );
    render(<ListaDeRotinas />);
    const [unica] = await linhas();

    expect(within(unica).queryByRole("button", { name: "Realizada" })).toBeNull();
    fireEvent.click(within(unica).getByRole("button", { name: "Mais opções: Reunir a equipe" }));
    expect(screen.queryByRole("menuitem", { name: "Encerrar a Rotina" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Escolher frequência" }));
    const modal = screen.getByRole("dialog", { name: "Escolher a frequência" });
    fireEvent.click(within(modal).getByRole("combobox"));
    fireEvent.click(await screen.findByRole("option", { name: "Quinzenal" }));
    fireEvent.click(within(modal).getByRole("button", { name: "Salvar a frequência" }));

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].url).toBe("/api/rotinas/RT1/frequencia");
    expect(JSON.parse(String(posts()[0].init?.body))).toEqual({ frequencia: "QUINZENAL" });
  });

  it("a Rotina encerrada não tem ação nem ⋮", async () => {
    render(<ListaDeRotinas />);
    const itens = await linhas();

    expect(within(itens[2]).queryAllByRole("button")).toHaveLength(0);
  });
});
