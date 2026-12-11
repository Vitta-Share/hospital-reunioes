/**
 * @vitest-environment jsdom
 */

/**
 * A lista de Reuniões no visual novo (issue #2413, PRD #2342, ADR 0118).
 *
 * Com a chave ligada, `/reunioes` deixa de ir para o Calendário e abre a
 * lista: a faixa com a frase e os quatro números, a barra com Estado, Papel e
 * a busca, e os três grupos da referência (`data-etapa`), cada linha com a
 * caixa de data, o selo pelo Nível do prazo do servidor (`data-nivel`) e o
 * verbo pelo estado da Ata e pelo papel de quem vê. Com a chave desligada, a
 * rota continua indo para o Calendário.
 */

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ReunioesIndex from "./page";

const perfil = vi.hoisted(() => ({ participante: null as Record<string, unknown> | null }));
const navegacao = vi.hoisted(() => ({ redirecionou: [] as string[] }));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    navegacao.redirecionou.push(url);
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({ participante: perfil.participante, loading: false, error: null }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "tok" } } }) },
  }),
}));

const EU = { id: "P_EU", nome_completo: "Marcos Teixeira", email: "m@hsm.com", access_profile: "regular" };
const SECRETARIA = { id: "P_SEC", nome_completo: "Selma", email: "s@hsm.com", access_profile: "secretaria" };

// Domingo, 29 de novembro de 2026, 9h.
const AGORA = new Date(2026, 10, 29, 9, 0, 0);

interface Evento {
  id_reuniao: string;
  data: string;
  hora_inicio: string | null;
  tipo: string | null;
  titulo: string | null;
  objetivo: string | null;
  status_ata: string;
  facilitador_id: string | null;
  participantes: { id: string; nome: string; cargo: string }[];
  nivel_do_prazo: number;
  rotulo_do_selo: string;
  falta_minha_assinatura: boolean;
  facilitador_nome: string | null;
}

function evento(id: string, campos: Partial<Evento>): Evento {
  return {
    id_reuniao: id,
    data: "2026-12-05",
    hora_inicio: "08:00:00",
    tipo: "Gerencial",
    titulo: `Reunião ${id}`,
    objetivo: null,
    status_ata: "PROGRAMADA",
    facilitador_id: "P_FERNANDA",
    participantes: [
      { id: "P_EU", nome: "Marcos Teixeira", cargo: "Tecnologia" },
      { id: "P_FERNANDA", nome: "Fernanda Lima", cargo: "CCIH" },
      { id: "P_JULIANA", nome: "Juliana Prado", cargo: "Hotelaria" },
      { id: "P_CARLA", nome: "Carla Nogueira", cargo: "Enfermagem" },
    ],
    nivel_do_prazo: 2,
    rotulo_do_selo: "Programada",
    falta_minha_assinatura: false,
    facilitador_nome: null,
    ...campos,
  };
}

const EVENTOS: Evento[] = [
  evento("ASSINAR", {
    data: "2026-11-13",
    hora_inicio: "15:00:00",
    titulo: "Comissão de Controle de Infecção",
    status_ata: "AGUARDANDO_ASSINATURA",
    nivel_do_prazo: 3,
    rotulo_do_selo: "Aguarda assinatura",
    falta_minha_assinatura: true,
  }),
  evento("NOMES", {
    data: "2026-11-27",
    titulo: "Reunião do Centro Cirúrgico",
    status_ata: "AGUARDANDO_RESOLUCAO",
    facilitador_id: "P_EU",
    nivel_do_prazo: 3,
    rotulo_do_selo: "Resolução de nomes",
  }),
  evento("VALIDAR", {
    data: "2026-11-28",
    titulo: "Comissão de Farmácia e Terapêutica",
    status_ata: "AGUARDANDO_VALIDACAO",
    facilitador_id: "P_EU",
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 1 dia",
  }),
  evento("HOJE", {
    data: "2026-11-29",
    hora_inicio: "14:00:00",
    titulo: "Reunião da Diretoria Assistencial",
    facilitador_id: "P_EU",
  }),
  evento("PROXIMA", { data: "2026-11-30", hora_inicio: "09:30:00", titulo: "Comissão de Controle de Infecção 2" }),
  evento("DEPOIS", { data: "2026-12-12", titulo: "Qualidade e Acreditação" }),
  evento("APROVADA", {
    data: "2026-11-27",
    titulo: "Passagem de plantão da UTI",
    status_ata: "APROVADA",
    nivel_do_prazo: 1,
    rotulo_do_selo: "Aprovada",
  }),
];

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

const pedidos: string[] = [];

async function montar(eventos: Evento[] = EVENTOS) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (endereco: string) => {
      pedidos.push(String(endereco));
      const corpo = String(endereco).startsWith("/api/reunioes/calendario") ? eventos : [];
      return { ok: true, status: 200, json: async () => corpo } as unknown as Response;
    }),
  );
  const tela = render(<ReunioesIndex />);
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
  return tela;
}

function linha(titulo: string): HTMLElement {
  return screen.getByText(titulo).closest("li") as HTMLElement;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(AGORA);
  navegacao.redirecionou = [];
  pedidos.length = 0;
  perfil.participante = EU;
  naLargura(1440);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("com a chave desligada", () => {
  it("/reunioes continua indo para o Calendário", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");

    expect(() => ReunioesIndex()).toThrow("NEXT_REDIRECT");
    expect(navegacao.redirecionou).toEqual(["/reunioes/calendario"]);
  });
});

describe("com a chave ligada, no computador", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  it("pede a janela de 90 dias para trás e 60 à frente, com as Atas ainda abertas", async () => {
    await montar();

    expect(pedidos).toContain("/api/reunioes/calendario?data_inicio=2026-08-31&data_fim=2027-01-28&incluir_abertas=true");
    expect(navegacao.redirecionou).toEqual([]);
  });

  it("a faixa tem a área, o título, a frase e as duas ações da referência", async () => {
    const { container } = await montar();

    const faixa = container.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(within(faixa).getByText("Reuniões e metas")).toBeTruthy();
    expect(within(faixa).getByRole("heading", { level: 1, name: "Reuniões" })).toBeTruthy();
    expect(within(faixa).getByText("Quatro Reuniões esperam uma ação sua. Hoje tem uma, às 14:00.")).toBeTruthy();
    const agendar = within(faixa).getByRole("button", { name: "Agendar Reunião" });
    expect(agendar.getAttribute("data-variante")).toBe("clara");
    const calendario = within(faixa).getByRole("link", { name: "Ver no Calendário" });
    expect(calendario.getAttribute("href")).toBe("/reunioes/calendario");
    expect(calendario.getAttribute("data-variante")).toBe("vidro");
  });

  it("os quatro cartões contam quem precisa de mim, hoje, os 7 dias e as Atas paradas", async () => {
    const { container } = await montar();

    const cartoes = Array.from(container.querySelectorAll<HTMLElement>("[data-cartao-de-numero]"));
    expect(cartoes.map((c) => c.textContent)).toEqual([
      "Precisam de você 04",
      "Hoje 01",
      "Próximos 7 dias 02",
      "Atas paradas 02",
    ]);
    expect(cartoes[0].getAttribute("data-tom")).toBe("critico");
    expect(cartoes[1].getAttribute("data-tom")).toBe("neutro");
  });

  it("sem pendência, o cartão Precisam de você fica neutro e a frase diz que nada espera", async () => {
    const { container } = await montar([evento("PROXIMA", { data: "2026-11-30" })]);

    const primeiro = container.querySelector("[data-cartao-de-numero]") as HTMLElement;
    expect(primeiro.getAttribute("data-tom")).toBe("neutro");
    expect(screen.getByText("Nenhuma Reunião espera por você agora.")).toBeTruthy();
  });

  it("os três grupos, com a etapa de cada um e as linhas na ordem da referência", async () => {
    await montar();

    const cabecalhos = Array.from(document.querySelectorAll("[data-etapa]")).map((c) => [
      c.getAttribute("data-etapa"),
      c.textContent,
    ]);
    expect(cabecalhos).toEqual([
      ["aguarda-comecar", "4Precisam de você"],
      ["em-andamento", "2Próximas"],
      ["encerrado", "1Já aconteceram"],
    ]);
    const grupo = (titulo: string) =>
      screen.getByRole("list", { name: titulo }).querySelectorAll<HTMLElement>("li");
    const titulos = EVENTOS.map((e) => e.titulo as string);
    const tituloDa = (li: HTMLElement) => titulos.find((t) => li.querySelector(`[title="${t}"]`));
    expect(Array.from(grupo("Precisam de você")).map(tituloDa)).toEqual([
      "Comissão de Controle de Infecção",
      "Reunião do Centro Cirúrgico",
      "Comissão de Farmácia e Terapêutica",
      "Reunião da Diretoria Assistencial",
    ]);
  });

  it("cada linha tem o verbo certo pelo estado e pelo papel, levando à tela certa", async () => {
    await montar();

    const verbo = (titulo: string) => linha(titulo).querySelector("[data-acao]") as HTMLElement;
    expect(verbo("Comissão de Controle de Infecção").textContent).toBe("Assinar a Ata");
    expect(verbo("Reunião do Centro Cirúrgico").textContent).toBe("Casar os nomes");
    expect(verbo("Comissão de Farmácia e Terapêutica").textContent).toBe("Validar a Ata");
    expect(verbo("Reunião da Diretoria Assistencial").textContent).toBe("Começar a Ata");
    expect(verbo("Reunião da Diretoria Assistencial").getAttribute("href")).toBe("/reunioes/HOJE/ata-guiada");
    expect(verbo("Qualidade e Acreditação").textContent).toBe("Abrir");
    expect(verbo("Qualidade e Acreditação").getAttribute("href")).toBe("/reunioes/DEPOIS");
    // Todos de contorno, como na referência.
    expect(
      Array.from(document.querySelectorAll("[data-acao]")).every((b) => b.getAttribute("data-acao") === "contorno"),
    ).toBe(true);
  });

  it("o selo pinta pelo Nível do prazo do servidor e a caixa de data diz o dia, o mês ou hoje", async () => {
    await montar();

    const selo = (titulo: string) => linha(titulo).querySelector("[data-nivel]") as HTMLElement;
    expect(selo("Comissão de Farmácia e Terapêutica").getAttribute("data-nivel")).toBe("5");
    expect(selo("Comissão de Farmácia e Terapêutica").textContent).toBe("Vencido há 1 dia");
    expect(selo("Passagem de plantão da UTI").getAttribute("data-nivel")).toBe("1");
    const caixa = (titulo: string) => linha(titulo).querySelector("[data-caixa-de-data]") as HTMLElement;
    expect(caixa("Comissão de Controle de Infecção").textContent).toBe("13nov");
    expect(caixa("Reunião da Diretoria Assistencial").textContent).toBe("29hoje");
    expect(caixa("Reunião da Diretoria Assistencial").hasAttribute("data-hoje")).toBe(true);
  });

  it("a legenda diz a hora, quem conduz e quantos Participantes", async () => {
    await montar();

    expect(within(linha("Comissão de Controle de Infecção")).getByText("15:00 · Conduz: Fernanda Lima · 4 Participantes"))
      .toBeTruthy();
    expect(within(linha("Reunião da Diretoria Assistencial")).getByText("14:00 · Você conduz · 4 Participantes"))
      .toBeTruthy();
  });

  it("o filtro Estado e a busca recortam a lista, e o grupo vazio diz a sua mensagem", async () => {
    await montar();

    fireEvent.click(screen.getByRole("button", { name: /Estado/ }));
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Assinadas e aprovadas" }));

    expect(screen.queryByText("Qualidade e Acreditação")).toBeNull();
    expect(screen.getByText("Passagem de plantão da UTI")).toBeTruthy();
    expect(screen.getByText("Nenhuma Reunião espera por você.")).toBeTruthy();

    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Todos" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar por título, pauta ou Participante" }), {
      target: { value: "farmacia" },
    });

    expect(screen.getByText("Comissão de Farmácia e Terapêutica")).toBeTruthy();
    expect(screen.queryByText("Qualidade e Acreditação")).toBeNull();
  });

  it("o filtro Papel separa o que eu conduzo", async () => {
    await montar();

    fireEvent.click(screen.getByRole("button", { name: /Papel/ }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Conduzo" }));

    expect(screen.getByText("Reunião do Centro Cirúrgico")).toBeTruthy();
    expect(screen.queryByText("Qualidade e Acreditação")).toBeNull();
  });
});

describe("com a chave ligada, para a Secretária", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    perfil.participante = SECRETARIA;
  });

  it("marca a Reunião pela tela dela, sem o filtro Papel, e edita a programada", async () => {
    await montar();

    const marcar = screen.getByRole("link", { name: "Marcar Reunião" });
    expect(marcar.getAttribute("href")).toBe("/secretaria");
    expect(screen.queryByRole("button", { name: /Papel/ })).toBeNull();
    const verbo = linha("Qualidade e Acreditação").querySelector("[data-acao]") as HTMLElement;
    expect(verbo.textContent).toBe("Editar");
    expect(verbo.getAttribute("href")).toBe("/secretaria/nova?edit=DEPOIS");
    // O verbo dela não é Abrir: a programada que ela edita pede ação e vai para "Precisam de você".
    const precisam = screen.getByRole("list", { name: "Precisam de você" });
    expect(precisam.contains(linha("Qualidade e Acreditação"))).toBe(true);
    expect((linha("Passagem de plantão da UTI").querySelector("[data-acao]") as HTMLElement).textContent).toBe(
      "Abrir",
    );
  });
});

describe("com a chave ligada, no celular", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
  });

  it("os filtros ficam atrás de Filtros, a busca fica à vista e cada linha é um cartão", async () => {
    await montar();

    expect(screen.queryByRole("group", { name: "Filtros das Reuniões" })).toBeNull();
    expect(screen.getByRole("searchbox", { name: "Buscar por título, pauta ou Participante" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.getByRole("group", { name: "Filtros das Reuniões" })).toBeTruthy();
    expect(linha("Qualidade e Acreditação").getAttribute("data-forma")).toBe("cartao");
  });

  it("nada tem largura fixa maior que 390 px", async () => {
    const { container } = await montar();

    const largos = Array.from(container.querySelectorAll<HTMLElement>("*")).filter((el) => {
      const largura = /^(\d+)px$/.exec(el.style.width || el.style.minWidth || "");
      return largura !== null && Number(largura[1]) > 390;
    });
    expect(largos).toEqual([]);
  });
});
