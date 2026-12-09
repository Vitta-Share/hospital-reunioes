/**
 * @vitest-environment jsdom
 */

/**
 * O cartão "Gravar no Fireflies" na Reunião agendada (issue #2597, ADR 0114).
 *
 * Mostra o Código da gravação grande, o botão que copia o código e os três
 * passos de quem grava. A letra vem do código: N no Núcleo, R em Reuniões.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GravarNoFireflies } from "./GravarNoFireflies";

let escrito: string | null;

beforeEach(() => {
  escrito = null;
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: vi.fn(async (texto: string) => {
        escrito = texto;
      }),
    },
  });
});

afterEach(() => {
  cleanup();
});

describe("o cartão Gravar no Fireflies", () => {
  it("mostra o título e o código grande da Reunião", () => {
    render(<GravarNoFireflies codigo="R-48272" />);

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Gravar no Fireflies");
    expect(screen.getByTestId("codigo-da-gravacao").textContent).toBe("R-48272");
  });

  it("o botão copia o código e avisa que copiou", async () => {
    render(<GravarNoFireflies codigo="R-48272" />);

    fireEvent.click(screen.getByRole("button", { name: "Copiar código" }));

    await waitFor(() => expect(escrito).toBe("R-48272"));
    expect(await screen.findByRole("button", { name: "Copiado" })).toBeTruthy();
  });

  it("mostra os três passos, com o código no passo do título", () => {
    render(<GravarNoFireflies codigo="R-48272" />);

    const passos = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(passos).toHaveLength(3);
    expect(passos[0].textContent).toContain("Abra o Fireflies no celular ou no computador e toque em gravar.");
    expect(passos[1].textContent).toContain(
      "Quando o Fireflies pedir o título, digite R-48272. Pode escrever mais coisa junto."
    );
    expect(passos[2].textContent).toContain("Encerre a gravação.");
  });

  it("na Reunião do Núcleo mostra a letra N", () => {
    render(<GravarNoFireflies codigo="N-30510" />);

    expect(screen.getByTestId("codigo-da-gravacao").textContent).toBe("N-30510");
    const passos = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(passos[1].textContent).toContain("N-30510");
  });

  it("quando a cópia falha, pede para copiar à mão", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn(async () => Promise.reject(new Error("negado"))) },
    });
    render(<GravarNoFireflies codigo="R-48272" />);

    fireEvent.click(screen.getByRole("button", { name: "Copiar código" }));

    expect(await screen.findByText("Não foi possível copiar. Selecione o código e copie à mão.")).toBeTruthy();
  });
});
