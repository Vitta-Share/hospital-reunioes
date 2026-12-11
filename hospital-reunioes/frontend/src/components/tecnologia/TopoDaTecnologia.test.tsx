/**
 * @vitest-environment jsdom
 */

/**
 * A Tecnologia igual à referência (issue #2414, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, a aba abre com a faixa do topo (a linha
 * Administração, o título, a frase com os números e o propósito), os quatro
 * cartões de número e as abas Quadro e Entregas com contador, no mesmo lugar
 * nas duas abas. Os filtros viram pílulas, atrás do botão "Filtros" no
 * celular. O cartão do Quadro perde o avatar, ganha o pé "Em produção desde"
 * e a coluna Entregue termina em "Ver todas nas Entregas". Com a chave
 * desligada, nada disso aparece.
 *
 * O teste afirma estrutura e texto, nunca a classe de cor.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";

import { TecnologiaModulo } from "./TecnologiaModulo";
import { numerosDaTecnologia, type Demanda } from "./demandas";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ token: "token-de-teste", userId: "auth-1", userEmail: "p1@hsm", loading: false }),
}));

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const HOJE = new Date();
const ONTEM = new Date(HOJE.getTime() - 86_400_000).toISOString();
const HA_60_DIAS = new Date(HOJE.getTime() - 60 * 86_400_000).toISOString();

function demanda(id: string, titulo: string, extra: Partial<Demanda> = {}): Demanda {
  return {
    id,
    titulo,
    criado_em: "2026-11-01T10:00:00Z",
    etapa: "registrada",
    tem_vinculo: true,
    o_que_muda: null,
    partes: [],
    ...extra,
  };
}

const DEMANDAS: Demanda[] = [
  demanda("d-1", "Pedido novo"),
  demanda("d-2", "Em análise um", { etapa: "em_analise" }),
  demanda("d-3", "Planejada um", { etapa: "planejada" }),
  demanda("d-4", "Em desenvolvimento um", { etapa: "em_desenvolvimento", numero: 44, responsavel: "Ana Souza" }),
  demanda("d-5", "Em desenvolvimento dois", { etapa: "em_desenvolvimento" }),
  demanda("d-6", "Subiu ontem", {
    numero: 46,
    etapa: "em_producao",
    versao: "v0.163.0",
    em_producao_em: ONTEM,
    classificacao: "bug",
    projeto: "hospital",
    demonstracao_url: "https://exemplo.com/video",
  }),
  demanda("d-7", "Subiu faz tempo", { etapa: "em_producao", versao: "v0.100.0", em_producao_em: HA_60_DIAS }),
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

function montar(demandas: Demanda[] = DEMANDAS) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const corpo = url.endsWith("/eu")
        ? { desenvolvedor: false }
        : url.includes("/entregas")
          ? {
              topo: {
                pedidos: { total: 0, anteriores: 0, bugs: 0, melhorias: 0 },
                entregas: { total: 0, anteriores: 0, g: 0, m: 0, p: 0 },
              },
              semanas: [],
              grupos: [],
              responsaveis: [],
            }
          : url.endsWith("/projetos")
            ? []
            : demandas;
      return { ok: true, status: 200, json: async () => corpo } as unknown as Response;
    }),
  );
  render(
    <ToastProvider>
      <TecnologiaModulo />
    </ToastProvider>,
  );
}

describe("os números da Tecnologia", () => {
  it("contam as colunas do Quadro: Entregues em 30 dias deixa de fora a entrega antiga", () => {
    expect(numerosDaTecnologia(DEMANDAS, HOJE)).toEqual({
      registradasEAnalise: 2,
      planejadas: 1,
      emDesenvolvimento: 2,
      entregues30Dias: 1,
      noQuadro: 5,
    });
  });
});

describe("o topo da Tecnologia com a chave ligada", () => {
  it("abre com a faixa, os quatro cartões e as abas com contador", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    montar();

    const faixa = await waitFor(() => {
      const achada = document.querySelector("[data-faixa-do-topo]");
      expect(achada).not.toBeNull();
      return achada as HTMLElement;
    });
    expect(faixa.querySelector("[data-sobre]")?.textContent).toBe("Administração");
    expect(within(faixa).getByRole("heading", { level: 1 }).textContent).toBe("Tecnologia");
    await waitFor(() =>
      expect(
        within(faixa).getByText(
          "2 Demandas em desenvolvimento e 1 entregue nos últimos 30 dias. Esta aba só mostra: o pedido nasce e anda no GitHub.",
        ),
      ).toBeTruthy(),
    );
    expect(within(faixa).getByText("Crescer juntos.")).toBeTruthy();
    expect(screen.queryByText("Acompanhe a fase de cada pedido e o que a Vitta já entregou.")).toBeNull();

    const cartoes = [...document.querySelectorAll("[data-cartao-de-numero]")];
    expect(cartoes.map((c) => c.textContent)).toEqual([
      "Registradas e em análise 02",
      "Planejadas 01",
      "Em desenvolvimento 02",
      "Entregues em 30 dias 01",
    ]);

    const abas = screen.getAllByRole("tab");
    expect(abas.map((a) => [a.textContent, a.querySelector("[data-contador]")?.textContent])).toEqual([
      ["Quadro5", "5"],
      ["Entregas1", "1"],
    ]);
  });

  it("os cartões e as abas ficam no mesmo lugar na aba Entregas; o cartão das entregas leva a ela", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    montar();
    await screen.findByText("Entregues em 30 dias");

    fireEvent.click(screen.getByRole("button", { name: /Entregues em 30 dias/ }));

    await waitFor(() => expect(screen.getAllByRole("tab")[1].getAttribute("aria-selected")).toBe("true"));
    expect(document.querySelectorAll("[data-cartao-de-numero]")).toHaveLength(4);
    expect(document.querySelector("[data-faixa-do-topo]")).not.toBeNull();
  });

  it("o cartão do Quadro tem Demanda N, etiquetas, o play e a versão no pé, sem avatar", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    montar();
    const quadro = await screen.findByRole("region", { name: "Quadro" });

    const entregue = within(quadro).getByRole("region", { name: "Entregue" });
    const cartao = within(entregue).getByRole("button", { name: /Subiu ontem/ }).parentElement as HTMLElement;
    expect(within(cartao).getByText("Demanda 46")).toBeTruthy();
    expect(within(cartao).getByText("Bug")).toBeTruthy();
    expect(within(cartao).getByText("Em produção desde v0.163.0")).toBeTruthy();
    expect(within(cartao).getByRole("link", { name: /demonstração/i })).toBeTruthy();
    expect(within(entregue).getByRole("button", { name: "Ver todas nas Entregas →" })).toBeTruthy();

    const emDesenvolvimento = within(quadro).getByRole("region", { name: "Em desenvolvimento" });
    expect(within(emDesenvolvimento).queryByText("AS")).toBeNull();
  });

  it("a coluna vazia diz que nada está na etapa com esses filtros", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    montar([demanda("d-1", "Pedido novo")]);
    const quadro = await screen.findByRole("region", { name: "Quadro" });

    const planejada = within(quadro).getByRole("region", { name: "Planejada" });
    expect(within(planejada).getByText("Nada nesta etapa com esses filtros.")).toBeTruthy();
  });

  it("no computador, os filtros são pílulas e a busca fica na mesma linha", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    montar();
    await screen.findByRole("region", { name: "Quadro" });

    const filtros = screen.getByRole("region", { name: "Filtros da lista" });
    expect(within(filtros).getByRole("button", { name: /Tipo:/ })).toBeTruthy();
    expect(within(filtros).getByRole("button", { name: /Origem:/ })).toBeTruthy();
    expect(within(filtros).getByRole("button", { name: /Projeto:/ })).toBeTruthy();
    expect(within(filtros).getByRole("button", { name: /Mostrar:/ })).toBeTruthy();
    expect(within(filtros).getByRole("searchbox", { name: "Buscar pelo título ou número" })).toBeTruthy();
    expect(within(filtros).queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
  });

  it("no celular, os filtros ficam atrás do botão Filtros", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    montar();
    await screen.findByText("Em desenvolvimento um");

    expect(screen.queryByRole("searchbox", { name: "Buscar pelo título ou número" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.getByRole("searchbox", { name: "Buscar pelo título ou número" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Tipo:/ })).toBeTruthy();
  });
});

describe("com a chave desligada", () => {
  it("a Tecnologia fica como hoje: o cabeçalho com a frase, sem faixa nem cartões", async () => {
    naLargura(1440);
    montar();

    expect(await screen.findByText("Acompanhe a fase de cada pedido e o que a Vitta já entregou.")).toBeTruthy();
    expect(document.querySelector("[data-faixa-do-topo]")).toBeNull();
    expect(document.querySelectorAll("[data-cartao-de-numero]")).toHaveLength(0);
    expect(screen.getAllByRole("tab").map((a) => a.textContent)).toEqual(["Quadro", "Entregas"]);
  });
});
