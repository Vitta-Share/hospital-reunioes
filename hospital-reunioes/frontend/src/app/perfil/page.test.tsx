/**
 * @vitest-environment jsdom
 */

/**
 * O Perfil no design system (issue #2415, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, o Perfil abre com a faixa do topo e os
 * números da pessoa nos cartões; a situação vira etiqueta, e o único elemento
 * redondo é o avatar. Com a chave desligada, a tela é a de hoje.
 */

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const roteador = vi.hoisted(() => ({ push: () => {}, replace: () => {} }));

vi.mock("next/navigation", () => ({
  useRouter: () => roteador,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ token: "tok", loading: false }),
}));

const sessao = vi.hoisted(() => ({
  atual: {
    participante: {
      id: "P010",
      nome_completo: "Maria da Silva Pereira",
      email: "maria@hsm",
      cargo: "Enfermeira",
      setor: "UTI",
      area: "Assistencial",
      ativo: true,
    },
    loading: false,
    error: null,
  },
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => sessao.atual,
}));

import PerfilPage from "./page";

async function abrir() {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ reunioes: 12, pendencias_ativas: 3, concluidas: 40, no_prazo_percentual: 85 }), {
          status: 200,
        }),
    ),
  );
  await act(async () => {
    render(<PerfilPage />);
  });
  await screen.findAllByText("Maria da Silva Pereira");
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("com a chave do visual novo ligada", () => {
  it("abre com a faixa, os números nos cartões e a situação em etiqueta", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    await abrir();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Meu perfil");
    const cartoes = document.querySelector("[data-cartoes-do-modulo]") as HTMLElement;
    for (const valor of ["12", "3", "40", "85%"]) expect(cartoes.textContent).toContain(valor);
    expect(screen.getByRole("img", { name: "Maria da Silva Pereira" }).textContent).toBe("MP");
    const situacao = screen.getByText("Ativo");
    expect(situacao.closest("[data-tom]")?.getAttribute("data-tom")).toBe("sucesso");
  });

  it("nenhuma ponta totalmente redonda fora do avatar", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    await abrir();

    expect(document.querySelectorAll(".rounded-full")).toHaveLength(0);
  });
});

describe("com a chave do visual novo desligada", () => {
  it("a tela é a de hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    await abrir();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Maria da Silva Pereira");
    expect(document.querySelector("[data-faixa-do-topo]")).toBeNull();
    expect(document.querySelector("[data-tom]")).toBeNull();
  });
});
