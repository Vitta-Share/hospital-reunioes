/**
 * @vitest-environment jsdom
 */

/**
 * A Tela do responsável aberta pelo app com o visual novo ligado (revisão do
 * PR #2446, issue #2404).
 *
 * A faixa de marca é só das telas abertas sem login. Pelo app a tela vive
 * dentro do `AppShell`, que já tem o `<main>` e a marca: ela fica como hoje,
 * com a linha de identidade do hospital e sem a faixa.
 */

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CasoDoPortal } from "@/lib/ouvidoria/setor";

import { TelaDoResponsavel } from "./TelaDoResponsavel";

const CASO: CasoDoPortal = {
  protocolo: "OUV-2026-0001",
  setor: "UTI",
  categoria: "Reclamação",
  gravidade: null,
  extrato: "Demora no atendimento.",
  identificacao: null,
  sigiloso: false,
  destinatario_nome: "Ana",
  aceita_resposta: true,
  rotulo_prazo: "vence em 2 dias úteis",
  prazo_estourado: false,
  minutos_uteis_restantes: null,
  degradado: [],
};

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

async function abrirPeloApp(pedir: () => Promise<Response>) {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  const { container } = render(<TelaDoResponsavel endereco="/api/ouvidoria/responder/1" pedir={pedir} peloApp />);
  await act(async () => {
    await Promise.resolve();
  });
  return container;
}

describe("a Tela do responsável pelo app com a chave ligada", () => {
  it("o caso aberto fica sem a faixa das telas públicas e com a linha de identidade", async () => {
    const container = await abrirPeloApp(() =>
      Promise.resolve(new Response(JSON.stringify(CASO), { status: 200 })),
    );
    await screen.findByTestId("identidade-do-hospital");

    expect(container.querySelector("[data-tela-publica]")).toBeNull();
    expect(container.querySelector("[data-faixa-de-marca]")).toBeNull();
    expect(container.querySelectorAll("main")).toHaveLength(1);
    expect([...container.querySelectorAll("h1")].map((h) => h.textContent)).toEqual(["Demanda da Ouvidoria"]);
  });

  it("enquanto carrega, também sem a faixa", async () => {
    const container = await abrirPeloApp(() => new Promise<Response>(() => {}));

    expect(container.querySelector("[data-tela-publica]")).toBeNull();
    expect(container.querySelector("[data-faixa-de-marca]")).toBeNull();
  });

  it("o erro fica com o logo e o título de hoje, sem a faixa", async () => {
    const container = await abrirPeloApp(() =>
      Promise.resolve(new Response(JSON.stringify({ detail: "Este caso é de outro setor." }), { status: 403 })),
    );
    await screen.findByText("Este caso é de outro setor.");

    expect(container.querySelector("[data-faixa-de-marca]")).toBeNull();
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(container.querySelector('img[alt="Hospital São Matheus"]')).not.toBeNull();
  });
});
