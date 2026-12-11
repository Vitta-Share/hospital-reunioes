/**
 * @vitest-environment jsdom
 */

/**
 * As Definições de processo no design system (issue #2413, PRD #2342, ADR
 * 0118). Com a chave ligada, a tela da referência: a faixa com a frase e os
 * três cartões, o filtro de Setor, cada setor com o cabeçalho de grupo neutro
 * (setor não é etapa) e cada definição num cartão com o Objetivo, o trecho
 * como citação, o link da Ata e o Tirar da lista de contorno (só com
 * `pode_retirar`). Com a chave desligada, fica como hoje: o retrato foi
 * gravado antes de qualquer mudança.
 */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DefinicoesDeProcessoPage from "./page";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "tok" } } }) },
  }),
}));

const ITENS = [
  {
    id: "D1",
    id_reuniao: "R1",
    reuniao_titulo: "Enfermagem semanal",
    reuniao_data: "2026-11-10",
    setor_id: "S-ENF",
    setor_nome: "Enfermagem",
    trecho: "Toda alta passa pelo checklist de medicação",
    objetivo: "Evitar erro de dose na alta",
    created_at: "2026-11-14T12:00:00+00:00",
    pode_retirar: true,
  },
  {
    id: "D4",
    id_reuniao: "R4",
    reuniao_titulo: "Reunião antiga",
    reuniao_data: "2026-01-10",
    setor_id: null,
    setor_nome: null,
    trecho: "Escala sai na sexta",
    objetivo: null,
    created_at: "2026-01-10T12:00:00+00:00",
    pode_retirar: false,
  },
];

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, dublado. */
function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+(?:\.\d+)?)px/.exec(consulta);
      const matches = maximo ? largura <= Number(maximo[1]) : true;
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 29, 9, 0, 0));
  naLargura(1440);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(ITENS), { status: 200 })),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("com a chave desligada", () => {
  it("a tela fica como hoje, também com o formulário de anotação aberto", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    const { container } = render(<DefinicoesDeProcessoPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Tirar da lista" }));

    expect(container.innerHTML).toMatchSnapshot();
  });
});

describe("com a chave ligada", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  it("abre com a faixa da referência: a área, o título, a frase e o propósito Agir certo", async () => {
    const { container } = render(<DefinicoesDeProcessoPage />);
    await screen.findByRole("list", { name: "Definições de processo de Enfermagem" });

    const faixa = container.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(within(faixa).getByText("Reuniões e metas")).toBeTruthy();
    expect(within(faixa).getByRole("heading", { level: 1, name: "Definições de processo" })).toBeTruthy();
    expect(
      within(faixa).getByText("2 combinados de como o trabalho deve ser feito, tirados das Atas, em 2 setores."),
    ).toBeTruthy();
    expect(within(faixa).getByText("Agir certo.")).toBeTruthy();
  });

  it("os três cartões contam os processos, os setores e os novos em 30 dias", async () => {
    const { container } = render(<DefinicoesDeProcessoPage />);
    await screen.findByRole("list", { name: "Definições de processo de Enfermagem" });

    const cartoes = Array.from(container.querySelectorAll("[data-cartao-de-numero]")).map((c) => c.textContent);
    expect(cartoes).toEqual(["Processos definidos 02", "Setores 02", "Novos em 30 dias 01"]);
  });

  it("cada definição é um cartão com o Objetivo, a citação e o link da Ata", async () => {
    render(<DefinicoesDeProcessoPage />);
    const lista = await screen.findByRole("list", { name: "Definições de processo de Enfermagem" });

    const cartao = lista.querySelector("[data-definicao]") as HTMLElement;
    expect(within(cartao).getByText("Evitar erro de dose na alta")).toBeTruthy();
    expect(cartao.querySelector("[data-trecho]")?.textContent).toBe("Toda alta passa pelo checklist de medicação");
    const ata = within(cartao).getByRole("link", { name: "Da Ata: Enfermagem semanal, 10/11" });
    expect(ata.getAttribute("href")).toBe("/reunioes/R1");
    // Sem `pode_retirar`, sem o botão.
    const semPermissao = screen.getByRole("list", { name: "Definições de processo de Reunião sem setor" });
    expect(within(semPermissao).queryByRole("button", { name: "Tirar da lista" })).toBeNull();
  });

  it("o filtro de Setor recorta os grupos", async () => {
    render(<DefinicoesDeProcessoPage />);
    await screen.findByRole("list", { name: "Definições de processo de Enfermagem" });

    fireEvent.click(screen.getByRole("button", { name: /Setor/ }));
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Enfermagem" }));

    expect(screen.getByRole("list", { name: "Definições de processo de Enfermagem" })).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Definições de processo de Reunião sem setor" })).toBeNull();
  });

  it("no celular o filtro fica atrás de Filtros e nada passa de 390 px", async () => {
    naLargura(390);
    const { container } = render(<DefinicoesDeProcessoPage />);
    await screen.findByRole("list", { name: "Definições de processo de Enfermagem" });

    expect(screen.queryByRole("group", { name: "Filtros das definições" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.getByRole("group", { name: "Filtros das definições" })).toBeTruthy();
    const largos = Array.from(container.querySelectorAll<HTMLElement>("*")).filter((el) => {
      const largura = /^(\d+)px$/.exec(el.style.width || el.style.minWidth || "");
      return largura !== null && Number(largura[1]) > 390;
    });
    expect(largos).toEqual([]);
  });

  it("cada setor abre com o cabeçalho de grupo neutro e o contador", async () => {
    const { container } = render(<DefinicoesDeProcessoPage />);
    await screen.findByRole("list", { name: "Definições de processo de Enfermagem" });

    const cabecalhos = Array.from(container.querySelectorAll("[data-etapa]")).map((c) => [
      c.getAttribute("data-etapa"),
      c.textContent,
    ]);
    expect(cabecalhos).toEqual([
      ["neutro", "1Enfermagem"],
      ["neutro", "1Reunião sem setor"],
    ]);
  });

  it("Tirar da lista é o botão de contorno, e o formulário confirma com o botão cheio", async () => {
    render(<DefinicoesDeProcessoPage />);
    const tirar = await screen.findByRole("button", { name: "Tirar da lista" });
    expect(tirar.getAttribute("data-variante")).toBe("contorno");

    fireEvent.click(tirar);

    expect(screen.getByRole("button", { name: "Confirmar" }).getAttribute("data-variante")).toBe("cheio");
    expect(screen.getByRole("button", { name: "Voltar" }).getAttribute("data-variante")).toBe("contorno");
  });

  it("nenhum negrito, rounded-full nem cor da paleta antiga", async () => {
    const { container } = render(<DefinicoesDeProcessoPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Tirar da lista" }));

    const classes = Array.from(container.querySelectorAll("[class]"))
      .map((el) => el.getAttribute("class") ?? "")
      .join(" ");
    expect(classes).not.toMatch(
      /font-(medium|semibold|bold)|rounded-full|(bg|text|border)-(slate|indigo|emerald|amber|sky|blue|red|green|orange)-/,
    );
  });
});
