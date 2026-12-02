/**
 * @vitest-environment jsdom
 */

/**
 * As Definições de processo no design system (issue #2413, PRD #2342, ADR
 * 0118). Com a chave ligada, a tela abre com a faixa do topo, cada setor ganha
 * o cabeçalho de grupo neutro (setor não é etapa) e o Tirar da lista é o botão
 * de contorno da linha. Com a chave desligada, fica como hoje: o retrato foi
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

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(ITENS), { status: 200 })),
  );
});

afterEach(() => {
  cleanup();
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

  it("abre com a faixa do topo e o título da tela", async () => {
    const { container } = render(<DefinicoesDeProcessoPage />);

    const faixa = container.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(faixa).toBeTruthy();
    expect(within(faixa).getByRole("heading", { level: 1, name: "Definições de processo" })).toBeTruthy();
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
