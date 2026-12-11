/**
 * @vitest-environment jsdom
 */

/**
 * O ok da notificação externa (issue #2533): a tela manda o número do sistema
 * de destino e mostra o ok registrado, ou a recusa do servidor como veio.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OkDaNotificacaoExterna } from "./OkDaNotificacaoExterna";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

const ENCAMINHAMENTO = {
  id: "e1",
  protocolo: "NSP-2026-0001",
  rotulo: "Farmácia",
  sistema: "VigiMed",
  setor: "Farmácia Hospitalar",
  status: "enviado",
  numero: null,
  prazo_em: "2026-12-21T20:00:00+00:00",
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function servidor(respostaDoOk: { ok: boolean; status: number; corpo: unknown }) {
  const chamadas: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, init });
      if (init?.method === "POST") {
        return { ok: respostaDoOk.ok, status: respostaDoOk.status, json: async () => respostaDoOk.corpo } as Response;
      }
      return { ok: true, status: 200, json: async () => ENCAMINHAMENTO } as Response;
    })
  );
  return chamadas;
}

describe("o ok da notificação externa", () => {
  it("manda o número do VigiMed e mostra o ok registrado", async () => {
    const chamadas = servidor({ ok: true, status: 200, corpo: { ...ENCAMINHAMENTO, status: "ok", numero: "VM-1" } });
    render(<OkDaNotificacaoExterna id="e1" />);

    fireEvent.change(await screen.findByLabelText("Número da notificação no VigiMed"), {
      target: { value: "VM-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Dar o ok" }));

    expect(await screen.findByText("Ok registrado com o número VM-1.")).toBeTruthy();
    const ok = chamadas.find((c) => c.init?.method === "POST");
    expect(ok?.url).toBe("/api/nsp/notificacao-externa/e1/ok");
    expect(JSON.parse(String(ok?.init?.body))).toEqual({ numero: "VM-1" });
  });

  it("mostra a recusa do servidor", async () => {
    servidor({ ok: false, status: 403, corpo: { detail: "Só quem responde pelo setor dá o ok." } });
    render(<OkDaNotificacaoExterna id="e1" />);

    fireEvent.change(await screen.findByLabelText("Número da notificação no VigiMed"), {
      target: { value: "VM-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Dar o ok" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Só quem responde pelo setor dá o ok.");
  });
});
