/**
 * @vitest-environment jsdom
 */

/**
 * O Comitê de Conduta no design system (issue #2410, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, MINHA VEZ e Casos viram a linha de lista
 * do design system: o selo à esquerda pinta pelo Nível do prazo que o
 * servidor calculou (cinza quando não há prazo), o botão da linha é um verbo
 * curto e os Casos se agrupam pela etapa. Com a chave desligada, as telas
 * ficam como hoje (o retrato de hoje segue em `telas.test.tsx`).
 *
 * O teste afirma `data-nivel` e `data-etapa`, nunca a classe de cor.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CasosDoComite } from "./CasosDoComite";
import { MinhaVez } from "./MinhaVez";
import { ModuloDaConduta } from "./ModuloDaConduta";
import { OQueFazerAgora } from "./OQueFazerAgora";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/comite-de-conduta",
  useRouter: () => ({ push }),
}));

let respostas: Record<string, unknown>;

beforeEach(() => {
  push.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const chave = Object.keys(respostas).find((k) => url.endsWith(k)) ?? "";
      return { ok: true, status: 200, json: async () => respostas[chave] ?? {} } as Response;
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const ITEM = {
  id: "c1",
  protocolo: "CC-AB12-CD34",
  etapa: "triagem",
  rito: null,
  acao: "Confirmar a triagem",
  prazo_em: null,
  prazo_vencido: false,
  faltam_dias: null,
  nivel_do_prazo: 0,
  rotulo_do_selo: "Sem prazo",
};

describe("MINHA VEZ com o visual novo", () => {
  it("cada linha tem o selo pelo nível do servidor, cinza sem prazo, e um verbo curto no botão", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    respostas = {
      "/minha-vez": {
        itens: [
          {
            ...ITEM,
            id: "c2",
            protocolo: "CC-ZZZZ-0001",
            etapa: "acompanhamento",
            acao: "Verificar se houve retaliação (60 dias)",
            prazo_em: "2026-11-20",
            faltam_dias: -3,
            nivel_do_prazo: 5,
            rotulo_do_selo: "Vencido há 3 dias",
          },
          ITEM,
        ],
      },
    };
    render(<MinhaVez />);

    const lista = await screen.findByRole("list", { name: "O que depende de você" });
    const [vencida, semPrazo] = within(lista).getAllByRole("listitem");

    const selo = vencida.querySelector("[data-nivel]");
    expect(selo?.getAttribute("data-nivel")).toBe("5");
    expect(selo?.textContent).toBe("Vencido há 3 dias");
    expect(within(vencida).getByTitle("Verificar se houve retaliação (60 dias)")).toBeTruthy();
    expect(within(vencida).getByText("CC-ZZZZ-0001 · Acompanhamento")).toBeTruthy();
    expect(within(vencida).getByRole("button", { name: "Verificar" })).toBeTruthy();

    expect(semPrazo.querySelector("[data-nivel]")?.getAttribute("data-nivel")).toBe("0");
    expect(within(semPrazo).getByRole("button", { name: "Confirmar" })).toBeTruthy();
  });

  it("em 390 px, a ação inteira, com o marco, fica no título de duas linhas, não no contexto de uma", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    const acao = "Verificar se houve retaliação (180 dias)";
    respostas = { "/minha-vez": { itens: [{ ...ITEM, etapa: "acompanhamento", acao }] } };
    render(<MinhaVez />);

    const lista = await screen.findByRole("list", { name: "O que depende de você" });
    const [linha] = within(lista).getAllByRole("listitem");
    expect(linha.getAttribute("data-forma")).toBe("cartao");
    expect(within(linha).getByTitle(acao).textContent).toBe(acao);
    const contexto = within(linha).getByText("CC-AB12-CD34 · Acompanhamento");
    expect(contexto.textContent).not.toContain("180 dias");
    expect(within(linha).getByRole("button", { name: "Verificar" })).toBeTruthy();
  });

  it("o botão da linha abre o caso", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    respostas = { "/minha-vez": { itens: [ITEM] } };
    render(<MinhaVez />);

    fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/comite-de-conduta/casos/c1"));
  });

  it("com a chave desligada, a linha fica como hoje, sem selo", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    respostas = { "/minha-vez": { itens: [ITEM] } };
    render(<MinhaVez />);

    const lista = await screen.findByRole("list", { name: "O que depende de você" });
    expect(lista.querySelector("[data-nivel]")).toBeNull();
    expect(within(lista).getByRole("link", { name: /CC-AB12-CD34/ })).toBeTruthy();
  });
});

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, dublado. */
function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+)px/.exec(consulta);
      const minimo = /min-width:\s*(\d+)px/.exec(consulta);
      const matches =
        (maximo ? largura <= Number(maximo[1]) : true) && (minimo ? largura >= Number(minimo[1]) : true);
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

const CASO = {
  id: "c1",
  protocolo: "CC-AB12-CD34",
  etapa: "apuracao",
  rito: "rapido",
  categoria: "A",
  situacao: "em_andamento",
  prazo_em: "2026-11-01",
  prazo_vencido: true,
  faltam_dias: -3,
  nivel_do_prazo: 5,
  rotulo_do_selo: "Vencido há 3 dias",
};

describe("Casos com o visual novo", () => {
  it("agrupa por situação, com o cabeçalho pela etapa e o selo pelo nível do servidor", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    respostas = {
      "/casos": {
        casos: [
          CASO,
          { ...CASO, id: "c2", protocolo: "CC-TRIA-0001", etapa: "triagem", rito: null, situacao: "em_triagem", prazo_em: null, prazo_vencido: false, faltam_dias: null, nivel_do_prazo: 0, rotulo_do_selo: "Sem prazo", origem: "ouvidoria" },
          { ...CASO, id: "c3", protocolo: "CC-FIM0-0001", etapa: "encerrado", situacao: "encerrado", prazo_vencido: false, nivel_do_prazo: 1, rotulo_do_selo: "Concluído" },
        ],
      },
    };
    render(<CasosDoComite />);

    const grupos = await screen.findByRole("group", { name: "Casos" });
    const cabecalhos = [...grupos.querySelectorAll("[data-etapa]")];
    expect(cabecalhos.map((c) => [c.getAttribute("data-etapa"), c.textContent])).toEqual([
      ["aguarda-comecar", "1Em triagem"],
      ["em-andamento", "1Em andamento"],
      ["encerrado", "1Encerrados"],
    ]);

    const linhas = within(grupos).getAllByRole("listitem");
    expect(linhas.map((l) => l.querySelector("[data-nivel]")?.getAttribute("data-nivel"))).toEqual(["0", "5", "1"]);
    expect(within(linhas[0]).getByText("Rito ainda não definido · Triagem · Ouvidoria")).toBeTruthy();
    expect(within(linhas[1]).getByText("Vencido há 3 dias")).toBeTruthy();
    expect(within(linhas[1]).getByText("Rápido · Apuração")).toBeTruthy();

    fireEvent.click(within(linhas[1]).getByRole("button", { name: "Abrir caso" }));
    expect(push).toHaveBeenCalledWith("/comite-de-conduta/casos/c1");
  });

  it("a marca do prazo vencido fica mesmo depois de prorrogar ou encerrar, e só no caso que venceu", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    respostas = {
      "/casos": {
        casos: [
          { ...CASO, id: "p1", protocolo: "CC-PROR-0001", faltam_dias: 10, nivel_do_prazo: 1, rotulo_do_selo: "Faltam 10 dias" },
          { ...CASO, id: "p2", protocolo: "CC-EMDI-0001", prazo_vencido: false, faltam_dias: 10, nivel_do_prazo: 1, rotulo_do_selo: "Faltam 10 dias" },
          { ...CASO, id: "p3", protocolo: "CC-FIM0-0002", etapa: "encerrado", situacao: "encerrado", nivel_do_prazo: 1, rotulo_do_selo: "Concluído" },
        ],
      },
    };
    render(<CasosDoComite />);

    const grupos = await screen.findByRole("group", { name: "Casos" });
    const [prorrogado, emDia, encerrado] = within(grupos).getAllByRole("listitem");
    expect(within(prorrogado).getByText("Prazo vencido").getAttribute("data-tom")).toBe("critico");
    expect(within(encerrado).getByText("Prazo vencido")).toBeTruthy();
    expect(within(emDia).queryByText("Prazo vencido")).toBeNull();
  });

  it("em 390 px, a guarda vencida diz a instrução inteira no título, não no contexto de uma linha", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    respostas = {
      "/casos": {
        casos: [{ ...CASO, etapa: "encerrado", situacao: "encerrado", nivel_do_prazo: 1, rotulo_do_selo: "Concluído", eliminado_em: "2026-11-01" }],
      },
    };
    render(<CasosDoComite />);

    const grupos = await screen.findByRole("group", { name: "Casos" });
    const [linha] = within(grupos).getAllByRole("listitem");
    const titulo = "CC-AB12-CD34 · Guarda vencida: elimine o envelope de papel";
    expect(within(linha).getByTitle(titulo).textContent).toBe(titulo);
    expect(within(linha).getByText("Rápido · Encerrado")).toBeTruthy();
  });

  it("no celular, os filtros ficam atrás do botão Filtros", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    respostas = { "/casos": { casos: [CASO] } };
    render(<CasosDoComite />);
    await screen.findByText("CC-AB12-CD34");

    expect(screen.queryByRole("combobox", { name: "Situação" })).toBeNull();
    const filtros = screen.getByRole("button", { name: "Filtros" });
    expect(filtros.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(filtros);
    expect(filtros.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("combobox", { name: "Situação" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Rito" })).toBeTruthy();
  });

  it("no computador, os filtros ficam à vista, sem o botão", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    respostas = { "/casos": { casos: [CASO] } };
    render(<CasosDoComite />);
    await screen.findByText("CC-AB12-CD34");

    expect(screen.getByRole("combobox", { name: "Situação" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
  });
});

describe("o botão bloqueado do Comitê", () => {
  const BLOQUEADA = {
    frase: "Confirme a triagem.",
    botao: "CONFIRMAR TRIAGEM",
    como_fazer: ["Leia", "Confira", "Confirme"],
    acao: "confirmar_triagem",
    bloqueio: "Só a coordenação confirma a triagem.",
  };

  it("com o visual novo, é o desabilitado do design system: marcado, fica no Tab e não age", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    const aoAgir = vi.fn();
    render(<OQueFazerAgora caixa={BLOQUEADA} aoAgir={aoAgir} />);

    const botao = screen.getByRole("button", { name: "CONFIRMAR TRIAGEM" });
    expect(botao.getAttribute("aria-disabled")).toBe("true");
    expect(botao.hasAttribute("disabled")).toBe(false);
    fireEvent.click(botao);
    expect(aoAgir).not.toHaveBeenCalled();
    expect(screen.getByText("Só a coordenação confirma a triagem.")).toBeTruthy();
  });

  it("com a chave desligada, segue o botão de hoje, desabilitado no HTML", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    render(<OQueFazerAgora caixa={BLOQUEADA} aoAgir={vi.fn()} />);

    const botao = screen.getByRole("button", { name: "CONFIRMAR TRIAGEM" });
    expect(botao.hasAttribute("disabled")).toBe(true);
    expect(botao.hasAttribute("aria-disabled")).toBe(false);
  });
});

describe("as regras do módulo no globals.css", () => {
  const SRC = resolve(process.cwd(), "src");
  const CSS = readFileSync(join(SRC, "app/globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

  /** O corpo da regra cujo seletor contém o trecho pedido. */
  function regra(trecho: string): string {
    const inicio = CSS.indexOf(trecho);
    expect(inicio, `sem a regra ${trecho}`).toBeGreaterThan(-1);
    const seletor = CSS.slice(CSS.lastIndexOf("}", inicio) + 1, CSS.indexOf("{", inicio));
    expect(seletor).toContain(':root[data-visual="hsm"]');
    return CSS.slice(CSS.indexOf("{", inicio), CSS.indexOf("}", inicio));
  }

  it("todo botão desabilitado do módulo tem o desenho só do design system", () => {
    const corpo = regra('[data-modulo="conduta"] button:disabled');
    expect(corpo).toContain("var(--cor-acao-desabilitado)");
    expect(corpo).toContain("var(--cor-texto-sobre-desabilitado)");
    expect(corpo).toMatch(/opacity:\s*1/);
  });

  it("fora do avatar, nada no módulo tem ponta totalmente redonda", () => {
    const corpo = regra('[data-modulo="conduta"] .rounded-full:not([role="img"])');
    expect(corpo).toContain("var(--raio-pequeno)");
  });

  /** O seletor inteiro da regra que contém o trecho pedido. */
  function seletor(trecho: string): string {
    const inicio = CSS.indexOf(trecho);
    return CSS.slice(CSS.lastIndexOf("}", inicio) + 1, CSS.indexOf("{", inicio)).trim();
  }

  it("a marca do ModuloDaConduta é a que os seletores das duas regras procuram", () => {
    document.documentElement.setAttribute("data-visual", "hsm");
    try {
      const { container } = render(
        <ModuloDaConduta>
          <button type="button" disabled>
            Encerrar
          </button>
          <span className="rounded-full">Chip</span>
          <span role="img" aria-label="Avatar" className="rounded-full" />
        </ModuloDaConduta>,
      );
      expect(container.querySelector('[data-modulo="conduta"]')).toBeTruthy();
      const desabilitado = seletor('[data-modulo="conduta"] button:disabled');
      const redondo = seletor('[data-modulo="conduta"] .rounded-full:not([role="img"])');
      expect(screen.getByRole("button", { name: "Encerrar" }).matches(desabilitado)).toBe(true);
      expect(screen.getByText("Chip").matches(redondo)).toBe(true);
      expect(screen.getByRole("img", { name: "Avatar" }).matches(redondo)).toBe(false);
    } finally {
      document.documentElement.removeAttribute("data-visual");
    }
  });

  it.each(["(comite)", "configuracoes", "guia", "membros", "recomendacoes"])(
    "a tela %s do Comitê leva a marca do módulo",
    (pasta) => {
      const layout = readFileSync(join(SRC, "app/comite-de-conduta", pasta, "layout.tsx"), "utf8");
      expect(layout).toMatch(/<ModuloDaConduta>\s*\{children\}/);
    },
  );
});
