/**
 * @vitest-environment jsdom
 */

/**
 * A fila da Ouvidoria e o caminho para o caso (issue #476, PRD #468).
 *
 * O detalhe da manifestação era um modal sobre esta lista: sem URL, sem
 * voltar do navegador e sem link para o email de cobrança apontar. Esta suíte
 * trava o que mudou aqui, que é a saída da lista: um link de verdade para o
 * endereço do caso.
 *
 * Um `<a href>` é justamente o que um teste pega e um humano olhando a tela
 * não distingue de um botão. Sem este arquivo, alguém trocaria o link de volta
 * por um `onClick` e a suíte seguiria verde.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import OuvidoriaPage from "./page";

const sessao = vi.hoisted(() => ({
  perfilOuvidoria: null as string | null,
  papelOuvidoria: undefined as string | undefined,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: {
      id: "p1",
      nome_completo: "Marta Ouvidora",
      email: "marta@hsm",
      perfil_ouvidoria: sessao.perfilOuvidoria,
      papel_ouvidoria: sessao.papelOuvidoria,
    },
    loading: false,
  }),
}));

const INDICE = {
  protocolos: [
    {
      id: "uuid-7",
      numero: 7,
      protocolo: "2026-0007",
      data_abertura: "2026-08-14",
      prazo_resposta: "2026-08-21",
      status: "em_classificacao",
      tipo_manifestacao: null,
      sigilo_reforcado: false,
      categoria: "A classificar",
      setor: "A definir",
      resumo: "Paciente relata espera acima de duas horas na recepção.",
      conversa_id: "",
      gravidade: null,
      prazo_area_em: null,
      prazo_estourado: false,
      rotulo_prazo: "",
      minutos_uteis_restantes: null,
    },
  ],
};

function montar() {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => INDICE }) as Response));
  render(<OuvidoriaPage />);
}

describe("a fila da Ouvidoria leva ao caso por endereço (issue #476)", () => {
  beforeEach(() => {
    sessao.perfilOuvidoria = "ouvidor";
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("abrir a manifestação é navegar para a página do caso, pelo protocolo", async () => {
    montar();

    // Desde a issue #495 o caso em classificação tem VALIDAR E ACIONAR como
    // ação primária, e abrir o Dossiê passou para o menu da linha. O que esta
    // suíte protege segue igual: a saída é um `<a href>` de verdade.
    fireEvent.click(await screen.findByRole("button", { name: /Mais ações/ }));

    const abrir = await screen.findByRole("link", { name: /Abrir manifestação/ });
    expect(abrir.getAttribute("href")).toBe("/ouvidoria/m/2026-0007");
  });

  it("quem está fora da Ouvidoria vê a linha do índice, mas não o caminho do caso", async () => {
    sessao.perfilOuvidoria = null;
    montar();

    // A linha aparece: o índice é da equipe de Reuniões inteira (ADR 0034).
    expect(await screen.findByText("2026-0007")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Abrir manifestação/ })).toBeNull();
  });
});

describe("a fila vazia diz por que está vazia (issue #1629, regra T7)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("sem manifestação, diz por onde elas chegam e o que esperar", async () => {
    sessao.perfilOuvidoria = "ouvidor";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ protocolos: [] }) }) as Response)
    );
    render(<OuvidoriaPage />);

    expect(await screen.findByText("Nenhuma manifestação registrada")).toBeTruthy();
    // O QR e o formulário público vieram depois do texto antigo, que só citava
    // a Ana e o registro da Ouvidoria.
    expect(
      screen.getByText(
        "As manifestações chegam pelo QR, pelo formulário do site, pela Ana e pelo registro da Ouvidoria. A primeira aparece aqui assim que chegar."
      )
    ).toBeTruthy();
  });
});

describe("a fila vazia do responsável do setor (issue #1884, ADR 0099)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    sessao.papelOuvidoria = undefined;
  });

  it("sem caso acionado, diz que não há caso para o setor dele", async () => {
    sessao.perfilOuvidoria = null;
    sessao.papelOuvidoria = "responsavel";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ protocolos: [] }) }) as Response)
    );
    render(<OuvidoriaPage />);

    expect(await screen.findByText("Nenhum caso para o seu setor")).toBeTruthy();
    expect(screen.queryByText("Nenhuma manifestação registrada")).toBeNull();
  });
});

describe("a fila tem a legenda das cores e dos estados (issue #1629, regra T8)", () => {
  beforeEach(() => {
    sessao.perfilOuvidoria = "ouvidor";
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("o botão Legenda abre o que cada estado quer dizer", async () => {
    montar();
    await screen.findByText("2026-0007");

    fireEvent.click(screen.getByRole("button", { name: "Legenda" }));
    expect(screen.getByRole("region", { name: "Legenda das cores e dos estados" })).toBeTruthy();
  });
});

describe("a lista do responsável do setor (issue #1886, ADR 0099)", () => {
  function linha(id: string, status: string, prazo: string | null, podeResponder: boolean) {
    return {
      ...INDICE.protocolos[0],
      id,
      protocolo: `2026-00${id}`,
      status,
      setor: "Recepção",
      categoria: "Atendimento",
      gravidade: "medio",
      prazo_area_em: prazo,
      pode_responder: podeResponder,
    };
  }

  const DO_SETOR = {
    protocolos: [
      linha("10", "respondido", "2026-08-28T20:00:00+00:00", false),
      linha("11", "aguardando_area", "2026-09-02T20:00:00+00:00", true),
      linha("12", "aguardando_area", "2026-08-31T20:00:00+00:00", true),
      linha("13", "encerrado", "2026-08-20T20:00:00+00:00", false),
    ],
  };

  beforeEach(() => {
    sessao.perfilOuvidoria = null;
    sessao.papelOuvidoria = "responsavel";
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => DO_SETOR }) as Response));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    sessao.papelOuvidoria = undefined;
  });

  it("mostra A responder em cima, pelo prazo, e Respondidos pelo setor embaixo", async () => {
    render(<OuvidoriaPage />);

    const aResponder = await screen.findByRole("region", { name: "A responder" });
    const respondidos = screen.getByRole("region", { name: "Respondidos pelo setor" });
    expect(aResponder.compareDocumentPosition(respondidos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const protocolos = (regiao: HTMLElement) =>
      (regiao.textContent ?? "").match(/2026-00\d\d/g) ?? [];
    expect(protocolos(aResponder)).toEqual(["2026-0012", "2026-0011"]);
    expect(protocolos(respondidos)).toEqual(["2026-0010", "2026-0013"]);
  });

  it("o RESPONDER só aparece em A responder e abre a Tela do responsável no app", async () => {
    render(<OuvidoriaPage />);

    const aResponder = await screen.findByRole("region", { name: "A responder" });
    const respondidos = screen.getByRole("region", { name: "Respondidos pelo setor" });
    const botoes = screen.getAllByRole("link", { name: /^responder/i });
    expect(botoes.map((b) => b.getAttribute("href"))).toEqual([
      "/ouvidoria/responder/12",
      "/ouvidoria/responder/11",
    ]);
    expect(botoes.every((b) => aResponder.contains(b))).toBe(true);
    expect(respondidos.querySelector("a[href^='/ouvidoria/responder/']")).toBeNull();
  });
});

describe("o histórico do setor abre só para leitura (issue #2366, ADR 0099)", () => {
  function linha(id: string, status: string, podeResponder: boolean, abreTela: boolean) {
    return {
      ...INDICE.protocolos[0],
      id,
      protocolo: `2026-00${id}`,
      status,
      setor: "Recepção",
      categoria: "Atendimento",
      gravidade: "medio",
      prazo_area_em: "2026-08-28T20:00:00+00:00",
      pode_responder: podeResponder,
      abre_tela_do_responsavel: abreTela,
    };
  }

  function servir(protocolos: unknown[]) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ protocolos }) }) as Response)
    );
  }

  beforeEach(() => {
    sessao.perfilOuvidoria = null;
    sessao.papelOuvidoria = "responsavel";
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    sessao.papelOuvidoria = undefined;
    sessao.perfilOuvidoria = null;
  });

  it("o caso aguardando o manifestante, respondido ou encerrado abre a Tela do responsável", async () => {
    servir([
      linha("20", "aguardando_manifestante", false, true),
      linha("21", "respondido", false, true),
      linha("22", "encerrado", false, true),
    ]);
    render(<OuvidoriaPage />);
    await screen.findByText("2026-0022");

    const links = screen.getAllByRole("link", { name: /ver caso/i });
    expect(links.map((l) => l.getAttribute("href")).sort()).toEqual([
      "/ouvidoria/responder/20",
      "/ouvidoria/responder/21",
      "/ouvidoria/responder/22",
    ]);
  });

  it("o caso que aguarda a área segue só com o Responder", async () => {
    servir([linha("23", "aguardando_area", true, true)]);
    render(<OuvidoriaPage />);
    await screen.findByText("2026-0023");

    const responder = screen.getByRole("link", { name: /^responder/i });
    expect(responder.getAttribute("href")).toBe("/ouvidoria/responder/23");
    expect(screen.queryByRole("link", { name: /ver caso/i })).toBeNull();
  });

  it("quem não é responsável do setor não ganha o caminho da Tela", async () => {
    sessao.papelOuvidoria = "indice_geral";
    servir([linha("24", "respondido", false, false)]);
    render(<OuvidoriaPage />);
    await screen.findByText("2026-0024");

    expect(document.querySelector("a[href^='/ouvidoria/responder/']")).toBeNull();
  });

  it("o Perfil da Ouvidoria segue abrindo o Dossiê, sem a Tela do responsável", async () => {
    sessao.perfilOuvidoria = "ouvidor";
    sessao.papelOuvidoria = undefined;
    servir([linha("25", "respondido", false, true)]);
    render(<OuvidoriaPage />);

    const protocolo = await screen.findByRole("link", { name: "2026-0025" });
    expect(protocolo.getAttribute("href")).toBe("/ouvidoria/m/2026-0025");
    expect(document.querySelector("a[href^='/ouvidoria/responder/']")).toBeNull();
  });
});
