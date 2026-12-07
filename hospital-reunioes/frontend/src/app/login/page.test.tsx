/**
 * @vitest-environment jsdom
 */

/**
 * A fiação do destino na tela de login (issue #477, RN-54).
 *
 * A régua tem teste próprio em `lib/login/destino`. O que só existe aqui é a
 * ponte entre a query string da URL e o formulário: sem o campo escondido, o
 * `?redirect=` chegaria na tela e morreria nela, porque o server action só
 * enxerga o que o formulário mandar.
 *
 * A tela também não repassa destino de fora do site. Não é a defesa principal
 * (essa é a da action, que mede de novo), é higiene: não montar o campo evita
 * que o valor hostil viaje mais um trecho.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const parametros = { atual: new URLSearchParams() };

vi.mock("next/navigation", () => ({
  useSearchParams: () => parametros.atual,
}));

vi.mock("@/app/actions/auth", () => ({
  login: vi.fn(),
}));

import LoginPage from "./page";

function telaCom(query: string) {
  parametros.atual = new URLSearchParams(query);
  return render(<LoginPage />).container;
}

function campoDeDestino(container: HTMLElement): HTMLInputElement | null {
  return container.querySelector<HTMLInputElement>('input[name="redirect"]');
}

afterEach(() => {
  cleanup();
});

describe("o destino na tela de login", () => {
  it("carrega o destino interno para dentro do formulário", () => {
    const container = telaCom("redirect=%2Fouvidoria%2Fm%2F2026-0012");

    expect(campoDeDestino(container)?.value).toBe("/ouvidoria/m/2026-0012");
  });

  it("não carrega destino de fora do site", () => {
    expect(campoDeDestino(telaCom("redirect=https%3A%2F%2Fevil.com"))).toBeNull();
    cleanup();
    expect(campoDeDestino(telaCom("redirect=%2F%2Fevil.com"))).toBeNull();
  });

  it("não carrega campo nenhum quando a URL não traz destino", () => {
    expect(campoDeDestino(telaCom(""))).toBeNull();
  });

  it("continua sendo a tela de login", () => {
    // Controle positivo: se a renderização quebrasse, os testes de cima ficariam
    // verdes por motivo errado, já que "não achei o campo" é o esperado deles.
    const container = telaCom("");

    expect(container.querySelector('input[name="email"]')).not.toBeNull();
    expect(container.querySelector('input[name="password"]')).not.toBeNull();
  });
});

/**
 * A identidade na porta de entrada (issue #491, PRD #471, D-17).
 *
 * A tela de login é onde todo mundo passa, inclusive quem só usa POPs ou
 * Ouvidoria. Enquanto ela convidar para um "painel de gestão de reuniões", o
 * sistema se apresenta pelo nome do primeiro módulo que teve.
 */
describe("a identidade na tela de login", () => {
  it("convida para a plataforma de gestão do hospital", () => {
    expect(telaCom("").textContent).toContain(
      "Acesse a plataforma de gestão do hospital",
    );
  });

  it("apresenta a plataforma inteira, não só as atas", () => {
    const texto = telaCom("").textContent ?? "";

    expect(texto).toContain(
      "A plataforma de gestão do Hospital São Matheus: reuniões, POPs e Ouvidoria.",
    );
    expect(texto).not.toMatch(
      /Gestão de Atas|gestão de reuniões|gestão automatizada de atas|Hospital Reuniões/i,
    );
  });
});

/**
 * A entrada igual à referência (issue #2463, PRD #2342, `T.login` do
 * protótipo): a faixa "Hospital Reuniões", o cartão "Entre no app" com o
 * Mostrar ao lado da senha, Esqueci à esquerda e Entrar à direita, e o cartão
 * "Não trabalha no hospital?" com as portas públicas.
 */
describe("a entrada no visual novo", () => {
  function abrirCom(canal: "aberto" | "fechado") {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("{}", { status: canal === "aberto" ? 200 : 404 }))),
    );
    return telaCom("");
  }

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("a faixa diz Hospital Reuniões, o apoio e o propósito", () => {
    const container = abrirCom("fechado");

    const faixa = container.querySelector("[data-faixa-de-marca]")!;
    expect(faixa.querySelector("h1")?.textContent).toBe("Hospital Reuniões");
    expect(faixa.textContent).toContain(
      "Reuniões, Pendências, POPs e a Ouvidoria do Hospital São Matheus num lugar só.",
    );
    expect(faixa.textContent).toContain("Crescer juntos.");
  });

  it("o cartão Entre no app pede E-mail e Senha, com o Mostrar ao lado da senha", () => {
    const container = abrirCom("fechado");

    expect(screen.getByRole("heading", { level: 2, name: "Entre no app" })).toBeTruthy();
    const email = screen.getByLabelText("E-mail") as HTMLInputElement;
    expect(email.placeholder).toBe("nome@saomatheus.com.br");
    const senha = screen.getByLabelText("Senha") as HTMLInputElement;
    const mostrar = screen.getByRole("button", { name: /Mostrar/ });
    expect(mostrar.getAttribute("aria-pressed")).toBe("false");
    expect(senha.parentElement?.contains(mostrar)).toBe(true);

    fireEvent.click(mostrar);
    expect(senha.type).toBe("text");
    expect(screen.getByRole("button", { name: /Esconder/ }).getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector("form")).not.toBeNull();
  });

  it("o pé tem Esqueci minha senha à esquerda e Entrar à direita", () => {
    const container = abrirCom("fechado");

    const pe = container.querySelector("form [data-pe-do-passo]")!;
    expect([...pe.children].map((c) => c.textContent)).toEqual(["Esqueci minha senha", "Entrar"]);
    expect(pe.querySelector("a")?.getAttribute("href")).toBe("/reset-password");
  });

  it("com o canal aberto, Não trabalha no hospital? tem as quatro portas nas rotas certas", async () => {
    abrirCom("aberto");

    const portas = screen.getByRole("navigation", { name: "Não trabalha no hospital?" });
    await waitFor(() => expect(portas.querySelectorAll("a")).toHaveLength(4));
    expect([...portas.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Falar com a Ouvidoria", "/manifestacao"],
      ["Notificar um incidente", "/notificar"],
      ["Acompanhar um protocolo", "/acompanhar"],
      ["Canal de Conduta", "/conduta"],
    ]);
  });

  it("com o canal fechado, a grade fica com três portas", async () => {
    abrirCom("fechado");

    const portas = screen.getByRole("navigation", { name: "Não trabalha no hospital?" });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect([...portas.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      "/manifestacao",
      "/notificar",
      "/acompanhar",
    ]);
  });
});
