/**
 * @vitest-environment jsdom
 */

/**
 * Esqueci minha senha no visual novo (issue #2463, PRD #2342, `T.login` do
 * protótipo, modo "esqueci"): o mesmo cartão da entrada, "Criar uma senha
 * nova", o campo E-mail, "Voltar" e "Enviar o link"; depois, "Confira o seu
 * e-mail" com o ícone de certo e "Voltar para entrar".
 */

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const resetPasswordForEmail = vi.fn(() => Promise.resolve({ error: null }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { resetPasswordForEmail } }),
}));

import EsqueciASenhaPage from "./page";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("esqueci minha senha no visual novo", () => {
  it("abre o cartão Criar uma senha nova, com Voltar à esquerda e Enviar o link à direita", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    const { container } = render(<EsqueciASenhaPage />);

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Criar uma senha nova");
    expect((screen.getByLabelText("E-mail") as HTMLInputElement).placeholder).toBe("nome@saomatheus.com.br");
    const pe = container.querySelector("[data-pe-do-passo]")!;
    expect([...pe.children].map((c) => c.textContent)).toEqual(["Voltar", "Enviar o link"]);
    expect(pe.querySelector("a")?.getAttribute("href")).toBe("/login");
  });

  it("depois do envio, diz Confira o seu e-mail com o certo e Voltar para entrar", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    const { container } = render(<EsqueciASenhaPage />);

    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "ana@saomatheus.com.br" } });
    await act(async () => {
      fireEvent.submit(container.querySelector("form")!);
    });

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Confira o seu e-mail");
    expect(container.querySelector("[data-icone-de-certo]")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Voltar para entrar" }).getAttribute("href")).toBe("/login");
  });
});
