/**
 * @vitest-environment jsdom
 */

/**
 * O Encaminhar ao Canal de Conduta no Dossiê (issue #1849, ADR 0097 decisão
 * 14; issue #2371, ADR 0125).
 *
 * O botão fica no Dossiê, que só quem tem o Perfil da Ouvidoria abre. Ele pede
 * uma confirmação antes, confere os Dados mínimos do Canal e, faltando dado
 * ou com a pergunta de contato, abre a janela COMPLETAR PARA ENCAMINHAR.
 * Depois de encaminhado, o bloco mostra o selo e o botão some. A régua é do
 * backend; aqui se prova o que a tela mostra e o que o botão manda.
 */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BlocoDoCanalDeConduta } from "./BlocoDoCanalDeConduta";

const fetchMock = vi.fn();

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

const PERGUNTA = "O manifestante aceita ser procurado pelo Comitê de Conduta para contar o que aconteceu?";

function conferencia(faltando: unknown[] = [], pergunta_contato = false) {
  return { ok: true, json: async () => ({ faltando, pergunta_contato }) };
}

function envio(): Record<string, unknown> {
  const chamada = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/canal-de-conduta"));
  expect(chamada, "o encaminhamento não foi chamado").toBeTruthy();
  return JSON.parse((chamada![1] as RequestInit).body as string);
}

function montar(caso: Record<string, unknown>, onSinalizado = vi.fn()) {
  vi.stubGlobal("fetch", fetchMock);
  render(
    <BlocoDoCanalDeConduta
      caso={{ id: "uuid-31", conduta_sinalizada_em: null, ...caso } as never}
      token="t"
      onSinalizado={onSinalizado}
    />,
  );
  return onSinalizado;
}

describe("o Encaminhar ao Canal de Conduta no Dossiê", () => {
  it("o botão aparece no caso que ainda não foi encaminhado", () => {
    montar({});

    expect(screen.getByRole("button", { name: "Encaminhar ao Canal de Conduta" })).toBeTruthy();
  });

  it("com tudo preenchido, confirmar chama a rota da manifestação e avisa o Dossiê", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/dados-minimos") ? conferencia() : { ok: true, json: async () => ({}) },
    );
    const onSinalizado = montar({});

    fireEvent.click(screen.getByRole("button", { name: "Encaminhar ao Canal de Conduta" }));
    expect(screen.getByText(/só vão se a pessoa aceitar ser\s+procurada/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar encaminhamento" }));

    await waitFor(() => expect(onSinalizado).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/ouvidoria/manifestacoes/uuid-31/canal-de-conduta",
      expect.objectContaining({ method: "POST" }),
    );
    expect(String(fetchMock.mock.calls[0][0])).toContain("destino=canal");
    expect(envio()).toEqual({ aceite_contato: false });
  });

  it("faltando o profissional, a janela abre e o que o ouvidor escreveu viaja", async () => {
    const profissional = { campo: "profissional", rotulo: "Profissional citado", dica: "Nome, função, descrição ou setor e turno." };
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/dados-minimos") ? conferencia([profissional]) : { ok: true, json: async () => ({}) },
    );
    const onSinalizado = montar({});

    fireEvent.click(screen.getByRole("button", { name: "Encaminhar ao Canal de Conduta" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar encaminhamento" }));
    fireEvent.change(await screen.findByLabelText("Profissional citado"), {
      target: { value: "Técnica de enfermagem" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Encaminhar" }));

    await waitFor(() => expect(onSinalizado).toHaveBeenCalled());
    expect(envio()).toEqual({
      dados_minimos: { completados: { profissional: "Técnica de enfermagem" }, nao_informados: {} },
      aceite_contato: false,
    });
  });

  it("com identificação e contato, a janela pergunta, e o Sim viaja", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/dados-minimos") ? conferencia([], true) : { ok: true, json: async () => ({}) },
    );
    montar({});

    fireEvent.click(screen.getByRole("button", { name: "Encaminhar ao Canal de Conduta" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar encaminhamento" }));
    expect(await screen.findByText(PERGUNTA)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Sim"));
    fireEvent.click(screen.getByRole("button", { name: "Encaminhar" }));

    await waitFor(() => expect(envio().aceite_contato).toBe(true));
  });

  it("o caso já encaminhado mostra o selo e não mostra o botão", () => {
    montar({ conduta_sinalizada_em: "2026-11-20T14:00:00+00:00" });

    expect(screen.getByTestId("sinalizado-ao-canal").textContent).toContain("Encaminhado ao Canal de Conduta");
    expect(screen.queryByRole("button", { name: "Encaminhar ao Canal de Conduta" })).toBeNull();
  });

  it("a recusa do servidor aparece na tela", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/dados-minimos")
        ? conferencia()
        : { ok: false, json: async () => ({ detail: "Este caso já foi encaminhado ao Canal de Conduta." }) },
    );
    const onSinalizado = montar({});

    fireEvent.click(screen.getByRole("button", { name: "Encaminhar ao Canal de Conduta" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar encaminhamento" }));

    expect((await screen.findByRole("alert")).textContent).toContain("já foi encaminhado");
    expect(onSinalizado).not.toHaveBeenCalled();
  });
});
