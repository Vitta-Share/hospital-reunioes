/**
 * @vitest-environment jsdom
 */

/**
 * O caso do Núcleo aberto (issue #1997). É a tela que o e-mail de ciência da
 * Ouvidoria abre, com login: abrir já é o Recebido, e quem decide isso é o
 * servidor. O que se trava aqui é o que a tela mostra do caso.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CasoDoNucleo } from "./CasoDoNucleo";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

const DA_OUVIDORIA = {
  id: "n7",
  protocolo: "NSP-2026-0007",
  estado: "recebida",
  origem: "ouvidoria",
  relato: "Minha mãe caiu da cama na madrugada e ninguém veio ajudar.",
  justificativa_tecnica: "Queda do leito, internação, madrugada. Dano relatado: escoriação.",
  leito_ou_atendimento: null,
  setor_id: "setor-1",
  setor: "Clínica Médica",
  data_ocorrencia: "2026-11-18",
  turno: "noite",
  hora_aproximada: null,
  chegou_ao_paciente: null,
  grave_ou_morte: null,
  percebido_ou_reclamacao: null,
  criado_em: "2026-11-20T10:00:00+00:00",
  ouvidoria: { estado: "Em análise" },
};

let resposta: { ok: boolean; status: number; corpo: unknown };
const fetchMock = vi.fn(
  async () => ({ ok: resposta.ok, status: resposta.status, json: async () => resposta.corpo }) as Response
);

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  fetchMock.mockClear();
  vi.unstubAllGlobals();
});

describe("o caso do Núcleo", () => {
  it("abre o caso pelo id e mostra o relato e o que a Ouvidoria apurou", async () => {
    resposta = { ok: true, status: 200, corpo: DA_OUVIDORIA };
    render(<CasoDoNucleo id="n7" />);

    expect(await screen.findByRole("heading", { name: "NSP-2026-0007" })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/nsp/notificacoes/n7", expect.anything());
    expect(screen.getByText(DA_OUVIDORIA.relato)).toBeTruthy();
    expect(screen.getByText(DA_OUVIDORIA.justificativa_tecnica)).toBeTruthy();
    expect(screen.getByText("Recebida")).toBeTruthy();
  });

  it("o caso que veio da Ouvidoria mostra o selo com o estado da manifestação", async () => {
    resposta = { ok: true, status: 200, corpo: DA_OUVIDORIA };
    render(<CasoDoNucleo id="n7" />);

    expect((await screen.findByTestId("selo-veio-da-ouvidoria")).textContent).toBe("Veio da Ouvidoria: Em análise");
  });

  it("o caso de outra origem não tem o selo nem o bloco da Ouvidoria", async () => {
    resposta = {
      ok: true,
      status: 200,
      corpo: { ...DA_OUVIDORIA, origem: "qr", ouvidoria: undefined, justificativa_tecnica: null },
    };
    render(<CasoDoNucleo id="n7" />);

    await screen.findByRole("heading", { name: "NSP-2026-0007" });
    expect(screen.queryByTestId("selo-veio-da-ouvidoria")).toBeNull();
    expect(screen.queryByText("O que a Ouvidoria apurou")).toBeNull();
  });

  it("quem pode ver o paciente vê nome, leito e atendimento (issue #2527)", async () => {
    resposta = {
      ok: true,
      status: 200,
      corpo: {
        ...DA_OUVIDORIA,
        paciente: { envolveu: true, nome: "Paciente Fictício", leito: "Leito 99", atendimento: null },
      },
    };
    render(<CasoDoNucleo id="n7" />);

    const bloco = await screen.findByTestId("paciente-da-notificacao");
    expect(bloco.textContent).toContain("Paciente Fictício");
    expect(bloco.textContent).toContain("Leito 99");
    expect(bloco.textContent).not.toContain("Atendimento");
  });

  it("a notificação que não envolveu paciente diz isso no bloco do paciente", async () => {
    resposta = {
      ok: true,
      status: 200,
      corpo: { ...DA_OUVIDORIA, paciente: { envolveu: false, nome: null, leito: null, atendimento: null } },
    };
    render(<CasoDoNucleo id="n7" />);

    expect((await screen.findByTestId("paciente-da-notificacao")).textContent).toContain(
      "Não envolveu paciente"
    );
  });

  it("sem o paciente na resposta, a tela não tem o bloco do paciente", async () => {
    resposta = { ok: true, status: 200, corpo: DA_OUVIDORIA };
    render(<CasoDoNucleo id="n7" />);

    await screen.findByRole("heading", { name: "NSP-2026-0007" });
    expect(screen.queryByTestId("paciente-da-notificacao")).toBeNull();
  });

  it("marca o dado mínimo que falta, com ausente ou não informado", async () => {
    resposta = {
      ok: true,
      status: 200,
      corpo: {
        ...DA_OUVIDORIA,
        dados_minimos: {
          faltam: [
            { campo: "paciente", rotulo: "Paciente", estado: "ausente" },
            { campo: "plantao", rotulo: "Plantão", estado: "nao_informado" },
          ],
        },
      },
    };
    render(<CasoDoNucleo id="n7" />);

    const itens = (await screen.findByTestId("dados-minimos-que-faltam")).querySelectorAll("li");
    expect(Array.from(itens, (item) => item.textContent)).toEqual([
      "Paciente: ausente",
      "Plantão: não informado por quem enviou",
    ]);
  });

  it("sem nada faltando, a tela não mostra a lista de dados mínimos", async () => {
    resposta = { ok: true, status: 200, corpo: { ...DA_OUVIDORIA, dados_minimos: { faltam: [] } } };
    render(<CasoDoNucleo id="n7" />);

    await screen.findByRole("heading", { name: "NSP-2026-0007" });
    expect(screen.queryByTestId("dados-minimos-que-faltam")).toBeNull();
  });

  it("a recusa do servidor aparece na tela", async () => {
    resposta = { ok: false, status: 404, corpo: { detail: "Caso não encontrado." } };
    render(<CasoDoNucleo id="n7" />);

    expect((await screen.findByRole("alert")).textContent).toContain("Caso não encontrado.");
  });
});

describe("o caso que a Ouvidoria encaminhou com Dados mínimos (issue #2369)", () => {
  const ENCAMINHADO = {
    ...DA_OUVIDORIA,
    paciente: { envolveu: true, nome: "Ana Maria Souza", nascimento: "1948-03-02", leito: null, atendimento: null },
    dados_da_ouvidoria: {
      completados: { fato: "Trocaram a medicação sem avisar o médico." },
      nao_informados: [{ campo: "data", rotulo: "Data ou período", motivo: "O manifestante não lembra o dia." }],
    },
  };

  it("mostra o paciente com a data de nascimento", async () => {
    resposta = { ok: true, status: 200, corpo: ENCAMINHADO };
    render(<CasoDoNucleo id="n7" />);

    const paciente = await screen.findByTestId("paciente-da-notificacao");
    expect(paciente.textContent).toContain("Ana Maria Souza");
    expect(paciente.textContent).toContain("Nascimento");
    expect(paciente.textContent).toContain("02/03/1948");
  });

  it("mostra o que ficou não informado pelo manifestante, com o motivo, e o que o ouvidor completou", async () => {
    resposta = { ok: true, status: 200, corpo: ENCAMINHADO };
    render(<CasoDoNucleo id="n7" />);

    const bloco = await screen.findByTestId("dados-da-ouvidoria");
    expect(bloco.textContent).toContain("Data ou período: O manifestante não lembra o dia.");
    expect(bloco.textContent).toContain("Trocaram a medicação sem avisar o médico.");
  });

  it("o caso de antes da entrega, sem nada da Ouvidoria, não mostra o bloco", async () => {
    resposta = {
      ok: true,
      status: 200,
      corpo: { ...DA_OUVIDORIA, dados_da_ouvidoria: { completados: {}, nao_informados: [] } },
    };
    render(<CasoDoNucleo id="n7" />);

    await screen.findByRole("heading", { name: "NSP-2026-0007" });
    expect(screen.queryByTestId("dados-da-ouvidoria")).toBeNull();
  });
});

/** A linha do setor, da data e do plantão, que a tela monta em pedaços. */
const linhaDoQuando = (texto: string) => (_: string, el: Element | null) =>
  el?.tagName === "P" && el.textContent === texto;

describe("o caso que a Ouvidoria envia sem data e de madrugada (issue #2531)", () => {
  it("mostra o plantão da madrugada", async () => {
    resposta = { ok: true, status: 200, corpo: { ...DA_OUVIDORIA, turno: "madrugada" } };
    render(<CasoDoNucleo id="n7" />);

    expect(await screen.findByText(linhaDoQuando("Clínica Médica, 18/11/2026, madrugada."))).toBeTruthy();
  });

  it("sem o dia, mostra a data que o ouvidor escreveu na janela", async () => {
    resposta = {
      ok: true,
      status: 200,
      corpo: {
        ...DA_OUVIDORIA,
        data_ocorrencia: null,
        dados_da_ouvidoria: { completados: { data: "noite de 12/11" }, nao_informados: [] },
      },
    };
    render(<CasoDoNucleo id="n7" />);

    expect(await screen.findByText(linhaDoQuando("Clínica Médica, noite de 12/11, noite."))).toBeTruthy();
  });

  it("sem a data do ocorrido, diz que a data não foi informada", async () => {
    resposta = {
      ok: true,
      status: 200,
      corpo: {
        ...DA_OUVIDORIA,
        data_ocorrencia: null,
        dados_minimos: { faltam: [{ campo: "data", rotulo: "Data", estado: "nao_informado" }] },
      },
    };
    render(<CasoDoNucleo id="n7" />);

    expect(await screen.findByText(linhaDoQuando("Clínica Médica, data não informada, noite."))).toBeTruthy();
  });
});

describe("o caso aberto no visual novo (issue #2409)", () => {
  const COM_ANEXOS = {
    ...DA_OUVIDORIA,
    origem: "qr",
    ouvidoria: undefined,
    justificativa_tecnica: null,
    grave_ou_morte: true,
    anexos: [
      { id: "a1", content_type: "image/jpeg", tamanho_bytes: 2048 },
      { id: "a2", content_type: "application/pdf", tamanho_bytes: 4096 },
    ],
  };

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("com a chave ligada, os anexos que saíram da lista ficam na tela do caso", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    resposta = { ok: true, status: 200, corpo: COM_ANEXOS };
    render(<CasoDoNucleo id="n7" />);

    const anexos = await screen.findByRole("list", { name: "Anexos" });
    expect(anexos.querySelectorAll("li")).toHaveLength(2);
    // O cartão do caso (issue #2408): "Recebida" é a primeira etapa.
    expect(screen.getAllByText("Recebida").length).toBeGreaterThan(0);
    expect(screen.getByText("Grave ou houve morte")).toBeTruthy();
  });

  it("com a chave ligada, a origem da Ouvidoria e o tipo de cada prazo são etiquetas do design system", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    resposta = {
      ok: true,
      status: 200,
      corpo: {
        ...DA_OUVIDORIA,
        prazos: [
          { marco: "notificacao_externa", rotulo: "Notificar à vigilância", tipo: "legal", vence_em: "2026-11-21T10:00:00+00:00" },
          { marco: "analise", rotulo: "Concluir a análise", tipo: "interno", vence_em: "2026-11-30T10:00:00+00:00" },
        ],
      },
    };
    render(<CasoDoNucleo id="n7" />);

    const selo = await screen.findByTestId("selo-veio-da-ouvidoria");
    expect(selo.querySelector("[data-tom]")?.getAttribute("data-tom")).toBe("informacao");
    // No cartão Prazos do caso (issue #2408), o tipo vem escrito como na referência.
    expect(screen.getByText("Prazo legal")).toBeTruthy();
    expect(screen.getByText("Prazo interno")).toBeTruthy();
    expect(document.querySelector(".rounded-full")).toBeNull();
  });

  it("com a chave desligada, o caso fica como era, sem os anexos", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "");
    resposta = { ok: true, status: 200, corpo: COM_ANEXOS };
    render(<CasoDoNucleo id="n7" />);

    await screen.findByRole("heading", { name: "NSP-2026-0007" });
    expect(screen.queryByRole("list", { name: "Anexos" })).toBeNull();
  });
});
