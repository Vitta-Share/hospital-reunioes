/**
 * @vitest-environment jsdom
 */

/**
 * A tela do DP/RH: o Setor das pessoas (issue #2612, ADR 0126, decisão 9).
 *
 * Lista nome, cargo e Setor de cada pessoa, com busca, e troca só o Setor. Quem
 * não tem o perfil vê o aviso, sem lista.
 */

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ token: "token-de-teste", loading: false }),
}));

import SetorDasPessoasPage from "./page";

const LISTA = {
  pessoas: [
    { id: "P1", nome_completo: "Ana Lima", cargo: "Enfermeira", setor: "UTI", setor_id: "s-uti" },
    { id: "P2", nome_completo: "Bruno Reis", cargo: "Farmacêutico", setor: null, setor_id: null },
  ],
  setores: [
    { id: "s-farmacia", nome: "Farmácia" },
    { id: "s-uti", nome: "UTI" },
  ],
};

type Chamada = { url: string; init?: RequestInit };

function servidor(statusDaLista = 200) {
  const chamadas: Chamada[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, init });
      if (init?.method === "PATCH") {
        const corpo = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({ ...LISTA.pessoas[0], setor_id: corpo.setor_id, setor: "Farmácia" }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify(statusDaLista === 200 ? LISTA : { detail: "x" }), {
        status: statusDaLista,
      });
    }),
  );
  return chamadas;
}

async function abrir() {
  await act(async () => {
    render(
      <ToastProvider>
        <SetorDasPessoasPage />
      </ToastProvider>,
    );
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("o Setor das pessoas, pelo DP/RH", () => {
  it("lista nome, cargo e Setor de cada pessoa", async () => {
    servidor();
    await abrir();

    expect(screen.getByText("Ana Lima")).toBeTruthy();
    expect(screen.getByText("Enfermeira")).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Setor de Ana Lima" }).textContent).toContain("UTI");
    expect(screen.getByRole("combobox", { name: "Setor de Bruno Reis" }).textContent).toContain("Sem Setor");
  });

  it("a busca filtra pelo nome", async () => {
    servidor();
    await abrir();

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "bruno" } });

    expect(screen.queryByText("Ana Lima")).toBeNull();
    expect(screen.getByText("Bruno Reis")).toBeTruthy();
  });

  it("escolher outro Setor manda só o Setor à rota do DP/RH", async () => {
    const chamadas = servidor();
    await abrir();

    fireEvent.click(screen.getByRole("combobox", { name: "Setor de Ana Lima" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("option", { name: "Farmácia" }));
    });

    const troca = chamadas.find((c) => c.init?.method === "PATCH");
    expect(troca?.url).toBe("/api/cadastro/setores/P1");
    expect(JSON.parse(String(troca?.init?.body))).toEqual({ setor_id: "s-farmacia" });
    expect(screen.getByRole("combobox", { name: "Setor de Ana Lima" }).textContent).toContain("Farmácia");
  });

  it("quem não tem o perfil vê o aviso e nenhuma lista", async () => {
    servidor(403);
    await abrir();

    expect(screen.getByText(/Só quem é do DP\/RH/)).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("os textos da tela não têm travessão nem meia-risca", async () => {
    servidor();
    await abrir();

    expect(document.body.textContent).not.toMatch(/[–—]/);
  });
});
