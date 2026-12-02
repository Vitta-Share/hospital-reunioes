/**
 * @vitest-environment jsdom
 */

/**
 * A fila de triagem do Núcleo no design system (issue #2409, PRD #2342,
 * ADR 0118).
 *
 * A notificação que espera a triagem ainda não tem prazo (os prazos do caso
 * nascem da triagem confirmada), então o selo fica cinza, no nível 0, e diz
 * há quanto tempo ela chegou. A faixa sugerida vira a gravidade em letra. O
 * teste afirma `data-nivel` e `data-letra`, nunca classe de cor.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FilaDeTriagem } from "./FilaDeTriagem";

const empurrar = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: empurrar }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

let corpo: unknown;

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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-13T15:00:00+00:00"));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, status: 200, json: async () => corpo }) as Response),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  empurrar.mockReset();
});

const BASE = {
  data_ocorrencia: "2026-11-09",
  setor: "UTI Adulto",
  grave_ou_morte: null,
  classificar_manualmente: false,
  cabe_no_lote: false,
};

const FILA = [
  { ...BASE, id: "a", protocolo: "NSP-2026-0002", criado_em: "2026-11-10T13:00:00+00:00", faixa: "A", assunto: "Queda com óbito", grave_ou_morte: true },
  { ...BASE, id: "b", protocolo: "NSP-2026-0005", criado_em: "2026-11-12T13:00:00+00:00", faixa: null, assunto: null, classificar_manualmente: true },
  { ...BASE, id: "c", protocolo: "NSP-2026-0007", criado_em: "2026-11-13T12:00:00+00:00", faixa: "D", assunto: "Alarme sem resposta" },
];

function selos(): { nivel: string | null; rotulo: string }[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-nivel]")).map((selo) => ({
    nivel: selo.getAttribute("data-nivel"),
    rotulo: selo.textContent ?? "",
  }));
}

describe("com a chave do visual novo ligada, no computador (1440 px)", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
  });

  it("cada linha começa pelo selo cinza, sem prazo, que diz há quanto tempo a notificação chegou", async () => {
    corpo = { fila: FILA, lote_ligado: false };
    render(<FilaDeTriagem />);

    await screen.findByRole("list", { name: "Fila de triagem" });
    expect(selos()).toEqual([
      { nivel: "0", rotulo: "Há 3 dias" },
      { nivel: "0", rotulo: "Há 1 dia" },
      { nivel: "0", rotulo: "Recebida hoje" },
    ]);
  });

  it("a faixa sugerida vira a gravidade em letra, e o caso sem sugestão diz para classificar manualmente", async () => {
    corpo = { fila: FILA, lote_ligado: false };
    render(<FilaDeTriagem />);

    const linhaA = (await screen.findByText("Queda com óbito")).closest("li") as HTMLElement;
    expect(within(linhaA).getByRole("img", { name: "Gravidade A" }).getAttribute("data-letra")).toBe("A");
    expect(within(linhaA).getByText("Grave ou houve morte")).toBeTruthy();
    expect(within(linhaA).getByText("NSP-2026-0002 · UTI Adulto · 09/11/2026")).toBeTruthy();

    const linhaManual = screen.getByText("NSP-2026-0005").closest("li") as HTMLElement;
    expect(within(linhaManual).getByText("Classificar manualmente")).toBeTruthy();
    expect(within(linhaManual).queryByRole("img", { name: /Gravidade/ })).toBeNull();
  });

  it("o botão de contorno da linha abre a triagem do caso", async () => {
    corpo = { fila: FILA, lote_ligado: false };
    render(<FilaDeTriagem />);

    const linha = (await screen.findByText("Queda com óbito")).closest("li") as HTMLElement;
    const triar = within(linha).getByRole("button", { name: "Triar" });
    expect(triar.getAttribute("data-acao")).toBe("contorno");
    fireEvent.click(triar);
    expect(empurrar).toHaveBeenCalledWith("/seguranca-do-paciente/notificacoes/a/triagem");
  });

  it("com o lote ligado, a caixa de marcar fica na linha do caso que cabe no lote", async () => {
    corpo = { fila: FILA.map((item) => ({ ...item, cabe_no_lote: item.faixa === "D" })), lote_ligado: true };
    render(<FilaDeTriagem />);

    const caixa = await screen.findByRole("checkbox", { name: "Marcar NSP-2026-0007 para confirmar em lote" });
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    fireEvent.click(caixa);
    expect(screen.getByRole("button", { name: "Confirmar em lote (1)" })).toBeTruthy();
  });
});

describe("com a chave do visual novo ligada, no celular (390 px)", () => {
  it("cada caso vira cartão, sem nada que role de lado", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    corpo = { fila: FILA, lote_ligado: false };
    render(<FilaDeTriagem />);

    await screen.findByRole("list", { name: "Fila de triagem" });
    const formas = Array.from(document.querySelectorAll("li[data-forma]")).map((li) => li.getAttribute("data-forma"));
    expect(formas).toEqual(["cartao", "cartao", "cartao"]);
  });

  it("a gravidade e a etiqueta Grave ou houve morte descem para uma faixa própria, que quebra linha", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    corpo = { fila: FILA, lote_ligado: false };
    render(<FilaDeTriagem />);

    const cartao = (await screen.findByText("Queda com óbito")).closest("li") as HTMLElement;
    const etiquetas = within(cartao).getByText("Grave ou houve morte").parentElement as HTMLElement;
    expect(etiquetas.contains(within(cartao).getByRole("img", { name: "Gravidade A" }))).toBe(true);
    expect(etiquetas.style.flexWrap).toBe("wrap");
    const faixa = etiquetas.parentElement as HTMLElement;
    expect(faixa.parentElement).toBe(cartao);
    expect(faixa.style.gridColumn).toBe("1 / -1");
  });
});

describe("com a chave do visual novo desligada", () => {
  it("a fila fica como era: cada caso é um link, sem selo de nível", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    corpo = { fila: FILA, lote_ligado: false };
    render(<FilaDeTriagem />);

    const itens = await screen.findAllByRole("listitem");
    expect(within(itens[0]).getByRole("link").getAttribute("href")).toBe("/seguranca-do-paciente/notificacoes/a/triagem");
    expect(document.querySelector("[data-nivel]")).toBeNull();
    expect(within(itens[0]).getByText("Faixa A")).toBeTruthy();
  });
});
