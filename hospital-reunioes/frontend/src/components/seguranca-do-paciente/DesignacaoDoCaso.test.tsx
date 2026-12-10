/**
 * @vitest-environment jsdom
 */

/**
 * O quadro Quem investiga (issue #2536): a sugestão vem marcada, a faixa
 * grave só oferece os três, marcar um citado pede as opções de novo e a
 * designação trava sem os Dados mínimos.
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DesignacaoDoCaso, type OpcoesDaDesignacao } from "./DesignacaoDoCaso";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "token-de-teste" } },
      }),
    },
  }),
}));

const TITULAR = { id: "T1", nome: "Titular Fictícia" };
const SUBSTITUTO = { id: "T2", nome: "Substituto Fictício" };
const DIRETORA = { id: "D1", nome: "Diretora Fictícia" };
const PRESIDENTE = { id: "P1", nome: "Presidente Fictícia" };

function opcoes(campos: Partial<OpcoesDaDesignacao> = {}): OpcoesDaDesignacao {
  return {
    faixa: "C",
    sugestao: TITULAR,
    candidatos: [TITULAR],
    so_os_candidatos: false,
    colaborador: null,
    impedidos: [],
    faltam: [],
    pessoas: [PRESIDENTE, SUBSTITUTO, TITULAR],
    designacao: null,
    ...campos,
  };
}

let respostas: ((url: string) => unknown) | null;
const chamadas: { url: string; method: string; body: unknown }[] = [];

beforeEach(() => {
  chamadas.length = 0;
  respostas = () => opcoes();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({
        url,
        method: init?.method ?? "GET",
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return {
        ok: true,
        status: 200,
        json: async () => respostas?.(url),
      } as Response;
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function quemInvestiga() {
  return screen.getByRole("combobox", { name: "Quem investiga" });
}

describe("designação da investigação", () => {
  it("na faixa leve a sugestão já vem escolhida e o Designar manda quem investiga e os citados", async () => {
    render(<DesignacaoDoCaso id="c1" />);

    await waitFor(() =>
      expect(quemInvestiga().textContent).toContain(
        "Titular Fictícia (sugestão)",
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Designar" }));

    await screen.findByText(/foi designado e recebeu o aviso/);
    expect(chamadas.at(-1)).toEqual({
      url: "/api/nsp/designacao/c1",
      method: "POST",
      body: { investigador_id: "T1", citados: [] },
    });
  });

  it("marcar o titular como citado pede as opções de novo e troca a sugestão pelo substituto", async () => {
    respostas = (url) =>
      url.includes("citados=T1")
        ? opcoes({
            sugestao: SUBSTITUTO,
            impedidos: ["T1"],
            pessoas: [PRESIDENTE, SUBSTITUTO],
          })
        : opcoes();
    render(<DesignacaoDoCaso id="c1" />);
    await waitFor(() =>
      expect(quemInvestiga().textContent).toContain(
        "Titular Fictícia (sugestão)",
      ),
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Quem foi citado" }));
    fireEvent.click(screen.getByRole("option", { name: "Titular Fictícia" }));

    await waitFor(() =>
      expect(quemInvestiga().textContent).toContain(
        "Substituto Fictício (sugestão)",
      ),
    );
    expect(
      chamadas.some((c) => c.url === "/api/nsp/designacao/c1?citados=T1"),
    ).toBe(true);
  });

  it("na faixa grave só oferece os três e diz quem colabora", async () => {
    respostas = () =>
      opcoes({
        faixa: "A",
        sugestao: null,
        candidatos: [PRESIDENTE, DIRETORA],
        so_os_candidatos: true,
        colaborador: TITULAR,
      });
    render(<DesignacaoDoCaso id="c1" />);

    await screen.findByText(/colabora sem concluir/);
    fireEvent.click(quemInvestiga());
    const nomes = screen.getAllByRole("option").map((o) => o.textContent);
    expect(nomes).toEqual([
      "Escolha quem investiga",
      "Presidente Fictícia",
      "Diretora Fictícia",
    ]);
  });

  it("sem os Dados mínimos o Designar fica travado e diz o que falta", async () => {
    respostas = () => opcoes({ faltam: ["Setor da ocorrência"] });
    render(<DesignacaoDoCaso id="c1" />);

    expect(
      await screen.findByText(
        "Complete antes de designar: Setor da ocorrência.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Designar" }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it("com quem investiga designado fora da faixa A, a Presidência pede as seções 5 a 10", async () => {
    respostas = () =>
      opcoes({
        faixa: "B",
        designacao: { investigador_id: "D1", colaborador_id: "T1", faixa: "B" },
      });
    render(<DesignacaoDoCaso id="c1" />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Pedir as seções 5 a 10" }),
    );

    await screen.findByText(/preencher também as seções 5 a 10/);
    expect(chamadas.at(-1)).toMatchObject({
      url: "/api/nsp/designacao/c1/secoes-completas",
      method: "POST",
    });
  });

  it("na faixa A as seções 5 a 10 já são exigidas e o botão não aparece", async () => {
    respostas = () =>
      opcoes({
        faixa: "A",
        designacao: { investigador_id: "D1", colaborador_id: null, faixa: "A" },
      });
    render(<DesignacaoDoCaso id="c1" />);

    await screen.findByText(/Investiga hoje/);
    expect(screen.queryByRole("button", { name: "Pedir as seções 5 a 10" })).toBeNull();
  });
});

describe("a conclusão e a devolução (issue #2538)", () => {
  const MOTIVO = "A ação imediata é dirigida a uma pessoa.";
  const CONCLUIDA = {
    concluida_em: "2026-12-10T12:00:00+00:00",
    veredito_da_revisao: "insuficiente",
    concluida_apos_aviso: true,
    motivos_do_aviso: [MOTIVO],
    devolvida_em: null,
    motivo_da_devolucao: null,
    pode_devolver: true,
  };

  it("a Presidência vê a marca de concluída depois de aviso e devolve com motivo", async () => {
    respostas = () =>
      opcoes({
        designacao: { investigador_id: "T1", colaborador_id: null, faixa: "C" },
        investigacao: CONCLUIDA,
      });
    render(<DesignacaoDoCaso id="c1" />);

    expect(await screen.findByText("Concluída depois de aviso")).toBeTruthy();
    expect(screen.getByText(MOTIVO)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Motivo da devolução"), {
      target: { value: "Falta a cronologia." },
    });
    respostas = () => ({ devolvida_em: "2026-12-10T13:00:00+00:00", motivo: "Falta a cronologia." });
    fireEvent.click(screen.getByRole("button", { name: "Devolver a investigação" }));

    await screen.findByText(/A investigação voltou para quem investiga/);
    expect(chamadas.at(-1)).toMatchObject({
      url: "/api/nsp/designacao/c1/devolucao",
      method: "POST",
      body: { motivo: "Falta a cronologia." },
    });
    expect(screen.queryByRole("button", { name: "Devolver a investigação" })).toBeNull();
  });

  it("conclusão sem aviso não leva a marca, e a já devolvida não devolve de novo", async () => {
    respostas = () =>
      opcoes({
        designacao: { investigador_id: "T1", colaborador_id: null, faixa: "C" },
        investigacao: {
          ...CONCLUIDA,
          veredito_da_revisao: "suficiente",
          concluida_apos_aviso: false,
          motivos_do_aviso: [],
          devolvida_em: "2026-12-09T12:00:00+00:00",
          pode_devolver: false,
        },
      });
    render(<DesignacaoDoCaso id="c1" />);

    await screen.findByText(/Investigação concluída/);
    expect(screen.queryByText("Concluída depois de aviso")).toBeNull();
    expect(screen.queryByRole("button", { name: "Devolver a investigação" })).toBeNull();
    expect(screen.getByText(/já foi devolvida uma vez/)).toBeTruthy();
  });
});
