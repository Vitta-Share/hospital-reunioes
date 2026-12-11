/**
 * @vitest-environment jsdom
 */

/**
 * A fila da Ouvidoria igual à referência (issue #2407, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, a tela abre com a faixa (sobrelinha,
 * título, situação e duas ações), os quatro números do módulo e as abas do
 * módulo; embaixo, um cartão com os filtros em pílula, a busca e os grupos
 * da fila, cada um com o cabeçalho da etapa, e cada caso na linha do kit. O
 * responsável do setor vê a Ouvidoria do setor. Com a chave desligada, a
 * fila fica como hoje: o retrato de cada perfil foi tirado antes da fatia.
 *
 * O teste afirma a estrutura pelo que o kit expõe (`data-etapa`,
 * `data-nivel`, `data-tom`, `aria-current`), nunca pela classe de cor.
 */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import OuvidoriaPage from "./page";

const FUSO_DO_PROCESSO = process.env.TZ;
process.env.TZ = "UTC";
afterAll(() => {
  if (FUSO_DO_PROCESSO === undefined) delete process.env.TZ;
  else process.env.TZ = FUSO_DO_PROCESSO;
});

/** Uma terça qualquer, às 10h de Brasília. */
const AGORA = new Date("2026-08-25T13:00:00Z");

const sessao = vi.hoisted(() => ({
  perfilOuvidoria: "ouvidor" as string | null,
  papelOuvidoria: null as string | null,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: {
      id: "p1",
      nome_completo: "Marta Ouvidora",
      email: "marta@hsm",
      perfil_ouvidoria: sessao.perfilOuvidoria,
      papel_ouvidoria: sessao.papelOuvidoria,
    },
    loading: false,
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/ouvidoria",
  useSearchParams: () => new URLSearchParams(),
}));

const BASE = {
  data_abertura: "2026-08-20",
  prazo_resposta: "2026-09-30",
  tipo_manifestacao: "reclamacao",
  sigilo_reforcado: false,
  categoria: "Atendimento",
  setor: "Recepção",
  resumo: "Paciente relata espera acima de duas horas.",
  assunto: "Espera longa na recepção",
  conversa_id: "",
  gravidade: "medio",
  prazo_area_em: null,
  prazo_estourado: false,
  rotulo_prazo: "",
  minutos_uteis_restantes: null,
  tem_novidade: false,
  canal: "telefone",
  canal_ponto: null,
};

function caso(numero: number, status: string, extra: Record<string, unknown> = {}) {
  return {
    ...BASE,
    id: `uuid-${numero}`,
    numero,
    protocolo: `2026-${String(numero).padStart(4, "0")}`,
    status,
    ...extra,
  };
}

/** Uma fila com todos os estados, todas as gravidades e os selos de prazo do servidor. */
const FILA = [
  caso(1, "novo", { gravidade: null, tipo_manifestacao: null, nivel_do_prazo: 2, rotulo_do_selo: "Vence 30/09" }),
  caso(2, "em_classificacao", {
    gravidade: "critico",
    tem_novidade: true,
    minutos_uteis_restantes: 300,
    nivel_do_prazo: 4,
    rotulo_do_selo: "Vence hoje",
    assunto: "Cobrança de exame que o convênio cobre",
    setor: "Faturamento",
    canal: "qr",
    canal_ponto: "quarto 214",
  }),
  caso(3, "aguardando_area", {
    gravidade: "alto",
    prazo_area_em: "2026-08-24T20:00:00+00:00",
    prazo_estourado: true,
    rotulo_prazo: "vencido há 1 dia útil",
    minutos_uteis_restantes: -60,
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 1 dia",
    assunto: "Atendimento grosseiro no balcão",
  }),
  caso(4, "aguardando_area", {
    gravidade: "baixo",
    sigilo_reforcado: true,
    prazo_area_em: "2026-08-26T20:00:00+00:00",
    rotulo_prazo: "vence em 1 dia útil",
    minutos_uteis_restantes: 540,
    nivel_do_prazo: 3,
    rotulo_do_selo: "Vence 26/08",
  }),
  caso(5, "aguardando_manifestante", { nivel_do_prazo: 3, rotulo_do_selo: "Aguarda manifestante" }),
  caso(6, "respondido", { tem_novidade: true, nivel_do_prazo: 3, rotulo_do_selo: "Aguarda Ouvidoria" }),
  caso(7, "encerrado", { nivel_do_prazo: 1, rotulo_do_selo: "Encerrado" }),
  // Elogio não vence: o servidor manda nível 0.
  caso(8, "aguardando_area", { tipo_manifestacao: "elogio", gravidade: "baixo", nivel_do_prazo: 0, rotulo_do_selo: "Sem prazo" }),
];

const RESPONSAVEIS = [
  {
    id: "r1",
    setor: "Recepção",
    papel: "titular",
    nome: "Carlos Titular",
    email: "carlos@hsm.br",
    vigencia_inicio: "2020-01-01",
    vigencia_fim: null,
  },
];

/** Os endereços que a tela pediu, na ordem. */
let pedidos: string[] = [];

function montar(protocolos: unknown[] = FILA, arquivados: unknown[] = []) {
  pedidos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const u = String(url);
      pedidos.push(u);
      const ok = (corpo: unknown) => ({ ok: true, status: 200, json: async () => corpo }) as Response;
      if (u.includes("/responsaveis")) return ok({ responsaveis: RESPONSAVEIS });
      if (u.includes("/cobrar-setor")) return ok({ destinatario: "Carlos Titular", entregue: true });
      if (u.includes("/metricas")) return ok({ prazo: { trechos: [{ trecho: "area", percentual_cumprido: 91.2 }] } });
      if (u.includes("/para-revisar")) return ok({ total: 3 });
      if (u.includes("/triagem-email")) return ok({ emails: [{ estado: "pendente" }, { estado: "descartado" }] });
      if (u.includes("arquivados=todos")) return ok({ protocolos: [...protocolos, ...arquivados] });
      return ok({ protocolos });
    })
  );
  return render(<OuvidoriaPage />);
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(AGORA);
  sessao.perfilOuvidoria = "ouvidor";
  sessao.papelOuvidoria = null;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

/** A linha do protocolo: o `li` da lista que tem o protocolo na sobrelinha. */
async function linhaDe(protocolo: string): Promise<HTMLElement> {
  const sobrelinha = await screen.findByText(protocolo, { selector: "[data-sobrelinha]" });
  return sobrelinha.closest("li") as HTMLElement;
}

/** Finge uma tela de 390 px: toda consulta `max-width` de 767 px para cima casa. */
function telaDoCelular() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+)px/.exec(consulta);
      return {
        matches: maximo ? 390 <= Number(maximo[1]) : false,
        media: consulta,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        onchange: null,
        dispatchEvent: () => false,
      };
    })
  );
}

/** Os protocolos que a lista mostra agora, na ordem. */
function protocolosNaTela(): string[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-sobrelinha]")).map((no) => no.textContent ?? "");
}

describe("com a chave ligada, o topo do módulo", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  it("a faixa tem a sobrelinha, o título, a situação e as duas ações", async () => {
    montar();
    await linhaDe("2026-0008");
    const faixa = document.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(within(faixa).getByText("Qualidade e segurança").hasAttribute("data-sobre")).toBe(true);
    expect(within(faixa).getByRole("heading", { level: 1 }).textContent).toBe("Ouvidoria");
    expect(faixa.textContent).toContain("6 casos em andamento. 1 com o prazo estourado e 2 esperam a sua validação.");
    const acoes = faixa.querySelector("[data-acoes-da-faixa]") as HTMLElement;
    const [principal, apoio] = Array.from(acoes.children) as HTMLElement[];
    expect(principal.textContent).toBe("Nova manifestação");
    expect(principal.dataset.variante).toBe("clara");
    expect(apoio.textContent).toBe("Triagem de e-mail");
    expect(apoio.getAttribute("href")).toBe("/ouvidoria/triagem-email");
  });

  it("os quatro números do módulo, cada um levando à sua tela, e o estourado em vermelho", async () => {
    montar();
    await linhaDe("2026-0008");
    await screen.findByText("91%");
    const cartoes = Array.from(document.querySelectorAll<HTMLElement>("[data-cartao-de-numero]"));
    expect(cartoes.map((c) => [c.textContent, c.getAttribute("href"), c.dataset.tom])).toEqual([
      ["Aguardando validação 02", "/ouvidoria", "neutro"],
      ["Prazo estourado 01", "/ouvidoria/painel", "critico"],
      ["Vencem em 2 dias úteis 02", "/ouvidoria/painel", "neutro"],
      ["Respondidos no prazo em 90 dias 91%", "/ouvidoria/painel", "neutro"],
    ]);
    const metricas = pedidos.find((u) => u.includes("/metricas"));
    expect(metricas).toBe("/api/ouvidoria/metricas?inicio=2026-05-28");
  });

  it("as abas do módulo com a Fila marcada e o contador do Painel em vermelho", async () => {
    montar();
    await linhaDe("2026-0008");
    const abas = screen.getByRole("navigation", { name: "Telas da Ouvidoria" });
    const links = within(abas).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual([
      "Fila7",
      "Painel1",
      "Avaliações3",
      "Triagem de e-mail1",
      "Pontos de escuta",
      "Responsáveis",
      "Prazos",
    ]);
    expect(links.filter((l) => l.getAttribute("aria-current") === "page").map((l) => l.getAttribute("href"))).toEqual([
      "/ouvidoria",
    ]);
    expect(links[1].querySelector("[data-contador]")?.hasAttribute("data-vencido")).toBe(true);
  });

  it("quem só vê o índice não tem abas do módulo nem o cartão de 90 dias", async () => {
    sessao.perfilOuvidoria = null;
    montar(FILA.map((linha) => ({ ...linha, assunto: undefined, canal: undefined, canal_ponto: undefined })));
    await screen.findByText("Você vê o índice das manifestações. O conteúdo completo é restrito ao Ouvidor e à Diretoria Executiva.");
    expect(screen.queryByRole("navigation", { name: "Telas da Ouvidoria" })).toBeNull();
    expect(document.querySelectorAll("[data-cartao-de-numero]")).toHaveLength(3);
    expect(pedidos.some((u) => u.includes("/metricas"))).toBe(false);
  });
});

describe("com a chave ligada, os grupos e as linhas da fila", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  it("os grupos na ordem da referência, cada um com a etapa, e o Arquivar no cabeçalho dos encerrados", async () => {
    montar();
    await linhaDe("2026-0008");
    const cabecalhos = Array.from(document.querySelectorAll<HTMLElement>("[data-etapa]"));
    expect(cabecalhos.map((c) => [c.dataset.etapa, c.querySelector("[id]")?.textContent])).toEqual([
      ["pronto-para-concluir", "Aguardando o seu encerramento"],
      ["aguarda-comecar", "Aguardando validação"],
      ["em-andamento", "Com a área"],
      ["em-andamento", "Esperando o manifestante"],
      ["encerrado", "Encerrados"],
    ]);
    const encerrados = cabecalhos[4];
    expect(within(encerrados).getByRole("button", { name: "Arquivar todos os encerrados" })).toBeTruthy();
  });

  it("a linha tem protocolo, ponto de novidade, título, setor, responsável e canal, as duas etiquetas, o selo, o botão e o ⋮", async () => {
    montar();
    const linha = await linhaDe("2026-0002");
    expect(within(linha).getByText("Cobrança de exame que o convênio cobre")).toBeTruthy();
    expect(linha.querySelector("[data-novidade]")).not.toBeNull();
    expect(await within(linha).findByText("Faturamento · área a definir · QR: quarto 214")).toBeTruthy();
    const etiquetas = Array.from(linha.querySelectorAll<HTMLElement>("[data-etiquetas-do-caso] [data-tom]"));
    expect(etiquetas.map((e) => [e.textContent, e.dataset.tom])).toEqual([
      ["Reclamação", "neutro"],
      ["Crítico", "critico"],
    ]);
    const selo = linha.querySelector<HTMLElement>("[data-nivel]");
    expect(selo?.dataset.nivel).toBe("4");
    expect(selo?.textContent).toBe("Vence hoje");
    expect(within(linha).getByRole("button", { name: "Validar e acionar" }).dataset.acao).toBe("contorno");
    expect(within(linha).getByRole("button", { name: /Mais opções/ })).toBeTruthy();

    const comResponsavel = await linhaDe("2026-0003");
    await within(comResponsavel).findByText("Recepção · Carlos Titular · Telefone");
    expect(within(comResponsavel).getByRole("button", { name: "Cobrar Carlos" })).toBeTruthy();
  });

  it("o caso sem tipo diz A classificar, e o ⋮ abre o dossiê, redireciona e encerra sem resposta", async () => {
    montar();
    const novo = await linhaDe("2026-0001");
    expect(within(novo).getByText("A classificar")).toBeTruthy();
    const comAArea = await linhaDe("2026-0003");
    fireEvent.click(within(comAArea).getByRole("button", { name: /Mais opções/ }));
    const itens = screen.getAllByRole("menuitem").map((item) => item.textContent);
    expect(itens[0]).toBe("Abrir o dossiê");
    expect(itens).toContain("Redirecionar para outra área");
    expect(itens).toContain("Encerrar sem resposta da área");
  });

  it("depois de reenviada, o Cobrar da linha para de girar e fica travado", async () => {
    montar();
    const linha = await linhaDe("2026-0003");
    const cobrar = await within(linha).findByRole("button", { name: "Cobrar Carlos" });
    fireEvent.click(cobrar);
    await screen.findByText("Acionamento reenviado a Carlos Titular");
    const depois = within(linha).getByRole("button", { name: "Cobrar Carlos" });
    expect(depois.getAttribute("aria-disabled")).toBe("true");
    expect(depois.getAttribute("aria-busy")).toBeNull();
    fireEvent.click(depois);
    expect(pedidos.filter((u) => u.includes("/cobrar-setor"))).toHaveLength(1);
  });

  it("há no máximo um botão cheio na tela: o da primeira linha vencida", async () => {
    montar();
    await screen.findAllByRole("button", { name: "Cobrar Carlos" });
    const cheios = Array.from(
      document.querySelectorAll<HTMLElement>('[data-acao="cheia"], [data-variante="cheio"]')
    );
    expect(new Set(cheios).size).toBe(1);
    expect(cheios[0].textContent).toBe("Cobrar Carlos");
  });

  it("nenhuma classe do visual antigo: sem cor escrita, sem negrito, sem ponta redonda, sem rolagem lateral da página", async () => {
    montar();
    await linhaDe("2026-0008");
    const antigas =
      /(?:^|\s)(?:[a-z:]*(?:bg|text|border|divide)-(?:red|amber|emerald|sky|violet|slate|white)(?:-\d+)?(?:\/\d+)?|font-(?:medium|semibold|bold)|rounded-(?:full|xl|2xl)|overflow-x-(?:auto|scroll))(?=\s|$)/;
    const achados = Array.from(document.body.querySelectorAll<HTMLElement>("[class]"))
      .map((no) => no.getAttribute("class") ?? "")
      .filter((classe) => antigas.test(classe));
    expect(achados).toEqual([]);
  });
});

describe("com a chave ligada, os filtros e a busca recortam a fila", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  /** Abre a pílula e marca a opção. */
  function escolher(rotulo: string, opcao: string) {
    if (!screen.queryByRole("menu", { name: rotulo })) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${rotulo}:`) }));
    }
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: opcao }));
  }

  it("Prazo, Gravidade, Tipo e Setor filtram no cliente", async () => {
    montar();
    await linhaDe("2026-0008");
    escolher("Prazo", "Prazo estourado");
    expect(protocolosNaTela()).toEqual(["2026-0003"]);
    escolher("Prazo", "Prazo estourado");
    escolher("Gravidade", "Crítico");
    expect(protocolosNaTela()).toEqual(["2026-0002"]);
    escolher("Gravidade", "Crítico");
    escolher("Tipo", "Elogio");
    expect(protocolosNaTela()).toEqual(["2026-0008"]);
    escolher("Tipo", "Elogio");
    escolher("Setor", "Faturamento");
    expect(protocolosNaTela()).toEqual(["2026-0002"]);
  });

  it("a busca acha por protocolo, assunto e pessoa, e a fila vazia diz o que fazer", async () => {
    montar();
    await linhaDe("2026-0008");
    await screen.findAllByRole("button", { name: "Cobrar Carlos" });
    const busca = screen.getByRole("searchbox", { name: "Protocolo, assunto, setor ou pessoa" });
    fireEvent.change(busca, { target: { value: "grosseiro" } });
    expect(protocolosNaTela()).toEqual(["2026-0003"]);
    fireEvent.change(busca, { target: { value: "carlos" } });
    expect(protocolosNaTela()).toEqual(["2026-0006", "2026-0001", "2026-0003", "2026-0004", "2026-0008", "2026-0005", "2026-0007"]);
    fireEvent.change(busca, { target: { value: "nada disso existe" } });
    expect(screen.getByText("Nenhum caso neste filtro. Limpe a busca ou troque o filtro.")).toBeTruthy();
  });

  it("com o filtro ligado, o Arquivar todos pergunta pelo lote inteiro, que é o que o servidor arquiva", async () => {
    montar([...FILA, caso(10, "encerrado", { setor: "Farmácia", nivel_do_prazo: 1, rotulo_do_selo: "Encerrado" })]);
    await linhaDe("2026-0010");
    escolher("Setor", "Farmácia");
    expect(protocolosNaTela()).toEqual(["2026-0010"]);
    const confirmar = vi.fn(() => false);
    vi.stubGlobal("confirm", confirmar);
    fireEvent.click(screen.getByRole("button", { name: "Arquivar todos os encerrados" }));
    expect(confirmar).toHaveBeenCalledWith(expect.stringMatching(/^Arquivar os 2 casos encerrados\?/));
  });

  it("Só com novidade mostra o que tem ponto, e Com os arquivados pede arquivados=todos e mostra o grupo Arquivados", async () => {
    montar(FILA, [caso(9, "encerrado", { arquivado: true, nivel_do_prazo: 1, rotulo_do_selo: "Encerrado" })]);
    await linhaDe("2026-0008");
    fireEvent.click(screen.getByRole("button", { name: /^Exibir:/ }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Só com novidade" }));
    expect(protocolosNaTela()).toEqual(["2026-0006", "2026-0002"]);

    fireEvent.click(screen.getByRole("button", { name: /^Exibir:/ }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Com os arquivados" }));
    const arquivado = await linhaDe("2026-0009");
    expect(pedidos).toContain("/api/ouvidoria/protocolos?arquivados=todos");
    expect(within(arquivado).getByRole("button", { name: "Desarquivar" })).toBeTruthy();
    const grupos = Array.from(document.querySelectorAll<HTMLElement>("[data-etapa]")).map(
      (c) => c.querySelector("[id]")?.textContent
    );
    expect(grupos.at(-1)).toBe("Arquivados");
  });
});

describe("com a chave ligada, no celular", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  it("a linha vira cartão, os filtros ficam atrás do botão Filtros e a busca fica à vista", async () => {
    telaDoCelular();
    montar();
    const linha = await linhaDe("2026-0003");
    expect(linha.dataset.forma).toBe("cartao");
    expect(screen.queryByRole("group", { name: "Filtros da fila" })).toBeNull();
    expect(screen.getByRole("searchbox")).toBeTruthy();
    const filtros = screen.getByRole("button", { name: /Filtros/ });
    fireEvent.click(filtros);
    expect(filtros.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("group", { name: "Filtros da fila" })).toBeTruthy();
  });
});

describe("com a chave ligada, a Ouvidoria do setor", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    sessao.perfilOuvidoria = null;
    sessao.papelOuvidoria = "responsavel";
  });

  const DO_SETOR = [
    caso(3, "aguardando_area", {
      assunto: undefined,
      pode_responder: true,
      prazo_area_em: "2026-08-24T20:00:00+00:00",
      nivel_do_prazo: 5,
      rotulo_do_selo: "Vencido há 1 dia",
    }),
    caso(8, "aguardando_area", {
      assunto: undefined,
      tipo_manifestacao: "elogio",
      pode_responder: true,
      nivel_do_prazo: 0,
      rotulo_do_selo: "Sem prazo",
    }),
    caso(6, "respondido", {
      assunto: undefined,
      respondida_em: "2026-08-22T12:00:00Z",
      area_estourou_em: null,
      nivel_do_prazo: 3,
      rotulo_do_selo: "Aguarda Ouvidoria",
    }),
  ];

  it("abre com a faixa do setor, três números, as abas A responder e Respondidos e o botão que leva à resposta", async () => {
    montar(DO_SETOR);
    await screen.findByText("2026-0003");
    const faixa = document.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(within(faixa).getByRole("heading", { level: 1 }).textContent).toBe("Ouvidoria do setor");
    expect(faixa.textContent).toContain("2 casos esperam a resposta de Recepção.");
    expect(screen.queryByRole("navigation", { name: "Telas da Ouvidoria" })).toBeNull();
    const cartoes = Array.from(document.querySelectorAll<HTMLElement>("[data-cartao-de-numero]"));
    expect(cartoes.map((c) => c.textContent)).toEqual(["A responder 02", "Prazo estourado 01", "Respondidos no prazo 100%"]);

    const responder = screen.getByRole("link", { name: "Responder" });
    expect(responder.getAttribute("href")).toBe("/ouvidoria/responder/uuid-3");
    expect(screen.getByRole("link", { name: "Ver o elogio" }).getAttribute("href")).toBe("/ouvidoria/responder/uuid-8");

    fireEvent.click(screen.getByRole("tab", { name: /Respondidos/ }));
    expect(screen.getByRole("link", { name: "Ver a resposta" }).getAttribute("href")).toBe("/ouvidoria/responder/uuid-6");
  });

  it("se a fila não carrega, a tela diz que falhou, sem zeros nem Nada por aqui", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        String(url).includes("/protocolos")
          ? ({ ok: false, status: 500, json: async () => ({}) } as Response)
          : ({ ok: true, status: 200, json: async () => ({ responsaveis: [] }) } as Response)
      )
    );
    render(<OuvidoriaPage />);
    await screen.findByText("Não foi possível carregar os casos");
    expect(screen.queryByText(/Nada por aqui/)).toBeNull();
    const cartoes = Array.from(document.querySelectorAll<HTMLElement>("[data-cartao-de-numero]"));
    expect(cartoes.map((c) => c.textContent)).toEqual(["A responder -", "Prazo estourado -", "Respondidos no prazo -"]);
  });

  it("enquanto carrega, a lista diz que está carregando, e não Nada por aqui", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    render(<OuvidoriaPage />);
    await screen.findByText("Carregando os casos do seu setor.");
    expect(screen.queryByText(/Nada por aqui/)).toBeNull();
  });

  it("sem caso, a lista diz o que acontece quando chegar um", async () => {
    montar([]);
    await screen.findByText(
      "Nada por aqui. Quando a Ouvidoria enviar um caso ao seu setor, ele aparece nesta lista e no seu Início."
    );
  });
});

describe("com a chave desligada, a fila fica como hoje", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
  });

  it("retrato da fila do ouvidor", async () => {
    const { container } = montar(FILA_DE_HOJE);
    await screen.findByText("2026-0008");
    await screen.findAllByText("Carlos Titular");
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("retrato da fila de quem responde pelo setor", async () => {
    sessao.perfilOuvidoria = null;
    sessao.papelOuvidoria = "responsavel";
    const { container } = montar([
      caso(3, "aguardando_area", { pode_responder: true, nivel_do_prazo: 5, rotulo_do_selo: "Vencido há 1 dia" }),
      caso(6, "respondido", { nivel_do_prazo: 3, rotulo_do_selo: "Aguarda Ouvidoria" }),
    ]);
    await screen.findByText("2026-0006");
    expect(container.innerHTML).toMatchSnapshot();
  });
});

/**
 * A fila do retrato de hoje: a mesma com que o retrato foi tirado, antes da
 * fatia. Os campos novos (canal, assunto diferente) não mudam a tela de hoje,
 * mas o retrato fica preso ao dado em que foi tirado.
 */
const FILA_DE_HOJE = [
  caso(1, "novo", { gravidade: null, nivel_do_prazo: 2, rotulo_do_selo: "Vence 30/09" }),
  caso(2, "em_classificacao", { gravidade: "critico", tem_novidade: true, nivel_do_prazo: 4, rotulo_do_selo: "Vence hoje" }),
  caso(3, "aguardando_area", {
    gravidade: "alto",
    prazo_area_em: "2026-08-24T20:00:00+00:00",
    prazo_estourado: true,
    rotulo_prazo: "vencido há 1 dia útil",
    minutos_uteis_restantes: 0,
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 1 dia",
  }),
  caso(4, "aguardando_area", {
    gravidade: "baixo",
    sigilo_reforcado: true,
    prazo_area_em: "2026-08-26T20:00:00+00:00",
    rotulo_prazo: "vence em 1 dia útil",
    minutos_uteis_restantes: 540,
    nivel_do_prazo: 3,
    rotulo_do_selo: "Vence 26/08",
  }),
  caso(5, "aguardando_manifestante", { nivel_do_prazo: 3, rotulo_do_selo: "Aguarda manifestante" }),
  caso(6, "respondido", { tem_novidade: true, nivel_do_prazo: 3, rotulo_do_selo: "Aguarda Ouvidoria" }),
  caso(7, "encerrado", { nivel_do_prazo: 1, rotulo_do_selo: "Encerrado" }),
  caso(8, "aguardando_area", { tipo_manifestacao: "elogio", gravidade: "baixo", nivel_do_prazo: 0, rotulo_do_selo: "Sem prazo" }),
];
