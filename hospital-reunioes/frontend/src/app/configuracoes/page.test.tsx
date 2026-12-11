/**
 * @vitest-environment jsdom
 */

/**
 * Configurações no design system (issue #2415, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, sai o seletor de tema (a seção
 * Aparência), que não faz nada, e as seções viram abas sob a faixa do topo,
 * sem a coluna lateral que espreme o conteúdo no celular. Com a chave
 * desligada, a tela é a de hoje.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ token: "tok", loading: false }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: { id: "p1", nome_completo: "Marcos Teixeira", access_profile: "super_admin" },
    loading: false,
    error: null,
  }),
}));

vi.mock("@/components/configuracoes/SecuritySection", () => ({ default: () => <p>Seção de segurança</p> }));
vi.mock("@/components/configuracoes/NotificationsSection", () => ({ default: () => <p>Seção de notificações</p> }));
vi.mock("@/components/configuracoes/EmailSection", () => ({ default: () => <p>Seção de email</p> }));
vi.mock("@/components/configuracoes/AppearanceSection", () => ({ default: () => <p>Seção de aparência</p> }));
vi.mock("@/components/configuracoes/UsersSection", () => ({ default: () => <p>Seção de usuários</p> }));
vi.mock("@/components/configuracoes/SystemEmailSection", () => ({ default: () => <p>Seção de email do sistema</p> }));
vi.mock("@/components/configuracoes/IntegrationsSection", () => ({ default: () => <p>Seção de integrações</p> }));

import ConfiguracoesPage from "./page";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("com a chave do visual novo ligada", () => {
  it("o seletor de tema sai e as seções viram abas", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    render(<ConfiguracoesPage />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Configurações");
    const abas = screen.getAllByRole("tab").map((a) => a.textContent);
    expect(abas).toEqual(["Segurança", "Notificações", "Email", "Usuários", "Email Sistema", "Integrações"]);
    expect(screen.queryByText("Aparência")).toBeNull();
    expect(document.querySelector("aside")).toBeNull();

    expect(screen.getByText("Seção de segurança")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Notificações" }));
    expect(screen.getByText("Seção de notificações")).toBeTruthy();
  });
});

describe("com a chave do visual novo desligada", () => {
  it("a tela é a de hoje, com a seção Aparência", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    render(<ConfiguracoesPage />);

    fireEvent.click(screen.getByRole("button", { name: "Aparência" }));
    expect(screen.getByText("Seção de aparência")).toBeTruthy();
    expect(document.querySelector("aside")).not.toBeNull();
    expect(screen.queryAllByRole("tab")).toEqual([]);
  });
});
