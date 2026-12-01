/**
 * @vitest-environment jsdom
 */

/**
 * A guarda da vitrine dos componentes (issue #2384, PRD #2342, ADR 0118).
 *
 * A vitrine mora no Admin, que é só do Super admin (ADR 0101). O teste monta a
 * rota como o Next monta: o layout do `/admin` embrulhando a página da
 * vitrine, no endereço `/admin/componentes`. Quem é Super admin vê a vitrine;
 * quem não é volta para o início antes de a página existir; quem está sem
 * sessão vai para o login.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const getSession = vi.fn();
const redirect = vi.fn();
const replace = vi.fn();

vi.mock("next/navigation", () => ({
  redirect: (destino: string) => redirect(destino),
  notFound: () => {
    throw new Error("notFound");
  },
  useRouter: () => ({ replace }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser, getSession } }),
}));

vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import AdminLayout from "../layout";
import VitrineDosComponentes from "./page";

const TITULO = /vitrine dos componentes/i;

function comSessao(me: Record<string, unknown>) {
  getUser.mockResolvedValue({
    data: { user: { email: "pessoa@hsm.test", user_metadata: { nome: "Ana" } } },
  });
  getSession.mockResolvedValue({ data: { session: { access_token: "t" } } });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => me })),
  );
}

async function abrirAVitrine() {
  window.history.replaceState({}, "", "/admin/componentes");
  render(await AdminLayout({ children: <VitrineDosComponentes /> }));
}

beforeEach(() => {
  getUser.mockReset();
  getSession.mockReset();
  redirect.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  // A vitrine só existe com a chave do visual novo ligada (ADR 0118).
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  // No Next o `redirect` interrompe a renderização lançando; o mock repete
  // isso para o teste provar que a vitrine não chega a ser montada.
  redirect.mockImplementation((destino: string) => {
    throw new Error(`redirect:${destino}`);
  });
});

afterEach(() => {
  cleanup();
});

describe("a vitrine dos componentes", () => {
  it("abre para o Super admin", async () => {
    comSessao({ access_profile: "super_admin" });

    await abrirAVitrine();

    expect(screen.getByRole("heading", { level: 1, name: TITULO })).not.toBeNull();
    expect(redirect).not.toHaveBeenCalled();
  });

  it.each([
    ["o facilitador", { access_profile: "regular", is_super_admin: false }],
    ["a secretária", { access_profile: "secretaria", is_super_admin: false }],
  ])("manda %s de volta para o início", async (_quem, me) => {
    comSessao(me);

    await expect(abrirAVitrine()).rejects.toThrow("redirect:/dashboard");
    expect(screen.queryByRole("heading", { name: TITULO })).toBeNull();
  });

  it("com a chave desligada, como em produção, não existe nem para o Super admin", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    comSessao({ access_profile: "super_admin" });

    await expect(abrirAVitrine()).rejects.toThrow("notFound");
    expect(screen.queryByRole("heading", { name: TITULO })).toBeNull();
  });

  it("manda quem está sem sessão para o login", async () => {
    getUser.mockResolvedValue({ data: { user: null } });

    await abrirAVitrine();

    expect(screen.queryByRole("heading", { name: TITULO })).toBeNull();
    expect(replace).toHaveBeenCalledWith("/login");
  });
});
