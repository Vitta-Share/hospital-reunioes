/**
 * @vitest-environment jsdom
 */

/**
 * O menu lateral do design system (issue #2401, PLATAFORMA.md 3.2), atrás da
 * chave do visual novo (ADR 0118, decisão 10).
 *
 * Com a chave ligada, o item ativo sai de uma regra única: o link do menu de
 * endereço mais longo que casa com a tela aberta. Um só elemento fica branco
 * (`data-menu-ativo`): o item da tela, ou o grupo fechado que o guarda. Com a
 * chave desligada, o menu é o de hoje.
 */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import { Sidebar } from "./Sidebar";

const sessao = vi.hoisted(() => ({
  participante: null as CurrentParticipante | null,
}));

const rota = vi.hoisted(() => ({ atual: "/inicio" }));

vi.mock("next/navigation", () => ({
  usePathname: () => rota.atual,
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: sessao.participante,
    loading: false,
    error: null,
  }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const SUPER_ADMIN: CurrentParticipante = {
  id: "p1",
  nome_completo: "Marcos Teixeira",
  email: "marcos@hsm",
  access_profile: "super_admin",
  perfil_ouvidoria: "ouvidor",
  perfil_contas_medicas: "faturista" as CurrentParticipante["perfil_contas_medicas"],
  recursos_nsp: ["ver_modulo", "casos", "configuracao"],
  ve_membros_do_comite: true,
  perfil_conduta: "presidente",
};

const SECRETARIA: CurrentParticipante = {
  id: "p2",
  nome_completo: "Ana Secretária",
  email: "ana@hsm",
  access_profile: "secretaria",
};

/** Simula a largura da tela: `true` na consulta abaixo do computador. */
function telaAbaixoDoComputador(abaixo: boolean) {
  window.matchMedia = vi.fn().mockImplementation((consulta: string) => ({
    matches: abaixo && consulta.includes("max-width: 1039px"),
    media: consulta,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

function brancos(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-menu-ativo]"));
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  telaAbaixoDoComputador(false);
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  sessao.participante = null;
  rota.atual = "/inicio";
});

describe("Com a chave ligada, um só elemento branco no menu", () => {
  it("a Secretária em Nova reunião vê só Nova reunião marcada", () => {
    sessao.participante = SECRETARIA;
    rota.atual = "/secretaria/nova";

    render(<Sidebar />);

    expect(brancos().map((el) => el.textContent)).toEqual(["Nova reunião"]);
    expect(screen.getByRole("link", { name: "Nova reunião" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Início" }).getAttribute("aria-current")).toBeNull();
  });
});
