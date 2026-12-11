/**
 * @vitest-environment jsdom
 */

/**
 * O cadastro de responsáveis mostra quem tem login no app (issue #1887, ADR
 * 0099 decisão 1): o ouvidor acha na linha "sem login" o e-mail digitado
 * errado, que deixaria o responsável sem ver os casos do setor.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import ResponsaveisDaOuvidoriaPage from "./page";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: { id: "p1", perfil_ouvidoria: "ouvidor" },
    loading: false,
  }),
}));

const COM_LOGIN = {
  id: "r-helena",
  setor: "Recepcao",
  papel: "titular",
  nome: "Dra. Helena",
  email: "helena@hsm.br",
  vigencia_inicio: "2026-01-01",
  vigencia_fim: null,
  tem_login: true,
};

const SEM_LOGIN = {
  ...COM_LOGIN,
  id: "r-digitado-errado",
  papel: "substituto",
  nome: "Dr. Bruno",
  email: "bruno@hsm.com.br",
  tem_login: false,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function linhaDe(nome: string): HTMLElement {
  const linha = screen.getByText(nome).closest("li");
  if (!linha) throw new Error(`a linha de ${nome} não está numa <li>`);
  return linha;
}

describe("cada linha do cadastro diz se a pessoa tem login", () => {
  it("mostra tem login e sem login na linha de cada um", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const corpo = String(url).endsWith("/ouvidoria/responsaveis")
          ? { responsaveis: [COM_LOGIN, SEM_LOGIN] }
          : [];
        return { ok: true, status: 200, json: async () => corpo } as Response;
      })
    );

    render(<ResponsaveisDaOuvidoriaPage />);
    await screen.findByText("Dra. Helena");

    expect(within(linhaDe("Dra. Helena")).getByText("tem login")).toBeTruthy();
    expect(within(linhaDe("Dra. Helena")).queryByText("sem login")).toBeNull();
    expect(within(linhaDe("Dr. Bruno")).getByText("sem login")).toBeTruthy();
    expect(within(linhaDe("Dr. Bruno")).queryByText("tem login")).toBeNull();
  });
});

describe("o cadastro escolhe a pessoa e avisa do e-mail sem login (issue #2366)", () => {
  const PESSOAS = [
    { nome: "Dra. Helena", email: "helena@hsm.br" },
    { nome: "Dr. Gil", email: "gil@hsm.br" },
  ];
  const AVISO = /esta pessoa não vai ver a Ouvidoria no app, só receber o e-mail/i;
  let envios: Record<string, unknown>[] = [];

  function servir() {
    envios = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "POST") {
          envios.push(JSON.parse(String(init.body)));
          return { ok: true, status: 201, json: async () => ({}) } as Response;
        }
        const u = String(url);
        const corpo = u.endsWith("/ouvidoria/responsaveis/pessoas")
          ? { pessoas: PESSOAS }
          : u.endsWith("/ouvidoria/responsaveis")
            ? { responsaveis: [] }
            : ["Recepcao"];
        return { ok: true, status: 200, json: async () => corpo } as Response;
      })
    );
  }

  async function abrirComSetor() {
    servir();
    render(<ResponsaveisDaOuvidoriaPage />);
    await screen.findByText(/Nenhum responsável cadastrado/);
    fireEvent.click(screen.getByRole("combobox", { name: "Setor" }));
    fireEvent.click(screen.getByRole("option", { name: "Recepcao" }));
  }

  function digitar(rotulo: string, valor: string) {
    fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
  }

  it("escolher a pessoa preenche nome e e-mail, e salva sem aviso", async () => {
    await abrirComSetor();

    fireEvent.click(await screen.findByRole("combobox", { name: "Pessoa com login" }));
    fireEvent.click(screen.getByRole("option", { name: "Dr. Gil (gil@hsm.br)" }));

    expect((screen.getByLabelText("Nome") as HTMLInputElement).value).toBe("Dr. Gil");
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("gil@hsm.br");
    fireEvent.click(screen.getByRole("button", { name: /^cadastrar$/i }));

    await waitFor(() => expect(envios).toHaveLength(1));
    expect(envios[0]).toMatchObject({ nome: "Dr. Gil", email: "gil@hsm.br", setor: "Recepcao" });
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it("e-mail digitado com maiúscula e espaços casa com o login e não avisa", async () => {
    await abrirComSetor();
    await screen.findByRole("combobox", { name: "Pessoa com login" });

    digitar("Nome", "Dra. Helena");
    digitar("Email", "  Helena@HSM.br ");
    fireEvent.click(screen.getByRole("button", { name: /^cadastrar$/i }));

    await waitFor(() => expect(envios).toHaveLength(1));
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it("e-mail sem login mostra o aviso e só salva depois da confirmação", async () => {
    await abrirComSetor();
    await screen.findByRole("combobox", { name: "Pessoa com login" });

    digitar("Nome", "Dr. Bruno");
    digitar("Email", "bruno@hsm.com.br");
    fireEvent.click(screen.getByRole("button", { name: /^cadastrar$/i }));

    expect(await screen.findByText(AVISO)).toBeTruthy();
    expect(envios).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: /cadastrar mesmo assim/i }));

    await waitFor(() => expect(envios).toHaveLength(1));
    expect(envios[0]).toMatchObject({ nome: "Dr. Bruno", email: "bruno@hsm.com.br" });
  });
});
