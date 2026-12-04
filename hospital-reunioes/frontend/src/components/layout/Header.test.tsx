/**
 * @vitest-environment jsdom
 */

/**
 * A barra do topo do visual novo (issue #2462, PLATAFORMA.md 3.1): o nome da
 * tela em caixa alta à esquerda, o sino e a data por extenso à direita; no
 * celular, só o sino. O título da aba segue o nome da tela, com as atrasadas
 * na frente. Sem a chave, o topo de hoje.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import { Header, dataPorExtenso, tituloDaAba } from "./Header";

const rota = vi.hoisted(() => ({ atual: "/pendencias" }));

vi.mock("next/navigation", () => ({
  usePathname: () => rota.atual,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: {
      id: "p1",
      nome_completo: "Marcos Teixeira",
      email: "marcos@hsm",
      access_profile: "super_admin",
    } satisfies CurrentParticipante,
    loading: false,
    error: null,
  }),
  invalidateCurrentParticipante: vi.fn(),
}));

vi.mock("./NotificacoesDropdown", () => ({
  NotificacoesDropdown: () => <button type="button" aria-label="Notificações, 3 novas" />,
}));

vi.mock("./UserProfileDropdown", () => ({
  UserProfileDropdown: ({ nome }: { nome: string }) => <button type="button">{nome}</button>,
}));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  rota.atual = "/pendencias";
});

describe("A barra do topo do visual novo", () => {
  it("mostra o nome da tela, o sino e a data por extenso, sem busca nem pessoa", () => {
    render(<Header nome="Marcos Teixeira" />);

    const nome = document.querySelector<HTMLElement>("[data-nome-da-tela]")!;
    expect(nome.textContent).toBe("Pendências");
    // Só no computador: no celular o topo fica com o sino.
    expect(nome.className).toContain("hidden md:block");
    expect(screen.getByRole("button", { name: "Notificações, 3 novas" })).toBeTruthy();
    const data = document.querySelector<HTMLElement>("[data-data-de-hoje]")!;
    expect(data.className).toContain("hidden md:inline");
    expect(screen.queryByPlaceholderText("Buscar...")).toBeNull();
    expect(screen.queryByRole("button", { name: "Marcos Teixeira" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Abrir menu" })).toBeNull();
  });

  it("a ficha do colaborador diz Colaboradores e acessos", () => {
    rota.atual = "/admin/usuarios/123";
    render(<Header nome="Marcos Teixeira" />);
    expect(document.querySelector("[data-nome-da-tela]")!.textContent).toBe("Colaboradores e acessos");
  });

  it("o título da aba leva o nome da tela e as atrasadas na frente", () => {
    render(
      <Header
        nome="Marcos Teixeira"
        contadores={{ pendencias_atrasadas: 3, rotinas: 0, pops: 0, ouvidoria: 0, nsp: 0 }}
      />,
    );
    expect(document.title).toBe("(3) Pendências | Hospital Reuniões");
    expect(tituloDaAba("Rotinas", 0)).toBe("Rotinas | Hospital Reuniões");
  });

  it("a data sai por extenso, com o dia da semana em maiúscula", () => {
    expect(dataPorExtenso(new Date("2026-11-29T15:00:00Z"))).toBe("Domingo, 29 de novembro de 2026");
  });
});

describe("Com a chave desligada, o topo de hoje", () => {
  it("tem a busca, o botão do menu e a pessoa", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    render(<Header nome="Marcos Teixeira" />);

    expect(screen.getByPlaceholderText("Buscar...")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abrir menu" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Marcos Teixeira" })).toBeTruthy();
    expect(document.querySelector("[data-nome-da-tela]")).toBeNull();
  });
});
