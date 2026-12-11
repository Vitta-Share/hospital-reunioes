/**
 * @vitest-environment jsdom
 */

/**
 * O Comitê de Conduta no design system (issue #2410, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, as seis telas são as de
 * `telasNoVisualNovo.test.tsx`. Aqui: com a chave desligada, MINHA VEZ e
 * Casos ficam como hoje (o retrato de hoje segue em `telas.test.tsx`), e as
 * regras do módulo no globals.css.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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


describe("com a chave desligada", () => {
  it("com a chave desligada, a linha fica como hoje, sem selo", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    respostas = { "/minha-vez": { itens: [ITEM] } };
    render(<MinhaVez />);

    const lista = await screen.findByRole("list", { name: "O que depende de você" });
    expect(lista.querySelector("[data-nivel]")).toBeNull();
    expect(within(lista).getByRole("link", { name: /CC-AB12-CD34/ })).toBeTruthy();
  });

  it("com a chave desligada, Casos segue com os filtros de hoje e a lista sem selo", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    respostas = { "/casos": { casos: [{ ...ITEM, etapa: "apuracao", situacao: "em_andamento", categoria: "A" }] } };
    render(<CasosDoComite />);

    const lista = await screen.findByRole("list", { name: "Casos" });
    expect(lista.querySelector("[data-nivel]")).toBeNull();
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
      expect(layout).toMatch(/<ModuloDaConduta[^>]*>\s*\{children\}/);
    },
  );
});
