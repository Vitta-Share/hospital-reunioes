/**
 * @vitest-environment jsdom
 */

/**
 * A tela da investigação (issue #2537): o roteiro do agente aparece, ou o
 * aviso de que não há; o retorno grava o rascunho e conclui; as seções 5 a 10
 * só aparecem quando exigidas; e quem colabora não vê o Concluir.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InvestigacaoDoCaso, type Investigacao } from "./InvestigacaoDoCaso";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "token-de-teste" } },
      }),
    },
  }),
}));

const ROTEIRO = {
  o_que_apurar: ["Se a grade do leito estava levantada."],
  o_que_reunir: ["A escala do plantão da noite."],
  cronologia: ["22h: o paciente pede ajuda (a confirmar)."],
  fatores_a_investigar: ["Tarefa: a avaliação do risco de queda."],
};

function investigacao(campos: Partial<Investigacao> = {}): Investigacao {
  return {
    protocolo: "NSP-2026-0042",
    relato: "Paciente escorregou no banheiro.",
    setor: "UTI Adulto",
    data_ocorrencia: "2026-12-01",
    papel: "investigador",
    pode_concluir: true,
    faixa_da_designacao: "C",
    paciente: { nome: "Paciente Fictício", leito: "Leito 9", atendimento: null, envolveu: true },
    roteiro: ROTEIRO,
    perguntas_de_esclarecimento: ["A grade do leito estava levantada?"],
    retorno: {},
    notivisa: { tipo: "Queda do paciente", sublista: { "Tipo de queda": "Escorregar" }, destino: "notivisa" },
    exige_secoes_completas: false,
    concluida_em: null,
    opcoes: {
      tipos: [
        {
          nome: "Queda do paciente",
          sublista: [{ pergunta: "Tipo de queda", opcoes: ["Desmaio", "Escorregar"], multipla: false }],
        },
      ],
      blocos: {
        "Queda do paciente": [
          { pergunta: "Escala de risco de queda usada", opcoes: ["Morse", "Outra escala"], quando: null },
        ],
      },
      secoes: [
        {
          numero: 6,
          titulo: "Consequências Organizacionais",
          campos: [{ rotulo: "Consequências Organizacionais", grupo: null, opcoes: ["Reclamação formal"] }],
        },
      ],
    },
    ...campos,
  };
}

let corpo: unknown;
const chamadas: { url: string; method: string; body: unknown }[] = [];

beforeEach(() => {
  chamadas.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({
        url,
        method: init?.method ?? "GET",
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return { ok: true, status: 200, json: async () => corpo } as Response;
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a investigação guiada", () => {
  it("mostra o roteiro do agente e as perguntas de esclarecimento da triagem", async () => {
    corpo = investigacao();
    render(<InvestigacaoDoCaso id="caso-1" />);

    expect(await screen.findByText("Se a grade do leito estava levantada.")).toBeTruthy();
    expect(screen.getByText("Primeira cronologia")).toBeTruthy();
    expect(screen.getByText("A grade do leito estava levantada?")).toBeTruthy();
  });

  it("sem roteiro, a tela abre e avisa", async () => {
    corpo = investigacao({ roteiro: null });
    render(<InvestigacaoDoCaso id="caso-1" />);

    expect(await screen.findByText(/O roteiro do agente não está disponível/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Concluir a investigação" })).toBeTruthy();
  });

  it("concluir manda o retorno com o tipo da triagem já confirmado e o que foi preenchido", async () => {
    corpo = investigacao();
    render(<InvestigacaoDoCaso id="caso-1" />);
    await screen.findByText("Se a grade do leito estava levantada.");

    fireEvent.change(screen.getByLabelText("Ação imediata"), { target: { value: "Grade levantada." } });
    corpo = { concluida_em: "2026-12-09T20:00:00+00:00", volta_a_ficha: false };
    fireEvent.click(screen.getByRole("button", { name: "Concluir a investigação" }));

    expect(await screen.findByText("Investigação concluída.")).toBeTruthy();
    const envio = chamadas.at(-1);
    expect(envio?.url).toBe("/api/nsp/investigacoes/caso-1/conclusao");
    expect(envio?.method).toBe("POST");
    expect(envio?.body).toMatchObject({
      retorno: {
        tipo: "Queda do paciente",
        sublista: { "Tipo de queda": "Escorregar" },
        acao_imediata: "Grade levantada.",
      },
    });
  });

  it("as seções 5 a 10 só aparecem quando o caso as exige", async () => {
    corpo = investigacao();
    render(<InvestigacaoDoCaso id="caso-1" />);
    await screen.findByText("Se a grade do leito estava levantada.");
    expect(screen.queryByRole("region", { name: "6. Consequências Organizacionais" })).toBeNull();
    cleanup();

    corpo = investigacao({ exige_secoes_completas: true });
    render(<InvestigacaoDoCaso id="caso-1" />);
    await screen.findByRole("region", { name: "6. Consequências Organizacionais" });
    fireEvent.click(screen.getByRole("checkbox", { name: "Reclamação formal" }));
    corpo = { retorno: {} };
    fireEvent.click(screen.getByRole("button", { name: "Gravar rascunho" }));

    expect(await screen.findByText("Rascunho gravado.")).toBeTruthy();
    expect(chamadas.at(-1)).toMatchObject({
      url: "/api/nsp/investigacoes/caso-1/retorno",
      method: "PUT",
      body: { retorno: { secoes: { "6": { "Consequências Organizacionais": ["Reclamação formal"] } } } },
    });
  });

  it("quem colabora grava o rascunho e não vê o Concluir", async () => {
    corpo = investigacao({ papel: "colaborador", pode_concluir: false });
    render(<InvestigacaoDoCaso id="caso-1" />);

    expect(await screen.findByText(/Você colabora nesta investigação/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gravar rascunho" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Concluir a investigação" })).toBeNull();
  });

  it("o erro da conclusão diz o que falta", async () => {
    corpo = investigacao();
    render(<InvestigacaoDoCaso id="caso-1" />);
    await screen.findByText("Se a grade do leito estava levantada.");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 422,
        json: async () => ({ detail: "Complete antes de concluir: os fatores contribuintes." }),
      })),
    );

    fireEvent.click(screen.getByRole("button", { name: "Concluir a investigação" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Complete antes de concluir: os fatores contribuintes.",
    );
  });
});

describe("a revisão do agente ao concluir (issue #2538)", () => {
  const MOTIVO = "A ação imediata é dirigida a uma pessoa: troque por uma barreira do sistema.";

  it("insuficiente mostra os motivos e as opções corrigir ou concluir assim mesmo", async () => {
    corpo = investigacao();
    render(<InvestigacaoDoCaso id="caso-1" />);
    await screen.findByText("Se a grade do leito estava levantada.");

    corpo = { concluida: false, revisao: { veredito: "insuficiente", motivos: [MOTIVO] } };
    fireEvent.click(screen.getByRole("button", { name: "Concluir a investigação" }));

    const aviso = await screen.findByRole("region", { name: "Revisão do agente" });
    expect(aviso.textContent).toContain(MOTIVO);
    expect(aviso.textContent).toContain("Quer corrigir antes de concluir?");
    expect(screen.queryByText("Investigação concluída.")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Corrigir" }));
    expect(screen.queryByRole("region", { name: "Revisão do agente" })).toBeNull();
    expect(screen.getByLabelText("Ação imediata")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Concluir a investigação" }));
    await screen.findByRole("region", { name: "Revisão do agente" });
    corpo = { concluida: true, revisao: { veredito: "insuficiente", motivos: [MOTIVO] } };
    fireEvent.click(screen.getByRole("button", { name: "Concluir assim mesmo" }));

    expect(await screen.findByText("Investigação concluída.")).toBeTruthy();
    expect(chamadas.at(-1)).toMatchObject({
      url: "/api/nsp/investigacoes/caso-1/conclusao",
      method: "POST",
      body: { concluir_assim_mesmo: true },
    });
  });

  it("a investigação devolvida mostra o motivo da Presidência", async () => {
    corpo = investigacao({ devolucao: { em: "2026-12-10T12:00:00+00:00", motivo: "Falta a cronologia." } });
    render(<InvestigacaoDoCaso id="caso-1" />);

    expect(await screen.findByText(/Falta a cronologia\./)).toBeTruthy();
    expect(screen.getByText(/A Presidência devolveu esta investigação/)).toBeTruthy();
  });
});
