/**
 * @vitest-environment jsdom
 */

/**
 * A Ouvidoria igual à referência (issue #2463, PRD #2342, `T.manifestacao` do
 * protótipo): a abertura "Fale com a Ouvidoria" com "Começar", os cinco passos
 * no cartão de passo com a pergunta de cada um, e a tela final com o
 * protocolo, o Copiar e "Acompanhar o caso" com o protocolo preenchido. Sem a
 * chave, a tela fica como hoje (`page.test.tsx`).
 */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ManifestacaoPage from "./page";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

const LOCAIS = [{ nome: "Emergência adulta", ala_internacao: false }];

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/publico/locais")) {
        return { ok: true, status: 200, json: async () => ({ locais: LOCAIS }) } as Response;
      }
      if (url.includes("/conduta/abertura")) {
        return { ok: true, status: 200, json: async () => ({ aberto: true }) } as Response;
      }
      const envio = JSON.parse(String(init?.body ?? "{}"));
      return {
        ok: true,
        status: 201,
        json: async () => ({
          protocolo: "2026-0042",
          data_abertura: "2026-09-01",
          prazo_resposta: "2026-09-08",
          status: "em_classificacao",
          ...(envio.anonimo ? { codigo_acompanhamento: "K7M2P-Q9RX4" } : {}),
        }),
      } as Response;
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const botao = (nome: string | RegExp) => screen.getByRole("button", { name: nome }) as HTMLButtonElement;
const titulo = () => screen.getByRole("heading", { level: 2 }).textContent;
const linhaDoPasso = (c: HTMLElement) => c.querySelector("[data-linha-do-passo]")?.textContent;
const pe = (c: HTMLElement) => [...c.querySelector("[data-pe-do-passo]")!.children].map((e) => e.textContent);

async function escolherLocal(nome: string) {
  // O Select da casa (ADR 0012): abre a lista e clica na opção.
  const onde = await screen.findByRole("combobox", { name: "Onde foi?" });
  await waitFor(() => {
    if (onde.getAttribute("aria-expanded") !== "true") fireEvent.click(onde);
    expect(screen.getByRole("option", { name: nome })).toBeTruthy();
  });
  fireEvent.click(screen.getByRole("option", { name: nome }));
}

describe("a Ouvidoria no visual novo", () => {
  it("a faixa diz Ouvidoria, a frase da referência e Cuidar bem.", () => {
    const { container } = render(<ManifestacaoPage />);

    const faixa = container.querySelector("[data-faixa-de-marca]")!;
    expect(faixa.querySelector("h1")?.textContent).toBe("Ouvidoria");
    expect(faixa.textContent).toContain("A sua opinião chega a quem pode resolver.");
    expect(faixa.textContent).toContain("Cuidar bem.");
  });

  it("abre pelo cartão Fale com a Ouvidoria, sem progresso, com Já fiz uma: acompanhar e Começar", () => {
    const { container } = render(<ManifestacaoPage />);

    expect(titulo()).toBe("Fale com a Ouvidoria");
    expect(container.querySelector("[data-progresso]")).toBeNull();
    expect(container.querySelectorAll("li")).toHaveLength(3);
    expect(pe(container)).toEqual(["Já fiz uma: acompanhar", "Começar"]);
    expect(container.querySelector("[data-pe-do-passo] a")?.getAttribute("href")).toBe("/acompanhar");
  });

  it("segue pelos cinco passos no cartão de passo, com a pergunta de cada um", async () => {
    const { container } = render(<ManifestacaoPage />);

    fireEvent.click(botao("Começar"));
    expect(linhaDoPasso(container)).toBe("Passo 1 de 5 · Identificação");
    expect(titulo()).toBe("Como você quer falar com a gente?");
    expect(container.querySelectorAll("[data-progresso] > [data-feito]")).toHaveLength(1);
    expect(pe(container)).toEqual(["Voltar", "Continuar"]);
    expect(await screen.findByText("Trabalha no hospital?")).toBeTruthy();

    fireEvent.click(botao(/Anônimo/));
    fireEvent.click(botao("Continuar"));
    expect(linhaDoPasso(container)).toBe("Passo 2 de 5 · Sobre o quê");
    expect(titulo()).toBe("O que você quer registrar?");

    fireEvent.click(botao("Sobre mim"));
    fireEvent.click(botao("Continuar"));
    expect(titulo()).toBe("Quando e onde aconteceu?");

    fireEvent.click(botao("Tarde"));
    await escolherLocal("Emergência adulta");
    fireEvent.click(botao("Continuar"));
    expect(titulo()).toBe("Conte o que aconteceu");

    fireEvent.change(screen.getByLabelText("Seu relato"), { target: { value: "Esperei duas horas." } });
    fireEvent.click(botao("Uma resposta"));
    fireEvent.click(botao("Continuar"));
    expect(linhaDoPasso(container)).toBe("Passo 5 de 5 · Contato");
    expect(titulo()).toBe("Antes de enviar");
    expect(screen.getByText("Resumo")).toBeTruthy();
    expect(pe(container)).toEqual(["Voltar", "Enviar manifestação"]);
  });

  it("o formulário não pinta à mão: campos e botões do design system", async () => {
    const { container } = render(<ManifestacaoPage />);

    fireEvent.click(botao("Começar"));
    fireEvent.click(botao(/Com identificação/));
    fireEvent.click(botao("Continuar"));
    fireEvent.click(botao("Sobre mim"));
    expect(container.innerHTML).not.toMatch(/rounded-xl|bg-primary|text-slate-/);
    fireEvent.click(botao("Continuar"));

    expect((screen.getByLabelText("Em que dia foi?") as HTMLInputElement).className).toContain(
      "--cor-superficie-rebaixada",
    );
    expect(botao("Continuar").getAttribute("data-variante")).toBe("cheio");
  });

  it("no fim, mostra o protocolo e o código com Copiar, e Acompanhar o caso leva o protocolo", async () => {
    const { container } = render(<ManifestacaoPage />);

    fireEvent.click(botao("Começar"));
    fireEvent.click(botao(/Anônimo/));
    fireEvent.click(botao("Continuar"));
    fireEvent.click(botao("Sobre mim"));
    fireEvent.click(botao("Continuar"));
    fireEvent.click(botao("Tarde"));
    await escolherLocal("Emergência adulta");
    fireEvent.click(botao("Continuar"));
    fireEvent.change(screen.getByLabelText("Seu relato"), { target: { value: "Esperei duas horas." } });
    fireEvent.click(botao("Uma resposta"));
    fireEvent.click(botao("Continuar"));
    fireEvent.click(botao("Enviar manifestação"));

    await screen.findByText("2026-0042");
    expect(titulo()).toBe("Recebemos a sua manifestação");
    expect([...container.querySelectorAll("[data-bloco-do-codigo] b")].map((b) => b.textContent)).toEqual([
      "2026-0042",
      "K7M2P-Q9RX4",
    ]);
    expect(pe(container)).toEqual(["Fazer outra manifestação", "Acompanhar o caso"]);
    expect(screen.getByRole("link", { name: "Acompanhar o caso" }).getAttribute("href")).toBe(
      "/acompanhar?protocolo=2026-0042",
    );

    fireEvent.click(botao("Fazer outra manifestação"));
    expect(titulo()).toBe("Fale com a Ouvidoria");
  });
});
