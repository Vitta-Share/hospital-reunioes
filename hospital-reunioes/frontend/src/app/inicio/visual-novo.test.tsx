/**
 * @vitest-environment jsdom
 */

/**
 * O Início igual ao site de referência (issue #2405, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, o Início abre com a faixa da saudação e
 * da próxima Reunião, os quatro cartões de número, o bloco "Minhas
 * pendências" (abas, lista corrida, paginador e aviso) e, ao lado, as Ações
 * rápidas e Quem responde a você. O selo de situação pinta pelo Nível do
 * prazo que o servidor mandou (`data-nivel`): nenhuma cor é conferida pela
 * classe.
 *
 * Com a chave desligada, cada bloco do Início fica como hoje: o retrato do
 * HTML foi tirado antes desta fatia e precisa continuar igual.
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import InicioPage from "@/app/inicio/page";
import QuemRespondePage from "@/app/inicio/quem-responde/page";
import type { InicioDaPessoa, ItemDoInicio } from "@/components/inicio/MinhaFila";
import type { MeusNumerosDaPessoa } from "@/components/inicio/MeusNumeros";
import type { PessoaQueResponde, QuemResponde } from "@/components/inicio/QuemRespondeAVoce";
import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

/** Quem está olhando: o menu dela decide as Ações rápidas e o 4º cartão. */
const SUPER_ADMIN: CurrentParticipante = {
  id: "P_AURORA",
  nome_completo: "Aurora Lima",
  email: "aurora@exemplo.org",
  access_profile: "super_admin",
  perfil_pop: "superadmin",
};
const COLABORADOR: CurrentParticipante = {
  id: "P_AURORA",
  nome_completo: "Aurora Lima",
  email: "aurora@exemplo.org",
  access_profile: "regular",
};
/** Só os POPs: não tem Reuniões, então nem Dashboard nem Calendário. */
const SO_DOS_POPS: CurrentParticipante = {
  id: "P_AURORA",
  nome_completo: "Aurora Lima",
  email: "aurora@exemplo.org",
  access_profile: null,
  perfil_pop: "gerente",
};
let participante: CurrentParticipante | null = SUPER_ADMIN;

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({ participante, loading: false, error: null }),
}));

function item(campos: Partial<ItemDoInicio>): ItemDoInicio {
  return {
    tipo: "pendencia",
    id: "A001",
    titulo: "Treinar a equipe da noite",
    origem: "Reunião de Atendimento, de 28/10/2026.",
    prazo: "2026-11-09",
    chegou_em: "2026-10-28",
    area: "Reuniões",
    acao: "Abrir a Pendência",
    destino: "/pendencias/kanban?highlight=A001",
    acao_de_um_clique: null,
    grupo: "passou_do_prazo",
    dias_de_atraso: 9,
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 9 dias",
    id_reuniao: "R1",
    ...campos,
  };
}

const INICIO: InicioDaPessoa = {
  hoje: "2026-11-18",
  saudacao: "Bom dia, Aurora!",
  frase: {
    titulo: "Aurora, um prazo seu venceu.",
    apoio: "Ele espera há 9 dias.",
    situacao: "Um prazo seu venceu. Ele espera há 9 dias.",
  },
  em_dia: false,
  contadores: { passou_do_prazo: 1, ate_48_horas: 1, proximos_7_dias: 1 },
  itens: [
    item({ contexto: "Em andamento. Aberta em 01/11/2026." }),
    item({
      tipo: "rotina",
      id: "R7",
      titulo: "Ronda de higienização das mãos",
      origem: "Rotina semanal da Enfermagem.",
      prazo: "2026-11-18",
      area: "Rotinas",
      acao: "Abrir a Rotina",
      destino: "/rotinas?rotina=R7",
      acao_de_um_clique: { rotulo: "Realizada", endpoint: "/api/rotinas/R7/realizada" },
      acao_secundaria: { rotulo: "Não realizada", destino: "/rotinas?rotina=R7&nao_realizada=1" },
      grupo: "ate_48_horas",
      dias_de_atraso: null,
      nivel_do_prazo: 4,
      rotulo_do_selo: "Vence hoje",
      id_reuniao: null,
    }),
    item({
      tipo: "lembrete_da_agenda",
      id: "A020",
      titulo: "Agenda regulatória: relatório trimestral",
      origem: "Lembrete da Agenda regulatória do Núcleo.",
      prazo: "2026-11-23",
      area: "Segurança do Paciente",
      acao: "Abrir na agenda",
      destino: "/seguranca-do-paciente/agenda",
      grupo: "proximos_7_dias",
      dias_de_atraso: null,
      nivel_do_prazo: 2,
      rotulo_do_selo: "Vence em 23/11",
      id_reuniao: null,
    }),
    item({
      tipo: "ata_a_assinar",
      id: "R2",
      titulo: "Ata a assinar: Reunião de Enfermagem",
      origem: "Reunião de Enfermagem, de 09/11/2026.",
      prazo: null,
      area: "Reuniões",
      acao: "Assinar a Ata",
      destino: "/reunioes/R2",
      grupo: "sem_prazo",
      dias_de_atraso: null,
      dias_esperando: 2,
      nivel_do_prazo: null,
      rotulo_do_selo: null,
      id_reuniao: "R2",
    }),
  ],
  avisos: [],
  trilho: [
    {
      tipo: "reuniao",
      id: "R31",
      titulo: "Reunião de Diretoria",
      data: "2026-11-18",
      hora: "16:30",
      papel: "participante",
      destino: "/reunioes/R31",
    },
  ],
  rotinas_do_ciclo: [
    {
      id: "R7",
      titulo: "Ronda de higienização das mãos",
      ciclo_inicio: "2026-11-16",
      ciclo_fim: "2026-11-22",
      verificacao: null,
      destino: "/rotinas?rotina=R7",
    },
  ],
  filas_do_papel: [
    {
      fila: "ouvidoria",
      titulo: "Fila da Ouvidoria",
      esperam: 6,
      vencidas: 3,
      resumo: "6 manifestações esperam, 3 vencidas.",
      destino: "/ouvidoria",
    },
  ],
};

const NUMEROS: MeusNumerosDaPessoa = {
  numeros_90_dias: { no_prazo: 12, fora_do_prazo: 2 },
  entregues_7_dias: [{ id: "E1", titulo: "Revisar o fluxo da recepção", concluida_em: "2026-11-16", no_prazo: true }],
};

function pessoa(id: string, nome: string, vencidos: number, cargo: string | null = "Enfermagem"): PessoaQueResponde {
  return {
    id,
    nome,
    cargo,
    vencidos,
    em_aberto: vencidos + 1,
    ultimo_acesso: "hoje",
    entregas_90_dias: { no_prazo: 4, fora_do_prazo: vencidos },
    itens_vencidos: vencidos
      ? [{ id: `${id}-1`, titulo: "Revisar o estoque", origem: "Reunião de Farmácia, de 28/10/2026.", prazo: "2026-11-06", dias_de_atraso: 12 }]
      : [],
  };
}

const EQUIPE: QuemResponde = {
  pessoas: [
    {
      id: "P_BRUNO",
      nome: "Bruno Reis",
      cargo: "Farmacêutico",
      vencidos: 2,
      em_aberto: 3,
      ultimo_acesso: "há 4 dias",
      entregas_90_dias: { no_prazo: 5, fora_do_prazo: 3 },
      itens_vencidos: [
        {
          id: "B2",
          titulo: "Revisar o estoque",
          origem: "Reunião de Farmácia, de 28/10/2026.",
          prazo: "2026-11-06",
          dias_de_atraso: 12,
        },
      ],
    },
    {
      id: "P_CARLA",
      nome: "Carla Nogueira",
      cargo: null,
      vencidos: 0,
      em_aberto: 1,
      ultimo_acesso: "hoje",
      entregas_90_dias: { no_prazo: 4, fora_do_prazo: 0 },
      itens_vencidos: [],
    },
  ],
};

interface Respostas {
  inicio?: InicioDaPessoa;
  numeros?: MeusNumerosDaPessoa | null;
  equipe?: QuemResponde | null;
}

/** O servidor do Início: cada bloco no seu endereço. */
function servidor({ inicio = INICIO, numeros = NUMEROS, equipe = EQUIPE }: Respostas = {}) {
  const chamadas: { url: string; metodo: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, metodo: init?.method ?? "GET" });
      // O detalhe da Pendência fica de fora daqui: o pop-up tem os testes dele.
      if (url.startsWith("/api/pendencias/")) return { ok: false, status: 503, json: async () => ({}) } as Response;
      const corpo = url.endsWith("/meus-numeros") ? numeros : url.endsWith("/quem-responde") ? equipe : inicio;
      return { ok: true, status: 200, json: async () => corpo } as Response;
    }),
  );
  return chamadas;
}

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, respondido pela largura. */
function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const max = /max-width:\s*([\d.]+)px/.exec(consulta);
      const min = /min-width:\s*([\d.]+)px/.exec(consulta);
      const matches = max ? largura <= Number(max[1]) : min ? largura >= Number(min[1]) : false;
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

async function esperar() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

async function abrirOInicio(respostas: Respostas = {}) {
  const chamadas = servidor(respostas);
  const tela = render(<InicioPage />);
  await screen.findAllByText((respostas.inicio ?? INICIO).frase.apoio, { exact: false });
  await esperar();
  return { ...tela, chamadas };
}

function ligada(largura = 1440) {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  naLargura(largura);
}

beforeEach(() => {
  participante = SUPER_ADMIN;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("o Início com a chave desligada", () => {
  it("fica como hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(1440);
    const chamadas = servidor({ numeros: { ...NUMEROS, entregues_7_dias: [] } });
    const { container } = render(<InicioPage />);
    await screen.findByText("Treinar a equipe da noite");
    await screen.findByText("Bruno Reis");
    await esperar();

    expect(chamadas.length).toBeGreaterThan(0);
    expect(container.querySelector("[data-nivel], [data-etapa]")).toBeNull();
    expect(container.innerHTML).toMatchSnapshot();
  });
});

/** O bloco "Minhas pendências". */
function bloco(): HTMLElement {
  return screen.getByRole("region", { name: "Minhas pendências" });
}

/** A linha da lista pelo título do item. */
function linha(titulo: string): HTMLElement {
  return within(screen.getByRole("list", { name: "Minhas pendências" })).getByText(titulo).closest("li") as HTMLElement;
}

function titulosDaLista(): string[] {
  return [...screen.getByRole("list", { name: "Minhas pendências" }).querySelectorAll(":scope > li")].map(
    (li) => li.querySelector("[title]:not([data-nivel])")?.getAttribute("title") ?? "",
  );
}

describe("a faixa do topo", () => {
  it("traz a saudação em maiúsculas e minúsculas, a frase do servidor, o propósito e a próxima Reunião", async () => {
    ligada();
    await abrirOInicio();

    const titulo = screen.getByRole("heading", { level: 1, name: "Bom dia, Aurora!" });
    expect(titulo.style.textTransform).toBe("none");
    const faixa = titulo.closest("[data-faixa-do-topo]") as HTMLElement;
    expect(faixa.textContent).toContain("Um prazo seu venceu. Ele espera há 9 dias.");
    expect(faixa.textContent).not.toContain("Aurora, um prazo");
    expect(within(faixa).getByText("Crescer juntos.")).toBeTruthy();

    const caixa = within(faixa).getByRole("region", { name: "Próxima Reunião" });
    expect(caixa.textContent).toContain("Próxima Reunião · Hoje, 16:30");
    expect(caixa.textContent).toContain("Reunião de Diretoria");
    expect(caixa.textContent).toContain("Você participa desta Reunião");
    expect(within(caixa).getByRole("link", { name: "Abrir a Reunião" }).getAttribute("href")).toBe("/reunioes/R31");
  });

  it("quem conduz a Reunião lê que conduz, e a Reunião de outro dia diz o dia", async () => {
    ligada();
    await abrirOInicio({
      inicio: {
        ...INICIO,
        trilho: [{ ...INICIO.trilho[0], data: "2026-11-20", hora: "09:00", papel: "facilitador" }],
      },
    });

    const caixa = screen.getByRole("region", { name: "Próxima Reunião" });
    expect(caixa.textContent).toContain("Próxima Reunião · sex, 20/11, 09:00");
    expect(caixa.textContent).toContain("Você conduz esta Reunião");
  });

  it("sem Reunião no trilho, a caixa não aparece", async () => {
    ligada();
    await abrirOInicio({ inicio: { ...INICIO, trilho: [] } });

    expect(screen.queryByRole("region", { name: "Próxima Reunião" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Abrir a Reunião" })).toBeNull();
  });
});

describe("os quatro cartões", () => {
  it.each([1440, 390])("em %i px, aparecem os quatro, com o número em dois dígitos e o 4º com a porcentagem de 90 dias", async (largura) => {
    ligada(largura);
    const { container } = await abrirOInicio();

    const cartoes = [...container.querySelectorAll("[data-cartao-de-numero]")];
    expect(cartoes.map((c) => c.textContent)).toEqual([
      "Prazos vencidos 01",
      "Vencem em até 48 horas 01",
      "Próximos 7 dias 01",
      "No prazo em 90 dias 86%",
    ]);
    expect(cartoes.map((c) => c.getAttribute("data-tom"))).toEqual(["critico", "neutro", "neutro", "neutro"]);
  });

  it("clicar em Prazos vencidos abre a aba Atrasadas e rola até o bloco", async () => {
    ligada();
    const rolar = vi.fn();
    Element.prototype.scrollIntoView = rolar;
    await abrirOInicio();

    fireEvent.click(screen.getByRole("button", { name: /Prazos vencidos/ }));

    expect(within(bloco()).getByRole("tab", { name: /Atrasadas/ }).getAttribute("aria-selected")).toBe("true");
    expect(titulosDaLista()).toEqual(["Treinar a equipe da noite"]);
    expect(rolar).toHaveBeenCalled();
    expect(rolar.mock.contexts.at(-1)).toBe(bloco());
  });

  it("o 4º leva ao Dashboard de quem tem acesso; sem entregas em 90 dias, mostra um traço", async () => {
    ligada();
    const { container } = await abrirOInicio({ numeros: { numeros_90_dias: { no_prazo: 0, fora_do_prazo: 0 }, entregues_7_dias: [] } });

    const quarto = container.querySelectorAll("[data-cartao-de-numero]")[3];
    expect(quarto.textContent).toBe("No prazo em 90 dias -");
    expect(quarto.getAttribute("href")).toBe("/dashboard");
  });

  it("sem acesso ao Dashboard, o 4º cartão não leva a lugar nenhum", async () => {
    ligada();
    participante = SO_DOS_POPS;
    const { container } = await abrirOInicio();

    const quarto = container.querySelectorAll("[data-cartao-de-numero]")[3];
    expect(quarto.tagName).toBe("DIV");
  });
});

/** Doze itens vencidos e um sem prazo: dá duas páginas de 10. */
const MUITOS: InicioDaPessoa = {
  ...INICIO,
  contadores: { passou_do_prazo: 12, ate_48_horas: 0, proximos_7_dias: 0 },
  itens: [
    ...Array.from({ length: 12 }, (_, i) =>
      item({
        id: `V${String(i + 1).padStart(2, "0")}`,
        titulo: `Vencida ${String(i + 1).padStart(2, "0")}`,
        destino: `/pendencias/kanban?highlight=V${i + 1}`,
      }),
    ),
    INICIO.itens[3],
  ],
};

describe("o bloco Minhas pendências", () => {
  it("o cabeçalho tem o título, os filtros de área e de prioridade e o Ver todas", async () => {
    ligada();
    await abrirOInicio();

    expect(within(bloco()).getByRole("heading", { level: 2, name: "Minhas pendências" })).toBeTruthy();
    expect(within(bloco()).getByRole("button", { name: /Área/ })).toBeTruthy();
    expect(within(bloco()).getByRole("button", { name: /Prioridade/ })).toBeTruthy();
    expect(within(bloco()).getByRole("link", { name: /Ver todas/ }).getAttribute("href")).toBe("/pendencias");
  });

  it("o contador de cada aba é o do servidor, e a lista é corrida, sem cabeçalho de grupo", async () => {
    ligada();
    await abrirOInicio({
      inicio: { ...INICIO, contadores: { passou_do_prazo: 1, ate_48_horas: 1, proximos_7_dias: 1 } },
    });

    const abas = within(bloco()).getAllByRole("tab").map((aba) => aba.textContent);
    expect(abas).toEqual(["Todas4", "Atrasadas1", "48 horas1", "Próximas1", "Sem prazo1"]);
    expect(screen.getByRole("list", { name: "Minhas pendências" }).querySelector("[data-etapa]")).toBeNull();
    expect(titulosDaLista()).toEqual([
      "Treinar a equipe da noite",
      "Ronda de higienização das mãos",
      "Agenda regulatória: relatório trimestral",
      "Ata a assinar: Reunião de Enfermagem",
    ]);
  });

  it("o paginador começa em 10 por página e troca de página sem perder a aba", async () => {
    ligada();
    await abrirOInicio({ inicio: MUITOS });

    const paginador = within(bloco()).getByRole("navigation", { name: "Páginas" });
    expect(within(paginador).getByRole("button", { name: "Mostrar por página: 10" })).toBeTruthy();
    expect(paginador.textContent).toContain("13 pendências");
    expect(paginador.textContent).toContain("Página 1 de 2");
    expect(titulosDaLista()).toHaveLength(10);

    fireEvent.click(within(bloco()).getByRole("tab", { name: /Atrasadas/ }));
    expect(paginador.textContent).toContain("12 pendências");
    fireEvent.click(within(paginador).getByRole("button", { name: "Próxima página" }));

    expect(within(bloco()).getByRole("tab", { name: /Atrasadas/ }).getAttribute("aria-selected")).toBe("true");
    expect(paginador.textContent).toContain("Página 2 de 2");
    expect(titulosDaLista()).toEqual(["Vencida 11", "Vencida 12"]);
    expect((within(paginador).getByRole("button", { name: "Próxima página" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(within(paginador).getByRole("button", { name: /Mostrar por página/ }));
    fireEvent.click(within(paginador).getByRole("menuitemradio", { name: "20" }));
    expect(paginador.textContent).toContain("Página 1 de 1");
    expect(titulosDaLista()).toHaveLength(12);
  });

  it("o filtro de área deixa só a área escolhida, e a prioridade inverte a ordem", async () => {
    ligada();
    await abrirOInicio();

    fireEvent.click(within(bloco()).getByRole("button", { name: /Prioridade/ }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Prazo mais distante primeiro" }));
    expect(titulosDaLista()).toEqual([
      "Ata a assinar: Reunião de Enfermagem",
      "Agenda regulatória: relatório trimestral",
      "Ronda de higienização das mãos",
      "Treinar a equipe da noite",
    ]);

    fireEvent.click(within(bloco()).getByRole("button", { name: /Área/ }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Segurança do Paciente" }));
    expect(titulosDaLista()).toEqual(["Agenda regulatória: relatório trimestral"]);
  });

  it("a área escolhida que some depois de uma ação volta o filtro para Todas", async () => {
    ligada();
    await abrirOInicio();

    fireEvent.click(within(bloco()).getByRole("button", { name: /Área/ }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Rotinas" }));
    expect(titulosDaLista()).toEqual(["Ronda de higienização das mãos"]);

    // A única Rotina é realizada: o Início volta sem nenhum item de Rotinas.
    servidor({
      inicio: {
        ...INICIO,
        contadores: { ...INICIO.contadores, ate_48_horas: 0 },
        itens: INICIO.itens.filter((it) => it.area !== "Rotinas"),
      },
    });
    fireEvent.click(within(bloco()).getByRole("button", { name: "Realizada: Ronda de higienização das mãos" }));
    await esperar();

    expect(within(bloco()).queryByText("Nenhuma pendência aberta. Você está em dia.")).toBeNull();
    expect(titulosDaLista()).toEqual([
      "Treinar a equipe da noite",
      "Agenda regulatória: relatório trimestral",
      "Ata a assinar: Reunião de Enfermagem",
    ]);
    expect(within(bloco()).getByRole("button", { name: /Área/ }).textContent).toContain("Todas");
    fireEvent.click(within(bloco()).getByRole("button", { name: /Área/ }));
    expect(screen.getByRole("menuitemradio", { name: "Todas" }).getAttribute("aria-checked")).toBe("true");
  });

  it("o aviso do pé diz quantas estão atrasadas, ou que nenhuma está", async () => {
    ligada();
    await abrirOInicio({ inicio: MUITOS });
    expect(within(bloco()).getByText("Você possui 12 pendências atrasadas. Recomendamos regularizar o quanto antes.")).toBeTruthy();
    cleanup();

    await abrirOInicio({
      inicio: { ...INICIO, contadores: { passou_do_prazo: 0, ate_48_horas: 0, proximos_7_dias: 1 }, itens: [INICIO.itens[2]] },
    });
    expect(within(bloco()).getByText("Nenhuma pendência atrasada. Continue assim.")).toBeTruthy();
  });

  it("vazio, diz que a pessoa está em dia e mostra o que entregou nos últimos 7 dias", async () => {
    ligada();
    await abrirOInicio({
      inicio: { ...INICIO, em_dia: true, contadores: { passou_do_prazo: 0, ate_48_horas: 0, proximos_7_dias: 0 }, itens: [] },
    });

    expect(within(bloco()).getByText("Nenhuma pendência aberta. Você está em dia.")).toBeTruthy();
    expect(within(bloco()).getByRole("list", { name: "Entregue nos últimos 7 dias" }).textContent).toContain(
      "Revisar o fluxo da recepção",
    );
    expect(within(bloco()).queryByRole("navigation", { name: "Páginas" })).toBeNull();

    fireEvent.click(within(bloco()).getByRole("tab", { name: /Atrasadas/ }));
    expect(within(bloco()).getByText("Nenhuma pendência nesta aba.")).toBeTruthy();
  });

  it("a Fila do papel fica logo abaixo da lista, com o cabeçalho neutro, e o registro fica no pé da página", async () => {
    ligada();
    const { container } = await abrirOInicio();

    const filaDoPapel = within(bloco()).getByRole("region", { name: "Fila do papel" });
    expect(filaDoPapel.querySelector("[data-etapa]")?.getAttribute("data-etapa")).toBe("neutro");
    expect(within(filaDoPapel).getByRole("link", { name: "Abrir a fila" }).getAttribute("href")).toBe("/ouvidoria");
    const registro = screen.getByText("O dia em que você abre o Início fica registrado.");
    expect(bloco().contains(registro)).toBe(false);
    expect(container.querySelector("[data-inicio-visual-novo]")?.lastElementChild?.contains(registro)).toBe(true);
  });

  it("os avisos de fonte ficam acima da lista", async () => {
    ligada();
    await abrirOInicio({
      inicio: { ...INICIO, avisos: [{ fonte: "rotinas", mensagem: "Não foi possível carregar as Rotinas agora." }] },
    });

    const aviso = within(bloco()).getByText("Não foi possível carregar as Rotinas agora.");
    const lista = screen.getByRole("list", { name: "Minhas pendências" });
    expect(aviso.compareDocumentPosition(lista) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("a linha da lista", () => {
  it("o selo pinta pelo Nível do prazo do servidor e fica cinza sem nível; o sem prazo diz há quantos dias espera", async () => {
    ligada();
    await abrirOInicio();

    const selo = (titulo: string) => {
      const selos = linha(titulo).querySelectorAll("[data-nivel]");
      expect(selos).toHaveLength(1);
      return [selos[0].getAttribute("data-nivel"), selos[0].textContent];
    };
    expect(selo("Treinar a equipe da noite")).toEqual(["5", "Vencido há 9 dias"]);
    expect(selo("Ronda de higienização das mãos")).toEqual(["4", "Vence hoje"]);
    expect(selo("Agenda regulatória: relatório trimestral")).toEqual(["2", "Vence em 23/11"]);
    expect(selo("Ata a assinar: Reunião de Enfermagem")).toEqual(["0", "Espera há 2 dias"]);
  });

  it("traz o andamento que o servidor manda, com a origem", async () => {
    ligada();
    await abrirOInicio();

    expect(linha("Treinar a equipe da noite").textContent).toContain(
      "Reunião de Atendimento, de 28/10/2026. Em andamento. Aberta em 01/11/2026.",
    );
  });

  it("há uma só ação cheia, na primeira linha vencida, e o botão leva à tela dona", async () => {
    ligada();
    await abrirOInicio({ inicio: MUITOS });

    const vencida = within(linha("Vencida 01")).getByRole("link", { name: "Abrir a Pendência: Vencida 01" });
    expect(vencida.getAttribute("data-acao")).toBe("cheia");
    expect(document.querySelectorAll('[data-acao="cheia"]')).toHaveLength(1);

    fireEvent.click(within(bloco()).getByRole("button", { name: "Próxima página" }));
    expect(document.querySelectorAll('[data-acao="cheia"]')).toHaveLength(0);
  });

  it("o menu Mais opções traz Abrir, a Reunião de origem quando há e o módulo", async () => {
    ligada();
    await abrirOInicio();

    fireEvent.click(within(linha("Treinar a equipe da noite")).getByRole("button", { name: "Mais opções: Treinar a equipe da noite" }));
    const opcoes = within(linha("Treinar a equipe da noite")).getAllByRole("menuitem").map((opcao) => [opcao.textContent, opcao.getAttribute("href")]);
    expect(opcoes).toEqual([
      ["Abrir", "/pendencias/kanban?highlight=A001"],
      ["Ver a Reunião de origem", "/reunioes/R1"],
      ["Ir para Pendências", "/pendencias"],
    ]);

    fireEvent.click(
      within(linha("Agenda regulatória: relatório trimestral")).getByRole("button", {
        name: "Mais opções: Agenda regulatória: relatório trimestral",
      }),
    );
    const doNucleo = within(linha("Agenda regulatória: relatório trimestral"))
      .getAllByRole("menuitem")
      .map((opcao) => opcao.textContent);
    expect(doNucleo).toEqual(["Abrir", "Ir para o NSP"]);
  });

  it("o clique comum na Pendência abre o pop-up; com Ctrl, segue o link para outra aba", async () => {
    ligada();
    const { chamadas } = await abrirOInicio();
    const botao = within(linha("Treinar a equipe da noite")).getByRole("link", { name: /^Abrir a Pendência/ });

    expect(fireEvent.click(botao, { ctrlKey: true })).toBe(true);
    await esperar();
    expect(chamadas.some((c) => c.url.startsWith("/api/pendencias/"))).toBe(false);

    expect(fireEvent.click(botao)).toBe(false);
    expect(await screen.findByText("A Pendência não abriu")).toBeTruthy();
    expect(chamadas.map((c) => c.url)).toContain("/api/pendencias/A001");
  });

  it("a ação de um clique chama a rota do servidor e pede o Início de novo; a segunda ação é só texto", async () => {
    ligada();
    const { chamadas } = await abrirOInicio();
    const rotina = linha("Ronda de higienização das mãos");

    const naoRealizada = within(rotina).getByRole("link", { name: "Não realizada: Ronda de higienização das mãos" });
    expect(naoRealizada.getAttribute("href")).toBe("/rotinas?rotina=R7&nao_realizada=1");
    expect(naoRealizada.getAttribute("data-acao")).toBeNull();

    const pedidosAntes = chamadas.filter((c) => c.url === "/api/inicio").length;
    fireEvent.click(within(rotina).getByRole("button", { name: "Realizada: Ronda de higienização das mãos" }));
    await esperar();
    expect(chamadas).toContainEqual({ url: "/api/rotinas/R7/realizada", metodo: "POST" });
    expect(chamadas.filter((c) => c.url === "/api/inicio").length).toBe(pedidosAntes + 1);
  });
});

describe("a coluna estreita", () => {
  function atalhos(): string[] {
    return within(screen.getByRole("region", { name: "Ações rápidas" }))
      .getAllByRole("link")
      .map((atalho) => `${atalho.textContent} ${atalho.getAttribute("href")}`);
  }

  it("as Ações rápidas mostram os seis atalhos a quem acessa tudo", async () => {
    ligada();
    await abrirOInicio();

    expect(atalhos()).toEqual([
      "Agendar Reunião /reunioes/calendario?agendar=1",
      "Calendário /reunioes/calendario",
      "Pendências /pendencias",
      "POPs /pops",
      "Notificar incidente /notificar/modulo",
      "Ouvidoria /ouvidoria",
    ]);
  });

  it("as Ações rápidas mostram só o que a pessoa acessa, pela regra do menu", async () => {
    ligada();
    participante = COLABORADOR;
    await abrirOInicio();

    expect(atalhos()).toEqual([
      "Agendar Reunião /reunioes/calendario?agendar=1",
      "Calendário /reunioes/calendario",
      "Pendências /pendencias",
      "Notificar incidente /notificar/modulo",
    ]);
  });

  it("Quem responde mostra até 4 pessoas, das mais atrasadas para as em dia, e o Ver todas abre a tabela", async () => {
    ligada();
    await abrirOInicio({
      equipe: {
        pessoas: [
          pessoa("P1", "Fernanda Lima", 0, "CCIH"),
          pessoa("P2", "Paulo Mendes", 1, "Suprimentos"),
          pessoa("P3", "Rodrigo Sales", 3, "Farmácia"),
          pessoa("P4", "Carla Nogueira", 2),
          pessoa("P5", "Olga Reis", 0),
        ],
      },
    });

    const quem = screen.getByRole("region", { name: "Quem responde a você" });
    const linhas = within(quem).getAllByRole("listitem").map((li) => li.textContent);
    expect(linhas).toEqual([
      "RSRodrigo SalesFarmácia3 atrasadas",
      "CNCarla NogueiraEnfermagem2 atrasadas",
      "PMPaulo MendesSuprimentos1 atrasada",
      "FLFernanda LimaCCIHEm dia",
    ]);
    expect(within(quem).getByText("3 atrasadas").closest("[data-tom]")?.getAttribute("data-tom")).toBe("critico");
    expect(within(quem).getByText("Em dia").closest("[data-tom]")?.getAttribute("data-tom")).toBe("neutro");
    expect(within(quem).getByRole("link", { name: "Ver todas" }).getAttribute("href")).toBe("/inicio/quem-responde");
    expect(quem.querySelector("table")).toBeNull();
  });

  it("quem não recebe dados de Quem responde não vê o bloco", async () => {
    ligada();
    await abrirOInicio({ equipe: null });

    expect(screen.queryByRole("region", { name: "Quem responde a você" })).toBeNull();
  });

  it("a tela própria de Quem responde mostra a tabela completa", async () => {
    ligada();
    servidor();
    render(<QuemRespondePage />);
    await screen.findByText("Bruno Reis");

    expect(screen.getByRole("heading", { level: 1, name: "Quem responde a você" })).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Vencidos agora" })).toBeTruthy();
  });
});

const PALETA_DO_TAILWIND =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";

/**
 * O que a lista de revisão do `PLATAFORMA.md` 9.3 barra e dá para ver no
 * HTML: cor escrita direto (paleta do Tailwind, branco, preto ou hex) em vez
 * de token (item 1), negrito (2), ponta totalmente redonda (3) e texto abaixo
 * de 12 px (6). Devolve cada classe reprovada com o texto de onde está.
 */
function foraDaListaDeRevisao(raiz: HTMLElement): string[] {
  const corEscrita = new RegExp(String.raw`^(?:[\w\[\]@():-]+:)?(?:bg|text|border|ring|outline|from|to|via|fill|stroke|divide)-(?:(?:${PALETA_DO_TAILWIND})-\d+|white|black)$`);
  const reprovadas: string[] = [];
  for (const el of raiz.querySelectorAll("[class]")) {
    for (const classe of (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean)) {
      const pequeno = /^text-\[(\d+)px\]$/.exec(classe);
      if (
        corEscrita.test(classe) ||
        /#[0-9a-fA-F]{3,8}/.test(classe) ||
        /(^|:)rounded-full$/.test(classe) ||
        /(^|:)font-(medium|semibold|bold|extrabold|black)$/.test(classe) ||
        (pequeno && Number(pequeno[1]) < 12)
      ) {
        reprovadas.push(`${classe} em "${(el.textContent ?? "").slice(0, 30)}"`);
      }
    }
  }
  return reprovadas;
}

/**
 * O que faz a tela rolar de lado no celular. Só a fileira dos cartões e as
 * abas rolam de lado, cada uma dentro da própria faixa; qualquer outra
 * rolagem, ou largura mínima maior que a tela, é achado.
 */
function rolagemLateral(raiz: HTMLElement): string[] {
  const achados: string[] = [];
  for (const el of raiz.querySelectorAll<HTMLElement>("*")) {
    const faixaQueRola = el.hasAttribute("data-cartoes-do-modulo") || el.getAttribute("role") === "tablist";
    const classes = (el.getAttribute("class") ?? "").split(/\s+/);
    const rola =
      classes.some((c) => /^(max-md:)?overflow-(x-)?(auto|scroll)$/.test(c)) ||
      /auto|scroll/.test(el.style.overflowX) ||
      /auto|scroll/.test(el.style.overflow);
    if (rola && !faixaQueRola) achados.push(`rolagem em <${el.tagName} ${el.getAttribute("aria-label") ?? ""}>`);
    for (const c of classes) {
      const largura = /^min-w-\[(\d+)px\]$/.exec(c);
      if (largura && Number(largura[1]) > 390) achados.push(`${c} em <${el.tagName}>`);
    }
  }
  return achados;
}

describe("o celular, em 390 px", () => {
  it("nada rola de lado: só a fileira dos cartões e as abas, dentro da própria faixa", async () => {
    ligada(390);
    const { container } = await abrirOInicio();

    expect(rolagemLateral(container)).toEqual([]);
    expect(container.querySelector("[data-cartoes-do-modulo]")).toBeTruthy();
    expect(within(bloco()).getByRole("tablist")).toBeTruthy();
  });

  it("a linha vira cartão, com a data e o botão em largura total", async () => {
    ligada(390);
    await abrirOInicio();

    const cartao = linha("Treinar a equipe da noite");
    expect(cartao.getAttribute("data-forma")).toBe("cartao");
    expect(cartao.querySelector("[data-data-da-linha]")?.textContent).toBe("09/11/2026");
    expect(linha("Ata a assinar: Reunião de Enfermagem").querySelector("[data-data-da-linha]")?.textContent).toBe("Sem prazo");
    expect((within(cartao).getByRole("link", { name: /^Abrir a Pendência/ }) as HTMLElement).style.width).toBe("100%");
  });

  it("os blocos seguem a ordem faixa, cartões, Minhas pendências, Ações rápidas, Quem responde e o registro", async () => {
    ligada(390);
    const { container } = await abrirOInicio();

    const ordem = [
      container.querySelector("[data-faixa-do-topo]"),
      container.querySelector("[data-cartoes-do-modulo]"),
      bloco(),
      screen.getByRole("region", { name: "Ações rápidas" }),
      screen.getByRole("region", { name: "Quem responde a você" }),
      screen.getByText("O dia em que você abre o Início fica registrado."),
    ];
    for (let i = 1; i < ordem.length; i++) {
      expect(ordem[i - 1]!.compareDocumentPosition(ordem[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});

describe("a lista de revisão do PLATAFORMA.md 9.3 com a chave ligada", () => {
  it.each([1440, 390])("em %i px, o Início inteiro só usa token, sem negrito, ponta redonda nem texto abaixo de 12 px", async (largura) => {
    ligada(largura);
    const { container } = await abrirOInicio();

    expect(foraDaListaDeRevisao(container)).toEqual([]);
  });

  it("com a chave ligada saem o trilho, o bloco dos 90 dias e a tabela larga de Quem responde", async () => {
    ligada();
    const { container } = await abrirOInicio();

    expect(screen.queryByRole("region", { name: "Seus últimos 90 dias" })).toBeNull();
    expect(screen.queryByRole("complementary", { name: "Próximas Reuniões" })).toBeNull();
    expect(container.querySelector("table")).toBeNull();
  });
});
