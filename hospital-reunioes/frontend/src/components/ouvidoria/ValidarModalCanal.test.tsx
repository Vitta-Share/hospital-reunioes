/**
 * @vitest-environment jsdom
 */

/**
 * Encaminhar ao Canal de Conduta pelo mesmo botão (issue #2371, ADR 0125,
 * decisões 1, 4 e 7).
 *
 * Em "Validar e acionar", o ouvidor encaminha ao Canal ou, com a sugestão do
 * agente, decide Encaminhar ou Descartar com motivo. Com os dois destinos, a
 * janela COMPLETAR PARA ENCAMINHAR é uma só, e a pergunta de contato só
 * aparece quando o servidor diz que há identificação e contato. A régua é do
 * backend (`test_ouvidoria_encaminhar_ao_canal.py`).
 */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ValidarModal } from "./ValidarModal";

const PERGUNTA = "O manifestante aceita ser procurado pelo Comitê de Conduta para contar o que aconteceu?";
const FALTA_A_DATA = [
  { campo: "data", rotulo: "Data ou período", dica: 'Pode ser aproximado, como "noite de 12/11".' },
];

function caso(overrides: Record<string, unknown> = {}) {
  return {
    id: "uuid-21",
    protocolo: "2026-0021",
    tipo_manifestacao: "reclamacao" as const,
    categoria: "",
    setor: "Recepcao",
    sigilo_reforcado: false,
    gravidade: "medio",
    extrato_para_o_setor: "Apurar o atendimento do plantao noturno.",
    nsp_sugerido: false,
    nsp_decisao: null,
    conduta_sinalizada_em: null,
    ...overrides,
  };
}

const fetchMock = vi.fn();

function montar(
  manifestacao: Record<string, unknown>,
  conferencia: { faltando: unknown[]; pergunta_contato: boolean } = { faltando: [], pergunta_contato: false },
) {
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes("/dados-minimos")) return { ok: true, json: async () => conferencia } as Response;
    if (url.includes("/setores")) return { ok: true, json: async () => ["Recepcao"] } as Response;
    if (url.includes("/responsaveis")) return { ok: true, json: async () => ({ responsaveis: [] }) } as Response;
    return { ok: true, json: async () => ({}) } as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<ValidarModal manifestacao={manifestacao as never} token="t" onClose={vi.fn()} onAcionada={vi.fn()} />);
}

async function pronta() {
  await waitFor(() =>
    expect(screen.getByRole("combobox", { name: /Área responsável/ }).textContent).toBe("Recepcao"),
  );
}

function botaoDeValidar() {
  return screen.getByRole("button", { name: "Enviar à área" }) as HTMLButtonElement;
}

function encaminharNaJanela() {
  return screen.getByRole("button", { name: "Encaminhar" }) as HTMLButtonElement;
}

function corpoDaValidacao(): Record<string, unknown> {
  const chamada = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/validar"));
  expect(chamada, "a validação não foi chamada").toBeTruthy();
  return JSON.parse((chamada![1] as RequestInit).body as string);
}

function urlDaConferencia(): string {
  const chamada = fetchMock.mock.calls.find(([url]) => String(url).includes("/dados-minimos"));
  expect(chamada, "a conferência não foi chamada").toBeTruthy();
  return String(chamada![0]);
}

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("o Canal de Conduta na validação", () => {
  it("sem sugestão, o ouvidor encaminha ao Canal e a decisão viaja", async () => {
    montar(caso());
    await pronta();

    fireEvent.click(screen.getByLabelText("Encaminhar ao Canal de Conduta"));
    fireEvent.click(botaoDeValidar());

    await waitFor(() => expect(corpoDaValidacao().conduta_decisao).toBe("confirmado"));
    expect(urlDaConferencia()).toContain("destino=canal");
  });

  it("sem sugestão e sem escolha, nada vai ao Canal", async () => {
    montar(caso());
    await pronta();

    fireEvent.click(botaoDeValidar());

    await waitFor(() => expect(corpoDaValidacao()).not.toHaveProperty("conduta_decisao"));
  });

  it("com a sugestão, validar pede a decisão, e descartar pede o motivo", async () => {
    montar(caso({ conduta_sugerido: true }));
    await pronta();

    expect(botaoDeValidar().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Descartar o Canal"));
    expect(botaoDeValidar().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Motivo do descarte do Canal/), {
      target: { value: "Grosseria, fica na Ouvidoria." },
    });
    fireEvent.click(botaoDeValidar());

    await waitFor(() => expect(corpoDaValidacao().conduta_decisao).toBe("descartado"));
    expect(corpoDaValidacao().conduta_motivo).toBe("Grosseria, fica na Ouvidoria.");
  });

  it("o caso já encaminhado não pergunta do Canal", async () => {
    montar(caso({ conduta_sinalizada_em: "2026-12-01T12:00:00+00:00" }));
    await pronta();

    expect(screen.queryByLabelText("Encaminhar ao Canal de Conduta")).toBeNull();
  });
});

describe("a janela com os dois destinos", () => {
  it("NSP e Canal confere os dois destinos de uma vez e os campos vêm numa janela só", async () => {
    montar(caso({ nsp_sugerido: true }), { faltando: FALTA_A_DATA, pergunta_contato: false });
    await pronta();

    fireEvent.click(screen.getByLabelText("Confirmar envio ao NSP"));
    fireEvent.click(screen.getByLabelText("Encaminhar ao Canal de Conduta"));
    fireEvent.click(botaoDeValidar());

    await screen.findByRole("dialog", { name: "Completar para encaminhar" });
    expect(urlDaConferencia()).toContain("destino=nucleo&destino=canal");
    expect(screen.getAllByText("Data ou período")).toHaveLength(1);
    fireEvent.click(screen.getByLabelText("Não informado pelo manifestante: Data ou período"));
    fireEvent.change(screen.getByLabelText("Motivo: Data ou período"), { target: { value: "Não lembra." } });
    fireEvent.click(encaminharNaJanela());

    await waitFor(() => expect(corpoDaValidacao().nsp_decisao).toBe("confirmado"));
    expect(corpoDaValidacao().conduta_decisao).toBe("confirmado");
    expect(corpoDaValidacao().dados_minimos).toEqual({ completados: {}, nao_informados: { data: "Não lembra." } });
  });
});

describe("a pergunta de contato", () => {
  it("com identificação e contato, a janela pergunta, e o Sim viaja", async () => {
    montar(caso(), { faltando: [], pergunta_contato: true });
    await pronta();

    fireEvent.click(screen.getByLabelText("Encaminhar ao Canal de Conduta"));
    fireEvent.click(botaoDeValidar());

    expect(await screen.findByText(PERGUNTA)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Sim"));
    fireEvent.click(encaminharNaJanela());

    await waitFor(() => expect(corpoDaValidacao().conduta_aceite_contato).toBe(true));
  });

  it("no anônimo a pergunta não aparece e a validação sai direto, sem aceite", async () => {
    montar(caso({ anonimo: true }), { faltando: [], pergunta_contato: false });
    await pronta();

    fireEvent.click(screen.getByLabelText("Encaminhar ao Canal de Conduta"));
    fireEvent.click(botaoDeValidar());

    await waitFor(() => expect(corpoDaValidacao().conduta_aceite_contato).toBe(false));
    expect(screen.queryByText(PERGUNTA)).toBeNull();
  });
});
