/**
 * @vitest-environment jsdom
 */

/**
 * O Início no design system (issue #2405, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, a Minha Fila usa a linha de lista: o selo
 * de situação pinta pelo Nível do prazo que o servidor mandou (`data-nivel`),
 * os grupos por prazo abrem com o cabeçalho neutro (`data-etapa`), porque não
 * são etapa, e o botão da linha é de contorno. Nenhuma cor é conferida pela
 * classe: o selo diz o nível e o cabeçalho diz a etapa.
 *
 * Com a chave desligada, cada bloco do Início fica como hoje: o retrato do
 * HTML foi tirado antes desta fatia e precisa continuar igual.
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import InicioPage from "@/app/inicio/page";
import type { InicioDaPessoa, ItemDoInicio } from "@/components/inicio/MinhaFila";
import type { MeusNumerosDaPessoa } from "@/components/inicio/MeusNumeros";
import type { QuemResponde } from "@/components/inicio/QuemRespondeAVoce";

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
    ...campos,
  };
}

const INICIO: InicioDaPessoa = {
  hoje: "2026-11-18",
  frase: { titulo: "Aurora, um prazo seu venceu.", apoio: "Ele espera há 9 dias." },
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
  entregues_7_dias: [],
};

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

/** O servidor do Início: cada bloco no seu endereço. */
function servidor(inicio: InicioDaPessoa = INICIO) {
  const chamadas: { url: string; metodo: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, metodo: init?.method ?? "GET" });
      // O detalhe da Pendência fica de fora daqui: o pop-up tem os testes dele.
      if (url.startsWith("/api/pendencias/")) return { ok: false, status: 503, json: async () => ({}) } as Response;
      const corpo = url.endsWith("/meus-numeros") ? NUMEROS : url.endsWith("/quem-responde") ? EQUIPE : inicio;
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
      const max = /max-width:\s*(\d+)px/.exec(consulta);
      const min = /min-width:\s*(\d+)px/.exec(consulta);
      const matches = max ? largura <= Number(max[1]) : min ? largura >= Number(min[1]) : false;
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

async function abrirOInicio(inicio: InicioDaPessoa = INICIO) {
  const chamadas = servidor(inicio);
  const tela = render(<InicioPage />);
  await screen.findByText("Treinar a equipe da noite");
  await screen.findByText("Bruno Reis");
  await act(async () => {
    await Promise.resolve();
  });
  return { ...tela, chamadas };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("o Início com a chave desligada", () => {
  it("fica como hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(1440);
    const { container } = await abrirOInicio();

    expect(container.querySelector("[data-nivel], [data-etapa]")).toBeNull();
    expect(container.innerHTML).toMatchSnapshot();
  });
});

/** A linha da Minha Fila pelo título do item (o trilho também tem a Rotina). */
function linha(titulo: string): HTMLElement {
  return within(screen.getByRole("group", { name: "Minha Fila" })).getByText(titulo).closest("li") as HTMLElement;
}

describe("a Minha Fila com a chave ligada", () => {
  it("cada linha tem um selo, à esquerda, que pinta pelo Nível do prazo do servidor; o item sem prazo fica cinza", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrirOInicio();

    const selo = (titulo: string) => {
      const selos = linha(titulo).querySelectorAll("[data-nivel]");
      expect(selos).toHaveLength(1);
      expect(linha(titulo).firstElementChild?.contains(selos[0])).toBe(true);
      return [selos[0].getAttribute("data-nivel"), selos[0].textContent];
    };
    expect(selo("Treinar a equipe da noite")).toEqual(["5", "Vencido há 9 dias"]);
    expect(selo("Ronda de higienização das mãos")).toEqual(["4", "Vence hoje"]);
    expect(selo("Agenda regulatória: relatório trimestral")).toEqual(["2", "Vence em 23/11"]);
    expect(selo("Ata a assinar: Reunião de Enfermagem")).toEqual(["0", "Espera há 2 dias"]);
  });

  it("a linha traz o andamento que o servidor manda, e o item sem prazo diz há quantos dias espera", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrirOInicio({
      ...INICIO,
      itens: [
        ...INICIO.itens.filter((i) => i.id !== "R2"),
        item({
          tipo: "contestacao",
          id: "C9",
          titulo: "Contestação: Treinar a equipe da noite",
          origem: "Bruno Reis contestou este item da Ata de Reunião de Atendimento.",
          contexto: "Motivo: o treinamento já foi feito em outubro.",
          area: "Reuniões",
          grupo: "ate_48_horas",
          dias_de_atraso: null,
          nivel_do_prazo: 4,
          rotulo_do_selo: "Vence hoje",
        }),
        item({
          tipo: "ata_em_validacao",
          id: "R3",
          titulo: "Ata em validação: Reunião de Farmácia",
          origem: "Reunião de Farmácia, de 16/11/2026.",
          prazo: null,
          grupo: "sem_prazo",
          dias_de_atraso: null,
          dias_esperando: 1,
          nivel_do_prazo: 0,
          rotulo_do_selo: "Sem prazo",
        }),
      ],
    });

    expect(linha("Treinar a equipe da noite").textContent).toContain(
      "Reunião de Atendimento, de 28/10/2026. Em andamento. Aberta em 01/11/2026.",
    );
    expect(linha("Contestação: Treinar a equipe da noite").textContent).toContain(
      "Motivo: o treinamento já foi feito em outubro.",
    );
    const espera = linha("Ata em validação: Reunião de Farmácia").querySelector("[data-nivel]");
    expect([espera?.getAttribute("data-nivel"), espera?.textContent]).toEqual(["0", "Espera há 1 dia"]);
  });

  it("os grupos por prazo abrem com o cabeçalho neutro, com a contagem, na ordem do prazo", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrirOInicio();

    const cabecalhos = [...screen.getByRole("group", { name: "Minha Fila" }).querySelectorAll("[data-etapa]")];
    expect(cabecalhos.map((c) => [c.getAttribute("data-etapa"), c.textContent])).toEqual([
      ["neutro", "1Passou do prazo"],
      ["neutro", "1Vence em até 48 horas"],
      ["neutro", "1Próximos 7 dias"],
      ["neutro", "1Sem prazo"],
    ]);
    const filaDoPapel = screen.getByRole("region", { name: "Fila do papel" });
    expect(filaDoPapel.querySelector("[data-etapa]")?.getAttribute("data-etapa")).toBe("neutro");
  });

  it("o botão da linha leva à tela dona e diz o que abre; só a primeira linha vencida tem a ação cheia", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrirOInicio();

    const vencida = within(linha("Treinar a equipe da noite")).getByRole("link", {
      name: "Abrir a Pendência: Treinar a equipe da noite",
    });
    expect(vencida.getAttribute("href")).toBe("/pendencias/kanban?highlight=A001");
    expect(vencida.getAttribute("data-acao")).toBe("cheia");
    const agenda = within(linha("Agenda regulatória: relatório trimestral")).getByRole("link", {
      name: "Abrir na agenda: Agenda regulatória: relatório trimestral",
    });
    expect(agenda.getAttribute("href")).toBe("/seguranca-do-paciente/agenda");
    expect(agenda.getAttribute("data-acao")).toBe("contorno");
    expect(document.querySelectorAll('[data-acao="cheia"]')).toHaveLength(1);
    expect(within(screen.getByRole("region", { name: "Fila do papel" })).getByRole("link", { name: "Abrir a fila" }).getAttribute("href")).toBe(
      "/ouvidoria",
    );
  });

  it("o clique comum na Pendência abre o pop-up; com Ctrl, segue o link para outra aba", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    const { chamadas } = await abrirOInicio();
    const botao = within(linha("Treinar a equipe da noite")).getByRole("link", { name: /^Abrir a Pendência/ });

    expect(fireEvent.click(botao, { ctrlKey: true })).toBe(true);
    await act(async () => {
      await Promise.resolve();
    });
    expect(chamadas.some((c) => c.url.startsWith("/api/pendencias/"))).toBe(false);

    expect(fireEvent.click(botao)).toBe(false);
    expect(await screen.findByText("A Pendência não abriu")).toBeTruthy();
    expect(chamadas.map((c) => c.url)).toContain("/api/pendencias/A001");
  });

  it("a ação de um clique chama a rota do servidor e pede o Início de novo; a segunda ação é só texto", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    const { chamadas } = await abrirOInicio();
    const rotina = linha("Ronda de higienização das mãos");

    const naoRealizada = within(rotina).getByRole("link", { name: "Não realizada: Ronda de higienização das mãos" });
    expect(naoRealizada.getAttribute("href")).toBe("/rotinas?rotina=R7&nao_realizada=1");
    expect(naoRealizada.getAttribute("data-acao")).toBeNull();

    const pedidosAntes = chamadas.filter((c) => c.url === "/api/inicio").length;
    fireEvent.click(within(rotina).getByRole("button", { name: "Realizada: Ronda de higienização das mãos" }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(chamadas).toContainEqual({ url: "/api/rotinas/R7/realizada", metodo: "POST" });
    expect(chamadas.filter((c) => c.url === "/api/inicio").length).toBe(pedidosAntes + 1);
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

/** O que faz a tela, ou um bloco dela, rolar de lado no celular. */
function rolagemLateral(raiz: HTMLElement): string[] {
  const achados: string[] = [];
  for (const el of raiz.querySelectorAll<HTMLElement>("*")) {
    const classes = (el.getAttribute("class") ?? "").split(/\s+/);
    if (classes.some((c) => /^overflow-(x-)?(auto|scroll)$/.test(c))) achados.push(`classe de rolagem em <${el.tagName}>`);
    if (/auto|scroll/.test(el.style.overflowX) || /auto|scroll/.test(el.style.overflow)) achados.push(`estilo de rolagem em <${el.tagName}>`);
    for (const c of classes) {
      const largura = /^min-w-\[(\d+)px\]$/.exec(c);
      if (largura && Number(largura[1]) > 390) achados.push(`${c} em <${el.tagName}>`);
    }
  }
  return achados;
}

describe("a lista de revisão do PLATAFORMA.md 9.3 com a chave ligada", () => {
  it.each([1440, 390])("em %i px, o Início inteiro só usa token, sem negrito, ponta redonda nem texto abaixo de 12 px", async (largura) => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(largura);
    const { container } = await abrirOInicio();
    fireEvent.click(screen.getAllByRole("button", { name: /Bruno Reis/ })[0]);

    expect(screen.getByRole("list", { name: "O que venceu e não foi entregue por Bruno Reis" })).toBeTruthy();
    expect(foraDaListaDeRevisao(container)).toEqual([]);
  });

  it("em 1440 px, a faixa do topo traz os três números do Início", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    const { container } = await abrirOInicio();

    expect(screen.getByRole("heading", { level: 1, name: "Início" })).toBeTruthy();
    const cartoes = [...container.querySelectorAll("[data-cartao-de-numero]")].map((c) => c.textContent);
    expect(cartoes).toEqual(["Prazos vencidos1", "Vencem em até 48 horas1", "Próximos 7 dias1"]);
  });

  it("em 390 px nada rola de lado: a linha vira cartão, a tabela de quem responde também, e os números saem da faixa", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    const { container } = await abrirOInicio();
    fireEvent.click(screen.getAllByRole("button", { name: /Bruno Reis/ })[0]);

    expect(rolagemLateral(container)).toEqual([]);
    const formas = [...container.querySelectorAll("[data-forma]")].map((li) => li.getAttribute("data-forma"));
    expect(formas.length).toBe(4);
    expect(new Set(formas)).toEqual(new Set(["cartao"]));
    expect(container.querySelector("table")).toBeNull();
    expect(container.querySelector("[data-cartoes-do-modulo]")).toBeNull();
  });
});
