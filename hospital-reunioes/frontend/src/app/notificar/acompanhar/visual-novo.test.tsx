/**
 * @vitest-environment jsdom
 */

/**
 * O link antigo do acompanhamento da notificação no visual novo (issue
 * #2463): `/notificar/acompanhar` leva ao Acompanhar único, com o que vier no
 * endereço, e a consulta continua abrindo. Sem a chave, a página de hoje
 * (`page.test.tsx`).
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
}));

import AcompanharNotificacaoPage from "./page";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  replace.mockClear();
  window.history.replaceState(null, "", "/");
});

describe("o link antigo do acompanhamento da notificação", () => {
  it("com a chave ligada, leva ao /acompanhar com o que veio no endereço e já abre a consulta", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    window.history.replaceState(null, "", "/notificar/acompanhar?protocolo=NSP-2026-0233");

    render(<AcompanharNotificacaoPage />);

    expect(replace).toHaveBeenCalledWith("/acompanhar?protocolo=NSP-2026-0233");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Acompanhe o seu protocolo");
  });

  it("com a chave desligada, fica a página de hoje, sem levar a lugar nenhum", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");

    render(<AcompanharNotificacaoPage />);

    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Acompanhar notificação");
  });
});
