/**
 * @vitest-environment jsdom
 */

/**
 * A tela de acertos de setor do Super admin (issue #1861).
 *
 * Lista as Reuniões e os responsáveis sem setor e deixa preencher cada um.
 * Preenchido, o item sai da lista. O gate de acesso (403 para quem não é Super
 * admin) mora no backend e no layout do Admin; aqui o que se prova é a tela.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";

import AcertosDeSetorPage from "./page";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ token: "token-de-teste", loading: false }),
}));

type Chamada = { endereco: string; metodo: string; corpo: Record<string, unknown> | null };

const LISTA = {
  reunioes: [{ id_reuniao: "RD_SEM", titulo: "Reunião antiga", data: "2026-03-10", tipo: "Gerencial" }],
  responsaveis: [{ id: "P_SEM", nome_completo: "Carla Sem Setor", cargo: "Enfermeira", email: "c@hsm.com" }],
  pendencias_sem_prazo: [
    {
      id_acao: "A10",
      id_reuniao: "RD_COM",
      descricao_acao: "Comprar luvas",
      responsavel_nome: "Carla Sem Setor",
      status: "PENDENTE",
      reuniao_titulo: "Reunião da Farmácia",
    },
  ],
};

function montar(lista = LISTA) {
  const chamadas: Chamada[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (endereco: string, init?: RequestInit) => {
      chamadas.push({
        endereco,
        metodo: init?.method ?? "GET",
        corpo: init?.body ? JSON.parse(String(init.body)) : null,
      });
      const corpo =
        endereco === "/api/participantes/setores"
          ? ["Faturamento", "UTI Adulto"]
          : endereco === "/api/admin/acertos-de-setor"
            ? lista
            : { ok: true };
      return { ok: true, status: 200, json: async () => corpo } as unknown as Response;
    }),
  );
  render(
    <ToastProvider>
      <AcertosDeSetorPage />
    </ToastProvider>,
  );
  return chamadas;
}

async function preencher(linhaTexto: string, setor: string) {
  const linha = (await screen.findByText(linhaTexto)).closest("li") as HTMLElement;
  fireEvent.click(within(linha).getByRole("combobox"));
  fireEvent.click(await screen.findByRole("option", { name: setor }));
  fireEvent.click(within(linha).getByRole("button", { name: "Salvar" }));
}

beforeEach(() => {
  // O jsdom não implementa `scrollIntoView`, que o `Select` da casa chama ao abrir.
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Acertos de setor", () => {
  it("lista as Reuniões e os responsáveis sem setor", async () => {
    montar();

    const reunioes = await screen.findByRole("region", { name: "Reuniões sem setor" });
    const responsaveis = screen.getByRole("region", { name: "Responsáveis sem setor" });
    expect(within(reunioes).getByText("Reunião antiga")).toBeTruthy();
    expect(within(responsaveis).getByText("Carla Sem Setor")).toBeTruthy();
  });

  it("preencher o setor da Reunião grava e tira ela da lista", async () => {
    const chamadas = montar();

    await preencher("Reunião antiga", "UTI Adulto");

    await waitFor(() => expect(screen.queryByText("Reunião antiga")).toBeNull());
    const gravou = chamadas.find((c) => c.metodo === "PATCH");
    expect(gravou?.endereco).toBe("/api/admin/acertos-de-setor/reunioes/RD_SEM");
    expect(gravou?.corpo).toEqual({ setor: "UTI Adulto" });
  });

  it("preencher o setor do responsável grava e tira ele da lista", async () => {
    const chamadas = montar();

    await preencher("Carla Sem Setor", "Faturamento");

    await waitFor(() => expect(screen.queryByText("Carla Sem Setor")).toBeNull());
    const gravou = chamadas.find((c) => c.metodo === "PATCH");
    expect(gravou?.endereco).toBe("/api/admin/acertos-de-setor/responsaveis/P_SEM");
    expect(gravou?.corpo).toEqual({ setor: "Faturamento" });
  });

  it("lista as Pendências sem prazo que não viraram Rotina, com o caminho para dar o prazo (issue #1877)", async () => {
    montar();

    const pendencias = await screen.findByRole("region", { name: "Pendências sem prazo" });
    expect(within(pendencias).getByText("Comprar luvas")).toBeTruthy();
    expect(within(pendencias).getByText(/Reunião da Farmácia/).textContent).toContain("Carla Sem Setor");
    const abrir = within(pendencias).getByRole("link", { name: "Abrir a pendência" });
    expect(abrir.getAttribute("href")).toBe("/pendencias/kanban?highlight=A10");
  });

  it("lista vazia diz que não falta nada", async () => {
    montar({ reunioes: [], responsaveis: [], pendencias_sem_prazo: [] });

    const reunioes = await screen.findByRole("region", { name: "Reuniões sem setor" });
    expect(within(reunioes).getByText(/Nenhuma reunião sem setor/)).toBeTruthy();
    const pendencias = screen.getByRole("region", { name: "Pendências sem prazo" });
    expect(within(pendencias).getByText(/Nenhuma pendência sem prazo/)).toBeTruthy();
  });
});

/**
 * Acertos de setor no design system (issue #2415): com a chave do visual novo
 * ligada, cada grupo abre com o cabeçalho de grupo pela etapa (os três
 * aguardam o Super admin começar) e a linha tem o botão de contorno; com a
 * chave desligada, a tela de hoje.
 */
describe("Acertos de setor no visual novo", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("com a chave ligada, os grupos abrem pela etapa e a linha salva pelo botão de contorno", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    const chamadas = montar();

    await screen.findByText("Reunião antiga");
    const grupos = [...document.querySelectorAll("[data-etapa]")];
    expect(grupos.map((g) => [g.getAttribute("data-etapa"), g.textContent])).toEqual([
      ["aguarda-comecar", "1Reuniões sem setor"],
      ["aguarda-comecar", "1Responsáveis sem setor"],
      ["aguarda-comecar", "1Pendências sem prazo"],
    ]);
    expect(screen.getByRole("region", { name: "Reuniões sem setor" })).toBeTruthy();
    const linha = screen.getByText("Reunião antiga").closest("li") as HTMLElement;
    expect(within(linha).getByRole("button", { name: "Salvar" }).getAttribute("data-variante")).toBe("contorno");

    await preencher("Reunião antiga", "UTI Adulto");
    await waitFor(() => expect(screen.queryByText("Reunião antiga")).toBeNull());
    expect(chamadas.some((c) => c.metodo === "PATCH" && c.corpo?.setor === "UTI Adulto")).toBe(true);
  });

  it("com a chave ligada, cada linha da fila tem um selo cinza de situação, à esquerda e da mesma largura", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    montar();

    await screen.findByText("Reunião antiga");
    const linhas = [...document.querySelectorAll("li")] as HTMLElement[];
    const selos = linhas.map((l) => l.querySelectorAll("[data-nivel]"));
    expect(selos.map((s) => [...s].map((selo) => [selo.textContent, selo.getAttribute("data-nivel")]))).toEqual([
      [["Sem setor", "0"]],
      [["Sem setor", "0"]],
      [["Sem prazo", "0"]],
    ]);
    linhas.forEach((l, i) => expect(l.firstElementChild).toBe(selos[i][0]));
    const larguras = new Set(selos.map((s) => (s[0] as HTMLElement).style.width));
    expect(larguras.size).toBe(1);
    expect([...larguras][0]).not.toBe("");
  });

  it("com a chave desligada, a tela é a de hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    montar();

    await screen.findByText("Reunião antiga");
    expect(document.querySelector("[data-etapa]")).toBeNull();
    expect(document.querySelector("[data-nivel]")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Reuniões sem setor" })).toBeTruthy();
  });
});
