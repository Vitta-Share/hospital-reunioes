/**
 * @vitest-environment jsdom
 */

/**
 * A Tecnologia no design system (issue #2414, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, a lista do Quadro (embaixo de 1280 px)
 * vira a linha de lista do design system, agrupada pela Etapa: o selo à
 * esquerda fica cinza, porque a Demanda não tem prazo, e o botão da linha
 * abre o pedido. O Quadro, a partir de 1280 px, continua em colunas (ADR
 * 0090), com o cabeçalho de grupo pela Etapa. Com a chave desligada, as telas
 * ficam como hoje (o retrato de hoje segue em `ConversasDaTecnologia.test.tsx`).
 *
 * O teste afirma `data-nivel` e `data-etapa`, nunca a classe de cor.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { cloneElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";

import { ConversasDaTecnologia } from "./ConversasDaTecnologia";
import { EntregasDaTecnologia } from "./EntregasDaTecnologia";
import { MODULO_DA_TECNOLOGIA } from "./ModuloDaTecnologia";
import { TecnologiaModulo } from "./TecnologiaModulo";
import { Demanda } from "./demandas";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ token: "token-de-teste", userId: "auth-1", userEmail: "p1@hsm", loading: false }),
}));

vi.mock("recharts", async (importOriginal) => {
  const real = await importOriginal<typeof import("recharts")>();
  return {
    ...real,
    ResponsiveContainer: ({ children }: { children: ReactElement<{ width?: number; height?: number }> }) =>
      cloneElement(children, { width: 600, height: 240 }),
  };
});

const LISTA = "/api/admin/tecnologia/chat";

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function demanda(id: string, titulo: string, extra: Partial<Demanda> = {}): Demanda {
  return {
    id,
    titulo,
    criado_em: "2026-11-01T10:00:00Z",
    etapa: "registrada",
    tem_vinculo: false,
    o_que_muda: null,
    partes: [],
    ...extra,
  };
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

/** Monta a aba com a lista dada; o resto do servidor responde 404. */
function montar(demandas: Demanda[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const achou = url.startsWith(LISTA);
      return {
        ok: achou,
        status: achou ? 200 : 404,
        json: async () => (achou ? demandas : {}),
      } as unknown as Response;
    }),
  );
  render(
    <ToastProvider>
      <ConversasDaTecnologia token="token-de-teste" />
    </ToastProvider>,
  );
}

const EM_ANALISE = demanda("d-1", "Aviso quando a ata sair", {
  numero: 42,
  etapa: "em_analise",
  tem_vinculo: true,
  classificacao: "melhoria",
});
const EM_DESENVOLVIMENTO = demanda("d-2", "Botão de responder some na Ouvidoria", {
  numero: 43,
  etapa: "em_desenvolvimento",
  tem_vinculo: true,
  classificacao: "bug",
});
const REGISTRADA = demanda("d-3", "Pedido ainda sem card");

describe("a lista da Tecnologia com o visual novo", () => {
  it("agrupa pela Etapa, com o cabeçalho pela etapa e o selo cinza, porque a Demanda não tem prazo", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1024);
    montar([EM_DESENVOLVIMENTO, REGISTRADA, EM_ANALISE]);

    const grupos = await screen.findByRole("group", { name: "Pedidos" });
    const cabecalhos = [...grupos.querySelectorAll("[data-etapa]")];
    expect(cabecalhos.map((c) => [c.getAttribute("data-etapa"), c.textContent])).toEqual([
      ["neutro", "1Registrada"],
      ["aguarda-comecar", "1Em análise"],
      ["em-andamento", "1Em desenvolvimento"],
    ]);

    const linhas = within(grupos).getAllByRole("listitem");
    expect(linhas.map((l) => l.querySelector("[data-nivel]")?.getAttribute("data-nivel"))).toEqual(["0", "0", "0"]);
    expect(within(linhas[2]).getByText("Em desenvolvimento", { selector: "[data-nivel] span" })).toBeTruthy();
    expect(within(linhas[2]).getByTitle("Botão de responder some na Ouvidoria")).toBeTruthy();
    expect(within(linhas[2]).getByText(/^Demanda 43/)).toBeTruthy();
    expect(within(linhas[2]).getByText("Bug")).toBeTruthy();
  });

  it("a linha Em produção diz desde qual versão e leva a etiqueta Tem demonstração (issues #1065 e #1559)", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1024);
    montar([
      demanda("d-9", "Ata sai sozinha", {
        numero: 49,
        etapa: "em_producao",
        tem_vinculo: true,
        classificacao: "melhoria",
        versao: "v0.402.0",
        demonstracao_url: "https://exemplo.com/video",
      }),
    ]);

    const grupos = await screen.findByRole("group", { name: "Pedidos" });
    const linha = within(grupos).getByRole("listitem");
    expect(within(linha).getByText(/desde v0\.402\.0/)).toBeTruthy();
    expect(eEtiqueta(within(linha).getByText("Tem demonstração"))).toBe(true);
    expect(eEtiqueta(within(linha).getByText("Melhoria"))).toBe(true);
  });

  it("a linha sem vídeo não leva a etiqueta Tem demonstração", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1024);
    montar([EM_ANALISE]);

    const grupos = await screen.findByRole("group", { name: "Pedidos" });
    expect(within(grupos).queryByText("Tem demonstração")).toBeNull();
  });

  it("o botão da linha abre o pedido", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1024);
    montar([EM_ANALISE]);

    const grupos = await screen.findByRole("group", { name: "Pedidos" });
    fireEvent.click(within(grupos).getByRole("button", { name: "Abrir" }));

    expect(await screen.findByRole("region", { name: "Acompanhamento do pedido" })).toBeTruthy();
    expect(new URLSearchParams(window.location.search).get("demanda")).toBe("d-1");
  });

  it("em 390 px, a linha vira cartão e os filtros ficam atrás do botão Filtros", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    montar([EM_ANALISE]);

    const grupos = await screen.findByRole("group", { name: "Pedidos" });
    expect(within(grupos).getByRole("listitem").getAttribute("data-forma")).toBe("cartao");

    expect(screen.queryByRole("searchbox", { name: "Buscar pelo título ou número" })).toBeNull();
    const filtros = screen.getByRole("button", { name: "Filtros" });
    expect(filtros.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(filtros);
    expect(filtros.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("searchbox", { name: "Buscar pelo título ou número" })).toBeTruthy();
  });

  it("no computador, os filtros ficam à vista, sem o botão", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1024);
    montar([EM_ANALISE]);
    await screen.findByRole("group", { name: "Pedidos" });

    expect(screen.getByRole("searchbox", { name: "Buscar pelo título ou número" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
  });

  it("com a chave desligada, a lista fica como hoje, sem selo nem cabeçalho de grupo", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(1024);
    montar([EM_ANALISE]);

    const pedidos = await screen.findByRole("navigation", { name: "Pedidos" });
    await within(pedidos).findByText("Aviso quando a ata sair");
    expect(pedidos.querySelector("[data-nivel]")).toBeNull();
    expect(pedidos.querySelector("[data-etapa]")).toBeNull();
  });
});

/** A etiqueta do design system: sem classe de cor, com a altura do token. */
function eEtiqueta(elemento: HTMLElement) {
  return elemento.className === "" && elemento.style.height === "var(--altura-etiqueta)";
}

describe("o pedido aberto com o visual novo", () => {
  const COMPLETO = demanda("d-5", "Canal de Conduta para todos", {
    numero: 45,
    etapa: "em_desenvolvimento",
    tem_vinculo: true,
    origem: "diretor",
    raiz_url: "https://github.com/exemplo/1",
    validado_em: "2026-11-16T12:00:00Z",
    partes: [{ o_que_muda: "A tela nova", situacao: "planejada", numero: 7, onda: 1 }],
    implantacao: {
      feitos: 1,
      total: 1,
      pedidos: [{ titulo: "Treinar a recepção", destinatario: "Pedro", situacao: "feito", espera: null }],
    },
  });

  it("a Etapa é o selo cinza do design system e as marcas viram etiqueta", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1024);
    montar([COMPLETO]);

    const grupos = await screen.findByRole("group", { name: "Pedidos" });
    fireEvent.click(within(grupos).getByRole("button", { name: "Abrir" }));
    const aberto = await screen.findByRole("region", { name: "Acompanhamento do pedido" });

    const selo = aberto.querySelector("[data-nivel]");
    expect(selo?.getAttribute("data-nivel")).toBe("0");
    expect(selo?.textContent).toBe("Em desenvolvimento");
    expect(aberto.querySelectorAll("[data-nivel]")).toHaveLength(1);
    expect(eEtiqueta(within(aberto).getByText("Pedido do diretor"))).toBe(true);
    expect(eEtiqueta(within(aberto).getByText(/^Plano validado em/))).toBe(true);
    expect(eEtiqueta(within(aberto).getByText("Planejada"))).toBe(true);
    expect(eEtiqueta(within(aberto).getByText("Feito"))).toBe(true);
  });

  it("o pedido Em produção diz desde qual versão ao lado do selo (issue #1065)", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1024);
    montar([{ ...COMPLETO, etapa: "em_producao", versao: "v0.402.0" }]);

    const grupos = await screen.findByRole("group", { name: "Pedidos" });
    fireEvent.click(within(grupos).getByRole("button", { name: "Abrir" }));
    const aberto = await screen.findByRole("region", { name: "Acompanhamento do pedido" });

    expect(aberto.querySelector("[data-nivel]")?.textContent).toBe("Em produção");
    expect(eEtiqueta(within(aberto).getByText("desde v0.402.0"))).toBe(true);
  });
});

describe("as Entregas com o visual novo", () => {
  function montarEntregas() {
    const corpo = {
      topo: {
        pedidos: { total: 1, anteriores: 0, bugs: 0, melhorias: 1 },
        entregas: { total: 1, anteriores: 0, g: 0, m: 1, p: 0 },
      },
      semanas: [],
      grupos: [
        {
          inicio: "2026-11-09",
          entregas: [
            {
              ...demanda("e-1", "Aviso quando a ata sair", { etapa: "em_producao", tem_vinculo: true }),
              tamanho: "M",
              classificacao: "melhoria",
              projeto: "hospital",
              versao: "v0.285.0",
              fechada_em: "2026-11-12T15:00:00Z",
            },
          ],
        },
      ],
      responsaveis: [],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => corpo }) as unknown as Response),
    );
    render(<EntregasDaTecnologia token="token-de-teste" />);
  }

  it("a linha leva as marcas na etiqueta", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    montarEntregas();

    const lista = await screen.findByRole("region", { name: "O que foi entregue" });
    await within(lista).findByText("Aviso quando a ata sair");
    for (const marca of ["Melhoria", "Aplicativo do Hospital", "v0.285.0"]) {
      expect(eEtiqueta(within(lista).getByText(marca))).toBe(true);
    }
  });

  it("em 390 px, os filtros ficam atrás do botão Filtros", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    montarEntregas();
    await screen.findByText("Aviso quando a ata sair");

    expect(screen.queryByRole("group", { name: "Tipo" })).toBeNull();
    const filtros = screen.getByRole("button", { name: "Filtros" });
    expect(filtros.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(filtros);
    expect(screen.getByRole("group", { name: "Tipo" })).toBeTruthy();
  });

  it("com a chave desligada, os filtros ficam à vista e a marca é a de hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(390);
    montarEntregas();
    const lista = await screen.findByRole("region", { name: "O que foi entregue" });
    await within(lista).findByText("Aviso quando a ata sair");

    expect(screen.getByRole("group", { name: "Tipo" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
    expect(eEtiqueta(within(lista).getByText("Melhoria"))).toBe(false);
  });
});

describe("o Quadro da Tecnologia com o visual novo", () => {
  const ENTREGUE = demanda("d-4", "Ouvidoria no celular", {
    numero: 44,
    etapa: "em_producao",
    tem_vinculo: true,
    versao: "v0.300.0",
    em_producao_em: new Date().toISOString(),
    classificacao: "melhoria",
    responsavel: "Ana Souza",
    envio_falhou: true,
  });

  it("continua em colunas, com o nome da etapa à esquerda e a contagem à direita (issue #2414)", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    montar([REGISTRADA, EM_DESENVOLVIMENTO, ENTREGUE]);

    const quadro = await screen.findByRole("region", { name: "Quadro" });
    const cabecalhos = [...quadro.querySelectorAll("[data-etapa]")];
    expect(cabecalhos.map((c) => [c.getAttribute("data-etapa"), c.textContent])).toEqual([
      ["neutro", "Registrada1"],
      ["aguarda-comecar", "Em análise0"],
      ["aguarda-comecar", "Planejada0"],
      ["em-andamento", "Em desenvolvimento1"],
      ["pronto-para-concluir", "Entregue1"],
    ]);
  });

  it("o card leva as marcas na etiqueta e a versão no pé, sem o avatar (issue #2414)", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    montar([ENTREGUE]);

    const quadro = await screen.findByRole("region", { name: "Quadro" });
    const entregue = within(quadro).getByRole("region", { name: "Entregue" });
    expect(within(entregue).queryByRole("img", { name: "Ana Souza" })).toBeNull();
    expect(within(entregue).getByText("Em produção desde v0.300.0")).toBeTruthy();
    for (const marca of ["Melhoria", "Envio falhou"]) {
      const etiqueta = within(entregue).getByText(marca);
      expect(etiqueta.className).toBe("");
      expect(etiqueta.style.height).toBe("var(--altura-etiqueta)");
    }
  });

  it("com a chave desligada, o Quadro fica como hoje, sem cabeçalho de grupo", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(1440);
    montar([ENTREGUE]);

    const quadro = await screen.findByRole("region", { name: "Quadro" });
    expect(quadro.querySelector("[data-etapa]")).toBeNull();
    expect(within(quadro).queryByRole("img", { name: "Ana Souza" })).toBeNull();
  });
});

describe("a aba Tecnologia com o visual novo", () => {
  it("as abas Quadro e Entregas são as abas do design system, e a tela leva a marca do módulo", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1024);
    montarModulo();

    // As abas do módulo são as encaixadas (issue #2414), com o contador: sem a barra da variante linha.
    const abas = screen.getByRole("tablist", { name: "Tecnologia" });
    expect(abas.querySelector("[data-indicador]")).toBeNull();
    expect(abas.closest(`[data-modulo="${MODULO_DA_TECNOLOGIA}"]`)).not.toBeNull();

    fireEvent.click(within(abas).getByRole("tab", { name: /^Entregas/ }));
    expect(within(abas).getByRole("tab", { name: /^Entregas/ }).getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByRole("tabpanel", { name: "Entregas" })).toBeTruthy();
  });

  it("com a chave desligada, as abas ficam como hoje", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(1024);
    montarModulo();

    const abas = screen.getByRole("tablist", { name: "Tecnologia" });
    expect(abas.querySelector("[data-indicador]")).toBeNull();
  });
});

/** A aba inteira, com o servidor respondendo listas vazias. */
function montarModulo() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const corpo = url.includes("/entregas")
        ? {
            topo: {
              pedidos: { total: 0, anteriores: 0, bugs: 0, melhorias: 0 },
              entregas: { total: 0, anteriores: 0, g: 0, m: 0, p: 0 },
            },
            semanas: [],
            grupos: [],
            responsaveis: [],
          }
        : url.endsWith("/eu")
          ? { desenvolvedor: false }
          : [];
      return { ok: true, status: 200, json: async () => corpo } as unknown as Response;
    }),
  );
  render(
    <ToastProvider>
      <TecnologiaModulo />
    </ToastProvider>,
  );
}

describe("as regras do módulo no globals.css", () => {
  const css = readFileSync(resolve(__dirname, "../../app/globals.css"), "utf8");

  it("só o avatar fica redondo, e só sob a chave do visual novo", () => {
    expect(css).toContain(
      `:root[data-visual="hsm"] [data-modulo="${MODULO_DA_TECNOLOGIA}"] .rounded-full:not([role="img"])`,
    );
  });

  it("o botão desabilitado do módulo é o do design system", () => {
    expect(css).toContain(`:root[data-visual="hsm"] [data-modulo="${MODULO_DA_TECNOLOGIA}"] button:disabled`);
  });
});
