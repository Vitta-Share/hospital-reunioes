/**
 * @vitest-environment jsdom
 */

/**
 * Usuários e acessos no design system (issue #2415, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, o menu e a tela dizem o mesmo nome,
 * "Usuários e acessos"; a tela abre com a faixa do topo e a tabela do design
 * system, com um selo cinza por linha (o Admin não tem prazo) e o botão de
 * contorno. Com a chave desligada, a tela é a de hoje.
 */

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AdminUsuario } from "@/components/admin/types";
import { ToastProvider } from "@/components/ui/Toast";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ token: "token-de-teste", loading: false }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import AdminUsuariosPage from "./page";

const PESSOAS: AdminUsuario[] = [
  {
    id: "P040",
    nome_completo: "Felipe de Carvalho",
    email: "felipe@example.com",
    cargo: "Coordenador",
    setor: "Imagem",
    role: "coordenador",
    ativo: true,
    is_externo: false,
    is_super_admin: false,
    access_profile: "regular",
  } as AdminUsuario,
  {
    id: "P041",
    nome_completo: "Joana Prado",
    email: "joana@example.com",
    cargo: "Secretária",
    setor: "Diretoria",
    role: "gerente",
    ativo: false,
    is_externo: true,
    is_super_admin: true,
    access_profile: "super_admin",
  } as AdminUsuario,
];

function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+)px/.exec(consulta);
      const minimo = /min-width:\s*(\d+)px/.exec(consulta);
      const matches =
        (maximo ? largura <= Number(maximo[1]) : true) && (minimo ? largura >= Number(minimo[1]) : true);
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

async function abrir() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      new Response(JSON.stringify(url.startsWith("/api/admin/usuarios?") ? PESSOAS : []), { status: 200 }),
    ),
  );
  await act(async () => {
    render(
      <ToastProvider>
        <AdminUsuariosPage />
      </ToastProvider>,
    );
  });
  await screen.findByText("Felipe de Carvalho");
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("com a chave do visual novo ligada", () => {
  it("a tela se chama Usuários e acessos e cada linha tem um selo cinza", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrir();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Usuários e acessos");
    const linhas = [...document.querySelectorAll("tbody tr")];
    expect(linhas).toHaveLength(2);
    expect(linhas.map((l) => l.querySelector("[data-nivel]")?.getAttribute("data-nivel"))).toEqual(["0", "0"]);
    expect(linhas.map((l) => l.querySelector("[data-nivel]")?.textContent)).toEqual(["Ativo", "Inativo"]);
  });

  it("a linha edita pelo botão de contorno e guarda as outras ações", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrir();

    const linha = screen.getByText("Joana Prado").closest("tr") as HTMLElement;
    const editar = within(linha).getByRole("button", { name: "Editar" });
    expect(editar.getAttribute("data-variante")).toBe("contorno");
    for (const titulo of ["Resolver externo (mesclar ou promover)", "Resetar senha", "Revogar super admin", "Deletar"]) {
      expect(within(linha).getByTitle(titulo)).toBeTruthy();
    }
    fireEvent.click(editar);
    expect(await screen.findByText("Editar usuário", { exact: false })).toBeTruthy();
  });

  it("no celular a lista vira cartão e os filtros ficam atrás do botão Filtros", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    await abrir();

    expect(document.querySelector("table")).toBeNull();
    expect(screen.queryByPlaceholderText("Buscar por nome ou email…")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.getByPlaceholderText("Buscar por nome ou email…")).toBeTruthy();
  });
});

describe("com a chave do visual novo desligada", () => {
  it("a tela é a de hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(1440);
    await abrir();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Usuários");
    expect(document.querySelector("[data-nivel]")).toBeNull();
    expect(screen.getByPlaceholderText("Buscar por nome ou email…")).toBeTruthy();
  });
});
