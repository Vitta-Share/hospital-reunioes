/**
 * @vitest-environment jsdom
 */

/**
 * O Acompanhar único (issue #2463, PRD #2342, `T.acompanhar` do protótipo):
 * uma página para a Ouvidoria e o Núcleo de Segurança do Paciente. O tipo sai
 * do formato do protocolo que o app já gera: o da Ouvidoria é "2026-0042", o
 * do Núcleo começa com "NSP-". A tela chama o endpoint de cada módulo, sem
 * mudança no backend.
 */

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AcompanharProtocolo, tipoDoProtocolo } from "./AcompanharProtocolo";

let chamadas: { url: string; corpo: Record<string, string> }[] = [];

beforeEach(() => {
  chamadas = [];
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const corpo = JSON.parse(String(init?.body ?? "{}"));
      chamadas.push({ url: String(url), corpo });
      if (String(url).includes("/api/ouvidoria/publico/acompanhamento")) {
        return new Response(
          JSON.stringify({
            protocolo: corpo.protocolo,
            estado: "Em análise",
            ultima_movimentacao: "2026-09-03",
            resposta: null,
          }),
          { status: 200 },
        );
      }
      if (String(url).includes("/api/nsp/publico/acompanhamento")) {
        return new Response(JSON.stringify({ protocolo: corpo.protocolo, estado: "Recebida" }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const pe = (c: HTMLElement) => [...c.querySelector("[data-pe-do-passo]")!.children].map((e) => e.textContent);

async function consultar(container: HTMLElement, protocolo: string, codigo = "K7M2P") {
  fireEvent.change(screen.getByLabelText("Protocolo"), { target: { value: protocolo } });
  fireEvent.change(screen.getByLabelText("Código de acompanhamento"), { target: { value: codigo } });
  await act(async () => {
    fireEvent.submit(container.querySelector("form")!);
  });
}

describe("o tipo do protocolo", () => {
  it("reconhece a Ouvidoria pelo ano e número, e o Núcleo pelo NSP-", () => {
    expect(tipoDoProtocolo("2026-0042")).toBe("ouvidoria");
    expect(tipoDoProtocolo(" nsp-2026-0233 ")).toBe("nsp");
    expect(tipoDoProtocolo("CND-2026-0012")).toBeNull();
    expect(tipoDoProtocolo("")).toBeNull();
  });
});

describe("o Acompanhar único", () => {
  it("a faixa diz Acompanhar, a frase e Cuidar bem.", () => {
    const { container } = render(<AcompanharProtocolo />);

    const faixa = container.querySelector("[data-faixa-de-marca]")!;
    expect(faixa.querySelector("h1")?.textContent).toBe("Acompanhar");
    expect(faixa.textContent).toContain("Veja em que pé está a sua manifestação ou notificação.");
    expect(faixa.textContent).toContain("Cuidar bem.");
  });

  it("a ajuda do Protocolo muda ao digitar, conforme o módulo", () => {
    render(<AcompanharProtocolo />);

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Acompanhe o seu protocolo");
    fireEvent.change(screen.getByLabelText("Protocolo"), { target: { value: "2026-0042" } });
    expect(screen.getByText("Protocolo da Ouvidoria.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Protocolo"), { target: { value: "NSP-2026-0233" } });
    expect(screen.getByText("Notificação ao Núcleo de Segurança do Paciente.")).toBeTruthy();
  });

  it("Como você registrou troca o campo: código no anônimo, e-mail ou telefone de quem se identificou", () => {
    const { container } = render(<AcompanharProtocolo />);

    expect(screen.getByLabelText("Código de acompanhamento")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Me identifiquei/ }));
    expect(screen.getByLabelText("E-mail ou telefone que você deixou")).toBeTruthy();
    expect(screen.queryByLabelText("Código de acompanhamento")).toBeNull();
    expect(pe(container)).toEqual(["Não tenho protocolo", "Consultar"]);
    expect(container.querySelector("[data-pe-do-passo] a")?.getAttribute("href")).toBe("/manifestacao");
  });

  it("o protocolo da Ouvidoria vai ao endpoint da Ouvidoria e mostra as etapas dela", async () => {
    const { container } = render(<AcompanharProtocolo />);

    await consultar(container, "2026-0042");

    expect(chamadas[0]).toEqual({
      url: "/api/ouvidoria/publico/acompanhamento",
      corpo: { protocolo: "2026-0042", codigo: "K7M2P" },
    });
    expect(container.querySelector("[data-modulo-do-protocolo]")?.textContent).toBe("Ouvidoria");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("2026-0042");
    const etapas = [...container.querySelectorAll("[data-etapas] li")];
    expect(etapas.map((e) => e.textContent)).toEqual(["Recebida", "Com a área", "Respondida", "Encerrada"]);
    expect(etapas.map((e) => e.getAttribute("aria-current"))).toEqual([null, "step", null, null]);
    expect(screen.getByText(/Última movimentação/)).toBeTruthy();
    expect(pe(container)[0]).toBe("Consultar outro protocolo");
  });

  it("o protocolo do Núcleo vai ao endpoint do Núcleo e mostra as etapas dele", async () => {
    const { container } = render(<AcompanharProtocolo />);

    await consultar(container, "NSP-2026-0233");

    expect(chamadas[0].url).toBe("/api/nsp/publico/acompanhamento");
    expect(container.querySelector("[data-modulo-do-protocolo]")?.textContent).toBe(
      "Notificação ao Núcleo de Segurança do Paciente",
    );
    expect([...container.querySelectorAll("[data-etapas] li")].map((e) => e.textContent)).toEqual([
      "Recebida",
      "Em análise",
      "Em ação",
      "Concluída",
    ]);
  });

  it("protocolo que não é de nenhum dos dois não chama o servidor e diz por quê", async () => {
    const { container } = render(<AcompanharProtocolo />);

    await consultar(container, "CND-2026-0012");

    expect(chamadas).toHaveLength(0);
    expect(screen.getByRole("alert").textContent).toContain("Não reconhecemos esse protocolo");
  });

  it("chega com o protocolo preenchido pelo link da tela final, e volta ao formulário em Consultar outro", async () => {
    window.history.replaceState(null, "", "/acompanhar?protocolo=NSP-2026-0233");
    const { container } = render(<AcompanharProtocolo />);
    await act(async () => {
      await Promise.resolve();
    });

    expect((screen.getByLabelText("Protocolo") as HTMLInputElement).value).toBe("NSP-2026-0233");
    fireEvent.change(screen.getByLabelText("Código de acompanhamento"), { target: { value: "M2X" } });
    await act(async () => {
      fireEvent.submit(container.querySelector("form")!);
    });
    fireEvent.click(screen.getByRole("button", { name: "Consultar outro protocolo" }));
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Acompanhe o seu protocolo");
  });
});
